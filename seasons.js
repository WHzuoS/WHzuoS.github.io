// Sean Wei — whzuos.github.io
// Ambient Toronto 4-season canvas engine (America/Toronto IANA timezone)
// Coordinated two-layer architecture:
// 1. #season-canvas (z-index: 0, behind text/cards/portrait): calm full-page sky particles
// 2. #season-ground-canvas (z-index: 30, pinned to viewport bottom as you scroll, like the sticky top bar):
//    - Winter: accumulating snowbank, left sledding hill with tobogganing kids, and right snowman
//    - Spring: rising shimmering water pool, bobbing paper sailboat, mama duck & ducklings, and jumping fish
//    - Summer (B): swaying dandelion meadow, fluttering butterflies, kid flying a red kite, and bounding puppy
//    - Fall (B): accumulating leaf bed, flickering campfire with smoke curls, trotting red fox, and swirling leaf gusts

const SEASON_ORDER = ['winter', 'spring', 'summer', 'fall', 'off'];
const GROUND_HEIGHT = 76;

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
  const skyCanvas = document.getElementById('season-canvas');
  const groundCanvas = document.getElementById('season-ground-canvas');
  const horizonWrap = document.getElementById('season-horizon');
  const toggleBtn = document.getElementById('season-toggle');
  const iconEl = document.getElementById('season-icon');
  const labelEl = document.getElementById('season-label');
  if (!skyCanvas || !groundCanvas) return null;

  const skyCtx = skyCanvas.getContext('2d');
  const gCtx = groundCanvas.getContext('2d');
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
  let dpr = 1;

  // Shared seasonal state
  let particles = [];
  let ripples = [];
  let splashDrops = [];
  let snowColumns = [];
  let snowBackColumns = [];
  let sledders = [];
  let rainLevel = 18;
  let springActors = {
    boatX: 120,
    duckX: 420,
    duckDir: -1,
    fish: { active: false, timer: 40, x: 260, y: 0, vx: 1.15, vy: -3.1, dir: 1 },
  };
  let dandelionStems = [];
  let grassBlades = [];
  let butterflies = [];
  let puppy = { x: 160, dir: 1, stride: 0 };
  let leafPile = [];
  let burstLeaves = [];
  let smokePuffs = [];
  let fox = { x: 150, dir: 1, stride: 0 };
  let leafGust = { timer: 55, active: false, age: 0, x: 300 };

  let rafId = 0;
  let lastNow = 0;

  function updateButtonUI() {
    if (horizonWrap) {
      horizonWrap.hidden = currentSeason === 'off';
    }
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

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;

    skyCanvas.width = Math.max(1, Math.floor(width * dpr));
    skyCanvas.height = Math.max(1, Math.floor(height * dpr));
    skyCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    groundCanvas.width = Math.max(1, Math.floor(width * dpr));
    groundCanvas.height = Math.max(1, Math.floor(GROUND_HEIGHT * dpr));
    gCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  function drawLeafShapeOn(ctx, s, kind) {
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

  function winterHillBoost(x) {
    const hillW = Math.min(230, width * 0.33);
    if (x >= hillW || hillW <= 0) return 0;
    const u = 1 - x / hillW;
    return u * u * (3 - 2 * u) * 30; // smooth S-curve sledding hill up to +30px
  }

  function winterGroundY(x) {
    const baseFloor = GROUND_HEIGHT;
    if (snowColumns.length < 2 || width <= 0) return baseFloor - 13 - winterHillBoost(x);
    const cols = snowColumns.length - 1;
    const pos = Math.max(0, Math.min(cols, (x / width) * cols));
    const i0 = Math.floor(pos);
    const i1 = Math.min(cols, i0 + 1);
    const frac = pos - i0;
    const baseH = snowColumns[i0] * (1 - frac) + snowColumns[i1] * frac;
    return baseFloor - baseH - winterHillBoost(x);
  }

  function createScene(season, distribute = true) {
    particles = [];
    ripples = [];
    splashDrops = [];
    snowColumns = [];
    snowBackColumns = [];
    sledders = [];
    leafPile = [];
    burstLeaves = [];
    smokePuffs = [];
    dandelionStems = [];
    grassBlades = [];
    butterflies = [];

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

      const cols = 48;
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        snowColumns.push(
          11 +
          Math.sin(u * Math.PI * 2.2 + 0.4) * 3.8 +
          Math.cos(u * Math.PI * 4.6 + 1.1) * 2.0
        );
        snowBackColumns.push(
          15 +
          Math.sin(u * Math.PI * 1.9 + 2.1) * 4.2 +
          Math.cos(u * Math.PI * 3.7) * 1.8
        );
      }

      sledders = [
        { t: 0.05, speed: 0.0036, coat: '#c23b2b' },
        { t: 0.55, speed: 0.0033, coat: '#3b76b8' },
      ];
    } else if (season === 'spring') {
      rainLevel = 17;
      springActors = {
        boatX: width * 0.18,
        duckX: width * 0.72,
        duckDir: -1,
        fish: { active: false, timer: 42, x: width * 0.46, y: 0, vx: 1.15, vy: -3.05, dir: 1 },
      };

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

      const stemCount = Math.max(10, Math.min(22, Math.floor(width / 58)));
      for (let i = 0; i < stemCount; i++) {
        const slot = (i + 0.22 + Math.random() * 0.56) / stemCount;
        const isPuffball = i % 3 !== 1;
        dandelionStems.push({
          x: slot * width,
          stemH: 18 + Math.random() * 19,
          lean: (Math.random() - 0.5) * 7,
          headR: isPuffball ? 5.8 + Math.random() * 2.6 : 5.2 + Math.random() * 2.2,
          kind: isPuffball ? 'puffball' : 'bloom',
          phase: Math.random() * Math.PI * 2,
          swayFreq: 0.001 + Math.random() * 0.0007,
        });
      }

      const bladeCount = Math.max(28, Math.min(72, Math.floor(width / 18)));
      for (let i = 0; i < bladeCount; i++) {
        grassBlades.push({
          x: (i + Math.random() * 0.9) * (width / bladeCount),
          h: 7 + Math.random() * 11,
          lean: (Math.random() - 0.5) * 6,
          phase: Math.random() * Math.PI * 2,
        });
      }

      butterflies = [
        { x: width * 0.26, vx: 0.5, phase: 0.2, color: '#e28432' },
        { x: width * 0.66, vx: -0.44, phase: 2.3, color: '#d9a738' },
      ];
      puppy = { x: width * 0.22, dir: 1, stride: 0 };
    } else if (season === 'fall') {
      const count = Math.max(10, Math.min(20, Math.floor(area / 68000)));
      for (let i = 0; i < count; i++) {
        particles.push(makeLeaf(distribute));
      }

      const basePileCount = Math.max(26, Math.min(54, Math.floor(width / 22)));
      for (let i = 0; i < basePileCount; i++) {
        leafPile.push({
          x: (i / basePileCount) * width + (Math.random() - 0.5) * 26,
          offsetY: 3 + Math.random() * 11,
          size: 6.4 + Math.random() * 4.2,
          rot: (Math.random() - 0.5) * 1.4 + Math.PI * 0.5,
          squash: 0.48 + Math.random() * 0.34,
          kind: Math.random() < 0.55 ? 'maple' : 'park',
          rgb: LEAF_PALETTE[Math.floor(Math.random() * LEAF_PALETTE.length)],
          alphaBoost: 0.06 + Math.random() * 0.12,
        });
      }

      fox = { x: width * 0.22, dir: 1, stride: 0 };
      leafGust = { timer: 50, active: false, age: 0, x: width * 0.45 };
    }
  }

  function depositSnowAt(x, amount = 0.4) {
    if (snowColumns.length === 0 || width <= 0) return;
    const cols = snowColumns.length - 1;
    const idx = Math.max(0, Math.min(cols, Math.round((x / width) * cols)));
    const maxDrift = 23;
    for (let d = -2; d <= 2; d++) {
      const k = idx + d;
      if (k >= 0 && k <= cols) {
        const weight = d === 0 ? 1 : Math.abs(d) === 1 ? 0.62 : 0.28;
        snowColumns[k] = Math.min(maxDrift, snowColumns[k] + amount * weight);
      }
    }
    const bIdx = Math.max(0, Math.min(cols, cols - idx));
    snowBackColumns[bIdx] = Math.min(maxDrift + 4, snowBackColumns[bIdx] + amount * 0.38);
  }

  function addSettledLeaf(x, size, kind, rgb) {
    const maxPile = Math.max(48, Math.min(92, Math.floor(width / 13)));
    let nearby = 0;
    for (const item of leafPile) {
      if (Math.abs(item.x - x) < 26) nearby += 1;
    }
    const offsetY = Math.min(20, 3.2 + nearby * 1.25 + Math.random() * 3.6);
    leafPile.push({
      x,
      offsetY,
      size: size * 0.92,
      rot: (Math.random() - 0.5) * 1.3 + Math.PI * 0.5,
      squash: 0.46 + Math.random() * 0.34,
      kind,
      rgb,
      alphaBoost: 0.1,
    });
    if (leafPile.length > maxPile) {
      leafPile.shift();
    }
  }

  function drawWinterRidge(columns, includeHill) {
    const n = columns.length - 1;
    if (n < 1) return;
    const step = width / n;
    const yAt = (i) => {
      const x = i * step;
      return GROUND_HEIGHT - columns[i] - (includeHill ? winterHillBoost(x) : winterHillBoost(x) * 0.72);
    };
    gCtx.beginPath();
    gCtx.moveTo(0, GROUND_HEIGHT + 2);
    gCtx.lineTo(0, yAt(0));
    for (let i = 0; i < n; i++) {
      const x0 = i * step;
      const y0 = yAt(i);
      const x1 = (i + 1) * step;
      const y1 = yAt(i + 1);
      gCtx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    gCtx.lineTo(width, yAt(n));
    gCtx.lineTo(width, GROUND_HEIGHT + 2);
    gCtx.closePath();
  }

  function drawWinter(now, dt, isDark) {
    // 1. Full-page sky snowfall (#season-canvas, z-index 0)
    for (const p of particles) {
      const sway = Math.sin(now * p.swayFreq + p.phase) * p.swayAmp;
      p.x += (p.drift + sway + 0.12 * p.depth) * dt;
      p.y += p.vy * dt;

      if (p.x > width + 12) p.x = -10;
      else if (p.x < -12) p.x = width + 10;

      const hitViewportY = height - (GROUND_HEIGHT - winterGroundY(p.x)) + 2;
      if (p.y >= hitViewportY) {
        depositSnowAt(p.x, 0.36);
        p.y = -10 - Math.random() * 30;
        p.x = Math.random() * width;
      }

      const alpha = isDark ? 0.14 + p.depth * 0.3 : 0.16 + p.depth * 0.24;
      const baseRgb = isDark ? '234, 243, 255' : '120, 142, 172';

      if (p.depth > 0.7) {
        const grad = skyCtx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 1.5);
        grad.addColorStop(0, `rgba(${baseRgb}, ${alpha})`);
        grad.addColorStop(0.6, `rgba(${baseRgb}, ${alpha * 0.5})`);
        grad.addColorStop(1, `rgba(${baseRgb}, 0)`);
        skyCtx.fillStyle = grad;
        skyCtx.beginPath();
        skyCtx.arc(p.x, p.y, p.r * 1.5, 0, Math.PI * 2);
        skyCtx.fill();
      } else {
        skyCtx.fillStyle = `rgba(${baseRgb}, ${alpha})`;
        skyCtx.beginPath();
        skyCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        skyCtx.fill();
      }
    }

    // 2. Pinned bottom snowbank + sledding kids + snowman (#season-ground-canvas)
    if (snowColumns.length < 2) return;

    drawWinterRidge(snowBackColumns, false);
    gCtx.fillStyle = isDark ? 'rgba(170, 198, 236, 0.16)' : 'rgba(188, 206, 228, 0.44)';
    gCtx.fill();

    drawWinterRidge(snowColumns, true);
    const grad = gCtx.createLinearGradient(0, GROUND_HEIGHT - 55, 0, GROUND_HEIGHT);
    if (isDark) {
      grad.addColorStop(0, 'rgba(236, 244, 255, 0.44)');
      grad.addColorStop(1, 'rgba(178, 204, 236, 0.24)');
    } else {
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.97)');
      grad.addColorStop(1, 'rgba(220, 231, 244, 0.92)');
    }
    gCtx.fillStyle = grad;
    gCtx.fill();

    gCtx.strokeStyle = isDark ? 'rgba(240, 248, 255, 0.48)' : 'rgba(136, 158, 186, 0.5)';
    gCtx.lineWidth = 1.15;
    gCtx.stroke();

    // Cozy snowman on the right
    const smX = Math.min(width - 36, width * 0.85);
    const smY = winterGroundY(smX) + 2;
    const bodyFill = isDark ? '#dce7f5' : '#ffffff';
    const bodyStroke = isDark ? 'rgba(120, 145, 180, 0.65)' : 'rgba(125, 148, 178, 0.7)';
    gCtx.fillStyle = bodyFill;
    gCtx.strokeStyle = bodyStroke;
    gCtx.lineWidth = 1.05;
    for (const [dy, r] of [[-6.5, 7.8], [-17.5, 5.9], [-26.2, 4.3]]) {
      gCtx.beginPath();
      gCtx.arc(smX, smY + dy, r, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.stroke();
    }
    const armWave = Math.sin(now * 0.0024) * 1.8;
    gCtx.strokeStyle = isDark ? '#a68263' : '#6e5038';
    gCtx.lineWidth = 1.05;
    gCtx.beginPath();
    gCtx.moveTo(smX - 5, smY - 18.5);
    gCtx.lineTo(smX - 12, smY - 23 + armWave);
    gCtx.moveTo(smX + 5, smY - 18.5);
    gCtx.lineTo(smX + 12, smY - 23.5 - armWave * 0.5);
    gCtx.stroke();

    gCtx.fillStyle = '#22262e';
    gCtx.beginPath();
    gCtx.arc(smX - 1.5, smY - 27.1, 0.8, 0, Math.PI * 2);
    gCtx.arc(smX + 1.4, smY - 27.1, 0.8, 0, Math.PI * 2);
    gCtx.arc(smX, smY - 18.5, 0.75, 0, Math.PI * 2);
    gCtx.arc(smX, smY - 15.2, 0.75, 0, Math.PI * 2);
    gCtx.fill();

    gCtx.fillStyle = '#e0722e';
    gCtx.beginPath();
    gCtx.moveTo(smX, smY - 26.2);
    gCtx.lineTo(smX - 4.8, smY - 25.3);
    gCtx.lineTo(smX, smY - 24.6);
    gCtx.closePath();
    gCtx.fill();

    const scarfSway = Math.sin(now * 0.0038) * 2.2;
    gCtx.strokeStyle = '#c23b2b';
    gCtx.lineWidth = 2.1;
    gCtx.lineCap = 'round';
    gCtx.beginPath();
    gCtx.moveTo(smX - 4, smY - 22.5);
    gCtx.lineTo(smX + 4, smY - 22.5);
    gCtx.moveTo(smX + 2.2, smY - 22.5);
    gCtx.quadraticCurveTo(smX + 6.5, smY - 20.2, smX + 9.8, smY - 17.5 + scarfSway);
    gCtx.stroke();

    // Kids tobogganing down the snowy hill and walking back up
    const runW = Math.min(320, width * 0.5);
    for (const kid of sledders) {
      kid.t = (kid.t + kid.speed * dt) % 1;
      if (kid.t < 0.62) {
        const u = kid.t / 0.62;
        const eased =
          u < 0.55
            ? Math.pow(u / 0.55, 1.45) * 0.72
            : 0.72 + (1 - Math.pow(1 - (u - 0.55) / 0.45, 2)) * 0.28;
        const kx = 14 + eased * runW;
        const ky = winterGroundY(kx);
        const kyNext = winterGroundY(kx + 5);
        const slopeAngle = Math.atan2(kyNext - ky, 5);

        gCtx.save();
        gCtx.translate(kx, ky - 1.1);
        gCtx.rotate(slopeAngle);
        gCtx.strokeStyle = '#8d5b34';
        gCtx.lineWidth = 1.7;
        gCtx.beginPath();
        gCtx.moveTo(-7.5, 0);
        gCtx.lineTo(6.5, 0);
        gCtx.quadraticCurveTo(10, -0.5, 9, -3.2);
        gCtx.stroke();

        gCtx.fillStyle = kid.coat;
        gCtx.beginPath();
        gCtx.roundRect(-4.2, -8, 6.5, 7, 2.3);
        gCtx.fill();
        gCtx.fillStyle = '#f2c9a5';
        gCtx.beginPath();
        gCtx.arc(-0.5, -10.5, 2.4, 0, Math.PI * 2);
        gCtx.fill();
        gCtx.fillStyle = kid.coat;
        gCtx.beginPath();
        gCtx.arc(-0.8, -11.5, 2.4, Math.PI, 0);
        gCtx.fill();
        gCtx.fillStyle = '#ffffff';
        gCtx.beginPath();
        gCtx.arc(-2.1, -13.7, 1.05, 0, Math.PI * 2);
        gCtx.fill();
        gCtx.restore();
      } else {
        const u = 1 - (kid.t - 0.62) / 0.38;
        const kx = 14 + u * runW;
        const ky = winterGroundY(kx);
        const bob = Math.abs(Math.sin(now * 0.011 + kid.speed * 1000)) * 1.2;

        gCtx.save();
        gCtx.translate(kx, ky - bob);
        gCtx.fillStyle = kid.coat;
        gCtx.beginPath();
        gCtx.roundRect(-2.8, -10.4, 5.2, 7, 2);
        gCtx.fill();
        gCtx.strokeStyle = isDark ? '#c5cedb' : '#2d333d';
        gCtx.lineWidth = 1.3;
        const step = Math.sin(now * 0.011 + kid.speed * 800) * 1.9;
        gCtx.beginPath();
        gCtx.moveTo(-1, -3.3);
        gCtx.lineTo(-1 - step, 0);
        gCtx.moveTo(1, -3.3);
        gCtx.lineTo(1 + step, 0);
        gCtx.stroke();
        gCtx.fillStyle = '#f2c9a5';
        gCtx.beginPath();
        gCtx.arc(-0.2, -12.7, 2.3, 0, Math.PI * 2);
        gCtx.fill();

        gCtx.strokeStyle = 'rgba(140, 148, 160, 0.55)';
        gCtx.lineWidth = 0.75;
        gCtx.beginPath();
        gCtx.moveTo(2.4, -5.6);
        gCtx.lineTo(9.5, -1);
        gCtx.stroke();
        gCtx.strokeStyle = '#8d5b34';
        gCtx.lineWidth = 1.5;
        gCtx.beginPath();
        gCtx.moveTo(8.5, -1);
        gCtx.lineTo(17, -1);
        gCtx.stroke();
        gCtx.restore();
      }
    }
  }

  function drawSpring(now, dt, isDark) {
    const rgb = isDark ? '158, 202, 244' : '82, 122, 168';
    rainLevel = Math.min(28, rainLevel + 0.004 * dt);

    const poolTopBase = GROUND_HEIGHT - rainLevel;
    const waveAt = (x) =>
      Math.sin(x * 0.018 + now * 0.0024) * 1.7 +
      Math.cos(x * 0.032 - now * 0.0019) * 1.0;
    const waterGroundY = (x) => poolTopBase + waveAt(x);

    // 1. Full-page sky raindrops (#season-canvas, z-index 0)
    skyCtx.lineCap = 'round';
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const dx = (p.vx / p.vy) * p.len;
      const dy = p.len;
      const alpha = isDark ? 0.1 + p.depth * 0.16 : 0.12 + p.depth * 0.16;

      const grad = skyCtx.createLinearGradient(p.x - dx, p.y - dy, p.x, p.y);
      grad.addColorStop(0, `rgba(${rgb}, 0)`);
      grad.addColorStop(1, `rgba(${rgb}, ${alpha})`);

      skyCtx.strokeStyle = grad;
      skyCtx.lineWidth = p.thickness;
      skyCtx.beginPath();
      skyCtx.moveTo(p.x - dx, p.y - dy);
      skyCtx.lineTo(p.x, p.y);
      skyCtx.stroke();

      const hitViewportY = height - (GROUND_HEIGHT - waterGroundY(p.x));
      if (p.y >= hitViewportY) {
        rainLevel = Math.min(28, rainLevel + 0.035);
        const gy = waterGroundY(p.x);
        if (p.depth > 0.62 && ripples.length < 16 && Math.random() < 0.45) {
          ripples.push({
            x: p.x,
            y: gy + Math.random() * 3.5,
            age: 0,
            maxAge: 32,
          });
        }
        if (p.depth > 0.74 && splashDrops.length < 18 && Math.random() < 0.32) {
          for (const dir of [-1, 1]) {
            splashDrops.push({
              x: p.x,
              y: gy,
              vx: dir * (0.45 + Math.random() * 0.6),
              vy: -(1.1 + Math.random() * 0.8),
              age: 0,
            });
          }
        }
        p.y = -20 - Math.random() * 60;
        p.x = Math.random() * (width + 120) - 70;
      } else if (p.x > width + 40) {
        p.x = -20;
      }
    }

    // 2. Pinned bottom water pool + jumping fish + paper sailboat + ducks (#season-ground-canvas)
    const fish = springActors.fish;
    if (!fish.active) {
      fish.timer -= dt;
      if (fish.timer <= 0) {
        fish.active = true;
        fish.x = width * (0.22 + Math.random() * 0.56);
        fish.dir = Math.random() < 0.5 ? 1 : -1;
        fish.y = waterGroundY(fish.x) + 3;
        fish.vx = fish.dir * (1.05 + Math.random() * 0.32);
        fish.vy = -3.05;
        ripples.push({ x: fish.x, y: fish.y - 1, age: 0, maxAge: 32 });
      }
    } else {
      fish.x += fish.vx * dt;
      fish.y += fish.vy * dt;
      fish.vy += 0.125 * dt;
      const angle = Math.atan2(fish.vy, fish.vx);

      gCtx.save();
      gCtx.translate(fish.x, fish.y);
      gCtx.rotate(angle);
      gCtx.fillStyle = isDark ? '#f09c54' : '#d97a36';
      gCtx.beginPath();
      gCtx.ellipse(0, 0, 5.2, 2.4, 0, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.beginPath();
      gCtx.moveTo(-4.5, 0);
      gCtx.lineTo(-8.2, -2.6);
      gCtx.lineTo(-8.2, 2.6);
      gCtx.closePath();
      gCtx.fill();
      gCtx.restore();

      const sy = waterGroundY(fish.x);
      if (fish.vy > 0 && fish.y >= sy + 2) {
        fish.active = false;
        fish.timer = 130 + Math.random() * 125;
        ripples.push({ x: fish.x, y: sy + 1, age: 0, maxAge: 34 });
        for (const dir of [-1, 1]) {
          splashDrops.push({ x: fish.x, y: sy, vx: dir * 0.78, vy: -1.5, age: 0 });
        }
      }
    }

    // Water fill
    gCtx.beginPath();
    gCtx.moveTo(0, GROUND_HEIGHT + 2);
    const segs = 44;
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * width;
      gCtx.lineTo(x, waterGroundY(x));
    }
    gCtx.lineTo(width, GROUND_HEIGHT + 2);
    gCtx.closePath();

    const waterGrad = gCtx.createLinearGradient(0, poolTopBase - 3, 0, GROUND_HEIGHT);
    if (isDark) {
      waterGrad.addColorStop(0, 'rgba(138, 192, 245, 0.22)');
      waterGrad.addColorStop(1, 'rgba(72, 126, 188, 0.38)');
    } else {
      waterGrad.addColorStop(0, 'rgba(110, 158, 210, 0.24)');
      waterGrad.addColorStop(1, 'rgba(74, 122, 178, 0.38)');
    }
    gCtx.fillStyle = waterGrad;
    gCtx.fill();

    // Water meniscus line
    gCtx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const x = (i / segs) * width;
      const y = waterGroundY(x);
      if (i === 0) gCtx.moveTo(x, y);
      else gCtx.lineTo(x, y);
    }
    gCtx.strokeStyle = isDark ? 'rgba(186, 222, 255, 0.46)' : 'rgba(86, 134, 188, 0.48)';
    gCtx.lineWidth = 1.15;
    gCtx.stroke();

    // Origami paper boat
    springActors.boatX += 0.2 * dt;
    if (springActors.boatX > width + 28) springActors.boatX = -28;
    const bx = springActors.boatX;
    const by = waterGroundY(bx);
    const bSlope = Math.atan2(waterGroundY(bx + 6) - waterGroundY(bx - 6), 12);

    gCtx.save();
    gCtx.translate(bx, by + 0.6);
    gCtx.rotate(bSlope * 0.85);
    gCtx.fillStyle = isDark ? '#e6ecf5' : '#ffffff';
    gCtx.strokeStyle = isDark ? 'rgba(130, 165, 205, 0.75)' : 'rgba(92, 126, 166, 0.8)';
    gCtx.lineWidth = 1;
    gCtx.beginPath();
    gCtx.moveTo(-10.5, -3.3);
    gCtx.lineTo(10.5, -3.3);
    gCtx.lineTo(6.6, 1.7);
    gCtx.lineTo(-6.6, 1.7);
    gCtx.closePath();
    gCtx.fill();
    gCtx.stroke();

    gCtx.fillStyle = isDark ? '#cfd9e8' : '#eef3fa';
    gCtx.beginPath();
    gCtx.moveTo(-4.8, -3.3);
    gCtx.lineTo(0, -10);
    gCtx.lineTo(4.8, -3.3);
    gCtx.closePath();
    gCtx.fill();
    gCtx.stroke();
    gCtx.restore();

    // Mama duck + 2 ducklings
    springActors.duckX += springActors.duckDir * 0.26 * dt;
    if (springActors.duckX < -50) springActors.duckX = width + 40;
    if (springActors.duckX > width + 50) springActors.duckX = -40;

    const drawDuck = (dx, scale, isDuckling) => {
      const dy = waterGroundY(dx) + 0.9;
      gCtx.save();
      gCtx.translate(dx, dy);
      gCtx.scale(springActors.duckDir * scale, scale);
      gCtx.fillStyle = isDuckling ? '#e8bd46' : isDark ? '#d9cbb8' : '#8c6d53';
      gCtx.beginPath();
      gCtx.ellipse(0, -1.8, 6.0, 3.3, 0, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.beginPath();
      gCtx.moveTo(-4.8, -2);
      gCtx.lineTo(-8, -5);
      gCtx.lineTo(-3.4, -3.6);
      gCtx.closePath();
      gCtx.fill();
      gCtx.fillStyle = isDuckling ? '#f0c954' : '#3a6b4c';
      gCtx.beginPath();
      gCtx.arc(4.6, -6, 2.6, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.fillStyle = '#e0862b';
      gCtx.beginPath();
      gCtx.ellipse(7.4, -5.7, 1.7, 0.85, 0, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.restore();
    };

    drawDuck(springActors.duckX, 1, false);
    drawDuck(springActors.duckX - springActors.duckDir * 14, 0.58, true);
    drawDuck(springActors.duckX - springActors.duckDir * 24, 0.54, true);

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        ripples.splice(i, 1);
        continue;
      }
      const progress = r.age / r.maxAge;
      const rx = 2 + progress * 12;
      const ry = 0.7 + progress * 2.6;
      const a = (1 - progress) * (isDark ? 0.28 : 0.32);
      gCtx.strokeStyle = `rgba(${rgb}, ${a})`;
      gCtx.lineWidth = 0.95;
      gCtx.beginPath();
      gCtx.ellipse(r.x, r.y, rx, ry, 0, 0, Math.PI * 2);
      gCtx.stroke();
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
      gCtx.fillStyle = `rgba(${rgb}, ${isDark ? 0.34 : 0.36})`;
      gCtx.beginPath();
      gCtx.arc(d.x, d.y, 1.0, 0, Math.PI * 2);
      gCtx.fill();
    }
  }

  function drawSummer(now, dt, isDark) {
    const strokeRgb = isDark ? '242, 234, 214' : '126, 112, 90';
    const haloRgb = isDark ? '250, 240, 210' : '196, 162, 98';

    const puffballTips = [];
    for (const st of dandelionStems) {
      const sway = Math.sin(now * st.swayFreq + st.phase) * 4.0;
      const tipX = st.x + st.lean + sway;
      const tipViewportY = height - st.stemH;
      if (st.kind === 'puffball') {
        puffballTips.push({ x: tipX, y: tipViewportY - st.headR * 0.5 });
      }
    }

    // 1. Floating dandelion parachute seeds across the full page (#season-canvas, z-index 0)
    for (const p of particles) {
      const bob = Math.sin(now * p.freq + p.phase);
      const vx = p.vx + bob * 0.16;
      const vy = p.vy + Math.cos(now * p.freq * 0.82 + p.phase) * 0.13;
      p.x += vx * dt;
      p.y += vy * dt;

      if (p.x > width + 22 || p.y < -24) {
        if (puffballTips.length > 0 && Math.random() < 0.68) {
          const src = puffballTips[Math.floor(Math.random() * puffballTips.length)];
          p.x = src.x + (Math.random() - 0.5) * 6;
          p.y = src.y;
        } else if (p.x > width + 22) {
          p.x = -20;
          p.y = Math.random() * height;
        } else {
          p.y = height - 22;
          p.x = Math.random() * width;
        }
      } else if (p.y > height + 24) {
        p.y = -20;
      }

      const alpha = (isDark ? 0.28 : 0.32) + p.depth * 0.18;
      const tilt = vx * 0.3 + bob * 0.15;
      const s = p.size;

      skyCtx.save();
      skyCtx.translate(p.x, p.y);
      skyCtx.rotate(tilt);

      const g = skyCtx.createRadialGradient(0, -s * 0.55, 0, 0, -s * 0.55, s * 0.92);
      g.addColorStop(0, `rgba(${haloRgb}, ${alpha * 0.28})`);
      g.addColorStop(1, `rgba(${haloRgb}, 0)`);
      skyCtx.fillStyle = g;
      skyCtx.beginPath();
      skyCtx.arc(0, -s * 0.55, s * 0.92, 0, Math.PI * 2);
      skyCtx.fill();

      skyCtx.strokeStyle = `rgba(${strokeRgb}, ${alpha})`;
      skyCtx.lineWidth = 0.85;
      skyCtx.beginPath();
      skyCtx.moveTo(0, s * 0.55);
      skyCtx.lineTo(0, -s * 0.32);
      skyCtx.stroke();

      skyCtx.fillStyle = `rgba(${strokeRgb}, ${Math.min(0.8, alpha + 0.14)})`;
      skyCtx.beginPath();
      skyCtx.ellipse(0, s * 0.62, 0.95, 1.95, 0, 0, Math.PI * 2);
      skyCtx.fill();

      skyCtx.lineWidth = 0.65;
      const rays = 7;
      for (let k = 0; k < rays; k++) {
        const spread = -Math.PI * 0.5 + (k - (rays - 1) / 2) * 0.24;
        const rx = Math.cos(spread) * s * 0.8;
        const ry = -s * 0.32 + Math.sin(spread) * s * 0.7;
        skyCtx.beginPath();
        skyCtx.moveTo(0, -s * 0.32);
        skyCtx.quadraticCurveTo(rx * 0.45, ry - 1.2, rx, ry);
        skyCtx.stroke();
      }

      skyCtx.restore();
    }

    // 2. Pinned bottom Summer B Park Day vignette (#season-ground-canvas)
    const floorY = GROUND_HEIGHT;
    const stemColor = isDark ? 'rgba(130, 162, 102, 0.48)' : 'rgba(104, 134, 78, 0.54)';
    const grassColor = isDark ? 'rgba(120, 152, 92, 0.34)' : 'rgba(108, 138, 80, 0.38)';

    gCtx.strokeStyle = grassColor;
    gCtx.lineWidth = 1.05;
    gCtx.lineCap = 'round';
    for (const b of grassBlades) {
      const sway = Math.sin(now * 0.0014 + b.phase) * 2.0;
      gCtx.beginPath();
      gCtx.moveTo(b.x, floorY);
      gCtx.quadraticCurveTo(b.x + b.lean * 0.4, floorY - b.h * 0.55, b.x + b.lean + sway, floorY - b.h);
      gCtx.stroke();
    }

    for (const st of dandelionStems) {
      const sway = Math.sin(now * st.swayFreq + st.phase) * 4.0;
      const tipX = st.x + st.lean + sway;
      const tipY = floorY - st.stemH;

      gCtx.strokeStyle = stemColor;
      gCtx.lineWidth = 1.3;
      gCtx.beginPath();
      gCtx.moveTo(st.x, floorY);
      gCtx.quadraticCurveTo(st.x + st.lean * 0.35 + sway * 0.35, floorY - st.stemH * 0.52, tipX, tipY);
      gCtx.stroke();

      gCtx.fillStyle = stemColor;
      gCtx.beginPath();
      gCtx.ellipse(tipX, tipY + 1.1, 2.0, 1.5, 0, 0, Math.PI * 2);
      gCtx.fill();

      if (st.kind === 'bloom') {
        const r = st.headR;
        const petals = 14;
        for (let k = 0; k < petals; k++) {
          const ang = (k / petals) * Math.PI * 2;
          gCtx.save();
          gCtx.translate(tipX, tipY - 1.4);
          gCtx.rotate(ang);
          gCtx.fillStyle =
            k % 2 === 0
              ? isDark
                ? 'rgba(244, 194, 66, 0.75)'
                : 'rgba(230, 172, 40, 0.8)'
              : isDark
                ? 'rgba(252, 214, 94, 0.66)'
                : 'rgba(242, 192, 62, 0.74)';
          gCtx.beginPath();
          gCtx.ellipse(0, -r * 0.52, r * 0.2, r * 0.55, 0, 0, Math.PI * 2);
          gCtx.fill();
          gCtx.restore();
        }
        gCtx.fillStyle = isDark ? 'rgba(218, 152, 32, 0.88)' : 'rgba(204, 140, 24, 0.9)';
        gCtx.beginPath();
        gCtx.arc(tipX, tipY - 1.4, r * 0.34, 0, Math.PI * 2);
        gCtx.fill();
      } else {
        const r = st.headR;
        const halo = gCtx.createRadialGradient(tipX, tipY - 1.8, 0, tipX, tipY - 1.8, r * 1.25);
        halo.addColorStop(0, isDark ? 'rgba(246, 240, 224, 0.36)' : 'rgba(186, 172, 144, 0.32)');
        halo.addColorStop(0.75, isDark ? 'rgba(246, 240, 224, 0.18)' : 'rgba(150, 136, 112, 0.18)');
        halo.addColorStop(1, 'rgba(246, 240, 224, 0)');
        gCtx.fillStyle = halo;
        gCtx.beginPath();
        gCtx.arc(tipX, tipY - 1.8, r * 1.25, 0, Math.PI * 2);
        gCtx.fill();

        gCtx.strokeStyle = isDark ? 'rgba(242, 236, 218, 0.5)' : 'rgba(128, 114, 92, 0.48)';
        gCtx.lineWidth = 0.65;
        const spokes = 12;
        for (let k = 0; k < spokes; k++) {
          const ang = (k / spokes) * Math.PI * 2;
          const sx = tipX + Math.cos(ang) * r * 0.95;
          const sy = tipY - 1.8 + Math.sin(ang) * r * 0.95;
          gCtx.beginPath();
          gCtx.moveTo(tipX, tipY - 1.8);
          gCtx.lineTo(sx, sy);
          gCtx.stroke();

          gCtx.fillStyle = isDark ? 'rgba(248, 244, 230, 0.64)' : 'rgba(136, 122, 98, 0.56)';
          gCtx.beginPath();
          gCtx.arc(sx, sy, 0.8, 0, Math.PI * 2);
          gCtx.fill();
        }

        gCtx.fillStyle = isDark ? 'rgba(188, 176, 148, 0.68)' : 'rgba(124, 112, 88, 0.64)';
        gCtx.beginPath();
        gCtx.arc(tipX, tipY - 1.8, 1.6, 0, Math.PI * 2);
        gCtx.fill();
      }
    }

    // Fluttering butterflies
    for (const b of butterflies) {
      b.x += b.vx * dt;
      if (b.x > width + 22) b.x = -20;
      if (b.x < -22) b.x = width + 20;
      const by = floorY - 30 + Math.sin(now * 0.0026 + b.phase) * 7;
      const flap = 0.25 + 0.75 * Math.abs(Math.sin(now * 0.013 + b.phase));

      gCtx.save();
      gCtx.translate(b.x, by);
      gCtx.scale(b.vx >= 0 ? 1 : -1, 1);
      gCtx.fillStyle = b.color;
      gCtx.globalAlpha = 0.8;
      gCtx.save();
      gCtx.scale(1, flap);
      gCtx.beginPath();
      gCtx.ellipse(-1.4, -3.2, 3.9, 2.9, -0.35, 0, Math.PI * 2);
      gCtx.ellipse(-2.3, 2.0, 2.8, 2.1, 0.35, 0, Math.PI * 2);
      gCtx.fill();
      gCtx.restore();
      gCtx.globalAlpha = 1;
      gCtx.restore();
    }

    // Kid flying a swaying red diamond kite
    const kx = Math.min(width - 72, width * 0.76);
    gCtx.save();
    gCtx.translate(kx, floorY);
    gCtx.fillStyle = '#3b76b8';
    gCtx.beginPath();
    gCtx.roundRect(-2.6, -13.2, 5.2, 8, 2);
    gCtx.fill();
    gCtx.strokeStyle = isDark ? '#c5cedb' : '#2d333d';
    gCtx.lineWidth = 1.35;
    gCtx.beginPath();
    gCtx.moveTo(-1.1, -5.2);
    gCtx.lineTo(-1.7, 0);
    gCtx.moveTo(1.1, -5.2);
    gCtx.lineTo(1.7, 0);
    gCtx.stroke();
    gCtx.fillStyle = '#f2c9a5';
    gCtx.beginPath();
    gCtx.arc(0, -15.8, 2.4, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.restore();

    const kiteX = Math.min(width - 16, kx + 38 + Math.sin(now * 0.0017) * 7.5);
    const kiteY = floorY - 49 + Math.cos(now * 0.0021) * 4.0;
    gCtx.strokeStyle = isDark ? 'rgba(220, 225, 235, 0.38)' : 'rgba(90, 90, 90, 0.36)';
    gCtx.lineWidth = 0.8;
    gCtx.beginPath();
    gCtx.moveTo(kx + 2, floorY - 10.5);
    gCtx.quadraticCurveTo(kx + 22, floorY - 24, kiteX, kiteY + 6.5);
    gCtx.stroke();

    gCtx.save();
    gCtx.translate(kiteX, kiteY);
    gCtx.rotate(0.2 + Math.sin(now * 0.002) * 0.12);
    gCtx.fillStyle = '#c23b2b';
    gCtx.beginPath();
    gCtx.moveTo(0, -6.8);
    gCtx.lineTo(4.9, 0);
    gCtx.lineTo(0, 6.8);
    gCtx.lineTo(-4.9, 0);
    gCtx.closePath();
    gCtx.fill();
    gCtx.strokeStyle = '#e2a832';
    gCtx.lineWidth = 1.05;
    gCtx.beginPath();
    gCtx.moveTo(0, 6.8);
    gCtx.quadraticCurveTo(
      3.8 + Math.sin(now * 0.006) * 3.5,
      11.8,
      -1.8 + Math.cos(now * 0.006) * 3.5,
      16.8
    );
    gCtx.stroke();
    gCtx.restore();

    // Bounding golden puppy
    const maxPupX = Math.max(80, kx - 34);
    puppy.x += puppy.dir * 0.76 * dt;
    puppy.stride += 0.13 * dt;
    if (puppy.x > maxPupX) puppy.dir = -1;
    if (puppy.x < 30) puppy.dir = 1;
    const bounce = Math.abs(Math.sin(puppy.stride)) * 2.8;

    gCtx.save();
    gCtx.translate(puppy.x, floorY - 1.5 - bounce);
    gCtx.scale(puppy.dir, 1);
    gCtx.fillStyle = isDark ? '#d9a35f' : '#b87d3b';
    gCtx.beginPath();
    gCtx.roundRect(-5.6, -7.6, 10.4, 4.9, 2.4);
    gCtx.fill();
    gCtx.beginPath();
    gCtx.arc(5.8, -8.1, 3.0, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.fillStyle = isDark ? '#a87438' : '#855320';
    gCtx.beginPath();
    gCtx.ellipse(4.9, -7.8, 1.2, 2.2, 0.3, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.strokeStyle = isDark ? '#d9a35f' : '#b87d3b';
    gCtx.lineWidth = 1.45;
    const leg = Math.sin(puppy.stride) * 2.2;
    gCtx.beginPath();
    gCtx.moveTo(-3.8, -2.8);
    gCtx.lineTo(-3.8 - leg, 0);
    gCtx.moveTo(3, -2.8);
    gCtx.lineTo(3 + leg, 0);
    gCtx.moveTo(-5.2, -6.6);
    gCtx.lineTo(-8.5, -9.8 + Math.sin(now * 0.02) * 1.6);
    gCtx.stroke();
    gCtx.restore();
  }

  function drawFall(now, dt, isDark) {
    // 1. Full-page falling leaves (#season-canvas, z-index 0)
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

      if (p.y >= height - 8) {
        addSettledLeaf(p.x, p.size, p.kind, p.rgb);
        particles[i] = makeLeaf(false, -18 - Math.random() * 45);
        continue;
      }

      const flip = Math.cos(now * p.flipFreq + p.flipPhase);
      const alpha = (isDark ? 0.26 : 0.28) + p.depth * 0.16;
      const [r, g, b] = p.rgb;

      skyCtx.save();
      skyCtx.translate(p.x, p.y);
      skyCtx.rotate(p.rot);
      skyCtx.scale(1, Math.max(0.24, Math.abs(flip)) * (flip < 0 ? -1 : 1));
      skyCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      skyCtx.strokeStyle = `rgba(${Math.max(0, r - 45)}, ${Math.max(0, g - 35)}, ${Math.max(0, b - 25)}, ${alpha * 0.55})`;
      skyCtx.lineWidth = 0.75;
      drawLeafShapeOn(skyCtx, p.size, p.kind);
      skyCtx.restore();
    }

    // 2. Pinned bottom Fall B Campfire & Red Fox vignette (#season-ground-canvas)
    const floorY = GROUND_HEIGHT;

    for (const item of leafPile) {
      const [r, g, b] = item.rgb;
      const alpha = (isDark ? 0.38 : 0.42) + item.alphaBoost;
      gCtx.save();
      gCtx.translate(item.x, floorY - item.offsetY);
      gCtx.rotate(item.rot);
      gCtx.scale(1, item.squash);
      gCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
      gCtx.strokeStyle = `rgba(${Math.max(0, r - 45)}, ${Math.max(0, g - 35)}, ${Math.max(0, b - 25)}, ${alpha * 0.6})`;
      gCtx.lineWidth = 0.75;
      drawLeafShapeOn(gCtx, item.size, item.kind);
      gCtx.restore();
    }

    // Cozy flickering campfire + gentle smoke curls
    const fireX = Math.min(width - 40, width * 0.82);
    if (Math.random() < 0.14 && smokePuffs.length < 14) {
      smokePuffs.push({
        x: fireX + (Math.random() - 0.5) * 3,
        y: floorY - 18,
        r: 2.0,
        age: 0,
      });
    }
    for (let i = smokePuffs.length - 1; i >= 0; i--) {
      const s = smokePuffs[i];
      s.age += dt;
      s.y -= 0.32 * dt;
      s.x += Math.sin(now * 0.002 + s.age * 0.08) * 0.22 * dt;
      s.r += 0.04 * dt;
      if (s.age > 72 || s.y < 6) {
        smokePuffs.splice(i, 1);
        continue;
      }
      const a = (1 - s.age / 72) * (isDark ? 0.2 : 0.18);
      gCtx.fillStyle = isDark ? `rgba(210, 216, 226, ${a})` : `rgba(120, 120, 120, ${a})`;
      gCtx.beginPath();
      gCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      gCtx.fill();
    }

    const fg = gCtx.createRadialGradient(fireX, floorY - 10, 0, fireX, floorY - 10, 24);
    fg.addColorStop(0, isDark ? 'rgba(245, 158, 52, 0.34)' : 'rgba(235, 142, 42, 0.24)');
    fg.addColorStop(1, 'rgba(245, 158, 52, 0)');
    gCtx.fillStyle = fg;
    gCtx.beginPath();
    gCtx.arc(fireX, floorY - 10, 24, 0, Math.PI * 2);
    gCtx.fill();

    gCtx.strokeStyle = '#6e472b';
    gCtx.lineWidth = 2.3;
    gCtx.lineCap = 'round';
    gCtx.beginPath();
    gCtx.moveTo(fireX - 6.8, floorY - 2);
    gCtx.lineTo(fireX + 6.8, floorY - 5.2);
    gCtx.moveTo(fireX + 6.8, floorY - 2);
    gCtx.lineTo(fireX - 6.8, floorY - 5.2);
    gCtx.stroke();

    const flk = Math.sin(now * 0.015) * 1.8;
    gCtx.fillStyle = '#e05a2b';
    gCtx.beginPath();
    gCtx.moveTo(fireX - 4.8, floorY - 5);
    gCtx.quadraticCurveTo(fireX - 3.8, floorY - 14.5, fireX + flk * 0.5, floorY - 17.5 - Math.abs(flk));
    gCtx.quadraticCurveTo(fireX + 3.8, floorY - 14.5, fireX + 4.8, floorY - 5);
    gCtx.closePath();
    gCtx.fill();

    gCtx.fillStyle = '#f5be42';
    gCtx.beginPath();
    gCtx.moveTo(fireX - 2.4, floorY - 5);
    gCtx.quadraticCurveTo(fireX, floorY - 12.5, fireX - flk * 0.3, floorY - 13);
    gCtx.quadraticCurveTo(fireX + 2.4, floorY - 9.8, fireX + 2.4, floorY - 5);
    gCtx.closePath();
    gCtx.fill();

    // Trotting red fox
    const maxFoxX = Math.max(85, fireX - 36);
    fox.x += fox.dir * 0.66 * dt;
    fox.stride += 0.115 * dt;
    if (fox.x > maxFoxX) fox.dir = -1;
    if (fox.x < 32) fox.dir = 1;
    const fb = Math.abs(Math.sin(fox.stride)) * 1.6;

    gCtx.save();
    gCtx.translate(fox.x, floorY - 1.5 - fb);
    gCtx.scale(fox.dir, 1);
    gCtx.fillStyle = '#c95628';
    gCtx.beginPath();
    gCtx.ellipse(-8.2, -6.2, 5.0, 2.2, -0.25, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.fillStyle = '#faf6ee';
    gCtx.beginPath();
    gCtx.arc(-12, -7.1, 1.7, 0, Math.PI * 2);
    gCtx.fill();
    gCtx.fillStyle = '#d45e2c';
    gCtx.beginPath();
    gCtx.roundRect(-5.2, -7.9, 11, 4.6, 2.1);
    gCtx.fill();
    gCtx.beginPath();
    gCtx.moveTo(4.8, -10.1);
    gCtx.lineTo(10.4, -7.3);
    gCtx.lineTo(5.2, -5.6);
    gCtx.closePath();
    gCtx.fill();
    gCtx.beginPath();
    gCtx.moveTo(4.6, -9.6);
    gCtx.lineTo(5.6, -12.7);
    gCtx.lineTo(7, -9.2);
    gCtx.closePath();
    gCtx.fill();
    gCtx.strokeStyle = isDark ? '#54382a' : '#36231a';
    gCtx.lineWidth = 1.25;
    const fleg = Math.sin(fox.stride) * 2.1;
    gCtx.beginPath();
    gCtx.moveTo(-3.6, -3.3);
    gCtx.lineTo(-3.6 - fleg, 0);
    gCtx.moveTo(3.6, -3.3);
    gCtx.lineTo(3.6 + fleg, 0);
    gCtx.stroke();
    gCtx.restore();

    // Swirling autumn leaf gust
    if (!leafGust.active) {
      leafGust.timer -= dt;
      if (leafGust.timer <= 0) {
        leafGust.active = true;
        leafGust.age = 0;
        leafGust.x = 40 + Math.random() * Math.max(80, fireX - 90);
        for (let k = 0; k < 8; k++) {
          burstLeaves.push({
            x: leafGust.x + (Math.random() - 0.5) * 16,
            y: floorY - 5,
            vx: 0.65 + Math.random() * 1.2,
            vy: -1.25 - Math.random() * 1.35,
            rot: Math.random() * Math.PI * 2,
            size: 4.2 + Math.random() * 2.2,
            kind: k % 2 === 0 ? 'maple' : 'park',
            age: 0,
            rgb: LEAF_PALETTE[k % LEAF_PALETTE.length],
          });
        }
      }
    } else {
      leafGust.age += dt;
      if (leafGust.age > 45) {
        leafGust.active = false;
        leafGust.timer = 130 + Math.random() * 90;
      }
    }

    for (let i = burstLeaves.length - 1; i >= 0; i--) {
      const b = burstLeaves[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 0.068 * dt;
      b.rot += 0.07 * dt;
      b.age += dt;
      if (b.age > 56 || b.y > floorY - 2) {
        burstLeaves.splice(i, 1);
        continue;
      }
      const [r, g, bl] = b.rgb;
      const a = Math.max(0, 0.74 - b.age * 0.012);
      gCtx.save();
      gCtx.translate(b.x, b.y);
      gCtx.rotate(b.rot);
      gCtx.fillStyle = `rgba(${r}, ${g}, ${bl}, ${a})`;
      gCtx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${a * 0.5})`;
      gCtx.lineWidth = 0.65;
      drawLeafShapeOn(gCtx, b.size, b.kind);
      gCtx.restore();
    }
  }

  function tick(now) {
    if (currentSeason === 'off') {
      rafId = 0;
      skyCtx.clearRect(0, 0, width, height);
      gCtx.clearRect(0, 0, width, GROUND_HEIGHT);
      return;
    }

    if (document.hidden || (typeof isModalOpen === 'function' && isModalOpen())) {
      lastNow = now;
      rafId = window.requestAnimationFrame(tick);
      return;
    }

    const dt = lastNow ? Math.min(2.2, (now - lastNow) / 16.667) : 1;
    lastNow = now;

    skyCtx.clearRect(0, 0, width, height);
    gCtx.clearRect(0, 0, width, GROUND_HEIGHT);
    const isDark = (typeof getTheme === 'function' ? getTheme() : 'light') === 'dark';

    if (currentSeason === 'winter') drawWinter(now, dt, isDark);
    else if (currentSeason === 'spring') drawSpring(now, dt, isDark);
    else if (currentSeason === 'summer') drawSummer(now, dt, isDark);
    else if (currentSeason === 'fall') drawFall(now, dt, isDark);

    rafId = window.requestAnimationFrame(tick);
  }

  function startOrStopLoop() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    skyCtx.clearRect(0, 0, width, height);
    gCtx.clearRect(0, 0, width, GROUND_HEIGHT);
    if (currentSeason !== 'off') {
      lastNow = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  }

  function setSeason(nextSeason) {
    currentSeason = SEASON_ORDER.includes(nextSeason) ? nextSeason : liveTorontoSeason;
    updateButtonUI();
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
