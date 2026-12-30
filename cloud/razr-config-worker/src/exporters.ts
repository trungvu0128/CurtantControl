import type { CatalogState, PaletteColor, Razr2Option } from './types';

function resolvePiImage(previewImage: string | null, piPath: string | null | undefined, origin: string): string | undefined {
  if (previewImage && previewImage.startsWith('/api/media/')) {
    return `${origin}${previewImage}`;
  }
  if (piPath && piPath.trim()) return piPath.trim();
  if (!previewImage) return undefined;
  if (previewImage.startsWith('/stock/')) {
    const stem = previewImage.slice('/stock/'.length).replace(/\.webp$/i, '');
    if (stem === 'black-hole' || stem === 'miller') {
      return `avares://CurtantControl/Assets/RazrII/${stem}.jpg`;
    }
    return `Backgrounds/${stem}.png`;
  }
  return previewImage;
}

/**
 * Exports shared color options for colors.json (Razr I & Camera RAZR 3).
 * Slot assignments (FixedBackground, Slots, razr3.json) stay local on each Pi device.
 */
export function exportColorsCatalogJson(colors: PaletteColor[], origin: string) {
  return {
    Colors: colors.map((c) => {
      const img = resolvePiImage(c.previewImage, c.piPath, origin);
      return img
        ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: img }
        : { Key: c.key, Name: c.name, Color: c.color };
    }),
  };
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
      colorsCount: catalog.colors.length,
      razr2OptionsCount: catalog.razr2Options.length,
    },
    colors: catalog.colors,
    razr2Options: catalog.razr2Options,
    piFiles: {
      'colors.json': exportColorsCatalogJson(catalog.colors, origin),
      'razr2-options.json': exportRazr2OptionsJson(catalog.razr2Options, origin),
    },
  };
}
