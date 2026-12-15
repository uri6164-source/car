/****************************************************************
 *  מאיר קאר – קוד השרת (Google Apps Script)
 *  מדביקים את כל הקובץ הזה בעורך של Apps Script שפתוח מתוך הגיליון
 *  (תוספים ← Apps Script), שומרים, ומריצים פעם אחת את setup.
 *  כל ההוראות בקובץ README.md
 ****************************************************************/

var VERSION = 10;
var TZ = 'Asia/Jerusalem';
var SH_REQ = 'בקשות', SH_BLK = 'חסימות', SH_CFG = 'הגדרות';
var COLS = ['id', 'c', 'n', 'p', 'e', 'f', 't', 'why', 'note', 'st', 'an', 'alt', 'at', 'rem'];
var HEAD = ['מזהה', 'נשלחה', 'שם', 'טלפון', 'אימייל', 'איסוף', 'החזרה', 'מטרה', 'הערה', 'סטטוס', 'תשובה', 'הצעה', 'עודכן', 'תזכורות'];
var CFG_DEF = [
  ['name', 'מאיר קאר', 'שם האתר'],
  ['owner', '', 'אימייל לקבלת התראות'],
  ['site', '', 'כתובת האתר (לקישורים במיילים)'],
  ['place', '', 'מקום האיסוף'],
  ['phone', '', 'טלפון לשאלות'],
  ['rules', 'מחזירים את הרכב בזמן, נקי ועם אותה כמות דלק.\nכל נזק או דו"ח – באחריות המשאיל.', 'כללי ההשאלה'],
  ['dayStart', '07:00', 'שעת איסוף מוקדמת'],
  ['dayEnd', '23:00', 'שעת החזרה מאוחרת'],
  ['maxDays', 7, 'מקסימום ימים ברצף'],
  ['blockShabbat', true, 'לחסום שבתות'],
  ['blockHolidays', true, 'לחסום ימים טובים'],
  ['notifyNew', true, 'מייל על בקשה חדשה'],
  ['remind', true, 'תזכורות למשאילים'],
  ['digest', true, 'סיכום ערב לבעל הרכב'],
  ['remindHour', 20, 'שעת התזכורות והסיכום (0–23)'],
  ['city', 'ירושלים', 'עיר (לזמני שבת)'],
  ['candleMin', 40, 'הדלקת נרות – דקות לפני השקיעה'],
  ['havdalaMin', 40, 'צאת שבת – דקות אחרי השקיעה'],
  ['erevMargin', 30, 'בערב שבת מחזירים עד כמה דקות לפני הדלקת נרות'],
  ['tzOn', true, 'צינתוק כשמאשרים בקשה טלפונית'],
  ['ymToken', '', 'ימות המשיח: מספר מערכת:סיסמה'],
  ['ymCaller', '', 'ימות המשיח: מספר שממנו יגיע הצינתוק'],
  ['bridge', '', 'כתובת הגשר ב-Cloudflare'],
  ['tzMode', 'free', 'צינתוק: free = רשימה אישית בחינם, paid = ישיר (עולה יחידות)'],
  ['tzFolder', '99', 'שלוחה שבה נוצרות שלוחות ההרשמה לצינתוקים'],
  ['tzEnd', '/', 'לאן עובר המתקשר אחרי ההרשמה לצינתוקים'],
  ['tzAnswer', true, 'אפשר לענות לצינתוק ולהיכנס למערכת'],
  ['pass', '', 'סיסמת הניהול'],
  ['ivrAdmins', '', 'טלפונים שנכנסים לשלוחת הניהול בלי קוד (מופרדים בפסיק)'],
  ['ivrPin', '', 'קוד כניסה לשלוחת הניהול בטלפון'],
  ['ivrKey', '', 'מפתח הגשר לימות המשיח (נוצר אוטומטית)']
];
var PUBLIC_KEYS = ['name', 'rules', 'place', 'phone', 'dayStart', 'dayEnd', 'maxDays', 'blockShabbat', 'blockHolidays', 'city', 'candleMin', 'havdalaMin', 'erevMargin'];

/* ======================= כניסה ======================= */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.a === 'avail') return out_(safe_(function () { ensure_(); return avail_(); }));
  if (p.a === 'hello') return out_(safe_(hello_));
  if (p.a === 'tzq' || p.a === 'jobs') return out_(safe_(function () { return tzQueue_(p); }));
  if (p.a === 'ivr') { var txt; try { txt = ivr_(p); } catch (x) { console.error(x && x.stack || x); txt = 'id_list_message=t-' + say_('יש תקלה זמנית במערכת נסו שוב מאוחר יותר') + '&go_to_folder=hangup'; } return ContentService.createTextOutput(txt || 'noop'); }
  return ContentService.createTextOutput('מאיר קאר – השרת פעיל ✓ (גרסה ' + VERSION + ')');
}

function doPost(e) {
  return out_(safe_(function () {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var a = b.a;
    if (a === 'hello') return hello_();
    if (a === 'init') return init_(b);
    ensure_();
    if (a === 'avail') return avail_();
    if (a === 'req') return request_(b);
    var cfg = readCfg_();
    if (!cfg.pass) return { err: 'notready' };
    if (String(b.key || '') !== String(cfg.pass)) { Utilities.sleep(600); return { err: 'key' }; }
    switch (a) {
      case 'list': return adminList_(cfg);
      case 'decide': return decide_(b, cfg);
      case 'add': return addManual_(b, cfg);
      case 'block': return block_(b);
      case 'unblock': return unblock_(b);
      case 'cfg': return saveCfg_(b.cfg || {}, cfg);
      case 'test': return testMail_(cfg);
      case 'status': return status_(cfg);
      case 'trigger': installTrigger_(cfg.remindHour); return status_(readCfg_());
      case 'nightNow': return { ok: 1, sum: nightly(true) };
      case 'ivrKey': return ivrKey_(cfg);
      case 'tzTest': return tzTest_(cfg);
    }
    return { err: 'פעולה לא מוכרת' };
  }));
}

/* ---- חיבור ראשוני מדף הניהול ---- */
function hello_() {
  var cfg = readCfg_();
  return { ok: 1, app: 'meircar', v: VERSION, ready: !!cfg.pass, name: cfg.name };
}
function init_(b) {
  return withLock_(function () {
    var cfg = readCfg_();
    if (cfg.pass) return { err: 'already' };
    var pass = String(b.pass || '').trim();
    if (pass.length < 6) return { err: 'סיסמה של 6 תווים לפחות' };
    setupSheets_();
    var me = ''; try { me = Session.getEffectiveUser().getEmail(); } catch (x) {}
    var c = { pass: pass, owner: clean_(b.owner, 100) || me };
    if (b.site) c.site = clean_(b.site, 200);
    if (b.name) c.name = clean_(b.name, 60);
    saveCfgRaw_(c);
    installTrigger_(20);
    return { ok: 1, owner: c.owner, v: VERSION };
  });
}
function status_(cfg) {
  var tr = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'nightly'; });
  var pr = PropertiesService.getScriptProperties(), ss = SpreadsheetApp.getActiveSpreadsheet();
  var reqs = readReqs_();
  return {
    ok: 1, v: VERSION, trigger: tr.length > 0, hour: cfg.remindHour, quota: MailApp.getRemainingDailyQuota(),
    sheet: ss.getUrl(), owner: cfg.owner, tz: Session.getScriptTimeZone(), lastRun: pr.getProperty('lastRun') || '',
    lastSum: pr.getProperty('lastSum') || '', total: reqs.length, tzPoll: pr.getProperty('tzPoll') || '', tzLast: pr.getProperty('tzLast') || ''
  };
}
function installTrigger_(hour) {
  hour = Math.max(0, Math.min(23, Number(hour) || 20));
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'nightly') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('nightly').timeBased().everyDays(1).atHour(hour).inTimezone(TZ).create();
}

function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function safe_(fn) {
  try { return fn(); }
  catch (x) { console.error(x && x.stack || x); return { err: 'שגיאה בשרת: ' + (x && x.message || x) }; }
}
function withLock_(fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(15000)) return { err: 'busy' };
  try { return fn(); } finally { l.releaseLock(); }
}

/* ======================= פעולות ======================= */
function avail_() {
  var cfg = readCfg_(), today = today_(), busy = [];
  readReqs_().forEach(function (r) {
    if ((r.st === 'אושר' || r.st === 'ממתין') && r.t.slice(0, 10) >= addDays_(today, -1))
      busy.push({ f: r.f, t: r.t, s: r.st === 'אושר' ? 'a' : 'p' });
  });
  var blocked = readBlocks_().filter(function (b) { return b.d >= today; });
  var pub = {}; PUBLIC_KEYS.forEach(function (k) { pub[k] = cfg[k]; });
  return { ok: 1, busy: busy, blocked: blocked, cfg: pub };
}

function request_(b) {
  if (b.hp) return { ok: 1, id: 'X' };   // מלכודת לרובוטים
  var n = clean_(b.n, 60), p = clean_(b.p, 20), e = clean_(b.e, 100).toLowerCase(), f = String(b.f || ''), t = String(b.t || '');
  if (n.length < 2) return { err: 'נא למלא שם' };
  if (p.replace(/\D/g, '').length < 9) return { err: 'נא למלא טלפון תקין' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return { err: 'נא למלא אימייל תקין' };
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(f) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)) return { err: 'תאריך לא תקין' };
  if (b.now) {   // "עכשיו": מתחילים מהרגע שהבקשה הגיעה (גם אם עברו כמה דקות במילוי הטופס)
    var nt = nowT_(), back = Utilities.formatDate(new Date(Date.now() - 45 * 60000), TZ, "yyyy-MM-dd'T'HH:mm");
    if (f < nt && f >= back) f = nt;
  }
  var res = withLock_(function () {
    var cfg = readCfg_(), reqs = readReqs_(), blocks = readBlocks_();
    var ck = check_(f, t, cfg, reqs, blocks, null);
    if (ck.err) return ck;
    var mine = reqs.filter(function (r) { return r.e === e && r.st === 'ממתין'; });
    var dup = mine.filter(function (r) { return r.f === f && r.t === t; })[0];
    if (dup) return { ok: 1, id: dup.id, dup: 1 };
    if (mine.length >= 3) return { err: 'יש לך כבר 3 בקשות שממתינות לתשובה. נא להמתין לתשובה עליהן.' };
    var r = { id: newId_(), c: nowT_(), n: n, p: p, e: e, f: f, t: t, why: clean_(b.why, 120), note: clean_(b.note, 500), st: 'ממתין', an: '', alt: '', at: '', rem: '' };
    appendReq_(r);
    return { ok: 1, id: r.id, r: r, cfg: cfg };
  });
  if (res.r) {
    newReqMails_(res.r, res.cfg);
    delete res.r; delete res.cfg;
  }
  return res;
}

function newReqMails_(r, cfg) {
  if (r.e) tryMail_(r.e, 'קיבלנו את הבקשה שלך – ' + cfg.name,
    '<p>שלום ' + esc_(r.n) + ',</p><p>קיבלנו את הבקשה שלך להשאלת הרכב:</p>' + box_(span_(r.f, r.t)) + '<p>נעדכן אותך במייל ברגע שהבקשה תאושר.</p>', cfg);
  if (cfg.notifyNew && cfg.owner) {
    var adm = cfg.site ? '<p><a href="' + esc_(siteUrl_(cfg) + 'admin.html') + '" style="' + BTN_ + '">לאישור או דחייה</a></p>' : '';
    tryMail_(cfg.owner, 'בקשה חדשה: ' + r.n + ' – ' + hebStr_(r.f.slice(0, 10)),
      '<p><b>' + esc_(r.n) + '</b> מבקש/ת את הרכב' + (r.why === 'בקשה טלפונית' ? ' (בטלפון)' : '') + ':</p>' + box_(span_(r.f, r.t)) +
      '<p>📞 ' + esc_(r.p) + (r.e ? '<br>✉️ ' + esc_(r.e) : '') + (r.why ? '<br>🎯 ' + esc_(r.why) : '') + (r.note ? '<br>💬 ' + esc_(r.note) : '') + '</p>' + adm, cfg, true);
  }
}

function adminList_(cfg) {
  var c = {}; Object.keys(cfg).forEach(function (k) { if (k !== 'pass') c[k] = cfg[k]; });
  var reqs = readReqs_().reverse().slice(0, 600);
  return { ok: 1, req: reqs, blocked: readBlocks_(), cfg: c };
}

function decide_(b, cfg) {
  var st = b.st;
  if (['אושר', 'נדחה', 'בוטל'].indexOf(st) < 0) return { err: 'סטטוס לא תקין' };
  var res = withLock_(function () {
    var reqs = readReqs_(), r = reqs.filter(function (x) { return x.id === b.id; })[0];
    if (!r) return { err: 'הבקשה לא נמצאה' };
    if (st === 'אושר' && !b.force) {
      var hit = reqs.filter(function (x) { return x.id !== r.id && x.st === 'אושר' && x.f < r.t && x.t > r.f; })[0];
      if (hit) return { err: 'conflict' };
    }
    r.st = st; r.an = clean_(b.note, 500); r.alt = /^\d{4}-\d\d-\d\dT\d\d:\d\d\|\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.alt || '') ? b.alt : ''; r.at = nowT_();
    writeReq_(r);
    return { ok: 1, r: r };
  });
  if (res.r) {
    res.mailed = decisionMail_(res.r, cfg) ? 1 : 0;
    if (res.r.st === 'אושר' && cfg.tzOn && cfg.ymToken && res.r.why === 'בקשה טלפונית') { var job = tzintuk_(res.r.p, cfg); res.tz = job ? 1 : 0; if (job) res.ym = [job]; }
    delete res.r;
  }
  return res;
}

function addManual_(b, cfg) {
  var f = String(b.f || ''), t = String(b.t || '');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(f) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t) || t <= f) return { err: 'תאריך לא תקין' };
  var res = withLock_(function () {
    var reqs = readReqs_();
    if (!b.force && reqs.some(function (x) { return x.st === 'אושר' && x.f < t && x.t > f; })) return { err: 'conflict' };
    var r = { id: newId_(), c: nowT_(), n: clean_(b.n, 60) || 'ללא שם', p: clean_(b.p, 20), e: clean_(b.e, 100).toLowerCase(), f: f, t: t, why: clean_(b.why, 120), note: 'נוסף ידנית', st: 'אושר', an: '', alt: '', at: nowT_(), rem: '' };
    appendReq_(r);
    return { ok: 1, r: r };
  });
  if (res.r) { res.mailed = res.r.e && !b.nomail ? (decisionMail_(res.r, cfg) ? 1 : 0) : 0; delete res.r; }
  return res;
}

function block_(b) {
  if (!/^\d{4}-\d\d-\d\d$/.test(b.d || '')) return { err: 'תאריך לא תקין' };
  dropMem_();
  return withLock_(function () {
    if (readBlocks_().some(function (x) { return x.d === b.d; })) return { ok: 1 };
    var sh = sheet_(SH_BLK), row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, 3).setNumberFormat('@').setValues([[b.d, clean_(b.r, 80), hebStr_(b.d)]]);
    return { ok: 1 };
  });
}
function unblock_(b) {
  dropMem_();
  return withLock_(function () {
    var sh = sheet_(SH_BLK), v = sh.getDataRange().getDisplayValues();
    for (var i = v.length - 1; i >= 1; i--) if (v[i][0] === b.d) sh.deleteRow(i + 1);
    return { ok: 1 };
  });
}

function saveCfg_(c, old) {
  var r = withLock_(function () { saveCfgRaw_(c); return { ok: 1 }; });
  if (r.ok && c.remindHour != null && Number(c.remindHour) !== Number(old.remindHour)) installTrigger_(c.remindHour);
  return r;
}
function saveCfgRaw_(c) {
  dropMem_();
  var sh = sheet_(SH_CFG, true), v = sh.getDataRange().getDisplayValues();
  var keys = CFG_DEF.map(function (x) { return x[0]; });
  Object.keys(c).forEach(function (k) {
    if (keys.indexOf(k) < 0) return;
    if (k === 'pass' && String(c[k]).length < 6) return;
    var val = c[k];
    if (typeof val === 'boolean') val = val ? 'כן' : 'לא';
    val = String(val).slice(0, 2000);
    var row = -1;
    for (var i = 1; i < v.length; i++) if (v[i][0] === k) { row = i + 1; break; }
    if (row < 0) { row = sh.getLastRow() + 1; sh.getRange(row, 1, 1, 3).setNumberFormat('@').setValues([[k, '', labelOf_(k)]]); v.push([k, '', '']); }
    sh.getRange(row, 2).setNumberFormat('@').setValue(val);
  });
}

function testMail_(cfg) {
  if (!cfg.owner) return { err: 'לא הוגדר אימייל בהגדרות' };
  var ok = tryMail_(cfg.owner, 'בדיקה – ' + cfg.name, '<p>המיילים עובדים ✓</p><p>מכסת מיילים שנותרה היום: ' + MailApp.getRemainingDailyQuota() + '</p>', cfg, true);
  return ok ? { ok: 1, to: cfg.owner } : { err: 'שליחת המייל נכשלה' };
}

/* ======================= בדיקת זמינות ======================= */
function check_(f, t, cfg, reqs, blocks, ignoreId) {
  if (t <= f) return { err: 'שעת ההחזרה צריכה להיות אחרי שעת האיסוף' };
  if (f < nowT_()) return { err: 'מועד האיסוף כבר עבר' };
  var d1 = f.slice(0, 10), d2 = t.slice(0, 10), w1 = win_(d1, cfg, blocks), w2 = win_(d2, cfg, blocks), n = 1;
  for (var x = addDays_(d1, 1); x <= d2; x = addDays_(x, 1)) if (x === d2 || !holy_(x, cfg)) n++;
  if (n > Number(cfg.maxDays)) return { err: 'אפשר לבקש עד ' + cfg.maxDays + ' ימים ברצף' };
  if (w1.why) return { err: 'ב' + fullDate_(d1) + ' אי אפשר לקחת את הרכב (' + w1.why + ')', conflict: 1 };
  var fm = hm2m_(f.slice(11)), tm = hm2m_(t.slice(11)), hn = function (w) { return w.holy === 'שבת' ? 'שבת' : 'חג'; };
  if (fm < w1.a || fm > w1.b - 30) return { err: w1.tag === 'motzei' ? 'אפשר לקחת את הרכב רק אחרי צאת ה' + hn(w1) + ', מ-' + m2hm_(w1.a) : 'ביום הזה אפשר לקחת את הרכב בין ' + m2hm_(w1.a) + ' ל-' + m2hm_(w1.b - 30), conflict: 1 };
  if (w2.why) return { err: 'ב' + fullDate_(d2) + ' אי אפשר להחזיר את הרכב (' + w2.why + ')', conflict: 1 };
  if (tm > w2.b) return { err: w2.tag === 'erev' ? 'צריך להחזיר עד ' + m2hm_(w2.b) + ' לפני כניסת ה' + hn(w2) + ', או במוצאי ה' + hn(w2) : 'אפשר להחזיר עד ' + m2hm_(w2.b), conflict: 1 };
  if (d1 !== d2 && tm < w2.a) return { err: w2.tag === 'motzei' ? 'אפשר להחזיר רק אחרי צאת ה' + hn(w2) + ', מ-' + m2hm_(w2.a) : 'אפשר להחזיר החל מ-' + m2hm_(w2.a), conflict: 1 };
  for (var y = addDays_(d1, 1); y < d2; y = addDays_(y, 1)) for (var i = 0; i < blocks.length; i++) if (blocks[i].d === y) return { err: 'ב' + fullDate_(y) + ' הרכב לא זמין (' + (blocks[i].r || 'חסום') + ')', conflict: 1 };
  var hit = reqs.some(function (r) { return r.id !== ignoreId && r.st === 'אושר' && r.f < t && r.t > f; });
  if (hit) return { err: 'הרכב כבר תפוס בחלק מהזמן הזה – בחרו מועד אחר', conflict: 1 };
  return { ok: 1 };
}
function closedWhy_(s, cfg, blocks) { return win_(s, cfg, blocks).why || ''; }

/* ---------- זמני שבת: שקיעה לפי עיר, הדלקת נרות וצאת שבת ---------- */
var CITIES_ = {
  'ירושלים': [31.778, 35.235], 'בני ברק': [32.084, 34.834], 'תל אביב': [32.085, 34.781], 'פתח תקווה': [32.087, 34.887],
  'אלעד': [32.052, 34.951], 'בית שמש': [31.747, 34.988], 'מודיעין עילית': [31.933, 35.040], 'ביתר עילית': [31.697, 35.115],
  'אשדוד': [31.804, 34.655], 'חיפה': [32.794, 34.990], 'צפת': [32.965, 35.496], 'טבריה': [32.795, 35.531],
  'באר שבע': [31.252, 34.791], 'נתניה': [32.321, 34.853], 'רחובות': [31.894, 34.811], 'עמנואל': [32.161, 35.134]
};
function sunset_(s, cfg) {
  var c = CITIES_[cfg.city] || CITIES_['ירושלים'], p = ymd_(s), R = Math.PI / 180;
  var N = Math.round((Date.UTC(p[0], p[1] - 1, p[2]) - Date.UTC(p[0], 0, 0)) / 864e5), lh = c[1] / 15, t = N + (18 - lh) / 24;
  var M = 0.9856 * t - 3.289;
  var L = (M + 1.916 * Math.sin(M * R) + 0.020 * Math.sin(2 * M * R) + 282.634 + 360) % 360;
  var RA = (Math.atan(0.91764 * Math.tan(L * R)) / R + 360) % 360;
  RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
  var sd = 0.39782 * Math.sin(L * R), cd = Math.cos(Math.asin(sd));
  var ch = (Math.cos(90.833 * R) - sd * Math.sin(c[0] * R)) / (cd * Math.cos(c[0] * R));
  var H = Math.acos(ch) / R / 15, UT = ((H + RA - 0.06571 * t - 6.622 - lh) % 24 + 24) % 24;
  return hm2m_(Utilities.formatDate(new Date(Date.UTC(p[0], p[1] - 1, p[2]) + UT * 3600e3), TZ, 'HH:mm'));
}
function candle_(s, cfg) { return sunset_(s, cfg) - (Number(cfg.candleMin) || 0); }
function havdala_(s, cfg) { return sunset_(s, cfg) + (Number(cfg.havdalaMin) || 0); }
function holy_(s, cfg) {
  if (cfg.blockShabbat && dow_(s) === 6) return 'שבת';
  var h = holiday_(s);
  return cfg.blockHolidays && h && h.yt ? h.n : '';
}
/* חלון השעות לאיסוף/החזרה ביום: בשבת וחג רק אחרי צאת, בערב שבת וחג עד לפני הדלקת נרות */
function win_(s, cfg, blocks) {
  for (var i = 0; i < blocks.length; i++) if (blocks[i].d === s) return { why: blocks[i].r || 'לא זמין', blk: 1 };
  var A = hm2m_(cfg.dayStart), B = hm2m_(cfg.dayEnd), tag = '', h = holy_(s, cfg), hn = holy_(addDays_(s, 1), cfg);
  if (h) { if (hn) return { why: h }; A = Math.max(A, Math.ceil(havdala_(s, cfg) / 5) * 5); tag = 'motzei'; }
  else if (hn) { B = Math.min(B, Math.floor((candle_(s, cfg) - (Number(cfg.erevMargin) || 0)) / 5) * 5); tag = 'erev'; }
  if (B - A < 30) return { why: h || hn || 'לא זמין' };
  return { a: A, b: B, tag: tag, holy: h || hn };
}
function returnDays_(d, cfg, blocks, max) {
  var out = [];
  for (var k = 1; k < Number(cfg.maxDays) + 3 && out.length < max; k++) {
    var x = addDays_(d, k), w = win_(x, cfg, blocks);
    if (w.blk) break;
    if (w.why) continue;
    out.push({ d: x, w: w });
  }
  return out;
}

/* ---------- צינתוק ----------
   הקוד כאן רק רושם תור. הגשר ב-Cloudflare בודק כל דקה (Cron) אם יש מה לשלוח, ושולח לימות.
   כך אין כאן שום פנייה החוצה. */
function tzintuk_(phone, cfg) {
  var ph = normPhone_(phone);
  if (!cfg.ymToken || !/^0\d{8,9}$/.test(ph)) return null;
  var o = { token: cfg.ymToken, phones: cfg.tzMode === 'paid' ? ph : 'tzl:' + ph, TzintukTimeOut: '9' };
  if (cfg.ymCaller) o.callerId = normPhone_(cfg.ymCaller);
  if (cfg.tzAnswer) o.sayInfoOnAnswer = 'true';
  return { n: 'צינתוק ' + ph, e: 'RunTzintuk', q: qs_(o) };
}
/* הגשר שואל: מה לשלוח? (מוגן במפתח הגשר) */
function tzQueue_(p) {
  var cfg = readCfgRaw_();
  if (!cfg.ivrKey || String(p.ik || '') !== cfg.ivrKey) return { err: 'key' };
  var pr = PropertiesService.getScriptProperties(), l = LockService.getScriptLock(); l.tryLock(5000);
  try {
    pr.setProperty('tzPoll', nowT_());
    if (p.last) { pr.setProperty('tzLast', nowT_().slice(11) + ' ' + String(p.last).slice(0, 200)); return { ok: 1, list: [] }; }
    var q = JSON.parse(pr.getProperty('tzq') || '[]');
    pr.setProperty('tzq', '[]');
    var list = q.map(function (ph) { return cfg.tzMode === 'paid' ? ph : 'tzl:' + ph; });
    if (p.a === 'jobs') {
      var jobs = cfg.ymToken ? list.map(function (to, i) {
        var o = { token: cfg.ymToken, phones: to, TzintukTimeOut: '9' };
        if (cfg.ymCaller) o.callerId = normPhone_(cfg.ymCaller);
        if (cfg.tzAnswer) o.sayInfoOnAnswer = 'true';
        return { n: 'צינתוק ' + q[i], e: 'RunTzintuk', q: qs_(o) };
      }) : [];
      return { ok: 1, jobs: jobs };
    }
    return { ok: 1, list: cfg.ymToken ? list : [], tok: q.length ? cfg.ymToken : '', c: normPhone_(cfg.ymCaller) };
  } finally { try { l.releaseLock(); } catch (x) {} }
}
/* הרשמה חינמית: הגשר יוצר שלוחת tzintuk אישית (רשימה בשם מספר הטלפון), והמתקשר מועבר אליה */
function qs_(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
function tzRegistered_(ph) { var l = JSON.parse(PropertiesService.getScriptProperties().getProperty('tzreg') || '[]'); return l.indexOf(ph) >= 0; }
function tzRegister_(X, msgs) {
  var cfg = X.cfg, ph = X.phone, folder = String(cfg.tzFolder || '99').replace(/^\/+|\/+$/g, '');
  var pr = PropertiesService.getScriptProperties(), l = JSON.parse(pr.getProperty('tzreg') || '[]');
  if (l.indexOf(ph) < 0) { l.push(ph); pr.setProperty('tzreg', JSON.stringify(l.slice(-2000))); }
  X.cache.remove(X.key);
  X.marks.push({ e: 'UpdateExtension', q: qs_({ token: cfg.ymToken, path: 'ivr2:' + folder + '/' + ph, type: 'tzintuk', list_tzintuk: ph, tzintuk_end: cfg.tzEnd || '/' }) });
  return 'id_list_message=' + msgs.map(function (t) { return 't-' + say_(t); }).join('.') + '&go_to_folder=/' + folder + '/' + ph;
}
function tzFreeOn_(cfg, ph) { return cfg.tzOn && cfg.ymToken && cfg.tzMode !== 'paid' && /^0\d{8,9}$/.test(ph || ''); }
function tzTest_(cfg) {
  if (!cfg.ymToken) return { err: 'לא הוגדרו מספר המערכת והסיסמה בימות' };
  var to = String(cfg.ivrAdmins || '').split(/[,\s;]+/).map(normPhone_).filter(String)[0] || normPhone_(cfg.phone);
  if (!to) return { err: 'אין מספר לבדיקה – מלאו מספר בשדה "מספרים שנכנסים לשלוחת הניהול"' };
  return { ok: 1, to: to, free: cfg.tzMode !== 'paid', reg: tzRegistered_(to), ym: [tzintuk_(to, cfg)] };
}

/* ======================= מיילים ======================= */
var BTN_ = 'display:inline-block;background:#1e4e8c;color:#fff;padding:10px 18px;border-radius:10px;text-decoration:none;font-weight:bold';

function decisionMail_(r, cfg) {
  if (!r.e) return false;
  var body, subj;
  if (r.st === 'אושר') {
    subj = '✓ הבקשה אושרה – ' + cfg.name + ' ' + hebStr_(r.f.slice(0, 10));
    body = '<p>שלום ' + esc_(r.n) + ',</p><p><b>הבקשה שלך אושרה!</b> הרכב שמור עבורך:</p>' + box_(span_(r.f, r.t)) +
      (r.an ? '<p>💬 ' + nl_(r.an) + '</p>' : '') +
      (cfg.place ? '<p>📍 מקום האיסוף: ' + esc_(cfg.place) + '</p>' : '') +
      (cfg.phone ? '<p>📞 לשאלות: ' + esc_(cfg.phone) + '</p>' : '') +
      (cfg.rules ? '<div style="background:#faf8f3;border-right:4px solid #f2b632;padding:10px;border-radius:8px;margin:10px 0"><b>כללי ההשאלה</b><br>' + nl_(cfg.rules) + '</div>' : '') +
      '<p><a href="' + gcal_(r, cfg) + '" style="' + BTN_ + '">הוספה ליומן Google</a></p>' +
      (cfg.remind ? '<p style="color:#666;font-size:13px">נשלח לך תזכורת ערב לפני.</p>' : '') +
      '<p style="color:#666;font-size:13px">אם התוכניות השתנו – נא לעדכן אותנו כדי שהרכב יתפנה לאחרים.</p>';
  } else {
    var cancel = r.st === 'בוטל';
    subj = (cancel ? 'ההשאלה בוטלה – ' : 'לגבי הבקשה שלך – ') + cfg.name;
    body = '<p>שלום ' + esc_(r.n) + ',</p><p>' + (cancel ? 'לצערנו ההשאלה הבאה <b>בוטלה</b>:' : 'לצערנו <b>לא נוכל להשאיל את הרכב</b> במועד שביקשת:') + '</p>' + box_(span_(r.f, r.t)) +
      (r.an ? '<p>💬 ' + nl_(r.an) + '</p>' : '');
    if (r.alt) {
      var a = r.alt.split('|');
      body += '<p><b>אפשר להציע במקום:</b></p>' + box_(span_(a[0], a[1]));
      if (cfg.site) body += '<p><a href="' + esc_(siteUrl_(cfg) + '?d=' + a[0].slice(0, 10) + '&t=' + a[1].slice(0, 10) + '&ft=' + a[0].slice(11) + '&tt=' + a[1].slice(11)) + '" style="' + BTN_ + '">לבקש את המועד הזה</a></p>';
    } else if (cfg.site) {
      body += '<p><a href="' + esc_(siteUrl_(cfg)) + '" style="' + BTN_ + '">לבדיקת ימים פנויים בלוח</a></p>';
    }
  }
  return tryMail_(r.e, subj, body, cfg);
}

function tryMail_(to, subj, inner, cfg, toOwner) {
  try {
    var o = { to: to, subject: subj, name: cfg.name || 'מאיר קאר', htmlBody: wrap_(inner, cfg) };
    if (!toOwner && cfg.owner) o.replyTo = cfg.owner;
    MailApp.sendEmail(o);
    return true;
  } catch (x) { console.error('mail failed: ' + x); return false; }
}
function wrap_(inner, cfg) {
  return '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#1f2933;max-width:560px">' +
    '<div style="background:#1e4e8c;color:#fff;padding:14px 18px;border-radius:12px 12px 0 0;font-size:20px;font-weight:bold">🚗 ' + esc_(cfg.name || 'מאיר קאר') + '</div>' +
    '<div style="border:1px solid #e3ded3;border-top:0;padding:16px 18px;border-radius:0 0 12px 12px">' + inner + '</div></div>';
}
function box_(t) { return '<div style="background:#eef4fc;border-radius:10px;padding:10px 14px;margin:8px 0;font-weight:bold;color:#16396a">' + esc_(t) + '</div>'; }
function gcal_(r, cfg) {
  var z = function (s) { return s.replace(/[-:]/g, '') + '00'; };
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('🚗 ' + cfg.name) +
    '&dates=' + z(r.f) + '/' + z(r.t) + '&ctz=' + TZ + (cfg.place ? '&location=' + encodeURIComponent(cfg.place) : '');
}
function siteUrl_(cfg) { var s = String(cfg.site || '').trim(); return s && !/\/$/.test(s) ? s + '/' : s; }

/* ======================= משימה יומית (תזכורות) ======================= */
function nightly(manual) {
  var today = today_(), props = PropertiesService.getScriptProperties();
  if (!runDay_(today)) {                    // לא שולחים בערב שבת/חג ובשבת/חג
    if (manual === true) return { skip: 'היום ערב שבת או חג – לא שולחים תזכורות' };
    return;
  }
  ensure_();
  var cfg = readCfg_(), now = nowT_(), sent = 0;
  var next = addDays_(today, 1);
  while (!runDay_(next)) next = addDays_(next, 1);   // הימים עד הריצה הבאה
  var from = addDays_(today, 1), to = next;
  var reqs = readReqs_(), pick = [], ret = [], expired = 0;

  reqs.forEach(function (r) {
    if (r.st === 'ממתין' && r.f < now) { r.st = 'פג תוקף'; r.at = now; writeReq_(r); expired++; return; }
    if (r.st !== 'אושר') return;
    var fd = r.f.slice(0, 10), td = r.t.slice(0, 10);
    if (fd >= from && fd <= to) pick.push(r);
    if (td >= from && td <= to && td !== fd) ret.push(r);
  });

  if (cfg.remind) {
    pick.forEach(function (r) {
      if (!r.e || r.rem.indexOf('P') >= 0) return;
      var ok = tryMail_(r.e, 'תזכורת: הרכב שמור עבורך ' + whenWord_(r.f.slice(0, 10), today) + ' – ' + cfg.name,
        '<p>שלום ' + esc_(r.n) + ',</p><p>תזכורת – הרכב שמור עבורך:</p>' + box_(span_(r.f, r.t)) +
        (cfg.place ? '<p>📍 ' + esc_(cfg.place) + '</p>' : '') + '<p>אם התוכניות השתנו, נא לעדכן' + (cfg.phone ? ' בטלפון ' + esc_(cfg.phone) : '') + '. נסיעה טובה!</p>', cfg);
      if (ok) { r.rem += 'P'; writeReq_(r); sent++; }
    });
    ret.forEach(function (r) {
      if (!r.e || r.rem.indexOf('R') >= 0) return;
      var ok = tryMail_(r.e, 'תזכורת: החזרת הרכב ' + whenWord_(r.t.slice(0, 10), today) + ' – ' + cfg.name,
        '<p>שלום ' + esc_(r.n) + ',</p><p>תזכורת – מחזירים את הרכב ב:</p>' + box_(fullDate_(r.t.slice(0, 10)) + ' בשעה ' + r.t.slice(11)) +
        '<p>תודה, ושיהיה בהצלחה!</p>', cfg);
      if (ok) { r.rem += 'R'; writeReq_(r); sent++; }
    });
  }

  if (cfg.digest && cfg.owner) {
    var pend = reqs.filter(function (r) { return r.st === 'ממתין'; }).length;
    if (pick.length || ret.length || pend) {
      var h = '<p>ערב טוב! סיכום ' + (to === from ? 'למחר' : 'לימים הקרובים') + ':</p>';
      h += pick.length ? '<p><b>🚗 לוקחים את הרכב:</b></p>' + pick.map(function (r) { return '<div>• ' + esc_(r.n) + ' – ' + esc_(span_(r.f, r.t)) + ' · ' + esc_(r.p) + '</div>'; }).join('') : '<p>אף אחד לא לוקח את הרכב.</p>';
      if (ret.length) h += '<p><b>↩️ מחזירים:</b></p>' + ret.map(function (r) { return '<div>• ' + esc_(r.n) + ' – ' + esc_(fullDate_(r.t.slice(0, 10))) + ' ' + r.t.slice(11) + '</div>'; }).join('');
      if (pend) h += '<p style="margin-top:12px"><b>⏳ ' + pend + ' בקשות ממתינות לתשובה</b>' + (cfg.site ? ' – <a href="' + esc_(siteUrl_(cfg) + 'admin.html') + '">לניהול</a>' : '') + '</p>';
      if (expired) h += '<p style="color:#666;font-size:13px">' + expired + ' בקשות שלא נענו בזמן סומנו "פג תוקף".</p>';
      if (tryMail_(cfg.owner, 'סיכום ערב – ' + cfg.name + (pend ? ' (' + pend + ' ממתינות)' : ''), h, cfg, true)) sent++;
    }
  }
  var sum = { pick: pick.length, ret: ret.length, expired: expired, sent: sent };
  try { props.setProperty('lastRun', nowT_()); props.setProperty('lastSum', JSON.stringify(sum)); } catch (x) {}
  return sum;
}
function runDay_(s) {
  var w = dow_(s);
  if (w === 5 || w === 6) return false;
  var h = holiday_(s), h2 = holiday_(addDays_(s, 1));
  return !(h && h.yt) && !(h2 && h2.yt);
}
function whenWord_(d, today) { return d === addDays_(today, 1) ? 'מחר' : 'ב' + fullDate_(d); }

/* ======================= הגדרה ראשונית ======================= */
function setupSheets_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try { ss.setSpreadsheetTimeZone(TZ); } catch (x) {}
  var sh = sheet_(SH_REQ, true);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, Math.min(sh.getMaxRows(), 2000), HEAD.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold').setBackground('#1e4e8c').setFontColor('#ffffff');
    sh.setFrozenRows(1); sh.setRightToLeft(true);
  }
  var bl = sheet_(SH_BLK, true);
  if (bl.getLastRow() === 0) {
    bl.getRange(1, 1, Math.min(bl.getMaxRows(), 1000), 3).setNumberFormat('@');
    bl.getRange(1, 1, 1, 3).setValues([['תאריך', 'סיבה', 'תאריך עברי']]).setFontWeight('bold');
    bl.setFrozenRows(1); bl.setRightToLeft(true);
  }
  var cf = sheet_(SH_CFG, true);
  if (cf.getLastRow() === 0) {
    cf.getRange(1, 1, 60, 3).setNumberFormat('@');
    var rows = [['מפתח', 'ערך', 'הסבר']].concat(CFG_DEF.filter(function (d) { return d[0] !== 'pass'; }).map(function (d) {
      var v = d[1]; if (typeof v === 'boolean') v = v ? 'כן' : 'לא'; return [d[0], String(v), d[2]];
    }));
    cf.getRange(1, 1, rows.length, 3).setValues(rows);
    cf.getRange(1, 1, 1, 3).setFontWeight('bold'); cf.setRightToLeft(true); cf.setColumnWidth(2, 320);
  }
  ['Sheet1', 'גיליון1'].forEach(function (n) {
    var s1 = ss.getSheetByName(n);
    if (s1 && s1.getLastRow() === 0 && ss.getSheets().length > 1) try { ss.deleteSheet(s1); } catch (x) {}
  });
}
var ENSURED_ = false;
function ensure_() {
  if (ENSURED_) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SH_REQ) || !ss.getSheetByName(SH_BLK) || !ss.getSheetByName(SH_CFG)) withLock_(function () { setupSheets_(); return {}; });
  ENSURED_ = true;
}

/* אפשר גם להריץ מהעורך – לא חובה, החיבור נעשה מדף הניהול */
function setup() {
  setupSheets_();
  var cfg = readCfg_(), c = {};
  if (!cfg.pass) c.pass = randPass_();
  if (!cfg.owner) { try { c.owner = Session.getEffectiveUser().getEmail(); } catch (x) {} }
  saveCfgRaw_(c);
  installTrigger_(cfg.remindHour);
  var msg = 'ההגדרה הושלמה ✓ סיסמת הניהול: ' + readCfg_().pass;
  console.log(msg);
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, '🚗 מאיר קאר', 60); } catch (x) {}
  return msg;
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🚗 מאיר קאר')
    .addItem('הגדרה ראשונית', 'setup')
    .addItem('הצגת סיסמת הניהול', 'showPass')
    .addItem('שליחת התזכורות עכשיו (בדיקה)', 'nightly')
    .addToUi();
}
function showPass() { SpreadsheetApp.getUi().alert('סיסמת הניהול: ' + readCfg_().pass); }

/* ======================= גישה לגיליון ======================= */
function sheet_(name, create) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(name);
  if (!sh && create) sh = ss.insertSheet(name);
  if (!sh) throw new Error('לא נמצא הגיליון "' + name + '" – הריצו את setup');
  return sh;
}
function readCfgRaw_() {
  var c = {};
  CFG_DEF.forEach(function (d) { c[d[0]] = d[1]; });
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_CFG);
  if (sh) sh.getDataRange().getDisplayValues().slice(1).forEach(function (r) {
    var k = String(r[0]).trim(); if (!k || !(k in c)) return;
    var def = c[k], v = String(r[1]);
    if (typeof def === 'boolean') c[k] = /^(כן|true|1|v|✓|yes)$/i.test(v.trim());
    else if (typeof def === 'number') c[k] = Number(v) || def;
    else c[k] = v.trim();
  });
  ['dayStart', 'dayEnd'].forEach(function (k) {
    var m = /^(\d{1,2}):(\d\d)/.exec(c[k]); c[k] = m ? ('0' + m[1]).slice(-2) + ':' + m[2] : (k === 'dayStart' ? '07:00' : '23:00');
  });
  return c;
}
function readReqsRaw_() {
  var sh = sheet_(SH_REQ), v = sh.getDataRange().getDisplayValues(), out = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    var r = { _row: i + 1 };
    COLS.forEach(function (k, j) { r[k] = String(v[i][j] == null ? '' : v[i][j]); });
    out.push(r);
  }
  return out.map(function (r) { var o = {}; Object.keys(r).forEach(function (k) { o[k] = r[k]; }); return o; });
}
function rowOf_(r) { return COLS.map(function (k) { return String(r[k] == null ? '' : r[k]); }); }
/* ---------- זיכרון מהיר: פחות קריאות לגיליון (חשוב במיוחד לטלפון) ----------
   בתוך אותה הרצה – כל גיליון נקרא פעם אחת.
   בין הרצות של הטלפון – עותק בזיכרון של גוגל ל-2 דקות, ונמחק בכל שינוי. */
var MEM_ = {}, FAST_ = false;
function dropMem_() {
  MEM_ = {};
  try { var c = CacheService.getScriptCache(), n = Number(c.get('db_n') || 0), k = ['db_n']; for (var i = 0; i < n; i++) k.push('db_' + i); c.removeAll(k); } catch (x) {}
}
function loadFast_() {
  if (MEM_.loaded || !FAST_) return;
  try {
    var c = CacheService.getScriptCache(), n = Number(c.get('db_n') || 0);
    if (n) {
      var keys = []; for (var i = 0; i < n; i++) keys.push('db_' + i);
      var got = c.getAll(keys), s = '';
      for (var j = 0; j < n; j++) { if (got['db_' + j] == null) { s = ''; break; } s += got['db_' + j]; }
      if (s) { var o = JSON.parse(s); MEM_ = { cfg: o.cfg, reqs: o.reqs, blk: o.blk, loaded: 1 }; return; }
    }
    MEM_ = { cfg: readCfgRaw_(), reqs: readReqsRaw_(), blk: readBlocksRaw_(), loaded: 1 };
    var js = JSON.stringify({ cfg: MEM_.cfg, reqs: MEM_.reqs, blk: MEM_.blk }), put = {}, m = 0;
    for (var p = 0; p < js.length; p += 90000) put['db_' + (m++)] = js.slice(p, p + 90000);
    put.db_n = String(m);
    if (m <= 20) c.putAll(put, 120);
  } catch (x) { console.error(x); }
}
function copyR_(r) { var o = {}; for (var k in r) o[k] = r[k]; return o; }
function readCfg_() { loadFast_(); if (!MEM_.cfg) MEM_.cfg = readCfgRaw_(); var o = {}; for (var k in MEM_.cfg) o[k] = MEM_.cfg[k]; return o; }
function readReqs_() { loadFast_(); if (!MEM_.reqs) MEM_.reqs = readReqsRaw_(); return MEM_.reqs.map(copyR_); }
function readBlocks_() { loadFast_(); if (!MEM_.blk) MEM_.blk = readBlocksRaw_(); return MEM_.blk.slice(); }

function appendReq_(r) {
  dropMem_();
  var sh = sheet_(SH_REQ), row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, COLS.length).setNumberFormat('@').setValues([rowOf_(r)]);
  r._row = row;
}
function writeReq_(r) {
  dropMem_();
  var sh = sheet_(SH_REQ), row = r._row;
  if (row && sh.getRange(row, 1).getDisplayValue() !== r.id) row = 0;   // מישהו הזיז שורות בגיליון
  if (!row) {
    var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getDisplayValues();
    for (var i = 0; i < ids.length; i++) if (ids[i][0] === r.id) { row = i + 1; break; }
  }
  if (!row) throw new Error('הבקשה לא נמצאה');
  sh.getRange(row, 1, 1, COLS.length).setNumberFormat('@').setValues([rowOf_(r)]);
}
function readBlocksRaw_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SH_BLK);
  if (!sh) return [];
  return sh.getDataRange().getDisplayValues().slice(1).filter(function (r) { return /^\d{4}-\d\d-\d\d$/.test(r[0]); })
    .map(function (r) { return { d: r[0], r: r[1] }; });
}
function labelOf_(k) { for (var i = 0; i < CFG_DEF.length; i++) if (CFG_DEF[i][0] === k) return CFG_DEF[i][2]; return ''; }

/* ======================= עזרים ======================= */
function clean_(s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n || 200); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function nl_(s) { return esc_(s).replace(/\n/g, '<br>'); }
function newId_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase(); }
function randPass_() { var a = 'abcdefghjkmnpqrstuvwxyz23456789', s = ''; for (var i = 0; i < 8; i++) s += a.charAt(Math.floor(Math.random() * a.length)); return s; }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function nowT_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm"); }
function ymd_(s) { var p = s.split('-'); return [Number(p[0]), Number(p[1]), Number(p[2])]; }
function utc_(s) { var p = ymd_(s); return Date.UTC(p[0], p[1] - 1, p[2]); }
function addDays_(s, n) { return new Date(utc_(s) + n * 864e5).toISOString().slice(0, 10); }
function diffDays_(a, b) { return Math.round((utc_(b) - utc_(a)) / 864e5); }
function dow_(s) { return new Date(utc_(s)).getUTCDay(); }
var DAYS_ = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
function greg_(s) { var p = ymd_(s); return p[2] + '.' + p[1] + '.' + p[0]; }
function fullDate_(s) { return 'יום ' + DAYS_[dow_(s)] + ', ' + hebStr_(s) + ' (' + greg_(s) + ')'; }
function span_(f, t) {
  var d1 = f.slice(0, 10), d2 = t.slice(0, 10);
  return d1 === d2 ? fullDate_(d1) + ', ' + f.slice(11) + '–' + t.slice(11)
    : 'מ' + fullDate_(d1) + ' בשעה ' + f.slice(11) + ' עד ' + fullDate_(d2) + ' בשעה ' + t.slice(11);
}

/* ======================= לוח עברי (חישוב מלא, ללא תלות חיצונית) ======================= */
var H_EPOCH_ = -1373427;
function hElapsed_(y) {
  var m = Math.floor((235 * y - 234) / 19), parts = 12084 + 13753 * m, d = 29 * m + Math.floor(parts / 25920);
  return ((3 * (d + 1)) % 7 < 3) ? d + 1 : d;
}
function hDelay_(y) {
  var a = hElapsed_(y - 1), b = hElapsed_(y), c = hElapsed_(y + 1);
  return c - b === 356 ? 2 : (b - a === 382 ? 1 : 0);
}
function hNewYear_(y) { return H_EPOCH_ + hElapsed_(y) + hDelay_(y); }
function hLeap_(y) { return ((7 * y + 1) % 19) < 7; }
function hebDate_(s) {
  var rd = Math.floor(utc_(s) / 864e5) + 719163;
  var y = Math.floor((rd - H_EPOCH_) / 365.25) + 1;
  while (hNewYear_(y + 1) <= rd) y++;
  while (hNewYear_(y) > rd) y--;
  var len = hNewYear_(y + 1) - hNewYear_(y), leap = hLeap_(y);
  var ms = [['Tishri', 30], ['Heshvan', len % 10 === 5 ? 30 : 29], ['Kislev', len % 10 === 3 ? 29 : 30], ['Tevet', 29], ['Shevat', 30]];
  if (leap) ms.push(['Adar I', 30], ['Adar II', 29]); else ms.push(['Adar', 29]);
  ms.push(['Nisan', 30], ['Iyar', 29], ['Sivan', 30], ['Tamuz', 29], ['Av', 30], ['Elul', 29]);
  var d = rd - hNewYear_(y);
  for (var i = 0; i < ms.length; i++) { if (d < ms[i][1]) return { d: d + 1, m: ms[i][0], y: y }; d -= ms[i][1]; }
  return { d: d + 1, m: 'Elul', y: y };
}
var HMN_ = { Tishri: 'תשרי', Heshvan: 'חשוון', Kislev: 'כסלו', Tevet: 'טבת', Shevat: 'שבט', 'Adar I': 'אדר א׳', Adar: 'אדר', 'Adar II': 'אדר ב׳', Nisan: 'ניסן', Iyar: 'אייר', Sivan: 'סיוון', Tamuz: 'תמוז', Av: 'אב', Elul: 'אלול' };
function gem_(n) {
  var O = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], T = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], H = ['', 'ק', 'ר', 'ש', 'ת'];
  var s = ''; n = n % 1000;
  while (n >= 400) { s += 'ת'; n -= 400; }
  if (n >= 100) { s += H[Math.floor(n / 100)]; n = n % 100; }
  if (n === 15) s += 'טו'; else if (n === 16) s += 'טז'; else s += T[Math.floor(n / 10)] + O[n % 10];
  return s.length === 1 ? s + '׳' : s.slice(0, -1) + '״' + s.slice(-1);
}
function hebStr_(s) { var h = hebDate_(s); return gem_(h.d) + ' ' + HMN_[h.m] + ' ' + gem_(h.y); }
function holiday_(s) {
  var h = hebDate_(s), m = h.m, d = h.d;
  if (m === 'Tishri') {
    if (d === 1 || d === 2) return { n: 'ראש השנה', yt: 1 };
    if (d === 10) return { n: 'יום כיפור', yt: 1 };
    if (d === 15) return { n: 'סוכות', yt: 1 };
    if (d === 22) return { n: 'שמיני עצרת', yt: 1 };
  }
  if (m === 'Nisan') { if (d === 15) return { n: 'פסח', yt: 1 }; if (d === 21) return { n: 'שביעי של פסח', yt: 1 }; }
  if (m === 'Sivan' && d === 6) return { n: 'שבועות', yt: 1 };
  return null;
}

/****************************************************************
 *  טלפון – ימות המשיח
 *  ימות פונה לגשר (Cloudflare Worker), והגשר מעביר לכאן עם a=ivr
 *  m=book  – שלוחת הזמנה לכולם
 *  m=admin – שלוחת ניהול (לפי מספר טלפון מורשה או קוד)
 *  כל שיחה נשמרת בזיכרון זמני לפי ApiCallId, וכל שאלה מקבלת שם משלה (q1, q2…)
 ****************************************************************/
function ivrKey_(cfg) {
  var k = cfg.ivrKey;
  if (!k) { k = Utilities.getUuid().replace(/-/g, '') + randPass_(); withLock_(function () { saveCfgRaw_({ ivrKey: k }); return {}; }); }
  return { ok: 1, key: k };
}

function ivr_(p) {
  FAST_ = true;
  var cfg = readCfg_();
  if (!cfg.ivrKey || String(p.ik || '') !== cfg.ivrKey) return 'id_list_message=t-' + say_('השלוחה לא מחוברת כראוי') + '&go_to_folder=hangup';
  var cache = CacheService.getScriptCache(), key = 'ivr_' + (p.ApiCallId || p.ApiPhone || 'x');
  if (p.hangup === 'yes') { cache.remove(key); return 'noop'; }
  var raw = cache.get(key), S = raw ? JSON.parse(raw) : null;
  var X = { cache: cache, key: key, cfg: cfg, phone: normPhone_(p.ApiPhone), p: p, marks: [] }, out;
  if (!S) { S = { mode: p.m === 'admin' ? 'admin' : 'book', n: 0, step: '', d: {} }; X.S = S; out = ivrStart_(X); }
  else {
    X.S = S;
    var ans = S.q ? String(p[S.q] == null ? '' : p[S.q]).trim() : '';
    if (ans === 'None') ans = '';
    out = ivrStep_(X, ans);
  }
  /* פעולות מול ימות (צינתוק, יצירת שלוחת הרשמה) – הגשר מבצע אותן לפני שהוא מחזיר את התשובה */
  return X.marks.map(function (m) { return '@@ym|' + m.e + '|' + m.q + '\n'; }).join('') + out;
}

/* ---------- שאלה / סיום ---------- */
function ask_(X, step, msgs, max, min, allowed, allowEmpty) {
  var S = X.S; S.step = step; S.n++; S.q = 'q' + S.n;
  X.cache.put(X.key, JSON.stringify(S), 1800);
  var m = msgs.filter(function (x) { return x; }).map(function (t) { return 't-' + say_(t); }).join('.');
  var ops = [S.q, 'no', max, min, 10, 'No', 'no', 'no', ''];
  if (allowed || allowEmpty) ops.push(allowed ? allowed.join('.') : '');
  if (allowEmpty) ops.push('', 'Ok', 'None');
  return 'read=' + m + '=' + ops.join(',');
}
function bye_(X, msgs) {
  X.cache.remove(X.key);
  return 'id_list_message=' + msgs.filter(function (x) { return x; }).map(function (t) { return 't-' + say_(t); }).join('.') + '&go_to_folder=hangup';
}
function say_(t) { return String(t == null ? '' : t).replace(/[.\-"'&|=,:;!?()\[\]{}<>\/\\]/g, ' ').replace(/[׳״]/g, '').replace(/\s+/g, ' ').trim(); }

/* ---------- דיבור של תאריכים ושעות ---------- */
var GMON_ = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
function hmSay_(hm) { var h = Number(hm.slice(0, 2)), m = Number(hm.slice(3, 5)); return m === 0 ? String(h) : m === 30 ? h + ' וחצי' : h + ' ו ' + m + ' דקות'; }
function daySay_(d) {
  var t = today_();
  if (d === t) return 'היום';
  if (d === addDays_(t, 1)) return 'מחר';
  var p = ymd_(d);
  return 'יום ' + DAYS_[dow_(d)] + ' ה ' + p[2] + ' ' + GMON_[p[1] - 1];
}
function spanSay_(f, t) {
  var d1 = f.slice(0, 10), d2 = t.slice(0, 10);
  return d1 === d2 ? daySay_(d1) + ' משעה ' + hmSay_(f.slice(11)) + ' עד ' + hmSay_(t.slice(11))
    : 'מ' + daySay_(d1) + ' בשעה ' + hmSay_(f.slice(11)) + ' עד ' + daySay_(d2) + ' בשעה ' + hmSay_(t.slice(11));
}
function m2hm_(m) { return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2); }
function hm2m_(hm) { return Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5)); }
function nowMin_() { return hm2m_(nowT_().slice(11)); }
function normPhone_(p) { var d = String(p || '').replace(/\D/g, ''); if (d.indexOf('972') === 0) d = '0' + d.slice(3); return d; }

/* חלונות פנויים ביום (בדקות), לפי השאלות מאושרות */
function freeWins_(d, cfg, reqs) {
  var W = win_(d, cfg, readBlocks_());
  if (W.why) return [];
  var A = W.a, B = W.b;
  if (d === today_()) A = Math.max(A, Math.ceil(nowMin_() / 5) * 5);
  var busy = reqs.filter(function (r) { return r.st === 'אושר' && r.f.slice(0, 10) <= d && r.t.slice(0, 10) >= d; })
    .map(function (r) { return [r.f.slice(0, 10) < d ? 0 : hm2m_(r.f.slice(11)), r.t.slice(0, 10) > d ? 1440 : hm2m_(r.t.slice(11))]; })
    .sort(function (a, b) { return a[0] - b[0]; });
  var out = [], c = A;
  busy.forEach(function (x) { if (x[0] > c) out.push([c, Math.min(x[0], B)]); c = Math.max(c, x[1]); });
  if (c < B) out.push([c, B]);
  return out.filter(function (w) { return w[1] - w[0] >= 30; });
}
function dayIn_(d) { var w = daySay_(d); return w === 'היום' || w === 'מחר' ? w : 'ב' + w; }
function freeSay_(d, cfg, reqs) {
  var W0 = win_(d, cfg, readBlocks_()), w = freeWins_(d, cfg, reqs), A = W0.why ? 0 : W0.a, B = W0.why ? 0 : W0.b;
  if (W0.tag === 'motzei' && w.length) return 'במוצאי ' + (W0.holy === 'שבת' ? 'שבת' : 'החג') + ' הרכב פנוי ' + w.map(function (x) { return 'מ ' + hmSay_(m2hm_(x[0])) + ' עד ' + hmSay_(m2hm_(x[1])); }).join(' ו');
  if (!w.length) return dayIn_(d) + ' הרכב תפוס';
  if (w.length === 1 && w[0][1] === B && (w[0][0] === A || d === today_())) return dayIn_(d) + ' הרכב פנוי' + (w[0][0] === A ? ' כל היום' : ' מעכשיו עד ' + hmSay_(cfg.dayEnd));
  return dayIn_(d) + ' הרכב פנוי ' + w.map(function (x) { return 'בין ' + hmSay_(m2hm_(x[0])) + ' ל ' + hmSay_(m2hm_(x[1])); }).join(' ו');
}
function nowSay_(cfg, reqs) {
  var now = nowT_(), t = today_();
  var cur = reqs.filter(function (r) { return r.st === 'אושר' && r.f <= now && r.t > now; })[0];
  if (cur) return 'כרגע הרכב תפוס ויחזור ' + (cur.t.slice(0, 10) === t ? 'בשעה ' + hmSay_(cur.t.slice(11)) : daySay_(cur.t.slice(0, 10)) + ' בשעה ' + hmSay_(cur.t.slice(11)));
  var W = win_(t, cfg, readBlocks_());
  if (W.why) return 'היום הרכב לא זמין';
  var nm = nowMin_();
  if (nm < W.a) return (W.tag === 'motzei' ? 'אחרי צאת ה' + (W.holy === 'שבת' ? 'שבת' : 'חג') + ' ' : 'היום ') + 'אפשר לקחת את הרכב החל מ ' + hmSay_(m2hm_(W.a));
  if (nm >= W.b - 30) return 'להיום כבר אי אפשר לקחת את הרכב';
  var nx = reqs.filter(function (r) { return r.st === 'אושר' && r.f > now && r.f.slice(0, 10) === t; }).sort(function (a, b) { return a.f < b.f ? -1 : 1; })[0];
  return 'כרגע הרכב פנוי' + (nx ? ' עד ' + hmSay_(nx.f.slice(11)) : '');
}
function personOf_(phone, reqs) {
  if (!phone) return null;
  var L = reqs.filter(function (r) { return normPhone_(r.p) === phone && r.n && !/^מתקשר/.test(r.n); }).sort(function (a, b) { return a.c < b.c ? -1 : 1; });
  if (!L.length) return null;
  var last = L[L.length - 1], e = '';
  for (var i = L.length - 1; i >= 0; i--) if (L[i].e) { e = L[i].e; break; }
  return { n: last.n, p: last.p, e: e };
}

/* ---------- תחילת שיחה ---------- */
function ivrStart_(X) {
  var cfg = X.cfg, reqs = readReqs_(), S = X.S;
  if (S.mode === 'admin') {
    var ok = cfg.ivrAdmins.split(/[,\s;]+/).map(normPhone_).filter(String).indexOf(X.phone) >= 0;
    if (ok) { S.d.auth = 1; return adminMenu_(X, ['שלום', 'ניהול ' + cfg.name]); }
    if (cfg.ivrPin) return ask_(X, 'pin', ['שלום', 'הקישו את קוד הניהול ואחריו סולמית'], 8, 3);
    return bye_(X, ['למספר הזה אין הרשאת ניהול']);
  }
  var who = personOf_(X.phone, reqs);
  S.d.who = who || { n: 'מתקשר ' + X.phone, p: X.phone, e: '' };
  var news = newsSay_(X, reqs);
  return ask_(X, 'menu', ['שלום' + (who ? ' ' + who.n.split(' ')[0] : '')].concat(news.length ? news : [nowSay_(cfg, reqs)]).concat([
    'לבקשת הרכב 1', 'לבקשות שלכם 2', tzFreeOn_(cfg, X.phone) && !tzRegistered_(X.phone) ? 'להרשמה לצינתוק על אישור 3' : '']), 1, 1, tzFreeOn_(cfg, X.phone) ? [1, 2, 3] : [1, 2]);
}
/* מי שחוזר אחרי צינתוק (או סתם מתקשר) שומע מיד תשובות חדשות על הבקשות שלו */
function newsSay_(X, reqs) {
  var ph = X.phone, t3 = addDays_(today_(), -3), now = nowT_(), out = [];
  var W = { 'אושר': 'אושרה', 'נדחה': 'לא אושרה', 'בוטל': 'בוטלה' };
  reqs.filter(function (r) { return normPhone_(r.p) === ph && W[r.st] && r.at.slice(0, 10) >= t3 && r.t >= now && r.rem.indexOf('A') < 0; })
    .sort(function (a, b) { return a.f < b.f ? -1 : 1; }).slice(0, 3).forEach(function (r) {
      out.push('בקשתך ל' + spanSay_(r.f, r.t) + ' ' + W[r.st] + (r.an ? ' ' + r.an : ''));
      r.rem += 'A'; try { writeReq_(r); } catch (x) {}
    });
  return out;
}

/* ---------- כל שלב ---------- */
function ivrStep_(X, a) {
  var S = X.S, cfg = X.cfg, st = S.step;
  switch (st) {
    /* --- הזמנה --- */
    case 'menu':
      if (a === '1') return askDay_(X, []);
      if (a === '3' && tzFreeOn_(cfg, X.phone)) return tzRegister_(X, ['תועברו עכשיו להרשמה לצינתוקים', 'הקישו כמו שתתבקשו כדי להירשם']);
      if (a === '2') return ask_(X, 'menu', myReqsSay_(X).concat(['לבקשת הרכב 1', 'לשמיעה שוב 2', tzFreeOn_(cfg, X.phone) ? 'להרשמה לצינתוק על אישור 3' : '']), 1, 1, tzFreeOn_(cfg, X.phone) ? [1, 2, 3] : [1, 2]);
      return ask_(X, 'menu', ['לבקשת הרכב 1', 'לבקשות שלכם 2'], 1, 1, [1, 2]);
    case 'day': {
      var t = today_();
      if (a === '1') return pickDay_(X, t);
      if (a === '2') return pickDay_(X, addDays_(t, 1));
      if (a === '3') return pickDay_(X, addDays_(t, 2));
      if (a === '4') return ask_(X, 'date', ['הקישו יום וחודש בארבע ספרות', 'למשל אחת חמש אחת שתיים'], 4, 4);
      return askDay_(X, []);
    }
    case 'date': {
      var dd = Number(a.slice(0, 2)), mm = Number(a.slice(2, 4)), y = Number(today_().slice(0, 4));
      if (!(dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12)) return askDay_(X, ['התאריך לא תקין']);
      var d = y + '-' + ('0' + mm).slice(-2) + '-' + ('0' + dd).slice(-2);
      if (new Date(utc_(d)).getUTCDate() !== dd) return askDay_(X, ['התאריך לא תקין']);
      if (d < today_()) d = (y + 1) + d.slice(4);
      return pickDay_(X, d);
    }
    case 'startq':
      if (a === '1') { S.d.start = 'now'; S.d.before = 0; return askDur_(X, []); }
      return askStart_(X, []);
    case 'start': {
      if (!/^\d{4}$/.test(a) || Number(a.slice(0, 2)) > 23 || Number(a.slice(2)) > 59) return askStart_(X, ['השעה לא תקינה']);
      var hm = a.slice(0, 2) + ':' + a.slice(2), m = hm2m_(hm), reqs = readReqs_();
      var SW = win_(S.d.day, cfg, readBlocks_());
      if (m < SW.a || m > SW.b - 30) return askStart_(X, ['ביום הזה אפשר לקחת את הרכב בין ' + hmSay_(m2hm_(SW.a)) + ' ל ' + hmSay_(m2hm_(SW.b - 30))]);
      if (S.d.day === today_() && m < nowMin_() - 5) return askStart_(X, ['השעה הזאת כבר עברה']);
      var inFree = freeWins_(S.d.day, cfg, reqs).some(function (w) { return m >= w[0] - 5 && m < w[1]; });
      if (!inFree) return askStart_(X, ['בשעה ' + hmSay_(hm) + ' הרכב תפוס', freeSay_(S.d.day, cfg, reqs)]);
      S.d.start = hm; S.d.before = 0; return askDur_(X, []);
    }
    case 'dur': {
      if (!/^\d$/.test(a)) return askDur_(X, []);
      var f = startF_(X), sm = hm2m_(f.slice(11)), B = win_(S.d.day, cfg, readBlocks_()).b;
      var em = a === '0' ? B : sm + Number(a) * 60;
      if (em > B) return askDur_(X, ['אפשר להחזיר עד ' + hmSay_(m2hm_(B)), 'עד השעה הזאת הקישו 0']);
      return finish_(X, f, S.d.day + 'T' + m2hm_(em));
    }
    case 'erev': {
      var o = S.d.erevOpts || [], k = Number(a) - 1;
      if (!o[k]) return askDur_(X, []);
      if (o[k].type === 'before') { S.d.before = 1; return askDur_(X, []); }
      S.d.rd = o[k].d;
      if (o[k].type === 'motzei') {
        var ma = o[k].a;
        S.d.mopts = [0, 30, 60, 120].filter(function (x) { return ma + x <= o[k].b; }).map(function (x) { return ma + x; });
        var lab = ['בצאת ' + (o[k].holy === 'שבת' ? 'השבת' : 'החג'), 'חצי שעה אחרי', 'שעה אחרי', 'שעתיים אחרי'];
        return ask_(X, 'mtime', [(o[k].holy === 'שבת' ? 'השבת יוצאת' : 'החג יוצא') + ' בשעה ' + hmSay_(m2hm_(ma))].concat(S.d.mopts.map(function (x, i) { return 'להחזרה ' + lab[i] + ' בשעה ' + hmSay_(m2hm_(x)) + ' הקישו ' + (i + 1); })).concat(['לשעה אחרת הקישו 9']), 1, 1, S.d.mopts.map(function (x, i) { return i + 1; }).concat([9]));
      }
      return askRtime_(X, []);
    }
    case 'mtime':
      if (a === '9') return askRtime_(X, []);
      if (!S.d.mopts[Number(a) - 1]) return askRtime_(X, []);
      return finish_(X, startF_(X), S.d.rd + 'T' + m2hm_(S.d.mopts[Number(a) - 1]));
    case 'rtime': {
      if (!/^\d{4}$/.test(a) || Number(a.slice(0, 2)) > 23 || Number(a.slice(2)) > 59) return askRtime_(X, ['השעה לא תקינה']);
      return finish_(X, startF_(X), S.d.rd + 'T' + a.slice(0, 2) + ':' + a.slice(2));
    }
    case 'conf':
      if (a === '2') return askDay_(X, []);
      if (a !== '1') return ask_(X, 'conf', ['לאישור הקישו 1', 'לשינוי הקישו 2'], 1, 1, [1, 2]);
      return S.mode === 'admin' ? adminAdd_(X) : ivrSend_(X);

    /* --- ניהול --- */
    case 'pin':
      if (a && a === String(cfg.ivrPin)) { S.d.auth = 1; return adminMenu_(X, ['ניהול ' + cfg.name]); }
      S.d.bad = (S.d.bad || 0) + 1;
      if (S.d.bad >= 3) return bye_(X, ['הקוד שגוי']);
      return ask_(X, 'pin', ['הקוד שגוי', 'הקישו שוב את הקוד ואחריו סולמית'], 8, 3);
    case 'amenu':
      if (!S.d.auth) return bye_(X, ['אין הרשאה']);
      if (a === '1') { var L = pendList_(); S.d.ids = L.map(function (r) { return r.id; }); S.d.pi = 0; return pendSay_(X, []); }
      if (a === '2') return adminMenu_(X, upcomingSay_());
      if (a === '3') return ask_(X, 'bphone', ['הקישו את מספר הטלפון של מי שלוקח את הרכב ואחריו סולמית', 'אם זה אתם הקישו רק סולמית'], 10, 1, null, true);
      return adminMenu_(X, []);
    case 'pend': {
      if (!S.d.auth) return bye_(X, ['אין הרשאה']);
      var id = S.d.ids[S.d.pi];
      if (a === '0') return adminMenu_(X, []);
      if (a === '3') { S.d.pi++; return pendSay_(X, []); }
      if (a === '1' || a === '2') {
        var r = decide_({ id: id, st: a === '1' ? 'אושר' : 'נדחה', note: '', alt: '' }, cfg);
        if (r.ym) X.marks = X.marks.concat(r.ym);
        if (r.err === 'conflict') return ask_(X, 'force', ['הבקשה חופפת להשאלה שכבר אושרה', 'לאשר בכל זאת הקישו 1', 'לחזרה הקישו 2'], 1, 1, [1, 2]);
        if (r.err) return pendSay_(X, [say_(r.err)]);
        S.d.pi++; return pendSay_(X, [a === '1' ? 'הבקשה אושרה' : 'הבקשה נדחתה', r.tz ? 'נשלח צינתוק למבקש' : r.mailed ? 'נשלח מייל למבקש' : '']);
      }
      return pendSay_(X, []);
    }
    case 'force':
      if (a === '1') { var r2 = decide_({ id: S.d.ids[S.d.pi], st: 'אושר', note: '', alt: '', force: 1 }, cfg); if (r2.ym) X.marks = X.marks.concat(r2.ym); S.d.pi++; return pendSay_(X, [r2.err ? say_(r2.err) : 'הבקשה אושרה']); }
      return pendSay_(X, []);
    case 'bphone': {
      if (!S.d.auth) return bye_(X, ['אין הרשאה']);
      var ph = normPhone_(a) || X.phone, who = personOf_(ph, readReqs_());
      S.d.who = who || { n: ph === X.phone ? 'בעל הרכב' : 'מתקשר ' + ph, p: ph, e: '' };
      return askDay_(X, [who ? 'השאלה עבור ' + who.n : ph === X.phone ? '' : 'המספר לא מוכר במערכת']);
    }
  }
  return S.mode === 'admin' && S.d.auth ? adminMenu_(X, []) : ivrStart_(X);
}

function askDay_(X, pre) {
  return ask_(X, 'day', pre.concat(['לאיזה יום', 'היום 1', 'מחר 2', 'מחרתיים 3', 'תאריך אחר 4']), 1, 1, [1, 2, 3, 4]);
}
function pickDay_(X, d) {
  var cfg = X.cfg, t = today_();
  if (d < t) return askDay_(X, ['התאריך הזה כבר עבר']);
  if (diffDays_(t, d) > 120) return askDay_(X, ['אפשר לבקש עד ארבעה חודשים מראש']);
  var cl = closedWhy_(d, cfg, readBlocks_());
  if (cl) return askDay_(X, [dayIn_(d) + ' הרכב לא זמין', say_(cl)]);
  var reqs = readReqs_(), w = freeWins_(d, cfg, reqs);
  if (!w.length) return askDay_(X, [d === t && nowMin_() >= hm2m_(cfg.dayEnd) - 30 ? 'להיום כבר מאוחר' : dayIn_(d) + ' הרכב תפוס']);
  X.S.d.day = d;
  var info = freeSay_(d, cfg, reqs), nm = nowMin_();
  if (d === t && w[0][0] <= Math.ceil(nm / 5) * 5 + 5 && nm >= win_(d, cfg, readBlocks_()).a) return ask_(X, 'startq', [info, 'לקחת עכשיו 1', 'לשעה אחרת 2'], 1, 1, [1, 2]);
  return askStart_(X, [info]);
}
function askStart_(X, pre) {
  var ex = X.S.d.ex ? [] : ['למשל לתשע וחצי אפס תשע שלוש אפס']; X.S.d.ex = 1;
  return ask_(X, 'start', pre.concat(['שעת איסוף בארבע ספרות']).concat(ex), 4, 4);
}
function startF_(X) {
  var S = X.S, f = S.d.day + 'T' + (S.d.start === 'now' ? nowT_().slice(11) : S.d.start);
  return f < nowT_() ? nowT_() : f;
}
function askDur_(X, pre) {
  var S = X.S, cfg = X.cfg, blocks = readBlocks_(), W = win_(S.d.day, cfg, blocks);
  if (W.tag === 'erev' && !S.d.before) {
    var hd = W.holy === 'שבת' ? 'השבת' : 'החג', sm = hm2m_(startF_(X).slice(11)), o = [];
    if (W.b - sm >= 30) o.push({ type: 'before', say: 'להחזרה לפני כניסת ' + hd + ' עד ' + hmSay_(m2hm_(W.b)) });
    returnDays_(S.d.day, cfg, blocks, 2).forEach(function (x) {
      o.push(x.w.tag === 'motzei' ? { type: 'motzei', d: x.d, a: x.w.a, b: x.w.b, holy: x.w.holy, say: 'להחזרה במוצאי ' + (x.w.holy === 'שבת' ? 'שבת' : 'החג') } : { type: 'day', d: x.d, say: 'להחזרה ב' + daySay_(x.d) });
    });
    S.d.erevOpts = o;
    var hz = o.filter(function (x) { return x.type === 'motzei'; })[0];
    return ask_(X, 'erev', pre.concat([dayIn_(S.d.day) + ' ' + hd + ' נכנסת בשעה ' + hmSay_(m2hm_(candle_(S.d.day, cfg))) + (hz ? ' ויוצאת בשעה ' + hmSay_(m2hm_(hz.a)) : '')])
      .concat(o.map(function (x, i) { return x.say + ' הקישו ' + (i + 1); })), 1, 1, o.map(function (x, i) { return i + 1; }));
  }
  var end = W.tag === 'erev' ? 'עד ' + hmSay_(m2hm_(W.b)) + ' לפני ' + (W.holy === 'שבת' ? 'שבת' : 'החג') + ' 0' : 'עד סוף היום 0';
  return ask_(X, 'dur', pre.concat(['לכמה שעות', 'הקישו מאחת עד תשע', end]), 1, 1);
}
function askRtime_(X, pre) {
  var w = win_(X.S.d.rd, X.cfg, readBlocks_());
  return ask_(X, 'rtime', pre.concat(['הקישו את שעת ההחזרה ב' + (w.tag === 'motzei' ? 'מוצאי ' + (w.holy === 'שבת' ? 'שבת' : 'החג') : daySay_(X.S.d.rd)) + ' בארבע ספרות', 'אפשר בין ' + hmSay_(m2hm_(w.a)) + ' ל ' + hmSay_(m2hm_(w.b))]), 4, 4);
}
function finish_(X, f, tt) {
  var S = X.S, cfg = X.cfg, rq = readReqs_();
  var ck = check_(f, tt, cfg, rq, readBlocks_(), null);
  if (ck.err) { S.d.before = 0; return askStart_(X, [say_(ck.err), freeSay_(S.d.day, cfg, rq)]); }
  S.d.f = f; S.d.t = tt;
  var pend = rq.filter(function (r) { return r.st === 'ממתין' && r.f < tt && r.t > f && normPhone_(r.p) !== normPhone_(S.d.who.p); });
  var w2 = win_(tt.slice(0, 10), cfg, readBlocks_());
  var span = tt.slice(0, 10) !== f.slice(0, 10) && w2.tag === 'motzei' ? daySay_(f.slice(0, 10)) + ' משעה ' + hmSay_(f.slice(11)) + ' עד מוצאי ' + (w2.holy === 'שבת' ? 'שבת' : 'החג') + ' בשעה ' + hmSay_(tt.slice(11)) : spanSay_(f, tt);
  return ask_(X, 'conf', [(S.mode === 'admin' ? 'השאלה עבור ' + S.d.who.n + ' ' : 'ביקשתם את הרכב ') + span,
    pend.length ? 'שימו לב מישהו כבר ביקש את הזמן הזה לפניכם' : '',
    S.mode === 'admin' ? 'להוספה 1' : 'לשליחה 1', 'לשינוי 2'], 1, 1, [1, 2]);
}

function ivrSend_(X) {
  var S = X.S, cfg = X.cfg, w = S.d.who;
  var res = withLock_(function () {
    var reqs = readReqs_(), ck = check_(S.d.f < nowT_() ? nowT_() : S.d.f, S.d.t, cfg, reqs, readBlocks_(), null);
    if (ck.err) return ck;
    var mine = reqs.filter(function (r) { return normPhone_(r.p) === normPhone_(w.p) && r.st === 'ממתין'; });
    if (mine.some(function (r) { return r.f === S.d.f && r.t === S.d.t; })) return { ok: 1, dup: 1 };
    if (mine.length >= 3) return { err: 'יש לכם כבר שלוש בקשות שמחכות לתשובה' };
    var r = { id: newId_(), c: nowT_(), n: w.n, p: w.p, e: w.e || '', f: S.d.f < nowT_() ? nowT_() : S.d.f, t: S.d.t, why: 'בקשה טלפונית', note: '', st: 'ממתין', an: '', alt: '', at: '', rem: '' };
    appendReq_(r);
    return { ok: 1, r: r };
  });
  if (res.err) return askDay_(X, [say_(res.err)]);
  if (res.r) newReqMails_(res.r, cfg);
  if (tzFreeOn_(cfg, X.phone) && !tzRegistered_(X.phone))
    return tzRegister_(X, ['הבקשה נשלחה', 'כדי שנודיע לכם בצינתוק כשהבקשה תאושר', 'תועברו עכשיו להרשמה לצינתוקים', 'הקישו כמו שתתבקשו כדי להירשם', 'זה נעשה פעם אחת בלבד']);
  return bye_(X, ['הבקשה נשלחה', 'כשהיא תאושר' + (tzFreeOn_(cfg, X.phone) ? ' תקבלו צינתוק' : w.e ? ' תקבלו מייל' : ' תשמעו על כך כשתתקשרו שוב') + '', 'תודה']);
}
function adminAdd_(X) {
  var S = X.S, w = S.d.who;
  var r = addManual_({ f: S.d.f < nowT_() ? nowT_() : S.d.f, t: S.d.t, n: w.n, p: w.p, e: w.e, why: 'נוסף בטלפון', force: 1 }, X.cfg);
  if (r.err) return adminMenu_(X, [say_(r.err)]);
  return adminMenu_(X, ['ההשאלה נוספה' + (r.mailed ? ' ונשלח מייל אישור' : '')]);
}

function myReqsSay_(X) {
  var now = nowT_(), ph = X.phone, t3 = addDays_(today_(), -3);
  var L = readReqs_().filter(function (r) {
    if (normPhone_(r.p) !== ph) return false;
    if ((r.st === 'ממתין' || r.st === 'אושר') && r.t >= now) return true;
    return (r.st === 'נדחה' || r.st === 'בוטל') && r.at.slice(0, 10) >= t3 && r.f >= now;
  }).sort(function (a, b) { return a.f < b.f ? -1 : 1; }).slice(0, 4);
  if (!L.length) return ['אין לכם בקשות פתוחות'];
  var W = { 'ממתין': 'מחכה לאישור', 'אושר': 'אושרה', 'נדחה': 'נדחתה', 'בוטל': 'בוטלה' };
  return L.map(function (r) { return 'הבקשה ל' + spanSay_(r.f, r.t) + ' ' + W[r.st] + (r.an ? ' ' + r.an : ''); });
}

/* ---------- ניהול בטלפון ---------- */
function pendList_() {
  var reqs = readReqs_(), now = nowT_();
  return reqs.map(function (r, i) { r._i = i; return r; }).filter(function (r) { return r.st === 'ממתין' && r.t > now; })
    .sort(function (a, b) { return a.c < b.c ? -1 : a.c > b.c ? 1 : a._i - b._i; });
}
function adminMenu_(X, pre) {
  var cfg = X.cfg, reqs = readReqs_(), n = pendList_().length;
  return ask_(X, 'amenu', pre.concat([nowSay_(cfg, reqs), n ? (n === 1 ? 'יש בקשה אחת שמחכה' : 'יש ' + n + ' בקשות שמחכות') : 'אין בקשות שמחכות',
    n ? 'לשמיעת הבקשות הקישו 1' : '', 'להשאלות של היום ומחר הקישו 2', 'להוספת השאלה הקישו 3']), 1, 1, n ? [1, 2, 3] : [2, 3]);
}
function pendSay_(X, pre) {
  var S = X.S, reqs = readReqs_();
  while (S.d.pi < S.d.ids.length) {
    var r = reqs.filter(function (x) { return x.id === S.d.ids[S.d.pi]; })[0];
    if (r && r.st === 'ממתין') break;
    S.d.pi++;
  }
  if (S.d.pi >= S.d.ids.length) return adminMenu_(X, pre.concat(['אין עוד בקשות שמחכות']));
  var ri = reqs.indexOf(r), ov = reqs.filter(function (x) { return x.id !== r.id && (x.st === 'אושר' || x.st === 'ממתין') && x.f < r.t && x.t > r.f; });
  var first = ov.filter(function (x) { return x.st === 'ממתין' && (x.c < r.c || (x.c === r.c && reqs.indexOf(x) < ri)); }).length === 0;
  var appr = ov.filter(function (x) { return x.st === 'אושר'; });
  var msgs = pre.concat(['בקשה ' + (S.d.pi + 1) + ' מתוך ' + S.d.ids.length, r.n + ' ביקש את הרכב ' + spanSay_(r.f, r.t)]);
  if (appr.length) msgs.push('חופף להשאלה המאושרת של ' + appr[0].n);
  else if (ov.length) msgs.push(first ? 'הוא ביקש ראשון לזמן הזה' : 'מישהו אחר ביקש את הזמן הזה לפניו');
  msgs.push('לאישור הקישו 1', 'לדחייה הקישו 2', 'לבקשה הבאה הקישו 3', 'לתפריט הקישו 0');
  return ask_(X, 'pend', msgs, 1, 1, [0, 1, 2, 3]);
}
function upcomingSay_() {
  var now = nowT_(), t = today_(), t1 = addDays_(t, 1);
  var L = readReqs_().filter(function (r) { return r.st === 'אושר' && r.t > now && r.f.slice(0, 10) <= t1; }).sort(function (a, b) { return a.f < b.f ? -1 : 1; });
  if (!L.length) return ['אין השאלות היום ומחר'];
  return L.map(function (r) { return r.n + ' ' + spanSay_(r.f, r.t); });
}
