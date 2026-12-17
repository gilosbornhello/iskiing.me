    server_name www.iskiing.me;
    root /srv/www.iskiing.me/current/site;
    index index.html;
    autoindex off;
    server_tokens off;

    types {
        text/html html;
        text/plain txt;
        text/css css;
        application/javascript js;
        application/json json;
        model/gltf-binary glb;
        application/wasm wasm;
        font/woff2 woff2;
        image/svg+xml svg;
        image/jpeg jpg;
        image/webp webp;
        image/png png;
    }
    default_type application/octet-stream;
    charset utf-8;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'" always;
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    # Meshopt still benefits from transport compression. Use a light level
    # on shared instances. A byte-range client can request the raw GLB.
    gzip_comp_level 2;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml model/gltf-binary application/octet-stream;
    etag on;
    expires -1;

    location ^~ /.well-known/acme-challenge/ {
        root /srv/www.iskiing.me/acme;
        try_files $uri =404;
    }
    location ~ /\. { return 404; }
    location /assets/ {
        expires 365d;
        try_files $uri =404;
    }
    location / { try_files $uri $uri/ =404; }
