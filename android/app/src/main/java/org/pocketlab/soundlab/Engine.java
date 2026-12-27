package org.pocketlab.soundlab;

/** The shared C engine (libpsl.so), the same code as the WebAssembly build. */
final class Engine {
    static { System.loadLibrary("psl"); }

    interface Progress { void onProgress(double f); }
    private static volatile Progress progress;
    private static final Engine INSTANCE = new Engine();

    private Engine() { nativeInit(); }
    static Engine get() { return INSTANCE; }
    static void setProgress(Progress p) { progress = p; }

    /** Called from C during long analyses. */
    @SuppressWarnings("unused")
    void onProgress(double f) { Progress p = progress; if (p != null) p.onProgress(f); }

    private native void nativeInit();
    static native String dispatch(int op, long handle, double[] args, byte[] data);
    static native void liveFeed(long handle, float[] buf, int n);
    static native void cancel(boolean on);

    // Operation numbers: core/include/psl.h
    static final int OP_VERSION = 0, OP_LIVE_CREATE = 5, OP_LIVE_SNAPSHOT = 7, OP_LIVE_RESET = 8, OP_LIVE_DESTROY = 9;
}
