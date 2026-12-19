"""Ersatz für Pl@ntNet und Wikipedia in den lokalen Tests (keine echten Erkennungen, kein Kontingent).

  POST /v2/identify/all?api-key=test-key   Pl@ntNet-ähnliche Antwort (Spitzahorn 87 %, Bergahorn 9 %, Platane 3 %).
                                           Mit organs=flower: unsichere Antwort (beste 18 %).
                                           Mit organs=bark: 404 wie Pl@ntNet ohne Treffer.
                                           Mit organs=fruit: Namen, die die App einer Kataster-Gattung zuordnen muss.
  GET  /wiki/<titel>                       Wikipedia-Zusammenfassung für Acer_platanoides, sonst 404
  GET  /last                               Was zuletzt ankam: Anzahl, Organe, Grössen, ob EXIF/GPS enthalten war
"""
import email.parser
import email.policy
import json
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LAST = {}
SURE = [("Acer platanoides", "Acer", "Sapindaceae", ["Spitzahorn"], 0.8712),
        ("Acer pseudoplatanus", "Acer", "Sapindaceae", ["Bergahorn"], 0.0921),
        ("Platanus × hispanica", "Platanus", "Platanaceae", ["Ahornblättrige Platane"], 0.0311)]
UNSURE = [("Cornus sanguinea", "Cornus", "Cornaceae", ["Roter Hartriegel"], 0.18),
          ("Magnolia stellata", "Magnolia", "Magnoliaceae", [], 0.11),
          ("Olea europaea", "Olea", "Oleaceae", ["Olivenbaum"], 0.05)]
ALIASED = [("Sophora japonica", "Sophora", "Fabaceae", ["Japanischer Schnurbaum"], 0.61),
           ("Cupressus nootkatensis", "Cupressus", "Cupressaceae", ["Nootka-Scheinzypresse"], 0.22),
           ("× Chitalpa tashkentensis", "× Chitalpa", "Bignoniaceae", [], 0.08)]


def has_exif(data):
    """JPEG-Segmente bis zum Bildbeginn durchgehen und nach APP1/Exif suchen."""
    i = 2
    while i + 4 <= len(data) and data[i] == 0xFF:
        marker, size = data[i + 1], int.from_bytes(data[i + 2:i + 4], "big")
        if marker == 0xE1 and data[i + 4:i + 10] == b"Exif\x00\x00":
            return True
        if marker == 0xDA:
            break
        i += 2 + size
    return False


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, status, obj):
        b = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path == "/last":
            return self.send(200, LAST)
        if self.path.startswith("/wiki/"):
            title = urllib.parse.unquote(self.path[6:])
            if title == "Acer_platanoides":
                return self.send(200, {"type": "standard", "title": "Spitzahorn",
                                       "extract": "Der Spitzahorn (Acer platanoides) ist ein Laubbaum aus der Gattung der Ahorne. Er ist in weiten Teilen Europas heimisch.",
                                       "content_urls": {"desktop": {"page": "https://de.wikipedia.org/wiki/Spitzahorn"}}})
            return self.send(404, {"type": "not_found"})
        self.send(404, {})

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != "/v2/identify/all":
            return self.send(404, {})
        if urllib.parse.parse_qs(u.query).get("api-key") != ["test-key"]:
            return self.send(401, {"message": "Invalid API key"})
        body = self.rfile.read(int(self.headers["Content-Length"]))
        msg = email.parser.BytesParser(policy=email.policy.HTTP).parsebytes(
            b"Content-Type: " + self.headers["Content-Type"].encode() + b"\r\n\r\n" + body)
        imgs, organs = [], []
        for part in msg.iter_parts():
            name = part.get_param("name", header="content-disposition")
            data = part.get_payload(decode=True) or b""
            (imgs if name == "images" else organs).append(data if name == "images" else data.decode())
        LAST.clear()
        LAST.update(count=LAST.get("count", 0), images=len(imgs), organs=organs, sizes=[len(x) for x in imgs],
                    exif=any(has_exif(x) for x in imgs), gps=any(b"GPS" in x[:65536] for x in imgs))
        if "bark" in organs:
            return self.send(404, {"message": "Species not found"})
        rows = UNSURE if "flower" in organs else ALIASED if "fruit" in organs else SURE
        self.send(200, {"results": [{"score": s, "species": {
            "scientificNameWithoutAuthor": n, "genus": {"scientificNameWithoutAuthor": g},
            "family": {"scientificNameWithoutAuthor": f}, "commonNames": c}, "gbif": {"id": "123"}} for n, g, f, c, s in rows]})


ThreadingHTTPServer(("0.0.0.0", 9000), H).serve_forever()
