import type {
  PaletteColor,
  Razr1Config,
  Razr2Config,
  Razr2Option,
  Razr3Backdrop,
  Razr3Config,
} from './types';

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/;
const KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,47}$/;

export function normalizeSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned;
}

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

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

export function validateRazr1(raw: unknown): Razr1Config {
  if (!raw || typeof raw !== 'object') throw new Error('Cấu hình Razr I không hợp lệ.');
  const input = raw as Record<string, unknown>;
  if (!Array.isArray(input.palette) || input.palette.length < 4 || input.palette.length > 60) {
    throw new Error('Bảng màu Razr I cần từ 4 đến 60 màu.');
  }

  const seenKeys = new Set<string>();
  const palette: PaletteColor[] = input.palette.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new Error(`Màu #${idx + 1} không hợp lệ.`);
    const entry = item as Record<string, unknown>;
    const key = typeof entry.key === 'string' ? entry.key.trim().toLowerCase() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const color = typeof entry.color === 'string' ? entry.color.trim().toUpperCase() : '';
    if (!KEY_PATTERN.test(key)) {
      throw new Error(`Mã key "${key}" không hợp lệ (chỉ dùng chữ thường, số, - hoặc _).`);
    }
    if (seenKeys.has(key)) throw new Error(`Trùng key màu "${key}" trong Razr I.`);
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

  const fixedBackgroundKey =
    typeof input.fixedBackgroundKey === 'string' ? input.fixedBackgroundKey.trim().toLowerCase() : '';
  if (!fixedBackgroundKey || (fixedBackgroundKey !== 'white' && !seenKeys.has(fixedBackgroundKey))) {
    throw new Error('Fixed Background phải thuộc bảng màu Razr I.');
  }

  if (!Array.isArray(input.slots) || input.slots.length !== 4) {
    throw new Error('Razr I cần đúng 4 slot rèm (M1..M4).');
  }
  const slots = input.slots.map((s) => (typeof s === 'string' ? s.trim().toLowerCase() : '')) as [
    string,
    string,
    string,
    string,
  ];
  if (new Set(slots).size !== 4) {
    throw new Error('4 slot rèm (M1..M4) phải dùng 4 key màu khác nhau.');
  }
  for (const key of slots) {
    if (!seenKeys.has(key)) throw new Error(`Slot rèm dùng key "${key}" không tồn tại trong bảng màu.`);
  }

  return { fixedBackgroundKey, slots, palette };
}

export function validateRazr2(raw: unknown): Razr2Config {
  if (!raw || typeof raw !== 'object') throw new Error('Cấu hình Razr II không hợp lệ.');
  const input = raw as Record<string, unknown>;
  if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 100) {
    throw new Error('Razr II cần từ 2 đến 100 lựa chọn tên/màu.');
  }

  const seenNames = new Set<string>();
  const options: Razr2Option[] = input.options.map((item, idx) => {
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

  const position1Name = typeof input.position1Name === 'string' ? input.position1Name.trim() : '';
  const position2Name = typeof input.position2Name === 'string' ? input.position2Name.trim() : '';
  if (!position1Name || !position2Name || position1Name.length > 40 || position2Name.length > 40) {
    throw new Error('Vị trí 1 và Vị trí 2 phải có tên từ 1–40 ký tự.');
  }
  if (position1Name.toLowerCase() === position2Name.toLowerCase()) {
    throw new Error('Vị trí 1 và Vị trí 2 phải chọn 2 tên khác nhau.');
  }
  if (!seenNames.has(position1Name.toLowerCase())) {
    throw new Error(`Vị trí 1 ("${position1Name}") chưa có trong danh sách options Razr II.`);
  }
  if (!seenNames.has(position2Name.toLowerCase())) {
    throw new Error(`Vị trí 2 ("${position2Name}") chưa có trong danh sách options Razr II.`);
  }

  return { position1Name, position2Name, options };
}

export function validateRazr3(raw: unknown): Razr3Config {
  if (!raw || typeof raw !== 'object') throw new Error('Cấu hình Camera RAZR 3 không hợp lệ.');
  const input = raw as Record<string, unknown>;
  if (!Array.isArray(input.backdrops) || input.backdrops.length !== 5) {
    throw new Error('Camera RAZR 3 cần đúng 5 backdrop (Fixed + M1..M4).');
  }

  const expectedSlots: Array<{ slot: Razr3Backdrop['slot']; label: string }> = [
    { slot: 'fixed', label: 'Fixed (ID 0)' },
    { slot: 'm1', label: 'M1 · R1/R2' },
    { slot: 'm2', label: 'M2 · R3/R4' },
    { slot: 'm3', label: 'M3 · R5/R6' },
    { slot: 'm4', label: 'M4 · R7/R8' },
  ];

  const seenKeys = new Set<string>();
  const backdrops = input.backdrops.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new Error(`Backdrop #${idx + 1} không hợp lệ.`);
    const entry = item as Record<string, unknown>;
    const key = typeof entry.key === 'string' ? entry.key.trim().toLowerCase() : '';
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const color = typeof entry.color === 'string' ? entry.color.trim().toUpperCase() : '';
    if (!KEY_PATTERN.test(key)) throw new Error(`Key "${key}" trong RAZR 3 không hợp lệ.`);
    if (seenKeys.has(key)) throw new Error(`5 backdrop trong RAZR 3 phải có key khác nhau (trùng "${key}").`);
    seenKeys.add(key);
    if (!name || name.length > 40) throw new Error(`Tên backdrop "${key}" phải từ 1–40 ký tự.`);
    if (!isValidHex(color)) throw new Error(`Mã màu của "${name}" phải theo định dạng #RRGGBB.`);
    return {
      slot: expectedSlots[idx].slot,
      label: expectedSlots[idx].label,
      key,
      name,
      color,
      previewImage: sanitizeImageUrl(entry.previewImage),
      piPath: sanitizeOptionalText(entry.piPath, 240),
    };
  }) as Razr3Config['backdrops'];

  const outsideInput = (input.outside ?? {}) as Record<string, unknown>;
  const outsideName = typeof outsideInput.name === 'string' ? outsideInput.name.trim() : '';
  const outsideColor = typeof outsideInput.color === 'string' ? outsideInput.color.trim().toUpperCase() : '';
  if (!outsideName || outsideName.length > 40) {
    throw new Error('Tên cảnh ngoài trời (Outside) phải từ 1–40 ký tự.');
  }
  if (!isValidHex(outsideColor)) {
    throw new Error('Màu của cảnh ngoài trời (Outside) phải theo định dạng #RRGGBB.');
  }

  return {
    backdrops,
    outside: {
      name: outsideName,
      color: outsideColor,
      previewImage: sanitizeImageUrl(outsideInput.previewImage),
    },
  };
}
