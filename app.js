/* Word audit — a double-blind labelling sheet that runs entirely in the browser.
 *
 * The data file (data/items.js) is the shuffled item list. Each record carries the fields the scoring
 * script needs (group, direction, automated tag, machine hints) and this page shows only the id, the
 * word and its context: the blind is by presentation, so the order is pre-shuffled at build time and
 * the machine's own guess is never rendered. Answers live in localStorage and leave the page only when
 * the reviewer downloads them.
 */
(function () {
  "use strict";

  var ITEMS = window.X9_ITEMS || [];
  var LABELS = [
    { l: "L", nm: "Lëtzb.", key: "L" },
    { l: "G", nm: "German",         key: "G" },
    { l: "E", nm: "English",        key: "E" },
    { l: "F", nm: "French",         key: "F" },
    { l: "X", nm: "neither",        key: "X" },
    { l: "A", nm: "ambiguous",      key: "A" }
  ];
  var COLOR = { L: "var(--green)", G: "var(--red)", E: "var(--blue)",
                F: "var(--plum)", X: "var(--grey)", A: "var(--amber)" };
  var HEADERS = ["item_id", "group", "direction", "automated_tag", "word", "context",
                 "evidence_hints", "human_label", "notes"];

  var who = null, ans = {}, pos = 0;

  var $ = function (id) { return document.getElementById(id); };
  var intro = $("intro"), work = $("work"), menu = $("menu"), help = $("help");
  var el = {
    bar: $("bar"), nDone: $("n-done"), nTotal: $("n-total"), mix: $("mix"),
    pos: $("pos"), word: $("word"), ctx: $("ctx"), note: $("note"),
    labels: $("labels"), finish: $("finish"), badge: $("who-badge"), status: $("finish-status")
  };

  function key() { return "x9audit.v1." + who; }
  function save() {
    try { localStorage.setItem(key(), JSON.stringify({ a: ans, p: pos, t: Date.now() })); }
    catch (e) { /* private mode: the session still works, it just does not persist */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(key());
      if (!raw) return null;
      var s = JSON.parse(raw);
      return { a: s.a || {}, p: s.p || 0 };
    } catch (e) { return null; }
  }

  function ids() { return ITEMS.map(function (r) { return r.id; }); }
  function doneCount() {
    var n = 0;
    for (var i = 0; i < ITEMS.length; i++) if ((ans[ITEMS[i].id] || {}).l) n++;
    return n;
  }
  function nextUnlabelled(from) {
    for (var k = 1; k <= ITEMS.length; k++) {
      var i = (from + k) % ITEMS.length;
      if (!(ans[ITEMS[i].id] || {}).l) return i;
    }
    return from;
  }

  /* ---------- rendering ---------- */

  function buildLabels() {
    el.labels.innerHTML = "";
    LABELS.forEach(function (o) {
      var b = document.createElement("button");
      b.className = "lbl"; b.dataset.l = o.l; b.type = "button";
      b.setAttribute("aria-label", "label " + o.l + " — " + o.nm);
      b.innerHTML = '<span class="lg">' + o.l + '</span><span class="nm">' + o.nm + "</span>";
      b.addEventListener("click", function () { answer(o.l); });
      el.labels.appendChild(b);
    });
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function highlight(context, word) {
    var c = String(context), w = String(word).trim();
    if (!w) return '<span class="nofind">' + esc(c) + "</span>";
    var i = c.toLowerCase().indexOf(w.toLowerCase());
    if (i < 0) return esc(c) + ' <span class="nofind">(word not visible in this snippet)</span>';
    return esc(c.slice(0, i)) + "<mark>" + esc(c.slice(i, i + w.length)) + "</mark>" +
           esc(c.slice(i + w.length));
  }

  function paint() {
    var r = ITEMS[pos], a = ans[r.id] || {};
    el.pos.textContent = (pos + 1) + " of " + ITEMS.length;
    el.word.textContent = r.w;
    el.ctx.innerHTML = highlight(r.c, r.w);
    el.note.value = a.n || "";
    Array.prototype.forEach.call(el.labels.children, function (b) {
      b.classList.toggle("on", b.dataset.l === a.l);
    });
    var done = doneCount();
    el.nDone.textContent = done;
    el.bar.style.width = (100 * done / ITEMS.length).toFixed(2) + "%";
    paintMix();
    el.finish.hidden = done < ITEMS.length;
    if (!el.finish.hidden) {
      el.status.textContent = done + " of " + ITEMS.length + " labelled — thank you.";
    }
  }

  function paintMix() {
    var counts = { L: 0, G: 0, E: 0, F: 0, X: 0, A: 0 }, tot = 0;
    Object.keys(ans).forEach(function (id) {
      var l = (ans[id] || {}).l;
      if (l && counts[l] !== undefined) { counts[l]++; tot++; }
    });
    el.mix.innerHTML = "";
    if (!tot) return;
    LABELS.forEach(function (o) {
      if (!counts[o.l]) return;
      var i = document.createElement("i");
      i.style.width = (100 * counts[o.l] / tot).toFixed(2) + "%";
      i.style.background = COLOR[o.l];
      i.title = o.l + " × " + counts[o.l];
      el.mix.appendChild(i);
    });
  }

  /* ---------- answers ---------- */

  function answer(l) {
    var r = ITEMS[pos], prev = ans[r.id] || {};
    ans[r.id] = { l: l, n: prev.n || "" };
    save();
    if (pos === nextUnlabelled(pos)) { paint(); return; }
    pos = nextUnlabelled(pos);
    paint();
  }

  function undo() {
    var r = ITEMS[pos];
    if ((ans[r.id] || {}).l) { delete ans[r.id]; save(); paint(); return; }
    var back = pos;
    for (var k = 0; k < ITEMS.length; k++) {
      back = (back - 1 + ITEMS.length) % ITEMS.length;
      if ((ans[ITEMS[back].id] || {}).l) {
        delete ans[ITEMS[back].id]; pos = back; save(); paint(); return;
      }
    }
  }

  function move(d) {
    pos = (pos + d + ITEMS.length) % ITEMS.length;
    paint();
  }

  /* ---------- export ---------- */

  function csvCell(v) {
    v = String(v == null ? "" : v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function sheet() {
    var rows = ITEMS.slice().sort(function (a, b) { return a.id < b.id ? -1 : a.id > b.id ? 1 : 0; });
    var out = [HEADERS.join(",")];
    rows.forEach(function (r) {
      var a = ans[r.id] || {};
      out.push([r.id, r.g, r.d, r.t, r.w, r.c, r.h, a.l || "", a.n || ""].map(csvCell).join(","));
    });
    return out.join("\r\n") + "\r\n";
  }

  function download(text, name, mime) {
    var b = new Blob([text], { type: mime });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function exportCsv() {
    var n = doneCount();
    if (!n) { alert("Nothing labelled yet."); return; }
    download(sheet(), "x9_annotator_" + who + ".csv", "text/csv;charset=utf-8");
  }

  function exportJson() {
    download(JSON.stringify({ reviewer: who, labelled: doneCount(), answers: ans }, null, 1),
             "x9_backup_" + who + ".json", "application/json");
  }

  /* ---------- screens ---------- */

  function start(name, saved) {
    who = name;
    ans = saved ? saved.a : {};
    pos = saved ? Math.min(saved.p || 0, ITEMS.length - 1) : 0;
    el.badge.textContent = who;
    el.nTotal.textContent = ITEMS.length;
    intro.hidden = true; work.hidden = false; menu.hidden = true;
    save(); paint();
  }

  /* The intro carries a live sample so the drill is obvious before anyone commits to a sheet.
   * It writes nothing: the buttons are decoration with feedback. */
  function buildDemo() {
    var d = document.getElementById("demo-labels");
    if (!d || !ITEMS.length) return;
    var r = ITEMS[ITEMS.length - 1];
    document.getElementById("m-items").textContent = ITEMS.length.toLocaleString("en-US");
    document.getElementById("demo-word").textContent = r.w;
    document.getElementById("demo-ctx").innerHTML = highlight(r.c, r.w);
    LABELS.forEach(function (o) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "lbl"; b.dataset.l = o.l;
      b.innerHTML = '<span class="lg">' + o.l + '</span><span class="nm">' + o.nm + "</span>";
      b.addEventListener("click", function () {
        Array.prototype.forEach.call(d.children, function (x) { x.classList.remove("on"); });
        b.classList.add("on");
        document.getElementById("demo-after").hidden = false;
      });
      d.appendChild(b);
    });
  }

  function boot() {
    if (!ITEMS.length) {
      intro.innerHTML = "<h1>No items</h1><p>The data file did not load (data/items.js).</p>";
      return;
    }
    buildLabels();
    buildDemo();
    el.nTotal.textContent = ITEMS.length;

    var hint = $("resume-hint"), found = [];
    ["A", "B"].forEach(function (n) {
      var s = load2(n);
      if (s) found.push(n + ": " + Object.keys(s.a).length + " labelled");
    });
    hint.textContent = found.length ? "saved here — " + found.join(" · ") : "";

    Array.prototype.forEach.call(document.querySelectorAll(".who button"), function (b) {
      b.addEventListener("click", function () { pick(b.dataset.who); });
    });

    // A saved sheet gets an explicit choice rather than a modal: continue where you stopped, or clear
    // this reviewer's answers. Silently restarting is how someone loses an afternoon of labelling.
    function pick(n) {
      var s = load2(n), has = s && Object.keys(s.a).length;
      if (!has) { start(n, s); return; }
      hint.textContent = "Reviewer " + n + " has " + Object.keys(s.a).length + " answers here —";
      hint.innerHTML = "Reviewer " + n + " has " + Object.keys(s.a).length +
        " answers saved in this browser. " +
        '<button class="inline" id="resume-yes">continue</button> or ' +
        '<button class="inline" id="resume-no">start over</button>';
      $("resume-yes").addEventListener("click", function () { start(n, s); });
      $("resume-no").addEventListener("click", function () {
        try { localStorage.removeItem("x9audit.v1." + n); } catch (e) {}
        start(n, { a: {}, p: 0 });
      });
    }

    $("btn-prev").addEventListener("click", function () { move(-1); });
    $("btn-next").addEventListener("click", function () { move(1); });
    $("btn-undo").addEventListener("click", undo);
    // The note belongs to the word on screen, so it is written through as it is typed. Binding it
    // only on Enter would lose a note typed before the label key was pressed -- the usual order.
    el.note.addEventListener("input", function () {
      var r = ITEMS[pos], a = ans[r.id] || {};
      a.n = el.note.value; ans[r.id] = a; save();
    });
    el.note.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); save(); el.note.blur(); move(1); }
    });

    $("btn-menu").addEventListener("click", function () {
      work.hidden = true; menu.hidden = false;
      $("m-count").textContent = doneCount() + " of " + ITEMS.length +
        " words labelled as reviewer " + who + ".";
    });
    $("btn-close").addEventListener("click", function () { menu.hidden = true; work.hidden = false; paint(); });
    $("btn-csv").addEventListener("click", exportCsv);
    $("btn-csv2").addEventListener("click", exportCsv);
    $("btn-json").addEventListener("click", exportJson);
    $("btn-json2").addEventListener("click", exportJson);
    $("btn-export-report").addEventListener("click", function () {
      var line = who + ": " + doneCount() + "/" + ITEMS.length + " labelled";
      navigator.clipboard && navigator.clipboard.writeText(line);
      alert(line);
    });
    $("btn-restart").addEventListener("click", function () {
      if (!confirm("Clear all answers for reviewer " + who + " in this browser?")) return;
      ans = {}; pos = 0; save(); menu.hidden = true; work.hidden = false; paint();
    });
    $("btn-help-close").addEventListener("click", function () { help.hidden = true; });

    document.addEventListener("keydown", function (e) {
      if (work.hidden) return;
      if (e.target === el.note) { if (e.key === "Escape") el.note.blur(); return; }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      var up = (e.key || "").toUpperCase();
      for (var i = 0; i < LABELS.length; i++) {
        if (LABELS[i].key === up && up.length === 1) { e.preventDefault(); answer(LABELS[i].l); return; }
      }
      if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      else if (up === "U") { e.preventDefault(); undo(); }
      else if (e.key === "?") { e.preventDefault(); help.hidden = false; }
      else if (e.key === "Escape") { help.hidden = true; }
    });
  }

  function load2(n) {
    try {
      var raw = localStorage.getItem("x9audit.v1." + n);
      if (!raw) return null;
      var s = JSON.parse(raw);
      return { a: s.a || {}, p: s.p || 0 };
    } catch (e) { return null; }
  }

  boot();
})();
