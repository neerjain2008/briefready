import type { EvidenceStatus } from "@/lib/schema";

interface EvidenceBadgeProps {
  status: EvidenceStatus;
  compact?: boolean;
}

const BADGE_META: Record<
  EvidenceStatus,
  { symbol: string; label: string; shortLabel: string; className: string }
> = {
  source_verified: {
    symbol: "●",
    label: "Source Verified",
    shortLabel: "Verified",
    className: "border-ink bg-ink text-paper",
  },
  interpretation_needs_review: {
    symbol: "▲",
    label: "Interpretation Needs Review",
    shortLabel: "Needs Review",
    className: "border-vermilion bg-vermilion-soft text-vermilion",
  },
  unsupported: {
    symbol: "✕",
    label: "Unsupported",
    shortLabel: "Unsupported",
    className: "border-vermilion bg-surface text-vermilion border-dashed",
  },
};

export function EvidenceBadge({ status, compact = false }: EvidenceBadgeProps) {
  const meta = BADGE_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-semibold leading-tight tracking-wide ${meta.className}`}
    >
      <span aria-hidden="true" className="text-[10px] leading-none">
        {meta.symbol}
      </span>
      <span>{compact ? meta.shortLabel : meta.label}</span>
    </span>
  );
}
