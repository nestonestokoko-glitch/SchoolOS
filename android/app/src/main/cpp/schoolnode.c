#include <jni.h>
#include <android/log.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

// Exported by the upstream Node.js Mobile shared library.
extern int node_start(int, char **) __asm__("_ZN4node5StartEiPPc");

JNIEXPORT jint JNICALL Java_com_schoolos_mobile_LocalServer_start(
    JNIEnv *env, jclass cls, jstring runtime, jstring data, jstring token, jint port) {
    (void)cls;
    const char *r = (*env)->GetStringUTFChars(env, runtime, NULL);
    const char *d = (*env)->GetStringUTFChars(env, data, NULL);
    const char *t = (*env)->GetStringUTFChars(env, token, NULL);
    if (!r || !d || !t) return -1;
    char portbuf[16], db[4096], schema[4096], script[4096];
    snprintf(portbuf, sizeof(portbuf), "%d", port);
    snprintf(db, sizeof(db), "%s/schoolos.sqlite", d);
    snprintf(schema, sizeof(schema), "%s/database/offline-schema.sql", r);
    snprintf(script, sizeof(script), "%s/launcher.cjs", r);
    setenv("NODE_ENV", "production", 1);
    setenv("DB_DRIVER", "sqlite", 1);
    setenv("SCHOOLOS_DEVICE_MODE", "true", 1);
    setenv("SCHOOLOS_SQLITE_FILE", db, 1);
    setenv("SCHOOLOS_SQLITE_SCHEMA", schema, 1);
    setenv("SCHOOLOS_DEVICE_TOKEN", t, 1);
    setenv("PORT", portbuf, 1);
    setenv("HOSTNAME", "127.0.0.1", 1);
    setenv("NEXT_TELEMETRY_DISABLED", "1", 1);
    setenv("NODE_OPTIONS", "--stack-size=32768", 1);
    setenv("HOME", d, 1);
    setenv("TMPDIR", d, 1);
    int result = -1;
    if (chdir(r) == 0) {
        char *argv[] = {"schoolos", script, NULL};
        result = node_start(2, argv);
    }
    __android_log_print(ANDROID_LOG_ERROR, "SchoolOS", "Local server exited: %d", result);
    (*env)->ReleaseStringUTFChars(env, runtime, r);
    (*env)->ReleaseStringUTFChars(env, data, d);
    (*env)->ReleaseStringUTFChars(env, token, t);
    return result;
}
