/* WebAssembly glue: lets the page receive progress callbacks. */
#include "../core/include/psl.h"
__attribute__((import_module("env"), import_name("js_progress"))) void js_progress(double f);
static void hook(double f) { js_progress(f); }
__attribute__((export_name("psl_init"))) void psl_init(void) { psl_set_progress_hook(hook); }
