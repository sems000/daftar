/* يلا نذاكر — v2. One surface: the assistant teaches from the lecture,
   the lecture page holds its file, video and questions, search leads. */
(function () {
  /* read before the supabase client is built: it consumes and clears the auth
     hash, and the recovery link used to lose its own flag that way */
  var LINK_HINT = String(location.hash || '') + String(location.search || '');
  var RECOVERY_HINT = /(type=recovery|type=invite)/.test(LINK_HINT);
  var CFG = window.__SB_CONFIG || {};
  var SB_URL = CFG.url;
  var SB_KEY = CFG.key;
  /* config.js or the supabase bundle failing to load used to throw here and leave the
     page on «بحمّل…» forever. Say it in Arabic and give him a button instead. */
  if (!window.supabase || !SB_URL || !SB_KEY) {
    bootFailed();
    return;
  }
  var sb = window.supabase.createClient(SB_URL, SB_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: window.localStorage,
      storageKey: 'sb-' + (CFG.ref || 'osojovarfjjdlmehion') + '-auth-token'
    }
  });

  function bootFailed() {
    var app = document.getElementById('app') || document.body;
    app.innerHTML = '<div class="gate"><div class="card" role="alert">' +
      '<p class="eyebrow">يلا نذاكر</p>' +
      '<h1 style="font-size:1.15rem;margin:.2rem 0 .6rem">الصفحة مش قادرة تفتح</h1>' +
      '<p class="hint" style="margin:0 0 .8rem">حصلت مشكلة في تحميل الصفحة — غالبًا النت قطع، أو حاجة في المتصفح منعتها. جرّب تاني.</p>' +
      '<div class="actions"><button class="btn primary" id="boot-retry">حاول تاني</button></div>' +
      '</div></div>';
    var b = document.getElementById('boot-retry');
    if (b) b.onclick = function () { location.reload(); };
  }

  var SUBJECTS = [
    { name: 'البرمجة', c: 1 }, { name: 'اللغة الإنجليزية', c: 2 }, { name: 'الرياضيات', c: 3 },
    { name: 'الذكاء الاصطناعي', c: 4 }, { name: 'أساسيات الحاسب', c: 5 }, { name: 'الفيزياء', c: 6 },
    { name: 'الإلكترونيات', c: 7 },
    /* second year, first term. The name here is the subject value the library rows
       carry (Arabic), and SUBJ_EN turns it into the English name the student sees.
       The order of this block is the order both pages show, so they always agree. */
    { name: 'هياكل بيانات', c: 8 }, { name: 'الاحتمالات والإحصاء', c: 9 },
    { name: 'معالجة الإشارة الرقمية', c: 10 }, { name: 'الهياكل المنفصلة', c: 11 },
    { name: 'أسس نظم المعلومات', c: 12 }, { name: 'أخلاقيات المهنة', c: 13 },
    { name: 'البرمجة الشيئية', c: 14 }, { name: 'رياضيات 3', c: 15 },
    { name: 'ريادة أعمال', c: 16 }
  ];
  var SUBJ_IMG = {
    'البرمجة': 'assets/sub-programming.svg', 'اللغة الإنجليزية': 'assets/sub-english.svg',
    'الرياضيات': 'assets/sub-math.svg', 'الذكاء الاصطناعي': 'assets/sub-ai.svg',
    'أساسيات الحاسب': 'assets/sub-computer.svg', 'الفيزياء': 'assets/sub-physics.svg',
    'الإلكترونيات': 'assets/sub-electronics.svg',
    'Data Structures': 'assets/sub-programming.svg', 'Probability and Statistics': 'assets/sub-math.svg',
    'Digital Signal Processing': 'assets/sub-physics.svg', 'Discrete Structures': 'assets/sub-math.svg',
    'Foundations of Information Systems': 'assets/sub-computer.svg', 'Professional Ethics': 'assets/mark.svg',
    'Object-Oriented Programming': 'assets/sub-programming.svg', 'Mathematics III': 'assets/sub-math.svg',
    'Entrepreneurship': 'assets/mark.svg',
    /* the same subjects by their Arabic name, so a row that arrives in Arabic still
       gets its icon and its label */
    'هياكل بيانات': 'assets/sub-programming.svg', 'الاحتمالات والإحصاء': 'assets/sub-math.svg',
    'معالجة الإشارة الرقمية': 'assets/sub-physics.svg', 'الهياكل المنفصلة': 'assets/sub-math.svg',
    'أسس نظم المعلومات': 'assets/sub-computer.svg', 'أخلاقيات المهنة': 'assets/mark.svg',
    'البرمجة الشيئية': 'assets/sub-programming.svg', 'رياضيات 3': 'assets/sub-math.svg',
    'ريادة أعمال': 'assets/mark.svg'
  };
  var CAT = { lecture: 'Lecture', section: 'Section', reference: 'Reference', summary: 'Summary', past_exam: 'Past Exam', video: 'Video' };
  /* the library has three kinds: محاضرات، سكاشن، مراجع. Exams, summaries and books
     are all مراجع, so a file that is neither a lecture nor a section is never dropped. */
  var KINDS = [['lec', 'Lectures'], ['sec', 'Sections'], ['sum', 'Summaries'], ['rev', 'Reviews'], ['exam', 'Past Exams'], ['ref', 'References']];
  /* a review is a finished video that belongs to no single lecture. It is stored as a
     summary row whose file is an external video, so it is neither a numbered lecture
     nor a PDF summary, and it gets its own kind so it can be found on its own. */
  /* A review is a finished video stored as a summary row, so the link has to be a
     video: an mp4/webm file, or a Drive file that carries the player's poster fragment.
     A Drive PDF preview is a summary, not a review. */
  function reviewRow(f) {
    if (!f || f.category !== 'summary') return false;
    var u = externalUrl(f);
    if (!u) return false;
    return isVideoFile(u) || /[#&]poster=/i.test(u);
  }
  function kindOf(f) {
    if (f.category === 'lecture') return 'lec';
    if (f.category === 'section') return 'sec';
    if (f.category === 'summary') return reviewRow(f) ? 'rev' : 'sum';
    if (f.category === 'past_exam') return 'exam';
    return 'ref';
  }
  function kindTag(f) { return reviewRow(f) ? 'Review' : (CAT[f.category] || ''); }
  var SUBJ_EN = {
    'البرمجة': 'Programming', 'اللغة الإنجليزية': 'English', 'الرياضيات': 'Mathematics',
    'الذكاء الاصطناعي': 'Artificial Intelligence', 'أساسيات الحاسب': 'Computer Basics',
    'الفيزياء': 'Physics', 'الإلكترونيات': 'Electronics',
    'هياكل بيانات': 'Data Structures', 'الاحتمالات والإحصاء': 'Probability and Statistics',
    'معالجة الإشارة الرقمية': 'Digital Signal Processing', 'الهياكل المنفصلة': 'Discrete Structures',
    'أسس نظم المعلومات': 'Foundations of Information Systems', 'أخلاقيات المهنة': 'Professional Ethics',
    'البرمجة الشيئية': 'Object-Oriented Programming', 'رياضيات 3': 'Mathematics III',
    'ريادة أعمال': 'Entrepreneurship'
  };
  function subjLabel(n) { return SUBJ_EN[n] || n; }

  /* Second term. The files table has no term column and we cannot add one, so the
     term lives here: a subject on this list is term 2, anything else is term 1.
     No subject name appears in both terms, so no file can land in both lists and
     the two terms never mix in one screen. If a term column ever exists, it
     replaces this list and the data does not change. */
  var TERM2_SUBJECTS = ['Physics 2', 'Programming II', 'Digital Logic and Design', 'Math 2',
    'Computing Economics', 'Thinking Skills and Problem Solving', 'Report Writing', 'English 2'];
  function termOf(subject) { return TERM2_SUBJECTS.indexOf(subject) >= 0 ? '2' : '1'; }
  function termName(t) { return t === '2' ? 'الترم التاني' : 'الترم الأول'; }
  var TERM_LIST = [['1', 'الترم الأول'], ['2', 'الترم التاني']];

  var S = {
    session: null, profile: null, files: [], names: {}, ready: false, fromCache: false, countsReady: false,
    view: 'home', subject: '', kind: '', lectureId: '', term: '1', adminYear: '', tab: 'teach', sel: [], selMode: false, selMsg: '', selSent: false, vreqBusy: false, selCopied: '',
    combo: [], comboLessons: [], comboLive: [], comboDone: 0, comboTotal: 0, comboBusy: false, comboStep: '', comboPlan: '', comboPlanBusy: false, comboPlanErr: '', comboErr: '', comboLang: 'ar', comboAr: '', comboEn: '', comboFiles: [], comboEnBusy: false,
    lesson: null, readNote: '', quiz: null, quizPool: null, quizWant: 0, lessonAr: {}, quizTiming: 'each', quizReq: null, qi: 0, picked: null, score: 0, quizDone: false, quizSteps: '', loading: '', error: '', q: '', exam: null, quizErr: '', sum: null, sumBusy: false, sumErr: '', sumNote: '',
    signin: { email: '', password: '', password2: '', mode: 'in', err: '', info: '', busy: false, year: '1' },
    limit: 60, acctOpen: false, answers: [],
    chat: [], chatBusy: false, recovery: false, recPass: '', recErr: '', recBusy: false, admin: false, pub: { url: '', lecture: '', busy: false, msg: '', err: '' },
    adm: { q: '', url: '', lecture: '', busy: false, msg: '', err: '', limit: 30, confirmDel: '' },
    admTab: 'files', users: [], libOpen: false, upOpen: false,
    up: { kind: 'lec', subject: '', no: '', title: '', busy: false, err: '', msg: '' },
    usage: null, usageBusy: false, act: null, views: {}, favs: {}, myOpens: [], myUploads: [], acctBusy: false,
    rejectFor: '', rejectWhy: '', outAsk: false, blockAsk: { id: '', to: false, email: '' }, vreq: { mine: [], all: [], err: '', msg: '', busy: false },
    teachLang: 'ar', suggBusy: false, suggErr: '', suggMsg: '',
    nights: null, nightsErr: '', nightSubject: '', nightNotice: false, nightExtra: '', nightPast: '', nightPrac: '', nightBanksol: '', nightSplit: ''
  };
  /* Drive read directly from the folder, so a file he drops in shows up on load.
     The key is restricted to this origin and to the Drive API. */
  var DRIVE = {
    key: 'AIzaSyCfFyC5b6YO7doCbKB18xYJPXjk9HRVtXw',
    folders: [{ id: '1mncOe2f2pcgwG1k5zZqWqfqQlX9Fp4uV', subject: 'أساسيات الحاسب' }]
  };
  var BUILD = '1798213350';
  var urls = {};
  var root = document.getElementById('app');

  /* the model sometimes returns HTML entities and its own "A." / "B)" prefixes;
     undo both before they reach the page, otherwise a student sees "&#39;" and "B. B. …" */
  function deEnt(s) {
    var x = String(s == null ? '' : s);
    for (var k = 0; k < 3; k++) {           /* the model sometimes double-escapes: &amp;quot; */
      var y = x
        .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
        .replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(parseInt(d, 10)); })
        .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
        .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&');
      if (y === x) break;
      x = y;
    }
    return x;
  }
  function optText(o) { return deEnt(o).replace(/^\s*[\(\[]?\s*[A-Da-d]\s*[\.\)\]:\-\u2013]\s*/, '').trim(); }
  function esc(s) { return deEnt(s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function icon(name, cls) {
    var p = {
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
      spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M17.7 6.3l-2.8 2.8M9.1 14.9l-2.8 2.8"/>',
      book: '<path d="M6 3h10a2 2 0 0 1 2 2v16H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M8 3v18"/>',
      /* a year badge, not a book: the pill next to «سنة 1» is about which year you are in */
      cap: '<path d="M2 8.5 12 4l10 4.5-10 4.5-10-4.5Z"/><path d="M6 10.7V16c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-5.3"/><path d="M22 9v5"/>',
      play: '<path d="M8 5v14l11-7-11-7Z"/>',
      file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/>',
      quiz: '<path d="M9 9a3 3 0 1 1 4.5 2.6c-.9.6-1.5 1.2-1.5 2.4"/><circle cx="12" cy="18" r="1"/>',
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>'
    }[name] || '';
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" class="' + (cls || '') + '" width="18" height="18">' + p + '</svg>';
  }

  /* ---------- data ---------- */
  var DEMO = /[?&]demo=1/.test(location.search);
  function demoFiles() {
    var out = [], n = 0;
    var plan = [
      ['البرمجة', 13], ['اللغة الإنجليزية', 14], ['الرياضيات', 9], ['الذكاء الاصطناعي', 4],
      ['أساسيات الحاسب', 11], ['الفيزياء', 22], ['الإلكترونيات', 22]
    ];
    plan.forEach(function (row) {
      for (var i = 1; i <= row[1]; i++) {
        n++;
        out.push({ id: 'demo-' + n, title: row[0] + ' - Lecture ' + i, subject: row[0], category: 'lecture', academic_year: '1', owner_id: 'demo', storage_path: 'demo/' + n + '.pdf', size_bytes: 1200000, created_at: new Date().toISOString() });
      }
      if (row[0] === 'البرمجة') {
        out.push({ id: 'demo-v1', title: 'Lecture 1', subject: row[0], category: 'lecture', academic_year: '1', owner_id: 'demo', storage_path: 'external:https://drive.google.com/file/d/18I3CziddusG3FQiJg_wThlr0D1JKUbOa/preview', size_bytes: null, created_at: new Date().toISOString() });
      }
      out.push({ id: 'demo-s-' + row[0], title: row[0] + ' - Section 1', subject: row[0], category: 'section', academic_year: '1', owner_id: 'demo', storage_path: 'demo/s.pdf', size_bytes: 400000, created_at: new Date().toISOString() });
      out.push({ id: 'demo-e-' + row[0], title: row[0] + ' - Midterm 2024', subject: row[0], category: 'past_exam', academic_year: '1', owner_id: 'demo', storage_path: 'demo/e.pdf', size_bytes: 300000, created_at: new Date().toISOString() });
    });
    return out;
  }

  function isRecoveryLink() {
    var h = location.hash || '';
    return /(^|[#&])type=recovery/.test(h) || /(^|[#&])type=invite/.test(h);
  }

  function applyLoc() {
    var p = new URLSearchParams(location.search);
    var lid = p.get('lecture'), v = p.get('view'), nsub = p.get('subject');
    if (lid && lectureById(lid)) { S.lectureId = lid; S.view = 'session'; }
    else if (v === 'nights') { S.view = 'nights'; S.lectureId = ''; S.nightSubject = nsub || ''; }
    else if (v === 'library') { S.view = 'library'; S.lectureId = ''; }
    else { S.view = 'home'; S.lectureId = ''; }
  }

  /* Pages caches index.html for ten minutes, so a tab can keep running an old
     bundle long after a fix ships. Ask for the current build and move onto it once. */
  function checkBuild() {
    try {
      fetch('./version.txt?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (v) {
        v = String(v || '').trim();
        if (!v || v === BUILD) return;
        if (sessionStorage.getItem('bust') === v) return;
        sessionStorage.setItem('bust', v);
        var u = new URL(location.href);
        u.searchParams.set('b', v);
        location.replace(u.toString());
      }).catch(function () {});
    } catch (e) {}
  }

  async function boot() {
    checkBuild();
    window.addEventListener('popstate', function () {
      if (!S.ready) return;
      applyLoc(); S.error = ''; render();
    });
    if (RECOVERY_HINT || isRecoveryLink()) S.recovery = true;
    sb.auth.onAuthStateChange(function (evt) {
      if (evt === 'PASSWORD_RECOVERY') { S.recovery = true; render(); }
    });
    if (DEMO) {
      S.session = { access_token: 'demo', user: { id: 'demo' } };
      S.profile = { display_name: 'محمد', role: 'student', academic_year: '1' };
      S.files = demoFiles();
      S.ready = true;
      try { applyLoc(); } catch (e) {}
      S.subject = 'الفيزياء';
      render();
      return;
    }
    /* the stored session can take many seconds to answer on a cold load, and the
       page used to stay blank until it did. Paint straight away instead, and pick
       the session up whenever it actually arrives. */
    var authP = sb.auth.getSession().catch(function () { return { data: { session: null } }; });
    var r = await Promise.race([
      authP,
      new Promise(function (res) { setTimeout(function () { res({ __slow: true, data: { session: null } }); }, 2500); })
    ]);
    S.session = (r && r.data && r.data.session) || null;
    if (r && r.__slow) {
      authP.then(function (rr) {
        var late = rr && rr.data ? rr.data.session : null;
        if (late && !S.session) {
          S.session = late;
          loadAll().then(function () { S.ready = true; render(); }).catch(function () {});
        }
      });
    } else if (!S.session) {
      // the token may just need refreshing (new tab, or a stale access token)
      try {
        var rr = await sb.auth.refreshSession();
        if (rr && rr.data && rr.data.session) S.session = rr.data.session;
      } catch (e) { /* stay signed out only if there is really nothing stored */ }
    }
    if (S.session) {
      // keep this tab and any other tab in step with the stored session
      try {
        window.addEventListener('storage', function (ev) {
          if (ev.key && ev.key.indexOf('-auth-token') > -1) sb.auth.getSession().then(function (g) {
            S.session = g.data.session || null;
            if (!S.session) render();
          });
        });
      } catch (e) {}
    }
    sb.auth.onAuthStateChange(function (_e, s) { S.session = s; if (!s) { S.ready = true; render(); } });
    if (!S.session) { S.ready = true; render(); return; }
    await loadAll();
    S.ready = true;
    var deep = new URLSearchParams(location.search).get('lecture');
    if (deep) openLecture(deep);
    var qs = new URLSearchParams(location.search);
    if (!deep && qs.get('view') === 'nights') { S.view = 'nights'; S.nightSubject = qs.get('subject') || ''; }
    /* the search lives in the URL, so a refresh or a shared link keeps it */
    var q0 = qs.get('q');
    if (q0 && !deep) { S.q = q0; S.view = 'library'; }
    render();
  }

  function driveKind(name) {
    var n = String(name || '').toLowerCase();
    if (/lecture|محاضر/.test(n)) return 'lecture';
    if (/practice|exam|question|bank|امتحان|أسئلة/.test(n)) return 'past_exam';
    if (/summar|explained|ملخص/.test(n)) return 'summary';
    if (/textbook|book|reference|مرجع|كتاب/.test(n)) return 'reference';
    if (/section|sec|سكشن/.test(n)) return 'section';
    return '';
  }
  function driveTitle(name) {
    return String(name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/\s+/g, ' ').trim();
  }
  async function driveList(folderId) {
    var q = encodeURIComponent("'" + folderId + "' in parents and trashed = false");
    var url = 'https://www.googleapis.com/drive/v3/files?q=' + q +
      '&fields=' + encodeURIComponent('files(id,name,mimeType,size,modifiedTime)') +
      '&pageSize=200&orderBy=name&key=' + encodeURIComponent(DRIVE.key);
    var r = await fetch(url);
    if (!r.ok) throw new Error('drive ' + r.status);
    var d = await r.json();
    return d.files || [];
  }
  /* one folder listing that cannot hang the load */
  function driveFolder(id) {
    return Promise.race([
      driveList(id),
      new Promise(function (res) { setTimeout(function () { res([]); }, 8000); })
    ]).then(function (r) { return r || []; });
  }

  async function loadDrive() {
    var out = [];
    /* the subject folders are independent of each other, and listing them one after
       another cost six round trips end to end — measured at 2.7s of the load, which
       was most of what the library waited for. They go together now, and one folder
       failing no longer empties the rest. */
    try {
      var batches = await Promise.all(DRIVE.folders.map(function (top) {
        return (async function () {
          var rows = [];
          try {
            var kids = await driveFolder(top.id);
            for (var k = 0; k < kids.length; k++) {
              var kid = kids[k];
              var isFolder = kid.mimeType === 'application/vnd.google-apps.folder';
              if (!isFolder) {
                var kindFile = driveKind(kid.name);
                if (!kindFile) continue;
                rows.push({ id: 'drive:' + kid.id, title: driveTitle(kid.name), subject: top.subject,
                  category: CAT_OF_KIND[kindFile] || 'reference', academic_year: 1, owner_id: '',
                  storage_path: 'external:https://drive.google.com/file/d/' + kid.id + '/preview',
                  size_bytes: +(kid.size || 0), status: 'approved', drive: true });
                continue;
              }
              var kind = driveKind(kid.name);
              if (!kind) continue;
              if (/video/i.test(kid.name)) continue;
              var files = await driveFolder(kid.id);
              for (var j = 0; j < files.length; j++) {
                var f = files[j];
                if (f.mimeType === 'application/vnd.google-apps.folder') continue;
                if (!/pdf|image|word|presentation/i.test(f.mimeType)) continue;
                rows.push({ id: 'drive:' + f.id, title: driveTitle(f.name), subject: top.subject,
                  category: CAT_OF_KIND[kind] || 'reference', academic_year: 1, owner_id: '',
                  storage_path: 'external:https://drive.google.com/file/d/' + f.id + '/preview',
                  size_bytes: +(f.size || 0), status: 'approved', drive: true });
              }
            }
          } catch (eFolder) { S.driveErr = 'مش قادر أقرا فولدر Drive دلوقتي. الملفات المحفوظة في المكتبة زي ما هي.'; }
          return rows;
        })();
      }));
      batches.forEach(function (rows) { out = out.concat(rows); });
    } catch (e) {
      S.driveErr = 'مش قادر أقرا فولدر Drive دلوقتي. الملفات المحفوظة في المكتبة زي ما هي.';
    }
    S.drive = out;
  }

  /* the copy of the library he already saw, so a returning visit paints at once.
     Keyed by his own id, so one account can never see another's list. */
  var LIB_CACHE = 'yn_lib_v1_';
  function readLibCache(uid) {
    try {
      var raw = localStorage.getItem(LIB_CACHE + uid);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.files || !o.files.length) return null;
      return o;
    } catch (e) { return null; }
  }
  function writeLibCache(uid, profile, files, drive) {
    try {
      localStorage.setItem(LIB_CACHE + uid, JSON.stringify({ t: Date.now(), profile: profile, files: files, drive: drive || [] }));
    } catch (e) {}
  }

  async function loadAll() {
    var uid = S.session.user.id;
    /* the saved copy first, so a returning visit paints before the network */
    var cached = readLibCache(uid);
    if (cached) {
      S.profile = cached.profile || null;
      S.files = cached.files || [];
      S.drive = cached.drive || [];
      S.fromCache = true;
      S.countsReady = false;
      S.ready = true;
      render();
    }
    var head = await Promise.all([
      sb.from('profiles_with_year').select('id,display_name,role,academic_year').eq('id', uid).maybeSingle(),
      sb.from('files').select('id,title,subject,category,academic_year,owner_id,storage_path,size_bytes,created_at,status,reject_reason').order('created_at', { ascending: false })
    ]);
    S.profile = (head[0] && head[0].data) || null;
    S.files = (head[1] && head[1].data) || [];
    S.fromCache = false;
    S.countsReady = false;
    S.ready = true;
    render();
    /* Everything below is deferred and deliberately NOT awaited: boot and sign-in
       finish on the profile and the file list alone, so no deferred read — Drive,
       counts, requests, suggestions — can ever hold the page. Each of them is also
       raced against a timeout inside read(). */
    loadRest(uid).catch(function () {});
  }

  async function loadRest(uid) {
    S.nights = null; S.nightsErr = '';
    loadNights();
    var ids = [];
    S.files.forEach(function (x) { if (x.owner_id && ids.indexOf(x.owner_id) < 0) ids.push(x.owner_id); });
    var admin = isAdmin();
    S.favs = {}; S.myOpens = []; S.myUploads = []; S.views = {};
    function read(fn) {
      /* a deferred read can never hold the load: if it hangs it resolves empty */
      return Promise.race([
        Promise.resolve().then(fn).catch(function () {}),
        new Promise(function (res) { setTimeout(function () { res(null); }, 12000); })
      ]);
    }
    await Promise.all([
      admin ? read(function () {
        return sb.from('profiles').select('id,display_name,email,role,enrolment_year,created_at,blocked').order('created_at', { ascending: false })
          .then(function (u) { S.users = (u && u.data) || []; });
      }) : null,
      read(function () {
        return sb.from('file_view_counts').select('file_id,views').then(function (vc) {
          (vc.data || []).forEach(function (x) { S.views[x.file_id] = x.views; });
        });
      }),
      read(function () {
        return sb.from('favorites').select('file_id').eq('user_id', uid).then(function (fv) {
          (fv.data || []).forEach(function (x) { S.favs[x.file_id] = 1; });
        });
      }),
      read(function () {
        return sb.from('file_opens').select('file_id,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(20)
          .then(function (op) { S.myOpens = op.data || []; });
      }),
      read(loadDrive),
      read(loadVideoRequests),
      ids.length ? read(function () {
        return sb.from('directory').select('id,display_name').in('id', ids).then(function (d) {
          (d.data || []).forEach(function (x) { S.names[x.id] = x.display_name; });
        });
      }) : null
    ]);
    if ((S.drive || []).length) {
      var seen = {};
      S.files.forEach(function (x) { seen[normT(x.title) + '|' + x.subject] = 1; });
      S.drive.forEach(function (d) {
        var key = normT(d.title) + '|' + d.subject;
        if (!seen[key]) { seen[key] = 1; S.files.push(d); }
      });
    }
    S.myUploads = (S.files || []).filter(function (x) { return x.owner_id === uid; });
    writeLibCache(uid, S.profile, S.files, S.drive);
    S.fromCache = false;
    S.countsReady = true;
    render();
  }

  function myYear() { return String((S.profile && S.profile.academic_year) || 1); }
  function isAdmin() { return !!(S.profile && S.profile.role === 'admin'); }

  // the student only ever sees his own year; an admin sees everything
  function yearFiles() {
    return S.files.filter(function (f) {
      /* the admin can look at one year at a time; «كل السنين» is the default */
      if (isAdmin()) return !S.adminYear || String(f.academic_year) === String(S.adminYear);
      return String(f.academic_year) === myYear();
    });
  }
  /* the same filter on the nights rows: a student never sees this, and never sees
     another year either way */
  function adminYearBar() {
    if (!isAdmin()) return '';
    var opts = [['', 'كل السنين'], ['1', 'سنة 1'], ['2', 'سنة 2']];
    return '<div class="chips admin-year" style="margin-bottom:.7rem">' +
      opts.map(function (o) {
        return '<button class="chip" data-ayear="' + o[0] + '" aria-pressed="' + (String(S.adminYear) === o[0]) + '">' + esc(o[1]) + '</button>';
      }).join('') + '</div>';
  }
  /* ليالي الامتحان بتتقسط على السنين: الطالب بيشوف مواد سنته بس، والأدمن بيشوف الكل.
     الصفوف اللي اتضافت قبل ما يبقى فيه عمود السنة بتتحسب سنة أولى. */
  function nightsRows() {
    var all = S.nights || [];
    if (isAdmin()) {
      if (!S.adminYear) return all;
      return all.filter(function (r) { return String(r.academic_year || '1') === String(S.adminYear); });
    }
    var y = myYear();
    return all.filter(function (r) { return String(r.academic_year || '1') === y; });
  }
  function isPending(f) { return String((f && f.status) || '') === 'pending'; }
  function visible() {
    return yearFiles().filter(function (f) { return !isPending(f) && f.status !== 'rejected' && termOf(f.subject) === S.term; });
  }
  function subjectList() {
    var seen = {}, out = [];
    visible().forEach(function (f) { if (!seen[f.subject]) { seen[f.subject] = 1; out.push(f.subject); } });
    var known = SUBJECTS.filter(function (s) { return seen[s.name]; }).map(function (s) { return s.name; })
      .concat(out.filter(function (n) { return !SUBJECTS.some(function (s) { return s.name === n; }); }));
    if (S.term === '2') {
      // his own second-term subjects show even before a file lands in one
      return TERM2_SUBJECTS.concat(known.filter(function (n) { return TERM2_SUBJECTS.indexOf(n) < 0; }));
    }
    return known;
  }
  /* the number only when the title actually says lecture/section/chapter/part; the old
     fallback to "the last number in the name" filed unrelated files into a lecture */
  function numStrict(f) {
    var m = /(?:lecture|lab|section|sec|exam|chapter|ch|part|محاضرة)\s*[-#:]?\s*(\d+)/i.exec(String((f && f.title) || ''));
    return m ? parseInt(m[1], 10) : null;
  }
  function num(f) {
    var t = String(f.title || '');
    var m = /(?:lecture|lab|section|sec|exam|chapter|ch|part|محاضرة)\s*[-#:]?\s*(\d+)/i.exec(t);
    if (m) return parseInt(m[1], 10);
    var all = t.match(/\d+/g);
    if (all && all.length) return parseInt(all[all.length - 1], 10);
    return 9999;
  }
  // "Lecture 5 Part 2" and "Lecture 5 Part 1" share a number; the part keeps them apart
  function partOf(f) {
    var m = /part\s*(\d+)/i.exec(String((f && f.title) || ''));
    return m ? m[1] : '';
  }
  /* what to call a file in a request: its lecture number when it has one,
     otherwise its own title — never the 9999 fallback */
  function lecLabel(f) {
    var n = num(f);
    var base = n < 9999 ? String(n) : String((f && f.title) || '').trim();
    if (partOf(f)) base += ' جزء ' + partOf(f);
    return base;
  }

  /* One lecture is one number: files that belong to the same number (Lecture 5
     Part 1 and Part 2, a lecture plus its chapter file) are one chip that opens
     all of them, and the list is ordered by the number as a number. */
  function lectureGroups(subject) {
    var map = {}, order = [], vids = {};
    visible().forEach(function (f) {
      if (f.category !== 'lecture' || f.subject !== subject) return;
      var n = numStrict(f);
      if (n === null) { n = 'x' + f.id; }
      if (isVideo(f)) { if (!vids[n]) vids[n] = []; vids[n].push(f); return; }
      if (!map[n]) { map[n] = []; order.push(n); }
      map[n].push(f);
    });
    // a lecture that exists only as a video still gets a chip, so it is reachable
    // without searching; where a document exists it stays the chip's anchor
    Object.keys(vids).forEach(function (k) {
      var n = +k;
      if (map[n]) return;
      map[n] = vids[n]; order.push(n);
    });
    // a number that exists only as a section still needs a chip: otherwise that file
    // is invisible in the study session, which is the one place he works
    var secOnly = {};
    visible().forEach(function (f) {
      if (f.category !== 'section' || f.subject !== subject) return;
      var n = numStrict(f);
      if (n === null || map[n] || vids[n]) return;
      map[n] = [f]; order.push(n); secOnly[n] = true;
    });
    order.sort(function (a, b) {
      var an = typeof a === 'number', bn = typeof b === 'number';
      if (an && bn) return a - b;
      if (an) return -1;
      if (bn) return 1;
      return 0;
    });
    return order.map(function (n) {
      var files = map[n].sort(function (a, b) {
        var pa = partOf(a), pb = partOf(b);
        if (pa && pb) return (+pa) - (+pb);
        if (pa) return 1;
        if (pb) return -1;
        return String(a.title).localeCompare(String(b.title), 'ar');
      });
      return { n: n, files: files, secOnly: !!secOnly[n] };
    }).sort(function (a, b) {
      var an = typeof a.n === 'number', bn = typeof b.n === 'number';
      if (an && !bn) return -1;
      if (!an && bn) return 1;
      if (!an && !bn) return chipLabel(a).localeCompare(chipLabel(b), 'ar');
      return 0;
    }).filter(function (g) {
      if (chipLabel(g)) return true;
      try { console.warn('picker: dropped a file with no usable title or filename', g.files.map(function (f) { return f.id; })); } catch (e) {}
      return false;
    });
  }
  /* the order a student reads a course in: subject, then kind, then lecture number,
     with the unnumbered files after the numbered ones instead of mixed in */
  var KIND_RANK = { lec: 0, sec: 1, sum: 2, rev: 3, exam: 4, ref: 5 };
  function subjectRank(n) {
    for (var i = 0; i < SUBJECTS.length; i++) if (SUBJECTS[i].name === n) return i;
    return 999;
  }
  function newestFirst(list) {
    return list.slice().sort(function (a, b) {
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
  }
  function courseOrder(a, b) {
    var sa = subjectRank(a.subject), sb = subjectRank(b.subject);
    if (sa !== sb) return sa - sb;
    if (a.subject !== b.subject) return String(a.subject).localeCompare(String(b.subject), 'ar');
    var ka = KIND_RANK[kindOf(a)], kb = KIND_RANK[kindOf(b)];
    if (ka !== kb) return ka - kb;
    var na = numStrict(a), nb = numStrict(b);
    if (na === null && nb !== null) return 1;
    if (nb === null && na !== null) return -1;
    if (na !== null && nb !== null && na !== nb) return na - nb;
    return String(a.title || '').localeCompare(String(b.title || ''), 'ar');
  }
  function lecturesOf(subject) {
    var out = [];
    lectureGroups(subject).forEach(function (g) { out = out.concat(g.files); });
    return out;
  }
  function groupOf(f) {
    if (!f) return null;
    var gs = lectureGroups(f.subject), n = numStrict(f);
    if (n === null) return null;
    for (var i = 0; i < gs.length; i++) if (gs[i].n === n) return gs[i];
    return null;
  }
  function groupHasVideo(subject, n) {
    return visible().some(function (x) { return isVideo(x) && x.subject === subject && num(x) === n; });
  }
  function selFiles() {
    return S.sel.map(function (id) { return lectureById(id); }).filter(Boolean);
  }
  var VREQ_STATUS = { requested: 'مطلوب', working: 'بيتعمل', done: 'خلص' };
  function vreqStatus(s) { return VREQ_STATUS[String(s || 'requested')] || 'مطلوب'; }
  function vreqAgo(iso) {
    var t = Date.parse(iso);
    if (!t) return '';
    var m = Math.floor((Date.now() - t) / 60000);
    if (m < 1) return 'دلوقتي';
    if (m < 60) return 'من ' + m + ' دقيقة';
    var h = Math.floor(m / 60);
    if (h < 24) return 'من ' + h + ' ساعة';
    return 'من ' + Math.floor(h / 24) + ' يوم';
  }
  /* a request whose video came back as parts: the same sequential player the subject
     reviews use, so two halves play as one with one timeline */
  function vreqParts(r) {
    var u = String((r && r.video_url) || '').trim();
    if (!u || u.charAt(0) !== '[') return [];
    try {
      var a = JSON.parse(u);
      if (!Array.isArray(a)) return [];
      /* a part can carry a signed path instead of a url; wireSeqPlayer signs the
         path itself, so keep either one or the student sees a finished request with
         no player. */
      return a.filter(function (x) { return x && (x.url || x.path); });
    } catch (e) { return []; }
  }

  function vreqBar(r) {
    var pct = r.status === 'done' ? 100 : r.status === 'working' ? 66 : 33;
    return '<div class="vprog"><span class="vbar"><i style="width:' + pct + '%"></i></span>' +
      '<small>' + esc(vreqStatus(r.status)) + ' · اترفع ' + fmtDay(r.created_at) + (vreqAgo(r.created_at) ? ' · ' + esc(vreqAgo(r.created_at)) : '') + '</small></div>';
  }

  /* what the page promises, in the order it happens: the request is confirmed, it is
     being made, and the link arrives by email. The same words show right after sending
     and on «حسابي», so the state reads the same wherever he looks. */
  function vreqSay(r) {
    /* nothing is emailed from this setup, so the page never promises an email: the
       player on this row is the delivery */
    if (vreqParts(r).length || String(r.video_url || '').trim()) return 'تم تنفيذ طلبك — الفيديو جاهز، شغّله من هنا.';
    if (r.status === 'done') return 'تم تنفيذ طلبك.';
    if (r.status === 'working') return 'جاري تنفيذ طلبك.';
    return 'تم تأكيد طلبك. جاري تنفيذ طلبك.';
  }

  async function saveVideoRequest(sentence) {
    var nums = selFiles().map(lecLabel).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    var row = {
      user_id: S.session.user.id,
      subject: S.subject || '',
      term: String(S.term || '1'),
      lectures: nums.join(', '),
      sentence: sentence,
      status: 'requested'
    };
    /* one request per send: the same account cannot create the same request
       twice while one is still open */
    try {
      var dup = await Promise.race([
        sb.from('video_requests').select('id,status').eq('user_id', S.session.user.id)
          .eq('sentence', sentence).in('status', ['requested', 'working']).limit(1),
        new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, 8000); })
      ]);
      if (dup && !dup.error && dup.data && dup.data.length) {
        S.selSent = true; S.selMsg = ''; S.vreq.msg = ''; S.vreqBusy = false;
        render();
        return;
      }
    } catch (e0) {}
    /* the button must never stay on «بيبعت…»: the insert is raced against a
       timeout, and every path ends by clearing the busy flag */
    try {
      var r = await Promise.race([
        sb.from('video_requests').insert(row),
        new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, 12000); })
      ]);
      if (r && r.error) throw r.error;
      S.selSent = true; S.selMsg = ''; S.vreq.msg = ''; S.vreqBusy = false;
      render();
      loadVideoRequests();
      return;
    } catch (e) {
      S.vreq.msg = 'الطلب جاهز تحت زي ما هو، بس مش اتسجل في الموقع دلوقتي.';
    }
    S.vreqBusy = false; render();
  }

  async function loadVideoRequests() {
    try {
      var mine = await sb.from('video_requests').select('id,subject,term,lectures,sentence,status,note,created_at,updated_at,video_url,video_title')
        .eq('user_id', S.session.user.id).order('created_at', { ascending: false }).limit(30);
      S.vreq.mine = mine.data || [];
    } catch (e) { S.vreq.mine = []; }
    if (isAdmin()) {
      try {
        var all = await sb.from('video_requests').select('id,user_id,subject,term,lectures,sentence,status,note,created_at,video_url,video_title,notified_at,notified_to,notify_error')
          .order('created_at', { ascending: false }).limit(100);
        S.vreq.all = all.data || [];
        /* whether the student actually played it: the newest play row per request */
        try {
          var rids = (S.vreq.all || []).map(function (x) { return x.id; }).filter(Boolean);
          if (rids.length) {
            var pl = await sb.from('plays').select('ref_id,part,position_seconds,created_at,updated_at')
              .eq('kind', 'request').in('ref_id', rids).order('updated_at', { ascending: false });
            var last = {};
            (pl.data || []).forEach(function (x) { if (!last[x.ref_id]) last[x.ref_id] = x; });
            (S.vreq.all || []).forEach(function (x) { x.lastPlay = last[x.id] || null; });
          }
        } catch (ePlays) {}
        var need = [];
        S.vreq.all.forEach(function (r) { if (r.user_id && !S.names[r.user_id] && need.indexOf(r.user_id) < 0) need.push(r.user_id); });
        if (need.length) {
          var dn = await sb.from('directory').select('id,display_name').in('id', need);
          (dn.data || []).forEach(function (x) { if (x.display_name) S.names[x.id] = x.display_name; });
        }
      } catch (e) { S.vreq.all = []; }
    }
  }

  async function setVreqVideo(id, url) {
    S.vreq.err = ''; S.vreq.msg = '';
    url = String(url || '').trim();
    if (!/^https?:\/\//i.test(url)) { S.vreq.err = 'حط لينك http أو https سليم.'; render(); return; }
    var r = await sb.from('video_requests').update({ video_url: url, updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { S.vreq.err = r.error.message || 'مش قادر أحفظ اللينك.'; render(); return; }
    S.vreq.msg = 'اللينك اتحفظ. أول ما تحط الطلب «خلص» الإيميل بيروح لصاحب الطلب لوحده.';
    await loadVideoRequests(); render();
  }

  async function setVreqStatus(id, status) {
    S.vreq.err = ''; S.vreq.msg = '';
    var r = await sb.from('video_requests').update({ status: status, updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { S.vreq.err = r.error.message || 'مش قادر أغيّر الحالة.'; render(); return; }
    // the finished video goes out by email. The function reads the requester's own
    // address from the request's account and sends once per request; the database
    // trigger asks too, and whichever gets there first is the one that sends.
    if (status === 'done') {
      try {
        await fetch(SB_URL + '/functions/v1/notify-video-request', {
          method: 'POST',
          // text/plain keeps it a simple request: no preflight, and the function
          // reads the body as JSON either way
          headers: { 'Content-Type': 'text/plain;charset=UTF-8', apikey: CFG.key },
          body: JSON.stringify({ type: 'done', request_id: id })
        });
      } catch (e) {}
    }
    await loadVideoRequests(); render();
  }

  function selRequestText() {
    var nums = selFiles().map(lecLabel).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    var subj = S.subject ? subjLabel(S.subject) : '';
    return 'عايز فيديو مراجعة للامتحان على محاضرات ' + subj + ' — ' + termName(S.term) + ': ' + nums.join('، ') + '.';
  }
  /* a label a student can read: the title, else the filename, else nothing.
     A uuid or an internal key must never reach the screen. */
  function looksLikeId(t) {
    return /^x?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(t || '').trim());
  }
  function fileLabel(f) {
    var t = String((f && f.title) || '').trim();
    if (t && !looksLikeId(t)) return t;
    var p = String((f && f.storage_path) || '').split('?')[0];
    var base = p.split('/').pop() || '';
    base = base.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').trim();
    if (base && !looksLikeId(base)) return base;
    return '';
  }
  /* The word a subject uses for a numbered lecture comes from its own titles: a subject
     whose files say "Chapter 3" gets Chapter chips, everything else keeps Lecture. No
     second list to keep in step with the library. */
  function numWord(g) {
    var t = String((g && g.files && g.files[0] && g.files[0].title) || '');
    return /(^|\W)(chapter|ch)\s*\d/i.test(t) ? 'Chapter' : 'Lecture';
  }
  function chipLabel(g) {
    var first = g.files[0] || {};
    if (typeof g.n !== 'number' || g.n >= 9999) {
      if (g.files.length > 1) return g.files.length + ' ملف';
      return fileLabel(first);
    }
    // a file that covers two lectures keeps both numbers on its chip
    var m = /(?:lecture|chapter|ch|محاضرة)\s*(\d+)\s*(?:[&,\-\u2013]|and)\s*(\d+)/i.exec(String(g.files[0].title || ''));
    if (m) return numWord(g) + ' ' + m[1] + '&' + m[2];
    return numWord(g) + ' ' + g.n;
  }
  function externalUrl(f) {
    if (!f) return null;
    if (typeof f === 'string') return f.indexOf('external:') === 0 ? f.slice(9) : null;
    var su = f.source_url ? String(f.source_url) : '';
    if (/^https?:\/\//i.test(su)) return su;
    var p = String(f.storage_path || '');
    return p.indexOf('external:') === 0 ? p.slice(9) : null;
  }
  /* a row is a video when its category says so, or when it links out to one. A Drive
     document that the folder listing brings in is a document, not a video: counting it
     as a video made the library's video number jump the moment Drive answered
     (44, then 43, then 44 again under the reader). */
  /* An external Drive link is a document, not a video. Rows that come from the Drive
     feed carry drive:true, but a row stored in the files table with
     storage_path 'external:https://drive.google.com/file/d/<id>/preview' does not,
     so the link itself has to settle it. */
  function isDriveDoc(u) {
    var s = String(u || '');
    return /^https?:\/\/(drive|docs)\.google\.com\//i.test(s) && !isVideoFile(s);
  }
  function isVideo(f) {
    if (!f) return false;
    if (f.category === 'video') return true;
    var u = externalUrl(f);
    if (!u) return false;
    if (f.drive) return false;
    if (isDriveDoc(u)) return false;
    /* a PDF hosted on our own site is a document, not a video: the old rule called
       every non-Drive link a video and counted the maths summary as one */
    if (/\.pdf(\?|#|$)/i.test(String(u))) return false;
    return true;
  }
  /* The assistant reads a file by address: one of our files through a short signed
     link, a file that lives on Drive through Drive's own download link. */
  function directLink(u) {
    var s0 = String(u || '');
    var m = /drive\.google\.com\/file\/d\/([-\w]{10,})/.exec(s0);
    if (m) return 'https://drive.google.com/uc?export=download&id=' + m[1];
    return s0;
  }
  /* A long lecture is one file with title cards inside it. The player cannot read
     chapters out of an mp4 (no browser draws a chapter track), so the row carries them
     as #chapters=t|title;t|title with t in seconds, and the page draws the strip. */
  function clockToSec(v) {
    var parts = String(v || '').split(':'), n = 0;
    for (var i = 0; i < parts.length; i++) {
      var x = Number(parts[i]);
      if (!isFinite(x)) return NaN;
      n = n * 60 + x;
    }
    return n;
  }
  function parseChapters(str) {
    var out = [];
    String(str || '').split(';').forEach(function (pair) {
      var i = pair.indexOf('|');
      if (i < 0) return;
      var raw = pair.slice(0, i).trim();
      var t = /^\d+(\.\d+)?$/.test(raw) ? Math.floor(Number(raw)) : Math.floor(clockToSec(raw));
      if (!isFinite(t) || t < 0) return;
      out.push({ t: t, title: pair.slice(i + 1).trim() });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }
  function chaptersOf(parts) {
    return (parts && parts[0] && parts[0].chapters) || [];
  }
  /* the address the assistant should read, or null when the file has to be signed */
  function aiUrl(f) {
    var ext = externalUrl(f && f.storage_path);
    return ext ? directLink(ext) : null;
  }
  /* A year-2 lecture is one whole-subject PDF on Drive. The assistant reads it through
     Drive's download link; when Drive answers with something that is not the file, the
     student gets this line instead of the service's error. */
  var DRIVE_NO_AI = 'المساعد مش قادر يقرا الملف ده دلوقتي. اقراه من تاب «الملف».';
  /* no file the assistant can read: say what to do instead of printing an error */
  var NO_SOURCE = 'مفيش ملف المساعد يقدر يقراه للمحاضرة دي، فمش هينفع يجهز أسئلة. جرّب تحل من ملفات السكشن والامتحانات من المكتبة.';
  /* never print a service error to a student: an Arabic message from the assistant is
     shown as it is, anything else becomes one plain line */
  function plainAiError(e, f) {
    var m = String((e && e.message) || '');
    if (aiUrl(f) && /pdf/i.test(m)) return DRIVE_NO_AI;
    if (/[\u0600-\u06FF]/.test(m)) return m;
    if (/pdf/i.test(m)) return 'المساعد بيقرا ملفات PDF بس، والملف ده مش PDF.';
    return 'المساعد مش متاح دلوقتي. جرّب تاني بعد شوية.';
  }
  function counts(list) {
    var all = list || visible();
    var vids = all.filter(isVideo).length;
    return { total: all.length, files: all.length - vids, videos: vids };
  }
  function countsLabel(list) {
    var c = counts(list);
    /* the head used to say «410 ملف · 1 فيديو» while the chip beside it said «All 411»
       and the pager said «60 + 351» — the same set counted three ways. One unit now:
       the number of items, with the videos called out inside it. */
    return c.total + ' ملف' + (c.videos ? ' · منها ' + c.videos + ' فيديو' : '');
  }
  /* the set a typed query actually searches: the whole year, videos folded into their
     kind except reviews — the same rule the results list applies, so the number after
     «من» is the set being searched and not a different one */
  function searchPool() {
    return yearFiles().filter(function (f) { return !isVideo(f) || reviewRow(f); });
  }
  function countsLabelCompact(list) {
    var c = counts(list);
    return c.files + ' ملف' + (c.videos ? ' · ' + c.videos + ' فيديو' : '');
  }
  function isDrive(u) { return !!u && /(^|\/\/)drive\.google\.com\//i.test(u); }
  function isYouTube(u) { return /(^|\/\/)(www\.|m\.)?(youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(String(u || '')); }
  function ytId(u) {
    var s = String(u || '');
    if (!isYouTube(s)) return '';
    var m = /[?&]v=([A-Za-z0-9_-]{6,})/.exec(s);
    if (m) return m[1];
    m = /youtu\.be\/([A-Za-z0-9_-]{6,})/i.exec(s);
    if (m) return m[1];
    m = /\/(?:shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/i.exec(s);
    if (m) return m[1];
    return '';
  }
  function ytEmbed(id) { return 'https://www.youtube-nocookie.com/embed/' + id + '?rel=0'; }
  /* an external video can carry its own fallback and poster:
     external:https://host/x.mp4#drive=<drive id>&poster=<image url> */
  function extParts(ext) {
    var out = { src: String(ext || ''), drive: '', poster: '', light: '', chapters: '' };
    var i = out.src.indexOf('#');
    if (i >= 0) {
      var frag = out.src.slice(i + 1);
      out.src = out.src.slice(0, i);
      frag.split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0] === 'drive') out.drive = decodeURIComponent(p[1] || '');
        if (p[0] === 'poster') out.poster = decodeURIComponent(p[1] || '');
        if (p[0] === 'light') out.light = decodeURIComponent(p[1] || '');
        if (p[0] === 'chapters') out.chapters = decodeURIComponent(p[1] || '');
      });
    }
    return out;
  }
  function drivePreview(id) { return 'https://drive.google.com/file/d/' + id + '/preview'; }
  function lectureById(id) { for (var i = 0; i < S.files.length; i++) if (S.files[i].id === id) return S.files[i]; return null; }
  function around(f) {
    if (!f) return { sections: [], exams: [], videos: [], summaries: [], lecture: null };
    var n = num(f), sub = f.subject;
    var same = visible().filter(function (x) { return x.subject === sub; });
    return {
      sections: same.filter(function (x) { return x.category === 'section'; }).sort(function (a, b) { return num(a) - num(b); }),
      exams: same.filter(function (x) { return x.category === 'past_exam'; }).sort(function (a, b) { return num(a) - num(b); }),
      videos: same.filter(function (x) {
        if (!isVideo(x)) return false;
        if (x.title === f.title) return true;
        var owned = same.some(function (y) { return !isVideo(y) && y.title === x.title; });
        if (owned) return false;
        var nx = numStrict(x);
        if (nx === null) return num(x) === n;
        if (nx === numStrict(f)) return true;
        var all = String(x.title || '').match(/\d+/g) || [];
        return all.map(Number).indexOf(numStrict(f)) >= 0;
      }),
      summaries: same.filter(function (x) { return x.category === 'summary'; }).sort(function (a, b) { return num(a) - num(b); })
    };
  }

  async function signed(path) {
    if (urls[path] && urls[path].exp > Date.now() + 60000) return urls[path].url;
    var r = await sb.storage.from('library').createSignedUrl(path, 3600);
    if (r.error) throw r.error;
    urls[path] = { url: r.data.signedUrl, exp: Date.now() + 3000000 };
    return r.data.signedUrl;
  }

  async function ai(body) {
    var r = null, data = {};
    for (var attempt = 0; attempt < 3; attempt++) {
      if (attempt === 2) { try { await new Promise(function (ok) { setTimeout(ok, 400); }); } catch (e) {} }
      var tok = await freshToken(attempt > 0);
      r = await fetch(SB_URL + '/functions/v1/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: 'Bearer ' + tok },
        body: JSON.stringify(body)
      });
      data = await r.json().catch(function () { return {}; });
      // a signed-in user must never be told to sign in: refresh once and retry before showing anything
      if (r.status === 401 && attempt < 2) continue;
      break;
    }
    logAi(r.ok ? (data.provider || 'auto') : 'failed', r.ok);
    if (!r.ok) throw new Error(data.message || 'المساعد مش متاح دلوقتي');
    return data;
  }

  /* supabase-js refreshes the token in the background; the copy we loaded at sign-in
     goes stale after an hour, and the function then tells a signed-in user to sign in.
     Read the live session before every call. */
  async function freshToken(force) {
    try {
      var g = await sb.auth.getSession();
      var s = g && g.data && g.data.session;
      if (s && s.access_token) {
        S.session = s;
        var exp = (s.expires_at || 0) * 1000;
        if (!force && (!exp || exp - Date.now() > 60000)) return s.access_token;
      }
    } catch (e) {}
    try {
      var r = await sb.auth.refreshSession();
      var ns = r && r.data && r.data.session;
      if (ns && ns.access_token) { S.session = ns; return ns.access_token; }
    } catch (e) {}
    // another tab may have refreshed and rotated the token already: read what is stored
    try {
      var g2 = await sb.auth.getSession();
      var s2 = g2 && g2.data && g2.data.session;
      if (s2 && s2.access_token) { S.session = s2; return s2.access_token; }
    } catch (e) {}
    return (S.session && S.session.access_token) || '';
  }

  /* the counter is a side note: if the write fails the answer still comes back */
  function logAi(provider, ok) {
    try {
      var q = sb.from('ai_calls').insert({ user_id: S.session.user.id, provider: String(provider || 'auto'), ok: !!ok });
      if (q && q.then) q.then(function () {}, function () {});
    } catch (e) {}
  }

  /* ---------- uploads ---------- */
  var UP_MAX = 20 * 1024 * 1024, UP_PER_DAY = 5;
  var UP_TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  var CAT_OF_KIND = { lec: 'lecture', sec: 'section', sum: 'summary', exam: 'past_exam', ref: 'reference' };
  var INPUT = 'width:100%;background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.6rem .9rem;color:var(--ink);font-size:.9rem;outline:0';

  function uploadHTML() {
    var u = S.up;
    return '<section class="hero up-box" style="margin:0 0 1rem">' +
      '<p class="eyebrow">ارفع ملف للمكتبة</p>' +
      '<div class="field"><span class="label">النوع</span><span class="select"><select id="up-kind" style="' + INPUT + '">' +
        KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (u.kind === k[0] ? ' selected' : '') + '>' + k[1] + '</option>'; }).join('') +
      '</select></span></div>' +
      '<div class="field"><span class="label">المادة</span><span class="select"><select id="up-sub" style="' + INPUT + '">' +
        '<option value="">اختار المادة…</option>' +
        subjectList().map(function (n) { return '<option value="' + esc(n) + '"' + (u.subject === n ? ' selected' : '') + '>' + esc(subjLabel(n)) + '</option>'; }).join('') +
      '</select></span></div>' +
      '<div class="field"><span class="label">رقم المحاضرة أو السكشن (لو فيه)</span>' +
        '<input id="up-no" value="' + esc(u.no) + '" inputmode="numeric" placeholder="5" style="' + INPUT + '"></div>' +
      '<div class="field"><span class="label">العنوان</span>' +
        '<input id="up-title" value="' + esc(u.title) + '" placeholder="اسم الملف زي ما تحب يظهر" style="' + INPUT + '"></div>' +
      '<div class="field"><span class="label">الملف — PDF أو صورة، لحد 20 ميجا</span>' +
        '<input id="up-file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" style="' + INPUT + '"></div>' +
      '<div class="field"><span class="label">أو لينك يوتيوب</span>' +
        '<input id="up-link" value="' + esc(u.link || '') + '" placeholder="https://www.youtube.com/watch?v=…" style="' + INPUT + '"></div>' +
      '<div class="actions"><button class="btn primary" id="up-go"' + (u.busy ? ' disabled' : '') + '>' + (u.busy ? 'برفع…' : 'ارفع للمراجعة') + '</button>' +
        '<span class="hint">الملف مش بيظهر في المكتبة غير لما يتوافق عليه.</span></div>' +
      (u.err ? '<p class="err" style="margin-top:.7rem">' + esc(u.err) + '</p>' : '') +
      (u.msg ? '<p class="hint" style="margin-top:.7rem;color:var(--acc)">' + esc(u.msg) + '</p>' : '') +
      '</section>';
  }

  async function uploadGo() {
    var u = S.up; u.err = ''; u.msg = '';
    var kindEl = document.getElementById('up-kind'), subEl = document.getElementById('up-sub'),
        noEl = document.getElementById('up-no'), titleEl = document.getElementById('up-title'), fileEl = document.getElementById('up-file');
    if (kindEl) u.kind = kindEl.value;
    if (subEl) u.subject = subEl.value;
    if (noEl) u.no = noEl.value;
    if (titleEl) u.title = titleEl.value;
    if (linkEl) u.link = linkEl.value;
    var file = fileEl && fileEl.files && fileEl.files[0];
    var linkEl = document.getElementById('up-link');
    var link = String((linkEl && linkEl.value) || u.link || '').trim();
    u.link = link;
    if (!u.subject) { u.err = 'اختار المادة الأول.'; render(); return; }
    /* a YouTube link goes down the same path the admin publish panel uses:
       stored as external:<embed url>, no upload, same pending review */
    if (!file && link) {
      var vid = ytId(link);
      if (!isYouTube(link) || !vid) { u.err = 'اللينك لازم يكون لينك يوتيوب صحيح.'; render(); return; }
      var ytitle = String(u.title || '').trim() || ('فيديو ' + (String(u.no || '').trim() || 'من يوتيوب'));
      u.busy = true; render();
      var yrow = { title: ytitle, subject: u.subject, category: 'video', academic_year: 1,
        owner_id: S.session.user.id, storage_path: 'external:' + ytEmbed(vid), size_bytes: 0, status: 'pending' };
      var yins = await sb.from('files').insert(yrow).select('id').single();
      if (yins.error && /23514|category_check/.test(String(yins.error.message || '') + String(yins.error.code || ''))) {
        yrow.category = 'lecture';
        yins = await sb.from('files').insert(yrow).select('id').single();
      }
      u.busy = false;
      if (yins.error) { u.err = yins.error.message || 'مش قادر أسجل الفيديو.'; render(); return; }
      u.msg = 'اتسجل، ومستني مراجعة.'; u.title = ''; u.no = ''; u.link = '';
      await loadAll(); render(); return;
    }
    if (!file) { u.err = 'اختار ملف أو لينك يوتيوب.'; render(); return; }
    var ext = UP_TYPES[file.type];
    if (!ext) { u.err = 'الملف لازم يكون PDF أو صورة (JPG أو PNG).'; render(); return; }
    if (file.size > UP_MAX) { u.err = 'الملف أكبر من 20 ميجا.'; render(); return; }
    var title = String(u.title || '').trim() || file.name.replace(/\.[^.]+$/, '');
    var no = String(u.no || '').trim();
    if (no && !/\d/.test(title)) title = title + ' ' + no;
    var uid = S.session.user.id;
    var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    /* the daily cap is for students; an admin is never blocked by it */
    if (!isAdmin()) {
      var q = await sb.from('files').select('id', { count: 'exact', head: true }).eq('owner_id', uid).gte('created_at', dayStart.toISOString());
      if (((q && q.count) || 0) >= UP_PER_DAY) { u.err = 'وصلت لحد ' + UP_PER_DAY + ' ملفات في اليوم. جرّب بكرة.'; render(); return; }
    }
    u.busy = true; render();
    var path = uid + '/pending/' + crypto.randomUUID() + '.' + ext;
    var up = await sb.storage.from('library').upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) { u.busy = false; u.err = up.error.message || 'مش قادر أرفع الملف.'; render(); return; }
    var ins = await sb.from('files').insert({
      title: title, subject: u.subject, category: CAT_OF_KIND[u.kind] || 'lecture',
      academic_year: 1, owner_id: uid, storage_path: path, size_bytes: file.size, status: 'pending'
    }).select('id').single();
    if (ins.error) {
      await sb.storage.from('library').remove([path]);
      u.busy = false; u.err = ins.error.message || 'مش قادر أسجل الملف.'; render(); return;
    }
    u.busy = false; u.msg = 'اترفع، ومستني مراجعة.'; u.title = ''; u.no = '';
    await loadAll(); render();
  }

  function normT(s) {
    return String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[^0-9a-z\u0621-\u064A ]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function toks(s) { return normT(s).split(' ').filter(function (w) { return w.length > 2; }); }
  function dupesFor(f) {
    var a = toks(f.title), out = [];
    if (!a.length) return out;
    (S.files || []).forEach(function (x) {
      if (x.id === f.id || isPending(x)) return;
      if (x.subject !== f.subject || kindOf(x) !== kindOf(f)) return;
      var b = toks(x.title), hit = 0;
      a.forEach(function (w) { if (b.indexOf(w) >= 0) hit++; });
      var score = hit / a.length;
      var sameSize = !!(f.size_bytes && x.size_bytes && f.size_bytes === x.size_bytes);
      if (score >= 0.6 || sameSize) out.push({ f: x, why: sameSize ? 'نفس حجم الملف بالظبط' : 'عنوان قريب (' + Math.round(score * 100) + '%)' });
    });
    return out.slice(0, 3);
  }

  async function approveFile(id) {
    var f = lectureById(id);
    if (!f) return;
    S.adm.err = ''; S.adm.msg = '';
    var from = f.storage_path, to = from.replace(/\/pending\//, '/');
    var mv = await sb.storage.from('library').move(from, to);
    if (mv.error) { S.adm.err = mv.error.message || 'مش قادر أنقل الملف.'; render(); return; }
    var r = await sb.from('files').update({ storage_path: to, status: 'approved' }).eq('id', id);
    if (r.error) {
      await sb.storage.from('library').move(to, from);
      S.adm.err = r.error.message || 'مش قادر أنشر الملف.'; render(); return;
    }
    S.adm.msg = 'اتنشر: ' + f.title;
    await loadAll(); render();
  }

  async function rejectFile(id, why) {
    var f = lectureById(id);
    if (!f) return;
    S.rejectFor = ''; S.rejectWhy = '';
    S.adm.err = ''; S.adm.msg = '';
    if (f.storage_path) {
      var rm = await sb.storage.from('library').remove([f.storage_path]);
      if (rm.error) { S.adm.err = rm.error.message || 'مش قادر أمسح الملف من المخزن.'; render(); return; }
    }
    var r = await sb.from('files').update({ status: 'rejected', reject_reason: String(why || '').trim() || 'مرفوض' }).eq('id', id);
    if (r.error) { S.adm.err = r.error.message || 'مش قادر أسجل الرفض.'; render(); return; }
    S.adm.msg = 'اترفض: ' + f.title;
    await loadAll(); render();
  }

  async function openPending(id) {
    var f = lectureById(id);
    if (!f) return;
    try {
      var u = await signed(f.storage_path);
      window.open(u, '_blank', 'noopener');
    } catch (e) { S.adm.err = 'مش قادر أفتح الملف.'; render(); }
  }

  async function loadUsage() {
    S.usageBusy = true; render();
    try {
      var r = await sb.rpc('ai_usage_today');
      if (r.error) {
        var code = String(r.error.code || '');
        var msg = String(r.error.message || '');
        // not an admin: say nothing, the tab is not shown to them anyway
        S.usage = (code === '42501' || /permission|denied/i.test(msg)) ? { rows: [] } : { err: msg || 'مش قادر أقرا الأرقام.' };
      } else {
        S.usage = { rows: r.data || [] };
      }
    } catch (e) {
      S.usage = { err: 'مش قادر أقرا الأرقام دلوقتي.' };
    }
    S.usageBusy = false; render();
  }

  /* ---------- views ---------- */
  function header() {
    var initials = (S.profile && S.profile.display_name ? S.profile.display_name : '؟').slice(0, 2);
    return '<header class="top"><div class="wrap top-in">' +
      '<div class="brand-wrap">' +
        '<a class="brand" href="?"><img src="assets/mark-light.svg" alt="" width="30" height="30"><span>يلا <b>نذاكر</b></span></a>' +
        '<span class="credit-top">Developer: Mohamed Saym · <a href="mailto:mohamedsaym10@gmail.com">mohamedsaym10@gmail.com</a></span>' +
      '</div>' +
      '<label class="searchbox">' + icon('search') +
        '<input id="q" type="search" aria-label="ابحث في المكتبة" placeholder="دوّر على محاضرة، سكشن، امتحان…" value="' + esc(S.q) + '" autocomplete="off">' +
        '<kbd aria-hidden="true">/</kbd></label>' +
      '<span class="pill">' + icon('cap') + 'سنة ' + esc(myYear()) + '</span>' +
      (isAdmin() ? '<button class="btn ghost" id="admin-open" style="padding:.35rem .7rem;font-size:.8rem">إدارة</button>' : '') +
      '<div class="acct">' +
        '<button class="avatar" id="who" aria-haspopup="menu" aria-expanded="' + (S.acctOpen ? 'true' : 'false') + '">' + esc(initials) + '</button>' +
        (S.acctOpen ? '<div class="acct-menu" role="menu">' +
          '<p class="acct-name">' + esc((S.profile && S.profile.display_name) || 'حسابك') +
            '<small>' + esc((S.session && S.session.user && S.session.user.email) || '') + '</small></p>' +
          '<button class="btn ghost" id="signout" role="menuitem">تسجيل الخروج</button>' +
        '</div>' : '') +
      '</div>' +
      '</div></header>';
  }

  function recoveryHTML() {
    return '<div class="gate"><div class="card">' +
      '<p class="eyebrow">يلا نذاكر</p>' +
      '<h1>اختار باسورد جديد</h1>' +
      '<p class="hint" style="margin:0 0 .6rem">اكتب باسورد جديد لحسابك، وبعدها تدخل بيه عادي.</p>' +
      '<label>الباسورد الجديد</label><input id="r-pass" type="password" autocomplete="new-password">' +
      '<label>تاني مرة</label><input id="r-pass2" type="password" autocomplete="new-password">' +
      (S.recErr ? '<p class="err">' + esc(S.recErr) + '</p>' : '') +
      '<div class="actions"><button class="btn primary" id="r-go"' + (S.recBusy ? ' disabled' : '') + '>' + (S.recBusy ? 'لحظة…' : 'احفظ الباسورد') + '</button>' +
      '<button class="btn ghost" id="r-back">رجوع</button></div>' +
      '</div></div>';
  }

  function wireRecovery() {
    var go = document.getElementById('r-go');
    if (!go) return;
    go.onclick = async function () {
      var a = (document.getElementById('r-pass') || {}).value || '';
      var b = (document.getElementById('r-pass2') || {}).value || '';
      if (a.length < 6) { S.recErr = 'الباسورد لازم ٦ حروف على الأقل.'; render(); return; }
      if (a !== b) { S.recErr = 'الباسوردين مش زي بعض.'; render(); return; }
      S.recBusy = true; S.recErr = ''; render();
      var r = await sb.auth.updateUser({ password: a });
      S.recBusy = false;
      if (r.error) { S.recErr = r.error.message; render(); return; }
      S.recovery = false;
      history.replaceState(null, '', location.pathname);
      var g = await sb.auth.getSession();
      S.session = g.data.session || null;
      if (S.session) await loadAll();
      render();
    };
    var rb = document.getElementById('r-back');
    if (rb) rb.onclick = function () { S.recovery = false; S.recErr = ''; try { history.replaceState({}, '', location.pathname); } catch (e) {} render(); };
  }

  /* A student typing his own address makes two mistakes the shape check cannot see: a
     provider name misspelled, or a domain with no dot at all. Both bounce forever, and a
     bounced signup is an account nobody can ever get into. School domains are left alone:
     fayoum.edu.eg and the like have their dots and are not on the typo list. */
  /* Supabase answers in English. A student must never see that: every auth failure the
     forms can produce is turned into one short Arabic sentence that says what to do next. */
  function authErrArabic(m) {
    var s = String(m || '');
    if (/fetch|network|Failed to fetch|NetworkError|Load failed/i.test(s)) {
      return 'مش قادر أوصل للسيرفر دلوقتي. جرّب تاني بعد لحظة.';
    }
    if (/already registered|already been registered|already exists|User already/i.test(s)) {
      return 'الإيميل ده معمول بيه حساب قبل كده — اضغط «عندي حساب» وادخل بيه.';
    }
    if (/invalid login credentials|invalid credentials|Invalid login/i.test(s)) {
      return 'الإيميل أو الباسورد مش مظبوطين. شوفهم تاني وجرّب.';
    }
    if (/email not confirmed|not confirmed/i.test(s)) {
      return 'الحساب ده لسه محتاج تأكيد. كلّم مستر محمد على mohamedsaym10@gmail.com وهو يظبطه.';
    }
    if (/invalid email|email address.*invalid|is invalid|invalid format/i.test(s)) {
      return 'الإيميل ده شكله مش صح — شوفه تاني.';
    }
    if (/rate limit|too many requests|over_email_send_rate_limit|over_request_rate_limit|Too many/i.test(s)) {
      return 'حاولت كتير في وقت قصير. استنى دقيقة وجرّب تاني.';
    }
    if (/password should be|Password is too short|weak password|password.*at least/i.test(s)) {
      return 'الباسورد ضعيف — خليه ٦ حروف على الأقل.';
    }
    if (/Anonymous sign-ins|anonymous/i.test(s)) {
      return 'اكتب الإيميل والباسورد الأول.';
    }
    if (/signups not allowed|Signups not allowed|signup is disabled|disabled/i.test(s)) {
      return 'التسجيل مقفول دلوقتي. كلّم مستر محمد على mohamedsaym10@gmail.com.';
    }
    return 'حصلت مشكلة ومقدرناش نكمّل. جرّب تاني بعد لحظة، ولو كررت كلّم مستر محمد على mohamedsaym10@gmail.com.';
  }
  var EMAIL_TYPOS = {
    'gmil.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com',
    'gmailcom': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmail.cm': 'gmail.com',
    'hotmal.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.con': 'hotmail.com',
    'yahooo.com': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahoo.con': 'yahoo.com',
    'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'outllok.com': 'outlook.com',
    'icloud.con': 'icloud.com', 'iclod.com': 'icloud.com'
  };
  function emailHint(em) {
    var at = String(em || '').lastIndexOf('@');
    if (at < 1) return '';
    var domain = String(em).slice(at + 1).toLowerCase().replace(/\.$/, '');
    if (domain.indexOf('.') < 0) {
      return 'الإيميل ناقصه الجزء اللي بعد النقطة — اكتب الدومين كامل، زي gmail.com أو fayoum.edu.eg.';
    }
    var fix = EMAIL_TYPOS[domain];
    if (fix) return 'إيميلك شكله فيه غلطة: ' + domain + ' — قصدك ' + fix + '؟';
    return '';
  }
  function gateHTML() {
    var g = S.signin;
    return '<div class="gate"><div class="card">' +
      '<p class="eyebrow">يلا نذاكر</p>' +
      '<h1>' + (g.mode === 'in' ? 'ادخل المكتبة' : 'اعمل حساب جديد') + '</h1>' +
      '<label>الإيميل</label><input id="g-email" class="' + (g.bad === 'email' ? 'bad' : '') + '" type="email" value="' + esc(g.email) + '" autocomplete="username"' + (g.bad === 'email' ? ' aria-invalid="true"' : '') + '>' +
      '<label>الباسورد</label><input id="g-pass" class="' + (g.bad === 'pass' ? 'bad' : '') + '" type="password" value="' + esc(g.password || '') + '" autocomplete="' + (g.mode === 'in' ? 'current-password' : 'new-password') + '"' + (g.bad === 'pass' ? ' aria-invalid="true"' : '') + '>' +
      (g.mode === 'up' ? '<p class="hint" id="g-passhint" style="margin:-.4rem 0 .6rem">٦ حروف على الأقل.</p>' : '') +
      (g.mode === 'up' ? '<label>الباسورد تاني</label><input id="g-pass2" class="' + (g.bad === 'pass2' ? 'bad' : '') + '" type="password" value="' + esc(g.password2 || '') + '" autocomplete="new-password"' + (g.bad === 'pass2' ? ' aria-invalid="true"' : '') + '>' : '') +
      (g.mode === 'up' ? '<label>إنت في سنة كام؟</label><div class="chips year-chips">' +
        [['1', 'السنة الأولى'], ['2', 'السنة التانية'], ['3', 'السنة التالتة'], ['4', 'السنة الرابعة']].map(function (y) {
          return '<button class="chip year-chip" data-year="' + y[0] + '" aria-pressed="' + (g.year === y[0]) + '">' + y[1] + '</button>';
        }).join('') + '</div>' : '') +
      (g.err ? '<p class="err">' + esc(g.err) + '</p>' : '') +
      '<div class="actions"><button class="btn primary" id="g-go"' + (g.busy ? ' disabled' : '') + '>' + (g.busy ? 'لحظة…' : (g.mode === 'in' ? 'دخول' : 'تسجيل')) + '</button>' +
      '<button class="btn ghost" id="g-toggle">' + (g.mode === 'in' ? 'معنديش حساب' : 'عندي حساب') + '</button>' +
      '</div>' +
      (g.info ? '<p class="hint" style="margin-top:.6rem">' + esc(g.info) + '</p>' : '') +
      (g.mode === 'in' ? '<p class="hint" style="margin-top:.7rem">نسيت الباسورد؟ ابعت لمستر محمد على ' +
        '<a href="mailto:mohamedsaym10@gmail.com">mohamedsaym10@gmail.com</a> وهو يرجّعلك حسابك.</p>' : '') +
      '</div></div>';
  }

  function comboHTML() {
    var files = S.combo.map(function (id) { return lectureById(id); }).filter(Boolean);
    var subj = files.length ? subjLabel(files[0].subject) : '';
    var body = '';
    if (S.comboBusy) body = '<div class="combo-live">' +
      '<p class="hint">' + esc(S.comboStep) + (S.comboTotal ? ' · خلص ' + S.comboDone + ' من ' + S.comboTotal : '') + '</p>' +
      (S.comboLive || []).map(function (x, i) {
        return '<div class="combo-item"><b>' + esc(x.label) + '</b>' + mdToHtml(x.text || '') + '</div>';
      }).join('') + '</div>';
    else if (!S.comboLessons.length) body = '<div class="empty">' + (S.comboErr ? esc(S.comboErr) : 'مفيش حاجة لسه.') + '</div>';
    else body = S.comboLessons.map(function (x) {
      var label = (x.files && x.files.length > 1)
        ? 'مراجعة مجمّعة — ' + x.files.map(function (f) { return num(f) < 9999 ? 'محاضرة ' + num(f) : f.title; }).join(' + ')
        : (num(x.f) < 9999 ? 'محاضرة ' + lecLabel(x.f) : esc(x.f.title));
      var head = '<h3 class="combo-head">' + esc(label) + '</h3>';
      if (x.err) return '<section class="combo-sec">' + head + '<p class="hint">' + esc(x.err) + '</p></section>';
      var secs = (x.lesson && x.lesson.sections) || [];
      return '<section class="combo-sec">' + head +
        secs.map(function (sc, i) { return '<div class="combo-item"><b>' + (i + 1) + '. ' + esc(sc.heading || '') + '</b>' + mdToHtml(sc.body || '') + '</div>'; }).join('') +
        '</section>';
    }).join('');
    var plan = '<section class="combo-plan"><h3>خطة للمتحان</h3>' +
      (S.comboPlan ? mdToHtml(S.comboPlan) : (S.comboPlanErr ? '<p class="hint">' + esc(S.comboPlanErr) + '</p>' : '')) +
      '<div class="actions"><button class="btn primary sm" id="combo-plan"' + (S.comboPlanBusy || S.comboBusy ? ' disabled' : '') + '>' +
      (S.comboPlanBusy ? 'بجهزها…' : (S.comboPlan ? 'اعملها تاني' : 'اعملي خطة للمتحان')) + '</button></div></section>';
    var langBtn = (S.comboLessons.length && !S.comboBusy)
      ? '<button class="btn ghost sm" id="combo-lang"' + (S.comboEnBusy ? ' disabled' : '') + '>' +
        (S.comboEnBusy ? 'بجهز النسخة الإنجليزية…' : (S.comboLang === 'en' ? 'العربية' : 'English')) + '</button>'
      : '';
    return '<main class="wrap">' +
      '<div class="lib-head"><button class="btn ghost back-btn" id="combo-back">→ رجوع</button><h1>' + files.length + ' محاضرات مع بعض</h1>' + langBtn + '<span class="hint">' + esc(subj) + ' · ' + termName(S.term) + '</span></div>' +
      '<div class="chips" style="margin-bottom:.9rem">' + files.map(function (f) {
        return '<span class="chip sm">' + esc(num(f) < 9999 ? 'Lecture ' + num(f) : f.title) + (partOf(f) ? ' · ' + partOf(f) : '') + '</span>';
      }).join('') + '</div>' +
      plan + body + '</main>';
  }

  /* what has already been written for this selection, so a reload or a closed tab
     resumes from the last finished lecture instead of paying for it again */
  function comboCacheKey(ids) { return 'yn_combo_v1_' + ids.slice().sort().join(',') + '_ar'; }
  function comboCacheGet(ids) {
    try {
      var raw = localStorage.getItem(comboCacheKey(ids));
      if (!raw) return {};
      var o = JSON.parse(raw);
      return (o && o.parts) || {};
    } catch (e) { return {}; }
  }
  function comboCachePut(ids, parts) {
    try { localStorage.setItem(comboCacheKey(ids), JSON.stringify({ t: Date.now(), parts: parts })); } catch (e) {}
  }

  async function comboRun() {
    if (S.comboBusy || !S.combo.length) return;
    S.comboBusy = true; S.comboLessons = []; S.comboPlan = ''; S.comboPlanErr = ''; S.comboErr = '';
    S.comboLive = []; S.comboDone = 0; S.comboTotal = 0;
    render();
    var files = S.combo.map(function (id) { return lectureById(id); }).filter(Boolean);
    var docs = files.filter(function (f) { return !externalUrl(f.storage_path); });
    if (!docs.length) { S.comboBusy = false; S.comboErr = NO_DOC; render(); return; }
    var usable = docs.filter(function (f) { return !(f.size_bytes && f.size_bytes > AI_MAX_BYTES); }).slice(0, 12);
    var skipped = files.length - usable.length;
    if (!usable.length) { S.comboBusy = false; S.comboErr = 'الملفات دي أكبر من 15 ميجا، فالمساعد مش هيقدر يقراها. افتحها من تاب الملف.'; render(); return; }
    var nums = usable.map(function (f) { return num(f) < 9999 ? String(num(f)) : f.title; });
    var subj = subjLabel(usable[0].subject);
    var ids = usable.map(function (f) { return f.id; });
    var REVIEW_Q = TEACH_CONTRACT +
      'الشغل هنا مراجعة للمحاضرات كلها مع بعض، بس بنفس الشرح: كل نقطة مشروحة بجمل كاملة ومثال، مش عنوان. ' +
      'حط رقم المحاضرة جنب كل نقطة، ولو حاجة اتكررت في أكتر من محاضرة اذكرها مرة واحدة وحدد إنها متكررة. ' +
      'وفي الآخر خلاصة قصيرة و5 أسئلة متوقعة في الامتحان بإجاباتها المختصرة.';
    var cached = comboCacheGet(ids);
    try {
      /* One lecture per AI call, four at a time, and each one is drawn the moment it
         lands: the reader watches the review build instead of watching a counter.
         The prompt and the model per lecture are unchanged. */
      var parts = new Array(usable.length);
      var labels = usable.map(function (f) { return num(f) < 9999 ? String(num(f)) : String(f.title || ''); });
      var todo = [];
      usable.forEach(function (f, idx) {
        var lab = labels[idx];
        if (cached[lab]) { parts[idx] = '## محاضرة ' + lab + '\n' + cached[lab]; S.comboLive.push({ label: 'محاضرة ' + lab, text: cached[lab] }); S.comboDone++; }
        else todo.push(idx);
      });
      S.comboTotal = usable.length;
      render();
      var POOL = 4;
      var next = 0;
      async function worker() {
        while (next < todo.length) {
          var idx = todo[next++];
          var one = usable[idx];
          var cn = labels[idx];
          try {
            var u = await signed(one.storage_path);
            var d = await ai({
              mode: 'chat',
              title: 'مراجعة محاضرة ' + cn,
              subject: usable[0].subject,
              urls: [u],
              question: 'المحاضرة المرفقة هي محاضرة ' + cn + ' في مادة ' + subj + '.\n' + REVIEW_Q
            });
            var txt = String((d && d.text) || '');
            parts[idx] = '## محاضرة ' + cn + '\n' + txt;
            S.comboLive.push({ label: 'محاضرة ' + cn, text: txt });
            cached[cn] = txt;
            comboCachePut(ids, cached);
          } catch (eOne) {
            parts[idx] = '';
          }
          S.comboDone++;
          S.comboStep = 'بكتب المراجعة…';
          render();
        }
      }
      var workers = [];
      for (var w = 0; w < Math.min(POOL, todo.length); w++) workers.push(worker());
      await Promise.all(workers);
      parts = parts.map(function (x, i) { return x || ('## محاضرة ' + labels[i] + '\n'); });
      var text = parts.join('\n\n');
      if (usable.length > 1) {
        var CHUNK = 16000;
        var marked = parts.map(function (pp, pi) {
          var lab = num(usable[pi]) < 9999 ? String(num(usable[pi])) : String(usable[pi].title || '');
          return { label: lab, mark: '[[LEC:' + lab + ']]', text: '[[LEC:' + lab + ']]\n' + pp };
        });
        var chunks = [], cur = [], curLen = 0;
        marked.forEach(function (m) {
          if (curLen && curLen + m.text.length > CHUNK) { chunks.push(cur); cur = []; curLen = 0; }
          cur.push(m); curLen += m.text.length;
        });
        if (cur.length) chunks.push(cur);
        var first = await signed(usable[0].storage_path);
        var outText = [];
        S.comboStep = chunks.length > 1
          ? ('بلم المراجعة — ' + chunks.length + ' أجزاء مع بعض…')
          : 'بلم المراجعة في حاجة واحدة…';
        render();
        var pieces = await Promise.all(chunks.map(async function (g) {
          var gLabels = g.map(function (m) { return m.label; });
          var gText = g.map(function (m) { return m.text; }).join('\n\n');
          var piece = '';
          try {
            var merged = await ai({
              mode: 'chat',
              title: 'مراجعة نهائية',
              subject: usable[0].subject,
              urls: [first],
              question: 'تحت مراجعات مجزأة لمحاضرات ' + gLabels.join(' و') + ' في مادة ' + subj + ':\n\n' + gText +
                '\n\nادمجهم في مراجعة واحدة مترابطة من غير تكرار، بنفس الترتيب: النقاط الأساسية، التعريفات، المقارنات، الأخطاء الشائعة، وأسئلة متوقعة. ' +
                'حط رقم المحاضرة جنب كل نقطة، ومتشرحش من جديد، ده مراجعة. سيب علامات [[LEC:n]] اللي في أول كل جزء زي ما هي.'
            });
            piece = String((merged && merged.text) || '');
          } catch (eMerge) { piece = ''; }
          var lost = g.filter(function (m) { return piece.indexOf(m.mark) < 0; });
          if (lost.length) {
            piece = (piece ? piece + '\n\n' : '') + lost.map(function (m) { return m.text; }).join('\n\n');
          }
          return piece;
        }));
        var outText = pieces.filter(function (x) { return x && x.trim(); });
        var mergedAll = outText.join('\n\n').replace(/\[\[LEC:[^\]]*\]\]\s*/g, '');
        if (mergedAll.trim()) text = mergedAll;
      }
      var lesson = { sections: mdSections(text) };
      S.comboAr = text; S.comboEn = ''; S.comboLang = 'ar'; S.comboFiles = usable;
      if (!text || !lesson.sections.length) {
        S.comboLessons = [{ f: usable[0], files: usable, err: 'المساعد مرجّعش مراجعة للمحاضرات دي.' }];
      } else {
        S.comboLessons = [{ f: usable[0], files: usable, lesson: lesson, err: '' }];
      }
      if (skipped) S.comboErr = 'اتخطينا ' + skipped + ' ملف (فيديو أو أكبر من 15 ميجا).';
    } catch (e) {
      S.comboLessons = [{ f: usable[0], files: usable, err: e.message || 'مشكلة في المراجعة.' }];
    }
    S.comboBusy = false; S.comboStep = ''; render();
  }

  /* the whole review in English: the same per-lecture pass with an English prompt,
     cached so switching back and forth costs nothing */
  async function comboEnglish() {
    var files = S.comboFiles && S.comboFiles.length ? S.comboFiles : S.combo.map(function (id) { return lectureById(id); }).filter(Boolean);
    if (!files.length) return;
    if (S.comboEn) { S.comboLang = 'en'; S.comboLessons = [{ f: files[0], files: files, lesson: { sections: mdSections(S.comboEn) }, err: '' }]; render(); return; }
    S.comboEnBusy = true; render();
    var subjEn = subjLabel(files[0].subject);
    var Q = 'Write this as a study review, not a lesson. Cover every important point of the attached lecture: key points in order, ' +
      'definitions, formulas, comparisons, common mistakes, and end with 5 expected exam questions with short answers. ' +
      'Keep technical terms in English. Do not drop anything important and do not give a shallow overview. Answer in English only.';
    try {
      var parts = [];
      for (var k = 0; k < files.length; k++) {
        S.comboStep = 'English ' + (k + 1) + ' of ' + files.length + '…'; render();
        var u = await signed(files[k].storage_path);
        var n = num(files[k]) < 9999 ? String(num(files[k])) : files[k].title;
        var d = await ai({ mode: 'chat', title: 'Review of lecture ' + n, subject: files[k].subject, urls: [u], question: 'The attached file is lecture ' + n + ' of ' + subjEn + '.\n' + Q });
        parts.push('## Lecture ' + n + '\n' + String(d.text || ''));
      }
      var text = parts.join('\n\n');
      S.comboEn = text;
      S.comboLang = 'en';
      S.comboLessons = [{ f: files[0], files: files, lesson: { sections: mdSections(text) }, err: '' }];
    } catch (e) {
      S.comboErr = e.message || 'مش قادر أجيب النسخة الإنجليزية دلوقتي.';
    }
    S.comboEnBusy = false; S.comboStep = ''; render();
  }
  function comboArabic() {
    S.comboLang = 'ar';
    if (S.comboAr) S.comboLessons = [{ f: S.comboFiles[0], files: S.comboFiles, lesson: { sections: mdSections(S.comboAr) }, err: '' }];
    render();
  }

  async function comboPlan() {
    if (S.comboPlanBusy) return;
    var heads = [];
    S.comboLessons.forEach(function (x) {
      if (x.lesson && x.lesson.sections) x.lesson.sections.forEach(function (sc) { heads.push(sc.heading || ''); });
    });
    if (!heads.length) { S.comboPlanErr = 'محتاج الشرح الأول عشان أقدر أعملك خطة.'; render(); return; }
    S.comboPlanBusy = true; S.comboPlanErr = ''; render();
    try {
      var f0 = S.comboLessons[0].f;
      var q = 'دي عناوين شرح ' + S.comboLessons.length + ' محاضرات في مادة ' + subjLabel(f0.subject) + ':\n' + heads.join('\n') +
        '\n\nاعمل لي خطة للمتحان بالعربي المصري: أذاكر إيه الأول، إيه اللي ممكن يتخطى، والترتيب، واذكر رقم المحاضرة مع كل خطوة. خليها قصيرة وعملية.';
      var d = await ai({ mode: 'chat', title: 'خطة للمتحان', subject: f0.subject, url: await signed(f0.storage_path), question: q });
      S.comboPlan = d.text || '';
      if (!S.comboPlan) S.comboPlanErr = 'المساعد مرجّعش خطة. جرّب تاني.';
    } catch (e) { S.comboPlanErr = e.message || 'مش قادر أعمل الخطة دلوقتي.'; }
    S.comboPlanBusy = false; render();
  }

  /* ---------- search that understands what he means ---------- */
  function normAr(v) {
    return String(v == null ? '' : v).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^0-9a-z\u0600-\u06FF]+/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  // rough words people type mapped to the words the library actually uses
  var SYN = {
    'فيزيا': 'physics فيزياء', 'فيزياء': 'physics', 'فيزيكس': 'physics',
    'رياضه': 'mathematics math رياضيات', 'رياضيات': 'mathematics math', 'ماث': 'math mathematics',
    'برمجه': 'programming برمجة', 'بروجرامينج': 'programming', 'كود': 'programming code',
    'الكترونيات': 'electronics الكترونيات', 'الكترونيك': 'electronics', 'الكتروني': 'electronics',
    'انجليزي': 'english انجليزي', 'انجلش': 'english', 'انجليزيه': 'english',
    'حاسب': 'computer حاسب', 'كمبيوتر': 'computer', 'كمبيوترات': 'computer',
    'ذكاء': 'ai intelligence ذكاء', 'اصطناعي': 'artificial ai',
    'محاضره': 'lecture محاضره', 'محاضرات': 'lecture lectures محاضرات', 'لكتشر': 'lecture', 'لكشر': 'lecture',
    'سكشن': 'section سكشن', 'سكاشن': 'section sections', 'شيت': 'section sheet', 'شيتات': 'section sheets',
    'امتحان': 'exam امتحان', 'امتحانات': 'exam exams', 'فاينل': 'final exam', 'ميدتيرم': 'midterm exam',
    'ملخص': 'summary ملخص', 'ملخصات': 'summary summaries', 'سمرى': 'summary', 'مراجعه': 'revision summary',
    'كتاب': 'book', 'كتب': 'book', 'مسائل': 'problems', 'مسال': 'problems',
    'كهربا': 'electric electricity', 'مجال': 'field', 'طاقه': 'energy', 'حركه': 'motion',
    'تفاضل': 'calculus', 'تكامل': 'integration', 'مصفوفات': 'matrices', 'دوال': 'functions',
    'لوجيك': 'logic', 'منطق': 'logic', 'دوائر': 'circuits', 'دائره': 'circuit'
  };
  function edit1(a, b) {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, diff = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++diff > 1) return false;
      if (a.length > b.length) i++;
      else if (a.length < b.length) j++;
      else { i++; j++; }
    }
    return true;
  }
  function fileTokens(f) {
    if (f.__toks) return f.__toks;
    var bits = [f.title, f.subject, subjLabel(f.subject), CAT[f.category] || '', termName(termOf(f.subject))];
    var p = String(f.storage_path || '');
    if (p.indexOf('external:') !== 0) bits.push(p.split('/').pop().replace(/\.pdf$/i, ''));
    var toks = {};
    normAr(bits.join(' ')).split(' ').forEach(function (t) {
      if (!t) return;
      toks[t] = 1;
      // «المصفوفات» must be found by «مصفوفات»: index the word without its article too,
      // and index what that bare form means as well, so the synonym map still applies
      if (t.indexOf('ال') === 0 && t.length > 4) {
        var bare = t.slice(2);
        toks[bare] = 1;
        (SYN[bare] || '').split(' ').forEach(function (x) { if (x) toks[x] = 1; });
      }
      (SYN[t] || '').split(' ').forEach(function (x) { if (x) toks[x] = 1; });
    });
    f.__toks = toks;
    return toks;
  }
  function queryVariants(t) {
    var out = [t];
    function add(x) { if (x && out.indexOf(x) === -1) out.push(x); }
    (SYN[t] || '').split(' ').forEach(add);
    if (t.indexOf('ال') === 0 && t.length > 4) {
      var bare = t.slice(2);
      add(bare);
      (SYN[bare] || '').split(' ').forEach(add);
    }
    return out;
  }
  function matchFiles(list, query) {
    var q = normAr(query);
    if (!q) return list;
    var qt = q.split(' ').filter(Boolean);
    var scored = [];
    list.forEach(function (f) {
      var toks = fileTokens(f), keys = Object.keys(toks), score = 0, all = true;
      for (var i = 0; i < qt.length; i++) {
        var t = qt[i], hit = 0;
        // the word he typed, what it usually means, and the same two things with
        // the article dropped: «المصفوفات» has to reach the synonym of «مصفوفات»
        var variants = queryVariants(t);
        for (var v = 0; v < variants.length && !hit; v++) {
          var tv = variants[v];
          if (toks[tv]) { hit = 3; break; }
          if (tv.length >= 3) {
            for (var k = 0; k < keys.length; k++) {
              var kk = keys[k];
              if (kk.indexOf('ال') === 0 && kk.length > 4) kk = kk.slice(2);
              if (kk === tv) { hit = 3; break; }
              if (kk.indexOf(tv) === 0) { hit = 2; break; }
              if (tv.length >= 4 && kk.indexOf(tv) >= 0) { hit = 2; break; }
              if (tv.length >= 5 && edit1(tv, kk)) { hit = 1; break; }
            }
          }
        }
        if (!hit) { all = false; break; }
        score += hit;
      }
      if (all) scored.push({ f: f, s: score });
    });
    scored.sort(function (a, b) { return b.s - a.s; });
    return scored.map(function (x) { return x.f; });
  }

  function termBar() {
    return '<div class="chips term-bar">' + TERM_LIST.map(function (t) {
      return '<button class="chip term-chip" data-term="' + t[0] + '" aria-pressed="' + (S.term === t[0]) + '">' + t[1] + '</button>';
    }).join('') + '</div>';
  }

  /* One compact control instead of a wall of chips: it says how many lectures there are
     and which one is chosen, and opens the full list on demand. */
  function lecPickerHTML(groups) {
    var cur = null;
    groups.forEach(function (g) {
      if (g.files.some(function (f) { return f.id === S.lectureId; })) cur = g;
    });
    groups = groups.filter(function (g) { return g.files && g.files.length; });
    var chips = groups.length ? groups.map(function (g) {
      var f = g.files[0];
      var picked = S.sel.indexOf(f.id) >= 0;
      return '<button class="chip lecture-pick' + (picked ? ' picked' : '') + '" data-lec="' + f.id + '" aria-pressed="' + (S.selMode ? picked : S.lectureId === f.id) + '" title="' + esc(g.files.map(function (x) { return x.title; }).join(' · ')) + '">' +
        (typeof g.n === 'number' && g.n < 9999 ? '<span class="num">' + g.n + '</span>' : '') +
        '<span class="lt">' + esc(chipLabel(g)) + (g.files.length > 1 ? ' · ' + g.files.length + ' ملف' : '') + '</span>' +
        (g.secOnly ? '<span class="vbadge sec">سكشن</span>' : '') +
        (groupHasVideo(S.subject, g.n) ? '<span class="vbadge">فيديو</span>' : '') + '</button>';
    }).join('') : '<span class="hint">مفيش محاضرات مرفوعة للمادة دي لسه.</span>';
    return '<div class="lec-list open"><div class="lectures">' + chips + '</div></div>';
  }

  function homeHTML() {
    var subs = subjectList();
    var groups = S.subject ? lectureGroups(S.subject) : [];
    // the choice is made for him: the first real lecture of the subject, and an id
    // that points at nothing is dropped rather than carried into the lesson
    var has = groups.some(function (g) { return g.files.some(function (f) { return f.id === S.lectureId; }); });
    if (!has) S.lectureId = groups.length ? groups[0].files[0].id : '';
    return '<main class="wrap">' +
      '<section class="hero">' +
        '<div class="hero-intro">' +
          '<p class="eyebrow">جلسة مذاكرة · المساعد</p>' +
          '<h1>نذاكر إيه النهاردة؟</h1>' +
          '<p class="lede">اختار المادة والمحاضرة، والمساعد يشرحلك هي بنفسه، وبعدها يفتحلك الملف والفيديو والأسئلة في نفس المكان.</p>' +
        '</div>' +
        '<div class="field f-year"><span class="label">السنة الأولى</span>' + termBar() + '</div>' +
        '<div class="field f-subj"><span class="label">المادة</span><div class="chips subj-grid">' +
          subs.map(function (n) { return '<button class="chip sub-chip" data-sub="' + esc(n) + '" aria-pressed="' + (S.subject === n) + '">' +
            '<img src="' + (SUBJ_IMG[n] || 'assets/mark.svg') + '" alt="" width="34" height="34">' +
            '<span>' + esc(subjLabel(n)) + '</span></button>'; }).join('') +
        '</div></div>' +

        (S.selMode && S.sel.length ? '<div class="selbar">' +
          '<span class="selcount">' + S.sel.length + ' محاضرة مختارة</span>' +
          '<button class="btn ghost sm" id="sel-clear">مسح</button>' +
          '<button class="btn primary sm" id="sel-study">ذاكرهم مع بعض</button>' +
          '<button class="btn sm" id="sel-video">اطلب فيديو</button>' +
          '</div>' : '') +
        (S.selMsg ? '<div class="selmsg"><p>' + esc(S.selMsg) + '</p>' +
          (S.vreq.msg ? '<p class="hint">' + esc(S.vreq.msg) + '</p>' : '') +
          '<div class="actions"><button class="btn primary sm" id="req-send"' + (S.vreqBusy ? ' disabled' : '') + '>' +
          (S.vreqBusy ? 'بيبعت…' : 'ابعت طلب') + '</button></div></div>' : '') +
        (S.selSent ? '<div class="selmsg"><p>طلبك قيد التنفيذ وهتشوفه في المكتبة ← المراجعات</p></div>' : '') +
        '<div class="field f-lec">' +
          (S.subject ? '<div class="selrow">' +
            '<button class="btn ' + (S.selMode ? 'ghost' : 'primary') + ' exam-btn" id="sel-toggle">' + (S.selMode ? 'إلغاء الاختيار' : 'هل عندك امتحان؟') + '</button>' +
            (S.selMode ? '<button class="btn ghost sm" id="sel-all">اختار الكل</button>' : '') +
            '</div>' : '') +
          (S.subject
            ? (groups.length ? lecPickerHTML(groups) : '<p class="empty-line">المادة دي مالهاش محاضرات مرفوعة لسه، فمفيش حاجة أشرحها. الملفات اللي فيها بتظهر في «المكتبة كلها».</p>')
            : '<span class="hint">اختار مادة الأول وتظهر لك كل محاضراتها.</span>') +
        '</div>' +
        '<div class="actions">' +
          '<button class="btn primary" id="start-teach"' + (S.lectureId ? '' : ' disabled') + '>' + icon('spark') + ' اشرحلي المحاضرة</button>' +
          '<button class="btn ghost" id="open-library">المكتبة كلها</button>' +
        '</div>' +
        (S.subject && !groups.length ? '<p class="hint" style="margin-top:.6rem">مفيش محاضرة تتشرح في المادة دي لسه — المحاضرات بس هي اللي بتتشرح، والسكاشن والامتحانات بتنزل في المكتبة.</p>' : '') +
      '</section>' +
      '<section style="margin-top:1.6rem">' +
        '<div class="lib-head"><h1>أحدث الملفات</h1><div class="hint">' + (S.countsReady ? countsLabel() + ' في ' + termName(S.term) : '···') + '</div></div>' +
        rowsHTML(newestFirst(visible().filter(function (f) { return !isVideo(f); })).slice(0, 8)) +
      '</section>' +
      '<footer class="site-foot"><button class="btn ghost sm" id="sugg-open">اقتراحات</button></footer>' +
      '</main>';
  }

  function starHTML(f) {
    return '<button class="star" data-fav="' + f.id + '" aria-pressed="' + (S.favs[f.id] ? 'true' : 'false') +
      '" aria-label="نجمة" title="نجمة">' + (S.favs[f.id] ? '★' : '☆') + '</button>';
  }

  async function toggleFav(id) {
    var on = !!S.favs[id];
    if (on) delete S.favs[id]; else S.favs[id] = 1;
    render();
    try {
      var r = on
        ? await sb.from('favorites').delete().eq('user_id', S.session.user.id).eq('file_id', id)
        : await sb.from('favorites').insert({ user_id: S.session.user.id, file_id: id });
      if (r.error) throw r.error;
    } catch (e) {
      if (on) S.favs[id] = 1; else delete S.favs[id];
      render();
    }
  }

  function recordOpen(id, kind) {
    // the admin opening a file to check it is not a student view
    if (isAdmin()) return;
    try {
      var q = sb.from('file_opens').insert({ user_id: S.session.user.id, file_id: id, kind: kind || 'open' });
      if (q && q.then) q.then(function () {}, function () {});
    } catch (e) {}
  }

  function myStatus(f) {
    if (isPending(f)) return { k: 'pending', t: 'مستني المراجعة', c: '' };
    if (f.status === 'rejected') return { k: 'rejected', t: 'مرفوض', c: f.reject_reason || '' };
    return { k: 'approved', t: 'منشور', c: '' };
  }

  function accountHTML() {
    var opens = (S.myOpens || []).map(function (o) { return { o: o, f: lectureById(o.file_id) }; })
      .filter(function (x) { return !!x.f; }).slice(0, 20);
    var favs = (S.files || []).filter(function (f) { return S.favs[f.id] && !isPending(f); }).slice(0, 40);
    var ups = (S.myUploads || []).slice(0, 40);
    var rowOf = function (f) {
      return '<div class="row" data-lec="' + f.id + '">' +
        '<span class="tag">' + esc(kindTag(f)) + (f.drive ? ' · Drive' : '') + '</span>' +
        '<span class="t"><b>' + esc(f.title) + '</b><small>' + esc(subjLabel(f.subject)) + '</small></span>' +
        starHTML(f) + icon('arrow') + '</div>';
    };
    var p = S.profile || {};
    return '<main class="wrap acct-page">' +
      '<div class="lib-head"><h1>حسابي</h1><button class="btn ghost sm" id="acct-back">→ رجوع</button></div>' +
      '<section class="hero acct-card">' +
        '<p class="acct-name">' + esc(p.display_name || 'حسابك') + '</p>' +
        '<p class="hint">' + esc((S.session && S.session.user && S.session.user.email) || '') + ' · سنة ' + esc(myYear()) + '</p>' +
        '<div class="actions" style="margin-top:.8rem">' +
          '<button class="btn primary sm" id="acct-up">ارفع ملف</button>' +
          (S.outAsk
            ? '<button class="btn primary sm" id="acct-out-yes">متأكد؟ سجّل الخروج</button>' +
              '<button class="btn ghost sm" id="acct-out-no">إلغاء</button>'
            : '<button class="btn ghost sm" id="acct-out">تسجيل الخروج</button>') + '</div>' +
        (S.upOpen ? uploadHTML() : '') +
      '</section>' +
      '<section class="acct-sec"><div class="lib-head"><h1>ملفاتي</h1><span class="hint">آخر ' + opens.length + '</span></div>' +
        (opens.length ? '<div class="rows">' + opens.map(function (x) { return rowOf(x.f); }).join('') + '</div>'
          : '<div class="empty"><p>لسه ما فتحتش ملف. أي ملف تفتحه هيظهر هنا.</p></div>') + '</section>' +
      '<section class="acct-sec"><div class="lib-head"><h1>المفضلة</h1><span class="hint">' + favs.length + '</span></div>' +
        (favs.length ? '<div class="rows">' + favs.map(rowOf).join('') + '</div>'
          : '<div class="empty"><p>مفيش ملفات في المفضلة. دوس النجمة ☆ على أي ملف يتحفظ هنا.</p></div>') + '</section>' +
      '<section class="acct-sec"><div class="lib-head"><h1>طلبات الفيديو</h1><span class="hint">' + (S.vreq.mine || []).length + '</span></div>' +
        ((S.vreq.mine || []).length ? '<div class="rows">' + S.vreq.mine.map(function (r) {
          return '<div class="row" id="vr-' + esc(r.id) + '"><span class="tag st-' + (r.status === 'done' ? 'approved' : r.status === 'working' ? 'pending' : 'rejected') + '">' +
            esc(vreqStatus(r.status)) + '</span><span class="t"><b>' + esc(r.sentence) + '</b>' + vreqBar(r) +
            (vreqParts(r).length
              ? '<div class="night-video" style="margin:.7rem 0">' + seqPlayerHTML(vreqParts(r), 'مراجعة طلبك · محاضرات ' + String(r.lectures || ''), 'vreq' + String(r.id).slice(0, 8)) + '</div>'
              : (String(r.video_url || '').trim()
                 ? '<div class="night-video" style="margin:.7rem 0">' +
                     (/[.]mp4(?:[?#]|$)/i.test(String(r.video_url))
                       ? fileVideo(r.video_url, String(r.video_title || 'فيديو طلبك'))
                       : nightCard('', r.video_url, '', 'شوف الفيديو')) + '</div>'
                 : '')) +
            '<small class="vreq-state">' + esc(vreqSay(r)) + '</small></span></div>';
        }).join('') + '</div>' : '<div class="empty"><p>مفيش طلبات. من «هل عندك امتحان؟» اختار محاضرات ودوس «اطلب فيديو».</p></div>') + '</section>' +
      '<section class="acct-sec"><div class="lib-head"><h1>رفعاتي</h1><span class="hint">' + ups.length + '</span></div>' +
        (ups.length ? '<div class="rows">' + ups.map(function (f) {
          var st = myStatus(f);
          return '<div class="row"><span class="tag st-' + st.k + '">' + esc(st.t) + '</span>' +
            '<span class="t"><b>' + esc(f.title) + '</b><small>' + esc(subjLabel(f.subject)) + ' · ' + fmtDay(f.created_at) +
            (st.c ? ' · ' + esc(st.c) : '') + '</small></span></div>';
        }).join('') + '</div>'
          : '<div class="empty"><p>لسه ما رفعتش حاجة. أول ملف ترفعه هيظهر هنا وحالته معاه.</p></div>') + '</section>' +
      '</main>';
  }

  function viewsLabel(f) {
    var n = S.views && S.views[f.id];
    if (!n) return '';
    return ' · ' + n + (n === 1 ? ' مشاهدة' : ' مشاهدة');
  }
  function rowsHTML(list, emptyText) {
    if (!list.length) return '<div class="empty">' + esc(emptyText || 'لسه مفيش ملفات هنا. أول ما تنشر ملف من «إدارة» هيظهر في المكان ده على طول.') + '</div>';
    return '<div class="rows">' + list.map(function (f) {
      return '<div class="row" data-lec="' + f.id + '">' +
        '<span class="tag">' + esc(kindTag(f)) + '</span>' +
        '<span class="t"><b dir="auto">' + esc(f.title) + '</b><small>' + esc(subjLabel(f.subject)) + viewsLabel(f) + '</small></span>' +
        starHTML(f) + icon('arrow') + '</div>';
    }).join('') + '</div>';
  }

  function fmtDay(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    return d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function usersPaneHTML() {
    var us = S.users || [];
    return '<section class="adm-files">' +
      '<div class="lib-head"><h1>المستخدمين</h1><span class="hint">' + us.length + ' حساب · الأحدث الأول</span></div>' +
      (S.adm.err ? '<p class="err" style="margin-bottom:.8rem">' + esc(S.adm.err) + '</p>' : '') +
      (S.adm.msg ? '<p class="hint" style="margin-bottom:.8rem;color:var(--acc)">' + esc(S.adm.msg) + '</p>' : '') +
      '<div class="rows">' + us.map(function (u) {
        var admin = u.role === 'admin';
        return '<div class="row">' +
          '<span class="tag">' + (admin ? 'أدمن' : 'طالب') + '</span>' +
          '<span class="t"><b>' + esc(u.display_name || u.email || '—') + '</b>' +
            '<small>' + esc(u.email || '') + ' · سنة ' + esc(String(u.enrolment_year || '—')) +
            (u.created_at ? ' · اشترك ' + fmtWhen(u.created_at) + (isToday(u.created_at) ? ' · النهاردة' : '') : '') +
            (u.blocked ? ' · موقوف' : '') + '</small></span>' +
          '<span class="vreq-btns">' +
            (S.blockAsk && S.blockAsk.id === u.id
              ? '<span class="hint">هل أنت متأكد؟ ' + esc(u.email || u.display_name || '') + '</span>' +
                '<button class="btn primary sm" data-block-yes="' + u.id + '">متأكد</button>' +
                '<button class="btn ghost sm" data-block-no="1">إلغاء</button>'
              : '<button class="btn ghost sm" data-act="' + u.id + '">نشاط</button>' +
                (admin ? '' : '<button class="btn ghost sm" data-block="' + u.id + '" data-to="' + (u.blocked ? '0' : '1') + '">' +
                  (u.blocked ? 'فك الإيقاف' : 'اوقف الحساب') + '</button>')) +
          '</span>' +
        '</div>';
      }).join('') + '</div>' +
      '<p class="hint" style="margin-top:.9rem">مفيش عندنا عمود لآخر استخدام في قاعدة البيانات، فمش بيتعرض. لو عايزه، محتاج عمود last_seen يتكتب مع كل فتح للموقع.</p>' +
      '</section>';
  }
  /* is this timestamp today, read in Cairo rather than in the browser's own zone */
  function isToday(iso) {
    if (!iso) return false;
    try {
      var f = function (d) {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
      };
      return f(new Date(iso)) === f(new Date());
    } catch (e) { return false; }
  }
  function fmtWhen(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', dateStyle: 'short', timeStyle: 'short' }).format(d);
    } catch (e) { return fmtDay(iso); }
  }

  /* one account at a time: what he opened, uploaded, asked for and wrote, newest
     first. Opens come from the same file_opens rows «ملفاتي» already reads; there is
     no separate download record, so downloads are not listed. */
  async function loadUserActivity(uid) {
    /* three reads, and each one says whether it came back. The pane must be able to
       tell "he has nothing recorded" apart from "the read failed": an empty screen
       that means "the request broke" is a lie, and that is what he was looking at. */
    S.act = { uid: uid, busy: true, err: '', fails: [], opens: [], reqs: [], suggs: [], plays: [] };
    S.admTab = 'user'; render();
    var a = S.act;
    function failed(what, e) {
      var msg = String((e && (e.message || e)) || '');
      a.fails.push({ what: what, msg: msg });
      if (!a.err) a.err = msg;
    }
    try {
      var o = await sb.from('file_opens').select('file_id,kind,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(40);
      if (o.error) failed('فتح الملفات', o.error); else a.opens = o.data || [];
    } catch (e) { failed('فتح الملفات', e); }
    try {
      var r = await sb.from('video_requests').select('id,subject,lectures,status,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(40);
      if (r.error) failed('طلبات الفيديو', r.error); else a.reqs = r.data || [];
    } catch (e) { failed('طلبات الفيديو', e); }
    try {
      var g = await sb.from('suggestions').select('id,body,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(40);
      if (g.error) failed('الاقتراحات', g.error); else a.suggs = g.data || [];
    } catch (e) { failed('الاقتراحات', e); }
    try {
      var pl = await sb.from('plays').select('id,kind,ref_id,subject_key,part,position_seconds,created_at,updated_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(40);
      if (pl.error) failed('تشغيل الفيديو', pl.error); else a.plays = pl.data || [];
    } catch (e) { failed('تشغيل الفيديو', e); }
    a.busy = false; render();
  }

  function userActivityHTML() {
    var a = S.act || {};
    var u = (S.users || []).filter(function (x) { return x.id === a.uid; })[0] || {};
    var ups = (S.files || []).filter(function (f) { return f.owner_id === a.uid; });
    var ev = [];
    (a.opens || []).forEach(function (o) {
      var f = lectureById(o.file_id);
      ev.push({ t: o.created_at, k: o.kind === 'download' ? 'تحميل' : 'فتح ملف', w: f ? f.title + ' · ' + subjLabel(f.subject) : 'ملف مش موجود دلوقتي' });
    });
    ups.forEach(function (f) {
      ev.push({ t: f.created_at, k: 'رفع ملف', w: f.title + ' · ' + subjLabel(f.subject) + ' · ' + myStatus(f).t });
    });
    (a.reqs || []).forEach(function (r) {
      ev.push({ t: r.created_at, k: 'طلب فيديو', w: subjLabel(r.subject) + ' · محاضرات ' + (r.lectures || '—') + ' · ' + vreqStatus(r.status) });
    });
    (a.suggs || []).forEach(function (g) {
      ev.push({ t: g.created_at, k: 'اقتراح', w: g.body });
    });
    (a.plays || []).forEach(function (p) {
      var what = p.kind === 'request'
        ? 'فيديو طلبه' + (p.subject_key ? ' · ' + subjLabel(p.subject_key) : '')
        : (p.kind === 'solution' ? 'فيديو حل الأسئلة' : 'مراجعة شاملة') + (p.subject_key ? ' · ' + subjLabel(p.subject_key) : '');
      var pos = p.position_seconds ? ' · وقف عند ' + fmtClock(p.position_seconds) : '';
      ev.push({ t: p.updated_at || p.created_at, k: 'شغّل فيديو', w: what + ' · الجزء ' + ((p.part || 0) + 1) + pos });
    });
    ev.sort(function (x, y) { return String(y.t).localeCompare(String(x.t)); });
    return '<section class="adm-files">' +
      '<div class="lib-head"><button class="btn ghost sm" id="act-back">→ رجوع</button>' +
        '<h1>' + esc(u.display_name || u.email || 'حساب') + '</h1><span class="hint">' + ev.length + ' حركة</span></div>' +
      '<p class="hint" style="margin-bottom:.8rem">' + esc(u.email || '') + ' · سنة ' + esc(String(u.enrolment_year || '—')) + '</p>' +
      (a.busy ? '<div class="empty"><p>بجيب النشاط…</p></div>' :
        ((a.fails || []).length && !ev.length
          ? '<div class="empty"><p>مش قادر أجيب نشاط الحساب ده دلوقتي.</p>' +
            (a.fails || []).map(function (f) { return '<p class="hint">' + esc(f.what) + ': ' + esc(f.msg) + '</p>'; }).join('') +
            '<button class="btn ghost sm" data-act-retry="' + esc(a.uid) + '">جرّب تاني</button></div>'
          : ((a.fails || []).length ? '<p class="hint" style="margin-bottom:.8rem">' +
              (a.fails || []).map(function (f) { return esc(f.what) + ' مش راجع (' + esc(f.msg) + ')'; }).join(' · ') +
              ' — اللي تحت هو الجزء اللي رجع بس.</p>' : '') +
            (ev.length ? '<div class="rows">' + ev.slice(0, 80).map(function (e) {
              return '<div class="row"><span class="tag">' + esc(e.k) + '</span>' +
                '<span class="t"><b>' + esc(e.w) + '</b><small>' + esc(fmtWhen(e.t)) + '</small></span></div>';
            }).join('') + '</div>'
            : '<div class="empty"><p>مفيش نشاط متسجل للحساب ده.</p>' +
              '<p class="hint">اللي اتسأل عنه ورجع فاضي: فتح ملف ' + ((a.opens || []).length) + ' · طلبات فيديو ' +
              ((a.reqs || []).length) + ' · اقتراحات ' + ((a.suggs || []).length) + ' · تشغيل فيديو ' + ((a.plays || []).length) + '.</p></div>'))) +
      '<p class="hint" style="margin-top:.9rem">الفتح والرفع والطلبات والاقتراحات بتتسجل من وقت ما كل واحدة فيهم اتبنت. التحميل مش متسجل لوحده، فمش بيظهر هنا.</p>' +
      '</section>';
  }

  function pendingRows() { return (S.files || []).filter(isPending); }
  function kindName(f) {
    var k = kindOf(f);
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0] === k) return KINDS[i][1];
    return '';
  }
  function reviewPaneHTML() {
    var p = pendingRows();
    return '<section class="adm-files">' +
      '<div class="lib-head"><h1>المراجعة</h1><span class="hint">' + p.length + ' ملف مستني</span></div>' +
      (S.adm.err ? '<p class="err" style="margin-bottom:.8rem">' + esc(S.adm.err) + '</p>' : '') +
      (S.adm.msg ? '<p class="hint" style="margin-bottom:.8rem;color:var(--acc)">' + esc(S.adm.msg) + '</p>' : '') +
      (p.length ? p.map(function (f) {
        var d = dupesFor(f);
        return '<div class="pending">' +
          '<div class="row"><span class="tag">' + esc(kindName(f)) + '</span>' +
            '<span class="t"><b>' + esc(f.title) + '</b><small>' + esc(subjLabel(f.subject)) + ' · ' + esc(S.names[f.owner_id] || 'طالب') +
              ' · ' + fmtDay(f.created_at) + ' · ' + Math.max(1, Math.round((f.size_bytes || 0) / 1024)) + ' كيلو</small></span>' +
            '<button class="btn ghost sm" data-open="' + f.id + '">افتح</button>' +
            '<button class="btn primary sm" data-approve="' + f.id + '">انشر</button>' +
            (S.rejectFor === f.id ? '' : '<button class="btn ghost sm" data-reject="' + f.id + '">ارفض</button>') + '</div>' +
          (S.rejectFor === f.id ? '<div class="rej"><label class="rej-l">سبب الرفض (هيظهر للطالب في «رفعاتي»)</label>' +
            '<input id="rej-why" value="' + esc(S.rejectWhy) + '" placeholder="مثال: الملف مكرر في المكتبة">' +
            '<div class="actions" style="margin-top:.5rem">' +
              '<button class="btn primary sm" data-reject-go="' + f.id + '">ارفض الملف</button>' +
              '<button class="btn ghost sm" data-reject-cancel="1">إلغاء</button></div></div>' : '') +
          (d.length ? '<div class="dupes"><p class="dupe-h">شبه ملف موجود في المكتبة:</p>' + d.map(function (x) {
            return '<div class="row dup"><span class="tag">' + esc(kindName(x.f)) + '</span>' +
              '<span class="t"><b>' + esc(x.f.title) + '</b><small>' + esc(subjLabel(x.f.subject)) + ' · ' + esc(x.why) + '</small></span>' +
              '<button class="btn ghost sm" data-reject="' + f.id + '">ارفض الجديد</button></div>';
          }).join('') + '</div>' : '') +
        '</div>';
      }).join('') : '<div class="empty"><p>مفيش ملفات مستنية مراجعة.</p>' +
        '<p class="hint" style="margin-top:.5rem">أي ملف يرفعه طالب بيقف هنا لحد ما تنشره أو ترفضه.</p></div>') +
      '</section>';
  }
  function userEmail(uid) {
    for (var i = 0; i < (S.users || []).length; i++) if (S.users[i].id === uid) return String(S.users[i].email || '').trim();
    return '';
  }
  function vreqPaneHTML() {
    var list = S.vreq.all || [];
    return '<section class="adm-files">' +
      '<div class="lib-head"><h1>طلبات الفيديو</h1><span class="hint">' + list.length + ' طلب</span></div>' +
      (S.vreq.err ? '<p class="err" style="margin-bottom:.8rem">' + esc(S.vreq.err) + '</p>' : '') +
      (S.vreq.msg ? '<p class="hint" style="margin-bottom:.8rem;color:var(--acc)">' + esc(S.vreq.msg) + '</p>' : '') +
      (list.length ? '<div class="rows">' + list.map(function (r) {
        var mail = userEmail(r.user_id);
        var played = r.lastPlay
          ? 'اتشغّل · آخر مرة ' + fmtWhen(r.lastPlay.updated_at || r.lastPlay.created_at) +
            ' · الجزء ' + ((r.lastPlay.part || 0) + 1) +
            (r.lastPlay.position_seconds ? ' · وقف عند ' + fmtClock(r.lastPlay.position_seconds) : '')
          : 'لسه ما اتشغّلش';
        var state = (r.video_url ? 'الفيديو متحط' : 'مفيش لينك فيديو') + ' · ' + played + ' · ' +
          (!mail ? 'مفيش إيميل على الحساب'
            : r.notified_at ? 'الإيميل اتبعت لـ ' + String(r.notified_to || mail) + ' · ' + fmtDay(r.notified_at)
            : r.notify_error ? 'مفيش إيميل: ' + r.notify_error
            : 'الإيميل لسه مااتبعتش');
        var warn = !mail || !!r.notify_error;
        return '<div class="row vreq-row"><span class="tag st-' + (r.status === 'done' ? 'approved' : r.status === 'working' ? 'pending' : 'rejected') + '">' +
            esc(vreqStatus(r.status)) + '</span>' +
          '<span class="t"><b>' + esc(r.sentence) + '</b><small><b class="who-name">' + esc(S.names[r.user_id] || 'طالب') + '</b> · ' + esc(subjLabel(r.subject)) + ' · ' + fmtDay(r.created_at) + '</small>' + vreqBar(r) +
            '<small class="vreq-state' + (warn ? ' warn' : '') + '">' + esc(state) + '</small></span>' +
          '<span class="vreq-btns">' +
            '<input class="vreq-url" data-vrequrl="' + esc(r.id) + '" placeholder="لينك الفيديو" value="' + esc(r.video_url || '') + '">' +
            '<button class="btn sm ghost" data-vreqset="' + esc(r.id) + '">حط اللينك</button>' +
            ['requested', 'working', 'done'].map(function (s) {
              return '<button class="btn sm' + (r.status === s ? ' primary' : ' ghost') + '" data-vreq="' + r.id + '" data-to="' + s + '">' + VREQ_STATUS[s] + '</button>';
            }).join('') +
          '</span></div>';
      }).join('') + '</div>' : '<div class="empty"><p>مفيش طلبات فيديو لسه.</p></div>') +
      '</section>';
  }

  function tzLabel(tz) {
    var t = String(tz || '');
    if (/Los_Angeles|Pacific/i.test(t)) return 'المحيط الهادئ';
    if (/^UTC$/i.test(t)) return 'UTC';
    if (/Cairo/i.test(t)) return 'القاهرة';
    return t || 'UTC';
  }
  function usagePaneHTML() {
    var u = S.usage;
    var head = '<div class="lib-head"><h1>الاستهلاك</h1><span class="hint" style="flex-basis:100%">محسوبة من نداءات الموقع، مش مقروءة من المزوّد</span></div>';
    if (S.usageBusy && !u) return '<section class="adm-files">' + head + '<div class="empty"><p>بقرا الأرقام…</p></div></section>';
    if (!u || u.err) {
      return '<section class="adm-files">' + head +
        '<div class="empty"><p>' + esc((u && u.err) || 'الأرقام لسه ما اتقرتش.') + '</p>' +
        '<p style="margin-top:.8rem"><button class="btn primary sm" id="usage-load">اقرا الأرقام</button></p></div></section>';
    }
    var rows = u.rows || [];
    if (!rows.length) return '<section class="adm-files">' + head + '<div class="empty"><p>مفيش أرقام من المزوّدين دلوقتي.</p></div>' +
      '<div class="actions" style="margin-top:.8rem"><button class="btn ghost sm" id="usage-load">حدّث الأرقام</button></div></section>';
    return '<section class="adm-files">' + head +
      '<div class="use-list">' + rows.map(function (r) {
        var cap = (r.daily_cap === null || r.daily_cap === undefined) ? null : +r.daily_cap;
        var calls = +r.calls || 0;
        var pct = cap ? Math.min(100, Math.round((calls / cap) * 100)) : 0;
        var left = (r.remaining === null || r.remaining === undefined) ? null : +r.remaining;
        return '<div class="use-row">' +
          '<div class="use-top"><b>' + esc(r.provider || '—') + '</b>' +
            '<span class="use-num">' + (cap ? calls + ' / ' + cap : calls + ' نداء') + '</span></div>' +
          (cap ? '<span class="ubar"><i style="width:' + pct + '%"></i></span>' : '') +
          '<div class="use-meta">' +
            (cap ? (left !== null ? 'فاضل ' + left : '') : 'بلا حد يومي') +
            (r.failed_calls ? ' · فشل ' + r.failed_calls : '') +
            ' · بيرجع ' + esc(tzLabel(r.reset_tz)) + '</div>' +
          (function () {
            var note = [r.source, r.note].filter(Boolean).join(' — ');
            if (!note && /cloudflare/i.test(String(r.provider || ''))) note = 'الـ12 رقم تقديري مشتق من حصة Neurons، مش حد رسمي معلن من Cloudflare.';
            return note ? '<div class="use-note">' + esc(note) + '</div>' : '';
          })() +
        '</div>';
      }).join('') + '</div>' +
      '<div class="actions" style="margin-top:.9rem"><button class="btn ghost sm" id="usage-load">حدّث الأرقام</button></div>' +
      '</section>';
  }

  function adminHTML() {
    var lects = visible().filter(function (f) { return f.category === 'lecture' && !isVideo(f); });
    var p = S.pub, ad = S.adm;
    var q = String(ad.q || '').trim().toLowerCase();
    var all = visible().filter(function (f) {
      if (!q) return true;
      return matchFiles([f], q).length > 0;
    });
    var shown = all.slice(0, ad.limit || 30);
    var moreFiles = all.length - shown.length;
    var sel = '<span class="select"><select id="pub-lec" style="background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.6rem .8rem;color:var(--ink);font-family:var(--mono);font-size:.85rem">' +
      '<option value="">اختار محاضرة…</option>' +
      lects.map(function (f) {
        return '<option value="' + f.id + '">' + esc(subjLabel(f.subject)) + ' · ' + esc(f.title) + '</option>';
      }).join('') + '</select></span>';
    var sel2 = '<span class="select"><select id="adm-lec" style="background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.6rem .8rem;color:var(--ink);font-family:var(--mono);font-size:.85rem">' +
      '<option value="">اختار محاضرة…</option>' +
      lects.map(function (f) {
        return '<option value="' + f.id + '"' + (ad.lecture === f.id ? ' selected' : '') + '>' + esc(subjLabel(f.subject)) + ' · ' + esc(f.title) + '</option>';
      }).join('') + '</select></span>';
    var ADM_TABS = [['files', 'الملفات'], ['users', 'المستخدمين'], ['review', 'المراجعة'], ['vreq', 'طلبات الفيديو'], ['usage', 'الاستهلاك']];
    var tab = S.admTab || 'files';
    var head = '<main class="wrap">' +
      '<div class="lib-head"><h1>إدارة</h1><span class="hint">' + lects.length + ' محاضرة · ' + (S.countsReady ? countsLabel() : '···') + '</span></div>' +
      '<div class="tabs adm-tabs" style="margin:0 0 1rem;border-radius:14px;border:1px solid var(--line)">' +
        ADM_TABS.map(function (t) {
          return '<button role="tab" data-admtab="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + '</button>';
        }).join('') + '</div>';
    if (tab === 'users') return head + usersPaneHTML() + '</main>';
    if (tab === 'user') return head + userActivityHTML() + '</main>';
    if (tab === 'review') return head + reviewPaneHTML() + '</main>';
    if (tab === 'vreq') return head + vreqPaneHTML() + '</main>';
    if (tab === 'usage') return head + usagePaneHTML() + '</main>';
    return head +
      '<div class="adm-cards single">' +
      '<section class="hero">' +
        '<p class="eyebrow">نشر فيديو من لينك</p>' +
        '<h1 style="font-size:clamp(1.2rem,1rem + .8vw,1.7rem)">حط اللينك، اختار المحاضرة، انشر</h1>' +
        '<div class="field"><span class="label">لينك الفيديو (يوتيوب أو mp4)</span>' +
          '<input id="pub-url" value="' + esc(p.url) + '" placeholder="https://…/lecture.mp4" ' +
          'style="width:100%;background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.65rem .9rem;color:var(--ink);font-family:var(--mono);font-size:.85rem;outline:0">' +
        '</div>' +
        '<div class="field"><span class="label">المحاضرة</span>' + sel + '</div>' +
        '<div class="actions"><button class="btn primary" id="pub-go"' + (p.busy ? ' disabled' : '') + '>' + (p.busy ? 'بيضيف…' : 'ضيف الفيديو') + '</button>' +
          '<span class="hint">يوتيوب بيتشغّل بمشغّل يوتيوب على الصفحة. mp4 بينزل على السيرفر.</span></div>' +
        (p.err ? '<p class="err" style="margin-top:.8rem">' + esc(p.err) + '</p>' : '') +
        (p.msg ? '<p class="hint" style="margin-top:.8rem;color:var(--acc)">' + esc(p.msg) + '</p>' : '') +
      '</section>' +

      '<section class="adm-files">' +
        '<div class="lib-head"><h1>الملفات</h1><span class="hint">' + all.length + ' نتيجة' + (all.length > shown.length ? ' · بيظهر ' + shown.length : '') + '</span></div>' +
        '<div class="field adm-search"><span class="label">دوّر على ملف</span>' +
          '<input id="adm-q" value="' + esc(ad.q) + '" placeholder="اسم الملف أو المادة" ' +
          'style="width:100%;background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.6rem .9rem;color:var(--ink);font-family:var(--mono);font-size:.85rem;outline:0">' +
        '</div>' +
        '<div class="rows">' + shown.map(function (f) {
          return '<div class="row">' +
            '<span class="tag">' + esc(kindTag(f)) + (isVideo(f) ? ' · لينك' : '') + '</span>' +
            '<span class="t"><b>' + esc(f.title) + '</b><small>' + esc(subjLabel(f.subject)) + ' · ' + esc(S.names[f.owner_id] || '') + '</small></span>' +
            (ad.confirmDel === f.id
              ? '<button class="btn primary adm-del" data-del="' + f.id + '">متأكد؟</button><button class="btn ghost" data-cancel="1">إلغاء</button>'
              : '<button class="btn ghost adm-del" data-del="' + f.id + '">امسح</button>') + '</div>';
        }).join('') + '</div>' +
        (moreFiles > 0 ? '<div class="actions" style="margin-top:.9rem;justify-content:center">' +
          '<button class="btn ghost" id="adm-more">شوف ' + Math.min(30, moreFiles) + ' كمان · فاضل ' + moreFiles + '</button></div>' : '') +
      '</section>' +
      '</main>';
  }

  /* جدول امتحانات السنة التانية — من الـPDF الرسمي بتاع الكلية (فاينل ترم أول ٢٠٢٦/٢٠٢٧،
     مستوى ٢). كل صف: [المادة, مفتاح ليالي الامتحان (فاضي = مفيش صفحة مراجعة), البداية, النهاية, المكان]. */
  var TT2 = [
    ['بناء الحاسب', '', '2026-12-24T12:30:00+02:00', '2026-12-24T14:30:00+02:00', 'معمل ٨'],
    ['الهياكل المنفصلة', 'discretestructures', '2026-12-27T09:30:00+02:00', '2026-12-27T11:30:00+02:00', 'معمل ٨'],
    ['أسس نظم المعلومات', 'fis', '2026-12-30T09:30:00+02:00', '2026-12-30T11:30:00+02:00', 'معمل ٨'],
    ['أخلاقيات المهنة', 'professionalethics', '2027-01-03T09:30:00+02:00', '2027-01-03T11:30:00+02:00', 'معمل ٨'],
    ['البرمجة الشيئية', 'oop', '2027-01-10T09:30:00+02:00', '2027-01-10T11:30:00+02:00', 'معمل ٨'],
    ['رياضيات ٣', 'math3', '2027-01-13T09:30:00+02:00', '2027-01-13T11:30:00+02:00', 'معمل ٨'],
    ['قضايا مجتمعية', '', '2027-01-17T09:30:00+02:00', '2027-01-17T11:30:00+02:00', 'قاعة ١']
  ];
  function arNum(v) { return String(v).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[+d]; }); }
  var TT_DAYS = ['الأحد', 'الأتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
  function ttDay(iso) { var d = new Date(iso); return TT_DAYS[d.getDay()] + ' ' + arNum(d.getDate()) + '/' + arNum(d.getMonth() + 1); }
  function ttClock(iso) { var d = new Date(iso), h = d.getHours(), m = d.getMinutes(), h12 = h % 12 || 12; return arNum(h12) + ':' + arNum(('0' + m).slice(-2)) + (h < 12 ? 'ص' : 'م'); }
  function ttDaysTo(iso) { var a = new Date(), b = new Date(iso); var A = new Date(a.getFullYear(), a.getMonth(), a.getDate()), B = new Date(b.getFullYear(), b.getMonth(), b.getDate()); return Math.round((B - A) / 86400000); }

  function timetableHTML() {
    if (String(myYear()) !== '2') return '';
    var now = Date.now();
    var left = TT2.filter(function (e) { return new Date(e[3] || e[2]).getTime() > now; });
    var next = left[0] || null;
    var line = next
      ? (function () {
          var n = ttDaysTo(next[2]);
          var lead = n <= 0 ? 'النهاردة امتحان ' : (n === 1 ? 'بكره امتحان ' : 'فاضل ' + arNum(n) + ' أيام على ');
          return lead + '<b>' + esc(next[0]) + '</b> — ' + ttDay(next[2]) + (next[3] ? '، ' + ttClock(next[2]) : '');
        })()
      : 'خلصت امتحانات الترم الأول — بالتوفيق.';
    return '<section class="tt-card" aria-label="جدول امتحانات السنة التانية">' +
      '<div class="tt-head"><b>جدول امتحاناتك · الترم الأول</b>' +
        '<span style="display:flex;gap:.4rem;flex-wrap:wrap">' +
          '<a class="btn ghost sm" href="./files/timetable/final-term1-2026-2027.pdf" target="_blank" rel="noopener">PDF الكلية</a>' +
          '<a class="btn ghost sm" href="./exams.html?y=2">الجدول كامل</a>' +
        '</span></div>' +
      '<p class="tt-next">' + line + '</p>' +
      '<ul class="tt-list">' + TT2.map(function (e) {
        var past = new Date(e[3] || e[2]).getTime() <= now;
        return '<li class="tt-row' + (past ? ' past' : '') + '">' +
          '<span class="tt-name">' + esc(e[0]) + '</span>' +
          '<span class="tt-when">' + ttDay(e[2]) + (e[3] ? ' · ' + ttClock(e[2]) + '–' + ttClock(e[3]) : '') + (e[4] ? ' · ' + esc(e[4]) : '') + '</span>' +
          (e[1] ? '<a class="tt-go" href="./?view=nights&subject=' + esc(e[1]) + '">المراجعة</a>' : '<span class="tt-go" aria-hidden="true" style="visibility:hidden">—</span>') +
          '</li>';
      }).join('') + '</ul></section>';
  }

  function libraryHTML() {
    var q = S.q.trim().toLowerCase();
    // a search looks through both terms of his year; browsing stays inside one term
    var pool = q ? searchPool() : visible();
    var list = pool.filter(function (f) {
      if (!q && S.subject && f.subject !== S.subject) return false;
      if (!q && S.kind && kindOf(f) !== S.kind) return false;
      if (isVideo(f) && !reviewRow(f)) return false;
      if (!q) return true;
      return matchFiles([f], q).length > 0;
    });
    list = list.slice().sort(courseOrder);
    var subs = subjectList();
    var shown = list.slice(0, S.limit);
    var more = list.length - shown.length;
    /* the number beside the title counts the same set the kind chips count, so the
       two never disagree: one term, videos folded into their kind except reviews */
    var base = q ? searchPool() : visible().filter(function (f) { return !isVideo(f) || reviewRow(f); });
    var kp = base.filter(function (f) { return !S.subject || f.subject === S.subject; });
    return '<main class="wrap">' +
      '<div class="lib-head"><h1>المكتبة</h1><span class="hint">' + (!S.countsReady ? '···' : (q ? list.length + ' نتيجة من ' + countsLabelCompact(base) : countsLabel(kp))) + (S.fromCache ? ' · نسخة محفوظة، بتتحدّث دلوقتي' : '') + '</span>' +
        '<button class="btn ghost sm" id="up-open">' + (S.upOpen ? 'Close' : 'Upload') + '</button></div>' +
      (S.upOpen ? uploadHTML() : '') +
      (q ? '' : timetableHTML()) +
      adminYearBar() +
      '<div style="margin-bottom:.7rem">' + (q ? '<p class="hint" id="scope-note">بيدوّر في الترمين وفي الأنواع الأربعة — البحث مش متقيد بترم ولا بنوع ملف.</p>' : termBar()) + '</div>' +
      (q ? '' : (function () {
        /* a review is stored as a video, so it has to count as its own kind:
           the video exclusion applies to every kind except Review */
        var kc = { lec: 0, sec: 0, sum: 0, rev: 0, exam: 0, ref: 0 };
        kp.forEach(function (f) { kc[kindOf(f)]++; });
        return '<div class="filters kind-row" style="margin-bottom:.6rem">' +
          '<button class="chip kind-chip" data-kind="" aria-pressed="' + (!S.kind) + '">All <span class="cnt">' + kp.length + '</span></button>' +
          KINDS.map(function (k) {
            return '<button class="chip kind-chip" data-kind="' + k[0] + '" aria-pressed="' + (S.kind === k[0]) + '">' + k[1] + ' <span class="cnt">' + kc[k[0]] + '</span></button>';
          }).join('') + '</div>';
      })()) +
      (q ? '' : '<div class="filters subj-row" style="margin-bottom:1rem">' +
        '<button class="chip" data-sub="" aria-pressed="' + (!S.subject) + '">All Subjects</button>' +
        subs.map(function (n) { return '<button class="chip sub-chip sm" data-sub="' + esc(n) + '" aria-pressed="' + (S.subject === n) + '">' +
          (SUBJ_IMG[n] ? '<img src="' + SUBJ_IMG[n] + '" alt="" width="22" height="22">' : '') + '<span>' + esc(subjLabel(n)) + '</span></button>'; }).join('') +
      '</div>') +
      ((q && !list.length
        ? '<div class="empty"><p>مفيش حاجة اسمها «' + esc(S.q.trim()) + '» في مكتبتك. البحث بيدوّر في أسماء الملفات والمواد وعناوين المحاضرات، مش جوّه الـ PDF. جرّب كلمة تانية أو مادة من دول:</p>' +
          '<div class="chips" style="justify-content:center;margin-top:.6rem">' +
          subjectList().slice(0, 8).map(function (n) {
            return '<button class="chip sub-chip sm" data-sub="' + esc(n) + '">' + esc(subjLabel(n)) + '</button>';
          }).join('') + '</div>' +
          '<p class="hint" style="margin-top:.7rem">أو شوف أحدث الملفات في ' + esc(termName(S.term)) + ' من غير بحث.</p>' +
          '<div class="actions" style="justify-content:center"><button class="btn ghost sm" id="clear-q">Clear search</button></div></div>'
        : rowsHTML(shown, '')) +
      (more > 0 ? '<div class="actions" style="margin-top:.9rem;justify-content:center">' +
        '<button class="btn ghost" id="more-files">Show ' + Math.min(60, more) + ' more · ' + more + ' left</button></div>' : '')) +
      '</main>';
  }

  function reviewHTML(f) {
    return '<main class="wrap">' +
      '<div class="lib-head"><button class="btn ghost back-btn" id="back">→ رجوع</button><h1>' + esc(f.title) + '</h1>' +
      '<span class="hint">' + esc(f.subject) + ' · Review</span></div>' +
      '<div class="rev-page">' + videoHTML(f) + '</div></main>';
  }

  function suggestionsHTML() {
    return '<main class="wrap sugg-page">' +
      '<div class="lib-head"><button class="btn ghost back-btn" id="back">→ رجوع</button><h1>اقتراحات</h1></div>' +
      '<section class="hero">' +
        '<p class="hint">اكتب اقتراحك وهيوصلنا.</p>' +
        '<div class="field"><span class="label">اقتراحك</span>' +
          '<textarea id="sugg-body" rows="5" placeholder="شايف ممكن نضيف إيه في الموقع ممكن نفيد بيه زمايلك؟" style="width:100%;background:var(--panel);border:1px solid var(--line-2);border-radius:12px;padding:.65rem .9rem;color:var(--ink);font-family:var(--sans);font-size:.95rem;outline:0"></textarea>' +
        '</div>' +
        '<div class="actions sugg-actions"><button class="btn primary sugg-go" id="sugg-go" aria-label="ابعت الاقتراح" title="ابعت الاقتراح"' + (S.suggBusy ? ' disabled' : '') + '>' + (S.suggBusy ? '<span class="spin sm"></span>' : icon('arrow')) + '</button></div>' +
        (S.suggErr ? '<p class="err" style="margin-top:.8rem">' + esc(S.suggErr) + '</p>' : '') +
        (S.suggMsg ? '<p class="hint" style="margin-top:.8rem;color:var(--acc)">' + esc(S.suggMsg) + '</p>' : '') +
      '</section></main>';
  }

  async function sendSuggestion() {
    var el = document.getElementById('sugg-body');
    var body = el ? String(el.value || '').trim() : '';
    S.suggErr = ''; S.suggMsg = '';
    if (body.length < 3) { S.suggErr = 'اكتب اقتراحك الأول.'; render(); return; }
    S.suggBusy = true; render();
    var r = await sb.from('suggestions').insert({ user_id: S.session.user.id, body: body });
    S.suggBusy = false;
    if (r.error) { S.suggErr = r.error.message || 'مش قادر أبعت الاقتراح.'; render(); return; }
    S.suggMsg = 'وصلنا اقتراحك، شكرًا.';
    render();
  }

  /* ---------- ليالي الامتحان ----------
     كل اللينكات بتتقرا من جدول exam_nights: مادة، فولدر الدرايف، الملخص، بنك الأسئلة،
     فيديو المراجعة، NotebookLM، وفيديو الحل. يتضاف أو يتصلح من غير نشر. */
  function nightSeen() { try { return localStorage.getItem('nights_notice_v1') === '1'; } catch (e) { return true; } }
  function nightMarkSeen() { try { localStorage.setItem('nights_notice_v1', '1'); } catch (e) {} }

  async function loadNights() {
    /* الجدول هو المصدر: يتعدل من غير نشر. ولو الجدول لسه مش موجود، الصفحة بتقرا
       nights.json بدل ما تبقى فاضية. */
    try {
      var r = await sb.from('exam_nights').select('*').order('sort', { ascending: true });
      if (r.error) { S.nights = []; S.nightsErr = r.error.message || 'error'; }
      else { S.nights = r.data || []; S.nightsErr = ''; }
    } catch (e) { S.nights = []; S.nightsErr = String((e && e.message) || e); }
    if (!S.nights.length) {
      try {
        var j = await fetch('./nights.json?v=' + BUILD, { cache: 'no-store' });
        if (j.ok) { var d = await j.json(); if (d && d.length) { S.nights = d; S.nightsErr = ''; } }
      } catch (e2) {}
    }
    if (!nightSeen()) S.nightNotice = true;
    if (S.view === 'nights' || S.nightNotice) render();
  }

  function nightCard(label, url, note, cta) {
    var ok = !!String(url || '').trim();
    var u = String(url || '');
    /* a card that says only «افتح» reads like an empty white box: it now names what is
       behind the button, so the same card means the same thing on every subject */
    var kind = /\/folders\//.test(u) ? 'فولدر على درايف — الملفات جوّاه.'
      : /\.pdf(\?|#|$)/i.test(u) ? 'ملف PDF — بيفتح في تاب جديد.'
      : /notebook/i.test(u) ? 'بيفتح بحساب جوجل.'
      : (/\.(mp4|webm|m4v|mov)(\?|#|$)/i.test(u) ? 'فيديو — بيفتح في تاب جديد.' : '');
    return '<div class="night-card">' + (label ? '<b>' + esc(label) + '</b>' : '') +
      (ok ? (kind ? '<p class="hint">' + esc(kind) + '</p>' : '')
          : '<p class="hint">' + esc(note || 'لسه مش متاح.') + '</p>') +
      (ok ? '<a class="btn primary sm night-open" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(cta || 'افتح في تاب') + '</a>' : '') +
      '</div>';
  }

  /* the id inside a Drive file link, so the file can open inside the page */
  function driveIdOf(u) {
    var s = String(u || '');
    var m = /drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(s);
    if (m) return m[1];
    m = /[?&]id=([A-Za-z0-9_-]{10,})/.exec(s);
    return m ? m[1] : '';
  }
  /* The thumbnail is ours, served from the repo, so the first thing on a subject
     is a real picture even before anything is tapped; the player loads on tap. */
  function ytFacade(key, vid, title) {
    return '<div class="night-player-shell"><button class="night-facade" type="button" data-yt="' + esc(vid) + '" data-yttitle="' + esc(title) + '">' +
      '<img src="files/' + esc(key) + '-video.jpg" alt="" loading="lazy" decoding="async">' +
      '<span class="night-play" aria-hidden="true"></span></button>' + videoExpandButton() + '</div>';
  }

  function ytFrame(url, title) {
    var id = ytId(url);
    return id ? '<div class="night-ratio night-player-shell"><iframe src="' + ytEmbed(id) + '" title="' + esc(title) + '" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>' + videoExpandButton() + '</div>' : '';
  }
  /* a PDF we host ourselves opens inside the page, the same way a Drive file does:
     the student should not have to leave the subject to read the summary */
  function pdfFrame(url, title) {
    return '<div class="night-embed"><iframe src="' + esc(url) + '" title="' + esc(title) + '"></iframe></div>';
  }
  function pdfBlock(label, url, aid) {
    return '<div class="night-block"' + (aid || '') + '><div class="night-block-head"><b>' + esc(label) + '</b>' +
      '<a class="btn ghost sm night-open" href="' + esc(url) + '" target="_blank" rel="noopener">افتح في تاب</a></div>' +
      '<div class="night-viewer-wrap">' + pdfFrame(url, label) + expandFileButton() + '</div></div>';
  }
  function driveFrame(id, title, video) {
    return '<div class="night-embed' + (video ? ' night-player-shell' : '') + '"><iframe src="https://drive.google.com/file/d/' + id + '/preview" title="' + esc(title) + '" allow="autoplay"></iframe>' + (video ? videoExpandButton() : '') + '</div>';
  }

  /* a file slot: the file itself opens and scrolls inside the tab.
     Only when there is no file yet does the slot say so. */
  /* Drive's /preview iframe comes up as an empty or broken box in phone
     browsers, so every summary and question-bank file is rendered to page
     images in the repo at build time and the block is a plain stack of <img>.
     Keyed by the Drive id in exam_nights: [base name, page count]. */
  var NIGHT_PAGES = {
    '1W5s2i5G7HL7lFv5_VemZn6Nnfk4c0BNh': ['physics1-summary', 8],
    '1jVXoUPaQfizIGhxXev4Lz3-gv59HNKmB': ['physics1-questions', 21],
    '1rpSFTFrZjpm-hzEgV4kA5K9HJUCTqSh0': ['programming1-summary', 5],
    '1FYEncyHzmTvTyQCyhamngDKovru_gNul': ['programming1-questions', 16],
    '1JPio6Bqk4nVZBnRMCH75txMKlAUKdH0K': ['math1-summary', 8],
    '1bFh1Vp2HE9SQMd7i2jvh88F1bHA0Qz3z': ['math1-questions', 12],
    '16FyndFdzhhlZDT-x8VXLJcqBAMtmVvIp': ['english1-summary', 11],
    '11MOPo_c6hwwtRpfaHJ_H6s_Wqpl4vTiy': ['english1-questions', 16],
    '1eXz0clJ5-Mf_QymhKoaNQdLL56odrZv-': ['basics_cs-summary', 9],
    '12p_ZRXW_uRQIo6hGObpNbhmrei115vjs': ['basics_cs-questions', 29],
    '1FchwiO7Z6k--XbMW6MghKE3XPEvD3njD': ['basics_cs-bank', 30],
    '1SOchVeGHdV3z0cv9MkI5C9NLDwYdR9Vv': ['ai-summary', 22],
    '1vRATFEiyZ18KbQlWd3QuScr46B-XIUVL': ['ai-questions', 18],
    '1CNHjG5ib1eYmDQjyPKJUyrEK1SAhXCQB': ['ai-bank', 30],
    '19kMrMj7qijqtO6MHfljFHDat3qBPtnsw': ['ai-bank-solutions', 61],
    '10h6SmRHjoap1V6DOMxIlpamJ6MHe_SGc': ['electronics-summary', 4],
    '1b20FgpXsbTigLLmAaNfNjp5OztdRIC6s': ['electronics-questions', 31]
  };
  function pageStack(base, count) {
    var out = '<div class="night-pages">';
    for (var i = 1; i <= count; i++) {
      /* Load the first page independently of the viewer scroll position. */
      var eager = i === 1 ? ' loading="eager"' : ' loading="lazy"';
      out += '<img' + eager + ' decoding="async" src="files/' + base + '-p' + (i < 10 ? '0' + i : i) + '.jpg" alt="">';
    }
    return out + '</div>';
  }
  /* A PDF we host under /nights/ is rendered to page images at build time and drawn as
     the same plain stack the Drive summaries use. An embedded PDF comes up in Chrome as
     a grey box with an English «Open» button, which is no use to a student on a phone. */
  var NIGHT_PDF_PAGES = {
    'nights/discretestructures/summary': ['nights/discretestructures/summary', 8],
    'nights/discretestructures/past-exams-solved': ['nights/discretestructures/solved', 9],
    'nights/entrepreneurship/summary': ['nights/entrepreneurship/summary', 6],
    'files/entrepreneurship-question-bank': ['nights/entrepreneurship/questions', 32],
    'nights/entrepreneurship/past-exams': ['nights/entrepreneurship/past-exams', 17],
    'files/math3-summary': ['nights/math3/summary', 6],
    'files/math3-question-bank': ['nights/math3/bank', 163]
  };
  function pdfPagesFor(url) {
    var m = /^https?:\/\/[^/]+\/yalla-nzaker\/((?:nights|files)\/[A-Za-z0-9._\/-]+)\.pdf(\?|#|$)/i.exec(String(url || ''));
    if (!m) return null;
    var hit = NIGHT_PDF_PAGES[m[1]];
    return hit ? [hit[0], hit[1]] : null;
  }
  /* A bank of 163 pages is not one block: the first page took forty seconds to appear
     on a phone, and nobody scrolls 163 pages. A PDF in here is split into its own
     parts, each drawn as its own page stack behind a chip. */
  var NIGHT_PDF_SPLITS = {
    'files/math3-question-bank': [
      { label: 'لابلاس', base: 'nights/math3/bank', from: 1, to: 65 },
      { label: 'المعادلات الخطية', base: 'nights/math3/bank', from: 66, to: 98 },
      { label: 'فضاء المتجهات', base: 'nights/math3/bank', from: 99, to: 161 },
      { label: 'ملحق البنك', base: 'nights/math3/bank', from: 162, to: 163 }
    ]
  };
  function pdfSplitFor(url) {
    var m = /^https?:\/\/[^/]+\/yalla-nzaker\/((?:nights|files)\/[A-Za-z0-9._\/-]+)\.pdf(\?|#|$)/i.exec(String(url || ''));
    return m ? (NIGHT_PDF_SPLITS[m[1]] || null) : null;
  }
  function pageStackRange(base, from, to) {
    var out = '<div class="night-pages">';
    for (var i = from; i <= to; i++) {
      var n = (i < 10 ? '0' + i : i);
      out += '<img' + (i === from ? ' loading="eager"' : ' loading="lazy"') + ' decoding="async" src="files/' + base + '-p' + n + '.jpg" alt="">';
    }
    return out + '</div>';
  }
  function pagesWrapRange(base, from, to) {
    return '<div class="night-viewer-wrap"><div class="night-viewer">' + pageStackRange(base, from, to) + '</div>' +
      '<div class="night-page-loading" role="status"><span class="night-page-spinner" aria-hidden="true"></span><span>بحمّل الصفحة</span></div>' +
      expandFileButton() + '</div>';
  }
  function pagesWrap(base, count) {
    return '<div class="night-viewer-wrap"><div class="night-viewer">' + pageStack(base, count) + '</div>' +
      '<div class="night-page-loading" role="status"><span class="night-page-spinner" aria-hidden="true"></span><span>بحمّل الصفحة</span></div>' +
      expandFileButton() + '</div>';
  }

  function expandButton(attr, label) {
    return '<button type="button" class="night-expand" ' + attr + ' aria-label="' + label + '" title="' + label + '">' +
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/></svg></button>';
  }

  function expandFileButton() { return expandButton('data-night-expand', 'تكبير الملف'); }
  function videoExpandButton() { return expandButton('data-video-expand', 'تكبير الفيديو'); }

  function openNightReader(origin) {
    if (document.querySelector('.night-reader[open]')) return;
    var block = origin.closest('.night-block');
    var pages = Array.from(block.querySelectorAll('.night-pages img'), function (im) { return im.src; });
    var embed = block.querySelector('.night-embed iframe');
    if (!pages.length && !embed) return;
    var name = (embed && embed.title) || block.querySelector('.night-block-head b').firstChild.textContent.trim();
    var dlg = document.createElement('dialog');
    dlg.className = 'night-reader';
    dlg.setAttribute('aria-label', name);
    dlg.innerHTML = '<div class="night-reader-bar"><b></b><output aria-live="polite" aria-atomic="true"></output>' +
      '<button type="button" data-reader-close autofocus>Close</button></div>' +
      '<div class="night-reader-stage"></div>' + (pages.length ?
        '<div class="night-reader-controls" dir="ltr"><button type="button" data-page-prev aria-label="الصفحة السابقة">&#8592;</button>' +
        '<button type="button" data-page-next aria-label="الصفحة التالية">&#8594;</button></div>' : '');
    dlg.querySelector('b').textContent = name;
    var stage = dlg.querySelector('.night-reader-stage');
    var counter = dlg.querySelector('output');
    var previous = dlg.querySelector('[data-page-prev]'), next = dlg.querySelector('[data-page-next]');
    var page = 0, scale = 1, tx = 0, ty = 0, img;
    var touches = new Map(), swipe = null, pinch = null;
    var xBefore = window.scrollX, yBefore = window.scrollY;
    var locked = document.documentElement.classList;

    function transform() {
      var bw = stage.clientWidth, bh = stage.clientHeight;
      var aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1100 / 1556;
      var w = Math.min(bw, bh * aspect), h = w / aspect;
      var maxX = Math.max(0, (w * scale - bw) / 2), maxY = Math.max(0, (h * scale - bh) / 2);
      tx = Math.max(-maxX, Math.min(maxX, tx));
      ty = Math.max(-maxY, Math.min(maxY, ty));
      img.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
      stage.classList.toggle('is-zoomed', scale > 1);
    }
    function show(i) {
      if (i < 0 || i >= pages.length) return;
      page = i; scale = 1; tx = 0; ty = 0;
      transform();
      img.src = pages[page];
      img.alt = name + '، صفحة ' + (page + 1);
      counter.textContent = (page + 1) + ' / ' + pages.length;
      previous.disabled = page === 0;
      next.disabled = page === pages.length - 1;
    }
    function pinchPoints() {
      var pts = Array.from(touches.values());
      var rect = stage.getBoundingClientRect();
      return { d: Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        x: (pts[0].x + pts[1].x) / 2 - rect.left - rect.width / 2,
        y: (pts[0].y + pts[1].y) / 2 - rect.top - rect.height / 2 };
    }
    if (pages.length) {
      img = document.createElement('img');
      img.draggable = false;
      img.addEventListener('load', transform);
      stage.appendChild(img);
      stage.classList.add('night-reader-pages');
      previous.onclick = function () { show(page - 1); };
      next.onclick = function () { show(page + 1); };
      stage.addEventListener('pointerdown', function (e) {
        if (e.button !== 0 || touches.size >= 2) return;
        stage.setPointerCapture(e.pointerId);
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 1) swipe = { x: e.clientX, y: e.clientY, zoomed: scale > 1 };
        else {
          swipe = null;
          var p = pinchPoints();
          pinch = { d: p.d, x: p.x, y: p.y, scale: scale, tx: tx, ty: ty };
        }
      });
      stage.addEventListener('pointermove', function (e) {
        var old = touches.get(e.pointerId);
        if (!old) return;
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && touches.size === 2) {
          var p = pinchPoints();
          scale = Math.max(1, Math.min(5, pinch.scale * p.d / pinch.d));
          var ratio = scale / pinch.scale;
          tx = p.x - (pinch.x - pinch.tx) * ratio;
          ty = p.y - (pinch.y - pinch.ty) * ratio;
          transform();
        } else if (touches.size === 1 && scale > 1) {
          tx += e.clientX - old.x;
          ty += e.clientY - old.y;
          transform();
        }
      });
      function pointerEnd(e) {
        if (!touches.delete(e.pointerId)) return;
        if (swipe && !swipe.zoomed && e.type === 'pointerup') {
          var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
          if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.25) show(page + (dx < 0 ? 1 : -1));
        }
        swipe = null; pinch = null;
      }
      stage.addEventListener('pointerup', pointerEnd);
      stage.addEventListener('pointercancel', pointerEnd);
      stage.addEventListener('lostpointercapture', pointerEnd);
      dlg.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); show(page + (e.key === 'ArrowRight' ? 1 : -1));
        }
      });
    } else {
      counter.hidden = true;
      var iframe = embed.cloneNode(false);
      stage.appendChild(iframe);
    }
    dlg.querySelector('[data-reader-close]').onclick = function () { dlg.close(); };
    dlg.addEventListener('close', function () {
      window.removeEventListener('resize', transform);
      dlg.remove();
      locked.remove('night-reader-open');
      if (origin.isConnected) origin.focus({ preventScroll: true });
      window.scrollTo({ left: xBefore, top: yBefore, behavior: 'instant' });
    });
    document.body.appendChild(dlg);
    locked.add('night-reader-open');
    dlg.showModal();
    if (img) { show(0); window.addEventListener('resize', transform); }
  }

  function nightFileSplit(label, url, aid, parts) {
    var pick = Number(S.nightSplit);
    if (!(pick >= 0 && pick < parts.length)) pick = 0;
    var p = parts[pick], count = p.to - p.from + 1;
    return '<div class="night-block"' + (aid || '') + '><div class="night-block-head"><b>' + esc(label) +
      ' <span class="night-count">— ' + count + ' صفحة</span></b></div>' +
      '<div class="chips night-extras">' + parts.map(function (e, i) {
        return '<button class="chip" data-nsplit="' + i + '" aria-pressed="' + (i === pick) + '">' + esc(e.label) + '</button>';
      }).join('') + '</div>' +
      pagesWrapRange(p.base, p.from, p.to) +
      '<a class="btn ghost sm night-open" href="' + esc(url) + '" target="_blank" rel="noopener">افتح في تاب</a></div>';
  }

  function nightFile(label, url, note, anchor) {
    var id = driveIdOf(url);
    var aid = anchor ? ' id="' + esc(anchor) + '"' : '';
    var split = !/\/folders\//.test(String(url || '')) && pdfSplitFor(url);
    if (split) return nightFileSplit(label, url, aid, split);
    var local = (id && NIGHT_PAGES[id]) || (!/\/folders\//.test(String(url || '')) && pdfPagesFor(url));
    if (local) {
      return '<div class="night-block"' + aid + '><div class="night-block-head"><b>' + esc(label) +
        ' <span class="night-count">— ' + local[1] + ' صفحة</span></b></div>' +
        pagesWrap(local[0], local[1]) +
        '<a class="btn ghost sm night-open" href="' + esc(url) + '" target="_blank" rel="noopener">افتح في تاب</a></div>';
    }
    if (id) {
      return '<div class="night-block"' + aid + '><div class="night-block-head"><b>' + esc(label) + '</b>' +
        '<a class="btn ghost sm" href="' + esc(url) + '" target="_blank" rel="noopener">افتح في تاب</a></div>' +
        '<div class="night-viewer-wrap">' + driveFrame(id, label) + expandFileButton() + '</div></div>';
    }
    if (String(url || '').trim()) {
      var isFolder = /\/folders\//.test(String(url));
      return nightCard(label, url, note, isFolder ? 'افتح الفولدر' : 'افتح في تاب');
    }
    return '';
  }

  /* a set of real files (past papers, practice): chips + the chosen one inside the
     page. Nothing at all is drawn when the set is empty. */
  function isVideoFile(u) { return /\.(mp4|webm|m4v|mov)(\?|#|$)/i.test(String(u || '')); }
  function fileVideo(u, title) {
    /* a video with no poster is a black rectangle until it loads, so the row can carry
       one in its own link: ...mp4#poster=<image url> */
    var ep = extParts(u);
    return '<div class="night-embed night-player-shell"><video controls preload="metadata" playsinline' +
      (ep.poster ? ' poster="' + esc(ep.poster) + '"' : '') +
      ' style="width:100%;height:100%;background:#000" title="' +
      esc(title) + '"><source src="' + esc(ep.src) + '"></video>' + videoExpandButton() + '</div>';
  }

  /* ---------- one video out of many parts ----------
     A finished review can be stored as transport parts. The student must never see
     parts: one play button, one bar across the whole thing, auto-advance, and a
     click anywhere on the bar seeks to that point even across a part boundary. */
  function seqTotal(parts) {
    return (parts || []).reduce(function (a, p) { return a + (Number(p.dur) || 0); }, 0);
  }
  function fmtClock(sec) {
    var t = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), ss = t % 60;
    return (h ? h + ':' : '') + (m < 10 && h ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss;
  }
  /* One row per viewing, written when playback starts and updated when he pauses or
     leaves. Never on a timer. Failure is silent: a play that cannot be recorded must
     not stop the video. */
  function startPlay(meta) {
    if (!meta || !S.session || !S.session.user) return null;
    var row = {
      user_id: S.session.user.id,
      kind: meta.kind || 'review',
      ref_id: meta.ref_id || null,
      subject_key: meta.subject_key || null,
      part: 0,
      position_seconds: 0
    };
    /* a lecture is not a video request, so it names its file instead of a request row */
    if (meta.file_id) row.file_id = meta.file_id;
    try {
      sb.from('plays').insert([row]).select('id').then(function (r) {
        var id = r && r.data && r.data[0] && r.data[0].id;
        if (id) PLAY_ROWS[meta.key] = id;
      }, function () {});
    } catch (e) {}
    return null;
  }
  var PLAY_ROWS = {};
  function savePlay(meta, part, seconds) {
    var id = PLAY_ROWS[meta.key];
    if (!id) return;
    try {
      sb.from('plays').update({ part: part || 0, position_seconds: Math.max(0, Math.round(seconds || 0)), updated_at: new Date().toISOString() }).eq('id', id).then(function () {}, function () {});
    } catch (e) {}
  }

  /* Playback speed. The choice lasts for the visit (sessionStorage), not forever,
     and it is re-applied to the video element on every part change: a new source
     resets playbackRate, so the rate has to be set again after each load. */
  var SEQ_RATES = [1, 1.25, 1.5, 2];
  function rateGet() {
    try {
      var r = Number(window.sessionStorage.getItem('yn.rate'));
      return SEQ_RATES.indexOf(r) >= 0 ? r : 1;
    } catch (e) { return 1; }
  }
  function rateSet(r) {
    try { window.sessionStorage.setItem('yn.rate', String(r)); } catch (e) {}
  }
  function rateApply(v, r) {
    try { v.defaultPlaybackRate = r; v.playbackRate = r; } catch (e) {}
  }

  /* Quality. A part may carry a lighter copy of the same file in `light`; when it
     does, the player offers «عادي» / «أخف» and the choice lasts the visit like the
     speed does. Where a part has no light copy the control is not shown at all, so a
     missing file simply falls back to the normal one. */
  function qGet() {
    try { return window.sessionStorage.getItem('yn.q') === 'light' ? 'light' : 'normal'; } catch (e) { return 'normal'; }
  }
  function qSet(q) {
    try { window.sessionStorage.setItem('yn.q', q === 'light' ? 'light' : 'normal'); } catch (e) {}
  }
  function hasLight(parts) {
    for (var i = 0; i < (parts || []).length; i++) if (parts[i] && parts[i].light) return true;
    return false;
  }
  function partSrc(p, quality) {
    if (!p) return '';
    /* the link may carry #poster= / #light= / #chapters=; the video itself must be the
       plain file, and a light copy given in the link counts as the light copy */
    var ep = extParts(p.url || p.src || '');
    var light = p.light || ep.light;
    return (quality === 'light' && light) ? light : ep.src;
  }

  function seqPlayerHTML(parts, title, key) {
    var k = key || 'one';
    var total = seqTotal(parts);
    /* a part can carry its poster (or its light copy) either as its own field or in its
       link as #poster=/ #light=, and a row written by hand usually uses the link */
    var head = parts[0] || {};
    var headEp = extParts(head.url || head.src || '');
    var headPoster = head.poster || headEp.poster || '';
    return '<div class="seq night-player-shell" data-seq="' + k + '">' +
      '<video id="seq-video-' + k + '" class="seq-video" playsinline preload="metadata" title="' + esc(title) + '"' +
        ' src="' + esc(partSrc(parts[0], qGet())) + '"' +
        (headPoster ? ' poster="' + esc(headPoster) + '"' : '') + '></video>' +
      '<div class="seq-bar">' +
        '<button class="btn primary sm seq-play" id="seq-play-' + k + '" aria-label="تشغيل">▶</button>' +
        '<input class="seq-seek" id="seq-seek-' + k + '" type="range" min="0" max="' + Math.round(total) + '" value="0" step="1" aria-label="مقدّم الفيديو">' +
        '<select class="seq-rate" id="seq-rate-' + k + '" aria-label="سرعة التشغيل">' +
          SEQ_RATES.map(function (r) { return '<option value="' + r + '">' + r + '×</option>'; }).join('') +
        '</select>' +
        (hasLight(parts)
          ? '<select class="seq-rate seq-q" id="seq-q-' + k + '" aria-label="جودة الفيديو">' +
              '<option value="normal">عادي</option><option value="light">أخف</option>' +
            '</select>'
          : '') +
        '<span class="seq-time" dir="ltr" id="seq-time-' + k + '">0:00 / ' + fmtClock(total) + '</span>' +
        '<a class="seq-dl" id="seq-dl-' + k + '" href="' + esc(partSrc(parts[0], qGet())) + '" target="_blank" rel="noopener" download aria-label="تنزيل الفيديو" title="تنزيل الفيديو">↓ تنزيل</a>' +
      '</div>' + videoExpandButton() +
      (chaptersOf(parts).length ? '<div class="chips seq-chapters" data-for="' + k + '">' + chaptersOf(parts).map(function (c, i) {
        return '<button type="button" class="chip seq-chap" data-chap="' + c.t + '" aria-pressed="false">' +
          '<span class="ct" dir="ltr">' + fmtClock(c.t) + '</span> ' + esc(c.title || ('الجزء ' + (i + 1))) + '</button>';
      }).join('') + '</div>' : '') +
      '</div>';
  }
  function wireSeqPlayer(parts, key, meta) {
    var k = key || 'one';
    var m = meta || null;
    if (m) m.key = k;
    var v = document.getElementById('seq-video-' + k);
    var btn = document.getElementById('seq-play-' + k);
    var seek = document.getElementById('seq-seek-' + k);
    var lbl = document.getElementById('seq-time-' + k);
    var rateSel = document.getElementById('seq-rate-' + k);
    var qSel = document.getElementById('seq-q-' + k);
    if (!v || !btn || !seek || !lbl) return;
    var rate = rateGet();
    if (rateSel) {
      rateSel.value = String(rate);
      rateSel.onchange = function () {
        var r = Number(rateSel.value) || 1;
        if (SEQ_RATES.indexOf(r) < 0) r = 1;
        rate = r; rateSet(r); rateApply(v, r);
        /* another player on the same page follows the same choice */
        var all = document.querySelectorAll('.seq-rate');
        for (var j = 0; j < all.length; j++) if (all[j] !== rateSel) all[j].value = String(r);
      };
    }
    rateApply(v, rate);
    var total = seqTotal(parts);
    var quality = qGet();
    var i = 0, offset = 0, ready = false;
    // Six hours covers a full watch with pauses; re-signed if it runs low.
    var TTL = 21600, FRESH = 900;
    function signOne(p) {
      if (!p.path) return Promise.resolve(p);
      return sb.storage.from('library').createSignedUrl(p.path, TTL).then(function (r) {
        if (r && r.data && r.data.signedUrl) {
          p.url = r.data.signedUrl;
          p.exp = Date.now() + (TTL - FRESH) * 1000;
        }
        return p;
      }, function () { return p; });
    }
    function ensure(idx) {
      var p = parts[idx];
      if (!p) return Promise.resolve(null);
      if (p.path && (!p.url || (p.exp && Date.now() > p.exp))) return signOne(p);
      return Promise.resolve(p);
    }
    function paint() {
      var g = offset + (v.currentTime || 0);
      /* a single-file video has no duration in the data, and its metadata can land
         before this code runs, so the length is read here on every paint */
      if (!total && v.duration) { total = v.duration; seek.max = String(Math.round(total)); }
      var tot = total || 0;
      if (document.activeElement !== seek) seek.value = String(Math.round(g));
      lbl.textContent = fmtClock(g) + ' / ' + fmtClock(tot);
      btn.textContent = v.paused ? '▶' : '❚❚';
    }
    function load(idx, at, play) {
      ensure(idx).then(function (p) {
        if (!p || !p.url) { lbl.textContent = 'الفيديو مش متاح دلوقتي'; return; }
        i = idx;
        offset = parts.slice(0, idx).reduce(function (a, q) { return a + (Number(q.dur) || 0); }, 0);
        v.src = partSrc(p, quality);
        var dl = document.getElementById('seq-dl-' + k);
        if (dl) dl.href = partSrc(p, quality);
        rateApply(v, rateGet());
        v.addEventListener('loadedmetadata', function once() {
          v.removeEventListener('loadedmetadata', once);
          rateApply(v, rateGet());
          if (at > 0) v.currentTime = Math.min(at, (v.duration || parts[idx].dur) - 0.2);
          /* a single-file video carries no duration in the data, so the element's own
             duration is the timeline: the bar has to span the whole three hours */
          if (!total && v.duration) { total = v.duration; seek.max = String(Math.round(total)); }
          if (play) v.play();
          paint();
        });
        ready = true;
        paint();
      });
    }
    if (qSel) {
      qSel.value = quality;
      qSel.onchange = function () {
        var next = qSel.value === 'light' ? 'light' : 'normal';
        if (next === quality) return;
        var at = v.currentTime || 0, wasPlaying = !v.paused;
        quality = next; qSet(next);
        load(i, at, wasPlaying);
        paint();
      };
    }
    v.addEventListener('timeupdate', paint);
    /* the length can arrive after the player is wired: repaint when it does */
    v.addEventListener('loadedmetadata', paint);
    v.addEventListener('durationchange', paint);
    v.addEventListener('play', function () {
      rateApply(v, rateGet());
      paint();
      if (m && !PLAY_ROWS[k]) startPlay(m);
    });
    v.addEventListener('pause', function () { if (m) savePlay(m, i, v.currentTime); });
    v.addEventListener('ended', function () { if (m) savePlay(m, i, v.currentTime); });
    v.addEventListener('pause', paint);
    v.addEventListener('ended', function () {
      if (i < parts.length - 1) load(i + 1, 0, true);
      else paint();
    });
    btn.onclick = function () { if (v.paused) v.play(); else v.pause(); };
    seek.oninput = function () {
      var t = Number(seek.value) || 0, acc = 0, idx = 0;
      for (var k = 0; k < parts.length; k++) {
        var dd = Number(parts[k].dur) || 0;
        if (t < acc + dd) { idx = k; break; }
        acc += dd; idx = k;
      }
      load(idx, t - acc, !v.paused);
      lbl.textContent = fmtClock(t) + ' / ' + fmtClock(total);
      lbl.setAttribute('dir', 'ltr');
    };
    /* the chapter strip: a click seeks, and the chapter being played is marked */
    var chaps = chaptersOf(parts);
    if (chaps.length) {
      var strip = document.querySelector('.seq-chapters[data-for="' + k + '"]');
      if (strip) {
        var chapBtns = strip.querySelectorAll('[data-chap]');
        var mark = function () {
          var t2 = offset + (v.currentTime || 0), at2 = -1;
          for (var q2 = 0; q2 < chaps.length; q2++) if (t2 + 0.4 >= chaps[q2].t) at2 = q2;
          for (var b2 = 0; b2 < chapBtns.length; b2++) chapBtns[b2].setAttribute('aria-pressed', b2 === at2 ? 'true' : 'false');
        };
        for (var c2 = 0; c2 < chapBtns.length; c2++) {
          chapBtns[c2].onclick = function () {
            var t3 = Number(this.getAttribute('data-chap')) || 0;
            var acc3 = 0, idx3 = 0;
            for (var q3 = 0; q3 < parts.length; q3++) {
              var dd3 = Number(parts[q3].dur) || 0;
              if (t3 < acc3 + dd3) { idx3 = q3; break; }
              acc3 += dd3; idx3 = q3;
            }
            load(idx3, t3 - acc3, !v.paused);
            mark();
          };
        }
        v.addEventListener('timeupdate', mark);
        mark();
      }
    }
    // Warm the first part so the play button works without a second click.
    ensure(0).then(function (p) {
      if (p && p.url && !v.getAttribute('src')) v.src = p.url;
      paint();
    });
  }

  function nightSet(label, items, key, picked) {
    var list = items || [];
    if (!list.length) return '';
    var pick = String(picked || '');
    var chosen = list.filter(function (e, i) { return String(i) === pick; })[0] || list[0];
    var cid = driveIdOf(chosen.url);
    var isFolder = /\/folders\//.test(String(chosen.url || ''));
    var chosenPages = (!cid && !isFolder) ? pdfPagesFor(chosen.url) : null;
    /* a set video that carries chapters has to go through the sequential player: that is
       the only player on the page that draws the chapter strip, so a bank video with
       nine sections would otherwise play as a plain rectangle with no way to jump */
    var setChapters = isVideoFile(chosen.url)
      ? ((chosen.chapters && chosen.chapters.length) ? chosen.chapters : parseChapters(extParts(chosen.url).chapters))
      : [];
    var body = (cid && !isFolder) ? '<div class="night-viewer-wrap">' + driveFrame(cid, chosen.label) + expandFileButton() + '</div>'
      : (chosenPages ? pagesWrap(chosenPages[0], chosenPages[1])
      : (ytId(chosen.url) ? ytFrame(chosen.url, chosen.label)
      : (isVideoFile(chosen.url)
          ? (setChapters.length
              ? seqPlayerHTML([{ url: chosen.url, dur: chosen.dur, poster: chosen.poster, light: chosen.light, chapters: setChapters }], chosen.label || label, key)
              : fileVideo(chosen.url, chosen.label))
          : nightCard('', chosen.url, '', 'افتح'))));
    return '<div class="night-block"' + (key === 'past' ? ' id="blk-exams"' : (key === 'prac' ? ' id="blk-prac"' : (key === 'banksol' ? ' id="blk-banksol"' : ''))) + '><div class="night-block-head"><b>' + esc(label) + '</b>' +
      (String(chosen.url || '').trim() ? '<a class="btn ghost sm night-open" href="' + esc(chosen.url) + '" target="_blank" rel="noopener">افتح في تاب</a>' : '') + '</div>' +
      (list.length > 1 ? '<div class="chips night-extras">' + list.map(function (e, i) {
        return '<button class="chip" data-nset="' + key + '" data-nidx="' + i + '" aria-pressed="' +
          (e === chosen) + '">' + esc(e.label) + '</button>';
      }).join('') + '</div>' : '') +
      body + '</div>';
  }

  /* a jump bar so a long subject never has to be scrolled through to reach a video */
  function jumpBar(cur, ytVid, revParts) {
    var items = [];
    if (ytVid) items.push(['blk-yt', 'الشرح']);
    if ((revParts || []).length) items.push(['blk-rev', 'مراجعة شاملة']);
    if (String(cur.summary_url || '').trim()) items.push(['blk-sum', 'الملخص']);
    var qid = driveIdOf(cur.questions_url);
    var bankName = 'بنك الأسئلة الأساسي', newBankName = 'بنك أسئلة إضافي';
    if (qid && cur.bank_url && NIGHT_PAGES[qid]) bankName += ' · ' + NIGHT_PAGES[qid][1] + ' صفحة';
    var bid = driveIdOf(cur.bank_url);
    if (qid && NIGHT_PAGES[bid]) newBankName += ' · ' + NIGHT_PAGES[bid][1] + ' صفحة';
    if (qid) items.push(['blk-q', bankName]);
    if (cur.bank_url) items.push(['blk-bank', newBankName]);
    if ((cur.bank_solutions_parts || []).length) items.push(['blk-banksol', 'حل البنك']);
    if ((cur.past_exams || []).length) items.push(['blk-exams', 'امتحانات']);
    if ((cur.solution_parts || []).length || String(cur.solution_url || '').trim()) items.push(['blk-sol', 'فيديو الحل']);
    if (cur.notebooklm_url) items.push(['blk-nb', 'النوتبوك']);
    if (items.length < 2) return '';
    return '<div class="chips jump-bar">' + items.map(function (it) {
      return '<button class="chip jump-chip" type="button" data-jump="' + it[0] + '">' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }

  function nightsHTML() {
    var head = '<div class="lib-head"><button class="btn ghost back-btn" id="nights-back">→ رجوع</button><h1>ليالي الامتحان</h1></div>';
    if (S.nights === null) return '<main class="wrap nights-page">' + head + '<div class="loader" style="min-height:40vh"><div class="spin"></div></div></main>';
    var rows = nightsRows();
    if (!rows.length) {
      return '<main class="wrap nights-page">' + head + '<div class="empty"><p>' +
        (S.nightsErr ? 'مش قادر أجيب بيانات الصفحة دلوقتي.' : 'الصفحة لسه بتتجهز.') + '</p></div></main>';
    }
    var key = S.nightSubject || rows[0].subject_key;
    var cur = rows.filter(function (r) { return r.subject_key === key; })[0] || rows[0];
    /* second year reads in English here too; year one keeps its Arabic name */
    var name = String(cur.academic_year) === '2' ? subjLabel(cur.subject_ar || cur.subject_key) : (cur.subject_ar || cur.subject_key);
    var revDrive = driveIdOf(cur.youtube_url);

    /* ١) فيديو ملخص شرح المادة، وبعده المراجعة الشاملة لو موجودة */
    var revParts = cur.review_parts || [];
    var ytVid = ytId(cur.youtube_url);
    var ytBlock = cur.youtube_url
      ? (ytVid ? '<div class="night-block" id="blk-yt"><div class="night-block-head"><b>فيديو ملخص شرح المادة</b></div>' +
            ytFacade(cur.subject_key, ytVid, 'شرح ' + name) + '</div>'
        : (revDrive ? '<div class="night-block"><div class="night-block-head"><b>فيديو ملخص شرح المادة</b></div>' +
            driveFrame(revDrive, 'شرح ' + name, true) + '</div>' : ''))
      : '';
    var reviewBlock = revParts.length
      ? '<div class="night-block" id="blk-rev"><div class="night-block-head"><b>مراجعة شاملة</b></div><div class="night-video">' +
        seqPlayerHTML(revParts, 'مراجعة شاملة · ' + name, 'rev') + '</div></div>'
      : '';

    /* فيديو الحل: يوتيوب، وإلا درايف، وإلا سطر قصير */
    var solId = ytId(cur.solution_url);
    var solDrive = driveIdOf(cur.solution_url);
    var seqParts = cur.solution_parts || [];
    /* what the solutions block is called comes from the row: Foundations' video is the
       mock exam, and calling it «امتحانات السنين السابقة» made the label lie */
    var solLabel = String(((cur.solution_parts || [])[0] || {}).label || '').trim() || 'فيديو حل امتحانات السنين السابقة';
    var sol = seqParts.length ? seqPlayerHTML(seqParts, 'حل الأسئلة · ' + name, 'sol')
      : (solId ? ytFrame(cur.solution_url, 'حل الأسئلة · ' + name)
      : (solDrive ? driveFrame(solDrive, 'حل الأسئلة · ' + name, true)
      : (isVideoFile(cur.solution_url) ? fileVideo(cur.solution_url, 'حل الأسئلة · ' + name) : '')));

    var extras = cur.extras || [];
    var pick = String(S.nightExtra || '');
    var chosen = extras.filter(function (e, i) { return String(i) === pick; })[0] || null;
    var extrasHTML = extras.length
      ? '<div class="night-block" id="blk-extra"><div class="night-block-head"><b>شرح المحاضرات</b></div>' +
        '<div class="chips night-extras">' + extras.map(function (e, i) {
          return '<button class="chip" data-nextra="' + i + '" aria-pressed="' + (String(i) === pick) + '">' + esc(e.label) + '</button>';
        }).join('') + '</div>' +
        driveFrame((chosen || extras[0]).drive_id, (chosen || extras[0]).label) + '</div>'
      : '';

    return '<main class="wrap nights-page">' + head +
      '<p class="hint" style="margin:0 0 .7rem">مراجعة الفيديو والملخص وبنك الأسئلة وفيديو الحل لكل مادة، في مكان واحد.</p>' +
      adminYearBar() +
      '<div class="chips subj-grid" style="margin-bottom:.9rem">' + rows.map(function (r) {
        /* second year is shown in English, year one in Arabic exactly as before */
        var lbl = String(r.academic_year) === '2' ? subjLabel(r.subject_ar || r.subject_key) : (r.subject_ar || r.subject_key);
        return '<button class="chip sub-chip" data-nsub="' + esc(r.subject_key) + '" aria-pressed="' + (r.subject_key === cur.subject_key) + '">' +
          '<span>' + esc(lbl) + '</span></button>';
      }).join('') + '</div>' +
      '<section class="night-set">' +
        jumpBar(cur, ytVid, revParts) +
        '<div class="night-head"><h2>' + esc(name) + '</h2>' +
          (cur.folder_url ? '<a class="btn ghost sm" href="' + esc(cur.folder_url) + '" target="_blank" rel="noopener">افتح الفولدر</a>' : '') + '</div>' +
        ytBlock +
        reviewBlock +
        nightFile('الملخص', cur.summary_url, 'ملف الملخص لسه مش متاح.', 'blk-sum') +
        nightFile('بنك الأسئلة الأساسي', cur.questions_url, 'ملف الأسئلة لسه مش متاح.', 'blk-q') +
        (cur.bank_url ? nightFile('بنك أسئلة إضافي', cur.bank_url, '', 'blk-bank') : '') +
        (isVideoFile(cur.bank_solutions_url)
          ? '<div class="night-block" id="blk-banksol"><div class="night-block-head"><b>فيديو حل بنك الأسئلة</b></div>' +
            fileVideo(cur.bank_solutions_url, 'فيديو حل بنك الأسئلة · ' + name) + '</div>'
          : (cur.bank_solutions_url ? nightFile('حل بنك الأسئلة', cur.bank_solutions_url, '', 'blk-banksol') : '')) +
        nightSet('حل بنك الأسئلة', cur.bank_solutions_parts, 'banksol', S.nightBanksol) +
        nightSet('امتحانات سابقة', cur.past_exams, 'past', S.nightPast) +
        (sol ? '<div class="night-block" id="blk-sol"><div class="night-block-head"><b>' + esc(solLabel) + '</b></div>' + sol +
               ((cur.solution_parts || []).length && String(cur.solution_url || '').trim()
                 ? nightCard('', cur.solution_url, '', 'افتح') : '') + '</div>'
             : (String(cur.solution_url || '').trim() && !(cur.solution_parts || []).length
                ? '<div class="night-block"><div class="night-block-head"><b>' + esc(solLabel) + '</b></div>' + nightCard('', cur.solution_url, '', 'افتح في تاب') + '</div>'
                : '')) +
        extrasHTML +
        nightSet('تدريب', cur.practice, 'prac', S.nightPrac) +
        (cur.notebooklm_url
          ? '<div class="night-block" id="blk-nb"><div class="night-block-head"><b>NotebookLM</b></div>' +
            nightCard('', cur.notebooklm_url, '', 'افتح NotebookLM') +
            '<p class="hint" style="margin:.35rem 0 0">بيفتح بحساب جوجل.</p></div>'
          : '') +
      '</section></main>';
  }

  /* إعلان الموقع: ميزة تسريع الفيديو، بفضل صاحب الاقتراح. بيتشال لما يقفله الطالب
     ومش بيرجع تاني لنفس الحساب على الجهاز ده. */
  /* ---------- طلب فيديو خلص ----------
     بيظهر لصاحب الطلب بس (الطلبات بتتجاب بـ user_id)، مرة واحدة، وبيوديه على الفيديو
     بتاعه في «حسابي». مش إعلان عام: مفيش هنا أي حاجة بتتقري لطالب تاني. */
  var VREQ_DONE_KEY = 'yn.vreq.done.v1';
  function vreqDoneSeen(id) {
    try { return localStorage.getItem(VREQ_DONE_KEY + '.' + String(id)) === '1'; } catch (e) { return true; }
  }
  function vreqDoneDismiss(id) {
    try { localStorage.setItem(VREQ_DONE_KEY + '.' + String(id), '1'); } catch (e) {}
  }
  /* when the request was finished, read in Cairo rather than in the browser's zone */
  function vreqDoneWhen(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      var day = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'numeric', year: 'numeric' }).format(d);
      var time = new Intl.DateTimeFormat('ar-EG', { timeZone: 'Africa/Cairo', hour: 'numeric', minute: '2-digit' }).format(d);
      return 'اتنفّذ في ' + day + ' الساعة ' + time;
    } catch (e) { return ''; }
  }
  function vreqDoneRow() {
    var mine = (S.vreq && S.vreq.mine) || [];
    for (var i = 0; i < mine.length; i++) {
      var r = mine[i];
      if (String(r.status || '') !== 'done' || vreqDoneSeen(r.id)) continue;
      if (vreqParts(r).length || String(r.video_url || '').trim()) return r;
    }
    return null;
  }
  /* the sentence: what was made, then who asked for it. A request that carries its own
     video_title is described by it; otherwise the subject and the lecture build the line. */
  function vreqDoneWhat(r) {
    var what = String(r.video_title || '').trim();
    if (what) return what;
    var subj = subjLabel(r.subject || '');
    var lec = String(r.lectures || '').trim();
    if (lec && /^[\d\u0660-\u0669]+$/.test(lec)) lec = 'محاضرة ' + lec;
    return 'فيديو' + (subj ? ' في ' + subj : '') + (lec ? ' — ' + lec : '');
  }
  function vreqDoneHTML(r) {
    var who = (S.profile && S.profile.display_name) ? String(S.profile.display_name) : '';
    return '<div class="wrap"><div class="announce" role="status">' +
      '<p>تم عمل ' + esc(vreqDoneWhat(r)) + (who ? '، بناءً على طلب <b>' + esc(who) + '</b>' : '') + '</p>' +
      '<span class="announce-btns">' +
        '<button class="btn primary sm" id="vreq-watch" data-req="' + esc(r.id) + '">شوف الفيديو</button>' +
        '<button class="btn ghost sm announce-x" id="vreq-x" data-req="' + esc(r.id) + '" aria-label="إغلاق" title="إغلاق">✕</button>' +
      '</span></div></div>';
  }

  var ANN_KEY = 'yn.ann.speed.v1';
  var ANN_SEEK_KEY = 'yn.ann.seek.v1';
  function annFlag(key, set) {
    try {
      var uid = (S.session && S.session.user && S.session.user.id) || '';
      if (set) window.localStorage.setItem(key + '.' + uid, '1');
      else return !!window.localStorage.getItem(key + '.' + uid);
    } catch (e) { return set ? undefined : false; }
  }
  function annSeen() { return annFlag(ANN_KEY, false); }
  function annDismiss() { annFlag(ANN_KEY, true); }
  function annSeekSeen() { return annFlag(ANN_SEEK_KEY, false); }
  function annSeekDismiss() { annFlag(ANN_SEEK_KEY, true); }
  /* واحد في المرة: أول إعلان لسه مااتقفلش بياخد المكان، ولما يتقفل بييجي اللي بعده.
     كل إعلان بيتقفل لوحده لنفس الحساب على الجهاز ده. */
  function announceHTML() {
    if (!annSeen()) {
      return '<div class="wrap"><div class="announce" role="status">' +
        '<p>تم إضافة ميزة تسريع الفيديو بناءً على اقتراح <b>basmalaaaehaab</b></p>' +
        '<span class="announce-btns">' +
          '<button class="btn ghost sm" id="ann-sugg">اقترح المزيد</button>' +
          '<button class="btn ghost sm announce-x" id="ann-x" aria-label="إغلاق الإعلان" title="إغلاق">✕</button>' +
        '</span></div></div>';
    }
    if (!annSeekSeen()) {
      return '<div class="wrap"><div class="announce" role="status">' +
        '<p>تم إضافة زرار −١٠ / +١٠ ثواني لكل فيديو، بناءً على اقتراح <b>sosasesraa</b></p>' +
        '<span class="announce-btns">' +
          '<button class="btn ghost sm" id="ann-seek-go">اقترح المزيد</button>' +
          '<button class="btn ghost sm announce-x" id="ann-seek-x" aria-label="إغلاق الإعلان" title="إغلاق">✕</button>' +
        '</span></div></div>';
    }
    return '';
  }

  function nightNoticeHTML() {
    return '<div class="night-notice" role="dialog" aria-modal="true" aria-label="مراجعات ليالي الامتحان">' +
      '<div class="card"><p class="eyebrow">يلا نذاكر</p>' +
      '<h2 style="margin:.2rem 0 .5rem">مراجعات ليالي الامتحان نزلت</h2>' +
      '<p class="hint">مراجعة فيديو وملخص وبنك أسئلة وفيديو حل لكل مادة، مجمّعين في صفحة واحدة.</p>' +
      '<p class="hint">وكمان جدول امتحانات الترم الأول نزل: كل امتحان بيومه ولجنته وقاعته، في صفحة واحدة.</p>' +
      '<div class="actions"><button class="btn primary" id="night-go">افتح ليالي الامتحان</button>' +
      '<a class="btn primary" id="exams-go" href="./exams.html?y=' + myYear() + '">افتح جدول الامتحانات</a>' +
      '<button class="btn ghost" id="night-skip">بعدين</button></div></div></div>';
  }

  /* التابات: المكتبة، ليالي الامتحان، الاقتراحات — في نفس الصف في كل صفحة */
  function navBar() {
    var items = [['library', 'المكتبة'], ['nights', 'ليالي الامتحان'], ['exams', 'جدول الامتحانات'], ['sugg', 'الاقتراحات']];
    return '<div class="wrap sitenav" role="tablist">' + items.map(function (it) {
      var on = S.view === it[0];
      if (it[0] === 'exams') {
        return '<a class="chip nav-chip" href="./exams.html?y=' + myYear() + '" role="tab">' + esc(it[1]) + '</a>';
      }
      return '<button class="chip nav-chip" data-nav="' + it[0] + '" role="tab" aria-selected="' + on + '" aria-pressed="' + on + '">' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }

  function wireNightVideoButtons() {
    document.querySelectorAll('[data-video-expand]').forEach(function (button) {
      button.onclick = function () {
        var player = button.closest('.night-player-shell');
        var full = document.fullscreenElement || document.webkitFullscreenElement;
        if (full === player) {
          var exit = document.exitFullscreen || document.webkitExitFullscreen;
          if (exit) exit.call(document);
          return;
        }
        var request = player.requestFullscreen || player.webkitRequestFullscreen;
        if (!request) return;
        var x = scrollX, y = scrollY, entered = false;
        function cleanup() {
          document.removeEventListener('fullscreenchange', changed);
          document.removeEventListener('webkitfullscreenchange', changed);
        }
        function changed() {
          var current = document.fullscreenElement || document.webkitFullscreenElement;
          if (current === player) {
            entered = true;
            button.setAttribute('aria-label', 'تصغير الفيديو');
            button.title = 'تصغير الفيديو';
          } else if (entered) {
            cleanup();
            button.setAttribute('aria-label', 'تكبير الفيديو');
            button.title = 'تكبير الفيديو';
            if (button.isConnected) button.focus({ preventScroll: true });
            requestAnimationFrame(function () { window.scrollTo({ left: x, top: y, behavior: 'instant' }); });
          }
        }
        document.addEventListener('fullscreenchange', changed);
        document.addEventListener('webkitfullscreenchange', changed);
        try {
          var pending = request.call(player);
          if (pending && pending.catch) pending.catch(cleanup);
        } catch (e) { cleanup(); }
      };
    });
  }
  function wireNightLoading() {
    document.querySelectorAll('.night-page-loading').forEach(function (status) {
      var first = status.parentNode.querySelector('.night-pages img');
      function loaded() { status.hidden = true; }
      function failed() {
        status.classList.add('is-error');
        status.lastElementChild.textContent = 'الصفحة محمّلتش. افتح الملف في تاب.';
      }
      if (first.complete) { if (first.naturalWidth) loaded(); else failed(); }
      else {
        first.addEventListener('load', loaded, { once: true });
        first.addEventListener('error', failed, { once: true });
      }
    });
  }

  function wireNights() {
    wireNightVideoButtons();
    wireNightLoading();
    document.querySelectorAll('[data-night-expand]').forEach(function (b) {
      b.onclick = function () { openNightReader(b); };
    });
    document.querySelectorAll('[data-nav]').forEach(function (b) {
      b.onclick = function () { S.view = b.getAttribute('data-nav'); render(); };
    });
    var nb = document.getElementById('nights-back');
    if (nb) nb.onclick = function () { S.view = 'home'; render(); };
    var on = document.getElementById('open-nights');
    if (on) on.onclick = function () { S.view = 'nights'; render(); };
    document.querySelectorAll('[data-nsub]').forEach(function (b) {
      b.onclick = function () { S.nightSubject = b.getAttribute('data-nsub'); S.nightExtra = ''; S.nightPast = ''; S.nightPrac = ''; S.nightBanksol = ''; S.nightSplit = ''; render(); };
    });
    document.querySelectorAll('[data-jump]').forEach(function (b) {
      b.onclick = function () {
        var t = document.getElementById(b.getAttribute('data-jump'));
        if (!t) return;
        var header = document.querySelector('header.top');
        var page = t.closest('.nights-page');
        // The extra pixel keeps fractional scroll rounding from clipping the heading.
        if (header && page) page.style.setProperty('--night-jump-offset', (Math.ceil(header.getBoundingClientRect().height) + 1) + 'px');
        t.scrollIntoView({ block: 'start', behavior: 'smooth' });
      };
    });
    document.querySelectorAll('.night-facade[data-yt]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-yt');
        var t = b.getAttribute('data-yttitle') || '';
        var shell = b.closest('.night-player-shell');
        var box = document.createElement('div');
        box.innerHTML = ytFrame('https://www.youtube.com/watch?v=' + id, t);
        shell.classList.add('night-ratio');
        b.replaceWith(box.querySelector('iframe'));
      };
    });
    document.querySelectorAll('[data-nextra]').forEach(function (b) {
      b.onclick = function () {
        var i = b.getAttribute('data-nextra');
        S.nightExtra = (S.nightExtra === i) ? '' : i; render();
      };
    });
    document.querySelectorAll('[data-nsplit]').forEach(function (b) {
    b.onclick = function () {
      S.nightSplit = String(Number(b.getAttribute('data-nsplit')) || 0);
      render();
    };
  });
  document.querySelectorAll('[data-nset]').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-nset'), i = b.getAttribute('data-nidx');
        if (k === 'past') S.nightPast = (S.nightPast === i) ? '' : i;
        else if (k === 'banksol') S.nightBanksol = (S.nightBanksol === i) ? '' : i;
        else S.nightPrac = (S.nightPrac === i) ? '' : i;
        render();
      };
    });
    if (document.querySelector('[data-seq]')) {
      var cur0 = (S.nights || []).filter(function (r) { return r.subject_key === (S.nightSubject || ((S.nights || [])[0] || {}).subject_key); })[0];
      if (cur0 && (cur0.review_parts || []).length) wireSeqPlayer(cur0.review_parts, 'rev', { kind: 'review', subject_key: cur0.subject_key });
      if (cur0 && (cur0.solution_parts || []).length) wireSeqPlayer(cur0.solution_parts, 'sol', { kind: 'solution', subject_key: cur0.subject_key });
      if (cur0 && (cur0.bank_solutions_parts || []).length) wireSeqPlayer(cur0.bank_solutions_parts, 'banksol', { kind: 'banksol', subject_key: cur0.subject_key });
    }
    document.querySelectorAll('[data-ayear]').forEach(function (b) {
      b.onclick = function () { S.adminYear = b.getAttribute('data-ayear') || ''; render(); };
    });
    var vw = document.getElementById('vreq-watch');
    if (vw) vw.onclick = function () {
      var rid = vw.getAttribute('data-req') || '';
      if (rid) vreqDoneDismiss(rid);
      S.view = 'account'; render();
      var row = document.getElementById('vr-' + rid);
      if (row) try { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {}
    };
    var vx = document.getElementById('vreq-x');
    if (vx) vx.onclick = function () {
      var rid = vx.getAttribute('data-req') || '';
      if (rid) vreqDoneDismiss(rid);
      render();
    };
    var ng = document.getElementById('night-go');
    if (ng) ng.onclick = function () { nightMarkSeen(); S.nightNotice = false; S.view = 'nights'; render(); };
    var eg = document.getElementById('exams-go');
    if (eg) eg.onclick = function () { nightMarkSeen(); };
    var ns = document.getElementById('night-skip');
    if (ns) ns.onclick = function () { nightMarkSeen(); S.nightNotice = false; render(); };
    /* the modal covers the whole page, so a tap meant for «ليالي الامتحان» used to land
       on it and do nothing. A tap anywhere outside the card now closes it. */
    var nn = document.querySelector('.night-notice');
    if (nn) nn.addEventListener('click', function (ev) {
      if (ev.target === nn) { nightMarkSeen(); S.nightNotice = false; render(); }
    });
  }

  function sessionHTML() {
    var f = lectureById(S.lectureId);
    if (!f) return '<main class="wrap"><div class="empty">اختار محاضرة الأول.</div></main>';
    if (reviewRow(f)) return reviewHTML(f);
    var a = around(f);
    var tabs = [['teach', 'الشرح'], ['summaries', 'الملخصات'], ['file', 'الملف'], ['video', 'الفيديو'], ['quiz', 'الأسئلة']];
    var grp = groupOf(f);
    var parts = grp && grp.files.length > 1 ? '<div class="chips parts-row">' + grp.files.map(function (x) {
      return '<button class="chip part-chip" data-part="' + x.id + '" aria-pressed="' + (x.id === f.id) + '">' +
        esc(partOf(x) ? 'الجزء ' + partOf(x) : x.title) + '</button>';
    }).join('') + '</div>' : '';
    return '<main class="wrap">' +
      '<div class="lib-head"><button class="btn ghost back-btn" id="back">→ رجوع</button><h1>' + esc(f.title) + '</h1>' +
        '<span class="hint">' + esc(f.subject) + ' · ' + esc(kindTag(f)) +
        ((f.category === 'video' || !String(f.storage_path || '').trim()) ? '' : ' <button class="btn ghost sm" id="head-dl" style="margin-inline-start:.5rem">↓ نزّل الملف</button>') + '</span></div>' +
      parts +
      '<div class="session' + ((S.lesson || S.loading === 'teach') ? '' : ' no-rail') + '">' +
        (S.lesson || S.loading === 'teach' ? '<aside class="rail">' +
          '<h3>خطة الشرح</h3>' +
          '<ul class="outline" id="outline">' +
            (S.lesson && S.lesson.sections ? S.lesson.sections.map(function (s, i) {
              /* the model already numbers its headings, so adding our own printed two;
                 the number is isolated LTR so it sits at the start of the line, not after
                 the latin run */
              var head = String(s.heading || '').replace(/^\s*(?:\d+|[\u0660-\u0669]+)\s*[\.\)\-\u2013]\s*/, '');
              return '<li><button data-sec="' + i + '"><span class="olnum" dir="ltr">' + (i + 1) + '.</span> ' +
                '<span dir="auto">' + esc(head) + '</span></button></li>';
            }).join('') : '<li class="hint">' + (S.loading === 'teach' ? 'بجهّز الشرح…' : (S.error ? 'الشرح مش جاهز.' : 'لسه مفيش شرح. اضغط «اشرحلي».')) + '</li>') +
          '</ul>' +
        '</aside>' : '') +
        '<section class="stage">' +
          '<div class="tabs" role="tablist">' + tabs.map(function (t) {
            return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>';
          }).join('') + '</div>' +
          '<div class="pane" id="pane">' + paneHTML(f, a) + '</div>' +
        '</section>' +
      '</div></main>';
  }

  function loaderHTML(step, quiz) {
    if (quiz) {
      return '<div class="loader"><div class="spin"></div><div class="steps">' +
        '<span class="' + (step >= 1 ? 'done' : '') + 'قراءة المحاضرة</span>' +
        '<span class="' + (step >= 2 ? 'done' : '') + 'جمع الأسئلة</span>' +
        '<span class="' + (step >= 3 ? 'done' : '') + 'ترتيب الاختيارات</span></div>' +
        '<div class="hint">بنحضّر الأسئلة من المحاضرة والسكاشن والامتحانات…</div></div>';
    }
    return '<div class="loader"><div class="spin"></div><div class="steps">' +
      '<span class="' + (step >= 1 ? 'done' : '') + 'قراءة المحاضرة</span>' +
      '<span class="' + (step >= 2 ? 'done' : '') + 'ترتيب الأفكار</span>' +
      '<span class="' + (step >= 3 ? 'done' : '') + 'كتابة الشرح</span></div>' +
      '<div class="hint">المحاضرات الكبيرة بتاخد شوية…</div></div>';
  }

  var SUP = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '⁺' };

  function supify(t) {
    return String(t).replace(/\^(-?\d+)/g, function (_, d) {
      return d.split('').map(function (c) { return SUP[c] || c; }).join('');
    }).replace(/\*\*/g, '');
  }

  /* The model still slips into LaTeX for maths. The prompt forbids it, but a student
     must never see $N = \{1, 2, \dots\}$, so the common forms are converted here too. */
  var TEX = [
    [/\\dots/g, '…'], [/\\ldots/g, '…'], [/\\infty/g, '∞'], [/\\pi\b/g, 'π'],
    [/\\to\b/g, '→'], [/\\rightarrow/g, '→'], [/\\leq?\b/g, '≤'], [/\\geq?\b/g, '≥'],
    [/\\neq?\b/g, '≠'], [/\\times/g, '×'], [/\\div/g, '÷'], [/\\pm/g, '±'],
    [/\\cdot/g, '·'], [/\\in\b/g, '∈'], [/\\sum/g, '∑'], [/\\int/g, '∫'],
    [/\\sqrt\s*\{([^{}]*)\}/g, '√($1)'], [/\\sqrt\s*([A-Za-z0-9])/g, '√$1'],
    [/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)'],
    [/\\text\s*\{([^{}]*)\}/g, '$1'], [/\\mathbb\s*\{R\}/g, 'ℝ'], [/\\mathbb\s*\{N\}/g, 'ℕ'],
    [/\\mathbb\s*\{Z\}/g, 'ℤ'], [/\\mathbb\s*\{Q\}/g, 'ℚ'],
    [/\\left|\\right/g, ''], [/\\[()\[\]]/g, ''], [/\\[,;:! ]/g, ' '], [/\\([A-Za-z]+)/g, '$1'],
    [/\\\{/g, '{'], [/\\\}/g, '}'], [/\$\$/g, ''], [/\$/g, '']
  ];
  function deTex(t) {
    var x = String(t == null ? '' : t);
    if (x.indexOf('\\') < 0 && x.indexOf('$') < 0) return x;
    for (var i = 0; i < TEX.length; i++) x = x.replace(TEX[i][0], TEX[i][1]);
    return x;
  }

  function mathText(t) {
    /* wrap the latin runs first and escape each piece: escaping first and then running a
       regex over the result used to split "&gt;" into "&<span>gt</span>;" and show it raw */
    var s = supify(deEnt(deTex(t == null ? '' : t)));
    /* an interval like ]-∞, ∞[ is all neutrals and symbols, so an RTL line mirrors its
       brackets. Isolate the whole interval as LTR and it draws as written. */
    s = String(s).replace(/([\[\]][^\[\]\n]{0,40}[\[\]])/g, '\u2066$1\u2069');
    return String(s).split(/([A-Za-z0-9][A-Za-z0-9 .,%\/+\-=()\u00b2\u00b3\u2074-\u2079\u207b]*)/).map(function (part, i) {
      /* unicode-bidi:isolate, not just dir: without it the latin run's direction
         leaks into the Arabic around it and splits words apart on the line */
      if (i % 2 !== 1) return esc(part);
      /* the run's trailing spaces stay outside the span, so the Arabic word after it
         keeps its gap instead of butting against the latin term */
      var m2 = /^(.*?)(\s*)$/.exec(part) || ['', part, ''];
      return '<span dir="ltr" class="lt-iso">' + esc(m2[1]) + '</span>' + esc(m2[2]);
    }).join('');
  }

  function mdToHtml(src) {
    function inline(t) {
      var x = esc(deTex(t));
      x = x.replace(/`([^`]+)`/g, '<code>$1</code>');
      x = x.replace(/\*\*\*([^*]+)\*\*\*/g, '<b><i>$1</i></b>');
      x = x.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
      x = x.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<i>$2</i>');
      /* a stray asterisk or a lone ** must never reach the screen */
      x = x.replace(/\*{2,}/g, '').replace(/(^|\s)\*(?=\S)/g, '$1').replace(/\*(?=\s|$)/g, '');
      /* an interval like ]-∞, ∞[ is all neutrals and symbols, so dir="auto" resolves the
         run to RTL and mirrors the brackets. Isolate it as LTR and it draws as written. */
      x = x.replace(/([\[\]][^\[\]\n]{0,40}[\[\]])/g, '\u2066$1\u2069');
      return '<span dir="auto">' + x + '</span>';
    }
    var text0 = String(src == null ? '' : src).replace(/\r/g, '')
      .replace(/<br\s*\/?>/gi, '\n').replace(/&lt;br\s*\/?&gt;/gi, '\n');
    var lines = text0.split('\n');
    var out = [], list = null, para = [], table = null;
    function flushTable() {
      if (!table) return;
      var head = table.head, rows = table.rows; table = null;
      var h = head.length ? '<thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead>' : '';
      var b = rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('');
      out.push('<div class="md-table"><table>' + h + '<tbody>' + b + '</tbody></table></div>');
    }
    function flushPara() { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } }
    function flushList() {
      if (list) {
        out.push('<' + list.tag + '>' + list.items.map(function (i) { return '<li>' + inline(i) + '</li>'; }).join('') + '</' + list.tag + '>');
        list = null;
      }
    }
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i].replace(/\s+$/, ''), m;
      if (!L.trim()) { flushPara(); flushList(); flushTable(); continue; }
      if (/^\s*\|/.test(L)) {
        flushPara(); flushList();
        var cells = L.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (c) { return c.trim(); });
        var sep = cells.every(function (c) { return /^:?-{2,}:?$/.test(c) || c === ''; });
        if (!table) table = { head: [], rows: [] };
        if (sep) { /* the |---|---| divider: never printed */ }
        else if (!table.head.length && !table.rows.length) table.head = cells;
        else table.rows.push(cells);
        continue;
      }
      flushTable();
      if ((m = L.match(/^\s*#{1,6}\s*(.+)$/))) { flushPara(); flushList(); out.push('<h4>' + inline(m[1]) + '</h4>'); continue; }
      if (/^\s*(?:---+|\*\*\*+)\s*$/.test(L)) { flushPara(); flushList(); out.push('<hr>'); continue; }
      if ((m = L.match(/^\s*[-*•]\s+(.+)$/))) { flushPara(); if (!list || list.tag !== 'ul') { flushList(); list = { tag: 'ul', items: [] }; } list.items.push(m[1]); continue; }
      if ((m = L.match(/^\s*\d+[\.\)]\s+(.+)$/))) { flushPara(); if (!list || list.tag !== 'ol') { flushList(); list = { tag: 'ol', items: [] }; } list.items.push(m[1]); continue; }
      flushList();
      para.push(L.trim());
    }
    flushPara(); flushList(); flushTable();
    return out.join('');
  }

  /* how the explanation is written: Arabic with the technical terms in English, or all
     English. The choice sits on the explanation, where it is generated and read. */
  function langBar() {
    return '<div class="filters lang-row" style="margin-bottom:.8rem">' +
      '<button class="chip" data-lang="ar" aria-pressed="' + (S.teachLang !== 'en') + '">عربي + مصطلحات إنجليزية</button>' +
      '<button class="chip" data-lang="en" aria-pressed="' + (S.teachLang === 'en') + '">English</button>' +
      '</div>';
  }

  function lessonHTML() {
    /* keep the Arabic version of this lecture for the session: toggling to English and
       back used to throw it away and pay for another call */
    if (S.lesson && S.teachLang !== 'en' && S.lectureId) S.lessonAr[S.lectureId] = S.lesson;
    var L = S.lesson;
    if (!L) return '<div class="lesson">' + langBar() + '<div class="empty">لسه مفيش شرح للمحاضرة دي.' +
      '<div class="actions" style="margin-top:.9rem;justify-content:center"><button class="btn primary" id="teach-go"' + (S.loading === 'teach' ? ' disabled' : '') + '>' +
      (S.loading === 'teach' ? 'بجهّز الشرح…' : 'اشرحلي المحاضرة') + '</button></div></div></div>';
    var lf = lectureById(S.lectureId);
    /* the AI function cuts the extracted text at 80k characters, so a big book is
       only partly read. Say so instead of quietly explaining half of it. */
    var bigNote = S.readNote
      ? '<p class="hint big-note">' + esc(S.readNote) + '</p>'
      : ((lf && lf.size_bytes && lf.size_bytes > 10 * 1024 * 1024)
        ? '<p class="hint big-note">الملف كبير، والمساعد بيقرا أول جزء منه بس — الشرح ممكن ميغطيش آخر الملف.</p>' : '');
    return '<div class="lesson' + (S.teachLang === 'en' ? ' en' : '') + '">' + langBar() + bigNote +
      (L.title ? '<h2>' + esc(L.title) + '</h2>' : '') +
      L.sections.map(function (s, i) {
        return '<div class="sec" id="sec-' + i + '"><h4>' + esc(s.heading) + '</h4><div class="prose">' + mdToHtml(s.body) + '</div></div>';
      }).join('') +
      (L.takeaway ? '<div class="takeaway"><b>الخلاصة:</b> <span class="prose inline">' + mdToHtml(L.takeaway) + '</span></div>' : '') +
      '<div class="ask"><input id="askq" placeholder="اسأل عن أي حاجة في المحاضرة…"><button class="btn" id="askgo">اسأل</button></div>' +
      '<div id="chat">' + S.chat.map(function (c) {
        /* the question is echoed back as he typed it, so it goes through the same
           text renderer as a quiz stem: an interval he wrote as ]-inf, 3[ must not
           come back mirrored as ]3-,inf[ */
        return '<div class="q"><p class="stem" style="direction:rtl;text-align:right">' + mathText(c.q) + '</p><div class="why prose">' + mdToHtml(c.a) + '</div></div>';
      }).join('') + '</div>' +
      '<div class="exam-cta"><button class="btn primary" id="exam-start">اختبرني</button>' +
      '<p class="hint">امتحان من المحاضرة دي، والحل النموذجي خطوة بخطوة. في الآخر، أي سؤال تغلط فيه تقدر تطلب فيديو يشرحه.</p></div>' +
      '</div>';
  }

  /* one video block for every place a video is played: the lecture's video tab and
     a review, which has no lecture of its own. */
  function videoHTML(v) {
    var ext = externalUrl(v);
    var ep = extParts(ext);
    var inner;
    if (isYouTube(ep.src) || isYouTube(ext)) {
      inner = '<div class="vid-frame vid-yt"><iframe src="' + esc(ytEmbed(ytId(ep.src) || ytId(ext))) + '" title="' + esc(v.title) + '" ' +
        'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" ' +
        'allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>';
    } else if (!isDrive(ep.src) && ep.src) {
      /* One player for a whole lecture, even a three-hour one: the same shell the review
         videos use, so it has a timeline, speed, the quality switch, a chapter strip when
         the row carries #chapters=, and the place he stopped at last time. */
      var lkey = 'L' + String(v.id || '').replace(/[^a-z0-9]/gi, '').slice(0, 14);
      inner = '<div data-lecplayer="' + esc(lkey) + '" data-lecid="' + esc(v.id) + '">' +
        seqPlayerHTML([{ url: ep.src, light: ep.light, poster: ep.poster, chapters: parseChapters(ep.chapters) }], v.title, lkey) +
        '</div>';
    } else if (isDrive(ext)) {
      var src = ext.replace('/view', '/preview').replace('/edit', '/preview');
      if (!/\/preview/.test(src)) src = 'https://drive.google.com/file/d/' + (src.match(/[-\w]{20,}/) || [''])[0] + '/preview';
      var did = (src.match(/d\/([-\w]{20,})/) || [])[1] || (src.match(/[-\w]{20,}/) || [''])[0];
      if (ep.poster) did = ep.poster;
      // a fresh Drive file has no thumbnail for a few minutes, and the bare player
      // is a black box until it plays; the poster layer keeps that from looking broken
      inner = '<div class="vid-frame vid-drive" data-src="' + esc(src) + '">' +
        '<img class="vid-poster" alt="" src="https://lh3.googleusercontent.com/d/' + esc(did) + '=w1000" onerror="this.classList.add(\'none\')">' +
        '<button class="vid-play" type="button">▶ شغّل الفيديو</button>' +
        '<span class="vid-cap">' + esc(v.title) + '</span></div>';
    } else {
      inner = '<video controls preload="metadata" playsinline' + (ext ? ' src="' + esc(ext) + '"' : '') + '></video>';
    }
    var label = (num(v) < 9999 && !reviewRow(v)) ? 'Lecture ' + num(v) : esc(v.title);
    return '<div class="vid night-player-shell" data-vid="' + esc(v.id) + '">' + inner + videoExpandButton() +
      '<div class="vid-meta"><b>' + esc(v.title) + '</b>' +
      '<small>' + (isDrive(ext) ? 'Google Drive · ' : '') + label +
      (v.size_bytes ? ' · ' + Math.round(v.size_bytes / 1048576) + ' MB' : '') + '</small></div>' +
      '</div>';
  }

  function paneHTML(f, a) {
    if (S.loading && ((S.loading === 'teach' && S.tab === 'teach') || (S.loading === 'quiz' && S.tab === 'quiz'))) return loaderHTML(S.loading === 'teach' ? 2 : 1, S.loading === 'quiz');
    if (S.error && S.tab === 'teach') return '<div class="empty">' + esc(S.error) +
      (aiUrl(f) ? '<div class="actions" style="justify-content:center;margin-top:.7rem"><button class="btn primary sm" id="teach-go">جرّب تاني</button></div>' : '') + '</div>';
    if (S.quizErr && S.tab === 'quiz' && !(S.quiz && S.quiz.length)) return '<div class="empty"><b>مفيش أسئلة جاهزة للمحاضرة دي دلوقتي.</b>' +
      '<p class="hint" style="margin:.5rem 0 0">' + esc(S.quizErr) + '</p>' +
      '<div class="actions" style="justify-content:center;margin-top:.9rem"><button class="btn primary" id="quiz-retry">جرّب تاني</button></div></div>';
    if (S.tab === 'teach') return S.exam ? examHTML() : lessonHTML();
    if (S.tab === 'summaries') {
      var ai;
      if (S.sumBusy) ai = '<div class="empty">بجهّز الملخص…</div>';
      else if (S.sum) ai = '<p class="hint" style="margin-bottom:.5rem">ملخص مكتوب بالذكاء الاصطناعي من المحاضرة دي — مش ملف المحاضر.</p>' +
        (S.sumNote ? '<p class="hint" style="margin-bottom:.5rem;color:var(--acc)">' + esc(S.sumNote) + '</p>' : '') +
        '<div class="ai-sum">' + mdToHtml(S.sum) + '</div>';
      else if (S.sumErr) ai = '<div class="empty">' + esc(S.sumErr) + '<div class="actions" style="justify-content:center;margin-top:.6rem"><button class="btn primary sm" id="sum-go">جرّب تاني</button></div></div>';
      else ai = '<div class="empty">لسه مفيش ملخص مكتوب للمحاضرة دي.<div class="actions" style="justify-content:center;margin-top:.6rem"><button class="btn primary sm" id="sum-go">اعمل ملخص</button></div></div>';
      var own = (a.summaries || []);
      var ownHtml = own.length ? own.map(function (x) {
        return '<div class="row" data-sum-file="' + x.id + '"><span class="tag">Summary</span>' +
          '<span class="t"><b>' + esc(x.title) + '</b><small>' + esc(subjLabel(x.subject)) + '</small></span>' + icon('arrow') + '</div>';
      }).join('') : '<p class="hint">مفيش ملف ملخصات من المحاضر للمحاضرة دي.</p>';
      return '<div class="sum-wrap">' +
        '<section class="sum-block"><h3>ملخص المحاضرة</h3>' + ai + '</section>' +
        '<section class="sum-block"><h3>ملفات المحاضر</h3>' + ownHtml + '</section></div>';
    }
    if (S.tab === 'file') {
      var fUrl = externalUrl(f);
      var tools = '<div class="file-tools"><button class="btn ghost sm" id="file-dl">↓ نزّل الملف</button>' +
        (fUrl ? '<a class="btn ghost sm" href="' + esc(fUrl) + '" target="_blank" rel="noopener">افتح في تاب جديد</a>' : '') +
        (S.fileErr ? '<span class="hint" style="color:var(--danger)">' + esc(S.fileErr) + '</span>' : '') + '</div>';
      /* a file that lives on Drive is shown in Drive's own viewer inside the page: the
         reader cannot fetch it (Drive sends no CORS header), so signing it was a dead end */
      if (fUrl && isDrive(fUrl)) return tools + '<div class="vid-frame vid-drive" style="aspect-ratio:auto;height:78vh">' +
        '<iframe src="' + esc(drivePreview(fUrl)) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="no-referrer"></iframe></div>';
      if (fUrl) return tools + '<div class="empty">الملف ده على لينك برّه الموقع — افتحه من الزرار فوق.</div>';
      return tools + '<div id="pdfhost" style="min-height:60vh"></div>';
    }
    if (S.tab === 'video') {
      if (!a.videos.length) return '<div class="empty">مفيش فيديو للمحاضرة دي لسه.</div>';
      return a.videos.map(videoHTML).join('');
    }
    if (S.tab === 'quiz') {
      if (S.quiz === null) {
        if (S.quizPool && S.quizPool.length) return quizSetupHTML();
        return '<div class="empty">جاهز؟ هجيبلك أسئلة من المحاضرة والسكاشن والامتحانات السابقة، سؤال ورا سؤال، وفي الآخر نتيجتك.' +
          '<div class="actions" style="margin-top:.9rem;justify-content:center"><button class="btn primary" id="quiz-start">ابدأ الامتحان</button></div></div>';
      }
      if (!S.quiz.length) return '<div class="empty">' + esc(S.quizErr || 'مفيش أسئلة اختيار من متعدد في الملف ده.') + '</div>';
      if (S.quizDone) return quizDoneHTML();
      var q = S.quiz[S.qi], picked = S.picked;
      var reveal = picked !== null && S.quizTiming === 'each';
      return '<div class="q">' +
        '<p class="hint" style="margin-bottom:.5rem">سؤال ' + (S.qi + 1) + ' من ' + S.quiz.length +
        (S.quizTiming === 'each' ? ' · ' + S.score + ' صح' : '') + '</p>' +
        '<p class="stem">' + mathText(q.q) + '</p>' +
        q.options.map(function (o, oi) {
          var cls = 'opt';
          if (reveal) { if (oi === q.answer) cls += ' right'; else if (oi === picked) cls += ' wrong'; }
          else if (picked !== null && oi === picked) cls += ' picked';
          return '<div class="' + cls + '" data-pick="' + oi + '"><span>' + String.fromCharCode(65 + oi) + '.</span><span>' + mathText(optText(o)) + '</span></div>';
        }).join('') +
        (reveal ? '<div class="why">' + mathText(q.why || (picked === q.answer ? 'صح.' : 'الإجابة الصح: ' + String.fromCharCode(65 + q.answer) + '.')) + '</div>' : '') +
        (picked !== null ? '<div class="actions" style="margin-top:.9rem"><button class="btn primary" id="quiz-next">' +
          (S.qi + 1 < S.quiz.length ? 'السؤال اللي بعده' : 'شوف النتيجة') + '</button></div>' : '') +
        '</div>';
    }
    return '';
  }

  /* ---------- الأسئلة: أسئلة تفاعلية ----------
     The student picks how many questions and when the model answer shows before
     starting, answers one at a time, and gets a result screen. Wrong questions are
     recorded against the account so the same ones are not lost. */
  function quizSizes() {
    var n = (S.quizPool || []).length;
    var out = [5, 8, 10, 12].filter(function (x) { return x < n; });
    out.push(n);
    return out;
  }
  function quizSetupHTML() {
    var n = (S.quizPool || []).length;
    var want = S.quizWant || Math.min(10, n);
    return '<div class="exam">' +
      '<h3>الأسئلة تكون كام سؤال؟</h3>' +
      '<p class="hint">المحاضرة دي فيها ' + n + ' سؤال جاهز.</p>' +
      '<div class="chips">' + quizSizes().map(function (x) {
        return '<button class="chip' + (want === x ? ' picked' : '') + '" aria-pressed="' + (want === x) + '" data-quiz-count="' + x + '">' +
          (x === n ? 'كل الأسئلة (' + n + ')' : x + ' أسئلة') + '</button>';
      }).join('') + '</div>' +
      '<h3 style="margin-top:1.1rem">الحل النموذجي يظهر إمتى؟</h3>' +
      '<div class="actions" style="flex-direction:column;align-items:stretch;gap:.5rem">' +
      '<button class="btn' + (S.quizTiming === 'each' ? ' primary' : '') + '" data-quiz-timing="each">بعد كل سؤال — أشوف الإجابة على طول</button>' +
      '<button class="btn' + (S.quizTiming === 'end' ? ' primary' : '') + '" data-quiz-timing="end">في الآخر — بعد ما أخلص كل الأسئلة</button>' +
      '</div>' +
      '<div class="actions"><button class="btn primary" id="quiz-go">يلا نبدأ</button></div></div>';
  }
  function quizBegin() {
    var pool = S.quizPool || [];
    if (!pool.length) return;
    var want = S.quizWant || Math.min(10, pool.length);
    S.quiz = pool.slice(0, Math.min(want, pool.length));
    S.answers = []; S.qi = 0; S.picked = null; S.score = 0; S.quizDone = false; S.quizReq = null;
    render();
  }
  function quizDoneHTML() {
    var total = S.quiz.length, right = 0, missed = [];
    S.quiz.forEach(function (q, i) {
      if (S.answers[i] === q.answer) right++; else missed.push(i);
    });
    var rows = S.quiz.map(function (q, i) {
      var picked = S.answers[i], ok = picked === q.answer;
      var head = '<p class="stem" style="margin:.1rem 0 .4rem">' + (i + 1) + '. ' + mathText(q.q) + '</p>';
      var your = '<div class="hint">' + (picked == null ? 'سِبتها من غير إجابة'
        : 'إجابتك: ' + String.fromCharCode(65 + picked) + '. ' + mathText(optText(q.options[picked] || '')) + (ok ? ' ✓' : ' ✗')) + '</div>';
      var ans = '<div class="why"><b>الإجابة الصح:</b> ' + String.fromCharCode(65 + q.answer) + '. ' +
        mathText(optText(q.options[q.answer] || '')) + (q.why ? '<div style="margin-top:.35rem">' + mathText(q.why) + '</div>' : '') + '</div>';
      return '<div class="q" style="margin-bottom:1rem">' + head + your + ans + '</div>';
    }).join('');
    var req = S.quizReq || {};
    var reqBlock = missed.length ? (
      '<div class="selmsg" style="margin-top:.6rem">' +
      (req.msg ? '<p>' + esc(req.msg) + '</p>' : '') +
      (req.err ? '<p class="hint">' + esc(req.err) + '</p>' : '') +
      '<div class="actions"><button class="btn primary" id="quiz-req"' + (req.busy ? ' disabled' : '') + '>' +
      (req.busy ? 'بسجّل الطلب…' : 'اطلب فيديو يشرح اللي غلطت فيه') + '</button></div></div>'
    ) : '';
    return '<div class="exam q done">' +
      '<p class="stem">خلصت · ' + right + ' من ' + total + '</p>' +
      '<p class="hint">' + (right === total ? 'كل الإجابات صح.' : 'الأسئلة اللي غلطت فيها تحت، وإجاباتها النموذجية معاها.') + '</p>' +
      (missed.length ? '<p class="hint">غلطت في ' + missed.length + ' سؤال: ' + missed.map(function (i) { return i + 1; }).join(', ') + '</p>' : '') +
      reqBlock +
      '<div class="prose" style="margin-top:.9rem">' + rows + '</div>' +
      '<div class="actions"><button class="btn primary" id="quiz-again">جرّب تاني</button></div></div>';
  }
  function quizTimingSet(t) { S.quizTiming = t; render(); }
  function quizWantSet(n) { S.quizWant = n; render(); }

  async function recordMisses() {
    var f = lectureById(S.lectureId);
    if (!f || !S.session || !S.session.user) return;
    var missed = [];
    S.quiz.forEach(function (q, i) { if (S.answers[i] !== q.answer) missed.push(q.q.slice(0, 400)); });
    if (!missed.length) return;
    try {
      await sb.from('quiz_misses').insert(missed.map(function (q) {
        return { user_id: S.session.user.id, file_id: f.id, subject: f.subject || '', question: q };
      }));
    } catch (e) {}
  }

  async function quizRequestVideo() {
    var f = lectureById(S.lectureId);
    if (!f || !S.session) return;
    if (!S.quizReq) S.quizReq = {};
    if (S.quizReq.busy) return;
    S.quizReq.busy = true; S.quizReq.msg = ''; S.quizReq.err = ''; render();
    var missed = [];
    S.quiz.forEach(function (q, i) { if (S.answers[i] !== q.answer) missed.push(i + 1); });
    var sentence = 'عايز فيديو يشرح الأسئلة اللي غلطت فيها في ' + subjLabel(f.subject) + ' — ' + f.title +
      ' (أسئلة: ' + missed.join(', ') + ').';
    var row = {
      user_id: S.session.user.id,
      subject: f.subject || '',
      term: String(S.term || '1'),
      lectures: String(num(f)),
      sentence: sentence,
      status: 'requested'
    };
    try {
      var r = await sb.from('video_requests').insert(row);
      if (r.error) throw r.error;
      S.quizReq.msg = 'تم تأكيد طلبك. جاري تنفيذ طلبك.';
      if (typeof loadVideoRequests === 'function') loadVideoRequests();
    } catch (e) {
      S.quizReq.err = 'مقدرتش أسجّل الطلب دلوقتي. جرّب تاني بعد شوية.';
    }
    S.quizReq.busy = false; render();
  }

  /* ---------- the exam he asked for: size, then when the model answer shows ---------- */
  function examStart() {
    S.exam = { step: 'size', size: 10, timing: 'each', qs: [], i: 0, answers: [], busy: false, err: '', reqFor: -1, reqText: '', reqMsg: '', copied: '' };
    render();
  }
  function examSize(n) { if (S.exam) { S.exam.size = n; render(); } }
  function examTiming(t) { if (S.exam) { S.exam.timing = t; render(); } }
  function examClose() { S.exam = null; render(); }

  /* The exam reads the section file that goes with this lecture. Section names are
     not consistent across subjects ("Section 3", "Programming Labs 4-6", "Sec 2"),
     so the rule is: same subject (exact name), then the section whose number matches
     this lecture's number, else the closest number, else the first one. */
  function bestSection(f, a) {
    if (!a || !a.sections || !a.sections.length) return null;
    var n = num(f);
    var exact = a.sections.filter(function (x) { return num(x) === n; });
    if (exact.length) return exact[0];
    var near = a.sections.slice().sort(function (x, y) {
      return Math.abs(num(x) - n) - Math.abs(num(y) - n);
    })[0];
    /* a wrong section skews every question in the exam, so a section more than one
       lecture away is worse than no section at all */
    return Math.abs(num(near) - n) <= 1 ? near : null;
  }

  async function examRun() {
    var E = S.exam; if (!E || E.busy) return;
    var f = lectureById(S.lectureId); if (!f) return;
    E.step = 'loading'; E.busy = true; E.err = ''; render();
    try {
      var u = await signed(f.storage_path);
      var a = around(f);
      var src = [u];
      var sec = bestSection(f, a);
      if (sec) src.push(await signed(sec.storage_path));
      if (a.exams.length) src.push(await signed(a.exams[0].storage_path));
      var data = await ai({ mode: 'exam', title: f.title, subject: f.subject, url: u, urls: src, count: E.size });
      var qs = (data.questions || []).slice(0, E.size);
      if (!qs.length) throw new Error('المساعد مرجّعش أسئلة من المحاضرة دي.');
      E.qs = qs; E.i = 0; E.answers = []; E.step = 'run';
    } catch (e) {
      E.err = e.message || 'مش قادر أجهز الامتحان دلوقتي.'; E.step = 'error';
    }
    E.busy = false; render();
  }

  function examPick(oi) {
    var E = S.exam; if (!E || E.step !== 'run') return;
    var q = E.qs[E.i]; if (!q) return;
    if (E.answers[E.i] != null) return;
    E.answers[E.i] = oi;
    render();
  }
  function examNext() {
    var E = S.exam; if (!E) return;
    if (E.i + 1 < E.qs.length) { E.i++; E.reqFor = -1; E.reqText = ''; E.reqMsg = ''; }
    else E.step = 'done';
    render();
  }

  function examAnswerHTML(q) {
    var steps = (q.steps && q.steps.length) ? q.steps : (q.why ? [q.why] : []);
    return '<div class="why"><b>الحل النموذجي:</b>' +
      (steps.length
        ? '<ol style="margin:.4rem 0 0;padding-inline-start:1.1rem">' + steps.map(function (x) { return '<li style="margin:.3rem 0">' + mathText(x) + '</li>'; }).join('') + '</ol>'
        : '<div>' + mathText(q.why || '') + '</div>') +
      '<div style="margin-top:.45rem;color:var(--acc)">الإجابة الصح: ' + String.fromCharCode(65 + q.answer) + '. ' + mathText(optText(q.options[q.answer] || '')) + '</div>' +
      '</div>';
  }

  async function examRequest(qi) {
    var E = S.exam, f = lectureById(S.lectureId);
    if (!E || !f) return;
    var q = E.qs[qi]; if (!q) return;
    E.reqFor = qi; E.reqMsg = ''; E.copied = '';
    E.reqText = 'عايز فيديو يشرح السؤال ده من ' + subjLabel(f.subject) + ' — ' + f.title + ':\n' + q.q +
      '\nالإجابة الصح: ' + String.fromCharCode(65 + q.answer) + '. ' + optText(q.options[q.answer] || '');
    render();
    try {
      var r = await sb.from('requested_videos').insert({
        owner_id: S.session.user.id, file_id: f.id, title: q.q.slice(0, 180),
        storage_path: 'request:' + f.id, published: false
      });
      if (!r.error) E.reqMsg = 'الطلب اتسجل، وهتلاقيه في «فيديوهاتي» — خاص بيك لحد ما ينشر.';
      else E.reqMsg = 'مقدرتش أحفظ الطلب في الموقع — لسه مش متسجل في أي حاجة. الكلام جاهز تحت: انسخه أو ابعته على تليجرام.';
    } catch (e) { E.reqMsg = 'مقدرتش أحفظ الطلب في الموقع — لسه مش متسجل في أي حاجة. الكلام جاهز تحت: انسخه أو ابعته على تليجرام.'; }
    render();
  }

  function examHTML() {
    var E = S.exam; if (!E) return '';
    var f = lectureById(S.lectureId);
    if (E.step === 'size') {
      return '<div class="exam">' +
        '<h3>الامتحان يكون كام سؤال؟</h3>' +
        '<div class="chips">' + [5, 8, 10, 12, 15].map(function (n) {
          return '<button class="chip' + (E.size === n ? ' picked' : '') + '" data-exam-size="' + n + '">' + n + ' أسئلة</button>';
        }).join('') + '</div>' +
        (E.err ? '<div class="empty">' + esc(E.err) + '</div>' : '') +
        '<div class="actions"><button class="btn primary" id="exam-size-go">التالي</button>' +
        '<button class="btn ghost" id="exam-close">إلغاء</button></div></div>';
    }
    if (E.step === 'timing') {
      return '<div class="exam"><h3>الحل النموذجي يظهر إمتى؟</h3>' +
        '<div class="actions" style="flex-direction:column;align-items:stretch;gap:.5rem">' +
        '<button class="btn' + (E.timing === 'each' ? ' primary' : '') + '" data-exam-timing="each">بعد كل سؤال — أشوف الخطوات على طول</button>' +
        '<button class="btn' + (E.timing === 'end' ? ' primary' : '') + '" data-exam-timing="end">في الآخر — بعد ما أخلص كل الأسئلة</button>' +
        '</div>' +
        '<div class="actions"><button class="btn primary" id="exam-timing-go">يلا نبدأ</button>' +
        '<button class="btn ghost" id="exam-close">إلغاء</button></div></div>';
    }
    if (E.step === 'loading') return '<div class="exam"><div class="empty">بجهّز الامتحان من المحاضرة…</div></div>';
    if (E.step === 'error') return '<div class="exam"><div class="empty">' + esc(E.err) + '</div>' +
      '<div class="actions"><button class="btn primary" id="exam-retry">جرّب تاني</button>' +
      '<button class="btn ghost" id="exam-close">إلغاء</button></div></div>';
    if (E.step === 'run') {
      var q = E.qs[E.i];
      if (!q) return '<div class="exam"><div class="empty">مفيش أسئلة.</div></div>';
      var picked = E.answers[E.i];
      var shown = picked != null;
      return '<div class="exam"><div class="q">' +
        '<p class="hint" style="margin-bottom:.5rem">سؤال ' + (E.i + 1) + ' من ' + E.qs.length + ' · ' + subjLabel(f.subject) + '</p>' +
        '<p class="stem">' + mathText(q.q) + '</p>' +
        q.options.map(function (o, oi) {
          var cls = 'opt';
          if (shown) { if (oi === q.answer) cls += ' right'; else if (oi === picked) cls += ' wrong'; }
          return '<div class="' + cls + '" data-exam-pick="' + oi + '"><span>' + String.fromCharCode(65 + oi) + '.</span><span>' + mathText(optText(o)) + '</span></div>';
        }).join('') +
        (shown && E.timing === 'each' ? examAnswerHTML(q) : '') +
        '<div class="actions" style="margin-top:.9rem">' +
        (shown || E.timing === 'end' ? '<button class="btn primary" id="exam-next">' + (E.i + 1 < E.qs.length ? 'السؤال اللي بعده' : 'شوف النتيجة') + '</button>' : '') +
        '<button class="btn ghost" id="exam-close">اقفل الامتحان</button></div></div></div>';
    }
    if (E.step === 'done') {
      var total = E.qs.length, right = 0;
      E.qs.forEach(function (x, i) { if (E.answers[i] === x.answer) right++; });
      var a = around(f);
      var hasVideo = a.videos.length > 0;
      var rows = E.qs.map(function (x, i) {
        var picked = E.answers[i], ok = picked === x.answer;
        var head = '<p class="stem" style="margin:.1rem 0 .4rem">' + (i + 1) + '. ' + mathText(x.q) + '</p>';
        var your = '<div class="hint">' + (picked == null ? 'سِبتها من غير إجابة' : 'إجابتك: ' + String.fromCharCode(65 + picked) + (ok ? ' ✓' : ' ✗')) + '</div>';
        var act = ok ? '' : (hasVideo
          ? '<div class="actions" style="margin-top:.4rem"><button class="btn sm" data-exam-open="' + i + '">افتح فيديو المحاضرة</button></div>' +
            '<p class="hint">المحاضرة دي عندها فيديو بالفعل، فمش محتاج تطلب واحد.</p>'
          : '<div class="actions" style="margin-top:.4rem"><button class="btn sm" data-exam-req="' + i + '">اطلب فيديو يشرح السؤال ده</button></div>');
        var req = (E.reqFor === i ? '<div class="selmsg">' + (E.reqMsg ? '<p>' + esc(E.reqMsg) + '</p>' : '') +
          (E.reqText ? '<pre class="reqtext">' + esc(E.reqText) + '</pre>' : '') + '</div>' : '');
        return '<div class="q" style="margin-bottom:1rem">' + head + your + examAnswerHTML(x) + act + req + '</div>';
      }).join('');
      return '<div class="exam">' +
        '<h3>خلصت · ' + right + ' من ' + total + '</h3>' +
        '<p class="hint">' + (right === total ? 'كل الإجابات صح.' : 'كل سؤال غلط تحته الحل النموذجي خطوة بخطوة.') + '</p>' +
        rows +
        '<div class="actions"><button class="btn primary" id="exam-again">امتحان تاني</button>' +
        '<button class="btn ghost" id="exam-close">رجوع للشرح</button></div></div>';
    }
    return '';
  }

  /* ---------- lecture summaries ----------
     The AI summary is generated once by the batch tool and stored in the bucket at
     summaries/<file id>.json, so every student reads the same text. If that file is
     not there yet the student can generate one for the visit; it is not saved. */
  async function loadSummary(f) {
    if (!f || S.sumBusy || S.sum) return;
    S.sumBusy = true; S.sumErr = ''; render();
    try {
      var r = await sb.storage.from('library').createSignedUrl('summaries/' + f.id + '.json', 3600);
      if (r.error) throw r.error;
      var res = await fetch(r.data.signedUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error('none');
      var d = await res.json();
      if (!d || !d.text) throw new Error('empty');
      S.sum = d.text; S.sumNote = '';
    } catch (e) {
      S.sum = null;
      S.sumErr = /debug=1/.test(location.search) ? 'DEBUG: ' + (e && (e.message || String(e))) : '';
      if (/debug=1/.test(location.search)) console.log('summary load failed', e);
    }
    S.sumBusy = false; render();
  }
  async function genSummary(f) {
    if (!f || S.sumBusy) return;
    S.sumBusy = true; S.sumErr = ''; S.sumNote = ''; render();
    try {
      var extUrl = externalUrl(f.storage_path);
      var u = extUrl ? directLink(extUrl) : await signed(f.storage_path);
      var d = await ai({ mode: 'summary', title: f.title, subject: f.subject, url: u });
      if (!d.text) throw new Error('مفيش ملخص.');
      S.sum = d.text;
      S.sumNote = 'الملخص ده اتولد دلوقتي ولسه مش محفوظ — هيتحفظ ويتشاف لكل الطلبة بعد ما يتولّد مرة واحدة.';
    } catch (e) { S.sumErr = plainAiError(e, f); }
    S.sumBusy = false; render();
  }
  async function openSummaryFile(id) {
    var x = lectureById(id);
    if (!x) return;
    var ext = externalUrl(x.storage_path);
    if (ext) { window.open(ext, '_blank', 'noopener'); return; }
    try {
      var u = await signed(x.storage_path);
      window.open(u, '_blank');
    } catch (e) { S.error = 'مش قادر أفتح الملف ده.'; render(); }
  }

  function render() {
    if (!S.ready) { root.innerHTML = '<div class="loader" style="min-height:70vh"><div class="spin"></div></div>'; return; }
    if (S.recovery) { root.innerHTML = '' + recoveryHTML(); wireRecovery(); return; }
    if (!S.session) { root.innerHTML = '' + gateHTML(); wireGate(); return; }
    var body = S.view === 'admin' ? adminHTML() : S.view === 'account' ? accountHTML() : S.view === 'library' ? libraryHTML() : S.view === 'combo' ? comboHTML() : S.view === 'sugg' ? suggestionsHTML() : S.view === 'nights' ? nightsHTML() : S.view === 'session' ? sessionHTML() : homeHTML();
    var showAnn = S.session && S.view !== 'sugg' && (!annSeen() || !annSeekSeen());
    var doneReq = (S.session && S.view !== 'sugg') ? vreqDoneRow() : null;
    root.innerHTML = '' + header() + (S.session ? navBar() : '') + (showAnn ? announceHTML() : '') +
      (doneReq ? vreqDoneHTML(doneReq) : '') + body;
    /* the round floating way into «اقتراحات» — on every page he can be on, not just
       the footer of the library, and out of the way of the content */
    if (S.session && S.view !== 'sugg') {
      root.insertAdjacentHTML('beforeend', '<button class="btn primary sugg-fab" id="sugg-fab" aria-label="اقتراحات" title="اقتراحات">اقتراح</button>');
    }
    if (S.nightNotice && S.session && S.view !== 'nights') root.insertAdjacentHTML('beforeend', nightNoticeHTML());
    wire();
    if (S.view === 'session' && S.lectureId) setTimeout(warmPdfLib, 1500);
    if (S.view === 'session' && S.tab === 'file') mountPdf();
    if (S.view === 'session' && S.tab === 'video') { mountVideoPosters(); mountVideos(); mountLecturePlayers(); }
    mountSeeks();
  }

  /* ---------- actions ---------- */
  function wireGate() {
    var gp = document.getElementById('g-pass');
    var gh = document.getElementById('g-passhint');
    if (gp && gh) {
      var paintHint = function () {
        var n = String(gp.value || '').length;
        var left = 6 - n;
        gh.textContent = n === 0 ? '٦ حروف على الأقل.'
          : (left === 1 ? 'لسه ناقص حرف واحد.'
          : (left === 2 ? 'لسه ناقص حرفين.'
          : (left > 2 ? 'لسه ناقص ' + left + ' حروف.' : 'تمام — ده كفاية.')));
      };
      /* addEventListener, not oninput: the line below assigns gp.oninput to keep
         S.signin.password in step, and it used to overwrite the hint */
      gp.addEventListener('input', paintHint);
      paintHint();
    }
    var ge = document.getElementById('g-email');
    if (ge) ge.oninput = function () { S.signin.email = ge.value; };
    var gp = document.getElementById('g-pass');
    if (gp) gp.oninput = function () { S.signin.password = gp.value; };
    var gp2 = document.getElementById('g-pass2');
    if (gp2) gp2.oninput = function () { S.signin.password2 = gp2.value; };
    var go = document.getElementById('g-go');
    if (go) go.onclick = async function () {
      S.signin.email = (document.getElementById('g-email') || {}).value || S.signin.email || '';
      S.signin.password = (document.getElementById('g-pass') || {}).value || S.signin.password || '';
      S.signin.password2 = (document.getElementById('g-pass2') || {}).value || S.signin.password2 || '';
      /* check the fields here, in Arabic: sending empty ones used to hand Supabase an
         anonymous request and come back with an English «Anonymous sign-ins are disabled» */
      var em0 = String(S.signin.email || '').trim();
      var pw0 = String(S.signin.password || '');
      S.signin.bad = '';
      if (!em0) { S.signin.bad = 'email'; S.signin.err = 'اكتب إيميلك الأول.'; render(); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em0)) { S.signin.bad = 'email'; S.signin.err = 'الإيميل مش مكتوب صح — شوفه تاني.'; render(); return; }
      if (S.signin.mode === 'up') {
        var hint = emailHint(em0);
        if (hint) { S.signin.bad = 'email'; S.signin.err = hint; render(); return; }
      }
      if (!pw0) { S.signin.bad = 'pass'; S.signin.err = 'اكتب الباسورد.'; render(); return; }
      if (pw0.length < 6) { S.signin.bad = 'pass'; S.signin.err = 'الباسورد لازم ٦ حروف على الأقل.'; render(); return; }
      S.signin.busy = true; S.signin.err = ''; render();
      if (S.signin.mode === 'up') {
        var p2 = (document.getElementById('g-pass2') || {}).value || S.signin.password2 || '';
        if (!p2) { S.signin.busy = false; S.signin.bad = 'pass2'; S.signin.err = 'اكتب الباسورد تاني.'; render(); return; }
        if (S.signin.password !== p2) {
          S.signin.busy = false; S.signin.bad = 'pass2'; S.signin.err = 'الباسوردين مش زي بعض.'; render(); return;
        }
      }
      var r = S.signin.mode === 'in'
        ? await sb.auth.signInWithPassword({ email: S.signin.email, password: S.signin.password })
        : await sb.auth.signUp({ email: S.signin.email, password: S.signin.password });
      S.signin.busy = false;
      if (r.error) {
        S.signin.err = authErrArabic(r.error.message);
        render(); return;
      }
      if (!r.data.session) { S.signin.err = 'اتأكد من الإيميل الأول وبعدها ادخل.'; render(); return; }
      S.session = r.data.session;
      // the year he picked becomes his enrolment year, and the profiles_with_year
      // view turns that into academic_year: year N today = current year - (N - 1)
      if (S.signin.mode === 'up') {
        try {
          var y = parseInt(S.signin.year, 10) || 1;
          var enrol = new Date().getFullYear() - (y - 1);
          await sb.from('profiles').update({ enrolment_year: enrol }).eq('id', r.data.session.user.id);
        } catch (e) { /* the default year is still there if this fails */ }
      }
      await loadAll(); render();
    };
    document.querySelectorAll('[data-year]').forEach(function (b) {
      // no re-render here: it would wipe the passwords he already typed
      b.onclick = function () {
        S.signin.year = b.getAttribute('data-year');
        S.signin.email = (document.getElementById('g-email') || {}).value || S.signin.email;
        document.querySelectorAll('[data-year]').forEach(function (x) {
          x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
        });
      };
    });
    var t = document.getElementById('g-toggle');
    if (t) t.onclick = function () { S.signin.mode = S.signin.mode === 'in' ? 'up' : 'in'; S.signin.err = ''; S.signin.info = ''; render(); };
  }

  function wire() {
    var q = document.getElementById('q');
    if (q) {
      q.oninput = function () {
        S.q = q.value; S.subject = ''; S.limit = 60;
        try {
          var u = new URL(location.href);
          if (S.q.trim()) u.searchParams.set('q', S.q.trim()); else u.searchParams.delete('q');
          history.replaceState(history.state, '', u.toString());
        } catch (e) {}
        if (S.view !== 'library') {
          S.view = 'library'; render();
          var n = document.getElementById('q');
          if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
        } else { refreshList(); }
      };
    }
    document.querySelectorAll('[data-term]').forEach(function (b) {
      b.onclick = function () { S.term = b.getAttribute('data-term'); S.subject = ''; S.lectureId = ''; S.limit = 60; render(); };
    });
    var lo = document.getElementById('lec-open');
    if (lo) lo.onclick = function () {
      var open = lo.parentElement.classList.toggle('open');
      lo.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    var lb = document.getElementById('lib-open');
    if (lb) lb.onclick = function () { S.libOpen = !S.libOpen; render(); };
    document.querySelectorAll('[data-admtab]').forEach(function (b) {
      b.onclick = function () {
        S.admTab = b.getAttribute('data-admtab'); render();
        if (S.admTab === 'usage' && !S.usage) loadUsage();
      };
    });
    document.querySelectorAll('[data-fav]').forEach(function (b) {
      b.onclick = function (e) { e.stopPropagation(); toggleFav(b.getAttribute('data-fav')); };
    });
    var ab = document.getElementById('acct-back');
    if (ab) ab.onclick = function () { S.view = 'home'; S.upOpen = false; render(); };
    (S.vreq.mine || []).forEach(function (r) {
      var ps = vreqParts(r);
      if (ps.length) wireSeqPlayer(ps, 'vreq' + String(r.id).slice(0, 8), { kind: 'request', ref_id: r.id });
    });
    var au = document.getElementById('acct-up');
    if (au) au.onclick = function () { S.upOpen = !S.upOpen; S.up.err = ''; S.up.msg = ''; render(); };
    var ao = document.getElementById('acct-out');
    if (ao) ao.onclick = function () { S.outAsk = true; render(); };
    var aok = document.getElementById('acct-out-yes');
    if (aok) aok.onclick = async function () {
      S.outAsk = false;
      await sb.auth.signOut();
      S.session = null; S.view = 'home'; S.lectureId = ''; render();
    };
    var aon = document.getElementById('acct-out-no');
    if (aon) aon.onclick = function () { S.outAsk = false; render(); };
    var uo = document.getElementById('up-open');
    if (uo) uo.onclick = function () { S.upOpen = !S.upOpen; S.up.err = ''; S.up.msg = ''; render(); };
    var ug = document.getElementById('up-go');
    if (ug) ug.onclick = uploadGo;
    var ul = document.getElementById('usage-load');
    if (ul) ul.onclick = loadUsage;
    document.querySelectorAll('[data-approve]').forEach(function (b) {
      b.onclick = function () { b.disabled = true; approveFile(b.getAttribute('data-approve')); };
    });
    document.querySelectorAll('[data-reject]').forEach(function (b) {
      b.onclick = function () { S.rejectFor = b.getAttribute('data-reject'); S.rejectWhy = ''; render(); };
    });
    var rg = document.querySelector('[data-reject-go]');
    if (rg) rg.onclick = function () {
      var inp = document.getElementById('rej-why');
      rejectFile(rg.getAttribute('data-reject-go'), inp ? inp.value : '');
    };
    document.querySelectorAll('[data-vreq]').forEach(function (b) {
      b.onclick = function () { setVreqStatus(b.getAttribute('data-vreq'), b.getAttribute('data-to')); };
    });
    document.querySelectorAll('[data-vreqset]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-vreqset');
        var inp = document.querySelector('[data-vrequrl="' + id + '"]');
        setVreqVideo(id, inp ? inp.value : '');
      };
    });
    var rc = document.querySelector('[data-reject-cancel]');
    if (rc) rc.onclick = function () { S.rejectFor = ''; S.rejectWhy = ''; render(); };
    document.querySelectorAll('[data-open]').forEach(function (b) {
      b.onclick = function () { openPending(b.getAttribute('data-open')); };
    });
    document.querySelectorAll('[data-block]').forEach(function (b) {
      b.onclick = function () {
        /* ask first, name the account, and write nothing until he confirms */
        var id = b.getAttribute('data-block');
        var u = (S.users || []).filter(function (x) { return x.id === id; })[0] || {};
        S.adm.err = ''; S.adm.msg = '';
        S.blockAsk = { id: id, to: b.getAttribute('data-to') === '1', email: u.email || u.display_name || '' };
        render();
      };
    });
    document.querySelectorAll('[data-block-no]').forEach(function (b) {
      b.onclick = function () { S.blockAsk = { id: '', to: false, email: '' }; render(); };
    });
    document.querySelectorAll('[data-block-yes]').forEach(function (b) {
      b.onclick = async function () {
        var id = b.getAttribute('data-block-yes');
        var ask = S.blockAsk || {};
        var to = !!ask.to;
        b.disabled = true;
        S.adm.err = ''; S.adm.msg = '';
        /* one call does both halves: the profile flag the badge reads, and the real
           auth ban that keeps the account out. it is a definer function that refuses
           anyone who is not an admin, so the service key never reaches the browser. */
        var r = await sb.rpc('admin_set_block', { target: id, block: to });
        if (r.error) { b.disabled = false; S.adm.err = r.error.message || 'مش قادر أغيّر حالة الحساب.'; render(); return; }
        S.blockAsk = { id: '', to: false, email: '' };
        S.adm.msg = to ? 'الحساب اتوقف.' : 'الحساب رجع يشتغل.';
        await loadAll(); render();
      };
    });
    document.querySelectorAll('[data-kind]').forEach(function (b) {
      b.onclick = function () { S.kind = b.getAttribute('data-kind'); S.limit = 60; render(); };
    });
    document.querySelectorAll('[data-act]').forEach(function (b) {
      b.onclick = function () { loadUserActivity(b.getAttribute('data-act')); };
    });
    var ab2 = document.getElementById('act-back');
    if (ab2) ab2.onclick = function () { S.admTab = 'users'; S.act = null; render(); };
    var ar2 = document.querySelector('[data-act-retry]');
    if (ar2) ar2.onclick = function () { loadUserActivity(ar2.getAttribute('data-act-retry')); };
    document.querySelectorAll('[data-lang]').forEach(function (b) {
      b.onclick = function () {
        var to = b.getAttribute('data-lang');
        if (to === S.teachLang) return;
        if (to === 'ar' && S.lessonAr[S.lectureId]) {
          S.teachLang = 'ar'; S.lesson = S.lessonAr[S.lectureId]; S.error = ''; render(); return;
        }
        S.teachLang = to; S.lesson = null; S.chat = []; S.error = '';
        teach();
      };
    });
    var so = document.getElementById('sugg-open');
    if (so) so.onclick = function () { S.suggErr = ''; S.suggMsg = ''; S.view = 'sugg'; render(); };
    var fd = document.getElementById('file-dl');
    if (fd) fd.onclick = function () { downloadFile(lectureById(S.lectureId)); };
    var hd = document.getElementById('head-dl');
    if (hd) hd.onclick = function () { downloadFile(lectureById(S.lectureId)); };
    /* the lecture player gets the same «تكبير» control the night and request players have */
    wireNightVideoButtons();
    /* «عادي / أخف»: a video that has a lighter copy carries its url in #light=, and the
       switch keeps the place in the lecture instead of starting over */
    document.querySelectorAll('select[data-light]').forEach(function (sel) {
      sel.onchange = function () {
        var box = sel.closest('.vid');
        var video = box ? box.querySelector('video') : null;
        if (!video) return;
        var at = video.currentTime, playing = !video.paused;
        video.src = sel.value === 'light' ? sel.getAttribute('data-light') : sel.getAttribute('data-normal');
        video.addEventListener('loadedmetadata', function once() {
          video.removeEventListener('loadedmetadata', once);
          video.currentTime = at;
          if (playing) { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
        });
        video.load();
      };
    });
    var as = document.getElementById('ann-sugg');
    if (as) as.onclick = function () { S.suggErr = ''; S.suggMsg = ''; S.view = 'sugg'; render(); window.scrollTo(0, 0); };
    var ax = document.getElementById('ann-x');
    if (ax) ax.onclick = function () { annDismiss(); render(); };
    var asg = document.getElementById('ann-seek-go');
    if (asg) asg.onclick = function () { annSeekDismiss(); S.suggErr = ''; S.suggMsg = ''; S.view = 'sugg'; render(); window.scrollTo(0, 0); };
    var asx = document.getElementById('ann-seek-x');
    if (asx) asx.onclick = function () { annSeekDismiss(); render(); };
    var sf = document.getElementById('sugg-fab');
    if (sf) sf.onclick = function () { S.suggErr = ''; S.suggMsg = ''; S.view = 'sugg'; render(); window.scrollTo(0, 0); };
    var sg = document.getElementById('sugg-go');
    if (sg) sg.onclick = sendSuggestion;
    document.querySelectorAll('[data-sub]').forEach(function (b) {
      b.onclick = function () { S.subject = b.getAttribute('data-sub'); S.lectureId = ''; S.limit = 60; render(); };
    });
    var sa = document.getElementById('sel-all');
    if (sa) sa.onclick = function () {
      var ids = [];
      lectureGroups(S.subject).forEach(function (g) { if (g.files && g.files.length) ids.push(g.files[0].id); });
      S.sel = ids; S.selMsg = ''; render();
    };
    var stg = document.getElementById('sel-toggle');
    if (stg) stg.onclick = function () { S.selMode = !S.selMode; S.sel = []; S.selMsg = ''; render(); };
    var scl = document.getElementById('sel-clear');
    if (scl) scl.onclick = function () { S.sel = []; S.selMsg = ''; render(); };
    var ss = document.getElementById('sel-study');
    if (ss) ss.onclick = function () { S.combo = S.sel.slice(); S.view = 'combo'; S.selMsg = ''; render(); comboRun(); };
    var cb = document.getElementById('combo-back');
    if (cb) cb.onclick = function () { S.view = 'home'; render(); };
    var cp = document.getElementById('combo-plan');
    if (cp) cp.onclick = function () { comboPlan(); };
    var sv = document.getElementById('sel-video');
    if (sv) sv.onclick = function () {
      S.selMsg = selRequestText(); S.selSent = false; S.vreqBusy = false;
      S.vreq.msg = ''; render();
    };
    var rs = document.getElementById('req-send');
    if (rs) rs.onclick = function () {
      if (S.vreqBusy) return;
      S.vreqBusy = true; S.vreq.msg = ''; render();
      saveVideoRequest(S.selMsg);
    };
    var cl = document.getElementById('combo-lang');
    if (cl) cl.onclick = function () { if (S.comboLang === 'en') comboArabic(); else comboEnglish(); };
    var cq = document.getElementById('clear-q');
    if (cq) cq.onclick = function () { S.q = ''; S.limit = 60; render(); };
    document.querySelectorAll('[data-part]').forEach(function (b) {
      b.onclick = function () { S.lectureId = b.getAttribute('data-part'); render(); };
    });
    document.querySelectorAll('[data-lec]').forEach(function (b) {
      b.onclick = function () {
        if (S.selMode && b.className.indexOf('lecture-pick') >= 0) {
          var id = b.getAttribute('data-lec'), i = S.sel.indexOf(id);
          if (i >= 0) S.sel.splice(i, 1); else S.sel.push(id);
          S.selMsg = ''; render(); return;
        }
        openLecture(b.getAttribute('data-lec'));
      };
    });
    var st = document.getElementById('start-teach');
    if (st) st.onclick = function () { S.view = 'session'; S.tab = 'teach'; render(); teach(); };
    var ol = document.getElementById('open-library');
    if (ol) ol.onclick = function () {
      S.view = 'library'; S.limit = 60;
      try { history.pushState({ view: 'library' }, '', '?view=library'); } catch (e) {}
      render();
    };
    var bk = document.getElementById('back');
    if (bk) bk.onclick = function () { if (history.length > 1) history.back(); else { S.view = 'home'; render(); } };
    wireNights();
    var mf = document.getElementById('more-files');
    if (mf) mf.onclick = function () { S.limit += 60; render(); };
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.onclick = function () {
        var keepY = window.scrollY;
        S.tab = b.getAttribute('data-tab'); render();
        window.scrollTo(0, keepY);
        if (S.tab === 'summaries') loadSummary(lectureById(S.lectureId));
        if (S.tab === 'teach' && !S.lesson) teach();
        /* only fetch when there is nothing to show yet: a re-render after choosing
           the number of questions used to restart the fetch and wipe the choice */
        if (S.tab === 'quiz' && S.quiz === null && !(S.quizPool && S.quizPool.length)) runQuiz();
      };
    });
    var tgo = document.getElementById('teach-go');
    if (tgo) tgo.onclick = function () { teach(); };
    var sumGo = document.getElementById('sum-go');
    if (sumGo) sumGo.onclick = function () { genSummary(lectureById(S.lectureId)); };
    document.querySelectorAll('[data-sum-file]').forEach(function (el) {
      el.onclick = function () { openSummaryFile(el.getAttribute('data-sum-file')); };
    });
    document.querySelectorAll('[data-pick]').forEach(function (el) {
      el.onclick = function () { pickAnswer(Number(el.getAttribute('data-pick'))); };
    });
    var qn = document.getElementById('quiz-next');
    if (qn) qn.onclick = nextQuestion;
    var qa = document.getElementById('quiz-again');
    if (qa) qa.onclick = function () { S.quiz = null; S.quizDone = false; S.quizReq = null; S.answers = []; S.qi = 0; S.picked = null; S.score = 0; render(); };
    var qrt = document.getElementById('quiz-retry');
    if (qrt) qrt.onclick = function () { S.quizErr = ''; S.quiz = null; S.quizPool = null; runQuiz(); };
    var qgo = document.getElementById('quiz-go');
    if (qgo) qgo.onclick = quizBegin;
    var qrq = document.getElementById('quiz-req');
    if (qrq) qrq.onclick = quizRequestVideo;
    document.querySelectorAll('[data-quiz-timing]').forEach(function (el) {
      el.onclick = function () { quizTimingSet(el.getAttribute('data-quiz-timing')); };
    });
    document.querySelectorAll('[data-quiz-count]').forEach(function (el) {
      el.onclick = function () { quizWantSet(Number(el.getAttribute('data-quiz-count'))); };
    });
    var qs = document.getElementById('quiz-start');
    if (qs) qs.onclick = function () { runQuiz(); };
    var ex0 = document.getElementById('exam-start');
    if (ex0) ex0.onclick = examStart;
    var ex1 = document.getElementById('exam-size-go');
    if (ex1) ex1.onclick = function () { S.exam.step = 'timing'; render(); };
    var ex2 = document.getElementById('exam-timing-go');
    if (ex2) ex2.onclick = examRun;
    var ex3 = document.getElementById('exam-retry');
    if (ex3) ex3.onclick = examRun;
    var ex4 = document.getElementById('exam-next');
    if (ex4) ex4.onclick = examNext;
    var ex5 = document.getElementById('exam-again');
    if (ex5) ex5.onclick = function () { S.exam.step = 'size'; S.exam.qs = []; S.exam.answers = []; S.exam.reqFor = -1; render(); };
    document.querySelectorAll('#exam-close').forEach(function (b) { b.onclick = examClose; });
    document.querySelectorAll('[data-exam-size]').forEach(function (b) { b.onclick = function () { examSize(Number(b.getAttribute('data-exam-size'))); }; });
    document.querySelectorAll('[data-exam-timing]').forEach(function (b) { b.onclick = function () { examTiming(b.getAttribute('data-exam-timing')); }; });
    document.querySelectorAll('[data-exam-pick]').forEach(function (b) { b.onclick = function () { examPick(Number(b.getAttribute('data-exam-pick'))); }; });
    document.querySelectorAll('[data-exam-req]').forEach(function (b) { b.onclick = function () { examRequest(Number(b.getAttribute('data-exam-req'))); }; });
    document.querySelectorAll('[data-exam-open]').forEach(function (b) { b.onclick = function () { S.tab = 'video'; render(); }; });
    document.querySelectorAll('[data-sec]').forEach(function (b) {
      b.onclick = function () {
        var el = document.getElementById('sec-' + b.getAttribute('data-sec'));
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
    });
    var ag = document.getElementById('askgo');
    if (ag) ag.onclick = ask;
    var aq = document.getElementById('askq');
    if (aq) aq.onkeydown = function (e) { if (e.key === 'Enter') ask(); };
    var ao = document.getElementById('admin-open');
    if (ao) ao.onclick = function () { S.view = 'admin'; render(); };
    var pu = document.getElementById('pub-url');
    if (pu) pu.oninput = function () { S.pub.url = pu.value; };
    var pl = document.getElementById('pub-lec');
    if (pl) pl.onchange = function () { S.pub.lecture = pl.value; };
    var pg = document.getElementById('pub-go');
    if (pg) pg.onclick = publishVideo;
    var au = document.getElementById('adm-url');
    if (au) au.oninput = function () { S.adm.url = au.value; };
    var al = document.getElementById('adm-lec');
    if (al) al.onchange = function () { S.adm.lecture = al.value; };
    var ag2 = document.getElementById('adm-vid-go');
    if (ag2) ag2.onclick = addExternalVideo;
    var aq2 = document.getElementById('adm-q');
    if (aq2) aq2.oninput = function () {
      S.adm.q = aq2.value; render();
      var n = document.getElementById('adm-q');
      if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    };
    document.querySelectorAll('[data-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-del');
        if (S.adm.confirmDel === id) { deleteFile(id); } else { S.adm.confirmDel = id; render(); }
      };
    });
    document.querySelectorAll('[data-cancel]').forEach(function (b) {
      b.onclick = function () { S.adm.confirmDel = ''; render(); };
    });
    var am = document.getElementById('adm-more');
    if (am) am.onclick = function () { S.adm.limit = (S.adm.limit || 30) + 30; render(); };
    var who = document.getElementById('who');
    if (who) who.onclick = function () { S.view = 'account'; S.acctOpen = false; S.upOpen = false; render(); };
    var so = document.getElementById('signout');
    if (so) so.onclick = async function () {
      await sb.auth.signOut();
      S.session = null; S.acctOpen = false; S.view = 'home'; S.lectureId = ''; render();
    };
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); var i = document.getElementById('q'); if (i) i.focus(); }
    });
  }

  function focusSearch() {
    var n = document.getElementById('q');
    if (!n) return;
    n.focus();
    try { n.setSelectionRange(n.value.length, n.value.length); } catch (e) {}
  }
  function refreshList() {
    var host = document.querySelector('.rows');
    /* a search with no results renders the empty state instead of .rows, so the next
       keystroke used to find nothing and land on BODY: re-render, then put the caret back */
    if (!host) { render(); focusSearch(); return; }
    var q = S.q.trim().toLowerCase();
    /* one scope everywhere: a typed query searches the whole year and ignores the subject chip */
    var pool = q ? searchPool() : visible();
    var list = pool.filter(function (f) {
      if (!q && S.subject && f.subject !== S.subject) return false;
      if (isVideo(f) && !reviewRow(f)) return false;
      if (!q) return true;
      return matchFiles([f], q).length > 0;
    });
    list = list.slice().sort(courseOrder);
    var h = document.querySelector('.lib-head .hint');
    if (h) h.textContent = (q ? list.length + ' نتيجة من ' + countsLabelCompact(pool) : (S.subject ? list.length + ' نتيجة من ' + countsLabel(pool) : countsLabel(pool)));
    /* the results are the whole year while a query is typed, so the term chips must not
       sit above them claiming a term that is not being applied */
    var tb = document.querySelector('.term-bar'), note = document.getElementById('scope-note');
    var kr = document.querySelector('.kind-row');
    var sr = document.querySelector('.subj-row');
    if (q) {
      if (sr) sr.style.display = 'none';
      if (tb) tb.style.display = 'none';
      /* the kind chips claim a filter the query does not apply, so they go too */
      if (kr) kr.style.display = 'none';
      if (!note) {
        note = document.createElement('p');
        note.id = 'scope-note'; note.className = 'hint';
        note.textContent = 'بيدوّر في الترمين وفي الأنواع الأربعة — البحث مش متقيد بترم ولا بنوع ملف.';
        var anchor = tb || kr;
        if (anchor && anchor.parentElement) anchor.parentElement.insertBefore(note, anchor);
      }
    } else {
      if (sr) sr.style.display = '';
      if (tb) tb.style.display = '';
      if (kr) kr.style.display = '';
      if (note) note.remove();
    }
    var shown = list.slice(0, S.limit);
    var more = list.length - shown.length;
    var stale = document.getElementById('more-files');
    if (stale && stale.parentElement && stale.parentElement.parentElement === host.parentElement) stale.parentElement.remove();
    var holder = document.createElement('div');
    holder.innerHTML = rowsHTML(shown, q ? 'مفيش نتائج لـ «' + S.q.trim() + '».' : '') + (more > 0 ? '<div class="actions" style="margin-top:.9rem;justify-content:center">' +
      '<button class="btn ghost" id="more-files">Show ' + Math.min(60, more) + ' more · ' + more + ' left</button></div>' : '');
    host.replaceWith(holder);
    document.querySelectorAll('[data-lec]').forEach(function (b) { b.onclick = function () { openLecture(b.getAttribute('data-lec')); }; });
    var mf = document.getElementById('more-files');
    if (mf) mf.onclick = function () { S.limit += 60; render(); };
  }

  function openLecture(id) {
    var row = lectureById(id);
    /* Only a lecture opens a study session. A section, a summary, a reference or a past
       exam that lives on a Drive link is browsed, not studied: it opens where it lives,
       the same way a row that came from the Drive folder listing does. */
    /* a non-lecture that lives somewhere else is browsed where it lives: a Drive
       document or a PDF on our own site both open in their own tab, never as a session */
    if (row && (row.drive || (row.category !== 'lecture' && !isVideo(row) && externalUrl(row)))) {
      recordOpen(id, 'open');
      window.open(externalUrl(row.storage_path) || row.storage_path, '_blank', 'noopener');
      return;
    }
    if (id) recordOpen(id, 'open');
    // follow the file into its own term, so a deep link or a back button lands
    // in the term that file belongs to instead of the one that was open
    var lf = lectureById(id);
    if (lf) { S.term = termOf(lf.subject); S.subject = lf.subject; }
    /* a lecture that is only a video has no document to read, so it opens on the video;
       a lecture whose document is ours opens on the explanation; a lecture whose document
       is a Drive file opens on the file itself, because the assistant cannot read it there */
    var ext = externalUrl(lf && lf.storage_path);
    var videoOnly = !!(lf && isVideo(lf));
    S.lectureId = id; S.view = 'session'; S.tab = videoOnly ? 'video' : 'teach';
    S.lesson = null; S.quiz = null; S.exam = null; S.sum = null; S.sumErr = ''; S.sumNote = ''; S.error = ''; S.quizErr = ''; S.chat = [];
    try { history.pushState({ lecture: id }, '', '?lecture=' + id); } catch (e) {}
    render();
    if (!videoOnly) teach();
  }

  var NO_DOC = 'المحاضرة دي فيديو، مفيش ملف مكتوب أشرح منه. اتفرج على الفيديو من تاب «الفيديو»، والأسئلة بتتجهز من السكشن والامتحانات لو موجودة.';

  var AI_MAX_BYTES = 15 * 1024 * 1024;

  /* The deployed function has no teach mode, so teaching goes through chat with
     this instruction: a lesson with sections, not a summary of the slides. */
  /* English mode: the whole explanation in English, same structure as the Arabic one. */
  var TEACH_PROMPT_EN = 'Explain this lecture to me like a sharp teaching assistant, not a summary of the slides.\n' +
    '- Start with the big idea: what this lecture wants me to learn, in one sentence.\n' +
    '- Break the explanation into sections, each with a clear heading, and say why it works the way it does.\n' +
    '- In any formula or problem, go step by step with numbers, and say why each step is there.\n' +
    '- Name the mistakes students usually make and the most common confusion in this lecture.\n' +
    '- Close with three points that, if I forget them, mean I lost the lecture.\n' +
    'Write everything in English. Do not just list slide titles.';

  /* one content contract for the lecture explanation and the exam review, so the two
     cannot drift apart: both teach, neither lists the slides. */
  var TEACH_CONTRACT = 'ده شرح، مش تلخيص ومش قايمة نقاط.\n' +
    '- كل فكرة: إيه هي، ليه كده، وإزاي بتشتغل، بجمل كاملة. سطر واحد لكل فكرة مرفوض.\n' +
    '- أي عملية أو خطوات: امشي فيها واحدة واحدة بالترتيب، وقول ليه كل خطوة.\n' +
    '- كل فكرة كبيرة معاها مثال محسوس من دنيا الطالب الدراسية (كود، جهاز، مسألة، رقم).\n' +
    '- امشي بنفس ترتيب المحاضرة وغطي كل حاجة فيها، خصوصًا اللي المحاضرة وقفت عندها.\n' +
    '- المصطلحات التقنية تفضل إنجليزي جوه الكلام العربي زي ما بيدرسها (CPU, RAM, pointer).\n' +
    '- الطول على قد المحاضرة: لو محتاجة 2000 كلمة اكتبهم، ومتختصرهاش عشان تخلص.\n' +
    '- الأقسام بعناوين واضحة مسموحة، بس كل عنوان تحته شرح حقيقي مش عنوان وخلاص.\n';

  var TEACH_PROMPT = TEACH_CONTRACT +
    'حتى لو المحاضرة قصيرة والشرح طلع قصير، لازم يبقى فيه مثال محلول واحد على الأقل بالأرقام أو الكود.\n' +
    'ابدأ بجملة واحدة تقول المحاضرة دي بتعلم إيه.\n' +
    'بعد كده اشرح المحاضرة كلها بالأقسام. اقفل بخلاصة قصيرة: 3 نقاط لو نسيهم الطالب يبقى ضايع.\n' +
    'اكتب بالعربي المصري، والمصطلحات العلمية بالإنجليزي.';
  function mdSections(text) {
    var lines = String(text || '').split('\n'), secs = [], cur = null;
    lines.forEach(function (ln) {
      var m = /^#{2,4}\s*(.+?)\s*$/.exec(ln);
      if (m) { cur = { heading: m[1].replace(/[*#]/g, '').trim(), body: '' }; secs.push(cur); return; }
      if (!cur) { cur = { heading: 'المقدمة', body: '' }; secs.push(cur); }
      cur.body += ln + '\n';
    });
    secs = secs.filter(function (x) { return String(x.body).trim() || x.heading; });
    if (!secs.length) secs = [{ heading: 'الشرح', body: String(text || '') }];
    return secs;
  }

  /* Text first: pull the text out of the PDF in the page and send that, so the size
     of the file stops mattering and the page can say how much it actually read. */
  async function pdfText(url, maxChars) {
    /* the viewer already knows how to load pdf.js, with a fallback CDN */
    var lib = window.pdfjsLib || (window.loadPdfLib ? await window.loadPdfLib() : null);
    if (!lib) throw new Error('pdf lib');
    var doc = await lib.getDocument({ url: url }).promise;
    var total = doc.numPages, out = [], read = 0, len = 0;
    for (var p = 1; p <= total; p++) {
      var page = await doc.getPage(p);
      var tc = await page.getTextContent();
      var line = (tc.items || []).map(function (it) { return it.str || ''; }).join(' ').replace(/\s+/g, ' ').trim();
      if (line) { out.push(line); len += line.length + 1; }
      read = p;
      if (len >= maxChars) break;
    }
    return { text: out.join('\n').slice(0, maxChars), pagesRead: read, pagesTotal: total };
  }

  /* the contract asks for an example per big idea; when the model skips them the
     explanation is asked for once more, and only a version with examples wins. */
  function noteExamples(count, have, need, why) {
    try {
      window.__teachExamples = window.__teachExamples || [];
      window.__teachExamples.push({ at: Date.now(), count: count, have: have, need: need, why: why });
      if (window.console && console.warn) console.warn('[teach] examples short:', why, have + '/' + need);
    } catch (e) {}
  }

  async function withExamples(text, ctx) {
    if (!text) return text;
    /* proportional: a short explanation needs one example, a long one needs about
       one per major section, because the contract asks for an example per big idea */
    var sections = (String(text).match(/^#{2,4}\s+/gm) || []).length || 1;
    var need = String(text).length < 2000 ? 1 : Math.max(2, sections);
    var have = (String(text).match(/مثال/g) || []).length;
    if (have >= need) return text;
    if (have === 0) noteExamples(0, have, need, 'first-answer-zero');
    try {
      /* a general "add examples" nudge gets ignored, so the sections are named and
         the answer has to answer them one by one */
      var heads = [];
      String(text).split('\n').forEach(function (ln) {
        var m = /^#{2,4}\s*(.+?)\s*$/.exec(ln);
        if (m) heads.push(m[1].replace(/[*#]/g, '').trim());
      });
      if (!heads.length) {
        String(text).split('\n').forEach(function (ln) {
          var m = /^\s*(\d+[.)]\s*\S.{2,70})$/.exec(ln);
          if (m && heads.length < 16) heads.push(m[1].trim());
        });
      }
      var ask = TEACH_PROMPT + '\n\nالشرح اللي فات فيه ' + have + ' مثال بس على ' + sections + ' فكرة كبيرة. ' +
        'أعد كتابة نفس الشرح، وحط مثال محلول (بالأرقام أو بالكود) لكل قسم من الأقسام دي، واحد واحد وبالترتيب' +
        (heads.length ? ':\n' + heads.map(function (h) { return '- ' + h; }).join('\n') : '.') + '\n' +
        'كل مثال يبقى محسوب أو متكتب خطوة خطوة، مش سطر عام.';
      var payload = { mode: 'chat', title: ctx.title, subject: ctx.subject, question: ask + (ctx.body ? '\n\nنص المحاضرة:\n' + ctx.body : '') };
      if (!ctx.body && ctx.url) payload.url = ctx.url;
      var again = await ai(payload);
      if (again && again.text) {
        var g2 = (again.text.match(/مثال/g) || []).length;
        var s2 = (again.text.match(/^#{2,4}\s+/gm) || []).length || 1;
        var n2 = again.text.length < 2000 ? 1 : Math.max(2, s2);
        if (g2 >= n2) return again.text;
        noteExamples(0, have, need, 'retry-short');
        return text;
      }
      noteExamples(0, have, need, 'retry-empty');
    } catch (e) {
      noteExamples(0, have, need, 'retry-error:' + ((e && e.message) || e));
    }
    return text;
  }

  async function teach() {
    var f = lectureById(S.lectureId);
    if (!f || S.loading === 'teach') return;
    if (isVideo(f)) { S.tab = 'teach'; S.error = NO_DOC; render(); return; }
    S.loading = 'teach'; S.error = ''; S.readNote = ''; render();
    try {
      var extUrl = externalUrl(f.storage_path);
      var u = extUrl ? directLink(extUrl) : await signed(f.storage_path);
      /* a big file of ours goes as text, never as bytes; a Drive file cannot be read in
         the page at all, so it is sent as a link and the assistant answers or says no */
      if (!extUrl && f.size_bytes && f.size_bytes > 10 * 1024 * 1024) {
        try {
          var ex = await pdfText(u, 70000);
          if (ex && ex.text && ex.text.length > 400) {
            S.readNote = 'قريت ' + ex.pagesRead + ' صفحة من ' + ex.pagesTotal + '.';
            render();
            var dt = await ai({ mode: 'chat', title: f.title, subject: f.subject,
              question: TEACH_PROMPT + '\n\nنص المحاضرة (صفحات ' + ex.pagesRead + ' من ' + ex.pagesTotal + '):\n' + ex.text });
            if (dt && dt.text) {
              var dtText = await withExamples(dt.text, { title: f.title, subject: f.subject, body: ex.text });
              S.lesson = { title: f.title, sections: mdSections(dtText), takeaway: '' };
            }
            else S.error = 'المساعد مرجّعش شرح. جرّب تاني.';
            S.loading = ''; render(); return;
          }
          S.readNote = 'الملف ده مفيش فيه نص مقروء (سكان)، فمش هينفع يتشرح من النص.';
          S.error = 'الملف سكان من غير نص مقروء، فمش هينفع أشرح منه. تقدر تفتحه وتقراه من تاب «الملف».';
          S.loading = ''; render(); return;
        } catch (eBig) {
          S.error = 'الملف ده أكبر من 15 ميجا، ومقدرتش أقرا نصه، فالمساعد مش هيقدر يشرحه. تقدر تفتحه وتقراه من تاب «الملف».';
          S.loading = ''; render(); return;
        }
      }
      // English is asked for through the chat prompt; the structured lesson stays Arabic
      if (S.teachLang === 'en') {
        var en = await ai({ mode: 'chat', title: f.title, subject: f.subject, url: u, question: TEACH_PROMPT_EN });
        if (en.text) S.lesson = { title: f.title, sections: mdSections(en.text), takeaway: '' };
        else S.error = 'The assistant did not return an explanation. Try again.';
        S.loading = ''; render(); return;
      }
      // the teaching contract first: the model's own «teach» mode summarises the
      // slides, so the explanation is asked for through our own prompt
      var data = null;
      try { data = await ai({ mode: 'chat', title: f.title, subject: f.subject, url: u, question: TEACH_PROMPT }); } catch (e) { data = null; }
      if (data && data.text) {
        var dataText = await withExamples(data.text, { title: f.title, subject: f.subject, url: u });
        S.lesson = { title: f.title, sections: mdSections(dataText), takeaway: '' };
      }
      else {
        var d2 = await ai({ mode: 'teach', title: f.title, subject: f.subject, url: u });
        if (d2 && d2.lesson && d2.lesson.sections && d2.lesson.sections.length) {
          var flat = d2.lesson.sections.map(function (s) {
            return '## ' + String(s.heading || '') + '\n' + String(s.body || '');
          }).join('\n\n');
          var fixed = await withExamples(flat, { title: f.title, subject: f.subject, url: u });
          S.lesson = (fixed === flat) ? d2.lesson
            : { title: f.title, sections: mdSections(fixed), takeaway: '' };
        }
        else if (d2 && d2.text) S.lesson = { title: f.title, sections: mdSections(d2.text), takeaway: '' };
        else S.error = 'المساعد مرجّعش شرح. جرّب تاني.';
      }
    } catch (e) { S.error = plainAiError(e, f); }
    S.loading = ''; render();
  }

  function letterIndex(ch) {
    var i = 'أبجدهوز'.indexOf(ch);
    if (i >= 0) return i;
    return 'ABCD'.indexOf(String(ch).toUpperCase());
  }

  var SUBJ_SLUG = {
    'الفيزياء': 'physics', 'البرمجة': 'programming', 'الإلكترونيات': 'electronics',
    'الرياضيات': 'math', 'أساسيات الحاسب': 'computerbasics', 'اللغة الإنجليزية': 'english',
    'الذكاء الاصطناعي': 'ai',
    /* second year. A subject gets a quiz the moment exams/<slug><year>_l<N>.json exists;
       until then loadBank finds nothing and the page says so instead of faking a bank. */
    'Data Structures': 'datastructures', 'Probability and Statistics': 'probabilitystatistics',
    'Digital Signal Processing': 'dsp', 'Discrete Structures': 'discretestructures',
    'Foundations of Information Systems': 'fis', 'Professional Ethics': 'professionalethics',
    'Object-Oriented Programming': 'oop', 'Mathematics III': 'math3', 'Entrepreneurship': 'entrepreneurship',
    'هياكل بيانات': 'datastructures', 'الاحتمالات والإحصاء': 'probabilitystatistics',
    'معالجة الإشارة الرقمية': 'dsp', 'الهياكل المنفصلة': 'discretestructures',
    'أسس نظم المعلومات': 'fis', 'أخلاقيات المهنة': 'professionalethics',
    'البرمجة الشيئية': 'oop', 'رياضيات 3': 'math3', 'ريادة أعمال': 'entrepreneurship'
  };
  // second-term subjects: same question-bank route, slug + 't' + year
  var SUBJ_BASE = {
    'Physics 2': 'physics2', 'Programming II': 'programming2', 'Digital Logic and Design': 'dld',
    'Math 2': 'math2', 'Computing Economics': 'econ', 'Thinking Skills and Problem Solving': 'thinking',
    'Report Writing': 'reportwriting', 'English 2': 'english2'
  };

  function bankSlugs(f) {
    if (!f) return [];
    var t = String(f.title || '');
    var base = null;
    if (/physics\s*2/i.test(t)) base = 'physics2';
    else if (/physics\s*1/i.test(t)) base = 'physics1';
    else if (SUBJ_SLUG[f.subject]) base = SUBJ_SLUG[f.subject] + String(f.academic_year || '1');
    else if (SUBJ_BASE[f.subject]) base = SUBJ_BASE[f.subject] + 't' + String(f.academic_year || '1');
    if (!base) return [];
    var n = num(f);
    if (!(n < 9999)) return [];
    var out = [base + '_l' + n];
    /* a second-year bank is filed both ways on disk (fis_l3.json, math32_l4.json), so the
       year-less name is tried too instead of losing the bank on a naming difference */
    if (String(f.academic_year || '') === '2') {
      var noYear = base.replace(/2$/, '');
      if (noYear !== base) out.push(noYear + '_l' + n);
    }
    return out;
  }

  async function loadBank(f) {
    var slugs = bankSlugs(f);
    for (var i = 0; i < slugs.length; i++) {
      try {
        var r = await fetch('./exams/' + slugs[i] + '.json', { cache: 'no-store' });
        if (!r.ok) continue;
        var d = await r.json();
        var qs = (d.questions || []).filter(function (q) {
          return q && q.q && q.options && q.options.length >= 2 && typeof q.answer === 'number';
        }).map(function (q) {
          return { q: q.q, options: q.options, answer: q.answer, why: q.explain || '' };
        });
        if (qs.length) return qs;
      } catch (e) { /* try the next name */ }
    }
    return null;
  }

  function parseQuiz(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var out = [], cur = null;
    var optRe = /^\s*(?:\*\*)?\s*([أ-يa-dA-D])\s*[\)\.\-]\s*(.+?)\s*$/;
    var qRe = /^\s*(?:\*\*)?\s*(?:السؤال\s*)?(\d+)\s*[\)\.\-:]\s*(.+)$/;
    var ansRe = /(?:الإجابة|الجواب|Answer)\s*[:\-]?\s*([أ-يa-dA-D])/i;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], m;
      if ((m = L.match(qRe)) && !optRe.test(L)) {
        if (cur && cur.options.length >= 2) out.push(cur);
        cur = { q: m[2].replace(/\*\*/g, '').trim(), options: [], answer: -1, why: '' };
        continue;
      }
      if (cur && (m = L.match(optRe))) {
        var idx = letterIndex(m[1]);
        if (idx >= 0 && idx < 6) { cur.options.push(m[2].replace(/\*\*/g, '').trim()); continue; }
      }
      if (cur && (m = L.match(ansRe))) {
        var ai2 = letterIndex(m[1]);
        if (ai2 >= 0) cur.answer = ai2;
        var rest = L.replace(ansRe, '').replace(/^[\s\)\.\-:]+/, '').trim();
        if (rest) cur.why = rest;
        continue;
      }
      if (cur && cur.answer >= 0 && L.trim() && !/^[-—#*=]{2,}$/.test(L.trim())) {
        var prose = L.replace(/^[*\-\s]+/, '').trim();
        if (!cur.why) cur.why = prose;
        else if (cur.why.length < 30 && prose.length > cur.why.length + 10) cur.why += ' — ' + prose;
      }
    }
    if (cur && cur.options.length >= 2) out.push(cur);
    return out.filter(function (q) { return q.q && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length; });
  }

  function shuffle(a) {
    var x = a.slice();
    for (var i = x.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = x[i]; x[i] = x[j]; x[j] = t; }
    return x;
  }

  function shuffleOptions(q) {
    var mixed = shuffle(q.options.map(function (_, i) { return i; }));
    var ans = mixed.indexOf(q.answer);
    return { q: q.q, options: mixed.map(function (i) { return q.options[i]; }), answer: ans < 0 ? 0 : ans, why: q.why };
  }

  function pickAnswer(oi) {
    if (S.picked !== null) return;
    if (!S.quiz || !S.quiz[S.qi]) return;
    var q = S.quiz[S.qi];
    if (!q) return;
    S.picked = oi;
    if (oi === q.answer) S.score++;
    S.answers[S.qi] = oi;
    render();
  }

  function nextQuestion() {
    if (S.qi + 1 < S.quiz.length) { S.qi++; S.picked = null; }
    else { S.quizDone = true; recordMisses(); }
    render();
  }

  async function runQuiz() {
    var f = lectureById(S.lectureId);
    if (!f || S.loading === 'quiz') return;
    S.loading = 'quiz'; S.quizErr = ''; S.quiz = null; S.quizPool = null; S.quizReq = null; S.qi = 0; S.picked = null; S.score = 0; S.quizDone = false; render();
    try {
      var bank = await loadBank(f);
      if (bank) {
        S.quizPool = bank.slice(0, 12); S.quiz = null; S.quizWant = Math.min(10, S.quizPool.length);
        S.loading = ''; render();
        return;
      }
      var a = around(f);
      /* The questions come from the lecture and from the subject's sections and past
         exams, so they look like what the exam asks. A row on Drive goes as its download
         link; one of our own files is signed. A file with nothing to read is skipped
         instead of failing the whole set. */
      var sources = [];
      var addSource = function (row, label) {
        if (!row || isVideo(row)) return;
        var ex = externalUrl(row.storage_path);
        if (ex) sources.push({ u: directLink(ex), label: label });
        else if (row.storage_path) sources.push({ path: row.storage_path, label: label });
      };
      addSource(f, 'المحاضرة');
      (a.sections || []).slice(0, 2).forEach(function (x) { addSource(x, 'السكشن'); });
      (a.exams || []).slice(0, 1).forEach(function (x) { addSource(x, 'امتحان سابق'); });
      if (!sources.length) { S.loading = ''; S.tab = 'quiz'; S.quizErr = NO_SOURCE; render(); return; }
      var got = [];
      for (var i = 0; i < sources.length; i++) {
        S.quizSteps = 'بجيب أسئلة من ' + sources[i].label + '…';
        render();
        /* the structured quiz mode returns parsed questions; the old "questions" mode
           returned free prose, which is why this used to fail two times in three */
        for (var attempt = 0; attempt < 2 && got.length < 12; attempt++) {
          try {
            var su = sources[i].u || await signed(sources[i].path);
            var d = await ai({ mode: 'quiz', title: f.title, subject: f.subject, url: su, count: 10 });
            var qs = Array.isArray(d.questions) ? d.questions : parseQuiz(d.text || '');
            if (qs && qs.length) { got = got.concat(qs); break; }
          } catch (e) {}
        }
        if (got.length >= 12) break;
      }
      var seen = {}, uniq = [];
      got.forEach(function (q) {
        var k = q.q.replace(/\s+/g, ' ').slice(0, 80);
        if (!seen[k]) { seen[k] = 1; uniq.push(q); }
      });
      S.quizPool = shuffle(uniq).slice(0, 12).map(shuffleOptions);
      S.quiz = null; S.quizWant = Math.min(10, S.quizPool.length); S.answers = [];
      if (!S.quizPool.length) S.quizErr = 'المساعد مرجّعش أسئلة منظّمة المرة دي. جرّب تاني — عادةً بتنجح من أول محاولة تانية.';
    } catch (e) { S.quizErr = plainAiError(e, f); S.quiz = []; }
    S.loading = ''; S.quizSteps = ''; render();
  }

  async function ask() {
    var el = document.getElementById('askq');
    var q = el ? el.value.trim() : '';
    if (!q || S.chatBusy) return;
    var f = lectureById(S.lectureId);
    S.chatBusy = true;
    el.value = 'سألت…';
    try {
      var extUrl = externalUrl(f.storage_path);
      var u = extUrl ? directLink(extUrl) : await signed(f.storage_path);
      var d = await ai({ mode: 'chat', title: f.title, subject: f.subject, url: u,
        question: 'اكتب بالعربي المصري البسيط، من غير نجوم ولا تنسيق ماركداون (** أو *)، ' +
          'وقوائم قصيرة بس لو لازمة. المصطلحات التقنية تفضل إنجليزي.\n\nسؤالي: ' + q });
      S.chat.push({ q: q, a: d.text || '' });
    } catch (e) { S.chat.push({ q: q, a: plainAiError(e, f) }); }
    S.chatBusy = false;
    render();
  }

  function drivePreview(u) {
    var m = String(u).match(/[-\w]{20,}/);
    if (/drive\.google\.com/.test(u) && m) return 'https://drive.google.com/file/d/' + m[0] + '/preview';
    return u;
  }

  /* a link that stays where it is and plays inside the site: YouTube in YouTube's own
     player, Drive in Drive's, and a direct mp4 as a plain video element. Anything else
     is not a video this page can play. */
  function externalFrom(u) {
    if (isYouTube(u)) { var id = ytId(u); return id ? ytEmbed(id) : ''; }
    if (isDrive(u)) return drivePreview(u);
    if (/\.(mp4|webm|m4v)(\?|#|$)/i.test(u)) return u;
    return '';
  }
  async function insertExternal(lec, extUrl) {
    var row = {
      title: lec.title, subject: lec.subject, category: 'video', academic_year: lec.academic_year,
      owner_id: S.session.user.id, storage_path: 'external:' + extUrl, size_bytes: 0
    };
    var r = await sb.from('files').insert([row]).select();
    if (r.error && /23514|category_check/.test(String(r.error.message || '') + String(r.error.code || ''))) {
      row.category = 'lecture';
      r = await sb.from('files').insert([row]).select();
    }
    return r;
  }

  async function addExternalVideo() {
    var ad = S.adm;
    ad.err = ''; ad.msg = '';
    var u = String(ad.url || '').trim();
    if (!/^https?:\/\//i.test(u)) { ad.err = 'حط لينك http أو https سليم.'; render(); return; }
    if (!ad.lecture) { ad.err = 'اختار المحاضرة الأول.'; render(); return; }
    var lec = lectureById(ad.lecture);
    if (!lec) { ad.err = 'المحاضرة مش موجودة.'; render(); return; }
    var extUrl = externalFrom(u);
    if (!extUrl) {
      ad.err = 'اللينك لازم يكون يوتيوب أو Google Drive أو ملف فيديو مباشر.';
      render(); return;
    }
    ad.busy = true; render();
    var r = await insertExternal(lec, extUrl);
    ad.busy = false;
    if (r.error) { ad.err = r.error.message || 'مش قادر أضيف الفيديو.'; render(); return; }
    ad.msg = 'اتضاف الفيديو على «' + lec.title + '»';
    ad.url = '';
    await loadAll();
    render();
  }

  async function deleteFile(id) {
    var f = lectureById(id);
    if (!f) return;
    S.adm.confirmDel = '';
    S.adm.err = ''; S.adm.msg = '';
    var r = await sb.from('files').delete().eq('id', id);
    if (r.error) { S.adm.err = r.error.message || 'مش قادر أمسح الملف.'; render(); return; }
    if (!isVideo(f)) { try { await sb.storage.from('library').remove([f.storage_path]); } catch (e) {} }
    S.adm.msg = 'اتمسح: ' + f.title;
    await loadAll();
    render();
  }

  async function publishVideo() {
    var p = S.pub;
    p.err = ''; p.msg = '';
    if (!p.url || !/^https?:\/\//i.test(p.url)) { p.err = 'حط لينك http أو https سليم.'; render(); return; }
    if (!p.lecture) { p.err = 'اختار المحاضرة الأول.'; render(); return; }
    var lec = lectureById(p.lecture);
    if (!lec) { p.err = 'المحاضرة مش موجودة.'; render(); return; }
    // a YouTube link plays in YouTube's own player and never gets downloaded; the same
    // goes for Drive. Only a direct video file is pulled onto the server.
    var ext = externalFrom(p.url.trim());
    if (ext) {
      p.busy = true; render();
      var ex = await insertExternal(lec, ext);
      p.busy = false;
      if (ex.error) { p.err = ex.error.message || 'مش قادر أنشر الفيديو.'; render(); return; }
      p.msg = 'اتنشر على «' + lec.title + '» — ' + (isYouTube(p.url) ? 'بيتشغّل بمشغّل يوتيوب' : 'بيتشغّل من مكانه');
      p.url = '';
      await loadAll(); render();
      return;
    }
    if (!/\.(mp4|webm|m4v)(\?|#|$)/i.test(p.url.trim())) {
      p.err = 'اللينك لازم يكون يوتيوب أو Google Drive أو ملف mp4 مباشر.';
      render(); return;
    }
    p.busy = true; render();
    try {
      // prefer the server endpoint: it streams and never holds the video in memory
      var r = await fetch(SB_URL + '/functions/v1/publish-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + (await freshToken()) },
        body: JSON.stringify({ url: p.url, lecture_id: p.lecture })
      });
      if (r.status === 404) {
        await publishVideoClientSide(p);
        return;
      }
      var d = await r.json().catch(function () { return {}; });
      if (!r.ok) throw new Error(d.message || ('فشل: ' + r.status));
      p.msg = 'اتنشر: ' + (d.title || '') + ' · ' + Math.round((d.size || 0) / 1048576) + ' ميجا';
      await loadAll();
    } catch (e) {
      var m = String(e && e.message || '');
      p.err = /fetch|network|cors|Failed/i.test(m)
        ? 'المتصفح مش قادر ينزّل اللينك ده مباشرة (السيرفر بيرفض). النشر من السيرفر هو الحل، وهو مش متفعل لسه.'
        : (m || 'مش قادر أنشر الفيديو.');
    }
    p.busy = false; render();
  }

  async function publishVideoClientSide(p) {
    var lec = lectureById(p.lecture);
    var res = await fetch(p.url);
    if (!res.ok) throw new Error('مش قادر أنزّل اللينك (' + res.status + ')');
    var ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct && ct.indexOf('video') < 0 && ct.indexOf('mp4') < 0) throw new Error('ده مش فيديو');
    var blob = await res.blob();
    if (blob.size > 500 * 1024 * 1024) throw new Error('الفيديو أكبر من 500 ميجا');
    var path = S.session.user.id + '/' + crypto.randomUUID() + '.mp4';
    var up = await sb.storage.from('library').upload(path, blob, { contentType: 'video/mp4' });
    if (up.error) throw up.error;
    var ins = await sb.from('files').insert({
      title: lec.title, subject: lec.subject, category: 'video',
      academic_year: lec.academic_year, owner_id: S.session.user.id,
      storage_path: path, size_bytes: blob.size
    }).select('id').single();
    if (ins.error) { await sb.storage.from('library').remove([path]); throw ins.error; }
    p.msg = 'اتنشر: ' + lec.title + ' · ' + Math.round(blob.size / 1048576) + ' ميجا';
    await loadAll();
  }

  /* Where he stopped last time, from the same plays row the player already writes:
     kind 'lecture' names the file, because a lecture is not a video request. */
  function resumeLecture(fileId) {
    if (!S.session || !S.session.user || !fileId) return Promise.resolve(0);
    try {
      return sb.from('plays').select('position_seconds')
        .eq('user_id', S.session.user.id).eq('kind', 'lecture').eq('file_id', fileId)
        .order('updated_at', { ascending: false }).limit(1)
        .then(function (r) { return (r && r.data && r.data[0] && Number(r.data[0].position_seconds)) || 0; },
              function () { return 0; });
    } catch (e) { return Promise.resolve(0); }
  }

  /* A re-render (the explanation still streaming in) used to replace the video element
     and drop the student back to 0:00. The last position and speed of every mounted
     player are kept here, so a fresh element comes back where the old one was. */
  var LEC_KEEP = {};
  /* ±10 ثواني على كل فيديو. الطالب اللي عايز يعيد جملة واحدة مش المفروض يدوّر على
     مكانها في الشريط؛ الزرّين بيتضافوا مرة واحدة لكل مشغّل وتحت الفيديو. */
  function seekBy(v, d) {
    if (!v) return;
    try {
      var t = (Number(v.currentTime) || 0) + d;
      var dur = isFinite(v.duration) && v.duration > 0 ? v.duration : null;
      if (dur !== null) t = Math.min(t, Math.max(0, dur - 0.25));
      v.currentTime = Math.max(0, t);
    } catch (e) {}
  }
  function mountSeeks() {
    document.querySelectorAll('video').forEach(function (v) {
      if (v.getAttribute('data-seek') === '1') return;
      var host = v.parentNode;
      if (!host) return;
      v.setAttribute('data-seek', '1');
      var bar = document.createElement('div');
      bar.className = 'seek-bar';
      bar.innerHTML = '<button type="button" class="seek-btn" data-seek-back aria-label="رجّع ١٠ ثواني">−١٠ ث</button>' +
        '<button type="button" class="seek-btn" data-seek-fwd aria-label="قدّم ١٠ ثواني">+١٠ ث</button>';
      host.insertBefore(bar, v.nextSibling);
      bar.querySelector('[data-seek-back]').onclick = function () { seekBy(v, -10); };
      bar.querySelector('[data-seek-fwd]').onclick = function () { seekBy(v, 10); };
    });
  }

  function mountLecturePlayers() {
    document.querySelectorAll('[data-lecplayer]').forEach(function (node) {
      var key = node.getAttribute('data-lecplayer');
      var f = lectureById(node.getAttribute('data-lecid'));
      if (!f) return;
      var ep = extParts(externalUrl(f));
      if (!ep.src) return;
      var parts = [{ url: ep.src, light: ep.light, poster: ep.poster, chapters: parseChapters(ep.chapters) }];
      try {
        wireSeqPlayer(parts, key, { kind: 'lecture', subject_key: f.subject, file_id: f.id });
      } catch (e) {
        /* the page must never lose a video to a player bug: fall back to its own controls */
        node.innerHTML = '<video controls playsinline preload="metadata" src="' + esc(ep.src) + '"></video>';
        return;
      }
      var live = document.getElementById('seq-video-' + key);
      if (live) {
        var remember = function () {
          if (!live || !isFinite(live.currentTime)) return;
          LEC_KEEP[key] = { t: live.currentTime, rate: live.playbackRate, playing: !live.paused && !live.ended, at: Date.now() };
        };
        ['timeupdate', 'pause', 'play', 'ratechange', 'seeked', 'ended'].forEach(function (ev) { live.addEventListener(ev, remember); });
        if (!LEC_KEEP[key] || (Date.now() - LEC_KEEP[key].at) > 600000) remember();
      }
      resumeLecture(f.id).then(function (pos) {
        var v = document.getElementById('seq-video-' + key);
        if (!v) return;
        var keep = LEC_KEEP[key];
        if (keep && keep.at && (Date.now() - keep.at) < 600000 && keep.t > 1) {
          /* this element was re-created under the student: put it back where it was */
          var back = function () {
            if (!(v.duration > 0)) return;
            v.currentTime = Math.min(keep.t, Math.max(0, v.duration - 2));
            if (keep.rate) v.playbackRate = keep.rate;
            if (keep.playing) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
          };
          if (v.readyState >= 1) back();
          else v.addEventListener('loadedmetadata', function onceKeep() { v.removeEventListener('loadedmetadata', onceKeep); back(); });
          return;
        }
        if (!(pos > 20)) return;
        var apply = function () {
          if (!(v.duration > 0) || pos > v.duration - 45) return;
          v.currentTime = pos;
          if (node.querySelector('.seq-resume')) return;
          var note = document.createElement('div');
          note.className = 'hint seq-resume';
          note.innerHTML = 'كمّل من <span dir="ltr">' + fmtClock(pos) + '</span> · ' +
            '<button type="button" class="btn ghost sm">من الأول</button>';
          var btn = note.querySelector('button');
          if (btn) btn.onclick = function () { v.currentTime = 0; note.remove(); };
          node.appendChild(note);
        };
        if (v.readyState >= 1) apply();
        else v.addEventListener('loadedmetadata', function once() { v.removeEventListener('loadedmetadata', once); apply(); });
      });
    });
  }

  function mountVideoPosters() {
    document.querySelectorAll('.vid-drive[data-src]').forEach(function (fr) {
      var b = fr.querySelector('.vid-play');
      if (!b) return;
      b.onclick = function () {
        fr.innerHTML = '<iframe src="' + fr.getAttribute('data-src') + '?autoplay=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="no-referrer"></iframe>';
      };
    });
  }

  async function mountVideos() {
    var nodes = document.querySelectorAll('.vid');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var id = node.getAttribute('data-vid');
      var f = lectureById(id);
      var el = node.querySelector('video');
      if (!f || !el) continue;
      if (el.getAttribute('data-drive') && !el.getAttribute('data-fb')) {
        el.setAttribute('data-fb', '1');
        el.addEventListener('error', function () {
          var host = this.parentNode;
          var fr = document.createElement('div');
          fr.className = 'vid-frame';
          fr.innerHTML = '<iframe src="' + drivePreview(this.getAttribute('data-drive')) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy" referrerpolicy="no-referrer"></iframe>';
          if (host) host.replaceChild(fr, this);
        });
      }
      if (el.getAttribute('src') || externalUrl(f)) continue;
      try {
        var u = await signed(f.storage_path);
        el.src = u;
      } catch (e) {
        node.querySelector('.vid-meta').insertAdjacentHTML('beforeend', '<small> · مش قادر أفتح الفيديو</small>');
      }
    }
  }

  /* the reader library is 375 KB and used to start downloading on the click that
     opens the file. Warming it as soon as a lecture with a document is on screen
     takes that off the first page's critical path. */
  function warmPdfLib() {
    if (window.__pdfLibWarm) return;
    window.__pdfLibWarm = true;
    [['script', './pdfjs/pdf.min.js'], ['script', './pdfjs/pdf.worker.min.js']].forEach(function (x) {
      var l = document.createElement('link');
      l.rel = 'prefetch'; l.as = x[0]; l.href = x[1];
      document.head.appendChild(l);
    });
  }

  /* «نزّل الملف»: our own files live in a private bucket, so a plain link cannot save
     them — the button asks for a short signed link that the browser saves instead of
     opening. Anything hosted elsewhere is just its own link.
     The save itself goes through a real <a download>, not window.open: a popup opened
     after the await has lost the tap, and phones (iOS Safari above all) block it, so
     the button looked dead on a phone while it worked on a laptop. */
  function saveUrl(url, name) {
    var a = document.createElement('a');
    a.href = url;
    if (name) a.setAttribute('download', name);
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 2000);
  }

  async function downloadFile(f) {
    if (!f) return;
    var path = String(f.storage_path || '');
    var name = String(f.title || 'file').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'file';
    S.fileErr = '';
    if (/^external:/i.test(path) || /^https?:/i.test(String(f.source_url || ''))) {
      var u = String(externalUrl(f) || path.replace(/^external:/i, '')).split('#')[0];
      /* a Drive /preview link opens a viewer, not the file; the uc link saves it */
      var dv = /drive\.google\.com\/file\/d\/([-\w]{10,})/.exec(u);
      if (dv) u = 'https://drive.google.com/uc?export=download&id=' + dv[1];
      if (!u) { S.fileErr = 'مش لاقي لينك للملف ده.'; render(); return; }
      saveUrl(u, name);
      return;
    }
    var ext = (path.match(/\.[a-z0-9]{2,5}$/i) || [''])[0];
    var r = await sb.storage.from('library').createSignedUrl(path, 300, { download: name + ext });
    var url = r && r.data && r.data.signedUrl;
    if (!url) { S.fileErr = (r && r.error && r.error.message) || 'مش قادر أنزّل الملف.'; render(); return; }
    saveUrl(url, name + ext);
  }

  async function mountPdf() {
    var host = document.getElementById('pdfhost');
    var f = lectureById(S.lectureId);
    if (!host || !f || !window.mountPdfViewer) return;
    warmPdfLib();
    try {
      var u = await signed(f.storage_path);
      window.mountPdfViewer({ container: host, url: u, title: f.title, size: f.size_bytes || 0, onNeedUrl: function () { return signed(f.storage_path); } });
    } catch (e) {
      /* a lecture that exists only as an explainer video has no file yet: say so
         plainly instead of showing a failure the student cannot act on */
      host.innerHTML = '<div class="empty">' + (String(f.storage_path || '').trim() ? 'مش قادر أفتح الملف.' : 'ملف المحاضرة لسه مش موجود.') + '</div>';
    }
  }

  boot();
})();
