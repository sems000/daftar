/* daftar — PDF.js reading view.
   Continuous scroll: every page is a slot in one column, pages render lazily as
   they come near the viewport. Fit-to-width on open, our own zoom, page counter
   that follows the scroll, and a retry path for an expired signed URL. */
(function () {
  var SELF = (document.currentScript && document.currentScript.src) || '';
  var CDN = SELF ? SELF.replace(/[^/]*$/, '') + 'pdfjs/' : './pdfjs/';
  var CDN_FALLBACK = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var ASSET = 'https://unpkg.com/pdfjs-dist@3.11.174/';
  var libPromise = null;
  window.loadPdfLib = function () { return loadLib(); };

  function loadLib() {
    if (libPromise) return libPromise;
    libPromise = new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      function fromFallback() {
        var f = document.createElement('script');
        f.src = CDN_FALLBACK + 'pdf.min.js';
        f.onload = function () {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN_FALLBACK + 'pdf.worker.min.js';
          resolve(window.pdfjsLib);
        };
        f.onerror = function () { reject(new Error('cdn')); };
        document.head.appendChild(f);
      }
      var s = document.createElement('script');
      s.src = CDN + 'pdf.min.js';
      s.onload = function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js';
        resolve(window.pdfjsLib);
      };
      s.onerror = fromFallback;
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

  /* opts: { container, url, onNeedUrl } */
  /* Above this size the browser's own PDF viewer is used instead of pdf.js: the
     storage CORS does not expose Content-Range, so pdf.js cannot fetch ranges and
     ends up downloading the whole book before page one shows. The native viewer
     asks the server for ranges itself. */
  var NATIVE_MIN = 8 * 1024 * 1024;
  /* iOS (Safari, and every in-app browser on an iPhone, since they are all WebKit)
     does not render a PDF inside an iframe: it shows the first page only or offers
     a download. There pdf.js stays, even for the big books. */
  function iosBrowser() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  }
  window.mountPdfViewer = function (opts) {
    var opts0 = opts || {};
    var host = opts.container;
    host.innerHTML = '';
    host.classList.add('pdfv');
    if (opts0.size && opts0.size > NATIVE_MIN && opts0.url && !iosBrowser()) {
      var nbar = el('div', 'pdfv-bar');
      var nfs = el('button', 'link-btn', 'ملء الصفحة');
      nfs.onclick = function () {
        var fr = host.querySelector('iframe');
        if (!fr) return;
        var req = fr.requestFullscreen || fr.webkitRequestFullscreen;
        if (req) { try { req.call(fr); } catch (e) { window.open(opts0.url, '_blank', 'noopener'); } }
        else window.open(opts0.url, '_blank', 'noopener');
      };
      var nopen = el('a', 'link-btn', 'فتح في تاب');
      nopen.href = opts0.url; nopen.target = '_blank'; nopen.rel = 'noopener';
      nbar.appendChild(el('span', 'pdfv-gap'));
      nbar.appendChild(nfs);
      nbar.appendChild(nopen);
      var frame = document.createElement('iframe');
      frame.className = 'pdfv-native';
      frame.title = opts0.title || 'PDF';
      frame.src = opts0.url;
      host.appendChild(nbar);
      host.appendChild(frame);
      return;
    }

    var bar = el('div', 'pdfv-bar');
    var zoomOut = el('button', 'icon-btn', '−');
    var zoomIn = el('button', 'icon-btn', '+');
    var fit = el('button', 'link-btn', 'ملء العرض');
    var full = el('button', 'link-btn', 'ملء الصفحة');
    full.setAttribute('title', 'الملف على قد الشاشة');
    full.onclick = function () {
      if (document.fullscreenElement || document.webkitFullscreenElement) {
        (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
        return;
      }
      var t = host;
      var req = t.requestFullscreen || t.webkitRequestFullscreen;
      if (req) {
        try { var r = req.call(t); if (r && r.catch) r.catch(function () { window.open(opts0.url, '_blank', 'noopener'); }); }
        catch (e) { window.open(opts0.url, '_blank', 'noopener'); }
      } else {
        /* iOS Safari has no fullscreen for a div: the raw file in a new tab */
        window.open(opts0.url, '_blank', 'noopener');
      }
    };
    var prev = el('button', 'icon-btn', '‹');
    var next = el('button', 'icon-btn', '›');
    var pageInput = el('input', 'pdfv-page');
    pageInput.type = 'text';
    pageInput.inputMode = 'numeric';
    pageInput.setAttribute('aria-label', 'رقم الصفحة');
    var count = el('span', 'pdfv-count', '—');
    var zoomLabel = el('span', 'pdfv-zoom', '100%');
    var msg = el('div', 'pdfv-msg');

    var loader = el('div', 'pdfv-loading');
    var spinner = el('div', 'pdfv-spinner');
    var loaderTitle = el('p', 'pdfv-loading-title', 'بفتح الملف...');
    var loaderName = el('p', 'pdfv-loading-name', opts.title || '');
    var loaderPct = el('p', 'pdfv-loading-pct', '');
    loader.appendChild(spinner);
    loader.appendChild(loaderTitle);
    loader.appendChild(loaderName);
    loader.appendChild(loaderPct);

    bar.appendChild(el('span', 'pdfv-gap'));
    bar.appendChild(zoomOut);
    bar.appendChild(zoomLabel);
    bar.appendChild(zoomIn);
    bar.appendChild(fit);
    bar.appendChild(full);
    bar.appendChild(el('span', 'pdfv-gap'));
    bar.appendChild(prev);
    bar.appendChild(count);
    bar.appendChild(pageInput);
    bar.appendChild(next);

    var stage = el('div', 'pdfv-stage');
    var column = el('div', 'pdfv-column');
    stage.appendChild(column);
    stage.appendChild(loader);
    host.appendChild(bar);
    host.appendChild(stage);
    host.appendChild(msg);

    var pdf = null;
    var url = opts.url;
    var zoom = 1;
    var baseW = 0;          // css width of a page at zoom 1
    var current = 1;
    var slots = [];
    var rendered = [];
    var rendering = {};
    var io = null;
    var defaultAspect = 1.294;
    var tops = [];
    var ticking = false;

    var ctrls = [zoomOut, zoomIn, fit, prev, next, pageInput];

    function setControls(enabled) {
      for (var i = 0; i < ctrls.length; i++) ctrls[i].disabled = !enabled;
      host.classList.toggle('pdfv-busy', !enabled);
    }

    function setLoading(on, pct) {
      loader.hidden = !on;
      if (on) {
        loaderTitle.textContent = 'بفتح الملف...';
        loaderPct.textContent = pct ? ('خلصنا ' + pct + '%') : 'بنجهّز الصفحات، الملفات الكبيرة بتاخد وقت';
      }
      setControls(!on);
      if (on) { count.textContent = '—'; }
    }

    function fail(kind) {
      loader.hidden = true;
      setControls(true);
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

    function pageWidth() {
      var avail = stage.clientWidth - 16;
      return Math.max(160, avail > 0 ? avail : 320) * zoom;
    }

    function layout() {
      baseW = pageWidth();
      for (var i = 0; i < slots.length; i++) {
        var s = slots[i];
        if (s.aspect) {
          s.node.style.width = Math.floor(baseW) + 'px';
          s.node.style.height = Math.floor(baseW * s.aspect) + 'px';
        }
      }
    }

    function renderPage(i) {
      if (!pdf || i < 0 || i >= slots.length) return;
      if (rendered[i] || rendering[i]) return;
      rendering[i] = true;
      var s = slots[i];
      pdf.getPage(i + 1).then(function (pg) {
        var vp1 = pg.getViewport({ scale: 1 });
        s.aspect = vp1.height / vp1.width;
        s.node.style.width = Math.floor(baseW) + 'px';
        s.node.style.height = Math.floor(baseW * s.aspect) + 'px';
        var scale = baseW / vp1.width;
        var vp = pg.getViewport({ scale: scale });
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        var canvas = s.node.querySelector('canvas');
        if (!canvas) { canvas = document.createElement('canvas'); s.node.appendChild(canvas); }
        canvas.width = Math.floor(vp.width * dpr);
        canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = Math.floor(vp.width) + 'px';
        canvas.style.height = Math.floor(vp.height) + 'px';
        var ctx = canvas.getContext('2d');
        return pg.render({
          canvasContext: ctx,
          viewport: vp,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null
        }).promise.then(function () {
          rendered[i] = true;
          rendering[i] = false;
          clearFail();
          if (i === 0) loader.hidden = true;
          if (i < 3 || i % 50 === 0) measure();
        });
      }).catch(function () {
        rendering[i] = false;
        fail('error');
      });
    }

    function clearRendered() {
      rendered = [];
      rendering = {};
      for (var i = 0; i < slots.length; i++) {
        var c = slots[i].node.querySelector('canvas');
        if (c) c.remove();
      }
    }

    function measure() {
      tops = new Array(slots.length);
      var base = column.offsetTop;
      for (var i = 0; i < slots.length; i++) {
        tops[i] = slots[i].node.offsetTop - base;
      }
    }

    function nearPages() {
      // rendering is driven by the IntersectionObserver; this only primes the
      // first screen when the observer has not fired yet
      if (!slots.length) return;
      var top = stage.scrollTop;
      var h = stage.clientHeight;
      for (var i = 0; i < slots.length; i++) {
        var t = tops[i] != null ? tops[i] : slots[i].node.offsetTop - column.offsetTop;
        if (t > top + h * 1.5) break;
        if (t + (slots[i].node.offsetHeight || h) > top - h) renderPage(i);
      }
    }

    function syncCounter() {
      if (!slots.length) return;
      var top = stage.scrollTop + 40;
      var lo = 0, hi = slots.length - 1, best = 0;
      while (lo <= hi) {
        var mid = (lo + hi) >> 1;
        var t = tops[mid] != null ? tops[mid] : 0;
        if (t <= top) { best = mid; lo = mid + 1; } else { hi = mid - 1; }
      }
      current = best + 1;
      if (document.activeElement !== pageInput) pageInput.value = String(current);
      count.textContent = current + ' / ' + slots.length;
    }

    function go(n) {
      if (!pdf) return;
      var target = Math.min(Math.max(1, n | 0), slots.length);
      var node = slots[target - 1].node;
      stage.scrollTop = (tops[target - 1] != null ? tops[target - 1] : node.offsetTop - column.offsetTop) - 8;
      current = target;
      pageInput.value = String(target);
      count.textContent = target + ' / ' + slots.length;
      nearPages();
    }

    function build() {
      column.innerHTML = '';
      slots = [];
      for (var i = 0; i < pdf.numPages; i++) {
        var n = el('div', 'pdfv-page-slot');
        n.setAttribute('data-page', String(i + 1));
        slots.push({ node: n, aspect: defaultAspect });
        column.appendChild(n);
      }
      layout();
      measure();
      syncCounter();
      nearPages();
      if (window.IntersectionObserver) {
        if (io) io.disconnect();
        io = new IntersectionObserver(function (entries) {
          for (var k = 0; k < entries.length; k++) {
            var e = entries[k];
            if (!e.isIntersecting) continue;
            var idx = parseInt(e.target.getAttribute('data-page'), 10) - 1;
            renderPage(idx);
            renderPage(idx + 1);
            renderPage(idx - 1);
          }
        }, { root: stage, rootMargin: '600px 0px' });
        for (var j = 0; j < slots.length; j++) io.observe(slots[j].node);
      }
    }

    function open() {
      clearFail();
      msg.hidden = true;
      setLoading(true, 0);
      return loadLib().then(function (lib) {
        var opts = {
          url: url,
          withCredentials: false,
          cMapUrl: ASSET + 'cmaps/',
          cMapPacked: true,
          standardFontDataUrl: ASSET + 'standard_fonts/',
          disableFontFace: true,
          disableAutoFetch: true,
          disableStream: false,
          rangeChunkSize: 262144
        };
        // Progressive loading over byte ranges. Storage serves 206s, but its CORS
        // does not expose Content-Range, so pdf.js cannot work out the file length
        // on its own; we hand it the length and fetch the chunks ourselves.
        if (false && lib.PDFDataRangeTransport && opts0.size) { // range transport rendered blank pages against these signed URLs; kept for a later retry
          var CHUNK = 65536;
          var transport = new lib.PDFDataRangeTransport(opts0.size, new Uint8Array(0));
          transport.requestDataRange = function (begin, end) {
            var to = Math.min(end, opts0.size) - 1;
            if (to < begin) { transport.onDataRange(begin, new Uint8Array(0)); return; }
            fetch(url, { headers: { Range: 'bytes=' + begin + '-' + to } })
              .then(function (r) { return r.arrayBuffer(); })
              .then(function (buf) { transport.onDataRange(begin, new Uint8Array(buf)); })
              .catch(function () { transport.onDataRange(begin, new Uint8Array(0)); });
          };
          opts = {
            range: transport,
            length: opts0.size,
            disableAutoFetch: true,
            disableStream: true,
            cMapUrl: ASSET + 'cmaps/',
            cMapPacked: true,
            standardFontDataUrl: ASSET + 'standard_fonts/',
            disableFontFace: true
          };
        }
        var task = lib.getDocument(opts);
        if (task.onProgress) {
          task.onProgress = function (p) {
            if (!p || !p.total) return;
            var pct = Math.min(99, Math.round((p.loaded / p.total) * 100));
            if (pct > 0) loaderPct.textContent = 'نزّلنا ' + pct + '% من الملف';
          };
        }
        return task.promise;
      }).then(function (doc) {
        pdf = doc;
        zoom = 1;
        zoomLabel.textContent = '100%';
        count.textContent = '1 / ' + doc.numPages;
        setControls(true);
        /* a determinate line beats "big files take a while": we know how many pages
           there are before the first one is painted */
        loaderPct.textContent = 'بجهّز صفحة 1 من ' + doc.numPages;
        return doc.getPage(1).then(function (pg) {
          var vp = pg.getViewport({ scale: 1 });
          defaultAspect = vp.height / vp.width;
          build();
        }).catch(function () { build(); });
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
        var keep = current;
        return open().then(function () { if (keep > 1) go(keep); });
      }).catch(function () { fail('error'); });
    }

    prev.addEventListener('click', function () { go(current - 1); });
    next.addEventListener('click', function () { go(current + 1); });
    zoomIn.addEventListener('click', function () {
      zoom = Math.min(zoom * 1.25, 6);
      zoomLabel.textContent = Math.round(zoom * 100) + '%';
      var keep = current;
      clearRendered(); layout(); measure(); nearPages(); go(keep);
    });
    zoomOut.addEventListener('click', function () {
      zoom = Math.max(zoom / 1.25, 0.25);
      zoomLabel.textContent = Math.round(zoom * 100) + '%';
      var keep = current;
      clearRendered(); layout(); measure(); nearPages(); go(keep);
    });
    fit.addEventListener('click', function () {
      zoom = 1;
      zoomLabel.textContent = '100%';
      var keep = current;
      clearRendered(); layout(); measure(); nearPages(); go(keep);
    });
    pageInput.addEventListener('change', function () { go(parseInt(pageInput.value, 10) || current); });
    pageInput.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); go(parseInt(pageInput.value, 10) || current); }
    });
    stage.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; syncCounter(); });
    }, { passive: true });
    window.addEventListener('resize', function () {
      if (!pdf) return;
      var keep = current;
      clearRendered(); layout(); measure(); nearPages(); go(keep);
    });

    open();

    return {
      destroy: function () {
        try { if (pdf) pdf.destroy(); } catch (e) {}
        host.innerHTML = '';
      },
      go: go,
      retry: retry
    };
  };
})();
