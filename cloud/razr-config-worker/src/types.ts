export type CatalogSection = 'razr1' | 'razr2' | 'razr3';

export interface Env {
  HUB: DurableObjectNamespace;
  ASSETS: Fetcher;
  ADMIN_TOKEN?: string;
  APP_NAME?: string;
  ALLOW_PUBLIC_READ?: string;
  /** Legacy var fallback kept for compatibility */
  ALLOW_PUBLIC_STORE_READ?: string;
}

export interface PaletteColor {
  key: string;
  name: string;
  color: string; // #RRGGBB
  previewImage: string | null; // Stock path (/stock/xxx.webp), /api/media/..., https://..., or Backgrounds/...
  piPath?: string | null; // Optional relative path for exported Pi JSON
}

export interface Razr2Option {
  name: string;
  color: string; // palette key or #RRGGBB
  previewImage: string | null;
  piPath?: string | null;
}

export interface CatalogState {
  version: number;
  updatedAt: string;
  syncKey: string;
  sectionVersions: Record<CatalogSection, number>;
  sectionUpdatedAt: Record<CatalogSection, string>;
  razr1Colors: PaletteColor[];
  razr2Options: Razr2Option[];
  razr3Colors: PaletteColor[];
}

export interface MediaAsset {
  id: string;
  objectKey: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  url: string;
  uploadedAt: string;
}

export interface StockImage {
  id: string;
  label: string;
  url: string;
  piPath: string;
  category: 'backdrop' | 'razr2';
}
