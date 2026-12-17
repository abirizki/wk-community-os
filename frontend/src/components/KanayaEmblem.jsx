import React from 'react';

/**
 * KanayaEmblem — Modern Civic AI Emblem ("Kanaya Spark")
 * Memadukan monogram "K" dengan lengkung halus khas Pasundan (kuncup melati / kujang)
 * dan aksen percikan AI emas hangat. Ringan (<2 KB SVG), tajam di semua ukuran (16px–64px).
 */
export default function KanayaEmblem({ className = 'w-7 h-7' }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="kanayaGold" x1="28" y1="6" x2="42" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEF08A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
        <linearGradient id="kanayaStroke" x1="10" y1="10" x2="36" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>

      {/* Subtle circular aura */}
      <circle cx="24" cy="24" r="21" stroke="white" strokeOpacity="0.22" strokeWidth="1.5" />

      {/* Stylized K stem with graceful Pasundan curve */}
      <path
        d="M15.5 13.5V35.5"
        stroke="url(#kanayaStroke)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* Upper curved wing (melati / kujang inspired) */}
      <path
        d="M31.5 14.5C27.5 19.5 22.5 23 16.5 24.5"
        stroke="url(#kanayaStroke)"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* Lower confident stroke */}
      <path
        d="M21 23.5L32.5 35.5"
        stroke="url(#kanayaStroke)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Warm Gold AI 4-point Spark at upper-right crest */}
      <path
        d="M35.5 7.5L37.1 11.4L41 13L37.1 14.6L35.5 18.5L33.9 14.6L30 13L33.9 11.4L35.5 7.5Z"
        fill="url(#kanayaGold)"
      />
      <circle cx="28.5" cy="9.5" r="1.4" fill="#FEF08A" opacity="0.9" />
    </svg>
  );
}
