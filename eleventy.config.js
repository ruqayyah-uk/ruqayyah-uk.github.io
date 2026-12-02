export default function (cfg) {
  cfg.addPassthroughCopy('src/assets');
  cfg.addGlobalData('built', () => new Date().toISOString());
  const london = (iso, opts) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Europe/London', ...opts });
  cfg.addFilter('when', (iso) => iso ? london(iso, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' UK' : 'not yet');
  cfg.addFilter('date', (iso) => iso ? london(iso, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  cfg.addFilter('ago', (iso) => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 6e4);
    return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  });

  // Season totals worked out from the match list, so only matches ever need typing in
  cfg.addFilter('season', (matches = []) => {
    const bat = matches.filter((m) => m.runs != null);
    const outs = bat.filter((m) => !m.notOut).length;
    const runs = bat.reduce((s, m) => s + m.runs, 0);
    const best = bat.reduce((b, m) => (m.runs > b.runs ? m : b), { runs: -1 });
    const bowl = matches.filter((m) => m.wickets != null);
    const wkts = bowl.reduce((s, m) => s + m.wickets, 0);
    const conceded = bowl.reduce((s, m) => s + (m.conceded || 0), 0);
    const bestB = bowl.reduce((b, m) => (m.wickets > b.wickets || (m.wickets === b.wickets && (m.conceded || 0) < (b.conceded ?? 1e9)) ? m : b), { wickets: -1 });
    return {
      matches: matches.length, runs, outs,
      average: outs ? (runs / outs).toFixed(1) : (runs ? `${runs}*` : '-'),
      highest: best.runs >= 0 ? `${best.runs}${best.notOut ? '*' : ''}` : '-',
      fifties: bat.filter((m) => m.runs >= 50).length,
      wickets: wkts, bowlAvg: wkts ? (conceded / wkts).toFixed(1) : '-',
      bestBowling: bestB.wickets >= 0 ? `${bestB.wickets}/${bestB.conceded ?? 0}` : '-',
      catches: matches.reduce((s, m) => s + (m.catches || 0), 0),
    };
  });
  cfg.addFilter('daysTo', (iso) => Math.max(0, Math.ceil((Date.parse(iso) - Date.now()) / 864e5)));
  cfg.addPassthroughCopy('src/files');
  cfg.addFilter('byType', (items = [], t) => items.filter((i) => i.type === t));
  cfg.addFilter('closingSoon', (vs = [], n = 6) => vs.filter((v) => v.closes && Date.parse(v.closes) >= Date.now() - 864e5).sort((a, b) => a.closes.localeCompare(b.closes)).slice(0, n));
  cfg.addFilter('newWithin', (vs = [], firstSeen = {}, days = 7) => vs.filter((v) => Date.parse(v.posted || firstSeen[v.id] || 0) > Date.now() - days * 864e5));
  cfg.addFilter('sectors', (vs = []) => Object.entries(vs.reduce((m, v) => ({ ...m, [v.sector]: (m[v.sector] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]));
  cfg.addFilter('matches', (vs = [], interests = []) => vs.filter((v) => interests.some((i) => v.sector === i || new RegExp(i, 'i').test(v.course))));
  cfg.addFilter('wageNum', (w = '') => { const m = String(w).replace(/,/g, '').match(/£(\d+(?:\.\d+)?)/); if (!m) return 0; const n = +m[1]; return /hour/i.test(w) ? Math.round(n * 37.5 * 52) : /week/i.test(w) ? n * 52 : n; });
  // Upcoming events page. Event dates are plain days (YYYY-MM-DD), read at noon UTC so no timezone shifts the day.
  const day = (s) => new Date(`${s}T12:00:00Z`);
  const todayIso = () => new Date().toISOString().slice(0, 10);
  cfg.addFilter('dayNum', (s) => day(s).getUTCDate());
  cfg.addFilter('monShort', (s) => day(s).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }));
  cfg.addFilter('byMonth', (evs = []) => Object.entries(evs.reduce((m, e) => {
    const k = day(e.date).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    (m[k] ??= []).push(e); return m;
  }, {})));
  cfg.addFilter('withinDays', (evs = [], n = 30) => evs.filter((e) => Date.parse(e.date) - Date.now() <= n * 864e5));
  // My calendar: just what the calendar needs, so the page stays small
  cfg.addFilter('calVacs', (vs = []) => vs.filter((v) => v.closes).map(({ id, title, employer, closes, url }) => ({ id, title, employer, closes, url })));
  cfg.addFilter('calEvents', (es = []) => es.map(({ title, date, end, time, url, venue, kind, online, more }) => ({ title, date, end, time, url, venue, kind, online, more })));
  cfg.addFilter('videoSources', (vs = []) => Object.entries(vs.reduce((m, v) => ({ ...m, [v.source]: (m[v.source] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]));
  cfg.addFilter('withTopic', (evs = [], t) => evs.filter((e) => (e.topics || []).includes(t)));
  cfg.addFilter('newEvents', (evs = [], firstSeen = {}, days = 7) => evs.filter((e) => Date.parse(firstSeen[e.url] || 0) > Date.now() - days * 864e5));
  // News roll: my own upcoming dates and every main event (key dates, UCAS, fairs) always, then the next few others, by date
  const isMain = (e) => e.source === 'Key date' || e.source === 'UCAS' || e.kind === 'Fair';
  cfg.addFilter('rollItems', (mine = [], evs = [], n = 12) => [...mine, ...evs.filter(isMain), ...evs.filter((e) => !isMain(e)).slice(0, n)]
    .map((e) => ({ ...e, main: isMain(e), mine: !e.url && !e.source })).sort((a, b) => a.date.localeCompare(b.date)));
  cfg.addFilter('pastMine', (evs = []) => evs.filter((e) => e.date && (e.end || e.date) < todayIso()).map((e) => ({ ...e, mine: true, kind: 'Mine', venue: e.where, url: e.link })));
  cfg.addFilter('upcomingMine', (evs = []) => evs.filter((e) => e.date && (e.end || e.date) >= todayIso()).sort((a, b) => a.date.localeCompare(b.date)));
  return { dir: { input: 'src', output: '_site' } };
}
