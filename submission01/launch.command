#!/bin/zsh
set -eu
cd "${0:A:h}"
addr="http://127.0.0.1:4631"
ready() { [[ "$(curl -q --noproxy '*' --max-time 1 -fsS "$addr/health" 2>/dev/null)" == 'JA01-RT18-dense-ready' ]]; }
if [[ "$(uname -m)" != arm64 ]]; then echo '请在 Apple 芯片 Mac 上使用原生终端运行。'; exit 1; fi
if ready; then
  echo "服务已启动 $addr"
  [[ "${1:-}" == "--no-open" ]] || open "$addr/"
  exit 0
fi
if [[ ! -x bin/crowd ]]; then echo '缺少可执行程序，请保留目录结构并用 macOS 归档实用工具完整解压。'; exit 1; fi
if [[ "${1:-}" != "--no-open" ]]; then
  ( for i in {1..40}; do if ready; then open "$addr/"; break; fi; sleep .4; done ) &
fi
exec ./bin/crowd

