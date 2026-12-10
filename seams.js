// Morph seams: feed each visible seam its progress through the viewport (see seams.css).
(() => {
  const seams = document.querySelectorAll('.seam');
  if (!seams.length || !('IntersectionObserver' in window)) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const live = new Set();
  let queued = false;
  const update = () => {
    queued = false;
    const h = innerHeight;
    for (const seam of live) {
      const p = Math.min(1, Math.max(0, (h - seam.getBoundingClientRect().top) / h));
      seam.style.setProperty('--seam-p', reduced.matches ? '.5' : p.toFixed(3));
    }
  };
  const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) entry.isIntersecting ? live.add(entry.target) : live.delete(entry.target);
    request();
  }, { rootMargin: '30% 0px' });
  seams.forEach(seam => observer.observe(seam));
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', request);
  reduced.addEventListener('change', request);
})();
