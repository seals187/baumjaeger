"""Baumjäger «Baum erkennen»: kleiner HTTP-Dienst zwischen App und Pl@ntNet.

Nur Standardbibliothek. Caddy leitet /api/identify* hierher weiter.

  GET  /health                 Lebenszeichen (ohne Pl@ntNet-Aufruf)
  GET  /api/identify/status    {"enabled": bool}
  POST /api/identify           multipart: images (1–5 JPEG/PNG, je ≤ 2 MB), organs (je Bild leaf|bark|flower|fruit|habit|auto)

Datenschutz:
- Bilder werden nur im Speicher verarbeitet, nie auf die Platte geschrieben und nie geloggt.
- Der API-Schlüssel kommt nur aus PLANTNET_API_KEY und erscheint weder in Antworten noch in Logs.
- Die Client-IP kommt nur aus dem Header X-Real-IP, den Caddy setzt (identify ist von aussen nicht erreichbar).

Umgebung:
  PLANTNET_API_KEY      Schlüssel von my.plantnet.org (ohne: Dienst aus, 503)
  PLANTNET_DAILY_LIMIT  eigene Obergrenze pro Tag (UTC), Standard 450 (Gratis-Plan: 500)
  RATE_LIMIT, RATE_WINDOW  Anfragen pro Client-IP und Zeitfenster in Sekunden (Standard 10 pro 600)
  PLANTNET_URL, WIKIPEDIA_URL  nur für Tests überschreiben
  STATE_DIR             Volume für Tageszähler und Wikipedia-Zwischenspeicher (Standard /state)
"""

import email.parser
import email.policy
import hashlib
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

API_KEY = os.environ.get("PLANTNET_API_KEY", "").strip()
DAILY_LIMIT = int(os.environ.get("PLANTNET_DAILY_LIMIT", "450") or 450)
RATE_LIMIT = int(os.environ.get("RATE_LIMIT", "10") or 10)
RATE_WINDOW = int(os.environ.get("RATE_WINDOW", "600") or 600)
PLANTNET_URL = os.environ.get("PLANTNET_URL", "https://my-api.plantnet.org/v2/identify/all")
WIKIPEDIA_URL = os.environ.get("WIKIPEDIA_URL", "https://de.wikipedia.org/api/rest_v1/page/summary/")
STATE_DIR = os.environ.get("STATE_DIR", "/state")
PORT = int(os.environ.get("PORT", "8000"))

MAX_IMAGES = 5
MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_BODY = 11 * 1024 * 1024
ORGANS = {"leaf", "bark", "flower", "fruit", "habit", "auto"}
TIMEOUT = 20
WIKI_TTL_OK = 30 * 86400
WIKI_TTL_MISS = 86400
USER_AGENT = "Baumjaeger/1.0 (+https://github.com/seals187/baumjaeger)"

MSG = {
    "disabled": "Die Erkennung ist auf diesem Server nicht eingerichtet.",
    "quota": "Heute sind alle Erkennungen aufgebraucht – morgen wieder.",
    "rate": "Zu viele Erkennungen in kurzer Zeit. Bitte warte ein paar Minuten.",
    "no_result": "Kein Baum erkannt. Fotografiere ein einzelnes Blatt, die Rinde oder eine Blüte von nahem.",
    "unsuitable": "Das Bild ist für die Erkennung nicht geeignet. Versuche ein schärferes Foto von nahem.",
    "unreachable": "Der Erkennungsdienst ist gerade nicht erreichbar. Bitte versuche es später nochmals.",
    "timeout": "Der Erkennungsdienst antwortet nicht. Bitte versuche es später nochmals.",
    "too_large": "Die Fotos sind zu gross (höchstens 2 MB pro Bild).",
    "type": "Nur Fotos im Format JPEG oder PNG.",
    "bad": "Ungültige Anfrage.",
}


def log(*parts):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), *parts, flush=True)


# ---------- Tageszähler (persistiert, Reset um Mitternacht UTC) ----------
class Quota:
    def __init__(self, path, limit):
        self.path, self.limit, self.lock = path, limit, threading.Lock()

    def _read(self):
        try:
            with open(self.path, encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            d = {}
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        return d if d.get("day") == today else {"day": today, "count": 0}

    def _write(self, d):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f)
        os.replace(tmp, self.path)

    def take(self):
        """Eine Erkennung reservieren. False, wenn das Tageslimit erreicht ist."""
        with self.lock:
            d = self._read()
            if d["count"] >= self.limit:
                return False
            d["count"] += 1
            self._write(d)
            return True


# ---------- Rate-Limit pro Client-IP (nur im Speicher) ----------
class RateLimit:
    def __init__(self, limit, window):
        self.limit, self.window, self.hits, self.lock = limit, window, {}, threading.Lock()

    def allow(self, key):
        now = time.monotonic()
        with self.lock:
            q = self.hits.setdefault(key, deque())
            while q and now - q[0] > self.window:
                q.popleft()
            if len(q) >= self.limit:
                return False
            q.append(now)
            if len(self.hits) > 10000:  # alte Einträge aufräumen
                for k in [k for k, v in self.hits.items() if not v or now - v[-1] > self.window]:
                    del self.hits[k]
            return True


def image_type(data):
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    # WebP nimmt Pl@ntNet nicht an (HTTP 400); die App schickt ohnehin JPEG.
    return None


class ApiError(Exception):
    def __init__(self, status, key):
        super().__init__(key)
        self.status, self.key = status, key


def parse_upload(content_type, body):
    """multipart/form-data → [(bytes, mime, organ)]. Prüft Anzahl, Grösse und Format."""
    if not content_type.startswith("multipart/form-data"):
        raise ApiError(400, "bad")
    msg = email.parser.BytesParser(policy=email.policy.HTTP).parsebytes(
        b"Content-Type: " + content_type.encode("latin-1") + b"\r\n\r\n" + body)
    if not msg.is_multipart():
        raise ApiError(400, "bad")
    images, organs = [], []
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        data = part.get_payload(decode=True) or b""
        if name == "images":
            images.append(data)
        elif name == "organs":
            organs.append(data.decode("utf-8", "replace").strip())
    if not images or len(images) > MAX_IMAGES or len(organs) != len(images):
        raise ApiError(400, "bad")
    out = []
    for data, organ in zip(images, organs):
        if organ not in ORGANS:
            raise ApiError(400, "bad")
        if len(data) > MAX_IMAGE_BYTES:
            raise ApiError(413, "too_large")
        mime = image_type(data)
        if not mime:
            raise ApiError(415, "type")
        out.append((data, mime, organ))
    return out


# Pl@ntNet-Gattung → Gattung, wie der Berner Kataster sie führt (heutige Systematik vs. Kataster).
GATTUNG_ALIAS = {"Sophora": "Styphnolobium", "Aria": "Sorbus", "Torminalis": "Sorbus", "Chamaemespilus": "Sorbus", "Cormus": "Sorbus",
                 "Hedlundia": "Sorbus", "Platycladus": "Thuja", "Callitropsis": "Xanthocyparis"}
ART_ALIAS = {"Cupressus nootkatensis": "Xanthocyparis"}


def gattung(name, genus):
    """Gattung eines Treffers im Sinne des Katasters: '× Chitalpa' → 'Chitalpa', 'Sophora' → 'Styphnolobium'.

    Ob die Gattung in Bern vorkommt, entscheidet die App (sie kennt den Kataster)."""
    if name in ART_ALIAS:
        return ART_ALIAS[name]
    g = re.sub(r"^(×\s*|x\s+)", "", (genus or "").strip()).strip()
    return GATTUNG_ALIAS.get(g, g) or None


def plantnet(images):
    """Ruft Pl@ntNet auf und gibt nur die benötigten Felder zurück."""
    boundary = uuid.uuid4().hex
    chunks = []
    for i, (data, mime, organ) in enumerate(images):
        ext = mime.split("/")[1]
        chunks += [f"--{boundary}\r\nContent-Disposition: form-data; name=\"images\"; filename=\"bild{i + 1}.{ext}\"\r\n"
                   f"Content-Type: {mime}\r\n\r\n".encode(), data, b"\r\n"]
        chunks += [f"--{boundary}\r\nContent-Disposition: form-data; name=\"organs\"\r\n\r\n{organ}\r\n".encode()]
    chunks.append(f"--{boundary}--\r\n".encode())
    query = urllib.parse.urlencode({"api-key": API_KEY, "lang": "de", "nb-results": 5, "include-related-images": "false"})
    req = urllib.request.Request(f"{PLANTNET_URL}?{query}", data=b"".join(chunks), method="POST", headers={
        "Content-Type": f"multipart/form-data; boundary={boundary}", "User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
            raw = json.load(r)
    except urllib.error.HTTPError as e:
        # Die URL (mit Schlüssel) wird bewusst nie geloggt.
        log("plantnet: HTTP", e.code)
        if e.code == 404:
            raise ApiError(404, "no_result")
        if e.code in (400, 413, 415):
            raise ApiError(422, "unsuitable")
        if e.code == 429:
            raise ApiError(429, "quota")
        raise ApiError(502, "unreachable")
    except TimeoutError:
        log("plantnet: Zeitüberschreitung")
        raise ApiError(504, "timeout")
    except (urllib.error.URLError, OSError, ValueError) as e:
        log("plantnet: nicht erreichbar", type(e).__name__)
        if "timed out" in str(e):
            raise ApiError(504, "timeout")
        raise ApiError(502, "unreachable")
    results = []
    for res in raw.get("results") or []:
        sp = res.get("species") or {}
        name = sp.get("scientificNameWithoutAuthor") or ""
        if not name:
            continue
        genus = (sp.get("genus") or {}).get("scientificNameWithoutAuthor") or name.split(" ")[0]
        results.append({
            "name": name,
            "genus": genus,
            "gattung": gattung(name, genus),
            "family": (sp.get("family") or {}).get("scientificNameWithoutAuthor") or "",
            "common": [c for c in (sp.get("commonNames") or []) if isinstance(c, str)][:5],
            "score": round(float(res.get("score") or 0), 4),
            "gbif": str((res.get("gbif") or {}).get("id") or "") or None,
        })
    if not results:
        raise ApiError(404, "no_result")
    return results[:5]


# ---------- Wikipedia-Kurztext (serverseitig, zwischengespeichert) ----------
WIKI_DIR = os.path.join(STATE_DIR, "wiki")
TITLE_OK = re.compile(r"^[\w .,'’×()\-]{2,120}$")


def _wiki_fetch(title):
    url = WIKIPEDIA_URL + urllib.parse.quote(title.replace(" ", "_"), safe="")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=6) as r:
            d = json.load(r)
    except (urllib.error.URLError, OSError, ValueError):
        return None
    if d.get("type") not in ("standard", None) or not d.get("extract"):
        return None
    text = d["extract"].strip()
    if len(text) > 700:  # an einem Satzende kürzen
        cut = text.rfind(". ", 0, 700)
        text = text[: cut + 1] if cut > 200 else text[:700].rstrip() + " …"
    page = ((d.get("content_urls") or {}).get("desktop") or {}).get("page") or ""
    return {"title": d.get("title") or title, "extract": text, "url": page}


def wiki(titles):
    """Erster Wikipedia-Treffer für die Titel-Kandidaten, mit Zwischenspeicher im Volume."""
    for title in titles:
        if not title or not TITLE_OK.match(title):
            continue
        path = os.path.join(WIKI_DIR, hashlib.sha1(title.encode()).hexdigest() + ".json")
        try:
            with open(path, encoding="utf-8") as f:
                c = json.load(f)
            if time.time() - c["t"] < (WIKI_TTL_OK if c["data"] else WIKI_TTL_MISS):
                if c["data"]:
                    return c["data"]
                continue
        except (OSError, ValueError, KeyError):
            pass
        data = _wiki_fetch(title)
        try:
            os.makedirs(WIKI_DIR, exist_ok=True)
            tmp = path + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"t": time.time(), "data": data}, f, ensure_ascii=False)
            os.replace(tmp, path)
        except OSError:
            pass
        if data:
            return data
    return None


QUOTA = Quota(os.path.join(STATE_DIR, "quota.json"), DAILY_LIMIT)
RATE = RateLimit(RATE_LIMIT, RATE_WINDOW)
POOL = ThreadPoolExecutor(max_workers=6)


class Handler(BaseHTTPRequestHandler):
    server_version = "identify"
    sys_version = ""

    def log_message(self, fmt, *args):  # ohne IP, ohne Query-String
        pass

    def _send(self, status, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
        log(self.command, self.path.split("?")[0], status)

    def _error(self, status, key):
        self._send(status, {"error": MSG[key], "code": key})

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/health":
            self._send(200, {"ok": True})
        elif path == "/api/identify/status":
            self._send(200, {"enabled": bool(API_KEY)})
        else:
            self._error(404, "bad")

    def do_POST(self):
        if self.path.split("?")[0] != "/api/identify":
            return self._error(404, "bad")
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            length = 0
        if length > MAX_BODY:
            self.close_connection = True
            return self._error(413, "too_large")
        body = self.rfile.read(length) if length > 0 else b""
        if not API_KEY:
            return self._error(503, "disabled")
        ip = (self.headers.get("X-Real-IP") or "").strip() or "unbekannt"
        try:
            images = parse_upload(self.headers.get("Content-Type") or "", body)
            del body
            if not RATE.allow(ip):
                raise ApiError(429, "rate")
            if not QUOTA.take():
                raise ApiError(429, "quota")
            results = plantnet(images)
            del images
            top = results[:3]
            wikis = list(POOL.map(lambda r: wiki([r["name"], *(r["common"][:1])]), top))
            for r, w in zip(top, wikis):
                r["wiki"] = w
            self._send(200, {"results": top})
        except ApiError as e:
            self._error(e.status, e.key)
        except Exception as e:  # noqa: BLE001 – nie Details (oder Bilder) nach aussen
            log("Fehler:", type(e).__name__)
            self._error(500, "unreachable")


def main():
    os.makedirs(STATE_DIR, exist_ok=True)
    log(f"identify auf Port {PORT}, Erkennung {'aktiv' if API_KEY else 'AUS (kein PLANTNET_API_KEY)'}, "
        f"Tageslimit {DAILY_LIMIT}, {RATE_LIMIT} Anfragen pro {RATE_WINDOW} s und IP")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    sys.exit(main())
