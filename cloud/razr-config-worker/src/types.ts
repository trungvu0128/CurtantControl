export type RazrType = 'razr1' | 'razr2' | 'razr3';

export interface Env {
  HUB: DurableObjectNamespace;
  ASSETS: Fetcher;
  ADMIN_TOKEN?: string;
  APP_NAME?: string;
  ALLOW_PUBLIC_STORE_READ?: string;
}

export interface PaletteColor {
  key: string;
  name: string;
  color: string; // #RRGGBB
  previewImage: string | null; // Stock path (/stock/xxx.webp), /api/media/..., https://..., or Backgrounds/...
  piPath?: string | null; // Optional relative path for exported Pi JSON
}

export interface Razr1Config {
  fixedBackgroundKey: string; // Slot 0 (closes all 4 curtains)
  slots: [string, string, string, string]; // M1..M4 palette keys
  palette: PaletteColor[];
}

export interface Razr2Option {
  name: string;
  color: string; // palette key or #RRGGBB
  previewImage: string | null;
  piPath?: string | null;
}

export interface Razr2Config {
  position1Name: string;
  position2Name: string;
  options: Razr2Option[];
}

export interface Razr3Backdrop {
  slot: 'fixed' | 'm1' | 'm2' | 'm3' | 'm4';
  label: string;
  key: string;
  name: string;
  color: string; // #RRGGBB
  previewImage: string | null;
  piPath?: string | null;
}

export interface Razr3OutsideScene {
  name: string;
  color: string; // #RRGGBB
  previewImage: string | null;
}

export interface Razr3Config {
  backdrops: [Razr3Backdrop, Razr3Backdrop, Razr3Backdrop, Razr3Backdrop, Razr3Backdrop];
  outside: Razr3OutsideScene;
}

export interface StoreConfigs {
  razr1: Razr1Config;
  razr2: Razr2Config;
  razr3: Razr3Config;
}

export interface StoreSummary {
  id: string;
  slug: string;
  name: string;
  location: string;
  notes: string;
  isActive: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  previewSwatches: {
    razr1: string[];
    razr2: string[];
    razr3: string[];
  };
  configVersions: Record<RazrType, number>;
  configUpdatedAt: Record<RazrType, string>;
}

export interface StoreDetail extends StoreSummary {
  apiKey: string;
  configs: StoreConfigs;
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
