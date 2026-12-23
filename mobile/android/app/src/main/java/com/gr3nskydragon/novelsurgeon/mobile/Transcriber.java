package com.gr3nskydragon.novelsurgeon.mobile;

import android.content.res.AssetManager;
import com.k2fsa.sherpa.onnx.OfflineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineMoonshineModelConfig;
import com.k2fsa.sherpa.onnx.OfflineRecognizer;
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig;
import com.k2fsa.sherpa.onnx.OfflineStream;

/** English speech to text with the Moonshine model, run on the phone. Audio goes nowhere else. */
final class Transcriber {

    static final int SAMPLE_RATE = 16000;
    private final OfflineRecognizer recognizer;

    /** The model is read from the app's assets, or from plain files when there are none. */
    Transcriber(AssetManager assets, String folder) {
        OfflineMoonshineModelConfig moonshine = new OfflineMoonshineModelConfig();
        moonshine.setEncoder(folder + "/encoder_model.ort");
        moonshine.setMergedDecoder(folder + "/decoder_model_merged.ort");
        OfflineModelConfig model = new OfflineModelConfig();
        model.setMoonshine(moonshine);
        model.setTokens(folder + "/tokens.txt");
        model.setNumThreads(Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() - 2)));
        OfflineRecognizerConfig config = new OfflineRecognizerConfig();
        config.setModelConfig(model);
        recognizer = new OfflineRecognizer(assets, config);
    }

    /** One phrase of 16-bit little-endian mono sound. */
    String write(byte[] pcm) {
        float[] samples = new float[pcm.length / 2];
        for (int i = 0; i < samples.length; i++) {
            samples[i] = (short) ((pcm[2 * i] & 0xff) | (pcm[2 * i + 1] << 8)) / 32768f;
        }
        OfflineStream stream = recognizer.createStream();
        try {
            stream.acceptWaveform(samples, SAMPLE_RATE);
            recognizer.decode(stream);
            return recognizer.getResult(stream).getText().trim();
        } finally {
            stream.release();
        }
    }
}
