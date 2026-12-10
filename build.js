const fs = require('fs');

// 1. Force HTML structure
const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bitcoin Mountain</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <canvas id="fireworksOverlay" style="position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;"></canvas>
  <div class="chart-card">
    <div class="news-ticker">
      <span class="ticker-label">📰 NEWS</span>
      <div class="ticker-track" id="ticker-track"><span class="ticker-item">Loading headlines...</span></div>
    </div>
    <div class="price-banner">
      <span class="price-label">₿ BTC / USD</span>
      <span class="price-value" id="price-value">$---,---.--</span>
      <span class="price-change" id="price-change">+0.00%</span>
    </div>
    <canvas id="mountainChart" width="1400" height="700"></canvas>
    <div class="caption">
      <span class="btc-badge">₿ BTC</span>
      <span class="trail-tag">⛰️ mountain biker</span>
    </div>
    <div class="liq-heatmap">
      <div class="liq-label">🔥 LIQ</div>
      <div class="liq-track" id="liq-track"><div class="liq-empty">waiting...</div></div>
      <div class="liq-summary" id="liq-summary"></div>
    </div>
  </div>
  <script src="script.js"></script>
</body>
</html>`;
fs.writeFileSync('index.html', html);

// 2. Force CSS
const css = `* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #040b12; color: #fff; font-family: system-ui, sans-serif; padding: 12px; display: flex; justify-content: center; }
.chart-card { background: #0c2136; padding: 16px; border-radius: 24px; width: 100%; max-width: 1200px; border: 1px solid #1a3a55; }
.price-banner { display: flex; align-items: center; gap: 15px; background: #071522; border: 1px solid #1a3a55; padding: 12px 16px; border-radius: 12px; margin-bottom: 16px; }
.price-label { color: #8fc4ea; font-weight: bold; }
.price-value { font-size: 1.8rem; font-weight: 800; color: #fff; }
.price-change.up { color: #5dffb0; }
.price-change.down { color: #ff7a94; }
.news-ticker { display: flex; align-items: center; background: #071522; border: 1px solid #1a3a55; padding: 8px 12px; border-radius: 12px; margin-bottom: 12px; overflow: hidden; }
.ticker-label { color: #9fd2ff; font-weight: 800; font-size: 0.8rem; margin-right: 12px; }
.ticker-track { flex: 1; white-space: nowrap; }
.ticker-item { color: #c8e0f5; display: inline-block; padding-right: 40px; }
canvas { width: 100%; height: auto; border-radius: 12px; background: #071522; margin-bottom: 12px; }
.caption { display: flex; justify-content: space-between; margin-bottom: 16px; }
.btc-badge { background: #f7931a; color: #000; font-weight: 800; padding: 4px 10px; border-radius: 6px; }
.trail-tag { color: #7fb4de; }
.liq-heatmap { display: flex; align-items: center; background: #071522; border: 1px solid #1a3a55; padding: 12px; border-radius: 12px; }
.liq-label { color: #ff9a76; font-weight: 800; margin-right: 12px; }
.liq-track { flex: 1; display: flex; gap: 2px; height: 30px; align-items: flex-end; }
.liq-bar.long { background: #ff4d6a; }
.liq-bar.short { background: #4dff9a; }
.liq-bar { flex: 1; min-width: 4px; border-radius: 2px 2px 0 0; }
.liq-summary { color: #8fc4ea; margin-left: 12px; text-align: right; font-size: 0.8rem; }
`;
fs.writeFileSync('style.css', css);

console.log('Build complete. Files overwritten.');
