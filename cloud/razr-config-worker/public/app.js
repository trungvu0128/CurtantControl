import { createTranslator } from './i18n.js';

const STOCK_ASSET_VER = '20261231';
const RAZR2_AVARES_STEMS = new Set(['black-hole', 'miller', 'elevator', 'ps-pass']);

const savedLang = localStorage.getItem('razr_ui_lang');
const state = {
  lang: savedLang === 'vi' || savedLang === 'en' ? savedLang : 'ko',
  authRequired: false,
  token: localStorage.getItem('razr_admin_token') || '',
  catalog: null,
  draft: null, // { razr1: [], razr2: [], razr3: [] }
  activeTab: 'razr1', // 'razr1' | 'razr2' | 'razr3' | 'sync'
  dirtySections: new Set(), // 'razr1' | 'razr2' | 'razr3'
  stockImages: [],
  search: { razr1: '', razr2: '', razr3: '' },
  techView: 'razr1', // 'razr1' | 'razr2' | 'razr3' | 'merged'
  mediaCallback: null,
  mediaCurrentUrl: '',
  mediaTab: 'device',
  addItemDraft: { mode: 'razr1', imageUrl: null, piPath: null },
  pendingDelete: null, // { section, index, name, color }
  isSaving: false,
  isUploading: false,
  saveTimers: new Map(), // section -> timeoutId
};

const $ = (id) => document.getElementById(id);
const t = createTranslator(() => state.lang);

function applyStaticI18n() {
  document.documentElement.lang = state.lang;
  document.title = t('pageTitle');
  document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === state.lang));
  const setText = (sel, key) => { const el = document.querySelector(sel); if (el) el.textContent = t(key); };

  document.querySelector('.lang-switch')?.setAttribute('aria-label', t('langAria'));
  document.querySelector('.tab-bar')?.setAttribute('aria-label', t('tabsAria'));
  setText('#pageHeading', 'pageHeading');
  setText('#heroNote', 'heroNote');
  setText('#authBtn .label-desktop', 'btnAdmin');
  setText('#authBtn .label-mobile', 'btnAdminShort');
  setText('#dirtyNotice', 'btnSaving');

  setText('#tab-razr1 .tab-title', 'tabRazr1'); setText('#tab-razr1 .tab-sub', 'tabRazr1Sub');
  setText('#tab-razr2 .tab-title', 'tabRazr2'); setText('#tab-razr2 .tab-sub', 'tabRazr2Sub');
  setText('#tab-razr3 .tab-title', 'tabRazr3'); setText('#tab-razr3 .tab-sub', 'tabRazr3Sub');
  setText('#tab-sync .tab-title', 'tabSync'); setText('#tab-sync .tab-sub', 'tabSyncSub');

  setText('#mediaTabDevice', 'mediaTabDevice');
  setText('#deviceUploadHeading', 'deviceUploadHeading');
  setText('#deviceUploadHint', 'deviceUploadHint');
  setText('#uploadLabel', 'mediaUploadBtn');

  setText('#addItemPickImgBtn', 'chooseImage');
  setText('#addItemClearImgBtn', 'removeImage');
  setText('#addItemThumbBtn .thumb-overlay', 'chooseImage');
  $('addItemThumbBtn')?.setAttribute('title', t('chooseImageTitle'));
  $('inputItemColorPicker')?.setAttribute('aria-label', t('pickColorAria'));
  setText('#addColorFieldLabel', 'addColorLabel');
  setText('#addItemNoImgHint', 'addNoImgHint');
  setText('#addItemForm .modal-foot [data-close="addItemModal"]', 'cancel');
  setText('#authForm .modal-foot [data-close="authModal"]', 'cancel');
  document.querySelectorAll('.modal-head .icon-close').forEach((btn) => btn.setAttribute('aria-label', t('closeAria')));

  setText('#authTitle', 'authTitle');
  setText('#authHint', 'authHint');
  if ($('inputAdminToken')) $('inputAdminToken').placeholder = t('adminTokenPlaceholder');
  setText('#logoutBtn', 'authLogout');
  setText('#authSubmitBtn', 'confirm');

  setText('#confirmDeleteTitle', 'deleteModalTitle');
  setText('#confirmDeleteWarning', 'deleteModalWarning');
  setText('#confirmDeleteCancelBtn', 'cancel');
  setText('#confirmDeleteSubmitBtn', 'btnConfirmDelete');

  if ($('mediaTabStock')) $('mediaTabStock').textContent = t('mediaTabStock', { n: state.stockImages.length || 25 });
}

function setLanguage(lang) {
  state.lang = lang === 'vi' || lang === 'en' ? lang : 'ko';
  localStorage.setItem('razr_ui_lang', state.lang);
  applyStaticI18n();
  renderHeader();
  renderActiveTab();
  renderMediaModal();
  updateDirtyUi();
}

function slugifyKey(text) {
  const base = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `color-${Date.now().toString(36).slice(-5)}`;
}

function makeUniqueKey(name, list) {
  const base = slugifyKey(name);
  const used = new Set(list.map((c) => c.key.toLowerCase()));
  if (!used.has(base)) return base;
  let i = 2;
  while (used.has(`${base}-${i}`)) i++;
  return `${base}-${i}`;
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

function resolveColorHex(keyOrHex, fallbackPalette) {
  if (isHex(keyOrHex)) return keyOrHex.toUpperCase();
  const hit = (fallbackPalette || []).find((c) => c.key.toLowerCase() === String(keyOrHex || '').toLowerCase());
  return hit ? hit.color : '#85858C';
}

function resolveWebImage(path) {
  if (!path) return null;
  if (path.startsWith('avares://CurtantControl/Assets/RazrII/')) {
    const filename = path.slice('avares://CurtantControl/Assets/RazrII/'.length).split('?', 1)[0];
    const stem = filename.replace(/\.(png|jpg|jpeg|webp)$/i, '');
    return `/stock/${stem}.webp?v=${STOCK_ASSET_VER}`;
  }
  if (path.startsWith('Backgrounds/')) {
    const filename = path.slice('Backgrounds/'.length).split('?', 1)[0];
    const stem = filename.replace(/\.(png|jpg|jpeg|webp)$/i, '');
    return `/stock/${stem}.webp?v=${STOCK_ASSET_VER}`;
  }
  if (path.startsWith('/stock/') && !path.includes('?')) {
    return `${path}?v=${STOCK_ASSET_VER}`;
  }
  return path;
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    const locale = state.lang === 'ko' ? 'ko-KR' : state.lang === 'en' ? 'en-US' : 'vi-VN';
    return new Intl.DateTimeFormat(locale, {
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

function sectionLabel(sec) {
  if (sec === 'razr1') return t('tabRazr1');
  if (sec === 'razr2') return t('tabRazr2');
  return t('tabRazr3');
}

function markDirty(section, options = {}) {
  state.dirtySections.add(section);
  updateDirtyUi();
  scheduleAutoSave(section, options.immediate ? 0 : 450);
}

function scheduleAutoSave(section, delayMs) {
  const existing = state.saveTimers.get(section);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    state.saveTimers.delete(section);
    saveDirtySections();
  }, delayMs);
  state.saveTimers.set(section, timer);
}

function updateDirtyUi() {
  const notice = $('dirtyNotice');
  if (!notice) return;
  const busy = state.isSaving || state.dirtySections.size > 0;
  notice.classList.toggle('hidden', !busy);
  notice.textContent = t('btnSaving');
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
    renderMediaModal();
  } catch (err) {
    toast(t('errConnect', { msg: err.message }), 'err');
  }
}

async function loadCatalog() {
  const data = await apiFetch('/api/catalog');
  state.catalog = data.catalog;
  state.draft = {
    razr1: deepClone(data.catalog.razr1Colors || []),
    razr2: deepClone(data.catalog.razr2Options || []),
    razr3: deepClone(data.catalog.razr3Colors || []),
  };
  state.dirtySections.clear();
  renderHeader();
  renderActiveTab();
  updateDirtyUi();
}

function renderHeader() {
  if (!state.catalog) return;
  const ver = t('versionLabel', { n: state.catalog.version });
  $('catalogUpdated').textContent = `${ver} · ${t('updatedAt')} ${formatDate(state.catalog.updatedAt)}`;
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
  if (state.activeTab === 'razr1') renderColorSection('razr1');
  if (state.activeTab === 'razr2') renderRazr2Section();
  if (state.activeTab === 'razr3') renderColorSection('razr3');
  if (state.activeTab === 'sync') renderSyncSection();
}

// ---------- RAZR I & RAZR III SECTIONS (independent lists) ----------
function renderColorSection(section) {
  const panel = $(`panel-${section}`);
  const items = state.draft[section];
  const query = state.search[section].trim().toLowerCase();
  const visible = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !query || item.name.toLowerCase().includes(query) || item.color.toLowerCase().includes(query));

  const title = section === 'razr1' ? t('sectionRazr1Title') : t('sectionRazr3Title');
  const desc = section === 'razr1' ? t('sectionRazr1Desc') : t('sectionRazr3Desc');

  const tiles =
    visible.length === 0
      ? `<div class="empty-filter">${t('noMatch')}</div>`
      : visible
          .map(
            ({ item, idx }) => `
        <article class="option-tile">
          ${thumbHtml(item.previewImage, item.color, `data-img="${idx}"`)}
          <div class="tile-body">
            <input class="input tile-name" type="text" maxlength="40" value="${escapeHtml(item.name)}" data-name="${idx}" placeholder="${escapeHtml(t('displayNamePlaceholder'))}">
            <div class="color-group">
              <input class="color-picker" type="color" value="${escapeHtml(item.color)}" data-picker="${idx}" aria-label="${escapeHtml(t('pickColorAria'))}">
              <input class="input hex-input" type="text" maxlength="7" value="${escapeHtml(item.color)}" data-hex="${idx}" aria-label="${escapeHtml(t('hexCodeAria'))}">
            </div>
            <div class="tile-foot">
              <span class="tile-meta">${item.previewImage ? t('hasPhoto') : t('noPhoto')}</span>
              <button type="button" class="btn-danger-text" data-del="${idx}">${t('delete')}</button>
            </div>
          </div>
        </article>`
          )
          .join('');

  panel.innerHTML = `
    <div class="section-bar">
      <div class="section-heading">
        <h2>${title} (${items.length})</h2>
        <p>${desc}</p>
      </div>
      <div class="section-controls">
        <input class="search-input" type="search" id="${section}Search" placeholder="${escapeHtml(t('searchColorPlaceholder'))}" value="${escapeHtml(state.search[section])}">
        <button type="button" class="btn btn-primary" id="${section}AddBtn">${t('btnAddColor')}</button>
      </div>
    </div>
    <div class="option-grid">${tiles}</div>
  `;

  panel.querySelectorAll('[data-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      items[Number(inp.dataset.name)].name = inp.value;
      markDirty(section);
    });
  });

  panel.querySelectorAll('[data-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.picker);
      const val = inp.value.toUpperCase();
      items[idx].color = val;
      markDirty(section);
      const hexEl = panel.querySelector(`[data-hex="${idx}"]`);
      if (hexEl) hexEl.value = val;
    });
  });

  panel.querySelectorAll('[data-hex]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const v = inp.value.trim().toUpperCase();
      if (!isHex(v)) return;
      const idx = Number(inp.dataset.hex);
      items[idx].color = v;
      markDirty(section);
      const pickerEl = panel.querySelector(`[data-picker="${idx}"]`);
      if (pickerEl) pickerEl.value = v;
    });
  });

  panel.querySelectorAll('[data-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = items[Number(btn.dataset.img)];
      openMediaPicker(t('pickImgTitle', { name: item.name }), item.previewImage, (url, piPath) => {
        item.previewImage = url;
        item.piPath = piPath ?? null;
        markDirty(section, { immediate: true });
        renderColorSection(section);
      });
    });
  });

  panel.querySelectorAll('[data-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (items.length <= 1) {
        toast(t('errMinItem'), 'err');
        return;
      }
      const idx = Number(btn.dataset.del);
      openDeleteConfirm(section, idx, items[idx]);
    });
  });

  $(`${section}Search`).addEventListener('input', (e) => {
    state.search[section] = e.target.value;
    const pos = e.target.selectionStart;
    renderColorSection(section);
    const next = $(`${section}Search`);
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  $(`${section}AddBtn`).addEventListener('click', () => openAddItemModal(section));
}

// ---------- RAZR II SECTION (rooms) ----------
function renderRazr2Section() {
  const panel = $('panel-razr2');
  const items = state.draft.razr2;
  const paletteRef = state.draft.razr1;
  const query = state.search.razr2.trim().toLowerCase();
  const visible = items
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => !query || item.name.toLowerCase().includes(query) || item.color.toLowerCase().includes(query));

  const tiles =
    visible.length === 0
      ? `<div class="empty-filter">${t('noMatch')}</div>`
      : visible
          .map(({ item, idx }) => {
            const hex = resolveColorHex(item.color, paletteRef);
            return `
        <article class="option-tile">
          ${thumbHtml(item.previewImage, hex, `data-r2-img="${idx}"`)}
          <div class="tile-body">
            <input class="input tile-name" type="text" maxlength="40" value="${escapeHtml(item.name)}" data-r2-name="${idx}" placeholder="${escapeHtml(t('roomNamePlaceholder'))}">
            <div class="color-group">
              <input class="color-picker" type="color" value="${escapeHtml(hex)}" data-r2-picker="${idx}" aria-label="${escapeHtml(t('pickColorAria'))}">
              <input class="input hex-input" type="text" maxlength="64" value="${escapeHtml(item.color)}" data-r2-color="${idx}" placeholder="${escapeHtml(t('colorCodePlaceholder'))}">
            </div>
            <div class="tile-foot">
              <span class="tile-meta">${item.previewImage ? t('hasPhoto') : t('noPhoto')}</span>
              <button type="button" class="btn-danger-text" data-r2-del="${idx}">${t('delete')}</button>
            </div>
          </div>
        </article>`;
          })
          .join('');

  panel.innerHTML = `
    <div class="section-bar">
      <div class="section-heading">
        <h2>${t('sectionRazr2Title')} (${items.length})</h2>
        <p>${t('sectionRazr2Desc')}</p>
      </div>
      <div class="section-controls">
        <input class="search-input" type="search" id="razr2Search" placeholder="${escapeHtml(t('searchRoomPlaceholder'))}" value="${escapeHtml(state.search.razr2)}">
        <button type="button" class="btn btn-primary" id="razr2AddBtn">${t('btnAddRoom')}</button>
      </div>
    </div>
    <div class="option-grid">${tiles}</div>
  `;

  panel.querySelectorAll('[data-r2-name]').forEach((inp) => {
    inp.addEventListener('input', () => {
      items[Number(inp.dataset.r2Name)].name = inp.value;
      markDirty('razr2');
    });
  });

  panel.querySelectorAll('[data-r2-picker]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Picker);
      const val = inp.value.toUpperCase();
      items[idx].color = val;
      markDirty('razr2');
      const txt = panel.querySelector(`[data-r2-color="${idx}"]`);
      if (txt) txt.value = val;
    });
  });

  panel.querySelectorAll('[data-r2-color]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const idx = Number(inp.dataset.r2Color);
      items[idx].color = inp.value.trim();
      markDirty('razr2');
      const picker = panel.querySelector(`[data-r2-picker="${idx}"]`);
      if (picker) picker.value = resolveColorHex(items[idx].color, paletteRef);
    });
  });

  panel.querySelectorAll('[data-r2-img]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = items[Number(btn.dataset.r2Img)];
      openMediaPicker(t('pickImgTitle', { name: item.name }), item.previewImage, (url, piPath) => {
        item.previewImage = url;
        item.piPath = piPath ?? null;
        markDirty('razr2', { immediate: true });
        renderRazr2Section();
      });
    });
  });

  panel.querySelectorAll('[data-r2-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (items.length <= 1) {
        toast(t('errMinItem'), 'err');
        return;
      }
      const idx = Number(btn.dataset.r2Del);
      openDeleteConfirm('razr2', idx, items[idx]);
    });
  });

  $('razr2Search').addEventListener('input', (e) => {
    state.search.razr2 = e.target.value;
    const pos = e.target.selectionStart;
    renderRazr2Section();
    const next = $('razr2Search');
    next.focus();
    next.setSelectionRange(pos, pos);
  });

  $('razr2AddBtn').addEventListener('click', () => openAddItemModal('razr2'));
}

// ---------- SYNC TAB (friendly non-dev guide + collapsible technical export) ----------
function resolveExportImg(img, piPath, origin) {
  if (img && img.startsWith('/api/media/')) return `${origin}${img}`;
  if (piPath) return piPath;
  if (!img) return undefined;
  if (img.startsWith('/stock/')) {
    const cleanPath = img.split('?', 1)[0];
    const stem = cleanPath.slice('/stock/'.length).replace(/\.webp$/i, '');
    return RAZR2_AVARES_STEMS.has(stem)
      ? `avares://CurtantControl/Assets/RazrII/${stem}.jpg`
      : `Backgrounds/${stem}.png`;
  }
  return img;
}

function buildTechExport(view) {
  const origin = location.origin;
  const mapColors = (list) => ({
    Colors: list.map((c) => {
      const p = resolveExportImg(c.previewImage, c.piPath, origin);
      return p ? { Key: c.key, Name: c.name, Color: c.color, PreviewImage: p } : { Key: c.key, Name: c.name, Color: c.color };
    }),
  });

  if (view === 'razr1') return { file: 'razr1-colors.json', data: mapColors(state.draft.razr1) };
  if (view === 'razr3') return { file: 'razr3-colors.json', data: mapColors(state.draft.razr3) };
  if (view === 'merged') {
    const merged = new Map();
    state.draft.razr1.forEach((c) => merged.set(c.key, c));
    state.draft.razr3.forEach((c) => { if (!merged.has(c.key)) merged.set(c.key, c); });
    return { file: 'colors.json', data: mapColors(Array.from(merged.values())) };
  }
  return {
    file: 'razr2-options.json',
    data: state.draft.razr2.map((o) => {
      const p = resolveExportImg(o.previewImage, o.piPath, origin);
      return p ? { Name: o.name, Color: o.color, PreviewImage: p } : { Name: o.name, Color: o.color };
    }),
  };
}

function renderSyncSection() {
  const origin = location.origin;
  const panel = $('panel-sync');
  const exp = buildTechExport(state.techView);
  const jsonText = JSON.stringify(exp.data, null, 2);

  const views = [
    { id: 'razr1', label: t('techTabR1') },
    { id: 'razr2', label: t('techTabR2') },
    { id: 'razr3', label: t('techTabR3') },
    { id: 'merged', label: t('techTabMerged') },
  ];

  panel.innerHTML = `
    <div class="sync-layout">
      <div class="sync-block">
        <h2>${t('syncGuideTitle')}</h2>
        <p>${t('syncGuideDesc')}</p>
        <ol class="step-list">
          <li><span class="step-num">1</span><span>${t('syncStep1')}</span></li>
          <li><span class="step-num">2</span><span>${t('syncStep2')}</span></li>
          <li><span class="step-num">3</span><span>${t('syncStep3')}</span></li>
        </ol>
      </div>

      <div class="sync-block">
        <h2>${t('syncLinkTitle')}</h2>
        <p>${t('syncLinkDesc')}</p>
        <div class="url-box">
          <span class="url-value">${escapeHtml(origin)}</span>
          <button type="button" class="btn btn-primary" id="copyUrlBtn">${t('btnCopyUrl')}</button>
        </div>
        <p class="sync-note">${t('syncNote')}</p>
      </div>
    </div>

    <details class="tech-details" id="techDetails">
      <summary>${t('techSummary')}</summary>
      <div class="tech-body">
        <div class="tech-toolbar">
          <div class="segmented">
            ${views.map((v) => `<button type="button" class="seg-btn ${state.techView === v.id ? 'active' : ''}" data-tech-view="${v.id}">${v.label}</button>`).join('')}
          </div>
          <div class="section-controls">
            <button type="button" class="btn btn-quiet" id="copyJsonBtn">${t('btnCopyJson')}</button>
            <button type="button" class="btn btn-primary" id="downloadJsonBtn">${t('btnDownload', { file: escapeHtml(exp.file) })}</button>
          </div>
        </div>
        <pre class="code-block">${escapeHtml(jsonText)}</pre>
      </div>
    </details>
  `;

  $('copyUrlBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(origin);
    toast(t('toastCopied', { name: origin }), 'ok');
  });

  panel.querySelectorAll('[data-tech-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.techView = btn.dataset.techView;
      const wasOpen = $('techDetails')?.open;
      renderSyncSection();
      if (wasOpen && $('techDetails')) $('techDetails').open = true;
    });
  });

  $('copyJsonBtn').addEventListener('click', async () => {
    await navigator.clipboard.writeText(jsonText);
    toast(t('toastCopied', { name: exp.file }), 'ok');
  });

  $('downloadJsonBtn').addEventListener('click', () => {
    const blob = new Blob([jsonText + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = exp.file;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

// ---------- Auto-save ----------
async function saveDirtySections() {
  if (!state.catalog || state.isSaving || state.dirtySections.size === 0) return;

  for (const timer of state.saveTimers.values()) clearTimeout(timer);
  state.saveTimers.clear();

  state.isSaving = true;
  updateDirtyUi();

  try {
    let latest = state.catalog;
    const savedTabs = [];
    while (state.dirtySections.size > 0) {
      const section = state.dirtySections.values().next().value;
      const payload = deepClone(state.draft[section]);
      state.dirtySections.delete(section);

      try {
        const data = await apiFetch(`/api/catalog/${section}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        latest = data.catalog;
        state.catalog = latest;
        if (!savedTabs.includes(section)) savedTabs.push(section);
      } catch (err) {
        state.dirtySections.add(section);
        toast(err.message, 'err');
        break;
      }
    }
    renderHeader();
    if (savedTabs.length > 0 && state.dirtySections.size === 0) {
      toast(t('toastSaved', { tabs: savedTabs.map(sectionLabel).join(', ') }), 'ok');
    }
  } finally {
    state.isSaving = false;
    updateDirtyUi();
  }
}

// ---------- Delete confirmation (saves immediately on confirm) ----------
function openDeleteConfirm(section, index, item) {
  if (!item) return;
  state.pendingDelete = {
    section,
    index,
    name: item.name || item.key || '',
    color: item.color || '#6B7280',
  };
  $('confirmDeleteItemName').textContent = state.pendingDelete.name;
  $('confirmDeleteSwatch').style.background = state.pendingDelete.color;
  $('confirmDeleteSubmitBtn').disabled = false;
  $('confirmDeleteSubmitBtn').textContent = t('btnConfirmDelete');
  $('confirmDeleteCancelBtn').disabled = false;
  $('confirmDeleteModal').showModal();
}

async function confirmDeletePending() {
  const pending = state.pendingDelete;
  if (!pending || !state.draft) return;
  const { section, index, name } = pending;
  const items = state.draft[section];
  if (!Array.isArray(items) || items.length <= 1) {
    toast(t('errMinItem'), 'err');
    $('confirmDeleteModal').close();
    return;
  }

  const prevList = deepClone(items);
  const nextList = deepClone(items);
  nextList.splice(index, 1);

  $('confirmDeleteSubmitBtn').disabled = true;
  $('confirmDeleteSubmitBtn').textContent = t('btnDeleting');
  $('confirmDeleteCancelBtn').disabled = true;

  try {
    const data = await apiFetch(`/api/catalog/${section}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nextList),
    });
    const latest = data.catalog;
    state.catalog = latest;
    state.draft[section] = deepClone(
      section === 'razr2' ? (latest.razr2Options || []) : (latest[`${section}Colors`] || []),
    );
    state.dirtySections.delete(section);
    state.pendingDelete = null;
    $('confirmDeleteModal').close();
    renderHeader();
    renderActiveTab();
    toast(t('toastDeleted', { name }), 'ok');
  } catch (err) {
    state.draft[section] = prevList;
    toast(err.message, 'err');
    $('confirmDeleteSubmitBtn').disabled = false;
    $('confirmDeleteSubmitBtn').textContent = t('btnConfirmDelete');
    $('confirmDeleteCancelBtn').disabled = false;
  } finally {
    updateDirtyUi();
  }
}

// ---------- Image Picker (Device upload tab 1 + Stock tab 2) ----------
function openMediaPicker(title, _currentUrl, callback) {
  state.mediaCallback = callback;
  state.mediaCurrentUrl = _currentUrl || '';
  setUploadError('');
  $('mediaModalTitle').textContent = title;
  setMediaTab('device');
  renderMediaModal();
  $('mediaModal').showModal();
}

function setMediaTab(tab) {
  const nextTab = tab === 'stock' ? 'stock' : 'device';
  state.mediaTab = nextTab;
  document.querySelectorAll('[data-media-tab]').forEach((b) => b.classList.toggle('active', b.dataset.mediaTab === nextTab));
  $('mediaDevicePane').classList.toggle('hidden', nextTab !== 'device');
  $('mediaGridStock').classList.toggle('hidden', nextTab !== 'stock');
}

function renderMediaModal() {
  $('mediaTabStock').textContent = t('mediaTabStock', { n: state.stockImages.length || 25 });
  $('mediaGridStock').innerHTML = state.stockImages
    .map(
      (img) => `
      <div class="media-tile">
        <img class="media-tile-img" src="${escapeHtml(resolveWebImage(img.url))}" alt="${escapeHtml(img.label)}" data-pick-stock="${escapeHtml(img.id)}" loading="lazy">
        <div class="media-tile-foot"><span>${escapeHtml(img.label)}</span></div>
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

function setUploadError(message = '') {
  const el = $('uploadError');
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('hidden', !message);
}

function setUploadLoading(loading) {
  state.isUploading = loading;
  $('mediaDropzone')?.classList.toggle('is-loading', loading);
  $('uploadLoading')?.classList.toggle('hidden', !loading);
  if ($('mediaFileInput')) $('mediaFileInput').disabled = loading;
  if ($('uploadLoadingText')) $('uploadLoadingText').textContent = t('toastUploading');
}

async function uploadMediaFile(file) {
  if (!file || state.isUploading) return;
  setUploadError('');
  setUploadLoading(true);
  try {
    const optimized = await compressImageIfNeeded(file);
    const form = new FormData();
    form.append('file', optimized);
    const data = await apiFetch('/api/media', { method: 'POST', body: form });
    state.mediaCurrentUrl = data.asset.url || '';
    if (state.mediaCallback) {
      state.mediaCallback(data.asset.url, null);
      $('mediaModal').close();
    } else {
      toast(t('toastUploaded'), 'ok');
    }
  } catch (err) {
    setUploadError(err.message);
    toast(err.message, 'err');
  } finally {
    setUploadLoading(false);
  }
}

// ---------- Add Item Modal ----------
function syncAddItemThumb() {
  const thumb = $('addItemThumbBtn');
  const img = $('addItemThumbImg');
  const label = $('addItemPreviewLabel');
  const clearBtn = $('addItemClearImgBtn');
  const hex = $('inputItemHex').value.trim().toUpperCase();
  const safeHex = isHex(hex) ? hex : '#E11D48';
  thumb.style.background = safeHex;
  const resolved = resolveWebImage(state.addItemDraft.imageUrl);
  if (resolved) {
    img.src = resolved;
    img.classList.remove('hidden');
    label.textContent = t('addSelectedImg');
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
    razr1: t('addTitleRazr1'),
    razr2: t('addTitleRazr2'),
    razr3: t('addTitleRazr3'),
  };
  $('addItemModalTitle').textContent = titleMap[mode];
  $('submitAddItemBtn').textContent = isR2 ? t('addSubmitRoom') : t('addSubmitColor');
  $('addNameFieldLabel').textContent = isR2 ? t('addNameRoomLabel') : t('addNameColorLabel');
  $('inputItemName').placeholder = isR2 ? t('addNameRoomPlaceholder') : t('addNameColorPlaceholder');
  $('inputItemName').value = '';
  $('inputItemColorPicker').value = '#E11D48';
  $('inputItemHex').value = '#E11D48';

  const quickPalette = ['#E11D48', '#D989AE', '#60BCD5', '#42AD6A', '#9580D5', '#233A73', '#F4D35E', '#C5A04A', '#865E46', '#202126', '#85858C', '#F2F2F2'];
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

    if (mode === 'razr2') {
      if (state.draft.razr2.some((o) => o.name.toLowerCase() === name.toLowerCase())) {
        toast(t('errDupRoom', { name }), 'err');
        return;
      }
      state.draft.razr2.push({ name, color, previewImage: imageUrl, piPath });
      state.search.razr2 = '';
      markDirty('razr2', { immediate: true });
      $('addItemModal').close();
      renderRazr2Section();
      return;
    }

    const list = state.draft[mode];
    if (list.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      toast(t('errDupColor', { name }), 'err');
      return;
    }
    const key = makeUniqueKey(name, list);
    list.push({ key, name, color, previewImage: imageUrl, piPath });
    state.search[mode] = '';
    markDirty(mode, { immediate: true });
    $('addItemModal').close();
    renderColorSection(mode);
  });
}

function bindShellEvents() {
  window.addEventListener('scroll', () => {
    $('topbar')?.classList.toggle('scrolled', window.scrollY > 8);
  }, { passive: true });

  document.querySelectorAll('.lang-btn').forEach((b) => b.addEventListener('click', () => setLanguage(b.dataset.lang)));
  bindAddItemModal();
  $('authBtn').addEventListener('click', () => $('authModal').showModal());

  document.querySelectorAll('.tab-btn').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  document.querySelectorAll('[data-close]').forEach((btn) => btn.addEventListener('click', () => $(btn.dataset.close).close()));
  document.querySelectorAll('[data-media-tab]').forEach((btn) => btn.addEventListener('click', () => setMediaTab(btn.dataset.mediaTab)));
  $('confirmDeleteSubmitBtn').addEventListener('click', confirmDeletePending);
  $('confirmDeleteModal').addEventListener('close', () => { state.pendingDelete = null; });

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

  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    state.token = $('inputAdminToken').value.trim();
    localStorage.setItem('razr_admin_token', state.token);
    $('authModal').close();
    try {
      await loadCatalog();
      renderMediaModal();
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
