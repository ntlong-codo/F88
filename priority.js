(function () {
  var CACHE_PREFIX = 'f88_priority_cache_';
  var CACHE_TTL_MS = 5 * 60 * 1000;
  var MONEY_TARGET_PREFIX = 'f88_priority_money_target_';

  var priorityState = {
    months: [],
    selectedMonth: '',
    allData: [],
    loading: false
  };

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
      totalChecks += count;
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
    var totalRecovery = parseMoneyValue(getField(customer, [
      'TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan', 'Tổng tiền đã thanh toán'
    ]));
    var lastPaymentDate = parseSheetDateValue(getField(customer, ['LAST_DATE', 'Ngay_thanh_toan_cuoi', 'Ngày thanh toán cuối']));
    return {
      noteCase: noteCase,
      bucket: bucket,
      bucketOriginal: bucketOriginal,
      nguon: nguon,
      product: product,
      cif: cif,
      province: province,
      region: region,
      totalRecovery: totalRecovery,
      lastPaymentDate: lastPaymentDate
    };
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

    var score = info.hdScore * 4 + info.timNhaScore * 3 + info.doKhoScore * 2 + dueBoost + coverageBoost + profileBoost;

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
    if (profile.nguon) tags.push({ text: '🔖 ' + profile.nguon, cls: 'bg-light text-dark border-secondary-subtle' });

    var tier = 'tier-normal';
    if (info.hdScore >= 4 || appointmentTodayOrOverdue || planToday) tier = 'tier-hot';
    else if (info.hdScore === 3 || (info.timNhaScore >= 4 && info.doKhoScore >= 3)) tier = 'tier-warm';

    return {
      customer: customer,
      info: info,
      profile: profile,
      checkCount: checkCount,
      score: score,
      dueBoost: dueBoost,
      tags: tags,
      tier: tier,
      appointment: appointment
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
      return raw ? parseMoney(raw) : 0;
    } catch (error) {
      return 0;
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

  function renderMoneyKpi() {
    var month = priorityState.selectedMonth;
    var target = loadMoneyTarget(month);
    var rows = priorityState.allData || [];
    var collected = 0;
    rows.forEach(function (customer) {
      collected += parseMoney(getField(customer, ['So_tien_thanh_toan']));
    });

    var priorityCollected = 0;
    rows.forEach(function (customer) {
      var info = getCustomerStatusInfo(customer);
      if (info.isClassified) priorityCollected += parseMoney(getField(customer, ['So_tien_thanh_toan']));
    });

    var missing = Math.max(0, target - collected);
    var percent = target > 0 ? (collected / target) * 100 : 0;
    var daysLeft = getDaysRemainingInMonth(month);

    var setText = function (id, value) {
      var node = document.getElementById(id);
      if (node) node.textContent = value;
    };
    setText('priorityMoneyTargetText', formatMoney(target));
    setText('priorityMoneyCollected', formatMoney(collected));
    setText('priorityMoneyMissing', target > 0 ? formatMoney(missing) : 'Chưa nhập KPI');
    setText('priorityMoneyPercent', target > 0 ? (Math.round(percent * 10) / 10) + '%' : '--');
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
      } else if (target <= 0) {
        parts.push('Nhập KPI thu tiền để theo dõi còn thiếu bao nhiêu');
      }
      noteEl.textContent = parts.join(' • ');
    }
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
      '<div class="small text-secondary mt-1">Khách chưa phân loại (không vào ưu tiên): <strong>' + unclassifiedCount + '</strong>' +
        ' • Khách đã tất toán: <strong>' + settledCount + '</strong></div>';
  }

  function renderPriorityList() {
    var showSettled = !!document.getElementById('priorityShowSettled')?.checked;
    var keyword = String(document.getElementById('prioritySearch')?.value || '').trim().toLowerCase();
    var stats = computeTargetStats(priorityState.allData);

    var allCandidates = [];
    (priorityState.allData || []).forEach(function (customer) {
      var info = getCustomerStatusInfo(customer);
      if (!info.isClassified) return;
      var evaluated = evaluatePriority(customer, stats);
      evaluated.info = info;
      allCandidates.push(evaluated);
    });

    var activeCandidates = allCandidates.filter(function (item) { return !item.info.isSettled; });
    var sortedActive = activeCandidates.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      var nameA = getField(a.customer, ['Ten_khach_hang']).toLowerCase();
      var nameB = getField(b.customer, ['Ten_khach_hang']).toLowerCase();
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

    renderPrioritySummary(activeCandidates, allCandidates);
    var countEl = document.getElementById('priorityCustomerCount');
    if (countEl) countEl.textContent = String(displayList.length);

    var listEl = document.getElementById('priorityList');
    if (!listEl) return;
    if (!displayList.length) {
      listEl.innerHTML = '<div class="text-center text-muted py-4">Không có khách ưu tiên phù hợp.</div>';
      return;
    }

    listEl.innerHTML = displayList.map(function (item) {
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
      var tagsHtml = item.tags.map(function (tag) {
        return '<span class="badge border ' + tag.cls + ' me-1 mb-1">' + escapeHtml(tag.text) + '</span>';
      }).join('');
      var callHtml = phone
        ? '<a class="btn btn-sm btn-outline-success py-0 px-2" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '">📞 ' + escapeHtml(phone) + '</a>'
        : '<span class="text-muted small">Chưa có SĐT</span>';
      var profile = item.profile || getProfileInfo(c);
      var extraInfoParts = [];
      if (profile.cif) extraInfoParts.push('CIF: ' + escapeHtml(profile.cif));
      if (profile.totalRecovery > 0) extraInfoParts.push('Lũy kế thu: ' + escapeHtml(formatMoney(profile.totalRecovery)));
      if (profile.lastPaymentDate) extraInfoParts.push('TT gần nhất: ' + escapeHtml(profile.lastPaymentDate.toLocaleDateString('vi-VN')));
      if (profile.bucket) extraInfoParts.push('Bucket: ' + escapeHtml(profile.bucket));
      if (profile.region || profile.province) extraInfoParts.push([profile.region, profile.province].filter(Boolean).join(' - '));
      var extraInfoHtml = extraInfoParts.length
        ? '<div class="small text-secondary mb-1">' + extraInfoParts.join(' • ') + '</div>'
        : '';

      return '' +
        '<div class="priority-item ' + item.tier + '">' +
          '<div class="d-flex align-items-start gap-2">' +
            '<span class="priority-rank">#' + item.rank + '</span>' +
            '<div class="flex-grow-1 min-w-0">' +
              '<div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">' +
                '<div class="fw-bold text-primary">' + escapeHtml(name) + (info.isSettled ? ' <span class="badge bg-secondary">Đã tất toán</span>' : '') + '</div>' +
                '<div class="small fw-bold text-success">' + (paid > 0 ? '💵 ' + escapeHtml(formatMoney(paid)) : '<span class="text-muted fw-normal">Chưa thanh toán</span>') + '</div>' +
              '</div>' +
              '<div class="small text-secondary mb-1">HĐ: ' + escapeHtml(soHd) + ' • ' + callHtml + '</div>' +
              '<div class="small text-secondary mb-1">📍 ' + escapeHtml(address) + '</div>' +
              extraInfoHtml +
              '<div class="mb-1">' + tagsHtml + '</div>' +
              '<div class="small text-secondary">' +
                '<span class="me-2">HĐ: <strong>' + escapeHtml(info.hd || '—') + '</strong></span>' +
                '<span class="me-2">Tìm nhà: <strong>' + escapeHtml(info.timNha || '—') + '</strong></span>' +
                '<span class="me-2">Khó: <strong>' + escapeHtml(info.doKho || '—') + '</strong></span>' +
                '<span class="me-2">Check: <strong>' + item.checkCount + ' lần</strong></span>' +
                (appointmentText ? '<span class="me-2">Hẹn: <strong>' + escapeHtml(appointmentText) + '</strong></span>' : '') +
                (planText ? '<span class="me-2">KH: <strong>' + escapeHtml(planText) + '</strong></span>' : '') +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function renderAll() {
    renderKpiCards();
    renderMoneyKpi();
    renderPriorityList();
  }

  function changePriorityMonth(value) {
    var month = normalizeMonthKey(value || '');
    if (!month) return;
    var targetInput = document.getElementById('priorityMoneyTarget');
    if (targetInput) targetInput.value = loadMoneyTarget(month) ? String(loadMoneyTarget(month)) : '';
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
        var saved = loadMoneyTarget(month);
        targetInput.value = saved ? String(saved) : '';
      }
      return loadPriorityData(month);
    }).catch(function (error) {
      console.error(error);
      setSyncNote('Không tải được danh sách kỳ: ' + (error && error.message ? error.message : 'lỗi không xác định'));
      showToast('Không tải được danh sách kỳ.', 'danger');
    });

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

  if (window.F88Auth && typeof window.F88Auth.whenReady === 'function') {
    window.F88Auth.whenReady(initPriorityPage);
  } else {
    document.addEventListener('DOMContentLoaded', initPriorityPage);
  }
})();
