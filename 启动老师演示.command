#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export PORT=4618 CLASSROOM=1 BUILD_DIR=.runtime/class-dist
link="http://127.0.0.1:$PORT/?teach=1#10"
active() {
 curl -fsS --max-time 2 "http://127.0.0.1:$PORT/api/events?demo=1" 2>/dev/null | grep -q '"classroom":true'
}
if active;then
 open "$link"
 exit 0
fi
if [[ ! -x .runtime/plus || ! -x .runtime/vision || ! -d .runtime/Detector.mlmodelc || ! -s .runtime/tokens.json ]];then
 node build.mjs
else
 WEB_ONLY=1 node build.mjs
fi
echo "江岸智巡 · #10 → #01 · 仅本机回环；按 Ctrl+C 结束。"
( for n in {1..35};do
 if active;then open "$link";break;fi
 sleep 0.5
done ) &
exec node server.mjs
