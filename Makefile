# Host build of the shared engine and its command-line front end.
CC ?= cc
CFLAGS ?= -O2 -ffp-contract=off -std=c11 -D_POSIX_C_SOURCE=200809L -Wall -Wextra -Wno-unused-parameter -Wno-sign-compare -Wno-unused-function
SRC = core/src/jsonw.c core/src/dsp.c core/src/decoder.c core/src/analyzer.c core/src/live.c core/src/signals.c core/src/dispatch.c research/src/stats.c
build/psl_cli: $(SRC) tools/psl_cli.c core/src/psl_internal.h core/include/psl.h
	mkdir -p build
	$(CC) $(CFLAGS) -o $@ $(SRC) tools/psl_cli.c -lm -lpthread
clean:
	rm -rf build
