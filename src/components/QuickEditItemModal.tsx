import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { ItemConversion } from '../types';
import { convertQty, fmtNum, parsePackagingFromName } from '../utils/conversion';
import { ConversionDisplay } from './ConversionDisplay';

interface QuickEditItemModalProps {
  itemCode: string;
  initialName: string;
  initialConv?: ItemConversion;
  sampleQty: number;
  sampleUom: string;
  tolerance: number;
  onSave: (code: string, name: string, conv: ItemConversion | null) => void;
  onClose: () => void;
}

type InnerUnitType = 'box' | 'pak' | 'rcg';

function extractInitialInner(conv?: ItemConversion): { unit: InnerUnitType; qty: string } {
  if (!conv) return { unit: 'box', qty: '' };
  if (conv.box && conv.box > 0) return { unit: 'box', qty: String(conv.box) };
  if (conv.pak && conv.pak > 0) return { unit: 'pak', qty: String(conv.pak) };
  if (conv.rcg && conv.rcg > 0) return { unit: 'rcg', qty: String(conv.rcg) };
  return { unit: 'box', qty: '' };
}

export const QuickEditItemModal: React.FC<QuickEditItemModalProps> = ({
  itemCode,
  initialName,
  initialConv,
  sampleQty,
  sampleUom,
  tolerance,
  onSave,
  onClose,
}) => {
  const autoHint = useMemo(() => parsePackagingFromName(initialName), [initialName]);
  const effectiveInit = initialConv || autoHint || undefined;
  const initInner = extractInitialInner(effectiveInit);

  const [name, setName] = useState(initialName);
  const [crt, setCrt] = useState(effectiveInit?.crt ? String(effectiveInit.crt) : '');
  const [innerUnit, setInnerUnit] = useState<InnerUnitType>(initInner.unit);
  const [innerQty, setInnerQty] = useState(initInner.qty);

  const liveNameHint = useMemo(() => parsePackagingFromName(name), [name]);

  const previewConv: ItemConversion | undefined = useMemo(() => {
    const c = Number(crt) || 0;
    const iq = Number(innerQty) || 0;
    if (!c && !iq) return undefined;
    return {
      ...(c > 0 ? { crt: c } : {}),
      ...(iq > 0 ? { [innerUnit]: iq } : {}),
    };
  }, [crt, innerUnit, innerQty]);

  const previewResult = useMemo(
    () => convertQty(sampleQty, sampleUom, previewConv, tolerance),
    [sampleQty, sampleUom, previewConv, tolerance]
  );

  const handleApplyHint = () => {
    if (!liveNameHint) return;
    if (liveNameHint.crt) setCrt(String(liveNameHint.crt));
    const hi = extractInitialInner(liveNameHint);
    if (hi.qty) {
      setInnerUnit(hi.unit);
      setInnerQty(hi.qty);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const updated: ItemConversion = {};
    const c = Number(crt) || 0;
    const iq = Number(innerQty) || 0;
    if (c > 0) updated.crt = c;
    if (iq > 0) updated[innerUnit] = iq;

    const hasAny = Boolean(updated.crt || updated.box || updated.pak || updated.rcg);
    onSave(itemCode, name, hasAny ? updated : null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Atur Isi CTN / BOX / PAK / RCG
            </h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{itemCode}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Nama Item
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama item..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            {liveNameHint && (
              <button
                type="button"
                onClick={handleApplyHint}
                className="mt-1.5 text-xs text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                Terapkan dari nama item: 1 CTN = {liveNameHint.crt} PCS
                {liveNameHint.box ? `, 1 BOX = ${liveNameHint.box} PCS` : ''}
                {liveNameHint.pak ? `, 1 PAK = ${liveNameHint.pak} PCS` : ''}
                {liveNameHint.rcg ? `, 1 RCG = ${liveNameHint.rcg} PCS` : ''}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Isi per CTN (PCS)
              </label>
              <input
                type="number"
                min="0"
                autoFocus
                value={crt}
                onChange={(e) => setCrt(e.target.value)}
                placeholder="cth: 96"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Satuan Menengah (opsional)
              </label>
              <div className="flex gap-1.5">
                <select
                  value={innerUnit}
                  onChange={(e) => setInnerUnit(e.target.value as InnerUnitType)}
                  className="px-2 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                >
                  <option value="box">BOX</option>
                  <option value="pak">PAK</option>
                  <option value="rcg">RCG</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={innerQty}
                  onChange={(e) => setInnerQty(e.target.value)}
                  placeholder="cth: 12"
                  className="w-full px-2.5 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Pratinjau konversi untuk {fmtNum(sampleQty)} {sampleUom}:
            </div>
            <ConversionDisplay result={previewResult} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
