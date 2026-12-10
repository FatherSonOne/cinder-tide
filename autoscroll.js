// Autoscroll: a text link that plays the whole journey by moving the page's own scroll,
// so every scroll-driven scene runs exactly as it does by hand. Any wheel, touch, click or
// key stops it. With reduced motion it holds each section still for reading, then jumps
// to the next one instead of gliding.
(() => {
  const link = document.querySelector('[data-autoscroll]');
  if (!link) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.className = 'autoscroll-pause';
  pause.hidden = true;
  pause.textContent = 'Pause autoscroll';
  document.body.append(pause);
  const SCREEN_MS = 7000;   // one viewport height every 7 s, the same pace as Magan's Dream
  const READ_MS = 8000;     // reduced motion: time on each section before the next
  let playing = false, frame = 0, last = 0, playhead = 0, waited = 0;
  const maximum = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
  const go = y => scrollTo({ top: y, behavior: 'instant' });
  const stops = () => [...document.querySelectorAll('main > section, main > div > section, [data-scene], footer')]
    .map(el => Math.round(el.getBoundingClientRect().top + scrollY)).sort((a, b) => a - b);

  const narrow = matchMedia('(max-width: 520px)');
  function label() {
    const words = playing ? ['Pause autoscroll', 'Pause'] : scrollY >= maximum() - 2 ? ['Replay journey', 'Replay'] : ['Autoscroll journey', 'Autoscroll'];
    link.textContent = words[narrow.matches ? 1 : 0];
    link.setAttribute('aria-label', words[0]);
    link.toggleAttribute('data-playing', playing);
    pause.hidden = !playing;
  }
  function stop() {
    if (!playing) return;
    playing = false;
    cancelAnimationFrame(frame);
    label();
  }
  function step(time) {
    if (!playing) return;
    const elapsed = last ? Math.min(time - last, 80) : 0;
    last = time;
    const max = maximum();
    if (reduced.matches) {
      waited += elapsed;
      if (waited >= READ_MS) {
        waited = 0;
        const next = stops().find(y => y > scrollY + 4);
        go(Math.min(next ?? max, max));
      }
    } else {
      playhead = Math.min(max, playhead + elapsed * innerHeight / SCREEN_MS);
      go(playhead);
    }
    if (scrollY >= max - 2 && (!reduced.matches || waited === 0)) {
      playing = false;
      label();
      return;
    }
    frame = requestAnimationFrame(step);
  }
  function start() {
    if (scrollY >= maximum() - 2) go(0);
    playhead = scrollY;
    last = 0; waited = 0;
    playing = true;
    label();
    frame = requestAnimationFrame(step);
  }
  link.addEventListener('click', event => {
    event.preventDefault();
    playing ? stop() : start();
  });
  pause.addEventListener('click', () => { stop(); link.focus({ preventScroll: true }); });
  const interrupt = event => {
    if (!playing || link.contains(event.target) || pause.contains(event.target)) return;
    stop();
  };
  for (const type of ['wheel', 'touchstart', 'pointerdown']) addEventListener(type, interrupt, { passive: true });
  addEventListener('keydown', event => {
    if ((event.target === link || event.target === pause) && (event.key === 'Enter' || event.key === ' ')) return;
    interrupt(event);
  }, true);
  addEventListener('blur', stop);
  addEventListener('hashchange', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  addEventListener('scroll', () => { if (!playing) label(); }, { passive: true });
  narrow.addEventListener('change', label);
  link.hidden = false;
  label();
})();
