import * as THREE from 'three';
import {
  GOAL_HALF_WIDTH,
  PITCH_HALF_LENGTH,
  PITCH_HALF_WIDTH,
} from '../../shared/physics.ts';

function configureColorTexture(tex: THREE.CanvasTexture, maxAniso: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

function configureDataTexture(tex: THREE.CanvasTexture, maxAniso: number): THREE.CanvasTexture {
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createPitchTextures(
  maxAniso: number,
  halfLength: number = PITCH_HALF_LENGTH,
  halfWidth: number = PITCH_HALF_WIDTH,
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 2048;
  const h = 1304;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base deep lush emerald turf
  ctx.fillStyle = '#1e5b2e';
  ctx.fillRect(0, 0, w, h);

  // Subtle mowed grass stripes along Z (16 stripes across pitch length)
  const stripes = 16;
  const marginX = 110;
  const marginY = 96;
  const fieldW = w - marginX * 2;
  const fieldH = h - marginY * 2;
  const stripeW = fieldW / stripes;

  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#27723b' : '#216333';
    ctx.fillRect(marginX + i * stripeW, 0, stripeW + 1, h);
  }

  // Slight darker mowed border apron outside touchlines
  ctx.fillStyle = 'rgba(10, 32, 16, 0.22)';
  ctx.fillRect(0, 0, w, marginY);
  ctx.fillRect(0, h - marginY, w, marginY);
  ctx.fillRect(0, marginY, marginX, fieldH);
  ctx.fillRect(w - marginX, marginY, marginX, fieldH);

  // Cross-mow subtle horizontal weave
  for (let j = 0; j < 10; j++) {
    if (j % 2 === 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(marginX, marginY + (j * fieldH) / 10, fieldW, fieldH / 10);
    }
  }

  // Fine grass blade noise texture
  for (let i = 0; i < 28000; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? 'rgba(120, 195, 95, 0.09)' : 'rgba(8, 30, 14, 0.12)';
    ctx.fillRect(x, y, 2, 1 + Math.random() * 2);
  }

  // Subtle turf wear in goal mouths & center spot
  const wear = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    const g = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
    g.addColorStop(0, `rgba(112, 92, 58, ${alpha})`);
    g.addColorStop(1, 'rgba(112, 92, 58, 0)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  wear(marginX + 60, h / 2, 110, 150, 0.2);
  wear(w - marginX - 60, h / 2, 110, 150, 0.2);
  wear(w / 2, h / 2, 65, 65, 0.08);

  // Convert meters to canvas pixels
  const isCompact = halfLength < 18;
  const pxPerMeterX = fieldW / (halfLength * 2);
  const pxPerMeterZ = fieldH / (halfWidth * 2);
  const toX = (mx: number) => marginX + (mx + halfLength) * pxPerMeterX;
  const toY = (mz: number) => marginY + (mz + halfWidth) * pxPerMeterZ;

  // Crisp painted lime-white turf markings
  ctx.strokeStyle = 'rgba(244, 248, 242, 0.92)';
  ctx.lineWidth = 6.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Touchlines & goal lines
  ctx.strokeRect(marginX, marginY, fieldW, fieldH);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(toX(0), marginY);
  ctx.lineTo(toX(0), h - marginY);
  ctx.stroke();

  // Center circle & spot
  const centerR = isCompact ? 2.4 : 4.6;
  ctx.beginPath();
  ctx.ellipse(toX(0), toY(0), centerR * pxPerMeterX, centerR * pxPerMeterZ, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f4f8f2';
  ctx.beginPath();
  ctx.arc(toX(0), toY(0), 9, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes, 6-yard boxes, penalty spots, and D-arcs
  const penDepth = isCompact ? 3.8 : 7.4;
  const penHalfW = isCompact ? 4.9 : 8.4;
  const sixDepth = isCompact ? 1.6 : 2.8;
  const sixHalfW = GOAL_HALF_WIDTH + (isCompact ? 0.6 : 1.4);
  const spotDist = isCompact ? 2.9 : 5.4;

  for (const side of [-1, 1]) {
    const gx = side * halfLength;
    const xInner = toX(gx - side * penDepth);
    const xGoal = toX(gx);
    const rectX = Math.min(xInner, xGoal);
    const rectW = Math.abs(xGoal - xInner);
    ctx.strokeRect(rectX, toY(-penHalfW), rectW, penHalfW * 2 * pxPerMeterZ);

    // 6-yard box
    const sxInner = toX(gx - side * sixDepth);
    const sRectX = Math.min(sxInner, xGoal);
    const sRectW = Math.abs(xGoal - sxInner);
    ctx.strokeRect(sRectX, toY(-sixHalfW), sRectW, sixHalfW * 2 * pxPerMeterZ);

    // Penalty spot
    const spotX = toX(gx - side * spotDist);
    ctx.beginPath();
    ctx.arc(spotX, toY(0), 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Penalty D-arc
    ctx.beginPath();
    const arcRadius = (isCompact ? 1.8 : 3.6) * pxPerMeterX;
    if (side === -1) {
      ctx.arc(spotX, toY(0), arcRadius, -0.96, 0.96);
    } else {
      ctx.arc(spotX, toY(0), arcRadius, Math.PI - 0.96, Math.PI + 0.96);
    }
    ctx.stroke();
  }

  // Corner arcs
  const cornerR = (isCompact ? 0.7 : 1.2) * pxPerMeterX;
  const corners: [number, number, number, number][] = [
    [marginX, marginY, 0, Math.PI / 2],
    [w - marginX, marginY, Math.PI / 2, Math.PI],
    [w - marginX, h - marginY, Math.PI, Math.PI * 1.5],
    [marginX, h - marginY, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cornerR, a0, a1);
    ctx.stroke();
  }

  const map = configureColorTexture(new THREE.CanvasTexture(canvas), maxAniso);

  // Roughness & micro-bump canvas
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 326;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, 512, 326);
  for (let i = 0; i < 16; i++) {
    rctx.fillStyle = i % 2 === 0 ? '#c4c4c4' : '#e0e0e0';
    rctx.fillRect((i * 512) / 16, 0, 512 / 16 + 1, 326);
  }
  for (let i = 0; i < 9000; i++) {
    const v = 165 + Math.floor(Math.random() * 80);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(Math.random() * 512, Math.random() * 326, 2, 2);
  }
  const roughnessMap = configureDataTexture(new THREE.CanvasTexture(roughCanvas), maxAniso);
  const bumpMap = configureDataTexture(new THREE.CanvasTexture(roughCanvas), maxAniso);

  return { map, bumpMap, roughnessMap };
}

export function createSoccerBallTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = w;
  bump.height = h;
  const bctx = bump.getContext('2d')!;

  // Crisp glossy ivory leather base
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#d8d8d8';
  bctx.fillRect(0, 0, w, h);

  // Subtle modern championship geometric panels & gold/navy accents
  const drawPanel = (cx: number, cy: number, r: number, sides: number, rot: number, color: string) => {
    ctx.beginPath();
    bctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = rot + (i / sides) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.88;
      if (i === 0) {
        ctx.moveTo(x, y);
        bctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
        bctx.lineTo(x, y);
      }
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#1b222c';
    ctx.lineWidth = 5;
    ctx.stroke();

    bctx.closePath();
    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 9;
    bctx.stroke();
  };

  // Two rows of pentagons so spin is unmistakable in flight!
  for (let i = 0; i < 6; i++) {
    const x = (i + 0.5) * (w / 6);
    drawPanel(x, h * 0.3, 62, 5, -Math.PI / 2, '#141a24');
    drawPanel(x + w / 12, h * 0.7, 62, 5, Math.PI / 2, '#141a24');
  }
  // Pole caps
  ctx.fillStyle = '#141a24';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillRect(0, h - 34, w, 34);

  // Vivid amber-gold speed accent chevrons
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 7;
  for (let i = 0; i < 6; i++) {
    const x = i * (w / 6);
    ctx.beginPath();
    ctx.moveTo(x + 25, h * 0.5);
    ctx.lineTo(x + w / 6 - 25, h * 0.5);
    ctx.stroke();
  }

  return {
    map: configureColorTexture(new THREE.CanvasTexture(canvas), maxAniso),
    bumpMap: configureDataTexture(new THREE.CanvasTexture(bump), maxAniso),
  };
}

export function createAdBoardTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e1621';
  ctx.fillRect(0, 0, 1024, 96);

  // Subtle top/bottom accent rails
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 0, 1024, 5);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(0, 91, 1024, 5);

  const panels = [
    { text: 'PITCHLINE', bg: '#101a28', accent: '#f59e0b' },
    { text: 'MATCHDAY', bg: '#1b2c44', accent: '#ffffff' },
    { text: 'ARENA LIVE', bg: '#7f1d1d', accent: '#fef3c7' },
    { text: 'FAIR PLAY', bg: '#12263a', accent: '#38bdf8' },
  ];

  const pw = 1024 / panels.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 38px "Barlow Condensed", sans-serif';

  panels.forEach((p, i) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(i * pw + 2, 5, pw - 4, 86);
    ctx.fillStyle = p.accent;
    ctx.fillText(p.text, i * pw + pw / 2, 50);
  });

  const tex = configureColorTexture(new THREE.CanvasTexture(canvas), maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(4, 1);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(4, 10, 6, 0.72)');
  g.addColorStop(0.55, 'rgba(4, 10, 6, 0.32)');
  g.addColorStop(1, 'rgba(4, 10, 6, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createJerseyNumberTexture(
  num: number,
  bgHex: string,
  stripeHex: string,
  textHex: string,
  maxAniso: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 256);

  // Athletic shoulder sash / vertical stripe
  ctx.fillStyle = stripeHex;
  ctx.fillRect(108, 0, 40, 256);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(0, 0, 256, 24);

  // Number on back & subtle front badge
  ctx.fillStyle = textHex;
  ctx.font = '800 116px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 128, 128);

  return configureColorTexture(new THREE.CanvasTexture(canvas), maxAniso);
}

export function createGoalNetTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(240, 246, 252, 0.88)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  // Diagonal diamond football mesh
  for (let i = -size; i <= size * 2; i += 32) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.moveTo(i + size, 0);
    ctx.lineTo(i, size);
  }
  ctx.stroke();

  const tex = configureColorTexture(new THREE.CanvasTexture(canvas), maxAniso);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 4);
  return tex;
}
