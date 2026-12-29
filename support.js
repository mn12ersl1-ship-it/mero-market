/*
  الشكاوي والدعم المتصلة بالسيرفر (server/server.js).
  - الشكاوي: زر يفتح محادثة المالك الشخصية على تيليجرام.
  - الدعم: صندوق محادثة داخل الموقع، والرسالة تروح للمشرفين، ويرد عليها الأدمن من لوحته.
  تُحمَّل بعد app.js مباشرة، وتعيد تعريف دوال الدعم الموجودة هناك.
*/
(() => {
  const API = (window.APP_CONFIG && window.APP_CONFIG.API_BASE) || '/api';
  const OWNER = (window.APP_CONFIG && window.APP_CONFIG.OWNER_TELEGRAM) || 'ccr_n';
  const TICKET_KEY = 'tkmarket_ticket';
  const ADMIN_KEY_STORE = 'tkmarket_admin_key';

  let ticketId = localStorage.getItem(TICKET_KEY) || '';
  let supportMsgs = [];

  async function call(method, path, body, headers = {}) {
    const r = await fetch(API + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.ok === false) {
      throw new Error(data.error === 'unauthorized' ? 'مفتاح الأدمن غير صحيح' : data.error || 'تعذر الاتصال بالخادم');
    }
    return data;
  }

  const adminHeader = () => ({ 'x-admin-key': sessionStorage.getItem(ADMIN_KEY_STORE) || '' });

  function bubbles(msgs) {
    if (!msgs.length) return '<div class="empty">اكتب سؤالك وراح يتم تحويله لأحد المشرفين.</div>';
    return msgs.map((m) => {
      if (m.from === 'user') return `<div class="msg me">${esc(m.text)}</div>`;
      if (m.from === 'admin') return `<div class="msg other admin"><b>مشرف:</b> ${esc(m.text)}</div>`;
      return `<div class="msg sys">${esc(m.text)}</div>`;
    }).join('');
  }

  /* ---------- صندوق الدعم (الزبون) ---------- */

  // يحدّث صندوق الدعم العائم وصندوق الصفحة معاً
  window.renderSupportChat = function () {
    ['supportChat', 'pageChat'].forEach((id) => {
      const box = document.getElementById(id);
      if (!box) return;
      box.innerHTML = bubbles(supportMsgs);
      box.scrollTop = box.scrollHeight;
    });
  };

  window.sendSupport = async function (text) {
    text = String(text || '').trim();
    if (!text) return;
    try {
      const data = await call('POST', '/support', { ticketId, text });
      ticketId = data.ticketId;
      localStorage.setItem(TICKET_KEY, ticketId);
      supportMsgs = data.messages;
      window.renderSupportChat();
    } catch (e) {
      toast(e.message);
    }
  };

  async function loadTicket() {
    if (!ticketId) return;
    try {
      const data = await call('GET', `/support/${ticketId}`);
      if (data.messages.length !== supportMsgs.length) {
        supportMsgs = data.messages;
        window.renderSupportChat();
      }
    } catch (e) { /* نحاول مرة ثانية في الدورة الجاية */ }
  }

  // إرسال من صندوق الصفحة
  document.addEventListener('submit', (e) => {
    if (e.target.id !== 'supportFormPage') return;
    e.preventDefault();
    const input = e.target.querySelector('input[name="msg"]');
    const text = input.value;
    input.value = '';
    window.sendSupport(text);
  });

  /* ---------- صفحة الشكاوي والدعم ---------- */

  window.supportView = function () {
    return `
      <h1>الشكاوي والدعم</h1>
      <p class="subtitle">للشكاوي والأمور الخاصة، كلم المالك مباشرة. وللدعم الفني، اكتب رسالتك وراح يتم تحويلك لأحد المشرفين.</p>
      <div class="support-grid">
        <div class="panel contact-card">
          <h2>الشكاوي: تواصل مع المالك</h2>
          <p class="niche">راسل المالك مباشرة على تيليجرام، واذكر اسم الحساب أو رقم الطلب بأول رسالة.</p>
          <a class="btn primary tg-btn" href="https://t.me/${esc(OWNER)}" target="_blank" rel="noopener">راسل @${esc(OWNER)} على تيليجرام</a>
        </div>
        <div class="panel">
          <h2>الدعم الفني</h2>
          <div id="pageChat" class="chat big-chat"></div>
          <form id="supportFormPage" class="row">
            <input name="msg" placeholder="اكتب رسالتك..." required />
            <button class="btn small primary" type="submit">إرسال</button>
          </form>
        </div>
      </div>`;
  };

  /* ---------- لوحة الأدمن: محادثات الدعم فقط ---------- */

  window.adminSupportPanels = function () {
    return '<div id="adminBox" class="panel"><div class="empty">جاري التحميل...</div></div>';
  };

  function showAdminLogin(box, err = '') {
    box.innerHTML = `
      <h2>محادثات الدعم</h2>
      <p class="niche">${err ? esc(err) : 'ادخل مفتاح الأدمن، ويُحفظ بهذي الجلسة فقط.'}</p>
      <div class="row">
        <input id="adminKeyInput" type="password" placeholder="مفتاح الأدمن" />
        <button class="btn small primary" data-api="admin-login">دخول</button>
      </div>`;
  }

  function adminHTML(data) {
    const tickets = data.tickets.length
      ? data.tickets.map((t) => `
        <div class="dispute">
          <div><b>تذكرة ${esc(t.id)}</b> <span class="niche">${t.messages.length} رسالة</span></div>
          <div class="chat">${bubbles(t.messages)}</div>
          <div class="row">
            <input data-reply-for="${t.id}" placeholder="رد على الزبون..." />
            <button class="btn small primary" data-api="reply" data-id="${t.id}">إرسال الرد</button>
          </div>
        </div>`).join('')
      : '<div class="empty">ما في محادثات دعم</div>';

    return `
      <h2>محادثات الدعم (${data.tickets.length})</h2>
      ${tickets}
      <div class="row"><button class="btn small" data-api="logout">تسجيل خروج</button></div>`;
  }

  async function loadAdmin() {
    const box = document.getElementById('adminBox');
    if (!box) return;
    if (!sessionStorage.getItem(ADMIN_KEY_STORE)) return showAdminLogin(box);
    try {
      const data = await call('GET', '/admin/overview', null, adminHeader());
      box.innerHTML = adminHTML(data);
    } catch (e) {
      sessionStorage.removeItem(ADMIN_KEY_STORE);
      showAdminLogin(box, e.message);
    }
  }

  // أزرار الأدمن والدعم (منفصلة عن أزرار app.js)
  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-api]');
    if (!el) return;
    const action = el.dataset.api;
    const id = el.dataset.id;
    try {
      if (action === 'admin-login') {
        const v = document.getElementById('adminKeyInput').value.trim();
        if (!v) return toast('اكتب المفتاح');
        sessionStorage.setItem(ADMIN_KEY_STORE, v);
        return loadAdmin();
      }
      if (action === 'logout') {
        sessionStorage.removeItem(ADMIN_KEY_STORE);
        return loadAdmin();
      }
      if (action === 'reply') {
        const input = document.querySelector(`[data-reply-for="${id}"]`);
        await call('POST', '/admin/reply', { ticketId: id, text: input.value }, adminHeader());
        toast('تم إرسال الرد');
        return loadAdmin();
      }
    } catch (err) {
      toast(err.message);
    }
  });

  /* ---------- ربط التحديثات بالعرض ---------- */

  // بعد كل عرض نحمّل ما تحتاجه الصفحة الحالية
  const baseRender = window.render;
  window.render = function () {
    baseRender();
    if (view === 'admin') loadAdmin();
  };

  loadTicket();
  setInterval(loadTicket, 5000);
})();
