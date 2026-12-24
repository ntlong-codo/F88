(function () {
  var CACHE_PREFIX = 'f88_priority_cache_';
  var CACHE_TTL_MS = 5 * 60 * 1000;
  var MONEY_TARGET_PREFIX = 'f88_priority_money_target_';

  var priorityState = {
    months: [],
    selectedMonth: '',
    allData: [],
    loading: false,
    monthlyTotals: {},
    paymentPeriodsData: null,
    currentPage: 1,
    pageSize: 20,
    lastListSignature: '',
    expandedRowIndex: null,
    pendingPriorityResort: false,
    caseMode: false,
    caseMinScore: 0
  };

  var sourceState = {
    previousKey: '',
    previousRows: null,
    loading: false
  };

  var KPI_CONFIG_KEY = 'f88_kpi_config_v1';
  var DEFAULT_KPI_CONFIG = { monthlyTarget: 90000000, riskAverage3m: 60000000 };

  var TIM_NHA_SCORES = {
    'Chưa tìm': 0,
    'Bỏ địa phương': 1,
    'Đã tới Ấp': 2,
    'Có người biết': 3,
    'Gặp người thân': 4,
    'Gặp khách hàng': 5
  };
  var HD_SCORES = {
    'Ăn Giựt': 0,
    'Mất khả năng TT': 1,
    'Không liên lạc được/Né tránh': 1,
    'Đang kẹt tiền': 2,
    'Có khả năng': 3,
    'Hẹn Thanh Toán': 4,
    'Nhiều khả năng(Hẹn)': 5
  };
  var DO_KHO_SCORES = {
    'Bạo lực': 0,
    'Không hợp tác': 1,
    'Khó Tính': 2,
    'Trung lập': 3,
    'Dễ làm việc': 4
  };

  function normalizeMonthKey(value) {
    var text = String(value || '').trim();
    if (!text) return '';
    var lower = text.toLowerCase();
    if (lower === 'all' || lower.indexOf('f88_sheet_cache_') === 0 || lower.indexOf('cache') !== -1) return '';
    var noSpace = text.replace(/tháng/gi, '').replace(/\s+/g, '');
    var m = noSpace.match(/(\d{1,2})[\/\-.](\d{4})/);
    if (m) return pad2(m[1]) + m[2];
    m = noSpace.match(/(\d{4})[\/\-.](\d{1,2})/);
    if (m) return pad2(m[2]) + m[1];
    m = noSpace.match(/(\d{1,2})(\d{4})/);
    if (m) return pad2(m[1]) + m[2];
    return noSpace;
  }

  function pad2(value) {
    var n = String(value || '');
    return n.length < 2 ? '0' + n : n;
  }

  function formatMonthLabel(monthKey) {
    var key = normalizeMonthKey(monthKey || '');
    var m = key.match(/^(\d{2})(\d{4})$/);
    if (!m) return key || 'Tất cả';
    return 'Tháng ' + Number(m[1]) + '/' + m[2];
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(message, type) {
    var container = document.getElementById('toast-container');
    if (!container) return;
    var toast = document.createElement('div');
    toast.className = 'toast align-items-center text-white bg-' + (type || 'primary') + ' border-0 show';
    toast.setAttribute('role', 'alert');
    toast.innerHTML = '<div class="d-flex"><div class="toast-body">' + escapeHtml(message) +
      '</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div>';
    container.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 2600);
  }
  window.showToast = showToast;

  function getField(customer, names) {
    if (!customer) return '';
    for (var i = 0; i < names.length; i++) {
      var key = names[i];
      if (Object.prototype.hasOwnProperty.call(customer, key)) {
        var val = customer[key];
        if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim();
      }
    }
    var lowerMap = {};
    Object.keys(customer).forEach(function (k) { lowerMap[String(k).toLowerCase()] = customer[k]; });
    for (var j = 0; j < names.length; j++) {
      var v = lowerMap[String(names[j]).toLowerCase()];
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    return '';
  }

  function parseMoney(value) {
    if (value === undefined || value === null) return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    var digits = String(value).replace(/[^\d-]/g, '');
    var num = Number(digits);
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function formatMoney(value) {
    return Math.round(Number(value) || 0).toLocaleString('vi-VN') + ' đ';
  }

  function getKpiConfig() {
    try {
      var raw = localStorage.getItem(KPI_CONFIG_KEY);
      var parsed = raw ? JSON.parse(raw) : null;
      var monthlyTarget = parseMoney(parsed && parsed.monthlyTarget);
      var riskAverage3m = parseMoney(parsed && parsed.riskAverage3m);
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
        monthlyTarget: parseMoney(config.monthlyTarget) || DEFAULT_KPI_CONFIG.monthlyTarget,
        riskAverage3m: parseMoney(config.riskAverage3m) || DEFAULT_KPI_CONFIG.riskAverage3m
      }));
    } catch (error) {
      console.warn('Không lưu được cài đặt KPI:', error);
    }
  }

  function fillPriorityKpiConfigInputs() {
    var config = getKpiConfig();
    var targetInput = document.getElementById('priorityKpiMonthlyTargetInput');
    var riskInput = document.getElementById('priorityKpiRiskAverageInput');
    if (targetInput && document.activeElement !== targetInput) targetInput.value = String(config.monthlyTarget);
    if (riskInput && document.activeElement !== riskInput) riskInput.value = String(config.riskAverage3m);
  }

  function togglePriorityKpiConfig() {
    var box = document.getElementById('priorityKpiConfigBox');
    if (!box) return;
    var willShow = box.classList.contains('d-none');
    box.classList.toggle('d-none', !willShow);
    if (willShow) fillPriorityKpiConfigInputs();
  }

  function savePriorityKpiSettings() {
    var targetInput = document.getElementById('priorityKpiMonthlyTargetInput');
    var riskInput = document.getElementById('priorityKpiRiskAverageInput');
    writeKpiConfig({
      monthlyTarget: targetInput ? parseMoney(targetInput.value) : DEFAULT_KPI_CONFIG.monthlyTarget,
      riskAverage3m: riskInput ? parseMoney(riskInput.value) : DEFAULT_KPI_CONFIG.riskAverage3m
    });
    fillPriorityKpiConfigInputs();
    var moneyInput = document.getElementById('priorityMoneyTarget');
    if (moneyInput && !loadMoneyTarget(priorityState.selectedMonth)) {
      moneyInput.value = String(getKpiConfig().monthlyTarget);
    }
    renderMoneyKpi();
    showToast('Đã lưu cài đặt KPI.', 'success');
  }

  function resetPriorityKpiSettings() {
    writeKpiConfig(DEFAULT_KPI_CONFIG);
    fillPriorityKpiConfigInputs();
    renderMoneyKpi();
    showToast('Đã đặt lại KPI mặc định: 90.000.000 đ / 60.000.000 đ.', 'info');
  }

  function getCustomerOverdueDays(customer) {
    var raw = getField(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han']);
    var num = Number(String(raw == null ? '' : raw).replace(/[^\d.-]/g, ''));
    return Number.isFinite(num) && num > 0 ? num : 0;
  }

  function getCustomerKpiWeight(customer) {
    return getCustomerOverdueDays(customer) > 1200 ? 2 : 1;
  }

  function getCustomerPaidPeriods(customer) {
    var raw = getField(customer, ['So_ky_da_dong', 'So_ky_thanh_toan', 'paid_periods']);
    if (raw === '' || raw === undefined) return null;
    var num = Number(String(raw).replace(/[^\d.-]/g, ''));
    return Number.isFinite(num) ? Math.max(0, Math.floor(num)) : null;
  }

  function getCustomerPaymentInsight(customer) {
    var debtRaw = getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc']);
    var recoveryRaw = getField(customer, [
      'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
    ]);
    var hasDebtData = String(debtRaw == null ? '' : debtRaw).trim() !== '';
    var hasRecoveryData = String(recoveryRaw == null ? '' : recoveryRaw).trim() !== '';
    var debt = hasDebtData ? parseMoney(debtRaw) : 0;
    var profile = getProfileInfo(customer);
    var totalRecovery = hasRecoveryData ? parseMoney(recoveryRaw) : 0;
    var original = hasDebtData && hasRecoveryData ? debt + totalRecovery : 0;
    var recoveryRatio = original > 0 ? totalRecovery / original : null;
    var paidPeriods = getCustomerPaidPeriods(customer);
    var isLowPriority = paidPeriods !== null && paidPeriods <= 2;
    var canPredict = hasDebtData && hasRecoveryData && debt > 0;
    var intentKey = 'unknown';
    var intentLabel = '';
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
    return {
      debt: debt,
      hasDebtData: hasDebtData,
      hasRecoveryData: hasRecoveryData,
      totalRecovery: totalRecovery,
      original: original,
      recoveryRatio: recoveryRatio,
      paidPeriods: paidPeriods,
      isLowPriority: isLowPriority,
      intentKey: intentKey,
      intentLabel: intentLabel
    };
  }

  function getCustomerStatusAssessment(customer) {
    var overdueDays = getCustomerOverdueDays(customer);
    var profile = getProfileInfo(customer);
    var bucket = profile.bucket || '';
    var timeBand = 'Chưa rõ quá hạn';
    if (overdueDays > 0) {
      if (overdueDays <= 120) timeBand = '≤120 ngày';
      else if (overdueDays <= 150) timeBand = '121–150 ngày';
      else if (overdueDays <= 365) timeBand = '151–365 ngày';
      else if (overdueDays <= 1200) timeBand = '366–1200 ngày';
      else timeBand = '>1200 ngày (x2 KPI)';
    }
    var longContract = overdueDays > 1200;
    var bucketBand = '';
    if (bucket) {
      var b = bucket.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (b === 'B5') bucketBand = 'B5 – rủi ro rất cao';
      else if (b === 'B4') bucketBand = 'B4 – rủi ro cao';
      else if (b === 'B3') bucketBand = 'B3 – cần theo dõi';
      else bucketBand = bucket;
    }
    return { overdueDays: overdueDays, timeBand: timeBand, longContract: longContract, bucket: bucket, bucketBand: bucketBand, kpiWeight: longContract ? 2 : 1 };
  }

  function applyPaymentPeriodsToRows(rows, periodsData) {
    if (!Array.isArray(rows) || !rows.length || !periodsData) return;
    var byContract = periodsData.byContract || {};
    var byCif = periodsData.byCif || {};
    var byName = periodsData.byName || {};
    rows.forEach(function (customer) {
      delete customer.So_ky_da_dong;
      var contract = String(getField(customer, ['so_hd', 'sohd']) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      var cif = String(getField(customer, ['CIF_CODE', 'CIF', 'Ma_CIF']) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      var name = String(getField(customer, ['Ten_khach_hang']) || '').trim().toLowerCase().replace(/\s+/g, ' ');
      var count = null;
      if (contract && byContract[contract] !== undefined) count = byContract[contract];
      else if (cif && byCif[cif] !== undefined) count = byCif[cif];
      else if (name && byName[name] !== undefined) count = byName[name];
      // Thiếu dữ liệu kỳ đã đóng thì bỏ qua quy tắc ưu tiên đó, không mặc định 0.
      if (count !== null) customer.So_ky_da_dong = count;
    });
  }

  function getCustomerMonthlyCheckCount(customer) {
    var raw = getField(customer, ['So_lan_check', 'solancheck']);
    var count = Math.max(0, Math.floor(Number(raw) || 0));
    if (count === 0) {
      var gps = getField(customer, ['Check_GPS']);
      var ao = getField(customer, ['Check_Ao']);
      if (gps || ao) count = 1;
    }
    return count;
  }

  function computeTargetStats(rows) {
    var list = Array.isArray(rows) ? rows : [];
    var totalCustomers = list.length;
    var checkedCustomers = 0;
    var totalChecks = 0;
    list.forEach(function (customer) {
      var count = getCustomerMonthlyCheckCount(customer);
      if (count > 0) checkedCustomers += 1;
      totalChecks += Math.min(count, 2);
    });
    var coverageTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 0.95) : 0;
    var spinTarget = totalCustomers > 0 ? Math.ceil(totalCustomers * 1.5) : 0;
    var coverageProgressPercent = coverageTarget > 0 ? Math.min(100, (checkedCustomers / coverageTarget) * 100) : 0;
    var spinProgressPercent = spinTarget > 0 ? Math.min(100, (totalChecks / spinTarget) * 100) : 0;
    return {
      totalCustomers: totalCustomers,
      checkedCustomers: checkedCustomers,
      totalChecks: totalChecks,
      coverageTarget: coverageTarget,
      coverageNeeded: Math.max(0, coverageTarget - checkedCustomers),
      coveragePercent: totalCustomers > 0 ? (checkedCustomers / totalCustomers) * 100 : 0,
      coverageProgressPercent: coverageProgressPercent,
      spinTarget: spinTarget,
      spinNeeded: Math.max(0, spinTarget - totalChecks),
      spinPercent: spinTarget > 0 ? (totalChecks / spinTarget) * 100 : 0,
      spinProgressPercent: spinProgressPercent,
      totalPercent: coverageProgressPercent * 0.5 + spinProgressPercent * 0.5
    };
  }

  function dateOnly(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function getDaysRemainingInMonth(monthKey) {
    var normalized = normalizeMonthKey(monthKey || '');
    var m = normalized.match(/^(\d{2})(\d{4})$/);
    if (!m) return null;
    var month = Number(m[1]);
    var year = Number(m[2]);
    if (!month || month < 1 || month > 12) return null;
    var today = dateOnly(new Date());
    var monthStart = new Date(year, month - 1, 1);
    var monthEnd = new Date(year, month, 0);
    if (today > monthEnd) return 0;
    var startDay = today < monthStart ? monthStart : today;
    return Math.round((dateOnly(monthEnd) - dateOnly(startDay)) / 86400000) + 1;
  }

  function formatPerDayAverage(value) {
    if (!Number.isFinite(value) || value <= 0) return '0';
    if (value >= 10) return String(Math.ceil(value));
    return String(Math.ceil(value * 10) / 10);
  }

  var COVERAGE_PRIORITY_DEADLINE_DAY = 20;

  function getCoveragePhaseInfo(monthKey) {
    var normalized = normalizeMonthKey(monthKey || '');
    var match = normalized.match(/^(\d{2})(\d{4})$/);
    if (!match) return { beforeDeadline: false, deadlineDaysLeft: 0, phaseText: '' };
    var month = Number(match[1]);
    var year = Number(match[2]);
    if (!month || month < 1 || month > 12) return { beforeDeadline: false, deadlineDaysLeft: 0, phaseText: '' };
    var today = dateOnly(new Date());
    var monthStart = new Date(year, month - 1, 1);
    var monthEnd = new Date(year, month, 0);
    var deadlineLabel = String(COVERAGE_PRIORITY_DEADLINE_DAY).padStart(2, '0') + '/' + String(month).padStart(2, '0');
    if (today > monthEnd) return { beforeDeadline: false, deadlineDaysLeft: 0, phaseText: 'Đã qua tháng' };
    if (today < monthStart) {
      return { beforeDeadline: true, deadlineDaysLeft: COVERAGE_PRIORITY_DEADLINE_DAY, phaseText: 'Ưu tiên độ phủ trước ngày ' + deadlineLabel };
    }
    if (today.getDate() < COVERAGE_PRIORITY_DEADLINE_DAY) {
      var deadlineDate = new Date(year, month - 1, COVERAGE_PRIORITY_DEADLINE_DAY);
      var daysLeftToDeadline = Math.round((dateOnly(deadlineDate) - today) / 86400000) + 1;
      return {
        beforeDeadline: true,
        deadlineDaysLeft: daysLeftToDeadline,
        phaseText: 'Ưu tiên độ phủ trước ngày ' + deadlineLabel + ' (còn ' + daysLeftToDeadline + ' ngày)'
      };
    }
    return { beforeDeadline: false, deadlineDaysLeft: 0, phaseText: 'Độ phủ + Spin về đích cuối tháng' };
  }

  function parseSheetDateValue(value) {
    var raw = String(value || '').trim();
    if (!raw) return null;
    var dmy = raw.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    var ymd = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (ymd) return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
    if (/^\d{5}(\.\d+)?$/.test(raw)) {
      var serial = Number(raw);
      if (serial >= 20000 && serial <= 80000) {
        return new Date(Math.round((serial - 25569) * 86400000));
      }
    }
    var parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function getProfileInfo(customer) {
    var noteCase = String(getField(customer, ['Note_case', 'Note case', 'Ghi_chu_case']) || '').trim();
    var bucketOriginal = String(getField(customer, ['Bucket_goc', 'Bucket_phan_bo', 'Bucket']) || '').trim();
    var bucket = String(getField(customer, ['Bucket_hien_tai', 'Bucket_phan_bo (2)']) || bucketOriginal || '').trim();
    var nguon = String(getField(customer, ['Nguon', 'Nguồn']) || '').trim();
    var product = String(getField(customer, ['san_pham', 'Sản phẩm']) || '').trim();
    var cif = String(getField(customer, ['CIF_CODE', 'CIF', 'Ma_CIF', 'Mã CIF']) || '').trim();
    var province = String(getField(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']) || '').trim();
    var region = String(getField(customer, ['REGION_TAM_TRU', 'Vung_Tam_Tru']) || '').trim();
    var totalRecovery = parseMoney(getField(customer, [
      'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
    ]));
    var lastPaymentDate = parseSheetDateValue(getField(customer, ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối']));
    var lyDoKho = String(getField(customer, ['Ly_do_kho', 'Lý do khó', 'LyDoKho', 'Loai_kho']) || '').trim();
    var provinceTamTru = String(getField(customer, ['PROVINCE_TAM_TRU', 'Tinh_Tam_Tru']) || '').trim();
    var provinceHoKhau = String(getField(customer, ['PROVINCE_HO_KHAU', 'Tinh_Ho_Khau', 'TinhThuongTru']) || '').trim();
    var provinceShop = String(getField(customer, ['PROVINCE_SHOP', 'Tinh_Shop']) || '').trim();
    var xeStatus = normalizeVehicleStatus(getField(customer, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe', 'Trang_thai_xe']));
    return {
      noteCase: noteCase,
      bucket: bucket,
      bucketOriginal: bucketOriginal,
      nguon: nguon,
      product: product,
      cif: cif,
      province: provinceTamTru,
      provinceTamTru: provinceTamTru,
      provinceHoKhau: provinceHoKhau,
      provinceShop: provinceShop,
      xeStatus: xeStatus,
      region: region,
      totalRecovery: totalRecovery,
      lastPaymentDate: lastPaymentDate,
      lyDoKho: lyDoKho
    };
  }

  function normalizeVehicleStatus(value) {
    var v = String(value == null ? '' : value).trim();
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

  function normalizePlaceText(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  }

  function getLocationPriority(customer) {
    var profile = getProfileInfo(customer);
    var pTam = normalizePlaceText(profile.provinceTamTru);
    var pHo = normalizePlaceText(profile.provinceHoKhau);
    var pShop = normalizePlaceText(profile.provinceShop);
    var sameProvince = !!(pShop && (pTam === pShop || pHo === pShop));
    var sameTamTru = false;
    var wardTam = normalizePlaceText(getField(customer, ['WARD_TAM_TRU']));
    var wardHo = normalizePlaceText(getField(customer, ['WARD_HO_KHAU']));
    if (wardTam && wardHo && wardTam === wardHo) sameTamTru = true;
    else if (pTam && pHo) sameTamTru = pTam === pHo;
    return { sameProvince: sameProvince, sameTamTru: sameTamTru };
  }

  function getInteractionBonus(customer) {
    var profile = getProfileInfo(customer);
    var timNha = String(getField(customer, ['Trang_thai_tim_nha']) || '').trim();
    var hd = String(getField(customer, ['Trang_thai_hd']) || '').trim();
    var doKho = String(getField(customer, ['Muc_do_kho']) || '').trim();
    var hasAbility = ['Có khả năng', 'Hẹn Thanh Toán', 'Nhiều khả năng(Hẹn)'].indexOf(hd) !== -1;
    var cooperative = ['Dễ làm việc', 'Trung lập'].indexOf(doKho) !== -1;
    var loc = getLocationPriority(customer);
    var bonus = 0;
    var tags = [];
    if (loc.sameProvince) {
      bonus += 6;
      tags.push({ text: '🏠 Cùng tỉnh với shop', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });
    }
    if (loc.sameTamTru) {
      bonus += 4;
      tags.push({ text: '🏠 Tạm trú = thường trú', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });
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
    return Object.assign({ bonus: bonus, tags: tags, hasAbility: hasAbility, cooperative: cooperative }, loc);
  }

  function isSameDay(a, b) {
    return a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function getCustomerStatusInfo(customer) {
    var timNha = getField(customer, ['Trang_thai_tim_nha']);
    var hd = getField(customer, ['Trang_thai_hd']);
    var doKho = getField(customer, ['Muc_do_kho']);
    var timNhaScore = TIM_NHA_SCORES.hasOwnProperty(timNha) ? TIM_NHA_SCORES[timNha] : 0;
    var hdScore = HD_SCORES.hasOwnProperty(hd) ? HD_SCORES[hd] : 0;
    var doKhoScore = DO_KHO_SCORES.hasOwnProperty(doKho) ? DO_KHO_SCORES[doKho] : 0;
    var isClassified = [timNha, hd, doKho].some(function (value) {
      return value && value !== 'Chưa tìm' && value !== 'Chưa biết';
    });
    return {
      timNha: timNha,
      hd: hd,
      doKho: doKho,
      timNhaScore: timNhaScore,
      hdScore: hdScore,
      doKhoScore: doKhoScore,
      isClassified: isClassified,
      isSettled: hd === 'Đã tất toán'
    };
  }

  function evaluatePriority(customer, targetStats) {
    var info = getCustomerStatusInfo(customer);
    var checkCount = getCustomerMonthlyCheckCount(customer);
    var today = dateOnly(new Date());
    var appointment = parseSheetDateValue(getField(customer, ['Ngay_hen', 'NgayHen']));
    var planDate = parseSheetDateValue(getField(customer, ['kehoachngay', 'KehoachNgay']));
    var checkDate = parseSheetDateValue(getField(customer, ['Check_Time']));

    var dueBoost = 0;
    var appointmentTodayOrOverdue = false;
    if (appointment) {
      var diffDays = Math.round((dateOnly(appointment) - today) / 86400000);
      if (diffDays <= 0) {
        dueBoost += 25;
        appointmentTodayOrOverdue = true;
      } else if (diffDays <= 3) {
        dueBoost += 12;
      }
    }
    var planToday = !!(planDate && isSameDay(dateOnly(planDate), today));
    if (planToday) dueBoost += 15;
    var checkedToday = !!(checkDate && isSameDay(dateOnly(checkDate), today));
    if (checkedToday && !appointmentTodayOrOverdue && !planToday) dueBoost -= 10;

    var coverageBoost = 0;
    var phase = getCoveragePhaseInfo(window.appState ? window.appState.selectedMonth : (priorityState.selectedMonth || ''));
    if (targetStats && targetStats.coverageNeeded > 0 && checkCount === 0) {
      coverageBoost += phase.beforeDeadline ? 12 : 6;
    }
    if (targetStats && targetStats.spinNeeded > 0 && checkCount > 0 && checkCount < 2) coverageBoost += 2;

    var profile = getProfileInfo(customer);
    var profileBoost = 0;
    if (profile.noteCase === 'Paid/ptp tháng trước') profileBoost += 10;
    else if (profile.noteCase === 'B3 New') profileBoost += 4;
    else if (profile.noteCase === 'Thuyên chuyển') profileBoost += 2;
    if (profile.bucket === 'B3') profileBoost += 4;
    if (profile.lyDoKho && ['Không có nhà / Địa chỉ sai', 'Tranh chấp / Pháp lý', 'Thái độ chống đối', 'Không có khả năng tài chính'].indexOf(profile.lyDoKho) !== -1) {
      profileBoost -= 2;
    }

    var insight = getCustomerPaymentInsight(customer);
    if (insight.isLowPriority) {
      if (insight.intentKey === 'bad_intent') profileBoost -= 25;
      else if (insight.intentKey === 'low_priority') profileBoost -= 15;
      else profileBoost -= 8;
    } else if (insight.intentKey === 'struggling') {
      profileBoost += 3;
    }
    var assessment = getCustomerStatusAssessment(customer);
    if (assessment.overdueDays > 0 && assessment.overdueDays <= 120) profileBoost += 2;
    else if (assessment.overdueDays > 120 && assessment.overdueDays <= 150) profileBoost += 1;
    if (assessment.bucketBand.indexOf('B4') === 0) profileBoost -= 3;
    if (assessment.bucketBand.indexOf('B5') === 0) profileBoost -= 6;

    var interaction = getInteractionBonus(customer);
    profileBoost += interaction.bonus;

    var sharedEval = (window.F88Priority && typeof window.F88Priority.evaluate === 'function')
      ? window.F88Priority.evaluate(customer, {
          coverageNeeded: targetStats ? targetStats.coverageNeeded : 0,
          spinNeeded: targetStats ? targetStats.spinNeeded : 0,
          beforeDeadline: !!phase.beforeDeadline
        })
      : null;
    var score = sharedEval
      ? sharedEval.score
      : (info.hdScore * 12 + info.timNhaScore * 8 + info.doKhoScore * 5);

    var tags = [];
    if (info.hdScore >= 4) tags.push({ text: '🔥 Sẵn sàng thu', cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    else if (info.hdScore === 3) tags.push({ text: '💰 Có khả năng', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });
    else if (info.hdScore > 0) tags.push({ text: '⏳ Cần nuôi', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' });
    else if (info.hd) tags.push({ text: '🛑 Khó thu', cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle' });

    if (info.timNhaScore <= 1) tags.push({ text: '🧭 Chưa tìm được nhà', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' });
    else if (info.timNhaScore >= 4) tags.push({ text: '📍 Đã tiếp cận', cls: 'bg-primary-subtle text-primary-emphasis border-primary-subtle' });

    if (info.doKho && info.doKhoScore <= 1) tags.push({ text: '⚠️ ' + info.doKho, cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    else if (info.doKho === 'Dễ làm việc') tags.push({ text: '😊 Dễ làm việc', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });

    if (appointmentTodayOrOverdue) tags.push({ text: '⏰ Hẹn hôm nay/quá hạn', cls: 'bg-danger text-white border-danger' });
    else if (appointment && dueBoost >= 12) tags.push({ text: '📆 Hẹn gần', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' });
    if (planToday) tags.push({ text: '📅 Kế hoạch hôm nay', cls: 'bg-info-subtle text-info-emphasis border-info-subtle' });
    if (checkCount === 0) tags.push({ text: '🔴 Chưa check', cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    else if (checkCount === 1) tags.push({ text: '🟡 Đã check 1 lần', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle' });
    else tags.push({ text: '🟢 Check ' + checkCount + ' lần', cls: 'bg-success-subtle text-success-emphasis border-success-subtle' });

    if (profile.noteCase === 'Paid/ptp tháng trước') tags.push({ text: '💳 Paid/PTP tháng trước', cls: 'bg-success text-white border-success' });
    else if (profile.noteCase === 'B3 New') tags.push({ text: '🆕 B3 New', cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    else if (profile.noteCase === 'Thuyên chuyển') tags.push({ text: '🔁 Thuyên chuyển', cls: 'bg-info-subtle text-info-emphasis border-info-subtle' });
    if (profile.bucket === 'B3') tags.push({ text: '📦 Bucket B3', cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    else if (assessment.bucketBand) tags.push({ text: '📦 ' + assessment.bucketBand, cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle' });
    if (profile.nguon) tags.push({ text: '🔖 ' + profile.nguon, cls: 'bg-light text-dark border-secondary-subtle' });
    if (profile.lyDoKho) tags.push({ text: '🚧 ' + profile.lyDoKho, cls: 'bg-danger-subtle text-danger-emphasis border-danger-subtle' });
    if (assessment.longContract) tags.push({ text: '⚡ HĐ >1200 ngày • x2 KPI', cls: 'bg-dark text-white border-dark' });
    if (insight.isLowPriority) tags.push({ text: '⬇️ Ưu tiên thấp (≤2 kỳ)', cls: 'bg-secondary text-white border-secondary' });
    if (insight.intentLabel) {
      var intentCls = 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle';
      if (insight.intentKey === 'bad_intent') intentCls = 'bg-danger text-white border-danger';
      else if (insight.intentKey === 'struggling') intentCls = 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
      else if (insight.intentKey === 'paid_off') intentCls = 'bg-success-subtle text-success-emphasis border-success-subtle';
      tags.push({ text: insight.intentLabel, cls: intentCls });
    }
    if (assessment.overdueDays > 0) tags.push({ text: '⏳ ' + assessment.timeBand, cls: 'bg-light text-dark border-secondary-subtle' });
    (interaction.tags || []).forEach(function (tag) { tags.push(tag); });

    var tier = 'tier-normal';
    var tierLevel = sharedEval ? sharedEval.tier : (score >= 75 ? 'high' : (score >= 40 ? 'medium' : 'low'));
    if (profile.xeStatus === 'Thấy xe ở nhà' || tierLevel === 'high') tier = 'tier-hot';
    else if (tierLevel === 'medium') tier = 'tier-warm';

    return {
      customer: customer,
      info: info,
      profile: profile,
      insight: insight,
      assessment: assessment,
      interaction: interaction,
      checkCount: checkCount,
      score: score,
      dueBoost: dueBoost,
      tags: tags,
      tier: tier,
      appointment: appointment
    };
  }

  // ── Điểm "tình trạng case" ─────────────────────────────────────────────
  // Chỉ chấm trên dữ liệu có sẵn của tab kỳ (Note_case, Bucket, số kỳ đã đóng,
  // tỷ lệ hoàn trả, ngày quá hạn, tiền đã thu, ngày thanh toán gần nhất, dư nợ, địa chỉ).
  // KHÔNG dùng phân loại dropdown (KHN/tìm nhà/độ khó/xe/lý do khó), KHÔNG tính lượt check,
  // hẹn hôm nay hay kế hoạch ngày — để lọc khách có khả năng đóng tiền theo hồ sơ.
  var CASE_BUCKETS = { B1: 18, B2: 14, B3: 6, B4: -8, B5: -16 };

  function evaluateCaseScore(customer) {
    var profile = getProfileInfo(customer);
    var insight = getCustomerPaymentInsight(customer);
    var parts = [];
    var score = 0;

    function add(label, value) {
      score += value;
      parts.push({ label: label, value: value });
    }

    var note = profile.noteCase;
    if (note === 'Paid/ptp tháng trước') add('💳 Paid/PTP tháng trước', 22);
    else if (note === 'B3 New') add('🆕 B3 New', 6);
    else if (note === 'Thuyên chuyển') add('🔁 Thuyên chuyển', 4);

    var bucketKey = String(profile.bucket || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (CASE_BUCKETS.hasOwnProperty(bucketKey)) add('📦 ' + bucketKey, CASE_BUCKETS[bucketKey]);

    var periods = insight.paidPeriods;
    if (periods !== null && periods !== undefined) {
      add('🧾 Đóng ' + periods + ' kỳ', periods >= 12 ? 16 : (periods >= 8 ? 12 : (periods >= 5 ? 8 : (periods >= 3 ? 3 : -12))));
    }

    if (insight.recoveryRatio !== null && insight.recoveryRatio !== undefined) {
      var r = insight.recoveryRatio;
      add('♻️ Hoàn trả ' + Math.round(r * 100) + '%', r >= 0.6 ? 14 : (r >= 0.4 ? 10 : (r >= 0.2 ? 5 : (r >= 0.1 ? 0 : -6))));
    }

    var dueRawText = String(getField(customer, ['Ngay_qua_han', 'Ngay_qua_han_Adjust', 'So_ngay_qua_han']) || '').trim();
    var dueDigits = dueRawText.replace(/[^\d.-]/g, '');
    var dueNum = Number(dueDigits);
    var overdueDays = getCustomerOverdueDays(customer);
    if (dueDigits !== '' && Number.isFinite(dueNum)) {
      add('⏳ Quá hạn ' + overdueDays + ' ngày',
        overdueDays <= 30 ? 12 : (overdueDays <= 90 ? 8 : (overdueDays <= 180 ? 3 : (overdueDays <= 365 ? -2 : (overdueDays <= 1200 ? -8 : -14)))));
    }

    var paidMonth = parseMoney(getField(customer, ['So_tien_thanh_toan', 'So_tien_thanh_toan_ky_nay']));
    if (paidMonth > 0) add('💵 Đã thu ' + formatMoney(paidMonth) + ' kỳ này', paidMonth >= 1000000 ? 14 : 10);

    if (profile.lastPaymentDate) {
      var daysSince = Math.round((dateOnly(new Date()) - dateOnly(profile.lastPaymentDate)) / 86400000);
      if (daysSince >= 0) add('🗓 Trả gần nhất ' + daysSince + ' ngày trước', daysSince <= 30 ? 10 : (daysSince <= 90 ? 6 : (daysSince <= 180 ? 2 : -4)));
    }

    if (insight.hasDebtData && insight.debt > 0) {
      var mv = insight.debt >= 20000000 ? 6 : (insight.debt >= 10000000 ? 4 : (insight.debt >= 5000000 ? 2 : (insight.debt < 1000000 ? -2 : 0)));
      if (mv !== 0) add('💰 Dư nợ ' + formatMoney(insight.debt), mv);
    }

    var loc = getLocationPriority(customer);
    if (loc.sameProvince) add('🏘 Cùng tỉnh với shop', 4);
    if (loc.sameTamTru) add('📌 Tạm trú = thường trú', 3);

    var hasCaseData = parts.length > 0;
    var tierKey = !hasCaseData ? 'unknown' : (score >= 55 ? 'very' : (score >= 35 ? 'good' : (score >= 15 ? 'watch' : 'poor')));
    var tierInfo = {
      very: { label: '🟢 Rất có khả năng đóng', cls: 'bg-success text-white border-success', css: 'tier-hot' },
      good: { label: '🟡 Có khả năng đóng', cls: 'bg-warning-subtle text-warning-emphasis border-warning-subtle', css: 'tier-warm' },
      watch: { label: '🟠 Cần nuôi – chưa rõ', cls: 'bg-info-subtle text-info-emphasis border-info-subtle', css: 'tier-normal' },
      poor: { label: '🔴 Hồ sơ khó đóng', cls: 'bg-secondary-subtle text-secondary-emphasis border-secondary-subtle', css: 'tier-cold' },
      unknown: { label: '⚪ Chưa có dữ liệu hồ sơ', cls: 'bg-light text-dark border-secondary-subtle', css: 'tier-cold' }
    }[tierKey];

    return {
      score: score,
      tierKey: tierKey,
      tierLabel: tierInfo.label,
      tierCls: tierInfo.cls,
      tierCss: tierInfo.css,
      parts: parts,
      hasData: hasCaseData,
      debt: insight.debt,
      periods: periods,
      recoveryRatio: insight.recoveryRatio,
      overdueDays: overdueDays,
      bucket: bucketKey,
      noteCase: note,
      paidMonth: paidMonth
    };
  }

  function readCache(month) {
    try {
      var raw = localStorage.getItem(CACHE_PREFIX + month);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.data)) return null;
      return parsed;
    } catch (error) {
      return null;
    }
  }

  function writeCache(month, rows) {
    try {
      localStorage.setItem(CACHE_PREFIX + month, JSON.stringify({ updatedAt: Date.now(), data: rows }));
    } catch (error) {
      console.warn('Không ghi được cache ưu tiên:', error);
    }
  }

  function setSyncNote(text) {
    var el = document.getElementById('prioritySyncNote');
    if (el) el.textContent = text;
  }

  function loadMonths() {
    return window.F88_API.fetch('getMonths').then(function (result) {
      var months = result && Array.isArray(result.months) ? result.months : [];
      priorityState.months = months;
      var select = document.getElementById('priorityMonthSelect');
      if (select) {
        select.innerHTML = '';
        months.forEach(function (month) {
          var opt = document.createElement('option');
          opt.value = month;
          opt.textContent = 'Kỳ ' + month + ' (' + formatMonthLabel(month) + ')';
          select.appendChild(opt);
        });
      }
      return months;
    });
  }

  function pickDefaultMonth(months) {
    var now = new Date();
    var currentKey = pad2(now.getMonth() + 1) + String(now.getFullYear());
    if (months.indexOf(currentKey) !== -1) return currentKey;
    return months[0] || '';
  }

  function loadPriorityData(month, options) {
    var opts = options || {};
    priorityState.selectedMonth = month;
    var select = document.getElementById('priorityMonthSelect');
    if (select && month) select.value = month;

    var badge = document.getElementById('priorityPeriodBadge');
    if (badge) badge.textContent = 'Kỳ: ' + (month ? formatMonthLabel(month) : '---');

    var cached = readCache(month);
    if (cached && Array.isArray(cached.data) && !opts.force) {
      priorityState.allData = cached.data;
      setSyncNote('Đang hiển thị dữ liệu lưu trên máy (' + new Date(cached.updatedAt).toLocaleTimeString('vi-VN') + ').');
      renderAll();
      if (Date.now() - Number(cached.updatedAt || 0) < CACHE_TTL_MS) {
        return Promise.resolve();
      }
    }

    setSyncNote('Đang tải dữ liệu từ sheet...');
    var btn = document.getElementById('priorityReloadBtn');
    if (btn) btn.disabled = true;
    return window.F88_API.fetch('getData', { month: month }).then(function (result) {
      var rows = result && Array.isArray(result.data) ? result.data : [];
      priorityState.allData = rows;
      writeCache(month, rows);
      setSyncNote('Đã tải ' + rows.length + ' khách • cập nhật ' + new Date().toLocaleTimeString('vi-VN'));
      renderAll();
    }).catch(function (error) {
      console.error(error);
      if (cached && Array.isArray(cached.data)) {
        priorityState.allData = cached.data;
        renderAll();
        setSyncNote('Mất kết nối: đang dùng dữ liệu lưu trên máy.');
      } else {
        setSyncNote('Không tải được dữ liệu: ' + (error && error.message ? error.message : 'lỗi không xác định'));
      }
      showToast('Không tải được dữ liệu ưu tiên.', 'danger');
    }).finally(function () {
      if (btn) btn.disabled = false;
    });
  }

  function renderKpiCards() {
    var stats = computeTargetStats(priorityState.allData);
    var daysLeft = getDaysRemainingInMonth(priorityState.selectedMonth);
    var setText = function (id, value) {
      var node = document.getElementById(id);
      if (node) node.textContent = value;
    };

    setText('priorityCoveragePercent', stats.totalCustomers ? (Math.round(stats.coveragePercent * 10) / 10) + '%' : '0%');
    setText('priorityCoverageCount', stats.checkedCustomers + '/' + stats.totalCustomers + ' (mục tiêu ' + stats.coverageTarget + ')');
    setText('priorityCoverageNeed', stats.coverageNeeded > 0 ? 'Cần thêm ' + stats.coverageNeeded + ' khách' : '✅ Đã đạt độ phủ');
    var covEl = document.getElementById('priorityCoverageNeed');
    if (covEl) {
      covEl.classList.toggle('text-danger', stats.coverageNeeded > 0);
      covEl.classList.toggle('text-success', stats.coverageNeeded <= 0);
    }

    setText('prioritySpinPercent', stats.spinTarget ? (Math.round((stats.totalChecks / stats.spinTarget) * 1000) / 10) + '%' : '0%');
    setText('prioritySpinCount', stats.totalChecks + '/' + stats.spinTarget);
    setText('prioritySpinNeed', stats.spinNeeded > 0 ? 'Cần thêm ' + stats.spinNeeded + ' lượt' : '✅ Đã đạt spin');
    var spinEl = document.getElementById('prioritySpinNeed');
    if (spinEl) {
      spinEl.classList.toggle('text-danger', stats.spinNeeded > 0);
      spinEl.classList.toggle('text-success', stats.spinNeeded <= 0);
    }

    var phase = getCoveragePhaseInfo(priorityState.selectedMonth);
    var coverageWeighted = stats.coverageProgressPercent * 0.5;
    var spinWeighted = stats.spinProgressPercent * 0.5;
    setText('priorityTotalPercent', (Math.round(stats.totalPercent * 10) / 10) + '%');
    setText('priorityCoverageWeighted', (Math.round(coverageWeighted * 10) / 10) + '/50%');
    setText('prioritySpinWeighted', (Math.round(spinWeighted * 10) / 10) + '/50%');
    var totalProgress = document.getElementById('priorityTotalProgress');
    if (totalProgress) {
      totalProgress.style.width = Math.min(100, Math.max(0, stats.totalPercent)) + '%';
      totalProgress.classList.toggle('bg-success', stats.totalPercent >= 100);
      totalProgress.classList.toggle('bg-warning', stats.totalPercent < 100 && stats.totalPercent >= 50);
      totalProgress.classList.toggle('bg-primary', stats.totalPercent < 50);
    }
    var phaseBadge = document.getElementById('priorityCoveragePhase');
    if (phaseBadge) {
      phaseBadge.classList.remove('bg-warning', 'bg-info', 'bg-secondary', 'text-dark', 'text-white');
      if (phase.beforeDeadline) phaseBadge.classList.add('bg-warning', 'text-dark');
      else if (phase.phaseText === 'Đã qua tháng') phaseBadge.classList.add('bg-secondary', 'text-white');
      else phaseBadge.classList.add('bg-info', 'text-dark');
      phaseBadge.textContent = phase.phaseText || 'Theo dõi chỉ tiêu';
    }

    if (daysLeft === null) {
      setText('priorityDaysLeft', 'Chưa chọn kỳ');
      setText('priorityCoveragePerDay', '--');
      setText('prioritySpinPerDay', '--');
      return stats;
    }
    setText('priorityDaysLeft', daysLeft > 0 ? 'Còn ' + daysLeft + ' ngày' : 'Đã hết tháng');
    var coverageDaysLeft = phase.beforeDeadline && phase.deadlineDaysLeft > 0 ? phase.deadlineDaysLeft : daysLeft;
    if (coverageDaysLeft > 0) {
      setText('priorityCoveragePerDay', stats.coverageNeeded > 0 ? formatPerDayAverage(stats.coverageNeeded / coverageDaysLeft) : '0');
    } else {
      setText('priorityCoveragePerDay', stats.coverageNeeded > 0 ? '—' : '0');
    }
    if (daysLeft > 0) {
      setText('prioritySpinPerDay', stats.spinNeeded > 0 ? formatPerDayAverage(stats.spinNeeded / daysLeft) : '0');
    } else {
      setText('prioritySpinPerDay', stats.spinNeeded > 0 ? '—' : '0');
    }
    return stats;
  }

  function getMoneyTargetStorageKey(month) {
    return MONEY_TARGET_PREFIX + (month || 'all');
  }

  function loadMoneyTarget(month) {
    try {
      var raw = localStorage.getItem(getMoneyTargetStorageKey(month));
      if (raw !== null && String(raw).trim() !== '' && parseMoney(raw) > 0) return parseMoney(raw);
      return getKpiConfig().monthlyTarget;
    } catch (error) {
      return getKpiConfig().monthlyTarget;
    }
  }

  function savePriorityMoneyTarget() {
    var input = document.getElementById('priorityMoneyTarget');
    if (!input) return;
    var value = parseMoney(input.value);
    try {
      localStorage.setItem(getMoneyTargetStorageKey(priorityState.selectedMonth), String(value));
    } catch (error) {
      console.warn('Không lưu được KPI thu tiền:', error);
    }
    renderMoneyKpi();
  }

  function sumWeightedCollected(rows) {
    return (Array.isArray(rows) ? rows : []).reduce(function (sum, customer) {
      var amount = parseMoney(getField(customer, ['So_tien_thanh_toan']));
      return sum + amount * getCustomerKpiWeight(customer);
    }, 0);
  }

  function getPreviousMonthKeys(monthKey, count) {
    var normalized = normalizeMonthKey(monthKey || '');
    var match = normalized.match(/^(\d{2})(\d{4})$/);
    if (!match) return [];
    var baseMonth = Number(match[1]);
    var baseYear = Number(match[2]);
    var keys = [];
    for (var i = count - 1; i >= 0; i -= 1) {
      var m = baseMonth - i;
      var y = baseYear;
      while (m <= 0) { m += 12; y -= 1; }
      keys.push(String(m).padStart(2, '0') + y);
    }
    return keys;
  }

  function readSharedMonthTotal(monthKey) {
    try {
      var raw = localStorage.getItem('f88_sheet_cache_' + monthKey);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.data)) return sumWeightedCollected(parsed.data);
      }
    } catch (error) {}
    var prio = readCache(monthKey);
    if (prio && Array.isArray(prio.data)) return sumWeightedCollected(prio.data);
    return null;
  }

  function renderMoneyKpi() {
    var month = priorityState.selectedMonth;
    var config = getKpiConfig();
    var target = loadMoneyTarget(month);
    var rows = priorityState.allData || [];
    var collected = sumWeightedCollected(rows);

    var priorityCollected = 0;
    rows.forEach(function (customer) {
      var info = getCustomerStatusInfo(customer);
      if (info.isClassified) {
        priorityCollected += parseMoney(getField(customer, ['So_tien_thanh_toan'])) * getCustomerKpiWeight(customer);
      }
    });

    var missing = Math.max(0, target - collected);
    var percent = target > 0 ? (collected / target) * 100 : 0;
    var daysLeft = getDaysRemainingInMonth(month);
    var riskThreshold = config.riskAverage3m;

    var setText = function (id, value) {
      var node = document.getElementById(id);
      if (node) node.textContent = value;
    };
    fillPriorityKpiConfigInputs();
    setText('priorityMoneyTargetText', formatMoney(target));
    setText('priorityMoneyCollected', formatMoney(collected));
    setText('priorityMoneyMissing', target > 0 ? formatMoney(missing) : 'Chưa nhập KPI');
    setText('priorityMoneyPercent', target > 0 ? (Math.round(percent * 10) / 10) + '%' : '--');
    setText('priorityMoneyRiskThreshold', formatMoney(riskThreshold));
    var progress = document.getElementById('priorityMoneyProgress');
    if (progress) {
      progress.style.width = Math.min(100, Math.max(0, percent)) + '%';
      progress.classList.toggle('bg-success', percent >= 100);
      progress.classList.toggle('bg-warning', percent < 100 && percent >= 50);
      progress.classList.toggle('bg-danger', percent < 50);
    }
    var noteEl = document.getElementById('priorityMoneySubNote');
    if (noteEl) {
      var parts = ['Đã thu từ khách ưu tiên: ' + formatMoney(priorityCollected)];
      if (target > 0 && daysLeft !== null) {
        if (daysLeft > 0) {
          parts.push('TB cần thu thêm: ' + formatMoney(missing > 0 ? missing / daysLeft : 0) + '/ngày');
        } else if (missing > 0) {
          parts.push('Đã hết tháng còn thiếu ' + formatMoney(missing));
        } else {
          parts.push('✅ Đã đạt KPI thu tiền');
        }
      }
      noteEl.textContent = parts.join(' • ');
    }

    var monthKeys = getPreviousMonthKeys(month, 3);
    var apiTotals = priorityState.monthlyTotals || {};
    var entries = monthKeys.map(function (key) {
      var value = null;
      if (key === month) value = collected;
      else if (Object.prototype.hasOwnProperty.call(apiTotals, key)) value = parseMoney(apiTotals[key]);
      else value = readSharedMonthTotal(key);
      return { key: key, value: value };
    });
    var available = entries.filter(function (e) { return e.value !== null; });
    var avg = available.length ? available.reduce(function (s, e) { return s + e.value; }, 0) / available.length : null;
    setText('priorityMoneyAvg3m', avg !== null ? formatMoney(avg) + ' (' + available.length + ' tháng)' : '--');
    setText('priorityMoneyBreakdown', entries.filter(function (e) { return e.value !== null; })
      .map(function (e) { return formatMonthLabel(e.key) + ': ' + formatMoney(e.value); }).join(' • '));

    var riskBadge = document.getElementById('priorityMoneyRiskBadge');
    if (riskBadge) {
      riskBadge.classList.remove('bg-danger', 'bg-warning', 'bg-success', 'bg-secondary', 'text-dark');
      if (avg === null) {
        riskBadge.classList.add('bg-secondary');
        riskBadge.textContent = 'Chưa đủ dữ liệu 3 tháng';
      } else if (avg < riskThreshold) {
        riskBadge.classList.add('bg-danger');
        riskBadge.textContent = '⚠️ Nguy cơ tháng cuối: TB ' + available.length + ' tháng ' + formatMoney(avg) + ' < ' + formatMoney(riskThreshold);
      } else if (collected < target) {
        riskBadge.classList.add('bg-warning', 'text-dark');
        riskBadge.textContent = '⏳ Chưa đạt KPI tháng, còn thiếu ' + formatMoney(missing);
      } else {
        riskBadge.classList.add('bg-success');
        riskBadge.textContent = '✅ Đạt KPI tháng';
      }
    }

    var totalDebt = rows.reduce(function (sum, customer) {
      return sum + parseMoney(getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc']));
    }, 0);
    var debtCount = rows.filter(function (customer) {
      return parseMoney(getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc'])) > 0;
    }).length;
    setText('priorityMoneyDebtSummary', 'Tổng dư nợ gốc kỳ này: ' + formatMoney(totalDebt) + ' (' + debtCount + '/' + rows.length + ' khách có dư nợ)');
  }

  function buildDistribution(rows, fieldNames, orderList) {
    var counts = {};
    rows.forEach(function (customer) {
      var value = getField(customer, fieldNames) || '(Chưa phân loại)';
      counts[value] = (counts[value] || 0) + 1;
    });
    var ordered = [];
    orderList.forEach(function (label) {
      if (counts[label]) {
        ordered.push({ label: label, count: counts[label] });
        delete counts[label];
      }
    });
    if (counts['(Chưa phân loại)']) {
      ordered.push({ label: '(Chưa phân loại)', count: counts['(Chưa phân loại)'] });
      delete counts['(Chưa phân loại)'];
    }
    Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).forEach(function (label) {
      ordered.push({ label: label, count: counts[label] });
    });
    return ordered;
  }

  function renderPrioritySummary(activeCandidates, allCandidates) {
    var container = document.getElementById('prioritySummary');
    if (!container) return;
    var activeRows = activeCandidates.map(function (item) { return item.customer; });

    var hdDist = buildDistribution(activeRows, ['Trang_thai_hd'], ['Hẹn Thanh Toán', 'Nhiều khả năng(Hẹn)', 'Có khả năng', 'Đang kẹt tiền', 'Mất khả năng TT', 'Ăn Giựt']);
    var timNhaDist = buildDistribution(activeRows, ['Trang_thai_tim_nha'], ['Gặp khách hàng', 'Gặp người thân', 'Có người biết', 'Đã tới Ấp', 'Bỏ địa phương', 'Chưa tìm']);
    var doKhoDist = buildDistribution(activeRows, ['Muc_do_kho'], ['Dễ làm việc', 'Trung lập', 'Khó Tính', 'Không hợp tác', 'Bạo lực', 'Chưa biết']);
    var noteCaseDist = buildDistribution(activeRows, ['Note_case', 'Note case', 'Ghi_chu_case'], ['Paid/ptp tháng trước', 'B3 New', 'Thuyên chuyển', 'T02-T11']);
    var bucketDist = buildDistribution(activeRows, ['Bucket_hien_tai', 'Bucket_phan_bo (2)', 'Bucket_phan_bo', 'Bucket'], ['B3', 'B4']);
    var nguonDist = buildDistribution(activeRows, ['Nguon', 'Nguồn'], ['F88', 'CIMB']);
    var lyDoKhoDist = buildDistribution(activeRows, ['Ly_do_kho', 'Lý do khó', 'LyDoKho'], ['Không có nhà / Địa chỉ sai', 'Né tránh / Không liên lạc được', 'Tranh chấp / Pháp lý', 'Không có khả năng tài chính', 'Thái độ chống đối', 'Khác']);

    var readyCount = activeCandidates.filter(function (item) { return item.info.hdScore >= 4; }).length;
    var potentialCount = activeCandidates.filter(function (item) { return item.info.hdScore === 3; }).length;
    var noHouseCount = activeCandidates.filter(function (item) { return item.info.timNhaScore <= 1; }).length;
    var hardCount = activeCandidates.filter(function (item) { return item.info.doKhoScore <= 1; }).length;
    var uncheckedCount = activeRows.filter(function (customer) { return getCustomerMonthlyCheckCount(customer) === 0; }).length;
    var settledCount = allCandidates.filter(function (item) { return item.info.isSettled; }).length;
    var unclassifiedCount = priorityState.allData.filter(function (customer) { return !getCustomerStatusInfo(customer).isClassified; }).length;

    function chipsHtml(items) {
      return items.map(function (item) {
        return '<span class="summary-chip">' + escapeHtml(item.label) + ': <strong>' + item.count + '</strong></span>';
      }).join('') || '<span class="text-muted small">Chưa có dữ liệu phân loại</span>';
    }

    container.innerHTML =
      '<div class="d-flex flex-wrap gap-2 mb-2">' +
        '<span class="badge bg-danger">🔥 Sẵn sàng thu: ' + readyCount + '</span>' +
        '<span class="badge bg-success">💰 Có khả năng: ' + potentialCount + '</span>' +
        '<span class="badge bg-warning text-dark">🧭 Chưa tìm được nhà: ' + noHouseCount + '</span>' +
        '<span class="badge bg-secondary">🛑 Khó tiếp cận: ' + hardCount + '</span>' +
        '<span class="badge bg-primary">🔴 Chưa check: ' + uncheckedCount + '</span>' +
      '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Trạng thái HĐ:</span><br>' + chipsHtml(hdDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Tìm nhà:</span><br>' + chipsHtml(timNhaDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Mức độ khó:</span><br>' + chipsHtml(doKhoDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Note case:</span><br>' + chipsHtml(noteCaseDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Bucket hiện tại:</span><br>' + chipsHtml(bucketDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Nguồn:</span><br>' + chipsHtml(nguonDist) + '</div>' +
      '<div class="mb-1"><span class="meta-label fw-bold">Lý do khó:</span><br>' + chipsHtml(lyDoKhoDist) + '</div>' +
      '<div class="small text-secondary mt-1">Khách chưa phân loại (không vào ưu tiên): <strong>' + unclassifiedCount + '</strong>' +
        ' • Khách đã tất toán: <strong>' + settledCount + '</strong></div>';
  }

  function updatePriorityCaseControls() {
    var btn = document.getElementById('priorityCaseModeBtn');
    if (btn) {
      var on = !!priorityState.caseMode;
      btn.classList.toggle('btn-warning', on);
      btn.classList.toggle('text-dark', on);
      btn.classList.toggle('fw-bold', on);
      btn.classList.toggle('btn-outline-secondary', !on);
      btn.textContent = on ? '💼 Đang xếp theo case ✕' : '💼 Theo tình trạng case';
      btn.title = on
        ? 'Bấm để quay lại danh sách ưu tiên thường (có tính phân loại và lượt check)'
        : 'Xếp khách theo hồ sơ kỳ: bỏ phân loại dropdown, lượt check, hẹn/kế hoạch';
    }
    var sel = document.getElementById('priorityCaseMinScore');
    if (sel) {
      sel.classList.toggle('d-none', !priorityState.caseMode);
      sel.value = String(priorityState.caseMinScore || 0);
    }
    var note = document.getElementById('priorityCaseNote');
    if (note && !priorityState.caseMode) note.innerHTML = '';
  }

  function togglePriorityCaseMode() {
    priorityState.caseMode = !priorityState.caseMode;
    priorityState.expandedRowIndex = null;
    updatePriorityCaseControls();
    renderPriorityList();
  }

  function changePriorityCaseMinScore(value) {
    priorityState.caseMinScore = Number(value) || 0;
    renderPriorityList();
  }

  function renderPriorityList() {
    if (priorityState.paymentPeriodsData) {
      applyPaymentPeriodsToRows(priorityState.allData, priorityState.paymentPeriodsData);
    }
    priorityState.pendingPriorityResort = false;
    updatePriorityCaseControls();
    var showSettled = !!document.getElementById('priorityShowSettled')?.checked;
    var keyword = String(document.getElementById('prioritySearch')?.value || '').trim().toLowerCase();
    var stats = computeTargetStats(priorityState.allData);

    var caseMode = !!priorityState.caseMode;
    var allCandidates = [];
    (priorityState.allData || []).forEach(function (customer) {
      var info = getCustomerStatusInfo(customer);
      var evaluated = evaluatePriority(customer, stats);
      evaluated.info = info;
      if (caseMode) evaluated.case = evaluateCaseScore(customer);
      allCandidates.push(evaluated);
    });

    var activeCandidates = allCandidates.filter(function (item) { return !item.info.isSettled; });
    var sortedActive = activeCandidates.slice().sort(function (a, b) {
      var nameA = getField(a.customer, ['Ten_khach_hang']).toLowerCase();
      var nameB = getField(b.customer, ['Ten_khach_hang']).toLowerCase();
      if (caseMode) {
        var sa = a.case ? a.case.score : -999;
        var sb = b.case ? b.case.score : -999;
        if (sb !== sa) return sb - sa;
        var debtA = a.case ? (a.case.debt || 0) : 0;
        var debtB = b.case ? (b.case.debt || 0) : 0;
        if (debtB !== debtA) return debtB - debtA;
        return nameA.localeCompare(nameB, 'vi');
      }
      if (b.score !== a.score) return b.score - a.score;
      return nameA.localeCompare(nameB, 'vi');
    });
    sortedActive.forEach(function (item, idx) { item.rank = idx + 1; });

    // Đánh số tiếp cho khách đã tất toán nếu được hiển thị
    var settledSorted = allCandidates.filter(function (item) { return item.info.isSettled; }).sort(function (a, b) {
      var nameA = getField(a.customer, ['Ten_khach_hang']).toLowerCase();
      var nameB = getField(b.customer, ['Ten_khach_hang']).toLowerCase();
      return nameA.localeCompare(nameB, 'vi');
    });
    settledSorted.forEach(function (item, idx) { item.rank = sortedActive.length + idx + 1; });

    var displayList = showSettled ? sortedActive.concat(settledSorted) : sortedActive;
    if (keyword) {
      displayList = displayList.filter(function (item) {
        var c = item.customer;
        var haystack = [
          getField(c, ['Ten_khach_hang']), getField(c, ['so_hd']), getField(c, ['sdt']),
          getField(c, ['WARD_HO_KHAU']), getField(c, ['WARD_TAM_TRU']),
          getField(c, ['WARD_HO_KHAU_AP_NEW']), getField(c, ['WARD_HO_KHAU_AP_OLD'])
        ].join(' ').toLowerCase();
        return haystack.indexOf(keyword) !== -1;
      });
    }

    var caseMin = caseMode ? (Number(priorityState.caseMinScore) || 0) : 0;
    if (caseMin > 0) {
      displayList = displayList.filter(function (item) { return item.case && item.case.score >= caseMin; });
    }
    var caseNoteEl = document.getElementById('priorityCaseNote');
    if (caseNoteEl) {
      if (caseMode) {
        var very = 0, good = 0;
        sortedActive.forEach(function (item) {
          if (!item.case) return;
          if (item.case.tierKey === 'very') very++;
          else if (item.case.tierKey === 'good') good++;
        });
        caseNoteEl.innerHTML = 'Đang xếp theo <b>tình trạng case</b> (chỉ dữ liệu tab kỳ – không tính phân loại dropdown, lượt check, hẹn/kế hoạch).'
          + (caseMin > 0 ? ' Đang lọc <b>điểm case ≥ ' + caseMin + '</b> → ' + displayList.length + '/' + sortedActive.length + ' khách.' : ' Hiện đủ ' + sortedActive.length + ' khách.')
          + ' 🟢 Rất có khả năng: <b>' + very + '</b> • 🟡 Có khả năng: <b>' + good + '</b>';
      } else {
        caseNoteEl.innerHTML = '';
      }
    }

    renderPrioritySummary(activeCandidates, allCandidates);
    var countEl = document.getElementById('priorityCustomerCount');
    if (countEl) countEl.textContent = String(displayList.length);

    var listEl = document.getElementById('priorityList');
    if (!listEl) return;
    if (!displayList.length) {
      priorityState.currentPage = 1;
      listEl.innerHTML = '<div class="text-center text-muted py-4">Không có khách ưu tiên phù hợp.</div>';
      renderPriorityPagination(0);
      return;
    }

    var signature = (showSettled ? '1' : '0') + '|' + keyword + '|' + (caseMode ? 'case' : 'pri') + '|' + caseMin;
    if (priorityState.lastListSignature !== signature) {
      priorityState.currentPage = 1;
      priorityState.expandedRowIndex = null;
      priorityState.lastListSignature = signature;
    }
    var pageSize = Number(priorityState.pageSize) || 20;
    var totalPages = Math.max(1, Math.ceil(displayList.length / pageSize));
    var currentPage = Math.min(Math.max(1, Number(priorityState.currentPage || 1)), totalPages);
    priorityState.currentPage = currentPage;
    var startIndex = (currentPage - 1) * pageSize;
    var pageData = displayList.slice(startIndex, startIndex + pageSize);

    listEl.innerHTML = pageData.map(function (item) {
      var c = item.customer;
      var info = item.info;
      var name = getField(c, ['Ten_khach_hang']) || 'Khách hàng';
      var soHd = getField(c, ['so_hd']) || '---';
      var phone = getField(c, ['sdt']);
      var ap = getField(c, ['WARD_HO_KHAU_AP_NEW', 'WARD_HO_KHAU_AP_OLD', 'WARD_HO_KHAU', 'WARD_TAM_TRU']) || '---';
      var paid = parseMoney(getField(c, ['So_tien_thanh_toan']));
      var appointmentText = item.appointment ? item.appointment.toLocaleDateString('vi-VN') : getField(c, ['Ngay_hen']);
      var planText = getField(c, ['kehoachngay']);
      var addressParts = [
        getField(c, ['WARD_HO_KHAU_AP_NEW']),
        getField(c, ['WARD_HO_KHAU_AP_OLD']),
        getField(c, ['WARD_HO_KHAU']),
        getField(c, ['WARD_TAM_TRU'])
      ].filter(Boolean);
      var address = addressParts.join(' • ') || ap;
      var noteText = String(getField(c, ['Ghi_chu']) || '').trim();
      var noteHtml = noteText ? '<div class="small mb-1 text-success-emphasis"><b>📝 Ghi chú:</b> ' + escapeHtml(noteText) + '</div>' : '';
      var caseInfo = caseMode ? item.case : null;
      var tagsHtml = caseMode
        ? ((caseInfo && caseInfo.parts ? caseInfo.parts : []).map(function (p) {
            var cls = p.value > 0
              ? 'bg-success-subtle text-success-emphasis border-success-subtle'
              : (p.value < 0 ? 'bg-danger-subtle text-danger-emphasis border-danger-subtle' : 'bg-light text-dark border-secondary-subtle');
            return '<span class="badge border ' + cls + ' me-1 mb-1">' + escapeHtml(p.label) + ' <b>' + (p.value > 0 ? '+' : '') + p.value + '</b></span>';
          }).join('') || '<span class="small text-muted">Chưa có dữ liệu hồ sơ trong tab kỳ này.</span>')
        : item.tags.map(function (tag) {
            return '<span class="badge border ' + tag.cls + ' me-1 mb-1">' + escapeHtml(tag.text) + '</span>';
          }).join('');
      var callHtml = phone
        ? '<a class="btn btn-sm btn-outline-success py-0 px-2" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '">📞 ' + escapeHtml(phone) + '</a>'
        : '<span class="text-muted small">Chưa có SĐT</span>';
      var profile = item.profile || getProfileInfo(c);
      var extraInfoParts = [];
      if (item.insight) {
        if (item.insight.debt > 0) extraInfoParts.push('Dư nợ gốc: ' + escapeHtml(formatMoney(item.insight.debt)));
        if (item.insight.paidPeriods !== null) extraInfoParts.push('Số kỳ đã đóng: ' + item.insight.paidPeriods);
        if (item.insight.original > 0) extraInfoParts.push('Tỷ lệ hoàn trả: ' + (Math.round(item.insight.recoveryRatio * 1000) / 10) + '%');
      }
      if (item.assessment && item.assessment.overdueDays > 0) {
        extraInfoParts.push('Quá hạn: ' + item.assessment.overdueDays + ' ngày (' + escapeHtml(item.assessment.timeBand) + ')');
      }
      if (profile.cif) extraInfoParts.push('CIF: ' + escapeHtml(profile.cif));
      if (profile.totalRecovery > 0) extraInfoParts.push('Lũy kế thu: ' + escapeHtml(formatMoney(profile.totalRecovery)));
      if (profile.lastPaymentDate) extraInfoParts.push('TT gần nhất: ' + escapeHtml(profile.lastPaymentDate.toLocaleDateString('vi-VN')));
      if (profile.bucket) extraInfoParts.push('Bucket: ' + escapeHtml(profile.bucket));
      if (profile.lyDoKho) extraInfoParts.push('Lý do khó: ' + escapeHtml(profile.lyDoKho));
      if (profile.xeStatus) extraInfoParts.push('Tình trạng xe: ' + escapeHtml(profile.xeStatus));
      if (profile.region || profile.province) extraInfoParts.push([profile.region, profile.province].filter(Boolean).join(' - '));
      var extraInfoHtml = extraInfoParts.length
        ? '<div class="small text-secondary mb-1">' + extraInfoParts.join(' • ') + '</div>'
        : '';
      var rowIndex = Number(c.rowIndex || c['rowIndex'] || 0) || 0;
      var isOpen = Number(priorityState.expandedRowIndex) === Number(rowIndex) && rowIndex > 0;
      var summaryAp = getField(c, ['WARD_HO_KHAU_AP_NEW']) || getField(c, ['WARD_HO_KHAU_AP_OLD']) || '';
      var summaryXa = getField(c, ['WARD_HO_KHAU']) || getField(c, ['WARD_TAM_TRU']) || '';
      var compactAddress = [summaryAp, summaryXa].filter(Boolean).join(' • ') || address || '---';

      return '' +
        '<div class="priority-item ' + (caseMode && caseInfo ? caseInfo.tierCss : item.tier) + (isOpen ? ' is-open' : '') + '" data-row="' + rowIndex + '" onclick="togglePriorityCustomer(' + rowIndex + ')">' +
          '<div class="d-flex align-items-center gap-2">' +
            '<span class="priority-rank">#' + item.rank + '</span>' +
            '<div class="flex-grow-1 min-w-0">' +
              '<div class="d-flex justify-content-between align-items-center gap-2">' +
                '<div class="fw-bold text-primary text-truncate">' + escapeHtml(name) + (info.isSettled ? ' <span class="badge bg-secondary">Đã tất toán</span>' : '') + '</div>' +
                '<span class="priority-chevron text-muted small">' + (isOpen ? '▴' : '▾') + '</span>' +
              '</div>' +
              '<div class="small text-secondary text-truncate">📍 ' + escapeHtml(compactAddress) + '</div>' +
              (caseMode && caseInfo
                ? '<div class="small fw-bold mt-1"><span class="badge border ' + caseInfo.tierCls + '">💼 Điểm case ' + caseInfo.score + ' • ' + escapeHtml(caseInfo.tierLabel) + '</span>'
                  + (caseInfo.hasData ? '' : ' <span class="text-muted fw-normal">chưa có dữ liệu hồ sơ</span>') + '</div>'
                : '') +
            '</div>' +
          '</div>' +
          '<div class="priority-detail-wrap ' + (isOpen ? '' : 'd-none') + ' mt-2" onclick="event.stopPropagation()">' +
            '<div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-1">' +
              '<div class="small text-secondary">HĐ: ' + escapeHtml(soHd) + ' • ' + callHtml + '</div>' +
              '<div class="small fw-bold text-success">' + (paid > 0 ? '💵 ' + escapeHtml(formatMoney(paid)) : '<span class="text-muted fw-normal">Chưa thanh toán</span>') + '</div>' +
            '</div>' +
            '<div class="small text-secondary mb-1">📍 ' + escapeHtml(address) + '</div>' +
            noteHtml +
            extraInfoHtml +
            '<div class="mb-1">' + tagsHtml + '</div>' +
            (caseMode
              ? '<div class="small text-secondary mb-1">💼 Điểm case: <strong>' + (caseInfo ? caseInfo.score : '—') + '</strong>'
                + ' • Không đổi khi bạn sửa phân loại dropdown, lượt check, ngày hẹn hay kế hoạch ngày.'
                + ' <span class="text-muted">(Phân loại hiện: HĐ ' + escapeHtml(info.hd || '—') + ' • Nhà ' + escapeHtml(info.timNha || '—') + ' • Check ' + item.checkCount + ' lần)</span></div>'
              : '<div class="small text-secondary mb-1">' +
                '<span class="me-2">HĐ: <strong>' + escapeHtml(info.hd || '—') + '</strong></span>' +
                '<span class="me-2">Tìm nhà: <strong>' + escapeHtml(info.timNha || '—') + '</strong></span>' +
                '<span class="me-2">Khó: <strong>' + escapeHtml(info.doKho || '—') + '</strong></span>' +
                '<span class="me-2">Check: <strong>' + item.checkCount + ' lần</strong></span>' +
                (appointmentText ? '<span class="me-2">Hẹn: <strong>' + escapeHtml(appointmentText) + '</strong></span>' : '') +
                (planText ? '<span class="me-2">KH: <strong>' + escapeHtml(planText) + '</strong></span>' : '') +
              '</div>') +
            '<div class="priority-classify-wrap mt-2 pt-2 border-top">' +
              '<div class="small fw-bold text-secondary mb-1">🏷️ Phân loại khách hàng (chọn để cập nhật):</div>' +
              '<div class="row g-2">' + buildPriorityClassifySelects(c, rowIndex) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
    renderPriorityPagination(displayList.length);
  }

  function buildPriorityClassifySelects(customer, rowIndex) {
    function selectHtml(label, fieldName, options, currentValue) {
      var cur = String(currentValue == null ? '' : currentValue).trim();
      var optionsHtml = options.map(function (opt) {
        var value = opt[0];
        var text = opt[1];
        var selected = cur === value ? ' selected' : '';
        return '<option value="' + escapeHtml(value) + '"' + selected + '>' + escapeHtml(text) + '</option>';
      }).join('');
      return '<div class="col-12 col-md-6">' +
        '<label class="form-label small fw-bold text-secondary mb-1">' + escapeHtml(label) + '</label>' +
        '<select class="form-select form-select-sm" data-field="' + fieldName + '" onclick="event.stopPropagation()" onchange="updatePriorityCustomerField(' + rowIndex + ', \'' + fieldName + '\', this.value)">' +
          optionsHtml +
        '</select>' +
      '</div>';
    }

    var profile = getProfileInfo(customer);
    var timNha = getField(customer, ['Trang_thai_tim_nha']) || 'Chưa tìm';
    var hd = getField(customer, ['Trang_thai_hd']) || 'Chưa biết';
    var doKho = getField(customer, ['Muc_do_kho']) || 'Chưa biết';
    return [
      selectHtml('Tìm nhà (độ tiếp cận)', 'Trang_thai_tim_nha', [
        ['Chưa tìm', '⚪ Chưa tìm'],
        ['Đã tới Ấp', '🟢 Đã tới Ấp'],
        ['Bỏ địa phương', '🟡 Bỏ địa phương'],
        ['Có người biết', '🔵 Có người biết'],
        ['Gặp người thân', '🟣 Gặp người thân'],
        ['Gặp khách hàng', '🟠 Gặp khách hàng']
      ], timNha),
      selectHtml('Khả năng thanh toán', 'Trang_thai_hd', [
        ['Chưa biết', '⚪ Chưa biết'],
        ['Ăn Giựt', '⛔ Ăn Giựt'],
        ['Mất khả năng TT', '🔴 Mất khả năng TT'],
        ['Không liên lạc được/Né tránh', '📵 Không liên lạc được/Né tránh'],
        ['Đang kẹt tiền', '🟠 Đang kẹt tiền'],
        ['Có khả năng', '🟢 Có khả năng'],
        ['Hẹn Thanh Toán', '🔵 Hẹn Thanh Toán'],
        ['Nhiều khả năng(Hẹn)', '🟣 Nhiều khả năng(Hẹn)'],
        ['Đã tất toán', '✅ Đã tất toán']
      ], hd),
      selectHtml('Mức độ khó', 'Muc_do_kho', [
        ['Chưa biết', '⚪ Chưa biết'],
        ['Dễ làm việc', '🟢 Dễ làm việc'],
        ['Trung lập', '🟡 Trung lập'],
        ['Khó Tính', '🟠 Khó Tính'],
        ['Không hợp tác', '🔴 Không hợp tác'],
        ['Bạo lực', '⛔ Bạo lực']
      ], doKho),
      selectHtml('Tình trạng xe', 'Tinh_trang_xe', [
        ['Đã bán xe', '🚗 Đã bán xe (trừ điểm nhiều nhất)'],
        ['Mất xe', '🚗 Mất xe (trừ điểm)'],
        ['Chưa biết', '— Chưa biết —'],
        ['Bị công an giữ xe', '🚓 Bị công an giữ xe'],
        ['Còn xe', '🚗 Còn xe (cộng điểm)'],
        ['Thấy xe ở nhà', '🚗🔥 Thấy xe ở nhà (cộng nhiều nhất)']
      ], profile.xeStatus || 'Chưa biết'),
      selectHtml('Lý do khó', 'Ly_do_kho', [
        ['', '— Chưa có —'],
        ['Không có nhà / Địa chỉ sai', '🏚️ Không có nhà / Địa chỉ sai'],
        ['Né tránh / Không liên lạc được', '📵 Né tránh / Không liên lạc được'],
        ['Tranh chấp / Pháp lý', '⚖️ Tranh chấp / Pháp lý'],
        ['Không có khả năng tài chính', '💸 Không có khả năng tài chính'],
        ['Thái độ chống đối', '😠 Thái độ chống đối'],
        ['Khác', 'Khác']
      ], profile.lyDoKho || '')
    ].join('');
  }

  function togglePriorityCustomer(rowIndex) {
    var target = Number(rowIndex);
    if (!target) return;
    var isSame = Number(priorityState.expandedRowIndex) === target;
    var nextExpanded = isSame ? null : target;
    var needsResort = !!priorityState.pendingPriorityResort;
    priorityState.expandedRowIndex = nextExpanded;
    if (needsResort) {
      // Vừa sửa phân loại trong lúc card mở: chỉ xếp lại thứ tự khi đóng/mở khách khác.
      renderPriorityList();
      return;
    }
    var items = document.querySelectorAll('#priorityList .priority-item');
    Array.prototype.forEach.call(items, function (item) {
      var row = Number(item.getAttribute('data-row'));
      var open = !isSame && row === target;
      item.classList.toggle('is-open', open);
      var detail = item.querySelector('.priority-detail-wrap');
      if (detail) detail.classList.toggle('d-none', !open);
      var chevron = item.querySelector('.priority-chevron');
      if (chevron) chevron.textContent = open ? '▴' : '▾';
    });
  }

  function updatePriorityCustomerField(rowIndex, fieldName, value) {
    var target = Number(rowIndex);
    var customer = (priorityState.allData || []).find(function (c) {
      return Number(c.rowIndex || c['rowIndex'] || 0) === target;
    });
    if (!customer) return;
    var oldValue = customer[fieldName];
    var wasPending = !!priorityState.pendingPriorityResort;
    customer[fieldName] = value;
    priorityState.pendingPriorityResort = true;
    if (!window.F88_API || typeof window.F88_API.post !== 'function') return;
    var payload = { rowIndex: target, monthTab: priorityState.selectedMonth, data: {} };
    payload.data[fieldName] = value;
    window.F88_API.post('updateCustomer', payload).then(function () {
      writeCache(priorityState.selectedMonth, priorityState.allData);
      showToast('Đã cập nhật phân loại (thứ tự sẽ xếp lại khi đóng/mở khách khác).', 'success');
    }).catch(function (error) {
      console.error(error);
      if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
        writeCache(priorityState.selectedMonth, priorityState.allData);
        window.F88Offline.enqueue({ kind: 'updateCustomer', payload: payload });
        showToast('Mất mạng: đã lưu phân loại trên máy, sẽ đồng bộ sau.', 'warning');
        return;
      }
      customer[fieldName] = oldValue;
      priorityState.pendingPriorityResort = wasPending;
      var item = document.querySelector('#priorityList .priority-item[data-row="' + target + '"]');
      var selectEl = item ? item.querySelector('select[data-field="' + fieldName + '"]') : null;
      if (selectEl) selectEl.value = String(oldValue == null ? '' : oldValue);
      if (Number(priorityState.expandedRowIndex) !== target) renderPriorityList();
      showToast('Không cập nhật được phân loại.', 'danger');
    });
  }

  function renderPriorityPagination(totalItems) {
    var container = document.getElementById('priorityPagination');
    if (!container) return;
    var pageSize = Number(priorityState.pageSize) || 20;
    var totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    var currentPage = Math.min(Math.max(1, Number(priorityState.currentPage || 1)), totalPages);
    if (totalItems <= pageSize) {
      container.innerHTML = '';
      return;
    }
    var pageNumbers = [];
    var startPage = Math.max(1, currentPage - 2);
    var endPage = Math.min(totalPages, currentPage + 2);
    if (startPage > 1) pageNumbers.push(1);
    if (startPage > 2) pageNumbers.push('...');
    for (var p = startPage; p <= endPage; p += 1) pageNumbers.push(p);
    if (endPage < totalPages - 1) pageNumbers.push('...');
    if (endPage < totalPages) pageNumbers.push(totalPages);
    var pagesHtml = pageNumbers.map(function (page) {
      if (page === '...') return '<span class="btn btn-sm btn-outline-secondary disabled">…</span>';
      return '<button type="button" class="btn btn-sm ' + (page === currentPage ? 'btn-primary' : 'btn-outline-primary') + '" onclick="goToPriorityPage(' + page + ')">' + page + '</button>';
    }).join('');
    var startItem = (currentPage - 1) * pageSize + 1;
    var endItem = Math.min(currentPage * pageSize, totalItems);
    container.innerHTML =
      '<div class="d-flex justify-content-between align-items-center gap-2 flex-wrap mt-2">' +
        '<div class="small text-muted">Hiển thị ' + startItem + '-' + endItem + ' / ' + totalItems + ' khách</div>' +
        '<div class="btn-group btn-group-sm" role="group">' +
          '<button type="button" class="btn btn-outline-secondary" ' + (currentPage === 1 ? 'disabled' : '') + ' onclick="goToPriorityPage(' + (currentPage - 1) + ')">‹</button>' +
          pagesHtml +
          '<button type="button" class="btn btn-outline-secondary" ' + (currentPage === totalPages ? 'disabled' : '') + ' onclick="goToPriorityPage(' + (currentPage + 1) + ')">›</button>' +
        '</div>' +
      '</div>';
  }

  function goToPriorityPage(page) {
    priorityState.currentPage = Number(page) || 1;
    priorityState.expandedRowIndex = null;
    renderPriorityList();
    var listEl = document.getElementById('priorityList');
    if (listEl && typeof listEl.scrollIntoView === 'function') {
      listEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function renderAll() {
    renderKpiCards();
    renderMoneyKpi();
    renderPriorityList();
    renderSourceCustomerSection();
  }

  function getPrevMonthKey(currentMonth) {
    var key = normalizeMonthKey(currentMonth || '');
    if (!/^\d{6}$/.test(key)) return '';
    var year = Number(key.slice(2));
    var month = Number(key.slice(0, 2));
    var prevMonth = month - 1;
    var prevYear = year;
    if (prevMonth <= 0) { prevMonth = 12; prevYear -= 1; }
    return String(prevMonth).padStart(2, '0') + String(prevYear);
  }

  function getSourceCustomerKey(row) {
    return String(getField(row, ['so_hd']) || getField(row, ['Ten_khach_hang']) || getField(row, ['sdt']) || '').trim().toLowerCase();
  }

  function isSourceSettled(row) {
    return String(getField(row, ['Trang_thai_hd']) || '').trim() === 'Đã tất toán';
  }

  function isSourcePaid(row) {
    return parseMoney(getField(row, ['So_tien_thanh_toan'])) >= 500000 || isSourceSettled(row);
  }

  function renderPaymentRowsForSource(currentRows, previousRows, mode, listNode) {
    try {
      var currentPaidMap = new Map();
      var currentRowMap = new Map();
      currentRows.forEach(function (row) {
        var key = getSourceCustomerKey(row);
        if (!key) return;
        currentRowMap.set(key, row);
        if (isSourcePaid(row)) currentPaidMap.set(key, row);
      });
      var absorbSettlement = function (row) {
        var key = getSourceCustomerKey(row);
        var cur = key ? currentRowMap.get(key) : null;
        if (!cur || !isSourceSettled(cur)) return row;
        return Object.assign({}, row, cur, { rowMonth: normalizeMonthKey(cur.month || cur['month'] || priorityState.selectedMonth), currentPaid: true });
      };
      var previousSchedule = (previousRows || []).filter(isSourcePaid).map(function (row) {
        return absorbSettlement(Object.assign({}, row, {
          rowMonth: normalizeMonthKey(row.month || row['month'] || getPrevMonthKey(priorityState.selectedMonth)),
          currentPaid: currentPaidMap.has(getSourceCustomerKey(row))
        }));
      });
      var currentPaidRows = currentRows.filter(isSourcePaid).map(function (row) {
        return Object.assign({}, row, { rowMonth: normalizeMonthKey(row.month || row['month'] || priorityState.selectedMonth), currentPaid: true });
      });
      var combined = [];
      if (mode === 'this_month') combined = currentPaidRows;
      else if (mode === 'previous_month') combined = previousSchedule;
      else combined = previousSchedule.concat(currentPaidRows.filter(function (row) {
        return !previousSchedule.some(function (prev) { return getSourceCustomerKey(prev) === getSourceCustomerKey(row); });
      }));
      var seen = new Set();
      combined = combined.filter(function (row) {
        var key = getSourceCustomerKey(row);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      combined.sort(function (a, b) {
        var paidSort = Number(Boolean(b.currentPaid)) - Number(Boolean(a.currentPaid));
        if (paidSort !== 0) return paidSort;
        return parseMoney(getField(b, ['So_tien_thanh_toan'])) - parseMoney(getField(a, ['So_tien_thanh_toan']));
      });
      var settledRows = combined.filter(isSourceSettled);
      var activeRows = combined.filter(function (row) { return !isSourceSettled(row); });
      var setText = function (id, value) { var node = document.getElementById(id); if (node) node.textContent = String(value); };
      setText('priorityPaymentTotal', activeRows.length);
      setText('priorityPaymentPaid', activeRows.filter(function (r) { return r.currentPaid; }).length);
      setText('priorityPaymentUnpaid', activeRows.filter(function (r) { return !r.currentPaid; }).length);
      setText('priorityPaymentSettled', settledRows.length);

      var renderCard = function (row, settled) {
        var name = getField(row, ['Ten_khach_hang']) || 'Khách hàng';
        var soHd = getField(row, ['so_hd']) || '---';
        var phone = getField(row, ['sdt']);
        var amount = parseMoney(getField(row, ['So_tien_thanh_toan']));
        var rowMonth = normalizeMonthKey(row.rowMonth || row.month || row['month'] || priorityState.selectedMonth);
        var status = settled ? '✅ Đã tất toán' : (row.currentPaid ? 'Đã TT tháng này' : 'Chưa TT tháng này');
        var statusClass = settled ? 'bg-secondary' : (row.currentPaid ? 'bg-success' : 'bg-warning text-dark');
        var gpsRaw = getField(row, ['GPS_Chinh', 'GPS_AP_NEW', 'GPS_AP_OLD', 'GPS_1', 'GPS_2', 'GPS_3', 'GPS_4', 'GPS_5']);
        var gpsMatch = String(gpsRaw).match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
        var callHtml = phone ? '<a class="btn btn-sm btn-outline-success" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '">📞 Gọi</a>' : '';
        var dirHtml = gpsMatch ? '<a class="btn btn-sm btn-outline-primary" href="https://www.google.com/maps/dir/?api=1&destination=' + gpsMatch[1] + ',' + gpsMatch[2] + '" target="_blank" rel="noopener">🧭 Chỉ đường</a>' : '';
        return '<div class="priority-item' + (settled ? ' opacity-75' : '') + '">' +
          '<div class="d-flex justify-content-between align-items-start gap-2">' +
            '<div><div class="fw-bold ' + (settled ? 'text-secondary' : 'text-primary') + '">' + escapeHtml(name) + '</div>' +
            '<div class="small text-secondary">HĐ: ' + escapeHtml(soHd) + (phone ? ' | SĐT: ' + escapeHtml(phone) : '') + '</div></div>' +
            '<span class="badge ' + statusClass + '">' + status + '</span>' +
          '</div>' +
          '<div class="d-flex justify-content-between mt-2 small text-secondary flex-wrap gap-2">' +
            '<span>💰 Số tiền: <b class="text-dark">' + (amount > 0 ? escapeHtml(formatMoney(amount)) : (settled ? 'Đã tất toán' : '0 đ')) + '</b></span>' +
            '<span>📅 Kỳ: <b>' + escapeHtml(formatMonthLabel(rowMonth)) + '</b></span>' +
          '</div>' +
          ((callHtml || dirHtml) ? '<div class="d-flex gap-2 mt-2 flex-wrap">' + callHtml + dirHtml + '</div>' : '') +
        '</div>';
      };

      if (!activeRows.length && !settledRows.length) {
        listNode.innerHTML = '<div class="text-center text-muted py-3">Không có khách thanh toán trên 500.000 hoặc đã tất toán trong khoảng thời gian này.</div>';
        return;
      }
      var html = activeRows.map(function (r) { return renderCard(r, false); }).join('');
      if (settledRows.length) {
        html += '<div class="small fw-bold text-secondary mt-2 mb-1">✅ Đã tất toán (' + settledRows.length + ')</div>' +
          settledRows.map(function (r) { return renderCard(r, true); }).join('');
      }
      listNode.innerHTML = html;
    } catch (error) {
      console.error(error);
      listNode.innerHTML = '<div class="text-center text-danger py-3">Lỗi hiển thị khách nguồn.</div>';
    }
  }

  function renderSourceCustomerSection() {
    var listNode = document.getElementById('sourcePaymentList');
    if (!listNode) return;
    var mode = document.getElementById('priorityPaymentMode')?.value || 'this_month';
    var currentRows = priorityState.allData || [];
    var needPrevious = mode === 'previous_month' || mode === 'this_and_previous';
    var prevKey = getPrevMonthKey(priorityState.selectedMonth);
    if (needPrevious && prevKey) {
      if (sourceState.previousKey === prevKey && Array.isArray(sourceState.previousRows)) {
        renderPaymentRowsForSource(currentRows, sourceState.previousRows, mode, listNode);
        return;
      }
      if (!sourceState.loading) {
        sourceState.loading = true;
        listNode.innerHTML = '<div class="text-center text-muted py-3">Đang tải dữ liệu tháng trước...</div>';
        window.F88_API.fetch('getData', { month: prevKey }).then(function (result) {
          var rows = result && Array.isArray(result.data) ? result.data : [];
          sourceState.previousKey = prevKey;
          sourceState.previousRows = rows;
          writeCache(prevKey, rows);
        }).catch(function (error) {
          console.warn('Không tải được tháng trước cho khách nguồn:', error);
          sourceState.previousKey = prevKey;
          sourceState.previousRows = [];
        }).finally(function () {
          sourceState.loading = false;
          renderSourceCustomerSection();
        });
      }
      return;
    }
    renderPaymentRowsForSource(currentRows, sourceState.previousKey === prevKey ? (sourceState.previousRows || []) : [], mode, listNode);
  }

  function loadPriorityMonthlyTotals() {
    return window.F88_API.fetch('monthlyTotals').then(function (result) {
      if (result && result.success !== false && result.totals && typeof result.totals === 'object') {
        priorityState.monthlyTotals = result.totals;
        renderMoneyKpi();
      }
    }).catch(function (error) { console.warn('Không tải được tổng thu theo tháng:', error); });
  }

  function loadPriorityPaymentPeriods() {
    return window.F88_API.fetch('paymentPeriods').then(function (result) {
      if (result && result.success !== false && result.byContract) {
        priorityState.paymentPeriodsData = result;
        applyPaymentPeriodsToRows(priorityState.allData, result);
        renderPriorityList();
      }
    }).catch(function (error) { console.warn('Không tải được số kỳ đã đóng:', error); });
  }

  function changePriorityMonth(value) {
    var month = normalizeMonthKey(value || '');
    if (!month) return;
    sourceState.previousKey = '';
    sourceState.previousRows = null;
    priorityState.currentPage = 1;
    priorityState.lastListSignature = '';
    priorityState.expandedRowIndex = null;
    var targetInput = document.getElementById('priorityMoneyTarget');
    if (targetInput) targetInput.value = String(loadMoneyTarget(month));
    loadPriorityData(month);
  }

  function reloadPriorityData() {
    if (!priorityState.selectedMonth) return Promise.resolve();
    return loadPriorityData(priorityState.selectedMonth, { force: true }).then(function () {
      showToast('Đã tải lại danh sách ưu tiên.', 'success');
    });
  }

  function initPriorityPage() {
    loadMonths().then(function (months) {
      var month = pickDefaultMonth(months);
      if (!month) {
        priorityState.allData = [];
        setSyncNote('Chưa có kỳ tháng nào trong sheet.');
        renderAll();
        return;
      }
      var targetInput = document.getElementById('priorityMoneyTarget');
      if (targetInput) {
        targetInput.value = String(loadMoneyTarget(month));
      }
      return loadPriorityData(month);
    }).catch(function (error) {
      console.error(error);
      setSyncNote('Không tải được danh sách kỳ: ' + (error && error.message ? error.message : 'lỗi không xác định'));
      showToast('Không tải được danh sách kỳ.', 'danger');
    });

    loadPriorityMonthlyTotals();
    loadPriorityPaymentPeriods();

    var searchEl = document.getElementById('prioritySearch');
    if (searchEl) {
      searchEl.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') event.preventDefault();
      });
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener('storage', function (event) {
        if (event.key && event.key.indexOf('f88_sheet_cache_') === 0) return;
      });
    }
    if (window.F88Offline && typeof window.F88Offline.flush === 'function') {
      window.F88Offline.flush();
    }
  }

  window.changePriorityMonth = changePriorityMonth;
  window.reloadPriorityData = reloadPriorityData;
  window.savePriorityMoneyTarget = savePriorityMoneyTarget;
  window.renderPriorityList = renderPriorityList;
  window.goToPriorityPage = goToPriorityPage;
  window.togglePriorityCustomer = togglePriorityCustomer;
  window.updatePriorityCustomerField = updatePriorityCustomerField;
  window.renderSourceCustomerSection = renderSourceCustomerSection;
  window.togglePriorityKpiConfig = togglePriorityKpiConfig;
  window.savePriorityKpiSettings = savePriorityKpiSettings;
  window.resetPriorityKpiSettings = resetPriorityKpiSettings;
  window.togglePriorityCaseMode = togglePriorityCaseMode;
  window.changePriorityCaseMinScore = changePriorityCaseMinScore;

  if (window.F88Auth && typeof window.F88Auth.whenReady === 'function') {
    window.F88Auth.whenReady(initPriorityPage);
  } else {
    document.addEventListener('DOMContentLoaded', initPriorityPage);
  }
})();
