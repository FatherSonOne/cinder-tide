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
    document.querySelectorAll('.film-feed video').forEach((other) => {
      if (other !== player && !other.paused) other.pause();
    });
  });
});
