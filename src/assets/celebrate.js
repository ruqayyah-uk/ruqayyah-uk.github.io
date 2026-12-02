// Celebration on the home page: a confetti burst from both bottom corners every time the page opens.
// About 3 seconds, then the canvas removes itself. Never blocks clicks (pointer-events: none) and is skipped
// for anyone whose device asks for reduced motion. No libraries.
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.createElement('canvas');
  cv.className = 'celebrate'; cv.setAttribute('aria-hidden', 'true');
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '80' });
  document.body.append(cv);
  const ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
  const size = () => { cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  size(); addEventListener('resize', size);

  const css = getComputedStyle(document.documentElement);
  const COLOURS = [css.getPropertyValue('--a1'), css.getPropertyValue('--a2'), css.getPropertyValue('--a3'), '#facc15', '#22c55e', '#ffffff']
    .map((c) => c.trim()).filter(Boolean);
  const EMOJI = ['🎓', '⭐', '🎉', '✨'];
  const W = innerWidth, H = innerHeight, phone = W < 640, N = phone ? 70 : 130;
  const bits = [];
  // two bursts, aimed up and inwards from the bottom corners
  for (const side of [0, 1]) {
    for (let i = 0; i < N; i++) {
      const angle = (side ? 180 + 50 : -50) + (Math.random() - .5) * 40; // degrees from the x axis, pointing up-in
      const speed = (phone ? 9 : 13) + Math.random() * (phone ? 6 : 9);
      const rad = angle * Math.PI / 180, emoji = Math.random() < .08;
      bits.push({ x: side ? W + 10 : -10, y: H + 10, vx: Math.cos(rad) * speed * (side ? 1 : 1), vy: Math.sin(rad) * speed - 4 * Math.random(),
        w: 6 + Math.random() * 6, h: 8 + Math.random() * 8, rot: Math.random() * 6.3, vr: (Math.random() - .5) * .3,
        c: COLOURS[(Math.random() * COLOURS.length) | 0], emoji: emoji ? EMOJI[(Math.random() * EMOJI.length) | 0] : null,
        delay: Math.random() * 18, wobble: Math.random() * 6.3 });
    }
  }
  const start = performance.now(), LIFE = 3200;
  function frame(now) {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    const fade = t > LIFE - 700 ? Math.max(0, (LIFE - t) / 700) : 1;
    for (const b of bits) {
      if (b.delay > 0) { b.delay--; continue; }
      b.vy += .32; b.vx *= .99; b.vy *= .99; b.wobble += .12;
      b.x += b.vx + Math.sin(b.wobble) * .6; b.y += b.vy; b.rot += b.vr;
      ctx.save(); ctx.globalAlpha = fade; ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      if (b.emoji) { ctx.font = '20px serif'; ctx.fillText(b.emoji, -10, 7); }
      else { ctx.fillStyle = b.c; ctx.scale(1, Math.cos(b.wobble)); ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); }
      ctx.restore();
    }
    if (t < LIFE) requestAnimationFrame(frame); else { removeEventListener('resize', size); cv.remove(); }
  }
  // start once the page has painted, so it never delays the content
  requestAnimationFrame(() => requestAnimationFrame(frame));
})();
