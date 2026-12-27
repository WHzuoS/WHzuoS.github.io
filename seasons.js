// Sean Wei — whzuos.github.io
// Ambient Toronto 4-season canvas engine (America/Toronto IANA timezone)
// Full-viewport sky + bottom-of-page ground accumulation:
// - Winter: slow drifting snow + accumulating snowdrift bank at page bottom
// - Spring: gentle light rain + rising shimmering water pool & splashes at page bottom
// - Summer: swaying dandelion flowers & puffballs at page bottom + floating seeds across full page
// - Fall: fluttering Ontario leaves + accumulating fallen leaf pile at page bottom

const SEASON_ORDER = ['winter', 'spring', 'summer', 'fall', 'off'];

const SEASON_META = {
  winter: {
    label: 'Winter',
    detail: 'Winter snow',
    svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M12 2v20M4.9 4.9l14.2 14.2M2 12h20M4.9 19.1L19.1 4.9"/></svg>',
  },
  spring: {
    label: 'Spring',
    detail: 'Spring light rain',
    svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5c-3.5 4.6-6 7.9-6 11a6 6 0 0 0 12 0c0-3.1-2.5-6.4-6-11Z"/></svg>',
  },
  summer: {
    label: 'Summer',
    detail: 'Summer dandelion breeze',
    svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="9" r="2"/><path d="M12 11v9.5M12 7V3.5M8.8 7.8 6 5.5M15.2 7.8 18 5.5M8.5 9.8 5.2 10.2M15.5 9.8l3.3.4"/></svg>',
  },
  fall: {
    label: 'Fall',
    detail: 'Fall leaves',
    svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 4.5c-6.5.5-11.5 3.8-13 9.5-.5 1.9 0 3.5 1.5 4.5 1 .7 2.6 1 4.5.5 5.7-1.5 9-6.5 9.5-13l-2.5-1.5ZM4.5 19.5l6.5-6.5"/></svg>',
  },
  off: {
    label: 'Calm',
    detail: 'Motion paused',
    svg: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9.5 9v6M14.5 9v6"/></svg>',
  },
};

const LEAF_PALETTE = [
  [194, 59, 43],   // Ontario maple crimson
  [212, 104, 42],  // burnt sienna
  [201, 148, 38],  // goldenrod
  [143, 73, 38],   // russet oak
  [143, 139, 52],  // early-autumn olive gold
];

/**
 * Detect current season in Toronto, Ontario (America/Toronto timezone).
 * - Winter (Snow): Dec 1 – Mar 19
 * - Spring (Light Rain): Mar 20 – Jun 20
 * - Summer (Dandelion Breeze): Jun 21 – Sep 21
 * - Fall (Falling Leaves): Sep 22 – Nov 30
 */
export function detectTorontoSeason(date = new Date()) {
  let month = date.getMonth() + 1;
  let day = date.getDate();

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(date);
    const mPart = parts.find((p) => p.type === 'month');
    const dPart = parts.find((p) => p.type === 'day');
    if (mPart) month = Number(mPart.value);
    if (dPart) day = Number(dPart.value);
  } catch (_) {}

  if (month === 12 || month === 1 || month === 2 || (month === 3 && day < 20)) {
    return 'winter';
  }
  if ((month === 3 && day >= 20) || month === 4 || month === 5 || (month === 6 && day < 21)) {
    return 'spring';
  }
  if ((month === 6 && day >= 21) || month === 7 || month === 8 || (month === 9 && day < 22)) {
    return 'summer';
  }
  return 'fall';
}

export function initSeasonalAmbience({ getTheme, isModalOpen }) {
  const canvas = document.getElementById('season-canvas');
  const toggleBtn = document.getElementById('season-toggle');
  const iconEl = document.getElementById('season-icon');
  const labelEl = document.getElementById('season-label');
  if (!canvas) return null;

  const ctx = canvas.getContext('2d');
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(window.location.search);
  const requestedSeason = (params.get('season') || '').toLowerCase();

  const liveTorontoSeason = detectTorontoSeason();
  let currentSeason = SEASON_ORDER.includes(requestedSeason)
    ? requestedSeason
    : reducedMotionQuery.matches
      ? 'off'
      : liveTorontoSeason;

  let width = 0;
  let height = 0;
  let docHeight = 0;
  let scrollY = 0;
  let dpr = 1;

  // Sky & ground state
  let particles = [];
  let ripples = [];
  let splashDrops = [];
  let snowColumns = [];
  let snowBackColumns = [];
  let rainLevel = 14;
  let leafPile = [];
  let dandelionStems = [];
  let grassBlades = [];

  let rafId = 0;
  let lastNow = 0;
  let trickleAccum = 0;

  function updateButtonUI() {
    if (!toggleBtn || !iconEl || !labelEl) return;
    const meta = SEASON_META[currentSeason] || SEASON_META.winter;
    iconEl.innerHTML = meta.svg;
    labelEl.textContent = meta.label;
    const autoTag = currentSeason === liveTorontoSeason ? ' (Toronto live)' : '';
    const aria = `Toronto season ambient animation: ${meta.detail}${autoTag}. Activate to switch season or pause motion.`;
    toggleBtn.setAttribute('aria-label', aria);
    toggleBtn.setAttribute('title', `${meta.detail}${autoTag} — click to preview seasons or pause`);
    toggleBtn.dataset.season = currentSeason;
  }

  function measureDocHeight() {
    docHeight = Math.max(
      document.documentElement.scrollHeight || 0,
      document.body ? document.body.scrollHeight : 0,
      height
    );
    scrollY = window.scrollY || window.pageYOffset || 0;
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    measureDocHeight();
  }

  function makeLeaf(distribute, yOverride = null) {
    const depth = 0.4 + Math.random() * 0.6;
    return {
      x: Math.random() * width,
      y: yOverride !== null ? yOverride : distribute ? Math.random() * height : -24 - Math.random() * 90,
      depth,
      size: 6.0 + depth * 5.2,
      vy: 0.35 + depth * 0.44,
      drift: 0.14 + Math.random() * 0.24,
      swingAmp: 0.48 + Math.random() * 0.62,
      swingFreq: 0.00085 + Math.random() * 0.0007,
      phase: Math.random() * Math.PI * 2,
      flipFreq: 0.0013 + Math.random() * 0.0012,
      flipPhase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.01,
      kind: Math.random() < 0.55 ? 'maple' : 'park',
      rgb: LEAF_PALETTE[Math.floor(Math.random() * LEAF_PALETTE.length)],
    };
  }

  function drawLeafShape(s, kind) {
    ctx.beginPath();
    if (kind === 'maple') {
      ctx.moveTo(0, -s * 1.05);
      ctx.quadraticCurveTo(s * 0.24, -s * 0.68, s * 0.26, -s * 0.4);
      ctx.quadraticCurveTo(s * 0.68, -s * 0.62, s * 0.92, -s * 0.24);
      ctx.quadraticCurveTo(s * 0.72, s * 0.16, s * 0.36, s * 0.26);
      ctx.quadraticCurveTo(s * 0.24, s * 0.58, 0, s * 0.66);
      ctx.quadraticCurveTo(-s * 0.24, s * 0.58, -s * 0.36, s * 0.26);
      ctx.quadraticCurveTo(-s * 0.72, s * 0.16, -s * 0.92, -s * 0.24);
      ctx.quadraticCurveTo(-s * 0.68, -s * 0.62, -s * 0.26, -s * 0.4);
      ctx.quadraticCurveTo(-s * 0.24, -s * 0.68, 0, -s * 1.05);
      ctx.closePath();
    } else {
      ctx.moveTo(0, -s);
      ctx.bezierCurveTo(s * 0.75, -s * 0.45, s * 0.72, s * 0.42, 0, s * 0.75);
      ctx.bezierCurveTo(-s * 0.72, s * 0.42, -s * 0.75, -s * 0.45, 0, -s);
      ctx.closePath();
    }
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -s * 0.45);
    ctx.lineTo(0, s * 1.02);
    ctx.stroke();
  }

  function createScene(season, distribute = true) {
    particles = [];
    ripples = [];
    splashDrops = [];
    snowColumns = [];
    snowBackColumns = [];
    leafPile = [];
    dandelionStems = [];
    grassBlades = [];
    trickleAccum = 0;

    if (season === 'off' || width === 0 || height === 0) return;
    const area = width * height;

    if (season === 'winter') {
      const count = Math.max(24, Math.min(56, Math.floor(area / 23000)));
      for (let i = 0; i < count; i++) {
        const depth = 0.3 + Math.random() * 0.7;
        particles.push({
          x: Math.random() * width,
          y: distribute ? Math.random() * height : -12 - Math.random() * 80,
          depth,
          r: 1.1 + depth * 2.3,
          vy: 0.28 + depth * 0.56,
          drift: (Math.random() - 0.38) * 0.22,
          swayAmp: 0.2 + depth * 0.32,
          swayFreq: 0.0008 + Math.random() * 0.0009,
          phase: Math.random() * Math.PI * 2,
        });
      }

      // Rolling initial snowdrift heightmap along the bottom of the page
      const cols = 44;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const hill =
          13 +
          Math.sin(u * Math.PI * 2.2 + 0.4) * 5.5 +
          Math.cos(u * Math.PI * 4.6 + 1.1) * 3.0;
        snowColumns.push(hill);
        snowBackColumns.push(
          18 +
          Math.sin(u * Math.PI * 1.9 + 2.1) * 6.0 +
          Math.cos(u * Math.PI * 3.7) * 2.5
        );
      }
    } else if (season === 'spring') {
      rainLevel = 15;
      const count = Math.max(22, Math.min(48, Math.floor(area / 27000)));
      for (let i = 0; i < count; i++) {
        const depth = 0.35 + Math.random() * 0.65;
        particles.push({
          x: Math.random() * (width + 140) - 70,
          y: distribute ? Math.random() * height : -30 - Math.random() * height * 0.5,
          depth,
          len: 11 + depth * 12,
          vx: 0.55 + depth * 0.5,
          vy: 3.5 + depth * 3.1,
          thickness: 0.75 + depth * 0.45,
        });
      }
    } else if (season === 'summer') {
      const count = Math.max(14, Math.min(30, Math.floor(area / 43000)));
      for (let i = 0; i < count; i++) {
        const depth = 0.42 + Math.random() * 0.58;
        particles.push({
          x: distribute ? Math.random() * width : -24 - Math.random() * 80,
          y: Math.random() * height,
          depth,
          size: 6.2 + depth * 5.4,
          vx: 0.22 + depth * 0.38,
          vy: -(0.11 + depth * 0.22),
          freq: 0.001 + Math.random() * 0.0009,
          phase: Math.random() * Math.PI * 2,
        });
      }

      // Botanical dandelion meadow along the bottom of the page
      const stemCount = Math.max(10, Math.min(22, Math.floor(width / 58)));
      for (let i = 0; i < stemCount; i++) {
        const slot = (i + 0.22 + Math.random() * 0.56) / stemCount;
        const isPuffball = i % 3 !== 1; // mix airy white puffballs and golden yellow blooms
        dandelionStems.push({
          x: slot * width,
          stemH: 24 + Math.random() * 24,
          lean: (Math.random() - 0.5) * 9,
          headR: isPuffball ? 6.5 + Math.random() * 3.2 : 5.8 + Math.random() * 2.6,
          kind: isPuffball ? 'puffball' : 'bloom',
          phase: Math.random() * Math.PI * 2,
          swayFreq: 0.001 + Math.random() * 0.0007,
        });
      }

      const bladeCount = Math.max(28, Math.min(72, Math.floor(width / 18)));
      for (let i = 0; i < bladeCount; i++) {
        grassBlades.push({
          x: (i + Math.random() * 0.9) * (width / bladeCount),
          h: 8 + Math.random() * 13,
          lean: (Math.random() - 0.5) * 7,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (season === 'fall') {
      const count = Math.max(10, Math.min(20, Math.floor(area / 68000)));
      for (let i = 0; i < count; i++) {
        particles.push(makeLeaf(distribute));
      }

      // Initial bed of fallen leaves resting along the bottom of the page
      const basePileCount = Math.max(26, Math.min(54, Math.floor(width / 22)));
      for (let i = 0; i < basePileCount; i++) {
        leafPile.push({
          x: (i / basePileCount) * width + (Math.random() - 0.5) * 26,
          offsetY: 3 + Math.random() * 13,
          size: 6.8 + Math.random() * 4.8,
          rot: (Math.random() - 0.5) * 1.4 + Math.PI * 0.5,
          squash: 0.48 + Math.random() * 0.34,
          kind: Math.random() < 0.55 ? 'maple' : 'park',
          rgb: LEAF_PALETTE[Math.floor(Math.random() * LEAF_PALETTE.length)],
          alphaBoost: 0.04 + Math.random() * 0.12,
        });
      }
    }
  }

  function depositSnowAt(x, amount = 0.7) {
    if (snowColumns.length === 0 || width <= 0) return;
    const cols = snowColumns.length - 1;
    const idx = Math.max(0, Math.min(cols, Math.round((x / width) * cols)));
    const maxDrift = 40;
    for (let d = -2; d <= 2; d++) {
      const k = idx + d;
      if (k >= 0 && k <= cols) {
        const weight = d === 0 ? 1 : Math.abs(d) === 1 ? 0.62 : 0.28;
        snowColumns[k] = Math.min(maxDrift, snowColumns[k] + amount * weight);
      }
    }
    const bIdx = Math.max(0, Math.min(cols, cols - idx));
    snowBackColumns[bIdx] = Math.min(maxDrift + 5, snowBackColumns[bIdx] + amount * 0.45);
  }

  function addSettledLeaf(x, size, kind, rgb) {
    const maxPile = Math.max(48, Math.min(95, Math.floor(width / 13)));
    // Slight mounding where nearby leaves already rest
    let nearby = 0;
    for (const item of leafPile) {
      if (Math.abs(item.x - x) < 28) nearby += 1;
    }
    const offsetY = Math.min(28, 3.5 + nearby * 1.55 + Math.random() * 4.5);
    leafPile.push({
      x,
      offsetY,
      size: size * 0.95,
      rot: (Math.random() - 0.5) * 1.3 + Math.PI * 0.5,
      squash: 0.46 + Math.random() * 0.34,
      kind,
      rgb,
      alphaBoost: 0.08,
    });
    if (leafPile.length > maxPile) {
      leafPile.shift();
    }
  }

  function drawSmoothRidge(columns, floorY) {
    const n = columns.length - 1;
    if (n < 1) return;
    const step = width / n;
    ctx.beginPath();
    ctx.moveTo(0, floorY + 2);
    ctx.lineTo(0, floorY - columns[0]);
    for (let i = 0; i < n; i++) {
      const x0 = i * step;
      const y0 = floorY - columns[i];
      const x1 = (i + 1) * step;
      const y1 = floorY - columns[i + 1];
      const mx = (x0 + x1) * 0.5;
      const my = (y0 + y1) * 0.5;
      ctx.quadraticCurveTo(x0, y0, mx, my);
    }
    ctx.lineTo(width, floorY - columns[n]);
    ctx.lineTo(width, floorY + 2);
    ctx.closePath();
  }

  function drawWinter(now, dt, isDark, floorY) {
    const floorVisible = floorY <= height + 40;

    // Gentle off-screen accumulation trickle so drift grows naturally while reading
    trickleAccum += dt;
    if (trickleAccum > 22) {
      trickleAccum = 0;
      depositSnowAt(Math.random() * width, 0.28);
    }

    // Draw two-layer snowbank anchored to the bottom of the page
    if (floorVisible && snowColumns.length > 1) {
      // Back drift ridge
      drawSmoothRidge(snowBackColumns, floorY);
      ctx.fillStyle = isDark ? 'rgba(170, 198, 236, 0.16)' : 'rgba(188, 206, 228, 0.44)';
      ctx.fill();

      // Front snowbank
      drawSmoothRidge(snowColumns, floorY);
      const maxH = 44;
      const grad = ctx.createLinearGradient(0, floorY - maxH, 0, floorY);
      if (isDark) {
        grad.addColorStop(0, 'rgba(236, 244, 255, 0.42)');
        grad.addColorStop(1, 'rgba(178, 204, 236, 0.22)');
      } else {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
        grad.addColorStop(1, 'rgba(220, 231, 244, 0.88)');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = isDark ? 'rgba(240, 248, 255, 0.46)' : 'rgba(136, 158, 186, 0.45)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    const cols = Math.max(1, snowColumns.length - 1);

    for (const p of particles) {
      const sway = Math.sin(now * p.swayFreq + p.phase) * p.swayAmp;
      p.x += (p.drift + sway + 0.12 * p.depth) * dt;
      p.y += p.vy * dt;

      if (p.x > width + 12) p.x = -10;
      else if (p.x < -12) p.x = width + 10;

      if (floorVisible && snowColumns.length > 1) {
        const cIdx = Math.max(0, Math.min(cols, Math.round((p.x / width) * cols)));
        const surfaceY = floorY - snowColumns[cIdx] + 2;
        if (p.y >= surfaceY) {
          depositSnowAt(p.x, 0.55);
          p.y = -10 - Math.random() * 30;
          p.x = Math.random() * width;
        }
      } else if (p.y > height + 10) {
        p.y = -10;
        p.x = Math.random() * width;
      }

      const alpha = isDark ? 0.14 + p.depth * 0.3 : 0.16 + p.depth * 0.24;
      const baseRgb = isDark ? '234, 243, 255' : '120, 142, 172';

      if (p.depth > 0.7) {
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 1.5);
        grad.addColorStop(0, `rgba(${baseRgb}, ${alpha})`);
        grad.addColorStop(0.6, `rgba(${baseRgb}, ${alpha * 0.5})`);
        grad.addColorStop(1, `rgba(${baseRgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(${baseRgb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSpring(now, dt, isDark, floorY) {
    const rgb = isDark ? '158, 202, 244' : '82, 122, 168';
    const floorVisible = floorY <= height + 40;

    // Gradual rainwater pool buildup (capped comfortably below footer links)
    rainLevel = Math.min(34, rainLevel + 0.005 * dt);
    const poolTopBase = floorY - rainLevel;

    const waveAt = (x) =>
      Math.sin(x * 0.018 + now * 0.0024) * 1.8 +
      Math.cos(x * 0.032 - now * 0.0019) * 1.1;

    // Draw accumulated water pool along page bottom
    if (floorVisible) {
      ctx.beginPath();
      ctx.moveTo(0, floorY + 2);
      const segs = 40;
      for (let i = 0; i <= segs; i++) {
        const x = (i / segs) * width;
        ctx.lineTo(x, poolTopBase + waveAt(x));
      }
      ctx.lineTo(width, floorY + 2);
      ctx.closePath();

      const waterGrad = ctx.createLinearGradient(0, poolTopBase - 3, 0, floorY);
      if (isDark) {
        waterGrad.addColorStop(0, 'rgba(138, 192, 245, 0.20)');
        waterGrad.addColorStop(1, 'rgba(72, 126, 188, 0.34)');
      } else {
        waterGrad.addColorStop(0, 'rgba(110, 158, 210, 0.22)');
        waterGrad.addColorStop(1, 'rgba(74, 122, 178, 0.34)');
      }
      ctx.fillStyle = waterGrad;
      ctx.fill();

      // Shimmering water meniscus crest
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const x = (i / segs) * width;
        const y = poolTopBase + waveAt(x);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = isDark ? 'rgba(186, 222, 255, 0.44)' : 'rgba(86, 134, 188, 0.44)';
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    ctx.lineCap = 'round';

    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const dx = (p.vx / p.vy) * p.len;
      const dy = p.len;
      const alpha = isDark ? 0.1 + p.depth * 0.16 : 0.12 + p.depth * 0.16;

      const grad = ctx.createLinearGradient(p.x - dx, p.y - dy, p.x, p.y);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(1, `rgba(${rgb}, ${alpha})`);

      ctx.strokeStyle = grad;
      ctx.lineWidth = p.thickness;
      ctx.beginPath();
      ctx.moveTo(p.x - dx, p.y - dy);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      const hitY = floorVisible ? poolTopBase + waveAt(p.x) : height - 4;
      if (p.y >= hitY) {
        if (floorVisible) {
          rainLevel = Math.min(34, rainLevel + 0.045);
          if (p.depth > 0.62 && ripples.length < 14 && Math.random() < 0.45) {
            ripples.push({
              x: p.x,
              y: hitY + Math.random() * 4,
              age: 0,
              maxAge: 32,
            });
          }
          if (p.depth > 0.74 && splashDrops.length < 18 && Math.random() < 0.35) {
            for (const dir of [-1, 1]) {
              splashDrops.push({
                x: p.x,
                y: hitY,
                vx: dir * (0.45 + Math.random() * 0.65),
                vy: -(1.15 + Math.random() * 0.85),
                age: 0,
              });
            }
          }
        }
        p.y = -20 - Math.random() * 60;
        p.x = Math.random() * (width + 120) - 70;
      } else if (p.x > width + 40) {
        p.x = -20;
      }
    }

    if (floorVisible) {
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.age += dt;
        if (r.age >= r.maxAge) {
          ripples.splice(i, 1);
          continue;
        }
        const progress = r.age / r.maxAge;
        const rx = 2 + progress * 12;
        const ry = 0.7 + progress * 2.7;
        const a = (1 - progress) * (isDark ? 0.28 : 0.3);
        ctx.strokeStyle = `rgba(${rgb}, ${a})`;
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = splashDrops.length - 1; i >= 0; i--) {
        const d = splashDrops[i];
        d.age += dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 0.14 * dt;
        if (d.age > 18 || d.y > poolTopBase + 4) {
          splashDrops.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(${rgb}, ${isDark ? 0.34 : 0.36})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSummer(now, dt, isDark, floorY) {
    const strokeRgb = isDark ? '242, 234, 214' : '126, 112, 90';
    const haloRgb = isDark ? '250, 240, 210' : '196, 162, 98';
    const floorVisible = floorY <= height + 70;

    // 1. Floating dandelion seeds drifting across the full page
    const puffballTips = [];
    if (floorVisible) {
      for (const st of dandelionStems) {
        const sway = Math.sin(now * st.swayFreq + st.phase) * 4.5;
        const tipX = st.x + st.lean + sway;
        const tipY = floorY - st.stemH;
        if (st.kind === 'puffball') {
          puffballTips.push({ x: tipX, y: tipY - st.headR * 0.5 });
        }
      }
    }

    for (const p of particles) {
      const bob = Math.sin(now * p.freq + p.phase);
      const vx = p.vx + bob * 0.16;
      const vy = p.vy + Math.cos(now * p.freq * 0.82 + p.phase) * 0.13;
      p.x += vx * dt;
      p.y += vy * dt;

      if (p.x > width + 22 || p.y < -24) {
        if (puffballTips.length > 0 && Math.random() < 0.65) {
          const src = puffballTips[Math.floor(Math.random() * puffballTips.length)];
          p.x = src.x + (Math.random() - 0.5) * 6;
          p.y = src.y;
        } else if (p.x > width + 22) {
          p.x = -20;
          p.y = Math.random() * height;
        } else {
          p.y = Math.min(height, floorY - 18);
          p.x = Math.random() * width;
        }
      } else if (p.y > height + 24) {
        p.y = -20;
      }

      const alpha = (isDark ? 0.28 : 0.32) + p.depth * 0.18;
      const tilt = vx * 0.3 + bob * 0.15;
      const s = p.size;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(tilt);

      const g = ctx.createRadialGradient(0, -s * 0.55, 0, 0, -s * 0.55, s * 0.92);
      g.addColorStop(0, `rgba(${haloRgb}, ${alpha * 0.28})`);
      g.addColorStop(1, `rgba(${haloRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -s * 0.55, s * 0.92, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${strokeRgb}, ${alpha})`;
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.55);
      ctx.lineTo(0, -s * 0.32);
      ctx.stroke();

      ctx.fillStyle = `rgba(${strokeRgb}, ${Math.min(0.8, alpha + 0.14)})`;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.62, 0.95, 1.95, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = 0.65;
      const rays = 7;
      for (let k = 0; k < rays; k++) {
        const spread = -Math.PI * 0.5 + (k - (rays - 1) / 2) * 0.24;
        const rx = Math.cos(spread) * s * 0.8;
        const ry = -s * 0.32 + Math.sin(spread) * s * 0.7;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.32);
        ctx.quadraticCurveTo(rx * 0.45, ry - 1.2, rx, ry);
        ctx.stroke();
      }

      ctx.restore();
    }

    // 2. Dandelion flowers & soft grass blades anchored along the bottom of the page
    if (floorVisible) {
      const stemColor = isDark ? 'rgba(130, 162, 102, 0.46)' : 'rgba(104, 134, 78, 0.52)';
      const grassColor = isDark ? 'rgba(120, 152, 92, 0.32)' : 'rgba(108, 138, 80, 0.36)';

      // Soft grass blades at page base
      ctx.strokeStyle = grassColor;
      ctx.lineWidth = 1.05;
      ctx.lineCap = 'round';
      for (const b of grassBlades) {
        const sway = Math.sin(now * 0.0014 + b.phase) * 2.2;
        ctx.beginPath();
        ctx.moveTo(b.x, floorY);
        ctx.quadraticCurveTo(b.x + b.lean * 0.4, floorY - b.h * 0.55, b.x + b.lean + sway, floorY - b.h);
        ctx.stroke();
      }

      // Dandelion stems & flower heads (golden yellow blooms + gossamer seed puffballs)
      for (const st of dandelionStems) {
        const sway = Math.sin(now * st.swayFreq + st.phase) * 4.5;
        const tipX = st.x + st.lean + sway;
        const tipY = floorY - st.stemH;

        // Curved stem
        ctx.strokeStyle = stemColor;
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.moveTo(st.x, floorY);
        ctx.quadraticCurveTo(st.x + st.lean * 0.35 + sway * 0.35, floorY - st.stemH * 0.52, tipX, tipY);
        ctx.stroke();

        // Small green calyx cup under flower head
        ctx.fillStyle = stemColor;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY + 1.2, 2.2, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (st.kind === 'bloom') {
          // Layered golden-yellow dandelion blossom
          const r = st.headR;
          const petals = 14;
          for (let k = 0; k < petals; k++) {
            const ang = (k / petals) * Math.PI * 2;
            ctx.save();
            ctx.translate(tipX, tipY - 1.5);
            ctx.rotate(ang);
            ctx.fillStyle = k % 2 === 0
              ? (isDark ? 'rgba(244, 194, 66, 0.72)' : 'rgba(230, 172, 40, 0.78)')
              : (isDark ? 'rgba(252, 214, 94, 0.64)' : 'rgba(242, 192, 62, 0.72)');
            ctx.beginPath();
            ctx.ellipse(0, -r * 0.52, r * 0.2, r * 0.55, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          ctx.fillStyle = isDark ? 'rgba(218, 152, 32, 0.85)' : 'rgba(204, 140, 24, 0.88)';
          ctx.beginPath();
          ctx.arc(tipX, tipY - 1.5, r * 0.34, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Fluffy spherical dandelion seed-head puffball
          const r = st.headR;
          const halo = ctx.createRadialGradient(tipX, tipY - 2, 0, tipX, tipY - 2, r * 1.25);
          halo.addColorStop(0, isDark ? 'rgba(246, 240, 224, 0.34)' : 'rgba(186, 172, 144, 0.30)');
          halo.addColorStop(0.75, isDark ? 'rgba(246, 240, 224, 0.18)' : 'rgba(150, 136, 112, 0.18)');
          halo.addColorStop(1, 'rgba(246, 240, 224, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tipX, tipY - 2, r * 1.25, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = isDark ? 'rgba(242, 236, 218, 0.48)' : 'rgba(128, 114, 92, 0.46)';
          ctx.lineWidth = 0.65;
          const spokes = 12;
          for (let k = 0; k < spokes; k++) {
            const ang = (k / spokes) * Math.PI * 2;
            const sx = tipX + Math.cos(ang) * r * 0.95;
            const sy = tipY - 2 + Math.sin(ang) * r * 0.95;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY - 2);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            ctx.fillStyle = isDark ? 'rgba(248, 244, 230, 0.62)' : 'rgba(136, 122, 98, 0.54)';
            ctx.beginPath();
            ctx.arc(sx, sy, 0.85, 0, Math.PI * 2);
            ctx.fill();
          }

          // Tiny receptacle core
          ctx.fillStyle = isDark ? 'rgba(188, 176, 148, 0.65)' : 'rgba(124, 112, 88, 0.62)';
          ctx.beginPath();
          ctx.arc(tipX, tipY - 2, 1.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function drawFall(now, dt, isDark, floorY) {
    const floorVisible = floorY <= height + 40;

    // Gentle off-screen trickle so leaf pile builds naturally over time
    trickleAccum += dt;
    if (trickleAccum > 75) {
      trickleAccum = 0;
      const rgb = LEAF_PALETTE[Math.floor(Math.random() * LEAF_PALETTE.length)];
      addSettledLeaf(Math.random() * width, 7.2 + Math.random() * 4.2, Math.random() < 0.55 ? 'maple' : 'park', rgb);
    }

    // 1. Draw accumulated fallen leaf bed anchored along the bottom of the page
    if (floorVisible) {
      for (const item of leafPile) {
        const [r, g, b] = item.rgb;
        const alpha = (isDark ? 0.34 : 0.38) + item.alphaBoost;
        ctx.save();
        ctx.translate(item.x, floorY - item.offsetY);
        ctx.rotate(item.rot);
        ctx.scale(1, item.squash);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
        ctx.strokeStyle = `rgba(${Math.max(0, r - 45)}, ${Math.max(0, g - 35)}, ${Math.max(0, b - 25)}, ${alpha * 0.6})`;
        ctx.lineWidth = 0.75;
        drawLeafShape(item.size, item.kind);
        ctx.restore();
      }
    }

    // 2. Falling leaves across the full viewport
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const swing = Math.sin(now * p.swingFreq + p.phase);
      const vx = p.drift + swing * p.swingAmp;
      const vy = p.vy * (0.84 + 0.28 * (1 - Math.abs(swing)));

      p.x += vx * dt;
      p.y += vy * dt;
      p.rot += (p.rotSpeed + swing * 0.006) * dt;

      if (p.x > width + 24) p.x = -20;
      else if (p.x < -24) p.x = width + 20;

      if (floorVisible && p.y >= floorY - 8) {
        addSettledLeaf(p.x, p.size, p.kind, p.rgb);
        particles[i] = makeLeaf(false, -18 - Math.random() * 45);
        continue;
      } else if (p.y > height + 24) {
        particles[i] = makeLeaf(false);
        continue;
      }

      const flip = Math.cos(now * p.flipFreq + p.flipPhase);
      const alpha = (isDark ? 0.26 : 0.28) + p.depth * 0.16;
      const [r, g, b] = p.rgb;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.max(0.24, Math.abs(flip)) * (flip < 0 ? -1 : 1));
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      ctx.strokeStyle = `rgba(${Math.max(0, r - 45)}, ${Math.max(0, g - 35)}, ${Math.max(0, b - 25)}, ${alpha * 0.55})`;
      ctx.lineWidth = 0.75;
      drawLeafShape(p.size, p.kind);
      ctx.restore();
    }
  }

  function tick(now) {
    if (currentSeason === 'off') {
      rafId = 0;
      ctx.clearRect(0, 0, width, height);
      return;
    }

    if (document.hidden || (typeof isModalOpen === 'function' && isModalOpen())) {
      lastNow = now;
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const dt = lastNow ? Math.min(2.2, (now - lastNow) / 16.667) : 1;
    lastNow = now;

    ctx.clearRect(0, 0, width, height);
    const isDark = (typeof getTheme === 'function' ? getTheme() : 'light') === 'dark';
    const floorY = docHeight - scrollY;

    if (currentSeason === 'winter') drawWinter(now, dt, isDark, floorY);
    else if (currentSeason === 'spring') drawSpring(now, dt, isDark, floorY);
    else if (currentSeason === 'summer') drawSummer(now, dt, isDark, floorY);
    else if (currentSeason === 'fall') drawFall(now, dt, isDark, floorY);

    rafId = window.requestAnimationFrame(tick);
  }

  function startOrStopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ctx.clearRect(0, 0, width, height);
    if (currentSeason !== 'off') {
      lastNow = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function setSeason(nextSeason) {
    currentSeason = SEASON_ORDER.includes(nextSeason) ? nextSeason : liveTorontoSeason;
    updateButtonUI();
    measureDocHeight();
    createScene(currentSeason, true);
    startOrStopLoop();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const idx = SEASON_ORDER.indexOf(currentSeason);
      const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length];
      setSeason(next);
    });
  }

  window.addEventListener(
    'scroll',
    () => {
      scrollY = window.scrollY || window.pageYOffset || 0;
    },
    { passive: true }
  );

  if ('ResizeObserver' in window && document.body) {
    const ro = new ResizeObserver(() => measureDocHeight());
    ro.observe(document.body);
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resize();
      createScene(currentSeason, true);
    }, 120);
  });

  reducedMotionQuery.addEventListener('change', (e) => {
    setSeason(e.matches ? 'off' : liveTorontoSeason);
  });

  resize();
  setSeason(currentSeason);

  return { setSeason, getSeason: () => currentSeason, liveTorontoSeason };
}
