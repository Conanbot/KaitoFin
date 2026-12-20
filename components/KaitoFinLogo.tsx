import React from 'react';
import { Wallet } from 'lucide-react';

export interface KaitoFinLogoProps {
  variant?: 'mark' | 'full';
  className?: string;
  badge?: boolean;
}

export function KaitoFinLogo({
  variant = 'full',
  className = '',
  badge = false,
}: KaitoFinLogoProps) {
  const markClasses = badge
    ? 'inline-flex items-center justify-center rounded-2xl bg-[#177373] text-[#FFFDF8] shadow-sm ring-1 ring-[#177373]/20'
    : 'inline-flex items-center justify-center rounded-xl bg-[#177373] text-[#FFFDF8]';

  if (variant === 'mark') {
    return (
      <span
        aria-label="KaitoFin"
        className={`${markClasses} ${className || 'h-8 w-8'}`}
      >
        <Wallet className="h-[55%] w-[55%]" strokeWidth={2.2} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`${markClasses} aspect-square h-full min-h-[1.75rem] min-w-[1.75rem] p-1.5`}
      >
        <Wallet className="h-full w-full" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="font-display text-lg font-extrabold tracking-tight text-[#2A231D] dark:text-[#F5EFE6]">
        Kaito<span className="text-[#177373] dark:text-[#5CD6D6]">Fin</span>
      </span>
    </span>
  );
}
