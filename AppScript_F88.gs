var STANDARD_HEADERS = [
  'so_hd',
  'Ten_khach_hang',
  'sdt',
  'Trang_thai_hd',
  'Trang_thai_tim_nha',
  'Muc_do_kho',
  'Check_Ao',
  'Check_GPS',
  'Ghi_chu',
  'Nguoi_lien_he',
  'WARD_HO_KHAU',
  'WARD_TAM_TRU',
  'SHOPNAME',
  'GPS_Chinh',
  'GPS_1',
  'GPS_2',
  'GPS_3',
  'GPS_4',
  'GPS_5',
  'So_tien_thanh_toan',
  'Check_Time',
  'kehoachngay',
  'Ngay_hen',
  'WARD_HO_KHAU_AP_NEW',
  'WARD_HO_KHAU_AP_OLD',
  'GPS_AP_NEW',
  'GPS_AP_OLD',
  'So_lan_check',
  'Ngay_qua_han',
  'Gps_Uu_Tien',
  'Check_Status',
  'Check_Last_Type',
  'Updated_At',
  'dalienhe_phone'
];

var RESERVED_SHEETS = ['data', 'ap_new', 'ap_old', 'check_history'];
var DATA_HISTORY_HEADERS = ['First_Seen_Month', 'Last_Seen_Month', 'Source_Month', 'Updated_At'];
var CHECK_HISTORY_HEADERS = ['Check_Date', 'Checked_At', 'Month_Tab', 'Row_Index', 'so_hd', 'CIF_CODE', 'Ten_khach_hang', 'Check_Type'];

// Trường chỉ tồn tại theo kỳ (tab mmyyyy), không ghi/không đọc từ tab data.
var PERIOD_ONLY_HEADERS = [
  'Check_Ao',
  'Check_GPS',
  'Check_Time',
  'So_lan_check',
  'Check_Status',
  'Check_Last_Type',
  'Updated_At',
  'So_tien_thanh_toan',
  'kehoachngay',
  'Ngay_hen'
];

// Trường dùng lại giữa các kỳ: sống ở tab data, được bù xuống tab tháng khi trống.
var REUSABLE_HEADERS = [
  'so_hd',
  'Ten_khach_hang',
  'sdt',
  'Trang_thai_hd',
  'Trang_thai_tim_nha',
  'Muc_do_kho',
  'Ghi_chu',
  'Nguoi_lien_he',
  'WARD_HO_KHAU',
  'WARD_TAM_TRU',
  'SHOPNAME',
  'GPS_Chinh',
  'GPS_1',
  'GPS_2',
  'GPS_3',
  'GPS_4',
  'GPS_5',
  'WARD_HO_KHAU_AP_NEW',
  'WARD_HO_KHAU_AP_OLD',
  'GPS_AP_NEW',
  'GPS_AP_OLD',
  'Gps_Uu_Tien',
  'dalienhe_phone',
  'Du_no_goc',
  'Ngay_qua_han',
  'CIF_CODE',
  'TOTAL_RECOVERY',
  'LAST_DATE',
  'Note_case',
  'Bucket_goc',
  'Bucket_hien_tai',
  'Nguon',
  'san_pham',
  'PROVINCE_TAM_TRU',
  'REGION_TAM_TRU',
  'Ly_do_kho',
  'PROVINCE_HO_KHAU',
  'Tinh_trang_xe'
];

// Tên cột tương đương khi đọc từ tab tháng hoặc tab data (có tháng thiếu cột).
var REUSABLE_FIELD_ALIASES = {
  'Du_no_goc': ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc', 'Du no goc'],
  'Ngay_qua_han': ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han'],
  'CIF_CODE': ['CIF_CODE', 'CIF', 'Ma_CIF', 'Mã CIF'],
  'TOTAL_RECOVERY': ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'],
  'LAST_DATE': ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối'],
  'Note_case': ['Note_case', 'Note case', 'Ghi_chu_case'],
  'Bucket_goc': ['Bucket_goc'],
  'Bucket_hien_tai': ['Bucket_hien_tai'],
  'Nguon': ['Nguon', 'Nguồn'],
  'san_pham': ['san_pham', 'Sản phẩm'],
  'PROVINCE_TAM_TRU': ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru'],
  'REGION_TAM_TRU': ['REGION_TAM_TRU', 'Vung_Tam_Tru'],
  'Ly_do_kho': ['Ly_do_kho', 'Lý do khó', 'LyDoKho', 'Loai_kho'],
  'PROVINCE_HO_KHAU': ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru'],
  'Tinh_trang_xe': ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe', 'Trang_thai_xe']
};

// Cột trùng trường dùng lại: chỉ giữ ở tab data, xoá khỏi tab tháng.
var MONTH_REDUNDANT_HEADERS = [
  'Trang_thai_hd',
  'Trang_thai_tim_nha',
  'Muc_do_kho',
  'Ghi_chu',
  'Nguoi_lien_he',
  'GPS_Chinh',
  'GPS_1',
  'GPS_2',
  'GPS_3',
  'GPS_4',
  'GPS_5',
  'Gps_Uu_Tien'
];

// AP đọc theo vị trí cột cố định, không đọc theo tên.
var AP_REQUIRED_HEADERS = {
  ap_new: ['ap', 'xaphuong', 'tinhtp', 'GPS'],
  ap_old: ['ap', 'xaphuong', 'quanhuyen', 'tinhtp', 'GPS']
};

// Cột hồ sơ ấp: thêm sau các cột bắt buộc, đọc theo tên nên không phá bố cục vị trí.
var AP_PROFILE_HEADERS = ['ten_cu', 'dac_diem', 'can_bo', 'ghi_chu'];

function apProfileValues(row) {
  var out = {};
  AP_PROFILE_HEADERS.forEach(function (name) {
    out[name] = '';
  });
  if (!row) return out;
  var keys = Object.keys(row);
  AP_PROFILE_HEADERS.forEach(function (name) {
    var direct = row[name];
    if (direct !== undefined && direct !== null && String(direct).trim()) {
      out[name] = String(direct).trim();
      return;
    }
    var target = normalizeText(name).toLowerCase();
    for (var i = 0; i < keys.length; i++) {
      if (normalizeText(keys[i]).toLowerCase() !== target) continue;
      var value = row[keys[i]];
      if (value !== undefined && value !== null) out[name] = String(value).trim();
      break;
    }
  });
  return out;
}

function isPeriodOnlyHeader(name) {
  return PERIOD_ONLY_HEADERS.indexOf(normalizeText(name)) !== -1;
}

function isReusableHeader(name) {
  var target = normalizeText(name).toLowerCase();
  if (!target) return false;
  return REUSABLE_HEADERS.some(function (header) {
    return header.toLowerCase() === target;
  });
}

function isMonthRedundantHeader(name) {
  return MONTH_REDUNDANT_HEADERS.indexOf(normalizeText(name)) !== -1;
}

// Cột tab tháng thực sự cần giữ (đã bỏ các cột chuyển sang tab data).
function getMonthLocalHeaders() {
  return STANDARD_HEADERS.filter(function (header) {
    return !isMonthRedundantHeader(header);
  });
}

function responseJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function ensureSheet(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  return sheet;
}

function ensureCheckHistorySheet(ss) {
  var sheet = ss.getSheetByName('check_history');
  if (!sheet) sheet = ss.insertSheet('check_history');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CHECK_HISTORY_HEADERS.length).setValues([CHECK_HISTORY_HEADERS]);
    sheet.getRange(1, 1, 1, CHECK_HISTORY_HEADERS.length).setFontWeight('bold');
    return sheet;
  }
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeText);
  var lowerHeaders = headers.map(function (h) { return h.toLowerCase(); });
  var changed = false;
  CHECK_HISTORY_HEADERS.forEach(function (header) {
    if (lowerHeaders.indexOf(header.toLowerCase()) === -1) {
      headers.push(header);
      lowerHeaders.push(header.toLowerCase());
      sheet.getRange(1, headers.length).setValue(header);
      changed = true;
    }
  });
  if (changed) sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  return sheet;
}

function appendCheckHistory(ss, entry) {
  try {
    var sheet = ensureCheckHistorySheet(ss);
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(normalizeText);
    var lowerEntry = {};
    Object.keys(entry || {}).forEach(function (key) {
      lowerEntry[String(key).toLowerCase()] = entry[key];
    });
    var row = headers.map(function (h) {
      var key = String(h).toLowerCase();
      return lowerEntry[key] !== undefined ? lowerEntry[key] : '';
    });
    sheet.appendRow(row);
  } catch (err) {
    console.error('appendCheckHistory failed: ' + (err && err.message ? err.message : err));
  }
}

function formatCheckHistoryDate(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(value == null ? '' : value).trim();
  var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return s;
}

function normalizeMonthName(raw) {
  var value = String(raw || '').trim();
  if (!value) return '';

  value = value.replace(/tháng/gi, '').replace(/month/gi, '');
  value = value.replace(/\s+/g, '');

  var match = value.match(/(\d{1,2})[\/\-.](\d{4})/);
  if (match) {
    return match[1].padStart(2, '0') + match[2];
  }

  match = value.match(/(\d{4})[\/\-.](\d{1,2})/);
  if (match) {
    return match[2].padStart(2, '0') + match[1];
  }

  match = value.match(/(\d{1,2})(\d{4})/);
  if (match) {
    return match[1].padStart(2, '0') + match[2];
  }

  return value;
}

function isReservedSheetName(name) {
  if (!name) return true;
  var lower = String(name).trim().toLowerCase();
  return RESERVED_SHEETS.indexOf(lower) !== -1;
}

function getMonthSheetNames(ss) {
  var months = [];
  ss.getSheets().forEach(function (sheet) {
    var name = sheet.getName();
    var lower = name.toLowerCase();
    if (!isReservedSheetName(name) && !/^(sheet|template)$/i.test(lower)) {
      months.push(name);
    }
  });
  months.sort(function (a, b) {
    return getMonthSortValue(b) - getMonthSortValue(a);
  });
  return months;
}

function getMonthSortValue(name) {
  var normalized = normalizeMonthName(name);
  if (!/^\d{6}$/.test(normalized)) return 0;
  return Number(normalized.slice(2) + normalized.slice(0, 2));
}

function ensureDataHistoryHeaders(dataSheet) {
  var headers = dataSheet.getLastColumn() > 0
    ? dataSheet.getRange(1, 1, 1, dataSheet.getLastColumn()).getValues()[0].map(function (header) {
      return normalizeText(header);
    })
    : [];
  var lowerHeaders = headers.map(function (header) { return header.toLowerCase(); });

  DATA_HISTORY_HEADERS.forEach(function (header) {
    if (lowerHeaders.indexOf(header.toLowerCase()) === -1) {
      dataSheet.getRange(1, headers.length + 1).setValue(header);
      dataSheet.getRange(1, headers.length + 1).setFontWeight('bold');
      headers.push(header);
      lowerHeaders.push(header.toLowerCase());
    }
  });

  return headers;
}

function ensureDataReusableHeaders(dataSheet) {
  if (dataSheet.getLastRow() === 0) {
    dataSheet.appendRow(REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS));
    return dataSheet.getRange(1, 1, 1, dataSheet.getLastColumn()).getValues()[0];
  }

  var headers = dataSheet.getRange(1, 1, 1, dataSheet.getLastColumn()).getValues()[0].map(function (header) {
    return normalizeText(header);
  });
  var lowerHeaders = headers.map(function (header) { return header.toLowerCase(); });
  REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS).forEach(function (header) {
    if (lowerHeaders.indexOf(header.toLowerCase()) === -1) {
      var col = headers.length + 1;
      dataSheet.getRange(1, col).setValue(header);
      dataSheet.getRange(1, col).setFontWeight('bold');
      headers.push(header);
      lowerHeaders.push(header.toLowerCase());
    }
  });

  return headers;
}

// Chỉ đọc các cột dùng lại của tab data để bù xuống tab tháng; bỏ cột theo kỳ.
function getDataReusableRows(dataSheet) {
  var values = dataSheet.getDataRange().getValues();
  if (!values || values.length === 0) return [];

  var headers = values[0].map(function (header) {
    return normalizeText(header).toLowerCase();
  });
  var indexByHeader = {};
  var indexByNorm = {};
  headers.forEach(function (header, i) {
    if (indexByHeader[header] === undefined) indexByHeader[header] = i;
    var norm = normalizeFieldKey(header);
    if (norm && indexByNorm[norm] === undefined) indexByNorm[norm] = i;
  });

  return values.slice(1).map(function (row) {
    var obj = {};
    REUSABLE_HEADERS.forEach(function (header) {
      var idx = indexByHeader[header.toLowerCase()];
      if (idx === undefined) {
        var aliases = REUSABLE_FIELD_ALIASES[header] || [];
        for (var a = 0; a < aliases.length; a++) {
          var aliasIdx = indexByNorm[normalizeFieldKey(aliases[a])];
          if (aliasIdx !== undefined) {
            idx = aliasIdx;
            break;
          }
        }
      }
      if (idx !== undefined) obj[header] = row[idx];
    });
    return obj;
  });
}

function getMonthSheetNamesAscending(ss) {
  var months = [];
  ss.getSheets().forEach(function (sheet) {
    var name = sheet.getName();
    var lower = name.toLowerCase();
    if (!isReservedSheetName(name) && !/^(sheet|template)$/i.test(lower)) {
      months.push(name);
    }
  });

  months.sort(function (a, b) {
    return getMonthSortValue(a) - getMonthSortValue(b);
  });
  return months;
}

function ensureStandardHeaders(dataSheet) {
  var monthHeaders = getMonthLocalHeaders();
  if (dataSheet.getLastRow() === 0) {
    dataSheet.appendRow(monthHeaders);
    return;
  }

  var headers = dataSheet.getRange(1, 1, 1, dataSheet.getLastColumn()).getValues()[0];
  monthHeaders.forEach(function (header) {
    if (headers.indexOf(header) === -1) {
      var col = headers.length + 1;
      dataSheet.getRange(1, col).setValue(header);
      dataSheet.getRange(1, col).setFontWeight('bold');
      headers.push(header);
    }
  });
}

function normalizeText(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

function getRoleForSheetName(name) {
  var lower = String(name || '').trim().toLowerCase();
  if (lower === 'data') return 'data';
  if (lower === 'ap_new' || lower === 'ap_old') return lower;
  if (lower === 'check_history') return 'history';
  return 'month';
}

function getRequiredHeadersForRole(role) {
  if (role === 'data') return REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS);
  if (role === 'month') return getMonthLocalHeaders();
  if (AP_REQUIRED_HEADERS[role]) return AP_REQUIRED_HEADERS[role].slice();
  return [];
}

function emptyColumnAudit(name, role) {
  return {
    name: name,
    role: role,
    exists: false,
    rows: 0,
    columns: [],
    missing: getRequiredHeadersForRole(role),
    duplicates: [],
    warnings: ['Tab chưa tồn tại.'],
    deletableCount: 0,
    reviewCount: 0
  };
}

// Đọc một tab và phân loại từng cột: giữ / thừa / cần xem lại. Chỉ đọc, không ghi.
function auditSheetColumns(sheet, role) {
  var name = sheet.getName();
  if (sheet.getLastRow() === 0) {
    var blank = emptyColumnAudit(name, role);
    blank.exists = true;
    blank.warnings = ['Tab chưa có dữ liệu.'];
    return blank;
  }

  var values = sheet.getDataRange().getValues();
  var rawHeaders = (values[0] || []).map(function (cell) {
    return cell === null || cell === undefined ? '' : String(cell);
  });
  var headers = rawHeaders.map(normalizeText);
  if (!headers.length || !headers.some(function (h) { return !!h; })) {
    var noHeader = emptyColumnAudit(name, role);
    noHeader.exists = true;
    noHeader.warnings = ['Tab chưa có dòng tiêu đề.'];
    return noHeader;
  }

  var rows = Math.max(values.length - 1, 0);
  var filled = headers.map(function () { return 0; });
  for (var r = 1; r < values.length; r++) {
    var row = values[r] || [];
    for (var c = 0; c < headers.length; c++) {
      var cell = row[c];
      if (cell !== '' && cell !== null && cell !== undefined) filled[c]++;
    }
  }

  var required = getRequiredHeadersForRole(role);
  var requiredMap = {};
  required.forEach(function (h) { requiredMap[h] = true; });

  var apLayoutOk = true;
  if (AP_REQUIRED_HEADERS[role]) {
    var expected = AP_REQUIRED_HEADERS[role];
    for (var a = 0; a < expected.length; a++) {
      if (headers[a] !== expected[a]) {
        apLayoutOk = false;
        break;
      }
    }
  }

  var result = {
    name: name,
    role: role,
    exists: true,
    rows: rows,
    columns: [],
    missing: [],
    duplicates: [],
    warnings: [],
    deletableCount: 0,
    reviewCount: 0
  };

  if (AP_REQUIRED_HEADERS[role] && !apLayoutOk) {
    result.warnings.push('Bố cục cột ấp không đúng chuẩn (' + AP_REQUIRED_HEADERS[role].join(', ') + '). App đọc AP theo vị trí nên không xoá cột ở tab này bằng công cụ; hãy sửa thứ tự bằng tay.');
  }

  var seen = {};
  headers.forEach(function (header, index) {
    var entry = {
      index: index + 1,
      header: header || '(cột ' + (index + 1) + ' chưa có tiêu đề)',
      filled: filled[index],
      totalRows: rows,
      status: 'keep',
      reason: ''
    };

    var key = header.toLowerCase();
    var isDuplicate = !!header && !!seen[key];
    if (header) seen[key] = true;

    if (!header) {
      if (filled[index] > 0) {
        entry.status = 'review';
        entry.reason = 'Cột không có tiêu đề nhưng đang có dữ liệu — kiểm tra trước khi xoá.';
      } else {
        entry.status = 'delete';
        entry.reason = 'Cột trống, không có tiêu đề, app không đọc.';
      }
    } else if (isDuplicate) {
      entry.status = 'delete';
      entry.reason = 'Tiêu đề trùng với cột phía trước — app chỉ đọc cột đầu tiên.';
      result.duplicates.push(header);
    } else if (role === 'data') {
      if (requiredMap[header]) {
        entry.status = 'keep';
        entry.reason = 'Cột dùng lại/bắt buộc của tab data.';
      } else if (PERIOD_ONLY_HEADERS.indexOf(header) !== -1) {
        entry.status = 'delete';
        entry.reason = 'Dữ liệu theo kỳ — chỉ lưu ở tab tháng, tab data không dùng.';
      } else if (filled[index] > 0) {
        entry.status = 'review';
        entry.reason = 'Cột lạ đang có dữ liệu và app không đọc — kiểm tra trước khi xoá.';
      } else {
        entry.status = 'delete';
        entry.reason = 'Cột lạ, trống, app không đọc.';
      }
    } else if (role === 'month') {
      if (isMonthRedundantHeader(header)) {
        entry.status = 'delete';
        entry.reason = 'Trùng trường dùng lại — đã lưu ở tab data; xoá để app đọc từ data (giá trị tháng được chuyển sang data trước khi xoá).';
      } else if (requiredMap[header]) {
        entry.status = 'keep';
        entry.reason = 'Cột chuẩn của tab kỳ tháng.';
      } else if (filled[index] > 0) {
        entry.status = 'review';
        entry.reason = 'Cột lạ đang có dữ liệu và app không đọc — kiểm tra trước khi xoá.';
      } else {
        entry.status = 'delete';
        entry.reason = 'Cột lạ, trống, app không đọc.';
      }
    } else if (AP_REQUIRED_HEADERS[role]) {
      if (!apLayoutOk) {
        entry.status = requiredMap[header] ? 'keep' : 'review';
        entry.reason = 'Bố cục AP sai chuẩn — chỉ sửa tay.';
      } else if (index < AP_REQUIRED_HEADERS[role].length) {
        entry.status = 'keep';
        entry.reason = 'Cột AP bắt buộc (đọc theo vị trí).';
      } else if (AP_PROFILE_HEADERS.indexOf(header) !== -1) {
        entry.status = 'keep';
        entry.reason = 'Cột hồ sơ ấp — app đọc, không xoá bằng công cụ.';
      } else if (filled[index] > 0) {
        entry.status = 'review';
        entry.reason = 'Ngoài bố cục AP chuẩn, đang có dữ liệu — lưu ý đồng bộ AP sẽ ghi đè tab.';
      } else {
        entry.status = 'delete';
        entry.reason = 'Ngoài bố cục AP chuẩn, trống, app không đọc.';
      }
    } else {
      entry.status = 'review';
      entry.reason = 'Tab lịch sử chưa được app sử dụng — kiểm tra tay, không xoá từ công cụ.';
    }

    if (entry.status === 'delete') result.deletableCount++;
    if (entry.status === 'review') result.reviewCount++;
    result.columns.push(entry);
  });

  rawHeaders.forEach(function (raw, i) {
    if (raw && raw !== raw.trim()) {
      result.warnings.push('Cột ' + (i + 1) + ' "' + raw + '" có khoảng trắng thừa trong tiêu đề.');
    }
  });

  if (role === 'month') {
    var redundantPresent = headers.filter(isMonthRedundantHeader);
    if (redundantPresent.length) {
      result.warnings.push('Tab còn ' + redundantPresent.length + ' cột trùng tab data (' + redundantPresent.join(', ') + '). Nên xoá để app chỉ đọc từ data.');
    }
  }

  var present = {};
  headers.forEach(function (h) { if (h) present[h] = true; });
  result.missing = required.filter(function (h) { return !present[h]; });

  if (role === 'data' && result.duplicates.length === 0) {
    headers.forEach(function (header) {
      if (requiredMap[header]) return;
      var match = required.filter(function (h) { return h.toLowerCase() === header.toLowerCase(); })[0];
      if (match) result.warnings.push('Cột "' + header + '" sai hoa/thường so với chuẩn "' + match + '"; app không nhận cột này.');
    });
  }

  return result;
}

function getColumnAuditReport(ss, month) {
  var targetMonth = normalizeMonthName(month || '');
  var sheets = [];

  var dataSheet = ss.getSheetByName('data');
  sheets.push(dataSheet ? auditSheetColumns(dataSheet, 'data') : emptyColumnAudit('data', 'data'));

  getMonthSheetNames(ss).forEach(function (name) {
    if (targetMonth && name !== targetMonth) return;
    var sheet = ss.getSheetByName(name);
    if (sheet) sheets.push(auditSheetColumns(sheet, 'month'));
  });

  if (targetMonth && !ss.getSheetByName(targetMonth)) {
    sheets.push(emptyColumnAudit(targetMonth, 'month'));
  }

  ['ap_new', 'ap_old', 'check_history'].forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    sheets.push(sheet ? auditSheetColumns(sheet, getRoleForSheetName(name)) : emptyColumnAudit(name, getRoleForSheetName(name)));
  });

  var summary = { sheets: sheets.length, missing: 0, deletable: 0, review: 0, warnings: 0 };
  sheets.forEach(function (sheet) {
    summary.missing += sheet.missing.length;
    summary.deletable += sheet.deletableCount;
    summary.review += sheet.reviewCount;
    summary.warnings += sheet.warnings.length;
  });

  return { success: true, month: targetMonth, sheets: sheets, summary: summary };
}

function ensureRequiredColumns(ss, body) {
  var targetMonth = normalizeMonthName(body && body.targetMonth ? body.targetMonth : '');
  var details = [];

  function addMissing(sheet, role) {
    var required = getRequiredHeadersForRole(role);
    var detail = { sheet: sheet.getName(), role: role, added: [], skipped: [] };
    if (!required.length) {
      details.push(detail);
      return;
    }

    if (AP_REQUIRED_HEADERS[role]) {
      var existing = sheet.getLastRow() > 0
        ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(normalizeText)
        : [];
      if (!existing.length || !existing.some(function (h) { return !!h; })) {
        sheet.getRange(1, 1, 1, required.length).setValues([required]);
        sheet.getRange(1, required.length + 1, 1, AP_PROFILE_HEADERS.length).setValues([AP_PROFILE_HEADERS.slice()]);
        sheet.getRange(1, required.length + 1, 1, AP_PROFILE_HEADERS.length).setFontWeight('bold');
        detail.added = required.concat(AP_PROFILE_HEADERS);
      } else {
        var layoutOk = true;
        for (var i = 0; i < required.length; i++) {
          if (existing[i] !== required[i]) {
            layoutOk = false;
            break;
          }
        }
        if (!layoutOk) {
          detail.skipped = required.filter(function (h) { return existing.indexOf(h) === -1; });
          detail.warning = 'Bố cục AP sai chuẩn; không tự thêm để tránh lệch vị trí.';
        } else {
          AP_PROFILE_HEADERS.forEach(function (header) {
            if (existing.indexOf(header) !== -1) return;
            sheet.getRange(1, existing.length + 1).setValue(header);
            sheet.getRange(1, existing.length + 1).setFontWeight('bold');
            existing.push(header);
            detail.added.push(header);
          });
        }
      }
      details.push(detail);
      return;
    }

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, required.length).setValues([required]);
      detail.added = required.slice();
      details.push(detail);
      return;
    }

    var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(normalizeText);
    required.forEach(function (header) {
      if (headers.indexOf(header) !== -1) return;
      sheet.getRange(1, headers.length + 1).setValue(header);
      sheet.getRange(1, headers.length + 1).setFontWeight('bold');
      headers.push(header);
      detail.added.push(header);
    });
    details.push(detail);
  }

  addMissing(ensureSheet(ss, 'data'), 'data');

  getMonthSheetNames(ss).forEach(function (name) {
    if (targetMonth && name !== targetMonth) return;
    var sheet = ss.getSheetByName(name);
    if (sheet) addMissing(sheet, 'month');
  });

  ['ap_new', 'ap_old'].forEach(function (name) {
    var sheet = ss.getSheetByName(name);
    if (sheet) addMissing(sheet, name);
  });

  var addedTotal = details.reduce(function (sum, detail) { return sum + detail.added.length; }, 0);
  var skipped = details.filter(function (detail) { return detail.skipped && detail.skipped.length; });
  var message = addedTotal > 0
    ? 'Đã thêm ' + addedTotal + ' cột còn thiếu vào ' + details.filter(function (d) { return d.added.length; }).length + ' tab.'
    : 'Không thiếu cột bắt buộc nào.';
  if (skipped.length) {
    message += ' ' + skipped.map(function (d) { return d.sheet + ': ' + d.warning; }).join(' ');
  }

  return { success: true, message: message, added: addedTotal, details: details };
}

function deleteUnusedColumns(ss, body) {
  var sheetName = String((body && body.sheetName) || '').trim();
  var requested = Array.isArray(body && body.columns) ? body.columns : [];
  if (!sheetName || !requested.length) {
    return { success: false, message: 'Thiếu tab hoặc danh sách cột cần xoá.' };
  }

  var sheet = ss.getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() === 0) {
    return { success: false, message: 'Không tìm thấy tab hoặc tab trống: ' + sheetName };
  }

  var role = getRoleForSheetName(sheetName);
  if (role === 'history') {
    return { success: false, message: 'Tab ' + sheetName + ' là lịch sử, không xoá cột từ công cụ này.' };
  }
  if (AP_REQUIRED_HEADERS[role]) {
    var headerRow = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(normalizeText);
    for (var i = 0; i < AP_REQUIRED_HEADERS[role].length; i++) {
      if (headerRow[i] !== AP_REQUIRED_HEADERS[role][i]) {
        return { success: false, message: 'Bố cục tab ' + sheetName + ' sai chuẩn; không xoá cột bằng công cụ. Sửa tay trước.' };
      }
    }
  }

  var audit = auditSheetColumns(sheet, role);
  var byIndex = {};
  audit.columns.forEach(function (col) { byIndex[col.index] = col; });

  var blocked = [];
  var toDelete = [];
  var seen = {};
  requested.forEach(function (item) {
    var index = Number(item && item.index ? item.index : 0);
    var header = normalizeText(item && item.header ? item.header : '');
    var col = byIndex[index];
    if (!col) {
      blocked.push((header || '#' + index) + ' (không đúng vị trí)');
      return;
    }
    if (header && col.header !== header) {
      blocked.push(header + ' (tiêu đề không khớp vị trí ' + index + ')');
      return;
    }
    if (col.status === 'keep') {
      blocked.push(header + ' (bắt buộc/đang dùng)');
      return;
    }
    if (seen[index]) return;
    seen[index] = true;
    toDelete.push(col);
  });

  if (blocked.length) {
    return { success: false, message: 'Không xoá cột: ' + blocked.join('; ') + '.' };
  }
  if (!toDelete.length) {
    return { success: false, message: 'Không có cột hợp lệ để xoá.' };
  }

  // Cột dùng lại: chuyển giá trị của tab tháng sang tab data trước khi xoá để không mất dữ liệu.
  var reusableToDelete = role === 'month'
    ? toDelete.filter(function (col) { return isMonthRedundantHeader(col.header); })
    : [];
  if (reusableToDelete.length) {
    var targetDataSheet = ensureSheet(ss, 'data');
    ensureDataReusableHeaders(targetDataSheet);
    runDataSync(ss, targetDataSheet, { targetMonth: sheetName });
  }

  toDelete.sort(function (a, b) { return b.index - a.index; });
  toDelete.forEach(function (col) {
    sheet.deleteColumn(col.index);
  });

  return {
    success: true,
    message: (reusableToDelete.length
      ? 'Đã chuyển giá trị ' + reusableToDelete.length + ' cột dùng lại sang tab data trước khi xoá. '
      : '') + 'Đã xoá ' + toDelete.length + ' cột ở tab ' + sheetName + ': ' + toDelete.map(function (col) {
      return col.header;
    }).join(', ') + '.',
    deleted: toDelete.map(function (col) { return col.header; }),
    syncedBeforeDelete: reusableToDelete.map(function (col) { return col.header; })
  };
}

function toNumber(value) {
  var num = Number(String(value || '').replace(/[.,\s]/g, '').replace(/[^0-9-]/g, ''));
  return isNaN(num) ? 0 : num;
}

function getSheetRowsAsObjects(sheet) {
  var values = sheet.getDataRange().getValues();
  if (!values || values.length === 0) {
    return { headers: [], rows: [] };
  }

  var headers = values[0].map(function (cell) {
    return normalizeText(cell);
  });
  var headerPositions = {};
  headers.forEach(function (header, index) {
    if (!header) return;
    if (!headerPositions[header]) headerPositions[header] = [];
    headerPositions[header].push(index);
  });

  var rows = values.slice(1).map(function (row) {
    var obj = {};
    Object.keys(headerPositions).forEach(function (header) {
      var positions = headerPositions[header];
      var value = '';
      for (var p = 0; p < positions.length; p++) {
        var candidate = row[positions[p]];
        if (candidate !== undefined && candidate !== null && String(candidate).trim() !== '') {
          value = candidate;
          break;
        }
      }
      if (value === '' && row[positions[0]] !== undefined) value = row[positions[0]];
      obj[header] = value;

      // Cột trùng tên: giữ thêm giá trị cột thứ 2 để dùng cho Bucket hiện tại.
      if (positions.length > 1) {
        var secondValue = '';
        for (var q = 1; q < positions.length; q++) {
          var candidate2 = row[positions[q]];
          if (candidate2 !== undefined && candidate2 !== null && String(candidate2).trim() !== '') {
            secondValue = candidate2;
            break;
          }
        }
        if (secondValue === '' && row[positions[1]] !== undefined) secondValue = row[positions[1]];
        obj[header + ' (2)'] = secondValue;
      }
    });
    return obj;
  });

  return { headers: headers, rows: rows };
}

function normalizeAp(str) {
  var s = String(str || '').trim().toLowerCase();
  s = s.replace(/^(ấp|ap|khu vực|kv|khu dân cư|kdc)[\s\.]+/i, '');
  return s.trim();
}

function normalizeXa(str) {
  var s = String(str || '').trim().toLowerCase();
  s = s.replace(/^(xã|x[\,\.]|phường|p[\,\.]|thị trấn|tt[\,\.])[\s\.]+/i, '');
  return s.trim();
}

function normalizeQuan(str) {
  var s = String(str || '').trim().toLowerCase();
  s = s.replace(/^(huyện|h[\,\.]|huyen|quận|q[\,\.])[\s\.]+/i, '');
  return s.trim();
}

function normalizeTinh(str) {
  var s = String(str || '').trim().toLowerCase();
  s = s.replace(/^(tỉnh|thành phố|tp[\,\.])[\s\.]+/i, '');
  if (s.indexOf('can tho') !== -1) return 'cần thơ';
  return s.trim();
}

function stripDiacritics(value) {
  return String(value || '').normalize ? String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') : String(value || '');
}

function normalizeAddressSegment(value) {
  var s = stripDiacritics(String(value || '')).trim().toLowerCase();
  s = s.replace(/[.|,;:/\\]+/g, ' ');
  s = s.replace(/\s+/g, ' ');
  s = s.replace(/^(ap|ấp|khu|kv|kdc|thôn|thon|xom|xa|xã|phường|p|tt|thị trấn|huyen|huyện|quan|quận|q|tinh|tỉnh|tp|thành phố|thanh pho)[\s-]+/i, '');
  s = s.replace(/^(thôn|thon|xom|xa|xã|phường|p|tt|thị trấn|huyen|huyện|quan|quận|q|tinh|tỉnh|tp|thành phố|thanh pho)[\s-]+/i, '');
  return s.trim();
}

function canonicalApAddress(ap, xa, quan, tinh) {
  var keys = [
    normalizeAddressSegment(ap),
    normalizeAddressSegment(xa),
    normalizeAddressSegment(quan),
    normalizeAddressSegment(tinh)
  ].filter(function (v) { return !!v; });
  return keys.join('|');
}

function preferredApCandidate(current, next) {
  if (!current) return next;
  if (!next) return current;

  var currentHasGps = !!String(current.gps || '').trim();
  var nextHasGps = !!String(next.gps || '').trim();
  if (nextHasGps && !currentHasGps) return next;
  if (!nextHasGps && currentHasGps) return current;

  var currentScore = [current.ap, current.xaphuong, current.quanhuyen, current.tinhtp].filter(function (v) { return !!String(v || '').trim(); }).length;
  var nextScore = [next.ap, next.xaphuong, next.quanhuyen, next.tinhtp].filter(function (v) { return !!String(v || '').trim(); }).length;
  if (nextScore > currentScore) return next;

  return current;
}

function getSheetByMonthOrData(ss, monthParam) {
  var month = normalizeMonthName(monthParam);
  if (month) {
    var sheet = ss.getSheetByName(month);
    if (sheet) return sheet;
  }

  return ensureSheet(ss, 'data');
}

function mergeMonthRowsWithDataSheet(monthRows, dataRows) {
  var dataRowsByContract = {};
  var dataRowsByPhone = {};
  var dataRowsByCif = {};
  var dataNameBuckets = {};

  dataRows.forEach(function (row) {
    var key = normalizeContractKey(getRowContractNumber(row));
    if (key && !dataRowsByContract[key]) {
      dataRowsByContract[key] = row;
    }
    var cif = normalizeContractKey(getRowFieldValueByAliases(row, 'CIF_CODE'));
    if (cif && !dataRowsByCif[cif]) {
      dataRowsByCif[cif] = row;
    }
    var phone = digitsOnly(getRowPhone(row));
    if (phone.length >= 9 && !dataRowsByPhone[phone]) {
      dataRowsByPhone[phone] = row;
    }
    var name = normalizeCustomerName(getRowFieldValue(row, 'Ten_khach_hang'));
    if (name) {
      if (!dataNameBuckets[name]) dataNameBuckets[name] = [];
      dataNameBuckets[name].push(row);
    }
  });

  // Chỉ dùng tên để khớp khi tên là duy nhất trong tab data, tránh gán nhầm khách trùng tên.
  var dataRowsByName = {};
  Object.keys(dataNameBuckets).forEach(function (name) {
    if (dataNameBuckets[name].length === 1) dataRowsByName[name] = dataNameBuckets[name][0];
  });

  return monthRows.map(function (row) {
    var key = normalizeContractKey(getRowContractNumber(row));
    var cif = normalizeContractKey(getRowFieldValueByAliases(row, 'CIF_CODE'));
    var phone = digitsOnly(getRowPhone(row));
    var name = normalizeCustomerName(getRowFieldValue(row, 'Ten_khach_hang'));
    var sourceRow = (key && dataRowsByContract[key]) ||
      (cif && dataRowsByCif[cif]) ||
      (phone.length >= 9 && dataRowsByPhone[phone]) ||
      (name && dataRowsByName[name]) || null;
    if (!sourceRow) return row;

    // Chỉ bù trường dùng lại; dữ liệu theo kỳ (check, tiền, ngày...) giữ nguyên của tab tháng.
    REUSABLE_HEADERS.forEach(function (fieldName) {
      if (fieldName === 'so_hd') return;
      var value = getRowFieldValue(sourceRow, fieldName);
      var rowValue = getRowFieldValue(row, fieldName);
      var rowIsEmpty = rowValue === undefined || rowValue === null || String(rowValue).trim() === '';
      var hasValue = value !== undefined && value !== null && String(value).trim() !== '';
      if (rowIsEmpty && hasValue) row[fieldName] = value;
    });

    if (!String(getRowFieldValue(row, 'so_hd') || '').trim()) {
      var sourceContract = getRowContractNumber(sourceRow);
      if (sourceContract) row['so_hd'] = sourceContract;
    }

    return row;
  });
}

function normalizeFieldKey(value) {
  return String(value == null ? '' : value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function getRowFieldValueByAliases(row, fieldName) {
  if (!row) return undefined;
  var direct = getRowFieldValue(row, fieldName);
  if (direct !== undefined && direct !== null && String(direct).trim() !== '') return direct;
  var aliases = REUSABLE_FIELD_ALIASES[fieldName] || [];
  for (var i = 0; i < aliases.length; i++) {
    var value = getRowFieldValue(row, aliases[i]);
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return direct;
}

function isBlankCellValue(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function applyReusableFieldAliases(row) {
  if (!row) return row;
  Object.keys(REUSABLE_FIELD_ALIASES).forEach(function (fieldName) {
    var value = getRowFieldValueByAliases(row, fieldName);
    if (isBlankCellValue(value)) return;
    if (isBlankCellValue(getRowFieldValue(row, fieldName))) {
      row[fieldName] = value;
    }
  });

  // Tab tháng có 2 cột trùng tên Bucket_phan_bo: cột đầu là bucket gốc, cột sau là bucket hiện tại.
  var bucketFirst = getRowFieldValue(row, 'Bucket_phan_bo');
  if (isBlankCellValue(bucketFirst)) bucketFirst = getRowFieldValue(row, 'Bucket');
  var bucketSecond = getRowFieldValue(row, 'Bucket_phan_bo (2)');
  if (isBlankCellValue(bucketSecond)) bucketSecond = bucketFirst;
  if (!isBlankCellValue(bucketFirst)) {
    if (isBlankCellValue(getRowFieldValue(row, 'Bucket_goc'))) row['Bucket_goc'] = bucketFirst;
    if (isBlankCellValue(getRowFieldValue(row, 'Bucket_hien_tai'))) {
      row['Bucket_hien_tai'] = !isBlankCellValue(bucketSecond) ? bucketSecond : bucketFirst;
    }
  }
  return row;
}

function findMonthReusableIndex(monthLower, monthNormIndex, headerName) {
  var lower = String(headerName).toLowerCase();
  if (monthLower && monthLower[lower] !== undefined) return monthLower[lower];
  var aliases = REUSABLE_FIELD_ALIASES[headerName] || [headerName];
  for (var i = 0; i < aliases.length; i++) {
    var idx = monthNormIndex ? monthNormIndex[normalizeFieldKey(aliases[i])] : undefined;
    if (idx !== undefined) return idx;
  }
  return undefined;
}

function findMonthSyncReusableIndex(monthLower, monthNormIndex, monthNormPositions, headerName) {
  var bucketList = monthNormPositions ? monthNormPositions['bucketphanbo'] : null;
  if (headerName === 'Bucket_goc') {
    if (bucketList && bucketList.length) return bucketList[0];
    var plainBucket = monthNormPositions ? monthNormPositions['bucket'] : null;
    if (plainBucket && plainBucket.length) return plainBucket[0];
    return findMonthReusableIndex(monthLower, monthNormIndex, headerName);
  }
  if (headerName === 'Bucket_hien_tai') {
    if (bucketList && bucketList.length > 1) return bucketList[1];
    if (bucketList && bucketList.length === 1) return bucketList[0];
    var plainBucket2 = monthNormPositions ? monthNormPositions['bucket'] : null;
    if (plainBucket2 && plainBucket2.length) return plainBucket2[0];
    return findMonthReusableIndex(monthLower, monthNormIndex, headerName);
  }
  return findMonthReusableIndex(monthLower, monthNormIndex, headerName);
}

function getRowFieldValue(row, fieldName) {
  if (!row) return undefined;
  if (Object.prototype.hasOwnProperty.call(row, fieldName)) return row[fieldName];
  var target = String(fieldName).toLowerCase();
  var keys = Object.keys(row);
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase() === target) return row[keys[i]];
  }
  return undefined;
}

function normalizeCustomerName(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, ' ').trim();
}

function rowHasAnyRedundantValue(row) {
  return MONTH_REDUNDANT_HEADERS.some(function (fieldName) {
    var value = getRowFieldValue(row, fieldName);
    return value !== undefined && value !== null && String(value).trim() !== '';
  });
}

function getRowPhone(row) {
  if (!row) return '';
  var keys = Object.keys(row);
  for (var i = 0; i < keys.length; i++) {
    var norm = String(keys[i])
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s_.-]/g, '');
    if (norm === 'sdt' || norm === 'sodienthoai' || norm === 'dienthoai') {
      var value = row[keys[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') return value;
    }
  }
  return '';
}

// Số HĐ có thể mang tên cột khác nhau giữa các tab; so khớp không phân biệt dấu/hoa thường.
function normalizeContractKey(value) {
  return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function getRowContractNumber(row) {
  if (!row) return '';
  var keys = Object.keys(row);
  for (var i = 0; i < keys.length; i++) {
    var norm = String(keys[i])
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\s_.-]/g, '');
    if (norm === 'sohd' || norm === 'sohopdongcamco' || norm === 'sohopdong') {
      var value = row[keys[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') return value;
    }
  }
  return '';
}

function findHeaderIndex(headers, name) {
  var target = String(name).toLowerCase();
  for (var i = 0; i < headers.length; i++) {
    if (normalizeText(headers[i]).toLowerCase() === target) return i;
  }
  return -1;
}

function digitsOnly(value) {
  return String(value == null ? '' : value).replace(/\D/g, '');
}

// Tìm dòng khách trong tab data: số HĐ (chuẩn hóa) → điện thoại → tên duy nhất.
function findDataRowForCustomer(dataSheet, headers, match) {
  var lastRow = dataSheet.getLastRow();
  if (lastRow < 2) return -1;

  var soHd = normalizeText(match && match.soHd);
  var cif = normalizeContractKey(match && match.cif);
  var phone = digitsOnly(match && match.phone);
  var name = normalizeText(match && match.name).toLowerCase();

  var soHdCol = findHeaderIndex(headers, 'so_hd');
  if (soHd && soHdCol !== -1) {
    var soHdValues = dataSheet.getRange(2, soHdCol + 1, lastRow - 1, 1).getValues();
    var targetKey = normalizeContractKey(soHd);
    var normalizedMatch = null;
    for (var i = 0; i < soHdValues.length; i++) {
      if (normalizeText(soHdValues[i][0]) === soHd) return i + 2;
      // Định dạng số HĐ có thể khác (gạch nối, khoảng trắng, hoa thường).
      if (normalizedMatch === null && targetKey && normalizeContractKey(soHdValues[i][0]) === targetKey) {
        normalizedMatch = i + 2;
      }
    }
    if (normalizedMatch !== null) return normalizedMatch;
  }

  if (cif) {
    var cifCol = findHeaderIndex(headers, 'CIF_CODE');
    if (cifCol !== -1) {
      var cifValues = dataSheet.getRange(2, cifCol + 1, lastRow - 1, 1).getValues();
      for (var cIdx = 0; cIdx < cifValues.length; cIdx++) {
        if (normalizeContractKey(cifValues[cIdx][0]) === cif) return cIdx + 2;
      }
    }
  }

  if (phone) {
    var phoneCol = findHeaderIndex(headers, 'sdt');
    if (phoneCol !== -1) {
      var phoneValues = dataSheet.getRange(2, phoneCol + 1, lastRow - 1, 1).getValues();
      for (var p = 0; p < phoneValues.length; p++) {
        if (digitsOnly(phoneValues[p][0]) === phone) return p + 2;
      }
    }
  }

  if (name) {
    var nameCol = findHeaderIndex(headers, 'Ten_khach_hang');
    if (nameCol !== -1) {
      var nameValues = dataSheet.getRange(2, nameCol + 1, lastRow - 1, 1).getValues();
      var found = -1;
      for (var n = 0; n < nameValues.length; n++) {
        if (normalizeText(nameValues[n][0]).toLowerCase() === name) {
          if (found !== -1) return -1; // trùng tên: không đoán để tránh ghi sai khách
          found = n + 2;
        }
      }
      if (found !== -1) return found;
    }
  }
  return -1;
}

function upsertReusableToData(dataSheet, match, patch, sourceMonth) {
  var soHd = normalizeText(match && match.soHd ? match.soHd : '');
  var phone = normalizeText(match && match.phone ? match.phone : '');
  var name = normalizeText(match && match.name ? match.name : '');
  var cif = normalizeText(match && match.cif ? match.cif : '');
  if (!soHd && !phone && !name && !cif) return { updated: false, created: false };

  ensureDataReusableHeaders(dataSheet);
  var lastRow = dataSheet.getLastRow();
  var lastCol = dataSheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return { updated: false, created: false };

  var headers = dataSheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (header) {
    return normalizeText(header);
  });
  var headerIndex = {};
  headers.forEach(function (header, index) {
    var key = header.toLowerCase();
    if (headerIndex[key] === undefined) headerIndex[key] = index;
  });
  var patchByLower = {};
  Object.keys(patch).forEach(function (fieldName) {
    patchByLower[String(fieldName).trim().toLowerCase()] = patch[fieldName];
  });
  var rowNum = findDataRowForCustomer(dataSheet, headers, { soHd: soHd, cif: cif, phone: phone, name: name });
  var updatedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var monthValue = normalizeMonthName(sourceMonth);

  if (rowNum > 0) {
    var rowValues = dataSheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];
    Object.keys(patch).forEach(function (fieldName) {
      if (String(fieldName).toLowerCase() === 'so_hd') return;
      var col = headerIndex[String(fieldName).trim().toLowerCase()];
      if (col !== undefined) rowValues[col] = patch[fieldName];
    });
    var updatedAtCol = headerIndex['updated_at'];
    if (updatedAtCol !== undefined) rowValues[updatedAtCol] = updatedAt;
    var lastSeenCol = headerIndex['last_seen_month'];
    if (monthValue && lastSeenCol !== undefined) rowValues[lastSeenCol] = monthValue;
    var sourceMonthCol = headerIndex['source_month'];
    if (monthValue && sourceMonthCol !== undefined) rowValues[sourceMonthCol] = monthValue;
    var firstSeenCol = headerIndex['first_seen_month'];
    if (monthValue && firstSeenCol !== undefined && !normalizeText(rowValues[firstSeenCol])) {
      rowValues[firstSeenCol] = monthValue;
    }
    dataSheet.getRange(rowNum, 1, 1, lastCol).setValues([rowValues]);
    return { updated: true, created: false };
  }

  // Không tạo dòng mới khi thiếu cả số HĐ, số điện thoại và CIF, tránh sinh bản ghi mồ côi trong data.
  if (!soHd && phone.length < 9 && !cif) return { updated: false, created: false, reason: 'missing_contract' };

  var newRow = headers.map(function (headerName) {
    var lower = headerName.toLowerCase();
    if (lower === 'so_hd') return soHd;
    if (lower === 'cif_code' && !Object.prototype.hasOwnProperty.call(patchByLower, 'cif_code')) return cif;
    if (lower === 'sdt' && !Object.prototype.hasOwnProperty.call(patchByLower, 'sdt')) return phone;
    if (lower === 'ten_khach_hang' && !Object.prototype.hasOwnProperty.call(patchByLower, 'ten_khach_hang')) return name;
    if (lower === 'first_seen_month' || lower === 'last_seen_month' || lower === 'source_month') return monthValue;
    if (lower === 'updated_at') return updatedAt;
    return Object.prototype.hasOwnProperty.call(patchByLower, lower) ? patchByLower[lower] : '';
  });
  dataSheet.appendRow(newRow);
  return { updated: false, created: true };
}

// Ghi các trường vào một dòng theo tên cột; appendMissing=false sẽ bỏ qua cột không tồn tại.
function writeRowFields(sheet, rowIndex, fieldValues, appendMissing) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (header) {
    return normalizeText(header);
  });
  Object.keys(fieldValues).forEach(function (fieldName) {
    var idx = headers.indexOf(fieldName);
    if (idx === -1) {
      if (!appendMissing) return;
      sheet.getRange(1, headers.length + 1).setValue(fieldName);
      sheet.getRange(1, headers.length + 1).setFontWeight('bold');
      headers.push(fieldName);
      idx = headers.length - 1;
    }
    sheet.getRange(rowIndex, idx + 1).setValue(fieldValues[fieldName]);
  });
  return headers;
}

function createF88Template() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var keys = ['data', 'ap_new', 'ap_old', 'check_history'];

  keys.forEach(function (name) {
    if (!ss.getSheetByName(name)) {
      var sheet = ss.insertSheet(name);
      if (name === 'data') {
        sheet.appendRow(REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS));
      }
    }
  });

  return {
    success: true,
    message: 'Template F88 đã được chuẩn hóa.'
  };
}

function doGet(e) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'health';

    if (action === 'health') {
      return responseJson({ success: true, message: 'F88 Apps Script OK', timestamp: new Date().toISOString() });
    }

    if (action === 'getMonths') {
      var months = getMonthSheetNames(ss);
      return responseJson({ success: true, months: months });
    }

    if (action === 'monthlyTotals') {
      var totalMonths = getMonthSheetNamesAscending(ss);
      var totals = {};
      totalMonths.forEach(function (sheetName) {
        var mSheet = ss.getSheetByName(sheetName);
        if (!mSheet) return;
        var mValues = mSheet.getDataRange().getValues();
        if (!mValues || mValues.length <= 1) {
          totals[sheetName] = 0;
          return;
        }
        var mHeaders = mValues[0].map(function (h) { return normalizeText(h).toLowerCase(); });
        var payIdx = mHeaders.indexOf('so_tien_thanh_toan');
        if (payIdx === -1) {
          totals[sheetName] = 0;
          return;
        }
        var dueIdx = mHeaders.indexOf('ngay_qua_han');
        var dueAdjustIdx = mHeaders.indexOf('ngay_qua_han_adjust');
        if (dueIdx === -1 && dueAdjustIdx !== -1) dueIdx = dueAdjustIdx;
        var sum = 0;
        for (var mr = 1; mr < mValues.length; mr++) {
          var raw = mValues[mr][payIdx];
          var num = Number(String(raw == null ? '' : raw).replace(/[^\d.-]/g, ''));
          if (!isFinite(num) || num <= 0) continue;
          var dueRaw = dueIdx !== -1 ? mValues[mr][dueIdx] : '';
          var dueStr = String(dueRaw == null ? '' : dueRaw).replace(/[^\d.-]/g, '');
          if (!dueStr && dueAdjustIdx !== -1) {
            dueStr = String(mValues[mr][dueAdjustIdx] == null ? '' : mValues[mr][dueAdjustIdx]).replace(/[^\d.-]/g, '');
          }
          var dueDays = Number(dueStr) || 0;
          var weight = dueDays > 1200 ? 2 : 1;
          sum += num * weight;
        }
        totals[sheetName] = sum;
      });
      return responseJson({ success: true, totals: totals });
    }

    if (action === 'paymentPeriods') {
      var periodMonths = getMonthSheetNamesAscending(ss);
      var byContract = {};
      var byCif = {};
      var byName = {};
      periodMonths.forEach(function (sheetName) {
        var pSheet = ss.getSheetByName(sheetName);
        if (!pSheet) return;
        var pValues = pSheet.getDataRange().getValues();
        if (!pValues || pValues.length <= 1) return;
        var pHeaders = pValues[0].map(function (h) { return normalizeText(h); });
        var pLower = {};
        var pNorm = {};
        pHeaders.forEach(function (h, idx) {
          var low = h.toLowerCase();
          if (pLower[low] === undefined) pLower[low] = idx;
          var norm = normalizeFieldKey(h);
          if (norm && pNorm[norm] === undefined) pNorm[norm] = idx;
        });
        var payCol = pLower['so_tien_thanh_toan'];
        if (payCol === undefined) return;
        var hdCol = pLower['so_hd'];
        var cifColP = pLower['cif_code'];
        if (cifColP === undefined) cifColP = pNorm['cifcode'];
        var nameColP = pLower['ten_khach_hang'];
        for (var pr = 1; pr < pValues.length; pr++) {
          var pRow = pValues[pr];
          var pAmount = Number(String(pRow[payCol] == null ? '' : pRow[payCol]).replace(/[^\d.-]/g, ''));
          if (!isFinite(pAmount) || pAmount <= 0) continue;
          var cKey = hdCol !== undefined ? normalizeContractKey(pRow[hdCol]) : '';
          if (cKey) byContract[cKey] = (byContract[cKey] || 0) + 1;
          var cfKey = cifColP !== undefined ? normalizeContractKey(pRow[cifColP]) : '';
          if (cfKey) byCif[cfKey] = (byCif[cfKey] || 0) + 1;
          var nKey = nameColP !== undefined ? normalizeCustomerName(pRow[nameColP]) : '';
          if (nKey) byName[nKey] = (byName[nKey] || 0) + 1;
        }
      });
      return responseJson({ success: true, byContract: byContract, byCif: byCif, byName: byName });
    }

    if (action === 'getData') {
      var selectedMonth = normalizeMonthName(e && e.parameter ? e.parameter.month : '');
      var sheet = getSheetByMonthOrData(ss, selectedMonth);
      var result = getSheetRowsAsObjects(sheet);
      var monthRows = result.rows.map(function (row, index) {
        applyReusableFieldAliases(row);
        row.rowIndex = index + 2;
        row.month = normalizeMonthName(sheet.getName());
        row['month'] = normalizeMonthName(sheet.getName());
        return row;
      });

      if (sheet.getName() !== 'data') {
        var dataSheet = ensureSheet(ss, 'data');
        var dataRows = getDataReusableRows(dataSheet);
        monthRows = mergeMonthRowsWithDataSheet(monthRows, dataRows);

        // Tab data có thể chưa có dữ liệu (khách chỉ được lưu ở cột cũ của tab tháng trước).
        // Bù tiếp từ các kỳ cũ hơn, ưu tiên kỳ gần nhất.
        if (monthRows.some(function (row) { return !rowHasAnyRedundantValue(row); })) {
          var currentSortValue = getMonthSortValue(sheet.getName());
          var earlierMonths = getMonthSheetNames(ss).filter(function (name) {
            if (name === sheet.getName()) return false;
            var sortValue = getMonthSortValue(name);
            return currentSortValue <= 0 || sortValue < currentSortValue;
          });
          for (var mi = 0; mi < earlierMonths.length; mi++) {
            var earlierSheet = ss.getSheetByName(earlierMonths[mi]);
            if (!earlierSheet) continue;
            var earlierRows = getSheetRowsAsObjects(earlierSheet).rows;
            if (!earlierRows.length) continue;
            monthRows = mergeMonthRowsWithDataSheet(monthRows, earlierRows);
            if (!monthRows.some(function (row) { return !rowHasAnyRedundantValue(row); })) break;
          }
        }
      }

      return responseJson({ success: true, sheetName: sheet.getName(), data: monthRows, headers: result.headers });
    }

    if (action === 'inspectColumns') {
      var auditMonth = e && e.parameter ? e.parameter.month : '';
      return responseJson(getColumnAuditReport(ss, auditMonth));
    }

    if (action === 'getApData') {
      var apNew = ensureSheet(ss, 'ap_new');
      var apOld = ensureSheet(ss, 'ap_old');

      var newRows = getSheetRowsAsObjects(apNew).rows;
      var oldRows = getSheetRowsAsObjects(apOld).rows;

      var mappedNew = newRows.map(function (row, index) {
        var out = {
          rowIndex: index + 2,
          ap: row.ap || row.AP || row['ap'] || '',
          xaphuong: row.xaphuong || row['xaphuong'] || row.xa_phuong || row['xa_phuong'] || '',
          tinhtp: row.tinhtp || row['tinhtp'] || row.tinh_tp || row['tinh_tp'] || '',
          gps: row.GPS || row.gps || row['GPS'] || row['gps'] || ''
        };
        var profileNew = apProfileValues(row);
        AP_PROFILE_HEADERS.forEach(function (name) { out[name] = profileNew[name]; });
        return out;
      });

      var mappedOld = oldRows.map(function (row, index) {
        var out = {
          rowIndex: index + 2,
          ap: row.ap || row.AP || row['ap'] || '',
          xaphuong: row.xaphuong || row['xaphuong'] || row.xa_phuong || row['xa_phuong'] || '',
          quanhuyen: row.quanhuyen || row['quanhuyen'] || row.quan_huyen || row['quan_huyen'] || '',
          tinhtp: row.tinhtp || row['tinhtp'] || row.tinh_tp || row['tinh_tp'] || '',
          gps: row.GPS || row.gps || row['GPS'] || row['gps'] || ''
        };
        var profileOld = apProfileValues(row);
        AP_PROFILE_HEADERS.forEach(function (name) { out[name] = profileOld[name]; });
        return out;
      });

      return responseJson({
        success: true,
        ap_new: mappedNew,
        ap_old: mappedOld
      });
    }

    if (action === 'getCheckHistory') {
      var historyMonth = normalizeMonthName(e && e.parameter ? e.parameter.month : '');
      var datesRaw = e && e.parameter ? (e.parameter.dates || '') : '';
      var dates = datesRaw ? String(datesRaw).split(',').map(function (d) { return String(d || '').trim(); }).filter(Boolean) : [];
      var historySheet = ss.getSheetByName('check_history');
      if (!historySheet || historySheet.getLastRow() < 2) {
        return responseJson({ success: true, records: [] });
      }
      var historyValues = historySheet.getDataRange().getValues();
      var hHeaders = historyValues[0].map(normalizeText);
      var hIdx = {};
      hHeaders.forEach(function (h, i) {
        var key = String(h).toLowerCase();
        if (hIdx[key] === undefined) hIdx[key] = i;
      });
      var records = [];
      for (var hr = 1; hr < historyValues.length; hr++) {
        var hRow = historyValues[hr];
        if (!hRow || !hRow.length) continue;
        var hDate = hIdx.check_date !== undefined ? formatCheckHistoryDate(hRow[hIdx.check_date]) : '';
        if (dates.length && dates.indexOf(hDate) === -1) continue;
        var hMonth = hIdx.month_tab !== undefined ? normalizeMonthName(hRow[hIdx.month_tab]) : '';
        if (historyMonth && hMonth && hMonth !== historyMonth) continue;
        if (!hDate) continue;
        records.push({
          date: hDate,
          checkedAt: hIdx.checked_at !== undefined ? hRow[hIdx.checked_at] : '',
          monthTab: hMonth,
          rowIndex: hIdx.row_index !== undefined ? Number(hRow[hIdx.row_index]) : 0,
          soHd: hIdx.so_hd !== undefined ? hRow[hIdx.so_hd] : '',
          cif: hIdx.cif_code !== undefined ? hRow[hIdx.cif_code] : '',
          name: hIdx.ten_khach_hang !== undefined ? hRow[hIdx.ten_khach_hang] : '',
          type: hIdx.check_type !== undefined ? hRow[hIdx.check_type] : ''
        });
      }
      return responseJson({ success: true, records: records });
    }

    if (action === 'getDanhBa') {
      return responseJson({ success: true, contacts: getDanhBaRows(ss) });
    }

    if (action === 'getContacts') {
      return responseJson(buildContactBook(ss));
    }

    if (action === 'getPhoneCols') {
      return responseJson({
        success: true,
        config: getPhoneColumnConfig(),
        defaults: PHONE_COL_DEFAULTS,
        headers: getDataTabHeaders(ss)
      });
    }

    if (action === 'template') {
      return responseJson({ success: true, template: getMonthLocalHeaders() });
    }

    return responseJson({ success: false, message: 'Action not found: ' + action });
  } catch (err) {
    return responseJson({ success: false, message: String(err && err.message ? err.message : err) });
  }
}

// Đồng bộ tab tháng -> data: chỉ đẩy các trường dùng lại, bỏ toàn bộ trường theo kỳ.
// Đọc/ghi một lần theo mảng để tránh hàng nghìn lệnh Sheets API khi data lớn.
function runDataSync(ss, dataSheet, body) {
  var targetMonthRaw = String(body && body.targetMonth ? body.targetMonth : '').trim();
  var monthList = targetMonthRaw
    ? [ss.getSheetByName(targetMonthRaw) ? targetMonthRaw : normalizeMonthName(targetMonthRaw)]
    : getMonthSheetNamesAscending(ss);

  ensureDataReusableHeaders(dataSheet);
  if (dataSheet.getLastRow() === 0) {
    dataSheet.appendRow(REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS));
  }

  var values = dataSheet.getDataRange().getValues();
  var headers = values[0].map(function (header) {
    return normalizeText(header);
  });
  var colIdx = {};
  var colIdxLower = {};
  headers.forEach(function (header, i) {
    if (colIdx[header] === undefined) colIdx[header] = i;
    var lower = header.toLowerCase();
    if (colIdxLower[lower] === undefined) colIdxLower[lower] = i;
  });

  REUSABLE_HEADERS.concat(DATA_HISTORY_HEADERS).forEach(function (header) {
    if (colIdx[header] !== undefined) return;
    var existingCol = colIdxLower[header.toLowerCase()];
    if (existingCol !== undefined) {
      colIdx[header] = existingCol;
      return;
    }
    colIdx[header] = headers.length;
    colIdxLower[header.toLowerCase()] = headers.length;
    headers.push(header);
    for (var r = 0; r < values.length; r++) {
      values[r].push(r === 0 ? header : '');
    }
  });

  var soHdCol = colIdx['so_hd'];
  var phoneCol = colIdx['sdt'];
  var nameCol = colIdx['Ten_khach_hang'];
  var cifCol = colIdx['CIF_CODE'];
  var existingMap = {};
  var existingByPhone = {};
  var existingByCif = {};
  var existingNameCounts = {};
  var duplicateCount = 0;
  for (var i = 1; i < values.length; i++) {
    var soHd = normalizeContractKey(values[i][soHdCol]);
    if (soHd) {
      if (existingMap[soHd] !== undefined) duplicateCount += 1;
      else existingMap[soHd] = i;
    }
    var existingCif = cifCol !== undefined ? normalizeContractKey(values[i][cifCol]) : '';
    if (existingCif && existingByCif[existingCif] === undefined) {
      existingByCif[existingCif] = i;
    }
    var existingPhone = phoneCol !== undefined ? digitsOnly(values[i][phoneCol]) : '';
    if (existingPhone.length >= 9 && existingByPhone[existingPhone] === undefined) {
      existingByPhone[existingPhone] = i;
    }
    var existingName = nameCol !== undefined ? normalizeCustomerName(values[i][nameCol]) : '';
    if (existingName) {
      existingNameCounts[existingName] = (existingNameCounts[existingName] || 0) + 1;
    }
  }
  var existingByName = {};
  Object.keys(existingNameCounts).forEach(function (name) {
    if (existingNameCounts[name] === 1) {
      for (var rowIdx = 1; rowIdx < values.length; rowIdx++) {
        if (nameCol !== undefined && normalizeCustomerName(values[rowIdx][nameCol]) === name) {
          existingByName[name] = rowIdx;
          break;
        }
      }
    }
  });

  var updatedAt = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
  var added = 0;
  var updated = 0;
  var skipped = 0;
  var ambiguous = 0;
  var outdated = 0;
  var processed = 0;

  monthList.forEach(function (sheetName) {
    var monthSheet = ss.getSheetByName(sheetName);
    if (!monthSheet) return;
    var rows = monthSheet.getDataRange().getValues();
    if (rows.length <= 1) return;

    var monthHeaders = rows[0].map(function (header) {
      return normalizeText(header);
    });
    var monthLower = {};
    var monthNormIndex = {};
    var monthNormPositions = {};
    monthHeaders.forEach(function (header, idx) {
      var key = header.toLowerCase();
      if (monthLower[key] === undefined) monthLower[key] = idx;
      var norm = normalizeFieldKey(header);
      if (norm) {
        if (monthNormIndex[norm] === undefined) monthNormIndex[norm] = idx;
        if (!monthNormPositions[norm]) monthNormPositions[norm] = [];
        monthNormPositions[norm].push(idx);
      }
    });

    var idxSoHd = monthHeaders.indexOf('so_hd');
    if (idxSoHd === -1) idxSoHd = monthHeaders.indexOf('So_HD');
    if (idxSoHd === -1) idxSoHd = monthHeaders.indexOf('So_hop_dong_cam_co');
    if (idxSoHd === -1 && monthLower['so_hd'] !== undefined) idxSoHd = monthLower['so_hd'];

    var sourceMonth = normalizeMonthName(sheetName) || sheetName;
    var sourceValue = getMonthSortValue(sheetName);

    for (var r = 1; r < rows.length; r++) {
      var row = rows[r];
      var rowSoHd = idxSoHd >= 0 ? normalizeText(row[idxSoHd]) : '';
      var rowKey = normalizeContractKey(rowSoHd);
      var monthPhoneIdx = monthLower['sdt'];
      var rowPhoneKey = monthPhoneIdx !== undefined ? digitsOnly(row[monthPhoneIdx]) : '';
      var monthNameIdx = monthLower['ten_khach_hang'];
      var rowNameKey = monthNameIdx !== undefined ? normalizeCustomerName(row[monthNameIdx]) : '';
      var monthCifIdx = findMonthSyncReusableIndex(monthLower, monthNormIndex, monthNormPositions, 'CIF_CODE');
      var rowCifKey = monthCifIdx !== undefined ? normalizeContractKey(row[monthCifIdx]) : '';
      var dataIdx = rowKey ? existingMap[rowKey] : undefined;
      if (dataIdx === undefined && rowCifKey) {
        dataIdx = existingByCif[rowCifKey];
      }
      if (dataIdx === undefined && rowPhoneKey.length >= 9) {
        dataIdx = existingByPhone[rowPhoneKey];
      }
      if (dataIdx === undefined && rowNameKey && existingByName[rowNameKey] !== undefined) {
        dataIdx = existingByName[rowNameKey];
      }
      if (!rowSoHd && !rowCifKey && dataIdx === undefined) {
        skipped += 1;
        continue;
      }
      processed += 1;

      var patch = {};
      REUSABLE_HEADERS.forEach(function (headerName) {
        if (headerName === 'so_hd') return;
        var idx = findMonthSyncReusableIndex(monthLower, monthNormIndex, monthNormPositions, headerName);
        if (idx === undefined) return;
        var value = row[idx];
        if (isBlankCellValue(value) && (headerName === 'Bucket_goc' || headerName === 'Bucket_hien_tai')) {
          var bucketIdxs = monthNormPositions['bucketphanbo'] || monthNormPositions['bucket'] || [];
          for (var bi = 0; bi < bucketIdxs.length; bi++) {
            if (!isBlankCellValue(row[bucketIdxs[bi]])) {
              value = row[bucketIdxs[bi]];
              break;
            }
          }
        }
        if (isBlankCellValue(value)) return;
        patch[headerName] = value;
      });

      if (dataIdx !== undefined) {
        var lastSeenCol = colIdx['Last_Seen_Month'];
        var lastSeen = lastSeenCol !== undefined ? normalizeText(values[dataIdx][lastSeenCol]) : '';
        if (lastSeen && sourceValue < getMonthSortValue(lastSeen)) {
          outdated += 1;
          Object.keys(patch).forEach(function (headerName) {
            var col = colIdx[headerName];
            if (col === undefined) return;
            var current = values[dataIdx][col];
            if (current === undefined || current === null || String(current).trim() === '') {
              values[dataIdx][col] = patch[headerName];
            }
          });
          var firstSeenColOld = colIdx['First_Seen_Month'];
          if (firstSeenColOld !== undefined) {
            var firstSeenOld = normalizeText(values[dataIdx][firstSeenColOld]);
            if (!firstSeenOld || (sourceValue > 0 && sourceValue < getMonthSortValue(firstSeenOld))) {
              values[dataIdx][firstSeenColOld] = sourceMonth;
            }
          }
          continue;
        }

        Object.keys(patch).forEach(function (headerName) {
          var col = colIdx[headerName];
          if (col !== undefined) values[dataIdx][col] = patch[headerName];
        });

        var firstSeenCol = colIdx['First_Seen_Month'];
        if (firstSeenCol !== undefined) {
          var firstSeenValue = normalizeText(values[dataIdx][firstSeenCol]);
          if (!firstSeenValue || (sourceValue > 0 && sourceValue < getMonthSortValue(firstSeenValue))) {
            values[dataIdx][firstSeenCol] = sourceMonth;
          }
        }
        if (colIdx['Last_Seen_Month'] !== undefined) values[dataIdx][colIdx['Last_Seen_Month']] = sourceMonth;
        if (colIdx['Source_Month'] !== undefined) values[dataIdx][colIdx['Source_Month']] = sourceMonth;
        if (colIdx['Updated_At'] !== undefined) values[dataIdx][colIdx['Updated_At']] = updatedAt;
        updated += 1;
      } else {
        // Tên trùng nhiều dòng trong data: không đoán, không tạo thêm dòng trùng.
        if (rowNameKey && (existingNameCounts[rowNameKey] || 0) > 1) {
          ambiguous += 1;
          continue;
        }
        var newRow = [];
        for (var c = 0; c < headers.length; c++) newRow.push('');
        newRow[soHdCol] = rowSoHd;
        Object.keys(patch).forEach(function (headerName) {
          var col = colIdx[headerName];
          if (col !== undefined) newRow[col] = patch[headerName];
        });
        ['First_Seen_Month', 'Last_Seen_Month', 'Source_Month'].forEach(function (historyHeader) {
          if (colIdx[historyHeader] !== undefined) newRow[colIdx[historyHeader]] = sourceMonth;
        });
        if (colIdx['Updated_At'] !== undefined) newRow[colIdx['Updated_At']] = updatedAt;
        values.push(newRow);
        existingMap[rowKey] = values.length - 1;
        if (rowCifKey && existingByCif[rowCifKey] === undefined) {
          existingByCif[rowCifKey] = values.length - 1;
        }
        if (rowPhoneKey.length >= 9 && existingByPhone[rowPhoneKey] === undefined) {
          existingByPhone[rowPhoneKey] = values.length - 1;
        }
        if (rowNameKey) {
          existingNameCounts[rowNameKey] = (existingNameCounts[rowNameKey] || 0) + 1;
          if (existingNameCounts[rowNameKey] === 1) existingByName[rowNameKey] = values.length - 1;
          else delete existingByName[rowNameKey];
        }
        added += 1;
      }
    }
  });

  if (values.length > 1) {
    dataSheet.getRange(1, 1, values.length, headers.length).setValues(values);
  }

  var message = 'Đồng bộ xong: thêm ' + added + ', cập nhật ' + updated + ', bỏ qua ' + skipped + ' dòng thiếu số HĐ/tên.';
  if (ambiguous > 0) {
    message += ' Bỏ qua ' + ambiguous + ' dòng do tên khách trùng nhiều dòng trong data.';
  }
  if (outdated > 0) {
    message += ' Bù ô trống cho ' + outdated + ' dòng thuộc kỳ cũ hơn bản ghi hiện tại.';
  }
  if (duplicateCount > 0) {
    message += ' Cảnh báo: data đang có ' + duplicateCount + ' dòng so_hd trùng, cần dọn thủ công.';
  }
  message += ' Chỉ đồng bộ trường dùng lại; dữ liệu theo kỳ giữ ở tab tháng.';

  return {
    success: true,
    message: message,
    added: added,
    updated: updated,
    skipped: skipped,
    ambiguous: ambiguous,
    outdated: outdated,
    duplicates: duplicateCount,
    processed: processed,
    monthsProcessed: monthList.length
  };
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }

    var action = body.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var dataSheet = ensureSheet(ss, 'data');

    ensureDataReusableHeaders(dataSheet);

    if (action === 'syncDataFromSheets') {
      var syncLock = LockService.getScriptLock();
      if (!syncLock.tryLock(20000)) {
        return responseJson({ success: false, message: 'Đang có tiến trình đồng bộ khác chạy. Vui lòng thử lại sau ít giây.' });
      }
      try {
        return responseJson(runDataSync(ss, dataSheet, body));
      } finally {
        syncLock.releaseLock();
      }
    }

    if (action === 'ensureRequiredColumns') {
      var ensureLock = LockService.getScriptLock();
      if (!ensureLock.tryLock(20000)) {
        return responseJson({ success: false, message: 'Đang có tiến trình khác chạy. Vui lòng thử lại sau ít giây.' });
      }
      try {
        return responseJson(ensureRequiredColumns(ss, body));
      } finally {
        ensureLock.releaseLock();
      }
    }

    if (action === 'deleteUnusedColumns') {
      var deleteLock = LockService.getScriptLock();
      if (!deleteLock.tryLock(20000)) {
        return responseJson({ success: false, message: 'Đang có tiến trình khác chạy. Vui lòng thử lại sau ít giây.' });
      }
      try {
        return responseJson(deleteUnusedColumns(ss, body));
      } finally {
        deleteLock.releaseLock();
      }
    }

    if (action === 'updateCustomer') {
      var requestedTab = normalizeMonthName(body.monthTab || '');
      var isDataTarget = !requestedTab || requestedTab.toLowerCase() === 'data';
      var rowIndex = Number(body.rowIndex || 2);
      var values = body.data || {};
      var targetSheet = isDataTarget ? dataSheet : ss.getSheetByName(requestedTab);

      if (!targetSheet) return responseJson({ success: false, message: 'Không tìm thấy sheet dữ liệu' });

      var reusableValues = {};
      var periodValues = {};
      var otherValues = {};
      Object.keys(values).forEach(function (fieldName) {
        if (isPeriodOnlyHeader(fieldName)) periodValues[fieldName] = values[fieldName];
        else if (isReusableHeader(fieldName)) reusableValues[fieldName] = values[fieldName];
        else otherValues[fieldName] = values[fieldName];
      });

      if (isDataTarget) {
        var periodFieldNames = Object.keys(periodValues);
        if (periodFieldNames.length) {
          return responseJson({
            success: false,
            message: 'Dữ liệu theo kỳ (' + periodFieldNames.join(', ') + ') chỉ lưu ở tab tháng. Hãy chọn kỳ tháng trước khi lưu.'
          });
        }
        ensureDataReusableHeaders(targetSheet);
        var dataPatch = {};
        Object.keys(reusableValues).forEach(function (fieldName) { dataPatch[fieldName] = reusableValues[fieldName]; });
        Object.keys(otherValues).forEach(function (fieldName) { dataPatch[fieldName] = otherValues[fieldName]; });
        writeRowFields(targetSheet, rowIndex, dataPatch, true);
        return responseJson({
          success: true,
          message: 'Cập nhật khách hàng thành công',
          dataSynced: Object.keys(reusableValues).length > 0
        });
      }

      // Tab tháng: trường theo kỳ ghi tại tháng, trường dùng lại ghi sang tab data.
      ensureStandardHeaders(targetSheet);
      var headers = targetSheet.getRange(1, 1, 1, targetSheet.getLastColumn()).getValues()[0].map(function (header) {
        return normalizeText(header);
      });
      var monthPatch = {};
      Object.keys(periodValues).forEach(function (fieldName) { monthPatch[fieldName] = periodValues[fieldName]; });
      Object.keys(otherValues).forEach(function (fieldName) { monthPatch[fieldName] = otherValues[fieldName]; });
      Object.keys(reusableValues).forEach(function (fieldName) {
        // Cột trùng còn sót trên tab tháng thì cập nhật luôn để không hiện giá trị cũ.
        if (findHeaderIndex(headers, fieldName) !== -1) monthPatch[fieldName] = reusableValues[fieldName];
      });
      writeRowFields(targetSheet, rowIndex, monthPatch, true);

      var dataSync = null;
      if (Object.keys(reusableValues).length) {
        var monthRowValues = rowIndex >= 2
          ? targetSheet.getRange(rowIndex, 1, 1, Math.max(targetSheet.getLastColumn(), 1)).getValues()[0]
          : [];

        var soHdCol = findHeaderIndex(headers, 'so_hd');
        var phoneCol = findHeaderIndex(headers, 'sdt');
        var nameCol = findHeaderIndex(headers, 'Ten_khach_hang');
        var cifCol = findHeaderIndex(headers, 'CIF_CODE');
        var rowSoHd = normalizeText(reusableValues['so_hd']);
        if (!rowSoHd && soHdCol !== -1) rowSoHd = normalizeText(monthRowValues[soHdCol]);
        var rowPhone = phoneCol !== -1 ? normalizeText(monthRowValues[phoneCol]) : '';
        var rowName = nameCol !== -1 ? normalizeText(monthRowValues[nameCol]) : '';
        var rowCif = normalizeText(reusableValues['CIF_CODE']);
        if (!rowCif && cifCol !== -1) rowCif = normalizeText(monthRowValues[cifCol]);

        dataSync = upsertReusableToData(dataSheet, { soHd: rowSoHd, cif: rowCif, phone: rowPhone, name: rowName }, reusableValues, requestedTab);

        // Giá trị không lưu được vào data và tab tháng cũng không có cột: báo lỗi thay vì báo thành công giả.
        if (!(dataSync && (dataSync.updated || dataSync.created))) {
          var unserialized = Object.keys(reusableValues).filter(function (fieldName) {
            return fieldName !== 'so_hd' && findHeaderIndex(headers, fieldName) === -1;
          });
          if (unserialized.length) {
            return responseJson({
              success: false,
              message: 'Không lưu được ' + unserialized.join(', ') + ' vào tab data: thiếu số HĐ hoặc số điện thoại để khớp khách hàng.'
            });
          }
        }
      }

      return responseJson({
        success: true,
        message: 'Cập nhật khách hàng thành công',
        dataSynced: !!(dataSync && (dataSync.updated || dataSync.created))
      });
    }

    if (action === 'recordCheckMonth') {
      var monthTab = normalizeMonthName(body.monthTab || '');
      var rowIndex = Number(body.rowIndex || 2);
      var type = body.type || 'GPS';
      var targetSheet = ss.getSheetByName(monthTab);

      if (!monthTab || monthTab.toLowerCase() === 'data' || !targetSheet) {
        return responseJson({ success: false, message: 'Hãy chọn kỳ tháng trước khi ghi nhận check.' });
      }

      ensureStandardHeaders(targetSheet);
      var headers = targetSheet.getRange(1, 1, 1, targetSheet.getLastColumn()).getValues()[0];

      if (headers.indexOf('Check_Ao') === -1) {
        targetSheet.getRange(1, targetSheet.getLastColumn() + 1).setValue('Check_Ao');
      }
      if (headers.indexOf('Check_GPS') === -1) {
        targetSheet.getRange(1, targetSheet.getLastColumn() + 1).setValue('Check_GPS');
      }
      if (headers.indexOf('Check_Time') === -1) {
        targetSheet.getRange(1, targetSheet.getLastColumn() + 1).setValue('Check_Time');
      }
      if (headers.indexOf('So_lan_check') === -1) {
        targetSheet.getRange(1, targetSheet.getLastColumn() + 1).setValue('So_lan_check');
      }

      var refreshedHeaders = targetSheet.getRange(1, 1, 1, targetSheet.getLastColumn()).getValues()[0];
      var checkAoCol = refreshedHeaders.indexOf('Check_Ao') + 1;
      var checkGpsCol = refreshedHeaders.indexOf('Check_GPS') + 1;
      var checkTimeCol = refreshedHeaders.indexOf('Check_Time') + 1;
      var soLanCheckCol = refreshedHeaders.indexOf('So_lan_check') + 1;

      var checkDateRaw = String(body.checkDate || '').trim();
      var checkDateKey = /^\d{4}-\d{2}-\d{2}$/.test(checkDateRaw)
        ? checkDateRaw
        : Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
      var checkDateDisplay = checkDateKey.slice(8, 10) + '/' + checkDateKey.slice(5, 7) + '/' + checkDateKey.slice(0, 4);

      if (type === 'AO' && checkAoCol) {
        targetSheet.getRange(rowIndex, checkAoCol).setValue('Đã Check Áo');
      }
      if (type === 'GPS' && checkGpsCol) {
        targetSheet.getRange(rowIndex, checkGpsCol).setValue('Đã Check GPS');
      }
      if (checkTimeCol) {
        targetSheet.getRange(rowIndex, checkTimeCol).setValue(checkDateDisplay);
      }
      if (soLanCheckCol) {
        var currentCount = Number(targetSheet.getRange(rowIndex, soLanCheckCol).getValue() || 0) || 0;
        var requestedCount = Number(body.absoluteCount || 0) || 0;
        // absoluteCount: dùng khi đồng bộ lại thao tác offline, tránh cộng trùng.
        var nextCount = requestedCount > 0 ? Math.max(currentCount, requestedCount) : currentCount + 1;
        targetSheet.getRange(rowIndex, soLanCheckCol).setValue(nextCount);
      }

      try {
        var histHeaderIdx = {};
        refreshedHeaders.forEach(function (h, i) {
          var key = normalizeText(h).toLowerCase();
          if (histHeaderIdx[key] === undefined) histHeaderIdx[key] = i;
        });
        var checkedRowValues = targetSheet.getRange(rowIndex, 1, 1, refreshedHeaders.length).getValues()[0];
        var historyNow = new Date();
        appendCheckHistory(ss, {
          'Check_Date': checkDateKey,
          'Checked_At': historyNow.toISOString(),
          'Month_Tab': targetSheet.getName(),
          'Row_Index': rowIndex,
          'so_hd': histHeaderIdx['so_hd'] !== undefined ? checkedRowValues[histHeaderIdx['so_hd']] : '',
          'CIF_CODE': histHeaderIdx['cif_code'] !== undefined ? checkedRowValues[histHeaderIdx['cif_code']] : '',
          'Ten_khach_hang': histHeaderIdx['ten_khach_hang'] !== undefined ? checkedRowValues[histHeaderIdx['ten_khach_hang']] : '',
          'Check_Type': type
        });
      } catch (historyErr) {
        console.error('recordCheckMonth history failed: ' + (historyErr && historyErr.message ? historyErr.message : historyErr));
      }

      return responseJson({ success: true, message: 'Ghi nhận check thành công' });
    }

    if (action === 'syncAddressToApTabs') {
      var targetMonth = body.targetMonth || '';
      var sheetToUse = targetMonth ? ss.getSheetByName(targetMonth) || dataSheet : dataSheet;
      var rows = sheetToUse.getDataRange().getValues();
      if (!rows.length) return responseJson({ success: false, message: 'Không có dữ liệu trong sheet' });

      var headers = rows[0];
      var apNew = ensureSheet(ss, 'ap_new');
      var apOld = ensureSheet(ss, 'ap_old');

      function getRowValue(row, idx) {
        if (idx === -1 || idx === undefined || idx === null) return '';
        return String(row[idx] || '').trim();
      }

      function buildRecordMap(sheet, mode) {
        var records = {};
        var rawRows = sheet.getDataRange().getValues();

        for (var i = 1; i < rawRows.length; i++) {
          var row = rawRows[i];
          if (!row || !row[0]) continue;

          var apValue = String(row[0] || '').trim();
          var xaValue = String(row[1] || '').trim();
          var secondValue = String(mode === 'ap_new' ? (row[2] || '') : (row[2] || '')).trim();
          var tinhValue = String(mode === 'ap_new' ? (row[2] || '') : (row[3] || '')).trim();
          var gpsValue = String(mode === 'ap_new' ? (row[3] || '') : (row[4] || '')).trim();

          var key = canonicalApAddress(apValue, xaValue, mode === 'ap_new' ? '' : secondValue, tinhValue);
          if (!key) continue;

          records[key] = preferredApCandidate(records[key], {
            ap: apValue,
            xaphuong: xaValue,
            quanhuyen: mode === 'ap_new' ? '' : secondValue,
            tinhtp: tinhValue,
            gps: gpsValue
          });
        }

        return records;
      }

      function putUniqueRecord(map, entry) {
        var key = canonicalApAddress(entry.ap, entry.xaphuong, entry.quanhuyen || '', entry.tinhtp);
        if (!key) return false;

        if (!map[key]) {
          map[key] = entry;
          return true;
        }

        map[key] = preferredApCandidate(map[key], entry);
        return false;
      }

      function rewriteSheet(sheet, mode, map) {
        var records = Object.keys(map).map(function (key) {
          return map[key];
        });

        var values = [];
        if (mode === 'ap_new') {
          values.push(['ap', 'xaphuong', 'tinhtp', 'GPS']);
          records.forEach(function (record) {
            values.push([
              String(record.ap || '').trim(),
              String(record.xaphuong || '').trim(),
              String(record.tinhtp || '').trim(),
              String(record.gps || '').trim()
            ]);
          });
        } else {
          values.push(['ap', 'xaphuong', 'quanhuyen', 'tinhtp', 'GPS']);
          records.forEach(function (record) {
            values.push([
              String(record.ap || '').trim(),
              String(record.xaphuong || '').trim(),
              String(record.quanhuyen || '').trim(),
              String(record.tinhtp || '').trim(),
              String(record.gps || '').trim()
            ]);
          });
        }

        sheet.clearContents();
        if (values.length) {
          sheet.getRange(1, 1, values.length, values[0].length).setValues(values);
        }
      }

      var apNewMap = buildRecordMap(apNew, 'ap_new');
      var apOldMap = buildRecordMap(apOld, 'ap_old');

      var addedNew = 0;
      var addedOld = 0;

      for (var i = 1; i < rows.length; i++) {
        var row = rows[i];
        var idxNew = headers.indexOf('WARD_HO_KHAU_AP_NEW');
        var idxOld = headers.indexOf('WARD_HO_KHAU_AP_OLD');

        var rawNew = getRowValue(row, idxNew);
        if (rawNew) {
          var partsNew = rawNew.split(',').map(function (s) {
            return String(s || '').trim();
          }).filter(function (s) { return s.length > 0; });

          if (partsNew.length >= 2) {
            var apN = partsNew[0];
            var xaN = partsNew[1];
            var tinhN = partsNew[partsNew.length - 1];
            var entryNew = {
              ap: apN,
              xaphuong: xaN,
              tinhtp: tinhN,
              gps: getRowValue(row, headers.indexOf('GPS_AP_NEW'))
            };
            if (putUniqueRecord(apNewMap, entryNew)) addedNew++;
          }
        }

        var rawOld = getRowValue(row, idxOld);
        if (rawOld) {
          var partsOld = rawOld.split(',').map(function (s) {
            return String(s || '').trim();
          }).filter(function (s) { return s.length > 0; });

          if (partsOld.length >= 3) {
            var apO = partsOld[0];
            var xaO = partsOld[1];
            var quanO = partsOld[2];
            var tinhO = partsOld[partsOld.length - 1];
            var entryOld = {
              ap: apO,
              xaphuong: xaO,
              quanhuyen: quanO,
              tinhtp: tinhO,
              gps: getRowValue(row, headers.indexOf('GPS_AP_OLD'))
            };
            if (putUniqueRecord(apOldMap, entryOld)) addedOld++;
          }
        }
      }

      rewriteSheet(apNew, 'ap_new', apNewMap);
      rewriteSheet(apOld, 'ap_old', apOldMap);

      return responseJson({ success: true, message: 'Đồng bộ Ấp hoàn tất! Đã chuẩn hóa, kiểm tra trùng và giữ bản ghi có GPS ưu tiên. Thêm mới ' + addedNew + ' (New), ' + addedOld + ' (Old).' });
    }

    if (action === 'removeDuplicateAp') {
      var tabName = body.tabName;
      var targetSheet = ss.getSheetByName(tabName);
      if (!targetSheet || targetSheet.getLastRow() <= 1) {
        return responseJson({ success: true, message: 'Không có dữ liệu để lọc.' });
      }

      var rows = targetSheet.getDataRange().getValues();
      var uniqueMap = {};
      var rowsToKeep = [rows[0]];
      var removedCount = 0;

      for (var i = 1; i < rows.length; i++) {
        var r = rows[i];
        var key = '';
        var gps = '';

        if (tabName === 'ap_new') {
          key = normalizeAp(r[0]) + '|' + normalizeXa(r[1]) + '|' + normalizeTinh(r[2]);
          gps = String(r[3] || '').trim();
        } else {
          key = normalizeAp(r[0]) + '|' + normalizeXa(r[1]) + '|' + normalizeQuan(r[2]) + '|' + normalizeTinh(r[3]);
          gps = String(r[4] || '').trim();
        }

        if (!uniqueMap[key]) {
          uniqueMap[key] = { index: rowsToKeep.length, gps: gps };
          rowsToKeep.push(r);
        } else {
          if (gps && !uniqueMap[key].gps) {
            uniqueMap[key].gps = gps;
            rowsToKeep[uniqueMap[key].index] = r;
          }
          removedCount++;
        }
      }

      targetSheet.clearContents();
      if (rowsToKeep.length > 0) {
        targetSheet.getRange(1, 1, rowsToKeep.length, rowsToKeep[0].length).setValues(rowsToKeep);
      }

      return responseJson({ success: true, message: 'Đã dọn dẹp tab ' + tabName + '! Đã xóa ' + removedCount + ' dòng trùng lặp.' });
    }

    if (action === 'updateApGps') {
      var tabName = body.tabName;
      var rowIndex = Number(body.rowIndex);
      var gpsVal = String(body.gps || '').trim();

      if (!tabName || !rowIndex) {
        return responseJson({ success: false, message: 'Thiếu thông tin tab hoặc dòng cần cập nhật.' });
      }

      var targetSheet = ss.getSheetByName(tabName);
      if (!targetSheet) {
        return responseJson({ success: false, message: 'Tab ' + tabName + ' không tồn tại.' });
      }

      var colGps = (tabName === 'ap_new') ? 4 : 5;
      targetSheet.getRange(rowIndex, colGps).setValue(gpsVal);
      return responseJson({ success: true, message: 'Cập nhật GPS ấp thành công!' });
    }

    if (action === 'updateApRecord') {
      var tabName = String(body.tabName || '').trim().toLowerCase();
      var rowIndex = Number(body.rowIndex || 0);
      var updates = body.updates || {};

      if (!tabName || !['ap_new', 'ap_old'].includes(tabName) || !rowIndex) {
        return responseJson({ success: false, message: 'Thiếu thông tin tab hoặc dòng cần sửa.' });
      }

      var targetSheet = ss.getSheetByName(tabName);
      if (!targetSheet) {
        return responseJson({ success: false, message: 'Tab ' + tabName + ' không tồn tại.' });
      }

      var currentHeaders = targetSheet.getRange(1, 1, 1, targetSheet.getLastColumn()).getValues()[0];
      Object.keys(updates).forEach(function (fieldName) {
        var idx = currentHeaders.indexOf(fieldName);
        if (idx === -1) {
          targetSheet.getRange(1, targetSheet.getLastColumn() + 1).setValue(fieldName);
          currentHeaders.push(fieldName);
          idx = currentHeaders.length - 1;
        }
        targetSheet.getRange(rowIndex, idx + 1).setValue(String(updates[fieldName] || ''));
      });

      return responseJson({ success: true, message: 'Cập nhật thông tin ấp thành công.' });
    }

    if (action === 'deleteApRow') {
      var tabName = String(body.tabName || '').trim().toLowerCase();
      var rowIndex = Number(body.rowIndex || 0);

      if (!tabName || !['ap_new', 'ap_old'].includes(tabName) || !rowIndex) {
        return responseJson({ success: false, message: 'Thiếu thông tin tab hoặc dòng cần xóa.' });
      }

      var targetSheet = ss.getSheetByName(tabName);
      if (!targetSheet) {
        return responseJson({ success: false, message: 'Tab ' + tabName + ' không tồn tại.' });
      }

      targetSheet.deleteRow(rowIndex);
      return responseJson({ success: true, message: 'Đã xóa ấp thành công.' });
    }

    if (action === 'saveApLocationEntry') {
      var tabName = String(body.tabName || '').trim().toLowerCase();
      var ap = String(body.ap || '').trim();
      var xa = String(body.xa || '').trim();
      var huyen = String(body.huyen || '').trim();
      var tinh = String(body.tinh || 'Cần Thơ').trim() || 'Cần Thơ';
      var gpsVal = String(body.gps || '').trim();

      if (!tabName || !['ap_new', 'ap_old'].includes(tabName)) {
        return responseJson({ success: false, message: 'Loại tab ấp không hợp lệ.' });
      }
      if (!ap || !xa || !gpsVal) {
        return responseJson({ success: false, message: 'Thiếu dữ liệu ấp, xã hoặc GPS.' });
      }
      if (tabName === 'ap_old' && !huyen) {
        return responseJson({ success: false, message: 'Với ấp cũ, cần nhập huyện trước khi lưu.' });
      }

      var targetSheet = ensureSheet(ss, tabName);
      var values = targetSheet.getDataRange().getValues();
      var headers = values.length ? values[0] : [];
      if (headers.length === 0) {
        headers = (tabName === 'ap_new') ? ['ap', 'xaphuong', 'tinhtp', 'GPS'] : ['ap', 'xaphuong', 'quanhuyen', 'tinhtp', 'GPS'];
        targetSheet.appendRow(headers);
      }

      var key = '';
      if (tabName === 'ap_new') {
        key = normalizeAp(ap) + '|' + normalizeXa(xa) + '|' + normalizeTinh(tinh);
      } else {
        key = normalizeAp(ap) + '|' + normalizeXa(xa) + '|' + normalizeQuan(huyen) + '|' + normalizeTinh(tinh);
      }

      var matchedRowIndex = -1;
      var matchColumn = (tabName === 'ap_new') ? 4 : 5;

      for (var i = 1; i < values.length; i++) {
        var row = values[i] || [];
        var rowAp = String(row[0] || '').trim();
        var rowXa = String(row[1] || '').trim();
        var rowExtra = tabName === 'ap_new' ? String(row[2] || '').trim() : String(row[2] || '').trim();
        var rowTinh = String((tabName === 'ap_new' ? row[2] : row[3]) || '').trim();

        var rowKey = '';
        if (tabName === 'ap_new') {
          rowKey = normalizeAp(rowAp) + '|' + normalizeXa(rowXa) + '|' + normalizeTinh(rowTinh);
        } else {
          rowKey = normalizeAp(rowAp) + '|' + normalizeXa(rowXa) + '|' + normalizeQuan(rowExtra) + '|' + normalizeTinh(rowTinh);
        }

        if (rowKey === key) {
          matchedRowIndex = i + 1;
          break;
        }
      }

      if (matchedRowIndex !== -1) {
        targetSheet.getRange(matchedRowIndex, matchColumn).setValue(gpsVal);
        return responseJson({ success: true, message: 'Đã cập nhật GPS cho ấp đã tồn tại.' });
      }

      var newRow = (tabName === 'ap_new') ? [ap, xa, tinh, gpsVal] : [ap, xa, huyen, tinh, gpsVal];
      targetSheet.appendRow(newRow);
      return responseJson({ success: true, message: 'Đã tạo dòng ấp mới và lưu GPS thành công.' });
    }

    if (action === 'assignGpsFromApTabs') {
      var targetMonth = body.targetMonth || '';
      var sourceSheet = targetMonth ? ss.getSheetByName(targetMonth) || dataSheet : dataSheet;
      var rows = sourceSheet.getDataRange().getValues();
      if (!rows.length) return responseJson({ success: false, message: 'Không có dữ liệu để gán GPS' });

      var headers = rows[0];
      if (headers.indexOf('GPS_AP_NEW') === -1) {
        sourceSheet.getRange(1, headers.length + 1).setValue('GPS_AP_NEW');
        headers.push('GPS_AP_NEW');
      }
      if (headers.indexOf('GPS_AP_OLD') === -1) {
        sourceSheet.getRange(1, headers.length + 1).setValue('GPS_AP_OLD');
        headers.push('GPS_AP_OLD');
      }

      var idxApNewCol = headers.indexOf('WARD_HO_KHAU_AP_NEW');
      var idxApOldCol = headers.indexOf('WARD_HO_KHAU_AP_OLD');
      var idxGpsApNew = headers.indexOf('GPS_AP_NEW');
      var idxGpsApOld = headers.indexOf('GPS_AP_OLD');

      var apNewSheet = ensureSheet(ss, 'ap_new');
      var apOldSheet = ensureSheet(ss, 'ap_old');
      var newRows = apNewSheet.getDataRange().getValues();
      var oldRows = apOldSheet.getDataRange().getValues();

      var gpsNewMap = {};
      var gpsOldMap = {};

      for (var n = 1; n < newRows.length; n++) {
        var rowN = newRows[n];
        if (!rowN || !rowN[0]) continue;
        var keyN = normalizeAp(rowN[0]) + '|' + normalizeXa(rowN[1]) + '|' + normalizeTinh(rowN[2]);
        var gpsN = String(rowN[3] || '').trim();
        if (gpsN) gpsNewMap[keyN] = gpsN;
      }

      for (var o = 1; o < oldRows.length; o++) {
        var rowO = oldRows[o];
        if (!rowO || !rowO[0]) continue;
        var keyO = normalizeAp(rowO[0]) + '|' + normalizeXa(rowO[1]) + '|' + normalizeQuan(rowO[2]) + '|' + normalizeTinh(rowO[3]);
        var gpsO = String(rowO[4] || '').trim();
        if (gpsO) gpsOldMap[keyO] = gpsO;
      }

      var assignedNewCount = 0;
      var assignedOldCount = 0;

      for (var r = 1; r < rows.length; r++) {
        var row = rows[r];
        var rawNew = idxApNewCol !== -1 ? String(row[idxApNewCol] || '').trim() : '';
        var rawOld = idxApOldCol !== -1 ? String(row[idxApOldCol] || '').trim() : '';

        if (rawNew) {
          var pN = rawNew.split(',').map(function (s) {
            return String(s || '').trim();
          });
          if (pN.length >= 3) {
            var keyN = normalizeAp(pN[0]) + '|' + normalizeXa(pN[1]) + '|' + normalizeTinh(pN[pN.length - 1]);
            if (gpsNewMap[keyN]) {
              sourceSheet.getRange(r + 1, idxGpsApNew + 1).setValue(gpsNewMap[keyN]);
              assignedNewCount++;
            }
          }
        }

        if (rawOld) {
          var pO = rawOld.split(',').map(function (s) {
            return String(s || '').trim();
          });
          if (pO.length >= 4) {
            var keyO = normalizeAp(pO[0]) + '|' + normalizeXa(pO[1]) + '|' + normalizeQuan(pO[2]) + '|' + normalizeTinh(pO[pO.length - 1]);
            if (gpsOldMap[keyO]) {
              sourceSheet.getRange(r + 1, idxGpsApOld + 1).setValue(gpsOldMap[keyO]);
              assignedOldCount++;
            }
          }
        }
      }

      return responseJson({ success: true, message: 'Gán ngược GPS hoàn tất! Cập nhật ' + assignedNewCount + ' khách (New), ' + assignedOldCount + ' khách (Old).' });
    }

    if (action === 'saveDanhBa') {
      return responseJson(runDanhBaWrite(ss, body));
    }

    if (action === 'saveDanhBaBulk') {
      var dbLock = LockService.getScriptLock();
      if (!dbLock.tryLock(30000)) {
        return responseJson({ success: false, message: 'Đang có tiến trình danh bạ khác chạy. Thử lại sau ít giây.' });
      }
      try {
        return responseJson(runDanhBaBulkWrite(ss, body));
      } finally {
        dbLock.releaseLock();
      }
    }

    if (action === 'deleteDanhBa') {
      return responseJson(deleteDanhBaEntry(ss, body));
    }

    if (action === 'savePhoneCols') {
      return responseJson({ success: true, config: setPhoneColumnConfig(body) });
    }

    return responseJson({ success: false, message: 'Action not supported: ' + action });
  } catch (err) {
    return responseJson({ success: false, message: String(err && err.message ? err.message : err) });
  }
}

function getDefaultDataPayload() {
  return {
    success: true,
    data: [],
    headers: []
  };
}

// ── Danh bạ cuộc gọi (tab 'danhba') ──────────────────────────────────────
// Tab 'danhba' chứa số do người dùng nhập trên web/app; getContacts gộp số từ
// tab data (sdt, dalienhe_phone) với tab danhba để app Android chỉ cần 1 request.
var DANHBA_HEADERS = ['so_dien_thoai', 'ten', 'mo_ta', 'nguon', 'ngay_cap_nhat'];
var CONTACTS_CACHE_KEY = 'f88_contacts_book_v2';
var PHONE_COL_CONFIG_KEY = 'f88_phone_columns_v1';
var PHONE_COL_DEFAULTS = ['sdt', 'so dien thoai', 'dien thoai', 'dalienhe phone'];
var PHONE_LABELS = {
  'sdt': 'Số chính',
  'so dien thoai': 'Số chính',
  'dien thoai': 'Số chính',
  'dalienhe phone': 'Số người liên hệ',
  'phone': 'Số liên hệ'
};
var PHONE_PERSON_WORDS = {
  'nguoi than': 'Người thân', 'than nhan': 'Người thân', 'vo': 'Vợ', 'chong': 'Chồng',
  'con': 'Con', 'anh': 'Anh', 'chi': 'Chị', 'em': 'Em', 'ba': 'Bố', 'bo': 'Bố',
  'me': 'Mẹ', 'ma': 'Mẹ', 'cha': 'Bố', 'ay': 'Ông/Bà', 'hong': 'Hàng xóm',
  'co quan': 'Cơ quan', 'cq': 'Cơ quan', 'nha': 'Nhà', 'khac': 'Số khác', 'phu': 'Số phụ'
};

function normalizePhoneKey(value) {
  var digits = String(value === null || value === undefined ? '' : value).replace(/\D/g, '');
  if (digits.charAt(0) === '0') digits = digits.substring(1);
  if (digits.indexOf('84') === 0 && digits.length >= 10) digits = digits.substring(2);
  return digits;
}

// ── Cột số điện thoại tuỳ biến ────────────────────────────────────────────
// Danh sách cột do người dùng nhập lưu ở Script Properties để web + app Android
// cùng tra ra một khách từ nhiều số (số vợ, số con, số người thân...).

function headerSlug(value) {
  return stripDiacritics(String(value === null || value === undefined ? '' : value))
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function getDataTabHeaders(ss) {
  var sheet = ensureSheet(ss, 'data');
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h === null || h === undefined ? '' : h).trim();
  }).filter(String);
}

function getPhoneColumnConfig() {
  var cfg = { include: [], exclude: [] };
  var raw = '';
  try { raw = PropertiesService.getScriptProperties().getProperty(PHONE_COL_CONFIG_KEY) || ''; } catch (err) {}
  if (!raw) return cfg;
  try {
    var parsed = JSON.parse(raw);
    cfg.include = (parsed && Array.isArray(parsed.include) ? parsed.include : []).map(headerSlug).filter(String);
    cfg.exclude = (parsed && Array.isArray(parsed.exclude) ? parsed.exclude : []).map(headerSlug).filter(String);
  } catch (err) {}
  return cfg;
}

function setPhoneColumnConfig(body) {
  var cfg = {
    include: (body && Array.isArray(body.include) ? body.include : []).map(headerSlug).filter(String),
    exclude: (body && Array.isArray(body.exclude) ? body.exclude : []).map(headerSlug).filter(String)
  };
  var props = PropertiesService.getScriptProperties();
  if (!cfg.include.length && !cfg.exclude.length) {
    props.deleteProperty(PHONE_COL_CONFIG_KEY);
  } else {
    props.setProperty(PHONE_COL_CONFIG_KEY, JSON.stringify(cfg));
  }
  clearContactsCache();
  return cfg;
}

function isPhoneColumnHeader(slug, cfg) {
  if (!slug) return false;
  if (cfg.exclude.indexOf(slug) !== -1) return false;
  if (cfg.include.indexOf(slug) !== -1) return true;
  if (PHONE_COL_DEFAULTS.indexOf(slug) !== -1) return true;
  var tight = slug.replace(/ /g, '');
  return tight.indexOf('sdt') !== -1 || tight.indexOf('dienthoai') !== -1
    || tight.indexOf('phone') !== -1 || tight.indexOf('mobile') !== -1 || tight === 'didong';
}

// Chỉ nhận dãy khớp numbering VN: di động 10 số (0x), 11 số cũ (01x), cố định 02x.
// GPS/số nhà toàn chữ số (vd 106.701234) vì vậy không lọt vào danh bạ.
function toVnPhoneKey(digits) {
  var d = String(digits === null || digits === undefined ? '' : digits).replace(/\D/g, '');
  if (d.length < 9 || d.length > 13) return '';
  var key = normalizePhoneKey(d);
  if (/^[35789]\d{8}$/.test(key)) return key;
  if (/^1[2689]\d{8}$/.test(key)) return key;
  if (/^2[2-9]\d{8}$/.test(key)) return key;
  return '';
}

// Một ô có thể ghi nhiều số (ngăn bằng , ; / xuống dòng) hoặc một số có khoảng trắng.
function parsePhoneTokens(raw) {
  var text = String(raw === null || raw === undefined ? '' : raw).trim();
  if (!text) return [];
  var candidates = [{ raw: text, digits: text.replace(/\D/g, '') }];
  var parts = text.split(/[,;\/\n]/);
  for (var p = 0; p < parts.length; p++) {
    var part = String(parts[p] || '').trim();
    if (!part) continue;
    candidates.push({ raw: part, digits: part.replace(/\D/g, '') });
  }
  var out = [];
  var seen = {};
  for (var i = 0; i < candidates.length; i++) {
    var key = toVnPhoneKey(candidates[i].digits);
    if (!key || seen[key]) continue;
    seen[key] = true;
    out.push({ raw: candidates[i].raw, key: key });
  }
  return out;
}

function phoneColumnLabel(slug) {
  if (PHONE_LABELS[slug]) return PHONE_LABELS[slug];
  var who = slug
    .replace(/sdt|so dien thoai|dien thoai|phone|mobile|di dong|number|so /g, ' ')
    .replace(/\s+/g, ' ').trim();
  if (!who) return 'Số khách';
  var keys = Object.keys(PHONE_PERSON_WORDS);
  for (var i = 0; i < keys.length; i++) {
    if (who === keys[i] || who.indexOf(keys[i]) !== -1) return 'Số ' + PHONE_PERSON_WORDS[keys[i]];
  }
  return 'Số ' + who;
}

function ensureDanhBaSheet(ss) {
  var sheet = ensureSheet(ss, 'danhba');
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, DANHBA_HEADERS.length).setValues([DANHBA_HEADERS]);
    sheet.getRange(1, 1, 1, DANHBA_HEADERS.length).setFontWeight('bold');
    return sheet;
  }
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeText);
  var lower = headers.map(function (h) { return String(h).toLowerCase(); });
  var changed = false;
  DANHBA_HEADERS.forEach(function (header) {
    if (lower.indexOf(header.toLowerCase()) !== -1) return;
    headers.push(header);
    lower.push(header.toLowerCase());
    changed = true;
  });
  if (changed) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

function getDanhBaColumnMap(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(normalizeText);
  var map = {};
  headers.forEach(function (h, i) {
    var key = String(h).toLowerCase();
    if (key && map[key] === undefined) map[key] = i + 1;
  });
  return map;
}

function getDanhBaRows(ss) {
  var sheet = ensureDanhBaSheet(ss);
  var values = sheet.getDataRange().getValues();
  if (!values || values.length <= 1) return [];
  var headers = values[0].map(normalizeText);
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = {};
    var filled = false;
    for (var c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      var raw = values[r][c];
      var val = raw instanceof Date
        ? Utilities.formatDate(raw, Session.getScriptTimeZone(), 'dd/MM/yyyy')
        : String(raw === null || raw === undefined ? '' : raw).trim();
      row[headers[c]] = val;
      if (val !== '') filled = true;
    }
    if (!filled) continue;
    row.rowIndex = r + 1;
    row.phone_key = normalizePhoneKey(row.so_dien_thoai);
    rows.push(row);
  }
  return rows;
}

function writeDanhBaEntry(sheet, colMap, entry, rowIndex) {
  var target = rowIndex || (sheet.getLastRow() + 1);
  var values = {
    so_dien_thoai: String(entry.so_dien_thoai === null || entry.so_dien_thoai === undefined ? '' : entry.so_dien_thoai).trim(),
    ten: String(entry.ten === null || entry.ten === undefined ? '' : entry.ten).trim(),
    mo_ta: String(entry.mo_ta === null || entry.mo_ta === undefined ? '' : entry.mo_ta).trim(),
    nguon: String(entry.nguon === null || entry.nguon === undefined ? '' : entry.nguon).trim() || 'web',
    ngay_cap_nhat: Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd/MM/yyyy HH:mm')
  };
  Object.keys(values).forEach(function (header) {
    var col = colMap[header];
    if (col) sheet.getRange(target, col).setValue(values[header]);
  });
  return target;
}

function runDanhBaWrite(ss, body) {
  var key = normalizePhoneKey(body.so_dien_thoai);
  if (!key) return { success: false, message: 'Số điện thoại không hợp lệ.' };
  if (!String(body.ten || '').trim()) return { success: false, message: 'Cần nhập tên cho số ' + body.so_dien_thoai + '.' };
  var sheet = ensureDanhBaSheet(ss);
  var colMap = getDanhBaColumnMap(sheet);
  var rows = getDanhBaRows(ss);
  var existing = null;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].phone_key === key) { existing = rows[i]; break; }
  }
  var rowIndex = writeDanhBaEntry(sheet, colMap, body, existing ? existing.rowIndex : 0);
  clearContactsCache();
  return { success: true, rowIndex: rowIndex, created: !existing, phone_key: key };
}

function runDanhBaBulkWrite(ss, body) {
  var items = body && Array.isArray(body.items) ? body.items : [];
  if (!items.length) return { success: false, message: 'Danh sách số cần lưu đang trống.' };
  var sheet = ensureDanhBaSheet(ss);
  var colMap = getDanhBaColumnMap(sheet);
  var byKey = {};
  getDanhBaRows(ss).forEach(function (r) { if (r.phone_key && !byKey[r.phone_key]) byKey[r.phone_key] = r; });
  var created = 0;
  var updated = 0;
  var skipped = 0;
  items.forEach(function (item) {
    var key = normalizePhoneKey(item && item.so_dien_thoai);
    var name = String((item && item.ten) || '').trim();
    if (!key || key.length < 8 || !name) { skipped += 1; return; }
    var existing = byKey[key];
    var rowIndex = writeDanhBaEntry(sheet, colMap, {
      so_dien_thoai: item.so_dien_thoai,
      ten: name,
      mo_ta: item.mo_ta,
      nguon: item.nguon || 'import_data'
    }, existing ? existing.rowIndex : 0);
    if (existing) { updated += 1; } else { created += 1; byKey[key] = { rowIndex: rowIndex, phone_key: key }; }
  });
  clearContactsCache();
  return { success: true, created: created, updated: updated, skipped: skipped, total: items.length };
}

function deleteDanhBaEntry(ss, body) {
  var sheet = ensureDanhBaSheet(ss);
  var rowIndex = Number(body.rowIndex || 0);
  if (!rowIndex) {
    var key = normalizePhoneKey(body.so_dien_thoai);
    if (!key) return { success: false, message: 'Thiếu số điện thoại hoặc dòng cần xóa.' };
    var rows = getDanhBaRows(ss);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].phone_key === key) { rowIndex = rows[i].rowIndex; break; }
    }
  }
  if (!rowIndex) return { success: false, message: 'Không tìm thấy số này trong tab danhba.' };
  sheet.deleteRow(rowIndex);
  clearContactsCache();
  return { success: true, rowIndex: rowIndex };
}

function clearContactsCache() {
  try { CacheService.getScriptCache().remove(CONTACTS_CACHE_KEY); } catch (err) {}
}

function collectDataTabPhones(rows, cfg) {
  var map = {};
  var order = [];
  var usedColumns = {};
  var config = cfg || { include: [], exclude: [] };
  (rows || []).forEach(function (row) {
    var low = {};
    Object.keys(row).forEach(function (k) {
      var key = String(k).toLowerCase();
      var val = row[k];
      if (val === null || val === undefined) return;
      val = String(val).trim();
      if (val === '' || low[key] !== undefined) return;
      low[key] = val;
    });
    var name = low['ten_khach_hang'] || low['ten'] || '';
    if (!name) return;
    var notes = [];
    if (low['so_hd']) notes.push(/^HD/i.test(low['so_hd']) ? low['so_hd'] : 'HĐ ' + low['so_hd']);
    if (low['du_no_goc']) notes.push('Nợ ' + low['du_no_goc']);
    if (low['note_case']) notes.push(low['note_case']);
    var so_hd = low['so_hd'] || '';

    Object.keys(row).forEach(function (header) {
      var slug = headerSlug(header);
      if (!isPhoneColumnHeader(slug, config)) return;
      var tokens = parsePhoneTokens(row[header]);
      if (!tokens.length) return;
      usedColumns[header] = (usedColumns[header] || 0) + tokens.length;
      var label = phoneColumnLabel(slug);
      tokens.forEach(function (token) {
        var existing = map[token.key];
        if (existing) {
          // Số người thân dùng chung cho nhiều hợp đồng: giữ khách chính, ghi thêm khách phụ.
          if (existing.ten !== name && (existing.also || []).length < 2 && !isAlsoExisting(existing, name)) {
            existing.also = existing.also || [];
            existing.also.push({ ten: name, so_hd: so_hd, du_no_goc: low['du_no_goc'] || '' });
          }
          return;
        }
        map[token.key] = {
          so_dien_thoai: token.raw,
          phone_key: token.key,
          ten: name,
          mo_ta: notes.join(' • '),
          nhan: label,
          also: [],
          so_hd: so_hd,
          cif: low['cif_code'] || '',
          du_no_goc: low['du_no_goc'] || '',
          note_case: low['note_case'] || '',
          bucket: low['bucket_hien_tai'] || low['bucket_goc'] || '',
          tu: 'data'
        };
        order.push(token.key);
      });
    });
  });
  return { map: map, order: order, usedColumns: usedColumns };
}

function isAlsoExisting(contact, name) {
  var also = contact.also || [];
  for (var i = 0; i < also.length; i++) {
    if (also[i] && also[i].ten === name) return true;
  }
  return false;
}

function buildContactBook(ss) {
  var cached = null;
  try { cached = CacheService.getScriptCache().get(CONTACTS_CACHE_KEY); } catch (err) {}
  if (cached) {
    try { return JSON.parse(cached); } catch (err) {}
  }
  var dataResult = getSheetRowsAsObjects(ensureSheet(ss, 'data'));
  var phoneCfg = getPhoneColumnConfig();
  var book = collectDataTabPhones(dataResult.rows, phoneCfg);
  var map = book.map;
  var order = book.order;
  getDanhBaRows(ss).forEach(function (r) {
    var key = r.phone_key || normalizePhoneKey(r.so_dien_thoai);
    if (!key) return;
    var base = map[key] || {};
    map[key] = {
      so_dien_thoai: r.so_dien_thoai || base.so_dien_thoai || '',
      phone_key: key,
      ten: r.ten || base.ten || '',
      mo_ta: r.mo_ta || base.mo_ta || '',
      nhan: base.nhan || 'Số đã lưu',
      so_hd: base.so_hd || '',
      cif: base.cif || '',
      du_no_goc: base.du_no_goc || '',
      note_case: base.note_case || '',
      bucket: base.bucket || '',
      also: base.also || [],
      tu: 'danhba',
      nguon: r.nguon || 'web',
      ngay_cap_nhat: r.ngay_cap_nhat || ''
    };
    if (order.indexOf(key) === -1) order.push(key);
  });
  var contacts = order.map(function (k) { return map[k]; }).filter(function (c) { return c.ten && c.phone_key; });
  var usedColumns = Object.keys(book.usedColumns || {}).map(function (h) {
    return { header: h, count: book.usedColumns[h] };
  }).sort(function (a, b) { return b.count - a.count; });
  var payload = {
    success: true,
    count: contacts.length,
    dataRows: (dataResult.rows || []).length,
    updatedAt: new Date().toISOString(),
    phoneColumns: { defaults: PHONE_COL_DEFAULTS, include: phoneCfg.include, exclude: phoneCfg.exclude, used: usedColumns },
    contacts: contacts
  };
  var text = JSON.stringify(payload);
  if (text.length < 90000) {
    try { CacheService.getScriptCache().put(CONTACTS_CACHE_KEY, text, 21600); } catch (err) {}
  }
  return payload;
}
