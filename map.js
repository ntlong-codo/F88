window.mapState = {
  map: null,
  markersLayer: null,
  allData: [],
  filteredData: [],
  months: [],
  selectedMonth: '',
  myLocation: null,
  markerRegistry: {},
  sidebarVisible: true,
  focusedCustomerRow: null,
  mapVisibleCount: 20,
  priorityRanks: {},
  caseScores: null,
  caseAnchor: '',
  paymentPeriodsData: null
};

function toggleMapSidebar(forceVisible) {
  const wrapper = document.getElementById('mainMapWrapper');
  const button = document.getElementById('toggleMapListBtn');
  if (!wrapper) return;

  const nextVisible = typeof forceVisible === 'boolean' ? forceVisible : !window.mapState.sidebarVisible;
  window.mapState.sidebarVisible = nextVisible;
  wrapper.classList.toggle('has-sidebar-hidden', !nextVisible);

  if (button) {
    button.textContent = nextVisible ? '☰ Ẩn danh sách' : '☰ Hiện danh sách';
  }

  if (window.mapState.map) {
    setTimeout(() => {
      window.mapState.map.invalidateSize();
    }, 220);
  }
}

const MAP_DATA_CACHE_TTL_MS = 5 * 60 * 1000;

function buildMapCacheKey(monthKey) {
  return 'f88_map_cache_' + (monthKey || 'all');
}

function readMonthsCache() {
  try {
    const raw = localStorage.getItem('f88_map_months_cache');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed && parsed.months) ? parsed.months : [];
  } catch (error) {
    console.warn('Map months cache read failed:', error);
    return [];
  }
}

function writeMonthsCache(months) {
  try {
    localStorage.setItem('f88_map_months_cache', JSON.stringify({ updatedAt: Date.now(), months: Array.isArray(months) ? months : [] }));
  } catch (error) {
    console.warn('Map months cache write failed:', error);
  }
}

function readMapCache(monthKey) {
  try {
    const raw = localStorage.getItem(buildMapCacheKey(monthKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data) || !parsed.updatedAt) return null;
    return { data: parsed.data, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch (error) {
    console.warn('Map cache read failed:', error);
    return null;
  }
}

// Dùng chung cache do trang Danh sách ghi (cùng getData) khi map chưa có cache riêng.
function readSharedSheetCacheRows(monthKey) {
  try {
    const raw = localStorage.getItem('f88_sheet_cache_' + (monthKey || 'all'));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data) || !parsed.data.length) return null;
    return { data: parsed.data, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch (error) {
    console.warn('Shared sheet cache read failed:', error);
    return null;
  }
}

function writeMapCache(monthKey, rows, updatedAt) {
  try {
    localStorage.setItem(buildMapCacheKey(monthKey), JSON.stringify({
      updatedAt: Number(updatedAt) || Date.now(),
      data: Array.isArray(rows) ? rows : []
    }));
  } catch (error) {
    console.warn('Map cache write failed:', error);
  }
}

// Bản cũ từng ghi cache với khóa bị nhân đôi tiền tố; chuyển sang khóa đúng.
function cleanupLegacyMapCaches() {
  const legacyPrefix = 'f88_map_cache_f88_map_cache_';
  try {
    const legacyKeys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.indexOf(legacyPrefix) === 0) legacyKeys.push(key);
    }
    legacyKeys.forEach((key) => {
      const monthKey = key.slice(legacyPrefix.length);
      const targetKey = buildMapCacheKey(monthKey);
      if (monthKey && !localStorage.getItem(targetKey)) {
        localStorage.setItem(targetKey, localStorage.getItem(key));
      }
      localStorage.removeItem(key);
    });
  } catch (error) {
    console.warn('Cleanup legacy map cache failed:', error);
  }
}

function readLatestMapCacheForSelection(monthKeyOverride) {
  try {
    const selectedMonth = normalizeMonthKey(monthKeyOverride || (window.mapState && window.mapState.selectedMonth ? window.mapState.selectedMonth : ''));
    const candidates = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_map_cache_')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;

      try {
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.data)) continue;
        const monthKey = key.replace('f88_map_cache_', '');
        const matchesSelection = selectedMonth ? monthKey === selectedMonth : monthKey === 'all';
        if (matchesSelection) {
          candidates.push({ monthKey, rows: parsed.data, updatedAt: Number(parsed.updatedAt) || 0 });
        }
      } catch (error) {
        console.warn('Read cached map entry failed:', error);
      }
    }

    if (!candidates.length) {
      const shared = readSharedSheetCacheRows(selectedMonth);
      return shared ? shared.data : [];
    }
    candidates.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return candidates[0].rows;
  } catch (error) {
    console.warn('Latest cached map rows read failed:', error);
    return [];
  }
}

function normalizeProvinceNameForCode(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  if (!normalized) return '';

  return normalized
    .replace(/^(tinh|thanh pho|tp|thanh-pho|city|province)\s+/i, '')
    .replace(/^(xa|xã|phuong|phường|huyen|huyện|quan|quận|ap|ấp|thon|thôn)\s+/gi, '')
    .trim();
}

function buildProvinceCodeFromAddress(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const segments = raw
    .split(/[;,]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  const lastSegment = segments.length ? segments[segments.length - 1] : raw;
  const cleaned = normalizeProvinceNameForCode(lastSegment);
  if (!cleaned) return '';

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (!words.length) return '';

  const firstLetters = words.slice(0, 2).map((word) => word[0] || '').join('').toUpperCase();
  const lastLetter = words[words.length - 1].slice(-1).toUpperCase();
  const code = `${firstLetters}${lastLetter}`;
  return code || '';
}

function getCustomerProvinceCode(customer) {
  const sourceCandidates = [
    customer.WARD_HO_KHAU_AP_OLD || customer['WARD_HO_KHAU_AP_OLD'],
    customer.WARD_HO_KHAU_AP_NEW || customer['WARD_HO_KHAU_AP_NEW'],
    customer.WARD_HO_KHAU || customer['WARD_HO_KHAU'],
    customer.WARD_TAM_TRU || customer['WARD_TAM_TRU'],
    customer.TINHTP || customer['TINHTP'] || customer.tinhtp || customer['tinhtp'],
    customer.tinh_ho_khau || customer['tinh_ho_khau']
  ];

  for (const candidate of sourceCandidates) {
    const code = buildProvinceCodeFromAddress(candidate);
    if (code) return code;
  }

  return '';
}

function getShopProvinceCode(shopName) {
  const text = String(shopName ?? '').trim();
  if (!text) return '';

  const match = text.match(/[A-Za-z]{3}/);
  return match ? match[0].toUpperCase() : '';
}

function getCustomerTamTruStatus(customer) {
  const hoKhau = String(customer.WARD_HO_KHAU || customer['WARD_HO_KHAU'] || '').trim();
  const tamTru = String(customer.WARD_TAM_TRU || customer['WARD_TAM_TRU'] || '').trim();
  const pTam = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']));
  const pHo = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau']));

  if (!tamTru && !pTam) return null;
  const wardSame = !!(hoKhau && tamTru && normalizeMapPlaceText(hoKhau) === normalizeMapPlaceText(tamTru));
  const provinceSame = !!(pTam && pHo && pTam === pHo);
  if (wardSame || provinceSame) {
    return { label: 'Tạm trú = thường trú', kind: 'same_tam_tru' };
  }
  return { label: 'Tạm Trú', kind: 'tam_tru' };
}

function getCustomerProvinceLocationStatus(customer) {
  const provinceCode = getCustomerProvinceCode(customer);
  const shopCode = getShopProvinceCode(customer.SHOPNAME || customer['SHOPNAME']);

  if (!provinceCode || !shopCode) return null;
  const isInProvince = provinceCode === shopCode;
  return {
    provinceCode,
    shopCode,
    label: isInProvince ? 'Shop trong tỉnh' : 'Shop ngoại tỉnh',
    isInProvince
  };
}

function scheduleMapBackgroundRefresh() {
  if (window.__f88_mapBackgroundRefreshTimer) return;
  window.__f88_mapBackgroundRefreshTimer = setInterval(() => {
    if (document.hidden) return;
    const selectedMonth = normalizeMonthKey(window.mapState.selectedMonth || '');
    loadMapDataAndRender({ background: true, monthOverride: selectedMonth }).catch(() => {});
  }, 300000);
}

function hydrateMapMonthSelectFromCache() {
  const monthSelect = document.getElementById('mapMonth');
  if (!monthSelect) return '';

  const cachedMonths = readMonthsCache();
  const combinedMonths = Array.from(new Set([
    ...cachedMonths.map((month) => normalizeMonthKey(month)),
    ...readCachedMapMonthKeys(),
    ...readCachedMonthKeysFromOtherPages()
  ].filter(Boolean))).sort((a, b) => String(b).localeCompare(String(a)));
  const validMonths = combinedMonths.filter((m) => String(m).trim() && String(m).toLowerCase() !== 'ap_new' && String(m).toLowerCase() !== 'ap_old');
  if (!validMonths.length) return '';

  monthSelect.innerHTML = '<option value="">-- Tất cả tháng --</option>';
  validMonths.forEach((month) => {
    const monthKey = normalizeMonthKey(month);
    const opt = document.createElement('option');
    opt.value = monthKey;
    opt.textContent = 'Kỳ ' + (monthKey ? formatMonthLabel(monthKey) : month);
    monthSelect.appendChild(opt);
  });

  const currentDate = new Date();
  const currentMonthKey = normalizeMonthKey(String(currentDate.getMonth() + 1).padStart(2, '0') + String(currentDate.getFullYear()));
  const defaultMonth = validMonths
    .map((month) => normalizeMonthKey(month))
    .find((monthKey) => monthKey === currentMonthKey) || normalizeMonthKey(validMonths[0] || '');

  monthSelect.value = defaultMonth;
  return defaultMonth;
}

function populateMapMonthSelect(months, preferredValue) {
  const monthSelect = document.getElementById('mapMonth');
  if (!monthSelect) return '';
  const previous = preferredValue !== undefined ? preferredValue : monthSelect.value;

  monthSelect.innerHTML = '<option value="">-- Tất cả tháng --</option>';
  (months || []).forEach((month) => {
    const monthKey = normalizeMonthKey(month);
    const opt = document.createElement('option');
    opt.value = monthKey;
    opt.textContent = 'Kỳ ' + (monthKey ? formatMonthLabel(monthKey) : month);
    monthSelect.appendChild(opt);
  });

  if (previous && Array.from(monthSelect.options).some((option) => option.value === previous)) {
    monthSelect.value = previous;
  }
  return monthSelect.value;
}

function readCachedMapMonthKeys() {
  const keys = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_map_cache_')) continue;
      const monthKey = key.replace('f88_map_cache_', '');
      if (/^\d{6}$/.test(monthKey)) keys.push(monthKey);
    }
  } catch (error) {
    console.warn('Read cached map months failed:', error);
  }
  return keys;
}

function readCachedMonthKeysFromOtherPages() {
  const keys = [];
  try {
    const rawMonths = localStorage.getItem('f88_months_cache');
    if (rawMonths) {
      const parsed = JSON.parse(rawMonths);
      const list = Array.isArray(parsed && parsed.months)
        ? parsed.months
        : (Array.isArray(parsed && parsed.data) ? parsed.data : []);
      list.forEach((month) => keys.push(normalizeMonthKey(month)));
    }
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_sheet_cache_')) continue;
      keys.push(normalizeMonthKey(key.replace('f88_sheet_cache_', '')));
    }
  } catch (error) {
    console.warn('Read cached months from other pages failed:', error);
  }
  return keys;
}

function primeMapMonthSelectFromCache(preferredValue) {
  const monthSelect = document.getElementById('mapMonth');
  if (!monthSelect) return;
  const months = Array.from(new Set([
    ...readMonthsCache().map((month) => normalizeMonthKey(month)),
    ...readCachedMapMonthKeys(),
    ...readCachedMonthKeysFromOtherPages()
  ].filter(Boolean))).sort((a, b) => String(b).localeCompare(String(a)));
  if (!months.length) return;
  populateMapMonthSelect(months, preferredValue || monthSelect.value || undefined);
}

function setMapBackgroundSyncState(isRunning) {
  const icon = document.getElementById('mapSyncMiniDot');
  const root = document.getElementById('mapBackgroundSyncIcon');
  if (!icon || !root) return;

  icon.classList.toggle('sync-running', !!isRunning);
  root.title = isRunning ? 'Đang đồng bộ dữ liệu ngầm...' : 'Dữ liệu đã sẵn sàng';
  root.classList.toggle('bg-light', !isRunning);
  root.classList.toggle('text-secondary', !isRunning);
  root.classList.toggle('bg-warning-subtle', !!isRunning);
  root.classList.toggle('text-warning-emphasis', !!isRunning);
  icon.textContent = isRunning ? '⟳' : '✓';
}

function setMapSyncButtonState(state, message = '') {
  const btn = document.getElementById('mapManualSyncBtn');
  const icon = document.getElementById('mapSyncActionIcon');
  const label = btn ? btn.querySelector('.sync-action-label') : null;

  if (!btn || !icon) return;

  icon.classList.remove('sync-running', 'sync-success', 'sync-error');
  icon.textContent = '🔄';

  if (state === 'running') {
    icon.textContent = '⟳';
    icon.classList.add('sync-running');
    btn.title = message || 'Đang đồng bộ dữ liệu...';
    btn.disabled = true;
    if (label) label.textContent = 'Syncing';
    return;
  }

  if (state === 'success') {
    icon.textContent = '✓';
    icon.classList.add('sync-success');
    btn.title = message || 'Đồng bộ thành công.';
    btn.disabled = false;
    if (label) label.textContent = 'Sync';
    return;
  }

  if (state === 'error') {
    icon.textContent = '✕';
    icon.classList.add('sync-error');
    btn.title = message || 'Đồng bộ thất bại.';
    btn.disabled = false;
    if (label) label.textContent = 'Sync';
    return;
  }

  icon.textContent = '🔄';
  btn.title = message || 'Đồng bộ dữ liệu';
  btn.disabled = false;
  if (label) label.textContent = 'Sync';
}

function updateMapSyncStatusUi(connected, message) {
  const button = document.getElementById('mapManualSyncBtn');
  if (!button) return;

  if (connected) {
    setMapSyncButtonState('success', message || 'Đồng bộ thành công.');
  } else {
    setMapSyncButtonState('error', message || 'Đồng bộ thất bại.');
  }
}

window.updateMapSyncStatusUi = updateMapSyncStatusUi;

async function syncMapSheetAndCacheWithoutUiReload() {
  const selectedMonth = normalizeMonthKey(window.mapState.selectedMonth || '');
  const fallbackRows = readMapCache(selectedMonth) && Array.isArray(readMapCache(selectedMonth).data) ? readMapCache(selectedMonth).data : [];

  try {
    const monthsResult = await window.F88_API.fetch('getMonths');
    const months = Array.isArray(monthsResult.months) ? monthsResult.months : [];
    const validMonths = months.filter((m) => String(m).trim() && String(m).toLowerCase() !== 'ap_new' && String(m).toLowerCase() !== 'ap_old');
    if (validMonths.length) writeMonthsCache(validMonths);
    populateMapMonthSelect(validMonths, selectedMonth || undefined);

    const result = await window.F88_API.fetch('getData', { month: selectedMonth });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) writeMapCache(selectedMonth, rows);

    // Sync chỉ cập nhật cache local, không render lại map đang hiển thị.
    // UI sẽ reload lại chỉ khi người dùng nhấn Reload / load local.
    updateMapSyncStatusUi(true, 'Đồng bộ bản đồ thành công.');
    return rows;
  } catch (error) {
    console.error(error);
    updateMapSyncStatusUi(false, 'Đồng bộ bản đồ thất bại.');
    if (fallbackRows.length) {
      // Giữ nguyên dữ liệu đang hiển thị nếu sync thất bại.
      window.mapState.allData = fallbackRows;
      window.mapState.filteredData = fallbackRows;
    }
    throw error;
  }
}

async function triggerMapManualSync() {
  setMapSyncButtonState('running', 'Đang đồng bộ dữ liệu...');
  try {
    showToast('Đang đồng bộ dữ liệu bản đồ...', 'primary');
    await syncMapSheetAndCacheWithoutUiReload();
    updateMapSyncStatusUi(true, 'Đồng bộ bản đồ thành công.');
    showToast('Đồng bộ dữ liệu bản đồ thành công.', 'success');
  } catch (error) {
    console.error(error);
    updateMapSyncStatusUi(false, 'Đồng bộ bản đồ thất bại.');
    showToast('Đồng bộ bản đồ thất bại, vẫn dùng cache cũ.', 'warning');
  }
}

window.triggerMapManualSync = triggerMapManualSync;

function reloadMapData() {
  const month = normalizeMonthKey(window.mapState.selectedMonth || '');
  setMapSyncButtonState('running', 'Đang tải dữ liệu nền...');
  showToast('Đang tải dữ liệu mới ở nền...', 'primary');

  loadMapDataAndRender({ background: false, monthOverride: month });
  setTimeout(() => {
    refreshMapFromSheet({
      selectedMonth: month,
      fallbackRows: readMapCache(month) && Array.isArray(readMapCache(month).data) ? readMapCache(month).data : (window.mapState.allData || [])
    }).catch(() => {});
  }, 150);
}

window.reloadMapData = reloadMapData;

function setCustomerFocus(rowIndex, shouldFocus = true) {
  const targetRow = Number(rowIndex);
  if (!Number.isFinite(targetRow) || targetRow <= 0) {
    window.mapState.focusedCustomerRow = null;
    renderMapMarkers(window.mapState.filteredData || []);
    showToast('Đã hiện lại tất cả khách hàng trên bản đồ.', 'info');
    return;
  }

  window.mapState.focusedCustomerRow = shouldFocus ? targetRow : null;
  const renderList = Array.isArray(window.mapState.filteredData) ? window.mapState.filteredData : [];
  const visibleData = window.mapState.focusedCustomerRow === null
    ? renderList
    : renderList.filter((customer) => Number(customer.rowIndex || customer['rowIndex'] || 0) === targetRow);

  renderMapMarkers(visibleData);
  showToast(shouldFocus ? 'Đã chỉ hiển thị khách hàng này trên bản đồ.' : 'Đã hiện lại tất cả khách hàng trên bản đồ.', 'info');
}

window.setCustomerFocus = setCustomerFocus;

function normalizeMonthKey(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  const compact = text.replace(/tháng/gi, '').replace(/\s+/g, '');
  const matchSlash = compact.match(/(\d{1,2})[\/\-.](\d{4})/);
  if (matchSlash) return matchSlash[1].padStart(2, '0') + matchSlash[2];
  const matchReverse = compact.match(/(\d{4})[\/\-.](\d{1,2})/);
  if (matchReverse) return matchReverse[2].padStart(2, '0') + matchReverse[1];
  const compactMatch = compact.match(/(\d{1,2})(\d{4})/);
  if (compactMatch) return compactMatch[1].padStart(2, '0') + compactMatch[2];
  return compact;
}

function formatMonthLabel(value) {
  const normalized = normalizeMonthKey(value);
  if (!normalized) return 'Tất cả';
  if (/^\d{6}$/.test(normalized)) return normalized.slice(0, 2) + '/' + normalized.slice(2);
  return normalized;
}

window.addEventListener('DOMContentLoaded', function () {
  window.F88Auth.whenReady(function () {
    cleanupLegacyMapCaches();
    initMap();
    toggleMapSidebar(true);

    const cachedDefaultMonth = hydrateMapMonthSelectFromCache();
    const cachedRows = readLatestMapCacheForSelection(cachedDefaultMonth);
    if (Array.isArray(cachedRows) && cachedRows.length) {
      window.mapState.allData = cachedRows;
      window.mapState.filteredData = cachedRows;
      window.mapState.selectedMonth = normalizeMonthKey(cachedDefaultMonth || window.mapState.selectedMonth || '');
      filterAndRenderMap();
    }

    loadMapDataAndRender({ background: false, monthOverride: cachedDefaultMonth || '' });
    scheduleMapBackgroundRefresh();
    locateMyPosition();
    loadMapPaymentPeriods();
  });
});

function initMap() {
  const map = L.map('map').setView([10.03, 105.77], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap'
  }).addTo(map);

  window.mapState.map = map;
  window.mapState.markersLayer = L.layerGroup().addTo(map);
}

function locateMyPosition() {
  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ định vị.', 'danger');
    return;
  }
  navigator.geolocation.getCurrentPosition(function (position) {
    window.mapState.myLocation = {
      lat: position.coords.latitude,
      lng: position.coords.longitude
    };

    if (window.mapState.map) {
      const marker = L.marker([window.mapState.myLocation.lat, window.mapState.myLocation.lng], {
        icon: L.divIcon({
          className: 'my-location-marker',
          iconSize: [16, 16],
          iconAnchor: [8, 8]
        })
      }).addTo(window.mapState.map);
      marker.bindPopup('<b>📍 Vị trí của bạn</b>');
      marker.openPopup();
      window.mapState.map.setView([window.mapState.myLocation.lat, window.mapState.myLocation.lng], 14);
    }
    showToast('Đã định vị vị trí của bạn.', 'success');
    if (typeof filterAndRenderMap === 'function' && Array.isArray(window.mapState.allData) && window.mapState.allData.length) {
      filterAndRenderMap();
    }
  }, function () {
    showToast('Không lấy được vị trí hiện tại.', 'danger');
  }, { enableHighAccuracy: true });
}

function getObjectValueByAnyKey(obj, keys) {
  if (!obj) return '';

  for (const key of keys) {
    if (key in obj && obj[key] !== undefined && obj[key] !== null && String(obj[key]).trim() !== '') {
      return String(obj[key]).trim();
    }
  }

  const lowerMap = {};
  Object.keys(obj).forEach((key) => {
    lowerMap[String(key).toLowerCase()] = obj[key];
  });

  for (const key of keys) {
    const normalizedKey = String(key).toLowerCase();
    const value = lowerMap[normalizedKey];
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return String(value).trim();
    }
  }

  return '';
}

function getGpsFieldsInPriorityOrder() {
  return [
    'GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5',
    'GPS_AP_NEW', 'GPS_AP_OLD', 'Gps_Uu_Tien', 'gps', 'GPS'
  ];
}

function getNearestGpsEntry(customer) {
  const entries = getCustomerGpsEntries(customer);
  if (!entries.length) return null;

  return [...entries].sort((a, b) => {
    if (a.distanceKm == null && b.distanceKm == null) return 0;
    if (a.distanceKm == null) return 1;
    if (b.distanceKm == null) return -1;
    return a.distanceKm - b.distanceKm;
  })[0];
}

function getPreferredGpsValue(customer) {
  const explicitPriorityKey = getObjectValueByAnyKey(customer, ['Gps_Uu_Tien', 'gps_uu_tien', 'GPS_UU_TIEN']) || '';
  if (explicitPriorityKey) {
    const value = getObjectValueByAnyKey(customer, [
      explicitPriorityKey,
      explicitPriorityKey.toLowerCase(),
      explicitPriorityKey.replace(/_/g, ''),
      explicitPriorityKey.replace(/_/g, '').toLowerCase()
    ]);
    if (value) return value;
  }

  const nearestEntry = getNearestGpsEntry(customer);
  if (nearestEntry) return nearestEntry.raw;

  const keys = getGpsFieldsInPriorityOrder();
  for (const key of keys) {
    const value = getObjectValueByAnyKey(customer, [
      key,
      key.toLowerCase(),
      key.replace(/_/g, ''),
      key.replace(/_/g, '').toLowerCase()
    ]);
    if (value) return value;
  }

  return '';
}

function normalizeSoHd(value) {
  return String(value || '').trim().replace(/\s+/g, '');
}

function getMapCustomerByRowIndex(rowIndex) {
  const targetRow = Number(rowIndex);
  if (!Number.isFinite(targetRow)) return null;

  const rows = Array.isArray(window.mapState.allData) ? window.mapState.allData : [];
  return rows.find((customer) => Number(customer.rowIndex || customer['rowIndex'] || 0) === targetRow) || null;
}

function getMapCheckCount(rowIndex) {
  const customer = getMapCustomerByRowIndex(rowIndex) || {};
  return Number(customer.So_lan_check ?? customer['So_lan_check'] ?? 0) || 0;
}

// Cập nhật ngay dòng trong cache local sau khi check, không chờ tải lại sheet.
function applyLocalCustomerPatch(rowIndex, patch) {
  const targetRow = Number(rowIndex);
  const patchRow = (row) => {
    if (Number(row.rowIndex || row['rowIndex'] || 0) !== targetRow) return;
    Object.keys(patch).forEach((key) => {
      row[key] = patch[key];
    });
  };
  (window.mapState.allData || []).forEach(patchRow);
  (window.mapState.filteredData || []).forEach(patchRow);

  const month = normalizeMonthKey(window.mapState.selectedMonth || '');
  const cached = readMapCache(month);
  if (cached && Array.isArray(cached.data)) {
    cached.data.forEach(patchRow);
    writeMapCache(month, cached.data);
  }
  filterAndRenderMap();
}

function parseGpsCoord(rawValue) {
  if (!rawValue) return null;

  const value = String(rawValue)
    .trim()
    .replace(/^gps\s*[:=]\s*/i, '')
    .replace(/lat\s*[:=]/i, '')
    .replace(/lng\s*[:=]/i, '')
    .replace(/[()]/g, '')
    .replace(/[|]/g, ',')
    .replace(/;/g, ',');

  if (!value) return null;

  const match = value.match(/-?\d+(?:\.\d+)?\s*[,;\s]\s*-?\d+(?:\.\d+)?/);
  if (!match) return null;

  const parts = match[0].split(/[\s,;]+/).filter(Boolean);
  if (parts.length < 2) return null;

  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (!isNaN(lat) && !isNaN(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
    return { lat, lng };
  }

  return null;
}

async function loadMapDataAndRender(options = {}) {
  const { background = false, monthOverride = null, autoRefresh = true } = options;
  const btn = document.getElementById('loadMapBtn');
  if (btn && !background) {
    btn.innerText = '⏳ Đang tải...';
    btn.disabled = true;
  }

  const selectedMonth = normalizeMonthKey(monthOverride || (document.getElementById('mapMonth') ? document.getElementById('mapMonth').value : ''));
  primeMapMonthSelectFromCache(selectedMonth || undefined);
  const mapCached = readMapCache(selectedMonth);
  const sharedCached = mapCached ? null : readSharedSheetCacheRows(selectedMonth);
  const cached = mapCached || sharedCached;
  const hasCached = !!(cached && Array.isArray(cached.data) && cached.data.length);
  const isFreshCache = hasCached && Date.now() - (cached.updatedAt || 0) < MAP_DATA_CACHE_TTL_MS;
  const cacheNeedsReusable = hasCached && window.F88_API && typeof window.F88_API.hasReusableValues === 'function'
    ? !window.F88_API.hasReusableValues(cached.data)
    : false;

  const applyRows = (rows, monthForLabel) => {
    window.mapState.allData = rows;
    window.mapState.filteredData = rows;
    window.mapState.selectedMonth = monthForLabel;
    const currentPeriodBadge = document.getElementById('currentMapPeriodBadge');
    if (currentPeriodBadge) currentPeriodBadge.textContent = 'Kỳ: ' + (monthForLabel ? formatMonthLabel(monthForLabel) : 'Tất cả');
    filterAndRenderMap();
  };

  const finishButton = (label) => {
    if (!btn || background) return;
    btn.innerText = label;
    setTimeout(() => {
      btn.innerText = '🔄 Tải Dữ Liệu';
      btn.disabled = false;
    }, 800);
  };

  // Có dữ liệu trên máy: vẽ ngay, không chờ sheet.
  if (hasCached) {
    if (sharedCached) writeMapCache(selectedMonth, sharedCached.data, sharedCached.updatedAt);
    applyRows(cached.data, selectedMonth);
    updateMapSyncStatusUi(true, 'Dữ liệu local đang sẵn sàng.');
    finishButton('✅ Local');

    if (autoRefresh && (!isFreshCache || cacheNeedsReusable) && !window.__f88_mapRefreshing) {
      if (background) {
        setMapBackgroundSyncState(true);
        setTimeout(() => {
          refreshMapFromSheet({ selectedMonth, fallbackRows: cached.data }).catch(() => {});
        }, 250);
      } else {
        refreshMapFromSheet({ selectedMonth, fallbackRows: cached.data }).catch(() => {});
      }
    }
    return;
  }

  try {
    const monthsResult = await window.F88_API.fetch('getMonths');
    const months = Array.isArray(monthsResult.months) ? monthsResult.months : [];
    const validMonths = months.filter((m) => String(m).trim() && String(m).toLowerCase() !== 'ap_new' && String(m).toLowerCase() !== 'ap_old');

    if (validMonths.length) {
      writeMonthsCache(validMonths);
    }

    const monthSelect = document.getElementById('mapMonth');
    if (monthSelect) {
      monthSelect.innerHTML = '<option value="">-- Tất cả tháng --</option>';
      validMonths.forEach((month) => {
        const monthKey = normalizeMonthKey(month);
        const opt = document.createElement('option');
        opt.value = monthKey;
        opt.textContent = 'Kỳ ' + (monthKey ? formatMonthLabel(monthKey) : month);
        monthSelect.appendChild(opt);
      });

      const currentDate = new Date();
      const currentMonthKey = normalizeMonthKey(String(currentDate.getMonth() + 1).padStart(2, '0') + String(currentDate.getFullYear()));
      const defaultMonth = validMonths
        .map((month) => normalizeMonthKey(month))
        .find((monthKey) => monthKey === currentMonthKey) || normalizeMonthKey(validMonths[0] || '');
      monthSelect.value = selectedMonth || defaultMonth;
    }

    const monthToLoad = normalizeMonthKey(monthOverride || (monthSelect ? monthSelect.value : ''));

    // Backend đã trộn sẵn trường dùng lại từ tab data vào getData(month),
    // nên chỉ cần một lần gọi thay vì tải thêm toàn bộ tab data.
    const result = await window.F88_API.fetch('getData', { month: monthToLoad });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) {
      writeMapCache(monthToLoad, rows);
    }

    applyRows(rows, monthToLoad);
    updateMapSyncStatusUi(true, 'Sheet đang kết nối bình thường.');

    if (btn && !background) {
      btn.innerText = '✅ Xong';
      setTimeout(() => {
        btn.innerText = '🔄 Tải Dữ Liệu';
        btn.disabled = false;
      }, 1000);
    }

    if (!background) {
      showToast('Đã tải dữ liệu bản đồ thành công.', 'success');
    }
  } catch (error) {
    console.error(error);
    updateMapSyncStatusUi(false, 'Mất kết nối sheet, đang dùng cache cũ.');
    const fallbackRows = cached && Array.isArray(cached.data) ? cached.data : [];
    if (fallbackRows.length) {
      applyRows(fallbackRows, selectedMonth);
      if (btn && !background) {
        btn.innerText = '⚠️ Dữ liệu cũ';
        setTimeout(() => {
          btn.innerText = '🔄 Tải Dữ Liệu';
          btn.disabled = false;
        }, 1200);
      }
      if (!background) showToast('Kết nối sheet lỗi, đang dùng dữ liệu cache trước đó.', 'warning');
      return;
    }

    if (btn) {
      btn.innerText = '❌ Lỗi';
      btn.disabled = false;
    }
    if (!background) showToast('Không thể tải dữ liệu bản đồ.', 'danger');
  }
}

async function refreshMapFromSheet({ selectedMonth, fallbackRows }) {
  if (window.__f88_mapRefreshing) return;
  window.__f88_mapRefreshing = true;
  try {
    const monthsResult = await window.F88_API.fetch('getMonths');
    const months = Array.isArray(monthsResult.months) ? monthsResult.months : [];
    const validMonths = months.filter((m) => String(m).trim() && String(m).toLowerCase() !== 'ap_new' && String(m).toLowerCase() !== 'ap_old');
    if (validMonths.length) writeMonthsCache(validMonths);
    populateMapMonthSelect(validMonths, window.mapState.selectedMonth || undefined);

    const result = await window.F88_API.fetch('getData', { month: selectedMonth });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) writeMapCache(selectedMonth, rows);
    window.mapState.allData = rows.length ? rows : fallbackRows;
    if (!hasOpenMapCustomerFocusForBackgroundSync() && rows.length) {
      window.mapState.filteredData = rows;
      filterAndRenderMap();
    }
    updateMapSyncStatusUi(true, 'Sheet đang kết nối bình thường.');
  } catch (error) {
    console.warn('Background map refresh failed, keeping cache:', error);
    updateMapSyncStatusUi(false, 'Mất kết nối sheet, đang dùng cache cũ.');
    if (fallbackRows && fallbackRows.length) {
      window.mapState.allData = fallbackRows;
      window.mapState.filteredData = fallbackRows;
      filterAndRenderMap();
    }
  } finally {
    window.__f88_mapRefreshing = false;
    setMapBackgroundSyncState(false);
  }
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function getCustomerGpsEntries(customer) {
  const entryDefs = [
    { key: 'GPS_Chinh', label: 'GPS chính' },
    { key: 'GPS_1', label: 'GPS 1' },
    { key: 'GPS_2', label: 'GPS 2' },
    { key: 'GPS_3', label: 'GPS 3' },
    { key: 'GPS_4', label: 'GPS 4' },
    { key: 'GPS_5', label: 'GPS 5' },
    { key: 'GPS_AP_NEW', label: 'Ấp New' },
    { key: 'GPS_AP_OLD', label: 'Ấp Old' }
  ];

  return entryDefs
    .map((item) => {
      const raw = getObjectValueByAnyKey(customer, [item.key, item.key.toLowerCase(), item.key.replace(/_/g, ''), item.key.replace(/_/g, '').toLowerCase()]);
      if (!raw) return null;
      const coords = parseGpsCoord(raw);
      if (!coords) return null;
      const distanceKm = window.mapState.myLocation
        ? haversineKm(window.mapState.myLocation.lat, window.mapState.myLocation.lng, coords.lat, coords.lng)
        : null;
      return {
        ...item,
        raw,
        coords,
        distanceKm
      };
    })
    .filter(Boolean);
}

function getCustomerDistanceKm(customer) {
  const gpsEntries = getCustomerGpsEntries(customer);
  if (!gpsEntries.length || !window.mapState.myLocation) return null;
  return Math.min(...gpsEntries.map((entry) => entry.distanceKm || Number.MAX_SAFE_INTEGER));
}

function getCustomerDistanceText(customer) {
  const distanceKm = getCustomerDistanceKm(customer);
  if (distanceKm === null) return 'Không có GPS';
  return `${distanceKm.toFixed(1)} km`;
}

function getStatusToneByValue(value, type) {
  const safeValue = String(value || '').trim();
  if (!safeValue || safeValue === 'Chưa tìm' || safeValue === 'Chưa biết') return null;

  const toneMap = {
    timNha: {
      'Đã tới Ấp': { key: 'tim-nha-1', label: 'Đã tới Ấp', color: '#f59e0b', light: '#fff7e6', text: '#b7791f' },
      'Bỏ địa phương': { key: 'tim-nha-2', label: 'Bỏ địa phương', color: '#dc3545', light: '#ffe4e6', text: '#b42318' },
      'Có người biết': { key: 'tim-nha-3', label: 'Có người biết', color: '#0ea5e9', light: '#e0f2fe', text: '#0369a1' },
      'Gặp người thân': { key: 'tim-nha-4', label: 'Gặp người thân', color: '#8b5cf6', light: '#f3e8ff', text: '#6d28d9' },
      'Gặp khách hàng': { key: 'tim-nha-5', label: 'Gặp khách hàng', color: '#10b981', light: '#d1fae5', text: '#047857' }
    },
    hd: {
      'Ăn Giựt': { key: 'hd-1', label: 'Ăn Giựt', color: '#dc3545', light: '#ffe4e6', text: '#b42318' },
      'Mất khả năng TT': { key: 'hd-2', label: 'Mất khả năng TT', color: '#dc3545', light: '#ffe4e6', text: '#b42318' },
      'Đang kẹt tiền': { key: 'hd-3', label: 'Đang kẹt tiền', color: '#f59e0b', light: '#fff7e6', text: '#b7791f' },
      'Có khả năng': { key: 'hd-4', label: 'Có khả năng', color: '#10b981', light: '#d1fae5', text: '#047857' },
      'Hẹn Thanh Toán': { key: 'hd-5', label: 'Hẹn Thanh Toán', color: '#0ea5e9', light: '#e0f2fe', text: '#0369a1' },
      'Nhiều khả năng(Hẹn)': { key: 'hd-6', label: 'Nhiều khả năng(Hẹn)', color: '#8b5cf6', light: '#f3e8ff', text: '#6d28d9' }
    },
    doKho: {
      'Dễ làm việc': { key: 'do-kho-1', label: 'Dễ làm việc', color: '#10b981', light: '#d1fae5', text: '#047857' },
      'Trung lập': { key: 'do-kho-2', label: 'Trung lập', color: '#f59e0b', light: '#fff7e6', text: '#b7791f' },
      'Khó Tính': { key: 'do-kho-3', label: 'Khó Tính', color: '#f97316', light: '#ffedd5', text: '#c2410c' },
      'Không hợp tác': { key: 'do-kho-4', label: 'Không hợp tác', color: '#dc3545', light: '#ffe4e6', text: '#b42318' },
      'Bạo lực': { key: 'do-kho-5', label: 'Bạo lực', color: '#111827', light: '#e5e7eb', text: '#111827' }
    }
  };

  return toneMap[type]?.[safeValue] || null;
}

function computeCustomerStatusTone(customer) {
  const candidates = [
    { value: getObjectValueByAnyKey(customer, ['Trang_thai_hd', 'trang_thai_hd']), type: 'hd' },
    { value: getObjectValueByAnyKey(customer, ['Muc_do_kho', 'muc_do_kho']), type: 'doKho' }
  ];

  for (const item of candidates) {
    const tone = getStatusToneByValue(item.value, item.type);
    if (tone) return tone;
  }

  return computeCustomerGpsTone(customer);
}

function computeCustomerGpsTone(customer) {
  const entries = getCustomerGpsEntries(customer);
  if (!entries.length) {
    return { key: 'gps-none', label: 'Chưa có GPS', color: '#dc3545', light: '#fff1f2', text: '#b42318' };
  }

  const distanceText = window.mapState.myLocation ? getCustomerDistanceText(customer) : null;
  const firstKey = entries[0].key;
  if (firstKey === 'GPS_Chinh') {
    return { key: 'gps-main', label: distanceText || 'GPS chính', color: '#0d6efd', light: '#edf4ff', text: '#0b4bbf' };
  }
  if (firstKey.startsWith('GPS_')) {
    return { key: 'gps-check', label: distanceText || 'GPS check', color: '#198754', light: '#ebfff4', text: '#12714a' };
  }
  return { key: 'gps-ap', label: distanceText || 'GPS ấp', color: '#f59e0b', light: '#fff7e6', text: '#b7791f' };
}

function normalizeMapCommuneName(value) {
  const normalized = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(tx|thi xa|thị xã)\b/gi, '')
    .replace(/\b(phuong|phường|xa|xã|thị trấn|tt|thôn|thon|xom)\b/gi, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  return normalized || 'khong-ten';
}

function buildMapCommuneLetterMap(data) {
  const communeMap = {};
  const order = [];
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

  const getCommuneKey = (customer) => {
    const communeName = getObjectValueByAnyKey(customer, [
      'WARD_HO_KHAU', 'ward_ho_khau',
      'WARD_TAM_TRU', 'ward_tam_tru',
      'Xa', 'xa', 'xaphuong',
      'WARD_HO_KHAU_AP_NEW', 'ward_ho_khau_ap_new',
      'WARD_HO_KHAU_AP_OLD', 'ward_ho_khau_ap_old'
    ]) || '';

    return normalizeMapCommuneName(communeName);
  };

  (Array.isArray(data) ? data : []).forEach((customer) => {
    const key = getCommuneKey(customer);
    if (!(key in communeMap)) {
      communeMap[key] = order.length;
      order.push(key);
    }
  });

  return {
    communeMap,
    alphabet,
    getLetter: (customer) => {
      const key = getCommuneKey(customer);
      const index = communeMap[key] ?? 0;
      return alphabet[index % alphabet.length] || 'A';
    }
  };
}

function hashString(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function getCustomerMarkerColor(customer) {
  const key = [
    getObjectValueByAnyKey(customer, ['so_hd', 'SO_HD', 'So_HD']) || '',
    getObjectValueByAnyKey(customer, ['Ten_khach_hang', 'ten_khach_hang']) || '',
    String(customer.rowIndex || customer['rowIndex'] || 0)
  ].join('|');

  const hue = hashString(key) % 360;
  return `hsl(${hue} 72% 52%)`;
}

function getCustomerMarkerIcon(customer, label) {
  const baseColor = isPlannedTodayPending(customer) ? '#fd8b13' : getCustomerMarkerColor(customer);
  const priorityRank = getMapPriorityRank(customer);
  const markerText = priorityRank
    ? String(priorityRank)
    : String(label || 'A').toUpperCase().slice(0, 1);
  const size = markerText.length > 2 ? 26 : 22;
  return L.divIcon({
    className: 'gps-marker-num',
    html: `<span style="background:${baseColor}; color: white; display:inline-flex; width:${size}px; height:${size}px; border-radius:50%; align-items:center; justify-content:center; border:2px solid rgba(255,255,255,0.9); box-shadow:0 4px 12px rgba(0,0,0,0.25); font-weight:700; font-size:${markerText.length > 2 ? 9 : 10}px;">${markerText}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function isPlannedTodayPending(customer) {
  const planValue = String(customer.kehoachngay || customer['kehoachngay'] || customer.KehoachNgay || customer['KehoachNgay'] || '').trim();
  if (!planValue) return false;
  const planDate = new Date(planValue.includes('/') ? planValue.split('/').reverse().join('-') : planValue);
  const today = new Date();
  const sameDay = !Number.isNaN(planDate.getTime()) && planDate.getFullYear() === today.getFullYear() && planDate.getMonth() === today.getMonth() && planDate.getDate() === today.getDate();
  const checkedToday = String(customer.Check_Time || customer['Check_Time'] || '').trim();
  const checkedDate = checkedToday ? new Date(checkedToday.includes('/') ? checkedToday.split('/').reverse().join('-') : checkedToday) : null;
  const alreadyCheckedToday = checkedDate && !Number.isNaN(checkedDate.getTime()) && checkedDate.getFullYear() === today.getFullYear() && checkedDate.getMonth() === today.getMonth() && checkedDate.getDate() === today.getDate();
  return sameDay && !alreadyCheckedToday;
}

function getCustomerMarkerKey(customer) {
  const soHd = getObjectValueByAnyKey(customer, ['so_hd', 'SO_HD', 'So_HD']) || 'unknown';
  const name = getObjectValueByAnyKey(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'customer';
  return `${String(soHd)}-${String(name)}`.replace(/\s+/g, '_');
}

function buildCustomerPopupHtml(customer) {
  const rowIndex = Number(customer.rowIndex || customer['rowIndex'] || 0) || 0;
  const soHd = getObjectValueByAnyKey(customer, ['so_hd', 'SO_HD', 'So_HD']) || '---';
  const name = getObjectValueByAnyKey(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'Khách hàng';
  const diaChi = [
    getObjectValueByAnyKey(customer, ['WARD_HO_KHAU', 'ward_ho_khau', 'WARD_TAM_TRU', 'ward_tam_tru']),
    getObjectValueByAnyKey(customer, ['WARD_TAM_TRU', 'ward_tam_tru'])
  ].filter(Boolean).join(' • ') || 'Chưa có địa chỉ';
  const apNew = getObjectValueByAnyKey(customer, ['WARD_HO_KHAU_AP_NEW', 'ward_ho_khau_ap_new']) || '';
  const apOld = getObjectValueByAnyKey(customer, ['WARD_HO_KHAU_AP_OLD', 'ward_ho_khau_ap_old']) || '';
  const note = getObjectValueByAnyKey(customer, ['Ghi_chu', 'ghi_chu']) || '';
  const noteHtml = note ? `<div class="mb-2"><strong>Ghi chú:</strong> ${escapeHtml(note)}</div>` : '';
  const appointmentRaw = getObjectValueByAnyKey(customer, ['Ngay_hen', 'ngay_hen', 'NgayHen']) || '';
  const appointmentBadgeHtml = appointmentRaw
    ? `<div class="mb-1"><strong>Hẹn:</strong> <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">📆 ${escapeHtml(appointmentRaw)}</span></div>`
    : '';
  const distance = getCustomerDistanceText(customer);
  const provinceStatus = getCustomerProvinceLocationStatus(customer);
  const tamTruStatus = getCustomerTamTruStatus(customer);
  const provinceBadgeHtml = provinceStatus ? `<div class="mb-1"><strong>Vùng:</strong> <span class="badge ${provinceStatus.isInProvince ? 'bg-success-subtle text-success-emphasis' : 'bg-warning-subtle text-warning-emphasis'}">${provinceStatus.label}</span> <span class="text-muted small">(${provinceStatus.provinceCode} / ${provinceStatus.shopCode})</span></div>` : '';
  const tamTruBadgeHtml = tamTruStatus ? `<div class="mb-1"><strong>Tạm Trú:</strong> <span class="badge" style="background-color:#f3e8ff;color:#6d28d9;border:1px solid #d8b4fe;">${tamTruStatus.label}</span></div>` : '';
  const apLines = [
    apNew ? `<div class="mb-1"><strong>Ấp New:</strong> ${escapeHtml(apNew)}</div>` : '',
    apOld ? `<div class="mb-1"><strong>Ấp Old:</strong> ${escapeHtml(apOld)}</div>` : ''
  ].filter(Boolean).join('');
  const priorityRank = getMapPriorityRank(customer);
  const priorityRankHtml = priorityRank ? `<span class="badge bg-primary me-1">#${priorityRank}</span>` : '';

  return `
    <div style="min-width:230px; max-width:280px; position:relative; padding-top:4px; font-size:12px;">
      <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px; margin-bottom:6px;">
        <div class="fw-bold text-primary" style="font-size:14px; line-height:1.3; flex:1; min-width:0;">${priorityRankHtml}${escapeHtml(name)}</div>
        <div style="font-size:11px; color:#0d6efd; white-space:nowrap;">📍 ${escapeHtml(distance)}</div>
      </div>

      <div style="display:flex; flex-wrap:wrap; gap:5px; margin-bottom:6px;">
        ${mapCaseBadgeHtml(customer) || ''}
        ${provinceBadgeHtml || ''}
        ${tamTruBadgeHtml || ''}
      </div>

      ${noteHtml}
      <div class="mb-1"><strong>HĐ:</strong> ${escapeHtml(soHd)}</div>
      ${appointmentBadgeHtml}
      <div class="mb-1"><strong>Địa chỉ:</strong> ${escapeHtml(diaChi)}</div>
      ${apLines ? `<div class="mb-2">${apLines}</div>` : ''}
      <div class="d-flex flex-wrap gap-2 justify-content-center mt-2">
        <button type="button" class="btn btn-sm btn-outline-info" onclick="window.setMapCustomerPlanToday(${rowIndex})">📅 Kế hoạch</button>
        ${buildMapCallButton(customer, 'btn btn-sm btn-outline-success')}
        <button type="button" class="btn btn-sm btn-success" onclick="window.doMapCustomerCheckGps(${rowIndex})">📍 Check</button>
        <button type="button" class="btn btn-sm btn-warning text-white" onclick="window.doMapCustomerCheckAo(${rowIndex})">🛡️ Ảo</button>
        <button type="button" class="btn btn-sm btn-primary" onclick="window.openCustomerDirections(${rowIndex})">🧭 Đường</button>
      </div>
    </div>
  `;
}

function getMapGroupMarkerIcon(customers, label) {
  const list = Array.isArray(customers) ? customers : [];
  if (list.length === 1) return getCustomerMarkerIcon(list[0], label);

  const hasPlanToday = list.some(isPlannedTodayPending);
  const baseColor = hasPlanToday ? '#fd8b13' : getCustomerMarkerColor(list[0]);
  const countText = String(list.length);
  const size = countText.length > 1 ? 30 : 26;
  return L.divIcon({
    className: 'gps-marker-num',
    html: `<span style="background:${baseColor}; color:white; display:inline-flex; width:${size}px; height:${size}px; border-radius:50%; align-items:center; justify-content:center; border:2px solid rgba(255,255,255,0.95); box-shadow:0 4px 14px rgba(0,0,0,0.3); font-weight:700; font-size:${countText.length > 1 ? 9 : 11}px;">${countText}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function buildMapGroupPopupHtml(items) {
  const groupItems = Array.isArray(items) ? items : [];
  const firstCustomer = groupItems.length ? groupItems[0].customer : {};
  const addressLabel = getObjectValueByAnyKey(firstCustomer, [
    'WARD_HO_KHAU_AP_NEW', 'WARD_HO_KHAU_AP_OLD', 'WARD_HO_KHAU', 'WARD_TAM_TRU'
  ]) || 'Cùng vị trí GPS';

  const rowsHtml = groupItems.map(({ customer, entry }) => {
    const rowIndex = Number(customer.rowIndex || customer['rowIndex'] || 0) || 0;
    const soHd = getObjectValueByAnyKey(customer, ['so_hd', 'SO_HD', 'So_HD']) || '---';
    const name = getObjectValueByAnyKey(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'Khách hàng';
    const note = getObjectValueByAnyKey(customer, ['Ghi_chu', 'ghi_chu']) || '';
    const appointmentRaw = getObjectValueByAnyKey(customer, ['Ngay_hen', 'ngay_hen', 'NgayHen']) || '';
    const distanceText = entry && entry.distanceKm !== null && entry.distanceKm !== undefined
      ? `${entry.distanceKm.toFixed(1)} km`
      : getCustomerDistanceText(customer);
    const noteHtml = note ? `<div class="small text-muted">Ghi chú: ${escapeHtml(note)}</div>` : '';
    const priorityRank = getMapPriorityRank(customer);
    const priorityRankHtml = priorityRank ? `<span class="badge bg-primary me-1">#${priorityRank}</span>` : '';

    return `
      <div style="padding:8px 0; border-top:1px solid #e9ecef;">
        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
          <div class="fw-bold text-primary" style="font-size:13px; line-height:1.3; min-width:0;">${priorityRankHtml}${escapeHtml(name)}</div>
          <div style="font-size:11px; color:#0d6efd; white-space:nowrap;">📍 ${escapeHtml(distanceText)}</div>
        </div>
        <div class="small text-muted">HĐ: ${escapeHtml(soHd)}</div>
        ${appointmentRaw ? `<div class="small text-warning-emphasis fw-bold">📆 Hẹn: ${escapeHtml(appointmentRaw)}</div>` : ''}
        ${noteHtml}
        <div class="d-flex flex-wrap gap-1 mt-1">
          <button type="button" class="btn btn-sm btn-outline-info" onclick="window.setMapCustomerPlanToday(${rowIndex})">📅</button>
          ${buildMapCallButton(customer, 'btn btn-sm btn-outline-success')}
          <button type="button" class="btn btn-sm btn-success" onclick="window.doMapCustomerCheckGps(${rowIndex})">📍 Check</button>
          <button type="button" class="btn btn-sm btn-warning text-white" onclick="window.doMapCustomerCheckAo(${rowIndex})">🛡️ Ảo</button>
          <button type="button" class="btn btn-sm btn-primary" onclick="window.openCustomerDirections(${rowIndex})">🧭</button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div style="min-width:270px; max-width:320px; font-size:12px; padding-top:2px;">
      <div class="fw-bold" style="font-size:14px;">${groupItems.length} khách tại cùng vị trí</div>
      <div class="small text-muted mb-1">${escapeHtml(addressLabel)}</div>
      <div style="max-height:330px; overflow-y:auto; padding-right:2px;">${rowsHtml}</div>
    </div>
  `;
}

function focusCustomerGps(rowIndex, gpsKey) {
  const customer = (window.mapState.filteredData || []).find((item) => Number(item.rowIndex || item['rowIndex'] || 0) === Number(rowIndex));
  if (!customer) return;

  const rawValue = getObjectValueByAnyKey(customer, [gpsKey, gpsKey.toLowerCase(), gpsKey.replace(/_/g, ''), gpsKey.replace(/_/g, '').toLowerCase()]);
  const coords = parseGpsCoord(rawValue);
  if (!coords) {
    showToast('GPS này không hợp lệ để hiển thị.', 'danger');
    return;
  }

  if (window.mapState.map) {
    window.mapState.map.setView([coords.lat, coords.lng], 16);
    const key = getCustomerMarkerKey(customer);
    const marker = window.mapState.markerRegistry[`${key}-${gpsKey}`] || window.mapState.markerRegistry[key];
    if (marker) marker.openPopup();
  }
}

function buildMapCallButton(customer, className) {
  const phone = String(getObjectValueByAnyKey(customer, ['sdt', 'SDT', 'So_dien_thoai']) || '').replace(/[^\d+]/g, '');
  if (!phone) return '';
  return `<a href="tel:${phone}" class="${className}" onclick="event.stopPropagation()">📞 Gọi</a>`;
}

function openCustomerDirections(rowIndex) {
  const customer = (window.mapState.filteredData || []).find((item) => Number(item.rowIndex || item['rowIndex'] || 0) === Number(rowIndex));
  if (!customer) return;
  const coords = parseGpsCoord(getPreferredGpsValue(customer));
  if (!coords) {
    showToast('Khách hàng chưa có GPS để chỉ đường.', 'danger');
    return;
  }

  const lat = coords.lat;
  const lng = coords.lng;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  window.open(url, '_blank');
}

function parseMapDeadlineDays(value) {
  if (value === null || value === undefined || value === '') return null;

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) return numeric;

  const text = String(value).trim().toLowerCase().replace(/,/g, '.');
  if (!text) return null;

  const monthMatch = text.match(/(\d+(?:\.\d+)?)\s*(tháng|thang|month|months)/i);
  if (monthMatch) return Number(monthMatch[1]) * 30;

  const yearMatch = text.match(/(\d+(?:\.\d+)?)\s*(năm|nam|year|years)/i);
  if (yearMatch) return Number(yearMatch[1]) * 365;

  const directNumber = Number(text.replace(/[^\d.\-]/g, ''));
  return Number.isFinite(directNumber) ? directNumber : null;
}

function matchesMapDeadlineFilter(customer, filterValue) {
  if (!filterValue || filterValue === 'all') return true;

  const values = [
    customer.Ngay_qua_han,
    customer['Ngay_qua_han'],
    customer.Ngay_het_han,
    customer['Ngay_het_han'],
    customer.ngay_qua_han,
    customer['ngay_qua_han'],
    customer.deadline_days,
    customer['deadline_days'],
    customer.han,
    customer['han']
  ];

  const daysValue = values.map((entry) => parseMapDeadlineDays(entry)).find((entry) => entry !== null && Number.isFinite(entry));
  if (daysValue === undefined || daysValue === null) return false;

  if (filterValue === 'duoi_4_thang') return daysValue <= 120;
  if (filterValue === 'duoi_7_thang') return daysValue <= 210;
  if (filterValue === 'duoi_1_nam') return daysValue <= 365;
  return true;
}

function sortCustomersByDistance(customers) {
  if (!window.mapState.myLocation || !Array.isArray(customers)) return customers;

  const origin = window.mapState.myLocation;
  return customers
    .map((customer, index) => {
      const gps = parseGpsCoord(getPreferredGpsValue(customer));
      const distance = gps
        ? haversineKm(origin.lat, origin.lng, gps.lat, gps.lng)
        : Number.MAX_SAFE_INTEGER;
      return { customer, index, distance };
    })
    .sort((a, b) => {
      if (a.distance === b.distance) return a.index - b.index;
      return a.distance - b.distance;
    })
    .map((item) => item.customer);
}

function renderMapLoadMoreControl(totalCount) {
  const listNode = document.getElementById('sidebarCustomerList');
  if (!listNode) return;

  let controls = document.getElementById('mapLoadMoreControls');
  if (!controls) {
    controls = document.createElement('div');
    controls.id = 'mapLoadMoreControls';
    controls.className = 'mt-2';
    listNode.appendChild(controls);
  }

  const visibleCount = Number(window.mapState.mapVisibleCount || 20);
  const remaining = Math.max(0, totalCount - visibleCount);
  if (remaining <= 0) {
    controls.innerHTML = '';
    return;
  }

  controls.innerHTML = `
    <button type="button" class="btn btn-sm btn-primary w-100" onclick="window.mapState.mapVisibleCount = Math.min((window.mapState.mapVisibleCount || 20) + 20, window.mapState.filteredData.length); filterAndRenderMap();">
      Xem thêm ${Math.min(20, remaining)} khách
    </button>
  `;
}

function syncMapDailyPlanButtonState() {
  const checkbox = document.getElementById('mapKehoachFilterToggle');
  const button = document.getElementById('mapDailyPlanActionBtn');
  const enabled = !!(checkbox && checkbox.checked);

  if (button) {
    button.classList.toggle('btn-warning', enabled);
    button.classList.toggle('btn-outline-warning', !enabled);
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Bỏ lọc kế hoạch ngày hôm nay' : 'Lọc kế hoạch ngày hôm nay';
    const label = button.querySelector('.map-action-label');
    if (label) {
      label.textContent = enabled ? '📅 Kế hoạch ngày: BẬT' : '📅 Kế hoạch ngày';
    }
  }
}

function toggleMapDailyPlanFilter(forceState) {
  const checkbox = document.getElementById('mapKehoachFilterToggle');
  if (!checkbox) return;

  const nextState = typeof forceState === 'boolean' ? forceState : !checkbox.checked;
  checkbox.checked = nextState;
  syncMapDailyPlanButtonState();

  const checkState = document.getElementById('mapCheckState');
  if (checkState && !nextState && checkState.value === 'chua_check') {
    checkState.value = 'chua_check';
  }

  filterAndRenderMap();
  showToast(nextState ? 'Đã bật lọc kế hoạch ngày hôm nay.' : 'Đã tắt lọc kế hoạch ngày.', 'info');
}

function getMapPriorityCategoryValue(rawValue, mapping, fallback = 0) {
  if (!rawValue) return fallback;
  return mapping[String(rawValue).trim()] ?? fallback;
}

function normalizeMapPlaceText(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function getMapLocationPriority(customer) {
  const pTam = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']));
  const pHo = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau']));
  const pShop = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['PROVINCE_SHOP', 'Tinh_Shop']));
  let sameProvince = !!(pShop && (pTam === pShop || pHo === pShop));
  if (!sameProvince) {
    const legacy = getCustomerProvinceLocationStatus(customer);
    if (legacy && legacy.isInProvince) sameProvince = true;
  }
  const wardTam = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['WARD_TAM_TRU']));
  const wardHo = normalizeMapPlaceText(getObjectValueByAnyKey(customer, ['WARD_HO_KHAU']));
  let sameTamTru = false;
  if (wardTam && wardHo && wardTam === wardHo) sameTamTru = true;
  else if (pTam && pHo) sameTamTru = pTam === pHo;
  return { sameProvince, sameTamTru };
}

function normalizeMapVehicleStatus(value) {
  const v = String(value == null ? '' : value).trim();
  if (!v) return '';
  if (v.indexOf('thấy xe ở nhà') !== -1 || v.indexOf('xác nhận thấy xe') !== -1) return 'Thấy xe ở nhà';
  if (v.indexOf('công an') !== -1) return 'Bị công an giữ xe';
  if (v.indexOf('Đã bán xe') !== -1) return 'Đã bán xe';
  if (v.indexOf('Mất xe') !== -1 || v.indexOf('Không thấy xe') !== -1) return 'Mất xe';
  if (v.indexOf('Còn xe') !== -1 || v.indexOf('Xe đang ở nhà') !== -1) return 'Còn xe';
  if (v.indexOf('Chưa biết') !== -1 || v.indexOf('Chưa kiểm tra') !== -1) return 'Chưa biết';
  return v;
}

var MAP_VEHICLE_PRIORITY_SCORES = {
  'Đã bán xe': -25,
  'Mất xe': -12,
  'Chưa biết': 0,
  'Bị công an giữ xe': 0,
  'Còn xe': 10,
  'Thấy xe ở nhà': 50
};

function getMapInteractionBonus(customer) {
  const timNha = String(getObjectValueByAnyKey(customer, ['Trang_thai_tim_nha', 'trang_thai_tim_nha']) || '').trim();
  const hd = String(getObjectValueByAnyKey(customer, ['Trang_thai_hd', 'trang_thai_hd']) || '').trim();
  const doKho = String(getObjectValueByAnyKey(customer, ['Muc_do_kho', 'muc_do_kho']) || '').trim();
  const xeStatus = normalizeMapVehicleStatus(getObjectValueByAnyKey(customer, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe']));
  const hasAbility = ['Có khả năng', 'Hẹn Thanh Toán', 'Nhiều khả năng(Hẹn)'].indexOf(hd) !== -1;
  const cooperative = ['Dễ làm việc', 'Trung lập'].indexOf(doKho) !== -1;
  const loc = getMapLocationPriority(customer);
  let bonus = 0;
  if (loc.sameProvince) bonus += 6;
  if (loc.sameTamTru) bonus += 4;
  if (timNha === 'Gặp khách hàng' && hasAbility) bonus += 8;
  if (timNha === 'Gặp người thân' && cooperative && hasAbility) bonus += 6;
  if (xeStatus && MAP_VEHICLE_PRIORITY_SCORES.hasOwnProperty(xeStatus)) bonus += MAP_VEHICLE_PRIORITY_SCORES[xeStatus];
  return bonus;
}

function getMapCustomerPriorityScore(customer) {
  if (window.F88Priority && typeof window.F88Priority.evaluate === 'function') {
    return window.F88Priority.evaluate(customer, window.mapState.priorityScoreContext || {}).score;
  }
  const timNha = String(getObjectValueByAnyKey(customer, ['Trang_thai_tim_nha', 'trang_thai_tim_nha']) || '').trim();
  const hd = String(getObjectValueByAnyKey(customer, ['Trang_thai_hd', 'trang_thai_hd']) || '').trim();
  const doKho = String(getObjectValueByAnyKey(customer, ['Muc_do_kho', 'muc_do_kho']) || '').trim();

  const timNhaScore = getMapPriorityCategoryValue(timNha, {
    'Chưa tìm': 0,
    'Bỏ địa phương': 1,
    'Đã tới Ấp': 2,
    'Có người biết': 3,
    'Gặp người thân': 4,
    'Gặp khách hàng': 5
  }, 0);

  const hdScore = getMapPriorityCategoryValue(hd, {
    'Ăn Giựt': 0,
    'Mất khả năng TT': 1,
    'Không liên lạc được/Né tránh': 1,
    'Đang kẹt tiền': 2,
    'Có khả năng': 3,
    'Hẹn Thanh Toán': 4,
    'Nhiều khả năng(Hẹn)': 5
  }, 0);

  const doKhoScore = getMapPriorityCategoryValue(doKho, {
    'Bạo lực': 0,
    'Không hợp tác': 1,
    'Khó Tính': 2,
    'Trung lập': 3,
    'Dễ làm việc': 4
  }, 0);

  return hdScore * 4 + timNhaScore * 3 + doKhoScore * 2 + getMapInteractionBonus(customer) + getMapPriorityExtraScore(customer);
}

function getMapPriorityExtraScore(customer) {
  let score = 0;
  const noteCase = String(getObjectValueByAnyKey(customer, ['Note_case', 'Note case']) || '').trim();
  if (noteCase === 'Paid/ptp tháng trước') score += 8;
  else if (noteCase === 'B3 New') score += 4;
  else if (noteCase === 'Thuyên chuyển') score += 2;
  const bucket = String(getObjectValueByAnyKey(customer, ['Bucket_hien_tai', 'Bucket_phan_bo (2)', 'Bucket_goc', 'Bucket_phan_bo', 'Bucket']) || '').trim().toUpperCase();
  if (bucket === 'B3') score += 4;
  else if (bucket === 'B4') score -= 3;
  else if (bucket === 'B5') score -= 6;
  const dueDays = Number(String(getObjectValueByAnyKey(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust']) || '').replace(/[^\d.-]/g, '')) || 0;
  if (dueDays > 0 && dueDays <= 120) score += 2;
  else if (dueDays > 120 && dueDays <= 150) score += 1;
  const debtRaw = getObjectValueByAnyKey(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no']);
  const recRaw = getObjectValueByAnyKey(customer, ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)']);
  const hasDebtData = String(debtRaw == null ? '' : debtRaw).trim() !== '';
  const hasRecoveryData = String(recRaw == null ? '' : recRaw).trim() !== '';
  const debt = hasDebtData ? (Number(String(debtRaw).replace(/[^\d.-]/g, '')) || 0) : 0;
  const rec = hasRecoveryData ? (Number(String(recRaw).replace(/[^\d.-]/g, '')) || 0) : 0;
  const ratio = (hasDebtData && hasRecoveryData && (debt + rec) > 0) ? rec / (debt + rec) : null;
  const ppRaw = getObjectValueByAnyKey(customer, ['So_ky_da_dong']);
  const paidPeriods = ppRaw === '' ? null : (Number(ppRaw) || 0);
  const low = paidPeriods !== null && paidPeriods <= 2;
  if (low) {
    if (ratio === null) score -= 15;
    else if (ratio < 0.2) score -= 25;
    else if (ratio >= 0.4) score -= 8;
    else score -= 15;
  } else if (ratio !== null && debt > 0 && ratio >= 0.4) {
    score += 3;
  }
  return score;
}

function normalizeMapMatchText(value) {
  return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, ' ');
}

function applyMapPaymentPeriods() {
  const data = window.mapState.paymentPeriodsData;
  const rows = window.mapState.allData;
  if (!data || !Array.isArray(rows)) return;
  const byContract = data.byContract || {};
  const byCif = data.byCif || {};
  const byName = data.byName || {};
  rows.forEach((customer) => {
    delete customer.So_ky_da_dong;
    const contract = String(getObjectValueByAnyKey(customer, ['so_hd', 'sohd']) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cif = String(getObjectValueByAnyKey(customer, ['CIF_CODE', 'CIF', 'Ma_CIF']) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const name = normalizeMapMatchText(getObjectValueByAnyKey(customer, ['Ten_khach_hang']));
    let count = null;
    if (contract && byContract[contract] !== undefined) count = byContract[contract];
    else if (cif && byCif[cif] !== undefined) count = byCif[cif];
    else if (name && byName[name] !== undefined) count = byName[name];
    // Thiếu dữ liệu kỳ đã đóng thì bỏ qua quy tắc ưu tiên đó, không mặc định 0.
    if (count !== null) customer.So_ky_da_dong = count;
  });
}

function loadMapPaymentPeriods() {
  if (!window.F88_API || typeof window.F88_API.fetch !== 'function') return;
  window.F88_API.fetch('paymentPeriods').then((result) => {
    if (result && result.success !== false && result.byContract) {
      window.mapState.paymentPeriodsData = result;
      applyMapPaymentPeriods();
      filterAndRenderMap();
    }
  }).catch((error) => console.warn('Không tải được số kỳ đã đóng cho map:', error));
}

function hasMapPriorityClassification(customer) {
  const hd = String(getObjectValueByAnyKey(customer, ['Trang_thai_hd', 'trang_thai_hd']) || '').trim();
  if (hd === 'Đã tất toán') return false;
  // Khách chưa phân loại vẫn vào ưu tiên (có thể xếp trên khách bị trừ điểm).
  return true;
}

// ── Tiêu chí case trên bản đồ (dùng chung F88Priority.criteria với trang ưu tiên/nhiệm vụ) ──
function mapCaseEngine() {
  const shared = window.F88Priority;
  return shared && typeof shared.caseScore === 'function' ? shared : null;
}

function mapCriteria() {
  const shared = window.F88Priority;
  return (shared && shared.criteria) || { ignoreDue: false, minScore: 0, sameWardOnly: false };
}

function setMapCriteria(patch) {
  const shared = window.F88Priority;
  if (shared && typeof shared.setCriteria === 'function') return shared.setCriteria(patch);
  return mapCriteria();
}

// Chấm 1 lần mỗi khách cho cả lượt sắp + hiển thị (danh sách có thể vài nghìn dòng).
function buildMapCaseScores(rows) {
  const engine = mapCaseEngine();
  const out = new Map();
  if (!engine) return out;
  const opts = { ignoreDue: !!mapCriteria().ignoreDue };
  rows.forEach((customer) => out.set(customer, engine.caseScore(customer, opts)));
  return out;
}

function getMapCaseScore(customer) {
  const scores = window.mapState.caseScores;
  if (!scores || typeof scores.get !== 'function') return null;
  return scores.get(customer) || null;
}

// Sắp theo điểm case + áp các tiêu chí chung (điểm tối thiểu, bỏ ngày tới hạn, chỉ 1 ấp).
function applyMapCaseRanking(rows) {
  const engine = mapCaseEngine();
  if (!engine) {
    setMapCriteriaNote('⚠️ Không tìm thấy bộ chấm case trong <code>api.js</code> — bấm <b>Ctrl+F5</b> để nạp bản mới.');
    return rows;
  }
  const criteria = mapCriteria();
  window.mapState.caseScores = buildMapCaseScores(rows);
  const scored = rows.map((customer) => ({ customer, info: window.mapState.caseScores.get(customer) }));
  scored.sort((a, b) => {
    const sa = a.info ? a.info.score : -999;
    const sb = b.info ? b.info.score : -999;
    if (sb !== sa) return sb - sa;
    const debtA = a.info ? (a.info.debt || 0) : 0;
    const debtB = b.info ? (b.info.debt || 0) : 0;
    if (debtB !== debtA) return debtB - debtA;
    return String(a.customer.Ten_khach_hang || '').localeCompare(String(b.customer.Ten_khach_hang || ''), 'vi');
  });

  const minScore = Number(criteria.minScore) || 0;
  let list = minScore > 0 ? scored.filter((item) => item.info && item.info.score >= minScore) : scored;
  if (criteria.sameWardOnly && list.length) {
    const anchorItem = list.filter((item) => engine.wardOf(item.customer).hasAp)[0] || null;
    if (anchorItem) {
      const anchor = engine.wardOf(anchorItem.customer);
      window.mapState.caseAnchor = anchor.fullLabel;
      list = list.filter((item) => engine.sameWard(anchorItem.customer, item.customer));
    } else {
      window.mapState.caseAnchor = '';
    }
  }

  const kept = list.map((item) => item.customer);
  kept.forEach((customer, index) => {
    const rowIndex = customer.rowIndex || customer['rowIndex'];
    if (rowIndex !== undefined && rowIndex !== null) window.mapState.priorityRanks[String(rowIndex)] = index + 1;
  });

  let very = 0;
  let good = 0;
  list.forEach((item) => {
    if (!item.info) return;
    if (item.info.tierKey === 'very') very++;
    else if (item.info.tierKey === 'good') good++;
  });
  let note = '💼 <b>Theo tình trạng case</b> (chỉ dữ liệu tab kỳ – không tính phân loại dropdown, lượt check, hẹn). 🟢 '
    + very + ' • 🟡 ' + good + ' • ' + kept.length + '/' + rows.length + ' khách';
  if (criteria.ignoreDue) note += ' • 🗓 không phân biệt ngày tới hạn';
  if (minScore > 0) note += ' • điểm case ≥ ' + minScore;
  if (criteria.sameWardOnly) {
    note += window.mapState.caseAnchor
      ? (' • 🏘 chỉ ấp <b>' + escapeHtml(window.mapState.caseAnchor) + '</b>')
      : ' • ⚠️ Chưa xác định được ấp mốc (thiếu cột ấp) nên chưa lọc được cùng ấp';
  }
  setMapCriteriaNote(note);
  return kept;
}

function mapCaseBadgeHtml(customer) {
  const info = getMapCaseScore(customer);
  if (!info) return '';
  return `<span class="badge border ${info.tierCls}" title="Điểm case theo hồ sơ kỳ${info.ignoreDue ? ' (không tính ngày tới hạn)' : ''}">💼 ${info.score}</span>`;
}

function setMapCriteriaNote(html) {
  const el = document.getElementById('mapCriteriaNote');
  if (el) el.innerHTML = html || '';
}

function syncMapCaseControls(active) {
  const criteria = mapCriteria();
  const minSel = document.getElementById('mapCaseMinScore');
  if (minSel) {
    minSel.classList.toggle('d-none', !active);
    minSel.value = String(Number(criteria.minScore) || 0);
  }
  const buttons = [
    ['mapCaseDueBtn', !!criteria.ignoreDue, '🗓', ' Bỏ ngày tới hạn',
      criteria.ignoreDue ? 'Đang bỏ hạng tử ⏳ quá hạn khỏi điểm case' : 'Không phân biệt ngày tới hạn (bỏ ⏳ quá hạn khỏi điểm case)'],
    ['mapCaseWardBtn', !!criteria.sameWardOnly, '🏘', ' Cùng ấp',
      criteria.sameWardOnly ? 'Đang giới hạn vào 1 ấp — bấm để hiện lại tất cả ấp' : 'Chỉ hiện khách cùng ấp với khách điểm case cao nhất']
  ];
  buttons.forEach(([id, on, icon, label, title]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.toggle('d-none', !active);
    btn.classList.toggle('btn-danger', on);
    btn.classList.toggle('text-white', on);
    btn.classList.toggle('fw-bold', on);
    btn.classList.toggle('btn-outline-secondary', !on);
    btn.setAttribute('aria-pressed', String(on));
    btn.title = title;
    btn.textContent = icon + label + (on ? ' ✓' : '');
  });
}

function toggleMapCaseIgnoreDue() {
  const next = !mapCriteria().ignoreDue;
  setMapCriteria({ ignoreDue: next });
  filterAndRenderMap();
  showToast(next ? 'Đang xếp case mà không cần biết nợ tới hạn hay chưa.' : 'Điểm case có tính ngày tới hạn.', 'info');
}

function toggleMapCaseSameWard() {
  const next = !mapCriteria().sameWardOnly;
  setMapCriteria({ sameWardOnly: next });
  window.mapState.mapVisibleCount = 20;
  filterAndRenderMap();
  showToast(next ? 'Đang giới hạn vào 1 ấp (ấp của khách điểm case cao nhất).' : 'Đã hiện lại khách ở mọi ấp.', 'info');
}

function changeMapCaseMinScore(value) {
  setMapCriteria({ minScore: Number(value) || 0 });
  filterAndRenderMap();
}

function getMapPriorityRank(customer) {
  const rowIndex = customer && (customer.rowIndex || customer['rowIndex']);
  if (rowIndex === undefined || rowIndex === null) return 0;
  return Number((window.mapState.priorityRanks || {})[String(rowIndex)] || 0);
}

function syncMapPriorityButtonState() {
  const checkbox = document.getElementById('mapPriorityFilterToggle');
  const button = document.getElementById('mapPriorityActionBtn');
  const enabled = !!(checkbox && checkbox.checked);

  if (button) {
    button.classList.toggle('btn-primary', enabled);
    button.classList.toggle('btn-outline-primary', !enabled);
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Bỏ lọc ưu tiên khách đã phân loại' : 'Lọc ưu tiên khách đã phân loại';
    const label = button.querySelector('.map-action-label');
    if (label) {
      label.textContent = enabled ? '⭐ Ưu tiên: BẬT' : '⭐ Ưu tiên';
    }
  }
}

function toggleMapPriorityFilter(forceState) {
  const checkbox = document.getElementById('mapPriorityFilterToggle');
  if (!checkbox) return;

  const nextState = typeof forceState === 'boolean' ? forceState : !checkbox.checked;
  checkbox.checked = nextState;
  syncMapPriorityButtonState();
  if (nextState) {
    const checkState = document.getElementById('mapCheckState');
    if (checkState && checkState.value === 'chua_check') {
      checkState.value = 'tat_ca';
    }
    if (!window.mapState.myLocation) {
      locateMyPosition();
    }
  }
  window.mapState.mapVisibleCount = 20;
  filterAndRenderMap();
  showToast(nextState ? 'Đã bật lọc ưu tiên khách đã phân loại.' : 'Đã tắt lọc ưu tiên.', 'info');
}

function getMapCustomerMonthlyCheckCount(customer) {
  if (!customer) return 0;
  const raw = customer.So_lan_check ?? customer['So_lan_check'] ?? customer.solancheck ?? customer['solancheck'] ?? 0;
  let count = Math.max(0, Math.floor(Number(raw) || 0));
  if (count === 0) {
    const gps = String(getObjectValueByAnyKey(customer, ['Check_GPS']) || '').trim();
    const ao = String(getObjectValueByAnyKey(customer, ['Check_Ao']) || '').trim();
    if (gps || ao) count = 1;
  }
  return count;
}

function computeMapTargetStats(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const totalCustomers = list.length;
  let checkedCustomers = 0;
  let totalChecks = 0;
  list.forEach((customer) => {
    const count = getMapCustomerMonthlyCheckCount(customer);
    if (count > 0) checkedCustomers += 1;
    totalChecks += Math.min(count, 2);
  });
  const coverageTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 0.95) : 0;
  const spinTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 1.5) : 0;
  return {
    totalCustomers,
    checkedCustomers,
    totalChecks,
    coverageTarget,
    coverageNeeded: Math.max(0, coverageTarget - checkedCustomers),
    spinTarget,
    spinNeeded: Math.max(0, spinTarget - totalChecks)
  };
}

var MAP_COVERAGE_PRIORITY_DEADLINE_DAY = 20;

function getMapCoveragePhaseInfo(monthKey) {
  const normalized = normalizeMonthKey(monthKey || '');
  const match = normalized.match(/^(\d{2})(\d{4})$/);
  if (!match) return { beforeDeadline: false };
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (!month || month < 1 || month > 12) return { beforeDeadline: false };
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0);
  if (today > monthEnd) return { beforeDeadline: false };
  if (today < monthStart) return { beforeDeadline: true };
  return { beforeDeadline: today.getDate() < MAP_COVERAGE_PRIORITY_DEADLINE_DAY };
}

function syncMapTargetButtonState() {
  const checkbox = document.getElementById('mapTargetFilterToggle');
  const button = document.getElementById('mapTargetActionBtn');
  const enabled = !!(checkbox && checkbox.checked);

  if (button) {
    button.classList.toggle('btn-success', enabled);
    button.classList.toggle('btn-outline-success', !enabled);
    button.setAttribute('aria-pressed', String(enabled));
    button.title = enabled ? 'Bỏ lọc khách cần check theo chỉ tiêu' : 'Lọc khách cần check để đạt chỉ tiêu, gần GPS nhất trước';
    const label = button.querySelector('.map-action-label');
    if (label) {
      label.textContent = enabled ? '🎯 Chỉ tiêu: BẬT' : '🎯 Chỉ tiêu';
    }
  }
}

function toggleMapTargetFilter(forceState) {
  const checkbox = document.getElementById('mapTargetFilterToggle');
  if (!checkbox) return;

  const nextState = typeof forceState === 'boolean' ? forceState : !checkbox.checked;
  checkbox.checked = nextState;
  syncMapTargetButtonState();
  if (nextState) {
    const checkState = document.getElementById('mapCheckState');
    if (checkState && checkState.value === 'chua_check') {
      checkState.value = 'tat_ca';
    }
    if (!window.mapState.myLocation) {
      locateMyPosition();
    }
  }
  window.mapState.mapVisibleCount = 20;
  filterAndRenderMap();
  showToast(nextState ? 'Đã bật lọc khách cần check theo chỉ tiêu (gần GPS nhất trước).' : 'Đã tắt lọc chỉ tiêu.', 'info');
}

function hasOpenMapCustomerFocusForBackgroundSync() {
  return Number.isFinite(window.mapState?.focusedCustomerRow) && Number(window.mapState.focusedCustomerRow) > 0;
}

var mapFilterDebounceTimer = null;

function scheduleFilterAndRenderMap() {
  if (mapFilterDebounceTimer) clearTimeout(mapFilterDebounceTimer);
  mapFilterDebounceTimer = setTimeout(function () {
    mapFilterDebounceTimer = null;
    filterAndRenderMap();
  }, 200);
}

function filterAndRenderMap() {
  if (!window.mapState.map || !window.mapState.markersLayer) return;
  if (window.mapState.paymentPeriodsData) applyMapPaymentPeriods();

  const checkState = document.getElementById('mapCheckState')?.value || 'chua_check';
  const gpsType = document.getElementById('mapGpsType')?.value || 'all';
  const doKhoFilter = document.getElementById('mapDoKho')?.value || '';
  const keyword = (document.getElementById('mapSearch')?.value || '').trim().toLowerCase();
  const paymentFilter = document.getElementById('mapThanhToan')?.value || '';
  const deadlineFilter = document.getElementById('mapDeadlineFilter')?.value || '';
  const dailyPlanOnly = !!document.getElementById('mapKehoachFilterToggle')?.checked;
  const priorityOnly = !!document.getElementById('mapPriorityFilterToggle')?.checked;
  const targetOnly = !!document.getElementById('mapTargetFilterToggle')?.checked;
  const targetStats = targetOnly ? computeMapTargetStats(window.mapState.allData || []) : null;
  const targetPhase = targetOnly ? getMapCoveragePhaseInfo(window.mapState.selectedMonth || '') : null;
  if (priorityOnly) {
    const prioStats = computeMapTargetStats(window.mapState.allData || []);
    const prioPhase = getMapCoveragePhaseInfo(window.mapState.selectedMonth || '');
    window.mapState.priorityScoreContext = {
      coverageNeeded: prioStats.coverageNeeded,
      spinNeeded: prioStats.spinNeeded,
      beforeDeadline: !!prioPhase.beforeDeadline
    };
  } else {
    window.mapState.priorityScoreContext = {};
  }

  const filtered = window.mapState.allData.filter((customer) => {
    const checkValue = String(getObjectValueByAnyKey(customer, ['Check_GPS', 'check_gps']) || '').trim();
    const aoValue = String(getObjectValueByAnyKey(customer, ['Check_Ao', 'check_ao']) || '').trim();
    const gpsCandidate = getPreferredGpsValue(customer);
    const gpsCoord = parseGpsCoord(gpsCandidate);

    if (!gpsCoord && !priorityOnly && !targetOnly) return false;

    if (dailyPlanOnly && !isPlannedTodayPending(customer)) return false;
    if (priorityOnly && !hasMapPriorityClassification(customer)) return false;
    if (targetOnly && targetStats) {
      const monthlyCount = getMapCustomerMonthlyCheckCount(customer);
      if (targetPhase && targetPhase.beforeDeadline && targetStats.coverageNeeded > 0) {
        if (monthlyCount !== 0) return false;
      } else {
        const needsForCoverage = targetStats.coverageNeeded > 0 && monthlyCount === 0;
        const needsForSpin = targetStats.spinNeeded > 0 && monthlyCount < 2;
        if (!needsForCoverage && !needsForSpin) return false;
      }
    }

    if (checkState === 'chua_check') {
      if (checkValue !== '' || aoValue !== '') return false;
    }
    if (checkState === 'da_check') {
      if (checkValue === '' && aoValue === '') return false;
    }

    if (gpsType !== 'all') {
      const gpsKeys = gpsType === 'GPS_CHECK_1_5'
        ? ['GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5']
        : [gpsType];

      const found = gpsKeys.some((key) => !!getObjectValueByAnyKey(customer, [key, key.toLowerCase(), key.replace(/_/g, ''), key.replace(/_/g, '').toLowerCase()]));
      if (!found) return false;
    }

    if (doKhoFilter) {
      const doKhoValue = getObjectValueByAnyKey(customer, ['Muc_do_kho', 'muc_do_kho']);
      if (String(doKhoValue).trim().toLowerCase() !== doKhoFilter.trim().toLowerCase()) return false;
    }

    if (paymentFilter) {
      const amount = Number(customer.So_tien_thanh_toan || customer['So_tien_thanh_toan'] || 0);
      const isSettled = String(getObjectValueByAnyKey(customer, ['Trang_thai_hd', 'trang_thai_hd']) || '').trim() === 'Đã tất toán';
      const isPaid = amount >= 500000 || isSettled;
      if (paymentFilter === 'chua_thanh_toan' && isPaid) return false;
      if (paymentFilter === 'da_thanh_toan_tren_500k' && !isPaid) return false;
    }

    if (deadlineFilter && !matchesMapDeadlineFilter(customer, deadlineFilter)) return false;

    if (keyword) {
      const haystack = [
        customer.Ten_khach_hang,
        customer.so_hd,
        customer.sdt,
        customer.SHOPNAME,
        customer['Ten_khach_hang'],
        customer['so_hd'],
        customer['sdt'],
        customer['SHOPNAME']
      ].join(' ').toLowerCase();
      if (haystack.indexOf(keyword) === -1) return false;
    }

    return true;
  });

  let sortedFiltered = sortCustomersByDistance(filtered);
  if (targetOnly) {
    sortedFiltered = sortCustomersByDistance(sortedFiltered);
  }
  window.mapState.priorityRanks = {};
  window.mapState.caseScores = new Map();
  window.mapState.caseAnchor = '';
  let displayFiltered = sortedFiltered;
  if (priorityOnly) {
    const priorityMode = document.getElementById('mapPriorityMode')?.value || 'nearest20';
    syncMapCaseControls(priorityMode === 'case');
    if (priorityMode === 'ranked') {
      displayFiltered = [...sortedFiltered].sort((a, b) => getMapCustomerPriorityScore(b) - getMapCustomerPriorityScore(a));
      displayFiltered.forEach((customer, index) => {
        const rowIndex = customer.rowIndex || customer['rowIndex'];
        if (rowIndex !== undefined && rowIndex !== null) {
          window.mapState.priorityRanks[String(rowIndex)] = index + 1;
        }
      });
    } else if (priorityMode === 'nearest20') {
      displayFiltered = sortedFiltered.slice(0, 20);
    } else if (priorityMode === 'case') {
      displayFiltered = applyMapCaseRanking(sortedFiltered);
    }
    if (priorityMode !== 'case') setMapCriteriaNote('');
  } else {
    syncMapCaseControls(false);
    setMapCriteriaNote('');
  }
  window.mapState.filteredData = displayFiltered;
  let visibleData;
  if (priorityOnly) {
    visibleData = displayFiltered;
  } else {
    const visibleCount = Math.max(20, Number(window.mapState.mapVisibleCount || 20));
    visibleData = displayFiltered.slice(0, Math.min(visibleCount, displayFiltered.length));
  }
  window.mapState.mapVisibleCount = visibleData.length;

  renderMapList(visibleData);
  renderMapLoadMoreControl(displayFiltered.length);

  renderMapMarkers(window.mapState.filteredData, { fromPage: true });
}

function onMapPriorityModeChange() {
  const mode = document.getElementById('mapPriorityMode')?.value || 'nearest20';
  if (mode === 'nearest20' && !window.mapState.myLocation) {
    locateMyPosition();
  }
  filterAndRenderMap();
}

window.onMapPriorityModeChange = onMapPriorityModeChange;

function toggleMapCustomerDetails(panelId) {
  const panel = document.getElementById(panelId);
  if (!panel) return;

  const isHidden = panel.classList.contains('d-none');
  panel.classList.toggle('d-none', !isHidden);

  const card = panel.closest('.customer-item-card');
  const toggle = card?.querySelector('.map-card-toggle');
  if (toggle) {
    toggle.textContent = isHidden ? '▴' : '▾';
  }
}

async function setMapCustomerPlanToday(rowIndex) {
  const currentMonth = window.mapState?.selectedMonth || document.getElementById('mapMonth')?.value || '';
  if (!currentMonth) {
    showToast('Vui lòng chọn kỳ tháng trước khi gán kế hoạch ngày.', 'danger');
    return;
  }

  const todayValue = new Date().toLocaleDateString('vi-VN');
  const payload = {
    rowIndex: Number(rowIndex),
    monthTab: currentMonth,
    data: { kehoachngay: todayValue }
  };

  const applyLocal = () => {
    const customer = (window.mapState?.allData || []).find((item) => Number(item.rowIndex || item['rowIndex'] || 0) === Number(rowIndex));
    if (customer) {
      customer.kehoachngay = todayValue;
      customer['kehoachngay'] = todayValue;
      if (window.mapState?.filteredData) {
        const item = window.mapState.filteredData.find((entry) => Number(entry.rowIndex || entry['rowIndex'] || 0) === Number(rowIndex));
        if (item) {
          item.kehoachngay = todayValue;
          item['kehoachngay'] = todayValue;
        }
      }
    }

    if (typeof window.filterAndRenderMap === 'function') {
      window.filterAndRenderMap();
    }
  };

  try {
    await window.F88_API.post('updateCustomer', payload);
    applyLocal();
    showToast('Đã gán kế hoạch ngày hôm nay.', 'success');
  } catch (error) {
    console.error(error);
    if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
      window.F88Offline.enqueue({ kind: 'updateCustomer', payload });
      applyLocal();
      showToast('Mất mạng: đã lưu kế hoạch trên máy, sẽ đồng bộ sau.', 'warning');
    } else {
      showToast('Không thể cập nhật kế hoạch ngày.', 'danger');
    }
  }
}

function renderMapList(data) {
  const listNode = document.getElementById('sidebarCustomerList');
  if (!listNode) return;

  const pageData = Array.isArray(data) ? data : [];
  listNode.innerHTML = pageData.length ? pageData.map((customer, index) => {
    const gpsEntries = getCustomerGpsEntries(customer);
    const gpsText = gpsEntries.length ? gpsEntries.map((entry) => {
      const distLabel = entry.distanceKm !== null ? ` • ${entry.distanceKm.toFixed(1)} km` : '';
      return `<div class="gps-mini-row" role="button" tabindex="0" onclick="event.stopPropagation(); focusCustomerGps(${customer.rowIndex || customer['rowIndex'] || index + 2}, '${entry.key}')" onkeydown="if(event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); focusCustomerGps(${customer.rowIndex || customer['rowIndex'] || index + 2}, '${entry.key}'); }"><span class="gps-mini-label">${escapeHtml(entry.label)}:</span> <span class="gps-mini-value">${escapeHtml(entry.raw)}</span>${distLabel}</div>`;
    }).join('') : '<div class="text-muted small">Chưa có GPS</div>';

    const name = getObjectValueByAnyKey(customer, ['Ten_khach_hang', 'ten_khach_hang', 'TEN_KHACH_HANG']) || 'Khách hàng';
    const ap = getObjectValueByAnyKey(customer, ['WARD_HO_KHAU_AP_NEW', 'WARD_HO_KHAU_AP_OLD', 'ward_ho_khau_ap_new', 'ward_ho_khau_ap_old']) || getObjectValueByAnyKey(customer, ['Ap', 'ap']) || '---';
    const xa = getObjectValueByAnyKey(customer, ['WARD_HO_KHAU', 'WARD_TAM_TRU', 'ward_ho_khau', 'ward_tam_tru', 'Xa', 'xa', 'xaphuong']) || '---';
    const soHd = getObjectValueByAnyKey(customer, ['so_hd', 'SO_HD', 'sohd']) || '---';
    const appointmentRaw = getObjectValueByAnyKey(customer, ['Ngay_hen', 'ngay_hen', 'NgayHen']) || '';
    const rowIndex = customer.rowIndex || customer['rowIndex'] || index + 2;
    const kmText = getCustomerDistanceText(customer);
    const tone = computeCustomerStatusTone(customer);
    const detailId = `mapCustomerDetail_${rowIndex}_${index}`;
    const focused = Number(window.mapState.focusedCustomerRow) === Number(rowIndex);
    const focusButtonLabel = focused ? 'Hiện tất cả' : 'Chỉ khách này';
    const focusButtonAction = focused ? `setCustomerFocus(${rowIndex}, false)` : `setCustomerFocus(${rowIndex}, true)`;
    const priorityRank = getMapPriorityRank(customer);
    return `
      <div class="customer-item-card" data-index="${index}" data-status="${tone.key}">
        <div class="customer-summary-row" onclick="toggleMapCustomerDetails('${detailId}')">
          <div class="customer-summary-main">
            <p class="customer-name">${priorityRank ? `<span class="badge bg-primary me-1" title="Thứ tự ưu tiên">#${priorityRank}</span>` : ''}${escapeHtml(name)}</p>
            <div class="customer-phone">${mapCaseBadgeHtml(customer)} ${escapeHtml(ap)} • ${escapeHtml(xa)}</div>
          </div>
          <div class="customer-summary-side">
            <div class="distance-pill">📍 ${escapeHtml(kmText)}</div>
            <div class="map-card-toggle">▾</div>
          </div>
        </div>

        <div id="${detailId}" class="customer-detail-panel d-none">
          ${appointmentRaw ? `<div class="small text-warning-emphasis fw-bold mb-1">📆 Hẹn: ${escapeHtml(appointmentRaw)}</div>` : ''}
          <div class="customer-meta">
            <div class="gps-mini-box">${gpsText}</div>
          </div>

          <div class="customer-action-row">
            <button class="btn btn-sm btn-secondary" onclick="event.stopPropagation(); ${focusButtonAction}">${focused ? '📌' : '👁️'} ${focusButtonLabel}</button>
            <button class="btn btn-sm btn-outline-info" onclick="event.stopPropagation(); setMapCustomerPlanToday(${rowIndex})">📅 Kế hoạch ngày</button>
            ${buildMapCallButton(customer, 'btn btn-sm btn-outline-success')}
            <button class="btn btn-sm btn-outline-primary" onclick="event.stopPropagation(); openCustomerDirections(${rowIndex})">🧭 Chỉ đường</button>
            <button class="btn btn-sm btn-success" onclick="event.stopPropagation(); doMapCustomerCheckGps(${rowIndex}, '${escapeHtml(soHd)}')">📍 Check GPS</button>
            <button class="btn btn-sm btn-warning text-white" onclick="event.stopPropagation(); doMapCustomerCheckAo(${rowIndex}, '${escapeHtml(soHd)}')">🛡️ Check Áo</button>
            ${isPlannedTodayPending(customer) ? '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle align-self-center">📅 Kế hoạch hôm nay</span>' : ''}
          </div>
        </div>
      </div>
    `;
  }).join('') : '<div class="text-center text-muted py-4">Không có khách hàng nào trên bản đồ.</div>';
}

function renderMapMarkers(data, options = {}) {
  window.mapState.markersLayer.clearLayers();
  window.mapState.markerRegistry = {};

  const visibleData = window.mapState.focusedCustomerRow === null
    ? data
    : data.filter((customer) => Number(customer.rowIndex || customer['rowIndex'] || 0) === Number(window.mapState.focusedCustomerRow));

  const communeLetterMap = buildMapCommuneLetterMap(visibleData);
  const groupsByCoord = new Map();

  visibleData.forEach((customer) => {
    const gpsEntries = getCustomerGpsEntries(customer);
    if (!gpsEntries.length) return;

    const customerKey = getCustomerMarkerKey(customer);
    gpsEntries.forEach((entry) => {
      const coordKey = `${entry.coords.lat.toFixed(6)},${entry.coords.lng.toFixed(6)}`;
      let group = groupsByCoord.get(coordKey);
      if (!group) {
        group = { coordKey, coords: entry.coords, items: [], customerKeys: new Set() };
        groupsByCoord.set(coordKey, group);
      }
      if (group.customerKeys.has(customerKey)) return;
      group.customerKeys.add(customerKey);
      group.items.push({ customer, entry });
    });
  });

  const markerPool = [];
  groupsByCoord.forEach((group) => {
    const firstCustomer = group.items[0].customer;
    const groupCustomers = group.items.map((item) => item.customer);
    const letter = communeLetterMap.getLetter(firstCustomer);
    const marker = L.marker([group.coords.lat, group.coords.lng], {
      icon: getMapGroupMarkerIcon(groupCustomers, letter)
    }).addTo(window.mapState.markersLayer);

    if (group.items.length === 1) {
      marker.bindPopup(buildCustomerPopupHtml(firstCustomer));
    } else {
      const addressLabel = getObjectValueByAnyKey(firstCustomer, [
        'WARD_HO_KHAU_AP_NEW', 'WARD_HO_KHAU_AP_OLD', 'WARD_HO_KHAU', 'WARD_TAM_TRU'
      ]) || 'Cùng vị trí GPS';
      marker.bindTooltip(`${group.items.length} khách • ${escapeHtml(addressLabel)}`, {
        direction: 'top',
        offset: [0, -14]
      });
      marker.bindPopup(buildMapGroupPopupHtml(group.items));
    }

    window.mapState.markerRegistry[`group:${group.coordKey}`] = marker;
    group.items.forEach((item) => {
      const customerKey = getCustomerMarkerKey(item.customer);
      window.mapState.markerRegistry[`${customerKey}-${item.entry.key}`] = marker;
      const preferredEntry = getNearestGpsEntry(item.customer);
      if (preferredEntry && preferredEntry.key === item.entry.key) {
        window.mapState.markerRegistry[customerKey] = marker;
      }
    });

    markerPool.push(marker);
  });

  document.getElementById('statCustomers').textContent = String(visibleData.length);
  document.getElementById('statGpsPoints').textContent = String(markerPool.length);

  if (markerPool.length) {
    const group = L.featureGroup(markerPool);
    window.mapState.map.fitBounds(group.getBounds(), { padding: [24, 24] });
  }
}

function toggleAllCustomerFocus() {
  setCustomerFocus(null);

  if (window.mapState.filteredData.length && window.mapState.map) {
    const group = L.featureGroup(window.mapState.filteredData.map((customer) => {
      const coords = parseGpsCoord(getPreferredGpsValue(customer));
      if (!coords) return null;
      return L.marker([coords.lat, coords.lng]);
    }).filter(Boolean));
    if (group.getLayers().length) {
      window.mapState.map.fitBounds(group.getBounds(), { padding: [20, 20] });
      showToast('Đã hiển thị tất cả khách hàng trên bản đồ.', 'success');
      return;
    }
  }
  showToast('Không có khách hàng nào để hiển thị.', 'warning');
}

function panToMapCustomer(rowIndex) {
  const customer = (window.mapState.filteredData || []).find((item) => Number(item.rowIndex || item['rowIndex'] || 0) === Number(rowIndex));
  if (!customer) return;
  const coords = parseGpsCoord(getPreferredGpsValue(customer));
  if (!coords) {
    showToast('Khách hàng chưa có GPS để xem trên bản đồ.', 'danger');
    return;
  }
  if (window.mapState.map) {
    if (window.innerWidth < 992) {
      toggleMapSidebar(false);
    }
    window.mapState.map.setView([coords.lat, coords.lng], 16);
    const key = getCustomerMarkerKey(customer);
    const marker = window.mapState.markerRegistry[key];
    if (marker) marker.openPopup();
    setTimeout(() => window.mapState.map.invalidateSize(), 250);
    showToast('Đã zoom đến vị trí khách hàng.', 'info');
  }
}

async function doMapCustomerCheckGps(rowIndex, soHd) {
  const currentMonth = window.mapState.selectedMonth || document.getElementById('mapMonth')?.value || '';
  if (!currentMonth) {
    showToast('Vui lòng chọn kỳ tháng trước khi check GPS.', 'danger');
    return;
  }

  if (window.innerWidth < 992) {
    toggleMapSidebar(false);
  }

  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ định vị.', 'danger');
    return;
  }

  navigator.geolocation.getCurrentPosition(async (position) => {
    const gps = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    const nextCount = getMapCheckCount(rowIndex) + 1;
    const nowText = new Date().toLocaleDateString('vi-VN');
    const checkPatch = {
      GPS_Chinh: gps,
      Check_GPS: 'Đã Check GPS',
      Check_Time: nowText,
      So_lan_check: nextCount
    };
    const updatePayload = {
      rowIndex,
      monthTab: currentMonth,
      data: { GPS_Chinh: gps }
    };
    const checkPayload = {
      soHd,
      rowIndex,
      monthTab: currentMonth,
      type: 'GPS',
      absoluteCount: nextCount
    };

    try {
      await window.F88_API.post('updateCustomer', updatePayload);
      await window.F88_API.post('recordCheckMonth', checkPayload);
      applyLocalCustomerPatch(rowIndex, checkPatch);
      showToast('Đã check GPS cho khách hàng');
    } catch (error) {
      console.error(error);
      if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
        applyLocalCustomerPatch(rowIndex, checkPatch);
        window.F88Offline.enqueue({ kind: 'check', updatePayload, checkPayload });
        showToast('Mất mạng: đã lưu check GPS trên máy, sẽ đồng bộ sau.', 'warning');
      } else {
        showToast('Check GPS thất bại.', 'danger');
      }
    }
  }, () => {
    showToast('Không lấy được vị trí hiện tại.', 'danger');
  }, { enableHighAccuracy: true });
}

async function doMapCustomerCheckAo(rowIndex, soHd) {
  const currentMonth = window.mapState.selectedMonth || document.getElementById('mapMonth')?.value || '';
  if (!currentMonth) {
    showToast('Vui lòng chọn kỳ tháng trước khi check áo.', 'danger');
    return;
  }

  if (window.innerWidth < 992) {
    toggleMapSidebar(false);
  }

  const nextCount = getMapCheckCount(rowIndex) + 1;
  const nowText = new Date().toLocaleDateString('vi-VN');
  const checkPatch = {
    Check_Ao: 'Đã Check Áo',
    Check_Time: nowText,
    So_lan_check: nextCount
  };
  const checkPayload = {
    soHd,
    rowIndex,
    monthTab: currentMonth,
    type: 'AO',
    absoluteCount: nextCount
  };

  try {
    // recordCheckMonth ghi Check_Ao, Check_Time và tăng So_lan_check.
    await window.F88_API.post('recordCheckMonth', checkPayload);
    applyLocalCustomerPatch(rowIndex, checkPatch);
    showToast('Đã check áo cho khách hàng');
  } catch (error) {
    console.error(error);
    if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
      applyLocalCustomerPatch(rowIndex, checkPatch);
      window.F88Offline.enqueue({ kind: 'check', checkPayload });
      showToast('Mất mạng: đã lưu check áo trên máy, sẽ đồng bộ sau.', 'warning');
    } else {
      showToast('Check áo thất bại.', 'danger');
    }
  }
}

function resetMapFilters() {
  const monthSelect = document.getElementById('mapMonth');
  const defaultMonth = monthSelect.options[1] ? monthSelect.options[1].value : '';
  monthSelect.value = defaultMonth;
  document.getElementById('mapCheckState').value = 'chua_check';
  document.getElementById('mapGpsType').value = 'all';
  const doKhoReset = document.getElementById('mapDoKho');
  if (doKhoReset) doKhoReset.value = '';
  document.getElementById('mapThanhToan').value = '';
  document.getElementById('mapDeadlineFilter').value = '';
  document.getElementById('mapSearch').value = '';
  const dailyToggle = document.getElementById('mapKehoachFilterToggle');
  if (dailyToggle) dailyToggle.checked = false;
  syncMapDailyPlanButtonState();
  const priorityToggle = document.getElementById('mapPriorityFilterToggle');
  if (priorityToggle) priorityToggle.checked = false;
  syncMapPriorityButtonState();
  const targetToggle = document.getElementById('mapTargetFilterToggle');
  if (targetToggle) targetToggle.checked = false;
  syncMapTargetButtonState();
  const priorityModeSelect = document.getElementById('mapPriorityMode');
  if (priorityModeSelect) priorityModeSelect.value = 'nearest20';
  window.mapState.priorityRanks = {};
  window.mapState.caseScores = new Map();
  window.mapState.caseAnchor = '';
  setMapCriteriaNote('');
  window.mapState.mapVisibleCount = 20;
  loadMapDataAndRender();
  showToast('Đã đặt lại bộ lọc bản đồ.', 'secondary');
}

function showToast(message, type) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast align-items-center text-white bg-' + type + ' border-0 show';
  toast.setAttribute('role', 'alert');
  toast.innerHTML = '<div class="d-flex"><div class="toast-body">' + escapeHtml(message) + '</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>';
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 2600);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

window.loadMapDataAndRender = loadMapDataAndRender;
window.filterAndRenderMap = filterAndRenderMap;
window.setMapCustomerPlanToday = setMapCustomerPlanToday;
window.toggleMapDailyPlanFilter = toggleMapDailyPlanFilter;
window.toggleMapPriorityFilter = toggleMapPriorityFilter;
window.toggleMapTargetFilter = toggleMapTargetFilter;
window.locateMyPosition = locateMyPosition;
window.toggleMapSidebar = toggleMapSidebar;
window.toggleAllCustomerFocus = toggleAllCustomerFocus;
window.panToMapCustomer = panToMapCustomer;
window.focusCustomerGps = focusCustomerGps;
window.openCustomerDirections = openCustomerDirections;
window.doMapCustomerCheckGps = doMapCustomerCheckGps;
window.doMapCustomerCheckAo = doMapCustomerCheckAo;
window.resetMapFilters = resetMapFilters;
window.toggleMapCaseIgnoreDue = toggleMapCaseIgnoreDue;
window.toggleMapCaseSameWard = toggleMapCaseSameWard;
window.changeMapCaseMinScore = changeMapCaseMinScore;

window.refreshAfterOfflineFlush = function () {
  if (typeof loadMapDataAndRender === 'function') {
    loadMapDataAndRender();
  }
};
