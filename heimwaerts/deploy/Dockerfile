# Hearthward als kleiner statischer Web-Container.
# Bauen aus dem Ordner heimwaerts/:  docker compose up -d --build
FROM nginxinc/nginx-unprivileged:stable-alpine

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf

# Nur das, was der Browser braucht – keine Tests, Werkzeuge oder Doku.
COPY index.html manifest.webmanifest /usr/share/nginx/html/
COPY css /usr/share/nginx/html/css
COPY src /usr/share/nginx/html/src
COPY assets /usr/share/nginx/html/assets
COPY art/style.json /usr/share/nginx/html/art/style.json

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
