import React from 'react';

export function KaitoFinLogo({
  variant = 'full',
  className = '',
  badge = false,
}: {
  variant?: 'full' | 'mark';
  className?: string;
  badge?: boolean;
}) {
  if (variant === 'mark') {
    const img = (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src="/logo-mark.png"
        alt="KaitoFin"
        className={`object-contain ${badge ? 'h-full w-full' : className}`}
      />
    );
    if (badge) {
      return (
        <span
          className={`inline-flex items-center justify-center rounded-2xl bg-white p-1.5 shadow-sm ${className}`}
        >
          {img}
        </span>
      );
    }
    return img;
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/logo-full.png"
      alt="KaitoFin"
      className={`object-contain dark:rounded-xl dark:bg-white/95 dark:px-2.5 dark:py-1 ${className}`}
    />
  );
}
