# Baum erkennen: Vermittler zwischen App und Pl@ntNet (nur Python-Standardbibliothek).
FROM python:3-alpine
ENV PYTHONUNBUFFERED=1 \
    STATE_DIR=/state \
    PORT=8000
WORKDIR /app
COPY identify.py .
RUN adduser -D -u 1000 baum && mkdir -p /state && chown baum /state
USER baum
VOLUME /state
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=3).status == 200 else 1)"
CMD ["python", "identify.py"]
