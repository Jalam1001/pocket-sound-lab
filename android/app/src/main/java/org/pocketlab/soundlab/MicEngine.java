package org.pocketlab.soundlab;

import android.content.Context;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.media.audiofx.AcousticEchoCanceler;
import android.media.audiofx.AutomaticGainControl;
import android.media.audiofx.NoiseSuppressor;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/**
 * Live microphone measurement. AudioRecord feeds the C live analyser
 * directly; snapshots go to the page. The unprocessed source is used when
 * the phone supports it, and the phone's automatic gain control, noise
 * suppression and echo cancellation are switched off where they exist.
 * Everything actually granted is reported back.
 */
final class MicEngine {
    interface Sink { void snapshot(String json); void stopped(String json); }

    private final Context ctx;
    private final Sink sink;
    private AudioRecord rec;
    private Thread thread;
    private volatile boolean running, paused;
    private long live;
    private int rate, updateMs;
    private boolean useFloat;
    private RandomAccessFile wav;
    private File wavFile;
    private long wavFrames, maxFrames;
    private JSONObject config;

    MicEngine(Context ctx, Sink sink) { this.ctx = ctx; this.sink = sink; }

    synchronized JSONObject start(JSONObject req, File recDir) throws Exception {
        if (running) throw new IllegalStateException("already running");
        updateMs = Math.max(30, req.optInt("updateMs", 100));
        AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
        boolean unprocessed = Build.VERSION.SDK_INT >= 24 && "true".equals(am.getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED));
        int source = unprocessed ? MediaRecorder.AudioSource.UNPROCESSED : MediaRecorder.AudioSource.VOICE_RECOGNITION;
        String nativeRate = am.getProperty(AudioManager.PROPERTY_OUTPUT_SAMPLE_RATE);
        int[] rates = {48000, 44100};
        AudioRecord r = null;
        for (int enc : new int[]{AudioFormat.ENCODING_PCM_FLOAT, AudioFormat.ENCODING_PCM_16BIT}) {
            for (int fs : rates) {
                int min = AudioRecord.getMinBufferSize(fs, AudioFormat.CHANNEL_IN_MONO, enc);
                if (min <= 0) continue;
                try {
                    AudioRecord t = new AudioRecord(source, fs, AudioFormat.CHANNEL_IN_MONO, enc, Math.max(min * 4, fs / 5 * (enc == AudioFormat.ENCODING_PCM_FLOAT ? 4 : 2)));
                    if (t.getState() == AudioRecord.STATE_INITIALIZED) { r = t; rate = fs; useFloat = enc == AudioFormat.ENCODING_PCM_FLOAT; break; }
                    t.release();
                } catch (Exception ignored) { }
            }
            if (r != null) break;
        }
        if (r == null) throw new IllegalStateException("the microphone could not be opened");
        rec = r;
        int sid = rec.getAudioSessionId();
        String agc = effect(AutomaticGainControl.isAvailable(), () -> AutomaticGainControl.create(sid));
        String ns = effect(NoiseSuppressor.isAvailable(), () -> NoiseSuppressor.create(sid));
        String aec = effect(AcousticEchoCanceler.isAvailable(), () -> AcousticEchoCanceler.create(sid));

        JSONArray pa = req.getJSONArray("params");
        double[] args = new double[pa.length() + 2];
        args[0] = rate; args[1] = updateMs / 1000.0;
        for (int i = 0; i < pa.length(); i++) args[i + 2] = pa.optDouble(i, 0);
        JSONObject c = new JSONObject(Engine.dispatch(Engine.OP_LIVE_CREATE, 0, args, null));
        if (!c.optBoolean("ok")) { rec.release(); rec = null; throw new IllegalStateException(c.optString("error")); }
        live = c.getLong("handle");

        wav = null; wavFrames = 0;
        if (req.optBoolean("record")) {
            recDir.mkdirs();
            wavFile = new File(recDir, "recording_" + System.currentTimeMillis() + ".wav");
            wav = new RandomAccessFile(wavFile, "rw"); wav.setLength(0); wav.write(new byte[44]);
            double secs = req.optDouble("recordSeconds", 0);
            maxFrames = secs > 0 ? (long) (secs * rate) : Long.MAX_VALUE;
        }
        config = new JSONObject();
        config.put("source", unprocessed ? "Android AudioRecord, UNPROCESSED source" : "Android AudioRecord, VOICE_RECOGNITION source (this phone reports no unprocessed source)");
        config.put("sample_rate", rate);
        config.put("device_rate", nativeRate == null ? JSONObject.NULL : Integer.valueOf(nativeRate));
        config.put("channels", 1);
        config.put("encoding", useFloat ? "32-bit float" : "16-bit PCM");
        config.put("unprocessed_supported", unprocessed);
        config.put("auto_gain", agc);
        config.put("noise_suppression", ns);
        config.put("echo_cancellation", aec);
        config.put("buffer_frames", rec.getBufferSizeInFrames());
        rec.startRecording();
        if (rec.getRecordingState() != AudioRecord.RECORDSTATE_RECORDING) { stopQuietly(); throw new IllegalStateException("recording did not start (the microphone may be in use by another app)"); }
        if (Build.VERSION.SDK_INT >= 24) {
            AudioDeviceInfo d = rec.getRoutedDevice();
            if (d != null) config.put("device", d.getProductName() + " (" + typeName(d.getType()) + ")");
        }
        config.put("note", unprocessed ? "" : "Android may apply its own filtering on this source.");
        running = true; paused = false;
        thread = new Thread(this::loop, "psl-mic");
        thread.setPriority(Thread.MAX_PRIORITY);
        thread.start();
        return config;
    }

    private interface EffectMaker { android.media.audiofx.AudioEffect make(); }
    /** Switches a platform effect off if the phone attached it; reports the state. */
    private static String effect(boolean available, EffectMaker m) {
        if (!available) return "not present";
        try {
            android.media.audiofx.AudioEffect e = m.make();
            if (e == null) return "not present";
            e.setEnabled(false);
            boolean on = e.getEnabled();
            e.release();
            return on ? "on (could not be switched off)" : "off";
        } catch (Exception ex) { return "unknown"; }
    }
    private static String typeName(int t) {
        switch (t) {
            case AudioDeviceInfo.TYPE_BUILTIN_MIC: return "built-in microphone";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET: return "wired headset";
            case AudioDeviceInfo.TYPE_USB_DEVICE: case AudioDeviceInfo.TYPE_USB_HEADSET: return "USB";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO: return "Bluetooth";
            default: return "type " + t;
        }
    }

    private void loop() {
        int block = rate / 50; // 20 ms
        float[] f = new float[block];
        short[] s = useFloat ? null : new short[block];
        ByteBuffer bb = ByteBuffer.allocate(block * 4).order(ByteOrder.LITTLE_ENDIAN);
        long nextSnap = System.nanoTime() + updateMs * 1_000_000L;
        String stopReason = null;
        while (running) {
            int n = useFloat ? rec.read(f, 0, block, AudioRecord.READ_BLOCKING) : rec.read(s, 0, block);
            if (n < 0) { stopReason = "the microphone stopped (error " + n + ")"; break; }
            if (n == 0) continue;
            if (!useFloat) for (int i = 0; i < n; i++) f[i] = s[i] / 32768f;
            if (paused) continue;
            Engine.liveFeed(live, f, n);
            if (wav != null && wavFrames < maxFrames) {
                int m = (int) Math.min(n, maxFrames - wavFrames);
                bb.clear();
                if (useFloat) for (int i = 0; i < m; i++) bb.putFloat(f[i]); else for (int i = 0; i < m; i++) bb.putShort(s[i]);
                try { wav.write(bb.array(), 0, bb.position()); } catch (IOException e) { stopReason = "recording failed: " + e.getMessage(); break; }
                wavFrames += m;
                if (wavFrames >= maxFrames) sink.stopped("{\"recordFull\":true}");
            }
            long now = System.nanoTime();
            if (now >= nextSnap) {
                nextSnap = now + updateMs * 1_000_000L;
                sink.snapshot(Engine.dispatch(Engine.OP_LIVE_SNAPSHOT, live, null, null));
            }
        }
        if (stopReason != null) {
            try { sink.stopped(new JSONObject().put("error", stopReason).toString()); } catch (Exception ignored) { }
        }
    }

    void pause(boolean on) { paused = on; }
    void reset() { if (live != 0) Engine.dispatch(Engine.OP_LIVE_RESET, live, null, null); }
    boolean isRunning() { return running; }

    /** Stops; returns the recording file (or null) and its length. */
    synchronized JSONObject stop() throws Exception {
        running = false;
        if (thread != null) { thread.join(2000); thread = null; }
        JSONObject out = new JSONObject();
        out.put("ok", true);
        if (wav != null) {
            finishWav();
            out.put("file", wavFile.getName());
            out.put("rate", rate);
            out.put("seconds", wavFrames / (double) rate);
            out.put("format", useFloat ? "32-bit float" : "16-bit PCM");
        }
        stopQuietly();
        return out;
    }
    private void finishWav() throws IOException {
        int bps = useFloat ? 4 : 2;
        long data = wavFrames * bps;
        ByteBuffer h = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN);
        h.put("RIFF".getBytes()).putInt((int) (36 + data)).put("WAVE".getBytes()).put("fmt ".getBytes()).putInt(16)
         .putShort((short) (useFloat ? 3 : 1)).putShort((short) 1).putInt(rate).putInt(rate * bps).putShort((short) bps).putShort((short) (bps * 8))
         .put("data".getBytes()).putInt((int) data);
        wav.seek(0); wav.write(h.array()); wav.close(); wav = null;
    }
    private void stopQuietly() {
        try { if (rec != null) { rec.stop(); rec.release(); } } catch (Exception ignored) { }
        rec = null;
        if (live != 0) { Engine.dispatch(Engine.OP_LIVE_DESTROY, live, null, null); live = 0; }
        if (wav != null) { try { wav.close(); } catch (IOException ignored) { } wav = null; }
    }
}
