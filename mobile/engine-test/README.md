# Scribe Test

A throwaway app that answers one question before handwriting transcription goes into Apprentice: may an installed app use a phone's AI chip or graphics chip to read a page? It is an app of its own and never touches Apprentice.

It reads one page with [GLM-OCR](https://huggingface.co/ggml-org/GLM-OCR-GGUF) (MIT) on [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT). It stops at the first chip that works, unless *Try every chip* is on. Each is tried inside the app (`cpp/inside.cpp`), then as a separate program if that fails. The app talks to the engine over a socket in its own folder, so no port is open. *Share report* has the engine's log, but never the words of your own photo.

```sh
export ANDROID_HOME=...      # with an NDK in it
scripts/fetch-engine.sh      # once: downloads the engine (73 MB)
./gradlew assembleDebug
```

`app/test.keystore` is a well-known test key, not Apprentice's. It lets a newer test install over an older one.
