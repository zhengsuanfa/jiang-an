#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
pathpart="${1:-/#0}"
if [[ -x .runtime/demo-app/启动江岸智巡.command && -f .runtime/demo-app/清单.json ]]; then
  exec ./.runtime/demo-app/启动江岸智巡.command "$pathpart"
fi
export PORT=4610
if curl -fsS --max-time 2 "http://127.0.0.1:4610/api/events?demo=0" 2>/dev/null | grep -q '"detector":'; then
  open "http://127.0.0.1:4610$pathpart"
  exit 0
fi
if [[ ! -x .runtime/plus || ! -x .runtime/vision || ! -s dist/main.js ]]; then
  npm run build
fi
echo '仅限本机 · 关闭终端或按 Ctrl+C 停止服务'
( for i in {1..30}; do
  if curl -fsS --max-time 1 'http://127.0.0.1:4610/' 2>/dev/null | grep -q '江岸智巡'; then open "http://127.0.0.1:4610$pathpart"; break; fi
  sleep 0.5
done ) &
exec node server.mjs
