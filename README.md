# StockGuard

<p align="center">
  <img src="https://stockguard-alt.pages.dev/logo.png" alt="StockGuard logo — robot guard with a candlestick chart shield" width="160">
</p>

**Vet Coinbase tokenized stocks on Base before you buy.** A read-only web tool — no trading, no wallet connection, no buy/sell buttons.

StockGuard checks four Coinbase tokenized stocks on Base — `NVDAc`, `AAPLc`, `METAc`, `GOOGLc` — against five questions:

1. **Is it really a Coinbase token?** Contract address checked against the known Coinbase issuance (all `0xb200…` contracts, linked to coinbase.com/tokenize).
2. **Does the price track the real share?** Token price (Dexscreener) vs the real Nasdaq share price (Yahoo Finance) — the peg / tracking error.
3. **Liquidity + volume?** Best Base USDC pair liquidity and 24h volume (Dexscreener).
4. **Holder concentration?** Holder count and top-10 share where a verified snapshot exists.
5. **Contract controls?** GoPlus token-security flags (honeypot, open source, buy/sell tax) plus the issuer controls of the B20 compliance standard.

## Verdicts

| Verdict | Rule |
|---|---|
| 🔴 **AVOID** | Peg error over 5%, or ~zero liquidity. (A honeypot flag would also force AVOID — but GoPlus returns no honeypot field for these contracts, so this demo never invents one.) |
| 🟡 **CAUTION** | Top-10 holder concentration over 50% (with the wrapper context below), peg error 1–3%, or a worrying GoPlus flag. |
| 🟢 **SAFE** | Peg error under 1% **and** liquidity over $100K **and** no honeypot flag reported. |

**Honest note on holder concentration:** top-10 shares look scary (AAPLc 76.7%, NVDAc 79.7%, METAc 90.5%, GOOGLc 84.0% — GoPlus, live 11 Dec 2026) — but the largest holder is the **same contract address on all four tokens** (`0xa4d5947eb727a052bae69c593ffc84247ec9864e`, 36–67%), most likely the B20 wrapper / custody vault, and most of the top 10 are contracts (pools, vaults), not individual wallets. The raw number overstates retail whale risk, so the verdict explains this instead of just flashing a red number.

**Honest note on "permissioned" tokens:** Coinbase tokenized stocks are permissioned by design under Reg S — transfers are restricted by the issuer and the tokens are not available to US users. That is the product's design per Coinbase's tokenized-stocks documentation, **not** a finding from GoPlus: GoPlus returns no mint / pause / denylist fields for these contracts, so this repo does not claim those powers as a GoPlus result. Tokens are backed 1:1 by real shares, custodied by Alpaca (a regulated broker), priced by a Chainlink oracle, and traded mainly on Aerodrome.

## Live demo

https://stockguard-alt.pages.dev

## Run it locally

No build step — static files only. Serve the `site/` folder with any static server:

```bash
cd site
python3 -m http.server 8000
# open http://localhost:8000
```

## Data sources (all free, no API key)

| Source | What it provides | Browser status |
|---|---|---|
| [Dexscreener API](https://docs.dexscreener.com/api/reference) | Token price, total liquidity, volume 24h, market cap — summed across all Base pairs of the canonical contract | **Live** — CORS open (`access-control-allow-origin: *`), fetched in the browser |
| [GoPlus Token Security API](https://gopluslabs.io/token-security-api) | Holder count, top-10 holders + %, top-1 holder, open source, buy/sell/transfer tax (per-address calls — the batch endpoint only returns a subset) | **Live** — CORS open (echoes Origin), fetched in the browser |
| [Yahoo Finance](https://query2.finance.yahoo.com/v8/finance/chart/AAPL) | Real-share price (AAPL / NVDA / META / GOOGL) — Nasdaq close 10 Dec 2026: $341.43 / $125.57 / $649.34 / $271.98 | **Snapshot 11 Dec 2026** — browser fetch is blocked (no CORS headers, preflight 429) |
| [Stooq](https://stooq.com/q/l/?s=aapl.us&f=sd2t2ohlcv&h&e=csv) | Tested as a CORS-friendly alternative for share prices | **Not usable** — CSV endpoint returns HTTP 404 (tested 11 Dec 2026) |

Holder data is **live from GoPlus** (11 Dec 2026): AAPLc 6,313 holders / top-10 76.7%; NVDAc 14,204 / 79.7%; METAc 4,886 / 90.5%; GOOGLc 9,018 / 84.0%. If GoPlus fails when the page loads, the app falls back to these labelled snapshot values. No holder numbers are ever invented.

**GoPlus field honesty:** GoPlus returns `holder_count`, `holders`, `is_open_source`, `is_in_dex`, `buy_tax`, `sell_tax`, `transfer_tax`, `owner_address` for these contracts — it does **not** return `is_mintable`, `is_honeypot`, `transfer_pausable`, or `owner_change_balance`. This project never claims mint/pause/denylist powers as a GoPlus finding.

If any API fails when the page loads, its fields fall back to clearly labelled snapshot data — the demo never presents snapshot data as live.

## Deploy (Cloudflare Pages, direct upload)

```bash
python3 ~/workspace/cloudflare-pages/deploy.py stockguard site/
```

## Project context

StockGuard is a read-only analysis tool. It has no trading functionality at all.

**Differentiation:** StockGuard does **vetting, not just research**: a 5-pillar check (authenticity, peg, liquidity, holder concentration, contract flags) that resolves into a single SAFE / CAUTION / AVOID verdict with honest, sourced reasons — on four verified Coinbase tokenized stocks, with canonical contract addresses hardcoded (impostor tickers with the same symbols exist on Dexscreener and are excluded by design).

## Disclaimer

Read-only analysis tool. Not financial advice. Scores are rule-based heuristics from public data, not an audit. Tokenized stocks are not available to US persons. Always verify a contract address yourself before interacting with any token.

## License

MIT — see [LICENSE](LICENSE).
