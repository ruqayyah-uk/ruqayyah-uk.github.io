// Shared: theme toggle (remembered per browser) and scroll-in reveals.
(() => {
  const root = document.documentElement;
  const btn = document.querySelector('.theme-btn');
  try { const t = localStorage.getItem('theme'); if (t) root.dataset.theme = t; } catch {}
  const dark = () => root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  const paint = () => { if (btn) btn.textContent = dark() ? '☀️' : '🌙'; };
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
