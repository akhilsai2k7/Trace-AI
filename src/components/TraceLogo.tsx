import React from 'react';

export function TraceLogo({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        fill="#0C1428"
        stroke="#1E293B"
        strokeWidth="1.5"
      />
      <circle cx="18" cy="18" r="8.5" stroke="#22D3EE" strokeWidth="2.2" />
      <circle cx="18" cy="18" r="3.2" stroke="#818CF8" strokeWidth="1.6" />
      <path
        d="M24.2 24.2L30.5 30.5"
        stroke="#22D3EE"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M18 6.5V9M18 27V29.5M6.5 18H9M27 18H29.5"
        stroke="#38BDF8"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}
