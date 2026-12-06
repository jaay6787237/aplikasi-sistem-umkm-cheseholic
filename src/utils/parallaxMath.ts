/**
 * Pure GPU-compositor Parallax math helpers.
 * Clamped, deterministic, and reduced-motion safe.
 */

export interface ParallaxTilt {
  rotateX: number;
  rotateY: number;
  glareX: number;
  glareY: number;
}

/**
 * Computes a clamped vertical pixel offset for a scroll-driven parallax layer.
 */
export function computeParallaxOffset(
  scrollY: number,
  speed: number,
  maxAbsPx = 140,
  reducedMotion = false
): number {
  if (reducedMotion || !Number.isFinite(scrollY) || !Number.isFinite(speed)) {
    return 0;
  }
  const raw = scrollY * speed;
  const limit = Math.abs(maxAbsPx);
  return Math.max(-limit, Math.min(limit, Number(raw.toFixed(2))));
}

/**
 * Computes normalized element viewport progress in [-1, 1] for mid-page parallax bands.
 * 0 means the band center aligns with the viewport center.
 */
export function computeBandProgress(
  rectTop: number,
  rectHeight: number,
  viewportHeight: number,
  reducedMotion = false
): number {
  if (
    reducedMotion ||
    !Number.isFinite(rectTop) ||
    !Number.isFinite(rectHeight) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }

  const elementCenter = rectTop + rectHeight / 2;
  const viewportCenter = viewportHeight / 2;
  const travelRange = (viewportHeight + rectHeight) / 2;
  if (travelRange <= 0) return 0;

  const normalized = (viewportCenter - elementCenter) / travelRange;
  return Math.max(-1, Math.min(1, Number(normalized.toFixed(4))));
}

/**
 * Computes bounded 3D card tilt angles from normalized pointer position within an element.
 */
export function computeCardTilt(
  pointerX: number,
  pointerY: number,
  rectLeft: number,
  rectTop: number,
  rectWidth: number,
  rectHeight: number,
  maxDegrees = 8,
  reducedMotion = false
): ParallaxTilt {
  if (
    reducedMotion ||
    rectWidth <= 0 ||
    rectHeight <= 0 ||
    !Number.isFinite(pointerX) ||
    !Number.isFinite(pointerY)
  ) {
    return { rotateX: 0, rotateY: 0, glareX: 50, glareY: 50 };
  }

  const relX = Math.max(0, Math.min(1, (pointerX - rectLeft) / rectWidth));
  const relY = Math.max(0, Math.min(1, (pointerY - rectTop) / rectHeight));

  const rotateY = Number(((relX - 0.5) * 2 * maxDegrees).toFixed(2));
  const rotateX = Number(((0.5 - relY) * 2 * maxDegrees).toFixed(2));

  return {
    rotateX,
    rotateY,
    glareX: Number((relX * 100).toFixed(1)),
    glareY: Number((relY * 100).toFixed(1)),
  };
}
