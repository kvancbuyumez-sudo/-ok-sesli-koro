import React, { useState } from 'react';

interface SchoolLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'inverted' | 'print';
}

/**
 * TED Kayseri Koleji Logo / Crest.
 * Automatically displays `/ted-kayseri-logo.png` when uploaded into `public/`,
 * and seamlessly falls back to the bespoke Navy & Red torch/crest SVG emblem.
 */
export const SchoolLogo: React.FC<SchoolLogoProps> = ({
  size = 'md',
  variant = 'default',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'lg'
        ? 'w-14 h-14'
        : 'w-10 h-10';

  if (!imgFailed) {
    return (
      <img
        src="/ted-kayseri-logo.png"
        alt="TED Kayseri Koleji Logosu"
        onError={() => setImgFailed(true)}
        className={`${dims} object-contain shrink-0 rounded-lg`}
      />
    );
  }

  const isInverted = variant === 'inverted';
  const isPrint = variant === 'print';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${dims} shrink-0`}
      role="img"
      aria-label="TED Kayseri Koleji Arması"
    >
      {/* Shield / Crest Container */}
      <path
        d="M8 10C8 7.79086 9.79086 6 12 6H52C54.2091 6 56 7.79086 56 10V31C56 44.5 44.5 53.8 32 58C19.5 53.8 8 44.5 8 31V10Z"
        fill={isPrint ? '#FFFFFF' : isInverted ? '#FFFFFF' : '#0B2545'}
        stroke={isPrint ? '#0B2545' : '#C8102E'}
        strokeWidth="2.5"
      />
      {/* Inner crest highlight */}
      <path
        d="M12.5 11.5H51.5V30.5C51.5 41.2 42 49 32 52.8C22 49 12.5 41.2 12.5 30.5V11.5Z"
        stroke={isPrint ? '#C8102E' : isInverted ? '#0B2545' : '#FFFFFF'}
        strokeOpacity="0.22"
        strokeWidth="1.2"
      />
      {/* TED Torch Flame */}
      <path
        d="M32 12C35.2 16 37.2 19.6 36 23.2C35 25.8 32 27 32 27C32 27 29 25.8 28 23.2C26.8 19.6 28.8 16 32 12Z"
        fill="#C8102E"
      />
      <path
        d="M32 16.5C33.6 18.8 34.4 20.6 33.8 22.6C33.2 24 32 24.5 32 24.5C32 24.5 30.8 24 30.2 22.6C29.6 20.6 30.4 18.8 32 16.5Z"
        fill="#FBBF24"
      />
      {/* Musical Torch Handle / Twin Staff */}
      <rect
        x="30.4"
        y="26.8"
        width="3.2"
        height="11.5"
        rx="1.6"
        fill={isPrint ? '#0B2545' : isInverted ? '#0B2545' : '#FFFFFF'}
      />
      {/* TED KAYSERİ Crest Typography */}
      <text
        x="32"
        y="46.2"
        textAnchor="middle"
        fontFamily="sans-serif"
        fontSize="6.4"
        fontWeight="800"
        letterSpacing="0.5"
        fill={isPrint ? '#0B2545' : isInverted ? '#0B2545' : '#FFFFFF'}
      >
        TED KAYSERİ
      </text>
    </svg>
  );
};
