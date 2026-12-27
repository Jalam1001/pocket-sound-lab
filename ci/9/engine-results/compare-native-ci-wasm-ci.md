# native-ci versus wasm-ci: same files, same settings

447693 numbers compared over 44 audio files and 32 statistics runs; 445374 identical (99.4820%). Largest relative difference: 0.0241.

Differences larger than rounding (|a−b| > 1e-9 × max(1, |a|, |b|)): 1. Every other difference is in the last digits of a value that is practically zero, from the different maths libraries (glibc on the host, WASI libc in WebAssembly).

Feature values are the numbers in the results table (features, bands, peaks, harmonics); the other numbers are chart series. Relative differences are |a-b|/|a|; values near zero (below about 1e-9) can show large relative differences from last-digit rounding.

| File | Feature values | Identical | Largest feature difference (relative) | All numbers | Identical | Largest absolute difference | Spectrogram bytes identical |
|---|---|---|---|---|---|---|---|
| samples/audio/bell_strike.wav | 310 | 310 | 0 | 8779 | 8779 | 0 | yes |
| samples/audio/birds_chorus.mp3 | 258 | 258 | 0 | 8386 | 8386 | 0 | yes |
| samples/audio/birds_chorus.wav | 258 | 258 | 0 | 8382 | 8382 | 0 | yes |
| samples/audio/birds_sparse.wav | 258 | 258 | 0 | 8374 | 8374 | 0 | yes |
| samples/audio/birds_trill.wav | 262 | 262 | 0 | 8380 | 8380 | 0 | yes |
| samples/audio/chant_drone.wav | 324 | 324 | 0 | 8821 | 8821 | 0 | yes |
| samples/audio/city_hum.wav | 306 | 306 | 0 | 8681 | 8681 | 0 | yes |
| samples/audio/fan_desk.wav | 264 | 264 | 0 | 8405 | 8405 | 0 | yes |
| samples/audio/hum_mains.wav | 326 | 326 | 0 | 8874 | 8874 | 0 | yes |
| samples/audio/machine_drill.wav | 324 | 324 | 0 | 8873 | 8873 | 0 | yes |
| samples/audio/machine_motor.wav | 324 | 324 | 0 | 8851 | 8851 | 0 | yes |
| samples/audio/machine_pump.wav | 324 | 324 | 0 | 8831 | 8831 | 0 | yes |
| samples/audio/rain_heavy.wav | 256 | 256 | 0 | 8400 | 8400 | 0 | yes |
| samples/audio/rain_light.wav | 256 | 256 | 0 | 8443 | 8443 | 0 | yes |
| samples/audio/rain_steady.wav | 256 | 256 | 0 | 8407 | 8407 | 0 | yes |
| samples/audio/rhythm_120.mp3 | 258 | 258 | 0 | 8282 | 8282 | 0 | yes |
| samples/audio/rhythm_120.wav | 258 | 258 | 0 | 8128 | 8128 | 0 | yes |
| samples/audio/river_low.wav | 256 | 256 | 0 | 8397 | 8397 | 0 | yes |
| samples/audio/stereo_birds_wind.wav | 271 | 271 | 0 | 13774 | 13774 | 0 | yes |
| samples/audio/stream_fast.wav | 256 | 256 | 0 | 8399 | 8399 | 0 | yes |
| samples/audio/stream_small.wav | 256 | 256 | 0 | 8400 | 8400 | 0 | yes |
| samples/audio/tone_440.wav | 301 | 301 | 0 | 8798 | 8798 | 0 | yes |
| samples/audio/traffic_heavy.wav | 256 | 256 | 0 | 8403 | 8403 | 0 | yes |
| samples/audio/traffic_light.wav | 301 | 301 | 0 | 8514 | 8514 | 0 | yes |
| samples/audio/wind_gusty.wav | 256 | 256 | 0 | 8398 | 8398 | 0 | yes |
| samples/audio/wind_soft.wav | 256 | 256 | 0 | 8405 | 8405 | 0 | yes |
| samples/audio/wind_strong.wav | 256 | 256 | 0 | 8401 | 8401 | 0 | yes |
| tests/signals/am_1000Hz_4Hz_44k.wav | 301 | 300 | 0.00046 | 11950 | 11949 | 1e-14 | yes |
| tests/signals/chirp_100-8000Hz_44k.wav | 301 | 301 | 0 | 11999 | 11999 | 0 | yes |
| tests/signals/clicks_120bpm_44k.wav | 258 | 258 | 0 | 10151 | 9347 | 3.03e-17 | yes |
| tests/signals/clipped_sine_440Hz_44k.wav | 320 | 320 | 0 | 9355 | 9355 | 0 | yes |
| tests/signals/fm_1000Hz_5Hz_100dev_44k.wav | 300 | 300 | 0 | 12049 | 12049 | 0 | yes |
| tests/signals/harmonic_220Hz_8_44k.wav | 314 | 314 | 0 | 11963 | 11963 | 0 | yes |
| tests/signals/multitone_440_1000_3000_44k.wav | 304 | 304 | 0 | 11953 | 11953 | 0 | yes |
| tests/signals/pink_noise_rms0.1_44k.wav | 258 | 258 | 0 | 16091 | 16091 | 0 | yes |
| tests/signals/silence_44k.wav | 125 | 125 | 0 | 5974 | 5974 | 0 | yes |
| tests/signals/sine_1000Hz_-6dBFS_48k.wav | 298 | 296 | 0.00011 | 12097 | 11940 | 1e-12 | yes |
| tests/signals/sine_1000Hz_16bit_44k.wav | 298 | 298 | 0 | 9333 | 9333 | 0 | yes |
| tests/signals/sine_100Hz_48k.wav | 298 | 295 | 0.0767 | 12097 | 11081 | 2.6e-14 | yes |
| tests/signals/sine_10kHz_48k.wav | 298 | 296 | 0.00446 | 12097 | 11799 | 3e-14 | yes |
| tests/signals/sine_997Hz_0dBFS_48k.wav | 298 | 298 | 0 | 12097 | 12095 | 1.4e-18 | yes |
| tests/signals/stereo_500Hz_phase90_48k.wav | 311 | 310 | 0.333 | 17614 | 17612 | 0.001 | yes |
| tests/signals/stereo_noise_delay_1ms_48k.wav | 311 | 309 | 0.000284 | 17614 | 17581 | 1e-16 | yes |
| tests/signals/white_noise_rms0.1_44k.wav | 256 | 256 | 0 | 15057 | 15057 | 0 | yes |

| Dataset | Statistic | Numbers | Identical | Largest relative difference |
|---|---|---|---|---|
| constant_variable.csv | corr 0 0 3 0 | 14 | 14 | 0 |
| constant_variable.csv | corr 1 0 3 0 | 14 | 14 | 0 |
| constant_variable.csv | describe | 30 | 30 | 0 |
| constant_variable.csv | pca 1 | 0 | 0 | 0 |
| correlation_known.csv | corr 0 0 3 0 | 208 | 208 | 0 |
| correlation_known.csv | corr 1 0 3 0 | 204 | 204 | 0 |
| correlation_known.csv | describe | 55 | 55 | 0 |
| correlation_known.csv | pca 1 | 460 | 460 | 0 |
| correlation_missing.csv | corr 0 0 3 0 | 208 | 208 | 0 |
| correlation_missing.csv | corr 1 0 3 0 | 204 | 204 | 0 |
| correlation_missing.csv | describe | 55 | 55 | 0 |
| correlation_missing.csv | pca 1 | 436 | 436 | 0 |
| describe.csv | corr 0 0 3 0 | 0 | 0 | 0 |
| describe.csv | corr 1 0 3 0 | 0 | 0 | 0 |
| describe.csv | describe | 33 | 33 | 0 |
| describe.csv | pca 1 | 0 | 0 | 0 |
| groups_three.csv | corr 0 0 3 0 | 24 | 24 | 0 |
| groups_three.csv | corr 1 0 3 0 | 24 | 24 | 0 |
| groups_three.csv | describe | 35 | 35 | 0 |
| groups_three.csv | pca 1 | 200 | 200 | 0 |
| groups_two.csv | corr 0 0 3 0 | 24 | 22 | 3.5e-15 |
| groups_two.csv | corr 1 0 3 0 | 24 | 20 | 1e-14 |
| groups_two.csv | describe | 32 | 32 | 0 |
| groups_two.csv | pca 1 | 140 | 140 | 0 |
| regression_known.csv | corr 0 0 3 0 | 24 | 24 | 0 |
| regression_known.csv | corr 1 0 3 0 | 24 | 24 | 0 |
| regression_known.csv | describe | 37 | 37 | 0 |
| regression_known.csv | pca 1 | 197 | 197 | 0 |
| regression_outlier.csv | corr 0 0 3 0 | 24 | 24 | 0 |
| regression_outlier.csv | corr 1 0 3 0 | 24 | 24 | 0 |
| regression_outlier.csv | describe | 65 | 65 | 0 |
| regression_outlier.csv | pca 1 | 197 | 197 | 0 |
