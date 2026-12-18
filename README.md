# Everyday Smart Tools

Free, privacy-friendly everyday calculators from the [Everyday Smart Living Blog](https://everydaysmartliving-tips.blogspot.com).

**Live site:** https://come0100-jpg.github.io/everyday-smart-tools/

## Calculators

1. **Electricity Cost & Standby Power Calculator** — enter running watts, hours used per day, standby watts and your electricity rate ($/kWh) to see daily, monthly and yearly energy use (kWh) and cost. Pairs with [Smart Plugs and Energy Monitors](https://everydaysmartliving-tips.blogspot.com/2026/12/smart-plugs-and-energy-monitors-how-to.html).
2. **USB-C Charging Time Estimator** — enter battery capacity in mAh (with cell voltage) or Wh, charger output (W) and an efficiency allowance to estimate a 0 → 100% charge time. Pairs with [USB-C Chargers and Cables](https://everydaysmartliving-tips.blogspot.com/2026/12/usb-c-chargers-and-cables-how-to-choose.html).
3. **Korea Trip Daily Budget Calculator** — enter trip days, nights, daily food / transport / attractions / other spending, nightly lodging and an exchange rate to see the total in KRW and USD with a breakdown and a quick conversion table. Pairs with [Essential Korea Travel & Digital Tips](https://everydaysmartliving-tips.blogspot.com/2026/12/essential-korea-travel-digital-tips-for.html).
4. **Smart Discount & Unit Price Calculator** — work out the final price after discount and sales tax, and compare two products by unit price (weight, volume or count) to see which is the better value.
5. **AI Subscription & Tool Cost Calculator** (`#ai`) — tick the AI plans you pay for (ChatGPT, Claude, Google AI, Perplexity, Microsoft 365 Copilot, Midjourney, Canva, Runway, Cursor/Grok Build) to see the monthly, yearly, per-day and per-person cost, duplicate-plan and yearly-billing savings, plus a use-case picker comparing free allowances, starting prices, strengths and caveats for writing, coding, image/video and free-to-start tools. US list prices checked 17 December 2026, with source links in the page.

## Features

- Single static page: `index.html`, `style.css`, `app.js` — no build step, no dependencies. Page views are counted with Google Analytics 4 (`G-DNGVSZ3SN9`).
- Everything runs client-side; calculator inputs are never uploaded or stored (only the light/dark theme preference is kept in `localStorage`).
- Responsive layout, keyboard-accessible tabs, semantic HTML, light and dark themes.
- SEO metadata (title, meta description, canonical, Open Graph, JSON-LD `WebApplication`, `robots.txt`, `sitemap.xml`).
- Links to the related Everyday Smart Living blog guides at the footer of each tool.

## Local preview

Open `index.html` directly in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Deployment

Published with GitHub Pages from the `main` branch root (`/`). Push to `main` and the site updates automatically.

## Disclaimer

All figures are planning estimates. Electricity rates, exchange rates, real-world charging behavior and AI subscription prices vary by provider, country and date — AI prices in particular change often, so confirm on the provider's page before subscribing.
