#!/bin/sh
set -eu
node native/prompts.mjs
clang++ -std=c++17 -O3 -fobjc-arc -framework Foundation -framework CoreGraphics -framework ImageIO -I.runtime/ort/include -L.runtime/ort/lib -Wl,-rpath,@executable_path/ort/lib -lonnxruntime native/Plus.mm -o .runtime/plus
