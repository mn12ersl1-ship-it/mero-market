/*
  خادم صغير يحوّل الشكاوي ورسائل الدعم إلى تيليجرام.
  التوكن يبقى هنا على السيرفر فقط، ولا يوضع أبداً داخل الموقع.

  التشغيل (Node.js 18 أو أحدث):
    TG_BOT_TOKEN=xxxx TG_CHAT_ID=123456789 node server/forward.js

  ملاحظات:
  - TG_CHAT_ID هو الرقم التعريفي للمالك، وليس اليوزر. يُعرف هكذا:
    1) أنشئ بوت من @BotFather وخذ التوكن.
    2) المالك يرسل /start للبوت.
    3) افتح: https://api.telegram.org/botTOKEN/getUpdates واقرأ chat.id.
  - البوت لا يقدر يرسل لليوزر ccr_n مباشرة، لازم المالك يبدأ المحادثة مع البوت أول.
*/
import http from 'node:http';

const TOKEN = process.env.TG_BOT_TOKEN;
const CHAT_ID = process.env.TG_CHAT_ID;
const PORT = Number(process.env.PORT || 8787);

if (!TOKEN || !CHAT_ID) {
  console.error('لازم تحدد TG_BOT_TOKEN و TG_CHAT_ID');
  process.exit(1);
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return res.writeHead(204, cors).end();
  if (req.method !== 'POST' || req.url !== '/forward') return res.writeHead(404, cors).end();

  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 20000) req.destroy();
  });
  req.on('end', async () => {
    try {
      const { kind, text } = JSON.parse(body);
      const title = kind === 'complaint' ? '🚨 شكوى جديدة' : '💬 رسالة دعم';
      const message = `${title}\n\n${String(text).slice(0, 3500)}`;

      const tg = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: CHAT_ID, text: message })
      });
      res.writeHead(tg.ok ? 200 : 502, { ...cors, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: tg.ok }));
    } catch {
      res.writeHead(400, cors).end('{"ok":false}');
    }
  });
}).listen(PORT, () => console.log(`Forwarder running on port ${PORT}`));
