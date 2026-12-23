/* مكتبتك الجامعية — daftar library, built on Supabase */
(function () {
  'use strict';

  // Take the recovery tokens out of the URL ourselves, before supabase-js touches it.
  var recoveryHash = /(^|[#&])type=recovery/.test(window.location.hash || '');
  if (recoveryHash) {
    try {
      var _hp = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
      if (_hp.get('access_token')) {
        sessionStorage.setItem('daftar:recovery', JSON.stringify({
          access_token: _hp.get('access_token'),
          refresh_token: _hp.get('refresh_token')
        }));
      }
      history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (e) {}
  }

  var SUPABASE_URL = 'https://osojmovarfjjdlmehion.supabase.co';
  var SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9zb2ptb3ZhcmZqamRsbWVoaW9uIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwNTA3NjQsImV4cCI6MjExMzYyNjc2NH0.4EbHoGmymSLcC6vrO1pT0iW_Uf8HRKtolG50wvIMtQM';

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  var SUBJECTS = [
    { name: 'البرمجة', img: '0.webp', c: 0 },
    { name: 'اللغة الإنجليزية', img: '1.webp', c: 1 },
    { name: 'الرياضيات', img: '2.webp', c: 2 },
    { name: 'الذكاء الاصطناعي', img: '3.webp', c: 3 },
    { name: 'أساسيات الحاسب', img: '4.webp', c: 4 },
    { name: 'الفيزياء', img: '5.webp', c: 5 },
    { name: 'الإلكترونيات', img: '6.webp', c: 6 }
  ];
  var CATS = [
    { id: '', label: 'الكل', icon: 'layers' },
    { id: 'lecture', label: 'محاضرات', icon: 'book' },
    { id: 'section', label: 'سكاشن', icon: 'users' },
    { id: 'reference', label: 'مراجع', icon: 'library' },
    { id: 'summary', label: 'ملخصات', icon: 'file-text' },
    { id: 'past_exam', label: 'امتحانات سابقة', icon: 'clipboard' },
    { id: 'video', label: 'فيديوهات', icon: 'video' }
  ];
  var CAT_LABEL = { lecture: 'محاضرة', section: 'سكشن', reference: 'مرجع', summary: 'ملخص', past_exam: 'امتحان سابق', video: 'فيديو' };
  var YEAR_LABEL = { 1: 'السنة الأولى', 2: 'السنة الثانية', 3: 'السنة الثالثة', 4: 'السنة الرابعة' };
  var MAX_BYTES = 26214400;
  var SITE_URL = 'https://sems000.github.io/yalla-nzaker/';

  // If the site is already open in a tab and a recovery link is pasted into it,
  // the browser does not reload; catch that and reload so the link is honoured.
  window.addEventListener('hashchange', function () {
    if (/(^|[#&])type=recovery/.test(window.location.hash || '')) window.location.reload();
  });

  var state = {
    ready: false,
    recovery: false,
    session: null,
    profile: null,
    isAdmin: false,
    files: [],
    names: {},
    urls: {},
    view: 'home',
    subject: '',
    category: '',
    year: '',
    sort: 'new',
    layout: 'grid',
    q: '',
    bookmarks: new Set(),
    aiAvail: false,
    usage: null,
    accounts: null,
    adminTab: 'files',
    readerViewer: null,
    deepLinkDone: false,
    sessionDraft: { subject: '', reason: 'exam', count: 3, picked: [] },
    picked: [],
    pending: null
  };

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // Answers sometimes come back with LaTeX ("$\lim_{x \to c} f(x)=L$").
  // Show readable text instead of dollar signs and backslash commands.
  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '+': '⁺', '-': '⁻', 'n': 'ⁿ', 'i': 'ⁱ' };
  var SYM = {
    lim: 'lim', to: '→', rightarrow: '→', leftarrow: '←', times: '×', div: '÷', cdot: '·', pm: '±',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', neq: '≠', ne: '≠', approx: '≈', infty: '∞', sum: '∑', prod: '∏',
    int: '∫', partial: '∂', sqrt: '√', pi: 'π', theta: 'θ', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ',
    Delta: 'Δ', lambda: 'λ', mu: 'μ', sigma: 'σ', Sigma: 'Σ', omega: 'ω', Omega: 'Ω', phi: 'φ', varphi: 'φ',
    angle: '∠', perp: '⊥', parallel: '∥', therefore: '∴', because: '∵', in: '∈', notin: '∉', subset: '⊂',
    cup: '∪', cap: '∩', forall: '∀', exists: '∃', equiv: '≡', sim: '∼', cdots: '⋯', ldots: '…', dots: '…',
    quad: ' ', qquad: '  ', left: '', right: '', displaystyle: '', text: '', mathrm: '', mathbf: '',
    operatorname: '', sin: 'sin', cos: 'cos', tan: 'tan', log: 'log', ln: 'ln', exp: 'exp', max: 'max', min: 'min'
  };
  function tidyMath(s) {
    s = String(s == null ? '' : s);
    if (s.indexOf('\\') < 0 && s.indexOf('$') < 0) return s;
    s = s.replace(/\$\$?/g, '').replace(/\\[()\[\]]/g, '');
    for (var i = 0; i < 3; i++) s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '$1 ÷ $2');
    s = s.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)');
    s = s.replace(/\^\{([^{}]*)\}|\^(\S)/g, function (m, a, b) {
      var t = a != null ? a : b;
      if (/^[0-9+\-ni]+$/.test(t)) return t.split('').map(function (c) { return SUP[c] || c; }).join('');
      return '^' + t;
    });
    s = s.replace(/_\{([^{}]*)\}/g, '_$1');
    s = s.replace(/\\([A-Za-z]+)/g, function (m, name) {
      return Object.prototype.hasOwnProperty.call(SYM, name) ? SYM[name] : '';
    });
    s = s.replace(/\\[,;:! ]/g, ' ').replace(/\\/g, '');
    return s.replace(/[ \t]{2,}/g, ' ');
  }

  function fmtSize(b) {
    b = Number(b) || 0;
    if (b >= 1048576) return (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }
  function fmtDate(iso) {
    try {
      return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
    } catch (e) { return ''; }
  }
  function cairoToday() {
    try { return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }); } catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function cairoYear() {
    try { return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Africa/Cairo', year: 'numeric' }).format(new Date())); }
    catch (e) { return new Date().getFullYear(); }
  }
  function icon(name, cls) {
    var d = {
      book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
      upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
      bookmark: '<path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
      link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
      eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
      download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
      trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
      grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
      list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
      moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
      menu: '<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>',
      x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
      'chevron-down': '<path d="m6 9 6 6 6-6"/>',
      'file-text': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h8"/>',
      user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
      shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
      sparkles: '<path d="m12 3 1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/><path d="M18 15l.9 2.1 2.1.9-2.1.9L18 21l-.9-2.1-2.1-.9 2.1-.9z"/>',
      logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
      check: '<path d="M20 6 9 17l-5-5"/>',
      alert: '<path d="M12 9v4"/><path d="M12 17h.01"/><circle cx="12" cy="12" r="9"/>',
      video: '<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-3v10l-6-3z"/>',
      library: '<path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="m17 5 3.5 15"/>',
      layers: '<path d="m12 2 9 5-9 5-9-5 9-5z"/><path d="m3 12 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
      clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
      'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="m10 17 5-5-5-5"/><path d="M15 12H3"/>',
      expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
      users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>',
      loader: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>'
    }[name] || '';
    return '<svg class="lucide ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  }
  function toast(msg, ok) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.innerHTML = icon(ok === false ? 'alert' : 'check') + '<span>' + esc(msg) + '</span>';
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 4200);
  }

  /* ---------- data ---------- */
  function bmKey() { return 'daftar:bm:' + (state.session ? state.session.user.id : 'guest'); }
  function loadBookmarks() {
    try { state.bookmarks = new Set(JSON.parse(localStorage.getItem(bmKey()) || '[]')); }
    catch (e) { state.bookmarks = new Set(); }
  }
  function saveBookmarks() {
    try { localStorage.setItem(bmKey(), JSON.stringify(Array.from(state.bookmarks))); } catch (e) {}
  }

  async function loadProfile() {
    var uid = state.session.user.id;
    var r = await sb.from('profiles_with_year').select('id,display_name,enrolment_year,role,ai_daily_limit,academic_year').eq('id', uid).maybeSingle();
    if (r.error) { console.warn('profile', r.error.message); return; }
    state.profile = r.data || null;
    state.isAdmin = !!(r.data && r.data.role === 'admin');
    // students only ever see their own academic year; admins keep the full filter
    if (!state.isAdmin) state.year = String((r.data && r.data.academic_year) || 1);
    else if (state.year === '') state.year = '';
  }

  async function loadFiles() {
    var r = await sb.from('files')
      .select('id,title,subject,category,academic_year,owner_id,storage_path,size_bytes,created_at')
      .order('created_at', { ascending: false });
    if (r.error) { toast('مش قادر أجيب الملفات: ' + r.error.message, false); state.files = []; return; }
    state.files = r.data || [];
    await loadNames();
  }

  async function loadNames() {
    var ids = [];
    state.files.forEach(function (f) { if (f.owner_id && ids.indexOf(f.owner_id) < 0) ids.push(f.owner_id); });
    if (!ids.length) return;
    var r = await sb.from('directory').select('id,display_name').in('id', ids);
    if (r.error) { console.warn('directory', r.error.message); return; }
    (r.data || []).forEach(function (row) { state.names[row.id] = row.display_name; });
  }

  async function loadUsage() {
    var uid = state.session.user.id;
    var r = await sb.from('usage').select('ai_calls,usage_date').eq('user_id', uid).eq('usage_date', cairoToday()).maybeSingle();
    state.usage = r.error ? null : (r.data || { ai_calls: 0 });
  }

  async function loadAccounts() {
    if (!state.isAdmin) { state.accounts = []; return; }
    var r = await sb.rpc('admin_accounts');
    state.accounts = r.error ? [] : (r.data || []);
  }

  async function checkAI() {
    try {
      var res = await fetch(SUPABASE_URL + '/functions/v1/ai', { headers: { apikey: SUPABASE_KEY } });
      state.aiAvail = res.status !== 404;
    } catch (e) { state.aiAvail = false; }
  }

  function ownerName(id) {
    if (state.profile && id === state.profile.id) return state.profile.display_name || 'أنا';
    return state.names[id] || 'طالب';
  }
  function isMine(f) { return !!(state.profile && f.owner_id === state.profile.id); }
  function canDelete(f) { return isMine(f) || state.isAdmin; }

  async function signedUrl(path, download) {
    var key = path + (download ? ':dl' : '');
    if (state.urls[key] && state.urls[key].exp > Date.now() + 60000) return state.urls[key].url;
    var opts = download ? { download: true } : undefined;
    var r = await sb.storage.from('library').createSignedUrl(path, 3600, opts);
    if (r.error) throw r.error;
    state.urls[key] = { url: r.data.signedUrl, exp: Date.now() + 3000000 };
    return r.data.signedUrl;
  }

  async function doUpload(file, meta) {
    var uid = state.session.user.id;
    var isVid = meta.category === 'video' || /^video\//.test(file.type || '');
    var path = uid + '/' + (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())) + (isVid ? '.mp4' : '.pdf');
    var up = await sb.storage.from('library').upload(path, file, { contentType: isVid ? 'video/mp4' : 'application/pdf', upsert: false });
    if (up.error) throw up.error;
    var ins = await sb.from('files').insert({
      title: meta.title, subject: meta.subject, category: meta.category,
      academic_year: meta.year, storage_path: path, size_bytes: file.size
    }).select('id').single();
    if (ins.error) {
      await sb.storage.from('library').remove([path]);
      throw ins.error;
    }
    return ins.data;
  }

  async function doDelete(f) {
    var r = await sb.from('files').delete().eq('id', f.id).select('id');
    if (r.error) throw r.error;
    if (!r.data || !r.data.length) throw new Error('مش مسموح لك تحذف الملف ده');
    await sb.storage.from('library').remove([f.storage_path]);
  }

  /* ---------- rendering ---------- */
  function headerHTML() {
    var name = state.profile ? state.profile.display_name : '';
    var yr = state.profile ? state.profile.academic_year : 1;
    return '<header><div class="wrap header">' +
      '<button type="button" aria-label="القائمة" title="القائمة" class="icon-btn hamburger" data-act="menu">' + icon('menu') + '</button>' +
      '<button class="logo" aria-label="يلا نذاكر، الرئيسية" data-act="go" data-view="home">' +
        '<span class="brand"><img alt="" src="./logo.svg"><span>يلا <span class="brand-accent">نذاكر</span></span></span></button>' +
      '<nav class="' + (state.navOpen ? 'opened' : '') + '">' +
        '<button class="' + (state.view === 'home' ? 'active' : '') + '" data-act="go" data-view="home">' + icon('sparkles') + 'جلسة مذاكرة</button>' +
        '<button class="' + (state.view === 'library' ? 'active' : '') + '" data-act="go" data-view="library">' + icon('book') + 'المكتبة</button>' +
        '<div class="subjects-nav">' +
          '<button class="' + (state.view === 'subjects' ? 'active' : '') + '" data-act="subjects-go">' + icon('layers') + 'المواد الدراسية</button>' +
          '<button class="subjects-caret" aria-label="قائمة المواد" aria-expanded="' + (state.subjOpen ? 'true' : 'false') + '" data-act="subjects-toggle">' + icon('chevron-down', 'sm') + '</button>' +
          (state.subjOpen ? '<div class="subjects-list">' + SUBJECTS.map(function (s) {
            return '<button data-act="subject" data-subject="' + esc(s.name) + '"><img alt="" src="./' + s.img + '">' + esc(s.name) + '</button>';
          }).join('') + '</div>' : '') +
        '</div>' +
        '<button class="' + (state.view === 'bookmarks' ? 'active' : '') + '" data-act="go" data-view="bookmarks">' + icon('bookmark') + 'المحفوظات</button>' +
        '<button class="' + (state.view === 'mine' ? 'active' : '') + '" data-act="go" data-view="mine">' + icon('file-text') + 'ملفاتي</button>' +
        (state.isAdmin ? '<button class="' + (state.view === 'admin' ? 'active' : '') + '" data-act="go" data-view="admin">' + icon('shield') + 'إدارة الملفات</button>' : '') +
      '</nav>' +
      '<div class="actions">' +
        '<button type="button" aria-label="الوضع الليلي" title="الوضع الليلي" class="icon-btn theme" data-act="theme">' + icon(document.documentElement.classList.contains('dark') ? 'sun' : 'moon') + '</button>' +
        '<button class="primary upload" data-act="open-upload">' + icon('upload') + 'رفع ملف</button>' +
        (state.profile ? '<span class="account" title="' + esc(name) + ' · ' + esc(YEAR_LABEL[yr] || '') + '">' + icon('user') + '<bdi>' + esc(name) + '</bdi><span class="yr">' + esc(YEAR_LABEL[yr] || '') + '</span></span>' +
          '<button type="button" class="icon-btn" title="تسجيل الخروج" aria-label="تسجيل الخروج" data-act="signout">' + icon('logout') + '</button>' : '') +
      '</div></div></header>';
  }

  function gateHTML(mode, err, info) {
    mode = mode || 'in';
    var yearOpts = [1, 2, 3, 4].map(function (i) {
      var y = cairoYear() - (i - 1);
      return '<option value="' + y + '">' + YEAR_LABEL[i] + ' (' + y + ')</option>';
    }).join('');
    var head = '<div class="admin-gate"><div class="gate-card">' + icon('book') +
      '<h1>' + (mode === 'reset' ? 'كلمة سر جديدة' : 'مكتبتك الجامعية') + '</h1>' +
      '<p>' + (mode === 'reset' ? 'اختار كلمة سر جديدة لحسابك واكتبها مرتين.'
        : mode === 'forgot' ? 'اكتب بريدك وهنبعتلك رابط تغيّر منه كلمة السر.'
        : 'سجّل دخولك بحسابك عشان ترفع ملخصاتك تحفظ اللي يعجبك، وتشوف ملفات سنتك.') + '</p>';
    var tabs = mode === 'reset' ? '' :
      '<div class="tabs" role="group">' +
        '<button data-act="auth-tab" data-mode="in" aria-pressed="' + (mode === 'in') + '">' + icon('log-in') + 'تسجيل الدخول</button>' +
        '<button data-act="auth-tab" data-mode="up" aria-pressed="' + (mode === 'up') + '">' + icon('user') + 'حساب جديد</button>' +
      '</div>';
    var fields = '';
    if (mode === 'up') fields += '<label>الاسم<input id="a-name" autocomplete="name" placeholder="اسمك زي ما تحب يظهر" required></label>';
    if (mode !== 'reset') fields += '<label>البريد الإلكتروني<input id="a-email" type="email" autocomplete="email" dir="ltr" placeholder="you@example.com" required></label>';
    if (mode === 'in' || mode === 'up') fields += '<label>كلمة السر<input id="a-pass" type="password" autocomplete="' + (mode === 'up' ? 'new-password' : 'current-password') + '" minlength="6" dir="ltr" placeholder="••••••••" required></label>';
    if (mode === 'up') fields += '<label>السنة التي بدأت فيها الدراسة<span class="select"><select id="a-year">' + yearOpts + '</select>' + icon('chevron-down') + '</span></label>';
    if (mode === 'reset') {
      fields += '<label>كلمة السر الجديدة<input id="a-pass" type="password" autocomplete="new-password" minlength="6" dir="ltr" placeholder="••••••••" required></label>' +
                '<label>اكتبها تاني<input id="a-pass2" type="password" autocomplete="new-password" minlength="6" dir="ltr" placeholder="••••••••" required></label>';
    }
    var btnLabel = mode === 'reset' ? 'احفظ كلمة السر' : mode === 'forgot' ? 'ابعت رابط الاستعادة' : mode === 'up' ? 'أنشئ الحساب' : 'دخول';
    var btnIcon = mode === 'reset' ? 'check' : mode === 'forgot' ? 'log-in' : mode === 'up' ? 'user' : 'log-in';
    var extra = '';
    if (mode === 'in') extra = '<button type="button" class="link-btn forgot" data-act="auth-tab" data-mode="forgot">نسيت كلمة السر؟</button>';
    if (mode === 'forgot') extra = '<button type="button" class="link-btn forgot" data-act="auth-tab" data-mode="in">رجوع لتسجيل الدخول</button>';
    return head + tabs +
      '<div class="uploader auth-form">' +
        (err ? '<div class="error">' + esc(err) + '</div>' : '') +
        (info ? '<div class="error ok">' + esc(info) + '</div>' : '') +
        '<form data-act="auth-submit" data-mode="' + mode + '">' + fields +
          '<div class="form-buttons"><button class="primary" type="submit">' + icon(btnIcon) + btnLabel + '</button></div>' +
          extra +
        '</form>' +
      '</div></div></div>';
  }

  function heroHTML() {
    return '<section class="hero"><div class="copy">' +
      '<p class="eyebrow">كلية الحاسبات والذكاء الاصطناعي · مكتبة المقررات</p>' +
      '<h1>مكتبة <span>المقررات والملخصات</span></h1>' +
      '<p class="lede">محاضرات وسكاشن ومراجع وملخصات وامتحانات سابقة، مرتبة حسب المادة والسنة الدراسية.</p>' +
      '<form class="searchbox" role="search" data-act="search-submit">' + icon('search') +
        '<input aria-label="البحث في الملفات" placeholder="ابحث بعنوان المحاضرة أو المادة..." type="search" id="q" value="' + esc(state.q) + '">' +
        '<button class="primary" type="submit">بحث</button></form>' +
      '</div></section>';
  }

  function subjectsHTML() {
    return '<section class="subjects" id="subjects"><div class="row section-heading"><h2>المواد الدراسية</h2>' +
      (state.subject ? '<div class="section-tools"><button class="clear" data-act="subject" data-subject="">' + icon('x') + 'كل المواد</button></div>' : '') +
      '</div><div class="tiles">' + SUBJECTS.map(function (s) {
        var n = state.files.filter(function (f) { return f.subject === s.name; }).length;
        return '<button class="tile c' + s.c + '" aria-pressed="' + (state.subject === s.name) + '" data-act="subject" data-subject="' + esc(s.name) + '">' +
          '<span class="tile-name">' + esc(s.name) + '</span><span class="tile-count">' + n + '</span></button>';
      }).join('') + '</div></section>';
  }

  function yearTabsHTML() {
    if (!state.isAdmin) {
      var yr = (state.profile && state.profile.academic_year) || 1;
      return '<div class="tabs year-tabs year-fixed" aria-label="السنة الدراسية">' +
        '<span class="year-pill">' + icon('layers') + 'سنة ' + esc(yr) + '</span></div>';
    }
    var opts = [{ v: '', l: 'كل السنوات' }, { v: '1', l: 'سنة 1' }, { v: '2', l: 'سنة 2' }, { v: '3', l: 'سنة 3' }, { v: '4', l: 'سنة 4' }];
    return '<div class="tabs year-tabs" role="group" aria-label="السنة الدراسية">' + opts.map(function (o) {
      return '<button aria-pressed="' + (String(state.year) === o.v) + '" data-act="year" data-year="' + o.v + '">' + o.l + '</button>';
    }).join('') + '</div>';
  }

  function catTabsHTML() {
    return '<div class="tabs" role="group" aria-label="تصنيف الملفات">' + CATS.map(function (c) {
      return '<button aria-pressed="' + (state.category === c.id) + '" data-act="cat" data-cat="' + c.id + '">' + icon(c.icon) + c.label + '</button>';
    }).join('') + '</div>';
  }

  function controlsHTML(title) {
    return '<div class="row controls"><div class="results-title"><h2>' + esc(title) + '</h2></div>' +
      '<div class="sort">' + icon('chevron-down') + '<span class="select"><select aria-label="ترتيب الملفات" data-act="sort">' +
        '<option value="new"' + (state.sort === 'new' ? ' selected' : '') + '>الأحدث أولًا</option>' +
        '<option value="old"' + (state.sort === 'old' ? ' selected' : '') + '>الأقدم أولًا</option>' +
        '<option value="az"' + (state.sort === 'az' ? ' selected' : '') + '>الاسم أبجديًا</option>' +
      '</select>' + icon('chevron-down') + '</span></div>' +
      '<div class="switcher">' +
        '<button type="button" aria-label="عرض شبكي" title="عرض شبكي" class="icon-btn" aria-pressed="' + (state.layout === 'grid') + '" data-act="layout" data-layout="grid">' + icon('grid') + '</button>' +
        '<button type="button" aria-label="عرض قائمة" title="عرض قائمة" class="icon-btn" aria-pressed="' + (state.layout === 'list') + '" data-act="layout" data-layout="list">' + icon('list') + '</button>' +
      '</div></div>';
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var list = state.files.filter(function (f) {
      if (state.view === 'mine' && !isMine(f)) return false;
      if (state.view === 'bookmarks' && !state.bookmarks.has(f.id)) return false;
      if (state.picked && state.picked.length && state.picked.indexOf(f.id) < 0) return false;
      if (state.subject && f.subject !== state.subject) return false;
      if (state.category && f.category !== state.category) return false;
      if (state.year && String(f.academic_year) !== String(state.year)) return false;
      if (q) {
        var hay = (f.title + ' ' + f.subject + ' ' + (CAT_LABEL[f.category] || '') + ' ' + ownerName(f.owner_id)).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var s = state.sort;
    // lectures and sections read course-first, then by their own number (2 before 10)
    function normCourse(x) {
      return String(x || '').toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06ff ]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\biii\b/g, '3').replace(/\bii\b/g, '2').replace(/\biv\b/g, '4').replace(/\bi\b/g, '1');
    }
    function keyOf(f) {
      var t = String(f.title || '');
      var m = t.match(/^(.*?)[\s\-_\u2013]*(lecture|lec|section|sec|lab|sheet|tutorial|\u0645\u062d\u0627\u0636\u0631\u0629|\u0633\u0643\u0634\u0646|\u0634\u064a\u062a|\u0644\u0627\u0628)\s*[\-_ ]*\s*(\d{1,3})/i);
      if (m) return { course: normCourse(m[1]) || normCourse(f.subject), num: parseInt(m[3], 10) };
      var n = t.match(/(\d{1,3})/);
      return { course: normCourse(t.replace(/\d+/g, ' ').slice(0, 40)) || normCourse(f.subject), num: n ? parseInt(n[1], 10) : 9999 };
    }
    var numbered = /^(lecture|section)$/.test(state.category) ||
      list.every(function (f) { return f.category === 'lecture' || f.category === 'section'; });
    list.sort(function (a, b) {
      if (numbered) {
        var ka = keyOf(a), kb = keyOf(b);
        if (ka.course !== kb.course) return ka.course.localeCompare(kb.course, 'ar');
        if (ka.num !== kb.num) return ka.num - kb.num;
        return String(a.title).localeCompare(String(b.title), 'ar');
      }
      if (s === 'az') return String(a.title).localeCompare(String(b.title), 'ar');
      if (s === 'old') return new Date(a.created_at) - new Date(b.created_at);
      return new Date(b.created_at) - new Date(a.created_at);
    });
    return list;
  }

  function cardHTML(f) {
    var c = SUBJECTS.filter(function (s) { return s.name === f.subject; })[0];
    var cIdx = c ? c.c : 3;
    var saved = state.bookmarks.has(f.id);
    return '<article class="card" data-id="' + esc(f.id) + '"><div class="top">' +
      '<button class="open" data-act="open" data-id="' + esc(f.id) + '">' +
        '<span class="fileIcon pdf">' + icon('file-text') + '</span>' +
        '<span class="file-info"><strong dir="auto">' + esc(f.title) + '</strong>' +
          '<span class="details"><span class="tag c' + cIdx + '">' + esc(f.subject) + '</span>' +
          '<span class="classification"><span class="dot"></span>' + esc(CAT_LABEL[f.category] || f.category) + '</span>' +
          '<span class="classification"><span class="dot"></span>سنة ' + esc(f.academic_year) + '</span></span>' +
        '</span></button>' +
      '<button type="button" aria-label="حفظ الملف" title="حفظ الملف" class="icon-btn save' + (saved ? ' saved' : '') + '" aria-pressed="' + saved + '" data-act="save" data-id="' + esc(f.id) + '">' + icon('bookmark') + '</button>' +
      '</div><div class="bottom">' +
        '<span class="by">' + icon('user') + '<bdi>' + esc(ownerName(f.owner_id)) + '</bdi></span>' +
        '<span class="dot"></span><span dir="ltr">' + esc(fmtSize(f.size_bytes)) + '</span>' +
        '<div class="buttons">' +
          '<button type="button" aria-label="قراءة الملف" title="قراءة الملف" class="icon-btn" data-act="open" data-id="' + esc(f.id) + '">' + icon('eye') + '</button>' +
          '<button type="button" aria-label="تنزيل الملف" title="تنزيل الملف" class="icon-btn download" data-act="download" data-id="' + esc(f.id) + '">' + icon('download') + '</button>' +
          (canDelete(f) ? '<button type="button" aria-label="حذف الملف" title="حذف الملف" class="icon-btn red" data-act="delete" data-id="' + esc(f.id) + '">' + icon('trash') + '</button>' : '') +
        '</div></div></article>';
  }

  function cardsHTML() {
    var list = filtered();
    if (!list.length) {
      return '<div class="empty">' + icon('file-text') + '<h3>' + (state.q ? 'مفيش نتائج للبحث ده' : 'مفيش ملفات هنا لسه') + '</h3>' +
        '<p>' + (state.view === 'mine' ? 'ارفع أول ملف ليك من زرار «رفع ملف».' : 'جرّب تغيّر السنة أو المادة، أو ارفع ملف بنفسك.') + '</p></div>';
    }
    return '<div class="cards' + (state.layout === 'list' ? ' list' : '') + '">' + list.map(cardHTML).join('') + '</div>';
  }

  function libraryTitle() {
    var base = state.view === 'mine' ? 'ملفاتي' : state.view === 'bookmarks' ? 'المحفوظات' : 'أحدث الملفات';
    if (state.subject) base = state.subject;
    if (state.year) base += ' — ' + (YEAR_LABEL[state.year] || '');
    return base;
  }

  function lectureNumber(f) {
    var m = /(\d+)/.exec(f.title);
    return m ? parseInt(m[1], 10) : 9999;
  }
  function subjectLectures(name) {
    if (!name) return [];
    return state.files.filter(function (f) {
      return f.category === 'lecture' && f.subject === name;
    }).sort(function (a, b) {
      var d = lectureNumber(a) - lectureNumber(b);
      return d !== 0 ? d : a.title.localeCompare(b.title, 'ar');
    });
  }

  function libraryHeadHTML() {
    return '<section class="library-head">' +
      '<p class="eyebrow">المكتبة</p>' +
      '<h1>كل الملفات</h1>' +
      '<p class="lede">' + (state.picked && state.picked.length ? (state.picked.length + ' محاضرة مختارة من ' + esc(state.subject || '') + '. ') : (state.files.length + ' ملف في المكتبة. اختار مادة أو سنة أو نوع، أو افتح ملف من القائمة.')) + '</p>' +
      '</section>';
  }

  function libraryHTML(withHero) {
    return '<section class="library">' + controlsHTML(libraryTitle()) + yearTabsHTML() + catTabsHTML() +
      '<div id="cards">' + cardsHTML() + '</div></section>';
  }

  function homeHTML() {
    var d = state.sessionDraft || { subject: state.profile ? '' : '', reason: 'exam', count: 3 };
    return '<main class="wrap">' +
      '<section class="start">' +
        '<p class="eyebrow">جلسة مذاكرة</p>' +
        '<h1>نذاكر إيه النهاردة؟</h1>' +
        '<p class="lede">اختار المادة والهدف وعدد المحاضرات، والمكتبة تجهزلك المادة والمساعد يمشي معاك فيها.</p>' +
        '<div class="start-grid">' +
          '<div class="start-block"><span class="label">المادة</span><div class="chips">' +
            SUBJECTS.map(function (s) {
              return '<button class="chip" aria-pressed="' + (d.subject === s.name) + '" data-act="start-subject" data-subject="' + esc(s.name) + '">' + esc(s.name) + '</button>';
            }).join('') + '</div></div>' +
          '<div class="start-block"><span class="label">الهدف</span><div class="chips">' +
            '<button class="chip" aria-pressed="' + (d.reason === 'exam') + '" data-act="start-reason" data-reason="exam">امتحان</button>' +
            '<button class="chip" aria-pressed="' + (d.reason === 'lecture') + '" data-act="start-reason" data-reason="lecture">محاضرة</button>' +
          '</div></div>' +
          '<div class="start-block"><span class="label">المحاضرات' +
            (d.subject ? ' <span class="pick-count">(' + (d.picked && d.picked.length ? d.picked.length + ' مختارة من ' + subjectLectures(d.subject).length : 'كل ' + subjectLectures(d.subject).length) + ')</span>' : '') +
          '</span><div class="chips chips-lectures">' +
            (d.subject
              ? (subjectLectures(d.subject).length
                  ? ('<button class="chip chip-all" aria-pressed="' + (!d.picked || !d.picked.length) + '" data-act="start-pick-all">كل المحاضرات</button>' +
                     subjectLectures(d.subject).map(function (f) {
                       var on = d.picked && d.picked.indexOf(f.id) >= 0;
                       return '<button class="chip' + (on ? ' on' : '') + '" aria-pressed="' + !!on + '" data-act="start-pick" data-id="' + f.id + '">' + esc(f.title) + '</button>';
                     }).join(''))
                  : '<span class="start-empty">مفيش محاضرات مرفوعة للمادة دي لسه.</span>')
              : '<span class="start-empty">اختار مادة الأول وتظهر لك كل محاضراتها.</span>') +
          '</div></div>' +
        '</div>' +
        '<div class="start-actions">' +
          '<button class="primary start-btn" data-act="start-go"' + (d.subject ? '' : ' disabled') + '>ابدأ</button>' +
          '<span class="start-note">' + (d.subject ? 'المادة: ' + esc(d.subject) + ' · ' + (d.picked && d.picked.length ? d.picked.length + ' محاضرة مختارة' : subjectLectures(d.subject).length + ' محاضرة (الكل)') : 'اختار مادة الأول') + '</span>' +
        '</div>' +
      '</section>' +
      '<section class="home-library">' +
        '<div class="row section-heading"><h2>المكتبة</h2></div>' +
        subjectsHTML() +
      '</section>' +
      '</main>';
  }

  function simpleViewHTML() {
    var head = '<div class="other"><h1>' + (state.view === 'mine' ? 'ملفاتي' : 'المحفوظات') + '</h1>' +
      '<p>' + (state.view === 'mine' ? 'كل الملفات اللي رفعتها بحسابك. تقدر تحذف أي ملف منها.' : 'الملفات اللي حفظتها على الجهاز ده.') + '</p></div>';
    return '<main class="wrap">' + head + libraryHTML(false) + '</main>';
  }

  function adminHTML() {
    var list = filtered();
    var tab = state.adminTab || 'files';
    var tabs = '<div class="tabs admin-tabs" role="group" aria-label="إدارة">' +
      '<button data-act="admin-tab" data-tab="files" aria-pressed="' + (tab === 'files') + '">' + icon('file-text') + 'الملفات</button>' +
      '<button data-act="admin-tab" data-tab="accounts" aria-pressed="' + (tab === 'accounts') + '">' + icon('user') + 'الحسابات</button></div>';
    if (tab === 'accounts') return '<main class="wrap">' + tabs + accountsHTML() + '</main>';
    return '<main class="wrap">' + tabs + '<section class="admin-intro">' +
      '<h1>' + icon('shield') + 'إدارة الملفات</h1>' +
      '<p>كل الملفات اللي على المكتبة، مين رفعها، وحذف أي ملف. عدد الملفات: ' + state.files.length + '</p>' +
      '<div class="admin-filters"><form class="searchbox" data-act="search-submit">' + icon('search') +
        '<input aria-label="بحث في الملفات" placeholder="ابحث بالعنوان أو صاحب الملف..." type="search" id="q" value="' + esc(state.q) + '">' +
        '<button class="primary" type="submit">بحث</button></form>' +
        '<span class="select"><select data-act="year">' +
          '<option value="">كل السنوات</option>' + [1, 2, 3, 4].map(function (i) {
            return '<option value="' + i + '"' + (String(state.year) === String(i) ? ' selected' : '') + '>' + YEAR_LABEL[i] + '</option>';
          }).join('') + '</select>' + icon('chevron-down') + '</span>' +
        '<span class="select"><select data-act="subject-filter">' +
          '<option value="">كل المواد</option>' + SUBJECTS.map(function (s) {
            return '<option value="' + esc(s.name) + '"' + (state.subject === s.name ? ' selected' : '') + '>' + esc(s.name) + '</option>';
          }).join('') + '</select>' + icon('chevron-down') + '</span></div></section>' +
      '<div class="admin-rows">' + (list.length ? list.map(function (f) {
        var c = SUBJECTS.filter(function (s) { return s.name === f.subject; })[0];
        return '<div class="admin-row"><button class="open" data-act="open" data-id="' + esc(f.id) + '">' +
          '<span class="fileIcon pdf">' + icon('file-text') + '</span>' +
          '<span class="file-info"><strong dir="auto">' + esc(f.title) + '</strong><span class="details">' +
            '<span class="tag c' + (c ? c.c : 3) + '">' + esc(f.subject) + '</span>' +
            '<span class="classification"><span class="dot"></span>' + esc(CAT_LABEL[f.category] || f.category) + '</span>' +
            '<span class="classification"><span class="dot"></span>سنة ' + esc(f.academic_year) + '</span>' +
            '<span class="classification"><span class="dot"></span>' + esc(fmtSize(f.size_bytes)) + '</span>' +
            '<span class="classification"><span class="dot"></span>' + esc(fmtDate(f.created_at)) + '</span>' +
          '</span></span></button>' +
          '<span class="by">' + icon('user') + '<bdi>' + esc(ownerName(f.owner_id)) + '</bdi></span>' +
          '<button class="remove-btn" data-act="delete" data-id="' + esc(f.id) + '">' + icon('trash') + 'حذف</button></div>';
      }).join('') : '<div class="empty">' + icon('file-text') + '<h3>مفيش ملفات مطابقة</h3></div>') + '</div></main>';
  }

  function accountsHTML() {
    var rows = (state.accounts || []).map(function (a) {
      return '<div class="admin-row"><span class="file-info"><strong dir="auto">' + esc(a.display_name || 'بدون اسم') + '</strong>' +
        '<span class="details">' +
          '<span class="classification"><span class="dot"></span>' + (a.role === 'admin' ? 'أدمن' : 'طالب') + '</span>' +
          '<span class="classification"><span class="dot"></span>' + (a.blocked ? 'موقوف' : 'شغّال') + '</span>' +
          '<span class="classification"><span class="dot"></span>استخدم المساعد النهاردة: ' + esc(a.ai_calls) + '</span>' +
          '<span class="classification"><span class="dot"></span>الحد اليومي: ' + (a.ai_daily_limit == null ? 'مفتوح' : esc(a.ai_daily_limit)) + '</span>' +
        '</span></span>' +
        '<input class="limit-input" type="number" min="1" step="1" inputmode="numeric" placeholder="مفتوح" value="' + (a.ai_daily_limit == null ? '' : esc(a.ai_daily_limit)) + '" data-uid="' + esc(a.id) + '" aria-label="حد الاستخدام اليومي">' +
        '<button class="ghost" data-act="acct-limit" data-uid="' + esc(a.id) + '">احفظ الحد</button>' +
        '<button class="remove-btn" data-act="acct-block" data-uid="' + esc(a.id) + '" data-blocked="' + (a.blocked ? '0' : '1') + '">' +
          (a.blocked ? 'إلغاء الإيقاف' : 'إيقاف الحساب') + '</button></div>';
    }).join('');
    return '<section class="admin-intro"><h1>' + icon('user') + 'الحسابات</h1>' +
      '<p>كل حساب، استخدامه للمساعد النهاردة، والحد اليومي بتاعه. سيب خانة الحد فاضية يعني مفتوح. الإيقاف بيمنع المساعد خالص.</p></section>' +
      '<div class="admin-rows">' + (rows || '<div class="empty">مفيش حسابات</div>') + '</div>';
  }

  /* ---------- dialogs ---------- */
  var dlg = null;
  function openDialog(html, cls) {
    if (!dlg) { dlg = document.getElementById('dlg'); }
    dlg.className = cls || '';
    dlg.innerHTML = html;
    if (!dlg.open) dlg.showModal();
    return dlg;
  }
  function closeDialog() {
    if (state.readerViewer) { try { state.readerViewer.destroy(); } catch (e) {} state.readerViewer = null; }
    if (deepLinkId()) history.replaceState(null, '', location.pathname);
    if (dlg && dlg.open) dlg.close();
    if (dlg) dlg.innerHTML = '';
  }

  function uploadDialog() {
    var y = state.profile ? state.profile.academic_year : 1;
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header"><h2>' + icon('upload') + 'رفع ملف</h2>' +
      '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<form id="upform">' +
        '<button type="button" class="drop" data-act="pick">' + icon('upload') +
          '<b id="drop-title">اختار ملف PDF أو اسحبه هنا</b><span>PDF فقط، أقصى حجم 25 ميجا</span></button>' +
        '<input type="file" id="fileinput" accept="application/pdf,.pdf,video/mp4,.mp4" hidden>' +
        '<label>عنوان الملف<input id="f-title" maxlength="160" placeholder="مثال: ملخص الفصل الأول" required></label>' +
        '<div class="pair">' +
          '<label>المادة<span class="select"><select id="f-subject">' + SUBJECTS.map(function (s) {
            return '<option value="' + esc(s.name) + '">' + esc(s.name) + '</option>';
          }).join('') + '</select>' + icon('chevron-down') + '</span></label>' +
          '<label>السنة الدراسية<span class="select"><select id="f-year">' + [1, 2, 3, 4].map(function (i) {
            return '<option value="' + i + '"' + (i === y ? ' selected' : '') + '>' + YEAR_LABEL[i] + '</option>';
          }).join('') + '</select>' + icon('chevron-down') + '</span></label>' +
        '</div>' +
        '<label>التصنيف<span class="select"><select id="f-cat">' +
          CATS.filter(function (c) { return c.id; }).map(function (c) {
            return '<option value="' + c.id + '">' + c.label + '</option>';
          }).join('') +
        '</select>' + icon('chevron-down') + '</span></label>' +
        '<div class="error" id="up-error" hidden></div>' +
        '<div class="form-buttons"><button class="primary" type="submit" id="up-submit">' + icon('upload') + 'ارفع الملف</button>' +
        '<button type="button" class="cancel" data-act="close">إلغاء</button></div>' +
      '</form></div>', 'uploader');
  }

  function readerDialog(f) {
    if (history.replaceState) history.replaceState(null, '', '?file=' + encodeURIComponent(f.id));
    var c = SUBJECTS.filter(function (s) { return s.name === f.subject; })[0];
    var saved = state.bookmarks.has(f.id);
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header reader-head">' +
        '<div class="readerTitle"><h2 dir="auto">' + esc(f.title) + '</h2>' +
        '<span>' + esc(f.subject) + ' · ' + esc(CAT_LABEL[f.category] || '') + ' · سنة ' + esc(f.academic_year) + ' · ' + esc(fmtSize(f.size_bytes)) + '</span></div>' +
        '<button type="button" class="ai-cta" data-act="ai" data-id="' + esc(f.id) + '">' + icon('sparkles') + 'مساعد الدراسة</button>' +
        '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<div class="tools"><div class="mini"><span id="reader-status">بيت حمّل الملف...</span></div>' +
        '<div style="display:flex;gap:6px;align-items:center">' +
          '<button type="button" class="icon-btn' + (saved ? ' saved' : '') + '" title="حفظ الملف" data-act="save" data-id="' + esc(f.id) + '">' + icon('bookmark') + '</button>' +
          '<button type="button" class="icon-btn" title="قراءة بالشاشة الكاملة" data-act="wide">' + icon('expand') + '</button>' +
          '<button type="button" class="icon-btn" title="تنزيل" data-act="download" data-id="' + esc(f.id) + '">' + icon('download') + '</button>' +
        '</div></div>' +
      '<div class="page pdfv" id="reader-host"></div>' +
      '<div class="row readerFooter">' +
        (f.category === 'past_exam' ? '<button class="ai-cta" data-act="quiz" data-id="' + esc(f.id) + '">' + icon('clipboard') + 'امتحن نفسي</button>' : '') +
        '<button class="primary" data-act="download" data-id="' + esc(f.id) + '">' + icon('download') + 'تنزيل الملف</button>' +
        '<button class="link-btn" data-act="copy-link" data-id="' + esc(f.id) + '">' + icon('link') + 'نسخ الرابط</button>' +
        '<button class="link-btn" data-act="newtab" data-id="' + esc(f.id) + '">' + icon('expand') + 'افتح في تاب جديد</button>' +
        '<button class="icon-btn' + (saved ? ' saved' : '') + '" title="حفظ الملف" data-act="save" data-id="' + esc(f.id) + '">' + icon('bookmark') + '</button>' +
        '<span class="by">' + icon('user') + '<bdi>' + esc(ownerName(f.owner_id)) + '</bdi></span>' +
        (canDelete(f) ? '<button class="link-btn" style="color:#db4253;margin-right:auto" data-act="delete" data-id="' + esc(f.id) + '">' + icon('trash') + 'حذف</button>' : '') +
      '</div></div>', 'reader wide');
    signedUrl(f.storage_path).then(function (u) {
      state.readerUrl = u;
      var st = document.getElementById('reader-status');
      if (st) st.textContent = 'جاهز';
      var host = document.getElementById('reader-host');
      if (!host || !window.mountPdfViewer) return;
      if (state.readerViewer) { try { state.readerViewer.destroy(); } catch (e) {} }
      state.readerViewer = mountPdfViewer({
        container: host,
        url: u,
        title: f.title || '',
        onNeedUrl: function () { return signedUrl(f.storage_path); }
      });
    }).catch(function (e) {
      var st = document.getElementById('reader-status');
      if (st) st.textContent = 'مش قادر أفتح الملف';
      toast('مش قادر أفتح الملف: ' + e.message, false);
    });
  }

  function removalDialog(f) {
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header"><h2>' + icon('trash') + 'حذف الملف</h2>' +
      '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<p>الملف هيتشال من المكتبة نهائيًا، ومش هيرجع.</p>' +
      '<div class="removal-doc"><strong dir="auto">' + esc(f.title) + '</strong>' +
        '<p>' + esc(f.subject) + ' · ' + esc(CAT_LABEL[f.category] || '') + ' · سنة ' + esc(f.academic_year) + ' · ' + esc(fmtSize(f.size_bytes)) + ' · ' + esc(ownerName(f.owner_id)) + '</p></div>' +
      '<div class="row"><button class="primary danger" data-act="confirm-delete" data-id="' + esc(f.id) + '">' + icon('trash') + 'حذف نهائي</button>' +
        '<button class="cancel" data-act="close">إلغاء</button></div>' +
      '<div class="error" id="del-error" hidden></div></div>', 'removal');
  }

  /* ---------- AI helper (server-side key, DB-enforced daily cap) ---------- */
  function aiDialog(f) {
    state.aiFile = f;
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header"><h2>' + icon('sparkles') + 'المساعد الذكي</h2>' +
      '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<div class="tabs" role="group" aria-label="نوع المساعدة">' +
        '<button data-act="ai-mode" data-mode="summary" aria-pressed="true">' + icon('file-text') + 'ملخص</button>' +
        '<button data-act="ai-mode" data-mode="questions" aria-pressed="false">' + icon('clipboard') + 'أسئلة مراجعة</button>' +
        '<button data-act="ai-mode" data-mode="chat" aria-pressed="false">' + icon('search') + 'اسأل عن المحاضرة</button>' +
      '</div>' +
      '<div id="ai-body" class="ai-body"><p class="ai-hint">المساعد بيقرا المحاضرة دي بس ومش بيشوف أي بيانات حساب.</p></div>' +
      '<div class="ai-chat" id="ai-chat" hidden><input id="ai-q" placeholder="اكتب سؤالك عن المحاضرة..." maxlength="300">' +
        '<button class="primary" data-act="ai-send">' + icon('sparkles') + 'اسأل</button></div>' +
      '</div>', 'ai-dialog');
    aiRun('summary');
  }

  async function aiRun(mode, question) {
    var f = state.aiFile;
    if (!f) return;
    var body = document.getElementById('ai-body');
    var chat = document.getElementById('ai-chat');
    state.aiMode = mode;
    if (chat) chat.hidden = mode !== 'chat';
    Array.prototype.forEach.call(document.querySelectorAll('[data-act="ai-mode"]'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
    });
    var startedAt = Date.now();
    var stageEl = null;
    var tick = null;
    if (body) {
      body.innerHTML = '<div class="ai-load"><div class="ai-load-top">' + icon('loader', 'spin') +
        '<span class="ai-stage">بقرأ الملف...</span><span class="ai-secs" dir="ltr">0s</span></div>' +
        '<div class="ai-bar"><i></i></div>' +
        '<p class="ai-hint">المساعد بيشتغل على المحاضرة دي بس. الوقت بيختلف حسب حجم الملف.</p></div>';
      stageEl = body.querySelector('.ai-stage');
      var secsEl = body.querySelector('.ai-secs');
      var barEl = body.querySelector('.ai-bar i');
      tick = setInterval(function () {
        var t = Math.round((Date.now() - startedAt) / 1000);
        if (secsEl) secsEl.textContent = t + 's';
        var stage = mode === 'chat' ? 'بجهز الإجابة...' : mode === 'questions' ? 'بكتب الأسئلة...' : 'بكتب الملخص...';
        if (t < 4) stage = 'بقرأ الملف...';
        else if (t < 12) stage = 'بفهم المحتوى...';
        if (stageEl && stageEl.textContent !== stage) stageEl.textContent = stage;
        if (barEl) barEl.style.width = Math.min(96, 8 + t * 4) + '%';
      }, 500);
    }
    try {
      var u = await signedUrl(f.storage_path);
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 115000);
      var res;
      try {
        res = await fetch(SUPABASE_URL + '/functions/v1/ai', {
          method: 'POST',
          signal: ctl.signal,
          headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + state.session.access_token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: mode, title: f.title, subject: f.subject, url: u, question: question || '', count: 8 })
        });
      } finally { clearTimeout(timer); }
      if (tick) { clearInterval(tick); tick = null; }
      var data = await res.json().catch(function () { return null; });
      await loadUsage();
      if (!res.ok) {
        if (body) body.innerHTML = '<div class="error">' + esc((data && data.message) || 'المساعد مش متاح دلوقتي، جرّب تاني بعد شوية') + '</div>';
        return;
      }
      if (body) body.innerHTML = '<div class="ai-out">' + esc(tidyMath(data.text)) + '</div>';
    } catch (e) {
      if (tick) { clearInterval(tick); tick = null; }
      var timedOut = e && (e.name === 'AbortError' || String(e).indexOf('abort') >= 0);
      if (body) body.innerHTML = '<div class="error">' + (timedOut ? 'المساعد خد وقت أطول من المتوقع. جرّب تاني بعد شوية، أو جرّب ملف أصغر.' : 'مش قادر أوصل للمساعد دلوقتي') + '</div>';
    }
  }

  function fileLink(id) { return location.origin + location.pathname + '?file=' + encodeURIComponent(id); }
  function deepLinkId() {
    try { return new URLSearchParams(location.search).get('file'); } catch (e) { return null; }
  }
  function openDeepLink() {
    if (!state.ready) return false;
    var id = deepLinkId();
    if (!id) return false;
    var f = findFile(id);
    if (!f) { toast('الملف ده مش موجود أو اتشال', false); history.replaceState(null, '', location.pathname); return false; }
    readerDialog(f);
    return true;
  }

  function videoDialog(f) {
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header"><div class="readerTitle"><h2 dir="auto">' + esc(f.title) + '</h2>' +
        '<span>' + esc(f.subject) + ' · فيديو · سنة ' + esc(f.academic_year) + ' · ' + esc(fmtSize(f.size_bytes)) + '</span></div>' +
        '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<div class="video-wrap" id="video-wrap"><div class="ai-load"><div class="ai-load-top">' + icon('loader', 'spin') + '<span class="ai-stage">بفتح الفيديو...</span></div></div></div>' +
      '<div class="row readerFooter">' +
        '<button class="primary" data-act="download" data-id="' + esc(f.id) + '">' + icon('download') + 'تنزيل الفيديو</button>' +
        '<button class="link-btn" data-act="copy-link" data-id="' + esc(f.id) + '">' + icon('link') + 'نسخ الرابط</button>' +
        '<button class="icon-btn' + (state.bookmarks.has(f.id) ? ' saved' : '') + '" title="حفظ" data-act="save" data-id="' + esc(f.id) + '">' + icon('bookmark') + '</button>' +
        '<span class="by">' + icon('user') + '<bdi>' + esc(ownerName(f.owner_id)) + '</bdi></span></div></div>', 'reader wide');
    signedUrl(f.storage_path).then(function (u) {
      state.readerUrl = u;
      var w = document.getElementById('video-wrap');
      if (!w) return;
      var v = document.createElement('video');
      v.controls = true; v.autoplay = true; v.playsInline = true;
      v.src = u;
      w.innerHTML = '';
      w.appendChild(v);
    }).catch(function () {
      var w = document.getElementById('video-wrap');
      if (w) w.innerHTML = '<div class="error">مش قادر أفتح الفيديو دلوقتي</div>';
    });
  }

  function quizDialog(f) {
    state.quiz = { f: f, questions: [], i: 0, score: 0, wrong: [] };
    openDialog('<div class="modalBody">' +
      '<div class="row modal-header"><h2>' + icon('clipboard') + 'امتحن نفسي</h2>' +
      '<button type="button" class="icon-btn" data-act="close" aria-label="إغلاق">' + icon('x') + '</button></div>' +
      '<div class="quiz-body" id="quiz-body"></div></div>', 'ai-dialog');
    quizLoad(f);
  }

  async function quizLoad(f) {
    var body = document.getElementById('quiz-body');
    if (!body) return;
    var started = Date.now();
    body.innerHTML = '<div class="ai-load"><div class="ai-load-top">' + icon('loader', 'spin') +
      '<span class="ai-stage">بقرأ الورقة...</span><span class="ai-secs" dir="ltr">0s</span></div>' +
      '<div class="ai-bar"><i></i></div><p class="ai-hint">بستخرج أسئلة الاختيار من متعدد من الامتحان ده بس.</p></div>';
    var stageEl = body.querySelector('.ai-stage'), secsEl = body.querySelector('.ai-secs'), barEl = body.querySelector('.ai-bar i');
    var tick = setInterval(function () {
      var t = Math.round((Date.now() - started) / 1000);
      if (secsEl) secsEl.textContent = t + 's';
      var stage = t < 4 ? 'بقرأ الورقة...' : t < 12 ? 'بدوّر على أسئلة الاختيار من متعدد...' : 'بجهز الأسئلة...';
      if (stageEl && stageEl.textContent !== stage) stageEl.textContent = stage;
      if (barEl) barEl.style.width = Math.min(96, 8 + t * 4) + '%';
    }, 500);
    try {
      var u = await signedUrl(f.storage_path);
      var ctl = new AbortController();
      var timer = setTimeout(function () { ctl.abort(); }, 115000);
      var res;
      try {
        res = await fetch(SUPABASE_URL + '/functions/v1/ai', {
          method: 'POST', signal: ctl.signal,
          headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + state.session.access_token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'quiz', title: f.title, subject: f.subject, url: u })
        });
      } finally { clearTimeout(timer); }
      clearInterval(tick);
      var data = await res.json().catch(function () { return null; });
      if (!res.ok) {
        body.innerHTML = '<div class="error">' + esc((data && data.message) || 'المساعد مش متاح دلوقتي، جرّب تاني بعد شوية') + '</div>';
        return;
      }
      var qs = (data && data.questions) || [];
      if (!qs.length) {
        body.innerHTML = '<div class="quiz-empty"><h3>الورقة دي مفيهاش أسئلة اختيار من متعدد</h3>' +
          '<p>يعني مفيش حاجة تتعلّم عليها آليًا في الورقة دي. تقدر تقراها عادي من زرار القراءة.</p></div>';
        return;
      }
      state.quiz.questions = qs; state.quiz.i = 0; state.quiz.score = 0; state.quiz.wrong = [];
      quizRender();
    } catch (e) {
      clearInterval(tick);
      body.innerHTML = '<div class="error">مش قادر أجهز الأسئلة دلوقتي، جرّب تاني بعد شوية</div>';
    }
  }

  function quizRender() {
    var q = state.quiz, body = document.getElementById('quiz-body');
    if (!body || !q) return;
    if (q.i >= q.questions.length) {
      var pct = Math.round((q.score / q.questions.length) * 100);
      body.innerHTML = '<div class="quiz-score"><b>' + q.score + ' من ' + q.questions.length + '</b><span>· ' + pct + '%</span></div>' +
        (q.wrong.length
          ? '<h3 class="quiz-sub">اللي غلطت فيه</h3><ul class="quiz-wrong">' + q.wrong.map(function (w) {
              return '<li dir="auto">' + esc(w.q) + ' — الصح: ' + esc(w.right) + '</li>';
            }).join('') + '</ul>'
          : '<p class="quiz-sub">كلهم صح 👏</p>') +
        '<div class="quiz-actions"><button class="primary" data-act="quiz-restart">جرّب تاني</button>' +
        '<button class="link-btn" data-act="close">قفل</button></div>';
      return;
    }
    var item = q.questions[q.i];
    body.innerHTML = '<div class="quiz-head"><span>سؤال ' + (q.i + 1) + ' من ' + q.questions.length + '</span><span>صح: ' + q.score + '</span></div>' +
      '<p class="quiz-q" dir="auto">' + esc(tidyMath(item.q)) + '</p>' +
      '<div class="quiz-opts">' + item.options.map(function (o, idx) {
        return '<button class="quiz-opt" data-act="quiz-answer" data-idx="' + idx + '">' + esc(tidyMath(o)) + '</button>';
      }).join('') + '</div><div id="quiz-fb"></div>';
  }

  function findFile(id) { return state.files.filter(function (f) { return f.id === id; })[0]; }

  /* ---------- paint ---------- */
  function paint() {
    var root = document.getElementById('root');
    if (!state.ready) {
      root.innerHTML = '<div class="admin-gate"><div class="spin">' + icon('loader') + '</div></div>';
      return;
    }
    if (state.recovery) {
      root.innerHTML = gateHTML('reset', state.authErr, state.authInfo) + '<div class="toast" id="toast" hidden></div>';
      return;
    }
    if (!state.session) {
      root.innerHTML = gateHTML(state.authMode, state.authErr, state.authInfo) + '<div class="toast" id="toast" hidden></div>';
      return;
    }
    if (state.view === 'admin' && state.isAdmin && !state.accounts) { loadAccounts().then(paint); }
    var body = state.view === 'admin' ? adminHTML()
      : state.view === 'home' ? homeHTML()
      : state.view === 'library' ? ('<main class="wrap">' + libraryHeadHTML() + subjectsHTML() + libraryHTML(true) + '</main>')
      : simpleViewHTML();
    root.innerHTML = headerHTML() + body +
      '<footer><div class="wrap"><span class="brand"><img alt="" src="./logo.svg">يلا <span class="brand-accent">نذاكر</span></span>' +
      '<span class="credit" dir="ltr">Powered by Mohamed Saym &amp; Ahmed Tharwat</span></div></footer>' +
      '<dialog id="dlg"></dialog><div class="toast" id="toast" hidden></div>';
    dlg = document.getElementById('dlg');
    if (!state.deepLinkDone && state.ready && state.session && state.files.length) {
      state.deepLinkDone = true;
      openDeepLink();
    }
  }
  function repaintList() {
    var host = document.getElementById('cards');
    if (host) host.innerHTML = cardsHTML();
    var t = document.querySelector('.results-title h2');
    if (t) t.textContent = libraryTitle();
    if (state.view === 'admin') paint();
  }

  /* ---------- actions ---------- */
  async function refresh() {
    await Promise.all([loadProfile(), loadFiles(), loadUsage()]);
    paint();
    openDeepLink();
  }

  async function handleAuth(form, mode) {
    var emailEl = form.querySelector('#a-email');
    var email = emailEl ? (emailEl.value || '').trim() : '';
    var passEl = form.querySelector('#a-pass');
    var pass = passEl ? (passEl.value || '') : '';
    var btn = form.querySelector('button[type=submit]');
    if (btn) btn.disabled = true;
    state.authErr = ''; state.authInfo = '';

    if (mode === 'forgot') {
      var fr = await sb.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL });
      if (fr.error) { state.authErr = arErr(fr.error.message); paint(); return; }
      state.authMode = 'in';
      state.authInfo = 'بعتنا لك رابط على بريدك. افتحه من نفس الجهاز واكتب كلمة السر الجديدة.';
      paint();
      return;
    }

    if (mode === 'reset') {
      var pass2El = form.querySelector('#a-pass2');
      var pass2 = pass2El ? pass2El.value : '';
      if (!pass || pass.length < 6) { state.authErr = 'كلمة السر قصيرة، خليها 6 حروف على الأقل'; paint(); return; }
      if (pass !== pass2) { state.authErr = 'كلمتين السر مش زي بعض'; paint(); return; }
      var ur = await sb.auth.updateUser({ password: pass });
      if (ur.error) { state.authErr = arErr(ur.error.message); paint(); return; }
      state.recovery = false;
      try { history.replaceState(null, '', SITE_URL); } catch (e) {}
      toast('تم تغيير كلمة السر، أهلاً بيك');
      loadBookmarks();
      state.view = 'home';
      await refresh();
      await checkAI();
      return;
    }

    if (mode === 'up') {
      var name = (form.querySelector('#a-name').value || '').trim();
      var year = Number(form.querySelector('#a-year').value);
      var r = await sb.auth.signUp({ email: email, password: pass, options: { data: { full_name: name, enrolment_year: year } } });
      if (r.error) { state.authErr = arErr(r.error.message); paint(); return; }
      if (r.data && r.data.session) { toast('تم إنشاء الحساب، أهلاً بيك'); }
      else {
        state.authMode = 'in';
        state.authInfo = 'تم إنشاء الحساب. بص على بريدك واضغط رابط التأكيد، وبعدها سجّل الدخول.';
        paint();
        return;
      }
    } else {
      var s = await sb.auth.signInWithPassword({ email: email, password: pass });
      if (s.error) { state.authErr = arErr(s.error.message); paint(); return; }
    }
  }

  function arErr(m) {
    m = String(m || '');
    if (/Invalid login credentials/i.test(m)) return 'البريد أو كلمة السر غلط';
    if (/Email not confirmed/i.test(m)) return 'لازم تأكد بريدك الأول من الرابط اللي وصلك';
    if (/User already registered/i.test(m)) return 'البريد ده متسجل قبل كده، جرّب تسجيل الدخول';
    if (/Password should be at least/i.test(m)) return 'كلمة السر قصيرة، خليها 6 حروف على الأقل';
    if (/rate limit|too many/i.test(m)) return 'محاولات كتير، استنى شوية وجرب تاني';
    return m;
  }

  document.addEventListener('click', async function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (el.tagName === 'FORM' || el.tagName === 'SELECT') return;
    var id = el.getAttribute('data-id');
    var f;

    if (act === 'go') { state.view = el.getAttribute('data-view'); state.subject = ''; state.q = ''; state.category = ''; state.navOpen = false; state.subjOpen = false; paint(); window.scrollTo({ top: 0 }); }
    else if (act === 'menu') { state.navOpen = !state.navOpen; paint(); }
    else if (act === 'subjects-toggle') { state.subjOpen = !state.subjOpen; paint(); }
    else if (act === 'subjects-go') {
      state.view = 'home'; state.subjOpen = false; state.navOpen = false; state.subject = ''; state.category = ''; state.year = '';
      paint();
      var sec = document.getElementById('subjects');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    else if (act === 'theme') {
      var dark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('daftar:theme', dark ? 'dark' : 'light'); } catch (e) {}
      paint();
    }
    else if (act === 'subject') { state.subject = el.getAttribute('data-subject') || ''; state.picked = []; if (state.view !== 'library') state.view = 'home'; state.subjOpen = false; state.navOpen = false; paint(); }
    else if (act === 'cat') { state.category = el.getAttribute('data-cat'); state.picked = []; repaintList(); paint(); }
    else if (act === 'year') { state.year = el.getAttribute('data-year'); if (state.view === 'admin') paint(); else paint(); }
    else if (act === 'layout') { state.layout = el.getAttribute('data-layout'); repaintList(); paint(); }
    else if (act === 'save') {
      ev.stopPropagation();
      if (state.bookmarks.has(id)) state.bookmarks.delete(id); else state.bookmarks.add(id);
      saveBookmarks();
      if (state.view === 'bookmarks') paint();
      else { repaintList(); var b = document.querySelector('[data-act="save"][data-id="' + id + '"]'); if (b) b.classList.toggle('saved', state.bookmarks.has(id)); }
    }
    else if (act === 'open') { f = findFile(id); if (f) { if (f.category === 'video') videoDialog(f); else readerDialog(f); } }
    else if (act === 'download') {
      ev.preventDefault();
      f = findFile(id);
      if (!f) return;
      try {
        var u = await signedUrl(f.storage_path, true);
        var a = document.createElement('a');
        a.href = u; a.download = f.title.replace(/[\\/:*?"<>|]/g, '_') + '.pdf';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) { toast('مش قادر أنزّل الملف', false); }
    }
    else if (act === 'delete') { f = findFile(id); if (f) removalDialog(f); }
    else if (act === 'confirm-delete') {
      f = findFile(id);
      var err = document.getElementById('del-error');
      if (!f) return;
      try {
        await doDelete(f);
        closeDialog();
        toast('تم حذف الملف');
        await loadFiles();
        paint();
      } catch (e) {
        if (err) { err.hidden = false; err.textContent = e.message || 'مش قادر أحذف الملف'; }
      }
    }
    else if (act === 'open-upload') { if (!state.session) { paint(); return; } uploadDialog(); }
    else if (act === 'pick') { var inp = document.getElementById('fileinput'); if (inp) inp.click(); }
    else if (act === 'close') { closeDialog(); }
    else if (act === 'wide') { var d = document.getElementById('dlg'); if (d) d.classList.toggle('wide'); }
    else if (act === 'copy-link') {
      var link = fileLink(el.getAttribute('data-id'));
      try { await navigator.clipboard.writeText(link); toast('اتنسخ رابط الملف', true); }
      catch (e) { window.prompt('انسخ الرابط:', link); }
    }
    else if (act === 'newtab') {
      if (state.readerUrl) window.open(state.readerUrl, '_blank', 'noopener');
      else toast('الملف لسه بيت حمّل، جرّب تاني بعد لحظة', false);
    }
    else if (act === 'ai') { f = findFile(id); if (f) aiDialog(f); }
    else if (act === 'start-subject') { state.sessionDraft.subject = el.getAttribute('data-subject'); state.sessionDraft.picked = []; paint(); }
    else if (act === 'start-reason') { state.sessionDraft.reason = el.getAttribute('data-reason'); paint(); }
    else if (act === 'start-pick') {
      var pid = el.getAttribute('data-id');
      var arr = state.sessionDraft.picked || (state.sessionDraft.picked = []);
      var at = arr.indexOf(pid);
      if (at >= 0) arr.splice(at, 1); else arr.push(pid);
      paint();
    }
    else if (act === 'start-pick-all') { state.sessionDraft.picked = []; paint(); }
    else if (act === 'start-go') {
      state.subject = state.sessionDraft.subject;
      state.category = state.sessionDraft.reason === 'exam' ? 'past_exam' : 'lecture';
      state.picked = (state.sessionDraft.picked || []).slice();
      if (state.picked.length) state.category = '';
      state.view = 'library';
      paint(); window.scrollTo({ top: 0 });
    }
    else if (act === 'admin-tab') {
      state.adminTab = el.getAttribute('data-tab') || 'files';
      if (state.adminTab === 'accounts' && !state.accounts) { await loadAccounts(); }
      paint();
    }
    else if (act === 'acct-limit') {
      var auid = el.getAttribute('data-uid');
      var inp = document.querySelector('.limit-input[data-uid="' + auid + '"]');
      var raw = inp ? String(inp.value).trim() : '';
      var lim = raw === '' ? null : Math.max(1, parseInt(raw, 10) || 1);
      el.disabled = true;
      await sb.rpc('admin_set_ai_limit', { target: auid, new_limit: lim });
      await loadAccounts(); paint();
    }
    else if (act === 'acct-block') {
      var buid = el.getAttribute('data-uid');
      var want = el.getAttribute('data-blocked') === '1';
      el.disabled = true;
      await sb.rpc('admin_set_blocked', { target: buid, new_blocked: want });
      await loadAccounts(); paint();
    }
    else if (act === 'quiz') { f = findFile(id); if (f) quizDialog(f); }
    else if (act === 'quiz-answer') {
      var qq = state.quiz; if (!qq || !qq.questions.length) return;
      var item = qq.questions[qq.i];
      var picked = parseInt(el.getAttribute('data-idx'), 10);
      var right = picked === item.answer;
      if (right) qq.score++; else qq.wrong.push({ q: item.q, right: item.options[item.answer] });
      Array.prototype.forEach.call(document.querySelectorAll('.quiz-opt'), function (b, i) {
        b.disabled = true;
        if (i === item.answer) b.classList.add('right');
        else if (i === picked) b.classList.add('wrong');
      });
      var fb = document.getElementById('quiz-fb');
      if (fb) fb.innerHTML = '<div class="quiz-fb ' + (right ? 'ok' : 'no') + '">' + (right ? 'صح' : 'غلط') + '</div>' +
        (item.why ? '<p class="quiz-why" dir="auto">' + esc(tidyMath(item.why)) + '</p>' : '') +
        '<div class="quiz-actions"><button class="primary" data-act="quiz-next">' +
        (qq.i + 1 >= qq.questions.length ? 'شوف النتيجة' : 'السؤال اللي بعده') + '</button></div>';
    }
    else if (act === 'quiz-next') { state.quiz.i++; quizRender(); }
    else if (act === 'quiz-restart') { state.quiz.i = 0; state.quiz.score = 0; state.quiz.wrong = []; quizRender(); }
    else if (act === 'ai-mode') { aiRun(el.getAttribute('data-mode')); }
    else if (act === 'ai-send') {
      var qi = document.getElementById('ai-q');
      var q = qi ? qi.value.trim() : '';
      if (q) { aiRun('chat', q); }
    }
    else if (act === 'auth-tab') { state.authMode = el.getAttribute('data-mode'); state.authErr = ''; state.authInfo = ''; paint(); }
    else if (act === 'signout') { await sb.auth.signOut(); }
  });

  document.addEventListener('change', async function (ev) {
    var el = ev.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (act === 'sort') { state.sort = el.value; repaintList(); }
    else if (act === 'subject-filter') { state.subject = el.value; paint(); }
    else if (act === 'year') { state.year = el.value; paint(); }
    else if (act === 'fileinput') { }
  });

  document.addEventListener('input', function (ev) {
    if (ev.target && ev.target.id === 'q') {
      state.q = ev.target.value;
      clearTimeout(window.__qT);
      window.__qT = setTimeout(function () { repaintList(); }, 220);
    }
  });

  document.addEventListener('submit', async function (ev) {
    var form = ev.target.closest('form[data-act="auth-submit"]');
    if (form) { ev.preventDefault(); await handleAuth(form, form.getAttribute('data-mode')); return; }
    var sf = ev.target.closest('form[data-act="search-submit"]');
    if (sf) { ev.preventDefault(); var q = sf.querySelector('#q'); state.q = q ? q.value : ''; repaintList(); return; }
    if (ev.target.id === 'upform') { ev.preventDefault(); await submitUpload(ev.target); }
  });

  async function submitUpload(form) {
    var errEl = document.getElementById('up-error');
    var btn = document.getElementById('up-submit');
    var file = state.pending;
    function fail(msg) { if (errEl) { errEl.hidden = false; errEl.textContent = msg; } if (btn) btn.disabled = false; }
    var title = (document.getElementById('f-title').value || '').trim();
    var cat = document.getElementById('f-cat').value;
    var isVideo = cat === 'video' || /^video\//.test(file ? file.type : '') || /\.mp4$/i.test(file ? file.name : '');
    if (!file) return fail(isVideo ? 'اختار ملف الفيديو الأول' : 'اختار ملف PDF الأول');
    if (isVideo && file.type && !/^video\//.test(file.type)) return fail('الملف لازم يكون فيديو mp4');
    if (!isVideo && file.type && file.type !== 'application/pdf') return fail('الملف لازم يكون PDF');
    if (file.size > MAX_BYTES) return fail('حجم الملف أكبر من 25 ميجا');
    if (!title) return fail('اكتب عنوان للملف');
    if (btn) { btn.disabled = true; btn.textContent = 'بيرفع...'; }
    try {
      await doUpload(file, {
        title: title,
        subject: document.getElementById('f-subject').value,
        year: Number(document.getElementById('f-year').value),
        category: cat
      });
      state.pending = null;
      closeDialog();
      toast('تم رفع الملف');
      await loadFiles();
      paint();
    } catch (e) { fail(e.message || 'الرفع فشل، جرب تاني'); if (btn) btn.textContent = 'ارفع الملف'; }
  }

  document.addEventListener('change', function (ev) {
    if (ev.target && ev.target.id === 'fileinput') {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      state.pending = file;
      var t = document.getElementById('drop-title');
      if (t) t.textContent = file.name;
      var ti = document.getElementById('f-title');
      if (ti && !ti.value) ti.value = file.name.replace(/\.pdf$/i, '');
    }
  });

  ['dragenter', 'dragover'].forEach(function (evn) {
    document.addEventListener(evn, function (ev) {
      var d = ev.target.closest && ev.target.closest('.drop');
      if (d) { ev.preventDefault(); d.classList.add('dragging'); }
    });
  });
  ['dragleave', 'drop'].forEach(function (evn) {
    document.addEventListener(evn, function (ev) {
      var d = ev.target.closest && ev.target.closest('.drop');
      if (d) { ev.preventDefault(); d.classList.remove('dragging'); }
    });
  });
  document.addEventListener('drop', function (ev) {
    var d = ev.target.closest && ev.target.closest('.drop');
    if (!d) return;
    var file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
    if (!file) return;
    state.pending = file;
    var t = document.getElementById('drop-title');
    if (t) t.textContent = file.name;
    var ti = document.getElementById('f-title');
    if (ti && !ti.value) ti.value = file.name.replace(/\.pdf$/i, '');
  });

  /* ---------- init ---------- */
  async function onAuthChange(event, session) {
    if (event === 'PASSWORD_RECOVERY') {
      state.session = session;
      state.recovery = true;
      state.authErr = ''; state.authInfo = '';
      state.ready = true;
      paint();
      return;
    }
    var was = !!state.session;
    state.session = session;
    if (session && !was) {
      loadBookmarks();
      state.view = 'home';
      await refresh();
      await checkAI();
    } else if (!session) {
      state.profile = null; state.isAdmin = false; state.files = []; state.bookmarks = new Set();
      paint();
    }
  }

  (async function init() {
    try { if (localStorage.getItem('daftar:theme') === 'dark') document.documentElement.classList.add('dark'); } catch (e) {}
    state.authMode = 'in';
    sb.auth.onAuthStateChange(onAuthChange);
    var rec = null;
    try { rec = JSON.parse(sessionStorage.getItem('daftar:recovery') || 'null'); } catch (e) {}
    if (rec && rec.access_token) {
      var rs = await sb.auth.setSession({ access_token: rec.access_token, refresh_token: rec.refresh_token });
      sessionStorage.removeItem('daftar:recovery');
      if (rs.data && rs.data.session) {
        state.session = rs.data.session;
        state.recovery = true;
      }
    }
    if (!state.session) {
      var s = await sb.auth.getSession();
      state.session = s.data && s.data.session ? s.data.session : null;
    }
    if (state.session) {
      loadBookmarks();
      if (!state.recovery) { await refresh(); await checkAI(); }
    }
    state.ready = true;
    paint();
  })();
})();
