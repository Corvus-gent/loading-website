# A fixed-suite release gate with measurement uncertainty reported separately.
cases <- read.delim(file("stdin"), colClasses = "integer", check.names = FALSE)
if (!identical(names(cases), c("L0", "L1", "L2")) || nrow(cases) < 1L ||
    anyNA(cases) || any(!as.matrix(cases) %in% c(0L, 1L))) {
  stop("Expected nonempty L0/L1/L2 binary observations")
}
set.seed(1729)
for (tier in names(cases)) {
  successes <- sum(cases[[tier]])
  total <- nrow(cases)
  rate <- successes / total
  # Resampling binary observations is exactly a binomial draw with p = sample mean.
  bootstrap <- quantile(rbinom(10000L, total, rate) / total, c(0.025, 0.975), names = FALSE)
  exact <- binom.test(successes, total, alternative = "greater")$conf.int[[1L]]
  cat(sprintf("%s %d/%d bootstrap95=[%.4f, %.4f] one-sided-exact95-lower=%.4f\n",
              tier, successes, total, bootstrap[[1L]], bootstrap[[2L]], exact))
}
if (any(as.matrix(cases) == 0L)) quit(status = 1L)
