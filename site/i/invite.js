// Qalaa invite page: https://qalaa.org/i/<code>
// Reads ONE invite card from Supabase (qalaa_invite_get) that the host's Qalaa app keeps fresh.
'use strict';
(function () {
  const SB = 'https://zwwnxondttdthxojoyxw.supabase.co';
  const KEY = 'sb_publishable_ygKP8XUQNYxEGrtS1pNbcQ_ZTVwrJty';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

  const m = /^\/i\/([A-Za-z0-9]{6,16})\/?$/.exec(location.pathname);
  const code = m ? m[1] : (new URLSearchParams(location.search).get('c') || '').replace(/[^A-Za-z0-9]/g, '');
  let lang = store.get('qalaa.lang') || null;
  let d = null; let showPass = false; let sent = {};

  async function rpc(fn, body) {
    const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }

  const T = {
    ar: {
      from: '{n} يدعوك 🎮', invited: 'وصلتك دعوة 🎮', play: 'تعال العب {g}', players: 'لاعب داخل', of: 'من',
      st: { online: 'شغّال الحين', offline: 'طافي', starting: 'يشتغل…', stopping: 'يطفي…', sleeping: 'نايم 💤 (يصحى أول ما تدخل)', installing: 'يتثبت…', updating: 'يتحدث…', unknown: 'جهاز صاحب السيرفر مطفي' },
      addr: 'عنوان الدخول', searchName: 'ابحث بهذا الاسم داخل اللعبة', copy: 'نسخ', copied: 'انسخ ✓', host: 'العنوان', port: 'المنفذ',
      steam: 'ادخل الحين من ستيم', fivem: 'ادخل الحين من FiveM', how: 'طريقة الدخول', pass: 'كلمة السر', passShow: 'اعرض', passAsk: 'السيرفر عليه كلمة سر، اطلبها من اللي دعاك.',
      about: 'عن السيرفر', discord: 'ديسكورد السيرفر', coming: 'أنا جاي 🎮', comingSent: 'وصل! صاحب السيرفر عرف إنك جاي ✓', askStart: 'اطلب تشغيل السيرفر',
      askSent: 'وصل طلبك لصاحب السيرفر ✓', yourName: 'اسمك (اختياري)', tooMany: 'انتظر شوي وجرب مرة ثانية.',
      ends: 'الدعوة تنتهي', never: '', notFound: 'الدعوة انتهت أو انلغت', notFoundT: 'اطلب من خويك رابط دعوة جديد من برنامج قلعة.', bad: 'الرابط ناقص', badT: 'افتح الرابط كامل مثل ما وصلك.',
      net: 'ما قدرنا نفتح الدعوة', netT: 'تأكد من النت وحدّث الصفحة.', foot: 'سيرفرات تستضيفها بنفسك مع قلعة', offNote: 'آخر تحديث من جهازه قبل {m} دقيقة.',
      offTip: 'السيرفر طافي الحين. اضغط «اطلب تشغيل السيرفر» ويوصله إشعار.', ztTitle: 'أول شي: ZeroTier (مرة وحدة بس)', zt1: 'ثبّت ZeroTier من', zt2: 'افتحه، اضغط Join New Network والصق هذا الرقم:', zt3: 'انتظر صاحب السيرفر يقبلك، وبعدها ادخل على العنوان اللي تحت.', lang: 'English', want: 'تبي سيرفر لك ولربعك؟ حمّل قلعة مجاناً',
    },
    en: {
      from: '{n} invited you 🎮', invited: 'You got an invite 🎮', play: 'Come play {g}', players: 'playing', of: 'of',
      st: { online: 'Online now', offline: 'Offline', starting: 'Starting…', stopping: 'Stopping…', sleeping: 'Sleeping 💤 (wakes when you join)', installing: 'Installing…', updating: 'Updating…', unknown: "The host's PC is off" },
      addr: 'Join address', searchName: 'Search this name in the game', copy: 'Copy', copied: 'Copied ✓', host: 'Address', port: 'Port',
      steam: 'Join now with Steam', fivem: 'Join now with FiveM', how: 'How to join', pass: 'Password', passShow: 'Show', passAsk: 'This server has a password, ask the person who invited you.',
      about: 'About the server', discord: 'Server Discord', coming: "I'm coming 🎮", comingSent: 'Sent! The host knows you are coming ✓', askStart: 'Ask to start the server',
      askSent: 'Your request reached the host ✓', yourName: 'Your name (optional)', tooMany: 'Wait a bit and try again.',
      ends: 'Invite ends', never: '', notFound: 'This invite ended or was cancelled', notFoundT: 'Ask your friend for a new invite link from the Qalaa app.', bad: 'Incomplete link', badT: 'Open the full link exactly as you got it.',
      net: 'Could not open the invite', netT: 'Check your internet and refresh the page.', foot: 'Self-hosted game servers with Qalaa', offNote: 'Last update from their PC {m} min ago.',
      offTip: 'The server is off right now. Press "Ask to start the server" and the host gets a notification.', ztTitle: 'First: ZeroTier (only once)', zt1: 'Install ZeroTier from', zt2: 'Open it, press Join New Network and paste this number:', zt3: 'Wait for the host to accept you, then join the address below.', lang: 'العربية', want: 'Want a server for you and your friends? Get Qalaa free',
    },
  };
  // join steps per game ({a} = address or name)
  const STEPS = {
    minecraft: { ar: ['افتح ماينكرافت Java Edition', 'اضغط Multiplayer ثم Add Server', 'الصق العنوان في Server Address واضغط Done', 'اختار السيرفر واضغط Join Server'], en: ['Open Minecraft Java Edition', 'Press Multiplayer, then Add Server', 'Paste the address in Server Address and press Done', 'Pick the server and press Join Server'] },
    'ark-sa': { ar: ['افتح ARK: Survival Ascended واضغط Join Game', 'غيّر الفلتر من Official إلى Unofficial', 'اكتب اسم السيرفر في البحث', 'اضغط على السيرفر ثم Join'], en: ['Open ARK: Survival Ascended and press Join Game', 'Switch the filter from Official to Unofficial', 'Type the server name in search', 'Pick the server and press Join'] },
    'ark-se': { ar: ['افتح ARK: Survival Evolved واضغط Join ARK', 'غيّر Session Filter إلى Unofficial', 'فعّل Show Password Protected إذا عليه كلمة سر', 'اكتب اسم السيرفر في Name Filter وادخل'], en: ['Open ARK: Survival Evolved and press Join ARK', 'Set Session Filter to Unofficial', 'Tick Show Password Protected if it has a password', 'Type the server name in Name Filter and join'] },
    valheim: { ar: ['افتح Valheim واضغط Start Game', 'اختار شخصيتك ثم تبويب Join Game', 'اضغط Add server والصق العنوان', 'اضغط Connect'], en: ['Open Valheim and press Start Game', 'Pick your character, then the Join Game tab', 'Press Add server and paste the address', 'Press Connect'] },
    rust: { ar: ['افتح Rust', 'اضغط F1 عشان يفتح الكونسول', 'اكتب client.connect ثم مسافة والعنوان', 'اضغط Enter'], en: ['Open Rust', 'Press F1 to open the console', 'Type client.connect, a space, then the address', 'Press Enter'] },
    palworld: { ar: ['افتح Palworld واضغط Join Multiplayer Game', 'تحت في الخانة الصق العنوان', 'اضغط Connect'], en: ['Open Palworld and press Join Multiplayer Game', 'Paste the address in the box at the bottom', 'Press Connect'] },
    zomboid: { ar: ['افتح Project Zomboid واضغط Join', 'حط العنوان في IP والمنفذ في Port', 'اكتب اسم مستخدم جديد وكلمة سر لك', 'اضغط Join Server'], en: ['Open Project Zomboid and press Join', 'Put the address in IP and the port in Port', 'Type a new username and password for yourself', 'Press Join Server'] },
    terraria: { ar: ['افتح Terraria واضغط Multiplayer', 'اضغط Join via IP واختار شخصيتك', 'اكتب العنوان ثم المنفذ'], en: ['Open Terraria and press Multiplayer', 'Press Join via IP and pick your character', 'Type the address, then the port'] },
    sotf: { ar: ['افتح Sons of the Forest واضغط Multiplayer', 'اضغط Join ثم Dedicated', 'ابحث باسم السيرفر أو أضفه بالعنوان', 'اضغط Join'], en: ['Open Sons of the Forest and press Multiplayer', 'Press Join, then Dedicated', 'Search the server name or add it by address', 'Press Join'] },
    gmod: { ar: ["افتح Garry's Mod", 'اضغط ~ عشان يفتح الكونسول', 'اكتب connect ثم مسافة والعنوان واضغط Enter'], en: ["Open Garry's Mod", 'Press ~ to open the console', 'Type connect, a space, the address and press Enter'] },
    fivem: { ar: ['افتح FiveM', 'اضغط F8', 'اكتب connect ثم مسافة والعنوان واضغط Enter'], en: ['Open FiveM', 'Press F8', 'Type connect, a space, the address and press Enter'] },
    gtasa: { ar: ['افتح لانشر open.mp أو SA-MP', 'اضغط Add Server', 'الصق العنوان واضغط Connect'], en: ['Open the open.mp or SA-MP launcher', 'Press Add Server', 'Paste the address and press Connect'] },
    beammp: { ar: ['افتح لانشر BeamMP', 'اضغط Direct Connect', 'حط العنوان والمنفذ واضغط Connect'], en: ['Open the BeamMP launcher', 'Press Direct Connect', 'Enter the address and port and press Connect'] },
    sdtd: { ar: ['افتح 7 Days to Die واضغط Join a Game', 'اضغط Connect to IP', 'حط العنوان والمنفذ واضغط Connect'], en: ['Open 7 Days to Die and press Join a Game', 'Press Connect to IP', 'Enter the address and port and press Connect'] },
    satisfactory: { ar: ['افتح Satisfactory واضغط Server Manager', 'اضغط Add Server', 'حط العنوان والمنفذ واضغط Confirm', 'ادخل من القائمة'], en: ['Open Satisfactory and press Server Manager', 'Press Add Server', 'Enter the address and port and press Confirm', 'Join from the list'] },
    enshrouded: { ar: ['افتح Enshrouded واضغط Play ثم Join', 'ابحث باسم السيرفر', 'اضغط عليه وادخل'], en: ['Open Enshrouded, press Play, then Join', 'Search the server name', 'Pick it and join'] },
    vrising: { ar: ['افتح V Rising واضغط Online Play', 'اضغط Find Servers ثم Direct Connect', 'الصق العنوان واضغط Connect'], en: ['Open V Rising and press Online Play', 'Press Find Servers, then Direct Connect', 'Paste the address and press Connect'] },
    unturned: { ar: ['افتح Unturned واضغط Play ثم Connect', 'حط العنوان في IP والمنفذ في Port', 'اضغط Connect'], en: ['Open Unturned, press Play, then Connect', 'Put the address in IP and the port in Port', 'Press Connect'] },
    cs2: { ar: ['افتح Counter-Strike 2', 'اضغط ~ عشان يفتح الكونسول', 'اكتب connect ثم مسافة والعنوان واضغط Enter'], en: ['Open Counter-Strike 2', 'Press ~ to open the console', 'Type connect, a space, the address and press Enter'] },
    tf2: { ar: ['افتح Team Fortress 2', 'اضغط ~ عشان يفتح الكونسول', 'اكتب connect ثم مسافة والعنوان واضغط Enter'], en: ['Open Team Fortress 2', 'Press ~ to open the console', 'Type connect, a space, the address and press Enter'] },
    l4d2: { ar: ['افتح Left 4 Dead 2', 'اضغط ~ عشان يفتح الكونسول', 'اكتب connect ثم مسافة والعنوان واضغط Enter'], en: ['Open Left 4 Dead 2', 'Press ~ to open the console', 'Type connect, a space, the address and press Enter'] },
    _name: { ar: ['افتح اللعبة وروح لقائمة السيرفرات', 'ابحث باسم السيرفر', 'اضغط عليه وادخل'], en: ['Open the game and go to the server list', 'Search the server name', 'Pick it and join'] },
    _ark: { ar: ['افتح ارك', 'اضغط زر ~ عشان يفتح الكونسول', 'اكتب open ثم مسافة والعنوان واضغط Enter'], en: ['Open ARK', 'Press ~ to open the console', 'Type open, a space, the address and press Enter'] },
    _addr: { ar: ['افتح اللعبة وروح لقائمة السيرفرات', 'دوّر على الدخول المباشر (Direct Connect أو Add Server)', 'الصق العنوان وادخل'], en: ['Open the game and go to the server list', 'Find direct connect (Direct Connect or Add Server)', 'Paste the address and join'] },
  };

  const L = () => T[lang] || T.ar;
  function applyLang() {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    $('lang').textContent = L().lang; $('brandT').textContent = lang === 'ar' ? 'قلعة' : 'Qalaa'; $('foot').textContent = L().foot;
  }
  function art(a) {
    if (/^bundled:(minecraft|unturned)$/.test(a || '')) return `/i/art/${a.slice(8)}-header.jpg`;
    const s = /^steam:(\d{1,9})$/.exec(a || ''); return s && !['12120', '271590'].includes(s[1]) ? `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${s[1]}/header.jpg` : '';
  }
  function fmtEnd(iso) {
    try { return new Date(iso).toLocaleString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return iso; }
  }
  function stateOf() {
    const age = (Date.parse(d.now) - Date.parse(d.updated_at)) / 60000;
    return { status: age > 5 ? 'unknown' : d.status, age: Math.round(age) };
  }
  // only real Discord invite links (1.0.13)
  function dc(u) { u = String(u || '').trim(); return /^https:\/\/(discord\.gg|(www\.)?discord(app)?\.com\/invite)\/[\w-]{2,40}\/?$/i.test(u) ? u : ''; }
  function msgBox(ic, h, p) { $('card').innerHTML = `<div class="center"><div class="big-ic">${ic}</div><h1 style="margin-top:14px">${esc(h)}</h1><p class="muted">${esc(p)}</p><p style="margin-top:22px"><a class="btn primary" href="/">${esc(L().want)}</a></p></div>`; }

  function draw() {
    if (!d) return;
    const t = L(); const sx = stateOf(); const st = sx.status;
    // 1.0.18: ZeroTier invites come as "zt:<network id> <ip:port>"
    const ztm = /^zt:([0-9a-f]{16}) (.+)$/.exec(d.address || '');
    if (ztm) { d.zt = ztm[1]; d.address = ztm[2]; d.by_name = false; }
    const steps = /^ark/.test(d.game) && !d.by_name ? STEPS._ark : STEPS[d.game] || (d.by_name ? STEPS._name : STEPS._addr);
    const hp = /^(.+):(\d{2,5})$/.exec(d.address || '');
    const pic = art(d.art);
    document.title = `${d.name} | Qalaa قلعة`;
    $('card').innerHTML = `
      <div class="hero" ${pic ? `style="background-image:url('${esc(pic)}')"` : ''}>${d.host ? `<span class="from">${esc(t.from.replace('{n}', d.host))}</span>` : `<span class="from">${esc(t.invited)}</span>`}</div>
      <div class="body">
        <div><div class="game">${esc(t.play.replace('{g}', d.game_name || d.game))}</div><h1 dir="ltr" style="text-align:start">${esc(d.name)}</h1></div>
        <div class="row">
          <span class="pill ${esc(st)}"><i></i>${esc(t.st[st] || st)}</span>
          ${st !== 'unknown' ? `<span class="pill">👥 <b>${Number(d.players) || 0}</b>${d.max_players ? ` ${esc(t.of)} ${Number(d.max_players)}` : ''} ${esc(t.players)}</span>` : ''}
        </div>
        ${st === 'unknown' ? `<div class="dim">${esc(t.offNote.replace('{m}', sx.age))}</div>` : ''}
        ${d.about ? `<div class="box"><div class="label">${esc(t.about)}</div><div class="sec" dir="auto">${esc(d.about)}</div></div>` : ''}
        ${d.zt ? `<div class="box"><div class="label">🛰️ ${esc(t.ztTitle)}</div><ol class="steps" style="margin-top:6px"><li>${esc(t.zt1)} <a href="https://www.zerotier.com/download/" target="_blank" rel="noopener noreferrer">zerotier.com/download</a></li><li>${esc(t.zt2)}</li></ol><div class="addr"><code id="ztn">${esc(d.zt)}</code><button id="ztc" type="button">${esc(t.copy)}</button></div><div class="dim">${esc(t.zt3)}</div></div>` : ''}
        <div class="box">
          <div class="label">${esc(d.by_name ? t.searchName : t.addr)}</div>
          <div class="addr"><code id="ad">${esc(d.address || '—')}</code>${d.address ? `<button id="cp" type="button">${esc(t.copy)}</button>` : ''}</div>
          ${hp && !d.by_name ? `<div class="dim parts">${esc(t.host)}: <b dir="ltr">${esc(hp[1])}</b> · ${esc(t.port)}: <b dir="ltr">${esc(hp[2])}</b></div>` : ''}
        </div>
        ${d.steam_connect && d.address ? `<a class="btn primary big" href="steam://connect/${esc(d.address)}">▶ ${esc(t.steam)}</a>` : ''}
        ${d.game === 'fivem' && d.address ? `<a class="btn primary big" href="fivem://connect/${esc(d.address)}">▶ ${esc(t.fivem)}</a>` : ''}
        ${d.has_password ? `<div class="box"><div class="label">🔑 ${esc(t.pass)}</div>${d.password ? `<div class="addr"><code class="pass" id="pw">${showPass ? esc(d.password) : '••••••'}</code><button id="pwB" type="button">${esc(showPass ? t.copy : t.passShow)}</button></div>` : `<div class="muted">${esc(t.passAsk)}</div>`}</div>` : ''}
        <div><div class="label" style="color:var(--ink2);font-weight:500">${esc(t.how)}</div><ol class="steps">${steps[lang].map((x) => `<li>${esc(x)}</li>`).join('')}</ol></div>
        <div class="grid" style="display:grid;gap:10px">
          <input class="name" id="who" maxlength="32" placeholder="${esc(t.yourName)}" value="${esc(store.get('qalaa.inviteName') || '')}">
          <div class="row" style="flex-wrap:nowrap">
            <button class="sand big" id="coming" type="button" ${sent.coming ? 'disabled' : ''}>${esc(t.coming)}</button>
            ${st !== 'online' && st !== 'starting' ? `<button class="big" id="askStart" type="button" ${sent.start ? 'disabled' : ''}>${esc(t.askStart)}</button>` : ''}
          </div>
          <div class="ok-msg ${sent.msg ? '' : 'hidden'}" id="okm">${esc(sent.msg || '')}</div>
          ${st === 'offline' ? `<div class="dim" style="text-align:center">${esc(t.offTip)}</div>` : ''}
        </div>
        ${dc(d.discord) ? `<a class="btn dc big" href="${esc(dc(d.discord))}" target="_blank" rel="noopener noreferrer">💬 ${esc(t.discord)}</a>` : ''}
        ${d.expires_at ? `<div class="dim" style="text-align:center">${esc(t.ends)}: ${esc(fmtEnd(d.expires_at))}</div>` : ''}
        <a class="dim" style="text-align:center;text-decoration:none" href="/">🏰 ${esc(t.want)}</a>
      </div>`;
    const copy = (txt, b) => { (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => { b.textContent = t.copied; setTimeout(() => { b.textContent = t.copy; }, 1500); }).catch(() => window.prompt('', txt)); };
    if ($('cp')) $('cp').onclick = (e) => copy(d.address, e.currentTarget);
    if ($('ztc')) $('ztc').onclick = (e) => copy(d.zt, e.currentTarget);
    if ($('pwB')) $('pwB').onclick = (e) => { if (!showPass) { showPass = true; draw(); } else copy(d.password, e.currentTarget); };
    const ping = (kind) => async (e) => {
      const who = $('who').value.trim().slice(0, 32); store.set('qalaa.inviteName', who);
      e.currentTarget.disabled = true;
      try { const ok = await rpc('qalaa_invite_ping', { p_code: code, p_kind: kind, p_who: who }); sent[kind] = true; sent.msg = ok ? (kind === 'start' ? t.askSent : t.comingSent) : t.tooMany; } catch (err) { sent.msg = t.netT; e.currentTarget.disabled = false; }
      draw();
    };
    $('coming').onclick = ping('coming');
    if ($('askStart')) $('askStart').onclick = ping('start');
  }

  async function load(first) {
    try {
      const r = await rpc('qalaa_invite_get', { p_code: code, p_open: !!first });
      if (!r) { d = null; return msgBox('⌛', L().notFound, L().notFoundT); }
      if (!picked && !d) { lang = r.lang === 'en' ? 'en' : 'ar'; applyLang(); }
      d = r;
      if (document.activeElement && document.activeElement.id === 'who') return; // don't redraw while typing
      draw();
    } catch (e) { if (first) msgBox('📡', L().net, L().netT); }
  }

  $('lang').onclick = () => { lang = lang === 'en' ? 'ar' : 'en'; store.set('qalaa.lang', lang); applyLang(); if (d) draw(); else if (!code) msgBox('🔗', L().bad, L().badT); else load(false); };
  const picked = !!lang; if (!lang) lang = 'ar';
  applyLang();
  if (!code) { msgBox('🔗', L().bad, L().badT); return; }
  // count one open per browser per invite
  const seen = store.get('qalaa.inv.' + code);
  load(!seen).then(() => store.set('qalaa.inv.' + code, '1'));
  setInterval(() => { if (!document.hidden) load(false); }, 20000);
})();
