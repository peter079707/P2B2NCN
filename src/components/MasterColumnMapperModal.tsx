import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { X } from 'lucide-react';
import { extractMasterFromSheet, type ParsedMasterResult } from '../utils/excel';

interface MasterColumnMapperModalProps {
  workbook: XLSX.WorkBook;
  initialParsed: ParsedMasterResult;
  onApply: (parsed: ParsedMasterResult) => void;
  onClose: () => void;
}

export const MasterColumnMapperModal: React.FC<MasterColumnMapperModalProps> = ({
  workbook,
  initialParsed,
  onApply,
  onClose,
}) => {
  const [sheetName, setSheetName] = useState(initialParsed.activeSheet);
  const [headerRowIndex, setHeaderRowIndex] = useState(initialParsed.headerRowIndex);
  const [codeIdx, setCodeIdx] = useState(initialParsed.detectedColumns.codeIdx);
  const [nameIdx, setNameIdx] = useState(initialParsed.detectedColumns.nameIdx);
  const [crtIdx, setCrtIdx] = useState(initialParsed.detectedColumns.crtIdx);
  const [boxPerCrtIdx, setBoxPerCrtIdx] = useState(initialParsed.detectedColumns.boxPerCrtIdx);
  const [boxIdx, setBoxIdx] = useState(initialParsed.detectedColumns.boxIdx);
  const [pakIdx, setPakIdx] = useState(initialParsed.detectedColumns.pakIdx);

  const sheetHeaders = useMemo(() => {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[sheetName], {
      header: 1,
      defval: '',
    });
    const row = rows[headerRowIndex] || [];
    return row.map((x, idx) => {
      const label = String(x ?? '').replace(/\s+/g, ' ').trim();
      return label || `Kolom ${idx + 1}`;
    });
  }, [workbook, sheetName, headerRowIndex]);

  const previewParsed = useMemo(() => {
    return extractMasterFromSheet(workbook, sheetName, {
      headerRowIndex,
      codeIdx,
      nameIdx,
      crtIdx,
      boxPerCrtIdx,
      boxIdx,
      pakIdx,
    });
  }, [workbook, sheetName, headerRowIndex, codeIdx, nameIdx, crtIdx, boxPerCrtIdx, boxIdx, pakIdx]);

  const handleSheetChange = (nextSheet: string) => {
    setSheetName(nextSheet);
    const auto = extractMasterFromSheet(workbook, nextSheet);
    setHeaderRowIndex(auto.headerRowIndex);
    setCodeIdx(auto.detectedColumns.codeIdx);
    setNameIdx(auto.detectedColumns.nameIdx);
    setCrtIdx(auto.detectedColumns.crtIdx);
    setBoxPerCrtIdx(auto.detectedColumns.boxPerCrtIdx);
    setBoxIdx(auto.detectedColumns.boxIdx);
    setPakIdx(auto.detectedColumns.pakIdx);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Sesuaikan Kolom File Master Item
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cocokkan kolom Isi Karton dan Jml Box per Karton / Pcs per Box.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Sheet Excel
              </label>
              <select
                value={sheetName}
                onChange={(e) => handleSheetChange(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {workbook.SheetNames.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Baris Header (mulai 1)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={headerRowIndex + 1}
                onChange={(e) => setHeaderRowIndex(Math.max(0, (Number(e.target.value) || 1) - 1))}
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Kode Item (productid)
              </label>
              <select
                value={codeIdx}
                onChange={(e) => setCodeIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Nama Barang
              </label>
              <select
                value={nameIdx}
                onChange={(e) => setNameIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Isi Karton (Pcs/Crt)
              </label>
              <select
                value={crtIdx}
                onChange={(e) => setCrtIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>-- Tidak ada --</option>
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Jml Box per Karton
              </label>
              <select
                value={boxPerCrtIdx}
                onChange={(e) => setBoxPerCrtIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>-- Tidak ada --</option>
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Pcs/Box Langsung (opsional)
              </label>
              <select
                value={boxIdx}
                onChange={(e) => setBoxIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>-- Tidak ada --</option>
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Kolom Pcs/Pak Langsung (opsional)
              </label>
              <select
                value={pakIdx}
                onChange={(e) => setPakIdx(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value={-1}>-- Tidak ada --</option>
                {sheetHeaders.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            Terdeteksi: <strong>{previewParsed.nameCount}</strong> nama item ·{' '}
            <strong>{previewParsed.conversionCount}</strong> item dengan konversi CTN / BOX / PAK
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => {
                onApply(previewParsed);
                onClose();
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
            >
              Terapkan Kolom Master
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
