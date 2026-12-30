import { createTranslator } from './i18n.js';

const state = {
  lang: localStorage.getItem('razr_ui_lang') === 'ko' ? 'ko' : 'vi',
  authRequired: false,
  token: localStorage.getItem('razr_admin_token') || '',
  stores: [],
  activeStore: null,
  draft: null, // Deep clone of activeStore.configs
  activeTab: 'razr1',
  dirtyTabs: new Set(),
  stockImages: [],
  mediaAssets: [],
  previewIndex: { razr1: 0, razr2: 0, razr3: 0 },
  exportView: 'colors.json',
  showApiKey: false,
  storeModalMode: 'create', // 'create' | 'edit' | 'clone'
  mediaCallback: null,
  mediaTab: 'stock',
  razr2Search: '',
  addItemDraft: { mode: 'razr1', imageUrl: null, piPath: null },
};

const $ = (id) => document.getElementById(id);
const t = createTranslator(() => state.lang);

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');
  document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === state.lang));
  const setText = (sel, key) => { const el = document.querySelector(sel); if (el) el.textContent = t(key); };
  const setHtml = (sel, key) => { const el = document.querySelector(sel); if (el) el.innerHTML = t(key); };
  setText('.brand-sub', 'brandSub');
  $('mobileMenuBtn')?.setAttribute('aria-label', t('openStoresAria'));
  $('closeRailBtn')?.setAttribute('aria-label', t('closeStoresAria'));
  setText('#openMediaBtn .label-desktop', 'btnLibrary');
  setText('#openMediaBtn .label-mobile', 'btnLibraryShort');
  setText('#authBtn .label-desktop', 'btnAdmin');
  setText('#authBtn .label-mobile', 'btnAdminShort');
  setText('#newStoreBtn .label-desktop', 'btnNewStore');
  setText('#newStoreBtn .label-mobile', 'btnNewStoreShort');
  setText('.rail-heading-left span:first-child', 'storesHeading');
  if ($('storeSearch')) $('storeSearch').placeholder = t('searchStorePlaceholder');
  setText('#emptyState h2', 'emptyTitle');
  setHtml('#emptyState p', 'emptyDesc');
  setText('#emptyCreateBtn', 'emptyCreate');
  setText('#mobileSwitchStoreBtn', 'btnSwitchStore');
  setText('#editStoreMetaBtn', 'btnEditStore');
  setText('#cloneStoreBtn', 'btnCloneStore');
  setText('#mobileSaveBtn', 'btnSaveNow');
  setText('.mobile-save-info strong', 'mobileDirtyTitle');
  setText('#tab-razr1 span', 'tabRazr1'); setText('#tab-razr1 small', 'tabRazr1Sub');
  setText('#tab-razr2 span', 'tabRazr2'); setText('#tab-razr2 small', 'tabRazr2Sub');
  setText('#tab-razr3 span', 'tabRazr3'); setText('#tab-razr3 small', 'tabRazr3Sub');
  setText('#tab-export span', 'tabExport'); setText('#tab-export small', 'tabExportSub');
  setText('#dirtyChip', 'dirtyBadge');
  setText('#mediaTabStock', 'mediaTabStock');
  setText('#uploadLabel span', 'mediaUploadBtn');
  setText('#mediaDropzone', 'mediaDropzone');
  setText('#mediaCustomPane .field > span', 'mediaCustomLabel');
  setHtml('#mediaCustomPane .field > small', 'mediaCustomHint');
  setText('#clearImageBtn', 'removeImage');
  setText('#applyCustomUrlBtn', 'btnApplyUrl');
  setText('#mediaTabCustom', 'mediaTabCustom');
  setText('#addItemPickImgBtn', 'chooseImage');
  setText('#addItemClearImgBtn', 'removeImage');
  setText('#addItemThumbBtn .thumb-overlay', 'chooseImage');
  setText('#addItemForm .modal-foot [data-close="addItemModal"]', 'cancel');
  setText('#storeForm .modal-foot [data-close="storeModal"]', 'cancel');
  setText('#authForm .modal-foot [data-close="authModal"]', 'cancel');
  document.querySelectorAll('.modal-head .icon-close').forEach((btn) => btn.setAttribute('aria-label', t('closeAria')));
  $('storeRail')?.setAttribute('aria-label', t('storesNavAria'));
  $('storeList')?.setAttribute('aria-label', t('selectStoreAria'));
  document.querySelector('.tab-bar')?.setAttribute('aria-label', t('razrTabsAria'));
  $('addItemThumbBtn')?.setAttribute('title', t('chooseImageTitle'));
  $('inputItemColorPicker')?.setAttribute('aria-label', t('pickColorAria'));
  if ($('inputItemKey')) $('inputItemKey').placeholder = t('addKeyPlaceholder');
  if ($('inputStoreSlug')) $('inputStoreSlug').placeholder = t('storeSlugPlaceholder');
  if ($('inputAdminToken')) $('inputAdminToken').placeholder = t('adminTokenPlaceholder');
  if ($('customImageUrlInput')) $('customImageUrlInput').placeholder = t('customImageUrlPlaceholder');
  setText('#authModal h2', 'authTitle');
  setHtml('.auth-hint', 'authHint');
  setText('#logoutBtn', 'authLogout');
  setText('#authForm button[type="submit"]', 'confirm');
  const nmLbl = document.querySelector('#addItemForm label.field > span'); if (nmLbl) nmLbl.textContent = t('addNameLabel');
  if ($('inputItemName')) $('inputItemName').placeholder = t('addNamePlaceholder');
  setText('#addItemKeyField > span', 'addKeyLabel');
  setHtml('#addItemKeyField > small', 'addKeyHint');
  setText('label[for="inputItemHex"] span', 'addColorLabel');
  setText('#addItemAssignLabel', 'addAssignLabel');
  setText('.add-item-preview-meta small', 'addNoImgHint');
  setText('#slugField > span', 'storeSlugLabel');
  setHtml('#slugField > small', 'storeSlugHint');
  setText('#cloneField > span', 'storeCloneLabel');
  setText('#deleteStoreBtn', 'btnDeleteStore');
  if ($('inputStoreName')) $('inputStoreName').placeholder = t('storeNamePlaceholder');
  if ($('inputStoreLocation')) $('inputStoreLocation').placeholder = t('storeLocPlaceholder');
  if ($('inputStoreNotes')) $('inputStoreNotes').placeholder = t('storeNotesPlaceholder');
  const storeFields = document.querySelectorAll('#storeForm .field > span');
  if (storeFields[0]) storeFields[0].textContent = t('storeNameLabel');
  if (storeFields[2]) storeFields[2].textContent = t('storeLocLabel');
  if (storeFields[4]) storeFields[4].textContent = t('storeNotesLabel');
  if ($('mediaTabStock')) $('mediaTabStock').textContent = t('mediaTabStock', { n: state.stockImages.length || 20 });
  if ($('mediaTabUploaded')) $('mediaTabUploaded').textContent = t('mediaTabUploaded', { n: state.mediaAssets.length });
}

function setLanguage(lang) {
  state.lang = lang === 'ko' ? 'ko' : 'vi';
  localStorage.setItem('razr_ui_lang', state.lang);
  applyStaticI18n();
  renderStoreList();
  renderStoreHeader();
  renderActiveTab();
  renderMediaModal();
  updateDirtyUi();
}

function slugifyKey(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function isHex(val) {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function resolveColorHex(keyOrHex, palette) {
  if (isHex(keyOrHex)) return keyOrHex.toUpperCase();
  const hit = (palette || []).find((c) => c.key.toLowerCase() === String(keyOrHex || '').toLowerCase());
  return hit ? hit.color : '#85858C';
}

function contrastInk(hex) {
  if (!isHex(hex)) return '#FFFFFF';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#161614' : '#FFFFFF';
}

function resolveWebImage(path) {
  if (!path) return null;
  if (path.startsWith('avares://CurtantControl/Assets/RazrII/miller.jpg')) return '/stock/miller.webp';
  if (path.startsWith('avares://CurtantControl/Assets/RazrII/black-hole.jpg')) return '/stock/black-hole.webp';
  if (path.startsWith('Backgrounds/')) {
    const stem = path.slice('Backgrounds/'.length).replace(/\.(png|jpg|jpeg|webp)$/i, '');
    return `/stock/${stem}.webp`;
  }
  return path;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat(state.lang === 'ko' ? 'ko-KR' : 'vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function toast(message, kind = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  $('toastRegion').appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;
  if (res.status === 401) {
    $('authBtn').classList.remove('hidden');
    $('authModal').showModal();
    throw new Error(data?.error || t('errAuthRequired'));
  }
  if (!res.ok) {
    throw new Error(data?.error || t('errHttp', { status: res.status }));
  }
  return data;
}

function markDirty(tab) {
  state.dirtyTabs.add(tab);
  updateDirtyUi();
}

function updateDirtyUi() {
  const hasDirty = state.dirtyTabs.size > 0;
  $('dirtyChip').classList.toggle('hidden', !hasDirty);
  const saveBtn = $('saveConfigBtn');
  const mobileBar = $('mobileSaveBar');
  const mobileBtn = $('mobileSaveBtn');
  const mobileMeta = $('mobileSaveMeta');
  if (mobileBar) {
    mobileBar.classList.toggle('hidden', !hasDirty || !state.activeStore);
    if (hasDirty && mobileMeta) {
      mobileMeta.textContent = t('mobileDirtyTabs', { tabs: Array.from(state.dirtyTabs).map((x) => x.toUpperCase()).join(', ') });
    }
    if (mobileBtn) {
      mobileBtn.disabled = !hasDirty;
      mobileBtn.textContent = hasDirty ? t('btnSaveNow') : t('btnSaved');
    }
  }
  saveBtn.disabled = !hasDirty;
  saveBtn.textContent = !hasDirty
    ? t('btnSaved')
    : state.dirtyTabs.size > 1
      ? t('btnSaveTabs', { n: state.dirtyTabs.size })
      : t('btnSave');
}

function thumbHtml(imgUrl, fallbackColor, attr) {
  const resolved = resolveWebImage(imgUrl);
  const bgStyle = `style="background:${escapeHtml(fallbackColor || '#85858C')}"`;
  return `
    <button type="button" class="thumb-btn" ${bgStyle} ${attr} title="${escapeHtml(t('changeImageTitle'))}">
      ${resolved ? `<img src="${escapeHtml(resolved)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <span class="thumb-overlay">${t('changeImage')}</span>
    </button>`;
}

// ---------- Initial Load ----------
async function init() {
  applyStaticI18n();
  bindShellEvents();
  try {
    const [health, stock] = await Promise.all([
      fetch('/api/health').then((r) => r.json()),
      fetch('/api/stock').then((r) => r.json()),
    ]);
    state.authRequired = Boolean(health.authRequired);
    state.stockImages = stock.images || [];
    if (state.authRequired) {
      $('authBtn').classList.remove('hidden');
      if (!health.authorized && !state.token) {
        $('authModal').showModal();
        return;
      }
    }
    await loadStores();
    await loadMedia();
  } catch (err) {
    toast(t('errConnect', { msg: err.message }), 'err');
  }
}

async function loadStores(preferSlug) {
  const data = await apiFetch('/api/stores');
  state.stores = data.stores || [];
  renderStoreList();
  if (state.stores.length === 0) {
    state.activeStore = null;
    state.draft = null;
    $('emptyState').classList.remove('hidden');
    $('storeShell').classList.add('hidden');
    return;
  }
  const targetSlug = preferSlug || state.activeStore?.slug || state.stores[0].slug;
  const exists = state.stores.some((s) => s.slug === targetSlug);
  await selectStore(exists ? targetSlug : state.stores[0].slug);
}

async function loadMedia() {
  try {
    const data = await apiFetch('/api/media');
    state.mediaAssets = data.assets || [];
    renderMediaModal();
  } catch {
    // Non-fatal during unauthenticated startup
  }
}

async function selectStore(slug) {
  if (state.dirtyTabs.size > 0 && state.activeStore && state.activeStore.slug !== slug) {
    if (!confirm(t('confirmSwitchStore'))) return;
  }
  const data = await apiFetch(`/api/stores/${encodeURIComponent(slug)}`);
  state.activeStore = data.store;
  state.draft = deepClone(data.store.configs);
  state.dirtyTabs.clear();
  state.showApiKey = false;
  closeMobileRail();
  renderStoreList();
  renderStoreHeader();
  renderActiveTab();
  updateDirtyUi();
}

// ---------- Store List & Header ----------
function renderStoreList() {
  const query = $('storeSearch').value.trim().toLowerCase();
  const filtered = state.stores.filter(
    (s) =>
      !query ||
      s.name.toLowerCase().includes(query) ||
      s.slug.toLowerCase().includes(query) ||
      s.location.toLowerCase().includes(query)
  );
  $('storeCount').textContent = state.stores.length;
  const list = $('storeList');
  if (filtered.length === 0) {
    list.innerHTML = `<div style="padding:18px 10px;text-align:center;color:var(--ink-tertiary);font-size:12.5px">${t('noStoreFound')}</div>`;
    return;
  }
  list.innerHTML = filtered
    .map((s) => {
      const active = state.activeStore?.slug === s.slug ? 'active' : '';
      const dots = (arr) =>
        (arr || []).map((hex) => `<span class="mini-dot" style="background:${escapeHtml(hex)}"></span>`).join('');
      return `
        <button type="button" class="store-item ${active}" data-store-slug="${escapeHtml(s.slug)}" role="option" aria-selected="${Boolean(active)}">
          <div class="store-item-top">
            <span class="store-item-name">${escapeHtml(s.name)}</span>
            <span class="store-item-ver">v${s.version}</span>
          </div>
          <div class="store-item-loc">${escapeHtml(s.location || s.slug)}</div>
          <div class="store-swatch-map">
            <span class="mini-razr" title="Razr I">I ${dots(s.previewSwatches?.razr1)}</span>
            <span class="mini-razr" title="Razr II">II ${dots(s.previewSwatches?.razr2)}</span>
            <span class="mini-razr" title="RAZR 3">3 ${dots(s.previewSwatches?.razr3)}</span>
          </div>
        </button>`;
    })
    .join('');

  list.querySelectorAll('[data-store-slug]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectStore(btn.dataset.storeSlug).catch((err) => toast(err.message, 'err'));
    });
  });
}

function renderStoreHeader() {
  if (!state.activeStore) return;
  $('emptyState').classList.add('hidden');
  $('storeShell').classList.remove('hidden');
  $('storeTitle').textContent = state.activeStore.name;
  $('storeSlug').textContent = state.activeStore.slug;
  $('storeVersion').textContent = `v${state.activeStore.version}`;
  $('storeLocation').textContent = state.activeStore.location || t('noLocation');
  $('storeUpdated').textContent = `${t('updatedAt')} ${formatDate(state.activeStore.updatedAt)}`;
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `panel-${tab}`);
  });
  renderActiveTab();
  updateDirtyUi();
}

function renderActiveTab() {
  if (!state.activeStore || !state.draft) return;
  if (state.activeTab === 'razr1') renderRazr1();
  if (state.activeTab === 'razr2') renderRazr2();
  if (state.activeTab === 'razr3') renderRazr3();
  if (state.activeTab === 'export') renderExport();
}

// ---------- RAZR I EDITOR ----------
function renderRazr1() {
  const cfg = state.draft.razr1;
  const panel = $('panel-razr1');
  const slotDefs = [
    { role: 'fixed', label: 'Background 1 · Fixed (ID 0)', getKey: () => cfg.fixedBackgroundKey },
    { role: 'm1', label: 'M1 · R1/R2', getKey: () => cfg.slots[0], slotIdx: 0 },
    { role: 'm2', label: 'M2 · R3/R4', getKey: () => cfg.slots[1], slotIdx: 1 },
    { role: 'm3', label: 'M3 · R5/R6', getKey: () => cfg.slots[2], slotIdx: 2 },
    { role: 'm4', label: 'M4 · R7/R8', getKey: () => cfg.slots[3], slotIdx: 3 },
  ];

  const slotRows = slotDefs
    .map((def, idx) => {
      const key = def.getKey();
      const preset = cfg.palette.find((c) => c.key === key) || cfg.palette[0];
      const options = cfg.palette
        .map((c) => `<option value="${escapeHtml(c.key)}" ${c.key === key ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.key)})</option>`)
        .join('');
      return `
        <div class="slot-row">
          ${thumbHtml(preset.previewImage, preset.color, `data-r1-img="${escapeHtml(preset.key)}"`)}
          <div class="slot-fields">
            <div class="slot-meta">
              <span class="slot-badge">${escapeHtml(def.label)}</span>
              <select class="select" style="width:auto;min-width:165px;height:28px;font-size:12px" data-r1-assign="${idx}" aria-label="${escapeHtml(t('assignColorAria', { label: def.label }))}">
                ${options}
              </select>
            </div>
            <div class="slot-controls slot-controls-two">
              <input class="input" type="text" maxlength="40" value="${escapeHtml(preset.name)}" data-r1-name="${escapeHtml(preset.key)}" placeholder="${escapeHtml(t('displayNamePlaceholder'))}">
              <div class="color-group">
                <input class="color-picker" type="color" value="${escapeHtml(preset.color)}" data-r1-color="${escapeHtml(preset.key)}" aria-label="${escapeHtml(t('pickColorAria'))}">
                <input class="input hex-input" type="text" maxlength="7" value="${escapeHtml(preset.color)}" data-r1-hex="${escapeHtml(preset.key)}" aria-label="${escapeHtml(t('hexCodeAria'))}">
              </div>
            </div>
          </div>
        </div>`;
    })
    .join('');

  const previewSlots = slotDefs.map((def) => {
    const key = def.getKey();
    return cfg.palette.find((c) => c.key === key) || cfg.palette[0];
  });
  const activePreviewIdx = Math.min(state.previewIndex.razr1, previewSlots.length - 1);
  const activePreset = previewSlots[activePreviewIdx];
  const activeImg = resolveWebImage(activePreset.previewImage);

  const paletteCards = cfg.palette
    .map((c) => {
      const inUse = c.key === cfg.fixedBackgroundKey || cfg.slots.includes(c.key);
      return `
        <div class="catalog-card">
          ${thumbHtml(c.previewImage, c.color, `data-r1-img="${escapeHtml(c.key)}"`)}
          <div class="catalog-card-body">
            <input class="input" style="height:30px;font-size:12.5px" maxlength="40" value="${escapeHtml(c.name)}" data-r1-name="${escapeHtml(c.key)}">
            <div class="catalog-card-row">
              <input class="color-picker" style="width:28px;height:28px" type="color" value="${escapeHtml(c.color)}" data-r1-color="${escapeHtml(c.key)}">
              <input class="input hex-input" style="height:28px;font-size:11.5px" maxlength="7" value="${escapeHtml(c.color)}" data-r1-hex="${escapeHtml(c.key)}">
            </div>
            <div class="catalog-card-foot">
              <span class="key-tag">${escapeHtml(c.key)}</span>
              ${
                inUse
                  ? `<span>${t('inUse')}</span>`
                  : `<button type="button" class="btn-danger-text" style="border:none;cursor:pointer;font-size:11px;border-radius:4px" data-r1-del="${escapeHtml(c.key)}">${t('delete')}</button>`
              }
            </div>
          </div>
        </div>`;
    })
    .join('');

  panel.innerHTML = `
    <div class="editor-grid">
      <div>
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2>${t('r1Title')}</h2>
              <p>${t('r1Desc')}</p>
            </div>
            <span class="version-chip">v${state.activeStore.configVersions.razr1}</span>
          </div>
          <div class="card-body">
            <div class="slot-list">${slotRows}</div>
          </div>
        </div>
      </div>

      <div class="preview-sticky">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2>${t('r1PreviewTitle')}</h2>
              <p>${t('r1PreviewDesc')}</p>
            </div>
          </div>
          <div class="card-body">
            <div class="pi-screen">
              <div class="pi-topbar">
                <span>CAMERA RAZR I</span>
                <span>${escapeHtml(state.activeStore.name.toUpperCase())}</span>
              </div>
              <div class="pi-body-r1">
                <div class="pi-buttons">
                  ${previewSlots
                    .map(
                      (c, i) => `
                    <button type="button" class="pi-color-btn ${i === activePreviewIdx ? 'selected' : ''}" data-r1-prev="${i}"
                      style="background:${escapeHtml(c.color)};color:${contrastInk(c.color)}">
                      ${escapeHtml(c.name)}
                    </button>`
                    )
                    .join('')}
                </div>
                <div class="pi-preview-frame" style="background:${escapeHtml(activePreset.color)}">
                  ${activeImg ? `<img src="${escapeHtml(activeImg)}" alt="${escapeHtml(activePreset.name)}" onerror="this.remove()">` : ''}
                  <div class="pi-preview-caption">${escapeHtml(activePreset.name)} · ${escapeHtml(activePreset.color)}</div>
                </div>
              </div>
            </div>
            <p class="preview-note">${t('r1PreviewNote')}</p>
          </div>
        </div>
      </div>
    </div>

    <div class="surface-card catalog-section">
      <div class="card-head">
        <div>
          <h2>${t('r1PaletteTitle', { n: cfg.palette.length })}</h2>
          <p>${t('r1PaletteDesc')}</p>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="addR1ColorBtn">${t('btnAddColor')}</button>
      </div>
      <div class="card-body">
        <div class="catalog-list">${paletteCards}</div>
      </div>
    </div>
  `;

  panel.querySelectorAll('[data-r1-assign]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const idx = Number(sel.dataset.r1Assign);
      const nextKey = sel.value;
      if (idx === 0) {
        cfg.fixedBackgroundKey = nextKey;
      } else {
        const sIdx = idx - 1;
        const dup = cfg.slots.indexOf(nextKey);
        if (dup >= 0 && dup !== sIdx) {
          // Swap cleanly so 4 motor slots remain unique.
          cfg.slots[dup] = cfg.slots[sIdx];
        }
        cfg.slots[sIdx] = nextKey;
      }
      markDirty('razr1');
      renderRazr1();
    });
  });

  panel.querySelectorAll('[data-r1-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const c = cfg.palette.find((x) => x.key === inp.dataset.r1Name);
      if (!c) return;
      c.name = inp.value;
      markDirty('razr1');
    });
    inp.addEventListener('change', () => renderRazr1());
  });

  panel.querySelectorAll('[data-r1-color]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const c = cfg.palette.find((x) => x.key === inp.dataset.r1Color);
      if (!c) return;
      c.color = inp.value.toUpperCase();
      markDirty('razr1');
      panel.querySelectorAll(`[data-r1-hex="${c.key}"]`).forEach((h) => { h.value = c.color; });
    });
    inp.addEventListener('change', () => renderRazr1());
  });

  panel.querySelectorAll('[data-r1-hex]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = inp.value.trim().toUpperCase();
      if (!isHex(v)) return;
      const c = cfg.palette.find((x) => x.key === inp.dataset.r1Hex);
      if (!c) return;
      c.color = v;
      markDirty('razr1');
      panel.querySelectorAll(`[data-r1-color="${c.key}"]`).forEach((p) => { p.value = v; });
    });
    inp.addEventListener('change', () => renderRazr1());
  });

  panel.querySelectorAll('[data-r1-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = cfg.palette.find((x) => x.key === btn.dataset.r1Img);
      if (!c) return;
      openMediaPicker(t('pickImgTitle', { name: c.name }), c.previewImage, (url, piPath) => {
        c.previewImage = url;
        c.piPath = piPath ?? null;
        markDirty('razr1');
        renderRazr1();
      });
    });
  });

  panel.querySelectorAll('[data-r1-prev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.previewIndex.razr1 = Number(btn.dataset.r1Prev);
      renderRazr1();
    });
  });

  panel.querySelectorAll('[data-r1-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.palette = cfg.palette.filter((c) => c.key !== btn.dataset.r1Del);
      markDirty('razr1');
      renderRazr1();
    });
  });

  $('addR1ColorBtn').addEventListener('click', () => openAddItemModal('razr1'));
}

// ---------- RAZR II EDITOR ----------
function renderRazr2() {
  const cfg = state.draft.razr2;
  const palette = state.draft.razr1.palette;
  const panel = $('panel-razr2');

  const findOpt = (name) => cfg.options.find((o) => o.name.toLowerCase() === String(name || '').toLowerCase()) || cfg.options[0];
  const pos1 = findOpt(cfg.position1Name);
  const pos2 = findOpt(cfg.position2Name);

  const optionChoices = (selectedName) =>
    cfg.options
      .map((o) => `<option value="${escapeHtml(o.name)}" ${o.name === selectedName ? 'selected' : ''}>${escapeHtml(o.name)}</option>`)
      .join('');

  const q = state.razr2Search.trim().toLowerCase();
  const visibleOptions = cfg.options
    .map((o, idx) => ({ o, idx }))
    .filter(({ o }) => !q || o.name.toLowerCase().includes(q) || o.color.toLowerCase().includes(q));

  const optionCards = visibleOptions
    .map(({ o, idx }) => {
      const hex = resolveColorHex(o.color, palette);
      const isSelected = o.name === cfg.position1Name || o.name === cfg.position2Name;
      return `
        <div class="catalog-card">
          ${thumbHtml(o.previewImage, hex, `data-r2-img="${idx}"`)}
          <div class="catalog-card-body">
            <input class="input" style="height:30px;font-size:12.5px" maxlength="40" value="${escapeHtml(o.name)}" data-r2-name="${idx}" placeholder="${escapeHtml(t('roomNamePlaceholder'))}">
            <div class="catalog-card-row">
              <input class="color-picker" style="width:28px;height:28px" type="color" value="${escapeHtml(hex)}" data-r2-picker="${idx}">
              <input class="input hex-input" style="height:28px;font-size:11.5px;text-transform:none" maxlength="64" value="${escapeHtml(o.color)}" data-r2-color="${idx}" placeholder="${escapeHtml(t('colorKeyOrHexPlaceholder'))}">
            </div>
            <div class="catalog-card-foot">
              <span>${isSelected ? t('assignedPos') : t('catalog')}</span>
              ${
                isSelected
                  ? ''
                  : `<button type="button" class="btn-danger-text" style="border:none;cursor:pointer;font-size:11px;border-radius:4px" data-r2-del="${idx}">${t('delete')}</button>`
              }
            </div>
          </div>
        </div>`;
    })
    .join('');

  const posCard = (num, opt, selectedName) => {
    const hex = resolveColorHex(opt?.color, palette);
    const img = resolveWebImage(opt?.previewImage);
    return `
      <div class="pos-card">
        <div class="pos-card-head">
          <span class="slot-badge">${t('r2Pos', { n: num })}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-r2-pos-img="${num}">${t('changeImage')}</button>
        </div>
        <div class="pos-preview" style="background:${escapeHtml(hex)}">
          ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(opt?.name)}" onerror="this.remove()">` : ''}
          <div class="pos-preview-overlay">
            <span class="mini-dot" style="background:${escapeHtml(hex)}"></span>
            <span>${escapeHtml(opt?.name || '')}</span>
          </div>
        </div>
        <select class="select" data-r2-pos="${num}" aria-label="${escapeHtml(t('selectPosAria', { n: num }))}">
          ${optionChoices(selectedName)}
        </select>
      </div>`;
  };

  panel.innerHTML = `
    <div class="editor-grid">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2>${t('r2Title')}</h2>
            <p>${t('r2Desc')}</p>
          </div>
          <span class="version-chip">v${state.activeStore.configVersions.razr2}</span>
        </div>
        <div class="card-body">
          <div class="pos-grid">
            ${posCard(1, pos1, cfg.position1Name)}
            ${posCard(2, pos2, cfg.position2Name)}
          </div>
        </div>
      </div>

      <div class="preview-sticky">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2>${t('r2PreviewTitle')}</h2>
              <p>${t('r2PreviewDesc')}</p>
            </div>
          </div>
          <div class="card-body">
            <div class="pi-screen">
              <div class="pi-topbar">
                <span>CAMERA RAZR II</span>
                <span style="color:#ff3b47">● ${state.previewIndex.razr2 === 0 ? escapeHtml(pos1.name) : escapeHtml(pos2.name)}</span>
              </div>
              <div class="pi-body-r2">
                ${[pos1, pos2]
                  .map((p, i) => {
                    const hex = resolveColorHex(p.color, palette);
                    const img = resolveWebImage(p.previewImage);
                    return `
                      <button type="button" class="pi-room-card ${state.previewIndex.razr2 === i ? 'selected' : ''}" data-r2-prev="${i}" style="background:${escapeHtml(hex)}">
                        ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" onerror="this.remove()">` : ''}
                        <div class="pi-room-label">
                          <span class="mini-dot" style="background:${escapeHtml(hex)}"></span>
                          <span>${escapeHtml(p.name)}</span>
                        </div>
                      </button>`;
                  })
                  .join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="surface-card catalog-section">
      <div class="card-head">
        <div>
          <h2>${t('r2CatalogTitle', { n: cfg.options.length })}</h2>
          <p>${t('r2CatalogDesc')}</p>
        </div>
        <div class="catalog-toolbar">
          <input class="input" style="width:200px;height:32px" type="search" id="r2SearchInput" placeholder="${t('r2FilterPlaceholder')}" value="${escapeHtml(state.razr2Search)}">
          <button type="button" class="btn btn-ghost btn-sm" id="addR2OptionBtn">${t('btnAddOption')}</button>
        </div>
      </div>
      <div class="card-body">
        <div class="catalog-list">${optionCards}</div>
      </div>
    </div>
  `;

  panel.querySelectorAll('[data-r2-pos]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const num = Number(sel.dataset.r2Pos);
      const chosen = sel.value;
      if (num === 1) {
        if (chosen === cfg.position2Name) cfg.position2Name = cfg.position1Name;
        cfg.position1Name = chosen;
      } else {
        if (chosen === cfg.position1Name) cfg.position1Name = cfg.position2Name;
        cfg.position2Name = chosen;
      }
      markDirty('razr2');
      renderRazr2();
    });
  });

  panel.querySelectorAll('[data-r2-pos-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = Number(btn.dataset.r2PosImg) === 1 ? pos1 : pos2;
      openMediaPicker(t('pickImgTitle', { name: target.name }), target.previewImage, (url, piPath) => {
        target.previewImage = url;
        target.piPath = piPath ?? null;
        markDirty('razr2');
        renderRazr2();
      });
    });
  });

  panel.querySelectorAll('[data-r2-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Name);
      const prev = cfg.options[idx].name;
      cfg.options[idx].name = inp.value;
      if (cfg.position1Name === prev) cfg.position1Name = inp.value;
      if (cfg.position2Name === prev) cfg.position2Name = inp.value;
      markDirty('razr2');
    });
    inp.addEventListener('change', () => renderRazr2());
  });

  panel.querySelectorAll('[data-r2-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Picker);
      cfg.options[idx].color = inp.value.toUpperCase();
      markDirty('razr2');
      const txt = panel.querySelector(`[data-r2-color="${idx}"]`);
      if (txt) txt.value = cfg.options[idx].color;
    });
    inp.addEventListener('change', () => renderRazr2());
  });

  panel.querySelectorAll('[data-r2-color]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Color);
      cfg.options[idx].color = inp.value.trim();
      markDirty('razr2');
      const picker = panel.querySelector(`[data-r2-picker="${idx}"]`);
      if (picker) picker.value = resolveColorHex(cfg.options[idx].color, palette);
    });
    inp.addEventListener('change', () => renderRazr2());
  });

  panel.querySelectorAll('[data-r2-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.r2Img);
      const o = cfg.options[idx];
      openMediaPicker(t('pickImgTitle', { name: o.name }), o.previewImage, (url, piPath) => {
        o.previewImage = url;
        o.piPath = piPath ?? null;
        markDirty('razr2');
        renderRazr2();
      });
    });
  });

  panel.querySelectorAll('[data-r2-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      cfg.options.splice(Number(btn.dataset.r2Del), 1);
      markDirty('razr2');
      renderRazr2();
    });
  });

  panel.querySelectorAll('[data-r2-prev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.previewIndex.razr2 = Number(btn.dataset.r2Prev);
      renderRazr2();
    });
  });

  $('r2SearchInput').addEventListener('input', (e) => {
    state.razr2Search = e.target.value;
    const pos = e.target.selectionStart;
    renderRazr2();
    const next = $('r2SearchInput');
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  $('addR2OptionBtn').addEventListener('click', () => openAddItemModal('razr2'));
}

// ---------- RAZR 3 EDITOR ----------
function renderRazr3() {
  const cfg = state.draft.razr3;
  const palette = state.draft.razr1.palette;
  const panel = $('panel-razr3');

  const rows = cfg.backdrops
    .map(
      (b, idx) => {
        const opts = palette
          .map((c) => `<option value="${escapeHtml(c.key)}" ${c.key === b.key ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.key)})</option>`)
          .join('');
        return `
      <div class="slot-row">
        ${thumbHtml(b.previewImage, b.color, `data-r3-img="${idx}"`)}
        <div class="slot-fields">
          <div class="slot-meta">
            <span class="slot-badge">${escapeHtml(b.label)}</span>
            <select class="select" style="width:auto;min-width:165px;height:28px;font-size:12px" data-r3-assign="${idx}" aria-label="${escapeHtml(t('selectColorForAria', { label: b.label }))}">
              ${palette.some((c) => c.key === b.key) ? '' : `<option value="${escapeHtml(b.key)}" selected>${escapeHtml(b.name)} (${escapeHtml(b.key)})</option>`}
              ${opts}
            </select>
          </div>
          <div class="slot-controls slot-controls-two">
            <input class="input" type="text" maxlength="40" value="${escapeHtml(b.name)}" data-r3-name="${idx}" placeholder="${escapeHtml(t('sceneNamePlaceholder'))}">
            <div class="color-group">
              <input class="color-picker" type="color" value="${escapeHtml(b.color)}" data-r3-picker="${idx}">
              <input class="input hex-input" type="text" maxlength="7" value="${escapeHtml(b.color)}" data-r3-hex="${idx}">
            </div>
          </div>
        </div>
      </div>`;
      }
    )
    .join('');

  const allScenes = [...cfg.backdrops, { ...cfg.outside, slot: 'outside', label: 'Outside' }];
  const prevIdx = Math.min(state.previewIndex.razr3, allScenes.length - 1);
  const activeScene = allScenes[prevIdx];
  const activeImg = resolveWebImage(activeScene.previewImage);

  panel.innerHTML = `
    <div class="editor-grid">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2>${t('r3Title')}</h2>
            <p>${t('r3Desc')}</p>
          </div>
          <div class="catalog-toolbar">
            <span class="version-chip">v${state.activeStore.configVersions.razr3}</span>
            <button type="button" class="btn btn-ghost btn-sm" id="addR3ColorBtn">${t('btnAddColor')}</button>
          </div>
        </div>
        <div class="card-body">
          <div class="slot-list">
            ${rows}
            <div class="slot-row">
              ${thumbHtml(cfg.outside.previewImage, cfg.outside.color, 'data-r3-out-img="1"')}
              <div class="slot-fields">
                <div class="slot-meta">
                  <span class="slot-badge">${t('r3OutsideLabel')}</span>
                </div>
                <div class="slot-controls slot-controls-two">
                  <input class="input" type="text" maxlength="40" value="${escapeHtml(cfg.outside.name)}" id="r3OutsideName">
                  <div class="color-group">
                    <input class="color-picker" type="color" value="${escapeHtml(cfg.outside.color)}" id="r3OutsidePicker">
                    <input class="input hex-input" type="text" maxlength="7" value="${escapeHtml(cfg.outside.color)}" id="r3OutsideHex">
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="preview-sticky">
        <div class="surface-card">
          <div class="card-head">
            <div>
              <h2>${t('r3PreviewTitle')}</h2>
              <p>${t('r3PreviewDesc')}</p>
            </div>
          </div>
          <div class="card-body">
            <div class="pi-screen">
              <div class="pi-topbar">
                <span>CAMERA RAZR 3</span>
                <span>${escapeHtml(state.activeStore.name.toUpperCase())}</span>
              </div>
              <div class="pi-body-r1">
                <div class="pi-buttons">
                  ${allScenes
                    .map(
                      (s, i) => `
                    <button type="button" class="pi-color-btn ${i === prevIdx ? 'selected' : ''}" data-r3-prev="${i}"
                      style="background:${escapeHtml(s.color)};color:${contrastInk(s.color)};font-size:10px">
                      ${escapeHtml(s.name)}
                    </button>`
                    )
                    .join('')}
                </div>
                <div class="pi-preview-frame" style="background:${escapeHtml(activeScene.color)}">
                  ${activeImg ? `<img src="${escapeHtml(activeImg)}" alt="${escapeHtml(activeScene.name)}" onerror="this.remove()">` : ''}
                  <div class="pi-preview-caption">${escapeHtml(activeScene.name)} · ${escapeHtml(activeScene.color)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  panel.querySelectorAll('[data-r3-assign]').forEach((sel) => {
    sel.addEventListener('change', () => {
      const idx = Number(sel.dataset.r3Assign);
      const nextKey = sel.value;
      const preset = palette.find((c) => c.key === nextKey);
      if (!preset) return;
      const dup = cfg.backdrops.findIndex((b, i) => i !== idx && b.key === nextKey);
      if (dup >= 0) {
        // Swap so all 5 backdrops keep unique keys.
        const prev = cfg.backdrops[idx];
        cfg.backdrops[dup] = {
          ...cfg.backdrops[dup],
          key: prev.key,
          name: prev.name,
          color: prev.color,
          previewImage: prev.previewImage,
          piPath: prev.piPath ?? null,
        };
      }
      cfg.backdrops[idx] = {
        ...cfg.backdrops[idx],
        key: preset.key,
        name: preset.name,
        color: preset.color,
        previewImage: preset.previewImage,
        piPath: preset.piPath ?? null,
      };
      markDirty('razr3');
      renderRazr3();
    });
  });

  $('addR3ColorBtn').addEventListener('click', () => openAddItemModal('razr3'));

  panel.querySelectorAll('[data-r3-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      cfg.backdrops[Number(inp.dataset.r3Name)].name = inp.value;
      markDirty('razr3');
    });
    inp.addEventListener('change', () => renderRazr3());
  });

  panel.querySelectorAll('[data-r3-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r3Picker);
      cfg.backdrops[idx].color = inp.value.toUpperCase();
      markDirty('razr3');
      panel.querySelector(`[data-r3-hex="${idx}"]`).value = cfg.backdrops[idx].color;
    });
    inp.addEventListener('change', () => renderRazr3());
  });

  panel.querySelectorAll('[data-r3-hex]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = inp.value.trim().toUpperCase();
      if (!isHex(v)) return;
      const idx = Number(inp.dataset.r3Hex);
      cfg.backdrops[idx].color = v;
      markDirty('razr3');
      panel.querySelector(`[data-r3-picker="${idx}"]`).value = v;
    });
    inp.addEventListener('change', () => renderRazr3());
  });

  panel.querySelectorAll('[data-r3-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const b = cfg.backdrops[Number(btn.dataset.r3Img)];
      openMediaPicker(t('pickImgTitle', { name: b.name }), b.previewImage, (url, piPath) => {
        b.previewImage = url;
        b.piPath = piPath ?? null;
        markDirty('razr3');
        renderRazr3();
      });
    });
  });

  panel.querySelector('[data-r3-out-img]').addEventListener('click', () => {
    openMediaPicker(t('pickImgTitle', { name: cfg.outside.name }), cfg.outside.previewImage, (url) => {
      cfg.outside.previewImage = url;
      markDirty('razr3');
      renderRazr3();
    });
  });

  $('r3OutsideName').addEventListener('input', (e) => {
    cfg.outside.name = e.target.value;
    markDirty('razr3');
  });
  $('r3OutsidePicker').addEventListener('input', (e) => {
    cfg.outside.color = e.target.value.toUpperCase();
    $('r3OutsideHex').value = cfg.outside.color;
    markDirty('razr3');
  });
  $('r3OutsideHex').addEventListener('input', (e) => {
    const v = e.target.value.trim().toUpperCase();
    if (!isHex(v)) return;
    cfg.outside.color = v;
    $('r3OutsidePicker').value = v;
    markDirty('razr3');
  });

  panel.querySelectorAll('[data-r3-prev]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.previewIndex.razr3 = Number(btn.dataset.r3Prev);
      renderRazr3();
    });
  });
}

// ---------- EXPORT & API TAB ----------
function buildClientExport(view) {
  const origin = location.origin;
  const { razr1, razr2, razr3 } = state.draft;
  const resolvePi = (img, piPath) => {
    if (img && img.startsWith('/api/media/')) return `${origin}${img}`;
    if (piPath) return piPath;
    if (!img) return undefined;
    if (img.startsWith('/stock/')) {
      const stem = img.slice('/stock/'.length).replace(/\.webp$/i, '');
      return stem === 'black-hole' || stem === 'miller'
        ? `avares://CurtantControl/Assets/RazrII/${stem}.jpg`
        : `Backgrounds/${stem}.png`;
    }
    return img;
  };
  if (view === 'colors.json') {
    const merged = new Map();
    razr1.palette.forEach((c) => merged.set(c.key, c));
    razr3.backdrops.forEach((b) => {
      if (!merged.has(b.key)) merged.set(b.key, b);
    });
    return {
      Colors: Array.from(merged.values()).map((c) => {
        const p = resolvePi(c.previewImage, c.piPath);
        return p ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: p } : { Key: c.key, Name: c.name, Color: c.color };
      }),
      FixedBackground: razr1.fixedBackgroundKey,
      Slots: [...razr1.slots],
    };
  }
  if (view === 'razr2-options.json') {
    return razr2.options.map((o) => {
      const p = resolvePi(o.previewImage, o.piPath);
      return p ? { Name: o.name, Color: o.color, PreviewImage: p } : { Name: o.name, Color: o.color };
    });
  }
  if (view === 'razr.json') {
    return { Position1Name: razr2.position1Name, Position2Name: razr2.position2Name };
  }
  return {
    FixedColor: razr3.backdrops[0].key,
    M1Color: razr3.backdrops[1].key,
    M2Color: razr3.backdrops[2].key,
    M3Color: razr3.backdrops[3].key,
    M4Color: razr3.backdrops[4].key,
  };
}

function renderExport() {
  const s = state.activeStore;
  const origin = location.origin;
  const panel = $('panel-export');
  const files = ['colors.json', 'razr2-options.json', 'razr.json', 'razr3.json'];
  const jsonText = JSON.stringify(buildClientExport(state.exportView), null, 2);
  const maskedKey = state.showApiKey ? s.apiKey : 'rk_••••••••••••••••••••••••••••';

  const curlCmd = `curl -sSf -H "X-Store-Key: ${s.apiKey}" \\
  "${origin}/api/stores/${s.slug}/bundle" -o /tmp/store-config.json`;

  panel.innerHTML = `
    <div class="export-stack">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2>${t('exportKeyTitle')}</h2>
            <p>${t('exportKeyDesc', { name: escapeHtml(s.name) })}</p>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="rotateKeyBtn">${t('btnRotateKey')}</button>
        </div>
        <div class="card-body">
          <div class="api-key-box">
            <code>${escapeHtml(maskedKey)}</code>
            <button type="button" class="btn btn-ghost btn-sm" id="toggleKeyBtn">${state.showApiKey ? t('btnHide') : t('btnShow')}</button>
            <button type="button" class="btn btn-primary btn-sm" id="copyKeyBtn">${t('btnCopyKey')}</button>
          </div>
          <p class="preview-note" style="margin-bottom:8px">${t('exportCurlHint')}</p>
          <pre class="code-block">${escapeHtml(curlCmd)}</pre>
          <p class="preview-note" style="margin:12px 0 8px">${t('exportAppHint')}</p>
          <pre class="code-block">${escapeHtml(JSON.stringify({ WorkerUrl: origin, StoreSlug: s.slug, StoreApiKey: s.apiKey, AutoSyncOnStartup: true }, null, 2))}</pre>
          <div style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" id="copySyncJsonBtn">${t('btnCopySyncJson')}</button></div>
        </div>
      </div>

      <div class="surface-card">
        <div class="card-head">
          <div class="segmented">
            ${files
              .map(
                (f) =>
                  `<button type="button" class="seg-btn ${state.exportView === f ? 'active' : ''}" data-exp-view="${f}">${f}</button>`
              )
              .join('')}
          </div>
          <div class="catalog-toolbar">
            <button type="button" class="btn btn-ghost btn-sm" id="copyJsonBtn">${t('btnCopyJson')}</button>
            <button type="button" class="btn btn-primary btn-sm" id="downloadJsonBtn">${t('btnDownload', { file: escapeHtml(state.exportView) })}</button>
          </div>
        </div>
        <div class="card-body">
          <pre class="code-block">${escapeHtml(jsonText)}</pre>
        </div>
      </div>
    </div>
  `;

  $('toggleKeyBtn').addEventListener('click', () => {
    state.showApiKey = !state.showApiKey;
    renderExport();
  });
  $('copySyncJsonBtn')?.addEventListener('click', async () => {
    const syncJson = JSON.stringify({ WorkerUrl: origin, StoreSlug: s.slug, StoreApiKey: s.apiKey, AutoSyncOnStartup: true }, null, 2);
    await navigator.clipboard.writeText(syncJson);
    toast(t('toastCopied', { name: 'cloud-sync.json' }), 'ok');
  });
  $('copyKeyBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(s.apiKey);
    toast(t('toastKeyCopied'), 'ok');
  });
  $('rotateKeyBtn').addEventListener('click', async () => {
    if (!confirm(t('confirmRotateKey'))) return;
    try {
      const data = await apiFetch(`/api/stores/${encodeURIComponent(s.slug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rotateApiKey: true }),
      });
      state.activeStore = data.store;
      toast(t('toastKeyRotated'), 'ok');
      renderExport();
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  panel.querySelectorAll('[data-exp-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exportView = btn.dataset.expView;
      renderExport();
    });
  });
  $('copyJsonBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(jsonText);
    toast(t('toastCopied', { name: state.exportView }), 'ok');
  });
  $('downloadJsonBtn').addEventListener('click', () => {
    const blob = new Blob([jsonText + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.exportView;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

// ---------- Save Active Configs ----------
async function saveDirtyConfigs() {
  if (!state.activeStore || state.dirtyTabs.size === 0) return;
  const targets = Array.from(state.dirtyTabs);

  $('saveConfigBtn').disabled = true;
  $('saveConfigBtn').textContent = t('btnSaving');
  if ($('mobileSaveBtn')) {
    $('mobileSaveBtn').disabled = true;
    $('mobileSaveBtn').textContent = t('btnSaving');
  }
  try {
    let latest = state.activeStore;
    for (const razrType of targets) {
      const data = await apiFetch(
        `/api/stores/${encodeURIComponent(state.activeStore.slug)}/configs/${razrType}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state.draft[razrType]),
        }
      );
      latest = data.store;
      state.dirtyTabs.delete(razrType);
    }
    state.activeStore = latest;
    state.stores = state.stores.map((s) => (s.slug === latest.slug ? { ...s, ...latest } : s));
    renderStoreList();
    renderStoreHeader();
    renderActiveTab();
    toast(t('toastSaved', { tabs: targets.map((x) => x.toUpperCase()).join(', '), name: latest.name }), 'ok');
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    updateDirtyUi();
  }
}

// ---------- Store Modal (Create / Edit / Clone) ----------
function openStoreModal(mode) {
  state.storeModalMode = mode;
  const titleMap = { create: t('storeModalCreate'), edit: t('storeModalEdit'), clone: t('storeModalClone') };
  const btnMap = { create: t('storeSubmitCreate'), edit: t('storeSubmitEdit'), clone: t('storeSubmitClone') };
  $('storeModalTitle').textContent = titleMap[mode];
  $('submitStoreBtn').textContent = btnMap[mode];
  $('slugField').classList.toggle('hidden', mode === 'edit');
  $('cloneField').classList.toggle('hidden', mode === 'edit');
  $('deleteStoreBtn').classList.toggle('hidden', mode !== 'edit');

  const cloneSelect = $('inputCloneFrom');
  cloneSelect.innerHTML =
    `<option value="">${t('storeCloneDefault')}</option>` +
    state.stores
      .map((s) => `<option value="${escapeHtml(s.slug)}">${t('storeCloneFrom', { name: escapeHtml(s.name) })}</option>`)
      .join('');

  if (mode === 'edit' && state.activeStore) {
    $('inputStoreName').value = state.activeStore.name;
    $('inputStoreLocation').value = state.activeStore.location;
    $('inputStoreNotes').value = state.activeStore.notes;
  } else if (mode === 'clone' && state.activeStore) {
    $('inputStoreName').value = `${state.activeStore.name} (Copy)`;
    $('inputStoreSlug').value = `${state.activeStore.slug}-copy`;
    $('inputStoreLocation').value = state.activeStore.location;
    $('inputStoreNotes').value = state.activeStore.notes;
    cloneSelect.value = state.activeStore.slug;
  } else {
    $('inputStoreName').value = '';
    $('inputStoreSlug').value = '';
    $('inputStoreLocation').value = '';
    $('inputStoreNotes').value = '';
  }

  $('storeModal').showModal();
  $('inputStoreName').focus();
}

// ---------- Media Library & Picker ----------
function openMediaPicker(title, currentUrl, callback) {
  state.mediaCallback = callback;
  $('mediaModalTitle').textContent = title;
  $('customImageUrlInput').value = currentUrl || '';
  $('clearImageBtn').classList.toggle('hidden', !callback);
  $('applyCustomUrlBtn').classList.toggle('hidden', !callback);
  renderMediaModal();
  $('mediaModal').showModal();
}

function setMediaTab(tab) {
  state.mediaTab = tab;
  document.querySelectorAll('[data-media-tab]').forEach((b) => b.classList.toggle('active', b.dataset.mediaTab === tab));
  $('mediaGridStock').classList.toggle('hidden', tab !== 'stock');
  $('mediaGridUploaded').classList.toggle('hidden', tab !== 'uploaded');
  $('mediaCustomPane').classList.toggle('hidden', tab !== 'custom');
}

function renderMediaModal() {
  $('mediaTabUploaded').textContent = t('mediaTabUploaded', { n: state.mediaAssets.length });
  $('mediaGridStock').innerHTML = state.stockImages
    .map(
      (img) => `
      <div class="media-tile">
        <img class="media-tile-img" src="${escapeHtml(img.url)}" alt="${escapeHtml(img.label)}" data-pick-stock="${escapeHtml(img.id)}" loading="lazy">
        <div class="media-tile-foot">
          <span>${escapeHtml(img.label)}</span>
        </div>
      </div>`
    )
    .join('');

  $('mediaGridUploaded').innerHTML =
    state.mediaAssets.length === 0
      ? `<div style="grid-column:1/-1;text-align:center;padding:24px;color:var(--ink-tertiary)">${t('mediaEmptyUploaded')}</div>`
      : state.mediaAssets
          .map(
            (asset) => `
          <div class="media-tile">
            <img class="media-tile-img" src="${escapeHtml(asset.url)}" alt="${escapeHtml(asset.filename)}" data-pick-r2="${escapeHtml(asset.url)}" loading="lazy">
            <div class="media-tile-foot">
              <span title="${escapeHtml(asset.filename)}">${escapeHtml(asset.filename)}</span>
              <button type="button" class="btn-danger-text" style="border:none;cursor:pointer;padding:2px 4px;font-size:11px" data-del-media="${escapeHtml(asset.id)}" title="${escapeHtml(t('deleteImageTitle'))}">×</button>
            </div>
          </div>`
          )
          .join('');

  $('mediaGridStock').querySelectorAll('[data-pick-stock]').forEach((img) => {
    img.addEventListener('click', () => {
      if (!state.mediaCallback) return;
      const found = state.stockImages.find((x) => x.id === img.dataset.pickStock);
      if (!found) return;
      state.mediaCallback(found.url, found.piPath);
      $('mediaModal').close();
    });
  });

  $('mediaGridUploaded').querySelectorAll('[data-pick-r2]').forEach((img) => {
    img.addEventListener('click', () => {
      if (!state.mediaCallback) return;
      state.mediaCallback(img.dataset.pickR2, null);
      $('mediaModal').close();
    });
  });

  $('mediaGridUploaded').querySelectorAll('[data-del-media]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!confirm(t('confirmDeleteMedia'))) return;
      try {
        await apiFetch(`/api/media/${encodeURIComponent(btn.dataset.delMedia)}`, { method: 'DELETE' });
        state.mediaAssets = state.mediaAssets.filter((a) => a.id !== btn.dataset.delMedia);
        renderMediaModal();
        toast(t('toastMediaDeleted'), 'ok');
      } catch (err) {
        toast(err.message, 'err');
      }
    });
  });
}

async function compressImageIfNeeded(file) {
  if (!file || file.type === 'image/gif' || file.size <= 350 * 1024) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.82));
    if (!blob || blob.size >= file.size) return file;
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${baseName}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

async function uploadMediaFile(file) {
  if (!file) return;
  try {
    toast(t('toastUploading'));
    const optimized = await compressImageIfNeeded(file);
    const form = new FormData();
    form.append('file', optimized);
    const data = await apiFetch('/api/media', { method: 'POST', body: form });
    state.mediaAssets.unshift(data.asset);
    setMediaTab('uploaded');
    renderMediaModal();
    if (state.mediaCallback) {
      state.mediaCallback(data.asset.url, null);
      $('mediaModal').close();
      toast(t('toastUploadedApplied'), 'ok');
    } else {
      toast(t('toastUploaded'), 'ok');
    }
  } catch (err) {
    toast(err.message, 'err');
  }
}

// ---------- Mobile Rail ----------
function closeMobileRail() {
  $('storeRail').classList.remove('open');
  $('railBackdrop').classList.remove('open');
}

// ---------- Global Event Bindings ----------
function openMobileRail() {
  $('storeRail').classList.add('open');
  $('railBackdrop').classList.add('open');
}

function syncAddItemThumb() {
  const thumb = $('addItemThumbBtn');
  const img = $('addItemThumbImg');
  const label = $('addItemPreviewLabel');
  const clearBtn = $('addItemClearImgBtn');
  const hex = $('inputItemHex').value.trim().toUpperCase();
  const safeHex = isHex(hex) ? hex : '#C81E2B';
  thumb.style.background = safeHex;
  const resolved = resolveWebImage(state.addItemDraft.imageUrl);
  if (resolved) {
    img.src = resolved;
    img.classList.remove('hidden');
    label.textContent = state.addItemDraft.imageUrl.split('/').pop() || t('addSelectedImg');
    clearBtn.classList.remove('hidden');
  } else {
    img.removeAttribute('src');
    img.classList.add('hidden');
    label.textContent = t('addNoImgLabel', { hex: safeHex });
    clearBtn.classList.add('hidden');
  }
  document.querySelectorAll('#addItemSwatches .swatch-chip').forEach((chip) => {
    chip.classList.toggle('active', chip.dataset.swatch === safeHex);
  });
}

function openAddItemModal(mode) {
  if (!state.draft) return;
  state.addItemDraft = { mode, imageUrl: null, piPath: null };
  const isR2 = mode === 'razr2';
  const titleMap = {
    razr1: t('addTitleR1'),
    razr2: t('addTitleR2'),
    razr3: t('addTitleR3'),
  };
  const submitMap = {
    razr1: t('addSubmitColor'),
    razr2: t('addSubmitOption'),
    razr3: t('addSubmitColor'),
  };
  $('addItemModalTitle').textContent = titleMap[mode];
  $('submitAddItemBtn').textContent = submitMap[mode];
  $('addItemKeyField').classList.toggle('hidden', isR2);
  $('inputItemName').value = '';
  $('inputItemKey').value = '';
  $('inputItemKey').dataset.touched = '';
  $('inputItemColorPicker').value = '#C81E2B';
  $('inputItemHex').value = '#C81E2B';

  const quickPalette = ['#C81E2B', '#D989AE', '#60BCD5', '#42AD6A', '#9580D5', '#233A73', '#F4D35E', '#C5A04A', '#865E46', '#202126', '#85858C', '#F2F2F2'];
  $('addItemSwatches').innerHTML = quickPalette
    .map(
      (hex) =>
        `<button type="button" class="swatch-chip" data-swatch="${hex}" style="background:${hex}" aria-label="${escapeHtml(t('pickColorAria'))} ${hex}" title="${hex}"></button>`
    )
    .join('');
  $('addItemSwatches').querySelectorAll('[data-swatch]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const hex = chip.dataset.swatch;
      $('inputItemColorPicker').value = hex;
      $('inputItemHex').value = hex;
      syncAddItemThumb();
    });
  });

  const assignSel = $('inputItemAssign');
  if (mode === 'razr1') {
    assignSel.innerHTML = `
      <option value="">${t('addAssignNonePalette')}</option>
      <option value="fixed">${t('addAssignNow', { label: 'Fixed (ID 0)' })}</option>
      <option value="0">${t('addAssignNow', { label: 'M1 · R1/R2' })}</option>
      <option value="1">${t('addAssignNow', { label: 'M2 · R3/R4' })}</option>
      <option value="2">${t('addAssignNow', { label: 'M3 · R5/R6' })}</option>
      <option value="3">${t('addAssignNow', { label: 'M4 · R7/R8' })}</option>`;
  } else if (mode === 'razr2') {
    assignSel.innerHTML = `
      <option value="">${t('addAssignNoneR2')}</option>
      <option value="pos1">${t('addAssignNow', { label: t('r2Pos', { n: 1 }) })}</option>
      <option value="pos2">${t('addAssignNow', { label: t('r2Pos', { n: 2 }) })}</option>`;
  } else {
    assignSel.innerHTML = `
      <option value="">${t('addAssignNonePalette')}</option>
      <option value="0">${t('addAssignNow', { label: 'Fixed (ID 0)' })}</option>
      <option value="1">${t('addAssignNow', { label: 'M1 · R1/R2' })}</option>
      <option value="2">${t('addAssignNow', { label: 'M2 · R3/R4' })}</option>
      <option value="3">${t('addAssignNow', { label: 'M3 · R5/R6' })}</option>
      <option value="4">${t('addAssignNow', { label: 'M4 · R7/R8' })}</option>
      <option value="outside">${t('addAssignNow', { label: t('r3OutsideLabel') })}</option>`;
  }

  syncAddItemThumb();
  $('addItemModal').showModal();
  $('inputItemName').focus();
}

function bindAddItemModal() {
  const triggerPick = () => {
    const title = $('inputItemName').value.trim() || t('newColorFallback');
    openMediaPicker(t('pickImgTitle', { name: title }), state.addItemDraft.imageUrl, (url, piPath) => {
      state.addItemDraft.imageUrl = url;
      state.addItemDraft.piPath = piPath ?? null;
      syncAddItemThumb();
    });
  };
  $('addItemThumbBtn').addEventListener('click', triggerPick);
  $('addItemPickImgBtn').addEventListener('click', triggerPick);
  $('addItemClearImgBtn').addEventListener('click', () => {
    state.addItemDraft.imageUrl = null;
    state.addItemDraft.piPath = null;
    syncAddItemThumb();
  });

  $('inputItemName').addEventListener('input', (e) => {
    if (state.addItemDraft.mode === 'razr2' || $('inputItemKey').dataset.touched === '1') return;
    $('inputItemKey').value = slugifyKey(e.target.value);
  });
  $('inputItemKey').addEventListener('input', () => {
    $('inputItemKey').dataset.touched = $('inputItemKey').value.trim() ? '1' : '';
  });

  $('inputItemColorPicker').addEventListener('input', (e) => {
    $('inputItemHex').value = e.target.value.toUpperCase();
    syncAddItemThumb();
  });
  $('inputItemHex').addEventListener('input', (e) => {
    const v = e.target.value.trim().toUpperCase();
    if (isHex(v)) {
      $('inputItemColorPicker').value = v;
      syncAddItemThumb();
    }
  });

  $('addItemForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const { mode, imageUrl, piPath } = state.addItemDraft;
    const name = $('inputItemName').value.trim();
    const color = $('inputItemHex').value.trim().toUpperCase();
    const assign = $('inputItemAssign').value;

    if (!name || name.length > 40) {
      toast(t('errInvalidName'), 'err');
      return;
    }
    if (!isHex(color)) {
      toast(t('errInvalidHex'), 'err');
      return;
    }

    if (mode === 'razr1') {
      const cfg = state.draft.razr1;
      const key = slugifyKey($('inputItemKey').value.trim() || name);
      if (!key || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(key)) {
        toast(t('errInvalidKey'), 'err');
        return;
      }
      if (cfg.palette.some((c) => c.key === key)) {
        toast(t('errDupKey', { key }), 'err');
        return;
      }
      cfg.palette.push({ key, name, color, previewImage: imageUrl, piPath });
      if (assign === 'fixed') {
        cfg.fixedBackgroundKey = key;
      } else if (assign !== '') {
        cfg.slots[Number(assign)] = key;
      }
      markDirty('razr1');
      $('addItemModal').close();
      renderRazr1();
      toast(t('toastColorAdded', { name }), 'ok');
      return;
    }

    if (mode === 'razr2') {
      const cfg = state.draft.razr2;
      if (cfg.options.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
        toast(t('errDupOption', { name }), 'err');
        return;
      }
      cfg.options.push({ name, color, previewImage: imageUrl, piPath });
      if (assign === 'pos1') cfg.position1Name = name;
      if (assign === 'pos2') cfg.position2Name = name;
      state.razr2Search = '';
      markDirty('razr2');
      $('addItemModal').close();
      renderRazr2();
      toast(t('toastColorAdded', { name }), 'ok');
      return;
    }

    // mode === 'razr3'
    const palette = state.draft.razr1.palette;
    const r3 = state.draft.razr3;
    if (assign === 'outside') {
      r3.outside = { name, color, previewImage: imageUrl };
      markDirty('razr3');
      $('addItemModal').close();
      renderRazr3();
      toast(t('toastOutsideUpdated', { name }), 'ok');
      return;
    }
    const key = slugifyKey($('inputItemKey').value.trim() || name);
    if (!key || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(key)) {
      toast(t('errInvalidKey'), 'err');
      return;
    }
    if (palette.some((c) => c.key === key)) {
      toast(t('errDupKey', { key }), 'err');
      return;
    }
    palette.push({ key, name, color, previewImage: imageUrl, piPath });
    markDirty('razr1');
    if (assign !== '') {
      const idx = Number(assign);
      r3.backdrops[idx] = {
        ...r3.backdrops[idx],
        key,
        name,
        color,
        previewImage: imageUrl,
        piPath,
      };
      markDirty('razr3');
    }
    $('addItemModal').close();
    renderRazr3();
    toast(t('toastColorAdded', { name }), 'ok');
  });
}

function bindShellEvents() {
  document.querySelectorAll('.lang-btn').forEach((b) => {
    b.addEventListener('click', () => setLanguage(b.dataset.lang));
  });
  bindAddItemModal();
  $('mobileMenuBtn').addEventListener('click', () => {
    $('storeRail').classList.toggle('open');
    $('railBackdrop').classList.toggle('open');
  });
  $('closeRailBtn').addEventListener('click', closeMobileRail);
  $('mobileSwitchStoreBtn').addEventListener('click', openMobileRail);
  $('railBackdrop').addEventListener('click', closeMobileRail);

  $('storeSearch').addEventListener('input', renderStoreList);
  $('inputStoreName').addEventListener('input', (e) => {
    if (state.storeModalMode !== 'create' || $('inputStoreSlug').dataset.touched === '1') return;
    $('inputStoreSlug').value = e.target.value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
  });
  $('inputStoreSlug').addEventListener('input', () => {
    $('inputStoreSlug').dataset.touched = $('inputStoreSlug').value.trim() ? '1' : '';
  });
  $('newStoreBtn').addEventListener('click', () => {
    $('inputStoreSlug').dataset.touched = '';
    openStoreModal('create');
  });
  $('emptyCreateBtn').addEventListener('click', () => {
    $('inputStoreSlug').dataset.touched = '';
    openStoreModal('create');
  });
  $('editStoreMetaBtn').addEventListener('click', () => openStoreModal('edit'));
  $('cloneStoreBtn').addEventListener('click', () => openStoreModal('clone'));
  $('saveConfigBtn').addEventListener('click', saveDirtyConfigs);
  $('mobileSaveBtn').addEventListener('click', saveDirtyConfigs);

  $('openMediaBtn').addEventListener('click', () => {
    openMediaPicker(t('mediaTitleDefault'), '', null);
  });

  $('authBtn').addEventListener('click', () => $('authModal').showModal());

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).close());
  });

  document.querySelectorAll('[data-media-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setMediaTab(btn.dataset.mediaTab));
  });

  $('mediaFileInput').addEventListener('change', (e) => {
    uploadMediaFile(e.target.files?.[0]);
    e.target.value = '';
  });

  const dz = $('mediaDropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    uploadMediaFile(e.dataTransfer?.files?.[0]);
  });

  $('applyCustomUrlBtn').addEventListener('click', () => {
    if (!state.mediaCallback) return;
    const val = $('customImageUrlInput').value.trim();
    state.mediaCallback(val || null, null);
    $('mediaModal').close();
  });

  $('clearImageBtn').addEventListener('click', () => {
    if (!state.mediaCallback) return;
    state.mediaCallback(null, null);
    $('mediaModal').close();
  });

  $('storeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('inputStoreName').value.trim();
    const location = $('inputStoreLocation').value.trim();
    const notes = $('inputStoreNotes').value.trim();
    try {
      if (state.storeModalMode === 'edit' && state.activeStore) {
        const data = await apiFetch(`/api/stores/${encodeURIComponent(state.activeStore.slug)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, location, notes }),
        });
        state.activeStore = data.store;
        await loadStores(data.store.slug);
        toast(t('toastStoreUpdated'), 'ok');
      } else {
        const slug = $('inputStoreSlug').value.trim();
        const cloneFromSlug = $('inputCloneFrom').value;
        const data = await apiFetch('/api/stores', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, slug, location, notes, cloneFromSlug }),
        });
        await loadStores(data.store.slug);
        toast(t('toastStoreCreated', { name: data.store.name }), 'ok');
      }
      $('storeModal').close();
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  $('deleteStoreBtn').addEventListener('click', async () => {
    if (!state.activeStore) return;
    if (!confirm(t('confirmDeleteStore', { name: state.activeStore.name }))) return;
    try {
      await apiFetch(`/api/stores/${encodeURIComponent(state.activeStore.slug)}`, { method: 'DELETE' });
      $('storeModal').close();
      state.dirtyTabs.clear();
      state.activeStore = null;
      await loadStores();
      toast(t('toastStoreDeleted'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.token = $('inputAdminToken').value.trim();
    localStorage.setItem('razr_admin_token', state.token);
    $('authModal').close();
    try {
      await loadStores();
      await loadMedia();
      toast(t('toastLoggedIn'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  $('logoutBtn').addEventListener('click', () => {
    state.token = '';
    localStorage.removeItem('razr_admin_token');
    $('inputAdminToken').value = '';
    toast(t('toastLoggedOut'));
  });

  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      if (state.activeStore && state.dirtyTabs.size > 0) {
        e.preventDefault();
        saveDirtyConfigs();
      }
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.dirtyTabs.size > 0) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

init();
