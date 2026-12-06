import { useEffect, useRef, useCallback } from 'react';
import {
  computeBandProgress,
  computeCardTilt,
  computeParallaxOffset,
} from '../utils/parallaxMath';

/**
 * High-FPS GPU-composited Parallax controller.
 * Updates CSS custom properties inside requestAnimationFrame without triggering React re-renders.
 */
export function useParallax() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const bandRef = useRef<HTMLElement | null>(null);
  const tiltCardRef = useRef<HTMLDivElement | null>(null);
  const reducedMotionRef = useRef<boolean>(false);

  useEffect(() => {
    const mediaQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

    const syncReducedMotion = () => {
      reducedMotionRef.current = Boolean(mediaQuery?.matches);
      if (reducedMotionRef.current && rootRef.current) {
        rootRef.current.style.setProperty('--parallax-slow', '0px');
        rootRef.current.style.setProperty('--parallax-med', '0px');
        rootRef.current.style.setProperty('--parallax-fast', '0px');
        rootRef.current.style.setProperty('--parallax-band', '0');
      }
    };

    syncReducedMotion();
    mediaQuery?.addEventListener?.('change', syncReducedMotion);

    let rafId = 0;
    const updateScrollVars = () => {
      rafId = 0;
      const root = rootRef.current;
      if (!root) return;

      const reduced = reducedMotionRef.current;
      const scrollY = window.scrollY || window.pageYOffset || 0;

      root.style.setProperty(
        '--parallax-slow',
        `${computeParallaxOffset(scrollY, 0.08, 72, reduced)}px`
      );
      root.style.setProperty(
        '--parallax-med',
        `${computeParallaxOffset(scrollY, -0.14, 110, reduced)}px`
      );
      root.style.setProperty(
        '--parallax-fast',
        `${computeParallaxOffset(scrollY, 0.22, 150, reduced)}px`
      );

      if (bandRef.current) {
        const rect = bandRef.current.getBoundingClientRect();
        const progress = computeBandProgress(
          rect.top,
          rect.height,
          window.innerHeight || 900,
          reduced
        );
        root.style.setProperty('--parallax-band', String(progress));
      }
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateScrollVars);
      }
    };

    updateScrollVars();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      mediaQuery?.removeEventListener?.('change', syncReducedMotion);
    };
  }, []);

  const handleCardPointerMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const card = tiltCardRef.current;
    if (!card || reducedMotionRef.current) return;
    const rect = card.getBoundingClientRect();
    const tilt = computeCardTilt(
      e.clientX,
      e.clientY,
      rect.left,
      rect.top,
      rect.width,
      rect.height,
      7,
      reducedMotionRef.current
    );
    card.style.setProperty('--tilt-rx', `${tilt.rotateX}deg`);
    card.style.setProperty('--tilt-ry', `${tilt.rotateY}deg`);
  }, []);

  const handleCardPointerLeave = useCallback(() => {
    const card = tiltCardRef.current;
    if (!card) return;
    card.style.setProperty('--tilt-rx', '0deg');
    card.style.setProperty('--tilt-ry', '0deg');
  }, []);

  return {
    rootRef,
    bandRef,
    tiltCardRef,
    handleCardPointerMove,
    handleCardPointerLeave,
  };
}
