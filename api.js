(function () {
  window.F88_API_URL = window.F88_API_URL || 'https://script.google.com/macros/s/AKfycbwmiMHegkaPOpgch78gPSjYefk0l6Du3urk0BD_mSDSWZa1vrokr0o3u6W_BwY9lSk6/exec';

  function ensureAuthed() {
    if (window.F88Auth && !window.F88Auth.isAuthed()) {
      window.F88Auth.lock();
      throw new Error('Chưa đăng nhập. Vui lòng nhập mật khẩu.');
    }
  }

  function ensureUrl(value) {
    if (!value || typeof value !== 'string') {
      return window.F88_API_URL;
    }
    return value;
  }

  // Dùng để phát hiện tab tháng chưa được bù từ tab data (các cột này bị bỏ khỏi tab tháng).
  var DATA_ONLY_FIELDS = [
    'Trang_thai_hd', 'Trang_thai_tim_nha', 'Muc_do_kho', 'Ghi_chu', 'Nguoi_lien_he',
    'GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5', 'Gps_Uu_Tien',
    'Du_no_goc', 'Ngay_qua_han', 'CIF_CODE', 'TOTAL_RECOVERY', 'LAST_DATE',
    'Note_case', 'Bucket_goc', 'Bucket_hien_tai', 'Nguon', 'san_pham',
    'PROVINCE_TAM_TRU', 'REGION_TAM_TRU', 'Ly_do_kho', 'PROVINCE_HO_KHAU', 'Tinh_trang_xe'
  ];
  var REUSABLE_FALLBACK_FIELDS = [
    'Ten_khach_hang', 'sdt', 'Trang_thai_hd', 'Trang_thai_tim_nha', 'Muc_do_kho', 'Ghi_chu', 'Nguoi_lien_he',
    'WARD_HO_KHAU', 'WARD_TAM_TRU', 'SHOPNAME',
    'GPS_Chinh', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5',
    'WARD_HO_KHAU_AP_NEW', 'WARD_HO_KHAU_AP_OLD', 'GPS_AP_NEW', 'GPS_AP_OLD', 'Gps_Uu_Tien', 'dalienhe_phone',
    'Du_no_goc', 'Ngay_qua_han', 'CIF_CODE', 'TOTAL_RECOVERY', 'LAST_DATE',
    'Note_case', 'Bucket_goc', 'Bucket_hien_tai', 'Nguon', 'san_pham',
    'PROVINCE_TAM_TRU', 'REGION_TAM_TRU', 'Ly_do_kho', 'PROVINCE_HO_KHAU', 'Tinh_trang_xe'
  ];
  var FALLBACK_FIELD_ALIASES = {
    dunogoc: ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc', 'Du no goc'],
    ngayquahan: ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han'],
    cifcode: ['CIF_CODE', 'CIF', 'Ma_CIF', 'Mã CIF'],
    totalrecovery: ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'],
    lastdate: ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối'],
    notecase: ['Note_case', 'Note case', 'Ghi_chu_case'],
    bucketgoc: ['Bucket_goc', 'Bucket_phan_bo', 'Bucket'],
    buckethientai: ['Bucket_hien_tai', 'Bucket_phan_bo (2)'],
    nguon: ['Nguon', 'Nguồn'],
    sanpham: ['san_pham', 'Sản phẩm'],
    provincetamtru: ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru'],
    regiontamtru: ['REGION_TAM_TRU', 'Vung_Tam_Tru'],
    lydokho: ['Ly_do_kho', 'Lý do khó', 'LyDoKho', 'Loai_kho'],
    note_case: ['Note_case', 'Note case', 'Ghi_chu_case'],
    provincehokhau: ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru'],
    tinhtrangxe: ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe', 'Trang_thai_xe']
  };
  var DATA_TAB_CACHE_KEY = 'f88_data_tab_cache_v1';
  var DATA_TAB_TTL_MS = 15 * 60 * 1000;
  var dataTabRequest = null;
  var dataTabFailedAt = 0;

  function isBlankValue(value) {
    return value === undefined || value === null || String(value).trim() === '';
  }

  function pickField(row, field) {
    if (!row) return undefined;
    if (Object.prototype.hasOwnProperty.call(row, field)) return row[field];
    var target = String(field).toLowerCase();
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i += 1) {
      if (keys[i].toLowerCase() === target) return row[keys[i]];
    }
    return undefined;
  }

  function normalizeKeyName(key) {
    return String(key || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s_.-]/g, '');
  }

  function findContractValue(row) {
    if (!row) return '';
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i += 1) {
      var norm = normalizeKeyName(keys[i]);
      if (norm === 'sohd' || norm === 'sohopdongcamco' || norm === 'sohopdong') {
        if (!isBlankValue(row[keys[i]])) return row[keys[i]];
      }
    }
    return '';
  }

  function findPhoneValue(row) {
    if (!row) return '';
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i += 1) {
      var norm = normalizeKeyName(keys[i]);
      if (norm === 'sdt' || norm === 'sodienthoai' || norm === 'dienthoai') {
        if (!isBlankValue(row[keys[i]])) return row[keys[i]];
      }
    }
    return '';
  }

  function findNameValue(row) {
    if (!row) return '';
    var keys = Object.keys(row);
    for (var i = 0; i < keys.length; i += 1) {
      var norm = normalizeKeyName(keys[i]);
      if (norm === 'tenkhachhang') {
        if (!isBlankValue(row[keys[i]])) return row[keys[i]];
      }
    }
    return '';
  }

  function normalizeCustomerName(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function normalizeContract(value) {
    return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  function phoneDigits(value) {
    return String(value == null ? '' : value).replace(/\D/g, '');
  }

  function buildSourceIndexes(sourceRows) {
    var byContract = new Map();
    var byPhone = new Map();
    var nameBuckets = {};
    (sourceRows || []).forEach(function (row) {
      var contract = normalizeContract(findContractValue(row));
      if (contract && !byContract.has(contract)) byContract.set(contract, row);
      var phone = phoneDigits(findPhoneValue(row));
      if (phone.length >= 9 && !byPhone.has(phone)) byPhone.set(phone, row);
      var name = normalizeCustomerName(findNameValue(row));
      if (name) {
        if (!nameBuckets[name]) nameBuckets[name] = [];
        nameBuckets[name].push(row);
      }
    });
    var byName = new Map();
    Object.keys(nameBuckets).forEach(function (name) {
      if (nameBuckets[name].length === 1) byName.set(name, nameBuckets[name][0]);
    });
    return { byContract: byContract, byPhone: byPhone, byName: byName };
  }

  function pickFieldWithAliases(row, field) {
    var value = pickField(row, field);
    if (!isBlankValue(value)) return value;
    var aliases = FALLBACK_FIELD_ALIASES[normalizeKeyName(field)] || [];
    for (var i = 0; i < aliases.length; i += 1) {
      var aliasValue = pickField(row, aliases[i]);
      if (!isBlankValue(aliasValue)) return aliasValue;
    }
    return value;
  }

  function applyDebtFieldAliases(row) {
    if (!row) return;
    ['Du_no_goc', 'Ngay_qua_han', 'CIF_CODE', 'TOTAL_RECOVERY', 'LAST_DATE', 'Note_case', 'Bucket_goc', 'Bucket_hien_tai', 'Nguon', 'san_pham', 'PROVINCE_TAM_TRU', 'REGION_TAM_TRU', 'Ly_do_kho', 'PROVINCE_HO_KHAU', 'Tinh_trang_xe'].forEach(function (field) {
      var value = pickFieldWithAliases(row, field);
      if (!isBlankValue(value) && isBlankValue(pickField(row, field))) row[field] = value;
    });
  }

  function applySourceRows(rows, sourceRows) {
    if (!rows || !rows.length || !sourceRows || !sourceRows.length) return;
    var indexes = buildSourceIndexes(sourceRows);
    rows.forEach(function (row) {
      var contract = normalizeContract(findContractValue(row));
      var phone = phoneDigits(findPhoneValue(row));
      var name = normalizeCustomerName(findNameValue(row));
      var source = (contract && indexes.byContract.get(contract)) ||
        (phone.length >= 9 && indexes.byPhone.get(phone)) ||
        (name && indexes.byName.get(name)) || null;
      if (!source) return;
      REUSABLE_FALLBACK_FIELDS.forEach(function (field) {
        if (!isBlankValue(pickFieldWithAliases(row, field))) return;
        var value = pickFieldWithAliases(source, field);
        if (!isBlankValue(value)) row[field] = value;
      });
    });
  }

  function monthDateValue(monthKey) {
    var digits = String(monthKey || '').replace(/\D/g, '');
    if (digits.length !== 6) return -1;
    var month = Number(digits.slice(0, 2));
    var year = Number(digits.slice(2));
    if (!month || !year) return -1;
    return year * 100 + month;
  }

  function readDataTabCacheRows() {
    try {
      var raw = localStorage.getItem(DATA_TAB_CACHE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.data) || !parsed.updatedAt) return [];
      if (Date.now() - Number(parsed.updatedAt) > DATA_TAB_TTL_MS) return [];
      return parsed.data;
    } catch (error) {
      return [];
    }
  }

  function writeDataTabCacheRows(rows) {
    try {
      localStorage.setItem(DATA_TAB_CACHE_KEY, JSON.stringify({ updatedAt: Date.now(), data: rows }));
    } catch (error) {
      console.warn('Không ghi được cache tab data:', error);
    }
  }

  function readPreviousCachedMonthRows(monthKey) {
    try {
      var targetValue = monthDateValue(monthKey);
      if (targetValue < 0) return [];
      var bestKey = '';
      var bestValue = -1;
      for (var i = 0; i < localStorage.length; i += 1) {
        var key = localStorage.key(i);
        if (!key || key.indexOf('f88_sheet_cache_') !== 0) continue;
        var cachedMonth = key.slice('f88_sheet_cache_'.length);
        if (!/^\d{6}$/.test(cachedMonth)) continue;
        var value = monthDateValue(cachedMonth);
        if (value >= 0 && value < targetValue && value > bestValue) {
          bestValue = value;
          bestKey = key;
        }
      }
      if (!bestKey) return [];
      var parsed = JSON.parse(localStorage.getItem(bestKey) || 'null');
      return parsed && Array.isArray(parsed.data) ? parsed.data : [];
    } catch (error) {
      return [];
    }
  }

  async function loadDataTabRows() {
    var cachedRows = readDataTabCacheRows();
    if (cachedRows.length) return cachedRows;
    if (Date.now() - dataTabFailedAt < 60 * 1000) return [];
    if (!dataTabRequest) {
      dataTabRequest = (async function () {
        try {
          var url = window.F88_API.buildUrl('getData', {});
          var response = await fetch(url, { method: 'GET' });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          var json = await response.json();
          var rows = json && Array.isArray(json.data) ? json.data : [];
          if (rows.length) writeDataTabCacheRows(rows);
          return rows;
        } catch (error) {
          dataTabFailedAt = Date.now();
          console.warn('Không tải được tab data để bù trường khách hàng:', error);
          return [];
        } finally {
          dataTabRequest = null;
        }
      })();
    }
    return dataTabRequest;
  }

  function rowHasMissingReusableField(row) {
    return DATA_ONLY_FIELDS.some(function (field) {
      return isBlankValue(pickField(row, field));
    });
  }

  function hasMissingReusableField(rows) {
    return rows.some(rowHasMissingReusableField);
  }

  async function enrichGetDataRows(result, monthKey) {
    var rows = result && Array.isArray(result.data) ? result.data : [];
    if (!rows.length) return;
    rows.forEach(applyDebtFieldAliases);
    var cachedDataRows = readDataTabCacheRows();
    if (cachedDataRows.length) {
      applySourceRows(rows, cachedDataRows);
      applySourceRows(rows, readPreviousCachedMonthRows(monthKey));
      return;
    }
    if (!hasMissingReusableField(rows)) return;
    var dataRows = await loadDataTabRows();
    applySourceRows(rows, dataRows);
    applySourceRows(rows, readPreviousCachedMonthRows(monthKey));
  }

  function clearDataTabCache() {
    try {
      localStorage.removeItem(DATA_TAB_CACHE_KEY);
    } catch (error) {
      console.warn('Không xoá được cache tab data:', error);
    }
  }

  // Cache cũ có thể thiếu trường khách hàng; trang cần biết để tải lại nền.
  function hasReusableValues(rows) {
    if (!Array.isArray(rows) || !rows.length) return false;
    return rows.some(function (row) {
      return DATA_ONLY_FIELDS.some(function (field) { return !isBlankValue(pickField(row, field)); });
    });
  }

  window.F88_API = {
    baseUrl: ensureUrl(window.F88_API_URL),
    hasReusableValues: hasReusableValues,

    buildUrl(action, params) {
      const url = new URL(this.baseUrl);
      url.searchParams.set('action', action);

      const safeParams = params || {};
      Object.keys(safeParams).forEach((key) => {
        const value = safeParams[key];
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      });

      return url.toString();
    },

    async fetch(action, params, options) {
      ensureAuthed();
      const url = this.buildUrl(action, params || {});
      try {
        const response = await fetch(url, {
          method: 'GET',
          ...(options || {})
        });

        if (!response.ok) {
          const text = await response.text();
          if (typeof window.updateSyncStatusUi === 'function') {
            window.updateSyncStatusUi(false, 'API GET thất bại: ' + response.status);
          }
          throw new Error('API request failed: ' + response.status + ' - ' + text);
        }

        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(true, 'Kết nối sheet đang hoạt động.');
        }

        const json = await response.json();
        if (action === 'getData' && params && params.month && json && Array.isArray(json.data)) {
          try {
            await enrichGetDataRows(json, params.month);
          } catch (error) {
            console.warn('Bù trường khách hàng từ tab data thất bại:', error);
          }
        }
        return json;
      } catch (error) {
        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(false, 'Mất kết nối sheet, đang dùng cache cũ.');
        }
        throw error;
      }
    },

    async post(action, payload) {
      ensureAuthed();
      let json;
      try {
        const response = await fetch(this.baseUrl, {
          method: 'POST',
          body: JSON.stringify({ action, ...payload })
        });

        if (!response.ok) {
          const text = await response.text();
          if (typeof window.updateSyncStatusUi === 'function') {
            window.updateSyncStatusUi(false, 'API POST thất bại: ' + response.status);
          }
          throw new Error('POST failed: ' + response.status + ' - ' + text);
        }

        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(true, 'Đã lưu dữ liệu trực tiếp lên sheet.');
        }

        if (action === 'updateCustomer' || action === 'syncDataFromSheets' || action === 'deleteUnusedColumns') {
          clearDataTabCache();
        }

        json = await response.json();
      } catch (error) {
        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(false, 'Mất kết nối khi lưu vào sheet.');
        }
        throw error;
      }

      if (json && json.success === false) {
        const message = json.message || 'Máy chủ từ chối lưu dữ liệu.';
        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(false, message);
        }
        throw new Error(message);
      }

      if (action === 'updateCustomer' && json && typeof json.dataSynced !== 'boolean') {
        const message = 'Máy chủ đang chạy bản Apps Script cũ. Hãy triển khai lại AppScript_F88.gs rồi thử lại.';
        if (typeof window.updateSyncStatusUi === 'function') {
          window.updateSyncStatusUi(false, message);
        }
        throw new Error(message);
      }

      return json;
    }
  };
})();