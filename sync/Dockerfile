FROM python:3-alpine
RUN apk add --no-cache tzdata
ENV TZ=Europe/Zurich \
    PYTHONUNBUFFERED=1 \
    DATA_DIR=/data
WORKDIR /app
COPY sync.py .
RUN adduser -D -u 1000 baum && mkdir -p /data && chown baum /data
USER baum
VOLUME /data
CMD ["python", "sync.py"]
