#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
clang++ -arch arm64 -mmacosx-version-min=14.0 -std=c++17 -O3 -fobjc-arc -framework Foundation -framework CoreGraphics -framework ImageIO -Isrc/include -Wl,-rpath,@executable_path src/Crowd.mm bin/libonnxruntime.1.22.0.dylib -o bin/crowd

