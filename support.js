/*
  طبقة الدعم والشكاوي المتصلة بالسيرفر (server/server.js).
  تعيد تعريف دوال الدعم المحلية الموجودة في app.js، وتُحمَّل بعده مباشرة.
*/
(() => {
  const API = (window.APP_CONFIG && window.APP_CONFIG.API_BASE) || '/api';
  const TICKET_KEY = 'tkmarket_ticket';
  const MINE_KEY = 'tkmarket_my_complaints';
  const ADMIN_KEY_STORE = 'tkmarket_admin_key';

  let ticketId = localStorage.getItem(TICKET_KEY) || '';
  let supportMsgs = [];
  let myComplaints = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
  let statusById = {};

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
    if (!msgs.length) return '<div class="empty">اكتب سؤالك وراح يتحول لأحد المشرفين.</div>';
    return msgs.map((m) => {
      if (m.from === 'user') return `<div class="msg me">${esc(m.text)}</div>`;
      if (m.from === 'admin') return `<div class="msg other admin"><b>مشرف:</b> ${esc(m.text)}</div>`;
      return `<div class="msg sys">${esc(m.text)}</div>`;
    }).join('');
  }

  /* ---------- الدعم المباشر (الزبون) ---------- */

  window.renderSupportChat = function () {
    const box = document.getElementById('supportChat');
    if (!box) return;
    box.innerHTML = bubbles(supportMsgs);
    box.scrollTop = box.scrollHeight;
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

  /* ---------- الشكاوي ---------- */

  window.submitComplaint = async function (form) {
    const f = new FormData(form);
    try {
      const data = await call('POST', '/complaints', {
        type: f.get('type'),
        ref: f.get('ref'),
        msg: f.get('msg')
      });
      myComplaints.unshift(data.id);
      localStorage.setItem(MINE_KEY, JSON.stringify(myComplaints));
      statusById[data.id] = 'جديدة';
      form.reset();
      toast('تم إرسال الشكوى للمالك ✓');
      window.render();
    } catch (e) {
      toast(e.message);
    }
  };

  async function loadStatuses() {
    if (!myComplaints.length) return;
    try {
      const data = await call('GET', `/complaints/status?ids=${myComplaints.join(',')}`);
      const next = Object.fromEntries(data.list.map((x) => [x.id, x.status]));
      const changed = Object.keys(next).some((k) => next[k] !== statusById[k]);
      statusById = next;
      if (changed) window.render();
    } catch (e) { /* نحاول لاحقاً */ }
  }

  window.supportView = function () {
    const mine = myComplaints.length
      ? myComplaints.map((id) => {
          const st = statusById[id] || 'جديدة';
          return `<div class="dispute">
            <div><b>شكوى</b> <span class="badge ${st === 'تم الحل' ? 'ok' : 'muted'}">${esc(st)}</span></div>
            <p class="niche">رقم الشكوى: ${esc(id)}</p>
          </div>`;
        }).join('')
      : '<div class="empty">ما عندك شكاوى.</div>';

    return `
      <h1>الشكاوي والدعم</h1>
      <p class="subtitle">الشكوى تتحول مباشرة للمالك. وللأسئلة السريعة، استخدم زر 💬 الدعم بأسفل الشاشة.</p>
      <div class="support-grid">
        <div class="panel">
          <h2>تقديم شكوى</h2>
          <form id="complaintForm" class="form-grid">
            <div class="full"><label>نوع الشكوى</label>
              <select name="type">
                <option>مشكلة بالحساب بعد الشراء</option>
                <option>بائع مخالف</option>
                <option>مشكلة بالدفع</option>
                <option>أخرى</option>
              </select>
            </div>
            <div class="full"><label>اسم الحساب أو رقم الطلب</label><input name="ref" placeholder="@username أو رقم الطلب" /></div>
            <div class="full"><label>التفاصيل</label><textarea name="msg" rows="5" required placeholder="اشرح المشكلة بالتفصيل..."></textarea></div>
            <div class="full"><button class="btn primary" type="submit">إرسال الشكوى للمالك</button></div>
          </form>
        </div>
        <div class="panel">
          <h2>شكاواي</h2>
          ${mine}
        </div>
      </div>`;
  };

  /* ---------- لوحة الأدمن ---------- */

  window.adminSupportPanels = function () {
    return '<div id="adminBox" class="panel"><div class="empty">جاري التحميل...</div></div>';
  };

  function showAdminLogin(box, err = '') {
    box.innerHTML = `
      <h2>الشكاوي والدعم</h2>
      <p class="niche">${err ? esc(err) : 'ادخل مفتاح الأدمن، ويُحفظ بهذي الجلسة فقط.'}</p>
      <div class="row">
        <input id="adminKeyInput" type="password" placeholder="مفتاح الأدمن" />
        <button class="btn small primary" data-api="admin-login">دخول</button>
      </div>`;
  }

  function adminHTML(data) {
    const open = data.complaints.filter((c) => c.status !== 'تم الحل').length;
    const complaints = data.complaints.length
      ? data.complaints.map((c) => `
        <div class="dispute">
          <div><b>${esc(c.type)}</b> · ${esc(c.ref)} <span class="badge ${c.status === 'تم الحل' ? 'ok' : 'muted'}">${esc(c.status)}</span></div>
          <p>${esc(c.msg)}</p>
          ${c.status === 'تم الحل' ? '' : `<button class="btn small primary" data-api="resolve" data-id="${c.id}">تم الحل</button>`}
        </div>`).join('')
      : '<div class="empty">ما في شكاوى</div>';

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
      <h2>الشكاوي (${open} مفتوحة)</h2>
      ${complaints}
      <h2 class="sub-h">محادثات الدعم</h2>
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

  // أزرار لوحة الأدمن والدعم (منفصلة عن أزرار app.js)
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
      if (action === 'resolve') {
        await call('POST', `/admin/complaints/${id}/resolve`, {}, adminHeader());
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

  // نغلّف render: بعد كل عرض نحمّل ما يلزم للصفحة الحالية
  const baseRender = window.render;
  window.render = function () {
    baseRender();
    if (view === 'admin') loadAdmin();
    if (view === 'support') loadStatuses();
  };

  loadTicket();
  loadStatuses();
  setInterval(loadTicket, 5000);
  setInterval(loadStatuses, 15000);
})();
