# Proxy settings for the staging API (test-api.montralift.com), shared by
# every location in that server block. Not named *.conf, so it is only loaded
# where a location includes it.
#
# proxy_pass goes through a variable so nginx resolves the container name per
# request (see staging.conf): a stopped staging stack must never stop the
# production nginx from starting.

set $staging_backend http://elevator-test-backend:4422;
proxy_pass $staging_backend;
proxy_http_version 1.1;
proxy_set_header Upgrade $http_upgrade;
proxy_set_header Connection $connection_upgrade;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
# Overwrite, never append: the backend trusts exactly one proxy hop, so a
# client-supplied X-Forwarded-For must not survive.
proxy_set_header X-Forwarded-For $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_read_timeout 300s;
proxy_connect_timeout 75s;
