(function () {
  const canvas = document.getElementById('mountainChart');
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;

  const marginX = 40;
  const baseY = h - 70;
  const peakHeight = 210;

  let points = [];
  let dataReady = false;
  let bikerProgress = 0;
  let dir = 1;

  const BINANCE_API = 'https://api.binance.com/api/v3/klines';
  const SYMBOL = 'BTCUSDT';
  const INTERVAL = '1m';
  const LIMIT = 100;

  function mockData() {
    const steps = 45;
    const mods = [
      0.10,0.25,0.40,0.55,0.85,1.00,0.92,0.70,0.45,0.30,
      0.35,0.55,0.75,0.95,0.80,0.65,0.50,0.40,0.55,0.70,
      0.90,0.78,0.62,0.45,0.30,0.25,0.40,0.60,0.85,0.98,
      0.82,0.68,0.52,0.38,0.28,0.22,0.15,0.28,0.45,0.65,
      0.80,0.70,0.55,0.42,0.30
    ];
    while (mods.length < steps) mods.push(0.2 + Math.sin(mods.length) * 0.1);
    mods.length = steps;

    const minM = Math.min(...mods);
    const range = Math.max(...mods) - minM || 1;
    const out = [];
    for (let i = 0; i < steps; i++) {
      let norm = (mods[i] - minM) / range;
      norm += Math.sin(i * 1.7) * 0.06 + Math.cos(i * 0.9) * 0.04;
      norm = Math.min(1, Math.max(0.12, norm));
      out.push({
        x: marginX + (i / (steps - 1)) * (w - 2 * marginX),
        y: baseY - norm * peakHeight,
        norm
      });
    }
    return out;
  }

  function buildPointsFromPrices(prices) {
    if (!prices || prices.length < 2) return mockData();
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    const n = prices.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const norm = (prices[i] - minP) / range;
      out.push({
        x: marginX + t * (w - 2 * marginX),
        y: baseY - norm * peakHeight,
        norm
      });
    }
    return out;
  }

  async function fetchBTCData() {
    try {
      const res = await fetch(
        `${BINANCE_API}?symbol=${SYMBOL}&interval=${INTERVAL}&limit=${LIMIT}`
      );
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      const prices = data.map(c => parseFloat(c[4])).filter(p => !isNaN(p));
      if (prices.length < 2) throw new Error('not enough data');
      points = buildPointsFromPrices(prices);
      dataReady = true;
      return true;
    } catch (err) {
      console.warn('Live data failed, using mock:', err.message);
      if (!dataReady) {
        points = mockData();
        dataReady = true;
      }
      return false;
    }
  }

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
    if (!points.length) return;

    ctx.beginPath();
    ctx.moveTo(marginX - 20, baseY + 15);
    for (let i = 0; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y + 18 + Math.sin(i * 0.7) * 12);
    }
    ctx.lineTo(w - marginX + 20, baseY + 20);
    ctx.lineTo(w - marginX + 20, h);
    ctx.lineTo(marginX - 20, h);
    ctx.closePath();
    ctx.fillStyle = '#1e3345';
    ctx.fill();
    ctx.strokeStyle = '#2e4a5c';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(marginX, baseY + 5);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(w - marginX, baseY + 5);
    ctx.lineTo(w - marginX, h);
    ctx.lineTo(marginX, h);
    ctx.closePath();

    const mg = ctx.createLinearGradient(0, 100, 0, h - 50);
    mg.addColorStop(0, '#3f5e72');
    mg.addColorStop(0.6, '#1f3a4b');
    mg.addColorStop(1, '#0e1f2c');
    ctx.fillStyle = mg;
    ctx.fill();
    ctx.strokeStyle = '#7a9eb3';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.save();
    ctx.shadowColor = '#aad0f0';
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#b0d0e8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.stroke();
    ctx.restore();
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
    if (!points.length) return;
    t = Math.min(1, Math.max(0, t));
    const total = points.length - 1;
    const seg = t * total;
    const idx = Math.min(total - 1, Math.floor(seg));
    const frac = seg - idx;
    const p1 = points[idx];
    const p2 = points[idx + 1] || points[idx];
    const x = p1.x + (p2.x - p1.x) * frac;
    const y = p1.y + (p2.y - p1.y) * frac;
    const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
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
    setInterval(async () => {
      await fetchBTCData();
    }, 60000);
  });
})();
