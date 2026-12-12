# Evaluate one refresh before the current prefix expires.
cache_refresh <- function(rate_per_window, write_cost, read_cost, refresh_cost) {
  inputs <- c(rate_per_window, write_cost, read_cost, refresh_cost)
  stopifnot(length(inputs) == 4L, all(is.finite(inputs)), all(inputs >= 0))
  probability_of_use <- -expm1(-rate_per_window)
  expected_saving <- probability_of_use * max(write_cost - read_cost, 0)
  list(refresh = expected_saving > refresh_cost, expected_saving = expected_saving,
       refresh_cost = refresh_cost)
}
