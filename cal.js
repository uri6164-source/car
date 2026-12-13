/* מאיר קאר – קוד משותף: תאריך עברי, חגים, לוח שנה, זמינות, חיבור לשרת */
(function () {
  'use strict';
  const MC = (window.MC = {});
  const pad = n => String(n).padStart(2, '0');

  /* ---------- תאריכים (מחרוזות YYYY-MM-DD, זמן מקומי) ---------- */
  MC.ds = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  MC.pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  MC.add = (s, n) => { const d = MC.pd(s); d.setDate(d.getDate() + n); return MC.ds(d); };
  MC.today = () => MC.ds(new Date());
  MC.nowT = () => { const d = new Date(); return MC.ds(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  MC.dow = s => MC.pd(s).getDay();
  MC.diff = (a, b) => Math.round((MC.pd(b) - MC.pd(a)) / 864e5);
  MC.DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  MC.greg = s => { const [y, m, d] = s.split('-'); return +d + '.' + +m + '.' + y; };
  const GM = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  MC.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- לוח עברי ---------- */
  const HF = new Intl.DateTimeFormat('en-u-ca-hebrew', { day: 'numeric', month: 'long', year: 'numeric' });
  const HC = {};
  MC.heb = s => {
    if (HC[s]) return HC[s];
    const o = {};
    HF.formatToParts(MC.pd(s)).forEach(p => { if (p.type === 'day') o.d = +p.value; else if (p.type === 'month') o.m = p.value; else if (p.type === 'year') o.y = +p.value; });
    return (HC[s] = o);
  };
  const MN = { Tishri: 'תשרי', Heshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט', 'Adar I': 'אדר א׳', Adar: 'אדר', 'Adar II': 'אדר ב׳', Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול' };
  MC.gem = n => {
    const O = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], H = ['', 'ק', 'ר', 'ש', 'ת'];
    let s = ''; n %= 1000;
    while (n >= 400) { s += 'ת'; n -= 400; }
    if (n >= 100) { s += H[Math.floor(n / 100)]; n %= 100; }
    if (n === 15) s += 'טו'; else if (n === 16) s += 'טז'; else s += T[Math.floor(n / 10)] + O[n % 10];
    return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
  };
  MC.hMonth = s => MN[MC.heb(s).m] || MC.heb(s).m;
  MC.hebStr = s => { const h = MC.heb(s); return MC.gem(h.d) + ' ' + (MN[h.m] || h.m) + ' ' + MC.gem(h.y); };
  MC.full = s => 'יום ' + MC.DAYS[MC.dow(s)] + ', ' + MC.hebStr(s) + ' (' + MC.greg(s) + ')';

  /* חגים: yt = יום טוב (אין השאלה), אחרת רק תווית */
  MC.hol = s => {
    const h = MC.heb(s), m = h.m, d = h.d;
    if (m === 'Tishri') {
      if (d === 1 || d === 2) return { n: 'ראש השנה', yt: 1 };
      if (d === 10) return { n: 'יום כיפור', yt: 1 };
      if (d === 15) return { n: 'סוכות', yt: 1 };
      if (d === 22) return { n: 'שמיני עצרת', yt: 1 };
      if (d === 9) return { n: 'ערב יום כיפור' };
      if (d === 14) return { n: 'ערב סוכות' };
      if (d === 21) return { n: 'הושענא רבה' };
      if (d > 15 && d < 21) return { n: 'חוה״מ סוכות' };
    }
    if (m === 'Nisan') {
      if (d === 15) return { n: 'פסח', yt: 1 };
      if (d === 21) return { n: 'שביעי של פסח', yt: 1 };
      if (d === 14) return { n: 'ערב פסח' };
      if (d > 15 && d < 21) return { n: 'חוה״מ פסח' };
    }
    if (m === 'Sivan') { if (d === 6) return { n: 'שבועות', yt: 1 }; if (d === 5) return { n: 'ערב שבועות' }; }
    if (m === 'Elul' && d === 29) return { n: 'ערב ראש השנה' };
    if ((m === 'Adar' || m === 'Adar II') && d === 14) return { n: 'פורים' };
    if ((m === 'Adar' || m === 'Adar II') && d === 15) return { n: 'שושן פורים' };
    for (let k = 0; k < 8; k++) { const p = MC.heb(MC.add(s, -k)); if (p.m === 'Kislev' && p.d === 25) return { n: 'חנוכה' }; }
    return null;
  };

  /* חודש עברי: הימים מא׳ בחודש עד סופו */
  MC.month = anchor => {
    let a = anchor; while (MC.heb(a).d > 1) a = MC.add(a, -1);
    const days = []; let s = a; const m0 = MC.heb(a).m;
    while (MC.heb(s).m === m0) { days.push(s); s = MC.add(s, 1); }
    const f = MC.pd(days[0]), l = MC.pd(days[days.length - 1]);
    const sub = f.getMonth() === l.getMonth() ? GM[f.getMonth()] + ' ' + f.getFullYear()
      : GM[f.getMonth()] + (f.getFullYear() !== l.getFullYear() ? ' ' + f.getFullYear() : '') + ' – ' + GM[l.getMonth()] + ' ' + l.getFullYear();
    return { title: MC.hMonth(a) + ' ' + MC.gem(MC.heb(a).y), sub, days, lead: MC.dow(days[0]), prev: MC.add(a, -1), next: s };
  };

  /* ---------- זמינות ---------- */
  const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const hm = n => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
  MC.hm = hm; MC.mins = mins;
  MC.DEF = { name: 'מאיר קאר', rules: '', place: '', phone: '', dayStart: '07:00', dayEnd: '23:00', maxDays: 7, blockShabbat: true, blockHolidays: true };
  /* ctx = {cfg, busy:[{f,t,s:'a'|'p',id?}], blocked:{date:reason}} */
  MC.closed = (s, ctx) => {
    const c = ctx.cfg;
    if (ctx.blocked[s] != null) return ctx.blocked[s] || 'לא זמין';
    if (c.blockShabbat && MC.dow(s) === 6) return 'שבת';
    const h = MC.hol(s); if (c.blockHolidays && h && h.yt) return h.n;
    return '';
  };
  const segs = (s, ctx, kind) => {
    const ds = s + 'T' + ctx.cfg.dayStart, de = s + 'T' + ctx.cfg.dayEnd, out = [];
    ctx.busy.forEach(b => { if (b.s !== kind) return; if (b.f < de && b.t > ds) { const f = b.f > ds ? b.f : ds, t = b.t < de ? b.t : de; out.push([mins(f.slice(11)), mins(t.slice(11)), b]); } });
    out.sort((a, b) => a[0] - b[0]);
    const mg = []; out.forEach(x => { const l = mg[mg.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else mg.push([x[0], x[1]]); });
    return mg;
  };
  MC.dayInfo = (s, ctx) => {
    const today = MC.today();
    if (s < today) return { st: 'past' };
    const cl = MC.closed(s, ctx); if (cl) return { st: 'closed', why: cl };
    const A = mins(ctx.cfg.dayStart), B = mins(ctx.cfg.dayEnd), mg = segs(s, ctx, 'a');
    const cov = mg.reduce((a, x) => a + x[1] - x[0], 0), pend = segs(s, ctx, 'p').length > 0;
    const free = []; let c = A; mg.forEach(x => { if (x[0] > c) free.push([c, x[0]]); c = Math.max(c, x[1]); }); if (c < B) free.push([c, B]);
    const real = free.filter(f => f[1] - f[0] >= 60);
    if (!real.length || cov >= B - A - 30) return { st: 'busy', pend };
    if (cov > 0) return { st: 'part', pend, free: real.map(f => hm(f[0]) + '–' + hm(f[1])) };
    return { st: 'free', pend };
  };
  /* בדיקת בקשה: f,t = 'YYYY-MM-DDTHH:MM' */
  MC.check = (f, t, ctx, ignoreId) => {
    const c = ctx.cfg;
    if (!f || !t || t <= f) return { err: 'שעת ההחזרה צריכה להיות אחרי שעת האיסוף' };
    if (f < MC.nowT()) return { err: 'מועד האיסוף כבר עבר' };
    const d1 = f.slice(0, 10), d2 = t.slice(0, 10), n = MC.diff(d1, d2) + 1;
    if (n > c.maxDays) return { err: 'אפשר לבקש עד ' + c.maxDays + ' ימים ברצף' };
    if (f.slice(11) < c.dayStart || t.slice(11) > c.dayEnd) return { err: 'האיסוף וההחזרה בין ' + c.dayStart + ' ל-' + c.dayEnd };
    for (let s = d1; s <= d2; s = MC.add(s, 1)) { const cl = MC.closed(s, ctx); if (cl) return { err: 'ב' + MC.full(s) + ' הרכב לא זמין (' + cl + ')', conflict: 1 }; }
    const hit = ctx.busy.find(b => b.s === 'a' && b.id !== ignoreId && b.f < t && b.t > f);
    if (hit) return { err: 'הרכב כבר תפוס בחלק מהזמן הזה', conflict: 1 };
    const pend = ctx.busy.find(b => b.s === 'p' && b.id !== ignoreId && b.f < t && b.t > f);
    return { ok: 1, warn: pend ? 'יש בקשה אחרת שממתינה לאישור בזמן הזה – ייתכן שרק אחת תאושר.' : '' };
  };
  /* הצעת מועדים חלופיים באותו אורך */
  MC.suggest = (f, t, ctx, max) => {
    const d1 = f.slice(0, 10), out = [], len = MC.diff(d1, t.slice(0, 10));
    const tryAt = k => { const nd = MC.add(d1, k), nf = nd + f.slice(10), nt = MC.add(nd, len) + t.slice(10); if (MC.check(nf, nt, ctx).ok) out.push({ f: nf, t: nt }); };
    for (let k = 1; k <= 45 && out.length < (max || 3); k++) { tryAt(k); if (out.length < (max || 3) && MC.add(d1, -k) >= MC.today()) tryAt(-k); }
    return out.sort((a, b) => a.f < b.f ? -1 : 1);
  };
  MC.span = (f, t) => {
    const d1 = f.slice(0, 10), d2 = t.slice(0, 10);
    return d1 === d2 ? MC.full(d1) + ', ' + f.slice(11) + '–' + t.slice(11)
      : 'מ' + MC.full(d1) + ' בשעה ' + f.slice(11) + ' עד ' + MC.full(d2) + ' בשעה ' + t.slice(11);
  };

  /* ---------- ציור לוח החודש ---------- */
  MC.render = (el, o) => {
    const M = MC.month(o.anchor);
    let h = '<div class="cal-hd"><button type="button" class="cal-nav" data-go="' + M.prev + '" aria-label="החודש הקודם">→</button><div><div class="cal-t">' + M.title + '</div><div class="cal-s">' + M.sub + '</div></div><button type="button" class="cal-nav" data-go="' + M.next + '" aria-label="החודש הבא">←</button></div>';
    h += '<div class="cal-g" role="grid"><div class="cal-w">א׳</div><div class="cal-w">ב׳</div><div class="cal-w">ג׳</div><div class="cal-w">ד׳</div><div class="cal-w">ה׳</div><div class="cal-w">ו׳</div><div class="cal-w">ש׳</div>';
    for (let i = 0; i < M.lead; i++) h += '<div class="cal-x"></div>';
    M.days.forEach(s => {
      const c = o.cell(s), hol = MC.hol(s);
      h += '<button type="button" class="cal-d ' + c.cls + (s === MC.today() ? ' today' : '') + '" data-d="' + s + '"' + (c.dis ? ' disabled' : '') + ' aria-label="' + MC.esc(MC.full(s) + (c.aria ? ' – ' + c.aria : '')) + '">'
        + '<span class="cal-n">' + MC.gem(MC.heb(s).d) + '</span><span class="cal-gn">' + MC.pd(s).getDate() + '</span>'
        + (hol && !(c.lab === hol.n) ? '<span class="cal-h">' + hol.n + '</span>' : '')
        + (c.lab ? '<span class="cal-l">' + MC.esc(c.lab) + '</span>' : '') + (c.extra || '') + '</button>';
    });
    h += '</div>';
    el.innerHTML = h;
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => o.nav(b.dataset.go));
    el.querySelectorAll('.cal-d').forEach(b => b.onclick = () => o.click(b.dataset.d));
  };

  /* ---------- חיבור לשרת (או מצב הדגמה) ---------- */
  const CFG = window.MEIRCAR || {};
  /* מנקה כתובת שהודבקה; מחזיר {url} או {err} */
  MC.normUrl = raw => {
    let u = String(raw || '').trim().replace(/^["'\s]+|["'\s]+$/g, '');
    if (!u) return { err: 'הדביקו את הכתובת' };
    if (/^AKfy[\w-]{20,}$/.test(u)) u = 'https://script.google.com/macros/s/' + u + '/exec';
    u = u.split('#')[0].split('?')[0];
    u = u.replace(/^https:\/\/script\.google\.com\/a\/macros\/[^/]+\/s\//, 'https://script.google.com/macros/s/');
    if (/\/dev$/.test(u)) return { err: 'זו כתובת בדיקה שמסתיימת ב-/dev. צריך את הכתובת של הפריסה, זו שמסתיימת ב-/exec' };
    if (/script\.google\.com\/(home|d\/)/.test(u)) return { err: 'זו הכתובת של עורך הקוד. צריך את כתובת אפליקציית האינטרנט שמקבלים בסוף הפריסה (מסתיימת ב-/exec)' };
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u)) return { err: 'הכתובת לא נראית נכונה. היא צריכה להתחיל ב-https://script.google.com/macros/s/ ולהסתיים ב-/exec' };
    return { url: u };
  };
  MC.siteApi = MC.normUrl(CFG.API).url || '';
  MC.API = MC.siteApi;
  if (window.MEIRCAR_ADMIN) { try { const l = MC.normUrl(localStorage.getItem('meircar-api')).url; if (l) MC.API = l; } catch (_) {} }
  MC.demo = !MC.API;
  MC.setApi = u => { MC.API = u || ''; MC.demo = !MC.API; try { if (u) localStorage.setItem('meircar-api', u); else localStorage.removeItem('meircar-api'); } catch (_) {} };
  const tfetch = (url, opt, ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms || 25000); return fetch(url, Object.assign({ signal: c.signal }, opt)).finally(() => clearTimeout(t)); };
  MC.api = async (a, data, url) => {
    if (MC.demo && !url) return DEMO(a, data || {});
    const base = url || MC.API;
    let r;
    try {
      if (a === 'avail' || a === 'hello') r = await tfetch(base + '?' + new URLSearchParams(Object.assign({ a }, data)), { cache: 'no-store' });
      else r = await tfetch(base, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ a }, data)) });
    } catch (e) { const x = new Error(e.name === 'AbortError' ? 'השרת לא ענה בזמן' : 'אין תשובה מהשרת'); x.net = 1; throw x; }
    if (!r.ok) throw new Error('השרת החזיר שגיאה (' + r.status + ')');
    const txt = await r.text();
    try { return JSON.parse(txt); } catch (_) { const x = new Error('השרת החזיר תשובה לא צפויה'); x.html = 1; throw x; }
  };
  MC.ctx = res => {
    const blocked = {}; (res.blocked || []).forEach(b => blocked[b.d] = b.r || '');
    return { cfg: Object.assign({}, MC.DEF, res.cfg || {}), busy: res.busy || [], blocked };
  };

  /* מצב הדגמה: שומר בדפדפן הזה בלבד, כדי לראות את האתר עובד לפני החיבור לגיליון */
  function DEMO(a, b) {
    const K = 'meircar-demo';
    let S; try { S = JSON.parse(localStorage.getItem(K)); } catch (_) {}
    if (!S) {
      const t = MC.today(), nx = k => { let s = MC.add(t, k); while (MC.dow(s) === 6 || (MC.hol(s) || {}).yt) s = MC.add(s, 1); return s; };
      const d1 = nx(2), d2 = nx(4), d3 = nx(6);
      S = { cfg: {}, blk: [{ d: nx(9), r: 'טיפול במוסך' }], req: [
        { id: 'D1', c: t + 'T10:00', n: 'משה כהן', p: '0501234567', e: 'moshe@example.com', f: d1 + 'T08:00', t: d1 + 'T13:00', why: 'נסיעה לרופא', note: '', st: 'אושר', an: '', at: '' },
        { id: 'D2', c: t + 'T11:00', n: 'יעקב לוי', p: '0527654321', e: 'yaakov@example.com', f: d2 + 'T07:00', t: d2 + 'T23:00', why: 'חתונה בצפון', note: '', st: 'אושר', an: '', at: '' },
        { id: 'D3', c: t + 'T12:00', n: 'אברהם פרידמן', p: '0548887777', e: 'avraham@example.com', f: d3 + 'T16:00', t: d3 + 'T20:00', why: 'קניות', note: 'אחזיר עם מיכל מלא', st: 'ממתין', an: '', at: '' }] };
    }
    const save = () => localStorage.setItem(K, JSON.stringify(S));
    const cfg = Object.assign({}, MC.DEF, { name: 'מאיר קאר', owner: 'meir@example.com', rules: 'מחזירים את הרכב נקי ועם אותה כמות דלק.', place: 'רחוב הדוגמה 1', phone: '050-0000000', remind: true, digest: true, notifyNew: true, remindHour: 20 }, S.cfg);
    const pub = () => ({ name: cfg.name, rules: cfg.rules, place: cfg.place, phone: cfg.phone, dayStart: cfg.dayStart, dayEnd: cfg.dayEnd, maxDays: cfg.maxDays, blockShabbat: cfg.blockShabbat, blockHolidays: cfg.blockHolidays });
    const busy = () => S.req.filter(r => r.st === 'אושר' || r.st === 'ממתין').map(r => ({ f: r.f, t: r.t, s: r.st === 'אושר' ? 'a' : 'p', id: r.id }));
    const isAdmin = () => b.key === 'demo';
    let res;
    switch (a) {
      case 'hello': res = { ok: 1, app: 'meircar', v: 2, ready: true, demo: 1 }; break;
      case 'avail': res = { ok: 1, busy: busy().map(x => ({ f: x.f, t: x.t, s: x.s })), blocked: S.blk, cfg: pub() }; break;
      case 'req': {
        if (b.hp) { res = { ok: 1, id: 'X' }; break; }
        const ctx = MC.ctx({ busy: busy(), blocked: S.blk, cfg: pub() }), ck = MC.check(b.f, b.t, ctx);
        if (!ck.ok) { res = { err: ck.err, conflict: ck.conflict }; break; }
        const id = 'D' + Date.now().toString(36).toUpperCase();
        S.req.push({ id, c: MC.nowT(), n: b.n, p: b.p, e: b.e, f: b.f, t: b.t, why: b.why || '', note: b.note || '', st: 'ממתין', an: '', at: '' }); save(); res = { ok: 1, id }; break; }
      default:
        if (!isAdmin()) { res = { err: 'key' }; break; }
        if (a === 'list') res = { ok: 1, req: S.req.slice().reverse(), blocked: S.blk, cfg };
        else if (a === 'decide') {
          const r = S.req.find(x => x.id === b.id); if (!r) { res = { err: 'הבקשה לא נמצאה' }; break; }
          if (b.st === 'אושר' && !b.force) { const ctx = MC.ctx({ busy: busy(), blocked: S.blk, cfg: pub() }); const hit = ctx.busy.find(x => x.s === 'a' && x.id !== r.id && x.f < r.t && x.t > r.f); if (hit) { res = { err: 'conflict' }; break; } }
          r.st = b.st; r.an = b.note || ''; r.alt = b.alt || ''; r.at = MC.nowT(); save(); res = { ok: 1, mailed: 1 };
        } else if (a === 'add') {
          if (!b.force && busy().find(x => x.s === 'a' && x.f < b.t && x.t > b.f)) { res = { err: 'conflict' }; break; }
          S.req.push({ id: 'D' + Date.now().toString(36).toUpperCase(), c: MC.nowT(), n: b.n, p: b.p || '', e: b.e || '', f: b.f, t: b.t, why: b.why || '', note: b.note || 'נוסף ידנית', st: 'אושר', an: '', at: MC.nowT() }); save(); res = { ok: 1, mailed: b.e && !b.nomail ? 1 : 0 };
        } else if (a === 'block') { if (!S.blk.find(x => x.d === b.d)) S.blk.push({ d: b.d, r: b.r || '' }); save(); res = { ok: 1 }; }
        else if (a === 'unblock') { S.blk = S.blk.filter(x => x.d !== b.d); save(); res = { ok: 1 }; }
        else if (a === 'cfg') { S.cfg = Object.assign(S.cfg, b.cfg); save(); res = { ok: 1 }; }
        else if (a === 'test') res = { ok: 1, to: cfg.owner };
        else if (a === 'status') res = { ok: 1, v: 2, demo: 1, trigger: true, hour: cfg.remindHour || 20, quota: 100, sheet: '', owner: cfg.owner, tz: 'Asia/Jerusalem', lastRun: '', lastSum: '', total: S.req.length };
        else if (a === 'nightNow') res = { ok: 1, sum: { pick: 1, ret: 0, expired: 0, sent: 0, demo: 1 } };
        else if (a === 'trigger') res = { ok: 1, v: 2, trigger: true, hour: cfg.remindHour || 20 };
        else res = { err: 'פעולה לא מוכרת' };
    }
    return new Promise(r => setTimeout(() => r(JSON.parse(JSON.stringify(res))), 150));
  }
  MC.demoReset = () => localStorage.removeItem('meircar-demo');
})();
