/* WebAssembly glue: lets the page receive progress callbacks. */
#include "../core/include/psl.h"
__attribute__((import_module("env"), import_name("js_progress"))) void js_progress(double f);
static void hook(double f) { js_progress(f); }
__attribute__((export_name("psl_init"))) void psl_init(void) { psl_set_progress_hook(hook); }
/* Same entry point with the handle as a double (handles are small integers,
   exact in a double), so no 64-bit integer crosses the JavaScript boundary. */
__attribute__((export_name("psl_dispatch_d"))) char *psl_dispatch_d(int op, double handle, const double *args, int nargs, const uint8_t *data, int ndata) {
  return psl_dispatch(op, (int64_t)handle, args, nargs, data, (size_t)ndata);
}
