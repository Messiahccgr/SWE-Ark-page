import type { TopologyKind } from './case-details';

export function TopologyGlyph({ kind }: { kind: TopologyKind }) {
  return (
    <svg viewBox="0 0 44 22" aria-hidden="true" className="topo-glyph" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      {kind === 'chain' && <>
        <path d="M7 11h30" />
        <circle cx="7" cy="11" r="2.6" fill="var(--panel)" />
        <circle cx="22" cy="11" r="2.6" fill="var(--panel)" />
        <circle cx="37" cy="11" r="2.8" fill="currentColor" />
      </>}
      {kind === 'fan_out' && <>
        <path d="M8 11c10 0 10-6 20-6h8M8 11c10 0 10 6 20 6h8" />
        <circle cx="8" cy="11" r="2.7" fill="var(--panel)" />
        <circle cx="36" cy="5" r="2.6" fill="currentColor" />
        <circle cx="36" cy="17" r="2.6" fill="currentColor" />
      </>}
      {kind === 'fan_in' && <>
        <path d="M8 5h8c10 0 10 6 20 6M8 17h8c10 0 10-6 20-6" />
        <circle cx="8" cy="5" r="2.6" fill="var(--panel)" />
        <circle cx="8" cy="17" r="2.6" fill="var(--panel)" />
        <circle cx="36" cy="11" r="2.8" fill="currentColor" />
      </>}
      {kind === 'diamond' && <>
        <path d="M6 11l16-6 16 6-16 6z" />
        <circle cx="6" cy="11" r="2.5" fill="var(--panel)" />
        <circle cx="22" cy="5" r="2.4" fill="var(--panel)" />
        <circle cx="22" cy="17" r="2.4" fill="var(--panel)" />
        <circle cx="38" cy="11" r="2.7" fill="currentColor" />
      </>}
      {kind === 'parallel' && <>
        <path d="M8 6h28M8 16h28" strokeDasharray="2.5 2.5" />
        <circle cx="12" cy="6" r="2.6" fill="var(--panel)" />
        <circle cx="32" cy="6" r="2.6" fill="currentColor" />
        <circle cx="12" cy="16" r="2.6" fill="var(--panel)" />
        <circle cx="32" cy="16" r="2.6" fill="currentColor" />
      </>}
      {kind === 'branch' && <>
        <path d="M6 6h32" opacity=".45" />
        <path d="M13 6c7 0 6 10 14 10h11" />
        <circle cx="13" cy="6" r="2.6" fill="var(--panel)" />
        <circle cx="27" cy="16" r="2.6" fill="var(--panel)" />
        <circle cx="38" cy="16" r="2.8" fill="currentColor" />
      </>}
      {kind === 'cross_repo' && <>
        <path d="M7 6h14M23 16h14" opacity=".5" />
        <path d="M17 6l10 10" strokeDasharray="2.5 2.5" />
        <circle cx="17" cy="6" r="2.6" fill="var(--panel)" />
        <circle cx="27" cy="16" r="2.6" fill="var(--panel)" />
        <circle cx="37" cy="16" r="2.8" fill="currentColor" />
      </>}
    </svg>
  );
}
