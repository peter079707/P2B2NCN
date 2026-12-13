import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Printer } from 'lucide-react';
import type {
  ArmadaGroup,
  FlatLine,
  ItemConversion,
  ItemSummary,
  StoreGroup,
} from '../types';
import {
  convertQty,
  fmtNum,
  formatBreakdown,
  formatDocType,
  resolveItemConversion,
} from '../utils/conversion';
import { ConversionDisplay } from './ConversionDisplay';

const DocTypeBadge: React.FC<{ docType: string }> = ({ docType }) => {
  const tone =
    docType === 'ZWE1'
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800'
      : docType === 'ZRP1'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
      : 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span className={`inline-block px-2 py-0.5 rounded border text-xs font-medium whitespace-nowrap ${tone}`}>
      {formatDocType(docType)}
    </span>
  );
};

/* ============================================================================
   1. PER TOKO VIEW
   ============================================================================ */
interface StoreGroupingViewProps {
  stores: StoreGroup[];
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  autoFromName: boolean;
  tolerance: number;
  hasRoute: boolean;
  onQuickEditItem: (itemCode: string, qty: number, uom: string) => void;
}

export const StoreGroupingView: React.FC<StoreGroupingViewProps> = ({
  stores,
  names,
  conversions,
  autoFromName,
  tolerance,
  hasRoute,
  onQuickEditItem,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const allExpanded = stores.length > 0 && stores.every((s) => expanded[s.storeCode]);

  const toggleAll = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const s of stores) next[s.storeCode] = open;
    setExpanded(next);
  };

  if (stores.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Tidak ada data toko yang cocok dengan filter aktif.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => toggleAll(true)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            Buka semua ({stores.length})
          </button>
          <button
            type="button"
            onClick={() => toggleAll(false)}
            disabled={!allExpanded && Object.values(expanded).every((v) => !v)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            Tutup semua
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            toggleAll(true);
            setTimeout(() => window.print(), 120);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak Picking List Toko
        </button>
      </div>

      <div className="space-y-2.5">
        {stores.map((store) => {
          const isOpen = !!expanded[store.storeCode];
          const convSummary = formatBreakdown(store.convertedBreakdown);
          const rawSummary = Object.entries(store.rawTotals)
            .map(([u, v]) => `${fmtNum(v)} ${u}`)
            .join(' · ');

          return (
            <div
              key={store.storeCode}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print-break-inside-avoid"
            >
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({
                    ...prev,
                    [store.storeCode]: !prev[store.storeCode],
                  }))
                }
                className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 no-print" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 no-print" />
                  )}
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {store.storeCode}
                  </span>
                  {store.armada?.tokoNama && (
                    <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate">
                      {store.armada.tokoNama}
                    </span>
                  )}
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    {store.armada ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-blue-700 dark:text-blue-400">
                          {store.armada.kendaraan} (Rit {store.armada.rit})
                        </span>
                      </>
                    ) : hasRoute ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-amber-700 dark:text-amber-400">Tanpa armada</span>
                      </>
                    ) : null}
                    {store.routes.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{store.routes.join(', ')}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{store.doIds.length} DO</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{store.lines.length} item</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    Asli: {rawSummary}
                  </span>
                  {convSummary && (
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-md">
                      {convSummary}
                    </span>
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-slate-50/70 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-4">Tipe</th>
                        <th className="py-2 px-4">Kode Item</th>
                        <th className="py-2 px-4">Nama Item</th>
                        <th className="py-2 px-4 text-right">Qty</th>
                        <th className="py-2 px-3">UOM</th>
                        <th className="py-2 px-4">Konversi (CTN / BOX / PAK / RCG / PCS)</th>
                        <th className="py-2 px-4 text-right">No. DO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {store.lines.map((line) => {
                        const resolved = resolveItemConversion(
                          line.itemCode,
                          conversions,
                          names,
                          autoFromName
                        );
                        const cv = convertQty(line.qty, line.uom, resolved.conv, tolerance);
                        const itemName = names[line.itemCode];
                        return (
                          <tr
                            key={`${line.docType}|${line.itemCode}|${line.uom}`}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-2 px-4">
                              <DocTypeBadge docType={line.docType} />
                            </td>
                            <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {line.itemCode}
                            </td>
                            <td className="py-2 px-4 text-slate-700 dark:text-slate-300">
                              {itemName || (
                                <span className="text-slate-400 dark:text-slate-500 italic text-xs">
                                  belum ada nama
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                              {fmtNum(line.qty)}
                            </td>
                            <td className="py-2 px-3 text-xs font-mono text-slate-600 dark:text-slate-400">
                              {line.uom}
                            </td>
                            <td
                              className="py-2 px-4 cursor-pointer"
                              title="Klik untuk ubah isi CTN / BOX / PAK"
                              onClick={() =>
                                onQuickEditItem(line.itemCode, line.qty, line.uom)
                              }
                            >
                              <ConversionDisplay
                                result={cv}
                                onConfigureClick={() =>
                                  onQuickEditItem(line.itemCode, line.qty, line.uom)
                                }
                              />
                            </td>
                            <td className="py-2 px-4 text-right font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {line.doIds.length > 2
                                ? `${line.doIds[0]} (+${line.doIds.length - 1})`
                                : line.doIds.join(', ')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   2. PER ARMADA VIEW (Detail per Toko + Rekap Muatan Armada)
   ============================================================================ */
interface ArmadaGroupingViewProps {
  armadas: ArmadaGroup[];
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  autoFromName: boolean;
  tolerance: number;
  hasRoute: boolean;
  onUploadRouteClick: () => void;
  onQuickEditItem: (itemCode: string, qty: number, uom: string) => void;
}

export const ArmadaGroupingView: React.FC<ArmadaGroupingViewProps> = ({
  armadas,
  names,
  conversions,
  autoFromName,
  tolerance,
  hasRoute,
  onUploadRouteClick,
  onQuickEditItem,
}) => {
  const [subMode, setSubMode] = useState<'tally' | 'detail'>('tally');

  if (!hasRoute) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          File Route Usulan belum diunggah. Unggah file Route Usulan untuk mencocokkan kode toko dengan Kendaraan, Sopir, Rit, dan Urutan Kirim.
        </p>
        <button
          type="button"
          onClick={onUploadRouteClick}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer"
        >
          Unggah Route Usulan
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setSubMode('tally')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subMode === 'tally'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Rekap Muatan Armada (Tally Sheet)
          </button>
          <button
            type="button"
            onClick={() => setSubMode('detail')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subMode === 'detail'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            Detail per Toko (Urutan Kirim)
          </button>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-3.5 h-3.5" />
          Cetak Tally Sheet Armada
        </button>
      </div>

      {armadas.map((arm) => {
        const convSummary = formatBreakdown(arm.convertedBreakdown);
        const rawSummary = Object.entries(arm.rawTotals)
          .map(([u, v]) => `${fmtNum(v)} ${u}`)
          .join(' · ');

        return (
          <div
            key={arm.key}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden print-break-inside-avoid"
          >
            <div className="px-4 py-3 bg-slate-50/80 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {arm.kendaraan}
                  </span>
                  {arm.rit && (
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      Rit {arm.rit}
                    </span>
                  )}
                  <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    {arm.sopir && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{arm.sopir}</span>
                      </>
                    )}
                    {arm.kategori && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{arm.kategori}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{arm.stores.length} toko</span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                <span className="text-slate-500 dark:text-slate-400 font-mono">
                  Asli: {rawSummary}
                </span>
                {convSummary && (
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-md">
                    {convSummary}
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              {subMode === 'tally' ? (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-4">Tipe</th>
                      <th className="py-2 px-4">Kode Item</th>
                      <th className="py-2 px-4">Nama Item</th>
                      <th className="py-2 px-4 text-right">Total Qty</th>
                      <th className="py-2 px-3">UOM</th>
                      <th className="py-2 px-4">Total Muatan (Konversi)</th>
                      <th className="py-2 px-4 text-right">Jml Toko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {arm.consolidatedItems.map((item) => {
                      const resolved = resolveItemConversion(
                        item.itemCode,
                        conversions,
                        names,
                        autoFromName
                      );
                      const cv = convertQty(item.qty, item.uom, resolved.conv, tolerance);
                      return (
                        <tr
                          key={`${item.docType}|${item.itemCode}|${item.uom}`}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-2 px-4">
                            <DocTypeBadge docType={item.docType} />
                          </td>
                          <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {item.itemCode}
                          </td>
                          <td className="py-2 px-4 text-slate-700 dark:text-slate-300">
                            {names[item.itemCode] || (
                              <span className="text-slate-400 dark:text-slate-500 italic text-xs">
                                belum ada nama
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                            {fmtNum(item.qty)}
                          </td>
                          <td className="py-2 px-3 text-xs font-mono text-slate-600 dark:text-slate-400">
                            {item.uom}
                          </td>
                          <td
                            className="py-2 px-4 cursor-pointer"
                            title="Klik untuk ubah isi CTN / BOX / PAK"
                            onClick={() =>
                              onQuickEditItem(item.itemCode, item.qty, item.uom)
                            }
                          >
                            <ConversionDisplay
                              result={cv}
                              onConfigureClick={() =>
                                onQuickEditItem(item.itemCode, item.qty, item.uom)
                              }
                            />
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                            {item.storeCount}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-3 text-right">Urut</th>
                      <th className="py-2 px-4">Kode Toko</th>
                      <th className="py-2 px-4">Nama Toko</th>
                      <th className="py-2 px-4">Tipe</th>
                      <th className="py-2 px-4">Kode Item</th>
                      <th className="py-2 px-4">Nama Item</th>
                      <th className="py-2 px-4 text-right">Qty</th>
                      <th className="py-2 px-3">UOM</th>
                      <th className="py-2 px-4">Konversi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {arm.stores.map((store) =>
                      store.lines.map((line, idx) => {
                        const resolved = resolveItemConversion(
                          line.itemCode,
                          conversions,
                          names,
                          autoFromName
                        );
                        const cv = convertQty(line.qty, line.uom, resolved.conv, tolerance);
                        return (
                          <tr
                            key={`${store.storeCode}|${line.docType}|${line.itemCode}|${line.uom}`}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                              {idx === 0 ? store.armada?.urutan || '-' : ''}
                            </td>
                            <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {idx === 0 ? store.storeCode : ''}
                            </td>
                            <td className="py-2 px-4 text-slate-700 dark:text-slate-300">
                              {idx === 0 ? store.armada?.tokoNama || '-' : ''}
                            </td>
                            <td className="py-2 px-4">
                              <DocTypeBadge docType={line.docType} />
                            </td>
                            <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              {line.itemCode}
                            </td>
                            <td className="py-2 px-4 text-slate-700 dark:text-slate-300">
                              {names[line.itemCode] || (
                                <span className="text-slate-400 dark:text-slate-500 italic text-xs">
                                  belum ada nama
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                              {fmtNum(line.qty)}
                            </td>
                            <td className="py-2 px-3 text-xs font-mono text-slate-600 dark:text-slate-400">
                              {line.uom}
                            </td>
                            <td
                              className="py-2 px-4 cursor-pointer"
                              title="Klik untuk ubah isi CTN / BOX / PAK"
                              onClick={() =>
                                onQuickEditItem(line.itemCode, line.qty, line.uom)
                              }
                            >
                              <ConversionDisplay
                                result={cv}
                                onConfigureClick={() =>
                                  onQuickEditItem(line.itemCode, line.qty, line.uom)
                                }
                              />
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ============================================================================
   3. REKAP ITEM VIEW (with Inline Name, Qty CTN, and Satuan Menengah BOX/PAK/RCG)
   ============================================================================ */
interface ItemRecapViewProps {
  items: ItemSummary[];
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  autoFromName: boolean;
  tolerance: number;
  onUpdateName: (code: string, name: string) => void;
  onUpdateConversion: (code: string, conv: ItemConversion | null) => void;
}

type InnerUnitKey = 'box' | 'pak' | 'rcg';

function getInnerDisplay(conv?: ItemConversion): { unit: InnerUnitKey; qty: number | '' } {
  if (!conv) return { unit: 'box', qty: '' };
  if (conv.box && conv.box > 0) return { unit: 'box', qty: conv.box };
  if (conv.pak && conv.pak > 0) return { unit: 'pak', qty: conv.pak };
  if (conv.rcg && conv.rcg > 0) return { unit: 'rcg', qty: conv.rcg };
  return { unit: 'box', qty: '' };
}

export const ItemRecapView: React.FC<ItemRecapViewProps> = ({
  items,
  names,
  conversions,
  autoFromName,
  tolerance,
  onUpdateName,
  onUpdateConversion,
}) => {
  const handleCrtEdit = (code: string, resolvedConv: ItemConversion | undefined, rawVal: string) => {
    const val = Number(rawVal);
    const updated: ItemConversion = { ...(conversions[code] || resolvedConv || {}) };
    if (val > 0) updated.crt = val;
    else delete updated.crt;
    const hasAny = updated.crt || updated.box || updated.pak || updated.rcg;
    onUpdateConversion(code, hasAny ? updated : null);
  };

  const handleInnerEdit = (
    code: string,
    resolvedConv: ItemConversion | undefined,
    unit: InnerUnitKey,
    rawVal: string
  ) => {
    const val = Number(rawVal);
    const updated: ItemConversion = { ...(conversions[code] || resolvedConv || {}) };
    delete updated.box;
    delete updated.pak;
    delete updated.rcg;
    if (val > 0) updated[unit] = val;
    const hasAny = updated.crt || updated.box || updated.pak || updated.rcg;
    onUpdateConversion(code, hasAny ? updated : null);
  };

  if (items.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Tidak ada rekap item untuk filter aktif.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>
          Edit nama item, Qty CTN, atau satuan menengah (BOX / PAK / RCG) langsung di tabel — nilai bertanda <span className="font-mono text-blue-600 dark:text-blue-400">auto</span> terbaca otomatis dari format nama item seperti <span className="font-mono">(12btl)</span> atau <span className="font-mono">(12pcsx8ib)</span>.
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50/70 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4">Kode Item</th>
              <th className="py-2.5 px-4 min-w-[240px]">Nama Item (bisa diisi)</th>
              <th className="py-2.5 px-4 text-right">Total Qty</th>
              <th className="py-2.5 px-3">UOM</th>
              <th className="py-2.5 px-2 text-right">Isi CTN</th>
              <th className="py-2.5 px-2">Isi BOX / PAK / RCG</th>
              <th className="py-2.5 px-4">Hasil Konversi</th>
              <th className="py-2.5 px-4 text-right">Toko</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {items.map((item) => {
              const resolved = resolveItemConversion(
                item.itemCode,
                conversions,
                names,
                autoFromName
              );
              const cv = convertQty(item.qty, item.uom, resolved.conv, tolerance);
              const inner = getInnerDisplay(resolved.conv);
              return (
                <tr
                  key={`${item.itemCode}|${item.uom}`}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {item.itemCode}
                    {resolved.source === 'name' && (
                      <span className="ml-1.5 text-[10px] font-sans text-blue-600 dark:text-blue-400">
                        auto
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-4">
                    <input
                      type="text"
                      value={names[item.itemCode] || ''}
                      onChange={(e) => onUpdateName(item.itemCode, e.target.value)}
                      placeholder="Isi nama item..."
                      className="w-full px-2.5 py-1 text-sm rounded border border-transparent hover:border-slate-200 focus:border-blue-500 dark:hover:border-slate-700 bg-transparent focus:bg-white dark:focus:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {fmtNum(item.qty)}
                  </td>
                  <td className="py-2 px-3 text-xs font-mono text-slate-600 dark:text-slate-400">
                    {item.uom}
                  </td>
                  <td className="py-1.5 px-2">
                    <input
                      type="number"
                      min="0"
                      value={resolved.conv?.crt || ''}
                      onChange={(e) => handleCrtEdit(item.itemCode, resolved.conv, e.target.value)}
                      placeholder="-"
                      className="w-20 text-right px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </td>
                  <td className="py-1.5 px-2">
                    <div className="inline-flex items-center gap-1">
                      <select
                        value={inner.unit}
                        onChange={(e) =>
                          handleInnerEdit(
                            item.itemCode,
                            resolved.conv,
                            e.target.value as InnerUnitKey,
                            String(inner.qty || '')
                          )
                        }
                        className="px-1.5 py-1 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                      >
                        <option value="box">BOX</option>
                        <option value="pak">PAK</option>
                        <option value="rcg">RCG</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        value={inner.qty}
                        onChange={(e) =>
                          handleInnerEdit(
                            item.itemCode,
                            resolved.conv,
                            inner.unit,
                            e.target.value
                          )
                        }
                        placeholder="-"
                        className="w-16 text-right px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </td>
                  <td className="py-2 px-4">
                    <ConversionDisplay result={cv} />
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {item.storeCount}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
   4. DATA DATAR VIEW (High-Density Paginated Table with Unit Columns)
   ============================================================================ */
interface FlatDataViewProps {
  flat: FlatLine[];
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  autoFromName: boolean;
  tolerance: number;
}

export const FlatDataView: React.FC<FlatDataViewProps> = ({
  flat,
  names,
  conversions,
  autoFromName,
  tolerance,
}) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  const totalPages = Math.max(1, Math.ceil(flat.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return flat.slice(start, start + pageSize);
  }, [flat, safePage, pageSize]);

  if (flat.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
        Tidak ada baris data datar untuk filter aktif.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="tabular-nums">
          Menampilkan {(safePage - 1) * pageSize + 1}–{Math.min(safePage * pageSize, flat.length)} dari{' '}
          {flat.length} baris
        </span>
        <div className="flex items-center gap-3">
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value={50}>50 / hal</option>
            <option value={100}>100 / hal</option>
            <option value={250}>250 / hal</option>
          </select>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="px-2 font-mono tabular-nums">
              {safePage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-slate-50/70 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4">Kode Toko</th>
              <th className="py-2.5 px-4">Armada / Rit</th>
              <th className="py-2.5 px-4">Tipe</th>
              <th className="py-2.5 px-4">Kode Item</th>
              <th className="py-2.5 px-4">Nama Item</th>
              <th className="py-2.5 px-4 text-right">Qty</th>
              <th className="py-2.5 px-3">UOM</th>
              <th className="py-2.5 px-4">Konversi Lengkap</th>
              <th className="py-2.5 px-2 text-right">CTN</th>
              <th className="py-2.5 px-2 text-right">BOX</th>
              <th className="py-2.5 px-2 text-right">PAK</th>
              <th className="py-2.5 px-2 text-right">RCG</th>
              <th className="py-2.5 px-3 text-right">PCS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {visibleRows.map((row, idx) => {
              const resolved = resolveItemConversion(
                row.itemCode,
                conversions,
                names,
                autoFromName
              );
              const cv = convertQty(row.qty, row.uom, resolved.conv, tolerance);
              return (
                <tr
                  key={`${row.storeCode}|${row.docType}|${row.itemCode}|${row.uom}|${idx}`}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.storeCode}
                  </td>
                  <td className="py-2 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {row.armada ? `${row.armada.kendaraan} · Rit ${row.armada.rit}` : '-'}
                  </td>
                  <td className="py-2 px-4">
                    <DocTypeBadge docType={row.docType} />
                  </td>
                  <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {row.itemCode}
                  </td>
                  <td className="py-2 px-4 text-slate-700 dark:text-slate-300 max-w-[220px] truncate">
                    {names[row.itemCode] || (
                      <span className="text-slate-400 dark:text-slate-500 italic text-xs">
                        belum ada nama
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {fmtNum(row.qty)}
                  </td>
                  <td className="py-2 px-3 text-xs font-mono text-slate-600 dark:text-slate-400">
                    {row.uom}
                  </td>
                  <td className="py-2 px-4">
                    <ConversionDisplay result={cv} />
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {cv.breakdown.CTN ? fmtNum(cv.breakdown.CTN) : '-'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {cv.breakdown.BOX ? fmtNum(cv.breakdown.BOX) : '-'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {cv.breakdown.PAK ? fmtNum(cv.breakdown.PAK) : '-'}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {cv.breakdown.RCG ? fmtNum(cv.breakdown.RCG) : '-'}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                    {cv.breakdown.PCS ? fmtNum(cv.breakdown.PCS) : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
