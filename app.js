/* 33% — hot trainers daily PWA. No dependencies. */
(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);
  const els = {
    app: $("#app"),
    dateInput: $("#dateInput"),
    prevDate: $("#prevDate"),
    nextDate: $("#nextDate"),
    dateTabs: $("#dateTabs"),
    refresh: $("#refreshBtn"),
  };

  const state = {
    index: null,
    date: null,
    day: null,
    tab: "picks",
    loading: false,
  };

  const esc = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));

  function parseISO(iso) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return null;
    return new Date(Date.UTC(y, m - 1, d));
  }
  function longDate(iso) {
    const dt = parseISO(iso);
    if (!dt) return iso || "";
    return dt.toLocaleDateString("en-GB", {
      weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
    });
  }
  function shortDate(iso) {
    const dt = parseISO(iso);
    if (!dt) return iso || "";
    return dt.toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
    });
  }
  function tabDate(iso) {
    const dt = parseISO(iso);
    if (!dt) return iso || "";
    return dt.toLocaleDateString("en-GB", {
      weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
    });
  }
  function todayISO() {
    const d = new Date();
    return (
      d.getFullYear() + "-" +
      String(d.getMonth() + 1).padStart(2, "0") + "-" +
      String(d.getDate()).padStart(2, "0")
    );
  }
  function fmtPct(v) {
    if (v == null) return "";
    const n = Number(v) * 100;
    return (Math.abs(n - Math.round(n)) < 0.05 ? Math.round(n) : n.toFixed(1)) + "%";
  }
  function snapshotTime(iso) {
    if (!iso) return "";
    const m = String(iso).match(/T(\d{2}:\d{2})/);
    return m ? m[1] : "";
  }

  async function fetchJSON(path) {
    const bust = path + (path.includes("?") ? "&" : "?") + "t=" + Date.now();
    const res = await fetch(bust, { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  async function loadIndex(force) {
    if (state.index && !force) return state.index;
    state.index = await fetchJSON("data/index.json");
    return state.index;
  }

  function datesAsc() {
    const ds = (state.index && state.index.dates) || [];
    return [...ds].sort();
  }
  function datesDesc() {
    return [...datesAsc()].reverse();
  }
  function defaultDate() {
    const dates = datesAsc();
    const today = todayISO();
    if (dates.includes(today)) return today;
    return (state.index && state.index.latest) || dates[dates.length - 1] || today;
  }

  function toast(msg) {
    const old = document.querySelector(".toast");
    if (old) old.remove();
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  // ------------------------------------------------------------ rendering
  function trainerBadges(item) {
    const bits = [];
    if (item.qualifies_14 && item.hot14) {
      bits.push(
        `<span class="badge b14" title="Hot trainers: ${item.hot14.wins} wins from ${item.hot14.runs} in last 14 days">14d ${esc(fmtPct(item.hot14.strike))} (${esc(item.hot14.wins)}/${esc(item.hot14.runs)})</span>`
      );
    }
    if (item.d30) {
      const cls = item.qualifies_30 ? "b30" : "b30muted";
      bits.push(
        `<span class="badge ${cls}" title="Last 30 days: ${item.d30.wins} wins from ${item.d30.runs}">30d ${esc(fmtPct(item.d30.strike))} (${esc(item.d30.wins)}/${esc(item.d30.runs)})</span>`
      );
    }
    return bits.join("");
  }

  function renderPicks(day) {
    const picks = day.picks || [];
    if (!picks.length) {
      return `<div class="empty"><h2>No qualifying runners</h2><p>No runner today from a trainer with a 33%+ strike rate.</p></div>`;
    }
    const items = picks.map((p) => {
      const cls = p.qualifies_14 ? "hot14" : "d30only";
      const odds = p.odds ? `<span class="odds">${esc(p.odds)}</span>` : "";
      const jockey = p.jockey ? `<div class="pick-jockey">${esc(p.jockey)}</div>` : "";
      return `
<li class="pick ${cls}">
  <div class="pick-time"><b>${esc(p.time || "—")}</b><span>${esc(p.course || "")}</span></div>
  <div class="pick-main">
    <div class="pick-horse">${esc(p.horse)} ${odds}</div>
    ${jockey}
    <div class="pick-trainer">${esc(p.trainer)} ${trainerBadges(p)}</div>
  </div>
</li>`;
    }).join("");
    return `<ol class="pick-list">${items}</ol>`;
  }

  function trainerRunners(trainer) {
    const runners = trainer.runners || [];
    if (!runners.length) return `<p class="norunners">No runner today</p>`;
    const rows = runners.map((r) => `
<li>
  <span class="rtime">${esc(r.time || "—")}</span>
  <span class="rcourse">${esc(r.course || "")}</span>
  <span class="rhorse">${esc(r.horse)}</span>
  <span class="rjockey">${esc(r.jockey || "")}</span>
  <span class="rodds">${esc(r.odds || "")}</span>
</li>`).join("");
    return `<ul class="truns">${rows}</ul>`;
  }

  function renderHotTrainers(day, mode) {
    const trainers = (day.trainers || []).filter((t) => mode === "hot" ? t.qualifies_14 : t.qualifies_30);
    if (!trainers.length) {
      return `<div class="empty"><h2>No trainers</h2><p>No trainers at 33%+ for this snapshot.</p></div>`;
    }
    const cards = trainers.map((t) => {
      const main = mode === "hot" ? t.hot14 : t.d30;
      if (!main) return "";
      const otherBits = [];
      if (mode === "hot" && t.d30) {
        otherBits.push(`Last 30 days: ${esc(t.d30.wins)} wins / ${esc(t.d30.runs)} runs (${esc(fmtPct(t.d30.strike))})`);
      }
      if (mode === "d30" && t.hot14) {
        otherBits.push(`Hot list 14 days: ${esc(t.hot14.wins)} / ${esc(t.hot14.runs)} (${esc(fmtPct(t.hot14.strike))})`);
      } else if (mode === "d30" && !t.hot14) {
        otherBits.push("Not on the 14-day hot list");
      }
      return `
<div class="tcard">
  <div class="tcard-head">
    <div>
      <div class="tcard-name">${esc(t.name)}</div>
      <div class="tcard-meta">${otherBits.join(" · ")}</div>
    </div>
    <div class="srbox ${mode === "d30" ? "d30" : ""}">
      <b>${esc(fmtPct(main.strike))}</b>
      <small>${mode === "hot" ? "14d" : "30d"} · ${esc(main.wins)}/${esc(main.runs)}</small>
    </div>
  </div>
  ${trainerRunners(t)}
</div>`;
    }).join("");
    return cards;
  }

  function renderContent() {
    const day = state.day;
    if (!day) return "";
    const c = day.counts || {};
    const picksLabel = state.date === todayISO() ? "Today's picks" : "Picks";
    const tabs = [
      { id: "picks", label: picksLabel, n: c.picks || 0 },
      { id: "hot", label: "Hot 33%", n: c.hot14_33 || 0 },
      { id: "d30", label: "30-day 33%", n: c.d30_33 || 0 },
    ];
    const seg = tabs.map((t) =>
      `<button type="button" class="${state.tab === t.id ? "on" : ""}" data-tab="${t.id}">${esc(t.label)}<b>${t.n}</b></button>`
    ).join("");
    let body = "";
    if (state.tab === "hot") body = renderHotTrainers(day, "hot");
    else if (state.tab === "d30") body = renderHotTrainers(day, "d30");
    else body = renderPicks(day);
    return `<div class="seg" role="tablist">${seg}</div>${body}`;
  }

  function renderDateTabs() {
    const dates = datesDesc();
    if (!dates.length) {
      els.dateTabs.innerHTML = "";
      return;
    }
    els.dateTabs.innerHTML = dates.map((d) => {
      const label = d === todayISO() ? "Today" : tabDate(d);
      return `<button type="button" class="day-tab ${d === state.date ? "on" : ""}" data-date="${esc(d)}">${esc(label)}</button>`;
    }).join("");
  }

  function renderEmptyDate(date) {
    const dates = datesAsc();
    const earliest = dates[0] || "";
    els.app.innerHTML = `
<div class="summary">
  <div class="day-title">${esc(longDate(date))}</div>
  <div class="day-sub">No snapshot stored for this date</div>
</div>
<div class="empty">
  <h2>Nothing for ${esc(shortDate(date))}</h2>
  <p>Daily 33% snapshots start on <b>${esc(earliest ? shortDate(earliest) : "today")}</b> and build up one day at a time.</p>
</div>`;
  }

  function updateNav() {
    const dates = datesAsc();
    const idx = dates.indexOf(state.date);
    els.dateInput.value = state.date || "";
    if (dates.length) {
      els.dateInput.min = dates[0];
      els.dateInput.max = dates[dates.length - 1];
    }
    els.prevDate.disabled = idx <= 0;
    els.nextDate.disabled = idx < 0 || idx >= dates.length - 1;
  }

  function render() {
    updateNav();
    renderDateTabs();
    const day = state.day;
    if (!day) {
      renderEmptyDate(state.date || todayISO());
      return;
    }
    const c = day.counts || {};
    const snap = snapshotTime(day.snapshot_fetched_at);
    els.app.innerHTML = `
<section class="summary">
  <div class="day-title">${esc(longDate(day.date))}</div>
  <div class="day-sub">${snap ? `Snapshot ${esc(snap)} · ` : ""}horseracing.net hot trainers</div>
  <div class="chips">
    <span class="chip hot"><b>${esc(c.hot14_33 || 0)}</b> trainers 33%+ (14d)</span>
    <span class="chip gold"><b>${esc(c.picks || 0)}</b> runner${c.picks === 1 ? "" : "s"}</span>
    <span class="chip"><b>${esc(c.d30_33 || 0)}</b> at 33%+ (30d)</span>
  </div>
</section>
${renderContent()}`;
  }

  async function selectDate(date, fromUser) {
    state.date = date;
    state.day = null;
    updateNav();
    renderDateTabs();
    const dates = datesAsc();
    if (!dates.includes(date)) {
      if (fromUser) {
        renderEmptyDate(date);
        renderDateTabs();
      }
      return;
    }
    els.app.innerHTML = `<div class="loading"><div class="spinner"></div><p>Loading ${esc(shortDate(date))}…</p></div>`;
    try {
      state.day = await fetchJSON(`data/${date}.json`);
    } catch (err) {
      if (!fromUser) {
        // fall back to latest available date if today's snapshot is missing
        const latest = defaultDate();
        if (latest && latest !== date) return selectDate(latest, true);
      }
      els.app.innerHTML = `<div class="empty"><h2>Could not load</h2><p>No data for ${esc(shortDate(date))} yet.</p></div>`;
      return;
    }
    render();
  }

  async function init() {
    els.app.innerHTML = `<div class="loading"><div class="spinner"></div><p>Loading 33%…</p></div>`;
    try {
      await loadIndex(true);
    } catch (err) {
      els.app.innerHTML = `<div class="empty"><h2>Could not load 33%</h2><p>Check your connection and try again.</p></div>`;
      return;
    }
    state.date = defaultDate();
    await selectDate(state.date, false);
  }

  function bind() {
    els.prevDate.addEventListener("click", () => {
      const dates = datesAsc();
      const i = dates.indexOf(state.date);
      if (i > 0) selectDate(dates[i - 1], true);
    });
    els.nextDate.addEventListener("click", () => {
      const dates = datesAsc();
      const i = dates.indexOf(state.date);
      if (i >= 0 && i < dates.length - 1) selectDate(dates[i + 1], true);
    });
    els.dateInput.addEventListener("change", () => {
      if (els.dateInput.value) selectDate(els.dateInput.value, true);
    });
    els.dateTabs.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-date]");
      if (btn) selectDate(btn.getAttribute("data-date"), true);
    });
    els.refresh.addEventListener("click", async () => {
      els.refresh.disabled = true;
      els.refresh.textContent = "…";
      try {
        await loadIndex(true);
        await selectDate(state.date || defaultDate(), false);
        toast("Up to date");
      } catch (err) {
        toast("Could not refresh");
      } finally {
        els.refresh.disabled = false;
        els.refresh.textContent = "⟳";
      }
    });
    els.app.addEventListener("click", (ev) => {
      const tab = ev.target.closest("[data-tab]");
      if (tab) {
        state.tab = tab.getAttribute("data-tab");
        render();
      }
    });
  }

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
  bind();
  init();
})();
