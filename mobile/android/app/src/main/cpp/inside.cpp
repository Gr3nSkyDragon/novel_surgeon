// Runs the engine's server inside an app process, rather than as a program of its own.
#include <dlfcn.h>
#include <fcntl.h>
#include <jni.h>
#include <stdio.h>
#include <stdlib.h>
#include <unistd.h>

#include <string>
#include <vector>

static std::string text(JNIEnv *env, jobjectArray from, jsize at) {
    auto item = (jstring) env->GetObjectArrayElement(from, at);
    const char *chars = env->GetStringUTFChars(item, nullptr);
    std::string out(chars);
    env->ReleaseStringUTFChars(item, chars);
    env->DeleteLocalRef(item);
    return out;
}

// given[0] is the log file, then names and values for the environment up to an empty one, then the command.
extern "C" JNIEXPORT jint JNICALL
Java_com_gr3nskydragon_novelsurgeon_mobile_PageEngineService_run(JNIEnv *env, jclass, jobjectArray given) {
    std::vector<std::string> all;
    for (jsize at = 0; at < env->GetArrayLength(given); at++) all.push_back(text(env, given, at));

    int log = open(all[0].c_str(), O_WRONLY | O_CREAT | O_APPEND, 0600);
    if (log >= 0) {
        dup2(log, STDOUT_FILENO);
        dup2(log, STDERR_FILENO);
        close(log);
    }
    setvbuf(stdout, nullptr, _IOLBF, 0);

    size_t at = 1;
    for (; at + 1 < all.size() && !all[at].empty(); at += 2) setenv(all[at].c_str(), all[at + 1].c_str(), 1);
    at++;

    std::vector<char *> argv;
    for (; at < all.size(); at++) argv.push_back(all[at].data());
    int argc = (int) argv.size();
    argv.push_back(nullptr);

    void *engine = dlopen("libllama-server-impl.so", RTLD_NOW);
    if (!engine) {
        fprintf(stderr, "error: %s\n", dlerror());
        return 126;
    }
    // int llama_server(int, char **)
    auto serve = (int (*)(int, char **)) dlsym(engine, "_Z12llama_serveriPPc");
    if (!serve) {
        fprintf(stderr, "error: %s\n", dlerror());
        return 127;
    }
    int code = serve(argc, argv.data());
    fflush(nullptr);
    return code;
}
