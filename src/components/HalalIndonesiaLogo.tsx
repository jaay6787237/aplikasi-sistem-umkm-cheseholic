import React from 'react';

interface HalalIndonesiaLogoProps {
  className?: string;
}

export const HalalIndonesiaLogo: React.FC<HalalIndonesiaLogoProps> = ({ className = '' }) => {
  return (
    <div
      className={`inline-flex items-center gap-3 bg-white text-[#311309] px-4 py-2.5 rounded-xl border border-[#FFCC00]/50 shadow-sm ${className}`}
      aria-label="Bersertifikat Halal Indonesia ID18110036353041225"
    >
      {/* Clean SVG Halal Indonesia Emblem (BPJPH Gunungan Motif) */}
      <svg
        width="36"
        height="44"
        viewBox="0 0 64 78"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        role="img"
        aria-label="Logo Halal Indonesia"
      >
        {/* Outer Gunungan Arch */}
        <path
          d="M32 3L55 28L47 68H17L9 28L32 3Z"
          stroke="#60237C"
          strokeWidth="3.5"
          fill="#FAF5FF"
          strokeLinejoin="round"
        />
        {/* Inner Arch Ribbon */}
        <path
          d="M32 13L46 31L40 60H24L18 31L32 13Z"
          stroke="#60237C"
          strokeWidth="2.5"
          fill="none"
        />
        {/* Vertical Calligraphy Center Axis */}
        <path
          d="M32 16V56M24 38C24 44 27.5 48 32 48C36.5 48 40 44 40 38M25 29L32 34L39 29"
          stroke="#60237C"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Bottom Wordmark Bar */}
        <rect x="13" y="64" width="38" height="10" rx="3" fill="#60237C" />
        <text
          x="32"
          y="71.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="6.5"
          fontWeight="800"
          fontFamily="sans-serif"
          letterSpacing="0.8"
        >
          HALAL
        </text>
      </svg>

      <div className="flex flex-col leading-tight">
        <span className="font-headline font-extrabold text-xs tracking-wider text-[#60237C] uppercase">
          HALAL INDONESIA
        </span>
        <span className="font-mono-nums text-[11px] font-bold text-[#311309]">
          ID18110036353041225
        </span>
        <span className="text-[10px] text-[#5C4033] font-medium">
          Bersertifikat MUI &amp; BPJPH RI
        </span>
      </div>
    </div>
  );
};
