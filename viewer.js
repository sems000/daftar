/* daftar — PDF.js reading view.
   Renders one page at a time into a canvas, fit-to-width on open, with our own
   zoom, page navigation and a retry path for an expired signed URL. */
(function () {
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var CDN = SELF ? SELF.replace(/[^/]*$/, '') + 'pdfjs/' : './pdfjs/';
  var CDN_FALLBACK = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var libPromise = null;

  function loadLib() {
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      var s = document.createElement('script');
      s.src = CDN + 'pdf.min.js';
      s.onload = function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      s.onerror = function () {
        var f = document.createElement('script');
        f.src = CDN_FALLBACK + 'pdf.min.js';
        f.onload = function () {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN_FALLBACK + 'pdf.worker.min.js';
          resolve(window.pdfjsLib);
        };
        f.onerror = function () { reject(new Error('cdn')); };
        document.head.appendChild(f);
      };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* opts: { container, url, onNeedUrl }  — onNeedUrl returns a Promise<string> of a fresh URL */
  window.mountPdfViewer = function (opts) {
    var host = opts.container;
    host.innerHTML = '';
    host.classList.add('pdfv');

    var bar = el('div', 'pdfv-bar');
    var zoomOut = el('button', 'icon-btn', '−');
    var zoomIn = el('button', 'icon-btn', '+');
    var fit = el('button', 'link-btn', 'ملء العرض');
    var prev = el('button', 'icon-btn', '‹');
    var next = el('button', 'icon-btn', '›');
    var pageInput = el('input', 'pdfv-page');
    pageInput.type = 'text';
    pageInput.inputMode = 'numeric';
    pageInput.setAttribute('aria-label', 'رقم الصفحة');
    var count = el('span', 'pdfv-count', '—');
    var zoomLabel = el('span', 'pdfv-zoom', '100%');
    var msg = el('div', 'pdfv-msg');

    pageInput.style.width = '52px';
    bar.appendChild(el('span', 'pdfv-gap'));
    bar.appendChild(zoomOut);
    bar.appendChild(zoomLabel);
    bar.appendChild(zoomIn);
    bar.appendChild(fit);
    bar.appendChild(el('span', 'pdfv-gap'));
    bar.appendChild(prev);
    bar.appendChild(count);
    bar.appendChild(pageInput);
    bar.appendChild(next);

    var stage = el('div', 'pdfv-stage');
    var canvas = document.createElement('canvas');
    stage.appendChild(canvas);
    host.appendChild(bar);
    host.appendChild(stage);
    host.appendChild(msg);

    var pdf = null;
    var page = 1;
    var scale = 1;           // 1 = fit to width
    var zoom = 1;            // user multiplier on top of fit
    var rendering = false;
    var again = false;
    var url = opts.url;

    function fail(kind) {
      msg.hidden = false;
      msg.innerHTML = '';
      var p = el('p', null, kind === 'expired'
        ? 'الرابط انتهت صلاحيته (بيخلص بعد ساعة). اضغط تحديث ونكمل من نفس الصفحة.'
        : 'مش قادر أفتح الملف دلوقتي. جرّب تحديث.');
      var b = el('button', 'primary', 'حدّث الملف');
      b.addEventListener('click', function () { retry(); });
      msg.appendChild(p);
      msg.appendChild(b);
    }

    function clearFail() { msg.hidden = true; msg.innerHTML = ''; }

    function fitScale(pg) {
      var vp = pg.getViewport({ scale: 1 });
      var avail = stage.clientWidth - 16;
      if (avail < 120) avail = stage.clientWidth || 320;
      return avail / vp.width;
    }

    function render() {
      if (!pdf) return;
      if (rendering) { again = true; return; }
      rendering = true;
      pdf.getPage(page).then(function (pg) {
        var base = fitScale(pg) * zoom;
        var vp = pg.getViewport({ scale: base });
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.floor(vp.width * dpr);
        canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = Math.floor(vp.width) + 'px';
        canvas.style.height = Math.floor(vp.height) + 'px';
        var ctx = canvas.getContext('2d');
        return pg.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
      }).then(function () {
        rendering = false;
        clearFail();
        pageInput.value = String(page);
        count.textContent = '/ ' + pdf.numPages;
        zoomLabel.textContent = Math.round(zoom * 100) + '%';
        if (again) { again = false; render(); }
      }).catch(function () {
        rendering = false;
        fail('error');
      });
    }

    function go(n) {
      if (!pdf) return;
      var target = Math.min(Math.max(1, n | 0), pdf.numPages);
      if (target === page) { pageInput.value = String(page); return; }
      page = target;
      stage.scrollTop = 0;
      render();
    }

    function open() {
      clearFail();
      msg.hidden = true;
      return loadLib().then(function (lib) {
        return lib.getDocument({ url: url, withCredentials: false }).promise;
      }).then(function (doc) {
        pdf = doc;
        page = 1;
        zoom = 1;
        count.textContent = '/ ' + doc.numPages;
        zoomLabel.textContent = '100%';
        render();
      }).catch(function (e) {
        var s = String(e && (e.name + ' ' + e.message));
        fail(/MissingPDF|UnexpectedResponse|403|404|expired/i.test(s) ? 'expired' : 'error');
      });
    }

    function retry() {
      if (!opts.onNeedUrl) return open();
      msg.hidden = true;
      opts.onNeedUrl().then(function (fresh) {
        url = fresh;
        var keep = page;
        return open().then(function () { if (keep > 1) go(keep); });
      }).catch(function () { fail('error'); });
    }

    prev.addEventListener('click', function () { go(page - 1); });
    next.addEventListener('click', function () { go(page + 1); });
    zoomIn.addEventListener('click', function () { zoom = Math.min(zoom * 1.25, 6); render(); });
    zoomOut.addEventListener('click', function () { zoom = Math.max(zoom / 1.25, 0.25); render(); });
    fit.addEventListener('click', function () { zoom = 1; render(); });
    pageInput.addEventListener('change', function () { go(parseInt(pageInput.value, 10) || page); });
    pageInput.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); go(parseInt(pageInput.value, 10) || page); } });
    window.addEventListener('resize', function () { if (pdf) render(); });
    if (window.ResizeObserver) {
      var lastW = 0;
      new ResizeObserver(function () {
        var w = stage.clientWidth;
        if (pdf && Math.abs(w - lastW) > 8) { lastW = w; render(); }
      }).observe(stage);
    }

    open();

    return {
      destroy: function () { try { if (pdf) pdf.destroy(); } catch (e) {} host.innerHTML = ''; },
      go: go,
      retry: retry
    };
  };
})();
