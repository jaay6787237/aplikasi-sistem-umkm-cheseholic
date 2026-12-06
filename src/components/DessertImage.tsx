import React, { useState, useMemo, useRef, useEffect } from 'react';

interface DessertImageProps {
  src: string;
  alt: string;
  accentColor?: string;
  className?: string;
  imgClassName?: string;
  style?: React.CSSProperties;
  loading?: 'lazy' | 'eager';
}

function buildFallbackSvgUri(label: string, accentColor: string): string {
  const safeLabel = label.replace(/[<>&"']/g, '').slice(0, 20);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#FFF7D6"/>
        <stop offset="100%" stop-color="#FFE699"/>
      </linearGradient>
    </defs>
    <rect width="400" height="300" fill="url(#bg)"/>
    <circle cx="200" cy="145" r="88" fill="#FFFFFF" stroke="${accentColor}" stroke-width="6"/>
    <path d="M128 158 L272 158 L260 198 C258 206 250 212 240 212 L160 212 C150 212 142 206 140 198 Z" fill="#FDE68A" stroke="#311309" stroke-width="3"/>
    <path d="M124 140 C124 126 136 116 154 116 L246 116 C264 116 276 126 276 140 L276 156 L124 156 Z" fill="${accentColor}" stroke="#311309" stroke-width="3"/>
    <path d="M140 156 Q160 174 180 156 Q200 176 220 156 Q240 172 260 156" fill="none" stroke="${accentColor}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="176" cy="108" r="10" fill="#EA580C"/>
    <circle cx="222" cy="106" r="8" fill="#311309"/>
    <text x="200" y="252" text-anchor="middle" font-family="sans-serif" font-weight="800" font-size="18" fill="#311309">${safeLabel}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DessertImage: React.FC<DessertImageProps> = ({
  src,
  alt,
  accentColor = '#EA580C',
  className = '',
  imgClassName = '',
  style,
  loading = 'lazy',
}) => {
  const [hasError, setHasError] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const fallbackSrc = useMemo(
    () => buildFallbackSvgUri(alt, accentColor),
    [alt, accentColor]
  );

  useEffect(() => {
    setHasError(false);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setIsLoaded(true);
    } else {
      setIsLoaded(false);
    }
  }, [src]);

  const showShimmer = !isLoaded && !hasError && Boolean(src);

  return (
    <div className={`relative overflow-hidden ${className}`} style={style}>
      {showShimmer && (
        <div
          aria-hidden="true"
          data-testid="image-skeleton-shimmer"
          className="absolute inset-0 skeleton-shimmer"
        />
      )}
      <img
        ref={imgRef}
        src={hasError || !src ? fallbackSrc : src}
        alt={alt}
        referrerPolicy="no-referrer"
        loading={loading}
        onLoad={() => setIsLoaded(true)}
        onError={() => {
          if (!hasError) setHasError(true);
          setIsLoaded(true);
        }}
        className={`w-full h-full object-cover transition-opacity duration-300 ${
          isLoaded || hasError || !src ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
      />
    </div>
  );
};
