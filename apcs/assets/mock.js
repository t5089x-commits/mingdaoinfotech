/* 線上識讀模擬考：用密碼解開題目，計時作答，交卷後計分（僅供參考） */
(function () {
  "use strict";
  var KEY = "apcs-g10-mock-v1";
  var LIMIT = 90 * 60 * 1000;
  /* 交卷後把成績送到老師的 Google 表單（欄位順序：班級座號、姓名、分數、答對題數、作答時間、錯的題號、交卷時間）
     網址與欄位用 base64 編碼，原始碼不直接顯示明碼（僅表面遮掩，非真正加密） */
  var FORM = atob("aHR0cHM6Ly9kb2NzLmdvb2dsZS5jb20vZm9ybXMvZC9lLzFGQUlwUUxTZURmbVgzR3VtRFQtVlYyYWt5UlNqVUx4R09JemcwUl9fM1h2alR6Tjg4ejZ0b1p3Lw==");
  var FORM_FIELDS = atob("ZW50cnkuMjAzOTM4MDQ0MixlbnRyeS42OTI0NjE4MTIsZW50cnkuMTgyMTExOTc0MyxlbnRyeS42OTIxNTc4ODEsZW50cnkuMTEzOTIxNzAyMixlbnRyeS40MzYzMTY2NDksZW50cnkuMzM3MDI4MDkz").split(",");
  /* true：交卷時在背景自動送出（表單必須設定「不需登入」才收得到）
     false：交卷時另開分頁顯示填好的表單，學生按「提交」（表單可以要求登入明道帳號） */
  var AUTO_SEND = true;
  var $ = function (id) { return document.getElementById(id); };
  var data = null, state = null, tick = null;

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 無痕模式等情況存不了，不影響作答 */ }
  }
  function b64(s) {
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }

  async function decrypt(pw) {
    var enc = window.MOCK_ENC;
    var base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]);
    var key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64(enc.salt), iterations: enc.iter, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(enc.iv) }, key, b64(enc.ct));
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function show(id, on) { $(id).classList.toggle("mk-hidden", !on); }

  /* ---------- 題目 ---------- */
  function buildPaper() {
    var paper = $("mk-paper"), grid = $("mk-grid");
    paper.innerHTML = ""; grid.innerHTML = "";
    data.qs.forEach(function (item, k) {
      var q = item.q;
      var card = document.createElement("section");
      card.className = "mk-q"; card.id = "mkq" + q;
      var h = document.createElement("h3");
      h.innerHTML = "第 " + (k + 1) + " 題 <span class=\"mk-tag diff\">原題號 Q" + String(q).padStart(3, "0") + "</span><span class=\"mk-res\"></span>";
      card.appendChild(h);
      var box = document.createElement("div"); box.className = "mk-img";
      var img = document.createElement("img"); img.src = item.img; img.alt = "第 " + (k + 1) + " 題題目"; img.loading = "lazy";
      box.appendChild(img); card.appendChild(box);
      var opts = document.createElement("div"); opts.className = "mk-opts"; opts.setAttribute("role", "radiogroup");
      opts.setAttribute("aria-label", "第 " + (k + 1) + " 題的答案");
      "ABCDE".split("").forEach(function (c) {
        var lab = document.createElement("label"); lab.className = "mk-opt"; lab.dataset.c = c;
        var r = document.createElement("input"); r.type = "radio"; r.name = "q" + q; r.value = c;
        if (state.answers[q] === c) r.checked = true;
        r.addEventListener("change", function () { state.answers[q] = c; save(); refreshGrid(); });
        var sp = document.createElement("span"); sp.textContent = "(" + c + ")";
        lab.appendChild(r); lab.appendChild(sp); opts.appendChild(lab);
      });
      card.appendChild(opts);
      paper.appendChild(card);

      var cell = document.createElement("button");
      cell.type = "button"; cell.className = "mk-cell"; cell.textContent = k + 1; cell.dataset.q = q;
      cell.title = "跳到第 " + (k + 1) + " 題";
      cell.addEventListener("click", function () { $("mkq" + q).scrollIntoView({ behavior: "smooth", block: "start" }); });
      grid.appendChild(cell);
    });
    refreshGrid();
  }

  function answeredCount() {
    return data.qs.filter(function (it) { return state.answers[it.q]; }).length;
  }
  function refreshGrid() {
    var n = answeredCount();
    $("mk-count").textContent = state.done ? "已交卷" : "已作答 " + n + "／" + data.qs.length;
    Array.prototype.forEach.call($("mk-grid").children, function (cell) {
      var q = cell.dataset.q;
      cell.classList.remove("done", "ok", "ng");
      if (state.done) cell.classList.add(state.answers[q] === data.ans[q] ? "ok" : "ng");
      else if (state.answers[q]) cell.classList.add("done");
    });
  }

  /* ---------- 計時 ---------- */
  function fmt(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }
  function runTimer() {
    clearInterval(tick);
    var t = $("mk-timer");
    function step() {
      var left = state.start + LIMIT - Date.now();
      t.textContent = fmt(left);
      t.classList.toggle("low", left < 10 * 60 * 1000);
      if (left <= 0) { clearInterval(tick); finish(true); }
    }
    step(); tick = setInterval(step, 1000);
  }

  function placeBar() {
    var head = document.querySelector(".topbar");
    $("mk-bar").style.top = ((head ? head.offsetHeight : 0) + 8) + "px";
  }

  /* ---------- 流程 ---------- */
  function startExam() {
    if (!state.start) {
      var seat = $("mk-seat").value.trim(), name = $("mk-name").value.trim();
      if (!seat || !name) {            // 表單的班級座號、姓名是必填，沒填會送不出去
        var tip = $("mk-start-msg");
        if (!tip) {
          tip = document.createElement("p"); tip.id = "mk-start-msg"; tip.style.color = "#c0392b";
          $("mk-start").parentNode.insertAdjacentElement("afterend", tip);
        }
        tip.textContent = "請先填好班級座號和姓名，成績才送得給老師。";
        (seat ? $("mk-name") : $("mk-seat")).focus();
        return;
      }
      state.start = Date.now(); state.seat = seat; state.name = name;
      save();
    }
    show("mk-intro", false); show("mk-bar", true); show("mk-paper", true);
    placeBar(); buildPaper(); runTimer();
  }

  function askSubmit() {
    var miss = data.qs.length - answeredCount();
    $("mk-modal-msg").textContent = miss ? "還有 " + miss + " 題沒有作答，交卷之後就不能再改。" : "30 題都作答了，交卷之後就不能再改。";
    show("mk-modal", true); $("mk-yes").focus();
  }

  function level(score) {
    if (score >= 90) return 5;
    if (score >= 70) return 4;
    if (score >= 50) return 3;
    if (score >= 30) return 2;
    return 1;
  }

  function finish(timeout) {
    clearInterval(tick);
    if (!state.done) {
      state.done = true; state.end = Math.min(Date.now(), state.start + LIMIT); save();
    }
    show("mk-modal", false);
    $("mk-timer").textContent = timeout ? "時間到" : "已交卷";
    markPaper(); refreshGrid(); renderResult(); renderSend(); autoSend();
    show("mk-result", true);
    $("mk-result").scrollIntoView({ behavior: "smooth" });
  }

  function markPaper() {
    data.qs.forEach(function (it) {
      var q = it.q, right = data.ans[q], mine = state.answers[q];
      var card = $("mkq" + q);
      card.querySelectorAll("input").forEach(function (r) { r.disabled = true; });
      card.querySelectorAll(".mk-opt").forEach(function (l) { l.classList.toggle("correct", l.dataset.c === right); });
      card.querySelector(".mk-res").innerHTML = (mine === right ? "<span class=\"mk-tag ok\">✓ 答對</span>" :
        "<span class=\"mk-tag ng\">✗ " + (mine ? "你選 " + mine : "沒作答") + "，正確答案 " + right + "</span>") +
        " <span class=\"mk-tag diff\">難度：" + it.d + "</span>";
    });
  }

  function renderResult() {
    var total = data.qs.length, right = 0, by = { "易": [0, 0], "中": [0, 0], "難": [0, 0] };
    data.qs.forEach(function (it) {
      var ok = state.answers[it.q] === data.ans[it.q];
      if (ok) right++;
      by[it.d][1]++; if (ok) by[it.d][0]++;
    });
    var score = Math.round(right / total * 100);
    var used = state.end && state.start ? fmt(state.end - state.start) : "—";
    var who = [state.seat, state.name].filter(Boolean).join("　");
    $("mk-score").innerHTML =
      (who ? "<p><strong>" + who.replace(/[<>&]/g, "") + "</strong></p>" : "") +
      "<div class=\"mk-scorebox\">" +
      "<div class=\"tile\"><div class=\"big\">" + right + " / " + total + "</div><div class=\"lbl\">答對題數</div></div>" +
      "<div class=\"tile\"><div class=\"big\">" + score + "</div><div class=\"lbl\">換算分數（滿分 100）</div></div>" +
      "<div class=\"tile\"><div class=\"big\">約 " + level(score) + " 級分</div><div class=\"lbl\">對照官方級分區間，僅供參考</div></div>" +
      "<div class=\"tile\"><div class=\"big\">" + used + "</div><div class=\"lbl\">作答時間</div></div></div>" +
      "<p>易：答對 " + by["易"][0] + "／" + by["易"][1] + "　中：答對 " + by["中"][0] + "／" + by["中"][1] +
      "　難：答對 " + by["難"][0] + "／" + by["難"][1] + "。目標 4 級分約是答對 21 題以上。</p>";
    var rows = data.qs.map(function (it, k) {
      var mine = state.answers[it.q] || "—", ok = mine === data.ans[it.q];
      return "<tr><td>" + (k + 1) + "</td><td>Q" + String(it.q).padStart(3, "0") + "</td><td>" + it.d + "</td><td>" + mine +
        "</td><td>" + data.ans[it.q] + "</td><td>" + (ok ? "<span class=\"mk-tag ok\">✓</span>" : "<span class=\"mk-tag ng\">✗</span>") + "</td></tr>";
    }).join("");
    $("mk-table").innerHTML = "<div class=\"table-wrap\"><table class=\"center\"><thead><tr><th>題</th><th>原題號</th><th>難度</th><th>你的答案</th><th>正確答案</th><th>對錯</th></tr></thead><tbody>" + rows + "</tbody></table></div>";
  }

  /* ---------- 成績送到 Google 表單 ---------- */
  function resultValues() {
    var total = data.qs.length, right = 0, wrong = [];
    data.qs.forEach(function (it) {
      if (state.answers[it.q] === data.ans[it.q]) right++;
      else wrong.push("Q" + String(it.q).padStart(3, "0"));
    });
    var end = new Date(state.end || Date.now());
    var pad = function (n) { return String(n).padStart(2, "0"); };
    var when = end.getFullYear() + "/" + pad(end.getMonth() + 1) + "/" + pad(end.getDate()) + " " +
               pad(end.getHours()) + ":" + pad(end.getMinutes());
    return [state.seat || "", state.name || "", String(Math.round(right / total * 100)), right + "/" + total,
            state.end && state.start ? fmt(state.end - state.start) : "", wrong.join(", ") || "全對", when];
  }
  function formQuery() {
    var v = resultValues();
    return FORM_FIELDS.map(function (f, i) { return f + "=" + encodeURIComponent(v[i]); }).join("&");
  }
  function formLink() { return FORM + "viewform?usp=pp_url&" + formQuery(); }
  function autoSend() {
    if (!AUTO_SEND || state.sent) return;
    fetch(FORM + "formResponse", { method: "POST", mode: "no-cors",
      headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: formQuery() })
      .then(function () { state.sent = true; save(); renderSend(); })
      .catch(function () { renderSend(); });
  }
  function openForm() { window.open(formLink(), "_blank"); }
  function renderSend() {
    var box = $("mk-send");
    if (!box) {
      box = document.createElement("div"); box.id = "mk-send";
      $("mk-score").insertAdjacentElement("afterend", box);
    }
    var msg = AUTO_SEND
      ? (state.sent ? "✓ 成績已送出給老師。" : "成績送出中…如果一直沒有出現「已送出」，請按下面的按鈕手動送。")
      : "<strong>請把成績送給老師：</strong>按下面的按鈕會開啟已經填好的 Google 表單，到那個分頁按「提交」就完成了。";
    box.innerHTML = "<p>" + msg + "</p><p><a class=\"mk-btn\" target=\"_blank\" rel=\"noopener\" href=\"" +
      formLink() + "\">" + (AUTO_SEND ? "沒送出？按這裡手動送" : "開啟表單送出成績") + "</a></p>";
  }

  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    state = { answers: {} };
    var sb = $("mk-send"); if (sb) sb.remove();
    show("mk-result", false); show("mk-bar", false); show("mk-paper", false); show("mk-intro", true);
    $("mk-timer").textContent = "90:00";
    window.scrollTo(0, 0);
  }

  function afterUnlock() {
    show("mk-gate", false);
    state = load() || { answers: {} };
    if (!state.answers) state.answers = {};
    if (state.start) {           // 重新整理後接著作答
      startExam();
      if (state.done || Date.now() > state.start + LIMIT) finish(!state.done);
    } else {
      $("mk-seat").value = state.seat || ""; $("mk-name").value = state.name || "";
      show("mk-intro", true);
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (!window.MOCK_ENC) { $("mk-pw-msg").textContent = "找不到題目資料（assets/mock-data.js）。"; return; }
    if (!(window.crypto && crypto.subtle)) { $("mk-pw-msg").textContent = "這個瀏覽器不支援解密，請改用 Chrome 或 Edge。"; return; }
    $("mk-pw-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var msg = $("mk-pw-msg"); msg.textContent = "解鎖中…";
      try { data = await decrypt($("mk-pw").value); msg.textContent = ""; afterUnlock(); }
      catch (e) { msg.textContent = "密碼不正確，請再確認一次。"; }
    });
    $("mk-start").addEventListener("click", startExam);
    $("mk-submit").addEventListener("click", askSubmit);
    $("mk-yes").addEventListener("click", function () { finish(false); if (!AUTO_SEND) openForm(); });
    $("mk-no").addEventListener("click", function () { show("mk-modal", false); });
    $("mk-review").addEventListener("click", function () { $("mk-paper").scrollIntoView({ behavior: "smooth" }); });
    $("mk-reset").addEventListener("click", reset);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") show("mk-modal", false); });
    window.addEventListener("resize", function () { if (!$("mk-bar").classList.contains("mk-hidden")) placeBar(); });
  });
})();
