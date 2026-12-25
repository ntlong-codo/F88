(function () {
  window.F88_API_URL = window.F88_API_URL || 'https://script.google.com/macros/s/AKfycbwX_QyhBp0OZBJ5fy9nUUJgFkZubCcTu1Mk4XouKwl-QBlBO61yYwobIW6y9yhQ5_o/exec';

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
    parseDate: parseDate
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

  function parseList(raw) {
    if (!raw) return [];
    var text = String(raw).trim();
    if (!text) return [];
    if (text.charAt(0) === '[') {
      try {
        var arr = JSON.parse(text);
        return Array.isArray(arr) ? arr.filter(function (item) { return typeof item === 'string' && item; }) : [];
      } catch (e) { return []; }
    }
    if (text.charAt(0) === '{') {
      try {
        var obj = JSON.parse(text);
        return obj && Array.isArray(obj.items) ? obj.items.filter(function (item) { return typeof item === 'string' && item; }) : [];
      } catch (e) { return []; }
    }
    // Dữ liệu cũ lưu 1 ảnh dạng data URL trực tiếp.
    return [text];
  }

  function readList(customer, rowIndex) {
    try { return parseList(localStorage.getItem(storageKey(customer, rowIndex))); } catch (e) { return []; }
  }

  function writeList(customer, rowIndex, list) {
    try {
      var key = storageKey(customer, rowIndex);
      if (!list || !list.length) {
        localStorage.removeItem(key);
        return true;
      }
      localStorage.setItem(key, JSON.stringify(list));
      return true;
    } catch (e) {
      return false;
    }
  }

  function get(customer, rowIndex) {
    return readList(customer, rowIndex)[0] || '';
  }

  function getAll(customer, rowIndex) {
    return readList(customer, rowIndex);
  }

  // Ghi đè 1 ảnh duy nhất (giữ tương thích thao tác cũ).
  function save(customer, rowIndex, dataUrl) {
    if (!dataUrl) return false;
    return writeList(customer, rowIndex, [dataUrl]);
  }

  function addMany(customer, rowIndex, dataUrls) {
    var urls = Array.isArray(dataUrls) ? dataUrls : (dataUrls ? [dataUrls] : []);
    var list = readList(customer, rowIndex);
    var before = list.length;
    var skipped = 0;
    urls.forEach(function (url) {
      if (!url || typeof url !== 'string') return;
      if (list.length >= MAX_PHOTOS) { skipped += 1; return; }
      list.push(url);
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

  function openModal(customer, rowIndex, startIndex) {
    var list = readList(customer, rowIndex);
    if (!list.length) return false;
    var old = document.getElementById('f88PhotoModal');
    if (old) old.remove();
    var current = Math.max(0, Math.min(list.length - 1, Number(startIndex) || 0));
    var multiple = list.length > 1;
    var overlay = document.createElement('div');
    overlay.id = 'f88PhotoModal';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;padding:14px;';
    var thumbsHtml = multiple
      ? '<div id="f88PhotoThumbs" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;max-height:88px;overflow-y:auto;">' +
          list.map(function (url, i) {
            return '<img data-photo-idx="' + i + '" src="' + url + '" alt="Ảnh ' + (i + 1) + '" style="width:46px;height:46px;object-fit:cover;border-radius:6px;border:2px solid transparent;cursor:pointer;opacity:.75;" />';
          }).join('') +
        '</div>'
      : '';
    overlay.innerHTML =
      '<div id="f88PhotoModalBox" style="max-width:min(94vw,720px);max-height:92vh;background:#0f172a;border-radius:12px;padding:10px;position:relative;">' +
        '<button type="button" id="f88PhotoModalClose" style="position:absolute;top:6px;right:8px;z-index:3;border:0;border-radius:999px;width:32px;height:32px;font-weight:800;background:#fff;">✕</button>' +
        (multiple ? '<button type="button" id="f88PhotoPrev" style="position:absolute;left:6px;top:50%;transform:translateY(-50%);z-index:3;border:0;border-radius:999px;width:34px;height:34px;font-weight:800;font-size:20px;background:rgba(255,255,255,.9);">‹</button>' : '') +
        (multiple ? '<button type="button" id="f88PhotoNext" style="position:absolute;right:6px;top:50%;transform:translateY(-50%);z-index:3;border:0;border-radius:999px;width:34px;height:34px;font-weight:800;font-size:20px;background:rgba(255,255,255,.9);">›</button>' : '') +
        '<img id="f88PhotoModalImg" src="' + list[current] + '" alt="Ảnh khách" style="display:block;max-width:100%;max-height:74vh;border-radius:8px;object-fit:contain;" />' +
        '<div id="f88PhotoCounter" style="color:#e2e8f0;font-size:12px;font-weight:700;text-align:center;margin-top:4px;">' + (current + 1) + ' / ' + list.length + '</div>' +
        thumbsHtml +
      '</div>';

    function renderPhoto() {
      var img = overlay.querySelector('#f88PhotoModalImg');
      var counter = overlay.querySelector('#f88PhotoCounter');
      if (img) img.src = list[current];
      if (counter) counter.textContent = (current + 1) + ' / ' + list.length;
      var thumbs = overlay.querySelectorAll('[data-photo-idx]');
      Array.prototype.forEach.call(thumbs, function (th) {
        var active = Number(th.getAttribute('data-photo-idx')) === current;
        th.style.borderColor = active ? '#38bdf8' : 'transparent';
        th.style.opacity = active ? '1' : '.75';
      });
    }
    function closeModal() {
      document.removeEventListener('keydown', onKeyDown);
      overlay.remove();
    }
    function onKeyDown(ev) {
      if (!multiple) return;
      if (ev.key === 'ArrowLeft') { current = (current - 1 + list.length) % list.length; renderPhoto(); }
      else if (ev.key === 'ArrowRight') { current = (current + 1) % list.length; renderPhoto(); }
      else if (ev.key === 'Escape') closeModal();
    }
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay || event.target.id === 'f88PhotoModalClose') { closeModal(); return; }
      var prevBtn = event.target.closest ? event.target.closest('#f88PhotoPrev') : null;
      if (prevBtn && multiple) { current = (current - 1 + list.length) % list.length; renderPhoto(); return; }
      var nextBtn = event.target.closest ? event.target.closest('#f88PhotoNext') : null;
      if (nextBtn && multiple) { current = (current + 1) % list.length; renderPhoto(); return; }
      var thumb = event.target.closest ? event.target.closest('[data-photo-idx]') : null;
      if (thumb) {
        current = Number(thumb.getAttribute('data-photo-idx')) || 0;
        renderPhoto();
      }
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
    renderPhoto();
    return true;
  }

  window.F88Photos = {
    MAX_PHOTOS: MAX_PHOTOS,
    getKey: getKey,
    get: get,
    getAll: getAll,
    save: save,
    addMany: addMany,
    removeAt: removeAt,
    remove: remove,
    compressFile: compressFile,
    compressFiles: compressFiles,
    openModal: openModal
  };
})();
