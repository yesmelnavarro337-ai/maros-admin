/**
 * Motor de SKUs de alta escala. Formato determinista y ultracompacto:
 *
 *   [CAT]-[PROD]-[ESTILO]-[MAT_OPT]-[COL]-[TAL]-[SUFIJO_OPT]
 *
 * Ejemplo: PIJ-STLU2B-SHBLD-ROJ-XL  (sufijo "-01" solo ante colisión en el lote)
 *
 * Determinista: mismos datos de entrada producen siempre el mismo SKU, así que
 * regenerar la matriz no renumera variantes existentes.
 */

export const MAX_SKU_LENGTH = 60;

export interface SkuInput {
  categoryName?: string | null;
  productName?: string | null;
  size?: string | null;
  colorName?: string | null;
  styleName?: string | null;
  materialName?: string | null;
}

/** Normaliza: sin tildes, mayúsculas, solo A-Z0-9. */
function normalizeCode(value?: string | null): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();
}

function shortHash(normalizedText: string): string {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let hash = 2166136261;
  for (let i = 0; i < normalizedText.length; i++) {
    hash ^= normalizedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const c1 = alphabet[hash % 36];
  const c2 = alphabet[Math.floor(hash / 36) % 36];
  return `${c1}${c2}`;
}

/** CAT: 3 letras de la primera palabra significativa de la categoría. */
export function categoryCode(categoryName?: string | null): string {
  const words = normalizeCode(categoryName).split(" ").filter(Boolean);
  const first = words[0] ?? "";
  return (first.slice(0, 3) || "GEN").padEnd(3, "X");
}

/** PROD: acrónimo de 4 letras + hash corto de 2 caracteres para evitar colisiones entre productos similares. */
export function productCode(productName?: string | null): string {
  const normalized = normalizeCode(productName);
  if (!normalized) return "PROD";

  const words = normalized.split(" ").filter(Boolean);
  let acronym = "PROD";
  if (words.length >= 4) acronym = words.slice(0, 4).map((w) => w[0]).join("");
  else if (words.length === 3) acronym = `${words[0][0]}${words[1][0]}${words[2].slice(0, 2)}`;
  else if (words.length === 2) acronym = `${words[0].slice(0, 2)}${words[1].slice(0, 2)}`;
  else if (words.length === 1) acronym = words[0].slice(0, 4).padEnd(4, "X");

  return `${acronym}${shortHash(normalized)}`;
}

/** ESTILO: línea de la prenda (legacy). DAM / CAB / INF / UNI. */
export function lineCode(styleName?: string | null): string {
  const text = normalizeCode(styleName);
  if (text.includes("INFANTIL") || text.includes("NINO") || text.includes("NINA") || text.includes("BEBE")) return "INF";
  if (text.includes("HOMBRE")) return "CAB";
  if (text.includes("MUJER")) return "DAM";
  return "UNI";
}

function lineTag(styleName?: string | null): string {
  const text = normalizeCode(styleName);
  if (text.includes("INFANTIL") || text.includes("NINO") || text.includes("NINA") || text.includes("BEBE")) return "I";
  const hasHombre = text.includes("HOMBRE");
  const hasMujer = text.includes("MUJER");
  if (hasHombre && hasMujer) return "M";
  if (hasHombre) return "C";
  if (hasMujer) return "D";
  return "U";
}

/** ESTILO: código distintivo de la prenda + indicador de línea/género (D/C/I/M/U). */
export function styleCode(styleName?: string | null): string {
  if (!styleName || !styleName.trim()) return "UNI";
  const tag = lineTag(styleName);
  const withoutParens = styleName.replace(/\([^)]*\)/g, " ");
  const words = normalizeCode(withoutParens).split(" ").filter(Boolean);
  if (words.length === 0) return lineCode(styleName);

  let garment = "";
  if (words.length === 1) garment = words[0].slice(0, 4);
  else if (words.length === 2) garment = `${words[0].slice(0, 2)}${words[1].slice(0, 2)}`;
  else garment = words.slice(0, 4).map((w) => w[0]).join("");

  return `${garment}${tag}`;
}

/** MAT: 3 letras del material si está definido; vacío si no aplica. */
export function materialCode(materialName?: string | null): string {
  const words = normalizeCode(materialName).split(" ").filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 3).padEnd(3, "X");
  return `${words[0].slice(0, 2)}${words[1][0]}`;
}

/** COL: 2 letras de la 1ª palabra + inicial de la 2ª ("Amarillo Estampado" → AMP). */
export function colorCode(colorName?: string | null): string {
  const words = normalizeCode(colorName).split(" ").filter(Boolean);
  if (words.length === 0) return "VAR";
  if (words.length === 1) return words[0].slice(0, 3).padEnd(3, "X");
  return `${words[0].slice(0, 2)}${words[1][0]}`;
}

/** TAL: talla directa normalizada, sin guiones ni espacios ("0-3M" → "03M"). */
export function sizeCode(size?: string | null): string {
  const code = normalizeCode(size).replace(/\s+/g, "");
  return code || "DEF";
}

/** Construye el SKU base determinista (sin sufijo anticolisión). */
export function buildSku(input: SkuInput): string {
  const parts = [
    categoryCode(input.categoryName),
    productCode(input.productName),
    styleCode(input.styleName),
  ];
  const mat = materialCode(input.materialName);
  if (mat) parts.push(mat);
  parts.push(colorCode(input.colorName), sizeCode(input.size));

  const raw = parts.join("-");
  return raw.length <= MAX_SKU_LENGTH ? raw : raw.slice(0, MAX_SKU_LENGTH).replace(/-+$/, "");
}

function formatWithSuffix(base: string, suffix: number): string {
  const suffixText = `-${String(suffix).padStart(2, "0")}`;
  const maxBaseLen = MAX_SKU_LENGTH - suffixText.length;
  const trimmedBase = base.length <= maxBaseLen ? base : base.slice(0, maxBaseLen).replace(/-+$/, "");
  return `${trimmedBase}${suffixText}`;
}

/**
 * Asignador incremental de SKUs anticolisión: la primera ocurrencia de cada
 * combinación queda sin sufijo; los duplicados reciben correlativo de 2
 * dígitos (-01, -02…). Las claves ya presentes en `reservedSkus` (p. ej. SKUs
 * manuales o existentes en BD) también se evitan (case-insensitive).
 */
export function createSkuBatchAllocator(reservedSkus?: Iterable<string>) {
  const used = new Set<string>();
  if (reservedSkus) {
    for (const s of reservedSkus) {
      const trimmed = s?.trim().toUpperCase();
      if (trimmed) used.add(trimmed);
    }
  }
  const counters = new Map<string, number>();

  return (item: SkuInput): string => {
    const base = buildSku(item);
    const baseKey = base.toUpperCase();
    if (!used.has(baseKey)) {
      used.add(baseKey);
      counters.set(baseKey, 0);
      return base;
    }

    let suffix = (counters.get(baseKey) ?? 0) + 1;
    let candidate = formatWithSuffix(base, suffix);
    while (used.has(candidate.toUpperCase())) {
      suffix += 1;
      candidate = formatWithSuffix(base, suffix);
    }
    counters.set(baseKey, suffix);
    used.add(candidate.toUpperCase());
    return candidate;
  };
}

/** Genera SKUs para un lote completo en O(N) usando el asignador incremental. */
export function generateSkusBatch<T extends SkuInput>(
  items: T[],
  reservedSkus?: Iterable<string>
): string[] {
  const allocate = createSkuBatchAllocator(reservedSkus);
  return items.map((item) => allocate(item));
}

/**
 * Firma legacy conservada para los puntos que generan un SKU suelto (botón
 * "autogenerar" por fila, SKU base del producto). Respeta `reservedSkus` si se provee.
 */
export function generateUniqueSku(
  size?: string,
  colorName?: string,
  styleName?: string | null,
  materialName?: string | null,
  prefix = "MP",
  reservedSkus?: Iterable<string>
): string {
  const allocate = createSkuBatchAllocator(reservedSkus);
  return allocate({
    categoryName: prefix,
    productName: materialName || styleName || prefix,
    size,
    colorName,
    styleName,
    materialName,
  });
}

/**
 * Procesa una lista en bloques cediendo el hilo principal entre bloques, para
 * que la UI nunca se congele con matrices de cientos de variantes.
 */
export async function processInChunks<T, R>(
  items: T[],
  chunkSize: number,
  fn: (item: T, index: number) => R
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  for (let start = 0; start < items.length; start += chunkSize) {
    const end = Math.min(start + chunkSize, items.length);
    for (let i = start; i < end; i++) {
      results[i] = fn(items[i], i);
    }
    if (end < items.length) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  return results;
}
