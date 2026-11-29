// Expand the stack's measured lanes once they enter the viewport.
export function revealRace(race, threshold = 0.4) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
    race.classList.add('go');
    return;
  }
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      race.classList.add('go');
      observer.disconnect();
    }
  }, {threshold});
  observer.observe(race);
}
