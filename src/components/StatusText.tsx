import type { SupportStatus } from '../types';

export function statusColorClass(status: SupportStatus): string {
  switch (status) {
    case 'Implemented':
      return 'text-[#3fb950]';
    case 'Partial':
      return 'text-[#e3b341]';
    case 'Experimental':
      return 'text-[#d29922]';
    case 'Unsupported':
      return 'text-[#f85149]';
    case 'Research':
    default:
      return 'text-[#8b949e]';
  }
}

export function StatusText({ status, className = '' }: { status: SupportStatus; className?: string }) {
  return (
    <span className={`font-medium whitespace-nowrap ${statusColorClass(status)} ${className}`}>
      {status}
    </span>
  );
}
