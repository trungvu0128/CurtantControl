import type { CatalogState, PaletteColor, Razr2Option } from './types';

const RAZR2_AVARES_STEMS = new Set(['black-hole', 'miller', 'elevator', 'ps-pass']);

function resolvePiImage(previewImage: string | null, piPath: string | null | undefined, origin: string): string | undefined {
  if (previewImage && previewImage.startsWith('/api/media/')) {
    return `${origin}${previewImage}`;
  }
  if (piPath && piPath.trim()) return piPath.trim();
  if (!previewImage) return undefined;
  if (previewImage.startsWith('/stock/')) {
    const cleanPath = previewImage.split('?', 1)[0];
    const stem = cleanPath.slice('/stock/'.length).replace(/\.webp$/i, '');
    if (RAZR2_AVARES_STEMS.has(stem)) {
      return `avares://CurtantControl/Assets/RazrII/${stem}.jpg`;
    }
    return `Backgrounds/${stem}.png`;
  }
  return previewImage;
}

export function exportColorListJson(colors: PaletteColor[], origin: string) {
  return {
    Colors: colors.map((c) => {
      const img = resolvePiImage(c.previewImage, c.piPath, origin);
      return img
        ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: img }
        : { Key: c.key, Name: c.name, Color: c.color };
    }),
  };
}

/**
 * Exports merged colors.json for CurtantControl compatibility:
 * keeps all Razr I colors and appends any extra Razr III colors so both models work seamlessly.
 */
export function exportMergedColorsJson(razr1Colors: PaletteColor[], razr3Colors: PaletteColor[], origin: string) {
  const merged = new Map<string, PaletteColor>();
  for (const c of razr1Colors) merged.set(c.key, c);
  for (const c of razr3Colors) {
    if (!merged.has(c.key)) merged.set(c.key, c);
  }
  return exportColorListJson(Array.from(merged.values()), origin);
}

/** Exports razr2-options.json compatible with CameraPositionNameCatalog.LoadOptions. */
export function exportRazr2OptionsJson(options: Razr2Option[], origin: string) {
  return options.map((o) => {
    const img = resolvePiImage(o.previewImage, o.piPath, origin);
    return img
      ? { Name: o.name, Color: o.color, PreviewImage: img }
      : { Name: o.name, Color: o.color };
  });
}

/** Global catalog bundle consumed by CurtantControl and sync scripts. */
export function exportCatalogBundle(catalog: CatalogState, origin: string) {
  return {
    catalog: {
      version: catalog.version,
      updatedAt: catalog.updatedAt,
      sectionVersions: catalog.sectionVersions,
      razr1Count: catalog.razr1Colors.length,
      razr2Count: catalog.razr2Options.length,
      razr3Count: catalog.razr3Colors.length,
    },
    razr1Colors: catalog.razr1Colors,
    razr2Options: catalog.razr2Options,
    razr3Colors: catalog.razr3Colors,
    piFiles: {
      'colors.json': exportMergedColorsJson(catalog.razr1Colors, catalog.razr3Colors, origin),
      'razr1-colors.json': exportColorListJson(catalog.razr1Colors, origin),
      'razr2-options.json': exportRazr2OptionsJson(catalog.razr2Options, origin),
      'razr3-colors.json': exportColorListJson(catalog.razr3Colors, origin),
    },
  };
}
