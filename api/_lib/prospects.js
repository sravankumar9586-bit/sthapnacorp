// Client-finding agent. Each morning it reads news and filing feeds for businesses that need company-secretarial
// work right now: listed companies whose Company Secretary just left, secretarial-audit and retainership tenders,
// and startups that just raised money (allotment filings have tight deadlines). New finds are saved so they are
// shown only once, and the owner gets one email with the best of them, why each needs us now, and a short
// personal note to send. Nothing is ever sent to the businesses themselves: the owner decides and writes.
const { query } = require('./db');
const { parseRss, fetchText } = require('./watch');

const SITE = process.env.SITE_URL || 'https://www.sthapnacorp.com';
const PHONE = '+91 86861 45656';
const MAX_IN_EMAIL = 8;

function newsUrl(q, days) {
  return 'https://news.google.com/rss/search?q=' + encodeURIComponent(q + ' when:' + (days || 7) + 'd') + '&hl=en-IN&gl=IN&ceid=IN:en';
}

const SOURCES = [
  {
    id: 'cs-vacancy',
    label: 'Listed company lost its Company Secretary',
    url: newsUrl('("resignation of company secretary" OR "company secretary and compliance officer") (resignation OR resigns OR resigned OR cessation)'),
    keep: /resign|cessation|steps? down|stepped down|quits?/i,
    drop: /\bappoint(s|ed|ment)?\b|\bdesignat/i,
  },
  {
    id: 'secretarial-tender',
    label: 'Tender for secretarial work',
    url: newsUrl('("secretarial audit" OR "practising company secretary" OR "practicing company secretary") (tender OR bid OR empanelment OR "expression of interest" OR retainership OR quotation OR RFP)', 14),
    keep: /tender|bid|empanel|expression of interest|\bEOI\b|retainer|retainership|quotation|\bRFP\b|\bNIT\b/i,
    drop: /award(ed)?|result|cancel+ed|corrigendum/i,
  },
  {
    id: 'startup-funding',
    label: 'Startup just raised money',
    url: newsUrl('startup (raises OR raised OR secures) (seed OR "pre-seed" OR "pre-Series A" OR "Series A" OR "angel round") (Hyderabad OR Telangana OR Vijayawada OR Visakhapatnam OR Bengaluru OR Chennai OR Pune)'),
    keep: /rais|secur|bag|funding|round/i,
    drop: /fund (launch|close)|\bVC fund\b|crore fund\b|layoff|shut/i,
  },
];

const LOCAL_RE = /hyderabad|secunderabad|telangana|andhra|vijayawada|visakhapatnam|vizag|guntur|warangal|tirupati/i;

// Company named in a headline: text before the first ":" / " - " / verb, trimmed of outlet suffixes.
function companyFrom(title) {
  const t = String(title).replace(/\s+-\s+[^-]+$/, '').trim(); // drop " - Outlet"
  const m = t.match(/^(.+?)(?::|\s+(?:announces|accepts|informs|intimates|says|raises|raised|secures|bags|invites|reports|notifies|board)\b)/i);
  return (m ? m[1] : t.split(/\s+/).slice(0, 4).join(' ')).trim().slice(0, 120);
}

function brief(src, title) {
  const co = companyFrom(title);
  if (src.id === 'cs-vacancy') {
    return {
      company: co,
      why: 'Their Company Secretary has left. A listed company must fill the post within three months, and until then its LODR filings, board meetings and ROC forms still fall due.',
      offer: 'Interim secretarial support until the new CS joins, the secretarial audit, and help shortlisting a replacement.',
      draft: `Dear Sir/Madam,\n\nI saw ${co}'s filing that your Company Secretary has stepped down. Until the new CS joins, I can support your team with the SEBI LODR filings, board and committee meetings and ROC forms that fall due, so nothing slips in the meantime.\n\nI handle corporate-secretarial work for listed and unlisted companies. Could I call you this week for ten minutes?\n\nRegards,\nSravan Kumar\nSthapnaCorp · ${PHONE} · ${SITE.replace(/^https?:\/\//, '')}`,
      where: 'Contact: the compliance or investor-relations email on their BSE/NSE filing or website.',
    };
  }
  if (src.id === 'secretarial-tender') {
    return {
      company: co,
      why: 'A public body is inviting bids for company-secretarial work. Bids close on a fixed date.',
      offer: 'Bid for it, or pass it to a practising CS partner if it needs a Certificate of Practice, years of practice or a local office you don\'t have.',
      draft: '',
      where: 'Open the notice, check eligibility (Certificate of Practice, years in practice, turnover, local office) and the closing date, then bid on the portal it names.',
    };
  }
  return {
    company: co,
    why: 'They just raised money. Share allotment has tight deadlines: PAS-3 within 15 days of allotment, MGT-14 within 30 days of the special resolution, and FC-GPR within 30 days if any money came from abroad.',
    offer: 'A fixed-fee allotment pack: resolutions, PAS-3, MGT-14, FC-GPR where needed, and updated registers.',
    draft: `Hi,\n\nCongratulations on the round. After a raise, the allotment paperwork runs on tight clocks: PAS-3 within 15 days of allotment, MGT-14 within 30 days of the special resolution, and FC-GPR within 30 days if any of the money came from abroad.\n\nIf your team would like this handled end to end for a fixed fee, I'd be glad to help, and I can share a short checklist either way.\n\nRegards,\nSravan Kumar\nSthapnaCorp · ${PHONE} · ${SITE.replace(/^https?:\/\//, '')}`,
    where: 'Contact: a founder on LinkedIn or the email on their website. Skip it if they clearly have an in-house CS.',
  };
}

function score(src, title) {
  let s = { 'cs-vacancy': 30, 'secretarial-tender': 20, 'startup-funding': 10 }[src.id] || 0;
  if (LOCAL_RE.test(title)) s += 15;
  return s;
}

async function checkSource(src, firstRun) {
  const fresh = [];
  let scanned = 0;
  let matched = 0;
  try {
    const items = parseRss(await fetchText(src.url, 12000));
    scanned = items.length;
    const seenCo = new Set();
    for (const it of items) {
      if (!src.keep.test(it.title) || src.drop.test(it.title)) continue;
      const b = brief(src, it.title);
      // One entry per company (outlets repeat the same filing); tenders are kept one per notice.
      const key = src.id + ':' + (src.id === 'secretarial-tender' ? it.url : b.company.toLowerCase().replace(/\b(limited|ltd|private|pvt)\b\.?/g, '').replace(/^.*?-based\s+/, '').replace(/[^a-z0-9]/g, '')).slice(0, 300);
      if (seenCo.has(key)) continue;
      seenCo.add(key);
      matched++;
      const status = firstRun ? 'archived' : 'new';
      const r = await query(
        `INSERT INTO prospects (source, company_key, title, url, published_at, score, brief, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id, source, title, url, score, brief, status`,
        [src.id, key, it.title, it.url, it.published && !isNaN(it.published) ? it.published.toISOString() : null, score(src, it.title), JSON.stringify(b), status]
      );
      if (r.rows.length && r.rows[0].status === 'new') fresh.push(Object.assign(r.rows[0], { label: src.label }));
    }
    await query(
      `INSERT INTO watch_sources (source, checked_at, ok, scanned, matched, error) VALUES ($1, NOW(), TRUE, $2, $3, NULL)
       ON CONFLICT (source) DO UPDATE SET checked_at = NOW(), ok = TRUE, scanned = $2, matched = $3, error = NULL`,
      ['client-' + src.id, scanned, matched]
    );
  } catch (e) {
    const msg = (e && e.name === 'AbortError') ? 'Timed out' : String(e && e.message || e).slice(0, 300);
    await query(
      `INSERT INTO watch_sources (source, checked_at, ok, scanned, matched, error) VALUES ($1, NOW(), FALSE, 0, 0, $2)
       ON CONFLICT (source) DO UPDATE SET checked_at = NOW(), ok = FALSE, error = $2`,
      ['client-' + src.id, msg]
    );
  }
  return fresh;
}

async function findClients() {
  const known = new Set((await query("SELECT source FROM watch_sources WHERE source LIKE 'client-%'")).rows.map((r) => r.source));
  // The first run only learns what is already out there, so the first email isn't a backlog.
  const results = await Promise.all(SOURCES.map((s) => checkSource(s, !known.has('client-' + s.id))));
  return results.flat().sort((a, b) => b.score - a.score);
}

function emailHtml(found, esc) {
  return found.slice(0, MAX_IN_EMAIL).map((p) => {
    const b = p.brief || {};
    return `<div style="border:1px solid #E5DFD4;border-radius:8px;padding:14px 16px;margin:0 0 14px">
      <div style="font-size:13px;color:#7E786F;margin-bottom:4px">${esc(p.label)}</div>
      <div style="font-size:17px;font-weight:bold;margin-bottom:6px"><a href="${esc(p.url)}" style="color:#0D1B3E">${esc(b.company || p.title)}</a></div>
      <div style="font-size:14px;margin-bottom:6px">${esc(p.title)}</div>
      <div style="font-size:14px"><strong>Why now:</strong> ${esc(b.why || '')}</div>
      <div style="font-size:14px"><strong>What to offer:</strong> ${esc(b.offer || '')}</div>
      <div style="font-size:14px;color:#7E786F">${esc(b.where || '')}</div>
      ${b.draft ? `<div style="font-size:13px;color:#7E786F;margin:10px 0 4px">Note to send yourself, after checking the filing:</div><pre style="white-space:pre-wrap;font-family:Georgia,serif;font-size:14px;background:#FAF8F4;border-radius:6px;padding:10px;margin:0">${esc(b.draft)}</pre>` : ''}
    </div>`;
  }).join('');
}

module.exports = { SOURCES, findClients, emailHtml, companyFrom, brief };
