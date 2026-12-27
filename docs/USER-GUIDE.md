# User guide

Pocket Sound Lab has six sections, reached from the bar at the bottom of a phone screen or the rail on the left of a tablet or computer. Every measured value has an explanation behind its "i" button.

## Live Sound
Press Start to measure from the microphone. The large number is the fast (125 ms) level. MIN, MAX, Leq (the average energy level since Start) and the dominant frequency are underneath, and the chart shows a scrolling spectrogram, the spectrum, the waveform or the level over time. Pause holds the readings, Reset starts the statistics again, Stop ends the measurement.

Levels are digital (dBFS: decibels below the largest value the microphone input can deliver) until you calibrate. With a calibration profile active, levels read in dB SPL and the A-weighted level, exposure (LAE) and the NIOSH noise dose appear. The Microphone card says exactly what the phone granted: sample rate, format, and whether automatic gain, noise suppression and echo cancellation are off.

To record, press Record before Start and pick a length. Stop saves the recording as a WAV file and opens it in File Analysis. Updates per second and the FFT size change how often and how finely the display is computed.

## File Analysis
Open one or more MP3 or WAV files (mono or stereo). The original files are never changed. The file is analysed straight away with the settings under the tune button. Results are grouped (Levels, Loudness, Weighted levels, Spectrum, Pitch and harmonics, Time and rhythm, Stereo, Frequency bands, Analysis record, File details); open a group to see its values.

Charts: choose from 13 kinds (waveform, spectrogram, spectrum, power spectral density, bands, octave and third-octave bands, envelope, autocorrelation, pitch, loudness over time, stereo comparison, harmonics, feature over time). Drag to pan, pinch or use the buttons to zoom, move a finger or the pointer over a chart to read values, and save a chart as PNG.

To analyse part of a file, press Select segment and drag across a time chart, then Analyse segment. The play button plays the file; with Loop segment on, playback repeats the selected part.

The export button saves the analysis as CSV or JSON, the chart as PNG, adds the file to a research project, makes a test signal (sine, harmonic, noise, chirp, modulated, clipped, stereo), or closes the file. Settings: FFT size, window, overlap, frequency range, channel (mono mix, left, right), pitch range, silence threshold, custom bands.

## Research Laboratory
A project collects recordings; each recording, or each segment you define, is one observation. Add files, choose their sound category (or your own), then Analyse all. The dataset table shows the observations with their acoustic values; tap a row to fill in participant, session, presentation order, condition, group, baseline, playback volume, listening time, equipment, environment and notes, and the values of your own variables.

Your own variables: add ratings (for example pleasantness 1–7), externally measured physiological values (heart rate from a chest strap, blood pressure from a cuff), conditions or other measurements, or import them from CSV: one row per recording (a column named recording with the file name) or per observation (observation_id); with participant and session columns, each participant and session becomes its own observation. The app never measures physiology through the microphone; these values come from you.

Statistics: correlation matrix (Spearman or Pearson, with corrections for many comparisons), scatter plot with regression line and residuals, group comparison (box plots, ANOVA, Kruskal-Wallis, and with two groups Welch's t and Mann-Whitney with effect sizes), PCA (scores and loadings) and descriptive statistics with a histogram. Filter by category, condition or participant. Warnings appear when samples are small, observations repeat, assumptions are doubtful or a correlation could be confounded.

Exports: dataset CSV, project JSON, statistics CSV and JSON, and a self-contained interactive HTML report. "Open the demonstration study" builds a ready-made study from the app's 20 synthetic sample sounds (acoustic variables only).

## Saved Projects
Open, rename, duplicate, delete, export as ZIP (project, results, dataset, audio and report) and import a ZIP.

## Knowledge Database
Topics on the physics of sound, hearing, cognition and emotion, sound and health, and research methods. Each topic is marked Established, Preliminary or Unverified hypothesis and lists its references with DOI links. Search covers titles, text and references.

## Settings and Calibration
Calibration: hold the phone next to a sound level meter or acoustic calibrator playing a steady tone, type the reference level and frequency, and press Measure. The app measures for 5 seconds and saves a profile with the offset, date, frequency and microphone configuration. Or type an offset by hand. One-point calibration is correct only at that frequency and level, for the same phone, microphone setting and sample rate; it does not make the phone a certified sound level meter.

Also: analysis defaults, theme (dark or light, both high contrast), text size, where exports are saved (Download/SoundLab on Android, downloads in a browser, or a folder chosen each time), the computation engine (on Android: native or WebAssembly), a benchmark on this device, and deleting all data.

## Where files go
Android: Download/SoundLab/ (or the folder you choose). An existing file is replaced only after you confirm. Browser: your downloads folder. Recordings, projects and results are stored inside the app on your device until you delete them.
