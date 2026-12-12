import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E6E2D8] bg-white px-6 py-9 text-center shadow-[0_2px_8px_rgba(24,24,23,0.04)]">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#E6E2D8] bg-[#FAF8F4] text-[#68655E]">
        {icon}
      </div>
      <h3 className="font-serif text-base font-medium text-[#191918]">{title}</h3>
      <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#68655E]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
