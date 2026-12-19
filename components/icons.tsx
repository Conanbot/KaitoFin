'use client';

import type { LucideIcon } from 'lucide-react';
import {
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  Coffee,
  Gamepad2,
  GraduationCap,
  HandCoins,
  HeartPulse,
  Home,
  Landmark,
  Megaphone,
  Package,
  PiggyBank,
  QrCode,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  Utensils,
  Coffee,
  Bus,
  Home,
  ShoppingBag,
  BookOpen,
  Gamepad2,
  HeartPulse,
  HandCoins,
  Wallet,
  GraduationCap,
  Briefcase,
  RotateCcw,
  Landmark,
  Smartphone,
  Banknote,
  PiggyBank,
  Building2,
  QrCode,
  TrendingUp,
  Package,
  Wrench,
  Megaphone,
  Tag,
};

export const AVAILABLE_ICON_NAMES = Object.keys(ICON_MAP);

export function DynamicIcon({
  name,
  className = 'h-5 w-5',
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] || Tag;
  return <Icon className={className} aria-hidden="true" />;
}
