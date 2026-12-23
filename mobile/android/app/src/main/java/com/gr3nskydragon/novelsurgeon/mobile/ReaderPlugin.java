package com.gr3nskydragon.novelsurgeon.mobile;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/** What src/voice/reading.ts calls to read aloud, with the voices on the phone that need no network. */
@CapacitorPlugin(name = "Reader")
public class ReaderPlugin extends Plugin {

    private static final AudioAttributes SPEECH = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build();

    private TextToSpeech voice;
    /** Whether the voice has started: null until Android says. */
    private Boolean started;
    private final List<Runnable> waiting = new ArrayList<>();
    private PluginCall speaking;
    private AudioFocusRequest focus;
    private int count;

    /** Everything here runs on the main thread, one thing at a time. */
    private void whenReady(PluginCall call, Runnable act) {
        getActivity().runOnUiThread(() -> {
            Runnable guarded = () -> {
                if (!Boolean.TRUE.equals(started)) {
                    call.reject("This phone has no voice set up. Look for text-to-speech in its settings.");
                    voice = null;
                    started = null;
                } else act.run();
            };
            if (started != null) {
                guarded.run();
                return;
            }
            waiting.add(guarded);
            if (voice != null) return;
            voice = new TextToSpeech(getContext(), status -> getActivity().runOnUiThread(() -> {
                started = status == TextToSpeech.SUCCESS;
                if (started) setUp();
                List<Runnable> now = new ArrayList<>(waiting);
                waiting.clear();
                for (Runnable next : now) next.run();
            }));
        });
    }

    private void setUp() {
        voice.setAudioAttributes(SPEECH);
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String id) {}

            @Override
            public void onDone(String id) {
                finish(id, null);
            }

            @Override
            public void onError(String id) {
                finish(id, "The voice stopped. Try another one.");
            }

            @Override
            public void onError(String id, int code) {
                onError(id);
            }
        });
    }

    private void finish(String id, String problem) {
        getActivity().runOnUiThread(() -> {
            if (speaking == null || !id.equals(String.valueOf(count))) return;
            PluginCall call = speaking;
            speaking = null;
            if (problem == null) call.resolve();
            else call.reject(problem);
        });
    }

    private Set<Voice> all() {
        Set<Voice> found = voice.getVoices();
        return found == null ? Collections.emptySet() : found;
    }

    private static boolean onPhone(Voice item) {
        return !item.isNetworkConnectionRequired() && !item.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED);
    }

    /** The voice asked for, else the phone's usual one, else any in its language. Never one that sends the words away. */
    private Voice pick(String name) {
        for (Voice item : all()) if (item.getName().equals(name) && onPhone(item)) return item;
        Voice usual = voice.getDefaultVoice();
        if (usual != null && onPhone(usual)) return usual;
        String language = (usual == null ? Locale.getDefault() : usual.getLocale()).getLanguage();
        for (Voice item : all()) if (onPhone(item) && item.getLocale().getLanguage().equals(language)) return item;
        return null;
    }

    @PluginMethod
    public void voices(PluginCall call) {
        whenReady(call, () -> {
            JSArray list = new JSArray();
            for (Voice item : all()) {
                if (!onPhone(item)) continue;
                JSObject one = new JSObject();
                one.put("id", item.getName());
                one.put("lang", item.getLocale().toLanguageTag());
                list.put(one);
            }
            JSObject reply = new JSObject();
            reply.put("voices", list);
            call.resolve(reply);
        });
    }

    /** Answers when the words have been said, or were stopped. */
    @PluginMethod
    public void speak(PluginCall call) {
        whenReady(call, () -> {
            hush();
            Voice chosen = pick(call.getString("voice", ""));
            if (chosen == null) {
                call.reject("This phone has no offline voice. One can be added in its text-to-speech settings.");
                return;
            }
            voice.setVoice(chosen);
            voice.setSpeechRate(call.getFloat("speed", 1f));
            holdSound();
            speaking = call;
            count += 1;
            if (voice.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, new Bundle(), String.valueOf(count)) != TextToSpeech.SUCCESS) {
                finish(String.valueOf(count), "The voice did not answer. Try another one.");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            hush();
            if (voice != null) voice.stop();
            releaseSound();
            call.resolve();
        });
    }

    /** Lets go of the line being said. */
    private void hush() {
        PluginCall call = speaking;
        speaking = null;
        if (call != null) call.resolve();
    }

    /** Quiets music, and hears of it when a call or another app wants the sound. */
    private void holdSound() {
        if (focus != null) return;
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            .setAudioAttributes(SPEECH)
            .setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(change -> {
                if (change < 0) notifyListeners("interrupted", new JSObject());
            })
            .build();
        audio().requestAudioFocus(focus);
    }

    private void releaseSound() {
        if (focus != null) audio().abandonAudioFocusRequest(focus);
        focus = null;
    }

    private AudioManager audio() {
        return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
    }

    @Override
    protected void handleOnDestroy() {
        releaseSound();
        if (voice != null) voice.shutdown();
    }
}
