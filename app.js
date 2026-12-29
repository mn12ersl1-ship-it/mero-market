/* ==========================================================
   سوق حسابات تيك توك - نسخة تجريبية (Demo)
   البيانات محفوظة في المتصفح فقط (localStorage).
   لا يوجد دفع حقيقي ولا خادم. الأرقام والحسابات تجريبية.
   ========================================================== */

const KEY = 'tkmarket_v1';
const ME = 'me';
const NICHES = ['ترفيه', 'طبخ', 'موضة', 'سفر', 'تعليم', 'رياضة', 'ألعاب', 'تقنية', 'جمال'];
const COUNTRIES = ['العراق', 'السعودية', 'الإمارات', 'مصر', 'الأردن', 'الكويت'];
const RANGES = [
  { v: '', t: 'الكل' },
  { v: '100-200', t: '100 – 200' },
  { v: '200-500', t: '200 – 500' },
  { v: '1000-10000', t: '1K – 10K' },
  { v: '10000-100000', t: '10K – 100K' },
  { v: '100000-200000', t: '100K – 200K' },
  { v: '200000-', t: '200K فأكثر' }
];

// فلتر منع مشاركة الأرقام والروابط داخل المحادثة (يحمي الطرفين ويحفظ الضمان)
const BLOCK_RE = /(\+?\d[\d\s-]{7,}|https?:\/\/|www\.|@\w+|واتساب|واتس|تلگرام|تلغرام|whatsapp|telegram)/i;

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmt = (n) => Number(n).toLocaleString('en-US');
const fmtK = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n));

function seed() {
  const L = (handle, niche, country, followers, avgViews, engagement, ageMonths, price) => ({
    id: uid('l'), handle, niche, country, followers, avgViews, engagement, ageMonths, price,
    status: 'approved', seller: 'system', verified: true, createdAt: Date.now()
  });
  return {
    balance: 500,
    earnings: 0,
    commission: 0.08,
    listings: [
      L('@demo_chef', 'طبخ', 'السعودية', 250000, 90000, 6.2, 30, 1800),
      L('@demo_travel', 'سفر', 'الإمارات', 480000, 210000, 4.8, 48, 4200),
      L('@demo_style', 'موضة', 'مصر', 95000, 34000, 7.9, 14, 650),
      L('@demo_tech', 'تقنية', 'العراق', 62000, 21000, 5.1, 22, 480),
      L('@demo_games', 'ألعاب', 'السعودية', 1200000, 540000, 3.7, 60, 9500),
      L('@demo_edu', 'تعليم', 'الأردن', 130000, 47000, 6.6, 36, 1400)
    ],
    orders: [],
    disputes: [],
    messages: {}
  };
}

let state = load();
let view = 'home';
let filters = { niche: '', country: '', fRange: '', minF: '', maxP: '', q: '', onlyWish: false, sort: 'followers' };
let compare = [];
let sellStep = 1;
let sellDraft = null;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      saved.wishlist = saved.wishlist || [];
      saved.complaints = saved.complaints || [];
      saved.support = saved.support || [];
      return saved;
    }
  } catch (e) { /* تجاهل */ }
  const s = seed();
  s.wishlist = [];
  s.complaints = [];
  s.support = [];
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); updateWallet(); }

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2600);
}

function updateWallet() { $('#balance').textContent = fmt(state.balance); }

function setView(v) {
  view = v;
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function render() {
  const app = $('#app');
  const ae = document.activeElement;
  const focusFilter = ae && ae.dataset ? ae.dataset.filter : null;
  const caret = ae && ae.selectionStart;
  if (view === 'home') app.innerHTML = homeView();
  if (view === 'sell') app.innerHTML = sellView();
  if (view === 'orders') app.innerHTML = ordersView();
  if (view === 'purchases') app.innerHTML = purchasesView();
  if (view === 'support') app.innerHTML = supportView();
  if (view === 'admin') app.innerHTML = adminView();
  if (focusFilter) {
    const el = document.querySelector(`[data-filter="${focusFilter}"]`);
    if (el) {
      el.focus();
      if (el.setSelectionRange && caret != null) el.setSelectionRange(caret, caret);
    }
  }
  renderSupportChat();
  animateCounters();
}

/* ---------------- الرئيسية ---------------- */

function homeView() {
  const approved = state.listings.filter((l) => l.status === 'approved');
  const total = approved.reduce((a, l) => a + l.followers, 0);
  const sold = state.orders.filter((o) => o.status === 'completed').length;

  let list = approved.filter((l) => {
    if (filters.niche && l.niche !== filters.niche) return false;
    if (filters.onlyWish && !state.wishlist.includes(l.id)) return false;
    if (filters.q && !(`${l.handle} ${l.displayName || ''} ${l.niche}`).toLowerCase().includes(filters.q.trim().toLowerCase())) return false;
    if (filters.country && l.country !== filters.country) return false;
    if (filters.fRange) {
      const [a, b] = filters.fRange.split('-').map((x) => (x === '' ? Infinity : Number(x)));
      if (l.followers < a || l.followers > b) return false;
    }
    if (filters.minF && l.followers < Number(filters.minF)) return false;
    if (filters.maxP && l.price > Number(filters.maxP)) return false;
    return true;
  });
  list.sort((a, b) => {
    if (filters.sort === 'price-asc') return a.price - b.price;
    if (filters.sort === 'price-desc') return b.price - a.price;
    if (filters.sort === 'engagement') return b.engagement - a.engagement;
    return b.followers - a.followers;
  });

  const opt = (arr, cur) => arr.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');

  return `
  <section class="hero">
    <div class="hero-glow"></div>
    <p class="eyebrow">سوق موثوق · ضمان مالي · ملكية مؤكدة</p>
    <h1 class="hero-title">اشترِ حساب تيك توك <span class="shine">بثقة وأمان</span></h1>
    <p class="subtitle">كل مبلغ يبقى محجوز حتى تتأكد من دخول الحساب ونقل الملكية.</p>
    <div class="hero-stats">
      <div class="hstat"><b data-count="${approved.length}">0</b><small>حساب معروض</small></div>
      <div class="hstat"><b data-count="${Math.round(total / 1000)}">0</b><small>ألف متابع إجمالاً</small></div>
      <div class="hstat"><b data-count="${sold}">0</b><small>صفقة مكتملة</small></div>
    </div>
  </section>

  <div class="filters">
    <div><label>بحث</label><input data-filter="q" value="${esc(filters.q)}" placeholder="اسم الحساب أو النيش..." /></div>
    <div><label>المفضلة</label><button class="btn ${filters.onlyWish ? 'primary' : ''}" data-action="toggle-wish-filter" style="width:100%">${filters.onlyWish ? '♥ المفضلة فقط' : '♡ عرض الكل'}</button></div>
    <div><label>النيش</label><select data-filter="niche"><option value="">الكل</option>${opt(NICHES, filters.niche)}</select></div>
    <div><label>الدولة</label><select data-filter="country"><option value="">الكل</option>${opt(COUNTRIES, filters.country)}</select></div>
    <div><label>نطاق المتابعين</label><select data-filter="fRange">${RANGES.map((r) => `<option value="${r.v}" ${filters.fRange === r.v ? 'selected' : ''}>${r.t}</option>`).join('')}</select></div>
    <div><label>أقل عدد متابعين</label><input type="number" data-filter="minF" value="${esc(filters.minF)}" placeholder="0" /></div>
    <div><label>أقصى سعر ($)</label><input type="number" data-filter="maxP" value="${esc(filters.maxP)}" placeholder="بدون حد" /></div>
    <div><label>ترتيب حسب</label>
      <select data-filter="sort">
        <option value="followers" ${filters.sort === 'followers' ? 'selected' : ''}>المتابعين</option>
        <option value="engagement" ${filters.sort === 'engagement' ? 'selected' : ''}>التفاعل</option>
        <option value="price-asc" ${filters.sort === 'price-asc' ? 'selected' : ''}>السعر: الأقل</option>
        <option value="price-desc" ${filters.sort === 'price-desc' ? 'selected' : ''}>السعر: الأعلى</option>
      </select>
    </div>
  </div>

  ${list.length ? `<div class="grid">${list.map(card).join('')}</div>` : `<div class="empty">ما في حسابات تطابق الفلتر الحالي.</div>`}
  ${compare.length >= 2 ? cmpBar() : ''}
  `;
}

function card(l) {
  const eng = Number(l.engagement).toFixed(1);
  return `
  <article class="card" style="animation-delay:${Math.random() * 0.2}s">
    <button class="wish ${state.wishlist.includes(l.id) ? 'on' : ''}" data-action="wish" data-id="${l.id}" title="المفضلة">♥</button>
    <div class="card-top">
      <div class="avatar">${esc(l.handle.replace('@', '').charAt(0).toUpperCase())}</div>
      <div>
        <div class="handle">${esc(l.handle)}${l.verified ? '<span class="badge">ملكية مؤكدة ✓</span>' : ''}</div>
        <div class="niche">${esc(l.displayName || l.niche)} · ${esc(l.country)} · ${l.ageMonths} شهر</div>
        <div class="tags"><span class="badge muted">بيانات البائع</span>${l.level ? `<span class="badge muted">${esc(l.level)}</span>` : ''}${l.linkType && l.linkType !== 'لا يوجد' ? `<span class="badge">رابط: ${esc(l.linkType)}</span>` : ''}${l.coins ? `<span class="badge">${fmt(l.coins)} كوينز</span>` : ''}</div>
      </div>
    </div>
    <div class="stats">
      <div class="stat"><b>${fmtK(l.followers)}</b><small>متابع</small></div>
      <div class="stat"><b>${fmtK(l.avgViews)}</b><small>متوسط مشاهدات</small></div>
      <div class="stat"><b>${eng}%</b><small>تفاعل</small></div>
    </div>
    ${l.bio ? `<p class="bio">${esc(l.bio)}</p>` : ''}
    <div class="row between">
      <div class="price">$${fmt(l.price)}<small class="per">$${(l.price / (l.followers / 1000)).toFixed(2)} لكل 1K متابع</small></div>
      <label class="cmp"><input type="checkbox" data-action="cmp" data-id="${l.id}" ${compare.includes(l.id) ? 'checked' : ''} /> قارن</label>
      <button class="btn primary small" data-action="open" data-id="${l.id}">التفاصيل</button>
    </div>
  </article>`;
}

/* ---------------- تفاصيل الحساب + الشراء ---------------- */

function openListing(id) {
  const l = state.listings.find((x) => x.id === id);
  if (!l) return;
  const mine = l.seller === ME;
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'modal';
  modal.innerHTML = `
    <div class="modal-box">
      <button class="close" data-action="close-modal">✕</button>
      <div class="avatar big">${esc(l.handle.replace('@', '').charAt(0).toUpperCase())}</div>
      <h2>${esc(l.handle)} ${l.verified ? '<span class="badge">ملكية مؤكدة ✓</span>' : ''}</h2>
      <p class="niche">${esc(l.niche)} · ${esc(l.country)} · عمر الحساب ${l.ageMonths} شهر</p>
      ${l.displayName ? `<p class="dname">${esc(l.displayName)}</p>` : ''}
      ${l.bio ? `<p class="bio big-bio">${esc(l.bio)}</p>` : ''}
      <div class="detail-list">
        <div><span>اللفل</span><b>${esc(l.level || '-')}</b></div>
        <div><span>الرابط الخارجي</span><b>${esc(l.linkType || 'لا يوجد')}${l.link ? ' · ' + esc(l.link) : ''}</b></div>
        <div><span>طريقة التسليم</span><b>${esc(l.delivery || '-')}</b></div>
        <div><span>الكوينز</span><b>${l.coins ? fmt(l.coins) : '-'}</b></div>
      </div>
      <div class="stats big-stats">
        <div class="stat"><b>${fmt(l.followers)}</b><small>متابع</small></div>
        <div class="stat"><b>${fmt(l.avgViews)}</b><small>متوسط المشاهدات</small></div>
        <div class="stat"><b>${Number(l.engagement).toFixed(1)}%</b><small>معدل التفاعل</small></div>
      </div>
      <div class="price big">$${fmt(l.price)}</div>
      <div class="escrow-note">🔒 المبلغ يبقى محجوز لحد ما تتأكد من نقل الحساب. لو ما وصلك، تقدر تفتح نزاع.</div>
      <div class="row">
        ${mine
          ? `<span class="badge muted">هذا حسابك</span>`
          : `<button class="btn primary" data-action="buy" data-id="${l.id}">اشترِ الآن بالضمان</button>`}
        <button class="btn" data-action="close-modal">إغلاق</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add('show'));
}

function closeModal() {
  const m = $('#modal');
  if (!m) return;
  m.classList.remove('show');
  setTimeout(() => m.remove(), 250);
}

function buy(id) {
  const l = state.listings.find((x) => x.id === id);
  if (!l) return;
  if (l.seller === ME) return toast('ما تقدر تشتري حسابك');
  if (state.balance < l.price) return toast('الرصيد غير كافي، اشحن محفظتك أولاً');
  state.balance -= l.price;
  state.listings = state.listings.map((x) => (x.id === id ? { ...x, status: 'sold' } : x));
  state.orders.push({
    id: uid('o'), listingId: id, handle: l.handle, price: l.price,
    buyer: ME, seller: l.seller, status: 'held', createdAt: Date.now()
  });
  state.messages[state.orders.at(-1).id] = [];
  save();
  closeModal();
  toast('تم الدفع وحُجز المبلغ بالضمان ✓');
  confetti();
  setView('orders');
}

/* ---------------- بيع حساب ---------------- */

function sellView() {
  const steps = ['بيانات الحساب', 'تحقق الملكية', 'المراجعة'];
  const stepsHtml = steps.map((s, i) => {
    const n = i + 1;
    const cls = n < sellStep ? 'done' : n === sellStep ? 'current' : '';
    return `<div class="step ${cls}">${n}. ${s}</div>`;
  }).join('');

  let body = '';
  if (sellStep === 1) {
    body = `
    <form id="sellForm" class="form-grid">
      <div><label>اسم الحساب (Username)</label><input name="handle" required placeholder="@username" /></div>
      <div><label>اسم العرض (Display Name)</label><input name="displayName" required /></div>
      <div><label>رابط صورة الحساب</label><input name="avatar" placeholder="https://..." /></div>
      <div class="full"><label>البايو (الوصف)</label><textarea name="bio" rows="3" maxlength="150" placeholder="انسخ البايو كما هو"></textarea></div>
      <div><label>اللفل (حسب ما تشوفه)</label><select name="level"><option>مبتدئ</option><option>متوسط</option><option>متقدم</option><option>محترف</option></select></div>
      <div><label>نوع الرابط الخارجي</label><select name="linkType"><option>لا يوجد</option><option>موقع</option><option>متجر</option><option>يوتيوب</option><option>انستغرام</option><option>أخرى</option></select></div>
      <div><label>الرابط الخارجي (إن وجد)</label><input name="link" placeholder="https://..." /></div>
      <div><label>طريقة التسليم</label><select name="delivery"><option>تغيير الإيميل والباسورد</option><option>تغيير رقم الهاتف</option><option>نقل عبر التطبيق</option></select></div>
      <div><label>الكوينز (إن وجدت)</label><input name="coins" type="number" min="0" value="0" /></div>
      <div class="full"><label>رابط لقطة شاشة إحصائيات الحساب (للتحقق)</label><input name="proof" placeholder="https://..." /></div>
      <p class="niche full">⚠️ هذي بيانات يدخلها البائع، والإدارة تراجعها قبل النشر.</p>
      <div><label>النيش</label><select name="niche">${NICHES.map((n) => `<option>${n}</option>`).join('')}</select></div>
      <div><label>الدولة</label><select name="country">${COUNTRIES.map((c) => `<option>${c}</option>`).join('')}</select></div>
      <div><label>عدد المتابعين</label><input name="followers" type="number" min="0" required /></div>
      <div><label>متوسط المشاهدات</label><input name="avgViews" type="number" min="0" required /></div>
      <div><label>معدل التفاعل %</label><input name="engagement" type="number" step="0.1" min="0" required /></div>
      <div><label>عمر الحساب (شهور)</label><input name="ageMonths" type="number" min="0" required /></div>
      <div><label>السعر ($)</label><input name="price" type="number" min="1" required /></div>
      <div class="full"><button class="btn primary" type="submit">التالي ←</button></div>
    </form>`;
  } else if (sellStep === 2) {
    const code = sellDraft.code;
    body = `
    <p>حط هذا الكود في البايو (الوصف) لحسابك على تيك توك، ثم أكّد:</p>
    <div class="code-box">${code}</div>
    <label class="check"><input type="checkbox" id="codeDone" /> حطيت الكود في البايو</label>
    <div class="row"><button class="btn" data-action="sell-back">رجوع</button>
      <button class="btn primary" data-action="sell-verify">تحقق وأرسل للمراجعة</button></div>`;
  } else {
    body = `
    <p>تم إرسال الحساب للمراجعة. الأدمن يتحقق من الكود ومن الإحصائيات، وبعدها يظهر الحساب في السوق.</p>
    <button class="btn primary" data-action="sell-new">أضف حساب ثاني</button>`;
  }

  return `
  <h1>بيع حسابك</h1>
  <p class="subtitle">ثلاث خطوات بسيطة، والحساب يمر بمراجعة قبل النشر.</p>
  <div class="panel">
    <div class="steps">${stepsHtml}</div>
    ${body}
  </div>`;
}

function submitSellForm(form) {
  const f = new FormData(form);
  sellDraft = {
    handle: String(f.get('handle')).startsWith('@') ? String(f.get('handle')) : '@' + f.get('handle'),
    niche: f.get('niche'),
    displayName: String(f.get('displayName') || ''),
    avatar: String(f.get('avatar') || ''),
    bio: String(f.get('bio') || ''),
    level: f.get('level'),
    linkType: f.get('linkType'),
    link: String(f.get('link') || ''),
    delivery: f.get('delivery'),
    coins: Number(f.get('coins') || 0),
    proof: String(f.get('proof') || ''),
    country: f.get('country'),
    followers: Number(f.get('followers')),
    avgViews: Number(f.get('avgViews')),
    engagement: Number(f.get('engagement')),
    ageMonths: Number(f.get('ageMonths')),
    price: Number(f.get('price')),
    code: 'TK-' + Math.random().toString(36).slice(2, 8).toUpperCase()
  };
  sellStep = 2;
  render();
}

function verifySell() {
  if (!$('#codeDone') || !$('#codeDone').checked) return toast('لازم تحط الكود بالبايو أول');
  const d = sellDraft;
  state.listings.push({
    ...d, id: uid('l'), handle: d.handle, niche: d.niche, country: d.country, followers: d.followers,
    avgViews: d.avgViews, engagement: d.engagement, ageMonths: d.ageMonths, price: d.price,
    status: 'pending', seller: ME, verified: false, code: d.code, createdAt: Date.now()
  });
  save();
  sellStep = 3;
  render();
  toast('تم الإرسال للمراجعة ✓');
}

/* ---------------- طلباتي والمحادثة والنزاعات ---------------- */

const STATUS_LABEL = {
  held: 'محجوز بالضمان', delivered: 'تم التسليم', completed: 'مكتمل', disputed: 'نزاع مفتوح',
  refunded: 'تم الاسترجاع للمشتري', released: 'أُطلق للبائع'
};
const STATUS_CLASS = { held: 'muted', delivered: '', completed: 'ok', disputed: 'bad', refunded: 'bad', released: 'ok' };

function ordersView() {
  const mine = state.orders.filter((o) => o.buyer === ME || o.seller === ME);
  if (!mine.length) return `<h1>طلباتي</h1><p class="subtitle">ما عندك طلبات بعد.</p><div class="empty">اشترِ حساب من الرئيسية وراح يظهر هنا.</div>`;
  return `<h1>طلباتي</h1><p class="subtitle">تابع كل صفقة من الدفع لحد الإطلاق.</p>
    ${mine.map(orderCard).join('')}`;
}

function orderCard(o) {
  const isBuyer = o.buyer === ME;
  const order = ['held', 'delivered', 'completed'];
  const idx = o.status === 'disputed' || o.status === 'refunded' ? -1 : order.indexOf(o.status);
  const steps = ['دفع وحجز', 'تسليم الحساب', 'تأكيد الاستلام'].map((s, i) => {
    const cls = i < idx + 1 ? 'done' : i === idx + 1 ? 'current' : '';
    return `<div class="step ${cls}">${s}</div>`;
  }).join('');

  let actions = '';
  if (o.status === 'held' && !isBuyer) actions += `<button class="btn small primary" data-action="deliver" data-id="${o.id}">سلّمت الحساب</button>`;
  if (o.status === 'delivered' && isBuyer) actions += `<button class="btn small primary" data-action="confirm" data-id="${o.id}">استلمت الحساب وأكّدت</button>`;
  if ((o.status === 'held' || o.status === 'delivered') && isBuyer) actions += `<button class="btn small danger" data-action="dispute" data-id="${o.id}">فتح نزاع</button>`;

  const msgs = (state.messages[o.id] || []).map((m) =>
    `<div class="msg ${m.warn ? 'warn' : m.from === ME ? 'me' : 'other'}">${esc(m.text)}</div>`).join('') || '<div class="empty">ابدأ المحادثة (ممنوع مشاركة الأرقام والروابط)</div>';

  return `
  <div class="panel">
    <div class="row between">
      <div><b class="handle small">${esc(o.handle)}</b> <span class="badge">${isBuyer ? 'أنت المشتري' : 'أنت البائع'}</span></div>
      <span class="badge ${STATUS_CLASS[o.status] || ''}">${STATUS_LABEL[o.status]}</span>
    </div>
    <div class="steps">${o.status === 'disputed' || o.status === 'refunded' ? '' : steps}</div>
    <p class="niche">المبلغ: $${fmt(o.price)} ${isBuyer ? '' : `· صافي بعد العمولة: $${fmt(o.price * (1 - state.commission))}`}</p>
    <div class="row">${actions}</div>
    <h3 class="sub-h">المحادثة</h3>
    <div class="chat">${msgs}</div>
    <div class="row">
      <input data-chat="${o.id}" placeholder="اكتب رسالة..." />
      <button class="btn small" data-action="send" data-id="${o.id}">إرسال</button>
    </div>
  </div>`;
}

function sendMessage(orderId, text) {
  text = text.trim();
  if (!text) return;
  const list = (state.messages[orderId] = state.messages[orderId] || []);
  if (BLOCK_RE.test(text)) {
    list.push({ from: 'system', warn: true, text: 'تم حجب الرسالة: مشاركة الأرقام أو الروابط ممنوعة داخل المنصة لحماية الضمان.' });
  } else {
    list.push({ from: ME, text });
  }
  save();
  render();
}

function deliver(id) {
  state.orders = state.orders.map((o) => (o.id === id && o.status === 'held' ? { ...o, status: 'delivered' } : o));
  save(); render(); toast('تم تسجيل التسليم، بانتظار تأكيد المشتري');
}

function confirmOrder(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o || o.status !== 'delivered') return;
  const net = o.price * (1 - state.commission);
  if (o.seller === ME) state.earnings += net;
  else state.balance += 0; // المبلغ يُطلق للبائع (محاكاة)
  o.status = 'completed';
  save(); render(); toast('تم الإطلاق للبائع بعد خصم العمولة ✓'); confetti();
}

function openDispute(id) {
  const reason = prompt('اكتب سبب النزاع باختصار:');
  if (!reason) return;
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  o.status = 'disputed';
  state.disputes.push({ id: uid('d'), orderId: id, reason: reason.slice(0, 300), status: 'open', createdAt: Date.now() });
  save(); render(); toast('تم فتح النزاع، الأدمن راح يراجعه');
}

/* ---------------- الأدمن ---------------- */

function adminView() {
  const pending = state.listings.filter((l) => l.status === 'pending');
  const openDisputes = state.disputes.filter((d) => d.status === 'open');
  return `
  <h1>لوحة الأدمن</h1>
  <p class="subtitle">مراجعة الحسابات والنزاعات والعمولة. (نسخة تجريبية: أي أحد يشوف هذي الصفحة)</p>
  ${adminSupportPanels()}

  <div class="panel">
    <h2>الحسابات بانتظار المراجعة (${pending.length})</h2>
    ${pending.length ? `<table><thead><tr><th>الحساب</th><th>المتابعين</th><th>السعر</th><th>الكود</th><th></th></tr></thead><tbody>
      ${pending.map((l) => `<tr>
        <td>${esc(l.handle)}</td><td>${fmt(l.followers)}</td><td>$${fmt(l.price)}</td>
        <td>
          <code>${esc(l.code || '-')}</code><br />
          ${l.proof ? `<a href="${esc(l.proof)}" target="_blank" rel="noopener">لقطة الإحصائيات ↗</a>` : '<span class="niche">ما أرفق لقطة</span>'}
          <label class="check"><input type="checkbox" data-chk="${l.id}" /> الكود موجود بالبايو</label>
          <label class="check"><input type="checkbox" data-chk="${l.id}" /> الإحصائيات مطابقة للقطة</label>
          <label class="check"><input type="checkbox" data-chk="${l.id}" /> اليوزر والاسم صحيحين</label>
        </td>
        <td class="row">
          <button class="btn small primary" data-action="approve" data-id="${l.id}">موافقة</button>
          <button class="btn small danger" data-action="reject" data-id="${l.id}">رفض</button>
        </td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">ما في طلبات معلقة</div>'}
  </div>

  <div class="panel">
    <h2>النزاعات المفتوحة (${openDisputes.length})</h2>
    ${openDisputes.length ? openDisputes.map((d) => {
      const o = state.orders.find((x) => x.id === d.orderId);
      return `<div class="dispute">
        <div><b>${esc(o?.handle || '')}</b> · $${fmt(o?.price || 0)}</div>
        <p class="niche">السبب: ${esc(d.reason)}</p>
        <div class="row">
          <button class="btn small primary" data-action="resolve" data-mode="release" data-id="${d.id}">أطلق للبائع</button>
          <button class="btn small danger" data-action="resolve" data-mode="refund" data-id="${d.id}">استرجع للمشتري</button>
        </div></div>`;
    }).join('') : '<div class="empty">ما في نزاعات</div>'}
  </div>

  <div class="panel">
    <h2>الإعدادات</h2>
    <div class="row">
      <div style="flex:1"><label>العمولة الحالية (%)</label>
        <input id="commissionInput" type="number" step="0.5" min="0" max="30" value="${(state.commission * 100).toFixed(1)}" /></div>
      <button class="btn primary" data-action="save-commission">حفظ</button>
    </div>
    <div class="row" style="margin-top:14px">
      <button class="btn" data-action="deposit">شحن محفظتي $100 (تجريبي)</button>
      <button class="btn danger" data-action="reset">إعادة ضبط البيانات</button>
    </div>
  </div>`;
}

function approve(id) {
  state.listings = state.listings.map((l) => (l.id === id ? { ...l, status: 'approved', verified: true } : l));
  save(); render(); toast('تمت الموافقة وظهر الحساب بالسوق');
}
function reject(id) {
  state.listings = state.listings.map((l) => (l.id === id ? { ...l, status: 'rejected' } : l));
  save(); render(); toast('تم رفض الحساب');
}
function resolve(id, mode) {
  const d = state.disputes.find((x) => x.id === id);
  if (!d) return;
  const o = state.orders.find((x) => x.id === d.orderId);
  if (!o) return;
  if (mode === 'refund') {
    if (o.buyer === ME) state.balance += o.price;
    o.status = 'refunded';
  } else {
    if (o.seller === ME) state.earnings += o.price * (1 - state.commission);
    o.status = 'released';
  }
  d.status = 'closed';
  save(); render(); toast('تم حل النزاع');
}

/* ---------------- عدّادات متحركة ---------------- */

function animateCounters() {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const dur = 1100;
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/* ---------------- الشكاوي والدعم ---------------- */

const OWNER = (window.APP_CONFIG && window.APP_CONFIG.OWNER_TELEGRAM) || 'ccr_n';
const ENDPOINT = (window.APP_CONFIG && window.APP_CONFIG.FORWARD_ENDPOINT) || '';

// يحوّل النص للمالك: إذا فيه خادم يرسله مباشرة، وإلا ينسخ النص ويفتح محادثة المالك
async function forwardToOwner(kind, text) {
  if (ENDPOINT) {
    try {
      const r = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ kind, text })
      });
      if (r.ok) return 'sent';
    } catch (e) { /* ننتقل للطريقة اليدوية */ }
  }
  if (kind === 'support') return 'local';
  try { await navigator.clipboard.writeText(text); } catch (e) { /* بعض المتصفحات تمنع النسخ */ }
  window.open(`https://t.me/${OWNER}`, '_blank', 'noopener');
  return 'manual';
}

function complaintText(c) {
  return `🚨 شكوى جديدة\nالنوع: ${c.type}\nالحساب أو الطلب: ${c.ref}\nالتفاصيل: ${c.msg}\nالوقت: ${new Date(c.createdAt).toLocaleString('ar-IQ')}`;
}

function submitComplaint(form) {
  const f = new FormData(form);
  const c = {
    id: uid('c'),
    type: f.get('type'),
    ref: String(f.get('ref') || '-').trim(),
    msg: String(f.get('msg') || '').trim(),
    status: 'جديدة',
    createdAt: Date.now()
  };
  if (c.msg.length < 10) return toast('اكتب تفاصيل الشكوى (10 أحرف على الأقل)');
  state.complaints.unshift(c);
  save();
  forwardToOwner('complaint', complaintText(c)).then((how) => {
    toast(how === 'sent'
      ? 'تم تحويل الشكوى للمالك ✓'
      : `انتسخت الشكوى، الصقها بمحادثة t.me/${OWNER}`);
  });
  render();
}

function sendSupport(text) {
  text = text.trim();
  if (!text) return;
  const ts = Date.now();
  state.support.push({ from: 'user', text, ts });
  state.support.push({
    from: 'system',
    text: 'تم استلام رسالتك، جاري التحويل إلى أحد مشرفين الموقع، يرجى الانتظار...',
    ts: ts + 1
  });
  save();
  forwardToOwner('support', text);
  render();
}

function adminReply(text) {
  text = text.trim();
  if (!text) return;
  state.support.push({ from: 'admin', text, ts: Date.now() });
  save();
  render();
  toast('تم إرسال الرد للزبون');
}

function supportBubbles() {
  if (!state.support.length) return '<div class="empty">اكتب سؤالك وراح يتحول لأحد المشرفين.</div>';
  return state.support.map((m) => {
    if (m.from === 'user') return `<div class="msg me">${esc(m.text)}</div>`;
    if (m.from === 'admin') return `<div class="msg other admin"><b>مشرف:</b> ${esc(m.text)}</div>`;
    return `<div class="msg sys">${esc(m.text)}</div>`;
  }).join('');
}

function renderSupportChat() {
  const box = document.getElementById('supportChat');
  if (!box || !state) return;
  box.innerHTML = supportBubbles();
  box.scrollTop = box.scrollHeight;
}

function supportView() {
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
        ${state.complaints.length
          ? state.complaints.map((c) => `
            <div class="dispute">
              <div><b>${esc(c.type)}</b> <span class="badge ${c.status === 'تم الحل' ? 'ok' : 'muted'}">${esc(c.status)}</span></div>
              <p class="niche">${esc(c.ref)} · ${new Date(c.createdAt).toLocaleDateString('ar-IQ')}</p>
              <p>${esc(c.msg)}</p>
            </div>`).join('')
          : '<div class="empty">ما عندك شكاوى.</div>'}
      </div>
    </div>`;
}

function adminSupportPanels() {
  const open = state.complaints.filter((c) => c.status !== 'تم الحل').length;
  return `
  <div class="panel">
    <h2>الشكاوي (${open} مفتوحة)</h2>
    ${state.complaints.length
      ? state.complaints.map((c) => `
        <div class="dispute">
          <div><b>${esc(c.type)}</b> · ${esc(c.ref)} <span class="badge ${c.status === 'تم الحل' ? 'ok' : 'muted'}">${esc(c.status)}</span></div>
          <p>${esc(c.msg)}</p>
          ${c.status === 'تم الحل' ? '' : `<button class="btn small primary" data-action="resolve-complaint" data-id="${c.id}">تم الحل</button>`}
        </div>`).join('')
      : '<div class="empty">ما في شكاوى</div>'}
  </div>
  <div class="panel">
    <h2>محادثة الدعم</h2>
    <div class="chat">${supportBubbles()}</div>
    <div class="row">
      <input data-reply placeholder="رد على الزبون..." />
      <button class="btn small primary" data-action="admin-reply">إرسال الرد</button>
    </div>
  </div>`;
}

/* ---------------- المفضلة والمقارنة ---------------- */

function toggleWish(id) {
  const i = state.wishlist.indexOf(id);
  if (i > -1) {
    state.wishlist.splice(i, 1);
    toast('أُزيل من المفضلة');
  } else {
    state.wishlist.push(id);
    toast('♥ أُضيف للمفضلة');
  }
  save();
  render();
}

function toggleCompare(id, checked) {
  if (checked && !compare.includes(id)) {
    if (compare.length >= 3) {
      toast('تقدر تقارن 3 حسابات بس');
      return render();
    }
    compare.push(id);
  } else {
    compare = compare.filter((x) => x !== id);
  }
  render();
}

function cmpBar() {
  return `<div class="cmp-bar">
    <span>تقارن ${compare.length} حسابات</span>
    <button class="btn small primary" data-action="show-compare">عرض المقارنة</button>
    <button class="btn small" data-action="clear-compare">مسح</button>
  </div>`;
}

function openCompare() {
  const items = state.listings.filter((l) => compare.includes(l.id));
  if (items.length < 2) return toast('اختر حسابين على الأقل');
  const maxF = Math.max(...items.map((x) => x.followers));
  const minP = Math.min(...items.map((x) => x.price));
  const row = (label, fn) => `<tr><th>${label}</th>${items.map((l) => `<td>${fn(l)}</td>`).join('')}</tr>`;
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = 'modal';
  modal.innerHTML = `
    <div class="modal-box wide">
      <button class="close" data-action="close-modal">✕</button>
      <h2>مقارنة الحسابات</h2>
      <div class="table-wrap">
        <table class="compare">
          <thead><tr><th></th>${items.map((l) => `<th>${esc(l.handle)}</th>`).join('')}</tr></thead>
          <tbody>
            ${row('المتابعين', (l) => fmt(l.followers) + (l.followers === maxF ? ' <span class="best">الأعلى</span>' : ''))}
            ${row('متوسط المشاهدات', (l) => fmt(l.avgViews))}
            ${row('التفاعل', (l) => Number(l.engagement).toFixed(1) + '%')}
            ${row('السعر', (l) => '$' + fmt(l.price) + (l.price === minP ? ' <span class="best">الأرخص</span>' : ''))}
            ${row('سعر كل 1K متابع', (l) => '$' + (l.price / (l.followers / 1000)).toFixed(2))}
            ${row('عمر الحساب', (l) => l.ageMonths + ' شهر')}
            ${row('اللفل', (l) => esc(l.level || '-'))}
            ${row('الكوينز', (l) => (l.coins ? fmt(l.coins) : '-'))}
            ${row('الدولة', (l) => esc(l.country))}
          </tbody>
        </table>
      </div>
    </div>`;
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add('show'));
}

/* ---------------- مشترياتي ---------------- */

function purchasesView() {
  const mine = state.orders.filter((o) => o.buyer === ME);
  if (!mine.length) {
    return `<h1>مشترياتي</h1><p class="subtitle">ما اشتريت أي حساب بعد.</p>
      <div class="empty">اكتشف الحسابات من الرئيسية، وأول شراء راح يطلع هنا مع شهادة الملكية.</div>`;
  }
  const spent = mine.reduce((a, o) => a + o.price, 0);
  const done = mine.filter((o) => o.status === 'completed').length;
  return `
    <h1>مشترياتي</h1>
    <p class="subtitle">كل حساب اشتريته، مع حالة الضمان وشهادة الملكية.</p>
    <div class="hero-stats">
      <div class="hstat"><b data-count="${mine.length}">0</b><small>حساب مشترى</small></div>
      <div class="hstat"><b data-count="${done}">0</b><small>صفقة مكتملة</small></div>
      <div class="hstat"><b data-count="${Math.round(spent)}">0</b><small>إجمالي الإنفاق ($)</small></div>
    </div>
    <div class="purchases">${mine.map(purchaseCard).join('')}</div>`;
}

function purchaseCard(o) {
  const done = o.status === 'completed';
  const date = new Date(o.createdAt).toLocaleDateString('ar-IQ');
  const note = o.status === 'delivered'
    ? 'البائع سلّم الحساب، أكّد الاستلام لإطلاق المبلغ.'
    : o.status === 'held'
      ? 'المبلغ محجوز بالضمان لحد التسليم والتأكيد.'
      : '';
  return `
    <article class="cert ${done ? 'gold' : ''}">
      <div class="cert-head">
        <span class="badge ${STATUS_CLASS[o.status] || ''}">${STATUS_LABEL[o.status]}</span>
        <span class="niche">${date}</span>
      </div>
      <div class="avatar big">${esc(o.handle.replace('@', '').charAt(0).toUpperCase())}</div>
      <h2 class="cert-title">${esc(o.handle)}</h2>
      <div class="detail-list">
        <div><span>المبلغ</span><b>$${fmt(o.price)}</b></div>
        <div><span>رقم الطلب</span><b>${esc(o.id.slice(-8).toUpperCase())}</b></div>
        <div><span>طريقة الدفع</span><b>رصيد المحفظة</b></div>
        <div><span>الحالة</span><b>${STATUS_LABEL[o.status]}</b></div>
      </div>
      ${done ? '<div class="cert-seal">✦ شهادة ملكية مؤكدة ✦</div>' : note ? `<p class="escrow-note">${note}</p>` : ''}
      <div class="row">
        ${o.status === 'delivered' ? `<button class="btn primary small" data-action="confirm" data-id="${o.id}">أكّد الاستلام</button>` : ''}
        ${o.status === 'held' || o.status === 'delivered' ? `<button class="btn small danger" data-action="dispute" data-id="${o.id}">فتح نزاع</button>` : ''}
      </div>
    </article>`;
}

/* ---------------- احتفال ---------------- */

function confetti() {
  const colors = ['#c9a227', '#e8d28a', '#fff6d1', '#8c6d14'];
  for (let i = 0; i < 90; i++) {
    const p = document.createElement('i');
    p.className = 'confetto';
    p.style.left = Math.random() * 100 + 'vw';
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = 1.8 + Math.random() * 1.6 + 's';
    p.style.animationDelay = Math.random() * 0.4 + 's';
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 3800);
  }
}

/* ---------------- الأحداث ---------------- */

document.addEventListener('click', (e) => {
  const navBtn = e.target.closest('.nav-btn');
  if (navBtn) return setView(navBtn.dataset.view);

  const el = e.target.closest('[data-action]');
  if (!el) {
    if (e.target.classList.contains('modal')) closeModal();
    return;
  }
  const { action, id, mode } = el.dataset;
  switch (action) {
    case 'toggle-support':
      document.getElementById('supportPanel').classList.toggle('open');
      return renderSupportChat();
    case 'resolve-complaint':
      state.complaints = state.complaints.map((c) => (c.id === id ? { ...c, status: 'تم الحل' } : c));
      save(); return render();
    case 'admin-reply': {
      const input = document.querySelector('[data-reply]');
      if (input) adminReply(input.value);
      return;
    }
    case 'wish': return toggleWish(id);
    case 'cmp': return toggleCompare(id, el.checked);
    case 'show-compare': return openCompare();
    case 'clear-compare': compare = []; return render();
    case 'toggle-wish-filter': filters.onlyWish = !filters.onlyWish; return render();
    case 'open': return openListing(id);
    case 'close-modal': return closeModal();
    case 'buy': return buy(id);
    case 'sell-back': sellStep = 1; return render();
    case 'sell-verify': return verifySell();
    case 'sell-new': sellStep = 1; sellDraft = null; return render();
    case 'deliver': return deliver(id);
    case 'confirm': return confirmOrder(id);
    case 'dispute': return openDispute(id);
    case 'send': {
      const input = document.querySelector(`[data-chat="${id}"]`);
      if (input) sendMessage(id, input.value);
      return;
    }
    case 'approve': {
      const boxes = document.querySelectorAll(`[data-chk="${id}"]`);
      if (!boxes.length || ![...boxes].every((b) => b.checked)) return toast('أكّد كل نقاط التحقق قبل الموافقة');
      return approve(id);
    }
    case 'reject': return reject(id);
    case 'resolve': return resolve(id, mode);
    case 'save-commission': {
      const v = Number($('#commissionInput').value);
      if (isNaN(v) || v < 0 || v > 30) return toast('العمولة لازم تكون بين 0 و 30');
      state.commission = v / 100; save(); toast('تم حفظ العمولة');
      return render();
    }
    case 'deposit': state.balance += 100; save(); return toast('تم شحن $100 (تجريبي)');
    case 'reset':
      if (confirm('تبي تمسح كل البيانات التجريبية؟')) {
        state = seed(); state.wishlist = []; state.complaints = []; state.support = []; compare = []; save(); render(); toast('تمت إعادة الضبط');
      }
      return;
  }
});

document.addEventListener('submit', (e) => {
  if (e.target.id === 'sellForm') {
    e.preventDefault();
    submitSellForm(e.target);
  } else if (e.target.id === 'complaintForm') {
    e.preventDefault();
    submitComplaint(e.target);
  } else if (e.target.id === 'supportForm') {
    e.preventDefault();
    const input = e.target.querySelector('input[name="msg"]');
    sendSupport(input.value);
    input.value = '';
  }
});

document.addEventListener('change', (e) => {
  const f = e.target.dataset.filter;
  if (!f) return;
  filters[f] = e.target.value;
  if (f === 'sort' || f === 'niche' || f === 'country' || f === 'fRange') render();
});

document.addEventListener('input', (e) => {
  const f = e.target.dataset.filter;
  if (f === 'minF' || f === 'maxP' || f === 'q') {
    filters[f] = e.target.value;
    clearTimeout(document._fT);
    document._fT = setTimeout(render, 300);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset.chat) {
    sendMessage(e.target.dataset.chat, e.target.value);
  }
  if (e.key === 'Escape') closeModal();
});

// حفظ الحالة قبل إغلاق الصفحة وتحديث الرصيد
window.addEventListener('beforeunload', save);

// تسجيل Service Worker لعمل التطبيق كـ PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

updateWallet();
render();
