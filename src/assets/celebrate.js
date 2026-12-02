// Celebration on the home page: every time it opens, a confetti burst from the middle of the screen plus a shower
// falling across the full width. About 4.5 seconds, then the canvas removes itself. Never blocks clicks (pointer-events: none) and is skipped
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
  const W = innerWidth, H = innerHeight, phone = W < 640;
  const bits = [];
  const piece = (x, y, vx, vy, delay) => {
    const emoji = Math.random() < .1;
    bits.push({ x, y, vx, vy, w: 8 + Math.random() * 7, h: 10 + Math.random() * 10, rot: Math.random() * 6.3, vr: (Math.random() - .5) * .3,
      c: COLOURS[(Math.random() * COLOURS.length) | 0], emoji: emoji ? EMOJI[(Math.random() * EMOJI.length) | 0] : null, delay, wobble: Math.random() * 6.3 });
  };
  // 1. a burst from the middle of the screen, in every direction
  for (let i = 0, n = phone ? 90 : 160; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = (phone ? 6 : 9) + Math.random() * (phone ? 9 : 13);
    piece(W / 2, H * .42, Math.cos(a) * sp, Math.sin(a) * sp - 5, Math.random() * 6);
  }
  // 2. a shower falling from above the top, across the full width
  for (let i = 0, n = phone ? 110 : 240; i < n; i++) piece(Math.random() * W, -20 - Math.random() * H * .6, (Math.random() - .5) * 3, 2 + Math.random() * 3, 8 + Math.random() * 60);
  const start = performance.now(), LIFE = 4600;
  function frame(now) {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    const fade = t > LIFE - 900 ? Math.max(0, (LIFE - t) / 900) : 1;
    for (const b of bits) {
      if (b.delay > 0) { b.delay--; continue; }
      b.vy = Math.min(b.vy + .26, 6.5); b.vx *= .985; b.wobble += .12;
      b.x += b.vx + Math.sin(b.wobble) * .6; b.y += b.vy; b.rot += b.vr;
      ctx.save(); ctx.globalAlpha = fade; ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      if (b.emoji) { ctx.font = '26px serif'; ctx.fillText(b.emoji, -13, 9); }
      else { ctx.fillStyle = b.c; ctx.scale(1, Math.cos(b.wobble)); ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); }
      ctx.restore();
    }
    if (t < LIFE) requestAnimationFrame(frame); else { removeEventListener('resize', size); cv.remove(); }
  }
  // start once the page has painted, so it never delays the content
  requestAnimationFrame(() => requestAnimationFrame(frame));
})();
