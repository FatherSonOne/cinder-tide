(() => {
  const root = document.documentElement;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 900px), (max-height: 649px)');
  const button = document.querySelector('.motion-toggle');
  const route = document.querySelector('.route');
  const progress = document.querySelector('.route-progress');
  const traverse = document.querySelector('.traverse');
  const traverseStage = document.querySelector('.traverse-stage');
  const traverseTrack = document.querySelector('.traverse-track i');
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const beats = [...traverse.querySelectorAll('[data-time]')];
  const scenes = Array.from(document.querySelectorAll('[data-scene], #palette'), (section) => {
    const frame = section.querySelector('[data-scrub-src]');
    const link = route.querySelector(`a[href="#${section.id}"]`);
    if (!frame) return { section, link };
    const [start, end] = frame.dataset.scrubBand.split(',').map(Number);
    return { section, link, movie: setupMovie(frame), start, end };
  });
  const flight = setupMovie(traverseStage.querySelector('[data-scrub-src]'));
  const hero = document.querySelector('.hero');
  const loop = hero.querySelector('.inlet-loop');
  const portrait = matchMedia('(max-width: 650px)');
  let heroVisible = false;

  let scheduled = false;
  let enabled;
  let override;
  let currentLink;

  try { override = localStorage.getItem('cinder-tide-motion'); } catch {}

  function updateHero() {
    if (!enabled || !heroVisible || document.hidden) {
      loop.pause();
      if (!enabled && loop.hasAttribute('src')) {
        loop.classList.remove('is-playing');
        loop.removeAttribute('src');
        loop.load();
      }
      return;
    }
    const file = portrait.matches ? 'media/inlet-loop-portrait.mp4' : 'media/inlet-loop.mp4';
    if (loop.getAttribute('src') !== file) {
      loop.classList.remove('is-playing');
      loop.src = file;
    }
    loop.play().catch(() => {});
  }

  loop.addEventListener('playing', () => loop.classList.add('is-playing'));
  loop.addEventListener('error', () => loop.classList.remove('is-playing'));
  new IntersectionObserver(([entry]) => {
    heroVisible = entry.isIntersecting;
    updateHero();
  }).observe(hero);
  portrait.addEventListener('change', updateHero);
  document.addEventListener('visibilitychange', updateHero);

  function setupMovie(frame) {
    const video = frame.querySelector('video');
    const painted = () => {
      frame.classList.add('is-ready');
      scheduleUpdate();
    };
    video.addEventListener('loadeddata', painted);
    video.addEventListener('seeked', scheduleUpdate);
    video.addEventListener('error', () => {
      frame.classList.remove('is-ready');
      if (frame.closest('.traverse-stage')) root.dataset.flight = 'off';
    });
    return { frame, video };
  }

  function attachVideo({ video, frame }) {
    if (!video.hasAttribute('src')) {
      video.muted = true;
      video.preload = 'auto';
      video.src = frame.dataset.scrubSrc;
      video.load();
    }
  }

  function scrub(movie, seconds) {
    const { video } = movie;
    if (video.readyState < 2 || video.seeking || !Number.isFinite(video.duration)) return;
    const target = Math.min(seconds, Math.max(0, video.duration - 1 / 24));
    if (Math.abs(video.currentTime - target) >= 1 / 28) video.currentTime = target;
  }

  function updateFlight(height, railHeight) {
    if (root.dataset.flight !== 'on') return;
    const sequence = traverse.getBoundingClientRect();
    if (sequence.bottom < -height * .12 || sequence.top > height * 1.55) return;

    const starts = beats.map((chapter) => chapter.getBoundingClientRect().top);
    const last = starts.length - 1;
    let index = last;
    for (let i = 0; i < last; i += 1) {
      if (starts[i + 1] > railHeight) { index = i; break; }
    }

    const endOfTravel = sequence.bottom - traverseStage.offsetHeight;
    const next = starts[index + 1] ?? endOfTravel;
    const t = clamp((railHeight - starts[index]) / Math.max(1, next - starts[index]));
    const from = Number(beats[index].dataset.time);
    const end = flight.video.duration || 14;
    const to = Number(beats[index + 1]?.dataset.time ?? end);
    const time = from + t * (to - from);

    beats.forEach((chapter, i) => {
      const arrive = i === 0 ? 1 : clamp(t / .14);
      const leave = i === last ? 1 : clamp((1 - t) / .15);
      chapter.style.setProperty('--caption-opacity', i === index ? Math.min(arrive, leave) : 0);
    });
    traverseTrack.style.transform = `scaleX(${clamp(time / end)})`;
    attachVideo(flight);
    scrub(flight, time);
  }

  function update() {
    scheduled = false;
    const height = window.innerHeight;
    const railHeight = route.offsetHeight;
    const position = window.scrollY;
    progress.style.transform = `scaleX(${clamp(position / Math.max(1, root.scrollHeight - height))})`;
    let active;

    updateFlight(height, railHeight);

    scenes.forEach(({ section, link, movie, start, end }) => {
      const bounds = section.getBoundingClientRect();
      const marker = root.dataset.flight === 'on' && traverse.contains(section) ? railHeight + 1 : height * .42;
      if (bounds.top <= marker) active = link;
      if (!enabled || !movie || bounds.bottom < -height * .12 || bounds.top > height * 1.55) return;

      const isPinned = !compact.matches;
      const windowStart = isPinned ? railHeight : height * .78;
      const travel = isPinned ? Math.max(1, bounds.height - height + railHeight) : Math.max(height * .58, bounds.height * .9);
      const beat = clamp((windowStart - bounds.top) / travel);
      const t = clamp((beat - start) / (end - start));

      attachVideo(movie);
      scrub(movie, t * movie.video.duration);
    });

    if (active !== currentLink) {
      currentLink?.removeAttribute('aria-current');
      active?.setAttribute('aria-current', 'location');
      currentLink = active;
    }
  }

  function scheduleUpdate() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }

  function setMotion(on) {
    enabled = on;
    updateHero();
    root.dataset.motion = on ? 'on' : 'off';
    root.dataset.flight = root.dataset.motion;
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('[data-motion-label]').textContent = on ? 'on' : 'off';
    if (!on) {
      [flight, ...scenes.map(({ movie }) => movie).filter(Boolean)].forEach(({ frame, video }) => {
        if (!video.hasAttribute('src')) return;
        frame.classList.remove('is-ready');
        video.removeAttribute('src');
        video.load();
      });
    }
    scheduleUpdate();
  }

  button.hidden = false;
  setMotion(override ? override === 'on' : !preference.matches);

  button.addEventListener('click', () => {
    setMotion(!enabled);
    override = root.dataset.motion;
    try { localStorage.setItem('cinder-tide-motion', override); } catch {}
  });

  preference.addEventListener('change', () => { if (!override) setMotion(!preference.matches); });
  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', scheduleUpdate, { passive: true });
  window.addEventListener('load', scheduleUpdate);
})();
