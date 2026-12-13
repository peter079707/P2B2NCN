import type { DORow, ItemConversion, RouteEntry } from '../types';

export const SAMPLE_NAMES: Record<string, string> = {
  '307877': 'AMO CSD STW 200ml GT (12btl)',
  'SKU-1002': 'NEXTAR BROW CHO 27GGT(12pcsx8ib)',
  'SKU-1003': 'Kopi Susu Gula Aren (10schx12rcg)',
  'SKU-1004': 'Teh Melati Botol 350ml (24btl)',
  'SKU-1005': 'Mie Instan Goreng Spesial 85g (40pcs)',
  'SKU-1006': 'Permen Mint Segar (50pcsx12pak)',
};

export const SAMPLE_CONVERSIONS: Record<string, ItemConversion> = {
  'SKU-1005': { crt: 40, pak: 10 },
};

export const SAMPLE_ROUTE_MAP = (): Map<string, RouteEntry> => {
  const m = new Map<string, RouteEntry>();
  m.set('C001042', {
    consignee: 'C001042',
    kendaraan: 'B 9142 UXV',
    sopir: 'Hendra Wijaya',
    rit: '1',
    kategori: 'Box Sedang',
    urutan: '1',
    tokoNama: 'Toko Sumber Makmur Jaya',
  });
  m.set('C001089', {
    consignee: 'C001089',
    kendaraan: 'B 9142 UXV',
    sopir: 'Hendra Wijaya',
    rit: '1',
    kategori: 'Box Sedang',
    urutan: '2',
    tokoNama: 'Minimarket Bintang Timur',
  });
  m.set('C002115', {
    consignee: 'C002115',
    kendaraan: 'B 9480 KXT',
    sopir: 'Rudi Hartono',
    rit: '1',
    kategori: 'Engkel',
    urutan: '1',
    tokoNama: 'Grosir Berkah Abadi',
  });
  m.set('C002304', {
    consignee: 'C002304',
    kendaraan: 'B 9480 KXT',
    sopir: 'Rudi Hartono',
    rit: '2',
    kategori: 'Engkel',
    urutan: '1',
    tokoNama: 'Swalayan Harapan Baru',
  });
  return m;
};

export const SAMPLE_DO_ROWS: DORow[] = [
  { doId: 'DO-2612-001', docType: 'ZWE1', storeCode: 'C001042', itemCode: '307877', qty: 19, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-001', docType: 'ZWE1', storeCode: 'C001042', itemCode: 'SKU-1002', qty: 108, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-002', docType: 'ZRP1', storeCode: 'C001042', itemCode: 'SKU-1003', qty: 35, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-003', docType: 'ZWE1', storeCode: 'C001089', itemCode: 'SKU-1002', qty: 115, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-003', docType: 'ZWE1', storeCode: 'C001089', itemCode: 'SKU-1004', qty: 30, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-004', docType: 'ZWE1', storeCode: 'C001089', itemCode: 'SKU-1005', qty: 95, uom: 'PCS', route: 'RT-BARAT-01', statusId: '4' },
  { doId: 'DO-2612-005', docType: 'ZWE1', storeCode: 'C002115', itemCode: '307877', qty: 36, uom: 'PCS', route: 'RT-TIMUR-02', statusId: '4' },
  { doId: 'DO-2612-005', docType: 'ZWE1', storeCode: 'C002115', itemCode: 'SKU-1003', qty: 250, uom: 'PCS', route: 'RT-TIMUR-02', statusId: '4' },
  { doId: 'DO-2612-006', docType: 'ZRP1', storeCode: 'C002115', itemCode: 'SKU-1006', qty: 750, uom: 'PCS', route: 'RT-TIMUR-02', statusId: '4' },
  { doId: 'DO-2612-007', docType: 'ZWE1', storeCode: 'C002304', itemCode: 'SKU-1002', qty: 90, uom: 'PCS', route: 'RT-TIMUR-02', statusId: '4' },
  { doId: 'DO-2612-007', docType: 'ZWE1', storeCode: 'C002304', itemCode: 'SKU-1005', qty: 160, uom: 'PCS', route: 'RT-TIMUR-02', statusId: '4' },
  { doId: 'DO-2612-008', docType: 'ZWE1', storeCode: 'C003099', itemCode: 'SKU-1004', qty: 54, uom: 'PCS', route: 'RT-SELATAN-03', statusId: '4' },
  { doId: 'DO-2612-008', docType: 'ZRP1', storeCode: 'C003099', itemCode: 'SKU-1006', qty: 200, uom: 'PCS', route: 'RT-SELATAN-03', statusId: '4' },
  { doId: 'DO-2612-009', docType: 'ZWE1', storeCode: 'C003099', itemCode: '307877', qty: 18, uom: 'PCS', route: 'RT-SELATAN-03', statusId: '21' },
  { doId: 'DO-2612-010', docType: 'ZWE1', storeCode: 'C001042', itemCode: 'SKU-1005', qty: 40, uom: 'PCS', route: 'RT-BARAT-01', statusId: '9' },
];
