export type ScanTargetMode =
  | 'auto'
  | 'traceability'
  | 'product'
  | 'qty'
  | 'supplier'
  | 'confirmation'
  | 'of'
  | 'lotDate';

export interface GaliaDraftBuffer {
  productRef: string;
  productDesignation: string;
  traceabilityNumber: string;
  qtyTotal: number;
  supplierRef: string;
  supplierCode: string;
  confirmationNumber: string;
  manufacturingOrder: string;
  lotDate: string;
  scannedBarcodes: string[];
}

export interface ParsedBarcodeResult {
  raw: string;
  detectedField: Exclude<ScanTargetMode, 'auto'>;
  label: string;
  cleanValue: string;
  designationHint?: string;
}

const KNOWN_PRODUCT_DESIGNATIONS: Record<string, string> = {
  '745L77405R': '745L77405R CAL PLC HBT AV G BJI EPS35-I',
  '745L77406R': '745L77406R CAL PLC HBT AV D BJI EPS35-I',
  '8201654321': '8201654321 FAISCEAU PLANCHE BORD LHD',
  '9814203180': '9814203180 SUPPORT CAPTEUR RADAR AV',
};

export function lookupProductDesignation(
  ref: string,
  customCatalog?: Record<string, string>,
): string {
  const norm = ref.trim().toUpperCase();
  if (!norm) return '';
  if (customCatalog && customCatalog[norm]) return customCatalog[norm];
  if (KNOWN_PRODUCT_DESIGNATIONS[norm]) return KNOWN_PRODUCT_DESIGNATIONS[norm];
  return '';
}

function normalizeDateCandidate(raw: string): string | null {
  const clean = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
    const [dd, mm, yyyy] = clean.split('/');
    return `${yyyy}-${mm}-${dd}`;
  }
  if (/^\d{6}$/.test(clean)) {
    // YYMMDD (GALIA D/16D format)
    const yy = Number(clean.slice(0, 2));
    const mm = clean.slice(2, 4);
    const dd = clean.slice(4, 6);
    if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
      return `${2000 + yy}-${mm}-${dd}`;
    }
  }
  if (/^\d{8}$/.test(clean)) {
    // YYYYMMDD
    const yyyy = Number(clean.slice(0, 4));
    const mm = Number(clean.slice(4, 6));
    const dd = Number(clean.slice(6, 8));
    if (yyyy >= 2020 && yyyy <= 2035 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
      return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
    }
  }
  return null;
}

export function parseGaliaBarcode(
  rawInput: string,
  targetMode: ScanTargetMode = 'auto',
  customCatalog?: Record<string, string>,
): ParsedBarcodeResult {
  const raw = rawInput.trim();
  const upper = raw.toUpperCase();

  const makeResult = (
    detectedField: Exclude<ScanTargetMode, 'auto'>,
    label: string,
    cleanValue: string,
  ): ParsedBarcodeResult => {
    const designationHint =
      detectedField === 'product'
        ? lookupProductDesignation(cleanValue, customCatalog)
        : undefined;
    return { raw, detectedField, label, cleanValue, designationHint };
  };

  // Explicit target override
  if (targetMode !== 'auto') {
    if (targetMode === 'qty') {
      const stripped = upper.replace(/^[Q]/, '').replace(/\s*PCE$/i, '').trim();
      const numMatch = stripped.match(/\d+/);
      return makeResult('qty', 'Quantité (Q)', numMatch ? numMatch[0] : stripped);
    }
    if (targetMode === 'product') {
      const val = upper.startsWith('1P') && upper.length > 5
        ? upper.slice(2)
        : upper.startsWith('P') && upper.length > 5
          ? upper.slice(1)
          : upper;
      return makeResult('product', 'ID Client / Produit (P)', val);
    }
    if (targetMode === 'supplier') {
      const val = upper.startsWith('30S')
        ? upper.slice(3)
        : upper.startsWith('V') && upper.length > 4
          ? upper.slice(1)
          : upper;
      return makeResult('supplier', 'Réf. Fournisseur (30S)', val);
    }
    if (targetMode === 'confirmation') {
      return makeResult('confirmation', 'N° Confirmation', upper);
    }
    if (targetMode === 'of') {
      return makeResult('of', 'Ordre de fabrication', upper);
    }
    if (targetMode === 'lotDate') {
      const cleaned = upper.replace(/^(16D|D)/, '');
      return makeResult('lotDate', 'Date lot (D)', normalizeDateCandidate(cleaned) || raw);
    }
    const val = /^(H|S|1T|M|G)[A-Z0-9]{5,}$/.test(upper)
      ? upper.replace(/^(1T|H|S|M|G)/, '')
      : upper;
    return makeResult('traceability', 'N° Traçabilité / Lot (H)', val);
  }

  // Auto-detection for GALIA / Odette / VDA automotive labels
  if (upper.startsWith('30S') && upper.length > 3) {
    return makeResult('supplier', 'Réf. Fournisseur (30S)', upper.slice(3));
  }
  if (/^1P[A-Z0-9._/-]{4,}$/.test(upper)) {
    return makeResult('product', 'ID Client / Produit (1P)', upper.slice(2));
  }
  if (/^P[A-Z0-9._/-]{4,}$/.test(upper)) {
    return makeResult('product', 'ID Client / Produit (P)', upper.slice(1));
  }
  if (/^Q\d+(\s*PCE)?$/.test(upper)) {
    const qty = upper.replace(/^Q/, '').replace(/\s*PCE$/, '').trim();
    return makeResult('qty', 'Quantité (Q)', qty);
  }
  if (/^\d+\s*PCE$/.test(upper)) {
    return makeResult('qty', 'Quantité (Q)', upper.replace(/\s*PCE$/, '').trim());
  }
  if (/^(16D|D)(\d{6}|\d{8}|\d{4}-\d{2}-\d{2})$/.test(upper)) {
    const dStr = upper.replace(/^(16D|D)/, '');
    return makeResult('lotDate', 'Date lot (D)', normalizeDateCandidate(dStr) || dStr);
  }
  if (/^(H|1T|S)\d{6,}$/.test(upper)) {
    return makeResult('traceability', 'N° Lot / Série (H)', upper.replace(/^(1T|H|S)/, ''));
  }
  if (/^V[A-Z0-9]{4,}$/.test(upper)) {
    return makeResult('supplier', 'Fournisseur (V)', upper.slice(1));
  }

  // Unprefixed automotive label barcodes (as printed on GALIA box labels)
  const dateGuess = normalizeDateCandidate(raw);
  if (dateGuess) {
    return makeResult('lotDate', 'Date lot', dateGuess);
  }

  // Alphanumeric client part ID (e.g. 745L77405R, 8201-654-321, A2059001234, etc.)
  if (/^[0-9A-Z][0-9A-Z._/-]{4,24}$/.test(upper) && /[A-Z]/.test(upper) && /\d/.test(upper)) {
    return makeResult('product', 'ID Client / Produit (P)', upper);
  }

  // Small integer (1..9999) => package quantity (e.g. 40 PCE)
  if (/^\d{1,4}$/.test(upper)) {
    return makeResult('qty', 'Quantité', String(Number(upper)));
  }

  // 7 digits (e.g. 2949991 Réf Fournisseur 30S)
  if (/^\d{7}$/.test(upper)) {
    return makeResult('supplier', 'Réf. Fournisseur (30S)', upper);
  }

  // 8 digits (e.g. 11248290 N° confirmation or 52791507 Ordre de fabrication)
  if (/^\d{8}$/.test(upper)) {
    return makeResult('confirmation', 'N° Confirmation / OF', upper);
  }

  // 9+ digits (e.g. 52791507208 N° lot (H))
  if (/^\d{9,}$/.test(upper)) {
    return makeResult('traceability', 'N° Lot / Traçabilité (H)', upper);
  }

  // Fallback to traceability / serial number
  return makeResult('traceability', 'N° Traçabilité / Série', raw);
}

export function applyParsedBarcodeToDraft(
  draft: GaliaDraftBuffer,
  parsed: ParsedBarcodeResult,
  fallbackDesignation?: string,
): GaliaDraftBuffer {
  const next: GaliaDraftBuffer = {
    ...draft,
    scannedBarcodes: draft.scannedBarcodes.includes(parsed.raw)
      ? draft.scannedBarcodes
      : [...draft.scannedBarcodes, parsed.raw],
  };

  switch (parsed.detectedField) {
    case 'product': {
      const cleanId = parsed.cleanValue.trim();
      const matchingFallback =
        fallbackDesignation &&
        fallbackDesignation.trim().toUpperCase().startsWith(cleanId.toUpperCase())
          ? fallbackDesignation.trim()
          : '';
      next.productRef = cleanId;
      next.productDesignation =
        parsed.designationHint || matchingFallback || cleanId;
      break;
    }
    case 'qty': {
      const q = Math.max(0, Number(parsed.cleanValue) || 0);
      next.qtyTotal = q;
      break;
    }
    case 'traceability':
      next.traceabilityNumber = parsed.cleanValue;
      break;
    case 'supplier':
      next.supplierRef = parsed.cleanValue;
      break;
    case 'confirmation':
      next.confirmationNumber = parsed.cleanValue;
      break;
    case 'of':
      next.manufacturingOrder = parsed.cleanValue;
      break;
    case 'lotDate':
      next.lotDate = parsed.cleanValue;
      break;
  }

  return next;
}

export function createEmptyDraft(
  defaultDate: string,
  defaultProductRef = '',
  customCatalog?: Record<string, string>,
): GaliaDraftBuffer {
  return {
    productRef: defaultProductRef,
    productDesignation: lookupProductDesignation(defaultProductRef, customCatalog) || defaultProductRef,
    traceabilityNumber: '',
    qtyTotal: 0,
    supplierRef: '',
    supplierCode: '',
    confirmationNumber: '',
    manufacturingOrder: '',
    lotDate: defaultDate,
    scannedBarcodes: [],
  };
}
