import { $M } from "./company.js";
import { tabSet, wireTabs } from "./tabs.js";
import { histogramChart } from "./charts.js";
import { simulationSummary } from "./pages.js";
import { discountingNote, esc, estLabel, fin, label, millions, money, mult, NA, NM, num, pct, periodLabel, price, quote, sentence, sourceLine, times, titleCase, unit, unitShort } from "./format.js";
import { deviceAssumptions, saveAssumption } from "./device.js";
import { setStatus } from "./status.js";
import { runInBrowser } from "./run.js";
import { levelBar, levelOptions, levelRows, sectorMe, sectorPicker, wireLevelBar, wireSectorPicker } from "./sector.js";
import { $, fileHref, getJSON, runRoot, state } from "./state.js";
import { acct, cellOf, finRow } from "./tables.js";
import { DEAL_MODELS, renderDeal } from "./deal.js";

// ---------------------------------------------------------------- valuation

export const MODEL_NAMES = { dcf: "DCF (Simulated)", dcf_synergy: "DCF with Synergies", just_synergy: "Just Synergies",
  comps: "Public Comps", precedents: "Precedent Transactions", lbo: "LBO", ipo: "IPO" };

export const SCENARIOS = { p10: "Bear", p50: "Base", p90: "Bull" };
export const TRAIT_NAMES = { stage: "Stage", predictability: "Cash-Flow Predictability", asset_intensity: "Asset Intensity",
  capital_structure: "Capital Structure" };

/** The engine's headline for a section, else its plain label. */
export const headline = (k, label) => esc(state.comparison?.headlines?.[k] || label);
export const methodName = (m) => (m.model === "dcf" ? MODEL_NAMES.dcf : titleCase(m.name));
export function signed(v) { return fin(v) ? `${v >= 0 ? "+" : "−"}${Math.abs(v * 100).toFixed(0)}%` : NA; }
export function upClass(v, band = 0.005) { return !fin(v) || Math.abs(v) < band ? "" : v > 0 ? "up" : "down"; }

export function renderValuation() {
  if (state.detail && state.tab === "deal") { renderDeal(); return; }
  if (!state.detail || state.tab !== "valuation") return;
  renderSide();
  renderKpis();
  const c = state.comparison, body = $("val-body");
  if (!c || !c.football_field?.length) {
    body.innerHTML = `<div class="card empty"><h2>No Model Results for This Run</h2>
      <p>Tick <b>DCF</b> under Models on the Run page and run this ticker. Without a <code>dcf.json</code> the DCF uses default assumptions from the data; Comps needs a <code>comps.json</code> with peers.</p></div>`;
    body.insertAdjacentHTML("afterbegin", '<div id="val-quote"></div>');
    renderQuote($("val-quote"));
    renderProfileCard(body);
    body.insertAdjacentHTML("beforeend", '<div id="val-peers"></div>');
    renderPeerPicker();
    renderSimilar(body);
    return;
  }
  state.scn = state.scn || "p50";
  // page one (the answer and the football field), what moves the value, then the methods and the appendix behind tabs
  const sim = state.dcf?.details?.simulation;
  body.innerHTML = `<div class="card sheet" id="val-sheet">
      <div class="sec-head"><span class="sec-label">1 · The answer</span>
        <span class="sec-chips"><span class="chip">${esc(state.company.ticker)} · as of ${esc(state.run.as_of)}</span>${sim
          ? `<span class="chip num">${sim.runs_used.toLocaleString()} runs · seed ${esc(String(sim.seed ?? state.dcf.details.seed ?? ""))}</span>` : ""}</span></div>
      <h2 class="action-title">${headline("answer", "Value vs. Price")}</h2>
      <div id="val-head"></div><div id="val-ff" class="sheet-block"></div></div>
    <div class="sec-label sec-label--out">2 · How far it can move</div>
    <div class="grid-2 val-moves"><div id="val-spread"></div><div id="val-sens"></div></div>
    ${tabSet("val-methods", [
      { key: "dcf", label: "DCF", html: '<div id="val-dcf"></div>' },
      { key: "comps", label: "Public Comps", html: '<div id="val-comps"></div><div id="val-peers"></div>' },
      { key: "similar", label: "Similar Companies", html: '<div id="val-similar"></div>' },
    ], { title: "3 · How each method gets there" })}
    ${tabSet("val-appendix", [
      { key: "quote", label: "Market Snapshot", html: '<div id="val-quote"></div>' },
      { key: "profile", label: "Company Profile", html: '<div id="val-profile"></div>' },
      { key: "sim", label: "Simulation", html: '<div class="card"><div class="card-head"><h2>DCF Simulation</h2><span class="muted small">Value per share across the simulated runs</span></div><div id="val-kpis"></div></div>' },
      { key: "inputs", label: "Inputs Compared", html: '<div id="val-diffs"></div>' },
    ], { title: "4 · Appendix" })}`;
  wireTabs(body);
  renderKpis();
  renderQuote($("val-quote"));
  renderField();
  renderSpread();
  renderSensitivity();
  renderHeadline();
  renderProfileCard($("val-profile"));
  renderCompsCard();
  renderPeerPicker();
  renderDcfCard();
  renderSimilar($("val-similar"));
  const diffs = c.assumption_differences || [];
  $("val-diffs").innerHTML = `<div class="card"><div class="card-head"><h2>Where Models Disagree on Inputs</h2></div>${diffs.length
    ? `<div class="table-wrap"><table class="list"><thead><tr><th>Field</th>${Object.keys(diffs[0].values).map((m) => `<th>${esc(MODEL_NAMES[m] || m)}</th>`).join("")}</tr></thead><tbody>${
      diffs.map((d) => `<tr><td>${esc(d.field)}</td>${Object.values(d.values).map((v) => `<td>${esc(typeof v === "number" ? num(v) : JSON.stringify(v))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<p class="muted">Every shared assumption matches, so gaps between models come from method, not inputs.</p>`}
    ${c.warnings?.length ? `<h3 style="margin-top:12px">Warnings</h3><ul>${c.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</div>`;
}

export function scenarioToggle() {
  return `<div class="seg" role="group" aria-label="Scenario">${Object.entries(SCENARIOS).map(([k, n]) =>
    `<button type="button" data-scn="${k}" aria-pressed="${state.scn === k}">${n}</button>`).join("")}</div>`;
}

export function wireToggle(root) {
  root.querySelectorAll("[data-scn]").forEach((b) => { b.onclick = () => { state.scn = b.dataset.scn; renderHeadline(); renderField(); }; });
}

/** Market snapshot, as on a quote page and the course model's inputs sheet: the trading day,
 *  the 52-week range, size (market cap, EV, net debt, shares) and the trailing multiples. */
export function renderQuote(box) {
  if (!box) return;
  const m = state.detail.market, q = m?.quote;
  if (!m?.price) { box.innerHTML = showcase() ? "" : `<div class="card"><div class="card-head"><h2>Market Snapshot</h2></div>
    <p class="muted">No price for this run: Yahoo had nothing, and no Alpha Vantage or Finnhub key is set (Run ▸ Settings).</p></div>`; return; }
  const ltm = (state.detail.views.ttm?.at(-1) || state.detail.views.annual?.at(-1) || {}).values || {};
  const ann = (state.detail.views.annual?.at(-1) || {}).values || {};
  const v = (k) => (fin(ltm[k]) ? ltm[k] : fin(ann[k]) ? ann[k] : null);
  const mcap = m.market_cap, debt = (v("short_term_debt") || 0) + (v("long_term_debt") || 0), cash = v("cash_and_marketable_securities");
  const netDebt = fin(v("net_debt")) ? v("net_debt") : fin(cash) ? debt - cash : null;
  const ev = fin(mcap) && fin(netDebt) ? mcap + netDebt : null;
  const ratio = (a, b) => (fin(a) && fin(b) && b > 0 ? a / b : null);
  const eps = v("eps_diluted") ?? ratio(v("net_income"), v("shares_fully_diluted_average")), dps = v("common_dividends_per_share") ?? (fin(v("common_dividends_paid")) && m.shares_outstanding ? v("common_dividends_paid") / m.shares_outstanding : null);
  const vol = (x) => (fin(x) ? (x >= 1e6 ? `${(x / 1e6).toFixed(2)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}K` : x.toFixed(0)) : NA);
  const rangeBar = (lo, hi, at) => (fin(lo) && fin(hi) && hi > lo && fin(at)
    ? `<div class="qrange" title="${quote(lo)} to ${quote(hi)}"><span style="left:${Math.min(100, Math.max(0, ((at - lo) / (hi - lo)) * 100))}%"></span></div>` : "");
  const chg = q?.change_pct;
  const item = (label, value, extra = "") => `<div class="qitem"><div class="label">${label}</div><div class="num">${value}</div>${extra}</div>`;
  box.innerHTML = `<div class="card">
    <div class="card-head"><h2>Market Snapshot</h2><span class="muted small">${marketLine(m)}</span></div>
    <div class="qhead"><span class="big num">${quote(m.price)}</span>
      ${fin(chg) ? `<span class="num ${chg >= 0 ? "pos" : "neg"}">${chg >= 0 ? "+" : "−"}${quote(Math.abs(q.change))} (${chg >= 0 ? "+" : "−"}${pct(Math.abs(chg))})</span>` : ""}
      <span class="muted small">Close ${esc(m.price_date || "")}</span></div>
    <div class="qgrid">
      ${item("Previous Close", quote(q?.prev_close))}
      ${item("Open", quote(q?.open))}
      ${item("Day's Range", fin(q?.day_low) && fin(q?.day_high) ? `${quote(q.day_low)} – ${quote(q.day_high)}` : NA, rangeBar(q?.day_low, q?.day_high, m.price))}
      ${item("52-Week Range", fin(q?.wk52_low) ? `${quote(q.wk52_low)} – ${quote(q.wk52_high)}` : NA, rangeBar(q?.wk52_low, q?.wk52_high, m.price))}
      ${item("Volume", vol(q?.volume))}
      ${item("Avg. Volume (3M)", vol(q?.avg_volume_3m))}
      ${item("Market Cap", money(mcap))}
      ${item("Enterprise Value", money(ev))}
      ${item("Net Debt", money(netDebt))}
      ${item("Shares Outstanding", fin(m.shares_outstanding) ? `${(m.shares_outstanding / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}M` : NA)}
      ${item("Beta", fin(m.beta?.value) ? num(m.beta.value) : NA)}
      ${item("EPS (LTM, Diluted)", fin(eps) ? quote(eps) : NA)}
      ${item("P/E (LTM)", mult(ratio(m.price, eps)))}
      ${item("EV / Sales (LTM)", mult(ratio(ev, v("revenue"))))}
      ${item("EV / EBITDA (LTM)", mult(ratio(ev, v("ebitda"))))}
      ${item("Price / Book", mult(ratio(mcap, v("all_equity_balance"))))}
      ${item("Dividend (LTM) & Yield", fin(dps) && dps > 0 ? `${quote(dps)} (${pct(dps / m.price)})` : "None")}
    </div>
    <p class="legend-note">Trading figures are for the close on the as-of date (${esc(SOURCE_NAMES[q?.source] || q?.source || m.source || "")}); size and multiples use the latest twelve months of filings. Enterprise value = market cap + debt − cash and short-term investments.</p>
  </div>`;
}

export function renderHeadline() {
  const c = state.comparison, k = state.scn, blend = c.blend;
  const primary = (c.plan?.methods || []).filter((m) => m.weight > 0);
  const up = c.upside?.[k];
  const blendTile = `<div class="hl-main"><div class="label">Value a share · ${SCENARIOS[k]} blend</div><div class="hl-value num">${blend ? price(blend[k]) : NA}</div>
        <div class="muted small">${blend ? `Bear ${price(blend.p10)} to Bull ${price(blend.p90)}` : "No weighted method has run"}</div></div>`;
  // Public showcase without a price: two empty "–" tiles read as missing data, so show the value and say why there's no price.
  const tiles = showcase() && !fin(c.price)
    ? `${blendTile}
      <div><div class="label">Against the Market Price</div>
        <div class="muted small" style="margin-top:6px">${SHOWCASE_NOTE}, so this page shows no upside or downside. The Demo shows both with synthetic prices.</div></div>`
    : `${blendTile}
      <div><div class="label">Share Price</div><div class="big num">${quote(c.price)}</div>
        <div class="muted small">${c.price_source === "market data" ? marketLine(state.detail.market)
          : c.price_source ? `From ${esc(c.price_source.replace(/\bdcf\b/i, "DCF"))}` : showcase() ? SHOWCASE_NOTE : "No price yet: run the pipeline for market data"}</div></div>
      <div><div class="label">Upside / Downside</div><div class="big num ${upClass(up, 0.05)}">${signed(up)}</div>
        <div class="muted small">${!fin(up) ? (showcase() ? "Needs a market price" : "") : Math.abs(up) < 0.05 ? "Within 5% of price: fairly valued" : up > 0 ? "Undervalued on this blend" : "Overvalued on this blend"}</div></div>`;
  $("val-head").innerHTML = `<div>
    <div class="headline">
      ${tiles}
    </div>
    <p class="small" style="margin:12px 0 0">${primary.map((m) => `${m.role === "primary" ? "Primary" : "Cross-Check"} <b>${esc(methodName(m))}</b> ${pct(m.weight, true)}`).join(" · ") || "No weighted methods yet"}.
      <span class="muted">${esc(c.plan?.summary || "")}</span></p>
  </div>`;
}

export function renderField() {
  // offer-price methods (synergies) belong on the Deal view, not the standalone field
  const c = state.comparison, k = state.scn, methods = (c.plan?.methods || []).filter((m) => m.value_per_share && !DEAL_MODELS.includes(m.model));
  const q = state.detail.market?.quote, wk = q && fin(q.wk52_low) && fin(q.wk52_high) ? q : null;
  const vals = methods.flatMap((m) => [m.value_per_share.p5 ?? m.value_per_share.p10, m.value_per_share.p95 ?? m.value_per_share.p90]).concat(fin(c.price) ? [c.price] : [])
    .concat(wk ? [wk.wk52_low, wk.wk52_high] : []);
  const vmin = Math.min(...vals), vmax = Math.max(...vals);
  const raw = (vmax - vmin) / 4 || 1, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => st >= raw);
  const lo = Math.floor(vmin * 0.97 / step) * step, hi = Math.ceil(vmax * 1.03 / step) * step;
  const x = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const ticks = []; for (let t = lo; t <= hi + step / 2; t += step) ticks.push(t);
  const bar = (v, cls) => `<div class="ff-bar ${cls}">
      ${fin(v.p5) && fin(v.p95) ? `<span class="whisk" style="left:${x(v.p5)};width:calc(${x(v.p95)} - ${x(v.p5)})" title="90%: ${price(v.p5)} – ${price(v.p95)}"></span>` : ""}
      <span class="rng" style="left:${x(v.p10)};width:calc(${x(v.p90)} - ${x(v.p10)})"></span>
      <span class="tick" style="left:${x(v[k])}"></span>
</div>`;
  const row = (m) => {
    const v = m.value_per_share, u = fin(c.price) ? v[k] / c.price - 1 : null;
    return `<div class="ff-row ${m.weight > 0 ? "" : "ref"}">
      <div class="ff-name"><b>${esc(methodName(m))}</b><div class="muted small">${esc(titleCase(m.role))}${m.weight > 0 ? ` · ${pct(m.weight, true)}` : ""}${m.illustrative ? " · Illustrative" : ""}</div></div>
      ${bar(v, "")}
      <div class="ff-num">${price(v.p10)} – ${price(v.p90)}</div>
      <div class="ff-num"><b>${price(v[k])}</b></div>
      <div class="ff-num ${upClass(u)}">${signed(u)}</div>
      ${m.reason ? `<div class="ff-reason">${esc(m.reason.charAt(0).toUpperCase() + m.reason.slice(1))}.</div>` : ""}</div>`;
  };
  const b = c.blend;
  $("val-ff").innerHTML = `<div>
    <div class="card-head"><h3 class="block-title">${headline("field", "Where the Methods Agree")}</h3><span class="muted small">Value per share: bar = Bear to Bull (80%), thin line = 90% where simulated, tick = ${SCENARIOS[k]}, line = share price; the scenario also sets the values above</span>
      <div class="spacer">${scenarioToggle()}</div></div>
    <div class="ff">
      <div class="ff-row ff-head"><div></div>
        <div class="ff-axis">${ticks.map((t) => `<span style="left:${x(t)}">$${Math.abs(t - Math.round(t)) < 1e-9 ? Math.round(t) : t.toFixed(1)}</span>`).join("")}</div>
        <div class="ff-num">Bear – Bull</div><div class="ff-num">${SCENARIOS[k]}</div><div class="ff-num">vs. Price</div></div>
      ${methods.map(row).join("")}
      ${wk ? `<div class="ff-row ref"><div class="ff-name"><b>52-Week Trading Range</b><div class="muted small">Market reference · not weighted</div></div>
        ${bar({ p10: wk.wk52_low, p90: wk.wk52_high, [k]: fin(c.price) ? c.price : wk.close }, "")}
        <div class="ff-num">${price(wk.wk52_low)} – ${price(wk.wk52_high)}</div><div class="ff-num">${price(fin(c.price) ? c.price : wk.close)}</div><div class="ff-num"></div></div>` : ""}
      ${b ? `<div class="ff-row total"><div class="ff-name"><b>Blended</b><div class="muted small">Weights Above</div></div>${bar(b, "blend")}
        <div class="ff-num">${price(b.p10)} – ${price(b.p90)}</div><div class="ff-num"><b>${price(b[k])}</b></div>
        <div class="ff-num ${upClass(c.upside?.[k])}">${signed(c.upside?.[k])}</div></div>` : ""}
    </div>
    ${whyTheyDiffer(methods)}
    <p class="legend-note"><b>Bear / Bull by model:</b> DCF = 10th and 90th percentiles of ${simulationSummary() ? simulationSummary().used.toLocaleString() : "the"} simulated runs (the thin line runs 5th to 95th), Base = the stated case; Comps uses the peer range (Q1–Q3 with 4+ peers, else lowest–highest); the Blended row weights each model's Bear, Base and Bull.</p>
    ${c.plan?.notes?.length ? `<p class="legend-note">${c.plan.notes.map((n) => esc(sentence(n))).join(" ")}</p>` : ""}
    <p class="legend-note">Weights: configs/public/assumptions/${esc(state.company.ticker)}/reconcile.json can override them (<code>{"weights": {"dcf": 0.7, "comps": 0.3}}</code>); the offer-price view (synergies, standalone vs. offer range) is under <a href="#deal">Deal</a>.</p>
  </div>`;
  wireToggle($("val-ff"));
  drawPriceLine(fin(c.price) ? (c.price - lo) / (hi - lo) : null, c.price);
}

// One price line running through every row of the football field, so each
// method's range reads against the same reference.
export function drawPriceLine(frac, value) {
  const ff = document.querySelector("#val-ff .ff");
  if (!ff || frac === null) return;
  const place = () => {
    ff.querySelectorAll(".ff-price").forEach((n) => n.remove());
    const bars = ff.querySelectorAll(".ff-bar");
    if (!bars.length) return;
    const box = ff.getBoundingClientRect();
    const first = bars[0].getBoundingClientRect(), last = bars[bars.length - 1].getBoundingClientRect();
    const left = first.left - box.left + frac * first.width;
    const add = (top, bottom, label) => {
      const line = Object.assign(document.createElement("div"), { className: "ff-price" });
      line.style.cssText = `left:${left}px;top:${top}px;height:${bottom - top}px`;
      if (label) line.innerHTML = `<span>Price ${price(value)}</span>`;
      ff.appendChild(line);
    };
    // bars stacked in one column (desktop): one line through all rows;
    // bars on their own lines (phone): a segment through each bar, same x
    const stacked = [...bars].every((b) => Math.abs(b.getBoundingClientRect().left - first.left) < 1)
      && !window.matchMedia("(max-width: 900px)").matches;
    if (stacked) add(first.top - box.top - 8, last.bottom - box.top + 8, true);
    else bars.forEach((b, i) => { const r = b.getBoundingClientRect(); add(r.top - box.top - 4, r.bottom - box.top + 4, i === 0); });
  };
  place();
  if (ff._ro) ff._ro.disconnect();
  ff._ro = new ResizeObserver(place);
  ff._ro.observe(ff);
}

export function renderProfileCard(root) {
  const p = state.detail.profile;
  if (!p?.traits) return;
  const m = (k, v) => {
    const fmt = { revenue_cagr: ["Revenue CAGR", pct], operating_margin: ["Operating Margin", pct],
      fcf_positive_share: ["FCF Positive in", (x) => pct(x, true) + " of years"], fcf_margin_stdev: ["FCF Margin Std. Dev.", (x) => fin(x) ? `${(x * 100).toFixed(1)} pts` : NA],
      capex_to_sales: ["Capex / Sales", pct], noa_turnover: ["NOA Turnover", times], debt_to_ebitda: ["Debt / EBITDA", times],
      net_debt_to_equity: ["Net Debt / Equity", num], liabilities_to_assets: ["Liabilities / Assets", pct] }[k];
    return fmt ? `${fmt[0]} ${fmt[1](v)}` : null;
  };
  const plan = state.comparison?.plan;
  const html = `<div class="card">
    <div class="card-head"><h2>Company Profile</h2><span class="muted small">${esc(p.as_of_period || "")} and ${p.history_years} fiscal years · methods follow these traits, not the sector label</span></div>
    <div class="traits">${Object.entries(p.traits).map(([k, t]) => `<div class="trait">
      <div class="label">${TRAIT_NAMES[k] || k}</div><div class="tval">${esc(titleCase(t.label))}</div>
      <div class="small">${Object.entries(t.measures).map(([mk, mv]) => m(mk, mv)).filter(Boolean).join("; ")}</div>
      <div class="rule">Rule: ${esc(t.rule)}</div></div>`).join("")}</div>
    ${plan ? `<p style="margin:14px 0 0"><b>So:</b> ${esc(plan.summary)}</p>
      <ul class="small" style="margin:6px 0 0 18px; padding:0">${plan.methods.filter((x) => x.role !== "reference" || x.ran).map((x) =>
        `<li><b>${esc(titleCase(x.name))}</b> (${esc(x.role)}${x.weight > 0 ? `, ${pct(x.weight, true)}` : ""}): ${esc(x.reason)}${x.ran ? "" : " <span class='muted'>(not run)</span>"}</li>`).join("")}</ul>` : ""}
  </div>`;
  if (root.id === "val-profile") root.innerHTML = html; else root.insertAdjacentHTML("beforeend", html);
}

// Similar companies: nearest by profile measures (z-scored), not by sector.
/** Matches below this score are too far apart to be useful comparisons. */
export const MIN_SIMILARITY = 0.35;

/** Public showcase: real market prices aren't published (data terms); synthetic examples keep theirs. */
export const showcase = () => state.index?.market_data !== "real" && !state.company?.demo;
export const SHOWCASE_NOTE = "Market prices aren't published on this site; values are intrinsic only";

const SOURCE_NAMES = { yahoo: "Yahoo", alphavantage: "Alpha Vantage", finnhub: "Finnhub", synthetic: "Synthetic Example" };
/** "Close Oct 2, 2026 · Yahoo · Checked against Alpha Vantage": where the price came from and whether it was confirmed. */
export function marketLine(m) {
  if (!m?.price) return showcase() ? SHOWCASE_NOTE : "No market data";
  const d = m.price_date ? new Date(`${m.price_date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const src = SOURCE_NAMES[m.source] || m.source || "";
  const ck = m.check || {};
  const check = m.fallback ? `<span class="warn">Yahoo unavailable; backup source</span>`
    : ck.status === "ok" ? `Checked against ${SOURCE_NAMES[ck.source] || "Alpha Vantage"}`
    : ck.status === "mismatch" ? `<span class="warn">${SOURCE_NAMES[ck.source] || "Alpha Vantage"} differs by ${pct(Math.abs(ck.diff_pct ?? 0))}${ck.price_date !== m.price_date ? ` (its close is ${esc(ck.price_date)})` : ""}</span>`
    : ck.status === "skipped" ? "Not cross-checked (no Alpha Vantage or Finnhub key)"
    : ck.status === "unavailable" ? `${SOURCE_NAMES[ck.source] || "Alpha Vantage"} check unavailable` : "";
  return [`Close ${esc(d)}`, esc(src), check].filter(Boolean).join(" · ");
}

export async function renderSimilar(root) {
  let data;
  data = state.companies || { companies: [] };
  const all = data.companies || [];
  const me = all.find((c) => c.ticker === state.company.ticker);
  if (!me) return;
  // ranking computed at publish (L3_app/similar.py), the same one the peer picker uses
  const byTicker = new Map(all.map((c) => [c.ticker, c]));
  const candidates = (me.similar || []).map((r) => ({ c: byTicker.get(r.ticker), score: r.score, traitsMatch: r.traits_shared }))
    .filter((r) => r.c && r.c.demo === me.demo);
  const ranked = candidates.filter((r) => fin(r.score) && r.score >= MIN_SIMILARITY);
  const weak = candidates.length - ranked.length;
  const med = (k, grp) => { const xs = ranked.map((r) => (r.c[grp] || {})[k]).filter(fin).sort((a, b) => a - b);
    return xs.length ? (xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2) : null; };
  // market columns first; any column with no figure for any company shown is dropped
  // (on the public showcase that removes the price-based ones for real companies)
  const allCols = [["P/E", "multiples", "pe", mult], ["EV/EBITDA", "multiples", "ev_ebitda", mult], ["EV/Sales", "multiples", "ev_sales", mult],
    ["P/B", "multiples", "pb", mult], ["FCF Yield", "multiples", "fcf_yield", pct], ["Revenue", "vector", "revenue", money],
    ["Revenue CAGR", "rates", "revenue_cagr", pct], ["Op. Margin", "rates", "operating_margin", pct], ["RNOA", "rates", "rnoa", pct],
    ["Capex / Sales", "rates", "capex_to_sales", pct], ["Debt/EBITDA", "rates", "debt_to_ebitda", mult], ["WACC", "rates", "wacc", pct]];
  const cols = allCols.filter(([, g, k]) => [me, ...ranked.map((r) => r.c)].some((c) => fin((c[g] || {})[k])));
  const cells = (c) => cols.map(([, g, k, f]) => `<td class="${fin((c[g] || {})[k]) ? "" : "na"}">${f((c[g] || {})[k])}</td>`).join("");
  const html = `<div class="card">
    <div class="card-head"><h2>Similar Companies</h2><span class="muted small">ranked by closeness of growth, margins, cash-flow stability, capital intensity, leverage and size, across every company published here</span></div>
    ${ranked.length ? "" : candidates.length
      ? `<p class="muted">No published company is at least ${pct(MIN_SIMILARITY, true)} similar. Pick peers from the sector below, or build company detail for more of them.</p>`
      : `<p class="muted">No other ${me.demo ? "demo " : ""}companies published yet. Run the pipeline for more tickers; they're ranked here by profile, not sector.</p>`}
    <div class="table-wrap"><table class="list">
      <thead><tr><th>Company</th><th>Similarity</th><th>Traits Shared</th>${cols.map(([n]) => `<th>${n}</th>`).join("")}</tr></thead>
      <tbody>
        <tr class="key target"><td>${esc(me.ticker)} <span class="muted small">This Company</span></td><td>–</td><td>–</td>${cells(me)}</tr>
        ${ranked.map((r) => `<tr><td>${esc(r.c.ticker)} <span class="muted small">${esc(r.c.name)}</span></td><td>${fin(r.score) ? pct(r.score, true) : NA}</td>
          <td title="${Object.entries(r.c.traits).map(([k, v]) => `${TRAIT_NAMES[k]}: ${titleCase(v)}`).join("\n")}">${r.traitsMatch} of 4</td>${cells(r.c)}</tr>`).join("")}
        ${ranked.length > 1 ? `<tr class="sub"><td>Peer Median</td><td></td><td></td>${cols.map(([, g, k, f]) => `<td>${f(med(k, g))}</td>`).join("")}</tr>` : ""}
      </tbody></table></div>
    <p class="legend-note">${showcase() ? `${SHOWCASE_NOTE}, so price-based columns appear only where a price was entered in the assumptions. WACC is the DCF's rate where a DCF has run.`
      : `Prices from market data (Yahoo, checked against Alpha Vantage for valued companies and their peers); WACC is the DCF's rate where a DCF has run, else a market estimate (risk-free + beta × 5%). "–" = no market data yet: rerun that company.`} Hover "Traits Shared" for each company's profile.${weak ? ` ${weak} weaker match${weak > 1 ? "es" : ""} (below ${pct(MIN_SIMILARITY, true)}) hidden.` : ""}</p>
  </div>`;
  if (root.id === "val-similar") root.innerHTML = html; else root.insertAdjacentHTML("beforeend", html);
}

// Two peer sets: the sector set (the model's value) and the set closest on fundamentals
// (details.closest). The toggle picks which one the dot plot and tables show; both are on the
// football field. "How Close Each Peer Is" is the course's underlying value method: each peer's
// DCF drivers against the target's, rated green / yellow / red (the stoplight), the closeness
// that weights the peer, and the peer averages against the target.
const LIGHTS = { green: ["m-green", "Close"], yellow: ["m-yellow", "Near"], red: ["m-red", "Far"] };
const pts = (v) => `${(v * 100).toFixed(1)} pts`;

function matchTable(d, peers) {
  const rules = d.match_rules || {};
  const keys = Object.keys(rules);
  if (!keys.length) return "";
  const src = d.target.figure_sources || {};
  const cell = (p, k) => {
    const f = p.match?.figures?.[k];
    if (!f || !f.light) return `<td class="na" title="No figure: type it in comps.json (${esc(k)})">${NA}</td>`;
    const [cls, word] = LIGHTS[f.light];
    const why = `${word}: ${f.gap >= 0 ? "+" : "−"}${pts(Math.abs(f.gap))} vs. the target (green within ${pts(rules[k].tolerance)}, yellow within ${pts(2 * rules[k].tolerance)})${p.figure_sources?.[k] ? `. Source: ${p.figure_sources[k]}` : ""}`;
    return `<td class="${cls}" title="${esc(why)}">${pct(f.peer)} <span class="m-icon" role="img" aria-label="${word}"></span></td>`;
  };
  const flag = (m) => (m?.flag === "weak" ? ` <span class="badge" title="Closeness below 50%: a weak comparable">⚠ Weak</span>`
    : m?.flag === "unchecked" ? ` <span class="muted small" title="Fewer than 3 figures to rate: weighted at 50%">Unrated</span>` : "");
  const avg = d.peer_average || {};
  const avgRow = (label, kind) => `<tr class="sub"><td>${label}</td>${keys.map((k) => `<td>${pct(avg[k]?.[kind])}</td>`).join("")}<td></td><td></td><td></td></tr>`;
  // the synthesized firm's weights come from the fit, not from closeness
  const wOf = (p) => (d.peer_weights === "equal" ? 1 : d.weights ? d.weights[p.ticker] || 0 : p.match?.weight || 0);
  const totalW = peers.filter((p) => !p.excluded).reduce((s2, p) => s2 + wOf(p), 0);
  const synRow = d.figures ? `<tr class="sub"><td>Synthesized Firm</td>${keys.map((k) => { const f = d.figures[k]; if (!f) return `<td class="na">${NA}</td>`;
    const [cls, word] = LIGHTS[f.light]; return `<td class="${cls}" title="${esc(`${word}: ${f.gap >= 0 ? "+" : "−"}${pts(Math.abs(f.gap))} vs. the target`)}">${pct(f.blend)} <span class="m-icon" role="img" aria-label="${word}"></span></td>`; }).join("")}<td></td><td></td><td></td></tr>` : "";
  return `<h3 class="block-title" style="margin-top:16px">How Close Each Peer Is</h3>
    <div class="table-wrap"><table class="list match-table">
      <thead><tr><th>Company</th>${keys.map((k) => `<th title="${esc(src[k] ? `Target: ${src[k]}` : "")}">${esc(rules[k].label)}</th>`).join("")}<th>Size vs. Target</th><th>Closeness</th><th>Weight</th></tr></thead>
      <tbody><tr class="key target"><td>${esc(d.target.ticker || "")} <span class="muted small">Target</span></td>${keys.map((k) => `<td title="${esc(src[k] || "")}">${pct(d.target[k])}</td>`).join("")}<td>1.00×</td><td>–</td><td>–</td></tr>
        ${peers.map((p) => { const m = p.match || {}, w = wOf(p); return `<tr class="${p.excluded ? "na" : ""}"><td>${esc(p.ticker)} <span class="muted small">${esc(p.source === "manual" ? "Manual Figures" : (p.name || ""))}</span></td>
          ${keys.map((k) => cell(p, k)).join("")}<td>${fin(m.size) ? `${m.size.toFixed(2)}×` : NA}</td>
          <td>${fin(m.closeness) ? pct(m.closeness, true) : NA}${flag(m)}</td><td>${p.excluded || !totalW ? NA : pct(w / totalW, true)}</td></tr>`; }).join("")}
        ${d.figures ? synRow : avgRow("Peer Average", "average") + (d.peer_weights === "equal" ? "" : avgRow("Weighted by Closeness", "weighted"))}</tbody></table></div>
    <p class="legend-note">A multiple is a DCF over current earnings, so a good comparable shares the target's DCF drivers: analysts' 5-year growth, past growth as a check, the discount rate, EBITDA margin (where the long run starts: high margins tend to fall back) and net debt / EV (so EV and market-value multiples compare alike). <span class="m-green"><span class="m-icon"></span> close</span>, <span class="m-yellow"><span class="m-icon"></span> near</span> (within twice the tolerance), <span class="m-red"><span class="m-icon"></span> far</span>. Closeness = share of figures close (near counts half); peers are weighted by it. Size is shown, not rated. Hover a cell for the gap and the source; a missing figure can be typed into comps.json.</p>`;
}

export function renderCompsCard() {
  const r = state.comps, base = r?.details;
  if (!base?.peers || !$("val-comps")) return;
  const extra = (x) => ({ ...x, target: base.target, market_price: base.market_price, match_rules: base.match_rules });
  const sets = { sector: base, ...(base.closest ? { closest: extra({ ...base.closest, peer_weights: base.peer_weights }) } : {}),
    ...(base.synthesized ? { synth: extra({ ...base.synthesized, peer_weights: "synthesized" }) } : {}) };
  const which = sets[state.compsSet] ? state.compsSet : "sector";
  const d = sets[which];
  const mids = Object.keys(d.multiples);
  const multName = (k) => ({ ev_sales: "EV/Sales", ev_ebitda: "EV/EBITDA", pe: "P/E" })[k] || k;
  const totalW = mids.reduce((sum, k) => sum + d.multiples[k].weight, 0);
  const row = (p, isTarget) => `<tr class="${isTarget ? "key target" : ""}${p.excluded ? " na" : ""}">
    <td>${esc(p.ticker || "")} <span class="muted small">${esc(isTarget ? "Target" : p.source === "manual" ? "Manual Figures" : (p.name || ""))}</span></td>
    <td>${price(p.price)}</td><td>${millions(p.enterprise_value)}</td>
    <td>${mult(p.multiples.ev_sales)}</td><td>${mult(p.multiples.ev_ebitda)}</td><td>${mult(p.multiples.pe)}</td>
    ${mids.map((m) => (isTarget ? `<td title="the peers' median implied value"><b>${price(d.multiples[m].expected)}</b></td>` : `<td>${price(d.multiples[m].implied[p.ticker])}</td>`)).join("")}</tr>`;
  // dot plot: each peer's implied price per multiple, the range band and the median tick, against the price
  const all = mids.flatMap((m) => Object.values(d.multiples[m].implied).filter(fin)).concat(fin(d.market_price) ? [d.market_price] : []);
  const lo = Math.min(...all) * 0.95, hi = Math.max(...all) * 1.05, x = (v) => `${((v - lo) / (hi - lo)) * 100}%`;
  const dots = mids.map((m) => {
    const x0 = d.multiples[m];
    return `<div class="dp-row"><div class="dp-name"><b>${multName(m)}</b><div class="muted small">Weight ${pct(x0.weight / totalW, true)} · Peer Median ${mult(x0.peer_median)}</div></div>
      <div class="dp-track"><span class="dp-band" style="left:${x(x0.conservative)};width:calc(${x(x0.aggressive)} - ${x(x0.conservative)})"></span>
        ${Object.entries(x0.implied).filter(([, v]) => fin(v)).map(([t, v]) => `<span class="dp-dot" style="left:${x(v)}" title="${esc(t)}: ${price(v)}"></span>`).join("")}
        <span class="dp-med" style="left:${x(x0.expected)}" title="median ${price(x0.expected)}"></span>
        ${fin(d.market_price) ? `<span class="dp-price" style="left:${x(d.market_price)}"></span>` : ""}</div>
      <div class="ff-num">${price(x0.conservative)} – ${price(x0.aggressive)}</div><div class="ff-num"><b>${price(x0.expected)}</b></div></div>`;
  }).join("");
  const setNames = { sector: "Sector Peers", closest: "Closest Match", synth: "Synthesized Firm" };
  const about = which === "sector" ? "Companies from the target's own sector: the traditional comps set, and the one weighted in the valuation."
    : which === "synth" ? "The course's synthesized firm: peers from both sets weighted so their average growth, discount rate, margin and leverage come as close to the target's as possible. Shown on the football field without weight."
    : `The peers closest on fundamentals, whatever their industry: a check on the sector set${d.source ? ` (${esc(d.source)})` : ""}. Shown on the football field without weight.`;
  const sve = d.sales_vs_ebitda;
  const notes = which === "sector" ? r.notes : d.notes;
  $("val-comps").innerHTML = `<div class="card">
    <div class="card-head"><h2 class="action-title">${headline("comps", "Public Comps")}</h2><span class="muted small">${esc(compsRangeNote(d))}</span></div>
    ${Object.keys(sets).length > 1 ? `<div class="seg" id="comps-set" role="group" aria-label="Peer set" style="margin-bottom:8px">${Object.keys(sets).map((k) =>
      `<button type="button" data-set="${k}" aria-pressed="${k === which}">${setNames[k]} · ${price(sets[k].blend.expected)}</button>`).join("")}</div>` : ""}
    <p class="muted small" style="margin:0 0 8px">${about}</p>
    <div class="dp">
      <div class="dp-row dp-head"><div></div><div class="muted small">Dots = each peer's implied price · band = range · tick = median${fin(d.market_price) ? " · line = share price" : ""}</div>
        <div class="ff-num">Range</div><div class="ff-num">Median</div></div>
      ${dots}
      <div class="dp-row total"><div class="dp-name"><b>Blended ${setNames[which]} Value</b><div class="muted small">${d.peer_weights === "equal" ? "Peers weighted equally" : d.peer_weights === "synthesized" ? "Peers weighted to match the target" : "Peers weighted by closeness"}</div></div><div></div>
        <div class="ff-num">${price(d.blend.conservative)} – ${price(d.blend.aggressive)}</div><div class="ff-num"><b>${price(d.blend.expected)}</b></div></div>
      ${d.blend_equal && d.peer_weights !== "equal" ? `<div class="dp-row"><div class="dp-name">Equal Weights<div class="muted small">Every peer counts the same</div></div><div></div>
        <div class="ff-num">${price(d.blend_equal.conservative)} – ${price(d.blend_equal.aggressive)}</div><div class="ff-num">${price(d.blend_equal.expected)}</div></div>` : ""}
    </div>
    ${matchTable(d, d.peers)}
    <h3 class="block-title" style="margin-top:16px">Multiples and Implied Values</h3>
    <div class="table-wrap"><table class="list">
      <thead><tr><th>Company</th><th>Price</th><th>EV (${unitShort()})</th><th>EV/Sales</th><th>EV/EBITDA</th><th>P/E</th>
        ${mids.map((m) => `<th>Implied (${multName(m)})</th>`).join("")}</tr></thead>
      <tbody>${row(d.target, true)}${d.peers.map((p) => row(p, false)).join("")}</tbody></table></div>
    ${sve ? `<p class="legend-note"><b>EV/Sales vs. EV/EBITDA:</b> EV/Sales = EV/EBITDA × EBITDA margin, so the two differ only by margin: ${esc(d.target.ticker || "the target")} ${pct(sve.target_margin)} against the peers' ${pct(sve.peer_margin)}. ${esc(sentence(sve.note))}</p>` : ""}
    ${notes?.length ? `<p class="legend-note">${notes.map((n) => esc(sentence(n))).join(" · ")}</p>` : ""}
    ${sourceLine("peer prices from comps.json")}
  </div>`;
  $("comps-set")?.querySelectorAll("button").forEach((b) => { b.onclick = () => { state.compsSet = b.dataset.set; renderCompsCard(); }; });
}

// ---- comps peer picker ------------------------------------------------------------
// Ranks the sector's companies by closeness on screen figures (z-scores of growth,
// margins, cash-flow stability, capex intensity, leverage and size) plus shared
// traits. Saving writes the ticked tickers (and any prices typed) into
// configs/public/assumptions/{TICKER}/comps.json through the GitHub API. Peers the picker doesn't
// show (entered by hand with "sec": false, or outside this sector) are kept.
export function renderPeerPicker() {
  const root = $("val-peers");
  if (!root) return;
  const me = sectorMe();
  if (!state.sector || !me) {
    root.innerHTML = `<div class="card"><div class="card-head"><h2>Pick Comps Peers from a Sector</h2></div>
      <p class="muted">Screen ${esc(state.company.ticker)}'s sector first (Company detail → Versus its sector); its companies then show here, ranked by similarity, to tick as comps peers.</p></div>`;
    return;
  }
  const current = new Map((state.comps?.details?.peers || []).map((p) => [p.ticker, p]));
  // ranking computed at publish (L3_app/similar.py); a company without a published card falls back to revenue order
  const card = (state.companies?.companies || []).find((c) => c.ticker === state.company.ticker);
  // start at the company's industry when it has enough members to pick from, else widen
  if (state.peerLevel === undefined) {
    const opts = levelOptions();
    state.peerLevel = ([...opts].reverse().find((o) => o.rows.length >= 6) || opts[0])?.level;
  }
  const rows = new Map(levelRows("peerLevel").rows.map((c) => [c.ticker, c]));
  const ranked = (card?.peers?.[state.sectorMeta.id] || [...rows.values()].filter((c) => c.ticker !== me.ticker)
    .map((c) => ({ ticker: c.ticker, score: null, traits_shared: Object.keys(me.traits).filter((k) => c.traits[k] === me.traits[k]).length })))
    .filter((r) => rows.has(r.ticker)).map((r) => ({ c: rows.get(r.ticker), score: r.score, traits: r.traits_shared }));
  const inView = ranked.filter((r) => current.has(r.c.ticker));
  const ticked = new Set((inView.length ? inView : ranked.slice(0, 6)).map((r) => r.c.ticker));
  const demo = state.company.demo || state.sector.demo;
  root.innerHTML = `<div class="card"><div class="card-head"><h2>Comps Peers from ${esc(state.sector.label)}</h2>
      ${sectorPicker()}<span class="muted small" id="pp-count"></span></div>
    ${levelBar("peerLevel")}
    <p class="muted small">Ranked by closeness on growth, margins, cash-flow stability, capex intensity, leverage and size, plus shared traits.
      ${inView.length ? "Ticked = the peers in the current comps run." : "The six closest are ticked to start."}
      A peer needs a share price until a market-data source is added; type one here or in comps.json.</p>
    <div class="table-wrap"><table class="list" id="pp-table"><thead><tr><th>Use</th><th>Company</th><th>Similarity</th><th>Traits Shared</th>
      <th>Revenue</th><th>3Y CAGR</th><th>Op. Margin</th><th>Debt/EBITDA</th><th>Price</th><th title="Analysts' earnings growth per year, next 5 years (Yahoo Analysis). Blank = the market-data figure, if any">5-Yr Growth %</th></tr></thead><tbody>
      ${ranked.map((r) => { const c = r.c, cur = current.get(c.ticker); return `<tr>
        <td><input type="checkbox" value="${esc(c.ticker)}" ${ticked.has(c.ticker) ? "checked" : ""} aria-label="Use ${esc(c.ticker)}"></td>
        <td><b>${esc(c.ticker)}</b> <span class="muted small">${esc(c.name || "")}</span></td>
        <td>${fin(r.score) ? pct(r.score, true) : NA}</td><td title="${Object.entries(c.traits).map(([k, x]) => `${TRAIT_NAMES[k] || k}: ${titleCase(x)}`).join("\n")}">${r.traits} of 4</td>
        <td>${money(c.revenue)}</td><td>${pct(c.revenue_cagr)}</td><td>${pct(c.operating_margin)}</td><td>${mult(c.debt_to_ebitda)}</td>
        <td><input type="number" class="pp-price" data-t="${esc(c.ticker)}" min="0" step="0.01" placeholder="Market" value="${cur?.price ?? ""}" aria-label="${esc(c.ticker)} price"></td>
        <td><input type="number" class="pp-growth" data-t="${esc(c.ticker)}" step="0.1" placeholder="${fin(cur?.growth_5y) ? (cur.growth_5y * 100).toFixed(1) : "Analysts"}"
          value="${cur?.figure_sources?.growth_5y === "typed in comps.json" && fin(cur.growth_5y) ? (cur.growth_5y * 100).toFixed(1) : ""}" aria-label="${esc(c.ticker)} analysts' 5-year growth, %"></td></tr>`; }).join("")}
    </tbody></table></div>
    <p class="small"><label>${esc(state.company.ticker)}'s analysts' 5-year growth, %
      <input type="number" id="pp-target-growth" step="0.1" style="width:90px"
        placeholder="${fin(state.comps?.details?.target?.growth_5y) ? (state.comps.details.target.growth_5y * 100).toFixed(1) : "Analysts"}"
        value="${state.comps?.details?.target?.figure_sources?.growth_5y === "typed in comps.json" ? (state.comps.details.target.growth_5y * 100).toFixed(1) : ""}"></label>
      <span class="muted">Blank uses market data (Yahoo's Analysis page, else Alpha Vantage's estimates). Typed figures win.</span></p>
    <div class="actions">
      <button type="button" class="primary" id="pp-save" ${demo ? "disabled" : ""}>Save Peers</button>
      <button type="button" id="pp-run" ${demo ? "disabled" : ""}>Run Comps</button>
      <span class="status" role="status" id="pp-status">${demo ? "Demo data: saving is off." : ""}</span>
    </div>
    <p class="legend-note">A company run picks its six closest peers on its own; change the ticks here and Save Peers, or
      Run Comps to value ${esc(state.company.ticker)} against them in this browser (it saves the ticks first).
      Each peer needs a price: type it, or add an Alpha Vantage or Finnhub key on the Run page to fetch prices.
      Peers not listed here (entered by hand, or from outside this sector) are kept.</p></div>`;
  wireSectorPicker(root);
  wireLevelBar(root, renderPeerPicker);
  const count = () => { $("pp-count").textContent = `${root.querySelectorAll("#pp-table input[type=checkbox]:checked").length} ticked`; };
  root.querySelectorAll("#pp-table input[type=checkbox]").forEach((x) => x.onchange = count);
  count();
  $("pp-save").onclick = () => savePeers();
  $("pp-run").onclick = () => runComps();
}

export async function savePeers(quiet = false) {
  const st = $("pp-status"), t = state.company.ticker;
  const picks = [...document.querySelectorAll("#pp-table input[type=checkbox]:checked")].map((x) => x.value);
  const prices = Object.fromEntries([...document.querySelectorAll(".pp-price")].filter((x) => x.value !== "").map((x) => [x.dataset.t, Number(x.value)]));
  const growth = Object.fromEntries([...document.querySelectorAll(".pp-growth")].filter((x) => x.value !== "").map((x) => [x.dataset.t, Number(x.value) / 100]));
  if (!picks.length) { setStatus(st, { ok: false, msg: "Tick at least one peer." }); return false; }
  st.className = "status"; st.textContent = "Saving…";
  // keep what this picker didn't show: hand-entered peers and peers outside the level in view
  const shown = new Set([...document.querySelectorAll("#pp-table input[type=checkbox]")].map((x) => x.value.toUpperCase()));
  const merge = (doc) => {
    const d = doc || { multiples: ["ev_ebitda", "ev_sales"], range: "auto", peers: [] };
    const old = new Map((d.peers || []).map((e) => (typeof e === "string" ? [e.toUpperCase(), { ticker: e.toUpperCase() }] : [String(e.ticker || "").toUpperCase(), e])));
    const kept = [...old.values()].filter((e) => e.sec === false || !shown.has(String(e.ticker || "").toUpperCase()));
    d.peers = [...kept, ...picks.map((p) => {
      const e = { ...(old.get(p) || { ticker: p }) };
      if (prices[p] != null) e.price = prices[p];
      if (growth[p] != null) e.growth_5y = growth[p];
      return e;
    })];
    const tg = $("pp-target-growth")?.value;
    if (tg !== undefined && tg !== "") d.target = { ...(d.target || {}), growth_5y: Number(tg) / 100 };
    else if (tg === "" && d.target) delete d.target.growth_5y;
    d.sources = { ...(d.sources || {}), peers: `picked from ${state.sector.label} (screened ${state.sectorMeta.as_of}) on ${new Date().toISOString().slice(0, 10)}` };
    return d;
  };
  try {                                 // the peers the current comps run used are the starting point
    const mine = deviceAssumptions()[`${t}/comps.json`];
    const base = mine ? JSON.parse(mine) : { multiples: ["ev_ebitda", "ev_sales"], range: "auto",
      peers: (state.comps?.details?.peers || []).map((p) => ({ ticker: p.ticker })),
      ...(state.comps?.details?.closest ? { closest: state.comps.details.closest.peers.map((p) => ({ ticker: p.ticker })) } : {}) };
    await saveAssumption(`${t}/comps.json`, merge(base));
    if (!quiet) setStatus(st, { ok: true, msg: `Saved ${picks.length} peers on this device. Run Comps to value against them.` });
    return true;
  } catch (err) { setStatus(st, { ok: false, msg: `Couldn't save in this browser: ${err.message}` }); return false; }
}

/** Run comps (and the DCF, if it has run) on the peers saved in comps.json. */
export async function runComps() {
  const st = $("pp-status"), t = state.company.ticker;
  const models = [...new Set([...(state.run.models || []).filter((m) => m === "dcf" || m === "comps"), "comps"])];
  if (!(await savePeers(true))) return;
  const btn = $("pp-run");
  btn.disabled = true;
  try { await runInBrowser({ ticker: t, models: models.join(",") }, st); } finally { if (btn.isConnected) btn.disabled = false; }
}

export function bridgeRows(b) {
  const excess = b.cash * (1 - b.operating_cash_pct);
  const other = b.debt - excess - b.net_debt;   // e.g. long-term investments, when included
  const v = (x, o) => [cellOf(acct(x, o))];
  return [
    finRow("PV of Free Cash Flow", v(b.pv_fcf), { indent: 1 }),
    finRow("PV of Terminal Value", v(b.pv_terminal_value), { indent: 1 }),
    finRow("Enterprise Value", v(b.enterprise_value), { kind: "sub" }),
    finRow("Less: Debt", v(-b.debt), { indent: 1 }),
    finRow(`Plus: Cash Beyond Operating Needs (${pct(1 - b.operating_cash_pct, true)} of ${millions(b.cash)})`, v(excess), { indent: 1 }),
    Math.abs(other) > 1 ? finRow("Plus: Long-Term Investments", v(other), { indent: 1 }) : "",
    finRow("Equity Value", v(b.equity_value), { kind: "sub" }),
    finRow("÷ Diluted Shares (M)", v(b.shares), { indent: 1 }),
    finRow("Value per Share", [cellOf(price(b.value_per_share))], { kind: "grand" }),
  ].join("");
}

// Years 1–4, Year 5, Year 10 and the terminal year, on fiscal-year headers (Year 1 = fiscal year in progress).
function dcfProjectionTable(d) {
  const P = d.projection, n = P.length;
  const idx = [...new Set([1, 2, 3, 4, 5, 10, n].filter((y) => y <= n))];
  const head = idx.map((y) => `<th class="${y === 5 || y === 10 || y === n ? "milestone" : ""}">${estLabel(d.base_period, y)}<span class="th-sub">${y === n ? "Terminal" : y === 5 || y === 10 ? `Year ${y}` : y === 1 ? "Closing" : ""}</span></th>`).join("");
  const row = (name, f, o) => finRow(name, idx.map((y) => cellOf(acct(f(P[y - 1])))), o);
  return `<div class="table-wrap"><table>
      <thead><tr><th>${unit().label}</th>${head}</tr></thead>
      <tbody>
        ${row("Revenue", (y) => y.revenue, { kind: "key" })}
        ${row("EBITDA", (y) => y.ebitda, { indent: 1 })}
        ${row("Capital Expenditures", (y) => -y.capex, { indent: 1 })}
        ${row("Increase in Net Working Capital", (y) => -y.change_in_nwc, { indent: 1 })}
        ${row("Unlevered FCF", (y) => y.fcf, { kind: "sub" })}
        ${row("Present Value", (y) => y.pv, { kind: "memo", indent: 1 })}
      </tbody></table></div>`;
}

// WACC (rows) × terminal growth (columns); the base cell outlined, cells shaded by value vs base.
function sensitivityTable(d, base) {
  const g = d.sensitivity;
  if (!g?.values?.length) return '<p class="muted small">Rerun the DCF to add the sensitivity grid.</p>';
  const flat = g.values.flat().filter(fin), lo = Math.min(...flat), hi = Math.max(...flat);
  const tone = (v) => (!fin(v) ? "" : `background-color: color-mix(in srgb, var(--series-1) ${Math.round(6 + 44 * (hi - v) / ((hi - lo) || 1))}%, var(--surface))`);
  return `<div class="table-wrap"><table class="sens">
      <thead><tr><th>Discount Rate ↓ · Terminal Growth →</th>${g.terminal_growth.map((t) => `<th>${pct(t)}</th>`).join("")}</tr></thead>
      <tbody>${g.values.map((row, i) => `<tr><td>${pct(g.wacc[i])} <span class="muted small">(terminal ${pct(g.wacc_terminal[i])})</span></td>${row.map((v, j) =>
        `<td class="${i === 2 && j === 2 ? "base" : ""}" style="${tone(v)}">${fin(v) ? price(v) : NM}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="legend-note">Rows: discount rate (WACC), low to high; the pre-terminal and terminal rates move together. Columns: terminal growth, low to high. Darker = lower value; outlined cell = the stated case.</p>`;
}

const STATUS = { good: ["status--good", "OK"], warning: ["status--warning", "Check"], info: ["", "Info"] };

/** The course's reasonableness checks: terminal value, rates and the first forecast year. */
function checksList(d) {
  const items = [...(d.checks || [])];
  const ex = state.comparison?.cross_checks?.exit_multiple;
  if (ex) items.push(ex);
  const sz = d.seasonal;
  if (sz && fin(sz.gap)) items.push({ label: "Year 1 Revenue vs. the Seasonal Model", status: Math.abs(sz.gap) <= 0.05 ? "good" : "warning",
    value: sz.gap, note: `forecast ${millions(sz.year1_forecast)} against ${millions(sz.year1_estimate)} from ${sz.reported_quarters} reported quarter(s)${sz.reported_quarters < 4 ? " plus the Foster model (trend + persistence of last year's change)" : ""}: ${pct(sz.gap)} apart` });
  if (!items.length) return "";
  const val = (c) => (c.key === "exit_multiple" ? mult(c.value) : c.key === "tv_share" ? pct(c.value, true) : pct(c.value));
  return `<h3 style="margin-top:16px">Course Checks</h3>
    <div class="table-wrap"><table class="list checks"><tbody>${items.map((c) => { const [cls, word] = STATUS[c.status] || STATUS.info;
      return `<tr><td>${esc(c.label)}</td><td class="num">${val(c)}</td><td><span class="${cls}">${word}</span></td><td class="muted small">${esc(sentence(c.note || ""))}</td></tr>`; }).join("")}</tbody></table></div>`;
}

/** Tornado: each input moved alone, low and high; bars sorted by the swing in value per share. */
function tornadoChart(d) {
  const t = d.tornado;
  if (!t?.bars?.length) return "";
  const vals = t.bars.flatMap((b) => [b.low_input_value, b.high_input_value]).concat(t.base);
  const lo = Math.min(...vals), hi = Math.max(...vals), x = (v) => ((v - lo) / ((hi - lo) || 1)) * 100;
  const stepTxt = (b) => (["capex", "ebitda_margin", "growth", "wacc", "terminal_growth", "terminal_wacc"].includes(b.key)
    ? `±${(b.step * 100).toFixed(1)} pts` : `±${num(b.step)}`);
  return `<h3 style="margin-top:16px">What Moves the Value Most</h3>
    <div class="tornado">${t.bars.map((b) => { const a = Math.min(b.low_input_value, b.high_input_value), z = Math.max(b.low_input_value, b.high_input_value);
      return `<div class="tn-row"><div class="tn-name">${esc(b.label)} <span class="muted small">${stepTxt(b)}</span></div>
        <div class="tn-track"><span class="tn-bar" style="left:${x(a)}%;width:${x(z) - x(a)}%"></span><span class="tn-base" style="left:${x(t.base)}%"></span></div>
        <div class="ff-num">${price(b.low_input_value)} / ${price(b.high_input_value)}</div></div>`; }).join("")}</div>
    <p class="legend-note">Each input moved down and up on its own, everything else at the stated case (${price(t.base)}, the line). Values are at the low / high input. The longest bar is the assumption worth arguing about first.</p>`;
}

export function renderDcfCard() {
  const r = state.dcf, d = r?.details;
  if (!d?.bridge) return;
  const b = d.bridge, rt = d.rates, t = d.terminal, sc = d.scenarios;
  const card = document.createElement("div");
  card.className = "card";
  const tile = (l, v, sub = "") => `<div class="tile"><div class="label">${esc(l)}</div><div class="value">${v}</div>${sub ? `<div class="delta">${esc(sub)}</div>` : ""}</div>`;
  card.innerHTML = `
    <div class="card-head"><h2 class="action-title">${headline("dcf", "DCF Detail")}</h2>
      <span class="muted small">${esc(d.mode === "implied" ? "Implied Mode: growth solved to match the price" : "Forecast Mode")} · Base ${esc(d.base_period.kind === "fiscal" ? String(d.base_period.fiscal_year) : d.base_period.label)}${d.default_case
        ? ` · <span class="tile-tag" title="No configs/public/assumptions/${esc(state.company.ticker)}/dcf.json: growth from the company's history, rates from the data. Add a dcf.json to set your own.">Default Assumptions</span>` : ""}</span></div>
    <div class="tiles">
      ${tile("Value per Share", price(b.value_per_share), `Simulated Bear ${price(r.value_per_share.p10)} – Bull ${price(r.value_per_share.p90)}`)}
      ${d.implied_growth != null ? tile("Implied Near-Term Growth", pct(d.implied_growth), `At price ${price(d.market_price)}`) : tile("Share Price", quote(d.market_price), d.price_implied_growth != null
        ? `Implies ${pct(d.price_implied_growth)} year-1 growth, fading to ${pct(d.drivers.revenue.g_terminal)} (this case: ${pct(d.drivers.revenue.g0)})`
        : state.detail.market?.price === d.market_price ? marketLine(state.detail.market).replace(/<[^>]+>/g, "") : "From the DCF assumptions")}
      ${tile("WACC", pct(rt.wacc), `Terminal year ${pct(rt.wacc_terminal)}`)}
      ${tile("Terminal Value Share", pct(d.terminal_value_share), `Terminal EV/EBITDA ${mult(t.ev_to_ebitda)}`)}
    </div>
    <div class="grid-2">
      <div><h3>EV to Equity Bridge (${unitShort()})</h3><div class="table-wrap"><table class="kv-table"><tbody>${bridgeRows(b)}</tbody></table></div></div>
      <div><h3>Discount Rates</h3><div class="table-wrap"><table class="kv-table"><tbody>
        <tr class="group"><td colspan="2">Cost of Equity</td></tr>
        ${finRow("Beta: Observed → Unlevered → Relevered", [cellOf(`${num(rt.beta_levered_observed)} → ${num(rt.beta_unlevered)} → ${num(rt.beta_relevered)}`)], { indent: 1 })}
        ${finRow("Target Debt / Equity", [cellOf(num(rt.target_debt_to_equity))], { indent: 1 })}
        ${finRow("Cost of Equity", [cellOf(pct(rt.cost_of_equity))], { kind: "sub", indent: 1 })}
        <tr class="group"><td colspan="2">Cost of Debt</td></tr>
        ${fin(rt.country_risk_premium) && rt.country_risk_premium ? finRow("Country Risk Premium (in cost of equity)", [cellOf(pct(rt.country_risk_premium))], { indent: 1 }) : ""}
        ${rt.total_beta ? finRow(`Total Beta for a Private Owner (÷ √R², R² ${num(rt.total_beta.r_squared)})`, [cellOf(`× ${num(rt.total_beta.multiplier)}`)], { indent: 1 }) : ""}
        ${finRow(`Pre-Tax Cost of Debt (${esc({ interest_over_debt: "interest ÷ debt", given: "given", fallback: "fallback yield", synthetic_rating: "risk-free + rating spread", no_debt: "no debt" }[rt.cost_of_debt_method] || "given")})`, [cellOf(pct(rt.pre_tax_cost_of_debt))], { indent: 1 })}
        ${rt.synthetic_rating ? finRow(`Synthetic Rating (EBIT ÷ interest ${times(rt.synthetic_rating.coverage)})`, [cellOf(`${esc(rt.synthetic_rating.rating)} · +${pct(rt.synthetic_rating.spread)}`)], { indent: 1, kind: "memo" }) : ""}
        ${finRow("Weights: Equity / Debt", [cellOf(`${pct(rt.equity_weight)} / ${pct(rt.debt_weight)}`)], { indent: 1 })}
        ${finRow("WACC (Pre-Terminal)", [cellOf(pct(rt.wacc))], { kind: "grand" })}
        <tr class="group"><td colspan="2">Terminal Year</td></tr>
        ${finRow("Risk-Free Rate", [cellOf(pct(rt.risk_free_terminal))], { indent: 1 })}
        ${finRow("Cost of Equity", [cellOf(pct(rt.cost_of_equity_terminal))], { indent: 1 })}
        ${finRow("WACC (Terminal Year)", [cellOf(pct(rt.wacc_terminal))], { kind: "sub" })}
        ${finRow("Terminal Growth", [cellOf(pct(t.growth))], { indent: 1, kind: "memo" })}
        ${finRow("Terminal ROIC", [cellOf(pct(t.roic))], { indent: 1, kind: "memo" })}
      </tbody></table></div></div>
    </div>
    <h3 style="margin-top:16px">Projection (${unitShort()})</h3>
    ${dcfProjectionTable(d)}
    <p class="legend-note">Free cash flow = EBITDA × (1 − t) + D&amp;A × t − capex − ΔNWC, so it isn't the simple sum of the lines above.</p>
    ${d.private ? `<p class="legend-note"><b>Private firm:</b> ${pct(d.private.discount, true)} discount on equity value for illiquidity${d.private.life_years ? `; the terminal value covers ${d.private.life_years} years, not forever` : ""}.</p>` : ""}
    ${checksList(d)}
    ${tornadoChart(d)}
    <p class="legend-note">${discountingNote(d)} The values above are the stated case; the range comes from the simulation (Spread of Simulated Outcomes).${r.notes?.length ? " " + esc(r.notes.filter((n) => !n.startsWith("range =")).join(" ")) : ""}</p>`;
  ($("val-dcf") || $("val-body")).appendChild(card);
}

// ---------------------------------------------------------------- results frame

const METHOD_GAP = {
  comps: "prices peers on today's multiples, so it moves with the market; the DCF rests on this company's own cash-flow forecast",
  precedents: "includes the control premium buyers paid in past deals",
  lbo: "is capped by what a financial buyer can finance",
};

/** One line on why the ranges differ: each method's median against the DCF's, with the method reason. */
function whyTheyDiffer(methods) {
  const dcf = methods.find((m) => m.model === "dcf");
  if (!dcf) return "";
  const parts = methods.filter((m) => m !== dcf && METHOD_GAP[m.model]).map((m) => {
    const gap = m.value_per_share.p50 / dcf.value_per_share.p50 - 1;
    const where = Math.abs(gap) < 0.02 ? "in line with" : `${Math.abs(gap * 100).toFixed(0)}% ${gap > 0 ? "above" : "below"}`;
    return `${esc(methodName(m))} sits ${where} the DCF: it ${METHOD_GAP[m.model]}`;
  });
  return parts.length ? `<p class="why"><b>Why they differ.</b> ${parts.join(". ")}.</p>` : "";
}

/** The DCF's two comparison cases: the fade alone (momentum) and revenue held flat (the yardstick). */
function yardsticks() {
  const d = state.dcf?.details, m = d?.momentum, y = d?.yardstick;
  if (!m && !y) return "";
  return `<br>Base case ${price(d.simulation.base_per_share)} blends no change, the company's own growth and its sector's.`
    + (m ? ` Momentum (own growth only): ${price(m.value_per_share)}.` : "")
    + (y ? ` Flat revenue for five years: ${price(y.flat_revenue_per_share)}.` : "");
}

/** Calibrated revenue range three years out (80%), as a share of the stated case. */
function revenueRange(rr) {
  const b = rr?.bands?.["80"]?.find((x) => x.year === 3);
  const hit = rr?.tested?.levels?.["80"]?.["3"]?.coverage;
  return `<dt>Revenue, 3 yrs out (80%)</dt><dd class="num">${b ? `${pct(b.low - 1)} to +${pct(b.high - 1)}` : NA}</dd>`
    + (fin(hit) ? `<dt class="muted small">Held in testing</dt><dd class="num muted small">${pct(hit)}</dd>` : "");
}

/** Left column: company, key assumptions (simulated ranges), run info and downloads. */
function renderSide() {
  const side = $("val-side");
  if (!side) return;
  const co = state.company, e = state.detail.entity || {}, s = simulationSummary(), base = `${runRoot()}${co.ticker}/${state.run.as_of}`;
  const rng = (spec, f) => (spec?.dist === "triangular" ? `${f(spec.low)}–${f(spec.high)}` : spec?.dist ? esc(spec.dist) : NA);
  side.innerHTML = `
    <div class="side-block"><div class="eyebrow">Company</div>
      <b>${esc(co.name)}</b><div class="muted small">${esc(co.ticker)}${e.sic ? ` · SIC ${esc(e.sic)}` : ""} · ${co.demo ? "synthetic" : "public filings"}</div></div>
    <div class="side-block"><div class="eyebrow">Key Assumptions</div>
      ${s ? `<dl class="kv">${s.inputs.revenue ? revenueRange(state.dcf.details.simulation.revenue_range) : `<dt>Near-term growth</dt><dd class="num">${rng(s.inputs.growth, pct)}</dd>`}
        <dt>Discount rate</dt><dd class="num">${rng(s.inputs.wacc, pct)}</dd>
        <dt>Terminal growth</dt><dd class="num">${rng(s.inputs.terminal_growth, pct)}</dd></dl>`
        : '<p class="muted small">No DCF simulation for this run.</p>'}</div>
    <div class="side-block"><div class="eyebrow">Run</div>
      <p class="small num">${s ? `${s.runs.toLocaleString()} runs · seed ${s.seed} · ` : ""}as of ${esc(state.run.as_of)}<br>
        <span class="muted">Latest filing ${esc(state.detail.latest?.annual || "")}${state.detail.latest?.ttm ? ` · ${esc(state.detail.latest.ttm.replace("TTM", "LTM"))}` : ""}</span></p></div>
    <div class="side-block"><div class="eyebrow">Downloads</div>
      <ul class="downloads">
        ${state.dcf ? `<li><a href="${esc(fileHref(`${base}/model_results/dcf.json`))}" download>DCF results (JSON)</a></li>` : ""}
        ${state.run.comparison ? `<li><a href="${esc(fileHref(runRoot() + state.run.comparison))}" download>Reconciliation (JSON)</a></li>` : ""}
        ${state.run.full ? `<li><a href="${esc(fileHref(runRoot() + state.run.full))}" download>Company detail, full history (JSON)</a></li>` : ""}
      </ul></div>`;
}

function renderKpis() {
  const box = $("val-kpis");
  if (!box) return;
  const s = simulationSummary();
  const tile = (l, v, sub, main = false) => `<div class="kpi ${main ? "kpi--main" : ""}"><div class="label">${l}</div><div class="kpi__value num">${v}</div><div class="muted small">${sub}</div></div>`;
  box.innerHTML = `<div class="kpis">
    ${tile("Median per Share", s ? price(s.median) : NA, s ? `Stated case ${price(state.dcf.details.simulation.base_per_share)}` : "Run the DCF", true)}
    ${tile("Middle 90%", s ? `${price(s.low)}–${price(s.high)}` : NA, "5th to 95th percentile")}
    ${tile("Terminal Value Share", s ? pct(s.tv) : NA, "Of enterprise value, average run")}
    ${tile("Runs Used", s ? s.used.toLocaleString() : NA, s ? `of ${s.runs.toLocaleString()} · seed ${s.seed}` : "")}
  </div>
  ${s?.ci ? `<p class="legend-note">Precision: the simulated mean is ${price(s.mean)} ± ${price(1.96 * s.se)} (95% interval ${price(s.ci[0])}–${price(s.ci[1])}, standard error ${price(s.se)}), so ${s.used.toLocaleString()} runs are enough: the spread above is the inputs' uncertainty, not simulation noise.</p>` : ""}`;
}

function renderSpread() {
  const box = $("val-spread"), sim = state.dcf?.details?.simulation;
  if (!box) return;
  if (!sim?.histogram) { box.innerHTML = ""; return; }
  const h = sim.histogram, ps = sim.per_share, px = state.comparison?.price;
  box.innerHTML = `<div class="card"><div class="card-head"><h2 class="action-title">${headline("spread", "Spread of Simulated Outcomes")}</h2>
      <span class="muted small">DCF value per share, share of ${sim.runs_used.toLocaleString()} runs</span></div>
    <div id="spread-chart"></div>
    <p class="legend-note">Solid bars = middle 90% (${price(ps.p5)}–${price(ps.p95)}); faded = tails.${h.below + h.above ? ` ${h.below + h.above} extreme runs fall outside the axis.` : ""}
      ${yardsticks()}
      ${sim.revenue_range ? "Draws: revenue paths from the model's past misses on SEC filings (calibrated by years out and scaled to this company's revenue volatility), discount rate and terminal growth triangular around the stated case." : "Draws: near-term growth, discount rate and terminal growth, each triangular around the stated case."}</p></div>`;
  histogramChart($("spread-chart"), { counts: h.counts, edges: h.edges, band: [ps.p5, ps.p95], format: price, label: "Spread of simulated outcomes",
    markers: [{ label: "Median", value: ps.p50 }, ...(fin(px) ? [{ label: "Price", value: px, dash: true }] : [])] });
}

function renderSensitivity() {
  const box = $("val-sens"), d = state.dcf?.details;
  if (!box) return;
  box.innerHTML = d?.bridge ? `<div class="card"><div class="card-head"><h2 class="action-title">${headline("sensitivity", "Sensitivity")}</h2><span class="muted small">Discount rate × terminal growth, value per share</span></div>
    ${sensitivityTable(d, d.bridge.value_per_share)}</div>` : "";
}


/** Range wording for the comps card. Quartiles need four peers with a multiple; a multiple with
 *  fewer (say EV/EBITDA when one peer's EBITDA is negative) uses lowest to highest, and says so. */
function compsRangeNote(d) {
  if (d.range_method === "min_max") return "Range = lowest to highest implied price (fewer than 4 peers)";
  const short = Object.values(d.multiples || {}).filter((m) => m.weight > 0 && m.range === "min_max").map((m) => m.label);
  return short.length ? `Range = Q1 to Q3 implied price; lowest to highest for ${short.join(", ")} (fewer than 4 peers)`
    : "Range = Q1 to Q3 implied price";
}
