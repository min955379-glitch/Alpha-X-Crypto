# Alpha X Crypto

**Alpha X Crypto** is a 100% English crypto market analysis workbench built with React, TypeScript, and Vite. It brings market overview, large trade monitoring, grid paper trading, event predictions, and A-share / Hong Kong fund analysis together in one interface.

Based on SignalAtlas by nemo-crypto (open source).

> Note: The upstream repository did not contain a LICENSE file or a copyright notice, so there was no original license text or copyright notice to preserve. No such file was invented or copied.

All UI text, buttons, labels, comments, README content, and error messages are written in English.

---

## Live data and features

- Binance public REST and WebSocket market data
- Live price, order book depth, trade stream, and Futures context
- Composite signal scoring with adjustable dimensions and weights
- Custom SVG charts: Realtime Canvas, Bollinger Bands, MACD, depth profile, radar chart, and grid range
- Whale Tracker with large trade clusters, buy wall checks, aggregated alerts, and an observation journal
- Grid Signals with configurable bounds, grid count, capital per level, fees, slippage, paper trading, and auto-stop
- Event Prediction with local 1m K-line backtesting and IndexedDB prediction records
- A-share and Hong Kong sector fund maps with weekly, monthly, and one-year technical views
- IndexedDB persistence for snapshots, alert rules, manual context, observation history, and grid strategy state
- Web Worker based analysis recalculation
- Browser notifications, sound alerts, report copy, and print-to-PDF

This project is for research, demonstration, and front-end interaction validation only. It is not investment advice.

---

## Pages and routes

| Route | Page |
| --- | --- |
| `/` | Composite Signal Overview |
| `/whale-tracker` | Whale Tracker |
| `/grid-signals` | Grid Signals |
| `/event-prediction` | Event Prediction |
| `/ashare-funds`, `/ashare-funds/:code` | A-Share Funds and detail |
| `/a-share-sector-funds`, `/a-share-sector-funds/:code` | A-Share Funds aliases |
| `/hk-funds`, `/hk-funds/:code` | Hong Kong Funds and detail |
| `/hk-sector-funds`, `/hk-sector-funds/:code` | Hong Kong Funds aliases |
| `/about` | About / Contact |

---

## Screenshots

Local copies are kept in `docs/screenshots/` so the project folder structure stays intact. The same heavy image assets and a full project backup are also mirrored on Google Drive in the [Alpha X Crypto Assets folder](https://drive.google.com/drive/folders/1Mb3iv7Z-_OmVIf70MStnUCHxkCm0I4lj):

- [Overview dashboard](https://drive.google.com/file/d/1Bja9lcj_mqtCwmOstEUFs_x4MMoruugq/view?usp=drivesdk)
- [Overview page](https://drive.google.com/file/d/1qTA3idQLCMp4GcIAWvxiekkUPm6THHnh/view?usp=drivesdk)
- [Whale Tracker dashboard](https://drive.google.com/file/d/1klwohMGUzwquR6U7jkw8Sb2Rm79Fyq8t/view?usp=drivesdk)
- [Whale Tracker page](https://drive.google.com/file/d/1X9KkClyL9Om2G1VsjFLiGPefjRCx6P1t/view?usp=drivesdk)
- [Grid Signals dashboard](https://drive.google.com/file/d/1VyGAKtbmCIDWuAX4kONMs3wuHKXwD63p/view?usp=drivesdk)
- [Grid Signals page](https://drive.google.com/file/d/10ZO_JwkWve6DOSOwHJuqqsVoXLotLbgQ/view?usp=drivesdk)
- [Full project backup (ZIP)](https://drive.google.com/file/d/1oynwHqyfEZawpi4e3Xn2IWIVtXn66PYy/view?usp=drivesdk)

![Alpha X Crypto Overview](docs/screenshots/overview-dashboard.png)
![Alpha X Crypto Whale Tracker](docs/screenshots/whale-tracker-dashboard.png)
![Alpha X Crypto Grid Signals](docs/screenshots/grid-signals-dashboard.png)

---

## Tech stack

- React 18
- TypeScript
- Vite 5
- React Router
- Ant Design
- Custom SVG visualizations
- Web Worker
- IndexedDB

---

## Requirements

- Node.js 18 or newer
- npm 9 or newer

---

## Quick start

```bash
npm install
npm run dev
```

Open the local address printed by Vite. The development server is configured on port `5173` and binds to `0.0.0.0`.

### Production build

```bash
npm run build
npm run preview
```

### Tests

```bash
npm test
```

---

## Project structure

```text
.
├── docs/
│   └── screenshots/        # README screenshot assets
├── public/
│   └── favicon.svg
├── src/
│   ├── components/         # Layout, cards, and chart components
│   ├── data/               # Mock, preset, and configuration data
│   ├── hooks/              # Live market and page state hooks
│   ├── pages/              # Market, event, fund, and contact pages
│   ├── services/           # Binance access, analysis, and persistence services
│   ├── styles/             # Global styles
│   └── workers/            # Web Worker analysis thread
├── tests/                  # Node test suite
├── index.html
├── package.json
├── package-lock.json
├── vercel.json
└── vite.config.ts
```

---

## Data notes

- The app uses Binance public APIs and does not require environment variables.
- A-share and Hong Kong fund charts prefer Sina Finance and Tencent daily K-line data, with cached real data and a neutral waiting baseline as fallbacks.
- When live data is temporarily unavailable, the app keeps the last valid snapshot or falls back to a neutral baseline.
- All records and settings are stored locally in the browser; no real trading account is connected.

---

## Deploy on Vercel

The repository includes `vercel.json` with a single-page-app rewrite, so Vercel can serve every route through `index.html`.

1. Import the GitHub repository into Vercel.
2. Set the framework preset to **Vite**.
3. Use build command `npm run build`.
4. Use output directory `dist`.
5. Deploy. No environment variables are required.

The app also runs behind Arena-style preview proxies because Vite is configured with `host: "0.0.0.0"`.

---

## About / Contact

Alpha X Crypto is maintained as an English-language market research dashboard. For questions, suggestions, or support, contact the developer below.

**Developer:** Muhammad Ibrahim  
**WhatsApp:** 03485581969  
**Email:** [min955379@gmail.com](mailto:min955379@gmail.com)

---

## Attribution

Based on SignalAtlas by nemo-crypto (open source).

The original project was used with the owner's permission. The upstream repository did not include a LICENSE file or a copyright notice; no such file was copied or modified. All original developer personal links, social links, contact details, donation links, and sponsor links were removed.
