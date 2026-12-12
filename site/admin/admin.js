/* Qalaa admin (qalaa.org/admin). The owner tool, on the website, for the Qalaa team only (owners and support).
   Sign in = Qalaa account email + password + a 6-digit code from an authenticator app (two-step is a must).
   This page holds no secrets: every action is a Supabase function that checks, on the server, that the caller is
   on the team AND signed in with two-step (supabase/qalaa-1.0.22.sql). Keys are made by the server. */
(() => {
  'use strict';
  const SUPABASE_URL = 'https://zwwnxondttdthxojoyxw.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_ygKP8XUQNYxEGrtS1pNbcQ_ZTVwrJty'; // publishable key (public), same as the app
  const IDLE_MIN = 30; // signed out after 30 minutes without using the page

  // ---------- helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* */ } } };
  const S = { lang: store.get('qalaa.admin.lang', 'ar'), view: 'loading', tab: 'reports', staff: null, user: null, showClosed: false, reports: null, customers: null, custQ: '', keys: null, keyQ: '', grants: null, team: null, loading: false, enroll: null, factorId: null };
  const L = (ar, en) => (S.lang === 'ar' ? ar : en);
  const isOwner = () => S.staff && S.staff.role === 'owner';
  const fmtDate = (t) => { if (!t) return ''; try { return new Date(t).toLocaleDateString(S.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
  const fmtTime = (t) => { if (!t) return ''; try { return new Date(t).toLocaleString(S.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };
  const future = (t) => !!t && Date.parse(t) > Date.now();

  const I = {
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.2 2.5 3.5 5.5"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>', star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    team: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>', me: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', check: '<path d="M5 12l5 5 9-10"/>',
    refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6L20 9"/><path d="M20 4v5h-5"/>', out: '<path d="M9 4H5v16h4"/><path d="M14 8l4 4-4 4M18 12H9"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  let toastT;
  const toast = (msg, kind = '') => { const t = $('#toast'); t.textContent = msg; t.className = `toast on ${kind}`; clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 2800); };
  const modal = (html, onMount) => {
    const el = $('#modal'); el.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`; el.hidden = false;
    el.onclick = (e) => { if (e.target === el) closeModal(); };
    if (onMount) onMount($('.panel', el));
  };
  const closeModal = () => { const el = $('#modal'); el.hidden = true; el.innerHTML = ''; };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
  const confirmBox = (title, text, okLabel, danger) => new Promise((res) => {
    modal(`<h2>${esc(title)}</h2>${text ? `<div class="muted">${esc(text)}</div>` : ''}<div class="actions"><button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn ${danger ? 'stop' : 'primary'}" data-yes>${esc(okLabel)}</button></div>`, (p) => {
      $('[data-yes]', p).onclick = () => { closeModal(); res(true); }; $('[data-no]', p).onclick = () => { closeModal(); res(false); };
    });
  });
  const busy = async (btn, fn) => { if (btn) btn.classList.add('busy'); try { return await fn(); } catch (e) { toast(errText(e), 'err'); return null; } finally { if (btn) btn.classList.remove('busy'); } };
  function errText(e) {
    const m = String((e && (e.message || e.msg)) || e || '');
    const map = [
      [/invalid login|invalid credentials/i, 'الإيميل أو كلمة المرور غلط.', 'Wrong email or password.'],
      [/not confirmed/i, 'افتح رابط التأكيد اللي وصلك على الإيميل أول.', 'Open the confirmation link in your email first.'],
      [/invalid totp|invalid code|code.*(invalid|expired)|expired.*code/i, 'الرمز غلط أو انتهى. اكتب الرمز الجديد من التطبيق.', 'Wrong or expired code. Type the new code from the app.'],
      [/too many|rate limit/i, 'محاولات كثير. انتظر شوي وجرب.', 'Too many tries. Wait a bit and try again.'],
      [/customer not found/i, 'ما لقينا حساب بهذا الرقم أو الإيميل.', 'No account with that customer ID or email.'],
      [/owners only/i, 'هذي للمالك بس.', 'Owners only.'],
      [/team only/i, 'هذي لفريق قلعة بس، ولازم تدخل بالتحقق بخطوتين.', 'Qalaa team only, signed in with two-step.'],
      [/only owners can cancel lifetime/i, 'مفاتيح مدى الحياة يلغيها المالك بس.', 'Only owners can cancel lifetime keys.'],
      [/support keys are|support can give/i, 'خدمة العملاء: من يوم إلى 30 يوم بس.', 'Support: 1 to 30 days only.'],
      [/write the buyer name/i, 'اكتب اسم المشتري.', 'Write the buyer name.'],
      [/bad lock/i, 'اكتب إيميل أو رقم عميل (8 أرقام) صحيح.', 'Write a valid email or customer ID (8 digits).'],
      [/you cannot (remove|change) yourself/i, 'ما تقدر تغيّر نفسك.', 'You cannot change yourself.'],
      [/email not set up/i, 'الإرسال من support@qalaa.org مو مفعّل (يحتاج مفتاح Resend في Supabase).', 'Sending from support@qalaa.org is not set up (needs the Resend key in Supabase).'],
      [/not a customer email/i, 'هذا الإيميل مو لعميل عندنا.', 'This email does not belong to a customer.'],
      [/write the message/i, 'اكتب الرسالة أول.', 'Write the message first.'],
      [/not in the log/i, 'هذا المفتاح مو في السجل.', 'This key is not in the log.'],
      [/could not find the function|schema cache/i, 'قاعدة البيانات تحتاج تحديث: شغّل ملف qalaa-1.0.22.sql في Supabase.', 'The database needs qalaa-1.0.22.sql run in Supabase.'],
      [/failed to fetch|network|load failed/i, 'ما فيه اتصال بالإنترنت.', 'No internet connection.'],
      [/mfa|factor/i, 'مشكلة في التحقق بخطوتين: ' + m, 'Two-step problem: ' + m],
    ];
    for (const [re, ar, en] of map) if (re.test(m)) return L(ar, en);
    return m || L('صار خطأ', 'Something went wrong');
  }

  const applyLang = () => { document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; document.title = L('إدارة قلعة', 'Qalaa admin'); };
  applyLang();

  if (!window.supabase || !window.supabase.createClient) { $('#app').innerHTML = '<div class="auth"><div class="notice">Could not load. Check the internet and reload. / ما قدر يفتح، تأكد من النت.</div></div>'; return; }
  // the session lives only in this tab (sessionStorage): closing the tab signs out
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, storage: window.sessionStorage, storageKey: 'qalaa.admin.auth', detectSessionInUrl: false } });
  async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; }

  // ---------- who is this? ----------
  let routing = false;
  async function route() {
    if (routing) return; routing = true;
    try {
      const { data: { session } } = await sb.auth.getSession();
      S.user = session ? session.user : null;
      if (!S.user) { S.view = 'login'; return; }
      try { S.staff = await rpc('qalaa_staff_me'); } catch (e) { S.staff = null; S.staffErr = errText(e); }
      if (!S.staff || !S.staff.role) { S.view = 'denied'; return; }
      const { data: aal, error: aerr } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aerr) throw aerr;
      if (aal.currentLevel === 'aal2') { S.view = 'main'; S.enroll = null; loadTab(); return; }
      const { data: f, error: ferr } = await sb.auth.mfa.listFactors();
      if (ferr) throw ferr;
      const verified = (f.totp || []).filter((x) => x.status === 'verified');
      if (verified.length) { S.factorId = verified[0].id; S.view = 'mfa'; } else S.view = 'enroll';
    } catch (e) { toast(errText(e), 'err'); S.view = S.user ? 'denied' : 'login'; } finally { routing = false; render(); }
  }

  // ---------- views ----------
  const langBtn = () => `<button class="btn ghost sm" id="lng">${icon('globe')}${L('English', 'عربي')}</button>`;
  function loginView() {
    return `<div class="auth"><form class="box card" id="lf" autocomplete="on">
      <div class="head"><div class="logo"></div><h2>${L('إدارة قلعة', 'Qalaa admin')}</h2><div class="dim">${L('لفريق قلعة بس. ادخل بحساب قلعة حقك.', 'For the Qalaa team only. Sign in with your Qalaa account.')}</div></div>
      <label class="f">${L('الإيميل', 'Email')}<input class="in" id="em" type="email" dir="ltr" autocomplete="username" required></label>
      <label class="f">${L('كلمة المرور', 'Password')}<input class="in" id="pw" type="password" dir="ltr" autocomplete="current-password" required></label>
      <div class="err" id="lerr"></div>
      <button class="btn primary block" id="lgo">${icon('lock')}${L('دخول', 'Sign in')}</button>
      <div class="row wrap"><a class="dim grow" href="/forgot-password">${L('نسيت كلمة المرور؟', 'Forgot your password?')}</a>${langBtn()}</div>
    </form></div>`;
  }
  function enrollView() {
    const e = S.enroll;
    return `<div class="auth"><div class="box card">
      <div class="head"><h2>${icon('phone')} ${L('فعّل التحقق بخطوتين', 'Turn on two-step sign-in')}</h2><div class="muted">${L('لازم لكل الفريق. مرة وحدة بس.', 'Required for the whole team. Only once.')}</div></div>
      <ol class="muted">
        <li>${L('نزّل تطبيق مصادقة على جوالك (Google Authenticator أو Microsoft Authenticator).', 'Install an authenticator app on your phone (Google Authenticator or Microsoft Authenticator).')}</li>
        <li>${L('اضغط + وامسح الكود هذا.', 'Tap + and scan this code.')}</li>
        <li>${L('اكتب الرمز اللي يطلع (6 أرقام).', 'Type the 6-digit code it shows.')}</li>
      </ol>
      ${e ? `<div class="qr"><img alt="QR" src="${esc(e.qr)}"></div>
        <details><summary class="dim">${L('ما تقدر تمسح؟ اكتب هذا المفتاح يدوي', 'Cannot scan? Type this key by hand')}</summary><div class="keybox mt">${esc(e.secret)}</div></details>
        <input class="in code-in" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000">
        <div class="err" id="cerr"></div>
        <button class="btn primary block" id="cgo">${icon('check')}${L('تأكيد', 'Confirm')}</button>` : `<div class="center dim">${L('جاري التجهيز...', 'Preparing...')}</div>`}
      <div class="row"><button class="btn ghost sm grow" id="out">${icon('out')}${L('خروج', 'Sign out')}</button>${langBtn()}</div>
    </div></div>`;
  }
  function mfaView() {
    return `<div class="auth"><form class="box card" id="mf">
      <div class="head"><div class="logo"></div><h2>${L('رمز التحقق', 'Verification code')}</h2><div class="muted">${L('افتح تطبيق المصادقة واكتب الرمز حق قلعة.', 'Open your authenticator app and type the Qalaa code.')}</div></div>
      <input class="in code-in" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" required>
      <div class="err" id="cerr"></div>
      <button class="btn primary block" id="cgo">${icon('check')}${L('دخول', 'Continue')}</button>
      <div class="dim center">${L('ضاع جوالك؟ المالك الثاني يقدر يشيلك من الفريق ويرجعك، أو من لوحة Supabase.', 'Lost your phone? The other owner can remove and re-add you, or use the Supabase dashboard.')}</div>
      <div class="row"><button type="button" class="btn ghost sm grow" id="out">${icon('out')}${L('خروج', 'Sign out')}</button>${langBtn()}</div>
    </form></div>`;
  }
  function deniedView() {
    return `<div class="auth"><div class="box card center">
      <div class="head"><div class="logo"></div><h2>${L('هذي الصفحة لفريق قلعة', 'This page is for the Qalaa team')}</h2></div>
      <div class="muted">${L('حسابك مو من الفريق. لو أنت من الفريق، اطلب من المالك يضيفك برقم العميل حقك.', 'Your account is not on the team. If you are, ask an owner to add you by your customer ID.')}</div>
      ${S.staffErr ? `<div class="dim">${esc(S.staffErr)}</div>` : ''}
      <a class="btn" href="/">qalaa.org</a>
      <div class="row"><button class="btn ghost sm grow" id="out">${icon('out')}${L('خروج', 'Sign out')}</button>${langBtn()}</div>
    </div></div>`;
  }

  const TABS = () => [
    ['reports', 'flag', L('البلاغات', 'Reports')],
    ['customers', 'users', L('العملاء', 'Customers')],
    ['keys', 'key', L('المفاتيح', 'Keys')],
    ['grants', 'star', L('سجل Pro', 'Pro log')],
    ...(isOwner() ? [['team', 'team', L('الفريق', 'Team')]] : []),
    ['me', 'me', L('حسابي', 'Account')],
  ];
  function mainView() {
    const role = isOwner() ? L('مالك', 'Owner') : L('خدمة العملاء', 'Support');
    const open = (S.reports || []).filter((r) => r.status === 'open').length;
    const page = { reports: reportsPage, customers: customersPage, keys: keysPage, grants: grantsPage, team: teamPage, me: mePage }[S.tab] || reportsPage;
    return `<div class="shell"><aside class="side">
      <div class="brand"><div class="logo"></div><div><b>${L('إدارة قلعة', 'Qalaa admin')}</b><div class="dim">${esc(S.staff.name || '')} · ${role}</div></div></div>
      ${TABS().map(([k, ic, n]) => `<button class="nav ${S.tab === k ? 'on' : ''}" data-tab="${k}">${icon(ic)}<span>${n}</span>${k === 'reports' && open ? `<span class="count">${open}</span>` : ''}</button>`).join('')}
      <div class="foot">${langBtn()}<button class="btn ghost sm" id="out">${icon('out')}${L('خروج', 'Sign out')}</button></div>
    </aside><main class="main">${page()}</main></div>`;
  }
  const head = (title, extra = '') => `<div class="bar"><h2 class="grow">${title}</h2>${extra}<button class="btn sm" id="reload">${icon('refresh')}${L('تحديث', 'Refresh')}</button></div>`;
  const loadingOr = (txt) => `<div class="card empty">${S.loading ? L('جاري التحميل...', 'Loading...') : txt}</div>`;

  function reportsPage() {
    const list = S.reports || [];
    return `${head(L('البلاغات', 'Reports'), `<label class="check"><input type="checkbox" id="showClosed" ${S.showClosed ? 'checked' : ''}>${L('أظهر المقفلة', 'Show closed')}</label>`)}
      <div class="list">${list.length ? list.map((r) => `<div class="card">
        <div class="row"><div class="grow"><b dir="auto">${esc(r.name || '?')}</b> <span class="dim mono">${esc(r.cid || '')}</span><div class="dim">${fmtTime(r.created_at)} · ${esc(r.version || '')} · ${esc(r.os || '')}</div></div><span class="tag ${r.status === 'open' ? 'red' : 'green'}">${r.status === 'open' ? L('مفتوح', 'Open') : L('مقفل', 'Closed')}</span></div>
        <div dir="auto" class="pre">${esc(String(r.message || '').slice(0, 2000))}</div>
        ${r.log ? `<details><summary class="dim">${L('السجل (log)', 'Log')}</summary><div class="pre mono dim">${esc(String(r.log).slice(-6000))}</div></details>` : ''}
        <div class="row wrap">${r.email ? `<button class="btn sm" data-mail="${esc(r.email)}" data-name="${esc(r.name || '')}" data-rid="${esc(r.id)}">${icon('mail')}${L('رد بالإيميل', 'Reply by email')}</button>` : ''}
          ${r.cid ? `<button class="btn sm" data-findc="${esc(r.cid)}">${icon('users')}${L('افتح العميل', 'Open customer')}</button>` : ''}
          <button class="btn sm ${r.status === 'open' ? 'go' : ''}" data-rep="${esc(r.id)}" data-open="${r.status === 'open' ? 1 : 0}">${r.status === 'open' ? icon('check') + L('قفل البلاغ', 'Close') : L('أعد فتحه', 'Reopen')}</button></div>
      </div>`).join('') : loadingOr(L('ما فيه بلاغات مفتوحة 👌', 'No open reports 👌'))}</div>`;
  }

  function proLine(c) {
    const bits = [];
    if (future(c.pro_until)) bits.push(`<span class="tag gold">Pro ${L('إلى', 'until')} ${fmtDate(c.pro_until)}</span>`);
    if (c.key_id && (!c.key_until || future(c.key_until))) bits.push(`<span class="tag gold">${L('مفتاح', 'Key')} ${c.key_until ? `${L('إلى', 'until')} ${fmtDate(c.key_until)}` : L('مدى الحياة', 'lifetime')}</span>`);
    if (future(c.trial_until)) bits.push(`<span class="tag torch">${L('تجربة إلى', 'Trial until')} ${fmtDate(c.trial_until)}</span>`);
    if (c.beta) bits.push(`<span class="tag torch">${L('مختبر بيتا', 'Beta tester')}</span>`);
    return bits.length ? bits.join(' ') : `<span class="tag">${L('مجاني', 'Free')}</span>`;
  }
  function customersPage() {
    const list = S.customers || [];
    return `${head(L('العملاء', 'Customers'))}
      <form class="row" id="cf"><input class="in grow" id="q" placeholder="${L('رقم العميل (8 أرقام) أو الإيميل', 'Customer ID (8 digits) or email')}" dir="ltr" autocomplete="off" value="${esc(S.custDraft != null ? S.custDraft : S.custQ)}"><button class="btn primary">${icon('search')}${L('بحث', 'Search')}</button></form>
      <div class="grid2">${list.map((c) => `<div class="card">
        <div class="row"><div class="avatar">${esc(String(c.name || c.email || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><b dir="auto">${esc(c.name || '?')}</b><div class="dim mono ellipsis">${esc(c.email || '')}</div></div></div>
        <div class="dim">${L('رقم العميل', 'Customer ID')}: <span class="mono">${esc(c.cid || '-')}</span> · ${L('سجّل', 'Joined')} ${fmtDate(c.created_at)}${c.last_sign_in ? ` · ${L('آخر دخول', 'Last sign-in')} ${fmtDate(c.last_sign_in)}` : ''}</div>
        <div>${proLine(c)}</div>
        <div class="row wrap">
          <button class="btn sm primary" data-grant="${esc(c.cid || c.email || '')}" data-name="${esc(c.name || '')}" data-pro="${esc(c.pro_until || '')}">${icon('star')}${L('أعطه Pro', 'Give Pro')}</button>
          <button class="btn sm" data-newkey="${esc(c.cid || c.email || '')}" data-name="${esc(c.name || '')}">${icon('key')}${L('مفتاح له', 'Key for them')}</button>
          ${c.email ? `<button class="btn sm" data-mail="${esc(c.email)}" data-name="${esc(c.name || '')}">${icon('mail')}${L('راسله', 'Email')}</button>` : ''}
          ${isOwner() ? `<button class="btn sm ${c.beta ? 'stop' : ''}" data-beta="${esc(c.cid || c.email || '')}" data-on="${c.beta ? 0 : 1}" data-name="${esc(c.name || '')}">${c.beta ? L('اسحب شارة بيتا', 'Remove Beta badge') : L('شارة بيتا', 'Beta badge')}</button>` : ''}
        </div></div>`).join('')}</div>
      ${S.custQ && !list.length && !S.loading ? `<div class="card empty">${L('ما لقينا أحد.', 'Nobody found.')}</div>` : ''}
      ${!S.custQ ? `<div class="card empty">${L('ابحث برقم العميل اللي يطلع للعميل في قلعة (الخطة والاشتراك) أو بإيميله.', 'Search by the customer ID the customer sees in Qalaa (Plan), or by email.')}</div>` : ''}`;
  }

  function keysPage() {
    const q = S.keyQ.toLowerCase();
    const list = (S.keys || []).filter((k) => !q || [k.key_id, k.buyer, k.acct, k.note, k.by_name, k.bound_cid, k.bound_email].some((x) => String(x || '').toLowerCase().includes(q))).slice(0, 300);
    return `${head(L('المفاتيح', 'Keys'), `<button class="btn sm primary" data-newkey="">${icon('plus')}${L('مفتاح جديد', 'New key')}</button>`)}
      <input class="in" id="kq" placeholder="${L('ابحث: المشتري، رقم المفتاح، رقم العميل، الإيميل', 'Search: buyer, key id, customer ID, email')}" value="${esc(S.keyQ)}" autocomplete="off">
      ${list.length ? `<div class="tablewrap"><table><thead><tr><th>${L('المشتري', 'Buyer')}</th><th>${L('المدة', 'Length')}</th><th>${L('انصنع', 'Made')}</th><th>${L('فعّله', 'Activated by')}</th><th>${L('الحالة', 'Status')}</th><th></th></tr></thead><tbody>
        ${list.map((k) => { const life = !k.days; const can = isOwner() || !life; const expired = k.expires_at && !future(k.expires_at);
          return `<tr><td><b dir="auto">${esc(k.buyer || '?')}</b>${k.note ? `<div class="dim" dir="auto">${esc(k.note)}</div>` : ''}<div class="dim mono">${esc(k.key_id)}</div></td>
          <td>${life ? L('مدى الحياة', 'Lifetime') : `${esc(k.days)} ${L('يوم', 'days')}`}${k.expires_at ? `<div class="dim">${L('ينتهي', 'ends')} ${fmtDate(k.expires_at)}</div>` : ''}${k.acct ? `<div class="dim mono">🔒 ${esc(k.acct)}</div>` : ''}</td>
          <td>${fmtDate(k.created_at)}<div class="dim">${esc(k.by_name || '?')}</div></td>
          <td>${k.bound_at ? `<span class="mono">${esc(k.bound_cid || '')}</span><div class="dim mono ellipsis">${esc(k.bound_email || '')}</div>` : `<span class="dim">${L('لا', 'No')}</span>`}</td>
          <td>${k.revoked ? `<span class="tag red">${L('ملغي', 'Cancelled')}</span>` : expired ? `<span class="tag">${L('منتهي', 'Ended')}</span>` : `<span class="tag green">${L('شغال', 'Active')}</span>`}</td>
          <td><div class="row">${can ? `<button class="btn sm ${k.revoked ? '' : 'stop'}" data-key="${esc(k.key_id)}" data-undo="${k.revoked ? 1 : 0}" data-buyer="${esc(k.buyer || '')}">${k.revoked ? L('رجّعه', 'Restore') : L('ألغِ', 'Cancel')}</button>` : ''}${k.bound_at ? `<button class="btn sm" data-unbind="${esc(k.key_id)}" data-buyer="${esc(k.buyer || '')}" title="${L('يقدر يفعّله على حساب ثاني', 'Lets them use it on another account')}">${L('فك الربط', 'Unbind')}</button>` : ''}</div></td></tr>`; }).join('')}
      </tbody></table></div>` : loadingOr(L('ما فيه مفاتيح.', 'No keys.'))}`;
  }

  function grantsPage() {
    const list = S.grants || [];
    return `${head(L('سجل Pro', 'Pro log'))}<div class="dim">${L('كل Pro انعطى مباشرة لحساب: مين أعطاه ولمين وكم يوم.', 'Every Pro given straight to an account: who gave it, to whom, how long.')}</div>
      ${list.length ? `<div class="tablewrap"><table><thead><tr><th>${L('العميل', 'Customer')}</th><th>${L('المدة', 'Days')}</th><th>${L('Pro إلى', 'Pro until')}</th><th>${L('من', 'By')}</th><th>${L('متى', 'When')}</th></tr></thead><tbody>
        ${list.map((g) => `<tr><td><b dir="auto">${esc(g.name || '?')}</b><div class="dim mono">${esc(g.cid || '')} ${esc(g.email || '')}</div>${g.note ? `<div class="dim" dir="auto">${esc(g.note)}</div>` : ''}</td>
          <td>${g.days ? `+${esc(g.days)}` : `<span class="tag red">${L('شيل Pro', 'Removed')}</span>`}</td><td>${g.until ? fmtDate(g.until) : '-'}</td><td>${esc(g.by_name || '')}</td><td>${fmtTime(g.created_at)}</td></tr>`).join('')}
      </tbody></table></div>` : loadingOr(L('ما انعطى Pro لأحد للحين.', 'No Pro given yet.'))}`;
  }

  function teamPage() {
    const list = S.team || [];
    return `${head(L('الفريق', 'Team'), `<button class="btn sm primary" id="addm">${icon('plus')}${L('أضف عضو', 'Add member')}</button>`)}
      <div class="dim">${L('المالك يقدر كل شي. خدمة العملاء: البلاغات، العملاء، Pro ومفاتيح لين 30 يوم. كل عضو لازم يفعّل التحقق بخطوتين أول ما يدخل.', 'Owners can do everything. Support: reports, customers, Pro and keys up to 30 days. Every member must turn on two-step at first sign-in.')}</div>
      ${list.length ? `<div class="tablewrap"><table><thead><tr><th>${L('الاسم', 'Name')}</th><th>${L('الدور', 'Role')}</th><th>${L('خطوتين', 'Two-step')}</th><th>${L('مفاتيح', 'Keys')}</th><th>${L('انضاف', 'Added')}</th><th></th></tr></thead><tbody>
        ${list.map((m) => `<tr><td><b dir="auto">${esc(m.name)}</b><div class="dim mono">${esc(m.cid || '')} ${esc(m.email || '')}</div></td><td>${m.role === 'owner' ? `<span class="tag gold">${L('مالك', 'Owner')}</span>` : `<span class="tag torch">${L('خدمة العملاء', 'Support')}</span>`}</td>
          <td>${m.two_step ? `<span class="tag green">${L('مفعّل', 'On')}</span>` : `<span class="tag red">${L('لا', 'Off')}</span>`}</td><td>${esc(m.keys)}</td><td>${fmtDate(m.added_at)}</td>
          <td>${m.user_id === S.user.id ? `<span class="dim">${L('أنت', 'You')}</span>` : `<button class="btn sm stop" data-rm="${esc(m.user_id)}" data-name="${esc(m.name)}">${L('شيله', 'Remove')}</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : loadingOr('')}`;
  }

  function mePage() {
    const u = S.user || {};
    return `${head(L('حسابي', 'Account'))}
      <div class="card"><div class="row"><div class="avatar">${esc(String(S.staff.name || u.email || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><b dir="auto">${esc(S.staff.name || '')}</b><div class="dim mono">${esc(u.email || '')}</div></div><span class="tag ${isOwner() ? 'gold' : 'torch'}">${isOwner() ? L('مالك', 'Owner') : L('خدمة العملاء', 'Support')}</span></div>
        <div class="notice ok">${icon('lock')} ${L('التحقق بخطوتين شغال. الجلسة تنتهي لما تسكّر التبويب أو بعد 30 دقيقة بدون استخدام.', 'Two-step is on. The session ends when you close the tab or after 30 minutes idle.')}</div></div>
      <div class="card"><b>${L('نصايح أمان', 'Safety tips')}</b><ul class="muted">
        <li>${L('لا تعطي أحد كلمة المرور أو رمز التطبيق. فريق قلعة ما يطلبها أبد.', 'Never give anyone your password or app code. The Qalaa team never asks for them.')}</li>
        <li>${L('ادخل دايماً من qalaa.org/admin بس (شيّك على الرابط فوق).', 'Always sign in only at qalaa.org/admin (check the address bar).')}</li>
        <li>${L('مفتاح التوقيع القديم (qalaa-license-private.pem) ما عاد له داعي هنا. خلّه محفوظ بعيد عن النت.', 'The old signing key file (qalaa-license-private.pem) is not needed here. Keep it offline.')}</li>
      </ul></div>`;
  }

  // ---------- render & bind ----------
  let renderQ = false;
  const renderSoon = () => { if (renderQ) return; renderQ = true; requestAnimationFrame(() => { renderQ = false; render(); }); };
  function render() {
    applyLang();
    const v = { loading: () => '<div class="boot"><div class="logo"></div></div>', login: loginView, enroll: enrollView, mfa: mfaView, denied: deniedView, main: mainView }[S.view] || loginView;
    const focus = document.activeElement && document.activeElement.id; const pos = focus && document.activeElement.selectionStart;
    $('#app').innerHTML = v();
    bind();
    if (focus && $('#' + focus)) { const el = $('#' + focus); el.focus(); try { if (pos != null) el.setSelectionRange(pos, pos); } catch { /* */ } }
  }
  function bind() {
    $$('#lng').forEach((b) => (b.onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('qalaa.admin.lang', S.lang); render(); }));
    $$('#out').forEach((b) => (b.onclick = signOut));
    if (S.view === 'login') {
      $('#lf').onsubmit = (e) => { e.preventDefault(); const btn = $('#lgo'); btn.classList.add('busy'); $('#lerr').textContent = '';
        sb.auth.signInWithPassword({ email: $('#em').value.trim(), password: $('#pw').value }).then(({ error }) => { btn.classList.remove('busy'); if (error) $('#lerr').textContent = errText(error); else route(); }); };
      setTimeout(() => $('#em') && $('#em').focus(), 50);
    }
    if (S.view === 'enroll') {
      if (!S.enroll && !S.enrolling) startEnroll();
      if ($('#cgo')) $('#cgo').onclick = () => verifyCode(S.enroll.id);
      if ($('#code')) $('#code').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) verifyCode(S.enroll.id); };
    }
    if (S.view === 'mfa') {
      $('#mf').onsubmit = (e) => { e.preventDefault(); verifyCode(S.factorId); };
      $('#code').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) verifyCode(S.factorId); };
      setTimeout(() => $('#code') && $('#code').focus(), 50);
    }
    if (S.view !== 'main') return;
    $$('[data-tab]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; render(); loadTab(); }));
    if ($('#reload')) $('#reload').onclick = (e) => busy(e.currentTarget, loadTab);
    if ($('#showClosed')) $('#showClosed').onchange = (e) => { S.showClosed = e.target.checked; loadTab(); };
    $$('[data-rep]').forEach((b) => (b.onclick = () => busy(b, async () => { await rpc('qalaa_report_close', { p_id: Number(b.dataset.rep), p_reopen: b.dataset.open !== '1' }); toast(L('تم ✓', 'Done ✓'), 'ok'); await loadTab(); })));
    $$('[data-findc]').forEach((b) => (b.onclick = () => { S.tab = 'customers'; S.custQ = b.dataset.findc; S.custDraft = null; render(); searchCustomers(); }));
    if ($('#cf')) { $('#q').oninput = (e) => { S.custDraft = e.target.value; }; $('#cf').onsubmit = (e) => { e.preventDefault(); S.custQ = $('#q').value.trim(); S.custDraft = null; searchCustomers(); }; }
    if ($('#kq')) $('#kq').oninput = (e) => { S.keyQ = e.target.value; clearTimeout(S.kqT); S.kqT = setTimeout(render, 250); };
    $$('[data-mail]').forEach((b) => (b.onclick = () => emailBox(b.dataset.mail, b.dataset.name, b.dataset.rid || null)));
    $$('[data-newkey]').forEach((b) => (b.onclick = () => newKeyBox(b.dataset.newkey, b.dataset.name)));
    $$('[data-grant]').forEach((b) => (b.onclick = () => grantBox(b.dataset.grant, b.dataset.name, b.dataset.pro)));
    $$('[data-beta]').forEach((b) => (b.onclick = async () => {
      const on = b.dataset.on === '1', who = b.dataset.name || L('هذا العميل', 'this customer');
      if (!(await confirmBox(on ? L(`تعطي ${who} شارة مختبر بيتا؟`, `Give ${who} the Beta tester badge?`) : L(`تسحب الشارة من ${who}؟`, `Remove the badge from ${who}?`), '', on ? L('أعطه الشارة', 'Give badge') : L('اسحب الشارة', 'Remove badge'), !on))) return;
      busy(null, async () => { await rpc('qalaa_beta_set', { p_q: b.dataset.beta, p_on: on }); toast(L('تم ✓', 'Done ✓'), 'ok'); await searchCustomers(); });
    }));
    $$('[data-key]').forEach((b) => (b.onclick = async () => {
      const undo = b.dataset.undo === '1';
      if (!undo && !(await confirmBox(L(`تلغي مفتاح ${b.dataset.buyer}؟`, `Cancel ${b.dataset.buyer}'s key?`), L('المفتاح يوقف وبرنامجه يرجع مجاني خلال ساعات. تقدر ترجّعه بعدين.', 'The key stops and their app goes back to Free within hours. You can restore it later.'), L('ألغِ المفتاح', 'Cancel key'), true))) return;
      busy(b, async () => { await rpc('qalaa_key_revoke', { p_key_id: b.dataset.key, p_undo: undo }); toast(L('تم ✓', 'Done ✓'), 'ok'); await loadTab(); });
    }));
    $$('[data-unbind]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox(L(`تفك ربط مفتاح ${b.dataset.buyer}؟`, `Unbind ${b.dataset.buyer}'s key?`), L('الحساب الحالي يفقد المفتاح، والمشتري يقدر يفعّله على حساب ثاني.', 'The current account loses the key and the buyer can activate it on another account.'), L('فك الربط', 'Unbind'), true))) return;
      busy(b, async () => { await rpc('qalaa_key_unbind', { p_key_id: b.dataset.unbind }); toast(L('تم ✓', 'Done ✓'), 'ok'); await loadTab(); });
    }));
    if ($('#addm')) $('#addm').onclick = addMemberBox;
    $$('[data-rm]').forEach((b) => (b.onclick = async () => {
      if (!(await confirmBox(L(`تشيل ${b.dataset.name} من الفريق؟`, `Remove ${b.dataset.name} from the team?`), L('يفقد الوصول لصفحة الإدارة فوراً. المفاتيح اللي سواها تبقى شغالة.', 'They lose access to this page right away. Keys they made keep working.'), L('شيله', 'Remove'), true))) return;
      busy(b, async () => { S.team = await rpc('qalaa_staff_remove', { p_user: b.dataset.rm }).then(() => rpc('qalaa_staff_list')); toast(L('تم ✓', 'Done ✓'), 'ok'); render(); });
    }));
  }

  // ---------- two-step ----------
  async function startEnroll() {
    S.enrolling = true;
    try {
      // remove half-made factors from an earlier try, then make a new one
      const { data: f } = await sb.auth.mfa.listFactors();
      for (const x of ((f && f.all) || []).filter((x) => x.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: x.id }).catch(() => {});
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Qalaa admin ${new Date().toISOString().slice(0, 16)}`, issuer: 'Qalaa' });
      if (error) throw error;
      S.enroll = { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    } catch (e) { toast(errText(e), 'err'); } finally { S.enrolling = false; render(); }
  }
  let verifying = false;
  async function verifyCode(factorId) {
    const code = ($('#code').value || '').replace(/\D/g, '');
    if (code.length !== 6 || verifying || !factorId) return;
    verifying = true; const btn = $('#cgo'); btn.classList.add('busy'); $('#cerr').textContent = '';
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code });
    verifying = false; btn.classList.remove('busy');
    if (error) { $('#cerr').textContent = errText(error); $('#code').value = ''; $('#code').focus(); return; }
    S.enroll = null; toast(L('أهلاً ✓', 'Welcome ✓'), 'ok'); route();
  }
  async function signOut() { await sb.auth.signOut().catch(() => {}); try { sessionStorage.clear(); } catch { /* */ } Object.assign(S, { staff: null, user: null, reports: null, customers: null, keys: null, grants: null, team: null, enroll: null, custQ: '', keyQ: '' }); S.view = 'login'; render(); }

  // ---------- data ----------
  async function loadTab() {
    if (S.view !== 'main') return;
    S.loading = true; renderSoon();
    try {
      if (S.tab === 'reports' || !S.reports) S.reports = await rpc('qalaa_reports_list', { p_open: !S.showClosed });
      if (S.tab === 'keys') S.keys = await rpc('qalaa_key_log_list', { p_limit: 1000 });
      if (S.tab === 'grants') S.grants = await rpc('qalaa_pro_grants_list', { p_limit: 300 });
      if (S.tab === 'team' && isOwner()) S.team = await rpc('qalaa_staff_list');
      if (S.tab === 'customers' && S.custQ) S.customers = await rpc('qalaa_customer_find', { p_q: S.custQ });
    } catch (e) { toast(errText(e), 'err'); if (/team only|owners only/i.test(String(e.message))) route(); }
    S.loading = false; renderSoon();
  }
  async function searchCustomers() {
    if (!S.custQ) { S.customers = null; render(); return; }
    S.loading = true; renderSoon();
    try { S.customers = await rpc('qalaa_customer_find', { p_q: S.custQ }); } catch (e) { toast(errText(e), 'err'); }
    S.loading = false; renderSoon();
  }

  // ---------- boxes ----------
  function grantBox(q, name, proUntil) {
    const support = !isOwner();
    const presets = support ? [1, 7, 30] : [7, 30, 90, 365];
    let days = 30;
    modal(`<h2>${icon('star')} ${L('أعطه Pro', 'Give Pro')}</h2>
      <div class="muted"><b dir="auto">${esc(name || q)}</b> <span class="mono dim">${esc(q)}</span></div>
      ${future(proUntil) ? `<div class="dim">${L('عنده Pro إلى', 'Has Pro until')} ${fmtDate(proUntil)}. ${L('الأيام تنضاف بعدها.', 'Days are added after that.')}</div>` : ''}
      <div class="seg" id="gd">${presets.map((d) => `<button type="button" data-d="${d}" class="${d === days ? 'on' : ''}">${d} ${L('يوم', 'days')}</button>`).join('')}</div>
      <label class="f">${L('أو عدد أيام', 'Or number of days')}<input class="in" id="gdays" type="number" min="1" max="${support ? 30 : 3660}" value="${days}" inputmode="numeric"></label>
      <label class="f">${L('ملاحظة (مثلاً: دفع 29 ريال)', 'Note (e.g. paid 29 SAR)')}<input class="in" id="gnote" maxlength="80" dir="auto"></label>
      <div class="dim">${L('يوصله Pro في برنامجه خلال دقايق (لما يتحدّث حسابه). ما يحتاج مفتاح.', 'Pro reaches their app within minutes (when their account refreshes). No key needed.')}</div>
      <div class="err" id="gerr"></div>
      <div class="actions">${!support && future(proUntil) ? `<button class="btn stop" id="gremove">${L('شيل Pro', 'Remove Pro')}</button>` : ''}<button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn primary" id="ggo">${icon('star')}${L('أعطه', 'Give')}</button></div>`, (p) => {
      $$('[data-d]', p).forEach((b) => (b.onclick = () => { days = Number(b.dataset.d); $('#gdays', p).value = days; $$('[data-d]', p).forEach((x) => x.classList.toggle('on', x === b)); }));
      $('#gdays', p).oninput = (e) => { days = Number(e.target.value) || 0; $$('[data-d]', p).forEach((x) => x.classList.toggle('on', Number(x.dataset.d) === days)); };
      $('[data-no]', p).onclick = closeModal;
      const go = (d, btn) => busy(btn, async () => {
        const r = await rpc('qalaa_pro_grant', { p_q: q, p_days: d, p_note: $('#gnote', p).value.trim() || null });
        closeModal(); toast(d ? L(`تم ✓ Pro إلى ${fmtDate(r.pro_until)}`, `Done ✓ Pro until ${fmtDate(r.pro_until)}`) : L('انشال Pro ✓', 'Pro removed ✓'), 'ok'); await searchCustomers();
      });
      $('#ggo', p).onclick = (e) => { const d = Math.floor(Number($('#gdays', p).value) || 0); if (d < 1 || (support && d > 30)) { $('#gerr', p).textContent = support ? L('من 1 إلى 30 يوم.', '1 to 30 days.') : L('اكتب عدد الأيام.', 'Write the number of days.'); return; } go(d, e.currentTarget); };
      if ($('#gremove', p)) $('#gremove', p).onclick = async (e) => { const btn = e.currentTarget; if (await confirmBox(L('تشيل Pro من حسابه؟', 'Remove Pro from their account?'), L('هذا يشيل Pro اللي انعطى مباشرة (مو المفاتيح).', 'This removes Pro given directly (not keys).'), L('شيل Pro', 'Remove Pro'), true)) go(0, btn); };
    });
  }

  function newKeyBox(lockTo, buyer) {
    const support = !isOwner();
    const terms = [['day', L('يومي', 'Daily')], ['week', L('أسبوعي', 'Weekly')], ['month', L('شهري', 'Monthly')], ...(support ? [] : [['life', L('مدى الحياة', 'Lifetime')]])];
    let term = 'month';
    modal(`<h2>${icon('key')} ${L('مفتاح Pro جديد', 'New Pro key')}</h2>
      <label class="f">${L('اسم المشتري', 'Buyer name')}<input class="in" id="nkName" maxlength="40" value="${esc(buyer || '')}" dir="auto"></label>
      <div class="seg" id="nkTerm">${terms.map(([k, n]) => `<button type="button" data-t="${k}" class="${k === term ? 'on' : ''}">${n}</button>`).join('')}</div>
      <label class="f" id="nkCountL">${L('العدد', 'How many')}<input class="in" id="nkCount" type="number" min="1" max="12" value="1" inputmode="numeric"></label>
      <label class="f">${L('اربطه بحساب (إيميل أو رقم العميل) اختياري', 'Lock to an account (email or customer ID), optional')}<input class="in" id="nkLock" dir="ltr" value="${esc(lockTo || '')}" autocomplete="off"></label>
      <label class="f">${L('ملاحظة (اختياري)', 'Note (optional)')}<input class="in" id="nkNote" maxlength="80" dir="auto"></label>
      <div class="dim" id="nkSum"></div>
      <div class="dim">${L('المفاتيح الجديدة (QP-...) تشتغل في قلعة 1.0.22 أو أحدث. لعميل عنده نسخة أقدم استخدم «أعطه Pro» من صفحة العملاء.', 'New keys (QP-...) work in Qalaa 1.0.22 or newer. For a customer on an older version use "Give Pro" in Customers.')}</div>
      <div class="err" id="nkErr"></div>
      <div class="actions"><button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn primary" id="nkGo">${icon('key')}${L('سوّ المفتاح', 'Make the key')}</button></div>`, (p) => {
      const days = () => { const n = Math.max(1, Number($('#nkCount', p).value) || 1); return { day: n, week: 7 * n, month: 30 * n, life: 0 }[term]; };
      const upd = () => { $('#nkCountL', p).hidden = term === 'life'; $$('[data-t]', p).forEach((b) => b.classList.toggle('on', b.dataset.t === term)); $('#nkCount', p).max = { day: 30, week: 52, month: 12, life: 1 }[term]; const d = days(); $('#nkSum', p).textContent = d ? L(`المدة: ${d} يوم`, `Length: ${d} days`) : L('المدة: مدى الحياة', 'Length: lifetime'); };
      $$('[data-t]', p).forEach((b) => (b.onclick = () => { term = b.dataset.t; upd(); })); $('#nkCount', p).oninput = upd; upd();
      $('[data-no]', p).onclick = closeModal;
      $('#nkGo', p).onclick = (e) => {
        const name = $('#nkName', p).value.trim();
        if (!name) { $('#nkErr', p).textContent = L('اكتب اسم المشتري.', 'Write the buyer name.'); return; }
        if (support && days() > 30) { $('#nkErr', p).textContent = L('مفاتيح خدمة العملاء إلى 30 يوم بس.', 'Support keys are up to 30 days.'); return; }
        $('#nkErr', p).textContent = '';
        busy(e.currentTarget, async () => {
          const lock = $('#nkLock', p).value.trim();
          const k = await rpc('qalaa_key_create', { p_buyer: name, p_term: term, p_count: Number($('#nkCount', p).value) || 1, p_lock: lock || null, p_note: $('#nkNote', p).value.trim() || null });
          keyDoneBox(k, lock); if (S.tab === 'keys') loadTab();
        });
      };
      setTimeout(() => $('#nkName', p).focus(), 50);
    });
  }
  function keyDoneBox(k, lockTo) {
    const email = /@/.test(lockTo || '') ? lockTo : '';
    const plan = k.days ? L(`${k.days} يوم`, `${k.days} days`) : L('مدى الحياة', 'Lifetime');
    modal(`<h2>${icon('check')} ${L('المفتاح جاهز', 'Key ready')}</h2>
      <div class="dim">${esc(k.name)} · ${plan}${k.exp ? ` · ${L('ينتهي', 'ends')} ${fmtDate(k.exp)}` : ''}${k.acct ? ` · 🔒 ${esc(k.acct)}` : ''}</div>
      <div class="keybox">${esc(k.key)}</div>
      <div class="notice">${L('انسخه الحين: المفتاح ما ينحفظ عندنا، بس بصمته. لو ضاع سوّ واحد جديد وألغِ القديم.', 'Copy it now: we only keep its fingerprint, not the key. If it is lost, make a new one and cancel this one.')}</div>
      ${email ? '' : `<input class="in" id="kdTo" type="email" dir="ltr" placeholder="${L('إيميل المشتري (لو تبي ترسله)', 'Buyer email (to send it)')}" autocomplete="off">`}
      <div class="actions"><button class="btn" id="kdCopy">${L('نسخ', 'Copy')}</button><button class="btn" id="kdMail">${icon('mail')}${L('أرسله بالإيميل', 'Send by email')}</button><button class="btn primary" data-no>${L('تمام', 'Done')}</button></div>`, (p) => {
      const text = L(`مفتاح قلعة Pro (${plan}):\n${k.key}\n\nافتح قلعة ← الخطة والاشتراك ← الصق المفتاح.`, `Your Qalaa Pro key (${plan}):\n${k.key}\n\nOpen Qalaa → Plan & subscription → paste the key.`);
      $('#kdCopy', p).onclick = () => navigator.clipboard.writeText(k.key).then(() => toast(L('انتسخ ✓', 'Copied ✓'), 'ok')).catch(() => toast(L('ما قدر ينسخ، حدده يدوي.', 'Could not copy, select it by hand.'), 'err'));
      $('[data-no]', p).onclick = closeModal;
      $('#kdMail', p).onclick = () => {
        const to = email || (($('#kdTo', p) && $('#kdTo', p).value) || '').trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { toast(L('اكتب إيميل المشتري.', 'Write the buyer email.'), 'err'); return; }
        emailBox(to, k.name, null, { subject: L('مفتاح قلعة Pro حقك', 'Your Qalaa Pro key'), body: text });
      };
    });
  }

  function emailBox(to, name, reportId, preset) {
    const first = String(name || '').split(' ')[0];
    modal(`<h2>${icon('mail')} ${L('إيميل من support@qalaa.org', 'Email from support@qalaa.org')}</h2>
      <div class="dim">${L('إلى', 'To')}: <span class="mono">${esc(to)}</span></div>
      <label class="f">${L('العنوان', 'Subject')}<input class="in" id="emS" maxlength="150" value="${esc((preset && preset.subject) || (reportId ? L(`بخصوص بلاغك في قلعة #${reportId}`, `About your Qalaa report #${reportId}`) : L('من فريق قلعة', 'From the Qalaa team')))}"></label>
      <label class="f">${L('الرسالة', 'Message')}<textarea class="in" id="emB" rows="8" maxlength="8000" dir="auto">${esc((preset && preset.body) || (first ? L(`أهلاً ${first}،\n\n`, `Hi ${first},\n\n`) : ''))}</textarea></label>
      <div class="dim">${L('يوصله من support@qalaa.org وردّه يرجع لنفس الإيميل. اسمك يطلع في آخر الرسالة.', 'It arrives from support@qalaa.org and replies come back there. Your name is added at the end.')}</div>
      <div class="actions"><button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn primary" id="emGo">${icon('mail')}${L('أرسل', 'Send')}</button></div>`, (p) => {
      const b = $('#emB', p); setTimeout(() => { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 50);
      $('[data-no]', p).onclick = closeModal;
      $('#emGo', p).onclick = (e) => busy(e.currentTarget, async () => {
        const req = await rpc('qalaa_support_email', { p_to: to, p_subject: $('#emS', p).value, p_body: b.value, p_report: reportId ? Number(reportId) : null });
        let st = 'pending';
        for (let i = 0; i < 4 && st === 'pending'; i++) { await new Promise((r) => setTimeout(r, 1500)); try { st = await rpc('qalaa_support_email_status', { p_req: req }); } catch { st = 'pending'; } }
        if (String(st).startsWith('failed')) throw new Error(L(`ما انرسل (${st.slice(7)}).`, `Not sent (${st.slice(7)}).`));
        closeModal(); toast(L('انرسل الإيميل ✓', 'Email sent ✓'), 'ok');
      });
    });
  }

  function addMemberBox() {
    let role = 'support';
    modal(`<h2>${icon('team')} ${L('أضف عضو للفريق', 'Add a team member')}</h2>
      <div class="muted">${L('العضو يسوي حساب قلعة عادي أول، وبعدين تضيفه هنا برقم العميل حقه أو إيميله.', 'The member makes a normal Qalaa account first, then you add them here by customer ID or email.')}</div>
      <label class="f">${L('رقم العميل أو الإيميل', 'Customer ID or email')}<input class="in" id="amQ" dir="ltr" autocomplete="off"></label>
      <label class="f">${L('الاسم (يطلع في السجل)', 'Name (shown in the log)')}<input class="in" id="amName" maxlength="40" dir="auto"></label>
      <div class="seg">${[['support', L('خدمة العملاء', 'Support')], ['owner', L('مالك', 'Owner')]].map(([k, n]) => `<button type="button" data-r="${k}" class="${k === role ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="dim" id="amHint"></div>
      <div class="actions"><button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn primary" id="amGo">${icon('plus')}${L('أضف', 'Add')}</button></div>`, (p) => {
      const hint = () => { $('#amHint', p).textContent = role === 'owner' ? L('المالك يقدر كل شي، حتى يضيف ويشيل أعضاء. أعطه لشريكك بس.', 'An owner can do everything, even add and remove members. Only for your partner.') : L('خدمة العملاء: البلاغات والعملاء وPro لين 30 يوم.', 'Support: reports, customers and Pro up to 30 days.'); };
      $$('[data-r]', p).forEach((b) => (b.onclick = () => { role = b.dataset.r; $$('[data-r]', p).forEach((x) => x.classList.toggle('on', x === b)); hint(); })); hint();
      $('[data-no]', p).onclick = closeModal;
      $('#amGo', p).onclick = (e) => busy(e.currentTarget, async () => {
        const q = $('#amQ', p).value.trim(); if (!q) throw new Error(L('اكتب رقم العميل أو الإيميل.', 'Write the customer ID or email.'));
        if (role === 'owner' && !(await confirmBox(L('تضيفه مالك؟', 'Add as owner?'), L('المالك يقدر كل شي في قلعة.', 'An owner can do everything in Qalaa.'), L('أضفه مالك', 'Add as owner'), true))) return;
        await rpc('qalaa_staff_add', { p_q: q, p_role: role, p_name: $('#amName', p).value.trim() || null });
        closeModal(); toast(L('انضاف ✓ يدخل من qalaa.org/admin ويفعّل التحقق بخطوتين.', 'Added ✓ They sign in at qalaa.org/admin and turn on two-step.'), 'ok');
        S.team = await rpc('qalaa_staff_list'); render();
      });
      setTimeout(() => $('#amQ', p).focus(), 50);
    });
  }

  // ---------- idle sign-out ----------
  let lastUse = Date.now();
  ['pointerdown', 'keydown'].forEach((ev) => document.addEventListener(ev, () => { lastUse = Date.now(); }, { passive: true }));
  setInterval(() => { if (S.user && Date.now() - lastUse > IDLE_MIN * 60000) { signOut(); toast(L('طلعناك لأنك ما استخدمت الصفحة 30 دقيقة.', 'Signed out after 30 minutes idle.')); } }, 30000);

  // ---------- start ----------
  sb.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') { S.view = 'login'; renderSoon(); } });
  route();
})();
