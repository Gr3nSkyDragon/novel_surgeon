#!/usr/bin/env bash
# Downloads the speech engine and its English model into the Android project.
# They are too big for git. Engine: sherpa-onnx (Apache 2.0). Model: Moonshine base English (MIT).
set -euo pipefail
cd "$(dirname "$0")/.."
from=https://github.com/k2-fsa/sherpa-onnx/releases/download
engine=sherpa-onnx-2.0.4.aar
model=sherpa-onnx-moonshine-base-en-quantized-2026-02-27
cache=${SPEECH_CACHE:-node_modules/.cache/speech}
mkdir -p "$cache" android/app/libs android/app/src/main/assets/speech
get() { # url file sha256
  [ -f "$cache/$2" ] || curl -fL --retry 3 -o "$cache/$2.part" "$1" && { [ ! -f "$cache/$2.part" ] || mv "$cache/$2.part" "$cache/$2"; }
  echo "$3  $cache/$2" | sha256sum -c - || { rm -f "$cache/$2"; exit 1; }
}
get "$from/v2.0.4/$engine" "$engine" 1a0408dd0b315e20c2f7a340476c56e5581e923f44e0dc38e9f7750640905efc
get "$from/asr-models/$model.tar.bz2" "$model.tar.bz2" 43232c1d13013d37317163baec3135bd771a186a4356f28c889bab453bb0e891
cp "$cache/$engine" android/app/libs/
tar xjf "$cache/$model.tar.bz2" -C android/app/src/main/assets/speech --strip-components=1 --exclude='*/test_wavs*'
echo "Speech is ready to build in."
