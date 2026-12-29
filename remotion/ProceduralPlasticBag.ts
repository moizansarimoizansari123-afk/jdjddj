/**
 * Procedural hyper-realistic transparent plastic slider ziplock bag generator & zipper animator.
 * Models organic polyethylene crinkle folds, curved glossy softbox reflections, heat-sealed
 * translucent side/bottom borders, and a live left->right sliding ribbed clasp that visibly
 * splits the sealed track open into a parted 3D mouth cavity.
 */

export interface ProceduralPlasticBagLayers {
  /** Rear translucent frosted polyethylene sheet + heat-seal backing (drawn BEHIND pieces inside bag) */
  backCanvas: HTMLCanvasElement;
  /** Front clear crinkled plastic film + glossy softbox sheen + side/bottom heat seams (drawn IN FRONT of pieces) */
  frontCanvas: HTMLCanvasElement;
  /** Organic clip path boundary of the interior pouch in logical (0..width, 0..height) space */
  clipPathFn: (ctx: CanvasRenderingContext2D) => void;
  width: number;
  height: number;
  /** Exact interior bounds of the pouch below the zipper track */
  innerLeft: number;
  innerRight: number;
  innerTop: number;
  innerBottom: number;
  /** Zipper track top Y coordinate */
  trackY: number;
}

function hash2(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x: number, y: number): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    val += amp * valueNoise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.48;
  }
  return val;
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

/**
 * Generates front & back separated transparent plastic pouch canvases matching the user's
 * slider ziplock bag references. Uses organic edge wobble + smooth fBM crinkle normals.
 */
export function createPlasticBagLayers(
  width = 304,
  height = 382,
  dpr = 2
): ProceduralPlasticBagLayers {
  const pw = Math.round(width * dpr);
  const ph = Math.round(height * dpr);

  const trackY = 20;
  const sideMargin = 14;
  const bottomMargin = 14;
  const innerLeft = sideMargin;
  const innerRight = width - sideMargin;
  const innerTop = trackY + 6;
  const innerBottom = height - bottomMargin;
  const seamW = 9;

  // Subtle organic plastic silhouette bulge (pouch bows slightly where pieces fill lower belly)
  const getEdgeBounds = (yLogical: number): { left: number; right: number } => {
    const v = Math.max(0, Math.min(1, (yLogical - trackY) / Math.max(1, innerBottom - trackY)));
    const bulge = Math.sin(v * Math.PI * 0.92) * 4.5 + Math.sin(v * 6.4) * 1.4;
    const rippleR = Math.sin(v * 5.3 + 1.1) * 1.5;
    return {
      left: sideMargin - bulge,
      right: width - sideMargin + bulge + rippleR,
    };
  };

  const getBottomY = (xLogical: number): number => {
    const u = Math.max(0, Math.min(1, (xLogical - sideMargin) / Math.max(1, width - sideMargin * 2)));
    return innerBottom + Math.sin(u * Math.PI) * 3.8 + Math.sin(u * 9.5) * 0.8;
  };

  const clipPathFn = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    const steps = 28;
    const topL = getEdgeBounds(trackY + 2).left + 4;
    const topR = getEdgeBounds(trackY + 2).right - 4;
    ctx.moveTo(topL, trackY + 2);
    ctx.lineTo(topR, trackY + 2);
    for (let i = 1; i <= steps; i++) {
      const y = trackY + 2 + ((innerBottom - trackY) * i) / steps;
      ctx.lineTo(getEdgeBounds(y).right - 3.5, y);
    }
    for (let i = steps; i >= 0; i--) {
      const x = innerLeft + ((innerRight - innerLeft) * i) / steps;
      ctx.lineTo(x, getBottomY(x) - 2.5);
    }
    for (let i = steps; i >= 0; i--) {
      const y = trackY + 2 + ((innerBottom - trackY) * i) / steps;
      ctx.lineTo(getEdgeBounds(y).left + 3.5, y);
    }
    ctx.closePath();
  };

  const backCanvas = document.createElement('canvas');
  backCanvas.width = pw;
  backCanvas.height = ph;
  const bCtx = backCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(pw, ph);

  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = pw;
  frontCanvas.height = ph;
  const fCtx = frontCanvas.getContext('2d')!;
  const fImg = fCtx.createImageData(pw, ph);

  // Heightfield crinkle function for crisp plastic fold slopes & specular sheen
  const crinkleHeight = (u: number, v: number): number => {
    // Diagonal tension wrinkles emanating from corners & filled mid-belly
    const d1 = Math.sin((u * 1.1 + v * 0.72) * 9.5 + fbm2D(u * 2.5, v * 2.5) * 3.1) * 0.35;
    const d2 = Math.sin((u * -0.8 + v * 1.15) * 8.2 + fbm2D(u * 3.1 + 4.1, v * 2.9) * 2.7) * 0.25;
    const base = fbm2D(u * 3.6 + 1.2, v * 3.8 + 0.6) * 0.65;
    const broadPuff = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.42;
    return base + d1 * 0.22 + d2 * 0.16 + broadPuff;
  };

  const eps = 0.012;

  for (let py = 0; py < ph; py++) {
    const yl = py / dpr;
    if (yl < trackY - 1 || yl > height - 4) continue;
    const { left, right } = getEdgeBounds(yl);

    for (let px = 0; px < pw; px++) {
      const xl = px / dpr;
      const bBottom = getBottomY(xl);
      if (xl < left - 1 || xl > right + 1 || yl > bBottom + 1) continue;

      const idx = (py * pw + px) * 4;
      const distL = xl - left;
      const distR = right - xl;
      const distB = bBottom - yl;
      const distT = yl - trackY;

      // Soft anti-aliased outer film edge
      const edgeMin = Math.min(distL, distR, distB, distT + 1);
      const aa = Math.max(0, Math.min(1, edgeMin / 1.2));
      if (aa <= 0.005) continue;

      const u = Math.max(0, Math.min(1, (xl - left) / Math.max(1, right - left)));
      const v = Math.max(0, Math.min(1, (yl - trackY) / Math.max(1, bBottom - trackY)));

      const inSideSeam = distL < seamW || distR < seamW;
      const inBottomSeam = distB < seamW * 0.92;
      const isSeam = inSideSeam || inBottomSeam;

      // --- 1. BACK FROSTED CLEAR POLYETHYLENE LAYER ---
      const backH = fbm2D(u * 3.0 + 9.2, v * 3.2 + 2.4);
      const backShade = 224 + (backH - 0.5) * 34;
      const backAlpha = isSeam ? 0.42 : 0.20 + (1 - v) * 0.07;
      bImg.data[idx] = clampByte(backShade * 0.97);
      bImg.data[idx + 1] = clampByte(backShade * 0.99);
      bImg.data[idx + 2] = clampByte(Math.min(255, backShade * 1.03));
      bImg.data[idx + 3] = clampByte(backAlpha * aa * 255);

      // --- 2. FRONT CRYSTAL-CLEAR CRINKLED PLASTIC FILM ---
      const h0 = crinkleHeight(u, v);
      const hx = crinkleHeight(u + eps, v);
      const hy = crinkleHeight(u, v + eps);
      const nx = -(hx - h0) / eps;
      const ny = -(hy - h0) / eps;
      const nz = 1.0;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      const nnx = nx / nLen;
      const nny = ny / nLen;
      const nnz = nz / nLen;

      // Overhead 3200K warm studio softbox light + grazing rim light
      const dot1 = Math.max(0, nnx * -0.42 + nny * -0.58 + nnz * 0.70);
      const spec1 = Math.pow(dot1, 14);
      const dot2 = Math.max(0, nnx * 0.52 + nny * -0.34 + nnz * 0.78);
      const spec2 = Math.pow(dot2, 18);

      // Crisp curved glossy vertical edge reflections (iconic real plastic pouch cue!)
      const leftGloss = Math.exp(-Math.pow((u - 0.075) / 0.042, 2)) * (0.45 + 0.22 * Math.sin(v * 7.0));
      const rightGloss = Math.exp(-Math.pow((u - 0.925) / 0.045, 2)) * (0.36 + 0.20 * Math.cos(v * 6.5));
      const diagStreak = Math.exp(-Math.pow((u * 0.92 + v * 0.45 - 0.46) / 0.055, 2)) * 0.34;
      const diagStreak2 = Math.exp(-Math.pow((u * -0.78 + v * 0.62 - 0.14) / 0.068, 2)) * 0.24;

      // Soft realistic wrinkle crease shading (keeps upper clear window clean & airy!)
      const valleyDark = Math.max(0, 0.44 - (nnx * -0.35 + nny * -0.45 + nnz * 0.82)) * 1.65;

      // Fine glossy frosted heat-seal crimp lines along side/bottom seams
      let seamFrost = 0;
      let seamEdgeLine = 0;
      if (isSeam) {
        const edgeDist = Math.min(distL, distR, distB);
        seamFrost = 0.30 + Math.sin((inBottomSeam ? xl : yl) * 1.9) * 0.03;
        if (Math.abs(edgeDist - seamW) < 1.35 || edgeDist < 1.5) {
          seamEdgeLine = 0.32;
        }
      }

      // Inner lip crease right below the zipper track
      const topTrackAO = distT < 10 ? (1 - distT / 10) * 0.14 : 0;

      const highlightAlpha = Math.min(
        0.78,
        spec1 * 0.36 + spec2 * 0.28 + leftGloss * 0.48 + rightGloss * 0.40 + diagStreak + diagStreak2 + seamFrost + seamEdgeLine
      );
      const shadowAlpha = Math.min(0.16, valleyDark * 0.10 + topTrackAO);

      if (highlightAlpha >= shadowAlpha) {
        const a = Math.max(0.055, highlightAlpha * 0.90 - shadowAlpha * 0.25);
        // Subtle cool-white polyethylene gleam tinted warmly by studio light
        fImg.data[idx] = clampByte(247 + Math.min(8, spec1 * 18));
        fImg.data[idx + 1] = clampByte(249 + Math.min(6, spec1 * 14));
        fImg.data[idx + 2] = 255;
        fImg.data[idx + 3] = clampByte(Math.min(0.84, a) * aa * 255);
      } else {
        // Delicate translucent polyethylene fold shadow
        fImg.data[idx] = 52;
        fImg.data[idx + 1] = 58;
        fImg.data[idx + 2] = 68;
        fImg.data[idx + 3] = clampByte((shadowAlpha - highlightAlpha * 0.45) * aa * 255);
      }
    }
  }

  bCtx.putImageData(bImg, 0, 0);
  fCtx.putImageData(fImg, 0, 0);

  return {
    backCanvas,
    frontCanvas,
    clipPathFn,
    width,
    height,
    innerLeft,
    innerRight,
    innerTop,
    innerBottom,
    trackY,
  };
}

/**
 * Draws the realistic ribbed plastic slider zipper track + animated clasp!
 * - Ahead of slider (right side): tightly sealed double-ribbed track.
 * - Behind slider (left side): parted 3D lips revealing dark interior opening cavity.
 */
export function drawPlasticBagZipper(
  ctx: CanvasRenderingContext2D,
  bag: ProceduralPlasticBagLayers,
  sliderProgress: number,
  openMouthFactor: number
): void {
  const p = Math.max(0, Math.min(1, sliderProgress));
  const openF = Math.max(0, Math.min(1, openMouthFactor));
  const leftX = bag.innerLeft - 4;
  const rightX = bag.innerRight + 4;
  const trackW = rightX - leftX;
  const sliderX = leftX + 16 + (trackW - 32) * p;
  const ty = bag.trackY;

  // Colorway: crisp frosted cyan-blue track matching user's center reference bag (high contrast over oak & puzzle!)
  const trackDark = '#297fa3';
  const trackMid = '#4ab5dc';
  const trackLight = '#9de4f8';
  const trackSpec = '#dff8ff';

  const gapHalf = (openF > 0 ? openF : 0) * Math.max(0.25, p) * 7.5;

  // 1. Dark recessed opening cavity visible behind the slider clasp once unzipped
  if (p > 0.02) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftX + 2, ty);
    ctx.quadraticCurveTo(leftX + (sliderX - leftX) * 0.5, ty - 2 - gapHalf * 1.15, sliderX, ty);
    ctx.quadraticCurveTo(leftX + (sliderX - leftX) * 0.5, ty + 2 + gapHalf * 1.15, leftX + 2, ty);
    ctx.closePath();
    const gapGrad = ctx.createLinearGradient(0, ty - gapHalf - 4, 0, ty + gapHalf + 4);
    gapGrad.addColorStop(0, 'rgba(20, 14, 10, 0.42)');
    gapGrad.addColorStop(0.5, 'rgba(18, 12, 8, 0.62)');
    gapGrad.addColorStop(1, 'rgba(28, 20, 14, 0.34)');
    ctx.fillStyle = gapGrad;
    ctx.fill();
    ctx.restore();
  }

  // 2. Rear lip of UNZIPPED left section
  if (p > 0.01) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftX, ty);
    ctx.quadraticCurveTo(leftX + (sliderX - leftX) * 0.5, ty - 1.5 - gapHalf, sliderX, ty - 1);
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = trackDark;
    ctx.stroke();

    ctx.lineWidth = 3.8;
    ctx.strokeStyle = trackMid;
    ctx.stroke();
    ctx.restore();
  }

  // 3. SEALED ribbed track ahead of slider (right side)
  if (p < 0.995) {
    const startRx = Math.max(leftX, sliderX - 2);
    const rLen = rightX - startRx;
    const h = 10.5;

    ctx.save();
    // Soft underside drop shadow on plastic
    ctx.fillStyle = 'rgba(20, 28, 34, 0.24)';
    ctx.beginPath();
    ctx.roundRect(startRx, ty - h * 0.5 + 2.5, rLen, h, 3);
    ctx.fill();

    // Base cylindrical molded track
    const g = ctx.createLinearGradient(0, ty - h * 0.5, 0, ty + h * 0.5);
    g.addColorStop(0, trackLight);
    g.addColorStop(0.28, trackSpec);
    g.addColorStop(0.55, trackMid);
    g.addColorStop(1, trackDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(startRx, ty - h * 0.5, rLen, h, 3);
    ctx.fill();

    // Subtle horizontal interlocking seal ribs
    ctx.strokeStyle = 'rgba(18, 72, 98, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(startRx + 2, ty - 1.6);
    ctx.lineTo(rightX - 2, ty - 1.6);
    ctx.moveTo(startRx + 2, ty + 1.8);
    ctx.lineTo(rightX - 2, ty + 1.8);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Front lip of UNZIPPED left section (bright glossy rim catching light!)
  if (p > 0.01) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(leftX, ty + 1);
    ctx.quadraticCurveTo(leftX + (sliderX - leftX) * 0.5, ty + 2.5 + gapHalf, sliderX, ty + 1);
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = trackDark;
    ctx.stroke();

    ctx.lineWidth = 4.1;
    ctx.strokeStyle = trackLight;
    ctx.stroke();

    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();
    ctx.restore();
  }

  // 5. Left & Right molded track end-stops
  for (const ex of [leftX + 1, rightX - 5]) {
    ctx.save();
    ctx.fillStyle = trackDark;
    ctx.beginPath();
    ctx.roundRect(ex, ty - 6, 6, 12, 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. 3D RAISED PLASTIC SLIDER CLASP gliding cleanly along the track!
  const sw = 32;
  const sh = 17.5;
  ctx.save();
  ctx.translate(sliderX, ty - 1.5);
  // Subtle micro-tilt while sliding makes the unzip feel hand-pulled!
  const tiltRad = p > 0.01 && p < 0.99 ? 0.045 : 0;
  ctx.rotate(tiltRad);

  // Soft cast shadow on clear film below clasp
  ctx.fillStyle = 'rgba(18, 28, 36, 0.34)';
  ctx.beginPath();
  ctx.roundRect(-sw * 0.5 + 1.5, -sh * 0.5 + 4.2, sw, sh, 4);
  ctx.fill();

  // Outer clasp shell
  const cg = ctx.createLinearGradient(0, -sh * 0.5, 0, sh * 0.5);
  cg.addColorStop(0, '#eefbff');
  cg.addColorStop(0.26, '#a9ebfb');
  cg.addColorStop(0.62, '#45b2d9');
  cg.addColorStop(1, '#1e6e91');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 4.2);
  ctx.fill();

  // Crisp molded border
  ctx.strokeStyle = 'rgba(18, 66, 92, 0.65)';
  ctx.lineWidth = 1.0;
  ctx.stroke();

  // Tactile raised horizontal finger-grip ridges on the slider tab
  for (let r = -1; r <= 1; r++) {
    const ry = r * 3.4 + 0.4;
    ctx.fillStyle = 'rgba(16, 64, 88, 0.35)';
    ctx.fillRect(-sw * 0.34, ry, sw * 0.68, 1.3);
    ctx.fillStyle = 'rgba(240, 252, 255, 0.72)';
    ctx.fillRect(-sw * 0.34, ry - 0.9, sw * 0.68, 0.9);
  }

  // Top glossy rim catchlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-sw * 0.42, -sh * 0.5 + 1.6);
  ctx.lineTo(sw * 0.42, -sh * 0.5 + 1.6);
  ctx.stroke();
  ctx.restore();
}
