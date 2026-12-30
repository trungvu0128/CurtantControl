import { cloneDefaultCatalog } from './defaults';
import type {
  CatalogSection,
  CatalogState,
  MediaAsset,
  PaletteColor,
  Razr2Option,
} from './types';

type CatalogRow = {
  id: string;
  colors_json: string;
  razr2_json: string;
  sync_key: string;
  version: number;
  colors_version: number;
  razr2_version: number;
  colors_updated_at: string;
  razr2_updated_at: string;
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

export function generateSyncKey(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return 'rk_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class SqliteCatalogRepository {
  constructor(private readonly sql: SqlStorage) {
    this.initSchema();
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS catalog_state (
        id TEXT PRIMARY KEY CHECK (id = 'global'),
        colors_json TEXT NOT NULL,
        razr2_json TEXT NOT NULL,
        sync_key TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        colors_version INTEGER NOT NULL DEFAULT 1,
        razr2_version INTEGER NOT NULL DEFAULT 1,
        colors_updated_at TEXT NOT NULL,
        razr2_updated_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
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

      CREATE INDEX IF NOT EXISTS idx_media_uploaded_at ON media_assets(uploaded_at DESC);
    `);
    this.ensureCatalogSeed();
  }

  private ensureCatalogSeed(): void {
    const existing = this.sql
      .exec<{ id: string }>('SELECT id FROM catalog_state WHERE id = ?', 'global')
      .toArray()[0];
    if (existing) return;

    const now = new Date().toISOString();
    const defaults = cloneDefaultCatalog();
    let colors: PaletteColor[] = defaults.colors;
    let razr2Options: Razr2Option[] = defaults.razr2Options;
    let syncKey = generateSyncKey();

    // Non-destructive migration from prior store-based tables if they exist.
    try {
      const legacyStore = this.sql
        .exec<{ id: string; api_key: string }>(
          "SELECT id, api_key FROM stores ORDER BY CASE WHEN slug = 'q1-nguyen-hue' THEN 0 ELSE 1 END, updated_at DESC LIMIT 1"
        )
        .toArray()[0];
      if (legacyStore) {
        if (legacyStore.api_key) syncKey = legacyStore.api_key;
        const rows = this.sql
          .exec<{ razr_type: string; config_json: string }>(
            'SELECT razr_type, config_json FROM store_configs WHERE store_id = ?',
            legacyStore.id
          )
          .toArray();
        const r1Row = rows.find((r) => r.razr_type === 'razr1');
        const r2Row = rows.find((r) => r.razr_type === 'razr2');
        const r3Row = rows.find((r) => r.razr_type === 'razr3');
        if (r1Row) {
          const parsed = JSON.parse(r1Row.config_json) as { palette?: PaletteColor[] };
          if (Array.isArray(parsed.palette) && parsed.palette.length > 0) {
            colors = parsed.palette;
          }
        }
        if (r3Row) {
          const parsed = JSON.parse(r3Row.config_json) as {
            backdrops?: Array<{ key: string; name: string; color: string; previewImage: string | null; piPath?: string | null }>;
          };
          const merged = new Map<string, PaletteColor>();
          for (const c of colors) merged.set(c.key, c);
          for (const b of parsed.backdrops ?? []) {
            if (!merged.has(b.key)) {
              merged.set(b.key, {
                key: b.key,
                name: b.name,
                color: b.color,
                previewImage: b.previewImage,
                piPath: b.piPath ?? null,
              });
            }
          }
          colors = Array.from(merged.values());
        }
        if (r2Row) {
          const parsed = JSON.parse(r2Row.config_json) as { options?: Razr2Option[] };
          if (Array.isArray(parsed.options) && parsed.options.length > 0) {
            razr2Options = parsed.options;
          }
        }
      }
    } catch {
      // Legacy tables do not exist on a fresh deployment.
    }

    this.sql.exec(
      `INSERT INTO catalog_state (id, colors_json, razr2_json, sync_key, version, colors_version, razr2_version, colors_updated_at, razr2_updated_at, updated_at)
       VALUES ('global', ?, ?, ?, 1, 1, 1, ?, ?, ?)`,
      JSON.stringify(colors),
      JSON.stringify(razr2Options),
      syncKey,
      now,
      now,
      now
    );
  }

  getCatalog(): CatalogState {
    const row = this.sql.exec<CatalogRow>('SELECT * FROM catalog_state WHERE id = ?', 'global').toArray()[0];
    return {
      version: row.version,
      updatedAt: row.updated_at,
      syncKey: row.sync_key,
      sectionVersions: {
        colors: row.colors_version,
        razr2: row.razr2_version,
      },
      sectionUpdatedAt: {
        colors: row.colors_updated_at,
        razr2: row.razr2_updated_at,
      },
      colors: JSON.parse(row.colors_json) as PaletteColor[],
      razr2Options: JSON.parse(row.razr2_json) as Razr2Option[],
    };
  }

  saveSection(section: CatalogSection, items: PaletteColor[] | Razr2Option[]): CatalogState {
    const now = new Date().toISOString();
    const json = JSON.stringify(items);
    if (section === 'colors') {
      this.sql.exec(
        `UPDATE catalog_state
         SET colors_json = ?, colors_version = colors_version + 1, colors_updated_at = ?, version = version + 1, updated_at = ?
         WHERE id = 'global'`,
        json, now, now
      );
    } else {
      this.sql.exec(
        `UPDATE catalog_state
         SET razr2_json = ?, razr2_version = razr2_version + 1, razr2_updated_at = ?, version = version + 1, updated_at = ?
         WHERE id = 'global'`,
        json, now, now
      );
    }
    return this.getCatalog();
  }

  rotateSyncKey(): CatalogState {
    const now = new Date().toISOString();
    const key = generateSyncKey();
    this.sql.exec(
      `UPDATE catalog_state SET sync_key = ?, updated_at = ? WHERE id = 'global'`,
      key, now
    );
    return this.getCatalog();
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

  saveMedia(input: {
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
      input.id, input.objectKey, input.filename, input.contentType, input.sizeBytes, input.data, now
    );
    return {
      id: input.id,
      objectKey: input.objectKey,
      filename: input.filename,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      url: `/api/media/${encodeURIComponent(input.objectKey)}`,
      uploadedAt: now,
    };
  }

  getMediaByKey(objectKey: string): MediaBlobRow | null {
    const row = this.sql
      .exec<MediaBlobRow>(
        'SELECT content_type, data, object_key FROM media_assets WHERE object_key = ?',
        objectKey
      )
      .toArray()[0];
    return row ?? null;
  }

  deleteMedia(id: string): boolean {
    const existing = this.sql.exec<{ id: string }>('SELECT id FROM media_assets WHERE id = ?', id).toArray()[0];
    if (!existing) return false;
    this.sql.exec('DELETE FROM media_assets WHERE id = ?', id);
    return true;
  }
}
