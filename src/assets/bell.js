// 🔔 Notifications bell: new work experience offers, events, apprenticeships and videos since this device last
// opened the bell. The list is built with the site (refreshed every 30 minutes); "last opened" is kept in this browser.
(() => {
  const btn = document.getElementById('bell'), panel = document.getElementById('bell-panel'), data = document.getElementById('notif-data');
  if (!btn || !data) return;
  const items = JSON.parse(data.textContent || '[]');
  const ICON = { work: '🧑‍💼', event: '📅', job: '🎓', video: '🎬', mine: '🟣', place: '💼' }, LABEL = { work: 'Work experience', event: 'Event', job: 'Apprenticeship for you', video: 'Video', mine: 'My date', place: 'Placement / job' };
  let seen = 0; try { seen = +localStorage.getItem('bell-seen') || 0; } catch {}
  if (!seen) seen = Date.now() - 7 * 864e5; // first visit: count the last week as new
  const isNew = (i) => Date.parse(i.at) > seen;
  const ago = (iso) => { const d = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 864e5)); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
  const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const badge = () => {
    const n = items.filter(isNew).length, el = document.getElementById('bell-n');
    el.hidden = !n; el.textContent = n > 9 ? '9+' : n;
    btn.classList.toggle('ring', n > 0);
    btn.setAttribute('aria-label', n ? `Notifications: ${n} new` : 'Notifications');
  };
  function render() {
    const n = items.filter(isNew).length;
    document.getElementById('bell-sub').textContent = n ? `${n} new since you last looked` : 'Nothing new since you last looked';
    document.getElementById('bell-list').innerHTML = items.length ? items.map((i) => `<li class="${isNew(i) ? 'is-new' : ''}">
      <a href="${esc(i.u)}"${/^https?:/.test(i.u) ? ' target="_blank" rel="noopener"' : ''}><span class="bi" aria-hidden="true">${ICON[i.k]}</span>
      <span><b>${esc(i.t)}</b><small>${LABEL[i.k]} · ${esc(i.s)}</small><small class="when">${isNew(i) ? '<em>New</em> · ' : ''}${i.why === 'soon' ? '⏰ coming up this week' : i.why === 'closing' ? '⏰ closes this week, apply now' : ago(i.at)}</small></span></a></li>`).join('')
      : '<li class="empty">Nothing in the last 3 weeks yet.</li>';
  }
  const open = (on) => {
    panel.hidden = !on; btn.setAttribute('aria-expanded', String(on));
    if (on) { render(); try { localStorage.setItem('bell-seen', String(Date.now())); } catch {} }
    else { try { seen = +localStorage.getItem('bell-seen') || seen; } catch {} badge(); } // opening counts as "seen"
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); open(panel.hidden); });
  document.addEventListener('click', (e) => { if (!panel.hidden && !panel.contains(e.target)) open(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) open(false); });
  badge();
})();
