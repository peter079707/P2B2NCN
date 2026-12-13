import type {
  ConversionPart,
  ConversionResult,
  ItemConversion,
  UnitBreakdown,
} from '../types';

export const round2 = (n: number): number => Math.round(n * 100) / 100;

export const fmtNum = (n: number): string => {
  const val = round2(n);
  return val.toLocaleString('id-ID', { maximumFractionDigits: 2 });
};

export function emptyBreakdown(): UnitBreakdown {
  return { CTN: 0, BOX: 0, PAK: 0, RCG: 0, PCS: 0, OTHER: {} };
}

export function addBreakdown(target: UnitBreakdown, source: UnitBreakdown): UnitBreakdown {
  target.CTN += source.CTN;
  target.BOX += source.BOX;
  target.PAK += source.PAK;
  target.RCG += source.RCG;
  target.PCS += source.PCS;
  for (const [k, v] of Object.entries(source.OTHER)) {
    target.OTHER[k] = (target.OTHER[k] || 0) + v;
  }
  return target;
}

export function formatBreakdown(b: UnitBreakdown): string {
  const parts: string[] = [];
  if (b.CTN) parts.push(`${fmtNum(b.CTN)} CTN`);
  if (b.BOX) parts.push(`${fmtNum(b.BOX)} BOX`);
  if (b.PAK) parts.push(`${fmtNum(b.PAK)} PAK`);
  if (b.RCG) parts.push(`${fmtNum(b.RCG)} RCG`);
  for (const [unit, qty] of Object.entries(b.OTHER)) {
    if (qty) parts.push(`${fmtNum(qty)} ${unit}`);
  }
  if (b.PCS) parts.push(`${fmtNum(b.PCS)} PCS`);
  return parts.join(' · ');
}

export function breakdownToParts(b: UnitBreakdown): ConversionPart[] {
  const parts: ConversionPart[] = [];
  if (b.CTN) parts.push({ unit: 'CTN', qty: round2(b.CTN) });
  if (b.BOX) parts.push({ unit: 'BOX', qty: round2(b.BOX) });
  if (b.PAK) parts.push({ unit: 'PAK', qty: round2(b.PAK) });
  if (b.RCG) parts.push({ unit: 'RCG', qty: round2(b.RCG) });
  for (const [unit, qty] of Object.entries(b.OTHER)) {
    if (qty) parts.push({ unit, qty: round2(qty) });
  }
  if (b.PCS) parts.push({ unit: 'PCS', qty: round2(b.PCS) });
  return parts;
}

const UNIT_PRIORITY: Record<string, number> = {
  CTN: 5,
  BOX: 4,
  PAK: 3,
  RCG: 2,
};

export interface TierDef {
  unit: string;
  pcs: number;
}

export function getSortedTiers(conv?: ItemConversion): TierDef[] {
  if (!conv) return [];
  const tiers: TierDef[] = [];
  if (conv.crt && conv.crt > 0) tiers.push({ unit: 'CTN', pcs: conv.crt });
  if (conv.box && conv.box > 0) tiers.push({ unit: 'BOX', pcs: conv.box });
  if (conv.pak && conv.pak > 0) tiers.push({ unit: 'PAK', pcs: conv.pak });
  if (conv.rcg && conv.rcg > 0) tiers.push({ unit: 'RCG', pcs: conv.rcg });
  if (conv.custom && conv.custom.length > 0) {
    for (const c of conv.custom) {
      const unitName = c.unit.trim().toUpperCase();
      if (unitName && unitName !== 'PCS' && c.pcs > 0) {
        tiers.push({ unit: unitName, pcs: c.pcs });
      }
    }
  }
  // Sort largest pcs per unit first; tie-break by standard hierarchy
  return tiers.sort((a, b) => {
    if (b.pcs !== a.pcs) return b.pcs - a.pcs;
    return (UNIT_PRIORITY[b.unit] || 0) - (UNIT_PRIORITY[a.unit] || 0);
  });
}

const WEIGHT_VOL_RE = /^(?:g|gr|gram|kg|mg|ml|l|ltr|liter|oz|cm|mm|m)$/i;
const BASE_PIECE_RE = /^(?:pcs?|btl|botol|bks|bungkus|b|sch|sachet|sct|cup|klg|kaleng|pouch|tube|bar|stick|bag)?$/i;
const INNER_UNIT_MAP: Record<string, 'box' | 'pak' | 'rcg'> = {
  ib: 'box',
  inner: 'box',
  box: 'box',
  boks: 'box',
  bx: 'box',
  pak: 'pak',
  pac: 'pak',
  pack: 'pak',
  pck: 'pak',
  rcg: 'rcg',
  renceng: 'rcg',
  rc: 'rcg',
};

/**
 * Extracts packaging hierarchy from SKU names like:
 * - "AMO CSD STW 200ml GT (12btl)" -> { crt: 12 }
 * - "NEXTAR BROW CHO 27GGT(12pcsx8ib)" -> { crt: 96, box: 12 }
 * - "KOPI (10schx12rcg)" -> { crt: 120, rcg: 10 }
 */
export function parsePackagingFromName(name: string): ItemConversion | null {
  if (!name) return null;

  // 1. Look inside parentheses first: e.g. (12pcsx8ib), (8ib x 12pcs), (12btl), (24pcs)
  const parenMatches = Array.from(name.matchAll(/\(([^)]+)\)/g));
  for (let i = parenMatches.length - 1; i >= 0; i--) {
    const inside = parenMatches[i][1].trim();

    // Two-tier format: A [unitA] x B [unitB]
    const twoTier = inside.match(
      /^(\d+(?:[.,]\d+)?)\s*([a-zA-Z]*)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z]*)$/i
    );
    if (twoTier) {
      const n1 = Number(twoTier[1].replace(',', '.'));
      const u1 = twoTier[2].toLowerCase();
      const n2 = Number(twoTier[3].replace(',', '.'));
      const u2 = twoTier[4].toLowerCase();

      if (
        !WEIGHT_VOL_RE.test(u1) &&
        !WEIGHT_VOL_RE.test(u2) &&
        n1 > 0 &&
        n2 > 0
      ) {
        const inner1 = INNER_UNIT_MAP[u1];
        const inner2 = INNER_UNIT_MAP[u2];

        // Case A: 12pcs x 8ib (first is pcs per inner, second is inner count per ctn)
        if (!inner1 && inner2 && BASE_PIECE_RE.test(u1)) {
          return {
            crt: round2(n1 * n2),
            [inner2]: round2(n1),
          };
        }
        // Case B: 8ib x 12pcs (first is inner count per ctn, second is pcs per inner)
        if (inner1 && !inner2 && BASE_PIECE_RE.test(u2)) {
          return {
            crt: round2(n1 * n2),
            [inner1]: round2(n2),
          };
        }
        // Case C: Both have no unit (e.g. "(12x8)"), only accept if at least one is <= 100
        if (!u1 && !u2 && n1 <= 200 && n2 <= 200) {
          return {
            crt: round2(n1 * n2),
            box: round2(n1),
          };
        }
      }
    }

    // Single-tier format inside parens: e.g. (12btl), (24pcs), (12)
    const oneTier = inside.match(/^(\d+)\s*([a-zA-Z]*)$/);
    if (oneTier) {
      const n = Number(oneTier[1]);
      const u = oneTier[2].toLowerCase();
      if (!WEIGHT_VOL_RE.test(u) && !INNER_UNIT_MAP[u] && BASE_PIECE_RE.test(u) && n > 1 && n <= 1000) {
        return { crt: n };
      }
    }
  }

  // 2. Fallback without parentheses if explicit two-tier packaging tokens exist (e.g. "12pcsx8ib")
  const bareTwoTier = name.match(
    /\b(\d+)\s*(pcs?|btl|sch|sct|bks)\s*[x×*]\s*(\d+)\s*(ib|box|pak|pack|rcg)\b/i
  );
  if (bareTwoTier) {
    const pcsPerInner = Number(bareTwoTier[1]);
    const innerCount = Number(bareTwoTier[3]);
    const innerKey = INNER_UNIT_MAP[bareTwoTier[4].toLowerCase()];
    if (pcsPerInner > 0 && innerCount > 0 && innerKey) {
      return {
        crt: pcsPerInner * innerCount,
        [innerKey]: pcsPerInner,
      };
    }
  }

  return null;
}

export function hasConversionValues(conv?: ItemConversion): boolean {
  if (!conv) return false;
  return Boolean(
    (conv.crt && conv.crt > 0) ||
      (conv.box && conv.box > 0) ||
      (conv.pak && conv.pak > 0) ||
      (conv.rcg && conv.rcg > 0) ||
      (conv.custom && conv.custom.length > 0)
  );
}

export function resolveItemConversion(
  itemCode: string,
  conversions: Record<string, ItemConversion>,
  names: Record<string, string>,
  autoFromName: boolean
): { conv: ItemConversion | undefined; source: 'master' | 'name' | 'none' } {
  const manual = conversions[itemCode];
  if (hasConversionValues(manual)) {
    return { conv: manual, source: 'master' };
  }
  if (autoFromName && names[itemCode]) {
    const parsed = parsePackagingFromName(names[itemCode]);
    if (parsed) {
      return { conv: parsed, source: 'name' };
    }
  }
  return { conv: undefined, source: 'none' };
}

export function normalizeUom(rawUom: string): string {
  const u = rawUom.trim().toUpperCase();
  if (['PCS', 'PC', 'EA', 'EACH', 'UNIT', 'BTL'].includes(u)) return 'PCS';
  if (['CTN', 'CRT', 'KRT', 'KARTON', 'CARTON'].includes(u)) return 'CTN';
  if (['BOX', 'BX', 'BOKS', 'IB'].includes(u)) return 'BOX';
  if (['PAK', 'PAC', 'PACK', 'PCK'].includes(u)) return 'PAK';
  if (['RCG', 'RENCENG', 'RC'].includes(u)) return 'RCG';
  return u;
}

export function toBasePcs(
  qty: number,
  rawUom: string,
  conv?: ItemConversion
): number | null {
  const uom = normalizeUom(rawUom);
  if (uom === 'PCS') return qty;
  if (!conv) return null;

  if (uom === 'CTN' && conv.crt && conv.crt > 0) return qty * conv.crt;
  if (uom === 'BOX') {
    if (conv.box && conv.box > 0) return qty * conv.box;
    if (conv.pak && conv.pak > 0) return qty * conv.pak;
  }
  if (uom === 'PAK') {
    if (conv.pak && conv.pak > 0) return qty * conv.pak;
    if (conv.box && conv.box > 0) return qty * conv.box;
  }
  if (uom === 'RCG' && conv.rcg && conv.rcg > 0) return qty * conv.rcg;

  if (conv.custom) {
    const found = conv.custom.find((c) => c.unit.trim().toUpperCase() === uom && c.pcs > 0);
    if (found) return qty * found.pcs;
  }
  return null;
}

export function convertQty(
  qty: number,
  rawUom: string,
  conv?: ItemConversion,
  tolerance = 1
): ConversionResult {
  const breakdown = emptyBreakdown();

  if (!conv) {
    // Even without master conversion, track raw UOM into breakdown if standard
    const norm = normalizeUom(rawUom);
    if (norm === 'CTN') breakdown.CTN = qty;
    else if (norm === 'BOX') breakdown.BOX = qty;
    else if (norm === 'PAK') breakdown.PAK = qty;
    else if (norm === 'RCG') breakdown.RCG = qty;
    else if (norm === 'PCS') breakdown.PCS = qty;
    else if (norm && norm !== '-') breakdown.OTHER[norm] = qty;

    return {
      convertible: false,
      totalPcs: norm === 'PCS' ? qty : null,
      parts: [],
      breakdown,
      gapPcs: 0,
      formatted: '',
    };
  }

  const basePcs = toBasePcs(qty, rawUom, conv);
  if (basePcs === null) {
    const norm = normalizeUom(rawUom);
    if (norm && norm !== '-') breakdown.OTHER[norm] = qty;
    return {
      convertible: false,
      totalPcs: null,
      parts: [],
      breakdown,
      gapPcs: 0,
      formatted: '',
    };
  }

  const tiers = getSortedTiers(conv);
  if (!tiers.length) {
    breakdown.PCS = round2(basePcs);
    return {
      convertible: false,
      totalPcs: round2(basePcs),
      parts: [],
      breakdown,
      gapPcs: 0,
      formatted: '',
    };
  }

  let remaining = basePcs;
  let gapPcs = 0;
  const parts: ConversionPart[] = [];

  for (const tier of tiers) {
    if (remaining <= 0) break;
    if (tier.pcs <= 0) continue;

    let count = Math.floor(remaining / tier.pcs + 1e-9);
    remaining = round2(remaining - count * tier.pcs);
    if (remaining < 0) remaining = 0;

    if (tolerance < 1 && tier.pcs > 1 && remaining > 0 && remaining >= tier.pcs * tolerance) {
      count += 1;
      gapPcs = round2(gapPcs + (tier.pcs - remaining));
      remaining = 0;
    }

    if (count > 0) {
      parts.push({ unit: tier.unit, qty: count });
      if (tier.unit === 'CTN') breakdown.CTN += count;
      else if (tier.unit === 'BOX') breakdown.BOX += count;
      else if (tier.unit === 'PAK') breakdown.PAK += count;
      else if (tier.unit === 'RCG') breakdown.RCG += count;
      else breakdown.OTHER[tier.unit] = (breakdown.OTHER[tier.unit] || 0) + count;
    }
  }

  if (remaining > 0 || parts.length === 0) {
    const rem = round2(remaining);
    parts.push({ unit: 'PCS', qty: rem });
    breakdown.PCS += rem;
  }

  const mainText = parts.map((p) => `${fmtNum(p.qty)} ${p.unit}`).join(' ');
  const formatted = gapPcs > 0 ? `${mainText} (kurang ${fmtNum(gapPcs)} PCS)` : mainText;

  return {
    convertible: true,
    totalPcs: round2(basePcs),
    parts,
    breakdown,
    gapPcs,
    formatted,
  };
}

export const DOC_TYPE_LABELS: Record<string, string> = {
  ZWE1: 'P2B2',
  ZRP1: 'CN',
};

export function formatDocType(docType: string): string {
  const alias = DOC_TYPE_LABELS[docType];
  return alias ? `${docType} (${alias})` : docType;
}
