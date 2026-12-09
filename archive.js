const archivePlayers = [...document.querySelectorAll('.film-feed video')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coverage = new Map();
let featuredInView;
let resumeOnReturn;

function allowsScrollPlayback() {
  try {
    const setting = localStorage.getItem('cinder-tide-motion');
    if (setting) return setting === 'on';
  } catch {}
  return !reducedMotion.matches;
}

function playInView() {
  if (featuredInView && !document.hidden && allowsScrollPlayback()) {
    featuredInView.play().catch(() => {});
  }
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const { target, intersectionRatio } of entries) {
      coverage.set(target, intersectionRatio);
      if (!intersectionRatio) target.pause();
    }
    // Keep the current shot running at the edge until another player comes into view.
    const next = archivePlayers.filter(player => coverage.get(player) >= .45)
      .sort((a, b) => coverage.get(b) - coverage.get(a))[0]
      ?? (coverage.get(featuredInView) > 0 ? featuredInView : null);
    if (next === featuredInView) return;
    featuredInView = next;
    playInView();
  }, { threshold: [0, .45, .75, 1] });
  archivePlayers.forEach(player => observer.observe(player));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      resumeOnReturn = archivePlayers.find(player => !player.paused);
      archivePlayers.forEach(player => player.pause());
    } else if (resumeOnReturn && coverage.get(resumeOnReturn) > 0) {
      resumeOnReturn.play().catch(() => {});
      resumeOnReturn = null;
    }
  });
  function updateMotion() {
    if (allowsScrollPlayback()) playInView();
    else archivePlayers.forEach(player => player.pause());
  }
  reducedMotion.addEventListener('change', updateMotion);
  window.addEventListener('storage', event => {
    if (event.key === 'cinder-tide-motion' || event.key === null) updateMotion();
  });
}

document.querySelectorAll('.film-feed').forEach((feed) => {
  const player = feed.querySelector('video');
  const caption = feed.querySelector('figcaption');
  const program = feed.querySelector('.film-program');

  program.addEventListener('click', (event) => {
    const choice = event.target.closest('.film-choice');
    if (!choice || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!choice.hasAttribute('aria-current')) {
      program.querySelector('[aria-current]').removeAttribute('aria-current');
      choice.setAttribute('aria-current', 'true');
      const title = choice.querySelector('strong').textContent;
      caption.querySelector('strong').textContent = title;
      caption.querySelector('span').textContent = choice.querySelector('small').textContent;
      player.setAttribute('aria-label', title);
      player.poster = choice.querySelector('img').src;
      player.src = choice.href;
    }
    player.play().catch(() => {});
  });

  player.addEventListener('play', () => {
    if (player.paused) return;
    archivePlayers.forEach((other) => {
      if (other !== player && !other.paused) other.pause();
    });
  });
});
