// מאיר קאר – גשר בין ימות המשיח לשרת בגוגל
// ימות לא יודע לעבוד ישירות מול Google Apps Script, אז הקוד הזה רק מעביר את הבקשה ומחזיר את התשובה.
// את הקוד המלא עם הכתובת והמפתח שלכם מעתיקים מדף הניהול ← שרת ← טלפון.
const GAS = '%%GAS%%';
const KEY = '%%KEY%%';

export default {
  async fetch(request) {
    const url = new URL(request.url);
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
      return new Response(await r.text(), { headers: head });
    } catch (e) {
      return new Response('id_list_message=t-יש תקלה זמנית נסו שוב מאוחר יותר&go_to_folder=hangup', { headers: head });
    }
  }
};
