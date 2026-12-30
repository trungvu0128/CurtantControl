import type { PaletteColor, Razr2Option } from './types';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function isValidHex(color: string): boolean {
  return typeof color === 'string' && HEX_COLOR.test(color.trim());
}

export function sanitizeImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    throw new Error('Đường dẫn hình ảnh tối đa 500 ký tự.');
  }
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('avares://') ||
    trimmed.startsWith('Backgrounds/')
  ) {
    return trimmed;
  }
  throw new Error('Đường dẫn hình ảnh phải bắt đầu bằng /, https://, http://, Backgrounds/ hoặc avares://.');
}

function sanitizeOptionalText(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

export function validateColorsCatalog(raw: unknown): PaletteColor[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).colors)
      ? ((raw as Record<string, unknown>).colors as unknown[])
      : null;
  if (!list || list.length < 1 || list.length > 100) {
    throw new Error('Bảng màu colors.json cần từ 1 đến 100 màu.');
  }

  const seenKeys = new Set<string>();
  return list.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new Error(`Màu #${idx + 1} không hợp lệ.`);
    const entry = item as Record<string, unknown>;
    const key = typeof entry.key === 'string' ? entry.key.trim().toLowerCase() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const color = typeof entry.color === 'string' ? entry.color.trim().toUpperCase() : '';
    if (!KEY_PATTERN.test(key)) {
      throw new Error(`Mã key "${key}" không hợp lệ (chỉ dùng chữ thường, số, - hoặc _).`);
    }
    if (seenKeys.has(key)) throw new Error(`Trùng key màu "${key}".`);
    seenKeys.add(key);
    if (!name || name.length > 40) throw new Error(`Tên màu "${key}" phải từ 1–40 ký tự.`);
    if (!isValidHex(color)) throw new Error(`Mã màu của "${name}" phải theo định dạng #RRGGBB.`);
    return {
      key,
      name,
      color,
      previewImage: sanitizeImageUrl(entry.previewImage),
      piPath: sanitizeOptionalText(entry.piPath, 240),
    };
  });
}

export function validateRazr2Options(raw: unknown): Razr2Option[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).options)
      ? ((raw as Record<string, unknown>).options as unknown[])
      : null;
  if (!list || list.length < 1 || list.length > 120) {
    throw new Error('Danh sách Razr II cần từ 1 đến 120 option.');
  }

  const seenNames = new Set<string>();
  return list.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new Error(`Option #${idx + 1} không hợp lệ.`);
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const color = typeof entry.color === 'string' ? entry.color.trim() : '';
    if (!name || name.length > 40) throw new Error(`Tên option #${idx + 1} phải từ 1–40 ký tự.`);
    const lower = name.toLowerCase();
    if (seenNames.has(lower)) throw new Error(`Tên option "${name}" bị trùng trong Razr II.`);
    seenNames.add(lower);
    if (!color || color.length > 64) throw new Error(`Màu của "${name}" không được trống (tối đa 64 ký tự).`);
    return {
      name,
      color: isValidHex(color) ? color.toUpperCase() : color.toLowerCase(),
      previewImage: sanitizeImageUrl(entry.previewImage),
      piPath: sanitizeOptionalText(entry.piPath, 240),
    };
  });
}
