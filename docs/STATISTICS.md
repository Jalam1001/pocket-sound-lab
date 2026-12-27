# Statistics engine

All statistics run in C (`research/src/stats.c`), the same code in the Android app and the browser. Missing values are NaN and are never filled in. Every result names its method, the missing-value treatment and the number of observations used, and carries warnings when an assumption is doubtful. Results were checked against SciPy (see VALIDATION.md).

## Descriptive statistics
n, missing count, mean, 95% confidence interval of the mean (t distribution), standard deviation and variance (n − 1), median, minimum, maximum, percentiles 5, 10, 25, 75, 90 and 95 with the median (linear interpolation, Hyndman-Fan type 7, as NumPy's default), interquartile range, skewness and excess kurtosis (sample estimators, as SciPy `stats.skew`/`kurtosis` with bias correction), Tukey outliers (beyond 1.5 IQR from the quartiles) and a histogram (Freedman-Diaconis bin width, 5 to 40 bins).

## Correlation
- Pearson product-moment correlation r; Spearman rank correlation ρ with average ranks for ties.
- Pairwise deletion by default (each pair uses the observations that have both values); listwise deletion on request.
- p-values: t distribution with n − 2 degrees of freedom, two-sided.
- 95% confidence intervals: Fisher z transformation; for Spearman the standard error √(1.06/(n − 3)) (Fieller, Hartley and Pearson 1957).
- Multiple-comparison correction across all pairs: Bonferroni, Holm, or Benjamini-Hochberg false discovery rate (default).
- The matrix reports r, raw p, adjusted p, n and the confidence interval for every pair; the app lists pairs from strongest to weakest and flags acoustic variables with |r| ≥ 0.9 as strongly interdependent.

## Simple linear regression
Ordinary least squares y = intercept + slope · x with 95% intervals for both coefficients (t distribution), slope p-value, R², residual standard error, fitted values, raw and standardised residuals, Cook's distance, Durbin-Watson statistic and the Jarque-Bera test of residual normality. Points with |standardised residual| > 3 are counted as outliers and points with Cook's distance > 4/n as influential.

## Group comparison
- Per group: n, mean, 95% CI, SD, median, IQR and percentiles.
- One-way ANOVA (F, p, η², ω²); Kruskal-Wallis H with tie correction (p from χ², ε²); Brown-Forsythe test of equal variances (median-centred Levene).
- With exactly two groups also: Welch's t test (unequal variances) with the mean difference and its 95% CI, Cohen's d (pooled SD) and Hedges' g; Mann-Whitney U (normal approximation with tie and continuity correction) with the rank-biserial correlation.

## Principal component analysis
Eigen-decomposition (Jacobi method) of the correlation matrix (standardised variables, default) or the covariance matrix (centred only). Reports eigenvalues, explained variance in percent and cumulative, loadings (eigenvector × √eigenvalue, which for the correlation matrix is the correlation between each variable and the component; for the covariance matrix divided by the variable's SD), scores on the first five components for every complete observation, and the number of components with eigenvalue above 1. Constant variables are left out and named. The sign of each component is fixed so that its largest loading is positive, so results are the same on every run and platform.

## Warnings the engine gives
The engine adds these warnings to its results when they apply:
- strongly skewed distributions (|skewness| > 1), with the advice to prefer medians and rank methods;
- fewer than 10 pairs (regression), fewer than 5 values in a group (group tests);
- constant variables left out (PCA) or undefined correlations (no variation);
- no multiple-comparison correction chosen;
- repeated participants or recordings, so observations are not independent and p-values are too small;
- residuals that do not look normal, outliers and influential points;
- unequal group variances, with the advice to prefer Welch's or the rank-based test;
- that a significant result with more than two groups does not say which groups differ;
- that correlation and regression describe association, not cause.

## References
Spearman 1904 (doi:10.2307/1412159); Fisher 1915 (doi:10.2307/2331838); Welch 1947 (doi:10.1093/biomet/34.1-2.28); Mann and Whitney 1947 (doi:10.1214/aoms/1177730491); Kruskal and Wallis 1952 (doi:10.1080/01621459.1952.10483441); Brown and Forsythe 1974 (doi:10.1080/01621459.1974.10482955); Holm 1979 (https://www.jstor.org/stable/4615733); Benjamini and Hochberg 1995 (doi:10.1111/j.2517-6161.1995.tb02031.x); Lakens 2013 (doi:10.3389/fpsyg.2013.00863); Jolliffe and Cadima 2016 (doi:10.1098/rsta.2015.0202); Bakdash and Marusich 2017 (doi:10.3389/fpsyg.2017.00456).
