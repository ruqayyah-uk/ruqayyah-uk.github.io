// Ruqayyah's live data, refreshed by the GitHub Action every 6 hours (or `npm run data`):
//  1. Every degree-level apprenticeship (levels 6 and 7) on GOV.UK "Find an apprenticeship"
//  2. Apprenticeship and education news (Amazing Apprenticeships, GOV.UK, BBC Education)
// A source that fails keeps its previous data, so the site never goes blank.
import { readFile, writeFile } from 'node:fs/promises';

const DATA = (f) => new URL(`../src/_data/${f}`, import.meta.url);
const UA = { 'user-agent': 'Mozilla/5.0 (family site; degree apprenticeship tracker)' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const decode = (s = '') => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const get = async (url) => { const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); };
const prevOf = async (f) => { try { return JSON.parse(await readFile(DATA(f), 'utf8')); } catch { return {}; } };

// Sector from the training course name, for the filter on the page
const SECTORS = [
  ['Digital & tech', /software|digital|data|cyber|technolog|network|devops|computer|\bai\b|artificial/i],
  ['Engineering', /engineer|manufactur|mechan|electr|aerospace|nuclear|control systems|robot|product design/i],
  ['Business & finance', /account|financ|business|management|chartered manager|banking|actuar|tax|audit|marketing|sales|investment|insurance|procurement/i],
  ['Law', /solicitor|legal|law|paralegal/i],
  ['Health & science', /nurs|health|clinical|physio|therap|pharm|scien|laborator|psycholog|paramedic|midwi|dietit|dietet|radiograph|podiatr|operating department|occupational|veterinar/i],
  ['Construction & property', /surveyor|construct|civil|architect|building|property|quantity|planning|estate/i],
  ['Public service & teaching', /teach|police|social work|public|policy|civil service/i],
];
const sector = (course) => SECTORS.find(([, re]) => re.test(course))?.[0] ?? 'Other';
const isoDay = (s) => { const d = Date.parse(`${s.replace(/^[A-Za-z]+day\s+/, '')} 12:00 UTC`); return Number.isNaN(d) ? null : new Date(d).toISOString().slice(0, 10); };

async function apprenticeships() {
  const base = 'https://www.findapprenticeship.service.gov.uk';
  const out = [];
  for (let page = 1; page <= 60; page++) {
    const html = await get(`${base}/apprenticeships?sort=AgeAsc&levelIds=6&levelIds=7&pageNumber=${page}`);
    const items = html.split('das-search-results__list-item').slice(1);
    const total = +(html.match(/([\d,]+) results/)?.[1].replace(/,/g, '') ?? 0);
    if (!items.length) { if (out.length < total) throw new Error(`page ${page} empty after ${out.length} of ${total}`); break; }
    for (const it of items) {
      const id = it.match(/\/apprenticeship\/(VAC\d+)/)?.[1];
      if (!id) continue;
      const p = [...it.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/g)].map(([, t]) => decode(t));
      const field = (name) => p.find((t) => t.startsWith(name))?.slice(name.length).trim() ?? '';
      const course = field('Training course');
      out.push({
        id, url: `${base}/apprenticeship/${id}`,
        title: decode(it.match(/vacancy-title">([\s\S]*?)<\/span>/)?.[1]),
        employer: p[0] ?? '', location: p[1] ?? '',
        level: /level 7/i.test(course) ? 7 : 6, course: course.replace(/\s*\(level \d\)\s*$/i, ''), sector: sector(`${course} ${decode(it.match(/vacancy-title">([\s\S]*?)<\/span>/)?.[1])}`),
        wage: field('Wage'), start: isoDay(field('Start date')),
        // "Closes on Monday 22 February 2027" or "Closes in 7 days (Tuesday 8 December 2026 at 11:59pm)"
        closes: isoDay((p.find((t) => t.startsWith('Closes')) ?? '').replace(/^Closes in \d+ days?\s*\(/, '').replace(/^Closes (?:on\s*)?/, '').replace(/\s*at .*$|\)$/, '')),
        posted: isoDay(p.find((t) => t.startsWith('Posted'))?.replace(/^Posted\s*/, '') ?? ''),
      });
    }
    await sleep(1200); // be polite to GOV.UK
    if (out.length >= total) break;
  }
  console.log(`parsed ${out.length} listings`);
  if (out.length < 20) throw new Error(`only ${out.length} vacancies parsed`);
  return [...new Map(out.map((v) => [v.id, v])).values()];
}

async function rss(source, url, filter = () => true) {
  const xml = await get(url);
  return [...xml.matchAll(/<(item|entry)[\s>]([\s\S]*?)<\/\1>/g)].map(([, , it]) => {
    const link = it.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? decode(it.match(/<link>([\s\S]*?)<\/link>/)?.[1]);
    const d = Date.parse(decode(it.match(/<(?:pubDate|updated|published)>([\s\S]*?)</)?.[1]));
    return { source, title: decode(it.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]), link, date: Number.isNaN(d) ? null : new Date(d).toISOString() };
  }).filter((h) => h.title && h.link && h.date && filter(h));
}

// --- apprenticeships
const prevA = await prevOf('apprenticeships.json');
const a = { updated: new Date().toISOString() };
try {
  a.vacancies = await apprenticeships();
  // first-seen tracking, so the page can say what's new since the last check
  const firstSeen = prevA.firstSeen ?? {};
  for (const v of a.vacancies) firstSeen[v.id] ??= a.updated;
  a.firstSeen = Object.fromEntries(Object.entries(firstSeen).filter(([id]) => a.vacancies.some((v) => v.id === id)));
} catch (e) { console.warn(`Apprenticeships: ${e.message} — keeping previous`); Object.assign(a, prevA, { stale: true }); }
await writeFile(DATA('apprenticeships.json'), JSON.stringify(a, null, 1) + '\n');
console.log(`apprenticeships: ${a.vacancies?.length ?? 0}`);

// --- news
const prevN = await prevOf('news.json');
const APPRENTICE = /apprentic|t level|skills|ucas|universit|a.level|career|work experience/i;
const SOURCES = [
  ['Amazing Apprenticeships', 'https://amazingapprenticeships.com/feed/'],
  ['GOV.UK', 'https://www.gov.uk/search/news-and-communications.atom?keywords=apprenticeships', (h) => APPRENTICE.test(h.title)],
  ['BBC Education', 'https://feeds.bbci.co.uk/news/education/rss.xml'],
];
const n = { updated: new Date().toISOString(), items: [] };
for (const [source, url, f] of SOURCES) {
  try { n.items.push(...(await rss(source, url, f)).slice(0, 12)); }
  catch (e) { console.warn(`${source}: ${e.message} — keeping previous`); n.items.push(...(prevN.items ?? []).filter((h) => h.source === source)); }
}
n.items.sort((x, y) => y.date.localeCompare(x.date));
await writeFile(DATA('news.json'), JSON.stringify(n, null, 1) + '\n');
console.log(`news: ${n.items.length}`);

// --- events: degree apprenticeship open days, information sessions and careers fairs, in London and online.
// Eventbrite's search pages carry each event as schema.org JSON (name, date, venue, link). Searches also
// return a lot aimed at employers and training providers, so only student-facing events are kept.
const EB_UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const EVENT_SEARCHES = ['united-kingdom--london/degree-apprenticeship', 'online/degree-apprenticeship', 'united-kingdom--london/apprenticeship-open-day', 'united-kingdom--london/careers-fair'];
// Kept: the title is about apprenticeships or careers, or it's an open day whose description mentions degree/higher
// apprenticeships. Generic "open day" alone matched dental clinics, nurseries and wedding fairs.
const TITLE_OK = /apprentic|careers? (fair|event|festival|day|conversations?)|future focus|insight (day|evening|event|session)|work experience|ucas/i;
const OPEN_DAY = /open (day|event|evening|afternoon)|taster/i;
const DESC_OK = /degree apprentice|higher apprentice|apprenticeships? (at|with|in|and)|level [67] apprentice/i;
const NOT_FOR_HER = /\bemployers?\b|compliance|levy|fund(ing)?\b|financial management|off.the.job|for leaders|\bL&D\b|training providers?|dinner|networking|business network|job fair|psycholog|psychedelic|for parents|parents? (&|and) (guardians|carers)|helping your child|teachers|armed forces|plumbing|electrical|floorlay|construction campus|adult (learn|courses)|leadership|managers? programme|bootcamp|registered apprenticeships|pre-apprenticeship|primary|nursery|pre-school|early years|postgraduate|master'?s|doctoral|research programmes|wedding|dental|landlord|museum|supported internship|your business|unlocking talent|that work\b|build a youth|grants?\b|maryland|\bU\.?S\.?A?\b|subcontract|rules\b|changes 20\d\d|how to prepare|recruitment education|build your talent|workbc|skilled trades/i;
const forHer = (name, desc) => !NOT_FOR_HER.test(name) && !/\bfor employers\b|\bemployers (who|looking)/i.test(desc)
  && (TITLE_OK.test(name) || (OPEN_DAY.test(name) && DESC_OK.test(desc)));

async function events() {
  const seen = new Map();
  for (const q of EVENT_SEARCHES) for (let page = 1; page <= 3; page++) {
    const r = await fetch(`https://www.eventbrite.co.uk/d/${q}/?page=${page}`, { headers: EB_UA, signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error(`Eventbrite ${r.status} for ${q}`);
    const html = await r.text();
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let d; try { d = JSON.parse(json); } catch { continue; }
      for (const { item: e } of d?.itemListElement ?? []) {
        if (!e?.name || !e.startDate || !e.url) continue;
        const url = e.url.split('?')[0];
        const online = e.location?.['@type'] === 'VirtualLocation' || /Online/.test(e.eventAttendanceMode ?? '');
        const a = e.location?.address ?? {};
        const text = `${e.name} ${e.description ?? ''}`;
        if (!forHer(decode(e.name), decode(e.description ?? ''))) continue;
        const key = `${decode(e.name).toLowerCase()}|${e.startDate}`;
        if ([...seen.values()].some((x) => `${x.title.toLowerCase()}|${x.date}` === key)) continue;
        seen.set(url, {
          title: decode(e.name), date: e.startDate.slice(0, 10), end: (e.endDate ?? e.startDate).slice(0, 10), url, online,
          venue: online ? 'Online' : [e.location?.name, a.addressLocality].filter(Boolean).filter((v, i, all) => all.indexOf(v) === i).join(', '),
          about: decode(e.description ?? '').slice(0, 220), sector: sector(text),
        });
      }
    }
    await sleep(1200);
  }
  const today = new Date().toISOString().slice(0, 10), yearOut = new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10);
  const upcoming = [...seen.values()].filter((x) => x.end >= today && x.date <= yearOut).sort((x, y) => x.date.localeCompare(y.date));
  // A session that repeats (same title, e.g. monthly discovery sessions) shows once, at its next date, with the later dates listed
  const byTitle = new Map();
  for (const x of upcoming) {
    const k = x.title.toLowerCase();
    if (byTitle.has(k)) byTitle.get(k).more.push(x.date); else byTitle.set(k, { ...x, more: [] });
  }
  const list = [...byTitle.values()];
  if (list.length < 5) throw new Error(`only ${list.length} events kept, the page layout may have changed`);
  return list;
}

const prevE = await prevOf('events.json');
const ev = { updated: new Date().toISOString() };
try { ev.items = await events(); } catch (e) { console.warn(`Events: ${e.message} — keeping previous`); Object.assign(ev, prevE, { stale: true }); }
await writeFile(DATA('events.json'), JSON.stringify(ev, null, 1) + '\n');
console.log(`events: ${ev.items?.length ?? 0}`);
