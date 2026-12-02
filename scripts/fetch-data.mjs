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
// ONLY=events (comma list) runs just those sections: the 30-minute events check skips the 6-hourly ones
const ONLY = process.env.ONLY?.split(',').map((x) => x.trim());
const want = (k) => !ONLY || ONLY.includes(k);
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

if (want('apprenticeships')) {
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

}

if (want('news')) {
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

}

// --- events, for an A-level student looking at degree apprenticeships. Four places:
//  1. Uptree (uptree.co/events): employers' insight days, work experience days and webinars for Year 12-13.
//     The best source for placements. Titles start with a place ("London:", "National:", "Virtual:", "Leeds:").
//  2. Eventbrite (London + online): universities' and employers' degree apprenticeship information sessions.
//     Its search pages carry schema.org JSON. Searches also return a lot that isn't for her, so an event must be
//     about apprenticeships AND mention degree / higher / level 6-7 or sixth formers.
//  3. UCAS Discovery: the big university + apprenticeship exhibitions; London dates from UCAS's own page.
//  4. src/_data/keyEvents.json: fixed national dates checked by hand (e.g. National Apprenticeship Week).
// Runs every 30 minutes on its own (ONLY=events, see events.yml) as well as with the 6-hourly full refresh.
const EB_UA = { 'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' };
const page = async (url) => { const r = await fetch(url, { headers: EB_UA, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r.text(); };

// Topics for the tabs on the Events page. An event can be in more than one.
const TOPICS = [
  ['it', /\b(it|ict)\b|tech|software|digital|data|cyber|computer|coding|cloud|\bai\b|artificial intelligence|stem|engineer|intelligence agenc|gchq/i],
  ['commerce', /commerc|business|retail|market(ing|er)|advertis|brand|sales|management|manager|consult|operations|logistics|hospitality|customer|enterprise|entrepreneur|supply chain|procurement|project|property/i],
  ['economics', /econom|financ|bank|invest|accountan|accounting|audit|\btax\b|actuar|insurance|asset management|wealth|treasury|trading|markets|kpmg|deloitte|\bpwc\b|\bey\b|schroders|goldman|morgan|barclays|hsbc|lloyds|natwest|bank of england/i],
  ['law', /\blaw\b|legal|solicitor|barrister|paralegal|chartered legal|baker mckenzie|clifford chance|linklaters|a&o shearman|allen & overy|freshfields|slaughter and may|trowers|winston taylor|taylor wessing|herbert smith|dla piper|eversheds|pinsent|irwin mitchell|addleshaw|dwf\b|cms\b/i],
  ['work', /work experience|insight (day|session|evening|week)|spring (week|insight|into)|internship|placement|virtual work|work shadow|taster day/i],
  ['careers', /insight|work experience|placement|internship|spring week|mentoring|masterclass|assessment|application|careers?|fair|exhibition|discovery|open (day|evening|event)|webinar|information session|apprenticeship week/i],
];
const topicsOf = (text) => TOPICS.filter(([, re]) => re.test(text)).map(([k]) => k);
const levelOf = (text) => /level 7|master'?s|\bMSc\b|\bMBA\b/i.test(text) ? 7 : /level 6|degree|bachelor|\bBSc\b|\bBA\b/i.test(text) ? 6 : null;

// 1. Uptree. "Tue 8th Dec 2026 @ 10:00 AM"
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const ymd = (d, mon, y) => `${y}-${String(MONTHS[mon.slice(0, 3).toLowerCase()]).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
async function uptree() {
  const out = [];
  for (let p = 1; p <= 10; p++) {
    const r = await fetch(`https://uptree.co/events/?page=${p}`, { headers: EB_UA, signal: AbortSignal.timeout(25000) });
    if (r.status === 404 && p > 1) break; // past the last page
    if (!r.ok) throw new Error(`${r.status} uptree page ${p}`);
    const cards = (await r.text()).split('aria-label="event item"').slice(1);
    if (!cards.length) break;
    for (const c of cards) {
      const href = c.match(/listings-card__title">\s*<a href="([^"]+)"/)?.[1];
      const full = decode(c.match(/listings-card__title">\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1]);
      const when = decode(c.match(/listings-card__subtitle">([\s\S]*?)<\/h4>/)?.[1]).match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\s+(\d{4})(?:\s*@\s*(\d{1,2}:\d{2}\s*[AP]M))?/);
      if (!href || !full || !when) continue;
      const [, place, rest] = full.match(/^([^:]{2,30}):\s*(.+)$/) ?? [, '', full];
      const online = /online event/i.test(c) || /virtual|online/i.test(place);
      if (!online && !/london|national/i.test(place)) continue; // another city: too far
      const employer = href.split('/')[2]?.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase()) ?? '';
      const venue = online ? 'Online' : /national/i.test(place) ? 'National (check the venue)' : 'London';
      out.push({ title: rest, date: ymd(when[1], when[2], when[3]), time: when[4] ?? null, url: `https://uptree.co${href}`, online, venue,
        about: `${employer}. Free; places are limited, so apply early through Uptree.`, kind: 'Employer', level: levelOf(rest),
        topics: [...new Set([...topicsOf(`${rest} ${employer}`), 'careers'])], sector: sector(`${rest} ${employer}`), source: 'Uptree' });
    }
    await sleep(1200);
  }
  if (out.length < 3) throw new Error(`only ${out.length} London/online events found, the page layout may have changed`);
  return out;
}

// 2. Eventbrite
const EVENT_SEARCHES = ['united-kingdom--london/degree-apprenticeship', 'online/degree-apprenticeship', 'online/level-6-apprenticeship', 'united-kingdom--london/higher-apprenticeship'];
const DEGREE = /degree apprentice|degree-apprentice|higher apprentice|level [67] apprentice/i;
const STUDENTS = /sixth.formers?|year 1[23]\b|a.level students|school leavers?|post.?18/i;
const NOT_FOR_HER = /\bemployers?\b|compliance|levy|fund(ing)?\b|financial management|off.the.job|for leaders|\bL&D\b|training providers?|dinner|networking|business network|job fair|for parents|parents? (&|and) (guardians|carers)|helping your child|teachers|armed forces|plumbing|electrical|adult (learn|courses)|leadership|bootcamp|registered apprenticeships|pre-apprenticeship|postgraduate|doctoral|top.up|end.point assessment|\bEPA\b|your business|unlocking talent|that work\b|build a youth|grants?\b|maryland|\bU\.?S\.?A?\b|subcontract|rules\b|changes 20\d\d|how to prepare|recruitment|build your talent|workbc|skilled trades|cpd\b|diploma in|\bcim\b/i;
const forHer = (name, desc) => !NOT_FOR_HER.test(name) && !/\bfor employers\b|\bemployers (who|looking)|levy.payers?|existing apprentices/i.test(desc)
  && /apprentic/i.test(`${name} ${desc}`) && (DEGREE.test(name) || DEGREE.test(desc) || STUDENTS.test(name));
const kindOf = (text) => /fair|exhibition|festival|future focus|showcase|expo/i.test(text) ? 'Fair'
  : /universit|college|institute|school of|campus|\bUCL\b|\bLSE\b|\bKCL\b/i.test(text) ? 'University' : 'Info session';

async function eventbrite() {
  const seen = new Map();
  for (const q of EVENT_SEARCHES) for (let p = 1; p <= 2; p++) { // 2 pages each: enough, and gentle enough to run every 30 minutes
    const html = await page(`https://www.eventbrite.co.uk/d/${q}/?page=${p}`);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      let d; try { d = JSON.parse(json); } catch { continue; }
      for (const { item: e } of d?.itemListElement ?? []) {
        if (!e?.name || !e.startDate || !e.url) continue;
        const name = decode(e.name), about = decode(e.description ?? '');
        if (!forHer(name, about)) continue;
        const url = e.url.split('?')[0];
        const online = e.location?.['@type'] === 'VirtualLocation' || /Online/.test(e.eventAttendanceMode ?? '');
        const a = e.location?.address ?? {};
        const venue = online ? 'Online' : [e.location?.name, a.addressLocality].filter(Boolean).filter((v, i, all) => all.indexOf(v) === i).join(', ');
        const text = `${name} ${about}`;
        seen.set(url, { title: name, date: e.startDate.slice(0, 10), end: (e.endDate ?? e.startDate).slice(0, 10), url, online, venue,
          about: about.slice(0, 220), kind: kindOf(`${name} ${venue} ${about}`), level: levelOf(text), topics: topicsOf(text), sector: sector(text), source: 'Eventbrite' });
      }
    }
    await sleep(1200);
  }
  const list = [...seen.values()];
  if (list.length < 3) throw new Error(`only ${list.length} events kept, the page layout may have changed`);
  return list;
}

// 3. UCAS Discovery: table rows like <a href="/events/ucas-discovery-london-2027-481911"><strong>London</strong></a>: 15 - 16 March 2027, ExCel, London
async function ucasDiscovery() {
  const html = await page('https://www.ucas.com/applying/you-apply/what-and-where-study/open-days-and-events/ucas-discovery-events');
  const out = [];
  for (const [, href, place, when] of html.matchAll(/<td><a href="(\/events\/ucas-discovery-[^"]*london[^"]*)"><strong>([^<]+)<\/strong><\/a><strong>:\s*<\/strong>([^<]+)<\/td>/gi)) {
    const m = decode(when).match(/(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s+([A-Za-z]+)\s+(\d{4}),\s*(.+)$/);
    if (!m) continue;
    out.push({ title: `UCAS Discovery ${decode(place)}`, date: ymd(m[1], m[3], m[4]), end: ymd(m[2] || m[1], m[3], m[4]), url: `https://www.ucas.com${href}`,
      online: false, venue: m[5].trim(), kind: 'Fair', level: 6, topics: ['careers'], sector: 'Other', source: 'UCAS',
      about: 'Universities and degree apprenticeship employers under one roof, with talks on applying. Free for students; book a place.' });
  }
  if (!out.length) throw new Error('no London dates found, the page layout may have changed');
  return out;
}

if (want('events')) {
  const prevE = await prevOf('events.json');
  const ev = { updated: new Date().toISOString(), items: [] };
  const today = new Date().toISOString().slice(0, 10), yearOut = new Date(Date.now() + 400 * 864e5).toISOString().slice(0, 10);
  for (const [name, job] of [['Uptree', uptree], ['Eventbrite', eventbrite], ['UCAS', ucasDiscovery]]) {
    try { const got = await job(); ev.items.push(...got); console.log(`  ${name}: ${got.length}`); }
    catch (e) { console.warn(`Events (${name}): ${e.message} — keeping previous`); ev.stale = true; ev.items.push(...(prevE.items ?? []).filter((x) => x.source === name)); }
  }
  const keyEvents = (await prevOf('keyEvents.json')).events ?? [];
  ev.items.push(...keyEvents.map((k) => ({ online: false, sector: 'Other', level: null, about: '', venue: 'Across England', topics: ['careers'], ...k, end: k.end ?? k.date, source: 'Key date' })));
  // when each event first appeared, so the page can flag new ones
  // (the very first run records everything as long-known, so the page doesn't flag the whole list as new)
  const firstRun = !prevE.firstSeen, firstSeen = prevE.firstSeen ?? {};
  // upcoming only (UCAS's next year runs a little past 12 months); a session that repeats (same title) shows once,
  // at its next date, with the later dates listed
  const byTitle = new Map();
  for (const x of ev.items.filter((x) => (x.end ?? x.date) >= today && x.date <= yearOut).sort((a, b) => a.date.localeCompare(b.date))) {
    x.end ??= x.date;
    const k = x.title.toLowerCase();
    if (byTitle.has(k)) byTitle.get(k).more.push(x.date); else byTitle.set(k, { ...x, more: [] });
  }
  ev.items = [...byTitle.values()];
  // Past events: anything from the previous list whose date has gone by is kept (a year) for the Past tab.
  // A repeating session leaves one entry per date it ran.
  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const past = new Map((prevE.past ?? []).map((x) => [`${x.url}|${x.date}`, x]));
  for (const x of prevE.items ?? []) {
    [x.date, ...(x.more ?? [])].forEach((d, i) => {
      const end = i ? d : x.end ?? d;
      if (end >= today) return;
      const { more, ...rest } = x;
      past.set(`${x.url}|${d}`, { ...rest, date: d, end, time: i ? null : x.time });
    });
  }
  ev.past = [...past.values()].filter((x) => x.end >= yearAgo).sort((a, b) => b.date.localeCompare(a.date));
  for (const x of ev.items) firstSeen[x.url] ??= firstRun ? '2000-01-01T00:00:00.000Z' : ev.updated;
  ev.firstSeen = Object.fromEntries(Object.entries(firstSeen).filter(([u]) => ev.items.some((x) => x.url === u)));
  await writeFile(DATA('events.json'), JSON.stringify(ev, null, 1) + '\n');
  console.log(`events: ${ev.items.length}`);
}

// --- videos: careers and lecture videos from firms and LSE, via each YouTube channel's public feed (no key needed).
// New uploads appear by themselves on the 30-minute refresh. Corporate channels post a lot of business commentary,
// so where noted only careers-related videos are kept.
const CHANNELS = [
  ['LSE', 'UCK08_B5SZwoEUk2hDPMOijQ', 'talks'],                    // public lectures and talks
  ['PwC UK Careers', 'UCU6aAmRx46r85kt4jZ84BoQ', 'careers'],
  ['Deloitte Careers UK', 'UC3x8cLCdhAP-Jc9yrpqlZpw', 'careers'],
  ['EY UK Careers', 'UCI9tLQ9dgDHOsxprNwORRVQ', 'careers'],
  ['KPMG UK', 'UCvPEMdN_orGlB2PWWetg8yw', 'careers', /career|graduate|apprentic|school leaver|student|intern|insight|work experience|life at|day in the life|early career|spring|join us|trainee|placement/i],
  ['Amazing Apprenticeships', 'UCKCnTdj2V5RGMDdN2RogjCQ', 'apprenticeships'],
];
if (want('videos')) {
  const prevV = await prevOf('videos.json');
  const vids = { updated: new Date().toISOString(), items: [] };
  for (const [source, id, kind, only] of CHANNELS) {
    try {
      const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
      const got = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(([, e]) => ({
        source, kind, id: e.match(/<yt:videoId>([^<]+)/)?.[1], title: decode(e.match(/<title>([\s\S]*?)<\/title>/)?.[1]),
        date: e.match(/<published>([^<]+)/)?.[1], about: decode(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1]).slice(0, 200),
      })).filter((v) => v.id && v.title && v.date && !/#/.test(v.title) && (!only || only.test(`${v.title} ${v.about}`)));
      vids.items.push(...got.slice(0, 12));
    } catch (e) { console.warn(`Videos (${source}): ${e.message} — keeping previous`); vids.items.push(...(prevV.items ?? []).filter((v) => v.source === source)); }
  }
  vids.items.sort((a, b) => b.date.localeCompare(a.date));
  const seen = prevV.firstSeen ?? null; vids.firstSeen = {};
  for (const v of vids.items) vids.firstSeen[v.id] = seen?.[v.id] ?? (seen ? vids.updated : '2000-01-01T00:00:00.000Z');
  await writeFile(DATA('videos.json'), JSON.stringify(vids, null, 1) + '\n');
  console.log(`videos: ${vids.items.length}`);
}

// --- placements: Uptree's opportunities for school leavers (vacation schemes, placements, school-leaver jobs,
// apprenticeships), each with an application deadline. London, national and remote ones are kept.
if (want('placements')) {
  const prevP = await prevOf('placements.json');
  const pl = { updated: new Date().toISOString(), items: [] };
  try {
    const seenUrl = new Set();
    for (let p = 1; p <= 15; p++) {
      const r = await fetch(`https://uptree.co/opportunities/?page=${p}`, { headers: EB_UA, signal: AbortSignal.timeout(25000) });
      if (r.status === 404 && p > 1) break;
      if (!r.ok) throw new Error(`${r.status} uptree opportunities page ${p}`);
      const cards = (await r.text()).split('aria-label="opportunity item"').slice(1);
      let added = 0;
      for (const c of cards) {
        const href = c.match(/listings-card__title">\s*<a href="([^"]+)"/)?.[1];
        const full = decode(c.match(/listings-card__title">\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1]);
        if (!href || !full || seenUrl.has(href)) continue;
        seenUrl.add(href); added++;
        const dl = decode(c.match(/Application deadline:\s*([^<]+)/)?.[1]).match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\s+(\d{4})/);
        const st = decode(c.match(/(?:Placement )?start date:\s*([^<]+)/i)?.[1]).match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,})\s+(\d{4})/);
        const place = decode(c.match(/<address[^>]*>([\s\S]*?)<\/address>/)?.[1]);
        const [, employer, title] = full.match(/^([^:]{2,60}):\s*(.+)$/) ?? [, href.split('/')[2]?.replace(/-/g, ' '), full];
        pl.items.push({ title, employer, url: `https://uptree.co${href}`, deadline: dl ? ymd(dl[1], dl[2], dl[3]) : null, start: st ? ymd(st[1], st[2], st[3]) : null,
          place, topics: [...new Set([...topicsOf(`${title} ${employer}`)])], source: 'Uptree' });
      }
      if (!added) break;
      await sleep(1200);
    }
    const today = new Date().toISOString().slice(0, 10);
    pl.items = pl.items.filter((x) => (!x.deadline || x.deadline >= today) && (!x.place || /london|national|remote|online|virtual|uk|multiple|various/i.test(x.place)))
      .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    if (pl.items.length < 3) throw new Error(`only ${pl.items.length} placements kept, the page layout may have changed`);
  } catch (e) { console.warn(`Placements: ${e.message} — keeping previous`); Object.assign(pl, prevP, { stale: true }); }
  const first = !prevP.firstSeen, seenAt = prevP.firstSeen ?? {}; pl.firstSeen = {};
  for (const x of pl.items) pl.firstSeen[x.url] = seenAt[x.url] ?? (first ? '2000-01-01T00:00:00.000Z' : pl.updated);
  await writeFile(DATA('placements.json'), JSON.stringify(pl, null, 1) + '\n');
  console.log(`placements: ${pl.items.length}`);
}
