import type { PaletteColor, Razr1Config, Razr2Config, Razr3Config, StoreDetail } from './types';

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
 * Exports colors.json compatible with CurtantControl's CurtainPaletteStore.
 * Includes Razr 3 palette keys so Razr3Configuration can resolve names/colors/images cleanly.
 */
export function exportColorsJson(razr1: Razr1Config, razr3: Razr3Config, origin: string) {
  const merged = new Map<string, PaletteColor>();
  for (const color of razr1.palette) {
    merged.set(color.key, color);
  }
  for (const b of razr3.backdrops) {
    if (!merged.has(b.key)) {
      merged.set(b.key, {
        key: b.key,
        name: b.name,
        color: b.color,
        previewImage: b.previewImage,
        piPath: b.piPath,
      });
    }
  }

  return {
    Colors: Array.from(merged.values()).map((c) => {
      const img = resolvePiImage(c.previewImage, c.piPath, origin);
      return img
        ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: img }
        : { Key: c.key, Name: c.name, Color: c.color };
    }),
    FixedBackground: razr1.fixedBackgroundKey,
    Slots: [...razr1.slots],
  };
}

/** Exports razr2-options.json compatible with CameraPositionNameCatalog.LoadOptions. */
export function exportRazr2OptionsJson(razr2: Razr2Config, origin: string) {
  return razr2.options.map((o) => {
    const img = resolvePiImage(o.previewImage, o.piPath, origin);
    return img
      ? { Name: o.name, Color: o.color, PreviewImage: img }
      : { Name: o.name, Color: o.color };
  });
}

/** Exports only presentation fields for razr.json so hardware/motor calibration stays untouched. */
export function exportRazrPatchJson(razr2: Razr2Config) {
  return {
    Position1Name: razr2.position1Name,
    Position2Name: razr2.position2Name,
  };
}

/** Exports only backdrop key mappings for razr3.json so motor calibration stays untouched. */
export function exportRazr3PatchJson(razr3: Razr3Config) {
  return {
    FixedColor: razr3.backdrops[0].key,
    M1Color: razr3.backdrops[1].key,
    M2Color: razr3.backdrops[2].key,
    M3Color: razr3.backdrops[3].key,
    M4Color: razr3.backdrops[4].key,
  };
}

/** Full store bundle endpoint consumed by Raspberry Pi sync agents or scripts. */
export function exportStoreBundle(store: StoreDetail, origin: string) {
  return {
    store: {
      id: store.id,
      slug: store.slug,
      name: store.name,
      location: store.location,
      isActive: store.isActive,
      version: store.version,
      updatedAt: store.updatedAt,
    },
    configVersions: store.configVersions,
    configs: store.configs,
    piFiles: {
      'colors.json': exportColorsJson(store.configs.razr1, store.configs.razr3, origin),
      'razr2-options.json': exportRazr2OptionsJson(store.configs.razr2, origin),
      'razr.json': exportRazrPatchJson(store.configs.razr2),
      'razr3.json': exportRazr3PatchJson(store.configs.razr3),
    },
  };
}
