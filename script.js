(function () {
  const canvas = document.getElementById('mountainChart');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;

  const marginX = 40;
  const baseY = h - 70;
  const peakHeight = 210;

  let candles = [];
  let dataReady = false;
  let bikerProgress = 0;
  let dir = 1;

  let priceMin = null;
  let priceMax = null;
  const RANGE_PAD = 0.004;

  // Ordered by likelihood of working in-browser + data quality
  const BINANCE_BASES = [
    'https://data-api.binance.vision',
    'https://api.binance.com',
    'https://api1.binance.com',
    'https://api-gcp.binance.com',
    'https://api.binance.us'
  ];

  // ---------- helpers ----------
  function parseBinanceKlines(data) {
    const out = [];
    for (const k of data) {
      const o = parseFloat(k[1]), hi = parseFloat(k[2]);
      const lo = parseFloat(k[3]), c = parseFloat(k[4]);
      if ([o, hi, lo, c].some(v => isNaN(v))) continue;
      out.push({ o, h: hi, l: lo, c, t: k[0] });
    }
    return out;
  }

  function synthFromSpot(spot, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const drift = Math.sin(i * 0.31) * 0.005 + Math.cos(i * 0.13) * 0.003;
      const o = spot * (1 + drift);
      const c = spot * (1 + drift + Math.sin(i * 0.7) * 0.002);
      const hi = Math.max(o, c) * (1 + Math.abs(Math.sin(i * 1.1)) * 0.003);
      const lo = Math.min(o, c) * (1 - Math.abs(Math.cos(i * 0.9)) * 0.003);
      out.push({ o, h: hi, l: lo, c, t: i });
    }
    return out;
  }

  function mockCandles() {
    const n = 60, base = 67000, out = [];
    for (let i = 0; i < n; i++) {
      const drift = Math.sin(i * 0.4) * 0.008 + Math.cos(i * 0.17) * 0.004;
      const o = base * (1 + drift);
      const c = base * (1 + drift + Math.sin(i * 0.9) * 0.002);
      const hi = Math.max(o, c) * (1 + Math.abs(Math.sin(i * 1.3)) * 0.003);
      const lo = Math.min(o, c) * (1 - Math.abs(Math.cos(i * 1.1)) * 0.003);
      out.push({ o, h: hi, l: lo, c, t: i });
    }
    return out;
  }

  // ---------- source 1: Binance mirrors (true 1m OHLC) ----------
  async function tryBinance() {
    for (const base of BINANCE_BASES) {
      try {
        const url = `${base}/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=100`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const json = await res.json();
        if (!Array.isArray(json) || json.length < 2) throw new Error('bad payload');
        const parsed = parseBinanceKlines(json);
        if (parsed.length < 2) throw new Error('no candles');
        console.log('✅ source: binance', base, parsed.length, 'candles');
        return parsed;
      } catch (e) {
        console.warn('❌ binance failed:', base, e.message);
      }
    }
    return null;
  }

  // ---------- source 2: Coinbase App API v2 (CORS OK, spot only) ----------
  async function tryCoinbase() {
    try {
      const res = await fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', {
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const spot = parseFloat(json?.data?.amount);
      if (isNaN(spot)) throw new Error('bad spot');
      console.log('✅ source: coinbase spot', spot);
      return synthFromSpot(spot, 60);
    } catch (e) {
      console.warn('❌ coinbase failed:', e.message);
      return null;
    }
  }

  // ---------- source 3: Biquote (claims open CORS + OHLC) ----------
  async function tryBiquote() {
    try {
      if (typeof Biquote === 'undefined') {
        // Dynamically load if not present
        await new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = 'https://unpkg.com/biquote@0.3.0/dist/biquote.min.js';
          s.onload = resolve;
          s.onerror = () => reject(new Error('CDN load failed'));
          document.head.appendChild(s);
        });
      }
      const bq = new Biquote();
      const bars = await bq.ohlc('BTCUSD', { interval: '1m', limit: 100 });
      if (!bars || bars.length < 2) throw new Error('no bars');
      const out = bars.map(b => ({
        o: b.open, h: b.high, l: b.low, c: b.close, t: b.timestamp
      }));
      console.log('✅ source: biquote', out.length, 'bars');
      return out;
    } catch (e) {
      console.warn('❌ biquote failed:', e.message);
      return null;
    }
  }

  // ---------- source 4: CoinGecko simple price (spot only, CORS-blocked per docs) ----------
  async function tryCoinGecko() {
    try {
      const res = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd',
        { cache: 'no-store' }
      );
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const spot = parseFloat(json?.bitcoin?.usd);
      if (isNaN(spot)) throw new Error('bad price');
      console.log('✅ source: coingecko spot', spot);
      return synthFromSpot(spot, 60);
    } catch (e) {
      console.warn('❌ coingecko failed:', e.message);
      return null;
    }
  }

  // ---------- master fetch: chain + silent refresh ----------
  async function fetchBTCData() {
    if (dataReady) {
      // Silent refresh: try Binance only (real data). If fails, keep old candles.
      const fresh = await tryBinance();
      if (fresh) {
        candles = fresh;
        updateRange();
      }
      return !!fresh;
    }

    // First load: full chain
    candles =
      (await tryBinance()) ||
      (await tryCoinbase()) ||
      (await tryBiquote()) ||
      (await tryCoinGecko()) ||
      mockCandles();

    updateRange();
    dataReady = true;
    return true;
  }

  function updateRange() {
    if (!candles.length) return;
    const lo = Math.min(...candles.map(c => c.l));
    const hi = Math.max(...candles.map(c => c.h));
    if (priceMin === null || lo < priceMin) priceMin = lo;
    if (priceMax === null || hi > priceMax) priceMax = hi;
    const pad = (priceMax - priceMin) * RANGE_PAD || 1;
    priceMin -= pad;
    priceMax += pad;
  }

  function priceToY(price) {
    if (priceMax === null || priceMin === null) return baseY;
    const norm = (price - priceMin) / (priceMax - priceMin || 1);
    return baseY - norm * peakHeight;
  }

  // ---------- rendering ----------
  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0b1a2f');
    g.addColorStop(0.45, '#1d3b4f');
    g.addColorStop(1, '#2a4a5e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 80; i++) {
      const sx = (i * 37 + 11) % w;
      const sy = (i * 19 + 23) % (h * 0.6);
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) * 0.4 + 0.6, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,240,200,${0.3 + (i % 4) * 0.15})`;
      ctx.fill();
    }

    const glow = ctx.createRadialGradient(w * 0.82, 60, 10, w * 0.82, 60, 120);
    glow.addColorStop(0, 'rgba(255,230,170,0.12)');
    glow.addColorStop(1, 'rgba(255,230,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(w * 0.7, 0, 200, 200);
  }

  function drawMountainRange() {
    if (!candles.length) return;
    const n = candles.length;
    const stepX = (w - 2 * marginX) / (n - 1);

    ctx.beginPath();
    ctx.moveTo(marginX, baseY + 5);
    for (let i = 0; i < n; i++) {
      ctx.lineTo(marginX + i * stepX, priceToY(candles[i].h));
    }
    ctx.lineTo(marginX + (n - 1) * stepX, baseY + 5);
    ctx.closePath();

    const mg = ctx.createLinearGradient(0, 100, 0, h - 50);
    mg.addColorStop(0, '#3f5e72');
    mg.addColorStop(0.6, '#1f3a4b');
    mg.addColorStop(1, '#0e1f2c');
    ctx.fillStyle = mg;
    ctx.fill();

    ctx.save();
    ctx.shadowColor = '#aad0f0';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#b0d0e8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = marginX + i * stepX;
      const y = priceToY(candles[i].h);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    const bodyW = Math.max(1.5, stepX * 0.55);
    for (let i = 0; i < n; i++) {
      const c = candles[i], x = marginX + i * stepX;
      const yH = priceToY(c.h), yL = priceToY(c.l);
      const yO = priceToY(c.o), yC = priceToY(c.c);

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(170,210,240,0.25)';
      ctx.lineWidth = 0.8;
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();

      const top = Math.min(yO, yC), bot = Math.max(yO, yC);
      ctx.fillStyle = c.c >= c.o
        ? 'rgba(80,200,140,0.45)'
        : 'rgba(230,90,90,0.45)';
      ctx.fillRect(x - bodyW / 2, top, bodyW, Math.max(1, bot - top));
    }
  }

  function drawBaseDetails() {
    for (let x = marginX - 10; x < w - marginX + 30; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, baseY + 6);
      ctx.lineTo(x - 7, baseY + 14);
      ctx.lineTo(x + 7, baseY + 14);
      ctx.closePath();
      ctx.fillStyle = '#1d3d4b';
      ctx.fill();
    }
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = '#2b4a5a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(marginX, baseY + 3);
    ctx.lineTo(w - marginX, baseY + 3);
    ctx.stroke();
    ctx.restore();
  }

  function drawBiker(t) {
    if (!candles.length) return;
    t = Math.min(1, Math.max(0, t));
    const n = candles.length;
    const seg = t * (n - 1);
    const idx = Math.min(n - 2, Math.floor(seg));
    const frac = seg - idx;
    const stepX = (w - 2 * marginX) / (n - 1);

    const x1 = marginX + idx * stepX;
    const x2 = marginX + (idx + 1) * stepX;
    const x = x1 + (x2 - x1) * frac;
    const y1 = priceToY(candles[idx].h);
    const y2 = priceToY(candles[idx + 1].h);
    const y = y1 + (y2 - y1) * frac;

    const angle = Math.atan2(y2 - y1, x2 - x1);
    const tilt = Math.max(-0.4, Math.min(0.4, angle * 0.6));

    ctx.save();
    ctx.translate(x, y - 10);
    ctx.beginPath();
    ctx.ellipse(0, 10, 16, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    ctx.rotate(tilt);

    ctx.shadowColor = '#000';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    [-14, 14].forEach(wx => {
      ctx.beginPath();
      ctx.ellipse(wx, 2, 8, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#1a1a1a';
      ctx.fill();
      ctx.strokeStyle = '#5f5f5f';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.lineTo(0, -12);
    ctx.lineTo(14, 2);
    ctx.closePath();
    ctx.fillStyle = '#e0b030';
    ctx.fill();
    ctx.strokeStyle = '#f5d060';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-2, -15, 7, 4, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#2d2d2d';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(10, -8);
    ctx.lineTo(16, -14);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#c0c0c0';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -22, 7, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a6ea5';
    ctx.fill();
    ctx.strokeStyle = '#1f3a5e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -34, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f5d0a9';
    ctx.fill();
    ctx.strokeStyle = '#b0845c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -38, 8, 6, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#c44f1e';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(4, -28);
    ctx.lineTo(13, -15);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#3a6ea5';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-3, -20);
    ctx.lineTo(-10, -8);
    ctx.lineTo(-14, 2);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#2a4a6a';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(3, -20);
    ctx.lineTo(8, -8);
    ctx.lineTo(14, 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-7, -26, 5, 7, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#205020';
    ctx.fill();

    ctx.restore();
  }

  function render() {
    drawBackground();
    drawMountainRange();
    drawBaseDetails();
    drawBiker(bikerProgress);
  }

  function animate() {
    bikerProgress += 0.0018 * dir;
    if (bikerProgress >= 1) { bikerProgress = 1; dir = -1; }
    if (bikerProgress <= 0) { bikerProgress = 0; dir = 1; }
    render();
    requestAnimationFrame(animate);
  }

  fetchBTCData().then(() => {
    render();
    animate();
    setInterval(fetchBTCData, 60000);
  });
})();
