# Proxy headers for the Next.js apps (client / trader / admin, production and
# staging). Not named *.conf so nginx.conf's conf.d/*.conf glob never loads it
# on its own; locations include it explicitly, next to their own proxy_pass
# and timeouts (repeating a directive in the same location is a startup error,
# so neither of those lives here).

proxy_http_version 1.1;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
# Overwrite, never append ($proxy_add_x_forwarded_for would keep whatever the
# client sent): nginx is the only proxy hop in front of these apps.
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection "upgrade";
proxy_cache_bypass $http_upgrade;
