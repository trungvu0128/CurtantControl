import { DEFAULT_PALETTE, cloneDefaultCatalog } from './defaults';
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
  razr3_json: string | null;
  sync_key: string;
  version: number;
  colors_version: number;
  razr2_version: number;
  razr3_version: number | null;
  colors_updated_at: string;
  razr2_updated_at: string;
  razr3_updated_at: string | null;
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
        razr3_json TEXT,
        sync_key TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        colors_version INTEGER NOT NULL DEFAULT 1,
        razr2_version INTEGER NOT NULL DEFAULT 1,
        razr3_version INTEGER NOT NULL DEFAULT 1,
        colors_updated_at TEXT NOT NULL,
        razr2_updated_at TEXT NOT NULL,
        razr3_updated_at TEXT,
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

      CREATE TABLE IF NOT EXISTS applied_migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_media_uploaded_at ON media_assets(uploaded_at DESC);
    `);

    // Idempotent column migration for existing Durable Object SQLite instances.
    const migrations = [
      'ALTER TABLE catalog_state ADD COLUMN razr3_json TEXT',
      'ALTER TABLE catalog_state ADD COLUMN razr3_version INTEGER NOT NULL DEFAULT 1',
      'ALTER TABLE catalog_state ADD COLUMN razr3_updated_at TEXT',
    ];
    for (const stmt of migrations) {
      try {
        this.sql.exec(stmt);
      } catch {
        // Column already exists.
      }
    }

    this.ensureCatalogSeed();
    this.applyGithubAssetSyncMigration();
  }

  private ensureCatalogSeed(): void {
    const existing = this.sql
      .exec<{ id: string; colors_json: string; razr3_json: string | null; updated_at: string }>(
        'SELECT id, colors_json, razr3_json, updated_at FROM catalog_state WHERE id = ?',
        'global'
      )
      .toArray()[0];

    if (existing) {
      if (!existing.razr3_json) {
        this.sql.exec(
          `UPDATE catalog_state
           SET razr3_json = ?, razr3_version = 1, razr3_updated_at = ?
           WHERE id = 'global'`,
          existing.colors_json,
          existing.updated_at
        );
      }
      return;
    }

    const now = new Date().toISOString();
    const defaults = cloneDefaultCatalog();
    const syncKey = generateSyncKey();
    this.sql.exec(
      `INSERT INTO catalog_state (id, colors_json, razr2_json, razr3_json, sync_key, version, colors_version, razr2_version, razr3_version, colors_updated_at, razr2_updated_at, razr3_updated_at, updated_at)
       VALUES ('global', ?, ?, ?, ?, 1, 1, 1, 1, ?, ?, ?, ?)`,
      JSON.stringify(defaults.razr1Colors),
      JSON.stringify(defaults.razr2Options),
      JSON.stringify(defaults.razr3Colors),
      syncKey,
      now,
      now,
      now,
      now
    );
  }

  private applyGithubAssetSyncMigration(): void {
    const migrationId = 'sync-github-v0.12.25-assets';
    const done = this.sql
      .exec<{ id: string }>('SELECT id FROM applied_migrations WHERE id = ?', migrationId)
      .toArray()[0];
    if (done) return;

    const row = this.sql
      .exec<CatalogRow>('SELECT * FROM catalog_state WHERE id = ?', 'global')
      .toArray()[0];
    if (!row) return;

    const now = new Date().toISOString();
    const newBackdropKeys = new Set(['leopard', 'lunar-green', 'lunar-red']);
    const newBackdrops = DEFAULT_PALETTE.filter((c) => newBackdropKeys.has(c.key));

    const appendMissing = (list: PaletteColor[]): { next: PaletteColor[]; changed: boolean } => {
      const existingKeys = new Set(list.map((c) => c.key.toLowerCase()));
      const next = [...list];
      let changed = false;
      for (const item of newBackdrops) {
        if (!existingKeys.has(item.key.toLowerCase())) {
          next.push({ ...item });
          existingKeys.add(item.key.toLowerCase());
          changed = true;
        }
      }
      return { next, changed };
    };

    const razr1Colors = JSON.parse(row.colors_json) as PaletteColor[];
    const razr2Options = JSON.parse(row.razr2_json) as Razr2Option[];
    const razr3Colors = row.razr3_json
      ? (JSON.parse(row.razr3_json) as PaletteColor[])
      : razr1Colors.map((c) => ({ ...c }));

    const r1Res = appendMissing(razr1Colors);
    const r3Res = appendMissing(razr3Colors);

    let r2Changed = false;
    const nextR2 = razr2Options.map((opt) => {
      const lowerName = opt.name.toLowerCase();
      if (lowerName === 'elevator' && (!opt.previewImage || opt.previewImage === '/stock/black-hole.webp')) {
        r2Changed = true;
        return {
          ...opt,
          previewImage: '/stock/elevator.webp',
          piPath: 'avares://CurtantControl/Assets/RazrII/elevator.jpg',
        };
      }
      if (
        (lowerName === 'ps pass i' || lowerName === 'ps pass ii' || lowerName === 'ps pass iii') &&
        (!opt.previewImage || opt.previewImage === '/stock/miller.webp')
      ) {
        r2Changed = true;
        return {
          ...opt,
          previewImage: '/stock/ps-pass.webp',
          piPath: 'avares://CurtantControl/Assets/RazrII/ps-pass.jpg',
        };
      }
      return opt;
    });

    if (r1Res.changed || r2Changed || r3Res.changed) {
      this.sql.exec(
        `UPDATE catalog_state
         SET colors_json = ?,
             razr2_json = ?,
             razr3_json = ?,
             colors_version = colors_version + ?,
             razr2_version = razr2_version + ?,
             razr3_version = COALESCE(razr3_version, 1) + ?,
             colors_updated_at = ?,
             razr2_updated_at = ?,
             razr3_updated_at = ?,
             version = version + 1,
             updated_at = ?
         WHERE id = 'global'`,
        JSON.stringify(r1Res.next),
        JSON.stringify(nextR2),
        JSON.stringify(r3Res.next),
        r1Res.changed ? 1 : 0,
        r2Changed ? 1 : 0,
        r3Res.changed ? 1 : 0,
        r1Res.changed ? now : row.colors_updated_at,
        r2Changed ? now : row.razr2_updated_at,
        r3Res.changed ? now : (row.razr3_updated_at ?? row.colors_updated_at),
        now
      );
    }

    this.sql.exec(
      'INSERT INTO applied_migrations (id, applied_at) VALUES (?, ?)',
      migrationId,
      now
    );
  }

  getCatalog(): CatalogState {
    const row = this.sql.exec<CatalogRow>('SELECT * FROM catalog_state WHERE id = ?', 'global').toArray()[0];
    const razr1Colors = JSON.parse(row.colors_json) as PaletteColor[];
    const razr2Options = JSON.parse(row.razr2_json) as Razr2Option[];
    const razr3Colors = row.razr3_json ? (JSON.parse(row.razr3_json) as PaletteColor[]) : razr1Colors.map((c) => ({ ...c }));
    return {
      version: row.version,
      updatedAt: row.updated_at,
      syncKey: row.sync_key,
      sectionVersions: {
        razr1: row.colors_version,
        razr2: row.razr2_version,
        razr3: row.razr3_version ?? 1,
      },
      sectionUpdatedAt: {
        razr1: row.colors_updated_at,
        razr2: row.razr2_updated_at,
        razr3: row.razr3_updated_at ?? row.colors_updated_at,
      },
      razr1Colors,
      razr2Options,
      razr3Colors,
    };
  }

  saveSection(section: CatalogSection, items: PaletteColor[] | Razr2Option[]): CatalogState {
    const now = new Date().toISOString();
    const json = JSON.stringify(items);
    if (section === 'razr1') {
      this.sql.exec(
        `UPDATE catalog_state
         SET colors_json = ?, colors_version = colors_version + 1, colors_updated_at = ?, version = version + 1, updated_at = ?
         WHERE id = 'global'`,
        json, now, now
      );
    } else if (section === 'razr2') {
      this.sql.exec(
        `UPDATE catalog_state
         SET razr2_json = ?, razr2_version = razr2_version + 1, razr2_updated_at = ?, version = version + 1, updated_at = ?
         WHERE id = 'global'`,
        json, now, now
      );
    } else {
      this.sql.exec(
        `UPDATE catalog_state
         SET razr3_json = ?, razr3_version = COALESCE(razr3_version, 1) + 1, razr3_updated_at = ?, version = version + 1, updated_at = ?
         WHERE id = 'global'`,
        json, now, now
      );
    }
    const catalog = this.getCatalog();
    this.cleanupUnusedMedia(catalog);
    return catalog;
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

  deleteMediaByKey(objectKey: string): boolean {
    const existing = this.sql
      .exec<{ id: string }>('SELECT id FROM media_assets WHERE object_key = ?', objectKey)
      .toArray()[0];
    if (!existing) return false;
    this.sql.exec('DELETE FROM media_assets WHERE id = ?', existing.id);
    return true;
  }

  countMediaReferences(objectKey: string, catalog: CatalogState = this.getCatalog()): number {
    let count = 0;
    const allItems = [
      ...catalog.razr1Colors,
      ...catalog.razr2Options,
      ...catalog.razr3Colors,
    ];
    for (const item of allItems) {
      if (extractMediaObjectKey(item.previewImage) === objectKey) {
        count += 1;
      }
    }
    return count;
  }

  cleanupUnusedMedia(catalog: CatalogState = this.getCatalog()): number {
    const usedKeys = new Set<string>();
    const allItems = [
      ...catalog.razr1Colors,
      ...catalog.razr2Options,
      ...catalog.razr3Colors,
    ];
    for (const item of allItems) {
      const key = extractMediaObjectKey(item.previewImage);
      if (key) usedKeys.add(key);
    }
    const rows = this.sql.exec<{ id: string; object_key: string }>('SELECT id, object_key FROM media_assets').toArray();
    let deleted = 0;
    for (const row of rows) {
      if (!usedKeys.has(row.object_key)) {
        this.sql.exec('DELETE FROM media_assets WHERE id = ?', row.id);
        deleted += 1;
      }
    }
    return deleted;
  }
}

export function extractMediaObjectKey(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match = trimmed.match(/(?:^|\/)api\/media\/([^/?#]+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}
