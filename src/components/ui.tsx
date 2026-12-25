import React from 'react';
import type { SupportStatus } from '../core/types';

export function SectionHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#232634] pb-5 mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-white">{title}</h1>
        <p className="mt-1 text-sm text-[#989fb3] max-w-3xl">{subtitle}</p>
      </div>
      {action ? <div className="flex items-center gap-2 shrink-0">{action}</div> : null}
    </div>
  );
}

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-xl bg-[#111218] border border-[#232634] p-5 ${className}`}
    >
      {children}
    </section>
  );
}

export function StatusText({ status }: { status: SupportStatus }) {
  const color =
    status === 'Supported'
      ? 'text-[#34d399]'
      : status === 'Experimental'
        ? 'text-[#22d3ee]'
        : status === 'Missing Dependency'
          ? 'text-[#fbbf24]'
          : 'text-[#fb7185]';
  return <span className={`font-medium whitespace-nowrap ${color}`}>{status}</span>;
}

export function MetricBlock({
  label,
  value,
  meta,
  accent,
}: {
  label: string;
  value: string;
  meta?: string;
  accent?: 'pink' | 'cyan';
}) {
  const valueClass =
    accent === 'pink'
      ? 'text-[#ff6ba3]'
      : accent === 'cyan'
        ? 'text-[#67e8f9]'
        : 'text-white';
  return (
    <div className="flex flex-col justify-between gap-1.5 border-t border-[#232634] pt-3">
      <span className="text-xs text-[#989fb3]">{label}</span>
      <span className={`text-xl font-semibold font-mono tabular-nums tracking-tight ${valueClass}`}>
        {value}
      </span>
      {meta ? <span className="text-xs text-[#72798f] truncate">{meta}</span> : null}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#ff3e8a] px-4 py-2 text-sm font-medium text-white hover:bg-[#ff5699] active:bg-[#e12f77] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22d3ee] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d] cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}

export function SecondaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
  className = '',
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#171922] border border-[#2a2e3f] px-4 py-2 text-sm font-medium text-[#e4e7f0] hover:bg-[#1f2230] hover:border-[#393f56] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22d3ee] focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090d] cursor-pointer ${className}`}
    >
      {children}
    </button>
  );
}
