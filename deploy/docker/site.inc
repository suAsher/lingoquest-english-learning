# Shared site body, included by every HTTPS server block (IP and domain).
root /var/www/lingoquest/current;
index index.html;
ssl_protocols TLSv1.2 TLSv1.3;
ssl_session_cache shared:LingoQuestSSL:1m;
ssl_session_timeout 10m;
server_tokens off;
access_log /var/log/nginx/lingoquest-access.log;
error_log /var/log/nginx/lingoquest-error.log warn;

add_header Cache-Control $lingoquest_cache_control always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), geolocation=(), microphone=(self)" always;
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'; worker-src 'self'" always;

gzip on;
gzip_vary on;
gzip_types text/css application/javascript application/json application/manifest+json image/svg+xml;

location = /healthz { access_log off; default_type text/plain; return 200 "LingoQuest OK\n"; }
location = /api { return 404; }
location = /api/me/pronunciation/assess {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_connect_timeout 3s;
    proxy_read_timeout 65s;
    proxy_send_timeout 30s;
    client_body_timeout 15s;
    client_max_body_size 1400000;
    client_body_buffer_size 1400000;
    proxy_request_buffering off;
    proxy_buffering off;
}
location ^~ /api/ {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_connect_timeout 3s;
    # AI replies can take a while; the API itself times out first.
    proxy_read_timeout 60s;
    proxy_send_timeout 30s;
    client_max_body_size 8m;
    proxy_buffering off;
}
location = /manifest.webmanifest { types { } default_type application/manifest+json; try_files $uri =404; }
location = /sw.js { try_files $uri =404; }
location /assets/ { alias /var/www/lingoquest/shared-assets/; }
location ~ /\. { deny all; }
location / { try_files $uri $uri/ /index.html; }
