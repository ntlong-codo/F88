(function () {
  window.F88_API_URL = window.F88_API_URL || 'https://script.google.com/macros/s/AKfycbwMqW9fjP3KoOCa21752jUY6yS8vGWLaXe3h9P1iEaQCh8noGJx2FllBzZem9RiTjoF/exec';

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
(function () {
  var HD_SCORES = {
    'Ăn Giựt': 0,
    'Mất khả năng TT': 1,
    'Không liên lạc được/Né tránh': 1,
    'Đang kẹt tiền': 2,
    'Có khả năng': 3,
    'Hẹn Thanh Toán': 4,
    'Nhiều khả năng(Hẹn)': 5,
    'Đã tất toán': 0
  };
  var TIM_NHA_SCORES = {
    'Chưa tìm': 0,
    'Bỏ địa phương': 1,
    'Đã tới Ấp': 2,
    'Có người biết': 3,
    'Gặp người thân': 4,
    'Gặp khách hàng': 5
  };
  var DO_KHO_SCORES = {
    'Chưa biết': 0,
    'Bạo lực': 0,
    'Không hợp tác': 1,
    'Khó Tính': 2,
    'Trung lập': 3,
    'Dễ làm việc': 4
  };
  var VEHICLE_SCORES = {
    'Đã bán xe': -12,
    'Mất xe': -6,
    'Chưa biết': 0,
    'Bị công an giữ xe': 0,
    'Còn xe': 5,
    'Thấy xe ở nhà': 20
  };
  var CLASSIFICATION_WEIGHTS = { hd: 12, timNha: 8, doKho: 5 };
  var DATA_ADJUSTMENT_CAP = 25;

  function getField(row, names) {
    if (!row) return '';
    for (var i = 0; i < names.length; i++) {
      var key = names[i];
      if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return row[key];
      }
    }
    var lower = {};
    var keys = Object.keys(row);
    keys.forEach(function (k) { lower[String(k).toLowerCase()] = row[k]; });
    for (var j = 0; j < names.length; j++) {
      var v = lower[String(names[j]).toLowerCase()];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return '';
  }

  function toText(value) {
    return String(value == null ? '' : value).trim();
  }

  function parseMoney(value) {
    if (value === undefined || value === null) return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    var num = Number(String(value).replace(/[^\d-]/g, ''));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function normalizePlace(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  // Bỏ dấu nhưng giữ khoảng trắng để tách từng chữ, dùng cho ô tìm ấp/tên khách.
  function foldText(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  var PLACE_TYPE_WORDS = {
    ap: 1, thon: 1, khu: 1, pho: 1, lien: 1, quan: 1, huyen: 1, xa: 1, phuong: 1,
    thi: 1, tran: 1, tinh: 1, thanh: 1, tp: 1, duong: 1, so: 1, kv: 1, tx: 1, khupho: 1
  };

  function placeTokens(value) {
    if (Array.isArray(value)) {
      return value.reduce(function (out, part) {
        placeTokens(part).forEach(function (token) { if (out.indexOf(token) === -1) out.push(token); });
        return out;
      }, []);
    }
    return foldText(value).split(' ').filter(function (token) {
      return token && !PLACE_TYPE_WORDS[token];
    });
  }

  // Gõ "ấp 1" phải ra Ấp 1 chứ không ra Ấp 11: chữ số chỉ khớp nguyên từ, chữ thì khớp đầu từ.
  function matchPlace(query) {
    var wanted = placeTokens(query);
    if (!wanted.length) return true;
    var pools = Array.prototype.slice.call(arguments, 1).map(function (part) { return placeTokens(part); });
    function hits(list) {
      return wanted.every(function (word) {
        return list.some(function (token) {
          if (token === word) return true;
          return word.length >= 2 && /[a-z]/.test(word) && token.indexOf(word) === 0;
        });
      });
    }
    if (pools.some(hits)) return true;
    var merged = pools.reduce(function (out, list) {
      list.forEach(function (token) { if (out.indexOf(token) === -1) out.push(token); });
      return out;
    }, []);
    return !!merged.length && hits(merged);
  }

  function normalizeVehicle(value) {
    var v = toText(value);
    if (!v) return '';
    if (v.indexOf('thấy xe ở nhà') !== -1 || v.indexOf('xác nhận thấy xe') !== -1) return 'Thấy xe ở nhà';
    if (v.indexOf('công an') !== -1) return 'Bị công an giữ xe';
    if (v.indexOf('Đã bán xe') !== -1) return 'Đã bán xe';
    if (v.indexOf('Mất xe') !== -1 || v.indexOf('Không thấy xe') !== -1) return 'Mất xe';
    if (v.indexOf('Còn xe') !== -1 || v.indexOf('Xe đang ở nhà') !== -1) return 'Còn xe';
    if (v.indexOf('Chưa biết') !== -1 || v.indexOf('Chưa kiểm tra') !== -1) return 'Chưa biết';
    return v;
  }

  function parseDate(value) {
    if (value === undefined || value === null || value === '') return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    var str = String(value).trim();
    if (!str) return null;
    var dmy = str.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    var ymd = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (/^\d{5}(\.\d+)?$/.test(str)) {
      var serial = Number(str);
      if (serial >= 20000 && serial <= 80000) return new Date(Math.round((serial - 25569) * 86400000));
    }
    var parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function dateOnly(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function evaluate(customer, options) {
    options = options || {};
    var timNha = toText(getField(customer, ['Trang_thai_tim_nha']));
    var hd = toText(getField(customer, ['Trang_thai_hd']));
    var doKho = toText(getField(customer, ['Muc_do_kho']));
    var hdScore = HD_SCORES.hasOwnProperty(hd) ? HD_SCORES[hd] : 0;
    var timNhaScore = TIM_NHA_SCORES.hasOwnProperty(timNha) ? TIM_NHA_SCORES[timNha] : 0;
    var doKhoScore = DO_KHO_SCORES.hasOwnProperty(doKho) ? DO_KHO_SCORES[doKho] : 0;

    // Phần điểm chính: đánh giá phân loại của người dùng (tối đa 120 điểm).
    var baseScore = hdScore * CLASSIFICATION_WEIGHTS.hd +
      timNhaScore * CLASSIFICATION_WEIGHTS.timNha +
      doKhoScore * CLASSIFICATION_WEIGHTS.doKho;

    var mods = {
      appointment: 0,
      plan: 0,
      checkedToday: 0,
      noteCase: 0,
      bucket: 0,
      lyDoKho: 0,
      payment: 0,
      overdue: 0,
      coverage: 0,
      location: 0,
      interaction: 0,
      vehicle: 0
    };

    var today = dateOnly(new Date());
    var appointment = parseDate(getField(customer, ['Ngay_hen', 'NgayHen']));
    var appointmentTodayOrOverdue = false;
    if (appointment) {
      var diffDays = Math.round((dateOnly(appointment) - today) / 86400000);
      if (diffDays <= 0) {
        mods.appointment = 12;
        appointmentTodayOrOverdue = true;
      } else if (diffDays <= 3) {
        mods.appointment = 6;
      }
    }
    var planDate = parseDate(getField(customer, ['kehoachngay', 'KehoachNgay']));
    var planToday = !!(planDate && dateOnly(planDate).getTime() === today.getTime());
    if (planToday) mods.plan = 8;
    var checkDate = parseDate(getField(customer, ['Check_Time']));
    var checkedToday = !!(checkDate && dateOnly(checkDate).getTime() === today.getTime());
    if (checkedToday && !appointmentTodayOrOverdue && !planToday) mods.checkedToday = -6;

    var noteCase = toText(getField(customer, ['Note_case', 'Note case', 'Ghi_chu_case']));
    if (noteCase === 'Paid/ptp tháng trước') mods.noteCase = 5;
    else if (noteCase === 'B3 New') mods.noteCase = 3;
    else if (noteCase === 'Thuyên chuyển') mods.noteCase = 1;

    var bucketRaw = toText(getField(customer, ['Bucket_hien_tai', 'Bucket_phan_bo (2)', 'Bucket_goc', 'Bucket_phan_bo', 'Bucket'])).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (bucketRaw === 'B3') mods.bucket = 3;
    else if (bucketRaw === 'B4') mods.bucket = -2;
    else if (bucketRaw === 'B5') mods.bucket = -4;

    var lyDoKho = toText(getField(customer, ['Ly_do_kho', 'Lý do khó', 'LyDoKho', 'Loai_kho']));
    if (lyDoKho && ['Không có nhà / Địa chỉ sai', 'Tranh chấp / Pháp lý', 'Thái độ chống đối', 'Không có khả năng tài chính'].indexOf(lyDoKho) !== -1) {
      mods.lyDoKho = -1;
    }

    // Hành vi thanh toán: chỉ áp dụng khi dữ liệu thực sự có (thiếu thì bỏ qua).
    var debtRaw = getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc', 'Du no goc']);
    var recoveryRaw = getField(customer, ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán']);
    var hasDebtData = toText(debtRaw) !== '';
    var hasRecoveryData = toText(recoveryRaw) !== '';
    var debt = hasDebtData ? parseMoney(debtRaw) : 0;
    var totalRecovery = hasRecoveryData ? parseMoney(recoveryRaw) : 0;
    var ratio = (hasDebtData && hasRecoveryData && (debt + totalRecovery) > 0) ? totalRecovery / (debt + totalRecovery) : null;
    var paidPeriodsRaw = getField(customer, ['So_ky_da_dong', 'So_ky_thanh_toan', 'paid_periods']);
    var paidPeriods = toText(paidPeriodsRaw) === '' ? null : Math.max(0, Math.floor(Number(paidPeriodsRaw) || 0));
    var isLowPriority = paidPeriods !== null && paidPeriods <= 2;
    var canPredict = hasDebtData && hasRecoveryData && debt > 0;
    if (isLowPriority) {
      if (ratio !== null && canPredict) {
        if (ratio < 0.2) mods.payment = -15;
        else if (ratio >= 0.4) mods.payment = -6;
        else mods.payment = -10;
      } else {
        mods.payment = -10;
      }
    } else if (paidPeriods !== null && canPredict && ratio !== null && ratio >= 0.4) {
      mods.payment = 2;
    }

    var dueRaw = toText(getField(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han'])).replace(/[^\d.-]/g, '');
    var dueDays = Number(dueRaw) || 0;
    if (dueDays > 0 && dueDays <= 120) mods.overdue = 1;

    var checkRaw = toText(getField(customer, ['So_lan_check', 'solancheck']));
    var checkCount = checkRaw === '' ? 0 : Math.max(0, Math.floor(Number(checkRaw) || 0));
    if (checkCount === 0) {
      var cg = toText(getField(customer, ['Check_GPS']));
      var ca = toText(getField(customer, ['Check_Ao']));
      if (cg || ca) checkCount = 1;
    }
    if (options.coverageNeeded > 0 && checkCount === 0) mods.coverage = options.beforeDeadline ? 4 : 2;
    if (options.spinNeeded > 0 && checkCount === 1) mods.coverage += 1;

    var pTam = normalizePlace(getField(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']));
    var pHo = normalizePlace(getField(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru']));
    var pShop = normalizePlace(getField(customer, ['PROVINCE_SHOP', 'Tinh_Shop']));
    if (pShop && (pTam === pShop || pHo === pShop)) mods.location += 3;
    var wardTam = normalizePlace(getField(customer, ['WARD_TAM_TRU']));
    var wardHo = normalizePlace(getField(customer, ['WARD_HO_KHAU']));
    if ((wardTam && wardHo && wardTam === wardHo) || (pTam && pHo && pTam === pHo)) mods.location += 2;

    var hasAbility = ['Có khả năng', 'Hẹn Thanh Toán', 'Nhiều khả năng(Hẹn)'].indexOf(hd) !== -1;
    var cooperative = ['Dễ làm việc', 'Trung lập'].indexOf(doKho) !== -1;
    if (timNha === 'Gặp khách hàng' && hasAbility) mods.interaction += 4;
    if (timNha === 'Gặp người thân' && cooperative && hasAbility) mods.interaction += 3;

    var vehicle = normalizeVehicle(getField(customer, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe', 'Trang_thai_xe']));
    if (vehicle && VEHICLE_SCORES.hasOwnProperty(vehicle)) mods.vehicle = VEHICLE_SCORES[vehicle];

    var rawDataScore = 0;
    Object.keys(mods).forEach(function (key) { rawDataScore += mods[key]; });
    var dataScore = Math.max(-DATA_ADJUSTMENT_CAP, Math.min(DATA_ADJUSTMENT_CAP, rawDataScore));
    var score = baseScore + dataScore;
    var tier = score >= 75 ? 'high' : (score >= 40 ? 'medium' : 'low');

    return {
      score: score,
      baseScore: baseScore,
      dataScore: dataScore,
      rawDataScore: rawDataScore,
      tier: tier,
      classification: { timNha: timNha, hd: hd, doKho: doKho, timNhaScore: timNhaScore, hdScore: hdScore, doKhoScore: doKhoScore },
      mods: mods,
      flags: {
        appointmentTodayOrOverdue: appointmentTodayOrOverdue,
        planToday: planToday,
        checkedToday: checkedToday,
        isLowPriority: isLowPriority,
        canPredict: canPredict,
        hasDebtData: hasDebtData,
        hasRecoveryData: hasRecoveryData,
        paidPeriods: paidPeriods,
        recoveryRatio: ratio,
        vehicle: vehicle,
        noteCase: noteCase,
        bucket: bucketRaw
      }
    };
  }

  // ── Điểm "tình trạng case" dùng chung cho ưu tiên / map / nhiệm vụ ──────
  // Chỉ chấm dữ liệu có sẵn trong tab kỳ (note_case, bucket, số kỳ đã đóng, tỷ lệ hoàn
  // trả, ngày quá hạn, tiền đã thu, ngày trả gần nhất, dư nợ, địa chỉ). KHÔNG dùng phân
  // loại dropdown, lượt check, hẹn/kế hoạch — để các trang xếp cùng một hồ sơ thanh toán.
  var CASE_BUCKETS = { B1: 18, B2: 14, B3: 6, B4: -8, B5: -16 };
  var CASE_TIERS = {
    very: { label: '🟢 Rất có khả năng đóng', cls: 'bg-success text-white border-success', css: 'tier-hot' },
    good: { label: '🟡 Có khả năng đóng', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle', css: 'tier-warm' },
    watch: { label: '🟠 Cần nuôi – chưa rõ', cls: 'bg-info-subtle text-info-emphasis border-info-subtle', css: 'tier-normal' },
    poor: { label: '🔴 Hồ sơ khó đóng', cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle', css: 'tier-cold' },
    unknown: { label: '⚪ Chưa có dữ liệu hồ sơ', cls: 'bg-light text-dark border-secondary-subtle', css: 'tier-cold' }
  };

  function moneyText(value) {
    return Math.round(Number(value) || 0).toLocaleString('vi-VN') + ' đ';
  }

  function overdueDaysOf(customer) {
    var raw = getField(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han']);
    var num = Number(String(raw == null ? '' : raw).replace(/[^\d.-]/g, ''));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function paidPeriodsOf(customer) {
    var raw = getField(customer, ['So_ky_da_dong', 'So_ky_thanh_toan', 'paid_periods']);
    if (raw === '' || raw === undefined) return null;
    var num = Number(String(raw).replace(/[^\d.-]/g, ''));
    return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : null;
  }

  function caseScore(customer, options) {
    options = options || {};
    var parts = [];
    var score = 0;
    function add(label, value) {
      score += value;
      parts.push({ label: label, value: value });
    }

    var noteCase = toText(getField(customer, ['Note_case', 'Note case', 'Ghi_chu_case']));
    if (noteCase === 'Paid/ptp tháng trước') add('💳 Paid/PTP tháng trước', 22);
    else if (noteCase === 'B3 New') add('🆕 B3 New', 6);
    else if (noteCase === 'Thuyên chuyển') add('🔁 Thuyên chuyển', 4);

    var bucketOriginal = toText(getField(customer, ['Bucket_goc', 'Bucket_phan_bo', 'Bucket']));
    var bucketRaw = toText(getField(customer, ['Bucket_hien_tai', 'Bucket_phan_bo (2)'])) || bucketOriginal;
    var bucketKey = String(bucketRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (CASE_BUCKETS.hasOwnProperty(bucketKey)) add('📦 ' + bucketKey, CASE_BUCKETS[bucketKey]);

    var periods = paidPeriodsOf(customer);
    if (periods !== null && periods !== undefined) {
      add('🧾 Đóng ' + periods + ' kỳ', periods >= 12 ? 16 : (periods >= 8 ? 12 : (periods >= 5 ? 8 : (periods >= 3 ? 3 : -12))));
    }

    var debtRaw = getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc']);
    var recoveryRaw = getField(customer, [
      'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
    ]);
    var hasDebtData = toText(debtRaw) !== '';
    var hasRecoveryData = toText(recoveryRaw) !== '';
    var debt = hasDebtData ? parseMoney(debtRaw) : 0;
    var totalRecovery = hasRecoveryData ? parseMoney(recoveryRaw) : 0;
    var original = hasDebtData && hasRecoveryData ? debt + totalRecovery : 0;
    var recoveryRatio = original > 0 ? totalRecovery / original : null;
    if (recoveryRatio !== null && recoveryRatio !== undefined) {
      var r = recoveryRatio;
      add('♻️ Hoàn trả ' + Math.round(r * 100) + '%', r >= 0.6 ? 14 : (r >= 0.4 ? 10 : (r >= 0.2 ? 5 : (r >= 0.1 ? 0 : -6))));
    }

    // Tiêu chí "không cần phân biệt ngày tới hạn" = bỏ đúng hạng tử ⏳ này, giữ nguyên phần còn lại.
    var dueRawText = String(getField(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han']) || '').trim();
    var dueDigits = dueRawText.replace(/[^\d.-]/g, '');
    var dueNum = Number(dueDigits);
    var overdueDays = overdueDaysOf(customer);
    if (!options.ignoreDue && dueDigits !== '' && Number.isFinite(dueNum)) {
      add('⏳ Quá hạn ' + overdueDays + ' ngày',
        overdueDays <= 30 ? 12 : (overdueDays <= 90 ? 8 : (overdueDays <= 180 ? 3 : (overdueDays <= 365 ? -2 : (overdueDays <= 1200 ? -8 : -14)))));
    }

    var paidMonth = parseMoney(getField(customer, ['So_tien_thanh_toan', 'So_tien_thanh_toan_ky_nay']));
    if (paidMonth > 0) add('💵 Đã thu ' + moneyText(paidMonth) + ' kỳ này', paidMonth >= 1000000 ? 14 : 10);

    var lastPaymentDate = parseDate(getField(customer, ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối']));
    if (lastPaymentDate) {
      var daysSince = Math.round((dateOnly(new Date()) - dateOnly(lastPaymentDate)) / 86400000);
      if (daysSince >= 0) add('🗓 Trả gần nhất ' + daysSince + ' ngày trước', daysSince <= 30 ? 10 : (daysSince <= 90 ? 6 : (daysSince <= 180 ? 2 : -4)));
    }

    if (hasDebtData && debt > 0) {
      var mv = debt >= 20000000 ? 6 : (debt >= 10000000 ? 4 : (debt >= 5000000 ? 2 : (debt < 1000000 ? -2 : 0)));
      if (mv !== 0) add('💰 Dư nợ ' + moneyText(debt), mv);
    }

    var pTam = normalizePlace(getField(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']));
    var pHo = normalizePlace(getField(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru']));
    var pShop = normalizePlace(getField(customer, ['PROVINCE_SHOP', 'Tinh_Shop']));
    var wardTam = normalizePlace(getField(customer, ['WARD_TAM_TRU']));
    var wardHo = normalizePlace(getField(customer, ['WARD_HO_KHAU']));
    if (pShop && (pTam === pShop || pHo === pShop)) add('🏘 Cùng tỉnh với shop', 4);
    if ((wardTam && wardHo && wardTam === wardHo) || (pTam && pHo && pTam === pHo)) add('📌 Tạm trú = thường trú', 3);

    var hasCaseData = parts.length > 0;
    var tierKey = !hasCaseData ? 'unknown' : (score >= 55 ? 'very' : (score >= 35 ? 'good' : (score >= 15 ? 'watch' : 'poor')));
    var tier = CASE_TIERS[tierKey];

    return {
      score: score,
      tierKey: tierKey,
      tierLabel: tier.label,
      tierCls: tier.cls,
      tierCss: tier.css,
      parts: parts,
      hasData: hasCaseData,
      debt: debt,
      periods: periods,
      recoveryRatio: recoveryRatio,
      overdueDays: overdueDays,
      bucket: bucketKey,
      noteCase: noteCase,
      paidMonth: paidMonth,
      ignoreDue: !!options.ignoreDue
    };
  }

  // Ấp = WARD_HO_KHAU_AP_NEW, lùi về ấp cũ rồi xã; key giống hệt công thức hamletKey của nhiệm vụ.
  function wardOf(customer) {
    var apNew = toText(getField(customer, ['WARD_HO_KHAU_AP_NEW']));
    var apOld = toText(getField(customer, ['WARD_HO_KHAU_AP_OLD']));
    var commune = toText(getField(customer, ['WARD_HO_KHAU'])) || toText(getField(customer, ['WARD_TAM_TRU']));
    var ap = apNew || apOld;
    return {
      ap: ap,
      apNew: apNew,
      apOld: apOld,
      commune: commune,
      label: ap || 'Chưa rõ ấp',
      fullLabel: ap ? (commune && normalizePlace(commune) !== normalizePlace(ap) ? ap + ' • ' + commune : ap) : ('Chưa có ấp' + (commune ? ' • ' + commune : '')),
      hasAp: !!ap,
      key: normalizePlace((ap || commune) + '|' + commune)
    };
  }

  function sameWard(a, b) {
    if (!a || !b) return false;
    var wa = wardOf(a);
    var wb = wardOf(b);
    if (!wa.hasAp || !wb.hasAp) return false;
    return wa.key === wb.key;
  }

  // Bộ tiêu chí case dùng chung: trang nào bật cũng ghi lại để ưu tiên / map / nhiệm vụ giữ nguyên.
  var CRITERIA_KEY = 'f88_priority_criteria_v1';
  var DEFAULT_CRITERIA = { ignoreDue: false, minScore: 0, sameWardOnly: false };

  function readCriteria() {
    try {
      var raw = localStorage.getItem(CRITERIA_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      return {
        ignoreDue: !!(parsed && parsed.ignoreDue),
        minScore: parsed ? Math.max(0, Number(parsed.minScore) || 0) : 0,
        sameWardOnly: !!(parsed && parsed.sameWardOnly)
      };
    } catch (error) {
      return { ignoreDue: false, minScore: 0, sameWardOnly: false };
    }
  }

  function setCriteria(patch) {
    Object.keys(patch || {}).forEach(function (key) {
      if (!DEFAULT_CRITERIA.hasOwnProperty(key)) return;
      criteria[key] = patch[key];
    });
    if (criteria.ignoreDue === undefined) criteria.ignoreDue = false;
    criteria.minScore = Math.max(0, Number(criteria.minScore) || 0);
    try {
      localStorage.setItem(CRITERIA_KEY, JSON.stringify(criteria));
    } catch (error) {
      console.warn('Không lưu được bộ tiêu chí case:', error);
    }
    return criteria;
  }

  var criteria = readCriteria();

  window.F88Priority = {
    evaluate: evaluate,
    caseScore: caseScore,
    wardOf: wardOf,
    sameWard: sameWard,
    criteria: criteria,
    setCriteria: setCriteria,
    defaultCriteria: DEFAULT_CRITERIA,
    caseTiers: CASE_TIERS,
    config: { classificationWeights: CLASSIFICATION_WEIGHTS, dataAdjustmentCap: DATA_ADJUSTMENT_CAP, vehicleScores: VEHICLE_SCORES, caseBuckets: CASE_BUCKETS },
    normalizeVehicle: normalizeVehicle,
    parseDate: parseDate,
    foldText: foldText,
    placeTokens: placeTokens,
    matchPlace: matchPlace,
    normalizePlace: normalizePlace
  };
})();

// Hồ sơ ấp: đọc từ 2 cache danh sách ấp (trang Ấp lưu ap_new/ap_old, nhiệm vụ ngày lưu apNew/apOld).
(function () {
  var AP_CACHE_KEYS = ['f88_ap_list_cache_v1', 'f88_ap_cache_v1'];
  var AP_FIELDS = {
    ap: ['ap', 'AP', 'ten_ap'],
    xaphuong: ['xaphuong', 'xa_phuong', 'xa'],
    quanhuyen: ['quanhuyen', 'quan_huyen', 'huyen'],
    tinhtp: ['tinhtp', 'tinh_tp', 'tinh'],
    gps: ['GPS', 'gps'],
    ten_cu: ['ten_cu', 'ap_cu'],
    dac_diem: ['dac_diem', 'dacdiem'],
    can_bo: ['can_bo', 'can_bo_ap'],
    ghi_chu: ['ghi_chu', 'ghichu']
  };
  var DAC_DIEM_GOOD = ['de', 'thuan loi', 'quen than', 'dan than thien'];
  var DAC_DIEM_HARD = ['kho', 'rong', 'bo di', 'vang', 'vat xa', 'chong mat', 'di lai'];
  var CAN_BO_PRESET_ROLES = ['Trưởng ấp', 'Phó ấp', 'Công an ấp', 'Tổ trưởng', 'Hội phụ nữ'];

  function shared() { return window.F88Priority || {}; }

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pickField(row, names) {
    var lower = {};
    Object.keys(row).forEach(function (key) { lower[String(key).toLowerCase()] = row[key]; });
    for (var i = 0; i < names.length; i += 1) {
      var value = lower[String(names[i]).toLowerCase()];
      if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
    }
    return '';
  }

  function normalizeRow(row, tabName) {
    var out = { tabName: tabName, rowIndex: Number(row.rowIndex || 0) };
    Object.keys(AP_FIELDS).forEach(function (name) {
      out[name] = pickField(row, AP_FIELDS[name]);
    });
    return out;
  }

  // Khoá ấp + xã phải trùng hệt công thức wardOf (normalizePlace nuốt cả dấu '|').
  function placeKey(ap, commune) {
    var norm = shared().normalizePlace || function (value) {
      return String(value == null ? '' : value).toLowerCase().replace(/[^a-z0-9]/g, '');
    };
    return norm(((ap || commune) + '|' + commune));
  }

  function fold(text) {
    var p = shared();
    return p.foldText ? p.foldText(text) : String(text || '').toLowerCase();
  }

  function hasWord(text, word) {
    return new RegExp('(^|[^a-z])' + word + '([^a-z]|$)').test(text);
  }

  function recordsFromCache(parsed) {
    var out = [];
    if (!parsed) return out;
    [['ap_new', parsed.ap_new || parsed.apNew], ['ap_old', parsed.ap_old || parsed.apOld]].forEach(function (group) {
      if (!Array.isArray(group[1])) return;
      group[1].forEach(function (row) {
        if (row && typeof row === 'object') out.push(normalizeRow(row, group[0]));
      });
    });
    return out;
  }

  function readRecords() {
    var out = [];
    var index = {};
    AP_CACHE_KEYS.forEach(function (cacheKey) {
      var parsed = null;
      try { parsed = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (e) { parsed = null; }
      recordsFromCache(parsed).forEach(function (rec) {
        var id = rec.rowIndex ? rec.tabName + '|' + rec.rowIndex : placeKey(rec.ap, rec.xaphuong);
        var kept = index[id];
        if (!kept) {
          index[id] = rec;
          out.push(rec);
          return;
        }
        Object.keys(rec).forEach(function (name) {
          if (!kept[name] && rec[name]) kept[name] = rec[name];
        });
      });
    });
    return out;
  }

  function findAp(ap, commune, wardKey) {
    var key = wardKey || placeKey(ap, commune);
    var recs = readRecords();
    var matcher = shared().matchPlace;
    var hit = null;
    var i;
    if (key) {
      for (i = 0; i < recs.length; i += 1) {
        if (placeKey(recs[i].ap, recs[i].xaphuong) === key || (recs[i].ten_cu && placeKey(recs[i].ten_cu, recs[i].xaphuong) === key)) {
          hit = recs[i];
          break;
        }
      }
    }
    if (!hit && ap && matcher) {
      for (i = 0; i < recs.length; i += 1) {
        if (matcher(ap, recs[i].ap, [recs[i].ten_cu]) && (!commune || matcher(commune, recs[i].xaphuong))) {
          hit = recs[i];
          break;
        }
      }
    }
    return hit;
  }

  function isCoordText(value) {
    return (String(value || '').match(/-?\d{1,3}\.\d{3,}/g) || []).length >= 2;
  }

  function gpsLink(raw) {
    var nums = String(raw || '').match(/-?\d+(?:\.\d+)?/g) || [];
    if (nums.length < 2) return '';
    return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(nums[0] + ',' + nums[1]);
  }

  function coopState(value) {
    var text = fold(value).replace(/[^a-z]/g, '');
    if (!text) return '';
    if (text.indexOf('khong') === 0 || text.indexOf('ko') === 0 || text.indexOf('no') === 0 || text.indexOf('chua') === 0 || text.indexOf('khukho') === 0) return 'no';
    if (text.indexOf('hoptac') !== -1 || text.indexOf('co') === 0 || text.indexOf('ok') === 0 || text.indexOf('yes') === 0 || text.indexOf('tichcuc') === 0) return 'yes';
    return 'other';
  }

  // Mỗi dòng một cán bộ: "Chức vụ | Tên | SĐT | GPS nhà | Hợp tác". Không có | thì tự tách số/GPS khỏi dòng chữ.
  function cadres(rawText) {
    var lines = String(rawText || '').split(/\r?\n/);
    var out = [];
    lines.forEach(function (line) {
      var text = String(line || '').trim();
      if (!text) return;
      var parts = text.split('|').map(function (part) { return String(part || '').trim(); });
      var role = parts[0] || '';
      var name = parts[1] || '';
      var phoneRaw = parts[2] || '';
      var gps = parts[3] || '';
      var coop = parts[4] || '';
      if (parts.length === 1) {
        var phone = role.match(/(0\d{8,10}|\+84\d{8,10})/);
        if (phone) { phoneRaw = phone[0]; role = role.replace(phone[0], ' ').trim(); }
        var coords = role.match(/-?\d{1,3}\.\d{3,}\s*[,;]\s*-?\d{1,3}\.\d{3,}/);
        if (coords) { gps = coords[0]; role = role.replace(coords[0], ' ').trim(); }
      }
      out.push({
        role: role,
        name: name,
        phone: String(phoneRaw || '').replace(/[^\d+]/g, ''),
        phoneText: String(phoneRaw || '').trim(),
        gps: String(gps || '').trim(),
        coop: String(coop || '').trim(),
        coopState: coopState(coop),
        coopIcon: coopState(coop) === 'yes' ? '✅' : (coopState(coop) === 'no' ? '❌' : (coopState(coop) === 'other' ? '⚪' : ''))
      });
    });
    return out;
  }

  function dacDiemList(rawText) {
    return String(rawText || '').split(/[,\n;|]/).map(function (tag) { return String(tag || '').trim(); }).filter(Boolean);
  }

  function dacDiemTone(tag) {
    var text = fold(tag);
    for (var i = 0; i < DAC_DIEM_HARD.length; i += 1) {
      if (hasWord(text, DAC_DIEM_HARD[i])) return 'hard';
    }
    for (var j = 0; j < DAC_DIEM_GOOD.length; j += 1) {
      if (hasWord(text, DAC_DIEM_GOOD[j])) return 'good';
    }
    return 'info';
  }

  function dacDiemHtml(rawText, opts) {
    var tags = dacDiemList(rawText);
    if (!tags.length) return '';
    var dark = !!(opts && opts.dark);
    var tones = dark
      ? { good: '#166534', hard: '#9a3412', info: '#1e3a5f' }
      : { good: '#dcfce7', hard: '#ffedd5', info: '#e0f2fe' };
    var inks = dark
      ? { good: '#bbf7d0', hard: '#fed7aa', info: '#bae6fd' }
      : { good: '#14532d', hard: '#7c2d12', info: '#075985' };
    return tags.map(function (tag) {
      var tone = dacDiemTone(tag);
      return '<span style="display:inline-block;background:' + tones[tone] + ';color:' + inks[tone] + ';border-radius:999px;padding:2px 8px;font-size:11.5px;font-weight:700;margin:0 4px 4px 0;">' +
        (tone === 'hard' ? '⚠️ ' : (tone === 'good' ? '👍 ' : '')) + esc(tag) + '</span>';
    }).join('');
  }

  function cadresHtml(record, opts) {
    var raw = typeof record === 'string' ? record : ((record || {}).can_bo || '');
    var list = cadres(raw);
    if (!list.length) return '';
    var dark = !!(opts && opts.dark);
    var ink = dark ? '#e2e8f0' : '#1f2937';
    var muted = dark ? '#94a3b8' : '#6b7280';
    var rule = dark ? '#1e293b' : '#e5e7eb';
    return list.map(function (cadre) {
      var route = cadre.gps && gpsLink(cadre.gps)
        ? ' <a href="' + gpsLink(cadre.gps) + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none;font-weight:800;color:' + (dark ? '#7dd3fc' : '#1d4ed8') + ';">🧭</a>'
        : '';
      var call = cadre.phone
        ? ' <a href="tel:' + esc(cadre.phone) + '" style="text-decoration:none;font-weight:800;color:' + (dark ? '#4ade80' : '#15803d') + ';">📞</a>'
        : '';
      return '<div style="color:' + ink + ';font-size:13px;padding:3px 0;border-bottom:1px solid ' + rule + ';">' +
          '<span style="font-weight:800;">' + cadre.coopIcon + ' ' + esc(cadre.role || 'Cán bộ') + '</span>' +
          (cadre.name ? ' · ' + esc(cadre.name) : '') +
          (cadre.phoneText ? ' · ' + esc(cadre.phoneText) + call : '') +
          route +
          (cadre.gps ? '<div style="color:' + muted + ';font-size:11px;font-family:monospace;">🏠 ' + esc(cadre.gps) + '</div>' : '') +
        '</div>';
    }).join('');
  }

  // Lưu xong thì sửa luôn cache trên máy để lần mở sau thấy dữ liệu mới, không chờ tải lại.
  function updateApLocal(record, fields) {
    if (!record || !fields) return false;
    var changed = false;
    var cacheKeysByTab = { ap_new: ['ap_new', 'apNew'], ap_old: ['ap_old', 'apOld'] };
    AP_CACHE_KEYS.forEach(function (cacheKey) {
      var parsed = null;
      try { parsed = JSON.parse(localStorage.getItem(cacheKey) || 'null'); } catch (e) { return; }
      if (!parsed) return;
      var touched = false;
      Object.keys(cacheKeysByTab).forEach(function (tabName) {
        var list = parsed[cacheKeysByTab[tabName][0]] || parsed[cacheKeysByTab[tabName][1]];
        if (!Array.isArray(list)) return;
        list.forEach(function (row) {
          if (!row || typeof row !== 'object') return;
          var byRow = tabName === record.tabName && record.rowIndex && Number(row.rowIndex) === Number(record.rowIndex);
          var byName = String(row.ap || '').trim() === String(record.ap || '').trim() &&
            String(row.xaphuong || '').trim() === String(record.xaphuong || '').trim();
          if (!byRow && !byName) return;
          Object.keys(fields).forEach(function (name) { row[name] = fields[name]; });
          touched = true;
          changed = true;
        });
      });
      if (touched) {
        try { localStorage.setItem(cacheKey, JSON.stringify(parsed)); } catch (e) {}
      }
    });
    return changed;
  }

  window.F88Ap = {
    CACHE_KEYS: AP_CACHE_KEYS,
    PRESET_ROLES: CAN_BO_PRESET_ROLES,
    placeKey: placeKey,
    readRecords: readRecords,
    findAp: findAp,
    updateApLocal: updateApLocal,
    cadres: cadres,
    coopState: coopState,
    dacDiemList: dacDiemList,
    dacDiemTone: dacDiemTone,
    dacDiemHtml: dacDiemHtml,
    cadresHtml: cadresHtml,
    gpsLink: gpsLink,
    isCoordText: isCoordText
  };
})();

(function () {
  var NEGATIVE = ['-', '--', '0', 'null', 'none', 'ko', 'không', 'chưa', 'chưa check', 'chua'];

  function pick(row, names) {
    if (!row) return '';
    for (var i = 0; i < names.length; i++) {
      var value = row[names[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
    }
    return '';
  }

  function markAsChecked(value) {
    if (!value) return false;
    var text = value.toLowerCase().replace(/\s+/g, ' ');
    for (var i = 0; i < NEGATIVE.length; i++) {
      if (text === NEGATIVE[i]) return false;
    }
    return true;
  }

  function hasGpsCheck(row) {
    return markAsChecked(pick(row, ['Check_GPS', 'check_gps', 'CheckGps', 'gps_check']));
  }

  function hasAoCheck(row) {
    return markAsChecked(pick(row, ['Check_Ao', 'check_ao', 'CheckAo', 'ao_check']));
  }

  // GPS_Chinh chỉ được ghi kèm một lần check GPS, nên nó là dấu vết giữ qua các kỳ tháng.
  function hasMainGps(row) {
    return markAsChecked(pick(row, ['GPS_Chinh', 'gps_chinh', 'GPSChinh', 'Gps_Uu_Tien', 'gps_uu_tien']));
  }

  // Có check GPS là giữ vĩnh viễn: về sau check ảo thì khách vẫn tính là thật và đã tìm ra nhà.
  function getInfo(row) {
    var hasGps = hasGpsCheck(row);
    var hasAo = hasAoCheck(row);
    var real = hasGps || hasMainGps(row);
    return {
      hasGps: hasGps,
      hasAo: hasAo,
      isReal: real,
      houseFound: real,
      onlyAo: hasAo && !real,
      typeText: real ? (hasGps ? (hasAo ? 'GPS thật + ảo' : 'GPS thật') : 'GPS thật (kỳ trước)') : (hasAo ? 'Ảo' : '')
    };
  }

  window.F88Check = {
    getInfo: getInfo,
    hasGpsCheck: hasGpsCheck,
    hasAoCheck: hasAoCheck,
    hasMainGps: hasMainGps
  };
})();

(function () {
  var PHOTO_PREFIX = 'f88_customer_photo_';
  var MAX_PHOTOS = 12;

  function field(row, names) {
    if (!row) return '';
    for (var i = 0; i < names.length; i++) {
      if (Object.prototype.hasOwnProperty.call(row, names[i]) && row[names[i]] != null && String(row[names[i]]).trim() !== '') return row[names[i]];
    }
    var lower = {};
    Object.keys(row).forEach(function (k) { lower[String(k).toLowerCase()] = row[k]; });
    for (var j = 0; j < names.length; j++) {
      var v = lower[String(names[j]).toLowerCase()];
      if (v != null && String(v).trim() !== '') return v;
    }
    return '';
  }

  function getKey(customer, rowIndex) {
    var raw = String(field(customer, ['so_hd']) || field(customer, ['CIF_CODE', 'CIF']) || field(customer, ['Ten_khach_hang']) || ('row' + rowIndex)).trim();
    return encodeURIComponent(raw.toLowerCase()).replace(/[!'()*]/g, function (c) { return '%' + c.charCodeAt(0).toString(16); });
  }

  function storageKey(customer, rowIndex) {
    return PHOTO_PREFIX + getKey(customer, rowIndex);
  }

  function normalizePhoto(raw) {
    if (typeof raw === 'string') return raw ? { u: raw, role: '' } : null;
    if (raw && typeof raw === 'object' && typeof raw.u === 'string' && raw.u) {
      return { u: raw.u, role: (raw.role === 'avatar' || raw.role === 'relative') ? raw.role : '' };
    }
    return null;
  }

  // Ảnh đại diện luôn đứng đầu danh sách nên mọi thẻ ảnh cũ đều hiển thị đúng ảnh anh chọn.
  function orderPhotos(list) {
    var head = [];
    var tail = [];
    list.forEach(function (item) {
      if (item.role === 'avatar' && !head.length) head.push(item); else tail.push(item);
    });
    return head.concat(tail);
  }

  function parseList(raw) {
    if (!raw) return [];
    var text = String(raw).trim();
    if (!text) return [];
    var items = null;
    if (text.charAt(0) === '[') {
      try { items = JSON.parse(text); } catch (e) { items = null; }
      if (!Array.isArray(items)) items = [];
    } else if (text.charAt(0) === '{') {
      try {
        var obj = JSON.parse(text);
        items = obj && Array.isArray(obj.items) ? obj.items : [];
      } catch (e) { items = []; }
    } else {
      // Dữ liệu cũ lưu 1 ảnh dạng data URL trực tiếp.
      items = [text];
    }
    var list = [];
    for (var i = 0; i < items.length; i += 1) {
      var photo = normalizePhoto(items[i]);
      if (photo) list.push(photo);
    }
    return orderPhotos(list);
  }

  function readList(customer, rowIndex) {
    try { return parseList(localStorage.getItem(storageKey(customer, rowIndex))); } catch (e) { return []; }
  }

  function writeList(customer, rowIndex, list) {
    try {
      var key = storageKey(customer, rowIndex);
      if (!list || !list.length) {
        localStorage.removeItem(key);
        emitPhotosChange();
        return true;
      }
      localStorage.setItem(key, JSON.stringify(list));
      emitPhotosChange();
      return true;
    } catch (e) {
      return false;
    }
  }

  // Bảng ảnh hỏi dân nghe sự kiện này để vẽ lại ngay khi anh đổi ⭐ 🧑 trong album.
  function emitPhotosChange() {
    try {
      if (typeof CustomEvent !== 'function' || !document.addEventListener) return;
      document.dispatchEvent(new CustomEvent('f88:photos'));
    } catch (e) {}
  }

  function get(customer, rowIndex) {
    var first = readList(customer, rowIndex)[0];
    return (first && first.u) || '';
  }

  function getAll(customer, rowIndex) {
    return readList(customer, rowIndex).map(function (item) { return item.u; });
  }

  function getAllDetailed(customer, rowIndex) {
    return readList(customer, rowIndex).map(function (item, i) {
      return { url: item.u, role: item.role, index: i };
    });
  }

  // Ảnh nào để đưa dân xem: avatar = mặt khách, relative = người thân hỏi dồn khi không gặp khách.
  function photoRoles(customer, rowIndex) {
    var list = readList(customer, rowIndex);
    var out = { total: list.length, hasPhoto: !!list.length, avatar: '', avatarIndex: -1, isAvatarPicked: false, relative: '', relativeIndex: -1 };
    list.forEach(function (item, i) {
      if (out.avatarIndex < 0 && item.role === 'avatar') { out.avatarIndex = i; out.avatar = item.u; out.isAvatarPicked = true; }
      if (out.relativeIndex < 0 && item.role === 'relative') { out.relativeIndex = i; out.relative = item.u; }
    });
    if (out.avatarIndex < 0 && list.length) { out.avatarIndex = 0; out.avatar = list[0].u; }
    return out;
  }

  function setRole(customer, rowIndex, index, role) {
    var list = readList(customer, rowIndex);
    var idx = Math.floor(Number(index));
    if (!isFinite(idx) || idx < 0 || idx >= list.length) return false;
    var want = (role === 'avatar' || role === 'relative') ? role : '';
    // Chỉ 1 ảnh đại diện; ảnh người thân có thể nhiều tấm.
    list.forEach(function (item, i) {
      if (i === idx) { item.role = want; return; }
      if (want === 'avatar' && item.role === 'avatar') item.role = '';
    });
    return writeList(customer, rowIndex, orderPhotos(list));
  }

  // Ghi đè 1 ảnh duy nhất (giữ tương thích thao tác cũ).
  function save(customer, rowIndex, dataUrl) {
    if (!dataUrl) return false;
    return writeList(customer, rowIndex, [{ u: dataUrl, role: '' }]);
  }

  function addMany(customer, rowIndex, dataUrls) {
    var urls = Array.isArray(dataUrls) ? dataUrls : (dataUrls ? [dataUrls] : []);
    var list = readList(customer, rowIndex);
    var before = list.length;
    var skipped = 0;
    urls.forEach(function (url) {
      if (!url || typeof url !== 'string') return;
      if (list.length >= MAX_PHOTOS) { skipped += 1; return; }
      list.push({ u: url, role: '' });
    });
    var added = list.length - before;
    if (!added) {
      return { ok: skipped > 0, added: 0, total: before, limit: MAX_PHOTOS, skipped: skipped, limitReached: before >= MAX_PHOTOS };
    }
    var ok = writeList(customer, rowIndex, list);
    if (!ok) {
      return { ok: false, added: 0, total: before, limit: MAX_PHOTOS, skipped: skipped + added, limitReached: false };
    }
    return { ok: true, added: added, total: list.length, limit: MAX_PHOTOS, skipped: skipped, limitReached: list.length >= MAX_PHOTOS };
  }

  function removeAt(customer, rowIndex, index) {
    var list = readList(customer, rowIndex);
    var idx = Number(index);
    if (!isFinite(idx) || idx < 0 || idx >= list.length) return false;
    list.splice(Math.floor(idx), 1);
    return writeList(customer, rowIndex, list);
  }

  function remove(customer, rowIndex) {
    try { localStorage.removeItem(storageKey(customer, rowIndex)); return true; } catch (e) { return false; }
  }

  function compressFile(file, callback) {
    if (!file) { callback(''); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxSize = 720;
        var ratio = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round((img.width || 1) * ratio);
        canvas.height = Math.round((img.height || 1) * ratio);
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        try { callback(canvas.toDataURL('image/jpeg', 0.72)); } catch (e) { callback(''); }
      };
      img.onerror = function () { callback(''); };
      img.src = reader.result;
    };
    reader.onerror = function () { callback(''); };
    reader.readAsDataURL(file);
  }

  function compressFiles(files, callback) {
    var arr = Array.prototype.slice.call(files || []);
    var results = [];
    var i = 0;
    if (!arr.length) { callback(results); return; }
    function next() {
      if (i >= arr.length) { callback(results); return; }
      compressFile(arr[i], function (url) {
        i += 1;
        if (url) results.push(url);
        next();
      });
    }
    next();
  }

  var ROLE_LABELS = { avatar: '⭐ Ảnh đại diện', relative: '🧑 Ảnh người thân' };

  function esc(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function openModal(customer, rowIndex, startIndex) {
    var list = readList(customer, rowIndex);
    if (!list.length) return false;
    var old = document.getElementById('f88PhotoModal');
    if (old) old.remove();
    var title = String(field(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'Khách hàng');
    var currentUrl = list[Math.max(0, Math.min(list.length - 1, Number(startIndex) || 0))].u;
    var overlay = document.createElement('div');
    overlay.id = 'f88PhotoModal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:14px;';
    overlay.innerHTML =
      '<div id="f88PhotoModalBox" style="max-width:min(94vw,720px);max-height:94vh;overflow-y:auto;background:#0f172a;border-radius:12px;padding:10px;position:relative;">' +
        '<button type="button" id="f88PhotoModalClose" style="position:absolute;top:6px;right:8px;z-index:3;border:0;border-radius:999px;width:32px;height:32px;font-weight:800;background:#fff;">✕</button>' +
        '<div style="color:#e2e8f0;font-size:13px;font-weight:700;text-align:center;padding:0 34px;">' + esc(title) + '</div>' +
        '<button type="button" id="f88PhotoPrev" style="position:absolute;left:6px;top:46%;transform:translateY(-50%);z-index:3;border:0;border-radius:999px;width:34px;height:34px;font-weight:800;font-size:20px;background:rgba(255,255,255,.9);">‹</button>' +
        '<button type="button" id="f88PhotoNext" style="position:absolute;right:6px;top:46%;transform:translateY(-50%);z-index:3;border:0;border-radius:999px;width:34px;height:34px;font-weight:800;font-size:20px;background:rgba(255,255,255,.9);">›</button>' +
        '<img id="f88PhotoModalImg" src="' + currentUrl + '" alt="Ảnh khách" style="display:block;max-width:100%;max-height:62vh;margin-top:4px;border-radius:8px;object-fit:contain;" />' +
        '<div id="f88PhotoCounter" style="color:#e2e8f0;font-size:12px;font-weight:700;text-align:center;margin-top:4px;"></div>' +
        '<div id="f88PhotoRoles" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;"></div>' +
        '<div id="f88PhotoThumbs" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;max-height:96px;overflow-y:auto;"></div>' +
        '<div style="text-align:center;margin-top:8px;">' +
          '<label style="display:inline-block;background:#1d4ed8;color:#fff;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:700;cursor:pointer;">📷 Thêm ảnh<input type="file" accept="image/*" multiple id="f88PhotoAdd" style="display:none;" /></label>' +
        '</div>' +
      '</div>';

    function currentIndex() {
      for (var i = 0; i < list.length; i += 1) { if (list[i].u === currentUrl) return i; }
      return 0;
    }
    function renderPhoto() {
      list = readList(customer, rowIndex);
      if (!list.length) { closeModal(); return; }
      var idx = currentIndex();
      if (!list[idx] || list[idx].u !== currentUrl) { idx = 0; currentUrl = list[0].u; }
      var img = overlay.querySelector('#f88PhotoModalImg');
      var counter = overlay.querySelector('#f88PhotoCounter');
      var thumbs = overlay.querySelector('#f88PhotoThumbs');
      var roles = overlay.querySelector('#f88PhotoRoles');
      if (img) img.src = list[idx].u;
      if (counter) counter.textContent = (idx + 1) + ' / ' + list.length + ' · ' + (list[idx].role ? ROLE_LABELS[list[idx].role] : 'chưa chọn vai trò');
      if (thumbs) {
        thumbs.innerHTML = list.map(function (item, i) {
          var ring = item.role === 'avatar' ? '#fbbf24' : (item.role === 'relative' ? '#a855f7' : (i === idx ? '#38bdf8' : 'transparent'));
          return '<img data-photo-at="' + i + '" src="' + item.u + '" alt="Ảnh ' + (i + 1) + '" title="' + esc(item.role ? ROLE_LABELS[item.role] : 'Ảnh thường') + '"' +
            ' style="width:46px;height:46px;object-fit:cover;border-radius:6px;border:2px solid ' + ring + ';cursor:pointer;opacity:' + (i === idx ? '1' : '.78') + ';" />';
        }).join('');
      }
      if (roles) {
        var role = list[idx].role;
        roles.innerHTML =
          '<button type="button" data-role="avatar" style="border:1px solid #fbbf24;background:' + (role === 'avatar' ? '#fbbf24' : 'transparent') + ';color:' + (role === 'avatar' ? '#1f2937' : '#fbbf24') + ';border-radius:8px;padding:6px 10px;font-size:13px;font-weight:700;">⭐ Ảnh đại diện</button>' +
          '<button type="button" data-role="relative" style="border:1px solid #a855f7;background:' + (role === 'relative' ? '#a855f7' : 'transparent') + ';color:' + (role === 'relative' ? '#fff' : '#d8b4fe') + ';border-radius:8px;padding:6px 10px;font-size:13px;font-weight:700;">🧑 Ảnh người thân</button>' +
          (role ? '<button type="button" data-role="" style="border:1px solid #475569;background:transparent;color:#cbd5e1;border-radius:8px;padding:6px 10px;font-size:13px;font-weight:700;">✕ Bỏ chọn</button>' : '');
      }
    }
    function step(delta) {
      if (list.length < 2) return;
      var idx = (currentIndex() + delta + list.length) % list.length;
      currentUrl = list[idx].u;
      renderPhoto();
    }
    function closeModal() {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    }
    function onKeyDown(ev) {
      if (ev.key === 'ArrowLeft') { step(-1); return; }
      if (ev.key === 'ArrowRight') { step(1); return; }
      if (ev.key === 'Escape') closeModal();
    }
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay || event.target.id === 'f88PhotoModalClose') { closeModal(); return; }
      if (event.target.id === 'f88PhotoPrev') { step(-1); return; }
      if (event.target.id === 'f88PhotoNext') { step(1); return; }
      var roleBtn = event.target.closest ? event.target.closest('[data-role]') : null;
      if (roleBtn) {
        setRole(customer, rowIndex, currentIndex(), roleBtn.getAttribute('data-role') || '');
        var after = readList(customer, rowIndex);
        currentUrl = after[currentIndex()] ? after[currentIndex()].u : currentUrl;
        renderPhoto();
        return;
      }
      var thumb = event.target.closest ? event.target.closest('[data-photo-at]') : null;
      if (thumb) {
        var at = Math.floor(Number(thumb.getAttribute('data-photo-at')));
        if (list[at]) { currentUrl = list[at].u; renderPhoto(); }
      }
    });
    var addInput = overlay.querySelector('#f88PhotoAdd');
    if (addInput) {
      addInput.addEventListener('change', function (event) {
        var files = event.target && event.target.files;
        compressFiles(files, function (urls) {
          if (!urls.length) { renderPhoto(); return; }
          var res = addMany(customer, rowIndex, urls);
          if (res && res.added) {
            var fresh = readList(customer, rowIndex);
            currentUrl = fresh[Math.max(0, fresh.length - res.added)].u;
          }
          renderPhoto();
        });
      });
    }
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
    renderPhoto();
    return true;
  }

  var FOUND_TIM_NHA = ['Có người biết', 'Gặp người thân', 'Gặp khách hàng'];

  function askStatus(customer) {
    var value = String(field(customer, ['Trang_thai_tim_nha', 'trang_thai_tim_nha']) || '').trim();
    if (value === 'Gặp khách hàng') return { key: 'met', icon: '🚪', label: 'Đã gặp khách', found: true };
    if (FOUND_TIM_NHA.indexOf(value) >= 0) return { key: 'known', icon: '🗣', label: value, found: true };
    if (value === 'Đã tới Ấp') return { key: 'ap', icon: '🏘', label: 'Mới tới ấp', found: false };
    if (value === 'Bỏ địa phương') return { key: 'gone', icon: '🚫', label: 'Bỏ địa phương', found: false };
    return { key: 'none', icon: '❔', label: 'Chưa tìm', found: false };
  }

  function boardItems(customers) {
    var rows = Array.isArray(customers) ? customers : [];
    var priority = window.F88Priority;
    var items = [];
    rows.forEach(function (customer) {
      if (!customer) return;
      var hd = String(field(customer, ['Trang_thai_hd', 'trang_thai_hd']) || '').trim();
      if (hd === 'Đã tất toán') return;
      var name = String(field(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'Khách hàng').trim();
      var phone = String(field(customer, ['sdt', 'SDT', 'So_dien_thoai']) || '').trim();
      var roles = photoRoles(customer, customer.rowIndex || customer['rowIndex']);
      var status = askStatus(customer);
      var ward = priority && priority.wardOf ? priority.wardOf(customer) : { label: '', fullLabel: '', key: '' };
      var rowIndex = customer.rowIndex || customer['rowIndex'] || 0;
      items.push({
        customer: customer,
        rowIndex: rowIndex,
        key: getKey(customer, rowIndex),
        name: name,
        phone: phone,
        status: status,
        ward: ward,
        photo: roles.avatar,
        hasPhoto: roles.hasPhoto,
        isAvatarPicked: roles.isAvatarPicked,
        relative: roles.relative,
        relativeIndex: roles.relativeIndex,
        relativeCount: relativesOf(customer, customer.rowIndex || customer['rowIndex']).length,
        photoCount: roles.total,
        sortKey: (status.found ? 2 : 0) + (roles.hasPhoto ? 0 : 1)
      });
    });
    // Chưa tìm ra nhà + đã có ảnh lên đầu vì đó là khách cầm ảnh đi hỏi được ngay.
    items.sort(function (a, b) {
      if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey;
      return a.name.localeCompare(b.name, 'vi');
    });
    return items;
  }

  var ASK_FILTERS = [
    { key: 'all', label: 'Tất cả' },
    { key: 'unfound', label: '❔ Chưa tìm ra nhà' },
    { key: 'noPhoto', label: '📷 Chưa có ảnh' },
    { key: 'relative', label: '🧑 Có ảnh người thân' }
  ];
  var ASK_VIEW_KEY = 'f88_ask_view_v1';

  function askFilterHit(chipKey, item) {
    if (chipKey === 'unfound') return !item.status.found;
    if (chipKey === 'noPhoto') return !item.hasPhoto;
    if (chipKey === 'relative') return !!item.relative;
    return true;
  }

  // Ảnh người thân = mấy tấm anh check 🧑, đưa ra hỏi dân khi không gặp được khách.
  function relativesOf(customer, rowIndex) {
    return getAllDetailed(customer, rowIndex).filter(function (p) { return p.role === 'relative'; });
  }

  function relativeNoteKey(customer, rowIndex) {
    return 'f88_relative_note_' + getKey(customer, rowIndex);
  }

  function getRelativeNote(customer, rowIndex) {
    try { return String(localStorage.getItem(relativeNoteKey(customer, rowIndex)) || ''); } catch (e) { return ''; }
  }

  function setRelativeNote(customer, rowIndex, value) {
    try {
      var key = relativeNoteKey(customer, rowIndex);
      var text = String(value || '');
      if (text) localStorage.setItem(key, text); else localStorage.removeItem(key);
      return true;
    } catch (e) { return false; }
  }

  function relativeInfo(customer, rowIndex) {
    return {
      name: String(field(customer, ['Nguoi_lien_he', 'nguoi_lien_he']) || '').trim(),
      phone: String(field(customer, ['dalienhe_phone', 'Da_lien_he_phone']) || '').trim(),
      note: getRelativeNote(customer, rowIndex),
      photos: relativesOf(customer, rowIndex)
    };
  }

  function foldNameText(value) {
    var shared = window.F88Priority;
    if (shared && shared.foldText) return shared.foldText(value);
    return String(value || '').toLowerCase();
  }

  // 🧑 Bảng thông tin người thân: ảnh đã đánh dấu + người liên hệ + SĐT + ghi chú máy này.
  function openRelativePanel(item) {
    var stale = document.getElementById('f88AskRelative');
    if (stale) stale.remove();
    var info = relativeInfo(item.customer, item.rowIndex);
    var tel = String(info.phone || '').replace(/[^\d+]/g, '');
    var photosHtml = info.photos.length
      ? info.photos.map(function (photo) {
          return '<img data-rel-at="' + photo.index + '" src="' + photo.url + '" alt="Ảnh người thân" style="width:100%;max-height:46vh;object-fit:contain;background:#111827;border-radius:12px;border:1px solid #a855f7;display:block;" />';
        }).join('<div style="height:8px;"></div>')
      : '<div style="color:#94a3b8;font-size:13px;background:#111827;border:1px solid #334155;border-radius:12px;padding:10px;">Chưa có ảnh nào được check 🧑. Mở album, chọn tấm chụp người thân rồi bấm 🧑.</div>';

    var panel = document.createElement('div');
    panel.id = 'f88AskRelative';
    trackSubPanel('f88AskRelative');
    panel.style.cssText = 'position:fixed;inset:0;z-index:1995;background:rgba(2,6,23,.97);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<div style="flex:1;min-width:0;color:#f1f5f9;font-size:15px;font-weight:800;">🧑 Người thân · ' + esc(item.name) + '</div>' +
        '<button type="button" id="f88AskRelClose" style="border:0;border-radius:999px;width:34px;height:34px;font-weight:800;background:#334155;color:#fff;">✕</button>' +
      '</div>' +
      '<div style="margin-top:10px;background:#111827;border:1px solid #334155;border-radius:12px;padding:10px;font-size:14px;color:#e2e8f0;">' +
        '<div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94a3b8;font-weight:700;">Người liên hệ</span><span style="font-weight:700;text-align:right;">' + esc(info.name || 'chưa có') + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:6px;"><span style="color:#94a3b8;font-weight:700;">SĐT</span>' +
          (tel ? '<a href="tel:' + esc(tel) + '" style="color:#4ade80;font-weight:800;text-decoration:none;">' + esc(info.phone) + ' 📞</a>' : '<span style="color:#64748b;">chưa có</span>') +
        '</div>' +
      '</div>' +
      '<div style="color:#94a3b8;font-size:11.5px;font-weight:800;margin:12px 0 6px;">ẢNH NGƯỜI THÂN · ' + info.photos.length + '</div>' +
      photosHtml +
      '<div style="margin-top:12px;color:#94a3b8;font-size:11.5px;font-weight:800;">GHI CHÚ NGƯỜI THÂN (chỉ máy này)</div>' +
      '<textarea id="f88AskRelNote" rows="3" placeholder="Ví dụ: con trai, hay ở nhà buổi tối, hỏi thêm ông hàng xóm số 12" style="width:100%;box-sizing:border-box;margin-top:4px;background:#111827;color:#e5e7eb;border:1px solid #334155;border-radius:10px;padding:9px 10px;font-size:14px;"></textarea>' +
      '<div style="margin-top:10px;"><button type="button" id="f88AskRelAlbum" style="border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:10px;padding:9px 12px;font-size:13px;font-weight:700;">📷 Mở album · ' + (item.photoCount || 0) + ' ảnh</button></div>';

    var noteBox = panel.querySelector('#f88AskRelNote');
    if (noteBox) noteBox.value = info.note;

    panel.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || target.id === 'f88AskRelClose' || target === panel) { panel.remove(); return; }
      var photo = target.closest ? target.closest('[data-rel-at]') : null;
      if (photo) { openModal(item.customer, item.rowIndex, Number(photo.getAttribute('data-rel-at')) || 0); return; }
      if (target.id === 'f88AskRelAlbum') openModal(item.customer, item.rowIndex, 0);
    });

    var noteTimer = null;
    if (noteBox) {
      noteBox.addEventListener('input', function (event) {
        var value = (event.target && event.target.value) || '';
        if (noteTimer) clearTimeout(noteTimer);
        noteTimer = setTimeout(function () { setRelativeNote(item.customer, item.rowIndex, value); }, 400);
      });
    }

    document.body.appendChild(panel);
    return true;
  }

  var ASK_ROSTER_KEY = 'f88_ask_roster_v1';
  var SUB_PANEL_IDS = ['f88AskRelative', 'f88ApInfo', 'f88ApGps', 'f88AskAdd', 'f88AskRoster'];
  var subPanelOrder = [];

  function closeSubPanels() {
    subPanelOrder = [];
    SUB_PANEL_IDS.forEach(function (id) {
      var node = document.getElementById(id);
      if (node) node.remove();
    });
  }

  // Escape phải đóng bảng mở sau cùng, không đóng theo thứ tự khai báo.
  function trackSubPanel(id) {
    subPanelOrder = subPanelOrder.filter(function (value) { return value !== id; });
    subPanelOrder.push(id);
  }

  function rosterPeriod(opts) {
    var value = String((opts && opts.period) || '').trim();
    if (value) return value;
    try {
      if (window.appState && window.appState.selectedMonth) return String(window.appState.selectedMonth);
      if (window.mapState && window.mapState.selectedMonth) return String(window.mapState.selectedMonth);
    } catch (e) {}
    return 'ky';
  }

  function identityOf(customer) {
    return {
      k: getKey(customer, customer && customer.rowIndex),
      n: String(field(customer, ['Ten_khach_hang', 'ten_khach_hang']) || 'Khách hàng').trim(),
      hd: String(field(customer, ['so_hd']) || '').trim(),
      cif: String(field(customer, ['CIF_CODE', 'CIF']) || '').trim()
    };
  }

  // Khách thêm tay vẫn tra được ảnh vì khoá ảnh suy lại đúng như cũ từ HĐ/CIF/tên.
  function rowFromIdentity(entry) {
    return {
      so_hd: entry.hd || '',
      CIF_CODE: entry.cif || '',
      Ten_khach_hang: entry.n || '',
      sdt: entry.phone || '',
      rowIndex: 0,
      tuDanhSachAp: true
    };
  }

  function readRosterStore() {
    try {
      var parsed = JSON.parse(localStorage.getItem(ASK_ROSTER_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) { return {}; }
  }

  function rosterSlot(period, wardKey) {
    return String(period || 'ky') + '@' + String(wardKey || 'ap');
  }

  function readRoster(period, wardKey) {
    var slot = readRosterStore()[rosterSlot(period, wardKey)];
    return {
      hidden: (slot && Array.isArray(slot.hidden)) ? slot.hidden : [],
      added: (slot && Array.isArray(slot.added)) ? slot.added : []
    };
  }

  function writeRoster(period, wardKey, roster) {
    try {
      var store = readRosterStore();
      store[rosterSlot(period, wardKey)] = { hidden: roster.hidden || [], added: roster.added || [] };
      localStorage.setItem(ASK_ROSTER_KEY, JSON.stringify(store));
      return true;
    } catch (e) { return false; }
  }

  function coordText(value) {
    var nums = String(value || '').match(/-?\d{1,3}\.\d{2,}/g) || [];
    return nums.length >= 2 ? nums[0] + ', ' + nums[1] : '';
  }

  function openPanelShell(id, titleHtml, bodyHtml) {
    var stale = document.getElementById(id);
    if (stale) stale.remove();
    var panel = document.createElement('div');
    panel.id = id;
    panel.style.cssText = 'position:fixed;inset:0;z-index:1996;background:rgba(2,6,23,.97);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px;';
    panel.innerHTML =
      '<div style="display:flex;align-items:center;gap:8px;">' +
        '<div style="flex:1;min-width:0;color:#f1f5f9;font-size:15px;font-weight:800;">' + titleHtml + '</div>' +
        '<button type="button" id="' + id + 'Close" style="border:0;border-radius:999px;width:34px;height:34px;font-weight:800;background:#334155;color:#fff;">✕</button>' +
      '</div>' +
      '<div style="margin-top:10px;">' + bodyHtml + '</div>';
    panel.addEventListener('click', function (event) {
      var target = event.target;
      if (target && (target.id === id + 'Close' || target === panel)) panel.remove();
    });
    document.body.appendChild(panel);
    trackSubPanel(id);
    return panel;
  }

  // 🧾 Hồ sơ ấp: ấp trước sáp nhập, đặc điểm, cán bộ (SĐT gọi ngay, GPS nhà chỉ đường).
  function openApInfoPanel(record, hooks) {
    var apLib = window.F88Ap;
    var info = record || {};
    var gps = String(info.gps || '').trim();
    var route = apLib && gps ? apLib.gpsLink(gps) : '';
    var cadreCount = apLib ? apLib.cadres(info.can_bo).length : 0;
    var body =
      '<div style="background:#111827;border:1px solid #334155;border-radius:12px;padding:10px;color:#e2e8f0;font-size:13.5px;">' +
        '<div style="display:flex;justify-content:space-between;gap:10px;"><span style="color:#94a3b8;font-weight:700;">Ấp</span><span style="font-weight:800;text-align:right;">' + esc(info.ap || '—') + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;gap:10px;margin-top:5px;"><span style="color:#94a3b8;font-weight:700;">Xã • huyện • tỉnh</span><span style="text-align:right;font-size:12.5px;">' + esc(([info.xaphuong, info.quanhuyen, info.tinhtp].filter(Boolean).join(' • ') || '—')) + '</span></div>' +
        (info.ten_cu ? '<div style="margin-top:6px;color:#fbbf24;font-weight:800;">🔁 Trước sáp nhập: ' + esc(info.ten_cu) + '</div>' : '<div style="margin-top:6px;color:#64748b;font-size:12.5px;">Chưa ghi ấp trước sáp nhập.</div>') +
        '<div style="margin-top:6px;font-family:monospace;font-size:12.5px;color:' + (gps ? '#4ade80' : '#fca5a5') + ';">📍 ' + esc(gps || 'chưa có GPS ấp') +
          (route ? ' <a href="' + route + '" target="_blank" rel="noopener noreferrer" style="color:#7dd3fc;font-weight:800;text-decoration:none;">🧭 đi tới</a>' : '') + '</div>' +
      '</div>' +
      '<div style="margin-top:12px;color:#94a3b8;font-size:11.5px;font-weight:800;">ĐẶC ĐIỂM ẤP</div>' +
      (info.dac_diem && apLib
        ? '<div style="margin-top:6px;">' + apLib.dacDiemHtml(info.dac_diem, { dark: true }) + '</div>'
        : '<div style="color:#64748b;font-size:12.5px;">Chưa ghi: ấp kinh doanh, ấp rộng, buôn xong bỏ đi, khó tìm người, dễ kiếm nhà…</div>') +
      '<div style="margin-top:12px;color:#94a3b8;font-size:11.5px;font-weight:800;">CÁN BỘ ẤP · ' + cadreCount + '</div>' +
      (cadreCount && apLib
        ? '<div style="margin-top:6px;">' + apLib.cadresHtml(info, { dark: true }) + '</div>'
        : '<div style="color:#64748b;font-size:12.5px;">Mỗi dòng một cán bộ: <span style="font-family:monospace;">Trưởng ấp | Tên | SĐT | GPS nhà | Có hợp tác</span></div>') +
      (info.ghi_chu ? '<div style="margin-top:12px;color:#94a3b8;font-size:11.5px;font-weight:800;">GHI CHÚ ẤP</div><div style="color:#e2e8f0;font-size:13px;margin-top:4px;">' + esc(info.ghi_chu) + '</div>' : '') +
      '<div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" id="f88ApInfoGps" style="border:1px solid #334155;background:#1e293b;color:#e2e8f0;border-radius:10px;padding:9px 12px;font-size:13px;font-weight:700;">📍 GPS ấp</button>' +
        '<a href="ap.html" target="_blank" rel="noopener noreferrer" style="border:1px solid #334155;border-radius:10px;padding:9px 12px;font-size:13px;font-weight:700;color:#7dd3fc;text-decoration:none;background:transparent;">✏️ Sửa hồ sơ</a>' +
      '</div>' +
      '<div id="f88ApInfoNote" style="margin-top:8px;color:#94a3b8;font-size:12px;"></div>';
    var panel = openPanelShell('f88ApInfo', '🧾 Hồ sơ ấp · ' + esc(info.ap || ''), body);
    var gpsBtn = panel.querySelector('#f88ApInfoGps');
    if (gpsBtn) {
      gpsBtn.addEventListener('click', function () {
        openApGpsPanel(record, hooks);
      });
    }
    return true;
  }

  function openApGpsPanel(record, hooks) {
    var info = record || {};
    var current = String(info.gps || '').trim();
    var body =
      '<div style="color:#94a3b8;font-size:12.5px;font-weight:700;">GPS ấp ' + esc(info.ap || '') + (info.rowIndex ? ' · dòng ' + Number(info.rowIndex) : '') + '</div>' +
      '<input id="f88ApGpsInput" type="text" inputmode="decimal" placeholder="10.031234, 105.771234" value="' + esc(current) + '" style="width:100%;box-sizing:border-box;margin-top:6px;background:#111827;color:#e5e7eb;border:1px solid #334155;border-radius:10px;padding:10px;font-size:15px;font-family:monospace;" />' +
      '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" id="f88ApGpsHere" style="border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:10px;padding:9px 12px;font-size:13px;font-weight:700;">🛰️ Vị trí hiện tại</button>' +
        '<button type="button" id="f88ApGpsSave" style="border:0;background:#1d4ed8;color:#fff;border-radius:10px;padding:9px 14px;font-size:13px;font-weight:800;">💾 Lưu GPS ấp</button>' +
      '</div>' +
      '<div id="f88ApGpsNote" style="margin-top:10px;color:#94a3b8;font-size:12.5px;">Đứng ở chợ/nhà trưởng ấp rồi bấm lưu là nhanh nhất.</div>';
    var panel = openPanelShell('f88ApGps', '📍 GPS ấp', body);
    var input = panel.querySelector('#f88ApGpsInput');
    var note = panel.querySelector('#f88ApGpsNote');
    var here = panel.querySelector('#f88ApGpsHere');
    var save = panel.querySelector('#f88ApGpsSave');
    if (here) {
      here.addEventListener('click', function () {
        if (!navigator.geolocation) { note.textContent = 'Trình duyệt không hỗ trợ định vị.'; return; }
        note.textContent = 'Đang lấy vị trí…';
        navigator.geolocation.getCurrentPosition(function (pos) {
          var lat = Number(pos.coords.latitude).toFixed(6);
          var lng = Number(pos.coords.longitude).toFixed(6);
          if (input) input.value = lat + ', ' + lng;
          note.textContent = 'Đã lấy vị trí — kiểm tra rồi bấm Lưu.';
        }, function () {
          note.textContent = 'Không lấy được vị trí (chưa bật GPS hoặc chưa cho quyền).';
        }, { enableHighAccuracy: true });
      });
    }
    function saveGps() {
      var value = coordText(input ? input.value : '');
      if (!value) { note.textContent = 'Cần tọa độ dạng "10.031234, 105.771234".'; return; }
      if (!info.rowIndex || !info.tabName) {
        note.textContent = 'Bảng này không xác định được dòng ấp trong sheet — sửa GPS ở trang Ấp.';
        return;
      }
      note.textContent = 'Đang lưu GPS ấp…';
      window.F88_API.post('updateApGps', { tabName: info.tabName, rowIndex: Number(info.rowIndex), gps: value }).then(function (res) {
        if (res && res.success) {
          if (window.F88Ap) window.F88Ap.updateApLocal(info, { gps: value, GPS: value });
          note.textContent = 'Đã lưu GPS ấp ' + value;
          if (hooks && hooks.onGpsSaved) hooks.onGpsSaved(value);
        } else {
          note.textContent = (res && res.message) || 'Lưu GPS thất bại — kiểm tra mạng.';
        }
      }).catch(function (error) {
        note.textContent = 'Lỗi lưu: ' + ((error && error.message) || error);
      });
    }
    if (save) save.addEventListener('click', saveGps);
    return true;
  }

  var closeActiveAskBoard = null;

  function openAskBoard(customers, options) {
    var opts = options || {};
    var rows = Array.isArray(customers) ? customers : [];
    var items = boardItems(rows);
    if (!items.length) return false;
    // Bảng mở trước phải gỡ phím tắt của nó, không để listener cũ xen vào.
    if (typeof closeActiveAskBoard === 'function') closeActiveAskBoard();
    var stale = document.getElementById('f88AskBoard');
    if (stale) stale.remove();
    var wardLabel = opts.title || (items[0].ward && items[0].ward.fullLabel) || 'Danh sách khách';
    var ward = items[0].ward || {};
    var mode = 'swipe';
    try { if (localStorage.getItem(ASK_VIEW_KEY) === 'grid') mode = 'grid'; } catch (e) {}

    var period = rosterPeriod(opts);
    var wardKey = opts.wardKey || ward.key || foldNameText(wardLabel).replace(/\s+/g, '');
    var roster = readRoster(period, wardKey);
    var addedRows = {};
    var poolIndex = null;
    var apRecord = window.F88Ap
      ? window.F88Ap.findAp(opts.ap || ward.ap, ward.commune, wardKey)
      : null;
    items = mergeAdded(items);

    var state = { filter: 'all', keyword: '', mode: mode, cursor: 0, list: [], swipeGuard: 0, first: true };
    var anchorCustomer = opts.anchor || null;
    var overlay = document.createElement('div');
    overlay.id = 'f88AskBoard';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:1990;background:#0b1220;display:flex;flex-direction:column;padding:10px;';
    overlay.innerHTML =
      '<div style="flex:0 0 auto;">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<div style="flex:1;min-width:0;color:#f1f5f9;font-size:15px;font-weight:800;">📷 Ảnh hỏi dân</div>' +
          '<button type="button" id="f88AskView" style="border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;"></button>' +
          '<button type="button" id="f88AskClose" style="border:0;border-radius:999px;width:34px;height:34px;font-weight:800;background:#334155;color:#fff;">✕</button>' +
        '</div>' +
        '<div style="color:#94a3b8;font-size:12px;font-weight:700;">' + esc(wardLabel) + ' · <span id="f88AskCount"></span></div>' +
        '<div style="display:flex;gap:6px;margin-top:6px;overflow-x:auto;padding-bottom:2px;">' +
          '<button type="button" id="f88AskApBtn" style="white-space:nowrap;border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;"></button>' +
          '<button type="button" id="f88AskGpsBtn" style="white-space:nowrap;border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;">📍 GPS ấp</button>' +
          '<button type="button" id="f88AskAddBtn" style="white-space:nowrap;border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;">➕ Thêm khách</button>' +
          '<button type="button" id="f88AskRosterBtn" style="white-space:nowrap;border:1px solid #334155;background:transparent;color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;"></button>' +
        '</div>' +
        '<input id="f88AskSearch" type="search" placeholder="Tìm tên, SĐT (không cần dấu)..." style="width:100%;margin-top:6px;box-sizing:border-box;border:1px solid #334155;background:#111827;color:#e5e7eb;border-radius:8px;padding:8px 10px;font-size:14px;" />' +
        '<div id="f88AskChips" style="display:flex;gap:6px;margin-top:6px;overflow-x:auto;"></div>' +
        '<div id="f88AskNote" style="color:#fbbf24;font-size:11.5px;font-weight:700;margin-top:4px;display:none;"></div>' +
      '</div>' +
      '<div id="f88AskStage" style="flex:1 1 auto;min-height:0;position:relative;"></div>' +
      '<div style="flex:0 0 auto;color:#64748b;font-size:11px;text-align:center;padding-top:6px;">Vuốt trái / phải sang khách · chạm ảnh để đổi ⭐ 🧑 hay thêm ảnh</div>';

    function currentItem() { return state.list[state.cursor] || null; }
    function withPhotoCount(list) {
      return list.filter(function (i) { return i.hasPhoto; }).length;
    }
    function hiddenMap() {
      var map = {};
      roster.hidden.forEach(function (entry) { map[entry.k] = 1; });
      return map;
    }
    function poolRows() {
      if (Array.isArray(opts.pool) && opts.pool.length) return opts.pool;
      try {
        if (window.appState && Array.isArray(window.appState.allData) && window.appState.allData.length) return window.appState.allData;
        if (window.mapState && Array.isArray(window.mapState.allData) && window.mapState.allData.length) return window.mapState.allData;
      } catch (e) {}
      return rows;
    }
    function poolRowByKey(key) {
      if (!poolIndex) {
        poolIndex = {};
        var pool = poolRows();
        for (var i = 0; i < pool.length; i += 1) {
          var row = pool[i];
          if (!row) continue;
          var rowKey = getKey(row, row.rowIndex);
          if (!poolIndex[rowKey]) poolIndex[rowKey] = row;
        }
      }
      return poolIndex[key] || null;
    }
    // Khách thêm tay (khác ấp hoặc danh sách offline) nhập vào cùng bảng của ấp này.
    function mergeAdded(base) {
      var present = {};
      base.forEach(function (item) { present[item.key] = 1; });
      roster.added.forEach(function (entry) {
        if (present[entry.k]) return;
        var source = poolRowByKey(entry.k);
        if (!source) {
          if (!addedRows[entry.k]) addedRows[entry.k] = rowFromIdentity(entry);
          source = addedRows[entry.k];
        }
        var extra = boardItems([source])[0];
        if (!extra) return;
        extra.fromRoster = true;
        base.push(extra);
        present[entry.k] = 1;
      });
      return base;
    }
    function buildItems() {
      return mergeAdded(boardItems(rows));
    }
    function unhiddenItems() {
      var hidden = hiddenMap();
      return items.filter(function (item) { return !hidden[item.key]; });
    }
    function visibleItems() {
      var kw = foldNameText(state.keyword.trim());
      return unhiddenItems().filter(function (item) {
        if (kw && foldNameText(item.name + ' ' + item.phone).indexOf(kw) < 0) return false;
        return askFilterHit(state.filter, item);
      });
    }
    function resetList(keepAnchor) {
      var anchor = keepAnchor ? (currentItem() || {}).customer : null;
      state.list = visibleItems();
      var idx = 0;
      if (anchor) {
        for (var i = 0; i < state.list.length; i += 1) {
          if (state.list[i].customer === anchor) { idx = i; break; }
        }
      }
      state.cursor = state.list.length ? Math.min(idx, state.list.length - 1) : 0;
    }
    function renderChips() {
      var chips = overlay.querySelector('#f88AskChips');
      if (!chips) return;
      var pool = unhiddenItems();
      chips.innerHTML = ASK_FILTERS.map(function (chip) {
        var n = pool.filter(function (item) { return askFilterHit(chip.key, item); }).length;
        var on = state.filter === chip.key;
        return '<button type="button" data-ask-filter="' + chip.key + '" style="white-space:nowrap;border:1px solid ' + (on ? '#38bdf8' : '#334155') + ';background:' + (on ? '#0369a1' : 'transparent') + ';color:#e2e8f0;border-radius:999px;padding:5px 10px;font-size:12px;font-weight:700;">' + chip.label + ' ' + n + '</button>';
      }).join('');
    }
    function note(message, tone) {
      var box = overlay.querySelector('#f88AskNote');
      if (!box) return;
      box.textContent = message || '';
      box.style.display = message ? 'block' : 'none';
      box.style.color = tone === 'bad' ? '#fca5a5' : '#fbbf24';
    }
    function renderHead() {
      var count = overlay.querySelector('#f88AskCount');
      if (count) {
        count.textContent = state.list.length + ' khách · ' + withPhotoCount(state.list) + ' có ảnh' +
          (state.mode === 'swipe' && state.list.length ? ' · ' + (state.cursor + 1) + '/' + state.list.length : '');
      }
      var viewBtn = overlay.querySelector('#f88AskView');
      if (viewBtn) viewBtn.textContent = state.mode === 'swipe' ? '☰ Danh sách' : '👆 Từng khách';
      var apBtn = overlay.querySelector('#f88AskApBtn');
      if (apBtn) apBtn.textContent = apRecord ? '🧾 Hồ sơ ấp' : '🧾 Chưa có hồ sơ ấp';
      var gpsBtn = overlay.querySelector('#f88AskGpsBtn');
      if (gpsBtn) {
        var hasGps = !!(apRecord && coordText(apRecord.gps));
        gpsBtn.textContent = hasGps ? '📍 GPS ấp ✓' : '📍 Cập nhật GPS ấp';
        gpsBtn.style.borderColor = hasGps ? '#166534' : '#7c2d12';
      }
      var rosterBtn = overlay.querySelector('#f88AskRosterBtn');
      if (rosterBtn) {
        var tags = [];
        if (roster.added.length) tags.push('+' + roster.added.length);
        if (roster.hidden.length) tags.push('−' + roster.hidden.length);
        rosterBtn.textContent = '📋 Ấp trên máy' + (tags.length ? ' ' + tags.join(' ') : '');
        rosterBtn.style.borderColor = tags.length ? '#38bdf8' : '#334155';
      }
    }
    function swipeCardHtml(item) {
      var face = item.hasPhoto
        ? '<img id="f88AskPhoto" src="' + item.photo + '" alt="' + esc(item.name) + '" style="max-width:100%;max-height:44vh;object-fit:contain;border-radius:14px;background:#1e293b;border:2px solid ' + (item.isAvatarPicked ? '#fbbf24' : '#334155') + ';" />'
        : '<div style="width:154px;height:154px;border-radius:14px;background:#111827;border:1px dashed #475569;color:#64748b;display:flex;align-items:center;justify-content:center;font-size:46px;font-weight:800;">?</div>';
      return '<div style="position:absolute;left:2px;top:40%;width:44px;height:62px;border:0;border-radius:12px;background:#1e293b;color:#e2e8f0;font-size:26px;font-weight:800;" id="f88AskPrev">‹</div>' +
        '<div style="position:absolute;right:2px;top:40%;width:44px;height:62px;border:0;border-radius:12px;background:#1e293b;color:#e2e8f0;font-size:26px;font-weight:800;" id="f88AskNext">›</div>' +
        '<div style="width:100%;max-width:520px;margin:0 auto;text-align:center;padding:0 50px;box-sizing:border-box;">' +
          '<div id="f88AskName" style="color:#f8fafc;font-size:19px;font-weight:800;line-height:1.2;">' + esc(item.name) + '</div>' +
          '<div style="color:#94a3b8;font-size:12.5px;font-weight:700;margin-top:3px;">' + item.status.icon + ' ' + esc(item.status.label) + (item.phone ? ' · ' + esc(item.phone) : '') + (item.photoCount ? ' · ' + item.photoCount + '📷' : '') + '</div>' +
          '<div style="margin-top:8px;">' + face + '</div>' +
          (item.hasPhoto ? '' : '<div style="color:#fca5a5;font-size:12px;margin-top:6px;">Chưa có ảnh – mở album để thêm</div>') +
          '<div style="margin-top:12px;display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">' +
            '<button type="button" id="f88AskRel" style="border:1px solid ' + (item.relative ? '#a855f7' : '#334155') + ';background:' + (item.relative ? '#4c1d95' : 'transparent') + ';color:#f5f3ff;border-radius:999px;padding:10px 16px;font-size:14px;font-weight:800;">🧑 Người thân' + (item.relativeCount ? ' ' + item.relativeCount : '') + '</button>' +
            '<button type="button" id="f88AskHide" style="border:1px solid #334155;background:transparent;color:#cbd5e1;border-radius:999px;padding:10px 12px;font-size:13px;font-weight:800;">' + (item.fromRoster ? '➖ Bỏ khỏi bảng' : '➖ Ẩn khách này') + '</button>' +
          '</div>' +
        '</div>';
    }
    function gridCardHtml(item, at) {
      var face = item.hasPhoto
        ? '<img src="' + item.photo + '" alt="' + esc(item.name) + '" loading="lazy" style="width:100%;height:112px;object-fit:cover;border-radius:8px;background:#1e293b;" />'
        : '<div style="width:100%;height:112px;border-radius:8px;background:#1e293b;color:#64748b;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;">?</div>';
      var badges = (item.relative ? '<span style="color:#d8b4fe;">🧑</span> ' : '') + '<span>' + item.status.icon + '</span>' + (item.hasPhoto ? '' : ' <span style="color:#fca5a5;">chưa ảnh</span>') + (item.fromRoster ? ' <span style="color:#7dd3fc;">➕</span>' : '');
      return '<div data-ask-at="' + at + '" style="background:#111827;border:1px solid ' + (item.status.found ? '#1f2f45' : '#7c2d12') + ';border-radius:10px;padding:6px;cursor:pointer;">' +
          '<div style="color:#f8fafc;font-size:12.5px;font-weight:800;line-height:1.25;min-height:32px;overflow:hidden;">' + esc(item.name) + '</div>' +
          face +
          '<div style="font-size:11px;margin-top:4px;display:flex;justify-content:space-between;align-items:center;gap:4px;color:#94a3b8;">' +
            '<span>' + badges + '</span>' +
            '<span style="display:flex;align-items:center;gap:4px;"><span style="color:#475569;">' + (item.photoCount || 0) + '📷</span>' +
              '<button type="button" id="f88AskGridHide_' + at + '" style="border:1px solid #334155;background:transparent;color:#cbd5e1;border-radius:6px;padding:1px 6px;font-size:11px;font-weight:800;">➖</button>' +
            '</span>' +
          '</div>' +
        '</div>';
    }
    function renderStage() {
      var stage = overlay.querySelector('#f88AskStage');
      if (!stage) return;
      if (!state.list.length) {
        stage.style.cssText = 'flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;';
        stage.innerHTML = '<div style="color:#94a3b8;font-size:13px;text-align:center;">Không có khách nào trong bộ lọc này.</div>';
        return;
      }
      if (state.mode === 'grid') {
        stage.style.cssText = 'flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:8px;align-content:start;margin-top:8px;';
        stage.innerHTML = state.list.map(function (item) { return gridCardHtml(item, items.indexOf(item)); }).join('');
        return;
      }
      stage.style.cssText = 'flex:1 1 auto;min-height:0;position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center;touch-action:pan-y;';
      stage.innerHTML = swipeCardHtml(currentItem());
    }
    function renderAll(keepAnchor) {
      resetList(keepAnchor);
      if (state.first) {
        state.first = false;
        if (anchorCustomer) {
          for (var i = 0; i < state.list.length; i += 1) {
            if (state.list[i].customer === anchorCustomer) { state.cursor = i; break; }
          }
        }
      }
      renderHead();
      renderChips();
      renderStage();
    }
    function step(delta) {
      if (state.mode !== 'swipe' || state.list.length < 2) return;
      state.cursor = (state.cursor + delta + state.list.length) % state.list.length;
      renderHead();
      renderStage();
    }
    function guardSwipe() {
      state.swipeGuard = Date.now();
    }
    function swipeBlocked() {
      return Date.now() - state.swipeGuard < 400;
    }
    function rebuild() {
      items = buildItems();
      renderAll(true);
    }
    function refreshRoster(message, tone) {
      persistRoster();
      rebuild();
      if (message) note(message, tone);
    }
    function persistRoster() {
      if (!writeRoster(period, wardKey, roster)) note('Máy không lưu được danh sách ấp (bộ nhớ đầy).', 'bad');
    }
    function hideItem(item) {
      if (!item) return;
      if (item.fromRoster) {
        roster.added = roster.added.filter(function (entry) { return entry.k !== item.key; });
        refreshRoster('Đã bỏ ' + item.name + ' khỏi danh sách ấp.', 'ok');
        return;
      }
      if (!roster.hidden.some(function (entry) { return entry.k === item.key; })) {
        roster.hidden.push({ k: item.key, n: item.name });
      }
      refreshRoster('Đã ẩn ' + item.name + ' · bấm 📋 Ấp trên máy để hiện lại.', 'ok');
    }
    function addCustomer(row) {
      var entry = identityOf(row);
      if (!roster.added.some(function (item) { return item.k === entry.k; })) roster.added.push(entry);
      refreshRoster('Đã thêm ' + entry.n + ' vào bảng ấp này (chỉ máy này).', 'ok');
    }
    function unhideByIndex(at) {
      var removed = roster.hidden.splice(at, 1)[0];
      if (removed) refreshRoster('Đã hiện lại ' + removed.n + '.', 'ok');
    }
    function unhideAllHidden() {
      var n = roster.hidden.length;
      roster.hidden = [];
      refreshRoster(n ? 'Đã hiện lại ' + n + ' khách đã ẩn.' : '', 'ok');
    }
    function removeAddedByIndex(at) {
      var removed = roster.added.splice(at, 1)[0];
      if (removed) refreshRoster('Đã bỏ ' + removed.n + ' khỏi bảng.', 'ok');
    }
    function apInfoRecord() {
      return apRecord || {
        ap: ward.ap || wardLabel,
        xaphuong: ward.commune || '',
        tabName: '',
        rowIndex: 0,
        gps: '',
        ten_cu: '',
        dac_diem: '',
        can_bo: '',
        ghi_chu: ''
      };
    }
    function onGpsSaved(value) {
      apRecord = apRecord || apInfoRecord();
      apRecord.gps = value;
      renderHead();
      openApInfoPanel(apInfoRecord(), { onGpsSaved: onGpsSaved });
    }
    // Ô tìm khách trong kỳ để thêm vào bảng ấp (không ghi sang sheet).
    function openAddPanel() {
      var panel = openPanelShell('f88AskAdd', '➕ Thêm khách vào bảng ấp',
        '<input id="f88AskAddSearch" type="search" placeholder="Gõ tên hoặc SĐT (không cần dấu)..." style="width:100%;box-sizing:border-box;background:#111827;color:#e5e7eb;border:1px solid #334155;border-radius:10px;padding:10px;font-size:15px;" />' +
        '<div id="f88AskAddNote" style="color:#94a3b8;font-size:12px;margin-top:6px;"></div>' +
        '<div id="f88AskAddList" style="margin-top:8px;"></div>');
      var search = panel.querySelector('#f88AskAddSearch');
      var listBox = panel.querySelector('#f88AskAddList');
      var noteBox = panel.querySelector('#f88AskAddNote');
      var hits = [];
      function draw() {
        var kw = foldNameText(String((search && search.value) || '').trim());
        var hidden = hiddenMap();
        var present = {};
        items.forEach(function (item) { present[item.key] = 1; });
        var found = [];
        var pool = poolRows();
        for (var i = 0; i < pool.length && found.length < 60; i += 1) {
          var row = pool[i];
          if (!row) continue;
          var key = getKey(row, row.rowIndex);
          if (present[key] || hidden[key]) continue;
          if (String(field(row, ['Trang_thai_hd']) || '').trim() === 'Đã tất toán') continue;
          var name = String(field(row, ['Ten_khach_hang']) || 'Khách hàng');
          var phone = String(field(row, ['sdt', 'SDT', 'So_dien_thoai']) || '');
          if (kw.length >= 2 && foldNameText(name + ' ' + phone).indexOf(kw) < 0) continue;
          found.push(row);
        }
        hits = found;
        if (noteBox) {
          noteBox.textContent = kw.length < 2
            ? 'Gõ tên hoặc SĐT để tìm trong kỳ ' + period + ' · khách được thêm chỉ hiện trên máy này.'
            : hits.length + ' khách khớp chưa có trong bảng ấp.';
        }
        if (listBox) {
          listBox.innerHTML = hits.length ? hits.map(function (row, at) {
            var w = window.F88Priority && window.F88Priority.wardOf ? window.F88Priority.wardOf(row) : { fullLabel: '' };
            var name = String(field(row, ['Ten_khach_hang']) || 'Khách hàng');
            var phone = String(field(row, ['sdt', 'SDT', 'So_dien_thoai']) || '');
            return '<button type="button" id="f88AskAddPick_' + at + '" style="width:100%;text-align:left;border:1px solid #334155;background:#111827;color:#e2e8f0;border-radius:10px;padding:9px 10px;margin-bottom:6px;font-size:13.5px;font-weight:700;">' +
              esc(name) + '<span style="color:#94a3b8;font-weight:600;"> · ' + esc(w.fullLabel || 'chưa rõ ấp') + (phone ? ' · ' + esc(phone) : '') + ' ➕</span></button>';
          }).join('') : '<div style="color:#64748b;font-size:13px;">Không tìm thấy khách khớp trong kỳ này.</div>';
        }
      }
      if (search) search.addEventListener('input', draw);
      panel.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || !target.id) return;
        var picked = /^f88AskAddPick_(\d+)$/.exec(target.id);
        if (!picked) return;
        var row = hits[Number(picked[1])];
        if (!row) return;
        addCustomer(row);
        draw();
      });
      draw();
      return true;
    }
    function openRosterPanel() {
      var panel = openPanelShell('f88AskRoster', '📋 Danh sách ấp trên máy', '<div id="f88AskRosterBody"></div>');
      var box = panel.querySelector('#f88AskRosterBody');
      var btnStyle = 'border:1px solid #334155;background:#1e293b;color:#e2e8f0;border-radius:8px;padding:5px 9px;font-size:12px;font-weight:800;';
      function draw() {
        if (!box) return;
        var addedHtml = roster.added.length
          ? roster.added.map(function (entry, at) {
              return '<div style="display:flex;align-items:center;gap:8px;color:#e2e8f0;font-size:13px;border-bottom:1px solid #1e293b;padding:6px 0;">' +
                '<span style="flex:1;min-width:0;">➕ ' + esc(entry.n) + '</span>' +
                '<button type="button" id="f88AskRosterDel_' + at + '" style="' + btnStyle + '">Bỏ</button></div>';
            }).join('')
          : '<div style="color:#64748b;font-size:12.5px;">Chưa thêm khách nào từ ấp khác.</div>';
        var hiddenHtml = roster.hidden.length
          ? roster.hidden.map(function (entry, at) {
              return '<div style="display:flex;align-items:center;gap:8px;color:#e2e8f0;font-size:13px;border-bottom:1px solid #1e293b;padding:6px 0;">' +
                '<span style="flex:1;min-width:0;">🙈 ' + esc(entry.n) + '</span>' +
                '<button type="button" id="f88AskRosterShow_' + at + '" style="' + btnStyle + '">↩️ Hiện</button></div>';
            }).join('') +
            '<div style="margin-top:8px;"><button type="button" id="f88AskRosterShowAll" style="' + btnStyle + '">↩️ Hiện tất cả · ' + roster.hidden.length + '</button></div>'
          : '<div style="color:#64748b;font-size:12.5px;">Chưa ẩn khách nào.</div>';
        box.innerHTML =
          '<div style="color:#94a3b8;font-size:12px;">Kỳ ' + esc(period) + ' · chỉ máy này, không ghi sang sheet.</div>' +
          '<div style="margin-top:10px;color:#94a3b8;font-size:11.5px;font-weight:800;">KHÁCH THÊM VÀO ẤP · ' + roster.added.length + '</div>' +
          addedHtml +
          '<div style="margin-top:14px;color:#94a3b8;font-size:11.5px;font-weight:800;">KHÁCH ĐANG ẨN · ' + roster.hidden.length + '</div>' +
          hiddenHtml;
      }
      panel.addEventListener('click', function (event) {
        var target = event.target;
        if (!target || !target.id) return;
        var del = /^f88AskRosterDel_(\d+)$/.exec(target.id);
        if (del) { removeAddedByIndex(Number(del[1])); draw(); return; }
        var show = /^f88AskRosterShow_(\d+)$/.exec(target.id);
        if (show) { unhideByIndex(Number(show[1])); draw(); return; }
        if (target.id === 'f88AskRosterShowAll') { unhideAllHidden(); draw(); }
      });
      draw();
      return true;
    }
    function closeBoard() {
      document.removeEventListener('keydown', onBoardKey);
      document.removeEventListener('f88:photos', rebuild);
      if (closeActiveAskBoard === closeBoard) closeActiveAskBoard = null;
      overlay.remove();
      closeSubPanels();
    }
    function onBoardKey(ev) {
      if (ev.key === 'Escape') {
        for (var i = subPanelOrder.length - 1; i >= 0; i -= 1) {
          var open = document.getElementById(subPanelOrder[i]);
          if (!open) { subPanelOrder.splice(i, 1); continue; }
          open.remove();
          subPanelOrder.splice(i, 1);
          return;
        }
        closeBoard();
        return;
      }
      if (ev.key === 'ArrowLeft') step(-1);
      if (ev.key === 'ArrowRight') step(1);
    }

    overlay.addEventListener('click', function (event) {
      var target = event.target;
      if (!target) return;
      if (target.id === 'f88AskClose') { closeBoard(); return; }
      if (target.id === 'f88AskView') {
        state.mode = state.mode === 'swipe' ? 'grid' : 'swipe';
        try { localStorage.setItem(ASK_VIEW_KEY, state.mode); } catch (e) {}
        renderAll(true);
        return;
      }
      if (target.id === 'f88AskPrev') { step(-1); return; }
      if (target.id === 'f88AskNext') { step(1); return; }
      if (target.id === 'f88AskRel') {
        var shown = currentItem();
        if (shown) openRelativePanel(shown);
        return;
      }
      if (target.id === 'f88AskHide') { hideItem(currentItem()); return; }
      if (target.id === 'f88AskApBtn') { openApInfoPanel(apInfoRecord(), { onGpsSaved: onGpsSaved }); return; }
      if (target.id === 'f88AskGpsBtn') { openApGpsPanel(apInfoRecord(), { onGpsSaved: onGpsSaved }); return; }
      if (target.id === 'f88AskAddBtn') { openAddPanel(); return; }
      if (target.id === 'f88AskRosterBtn') { openRosterPanel(); return; }
      var gridHide = /^f88AskGridHide_(\d+)$/.exec(target.id || '');
      if (gridHide) { hideItem(items[Number(gridHide[1])]); return; }
      var chip = target.closest ? target.closest('[data-ask-filter]') : null;
      if (chip) {
        state.filter = chip.getAttribute('data-ask-filter') || 'all';
        renderAll(false);
        return;
      }
      if (target.id === 'f88AskPhoto') {
        if (swipeBlocked()) return;
        var swipeItem = currentItem();
        if (swipeItem) openModal(swipeItem.customer, swipeItem.rowIndex, 0);
        return;
      }
      var card = target.closest ? target.closest('[data-ask-at]') : null;
      if (card) {
        var picked = items[Math.floor(Number(card.getAttribute('data-ask-at')))];
        if (picked) openModal(picked.customer, picked.rowIndex, 0);
      }
    });

    var search = overlay.querySelector('#f88AskSearch');
    if (search) {
      search.addEventListener('input', function (event) {
        state.keyword = String((event.target && event.target.value) || '');
        renderAll(true);
      });
    }

    // Vuốt trên điện thoại / kéo chuột trên máy tính để sang khách kế tiếp.
    var stage = overlay.querySelector('#f88AskStage');
    var drag = { x: 0, y: 0, active: false };
    if (stage) {
      stage.addEventListener('touchstart', function (event) {
        var touch = (event.touches || [])[0];
        if (!touch) return;
        drag.x = touch.clientX; drag.y = touch.clientY; drag.active = true;
      });
      stage.addEventListener('touchend', function (event) {
        if (!drag.active) return;
        drag.active = false;
        var touch = (event.changedTouches || [])[0];
        if (!touch) return;
        var dx = touch.clientX - drag.x;
        var dy = touch.clientY - drag.y;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) { guardSwipe(); step(dx < 0 ? 1 : -1); }
      });
      stage.addEventListener('mousedown', function (event) { drag.x = event.clientX; drag.y = event.clientY; drag.active = true; });
      stage.addEventListener('mouseup', function (event) {
        if (!drag.active) return;
        drag.active = false;
        var dx = event.clientX - drag.x;
        var dy = event.clientY - drag.y;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) { guardSwipe(); step(dx < 0 ? 1 : -1); }
      });
    }

    try { document.addEventListener('f88:photos', rebuild); } catch (e) {}
    document.addEventListener('keydown', onBoardKey);
    closeActiveAskBoard = closeBoard;
    document.body.appendChild(overlay);
    renderAll(false);
    return true;
  }

  window.F88Photos = {
    MAX_PHOTOS: MAX_PHOTOS,
    getKey: getKey,
    get: get,
    getAll: getAll,
    getAllDetailed: getAllDetailed,
    photoRoles: photoRoles,
    setRole: setRole,
    save: save,
    addMany: addMany,
    removeAt: removeAt,
    remove: remove,
    compressFile: compressFile,
    compressFiles: compressFiles,
    openModal: openModal,
    relativesOf: relativesOf,
    relativeInfo: relativeInfo,
    getRelativeNote: getRelativeNote,
    setRelativeNote: setRelativeNote,
    openRelativePanel: openRelativePanel,
    openApInfoPanel: openApInfoPanel,
    openApGpsPanel: openApGpsPanel,
    readRoster: readRoster,
    writeRoster: writeRoster,
    rosterSlot: rosterSlot,
    coordText: coordText,
    boardItems: boardItems,
    openAskBoard: openAskBoard
  };
})();
