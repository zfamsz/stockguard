# StockGuard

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
| 🔴 **AVOID** | Honeypot flag, peg error over 5%, or ~zero liquidity. |
| 🟡 **CAUTION** | Owner controls active (mint / pause / denylist), top-10 holders over 50%, or peg error 1–3%. |
| 🟢 **SAFE** | Peg error under 1% **and** liquidity over $100K **and** no honeypot flag **and** no active owner controls. |

**Honest note on owner controls:** Coinbase tokenized stocks are issued under the B20 compliance standard — the issuer can mint, burn, pause transfers and block addresses. That is a compliance feature, **not** a rug pull, but it is real centralization risk, so no Coinbase tokenized stock can score SAFE here until those controls are renounced or proven inactive. Tokens are backed 1:1 by real shares, custodied by Alpaca (a regulated broker), priced by a Chainlink oracle, and traded mainly on Aerodrome. They are **not available to US users** (Reg S).

## Live demo

https://stockguard.pages.dev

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
| [Dexscreener API](https://docs.dexscreener.com/api/reference) | Token price, liquidity, volume 24h, market cap | **Live** — CORS open (`access-control-allow-origin: *`), fetched in the browser |
| [Yahoo Finance](https://query1.finance.yahoo.com/v8/finance/chart/AAPL) | Real-share price (AAPL / NVDA / META / GOOGL) | **Snapshot 11 Dec 2026** — browser fetch is blocked (no CORS headers, frequent 429 rate-limits), so the app tries once and falls back to the labelled snapshot |
| [GoPlus Token Security API](https://gopluslabs.io/token-security-api) | Honeypot flag, open source, buy/sell tax, holder count | **Snapshot 11 Dec 2026** — several fields return `null` for these contracts; the app tries live and falls back to the labelled snapshot |
| Holder data | AAPLc: 6,261 holders, top-10 76.9% (verified snapshot 11 Dec 2026). Other tickers: no verified keyless source — shown as `n/a`, never invented. | **Snapshot / n/a** |

If any API fails when the page loads, its fields fall back to clearly labelled snapshot data — the demo never presents snapshot data as live.

## Deploy (Cloudflare Pages, direct upload)

```bash
python3 ~/workspace/cloudflare-pages/deploy.py stockguard site/
```

## Project context

Built for the **Base Stocks Maxxing Builder Quest**, track **Agentic Stock Finance** (submission deadline 13 Dec 2026). This tool is analysis only: the quest forbids building trading for US users, and StockGuard has no trading functionality at all.

## Disclaimer

Read-only analysis tool. Not financial advice. Scores are rule-based heuristics from public data, not an audit. Tokenized stocks are not available to US persons. Always verify a contract address yourself before interacting with any token.

## AI disclosure

This project was built with AI assistance: **Youra**, a Muse-based assistant (powered by Muse Spark), working from research and verification done by the author. All market data, contract addresses, verdict rules and claims in this repo were checked against live public sources (Dexscreener, Yahoo Finance, GoPlus) on 11 Dec 2026; snapshot values are labelled as such in the app and in this README.

## License

MIT — see [LICENSE](LICENSE).
