// Overview and Method pages. Every number shown comes from the engine's JSON (dcf.json,
// changelog.json); this file only lays it out.
import { esc, fin, NA, pct, price, quote } from "./format.js";
import { $, getJSON, state } from "./state.js";

const repoUrl = () => {
  const h = location.hostname, first = location.pathname.split("/").filter(Boolean)[0];
  return h.endsWith(".github.io") && first ? `https://github.com/${h.split(".")[0]}/${first}` : "https://github.com/Courtizy/valuation";
};

/** The headline numbers for the selected company, from the DCF's simulation block. */
export function simulationSummary() {
  const s = state.dcf?.details?.simulation;
  if (!s?.per_share) return null;
  const m80 = s.middle_80 || [s.per_share.p10, s.per_share.p90];
  return { low: s.middle_90[0], high: s.middle_90[1], low80: m80[0], high80: m80[1], median: s.per_share.p50, tv: s.terminal_value_share,
    tested: s.revenue_range?.tested?.levels || null,
    runs: s.runs, used: s.runs_used, seed: s.seed, inputs: s.inputs,
    mean: s.per_share.mean, se: s.per_share.standard_error, ci: s.per_share.mean_ci95 };
}

// ---------------------------------------------------------------- overview
// A landing like Turn Pattern Sustainability's: the question, the Results screen, what the dated studies
// found, then one row per part of the app with a screenshot (site/img, from scripts/site_screenshots.js).
// Every figure is read from the data: the studies' results (data/studies.json) and Apple's published DCF.

const ov = { studies: undefined, apple: undefined };

async function loadOverviewData() {
  if (ov.studies === undefined) ov.studies = await getJSON("data/studies.json").catch(() => null);
  if (ov.apple === undefined && state.index) {
    ov.apple = null;
    const co = state.index?.companies?.find((c) => c.ticker === "AAPL" && !c.demo && !c.device);
    const run = co?.runs?.find((r) => (r.models || []).includes("dcf"));
    if (run) {
      const dcf = await getJSON(`data/AAPL/${run.as_of}/model_results/dcf.json`).catch(() => null);
      const d = dcf?.details;
      if (d && fin(d.price_implied_growth)) ov.apple = { as_of: run.as_of, implied: d.price_implied_growth, g0: d.drivers?.revenue?.g0, price: d.market_price };
    }
  }
}

const frame = (url, img, alt, w = 1280, h = 800) => `<figure class="lp-frame">
    <div class="lp-frame__bar" aria-hidden="true"><i></i><i></i><i></i><span class="num">${esc(url)}</span></div>
    <img src="${img}" alt="${esc(alt)}" loading="lazy" width="${w}" height="${h}"></figure>`;
const feature = (step, title, text, img, alt, flip = false, hash = "#valuation") => `<section class="lp-feature${flip ? " lp-feature--flip" : ""}">
    <div class="lp-copy"><span class="sec-label">${step}</span><h3 class="lp-h">${title}</h3><p class="lp-muted">${text}</p></div>
    <a href="${hash}" class="lp-shot" aria-label="Open ${esc(title)}">${frame(`courtizy.github.io/valuation/${hash}`, img, alt)}</a></section>`;
const phone = (img, alt, step, line) => `<figure class="lp-phone"><img src="${img}" alt="${esc(alt)}" loading="lazy" width="390" height="844">
    <figcaption><strong>${esc(step)}</strong><span>${esc(line)}</span></figcaption></figure>`;
const whole = (v) => (fin(v) ? `${Math.round(v * 100)}%` : NA);
const dollarsM = (v) => (fin(v) ? `$${Math.round(v).toLocaleString("en-US")}M` : NA);

function foundCards() {
  const s = ov.studies?.["sysco-fy2026"], a = ov.studies?.["apple-fy2027"], live = ov.apple, gh = `${repoUrl()}/tree/main/`;
  const cards = [];
  if (s) {
    const e = s.cfo_error_pct;
    cards.push(`<div class="card lp-study">
      <span class="chip">${esc(s.company)} · as of ${esc(s.cutoff)}</span>
      <h4>Next year's cash flow turned on one judgment: working capital.</h4>
      <p class="lp-muted">Standing on the day Sysco filed its FY2025 10-K, the case chosen then forecast FY2026 operating cash flow of ${dollarsM(s.cfo.a)}; the other defensible reading gave ${dollarsM(s.cfo.b)}.
        Sysco reported ${dollarsM(s.cfo.actual)}: the choice made at the cutoff missed by ${whole(Math.abs(e.A_hold_ratio))}, the alternative by ${whole(Math.abs(e.B_repeat_fy2025))}. Which industry its risk is benchmarked to moves the value more, ${price(s.per_share.a)} against ${price(s.per_share.a_grocery)} a share.</p>
      <a href="${gh}${esc(s.path)}" target="_blank" rel="noopener">Read the study →</a></div>`);
  }
  if (a) {
    cards.push(`<div class="card lp-study">
      <span class="chip">${esc(a.company)} · FY${esc(a.base_year_end.slice(0, 4))} 10-K</span>
      <h4>The price needs ${live ? `about ${Math.round(live.implied / a.growth_year1)} times` : "far more than"} the growth Apple's own filings support.</h4>
      <p class="lp-muted">Built product line by product line from five years of 10-K sales, Apple's own case grows ${pct(a.growth_year1)} next year, fading to 3%.${live
        ? ` At the ${quote(live.price)} close on ${esc(live.as_of)}, the share price implies ${pct(live.implied)} year-one growth on the same fade.` : ""}
        Similar companies grew a median ${pct(a.similar_companies_median)} a year.</p>
      <a href="${gh}${esc(a.path)}" target="_blank" rel="noopener">Read the study →</a></div>`);
  }
  return cards.join("");
}

export async function renderOverview() {
  const body = $("ov-body");
  if (!body || state.tab !== "overview") return;
  await loadOverviewData();
  if (state.tab !== "overview") return;
  const found = foundCards();
  body.innerHTML = `<div class="lp">
    <section class="lp-hero">
      <div class="lp-hero__copy">
        <p class="lp-eyebrow">03 · Deals</p>
        <h2 class="lp-title">What is it worth?<br>And how sure are we?</h2>
        <p class="lp-lead">Pick a public company and a date. The model rebuilds its statements from SEC filings as they stood that day, values it with a simulated DCF and peer comps, and shows where the methods agree, where they split, and which assumption moves the answer most.</p>
      </div>
      <div class="lp-hero__shot">
        <a href="#valuation" aria-label="Open the Results screen">${frame("courtizy.github.io/valuation/#results", "img/answer.webp", "The Results screen: the value per share against the share price, and every method on one football field.")}</a>
        <span class="lp-cap">The Results screen, live data</span>
      </div>
      <div class="lp-hero__cards">
        <div class="card"><strong>One answer per company</strong><p>A value per share against the price, its range, and the weight each method carries and why.</p></div>
        <div class="card"><strong>Every number shows its work</strong><p>From the filing to the bridge to the value per share, with the checks each run passed.</p></div>
        <div class="card"><strong>Any date, no hindsight</strong><p>Only what was filed by the as-of date counts, so a past valuation reruns as it looked then.</p></div>
      </div>
    </section>

    ${found ? `<section class="lp-found card">
      <span class="sec-label">What it found · dated studies</span>
      <h3 class="lp-h">The answer turns on one or two judgments. The studies show which, and by how much.</h3>
      <div class="lp-studies">${found}</div>
    </section>` : ""}

    ${feature("1 · The answer", "Value, price and every method on one line.",
      "The blended value per share against the share price, then each method's range on a football field: the weight it carries, why it carries it, and why the methods differ. Bear, Base and Bull reset every number on the page.",
      "img/field.webp", "The answer: the blended value, the share price and the gap, over the football field of methods.")}
    ${feature("2 · How far it can move", "Two thousand runs, and the grid a reviewer asks for.",
      "The DCF reruns 2,000 times, drawing revenue from the model's own past forecast misses and the discount rate and terminal growth from ranges. The spread shows how many runs reach the price; the grid shows discount rate against terminal growth.",
      "img/moves.webp", "The spread of simulated values per share with the price marked, and the discount rate by terminal growth grid.", true)}
    ${feature("3 · How each method gets there", "From enterprise value to a share, line by line.",
      "The DCF card walks from cash flows to enterprise value, equity value and the value per share, builds the discount rate from beta and the risk premium, and says what growth today's price implies. Course checks and a tornado of the inputs follow.",
      "img/dcf.webp", "The DCF card: value per share, share price with the growth it implies, WACC, terminal value share, the equity bridge and discount rates.")}
    ${feature("Company detail", "The statements as filed, on any date.",
      "Annual, quarterly and trailing-twelve-month statements rebuilt from XBRL, with tie-out checks against a second source, ratios in three frameworks, and where the company sits among its sector's quartiles.",
      "img/company.webp", "Company Detail for Sysco: headline figures, revenue with its projection band, returns against the cost of capital, margins and cash conversion.", true, "#company")}
    ${feature("Run any company", "Any SEC filer, valued in your browser.",
      "Type a ticker and the same Python engine runs here under Pyodide: filings, the DCF and comps on automatically picked peers. Nothing is published and nothing leaves the device.",
      "img/run.webp", "The Run page: a ticker and as-of date, Run Here, and a sector screen.", false, "#run")}

    <section class="lp-also">
      <h3 class="lp-h">Also in the app</h3>
      <div class="lp-cards">
        <div class="card"><strong>Pick the peers</strong><p class="lp-muted">Sector peers and like companies from any sector, each rated on how close it is; change the set and rerun comps.</p></div>
        <div class="card"><strong>Deal view <span class="exp-tag">Experimental</span></strong><p class="lp-muted">Synergies, an offer and prior deals against the standalone range, kept apart from the standalone value.</p></div>
        <div class="card"><strong>A file for every number</strong><p class="lp-muted">Download the DCF, the reconciliation and the full company history as JSON, each stamped with its inputs.</p></div>
      </div>
    </section>

    <section class="lp-phone-row">
      <div class="lp-copy"><span class="sec-label">On your phone</span><h3 class="lp-h">The answer first, on any screen.</h3>
        <p class="lp-muted">The same pages stack on a phone, with the answer near the top and the page tabs at the bottom.</p></div>
      <div class="lp-phones">
        ${phone("img/phone-answer.webp", "Results on a phone: the value per share first.", "Read", "The value and the price")}
        ${phone("img/phone-field.webp", "The football field on a phone.", "Compare", "Every method's range")}
        ${phone("img/phone-company.webp", "Company Detail on a phone.", "Check", "The statements behind it")}
      </div>
    </section>

    <section class="ov-section"><span class="sec-label">How it works</span>
      <div class="ov-steps">
        ${step("01", "Normalize the filings", "SEC statements mapped to one consistent set of line items, with balance and tie-out checks on every run.")}
        ${step("02", "Value it more than one way", "A simulated DCF and trading comparables, weighted by the company's profile. Precedents and the deal view stay experimental.")}
        ${step("03", "Simulate the range", "Revenue drawn from the model's own past misses on SEC filings, discount rate and terminal growth as ranges, 2,000 seeded runs; then reconcile where the methods disagree.")}
      </div>
    </section>
    <div class="ov-pair">
      <div class="ov-box"><h3>What it can't tell you</h3>
        <p>It's analysis of method, not a buy or sell call. Built for non-financial operating companies; banks, REITs and biotech need different frameworks. Terminal value often dominates, so the range is only as good as the long-run assumptions.</p></div>
      <div class="ov-box"><h3>Built on</h3>
        <p>Public SEC filings (XBRL company facts), the FRED 10-year Treasury rate, Damodaran's industry betas and risk premium, and market prices from Yahoo Finance. A pure-Python engine; this page shows precomputed results.</p>
        <a href="${repoUrl()}" target="_blank" rel="noopener">Code on GitHub</a></div>
    </div>
  </div>`;
}

const step = (n, title, text) => `<div class="ov-step"><span class="ov-step__n num">${n}</span><b>${title}</b><span class="muted">${text}</span></div>`;

// ---------------------------------------------------------------- method

const SECTIONS = [["m-problem", "Problem"], ["m-inputs", "Inputs and sources"], ["m-model", "The model"],
  ["m-validation", "Validation"], ["m-limits", "Limits"], ["m-changelog", "Changelog"]];

const INPUTS = [
  ["Financial statements", "Normalized line items, annual / quarterly / LTM", "SEC EDGAR company facts (XBRL)"],
  ["Industry", "SIC code → sector › group › industry", "SEC EDGAR submissions"],
  ["Sector benchmarks", "Quartiles across the sector", "SEC frames API"],
  ["Risk-free rate", "10-year Treasury yield", "FRED (DGS10)"],
  ["Near-term growth, margins", "Stated case: company history fading to 2.5%", "Company history or configs/public/assumptions"],
  ["Revenue range", "The model's past misses by years out, scaled to the company's revenue volatility", "Forecast-accuracy study on SEC filings (Courtizy/research), configs/public/calibration"],
  ["Beta", "Industry unlevered beta (cash-corrected), relevered at the company's own D/E", "Aswath Damodaran, NYU Stern: US industry betas"],
  ["Equity risk premium", "Implied ERP (FCFE), start of the year", "Aswath Damodaran, NYU Stern: implied ERP"],
  ["Discount rate (WACC)", "Triangular range around the built-up rate", "CAPM on the beta and ERP above; D/E at the model's own equity value"],
  ["Share price, peer prices", "Last close, 52-week range and 5-year monthly beta", "Yahoo Finance (unofficial endpoints), checked against Alpha Vantage when a key is set; synthetic in the Demo"],
  ["Peer set", "Hand-picked or ranked by similarity", "configs/public/assumptions/{ticker}/comps.json"],
];

const MODEL = [
  ["Normalize", "Map each filing's tags to one canonical set of line items; derive Q4 and LTM; check that the balance sheet balances and subtotals tie."],
  ["Value", "DCF on a three-statement projection, trading comparables on the peer range, precedents (illustrative). Each method has its own range."],
  ["Simulate", "2,000 seeded runs over near-term growth, WACC and terminal growth. Runs where the terminal WACC isn't above growth are dropped. The middle 90% is the headline range."],
  ["Reconcile", "Weights follow the company's measured profile (stage, predictability, asset intensity, leverage); the football field shows each range and why they differ."],
];

const VALIDATION = [
  ["Projected statements balance and cash ties", "Done", "Unit tests on every build"],
  ["Normalized statements tie to reported totals", "Done", "Balance, gross profit and net income checks run with every normalization, shown under Statements"],
  ["Filed figures cross-checked against a second source", "Done", "Each run compares the SEC figures with Yahoo's for the same years (2%) and lists any that differ"],
  ["Simulation is seeded and reproducible", "Done", "Same inputs and seed give the same numbers"],
  ["Ratios, DCF, comps, synergy models, transaction comps and the deal summary match the course workbooks", "Done locally", "Parity tests need the workbooks, so they're skipped in CI"],
  ["Shared math imports nothing else from the app", "Done", "Enforced by a test until it moves to Shared Core"],
  ["Revenue forecasts and ranges back-tested against later SEC filings", "Done", "Research Study 01 scores the forecasts and their 80% ranges against what companies later reported"],
  ["Live runs reviewed on real tickers against published estimates", "Planned", ""],
  ["Parity and seeded-run suites in CI", "Planned", ""],
];

export async function renderMethod() {
  const body = $("method-body");
  if (!body || state.tab !== "method") return;
  if (!body.dataset.ready) {
    body.dataset.ready = "1";
    body.innerHTML = `<div class="method">
      <nav class="method-nav" aria-label="On this page">${SECTIONS.map(([id, t]) => `<a href="#${id}" data-jump="${id}">${t}</a>`).join("")}</nav>
      <div class="method-main">
        <section id="m-problem" class="card"><h2>Problem</h2>
          <p>Most valuations end in one number, but every input behind it is an estimate. A decision-maker needs the range of reasonable values, and which assumptions move it most.</p></section>
        <section id="m-inputs" class="card"><h2>Inputs and sources</h2>
          <div class="table-wrap"><table class="list"><thead><tr><th>Input</th><th>Form</th><th>Source</th></tr></thead>
          <tbody>${INPUTS.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
        <section id="m-model" class="card"><h2>The model</h2>
          <div class="ov-steps">${MODEL.map(([t, x], i) => step(String(i + 1).padStart(2, "0"), t, x)).join("")}</div></section>
        <section id="m-validation" class="card"><h2>Validation</h2>
          <ul class="checklist">${VALIDATION.map(([t, st, note, link]) => `<li><span class="vstat ${st.startsWith("Done") ? "done" : "planned"}">${st}</span>
            <span><b>${esc(t)}</b>${note ? `<span class="muted small"> · ${esc(note)}</span>` : ""}${link ? ` <a class="small" href="${link}">Research &amp; Analysis →</a>` : ""}</span></li>`).join("")}</ul></section>
        <section id="m-limits" class="card"><h2>Limits</h2>
          <p>Analysis of method, not investment advice. Built for non-financial operating companies; banks, insurers, REITs and pre-revenue biotech need different frameworks. US GAAP filers only (no 20-F / IFRS). Terminal value usually carries most of the value, so long-run assumptions matter more than any single year. The public site shows no real market prices.</p></section>
        <section id="m-changelog" class="card"><h2>Changelog</h2><div id="m-changes" class="muted">Loading…</div></section>
      </div></div>`;
    body.querySelectorAll("[data-jump]").forEach((a) => a.onclick = (e) => {
      e.preventDefault(); e.stopPropagation();
      $(a.dataset.jump).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    const log = await getJSON("data/changelog.json").catch(() => null);
    $("m-changes").innerHTML = log?.releases?.length ? log.releases.map((r) => `<div class="release">
        <div><b class="num">${esc(r.version)}</b> <span class="muted small">· ${esc(r.date || "")}</span></div>
        <ul>${(r.items || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>`).join("")
      : "No changelog published yet.";
  }
}
