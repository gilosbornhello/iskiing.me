    server_name www.iskiing.me;
    root /srv/www.iskiing.me/current/site;
    index index.html;
    autoindex off;
    server_tokens off;

    types {
        text/html html;
        text/plain txt;
        text/csv csv;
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
        video/mp4 mp4;
        application/zip zip;
        application/pdf pdf;
    }
    default_type application/octet-stream;
    charset utf-8;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'wasm-unsafe-eval' 'sha256-{{LAUNCH_SHA}}'; connect-src 'self' blob: data:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'none'" always;
    gzip_static on;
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
    # Entry HTML is selected on every visit. The URLs stay the same, so do
    # not validate a previous region's HTML with a timestamp or size-based ETag.
    # Older releases have no variants and safely serve the neutral document.
    location = /index.html {
        etag off;
        if_modified_since off;
        try_files /index.$iskiing_language.html /index.html =404;
    }
    location = /carve/index.html {
        etag off;
        if_modified_since off;
        try_files /carve/index.$iskiing_language.html /carve/index.html =404;
    }
    location ~ ^/(carve/)?index\.[a-z][a-z]\.html(\.gz)?$ { return 404; }
    # Previously open tabs may request a lazy chunk during a release.
    # Only fingerprinted assets can fall through to the previous build.
    location /assets/ {
        expires 365d;
        try_files $uri @old_iskiing_assets;
    }
    location @old_iskiing_assets {
        root /srv/www.iskiing.me/previous/site;
        expires 365d;
        try_files $uri =404;
    }
    # Only URLs versioned from this build's data retain a long lifetime.
    # These .bin files already carry their own gzip wrapper.
    location ~ ^/(global|planet|resorts)/.*\.bin$ {
        gzip off;
        if ($arg_v ~ "^[0-9a-f]{16}$") { expires 365d; }
        try_files $uri =404;
    }
    location ~ ^/(global|planet|trials|films|resorts|lodge)/ {
        if ($arg_v ~ "^[0-9a-f]{16}$") { expires 365d; }
        try_files $uri =404;
    }
    location / { try_files $uri $uri/ =404; }
