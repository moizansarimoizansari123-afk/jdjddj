import {
  RUBIK_COLORS,
  isCubeletOnMove,
  type CubeAxis,
  type CubeState,
  type RubikColorKey,
  type RubikMove,
} from '../data/rubikMosaicTypes';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

function rotatePointAxis(p: Vec3, axis: CubeAxis, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === 'x') {
    return { x: p.x, y: p.y * c - p.z * s, z: p.y * s + p.z * c };
  }
  if (axis === 'y') {
    return { x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c };
  }
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c, z: p.z };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function shadeRgb(rgb: [number, number, number], factor: number, addWhite = 0): string {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor + addWhite * 255)));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor + addWhite * 255)));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor + addWhite * 255)));
  return `rgb(${r},${g},${b})`;
}

interface FaceSpec {
  key: 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz';
  normal: Vec3;
  verts: [Vec3, Vec3, Vec3, Vec3];
}

const FACE_SPECS: FaceSpec[] = [
  {
    key: 'pz',
    normal: { x: 0, y: 0, z: 1 },
    verts: [
      { x: -1, y: 1, z: 1 },
      { x: 1, y: 1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: -1, y: -1, z: 1 },
    ],
  },
  {
    key: 'nz',
    normal: { x: 0, y: 0, z: -1 },
    verts: [
      { x: 1, y: 1, z: -1 },
      { x: -1, y: 1, z: -1 },
      { x: -1, y: -1, z: -1 },
      { x: 1, y: -1, z: -1 },
    ],
  },
  {
    key: 'px',
    normal: { x: 1, y: 0, z: 0 },
    verts: [
      { x: 1, y: 1, z: 1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: -1, z: -1 },
      { x: 1, y: -1, z: 1 },
    ],
  },
  {
    key: 'nx',
    normal: { x: -1, y: 0, z: 0 },
    verts: [
      { x: -1, y: 1, z: -1 },
      { x: -1, y: 1, z: 1 },
      { x: -1, y: -1, z: 1 },
      { x: -1, y: -1, z: -1 },
    ],
  },
  {
    key: 'py',
    normal: { x: 0, y: 1, z: 0 },
    verts: [
      { x: -1, y: 1, z: -1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
    ],
  },
  {
    key: 'ny',
    normal: { x: 0, y: -1, z: 0 },
    verts: [
      { x: -1, y: -1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: 1, y: -1, z: -1 },
      { x: -1, y: -1, z: -1 },
    ],
  },
];

// Normalized overhead-left gallery key light for natural 3D tile relief
const LIGHT_LEN = Math.hypot(-0.34, 0.52, 0.78);
const LIGHT_DIR: Vec3 = {
  x: -0.34 / LIGHT_LEN,
  y: 0.52 / LIGHT_LEN,
  z: 0.78 / LIGHT_LEN,
};

function traceRoundedQuad(
  ctx: CanvasRenderingContext2D,
  pts: Array<{ x: number; y: number }>,
  radiusRatio: number
): void {
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];
    const ax = curr.x + (prev.x - curr.x) * radiusRatio;
    const ay = curr.y + (prev.y - curr.y) * radiusRatio;
    const bx = curr.x + (next.x - curr.x) * radiusRatio;
    const by = curr.y + (next.y - curr.y) * radiusRatio;
    if (i === 0) ctx.moveTo(ax, ay);
    else ctx.lineTo(ax, ay);
    ctx.quadraticCurveTo(curr.x, curr.y, bx, by);
  }
  ctx.closePath();
}

export interface DrawRubikCubeOptions {
  cx: number;
  cy: number;
  size: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  activeMove?: RubikMove | null;
  activeMoveProgress?: number;
  perspectiveDist?: number;
  lift?: number;
  drawShadow?: boolean;
  gloss?: number;
}

/**
 * Ultra-realistic N×N×N (3×3 & 6×6) Rubik's cube renderer with:
 *   - Real 3D slice rotation (outer & inner slices split cleanly revealing black ABS core!)
 *   - Sculpted pillowed glossy vinyl tiles with bevel highlights & crisp black seam gaps
 *   - Painter's-algorithm Z-depth sorting for zero visual artifacts
 */
export function drawRealisticRubikCube3D(
  ctx: CanvasRenderingContext2D,
  state: CubeState,
  opts: DrawRubikCubeOptions
): void {
  const {
    cx,
    cy,
    size,
    rotX,
    rotY,
    rotZ,
    activeMove = null,
    activeMoveProgress = 0,
    perspectiveDist = 4.4,
    lift = 0,
    drawShadow = true,
    gloss = 0.92,
  } = opts;

  const dim = state.dim;
  const cubeletSpacing = size / dim;
  const half = cubeletSpacing * (dim >= 6 ? 0.486 : 0.482);
  const centerOffset = (dim - 1) * 0.5;
  const camD = size * perspectiveDist;

  // Multi-layer studio drop shadow beneath lifted cube
  if (drawShadow) {
    const shOffsetX = 2 + lift * 16;
    const shOffsetY = 4 + lift * 24;
    const shScale = 1.0 + lift * 0.14;
    const shBlur = 6 + lift * 24;
    ctx.save();
    ctx.translate(cx + shOffsetX, cy + shOffsetY);
    ctx.shadowColor = `rgba(0, 0, 0, ${(0.56 - lift * 0.14).toFixed(3)})`;
    ctx.shadowBlur = shBlur;
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.38 - lift * 0.10).toFixed(3)})`;
    const sw = size * shScale * 0.96;
    const sh = size * shScale * 0.96;
    ctx.beginPath();
    ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, Math.max(4, size * 0.06));
    ctx.fill();
    ctx.restore();
  }

  const sliceAngle =
    activeMove && activeMoveProgress > 0
      ? activeMove.quarterTurns * (Math.PI * 0.5) * activeMoveProgress
      : 0;

  interface RenderQuad {
    depth: number;
    pts: Array<{ x: number; y: number }>;
    normal: Vec3;
    colorKey: RubikColorKey | null;
    isInternal: boolean;
  }

  const quads: RenderQuad[] = [];

  const transformVec = (v: Vec3, onSlice: boolean): Vec3 => {
    let p = v;
    if (onSlice && activeMove && sliceAngle !== 0) {
      p = rotatePointAxis(p, activeMove.axis, sliceAngle);
    }
    if (rotX !== 0) p = rotatePointAxis(p, 'x', rotX);
    if (rotY !== 0) p = rotatePointAxis(p, 'y', rotY);
    if (rotZ !== 0) p = rotatePointAxis(p, 'z', rotZ);
    return p;
  };

  const project = (p: Vec3): { x: number; y: number } => {
    const scale = camD / Math.max(size * 0.75, camD - p.z);
    return { x: cx + p.x * scale, y: cy - p.y * scale };
  };

  const cubelets = state.cubelets;
  for (let ci = 0; ci < cubelets.length; ci++) {
    const c = cubelets[ci];
    const onSlice = activeMove ? isCubeletOnMove(c, activeMove) : false;
    const cx0 = (c.ix - centerOffset) * cubeletSpacing;
    const cy0 = (c.iy - centerOffset) * cubeletSpacing;
    const cz0 = (c.iz - centerOffset) * cubeletSpacing;

    for (let fi = 0; fi < 6; fi++) {
      const spec = FACE_SPECS[fi];
      const stickerColor = c.faces[spec.key];
      const isInternal = stickerColor === null;

      if (isInternal && activeMove === null) continue;
      if (isInternal && activeMove !== null) {
        if (!onSlice) continue;
        const normMatchesAxis =
          (activeMove.axis === 'x' && Math.abs(spec.normal.x) > 0.5) ||
          (activeMove.axis === 'y' && Math.abs(spec.normal.y) > 0.5) ||
          (activeMove.axis === 'z' && Math.abs(spec.normal.z) > 0.5);
        if (!normMatchesAxis) continue;
      }

      const wNorm = transformVec(spec.normal, onSlice);
      const faceCenterLocal: Vec3 = {
        x: cx0 + spec.normal.x * half,
        y: cy0 + spec.normal.y * half,
        z: cz0 + spec.normal.z * half,
      };
      const wCenter = transformVec(faceCenterLocal, onSlice);
      const dotView =
        wNorm.x * -wCenter.x + wNorm.y * -wCenter.y + wNorm.z * (camD - wCenter.z);
      if (dotView <= 0) continue;

      const pts = spec.verts.map((lv) =>
        project(
          transformVec(
            {
              x: cx0 + lv.x * half,
              y: cy0 + lv.y * half,
              z: cz0 + lv.z * half,
            },
            onSlice
          )
        )
      );

      quads.push({
        depth: wCenter.z + (isInternal ? -0.35 : 0.25),
        pts,
        normal: wNorm,
        colorKey: stickerColor,
        isInternal,
      });
    }
  }

  quads.sort((a, b) => a.depth - b.depth);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const tileInset = dim >= 6 ? 0.085 : 0.115;

  for (let qi = 0; qi < quads.length; qi++) {
    const q = quads[qi];
    const lambert = Math.max(
      0,
      q.normal.x * LIGHT_DIR.x + q.normal.y * LIGHT_DIR.y + q.normal.z * LIGHT_DIR.z
    );

    // Rich matte-obsidian ABS plastic body
    const bodyShade = Math.round(16 + lambert * 20);
    ctx.fillStyle = q.isInternal
      ? `rgb(${Math.round(bodyShade * 0.65)},${Math.round(bodyShade * 0.65)},${Math.round(bodyShade * 0.72)})`
      : `rgb(${bodyShade},${bodyShade + 1},${bodyShade + 3})`;
    traceRoundedQuad(ctx, q.pts, 0.14);
    ctx.fill();

    if (!q.colorKey) continue;

    // Beveled glossy speedcube vinyl tile
    const def = RUBIK_COLORS[q.colorKey];
    const fcx = (q.pts[0].x + q.pts[1].x + q.pts[2].x + q.pts[3].x) * 0.25;
    const fcy = (q.pts[0].y + q.pts[1].y + q.pts[2].y + q.pts[3].y) * 0.25;
    const stickerPts = q.pts.map((p) => ({
      x: p.x + (fcx - p.x) * tileInset,
      y: p.y + (fcy - p.y) * tileInset,
    }));

    const baseFactor = 0.76 + lambert * 0.34;
    const specGlow = Math.pow(lambert, 5) * 0.18 * gloss;

    const grad = ctx.createLinearGradient(
      stickerPts[0].x,
      stickerPts[0].y,
      stickerPts[2].x,
      stickerPts[2].y
    );
    const rgb = def.rgb;
    grad.addColorStop(0, shadeRgb(rgb, Math.min(1.16, baseFactor * 1.08), specGlow + 0.03 * gloss));
    grad.addColorStop(0.50, shadeRgb(rgb, Math.min(1.08, baseFactor), specGlow * 0.35));
    grad.addColorStop(1, shadeRgb(rgb, baseFactor * 0.84, 0));

    traceRoundedQuad(ctx, stickerPts, 0.20);
    ctx.fillStyle = grad;
    ctx.fill();

    // Fine top-edge specular chamfer rim
    ctx.strokeStyle =
      q.colorKey === 'W'
        ? 'rgba(130, 126, 118, 0.30)'
        : `rgba(255, 252, 244, ${(0.20 * gloss).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.35, (size / dim) * 0.032);
    ctx.stroke();

    // Subtle crisp upper glossy sheen band on hero-size tiles
    if (cubeletSpacing >= 13 && gloss > 0.2) {
      const hx0 = stickerPts[0].x + (stickerPts[1].x - stickerPts[0].x) * 0.16;
      const hy0 = stickerPts[0].y + (stickerPts[1].y - stickerPts[0].y) * 0.16;
      const hx1 = stickerPts[0].x + (stickerPts[1].x - stickerPts[0].x) * 0.76;
      const hy1 = stickerPts[0].y + (stickerPts[1].y - stickerPts[0].y) * 0.76;
      ctx.beginPath();
      ctx.moveTo(hx0, hy0 + (fcy - hy0) * 0.18);
      ctx.lineTo(hx1, hy1 + (fcy - hy1) * 0.18);
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.24 * gloss * Math.max(0.45, lambert)).toFixed(2)})`;
      ctx.lineWidth = Math.max(0.5, cubeletSpacing * 0.055);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/**
 * Ultra-realistic straight-on flat N×N (3×3 or 6×6) Rubik's cube renderer with
 * crisp matte-black ABS plastic housing, rounded glossy beveled tiles, and subtle
 * directional top-left studio lighting!
 */
export function drawSeatedRubikCubeFlat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  stickers: ReadonlyArray<RubikColorKey>,
  gloss = 0.85,
  dim = 6
): void {
  const safeDim = dim === 3 ? 3 : 6;
  const cell = size / safeDim;
  const bodyGap = Math.max(0.45, size * 0.014);
  const stickerPad = Math.max(0.45, cell * (safeDim >= 6 ? 0.085 : 0.11));

  ctx.save();
  // Solid matte-obsidian ABS cube body with rounded corners
  ctx.fillStyle = '#111317';
  ctx.beginPath();
  ctx.roundRect(
    x + bodyGap * 0.5,
    y + bodyGap * 0.5,
    size - bodyGap,
    size - bodyGap,
    Math.max(1.5, size * 0.042)
  );
  ctx.fill();

  // Subtle dark outer frame groove around cube
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
  ctx.lineWidth = Math.max(0.45, size * 0.012);
  ctx.stroke();

  for (let r = 0; r < safeDim; r++) {
    for (let c = 0; c < safeDim; c++) {
      const key = stickers[r * safeDim + c] ?? 'W';
      const def = RUBIK_COLORS[key];
      const sx = x + c * cell + stickerPad;
      const sy = y + r * cell + stickerPad;
      const sw = Math.max(1, cell - stickerPad * 2);
      const sh = Math.max(1, cell - stickerPad * 2);
      const rad = Math.max(0.7, sw * 0.22);

      // Rich bevel gradient on every tile so straight-on cubes look tactile & real!
      const grad = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
      const rgb = hexToRgb(def.hex);
      grad.addColorStop(0, shadeRgb(rgb, 1.09, 0.035 * gloss));
      grad.addColorStop(0.52, shadeRgb(rgb, 1.0, 0));
      grad.addColorStop(1, shadeRgb(rgb, 0.83, 0));

      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, rad);
      ctx.fillStyle = grad;
      ctx.fill();

      // Delicate upper specular rim highlight
      if (sw >= 5.5 && gloss > 0.2) {
        ctx.beginPath();
        ctx.moveTo(sx + sw * 0.20, sy + sh * 0.22);
        ctx.lineTo(sx + sw * 0.74, sy + sh * 0.22);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.22 * gloss).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.4, sw * 0.09);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  }

  // Ultra-subtle outer cube top-left gloss crest catching studio light
  const edgeGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  edgeGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.12 * gloss).toFixed(2)})`);
  edgeGrad.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  edgeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.10)');
  ctx.fillStyle = edgeGrad;
  ctx.beginPath();
  ctx.roundRect(
    x + bodyGap * 0.5,
    y + bodyGap * 0.5,
    size - bodyGap,
    size - bodyGap,
    Math.max(1.5, size * 0.042)
  );
  ctx.fill();

  ctx.restore();
}
