/**
 * Real-time Face-Landmark Tracking & Cosmetic Makeup Renderer
 * Uses @mediapipe/tasks-vision FaceLandmarker (468+ 3D landmarks) loaded from local /mediapipe/ assets
 * with EMA temporal smoothing and GPU-accelerated Canvas 2D compositing tuned for Moto G06 Power.
 */

export interface FaceLandmarkPoint {
  x: number;
  y: number;
  z?: number;
}

export interface MakeupParams {
  skinSmooth?: number;
  skinToneAlpha?: number;
  skinToneColor?: string;
  blushAlpha?: number;
  blushColor?: string;
  lipAlpha?: number;
  lipColor?: string;
  eyelinerAlpha?: number;
  eyeBright?: number;
  glowAlpha?: number;
}

// Canonical MediaPipe FaceMesh 468-point contour indices
const FACE_OVAL_IDX = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const LEFT_EYE_POLY = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const RIGHT_EYE_POLY = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];

const LEFT_UPPER_LASH = [133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_UPPER_LASH = [362, 398, 384, 385, 386, 387, 388, 466, 263];

const LIPS_OUTER_IDX = [
  61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146,
];
const LIPS_INNER_IDX = [
  78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95,
];

const LEFT_CHEEK_IDX = [50, 101, 118, 123, 205];
const RIGHT_CHEEK_IDX = [280, 330, 347, 352, 425];
const NOSE_HIGHLIGHT_IDX = [6, 197, 195, 5, 4];

type AnyLandmarker = {
  detectForVideo: (video: HTMLVideoElement, timestampMs: number) => { faceLandmarks?: FaceLandmarkPoint[][] };
  detect: (img: HTMLImageElement | HTMLCanvasElement) => { faceLandmarks?: FaceLandmarkPoint[][] };
  close?: () => void;
};

let videoLandmarkerPromise: Promise<AnyLandmarker | null> | null = null;
let imageLandmarkerPromise: Promise<AnyLandmarker | null> | null = null;

async function createLandmarker(runningMode: 'VIDEO' | 'IMAGE'): Promise<AnyLandmarker | null> {
  if (typeof window === 'undefined') return null;
  try {
    const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    try {
      return (await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode,
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      })) as unknown as AnyLandmarker;
    } catch {
      return (await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/face_landmarker.task',
          delegate: 'CPU',
        },
        runningMode,
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      })) as unknown as AnyLandmarker;
    }
  } catch {
    return null;
  }
}

export function getVideoFaceLandmarker(): Promise<AnyLandmarker | null> {
  if (!videoLandmarkerPromise) {
    videoLandmarkerPromise = createLandmarker('VIDEO');
  }
  return videoLandmarkerPromise;
}

export function getImageFaceLandmarker(): Promise<AnyLandmarker | null> {
  if (!imageLandmarkerPromise) {
    imageLandmarkerPromise = createLandmarker('IMAGE');
  }
  return imageLandmarkerPromise;
}

export async function detectFaceLandmarksImage(
  source: HTMLImageElement | HTMLCanvasElement
): Promise<FaceLandmarkPoint[] | null> {
  const tracker = await getImageFaceLandmarker();
  if (!tracker) return null;
  try {
    const res = tracker.detect(source);
    const first = res?.faceLandmarks?.[0];
    return first && first.length >= 468 ? first : null;
  } catch {
    return null;
  }
}

/**
 * Temporal EMA smoother keeping makeup rock-steady when user turns or moves their head.
 */
export class TemporalLandmarkSmoother {
  private prev: FaceLandmarkPoint[] | null = null;
  private lastSeenMs = 0;

  reset() {
    this.prev = null;
    this.lastSeenMs = 0;
  }

  update(raw: FaceLandmarkPoint[] | null | undefined, nowMs: number, alpha = 0.46): FaceLandmarkPoint[] | null {
    if (!raw || raw.length < 468) {
      if (nowMs - this.lastSeenMs > 320) {
        this.prev = null;
      }
      return this.prev;
    }

    this.lastSeenMs = nowMs;

    if (!this.prev || this.prev.length !== raw.length) {
      this.prev = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }));
      return this.prev;
    }

    // If nose tip jumped significantly (>15% width), snap without lag
    const jump = Math.hypot(raw[1].x - this.prev[1].x, raw[1].y - this.prev[1].y);
    const factor = jump > 0.14 ? 1 : alpha;

    for (let i = 0; i < raw.length; i++) {
      this.prev[i].x += (raw[i].x - this.prev[i].x) * factor;
      this.prev[i].y += (raw[i].y - this.prev[i].y) * factor;
    }
    return this.prev;
  }
}

function mapPoint(
  pt: FaceLandmarkPoint,
  opts: {
    dx: number;
    dy: number;
    dw: number;
    dh: number;
    sx?: number;
    sy?: number;
    sw?: number;
    sh?: number;
    srcW?: number;
    srcH?: number;
    mirrorX?: boolean;
  }
): { x: number; y: number } {
  const srcW = opts.srcW || opts.dw;
  const srcH = opts.srcH || opts.dh;
  const sx = opts.sx ?? 0;
  const sy = opts.sy ?? 0;
  const sw = opts.sw ?? srcW;
  const sh = opts.sh ?? srcH;

  let normX = (pt.x * srcW - sx) / (sw || 1);
  if (opts.mirrorX) {
    normX = 1 - normX;
  }
  const normY = (pt.y * srcH - sy) / (sh || 1);
  return {
    x: opts.dx + normX * opts.dw,
    y: opts.dy + normY * opts.dh,
  };
}

function traceSmoothClosedPoly(ctx: CanvasRenderingContext2D, pts: Array<{ x: number; y: number }>) {
  if (pts.length < 3) return;
  const startX = (pts[pts.length - 1].x + pts[0].x) / 2;
  const startY = (pts[pts.length - 1].y + pts[0].y) / 2;
  ctx.moveTo(startX, startY);
  for (let i = 0; i < pts.length; i++) {
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
  }
  ctx.closePath();
}

function averageCluster(pts: Array<{ x: number; y: number }>): { x: number; y: number } {
  const sum = pts.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / pts.length, y: sum.y / pts.length };
}

export function renderMakeupOnCanvas(
  ctx: CanvasRenderingContext2D,
  landmarks: FaceLandmarkPoint[],
  makeup: MakeupParams,
  opts: {
    dx: number;
    dy: number;
    dw: number;
    dh: number;
    sx?: number;
    sy?: number;
    sw?: number;
    sh?: number;
    srcW?: number;
    srcH?: number;
    mirrorX?: boolean;
    blurScratchCanvas?: HTMLCanvasElement | null;
  }
) {
  if (!landmarks || landmarks.length < 468 || opts.dw <= 0 || opts.dh <= 0) return;

  const toCanvas = (idx: number) => mapPoint(landmarks[idx], opts);
  const faceOval = FACE_OVAL_IDX.map(toCanvas);
  const leftEyePoly = LEFT_EYE_POLY.map(toCanvas);
  const rightEyePoly = RIGHT_EYE_POLY.map(toCanvas);
  const lipsOuter = LIPS_OUTER_IDX.map(toCanvas);
  const lipsInner = LIPS_INNER_IDX.map(toCanvas);

  // Face scale metrics (inter-ocular outer distance)
  const leftOuter = toCanvas(33);
  const rightOuter = toCanvas(263);
  const eyeDist = Math.max(24, Math.hypot(rightOuter.x - leftOuter.x, rightOuter.y - leftOuter.y));
  const rollAngle = Math.atan2(rightOuter.y - leftOuter.y, rightOuter.x - leftOuter.x);

  // 1. Targeted Skin Smoothing & Foundation clipped ONLY inside Face Oval (excluding eyes & mouth)
  if ((makeup.skinSmooth && makeup.skinSmooth > 0) || (makeup.skinToneAlpha && makeup.skinToneAlpha > 0)) {
    ctx.save();
    ctx.beginPath();
    traceSmoothClosedPoly(ctx, faceOval);
    traceSmoothClosedPoly(ctx, leftEyePoly);
    traceSmoothClosedPoly(ctx, rightEyePoly);
    traceSmoothClosedPoly(ctx, lipsOuter);
    ctx.clip('evenodd');

    // Downscaled blur pass preserves facial sharpness/pores while softening texture naturally
    if (makeup.skinSmooth && makeup.skinSmooth > 0 && opts.blurScratchCanvas) {
      const bw = Math.max(64, Math.round(opts.dw / 4));
      const bh = Math.max(64, Math.round(opts.dh / 4));
      const blurCanvas = opts.blurScratchCanvas;
      if (blurCanvas.width !== bw || blurCanvas.height !== bh) {
        blurCanvas.width = bw;
        blurCanvas.height = bh;
      }
      const bctx = blurCanvas.getContext('2d');
      if (bctx) {
        bctx.clearRect(0, 0, bw, bh);
        bctx.save();
        bctx.filter = `blur(${Math.max(1.5, Math.min(4.2, eyeDist * 0.025))}px)`;
        bctx.drawImage(ctx.canvas, opts.dx, opts.dy, opts.dw, opts.dh, 0, 0, bw, bh);
        bctx.restore();

        ctx.globalAlpha = Math.min(0.42, makeup.skinSmooth);
        ctx.drawImage(blurCanvas, 0, 0, bw, bh, opts.dx, opts.dy, opts.dw, opts.dh);
        ctx.globalAlpha = 1;
      }
    }

    if (makeup.skinToneAlpha && makeup.skinToneAlpha > 0 && makeup.skinToneColor) {
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = makeup.skinToneAlpha;
      ctx.fillStyle = makeup.skinToneColor;
      ctx.fillRect(opts.dx, opts.dy, opts.dw, opts.dh);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }

  // 2. Cheek Blush (soft radial feathered ellipses tilted along face roll angle)
  if (makeup.blushAlpha && makeup.blushAlpha > 0) {
    const blushBase = (makeup.blushColor || 'rgba(228, 92, 122, 1)').replace(/[\d.]+\)\s*$/, '');
    const drawCheekBlush = (center: { x: number; y: number }) => {
      const rx = eyeDist * 0.24;
      const ry = eyeDist * 0.16;
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(rollAngle);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, `${blushBase}${makeup.blushAlpha})`);
      grad.addColorStop(0.55, `${blushBase}${(makeup.blushAlpha! * 0.45).toFixed(3)})`);
      grad.addColorStop(1, `${blushBase}0)`);
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    drawCheekBlush(averageCluster(LEFT_CHEEK_IDX.map(toCanvas)));
    drawCheekBlush(averageCluster(RIGHT_CHEEK_IDX.map(toCanvas)));
  }

  // 3. Natural Eye Enhancement (brighten sclera/iris + subtle inner corner highlight)
  if (makeup.eyeBright && makeup.eyeBright > 0) {
    const enhanceEye = (poly: Array<{ x: number; y: number }>, innerCorner: { x: number; y: number }) => {
      ctx.save();
      ctx.beginPath();
      traceSmoothClosedPoly(ctx, poly);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = makeup.eyeBright! * 0.34;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(opts.dx, opts.dy, opts.dw, opts.dh);
      ctx.restore();

      const glowR = eyeDist * 0.085;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const cornerGrad = ctx.createRadialGradient(
        innerCorner.x,
        innerCorner.y,
        0,
        innerCorner.x,
        innerCorner.y,
        glowR
      );
      cornerGrad.addColorStop(0, `rgba(255, 250, 240, ${(makeup.eyeBright! * 0.45).toFixed(3)})`);
      cornerGrad.addColorStop(1, 'rgba(255, 250, 240, 0)');
      ctx.fillStyle = cornerGrad;
      ctx.beginPath();
      ctx.arc(innerCorner.x, innerCorner.y, glowR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    enhanceEye(leftEyePoly, toCanvas(133));
    enhanceEye(rightEyePoly, toCanvas(362));
  }

  // 4. Eyeliner & Eyelashes (smooth upper lash contour + subtle outer wing)
  if (makeup.eyelinerAlpha && makeup.eyelinerAlpha > 0) {
    const strokeEyeliner = (lashPts: Array<{ x: number; y: number }>, outwardSign: number) => {
      if (lashPts.length < 4) return;
      const outer = lashPts[lashPts.length - 1];
      const prev = lashPts[lashPts.length - 2];
      const wingLen = eyeDist * 0.085;
      const wingDx = outer.x - prev.x;
      const wingTip = {
        x: outer.x + (wingDx === 0 ? outwardSign * wingLen : Math.sign(wingDx) * wingLen),
        y: outer.y - wingLen * 0.38,
      };

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(22, 20, 24, ${makeup.eyelinerAlpha})`;
      ctx.lineWidth = Math.max(1.4, eyeDist * 0.024);

      ctx.beginPath();
      ctx.moveTo(lashPts[0].x, lashPts[0].y);
      for (let i = 1; i < lashPts.length - 1; i++) {
        const xc = (lashPts[i].x + lashPts[i + 1].x) / 2;
        const yc = (lashPts[i].y + lashPts[i + 1].y) / 2;
        ctx.quadraticCurveTo(lashPts[i].x, lashPts[i].y, xc, yc);
      }
      ctx.lineTo(outer.x, outer.y);
      ctx.lineTo(wingTip.x, wingTip.y);
      ctx.stroke();

      // Delicate upper lash flicks along outer half
      ctx.lineWidth = Math.max(1, eyeDist * 0.013);
      ctx.strokeStyle = `rgba(22, 20, 24, ${(makeup.eyelinerAlpha! * 0.65).toFixed(3)})`;
      for (let i = Math.floor(lashPts.length / 2); i < lashPts.length; i++) {
        const p = lashPts[i];
        const lashLen = eyeDist * (0.032 + (i - Math.floor(lashPts.length / 2)) * 0.006);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (wingDx === 0 ? outwardSign : Math.sign(wingDx)) * lashLen * 0.45, p.y - lashLen);
        ctx.stroke();
      }
      ctx.restore();
    };
    strokeEyeliner(LEFT_UPPER_LASH.map(toCanvas), -1);
    strokeEyeliner(RIGHT_UPPER_LASH.map(toCanvas), 1);
  }

  // 5. Lip Tint / Lipstick (evenodd outer-minus-inner contour so teeth stay untouched)
  if (makeup.lipAlpha && makeup.lipAlpha > 0) {
    const lipBase = (makeup.lipColor || 'rgba(186, 42, 74, 1)').replace(/[\d.]+\)\s*$/, '');
    ctx.save();
    ctx.beginPath();
    traceSmoothClosedPoly(ctx, lipsOuter);
    traceSmoothClosedPoly(ctx, lipsInner);
    ctx.clip('evenodd');

    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `${lipBase}${makeup.lipAlpha})`;
    ctx.fillRect(opts.dx, opts.dy, opts.dw, opts.dh);

    // Subtle satin highlight on lower lip center
    const lowerLipCenter = toCanvas(17);
    const upperLipCenter = toCanvas(14);
    const lipMidY = (lowerLipCenter.y + upperLipCenter.y) / 2;
    const sheenGrad = ctx.createRadialGradient(
      lowerLipCenter.x,
      lipMidY,
      0,
      lowerLipCenter.x,
      lipMidY,
      eyeDist * 0.14
    );
    sheenGrad.addColorStop(0, `rgba(255, 240, 245, ${(makeup.lipAlpha * 0.38).toFixed(3)})`);
    sheenGrad.addColorStop(1, 'rgba(255, 240, 245, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(opts.dx, opts.dy, opts.dw, opts.dh);
    ctx.restore();
  }

  // 6. Subtle Dewy Highlight Glow (upper cheekbones + nose bridge)
  if (makeup.glowAlpha && makeup.glowAlpha > 0) {
    const paintHighlight = (pt: { x: number; y: number }, r: number, strength: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
      grad.addColorStop(0, `rgba(255, 244, 224, ${(makeup.glowAlpha! * strength).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 244, 224, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    paintHighlight(toCanvas(117), eyeDist * 0.18, 0.42);
    paintHighlight(toCanvas(346), eyeDist * 0.18, 0.42);
    for (const pt of NOSE_HIGHLIGHT_IDX.map(toCanvas)) {
      paintHighlight(pt, eyeDist * 0.08, 0.25);
    }
  }
}
