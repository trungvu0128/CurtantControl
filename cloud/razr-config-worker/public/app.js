import { createTranslator } from './i18n.js';

const state = {
  lang: localStorage.getItem('razr_ui_lang') === 'ko' ? 'ko' : 'vi',
  authRequired: false,
  token: localStorage.getItem('razr_admin_token') || '',
  catalog: null,
  draft: null, // { colors: [], razr2Options: [] }
  activeTab: 'colors', // 'colors' | 'razr2' | 'export'
  dirtySections: new Set(), // 'colors' | 'razr2'
  stockImages: [],
  mediaAssets: [],
  colorsSearch: '',
  razr2Search: '',
  exportView: 'colors.json',
  showApiKey: false,
  mediaCallback: null,
  mediaTab: 'stock',
  addItemDraft: { mode: 'colors', imageUrl: null, piPath: null },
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
  setText('#pageHeading', 'pageHeading');
  setHtml('#heroNote', 'heroNote');
  setText('#openMediaBtn .label-desktop', 'btnLibrary');
  setText('#openMediaBtn .label-mobile', 'btnLibraryShort');
  setText('#authBtn .label-desktop', 'btnAdmin');
  setText('#authBtn .label-mobile', 'btnAdminShort');
  setText('#dirtyChip', 'dirtyBadge');
  setText('#mobileSaveBtn', 'btnSaveNow');
  setText('.mobile-save-info strong', 'mobileDirtyTitle');
  setText('#tab-colors span', 'tabColors'); setText('#tab-colors small', 'tabColorsSub');
  setText('#tab-razr2 span', 'tabRazr2'); setText('#tab-razr2 small', 'tabRazr2Sub');
  setText('#tab-export span', 'tabExport'); setText('#tab-export small', 'tabExportSub');
  document.querySelector('.tab-bar')?.setAttribute('aria-label', t('tabsAria'));

  setText('#mediaTabStock', 'mediaTabStock');
  setText('#uploadLabel span', 'mediaUploadBtn');
  setText('#mediaDropzone', 'mediaDropzone');
  setText('#mediaCustomPane .field > span', 'mediaCustomLabel');
  setHtml('#mediaCustomPane .field > small', 'mediaCustomHint');
  if ($('customImageUrlInput')) $('customImageUrlInput').placeholder = t('customImageUrlPlaceholder');
  setText('#clearImageBtn', 'removeImage');
  setText('#applyCustomUrlBtn', 'btnApplyUrl');
  setText('#mediaTabCustom', 'mediaTabCustom');

  setText('#addItemPickImgBtn', 'chooseImage');
  setText('#addItemClearImgBtn', 'removeImage');
  setText('#addItemThumbBtn .thumb-overlay', 'chooseImage');
  $('addItemThumbBtn')?.setAttribute('title', t('chooseImageTitle'));
  $('inputItemColorPicker')?.setAttribute('aria-label', t('pickColorAria'));
  setText('#addItemForm .modal-foot [data-close="addItemModal"]', 'cancel');
  setText('#authForm .modal-foot [data-close="authModal"]', 'cancel');
  document.querySelectorAll('.modal-head .icon-close').forEach((btn) => btn.setAttribute('aria-label', t('closeAria')));

  const nmLbl = document.querySelector('#addItemForm label.field > span');
  if (nmLbl) nmLbl.textContent = t('addNameLabel');
  if ($('inputItemName')) $('inputItemName').placeholder = t('addNamePlaceholder');
  setText('#addItemKeyField > span', 'addKeyLabel');
  if ($('inputItemKey')) $('inputItemKey').placeholder = t('addKeyPlaceholder');
  setHtml('#addItemKeyField > small', 'addKeyHint');
  setText('label[for="inputItemHex"] span', 'addColorLabel');
  setText('.add-item-preview-meta small', 'addNoImgHint');

  setText('#authModal h2', 'authTitle');
  setHtml('.auth-hint', 'authHint');
  if ($('inputAdminToken')) $('inputAdminToken').placeholder = t('adminTokenPlaceholder');
  setText('#logoutBtn', 'authLogout');
  setText('#authForm button[type="submit"]', 'confirm');

  if ($('mediaTabStock')) $('mediaTabStock').textContent = t('mediaTabStock', { n: state.stockImages.length || 20 });
  if ($('mediaTabUploaded')) $('mediaTabUploaded').textContent = t('mediaTabUploaded', { n: state.mediaAssets.length });
}

function setLanguage(lang) {
  state.lang = lang === 'ko' ? 'ko' : 'vi';
  localStorage.setItem('razr_ui_lang', state.lang);
  applyStaticI18n();
  renderHeader();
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

function resolveColorHex(keyOrHex, colors) {
  if (isHex(keyOrHex)) return keyOrHex.toUpperCase();
  const hit = (colors || []).find((c) => c.key.toLowerCase() === String(keyOrHex || '').toLowerCase());
  return hit ? hit.color : '#85858C';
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

function markDirty(section) {
  state.dirtySections.add(section);
  updateDirtyUi();
}

function updateDirtyUi() {
  const hasDirty = state.dirtySections.size > 0;
  $('dirtyChip').classList.toggle('hidden', !hasDirty);
  const saveBtn = $('saveConfigBtn');
  const mobileBar = $('mobileSaveBar');
  const mobileBtn = $('mobileSaveBtn');
  const mobileMeta = $('mobileSaveMeta');
  if (mobileBar) {
    mobileBar.classList.toggle('hidden', !hasDirty || !state.catalog);
    if (hasDirty && mobileMeta) {
      mobileMeta.textContent = t('mobileDirtyTabs', {
        tabs: Array.from(state.dirtySections).map((s) => (s === 'colors' ? 'colors.json' : 'razr2-options.json')).join(', '),
      });
    }
    if (mobileBtn) {
      mobileBtn.disabled = !hasDirty;
      mobileBtn.textContent = hasDirty ? t('btnSaveNow') : t('btnSaved');
    }
  }
  saveBtn.disabled = !hasDirty;
  saveBtn.textContent = !hasDirty
    ? t('btnSaved')
    : state.dirtySections.size > 1
      ? t('btnSaveTabs', { n: state.dirtySections.size })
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
    await loadCatalog();
    await loadMedia();
  } catch (err) {
    toast(t('errConnect', { msg: err.message }), 'err');
  }
}

async function loadCatalog() {
  const data = await apiFetch('/api/catalog');
  state.catalog = data.catalog;
  state.draft = {
    colors: deepClone(data.catalog.colors || []),
    razr2Options: deepClone(data.catalog.razr2Options || []),
  };
  state.dirtySections.clear();
  renderHeader();
  renderActiveTab();
  updateDirtyUi();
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

function renderHeader() {
  if (!state.catalog) return;
  $('catalogVersion').textContent = `v${state.catalog.version}`;
  $('catalogUpdated').textContent = `${t('updatedAt')} ${formatDate(state.catalog.updatedAt)}`;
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
  if (!state.catalog || !state.draft) return;
  if (state.activeTab === 'colors') renderColorsTab();
  if (state.activeTab === 'razr2') renderRazr2Tab();
  if (state.activeTab === 'export') renderExportTab();
}

// ---------- COLORS TAB (colors.json shared by Razr I & 3) ----------
function renderColorsTab() {
  const panel = $('panel-colors');
  const colors = state.draft.colors;
  const q = state.colorsSearch.trim().toLowerCase();
  const visible = colors
    .map((c, idx) => ({ c, idx }))
    .filter(({ c }) => !q || c.name.toLowerCase().includes(q) || c.key.toLowerCase().includes(q) || c.color.toLowerCase().includes(q));

  const cards =
    visible.length === 0
      ? `<div style="grid-column:1/-1;text-align:center;padding:28px;color:var(--ink-tertiary)">${t('noMatch')}</div>`
      : visible
          .map(
            ({ c, idx }) => `
        <div class="catalog-card">
          ${thumbHtml(c.previewImage, c.color, `data-c-img="${idx}"`)}
          <div class="catalog-card-body">
            <input class="input" style="height:32px;font-size:13px" maxlength="40" value="${escapeHtml(c.name)}" data-c-name="${idx}" placeholder="${escapeHtml(t('displayNamePlaceholder'))}">
            <div class="catalog-card-row">
              <input class="color-picker" style="width:30px;height:30px" type="color" value="${escapeHtml(c.color)}" data-c-picker="${idx}" aria-label="${escapeHtml(t('pickColorAria'))}">
              <input class="input hex-input" style="height:30px;font-size:12px" maxlength="7" value="${escapeHtml(c.color)}" data-c-hex="${idx}" aria-label="${escapeHtml(t('hexCodeAria'))}">
            </div>
            <div class="catalog-card-foot">
              <span class="key-tag">${escapeHtml(c.key)}</span>
              <button type="button" class="btn-danger-text" style="border:none;cursor:pointer;font-size:11.5px;border-radius:4px" data-c-del="${idx}">${t('delete')}</button>
            </div>
          </div>
        </div>`
          )
          .join('');

  panel.innerHTML = `
    <div class="surface-card">
      <div class="card-head">
        <div>
          <h2>${t('colorsCardTitle', { n: colors.length })}</h2>
          <p>${t('colorsCardDesc')}</p>
        </div>
        <div class="catalog-toolbar">
          <input class="input" style="width:200px;height:32px" type="search" id="colorsSearchInput" placeholder="${escapeHtml(t('colorsFilterPlaceholder'))}" value="${escapeHtml(state.colorsSearch)}">
          <button type="button" class="btn btn-primary btn-sm" id="addColorBtn">${t('btnAddColor')}</button>
        </div>
      </div>
      <div class="card-body">
        <div class="catalog-list">${cards}</div>
      </div>
    </div>
  `;

  panel.querySelectorAll('[data-c-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      colors[Number(inp.dataset.cName)].name = inp.value;
      markDirty('colors');
    });
  });

  panel.querySelectorAll('[data-c-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.cPicker);
      const val = inp.value.toUpperCase();
      colors[idx].color = val;
      markDirty('colors');
      const hexInp = panel.querySelector(`[data-c-hex="${idx}"]`);
      if (hexInp) hexInp.value = val;
    });
  });

  panel.querySelectorAll('[data-c-hex]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = inp.value.trim().toUpperCase();
      if (!isHex(v)) return;
      const idx = Number(inp.dataset.cHex);
      colors[idx].color = v;
      markDirty('colors');
      const picker = panel.querySelector(`[data-c-picker="${idx}"]`);
      if (picker) picker.value = v;
    });
  });

  panel.querySelectorAll('[data-c-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const c = colors[Number(btn.dataset.cImg)];
      openMediaPicker(t('pickImgTitle', { name: c.name }), c.previewImage, (url, piPath) => {
        c.previewImage = url;
        c.piPath = piPath ?? null;
        markDirty('colors');
        renderColorsTab();
      });
    });
  });

  panel.querySelectorAll('[data-c-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (colors.length <= 1) {
        toast(t('errMinItem'), 'err');
        return;
      }
      colors.splice(Number(btn.dataset.cDel), 1);
      markDirty('colors');
      renderColorsTab();
    });
  });

  $('colorsSearchInput').addEventListener('input', (e) => {
    state.colorsSearch = e.target.value;
    const pos = e.target.selectionStart;
    renderColorsTab();
    const next = $('colorsSearchInput');
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  $('addColorBtn').addEventListener('click', () => openAddItemModal('colors'));
}

// ---------- RAZR II TAB (razr2-options.json) ----------
function renderRazr2Tab() {
  const panel = $('panel-razr2');
  const options = state.draft.razr2Options;
  const colors = state.draft.colors;
  const q = state.razr2Search.trim().toLowerCase();
  const visible = options
    .map((o, idx) => ({ o, idx }))
    .filter(({ o }) => !q || o.name.toLowerCase().includes(q) || o.color.toLowerCase().includes(q));

  const cards =
    visible.length === 0
      ? `<div style="grid-column:1/-1;text-align:center;padding:28px;color:var(--ink-tertiary)">${t('noMatch')}</div>`
      : visible
          .map(({ o, idx }) => {
            const hex = resolveColorHex(o.color, colors);
            return `
        <div class="catalog-card">
          ${thumbHtml(o.previewImage, hex, `data-r2-img="${idx}"`)}
          <div class="catalog-card-body">
            <input class="input" style="height:32px;font-size:13px" maxlength="40" value="${escapeHtml(o.name)}" data-r2-name="${idx}" placeholder="${escapeHtml(t('roomNamePlaceholder'))}">
            <div class="catalog-card-row">
              <input class="color-picker" style="width:30px;height:30px" type="color" value="${escapeHtml(hex)}" data-r2-picker="${idx}" aria-label="${escapeHtml(t('pickColorAria'))}">
              <input class="input hex-input" style="height:30px;font-size:12px;text-transform:none" maxlength="64" value="${escapeHtml(o.color)}" data-r2-color="${idx}" placeholder="${escapeHtml(t('colorKeyOrHexPlaceholder'))}">
            </div>
            <div class="catalog-card-foot">
              <span class="key-tag">${escapeHtml(hex)}</span>
              <button type="button" class="btn-danger-text" style="border:none;cursor:pointer;font-size:11.5px;border-radius:4px" data-r2-del="${idx}">${t('delete')}</button>
            </div>
          </div>
        </div>`;
          })
          .join('');

  panel.innerHTML = `
    <div class="surface-card">
      <div class="card-head">
        <div>
          <h2>${t('r2CardTitle', { n: options.length })}</h2>
          <p>${t('r2CardDesc')}</p>
        </div>
        <div class="catalog-toolbar">
          <input class="input" style="width:200px;height:32px" type="search" id="r2SearchInput" placeholder="${escapeHtml(t('r2FilterPlaceholder'))}" value="${escapeHtml(state.razr2Search)}">
          <button type="button" class="btn btn-primary btn-sm" id="addR2OptionBtn">${t('btnAddOption')}</button>
        </div>
      </div>
      <div class="card-body">
        <div class="catalog-list">${cards}</div>
      </div>
    </div>
  `;

  panel.querySelectorAll('[data-r2-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      options[Number(inp.dataset.r2Name)].name = inp.value;
      markDirty('razr2');
    });
  });

  panel.querySelectorAll('[data-r2-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Picker);
      const val = inp.value.toUpperCase();
      options[idx].color = val;
      markDirty('razr2');
      const txt = panel.querySelector(`[data-r2-color="${idx}"]`);
      if (txt) txt.value = val;
    });
  });

  panel.querySelectorAll('[data-r2-color]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Color);
      options[idx].color = inp.value.trim();
      markDirty('razr2');
      const picker = panel.querySelector(`[data-r2-picker="${idx}"]`);
      if (picker) picker.value = resolveColorHex(options[idx].color, colors);
    });
  });

  panel.querySelectorAll('[data-r2-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const o = options[Number(btn.dataset.r2Img)];
      openMediaPicker(t('pickImgTitle', { name: o.name }), o.previewImage, (url, piPath) => {
        o.previewImage = url;
        o.piPath = piPath ?? null;
        markDirty('razr2');
        renderRazr2Tab();
      });
    });
  });

  panel.querySelectorAll('[data-r2-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (options.length <= 1) {
        toast(t('errMinItem'), 'err');
        return;
      }
      options.splice(Number(btn.dataset.r2Del), 1);
      markDirty('razr2');
      renderRazr2Tab();
    });
  });

  $('r2SearchInput').addEventListener('input', (e) => {
    state.razr2Search = e.target.value;
    const pos = e.target.selectionStart;
    renderRazr2Tab();
    const next = $('r2SearchInput');
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  $('addR2OptionBtn').addEventListener('click', () => openAddItemModal('razr2'));
}

// ---------- EXPORT & API TAB ----------
function buildClientExport(view) {
  const origin = location.origin;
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
    return {
      Colors: state.draft.colors.map((c) => {
        const p = resolvePi(c.previewImage, c.piPath);
        return p ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: p } : { Key: c.key, Name: c.name, Color: c.color };
      }),
    };
  }
  return state.draft.razr2Options.map((o) => {
    const p = resolvePi(o.previewImage, o.piPath);
    return p ? { Name: o.name, Color: o.color, PreviewImage: p } : { Name: o.name, Color: o.color };
  });
}

function renderExportTab() {
  const origin = location.origin;
  const panel = $('panel-export');
  const key = state.catalog.syncKey;
  const maskedKey = state.showApiKey ? key : 'rk_••••••••••••••••••••••••••••';
  const files = ['colors.json', 'razr2-options.json'];
  const jsonText = JSON.stringify(buildClientExport(state.exportView), null, 2);
  const syncJson = JSON.stringify({ WorkerUrl: origin, ApiKey: key, AutoSyncOnStartup: true }, null, 2);
  const curlCmd = `curl -sSf -H "X-Sync-Key: ${key}" \\\n  "${origin}/api/catalog/bundle" -o /tmp/razr-catalog.json`;

  panel.innerHTML = `
    <div class="export-stack">
      <div class="surface-card">
        <div class="card-head">
          <div>
            <h2>${t('exportKeyTitle')}</h2>
            <p>${t('exportKeyDesc')}</p>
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
          <pre class="code-block">${escapeHtml(syncJson)}</pre>
          <div style="margin-top:8px"><button type="button" class="btn btn-ghost btn-sm" id="copySyncJsonBtn">${t('btnCopySyncJson')}</button></div>
        </div>
      </div>

      <div class="surface-card">
        <div class="card-head">
          <div class="segmented">
            ${files.map((f) => `<button type="button" class="seg-btn ${state.exportView === f ? 'active' : ''}" data-exp-view="${f}">${f}</button>`).join('')}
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
    renderExportTab();
  });
  $('copyKeyBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(key);
    toast(t('toastKeyCopied'), 'ok');
  });
  $('copySyncJsonBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(syncJson);
    toast(t('toastCopied', { name: 'cloud-sync.json' }), 'ok');
  });
  $('rotateKeyBtn').addEventListener('click', async () => {
    if (!confirm(t('confirmRotateKey'))) return;
    try {
      const data = await apiFetch('/api/catalog/rotate-key', { method: 'POST' });
      state.catalog = data.catalog;
      toast(t('toastKeyRotated'), 'ok');
      renderExportTab();
    } catch (err) {
      toast(err.message, 'err');
    }
  });
  panel.querySelectorAll('[data-exp-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.exportView = btn.dataset.expView;
      renderExportTab();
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

// ---------- Save ----------
async function saveDirtySections() {
  if (!state.catalog || state.dirtySections.size === 0) return;
  const targets = Array.from(state.dirtySections);

  $('saveConfigBtn').disabled = true;
  $('saveConfigBtn').textContent = t('btnSaving');
  if ($('mobileSaveBtn')) {
    $('mobileSaveBtn').disabled = true;
    $('mobileSaveBtn').textContent = t('btnSaving');
  }
  try {
    let latest = state.catalog;
    for (const section of targets) {
      const payload = section === 'colors' ? state.draft.colors : state.draft.razr2Options;
      const data = await apiFetch(`/api/catalog/${section}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      latest = data.catalog;
      state.dirtySections.delete(section);
    }
    state.catalog = latest;
    state.draft = {
      colors: deepClone(latest.colors),
      razr2Options: deepClone(latest.razr2Options),
    };
    renderHeader();
    renderActiveTab();
    toast(t('toastSaved', { tabs: targets.map((s) => (s === 'colors' ? 'colors.json' : 'razr2-options.json')).join(', ') }), 'ok');
  } catch (err) {
    toast(err.message, 'err');
  } finally {
    updateDirtyUi();
  }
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
  $('mediaTabStock').textContent = t('mediaTabStock', { n: state.stockImages.length || 20 });
  $('mediaTabUploaded').textContent = t('mediaTabUploaded', { n: state.mediaAssets.length });
  $('mediaGridStock').innerHTML = state.stockImages
    .map(
      (img) => `
      <div class="media-tile">
        <img class="media-tile-img" src="${escapeHtml(img.url)}" alt="${escapeHtml(img.label)}" data-pick-stock="${escapeHtml(img.id)}" loading="lazy">
        <div class="media-tile-foot"><span>${escapeHtml(img.label)}</span></div>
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

// ---------- Add Item Modal ----------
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
  $('addItemModalTitle').textContent = isR2 ? t('addTitleRazr2') : t('addTitleColors');
  $('submitAddItemBtn').textContent = isR2 ? t('addSubmitOption') : t('addSubmitColor');
  $('addItemKeyField').classList.toggle('hidden', isR2);
  $('inputItemName').value = '';
  $('inputItemKey').value = '';
  $('inputItemKey').dataset.touched = '';
  $('inputItemColorPicker').value = '#C81E2B';
  $('inputItemHex').value = '#C81E2B';

  const quickPalette = ['#C81E2B', '#D989AE', '#60BCD5', '#42AD6A', '#9580D5', '#233A73', '#F4D35E', '#C5A04A', '#865E46', '#202126', '#85858C', '#F2F2F2'];
  $('addItemSwatches').innerHTML = quickPalette
    .map((hex) => `<button type="button" class="swatch-chip" data-swatch="${hex}" style="background:${hex}" aria-label="${escapeHtml(t('pickColorAria'))} ${hex}" title="${hex}"></button>`)
    .join('');
  $('addItemSwatches').querySelectorAll('[data-swatch]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const hex = chip.dataset.swatch;
      $('inputItemColorPicker').value = hex;
      $('inputItemHex').value = hex;
      syncAddItemThumb();
    });
  });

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

    if (!name || name.length > 40) {
      toast(t('errInvalidName'), 'err');
      return;
    }
    if (!isHex(color)) {
      toast(t('errInvalidHex'), 'err');
      return;
    }

    if (mode === 'colors') {
      const key = slugifyKey($('inputItemKey').value.trim() || name);
      if (!key || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(key)) {
        toast(t('errInvalidKey'), 'err');
        return;
      }
      if (state.draft.colors.some((c) => c.key === key)) {
        toast(t('errDupKey', { key }), 'err');
        return;
      }
      state.draft.colors.push({ key, name, color, previewImage: imageUrl, piPath });
      state.colorsSearch = '';
      markDirty('colors');
      $('addItemModal').close();
      renderColorsTab();
      toast(t('toastAdded', { name }), 'ok');
      return;
    }

    if (state.draft.razr2Options.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
      toast(t('errDupOption', { name }), 'err');
      return;
    }
    state.draft.razr2Options.push({ name, color, previewImage: imageUrl, piPath });
    state.razr2Search = '';
    markDirty('razr2');
    $('addItemModal').close();
    renderRazr2Tab();
    toast(t('toastAdded', { name }), 'ok');
  });
}

function bindShellEvents() {
  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => setLanguage(b.dataset.lang)));
  bindAddItemModal();
  $('saveConfigBtn').addEventListener('click', saveDirtySections);
  $('mobileSaveBtn').addEventListener('click', saveDirtySections);
  $('openMediaBtn').addEventListener('click', () => openMediaPicker(t('mediaTitleDefault'), '', null));
  $('authBtn').addEventListener('click', () => $('authModal').showModal());

  document.querySelectorAll('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => $(btn.dataset.close).close()));
  document.querySelectorAll('[data-media-tab]').forEach((btn) => btn.addEventListener('click', () => setMediaTab(btn.dataset.mediaTab)));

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

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.token = $('inputAdminToken').value.trim();
    localStorage.setItem('razr_admin_token', state.token);
    $('authModal').close();
    try {
      await loadCatalog();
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
      if (state.catalog && state.dirtySections.size > 0) {
        e.preventDefault();
        saveDirtySections();
      }
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if (state.dirtySections.size > 0) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

init();
