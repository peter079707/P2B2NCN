import React, { useMemo, useRef, useState } from 'react';
import { Calculator, Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { ItemConversion } from '../types';
import {
  convertQty,
  fmtNum,
  getSortedTiers,
  hasConversionValues,
  resolveItemConversion,
} from '../utils/conversion';
import { exportMasterTemplate } from '../utils/excel';
import { ConversionDisplay } from './ConversionDisplay';

interface MasterManagerViewProps {
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  activeItemCodes: string[];
  autoFromName: boolean;
  tolerance: number;
  onUpdateName: (code: string, name: string) => void;
  onUpdateConversion: (code: string, conv: ItemConversion | null) => void;
  onUploadMaster: (file: File) => void;
  onClearMaster: () => void;
  masterStatusMessage: string;
}

type InnerUnitKey = 'box' | 'pak' | 'rcg';

function getInnerDisplay(conv?: ItemConversion): { unit: InnerUnitKey; qty: number | '' } {
  if (!conv) return { unit: 'box', qty: '' };
  if (conv.box && conv.box > 0) return { unit: 'box', qty: conv.box };
  if (conv.pak && conv.pak > 0) return { unit: 'pak', qty: conv.pak };
  if (conv.rcg && conv.rcg > 0) return { unit: 'rcg', qty: conv.rcg };
  return { unit: 'box', qty: '' };
}

export const MasterManagerView: React.FC<MasterManagerViewProps> = ({
  names,
  conversions,
  activeItemCodes,
  autoFromName,
  tolerance,
  onUpdateName,
  onUpdateConversion,
  onUploadMaster,
  onClearMaster,
  masterStatusMessage,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'active' | 'missing'>('all');

  // Add new SKU form
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCrt, setNewCrt] = useState('');
  const [newInnerUnit, setNewInnerUnit] = useState<InnerUnitKey>('box');
  const [newInnerQty, setNewInnerQty] = useState('');

  // Quick interactive conversion calculator state
  const [calcQty, setCalcQty] = useState('108');
  const [calcUom, setCalcUom] = useState('PCS');
  const [calcSku, setCalcSku] = useState('');
  const [calcCrt, setCalcCrt] = useState('96');
  const [calcInnerUnit, setCalcInnerUnit] = useState<InnerUnitKey>('box');
  const [calcInnerQty, setCalcInnerQty] = useState('12');

  const activeSet = useMemo(() => new Set(activeItemCodes), [activeItemCodes]);

  const allCodes = useMemo(() => {
    const set = new Set<string>([
      ...activeItemCodes,
      ...Object.keys(names),
      ...Object.keys(conversions),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeItemCodes, names, conversions]);

  const filteredCodes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCodes.filter((code) => {
      if (filterMode === 'active' && !activeSet.has(code)) return false;
      if (filterMode === 'missing') {
        const resolved = resolveItemConversion(code, conversions, names, autoFromName);
        if (hasConversionValues(resolved.conv) && names[code]) return false;
      }
      if (!q) return true;
      return (
        code.toLowerCase().includes(q) ||
        (names[code] || '').toLowerCase().includes(q)
      );
    });
  }, [allCodes, activeSet, conversions, names, autoFromName, filterMode, search]);

  const activeCalcConv: ItemConversion = useMemo(() => {
    if (calcSku) {
      const resolved = resolveItemConversion(calcSku, conversions, names, autoFromName);
      if (resolved.conv) return resolved.conv;
    }
    return {
      crt: Number(calcCrt) || undefined,
      ...(Number(calcInnerQty) > 0 ? { [calcInnerUnit]: Number(calcInnerQty) } : {}),
    };
  }, [calcSku, conversions, names, autoFromName, calcCrt, calcInnerUnit, calcInnerQty]);

  const calcResult = useMemo(() => {
    return convertQty(Number(calcQty) || 0, calcUom, activeCalcConv, tolerance);
  }, [calcQty, calcUom, activeCalcConv, tolerance]);

  const calcTiers = useMemo(() => getSortedTiers(activeCalcConv), [activeCalcConv]);

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCode.trim();
    if (!code) return;
    if (newName.trim()) {
      onUpdateName(code, newName.trim());
    }
    const conv: ItemConversion = {
      ...(Number(newCrt) > 0 ? { crt: Number(newCrt) } : {}),
      ...(Number(newInnerQty) > 0 ? { [newInnerUnit]: Number(newInnerQty) } : {}),
    };
    if (Object.keys(conv).length > 0) {
      onUpdateConversion(code, conv);
    }
    setNewCode('');
    setNewName('');
    setNewCrt('');
    setNewInnerQty('');
  };

  const handleCrtEdit = (code: string, resolvedConv: ItemConversion | undefined, rawVal: string) => {
    const val = Number(rawVal);
    const updated: ItemConversion = { ...(conversions[code] || resolvedConv || {}) };
    if (val > 0) updated.crt = val;
    else delete updated.crt;
    onUpdateConversion(code, hasConversionValues(updated) ? updated : null);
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
    onUpdateConversion(code, hasConversionValues(updated) ? updated : null);
  };

  return (
    <div className="space-y-6">
      {/* Top Simulator & Master File Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Unit Conversion Simulator */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Simulasi Konversi CTN & BOX / PAK / RCG
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Uji konversi otomatis saat PCS pas atau mendekati CTN/BOX
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Pilih Item Master (opsional)
                </label>
                <select
                  value={calcSku}
                  onChange={(e) => setCalcSku(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="">Isi manual CTN & BOX/PAK</option>
                  {allCodes
                    .filter((c) => hasConversionValues(resolveItemConversion(c, conversions, names, autoFromName).conv))
                    .map((c) => (
                      <option key={c} value={c}>
                        {c} {names[c] ? `— ${names[c]}` : ''}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Qty Input
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={calcQty}
                  onChange={(e) => setCalcQty(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  UOM Input
                </label>
                <select
                  value={calcUom}
                  onChange={(e) => setCalcUom(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                >
                  <option value="PCS">PCS</option>
                  <option value="BOX">BOX</option>
                  <option value="PAK">PAK</option>
                  <option value="RCG">RCG</option>
                  <option value="CTN">CTN</option>
                </select>
              </div>
            </div>

            {!calcSku && (
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Isi per CTN (PCS)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="cth: 96"
                    value={calcCrt}
                    onChange={(e) => setCalcCrt(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    Isi Satuan Menengah (BOX / PAK / RCG)
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={calcInnerUnit}
                      onChange={(e) => setCalcInnerUnit(e.target.value as InnerUnitKey)}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                    >
                      <option value="box">BOX</option>
                      <option value="pak">PAK</option>
                      <option value="rcg">RCG</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      placeholder="cth: 12"
                      value={calcInnerQty}
                      onChange={(e) => setCalcInnerQty(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                Hasil Konversi ({calcResult.totalPcs !== null ? `${fmtNum(calcResult.totalPcs)} PCS` : 'tidak dapat dikonversi'})
              </div>
              <ConversionDisplay result={calcResult} />
            </div>
            {calcTiers.length > 0 && (
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {calcTiers.map((t) => `1 ${t.unit} = ${t.pcs} PCS`).join(' · ')}
              </div>
            )}
          </div>
        </section>

        {/* Master File Import / Export Panel */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-1">
              Import & Backup Master Item
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
              Unggah file Master Item (kolom Kode, Nama, Pcs/Crt, dan Pcs/Box, Pcs/Pak, atau Pcs/Rcg). Jika kosong, nama item seperti <span className="font-mono text-xs">(12btl)</span> atau <span className="font-mono text-xs">(12pcsx8ib)</span> juga otomatis terbaca.
            </p>
            {masterStatusMessage && (
              <p className="text-xs text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 rounded-lg px-3 py-2 mb-4">
                {masterStatusMessage}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadMaster(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Unggah Master Excel
            </button>
            <button
              type="button"
              onClick={() => exportMasterTemplate(names, conversions, activeItemCodes)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Unduh Template / Backup
            </button>
            {(Object.keys(names).length > 0 || Object.keys(conversions).length > 0) && (
              <button
                type="button"
                onClick={onClearMaster}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Kosongkan
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Add Manual SKU Row */}
      <form
        onSubmit={handleAddItem}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4"
      >
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
          Tambah Item & Isi CTN / BOX / PAK / RCG Manual
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
          <div className="col-span-1">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Kode Item</label>
            <input
              type="text"
              required
              placeholder="307877"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="col-span-1 sm:col-span-3 lg:col-span-3">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Nama Item</label>
            <input
              type="text"
              placeholder="cth: NEXTAR BROW CHO 27GGT(12pcsx8ib)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Isi CTN</label>
            <input
              type="number"
              min="0"
              placeholder="96"
              value={newCrt}
              onChange={(e) => setNewCrt(e.target.value)}
              className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="col-span-2 lg:col-span-2">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Isi Satuan Menengah
            </label>
            <div className="flex gap-1">
              <select
                value={newInnerUnit}
                onChange={(e) => setNewInnerUnit(e.target.value as InnerUnitKey)}
                className="px-2 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100"
              >
                <option value="box">BOX</option>
                <option value="pak">PAK</option>
                <option value="rcg">RCG</option>
              </select>
              <input
                type="number"
                min="0"
                placeholder="12"
                value={newInnerQty}
                onChange={(e) => setNewInnerQty(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Simpan
            </button>
          </div>
        </div>
      </form>

      {/* Master Data Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama item..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filterMode === 'all'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Semua ({allCodes.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('active')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filterMode === 'active'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Ada di DO ({activeItemCodes.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('missing')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                filterMode === 'missing'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              Belum Lengkap
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-left text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Kode Item</th>
                <th className="py-2.5 px-4 min-w-[240px]">Nama Item</th>
                <th className="py-2.5 px-3 text-right w-28">Isi CTN</th>
                <th className="py-2.5 px-3">Isi BOX / PAK / RCG</th>
                <th className="py-2.5 px-4">Contoh (108 PCS)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {filteredCodes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    Belum ada data master item yang cocok.
                  </td>
                </tr>
              ) : (
                filteredCodes.slice(0, 150).map((code) => {
                  const resolved = resolveItemConversion(code, conversions, names, autoFromName);
                  const inner = getInnerDisplay(resolved.conv);
                  const sample = convertQty(108, 'PCS', resolved.conv, tolerance);
                  return (
                    <tr key={code} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-4 font-mono text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {code}
                        {resolved.source === 'name' && (
                          <span className="ml-1.5 text-[10px] font-sans text-blue-600 dark:text-blue-400">
                            auto
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-4">
                        <input
                          type="text"
                          value={names[code] || ''}
                          onChange={(e) => onUpdateName(code, e.target.value)}
                          placeholder="Isi nama item..."
                          className="w-full px-2.5 py-1 text-sm rounded border border-transparent hover:border-slate-200 focus:border-blue-500 dark:hover:border-slate-700 bg-transparent focus:bg-white dark:focus:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          min="0"
                          value={resolved.conv?.crt || ''}
                          onChange={(e) => handleCrtEdit(code, resolved.conv, e.target.value)}
                          placeholder="-"
                          className="w-24 text-right px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <div className="inline-flex items-center gap-1">
                          <select
                            value={inner.unit}
                            onChange={(e) =>
                              handleInnerEdit(
                                code,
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
                              handleInnerEdit(code, resolved.conv, inner.unit, e.target.value)
                            }
                            placeholder="-"
                            className="w-20 text-right px-2 py-1 text-xs font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-4 whitespace-nowrap">
                        <ConversionDisplay result={sample} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          {filteredCodes.length > 150 && (
            <div className="px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
              Menampilkan 150 dari {filteredCodes.length} item. Gunakan kotak pencarian untuk memfilter item tertentu.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
