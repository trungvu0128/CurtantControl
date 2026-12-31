import { DurableObject } from 'cloudflare:workers';
import { extractMediaObjectKey, SqliteCatalogRepository } from './db';
import { STOCK_IMAGES } from './defaults';
import {
  exportCatalogBundle,
  exportColorListJson,
  exportMergedColorsJson,
  exportRazr2OptionsJson,
} from './exporters';
import type { CatalogSection, Env } from './types';
import {
  validateColorsCatalog,
  validateRazr2Options,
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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Sync-Key, X-Store-Key',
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

export class RazrConfigHub extends DurableObject<Env> {
  private readonly repo: SqliteCatalogRepository;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.repo = new SqliteCatalogRepository(ctx.storage.sql);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/api/health' && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          app: this.env.APP_NAME ?? '123Click · Razr JSON Hub',
          mode: 'catalog-3-razr',
          storage: 'durable-object-sqlite',
          authRequired: Boolean(this.env.ADMIN_TOKEN?.trim()),
          authorized: isAdminAuthorized(request, this.env),
          publicRead: true,
          timestamp: new Date().toISOString(),
        });
      }

      // Serve uploaded images from SQLite BLOB storage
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

      // Stock image catalog
      if (path === '/api/stock' && request.method === 'GET') {
        return jsonResponse({ images: STOCK_IMAGES });
      }

      // Public read endpoints for CurtantControl & sync scripts (URL only, no API key required)
      const exportMatch = path.match(
        /^\/api\/catalog\/(bundle|export\/(colors\.json|razr1-colors\.json|razr2-options\.json|razr3-colors\.json))$/
      );
      if (exportMatch && request.method === 'GET') {
        const catalog = this.repo.getCatalog();
        const origin = url.origin;
        if (exportMatch[1] === 'bundle') {
          return jsonResponse(exportCatalogBundle(catalog, origin));
        }
        const filename = exportMatch[2];
        const etag = `"catalog-v${catalog.version}-${filename}"`;
        if (request.headers.get('If-None-Match') === etag) {
          return new Response(null, { status: 304, headers: { ETag: etag, ...corsHeaders() } });
        }
        const headers = { ETag: etag, 'Content-Disposition': `inline; filename="${filename}"` };
        if (filename === 'colors.json') {
          return jsonResponse(exportMergedColorsJson(catalog.razr1Colors, catalog.razr3Colors, origin), 200, headers);
        }
        if (filename === 'razr1-colors.json') {
          return jsonResponse(exportColorListJson(catalog.razr1Colors, origin), 200, headers);
        }
        if (filename === 'razr3-colors.json') {
          return jsonResponse(exportColorListJson(catalog.razr3Colors, origin), 200, headers);
        }
        return jsonResponse(exportRazr2OptionsJson(catalog.razr2Options, origin), 200, headers);
      }

      // Management routes below require ADMIN_TOKEN when configured
      if (!isAdminAuthorized(request, this.env)) {
        return errorResponse('Chưa đăng nhập hoặc mã quản trị không đúng.', 401);
      }

      if (path === '/api/catalog' && request.method === 'GET') {
        return jsonResponse({ catalog: this.repo.getCatalog() });
      }

      const sectionMatch = path.match(/^\/api\/catalog\/(razr1|razr2|razr3|colors)$/);
      if (sectionMatch && (request.method === 'PUT' || request.method === 'PATCH')) {
        const rawSection = sectionMatch[1];
        const section: CatalogSection = rawSection === 'colors' ? 'razr1' : (rawSection as CatalogSection);
        const body = await request.json();
        const validated =
          section === 'razr2' ? validateRazr2Options(body) : validateColorsCatalog(body);
        const catalog = this.repo.saveSection(section, validated);
        return jsonResponse({ catalog, saved: section });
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
          return errorResponse('Vui lòng chọn tệp hình ảnh.', 400);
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

        // Delete the previous uploaded image before saving the new one when no other item shares it.
        const replaceUrl = form.get('replaceUrl');
        let replacedDeleted = false;
        if (typeof replaceUrl === 'string' && replaceUrl.trim().length > 0) {
          const oldKey = extractMediaObjectKey(replaceUrl);
          if (oldKey && this.repo.countMediaReferences(oldKey) <= 1) {
            replacedDeleted = this.repo.deleteMediaByKey(oldKey);
          }
        }

        const asset = this.repo.saveMedia({
          id,
          objectKey,
          filename: safeName,
          contentType: file.type,
          sizeBytes: buffer.byteLength,
          data: buffer,
        });
        return jsonResponse({ asset, replacedDeleted }, 201);
      }

      const mediaDeleteMatch = path.match(/^\/api\/media\/([^/]+)$/);
      if (mediaDeleteMatch && request.method === 'DELETE') {
        const id = decodeURIComponent(mediaDeleteMatch[1]);
        if (!this.repo.deleteMedia(id)) return errorResponse('Không tìm thấy hình ảnh để xóa.', 404);
        return jsonResponse({ deleted: true, id });
      }

      return errorResponse('Đường dẫn không tồn tại.', 404);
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
