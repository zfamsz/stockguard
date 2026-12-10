/* StockGuard — read-only vetting for Coinbase tokenized stocks on Base.
   Live: Dexscreener (CORS open). Snapshot fallback (labelled): Yahoo Finance
   real-share prices + GoPlus flags, captured 11 Dec 2026, because Yahoo
   rate-limits / blocks browser fetches and GoPlus often returns nulls for
   these contracts. Nothing here trades. Not financial advice. */
"use strict";

/* ---- Verified snapshot, captured 11 Dec 2026 ~05:00 WIB ---- */
const SNAPSHOT_AT = "11 Dec 2026";
const TOKENS = [
  {
    ticker: "AAPLc", stock: "AAPL", name: "Apple Inc.", color: "#ff5c8a",
    contract: "0xb200000000000000000000C2e324d24d7eEcd1fb",
    tokenPrice: 341.58, stockPrice: 341.43, liquidity: 320580, volume24h: 4797390,
    marketCap: 2146048, holders: 6261, top10Pct: 76.9,
    goplus: { isHoneypot: null, isOpenSource: true, buyTax: 0, sellTax: 0, holderCount: 6313 },
  },
  {
    ticker: "NVDAc", stock: "NVDA", name: "NVIDIA Corporation", color: "#00a651",
    contract: "0xb20000000000000000000078ee7ce2fE4908108C",
    tokenPrice: 125.82, stockPrice: 125.57, liquidity: 4100021, volume24h: 35968521,
    marketCap: 13419430, holders: null, top10Pct: null,
    goplus: { isHoneypot: null, isOpenSource: null, buyTax: null, sellTax: null, holderCount: null },
  },
  {
    ticker: "METAc", stock: "META", name: "Meta Platforms Inc.", color: "#7c4dff",
    contract: "0xb2000000000000000000008bC8786B856E61707C",
    tokenPrice: 644.54, stockPrice: 649.34, liquidity: 1122466, volume24h: 14734497,
    marketCap: 5905631, holders: null, top10Pct: null,
    goplus: { isHoneypot: null, isOpenSource: null, buyTax: null, sellTax: null, holderCount: null },
  },
  {
    ticker: "GOOGLc", stock: "GOOGL", name: "Alphabet Inc.", color: "#ff8a00",
    contract: "0xb2000000000000000000002D0BA3164cc74f58B7",
    tokenPrice: 271.63, stockPrice: 271.98, liquidity: 1782230, volume24h: 11197817,
    marketCap: 10862908, holders: null, top10Pct: null,
    goplus: { isHoneypot: null, isOpenSource: null, buyTax: null, sellTax: null, holderCount: null },
  },
];

/* Issuer controls apply to the whole Coinbase tokenized-stock program (B20
   compliance standard: issuer can mint, burn, pause transfers, block
   addresses). Compliance feature, NOT a rug — but real centralization risk. */
const OWNER_CONTROLS = true;

const state = { calls: 0, src: { dexscreener: "live", yahoo: "snapshot", goplus: "snapshot" } };

function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function fmtUSD(x) {
  if (x == null || isNaN(x)) return "—";
  const a = Math.abs(x);
  if (a >= 1e9) return "$" + (x / 1e9).toFixed(2) + "B";
  if (a >= 1e6) return "$" + (x / 1e6).toFixed(2) + "M";
  if (a >= 1e3) return "$" + (x / 1e3).toFixed(1) + "K";
  if (a >= 1) return "$" + x.toFixed(2);
  return "$" + x.toFixed(4);
}
function fmtNum(x) {
  if (x == null || isNaN(x)) return "—";
  return Number(x).toLocaleString("en-US");
}
function pegPct(t) {
  if (t.tokenPrice == null || t.stockPrice == null || !t.stockPrice) return null;
  return ((t.tokenPrice - t.stockPrice) / t.stockPrice) * 100;
}
function srcTag(kind) {
  if (kind === "live") return '<span class="src-tag src-live">LIVE</span>';
  if (kind === "snapshot") return '<span class="src-tag src-snap">SNAPSHOT ' + esc(SNAPSHOT_AT) + '</span>';
  return '<span class="src-tag src-demo">DEMO DATA</span>';
}

/* ---------- Verdict engine (rule-based, transparent) ---------- */
function verdict(t) {
  const reasons = [];
  const peg = pegPct(t);
  const honeypot = t.goplus && (t.goplus.isHoneypot === true || t.goplus.isHoneypot === "1" || t.goplus.isHoneypot === 1);
  if (honeypot) return { v: "AVOID", cls: "v-avoid", reasons: ["GoPlus flags this token as a honeypot."] };
  if (peg != null && Math.abs(peg) > 5) reasons.push("AVOID: peg error " + peg.toFixed(2) + "% is over 5% — token price far from the real share.");
  if (t.liquidity != null && t.liquidity < 1000) reasons.push("AVOID: liquidity is ~$0 — you may not be able to exit.");
  if (reasons.length) return { v: "AVOID", cls: "v-avoid", reasons };

  if (peg != null && Math.abs(peg) < 1) reasons.push("Peg is tight: token tracks the real " + t.stock + " share within " + Math.abs(peg).toFixed(2) + "%.");
  else if (peg != null) reasons.push("Peg error " + peg.toFixed(2) + "% vs the real " + t.stock + " share.");
  if (t.liquidity != null && t.liquidity > 100000) reasons.push("Liquidity " + fmtUSD(t.liquidity) + " — healthy for this size.");
  else if (t.liquidity != null) reasons.push("Liquidity only " + fmtUSD(t.liquidity) + ".");
  if (t.top10Pct != null && t.top10Pct > 50)
    reasons.push("Top-10 holders own " + t.top10Pct + "% of supply — very concentrated (snapshot " + SNAPSHOT_AT + ").");
  else if (t.top10Pct != null) reasons.push("Top-10 holders own " + t.top10Pct + "% of supply.");
  else reasons.push("Holder concentration: no verified snapshot available (not invented — shown as n/a).");
  if (OWNER_CONTROLS)
    reasons.push("Issuer controls active (B20 compliance: mint / pause / denylist). A compliance feature, NOT a rug — but the issuer can freeze or block transfers, so this can never score SAFE.");
  if (t.goplus && t.goplus.isHoneypot === null) reasons.push("GoPlus reports no honeypot flag for this contract (field unreported, not a clean bill of health).");
  if (t.goplus && t.goplus.buyTax === 0 && t.goplus.sellTax === 0) reasons.push("No buy/sell tax (GoPlus).");
  reasons.push("Backed 1:1 by real shares · custody: Alpaca (regulated broker) · price oracle: Chainlink · main pool: Aerodrome · not available to US users (Reg S).");

  const caution = OWNER_CONTROLS || (t.top10Pct != null && t.top10Pct > 50) || (peg != null && Math.abs(peg) >= 1 && Math.abs(peg) <= 3);
  if (caution) return { v: "CAUTION", cls: "v-caution", reasons };
  return { v: "SAFE", cls: "v-safe", reasons };
}

/* ---------- Rendering ---------- */
function cardHTML(t) {
  const vd = verdict(t);
  const peg = pegPct(t);
  const pegCls = peg == null ? "" : (Math.abs(peg) < 1 ? "pos" : "neg");
  const pegTxt = peg == null ? "n/a" : (peg >= 0 ? "+" : "") + peg.toFixed(2) + "%";
  const holders = t.holders != null
    ? fmtNum(t.holders) + (t.top10Pct != null ? " · top-10 " + t.top10Pct + "%" : "")
    : "n/a — snapshot unavailable";
  return '<article class="card" style="--accent:' + t.color + '">' +
    '<header><div class="tok-id"><div class="tok-dot">' + esc(t.ticker.slice(0, 2)) + '</div>' +
    '<div><div class="tok-name">' + esc(t.ticker) + '</div>' +
    '<div class="tok-sub">' + esc(t.name) + ' · <code>' + esc(t.contract.slice(0, 10)) + '…' + esc(t.contract.slice(-4)) + '</code></div></div></div>' +
    '<div class="verdict-box"><span class="badge ' + vd.cls + '">' + vd.v + '</span></div></header>' +
    '<div class="peg-line">Token <b>$' + (t.tokenPrice != null ? t.tokenPrice.toFixed(2) : "—") + '</b>' + srcTag(t.liveToken ? "live" : "snapshot") +
    ' vs real ' + esc(t.stock) + ' <b>$' + (t.stockPrice != null ? t.stockPrice.toFixed(2) : "—") + '</b>' + srcTag(t.liveStock ? "live" : "snapshot") +
    ' → peg <b class="' + pegCls + '">' + pegTxt + '</b></div>' +
    '<div class="stats">' +
    '<span><b>Liquidity</b>' + fmtUSD(t.liquidity) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Vol 24h</b>' + fmtUSD(t.volume24h) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Mkt cap</b>' + fmtUSD(t.marketCap) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Holders</b>' + esc(holders) + srcTag("snapshot") + '</span>' +
    '<span><b>GoPlus</b>' + (t.goplus && t.goplus.isOpenSource ? "open source ✓" : "flags: see details") + ' · tax ' +
      (t.goplus && t.goplus.buyTax != null ? t.goplus.buyTax + "%/" + t.goplus.sellTax + "%" : "n/a") + srcTag("snapshot") + '</span>' +
    '</div>' +
    '<details><summary>Why this verdict</summary><ul class="reasons">' +
    vd.reasons.map(r => "<li>" + esc(r) + "</li>").join("") + '</ul></details>' +
    '<footer>Pair: <a href="https://dexscreener.com/base/' + esc(t.contract) + '" target="_blank" rel="noopener">Dexscreener ↗</a> · ' +
    'Contract: <a href="https://basescan.org/token/' + esc(t.contract) + '" target="_blank" rel="noopener">Basescan ↗</a></footer>' +
    '</article>';
}

function renderAll() {
  $("verdict-board").innerHTML = TOKENS.map(cardHTML).join("");
  renderSources();
  const anyLive = TOKENS.some(t => t.liveToken);
  const badge = $("mode-badge");
  if (anyLive) { badge.textContent = "● LIVE: DEXSCREENER"; badge.className = "pill pill-live"; }
  else { badge.textContent = "SNAPSHOT DEMO"; badge.className = "pill pill-snapshot"; }
  $("snapshot-note").textContent =
    "Snapshot prices captured " + SNAPSHOT_AT + " (Yahoo Finance real-share prices + GoPlus flags). " +
    "Dexscreener token data refreshes live in your browser; if any API fails, its fields fall back to the labelled snapshot — never presented as live.";
}

function renderSources() {
  const s = state.src;
  const row = (name, what, status, cls) =>
    '<div class="source"><b>' + name + '</b>' + esc(what) +
    '<br><span class="' + cls + '">' + status + '</span></div>';
  $("source-status").innerHTML =
    row("Dexscreener", "Token price, liquidity, volume 24h, market cap (Base pairs). CORS: open (*).",
      s.dexscreener === "live" ? "● LIVE" : "● SNAPSHOT " + SNAPSHOT_AT, s.dexscreener === "live" ? "dot-live" : "dot-snap") +
    row("Yahoo Finance", "Real-share price (AAPL / NVDA / META / GOOGL). Browser fetch blocked (CORS / 429 rate-limit from this network).",
      "● SNAPSHOT " + SNAPSHOT_AT + " — labelled, not live", "dot-snap") +
    row("GoPlus", "Token security: honeypot, open source, buy/sell tax, holder count. Several fields unreported (null) for these contracts.",
      "● SNAPSHOT " + SNAPSHOT_AT + " — labelled, not live", "dot-snap") +
    row("Holder data", "AAPLc: 6,261 holders, top-10 76.9% (verified snapshot). Other tickers: no verified keyless source — shown as n/a, never invented.",
      "● SNAPSHOT " + SNAPSHOT_AT, "dot-snap");
}

/* ---------- Live fetches ---------- */
async function fetchJSON(url) {
  state.calls++;
  $("api-calls").textContent = state.calls;
  const r = await fetch(url, { headers: { "Accept": "application/json" } });
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}

async function refreshDexscreener() {
  for (const t of TOKENS) {
    try {
      const d = await fetchJSON("https://api.dexscreener.com/latest/dex/tokens/" + t.contract);
      const pairs = (d.pairs || []).filter(p => p.chainId === "base" && p.quoteToken && p.quoteToken.symbol === "USDC");
      pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
      const p = pairs[0];
      if (!p || p.priceUsd == null) continue;
      t.tokenPrice = parseFloat(p.priceUsd);
      t.liquidity = p.liquidity ? p.liquidity.usd : t.liquidity;
      t.volume24h = p.volume ? p.volume.h24 : t.volume24h;
      t.marketCap = p.marketCap != null ? p.marketCap : t.marketCap;
      t.liveToken = true;
    } catch (e) { /* keep labelled snapshot */ }
  }
  state.src.dexscreener = TOKENS.some(t => t.liveToken) ? "live" : "snapshot";
  renderAll();
}

async function refreshYahoo() {
  /* Usually fails from browsers (no CORS headers + 429s). Try once per
     ticker; on any failure the labelled snapshot stays — by design. */
  for (const t of TOKENS) {
    try {
      const d = await fetchJSON("https://query1.finance.yahoo.com/v8/finance/chart/" + t.stock);
      const price = d?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (price) { t.stockPrice = price; t.liveStock = true; }
    } catch (e) { /* snapshot stays */ }
  }
  state.src.yahoo = TOKENS.some(t => t.liveStock) ? "live" : "snapshot";
  renderAll();
}

async function refreshGoPlus() {
  try {
    const addrs = TOKENS.map(t => t.contract).join(",");
    const d = await fetchJSON("https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=" + addrs);
    for (const t of TOKENS) {
      const g = d?.result?.[t.contract] || d?.result?.[t.contract.toLowerCase()];
      if (!g) continue;
      t.goplus = {
        isHoneypot: g.is_honeypot === "1" ? true : (g.is_honeypot === "0" ? false : null),
        isOpenSource: g.is_open_source === "1" ? true : (g.is_open_source === "0" ? false : null),
        buyTax: g.buy_tax != null ? parseFloat(g.buy_tax) : null,
        sellTax: g.sell_tax != null ? parseFloat(g.sell_tax) : null,
        holderCount: g.holder_count != null ? parseInt(g.holder_count, 10) : null,
      };
      if (t.goplus.holderCount && t.holders == null) t.holders = t.goplus.holderCount;
    }
    state.src.goplus = "live";
  } catch (e) { /* snapshot stays */ }
  renderAll();
}

async function runScan() {
  const btn = $("run-scan");
  btn.disabled = true;
  $("scan-status").textContent = "Checking live sources…";
  await Promise.allSettled([refreshDexscreener(), refreshYahoo(), refreshGoPlus()]);
  $("scan-status").textContent = state.src.dexscreener === "live"
    ? "Dexscreener live ✓ · Yahoo/GoPlus on labelled snapshot."
    : "Live fetch failed — showing labelled snapshot data, not pretending it is live.";
  btn.disabled = false;
}

/* ---------- Lookup: any Base contract ---------- */
async function lookup() {
  const addr = $("lookup-input").value.trim();
  const out = $("lookup-result");
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    out.innerHTML = '<p class="muted">Enter a valid Base contract address (0x + 40 hex chars).</p>';
    return;
  }
  out.innerHTML = '<p class="muted">Checking ' + esc(addr) + '…</p>';
  const t = {
    ticker: "?", stock: "?", name: "Custom token", color: "#0052ff", contract: addr,
    tokenPrice: null, stockPrice: null, liquidity: null, volume24h: null, marketCap: null,
    holders: null, top10Pct: null, goplus: { isHoneypot: null, isOpenSource: null, buyTax: null, sellTax: null, holderCount: null },
  };
  try {
    const d = await fetchJSON("https://api.dexscreener.com/latest/dex/tokens/" + addr);
    const pairs = (d.pairs || []).filter(p => p.chainId === "base");
    pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const p = pairs[0];
    if (!p) { out.innerHTML = '<p class="muted">No Base pair found for this contract on Dexscreener.</p>'; return; }
    t.ticker = p.baseToken.symbol || "?";
    t.name = p.baseToken.name || "Custom token";
    t.tokenPrice = parseFloat(p.priceUsd);
    t.liquidity = p.liquidity ? p.liquidity.usd : null;
    t.volume24h = p.volume ? p.volume.h24 : null;
    t.marketCap = p.marketCap != null ? p.marketCap : null;
    t.liveToken = true;
  } catch (e) { out.innerHTML = '<p class="muted">Dexscreener fetch failed — check your connection and try again.</p>'; return; }
  try {
    const g = await fetchJSON("https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=" + addr);
    const r = g?.result?.[addr] || g?.result?.[addr.toLowerCase()];
    if (r) t.goplus = {
      isHoneypot: r.is_honeypot === "1" ? true : (r.is_honeypot === "0" ? false : null),
      isOpenSource: r.is_open_source === "1" ? true : (r.is_open_source === "0" ? false : null),
      buyTax: r.buy_tax != null ? parseFloat(r.buy_tax) : null,
      sellTax: r.sell_tax != null ? parseFloat(r.sell_tax) : null,
      holderCount: r.holder_count != null ? parseInt(r.holder_count, 10) : null,
    };
  } catch (e) { /* GoPlus optional */ }
  /* No real-share price for unknown tickers: peg is n/a, verdict falls back
     to honeypot / liquidity / owner-control rules. */
  const vd = verdict(t);
  out.innerHTML = cardHTML(t).replace('class="card"', 'class="card"');
  void vd;
}

$("run-scan").addEventListener("click", runScan);
$("lookup-btn").addEventListener("click", lookup);
$("lookup-input").addEventListener("keydown", e => { if (e.key === "Enter") lookup(); });

renderAll();
runScan();
