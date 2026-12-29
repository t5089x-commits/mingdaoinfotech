/* 共用排序動畫引擎 sortviz.js
 * 用法：在頁面放  <div class="sortviz2" data-algo="bubble" data-n="18"></div>
 *       data-algo: bubble | selection | insertion | quick | merge
 *       data-n   : 長條數量（預設 18）
 * 會即時跑演算法、用長條高度呈現，支援 自動播放／下一步／換一組／速度／比較‧搬移次數。
 */
(function () {
  "use strict";
  if (window.__sortvizInit) return; window.__sortvizInit = true;

  var CSS = ''
    + '.sv2{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:14px 14px 12px;margin:14px 0;box-shadow:var(--shadow)}'
    + '.sv2-stage{display:flex;align-items:flex-end;gap:3px;height:180px;padding:0 2px}'
    + '.sv2-col{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:stretch;height:100%}'
    + '.sv2-bar{background:var(--brand-soft);border:1.5px solid var(--brand);border-bottom:none;border-radius:4px 4px 0 0;transition:height .08s linear,background .08s,border-color .08s}'
    + '.sv2-bar.cmp{background:var(--warn);border-color:var(--warn)}'
    + '.sv2-bar.swp{background:var(--danger);border-color:var(--danger)}'
    + '.sv2-bar.piv{background:var(--accent);border-color:var(--accent)}'
    + '.sv2-bar.wr{background:var(--danger);border-color:var(--danger)}'
    + '.sv2-bar.done{background:var(--ok);border-color:var(--ok)}'
    + '.sv2-num{font-family:var(--mono);font-size:.68rem;color:var(--text-soft);text-align:center;margin-top:3px;font-weight:700}'
    + '.sv2-ctrl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}'
    + '.sv2-btn{font:inherit;font-weight:700;font-size:.86rem;border:1px solid var(--border);border-radius:999px;padding:7px 15px;cursor:pointer;background:var(--surface-2);color:var(--text)}'
    + '.sv2-btn.primary{background:var(--brand);color:#fff;border-color:var(--brand)}'
    + '.sv2-btn:disabled{opacity:.4;cursor:default}'
    + '.sv2-speed{accent-color:var(--brand);vertical-align:middle}'
    + '.sv2-stat{display:flex;gap:16px;flex-wrap:wrap;margin-top:10px;font-size:.9rem;color:var(--text-soft)}'
    + '.sv2-stat b{color:var(--brand-strong);font-family:var(--mono)}'
    + '.sv2-legend{display:flex;gap:14px;flex-wrap:wrap;font-size:.72rem;color:var(--text-faint);margin-top:8px}'
    + '.sv2-legend i{width:12px;height:12px;border-radius:3px;display:inline-block;vertical-align:-2px;margin-right:4px}'
    + '.sv2-note{font-size:.86rem;color:var(--text-soft);margin-top:8px;min-height:1.3em}'
    + '.svr-row{display:flex;align-items:center;gap:10px;margin:7px 0}'
    + '.svr-name{width:92px;flex:none;font-weight:700;font-size:.88rem;color:var(--text)}'
    + '.svr-track{flex:1;background:var(--surface-2);border-radius:6px;height:26px;overflow:hidden}'
    + '.svr-fill{display:block;height:100%;border-radius:6px;transition:width .35s;min-width:2px}'
    + '.svr-fill.n2{background:var(--danger)}'
    + '.svr-fill.nlogn{background:var(--ok)}'
    + '.svr-cnt{width:132px;flex:none;font-family:var(--mono);font-weight:800;font-size:.88rem;color:var(--text)}';
  var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  function shuffled(n) {
    var a = []; for (var i = 1; i <= n; i++) a.push(i);
    for (var k = n - 1; k > 0; k--) { var j = Math.floor(Math.random() * (k + 1)); var t = a[k]; a[k] = a[j]; a[j] = t; }
    return a;
  }

  /* ---- 各演算法：即時跑並記錄每一步 frame ---- */
  function frameOf(a, hi, cmp, mov, sorted, note) {
    return { a: a.slice(), hi: hi || {}, cmp: cmp, mov: mov, sorted: sorted.slice(), note: note || '' };
  }
  function build(algo, a0) {
    var a = a0.slice(), n = a.length, F = [], cmp = 0, mov = 0;
    var sorted = []; for (var i = 0; i < n; i++) sorted.push(false);
    function push(hi, note) { F.push(frameOf(a, hi, cmp, mov, sorted, note)); }
    push({}, '初始資料');

    if (algo === 'bubble') {
      for (var end = n - 1; end > 0; end--) {
        for (var i = 0; i < end; i++) {
          cmp++; push({ cmp: [i, i + 1] }, '比較相鄰兩根');
          if (a[i] > a[i + 1]) { var t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; mov++; push({ swp: [i, i + 1] }, '左邊比較大 → 交換'); }
        }
        sorted[end] = true;
      }
      sorted[0] = true;
    } else if (algo === 'selection') {
      for (var i2 = 0; i2 < n - 1; i2++) {
        var m = i2;
        for (var j = i2 + 1; j < n; j++) { cmp++; push({ cmp: [m, j], piv: i2 }, '掃描找最小值'); if (a[j] < a[m]) m = j; }
        if (m !== i2) { var t2 = a[i2]; a[i2] = a[m]; a[m] = t2; mov++; push({ swp: [i2, m] }, '把最小值換到前面'); }
        sorted[i2] = true;
      }
      sorted[n - 1] = true;
    } else if (algo === 'insertion') {
      sorted[0] = true;
      for (var i3 = 1; i3 < n; i3++) {
        var j3 = i3;
        while (j3 > 0) {
          cmp++; push({ cmp: [j3 - 1, j3] }, '跟左邊已排序的比較');
          if (a[j3 - 1] > a[j3]) { var t3 = a[j3 - 1]; a[j3 - 1] = a[j3]; a[j3] = t3; mov++; push({ swp: [j3 - 1, j3] }, '比較大 → 往前搬'); j3--; }
          else break;
        }
      }
      for (var s = 0; s < n; s++) sorted[s] = true;
    } else if (algo === 'quick') {
      (function qs(lo, hi2) {
        if (lo > hi2) return;
        if (lo === hi2) { sorted[lo] = true; return; }
        var pivot = a[hi2], i4 = lo;
        push({ piv: hi2 }, '選最右邊 ' + pivot + ' 當基準(pivot)');
        for (var j4 = lo; j4 < hi2; j4++) {
          cmp++; push({ cmp: [j4], piv: hi2 }, '和基準比大小');
          if (a[j4] < pivot) { if (i4 !== j4) { var t4 = a[i4]; a[i4] = a[j4]; a[j4] = t4; mov++; push({ swp: [i4, j4], piv: hi2 }, '比基準小 → 換到左區'); } i4++; }
        }
        var t5 = a[i4]; a[i4] = a[hi2]; a[hi2] = t5; mov++; push({ swp: [i4, hi2] }, '基準歸位');
        sorted[i4] = true;
        qs(lo, i4 - 1); qs(i4 + 1, hi2);
      })(0, n - 1);
      for (var s2 = 0; s2 < n; s2++) sorted[s2] = true;
    } else if (algo === 'merge') {
      var aux = a.slice();
      (function ms(lo, hi3) {
        if (lo >= hi3) return;
        var mid = Math.floor((lo + hi3) / 2);
        ms(lo, mid); ms(mid + 1, hi3);
        for (var x = lo; x <= hi3; x++) aux[x] = a[x];
        var p = lo, q = mid + 1;
        for (var k = lo; k <= hi3; k++) {
          if (p > mid) { a[k] = aux[q++]; }
          else if (q > hi3) { a[k] = aux[p++]; }
          else { cmp++; if (aux[p] <= aux[q]) a[k] = aux[p++]; else a[k] = aux[q++]; }
          mov++; push({ wr: [k] }, '合併：把較小的寫回位置 ' + k);
        }
      })(0, n - 1);
      for (var s3 = 0; s3 < n; s3++) sorted[s3] = true;
    }
    push({}, '排序完成！');
    for (var z = 0; z < n; z++) F[F.length - 1].sorted[z] = true;
    return F;
  }

  function init(root) {
    var algo = root.getAttribute('data-algo') || 'bubble';
    var n = parseInt(root.getAttribute('data-n') || '18', 10);
    root.classList.add('sv2');
    root.innerHTML =
      '<div class="sv2-stage"></div>' +
      '<div class="sv2-note"></div>' +
      '<div class="sv2-ctrl">' +
        '<button class="sv2-btn primary sv2-play">▶ 播放</button>' +
        '<button class="sv2-btn sv2-step">下一步</button>' +
        '<button class="sv2-btn sv2-shuffle">↻ 換一組資料</button>' +
        '<label style="font-size:.84rem;color:var(--text-soft);font-weight:700">速度</label>' +
        '<input type="range" class="sv2-speed" min="1" max="10" value="6">' +
      '</div>' +
      '<div class="sv2-stat">比較次數：<b class="sv2-cmp">0</b>　搬移/交換：<b class="sv2-mov">0</b>　步驟：<b class="sv2-stp">0</b></div>' +
      '<div class="sv2-legend">' +
        '<span><i style="background:var(--warn)"></i>正在比較</span>' +
        '<span><i style="background:var(--danger)"></i>交換/搬移</span>' +
        (algo === 'quick' ? '<span><i style="background:var(--accent)"></i>基準 pivot</span>' : '') +
        '<span><i style="background:var(--ok)"></i>已排好</span></div>';
    var stage = root.querySelector('.sv2-stage'), note = root.querySelector('.sv2-note');
    var playBtn = root.querySelector('.sv2-play'), stepBtn = root.querySelector('.sv2-step'),
        shufBtn = root.querySelector('.sv2-shuffle'), speed = root.querySelector('.sv2-speed');
    var cmpEl = root.querySelector('.sv2-cmp'), movEl = root.querySelector('.sv2-mov'), stpEl = root.querySelector('.sv2-stp');
    var frames = [], idx = 0, timer = null, showNums = (n <= 14);

    function render() {
      var f = frames[idx], maxV = n;
      stage.innerHTML = '';
      f.a.forEach(function (v, k) {
        var col = document.createElement('div'); col.className = 'sv2-col';
        var bar = document.createElement('div'); bar.className = 'sv2-bar';
        bar.style.height = Math.round(v / maxV * 100) + '%';
        if (f.sorted[k]) bar.classList.add('done');
        if (f.hi.piv === k) bar.classList.add('piv');
        if (f.hi.cmp && f.hi.cmp.indexOf(k) >= 0) bar.classList.add('cmp');
        if (f.hi.swp && f.hi.swp.indexOf(k) >= 0) bar.classList.add('swp');
        if (f.hi.wr && f.hi.wr.indexOf(k) >= 0) bar.classList.add('wr');
        col.appendChild(bar);
        if (showNums) { var nm = document.createElement('div'); nm.className = 'sv2-num'; nm.textContent = v; col.appendChild(nm); }
        stage.appendChild(col);
      });
      note.textContent = f.note;
      cmpEl.textContent = f.cmp; movEl.textContent = f.mov;
      stpEl.textContent = idx + ' / ' + (frames.length - 1);
      stepBtn.disabled = (idx >= frames.length - 1);
    }
    function step() { if (idx < frames.length - 1) { idx++; render(); } if (idx >= frames.length - 1) stop(); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } playBtn.textContent = '▶ 播放'; }
    function play() {
      if (timer) { stop(); return; }
      if (idx >= frames.length - 1) { idx = 0; }
      playBtn.textContent = '⏸ 暫停';
      var delay = 420 - speed.value * 38;
      timer = setInterval(step, delay);
    }
    function reset(newData) {
      stop();
      if (newData || !frames.length) frames = build(algo, shuffled(n));
      idx = 0; render();
    }
    playBtn.addEventListener('click', play);
    stepBtn.addEventListener('click', function () { stop(); step(); });
    shufBtn.addEventListener('click', function () { reset(true); });
    speed.addEventListener('input', function () { if (timer) { stop(); play(); } });
    reset(true);
  }

  /* ---- 效率對決：同一組資料，各排序法的比較次數（只算次數、不存每步） ---- */
  function countOps(algo, a0) {
    var a = a0.slice(), n = a.length, cmp = 0, mov = 0, t;
    if (algo === 'bubble') {
      for (var e = n - 1; e > 0; e--) for (var i = 0; i < e; i++) { cmp++; if (a[i] > a[i + 1]) { t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; mov++; } }
    } else if (algo === 'selection') {
      for (var i2 = 0; i2 < n - 1; i2++) { var m = i2; for (var j = i2 + 1; j < n; j++) { cmp++; if (a[j] < a[m]) m = j; } if (m !== i2) { t = a[i2]; a[i2] = a[m]; a[m] = t; mov++; } }
    } else if (algo === 'insertion') {
      for (var i3 = 1; i3 < n; i3++) { var j3 = i3; while (j3 > 0) { cmp++; if (a[j3 - 1] > a[j3]) { t = a[j3 - 1]; a[j3 - 1] = a[j3]; a[j3] = t; mov++; j3--; } else break; } }
    } else if (algo === 'quick') {
      (function qs(lo, hi) { if (lo >= hi) return; var p = a[hi], i = lo; for (var j = lo; j < hi; j++) { cmp++; if (a[j] < p) { t = a[i]; a[i] = a[j]; a[j] = t; mov++; i++; } } t = a[i]; a[i] = a[hi]; a[hi] = t; mov++; qs(lo, i - 1); qs(i + 1, hi); })(0, n - 1);
    } else if (algo === 'merge') {
      var aux = a.slice();
      (function ms(lo, hi) { if (lo >= hi) return; var mid = (lo + hi) >> 1; ms(lo, mid); ms(mid + 1, hi); for (var x = lo; x <= hi; x++) aux[x] = a[x]; var p = lo, q = mid + 1; for (var k = lo; k <= hi; k++) { if (p > mid) a[k] = aux[q++]; else if (q > hi) a[k] = aux[p++]; else { cmp++; if (aux[p] <= aux[q]) a[k] = aux[p++]; else a[k] = aux[q++]; } mov++; } })(0, n - 1);
    }
    return { cmp: cmp, mov: mov };
  }
  var RACE = [['氣泡排序', 'bubble', 'n2'], ['選擇排序', 'selection', 'n2'], ['插入排序', 'insertion', 'n2'], ['快速排序', 'quick', 'nlogn'], ['合併排序', 'merge', 'nlogn']];
  function initRace(root) {
    root.classList.add('sv2');
    var n0 = parseInt(root.getAttribute('data-n') || '40', 10);
    root.innerHTML =
      '<div class="sv2-ctrl" style="margin-top:0">' +
        '<label style="font-size:.88rem;color:var(--text-soft);font-weight:700">資料量 n＝<b class="svr-n" style="color:var(--brand-strong)">' + n0 + '</b></label>' +
        '<input type="range" class="sv2-speed svr-slider" min="10" max="80" value="' + n0 + '" style="flex:1;min-width:140px">' +
        '<button class="sv2-btn svr-shuffle">↻ 換一組資料</button>' +
      '</div>' +
      '<div class="svr-bars" style="margin-top:14px"></div>' +
      '<div class="sv2-note svr-note"></div>' +
      '<div class="sv2-legend"><span><i style="background:var(--danger)"></i>O(n²)：氣泡/選擇/插入</span><span><i style="background:var(--ok)"></i>O(n log n)：快速/合併</span></div>';
    var bars = root.querySelector('.svr-bars'), slider = root.querySelector('.svr-slider'),
        nLbl = root.querySelector('.svr-n'), note = root.querySelector('.svr-note'),
        shuf = root.querySelector('.svr-shuffle');
    function run() {
      var n = parseInt(slider.value, 10); nLbl.textContent = n;
      var arr = shuffled(n);
      var res = RACE.map(function (r) { return { name: r[0], cls: r[2], c: countOps(r[1], arr).cmp }; });
      var mx = Math.max.apply(null, res.map(function (r) { return r.c; }));
      bars.innerHTML = res.map(function (r) {
        return '<div class="svr-row"><span class="svr-name">' + r.name + '</span>' +
          '<span class="svr-track"><span class="svr-fill ' + r.cls + '" style="width:' + Math.max(2, Math.round(r.c / mx * 100)) + '%"></span></span>' +
          '<span class="svr-cnt">' + r.c + ' 次比較</span></div>';
      }).join('');
      var n2 = res[0].c, nlog = res[3].c;
      note.innerHTML = '資料量 n＝' + n + '：O(n²) 要比 <b>' + n2 + '</b> 次左右，O(n log n) 只要 <b>' + nlog + '</b> 次。把 n 拉大看看差距怎麼爆開。';
    }
    slider.addEventListener('input', run);
    shuf.addEventListener('click', run);
    run();
  }

  function boot() {
    var list = document.querySelectorAll('.sortviz2');
    for (var i = 0; i < list.length; i++) init(list[i]);
    var r = document.querySelectorAll('.sortrace');
    for (var k = 0; k < r.length; k++) initRace(r[k]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
