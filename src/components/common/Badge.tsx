import type { ReactNode } from 'react';

type BadgeVariant =
  | 'default'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'muted';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-[#F3F0E9] text-[#57544D] border-[#E6E2D8]',
  accent: 'bg-[#F8EFEA] text-[#9E472A] border-[#E9D3C7]',
  success: 'bg-[#EEF5F0] text-[#356343] border-[#D3E3D8]',
  warning: 'bg-[#FBF4E8] text-[#9A5B13] border-[#EEDBB8]',
  danger: 'bg-[#FBEFEF] text-[#9F3630] border-[#EBCBC9]',
  muted: 'bg-[#FAF8F4] text-[#7D7970] border-[#E6E2D8]',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
