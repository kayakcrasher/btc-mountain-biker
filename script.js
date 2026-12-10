(function () {
  const canvas = document.getElementById('mountainChart');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;

  const marginX = 56;
  const baseY = h - 110;
  const peakHeight = Math.round(h * 0.62);

  let candles = [];
  let dataReady = false;
  let bikerProgress = 0;
  let dir = 1;

  let priceMin = null;
  let priceMax = null;
  const RANGE_PAD = 0.004;

  const BINANCE_BASES = [
    'https://data-api.binance.vision',
    'https://api.binance.com',
    'https://api1.binance.com',
    'https://api-gcp.binance.com',
    'https://api.binance.us'
  ];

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
        return parsed;
      } catch (e) { /* silent fallback */ }
    }
    return null;
  }

  async function tryCoinbase() {
    try {
      const res = await fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const spot = parseFloat(json?.data?.amount);
      if (isNaN(spot)) throw new Error('bad spot');
      return synthFromSpot(spot, 60);
    } catch (e) { return null; }
  }

  async function tryCoinGecko() {
    try {
      const res = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin&vs_currencies=usd', { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const spot = parseFloat(json?.bitcoin?.usd);
      if (isNaN(spot)) throw new Error('bad price');
      return synthFromSpot(spot, 60);
    } catch (e) { return null; }
  }

  async function fetchBTCData() {
    if (dataReady) {
      const fresh = await tryBinance();
      if (fresh) { candles = fresh; updateRange(); }
      return !!fresh;
    }
    candles = (await tryBinance()) || (await tryCoinbase()) || (await tryCoinGecko()) || mockCandles();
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

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#050f1a');
    sky.addColorStop(0.35, '#0a1f33');
    sky.addColorStop(0.7, '#12334b');
    sky.addColorStop(1, '#1a4666');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 160; i++) {
      const sx = (i * 97 + 31) % w;
      const sy = (i * 53 + 17) % (h * 0.55);
      const r = (i % 3) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(200,230,255,${0.25 + (i % 5) * 0.12})`;
      ctx.fill();
    }

    const moon = ctx.createRadialGradient(w * 0.84, h * 0.12, 6, w * 0.84, h * 0.12, 140);
    moon.addColorStop(0, 'rgba(200, 230, 255, 0.28)');
    moon.addColorStop(0.4, 'rgba(120, 180, 255, 0.10)');
    moon.addColorStop(1, 'rgba(120, 180, 255, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(w * 0.84 - 160, h * 0.12 - 160, 320, 320);

    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.12, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(230, 240, 255, 0.9)';
    ctx.shadowColor = 'rgba(180, 220, 255, 0.8)';
    ctx.shadowBlur = 30;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  function drawMountainRange() {
    if (!candles.length) return;
    const n = candles.length;
    const stepX = (w - 2 * marginX) / (n - 1);

    ctx.beginPath();
    ctx.moveTo(marginX - 30, baseY + 20);
    for (let i = 0; i < n; i++) {
      const wobble = 22 + Math.sin(i * 0.6) * 14;
      ctx.lineTo(marginX + i * stepX, priceToY(candles[i].h) + wobble);
    }
    ctx.lineTo(w - marginX + 30, baseY + 20);
    ctx.lineTo(w - marginX + 30, h);
    ctx.lineTo(marginX - 30, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 30, 48, 0.9)';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(marginX, baseY + 5);
    for (let i = 0; i < n; i++) {
      ctx.lineTo(marginX + i * stepX, priceToY(candles[i].h));
    }
    ctx.lineTo(marginX + (n - 1) * stepX, baseY + 5);
    ctx.closePath();

    const bodyGrad = ctx.createLinearGradient(0, baseY - peakHeight, 0, baseY);
    bodyGrad.addColorStop(0, '#3f7fa8');
    bodyGrad.addColorStop(0.35, '#25577a');
    bodyGrad.addColorStop(0.75, '#123650');
    bodyGrad.addColorStop(1, '#0a2032');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    ctx.save();
    ctx.shadowColor = 'rgba(120, 200, 255, 0.9)';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#9fd2ff';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = marginX + i * stepX;
      const y = priceToY(candles[i].h);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = marginX + i * stepX;
      const y = priceToY(candles[i].h);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(220, 240, 255, 0.95)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // MUCH THICKER CANDLES
    const candleW = Math.max(8, stepX * 0.85);
    for (let i = 0; i < n; i++) {
      const c = candles[i];
      const x = marginX + i * stepX;
      const yH = priceToY(c.h);
      const yL = priceToY(c.l);
      const yO = priceToY(c.o);
      const yC = priceToY(c.c);
      const isUp = c.c >= c.o;

      ctx.save();
      ctx.shadowColor = isUp ? 'rgba(80, 255, 170, 0.7)' : 'rgba(255, 110, 130, 0.7)';
      ctx.shadowBlur = 8;
      ctx.strokeStyle = isUp ? 'rgba(160, 255, 200, 0.85)' : 'rgba(255, 170, 190, 0.85)';
      ctx.lineWidth = 3.0; // Thicker wick
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();
      ctx.restore();

      const top = Math.min(yO, yC);
      const bot = Math.max(yO, yC);
      const bodyH = Math.max(4, bot - top); // thicker body minimum

      ctx.save();
      ctx.shadowColor = isUp ? 'rgba(50, 230, 150, 0.8)' : 'rgba(255, 80, 110, 0.8)';
      ctx.shadowBlur = 12;

      const bodyG = ctx.createLinearGradient(0, top, 0, top + bodyH);
      if (isUp) {
        bodyG.addColorStop(0, '#7dffb8');
        bodyG.addColorStop(0.5, '#38e08a');
        bodyG.addColorStop(1, '#1fa866');
      } else {
        bodyG.addColorStop(0, '#ff8aa0');
        bodyG.addColorStop(0.5, '#f04d68');
        bodyG.addColorStop(1, '#b82a44');
      }
      ctx.fillStyle = bodyG;
      ctx.fillRect(x - candleW / 2, top, candleW, bodyH);

      ctx.restore();
      ctx.fillStyle = isUp ? 'rgba(220, 255, 235, 0.9)' : 'rgba(255, 220, 230, 0.9)';
      ctx.fillRect(x - candleW / 2, top, candleW, 2);
    }
  }

  function drawBaseDetails() {
    for (let x = marginX - 10; x < w - marginX + 30; x += 26) {
      const th = 14 + ((x * 7) % 10);
      ctx.beginPath();
      ctx.moveTo(x, baseY + 10);
      ctx.lineTo(x - 8, baseY + 10 + th);
      ctx.lineTo(x + 8, baseY + 10 + th);
      ctx.closePath();
      ctx.fillStyle = '#0d2a3c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60, 140, 190, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.save();
    ctx.setLineDash([8, 10]);
    ctx.strokeStyle = 'rgba(100, 180, 240, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(marginX, baseY + 6);
    ctx.lineTo(w - marginX, baseY + 6);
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
    ctx.translate(x, y - 12);
    ctx.beginPath();
    ctx.ellipse(0, 12, 20, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fill();
    ctx.rotate(tilt);

    ctx.shadowColor = 'rgba(120, 200, 255, 0.6)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    [-16, 16].forEach(wx => {
      ctx.beginPath();
      ctx.ellipse(wx, 2, 9, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#111';
      ctx.fill();
      ctx.strokeStyle = '#8fd0ff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.lineTo(0, -14);
    ctx.lineTo(16, 2);
    ctx.closePath();
    ctx.fillStyle = '#ffb733';
    ctx.fill();
    ctx.strokeStyle = '#ffe18a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-2, -17, 8, 4.5, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#2d2d2d';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(12, -9);
    ctx.lineTo(18, -16);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#c8e6ff';
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -25, 8, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a8ee0';
    ctx.fill();
    ctx.strokeStyle = '#8fd0ff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -38, 8, 0, Math.PI * 2);
    ctx.fillStyle = '#f5d0a9';
    ctx.fill();
    ctx.strokeStyle = '#b0845c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -42, 9, 7, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = '#ff5a36';
    ctx.fill();
    ctx.strokeStyle = '#ffb08a';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(4, -31);
    ctx.lineTo(15, -17);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#3a8ee0';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-3, -22);
    ctx.lineTo(-11, -9);
    ctx.lineTo(-16, 2);
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = '#2a5a8a';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(3, -22);
    ctx.lineTo(9, -9);
    ctx.lineTo(16, 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(-8, -29, 5.5, 7.5, -0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#1f6b3a';
    ctx.fill();
    ctx.strokeStyle = '#4dab6d';
    ctx.lineWidth = 1;
    ctx.stroke();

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

  function updatePriceBanner() {
    if (!candles.length) return;
    const last = candles[candles.length - 1];
    const first = candles[0];
    const priceEl = document.getElementById('price-value');
    const changeEl = document.getElementById('price-change');
    
    if (priceEl) {
      priceEl.textContent = '$' + last.c.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    if (changeEl) {
      const pct = ((last.c - first.o) / first.o) * 100;
      const sign = pct >= 0 ? '+' : '';
      changeEl.textContent = sign + pct.toFixed(2) + '%';
      changeEl.className = 'price-change ' + (pct >= 0 ? 'up' : 'down');
    }
  }

  document.getElementById('price-value').textContent = '$67,432.10';
document.getElementById('price-change').textContent = '+1.24%';
document.getElementById('price-change').className = 'price-change up';

fetchBTCData().then(() => {
    updatePriceBanner();
    render();
    animate();
    setInterval(async () => {
      await fetchBTCData();
      updatePriceBanner();
    }, 60000);
  });
})();

/* LIQUIDATIONS AND FIREWORKS */
(function () {
  const LIQ_API = 'https://three.ws/api/coin/liquidations';
  let liquidations = [];
  let lastMegaTime = 0;
  const fwCanvas = document.getElementById('fireworksOverlay');
  const fwCtx = fwCanvas ? fwCanvas.getContext('2d') : null;
  let fwParticles = [];
  let fwW = 0, fwH = 0;

  function resizeFireworks() {
    if (!fwCanvas) return;
    const dpr = window.devicePixelRatio || 1;
    fwW = window.innerWidth; fwH = window.innerHeight;
    fwCanvas.width = fwW * dpr; fwCanvas.height = fwH * dpr;
    fwCtx.setTransform(1, 0, 0, 1, 0, 0);
    fwCtx.scale(dpr, dpr);
  }
  resizeFireworks();
  window.addEventListener('resize', resizeFireworks);

  function spawnFireworks(color, count) {
    if (!fwCtx) return;
    const cx = fwW * (0.25 + Math.random() * 0.5);
    const cy = fwH * (0.15 + Math.random() * 0.25);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 6;
      fwParticles.push({ x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, decay: 0.008 + Math.random() * 0.014, color, size: 1.5 + Math.random() * 2.5 });
    }
  }

  function tickFireworks() {
    if (!fwCtx) return;
    fwCtx.clearRect(0, 0, fwW, fwH);
    fwCtx.globalCompositeOperation = 'lighter';
    for (let i = fwParticles.length - 1; i >= 0; i--) {
      const p = fwParticles[i];
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.06; p.x += p.vx; p.y += p.vy; p.life -= p.decay;
      if (p.life <= 0) { fwParticles.splice(i, 1); continue; }
      fwCtx.globalAlpha = p.life;
      fwCtx.beginPath(); fwCtx.arc(p.x, p.y, p.size, 0, Math.PI * 2); fwCtx.fillStyle = p.color; fwCtx.fill();
    }
    fwCtx.globalAlpha = 1; fwCtx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(tickFireworks);
  }
  if (fwCtx) tickFireworks();

  function renderHeatmap() {
    const track = document.getElementById('liq-track');
    const summary = document.getElementById('liq-summary');
    if (!track) return;
    if (!liquidations.length) {
      track.innerHTML = '<div class="liq-empty">no liquidations</div>';
      if (summary) summary.textContent = '';
      return;
    }
    const recent = liquidations.slice(0, 50);
    const maxVal = Math.max(...recent.map(l => l.value || 0), 1);
    track.innerHTML = recent.map(l => {
      const pct = Math.max(4, ((l.value || 0) / maxVal) * 100);
      const side = (l.side || '').toLowerCase() === 'long' ? 'long' : 'short';
      return `<div class="liq-bar ${side}" style="height:${pct}%" title="${l.exchange} ${l.side} $${(l.value || 0).toLocaleString()}"></div>`;
    }).join('');
    if (summary) {
      const total = liquidations.reduce((s, l) => s + (l.value || 0), 0);
      const longVal = liquidations.filter(l => (l.side || '').toLowerCase() === 'long').reduce((s, l) => s + (l.value || 0), 0);
      const shortVal = total - longVal;
      let dominant = 'BALANCED';
      if (longVal > shortVal * 1.5) dominant = 'LONG PAIN';
      else if (shortVal > longVal * 1.5) dominant = 'SHORT SQUEEZE';
      summary.innerHTML = `<span>${dominant}</span><br>$${(total / 1000).toFixed(0)}k`;
    }
  }

  async function fetchLiquidations() {
    try {
      const res = await fetch(LIQ_API, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      liquidations = (json.liquidations || []).slice(0, 200);
      const now = Date.now();
      const mega = liquidations.find(l => (l.severity || '').toUpperCase() === 'MEGA' || (l.value || 0) >= 1000000);
      if (mega && now - lastMegaTime > 8000) {
        lastMegaTime = now;
        spawnFireworks((mega.side || '').toLowerCase() === 'long' ? '#ff4d6a' : '#4dff9a', 160);
      }
      renderHeatmap();
    } catch (e) {
      const track = document.getElementById('liq-track');
      if (track && !liquidations.length) track.innerHTML = '<div class="liq-empty">feed offline</div>';
    }
  }
  setTimeout(() => { try { fetchLiquidations(); setInterval(fetchLiquidations, 15000); } catch(e) { console.error(e); } }, 2000);
})();
