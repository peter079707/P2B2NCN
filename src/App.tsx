import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  FileSpreadsheet,
  Moon,
  Route as RouteIcon,
  Search,
  SlidersHorizontal,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type {
  ArmadaGroup,
  DORow,
  FlatLine,
  ItemConversion,
  ItemSummary,
  RouteEntry,
  SortMode,
  StoreGroup,
  ViewTab,
} from './types';
import {
  addBreakdown,
  convertQty,
  emptyBreakdown,
  fmtNum,
  formatBreakdown,
  formatDocType,
  hasConversionValues,
  resolveItemConversion,
} from './utils/conversion';
import {
  exportDOWorkbook,
  parseDOWorkbook,
  parseMasterWorkbook,
  parseRouteWorkbook,
  readWorkbook,
  type ParsedMasterResult,
} from './utils/excel';
import {
  SAMPLE_CONVERSIONS,
  SAMPLE_DO_ROWS,
  SAMPLE_NAMES,
  SAMPLE_ROUTE_MAP,
} from './utils/sampleData';
import {
  ArmadaGroupingView,
  FlatDataView,
  ItemRecapView,
  StoreGroupingView,
} from './components/WorkspaceViews';
import { MasterManagerView } from './components/MasterManagerView';
import { QuickEditItemModal } from './components/QuickEditItemModal';
import { MasterColumnMapperModal } from './components/MasterColumnMapperModal';

const STORAGE_NAMES_KEY = 'nama_item';
const STORAGE_CONV_KEY = 'konv_item';
const STORAGE_THEME_KEY = 'doflow_theme';

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Master item names & unit conversions (persisted)
  const [names, setNames] = useState<Record<string, string>>(() =>
    loadJsonStorage<Record<string, string>>(STORAGE_NAMES_KEY, {})
  );
  const [conversions, setConversions] = useState<Record<string, ItemConversion>>(() =>
    loadJsonStorage<Record<string, ItemConversion>>(STORAGE_CONV_KEY, {})
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_NAMES_KEY, JSON.stringify(names));
    } catch {
      // ignore
    }
  }, [names]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONV_KEY, JSON.stringify(conversions));
    } catch {
      // ignore
    }
  }, [conversions]);

  // DO Workbook & parsed rows
  const [doWorkbook, setDoWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [doFilename, setDoFilename] = useState<string>('');
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState<string>('');
  const [allDoRows, setAllDoRows] = useState<DORow[]>([]);
  const [statusCounts, setStatusCounts] = useState<{ canceled: number; completed: number }>({
    canceled: 0,
    completed: 0,
  });
  const [excludeClosedStatus, setExcludeClosedStatus] = useState<boolean>(true);
  const [selectedDocTypes, setSelectedDocTypes] = useState<string[]>([]);

  // Route Usulan map
  const [routeMap, setRouteMap] = useState<Map<string, RouteEntry>>(() => new Map());
  const [routeMessage, setRouteMessage] = useState<string>('');
  const [armadaFilter, setArmadaFilter] = useState<string>('ALL');

  // Master upload status & column mapper
  const [masterMessage, setMasterMessage] = useState<string>('');
  const [masterWorkbook, setMasterWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [masterInitialParsed, setMasterInitialParsed] = useState<ParsedMasterResult | null>(null);
  const [showMasterMapper, setShowMasterMapper] = useState<boolean>(false);

  // Quick edit modal state
  const [quickEditTarget, setQuickEditTarget] = useState<{
    itemCode: string;
    qty: number;
    uom: string;
  } | null>(null);

  const [doError, setDoError] = useState<string>('');
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Navigation & filter state
  const [view, setView] = useState<ViewTab>('toko');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortMode>('kode');
  const [tolerance, setTolerance] = useState<number>(0.9);
  const [autoFromName, setAutoFromName] = useState<boolean>(true);

  const doInputRef = useRef<HTMLInputElement>(null);
  const routeInputRef = useRef<HTMLInputElement>(null);
  const masterInputRef = useRef<HTMLInputElement>(null);

  // Active rows after Status 21/9 filter
  const statusFilteredRows = useMemo(() => {
    if (!excludeClosedStatus) return allDoRows;
    return allDoRows.filter((r) => r.statusId !== '21' && r.statusId !== '9');
  }, [allDoRows, excludeClosedStatus]);

  // Available doc types & counts
  const docTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of statusFilteredRows) {
      counts[r.docType] = (counts[r.docType] || 0) + 1;
    }
    return counts;
  }, [statusFilteredRows]);

  const availableDocTypes = useMemo(
    () => Object.keys(docTypeCounts).sort(),
    [docTypeCounts]
  );

  // Core aggregation & conversion calculation
  const computed = useMemo(() => {
    const selectedSet = new Set(selectedDocTypes);
    const ql = searchQuery.trim().toLowerCase();

    const filtered = statusFilteredRows.filter((r) => {
      if (!selectedSet.has(r.docType)) return false;
      const arm = routeMap.get(r.storeCode);
      if (armadaFilter === 'NONE' && arm) return false;
      if (armadaFilter !== 'ALL' && armadaFilter !== 'NONE' && arm?.kendaraan !== armadaFilter) {
        return false;
      }
      if (!ql) return true;
      const itemName = names[r.itemCode] || '';
      const storeName = arm?.tokoNama || '';
      const vehicle = arm?.kendaraan || '';
      return (
        r.storeCode.toLowerCase().includes(ql) ||
        r.itemCode.toLowerCase().includes(ql) ||
        itemName.toLowerCase().includes(ql) ||
        storeName.toLowerCase().includes(ql) ||
        r.doId.toLowerCase().includes(ql) ||
        vehicle.toLowerCase().includes(ql)
      );
    });

    const storeMap = new Map<
      string,
      {
        storeCode: string;
        routes: Set<string>;
        doIds: Set<string>;
        linesMap: Map<
          string,
          { docType: string; itemCode: string; uom: string; qty: number; doIds: Set<string> }
        >;
        rawTotals: Record<string, number>;
        sumQty: number;
      }
    >();

    const itemMap = new Map<
      string,
      { itemCode: string; uom: string; qty: number; stores: Set<string>; dos: Set<string> }
    >();

    const uniqueDos = new Set<string>();
    const uniqueItems = new Set<string>();
    const globalRawTotals: Record<string, number> = {};

    for (const r of filtered) {
      uniqueDos.add(r.doId);
      uniqueItems.add(r.itemCode);
      globalRawTotals[r.uom] = (globalRawTotals[r.uom] || 0) + r.qty;

      let st = storeMap.get(r.storeCode);
      if (!st) {
        st = {
          storeCode: r.storeCode,
          routes: new Set(),
          doIds: new Set(),
          linesMap: new Map(),
          rawTotals: {},
          sumQty: 0,
        };
        storeMap.set(r.storeCode, st);
      }
      if (r.route) st.routes.add(r.route);
      st.doIds.add(r.doId);
      st.sumQty += r.qty;
      st.rawTotals[r.uom] = (st.rawTotals[r.uom] || 0) + r.qty;

      const lineKey = `${r.docType}|${r.itemCode}|${r.uom}`;
      let line = st.linesMap.get(lineKey);
      if (!line) {
        line = {
          docType: r.docType,
          itemCode: r.itemCode,
          uom: r.uom,
          qty: 0,
          doIds: new Set(),
        };
        st.linesMap.set(lineKey, line);
      }
      line.qty += r.qty;
      line.doIds.add(r.doId);

      const itemKey = `${r.itemCode}|${r.uom}`;
      let it = itemMap.get(itemKey);
      if (!it) {
        it = {
          itemCode: r.itemCode,
          uom: r.uom,
          qty: 0,
          stores: new Set(),
          dos: new Set(),
        };
        itemMap.set(itemKey, it);
      }
      it.qty += r.qty;
      it.stores.add(r.storeCode);
      it.dos.add(r.doId);
    }

    const globalBreakdown = emptyBreakdown();

    const stores: StoreGroup[] = Array.from(storeMap.values()).map((st) => {
      const armada = routeMap.get(st.storeCode) || null;
      const lines = Array.from(st.linesMap.values())
        .map((l) => ({
          docType: l.docType,
          itemCode: l.itemCode,
          uom: l.uom,
          qty: l.qty,
          doIds: Array.from(l.doIds).sort(),
        }))
        .sort((a, b) => a.docType.localeCompare(b.docType) || a.itemCode.localeCompare(b.itemCode));

      const convertedBreakdown = emptyBreakdown();
      let totalPcs = 0;
      for (const l of lines) {
        const resolved = resolveItemConversion(l.itemCode, conversions, names, autoFromName);
        const cv = convertQty(l.qty, l.uom, resolved.conv, tolerance);
        addBreakdown(convertedBreakdown, cv.breakdown);
        if (cv.totalPcs !== null) totalPcs += cv.totalPcs;
      }
      addBreakdown(globalBreakdown, convertedBreakdown);

      return {
        storeCode: st.storeCode,
        routes: Array.from(st.routes).sort(),
        doIds: Array.from(st.doIds).sort(),
        lines,
        rawTotals: st.rawTotals,
        sumQty: st.sumQty,
        totalPcs,
        convertedBreakdown,
        armada,
      };
    });

    const armadaKey = (s: StoreGroup) =>
      s.armada
        ? `${s.armada.kendaraan}|${s.armada.rit.padStart(3, '0')}|${s.armada.urutan.padStart(4, '0')}`
        : '~';

    stores.sort((a, b) => {
      if (sortBy === 'qty') return b.sumQty - a.sumQty || a.storeCode.localeCompare(b.storeCode);
      if (sortBy === 'ctn') {
        return (
          b.convertedBreakdown.CTN - a.convertedBreakdown.CTN ||
          b.totalPcs - a.totalPcs ||
          a.storeCode.localeCompare(b.storeCode)
        );
      }
      if (sortBy === 'do') {
        return b.doIds.length - a.doIds.length || a.storeCode.localeCompare(b.storeCode);
      }
      if (sortBy === 'armada') {
        return armadaKey(a).localeCompare(armadaKey(b)) || a.storeCode.localeCompare(b.storeCode);
      }
      return a.storeCode.localeCompare(b.storeCode);
    });

    const items: ItemSummary[] = Array.from(itemMap.values())
      .map((it) => ({
        itemCode: it.itemCode,
        uom: it.uom,
        qty: it.qty,
        storeCount: it.stores.size,
        doCount: it.dos.size,
      }))
      .sort((a, b) => a.itemCode.localeCompare(b.itemCode) || a.uom.localeCompare(b.uom));

    const flat: FlatLine[] = [];
    for (const st of stores) {
      const routeJoined = st.routes.join(', ');
      for (const line of st.lines) {
        flat.push({
          storeCode: st.storeCode,
          storeName: st.armada?.tokoNama || '',
          route: routeJoined,
          armada: st.armada,
          docType: line.docType,
          itemCode: line.itemCode,
          qty: line.qty,
          uom: line.uom,
          doCount: line.doIds.length,
        });
      }
    }

    // Group per Armada
    const armMap = new Map<
      string,
      {
        key: string;
        kendaraan: string;
        sopir: string;
        rit: string;
        kategori: string;
        stores: StoreGroup[];
        rawTotals: Record<string, number>;
        convertedBreakdown: ReturnType<typeof emptyBreakdown>;
        itemAgg: Map<
          string,
          { docType: string; itemCode: string; uom: string; qty: number; stores: Set<string> }
        >;
      }
    >();

    for (const st of stores) {
      const key = st.armada ? `${st.armada.kendaraan}|${st.armada.rit}` : '~';
      let arm = armMap.get(key);
      if (!arm) {
        arm = {
          key,
          kendaraan: st.armada ? st.armada.kendaraan : 'Belum ada armada',
          sopir: st.armada?.sopir || '',
          rit: st.armada?.rit || '',
          kategori: st.armada?.kategori || '',
          stores: [],
          rawTotals: {},
          convertedBreakdown: emptyBreakdown(),
          itemAgg: new Map(),
        };
        armMap.set(key, arm);
      }
      arm.stores.push(st);
      for (const [u, v] of Object.entries(st.rawTotals)) {
        arm.rawTotals[u] = (arm.rawTotals[u] || 0) + v;
      }
      addBreakdown(arm.convertedBreakdown, st.convertedBreakdown);

      for (const l of st.lines) {
        const k = `${l.docType}|${l.itemCode}|${l.uom}`;
        let agg = arm.itemAgg.get(k);
        if (!agg) {
          agg = {
            docType: l.docType,
            itemCode: l.itemCode,
            uom: l.uom,
            qty: 0,
            stores: new Set(),
          };
          arm.itemAgg.set(k, agg);
        }
        agg.qty += l.qty;
        agg.stores.add(st.storeCode);
      }
    }

    const armadas: ArmadaGroup[] = Array.from(armMap.values())
      .map((a) => {
        a.stores.sort(
          (x, y) =>
            (Number(x.armada?.urutan) || 0) - (Number(y.armada?.urutan) || 0) ||
            x.storeCode.localeCompare(y.storeCode)
        );
        return {
          key: a.key,
          kendaraan: a.kendaraan,
          sopir: a.sopir,
          rit: a.rit,
          kategori: a.kategori,
          stores: a.stores,
          rawTotals: a.rawTotals,
          convertedBreakdown: a.convertedBreakdown,
          consolidatedItems: Array.from(a.itemAgg.values())
            .map((it) => ({
              docType: it.docType,
              itemCode: it.itemCode,
              uom: it.uom,
              qty: it.qty,
              storeCount: it.stores.size,
            }))
            .sort(
              (x, y) => x.docType.localeCompare(y.docType) || x.itemCode.localeCompare(y.itemCode)
            ),
        };
      })
      .sort((a, b) => {
        if (a.key === '~') return 1;
        if (b.key === '~') return -1;
        return `${a.kendaraan}|${a.rit.padStart(3, '0')}`.localeCompare(
          `${b.kendaraan}|${b.rit.padStart(3, '0')}`
        );
      });

    const missingArmadaCount = stores.filter((s) => !s.armada).length;
    const missingConversionCount = Array.from(uniqueItems).filter((code) => {
      const resolved = resolveItemConversion(code, conversions, names, autoFromName);
      return !hasConversionValues(resolved.conv);
    }).length;

    return {
      filtered,
      stores,
      items,
      flat,
      armadas,
      doCount: uniqueDos.size,
      uniqueItemCount: uniqueItems.size,
      globalRawTotals,
      globalBreakdown,
      missingArmadaCount,
      missingConversionCount,
    };
  }, [
    statusFilteredRows,
    selectedDocTypes,
    searchQuery,
    armadaFilter,
    routeMap,
    names,
    conversions,
    autoFromName,
    tolerance,
    sortBy,
  ]);

  const activeItemCodes = useMemo(() => {
    const s = new Set<string>();
    for (const r of statusFilteredRows) s.add(r.itemCode);
    return Array.from(s).sort();
  }, [statusFilteredRows]);

  const availableVehicles = useMemo(() => {
    const v = new Set<string>();
    routeMap.forEach((entry) => {
      if (entry.kendaraan) v.add(entry.kendaraan);
    });
    return Array.from(v).sort();
  }, [routeMap]);

  // Handlers
  const applyParsedDO = (
    rows: DORow[],
    filename: string,
    canceled: number,
    completed: number,
    sheets: string[],
    sheet: string
  ) => {
    if (rows.length === 0) {
      setDoError(
        'Kolom Doc Type ID, Sold To Customer ID, Product ID, dan Qty tidak ditemukan atau file kosong.'
      );
      return;
    }
    setDoError('');
    setDoFilename(filename);
    setAllDoRows(rows);
    setStatusCounts({ canceled, completed });
    setSheetNames(sheets);
    setActiveSheet(sheet);

    const active = excludeClosedStatus
      ? rows.filter((r) => r.statusId !== '21' && r.statusId !== '9')
      : rows;
    const types = Array.from(new Set(active.map((r) => r.docType))).sort();
    const defaults = ['ZWE1', 'ZRP1'].filter((t) => types.includes(t));
    setSelectedDocTypes(defaults.length > 0 ? defaults : types.slice(0, 1));
    if (view === 'master') setView('toko');
  };

  const handleUploadDO = async (file: File) => {
    setDoError('');
    try {
      const buf = await file.arrayBuffer();
      const wb = readWorkbook(buf);
      setDoWorkbook(wb);
      const parsed = parseDOWorkbook(wb);
      applyParsedDO(
        parsed.rows,
        file.name,
        parsed.canceledCount,
        parsed.completedCount,
        parsed.sheetNames,
        parsed.activeSheet
      );
    } catch {
      setDoError('Gagal membaca file Excel/CSV. Pastikan format file valid (.xlsx, .xls, atau .csv).');
    }
  };

  const handleSheetChange = (sheet: string) => {
    if (!doWorkbook) return;
    const parsed = parseDOWorkbook(doWorkbook, sheet);
    applyParsedDO(
      parsed.rows,
      doFilename,
      parsed.canceledCount,
      parsed.completedCount,
      parsed.sheetNames,
      parsed.activeSheet
    );
  };

  const handleUploadRoute = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = readWorkbook(buf);
      const map = parseRouteWorkbook(wb);
      if (map.size === 0) {
        setRouteMessage('Kolom Consignee dan Kendaraan tidak ditemukan di file route.');
        return;
      }
      setRouteMap(map);
      setArmadaFilter('ALL');
      const activeStores = new Set(
        statusFilteredRows
          .filter((r) => selectedDocTypes.includes(r.docType))
          .map((r) => r.storeCode)
      );
      const matched = Array.from(activeStores).filter((s) => map.has(s)).length;
      setRouteMessage(
        activeStores.size > 0
          ? `${map.size} toko di route · ${matched} dari ${activeStores.size} toko terpilih cocok`
          : `${map.size} toko route dimuat`
      );
      if (allDoRows.length > 0) setView('armada');
    } catch {
      setRouteMessage('Gagal membaca file Route Usulan.');
    }
  };

  const applyMasterParsed = (parsed: ParsedMasterResult) => {
    setNames((prev) => ({ ...prev, ...parsed.names }));
    setConversions((prev) => ({ ...prev, ...parsed.conversions }));
    setMasterMessage(
      `${parsed.nameCount} nama item dimuat · ${
        parsed.conversionCount > 0
          ? `${parsed.conversionCount} item CTN/PAK dimuat (Sheet: ${parsed.activeSheet})`
          : `0 kolom CTN/PAK terdeteksi di Sheet "${parsed.activeSheet}" — klik Sesuaikan Kolom`
      }`
    );
  };

  const handleUploadMaster = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = readWorkbook(buf);
      const parsed = parseMasterWorkbook(wb);
      setMasterWorkbook(wb);
      setMasterInitialParsed(parsed);
      applyMasterParsed(parsed);
      if (parsed.conversionCount === 0) {
        setShowMasterMapper(true);
      }
    } catch {
      setMasterMessage('Gagal membaca file Master Item.');
    }
  };

  const handleLoadSample = () => {
    setDoError('');
    setDoWorkbook(null);
    setNames((prev) => ({ ...SAMPLE_NAMES, ...prev }));
    setConversions((prev) => ({ ...SAMPLE_CONVERSIONS, ...prev }));
    const sampleRoutes = SAMPLE_ROUTE_MAP();
    setRouteMap(sampleRoutes);
    setRouteMessage(`${sampleRoutes.size} toko route contoh dimuat`);
    setMasterMessage(`${Object.keys(SAMPLE_CONVERSIONS).length} master konversi contoh dimuat`);
    applyParsedDO(SAMPLE_DO_ROWS, 'Contoh_DO_ZWE1_ZRP1.xlsx', 1, 1, ['Sheet1'], 'Sheet1');
    setView('toko');
  };

  const handleResetDO = () => {
    setDoWorkbook(null);
    setDoFilename('');
    setSheetNames([]);
    setActiveSheet('');
    setAllDoRows([]);
    setSelectedDocTypes([]);
    setSearchQuery('');
    setDoError('');
  };

  const handleUpdateName = (code: string, name: string) => {
    setNames((prev) => {
      const next = { ...prev };
      if (name.trim()) next[code] = name;
      else delete next[code];
      return next;
    });
  };

  const handleUpdateConversion = (code: string, conv: ItemConversion | null) => {
    setConversions((prev) => {
      const next = { ...prev };
      if (conv) next[code] = conv;
      else delete next[code];
      return next;
    });
  };

  const toggleDocType = (docType: string) => {
    setSelectedDocTypes((prev) =>
      prev.includes(docType) ? prev.filter((t) => t !== docType) : [...prev, docType]
    );
  };

  const hasData = allDoRows.length > 0;
  const globalRawString = Object.entries(computed.globalRawTotals)
    .map(([u, v]) => `${fmtNum(v)} ${u}`)
    .join(' · ');
  const globalConvertedString = formatBreakdown(computed.globalBreakdown);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Hidden File Inputs */}
      <input
        ref={doInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadDO(f);
          e.target.value = '';
        }}
      />
      <input
        ref={routeInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadRoute(f);
          e.target.value = '';
        }}
      />
      <input
        ref={masterInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleUploadMaster(f);
          e.target.value = '';
        }}
      />

      {/* TOP BAR (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setView('toko');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            DOFlow
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'toko', label: 'Per Toko' },
                { id: 'armada', label: 'Per Armada' },
                { id: 'item', label: 'Rekap Item' },
                { id: 'datar', label: 'Data Datar' },
                { id: 'master', label: 'Master Konversi' },
              ] as { id: ViewTab; label: string }[]
            ).map((nav) => (
              <button
                key={nav.id}
                type="button"
                onClick={() => setView(nav.id)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === nav.id
                    ? 'border-blue-600 text-slate-900 dark:text-slate-100 font-semibold'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {nav.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            {hasData ? (
              <button
                type="button"
                onClick={() =>
                  exportDOWorkbook({
                    selectedDocTypes,
                    stores: computed.stores,
                    items: computed.items,
                    armadas: computed.armadas,
                    flat: computed.flat,
                    names,
                    conversions,
                    autoFromName,
                    tolerance,
                    hasRoute: routeMap.size > 0,
                  })
                }
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ekspor Excel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => doInputRef.current?.click()}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Unggah File DO
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Mobile Tab Switcher */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1 no-print">
          {(
            [
              { id: 'toko', label: 'Per Toko' },
              { id: 'armada', label: 'Per Armada' },
              { id: 'item', label: 'Rekap Item' },
              { id: 'datar', label: 'Data Datar' },
              { id: 'master', label: 'Master Konversi' },
            ] as { id: ViewTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                view === tab.id
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Workspace Intake & File Sources Toolbar */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => doInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                {hasData ? `DO: ${doFilename}` : 'Pilih File DO (.xlsx)'}
              </button>

              {sheetNames.length > 1 && (
                <select
                  value={activeSheet}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
                  aria-label="Pilih sheet Excel"
                >
                  {sheetNames.map((s) => (
                    <option key={s} value={s}>
                      Sheet: {s}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => routeInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RouteIcon className="w-3.5 h-3.5 text-slate-500" />
                {routeMap.size > 0 ? `Route (${routeMap.size} toko)` : 'Unggah Route Usulan'}
              </button>

              <button
                type="button"
                onClick={() => masterInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500" />
                Master Item ({Object.keys(conversions).length} item)
              </button>

              {!hasData && (
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="px-3 py-2 text-xs font-medium rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Muat Data Contoh
                </button>
              )}

              {hasData && (
                <button
                  type="button"
                  onClick={handleResetDO}
                  title="Tutup file DO saat ini"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              {hasData && (
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums hidden sm:inline">
                  {allDoRows.length} baris dibaca
                  {statusCounts.canceled > 0 && ` · ${statusCounts.canceled} cancel (21)`}
                  {statusCounts.completed > 0 && ` · ${statusCounts.completed} complete (9)`}
                </span>
              )}
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                aria-label="Ganti tema tampilan"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {(doError || routeMessage || masterMessage) && (
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              {doError && <span className="text-red-600 dark:text-red-400 font-medium">{doError}</span>}
              {routeMessage && <span className="text-slate-600 dark:text-slate-400">{routeMessage}</span>}
              {masterMessage && <span className="text-slate-600 dark:text-slate-400">{masterMessage}</span>}
              {masterWorkbook && masterInitialParsed && (
                <button
                  type="button"
                  onClick={() => setShowMasterMapper(true)}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                >
                  Sesuaikan Kolom Master
                </button>
              )}
            </div>
          )}
        </section>

        {/* Empty Dropzone State (shown when no DO loaded and not on Master tab) */}
        {!hasData && view !== 'master' ? (
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleUploadDO(f);
            }}
            className={`bg-white dark:bg-slate-900 border-2 border-dashed rounded-xl p-10 sm:p-14 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="max-w-xl mx-auto space-y-4">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
                Proses Delivery Order & Konversi Satuan Otomatis
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Seret atau unggah file Delivery Order (.xlsx, .xls, .csv) untuk mengelompokkan ZWE1 (P2B2) dan ZRP1 (CN) per toko dan armada, lengkap dengan konversi otomatis dari PCS ke CTN, BOX, PAK, dan RCG.
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => doInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-4 h-4" />
                  Pilih File Delivery Order
                </button>
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Coba Dengan Data Contoh
                </button>
              </div>

              <div className="pt-6 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <div>
                  Kolom DO yang dikenali: Doc Type ID, Sold To Customer ID, Product ID, Qty, UOM ID, Delivery Order ID, Route, Status ID.
                </div>
                <div>
                  Master Item cukup memuat kolom Kode, Nama, Pcs/Crt (CTN), dan Pcs/Box atau Pcs/Pak (PAK).
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* Active DO Workspace Controls & KPIs */}
        {hasData && view !== 'master' && (
          <>
            {/* KPI Summary Grid */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Total Toko</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {computed.stores.length}
                </div>
                {routeMap.size > 0 && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                    {computed.missingArmadaCount > 0
                      ? `${computed.missingArmadaCount} tanpa armada`
                      : 'Semua cocok armada'}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Delivery Order</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {computed.doCount}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {computed.filtered.length} baris DO
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Item Unik</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {computed.uniqueItemCount}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {computed.missingConversionCount > 0
                    ? `${computed.missingConversionCount} belum ada isi CTN/PAK`
                    : 'Semua siap konversi'}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Total Qty Asli</div>
                <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 truncate">
                  {globalRawString || '0'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Sesuai UOM sumber
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3.5">
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Total Hasil Konversi
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 leading-snug">
                  {globalConvertedString || '-'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  CTN · BOX · PAK · RCG · PCS
                </div>
              </div>
            </section>

            {/* Filter & Conversion Controls Bar */}
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 no-print">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Doc Type Filter Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Tipe Dokumen:
                  </span>
                  {availableDocTypes.map((type) => {
                    const active = selectedDocTypes.includes(type);
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => toggleDocType(type)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-blue-50 border-blue-500 text-blue-800 dark:bg-blue-950/60 dark:border-blue-500 dark:text-blue-200 font-semibold'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                        }`}
                      >
                        {formatDocType(type)}{' '}
                        <span className="font-mono tabular-nums opacity-75">
                          ({docTypeCounts[type]})
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Status & Tolerance Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  {(statusCounts.canceled > 0 || statusCounts.completed > 0) && (
                    <button
                      type="button"
                      onClick={() => setExcludeClosedStatus((v) => !v)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        excludeClosedStatus
                          ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                          : 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200'
                      }`}
                    >
                      {excludeClosedStatus
                        ? 'Status 21 & 9 disembunyikan'
                        : 'Semua status ditampilkan'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setAutoFromName((v) => !v)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      autoFromName
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                    }`}
                    title="Otomatis membaca isi kemasan seperti (12btl) atau (12pcsx8ib) dari nama item"
                  >
                    {autoFromName ? 'Auto-baca nama item: Aktif' : 'Auto-baca nama item: Nonaktif'}
                  </button>

                  <div className="inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                    <select
                      value={tolerance}
                      onChange={(e) => setTolerance(Number(e.target.value))}
                      aria-label="Mode pembulatan konversi"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                    >
                      <option value={0.9}>Mendekati ≥90% → CTN / BOX / PAK</option>
                      <option value={0.85}>Mendekati ≥85% → CTN / BOX / PAK</option>
                      <option value={0.8}>Mendekati ≥80% → CTN / BOX / PAK</option>
                      <option value={0.95}>Mendekati ≥95% → CTN / BOX / PAK</option>
                      <option value={1}>Tepat (100% tanpa pembulatan)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Search, Armada Filter, and Sort */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kode toko, nama toko, kode item, nama item, no. DO, atau nopol armada..."
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                  />
                </div>

                {routeMap.size > 0 && (
                  <select
                    value={armadaFilter}
                    onChange={(e) => setArmadaFilter(e.target.value)}
                    aria-label="Filter armada"
                    className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                  >
                    <option value="ALL">Semua Armada</option>
                    <option value="NONE">Toko Tanpa Armada</option>
                    {availableVehicles.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                  aria-label="Urutkan tampilan"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                >
                  <option value="kode">Urut Kode Toko</option>
                  <option value="ctn">Urut CTN Terbanyak</option>
                  <option value="qty">Urut Qty Terbanyak</option>
                  <option value="do">Urut DO Terbanyak</option>
                  <option value="armada">Urut Armada & Rit</option>
                </select>
              </div>
            </section>
          </>
        )}

        {/* Active View Content */}
        {view === 'master' ? (
          <MasterManagerView
            names={names}
            conversions={conversions}
            activeItemCodes={activeItemCodes}
            autoFromName={autoFromName}
            tolerance={tolerance}
            onUpdateName={handleUpdateName}
            onUpdateConversion={handleUpdateConversion}
            onUploadMaster={handleUploadMaster}
            onClearMaster={() => {
              setNames({});
              setConversions({});
              setMasterMessage('Master item dan konversi dikosongkan.');
            }}
            masterStatusMessage={masterMessage}
          />
        ) : hasData ? (
          <>
            {view === 'toko' && (
              <StoreGroupingView
                stores={computed.stores}
                names={names}
                conversions={conversions}
                autoFromName={autoFromName}
                tolerance={tolerance}
                hasRoute={routeMap.size > 0}
                onQuickEditItem={(itemCode, qty, uom) =>
                  setQuickEditTarget({ itemCode, qty, uom })
                }
              />
            )}
            {view === 'armada' && (
              <ArmadaGroupingView
                armadas={computed.armadas}
                names={names}
                conversions={conversions}
                autoFromName={autoFromName}
                tolerance={tolerance}
                hasRoute={routeMap.size > 0}
                onUploadRouteClick={() => routeInputRef.current?.click()}
                onQuickEditItem={(itemCode, qty, uom) =>
                  setQuickEditTarget({ itemCode, qty, uom })
                }
              />
            )}
            {view === 'item' && (
              <ItemRecapView
                items={computed.items}
                names={names}
                conversions={conversions}
                autoFromName={autoFromName}
                tolerance={tolerance}
                onUpdateName={handleUpdateName}
                onUpdateConversion={handleUpdateConversion}
              />
            )}
            {view === 'datar' && (
              <FlatDataView
                flat={computed.flat}
                names={names}
                conversions={conversions}
                autoFromName={autoFromName}
                tolerance={tolerance}
              />
            )}
          </>
        ) : null}
      </main>

      {quickEditTarget && (
        <QuickEditItemModal
          itemCode={quickEditTarget.itemCode}
          initialName={names[quickEditTarget.itemCode] || ''}
          initialConv={conversions[quickEditTarget.itemCode]}
          sampleQty={quickEditTarget.qty}
          sampleUom={quickEditTarget.uom}
          tolerance={tolerance}
          onSave={(code, name, conv) => {
            handleUpdateName(code, name);
            handleUpdateConversion(code, conv);
          }}
          onClose={() => setQuickEditTarget(null)}
        />
      )}

      {showMasterMapper && masterWorkbook && masterInitialParsed && (
        <MasterColumnMapperModal
          workbook={masterWorkbook}
          initialParsed={masterInitialParsed}
          onApply={(parsed) => {
            setMasterInitialParsed(parsed);
            applyMasterParsed(parsed);
          }}
          onClose={() => setShowMasterMapper(false)}
        />
      )}
    </div>
  );
}
