# Web: Caddy mit der App (site/) und der Caddy-Konfiguration.
# Die Baumdaten kommen zur Laufzeit aus dem Volume des sync-Containers (/srv/data).
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY site /srv/site
