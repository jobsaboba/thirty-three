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
    viewDay: null,
  };
  const BANK_KEY = "tt.bankOverrides.v1";
  let bankMem = {};
  const round2 = (v) => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
  function loadBankOverrides() {
    try {
      const raw = localStorage.getItem(BANK_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) { return { ...bankMem }; }
  }
  function saveBankOverrides(all) {
    bankMem = all;
    try { localStorage.setItem(BANK_KEY, JSON.stringify(all)); } catch (_) {}
  }
  function pickOutcome(p) {
    const pos = Number(p && p.result_pos || 0);
    const cls = String(p && p.result_class || "").trim().toUpperCase();
    const st = String(p && p.result_status || "").trim().toUpperCase();
    if (["NR", "VOID", "NOBET", "ABANDONED"].includes(cls) ||
        ["NR", "VOID", "NOBET", "ABANDONED"].includes(st)) return "void";
    if (cls === "WIN" || cls === "PLACE" || cls === "LOSE" || pos > 0) return "settled";
    if (st) return "void";
    return "pending";
  }
  function calcCustomDay(raw, amount) {
    const open = round2(amount);
    const unit = round2(open * 0.01);
    let staked = 0, returned = 0, profit = 0, pending = 0, settled = 0;
    let wins = 0, places = 0, losses = 0;
    const stakeByKey = new Map();
    const picks = (raw.picks || []).map((p) => {
      const q = { ...p };
      const out = pickOutcome(p);
      if (out === "void") return q;
      if (out === "pending") {
        q.stake = unit;
        q.return = null;
        q.pnl = null;
        staked = round2(staked + unit);
        pending += 1;
        stakeByKey.set([p.time, p.course, p.horse].map(x => String(x || "").trim().toLowerCase()).join("|"), unit);
        return q;
      }
      const ret = round2(unit * (Number(p.pp_mult) || 0));
      const pnl = round2(ret - unit);
      q.stake = unit;
      q.return = ret;
      q.pnl = pnl;
      staked = round2(staked + unit);
      returned = round2(returned + ret);
      profit = round2(profit + pnl);
      settled += 1;
      const cls = String(p.result_class || "").trim().toUpperCase();
      if (cls === "WIN" || Number(p.result_pos) === 1) wins += 1;
      else if (cls === "PLACE") places += 1;
      else losses += 1;
      stakeByKey.set([p.time, p.course, p.horse].map(x => String(x || "").trim().toLowerCase()).join("|"), unit);
      return q;
    });
    const now = round2(open + profit);
    const bank = {
      ...(raw.bank || {}),
      open, now, pl: profit, stake: unit, staked, returned, pending,
      settled, wins, places, losses, custom: true,
    };
    const counts = {
      ...(raw.counts || {}),
      staked, returned, pending, wins, places, losses,
    };
    const trainers = (raw.trainers || []).map((t) => ({
      ...t,
      runners: (t.runners || []).map((r) => {
        const key = [r.time, r.course, r.horse].map(x => String(x || "").trim().toLowerCase()).join("|");
        return stakeByKey.has(key) ? { ...r, stake: stakeByKey.get(key) } : r;
      }),
    }));
    return { ...raw, bank, counts, picks, trainers, _custom: true };
  }
  const rawDayCache = new Map();
  async function fetchDayRaw(d) {
    if (state.day && state.date === d && state.day.date === d) return state.day;
    if (rawDayCache.has(d)) return rawDayCache.get(d);
    try {
      const raw = await fetchJSON(`data/${d}.json`);
      rawDayCache.set(d, raw);
      return raw;
    } catch (_) { return null; }
  }
  async function buildLedgerView(rawSelected) {
    if (!rawSelected) return rawSelected;
    const selDate = rawSelected.date;
    const allOv = loadBankOverrides();
    const amountFor = (d) => {
      const rec = allOv[d];
      return rec && Number(rec.amount) > 0 ? Number(rec.amount) : null;
    };
    const ovDates = Object.keys(allOv).filter((d) => amountFor(d) !== null).sort();
    const baseOverallSel = round2(Number(rawSelected.bank && rawSelected.bank.now || 0) - Number(rawSelected.bank && rawSelected.bank.start_amt || 10));
    if (!ovDates.length || selDate < ovDates[0]) {
      const base = rawSelected._custom ? (() => { const { _custom, ...clean } = rawSelected; return clean; })() : rawSelected;
      return { ...base, _overall_profit: baseOverallSel };
    }
    const firstOv = ovDates[0];
    const dates = datesAsc().filter((d) => d >= firstOv && d <= selDate);
    let prevClose = null;
    let deltaProfit = 0;
    let viewSel = null;
    for (const d of dates) {
      const raw = d === selDate ? rawSelected : await fetchDayRaw(d);
      if (!raw) continue;
      const baseProfit = round2(Number(raw.bank && raw.bank.pl || 0));
      const own = amountFor(d);
      const open = own !== null ? own : (prevClose !== null ? prevClose : Number(raw.bank && raw.bank.open || 0));
      const dayView = calcCustomDay(raw, open);
      dayView._hasOverride = own !== null;
      if (own !== null) {
        dayView.bank.custom = true;
      } else if (prevClose !== null) {
        dayView.bank.custom = false;
        dayView.bank.rolled = true;
      }
      prevClose = round2(dayView.bank.now);
      deltaProfit = round2(deltaProfit + (Number(dayView.bank.pl) - baseProfit));
      if (d === selDate) viewSel = dayView;
    }
    if (!viewSel) return { ...rawSelected, _overall_profit: baseOverallSel };
    viewSel._overall_profit = round2(baseOverallSel + deltaProfit);
    return viewSel;
  }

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
  function ordinal(n) {
    n = Number(n);
    if (!n) return "";
    if (n % 100 >= 11 && n % 100 <= 13) return n + "th";
    return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
  }
  function fsMoney(v) {
    return (v < 0 ? "−" : "") + "£" + Math.abs(Number(v) || 0).toFixed(2);
  }
  function stakeBadge(item) {
    if (item && item.stake != null) {
      return `<span class="stake" title="Stake = 1% of the day's opening bank · single Bet365 Position Payout stake">${fsMoney(Number(item.stake))}</span>`;
    }
    if (item && item.odds) {
      return `<span class="stake none" title="No parsable price — not staked">no price</span>`;
    }
    return "";
  }
  function resultBadge(item) {
    const pos = item && item.result_pos != null ? Number(item.result_pos) : NaN;
    if (Number.isFinite(pos) && pos > 0) {
      const cls = pos === 1 ? "r1" : pos === 2 ? "r2" : pos === 3 ? "r3" : "rx";
      return `<span class="resbox ${cls}" title="Finishing position">${esc(ordinal(pos))}</span>`;
    }
    const st = ((item && item.result_status) || "").trim();
    if (st) return `<span class="resbox st" title="Result status">${esc(st)}</span>`;
    return `<span class="resbox pending" title="Result not in yet">–</span>`;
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
    if (!item || !item.hot14) return "";
    const h = item.hot14;
    return `<span class="badge b14" title="Hot trainers: ${h.wins} wins from ${h.runs} in last 14 days">14d ${esc(fmtPct(h.strike))} (${esc(h.wins)}/${esc(h.runs)})</span>`;
  }

  function renderBank(day) {
    const b = day && day.bank;
    if (!b) return "";
    const pl = Number(b.pl) || 0;
    const cls = pl > 0 ? "up" : pl < 0 ? "dn" : "";
    const overall = Number(day._overall_profit);
    const overallCls = overall > 0 ? "up" : overall < 0 ? "dn" : "";
    const chip = (txt) => `<span class="bank-chip">${txt}</span>`;
    return `
<section class="bankcard" aria-label="Rolling bank">
  <div class="bank-head">
    <div>
      <div class="bank-label">${b.custom ? "My filtered bank" : (b.rolled ? "Rolled my bank" : "Filtered bank")} · 1% of opening bank per qualifying bet · Bet365 Position Payout</div>
      <div class="bank-amount">
        <span>${fsMoney(b.open)}</span><i>→</i><b>${fsMoney(b.now)}</b>
      </div>
    </div>
    <span class="bank-pl ${cls}">${pl >= 0 ? "+" : ""}${fsMoney(pl)} ${state.date === todayISO() ? "today" : "day"}</span>
  </div>
  <div class="bank-set">
    <label for="bankInput">Bank for this day £</label>
    <input id="bankInput" type="number" inputmode="decimal" step="0.01" min="0.01" value="${Number(b.open).toFixed(2)}" aria-label="My bank for this day">
    <button type="button" id="bankApply" class="bank-btn">Set</button>
    ${day._hasOverride ? `<button type="button" id="bankReset" class="bank-btn ghost">App bank</button>` : ""}
  </div>
  <div class="bank-note">${b.custom
    ? "My bank saved on this device for this date — 1% per bet, stakes and returns recalculated; it rolls into the next day."
    : (b.rolled
      ? "Rolled forward from your previous custom bank — enter a new bank to reset this day."
      : "Using the app bank — enter your own bank to set this day on this device (1% per bet recalculated).")}</div>
  <div class="bank-chips">
    ${chip(`1% = <b>${fsMoney(b.stake ?? b.open / 100)}</b> a bet`)}
    ${chip(`odds 2.0–32.9`)}
    ${chip(`single stake · 2nd ~40% · 3rd ~20%`)}
    ${chip(`staked ${fsMoney(b.staked || 0)}`)}
    ${b.returned != null ? chip(`returned ${fsMoney(b.returned || 0)}`) : ""}
    ${chip(`<b>${b.wins || 0}W</b> · ${b.places || 0}P · ${b.losses || 0}L`)}
    ${b.pending ? chip(`${b.pending} pending`) : ""}
    ${Number.isFinite(overall) ? chip(`overall P/L <b class="${overallCls}">${overall > 0 ? "+" : overall < 0 ? "−" : ""}${fsMoney(Math.abs(overall))}</b>`) : ""}
    ${chip(`since ${esc(b.start || "")} · started ${fsMoney(b.start_amt || 0)}`)}
  </div>
</section>`;
  }

  function renderPicks(day) {
    const picks = day.picks || [];
    if (!picks.length) {
      return `<div class="empty"><h2>No qualifying bets today</h2><p>No hot-trainer runner meets the odds filter: snapshot odds 2.0–32.9 (no odds-on, no 33/1+).</p></div>`;
    }
    const items = picks.map((p) => {
      const odds = p.odds ? `<span class="odds" title="Snapshot odds">${esc(p.odds)}</span>` : "";
      const field = p.field_size != null ? `<span class="field" title="Runners in this race at snapshot">${esc(p.field_size)} ran</span>` : "";
      const sp = p.sp && p.sp !== p.odds ? `<span class="sp" title="Starting price">SP ${esc(p.sp)}</span>` : "";
      const pnl = p.pnl != null
        ? `<span class="pnl ${p.pnl > 0 ? "up" : p.pnl < 0 ? "dn" : ""}" title="Position Payout${p.pp_mult != null ? " · " + Number(p.pp_mult).toFixed(2) + "× stake" : ""}">${p.pnl > 0 ? "+" : ""}${fsMoney(p.pnl)}</span>`
        : "";
      const jockey = p.jockey ? `<div class="pick-jockey">${esc(p.jockey)}</div>` : "";
      return `
<li class="pick hot14">
  <div class="pick-side">
    <div class="pick-time"><b>${esc(p.time || "—")}</b><span>${esc(p.course || "")}</span></div>
    <div class="pick-end">${odds}${field}${sp}${resultBadge(p)}${pnl}</div>
  </div>
  <div class="pick-main">
    <div class="pick-horse">${esc(p.horse)}</div>
    ${jockey}
    <div class="pick-trainer">${esc(p.trainer)} ${trainerBadges(p)} ${stakeBadge(p)}</div>
  </div>
</li>`;
    }).join("");
    return `<ol class="pick-list">${items}</ol>`;
  }

  function trainerRunners(trainer) {
    const runners = trainer.runners || [];
    if (!runners.length) return `<p class="norunners">No qualifying bet today</p>`;
    const rows = runners.map((r) => `
<li>
  <span class="rleft">
    <span class="rtime">${esc(r.time || "—")}</span>
    <span class="rcourse">${esc(r.course || "")}</span>
  </span>
  <span class="rend">${r.odds ? `<span class="rodds">${esc(r.odds)}</span>` : ""}${r.field_size != null ? `<span class="rfield">${esc(r.field_size)} ran</span>` : ""}${resultBadge(r)}${r.stake != null ? `<span class="rstake">${fsMoney(Number(r.stake))}</span>` : ""}</span>
  <span class="rmid">
    <span class="rhorse">${esc(r.horse)}</span>
    <span class="rjockey">${esc(r.jockey || "")}</span>
  </span>
</li>`).join("");
    return `<ul class="truns">${rows}</ul>`;
  }

  function renderHotTrainers(day) {
    const trainers = (day.trainers || []).filter((t) => t.hot14);
    if (!trainers.length) {
      return `<div class="empty"><h2>No qualifying trainers</h2><p>No hot trainer has a runner meeting the odds filter today.</p></div>`;
    }
    const cards = trainers.map((t) => {
      const h = t.hot14;
      return `
<div class="tcard">
  <div class="tcard-head">
    <div>
      <div class="tcard-name">${esc(t.name)}</div>
      <div class="tcard-meta">Hot Trainers #${esc(h.rank || "–")} · ${esc(h.wins)} win${h.wins === 1 ? "" : "s"} from ${esc(h.runs)} in last 14 days</div>
    </div>
    <div class="srbox">
      <b>${esc(fmtPct(h.strike))}</b>
      <small>14d · ${esc(h.wins)}/${esc(h.runs)}</small>
    </div>
  </div>
  ${trainerRunners(t)}
</div>`;
    }).join("");
    return cards;
  }

  function renderExcluded(day) {
    const items = day.excluded || [];
    if (!items.length) {
      return `<div class="empty"><h2>Nothing filtered out</h2><p>Every hot-trainer runner met the snapshot odds rule.</p></div>`;
    }
    const rows = items.map((e) => {
      const reasons = (e.exclude_reasons || []).map((r) => {
        if (r === "odds") return `odds ${esc(e.odds || "—")} (need 2.0–32.9)`;
        return esc(r);
      }).join(" · ");
      const odds = e.odds ? `<span class="odds" title="Snapshot odds">${esc(e.odds)}</span>` : "";
      const field = e.field_size != null ? `<span class="field" title="Runners at snapshot">${esc(e.field_size)} ran</span>` : "";
      const jockey = e.jockey ? `<div class="pick-jockey">${esc(e.jockey)}</div>` : "";
      return `
<li class="pick excluded">
  <div class="pick-side">
    <div class="pick-time"><b>${esc(e.time || "—")}</b><span>${esc(e.course || "")}</span></div>
    <div class="pick-end">${odds}${field}${resultBadge(e)}</div>
  </div>
  <div class="pick-main">
    <div class="pick-horse">${esc(e.horse)}</div>
    ${jockey}
    <div class="pick-trainer">${esc(e.trainer)} ${trainerBadges(e)} <span class="badge bex" title="Filtered out — not staked">Filtered out: ${reasons}</span></div>
  </div>
</li>`;
    }).join("");
    return `<div class="rule-strip" style="margin-bottom:10px"><b>Filtered out — not staked.</b> Hot-trainer runners excluded by the odds rule are shown here so nothing is hidden.</div><ol class="pick-list">${rows}</ol>`;
  }

  function renderContent(day) {
    if (!day) return "";
    const c = day.counts || {};
    const picksLabel = state.date === todayISO() ? "Today's picks" : "Picks";
    const excludedCount = c.excluded != null ? c.excluded : ((Number(c.excluded_odds) || 0) + (Number(c.excluded_field) || 0));
    const tabs = [
      { id: "picks", label: picksLabel, n: c.picks || 0 },
      { id: "hot", label: "Hot 33%", n: c.hot14_33_with_bets ?? (day.trainers || []).length },
      { id: "excluded", label: "Filtered out", n: excludedCount },
    ];
    const seg = tabs.map((t) =>
      `<button type="button" class="${state.tab === t.id ? "on" : ""}" data-tab="${t.id}">${esc(t.label)}<b>${t.n}</b></button>`
    ).join("");
    let body = state.tab === "hot" ? renderHotTrainers(day)
      : state.tab === "excluded" ? renderExcluded(day)
      : renderPicks(day);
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
    const day = state.viewDay || state.day;
    if (!day) {
      renderEmptyDate(state.date || todayISO());
      return;
    }
    const c = day.counts || {};
    const withBets = c.hot14_33_with_bets ?? (day.trainers || []).length;
    const excluded = c.excluded != null ? Number(c.excluded)
      : ((Number(c.excluded_odds) || 0) + (Number(c.excluded_field) || 0));
    const totalRunners = c.runners_total != null ? Number(c.runners_total) : null;
    els.app.innerHTML = `
<section class="summary">
  <div class="day-title">${esc(longDate(day.date))}</div>
  <div class="chips">
    <span class="chip hot"><b>${esc(c.hot14_33 || 0)}</b> hot trainers 33%+ (14d)</span>
    <span class="chip gold"><b>${esc(c.picks || 0)}</b> qualifying bet${c.picks === 1 ? "" : "s"}</span>
    <span class="chip"><b>${esc(withBets)}</b> trainer${withBets === 1 ? "" : "s"} with a bet</span>
  </div>
  <div class="rule-strip">
    <b>Only filtered bets shown:</b> snapshot odds 2.0–32.9 (no odds-on, no 33/1+) · hot trainer 33%+ with 2+ wins in 14 days.
    ${totalRunners != null && excluded > 0 ? ` <span>${excluded} of ${totalRunners} hot-trainer runner${totalRunners === 1 ? "" : "s"} filtered out today.</span>` : ""}
    <div class="src-note">${day.source_check && day.source_check.runner_source === "official_racecards"
      ? "Runners &amp; odds: official Sporting Life racecard snapshot · Hot-trainer stats: horseracing.net"
      : "Runners &amp; odds: horseracing.net snapshot · Hot-trainer stats: horseracing.net"}${Number(c.added_from_racecard) > 0 ? ` · <b>${Number(c.added_from_racecard)} added from official racecard</b> (missing from horseracing.net)` : ""}</div>
  </div>
</section>
${renderBank(day)}
${renderContent(day)}`;
  }

  async function selectDate(date, fromUser) {
    state.date = date;
    state.day = null;
    state.viewDay = null;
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
      state.viewDay = await buildLedgerView(state.day);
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
        if (navigator.serviceWorker) {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) await reg.update();
        }
      } catch (err) {
        /* ignore update errors; reload still fetches fresh data */
      }
      location.reload();
    });
    els.app.addEventListener("click", async (ev) => {
      const bankBtn = ev.target.closest("#bankApply, #bankReset");
      if (bankBtn) {
        if (bankBtn.id === "bankReset") {
          const all = loadBankOverrides();
          delete all[state.date];
          saveBankOverrides(all);
          const y = window.scrollY;
          state.viewDay = await buildLedgerView(state.day);
          render();
          window.scrollTo(0, y);
          toast("Using app bank for " + state.date);
          return;
        }
        const inp = $("#bankInput");
        const val = parseFloat(inp ? inp.value : "");
        if (!Number.isFinite(val) || val <= 0) {
          toast("Enter a bank amount above £0");
          if (inp) inp.focus();
          return;
        }
        const raw = state.day;
        if (!raw) return;
        const all = loadBankOverrides();
        all[raw.date] = { date: raw.date, amount: round2(val) };
        saveBankOverrides(all);
        rawDayCache.set(raw.date, raw);
        const y = window.scrollY;
        state.viewDay = await buildLedgerView(raw);
        render();
        window.scrollTo(0, y);
        toast("Bank set to " + fsMoney(val));
        return;
      }
      const tab = ev.target.closest("[data-tab]");
      if (tab) {
        state.tab = tab.getAttribute("data-tab");
        render();
      }
    });
    els.app.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && ev.target && ev.target.id === "bankInput") {
        ev.preventDefault();
        const btn = $("#bankApply");
        if (btn) btn.click();
      }
    });
  }

  if ("serviceWorker" in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloadedForUpdate = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloadedForUpdate) {
        reloadedForUpdate = true;
        location.reload();
      }
    });
    navigator.serviceWorker
      .register("./sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
  bind();
  init();
})();
