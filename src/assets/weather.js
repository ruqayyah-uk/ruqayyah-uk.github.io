// London weather pill, the last item in the menu bar. Live from Open-Meteo (free, no key, allows browsers to read it):
// fetched when the page opens and every 15 minutes while it's visible. Hidden until it has data, so a failed
// fetch just means no pill. Hover (or tap on phones) shows today's high/low, rain chance and wind.
(() => {
  const btn = document.getElementById('wx'), card = document.getElementById('wx-card');
  if (!btn || !window.fetch) return;
  const URL_ = 'https://api.open-meteo.com/v1/forecast?latitude=51.5074&longitude=-0.1278'
    + '&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m'
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FLondon&forecast_days=1';
  // WMO weather codes → [day icon, night icon, words, colour class]
  const W = (c) => c === 0 ? ['☀️', '🌙', 'Clear', 'sun'] : c === 1 ? ['🌤️', '🌙', 'Mostly clear', 'sun'] : c === 2 ? ['⛅', '☁️', 'Partly cloudy', 'cloud']
    : c === 3 ? ['☁️', '☁️', 'Overcast', 'cloud'] : c === 45 || c === 48 ? ['🌫️', '🌫️', 'Fog', 'fog']
    : c >= 51 && c <= 57 ? ['🌦️', '🌧️', 'Drizzle', 'rain'] : c >= 61 && c <= 67 ? ['🌧️', '🌧️', c >= 66 ? 'Freezing rain' : c === 65 ? 'Heavy rain' : 'Rain', 'rain']
    : c >= 71 && c <= 77 ? ['🌨️', '🌨️', 'Snow', 'snow'] : c >= 80 && c <= 82 ? ['🌦️', '🌧️', 'Showers', 'rain']
    : c === 85 || c === 86 ? ['🌨️', '🌨️', 'Snow showers', 'snow'] : c >= 95 ? ['⛈️', '⛈️', 'Thunderstorm', 'storm'] : ['🌡️', '🌡️', 'Weather', 'cloud'];
  const r = (n) => Math.round(n);
  const KEY = 'wx-london';

  function show(d) {
    const c = d.current, t = d.daily, [dayIco, nightIco, words, tone] = W(c.weather_code);
    const night = !c.is_day, ico = night ? nightIco : dayIco;
    btn.className = `wx-btn wx-${night && tone === 'sun' ? 'night' : tone}${night ? ' is-night' : ''}`;
    btn.innerHTML = `<span class="wx-ico" aria-hidden="true">${ico}</span><span class="wx-t">${r(c.temperature_2m)}°</span>`;
    btn.setAttribute('aria-label', `London weather: ${words}, ${r(c.temperature_2m)} degrees. Show more`);
    const rain = t.precipitation_probability_max?.[0];
    const when = new Date(`${c.time}:00`).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    card.innerHTML = `<div class="wx-h"><span class="wx-big">${ico}</span><div><b>${words}</b><span>London · ${r(c.temperature_2m)}°C, feels ${r(c.apparent_temperature)}°</span></div></div>
      <div class="wx-row"><span>Today</span><b>${r(t.temperature_2m_max[0])}° / ${r(t.temperature_2m_min[0])}°</b></div>
      ${rain != null ? `<div class="wx-row"><span>Chance of rain</span><b>${rain}%${rain >= 60 ? ' ☔' : ''}</b></div>` : ''}
      <div class="wx-row"><span>Wind</span><b>${r(c.wind_speed_10m)} km/h</b></div>
      <div class="wx-foot">Updated ${when} · Open-Meteo</div>`;
    btn.hidden = false;
  }

  async function load() {
    if (document.hidden) return;
    try {
      const res = await fetch(URL_, { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      if (!d.current) return;
      show(d);
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), d })); } catch {}
    } catch { /* offline: keep whatever is showing */ }
  }

  // show the last reading straight away if it's under 30 minutes old, then refresh
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Date.now() - s.at < 30 * 6e4) show(s.d); } catch {}
  load();
  setInterval(load, 15 * 6e4);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  // tap/click toggles the card (hover shows it too, via CSS); Esc or a tap elsewhere closes it
  const set = (open) => { card.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); set(!card.classList.contains('open')); });
  document.addEventListener('click', (e) => { if (!card.contains(e.target)) set(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
})();
