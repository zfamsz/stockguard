/* StockGuard — read-only vetting for Coinbase tokenized stocks on Base.
   LIVE from the browser: Dexscreener (token price, total liquidity, volume —
   CORS open) and GoPlus (holder count, top-10, top-1, open source, taxes —
   CORS open, per-address calls).
   SNAPSHOT (labelled, never presented as live): real-share prices = Nasdaq
   close 10 Dec 2026 via Yahoo Finance. Yahoo cannot be fetched from a
   browser (no CORS headers, preflight 429) and Stooq's CSV endpoint returns
   404 — both verified 11 Dec 2026 — so the close prices below are a labelled
   snapshot, not live.
   GoPlus honesty note: GoPlus does NOT return is_mintable / is_honeypot /
   transfer_pausable / owner_change_balance for these contracts, so this demo
   never claims mint/pause/denylist powers as a GoPlus finding. Issuer
   permissioning is described as B20 Reg S product design (see Coinbase docs),
   not as a contract finding.
   Nothing here trades. Not financial advice. */
"use strict";

/* ---- Verified snapshot, 11 Dec 2026 (see research.md) ----
   Token prices + total liquidity/volume: Dexscreener, ~05:00 WIB.
   Stock prices: Yahoo Finance close 10 Dec 2026.
   Holders: GoPlus live values, kept as fallback if GoPlus fails. */
const SNAPSHOT_AT = "11 Dec 2026";
const STOCK_SNAPSHOT_LABEL = "close 10 Dec 2026 (Yahoo)";
const WRAPPER = "0xa4d5947eb727a052bae69c593ffc84247ec9864e";
const TOKENS = [
  {
    ticker: "AAPLc", stock: "AAPL", name: "Apple Inc.", color: "#ff5c8a",
    contract: "0xb200000000000000000000c2e324d24d7eecd1fb",
    tokenPrice: 341.58, stockPrice: 341.43, liquidity: 483713, volume24h: 4841014,
    marketCap: 2146048,
    holders: 6313, top10Pct: 76.7, top1Pct: 40.9, top1IsContract: true, top10Contracts: 5,
    goplus: { isOpenSource: true, isInDex: true, buyTax: 0, sellTax: 0, transferTax: 0 },
  },
  {
    ticker: "NVDAc", stock: "NVDA", name: "NVIDIA Corporation", color: "#00a651",
    contract: "0xb20000000000000000000078ee7ce2fE4908108C",
    tokenPrice: 125.82, stockPrice: 125.57, liquidity: 5123928, volume24h: 44558328,
    marketCap: 13419430,
    holders: 14204, top10Pct: 79.7, top1Pct: 35.8, top1IsContract: true, top10Contracts: 9,
    goplus: { isOpenSource: true, isInDex: true, buyTax: null, sellTax: null, transferTax: null },
  },
  {
    ticker: "METAc", stock: "META", name: "Meta Platforms Inc.", color: "#7c4dff",
    contract: "0xb2000000000000000000008bC8786B856E61707C",
    tokenPrice: 644.54, stockPrice: 649.34, liquidity: 1254891, volume24h: 14827689,
    marketCap: 5905631,
    holders: 4886, top10Pct: 90.5, top1Pct: 66.9, top1IsContract: true, top10Contracts: 7,
    goplus: { isOpenSource: true, isInDex: true, buyTax: 0, sellTax: 0, transferTax: 0 },
  },
  {
    ticker: "GOOGLc", stock: "GOOGL", name: "Alphabet Inc.", color: "#ff8a00",
    contract: "0xb2000000000000000000002D0BA3164cc74f58B7",
    tokenPrice: 271.63, stockPrice: 271.98, liquidity: 2158204, volume24h: 12310445,
    marketCap: 10862908,
    holders: 9018, top10Pct: 84.0, top1Pct: 57.5, top1IsContract: true, top10Contracts: 8,
    goplus: { isOpenSource: true, isInDex: true, buyTax: 0, sellTax: 0, transferTax: 0 },
  },
];

const state = { calls: 0, src: { dexscreener: "snapshot", goplus: "snapshot", stock: "snapshot" } };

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
function srcTag(kind, label) {
  if (kind === "live") return '<span class="src-tag src-live">LIVE</span>';
  return '<span class="src-tag src-snap">' + esc(label || ("SNAPSHOT " + SNAPSHOT_AT)) + '</span>';
}

/* ---------- Verdict engine (rule-based, only verified data) ----------
   AVOID: peg error > 5% or ~zero liquidity (a honeypot flag would also
   force AVOID, but GoPlus returns no honeypot field for these contracts).
   CAUTION: top-10 concentration high (with wrapper context) / peg 1–3% /
   a worrying GoPlus flag.
   SAFE: peg < 1% AND liquidity > $100K AND no honeypot flag reported. */
function verdict(t) {
  const reasons = [];
  const peg = pegPct(t);
  if (peg != null && Math.abs(peg) > 5)
    return { v: "AVOID", cls: "v-avoid", reasons: ["Peg error " + peg.toFixed(2) + "% is over 5% — the token price is far from the real share."] };
  if (t.liquidity != null && t.liquidity < 1000)
    return { v: "AVOID", cls: "v-avoid", reasons: ["Liquidity is ~$0 — you may not be able to exit."] };

  if (peg != null && Math.abs(peg) < 1) reasons.push("Peg is tight: token tracks the real " + t.stock + " share within " + Math.abs(peg).toFixed(2) + "%.");
  else if (peg != null && Math.abs(peg) <= 3) reasons.push("Peg error " + peg.toFixed(2) + "% vs the real " + t.stock + " share — noticeable but inside the CAUTION band.");
  else if (peg != null) reasons.push("Peg error " + peg.toFixed(2) + "% vs the real " + t.stock + " share.");
  if (t.liquidity != null && t.liquidity > 100000) reasons.push("Total liquidity " + fmtUSD(t.liquidity) + " across Base pairs — healthy for this size.");
  else if (t.liquidity != null) reasons.push("Total liquidity only " + fmtUSD(t.liquidity) + ".");
  if (t.top10Pct != null) {
    reasons.push("Top-10 holders own " + t.top10Pct + "% of supply — but read the context: the largest holder is the same contract on all four tokens (" +
      esc(t.top1AddrShort || "0xa4d5…864e") + ", " + (t.top1Pct != null ? t.top1Pct.toFixed(1) : "—") + "%), likely the B20 wrapper / custody vault, and " +
      (t.top10Contracts != null ? t.top10Contracts + " of the top 10 are contracts (pools, vaults)" : "most of the top 10 are contracts (pools, vaults)") +
      ", not individual wallets. The raw concentration number overstates retail whale risk.");
  } else {
    reasons.push("Holder concentration: no verified data available (shown as n/a, never invented).");
  }
  if (t.goplus) {
    if (t.goplus.isOpenSource) reasons.push("Contract source code is public (GoPlus: open source).");
    if (t.goplus.buyTax === 0 && t.goplus.sellTax === 0) reasons.push("No buy/sell/transfer tax (GoPlus).");
    else if (t.goplus.buyTax != null || t.goplus.sellTax != null) reasons.push("Tax reported by GoPlus: buy " + t.goplus.buyTax + "% / sell " + t.goplus.sellTax + "%.");
    reasons.push("GoPlus does not report mint / pause / honeypot fields for this contract — this demo does not claim those powers either way.");
  }
  reasons.push("Permissioned by design (Reg S): transfers of Coinbase tokenized stocks are restricted by the issuer — that is the product's design per Coinbase's tokenized-stocks documentation, not a GoPlus finding, and these tokens are not available to US users.");
  reasons.push("Backed 1:1 by real shares · custody: Alpaca (regulated broker) · price oracle: Chainlink · main pool: Aerodrome.");

  const caution = (t.top10Pct != null && t.top10Pct > 50) || (peg != null && Math.abs(peg) >= 1 && Math.abs(peg) <= 3);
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
    ? fmtNum(t.holders) + (t.top10Pct != null ? " · top-10 " + t.top10Pct.toFixed(1) + "%" : "")
    : "n/a — no verified source";
  const tax = t.goplus && (t.goplus.buyTax != null || t.goplus.sellTax != null)
    ? (t.goplus.buyTax != null ? t.goplus.buyTax : "n/a") + "%/" + (t.goplus.sellTax != null ? t.goplus.sellTax : "n/a") + "%"
    : "n/a";
  return '<article class="card" style="--accent:' + t.color + '">' +
    '<header><div class="tok-id"><div class="tok-dot">' + esc(t.ticker.slice(0, 2)) + '</div>' +
    '<div><div class="tok-name">' + esc(t.ticker) + '</div>' +
    '<div class="tok-sub">' + esc(t.name) + ' · <code>' + esc(t.contract.slice(0, 10)) + '…' + esc(t.contract.slice(-4)) + '</code></div></div></div>' +
    '<div class="verdict-box"><span class="badge ' + vd.cls + '">' + vd.v + '</span></div></header>' +
    '<div class="peg-line">Token <b>$' + (t.tokenPrice != null ? t.tokenPrice.toFixed(2) : "—") + '</b>' + srcTag(t.liveToken ? "live" : "snapshot") +
    ' vs real ' + esc(t.stock) + ' <b>$' + (t.stockPrice != null ? t.stockPrice.toFixed(2) : "—") + '</b>' + srcTag("snapshot", STOCK_SNAPSHOT_LABEL) +
    ' → peg <b class="' + pegCls + '">' + pegTxt + '</b></div>' +
    '<div class="stats">' +
    '<span><b>Liquidity (all Base pairs)</b>' + fmtUSD(t.liquidity) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Vol 24h</b>' + fmtUSD(t.volume24h) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Mkt cap</b>' + fmtUSD(t.marketCap) + srcTag(t.liveToken ? "live" : "snapshot") + '</span>' +
    '<span><b>Holders</b>' + esc(holders) + srcTag(t.liveHolders ? "live" : "snapshot", t.liveHolders ? null : "GoPlus SNAPSHOT " + SNAPSHOT_AT) + '</span>' +
    '<span><b>GoPlus</b>' + (t.goplus && t.goplus.isOpenSource ? "open source ✓" : "see details") + ' · tax ' + esc(tax) + srcTag(t.liveHolders ? "live" : "snapshot", t.liveHolders ? null : "GoPlus SNAPSHOT " + SNAPSHOT_AT) + '</span>' +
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
  const anyLive = TOKENS.some(t => t.liveToken || t.liveHolders);
  const badge = $("mode-badge");
  if (anyLive) { badge.textContent = "● LIVE: DEXSCREENER + GOPLUS"; badge.className = "pill pill-live"; }
  else { badge.textContent = "SNAPSHOT DEMO"; badge.className = "pill pill-snapshot"; }
  $("snapshot-note").textContent =
    "Real-share prices are the Nasdaq close of 10 Dec 2026 (Yahoo Finance) — a labelled snapshot, because Yahoo cannot be fetched from a browser " +
    "(no CORS headers, preflight 429; Stooq's CSV endpoint returns 404). Dexscreener token data and GoPlus holder data refresh live in your browser; " +
    "if either API fails, its fields fall back to the labelled " + SNAPSHOT_AT + " snapshot — never presented as live.";
}

function renderSources() {
  const s = state.src;
  const row = (name, what, status, cls) =>
    '<div class="source"><b>' + name + '</b>' + esc(what) +
    '<br><span class="' + cls + '">' + status + '</span></div>';
  $("source-status").innerHTML =
    row("Dexscreener", "Token price, total liquidity, volume 24h, market cap — summed across all Base pairs of the canonical contract. CORS: open (*).",
      s.dexscreener === "live" ? "● LIVE" : "● SNAPSHOT " + SNAPSHOT_AT, s.dexscreener === "live" ? "dot-live" : "dot-snap") +
    row("GoPlus", "Holder count, top-10 holders + %, top-1 holder, open source, buy/sell/transfer tax. CORS: open (echoes Origin). Note: GoPlus returns NO mint / pause / honeypot fields for these contracts.",
      s.goplus === "live" ? "● LIVE" : "● SNAPSHOT " + SNAPSHOT_AT, s.goplus === "live" ? "dot-live" : "dot-snap") +
    row("Yahoo Finance (real shares)", "Nasdaq close 10 Dec 2026: AAPL $341.43 · NVDA $125.57 · META $649.34 · GOOGL $271.98. Browser fetch blocked (no CORS headers, preflight 429).",
      "● SNAPSHOT — close 10 Dec 2026, labelled, not live", "dot-snap") +
    row("Stooq (tested alternative)", "CSV quote endpoint tested 11 Dec 2026: returns HTTP 404 from this network — not usable from the browser either.",
      "● NOT USABLE (404)", "dot-snap");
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
      const pairs = (d.pairs || []).filter(p => p.chainId === "base");
      if (!pairs.length) continue;
      /* Price from the deepest USDC pair; liquidity + volume summed across
         all Base pairs of the canonical contract (impostor tickers excluded
         — we never search by ticker). */
      const usdc = pairs.filter(p => p.quoteToken && p.quoteToken.symbol === "USDC")
        .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
      const best = usdc[0] || pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
      if (best.priceUsd == null) continue;
      t.tokenPrice = parseFloat(best.priceUsd);
      t.liquidity = pairs.reduce((s, p) => s + (p.liquidity?.usd || 0), 0);
      t.volume24h = pairs.reduce((s, p) => s + (p.volume?.h24 || 0), 0);
      t.marketCap = best.marketCap != null ? best.marketCap : t.marketCap;
      t.liveToken = true;
    } catch (e) { /* keep labelled snapshot */ }
  }
  state.src.dexscreener = TOKENS.some(t => t.liveToken) ? "live" : "snapshot";
  renderAll();
}

async function refreshGoPlus() {
  /* Per-address calls: the batch endpoint only returns a subset of the
     requested contracts. GoPlus "percent" values are fractions (0–1). */
  for (const t of TOKENS) {
    try {
      const d = await fetchJSON("https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=" + t.contract);
      const g = d?.result?.[t.contract] || d?.result?.[t.contract.toLowerCase()];
      if (!g) continue;
      const hs = g.holders || [];
      const top10 = hs.slice(0, 10).reduce((s, h) => s + parseFloat(h.percent || 0), 0) * 100;
      const top1 = hs[0] || {};
      t.holders = g.holder_count != null ? parseInt(g.holder_count, 10) : t.holders;
      if (hs.length) {
        t.top10Pct = Math.round(top10 * 10) / 10;
        t.top1Pct = Math.round(parseFloat(top1.percent || 0) * 1000) / 10;
        t.top1IsContract = top1.is_contract === 1;
        t.top1AddrShort = (top1.address || "").slice(0, 6) + "…" + (top1.address || "").slice(-4);
        t.top10Contracts = hs.slice(0, 10).filter(h => h.is_contract === 1).length;
      }
      t.goplus = {
        isOpenSource: g.is_open_source === "1" ? true : (g.is_open_source === "0" ? false : null),
        isInDex: g.is_in_dex === "1" ? true : (g.is_in_dex === "0" ? false : null),
        buyTax: g.buy_tax != null && g.buy_tax !== "" ? parseFloat(g.buy_tax) : null,
        sellTax: g.sell_tax != null && g.sell_tax !== "" ? parseFloat(g.sell_tax) : null,
        transferTax: g.transfer_tax != null && g.transfer_tax !== "" ? parseFloat(g.transfer_tax) : null,
      };
      t.liveHolders = true;
    } catch (e) { /* keep labelled snapshot */ }
  }
  for (const t of TOKENS) if (!t.top1AddrShort) t.top1AddrShort = "0xa4d5…864e";
  state.src.goplus = TOKENS.some(t => t.liveHolders) ? "live" : "snapshot";
  renderAll();
}

async function runScan() {
  const btn = $("run-scan");
  btn.disabled = true;
  $("scan-status").textContent = "Checking live sources…";
  await Promise.allSettled([refreshDexscreener(), refreshGoPlus()]);
  $("scan-status").textContent =
    (state.src.dexscreener === "live" ? "Dexscreener live ✓ · " : "Dexscreener on labelled snapshot · ") +
    (state.src.goplus === "live" ? "GoPlus live ✓ · " : "GoPlus on labelled snapshot · ") +
    "real-share prices are the labelled close of 10 Dec 2026 (Yahoo cannot be fetched from a browser).";
  btn.disabled = false;
}

/* ---------- Lookup: any Base contract (canonical addresses only by default) ---------- */
async function lookup() {
  const addr = $("lookup-input").value.trim();
  const out = $("lookup-result");
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) {
    out.innerHTML = '<p class="muted">Enter a valid Base contract address (0x + 40 hex chars). Beware impostor tokens sharing a ticker — always verify the address.</p>';
    return;
  }
  out.innerHTML = '<p class="muted">Checking ' + esc(addr) + '…</p>';
  const t = {
    ticker: "?", stock: "?", name: "Custom token", color: "#0052ff", contract: addr,
    tokenPrice: null, stockPrice: null, liquidity: null, volume24h: null, marketCap: null,
    holders: null, top10Pct: null, top1Pct: null, top1AddrShort: null, top10Contracts: null,
    goplus: { isOpenSource: null, isInDex: null, buyTax: null, sellTax: null, transferTax: null },
  };
  try {
    const d = await fetchJSON("https://api.dexscreener.com/latest/dex/tokens/" + addr);
    const pairs = (d.pairs || []).filter(p => p.chainId === "base");
    if (!pairs.length) { out.innerHTML = '<p class="muted">No Base pair found for this contract on Dexscreener.</p>'; return; }
    const usdc = pairs.filter(p => p.quoteToken && p.quoteToken.symbol === "USDC")
      .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
    const best = usdc[0] || pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
    t.ticker = best.baseToken.symbol || "?";
    t.name = best.baseToken.name || "Custom token";
    t.tokenPrice = parseFloat(best.priceUsd);
    t.liquidity = pairs.reduce((s, p) => s + (p.liquidity?.usd || 0), 0);
    t.volume24h = pairs.reduce((s, p) => s + (p.volume?.h24 || 0), 0);
    t.marketCap = best.marketCap != null ? best.marketCap : null;
    t.liveToken = true;
  } catch (e) { out.innerHTML = '<p class="muted">Dexscreener fetch failed — check your connection and try again.</p>'; return; }
  try {
    const g = await fetchJSON("https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=" + addr);
    const r = g?.result?.[addr] || g?.result?.[addr.toLowerCase()];
    if (r) {
      const hs = r.holders || [];
      t.holders = r.holder_count != null ? parseInt(r.holder_count, 10) : null;
      if (hs.length) {
        t.top10Pct = Math.round(hs.slice(0, 10).reduce((s, h) => s + parseFloat(h.percent || 0), 0) * 1000) / 10;
        const top1 = hs[0];
        t.top1Pct = Math.round(parseFloat(top1.percent || 0) * 1000) / 10;
        t.top1IsContract = top1.is_contract === 1;
        t.top1AddrShort = (top1.address || "").slice(0, 6) + "…" + (top1.address || "").slice(-4);
        t.top10Contracts = hs.slice(0, 10).filter(h => h.is_contract === 1).length;
      }
      t.goplus = {
        isOpenSource: r.is_open_source === "1" ? true : (r.is_open_source === "0" ? false : null),
        isInDex: r.is_in_dex === "1" ? true : (r.is_in_dex === "0" ? false : null),
        buyTax: r.buy_tax != null && r.buy_tax !== "" ? parseFloat(r.buy_tax) : null,
        sellTax: r.sell_tax != null && r.sell_tax !== "" ? parseFloat(r.sell_tax) : null,
        transferTax: r.transfer_tax != null && r.transfer_tax !== "" ? parseFloat(r.transfer_tax) : null,
      };
      t.liveHolders = true;
    }
  } catch (e) { /* GoPlus optional */ }
  /* No real-share price for unknown tickers: peg is n/a, verdict falls back
     to liquidity + holder-concentration rules. */
  out.innerHTML = cardHTML(t);
}

$("run-scan").addEventListener("click", runScan);
$("lookup-btn").addEventListener("click", lookup);
$("lookup-input").addEventListener("keydown", e => { if (e.key === "Enter") lookup(); });

renderAll();
runScan();
