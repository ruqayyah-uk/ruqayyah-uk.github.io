// Shared: theme toggle (remembered per browser) and scroll-in reveals.
(() => {
  const root = document.documentElement;
  const btn = document.querySelector('.theme-btn');
  try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; } catch {}
  const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  // The button names what it switches to ("☀️ Light" while dark), with a hover hint; phones show just the icon.
  const paint = () => {
    if (!btn) return;
    const toLight = dark(), hint = `Switch to ${toLight ? 'light' : 'dark'} mode`;
    btn.innerHTML = `<span class="tb-ico" aria-hidden="true">${toLight ? '☀️' : '🌙'}</span><span class="tb-word" aria-hidden="true">${toLight ? 'Light' : 'Dark'}</span>`;
    btn.title = hint; btn.setAttribute('aria-label', hint);
  };
  paint();
  btn?.addEventListener('click', () => {
    root.dataset.theme = dark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
    paint();
  });
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -40px' });
  els.forEach((e) => io.observe(e));
})();

// Phones: the menu scrolls sideways, so bring the current page's tab into view
(() => {
  const nav = document.querySelector('.links'), cur = nav?.querySelector('[aria-current="page"]');
  if (!nav || !cur || nav.scrollWidth <= nav.clientWidth) return;
  const n = nav.getBoundingClientRect(), c = cur.getBoundingClientRect();
  nav.scrollLeft += c.left - n.left - (n.width - c.width) / 2; // centre it (the browser clamps at either end)
})();

// Phone tab bar: "More" opens a small sheet (My library, Videos, News); tap outside or Esc closes it
(() => {
  const btn = document.getElementById('tb-more'), sheet = document.getElementById('tb-sheet');
  if (!btn || !sheet) return;
  const set = open => { sheet.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', e => { e.stopPropagation(); set(sheet.hidden); });
  document.addEventListener('click', e => { if (!sheet.hidden && !sheet.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') set(false); });
})();
