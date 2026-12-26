#!/usr/bin/env bash
# Downloads the reading engine (llama.cpp, MIT) and gets it ready to build in.
# Needs the Android NDK: set ANDROID_NDK_HOME, or have one under ANDROID_HOME/ndk.
set -euo pipefail
cd "$(dirname "$0")/.."
tag=b13721
file=llama-$tag-bin-android-arm64-snapdragon.tar.gz
sum=a2e3b7aedb7ee1827fab46d8f9c4f7531ce4004619b03058baf87e2f36620982
cache=${ENGINE_CACHE:-build/engine}
ndk=${ANDROID_NDK_HOME:-$(ls -d "${ANDROID_HOME:?Set ANDROID_HOME or ANDROID_NDK_HOME}"/ndk/* | sort -V | tail -1)}
tools=$(ls -d "$ndk"/toolchains/llvm/prebuilt/*/bin | head -1)
mkdir -p "$cache"
[ -f "$cache/$file" ] || { curl -fL --retry 3 -o "$cache/$file.part" "https://github.com/ggml-org/llama.cpp/releases/download/$tag/$file" && mv "$cache/$file.part" "$cache/$file"; }
echo "$sum  $cache/$file" | sha256sum -c - || { echo "Delete that file and try again."; exit 1; }
from=$cache/$tag
mkdir -p "$from"
tar xzf "$cache/$file" -C "$from" --strip-components=1

libs=app/src/main/jniLibs/arm64-v8a
mkdir -p "$libs" app/src/main/assets/licenses
# Left out: other tools, and Qualcomm's optional ready-made graphics kernels, whose license is not open.
for name in llama-server-impl llama-common mtmd llama ggml ggml-base ggml-cpu ggml-rpc ggml-opencl ggml-hexagon; do
  "$tools/llvm-strip" --strip-unneeded -o "$libs/lib$name.so" "$from/lib/lib$name.so"
done
# These run on the AI chip itself, one for each generation of it. They stay as they came.
cp "$from"/lib/libggml-htp-v*.so "$libs/"
# A program is only allowed to run from an app if it is packed as one of its libraries.
"$tools/llvm-strip" -o "$libs/libllama-server.so" "$from/bin/llama-server"
cp "$from/LICENSE" app/src/main/assets/licenses/llama.cpp.txt
"$tools/aarch64-linux-android26-clang++" -shared -fPIC -O2 -Wall -Wextra -Werror -static-libstdc++ -Wl,-z,max-page-size=16384 -Wl,-soname,libinside.so \
  -o "$libs/libinside.so" app/src/main/cpp/inside.cpp -ldl
echo "The engine is ready to build in."
