// מאיר קאר – גשר בין ימות המשיח לשרת בגוגל (גרסה כללית: הגשר רק מבצע את מה שהשרת אומר לו)
// את הקוד המלא עם הכתובת והמפתח שלכם מעתיקים מדף הניהול ← שרת ← טלפון.
const GAS = '%%GAS%%';
const KEY = '%%KEY%%';
const HEAD = { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' };

async function ym(endpoint, query) {
  const host = ['www', 'call2all', 'co', 'il'].join('.');
  try { return (await (await fetch('https://' + host + '/ym/api/' + endpoint + '?' + query)).text()).slice(0, 120); }
  catch (e) { return 'ERR ' + e; }
}
/* שורות בתחילת תשובה מהשרת: @@ym|פעולה|פרמטרים – מבצעים מול ימות ומורידים מהתשובה */
async function runMarks(txt) {
  while (txt.startsWith('@@ym|')) {
    const nl = txt.indexOf('\n'), line = txt.slice(0, nl < 0 ? txt.length : nl).split('|');
    txt = nl < 0 ? '' : txt.slice(nl + 1);
    await ym(line[1], line.slice(2).join('|'));
  }
  return txt;
}
/* כל דקה (Cron): שואלים את השרת אם יש משימות (צינתוקים וכו') */
async function jobs() {
  const r = await fetch(GAS + '?a=jobs&ik=' + encodeURIComponent(KEY), { redirect: 'follow' });
  const j = await r.json();
  if (!j.jobs || !j.jobs.length) return;
  const out = [];
  for (const x of j.jobs) out.push((x.n || x.e) + ': ' + await ym(x.e, x.q));
  await fetch(GAS + '?a=jobs&ik=' + encodeURIComponent(KEY) + '&last=' + encodeURIComponent(out.join(' | ')), { redirect: 'follow' });
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(jobs()); },
  async fetch(request) {
    const url = new URL(request.url);
    const params = new URLSearchParams(url.search);
    if (request.method === 'POST') new URLSearchParams(await request.text()).forEach((v, k) => params.append(k, v));
    params.set('a', 'ivr');
    params.set('m', /\/admin\/?$/.test(url.pathname) ? 'admin' : 'book');
    params.set('ik', KEY);
    try {
      const r = await fetch(GAS + '?' + params.toString(), { redirect: 'follow' });
      return new Response(await runMarks(await r.text()), { headers: HEAD });
    } catch (e) {
      return new Response('id_list_message=t-יש תקלה זמנית נסו שוב מאוחר יותר&go_to_folder=hangup', { headers: HEAD });
    }
  }
};
