#!/usr/bin/env python3
"""Builds knowledge/knowledge.json (and a copy for the app) from the entries
below. Every reference has a DOI or an official URL; tools/check_references.py
(run in CI) checks each one against Crossref or the publisher's site.

Evidence labels:
  established  - textbook or standard knowledge, consistent findings
  preliminary  - supported by some studies or meta-analyses, with limits
  hypothesis   - proposed, popular or plausible, but not established
"""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

R = {}
def ref(key, authors, year, title, venue, doi=None, url=None, kind="article"):
    R[key] = dict(authors=authors, year=year, title=title, venue=venue, doi=doi, url=url or (f"https://doi.org/{doi}" if doi else None), type=kind)

# ---------------- references ----------------
ref("cooley1965", "Cooley JW, Tukey JW", 1965, "An algorithm for the machine calculation of complex Fourier series", "Mathematics of Computation 19(90):297-301", "10.1090/S0025-5718-1965-0178586-1")
ref("welch1967", "Welch PD", 1967, "The use of fast Fourier transform for the estimation of power spectra: a method based on time averaging over short, modified periodograms", "IEEE Transactions on Audio and Electroacoustics 15(2):70-73", "10.1109/TAU.1967.1161901")
ref("harris1978", "Harris FJ", 1978, "On the use of windows for harmonic analysis with the discrete Fourier transform", "Proceedings of the IEEE 66(1):51-83", "10.1109/PROC.1978.10837")
ref("shannon1949", "Shannon CE", 1949, "Communication in the presence of noise", "Proceedings of the IRE 37(1):10-21", "10.1109/JRPROC.1949.232969")
ref("rossing2014", "Rossing TD (ed.)", 2014, "Springer Handbook of Acoustics, 2nd edition", "Springer, New York", "10.1007/978-1-4939-0755-7", kind="book")
ref("decheveigne2002", "de Cheveigné A, Kawahara H", 2002, "YIN, a fundamental frequency estimator for speech and music", "Journal of the Acoustical Society of America 111(4):1917-1930", "10.1121/1.1458024")
ref("boersma1993", "Boersma P", 1993, "Accurate short-term analysis of the fundamental frequency and the harmonics-to-noise ratio of a sampled sound", "Proceedings of the Institute of Phonetic Sciences, University of Amsterdam 17:97-110", url="https://www.fon.hum.uva.nl/paul/papers/Proceedings_1993.pdf")
ref("peeters2011", "Peeters G, Giordano BL, Susini P, Misdariis N, McAdams S", 2011, "The Timbre Toolbox: extracting audio descriptors from musical signals", "Journal of the Acoustical Society of America 130(5):2902-2916", "10.1121/1.3642604")
ref("bello2005", "Bello JP, Daudet L, Abdallah S, Duxbury C, Davies M, Sandler MB", 2005, "A tutorial on onset detection in music signals", "IEEE Transactions on Speech and Audio Processing 13(5):1035-1047", "10.1109/TSA.2005.851998")
ref("itu1770", "International Telecommunication Union", 2023, "Recommendation ITU-R BS.1770-5: Algorithms to measure audio programme loudness and true-peak audio level", "ITU-R", url="https://www.itu.int/rec/R-REC-BS.1770", kind="standard")
ref("ebur128", "European Broadcasting Union", 2020, "EBU R 128: Loudness normalisation and permitted maximum level of audio signals", "EBU, Geneva, August 2020", url="https://tech.ebu.ch/docs/r/r128v4_0.pdf", kind="standard")
ref("ebu3342", "European Broadcasting Union", 2023, "EBU Tech 3342: Loudness Range, a measure to supplement EBU R 128 loudness normalisation (version 4)", "EBU, Geneva, November 2023", url="https://tech.ebu.ch/docs/tech/tech3342.pdf", kind="standard")
ref("iec61672", "International Electrotechnical Commission", 2013, "IEC 61672-1:2013 Electroacoustics - Sound level meters - Part 1: Specifications", "IEC", url="https://webstore.iec.ch/en/publication/5708", kind="standard")
ref("iso226", "International Organization for Standardization", 2023, "ISO 226:2023 Acoustics - Normal equal-loudness-level contours", "ISO", url="https://www.iso.org/standard/83117.html", kind="standard")
ref("iso12913", "International Organization for Standardization", 2014, "ISO 12913-1:2014 Acoustics - Soundscape - Part 1: Definition and conceptual framework", "ISO", url="https://www.iso.org/standard/52161.html", kind="standard")
ref("fletcher1933", "Fletcher H, Munson WA", 1933, "Loudness, its definition, measurement and calculation", "Journal of the Acoustical Society of America 5(2):82-108", "10.1121/1.1915637")
ref("kardous2014", "Kardous CA, Shaw PB", 2014, "Evaluation of smartphone sound measurement applications", "Journal of the Acoustical Society of America 135(4):EL186-EL192", "10.1121/1.4865269")
ref("murphy2016", "Murphy E, King EA", 2016, "Testing the accuracy of smartphones and sound level meter applications for measuring environmental noise", "Applied Acoustics 106:16-22", "10.1016/j.apacoust.2015.12.012")
ref("robles2001", "Robles L, Ruggero MA", 2001, "Mechanics of the mammalian cochlea", "Physiological Reviews 81(3):1305-1352", "10.1152/physrev.2001.81.3.1305")
ref("glasberg1990", "Glasberg BR, Moore BCJ", 1990, "Derivation of auditory filter shapes from notched-noise data", "Hearing Research 47(1-2):103-138", "10.1016/0378-5955(90)90170-T")
ref("zwicker2007", "Fastl H, Zwicker E", 2007, "Psychoacoustics: Facts and Models, 3rd edition", "Springer, Berlin", "10.1007/978-3-540-68888-4", kind="book")
ref("gates2005", "Gates GA, Mills JH", 2005, "Presbycusis", "The Lancet 366(9491):1111-1120", "10.1016/S0140-6736(05)67423-5")
ref("kujawa2009", "Kujawa SG, Liberman MC", 2009, "Adding insult to injury: cochlear nerve degeneration after 'temporary' noise-induced hearing loss", "Journal of Neuroscience 29(45):14077-14085", "10.1523/JNEUROSCI.2845-09.2009")
ref("plomp1965", "Plomp R, Levelt WJM", 1965, "Tonal consonance and critical bandwidth", "Journal of the Acoustical Society of America 38(4):548-560", "10.1121/1.1909741")
ref("mcdermott2010", "McDermott JH, Lehr AJ, Oxenham AJ", 2010, "Individual differences reveal the basis of consonance", "Current Biology 20(11):1035-1041", "10.1016/j.cub.2010.04.019")
ref("basner2014", "Basner M, Babisch W, Davis A, Brink M, Clark C, Janssen S, Stansfeld S", 2014, "Auditory and non-auditory effects of noise on health", "The Lancet 383(9925):1325-1332", "10.1016/S0140-6736(13)61613-X")
ref("munzel2014", "Münzel T, Gori T, Babisch W, Basner M", 2014, "Cardiovascular effects of environmental noise exposure", "European Heart Journal 35(13):829-836", "10.1093/eurheartj/ehu030")
ref("who2018", "World Health Organization Regional Office for Europe", 2018, "Environmental Noise Guidelines for the European Region", "WHO", url="https://www.who.int/europe/publications/i/item/9789289053563", kind="report")
ref("who2022", "World Health Organization", 2022, "WHO global standard for safe listening venues and events", "WHO", url="https://www.who.int/publications/i/item/9789240043114", kind="report")
ref("niosh1998", "National Institute for Occupational Safety and Health", 1998, "Criteria for a Recommended Standard: Occupational Noise Exposure (DHHS publication 98-126)", "NIOSH", url="https://stacks.cdc.gov/view/cdc/6376", kind="report")
ref("dillard2022", "Dillard LK, Arunda MO, Lopez-Perez L, Martinez RX, Jiménez L, Chadha S", 2022, "Prevalence and global estimates of unsafe listening practices in adolescents and young adults: a systematic review and meta-analysis", "BMJ Global Health 7(11):e010501", "10.1136/bmjgh-2022-010501")
ref("blood2001", "Blood AJ, Zatorre RJ", 2001, "Intensely pleasurable responses to music correlate with activity in brain regions implicated in reward and emotion", "Proceedings of the National Academy of Sciences 98(20):11818-11823", "10.1073/pnas.191355898")
ref("salimpoor2011", "Salimpoor VN, Benovoy M, Larcher K, Dagher A, Zatorre RJ", 2011, "Anatomically distinct dopamine release during anticipation and experience of peak emotion to music", "Nature Neuroscience 14(2):257-262", "10.1038/nn.2726")
ref("juslin2008", "Juslin PN, Västfjäll D", 2008, "Emotional responses to music: the need to consider underlying mechanisms", "Behavioral and Brain Sciences 31(5):559-575", "10.1017/S0140525X08005293")
ref("koelsch2014", "Koelsch S", 2014, "Brain correlates of music-evoked emotions", "Nature Reviews Neuroscience 15(3):170-180", "10.1038/nrn3666")
ref("zentner2008", "Zentner M, Grandjean D, Scherer KR", 2008, "Emotions evoked by the sound of music: characterization, classification, and measurement", "Emotion 8(4):494-521", "10.1037/1528-3542.8.4.494")
ref("bernardi2006", "Bernardi L, Porta C, Sleight P", 2006, "Cardiovascular, cerebrovascular, and respiratory changes induced by different types of music in musicians and non-musicians: the importance of silence", "Heart 92(4):445-452", "10.1136/hrt.2005.064600")
ref("large1999", "Large EW, Jones MR", 1999, "The dynamics of attending: how people track time-varying events", "Psychological Review 106(1):119-159", "10.1037/0033-295X.106.1.119")
ref("grahn2007", "Grahn JA, Brett M", 2007, "Rhythm and beat perception in motor areas of the brain", "Journal of Cognitive Neuroscience 19(5):893-906", "10.1162/jocn.2007.19.5.893")
ref("kraus2010", "Kraus N, Chandrasekaran B", 2010, "Music training for the development of auditory skills", "Nature Reviews Neuroscience 11(8):599-605", "10.1038/nrn2882")
ref("alvarsson2010", "Alvarsson JJ, Wiens S, Nilsson ME", 2010, "Stress recovery during exposure to nature sound and environmental noise", "International Journal of Environmental Research and Public Health 7(3):1036-1046", "10.3390/ijerph7031036")
ref("buxton2021", "Buxton RT, Pearson AL, Allou C, Fristrup K, Wittemyer G", 2021, "A synthesis of health benefits of natural sounds and their distribution in national parks", "Proceedings of the National Academy of Sciences 118(14):e2013097118", "10.1073/pnas.2013097118")
ref("ratcliffe2021", "Ratcliffe E", 2021, "Sound and soundscape in restorative natural environments: a narrative literature review", "Frontiers in Psychology 12:570563", "10.3389/fpsyg.2021.570563")
ref("thoma2013", "Thoma MV, La Marca R, Brönnimann R, Finkel L, Ehlert U, Nater UM", 2013, "The effect of music on the human stress response", "PLoS ONE 8(8):e70156", "10.1371/journal.pone.0070156")
ref("dewitte2020", "de Witte M, Spruit A, van Hooren S, Moonen X, Stams GJ", 2020, "Effects of music interventions on stress-related outcomes: a systematic review and two meta-analyses", "Health Psychology Review 14(2):294-324", "10.1080/17437199.2019.1627897")
ref("bradt2013", "Bradt J, Dileo C, Shim M", 2013, "Music interventions for preoperative anxiety", "Cochrane Database of Systematic Reviews 2013(6):CD006908", "10.1002/14651858.CD006908.pub2")
ref("aalbers2017", "Aalbers S, Fusar-Poli L, Freeman RE, Spreen M, Ket JCF, Vink AC, Maratos A, Crawford M, Chen XJ, Gold C", 2017, "Music therapy for depression", "Cochrane Database of Systematic Reviews 2017(11):CD004517", "10.1002/14651858.CD004517.pub3")
ref("garcia2019", "Garcia-Argibay M, Santed MA, Reales JM", 2019, "Efficacy of binaural auditory beats in cognition, anxiety, and pain perception: a meta-analysis", "Psychological Research 83(2):357-372", "10.1007/s00426-018-1066-8")
ref("chaieb2015", "Chaieb L, Wilpert EC, Reber TP, Fell J", 2015, "Auditory beat stimulation and its effects on cognition and mood states", "Frontiers in Psychiatry 6:70", "10.3389/fpsyt.2015.00070")
ref("calamassi2019", "Calamassi D, Pomponi GP", 2019, "Music tuned to 440 Hz versus 432 Hz and the health effects: a double-blind cross-over pilot study", "EXPLORE 15(4):283-290", "10.1016/j.explore.2019.04.001")
ref("tang2015", "Tang YY, Hölzel BK, Posner MI", 2015, "The neuroscience of mindfulness meditation", "Nature Reviews Neuroscience 16(4):213-225", "10.1038/nrn3916")
ref("shaffer2017", "Shaffer F, Ginsberg JP", 2017, "An overview of heart rate variability metrics and norms", "Frontiers in Public Health 5:258", "10.3389/fpubh.2017.00258")
ref("laborde2017", "Laborde S, Mosley E, Thayer JF", 2017, "Heart rate variability and cardiac vagal tone in psychophysiological research: recommendations for experiment planning, data analysis, and data reporting", "Frontiers in Psychology 8:213", "10.3389/fpsyg.2017.00213")
ref("boucsein2012", "Boucsein W, Fowles DC, Grimnes S, Ben-Shakhar G, Roth WT, Dawson ME, Filion DL", 2012, "Publication recommendations for electrodermal measurements", "Psychophysiology 49(8):1017-1034", "10.1111/j.1469-8986.2012.01384.x")
ref("bradley1994", "Bradley MM, Lang PJ", 1994, "Measuring emotion: the Self-Assessment Manikin and the semantic differential", "Journal of Behavior Therapy and Experimental Psychiatry 25(1):49-59", "10.1016/0005-7916(94)90063-9")
ref("russell1980", "Russell JA", 1980, "A circumplex model of affect", "Journal of Personality and Social Psychology 39(6):1161-1178", "10.1037/h0077714")
ref("spearman1904", "Spearman C", 1904, "The proof and measurement of association between two things", "American Journal of Psychology 15(1):72-101", "10.2307/1412159")
ref("fisher1915", "Fisher RA", 1915, "Frequency distribution of the values of the correlation coefficient in samples from an indefinitely large population", "Biometrika 10(4):507-521", "10.2307/2331838")
ref("welch1947", "Welch BL", 1947, "The generalization of 'Student's' problem when several different population variances are involved", "Biometrika 34(1-2):28-35", "10.1093/biomet/34.1-2.28")
ref("mann1947", "Mann HB, Whitney DR", 1947, "On a test of whether one of two random variables is stochastically larger than the other", "Annals of Mathematical Statistics 18(1):50-60", "10.1214/aoms/1177730491")
ref("kruskal1952", "Kruskal WH, Wallis WA", 1952, "Use of ranks in one-criterion variance analysis", "Journal of the American Statistical Association 47(260):583-621", "10.1080/01621459.1952.10483441")
ref("brown1974", "Brown MB, Forsythe AB", 1974, "Robust tests for the equality of variances", "Journal of the American Statistical Association 69(346):364-367", "10.1080/01621459.1974.10482955")
ref("benjamini1995", "Benjamini Y, Hochberg Y", 1995, "Controlling the false discovery rate: a practical and powerful approach to multiple testing", "Journal of the Royal Statistical Society Series B 57(1):289-300", "10.1111/j.2517-6161.1995.tb02031.x")
ref("holm1979", "Holm S", 1979, "A simple sequentially rejective multiple test procedure", "Scandinavian Journal of Statistics 6(2):65-70", url="https://www.jstor.org/stable/4615733")
ref("jolliffe2016", "Jolliffe IT, Cadima J", 2016, "Principal component analysis: a review and recent developments", "Philosophical Transactions of the Royal Society A 374(2065):20150202", "10.1098/rsta.2015.0202")
ref("lakens2013", "Lakens D", 2013, "Calculating and reporting effect sizes to facilitate cumulative science: a practical primer for t-tests and ANOVAs", "Frontiers in Psychology 4:863", "10.3389/fpsyg.2013.00863")
ref("wasserstein2016", "Wasserstein RL, Lazar NA", 2016, "The ASA statement on p-values: context, process, and purpose", "The American Statistician 70(2):129-133", "10.1080/00031305.2016.1154108")
ref("button2013", "Button KS, Ioannidis JPA, Mokrysz C, Nosek BA, Flint J, Robinson ESJ, Munafò MR", 2013, "Power failure: why small sample size undermines the reliability of neuroscience", "Nature Reviews Neuroscience 14(5):365-376", "10.1038/nrn3475")
ref("osc2015", "Open Science Collaboration", 2015, "Estimating the reproducibility of psychological science", "Science 349(6251):aac4716", "10.1126/science.aac4716")
ref("simmons2011", "Simmons JP, Nelson LD, Simonsohn U", 2011, "False-positive psychology: undisclosed flexibility in data collection and analysis allows presenting anything as significant", "Psychological Science 22(11):1359-1366", "10.1177/0956797611417632")
ref("nosek2018", "Nosek BA, Ebersole CR, DeHaven AC, Mellor DT", 2018, "The preregistration revolution", "Proceedings of the National Academy of Sciences 115(11):2600-2606", "10.1073/pnas.1708274114")
ref("bakdash2017", "Bakdash JZ, Marusich LR", 2017, "Repeated measures correlation", "Frontiers in Psychology 8:456", "10.3389/fpsyg.2017.00456")
ref("altman1995", "Altman DG, Bland JM", 1995, "Absence of evidence is not evidence of absence", "BMJ 311(7003):485", "10.1136/bmj.311.7003.485")
ref("hernan2020", "Hernán MA, Robins JM", 2020, "Causal Inference: What If", "Chapman & Hall/CRC", url="https://miguelhernan.org/whatifbook", kind="book")

# ---------------- topics ----------------
D = []
def domain(id_, title, intro):
    D.append(dict(id=id_, title=title, intro=intro, topics=[]))
def topic(id_, title, evidence, summary, body, refs, app=None):
    for r in refs: assert r in R, r
    D[-1]["topics"].append(dict(id=id_, title=title, evidence=evidence, summary=summary, body=body, refs=refs, in_app=app))

domain("physics", "Physics of sound", "What sound is and how it is measured and turned into numbers.")
topic("waves", "Acoustic waves, frequency and wavelength", "established",
      "Sound is a pressure wave travelling through air at about 343 m/s at 20 °C. Frequency is how many cycles pass each second; wavelength is speed divided by frequency.",
      ["A vibrating object pushes and pulls on the air, creating small rises and falls in pressure that travel outwards. In air at 20 °C the speed is about 343 metres per second, so a 343 Hz tone has a wavelength of about 1 m, and a 20 kHz tone about 1.7 cm.",
       "Human hearing is usually given as 20 Hz to 20 kHz for young adults, with the upper limit falling with age. Amplitude is the size of the pressure change; it is measured in pascals (Pa)."],
      ["rossing2014"])
topic("decibels", "Sound pressure and decibels", "established",
      "Decibels compare a quantity to a reference on a logarithmic scale. Sound pressure level uses 20 µPa as its reference; digital levels (dBFS) use the largest value a file can hold.",
      ["Sound pressure level is L = 20·log10(p / p0) with p0 = 20 µPa, roughly the quietest 1 kHz tone a young listener can hear. A tenfold rise in pressure adds 20 dB; doubling the energy adds about 3 dB.",
       "A digital recording stores numbers, not pascals. Its levels are given in dBFS, relative to full scale. Turning dBFS into dB SPL needs calibration with a known sound, because the conversion depends on the microphone, its settings and the phone.",
       "In this app RMS levels use 20·log10(RMS), so a full-scale sine wave reads −3.01 dBFS. Some meters add 3 dB so that a full-scale sine reads 0 dBFS (AES17 convention); the documentation states which convention every number uses."],
      ["rossing2014", "iec61672"], app="levels.rms_dbfs")
topic("harmonics", "Harmonics, timbre and resonance", "established",
      "Most pitched sounds contain a fundamental frequency and harmonics at whole-number multiples of it. Their relative strengths are a large part of what makes instruments and voices sound different.",
      ["A string or air column vibrating at 220 Hz also vibrates at 440, 660, 880 Hz and so on. The pattern of these harmonics, and how it changes over time, shapes timbre. Resonance is the strong response of an object to vibrations near its natural frequencies, as in the body of a guitar or the vocal tract.",
       "Timbre descriptors such as spectral centroid, spectral flatness and harmonic ratios summarise these patterns numerically; their definitions differ between toolboxes, so this app documents its own exactly."],
      ["rossing2014", "peeters2011"], app="pitch.harmonic_count")
topic("fourier", "Fourier analysis and the FFT", "established",
      "Any recorded signal can be described as a sum of sine waves. The fast Fourier transform (FFT) computes this description efficiently for blocks of samples.",
      ["The discrete Fourier transform turns N samples into N frequency components spaced fs/N apart. The FFT (Cooley and Tukey, 1965) does this in about N·log N steps instead of N².",
       "Before the transform each block is multiplied by a window (Hann, Hamming, Blackman...) to reduce leakage, the spreading of a tone into neighbouring frequencies. Each window trades frequency resolution against leakage.",
       "A longer block gives finer frequency detail but blurs timing: with 4096 samples at 44.1 kHz, bins are 10.8 Hz apart and each block covers 93 ms."],
      ["cooley1965", "harris1978"], app="spectral.dominant_hz")
topic("psd", "Power spectral density (Welch's method)", "established",
      "Welch's method averages the spectra of many overlapping windowed blocks, giving a steadier estimate of how signal power is spread over frequency.",
      ["A single FFT of a noisy signal fluctuates strongly from bin to bin. Averaging the spectra of overlapping blocks (for example 50% overlap with a Hann window) reduces this variance at the cost of frequency resolution. The result, in power per hertz, integrates to the signal's mean square.",
       "This app's averaged spectrum matches SciPy's welch() to within 0.01 dB on the validation signals (see the validation report)."],
      ["welch1967", "harris1978"], app="spectral.centroid_hz")
topic("sampling", "Digital sampling and the Nyquist limit", "established",
      "A recording sampled at fs samples per second can only represent frequencies below fs/2, the Nyquist frequency.",
      ["At 44.1 kHz the limit is 22.05 kHz; at 16 kHz (common for speech) it is 8 kHz. Frequencies above the limit must be filtered out before sampling, or they fold back as false lower frequencies (aliasing).",
       "Bit depth sets the smallest step between sample values: 16-bit audio has a theoretical dynamic range of about 96 dB. MP3 and other lossy codecs remove content judged inaudible, often everything above 16 kHz at lower bitrates, which changes high-frequency measurements."],
      ["shannon1949", "rossing2014"])
topic("dsp", "Digital signal processing in this app", "established",
      "Every measure is computed directly from the decoded samples, without hidden resampling, filtering or normalisation, using one shared C engine for the Android app and the browser.",
      ["Loudness follows ITU-R BS.1770 (K-weighting, 400 ms blocks, gating) and EBU Tech 3342 for loudness range. Pitch uses the YIN method. Onsets use spectral flux. Frequency weighting A and C follow the analogue definitions of IEC 61672-1, applied to the spectrum.",
       "All definitions, units and limits are listed in docs/FEATURES.md, and the validation report compares the results with NumPy, SciPy and FFmpeg."],
      ["itu1770", "ebur128", "ebu3342", "decheveigne2002", "boersma1993", "bello2005", "iec61672"])
topic("calibration", "Acoustic measurement and calibration", "established",
      "A phone can report sound pressure level only after calibration against a reference, and even then it is not a certified sound level meter.",
      ["Calibration compares the phone's digital level with a reference: an acoustic calibrator (often 94 dB SPL at 1 kHz) or a sound level meter placed at the same point. The difference is the offset added to every reading.",
       "A single offset is correct only at the calibration frequency and level, for the same phone, microphone, input setting and sample rate. Phone microphones and their processing are not flat over frequency and may limit at high levels.",
       "Independent tests of smartphone sound apps found some within about ±2 dB of a reference meter after calibration, and many uncalibrated apps far outside that."],
      ["iec61672", "kardous2014", "murphy2016"], app="weighted.leq_db_spl")

domain("auditory", "Auditory physiology", "How the ear and brain turn pressure waves into hearing.")
topic("ear", "The human auditory system", "established",
      "The outer ear collects sound, the middle-ear bones match it into the fluid-filled cochlea, and hair cells there turn vibration into nerve signals.",
      ["The ear canal resonates near 3 kHz, which boosts sensitivity there. The eardrum and three middle-ear bones (malleus, incus, stapes) transfer vibration to the oval window of the cochlea.",
       "Inside the cochlea, sound sets up a travelling wave on the basilar membrane. Outer hair cells amplify weak sounds; inner hair cells release transmitter onto auditory nerve fibres."],
      ["robles2001", "rossing2014"])
topic("cochlea", "Cochlear frequency analysis", "established",
      "The cochlea separates frequencies by place: high frequencies peak near its base, low frequencies near its apex, acting like a bank of overlapping filters.",
      ["Each point on the basilar membrane responds best to one frequency. Psychoacoustic measurements describe this as auditory filters whose width grows with centre frequency (the equivalent rectangular bandwidth, about 130 Hz at 1 kHz).",
       "This is one reason octave and third-octave bands, which also widen with frequency, are used to summarise spectra."],
      ["robles2001", "glasberg1990", "zwicker2007"])
topic("loudness", "Loudness perception and equal-loudness contours", "established",
      "Perceived loudness depends on frequency as well as level: at moderate levels, low and very high tones must be stronger to sound as loud as 1-4 kHz tones.",
      ["Equal-loudness contours (Fletcher and Munson, 1933; now ISO 226:2023) show this. The A-weighting of sound level meters roughly follows the 40-phon contour; C-weighting is flatter and suits loud sound.",
       "Broadcast loudness (LUFS, ITU-R BS.1770) uses a simpler K-weighting and gating designed to match listener judgments of programme loudness."],
      ["fletcher1933", "iso226", "iec61672", "itu1770"], app="loudness.integrated_lufs")
topic("pitch", "Pitch and frequency perception", "established",
      "Pitch is the perceived height of a sound. For harmonic sounds it usually matches the fundamental frequency, even when the fundamental itself is missing.",
      ["Listeners can tell apart tones differing by well under 1% in frequency in the mid range. Pitch is heard on a roughly logarithmic scale: each doubling of frequency is one octave, divided into 12 semitones of 100 cents.",
       "Algorithms such as YIN estimate the repetition period of the waveform; they can make octave errors and report nothing useful for noisy sounds."],
      ["decheveigne2002", "zwicker2007"], app="pitch.f0_median_hz")
topic("consonance", "Roughness and consonance", "preliminary",
      "Tones close in frequency beat and sound rough. Why some intervals sound pleasant is still debated; harmonicity, roughness and familiarity all play roles.",
      ["Plomp and Levelt linked dissonance to tones falling within the same critical band. Later work found that preference for consonant chords tracked preference for harmonic spectra more closely than avoidance of beating, and that it varies between listeners and with musical experience."],
      ["plomp1965", "mcdermott2010"])
topic("ageing", "Age-related hearing changes", "established",
      "Hearing at high frequencies declines with age (presbycusis), and noise exposure can add damage, including to nerve connections not shown by an ordinary hearing test.",
      ["Presbycusis typically affects high frequencies first and both ears alike. It involves loss of hair cells, the cochlea's energy supply and auditory nerve fibres.",
       "Animal studies show that noise causing only a temporary threshold shift can still destroy synapses between hair cells and nerve fibres ('hidden hearing loss'); how much this applies to humans is an active research question."],
      ["gates2005", "kujawa2009"])

domain("cognition", "Sound, cognition and emotion", "What is known about how sound affects attention, emotion and stress, and what is not.")
topic("psychoacoustics", "Psychoacoustics", "established",
      "Psychoacoustics links physical properties of sound to what people hear: loudness, pitch, sharpness, roughness and fluctuation strength.",
      ["These models are well developed for simple sounds in the laboratory. For complex everyday sounds, perception also depends on meaning, context and expectation, which acoustic measures do not capture."],
      ["zwicker2007", "iso12913"])
topic("music-emotion", "Emotional responses to music", "established",
      "Music reliably evokes emotions and engages the brain's reward system; the mechanisms are many and listener-dependent.",
      ["Intensely pleasurable music activates reward regions, and dopamine release has been measured during anticipation and peak moments. Juslin and Västfjäll describe several mechanisms, from brainstem reflexes to musical expectancy and episodic memory.",
       "Because the same piece can affect people differently, studies need to measure responses per listener rather than assume them from acoustic properties."],
      ["blood2001", "salimpoor2011", "juslin2008", "koelsch2014", "zentner2008"])
topic("rhythm", "Rhythm, attention and the motor system", "preliminary",
      "Regular rhythms help people predict when events happen and engage motor areas of the brain even without movement.",
      ["Dynamic attending theory proposes that attention oscillates in time with regular sound patterns. Imaging shows beat perception engages the basal ganglia and supplementary motor area. Effects of rhythm on broader attention or performance are less consistent."],
      ["large1999", "grahn2007"], app="temporal.rhythm_regularity")
topic("nature", "Natural sound environments", "preliminary",
      "Natural sounds such as water and birdsong are often rated as pleasant and linked with faster stress recovery, but studies are small and varied.",
      ["In a laboratory study, recovery of skin conductance after stress was faster with nature sounds than with traffic noise. A synthesis of studies found associations of natural sounds with lower stress and annoyance and better mood, with wide differences in methods.",
       "Meaning matters: the same broadband noise can be judged pleasant as 'rain' and unpleasant as 'machinery'."],
      ["alvarsson2010", "buxton2021", "ratcliffe2021", "iso12913"])
topic("stress", "Stress, relaxation and listening", "preliminary",
      "Listening to music can reduce self-reported stress and some physiological stress markers on average, but effects vary widely.",
      ["A meta-analysis of music interventions found small to moderate average effects on physiological and psychological stress outcomes, with large differences between studies. A laboratory study found that relaxing music changed some stress-system responses but not others.",
       "Heart rate and breathing tend to follow musical tempo, and short silences between pieces produced the strongest relaxation in one study."],
      ["dewitte2020", "thoma2013", "bernardi2006"])
topic("individual", "Individual differences in auditory response", "established",
      "Musical training, hearing ability, age, culture, mood and familiarity all change how a sound is perceived and felt.",
      ["Musicians show enhanced neural encoding of sound. Preferences for consonance and for genres vary between people. Research designs should therefore record participant characteristics and, where possible, compare each person with their own baseline."],
      ["kraus2010", "mcdermott2010", "zentner2008"])

domain("health", "Sound and health", "Benefits, risks, and the strength of the evidence.")
topic("noise", "Noise exposure and hearing damage", "established",
      "Long or repeated exposure to loud sound damages the inner ear. Risk depends on level and duration together.",
      ["NIOSH recommends a limit of 85 dB(A) averaged over 8 hours with a 3 dB exchange rate: every 3 dB increase halves the allowed time, so 94 dB(A) is reached in 1 hour. Very loud impulses can cause damage at once.",
       "Unsafe listening through personal devices and at venues is common among young people worldwide. A phone app gives an estimate only; occupational decisions need a certified sound level meter or dosimeter."],
      ["niosh1998", "basner2014", "dillard2022", "who2022"], app="weighted.niosh_dose_pct")
topic("nonauditory", "Non-auditory effects of noise", "preliminary",
      "Environmental noise, especially at night, is associated with annoyance, sleep disturbance and cardiovascular disease.",
      ["The WHO guidelines set recommended limits for road, rail and aircraft noise based on systematic reviews; the certainty of evidence differs between outcomes. Proposed pathways include stress hormones and disrupted sleep."],
      ["basner2014", "munzel2014", "who2018"])
topic("protection", "Hearing protection", "established",
      "Reducing level, reducing time and increasing distance all lower exposure. Ear plugs and muffs help when fitted correctly.",
      ["Doubling the distance from a small source lowers the level by about 6 dB in open space. The real-world attenuation of hearing protectors is often well below the labelled value because of poor fit."],
      ["niosh1998", "who2022"])
topic("music-therapy", "Music therapy", "preliminary",
      "Music therapy delivered by trained therapists shows benefits for some conditions, such as depressive symptoms, in systematic reviews, usually with low to moderate certainty.",
      ["A Cochrane review found that music therapy added to usual care probably reduces depressive symptoms in the short term. Music before surgery reduced anxiety on average in another Cochrane review. These are supervised interventions; they are not the same as listening to a particular recording."],
      ["aalbers2017", "bradt2013"])
topic("relaxation", "Sound-based relaxation and meditation", "preliminary",
      "Meditation practices that use sound (chanting, guided audio) show some benefits, but separating the effect of the sound from the practice is difficult.",
      ["Reviews of mindfulness meditation report changes in attention and emotion regulation. Few studies isolate the acoustic properties of meditation sounds. Comparisons should use active control conditions with similar expectations."],
      ["tang2015", "dewitte2020"])
topic("stimulation", "Auditory stimulation: binaural beats and special tunings", "hypothesis",
      "Claims that particular frequencies or tunings heal, or that binaural beats reliably change brain states, are not established.",
      ["A meta-analysis of binaural beats found small effects on some cognitive and anxiety measures, with considerable variation and possible publication bias. A small pilot study compared 432 Hz and 440 Hz tuning; such pilot results need replication before any conclusion.",
       "Claims of 'healing frequencies' are not supported by controlled evidence. This app can be used to test such questions carefully, with blinding and appropriate controls."],
      ["garcia2019", "chaieb2015", "calamassi2019"])
topic("physiology", "Physiological responses to sound", "preliminary",
      "Heart rate, heart rate variability, breathing, blood pressure and skin conductance can change with sound, but they also change with posture, breathing, time of day and expectation.",
      ["These signals need dedicated sensors (chest strap or ECG, blood pressure cuff, electrodermal device) and careful protocols: stable posture, rest periods, baseline measurements and standard metrics such as RMSSD for HRV. The microphone cannot measure them; this app only stores values you enter or import."],
      ["shaffer2017", "laborde2017", "boucsein2012", "bernardi2006"])
topic("limits", "Evidence and limits of therapeutic sound", "established",
      "Most findings about sound and wellbeing come from short studies with small samples. Positive results in one context often do not transfer to another.",
      ["Small samples, flexible analysis and selective reporting produce false positives. Before acting on a result, check whether it has been replicated, whether there was a control condition and how large the effect was, not only whether p was below 0.05."],
      ["button2013", "osc2015", "simmons2011"])

domain("methods", "Research methodology", "How to design studies and read the statistics this app produces.")
topic("design", "Experimental design", "established",
      "Decide the question, the measures and the analysis before collecting data. Counterbalance the order of sounds, include baseline and control conditions, and keep playback level and equipment constant.",
      ["Within-subject designs (each participant hears every sound) are efficient but need counterbalanced presentation order and rests to limit carry-over. Between-subject designs avoid carry-over but need more participants. Writing the plan down beforehand (preregistration) protects against unconscious flexibility."],
      ["nosek2018", "simmons2011"])
topic("features", "Acoustic feature extraction", "established",
      "Acoustic features summarise a recording with numbers. Their values depend on settings such as FFT size, window, frequency range and segment, so these are saved with every result.",
      ["Many features are strongly related to each other (for example spectral centroid and roll-off). Using many related features in one analysis inflates the chance of spurious findings; principal component analysis helps to see which carry separate information."],
      ["peeters2011", "jolliffe2016"])
topic("correlation", "Correlation", "established",
      "Pearson's r measures straight-line association; Spearman's ρ measures monotonic association using ranks and is less affected by outliers.",
      ["Correlation coefficients range from −1 to 1. Confidence intervals use Fisher's z transformation. A correlation near zero does not mean no relationship: a U-shaped relation can give r = 0. Always look at the scatter plot."],
      ["spearman1904", "fisher1915"])
topic("regression", "Regression", "established",
      "Simple linear regression fits a straight line y = a + b·x and reports how much of the variation in y it explains (R²).",
      ["Check residual plots for curvature, unequal spread and outliers. Influential points (high Cook's distance) can drive the fitted line. Extrapolating beyond the observed range of x is unreliable."],
      ["altman1995"])
topic("confounding", "Confounding and causation", "established",
      "A third factor can create an association between two variables. Correlation alone cannot show that one causes the other.",
      ["For example, natural recordings may be quieter than city recordings, so an apparent effect of spectral entropy on relaxation could really be an effect of loudness. Controlled experiments that change one property at a time, or analyses that adjust for known confounders, are needed for causal claims."],
      ["hernan2020"])
topic("significance", "Statistical significance", "established",
      "A p-value is the probability of data at least as extreme as observed if there were truly no effect. It is not the probability that the hypothesis is true.",
      ["The American Statistical Association warns against using p < 0.05 as a bright line. Report effect sizes and confidence intervals, and remember that a non-significant result is not evidence of no effect."],
      ["wasserstein2016", "altman1995"])
topic("effects", "Effect sizes", "established",
      "Effect sizes describe how large a difference or association is: Cohen's d for two means, η² or ω² for several groups, r or ρ for associations.",
      ["As a rough guide (not a rule), d of 0.2, 0.5 and 0.8 are often called small, medium and large. Small samples give very uncertain effect sizes."],
      ["lakens2013", "button2013"])
topic("multiple", "Multiple comparisons", "established",
      "Testing many pairs of variables makes some look significant by chance. Corrections such as Holm or Benjamini-Hochberg adjust for this.",
      ["With 20 independent tests at α = 0.05, about one will be significant by chance when no effect exists. Holm's method controls the chance of any false positive; Benjamini-Hochberg controls the expected share of false discoveries and keeps more power."],
      ["holm1979", "benjamini1995"])
topic("repeated", "Repeated measurements and independence", "established",
      "Standard tests assume independent observations. Several measurements from the same participant or recording are related and make p-values too small if treated as independent.",
      ["Options include averaging per participant first, analysing within-participant changes, or methods for repeated measures such as repeated-measures correlation or mixed-effects models. This app warns when observations share a participant or recording."],
      ["bakdash2017"])
topic("tests", "Group comparison tests used in this app", "established",
      "Welch's t test compares two means without assuming equal variances; Mann-Whitney U compares two groups by ranks; one-way ANOVA and Kruskal-Wallis compare several groups.",
      ["The Brown-Forsythe test checks whether group variances differ; if they do, Welch's test or rank-based tests are safer than standard ANOVA. Results were checked against SciPy (see the validation report)."],
      ["welch1947", "mann1947", "kruskal1952", "brown1974"])
topic("pca", "Principal component analysis", "established",
      "PCA finds a few combinations of variables that explain most of their joint variation, showing which variables move together.",
      ["Variables are usually standardised first so that units do not dominate. Loadings show how strongly each variable relates to each component. With few observations per variable the components are unstable."],
      ["jolliffe2016"])
topic("ratings", "Measuring subjective responses", "established",
      "Use established rating scales where possible, such as valence and arousal ratings or the Self-Assessment Manikin, and keep wording, scale and timing the same for every trial.",
      ["Emotion is often described by valence (pleasant to unpleasant) and arousal (calm to excited). Ratings are ordinal, so rank-based methods (Spearman, Mann-Whitney) are often appropriate."],
      ["russell1980", "bradley1994"])
topic("reproducibility", "Reproducibility", "established",
      "Results should be repeatable from the same data and settings. This app stores file checksums, settings, algorithm and app versions, and segment boundaries with every result.",
      ["A large replication project in psychology reproduced fewer than half of the original findings at the same strength. Sharing data, analysis settings and methods lets others check and extend a study."],
      ["osc2015", "nosek2018"])

out = dict(version="1.0.0", built="2026-12-27", note="Plain-language summaries written for Pocket Sound Lab. Evidence labels: established, preliminary, hypothesis. Every reference has a DOI or official URL.", domains=D, references=R)
for p in [os.path.join(ROOT, "knowledge", "knowledge.json"), os.path.join(ROOT, "web", "app", "knowledge", "knowledge.json")]:
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(out, open(p, "w"), indent=1, ensure_ascii=False)
n = sum(len(d["topics"]) for d in D)
print(f"{len(D)} domains, {n} topics, {len(R)} references")
unused = set(R) - {r for d in D for t in d["topics"] for r in t["refs"]}
print("unused refs:", sorted(unused))
