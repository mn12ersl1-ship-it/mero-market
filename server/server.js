/*
  سيرفر الموقع: يخدم الملفات، ويستقبل الشكاوي ورسائل الدعم، ويحفظها في قاعدة بيانات بسيطة (data/db.json)،
  ويحوّلها للمالك على تيليجرام إذا تحددت متغيرات البيئة.

  التشغيل (Node.js 18 أو أحدث، بدون مكتبات إضافية):
    ADMIN_KEY=كلمة_سر_طويلة TG_BOT_TOKEN=xxxx TG_CHAT_ID=123456789 node server/server.js

  - ADMIN_KEY: مفتاح لوحة الأدمن (إذا ما تحدد، لوحة الأدمن تكون مقفولة).
  - TG_BOT_TOKEN و TG_CHAT_ID: اختياريين، لتحويل الشكاوي والدعم للمالك.
    TG_CHAT_ID هو الرقم التعريفي للمالك وليس اليوزر. المالك لازم يرسل /start للبوت أول.
*/
import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SERVER_DIR, '..');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PORT = Number(process.env.PORT || 8080);
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const TG_TOKEN = process.env.TG_BOT_TOKEN || '';
const TG_CHAT = process.env.TG_CHAT_ID || '';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml'
};

/* ---------- قاعدة البيانات (ملف JSON) ---------- */

let db = { complaints: [], tickets: {} };
if (existsSync(DB_FILE)) db = JSON.parse(await readFile(DB_FILE, 'utf8'));

let writing = Promise.resolve();
function persist() {
  writing = writing
    .then(async () => {
      await mkdir(DATA_DIR, { recursive: true });
      await writeFile(DB_FILE, JSON.stringify(db, null, 2));
    })
    .catch((e) => console.error('فشل الحفظ:', e.message));
  return writing;
}

/* ---------- تيليجرام ---------- */

async function notifyOwner(kind, text) {
  if (!TG_TOKEN || !TG_CHAT) return;
  const title = kind === 'complaint' ? '🚨 شكوى جديدة' : '💬 رسالة دعم';
  try {
    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT, text: `${title}\n\n${text}`.slice(0, 4000) })
    });
  } catch (e) {
    console.error('تيليجرام:', e.message);
  }
}

/* ---------- أدوات مساعدة ---------- */

const send = (res, code, obj) => {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 20000) {
        reject(new Error('الطلب كبير'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        reject(new Error('بيانات غير صحيحة'));
      }
    });
    req.on('error', reject);
  });
}

const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const isAdmin = (req) => Boolean(ADMIN_KEY) && req.headers['x-admin-key'] === ADMIN_KEY;

/* ---------- واجهة الـ API ---------- */

async function api(req, res, url) {
  const p = url.pathname;

  // شكوى جديدة
  if (req.method === 'POST' && p === '/api/complaints') {
    const b = await readBody(req);
    const msg = clean(b.msg, 2000);
    if (msg.length < 10) return send(res, 400, { ok: false, error: 'اكتب تفاصيل الشكوى (10 أحرف على الأقل)' });
    const c = {
      id: 'c' + crypto.randomBytes(6).toString('hex'),
      type: clean(b.type, 60) || 'أخرى',
      ref: clean(b.ref, 100) || '-',
      msg,
      status: 'جديدة',
      createdAt: Date.now()
    };
    db.complaints.unshift(c);
    persist();
    notifyOwner('complaint', `النوع: ${c.type}\nالحساب أو الطلب: ${c.ref}\nالتفاصيل: ${c.msg}`);
    return send(res, 200, { ok: true, id: c.id });
  }

  // حالة شكاوي الزبون (بالمعرفات اللي يحتفظ بيها المتصفح)
  if (req.method === 'GET' && p === '/api/complaints/status') {
    const ids = (url.searchParams.get('ids') || '').split(',').slice(0, 50);
    const list = db.complaints.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, status: c.status }));
    return send(res, 200, { ok: true, list });
  }

  // رسالة دعم (تفتح تذكرة إذا ما فيه تذكرة)
  if (req.method === 'POST' && p === '/api/support') {
    const b = await readBody(req);
    const text = clean(b.text, 1000);
    if (!text) return send(res, 400, { ok: false, error: 'الرسالة فاضية' });

    let tid = /^[a-f0-9]{12}$/.test(b.ticketId || '') ? b.ticketId : '';
    if (!tid || !db.tickets[tid]) tid = crypto.randomBytes(6).toString('hex');

    const ticket = (db.tickets[tid] ||= { id: tid, createdAt: Date.now(), messages: [] });
    const ts = Date.now();
    ticket.messages.push({ from: 'user', text, ts });
    ticket.messages.push({
      from: 'system',
      text: 'تم استلام رسالتك، جاري التحويل إلى أحد مشرفين الموقع، يرجى الانتظار...',
      ts: ts + 1
    });
    persist();
    notifyOwner('support', `تذكرة ${tid}\n${text}`);
    return send(res, 200, { ok: true, ticketId: tid, messages: ticket.messages });
  }

  // قراءة رسائل تذكرة
  if (req.method === 'GET' && p.startsWith('/api/support/')) {
    const tid = p.split('/').pop();
    const t = db.tickets[tid];
    return send(res, 200, { ok: true, messages: t ? t.messages : [] });
  }

  // لوحة الأدمن (تحتاج المفتاح)
  if (p.startsWith('/api/admin/')) {
    if (!isAdmin(req)) return send(res, 401, { ok: false, error: 'unauthorized' });

    if (req.method === 'GET' && p === '/api/admin/overview') {
      return send(res, 200, {
        ok: true,
        complaints: db.complaints,
        tickets: Object.values(db.tickets).sort((a, b) => b.createdAt - a.createdAt)
      });
    }

    if (req.method === 'POST' && p === '/api/admin/reply') {
      const b = await readBody(req);
      const t = db.tickets[b.ticketId];
      const text = clean(b.text, 1000);
      if (!t || !text) return send(res, 400, { ok: false, error: 'تعذر إرسال الرد' });
      t.messages.push({ from: 'admin', text, ts: Date.now() });
      persist();
      return send(res, 200, { ok: true });
    }

    const m = p.match(/^\/api\/admin\/complaints\/([^/]+)\/resolve$/);
    if (req.method === 'POST' && m) {
      const c = db.complaints.find((x) => x.id === m[1]);
      if (!c) return send(res, 404, { ok: false, error: 'الشكوى غير موجودة' });
      c.status = 'تم الحل';
      persist();
      return send(res, 200, { ok: true });
    }
  }

  return send(res, 404, { ok: false, error: 'not found' });
}

/* ---------- ملفات الموقع ---------- */

async function staticFile(res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));

  // ممنوع الوصول لقاعدة البيانات وكود السيرفر والملفات المخفية
  const blocked = [DATA_DIR, SERVER_DIR, path.join(ROOT, '.git')];
  if (!file.startsWith(ROOT + path.sep) || blocked.some((d) => file === d || file.startsWith(d + path.sep))) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

/* ---------- تشغيل ---------- */

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      return await staticFile(res, url);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) send(res, 400, { ok: false, error: e.message });
    }
  })
  .listen(PORT, () => {
    console.log(`الموقع يشتغل على http://localhost:${PORT}`);
    if (!ADMIN_KEY) console.log('تنبيه: ADMIN_KEY غير محدد، لوحة الأدمن مقفولة.');
  });
