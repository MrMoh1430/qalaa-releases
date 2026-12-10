/* Qalaa phone app (qalaa.org/app). Signs in with the same Qalaa account as the PC and talks to every PC on that
   account through a private Supabase Realtime channel ("qalaa-remote:<account id>"). The PC does the real work;
   this page only asks. Nothing here needs port forwarding. */
(() => {
  'use strict';
  const SUPABASE_URL = 'https://zwwnxondttdthxojoyxw.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_ygKP8XUQNYxEGrtS1pNbcQ_ZTVwrJty'; // publishable key (public), same as the PC app
  const VERSION = '1.0.6';

  // ---------- tiny helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const S = {
    lang: store.get('qalaa.app.lang', 'ar'), // Arabic first; English from the language button
    tab: 'servers', session: null, user: null, ch: null, chState: 'off', pcs: {}, pending: new Map(), inbox: {}, staff: null,
    teamTab: 'reports', alertsSeen: store.get('qalaa.app.alertsSeen', 0), me: store.get('qalaa.app.me', null),
  };
  S.pcs = store.get('qalaa.app.pcs', {}); // last known PCs, shown while they are offline
  for (const p of Object.values(S.pcs)) p.online = false;
  const L = (ar, en) => (S.lang === 'ar' ? ar : en);
  const tr = (o) => (o && typeof o === 'object' ? (S.lang === 'ar' ? o.ar : o.en) || o.en || o.ar : String(o || ''));

  // ---------- icons (original line icons) ----------
  const I = {
    servers: '<path d="M4 5h16v6H4zM4 13h16v6H4z"/><path d="M8 8h.01M8 16h.01"/>',
    bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    team: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    more: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
    play: '<path d="M8 5l11 7-11 7z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    restart: '<path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.2 2.5 3.5 5.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>', cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', mega: '<path d="M3 10v4h3l6 4V6L6 10z"/><path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"/>',
    kick: '<path d="M15 4h4v16h-4"/><path d="M10 17l-5-5 5-5M5 12h11"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12l5 5 9-10"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>', crash: '<path d="M12 3l10 18H2z"/><path d="M12 10v4M12 17.5v.01"/>', join: '<path d="M15 4h4v16h-4"/><path d="M10 7l5 5-5 5M15 12H4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>', out: '<path d="M9 4H5v16h4"/><path d="M14 8l4 4-4 4M18 12H9"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', share: '<path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v8h14v-8"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6L20 9"/><path d="M20 4v5h-5"/>', castle: '<path d="M4 21V9h3v2h2V9h2v2h2V9h2v2h2V9h3v12h-6v-4a2 2 0 0 0-4 0v4z"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  // ---------- toast / sheet ----------
  let toastT;
  const toast = (msg, kind = '') => { const t = $('#toast'); t.textContent = msg; t.className = `toast on ${kind}`; clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 2600); };
  const sheet = (html, onMount) => {
    const el = $('#sheet'); el.innerHTML = `<div class="panel" role="dialog" aria-modal="true"><div class="grip"></div>${html}</div>`; el.hidden = false;
    el.onclick = (e) => { if (e.target === el) closeSheet(); };
    if (onMount) onMount($('.panel', el));
  };
  const closeSheet = () => { const el = $('#sheet'); el.hidden = true; el.innerHTML = ''; S.sheetServer = null; };
  const confirmSheet = (title, text, okLabel, danger) => new Promise((res) => {
    sheet(`<h2>${esc(title)}</h2>${text ? `<div class="muted">${esc(text)}</div>` : ''}<div class="actions"><button class="btn ghost" data-no>${L('إلغاء', 'Cancel')}</button><button class="btn ${danger ? 'stop' : 'primary'}" data-yes>${esc(okLabel)}</button></div>`, (p) => {
      $('[data-yes]', p).onclick = () => { closeSheet(); res(true); }; $('[data-no]', p).onclick = () => { closeSheet(); res(false); };
    });
  });
  const busy = async (btn, fn) => {
    if (btn) btn.classList.add('busy');
    try { return await fn(); } catch (e) { toast(errText(e), 'err'); return null; } finally { if (btn) btn.classList.remove('busy'); }
  };
  const errText = (e) => {
    if (e && e.i18n) return tr(e.i18n);
    const m = String((e && e.message) || e || '');
    if (/invalid login|invalid credentials/i.test(m)) return L('الإيميل أو كلمة المرور غلط.', 'Wrong email or password.');
    if (/not confirmed/i.test(m)) return L('افتح رابط التأكيد اللي وصلك على الإيميل أول.', 'Open the confirmation link in your email first.');
    if (/customer not found/i.test(m)) return L('ما لقينا حساب بهذا الرقم أو الإيميل.', 'No account with that customer ID or email.');
    if (/owners only/i.test(m)) return L('هذي للمالك بس.', 'Owners only.');
    if (/could not find the function public\.qalaa_beta/i.test(m)) return L('تحتاج تشغّل ملف qalaa-1.0.12.sql في Supabase أول.', 'Run qalaa-1.0.12.sql in Supabase first.');
    if (/team only/i.test(m)) return L('هذي لفريق قلعة بس.', 'This is for the Qalaa team only.');
    if (/only owners can cancel lifetime/i.test(m)) return L('مفاتيح مدى الحياة يلغيها المالك بس.', 'Only owners can cancel lifetime keys.');
    if (/email not set up/i.test(m)) return L('الإرسال من support@qalaa.org مو مفعّل للحين (يحتاج مفتاح Resend في Supabase).', 'Sending from support@qalaa.org is not set up yet (needs the Resend key in Supabase).');
    if (/not a customer email/i.test(m)) return L('هذا الإيميل مو لعميل عندنا.', 'This email does not belong to a customer.');
    if (/too many emails/i.test(m)) return L('أرسلت إيميلات كثير. انتظر شوي.', 'You sent many emails. Wait a bit.');
    if (/write the message/i.test(m)) return L('اكتب الرسالة أول.', 'Write the message first.');
    if (/not in the log/i.test(m)) return L('هذا المفتاح مو في السجل.', 'This key is not in the log.');
    if (/failed to fetch|network|load failed/i.test(m)) return L('ما فيه اتصال بالإنترنت.', 'No internet connection.');
    if (/could not find the function|schema cache/i.test(m)) return L('قاعدة البيانات تحتاج تحديث.', 'The database needs an update.');
    return m || L('صار خطأ', 'Something went wrong');
  };

  // ---------- language ----------
  const applyLang = () => { document.documentElement.lang = S.lang; document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; document.title = L('قلعة | Qalaa', 'Qalaa | قلعة'); };
  applyLang();

  // ---------- Supabase ----------
  if (!window.supabase || !window.supabase.createClient) { document.getElementById('app').innerHTML = '<div class="login"><div class="notice">Could not load. Check the internet and reopen. / ما قدر يفتح، تأكد من النت.</div></div>'; return; }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'qalaa.app.auth', detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });

  const phoneId = store.get('qalaa.app.phoneId', null) || (() => { const id = rid(); store.set('qalaa.app.phoneId', id); return id; })();

  async function connect() {
    if (S.ch) { try { await sb.removeChannel(S.ch); } catch { /* */ } S.ch = null; }
    if (!S.user) return;
    await sb.realtime.setAuth(S.session.access_token);
    const ch = sb.channel(`qalaa-remote:${S.user.id}`, { config: { private: true, broadcast: { self: false, ack: false }, presence: { key: `ph:${phoneId}` } } });
    S.ch = ch; S.chState = 'joining'; renderSoon();
    ch.on('presence', { event: 'sync' }, onPresence);
    ch.on('broadcast', { event: 'state' }, ({ payload }) => onState(payload));
    ch.on('broadcast', { event: 'res' }, ({ payload }) => onRes(payload));
    ch.subscribe(async (status) => {
      if (ch !== S.ch) return;
      S.chState = status === 'SUBSCRIBED' ? 'on' : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' ? 'error' : status === 'CLOSED' ? 'off' : S.chState;
      if (status === 'SUBSCRIBED') await ch.track({ kind: 'phone', at: Date.now() }).catch(() => {});
      if (S.chState === 'error') setTimeout(() => { if (ch === S.ch && S.chState === 'error') connect(); }, 8000);
      renderSoon();
    });
  }
  function onPresence() {
    const st = S.ch.presenceState() || {};
    const seen = new Set();
    for (const list of Object.values(st)) for (const p of list) {
      if (!p || p.kind !== 'pc' || typeof p.pc !== 'string') continue;
      seen.add(p.pc);
      const was = S.pcs[p.pc];
      const pc = S.pcs[p.pc] = { ...(was || { servers: [] }), id: p.pc, name: String(p.name || 'PC').slice(0, 40), ver: p.ver, keys: p.keys === 'owner' || p.keys === 'support' ? p.keys : null, online: true, lastSeen: Date.now() };
      if (!was || !was.online) { ask(pc.id, 'state').then((d) => onState({ pc: pc.id, ...d })).catch(() => {}); syncPush(pc.id); }
    }
    for (const pc of Object.values(S.pcs)) if (!seen.has(pc.id) && pc.online) { pc.online = false; pc.lastSeen = Date.now(); }
    savePcs(); renderSoon();
  }
  function onState(d) {
    if (!d || typeof d.pc !== 'string') return;
    const pc = S.pcs[d.pc] = { ...(S.pcs[d.pc] || { id: d.pc }), online: true, lastSeen: Date.now() };
    if (Array.isArray(d.servers)) pc.servers = d.servers;
    if (d.sys) pc.sys = d.sys;
    if (d.name) pc.name = String(d.name).slice(0, 40);
    if (d.ver) pc.ver = d.ver;
    savePcs(); renderSoon();
  }
  function onRes(d) {
    if (!d || !S.pending.has(d.rid)) return;
    const p = S.pending.get(d.rid); S.pending.delete(d.rid); clearTimeout(p.t);
    if (d.ok) p.res(d.data); else p.rej(Object.assign(new Error((d.error && d.error.en) || 'Error'), { i18n: d.error, code: d.code }));
  }
  function ask(pcId, action, args = {}, timeout = 12000) {
    if (!S.ch || S.chState !== 'on') return Promise.reject(Object.assign(new Error('offline'), { i18n: { ar: 'جاري الاتصال... جرّب بعد ثواني.', en: 'Connecting... try again in a few seconds.' } }));
    const id = rid();
    return new Promise((res, rej) => {
      const t = setTimeout(() => { S.pending.delete(id); rej(Object.assign(new Error('timeout'), { i18n: { ar: 'الكمبيوتر ما رد. تأكد إنه شغال وفيه نت.', en: 'The PC did not answer. Make sure it is on and online.' } })); }, timeout);
      S.pending.set(id, { res, rej, t });
      S.ch.send({ type: 'broadcast', event: 'req', payload: { to: pcId, rid: id, action, args } }).catch((e) => { clearTimeout(t); S.pending.delete(id); rej(e); });
    });
  }
  const savePcs = () => { const out = {}; for (const [k, v] of Object.entries(S.pcs)) out[k] = { id: v.id, name: v.name, ver: v.ver, servers: (v.servers || []).map((s) => ({ ...s, status: 'unknown', players: [] })), lastSeen: v.lastSeen }; store.set('qalaa.app.pcs', out); };

  // ---------- push alerts ----------
  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const KINDS = ['crashed', 'join', 'request', 'online', 'alert', 'offline', 'backup', 'update', 'restart'];
  const KIND_NAMES = { crashed: ['السيرفر طاح', 'Server crashed'], join: ['لاعب دخل', 'Player joined'], request: ['طلب تشغيل من صديق', 'Friend asked to start'], online: ['السيرفر اشتغل', 'Server is up'], alert: ['تحذيرات (المساحة، الرام، دخول غلط)', 'Warnings (disk, RAM, wrong sign-in)'], offline: ['السيرفر طفى', 'Server stopped'], backup: ['نسخة احتياطية', 'Backup made'], update: ['تحديث السيرفر', 'Server updated'], restart: ['إعادة تشغيل مجدولة', 'Scheduled restart'] };
  const DEFAULT_KINDS = { crashed: true, join: true, request: true, online: true, alert: true, offline: false, backup: false, update: false, restart: false };
  async function vapidKeys() {
    let v = store.get('qalaa.app.vapid', null);
    if (v && v.pub && v.priv) return v;
    const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
    v = { pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), priv: (await crypto.subtle.exportKey('jwk', k.privateKey)).d };
    store.set('qalaa.app.vapid', v); return v;
  }
  async function pushSub(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (sub || !create) return sub;
    const v = await vapidKeys();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64u(v.pub) });
    return sub;
  }
  const pushCfg = () => store.get('qalaa.app.push', { on: false, kinds: DEFAULT_KINDS, pcs: {} });
  async function syncPush(pcId) {
    const cfg = pushCfg(); if (!cfg.on || !pushSupported() || Notification.permission !== 'granted') return;
    try {
      const sub = await pushSub(false); if (!sub) return;
      const j = sub.toJSON();
      if (cfg.pcs[pcId] === j.endpoint + JSON.stringify(cfg.kinds)) return;
      await ask(pcId, 'push-add', { sub: { endpoint: j.endpoint, keys: j.keys }, vapid: await vapidKeys(), kinds: cfg.kinds, label: isIOS() ? 'iPhone' : /android/i.test(navigator.userAgent) ? 'Android' : 'Phone' });
      const c2 = pushCfg(); c2.pcs[pcId] = j.endpoint + JSON.stringify(cfg.kinds); store.set('qalaa.app.push', c2);
    } catch { /* tries again next time the PC shows up */ }
  }
  async function enablePush(on) {
    const cfg = pushCfg();
    if (on) {
      if (!pushSupported()) throw Object.assign(new Error('x'), { i18n: isIOS() && !standalone() ? { ar: 'في الآيفون: أضف قلعة للشاشة الرئيسية أول (زر المشاركة ← إضافة إلى الشاشة الرئيسية)، وافتحها من هناك.', en: 'On iPhone: add Qalaa to the Home Screen first (Share → Add to Home Screen) and open it from there.' } : { ar: 'هذا المتصفح ما يدعم التنبيهات.', en: 'This browser does not support alerts.' } });
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') throw Object.assign(new Error('x'), { i18n: { ar: 'لازم تسمح بالإشعارات من إعدادات الجوال.', en: 'Allow notifications in your phone settings.' } });
      await pushSub(true);
      cfg.on = true; cfg.pcs = {}; store.set('qalaa.app.push', cfg);
      await Promise.all(Object.values(S.pcs).filter((p) => p.online).map((p) => syncPush(p.id)));
    } else {
      const sub = await pushSub(false).catch(() => null);
      if (sub) { const ep = sub.endpoint; await Promise.all(Object.values(S.pcs).filter((p) => p.online).map((p) => ask(p.id, 'push-remove', { endpoint: ep }).catch(() => {}))); await sub.unsubscribe().catch(() => {}); }
      cfg.on = false; cfg.pcs = {}; store.set('qalaa.app.push', cfg);
    }
  }

  // ---------- rendering ----------
  let renderT;
  const renderSoon = () => { clearTimeout(renderT); renderT = setTimeout(render, 30); };
  function render() {
    applyLang();
    const app = $('#app');
    if (!S.user) return renderLogin(app);
    const keepScroll = window.scrollY;
    const focused = document.activeElement && document.activeElement.id;
    if (focused === 'q') return; // do not wipe what the user is typing
    const staff = !!(S.staff && S.staff.role);
    const unread = Object.values(S.inbox).flat().filter((e) => e.at > S.alertsSeen).length;
    app.innerHTML = `${page()}
      <nav class="tabs" aria-label="${L('الأقسام', 'Sections')}">
        ${tabBtn('servers', 'servers', L('السيرفرات', 'Servers'))}
        ${tabBtn('alerts', 'bell', L('التنبيهات', 'Alerts'), unread)}
        ${staff ? tabBtn('team', 'team', L('الفريق', 'Team')) : ''}
        ${tabBtn('more', 'more', L('حسابي', 'Account'))}
      </nav>`;
    $$('.tabs button').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; window.scrollTo(0, 0); if (S.tab === 'alerts') loadInbox(); if (S.tab === 'team') loadTeam(); render(); }));
    bind(); fixArt(app);
    if (S.sheetServer) refreshServerSheet();
    window.scrollTo(0, keepScroll);
  }
  const tabBtn = (id, ic, label, badge) => `<button data-tab="${id}" class="${S.tab === id ? 'on' : ''}" aria-current="${S.tab === id ? 'page' : 'false'}">${icon(ic)}<span>${label}</span>${badge ? `<span class="badge">${badge > 9 ? '9+' : badge}</span>` : ''}</button>`;
  function page() {
    if (S.tab === 'alerts') return alertsPage();
    if (S.tab === 'team' && S.staff) return teamPage();
    if (S.tab === 'more') return morePage();
    return serversPage();
  }
  function bind() {
    if (S.tab === 'servers') bindServers();
    if (S.tab === 'alerts') bindAlerts();
    if (S.tab === 'team') bindTeam();
    if (S.tab === 'more') bindMore();
  }

  // ----- login -----
  function renderLogin(app) {
    app.innerHTML = `<div class="castle-bg"></div><button class="btn sm ghost lang" id="lng">${icon('globe')}${L('English', 'عربي')}</button>
      <div class="login fade-in">
        <div class="hero"><div class="logo"></div><h1>${L('قلعة في جوالك', 'Qalaa on your phone')}</h1><div class="muted">${L('شغّل سيرفراتك وطفّها، شوف مين داخل، وتوصلك التنبيهات. من أي مكان، بدون فتح بورتات.', 'Start and stop your servers, see who is playing and get alerts. From anywhere, with no port forwarding.')}</div></div>
        <form class="card stack" id="lf" novalidate>
          <label class="f">${L('إيميل حسابك في قلعة', 'Your Qalaa account email')}<input class="in" id="le" type="email" autocomplete="email" inputmode="email" dir="ltr" required placeholder="name@gmail.com"></label>
          <label class="f">${L('كلمة المرور', 'Password')}<input class="in" id="lp" type="password" autocomplete="current-password" dir="ltr" required></label>
          <div class="err" id="lerr"></div>
          <button class="btn primary block" id="lgo" type="submit">${L('دخول', 'Sign in')}</button>
          <a class="dim" href="/forgot-password" style="text-align:center">${L('نسيت كلمة المرور؟', 'Forgot your password?')}</a>
        </form>
        <div class="dim" style="text-align:center">${L('ما عندك حساب؟ سوّه من برنامج قلعة على الكمبيوتر، وبعدين سجّل هنا بنفس الحساب.', 'No account yet? Make one in the Qalaa app on your PC, then sign in here with it.')} <a href="/">${L('حمّل قلعة', 'Get Qalaa')}</a></div>
      </div>`;
    $('#lng').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('qalaa.app.lang', S.lang); render(); };
    $('#lf').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('#le').value.trim(); const password = $('#lp').value;
      if (!email || !password) { $('#lerr').textContent = L('اكتب الإيميل وكلمة المرور.', 'Type your email and password.'); return; }
      $('#lerr').textContent = '';
      await busy($('#lgo'), async () => {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) { $('#lerr').textContent = errText(error); }
      });
    };
  }

  // ----- servers -----
  const STATUS = { online: ['شغال', 'Online'], offline: ['مطفي', 'Offline'], starting: ['يشتغل...', 'Starting...'], stopping: ['يطفي...', 'Stopping...'], crashed: ['طاح', 'Crashed'], installing: ['يتثبت...', 'Installing...'], updating: ['يتحدث...', 'Updating...'], restarting: ['يعيد التشغيل...', 'Restarting...'], sleeping: ['نايم', 'Sleeping'], unknown: ['غير متصل', 'PC offline'] };
  const stLabel = (s) => { const x = STATUS[s] || [s, s]; return L(x[0], x[1]); };
  const busyStatus = (s) => ['starting', 'stopping', 'installing', 'updating', 'restarting'].includes(s);
  const ago = (t) => {
    if (!t) return ''; const m = Math.round((Date.now() - t) / 60000);
    if (m < 1) return L('الحين', 'just now'); if (m < 60) return L(`قبل ${m} دقيقة`, `${m} min ago`);
    const h = Math.round(m / 60); if (h < 24) return L(`قبل ${h} ساعة`, `${h} h ago`); return L(`قبل ${Math.round(h / 24)} يوم`, `${Math.round(h / 24)} d ago`);
  };
  const upFor = (t) => { if (!t) return ''; const m = Math.floor((Date.now() - t) / 60000); const h = Math.floor(m / 60); return h ? L(`${h} س ${m % 60} د`, `${h}h ${m % 60}m`) : L(`${m} د`, `${m}m`); };
  const gb = (b) => (b / 1073741824).toFixed(1);
  const initials = (s) => String(s || '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'Q';
  // Game pictures: Steam store art, loaded by the phone straight from Steam's image servers (same art the PC app shows).
  const STEAM = { 'ark-sa': 2399830, 'ark-se': 346110, sotf: 1326470, valheim: 892970, rust: 252490, palworld: 1623730, zomboid: 108600, terraria: 105600, gmod: 4000, beammp: 284160, sdtd: 251570, satisfactory: 526870, enshrouded: 1203620, vrising: 1604030, unturned: 304930, cs2: 730, tf2: 440, l4d2: 550, dst: 322330, conan: 440900, sandstorm: 581320, soulmask: 2646460, abiotic: 427410, corekeeper: 1621690, barotrauma: 602960, kf2: 232090, necesse: 1169040, squad: 393380 };
  const NO_ART = new Set([12120, 271590]); // GTA San Andreas, GTA V (FiveM): no store pictures
  const artUrl = (s) => { const id = Number(s.art) || STEAM[s.gameId]; return id > 0 && id < 1e8 && !NO_ART.has(id) ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg` : null; };
  // Games with no Steam picture (like Minecraft) get an original drawn blocky landscape in the game's colour.
  const scene = (s) => {
    const c = safeColor(s.color); let seed = 0; for (const ch of String(s.gameId || s.name)) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
    let h = 3, cols = '';
    for (let x = 0; x < 23; x++) {
      h = Math.max(2, Math.min(5, h + Math.round(rnd() * 2 - 1)));
      const top = 215 - h * 20;
      cols += `<rect x="${x * 20}" y="${top}" width="20" height="20" fill="${c}"/><rect x="${x * 20}" y="${top + 20}" width="20" height="${h * 20}" fill="url(#dirt)"/>`;
      if (rnd() > 0.83) cols += `<rect x="${x * 20 + 7}" y="${top - 36}" width="6" height="36" fill="#5b3a1e"/><rect x="${x * 20 - 10}" y="${top - 66}" width="40" height="36" fill="${c}" opacity=".85"/>`;
    }
    const cloud = (x, y) => `<rect x="${x}" y="${y}" width="60" height="14" fill="#fff" opacity=".18"/><rect x="${x + 14}" y="${y - 10}" width="30" height="10" fill="#fff" opacity=".18"/>`;
    return `<svg viewBox="0 0 460 215" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1b2e"/><stop offset="1" stop-color="${c}" stop-opacity=".45"/></linearGradient><linearGradient id="dirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b4526"/><stop offset="1" stop-color="#2a1a0e"/></linearGradient></defs><rect width="460" height="215" fill="url(#sky)"/><rect x="360" y="28" width="34" height="34" fill="#ffe9a8" opacity=".85"/>${cloud(40, 44)}${cloud(220, 30)}${cols}</svg>`;
  };
  const banner = (s, big) => { const u = artUrl(s); return `<div class="art${big ? ' big' : ''}">${u ? `<img src="${u}" data-g="${esc(s.gameId)}" data-c="${esc(safeColor(s.color))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : scene(s)}</div>`; };
  const fixArt = (root) => $$('.art img', root).forEach((img) => { const bad = () => { const a = img.closest('.art'); if (a) a.innerHTML = scene({ gameId: img.dataset.g, color: img.dataset.c }); }; if (img.complete && !img.naturalWidth) bad(); else img.addEventListener('error', bad, { once: true }); });
  const safeColor = (c) => (/^#[0-9a-fA-F]{3,8}$/.test(String(c || '')) ? c : '#2ee6c0');

  function serversPage() {
    const pcs = Object.values(S.pcs).sort((a, b) => (b.online - a.online) || String(a.name).localeCompare(String(b.name)));
    const conn = S.chState === 'on' ? '' : S.chState === 'error'
      ? `<div class="notice">${L('ما قدرنا نتصل بحسابك الحين. نعيد المحاولة تلقائياً.', 'Could not connect to your account right now. Retrying automatically.')}</div>`
      : `<div class="notice info">${L('جاري الاتصال...', 'Connecting...')}</div>`;
    const greet = S.me && S.me.name ? L(`هلا ${esc(S.me.name.split(' ')[0])}`, `Hi ${esc(S.me.name.split(' ')[0])}`) : L('سيرفراتك', 'Your servers');
    let body;
    if (!pcs.length) {
      body = S.chState === 'on' ? `<div class="card empty">${icon('pc')}<h2>${L('ما لقينا كمبيوترك', 'No PC found yet')}</h2>
        <ol class="steps" style="text-align:start"><li>${L('افتح برنامج قلعة على الكمبيوتر (نسخة 1.0.6 أو أحدث).', 'Open Qalaa on your PC (version 1.0.6 or newer).')}</li><li>${L('تأكد إنك مسجل فيه بنفس هذا الحساب.', 'Make sure it is signed in to this same account.')}</li><li>${L('من الإعدادات ← تطبيق الجوال، خله شغال.', 'In Settings → Phone app, keep it on.')}</li></ol>
        <div class="dim">${L('بيطلع هنا تلقائياً خلال ثواني.', 'It shows up here by itself within seconds.')}</div></div>` : '';
    } else body = pcs.map(pcBlock).join('');
    return `<header class="top"><div class="grow"><h1>${greet}</h1><div class="sub">${pcs.filter((p) => p.online).length} ${L('كمبيوتر متصل', 'PC online')}</div></div><div class="logo" style="width:40px;height:40px;border-radius:12px"></div></header>
      <main class="page fade-in">${conn}${body}</main>`;
  }
  function pcBlock(pc) {
    const sys = pc.sys || {};
    const memPct = sys.memTotal ? Math.round((sys.memUsed / sys.memTotal) * 100) : null;
    const running = (pc.servers || []).filter((s) => s.status === 'online').length;
    return `<section class="pc">
      <div class="pc-head"><div class="pc-icon">${icon('pc')}</div><div class="grow"><div class="pc-name ellipsis">${esc(pc.name)}</div>
        ${pc.online ? `<div class="meter">${sys.cpu != null ? `<span>CPU <span class="bar"><i style="width:${Math.min(100, Math.round(sys.cpu))}%"></i></span> ${Math.round(sys.cpu)}%</span>` : ''}${memPct != null ? `<span>RAM <span class="bar"><i style="width:${memPct}%"></i></span> ${gb(sys.memUsed)}/${gb(sys.memTotal)} GB</span>` : ''}</div>` : `<div class="dim">${L('غير متصل', 'Offline')} · ${ago(pc.lastSeen)}</div>`}
      </div>${pc.online && running ? `<button class="btn sm icon ghost" data-annall="${esc(pc.id)}" aria-label="${L('رسالة لكل السيرفرات', 'Message all servers')}">${icon('mega')}</button>` : ''}</div>
      ${(pc.servers || []).length ? (pc.servers || []).map((s) => srvCard(pc, s)).join('') : `<div class="card dim">${pc.online ? L('ما فيه سيرفرات في هذا الكمبيوتر للحين.', 'No servers on this PC yet.') : L('شغّل الكمبيوتر وبرنامج قلعة عشان تتحكم فيه.', 'Turn on the PC and Qalaa to control it.')}</div>`}
    </section>`;
  }
  function srvCard(pc, s) {
    const st = pc.online ? s.status : 'unknown';
    const on = st === 'online'; const off = ['offline', 'crashed', 'sleeping'].includes(st);
    const n = (s.players || []).length;
    const pct = s.progress && s.progress.pct != null ? Math.max(0, Math.min(100, Number(s.progress.pct) || 0)) : null;
    return `<article class="srv has-art" style="--c:${safeColor(s.color)}" data-open="${esc(pc.id)}|${esc(s.id)}">${banner(s)}
      <div class="row"><div class="gtile" hidden><div class="gicon">${esc(initials(s.gameName))}</div></div><div class="grow"><div class="srv-name ellipsis">${esc(s.name)}</div><div class="srv-game ellipsis">${esc(s.gameName || '')}</div></div><span class="pill ${esc(st)}"><span class="dot"></span>${stLabel(st)}</span></div>
      ${pct != null && busyStatus(st) ? `<div class="progress"><i style="width:${pct}%"></i></div>` : ''}
      ${on ? `<div class="stats">${s.playerSupport ? `<span>${icon('users')}${n} ${L(n === 1 ? 'لاعب' : 'لاعبين', n === 1 ? 'player' : 'players')}</span>` : ''}${s.startedAt ? `<span>${icon('clock')}${upFor(s.startedAt)}</span>` : ''}${s.cpu != null ? `<span>${icon('cpu')}${Math.round(s.cpu)}%</span>` : ''}</div>` : ''}
      ${pc.online && s.installed !== false && s.supported !== false ? `<div class="actions">
        ${off ? `<button class="btn go" data-act="start" data-pc="${esc(pc.id)}" data-s="${esc(s.id)}">${icon('play')}${L('تشغيل', 'Start')}</button>` : ''}
        ${on || st === 'starting' ? `<button class="btn stop" data-act="stop" data-pc="${esc(pc.id)}" data-s="${esc(s.id)}">${icon('stop')}${L('إيقاف', 'Stop')}</button>` : ''}
        ${on ? `<button class="btn" data-act="restart" data-pc="${esc(pc.id)}" data-s="${esc(s.id)}">${icon('restart')}${L('إعادة', 'Restart')}</button>` : ''}
      </div>` : ''}
    </article>`;
  }
  const findSrv = (pcId, sid) => { const pc = S.pcs[pcId]; return pc ? [pc, (pc.servers || []).find((x) => x.id === sid)] : [null, null]; };
  async function power(btn, pcId, sid, action) {
    const [, s] = findSrv(pcId, sid); if (!s) return;
    const n = (s.players || []).length;
    if (action !== 'start') {
      const ok = await confirmSheet(action === 'stop' ? L(`تطفي ${s.name}؟`, `Stop ${s.name}?`) : L(`تعيد تشغيل ${s.name}؟`, `Restart ${s.name}?`),
        n ? L(`فيه ${n} ${n === 1 ? 'لاعب داخل' : 'لاعبين داخلين'} الحين.`, `${n} ${n === 1 ? 'player is' : 'players are'} online now.`) : '', action === 'stop' ? L('إيقاف', 'Stop') : L('إعادة تشغيل', 'Restart'), action === 'stop');
      if (!ok) return;
    }
    await busy(btn, async () => {
      await ask(pcId, action, { server: sid });
      s.status = action === 'start' ? 'starting' : action === 'stop' ? 'stopping' : 'restarting';
      toast(action === 'start' ? L('جاري التشغيل ✓', 'Starting ✓') : action === 'stop' ? L('جاري الإيقاف ✓', 'Stopping ✓') : L('جاري إعادة التشغيل ✓', 'Restarting ✓'), 'ok');
      if (navigator.vibrate) navigator.vibrate(15);
      renderSoon();
    });
  }
  function bindServers() {
    $$('[data-act]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); power(b, b.dataset.pc, b.dataset.s, b.dataset.act); }));
    $$('[data-open]').forEach((c) => (c.onclick = () => { const [pc, sid] = c.dataset.open.split('|'); openServer(pc, sid); }));
    $$('[data-annall]').forEach((b) => (b.onclick = () => announceSheet(b.dataset.annall, 'all')));
  }
  function announceSheet(pcId, sid) {
    const [, s] = sid === 'all' ? [null, null] : findSrv(pcId, sid);
    sheet(`<h2>${icon('mega')} ${sid === 'all' ? L('رسالة لكل السيرفرات الشغالة', 'Message every running server') : L(`رسالة داخل ${esc(s ? s.name : '')}`, `Message in ${esc(s ? s.name : '')}`)}</h2>
      <div class="dim">${L('تطلع للاعبين داخل اللعبة.', 'Players see it inside the game.')}</div>
      <textarea class="in" id="annAll" rows="3" maxlength="200" placeholder="${L('مثلاً: السيرفر بيعيد التشغيل بعد 5 دقايق', 'e.g. Server restarts in 5 minutes')}"></textarea>
      <button class="btn primary block" id="annGo">${icon('mega')}${L('أرسل', 'Send')}</button>`, (p) => {
      $('#annGo', p).onclick = (e) => busy(e.currentTarget, async () => {
        const message = $('#annAll', p).value.trim(); if (!message) return toast(L('اكتب الرسالة أول.', 'Write a message first.'), 'err');
        const r = await ask(pcId, 'announce', { server: sid, message });
        closeSheet(); toast(r && r.sent && r.sent.length ? L(`انرسلت لـ ${r.sent.length} سيرفر ✓`, `Sent to ${r.sent.length} server(s) ✓`) : L('ما فيه سيرفر شغال يدعم الرسائل.', 'No running server supports messages.'), r && r.sent && r.sent.length ? 'ok' : 'err');
      });
      setTimeout(() => $('#annAll', p).focus(), 250);
    });
  }
  function openServer(pcId, sid) { S.sheetServer = { pcId, sid }; sheet('<div id="ssBody"></div>'); refreshServerSheet(); }
  function refreshServerSheet() {
    const box = $('#ssBody'); if (!box || !S.sheetServer) return;
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest('#ssBody') && document.activeElement.tagName !== 'BUTTON') return;
    const [pc, s] = findSrv(S.sheetServer.pcId, S.sheetServer.sid); if (!s) { closeSheet(); return; }
    const st = pc.online ? s.status : 'unknown';
    const players = s.players || [];
    box.innerHTML = `<div class="stack">
      ${banner(s, true)}
      <div class="row"><div class="gtile" hidden><div class="gicon" style="--c:${safeColor(s.color)}">${esc(initials(s.gameName))}</div></div><div class="grow"><h2 class="srv-name ellipsis">${esc(s.name)}</h2><div class="srv-game">${esc(s.gameName || '')} · ${esc(pc.name)}</div></div><span class="pill ${esc(st)}"><span class="dot"></span>${stLabel(st)}</span></div>
      ${st === 'online' ? `<div class="stats">${s.startedAt ? `<span>${icon('clock')}${L('شغال من', 'Up for')} ${upFor(s.startedAt)}</span>` : ''}${s.port ? `<span class="mono">:${esc(s.port)}</span>` : ''}</div>` : ''}
      ${s.playerSupport && st === 'online' ? `<div class="section-title">${icon('users')} ${L('اللاعبين', 'Players')} (${players.length})</div>
        <div class="card tight list">${players.length ? players.map((p) => `<div class="li"><div class="avatar">${esc(String(p.name || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><div class="ellipsis" dir="auto">${esc(p.name)}</div>${p.since ? `<div class="dim">${L('داخل من', 'Playing for')} ${upFor(p.since)}</div>` : ''}</div>${s.canKick ? `<button class="btn sm stop" data-kick="${esc(p.id || p.name)}" data-name="${esc(p.name)}">${icon('kick')}${L('طرد', 'Kick')}</button>` : ''}</div>`).join('') : `<div class="dim" style="padding:8px 2px">${L('ما فيه أحد داخل الحين.', 'Nobody is playing right now.')}</div>`}</div>` : ''}
      ${s.canAnnounce && st === 'online' ? `<button class="btn block" id="ssAnn">${icon('mega')}${L('أرسل رسالة للاعبين', 'Send a message to players')}</button>` : ''}
      ${pc.online && s.installed !== false && s.supported !== false ? `<div class="actions">
        ${['offline', 'crashed', 'sleeping'].includes(st) ? `<button class="btn go" data-sact="start">${icon('play')}${L('تشغيل', 'Start')}</button>` : ''}
        ${st === 'online' || st === 'starting' ? `<button class="btn stop" data-sact="stop">${icon('stop')}${L('إيقاف', 'Stop')}</button>` : ''}
        ${st === 'online' ? `<button class="btn" data-sact="restart">${icon('restart')}${L('إعادة تشغيل', 'Restart')}</button>` : ''}</div>` : ''}
      <div class="dim">${L('الكونسول والملفات والإعدادات من الكمبيوتر بس، عشان الأمان.', 'Console, files and settings stay on the PC, for safety.')}</div>
    </div>`;
    fixArt(box);
    $$('[data-sact]', box).forEach((b) => (b.onclick = () => { const { pcId, sid } = S.sheetServer; power(b, pcId, sid, b.dataset.sact); }));
    if ($('#ssAnn', box)) $('#ssAnn', box).onclick = () => announceSheet(S.sheetServer.pcId, S.sheetServer.sid);
    $$('[data-kick]', box).forEach((b) => (b.onclick = async () => {
      const { pcId, sid } = S.sheetServer;
      const ok = await confirmSheet(L(`تطرد ${b.dataset.name}؟`, `Kick ${b.dataset.name}?`), L('يقدر يرجع يدخل بعدين.', 'They can join again later.'), L('طرد', 'Kick'), true);
      if (!ok) return;
      await busy(null, async () => { await ask(pcId, 'kick', { server: sid, player: b.dataset.kick }); toast(L('انطرد ✓', 'Kicked ✓'), 'ok'); });
      openServer(pcId, sid);
    }));
  }

  // ----- alerts -----
  async function loadInbox() {
    const online = Object.values(S.pcs).filter((p) => p.online);
    await Promise.all(online.map((pc) => ask(pc.id, 'inbox').then((list) => { S.inbox[pc.id] = (list || []).map((e) => ({ ...e, pc: pc.name })); }).catch(() => {})));
    renderSoon();
    setTimeout(() => { S.alertsSeen = Date.now(); store.set('qalaa.app.alertsSeen', S.alertsSeen); }, 1500);
  }
  const kindIcon = (k) => ({ crashed: 'crash', alert: 'warn', security: 'warn', join: 'join', online: 'play', offline: 'stop', request: 'flag', restart: 'restart', backup: 'check', update: 'refresh' }[k] || 'bell');
  function alertsPage() {
    const cfg = pushCfg();
    const list = Object.values(S.inbox).flat().sort((a, b) => b.at - a.at).slice(0, 80);
    const iosHint = isIOS() && !standalone();
    return `<header class="top"><div class="grow"><h1>${L('التنبيهات', 'Alerts')}</h1><div class="sub">${L('آخر الأحداث من كمبيوتراتك', 'Latest events from your PCs')}</div></div></header>
      <main class="page fade-in">
        <div class="card stack">
          <label class="switch"><input type="checkbox" id="pushOn" ${cfg.on && pushSupported() && Notification.permission === 'granted' ? 'checked' : ''}><span class="track"></span><span class="grow"><b>${L('تنبيهات على هذا الجوال', 'Alerts on this phone')}</b><br><span class="dim">${L('توصلك حتى لو التطبيق مقفل.', 'Arrive even when the app is closed.')}</span></span></label>
          ${iosHint ? `<div class="notice info">${icon('share')} ${L('في الآيفون: اضغط زر المشاركة ثم "إضافة إلى الشاشة الرئيسية"، وافتح قلعة من الأيقونة عشان تشتغل التنبيهات.', 'On iPhone: tap Share, then "Add to Home Screen", and open Qalaa from the icon for alerts to work.')}</div>` : ''}
          ${cfg.on ? `<details><summary class="dim">${L('وش يوصلني؟', 'What do I get?')}</summary><div class="stack" style="margin-top:8px">${KINDS.map((k) => `<label class="switch"><input type="checkbox" data-kind="${k}" ${cfg.kinds[k] ? 'checked' : ''}><span class="track"></span><span>${L(KIND_NAMES[k][0], KIND_NAMES[k][1])}</span></label>`).join('')}</div></details>
          <button class="btn sm" id="pushTest">${icon('bell')}${L('جرّب تنبيه', 'Send a test alert')}</button>` : ''}
        </div>
        <div class="card tight list">${list.length ? list.map((e) => `<div class="li"><div class="kind ${esc(e.kind)}">${icon(kindIcon(e.kind))}</div><div class="grow"><div class="ellipsis"><b dir="auto">${esc(e.server || '')}</b> <span dir="auto">${esc(e.title)}</span></div><div class="dim ellipsis" dir="auto">${esc(e.text)}</div></div><div class="dim" style="font-size:11.5px;white-space:nowrap">${ago(e.at)}</div></div>`).join('')
          : `<div class="empty">${icon('bell')}<div>${Object.values(S.pcs).some((p) => p.online) ? L('ما فيه تنبيهات للحين.', 'No alerts yet.') : L('شغّل الكمبيوتر عشان نجيب التنبيهات.', 'Turn on your PC to load alerts.')}</div></div>`}</div>
      </main>`;
  }
  function bindAlerts() {
    if ($('#pushOn')) $('#pushOn').onchange = async (e) => { const want = e.target.checked; const r = await busy(null, async () => { await enablePush(want); return true; }); if (r) toast(want ? L('التنبيهات شغالة ✓', 'Alerts are on ✓') : L('طفّيت التنبيهات', 'Alerts are off'), 'ok'); render(); };
    $$('[data-kind]').forEach((i) => (i.onchange = async () => { const c = pushCfg(); c.kinds[i.dataset.kind] = i.checked; c.pcs = {}; store.set('qalaa.app.push', c); await Promise.all(Object.values(S.pcs).filter((p) => p.online).map((p) => syncPush(p.id))); toast(L('انحفظ ✓', 'Saved ✓'), 'ok'); }));
    if ($('#pushTest')) $('#pushTest').onclick = (e) => busy(e.currentTarget, async () => {
      const sub = await pushSub(false); const pc = Object.values(S.pcs).find((p) => p.online);
      if (!sub || !pc) throw Object.assign(new Error('x'), { i18n: { ar: 'شغّل الكمبيوتر أول.', en: 'Turn on your PC first.' } });
      await syncPush(pc.id); const r = await ask(pc.id, 'push-test', { endpoint: sub.endpoint });
      toast(r && r.ok ? L('انرسل، شيّك على الإشعارات ✓', 'Sent, check your notifications ✓') : L('ما وصل. جرّب تطفي التنبيهات وتشغلها.', 'It did not arrive. Try turning alerts off and on.'), r && r.ok ? 'ok' : 'err');
    });
  }

  // Beta tester badge (Qalaa 1.0.12): given by hand by an owner, stored in the account's app_metadata.beta
  const betaSvg = (sz = 18) => `<svg width="${sz}" height="${sz}" viewBox="0 0 64 64" aria-hidden="true" style="flex:none"><path d="M32 3l24 9v18c0 15-10 26-24 31C18 56 8 45 8 30V12z" fill="#0f1720" stroke="#e9b872" stroke-width="3"/><rect x="31" y="13" width="2" height="15" fill="#e9b872"/><path d="M33 13l8 3-8 3z" fill="#e9b872"/><path d="M19 46V28h4v4h4v-4h10v4h4v-4h4v18h-8v-7a5 5 0 0 0-10 0v7z" fill="#2ee6c0"/><path d="M32 50.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.1 3.1-.4z" fill="#ffe2a8"/></svg>`;
  const betaChip = () => `<span class="beta-chip">${betaSvg()}${L('مختبر بيتا', 'Beta tester')}</span>`;
  // ----- team (owners and customer support) -----
  async function rpc(fn, args) { const { data, error } = await sb.rpc(fn, args || {}); if (error) throw error; return data; }
  async function loadStaff() { try { S.staff = await rpc('qalaa_staff_me'); } catch { S.staff = null; } renderSoon(); }
  async function loadTeam() {
    if (!S.staff) return;
    S.teamLoading = true; renderSoon();
    try {
      if (S.teamTab === 'reports') S.reports = await rpc('qalaa_reports_list', { p_open: !S.showClosed });
      if (S.teamTab === 'keys') S.keys = await rpc('qalaa_key_log_list', { p_limit: 200 });
    } catch (e) { toast(errText(e), 'err'); }
    S.teamLoading = false; renderSoon();
  }
  const fmtDate = (t) => { try { return new Date(t).toLocaleDateString(S.lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return ''; } };
  function teamPage() {
    const role = S.staff.role === 'owner' ? L('مالك', 'Owner') : L('خدمة العملاء', 'Support');
    let body = '';
    if (S.teamTab === 'reports') {
      const list = S.reports || [];
      body = `<label class="switch"><input type="checkbox" id="showClosed" ${S.showClosed ? 'checked' : ''}><span class="track"></span><span>${L('أظهر المقفلة', 'Show closed')}</span></label>
        ${list.length ? list.map((r) => `<div class="card stack"><div class="row"><div class="grow"><b dir="auto">${esc(r.name || '?')}</b> <span class="dim mono">${esc(r.cid || '')}</span><div class="dim">${fmtDate(r.created_at)} · ${esc(r.version || '')}</div></div><span class="tag ${r.status === 'open' ? 'red' : 'green'}">${r.status === 'open' ? L('مفتوح', 'Open') : L('مقفل', 'Closed')}</span></div>
          <div dir="auto" style="white-space:pre-wrap;word-break:break-word">${esc(String(r.message || '').slice(0, 600))}</div>
          <div class="actions">${r.email ? `<button class="btn sm" data-mail="${esc(r.email)}" data-name="${esc(r.name || '')}" data-rid="${esc(r.id)}">${icon('mail')}${L('رد بالإيميل', 'Reply by email')}</button>` : ''}<button class="btn sm ${r.status === 'open' ? 'go' : ''}" data-rep="${esc(r.id)}" data-open="${r.status === 'open' ? 1 : 0}">${r.status === 'open' ? icon('check') + L('قفل البلاغ', 'Close') : L('أعد فتحه', 'Reopen')}</button></div></div>`).join('')
          : `<div class="card empty">${icon('check')}<div>${S.teamLoading ? L('جاري التحميل...', 'Loading...') : L('ما فيه بلاغات مفتوحة 👌', 'No open reports 👌')}</div></div>`}`;
    } else if (S.teamTab === 'customers') {
      const list = S.customers || [];
      body = `<form class="row" id="cf"><input class="in grow" id="q" placeholder="${L('رقم العميل أو الإيميل', 'Customer ID or email')}" dir="ltr" autocomplete="off" value="${esc(S.custQ || '')}"><button class="btn primary icon" aria-label="${L('بحث', 'Search')}">${icon('search')}</button></form>
        ${list.map((c) => { const pro = c.pro_until && Date.parse(c.pro_until) > Date.now(); return `<div class="card stack"><div class="row"><div class="avatar">${esc(String(c.name || '?').slice(0, 1))}</div><div class="grow"><b dir="auto">${esc(c.name || '?')}</b><div class="dim mono ellipsis">${esc(c.email || '')}</div></div>${pro ? '<span class="pill gold">Pro</span>' : `<span class="tag">${L('مجاني', 'Free')}</span>`}</div>
          <div class="dim">${L('رقم العميل', 'Customer ID')}: <span class="mono">${esc(c.cid || '-')}</span> · ${L('سجّل', 'Joined')} ${fmtDate(c.created_at)}${c.last_sign_in ? ` · ${L('آخر دخول', 'Last sign-in')} ${fmtDate(c.last_sign_in)}` : ''}${pro ? ` · Pro ${L('إلى', 'until')} ${fmtDate(c.pro_until)}` : ''}</div>
          <div class="actions">${c.email ? `<button class="btn sm" data-mail="${esc(c.email)}" data-name="${esc(c.name || '')}">${icon('mail')}${L('راسله', 'Email')}</button>` : ''}<button class="btn sm" data-newkey="${esc(c.cid || c.email || '')}" data-name="${esc(c.name || '')}">${icon('key')}${L('سوّ له مفتاح', 'Make a key')}</button>${S.staff.role === 'owner' ? `<button class="btn sm ${c.beta ? 'stop' : ''}" data-beta="${esc(c.cid || c.email || '')}" data-on="${c.beta ? 0 : 1}" data-name="${esc(c.name || '')}">${c.beta ? L('اسحب شارة بيتا', 'Remove Beta badge') : L('شارة مختبر بيتا', 'Beta tester badge')}</button>` : ''}</div>${c.beta ? `<div>${betaChip()}</div>` : ''}</div>`; }).join('')}
        ${S.custQ && !list.length && !S.teamLoading ? `<div class="card dim">${L('ما لقينا أحد.', 'Nobody found.')}</div>` : ''}`;
    } else {
      const q = String(S.keyQ || '').toLowerCase();
      const list = (S.keys || []).filter((k) => !q || [k.key_id, k.buyer, k.acct, k.note, k.by_name].some((x) => String(x || '').toLowerCase().includes(q))).slice(0, 100);
      body = `<input class="in" id="kq" placeholder="${L('ابحث باسم المشتري أو رقم المفتاح', 'Search buyer or key id')}" value="${esc(S.keyQ || '')}" autocomplete="off">
        <button class="btn primary block" data-newkey="">${icon('key')}${L('مفتاح جديد', 'New key')}</button>
        ${list.map((k) => { const life = !k.days; const can = S.staff.role === 'owner' || !life; return `<div class="card tight stack"><div class="row"><div class="grow"><b dir="auto">${esc(k.buyer || '?')}</b> <span class="dim">${life ? L('مدى الحياة', 'Lifetime') : `${esc(k.days)} ${L('يوم', 'days')}`}</span><div class="dim mono ellipsis">${esc(k.key_id)}</div><div class="dim">${fmtDate(k.created_at)} · ${L('من', 'by')} ${esc(k.by_name || '?')}</div></div>${k.revoked ? `<span class="tag red">${L('ملغي', 'Cancelled')}</span>` : `<span class="tag green">${L('شغال', 'Active')}</span>`}</div>
          ${can ? `<button class="btn sm ${k.revoked ? '' : 'stop'}" data-key="${esc(k.key_id)}" data-undo="${k.revoked ? 1 : 0}" data-buyer="${esc(k.buyer || '')}">${k.revoked ? L('رجّع المفتاح', 'Bring back') : L('حذف المفتاح', 'Delete key')}</button>` : ''}</div>`; }).join('') || `<div class="card dim">${S.teamLoading ? L('جاري التحميل...', 'Loading...') : L('ما فيه مفاتيح.', 'No keys.')}</div>`}`;
    }
    return `<header class="top"><div class="grow"><h1>${L('فريق قلعة', 'Qalaa team')}</h1><div class="sub">${esc(S.staff.name || '')} · ${role}</div></div><button class="btn icon ghost" id="teamRefresh" aria-label="${L('تحديث', 'Refresh')}">${icon('refresh')}</button></header>
      <main class="page fade-in"><div class="seg">${[['reports', L('البلاغات', 'Reports')], ['customers', L('العملاء', 'Customers')], ['keys', L('المفاتيح', 'Keys')]].map(([k, n]) => `<button data-tt="${k}" class="${S.teamTab === k ? 'on' : ''}">${n}</button>`).join('')}</div>${body}</main>`;
  }
  function bindTeam() {
    $$('[data-tt]').forEach((b) => (b.onclick = () => { S.teamTab = b.dataset.tt; render(); loadTeam(); }));
    if ($('#teamRefresh')) $('#teamRefresh').onclick = (e) => busy(e.currentTarget, loadTeam);
    if ($('#showClosed')) $('#showClosed').onchange = (e) => { S.showClosed = e.target.checked; loadTeam(); };
    $$('[data-rep]').forEach((b) => (b.onclick = () => busy(b, async () => { await rpc('qalaa_report_close', { p_id: Number(b.dataset.rep), p_reopen: b.dataset.open !== '1' }); toast(L('تم ✓', 'Done ✓'), 'ok'); await loadTeam(); })));
    if ($('#cf')) $('#cf').onsubmit = (e) => { e.preventDefault(); const q = $('#q').value.trim(); if (!q) return; S.custQ = q; $('#q').blur(); busy($('#cf button'), async () => { S.customers = await rpc('qalaa_customer_find', { p_q: q }); renderSoon(); }); };
    if ($('#kq')) $('#kq').oninput = (e) => { S.keyQ = e.target.value; clearTimeout(S.kqT); S.kqT = setTimeout(() => { const pos = e.target.selectionStart; e.target.blur(); render(); const k = $('#kq'); if (k) { k.focus(); k.setSelectionRange(pos, pos); } }, 350); };
    $$('[data-beta]').forEach((b) => (b.onclick = async () => {
      const on = b.dataset.on === '1', who = b.dataset.name || L('هذا العميل', 'this customer');
      if (!(await confirmSheet(on ? L(`تعطي ${who} شارة مختبر بيتا؟`, `Give ${who} the Beta tester badge?`) : L(`تسحب الشارة من ${who}؟`, `Remove the badge from ${who}?`), on ? L('تطلع له في قلعة مع رسالة شكر لما يتحدّث حسابه (خلال ساعات).', 'They see it in Qalaa with a thank-you message when their account refreshes (within hours).') : L('تختفي الشارة من حسابه.', 'The badge disappears from their account.'), on ? L('أعطه الشارة', 'Give badge') : L('اسحب الشارة', 'Remove badge'), !on))) return;
      busy(b, async () => { await rpc('qalaa_beta_set', { p_q: b.dataset.beta, p_on: on }); toast(L('تم ✓', 'Done ✓'), 'ok'); S.customers = await rpc('qalaa_customer_find', { p_q: S.custQ }); renderSoon(); });
    }));
    $$('[data-mail]').forEach((b) => (b.onclick = () => emailSheet(b.dataset.mail, b.dataset.name, b.dataset.rid || null)));
    $$('[data-newkey]').forEach((b) => (b.onclick = () => newKeySheet(b.dataset.newkey, b.dataset.name)));
    $$('[data-key]').forEach((b) => (b.onclick = async () => {
      const undo = b.dataset.undo === '1';
      if (!undo && !(await confirmSheet(L(`تحذف مفتاح ${b.dataset.buyer}؟`, `Delete ${b.dataset.buyer}'s key?`), L('المفتاح يوقف وبرنامجه يرجع مجاني خلال ساعات. تقدر ترجّعه بعدين لو غلطت.', 'The key stops and their app goes back to Free within hours. You can bring it back later.'), L('حذف المفتاح', 'Delete key'), true))) return;
      busy(b, async () => { await rpc('qalaa_key_revoke', { p_key_id: b.dataset.key, p_undo: undo }); toast(L('تم ✓', 'Done ✓'), 'ok'); await loadTeam(); });
    }));
  }

  // email from support@qalaa.org (supabase/qalaa-1.0.6.sql > qalaa_support_email)
  function emailSheet(to, name, reportId, preset) {
    const first = String(name || '').split(' ')[0];
    sheet(`<h2>${icon('mail')} ${L('إيميل من support@qalaa.org', 'Email from support@qalaa.org')}</h2>
      <div class="dim">${L('إلى', 'To')}: <span class="mono">${esc(to)}</span></div>
      <label class="f">${L('العنوان', 'Subject')}<input class="in" id="emS" maxlength="150" value="${esc(preset && preset.subject || (reportId ? L(`بخصوص بلاغك في قلعة #${reportId}`, `About your Qalaa report #${reportId}`) : L('من فريق قلعة', 'From the Qalaa team')))}"></label>
      <label class="f">${L('الرسالة', 'Message')}<textarea class="in" id="emB" rows="7" maxlength="8000" dir="auto">${esc(preset && preset.body || (first ? L(`أهلاً ${first}،\n\n`, `Hi ${first},\n\n`) : ''))}</textarea></label>
      <div class="dim">${L('يوصله من support@qalaa.org وردّه يرجع لنفس الإيميل. اسمك يطلع في آخر الرسالة.', 'It arrives from support@qalaa.org and replies come back there. Your name is added at the end.')}</div>
      <button class="btn primary block" id="emGo">${icon('mail')}${L('أرسل', 'Send')}</button>
      <a class="btn ghost sm" id="emApp" href="#">${L('أو افتحه في تطبيق الإيميل', 'Or open it in your email app')}</a>`, (p) => {
      const b = $('#emB', p); setTimeout(() => { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 250);
      $('#emApp', p).onclick = (e) => { e.preventDefault(); location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent($('#emS', p).value)}&body=${encodeURIComponent(b.value)}`; };
      $('#emGo', p).onclick = (e) => busy(e.currentTarget, async () => {
        const req = await rpc('qalaa_support_email', { p_to: to, p_subject: $('#emS', p).value, p_body: b.value, p_report: reportId ? Number(reportId) : null });
        let st = 'pending';
        for (let i = 0; i < 4 && st === 'pending'; i++) { await new Promise((r) => setTimeout(r, 1500)); try { st = await rpc('qalaa_support_email_status', { p_req: req }); } catch { st = 'pending'; } }
        if (String(st).startsWith('failed')) throw Object.assign(new Error(st), { i18n: { ar: `ما انرسل (${st.slice(7)}). جرّب تطبيق الإيميل.`, en: `Not sent (${st.slice(7)}). Try your email app.` } });
        closeSheet(); toast(L('انرسل الإيميل ✓', 'Email sent ✓'), 'ok');
      });
    });
  }
  // A new Pro key is signed on a PC that has the key tool (the signing key never leaves that PC).
  const keyPcs = () => Object.values(S.pcs).filter((p) => p.online && p.keys);
  function newKeySheet(lockTo, buyer) {
    const pcs = keyPcs();
    if (!pcs.length) {
      sheet(`<h2>${icon('key')} ${L('مفتاح جديد', 'New key')}</h2><div class="notice">${L('المفاتيح تنتوقّع في الكمبيوتر اللي فيه أداة المفاتيح، عشان مفتاح التوقيع ما يطلع منه أبد. شغّل هذا الكمبيوتر وبرنامج قلعة (1.0.6 أو أحدث) وجرّب مرة ثانية.', 'Keys are signed on the PC with the key tool, so the signing key never leaves it. Turn that PC and Qalaa (1.0.6 or newer) on and try again.')}</div><button class="btn block" data-no>${L('تمام', 'OK')}</button>`, (p) => { $('[data-no]', p).onclick = closeSheet; });
      return;
    }
    const support = S.staff && S.staff.role === 'support';
    const terms = [['day', L('يومي', 'Daily')], ['week', L('أسبوعي', 'Weekly')], ['month', L('شهري', 'Monthly')], ...(support ? [] : [['life', L('مدى الحياة', 'Lifetime')]])];
    let term = 'month';
    sheet(`<h2>${icon('key')} ${L('مفتاح Pro جديد', 'New Pro key')}</h2>
      ${pcs.length > 1 ? `<label class="f">${L('الكمبيوتر اللي يوقّع', 'Signing PC')}<select class="in" id="nkPc">${pcs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label>` : `<div class="dim">${L('يتوقّع في', 'Signed on')} <b>${esc(pcs[0].name)}</b></div>`}
      <label class="f">${L('اسم المشتري', 'Buyer name')}<input class="in" id="nkName" maxlength="40" value="${esc(buyer || '')}" dir="auto"></label>
      <div class="seg" id="nkTerm">${terms.map(([k, n]) => `<button type="button" data-t="${k}" class="${k === term ? 'on' : ''}">${n}</button>`).join('')}</div>
      <label class="f" id="nkCountL">${L('العدد', 'How many')}<input class="in" id="nkCount" type="number" min="1" max="12" value="1" inputmode="numeric"></label>
      <label class="f">${L('اربطه بحساب (إيميل أو رقم العميل) اختياري', 'Lock to an account (email or customer ID), optional')}<input class="in" id="nkLock" dir="ltr" value="${esc(lockTo || '')}" autocomplete="off"></label>
      <label class="f">${L('ملاحظة (اختياري)', 'Note (optional)')}<input class="in" id="nkNote" maxlength="80" dir="auto"></label>
      <label class="f">${L('كلمة مرور أداة المفاتيح', 'Key tool password')}<input class="in" id="nkPw" type="password" autocomplete="off" dir="ltr"></label>
      <div class="dim">${L('نفس كلمة المرور اللي تفتح فيها أداة المالك في الكمبيوتر. ما تنحفظ في الجوال.', 'The same password that opens the owner tool on the PC. It is not saved on the phone.')}</div>
      <div class="err" id="nkErr"></div>
      <button class="btn primary block" id="nkGo">${icon('key')}${L('سوّ المفتاح', 'Make the key')}</button>`, (p) => {
      const days = () => { const n = Math.max(1, Number($('#nkCount', p).value) || 1); return { day: n, week: 7 * n, month: 30 * n, life: 0 }[term]; };
      const upd = () => { $('#nkCountL', p).hidden = term === 'life'; $$('[data-t]', p).forEach((b) => b.classList.toggle('on', b.dataset.t === term)); $('#nkCount', p).max = { day: 30, week: 52, month: 12, life: 1 }[term]; };
      $$('[data-t]', p).forEach((b) => (b.onclick = () => { term = b.dataset.t; upd(); })); upd();
      $('#nkGo', p).onclick = (e) => {
        const name = $('#nkName', p).value.trim(); const password = $('#nkPw', p).value;
        if (!name) { $('#nkErr', p).textContent = L('اكتب اسم المشتري.', 'Write the buyer name.'); return; }
        if (!password) { $('#nkErr', p).textContent = L('اكتب كلمة مرور أداة المفاتيح.', 'Type the key tool password.'); return; }
        if (support && days() > 30) { $('#nkErr', p).textContent = L('مفاتيح خدمة العملاء إلى 30 يوم بس.', 'Support keys are up to 30 days.'); return; }
        $('#nkErr', p).textContent = '';
        busy(e.currentTarget, async () => {
          const pcId = $('#nkPc', p) ? $('#nkPc', p).value : pcs[0].id;
          try {
            const k = await ask(pcId, 'key-issue', { name, term, count: Number($('#nkCount', p).value) || 1, lockTo: $('#nkLock', p).value.trim(), note: $('#nkNote', p).value.trim(), password }, 25000);
            keyDoneSheet(k, $('#nkLock', p).value.trim());
            loadTeam();
          } catch (err) { $('#nkErr', p).textContent = errText(err); }
        });
      };
    });
  }
  function keyDoneSheet(k, lockTo) {
    const email = /@/.test(lockTo || '') ? lockTo : '';
    const plan = k.days ? L(`${k.days} يوم`, `${k.days} days`) : L('مدى الحياة', 'Lifetime');
    sheet(`<h2>${icon('check')} ${L('المفتاح جاهز', 'Key ready')}</h2>
      <div class="dim">${esc(k.name)} · ${plan}${k.exp ? ` · ${L('ينتهي', 'ends')} ${fmtDate(k.exp)}` : ''}</div>
      <div class="card tight mono" id="kdKey" style="word-break:break-all;font-size:12.5px;user-select:all">${esc(k.key)}</div>
      ${k.shared ? '' : `<div class="notice">${L('ما انضاف للسجل المشترك (النت؟). بيتزامن لاحقاً من الكمبيوتر.', 'Not added to the shared log yet (internet?). The PC will sync it later.')}</div>`}
      <div class="actions"><button class="btn" id="kdCopy">${L('نسخ', 'Copy')}</button>${navigator.share ? `<button class="btn" id="kdShare">${icon('share')}${L('مشاركة', 'Share')}</button>` : ''}</div>
      ${email ? '' : `<input class="in" id="kdTo" type="email" dir="ltr" placeholder="${L('إيميل المشتري', 'Buyer email')}" autocomplete="off">`}
      <button class="btn primary block" id="kdMail">${icon('mail')}${email ? L('أرسله له بالإيميل', 'Email it to them') : L('أرسله بالإيميل', 'Send by email')}</button>`, (p) => {
      const text = L(`مفتاح قلعة Pro (${plan}):\n${k.key}\n\nافتح قلعة ← الخطة والاشتراك ← الصق المفتاح.`, `Your Qalaa Pro key (${plan}):\n${k.key}\n\nOpen Qalaa → Plan & subscription → paste the key.`);
      $('#kdCopy', p).onclick = () => navigator.clipboard.writeText(k.key).then(() => toast(L('انتسخ ✓', 'Copied ✓'), 'ok')).catch(() => toast(L('ما قدر ينسخ، حدده يدوي.', 'Could not copy, select it by hand.'), 'err'));
      if ($('#kdShare', p)) $('#kdShare', p).onclick = () => navigator.share({ text }).catch(() => {});
      $('#kdMail', p).onclick = () => {
        if (email) emailSheet(email, k.name, null, { subject: L('مفتاح قلعة Pro حقك', 'Your Qalaa Pro key'), body: text });
        else { const to = ($('#kdTo', p).value || '').trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { toast(L('اكتب إيميل المشتري.', 'Write the buyer email.'), 'err'); return; } emailSheet(to, k.name, null, { subject: L('مفتاح قلعة Pro حقك', 'Your Qalaa Pro key'), body: text }); }
      };
    });
  }

  // ----- account / more -----
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; renderSoon(); });
  function morePage() {
    const u = S.user || {};
    const name = (u.user_metadata && u.user_metadata.name) || '';
    const pro = u.app_metadata && u.app_metadata.pro_until && Date.parse(u.app_metadata.pro_until) > Date.now();
    return `<header class="top"><div class="grow"><h1>${L('حسابي', 'Account')}</h1></div></header>
      <main class="page fade-in">
        <div class="card row"><div class="avatar" style="width:48px;height:48px;font-size:18px">${esc((name || u.email || '?').slice(0, 1).toUpperCase())}</div><div class="grow"><b dir="auto">${esc(name || L('بدون اسم', 'No name'))}</b><div class="dim mono ellipsis">${esc(u.email || '')}</div>${u.app_metadata && u.app_metadata.beta ? `<div style="margin-top:6px">${betaChip()}</div>` : ''}</div>${pro ? '<span class="pill gold">Pro</span>' : ''}</div>
        ${standalone() ? '' : `<div class="card stack"><b>${icon('phone')} ${L('ثبّت قلعة على جوالك', 'Install Qalaa on your phone')}</b>
          ${installEvt ? `<button class="btn primary" id="install">${L('ثبّت الحين', 'Install now')}</button>` : isIOS() ? `<ol class="steps"><li>${L('اضغط زر المشاركة', 'Tap the Share button')} ${icon('share')}</li><li>${L('اختر "إضافة إلى الشاشة الرئيسية"', 'Choose "Add to Home Screen"')}</li><li>${L('افتح قلعة من الأيقونة الجديدة', 'Open Qalaa from the new icon')}</li></ol>` : `<div class="dim">${L('من قائمة المتصفح اختر "تثبيت التطبيق" أو "إضافة للشاشة الرئيسية".', 'From the browser menu choose "Install app" or "Add to Home screen".')}</div>`}</div>`}
        <div class="card stack">
          <button class="btn" id="lng">${icon('globe')}${L('English', 'عربي')}</button>
          <a class="btn" href="mailto:support@qalaa.org">${icon('mail')}${L('تواصل مع الدعم', 'Contact support')}</a>
          <a class="btn" href="/" target="_blank" rel="noopener">${icon('castle')}qalaa.org</a>
          <button class="btn stop" id="out">${icon('out')}${L('تسجيل خروج', 'Sign out')}</button>
        </div>
        <div class="dim" style="text-align:center">${L('قلعة للجوال', 'Qalaa for phone')} ${VERSION} · ${L('الكونسول والملفات تبقى في الكمبيوتر عشان الأمان.', 'Console and files stay on the PC for safety.')}</div>
      </main>`;
  }
  function bindMore() {
    $('#lng').onclick = () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; store.set('qalaa.app.lang', S.lang); render(); };
    if ($('#install')) $('#install').onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); };
    $('#out').onclick = async () => {
      if (!(await confirmSheet(L('تسجّل خروج؟', 'Sign out?'), L('التنبيهات على هذا الجوال بتوقف.', 'Alerts on this phone will stop.'), L('خروج', 'Sign out'), true))) return;
      await enablePush(false).catch(() => {});
      await sb.auth.signOut().catch(() => {});
      localStorage.removeItem('qalaa.app.pcs'); localStorage.removeItem('qalaa.app.me'); S.pcs = {}; S.inbox = {}; S.staff = null;
    };
  }

  // ---------- start ----------
  sb.auth.onAuthStateChange((event, session) => {
    const prev = S.user && S.user.id;
    S.session = session; S.user = session ? session.user : null;
    if (S.user) {
      S.me = { name: (S.user.user_metadata && S.user.user_metadata.name) || '', email: S.user.email }; store.set('qalaa.app.me', S.me);
      if (prev !== S.user.id) { setTimeout(() => { connect(); loadStaff(); }, 0); }
      else if (event === 'TOKEN_REFRESHED') setTimeout(() => sb.realtime.setAuth(session.access_token), 0);
    } else if (prev) { if (S.ch) sb.removeChannel(S.ch); S.ch = null; S.chState = 'off'; S.tab = 'servers'; }
    renderSoon();
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.open && String(e.data.open).includes('#alerts')) { S.tab = 'alerts'; loadInbox(); render(); } });
  }
  if (location.hash === '#alerts') S.tab = 'alerts';
  // coming back to the app: reconnect if the phone slept
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !S.user) return;
    if (!S.ch || S.chState !== 'on') connect();
    else for (const pc of Object.values(S.pcs)) if (pc.online) ask(pc.id, 'state').then((d) => onState({ pc: pc.id, ...d })).catch(() => {});
    if (S.tab === 'alerts') loadInbox();
  });
  setInterval(() => { if (S.tab === 'servers' && document.visibilityState === 'visible') renderSoon(); }, 30000); // refresh "up for" times
  sb.auth.getSession().then(({ data }) => { if (!data.session) render(); });
})();
