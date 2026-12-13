import React from 'react';
import type { ConversionResult, UnitBreakdown } from '../types';
import { fmtNum, formatBreakdown } from '../utils/conversion';

interface ConversionDisplayProps {
  result: ConversionResult;
  onConfigureClick?: () => void;
}

const UNIT_TONE: Record<string, string> = {
  CTN: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800/80',
  BOX: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/80',
  PAK: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/80',
  RCG: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/80',
  PCS: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
};

export const ConversionDisplay: React.FC<ConversionDisplayProps> = ({
  result,
  onConfigureClick,
}) => {
  if (!result.convertible) {
    if (onConfigureClick) {
      return (
        <button
          type="button"
          onClick={onConfigureClick}
          className="text-xs text-slate-400 hover:text-blue-600 dark:text-slate-500 dark:hover:text-blue-400 underline decoration-dotted underline-offset-2 whitespace-nowrap cursor-pointer"
          title="Isi qty CTN / PAK untuk item ini"
        >
          Isi CTN/PAK
        </button>
      );
    }
    return <span className="text-xs text-slate-400 dark:text-slate-500 italic">Belum ada isi CTN/PAK</span>;
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {result.parts.map((part) => (
        <span
          key={part.unit}
          className={`inline-flex items-baseline gap-1 px-2 py-0.5 rounded border text-xs font-medium tabular-nums whitespace-nowrap ${
            UNIT_TONE[part.unit] || UNIT_TONE.PCS
          }`}
        >
          <span className="font-mono font-semibold">{fmtNum(part.qty)}</span>
          <span>{part.unit}</span>
        </span>
      ))}
      {result.gapPcs > 0 && (
        <span className="text-xs text-amber-700 dark:text-amber-400 font-medium tabular-nums whitespace-nowrap">
          (kurang {fmtNum(result.gapPcs)} PCS)
        </span>
      )}
    </div>
  );
};

export const BreakdownSummaryText: React.FC<{ breakdown: UnitBreakdown }> = ({ breakdown }) => {
  const text = formatBreakdown(breakdown);
  if (!text) return <span className="text-slate-400 dark:text-slate-500">-</span>;
  return <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{text}</span>;
};
