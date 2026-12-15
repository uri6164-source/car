// מאיר קאר – גשר בין ימות המשיח לשרת בגוגל
// ימות לא יודע לעבוד ישירות מול Google Apps Script, אז הקוד הזה רק מעביר את הבקשה ומחזיר את התשובה.
// את הקוד המלא עם הכתובת והמפתח שלכם מעתיקים מדף הניהול ← שרת ← טלפון.
const GAS = '%%GAS%%';
const KEY = '%%KEY%%';

/* צינתוקים: כל דקה הגשר שואל את השרת בגוגל אם יש מה לשלוח (צריך להפעיל Cron בהגדרות ה-Worker) */
async function sendTzintukim() {
  const r = await fetch(GAS + '?a=tzq&ik=' + encodeURIComponent(KEY), { redirect: 'follow' });
  const j = await r.json();
  if (!j.list || !j.list.length || !j.tok) return 'empty';
  const host = ['www', 'call2all', 'co', 'il'].join('.'), out = [];
  for (const p of j.list) {
    const q = new URLSearchParams({ token: j.tok, phones: p, TzintukTimeOut: '9' });
    if (j.c) q.set('callerId', j.c);
    const t = await (await fetch('https://' + host + '/ym/api/Run' + 'Tzintuk?' + q.toString())).text();
    out.push(p + ': ' + t.slice(0, 80));
  }
  await fetch(GAS + '?a=tzq&ik=' + encodeURIComponent(KEY) + '&last=' + encodeURIComponent(out.join(' | ')), { redirect: 'follow' });
  return out.join(' | ');
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(sendTzintukim()); },
  async fetch(request) {
    const url = new URL(request.url);
    const head0 = { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' };
    const mode = /\/admin\/?$/.test(url.pathname) ? 'admin' : 'book';
    const params = new URLSearchParams(url.search);
    if (request.method === 'POST') {
      const body = await request.text();
      new URLSearchParams(body).forEach((v, k) => params.append(k, v));
    }
    params.set('a', 'ivr');
    params.set('m', mode);
    params.set('ik', KEY);
    const head = { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' };
    try {
      const r = await fetch(GAS + '?' + params.toString(), { redirect: 'follow' });
      let txt = await r.text();
      /* הרשמה לצינתוקים: יוצרים קודם שלוחה אישית בימות, ואז מעבירים אליה את המתקשר */
      if (txt.startsWith('@@mk|')) {
        const nl = txt.indexOf('\n'), [, ph, tok, folder, end] = txt.slice(0, nl).split('|');
        txt = txt.slice(nl + 1);
        const q = new URLSearchParams({ token: tok, path: 'ivr2:' + folder + '/' + ph, type: 'tzintuk', list_tzintuk: ph, tzintuk_end: end || '/' });
        const host = ['www', 'call2all', 'co', 'il'].join('.');
        try { await fetch('https://' + host + '/ym/api/Update' + 'Extension?' + q.toString()); } catch (e) {}
      }
      return new Response(txt, { headers: head });
    } catch (e) {
      return new Response('id_list_message=t-יש תקלה זמנית נסו שוב מאוחר יותר&go_to_folder=hangup', { headers: head });
    }
  }
};
