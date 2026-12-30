import { cloneDefaults } from './defaults';
import type {
  MediaAsset,
  Razr1Config,
  Razr2Config,
  Razr3Config,
  RazrType,
  StoreConfigs,
  StoreDetail,
  StoreSummary,
} from './types';

type StoreRow = {
  id: string;
  slug: string;
  name: string;
  location: string;
  notes: string;
  api_key: string;
  is_active: number;
  version: number;
  created_at: string;
  updated_at: string;
};

type ConfigRow = {
  store_id: string;
  razr_type: RazrType;
  config_json: string;
  version: number;
  updated_at: string;
};

type MediaRow = {
  id: string;
  object_key: string;
  filename: string;
  content_type: string;
  size_bytes: number;
  uploaded_at: string;
};

type MediaBlobRow = {
  content_type: string;
  data: ArrayBuffer;
  object_key: string;
};

export function generateApiKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return 'rk_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function resolveHex(keyOrHex: string, palette: Array<{ key: string; color: string }>): string {
  if (/^#[0-9a-fA-F]{6}$/.test(keyOrHex)) return keyOrHex.toUpperCase();
  const hit = palette.find((c) => c.key.toLowerCase() === keyOrHex.toLowerCase());
  return hit?.color ?? '#85858C';
}

function buildSwatches(configs: StoreConfigs) {
  const r1 = [configs.razr1.fixedBackgroundKey, ...configs.razr1.slots].map((k) =>
    resolveHex(k, configs.razr1.palette)
  );
  const r2 = [configs.razr2.position1Name, configs.razr2.position2Name].map((name) => {
    const opt = configs.razr2.options.find((o) => o.name.toLowerCase() === name.toLowerCase());
    return opt ? resolveHex(opt.color, configs.razr1.palette) : '#85858C';
  });
  const r3 = configs.razr3.backdrops.map((b) => b.color);
  return { razr1: r1, razr2: r2, razr3: r3 };
}

function mapConfigs(rows: ConfigRow[]): {
  configs: StoreConfigs;
  versions: Record<RazrType, number>;
  updatedAt: Record<RazrType, string>;
} {
  const fallback = cloneDefaults();
  const now = new Date().toISOString();
  const versions: Record<RazrType, number> = { razr1: 1, razr2: 1, razr3: 1 };
  const updatedAt: Record<RazrType, string> = { razr1: now, razr2: now, razr3: now };
  const configs: StoreConfigs = { ...fallback };

  for (const row of rows) {
    versions[row.razr_type] = row.version;
    updatedAt[row.razr_type] = row.updated_at;
    if (row.razr_type === 'razr1') configs.razr1 = JSON.parse(row.config_json) as Razr1Config;
    if (row.razr_type === 'razr2') configs.razr2 = JSON.parse(row.config_json) as Razr2Config;
    if (row.razr_type === 'razr3') configs.razr3 = JSON.parse(row.config_json) as Razr3Config;
  }
  return { configs, versions, updatedAt };
}

export class SqliteStoreRepository {
  constructor(private readonly sql: SqlStorage) {
    this.initSchema();
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS stores (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        location TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        api_key TEXT NOT NULL UNIQUE,
        is_active INTEGER NOT NULL DEFAULT 1,
        version INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS store_configs (
        store_id TEXT NOT NULL,
        razr_type TEXT NOT NULL CHECK (razr_type IN ('razr1', 'razr2', 'razr3')),
        config_json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (store_id, razr_type),
        FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS media_assets (
        id TEXT PRIMARY KEY,
        object_key TEXT NOT NULL UNIQUE,
        filename TEXT NOT NULL,
        content_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        data BLOB NOT NULL,
        uploaded_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_stores_slug ON stores(slug);
      CREATE INDEX IF NOT EXISTS idx_store_configs_store ON store_configs(store_id);
      CREATE INDEX IF NOT EXISTS idx_media_uploaded_at ON media_assets(uploaded_at DESC);
    `);
    this.ensureSeedStore();
  }

  private ensureSeedStore(): void {
    const countRow = this.sql.exec<{ count: number }>('SELECT COUNT(*) AS count FROM stores').toArray()[0];
    if ((countRow?.count ?? 0) > 0) return;

    const now = new Date().toISOString();
    const defaults = cloneDefaults();
    const sampleStores = [
      {
        id: crypto.randomUUID(),
        slug: 'q1-nguyen-hue',
        name: '123Click Quận 1',
        location: 'Nguyễn Huệ, TP.HCM',
        notes: 'Cấu hình mặc định cho cửa hàng trung tâm.',
        configs: defaults,
      },
      {
        id: crypto.randomUUID(),
        slug: 'thu-duc-gigamall',
        name: '123Click Thủ Đức',
        location: 'Gigamall, TP. Thủ Đức',
        notes: 'Demo store thứ hai dùng PS Pass I & II cho Razr II.',
        configs: {
          razr1: {
            ...defaults.razr1,
            fixedBackgroundKey: 'white',
            slots: ['red', 'blue', 'yellow', 'black'] as [string, string, string, string],
          },
          razr2: {
            ...defaults.razr2,
            position1Name: 'PS Pass I',
            position2Name: 'PS Pass II',
          },
          razr3: {
            ...defaults.razr3,
            backdrops: [
              defaults.razr3.backdrops[0],
              { ...defaults.razr3.backdrops[1], key: 'pink', name: 'Pink', color: '#D989AE', previewImage: '/stock/pink.webp', piPath: 'Backgrounds/pink.png' },
              { ...defaults.razr3.backdrops[2], key: 'gold', name: 'Gold', color: '#C5A04A', previewImage: '/stock/gold.webp', piPath: 'Backgrounds/gold.png' },
              { ...defaults.razr3.backdrops[3], key: 'dark-blue', name: 'Dark Blue', color: '#233A73', previewImage: '/stock/dark-blue.webp', piPath: 'Backgrounds/dark-blue.png' },
              defaults.razr3.backdrops[4],
            ] as Razr3Config['backdrops'],
          },
        },
      },
    ];

    for (const s of sampleStores) {
      this.sql.exec(
        `INSERT OR IGNORE INTO stores (id, slug, name, location, notes, api_key, is_active, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
        s.id, s.slug, s.name, s.location, s.notes, generateApiKey(), now, now
      );
      for (const type of ['razr1', 'razr2', 'razr3'] as const) {
        this.sql.exec(
          `INSERT OR IGNORE INTO store_configs (store_id, razr_type, config_json, version, updated_at)
           VALUES (?, ?, ?, 1, ?)`,
          s.id, type, JSON.stringify(s.configs[type]), now
        );
      }
    }
  }

  listStores(): StoreSummary[] {
    const storeRows = this.sql.exec<StoreRow>('SELECT * FROM stores ORDER BY updated_at DESC, name ASC').toArray();
    const configRows = this.sql.exec<ConfigRow>('SELECT * FROM store_configs').toArray();

    const byStore = new Map<string, ConfigRow[]>();
    for (const row of configRows) {
      const arr = byStore.get(row.store_id) ?? [];
      arr.push(row);
      byStore.set(row.store_id, arr);
    }

    return storeRows.map((row) => {
      const { configs, versions, updatedAt } = mapConfigs(byStore.get(row.id) ?? []);
      return {
        id: row.id,
        slug: row.slug,
        name: row.name,
        location: row.location,
        notes: row.notes,
        isActive: row.is_active === 1,
        version: row.version,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        previewSwatches: buildSwatches(configs),
        configVersions: versions,
        configUpdatedAt: updatedAt,
      };
    });
  }

  getStoreBySlug(slug: string): StoreDetail | null {
    const row = this.sql.exec<StoreRow>('SELECT * FROM stores WHERE slug = ?', slug).toArray()[0];
    if (!row) return null;
    const configRows = this.sql.exec<ConfigRow>('SELECT * FROM store_configs WHERE store_id = ?', row.id).toArray();
    const { configs, versions, updatedAt } = mapConfigs(configRows);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      location: row.location,
      notes: row.notes,
      apiKey: row.api_key,
      isActive: row.is_active === 1,
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      previewSwatches: buildSwatches(configs),
      configVersions: versions,
      configUpdatedAt: updatedAt,
      configs,
    };
  }

  createStore(input: { slug: string; name: string; location?: string; notes?: string; cloneFromSlug?: string }): StoreDetail {
    const existing = this.sql.exec<{ id: string }>('SELECT id FROM stores WHERE slug = ?', input.slug).toArray()[0];
    if (existing) throw new Error(`Slug "${input.slug}" đã tồn tại.`);

    let configs = cloneDefaults();
    if (input.cloneFromSlug) {
      const source = this.getStoreBySlug(input.cloneFromSlug);
      if (!source) throw new Error(`Không tìm thấy store nguồn "${input.cloneFromSlug}".`);
      configs = source.configs;
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const apiKey = generateApiKey();

    this.sql.exec(
      `INSERT INTO stores (id, slug, name, location, notes, api_key, is_active, version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
      id, input.slug, input.name.trim(), (input.location ?? '').trim(), (input.notes ?? '').trim(), apiKey, now, now
    );
    for (const type of ['razr1', 'razr2', 'razr3'] as const) {
      this.sql.exec(
        `INSERT INTO store_configs (store_id, razr_type, config_json, version, updated_at)
         VALUES (?, ?, ?, 1, ?)`,
        id, type, JSON.stringify(configs[type]), now
      );
    }

    return this.getStoreBySlug(input.slug)!;
  }

  updateStoreMeta(
    slug: string,
    meta: { name?: string; location?: string; notes?: string; isActive?: boolean; rotateApiKey?: boolean }
  ): StoreDetail | null {
    const current = this.sql.exec<StoreRow>('SELECT * FROM stores WHERE slug = ?', slug).toArray()[0];
    if (!current) return null;
    const now = new Date().toISOString();
    const nextName = meta.name !== undefined ? meta.name.trim() : current.name;
    if (!nextName || nextName.length > 60) throw new Error('Tên store phải từ 1–60 ký tự.');
    const nextLocation = meta.location !== undefined ? meta.location.trim().slice(0, 120) : current.location;
    const nextNotes = meta.notes !== undefined ? meta.notes.trim().slice(0, 400) : current.notes;
    const nextActive = meta.isActive !== undefined ? (meta.isActive ? 1 : 0) : current.is_active;
    const nextKey = meta.rotateApiKey ? generateApiKey() : current.api_key;

    this.sql.exec(
      `UPDATE stores SET name = ?, location = ?, notes = ?, is_active = ?, api_key = ?, version = version + 1, updated_at = ?
       WHERE id = ?`,
      nextName, nextLocation, nextNotes, nextActive, nextKey, now, current.id
    );

    return this.getStoreBySlug(slug);
  }

  deleteStore(slug: string): boolean {
    const existing = this.sql.exec<{ id: string }>('SELECT id FROM stores WHERE slug = ?', slug).toArray()[0];
    if (!existing) return false;
    this.sql.exec('DELETE FROM store_configs WHERE store_id = ?', existing.id);
    this.sql.exec('DELETE FROM stores WHERE id = ?', existing.id);
    return true;
  }

  saveStoreConfig(
    slug: string,
    razrType: RazrType,
    config: Razr1Config | Razr2Config | Razr3Config
  ): StoreDetail | null {
    const store = this.sql.exec<{ id: string }>('SELECT id FROM stores WHERE slug = ?', slug).toArray()[0];
    if (!store) return null;
    const now = new Date().toISOString();
    const json = JSON.stringify(config);

    this.sql.exec(
      `INSERT INTO store_configs (store_id, razr_type, config_json, version, updated_at)
       VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(store_id, razr_type) DO UPDATE SET
         config_json = excluded.config_json,
         version = store_configs.version + 1,
         updated_at = excluded.updated_at`,
      store.id, razrType, json, now
    );
    this.sql.exec('UPDATE stores SET version = version + 1, updated_at = ? WHERE id = ?', now, store.id);

    return this.getStoreBySlug(slug);
  }

  listMedia(): MediaAsset[] {
    const rows = this.sql
      .exec<MediaRow>(
        'SELECT id, object_key, filename, content_type, size_bytes, uploaded_at FROM media_assets ORDER BY uploaded_at DESC LIMIT 200'
      )
      .toArray();
    return rows.map((row) => ({
      id: row.id,
      objectKey: row.object_key,
      filename: row.filename,
      contentType: row.content_type,
      sizeBytes: row.size_bytes,
      url: `/api/media/${encodeURIComponent(row.object_key)}`,
      uploadedAt: row.uploaded_at,
    }));
  }

  saveMedia(asset: {
    id: string;
    objectKey: string;
    filename: string;
    contentType: string;
    sizeBytes: number;
    data: ArrayBuffer;
  }): MediaAsset {
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO media_assets (id, object_key, filename, content_type, size_bytes, data, uploaded_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      asset.id, asset.objectKey, asset.filename, asset.contentType, asset.sizeBytes, asset.data, now
    );
    return {
      id: asset.id,
      objectKey: asset.objectKey,
      filename: asset.filename,
      contentType: asset.contentType,
      sizeBytes: asset.sizeBytes,
      url: `/api/media/${encodeURIComponent(asset.objectKey)}`,
      uploadedAt: now,
    };
  }

  getMediaByKey(objectKey: string): MediaBlobRow | null {
    return (
      this.sql
        .exec<MediaBlobRow>('SELECT object_key, content_type, data FROM media_assets WHERE object_key = ?', objectKey)
        .toArray()[0] ?? null
    );
  }

  deleteMedia(id: string): boolean {
    const row = this.sql.exec<{ id: string }>('SELECT id FROM media_assets WHERE id = ?', id).toArray()[0];
    if (!row) return false;
    this.sql.exec('DELETE FROM media_assets WHERE id = ?', id);
    return true;
  }
}
