#!/usr/bin/env bash
# Downloads the engine that reads handwritten pages (llama.cpp, MIT) into the Android project.
# Its model is not in the app: the phone downloads it when it is first wanted.
# Needs the Android NDK: set ANDROID_NDK_HOME, or have one under ANDROID_HOME/ndk.
set -euo pipefail
cd "$(dirname "$0")/.."
tag=b13721
file=llama-$tag-bin-android-arm64-snapdragon.tar.gz
cache=${READER_CACHE:-node_modules/.cache/reader}
ndk=${ANDROID_NDK_HOME:-$(ls -d "${ANDROID_HOME:?Set ANDROID_HOME or ANDROID_NDK_HOME}"/ndk/* | sort -V | tail -1)}
tools=$(ls -d "$ndk"/toolchains/llvm/prebuilt/*/bin | head -1)
from=$cache/$tag
libs=android/app/src/main/jniLibs/arm64-v8a
licenses=android/app/src/main/assets/licenses
mkdir -p "$from" "$libs" "$licenses"
[ -f "$cache/$file" ] || { curl -fL --retry 3 -o "$cache/$file.part" "https://github.com/ggml-org/llama.cpp/releases/download/$tag/$file" && mv "$cache/$file.part" "$cache/$file"; }
echo "a2e3b7aedb7ee1827fab46d8f9c4f7531ce4004619b03058baf87e2f36620982  $cache/$file" | sha256sum -c - || { echo "Delete that file and try again."; exit 1; }
tar xzf "$cache/$file" -C "$from" --strip-components=1
# Left out: other tools, and Qualcomm's optional ready-made graphics kernels, whose license is not open.
for name in llama-server-impl llama-common mtmd llama ggml ggml-base ggml-cpu ggml-rpc ggml-opencl ggml-hexagon; do
  "$tools/llvm-strip" --strip-unneeded -o "$libs/lib$name.so" "$from/lib/lib$name.so"
done
# These run on the AI chip itself, one for each generation of it. They stay as they came.
cp "$from"/lib/libggml-htp-v*.so "$libs/"
cp "$from/LICENSE" "$licenses/llama.cpp.txt"
"$tools/aarch64-linux-android26-clang++" -shared -fPIC -O2 -Wall -Wextra -Werror -static-libstdc++ -Wl,-s -Wl,-z,max-page-size=16384 -Wl,-soname,libinside.so \
  -o "$libs/libinside.so" android/app/src/main/cpp/inside.cpp -ldl
echo "The page reader is ready to build in."
