#!/bin/sh
# Cache-bust every asset reference on deploy: GitHub Pages caches assets for a long time.
V=$(date +%Y%m%d%H%M)
sed -i -E "s/(\.\/(app|viewer)\.js)\?v=[A-Za-z0-9]+/\1?v=$V/g; s/(\.\/style\.css)(\?v=[A-Za-z0-9]+)?/\1?v=$V/g; s/(\.\/redesign\.css)(\?v=[A-Za-z0-9]+)?/\1?v=$V/g" index.html
echo "assets bumped to $V"
