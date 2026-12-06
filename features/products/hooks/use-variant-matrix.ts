"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import type { ProductColor, ProductVariant } from "../types";
import { DEFAULT_VARIANT_STOCK } from "../types";
import { createSkuBatchAllocator, processInChunks } from "../utils/sku-generator";
import { getSizeSurcharge, getStyleExactPrice } from "../utils/price-calculator";
import { isInfantilStyleName, type SizeLineMode } from "../utils/size-helpers";

export interface SkuContext {
  categoryName?: string;
  productName?: string;
}

function resolveStyleBasePrice(
  styleName: string | null | undefined,
  stylePrices: Record<string, number>,
  fallbackBasePrice: number
): number {
  if (styleName) {
    const custom = stylePrices[styleName];
    if (custom != null && custom > 0) return custom;
  }
  return getStyleExactPrice(styleName) ?? (fallbackBasePrice > 0 ? fallbackBasePrice : 0);
}

function regenerateVariants(
  sizes: string[],
  colors: ProductColor[],
  styles: string[],
  materials: string[],
  existing: ProductVariant[],
  basePrice: number = 0,
  sizeLineMode: SizeLineMode = "adulto",
  skuContext: SkuContext = {},
  stylePrices: Record<string, number> = {}
): ProductVariant[] {
  const styleList = styles.length > 0 ? styles : [undefined];
  const materialList = materials.length > 0 ? materials : [undefined];

  // Primer paso: emparejar variantes existentes y reservar sus SKUs únicos (case-insensitive)
  // para que ninguna variante nueva (ni una existente sin SKU o duplicada) pueda colisionar.
  const usedSkus = new Set<string>();
  const matchedPairs: Array<{
    found?: ProductVariant;
    size: string;
    color: ProductColor;
    styleName?: string;
    materialName?: string;
    primaryHex: string;
    secondaryHex: string | null;
    isCombined: boolean;
    sizedPrice?: number;
    preservedSku?: string;
  }> = [];

  for (const size of sizes) {
    for (const color of colors) {
      for (const styleName of styleList) {
        for (const materialName of materialList) {
          const found = existing.find(
            (v) =>
              v.size === size &&
              v.colorName === color.name &&
              (v.styleName ?? undefined) === styleName &&
              (v.materialName ?? undefined) === materialName
          );
          const primaryHex = color.primaryHex || color.hex || "#000000";
          const secondaryHex = color.secondaryHex || null;
          const isCombined = Boolean(color.isCombined);
          const isInfantilSize = sizeLineMode === "infantil"
            ? true
            : sizeLineMode === "mixed"
            ? isInfantilStyleName(styleName)
            : false;
          const surcharge = getSizeSurcharge(size, isInfantilSize);
          const modelBase = resolveStyleBasePrice(styleName, stylePrices, basePrice);
          const sizedPrice = modelBase > 0 ? modelBase + surcharge : (surcharge > 0 && basePrice > 0 ? basePrice + surcharge : undefined);

          let preservedSku: string | undefined;
          const trimmedSku = found?.sku?.trim();
          if (trimmedSku) {
            const key = trimmedSku.toUpperCase();
            if (!usedSkus.has(key)) {
              usedSkus.add(key);
              preservedSku = trimmedSku;
            }
          }

          matchedPairs.push({
            found,
            size,
            color,
            styleName,
            materialName,
            primaryHex,
            secondaryHex,
            isCombined,
            sizedPrice,
            preservedSku,
          });
        }
      }
    }
  }

  const allocate = createSkuBatchAllocator(usedSkus);

  return matchedPairs.map((entry) => {
    const sku =
      entry.preservedSku ??
      allocate({
        categoryName: skuContext.categoryName,
        productName: skuContext.productName,
        size: entry.size,
        colorName: entry.color.name,
        styleName: entry.styleName,
        materialName: entry.materialName,
      });

    if (entry.found) {
      return {
        ...entry.found,
        colorHex: entry.primaryHex,
        primaryHex: entry.primaryHex,
        secondaryHex: entry.secondaryHex,
        isCombined: entry.isCombined,
        styleName: entry.styleName ?? entry.found.styleName ?? null,
        materialName: entry.materialName ?? entry.found.materialName ?? null,
        sku,
        price: entry.sizedPrice ?? entry.found.price,
      };
    }

    return {
      id: `${entry.size}-${entry.color.name}-${entry.styleName || "std"}-${entry.materialName || "std"}-${Math.random().toString(36).slice(2, 7)}`,
      size: entry.size,
      colorName: entry.color.name,
      colorHex: entry.primaryHex,
      styleName: entry.styleName ?? null,
      materialName: entry.materialName ?? null,
      primaryHex: entry.primaryHex,
      secondaryHex: entry.secondaryHex,
      isCombined: entry.isCombined,
      sku,
      stock: DEFAULT_VARIANT_STOCK,
      price: entry.sizedPrice,
      image: undefined,
    };
  });
}

export function useVariantMatrix(
  initialSizes: string[],
  initialColors: ProductColor[],
  initialVariants: ProductVariant[],
  initialStyles: string[] = [],
  initialMaterials: string[] = [],
  basePrice: number = 0,
  sizeLineMode: SizeLineMode = "adulto",
  skuContext: SkuContext = {},
  stylePrices: Record<string, number> = {}
) {
  const [sizes, setSizes] = useState<string[]>(() =>
    Array.from(new Set(initialSizes.map((s) => (s.trim().toUpperCase() === "XXL" ? "2XL" : s.trim()))))
  );
  const [colors, setColors] = useState<ProductColor[]>(() =>
    initialColors.map((c) => ({
      ...c,
      primaryHex: c.primaryHex || c.hex || "#000000",
      secondaryHex: c.secondaryHex || null,
      isCombined: Boolean(c.isCombined),
    }))
  );
  const [styles, setStyles] = useState<string[]>(initialStyles);
  const [materials, setMaterials] = useState<string[]>(initialMaterials);

  /**
   * IDs de variantes cuyo SKU fue editado a mano: una "Regeneración masiva"
   * nunca pisa esos SKUs. Vive en ref para no provocar re-renders.
   */
  const manualSkuIdsRef = useRef<Set<string>>(new Set());
  const skuContextRef = useRef(skuContext);
  const variantsRef = useRef<ProductVariant[]>([]);

  /**
   * Determina si el producto está en modo infantil:
   * - "infantil": siempre true
   * - "adulto": siempre false
   * - "mixed": true si hay estilos infantiles seleccionados, false en caso contrario
   * Esto permite que en modo mixed, si el usuario selecciona un estilo infantil,
   * se apliquen las reglas infantiles a ese estilo.
   */
  const isInfantil =
    sizeLineMode === "infantil" ||
    (sizeLineMode === "mixed" && styles.some((s) => isInfantilStyleName(s)));

  const [variants, setVariants] = useState<ProductVariant[]>(() => {
    const resolvePrice = (price: number | null | undefined, size: string, styleName?: string | null) => {
      const isInfantilSize = sizeLineMode === "infantil"
        ? true
        : sizeLineMode === "mixed"
        ? isInfantilStyleName(styleName)
        : false;
      const surcharge = getSizeSurcharge(size, isInfantilSize);
      const modelBase = resolveStyleBasePrice(styleName, stylePrices, basePrice);
      if (modelBase > 0) return modelBase + surcharge;
      if (price != null && price > 0) return price;
      return surcharge > 0 && basePrice > 0 ? basePrice + surcharge : undefined;
    };

    if (initialVariants.length > 0) {
      return initialVariants.map((v) => {
        const normalizedSize = v.size.trim().toUpperCase() === "XXL" ? "2XL" : v.size;
        return {
          ...v,
          size: normalizedSize,
          primaryHex: v.primaryHex || v.colorHex || "#000000",
          secondaryHex: v.secondaryHex || null,
          isCombined: Boolean(v.isCombined),
          price: resolvePrice(v.price, normalizedSize, v.styleName),
        };
      });
    }
    return regenerateVariants(
      initialSizes.map((s) => (s.trim().toUpperCase() === "XXL" ? "2XL" : s.trim())),
      initialColors,
      initialStyles,
      initialMaterials,
      [],
      basePrice,
      sizeLineMode,
      skuContext,
      stylePrices
    );
  });

  // Espejos mutables del estado: se sincronizan tras cada render y permiten
  // leer el snapshot actual desde callbacks asíncronos sin redeclarar sus
  // dependencias (los refs solo se escriben dentro de effects).
  useEffect(() => {
    skuContextRef.current = skuContext;
    variantsRef.current = variants;
  });

  // Cuando cambia el precio base, los precios por estilo, la línea o los estilos se reajustan
  // las variantes acorde al precio vigente de cada estilo y los recargos por talla.
  useEffect(() => {
    setVariants((prev) =>
      prev.map((v) => {
        const styleForVariant = v.styleName ?? styles[0] ?? "";
        const isInfantilSize = sizeLineMode === "infantil"
          ? true
          : sizeLineMode === "mixed"
          ? isInfantilStyleName(styleForVariant)
          : false;
        const surcharge = getSizeSurcharge(v.size, isInfantilSize);
        const modelBase = resolveStyleBasePrice(styleForVariant, stylePrices, basePrice);
        if (modelBase > 0) {
          return {
            ...v,
            price: modelBase + surcharge,
          };
        }
        if (surcharge > 0 && basePrice > 0) {
          return {
            ...v,
            price: basePrice + surcharge,
          };
        }
        return v;
      })
    );
  }, [basePrice, sizeLineMode, styles, isInfantil, stylePrices]);

  const addSize = useCallback(
    (size: string) => {
      setSizes((prev) => {
        const normalized = size.trim().toUpperCase() === "XXL" ? "2XL" : size.trim();
        if (prev.includes(normalized)) return prev;
        const next = [...prev, normalized];
        setVariants((v) => regenerateVariants(next, colors, styles, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [colors, styles, materials, basePrice, sizeLineMode, stylePrices]
  );

  const removeSize = useCallback(
    (size: string) => {
      setSizes((prev) => {
        const next = prev.filter((s) => s !== size);
        setVariants((v) => regenerateVariants(next, colors, styles, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [colors, styles, materials, basePrice, sizeLineMode, stylePrices]
  );

  /**
   * Reemplaza el listado completo de tallas y regenera la matriz una sola vez.
   * Se usa al cambiar de línea para descartar de golpe las
   * tallas que ya no son válidas, en lugar de encadenar removeSize.
   */
  const replaceSizes = useCallback(
    (next: string[]) => {
      setSizes(() => {
        const deduped = Array.from(new Set(next));
        setVariants((v) => regenerateVariants(deduped, colors, styles, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return deduped;
      });
    },
    [colors, styles, materials, basePrice, sizeLineMode, stylePrices]
  );

  const addColor = useCallback(
    (color: ProductColor) => {
      setColors((prev) => {
        if (prev.some((c) => c.name === color.name)) return prev;
        const normalizedColor: ProductColor = {
          ...color,
          primaryHex: color.primaryHex || color.hex || "#000000",
          secondaryHex: color.secondaryHex || null,
          isCombined: Boolean(color.isCombined),
        };
        const next = [...prev, normalizedColor];
        setVariants((v) => regenerateVariants(sizes, next, styles, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, styles, materials, basePrice, sizeLineMode, stylePrices]
  );

  const removeColor = useCallback(
    (colorName: string) => {
      setColors((prev) => {
        const next = prev.filter((c) => c.name !== colorName);
        setVariants((v) => regenerateVariants(sizes, next, styles, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, styles, materials, basePrice, sizeLineMode, stylePrices]
  );

  const addStyle = useCallback(
    (styleName: string) => {
      setStyles((prev) => {
        if (prev.includes(styleName)) return prev;
        const next = [...prev, styleName];
        setVariants((v) => regenerateVariants(sizes, colors, next, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, colors, materials, basePrice, sizeLineMode, stylePrices]
  );

  const removeStyle = useCallback(
    (styleName: string) => {
      setStyles((prev) => {
        const next = prev.filter((s) => s !== styleName);
        setVariants((v) => regenerateVariants(sizes, colors, next, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, colors, materials, basePrice, sizeLineMode, stylePrices]
  );

  /**
   * Reemplaza de forma masiva los estilos seleccionados y regenera la matriz de variantes de inmediato.
   * Permite "Seleccionar todos" o "Deseleccionar todos" instantáneamente.
   */
  const setAllStyles = useCallback(
    (newStyles: string[]) => {
      setStyles(() => {
        const deduped = Array.from(new Set(newStyles));
        setVariants((v) =>
          regenerateVariants(sizes, colors, deduped, materials, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices)
        );
        return deduped;
      });
    },
    [sizes, colors, materials, basePrice, sizeLineMode, stylePrices]
  );

  const addMaterial = useCallback(
    (materialName: string) => {
      setMaterials((prev) => {
        if (prev.includes(materialName)) return prev;
        const next = [...prev, materialName];
        setVariants((v) => regenerateVariants(sizes, colors, styles, next, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, colors, styles, basePrice, sizeLineMode, stylePrices]
  );

  const removeMaterial = useCallback(
    (materialName: string) => {
      setMaterials((prev) => {
        const next = prev.filter((m) => m !== materialName);
        setVariants((v) => regenerateVariants(sizes, colors, styles, next, v, basePrice, sizeLineMode, skuContextRef.current, stylePrices));
        return next;
      });
    },
    [sizes, colors, styles, basePrice, sizeLineMode, stylePrices]
  );

  const updateVariant = useCallback(
    (id: string, patch: Partial<ProductVariant>) => {
      // Un SKU tocado a mano queda bloqueado ante regeneraciones masivas.
      if (patch.sku !== undefined) {
        manualSkuIdsRef.current.add(id);
      }
      setVariants((prev) => prev.map((v) => (v.id === id ? { ...v, ...patch } : v)));
    },
    []
  );

  /**
   * Aplica stock a todas las variantes o solo a las indicadas (acciones masivas del admin).
   * Sin `variantIds` el alcance es la matriz completa.
   */
  const bulkUpdateStock = useCallback((stock: number, variantIds?: string[]) => {
    const safeStock = Number.isFinite(stock) && stock >= 0 ? Math.trunc(stock) : 0;
    setVariants((prev) =>
      prev.map((v) =>
        !variantIds || variantIds.includes(v.id) ? { ...v, stock: safeStock } : v
      )
    );
  }, []);

  /** Marca como disponibles (o no) todas las variantes o solo las indicadas. */
  const bulkUpdateAvailability = useCallback((isAvailable: boolean, variantIds?: string[]) => {
    setVariants((prev) =>
      prev.map((v) =>
        !variantIds || variantIds.includes(v.id) ? { ...v, isAvailable } : v
      )
    );
  }, []);

  /**
   * Regeneración masiva de SKUs: respeta los editados a mano y procesa el
   * lote en bloques asíncronos (chunking con cese del hilo principal) para no
   * congelar la UI con matrices de +600 variantes.
   */
  const regenerateAllSkus = useCallback(async () => {
    const snapshot = variantsRef.current;

    // Los SKUs manuales se reservan para que el lote no colisione con ellos.
    const reserved = new Set(
      snapshot.filter((v) => manualSkuIdsRef.current.has(v.id)).map((v) => v.sku)
    );
    const regenerable = snapshot.filter((v) => !manualSkuIdsRef.current.has(v.id));
    const allocate = createSkuBatchAllocator(reserved);

    const skus = await processInChunks(regenerable, 200, (v) =>
      allocate({
        categoryName: skuContextRef.current.categoryName,
        productName: skuContextRef.current.productName,
        size: v.size,
        colorName: v.colorName,
        styleName: v.styleName,
        materialName: v.materialName,
      })
    );

    const skuById = new Map(regenerable.map((v, i) => [v.id, skus[i]]));
    setVariants((prev) =>
      prev.map((v) => (skuById.has(v.id) ? { ...v, sku: skuById.get(v.id)! } : v))
    );
  }, []);

  const generateSkuForVariant = useCallback((id: string) => {
    manualSkuIdsRef.current.delete(id);
    setVariants((prev) => {
      const target = prev.find((v) => v.id === id);
      if (!target) return prev;
      const otherSkus = prev.filter((v) => v.id !== id).map((v) => v.sku);
      const allocate = createSkuBatchAllocator(otherSkus);
      const nextSku = allocate({
        categoryName: skuContextRef.current.categoryName,
        productName: skuContextRef.current.productName,
        size: target.size,
        colorName: target.colorName,
        styleName: target.styleName,
        materialName: target.materialName,
      });
      return prev.map((v) => (v.id === id ? { ...v, sku: nextSku } : v));
    });
  }, []);

  return {
    sizes,
    colors,
    styles,
    materials,
    variants,
    isInfantil,
    addSize,
    removeSize,
    replaceSizes,
    addColor,
    removeColor,
    addStyle,
    removeStyle,
    setAllStyles,
    addMaterial,
    removeMaterial,
    updateVariant,
    bulkUpdateStock,
    bulkUpdateAvailability,
    regenerateAllSkus,
    generateSkuForVariant,
  };
}