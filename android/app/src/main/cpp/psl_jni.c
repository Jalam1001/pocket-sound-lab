/* JNI bridge: the Android app reaches the same psl_dispatch() as the
 * WebAssembly build, with the same arguments. */
#include <jni.h>
#include <stdlib.h>
#include <string.h>
#include "../../../../../core/include/psl.h"

static JavaVM *g_vm;
static jobject g_obj;      /* NativeEngine instance receiving progress */
static jmethodID g_prog;

static void progress(double f) {
  JNIEnv *env;
  if (!g_vm || !g_obj) return;
  if ((*g_vm)->GetEnv(g_vm, (void **)&env, JNI_VERSION_1_6) != JNI_OK) return;
  (*env)->CallVoidMethod(env, g_obj, g_prog, f);
}

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *r) { g_vm = vm; return JNI_VERSION_1_6; }

JNIEXPORT void JNICALL Java_org_pocketlab_soundlab_Engine_nativeInit(JNIEnv *env, jobject self) {
  if (g_obj) (*env)->DeleteGlobalRef(env, g_obj);
  g_obj = (*env)->NewGlobalRef(env, self);
  jclass c = (*env)->GetObjectClass(env, self);
  g_prog = (*env)->GetMethodID(env, c, "onProgress", "(D)V");
  psl_set_progress_hook(progress);
}

JNIEXPORT jstring JNICALL Java_org_pocketlab_soundlab_Engine_dispatch(JNIEnv *env, jclass cls, jint op, jlong handle, jdoubleArray args, jbyteArray data) {
  jsize na = args ? (*env)->GetArrayLength(env, args) : 0;
  jsize nd = data ? (*env)->GetArrayLength(env, data) : 0;
  double *a = na ? (*env)->GetDoubleArrayElements(env, args, NULL) : NULL;
  jbyte *d = nd ? (*env)->GetByteArrayElements(env, data, NULL) : NULL;
  char *out = psl_dispatch(op, handle, a, na, (const uint8_t *)d, (size_t)nd);
  if (a) (*env)->ReleaseDoubleArrayElements(env, args, a, JNI_ABORT);
  if (d) (*env)->ReleaseByteArrayElements(env, data, d, JNI_ABORT);
  jstring s = (*env)->NewStringUTF(env, out ? out : "{\"ok\":false,\"error\":\"engine returned nothing\"}");
  psl_free(out);
  return s;
}

/* Live feed straight from the microphone thread, without copying to bytes. */
JNIEXPORT void JNICALL Java_org_pocketlab_soundlab_Engine_liveFeed(JNIEnv *env, jclass cls, jlong handle, jfloatArray buf, jint n) {
  jfloat *f = (*env)->GetFloatArrayElements(env, buf, NULL);
  char *out = psl_dispatch(PSL_OP_LIVE_FEED, handle, NULL, 0, (const uint8_t *)f, (size_t)n * sizeof(float));
  (*env)->ReleaseFloatArrayElements(env, buf, f, JNI_ABORT);
  psl_free(out);
}

JNIEXPORT void JNICALL Java_org_pocketlab_soundlab_Engine_cancel(JNIEnv *env, jclass cls, jboolean on) { psl_request_cancel(on ? 1 : 0); }
