export interface DORow {
  doId: string;
  docType: string;
  storeCode: string;
  itemCode: string;
  qty: number;
  uom: string;
  route: string;
  statusId: string;
}

export interface CustomUnitRatio {
  unit: string;
  pcs: number;
}

export interface ItemConversion {
  crt?: number; // Pcs per CTN / Karton
  box?: number; // Pcs per BOX
  pak?: number; // Pcs per PAK
  rcg?: number; // Pcs per RCG / Renceng
  custom?: CustomUnitRatio[];
}

export interface RouteEntry {
  consignee: string;
  kendaraan: string;
  sopir: string;
  rit: string;
  kategori: string;
  urutan: string;
  tokoNama: string;
}

export interface ConversionPart {
  unit: string;
  qty: number;
}

export interface UnitBreakdown {
  CTN: number;
  BOX: number;
  PAK: number;
  RCG: number;
  PCS: number;
  OTHER: Record<string, number>;
}

export interface ConversionResult {
  convertible: boolean;
  totalPcs: number | null;
  parts: ConversionPart[];
  breakdown: UnitBreakdown;
  gapPcs: number;
  formatted: string;
}

export interface StoreItemLine {
  docType: string;
  itemCode: string;
  uom: string;
  qty: number;
  doIds: string[];
}

export interface StoreGroup {
  storeCode: string;
  routes: string[];
  doIds: string[];
  lines: StoreItemLine[];
  rawTotals: Record<string, number>;
  sumQty: number;
  totalPcs: number;
  convertedBreakdown: UnitBreakdown;
  armada: RouteEntry | null;
}

export interface ItemSummary {
  itemCode: string;
  uom: string;
  qty: number;
  storeCount: number;
  doCount: number;
}

export interface ArmadaGroup {
  key: string;
  kendaraan: string;
  sopir: string;
  rit: string;
  kategori: string;
  stores: StoreGroup[];
  rawTotals: Record<string, number>;
  convertedBreakdown: UnitBreakdown;
  consolidatedItems: {
    docType: string;
    itemCode: string;
    uom: string;
    qty: number;
    storeCount: number;
  }[];
}

export interface FlatLine {
  storeCode: string;
  storeName: string;
  route: string;
  armada: RouteEntry | null;
  docType: string;
  itemCode: string;
  qty: number;
  uom: string;
  doCount: number;
}

export type ViewTab = 'ringkasan' | 'toko' | 'armada' | 'item' | 'datar' | 'master';
export type SortMode = 'kode' | 'qty' | 'ctn' | 'armada' | 'do';
