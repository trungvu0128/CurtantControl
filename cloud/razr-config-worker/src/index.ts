import { DurableObject } from 'cloudflare:workers';
import { SqliteStoreRepository } from './db';
import { STOCK_IMAGES } from './defaults';
import {
  exportColorsJson,
  exportRazr2OptionsJson,
  exportRazr3PatchJson,
  exportRazrPatchJson,
  exportStoreBundle,
} from './exporters';
import type { Env, RazrType } from './types';
import {
  isValidSlug,
  normalizeSlug,
  validateRazr1,
  validateRazr2,
  validateRazr3,
} from './validation';

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};
const MAX_UPLOAD_BYTES = 1800 * 1024; // ~1.8 MB per row inside DO SQLite

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Store-Key',
  };
}

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(),
      ...extraHeaders,
    },
  });
}

function errorResponse(message: string, status = 400): Response {
  return jsonResponse({ error: message }, status);
}

function getBearerToken(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  if (!auth) return null;
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function isAdminAuthorized(request: Request, env: Env): boolean {
  const configured = env.ADMIN_TOKEN?.trim();
  if (!configured) return true;
  const token = getBearerToken(request);
  return token !== null && timingSafeEqual(token, configured);
}

function canReadStoreExport(request: Request, env: Env, storeApiKey: string, url: URL): boolean {
  if (env.ALLOW_PUBLIC_STORE_READ === 'true') return true;
  if (isAdminAuthorized(request, env)) return true;
  const headerKey = request.headers.get('X-Store-Key')?.trim() || url.searchParams.get('key')?.trim();
  if (headerKey && timingSafeEqual(headerKey, storeApiKey)) return true;
  return false;
}

export class RazrConfigHub extends DurableObject<Env> {
  private readonly repo: SqliteStoreRepository;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.repo = new SqliteStoreRepository(ctx.storage.sql);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Health & auth status
      if (path === '/api/health' && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          app: this.env.APP_NAME ?? '123Click · Razr Config Hub',
          storage: 'durable-object-sqlite',
          authRequired: Boolean(this.env.ADMIN_TOKEN?.trim()),
          authorized: isAdminAuthorized(request, this.env),
          publicStoreRead: this.env.ALLOW_PUBLIC_STORE_READ === 'true',
          hasR2: false,
          timestamp: new Date().toISOString(),
        });
      }

      // Serve uploaded images from SQLite BLOB storage (public read for booth preview)
      const mediaReadMatch = path.match(/^\/api\/media\/([^/]+)$/);
      if (mediaReadMatch && request.method === 'GET') {
        const key = decodeURIComponent(mediaReadMatch[1]);
        const media = this.repo.getMediaByKey(key);
        if (!media) return errorResponse('Không tìm thấy hình ảnh.', 404);
        return new Response(media.data, {
          status: 200,
          headers: {
            'Content-Type': media.content_type,
            'ETag': `"${media.object_key}"`,
            'Cache-Control': 'public, max-age=31536000, immutable',
            ...corsHeaders(),
          },
        });
      }

      // Stock image catalog (public metadata)
      if (path === '/api/stock' && request.method === 'GET') {
        return jsonResponse({ images: STOCK_IMAGES });
      }

      // Raspberry Pi export endpoints (authorized via admin token OR per-store X-Store-Key)
      const exportMatch = path.match(
        /^\/api\/stores\/([^/]+)\/(bundle|export\/(colors\.json|razr2-options\.json|razr\.json|razr3\.json))$/
      );
      if (exportMatch && request.method === 'GET') {
        const slug = decodeURIComponent(exportMatch[1]);
        const store = this.repo.getStoreBySlug(slug);
        if (!store) return errorResponse(`Không tìm thấy store "${slug}".`, 404);
        if (!canReadStoreExport(request, this.env, store.apiKey, url)) {
          return errorResponse('Thiếu quyền truy cập. Truyền header X-Store-Key hoặc ADMIN_TOKEN.', 401);
        }
        const origin = url.origin;
        if (exportMatch[2] === 'bundle') {
          return jsonResponse(exportStoreBundle(store, origin));
        }
        const filename = exportMatch[3];
        const etag = `"${store.slug}-v${store.version}-${filename}"`;
        if (request.headers.get('If-None-Match') === etag) {
          return new Response(null, { status: 304, headers: { ETag: etag, ...corsHeaders() } });
        }
        const headers = { ETag: etag, 'Content-Disposition': `inline; filename="${filename}"` };
        if (filename === 'colors.json') {
          return jsonResponse(exportColorsJson(store.configs.razr1, store.configs.razr3, origin), 200, headers);
        }
        if (filename === 'razr2-options.json') {
          return jsonResponse(exportRazr2OptionsJson(store.configs.razr2, origin), 200, headers);
        }
        if (filename === 'razr.json') {
          return jsonResponse(exportRazrPatchJson(store.configs.razr2), 200, headers);
        }
        return jsonResponse(exportRazr3PatchJson(store.configs.razr3), 200, headers);
      }

      // All management routes below require ADMIN_TOKEN when configured
      if (!isAdminAuthorized(request, this.env)) {
        return errorResponse('Chưa đăng nhập hoặc ADMIN_TOKEN không đúng.', 401);
      }

      // Media library management
      if (path === '/api/media' && request.method === 'GET') {
        return jsonResponse({ assets: this.repo.listMedia() });
      }

      if (path === '/api/media' && request.method === 'POST') {
        const form = await request.formData();
        const rawFile = form.get('file') as unknown;
        if (
          !rawFile ||
          typeof rawFile !== 'object' ||
          !('arrayBuffer' in rawFile) ||
          !('type' in rawFile) ||
          !('size' in rawFile) ||
          !('name' in rawFile)
        ) {
          return errorResponse('Vui lòng chọn file hình ảnh (field: file).', 400);
        }
        const file = rawFile as {
          type: string;
          size: number;
          name: string;
          arrayBuffer(): Promise<ArrayBuffer>;
        };
        const ext = ALLOWED_IMAGE_TYPES[file.type];
        if (!ext) return errorResponse('Chỉ hỗ trợ ảnh PNG, JPG, WEBP hoặc GIF.', 400);
        if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
          return errorResponse('Ảnh sau khi nén phải tối đa 1.8 MB.', 400);
        }
        const id = crypto.randomUUID();
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || `image.${ext}`;
        const objectKey = `${id}.${ext}`;
        const buffer = await file.arrayBuffer();
        const asset = this.repo.saveMedia({
          id,
          objectKey,
          filename: safeName,
          contentType: file.type,
          sizeBytes: buffer.byteLength,
          data: buffer,
        });
        return jsonResponse({ asset }, 201);
      }

      const mediaDeleteMatch = path.match(/^\/api\/media\/([^/]+)$/);
      if (mediaDeleteMatch && request.method === 'DELETE') {
        const id = decodeURIComponent(mediaDeleteMatch[1]);
        if (!this.repo.deleteMedia(id)) return errorResponse('Không tìm thấy hình ảnh để xóa.', 404);
        return jsonResponse({ deleted: true, id });
      }

      // Stores collection
      if (path === '/api/stores' && request.method === 'GET') {
        return jsonResponse({ stores: this.repo.listStores() });
      }

      if (path === '/api/stores' && request.method === 'POST') {
        const body = (await request.json()) as Record<string, unknown>;
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (!name || name.length > 60) return errorResponse('Tên store phải từ 1–60 ký tự.', 400);
        const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : name;
        const slug = normalizeSlug(rawSlug);
        if (!isValidSlug(slug)) {
          return errorResponse('Slug store không hợp lệ (3–48 ký tự, chữ thường, số và dấu -).', 400);
        }
        const created = this.repo.createStore({
          slug,
          name,
          location: typeof body.location === 'string' ? body.location : '',
          notes: typeof body.notes === 'string' ? body.notes : '',
          cloneFromSlug: typeof body.cloneFromSlug === 'string' && body.cloneFromSlug.trim()
            ? body.cloneFromSlug.trim()
            : undefined,
        });
        return jsonResponse({ store: created }, 201);
      }

      // Individual store CRUD
      const storeMatch = path.match(/^\/api\/stores\/([^/]+)$/);
      if (storeMatch) {
        const slug = decodeURIComponent(storeMatch[1]);
        if (request.method === 'GET') {
          const store = this.repo.getStoreBySlug(slug);
          if (!store) return errorResponse(`Không tìm thấy store "${slug}".`, 404);
          return jsonResponse({ store });
        }
        if (request.method === 'PATCH' || request.method === 'PUT') {
          const body = (await request.json()) as Record<string, unknown>;
          const updated = this.repo.updateStoreMeta(slug, {
            name: typeof body.name === 'string' ? body.name : undefined,
            location: typeof body.location === 'string' ? body.location : undefined,
            notes: typeof body.notes === 'string' ? body.notes : undefined,
            isActive: typeof body.isActive === 'boolean' ? body.isActive : undefined,
            rotateApiKey: body.rotateApiKey === true,
          });
          if (!updated) return errorResponse(`Không tìm thấy store "${slug}".`, 404);
          return jsonResponse({ store: updated });
        }
        if (request.method === 'DELETE') {
          if (!this.repo.deleteStore(slug)) return errorResponse(`Không tìm thấy store "${slug}".`, 404);
          return jsonResponse({ deleted: true, slug });
        }
      }

      // Per-store Razr I / II / 3 config update
      const configMatch = path.match(/^\/api\/stores\/([^/]+)\/configs\/(razr1|razr2|razr3)$/);
      if (configMatch && (request.method === 'PUT' || request.method === 'PATCH')) {
        const slug = decodeURIComponent(configMatch[1]);
        const razrType = configMatch[2] as RazrType;
        const body = await request.json();
        const validated =
          razrType === 'razr1'
            ? validateRazr1(body)
            : razrType === 'razr2'
              ? validateRazr2(body)
              : validateRazr3(body);
        const updated = this.repo.saveStoreConfig(slug, razrType, validated);
        if (!updated) return errorResponse(`Không tìm thấy store "${slug}".`, 404);
        return jsonResponse({ store: updated, saved: razrType });
      }

      return errorResponse('API endpoint không tồn tại.', 404);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi máy chủ không xác định.';
      return errorResponse(message, 400);
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }
    const stub = env.HUB.get(env.HUB.idFromName('global'));
    return stub.fetch(request);
  },
};
