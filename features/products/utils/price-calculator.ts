"use client";

import { isBlackDaysActive, PROMO_DISCOUNT_PERCENT } from "@/features/promotions/black-days";

export { PROMO_DISCOUNT_PERCENT } from "@/features/promotions/black-days";

/**
 * Reglas de Precios Fijos Maro's Pijamas
 * 
 * LISTA CERRADA DE ESTILOS FIJOS Y SUS PRECIOS BASE:
 * 1. Short - Camisa manga corta (Mujer) -> $85.000 COP
 * 2. Short - Camisa manga corta (Hombre) -> $95.000 COP
 * 3. Batas -> $85.000 COP
 * 4. Pantalón - Camisa manga corta (Mujer) -> $115.000 COP
 * 5. Pantalón - Camisa manga corta (Hombre) -> $120.000 COP
 * 6. Pantalón - Camisa manga larga (Mujer) -> $135.000 COP
 * 7. Pantalón - Camisa manga larga (Hombre) -> $140.000 COP
 * 8. Short - Camiseta (Hombre / Mujer) -> $70.000 COP
 * 9. Pantalón - Camiseta (Hombre / Mujer) -> $75.000 COP
 */

export interface FixedStyleOption {
  name: string;
  price: number;
}

export const FIXED_STYLES: FixedStyleOption[] = [
  { name: "Short - Tiras (Mujer)", price: 65000 },
  { name: "Short - Camisa manga corta (Mujer)", price: 85000 },
  { name: "Short - Camisa manga corta (Hombre)", price: 95000 },
  { name: "Batas", price: 85000 },
  { name: "Pantalón - Camisa manga corta (Mujer)", price: 115000 },
  { name: "Pantalón - Camisa manga corta (Hombre)", price: 120000 },
  { name: "Pantalón - Camisa manga larga (Mujer)", price: 135000 },
  { name: "Pantalón - Camisa manga larga (Hombre)", price: 140000 },
  { name: "Short - Camiseta (Hombre / Mujer)", price: 70000 },
  { name: "Pantalón - Camiseta (Hombre / Mujer)", price: 75000 },
];

/* ─────────────────────────── Línea "Pijamas de Niños" ─────────────────────────── */

/**
 * Nota: Las tallas infantiles mayores a la 8 (> 8: 10, 12, 14, 16) aplican un recargo
 * automático de +$10.000 COP (SURCHARGE_INFANTIL_YOUTH), armonizado con la línea de adultos.
 * El escalonamiento de precios se maneja limpiamente vía sizeSurcharge.
 */

/**
 * Tokens que identifican una prenda infantil. Se comparan sobre el texto normalizado
 * sin tildes, por lo que "Niños y Bebes", "ninos-y-bebes" o "Infantil" coinciden.
 */
const INFANTIL_CATEGORY_TOKENS = ["nino", "infantil", "bebe", "kids", "child"];

/** Rango Pequeños: se aplica el precio base del estilo. */
export const INFANTIL_SMALL_SIZES = [
  "0-3M",
  "3-6M",
  "6-12M",
  "12-18M",
  "2T",
  "4",
  "6",
  "8",
] as const;

/** Rango Juvenil: tallas 10 a 16. */
export const INFANTIL_YOUTH_SIZES = ["10", "12", "14", "16"] as const;

/**
 * Precios base de la línea infantil por estilo:
 * - Short - Camiseta: $55.000 COP (hasta la 8) / $65.000 COP (10, 12, 14, 16)
 * - Pantalón - Camiseta: $65.000 COP (hasta la 8) / $75.000 COP (10, 12, 14, 16)
 * - Pantalón corta 75.000 | Short corta 65.000 | Pantalón larga 90.000
 */
export const INFANTIL_STYLES: FixedStyleOption[] = [
  { name: "Short - Camiseta (Infantil)", price: 55000 },
  { name: "Pantalón - Camiseta (Infantil)", price: 65000 },
  { name: "Short - Camisa manga corta (Infantil)", price: 65000 },
  { name: "Pantalón - Camisa manga corta (Infantil)", price: 75000 },
  { name: "Pantalón - Camisa manga larga (Infantil)", price: 90000 },
];

/** Normaliza texto para comparaciones (minúsculas, sin tildes, espacios colapsados). */
function normalizeText(value?: string | null): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normaliza una talla: mayúsculas y sin espacios ("2 T" -> "2T", "0-3 m" -> "0-3M"). */
export function normalizeSizeKey(size?: string | null): string {
  return (size ?? "").trim().toUpperCase().replace(/\s+/g, "");
}

/** Indica si las categorías seleccionadas pertenecen a la línea infantil. */
export function isInfantilCategory(categoryNames?: string | string[] | null): boolean {
  if (!categoryNames) return false;
  const text = Array.isArray(categoryNames) ? categoryNames.join(" ") : categoryNames;
  const normalized = normalizeText(text);
  return INFANTIL_CATEGORY_TOKENS.some((token) => normalized.includes(token));
}

/** Indica si las categorías seleccionadas pertenecen a la línea de adulto. */
export function isAdultCategory(categoryNames?: string | string[] | null): boolean {
  if (!categoryNames) return false;
  return !isInfantilCategory(categoryNames);
}

/** Determina el modo de tallas/estilos según las categorías seleccionadas. */
export type SizeLineMode = "infantil" | "adulto" | "mixed";

export function getSizeLineMode(categoryNames?: string | string[] | null): SizeLineMode {
  if (!categoryNames) return "adulto";
  const names = Array.isArray(categoryNames) ? categoryNames : [categoryNames];
  const hasInfantil = names.some((n) => isInfantilCategory(n));
  const hasAdulto = names.some((n) => isAdultCategory(n));
  if (hasInfantil && hasAdulto) return "mixed";
  if (hasInfantil) return "infantil";
  return "adulto";
}

export type InfantilSizeTier = "Pequenos" | "Juvenil";

/**
 * Clasifica una talla dentro de la línea infantil.
 * Devuelve null para tallas de adulto o tallas no reconocidas.
 */
export function getInfantilSizeTier(size?: string | null): InfantilSizeTier | null {
  const key = normalizeSizeKey(size);
  if (!key) return null;

  if ((INFANTIL_YOUTH_SIZES as readonly string[]).includes(key)) return "Juvenil";
  if ((INFANTIL_SMALL_SIZES as readonly string[]).includes(key)) return "Pequenos";

  // Tolerancia a variantes de captura: "12A", "14ANOS", "6T", "4A", etc.
  // Cualquier talla mayor a 8 (> 8) pertenece al rango Juvenil.
  const numeric = /^(\d{1,2})(?:M|T|A|ANOS)?$/.exec(key);
  if (numeric) {
    const value = Number(numeric[1]);
    if (value > 8) return "Juvenil";
    if (value >= 1) return "Pequenos";
  }
  return null;
}

/** True cuando la talla pertenece al rango Juvenil (10 a 16). */
export function isInfantilYouthSize(size?: string | null): boolean {
  return getInfantilSizeTier(size) === "Juvenil";
}

/**
 * Firma de un estilo: minúsculas, sin tildes, sin sufijos entre paréntesis y sin
 * separadores ni conectores. Permite comparar "Short - Camisa manga corta
 * (Infantil)" con el alias heredado "Short y camisa manga corta".
 */
function styleSignature(value?: string | null): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    // Los conectores de los alias heredados ("Pantalón y Camisa...") no forman
    // parte del nombre del estilo canónico.
    .replace(/\s+(?:y|de|del|con|para|la|el|los|las)\s+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Los estilos de adulto se distinguen por el sufijo de género "(Mujer)" / "(Hombre)" o coinciden con la lista de estilos de adulto (p. ej. Batas). */
function hasAdultGenderMarker(value?: string | null): boolean {
  const text = normalizeText(value);
  return text.includes("mujer") || text.includes("hombre");
}

export function isAdultStyleName(value?: string | null): boolean {
  const text = normalizeText(value);
  if (!text) return false;
  if (hasAdultGenderMarker(value)) return true;
  return FIXED_STYLES.some((s) => normalizeText(s.name) === text);
}

/**
 * Resuelve el estilo infantil canónico a partir del nombre, aceptando también los
 * alias heredados sin sufijo "(Infantil)" (p. ej. "Short y camisa manga corta").
 * Un marcador de género o estilo de adulto siempre gana.
 */
export function resolveInfantilStyle(styleName?: string | null): FixedStyleOption | null {
  const key = normalizeText(styleName);
  if (!key) return null;
  // Un estilo de adulto siempre gana
  if (isAdultStyleName(styleName)) return null;
  if (key.includes("infantil") || key.includes("nino") || key.includes("bebe")) {
    const exact = INFANTIL_STYLES.find((s) => normalizeText(s.name) === key);
    if (exact) return exact;
  }
  const signature = styleSignature(styleName);
  if (!signature) return null;
  return INFANTIL_STYLES.find((s) => styleSignature(s.name) === signature) ?? null;
}

/**
 * Precio base infantil canónico de un estilo.
 * - Short - Camiseta: $55.000 COP
 * - Pantalón - Camiseta: $65.000 COP
 * - Short - Camisa manga corta: $65.000 COP
 * - Pantalón - Camisa manga corta: $75.000 COP
 * - Pantalón - Camisa manga larga: $90.000 COP
 *
 * El recargo de +$10.000 COP para tallas mayores a la 8 (> 8) se aplica
 * en `getSizeSurcharge`, armonizado con la línea de adultos.
 */
export function getInfantilBasePrice(styleName?: string | null, _size?: string | null): number | null {
  const resolved = resolveInfantilStyle(styleName);
  if (!resolved) return null;

  const sig = styleSignature(styleName);

  if (sig.includes("short") && sig.includes("camiseta")) {
    return 55000;
  }

  if ((sig.includes("pantalon") || sig.includes("pantalón")) && sig.includes("camiseta")) {
    return 65000;
  }

  return resolved.price;
}

/** Recargos automáticos por talla de adulto */
export const SURCHARGE_XL = 10000;
export const SURCHARGE_2XL = 25000;
export const SURCHARGE_3XL = 30000;

/** Recargo automático para la línea infantil en tallas mayores a la 8 (> 8: 10, 12, 14, 16) */
export const SURCHARGE_INFANTIL_YOUTH = 10000;

export function isSharedGenderStyle(styleName?: string | null): boolean {
  const key = normalizeText(styleName);
  if (!key) return false;
  if (key.includes("infantil") || key.includes("nino") || key.includes("bebe")) return false;
  const hasHombre = key.includes("hombre");
  const hasMujer = key.includes("mujer");
  return (hasHombre && hasMujer) || (!hasHombre && !hasMujer);
}

/**
 * Recargo aplicable a una talla:
 * - Infantil (> 8): +$10.000 COP (10, 12, 14, 16)
 * - Adulto XL: +$10.000 COP
 * - Adulto 2XL (y XXL unificada): +$25.000 COP
 * - Adulto 3XL (y tallas superiores): +$30.000 COP
 */
export function getSizeSurcharge(size?: string | null, isInfantil = false): number {
  if (!size) return 0;
  if (isInfantil) {
    return isInfantilYouthSize(size) ? SURCHARGE_INFANTIL_YOUTH : 0;
  }
  const s = size.trim().toUpperCase().replace(/\s+/g, "");
  if (s === "3XL" || s === "XXXL" || s === "4XL" || s === "XXXXL" || s === "5XL") return SURCHARGE_3XL;
  if (s === "2XL" || s === "XXL") return SURCHARGE_2XL;
  if (s === "XL") return SURCHARGE_XL;
  if (isLargeSize(size)) return SURCHARGE_XL;
  return 0;
}

/** Precio base de una variante ya ajustado por el recargo de su rango de talla. */
export function calculateVariantBasePrice(
  basePrice: number,
  size?: string | null,
  isInfantil = false
): number {
  if (!basePrice || basePrice <= 0) return 0;
  return basePrice + getSizeSurcharge(size, isInfantil);
}

export function isPromoActive(currentDate = new Date()): boolean {
  return isBlackDaysActive(currentDate);
}

const PLUS_SIZES = new Set(["XL", "2XL", "XXL", "3XL", "XXXL", "4XL", "XXXXL", "5XL"]);

/** Determina si una talla es superior a L (> L). */
export function isLargeSize(size?: string | null): boolean {
  if (!size) return false;
  const s = size.trim().toUpperCase();
  return PLUS_SIZES.has(s) || (s.length >= 2 && s.includes("XL"));
}

/** Busca el precio exacto de un estilo en la lista fija. */
export function getFixedStylePrice(styleName?: string | null): number | null {
  if (!styleName) return null;
  const norm = styleName.trim().toLowerCase();
  const found = FIXED_STYLES.find((s) => s.name.toLowerCase() === norm);
  return found ? found.price : null;
}

/** Resuelve el precio oficial de un estilo (adulto o infantil). */
export function getStyleExactPrice(styleName?: string | null, size?: string | null): number | null {
  if (!styleName) return null;
  return getFixedStylePrice(styleName) ?? getInfantilBasePrice(styleName, size);
}

/**
 * Calcula el precio base automático según los Estilos seleccionados y/o Categoría.
 */
export function calculateAutomaticBasePrice(
  categoryNames: string[] = [],
  styles: string[] = [],
  size?: string | null
): number {
  const catText = categoryNames.join(" ").toLowerCase();
  const styleText = styles.join(" ").toLowerCase();
  const combinedText = `${catText} ${styleText}`;
  const isYouth = isInfantilYouthSize(size);

  // 0. Línea infantil: si alguno de los estilos pertenece al catálogo infantil, o si la categoría es infantil
  //    y NO contiene estilos explícitos de adulto.
  const hasAdultStyles = styles.some((st) => isAdultStyleName(st));
  const hasInfantStyles = styles.some((st) => resolveInfantilStyle(st) !== null);
  const isInfant = hasInfantStyles || (isInfantilCategory(categoryNames) && !hasAdultStyles);
  if (isInfant) {
    for (const st of styles) {
      const infantilPrice = getInfantilBasePrice(st, size);
      if (infantilPrice !== null) return infantilPrice;
    }
    if (combinedText.includes("camiseta")) {
      if (combinedText.includes("short")) return 55000;
      if (combinedText.includes("pantalon") || combinedText.includes("pantalón")) return 65000;
    }
    if (combinedText.includes("larga")) return 90000;
    if (combinedText.includes("short")) return 65000;
    if (combinedText.includes("pantalon") || combinedText.includes("pantalón")) return 75000;
    return 55000;
  }

  // Adultos: Short - Tiras (Mujer) -> $65.000 COP
  if (styleText.includes("tiras") || catText.includes("tiras")) {
    return 65000;
  }

  // 1. Probar coincidencia directa en lista fija de estilos
  for (const st of styles) {
    const directPrice = getFixedStylePrice(st);
    if (directPrice !== null) return directPrice;
  }

  const isHombre = combinedText.includes("hombre");

  // Reglas por palabras clave de Estilo
  if (styleText.includes("camiseta")) {
    if (styleText.includes("short")) return 70000;
    if (styleText.includes("pantalon") || styleText.includes("pantalón")) return 75000;
  }

  if (styleText.includes("pantalón") || styleText.includes("pantalon")) {
    if (styleText.includes("larga")) {
      return isHombre ? 140000 : 135000;
    }
    return isHombre ? 120000 : 115000;
  }

  if (styleText.includes("short")) {
    return isHombre ? 95000 : 85000;
  }

  // Reglas por Categoría
  if (catText.includes("short")) {
    return isHombre ? 95000 : 85000;
  }

  if (catText.includes("bata")) {
    return 85000;
  }

  if (catText.includes("pantalon") || catText.includes("pantalón")) {
    return isHombre ? 120000 : 115000;
  }

  if (isHombre) {
    return 120000;
  }

  if (catText.includes("mujer")) {
    return 115000;
  }

  return 115000;
}

/**
 * Retorna detalles del precio calculado incluyendo 5% de descuento Black Days, recargo por talla y bordado.
 */
export function calculatePriceDetails(
  basePrice: number,
  size?: string | null,
  hasEmbroidery = false,
  isInfantil = false
) {
  const isPlusSize = isInfantil ? isInfantilYouthSize(size) : isLargeSize(size);
  const sizeSurcharge = getSizeSurcharge(size, isInfantil);
  const embroiderySurcharge = hasEmbroidery ? 7000 : 0;

  const promoActive = isPromoActive();
  const discountAmount = promoActive ? Math.round(basePrice * PROMO_DISCOUNT_PERCENT) : 0;
  const baseAfterDiscount = basePrice - discountAmount;
  
  const finalPrice = baseAfterDiscount + sizeSurcharge + embroiderySurcharge;

  return {
    basePrice,
    isPlusSize,
    sizeSurcharge,
    embroiderySurcharge,
    promoActive,
    discountAmount,
    baseAfterDiscount,
    finalPrice,
  };
}
