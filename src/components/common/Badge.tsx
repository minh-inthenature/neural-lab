import type { ReactNode } from 'react';

type BadgeVariant =
  | 'default'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'muted';

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  default: 'bg-[var(--bg-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  accent: 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-ink)] border-[var(--accent-primary-border)]',
  success: 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)] border-[var(--accent-sage-border)]',
  warning: 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)] border-[var(--accent-amber-border)]',
  danger: 'bg-[var(--accent-danger-soft)] text-[var(--accent-danger)] border-[var(--accent-danger-border)]',
  muted: 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-subtle)]',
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
