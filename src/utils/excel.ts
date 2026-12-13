import * as XLSX from 'xlsx';
import type {
  ArmadaGroup,
  DORow,
  FlatLine,
  ItemConversion,
  ItemSummary,
  RouteEntry,
  StoreGroup,
} from '../types';
import {
  convertQty,
  fmtNum,
  formatBreakdown,
  formatDocType,
  resolveItemConversion,
} from './conversion';

export interface ParsedDOResult {
  rows: DORow[];
  rawCount: number;
  canceledCount: number;
  completedCount: number;
  sheetNames: string[];
  activeSheet: string;
}

function getField(obj: Record<string, unknown>, candidates: string[]): string {
  for (const key of candidates) {
    if (obj[key] !== undefined && obj[key] !== '') {
      return String(obj[key]).trim();
    }
  }
  return '';
}

export function readWorkbook(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, { type: 'array' });
}

export function parseDOWorkbook(wb: XLSX.WorkBook, sheetName?: string): ParsedDOResult {
  const activeSheet = sheetName && wb.Sheets[sheetName] ? sheetName : wb.SheetNames[0];
  const sheet = wb.Sheets[activeSheet];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const parsed: DORow[] = [];
  for (const r of json) {
    const norm: Record<string, unknown> = {};
    for (const k of Object.keys(r)) {
      norm[k.trim().toLowerCase()] = r[k];
    }

    const doId = getField(norm, ['delivery order id', 'do id', 'no do', 'no. do', 'delivery order']);
    const docType = getField(norm, ['doc type id', 'doc type', 'tipe dokumen', 'tipe']).toUpperCase();
    const storeCode = getField(norm, ['sold to customer id', 'customer id', 'kode toko', 'sold to', 'consignee']);
    const itemCode = getField(norm, ['product id', 'kode item', 'item id', 'sku', 'material']);
    const qtyRaw = getField(norm, ['qty', 'quantity', 'jumlah']);
    const qty = Number(String(qtyRaw).replace(/,/g, '')) || 0;
    const uom = getField(norm, ['uom id', 'uom', 'satuan']) || 'PCS';
    const route = getField(norm, ['route', 'rute']);
    const statusId = getField(norm, ['status id', 'status']);

    if (storeCode && itemCode && docType) {
      parsed.push({
        doId: doId || '-',
        docType,
        storeCode,
        itemCode,
        qty,
        uom: uom.toUpperCase(),
        route,
        statusId,
      });
    }
  }

  const canceledCount = parsed.filter((r) => r.statusId === '21').length;
  const completedCount = parsed.filter((r) => r.statusId === '9').length;

  return {
    rows: parsed,
    rawCount: parsed.length,
    canceledCount,
    completedCount,
    sheetNames: wb.SheetNames,
    activeSheet,
  };
}

export function parseRouteWorkbook(wb: XLSX.WorkBook): Map<string, RouteEntry> {
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const map = new Map<string, RouteEntry>();

  for (const r of json) {
    const norm: Record<string, unknown> = {};
    for (const k of Object.keys(r)) {
      norm[k.trim().toLowerCase()] = r[k];
    }
    const consignee = getField(norm, ['consignee', 'kode toko', 'sold to customer id', 'customer id']);
    if (!consignee || map.has(consignee)) continue;

    map.set(consignee, {
      consignee,
      kendaraan: getField(norm, ['kendaraan', 'armada', 'nopol', 'plat']),
      sopir: getField(norm, ['sopir', 'driver', 'pengemudi']),
      rit: getField(norm, ['rit', 'trip']),
      kategori: getField(norm, ['kategori', 'category']),
      urutan: getField(norm, ['urutan', 'urut', 'seq']),
      tokoNama: getField(norm, ['toko', 'nama toko', 'customer name', 'outlet']),
    });
  }

  return map;
}

export interface ParsedMasterResult {
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  nameCount: number;
  conversionCount: number;
  sheetNames: string[];
  activeSheet: string;
  headers: string[];
  headerRowIndex: number;
  detectedColumns: {
    codeIdx: number;
    nameIdx: number;
    crtIdx: number;
    boxPerCrtIdx: number;
    pakIdx: number;
    boxIdx: number;
    rcgIdx: number;
  };
}

export function parseNumberCell(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const s = String(val ?? '').trim();
  if (!s) return 0;
  const match = s.match(/-?\d+(?:[.,]\d+)?/);
  if (!match) return 0;
  let numStr = match[0];
  if (/^\d{1,3}(,\d{3})+$/.test(s)) {
    numStr = s.replace(/,/g, '');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    numStr = s.replace(/\./g, '');
  } else {
    numStr = numStr.replace(',', '.');
  }
  const n = Number(numStr);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function extractMasterFromSheet(
  wb: XLSX.WorkBook,
  sheetName?: string,
  overrideCols?: {
    headerRowIndex?: number;
    codeIdx?: number;
    nameIdx?: number;
    crtIdx?: number;
    boxPerCrtIdx?: number;
    pakIdx?: number;
    boxIdx?: number;
    rcgIdx?: number;
  }
): ParsedMasterResult {
  let activeSheet =
    sheetName && wb.Sheets[sheetName]
      ? sheetName
      : wb.SheetNames.find((s) => /master/i.test(s)) || '';

  if (!activeSheet) {
    activeSheet =
      wb.SheetNames.find((s) => {
        const preview = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[s], {
          header: 1,
          defval: '',
        });
        return preview.slice(0, 15).some((r) =>
          r.some((cell) =>
            /isi\s*karton|jml\s*box|pcs\s*[\/\\\-]?\s*(crt|ctn|box|pak)|productid/i.test(
              String(cell)
            )
          )
        );
      }) || wb.SheetNames[0];
  }

  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[activeSheet], {
    header: 1,
    defval: '',
  });

  if (rows.length < 2) {
    return {
      names: {},
      conversions: {},
      nameCount: 0,
      conversionCount: 0,
      sheetNames: wb.SheetNames,
      activeSheet,
      headers: [],
      headerRowIndex: 0,
      detectedColumns: {
        codeIdx: 0,
        nameIdx: 1,
        crtIdx: -1,
        boxPerCrtIdx: -1,
        pakIdx: -1,
        boxIdx: -1,
        rcgIdx: -1,
      },
    };
  }

  let headerIdx =
    overrideCols?.headerRowIndex !== undefined
      ? overrideCols.headerRowIndex
      : rows.slice(0, 20).findIndex((r) =>
          r.some((cell) =>
            /pcs\s*[\/\\\-]?\s*(crt|ctn|krt|box|pak|rcg)|isi\s*karton|\b(crt|ctn|karton|isi\s*ctn|isi\s*crt|qty\s*ctn)\b/i.test(
              String(cell)
            )
          )
        );
  if (headerIdx < 0) {
    headerIdx = rows.slice(0, 20).findIndex(
      (r) =>
        r.some((cell) => /kode|code|product|material|sku|plu/i.test(String(cell))) &&
        r.some((cell) => /nama|name|desc|deskripsi/i.test(String(cell)))
    );
  }
  if (headerIdx < 0) headerIdx = 0;

  const rawHeaders = (rows[headerIdx] || []).map((x, idx) => {
    const label = String(x ?? '').replace(/\s+/g, ' ').trim();
    return label || `Kolom ${idx + 1}`;
  });
  const headers = rawHeaders.map((x) => x.toLowerCase());

  let codeIdx =
    overrideCols?.codeIdx !== undefined
      ? overrideCols.codeIdx
      : headers.findIndex((h) => /kode|code|product|material|item\s*id|sku|plu/.test(h));
  let nameIdx =
    overrideCols?.nameIdx !== undefined
      ? overrideCols.nameIdx
      : headers.findIndex((h) => /nama|name|desc|deskripsi|uraian/.test(h));
  if (codeIdx < 0) codeIdx = 0;
  if (nameIdx < 0 || nameIdx === codeIdx) nameIdx = codeIdx === 0 ? 1 : 0;

  // Detect "Jml Box per Karton" / "Box/Crt" / "Pak per Karton" BEFORE crtIdx so it doesn't collide with crtIdx!
  const boxPerCrtIdx =
    overrideCols?.boxPerCrtIdx !== undefined
      ? overrideCols.boxPerCrtIdx
      : headers.findIndex(
          (h, idx) =>
            idx !== codeIdx &&
            idx !== nameIdx &&
            /(?:jml|jumlah|qty|isi)?\s*(box|boks|pak|pack)\s*(?:per|\/|\\)\s*(crt|ctn|krt|karton|carton)/.test(
              h
            )
        );

  const rcgPerBoxIdx = headers.findIndex((h) =>
    /(rcg|renceng)\s*(?:per|\/|\\)\s*(box|pak)/.test(h)
  );

  const crtIdx =
    overrideCols?.crtIdx !== undefined
      ? overrideCols.crtIdx
      : headers.findIndex(
          (h, idx) =>
            idx !== codeIdx &&
            idx !== nameIdx &&
            idx !== boxPerCrtIdx &&
            (/pcs\s*(?:per|[\/\\\-])?\s*(crt|ctn|krt|karton|carton)/.test(h) ||
              /(isi|qty|jumlah|conv|konversi)\s*(?:per|[\/\\\-])?\s*(crt|ctn|krt|karton|carton)/.test(
                h
              ) ||
              /^(crt|ctn|krt|karton|carton)$/.test(h) ||
              /\b(crt|ctn|krt|karton)\b/.test(h))
        );

  const detectedBoxIdx =
    overrideCols?.boxIdx !== undefined
      ? overrideCols.boxIdx
      : headers.findIndex(
          (h, idx) =>
            idx !== codeIdx &&
            idx !== nameIdx &&
            idx !== crtIdx &&
            idx !== boxPerCrtIdx &&
            idx !== rcgPerBoxIdx &&
            (/pcs\s*(?:per|[\/\\\-])?\s*(box|boks)/.test(h) ||
              /(isi|qty|jumlah|conv|konversi)\s*(?:per|[\/\\\-])?\s*(box|boks)/.test(h) ||
              /^(box|boks)$/.test(h))
        );

  const detectedPakIdx =
    overrideCols?.pakIdx !== undefined
      ? overrideCols.pakIdx
      : headers.findIndex(
          (h, idx) =>
            idx !== codeIdx &&
            idx !== nameIdx &&
            idx !== crtIdx &&
            idx !== boxPerCrtIdx &&
            idx !== rcgPerBoxIdx &&
            (/pcs\s*(?:per|[\/\\\-])?\s*(pak|pac|pack|pck)/.test(h) ||
              /(isi|qty|jumlah|conv|konversi)\s*(?:per|[\/\\\-])?\s*(pak|pac|pack|pck)/.test(h) ||
              /^(pak|pac|pack|pck)$/.test(h) ||
              /\b(pak|pac|pack)\b/.test(h))
        );

  const rcgIdx =
    overrideCols?.rcgIdx !== undefined
      ? overrideCols.rcgIdx
      : headers.findIndex(
          (h, idx) =>
            idx !== codeIdx &&
            idx !== nameIdx &&
            idx !== crtIdx &&
            idx !== boxPerCrtIdx &&
            idx !== rcgPerBoxIdx &&
            (/pcs\s*(?:per|[\/\\\-])?\s*(rcg|renceng)/.test(h) ||
              /(isi|qty|jumlah)\s*(?:per|[\/\\\-])?\s*(rcg|renceng)/.test(h) ||
              /^(rcg|renceng)$/.test(h))
        );

  const names: Record<string, string> = {};
  const conversions: Record<string, ItemConversion> = {};
  let nameCount = 0;
  let conversionCount = 0;

  for (const r of rows.slice(headerIdx + 1)) {
    const code = String(r[codeIdx] ?? '').trim();
    if (!code) continue;

    const name = String(r[nameIdx] ?? '').trim();
    if (name) {
      names[code] = name;
      nameCount++;
    }

    let crt = crtIdx >= 0 ? parseNumberCell(r[crtIdx]) : 0;
    let pak = detectedPakIdx >= 0 ? parseNumberCell(r[detectedPakIdx]) : 0;
    let box = detectedBoxIdx >= 0 ? parseNumberCell(r[detectedBoxIdx]) : 0;
    const rcg = rcgIdx >= 0 ? parseNumberCell(r[rcgIdx]) : 0;

    const boxPerCrt = boxPerCrtIdx >= 0 ? parseNumberCell(r[boxPerCrtIdx]) : 0;
    const rcgPerBox = rcgPerBoxIdx >= 0 ? parseNumberCell(r[rcgPerBoxIdx]) : 0;

    // 1. If Isi Karton (crt) & Jml Box per Karton (boxPerCrt) are provided:
    //    e.g., Isi Karton = 96, Jml Box per Karton = 8 -> Pcs per Box = 96 / 8 = 12
    //    e.g., Isi Karton = 60, Jml Box per Karton = 60 -> 60 / 60 = 1 (no inner box!)
    if (crt > 0 && boxPerCrt > 0 && box === 0 && pak === 0) {
      const pcsPerBox = Math.round((crt / boxPerCrt) * 100) / 100;
      if (pcsPerBox > 1) {
        box = pcsPerBox;
      }
    }

    // 2. If Pcs/Box & Box/Crt are provided without Isi Karton -> derive crt
    if (!box && !pak && rcg > 0 && rcgPerBox > 0) {
      box = rcg * rcgPerBox;
    }
    if (!crt && boxPerCrt > 0) {
      if (box > 0) crt = box * boxPerCrt;
      else if (pak > 0) crt = pak * boxPerCrt;
    }

    if (crt || box || pak || rcg) {
      conversions[code] = {
        ...(crt > 0 ? { crt } : {}),
        ...(box > 0 ? { box } : {}),
        ...(pak > 0 ? { pak } : {}),
        ...(rcg > 0 ? { rcg } : {}),
      };
      conversionCount++;
    }
  }

  return {
    names,
    conversions,
    nameCount,
    conversionCount,
    sheetNames: wb.SheetNames,
    activeSheet,
    headers: rawHeaders,
    headerRowIndex: headerIdx,
    detectedColumns: {
      codeIdx,
      nameIdx,
      crtIdx,
      boxPerCrtIdx,
      pakIdx: detectedPakIdx,
      boxIdx: detectedBoxIdx,
      rcgIdx,
    },
  };
}

export function parseMasterWorkbook(wb: XLSX.WorkBook): ParsedMasterResult {
  return extractMasterFromSheet(wb);
}

export function exportMasterTemplate(
  names: Record<string, string>,
  conversions: Record<string, ItemConversion>,
  itemCodes?: string[]
): void {
  const keys = Array.from(
    new Set([...(itemCodes || []), ...Object.keys(names), ...Object.keys(conversions)])
  ).sort();

  const data = [
    ['Kode Item', 'Nama Item', 'Pcs/Crt (CTN)', 'Pcs/Box (BOX)', 'Pcs/Pak (PAK)', 'Pcs/Rcg (RCG)'],
    ...keys.map((code) => {
      const c = conversions[code] || {};
      return [
        code,
        names[code] || '',
        c.crt || '',
        c.box || '',
        c.pak || '',
        c.rcg || '',
      ];
    }),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(data), 'Master Item');
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  downloadBlob(
    new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'Master_Item_Konversi.xlsx'
  );
}

export function exportDOWorkbook(params: {
  selectedDocTypes: string[];
  stores: StoreGroup[];
  items: ItemSummary[];
  armadas: ArmadaGroup[];
  flat: FlatLine[];
  names: Record<string, string>;
  conversions: Record<string, ItemConversion>;
  autoFromName: boolean;
  tolerance: number;
  hasRoute: boolean;
}): void {
  const {
    selectedDocTypes,
    stores,
    items,
    armadas,
    flat,
    names,
    conversions,
    autoFromName,
    tolerance,
    hasRoute,
  } = params;

  const getConv = (code: string) =>
    resolveItemConversion(code, conversions, names, autoFromName).conv;

  const wb = XLSX.utils.book_new();

  // Sheet 1: Per Toko (Detail)
  const w1 = [
    [
      'Kode Toko',
      'Nama Toko',
      'Kendaraan',
      'Sopir',
      'Rit',
      'Urutan',
      'Route',
      'Tipe',
      'Kode Item',
      'Nama Item',
      'Qty Asli',
      'UOM Asli',
      'Konversi Lengkap',
      'CTN',
      'BOX',
      'PAK',
      'RCG',
      'PCS',
    ],
    ...flat.map((x) => {
      const cv = convertQty(x.qty, x.uom, getConv(x.itemCode), tolerance);
      return [
        x.storeCode,
        x.storeName || '',
        x.armada?.kendaraan || '',
        x.armada?.sopir || '',
        x.armada?.rit || '',
        x.armada?.urutan || '',
        x.route,
        formatDocType(x.docType),
        x.itemCode,
        names[x.itemCode] || '',
        x.qty,
        x.uom,
        cv.formatted || `${fmtNum(x.qty)} ${x.uom}`,
        cv.breakdown.CTN || 0,
        cv.breakdown.BOX || 0,
        cv.breakdown.PAK || 0,
        cv.breakdown.RCG || 0,
        cv.breakdown.PCS || 0,
      ];
    }),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(w1), 'Per Toko');

  // Sheet 2: Rekap Item
  const w2 = [
    [
      'Kode Item',
      'Nama Item',
      'Total Qty',
      'UOM',
      'Konversi Lengkap',
      'CTN',
      'BOX',
      'PAK',
      'RCG',
      'PCS',
      'Jumlah Toko',
      'Jumlah DO',
    ],
    ...items.map((x) => {
      const cv = convertQty(x.qty, x.uom, getConv(x.itemCode), tolerance);
      return [
        x.itemCode,
        names[x.itemCode] || '',
        x.qty,
        x.uom,
        cv.formatted || `${fmtNum(x.qty)} ${x.uom}`,
        cv.breakdown.CTN || 0,
        cv.breakdown.BOX || 0,
        cv.breakdown.PAK || 0,
        cv.breakdown.RCG || 0,
        cv.breakdown.PCS || 0,
        x.storeCount,
        x.doCount,
      ];
    }),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(w2), 'Rekap Item');

  // Sheet 3: Ringkasan Toko
  const w3 = [
    [
      'Kode Toko',
      'Nama Toko',
      'Kendaraan',
      'Rit',
      'Route',
      'Jumlah DO',
      'Total Baris',
      'Ringkasan Konversi',
      'CTN',
      'BOX',
      'PAK',
      'RCG',
      'PCS',
    ],
    ...stores.map((s) => [
      s.storeCode,
      s.armada?.tokoNama || '',
      s.armada?.kendaraan || '',
      s.armada?.rit || '',
      s.routes.join(', '),
      s.doIds.length,
      s.lines.length,
      formatBreakdown(s.convertedBreakdown) || '-',
      s.convertedBreakdown.CTN || 0,
      s.convertedBreakdown.BOX || 0,
      s.convertedBreakdown.PAK || 0,
      s.convertedBreakdown.RCG || 0,
      s.convertedBreakdown.PCS || 0,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(w3), 'Ringkasan Toko');

  // Sheet 4 & 5: Per Armada
  if (hasRoute) {
    const armadaKey = (x: FlatLine) =>
      x.armada
        ? `${x.armada.kendaraan}|${x.armada.rit.padStart(3, '0')}|${x.armada.urutan.padStart(4, '0')}`
        : '~';

    const sortedFlat = [...flat].sort(
      (a, b) => armadaKey(a).localeCompare(armadaKey(b)) || a.storeCode.localeCompare(b.storeCode)
    );

    const w4 = [
      [
        'Kendaraan',
        'Sopir',
        'Rit',
        'Urutan',
        'Kode Toko',
        'Nama Toko',
        'Tipe',
        'Kode Item',
        'Nama Item',
        'Qty Asli',
        'UOM Asli',
        'Konversi Lengkap',
        'CTN',
        'BOX',
        'PAK',
        'RCG',
        'PCS',
      ],
      ...sortedFlat.map((x) => {
        const cv = convertQty(x.qty, x.uom, getConv(x.itemCode), tolerance);
        return [
          x.armada?.kendaraan || 'Belum ada armada',
          x.armada?.sopir || '',
          x.armada?.rit || '',
          x.armada?.urutan || '',
          x.storeCode,
          x.armada?.tokoNama || '',
          formatDocType(x.docType),
          x.itemCode,
          names[x.itemCode] || '',
          x.qty,
          x.uom,
          cv.formatted || `${fmtNum(x.qty)} ${x.uom}`,
          cv.breakdown.CTN || 0,
          cv.breakdown.BOX || 0,
          cv.breakdown.PAK || 0,
          cv.breakdown.RCG || 0,
          cv.breakdown.PCS || 0,
        ];
      }),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(w4), 'Per Armada Detail');

    const w5: (string | number)[][] = [
      [
        'Kendaraan',
        'Sopir',
        'Rit',
        'Tipe',
        'Kode Item',
        'Nama Item',
        'Total Qty',
        'UOM',
        'Konversi Muatan',
        'CTN',
        'BOX',
        'PAK',
        'RCG',
        'PCS',
        'Jumlah Toko',
      ],
    ];
    for (const a of armadas) {
      for (const item of a.consolidatedItems) {
        const cv = convertQty(item.qty, item.uom, getConv(item.itemCode), tolerance);
        w5.push([
          a.kendaraan,
          a.sopir,
          a.rit,
          formatDocType(item.docType),
          item.itemCode,
          names[item.itemCode] || '',
          item.qty,
          item.uom,
          cv.formatted || `${fmtNum(item.qty)} ${item.uom}`,
          cv.breakdown.CTN || 0,
          cv.breakdown.BOX || 0,
          cv.breakdown.PAK || 0,
          cv.breakdown.RCG || 0,
          cv.breakdown.PCS || 0,
          item.storeCount,
        ]);
      }
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(w5), 'Rekap Muatan Armada');
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  const suffix = selectedDocTypes.length ? selectedDocTypes.join('_') : 'ALL';
  downloadBlob(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `DO_${suffix}_Konversi.xlsx`
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
