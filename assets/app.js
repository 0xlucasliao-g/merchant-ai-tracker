/* Merchant AI Radar: renders data/merchant-ai.json + data/changelog.json client-side. No dependencies. */
(function () {
  "use strict";
  var S = { d: null, cl: null, seg: "", q: "", mcp: "", level: "", tier: "", feat: "", sort: "score", mSort: null, mDir: -1 };
  var SHORT = { live: "Live", beta: "Beta", partner: "Partner", announced: "Ann.", community: "Comm.", none: "None", unknown: "?", yes: "Yes", no: "No" };
  var ON = { live: 1, beta: 1, partner: 1 };
  var TIER_R = { t1: 7, t2: 11, t3: 16, t4: 22, tu: 8 };
  var TIER_ORDER = { tu: 0, t1: 1, t2: 2, t3: 3, t4: 4 };

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function safeUrl(u) { return typeof u === "string" && /^https?:\/\//i.test(u) ? u : null; }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function srcLinks(arr) {
    return (arr || []).map(function (u) { var s = safeUrl(u); return s ? '<a href="' + esc(s) + '" target="_blank" rel="noopener noreferrer">' + esc(host(s)) + " ↗</a>" : ""; }).join("");
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function fmtDate(s) { try { var d = new Date(s + "T00:00:00Z"); return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); } catch (e) { return s; } }
  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }

  function fetchJSON(p) { return fetch(p, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(p + " → HTTP " + r.status); return r.json(); }); }
  function init() {
    setupTheme();
    Promise.all([fetchJSON("data/merchant-ai.json"), fetchJSON("data/changelog.json").catch(function () { return { entries: [] }; })])
      .then(function (r) { S.d = r[0]; S.cl = r[1]; prep(); renderAll(); bind(); })
      .catch(function (e) { var el = $("#load-error"); el.hidden = false; el.textContent = "Could not load data (" + e.message + "). If you opened the file directly, serve the folder over HTTP (python3 -m http.server)."; $("#last-updated").textContent = ""; });
  }
  function prep() {
    var d = S.d;
    d.segById = {}; d.stateById = {}; d.fvById = {}; d.tierById = {}; d.levelById = {}; d.pById = {};
    d.segments.forEach(function (s, i) { s.order = i; d.segById[s.id] = s; });
    d.mcp_states.forEach(function (s) { d.stateById[s.id] = s; });
    d.feature_values.forEach(function (s) { d.fvById[s.id] = s; });
    d.tiers.forEach(function (t) { d.tierById[t.id] = t; });
    d.levels.forEach(function (l) { d.levelById[l.id] = l; });
    d.platforms.forEach(function (p) {
      d.pById[p.id] = p;
      p._tier = tierOf(p);
      var bd = [], tot = 0;
      d.mcp_dims.forEach(function (m) { var pts = m.weight * d.stateById[p.mcp[m.id].status].points; tot += pts; bd.push([m.label, pts, m.weight]); });
      d.features.forEach(function (f) { var pts = f.weight * d.fvById[p.ai[f.id].value].points; tot += pts; bd.push([f.label, pts, f.weight]); });
      p._score = Math.round(tot); p._bd = bd; p._level = levelOf(p._score);
      p._text = [p.name, p.owner, p.summary, p.segment, (p.clients || []).join(" "), (p.regions || []).join(" "), p.size_focus,
        d.features.map(function (f) { return p.ai[f.id].name || ""; }).join(" ")].join(" ").toLowerCase();
    });
  }
  function tierOf(p) {
    var s = p.scale; if (s.tier_override) return s.tier_override;
    if (s.figure == null) return "tu";
    var t = S.d.tiers.filter(function (t) { return t.min != null && s.figure >= t.min && (t.max == null || s.figure <= t.max); })[0];
    return t ? t.id : "tu";
  }
  function levelOf(sc) { var l = S.d.levels.slice().sort(function (a, b) { return b.min - a.min; }).filter(function (l) { return sc >= l.min; })[0]; return l ? l.id : "none"; }
  function levelColor(id) { return "var(--l-" + id + ")"; }
  function tierColor(id) { return "var(--" + id + ")"; }
  function scoreBadge(p) { return '<span class="score" style="background:' + levelColor(p._level) + '">' + p._score + "</span>"; }
  function scaleText(p) {
    var s = p.scale; return '<b>' + esc(s.display || (s.figure != null ? s.figure.toLocaleString("en-US") : "Undisclosed")) + "</b> " + esc(s.unit) + (s.estimate ? '<span class="est">estimate</span>' : "");
  }
  function cell(v, tip) { return '<span class="cell v-' + esc(v) + '" data-tip="' + esc(tip) + '" tabindex="0">' + esc(SHORT[v] || v) + "</span>"; }
  function mcpTip(p, dimId) {
    var st = p.mcp[dimId], dim = S.d.mcp_dims.filter(function (m) { return m.id === dimId; })[0];
    return JSON.stringify({ t: p.name + " · " + dim.label, s: S.d.stateById[st.status].label, n: st.note || S.d.stateById[st.status].desc, u: (st.sources || []).map(host).join(", ") });
  }
  function featTip(p, fId) {
    var fv = p.ai[fId], f = S.d.features.filter(function (x) { return x.id === fId; })[0];
    return JSON.stringify({ t: p.name + " · " + f.label, s: S.d.fvById[fv.value].label + (fv.name ? ": " + fv.name : ""), n: fv.note || "", u: (fv.sources || []).map(host).join(", ") });
  }

  function renderAll() {
    var d = S.d, P = d.platforms;
    $("#last-updated").textContent = "Updated " + fmtDate(d.meta.last_updated);
    $("#scope-badge").textContent = P.length + " platforms · " + d.segments.length + " segments";
    $("#footer-text").textContent = d.meta.title + " · last updated " + fmtDate(d.meta.last_updated);
    renderKpis(); renderLevelbar(); renderSegs(); renderTierLegend(); renderMap(); renderMatrix(); fillFilters(); renderCards(); renderRubric(); renderChangelog();
  }
  function count(fn) { return S.d.platforms.filter(fn).length; }
  function renderKpis() {
    var d = S.d, N = d.platforms.length, html = "";
    function mk(label, n, sub, color, tip) {
      return '<div class="kpi" style="--kc:' + color + '" data-tip="' + esc(JSON.stringify({ t: label, n: tip })) + '"><div class="k-label">' + esc(label) + '</div><div class="k-val">' + n + "<small>/ " + N + " · " + pct(n, N) + '%</small></div><div class="k-sub">' + sub + '</div><div class="k-bar"><i style="width:' + pct(n, N) + '%"></i></div></div>';
    }
    d.mcp_dims.forEach(function (m, i) {
      var live = count(function (p) { return p.mcp[m.id].status === "live"; }), on = count(function (p) { return ON[p.mcp[m.id].status]; });
      var comm = count(function (p) { return p.mcp[m.id].status === "community"; });
      html += mk(m.label.replace(" / agent channel", ""), on, live + " live · " + (on - live) + " beta/partner" + (comm ? " · " + comm + " community-only" : ""), ["var(--accent)", "var(--accent2)", "var(--s-partner)"][i], m.desc + " Counts Live + Beta + Partner-only.");
    });
    var chat = count(function (p) { return p.ai.chatbot.value === "yes" || p.ai.chatbot.value === "beta"; });
    var chatB = count(function (p) { return p.ai.chatbot.value === "beta"; });
    html += mk("Customer chatbot", chat, (chat - chatB) + " live · " + chatB + " beta", "var(--accent3)", "A first-party AI chatbot that talks to the merchant's customers (store chat, booking assistant, support agent).");
    var asst = count(function (p) { return ["yes", "beta"].indexOf(p.ai.assistant.value) >= 0; });
    html += mk("Merchant AI assistant", asst, "In-product AI for owners/operators", "var(--s-announced)", "An AI assistant inside the platform for the merchant (e.g. Sidekick, Squaremates, Toast IQ, Astro).");
    var avg = Math.round(d.platforms.reduce(function (a, p) { return a + p._score; }, 0) / N);
    var lead = count(function (p) { return p._level === "leading"; });
    html += '<div class="kpi" style="--kc:var(--l-active)" data-tip="' + esc(JSON.stringify({ t: "Average AI score", n: "Mean of the 0–100 rubric score across all platforms. See 'How it's scored'." })) + '"><div class="k-label">Avg AI score</div><div class="k-val">' + avg + '<small>/ 100</small></div><div class="k-sub">' + lead + ' platforms rated Leading</div><div class="k-bar"><i style="width:' + avg + '%"></i></div></div>';
    $("#kpis").innerHTML = html;
  }
  function renderLevelbar() {
    var d = S.d, N = d.platforms.length, bar = "", leg = "";
    d.levels.forEach(function (l) {
      var ps = d.platforms.filter(function (p) { return p._level === l.id; }); if (!ps.length) return;
      var names = ps.map(function (p) { return p.name; }).join(", ");
      bar += '<span style="width:' + (100 * ps.length / N) + "%;background:" + levelColor(l.id) + '" data-tip="' + esc(JSON.stringify({ t: l.label + " · " + ps.length + " platforms", n: names })) + '"></span>';
      leg += '<span><i class="sw" style="background:' + levelColor(l.id) + '"></i><b>' + esc(l.label) + "</b> " + ps.length + " (" + pct(ps.length, N) + "%)</span>";
    });
    $("#levelbar").innerHTML = bar; $("#levelbar").setAttribute("aria-label", "Distribution of AI adoption levels"); $("#levelbar-legend").innerHTML = leg;
  }
  function renderSegs() {
    var d = S.d, cols = [["native", "Native MCP", "var(--accent)"], ["client", "Client-facing", "var(--accent2)"], ["internal", "Internal", "var(--s-partner)"], ["chatbot", "Chatbot", "var(--accent3)"]];
    var h = '<div class="segrow head"><span>Segment</span>' + cols.map(function (c) { return "<span>" + c[1] + "</span>"; }).join("") + "<span>Avg AI score</span></div>";
    d.segments.forEach(function (s) {
      var ps = d.platforms.filter(function (p) { return p.segment === s.id; }), n = ps.length; if (!n) return;
      var avg = Math.round(ps.reduce(function (a, p) { return a + p._score; }, 0) / n);
      h += '<div class="segrow" role="button" tabindex="0" data-seg="' + esc(s.id) + '" aria-label="Filter platforms to ' + esc(s.label) + '"><span class="seg-name"><span aria-hidden="true">' + s.icon + "</span>" + esc(s.label) + " <small>" + n + "</small></span>";
      cols.forEach(function (c) {
        var on = ps.filter(function (p) { return c[0] === "chatbot" ? (p.ai.chatbot.value === "yes" || p.ai.chatbot.value === "beta") : ON[p.mcp[c[0]].status]; });
        h += '<span class="mini" data-l="' + c[1] + '" data-tip="' + esc(JSON.stringify({ t: s.label + " · " + c[1], n: on.length ? on.map(function (p) { return p.name; }).join(", ") : "None" })) + '">' + on.length + "/" + n + ' <span class="bar"><i style="width:' + pct(on.length, n) + "%;background:" + c[2] + '"></i></span></span>';
      });
      h += '<span class="avg"><span class="bar"><i style="width:' + avg + '%"></i></span><b>' + avg + "</b></span></div>";
    });
    $("#segtable").innerHTML = h;
  }
  function renderTierLegend() {
    var h = "<span>Customers served:</span>";
    S.d.tiers.forEach(function (t) { var r = TIER_R[t.id]; h += '<span><i class="dotsz" style="width:' + r + "px;height:" + r + "px;background:" + tierColor(t.id) + '"></i>' + esc(t.label) + "</span>"; });
    $("#tier-legend").innerHTML = h;
    var sl = "<span>Status:</span>";
    ["live", "beta", "partner", "announced", "community", "none", "unknown"].forEach(function (k) { var st = S.d.stateById[k]; sl += '<span data-tip="' + esc(JSON.stringify({ t: st.label, n: st.desc })) + '">' + cell(k, JSON.stringify({ t: st.label, n: st.desc })) + "</span>"; });
    $("#state-legend").innerHTML = sl;
  }
  function renderMap() {
    var d = S.d, W = 1180, L = 250, R = 40, laneH = 112, top = 30, H = top + laneH * d.segments.length + 34;
    var x = function (sc) { return L + (W - L - R) * sc / 100; };
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Bubble map of platforms by segment and AI score">';
    for (var g = 0; g <= 100; g += 20) { s += '<line class="grid" x1="' + x(g) + '" x2="' + x(g) + '" y1="' + (top - 8) + '" y2="' + (H - 26) + '"/><text class="axis" x="' + x(g) + '" y="' + (H - 10) + '" text-anchor="middle">' + g + "</text>"; }
    s += '<text class="axis" x="' + (W - R) + '" y="' + (top - 14) + '" text-anchor="end">AI score →</text>';
    d.levels.forEach(function (l) { if (l.min > 1) s += '<line class="grid" style="stroke-dasharray:3 4" x1="' + x(l.min) + '" x2="' + x(l.min) + '" y1="' + (top - 8) + '" y2="' + (H - 26) + '"/><text class="axis" x="' + (x(l.min) + 4) + '" y="' + (top - 14) + '" style="fill:' + levelColor(l.id) + ';font-weight:700">' + esc(l.label) + " ≥" + l.min + "</text>"; });
    function ov(a, b) { return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1; }
    d.segments.forEach(function (seg, i) {
      var y0 = top + laneH * i, cy = y0 + laneH / 2;
      s += '<line class="grid" x1="0" x2="' + W + '" y1="' + y0 + '" y2="' + y0 + '"/>';
      s += '<text class="lane-label" x="14" y="' + (cy + 4) + '">' + seg.icon + " " + esc(seg.label) + "</text>";
      var ps = d.platforms.filter(function (p) { return p.segment === seg.id; }).sort(function (a, b) { return TIER_R[b._tier] - TIER_R[a._tier]; });
      var placed = [], boxes = [];
      ps.forEach(function (p) {
        var r = TIER_R[p._tier], px0 = x(p._score), best = null, bestCost = 1e9, lim = laneH / 2 - r - 3;
        for (var dx = -3 * r; dx <= 3 * r; dx += 2) for (var dy = -lim; dy <= lim; dy += 2) {
          var cost = dx * dx * 3 + dy * dy; if (cost >= bestCost) continue;
          var tx = px0 + dx, ty = cy + dy;
          if (!placed.some(function (q) { return Math.hypot(q.x - tx, q.y - ty) < q.r + r + 1.5; })) { best = [tx, ty]; bestCost = cost; }
        }
        if (!best) best = [px0, cy];
        var px = best[0]; best = best[1];
        placed.push({ x: px, y: best, r: r, p: p });
      });
      placed.forEach(function (o) { boxes.push({ x1: o.x - o.r, x2: o.x + o.r, y1: o.y - o.r, y2: o.y + o.r }); });
      placed.slice().sort(function (a, b) { return a.x - b.x; }).forEach(function (o) {
        var label = shortName(o.p.name), w = label.length * 6.1 + 4, h = 12, cands = [
          { x: o.x, y: o.y - o.r - 4, a: "middle" }, { x: o.x, y: o.y + o.r + 11, a: "middle" },
          { x: o.x + o.r + 3, y: o.y + 4, a: "start" }, { x: o.x - o.r - 3, y: o.y + 4, a: "end" },
          { x: o.x + o.r * 0.7, y: o.y - o.r - 2, a: "start" }, { x: o.x - o.r * 0.7, y: o.y - o.r - 2, a: "end" },
          { x: o.x + o.r * 0.7, y: o.y + o.r + 11, a: "start" }, { x: o.x - o.r * 0.7, y: o.y + o.r + 11, a: "end" }];
        o.lab = null;
        for (var c = 0; c < cands.length; c++) {
          var cd = cands[c], bx = cd.a === "middle" ? { x1: cd.x - w / 2, x2: cd.x + w / 2 } : cd.a === "start" ? { x1: cd.x, x2: cd.x + w } : { x1: cd.x - w, x2: cd.x };
          bx.y1 = cd.y - h + 2; bx.y2 = cd.y + 2;
          if (bx.y1 < y0 + 2 || bx.y2 > y0 + laneH - 2 || bx.x1 < L - 30 || bx.x2 > W - 4) continue;
          if (boxes.some(function (b) { return ov(b, bx); })) continue;
          o.lab = cd; boxes.push(bx); break;
        }
      });
      placed.sort(function (a, b) { return b.r - a.r; }).forEach(function (o) {
        var p = o.p, tip = JSON.stringify({ t: p.name, s: "AI score " + p._score + " · " + d.levelById[p._level].label, n: (p.scale.display || "Undisclosed") + " " + p.scale.unit + (p.scale.estimate ? " (estimate)" : "") + " — " + p.summary });
        s += '<g class="bub" tabindex="0" role="button" data-id="' + esc(p.id) + '" data-tip="' + esc(tip) + '" aria-label="' + esc(p.name + ", score " + p._score) + '"><circle cx="' + o.x.toFixed(1) + '" cy="' + o.y.toFixed(1) + '" r="' + o.r + '" fill="' + tierColor(p._tier) + '"/>' +
          (o.lab ? '<text x="' + o.lab.x.toFixed(1) + '" y="' + o.lab.y.toFixed(1) + '" text-anchor="' + o.lab.a + '">' + esc(shortName(p.name)) + "</text>" : "") + "</g>";
      });
    });
    s += "</svg>";
    $("#bubblemap").innerHTML = s;
  }
  function shortName(n) { return n.replace(/ \(.*\)$/, "").replace(" / Braintree / Venmo", "").replace(" for Business", "").replace("Google Business Profile", "Google BP").replace("GrabFood / GrabMerchant", "Grab"); }

  var MCOLS = null;
  function matrixCols() {
    var d = S.d, c = [{ id: "scale", label: "Customers", get: function (p) { return TIER_ORDER[p._tier] * 1e10 + (p.scale.figure || 0); } }];
    d.mcp_dims.forEach(function (m, i) { c.push({ id: "m-" + m.id, label: m.label.replace(" / agent channel", ""), mcp: m.id, sep: i === 0, get: function (p) { return d.stateById[p.mcp[m.id].status].points; } }); });
    d.features.forEach(function (f, i) { c.push({ id: "f-" + f.id, label: f.label.replace("AI content, marketing & personalisation", "AI content / marketing").replace("ChatGPT / Claude / Gemini integrations", "LLM app integrations").replace("AI voice / phone answering", "AI voice / phone"), feat: f.id, sep: i === 0, get: function (p) { return d.fvById[p.ai[f.id].value].points; } }); });
    c.push({ id: "score", label: "AI score", sep: true, get: function (p) { return p._score; } });
    return c;
  }
  function renderMatrix() {
    var d = S.d; MCOLS = MCOLS || matrixCols();
    var h = '<thead><tr><th class="pcol" data-col="name" scope="col"' + (S.mSort === "name" ? ' aria-sort="' + (S.mDir > 0 ? "ascending" : "descending") + '"' : "") + '>Platform</th>';
    MCOLS.forEach(function (c) { h += '<th scope="col" data-col="' + c.id + '"' + (c.sep ? ' class="gsep"' : "") + (S.mSort === c.id ? ' aria-sort="' + (S.mDir > 0 ? "ascending" : "descending") + '"' : "") + ">" + esc(c.label) + "</th>"; });
    h += "</tr></thead><tbody>";
    function row(p) {
      var r = '<tr><td class="pcol"><button type="button" data-open="' + esc(p.id) + '">' + esc(p.name) + "<small>" + esc(p.owner) + "</small></button></td>";
      MCOLS.forEach(function (c) {
        var cls = c.sep ? ' class="gsep"' : "";
        if (c.id === "scale") { var rr = TIER_R[p._tier]; r += "<td" + cls + ' data-tip="' + esc(JSON.stringify({ t: p.name + " · customers", s: (p.scale.display || "Undisclosed") + " " + p.scale.unit + (p.scale.estimate ? " (estimate)" : ""), n: "As of " + p.scale.as_of + (p.scale.note ? ". " + p.scale.note : ""), u: (p.scale.sources || []).map(host).join(", ") })) + '"><span class="tierdot" style="width:' + rr + "px;height:" + rr + "px;background:" + tierColor(p._tier) + '"></span> <span class="small">' + esc(p.scale.display || "—") + "</span></td>"; }
        else if (c.mcp) r += "<td" + cls + ">" + cell(p.mcp[c.mcp].status, mcpTip(p, c.mcp)) + "</td>";
        else if (c.feat) r += "<td" + cls + ">" + cell(p.ai[c.feat].value, featTip(p, c.feat)) + "</td>";
        else r += "<td" + cls + ' data-tip="' + esc(JSON.stringify({ t: p.name, s: d.levelById[p._level].label + " · " + p._score + "/100", n: "Click the platform name for the score breakdown." })) + '">' + scoreBadge(p) + "</td>";
      });
      return r + "</tr>";
    }
    var P = d.platforms.slice();
    if (!S.mSort) {
      d.segments.forEach(function (s) {
        var ps = P.filter(function (p) { return p.segment === s.id; }).sort(function (a, b) { return b._score - a._score; });
        if (!ps.length) return;
        h += '<tr class="seg-sep"><td colspan="' + (MCOLS.length + 1) + '">' + s.icon + " " + esc(s.label) + "</td></tr>";
        ps.forEach(function (p) { h += row(p); });
      });
    } else {
      var col = S.mSort === "name" ? { get: function (p) { return p.name.toLowerCase(); } } : MCOLS.filter(function (c) { return c.id === S.mSort; })[0];
      P.sort(function (a, b) { var x = col.get(a), y = col.get(b); return (x > y ? 1 : x < y ? -1 : (b._score - a._score)) * S.mDir; });
      P.forEach(function (p) { h += row(p); });
    }
    $("#matrix-table").innerHTML = h + "</tbody>";
  }

  function fillFilters() {
    var d = S.d;
    $("#f-level").innerHTML = '<option value="">Any AI level</option>' + d.levels.map(function (l) { return '<option value="' + l.id + '">' + esc(l.label) + "</option>"; }).join("");
    $("#f-tier").innerHTML = '<option value="">Any scale</option>' + d.tiers.map(function (t) { return '<option value="' + t.id + '">Customers: ' + esc(t.label) + "</option>"; }).join("");
    $("#f-feat").innerHTML = '<option value="">Any AI feature</option>' + d.features.map(function (f) { return '<option value="' + f.id + '">Has: ' + esc(f.label) + "</option>"; }).join("");
    var chips = '<button type="button" class="chip" data-seg="" aria-pressed="' + (!S.seg) + '">All</button>';
    d.segments.forEach(function (s) { chips += '<button type="button" class="chip" data-seg="' + s.id + '" aria-pressed="' + (S.seg === s.id) + '">' + s.icon + " " + esc(s.label) + "</button>"; });
    $("#seg-chips").innerHTML = chips;
  }
  function filtered() {
    var d = S.d, q = S.q.trim().toLowerCase();
    return d.platforms.filter(function (p) {
      if (S.seg && p.segment !== S.seg && (p.also_in || []).indexOf(S.seg) < 0) return false;
      if (q && p._text.indexOf(q) < 0) return false;
      if (S.mcp === "nomcp") { if (ON[p.mcp.native.status]) return false; }
      else if (S.mcp && !ON[p.mcp[S.mcp].status]) return false;
      if (S.level && p._level !== S.level) return false;
      if (S.tier && p._tier !== S.tier) return false;
      if (S.feat && ["yes", "beta"].indexOf(p.ai[S.feat].value) < 0) return false;
      return true;
    }).sort(function (a, b) {
      if (S.sort === "name") return a.name.localeCompare(b.name);
      if (S.sort === "scale") return (TIER_ORDER[b._tier] - TIER_ORDER[a._tier]) || ((b.scale.figure || 0) - (a.scale.figure || 0));
      return b._score - a._score;
    });
  }
  function renderCards() {
    var d = S.d, ps = filtered();
    $("#result-count").textContent = ps.length + " of " + d.platforms.length + " platforms";
    $("#cards").innerHTML = ps.length ? ps.map(function (p) {
      var orb = TIER_R[p._tier] * 1.6 + 8;
      var mcp = d.mcp_dims.map(function (m) { return "<div>" + esc(m.label.replace(" / agent channel", "").replace("Internal / operator MCP", "Internal MCP")) + cell(p.mcp[m.id].status, mcpTip(p, m.id)) + "</div>"; }).join("");
      var feats = d.features.map(function (f) { var v = p.ai[f.id].value; var cls = v === "yes" ? " on" : (v === "beta" || v === "partner" || v === "announced") ? " half" : ""; return '<span class="fd' + cls + '" data-tip="' + esc(featTip(p, f.id)) + '">' + esc(f.label.split(" / ")[0].replace("AI content, marketing & personalisation", "AI content").replace("ChatGPT", "LLM apps").replace("Customer-facing chatbot", "Chatbot").replace("AI assistant for merchants", "Merchant assistant").replace("Agentic checkout", "Agentic checkout")) + "</span>"; }).join("");
      return '<button type="button" class="card' + (p._tier === "t4" ? " big" : "") + '" style="--tc:' + tierColor(p._tier) + '" data-open="' + esc(p.id) + '">' +
        '<div class="card-top"><span class="scale-orb" style="width:' + orb + "px;height:" + orb + 'px" aria-hidden="true"></span><div><h3>' + esc(p.name) + '</h3><div class="owner">' + esc(d.segById[p.segment].label) + " · " + esc(p.owner) + "</div></div></div>" +
        (p.status_note ? '<div class="warnline">⚠ ' + esc(p.status_note) + "</div>" : "") +
        '<div class="scale-line">' + scaleText(p) + ' <span class="muted small">· as of ' + esc(p.scale.as_of) + "</span></div>" +
        '<div class="tags">' + p.clients.slice(0, 4).map(function (c) { return '<span class="tag">' + esc(c) + "</span>"; }).join("") + '<span class="tag">' + esc(p.size_focus) + "</span></div>" +
        '<p class="summary">' + esc(p.summary) + "</p>" +
        '<div class="mcp-row">' + mcp + "</div>" +
        '<div class="feat-dots">' + feats + "</div>" +
        '<div class="card-foot"><span class="lvl">' + scoreBadge(p) + '<span style="color:' + levelColor(p._level) + '">' + esc(d.levelById[p._level].label) + "</span></span><span>Checked " + esc(fmtDate(p.last_checked)) + "</span></div></button>";
    }).join("") : '<p class="muted">No platforms match these filters.</p>';
  }
  function renderRubric() {
    var d = S.d;
    var a = '<div class="rbox"><h3>Weights (sum = 100)</h3><table><thead><tr><th>Item</th><th style="text-align:right">Max pts</th></tr></thead><tbody>';
    d.mcp_dims.forEach(function (m) { a += "<tr><td><b>" + esc(m.label) + '</b><div class="muted small">' + esc(m.desc) + '</div></td><td class="num">' + m.weight + "</td></tr>"; });
    d.features.forEach(function (f) { a += "<tr><td>" + esc(f.label) + '</td><td class="num">' + f.weight + "</td></tr>"; });
    a += "</tbody></table></div>";
    var b = '<div class="rbox"><h3>MCP status multiplier</h3><table><tbody>';
    d.mcp_states.forEach(function (s) { b += "<tr><td>" + cell(s.id, JSON.stringify({ t: s.label, n: s.desc })) + ' <span class="muted small">' + esc(s.desc) + '</span></td><td class="num">×' + s.points + "</td></tr>"; });
    b += '</tbody></table><h3 style="margin-top:14px">AI feature multiplier</h3><table><tbody>';
    d.feature_values.forEach(function (s) { b += "<tr><td>" + esc(s.label) + '</td><td class="num">×' + s.points + "</td></tr>"; });
    b += "</tbody></table></div>";
    var c = '<div class="rbox"><h3>Levels</h3><table><tbody>';
    d.levels.forEach(function (l) { c += '<tr><td><i class="sw" style="background:' + levelColor(l.id) + '"></i><b>' + esc(l.label) + '</b></td><td class="num">' + (l.id === "none" ? "0" : "≥ " + l.min) + "</td></tr>"; });
    c += '</tbody></table><p class="muted small">“Unknown” scores zero, so missing evidence lowers a score. If you know of evidence we missed, it will raise the score once sourced.</p></div>';
    $("#rubric-grid").innerHTML = a + b + c;
  }
  function renderChangelog() {
    var d = S.d;
    $("#changelog-list").innerHTML = (S.cl.entries || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (e) {
      var p = d.pById[e.platform], u = safeUrl(e.url);
      return '<li><time datetime="' + esc(e.date) + '">' + esc(fmtDate(e.date)) + "</time><div>" + (p ? '<span class="cl-p">' + esc(p.name) + "</span>" : '<span class="cl-p">All</span>') + esc(e.summary) + (u ? ' <a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(host(u)) + " ↗</a>" : "") + "</div></li>";
    }).join("");
  }

  function openDrawer(id) {
    var d = S.d, p = d.pById[id]; if (!p) return;
    var orb = TIER_R[p._tier] * 1.6 + 8;
    var h = '<div class="d-head" style="--tc:' + tierColor(p._tier) + '"><span class="scale-orb" style="width:' + orb + "px;height:" + orb + 'px"></span><div><h2 id="drawer-title">' + esc(p.name) + '</h2></div></div>' +
      '<p class="d-meta">' + esc(d.segById[p.segment].label) + " · " + esc(p.owner) + ' · <a href="' + esc(safeUrl(p.url) || "#") + '" target="_blank" rel="noopener noreferrer">' + esc(host(p.url)) + " ↗</a></p>" +
      (p.status_note ? '<div class="warnline">⚠ ' + esc(p.status_note) + "</div>" : "") +
      "<p>" + esc(p.summary) + "</p>" +
      '<div class="d-grid"><div class="d-box"><h4>Customers served</h4><div>' + scaleText(p) + '</div><div class="muted small">As of ' + esc(p.scale.as_of) + (p.scale.note ? " · " + esc(p.scale.note) : "") + '</div><div class="d-src">' + srcLinks(p.scale.sources) + "</div></div>" +
      '<div class="d-box"><h4>AI adoption</h4><div class="lvl">' + scoreBadge(p) + ' <span style="color:' + levelColor(p._level) + '">' + esc(d.levelById[p._level].label) + "</span></div></div>" +
      '<div class="d-box"><h4>Client types</h4><div class="tags">' + p.clients.map(function (c) { return '<span class="tag">' + esc(c) + "</span>"; }).join("") + '</div><div class="muted small" style="margin-top:6px">Focus: ' + esc(p.size_focus) + "</div></div>" +
      '<div class="d-box"><h4>Regions</h4><div class="small">' + esc(p.regions.join(", ")) + "</div></div></div>";
    h += '<div class="d-section"><h3>MCP</h3>';
    d.mcp_dims.forEach(function (m) { var st = p.mcp[m.id]; h += '<div class="d-item"><div class="row"><b>' + esc(m.label) + "</b>" + cell(st.status, JSON.stringify({ t: m.label, n: m.desc })) + "</div><p>" + esc(st.note || d.stateById[st.status].desc) + '</p><div class="d-src">' + srcLinks(st.sources) + "</div></div>"; });
    h += '</div><div class="d-section"><h3>AI capabilities</h3>';
    d.features.forEach(function (f) { var fv = p.ai[f.id]; h += '<div class="d-item"><div class="row"><b>' + esc(f.label) + "</b>" + cell(fv.value, JSON.stringify({ t: f.label, n: d.fvById[fv.value].label })) + "</div>" + (fv.name || fv.note ? "<p>" + esc([fv.name, fv.note].filter(Boolean).join(" — ")) + "</p>" : "") + '<div class="d-src">' + srcLinks(fv.sources) + "</div></div>"; });
    h += '</div><div class="d-section"><h3>Score breakdown</h3><div class="d-item breakdown">';
    p._bd.forEach(function (r) { h += "<span>" + esc(r[0]) + "</span><span>" + (Math.round(r[1] * 10) / 10) + " / " + r[2] + "</span>"; });
    h += '<span class="tot">Total</span><span class="tot">' + p._score + ' / 100</span></div></div><p class="muted small">Last checked ' + esc(fmtDate(p.last_checked)) + "</p>";
    $("#drawer-body").innerHTML = h;
    var dlg = $("#drawer"); hideTip();
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
    dlg.scrollTop = 0; $(".drawer-inner").scrollTop = 0;
    try { history.replaceState(null, "", "#p=" + encodeURIComponent(id)); } catch (e) {}
  }
  function closeDrawer() { var dlg = $("#drawer"); if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} }

  /* tooltip */
  var tip, tipFor = null, touchMode = false;
  function showTip(el, x, y) {
    var raw = el.getAttribute("data-tip"); if (!raw) return;
    var o; try { o = JSON.parse(raw); } catch (e) { o = { n: raw }; }
    tip.innerHTML = (o.t ? "<b>" + esc(o.t) + "</b>" : "") + (o.s ? "<div><strong>" + esc(o.s) + "</strong></div>" : "") + (o.n ? "<div>" + esc(o.n) + "</div>" : "") + (o.u ? '<div class="t-src">Source: ' + esc(o.u) + "</div>" : "");
    tip.hidden = false; tipFor = el;
    var r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = (x != null ? x : r.left + r.width / 2) - tw / 2, topv = r.top - th - 10;
    if (topv < 64) topv = r.bottom + 10;
    if (topv + th > vh - 6) topv = vh - th - 6;
    left = Math.max(8, Math.min(vw - tw - 8, left));
    tip.style.left = left + "px"; tip.style.top = topv + "px";
  }
  function hideTip() { if (tip) { tip.hidden = true; tipFor = null; } }

  function setupTheme() {
    var btn = $("#theme-toggle");
    btn.addEventListener("click", function () {
      var cur = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", cur);
      try { localStorage.setItem("mai-theme", cur); } catch (e) {}
    });
  }
  function bind() {
    tip = $("#tip");
    document.addEventListener("pointerover", function (e) {
      if (e.pointerType === "touch") return;
      var el = e.target.closest && e.target.closest("[data-tip]");
      if (el && el !== tipFor) showTip(el, e.clientX);
      else if (!el) hideTip();
    });
    document.addEventListener("focusin", function (e) { var el = e.target.closest && e.target.closest("[data-tip]"); if (el) showTip(el); });
    document.addEventListener("focusout", hideTip);
    window.addEventListener("scroll", function () { if (!touchMode) hideTip(); }, { passive: true });
    document.addEventListener("pointerdown", function (e) { touchMode = e.pointerType === "touch"; });
    document.addEventListener("click", function (e) {
      var t = e.target;
      var tipEl = t.closest("[data-tip]");
      var opener = t.closest("[data-open]"), bub = t.closest(".bub"), segrow = t.closest(".segrow[data-seg]"), chip = t.closest(".chip"), th = t.closest("#matrix-table th[data-col]");
      // touch: first tap on a small evidence cell shows its tooltip instead of opening
      if (touchMode && tipEl && (tipEl.classList.contains("cell") || tipEl.classList.contains("fd") || tipEl.tagName === "TD" || tipEl.classList.contains("mini") || tipEl.classList.contains("kpi") || tipEl.parentNode.id === "levelbar") && tipFor !== tipEl) { e.preventDefault(); e.stopPropagation(); showTip(tipEl); return; }
      if (bub) { if (touchMode && tipFor !== bub) { showTip(bub); return; } openDrawer(bub.getAttribute("data-id")); return; }
      if (opener) { openDrawer(opener.getAttribute("data-open")); return; }
      if (segrow) { setSeg(segrow.getAttribute("data-seg")); $("#platforms").scrollIntoView(); return; }
      if (chip && chip.hasAttribute("data-seg")) { setSeg(chip.getAttribute("data-seg")); return; }
      if (th) { var c = th.getAttribute("data-col"); if (S.mSort === c) { if (S.mDir === -1) S.mDir = 1; else { S.mSort = null; S.mDir = -1; } } else { S.mSort = c; S.mDir = c === "name" ? 1 : -1; } renderMatrix(); return; }
      if (!tipEl) hideTip();
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") hideTip();
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".bub,.segrow[data-seg]")) { e.preventDefault(); e.target.click(); }
    });
    $("#drawer-close").addEventListener("click", closeDrawer);
    $("#drawer").addEventListener("click", function (e) { if (e.target === this) closeDrawer(); });
    $("#drawer").addEventListener("close", function () { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} });
    $("#q").addEventListener("input", function () { S.q = this.value; renderCards(); });
    [["#f-mcp", "mcp"], ["#f-level", "level"], ["#f-tier", "tier"], ["#f-feat", "feat"], ["#f-sort", "sort"]].forEach(function (x) { $(x[0]).addEventListener("change", function () { S[x[1]] = this.value; renderCards(); }); });
    // nav highlight
    if ("IntersectionObserver" in window) {
      var links = $$(".nav a"), io = new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) links.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + en.target.id); }); }); }, { rootMargin: "-40% 0px -55% 0px" });
      $$("main section[id]").forEach(function (s) { io.observe(s); });
    }
    var m = location.hash.match(/^#p=(.+)$/); if (m) openDrawer(decodeURIComponent(m[1]));
  }
  function setSeg(s) { S.seg = s; $$("#seg-chips .chip").forEach(function (c) { c.setAttribute("aria-pressed", String(c.getAttribute("data-seg") === s)); }); renderCards(); }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
