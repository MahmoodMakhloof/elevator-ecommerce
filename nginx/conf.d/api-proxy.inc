# Proxy settings for the production API (api.montralift.com), shared by every
# location in that server block. Deliberately NOT named *.conf: nginx.conf only
# auto-includes conf.d/*.conf, so this file is loaded solely where a location
# includes it explicitly.

proxy_pass http://backend;
proxy_http_version 1.1;
# Empty unless the client asks to upgrade (WebSocket: the managed-market chat); map in 00-security.conf.
proxy_set_header Connection $connection_upgrade;
proxy_set_header Host $host;
proxy_cache_bypass $http_upgrade;
proxy_set_header X-Real-IP $remote_addr;
# Overwrite, never append: nginx is the only proxy hop and the backend trusts
# exactly one, so a client-supplied X-Forwarded-For must not survive.
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header Upgrade $http_upgrade;
proxy_read_timeout 300s;
proxy_connect_timeout 75s;
