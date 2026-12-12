// Use input distance so the gesture also works when the whole photo fits on screen.
export function scrollReveal(stage, activate, rotate, isEngaged) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const passive = {passive:true};
  let history = [], touch, frame = 0, generation = 0;

  function stop() {
    generation++;
    cancelAnimationFrame(frame);
    frame = 0;
    history = [];
  }

  async function reveal() {
    stop();
    const ticket = generation;
    await activate();
    if (ticket !== generation || !stage.classList.contains('live') || reduced.matches) return;
    let start, previous = 0;
    function turn(now) {
      if (document.hidden || reduced.matches || !stage.classList.contains('live')) return;
      start ??= now;
      const progress = Math.min(1, (now - start) / 720);
      const angle = Math.PI * .78 * progress * progress * (3 - 2 * progress);
      rotate(angle - previous);
      previous = angle;
      if (progress < 1) frame = requestAnimationFrame(turn);
    }
    frame = requestAnimationFrame(turn);
  }

  function sample(down, across, threshold) {
    if (isEngaged()) return;
    if (down <= 0 || Math.abs(across) >= down) {history = [];return;}
    const rect = stage.getBoundingClientRect();
    const visible = Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0);
    if (visible < Math.min(rect.height, innerHeight) * .35) {history = [];return;}
    const now = performance.now();
    history = history.filter(point => now - point.time <= 420);
    history.push({time:now,distance:down});
    if (history.reduce((sum,point) => sum + point.distance,0) >= threshold) reveal();
  }

  function isControl(target) {
    return target?.closest?.('form,nav,a,button,input,select,textarea,label,[contenteditable="true"]');
  }
  window.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey || isControl(e.target)) {history=[];return;}
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1;
    sample(e.deltaY * scale, e.deltaX * scale, 180);
  }, passive);
  window.addEventListener('touchstart', e => {
    history = [];
    touch = e.touches.length === 1 && !isControl(e.target) ? e.touches[0] : null;
  }, passive);
  window.addEventListener('touchmove', e => {
    const next = e.touches[0];
    if (!touch || e.touches.length !== 1 || next.identifier !== touch.identifier) {touch=null;return;}
    sample(touch.clientY - next.clientY, next.clientX - touch.clientX, 120);
    touch = next;
  }, passive);
  const endTouch = () => {touch = null;history = [];};
  window.addEventListener('touchend', endTouch, passive);
  window.addEventListener('touchcancel', endTouch, passive);
  return stop;
}
