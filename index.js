window.appState = {
  months: [],
  allData: [],
  filteredData: [],
  gpsFilterEnabled: false,
  apFilterEnabled: false,
  dailyPlanFilterEnabled: false,
  deadlineSortEnabled: false,
  distanceSortEnabled: false,
  hideSettledEnabled: false,
  hygieneFilter: '',
  priorityFilterEnabled: false,
  targetFilterEnabled: false,
  monthlyTotals: {},
  paymentPeriodsData: null,
  deadlineFilter: '',
  apFilterType: 'mixed',
  apText: '',
  expandedApGroupKey: null,
  expandedApChildKey: null,
  selectedMonth: '',
  pendingFocus: null,
  currentLocation: null,
  currentPage: 1,
  pageSize: 20
};

function normalizeMonthKey(value) {
  const text = String(value || '').trim();
  if (!text) return '';

  const lower = text.toLowerCase();
  if (lower === 'all' || lower.includes('f88_sheet_cache_') || lower.includes('cache')) return '';

  const noSpace = text.replace(/tháng/gi, '').replace(/\s+/g, '');
  const matchSlash = noSpace.match(/(\d{1,2})[\/\-.](\d{4})/);
  if (matchSlash) return matchSlash[1].padStart(2, '0') + matchSlash[2];
  const matchReverse = noSpace.match(/(\d{4})[\/\-.](\d{1,2})/);
  if (matchReverse) return matchReverse[2].padStart(2, '0') + matchReverse[1];
  const compact = noSpace.match(/(\d{1,2})(\d{4})/);
  if (compact) return compact[1].padStart(2, '0') + compact[2];
  return noSpace;
}

function normalizeLocationText(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();

  if (!text) return '';

  const prefixes = [
    'khu vuc', 'khu vực', 'kv',
    'thi tran', 'thị trấn', 'tt',
    'thi xa', 'thị xã', 'tx',
    'huyen', 'huyện',
    'xa', 'xã',
    'phuong', 'phường', 'p',
    'thon', 'thôn',
    'ap', 'ấp',
    'tinh', 'tỉnh',
    'thanh pho', 'thành phố', 'tp',
    'quan', 'quận',
    'duong', 'đường'
  ];

  let normalized = text;
  for (const prefix of prefixes) {
    normalized = normalized.replace(new RegExp(`^${prefix.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\s*[-:]*\\s*`, 'i'), '');
  }

  normalized = normalized
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return normalized;
}

function normalizeLocationKey(...parts) {
  const values = parts
    .map((part) => normalizeLocationText(part))
    .filter(Boolean);

  if (!values.length) return 'chua-co';
  return values.join(' || ');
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
  const pTam = normalizePlaceText(getCustomerFieldValue(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']));
  const pHo = normalizePlaceText(getCustomerFieldValue(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru']));

  if (!tamTru && !pTam) return null;
  const wardSame = !!(hoKhau && tamTru && normalizePlaceText(hoKhau) === normalizePlaceText(tamTru));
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

function parseApAddressString(value, type) {
  const parts = String(value ?? '')
    .split(/[;,]/)
    .map((part) => part.trim())
    .filter(Boolean);

  const result = { ap: parts[0] || '', xa: '', huyen: '', tinh: '' };
  if (parts.length >= 2) result.xa = parts[1];

  if (type === 'ap_old') {
    if (parts.length >= 4) {
      result.huyen = parts[2];
      result.tinh = parts[parts.length - 1];
    } else if (parts.length === 3) {
      result.tinh = parts[2];
    }
  } else if (parts.length >= 4) {
    result.huyen = parts[2];
    result.tinh = parts[parts.length - 1];
  } else if (parts.length === 3) {
    result.tinh = parts[2];
  }

  return result;
}

function formatMonthLabel(value) {
  const normalized = normalizeMonthKey(value);
  if (!normalized) return 'Tất cả';
  if (normalized.length === 6 && /^\d{6}$/.test(normalized)) {
    return normalized.slice(0, 2) + '/' + normalized.slice(2);
  }
  return normalized;
}

function bootIndexPage() {
  cleanupLegacySheetCaches();
  const mainContent = document.getElementById('mainContent');
  if (mainContent) mainContent.classList.remove('d-none');
  setLoadingStatus('Đang kết nối API...', 'Bước 1/2: tải danh sách kỳ tháng...');
  initApp();
}

function cleanupLegacySheetCaches() {
  try {
    const legacyKeys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.indexOf('f88_sheet_cache_f88_sheet_cache_') === 0) {
        legacyKeys.push(key);
      }
    }
    legacyKeys.forEach((key) => localStorage.removeItem(key));
  } catch (error) {
    console.warn('Bỏ qua dọn cache cũ:', error);
  }
}

window.addEventListener('DOMContentLoaded', function () {
  window.F88Auth.whenReady(bootIndexPage);
});

window.refreshAfterOfflineFlush = function () {
  if (!window.appState) return;
  const month = normalizeMonthKey(window.appState.selectedMonth || '');
  refreshMonthOptions({ preserveCurrent: true }).catch(() => {});
  loadCustomerData({ background: true, monthOverride: month }).catch(() => {});
};

function setLoadingStatus(status, detail) {
  const statusNode = document.getElementById('loadingStatusText');
  const detailNode = document.getElementById('loadingDetailText');
  if (statusNode) statusNode.textContent = status;
  if (detailNode) detailNode.textContent = detail;
}

function setSyncButtonState(state, message = '') {
  const btn = document.getElementById('manualSyncBtn');
  const icon = document.getElementById('syncActionIcon');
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

function updateSyncStatusUi(connected, message) {
  const manualBtn = document.getElementById('manualSyncBtn');
  if (!manualBtn) return;

  if (connected) {
    setSyncButtonState('success', message || 'Đồng bộ thành công.');
  } else {
    setSyncButtonState('error', message || 'Đồng bộ thất bại.');
  }
}

window.updateSyncStatusUi = updateSyncStatusUi;

async function syncSheetAndCacheWithoutUiReload() {
  const month = normalizeMonthKey(window.appState.selectedMonth || '');
  const cached = readSheetCache(month);
  const fallbackRows = cached && Array.isArray(cached.data) ? cached.data : [];

  try {
    const result = await window.F88_API.fetch('getData', { month });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) {
      writeSheetCache(month, rows);
      window.appState.allData = rows;
    } else if (fallbackRows.length) {
      window.appState.allData = fallbackRows;
    }

    updateSyncStatusUi(true, 'Đồng bộ thành công.');
    return rows.length ? rows : fallbackRows;
  } catch (error) {
    console.error(error);
    updateSyncStatusUi(false, 'Đồng bộ thất bại, đang dùng cache cũ.');
    if (fallbackRows.length) {
      window.appState.allData = fallbackRows;
    }
    throw error;
  }
}

async function triggerManualSync() {
  const month = normalizeMonthKey(window.appState.selectedMonth || '');
  setSyncButtonState('running', 'Đang đồng bộ dữ liệu...');
  try {
    await syncSheetAndCacheWithoutUiReload();
    filterData();
    showToast('Đồng bộ dữ liệu thành công.', 'success');
  } catch (error) {
    showToast('Đồng bộ thất bại. Dữ liệu cache vẫn đang hoạt động.', 'warning');
  }
}

window.triggerManualSync = triggerManualSync;

const F88_DATA_CACHE_TTL_MS = 5 * 60 * 1000;

function buildSheetCacheKey(monthKey) {
  return 'f88_sheet_cache_' + (monthKey || 'all');
}

function readSheetCache(monthKey) {
  try {
    const storageKey = buildSheetCacheKey(monthKey);
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data) || !parsed.updatedAt) return null;
    return { data: parsed.data, updatedAt: Number(parsed.updatedAt) || 0 };
  } catch (error) {
    console.warn('Sheet cache read failed:', error);
    return null;
  }
}

function writeSheetCache(monthKey, rows) {
  try {
    const storageKey = buildSheetCacheKey(monthKey);
    const payload = {
      updatedAt: Date.now(),
      data: Array.isArray(rows) ? rows : []
    };
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (error) {
    console.warn('Sheet cache write failed:', error);
  }
}

function readMonthsCache() {
  try {
    const raw = localStorage.getItem('f88_months_cache');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed) return [];

    if (Array.isArray(parsed.months)) return parsed.months;
    if (Array.isArray(parsed.data)) return parsed.data;
    return [];
  } catch (error) {
    console.warn('Months cache read failed:', error);
    return [];
  }
}

function writeMonthsCache(months) {
  try {
    localStorage.setItem('f88_months_cache', JSON.stringify({ updatedAt: Date.now(), months: Array.isArray(months) ? months : [] }));
  } catch (error) {
    console.warn('Months cache write failed:', error);
  }
}

function deriveMonthsFromLocalSheetCache() {
  try {
    const months = [];
    const seen = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_sheet_cache_')) continue;
      const month = key.replace('f88_sheet_cache_', '').trim();
      const normalized = normalizeMonthKey(month);
      if (!normalized || normalized === 'all' || seen.has(normalized)) continue;
      seen.add(normalized);
      months.push(normalized);
    }
    return months.sort((a, b) => String(b).localeCompare(String(a)));
  } catch (error) {
    console.warn('Derived months from local cache failed:', error);
    return [];
  }
}

function buildMonthOptions(months, defaultMonth = '') {
  const monthSelect = document.getElementById('statMonthSelect');
  if (!monthSelect) return '';

  const validMonths = Array.from(new Set((months || []).map((month) => normalizeMonthKey(month)).filter(Boolean))).sort((a, b) => String(b).localeCompare(String(a)));
  monthSelect.innerHTML = '<option value="">-- Tất cả --</option>';

  validMonths.forEach((monthKey) => {
    const option = document.createElement('option');
    option.value = monthKey;
    option.textContent = 'Kỳ ' + formatMonthLabel(monthKey);
    monthSelect.appendChild(option);
  });

  const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
  const currentYear = String(new Date().getFullYear());
  const currentMonthKey = normalizeMonthKey(currentMonth + currentYear);
  const fallbackMonth = normalizeMonthKey(defaultMonth || validMonths[0] || currentMonthKey || '');
  const selectedMonth = validMonths.includes(fallbackMonth) ? fallbackMonth : '';

  monthSelect.value = selectedMonth;
  window.appState.selectedMonth = selectedMonth;
  window.appState.months = validMonths;
  return selectedMonth;
}

async function refreshMonthOptions({ preserveCurrent = true } = {}) {
  const currentSelection = preserveCurrent ? normalizeMonthKey(window.appState.selectedMonth || document.getElementById('statMonthSelect')?.value || '') : '';
  let months = readMonthsCache();
  if (!months.length) {
    months = deriveMonthsFromLocalSheetCache();
  }

  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  const currentMonthKey = normalizeMonthKey(String(currentMonth).padStart(2, '0') + String(currentYear));
  const fallbackMonths = months.length ? months : (currentMonthKey ? [currentMonthKey] : []);

  const merged = Array.from(new Set([...fallbackMonths].map((month) => normalizeMonthKey(month)).filter(Boolean)))
    .sort((a, b) => String(b).localeCompare(String(a)));

  const selectedCandidate = preserveCurrent && currentSelection && merged.includes(currentSelection)
    ? currentSelection
    : (merged[0] || '');

  buildMonthOptions(merged, selectedCandidate);

  try {
    const result = await window.F88_API.fetch('getMonths');
    const remoteMonths = Array.isArray(result && result.months) ? result.months : [];
    const normalizedRemote = remoteMonths.map((month) => normalizeMonthKey(month)).filter(Boolean);
    if (normalizedRemote.length) {
      normalizedRemote.forEach((month) => {
        if (!merged.includes(month)) merged.push(month);
      });
      merged.sort((a, b) => String(b).localeCompare(String(a)));
      writeMonthsCache(merged);
      const nextSelected = preserveCurrent && currentSelection && merged.includes(currentSelection)
        ? currentSelection
        : (merged[0] || '');
      buildMonthOptions(merged, nextSelected);
    }
  } catch (error) {
    console.warn('Failed to refresh month list from sheet:', error);
    if (!merged.length) {
      const fallback = currentMonthKey ? [currentMonthKey] : [];
      writeMonthsCache(fallback);
    }
  }

  return merged;
}

function readLatestCachedRowsForSelection() {
  try {
    const selectedMonth = normalizeMonthKey(window.appState && window.appState.selectedMonth ? window.appState.selectedMonth : '');
    if (selectedMonth) {
      const directCache = readSheetCache(selectedMonth);
      if (directCache && Array.isArray(directCache.data) && directCache.data.length) {
        return directCache.data;
      }
    }
    const candidates = [];

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_sheet_cache_')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;

      try {
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.data)) continue;
        const monthKey = key.replace('f88_sheet_cache_', '');
        const matchesSelection = selectedMonth ? monthKey === selectedMonth : monthKey === 'all';
        if (matchesSelection) {
          candidates.push({ monthKey, rows: parsed.data, updatedAt: Number(parsed.updatedAt) || 0 });
        }
      } catch (error) {
        console.warn('Read cached sheet entry failed:', error);
      }
    }

    if (!candidates.length) return [];
    candidates.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return candidates[0].rows;
  } catch (error) {
    console.warn('Latest cached rows read failed:', error);
    return [];
  }
}

function parseCoordinate(value) {
  if (!value) return null;
  const str = String(value).trim().replace(/^gps\s*[:=]\s*/i, '').replace(/[()]/g, '').replace(/;/g, ',');
  const match = str.match(/-?\d+(?:\.\d+)?\s*[,\s]\s*-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const parts = match[0].split(/[\s,]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const lat = Number(parts[0]);
  const lng = Number(parts[1]);
  if (Number.isNaN(lat) || Number.isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function hasAnyValidCustomerGps(customer) {
  const gpsFields = ['GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5', 'GPS_AP_NEW', 'GPS_AP_OLD'];
  for (const field of gpsFields) {
    const value = customer[field] || customer[field.toLowerCase()] || customer[field.replace(/_/g, '')] || '';
    if (parseCoordinate(value)) return true;
  }
  return false;
}

function getCustomerCoord(customer) {
  const gpsFields = ['GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5', 'GPS_AP_NEW', 'GPS_AP_OLD'];
  for (const field of gpsFields) {
    const value = customer[field] || customer[field.toLowerCase()] || customer[field.replace(/_/g, '')] || '';
    const coord = parseCoordinate(value);
    if (coord) return coord;
  }
  return null;
}

// Chỉ đường: GPS chính trước, sau đó vị trí ấp mới, rồi ấp cũ; GPS 1-5 chỉ là phương án cuối.
function getDirectionsCoord(customer) {
  const gpsFields = ['GPS_Chinh', 'GPS_AP_NEW', 'GPS_AP_OLD', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5'];
  for (const field of gpsFields) {
    const value = customer[field] || customer[field.toLowerCase()] || customer[field.replace(/_/g, '')] || '';
    const coord = parseCoordinate(value);
    if (coord) return coord;
  }
  return null;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getCustomerDistanceKm(customer) {
  const coord = getCustomerCoord(customer);
  if (!coord || !window.appState.currentLocation) return null;
  return haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, coord.lat, coord.lng);
}

function getNearestCustomerCoordForGroup(customers) {
  const coords = (customers || [])
    .map((customer) => getCustomerCoord(customer))
    .filter(Boolean);

  if (!coords.length) return null;

  return coords.reduce((nearest, coord) => {
    if (!nearest) return coord;
    return (window.appState.currentLocation)
      ? (haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, coord.lat, coord.lng) <
         haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, nearest.lat, nearest.lng)
        ? coord
        : nearest)
      : nearest;
  }, null);
}

function getNearestDistanceForApGroup(customers) {
  const coords = (customers || [])
    .map((customer) => getCustomerCoord(customer))
    .filter(Boolean);

  if (!coords.length || !window.appState.currentLocation) return null;

  return Math.min(...coords.map((coord) => haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, coord.lat, coord.lng)));
}

function locateCurrentPosition() {
  if (window.appState.currentLocation) return Promise.resolve(window.appState.currentLocation);
  if (!navigator.geolocation) {
    document.getElementById('gpsStatusText').textContent = 'Không hỗ trợ định vị trên trình duyệt';
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        window.appState.currentLocation = {
          lat: position.coords.latitude,
          lng: position.coords.longitude
        };
        const gpsStatusText = document.getElementById('gpsStatusText');
        if (gpsStatusText) gpsStatusText.textContent = 'Vị trí hiện tại: ' + window.appState.currentLocation.lat.toFixed(4) + ', ' + window.appState.currentLocation.lng.toFixed(4);
        resolve(window.appState.currentLocation);
      },
      () => {
        const gpsStatusText = document.getElementById('gpsStatusText');
        if (gpsStatusText) gpsStatusText.textContent = 'Không thể lấy vị trí hiện tại';
        resolve(null);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  });
}

function updateFilterCount() {
  let count = 0;
  if (window.appState.dailyPlanFilterEnabled) count += 1;
  const monthSelect = document.getElementById('statMonthSelect');
  const filterMonthEl = document.getElementById('filterMonth');
  if (monthSelect && monthSelect.value) count += 1;
  if (filterMonthEl && filterMonthEl.value) count += 1;
  const filterCheckEl = document.getElementById('filterCheck');
  if (filterCheckEl && filterCheckEl.value) count += 1;
  const filterGpsTypeEl = document.getElementById('filterGpsType');
  if (filterGpsTypeEl && filterGpsTypeEl.value && filterGpsTypeEl.value !== 'all') count += 1;
  const filterThanhToanEl = document.getElementById('filterThanhToan');
  if (filterThanhToanEl && filterThanhToanEl.value) count += 1;
  const filterTrangThaiHdEl = document.getElementById('filterTrangThaiHd');
  if (filterTrangThaiHdEl && filterTrangThaiHdEl.value) count += 1;
  const filterTimNhaEl = document.getElementById('filterTimNha');
  if (filterTimNhaEl && filterTimNhaEl.value) count += 1;
  const filterDoKhoEl = document.getElementById('filterDoKho');
  if (filterDoKhoEl && filterDoKhoEl.value) count += 1;
  const filterDeadlineEl = document.getElementById('filterDeadline');
  if (filterDeadlineEl && filterDeadlineEl.value) count += 1;
  if (window.appState.priorityFilterEnabled) count += 1;
  if (window.appState.targetFilterEnabled) count += 1;
  const filterThuongTruEl = document.getElementById('filterThuongTru');
  if (filterThuongTruEl && filterThuongTruEl.value.trim()) count += 1;
  const filterProvinceTypeEl = document.getElementById('filterProvinceType');
  if (filterProvinceTypeEl && filterProvinceTypeEl.value && filterProvinceTypeEl.value !== 'all') count += 1;
  const filterTamTruEl = document.getElementById('filterTamTru');
  if (filterTamTruEl && filterTamTruEl.value && filterTamTruEl.value !== 'all') count += 1;
  const activeFilterCountEl = document.getElementById('activeFilterCount');
  if (activeFilterCountEl) activeFilterCountEl.textContent = String(count);
}

async function initApp() {
  try {
    refreshMonthOptions({ preserveCurrent: true }).catch(() => {});
    loadPaymentPeriods();

    const initialSelectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
    const cachedData = readLatestCachedRowsForSelection();
    if (Array.isArray(cachedData) && cachedData.length) {
      window.appState.allData = cachedData;
      filterData();
      setLoadingStatus('Đã tải dữ liệu local', 'Hiển thị dữ liệu trên máy trước, đang kiểm tra bản mới ở nền...');
    } else {
      setLoadingStatus('Đang tải dữ liệu...', 'Lần đầu tải sẽ đọc từ Google Sheets.');
    }

    const startupLoad = loadCustomerData({
      background: false,
      monthOverride: initialSelectedMonth || window.appState.selectedMonth || ''
    }).catch(() => {});

    await startupLoad;
  } catch (error) {
    console.error(error);
    setLoadingStatus('Lỗi kết nối API', 'Không thể tải dữ liệu từ Google Apps Script.');
    showToast('Không thể kết nối API. Kiểm tra lại script URL hoặc quyền truy cập.', 'danger');
  }
}

async function loadCustomerData(options = {}) {
  const { background = false, monthOverride = null, autoRefresh = true } = options;
  const month = normalizeMonthKey(monthOverride || window.appState.selectedMonth || '');
  const cached = readSheetCache(month);
  const hasCached = !!(cached && Array.isArray(cached.data) && cached.data.length);
  const isFreshCache = hasCached && Date.now() - (cached.updatedAt || 0) < F88_DATA_CACHE_TTL_MS;
  // Cache cũ thiếu GPS/phân loại/ghi chú (trường tab data): tải lại nền dù còn hạn.
  const cacheNeedsReusable = hasCached && typeof window.F88_API.hasReusableValues === 'function'
    ? !window.F88_API.hasReusableValues(cached.data)
    : false;

  // Có dữ liệu trên máy: hiển thị ngay, không chờ sheet.
  if (hasCached) {
    window.appState.allData = cached.data;
    filterData();
    updateSyncStatusUi(true, 'Dữ liệu local đang sẵn sàng.');
    if (!background) {
      setLoadingStatus('Đã tải dữ liệu local', 'Hiển thị dữ liệu trên máy trước, đang kiểm tra bản mới ở nền...');
    }

    if (autoRefresh && (!isFreshCache || cacheNeedsReusable)) {
      const runRefresh = () => {
        triggerBackgroundFetchFromSheet({ month, fallbackRows: cached.data }).catch(() => {});
      };
      if (background) setTimeout(runRefresh, 250);
      else runRefresh();
    }
    return;
  }

  try {
    const result = await window.F88_API.fetch('getData', { month });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) {
      writeSheetCache(month, rows);
    }

    window.appState.allData = rows;

    if (!background || !hasOpenCustomerCardForBackgroundSync()) {
      filterData();
    }
    updateSyncStatusUi(true, 'Sheet đang kết nối bình thường.');

    const loadedCount = rows.length;
    if (!background) {
      setLoadingStatus('Đã tải dữ liệu', 'Tổng khách hàng: ' + loadedCount);
      showToast('Đã tải ' + loadedCount + ' khách hàng.', 'success');
    }

    if (background && rows.length && !hasOpenCustomerCardForBackgroundSync()) {
      showToast('Đã cập nhật dữ liệu nền thành công.', 'secondary');
    }
  } catch (error) {
    console.error(error);
    updateSyncStatusUi(false, 'Mất kết nối sheet, đang dùng cache cũ.');
    const fallbackRows = cached && Array.isArray(cached.data) ? cached.data : [];
    if (fallbackRows.length) {
      window.appState.allData = fallbackRows;
      filterData();
      setLoadingStatus('Đang dùng dữ liệu cũ', 'Kết nối sheet thất bại, dữ liệu cache vẫn đang hiển thị.');
      if (!background) showToast('Mất kết nối sheet. Dữ liệu cũ vẫn đang được phục vụ.', 'warning');
      return;
    }

    setLoadingStatus('Lỗi tải dữ liệu', 'Đã xảy ra lỗi khi đọc dữ liệu từ Google Sheets.');
    if (!background) showToast('Lỗi khi tải dữ liệu.', 'danger');
  }
}

async function triggerBackgroundFetchFromSheet({ month, fallbackRows }) {
  try {
    const result = await window.F88_API.fetch('getData', { month });
    const rows = Array.isArray(result.data) ? result.data : [];
    if (rows.length) {
      writeSheetCache(month, rows);
    }

    window.appState.allData = rows.length ? rows : fallbackRows;
    if (!hasOpenCustomerCardForBackgroundSync()) {
      filterData();
    } else {
      renderAppointmentReminders();
      renderHygieneStats();
    }
    updateSyncStatusUi(true, 'Sheet đang kết nối bình thường.');
  } catch (error) {
    console.error(error);
    if (fallbackRows && fallbackRows.length) {
      window.appState.allData = fallbackRows;
      filterData();
    }
    updateSyncStatusUi(false, 'Mất kết nối sheet, đang dùng cache cũ.');
  }
}

function syncMonthAndReload(month) {
  const normalizedMonth = normalizeMonthKey(month || '');
  window.appState.selectedMonth = normalizedMonth;
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  const monthSelect = document.getElementById('statMonthSelect');
  if (monthSelect) monthSelect.value = normalizedMonth;
  loadCustomerData();
  showToast('Đã chọn kỳ ' + (normalizedMonth ? formatMonthLabel(normalizedMonth) : 'tất cả tháng') + '.', 'info');
}

function getCurrentRegularFilterState() {
  return {
    selectedMonth: normalizeMonthKey(window.appState.selectedMonth || ''),
    selectedCheck: document.getElementById('filterCheck')?.value || '',
    selectedGpsType: document.getElementById('filterGpsType')?.value || 'all',
    selectedThanhToan: document.getElementById('filterThanhToan')?.value || '',
    selectedTrangThaiHd: document.getElementById('filterTrangThaiHd')?.value || '',
    selectedTimNha: document.getElementById('filterTimNha')?.value || '',
    selectedDoKho: document.getElementById('filterDoKho')?.value || '',
    deadlineFilter: document.getElementById('filterDeadline')?.value || '',
    keyword: (document.getElementById('searchKeyword') || {}).value || '',
    thuongTru: (document.getElementById('filterThuongTru') || {}).value || '',
    provinceType: document.getElementById('filterProvinceType')?.value || 'all',
    tamTruType: document.getElementById('filterTamTru')?.value || 'all',
    gpsFilterType: document.getElementById('gpsFilterType')?.value || 'all',
    gpsFilterCheckState: document.getElementById('gpsFilterCheckState')?.value || ''
  };
}

function buildApEntryFromCustomer(customer, source) {
  const fieldName = source === 'ap_old' ? 'WARD_HO_KHAU_AP_OLD' : 'WARD_HO_KHAU_AP_NEW';
  const raw = String(customer[fieldName] || customer[fieldName.toLowerCase()] || '').trim();
  if (!raw) return null;

  const parsed = parseApAddressString(raw, source);
  const xaDisplay = parsed.xa || String(customer.WARD_HO_KHAU || customer['WARD_HO_KHAU'] || '').trim();
  const tinhDisplay = parsed.tinh || String(customer.TINHTP || customer['TINHTP'] || customer.tinhtp || '').trim();

  return {
    source,
    raw,
    apKey: normalizeLocationKey(parsed.ap) || 'chua-ro-ap',
    apLabel: parsed.ap || 'Chưa rõ ấp',
    xaKey: normalizeLocationKey(xaDisplay) || 'chua-ro-xa',
    xaLabel: xaDisplay || 'Chưa rõ xã',
    huyenLabel: parsed.huyen || '',
    tinhKey: normalizeLocationKey(tinhDisplay) || 'chua-ro-tinh',
    tinhLabel: tinhDisplay || 'Chưa rõ tỉnh'
  };
}

function sortApModeCustomers(customers) {
  const list = customers || [];
  if (window.appState.priorityFilterEnabled) {
    return [...list].sort((a, b) => getCustomerPriorityScore(b) - getCustomerPriorityScore(a));
  }
  if (window.appState.deadlineSortEnabled && !window.appState.gpsFilterEnabled) {
    return sortCustomersByDeadline(list);
  }
  return list;
}

function applyApFilter(data) {
  const apType = window.appState.apFilterType || 'mixed';
  const groups = {};
  const sources = apType === 'mixed' ? ['ap_old', 'ap_new'] : [apType];

  const addCustomerToGroup = (customer, entry) => {
    const communeKey = `${entry.tinhKey}||${entry.xaKey}`;

    if (!groups[communeKey]) {
      groups[communeKey] = {
        key: communeKey,
        type: 'xa',
        label: entry.xaLabel,
        xaphuong: entry.xaLabel,
        quanhuyen: entry.huyenLabel,
        tinhtp: entry.tinhLabel,
        apGroups: {}
      };
    } else if (!groups[communeKey].quanhuyen && entry.huyenLabel) {
      groups[communeKey].quanhuyen = entry.huyenLabel;
    }

    const group = groups[communeKey];
    if (!group.apGroups[entry.apKey]) {
      group.apGroups[entry.apKey] = {
        key: entry.apKey,
        type: apType,
        label: entry.apLabel,
        sources: [],
        xaphuong: entry.xaLabel,
        quanhuyen: entry.huyenLabel,
        tinhtp: entry.tinhLabel,
        customers: []
      };
    }

    const apGroup = group.apGroups[entry.apKey];
    if (apGroup.sources.indexOf(entry.source) === -1) apGroup.sources.push(entry.source);
    if (!apGroup.quanhuyen && entry.huyenLabel) apGroup.quanhuyen = entry.huyenLabel;
    if (apGroup.customers.indexOf(customer) === -1) apGroup.customers.push(customer);
  };

  data.forEach((customer) => {
    sources.forEach((source) => {
      const entry = buildApEntryFromCustomer(customer, source);
      if (entry) addCustomerToGroup(customer, entry);
    });
  });

  return Object.values(groups)
    .map((entry) => {
      const apEntries = Object.values(entry.apGroups)
        .map((apEntry) => {
          const sortedCustomers = sortApModeCustomers(apEntry.customers);

          const coords = sortedCustomers
            .map((customer) => getCustomerCoord(customer))
            .filter(Boolean);
          const nearestKm = getNearestDistanceForApGroup(sortedCustomers);

          return {
            ...apEntry,
            customers: sortedCustomers,
            count: sortedCustomers.length,
            coords,
            nearestKm: nearestKm ?? (window.appState.currentLocation && coords.length
              ? Math.min(...coords.map((coord) => haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, coord.lat, coord.lng)))
              : null)
          };
        })
        .sort((a, b) => (a.nearestKm ?? Number.MAX_SAFE_INTEGER) - (b.nearestKm ?? Number.MAX_SAFE_INTEGER));

      // Gõ tên ấp/xã: khớp kiểu bỏ dấu + khớp từng chữ, "ấp 1" không ăn nhầm "ấp 11".
      const apText = String(window.appState.apText || '').trim();
      const placeMatch = window.F88Priority && typeof window.F88Priority.matchPlace === 'function';
      const xaSelfMatch = !!(apText && placeMatch && window.F88Priority.matchPlace(apText, entry.label, entry.xaphuong));
      const shownApEntries = apText && placeMatch && !xaSelfMatch
        ? apEntries.filter((apEntry) => window.F88Priority.matchPlace(apText, apEntry.label, [apEntry.xaphuong, apEntry.quanhuyen, apEntry.tinhtp]))
        : apEntries;
      if (apText && placeMatch && !xaSelfMatch && !shownApEntries.length) return null;

      const uniqueCustomers = [];
      shownApEntries.forEach((apEntry) => apEntry.customers.forEach((customer) => {
        if (uniqueCustomers.indexOf(customer) === -1) uniqueCustomers.push(customer);
      }));

      const allCoords = shownApEntries.flatMap((apEntry) => apEntry.coords);
      const center = allCoords.length ? {
        lat: allCoords.reduce((sum, coord) => sum + coord.lat, 0) / allCoords.length,
        lng: allCoords.reduce((sum, coord) => sum + coord.lng, 0) / allCoords.length
      } : null;
      const nearestKm = window.appState.currentLocation && center
        ? haversineKm(window.appState.currentLocation.lat, window.appState.currentLocation.lng, center.lat, center.lng)
        : null;
      const fallbackNearestKm = getNearestDistanceForApGroup(uniqueCustomers);

      const totalCustomers = uniqueCustomers.length;
      return {
        ...entry,
        count: totalCustomers,
        coords: allCoords,
        center,
        nearestKm: nearestKm ?? fallbackNearestKm,
        apGroups: shownApEntries
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const left = [a.tinhtp, a.quanhuyen, a.xaphuong].join(' ').localeCompare([b.tinhtp, b.quanhuyen, b.xaphuong].join(' '), 'vi');
      if (left !== 0) return left;
      return (a.nearestKm ?? Number.MAX_SAFE_INTEGER) - (b.nearestKm ?? Number.MAX_SAFE_INTEGER);
    });
}

function renderApGroupCards(entries) {
  const container = document.getElementById('customerCardContainer');
  if (!container) return;

  if (!entries.length) {
    container.innerHTML = '<div class="text-center py-5 text-muted bg-white rounded shadow-sm">Không có xã nào phù hợp với bộ lọc hiện tại.</div>';
    return;
  }

  const expandedKey = window.appState.expandedApGroupKey || null;
  const expandedEntry = expandedKey ? entries.find((entry) => entry.key === expandedKey) : null;

  if (expandedKey && !expandedEntry) {
    window.appState.expandedApGroupKey = null;
    window.appState.expandedApChildKey = null;
  }

  if (expandedEntry && expandedEntry.apGroups && expandedEntry.apGroups.length) {
    const activeChildKey = window.appState.expandedApChildKey || null;
    const childEntry = activeChildKey ? expandedEntry.apGroups.find((apEntry) => apEntry.key === activeChildKey) : null;

    if (activeChildKey && !childEntry) {
      window.appState.expandedApChildKey = null;
    }

    if (childEntry) {
      const customersList = sortApModeCustomers(childEntry.customers);
      const customers = customersList.map((customer, index) => buildCustomerCardHtml(customer, index)).join('');
      container.innerHTML = `
        <div class="mb-2 d-flex gap-2">
          <button class="btn btn-sm btn-outline-secondary" type="button" id="backToApGroupBtn">← Quay lại danh sách ấp</button>
          <button class="btn btn-sm btn-outline-primary fw-bold text-nowrap" type="button" id="askApPhotosBtn">📷 Ảnh cả ấp · ${childEntry.count} khách</button>
        </div>
        ${customers}
      `;

      const askBtn = document.getElementById('askApPhotosBtn');
      if (askBtn) {
        askBtn.addEventListener('click', () => {
          const photos = window.F88Photos;
          if (!photos || typeof photos.openAskBoard !== 'function') {
            showToast('api.js còn cũ – bấm Ctrl+F5 để nạp bảng ảnh hỏi dân.', 'danger');
            return;
          }
          const apTitle = [childEntry.label, childEntry.xaphuong].filter(Boolean).join(' • ');
          const boardOpts = {
            title: apTitle,
            ap: childEntry.label,
            period: window.appState.selectedMonth,
            pool: window.appState.allData
          };
          if (!photos.openAskBoard(childEntry.customers, boardOpts)) {
            showToast('Ấp này chưa có khách nào để hỏi ảnh.', 'warning');
          }
        });
      }

      const backBtn = document.getElementById('backToApGroupBtn');
      if (backBtn) {
        backBtn.addEventListener('click', () => {
          window.appState.expandedApChildKey = null;
          renderApGroupCards(entries);
        });
      }
      return;
    }

    const sortedApGroups = [...expandedEntry.apGroups].sort((a, b) => (a.nearestKm ?? Number.MAX_SAFE_INTEGER) - (b.nearestKm ?? Number.MAX_SAFE_INTEGER));
    const html = sortedApGroups.map((apEntry, index) => {
      const cardClass = index % 2 === 0 ? 'bg-white' : 'bg-light';
      const locationText = [apEntry.xaphuong, apEntry.quanhuyen, apEntry.tinhtp].filter(Boolean).join(' - ');
      const distanceText = apEntry.nearestKm != null ? `${apEntry.nearestKm.toFixed(1)} km` : 'Không có GPS';
      return `
        <div class="customer-card ${cardClass} border-0" data-ap-child="${escapeHtml(apEntry.key)}" style="border-left: 4px solid #198754; border-radius: 10px; margin-bottom: 10px; cursor: pointer;">
          <div class="d-flex justify-content-between align-items-center gap-2">
            <div class="flex-grow-1">
              <div class="fw-bold text-dark">${escapeHtml(apEntry.label || apEntry.key)}</div>
              <div class="small text-secondary">${escapeHtml(locationText)}</div>
            </div>
            <div class="text-end">
              <div class="badge bg-success-subtle text-success border border-success-subtle fw-bold">${apEntry.count} khách</div>
              <div class="small text-dark fw-bold mt-1">${distanceText}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <div class="mb-2">
        <button class="btn btn-sm btn-outline-secondary" type="button" id="backToXaListBtn">← Quay lại danh sách xã</button>
      </div>
      ${html}
    `;

    const backBtn = document.getElementById('backToXaListBtn');
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        window.appState.expandedApGroupKey = null;
        window.appState.expandedApChildKey = null;
        renderApGroupCards(entries);
      });
    }

    container.querySelectorAll('[data-ap-child]').forEach((card) => {
      card.addEventListener('click', () => {
        const apKey = card.getAttribute('data-ap-child');
        const item = expandedEntry.apGroups.find((entry) => entry.key === apKey);
        if (!item || !item.customers.length) return;
        window.appState.expandedApChildKey = apKey;
        renderApGroupCards(entries);
      });
    });
    return;
  }

  const sortedEntries = [...entries].sort((a, b) => (a.nearestKm ?? Number.MAX_SAFE_INTEGER) - (b.nearestKm ?? Number.MAX_SAFE_INTEGER));
  const html = sortedEntries.map((entry, index) => {
    const cardClass = index % 2 === 0 ? 'bg-white' : 'bg-light';
    const locationText = [entry.quanhuyen, entry.tinhtp].filter(Boolean).join(' - ');
    const distanceText = entry.nearestKm != null ? `${entry.nearestKm.toFixed(1)} km` : 'Không có GPS';
    return `
      <div class="customer-card ${cardClass} border-0" data-ap-group="${escapeHtml(entry.key)}" style="border-left: 4px solid #0d6efd; border-radius: 10px; margin-bottom: 10px; cursor: pointer;">
        <div class="d-flex justify-content-between align-items-center gap-2">
          <div class="flex-grow-1">
            <div class="fw-bold text-dark">${escapeHtml(entry.label || entry.xaphuong || entry.key)}</div>
            <div class="small text-secondary">${escapeHtml(locationText)}</div>
          </div>
          <div class="text-end">
            <div class="badge bg-primary-subtle text-primary border border-primary-subtle fw-bold">${entry.count} khách</div>
            <div class="small text-dark fw-bold mt-1">${distanceText}</div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = html;
  container.querySelectorAll('[data-ap-group]').forEach((card) => {
    card.addEventListener('click', () => {
      const xaKey = card.getAttribute('data-ap-group');
      const item = entries.find((entry) => entry.key === xaKey);
      if (!item || !item.apGroups || !item.apGroups.length) return;
      window.appState.expandedApGroupKey = xaKey;
      window.appState.expandedApChildKey = null;
      renderApGroupCards(entries);
    });
  });
}


function reloadCurrentListUi() {
  const month = normalizeMonthKey(window.appState.selectedMonth || '');
  setSyncButtonState('running', 'Đang tải dữ liệu nền...');
  showToast('Đang tải dữ liệu mới ở nền...', 'primary');

  loadCustomerData({ background: false, monthOverride: month, autoRefresh: false });
  setTimeout(() => {
    const cached = readSheetCache(month);
    triggerBackgroundFetchFromSheet({
      month,
      fallbackRows: cached && Array.isArray(cached.data) ? cached.data : (window.appState.allData || [])
    }).catch(() => {});
  }, 150);
}

let filterDebounceTimer = null;

function scheduleFilterData() {
  if (filterDebounceTimer) clearTimeout(filterDebounceTimer);
  filterDebounceTimer = setTimeout(() => {
    filterDebounceTimer = null;
    filterData();
  }, 200);
}

window.scheduleFilterData = scheduleFilterData;

function filterData() {
  if (filterDebounceTimer) {
    clearTimeout(filterDebounceTimer);
    filterDebounceTimer = null;
  }
  window.appState.currentPage = 1;
  const filters = getCurrentRegularFilterState();
  const selectedMonth = filters.selectedMonth;
  const selectedCheck = filters.selectedCheck || '';
  const selectedGpsType = filters.selectedGpsType || 'all';
  const selectedThanhToan = filters.selectedThanhToan || '';
  const selectedTrangThaiHd = filters.selectedTrangThaiHd || '';
  const selectedTimNha = filters.selectedTimNha || '';
  const selectedDoKho = filters.selectedDoKho || '';
  const selectedDeadline = filters.deadlineFilter || '';
  const keyword = filters.keyword.trim().toLowerCase();
  const thuongTru = filters.thuongTru.trim().toLowerCase();
  const provinceType = filters.provinceType || 'all';
  const tamTruType = filters.tamTruType || 'all';
  const gpsFilterType = filters.gpsFilterType || 'all';
  const gpsFilterCheckState = filters.gpsFilterCheckState || '';
  const isRegularFilterActive = !window.appState.gpsFilterEnabled;
  const isGpsFilterActive = window.appState.gpsFilterEnabled && !window.appState.apFilterEnabled;
  const monthRows = getRowsForSelectedMonth();
  if (window.appState.paymentPeriodsData) {
    applyPaymentPeriodsToRows(monthRows, window.appState.paymentPeriodsData);
  }
  const targetStats = window.appState.targetFilterEnabled ? computeTargetStats(monthRows) : null;
  const targetPhase = window.appState.targetFilterEnabled ? getCoveragePhaseInfo(window.appState.selectedMonth || '') : null;
  if (window.appState.priorityFilterEnabled) {
    const prioStats = targetStats || computeTargetStats(monthRows);
    const prioPhase = targetPhase || getCoveragePhaseInfo(window.appState.selectedMonth || '');
    window.appState.priorityCoverageContext = {
      coverageNeeded: prioStats.coverageNeeded,
      spinNeeded: prioStats.spinNeeded,
      beforeDeadline: prioPhase.beforeDeadline
    };
  } else {
    window.appState.priorityCoverageContext = null;
  }
  let hygieneDuplicateKeys = null;
  if (window.appState.hygieneFilter === 'duplicate_gps') {
    hygieneDuplicateKeys = getDuplicateGpsKeys(monthRows);
  }

  let filtered = window.appState.allData.filter((customer) => {
    const rowMonthValue = normalizeMonthKey(customer.month || customer['month'] || customer['Kỳ'] || customer['Ky'] || '');
    const monthMatch = !selectedMonth || rowMonthValue === selectedMonth || normalizeMonthKey(customer['Kỳ'] || customer['Ky'] || '') === selectedMonth;
    if (!monthMatch) return false;

    if (window.appState.hideSettledEnabled && String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim() === 'Đã tất toán') return false;

    if (window.appState.hygieneFilter === 'missing_gps' && hasAnyValidCustomerGps(customer)) return false;
    if (window.appState.hygieneFilter === 'missing_ap') {
      const apNew = String(customer.WARD_HO_KHAU_AP_NEW || customer['WARD_HO_KHAU_AP_NEW'] || '').trim();
      const apOld = String(customer.WARD_HO_KHAU_AP_OLD || customer['WARD_HO_KHAU_AP_OLD'] || '').trim();
      if (apNew || apOld) return false;
    }
    if (window.appState.hygieneFilter === 'duplicate_gps' && hygieneDuplicateKeys) {
      const coord = getCustomerCoord(customer);
      if (!coord) return false;
      const coordKey = coord.lat.toFixed(5) + ',' + coord.lng.toFixed(5);
      if (!hygieneDuplicateKeys.has(coordKey)) return false;
    }

    if (window.appState.dailyPlanFilterEnabled && !isPlannedTodayPending(customer)) return false;

    if (window.appState.priorityFilterEnabled && !hasPriorityClassification(customer)) return false;

    if (window.appState.targetFilterEnabled && targetStats) {
      const monthlyCount = getCustomerMonthlyCheckCount(customer);
      if (targetPhase && targetPhase.beforeDeadline && targetStats.coverageNeeded > 0) {
        // Trước ngày 20: ưu tiên độ phủ (chỉ khách chưa check lần nào).
        if (monthlyCount !== 0) return false;
      } else {
        const needsForCoverage = targetStats.coverageNeeded > 0 && monthlyCount === 0;
        const needsForSpin = targetStats.spinNeeded > 0 && monthlyCount < 2;
        if (!needsForCoverage && !needsForSpin) return false;
      }
    }

    if (isRegularFilterActive) {
      if (selectedCheck) {
        const checkState = getCustomerCheckState(customer);
        const isChecked = checkState.hasGps || checkState.hasAo;

        if (selectedCheck === 'ChuaCheck' && isChecked) return false;
        if (selectedCheck === 'DaCheck' && !isChecked) return false;
        if (selectedCheck === 'DaCheckGps' && !checkState.hasGps) return false;
        if (selectedCheck === 'DaCheckAo' && !checkState.onlyAo) return false;
      }

      if (selectedGpsType && selectedGpsType !== 'all') {
        if (!matchesGpsTypeFilter(customer, selectedGpsType)) return false;
      }

      if (selectedThanhToan) {
        const amount = Number(customer.So_tien_thanh_toan || customer['So_tien_thanh_toan'] || 0);
        const isSettled = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim() === 'Đã tất toán';
        const isPaid = amount >= 500000 || isSettled;
        if (selectedThanhToan === 'chua_thanh_toan' && isPaid) return false;
        if (selectedThanhToan === 'da_thanh_toan_tren_500k' && !isPaid) return false;
      }

      if (selectedTrangThaiHd && !sameFilterText(customer.Trang_thai_hd || customer['Trang_thai_hd'], selectedTrangThaiHd)) return false;
      if (selectedTimNha && !sameFilterText(customer.Trang_thai_tim_nha || customer['Trang_thai_tim_nha'], selectedTimNha)) return false;
      if (selectedDoKho && !sameFilterText(customer.Muc_do_kho || customer['Muc_do_kho'], selectedDoKho)) return false;
      if (selectedDeadline && !matchesDeadlineFilter(customer, selectedDeadline)) return false;

      if (thuongTru) {
        const haystack = [customer.WARD_HO_KHAU, customer.WARD_TAM_TRU, customer['WARD_HO_KHAU'], customer['WARD_TAM_TRU']].join(' ').toLowerCase();
        if (haystack.indexOf(thuongTru) === -1) return false;
      }

      if (provinceType && provinceType !== 'all') {
        const status = getCustomerProvinceLocationStatus(customer);
        if (!status) return false;
        if (provinceType === 'trong_tinh' && !status.isInProvince) return false;
        if (provinceType === 'ngoai_tinh' && status.isInProvince) return false;
      }

      if (tamTruType && tamTruType !== 'all') {
        const tamTruStatus = getCustomerTamTruStatus(customer);
        if (tamTruType === 'co_tam_tru' && !tamTruStatus) return false;
        if (tamTruType === 'khong_tam_tru' && !!tamTruStatus) return false;
      }
    }

    if (isGpsFilterActive) {
      const gpsCheckState = getCustomerCheckState(customer);
      const isChecked = gpsCheckState.hasGps || gpsCheckState.hasAo;

      if (gpsFilterCheckState === 'ChuaCheck' && isChecked) return false;
      if (gpsFilterCheckState === 'DaCheckGps' && !gpsCheckState.hasGps) return false;
      if (gpsFilterCheckState === 'DaCheckAo' && !gpsCheckState.onlyAo) return false;
      if (gpsFilterCheckState === 'DaCheck' && !isChecked) return false;

      if (gpsFilterType && gpsFilterType !== 'all') {
        if (!matchesGpsTypeFilter(customer, gpsFilterType)) return false;
      }

      if (!hasAnyValidCustomerGps(customer)) return false;
    }

    if (keyword) {
      const haystack = [
        customer.Ten_khach_hang,
        customer.so_hd,
        customer['Ten_khach_hang'],
        customer['so_hd'],
        customer.sdt,
        customer['sdt'],
        customer.SHOPNAME,
        customer['SHOPNAME']
      ].join(' ').toLowerCase();
      if (haystack.indexOf(keyword) === -1) return false;
    }

    return true;
  });

  if (window.appState.apFilterEnabled) {
    const apEntries = applyApFilter(filtered);
    autoExpandApSelection(apEntries);
    window.appState.filteredData = filtered;
    const pageControls = document.getElementById('customerPageControls');
    if (pageControls) pageControls.innerHTML = '';
    renderApGroupCards(apEntries);
    updateStats(filtered);
    updateFilterCount();
    renderAppointmentReminders(monthRows);
    renderHygieneStats(monthRows);
    return;
  }

  if (window.appState.priorityFilterEnabled) {
    filtered = [...filtered].sort((a, b) => getCustomerPriorityScore(b) - getCustomerPriorityScore(a));
  }

  if ((window.appState.gpsFilterEnabled || window.appState.apFilterEnabled) && window.appState.currentLocation) {
    filtered = sortRowsByDistance(filtered);
  } else if (window.appState.deadlineSortEnabled && isRegularFilterActive) {
    filtered = sortCustomersByDeadline(filtered);
  }

  if (window.appState.distanceSortEnabled) {
    filtered = sortRowsByDistance(filtered);
  }

  if (window.appState.targetFilterEnabled && window.appState.currentLocation) {
    filtered = sortRowsByDistance(filtered);
  }

  window.appState.filteredData = filtered;
  renderCards(filtered);
  updateStats(filtered);
  updateFilterCount();
  renderAppointmentReminders(monthRows);
  renderHygieneStats(monthRows);
}

function hasOpenCustomerCardForBackgroundSync() {
  const expandedDetails = document.querySelectorAll('.customer-card .collapse:not(.d-none)');
  return expandedDetails.length > 0;
}

function updateStats(data) {
  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  const sourceData = Array.isArray(window.appState.allData) ? window.appState.allData.filter((customer) => {
    const rowMonth = normalizeMonthKey(customer.month || customer['month'] || customer['Kỳ'] || customer['Ky'] || '');
    return !selectedMonth || rowMonth === selectedMonth;
  }) : [];

  const total = sourceData.length;
  const unchecked = sourceData.filter((customer) => {
    const gps = String(customer.Check_GPS || customer['Check_GPS'] || '').trim().toLowerCase();
    const ao = String(customer.Check_Ao || customer['Check_Ao'] || '').trim().toLowerCase();
    return gps === '' && ao === '';
  }).length;

  const todayCheck = sourceData.filter((customer) => hasCheckedToday(customer)).length;

  updateTargetDashboard(sourceData);

  const totalCustEl = document.getElementById('statTotalCust');
  const uncheckedEl = document.getElementById('statUnchecked');
  const todayCheckEl = document.getElementById('statTodayCheck');
  const totalCheckEl = document.getElementById('statTotalCheck');
  const monthNameEl = document.getElementById('statMonthName');
  const periodBadgeEl = document.getElementById('activePeriodBadge');

  if (totalCustEl) totalCustEl.textContent = String(total);
  if (uncheckedEl) uncheckedEl.textContent = String(unchecked);
  if (todayCheckEl) todayCheckEl.textContent = String(todayCheck);
  if (totalCheckEl) totalCheckEl.textContent = String(total - unchecked);
  if (monthNameEl) monthNameEl.textContent = formatMonthLabel(window.appState.selectedMonth || '');
  if (periodBadgeEl) {
    const monthKey = normalizeMonthKey(window.appState.selectedMonth || '');
    periodBadgeEl.textContent = monthKey ? 'Kỳ: ' + formatMonthLabel(monthKey) : 'Chưa chọn kỳ';
    periodBadgeEl.classList.toggle('bg-danger', !monthKey);
    periodBadgeEl.classList.toggle('bg-primary', !!monthKey);
  }
}

function getCustomerCheckState(customer) {
  if (window.F88Check && typeof window.F88Check.getInfo === 'function') return window.F88Check.getInfo(customer);
  const hasGps = String((customer && customer.Check_GPS) || '').trim() !== '';
  const hasAo = String((customer && customer.Check_Ao) || '').trim() !== '';
  const hasMain = String((customer && customer.GPS_Chinh) || '').trim() !== '';
  const isReal = hasGps || hasMain;
  return { hasGps: hasGps, hasAo: hasAo, isReal: isReal, houseFound: isReal, onlyAo: hasAo && !isReal, typeText: isReal ? 'GPS thật' : (hasAo ? 'Ảo' : '') };
}

function getCustomerMonthlyCheckCount(customer) {
  if (!customer) return 0;
  const raw = customer.So_lan_check ?? customer['So_lan_check'] ?? customer.solancheck ?? customer['solancheck'] ?? 0;
  let count = Math.max(0, Math.floor(Number(raw) || 0));
  if (count === 0) {
    const gps = String(customer.Check_GPS || customer['Check_GPS'] || '').trim();
    const ao = String(customer.Check_Ao || customer['Check_Ao'] || '').trim();
    if (gps || ao) count = 1;
  }
  return count;
}

function computeTargetStats(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const totalCustomers = list.length;
  let checkedCustomers = 0;
  let totalChecks = 0;
  list.forEach((customer) => {
    const count = getCustomerMonthlyCheckCount(customer);
    if (count > 0) checkedCustomers += 1;
    totalChecks += Math.min(count, 2);
  });
  const coverageTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 0.95) : 0;
  const spinTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 1.5) : 0;
  const coverageProgressPercent = coverageTarget > 0 ? Math.min(100, (checkedCustomers / coverageTarget) * 100) : 0;
  const spinProgressPercent = spinTarget > 0 ? Math.min(100, (totalChecks / spinTarget) * 100) : 0;
  return {
    totalCustomers,
    checkedCustomers,
    totalChecks,
    coverageTarget,
    coverageNeeded: Math.max(0, coverageTarget - checkedCustomers),
    coveragePercent: totalCustomers > 0 ? (checkedCustomers / totalCustomers) * 100 : 0,
    coverageProgressPercent,
    spinTarget,
    spinNeeded: Math.max(0, spinTarget - totalChecks),
    spinPercent: spinTarget > 0 ? (totalChecks / spinTarget) * 100 : 0,
    spinProgressPercent,
    totalPercent: coverageProgressPercent * 0.5 + spinProgressPercent * 0.5
  };
}

function getDaysRemainingInMonth(monthKey) {
  const normalized = normalizeMonthKey(monthKey || '');
  const match = normalized.match(/^(\d{2})(\d{4})$/);
  if (!match) return null;
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (!month || month < 1 || month > 12) return null;
  const today = dateOnly(new Date());
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0);
  if (today > monthEnd) return 0;
  const startDay = today < monthStart ? monthStart : today;
  return Math.round((dateOnly(monthEnd) - dateOnly(startDay)) / 86400000) + 1;
}

function formatPerDayAverage(value) {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 10) return String(Math.ceil(value));
  return String(Math.ceil(value * 10) / 10);
}

var COVERAGE_PRIORITY_DEADLINE_DAY = 20;

function getCoveragePhaseInfo(monthKey) {
  const normalized = normalizeMonthKey(monthKey || '');
  const match = normalized.match(/^(\d{2})(\d{4})$/);
  if (!match) {
    return { beforeDeadline: false, deadlineDaysLeft: 0, deadlineLabel: '', phaseText: '' };
  }
  const month = Number(match[1]);
  const year = Number(match[2]);
  if (!month || month < 1 || month > 12) {
    return { beforeDeadline: false, deadlineDaysLeft: 0, deadlineLabel: '', phaseText: '' };
  }
  const today = dateOnly(new Date());
  const monthStart = new Date(year, month - 1, 1);
  const monthEnd = new Date(year, month, 0);
  const deadlineLabel = String(COVERAGE_PRIORITY_DEADLINE_DAY).padStart(2, '0') + '/' + String(month).padStart(2, '0');
  if (today > monthEnd) {
    return { beforeDeadline: false, deadlineDaysLeft: 0, deadlineLabel, phaseText: 'Đã qua tháng' };
  }
  if (today < monthStart) {
    return {
      beforeDeadline: true,
      deadlineDaysLeft: COVERAGE_PRIORITY_DEADLINE_DAY,
      deadlineLabel,
      phaseText: 'Ưu tiên độ phủ trước ngày ' + deadlineLabel
    };
  }
  const day = today.getDate();
  if (day < COVERAGE_PRIORITY_DEADLINE_DAY) {
    const deadlineDate = new Date(year, month - 1, COVERAGE_PRIORITY_DEADLINE_DAY);
    const daysLeftToDeadline = Math.round((dateOnly(deadlineDate) - today) / 86400000) + 1;
    return {
      beforeDeadline: true,
      deadlineDaysLeft: daysLeftToDeadline,
      deadlineLabel,
      phaseText: 'Ưu tiên độ phủ trước ngày ' + deadlineLabel + ' (còn ' + daysLeftToDeadline + ' ngày)'
    };
  }
  return {
    beforeDeadline: false,
    deadlineDaysLeft: 0,
    deadlineLabel,
    phaseText: 'Độ phủ + Spin về đích cuối tháng'
  };
}

function updateTargetDashboard(rowsOverride) {
  if (!document.getElementById('targetDashboard')) return;
  const rows = Array.isArray(rowsOverride) ? rowsOverride : getRowsForSelectedMonth();
  const stats = computeTargetStats(rows);
  const daysLeft = getDaysRemainingInMonth(window.appState.selectedMonth || '');
  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };

  setText('targetCoveragePercent', stats.totalCustomers ? (Math.round(stats.coveragePercent * 10) / 10) + '%' : '0%');
  setText('targetCoverageCount', stats.checkedCustomers + '/' + stats.totalCustomers + ' (mục tiêu ' + stats.coverageTarget + ')');
  setText('targetCoverageNeed', stats.coverageNeeded > 0 ? 'Cần thêm ' + stats.coverageNeeded + ' khách' : '✅ Đã đạt độ phủ');
  const coverageNeedEl = document.getElementById('targetCoverageNeed');
  if (coverageNeedEl) {
    coverageNeedEl.classList.toggle('text-danger', stats.coverageNeeded > 0);
    coverageNeedEl.classList.toggle('text-success', stats.coverageNeeded <= 0);
  }

  setText('targetSpinPercent', stats.spinTarget ? (Math.round((stats.totalChecks / stats.spinTarget) * 1000) / 10) + '%' : '0%');
  setText('targetSpinCount', stats.totalChecks + '/' + stats.spinTarget);
  setText('targetSpinNeed', stats.spinNeeded > 0 ? 'Cần thêm ' + stats.spinNeeded + ' lượt' : '✅ Đã đạt spin');
  const spinNeedEl = document.getElementById('targetSpinNeed');
  if (spinNeedEl) {
    spinNeedEl.classList.toggle('text-danger', stats.spinNeeded > 0);
    spinNeedEl.classList.toggle('text-success', stats.spinNeeded <= 0);
  }

  const phase = getCoveragePhaseInfo(window.appState.selectedMonth || '');
  const coverageWeighted = stats.coverageProgressPercent * 0.5;
  const spinWeighted = stats.spinProgressPercent * 0.5;
  setText('targetTotalPercent', (Math.round(stats.totalPercent * 10) / 10) + '%');
  setText('targetCoverageWeighted', (Math.round(coverageWeighted * 10) / 10) + '/50%');
  setText('targetSpinWeighted', (Math.round(spinWeighted * 10) / 10) + '/50%');
  const totalProgress = document.getElementById('targetTotalProgress');
  if (totalProgress) {
    totalProgress.style.width = Math.min(100, Math.max(0, stats.totalPercent)) + '%';
    totalProgress.classList.toggle('bg-success', stats.totalPercent >= 100);
    totalProgress.classList.toggle('bg-warning', stats.totalPercent < 100 && stats.totalPercent >= 50);
    totalProgress.classList.toggle('bg-primary', stats.totalPercent < 50);
  }
  const phaseBadge = document.getElementById('targetCoveragePhase');
  if (phaseBadge) {
    phaseBadge.classList.remove('bg-warning', 'bg-info', 'bg-secondary', 'text-dark', 'text-white');
    if (phase.beforeDeadline) {
      phaseBadge.classList.add('bg-warning', 'text-dark');
    } else if (phase.phaseText === 'Đã qua tháng') {
      phaseBadge.classList.add('bg-secondary', 'text-white');
    } else {
      phaseBadge.classList.add('bg-info', 'text-dark');
    }
    phaseBadge.textContent = phase.phaseText || 'Theo dõi chỉ tiêu';
  }

  if (daysLeft === null) {
    setText('targetDaysLeft', 'Chưa chọn kỳ');
    setText('targetCoveragePerDay', '--');
    setText('targetSpinPerDay', '--');
    updateMoneyKpiDashboard(rows);
    return;
  }
  setText('targetDaysLeft', daysLeft > 0 ? 'Còn ' + daysLeft + ' ngày' : 'Đã hết tháng');

  const coverageDaysLeft = phase.beforeDeadline && phase.deadlineDaysLeft > 0 ? phase.deadlineDaysLeft : daysLeft;
  if (coverageDaysLeft > 0) {
    setText('targetCoveragePerDay', stats.coverageNeeded > 0 ? formatPerDayAverage(stats.coverageNeeded / coverageDaysLeft) : '0');
  } else {
    setText('targetCoveragePerDay', stats.coverageNeeded > 0 ? '—' : '0');
  }
  if (daysLeft > 0) {
    setText('targetSpinPerDay', stats.spinNeeded > 0 ? formatPerDayAverage(stats.spinNeeded / daysLeft) : '0');
  } else {
    setText('targetSpinPerDay', stats.spinNeeded > 0 ? '—' : '0');
  }
  updateMoneyKpiDashboard(rows);
}

var KPI_CONFIG_KEY = 'f88_kpi_config_v1';
var DEFAULT_KPI_CONFIG = { monthlyTarget: 90000000, riskAverage3m: 60000000 };

function parseMoneyValue(value) {
  if (value === undefined || value === null) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const digits = String(value).replace(/[^\d-]/g, '');
  const num = Number(digits);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function formatMoneyVnd(value) {
  return Math.round(Number(value) || 0).toLocaleString('vi-VN') + ' đ';
}

function getCustomerFieldValue(customer, names) {
  if (!customer) return '';
  for (let i = 0; i < names.length; i += 1) {
    const key = names[i];
    if (Object.prototype.hasOwnProperty.call(customer, key)) {
      const value = customer[key];
      if (value !== undefined && value !== null && String(value).trim() !== '') return value;
    }
  }
  const lowerMap = {};
  Object.keys(customer).forEach((key) => { lowerMap[String(key).toLowerCase()] = customer[key]; });
  for (let j = 0; j < names.length; j += 1) {
    const value = lowerMap[String(names[j]).toLowerCase()];
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return '';
}

function getCustomerPrincipalDebt(customer) {
  const raw = getCustomerFieldValue(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc', 'Du no goc']);
  return parseMoneyValue(raw);
}

function getCustomerProfileInfo(customer) {
  const noteCase = String(getCustomerFieldValue(customer, ['Note_case', 'Note case', 'Ghi_chu_case']) || '').trim();
  const bucketOriginal = String(getCustomerFieldValue(customer, ['Bucket_goc', 'Bucket_phan_bo', 'Bucket']) || '').trim();
  const bucketCurrent = String(getCustomerFieldValue(customer, ['Bucket_hien_tai', 'Bucket_phan_bo (2)']) || bucketOriginal || '').trim();
  const nguon = String(getCustomerFieldValue(customer, ['Nguon', 'Nguồn']) || '').trim();
  const product = String(getCustomerFieldValue(customer, ['san_pham', 'Sản phẩm']) || '').trim();
  const cif = String(getCustomerFieldValue(customer, ['CIF_CODE', 'CIF', 'Ma_CIF', 'Mã CIF']) || '').trim();
  const province = String(getCustomerFieldValue(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']) || '').trim();
  const region = String(getCustomerFieldValue(customer, ['REGION_TAM_TRU', 'Vung_Tam_Tru']) || '').trim();
  const totalRecovery = parseMoneyValue(getCustomerFieldValue(customer, [
    'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
  ]));
  const lastPaymentRaw = getCustomerFieldValue(customer, ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối']);
  const lastPaymentDate = parseSheetDateValue(lastPaymentRaw);
  const lyDoKho = String(getCustomerFieldValue(customer, ['Ly_do_kho', 'Lý do khó', 'LyDoKho', 'Loai_kho']) || '').trim();
  const provinceTamTru = String(getCustomerFieldValue(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']) || '').trim();
  const provinceHoKhau = String(getCustomerFieldValue(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru']) || '').trim();
  const provinceShop = String(getCustomerFieldValue(customer, ['PROVINCE_SHOP', 'Tinh_Shop']) || '').trim();
  const rawXeStatus = String(getCustomerFieldValue(customer, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe', 'Trang_thai_xe']) || '').trim();
  const xeStatus = normalizeVehicleStatus(rawXeStatus);
  return {
    noteCase,
    bucket: bucketCurrent,
    bucketOriginal,
    nguon,
    product,
    cif,
    province: provinceTamTru,
    provinceTamTru,
    provinceHoKhau,
    provinceShop,
    xeStatus,
    region,
    totalRecovery,
    lastPaymentDate,
    lyDoKho
  };
}

function normalizePlaceText(value) {
  return String(value == null ? '' : value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function normalizeVehicleStatus(value) {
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

var VEHICLE_PRIORITY_SCORES = {
  'Đã bán xe': -25,
  'Mất xe': -12,
  'Chưa biết': 0,
  'Bị công an giữ xe': 0,
  'Còn xe': 10,
  'Thấy xe ở nhà': 50
};

function getCustomerLocationPriority(customer) {
  const profile = getCustomerProfileInfo(customer);
  const pTam = normalizePlaceText(profile.provinceTamTru);
  const pHo = normalizePlaceText(profile.provinceHoKhau);
  const pShop = normalizePlaceText(profile.provinceShop);
  let sameProvince = false;
  if (pShop && (pTam === pShop || pHo === pShop)) sameProvince = true;
  if (!sameProvince) {
    const legacy = getCustomerProvinceLocationStatus(customer);
    if (legacy && legacy.isInProvince) sameProvince = true;
  }
  let sameTamTru = false;
  const wardTam = normalizePlaceText(customer.WARD_TAM_TRU || customer['WARD_TAM_TRU']);
  const wardHo = normalizePlaceText(customer.WARD_HO_KHAU || customer['WARD_HO_KHAU']);
  if (wardTam && wardHo && wardTam === wardHo) sameTamTru = true;
  else if (pTam && pHo) sameTamTru = pTam === pHo;
  return { sameProvince, sameTamTru };
}

function getCustomerInteractionBonus(customer) {
  const profile = getCustomerProfileInfo(customer);
  const timNha = String(getCustomerFieldValue(customer, ['Trang_thai_tim_nha']) || '').trim();
  const hd = String(getCustomerFieldValue(customer, ['Trang_thai_hd']) || '').trim();
  const doKho = String(getCustomerFieldValue(customer, ['Muc_do_kho']) || '').trim();
  const hasAbility = ['Có khả năng', 'Hẹn Thanh Toán', 'Nhiều khả năng(Hẹn)'].indexOf(hd) !== -1;
  const cooperative = ['Dễ làm việc', 'Trung lập'].indexOf(doKho) !== -1;
  const loc = getCustomerLocationPriority(customer);
  let bonus = 0;
  const tags = [];
  if (loc.sameProvince) {
    bonus += 6;
  }
  if (loc.sameTamTru) {
    bonus += 4;
  }
  if (timNha === 'Gặp khách hàng' && hasAbility) {
    bonus += 8;
    tags.push({ text: '🤝 Gặp khách + có khả năng', cls: 'bg-primary-subtle text-primary-emphasis border-primary-subtle' });
  }
  if (timNha === 'Gặp người thân' && cooperative && hasAbility) {
    bonus += 6;
    tags.push({ text: '👪 Gặp người thân + hợp tác + có khả năng', cls: 'bg-primary-subtle text-primary-emphasis border-primary-subtle' });
  }
  if (profile.xeStatus && VEHICLE_PRIORITY_SCORES.hasOwnProperty(profile.xeStatus)) {
    bonus += VEHICLE_PRIORITY_SCORES[profile.xeStatus];
  }
  if (profile.xeStatus === 'Thấy xe ở nhà') {
    tags.push({ text: '🚗🔥 Thấy xe ở nhà – ưu tiên cao nhất', cls: 'bg-danger text-white border-danger' });
  } else if (profile.xeStatus === 'Còn xe') {
    tags.push({ text: '🚗 Còn xe', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });
  } else if (profile.xeStatus === 'Bị công an giữ xe') {
    tags.push({ text: '🚓 Bị công an giữ xe', cls: 'bg-info-subtle text-info-emphasis border-info-subtle' });
  } else if (profile.xeStatus === 'Mất xe') {
    tags.push({ text: '🚗 Mất xe', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' });
  } else if (profile.xeStatus === 'Đã bán xe') {
    tags.push({ text: '🚗 Đã bán xe', cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle' });
  }
  return Object.assign({ bonus, tags, hasAbility, cooperative }, loc);
}

var MB_SETTLEMENT_SURCHARGE_RATE = 0.05;

function isMbBankCustomer(customer) {
  const profile = getCustomerProfileInfo(customer);
  const key = String(profile.nguon || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  if (!key || key.indexOf('CIMB') !== -1) return false;
  return key.indexOf('MB') === 0 || key.indexOf('NGANHANGMB') !== -1 || key.indexOf('QUANDOI') !== -1;
}

function getCustomerSettlementAmount(customer) {
  const debt = getCustomerPrincipalDebt(customer);
  if (debt <= 0) return 0;
  return Math.round(debt * (isMbBankCustomer(customer) ? 1 + MB_SETTLEMENT_SURCHARGE_RATE : 1));
}

function getCustomerOverdueDays(customer) {
  const raw = getCustomerFieldValue(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han']);
  const num = Number(String(raw == null ? '' : raw).replace(/[^\d.-]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function getCustomerKpiWeight(customer) {
  return getCustomerOverdueDays(customer) > 1200 ? 2 : 1;
}

function getCustomerPaidPeriods(customer) {
  const raw = getCustomerFieldValue(customer, ['So_ky_da_dong', 'So_ky_thanh_toan', 'paid_periods']);
  if (raw === '' || raw === undefined) return null;
  const num = Number(String(raw).replace(/[^\d.-]/g, ''));
  return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : null;
}

function getCustomerPaymentInsight(customer) {
  const debtRaw = getCustomerFieldValue(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc', 'Du no goc']);
  const recoveryRaw = getCustomerFieldValue(customer, [
    'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
  ]);
  const hasDebtData = String(debtRaw == null ? '' : debtRaw).trim() !== '';
  const hasRecoveryData = String(recoveryRaw == null ? '' : recoveryRaw).trim() !== '';
  const debt = hasDebtData ? parseMoneyValue(debtRaw) : 0;
  const totalRecovery = hasRecoveryData ? parseMoneyValue(recoveryRaw) : 0;
  const original = hasDebtData && hasRecoveryData ? debt + totalRecovery : 0;
  const recoveryRatio = original > 0 ? totalRecovery / original : null;
  const paidPeriods = getCustomerPaidPeriods(customer);
  const isLowPriority = paidPeriods !== null && paidPeriods <= 2;
  const canPredict = hasDebtData && hasRecoveryData && debt > 0;
  let intentKey = 'unknown';
  let intentLabel = '';
  if (canPredict) {
    if (isLowPriority && recoveryRatio < 0.2) {
      intentKey = 'bad_intent';
      intentLabel = '⚠️ Nghi vay để giựt';
    } else if (recoveryRatio >= 0.4) {
      intentKey = 'struggling';
      intentLabel = '😥 Đang khó khăn';
    } else if (isLowPriority) {
      intentKey = 'low_priority';
      intentLabel = '⬇️ Đóng ≤2 kỳ – ưu tiên thấp';
    } else if (totalRecovery > 0) {
      intentKey = 'normal';
      intentLabel = '⏳ Đang trả bình thường';
    }
  } else if (isLowPriority) {
    intentKey = 'low_priority';
    intentLabel = '⬇️ Đóng ≤2 kỳ – ưu tiên thấp';
  } else if (hasDebtData && debt === 0 && hasRecoveryData && totalRecovery > 0) {
    intentKey = 'paid_off';
    intentLabel = '✅ Đã trả xong';
  }
  return { debt, hasDebtData, hasRecoveryData, totalRecovery, original, recoveryRatio, paidPeriods, isLowPriority, intentKey, intentLabel };
}

function getCustomerStatusAssessment(customer) {
  const overdueDays = getCustomerOverdueDays(customer);
  const profile = getCustomerProfileInfo(customer);
  const bucket = profile.bucket || '';
  let timeBand = 'Chưa rõ quá hạn';
  if (overdueDays > 0) {
    if (overdueDays <= 120) timeBand = '≤120 ngày';
    else if (overdueDays <= 150) timeBand = '121–150 ngày';
    else if (overdueDays <= 365) timeBand = '151–365 ngày';
    else if (overdueDays <= 1200) timeBand = '366–1200 ngày';
    else timeBand = '>1200 ngày (x2 KPI)';
  }
  const longContract = overdueDays > 1200;
  let bucketBand = '';
  if (bucket) {
    const b = bucket.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (b === 'B5') bucketBand = 'B5 – rủi ro rất cao';
    else if (b === 'B4') bucketBand = 'B4 – rủi ro cao';
    else if (b === 'B3') bucketBand = 'B3 – cần theo dõi';
    else bucketBand = bucket;
  }
  return { overdueDays, timeBand, longContract, bucket, bucketBand, kpiWeight: longContract ? 2 : 1 };
}

function normalizeMatchContractKey(value) {
  return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function normalizeMatchNameText(value) {
  return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, ' ');
}

function applyPaymentPeriodsToRows(rows, periodsData) {
  if (!Array.isArray(rows) || !rows.length || !periodsData) return;
  const byContract = periodsData.byContract || {};
  const byCif = periodsData.byCif || {};
  const byName = periodsData.byName || {};
  rows.forEach((customer) => {
    delete customer.So_ky_da_dong;
    const contract = normalizeMatchContractKey(getCustomerFieldValue(customer, ['so_hd', 'sohd']));
    const cif = normalizeMatchContractKey(getCustomerFieldValue(customer, ['CIF_CODE', 'CIF', 'Ma_CIF']));
    const name = normalizeMatchNameText(getCustomerFieldValue(customer, ['Ten_khach_hang']));
    let count = null;
    if (contract && byContract[contract] !== undefined) count = byContract[contract];
    else if (cif && byCif[cif] !== undefined) count = byCif[cif];
    else if (name && byName[name] !== undefined) count = byName[name];
    // Không có dữ liệu kỳ đã đóng thì để trống (bỏ khỏi tính ưu tiên), không mặc định 0.
    if (count !== null) customer.So_ky_da_dong = count;
  });
}

function getKpiConfig() {
  try {
    const raw = localStorage.getItem(KPI_CONFIG_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const monthlyTarget = parseMoneyValue(parsed && parsed.monthlyTarget);
    const riskAverage3m = parseMoneyValue(parsed && parsed.riskAverage3m);
    return {
      monthlyTarget: monthlyTarget > 0 ? monthlyTarget : DEFAULT_KPI_CONFIG.monthlyTarget,
      riskAverage3m: riskAverage3m > 0 ? riskAverage3m : DEFAULT_KPI_CONFIG.riskAverage3m
    };
  } catch (error) {
    return { monthlyTarget: DEFAULT_KPI_CONFIG.monthlyTarget, riskAverage3m: DEFAULT_KPI_CONFIG.riskAverage3m };
  }
}

function writeKpiConfig(config) {
  try {
    localStorage.setItem(KPI_CONFIG_KEY, JSON.stringify({
      monthlyTarget: parseMoneyValue(config.monthlyTarget) || DEFAULT_KPI_CONFIG.monthlyTarget,
      riskAverage3m: parseMoneyValue(config.riskAverage3m) || DEFAULT_KPI_CONFIG.riskAverage3m
    }));
  } catch (error) {
    console.warn('Không lưu được cài đặt KPI:', error);
  }
}

function fillKpiConfigInputs() {
  const config = getKpiConfig();
  const targetInput = document.getElementById('kpiMonthlyTargetInput');
  const riskInput = document.getElementById('kpiRiskAverageInput');
  if (targetInput && document.activeElement !== targetInput) targetInput.value = String(config.monthlyTarget);
  if (riskInput && document.activeElement !== riskInput) riskInput.value = String(config.riskAverage3m);
}

function toggleKpiConfig() {
  const box = document.getElementById('kpiConfigBox');
  if (!box) return;
  const willShow = box.classList.contains('d-none');
  box.classList.toggle('d-none', !willShow);
  if (willShow) fillKpiConfigInputs();
}

function saveKpiSettings() {
  const targetInput = document.getElementById('kpiMonthlyTargetInput');
  const riskInput = document.getElementById('kpiRiskAverageInput');
  const config = {
    monthlyTarget: targetInput ? parseMoneyValue(targetInput.value) : DEFAULT_KPI_CONFIG.monthlyTarget,
    riskAverage3m: riskInput ? parseMoneyValue(riskInput.value) : DEFAULT_KPI_CONFIG.riskAverage3m
  };
  writeKpiConfig(config);
  fillKpiConfigInputs();
  updateMoneyKpiDashboard(getRowsForSelectedMonth());
  showToast('Đã lưu cài đặt KPI: ' + formatMoneyVnd(getKpiConfig().monthlyTarget) + ' / ngưỡng ' + formatMoneyVnd(getKpiConfig().riskAverage3m) + '.', 'success');
}

function resetKpiSettings() {
  writeKpiConfig(DEFAULT_KPI_CONFIG);
  fillKpiConfigInputs();
  updateMoneyKpiDashboard(getRowsForSelectedMonth());
  showToast('Đã đặt lại KPI mặc định: 90.000.000 đ / 60.000.000 đ.', 'info');
}

window.toggleKpiConfig = toggleKpiConfig;
window.saveKpiSettings = saveKpiSettings;
window.resetKpiSettings = resetKpiSettings;

function getPreviousMonthKeys(monthKey, count) {
  const match = normalizeMonthKey(monthKey || '').match(/^(\d{2})(\d{4})$/);
  if (!match) return [];
  const baseMonth = Number(match[1]);
  const baseYear = Number(match[2]);
  const keys = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    let month = baseMonth - i;
    let year = baseYear;
    while (month <= 0) {
      month += 12;
      year -= 1;
    }
    keys.push(String(month).padStart(2, '0') + year);
  }
  return keys;
}

function sumRowsCollected(rows) {
  return (Array.isArray(rows) ? rows : []).reduce((sum, customer) => {
    return sum + parseMoneyValue(getCustomerFieldValue(customer, ['So_tien_thanh_toan']));
  }, 0);
}

function updateMoneyKpiDashboard(rowsOverride) {
  const rows = Array.isArray(rowsOverride) ? rowsOverride : getRowsForSelectedMonth();
  const config = getKpiConfig();
  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  const collected = sumRowsCollected(rows);
  const target = config.monthlyTarget;
  const riskThreshold = config.riskAverage3m;
  const missing = Math.max(0, target - collected);
  const percent = target > 0 ? (collected / target) * 100 : 0;

  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };
  fillKpiConfigInputs();
  setText('kpiCollected', formatMoneyVnd(collected));
  setText('kpiMonthlyTarget', formatMoneyVnd(target));
  setText('kpiMissing', formatMoneyVnd(missing));
  setText('kpiPercent', target > 0 ? (Math.round(percent * 10) / 10) + '%' : '0%');
  setText('kpiRiskThreshold', formatMoneyVnd(riskThreshold));

  const progress = document.getElementById('kpiMoneyProgress');
  if (progress) {
    progress.style.width = Math.min(100, Math.max(0, percent)) + '%';
    progress.classList.toggle('bg-success', percent >= 100);
    progress.classList.toggle('bg-warning', percent < 100 && percent >= 50);
    progress.classList.toggle('bg-danger', percent < 50);
  }

  const monthKeys = getPreviousMonthKeys(selectedMonth, 3);
  const apiTotals = window.appState.monthlyTotals || {};
  const monthEntries = monthKeys.map((key) => {
    let value = null;
    if (key === selectedMonth) {
      value = collected;
    } else if (Object.prototype.hasOwnProperty.call(apiTotals, key)) {
      value = parseMoneyValue(apiTotals[key]);
    } else {
      const cached = readSheetCache(key);
      if (cached && Array.isArray(cached.data)) value = sumRowsCollected(cached.data);
    }
    return { key, value };
  });
  const availableEntries = monthEntries.filter((entry) => entry.value !== null);
  const avg = availableEntries.length
    ? availableEntries.reduce((sum, entry) => sum + entry.value, 0) / availableEntries.length
    : null;

  setText('kpiAvg3m', avg !== null ? formatMoneyVnd(avg) + ' (' + availableEntries.length + ' tháng)' : '--');
  setText('kpiMonthsBreakdown', monthEntries
    .filter((entry) => entry.value !== null)
    .map((entry) => formatMonthLabel(entry.key) + ': ' + formatMoneyVnd(entry.value))
    .join(' • '));

  const badge = document.getElementById('kpiRiskBadge');
  if (badge) {
    badge.classList.remove('bg-danger', 'bg-warning', 'bg-success', 'bg-secondary', 'text-dark');
    if (avg === null) {
      badge.classList.add('bg-secondary');
      badge.textContent = 'Chưa đủ dữ liệu các tháng';
    } else if (avg < riskThreshold) {
      badge.classList.add('bg-danger');
      badge.textContent = '⚠️ Nguy cơ tháng cuối: TB ' + availableEntries.length + ' tháng ' + formatMoneyVnd(avg) + ' < ' + formatMoneyVnd(riskThreshold);
    } else if (collected < target) {
      badge.classList.add('bg-warning', 'text-dark');
      badge.textContent = '⏳ Chưa đạt KPI tháng, còn thiếu ' + formatMoneyVnd(missing);
    } else {
      badge.classList.add('bg-success');
      badge.textContent = '✅ Đạt KPI tháng';
    }
  }

  const totalDebt = rows.reduce((sum, customer) => sum + getCustomerPrincipalDebt(customer), 0);
  const debtCount = rows.filter((customer) => getCustomerPrincipalDebt(customer) > 0).length;
  setText('kpiDebtSummary', 'Tổng dư nợ gốc kỳ này: ' + formatMoneyVnd(totalDebt) + ' (' + debtCount + '/' + rows.length + ' khách có dư nợ)');
}

async function loadMonthlyTotals() {
  try {
    const result = await window.F88_API.fetch('monthlyTotals');
    if (result && result.success !== false && result.totals && typeof result.totals === 'object') {
      window.appState.monthlyTotals = result.totals;
      updateMoneyKpiDashboard(getRowsForSelectedMonth());
    }
  } catch (error) {
    console.warn('Không tải được tổng thu theo tháng:', error);
  }
}

async function loadPaymentPeriods() {
  try {
    const result = await window.F88_API.fetch('paymentPeriods');
    if (result && result.success !== false && result.byContract) {
      window.appState.paymentPeriodsData = result;
      applyPaymentPeriodsToRows(window.appState.allData, result);
      filterData();
    }
  } catch (error) {
    console.warn('Không tải được số kỳ đã đóng:', error);
  }
}

function getCustomerRowKey(customer) {
  const value = customer && (customer.rowIndex ?? customer['rowIndex']);
  const rowIndex = Number(value ?? 0);
  return Number.isFinite(rowIndex) && rowIndex > 0 ? rowIndex : 0;
}

function findCustomerByRowIndex(rowIndex) {
  const targetRow = Number(rowIndex);
  const lists = [];
  if (Array.isArray(window.appState.filteredData)) lists.push(window.appState.filteredData);
  if (Array.isArray(window.appState.allData)) lists.push(window.appState.allData);

  for (const list of lists) {
    const match = list.find((customer) => getCustomerRowKey(customer) === targetRow);
    if (match) return match;
  }
  return null;
}

function updateCustomerState(rowIndex, patch) {
  const targetRow = Number(rowIndex);
  if (!targetRow) return false;

  let changed = false;
  const applyPatch = (list) => {
    if (!Array.isArray(list)) return false;
    const item = list.find((customer) => getCustomerRowKey(customer) === targetRow);
    if (!item) return false;
    Object.entries(patch).forEach(([key, value]) => {
      item[key] = value;
    });
    changed = true;
    return true;
  };

  applyPatch(window.appState.filteredData);
  applyPatch(window.appState.allData);
  if (changed && typeof updateTargetDashboard === 'function') {
    updateTargetDashboard(getRowsForSelectedMonth());
  }
  return changed;
}

function captureCustomerFieldSnapshot(rowIndex, fields) {
  const customer = findCustomerByRowIndex(rowIndex);
  const snapshot = {};
  if (!customer) return snapshot;
  fields.forEach((field) => {
    snapshot[field] = {
      had: Object.prototype.hasOwnProperty.call(customer, field),
      value: customer[field]
    };
  });
  return snapshot;
}

function restoreCustomerFieldSnapshot(rowIndex, snapshot) {
  const targetRow = Number(rowIndex);
  if (!targetRow || !snapshot) return;
  const fields = Object.keys(snapshot);
  if (!fields.length) return;

  const apply = (list) => {
    if (!Array.isArray(list)) return;
    const item = list.find((customer) => getCustomerRowKey(customer) === targetRow);
    if (!item) return;
    fields.forEach((field) => {
      const meta = snapshot[field];
      if (meta.had) item[field] = meta.value;
      else delete item[field];
    });
  };

  apply(window.appState.filteredData);
  apply(window.appState.allData);
  if (typeof updateTargetDashboard === 'function') {
    updateTargetDashboard(getRowsForSelectedMonth());
  }
}

function patchSheetCacheRow(rowIndex, patch) {
  const targetRow = Number(rowIndex);
  if (!targetRow) return;
  const monthKey = normalizeMonthKey(window.appState.selectedMonth || '');
  const cached = readSheetCache(monthKey);
  if (!cached) return;

  let changed = false;
  cached.data.forEach((row) => {
    if (getCustomerRowKey(row) !== targetRow) return;
    Object.entries(patch || {}).forEach(([field, value]) => {
      if (value === undefined) delete row[field];
      else row[field] = value;
    });
    changed = true;
  });

  if (changed) writeSheetCache(monthKey, cached.data);
}

function nextCustomerSaveVersion(rowIndex, field) {
  if (!window.appState.saveVersions) window.appState.saveVersions = {};
  const versionKey = `${Number(rowIndex)}:${field}`;
  const nextVersion = (window.appState.saveVersions[versionKey] || 0) + 1;
  window.appState.saveVersions[versionKey] = nextVersion;
  return nextVersion;
}

function getCurrentMonthTabName() {
  const raw = window.appState.selectedMonth || document.getElementById('filterMonth')?.value || document.getElementById('gpsFilterMonth')?.value || '';
  return normalizeMonthKey(raw) || 'data';
}

function refreshSingleCustomerCard(rowIndex) {
  const targetRow = Number(rowIndex);
  const list = Array.isArray(window.appState.filteredData) && window.appState.filteredData.length ? window.appState.filteredData : window.appState.allData;
  const customer = list && list.find((item) => getCustomerRowKey(item) === targetRow);
  if (!customer) return false;

  const card = document.querySelector(`.customer-card[data-customer-row="${targetRow}"]`);
  if (!card) return false;

  const openSectionIds = Array.from(card.querySelectorAll('.collapse'))
    .filter((el) => !el.classList.contains('d-none'))
    .map((el) => el.id);
  const gpsDetailsOpen = !!card.querySelector(`#gpsDetails_${targetRow}:not(.d-none)`);

  const index = list.findIndex((item) => getCustomerRowKey(item) === targetRow);
  card.outerHTML = buildCustomerCardHtml(customer, index >= 0 ? index : 0);

  const nextCard = document.querySelector(`.customer-card[data-customer-row="${targetRow}"]`);
  if (!nextCard) return true;

  openSectionIds.forEach((id) => {
    const section = document.getElementById(id);
    if (!section) return;
    section.classList.remove('d-none');
    section.classList.add('show');
  });

  if (gpsDetailsOpen) {
    const gpsDetails = document.getElementById(`gpsDetails_${targetRow}`);
    const gpsToggle = document.getElementById(`gpsToggle_${targetRow}`);
    if (gpsDetails) gpsDetails.classList.remove('d-none');
    if (gpsToggle) gpsToggle.classList.add('d-none');
  }

  syncCardActionButtonStates(nextCard);
  return true;
}

function getStatusBadgeClass(value, type) {
  const safeValue = String(value || '').trim();
  if (!safeValue || safeValue === 'Chưa tìm' || safeValue === 'Chưa biết') return '';

  const lookup = {
    timNha: {
      'Đã tới Ấp': 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
      'Bỏ địa phương': 'bg-danger-subtle text-danger-emphasis border border-danger-subtle',
      'Có người biết': 'bg-info-subtle text-info-emphasis border border-info-subtle',
      'Gặp người thân': 'bg-primary-subtle text-primary-emphasis border border-primary-subtle',
      'Gặp khách hàng': 'bg-success-subtle text-success-emphasis border border-success-subtle'
    },
    hd: {
      'Ăn Giựt': 'bg-danger-subtle text-danger-emphasis border border-danger-subtle',
      'Mất khả năng TT': 'bg-danger-subtle text-danger-emphasis border border-danger-subtle',
      'Đang kẹt tiền': 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
      'Có khả năng': 'bg-success-subtle text-success-emphasis border border-success-subtle',
      'Hẹn Thanh Toán': 'bg-info-subtle text-info-emphasis border border-info-subtle',
      'Nhiều khả năng(Hẹn)': 'bg-primary-subtle text-primary-emphasis border border-primary-subtle',
      'Đã tất toán': 'bg-success-subtle text-success-emphasis border border-success-subtle'
    },
    doKho: {
      'Dễ làm việc': 'bg-success-subtle text-success-emphasis border border-success-subtle',
      'Trung lập': 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
      'Khó Tính': 'bg-orange-subtle text-warning-emphasis border border-warning-subtle',
      'Không hợp tác': 'bg-danger-subtle text-danger-emphasis border border-danger-subtle',
      'Bạo lực': 'bg-dark-subtle text-dark-emphasis border border-dark-subtle'
    }
  };

  return (lookup[type] || {})[safeValue] || 'bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle';
}

function getCustomerCategoryBadges(customer) {
  const badges = [];
  const timNha = String(customer.Trang_thai_tim_nha || customer['Trang_thai_tim_nha'] || '').trim();
  const hd = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim();
  const doKho = String(customer.Muc_do_kho || customer['Muc_do_kho'] || '').trim();

  if (timNha && timNha !== 'Chưa tìm') badges.push({ label: timNha, className: getStatusBadgeClass(timNha, 'timNha') });
  if (hd && hd !== 'Chưa biết') badges.push({ label: hd, className: getStatusBadgeClass(hd, 'hd') });
  if (doKho && doKho !== 'Chưa biết') badges.push({ label: doKho, className: getStatusBadgeClass(doKho, 'doKho') });

  return badges;
}

function parseSheetDateValue(value) {
  const str = String(value || '').trim();
  if (!str) return null;

  const dayMonthYear = str.match(/^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/);
  if (dayMonthYear) {
    const [, day, month, year] = dayMonthYear;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }

  const yearMonthDay = str.match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})\s*$/);
  if (yearMonthDay) {
    const [, year, month, day] = yearMonthDay;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }

  if (/^\d{5}(\.\d+)?$/.test(str)) {
    const serial = Number(str);
    if (serial >= 20000 && serial <= 80000) {
      return new Date(Math.round((serial - 25569) * 86400000));
    }
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function hasCheckedToday(customer) {
  const checkTime = String(customer.Check_Time || customer['Check_Time'] || '').trim();
  if (!checkTime) return false;

  const date = parseSheetDateValue(checkTime);
  if (!date) return false;

  const today = new Date();
  return date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();
}

function formatDateForDisplay(dateValue) {
  const raw = String(dateValue || '').trim();
  if (!raw) return '';
  const date = parseSheetDateValue(raw);
  if (!date) return raw;
  return date.toLocaleDateString('vi-VN');
}

function isPlannedToday(customer) {
  const planValue = formatDateForDisplay(customer.kehoachngay || customer['kehoachngay'] || customer.KehoachNgay || customer['KehoachNgay'] || '');
  if (!planValue) return false;
  const today = new Date().toLocaleDateString('vi-VN');
  return planValue === today;
}

function isPlannedTodayPending(customer) {
  return isPlannedToday(customer) && !hasCheckedToday(customer);
}

function dateOnly(value) {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}

function daysFromToday(date) {
  const today = dateOnly(new Date());
  return Math.round((dateOnly(date) - today) / 86400000);
}

function getAppointmentDate(customer) {
  const raw = customer && (customer.Ngay_hen || customer['Ngay_hen'] || customer['ngay_hen'] || '');
  if (!raw) return null;
  return parseSheetDateValue(raw);
}

function getAppointmentInputValue(customer) {
  const date = getAppointmentDate(customer);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function getCheckedDate(customer) {
  const raw = customer && (customer.Check_Time || customer['Check_Time'] || '');
  if (!raw) return null;
  return parseSheetDateValue(raw);
}

function wasCheckedSince(customer, date) {
  const checkedDate = getCheckedDate(customer);
  if (!checkedDate) return false;
  return dateOnly(checkedDate).getTime() >= dateOnly(date).getTime();
}

function getRowsForSelectedMonth() {
  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  const rows = Array.isArray(window.appState.allData) ? window.appState.allData : [];
  if (!selectedMonth) return rows;
  return rows.filter((customer) => {
    const rowMonth = normalizeMonthKey(customer.month || customer['month'] || customer['Kỳ'] || customer['Ky'] || '');
    return rowMonth === selectedMonth;
  });
}

function sanitizePhoneDigits(phone) {
  return String(phone || '').replace(/[^\d+]/g, '');
}

function buildCallButton(customer, extraClass) {
  const phone = sanitizePhoneDigits(customer && (customer.sdt || customer['sdt'] || ''));
  if (!phone) return '';
  return `<a href="tel:${phone}" class="btn btn-sm btn-outline-success ${extraClass || ''}" onclick="event.stopPropagation()">📞 Gọi</a>`;
}

function hasGpsFieldValue(customer, field) {
  const value = customer[field] || customer[field.toLowerCase()] || customer[field.replace(/_/g, '')] || '';
  return String(value).trim() !== '';
}

function matchesGpsTypeFilter(customer, type) {
  if (!type || type === 'all') return true;
  if (type === 'GPS_CHECK_1_5') {
    return ['GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5'].some((field) => hasGpsFieldValue(customer, field));
  }
  return hasGpsFieldValue(customer, type);
}

function sameFilterText(a, b) {
  return String(a == null ? '' : a).trim().toLowerCase() === String(b == null ? '' : b).trim().toLowerCase();
}

function buildDirectionsButton(customer, extraClass) {
  const coord = getDirectionsCoord(customer || {});
  if (!coord) return '';
  const url = `https://www.google.com/maps/dir/?api=1&destination=${coord.lat},${coord.lng}`;
  return `<a href="${url}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary ${extraClass || ''}" onclick="event.stopPropagation()">🧭 Chỉ đường</a>`;
}

function getAppointmentBadgeHtml(customer) {
  const date = getAppointmentDate(customer);
  if (!date) return '';
  const diff = daysFromToday(date);
  const dateLabel = date.toLocaleDateString('vi-VN');
  let tone = 'bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle';
  let extra = '';
  if (diff < 0) {
    tone = 'bg-danger-subtle text-danger-emphasis border border-danger-subtle';
    extra = ` • trễ ${Math.abs(diff)} ngày`;
  } else if (diff === 0) {
    tone = 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
    extra = ' • hôm nay';
  } else if (diff === 1) {
    tone = 'bg-info-subtle text-info-emphasis border border-info-subtle';
    extra = ' • ngày mai';
  }
  const checked = wasCheckedSince(customer, date);
  return `<span class="badge ${tone}">📆 Hẹn ${escapeHtml(dateLabel)}${extra}${checked ? ' • đã check' : ''}</span>`;
}

function renderAppointmentReminders(rowsOverride) {
  const box = document.getElementById('appointmentReminderBox');
  if (!box) return;

  const overdue = [];
  const todayList = [];
  const tomorrowList = [];

  const sourceRows = Array.isArray(rowsOverride) ? rowsOverride : getRowsForSelectedMonth();
  sourceRows.forEach((customer) => {
    const rowIndex = getCustomerRowKey(customer);
    if (!rowIndex) return;
    const date = getAppointmentDate(customer);
    if (!date) return;
    const diff = daysFromToday(date);
    const checked = wasCheckedSince(customer, date);
    if (diff < 0 && !checked) overdue.push({ customer, date, diff });
    else if (diff === 0) todayList.push({ customer, date, checked });
    else if (diff === 1) tomorrowList.push({ customer, date, checked });
  });

  overdue.sort((a, b) => a.date - b.date);

  if (!overdue.length && !todayList.length && !tomorrowList.length) {
    box.classList.add('d-none');
    box.innerHTML = '';
    return;
  }

  const buildRow = (entry, kind) => {
    const customer = entry.customer;
    const rowIndex = getCustomerRowKey(customer);
    const name = customer.Ten_khach_hang || customer['Ten_khach_hang'] || 'Khách hàng';
    const phone = String(customer.sdt || customer['sdt'] || '').trim();
    const soHd = String(customer.so_hd || customer['so_hd'] || '').trim();
    const metaParts = [`📆 ${entry.date.toLocaleDateString('vi-VN')}`];
    if (kind === 'overdue') metaParts.push(`trễ ${Math.abs(entry.diff)} ngày`);
    if (kind === 'today' && entry.checked) metaParts.push('đã check hôm nay');
    if (phone) metaParts.push('📞 ' + phone);
    if (soHd) metaParts.push('HĐ ' + soHd);
    const removeButton = kind === 'overdue'
      ? `<button class="btn btn-sm btn-outline-danger px-2" type="button" title="Xóa ngày hẹn" onclick="removeAppointmentFromReminder(${rowIndex})">✕</button>`
      : '';
    return `
      <div class="appointment-row">
        <div class="appointment-main">
          <div class="appointment-name">${escapeHtml(name)}</div>
          <div class="appointment-meta">${escapeHtml(metaParts.join(' • '))}</div>
        </div>
        <div class="appointment-actions">
          ${buildCallButton(customer)}
          ${buildDirectionsButton(customer)}
          ${removeButton}
        </div>
      </div>
    `;
  };

  const sections = [];
  if (overdue.length) {
    sections.push(`
      <div class="appointment-section">
        <div class="small fw-bold text-danger mb-1">⏰ Hẹn đã qua, chưa check (${overdue.length})</div>
        ${overdue.map((entry) => buildRow(entry, 'overdue')).join('')}
      </div>`);
  }
  if (todayList.length) {
    sections.push(`
      <div class="appointment-section">
        <div class="small fw-bold text-warning-emphasis mb-1">📅 Hẹn hôm nay (${todayList.length})</div>
        ${todayList.map((entry) => buildRow(entry, 'today')).join('')}
      </div>`);
  }
  if (tomorrowList.length) {
    sections.push(`
      <div class="appointment-section">
        <div class="small fw-bold text-info-emphasis mb-1">📅 Hẹn ngày mai (${tomorrowList.length})</div>
        ${tomorrowList.map((entry) => buildRow(entry, 'tomorrow')).join('')}
      </div>`);
  }

  box.innerHTML = sections.join('');
  box.classList.remove('d-none');
}

async function saveAppointmentDate(rowIndex) {
  const input = document.getElementById(`input_hen_${rowIndex}`);
  const raw = input ? String(input.value || '').trim() : '';
  if (!raw) {
    showToast('Chọn ngày hẹn trước khi lưu.', 'danger');
    return;
  }
  const parts = raw.split('-');
  const displayValue = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : raw;
  const saved = await quickUpdateCustomer(rowIndex, 'Ngay_hen', displayValue);
  if (saved) {
    showToast('Đã lưu ngày hẹn ' + displayValue + '.', 'success');
    renderAppointmentReminders();
  }
}

async function clearAppointmentDate(rowIndex) {
  if (!window.confirm('Xóa ngày hẹn của khách này?')) return;
  const saved = await quickUpdateCustomer(rowIndex, 'Ngay_hen', '');
  if (saved) {
    showToast('Đã xóa ngày hẹn.', 'success');
    renderAppointmentReminders();
  }
}

function removeAppointmentFromReminder(rowIndex) {
  return clearAppointmentDate(rowIndex);
}

function setDistanceSortButtonState(enabled) {
  const button = document.getElementById('distanceSortToggleBtn');
  if (!button) return;
  button.classList.toggle('active', enabled);
  button.classList.toggle('btn-success', enabled);
  button.classList.toggle('btn-outline-success', !enabled);
  const label = button.querySelector('.d-none.d-sm-inline');
  if (label) label.textContent = enabled ? '📍 Gần nhất: BẬT' : '📍 Gần nhất';
}

async function toggleDistanceSortMode() {
  const next = !window.appState.distanceSortEnabled;
  if (next && !window.appState.currentLocation) {
    await locateCurrentPosition();
    if (!window.appState.currentLocation) {
      showToast('Không lấy được vị trí hiện tại để sắp theo khoảng cách.', 'danger');
      return;
    }
  }
  window.appState.distanceSortEnabled = next;
  setDistanceSortButtonState(next);
  filterData();
  showToast(next ? 'Đã sắp khách theo khoảng cách gần nhất.' : 'Đã tắt sắp theo khoảng cách.', 'info');
}

function toggleHideSettled() {
  window.appState.hideSettledEnabled = !window.appState.hideSettledEnabled;
  filterData();
  showToast(window.appState.hideSettledEnabled ? 'Đã ẩn khách đã tất toán khỏi danh sách.' : 'Đang hiển thị lại khách đã tất toán.', 'info');
}

function getDuplicateGpsKeys(rows) {
  const counters = new Map();
  (rows || []).forEach((customer) => {
    const coord = getCustomerCoord(customer);
    if (!coord) return;
    const key = coord.lat.toFixed(5) + ',' + coord.lng.toFixed(5);
    counters.set(key, (counters.get(key) || 0) + 1);
  });
  const duplicates = new Set();
  counters.forEach((count, key) => {
    if (count > 1) duplicates.add(key);
  });
  return duplicates;
}

function sortRowsByDistance(rows) {
  return (rows || [])
    .map((row, index) => ({ row, index, distance: getCustomerDistanceKm(row) }))
    .sort((a, b) => {
      if (a.distance == null && b.distance == null) return a.index - b.index;
      if (a.distance == null) return 1;
      if (b.distance == null) return -1;
      return a.distance - b.distance;
    })
    .map((item) => item.row);
}

function computeHygieneStats(rows) {
  const list = Array.isArray(rows) ? rows : [];
  let missingGps = 0;
  let missingAp = 0;
  list.forEach((customer) => {
    if (!hasAnyValidCustomerGps(customer)) missingGps += 1;
    const apNew = String(customer.WARD_HO_KHAU_AP_NEW || customer['WARD_HO_KHAU_AP_NEW'] || '').trim();
    const apOld = String(customer.WARD_HO_KHAU_AP_OLD || customer['WARD_HO_KHAU_AP_OLD'] || '').trim();
    if (!apNew && !apOld) missingAp += 1;
  });
  const duplicateKeys = getDuplicateGpsKeys(list);
  let duplicateGps = 0;
  list.forEach((customer) => {
    const coord = getCustomerCoord(customer);
    if (!coord) return;
    if (duplicateKeys.has(coord.lat.toFixed(5) + ',' + coord.lng.toFixed(5))) duplicateGps += 1;
  });
  return { missingGps, duplicateGps, missingAp };
}

function renderHygieneStats(rowsOverride) {
  const card = document.getElementById('hygieneCard');
  if (!card || card.classList.contains('d-none')) return;
  const sourceRows = Array.isArray(rowsOverride) ? rowsOverride : getRowsForSelectedMonth();
  const stats = computeHygieneStats(sourceRows);
  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(value);
  };
  setText('hygieneMissingGps', stats.missingGps);
  setText('hygieneDuplicateGps', stats.duplicateGps);
  setText('hygieneMissingAp', stats.missingAp);
}

function toggleHygieneCard(force) {
  const card = document.getElementById('hygieneCard');
  if (!card) return;
  const shouldShow = typeof force === 'boolean' ? force : card.classList.contains('d-none');
  card.classList.toggle('d-none', !shouldShow);
  if (shouldShow) renderHygieneStats();
}

function applyHygieneFilter(value) {
  window.appState.hygieneFilter = value || '';
  filterData();
  const labels = {
    missing_gps: 'Đang lọc khách thiếu GPS.',
    duplicate_gps: 'Đang lọc khách có GPS trùng.',
    missing_ap: 'Đang lọc khách thiếu ấp.'
  };
  showToast(labels[value] || 'Đã bỏ lọc dữ liệu cần dọn.', 'info');
}

function csvEscape(value) {
  const text = String(value == null ? '' : value);
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function getExportFileTag() {
  const month = normalizeMonthKey(window.appState.selectedMonth || '');
  const stamp = new Date().toISOString().slice(0, 10);
  return `${month || 'all'}_${stamp}`;
}

function downloadTextFile(content, filename, mimeType, withBom) {
  const blob = new Blob([withBom ? '\uFEFF' + content : content], { type: mimeType });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

function exportFilteredCsv() {
  const rows = Array.isArray(window.appState.filteredData) ? window.appState.filteredData : [];
  if (!rows.length) {
    showToast('Không có dữ liệu đang lọc để xuất.', 'danger');
    return;
  }
  const fields = [
    'so_hd', 'Ten_khach_hang', 'sdt', 'Trang_thai_hd', 'Trang_thai_tim_nha', 'Muc_do_kho',
    'Ghi_chu', 'Nguoi_lien_he', 'WARD_HO_KHAU', 'WARD_TAM_TRU', 'SHOPNAME',
    'GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5',
    'Check_Ao', 'Check_GPS', 'Check_Time', 'So_lan_check', 'Ngay_qua_han',
    'kehoachngay', 'Ngay_hen', 'So_tien_thanh_toan',
    'Du_no_goc', 'CIF_CODE', 'TOTAL_RECOVERY', 'LAST_DATE', 'Note_case',
    'Bucket_goc', 'Bucket_hien_tai', 'Nguon', 'san_pham', 'PROVINCE_TAM_TRU', 'REGION_TAM_TRU', 'Ly_do_kho',
    'PROVINCE_HO_KHAU', 'Tinh_trang_xe'
  ];
  const lines = [fields.join(',')];
  rows.forEach((row) => {
    lines.push(fields.map((field) => csvEscape(row[field] ?? row[field.toLowerCase()] ?? '')).join(','));
  });
  downloadTextFile(lines.join('\r\n'), `f88_danhsach_${getExportFileTag()}.csv`, 'text/csv;charset=utf-8;', true);
  showToast('Đã xuất ' + rows.length + ' dòng ra CSV.', 'success');
}

function downloadDataBackup() {
  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  const months = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith('f88_sheet_cache_')) continue;
      const monthKey = normalizeMonthKey(key.replace('f88_sheet_cache_', ''));
      if (!monthKey || months[monthKey]) continue;
      const cached = readSheetCache(monthKey);
      if (!cached || !Array.isArray(cached.data) || !cached.data.length) continue;
      months[monthKey] = cached.data;
    }
  } catch (error) {
    console.warn('Không đọc được cache để sao lưu:', error);
  }

  if (selectedMonth && Array.isArray(window.appState.allData) && window.appState.allData.length) {
    months[selectedMonth] = window.appState.allData;
  }

  const monthKeys = Object.keys(months).sort((a, b) => String(b).localeCompare(String(a)));
  if (!monthKeys.length) {
    showToast('Chưa có dữ liệu để sao lưu.', 'danger');
    return;
  }

  const totalRows = monthKeys.reduce((sum, monthKey) => sum + months[monthKey].length, 0);
  const payload = {
    exportedAt: new Date().toISOString(),
    period: selectedMonth || 'all',
    count: totalRows,
    months,
    data: months[selectedMonth] || months[monthKeys[0]]
  };
  downloadTextFile(JSON.stringify(payload, null, 2), `f88_backup_${getExportFileTag()}.json`, 'application/json;charset=utf-8;', false);
  showToast('Đã tải bản sao lưu JSON (' + monthKeys.length + ' kỳ, ' + totalRows + ' dòng).', 'success');
}

function collectCustomerHistory(soHd) {
  const historyMap = new Map();
  const addRow = (monthKey, row) => {
    const normalized = normalizeMonthKey(monthKey);
    if (!normalized || !row) return;
    historyMap.set(normalized, row);
  };

  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith('f88_sheet_cache_')) continue;
    const monthKey = key.replace('f88_sheet_cache_', '');
    if (monthKey === 'all') continue;
    const cached = readSheetCache(monthKey);
    if (!cached || !Array.isArray(cached.data)) continue;
    const row = cached.data.find((item) => String(item.so_hd || item['so_hd'] || '').trim() === soHd);
    if (row) addRow(monthKey, row);
  }

  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  if (selectedMonth) {
    const currentRow = (window.appState.allData || []).find((item) => String(item.so_hd || item['so_hd'] || '').trim() === soHd);
    if (currentRow) addRow(selectedMonth, currentRow);
  }

  return Array.from(historyMap.entries())
    .map(([monthKey, row]) => ({ monthKey, row }))
    .sort((a, b) => String(b.monthKey).localeCompare(String(a.monthKey)));
}

function openCustomerHistory(rowIndex) {
  const customer = findCustomerByRowIndex(rowIndex);
  if (!customer) return;
  const soHd = String(customer.so_hd || customer['so_hd'] || '').trim();
  const name = customer.Ten_khach_hang || customer['Ten_khach_hang'] || 'Khách hàng';
  const headerNode = document.getElementById('customerHistoryHeader');
  const bodyNode = document.getElementById('customerHistoryBody');
  const noteNode = document.getElementById('customerHistoryNote');
  const modalEl = document.getElementById('customerHistoryModal');
  if (!bodyNode || !modalEl) return;

  if (!soHd) {
    if (headerNode) headerNode.textContent = name + ' — chưa có số hợp đồng.';
    bodyNode.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Không tìm được số hợp đồng.</td></tr>';
    if (noteNode) noteNode.textContent = '';
  } else {
    const entries = collectCustomerHistory(soHd);
    if (headerNode) headerNode.textContent = `${name} — HĐ ${soHd} — ${entries.length} kỳ có dữ liệu trên máy`;
    bodyNode.innerHTML = entries.length
      ? entries.map(({ monthKey, row }) => {
        const checkText = [row.Check_Ao, row.Check_GPS].filter(Boolean).join(' / ') || 'Chưa check';
        const appointment = getAppointmentDate(row);
        return `
          <tr>
            <td class="fw-bold">${escapeHtml(formatMonthLabel(monthKey))}</td>
            <td>${escapeHtml(checkText)}</td>
            <td>${appointment ? escapeHtml(appointment.toLocaleDateString('vi-VN')) : '---'}</td>
            <td>${escapeHtml(row.So_lan_check || 0)}</td>
            <td>${escapeHtml(row.Trang_thai_hd || '---')}</td>
            <td>${escapeHtml(row.Ghi_chu || '')}</td>
          </tr>`;
      }).join('')
      : '<tr><td colspan="6" class="text-center text-muted">Chưa có dữ liệu kỳ nào cho khách này trên máy.</td></tr>';
    if (noteNode) noteNode.textContent = 'Chỉ hiển thị các kỳ đã tải trên máy. Mở thêm kỳ ở trang chính để bổ sung lịch sử.';
  }

  if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
}

let customerApModalRowIndex = null;
let customerApInitialNewGps = '';

function readCustomerApField(customer, field) {
  return String((customer && (customer[field] ?? customer[field.toLowerCase()])) ?? '').trim();
}

function isUsableGpsText(value) {
  return /^\s*-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\s*$/.test(String(value || '').trim());
}

function setCustomerApMapLink(linkId, gpsValue) {
  const link = document.getElementById(linkId);
  if (!link) return;
  const usable = isUsableGpsText(gpsValue);
  link.href = usable ? 'https://www.google.com/maps?q=' + encodeURIComponent(String(gpsValue).trim()) : '#';
  link.classList.toggle('disabled', !usable);
}

function updateCustomerApModalMapLinks() {
  const oldInput = document.getElementById('customerApOldGps');
  const newInput = document.getElementById('customerApNewGps');
  setCustomerApMapLink('customerApOldMap', oldInput ? oldInput.value : '');
  setCustomerApMapLink('customerApNewMap', newInput ? newInput.value : '');
}

function openCustomerApModal(rowIndex) {
  const customer = findCustomerByRowIndex(rowIndex);
  const modalEl = document.getElementById('customerApModal');
  if (!customer || !modalEl) return;

  customerApModalRowIndex = Number(rowIndex);
  customerApInitialNewGps = readCustomerApField(customer, 'GPS_AP_NEW');

  const name = customer.Ten_khach_hang || customer['Ten_khach_hang'] || 'Khách hàng';
  const soHd = String(customer.so_hd || customer['so_hd'] || '').trim();
  const header = document.getElementById('customerApHeader');
  if (header) header.textContent = soHd ? `${name} — HĐ ${soHd}` : name;

  const oldAddress = document.getElementById('customerApOldAddress');
  const oldGps = document.getElementById('customerApOldGps');
  const newAddress = document.getElementById('customerApNewAddress');
  const newGps = document.getElementById('customerApNewGps');
  if (oldAddress) oldAddress.value = readCustomerApField(customer, 'WARD_HO_KHAU_AP_OLD');
  if (oldGps) oldGps.value = readCustomerApField(customer, 'GPS_AP_OLD');
  if (newAddress) newAddress.value = readCustomerApField(customer, 'WARD_HO_KHAU_AP_NEW');
  if (newGps) newGps.value = customerApInitialNewGps;

  const newSaveBtn = document.getElementById('customerApNewSaveBtn');
  if (newSaveBtn) {
    newSaveBtn.disabled = false;
    newSaveBtn.textContent = 'Lưu ấp mới (vị trí hiện tại)';
  }

  updateCustomerApModalMapLinks();
  if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
    bootstrap.Modal.getOrCreateInstance(modalEl).show();
  }
}

function hideCustomerApModal() {
  const modalEl = document.getElementById('customerApModal');
  if (modalEl && typeof bootstrap !== 'undefined' && bootstrap.Modal) {
    bootstrap.Modal.getOrCreateInstance(modalEl).hide();
  }
  customerApModalRowIndex = null;
}

function captureCustomerApGps(which) {
  const input = document.getElementById(which === 'old' ? 'customerApOldGps' : 'customerApNewGps');
  if (!input) return;
  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ định vị.', 'danger');
    return;
  }
  navigator.geolocation.getCurrentPosition((position) => {
    input.value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    updateCustomerApModalMapLinks();
    showToast('Đã lấy vị trí hiện tại.');
  }, () => {
    showToast('Không lấy được vị trí hiện tại.', 'danger');
  }, { enableHighAccuracy: true });
}

function requestCurrentGpsValue() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Trình duyệt không hỗ trợ định vị.'));
      return;
    }
    navigator.geolocation.getCurrentPosition((position) => {
      resolve(`${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`);
    }, () => {
      reject(new Error('Không lấy được vị trí hiện tại. Vui lòng cấp quyền GPS.'));
    }, { enableHighAccuracy: true });
  });
}

function syncCustomerApTab(rowIndex, tabName, address, gps) {
  const rawAddress = String(address || '').trim();
  const gpsValue = String(gps || '').trim();
  if (!rawAddress || !gpsValue) return;

  const customer = findCustomerByRowIndex(rowIndex) || {};
  const normalizedAddress = rawAddress.replace(/\s+[-–—]\s+/g, ', ');
  const parsed = parseApAddressString(normalizedAddress, tabName);
  const xa = parsed.xa || readCustomerApField(customer, 'WARD_HO_KHAU');
  const tinh = parsed.tinh || readCustomerApField(customer, 'TINHTP') || 'Cần Thơ';
  if (!parsed.ap || !xa) return;
  if (tabName === 'ap_old' && !parsed.huyen) return;

  const payload = {
    tabName,
    ap: parsed.ap,
    xa,
    huyen: tabName === 'ap_old' ? parsed.huyen : '',
    tinh,
    gps: gpsValue
  };

  window.F88_API.post('saveApLocationEntry', payload).then((result) => {
    if (result && result.success === false) {
      console.warn('Không đồng bộ được ấp lên tab ' + tabName + ':', result.message);
    }
  }).catch((error) => {
    if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
      window.F88Offline.enqueue({ kind: 'apLocation', action: 'saveApLocationEntry', payload });
    } else {
      console.warn('Không đồng bộ được ấp lên tab ' + tabName, error);
    }
  });
}

async function saveCustomerApOld() {
  const rowIndex = customerApModalRowIndex;
  const addressInput = document.getElementById('customerApOldAddress');
  const gpsInput = document.getElementById('customerApOldGps');
  if (!rowIndex || !addressInput || !gpsInput) return;

  const address = addressInput.value.trim();
  const gps = gpsInput.value.trim();
  if (!address) {
    showToast('Vui lòng nhập địa chỉ ấp cũ.', 'danger');
    return;
  }
  if (gps && !isUsableGpsText(gps)) {
    showToast('GPS ấp cũ không hợp lệ, cần dạng "lat, lng".', 'danger');
    return;
  }

  const patch = { WARD_HO_KHAU_AP_OLD: address, GPS_AP_OLD: gps };

  const saved = await quickUpdateCustomerFields(rowIndex, patch);
  if (!saved) return;

  syncCustomerApTab(rowIndex, 'ap_old', address, gps);
  hideCustomerApModal();
  showToast('Đã lưu ấp cũ.', 'success');
}

async function saveCustomerApNew() {
  const rowIndex = customerApModalRowIndex;
  const addressInput = document.getElementById('customerApNewAddress');
  const gpsInput = document.getElementById('customerApNewGps');
  const saveBtn = document.getElementById('customerApNewSaveBtn');
  if (!rowIndex || !addressInput || !gpsInput) return;

  const address = addressInput.value.trim();
  if (!address) {
    showToast('Vui lòng nhập địa chỉ ấp mới.', 'danger');
    return;
  }

  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Đang lấy vị trí...';
  }

  let gps = '';
  try {
    gps = await requestCurrentGpsValue();
  } catch (error) {
    const typed = gpsInput.value.trim();
    if (typed && typed !== customerApInitialNewGps && isUsableGpsText(typed)) {
      gps = typed;
      showToast('Không lấy được GPS hiện tại, dùng GPS đã nhập.', 'warning');
    } else {
      showToast(error.message || 'Không lấy được vị trí hiện tại.', 'danger');
      return;
    }
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Lưu ấp mới (vị trí hiện tại)';
    }
  }

  gpsInput.value = gps;
  updateCustomerApModalMapLinks();

  const saved = await quickUpdateCustomerFields(rowIndex, {
    WARD_HO_KHAU_AP_NEW: address,
    GPS_AP_NEW: gps
  });
  if (!saved) return;

  syncCustomerApTab(rowIndex, 'ap_new', address, gps);
  hideCustomerApModal();
  showToast('Đã lưu ấp mới theo vị trí hiện tại.', 'success');
}

function formatOverdueDays(value) {
  const raw = Number(value);
  if (!Number.isFinite(raw) || raw <= 0) return '0D';

  const years = Math.floor(raw / 365);
  const months = Math.floor((raw % 365) / 30);
  const days = raw - (years * 365 + months * 30);

  const parts = [];
  if (years > 0) parts.push(`${years}Y-`);
  if (months > 0 || parts.length > 0) parts.push(`${months}M-`);
  parts.push(`${days}D`);

  return parts.join('');
}

function parseDueDateDays(value) {
  if (value === null || value === undefined || value === '') return null;

  const numeric = Number(value);
  if (Number.isFinite(numeric) && numeric >= 0) return numeric;

  const text = String(value).trim().toLowerCase().replace(/,/g, '.');
  if (!text) return null;

  const monthMatch = text.match(/(\d+(?:\.\d+)?)\s*(tháng|thang|month|months)/i);
  if (monthMatch) {
    return Number(monthMatch[1]) * 30;
  }

  const yearMatch = text.match(/(\d+(?:\.\d+)?)\s*(năm|nam|year|years)/i);
  if (yearMatch) {
    return Number(yearMatch[1]) * 365;
  }

  const directNumber = Number(text.replace(/[^\d.\-]/g, ''));
  return Number.isFinite(directNumber) ? directNumber : null;
}

function getCustomerDeadlineDays(customer) {
  const candidates = [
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

  for (const candidate of candidates) {
    const value = parseDueDateDays(candidate);
    if (value !== null) return value;
  }

  return null;
}

function matchesDeadlineFilter(customer, filterValue) {
  const deadlineDays = getCustomerDeadlineDays(customer);
  if (filterValue === '' || filterValue === 'all') return true;
  if (deadlineDays === null) return false;

  const monthThreshold = 30;
  if (filterValue === 'duoi_4_thang') return deadlineDays <= 4 * monthThreshold;
  if (filterValue === 'duoi_7_thang') return deadlineDays <= 7 * monthThreshold;
  if (filterValue === 'duoi_1_nam') return deadlineDays <= 365;

  return true;
}

function sortCustomersByDeadline(customers) {
  if (!Array.isArray(customers)) return customers;

  return [...customers].sort((a, b) => {
    const aDays = getCustomerDeadlineDays(a);
    const bDays = getCustomerDeadlineDays(b);
    const aValue = aDays === null ? Number.MAX_SAFE_INTEGER : aDays;
    const bValue = bDays === null ? Number.MAX_SAFE_INTEGER : bDays;
    return aValue - bValue;
  });
}

function getPriorityCategoryValue(rawValue, mapping, fallback = 0) {
  if (!rawValue) return fallback;
  const value = String(rawValue).trim();
  return mapping[value] ?? fallback;
}

function getCustomerPriorityScore(customer) {
  const hd = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim();
  if (hd === 'Đã tất toán') return 0;
  if (window.F88Priority && typeof window.F88Priority.evaluate === 'function') {
    const context = (window.appState && window.appState.priorityCoverageContext) || {};
    return window.F88Priority.evaluate(customer, context).score;
  }
  const timNha = String(customer.Trang_thai_tim_nha || customer['Trang_thai_tim_nha'] || '').trim();
  const doKho = String(customer.Muc_do_kho || customer['Muc_do_kho'] || '').trim();
  const hdScore = getPriorityCategoryValue(hd, { 'Ăn Giựt': 0, 'Mất khả năng TT': 1, 'Không liên lạc được/Né tránh': 1, 'Đang kẹt tiền': 2, 'Có khả năng': 3, 'Hẹn Thanh Toán': 4, 'Nhiều khả năng(Hẹn)': 5 }, 0);
  const timNhaScore = getPriorityCategoryValue(timNha, { 'Chưa tìm': 0, 'Bỏ địa phương': 1, 'Đã tới Ấp': 2, 'Có người biết': 3, 'Gặp người thân': 4, 'Gặp khách hàng': 5 }, 0);
  const doKhoScore = getPriorityCategoryValue(doKho, { 'Bạo lực': 0, 'Không hợp tác': 1, 'Khó Tính': 2, 'Trung lập': 3, 'Dễ làm việc': 4 }, 0);
  return hdScore * 12 + timNhaScore * 8 + doKhoScore * 5;
}

function hasPriorityClassification(customer) {
  const hd = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim();
  if (hd === 'Đã tất toán') return false;
  // Khách chưa check/phân loại vẫn vào ưu tiên để có thể xếp trên khách bị trừ điểm.
  return true;
}

function hasAnyPriorityClassificationValue(customer) {
  const timNha = String(customer.Trang_thai_tim_nha || customer['Trang_thai_tim_nha'] || '').trim();
  const hd = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim();
  const doKho = String(customer.Muc_do_kho || customer['Muc_do_kho'] || '').trim();
  return [timNha, hd, doKho].some((value) => value && value !== 'Chưa tìm' && value !== 'Chưa biết' && value !== 'Đã tất toán');
}

function setDeadlineSortButtonState(enabled) {
  const button = document.getElementById('deadlineSortToggleBtn');
  if (!button) return;

  button.classList.toggle('btn-dark', !!enabled);
  button.classList.toggle('btn-outline-dark', !enabled);
  button.setAttribute('aria-pressed', String(!!enabled));
  button.title = enabled ? 'Bỏ sắp xếp theo ngày tới hạn' : 'Sắp xếp theo ngày tới hạn (thấp trước)';
  const label = button.querySelector('.deadline-sort-label');
  if (label) label.textContent = enabled ? '🕒 Hạn chót: BẬT' : '🕒 Hạn chót';
}

function toggleDeadlineSortMode() {
  const enabled = !window.appState.deadlineSortEnabled;
  window.appState.deadlineSortEnabled = enabled;
  setDeadlineSortButtonState(enabled);
  filterData();
  showToast(enabled ? 'Đã bật sắp xếp ngày tới hạn thấp trước.' : 'Đã tắt sắp xếp ngày tới hạn.', 'info');
}

window.toggleDeadlineSortMode = toggleDeadlineSortMode;

function setPriorityFilterButtonState(enabled) {
  const button = document.getElementById('priorityFilterToggleBtn');
  if (!button) return;

  button.classList.toggle('btn-primary', !!enabled);
  button.classList.toggle('btn-outline-primary', !enabled);
  button.setAttribute('aria-pressed', String(!!enabled));
  button.title = enabled ? 'Bỏ lọc ưu tiên khách đã phân loại' : 'Lọc ưu tiên khách đã phân loại';
  const label = button.querySelector('.priority-filter-label');
  if (label) label.textContent = enabled ? 'Ưu tiên: BẬT' : 'Ưu tiên';
}

function togglePriorityFilterMode() {
  const enabled = !window.appState.priorityFilterEnabled;
  window.appState.priorityFilterEnabled = enabled;
  setPriorityFilterButtonState(enabled);
  filterData();
  showToast(enabled ? 'Đã bật lọc ưu tiên khách đã phân loại.' : 'Đã tắt lọc ưu tiên.', 'info');
}

window.togglePriorityFilterMode = togglePriorityFilterMode;

function setTargetFilterButtonState(enabled) {
  const button = document.getElementById('targetFilterToggleBtn');
  if (!button) return;

  button.classList.toggle('btn-success', !!enabled);
  button.classList.toggle('btn-outline-success', !enabled);
  button.setAttribute('aria-pressed', String(!!enabled));
  button.title = enabled ? 'Bỏ lọc khách cần check theo chỉ tiêu' : 'Lọc khách cần check để đạt chỉ tiêu, sắp theo GPS gần nhất';
  const label = button.querySelector('.target-filter-label');
  if (label) label.textContent = enabled ? '🎯 Chỉ tiêu: BẬT' : '🎯 Chỉ tiêu';
}

async function toggleTargetFilterMode() {
  const enabled = !window.appState.targetFilterEnabled;
  if (enabled && !window.appState.currentLocation) {
    try {
      await locateCurrentPosition();
    } catch (error) {
      console.warn('Không lấy được vị trí cho lọc chỉ tiêu:', error);
    }
  }
  window.appState.targetFilterEnabled = enabled;
  setTargetFilterButtonState(enabled);
  filterData();
  if (!enabled) {
    showToast('Đã tắt lọc chỉ tiêu.', 'info');
    return;
  }
  const hasLocation = !!window.appState.currentLocation;
  showToast(
    hasLocation
      ? 'Đã lọc khách cần check theo chỉ tiêu (gần GPS nhất trước).'
      : 'Đã lọc khách cần check theo chỉ tiêu (chưa có vị trí GPS để sắp gần nhất).',
    hasLocation ? 'info' : 'warning'
  );
}

window.toggleTargetFilterMode = toggleTargetFilterMode;

function buildCustomerCardHtml(customer, index) {
  const name = customer.Ten_khach_hang || customer['Ten_khach_hang'] || 'Khách hàng';
  const soHd = customer.so_hd || customer['so_hd'] || '---';
  const phone = customer.sdt || customer['sdt'] || '';
  const rowIndex = getCustomerRowKey(customer) || Number(customer.rowIndex || customer['rowIndex'] || index + 2);
  const isSettled = String(customer.Trang_thai_hd || customer['Trang_thai_hd'] || '').trim() === 'Đã tất toán';
  const paidAmount = parseMoneyValue(getCustomerFieldValue(customer, ['So_tien_thanh_toan']));
  const paidStr = isSettled
    ? (paidAmount > 0 ? formatMoneyVnd(paidAmount) + ' • Đã tất toán' : 'Đã tất toán')
    : (paidAmount > 0 ? formatMoneyVnd(paidAmount) : 'Chưa thanh toán');
  const principalDebt = getCustomerPrincipalDebt(customer);
  const profile = getCustomerProfileInfo(customer);
  const isMbBank = isMbBankCustomer(customer);
  const settlementAmount = getCustomerSettlementAmount(customer);
  const overdueRaw = Number(customer.Ngay_qua_han ?? customer['Ngay_qua_han'] ?? 0) || 0;
  const ngayQuaHan = overdueRaw > 0 ? `${overdueRaw} (${formatOverdueDays(overdueRaw)})` : '---';
  const checkCount = Number(customer.So_lan_check ?? customer['So_lan_check'] ?? 0) || 0;
  const checkedToday = hasCheckedToday(customer);
  const planTodayPending = isPlannedTodayPending(customer);
  const checkState = getCustomerCheckState(customer);
  const checkBadgeHtml = checkState.isReal
    ? '<span class="badge bg-success text-white border border-success" title="Đã có check GPS nên luôn tính là thật, kể cả các lần check ảo sau này">📍 GPS thật · 🏠 Đã tìm ra nhà</span>'
    : (checkState.hasAo ? '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">🛡️ Check ảo</span>' : '');
  const currentMonth = window.appState.selectedMonth || document.getElementById('filterMonth')?.value || document.getElementById('gpsFilterMonth')?.value || 'Tất cả';
  const summaryAddress = [customer.WARD_HO_KHAU || customer['WARD_HO_KHAU'], customer.WARD_TAM_TRU || customer['WARD_TAM_TRU']].filter(Boolean).join(' • ');
  const shopName = customer.SHOPNAME || customer['SHOPNAME'] || '';
  const provinceStatus = getCustomerProvinceLocationStatus(customer);
  const provinceBadgeHtml = provinceStatus ? `<span class="badge ${provinceStatus.isInProvince ? 'bg-success-subtle text-success-emphasis border border-success-subtle' : 'bg-warning-subtle text-warning-emphasis border border-warning-subtle'}">${provinceStatus.label}</span>` : '';
  const tamTruStatus = getCustomerTamTruStatus(customer);
  const tamTruBadgeHtml = tamTruStatus
    ? `<span class="badge" style="${tamTruStatus.kind === 'same_tam_tru' ? 'background-color:#dcfce7;color:#166534;border:1px solid #86efac;' : 'background-color:#f3e8ff;color:#6d28d9;border:1px solid #d8b4fe;'}">${tamTruStatus.label}</span>`
    : '';
  const categoryBadges = getCustomerCategoryBadges(customer);
  const planBadgeHtml = planTodayPending ? '<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">📅 Kế hoạch hôm nay</span>' : (customer.kehoachngay || customer['kehoachngay'] || customer.KehoachNgay || customer['KehoachNgay'] ? `<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">📅 ${escapeHtml(formatDateForDisplay(customer.kehoachngay || customer['kehoachngay'] || customer.KehoachNgay || customer['KehoachNgay']))}</span>` : '');
  const appointmentBadgeHtml = getAppointmentBadgeHtml(customer);
  const noteText = String(customer.Ghi_chu || customer['Ghi_chu'] || '').trim();
  const noteBadgeHtml = noteText ? `<div class="mt-1"><span class="badge bg-success-subtle text-success border border-success-subtle">📝 ${escapeHtml(noteText.length > 38 ? noteText.slice(0, 38) + '...' : noteText)}</span></div>` : '';
  const customerPhotos = (window.F88Photos && typeof window.F88Photos.getAll === 'function') ? window.F88Photos.getAll(customer, rowIndex) : [];
  const customerPhotoCount = customerPhotos.length;
  const customerPhoto = customerPhotos[0] || '';
  let rowClass = '';
  if (checkState.onlyAo) rowClass = 'row-check-ao';
  if (checkState.hasGps) rowClass = 'row-check-gps';
  if (checkedToday) rowClass += ' row-checked-today';
  const collapseId = 'collapseCard_' + rowIndex;
  const infoCollapseId = 'infoCard_' + rowIndex;
  const checkCollapseId = 'checkCard_' + rowIndex;
  const categoryCollapseId = 'categoryCard_' + rowIndex;
  const paymentCollapseId = 'paymentCard_' + rowIndex;
  const insight = getCustomerPaymentInsight(customer);
  const assessment = getCustomerStatusAssessment(customer);
  const interaction = getCustomerInteractionBonus(customer);
  const paidPeriodsText = insight.paidPeriods === null ? '—' : insight.paidPeriods + ' kỳ';
  const recoveryPercent = insight.recoveryRatio !== null ? (Math.round(insight.recoveryRatio * 1000) / 10) + '%' : '—';
  let intentBadgeClass = 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle';
  if (insight.intentKey === 'bad_intent') intentBadgeClass = 'bg-danger text-white border-danger';
  else if (insight.intentKey === 'struggling') intentBadgeClass = 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
  else if (insight.intentKey === 'low_priority') intentBadgeClass = 'bg-secondary text-white border-secondary';
  else if (insight.intentKey === 'paid_off') intentBadgeClass = 'bg-success-subtle text-success-emphasis border-success-subtle';
  const priorityScoreValue = getCustomerPriorityScore(customer);
  const priorityClassified = hasPriorityClassification(customer);
  let priorityBadgeHtml = '';
  if (priorityClassified) {
    const hasAnyClass = hasAnyPriorityClassificationValue(customer);
    if (!hasAnyClass) {
      priorityBadgeHtml = `<span class="badge bg-light text-dark border" title="Khách chưa phân loại vẫn được xếp ưu tiên theo dữ liệu: ${priorityScoreValue} điểm">⚪ Chưa phân loại (${priorityScoreValue})</span>`;
    } else {
      const priorityTier = priorityScoreValue >= 75
        ? { label: '🔥 Ưu tiên cao', cls: 'bg-danger text-white' }
        : (priorityScoreValue >= 40 ? { label: '⚡ Ưu tiên TB', cls: 'bg-warning text-dark' } : { label: '⬇️ Ưu tiên thấp', cls: 'bg-secondary text-white' });
      priorityBadgeHtml = `<span class="badge ${priorityTier.cls}" title="Điểm ưu tiên (phân loại tối đa 120 + dữ liệu tối đa ±25): ${priorityScoreValue}">${priorityTier.label} (${priorityScoreValue})</span>`;
    }
  }

  return `
    <div class="customer-card ${rowClass}" data-customer-row="${rowIndex}">
      <div class="d-flex justify-content-between align-items-start gap-2">
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex align-items-center gap-2 mb-1 flex-wrap">
            <div class="fw-bold text-primary min-w-0 text-break" style="font-size: 15px; line-height: 1.3;">${escapeHtml(name)}</div>
            ${priorityBadgeHtml}
            <button class="btn btn-sm btn-outline-secondary py-0 px-2 ms-auto flex-shrink-0" type="button" title="Cập nhật ấp cũ / ấp mới" onclick="openCustomerApModal(${rowIndex})">🏡 Ấp</button>
          </div>
          <div class="d-flex align-items-center gap-1 flex-wrap mb-1">
            ${checkedToday ? '<span class="badge bg-success text-white border border-success">✓ hôm nay</span>' : ''}
            <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">📊 ${checkCount} lần</span>
            ${checkBadgeHtml}
            ${overdueRaw > 0 ? `<span class="badge bg-danger-subtle text-danger border border-danger-subtle">⏰ ${escapeHtml(ngayQuaHan)}</span>` : '<span class="badge bg-light text-secondary border border-secondary-subtle">⏰ ---</span>'}
            ${principalDebt > 0 ? `<span class="badge bg-danger text-white">💰 ${escapeHtml(formatMoneyVnd(principalDebt))}${isMbBank ? ' MB+5%' : ''}</span>` : ''}
            ${insight.isLowPriority ? '<span class="badge bg-secondary text-white">⬇️ Ưu tiên thấp (≤2 kỳ)</span>' : ''}
            ${insight.intentLabel ? `<span class="badge border ${intentBadgeClass}">${escapeHtml(insight.intentLabel)}</span>` : ''}
          </div>
          <div class="customer-address mt-1">${escapeHtml(summaryAddress || 'Chưa có địa chỉ')}</div>
          ${(planBadgeHtml || appointmentBadgeHtml) ? `<div class="d-flex gap-1 flex-wrap mt-1">${planBadgeHtml}${appointmentBadgeHtml}</div>` : ''}
          <div class="d-flex gap-1 mt-2 flex-wrap">
            ${buildCallButton(customer)}
            ${buildDirectionsButton(customer)}
            <button class="btn btn-sm btn-outline-secondary" type="button" onclick="openCustomerHistory(${rowIndex})">🕘 Lịch sử</button>
          </div>
        </div>
        <div class="card-action-group">
          <button class="btn btn-sm btn-outline-primary card-action-btn" type="button" title="Check" aria-expanded="false" data-card-section="${checkCollapseId}" onclick="toggleCardSection('${checkCollapseId}', ['${checkCollapseId}', '${infoCollapseId}', '${categoryCollapseId}', '${paymentCollapseId}'])"><span class="btn-label">Check</span><span class="d-inline d-sm-none">✔</span></button>
          <button class="btn btn-sm btn-outline-success card-action-btn" type="button" title="Thanh toán" aria-expanded="false" data-card-section="${paymentCollapseId}" onclick="toggleCardSection('${paymentCollapseId}', ['${checkCollapseId}', '${infoCollapseId}', '${categoryCollapseId}', '${paymentCollapseId}'])"><span class="btn-label">TT</span><span class="d-inline d-sm-none">💰</span></button>
          <button class="btn btn-sm btn-outline-warning card-action-btn" type="button" title="Phân loại" aria-expanded="false" data-card-section="${categoryCollapseId}" onclick="toggleCardSection('${categoryCollapseId}', ['${checkCollapseId}', '${infoCollapseId}', '${categoryCollapseId}', '${paymentCollapseId}'])"><span class="btn-label">Loại</span><span class="d-inline d-sm-none">🏷</span></button>
          <button class="btn btn-sm btn-outline-secondary card-action-btn" type="button" title="Thông tin" aria-expanded="false" data-card-section="${infoCollapseId}" onclick="toggleCardSection('${infoCollapseId}', ['${checkCollapseId}', '${infoCollapseId}', '${categoryCollapseId}', '${paymentCollapseId}'])"><span class="btn-label">Info</span><span class="d-inline d-sm-none">ℹ</span></button>
        </div>
      </div>

      <div class="collapse mt-3 pt-2 border-top d-none" id="${infoCollapseId}">
          <div class="d-flex justify-content-between align-items-center mb-2 gap-2">
            <div class="d-flex align-items-center gap-1">
              <small class="text-muted">HĐ:</small>
              <code class="small">${escapeHtml(soHd)}</code>
              <button class="btn btn-sm btn-link p-0 ms-1" onclick="navigator.clipboard.writeText('${String(soHd).replace(/'/g, "\\'")}').then(() => showToast('Đã copy: ${String(soHd).replace(/'/g, "\\'")}', 'success'))">📋</button>
            </div>
            ${phone ? `<div class="text-secondary small">📞 <b>${escapeHtml(phone)}</b></div>` : ''}
          </div>

          <div class="sub-section text-secondary small">
            ${[
              summaryAddress ? `<div class="mt-1"><b>📍 Địa chỉ:</b> ${escapeHtml(summaryAddress)}</div>` : '',
              shopName ? `<div class="mt-1"><b>🏪 Shop:</b> ${escapeHtml(shopName)}</div>` : '',
              customer.WARD_HO_KHAU_AP_NEW ? `<div class="mt-1"><b class="text-dark">📍 Ấp New:</b> <span id="text_new_${rowIndex}">${escapeHtml(customer.WARD_HO_KHAU_AP_NEW)}</span><button class="btn btn-sm p-0 ms-1 text-primary" onclick="toggleEdit(${rowIndex}, 'apnew')">✏️</button><div id="box_apnew_${rowIndex}" class="d-none mt-1"><div class="input-group input-group-sm"><input type="text" id="input_apnew_${rowIndex}" class="form-control" value="${escapeHtml(customer.WARD_HO_KHAU_AP_NEW || '')}"><button class="btn btn-success" onclick="saveInlineEdit(${rowIndex}, 'WARD_HO_KHAU_AP_NEW', 'input_apnew_${rowIndex}', 'apnew')">Lưu</button><button class="btn btn-secondary" onclick="toggleEdit(${rowIndex}, 'apnew')">Hủy</button></div></div></div>` : '',
              customer.WARD_HO_KHAU_AP_OLD ? `<div class="mt-1"><b class="text-dark">📍 Ấp Old:</b> <span id="text_old_${rowIndex}">${escapeHtml(customer.WARD_HO_KHAU_AP_OLD)}</span><button class="btn btn-sm p-0 ms-1 text-primary" onclick="toggleEdit(${rowIndex}, 'apold')">✏️</button><div id="box_apold_${rowIndex}" class="d-none mt-1"><div class="input-group input-group-sm"><input type="text" id="input_apold_${rowIndex}" class="form-control" value="${escapeHtml(customer.WARD_HO_KHAU_AP_OLD || '')}"><button class="btn btn-success" onclick="saveInlineEdit(${rowIndex}, 'WARD_HO_KHAU_AP_OLD', 'input_apold_${rowIndex}', 'apold')">Lưu</button><button class="btn btn-secondary" onclick="toggleEdit(${rowIndex}, 'apold')">Hủy</button></div></div></div>` : ''
            ].filter(Boolean).join('') || '<div class="text-muted">Không có thông tin thêm</div>'}
          </div>

          <div class="sub-section mt-2">
            <div class="small fw-bold text-secondary mb-1">📷 Ảnh nhận diện khách <span id="indexPhotoCount_${rowIndex}" class="badge bg-light text-dark border">${customerPhotoCount}</span> <span class="fw-normal text-muted">(tối đa ${(window.F88Photos && window.F88Photos.MAX_PHOTOS) || 12} ảnh)</span></div>
            <div class="d-flex flex-wrap gap-2 align-items-start">
              <img id="indexPhoto_${rowIndex}" src="${escapeHtml(customerPhoto || '')}" class="${customerPhoto ? '' : 'd-none'}" style="width:140px;max-height:140px;object-fit:cover;border-radius:8px;border:1px solid #dee2e6;" alt="Ảnh khách" />
              <div id="indexPhotoEmpty_${rowIndex}" class="${customerPhoto ? 'd-none' : ''} small text-muted border rounded p-2">Chưa có ảnh</div>
              <div class="d-flex flex-column gap-1">
                <label class="btn btn-sm btn-outline-secondary mb-0">📷 Thêm ảnh<input type="file" accept="image/*" multiple class="d-none" onchange="handleIndexPhotoUpload(${rowIndex}, this)" /></label>
                <button type="button" id="indexPhotoView_${rowIndex}" class="btn btn-sm btn-outline-primary ${customerPhoto ? '' : 'd-none'}" onclick="openIndexPhotoModal(${rowIndex})">🔍 Xem ảnh (${customerPhotoCount})</button>
                <button type="button" id="indexPhotoDelete_${rowIndex}" class="btn btn-sm btn-outline-danger ${customerPhoto ? '' : 'd-none'}" onclick="deleteIndexPhoto(${rowIndex})">🗑️ Xóa tất cả</button>
              </div>
            </div>
          </div>

          <div class="card-pay-grid mt-2">
            <div class="card-pay-item"><span>💰 Dư nợ gốc</span><b class="text-danger">${principalDebt > 0 ? escapeHtml(formatMoneyVnd(principalDebt)) : '---'}${principalDebt > 0 && isMbBank ? ' (MB +5%)' : ''}</b></div>
            <div class="card-pay-item"><span>💵 Đã thu kỳ này</span><b class="text-success">${escapeHtml(paidStr)}</b></div>
            <div class="card-pay-item"><span>💼 Lũy kế thu / Tỷ lệ</span><b>${profile.totalRecovery > 0 ? escapeHtml(formatMoneyVnd(profile.totalRecovery)) : '---'} <span class="text-muted fw-normal">(${escapeHtml(recoveryPercent)})</span></b></div>
            <div class="card-pay-item"><span>📅 Số kỳ đã đóng</span><b>${escapeHtml(paidPeriodsText)}</b></div>
            <div class="card-pay-item"><span>🕒 TT gần nhất</span><b>${profile.lastPaymentDate ? escapeHtml(profile.lastPaymentDate.toLocaleDateString('vi-VN')) : '---'}</b></div>
            <div class="card-pay-item"><span>⏳ Quá hạn / Bucket</span><b>${escapeHtml(assessment.timeBand)}${assessment.bucketBand ? ' • ' + escapeHtml(assessment.bucketBand) : ''}</b></div>
          </div>
          <div class="card-profile-section">
            <div class="d-flex align-items-center gap-1 flex-wrap">
              ${profile.noteCase ? `<span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle">🏷️ ${escapeHtml(profile.noteCase)}</span>` : ''}
              ${profile.lyDoKho ? `<span class="badge bg-danger-subtle text-danger-emphasis border border-danger-subtle">🚧 ${escapeHtml(profile.lyDoKho)}</span>` : ''}
              ${interaction.tags.map(tag => `<span class="badge border ${tag.cls}">${escapeHtml(tag.text)}</span>`).join('')}
              ${profile.bucket ? `<span class="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle">📦 ${escapeHtml(profile.bucket)}</span>` : ''}
              ${profile.nguon ? `<span class="badge bg-light text-dark border">🔖 ${escapeHtml(profile.nguon)}${isMbBank ? ' • +5% tất toán' : ''}</span>` : ''}
              ${assessment.longContract ? '<span class="badge bg-dark text-white">⚡ HĐ &gt;1200 ngày • x2 KPI</span>' : ''}
              ${provinceBadgeHtml || ''}
              ${tamTruBadgeHtml || ''}
            </div>
            ${categoryBadges.length ? `<div class="customer-badges mt-2">${categoryBadges.map((badge) => `<span class="customer-badge ${badge.className}">${escapeHtml(badge.label)}</span>`).join('')}</div>` : ''}
            ${noteBadgeHtml}
          </div>
        </div>
      </div>

      <div class="collapse mt-2 d-none" id="${categoryCollapseId}">
        <div class="p-2 bg-light rounded border">
          <div class="mb-2">
            <div class="small fw-bold text-success mb-1">📝 Ghi chú:</div>
            <div class="d-flex align-items-center gap-2">
              <span id="text_note_${rowIndex}" class="flex-grow-1 text-secondary small">${escapeHtml(customer.Ghi_chu || '---')}</span>
              <button class="btn btn-sm p-0 ms-1 text-primary" onclick="toggleEdit(${rowIndex}, 'note')">✏️</button>
            </div>
            <div id="box_note_${rowIndex}" class="d-none mt-2">
              <div class="input-group input-group-sm">
                <input type="text" id="input_note_${rowIndex}" class="form-control" value="${escapeHtml(customer.Ghi_chu || '')}">
                <button class="btn btn-success" onclick="saveInlineEdit(${rowIndex}, 'Ghi_chu', 'input_note_${rowIndex}', 'note')">Lưu</button>
                <button class="btn btn-secondary" onclick="toggleEdit(${rowIndex}, 'note')">Hủy</button>
              </div>
            </div>
          </div>
          <div class="row g-2">
            <div class="col-12">
              <label class="small text-muted fw-bold mb-1" title="Mức độ tiếp cận vị trí khách: càng tiếp cận trực tiếp càng ưu tiên cao">Tìm nhà (độ tiếp cận):</label>
              <select class="form-select form-select-sm" onchange="updateFieldAndNotify(${rowIndex}, 'Trang_thai_tim_nha', this.value)">
                <option value="Chưa tìm" ${!customer.Trang_thai_tim_nha || customer.Trang_thai_tim_nha === 'Chưa tìm' ? 'selected' : ''}>⚪ Chưa tìm</option>
                <option value="Đã tới Ấp" ${customer.Trang_thai_tim_nha === 'Đã tới Ấp' ? 'selected' : ''}>🟢 Đã tới Ấp</option>
                <option value="Bỏ địa phương" ${customer.Trang_thai_tim_nha === 'Bỏ địa phương' ? 'selected' : ''}>🟡 Bỏ địa phương</option>
                <option value="Có người biết" ${customer.Trang_thai_tim_nha === 'Có người biết' ? 'selected' : ''}>🔵 Có người biết</option>
                <option value="Gặp người thân" ${customer.Trang_thai_tim_nha === 'Gặp người thân' ? 'selected' : ''}>🟣 Gặp người thân</option>
                <option value="Gặp khách hàng" ${customer.Trang_thai_tim_nha === 'Gặp khách hàng' ? 'selected' : ''}>🟠 Gặp khách hàng</option>
              </select>
              <div class="form-text small">Gặp khách hàng &gt; Gặp người thân &gt; Có người biết &gt; Đã tới Ấp &gt; Bỏ địa phương &gt; Chưa tìm.</div>
            </div>
            <div class="col-12">
              <label class="small text-muted fw-bold mb-1" title="Khả năng/quyết tâm thanh toán: càng sẵn sàng trả càng ưu tiên cao">Khả năng thanh toán:</label>
              <select class="form-select form-select-sm" onchange="updateFieldAndNotify(${rowIndex}, 'Trang_thai_hd', this.value)">
                <option value="Chưa biết" ${!customer.Trang_thai_hd || customer.Trang_thai_hd === 'Chưa biết' ? 'selected' : ''}>⚪ Chưa biết</option>
                <option value="Ăn Giựt" ${customer.Trang_thai_hd === 'Ăn Giựt' ? 'selected' : ''}>⛔ Ăn Giựt</option>
                <option value="Mất khả năng TT" ${customer.Trang_thai_hd === 'Mất khả năng TT' ? 'selected' : ''}>🔴 Mất khả năng TT</option>
                <option value="Không liên lạc được/Né tránh" ${customer.Trang_thai_hd === 'Không liên lạc được/Né tránh' ? 'selected' : ''}>📵 Không liên lạc được/Né tránh</option>
                <option value="Đang kẹt tiền" ${customer.Trang_thai_hd === 'Đang kẹt tiền' ? 'selected' : ''}>🟠 Đang kẹt tiền</option>
                <option value="Có khả năng" ${customer.Trang_thai_hd === 'Có khả năng' ? 'selected' : ''}>🟢 Có khả năng</option>
                <option value="Hẹn Thanh Toán" ${customer.Trang_thai_hd === 'Hẹn Thanh Toán' ? 'selected' : ''}>🔵 Hẹn Thanh Toán (đã chốt ngày)</option>
                <option value="Nhiều khả năng(Hẹn)" ${customer.Trang_thai_hd === 'Nhiều khả năng(Hẹn)' ? 'selected' : ''}>🟣 Nhiều khả năng (hẹn chưa chốt ngày)</option>
                <option value="Đã tất toán" ${customer.Trang_thai_hd === 'Đã tất toán' ? 'selected' : ''}>✅ Đã tất toán</option>
              </select>
              <div class="form-text small">Hẹn Thanh Toán = đã chốt ngày; Nhiều khả năng(Hẹn) = có hứa nhưng chưa chốt ngày; Né tránh = không bắt máy/trốn tránh.</div>
            </div>
            <div class="col-12">
              <label class="small text-muted fw-bold mb-1" title="Thái độ/độ khó làm việc: càng dễ làm việc càng ưu tiên cao">Mức độ khó:</label>
              <select class="form-select form-select-sm" onchange="updateFieldAndNotify(${rowIndex}, 'Muc_do_kho', this.value)">
                <option value="Chưa biết" ${!customer.Muc_do_kho || customer.Muc_do_kho === 'Chưa biết' ? 'selected' : ''}>⚪ Chưa biết</option>
                <option value="Dễ làm việc" ${customer.Muc_do_kho === 'Dễ làm việc' ? 'selected' : ''}>🟢 Dễ làm việc</option>
                <option value="Trung lập" ${customer.Muc_do_kho === 'Trung lập' ? 'selected' : ''}>🟡 Trung lập</option>
                <option value="Khó Tính" ${customer.Muc_do_kho === 'Khó Tính' ? 'selected' : ''}>🟠 Khó Tính</option>
                <option value="Không hợp tác" ${customer.Muc_do_kho === 'Không hợp tác' ? 'selected' : ''}>🔴 Không hợp tác</option>
                <option value="Bạo lực" ${customer.Muc_do_kho === 'Bạo lực' ? 'selected' : ''}>⛔ Bạo lực</option>
              </select>
              <div class="form-text small">Dễ làm việc &gt; Trung lập &gt; Khó Tính &gt; Không hợp tác &gt; Bạo lực.</div>
            </div>
            <div class="col-12">
              <label class="small text-muted fw-bold mb-1">Lý do khó (nếu có):</label>
              <select class="form-select form-select-sm" onchange="updateFieldAndNotify(${rowIndex}, 'Ly_do_kho', this.value)">
                <option value="" ${!profile.lyDoKho ? 'selected' : ''}>— Chưa có —</option>
                <option value="Không có nhà / Địa chỉ sai" ${profile.lyDoKho === 'Không có nhà / Địa chỉ sai' ? 'selected' : ''}>🏚️ Không có nhà / Địa chỉ sai</option>
                <option value="Né tránh / Không liên lạc được" ${profile.lyDoKho === 'Né tránh / Không liên lạc được' ? 'selected' : ''}>📵 Né tránh / Không liên lạc được</option>
                <option value="Tranh chấp / Pháp lý" ${profile.lyDoKho === 'Tranh chấp / Pháp lý' ? 'selected' : ''}>⚖️ Tranh chấp / Pháp lý</option>
                <option value="Không có khả năng tài chính" ${profile.lyDoKho === 'Không có khả năng tài chính' ? 'selected' : ''}>💸 Không có khả năng tài chính</option>
                <option value="Thái độ chống đối" ${profile.lyDoKho === 'Thái độ chống đối' ? 'selected' : ''}>😠 Thái độ chống đối</option>
                <option value="Khác" ${profile.lyDoKho === 'Khác' ? 'selected' : ''}>Khác</option>
              </select>
            </div>
            <div class="col-12">
              <label class="small text-muted fw-bold mb-1" title="Tình trạng xe từ thấp tới cao: Đã bán xe (trừ nhiều nhất) → Mất xe (trừ) → Chưa biết / Bị công an giữ xe (thường) → Còn xe (cộng) → Thấy xe ở nhà (cộng nhiều nhất)">Tình trạng xe:</label>
              <select class="form-select form-select-sm" onchange="updateFieldAndNotify(${rowIndex}, 'Tinh_trang_xe', this.value)">
                <option value="Đã bán xe" ${profile.xeStatus === 'Đã bán xe' ? 'selected' : ''}>🚗 Đã bán xe (trừ điểm nhiều nhất)</option>
                <option value="Mất xe" ${profile.xeStatus === 'Mất xe' ? 'selected' : ''}>🚗 Mất xe (trừ điểm)</option>
                <option value="Chưa biết" ${!profile.xeStatus || profile.xeStatus === 'Chưa biết' ? 'selected' : ''}>— Chưa biết —</option>
                <option value="Bị công an giữ xe" ${profile.xeStatus === 'Bị công an giữ xe' ? 'selected' : ''}>🚓 Bị công an giữ xe</option>
                <option value="Còn xe" ${profile.xeStatus === 'Còn xe' ? 'selected' : ''}>🚗 Còn xe (cộng điểm)</option>
                <option value="Thấy xe ở nhà" ${profile.xeStatus === 'Thấy xe ở nhà' ? 'selected' : ''}>🚗🔥 Thấy xe ở nhà (cộng nhiều nhất)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      <div class="collapse mt-2 d-none" id="${paymentCollapseId}">
        <div class="p-2 bg-light rounded border">
          <div class="small fw-bold text-danger mb-2">👤 Liên hệ:</div>
          <div class="d-flex align-items-center gap-2 mb-2">
            <span id="text_contact_${rowIndex}" class="flex-grow-1 text-secondary small">${escapeHtml(customer.Nguoi_lien_he || '---')}</span>
            <button class="btn btn-sm p-0 ms-1 text-primary" onclick="toggleEdit(${rowIndex}, 'contact')">✏️</button>
          </div>
          <div id="box_contact_${rowIndex}" class="d-none mt-1">
            <div class="input-group input-group-sm">
              <input type="text" id="input_contact_${rowIndex}" class="form-control" value="${escapeHtml(customer.Nguoi_lien_he || '')}">
              <button class="btn btn-danger" onclick="saveInlineEdit(${rowIndex}, 'Nguoi_lien_he', 'input_contact_${rowIndex}', 'contact')">Lưu</button>
              <button class="btn btn-secondary" onclick="toggleEdit(${rowIndex}, 'contact')">Hủy</button>
            </div>
          </div>

          <div class="small fw-bold text-success mt-3 mb-2">💰 Thanh toán:</div>
          <div class="small mb-2">💵 Dư nợ gốc: <strong id="debt_${rowIndex}" class="text-danger">${principalDebt > 0 ? escapeHtml(formatMoneyVnd(principalDebt)) : '---'}</strong>
            ${principalDebt > 0 && isMbBank ? `<span class="badge bg-warning text-dark ms-1">MB +5%</span><br><span class="text-secondary">Tất toán MB: <strong class="text-danger">${escapeHtml(formatMoneyVnd(settlementAmount))}</strong> (gồm +5% = ${escapeHtml(formatMoneyVnd(settlementAmount - principalDebt))})</span>` : ''}
          </div>
          ${(profile.totalRecovery > 0 || profile.lastPaymentDate || profile.cif) ? `<div class="small text-secondary mb-2">
            ${profile.totalRecovery > 0 ? `💼 Đã thu lũy kế: <strong>${escapeHtml(formatMoneyVnd(profile.totalRecovery))}</strong>` : ''}
            ${profile.lastPaymentDate ? `${profile.totalRecovery > 0 ? ' • ' : ''}🕒 TT gần nhất: <strong>${escapeHtml(profile.lastPaymentDate.toLocaleDateString('vi-VN'))}</strong>` : ''}
            ${profile.cif ? `${profile.totalRecovery > 0 || profile.lastPaymentDate ? ' • ' : ''}🆔 CIF: <strong>${escapeHtml(profile.cif)}</strong>` : ''}
            ${profile.region || profile.province ? `<br>🌐 ${escapeHtml([profile.region, profile.province].filter(Boolean).join(' - '))}` : ''}
          </div>` : ''}
          <div class="d-flex align-items-center gap-2 mb-2">
            <span id="text_paid_${rowIndex}" class="flex-grow-1 text-secondary small">${escapeHtml(paidStr)}</span>
            <button class="btn btn-sm p-0 ms-1 text-primary" onclick="toggleEdit(${rowIndex}, 'paid')">✏️</button>
          </div>
          <div class="d-flex gap-1 flex-wrap mb-2">
            <button class="btn btn-sm btn-outline-success fw-bold" type="button" onclick="addQuickPayment(${rowIndex}, 500000)">+500K</button>
            <button class="btn btn-sm btn-outline-success fw-bold" type="button" onclick="addQuickPayment(${rowIndex}, 1000000)">+1Tr</button>
            <button class="btn btn-sm btn-outline-success fw-bold" type="button" onclick="addQuickPayment(${rowIndex}, 2000000)">+2Tr</button>
            ${principalDebt > 0 ? `<button class="btn btn-sm btn-success fw-bold" type="button" onclick="collectFullDebt(${rowIndex})" title="Thu đủ dư nợ gốc${isMbBank ? ' + 5% nguồn MB' : ''} và tất toán">Thu đủ dư nợ${isMbBank ? ' (+5% MB)' : ''}</button>` : ''}
          </div>
          <div id="box_paid_${rowIndex}" class="d-none mt-1">
            <div class="input-group input-group-sm">
              <input type="number" id="input_paid_${rowIndex}" class="form-control" value="${escapeHtml(paidAmount || customer.So_tien_thanh_toan || '')}">
              <button class="btn btn-success" onclick="savePaidAmountInline(${rowIndex})">Lưu</button>
              <button class="btn btn-secondary" onclick="toggleEdit(${rowIndex}, 'paid')">Hủy</button>
            </div>
            <button class="btn btn-warning btn-sm w-100 mt-1 fw-bold" type="button" onclick="settlePaidInline(${rowIndex})">✅ Tất toán hợp đồng</button>
          </div>
        </div>
      </div>

      <div class="collapse mt-2 d-none" id="${checkCollapseId}">
        <div class="p-2 bg-light rounded border">
          <div class="mb-3">
            <div class="small fw-bold mb-1 text-primary">⚡ Xác thực thực địa:</div>
            <div class="d-flex gap-2">
              <button class="btn btn-sm text-white flex-fill" style="background-color: #6f42c1;" onclick="doQuickCheckAo(${rowIndex}, '${String(soHd).replace(/'/g, "\\'")}')">🛡️ Check Áo</button>
              <button class="btn btn-sm btn-success flex-fill" onclick="doQuickCheckGps(${rowIndex}, '${String(soHd).replace(/'/g, "\\'")}')">📍 Check GPS</button>
            </div>
          </div>

          <div class="mb-3">
            <label class="small fw-bold text-secondary mb-1">📆 Ngày hẹn khách:</label>
            <div class="input-group input-group-sm">
              <input type="date" id="input_hen_${rowIndex}" class="form-control" value="${getAppointmentInputValue(customer)}" />
              <button class="btn btn-primary" type="button" onclick="saveAppointmentDate(${rowIndex})">Lưu hẹn</button>
              ${getAppointmentDate(customer) ? `<button class="btn btn-outline-danger" type="button" onclick="clearAppointmentDate(${rowIndex})">Xóa</button>` : ''}
            </div>
          </div>

          <div class="mb-3">
            <button class="btn btn-sm btn-outline-info w-100" type="button" onclick="setCustomerPlanToday(${rowIndex})">📅 Kế hoạch ngày</button>
          </div>

          <div id="gpsToggle_${rowIndex}" class="mb-2">
            <button class="btn btn-sm btn-outline-primary w-100" type="button" onclick="toggleCheckGpsDetails(${rowIndex})">Mở GPS & ưu tiên</button>
          </div>

          <div class="sub-section d-none" id="gpsDetails_${rowIndex}">
            <div class="d-flex justify-content-between align-items-center mb-1">
              <div class="small fw-bold text-primary">🌐 Tọa độ GPS & ưu tiên:</div>
              <button class="btn btn-xs btn-outline-secondary px-2 py-0" type="button" onclick="toggleCheckGpsDetails(${rowIndex})">Ẩn</button>
            </div>
            ${renderGpsInputsMobile(customer)}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderPaginationControls(totalItems) {
  const pageControls = document.getElementById('customerPageControls');
  if (!pageControls) return;

  const totalPages = Math.max(1, Math.ceil(totalItems / (Number(window.appState.pageSize) || 20)));
  const currentPage = Math.min(Math.max(1, Number(window.appState.currentPage || 1)), totalPages);
  window.appState.currentPage = currentPage;

  const pages = [];
  for (let i = 1; i <= totalPages; i += 1) {
    pages.push(`
      <button type="button" class="btn btn-sm ${i === currentPage ? 'btn-primary' : 'btn-outline-primary'}" onclick="goToCustomerPage(${i})">
        ${i}
      </button>
    `);
  }

  if (totalItems <= (Number(window.appState.pageSize) || 20)) {
    pageControls.innerHTML = '';
    return;
  }

  const startItem = (currentPage - 1) * (Number(window.appState.pageSize) || 20) + 1;
  const endItem = Math.min(currentPage * (Number(window.appState.pageSize) || 20), totalItems);

  pageControls.innerHTML = `
    <div class="d-flex justify-content-between align-items-center gap-2 flex-wrap bg-white rounded shadow-sm p-2 mt-2">
      <div class="small text-muted">Hiển thị ${startItem}-${endItem} / ${totalItems} khách</div>
      <div class="btn-group btn-group-sm" role="group">
        <button type="button" class="btn btn-outline-secondary" ${currentPage === 1 ? 'disabled' : ''} onclick="goToCustomerPage(${currentPage - 1})">‹</button>
        ${pages.join('')}
        <button type="button" class="btn btn-outline-secondary" ${currentPage === totalPages ? 'disabled' : ''} onclick="goToCustomerPage(${currentPage + 1})">›</button>
      </div>
    </div>
  `;
}

function goToCustomerPage(page) {
  const pageSize = Number(window.appState.pageSize) || 20;
  const totalItems = Array.isArray(window.appState.filteredData) ? window.appState.filteredData.length : 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  window.appState.currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
  renderCards(window.appState.filteredData || []);
  const container = document.getElementById('customerCardContainer');
  if (container && typeof container.scrollIntoView === 'function') {
    container.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

window.goToCustomerPage = goToCustomerPage;

function renderCards(data) {
  const container = document.getElementById('customerCardContainer');
  if (!container) return;

  if (!data || !data.length) {
    container.innerHTML = '<div class="text-center py-5 text-muted bg-white rounded shadow-sm">Không có dữ liệu phù hợp với bộ lọc.</div>';
    renderPaginationControls(0);
    return;
  }

  const pageSize = Number(window.appState.pageSize) || 20;
  const totalPages = Math.max(1, Math.ceil(data.length / pageSize));
  const currentPage = Math.min(Math.max(1, Number(window.appState.currentPage || 1)), totalPages);
  window.appState.currentPage = currentPage;

  const startIndex = (currentPage - 1) * pageSize;
  const pageData = data.slice(startIndex, startIndex + pageSize);

  container.innerHTML = pageData.map((customer, index) => buildCustomerCardHtml(customer, startIndex + index)).join('');
  renderPaginationControls(data.length);
}

function toggleCheckGpsDetails(rowIndex, forceOpen) {
  const box = document.getElementById(`gpsDetails_${rowIndex}`);
  const toggleButton = document.getElementById(`gpsToggle_${rowIndex}`);
  if (!box) return;

  const isHidden = box.classList.contains('d-none');
  const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : isHidden;

  box.classList.toggle('d-none', !shouldOpen);

  if (toggleButton) {
    toggleButton.classList.toggle('d-none', shouldOpen);
  }
}

function renderGpsInputsMobile(item) {
  let html = '';
  const gpsFields = ['GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5', 'GPS_AP_NEW', 'GPS_AP_OLD'];
  const labels = ['Chính', 'GPS 1', 'GPS 2', 'GPS 3', 'GPS 4', 'GPS 5', 'GPS New', 'GPS Old'];
  const priorityKeys = ['GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5'];
  const activePriorityKey = item.Gps_Uu_Tien || '';

  gpsFields.forEach((key, idx) => {
    const val = item[key] || '';
    const hasData = String(val).includes(',');
    const mapUrl = hasData ? 'https://www.google.com/maps?q=' + encodeURIComponent(String(val)) : '#';
    const mapBtnClass = hasData ? 'btn-danger' : 'btn-outline-secondary disabled';
    const rowIndex = item.rowIndex || item['rowIndex'] || 0;

    let priorityCheckboxHtml = '';
    if (priorityKeys.includes(key)) {
      const isChecked = activePriorityKey === key;
      const isDisabled = activePriorityKey !== '' && !isChecked;
      priorityCheckboxHtml = `
        <div class="input-group-text bg-white" title="Chọn làm vị trí ưu tiên">
          <input class="form-check-input mt-0" type="checkbox" ${isChecked ? 'checked' : ''} ${isDisabled ? 'disabled' : ''} onchange="togglePriorityGps(${rowIndex}, '${key}', this.checked)">
          <span class="ms-1 small text-danger fw-bold" style="font-size:10px">Ưu tiên</span>
        </div>
      `;
    }

    html += `
      <div class="input-group input-group-sm mb-1">
        <span class="input-group-text" style="font-size:11px; width:75px;">${labels[idx]}</span>
        <input type="text" id="input_${rowIndex}_${key}" class="form-control" value="${escapeHtml(val)}" placeholder="Lat, Lng">
        ${priorityCheckboxHtml}
        <button class="btn btn-outline-secondary" type="button" onclick="captureGpsForCustomer(${rowIndex}, 'input_${rowIndex}_${key}')">📍</button>
        <button class="btn btn-primary" type="button" onclick="saveGpsField(${rowIndex}, '${key}')">Lưu</button>
        <a href="${mapUrl}" target="_blank" class="btn ${mapBtnClass}">🗺️</a>
      </div>
    `;
  });

  return html;
}

async function quickUpdateCustomer(rowIndex, fieldName, value) {
  return quickUpdateCustomerFields(rowIndex, { [fieldName]: value });
}

async function quickUpdateCustomerFields(rowIndex, patch) {
  const selectedMonth = normalizeMonthKey(window.appState.selectedMonth || '');
  if (!selectedMonth) {
    showToast('Vui lòng chọn kỳ tháng trước khi sửa dữ liệu.', 'danger');
    return false;
  }
  const currentMonth = selectedMonth;
  const fields = Object.keys(patch || {});
  const periodOnlyFields = ['Check_Ao', 'Check_GPS', 'Check_Time', 'So_lan_check', 'Check_Status', 'Check_Last_Type', 'Updated_At', 'So_tien_thanh_toan', 'kehoachngay', 'Ngay_hen', 'Ngay_qua_han'];
  const snapshot = captureCustomerFieldSnapshot(rowIndex, fields);
  const versions = {};
  fields.forEach((field) => {
    versions[field] = nextCustomerSaveVersion(rowIndex, field);
  });

  updateCustomerState(rowIndex, patch);
  patchSheetCacheRow(rowIndex, patch);
  refreshSingleCustomerCard(rowIndex);

  try {
    const result = await window.F88_API.post('updateCustomer', {
      rowIndex: Number(rowIndex),
      monthTab: currentMonth,
      data: patch
    });
    if (result && result.success === false) {
      throw new Error(result.message || 'Server từ chối cập nhật.');
    }
    return true;
  } catch (error) {
    console.error(error);
    if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
      window.F88Offline.enqueue({
        kind: 'updateCustomer',
        payload: { rowIndex: Number(rowIndex), monthTab: currentMonth, data: patch }
      });
      showToast('Mất mạng: đã lưu trên máy, sẽ tự đồng bộ khi có mạng.', 'warning');
      return true;
    }
    const rollbackSnapshot = {};
    fields.forEach((field) => {
      const versionKey = `${Number(rowIndex)}:${field}`;
      if ((window.appState.saveVersions[versionKey] || 0) === versions[field]) {
        rollbackSnapshot[field] = snapshot[field];
      }
    });

    if (Object.keys(rollbackSnapshot).length) {
      restoreCustomerFieldSnapshot(rowIndex, rollbackSnapshot);
      const rollbackPatch = {};
      Object.entries(rollbackSnapshot).forEach(([field, meta]) => {
        rollbackPatch[field] = meta.had ? meta.value : undefined;
      });
      patchSheetCacheRow(rowIndex, rollbackPatch);
      refreshSingleCustomerCard(rowIndex);
    }

    showToast('Không thể cập nhật khách hàng.', 'danger');
    return false;
  }
}

async function settlePaidInline(rowIndex) {
  const inputEl = document.getElementById(`input_paid_${rowIndex}`);
  const inputValue = inputEl ? inputEl.value.trim() : '';
  const currentCustomer = findCustomerByRowIndex(rowIndex) || {};
  const amountValue = inputValue || String(currentCustomer.So_tien_thanh_toan || '').trim();
  const amountNumber = Number(amountValue) || 0;
  const amountText = amountNumber > 0 ? ` với số tiền ${amountNumber.toLocaleString()} VNĐ` : '';

  if (!window.confirm(`Xác nhận tất toán hợp đồng này${amountText}?`)) return;

  const patch = { Trang_thai_hd: 'Đã tất toán' };
  if (inputValue) patch.So_tien_thanh_toan = amountNumber;

  toggleEdit(rowIndex, 'paid');
  const saved = await quickUpdateCustomerFields(rowIndex, patch);
  if (saved) {
    showToast('Đã tất toán hợp đồng!', 'success');
  }
}

async function setCustomerPlanToday(rowIndex) {
  const currentMonth = getCurrentMonthTabName();
  if (!currentMonth || currentMonth === 'data') {
    showToast('Vui lòng chọn kỳ tháng trước khi gán kế hoạch ngày.', 'danger');
    return;
  }

  const currentCustomer = findCustomerByRowIndex(rowIndex) || {};
  const todayValue = new Date().toLocaleDateString('vi-VN');
  const todayPlanValue = String(currentCustomer.kehoachngay || currentCustomer['kehoachngay'] || currentCustomer.KehoachNgay || currentCustomer['KehoachNgay'] || '').trim();
  const isAlreadyToday = todayPlanValue === todayValue;
  const nextValue = isAlreadyToday ? '' : todayValue;

  const saved = await quickUpdateCustomer(rowIndex, 'kehoachngay', nextValue);
  if (saved) {
    closeAllCardSectionsForRow(rowIndex);
    if (window.appState.dailyPlanFilterEnabled) filterData();
    showToast(isAlreadyToday ? 'Đã xóa kế hoạch ngày hôm nay.' : 'Đã gán kế hoạch ngày hôm nay.', 'success');
  }
}

async function doQuickCheckAo(rowIndex, soHd) {
  const currentMonth = getCurrentMonthTabName();
  if (!currentMonth || currentMonth === 'data') {
    showToast('Vui lòng chọn kỳ tháng trước khi check.', 'danger');
    return;
  }

  const existing = findCustomerByRowIndex(rowIndex) || {};
  const nextCount = (Number(existing.So_lan_check ?? existing['So_lan_check'] ?? 0) || 0) + 1;
  const checkTime = new Date().toLocaleDateString('vi-VN');
  const checkPatch = { Check_Ao: 'Đã Check Áo', Check_Time: checkTime, So_lan_check: nextCount };
  const beforeSnapshot = captureCustomerFieldSnapshot(rowIndex, Object.keys(checkPatch));

  updateCustomerState(rowIndex, checkPatch);
  patchSheetCacheRow(rowIndex, checkPatch);
  refreshSingleCustomerCard(rowIndex);
  showToast('Đang check áo...', 'primary');
  const keepReal = getCustomerCheckState(existing).isReal;

  const updatePayload = {
    rowIndex: Number(rowIndex),
    monthTab: currentMonth,
    data: { Check_Ao: 'Đã Check Áo', Check_Time: checkTime }
  };
  const checkPayload = {
    soHd,
    rowIndex: Number(rowIndex),
    monthTab: currentMonth,
    type: 'AO',
    absoluteCount: nextCount
  };

  try {
    await window.F88_API.post('updateCustomer', updatePayload);
    await window.F88_API.post('recordCheckMonth', checkPayload);
    showToast('Đã check áo thành công' + (keepReal ? ' • khách vẫn 📍GPS thật / 🏠đã tìm ra nhà' : ''), 'success');
  } catch (error) {
    console.error(error);
    if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
      window.F88Offline.enqueue({ kind: 'check', updatePayload, checkPayload });
      showToast('Mất mạng: đã lưu check áo trên máy, sẽ đồng bộ sau.', 'warning');
    } else {
      restoreCustomerFieldSnapshot(rowIndex, beforeSnapshot);
      const rollbackPatch = {};
      Object.entries(beforeSnapshot).forEach(([field, meta]) => {
        rollbackPatch[field] = meta.had ? meta.value : undefined;
      });
      patchSheetCacheRow(rowIndex, rollbackPatch);
      refreshSingleCustomerCard(rowIndex);
      showToast('Check áo thất bại.', 'danger');
    }
  }
  renderAppointmentReminders();
}

async function doQuickCheckGps(rowIndex, soHd) {
  const currentMonth = getCurrentMonthTabName();
  if (!currentMonth || currentMonth === 'data') {
    showToast('Vui lòng chọn kỳ tháng trước khi check.', 'danger');
    return;
  }

  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ định vị.', 'danger');
    return;
  }

  showToast('Đang lấy vị trí GPS...', 'primary');

  navigator.geolocation.getCurrentPosition(async (position) => {
    const gps = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    const existing = findCustomerByRowIndex(rowIndex) || {};
    const nextCount = (Number(existing.So_lan_check ?? existing['So_lan_check'] ?? 0) || 0) + 1;
    const checkTime = new Date().toLocaleDateString('vi-VN');
    const checkPatch = {
      Check_GPS: 'Đã Check GPS',
      Check_Time: checkTime,
      GPS_Chinh: gps,
      So_lan_check: nextCount
    };
    const beforeSnapshot = captureCustomerFieldSnapshot(rowIndex, Object.keys(checkPatch));

    updateCustomerState(rowIndex, checkPatch);
    patchSheetCacheRow(rowIndex, checkPatch);
    refreshSingleCustomerCard(rowIndex);
    showToast('Đang lưu check GPS...', 'primary');

    const updatePayload = {
      rowIndex: Number(rowIndex),
      monthTab: currentMonth,
      data: { Check_GPS: 'Đã Check GPS', Check_Time: checkTime, GPS_Chinh: gps }
    };
    const checkPayload = {
      soHd,
      rowIndex: Number(rowIndex),
      monthTab: currentMonth,
      type: 'GPS',
      absoluteCount: nextCount
    };

    try {
      await window.F88_API.post('updateCustomer', updatePayload);
      await window.F88_API.post('recordCheckMonth', checkPayload);
      showToast('Đã check GPS thành công', 'success');
    } catch (error) {
      console.error(error);
      if (window.F88Offline && window.F88Offline.isNetworkError(error)) {
        window.F88Offline.enqueue({ kind: 'check', updatePayload, checkPayload });
        showToast('Mất mạng: đã lưu check GPS trên máy, sẽ đồng bộ sau.', 'warning');
      } else {
        restoreCustomerFieldSnapshot(rowIndex, beforeSnapshot);
        const rollbackPatch = {};
        Object.entries(beforeSnapshot).forEach(([field, meta]) => {
          rollbackPatch[field] = meta.had ? meta.value : undefined;
        });
        patchSheetCacheRow(rowIndex, rollbackPatch);
        refreshSingleCustomerCard(rowIndex);
        showToast('Check GPS thất bại.', 'danger');
      }
    }
    renderAppointmentReminders();
  }, () => {
    showToast('Không lấy được vị trí hiện tại.', 'danger');
  }, { enableHighAccuracy: true });
}

function captureGpsForCustomer(rowIndex, inputId) {
  if (!navigator.geolocation) {
    showToast('Trình duyệt không hỗ trợ định vị.', 'danger');
    return;
  }

  navigator.geolocation.getCurrentPosition((position) => {
    const value = `${position.coords.latitude.toFixed(6)}, ${position.coords.longitude.toFixed(6)}`;
    const input = document.getElementById(inputId);
    if (input) input.value = value;
    showToast('Đã lấy GPS hiện tại');
  }, () => {
    showToast('Không lấy được vị trí hiện tại.', 'danger');
  }, { enableHighAccuracy: true });
}

async function saveQuickGps(rowIndex, inputId, fieldName) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const value = input.value.trim();
  const saved = await quickUpdateCustomer(rowIndex, fieldName, value);
  if (saved) {
    showToast('Đã lưu GPS thành công');
    if (window.appState.filteredData && window.appState.filteredData.length) {
      filterData();
    }
  }
}

function closeNestedGpsDetailsForRow(rowIndex) {
  const details = document.getElementById(`gpsDetails_${rowIndex}`);
  const toggleButton = document.getElementById(`gpsToggle_${rowIndex}`);
  if (details) details.classList.add('d-none');
  if (toggleButton) toggleButton.classList.remove('d-none');
}

function closeAllInlineEditBoxesForRow(rowIndex) {
  const rowTypes = ['apnew', 'apold', 'note', 'contact', 'paid'];
  rowTypes.forEach((type) => {
    const box = document.getElementById(`box_${type}_${rowIndex}`);
    if (box) box.classList.add('d-none');
  });
}

function closeAllCardSectionsForRow(rowIndex) {
  const sectionIds = [
    `checkCard_${rowIndex}`,
    `paymentCard_${rowIndex}`,
    `categoryCard_${rowIndex}`,
    `infoCard_${rowIndex}`,
    `gpsDetails_${rowIndex}`
  ];

  sectionIds.forEach((id) => {
    setCardSectionOpen(document.getElementById(id), false);
  });

  const toggleButton = document.getElementById(`gpsToggle_${rowIndex}`);
  if (toggleButton) toggleButton.classList.remove('d-none');

  syncCardActionButtonStates(document.querySelector(`.customer-card[data-customer-row="${rowIndex}"]`));
  closeAllInlineEditBoxesForRow(rowIndex);
}

function setCardSectionOpen(el, open) {
  if (!el) return;
  el.classList.toggle('d-none', !open);
  el.classList.toggle('show', open);
  if (open) el.style.height = '';
}

function syncCardActionButtonStates(cardRoot) {
  if (!cardRoot) return;
  cardRoot.querySelectorAll('[data-card-section]').forEach((button) => {
    const sectionId = button.getAttribute('data-card-section');
    const section = sectionId ? document.getElementById(sectionId) : null;
    const isOpen = !!section && !section.classList.contains('d-none');
    button.classList.toggle('active', isOpen);
    button.setAttribute('aria-expanded', String(isOpen));
  });
}

function closeOtherCardSections(exceptCard) {
  document.querySelectorAll('.customer-card').forEach((card) => {
    if (!card || card === exceptCard) return;
    const openSections = card.querySelectorAll('.collapse:not(.d-none)');
    if (!openSections.length) return;
    openSections.forEach((section) => setCardSectionOpen(section, false));
    syncCardActionButtonStates(card);
  });
}

function toggleCardSection(activeId, allIds) {
  const ids = Array.isArray(allIds) ? allIds : [allIds];
  const activeEl = document.getElementById(activeId);
  if (!activeEl) return;

  const rowMatch = activeId.match(/_(\d+)$/);
  const rowIndex = rowMatch ? rowMatch[1] : null;
  const card = activeEl.closest('.customer-card');
  const willOpen = activeEl.classList.contains('d-none') || !activeEl.classList.contains('show');

  if (willOpen) {
    if (rowIndex) {
      closeNestedGpsDetailsForRow(rowIndex);
      closeAllInlineEditBoxesForRow(rowIndex);
    }
    closeOtherCardSections(card);
  }

  ids.forEach((id) => {
    setCardSectionOpen(document.getElementById(id), id === activeId && willOpen);
  });
  syncCardActionButtonStates(card);
}

function toggleEdit(rowIndex, type) {
  const box = document.getElementById(`box_${type}_${rowIndex}`);
  if (!box) return;

  const rowTypes = ['apnew', 'apold', 'note', 'contact', 'paid'];
  rowTypes.forEach((itemType) => {
    if (itemType === type) return;
    const otherBox = document.getElementById(`box_${itemType}_${rowIndex}`);
    if (otherBox) otherBox.classList.add('d-none');
  });

  box.classList.toggle('d-none');
}

async function saveInlineEdit(rowIndex, fieldName, inputId, type) {
  const inputEl = document.getElementById(inputId);
  if (!inputEl) return;
  const value = inputEl.value.trim();
  toggleEdit(rowIndex, type);
  const saved = await quickUpdateCustomer(rowIndex, fieldName, value);
  if (saved) {
    showToast('Đã lưu thông tin khách hàng thành công!', 'success');
  }
}

async function savePaidAmountInline(rowIndex) {
  const inputEl = document.getElementById(`input_paid_${rowIndex}`);
  if (!inputEl) return;
  const value = inputEl.value.trim();
  toggleEdit(rowIndex, 'paid');
  const saved = await quickUpdateCustomer(rowIndex, 'So_tien_thanh_toan', value);
  if (saved) {
    showToast('Đã lưu số tiền thanh toán!', 'success');
  }
}

async function addQuickPayment(rowIndex, amount) {
  const customer = findCustomerByRowIndex(rowIndex) || {};
  const current = parseMoneyValue(getCustomerFieldValue(customer, ['So_tien_thanh_toan']));
  const addAmount = Number(amount) || 0;
  if (addAmount <= 0) return;
  const next = current + addAmount;
  if (!window.confirm(`Xác nhận thu thêm ${formatMoneyVnd(addAmount)}? Tổng đã thu trong kỳ sẽ là ${formatMoneyVnd(next)}.`)) return;
  const saved = await quickUpdateCustomerFields(rowIndex, { So_tien_thanh_toan: next });
  if (saved) {
    showToast('Đã ghi nhận thu ' + formatMoneyVnd(addAmount) + '.', 'success');
  }
}

function updateIndexPhotoUi(rowIndex, hasPhoto, dataUrl) {
  const customer = findCustomerByRowIndex(rowIndex);
  const photos = (customer && window.F88Photos && typeof window.F88Photos.getAll === 'function')
    ? window.F88Photos.getAll(customer, rowIndex)
    : (hasPhoto ? [dataUrl || ''] : []);
  const count = photos.length;
  const firstPhoto = photos[0] || '';
  const img = document.getElementById('indexPhoto_' + rowIndex);
  const empty = document.getElementById('indexPhotoEmpty_' + rowIndex);
  if (img && empty) {
    if (count > 0) {
      img.src = firstPhoto;
      img.classList.remove('d-none');
      empty.classList.add('d-none');
    } else {
      img.src = '';
      img.classList.add('d-none');
      empty.classList.remove('d-none');
    }
  }
  const countBadge = document.getElementById('indexPhotoCount_' + rowIndex);
  if (countBadge) countBadge.textContent = String(count);
  const viewBtn = document.getElementById('indexPhotoView_' + rowIndex);
  const delBtn = document.getElementById('indexPhotoDelete_' + rowIndex);
  if (viewBtn) {
    viewBtn.classList.toggle('d-none', count === 0);
    viewBtn.textContent = '🔍 Xem ảnh (' + count + ')';
  }
  if (delBtn) delBtn.classList.toggle('d-none', count === 0);
}

function handleIndexPhotoUpload(rowIndex, inputEl) {
  const files = inputEl && inputEl.files ? inputEl.files : [];
  if (!files.length) return;
  const customer = findCustomerByRowIndex(rowIndex);
  if (!customer || !window.F88Photos) return;
  window.F88Photos.compressFiles(files, (dataUrls) => {
    if (!dataUrls.length) { showToast('Không đọc được ảnh.', 'danger'); return; }
    const result = window.F88Photos.addMany(customer, rowIndex, dataUrls);
    if (!result.ok) {
      showToast('Không lưu được ảnh trên máy (bộ nhớ đầy).', 'danger');
      return;
    }
    updateIndexPhotoUi(rowIndex, result.total > 0);
    if (result.added <= 0 && result.limitReached) {
      showToast('Đã đủ tối đa ' + result.limit + ' ảnh/khách.', 'warning');
    } else if (result.skipped > 0) {
      showToast('Đã thêm ' + result.added + ' ảnh (tổng ' + result.total + '/' + result.limit + '), bỏ qua ' + result.skipped + ' ảnh.', 'warning');
    } else {
      showToast('Đã lưu ' + result.added + ' ảnh (tổng ' + result.total + ').', 'success');
    }
  });
  inputEl.value = '';
}

function openIndexPhotoModal(rowIndex) {
  const customer = findCustomerByRowIndex(rowIndex);
  if (!customer || !window.F88Photos) return;
  if (!window.F88Photos.openModal(customer, rowIndex, 0)) showToast('Khách chưa có ảnh.', 'warning');
}

function deleteIndexPhoto(rowIndex) {
  const customer = findCustomerByRowIndex(rowIndex);
  if (!customer || !window.F88Photos) return;
  const photos = typeof window.F88Photos.getAll === 'function' ? window.F88Photos.getAll(customer, rowIndex) : [];
  const msg = photos.length > 1
    ? ('Xóa tất cả ' + photos.length + ' ảnh nhận diện khách này trên máy?')
    : 'Xóa ảnh nhận diện khách này trên máy?';
  if (!window.confirm(msg)) return;
  window.F88Photos.remove(customer, rowIndex);
  updateIndexPhotoUi(rowIndex, false);
  showToast('Đã xóa ảnh khách.', 'info');
}

window.handleIndexPhotoUpload = handleIndexPhotoUpload;
window.openIndexPhotoModal = openIndexPhotoModal;
window.deleteIndexPhoto = deleteIndexPhoto;

async function collectFullDebt(rowIndex) {
  const customer = findCustomerByRowIndex(rowIndex) || {};
  const debt = getCustomerPrincipalDebt(customer);
  if (debt <= 0) {
    showToast('Khách chưa có dư nợ gốc để tất toán.', 'warning');
    return;
  }
  const isMbBank = isMbBankCustomer(customer);
  const settlement = getCustomerSettlementAmount(customer);
  const surcharge = Math.max(0, settlement - debt);
  const current = parseMoneyValue(getCustomerFieldValue(customer, ['So_tien_thanh_toan']));
  const next = current + settlement;
  const breakdown = isMbBank
    ? `gốc ${formatMoneyVnd(debt)} + 5% MB ${formatMoneyVnd(surcharge)} = ${formatMoneyVnd(settlement)}`
    : formatMoneyVnd(settlement);
  if (!window.confirm(`Xác nhận thu đủ ${breakdown} và tất toán hợp đồng? (Tổng đã thu trong kỳ: ${formatMoneyVnd(next)})`)) return;
  const saved = await quickUpdateCustomerFields(rowIndex, {
    So_tien_thanh_toan: next,
    Trang_thai_hd: 'Đã tất toán'
  });
  if (saved) {
    showToast('Đã thu đủ dư nợ' + (isMbBank ? ' (+5% MB)' : '') + ' và tất toán hợp đồng.', 'success');
  }
}

async function updateFieldAndNotify(rowIndex, fieldName, value) {
  const saved = await quickUpdateCustomer(rowIndex, fieldName, value);
  if (saved) {
    showToast('Đã cập nhật thông tin khách hàng!', 'success');
  }
}

async function saveGpsField(rowIndex, key) {
  const input = document.getElementById(`input_${rowIndex}_${key}`);
  if (!input) return;
  const saved = await quickUpdateCustomer(rowIndex, key, input.value.trim());
  if (saved) {
    showToast(`Đã lưu ${key}!`, 'success');
  }
}

async function togglePriorityGps(rowIndex, key, isChecked) {
  const saved = await quickUpdateCustomer(rowIndex, 'Gps_Uu_Tien', isChecked ? key : '');
  if (saved) {
    showToast(isChecked ? `Đã đặt ${key} làm vị trí ưu tiên!` : 'Đã hủy ưu tiên.', 'success');
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function setApFilterType(type) {
  window.appState.apFilterType = type === 'ap_new' ? 'ap_new' : type === 'mixed' ? 'mixed' : 'ap_old';
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  const oldBtn = document.getElementById('apFilterTypeOldBtn');
  const newBtn = document.getElementById('apFilterTypeNewBtn');
  const mixedBtn = document.getElementById('apFilterTypeMixedBtn');

  if (oldBtn) {
    oldBtn.classList.toggle('btn-primary', window.appState.apFilterType === 'ap_old');
    oldBtn.classList.toggle('btn-outline-primary', window.appState.apFilterType !== 'ap_old');
  }
  if (newBtn) {
    newBtn.classList.toggle('btn-primary', window.appState.apFilterType === 'ap_new');
    newBtn.classList.toggle('btn-outline-primary', window.appState.apFilterType !== 'ap_new');
  }
  if (mixedBtn) {
    mixedBtn.classList.toggle('btn-primary', window.appState.apFilterType === 'mixed');
    mixedBtn.classList.toggle('btn-outline-primary', window.appState.apFilterType !== 'mixed');
  }

  filterData();
}

// Gõ tên ấp/xã trong chế độ Ấp: khớp bỏ dấu, số khớp nguyên chữ nên "ấp 1" không nhằm "ấp 11".
function setApTextFilter(value) {
  window.appState.apText = String(value || '').trim();
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  filterData();
}

function autoExpandApSelection(entries) {
  if (!String(window.appState.apText || '').trim()) return;
  const hits = [];
  (entries || []).forEach((entry) => {
    (entry.apGroups || []).forEach((apEntry) => hits.push({ xa: entry.key, ap: apEntry.key }));
  });
  if (hits.length === 1) {
    window.appState.expandedApGroupKey = hits[0].xa;
    window.appState.expandedApChildKey = hits[0].ap;
  }
}

function toggleGpsFilterMode() {
  const box = document.getElementById('gpsFilterControlBox');
  const button = document.getElementById('gpsFilterToggleBtn');
  const nextState = !window.appState.gpsFilterEnabled;

  window.appState.gpsFilterEnabled = nextState;
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  if (nextState) {
    window.appState.apFilterEnabled = false;
    const apToggleBtn = document.getElementById('apFilterToggleBtn');
    if (apToggleBtn) {
      apToggleBtn.textContent = '🏡 Ấp: TẮT';
      apToggleBtn.classList.remove('btn-warning');
      apToggleBtn.classList.add('btn-outline-warning');
    }
    const apSwitch = document.getElementById('apFilterModeSwitch');
    if (apSwitch) apSwitch.classList.add('d-none');
  }

  box.classList.toggle('d-none', !nextState);
  button.textContent = nextState ? '📍 Lọc GPS: BẬT' : '📍 Lọc GPS: TẮT';
  button.classList.toggle('btn-danger', nextState);
  button.classList.toggle('btn-outline-danger', !nextState);

  if (nextState) {
    locateCurrentPosition().then(() => filterData());
  } else {
    filterData();
  }

  showToast(nextState ? 'Bộ lọc GPS đã bật, lọc thường tắt tạm.' : 'Bộ lọc GPS đã tắt, áp dụng lại lọc thường.', 'info');
}

function toggleApFilterMode() {
  const button = document.getElementById('apFilterToggleBtn');
  if (!button) return;

  const nextState = !window.appState.apFilterEnabled;
  window.appState.apFilterEnabled = nextState;
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  const switchBox = document.getElementById('apFilterModeSwitch');
  if (switchBox) switchBox.classList.toggle('d-none', !nextState);
  if (!nextState) {
    window.appState.apText = '';
    const apTextBox = document.getElementById('apTextFilter');
    if (apTextBox) apTextBox.value = '';
  }

  button.textContent = nextState ? '🏡 Ấp: BẬT' : '🏡 Ấp: TẮT';
  button.classList.toggle('btn-primary', nextState);
  button.classList.toggle('btn-outline-primary', !nextState);

  if (nextState) {
    window.appState.gpsFilterEnabled = false;
    const gpsBox = document.getElementById('gpsFilterControlBox');
    const gpsButton = document.getElementById('gpsFilterToggleBtn');
    if (gpsBox) gpsBox.classList.add('d-none');
    if (gpsButton) {
      gpsButton.textContent = '📍 Lọc GPS: TẮT';
      gpsButton.classList.remove('btn-danger');
      gpsButton.classList.add('btn-outline-danger');
    }
  }

  filterData();
  showToast(nextState ? 'Đã bật lọc ấp. Bộ lọc nâng cao vẫn được áp dụng.' : 'Đã tắt lọc ấp, quay lại danh sách phẳng.', 'info');
}

function toggleDailyPlanFilterMode() {
  const button = document.getElementById('dailyPlanFilterToggleBtn');
  if (!button) return;

  const nextState = !window.appState.dailyPlanFilterEnabled;
  window.appState.dailyPlanFilterEnabled = nextState;

  button.textContent = nextState ? '📅 Kế hoạch ngày: BẬT' : '📅 Kế hoạch ngày: TẮT';
  button.classList.toggle('btn-info', nextState);
  button.classList.toggle('btn-outline-info', !nextState);

  filterData();
  showToast(nextState ? 'Đã bật lọc kế hoạch ngày hôm nay.' : 'Đã tắt lọc kế hoạch ngày.', 'info');
}

function showToast(message, type) {
  const container = document.getElementById('toast-container');
  const toast = document.createElement('div');
  toast.className = 'toast align-items-center text-white bg-' + type + ' border-0 show';
  toast.setAttribute('role', 'alert');
  toast.innerHTML = '<div class="d-flex"><div class="toast-body">' + escapeHtml(message) + '</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>';
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 2600);
}

window.toggleGpsFilterMode = toggleGpsFilterMode;
window.toggleApFilterMode = toggleApFilterMode;
window.toggleDailyPlanFilterMode = toggleDailyPlanFilterMode;
window.setCustomerPlanToday = setCustomerPlanToday;
window.setApFilterType = setApFilterType;
window.setApTextFilter = setApTextFilter;
window.syncMonthAndReload = syncMonthAndReload;
window.filterData = filterData;
window.updateFilterCount = updateFilterCount;
window.resetFilters = function () {
  document.getElementById('filterCheck').value = '';
  document.getElementById('filterGpsType').value = 'all';
  document.getElementById('filterThanhToan').value = '';
  document.getElementById('filterTrangThaiHd').value = '';
  document.getElementById('filterTimNha').value = '';
  document.getElementById('filterDoKho').value = '';
  document.getElementById('filterDeadline').value = '';
  document.getElementById('filterThuongTru').value = '';
  document.getElementById('filterProvinceType').value = 'all';
  document.getElementById('filterTamTru').value = 'all';
  document.getElementById('searchKeyword').value = '';
  window.appState.apText = '';
  const apTextReset = document.getElementById('apTextFilter');
  if (apTextReset) apTextReset.value = '';
  document.getElementById('gpsFilterCheckState').value = 'ChuaCheck';
  document.getElementById('gpsFilterType').value = 'all';
  window.appState.gpsFilterEnabled = false;
  window.appState.apFilterEnabled = false;
  window.appState.dailyPlanFilterEnabled = false;
  window.appState.deadlineSortEnabled = false;
  window.appState.priorityFilterEnabled = false;
  window.appState.targetFilterEnabled = false;
  window.appState.deadlineFilter = '';
  window.appState.apFilterType = 'mixed';
  window.appState.expandedApGroupKey = null;
  window.appState.expandedApChildKey = null;
  const apTypeButtons = [
    ['apFilterTypeMixedBtn', 'mixed'],
    ['apFilterTypeOldBtn', 'ap_old'],
    ['apFilterTypeNewBtn', 'ap_new']
  ];
  apTypeButtons.forEach(([id, type]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.toggle('btn-primary', type === 'mixed');
    btn.classList.toggle('btn-outline-primary', type !== 'mixed');
  });
  const gpsBox = document.getElementById('gpsFilterControlBox');
  const gpsButton = document.getElementById('gpsFilterToggleBtn');
  const apButton = document.getElementById('apFilterToggleBtn');
  const dailyButton = document.getElementById('dailyPlanFilterToggleBtn');
  const apSwitch = document.getElementById('apFilterModeSwitch');
  if (gpsBox) gpsBox.classList.add('d-none');
  if (gpsButton) { gpsButton.textContent = '📍 Lọc GPS: TẮT'; gpsButton.classList.remove('btn-danger'); gpsButton.classList.add('btn-outline-danger'); }
  if (apButton) { apButton.textContent = '🏡 Ấp: TẮT'; apButton.classList.remove('btn-primary'); apButton.classList.add('btn-outline-primary'); }
  if (dailyButton) { dailyButton.textContent = '📅 Kế hoạch ngày: TẮT'; dailyButton.classList.remove('btn-info'); dailyButton.classList.add('btn-outline-info'); }
  if (apSwitch) apSwitch.classList.add('d-none');
  setDeadlineSortButtonState(false);
  setPriorityFilterButtonState(false);
  setTargetFilterButtonState(false);
  filterData();
  showToast('Đã đặt lại bộ lọc.', 'secondary');
};
