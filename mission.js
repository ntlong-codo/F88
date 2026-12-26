(function () {
  var MISSION_CACHE_PREFIX = 'f88_mission_cache_';
  var PHOTO_PREFIX = 'f88_mission_photo_';
  var AP_CACHE_KEY = 'f88_ap_list_cache_v1';
  var ROUTE_CACHE_KEY = 'f88_mission_route_v1';
  var WORKING_CACHE_KEY = 'f88_mission_working_v1';
  var BIG_CONTRACT_MIN = 50000000;

  var state = {
    months: [],
    selectedMonth: '',
    allData: [],
    apNew: [],
    apOld: [],
    paymentPeriodsData: null,
    userLocation: null,
    intervalMinutes: 40,
    maxStops: 20,
    startByGps: true,
    includeUpcomingAppt: false,
    preferHamlet: true,
    preferCommune: false,
    bigContractMode: 'off',
    caseMode: 'off',
    stayInAnchor: false,
    gomAddedCount: 0,
    bigContractCount: 0,
    anchorSkipCount: 0,
    anchorKeepLabels: [],
    startHamlet: '',
    startCommune: '',
    startLabel: '',
    middayHamlet: '',
    middayCommune: '',
    middayLabel: '',
    endHamlet: '',
    endCommune: '',
    endLabel: '',
    hamletOptions: [],
    waypointCatalog: [],
    stops: [],
    routeBuilt: false,
    routeDistanceKm: 0,
    expandedRow: null,
    pendingResort: false,
    startTime: null,
    map: null,
    mapLayer: null,
    userMarker: null,
    countdownTimer: null,
    checkedTodayOpen: true,
    checkedTodayStops: [],
    workingEntries: [],
    workingOpen: true,
    history: { yesterday: createHistoryBucket(), dayBefore: createHistoryBucket() },
    historyMonthRows: {}
  };

  function createHistoryBucket() {
    return { open: false, loaded: false, loading: false, items: [], source: '', note: '', dateKey: '' };
  }

  function normalizeMonthKey(value) {
    var text = String(value || '').trim();
    if (!text) return '';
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
    var s = String(value || '');
    return s.length < 2 ? '0' + s : s;
  }

  function formatMonthLabel(monthKey) {
    var key = normalizeMonthKey(monthKey || '');
    var m = key.match(/^(\d{2})(\d{4})$/);
    if (!m) return key || '---';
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
    var closeBtn = toast.querySelector('button');
    if (closeBtn) closeBtn.addEventListener('click', function () { toast.remove(); });
    container.appendChild(toast);
    setTimeout(function () { toast.remove(); }, 10000);
  }
  window.showToast = showToast;

  function setMissionCriteriaOpen(open) {
    var body = document.getElementById('missionCriteriaBody');
    var btn = document.getElementById('missionCriteriaToggleBtn');
    if (!body) return;
    body.classList.toggle('d-none', !open);
    if (btn) btn.textContent = open ? '▴ Thu gọn tiêu chí' : '▾ Mở tiêu chí';
  }

  function toggleMissionCriteria() {
    var body = document.getElementById('missionCriteriaBody');
    if (!body) return;
    setMissionCriteriaOpen(body.classList.contains('d-none'));
  }

  function getField(row, names) {
    if (!row) return '';
    for (var i = 0; i < names.length; i++) {
      var key = names[i];
      if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined && row[key] !== null && String(row[key]).trim() !== '') {
        return row[key];
      }
    }
    var lower = {};
    Object.keys(row).forEach(function (k) { lower[String(k).toLowerCase()] = row[k]; });
    for (var j = 0; j < names.length; j++) {
      var v = lower[String(names[j]).toLowerCase()];
      if (v !== undefined && v !== null && String(v).trim() !== '') return v;
    }
    return '';
  }
  function toText(v) { return String(v == null ? '' : v).trim(); }

  function parseMoney(v) {
    if (v === undefined || v === null) return 0;
    if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
    var n = Number(String(v).replace(/[^\d-]/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  // Giá trị "hợp đồng vay" ước tính: dư nợ gốc + lũy kế đã thanh toán (sheet không có cột số tiền vay ban đầu).
  function getContractLoanValue(customer) {
    var debt = parseMoney(getField(customer, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no', 'Dư nợ gốc']));
    var paid = parseMoney(getField(customer, ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)', 'Tong_tien_da_thanh_toan']));
    return debt + paid;
  }

  function normalizePlace(v) {
    return String(v == null ? '' : v)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .toLowerCase().replace(/[^a-z0-9]/g, '');
  }

  function normalizeCommune(v) {
    var s = String(v == null ? '' : v)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .trim().toLowerCase();
    s = s.replace(/^(xa|phuong|thi tran|tt|p)[\s.,]+/i, '');
    return s.replace(/[^a-z0-9]/g, '');
  }

  function parseDate(value) {
    if (window.F88Priority && typeof window.F88Priority.parseDate === 'function') {
      return window.F88Priority.parseDate(value);
    }
    return null;
  }

  function dateOnly(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function isSameToday(d) {
    if (!d) return false;
    var t = dateOnly(new Date());
    var x = dateOnly(d);
    return x.getTime() === t.getTime();
  }
  function formatDateKey(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function formatDateDisplay(d) {
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function getHistoryDate(type) {
    var d = dateOnly(new Date());
    d.setDate(d.getDate() - (type === 'dayBefore' ? 2 : 1));
    return d;
  }
  function normalizeContract(value) {
    return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  }
  function normalizeCustomerName(value) {
    return String(value == null ? '' : value).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function parseGpsCoord(raw) {
    if (!raw) return null;
    var value = String(raw).trim().replace(/^gps\s*[:=]\s*/i, '').replace(/[()|]/g, function (c) { return c === '|' ? ',' : ''; });
    var m = value.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    var lat = Number(m[1]);
    var lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    return { lat: lat, lng: lng };
  }

  function buildGpsExtraList(customer) {
    var list = [];
    for (var i = 1; i <= 5; i++) {
      var field = 'GPS_' + i;
      var raw = toText(getField(customer, [field]));
      list.push({ index: i, field: field, label: 'GPS ' + i, raw: raw, coord: parseGpsCoord(raw) });
    }
    return list;
  }

  function ensureLocGpsExtra(loc, customer) {
    if (!loc) return [];
    if (!Array.isArray(loc.gpsExtra) || !loc.gpsExtra.length) {
      loc.gpsExtra = customer ? buildGpsExtraList(customer) : buildGpsExtraList({});
    }
    return loc.gpsExtra;
  }

  function getLocExplicitCoord(loc) {
    if (!loc) return null;
    if (loc.gpsChinh) return loc.gpsChinh;
    var extras = loc.gpsExtra || [];
    for (var i = 0; i < extras.length; i++) {
      if (extras[i] && extras[i].coord) return extras[i].coord;
    }
    return loc.gpsApNew || loc.gpsApOld || null;
  }

  // Thứ tự ưu tiên điểm đến: GPS chính -> GPS 1..5 -> GPS ấp mới/cũ -> ấp.
  function getLocDestination(loc, hInfo) {
    loc = loc || {};
    if (loc.gpsChinh) return { coord: loc.gpsChinh, label: 'GPS chính', approx: false };
    var extras = loc.gpsExtra || [];
    for (var i = 0; i < extras.length; i++) {
      if (extras[i] && extras[i].coord) return { coord: extras[i].coord, label: extras[i].label || ('GPS ' + (i + 1)), approx: false };
    }
    if (loc.gpsApNew) return { coord: loc.gpsApNew, label: 'GPS ấp mới', approx: false };
    if (loc.gpsApOld) return { coord: loc.gpsApOld, label: 'GPS ấp cũ', approx: false };
    if (hInfo && hInfo.coord) {
      var label;
      if (hInfo.approx) {
        label = hInfo.approxCommuneCenter
          ? (hInfo.noAp ? 'Chưa có ấp – trung tâm xã' : 'Ấp kế chưa GPS – trung tâm xã')
          : 'Ấp kế chưa GPS';
      } else {
        label = 'GPS ấp';
      }
      return { coord: hInfo.coord, label: label, approx: true };
    }
    return { coord: null, label: 'Chưa có GPS', approx: false };
  }

  function applyStopDestinationFromLoc(stop) {
    if (!stop) return;
    var dest = getLocDestination(stop.loc || {}, stop.hamletInfo || null);
    stop.coord = dest.coord;
    stop.coordLabel = dest.label;
    stop.coordApprox = !!dest.approx;
  }

  function haversineKm(a, b) {
    if (!a || !b) return 0;
    var R = 6371;
    var dLat = (b.lat - a.lat) * Math.PI / 180;
    var dLng = (b.lng - a.lng) * Math.PI / 180;
    var lat1 = a.lat * Math.PI / 180;
    var lat2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function formatKm(v) {
    return (Number(v) || 0).toFixed(1) + ' km';
  }

  function formatMoney(v) {
    return Math.round(Number(v) || 0).toLocaleString('vi-VN') + ' đ';
  }

  function formatTime(date) {
    return pad2(date.getHours()) + ':' + pad2(date.getMinutes());
  }

  function getCustomerRowIndex(customer, fallback) {
    var idx = Number(customer && (customer.rowIndex != null ? customer.rowIndex : customer['rowIndex']));
    if (Number.isFinite(idx) && idx > 0) return idx;
    return Number(fallback) || 0;
  }

  function getCustomerCheckCount(customer) {
    var raw = toText(getField(customer, ['So_lan_check', 'solancheck']));
    var count = raw === '' ? 0 : Math.max(0, Math.floor(Number(raw) || 0));
    if (count === 0) {
      if (toText(getField(customer, ['Check_GPS'])) || toText(getField(customer, ['Check_Ao']))) count = 1;
    }
    return count;
  }

  // Check GPS ở kỳ nào cũng có giá trị vĩnh viễn: lần sau check ảo thì khách vẫn là "thật" và "đã tìm ra nhà".
  function getCustomerCheckTypeInfo(customer) {
    var hasAo = toText(getField(customer, ['Check_Ao'])) !== '';
    var shared = (window.F88Check && typeof window.F88Check.getInfo === 'function') ? window.F88Check.getInfo(customer) : null;
    var isReal = toText(getField(customer, ['Check_GPS', 'GPS_Chinh', 'Gps_Uu_Tien'])) !== '' || !!(shared && shared.isReal);
    if (shared) hasAo = hasAo || shared.hasAo;
    var total = getCustomerCheckCount(customer);
    return {
      total: total,
      hasAo: hasAo,
      hasGps: isReal,
      isReal: isReal,
      houseFound: isReal,
      onlyAo: hasAo && !isReal,
      typeText: isReal ? (hasAo ? 'GPS thật (có check ảo kèm)' : 'GPS thật') : (hasAo ? 'Ảo' : '')
    };
  }

  function getCheckDateKey(customer) {
    var checkDate = parseDate(getField(customer, ['Check_Time']));
    return checkDate ? formatDateKey(checkDate) : '';
  }

  function isCheckedOnDate(customer, dateKey) {
    if (!dateKey) return false;
    return getCheckDateKey(customer) === dateKey;
  }

  function todayKey() {
    return formatDateKey(dateOnly(new Date()));
  }

  function hasCheckedToday(customer) {
    return isCheckedOnDate(customer, todayKey());
  }

  function applyPaymentPeriodsToRows(rows, periodsData) {
    if (!Array.isArray(rows) || !rows.length || !periodsData) return;
    var byContract = periodsData.byContract || {};
    var byCif = periodsData.byCif || {};
    var byName = periodsData.byName || {};
    rows.forEach(function (customer) {
      delete customer.So_ky_da_dong;
      var contract = toText(getField(customer, ['so_hd'])).toUpperCase().replace(/[^A-Z0-9]/g, '');
      var cif = toText(getField(customer, ['CIF_CODE', 'CIF'])).toUpperCase().replace(/[^A-Z0-9]/g, '');
      var name = toText(getField(customer, ['Ten_khach_hang'])).toLowerCase().replace(/\s+/g, ' ');
      var count = null;
      if (contract && byContract[contract] !== undefined) count = byContract[contract];
      else if (cif && byCif[cif] !== undefined) count = byCif[cif];
      else if (name && byName[name] !== undefined) count = byName[name];
      if (count !== null) customer.So_ky_da_dong = count;
    });
  }

  function readApCache() {
    try {
      var raw = localStorage.getItem(AP_CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.apNew) || !Array.isArray(parsed.apOld)) return null;
      return parsed;
    } catch (e) { return null; }
  }

  function writeApCache(apNew, apOld) {
    try {
      localStorage.setItem(AP_CACHE_KEY, JSON.stringify({ updatedAt: Date.now(), apNew: apNew || [], apOld: apOld || [] }));
    } catch (e) {}
  }

  function readMissionCache(month) {
    try {
      var raw = localStorage.getItem(MISSION_CACHE_PREFIX + month);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && Array.isArray(parsed.data) ? parsed : null;
    } catch (e) { return null; }
  }

  function writeMissionCache() {
    try {
      localStorage.setItem(MISSION_CACHE_PREFIX + state.selectedMonth, JSON.stringify({
        updatedAt: Date.now(),
        data: state.allData,
        apNew: state.apNew,
        apOld: state.apOld,
        paymentPeriodsData: state.paymentPeriodsData
      }));
    } catch (e) {}
  }

  function setSelectValue(id, value) {
    var el = document.getElementById(id);
    if (el) el.value = value;
  }

  function saveMissionRoute() {
    if (!state.routeBuilt) return;
    try {
      var payload = {
        selectedMonth: state.selectedMonth,
        intervalMinutes: state.intervalMinutes,
        maxStops: state.maxStops,
        startByGps: state.startByGps,
        includeUpcomingAppt: state.includeUpcomingAppt,
        preferHamlet: state.preferHamlet,
        preferCommune: state.preferCommune,
        bigContractMode: state.bigContractMode,
        caseMode: state.caseMode,
        stayInAnchor: state.stayInAnchor,
        gomAddedCount: state.gomAddedCount || 0,
        bigContractCount: state.bigContractCount || 0,
        anchorSkipCount: state.anchorSkipCount || 0,
        anchorKeepLabels: state.anchorKeepLabels || [],
        startHamlet: state.startHamlet,
        startCommune: state.startCommune,
        startLabel: state.startLabel,
        middayHamlet: state.middayHamlet,
        middayCommune: state.middayCommune,
        middayLabel: state.middayLabel,
        endHamlet: state.endHamlet,
        endCommune: state.endCommune,
        endLabel: state.endLabel,
        startTimeMs: state.startTime ? state.startTime.getTime() : null,
        routeDistanceKm: state.routeDistanceKm || 0,
        hamletOptions: state.hamletOptions || [],
        waypointCatalog: state.waypointCatalog || [],
        stops: (state.stops || []).map(function (s) {
          return {
            rowIndex: s.rowIndex,
            name: s.name,
            noteText: s.noteText,
            hamletKey: s.hamletKey,
            hamletInfo: s.hamletInfo,
            loc: s.loc,
            coord: s.coord,
            coordLabel: s.coordLabel,
            coordApprox: s.coordApprox,
            score: s.score,
            routeScore: s.routeScore,
            checkCount: s.checkCount,
            contractValue: s.contractValue || 0,
            isBigContract: !!s.isBigContract,
            caseScore: s.caseScore === undefined ? null : s.caseScore,
            caseTierKey: s.caseTierKey || '',
            caseTierLabel: s.caseTierLabel || '',
            caseTierCls: s.caseTierCls || '',
            casePull: !!s.casePull,
            isNew: s.isNew,
            isCollect: s.isCollect,
            isCheckExtra: s.isCheckExtra,
            checkedToday: !!s.checkedToday,
            appointmentTodayOrOverdue: s.appointmentTodayOrOverdue,
            appointmentUpcoming: s.appointmentUpcoming,
            appointmentDateText: s.appointmentDateText,
            planToday: s.planToday,
            typeLabel: s.typeLabel,
            gomAdded: !!s.gomAdded,
            order: s.order,
            colorClass: s.colorClass,
            plannedTimeMs: s.plannedTime ? s.plannedTime.getTime() : null,
            plannedText: s.plannedText,
            hamletStopCount: s.hamletStopCount,
            customer: s.customer
          };
        })
      };
      localStorage.setItem(ROUTE_CACHE_KEY, JSON.stringify(payload));
    } catch (e) {}
  }

  function clearMissionRouteCache() {
    try { localStorage.removeItem(ROUTE_CACHE_KEY); } catch (e) {}
  }

  function restoreMissionRoute(monthKey) {
    try {
      var raw = localStorage.getItem(ROUTE_CACHE_KEY);
      if (!raw) return false;
      var saved = JSON.parse(raw);
      if (!saved || saved.selectedMonth !== monthKey || !Array.isArray(saved.stops)) return false;
      state.intervalMinutes = 40;
      state.maxStops = saved.maxStops != null ? Number(saved.maxStops) : 20;
      state.startByGps = !!saved.startByGps;
      state.includeUpcomingAppt = !!saved.includeUpcomingAppt;
      state.preferHamlet = saved.preferHamlet !== undefined ? !!saved.preferHamlet : true;
      state.preferCommune = !!saved.preferCommune;
      state.bigContractMode = saved.bigContractMode || 'off';
      state.caseMode = ['off', 'add', 'only'].indexOf(saved.caseMode) !== -1 ? saved.caseMode : 'off';
      state.stayInAnchor = !!saved.stayInAnchor;
      state.gomAddedCount = Number(saved.gomAddedCount) || 0;
      state.startHamlet = saved.startHamlet || '';
      state.startCommune = saved.startCommune || '';
      state.startLabel = saved.startLabel || '';
      state.middayHamlet = saved.middayHamlet || '';
      state.middayCommune = saved.middayCommune || '';
      state.middayLabel = saved.middayLabel || '';
      state.endHamlet = saved.endHamlet || '';
      state.endCommune = saved.endCommune || '';
      state.endLabel = saved.endLabel || '';
      state.hamletOptions = Array.isArray(saved.hamletOptions) ? saved.hamletOptions : [];
      state.waypointCatalog = Array.isArray(saved.waypointCatalog) ? saved.waypointCatalog : [];
      state.routeDistanceKm = Number(saved.routeDistanceKm) || 0;
      state.startTime = saved.startTimeMs ? new Date(saved.startTimeMs) : new Date();
      setSelectValue('missionIntervalSelect', String(state.intervalMinutes));
      setSelectValue('missionMaxStops', String(state.maxStops));
      var cbStart = document.getElementById('missionStartByGps');
      if (cbStart) cbStart.checked = state.startByGps;
      var cbAppt = document.getElementById('missionIncludeUpcomingAppt');
      if (cbAppt) cbAppt.checked = state.includeUpcomingAppt;
      var cbHamlet = document.getElementById('missionPreferHamlet');
      if (cbHamlet) cbHamlet.checked = state.preferHamlet;
      var cbCommune = document.getElementById('missionPreferCommune');
      if (cbCommune) cbCommune.checked = state.preferCommune;
      var cbAnchor = document.getElementById('missionStayInAnchor');
      if (cbAnchor) cbAnchor.checked = state.stayInAnchor;
      setSelectValue('missionBigContract', state.bigContractMode);
      setSelectValue('missionCaseMode', state.caseMode);
      syncMissionCaseControls();
      var byRow = {};
      state.allData.forEach(function (c, idx) { byRow[String(getCustomerRowIndex(c, idx + 2))] = c; });
      ensureMissionLocationMaps();
      var restoreTodayKey = todayKey();
      var restoredStops = saved.stops.map(function (s) {
        var fresh = byRow[String(s.rowIndex)];        if (fresh) {
          s.customer = fresh;
          var freshLoc = (state.locationByIndex || {})[s.rowIndex];
          if (freshLoc) {
            s.loc = freshLoc;
            s.hamletInfo = (state.hamletInfos || {})[freshLoc.hamletKey] || s.hamletInfo;
            applyStopDestinationFromLoc(s);
          }
        }
        s.plannedTime = s.plannedTimeMs ? new Date(s.plannedTimeMs) : null;
        // Ưu tiên thời gian Check_Time thực tế trong dữ liệu, không tin cờ đã lưu trong tuyến.
        if (fresh) s.checkedToday = isCheckedOnDate(fresh, restoreTodayKey);
        else if (s.checkedToday == null) s.checkedToday = false;
        if (s.score == null) s.score = 0;
        if (s.routeScore == null) s.routeScore = s.score;
        if (fresh) {
          s.contractValue = getContractLoanValue(fresh);
          s.isBigContract = s.contractValue >= BIG_CONTRACT_MIN;
        }
        if (s.checkedToday) {
          s.typeLabel = '✅ Đã check hôm nay';
          s.colorClass = 'route-label-checked';
          s.order = '';
          s.plannedTime = null;
          s.plannedText = 'Đã check';
          s.hamletStopCount = 1;
        }
        return s;
      });
      state.stops = restoredStops.filter(function (s) { return !s.checkedToday; })
        .concat(restoredStops.filter(function (s) { return s.checkedToday; }));
      state.routeBuilt = true;
      state.expandedRow = null;
      state.pendingResort = false;
      state.bigContractCount = state.stops.filter(function (s) { return !!s.isBigContract; }).length;
      state.anchorKeepLabels = Array.isArray(saved.anchorKeepLabels) ? saved.anchorKeepLabels : [];
      state.anchorSkipCount = Number(saved.anchorSkipCount) || 0;
      updateMissionGomNote();
      refreshMissionWaypointControls();
      renderMissionStats();
      renderMissionList();
      renderMissionMap();
      updateNextCheckInfo();
      setMissionCriteriaOpen(false);
      return true;
    } catch (e) {
      console.warn('Không khôi phục được tuyến đã lập:', e);
      return false;
    }
  }

  function afterMissionDataLoaded() {
    loadMissionWorkingSet(state.selectedMonth);
    if (restoreMissionRoute(state.selectedMonth)) return;
    state.stops = [];
    state.routeBuilt = false;
    state.routeDistanceKm = 0;
    state.startTime = null;
    buildMission({ controlsOnly: true });
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    setMissionCriteriaOpen(true);
  }

  function setNote(text) {
    var el = document.getElementById('missionSyncNote');
    if (el) el.textContent = text;
  }

  function setText(id, text) {
    var el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function getCurrentMonthKey() {
    var now = new Date();
    return pad2(now.getMonth() + 1) + String(now.getFullYear());
  }

  function pickDefaultMonth(months) {
    var cur = getCurrentMonthKey();
    if (months.indexOf(cur) !== -1) return cur;
    return months[0] || '';
  }

  function loadMonths() {
    return window.F88_API.fetch('getMonths').then(function (res) {
      var months = res && Array.isArray(res.months) ? res.months : [];
      state.months = months;
      var select = document.getElementById('missionMonthSelect');
      if (select) {
        select.innerHTML = '';
        months.forEach(function (m) {
          var opt = document.createElement('option');
          opt.value = m;
          opt.textContent = 'Kỳ ' + m + ' (' + formatMonthLabel(m) + ')';
          select.appendChild(opt);
        });
      }
      return months;
    });
  }

  function loadMissionData(month) {
    state.selectedMonth = normalizeMonthKey(month || '');
    state.startTime = null;
    state.hamletInfos = null;
    state.locationByIndex = null;
    resetMissionHistory();
    var badge = document.getElementById('missionMonthBadge');
    if (badge) badge.textContent = 'Kỳ: ' + formatMonthLabel(state.selectedMonth);
    var select = document.getElementById('missionMonthSelect');
    if (select && state.selectedMonth) select.value = state.selectedMonth;
    setNote('Đang tải dữ liệu nhiệm vụ...');
    var btn = document.getElementById('missionReloadBtn');
    if (btn) btn.disabled = true;
    var monthKey = state.selectedMonth;
    return Promise.all([
      window.F88_API.fetch('getData', { month: monthKey }),
      window.F88_API.fetch('getApData').then(function (res) {
        if (res && (Array.isArray(res.ap_new) || Array.isArray(res.ap_old))) {
          writeApCache(res.ap_new || [], res.ap_old || []);
          return res;
        }
        var cached = readApCache();
        return cached ? { ap_new: cached.apNew, ap_old: cached.apOld } : {};
      }).catch(function () {
        var cached = readApCache();
        return cached ? { ap_new: cached.apNew, ap_old: cached.apOld } : {};
      }),
      window.F88_API.fetch('paymentPeriods').catch(function () { return {}; })
    ]).then(function (results) {
      var dataRes = results[0] || {};
      var apRes = results[1] || {};
      var periodRes = results[2] || {};
      state.allData = Array.isArray(dataRes.data) ? dataRes.data : [];
      state.apNew = Array.isArray(apRes.ap_new) ? apRes.ap_new : [];
      state.apOld = Array.isArray(apRes.ap_old) ? apRes.ap_old : [];
      if ((!state.apNew.length && !state.apOld.length)) {
        var cachedAp = readApCache();
        if (cachedAp) {
          state.apNew = cachedAp.apNew || [];
          state.apOld = cachedAp.apOld || [];
        }
      }
      if (periodRes && periodRes.success !== false && periodRes.byContract) {
        state.paymentPeriodsData = periodRes;
        applyPaymentPeriodsToRows(state.allData, periodRes);
      } else {
        state.paymentPeriodsData = null;
      }
      writeMissionCache();
      setNote('Đã tải ' + state.allData.length + ' khách • ' + formatTime(new Date()));
      afterMissionDataLoaded();
    }).catch(function (error) {
      console.error(error);
      var cached = readMissionCache(monthKey);
      if (cached) {
        state.allData = cached.data || [];
        state.apNew = cached.apNew || [];
        state.apOld = cached.apOld || [];
        state.paymentPeriodsData = cached.paymentPeriodsData || null;
        applyPaymentPeriodsToRows(state.allData, state.paymentPeriodsData);
        setNote('Mất kết nối: đang dùng dữ liệu lưu trên máy.');
        afterMissionDataLoaded();
      } else {
        setNote('Không tải được dữ liệu: ' + (error && error.message ? error.message : 'lỗi không xác định'));
        showToast('Không tải được dữ liệu nhiệm vụ.', 'danger');
      }
    }).finally(function () {
      if (btn) btn.disabled = false;
    });
  }

  function locateMissionUser(showMessage) {
    var textEl = document.getElementById('missionLocationText');
    if (!navigator.geolocation) {
      if (textEl) textEl.textContent = '📍 Trình duyệt không hỗ trợ định vị GPS.';
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      navigator.geolocation.getCurrentPosition(function (pos) {
        state.userLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (textEl) textEl.textContent = '📍 Vị trí hiện tại: ' + state.userLocation.lat.toFixed(5) + ', ' + state.userLocation.lng.toFixed(5);
        if (showMessage !== false) showToast('Đã lấy vị trí hiện tại.', 'success');
        if (state.map) renderMissionMap();
        resolve(state.userLocation);
      }, function () {
        if (textEl) textEl.textContent = '📍 Không lấy được vị trí hiện tại (vẫn lập tuyến theo ấp).';
        if (showMessage !== false) showToast('Không lấy được vị trí hiện tại.', 'warning');
        resolve(null);
      }, { enableHighAccuracy: true, timeout: 12000 });
    });
  }

  // ---------- AP / hamlet GPS resolution ----------
  function buildKnownApEntries() {
    var entries = [];
    function upsertEntry(name, commune, coord) {
      if (!name) return;
      var norm = normalizePlace(name);
      if (!norm) return;
      var communeNorm = normalizeCommune(commune || '');
      var existing = entries.find(function (e) { return e.norm === norm && e.communeNorm === communeNorm; }) ||
        entries.find(function (e) { return e.norm === norm && !e.communeNorm; }) ||
        entries.find(function (e) { return e.norm === norm; });
      if (existing) {
        if (!existing.coord && coord) existing.coord = coord;
        if (!existing.commune && commune) { existing.commune = commune; existing.communeNorm = communeNorm; }
      } else {
        entries.push({ name: name, norm: norm, commune: commune || '', communeNorm: communeNorm, coord: coord || null });
      }
    }
    function addRows(rows) {
      (rows || []).forEach(function (row) {
        var name = toText(getField(row, ['ap', 'AP']));
        var commune = toText(getField(row, ['xaphuong', 'Xa', 'xa', 'commune']));
        var coord = parseGpsCoord(getField(row, ['gps', 'GPS', 'Gps']));
        upsertEntry(name, commune, coord);
      });
    }
    addRows(state.apNew);
    addRows(state.apOld);
    state.allData.forEach(function (c) {
      var commune = toText(getField(c, ['WARD_HO_KHAU'])) || toText(getField(c, ['WARD_TAM_TRU']));
      var apNew = toText(getField(c, ['WARD_HO_KHAU_AP_NEW']));
      var apOld = toText(getField(c, ['WARD_HO_KHAU_AP_OLD']));
      var gNew = parseGpsCoord(getField(c, ['GPS_AP_NEW']));
      var gOld = parseGpsCoord(getField(c, ['GPS_AP_OLD']));
      upsertEntry(apNew, commune, gNew);
      upsertEntry(apOld, commune, gOld);
    });
    return entries;
  }

  function findKnownAp(entries, name) {
    var norm = normalizePlace(name);
    if (!norm) return null;
    var exact = entries.find(function (e) { return e.norm === norm; });
    if (exact) return exact;
    var firstPart = normalizePlace(String(name || '').split(',')[0]);
    if (firstPart && firstPart.length >= 2) {
      var partMatch = entries.find(function (e) { return e.norm === firstPart; });
      if (partMatch) return partMatch;
    }
    var best = null;
    entries.forEach(function (e) {
      if (e.norm.length < 3 || norm.length < 3) return;
      if (norm.indexOf(e.norm) !== -1 || e.norm.indexOf(norm) !== -1) {
        if (!best || e.norm.length > best.norm.length) best = e;
      }
    });
    return best;
  }

  function findNearestEntries(fromCoord, entries) {
    if (!fromCoord) return entries.filter(function (e) { return !!e.coord; });
    return entries.filter(function (e) { return !!e.coord; }).slice().sort(function (a, b) {
      return haversineKm(fromCoord, a.coord) - haversineKm(fromCoord, b.coord);
    });
  }

  function buildCustomerLocationInfo(customer, knownEntries, hamletInfos) {
    var apNewRaw = toText(getField(customer, ['WARD_HO_KHAU_AP_NEW']));
    var apOldRaw = toText(getField(customer, ['WARD_HO_KHAU_AP_OLD']));
    var xaRaw = toText(getField(customer, ['WARD_HO_KHAU'])) || toText(getField(customer, ['WARD_TAM_TRU']));
    var primaryAp = apNewRaw || apOldRaw || xaRaw || 'Chưa rõ ấp';
    var hamletKey = normalizePlace((apNewRaw || apOldRaw || xaRaw) + '|' + xaRaw);
    var known = findKnownAp(knownEntries, apNewRaw) || findKnownAp(knownEntries, apOldRaw) || findKnownAp(knownEntries, xaRaw);

    if (!hamletInfos[hamletKey]) {
      var display = primaryAp;
      if (apNewRaw && apOldRaw && normalizePlace(apNewRaw) !== normalizePlace(apOldRaw)) {
        display = apNewRaw + ' (cũ: ' + apOldRaw + ')';
      }
      if (xaRaw && normalizePlace(xaRaw) !== normalizePlace(primaryAp)) display += ' • ' + xaRaw;
      var isNoAp = !apNewRaw && !apOldRaw;
      if (isNoAp && xaRaw) display = 'Chưa có ấp • ' + xaRaw;
      hamletInfos[hamletKey] = {
        key: hamletKey,
        name: primaryAp,
        label: display,
        noAp: isNoAp,
        commune: xaRaw,
        communeNorm: normalizeCommune(xaRaw),
        coord: known && known.coord ? known.coord : null,
        source: known && known.coord ? 'AP' : ''
      };
    }
    return { apNew: apNewRaw, apOld: apOldRaw, xa: xaRaw, hamletKey: hamletKey, gpsChinh: parseGpsCoord(getField(customer, ['GPS_Chinh'])), gpsExtra: buildGpsExtraList(customer), gpsApNew: parseGpsCoord(getField(customer, ['GPS_AP_NEW'])), gpsApOld: parseGpsCoord(getField(customer, ['GPS_AP_OLD'])) };
  }

  function resolveHamletCoordinates(knownEntries, hamletInfos, locationByIndex) {
    var entriesWithCoord = knownEntries.filter(function (e) { return !!e.coord; });
    // Bổ sung tọa độ ấp từ chính khách trong ấp (trung bình các GPS khách có).
    Object.keys(hamletInfos).forEach(function (key) {
      var info = hamletInfos[key];
      if (info.coord) return;
      var points = [];
      Object.keys(locationByIndex).forEach(function (rowKey) {
        var loc = locationByIndex[rowKey];
        if (loc.hamletKey !== key) return;
        var p = getLocExplicitCoord(loc);
        if (p) points.push(p);
      });
      if (points.length) {
        info.coord = {
          lat: points.reduce(function (s, p) { return s + p.lat; }, 0) / points.length,
          lng: points.reduce(function (s, p) { return s + p.lng; }, 0) / points.length
        };
        info.source = 'centroid khách';
      }
    });
    // Tính vị trí trung tâm từng xã từ các ấp/khách đã biết tọa độ.
    var communePoints = {};
    function addCommunePoint(communeNorm, coord) {
      if (!communeNorm || !coord) return;
      if (!communePoints[communeNorm]) communePoints[communeNorm] = { lat: 0, lng: 0, count: 0 };
      communePoints[communeNorm].lat += coord.lat;
      communePoints[communeNorm].lng += coord.lng;
      communePoints[communeNorm].count += 1;
    }
    knownEntries.forEach(function (e) { addCommunePoint(e.communeNorm, e.coord); });
    Object.keys(locationByIndex).forEach(function (rowKey) {
      var loc = locationByIndex[rowKey];
      var info = hamletInfos[loc.hamletKey];
      var cn = info ? info.communeNorm : '';
      var p = getLocExplicitCoord(loc);
      addCommunePoint(cn, p);
    });

    // Ấp chưa có GPS / vùng chưa có ấp: ưu tiên dùng vị trí trung tâm xã.
    Object.keys(hamletInfos).forEach(function (key) {
      var info = hamletInfos[key];
      if (info.coord) return;
      var center = info.communeNorm ? communePoints[info.communeNorm] : null;
      if (center && center.count) {
        info.coord = { lat: center.lat / center.count, lng: center.lng / center.count };
        info.approx = true;
        info.approxCommuneCenter = true;
        info.approxNeighbor = '';
        info.source = info.noAp ? 'Chưa có ấp – trung tâm xã' : 'Ấp kế chưa GPS – trung tâm xã';
        return;
      }
      var ref = state.userLocation;
      if (!ref) {
        Object.keys(locationByIndex).forEach(function (rowKey) {
          if (ref) return;
          var loc = locationByIndex[rowKey];
          if (loc.hamletKey === key) return;
          var p = getLocExplicitCoord(loc);
          if (p) ref = p;
        });
      }
      if (ref) {
        var nearest = findNearestEntries(ref, entriesWithCoord)[0];
        if (nearest) {
          info.coord = { lat: nearest.coord.lat, lng: nearest.coord.lng };
          info.approx = true;
          info.approxNeighbor = nearest.name;
          info.approxSameCommune = false;
          info.source = 'Ấp kế chưa GPS (gần ' + nearest.name + ')';
          return;
        }
      }
      // Không có cả vị trí tham chiếu: lấy trung bình các ấp đã biết (không lấy ấp đầu danh sách).
      if (entriesWithCoord.length) {
        var avgLat = entriesWithCoord.reduce(function (s, e) { return s + e.coord.lat; }, 0) / entriesWithCoord.length;
        var avgLng = entriesWithCoord.reduce(function (s, e) { return s + e.coord.lng; }, 0) / entriesWithCoord.length;
        info.coord = { lat: avgLat, lng: avgLng };
        info.approx = true;
        info.approxCommuneCenter = false;
        info.approxNeighbor = '';
        info.source = 'Ấp kế chưa GPS – trung tâm các ấp đã biết';
      }
    });
  }

  // ---------- Route planning ----------
  function isBeforeCoverageDeadline(monthKey) {
    var m = normalizeMonthKey(monthKey || '').match(/^(\d{2})(\d{4})$/);
    if (!m) return false;
    var now = new Date();
    if (Number(m[1]) !== now.getMonth() + 1 || Number(m[2]) !== now.getFullYear()) return false;
    return now.getDate() < 20;
  }

  function buildCoverageContext() {
    var rows = state.allData || [];
    var total = rows.length;
    var checked = 0, totalChecks = 0;
    rows.forEach(function (c) {
      var n = getCustomerCheckCount(c);
      if (n > 0) checked += 1;
      totalChecks += Math.min(n, 2);
    });
    var covTarget = total > 0 ? Math.ceil(total * 0.95) : 0;
    var spinTarget = total > 0 ? Math.ceil(total * 1.5) : 0;
    return {
      coverageNeeded: Math.max(0, covTarget - checked),
      spinNeeded: Math.max(0, spinTarget - totalChecks),
      beforeDeadline: isBeforeCoverageDeadline(state.selectedMonth)
    };
  }

  function orderHamlets(keys, coordsByKey, startPoint, startKey, middayKey, endKey) {
    var remaining = {};
    keys.forEach(function (k) { remaining[k] = true; });
    var result = [];
    var current = startPoint || (startKey && coordsByKey[startKey]) || (keys[0] ? coordsByKey[keys[0]] : null);

    function pushKey(k) {
      result.push(k);
      delete remaining[k];
      if (coordsByKey[k]) current = coordsByKey[k];
    }
    function nearestRemaining(excludeKeys) {
      var best = null;
      Object.keys(remaining).forEach(function (k) {
        if (excludeKeys && excludeKeys.indexOf(k) !== -1) return;
        var coord = coordsByKey[k];
        if (!coord) return;
        var d = current ? haversineKm(current, coord) : 0;
        if (!best || d < best.d) best = { key: k, d: d };
      });
      if (!best) {
        var firstKey = Object.keys(remaining).find(function (k) { return !excludeKeys || excludeKeys.indexOf(k) === -1; });
        if (firstKey) best = { key: firstKey, d: 0 };
      }
      return best ? best.key : null;
    }

    if (startKey && remaining[startKey]) pushKey(startKey);

    var specialEnd = endKey && remaining[endKey] ? endKey : null;
    var specialMid = middayKey && remaining[middayKey] && middayKey !== specialEnd ? middayKey : null;

    if (specialMid) {
      var otherCount = Object.keys(remaining).filter(function (k) { return k !== specialMid && k !== specialEnd; }).length;
      var morningTarget = Math.ceil(otherCount / 2);
      var morningCount = 0;
      while (morningCount < morningTarget) {
        var nextKey = nearestRemaining([specialEnd, specialMid].filter(Boolean));
        if (!nextKey) break;
        pushKey(nextKey);
        morningCount += 1;
      }
      pushKey(specialMid);
      while (Object.keys(remaining).some(function (k) { return k !== specialEnd; })) {
        var nextAfter = nearestRemaining([specialEnd].filter(Boolean));
        if (!nextAfter) break;
        pushKey(nextAfter);
      }
    } else {
      while (Object.keys(remaining).some(function (k) { return k !== specialEnd; })) {
        var nextNormal = nearestRemaining([specialEnd].filter(Boolean));
        if (!nextNormal) break;
        pushKey(nextNormal);
      }
    }
    if (specialEnd && remaining[specialEnd]) pushKey(specialEnd);
    Object.keys(remaining).forEach(pushKey);
    return result;
  }

  function nearestNeighborKeysWeighted(keys, coordsByKey, grouped, startPoint) {
    var remaining = keys.slice();
    var result = [];
    var current = startPoint || null;
    while (remaining.length) {
      var bestIdx = -1;
      var bestCost = Infinity;
      for (var i = 0; i < remaining.length; i++) {
        var k = remaining[i];
        var coord = coordsByKey[k];
        var dist = (coord && current) ? haversineKm(current, coord) : (coord ? 0 : 1e9);
        var items = grouped[k] || [];
        var maxScore = 0;
        var hasNew = false;
        var hasExtra = false;
        for (var j = 0; j < items.length; j++) {
          var it = items[j];
          var sc = Number(it.routeScore != null ? it.routeScore : it.score) || 0;
          if (sc > maxScore) maxScore = sc;
          if (it.isNew) hasNew = true;
          else if (it.isCheckExtra) hasExtra = true;
        }
        // Khoảng cách là chính; cộng nhẹ ưu thế cho độ phủ mới và điểm ưu tiên.
        var boost = 1 + Math.min(0.3, maxScore / 400) + (hasNew ? 0.15 : (hasExtra ? 0.08 : 0));
        var cost = dist / boost;
        if (cost < bestCost - 1e-9) {
          bestCost = cost;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) bestIdx = 0;
      var pick = remaining.splice(bestIdx, 1)[0];
      result.push(pick);
      if (coordsByKey[pick]) current = coordsByKey[pick];
    }
    return result;
  }

  function projectProgressOnPolyline(coord, polyPoints) {
    if (!coord || !polyPoints || polyPoints.length < 2) return 0;
    var lat0 = polyPoints[0].lat * Math.PI / 180;
    var cosLat = Math.cos(lat0);
    function toXY(p) { return { x: p.lng * cosLat * 111.32, y: p.lat * 110.574 }; }
    var pts = polyPoints.map(toXY);
    var c = toXY(coord);
    var total = 0;
    for (var t = 0; t < pts.length - 1; t++) {
      var ddx = pts[t + 1].x - pts[t].x;
      var ddy = pts[t + 1].y - pts[t].y;
      total += Math.sqrt(ddx * ddx + ddy * ddy);
    }
    if (total <= 0) return 0;
    var bestDist = Infinity;
    var bestS = 0;
    var cum = 0;
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i];
      var b = pts[i + 1];
      var dx = b.x - a.x;
      var dy = b.y - a.y;
      var len2 = dx * dx + dy * dy;
      var len = Math.sqrt(len2);
      var u = len2 > 0 ? ((c.x - a.x) * dx + (c.y - a.y) * dy) / len2 : 0;
      u = Math.max(0, Math.min(1, u));
      var px = a.x + u * dx;
      var py = a.y + u * dy;
      var dist = Math.sqrt((c.x - px) * (c.x - px) + (c.y - py) * (c.y - py));
      if (dist < bestDist) { bestDist = dist; bestS = cum + u * len; }
      cum += len;
    }
    return Math.max(0, Math.min(1, bestS / total));
  }

  // Chia tuyến theo tiến độ dọc đường qua các mốc 1 -> 2 -> 3 (đầu -> giữa trưa -> kết thúc).
  // Khách/ấp được chia thành các đoạn liên tiếp gần bằng nhau, trong mỗi đoạn đi gần nhất trước.
  function buildAnchoredKeyGroups(hamletOptions, grouped, coordsByKey, anchors, startPoint) {
    var keys = hamletOptions.map(function (h) { return h.key; }).filter(function (k) {
      return grouped[k] && grouped[k].length;
    });
    var kCount = anchors.length;
    if (!kCount || !keys.length) return [{ anchor: null, keys: keys.slice() }];
    var polyPoints = [];
    if (startPoint) polyPoints.push(startPoint);
    anchors.forEach(function (a) {
      if (a.type !== 'start' && a.coord) polyPoints.push(a.coord);
    });
    var filteredPoly = [];
    polyPoints.forEach(function (p) {
      var last = filteredPoly[filteredPoly.length - 1];
      if (!last || last.lat !== p.lat || last.lng !== p.lng) filteredPoly.push(p);
    });

    var progress = {};
    keys.forEach(function (k) {
      var coord = coordsByKey[k];
      progress[k] = coord ? projectProgressOnPolyline(coord, filteredPoly) : 0;
    });
    anchors.forEach(function (a) {
      if (!Object.prototype.hasOwnProperty.call(progress, a.key)) return;
      if (a.type === 'start') progress[a.key] = -1;
      else if (a.type === 'end') progress[a.key] = 2;
    });
    var sortedKeys = keys.slice().sort(function (a, b) {
      if (progress[a] !== progress[b]) return progress[a] - progress[b];
      return String(a).localeCompare(String(b));
    });

    var total = keys.reduce(function (s, k) { return s + grouped[k].length; }, 0);
    var target = total / kCount;
    var chunks = [];
    for (var ci = 0; ci < kCount; ci++) chunks.push([]);
    if (sortedKeys.length <= kCount) {
      sortedKeys.forEach(function (key, idx) { chunks[idx].push(key); });
    } else {
      var pos = 0;
      for (var c = 0; c < kCount; c++) {
        var remainingChunks = kCount - c;
        if (remainingChunks === 1) {
          while (pos < sortedKeys.length) chunks[c].push(sortedKeys[pos++]);
          break;
        }
        var chunkCount = 0;
        while (pos < sortedKeys.length && (sortedKeys.length - pos) > (remainingChunks - 1)) {
          if (chunks[c].length > 0 && chunkCount >= target) break;
          var key = sortedKeys[pos++];
          chunks[c].push(key);
          chunkCount += grouped[key].length;
        }
      }
    }

    var anchorTypeByKey = {};
    anchors.forEach(function (a) { anchorTypeByKey[a.key] = a.type; });
    var orderedGroups = [];
    var currentPoint = startPoint;
    chunks.forEach(function (chunkKeys) {
      if (!chunkKeys.length) return;
      var startAnchorKey = chunkKeys.find(function (k) { return anchorTypeByKey[k] === 'start'; }) || '';
      var endAnchorKey = chunkKeys.find(function (k) { return anchorTypeByKey[k] === 'end'; }) || '';
      var middleKeys = chunkKeys.filter(function (k) { return k !== startAnchorKey && k !== endAnchorKey; });
      var ordered = [];
      if (startAnchorKey) {
        ordered.push(startAnchorKey);
        if (coordsByKey[startAnchorKey]) currentPoint = coordsByKey[startAnchorKey];
      }
      ordered = ordered.concat(nearestNeighborKeysWeighted(middleKeys, coordsByKey, grouped, currentPoint));
      if (endAnchorKey) ordered.push(endAnchorKey);
      var lastKey = ordered[ordered.length - 1];
      if (lastKey && coordsByKey[lastKey]) currentPoint = coordsByKey[lastKey];
      orderedGroups.push({ anchor: null, keys: ordered });
    });
    return orderedGroups;
  }

  function interleaveCustomers(customers) {
    var appointments = [];
    var newPool = [];
    var collectPool = [];
    customers.forEach(function (item) {
      if (item.appointmentTodayOrOverdue || item.planToday || item.appointmentUpcoming) appointments.push(item);
      else if (item.isNew || item.isCheckExtra) newPool.push(item);
      else collectPool.push(item);
    });
    function byScore(a, b) {
      var sa = Number(a.routeScore != null ? a.routeScore : a.score) || 0;
      var sb = Number(b.routeScore != null ? b.routeScore : b.score) || 0;
      return sb - sa;
    }
    appointments.sort(function (a, b) {
      var aDue = (a.appointmentTodayOrOverdue || a.planToday) ? 0 : 1;
      var bDue = (b.appointmentTodayOrOverdue || b.planToday) ? 0 : 1;
      if (aDue !== bDue) return aDue - bDue;
      if (a.appointmentUpcoming && b.appointmentUpcoming) {
        return (a.appointmentDate ? a.appointmentDate.getTime() : 0) - (b.appointmentDate ? b.appointmentDate.getTime() : 0);
      }
      return byScore(a, b);
    });
    newPool.sort(byScore);
    collectPool.sort(byScore);
    var result = appointments.slice();
    var i = 0, j = 0;
    while (i < newPool.length || j < collectPool.length) {
      if (i < newPool.length) { result.push(newPool[i]); i += 1; }
      if (j < collectPool.length) { result.push(collectPool[j]); j += 1; }
    }
    return result;
  }

  var WAYPOINT_REFS = {
    start: { inputId: 'missionStartHamlet', listId: 'missionStartHamletList', selectId: 'missionStartHamletSelect', communeId: 'missionStartCommune', keyField: 'startHamlet', labelField: 'startLabel', communeField: 'startCommune' },
    midday: { inputId: 'missionMiddayHamlet', listId: 'missionMiddayHamletList', selectId: 'missionMiddayHamletSelect', communeId: 'missionMiddayCommune', keyField: 'middayHamlet', labelField: 'middayLabel', communeField: 'middayCommune' },
    end: { inputId: 'missionEndHamlet', listId: 'missionEndHamletList', selectId: 'missionEndHamletSelect', communeId: 'missionEndCommune', keyField: 'endHamlet', labelField: 'endLabel', communeField: 'endCommune' }
  };

  function buildWaypointCatalog(knownEntries, hamletOptions, hamletInfos) {
    var catalog = [];
    var byKey = {};
    var hamletInfoLookup = {};
    Object.keys(hamletInfos).forEach(function (key) {
      var info = hamletInfos[key];
      var n = normalizePlace(info.name);
      var cn = info.communeNorm || normalizeCommune(info.commune || '');
      if (!n) return;
      hamletInfoLookup[n + '|' + cn] = key;
      if (!hamletInfoLookup[n + '|']) hamletInfoLookup[n + '|'] = key;
    });
    function add(entry) {
      if (!entry.key) return;
      entry.commune = entry.commune || '';
      entry.communeNorm = entry.communeNorm || normalizeCommune(entry.commune);
      entry.label = entry.label || entry.name || entry.key;
      var existing = byKey[entry.key];
      if (existing) {
        if (!existing.coord && entry.coord) existing.coord = entry.coord;
        if (!existing.commune && entry.commune) { existing.commune = entry.commune; existing.communeNorm = entry.communeNorm; }
        if (!existing.communeNorm && entry.communeNorm) existing.communeNorm = entry.communeNorm;
        if ((existing.count || 0) < (entry.count || 0)) existing.count = entry.count || 0;
        return;
      }
      byKey[entry.key] = entry;
      catalog.push(entry);
    }
    hamletOptions.forEach(function (h) {
      var info = hamletInfos[h.key];
      add({
        key: h.key,
        name: info ? info.name : h.label,
        label: h.label,
        commune: info ? info.commune : '',
        communeNorm: info ? info.communeNorm : '',
        coord: h.coord || null,
        count: h.count,
        isCandidate: true
      });
    });
    knownEntries.forEach(function (e) {
      if (!e.coord) return;
      var nameNorm = e.norm || normalizePlace(e.name);
      var cn = e.communeNorm || normalizeCommune(e.commune || '');
      // Dùng cùng khóa với ấp của khách để mốc đầu / giữa trưa / kết thúc khớp đúng ấp trong tuyến.
      var key = hamletInfoLookup[nameNorm + '|' + cn] || hamletInfoLookup[nameNorm + '|'] ||
        normalizePlace(e.name + '|' + (e.commune || '')) || ('ap:' + nameNorm + '|' + cn);
      var label = e.name + (e.commune ? ' • ' + e.commune : '');
      add({ key: key, name: e.name, label: label, commune: e.commune || '', communeNorm: cn, coord: e.coord, count: 0, isCandidate: false });
    });
    return catalog;
  }

  function getWaypointCatalogPool(ref, communeNorm) {
    var catalog = state.waypointCatalog || [];
    if (!communeNorm) return catalog;
    // Đã chọn xã thì chỉ lấy ấp thuộc xã đó; không fallback về toàn bộ danh sách.
    return catalog.filter(function (e) { return e.communeNorm === communeNorm; });
  }

  function refreshMissionWaypointControls() {
    var catalog = state.waypointCatalog || [];
    var communes = [];
    var communeSeen = {};
    catalog.forEach(function (e) {
      if (!e.communeNorm || communeSeen[e.communeNorm]) return;
      communeSeen[e.communeNorm] = true;
      communes.push({ norm: e.communeNorm, label: e.commune });
    });
    var startByGps = !!document.getElementById('missionStartByGps')?.checked;
    state.startByGps = startByGps;
    Object.keys(WAYPOINT_REFS).forEach(function (type) {
      var ref = WAYPOINT_REFS[type];
      var communeSelect = document.getElementById(ref.communeId);
      if (communeSelect) {
        var currentCommune = state[ref.communeField] || '';
        var html = '<option value="">-- Lọc theo xã --</option>';
        communes.forEach(function (c) {
          html += '<option value="' + escapeHtml(c.norm) + '">' + escapeHtml(c.label) + '</option>';
        });
        communeSelect.innerHTML = html;
        communeSelect.value = communes.some(function (c) { return c.norm === currentCommune; }) ? currentCommune : '';
        state[ref.communeField] = communeSelect.value || '';
      }
      var pool = getWaypointCatalogPool(ref, state[ref.communeField] || '');
      var listEl = document.getElementById(ref.listId);
      if (listEl) {
        listEl.innerHTML = pool.map(function (e) {
          return '<option value="' + escapeHtml(e.label) + '"></option>';
        }).join('');
      }
      var hamletSelect = document.getElementById(ref.selectId);
      if (hamletSelect) {
        var firstLabel = type === 'start' ? '-- Chọn ấp bắt đầu --' : (type === 'midday' ? '-- Chọn ấp giữa trưa --' : '-- Chọn ấp kết thúc --');
        var communeNorm = state[ref.communeField] || '';
        var communeEntry = communeNorm ? catalog.find(function (e) { return e.communeNorm === communeNorm; }) : null;
        var firstValue = '';
        if (communeNorm) {
          firstValue = 'commune:' + communeNorm;
          firstLabel = '-- Dùng cả xã' + (communeEntry && communeEntry.commune ? ' ' + communeEntry.commune : '') + ' (không chọn ấp) --';
        } else if (communeNorm && !pool.length) {
          firstLabel += ' (xã này chưa có ấp)';
        }
        var selectHtml = '<option value="' + escapeHtml(firstValue) + '">' + escapeHtml(firstLabel) + '</option>';
        pool.forEach(function (e) {
          selectHtml += '<option value="' + escapeHtml(e.key) + '">' + escapeHtml(e.label) + '</option>';
        });
        hamletSelect.innerHTML = selectHtml;
        hamletSelect.value = (pool.some(function (e) { return e.key === state[ref.keyField]; }) || state[ref.keyField] === firstValue)
          ? state[ref.keyField]
          : firstValue;
        if (communeNorm && !state[ref.keyField]) {
          state[ref.keyField] = firstValue;
          state[ref.labelField] = 'Cả xã' + (communeEntry && communeEntry.commune ? ' ' + communeEntry.commune : '');
        }
      }
      var inputEl = document.getElementById(ref.inputId);
      if (inputEl) {
        if (state[ref.keyField] && String(state[ref.keyField]).indexOf('commune:') === 0) {
          inputEl.value = '';
          inputEl.placeholder = 'Đang dùng cả xã (gõ tên ấp để chọn cụ thể hơn)';
        } else {
          var selectedEntry = catalog.find(function (e) { return e.key === state[ref.keyField]; });
          if (selectedEntry) {
            state[ref.labelField] = selectedEntry.label;
            inputEl.value = selectedEntry.label;
          } else if (!state[ref.labelField]) {
            inputEl.value = '';
          }
          inputEl.placeholder = type === 'start' ? 'Gõ tên ấp hoặc chọn...' : (type === 'midday' ? 'Gõ tên ấp (nghỉ trưa)...' : 'Gõ tên ấp (kết thúc)...');
        }
      }
    });
    var startCommune = document.getElementById('missionStartCommune');
    var startInput = document.getElementById('missionStartHamlet');
    var startHamletSelect = document.getElementById('missionStartHamletSelect');
    if (startCommune) startCommune.disabled = startByGps;
    if (startHamletSelect) startHamletSelect.disabled = startByGps;
    if (startInput) {
      startInput.disabled = startByGps;
      if (startByGps) startInput.placeholder = 'Đang bắt đầu bằng GPS hiện tại';
      else startInput.placeholder = 'Gõ tên ấp hoặc chọn...';
    }
    var hint = document.getElementById('missionStartHint');
    if (hint) hint.textContent = startByGps ? 'Đang bắt đầu từ GPS hiện tại (bỏ chọn ô để chọn ấp bắt đầu).' : 'Chọn ấp có sẵn GPS để làm điểm xuất phát.';
  }

  function resolveWaypointKey(type, text) {
    var ref = WAYPOINT_REFS[type];
    if (!ref) return '';
    var norm = normalizePlace(text);
    if (!norm) return '';
    var pool = getWaypointCatalogPool(ref, state[ref.communeField] || '');
    var exact = pool.find(function (e) {
      return normalizePlace(e.label) === norm || normalizePlace(e.name) === norm || normalizePlace(e.name) === normalizePlace(String(e.label).split('•')[0]);
    });
    if (exact) return exact.key;
    var partial = pool.filter(function (e) {
      var n = normalizePlace(e.name);
      var l = normalizePlace(e.label);
      return (n && (n.indexOf(norm) !== -1 || norm.indexOf(n) !== -1)) || (l && l.indexOf(norm) !== -1);
    });
    if (partial.length) {
      partial.sort(function (a, b) { return normalizePlace(a.name).length - normalizePlace(b.name).length; });
      return partial[0].key;
    }
    return '';
  }

  function onMissionCommuneChange(type) {
    var ref = WAYPOINT_REFS[type];
    if (!ref) return;
    var select = document.getElementById(ref.communeId);
    state[ref.communeField] = select ? (select.value || '') : '';
    var inputEl = document.getElementById(ref.inputId);
    if (state[ref.communeField]) {
      // Chỉ chọn xã cũng dùng được làm điểm mốc (lấy tọa độ trung bình các ấp trong xã).
      state[ref.keyField] = 'commune:' + state[ref.communeField];
      var entry = (state.waypointCatalog || []).find(function (e) { return e.communeNorm === state[ref.communeField]; });
      state[ref.labelField] = 'Cả xã' + (entry && entry.commune ? ' ' + entry.commune : '');
      if (inputEl) inputEl.value = '';
    } else {
      state[ref.keyField] = '';
      state[ref.labelField] = '';
      if (inputEl) inputEl.value = '';
    }
    refreshMissionWaypointControls();
    changeMissionSettings();
  }

  function onMissionHamletInput(type, value) {
    var ref = WAYPOINT_REFS[type];
    if (!ref) return;
    state[ref.labelField] = String(value || '');
  }

  function onMissionHamletChange(type, value) {
    var ref = WAYPOINT_REFS[type];
    if (!ref) return;
    var key = resolveWaypointKey(type, value);
    if (!key && String(value || '').trim() === '' && state[ref.communeField]) {
      key = 'commune:' + state[ref.communeField];
    }
    state[ref.keyField] = key;
    if (key && String(key).indexOf('commune:') === 0) {
      var communeEntry = (state.waypointCatalog || []).find(function (e) { return e.communeNorm === state[ref.communeField]; });
      state[ref.labelField] = 'Cả xã' + (communeEntry && communeEntry.commune ? ' ' + communeEntry.commune : '');
    } else if (key) {
      var entry = (state.waypointCatalog || []).find(function (e) { return e.key === key; });
      state[ref.labelField] = entry ? entry.label : value;
    } else {
      state[ref.labelField] = '';
      var inputEl = document.getElementById(ref.inputId);
      if (inputEl && String(value || '').trim()) {
        showToast('Không tìm thấy ấp "' + value + '" trong danh sách.', 'warning');
        inputEl.value = '';
      }
    }
    changeMissionSettings();
  }

  function onMissionHamletSelectChange(type) {
    var ref = WAYPOINT_REFS[type];
    if (!ref) return;
    var select = document.getElementById(ref.selectId);
    var key = select ? (select.value || '') : '';
    state[ref.keyField] = key;
    var inputEl = document.getElementById(ref.inputId);
    if (key && key.indexOf('commune:') === 0) {
      var communeNorm = key.slice('commune:'.length);
      state[ref.communeField] = communeNorm;
      var communeEntry = (state.waypointCatalog || []).find(function (e) { return e.communeNorm === communeNorm; });
      state[ref.labelField] = 'Cả xã' + (communeEntry && communeEntry.commune ? ' ' + communeEntry.commune : '');
      if (inputEl) inputEl.value = '';
    } else {
      var entry = key ? (state.waypointCatalog || []).find(function (e) { return e.key === key; }) : null;
      state[ref.labelField] = entry ? entry.label : '';
      if (inputEl) inputEl.value = state[ref.labelField];
    }
    changeMissionSettings();
  }

  function updateMissionGomNote() {
    var el = document.getElementById('missionGomNote');
    if (!el) return;
    var notes = [];
    var added = Number(state.gomAddedCount) || 0;
    var stopCount = (state.stops || []).length;
    var maxStops = Number(state.maxStops) || 0;
    var scope = state.preferCommune ? 'xã' : 'ấp';
    if (added > 0) {
      notes.push('➕ Đã gom thêm ' + added + ' khách chưa check trong ' + scope +
        (maxStops > 0 && stopCount > maxStops ? ' → tuyến ' + stopCount + ' khách, vượt ' + maxStops + ' điểm dừng.' : '.'));
    } else if (state.preferHamlet || state.preferCommune) {
      notes.push('✓ Đã gom đủ khách chưa check trong ' + scope + ' của tuyến.');
    }
    if (state.bigContractMode !== 'off') {
      var bigCount = Number(state.bigContractCount) || 0;
      notes.push((state.bigContractMode === 'only' ? '💰 Chỉ tuyến khách ' : '💰 Ưu tiên khách ') +
        'có HĐ vay ≥ ' + escapeHtml(formatMoney(BIG_CONTRACT_MIN)) + ' (' + bigCount + ' khách trong tuyến)');
    }
    if (state.caseMode !== 'off') {
      var caseStops = (state.stops || []).filter(function (s) { return s.caseScore !== null && s.caseScore !== undefined; });
      var caseVery = caseStops.filter(function (s) { return s.caseTierKey === 'very'; }).length;
      var caseGood = caseStops.filter(function (s) { return s.caseTierKey === 'good'; }).length;
      var casePulled = (state.stops || []).filter(function (s) { return !!s.casePull; }).length;
      notes.push(window.F88Priority && typeof window.F88Priority.caseScore === 'function'
        ? ('💼 ' + (state.caseMode === 'only' ? 'Chỉ tuyến khách điểm case ≥ ' + missionCaseMinScore() : 'Cộng điểm theo hồ sơ case')
          + ' — 🟢 ' + caseVery + ' • 🟡 ' + caseGood + (casePulled ? ' (kéo thêm ' + casePulled + ' khách)' : '')
          + (missionCaseCriteria().ignoreDue ? ' • 🗓 bỏ ngày tới hạn' : ''))
        : '⚠️ Chưa chấm được case: <code>api.js</code> bản cũ — bấm Ctrl+F5.');
    }
    if (state.stayInAnchor) {
      var keepLabels = state.anchorKeepLabels || [];
      if (keepLabels.length) {
        notes.push('🚫 Không đi ấp khác — chỉ trong: ' + keepLabels.map(escapeHtml).join(', ') +
          ((Number(state.anchorSkipCount) || 0) > 0 ? ' (bỏ ' + state.anchorSkipCount + ' khách ở ấp khác)' : ''));
      } else {
        notes.push('⚠️ Đang bật “Không đi ấp khác” nhưng chưa chọn ấp mốc — chọn Ấp giữa trưa/kết thúc để giới hạn tuyến.');
      }
    }
    el.innerHTML = notes.join('<br>');
  }

  function readMissionCriterionControls() {
    var maxStopsEl = document.getElementById('missionMaxStops');
    if (maxStopsEl) state.maxStops = Number(maxStopsEl.value || 0) || 0;
    function syncCheckbox(id, key) {
      var el = document.getElementById(id);
      if (el) state[key] = !!el.checked;
    }
    syncCheckbox('missionStartByGps', 'startByGps');
    syncCheckbox('missionIncludeUpcomingAppt', 'includeUpcomingAppt');
    syncCheckbox('missionPreferHamlet', 'preferHamlet');
    syncCheckbox('missionPreferCommune', 'preferCommune');
    syncCheckbox('missionStayInAnchor', 'stayInAnchor');
    var bigEl = document.getElementById('missionBigContract');
    if (bigEl) state.bigContractMode = bigEl.value || 'off';
    var caseEl = document.getElementById('missionCaseMode');
    if (caseEl) state.caseMode = caseEl.value || 'off';
    var dueEl = document.getElementById('missionCaseIgnoreDue');
    if (dueEl) setMissionCaseCriteria({ ignoreDue: !!dueEl.checked });
    syncMissionCaseControls();
  }

  // Tiêu chí case (bỏ ngày tới hạn, điểm tối thiểu) dùng chung nên phải vẽ lại theo bộ nhớ chung.
  function syncMissionCaseControls() {
    var criteria = missionCaseCriteria();
    var dueEl = document.getElementById('missionCaseIgnoreDue');
    if (dueEl) dueEl.checked = !!criteria.ignoreDue;
    var hint = document.getElementById('missionCaseHint');
    if (hint) {
      hint.innerHTML = 'Điểm case = hồ sơ tab kỳ (không tính phân loại dropdown, lượt check, hẹn). '
        + 'Mức <b>điểm ≥ ' + (Number(criteria.minScore) || (state.caseMode === 'only' ? CASE_ONLY_DEFAULT_MIN + ' (mặc định)' : '0')) + '</b>'
        + (criteria.ignoreDue ? ' • đang <b>🗓 bỏ ngày tới hạn</b>' : '')
        + ' • dùng chung với trang Ưu tiên và Bản đồ.';
    }
  }

  // ── Điểm case dùng chung với trang ưu tiên + bản đồ (window.F88Priority) ──
  var CASE_ONLY_DEFAULT_MIN = 35;

  function missionCaseCriteria() {
    var shared = window.F88Priority;
    return (shared && shared.criteria) || { ignoreDue: false, minScore: 0, sameWardOnly: false };
  }

  function setMissionCaseCriteria(patch) {
    var shared = window.F88Priority;
    if (shared && typeof shared.setCriteria === 'function') shared.setCriteria(patch);
  }

  function missionCaseScoreOf(customer) {
    var shared = window.F88Priority;
    if (!shared || typeof shared.caseScore !== 'function') return null;
    return shared.caseScore(customer, { ignoreDue: !!missionCaseCriteria().ignoreDue });
  }

  function missionCaseMinScore() {
    var min = Number(missionCaseCriteria().minScore) || 0;
    return state.caseMode === 'only' && min <= 0 ? CASE_ONLY_DEFAULT_MIN : min;
  }

  function missionCaseBoost(info) {
    if (state.caseMode !== 'add' || !info || !info.hasData) return 0;
    return info.tierKey === 'very' ? 12 : (info.tierKey === 'good' ? 6 : (info.tierKey === 'poor' ? -6 : 0));
  }

  function buildMission(options) {
    options = options || {};
    if (!options.controlsOnly) state.pendingResort = false;
    var knownEntries = buildKnownApEntries();
    var hamletInfos = {};
    var locationByIndex = {};
    state.allData.forEach(function (c, idx) {
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      locationByIndex[rowIndex] = buildCustomerLocationInfo(c, knownEntries, hamletInfos);
    });
    resolveHamletCoordinates(knownEntries, hamletInfos, locationByIndex);
    state.hamletInfos = hamletInfos;
    state.locationByIndex = locationByIndex;

    var context = buildCoverageContext();
    var grouped = {};
    state.allData.forEach(function (c, idx) {
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      var loc = locationByIndex[rowIndex];
      var hInfo = hamletInfos[loc.hamletKey];
      if (!hInfo) return;
      var isSettled = toText(getField(c, ['Trang_thai_hd'])) === 'Đã tất toán';
      if (isSettled) return;
      // Khách đã check hôm nay không đưa vào tuyến mới.
      if (hasCheckedToday(c)) return;

      var evalResult = (window.F88Priority && typeof window.F88Priority.evaluate === 'function')
        ? window.F88Priority.evaluate(c, context)
        : { score: 0, classification: { hdScore: 0, timNhaScore: 0, doKhoScore: 0 }, flags: {} };
      var checkCount = getCustomerCheckCount(c);
      var name = toText(getField(c, ['Ten_khach_hang'])) || 'Khách hàng';
      var noteText = toText(getField(c, ['Ghi_chu']));

      var dest = getLocDestination(loc, hInfo);
      var coord = dest.coord;
      var coordLabel = dest.label;

      var appointment = parseDate(getField(c, ['Ngay_hen', 'NgayHen']));
      var appointmentDiffDays = appointment ? Math.round((dateOnly(appointment) - dateOnly(new Date())) / 86400000) : null;
      var apptTodayOrOverdue = appointment && appointmentDiffDays <= 0;
      var apptUpcoming = !!(appointment && appointmentDiffDays > 0 && state.includeUpcomingAppt);
      // Chưa bật "Check trước ngày hẹn": khách có hẹn tương lai chờ đúng ngày hẹn mới hiển thị.
      if (appointment && appointmentDiffDays > 0 && !state.includeUpcomingAppt) return;
      var planDate = parseDate(getField(c, ['kehoachngay', 'KehoachNgay']));
      var planToday = !!(planDate && isSameToday(planDate));
      var isNew = checkCount === 0;
      var isCollect = evalResult.score >= 40 || evalResult.classification.hdScore >= 3;
      var isCheckExtra = checkCount === 1 && !isCollect;
      var contractValue = getContractLoanValue(c);
      var isBigContract = contractValue >= BIG_CONTRACT_MIN;
      // Ở cả 2 chế độ, khách HĐ lớn đều đủ tiêu chí vào tuyến (chế độ "only" còn loại bớt khách nhỏ).
      var bigQualifies = isBigContract && state.bigContractMode !== 'off';
      if (state.bigContractMode === 'only' && !isBigContract) return;
      // Điểm case chỉ chấm khi bật tiêu chí — kỳ vài nghìn khách không bị chậm vì toLocaleString.
      var caseInfo = state.caseMode === 'off' ? null : missionCaseScoreOf(c);
      var caseQualifies = !!caseInfo && caseInfo.hasData &&
        (state.caseMode === 'only' ? caseInfo.score >= missionCaseMinScore() : caseInfo.tierKey === 'very');
      if (state.caseMode === 'only' && !caseQualifies) return;
      // Điểm kéo khách vào tuyến có cộng ưu tiên theo số lần check (0 lần / mới 1 lần).
      var checkBoost = checkCount === 0 ? 8 : (checkCount === 1 ? 4 : 0);
      var routeScore = evalResult.score + checkBoost + (bigQualifies ? 10 : 0) + missionCaseBoost(caseInfo);
      if (!isNew && !isCollect && !isCheckExtra && !apptTodayOrOverdue && !planToday && !apptUpcoming && !bigQualifies && !caseQualifies) return;

      var labelInfo = getMissionRouteLabelInfo({
        appointmentTodayOrOverdue: apptTodayOrOverdue,
        planToday: planToday,
        appointmentUpcoming: apptUpcoming,
        isNew: isNew,
        isCheckExtra: isCheckExtra
      });
      var typeLabel = labelInfo.typeLabel;
      var item = {
        customer: c,
        rowIndex: rowIndex,
        name: name,
        noteText: noteText,
        hamletKey: loc.hamletKey,
        hamletInfo: hInfo,
        loc: loc,
        coord: coord,
        coordLabel: coordLabel,
        coordApprox: !!dest.approx,
        score: evalResult.score,
        routeScore: routeScore,
        evalResult: evalResult,
        checkCount: checkCount,
        contractValue: contractValue,
        isBigContract: isBigContract,
        caseScore: caseInfo ? caseInfo.score : null,
        caseTierKey: caseInfo ? caseInfo.tierKey : '',
        caseTierLabel: caseInfo ? caseInfo.tierLabel : '',
        caseTierCls: caseInfo ? caseInfo.tierCls : '',
        casePull: caseQualifies && !isNew && !isCollect && !isCheckExtra && !apptTodayOrOverdue && !planToday && !apptUpcoming && !bigQualifies,
        isNew: isNew,
        isCollect: isCollect,
        isCheckExtra: isCheckExtra,
        checkedToday: false,
        appointmentTodayOrOverdue: apptTodayOrOverdue,
        appointmentUpcoming: apptUpcoming,
        appointmentDate: appointment,
        appointmentDateText: appointment ? appointment.toLocaleDateString('vi-VN') : '',
        planToday: planToday,
        typeLabel: typeLabel,
        colorClass: labelInfo.colorClass
      };
      if (!grouped[loc.hamletKey]) grouped[loc.hamletKey] = [];
      grouped[loc.hamletKey].push(item);
    });

    // Tùy chọn ấp (giữ lựa chọn hiện tại nếu còn)
    var hamletOptions = Object.keys(grouped).map(function (key) {
      var info = hamletInfos[key];
      return { key: key, label: info ? info.label : key, count: grouped[key].length, coord: info ? info.coord : null };
    }).sort(function (a, b) { return b.count - a.count; });
    state.hamletOptions = hamletOptions;
    state.waypointCatalog = buildWaypointCatalog(knownEntries, hamletOptions, hamletInfos);
    readMissionCriterionControls();
    refreshMissionWaypointControls();
    if (options.controlsOnly) return;

    var catalog = state.waypointCatalog || [];
    var coordsByKey = {};
    hamletOptions.forEach(function (h) { coordsByKey[h.key] = h.coord; });
    catalog.forEach(function (e) { if (e.coord && !coordsByKey[e.key]) coordsByKey[e.key] = e.coord; });
    // Tọa độ trung bình theo xã để hỗ trợ chỉ chọn xã (không chọn ấp cụ thể).
    var communeCoordSums = {};
    catalog.forEach(function (e) {
      if (!e.communeNorm || !e.coord) return;
      if (!communeCoordSums[e.communeNorm]) communeCoordSums[e.communeNorm] = { lat: 0, lng: 0, count: 0 };
      communeCoordSums[e.communeNorm].lat += e.coord.lat;
      communeCoordSums[e.communeNorm].lng += e.coord.lng;
      communeCoordSums[e.communeNorm].count += 1;
    });
    function ensureWaypointCoord(k) {
      if (!k) return;
      if (String(k).indexOf('commune:') === 0) {
        var cNorm = String(k).slice('commune:'.length);
        var sum = communeCoordSums[cNorm];
        if (sum && sum.count) coordsByKey[k] = { lat: sum.lat / sum.count, lng: sum.lng / sum.count };
      }
    }
    var startKey = state.startByGps ? '' : state.startHamlet;
    var middayKey = state.middayHamlet;
    var endKey = state.endHamlet;
    if (startKey) ensureWaypointCoord(startKey);
    if (middayKey) ensureWaypointCoord(middayKey);
    if (endKey) ensureWaypointCoord(endKey);
    var startPoint = state.startByGps && state.userLocation
      ? state.userLocation
      : ((startKey && coordsByKey[startKey]) || state.userLocation || (hamletOptions[0] ? hamletOptions[0].coord : null));

    // Các mốc tuyến được chọn theo thứ tự: đầu -> giữa trưa -> kết thúc.
    var anchorDefs = [
      { type: 'start', key: startKey, label: 'đầu' },
      { type: 'midday', key: middayKey, label: 'giữa trưa' },
      { type: 'end', key: endKey, label: 'kết thúc' }
    ];
    var anchors = [];
    var anchorSeen = {};
    anchorDefs.forEach(function (d) {
      if (!d.key || anchorSeen[d.key]) return;
      anchorSeen[d.key] = true;
      anchors.push({ type: d.type, key: d.key, coord: coordsByKey[d.key] || null, label: d.label });
    });

    // "Không đi ấp khác": chỉ giữ khách thuộc ấp đã chọn làm mốc (mở rộng cả xã nếu bật Ưu tiên trong Xã).
    var pool = grouped;
    var routeHamletOptions = hamletOptions;
    state.anchorSkipCount = 0;
    state.anchorKeepLabels = [];
    if (state.stayInAnchor) {
      var keepHamlets = {};
      var keepCommunes = {};
      anchors.forEach(function (a) {
        if (!a.key) return;
        if (String(a.key).indexOf('commune:') === 0) {
          keepCommunes[String(a.key).slice('commune:'.length)] = true;
          return;
        }
        keepHamlets[a.key] = true;
        var inf = hamletInfos[a.key];
        if (state.preferCommune && inf && inf.communeNorm) keepCommunes[inf.communeNorm] = true;
      });
      if (Object.keys(keepHamlets).length > 0 || Object.keys(keepCommunes).length > 0) {
        pool = {};
        routeHamletOptions = [];
        var skipped = 0;
        hamletOptions.forEach(function (h) {
          var cn = communeOfHamlet(h.key);
          if (!keepHamlets[h.key] && !(cn && keepCommunes[cn])) { skipped += h.count; return; }
          routeHamletOptions.push(h);
          if (grouped[h.key]) pool[h.key] = grouped[h.key];
          state.anchorKeepLabels.push(h.label);
        });
        state.anchorSkipCount = skipped;
      }
    }

    var maxStops = Number(state.maxStops) || 0;
    var now = new Date();
    if (!state.startTime) {
      state.startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), 0, 0);
    }
    var startTime = state.startTime;

    var anchorTypeByKey = {};
    anchors.forEach(function (a) { anchorTypeByKey[a.key] = a.type; });

    function makeGroupItems(group) {
      var items = [];
      (group.keys || []).forEach(function (key) {
        var list = interleaveCustomers(pool[key] || []);
        var anchorType = anchorTypeByKey[key] || '';
        list.forEach(function (item) {
          if (anchorType) item._anchorCriterion = anchorType;
          items.push(item);
        });
      });
      return items;
    }
    function trimGroupItems(items, quota) {
      if (quota <= 0) return [];
      if (items.length <= quota) return items.slice();
      var selected = items.slice(0, quota);
      ['start', 'midday', 'end'].forEach(function (type) {
        var already = selected.some(function (it) { return it._anchorCriterion === type; });
        if (already) return;
        var anchorItem = null;
        for (var i = 0; i < items.length; i++) {
          if (items[i]._anchorCriterion === type) { anchorItem = items[i]; break; }
        }
        if (!anchorItem) return;
        if (type === 'end') selected[selected.length - 1] = anchorItem;
        else if (type === 'start') selected[0] = anchorItem;
        else selected[Math.floor(selected.length / 2)] = anchorItem;
      });
      return selected;
    }

    var groupsItems = [];
    if (anchors.length) {
      var anchoredGroups = buildAnchoredKeyGroups(routeHamletOptions, pool, coordsByKey, anchors, startPoint);
      anchoredGroups.forEach(function (g) {
        groupsItems.push({ anchor: g.anchor, items: makeGroupItems(g) });
      });
      if (maxStops > 0) {
        var totalGroupItems = groupsItems.reduce(function (s, g) { return s + g.items.length; }, 0);
        if (totalGroupItems > maxStops) {
          var quotas = groupsItems.map(function () { return 0; });
          var remainingQuota = maxStops;
          while (remainingQuota > 0) {
            var progressed = false;
            for (var qi = 0; qi < groupsItems.length && remainingQuota > 0; qi++) {
              if (quotas[qi] < groupsItems[qi].items.length) {
                quotas[qi] += 1;
                remainingQuota -= 1;
                progressed = true;
              }
            }
            if (!progressed) break;
          }
          groupsItems.forEach(function (g, gi) {
            g.items = trimGroupItems(g.items, quotas[gi]);
          });
        }
      }
    } else {
      var routeKeys = routeHamletOptions.map(function (h) { return h.key; });
      var hamletOrder = nearestNeighborKeysWeighted(routeKeys, coordsByKey, pool, startPoint);
      // Không để ấp chưa có GPS (ước lượng theo trung tâm xã) đứng đầu tuyến nếu còn ấp có GPS thật.
      if (hamletOrder.length > 1) {
        var firstHamletInfo = hamletInfos[hamletOrder[0]];
        if (firstHamletInfo && firstHamletInfo.approx) {
          var firstRealPos = hamletOrder.findIndex(function (k) {
            var inf = hamletInfos[k];
            return inf && !inf.approx;
          });
          if (firstRealPos > 0) {
            var realKey = hamletOrder.splice(firstRealPos, 1)[0];
            hamletOrder.unshift(realKey);
          }
        }
      }
      var plainItems = [];
      hamletOrder.forEach(function (key) {
        var list = interleaveCustomers(pool[key] || []);
        if (!list.length) return;
        if (maxStops > 0 && plainItems.length > 0 && plainItems.length + list.length > maxStops) return;
        var allowed = list;
        if (maxStops > 0 && plainItems.length === 0 && list.length > maxStops) allowed = list.slice(0, maxStops);
        allowed.forEach(function (item) { plainItems.push(item); });
      });
      groupsItems.push({ anchor: null, items: plainItems });
    }

    // "Ưu tiên trong ấp / trong xã": gom hết khách CHƯA check của ấp (hoặc của cả xã) vào tuyến, kể cả vượt số điểm dừng.
    function communeOfHamlet(hamletKey) {
      var info = hamletInfos[hamletKey] || {};
      return info.communeNorm || '';
    }
    var gomAdded = 0;
    if (state.preferHamlet || state.preferCommune) {
      var keptRows = {};
      var routeHamlets = {};
      var routeCommunes = {};
      groupsItems.forEach(function (g) {
        g.items.forEach(function (it) {
          keptRows[it.rowIndex] = true;
          routeHamlets[it.hamletKey] = true;
          var cn = communeOfHamlet(it.hamletKey);
          if (cn) routeCommunes[cn] = true;
        });
      });
      Object.keys(pool).forEach(function (hamletKey) {
        var cn = communeOfHamlet(hamletKey);
        var inScope = (state.preferHamlet && routeHamlets[hamletKey]) || (state.preferCommune && cn && routeCommunes[cn]);
        if (!inScope) return;
        var missing = (pool[hamletKey] || []).filter(function (it) { return it.checkCount === 0 && !keptRows[it.rowIndex]; });
        if (!missing.length) return;
        var targetGroup = null;
        var insertAt = -1;
        function findInsertPoint(byHamlet) {
          for (var gi = 0; gi < groupsItems.length; gi++) {
            var groupItems = groupsItems[gi].items;
            for (var ii = groupItems.length - 1; ii >= 0; ii--) {
              var it = groupItems[ii];
              var hit = byHamlet ? it.hamletKey === hamletKey : (!!cn && communeOfHamlet(it.hamletKey) === cn);
              if (hit) return { group: groupsItems[gi], index: ii + 1 };
            }
          }
          return null;
        }
        var spot = findInsertPoint(true) || findInsertPoint(false);
        if (spot) {
          targetGroup = spot.group;
          insertAt = spot.index;
        } else {
          targetGroup = groupsItems[0] || (groupsItems[0] = { anchor: null, items: [] });
          insertAt = targetGroup.items.length;
        }
        var ordered = interleaveCustomers(missing);
        ordered.forEach(function (it) {
          it.gomAdded = true;
          keptRows[it.rowIndex] = true;
        });
        Array.prototype.splice.apply(targetGroup.items, [insertAt, 0].concat(ordered));
        gomAdded += ordered.length;
      });
    }
    state.gomAddedCount = gomAdded;

    var stops = [];
    var distanceKm = 0;
    var prevCoord = startPoint;
    groupsItems.forEach(function (group) {
      group.items.forEach(function (item) {
        if (prevCoord && item.coord) distanceKm += haversineKm(prevCoord, item.coord);
        if (item.coord) prevCoord = item.coord;
        item.order = stops.length + 1;
        item.colorClass = getMissionRouteLabelInfo(item).colorClass;
        item.plannedTime = new Date(startTime.getTime() + stops.length * state.intervalMinutes * 60000);
        item.plannedText = formatTime(item.plannedTime);
        if (dateOnly(item.plannedTime).getTime() !== dateOnly(startTime).getTime()) {
          var diffDays = Math.round((dateOnly(item.plannedTime) - dateOnly(startTime)) / 86400000);
          item.plannedText += ' (+' + diffDays + ' ngày)';
        }
        delete item._anchorCriterion;
        stops.push(item);
      });
    });

    var hamletStopCounts = {};
    stops.forEach(function (s) { hamletStopCounts[s.hamletKey] = (hamletStopCounts[s.hamletKey] || 0) + 1; });
    stops.forEach(function (s) { s.hamletStopCount = hamletStopCounts[s.hamletKey] || 1; });
    state.bigContractCount = stops.filter(function (s) { return !!s.isBigContract; }).length;
    state.stops = stops;
    state.routeBuilt = true;
    state.startTime = startTime;
    state.routeDistanceKm = distanceKm;
    updateMissionGomNote();
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    if (state.pendingResort) state.pendingResort = false;
  }

  function renderMissionStats() {
    applyCheckedTodayFromData();
    var stops = state.stops || [];
    var activeStops = stops.filter(function (s) { return !s.checkedToday; });
    var newCount = activeStops.filter(function (s) { return s.isNew; }).length;
    var collectCount = activeStops.filter(function (s) { return s.isCollect || s.appointmentTodayOrOverdue || s.planToday; }).length;
    var approxCount = activeStops.filter(function (s) { return s.coordApprox; }).length;
    setText('missionTotalStops', String(activeStops.length));
    setText('missionNewCount', String(newCount));
    setText('missionCollectCount', String(collectCount));
    setText('missionDistance', activeStops.length ? formatKm(state.routeDistanceKm) : '-- km');
    setText('missionApproxNote', approxCount
      ? '⚠️ Có ' + approxCount + ' khách chưa có GPS riêng – đang dùng vị trí trung tâm xã / Ấp kế chưa GPS để dẫn đường (không dùng ấp chưa GPS làm điểm đầu tuyến).'
      : '');
  }

  // Thẻ khách "thật" trong danh sách tuyến / đã check — bỏ qua bản sao compact ở vùng Đang làm việc.
  function findMissionCardEl(rowIndex) {
    return document.querySelector('.route-item[data-row="' + Number(rowIndex) + '"]:not(.route-item-working)');
  }

  function findMissionStop(rowIndex) {
    var target = Number(rowIndex);
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === target; });
    if (stop) return stop;
    stop = (state.checkedTodayStops || []).find(function (s) { return Number(s.rowIndex) === target; });
    if (stop) return stop;
    var found = null;
    (state.allData || []).some(function (c, idx) {
      if (Number(getCustomerRowIndex(c, idx + 2)) === target) { found = c; return true; }
      return false;
    });
    if (found && hasCheckedToday(found)) {
      var s = buildMissionStopFromCustomer(found, target);
      s.checkedToday = true;
      s.typeLabel = '✅ Đã check hôm nay';
      s.colorClass = 'route-label-checked';
      s.order = '';
      s.plannedTime = null;
      s.plannedText = 'Đã check';
      s.hamletStopCount = 1;
      return s;
    }
    return null;
  }

  function getPhotoKey(customer, rowIndex) {
    var raw = toText(getField(customer, ['so_hd'])) || toText(getField(customer, ['CIF_CODE', 'CIF'])) ||
      toText(getField(customer, ['Ten_khach_hang'])) || ('row' + rowIndex);
    return encodeURIComponent(raw.toLowerCase());
  }

  function photoUrls(items) {
    return (items || []).map(function (item) {
      return typeof item === 'string' ? item : ((item && item.u) || '');
    }).filter(Boolean);
  }

  function readPhotos(customer, rowIndex) {
    var list = [];
    if (window.F88Photos && typeof window.F88Photos.getAll === 'function') {
      list = window.F88Photos.getAll(customer, rowIndex) || [];
    } else {
      try {
        var curRaw = localStorage.getItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex)) || '';
        if (curRaw) {
          if (curRaw.charAt(0) === '[') {
            var arr = JSON.parse(curRaw);
            list = photoUrls(Array.isArray(arr) ? arr : []);
          } else {
            list = [curRaw];
          }
        }
      } catch (e) { list = []; }
    }
    if (list.length) return list;
    // Tương thích dữ liệu ảnh cũ lưu riêng ở trang nhiệm vụ (f88_mission_photo_).
    try {
      var legacyRaw = localStorage.getItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex)) || '';
      if (!legacyRaw) return [];
      var legacyList;
      if (legacyRaw.charAt(0) === '[') {
        var parsed = JSON.parse(legacyRaw);
        legacyList = Array.isArray(parsed) ? parsed.filter(Boolean) : [];
      } else {
        legacyList = [legacyRaw];
      }
      if (!legacyList.length) return [];
      if (window.F88Photos && typeof window.F88Photos.addMany === 'function') {
        var res = window.F88Photos.addMany(customer, rowIndex, legacyList);
        if (res && res.ok) {
          try { localStorage.removeItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex)); } catch (e) {}
        }
      }
      return legacyList;
    } catch (e2) { return []; }
  }

  function readPhoto(customer, rowIndex) {
    return readPhotos(customer, rowIndex)[0] || '';
  }

  function addPhotos(customer, rowIndex, dataUrls) {
    if (window.F88Photos && typeof window.F88Photos.addMany === 'function') {
      return window.F88Photos.addMany(customer, rowIndex, dataUrls);
    }
    var urls = Array.isArray(dataUrls) ? dataUrls : [dataUrls];
    var ok = false;
    try {
      var existing = readPhotos(customer, rowIndex);
      var next = existing.concat(urls.filter(Boolean));
      localStorage.setItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex), JSON.stringify(next));
      ok = true;
    } catch (e) {}
    return { ok: ok, added: ok ? urls.length : 0, total: ok ? (readPhotos(customer, rowIndex).length) : 0, limit: 12, skipped: 0, limitReached: false };
  }

  function compressImageFiles(files, callback) {
    if (window.F88Photos && typeof window.F88Photos.compressFiles === 'function') {
      window.F88Photos.compressFiles(files, callback);
      return;
    }
    callback([]);
  }

  function renderMissionPhotoBlockHtml(c, rowIndex) {
    var photos = readPhotos(c, rowIndex);
    if (!photos.length) return '<div class="route-photo-empty">Chưa có ảnh nhận diện</div>';
    return '<div class="route-photo-grid">' + photos.map(function (url, i) {
      return '<div class="route-photo-thumb-wrap">' +
        '<img class="route-photo-thumb" src="' + escapeHtml(url) + '" alt="Ảnh ' + (i + 1) + '" onclick="openMissionPhotoModal(' + rowIndex + ', ' + i + ')" />' +
        '<button type="button" class="route-photo-del" title="Xóa ảnh này" onclick="event.stopPropagation(); deleteMissionPhotoAt(' + rowIndex + ', ' + i + ')">✕</button>' +
        '</div>';
    }).join('') + '</div>';
  }

  function handleMissionPhotoUpload(rowIndex, inputEl) {
    var files = inputEl && inputEl.files ? Array.prototype.slice.call(inputEl.files) : [];
    if (!files.length) return;
    var stop = findMissionStop(rowIndex);
    inputEl.value = '';
    if (!stop) return;
    compressImageFiles(files, function (urls) {
      var valid = (urls || []).filter(Boolean);
      if (!valid.length) { showToast('Không đọc được ảnh.', 'danger'); return; }
      var res = addPhotos(stop.customer, rowIndex, valid);
      if (!res || res.added <= 0) {
        if (res && res.limitReached) showToast('Đã đủ tối đa ' + res.limit + ' ảnh cho khách này.', 'warning');
        else showToast('Không lưu được ảnh trên máy (bộ nhớ đầy).', 'danger');
        return;
      }
      renderMissionList();
      var msg = 'Đã lưu ' + res.added + ' ảnh (tổng ' + res.total + '/' + res.limit + ').';
      if (res.skipped > 0) msg += ' Bỏ qua ' + res.skipped + ' ảnh vì vượt giới hạn.';
      showToast(msg, res.skipped > 0 ? 'warning' : 'success');
    });
  }

  function openMissionPhotoModal(rowIndex, startIndex) {
    var stop = findMissionStop(rowIndex);
    if (!stop) return;
    if (window.F88Photos && typeof window.F88Photos.openModal === 'function') {
      if (!window.F88Photos.openModal(stop.customer, rowIndex, startIndex || 0)) showToast('Khách chưa có ảnh.', 'warning');
    }
  }

  // Vào tới ấp là cầm ảnh cả ấp đi hỏi dân, thay vì mở từng khách.
  function openMissionAskBoard(rowIndex) {
    var stop = findMissionStop(rowIndex);
    if (!stop) return;
    var shared = window.F88Priority;
    var photos = window.F88Photos;
    if (!shared || typeof shared.sameWard !== 'function' || !photos || typeof photos.openAskBoard !== 'function') {
      showToast('api.js còn cũ – bấm Ctrl+F5 để nạp bảng ảnh hỏi dân.', 'danger');
      return;
    }
    var pool = Array.isArray(state.allData) && state.allData.length ? state.allData : (state.stops || []).map(function (s) { return s.customer; });
    var rows = pool.filter(function (row) { return row && shared.sameWard(row, stop.customer); });
    if (!rows.length) rows = [stop.customer];
    var ward = shared.wardOf(stop.customer);
    if (!photos.openAskBoard(rows, {
      title: ward.fullLabel || ward.label,
      anchor: stop.customer,
      wardKey: ward.key,
      ap: ward.ap,
      period: state.selectedMonth,
      pool: pool
    })) {
      showToast('Cả ấp này chưa có khách nào để hỏi ảnh.', 'warning');
    }
  }

  function deleteMissionPhotoAt(rowIndex, index) {
    var stop = findMissionStop(rowIndex);
    if (!stop) return;
    if (!window.confirm('Xóa ảnh này của khách "' + stop.name + '" trên máy?')) return;
    if (window.F88Photos && typeof window.F88Photos.removeAt === 'function') {
      window.F88Photos.removeAt(stop.customer, rowIndex, index);
      try { localStorage.removeItem(PHOTO_PREFIX + getPhotoKey(stop.customer, rowIndex)); } catch (e) {}
    } else {
      var list = readPhotos(stop.customer, rowIndex);
      list.splice(Number(index), 1);
      try { localStorage.setItem(PHOTO_PREFIX + getPhotoKey(stop.customer, rowIndex), JSON.stringify(list)); } catch (e) {}
    }
    renderMissionList();
    showToast('Đã xóa ảnh khách.', 'info');
  }

  function deleteMissionPhoto(rowIndex) {
    var stop = findMissionStop(rowIndex);
    if (!stop) return;
    var photos = readPhotos(stop.customer, rowIndex);
    if (photos.length > 1 && !window.confirm('Xóa tất cả ' + photos.length + ' ảnh của khách "' + stop.name + '" trên máy?')) return;
    if (photos.length <= 1 && !window.confirm('Xóa ảnh nhận diện khách này trên máy?')) return;
    if (window.F88Photos && typeof window.F88Photos.remove === 'function') {
      window.F88Photos.remove(stop.customer, rowIndex);
    } else {
      try { localStorage.removeItem(PHOTO_PREFIX + getPhotoKey(stop.customer, rowIndex)); } catch (e) {}
    }
    try { localStorage.removeItem(PHOTO_PREFIX + getPhotoKey(stop.customer, rowIndex)); } catch (e) {}
    renderMissionList();
    showToast('Đã xóa ảnh khách.', 'info');
  }

  function buildMissionClassifySelects(customer, rowIndex) {
    function selectHtml(label, fieldName, options, currentValue) {
      var cur = String(currentValue == null ? '' : currentValue).trim();
      var optionsHtml = options.map(function (opt) {
        return '<option value="' + escapeHtml(opt[0]) + '"' + (cur === opt[0] ? ' selected' : '') + '>' + escapeHtml(opt[1]) + '</option>';
      }).join('');
      return '<div class="col-12 col-md-6">' +
        '<label class="form-label small fw-bold text-secondary mb-1">' + escapeHtml(label) + '</label>' +
        '<select class="form-select form-select-sm" data-field="' + fieldName + '" onclick="event.stopPropagation()" onchange="updateMissionCustomerField(' + rowIndex + ', \'' + fieldName + '\', this.value)">' +
          optionsHtml +
        '</select>' +
      '</div>';
    }
    var xeStatus = (window.F88Priority && window.F88Priority.normalizeVehicle)
      ? window.F88Priority.normalizeVehicle(getField(customer, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe']))
      : toText(getField(customer, ['Tinh_trang_xe']));
    var timNha = toText(getField(customer, ['Trang_thai_tim_nha'])) || 'Chưa tìm';
    var hd = toText(getField(customer, ['Trang_thai_hd'])) || 'Chưa biết';
    var doKho = toText(getField(customer, ['Muc_do_kho'])) || 'Chưa biết';
    return [
      selectHtml('Tìm nhà (độ tiếp cận)', 'Trang_thai_tim_nha', [
        ['Chưa tìm', '⚪ Chưa tìm'], ['Đã tới Ấp', '🟢 Đã tới Ấp'], ['Bỏ địa phương', '🟡 Bỏ địa phương'],
        ['Có người biết', '🔵 Có người biết'], ['Gặp người thân', '🟣 Gặp người thân'], ['Gặp khách hàng', '🟠 Gặp khách hàng']
      ], timNha),
      selectHtml('Khả năng thanh toán', 'Trang_thai_hd', [
        ['Chưa biết', '⚪ Chưa biết'], ['Ăn Giựt', '⛔ Ăn Giựt'], ['Mất khả năng TT', '🔴 Mất khả năng TT'],
        ['Không liên lạc được/Né tránh', '📵 Không liên lạc được/Né tránh'], ['Đang kẹt tiền', '🟠 Đang kẹt tiền'],
        ['Có khả năng', '🟢 Có khả năng'], ['Hẹn Thanh Toán', '🔵 Hẹn Thanh Toán'], ['Nhiều khả năng(Hẹn)', '🟣 Nhiều khả năng(Hẹn)'], ['Đã tất toán', '✅ Đã tất toán']
      ], hd),
      selectHtml('Mức độ khó', 'Muc_do_kho', [
        ['Chưa biết', '⚪ Chưa biết'], ['Dễ làm việc', '🟢 Dễ làm việc'], ['Trung lập', '🟡 Trung lập'],
        ['Khó Tính', '🟠 Khó Tính'], ['Không hợp tác', '🔴 Không hợp tác'], ['Bạo lực', '⛔ Bạo lực']
      ], doKho),
      selectHtml('Tình trạng xe', 'Tinh_trang_xe', [
        ['Đã bán xe', '🚗 Đã bán xe (trừ điểm nhiều nhất)'], ['Mất xe', '🚗 Mất xe (trừ điểm)'], ['Chưa biết', '— Chưa biết —'],
        ['Bị công an giữ xe', '🚓 Bị công an giữ xe'], ['Còn xe', '🚗 Còn xe (cộng điểm)'], ['Thấy xe ở nhà', '🚗🔥 Thấy xe ở nhà (cộng nhiều nhất)']
      ], xeStatus || 'Chưa biết'),
      selectHtml('Lý do khó', 'Ly_do_kho', [
        ['', '— Chưa có —'], ['Không có nhà / Địa chỉ sai', '🏚️ Không có nhà / Địa chỉ sai'], ['Né tránh / Không liên lạc được', '📵 Né tránh / Không liên lạc được'],
        ['Tranh chấp / Pháp lý', '⚖️ Tranh chấp / Pháp lý'], ['Không có khả năng tài chính', '💸 Không có khả năng tài chính'], ['Thái độ chống đối', '😠 Thái độ chống đối'], ['Khác', 'Khác']
      ], toText(getField(customer, ['Ly_do_kho', 'Lý do khó', 'LyDoKho'])))
    ].join('');
  }

  function getMissionRouteLabelInfo(item) {
    if (item.appointmentTodayOrOverdue || item.planToday) {
      return { typeLabel: '📅 Hẹn/KH hôm nay', colorClass: 'route-label-appt', color: '#dc3545' };
    }
    if (item.appointmentUpcoming) {
      return { typeLabel: '📅 Check trước hẹn', colorClass: 'route-label-upcoming', color: '#6f42c1' };
    }
    if (item.isNew) {
      return { typeLabel: '🆕 Check mới', colorClass: 'route-label-new', color: '#0d6efd' };
    }
    if (item.isCheckExtra) {
      return { typeLabel: '🔁 Check lần 2', colorClass: 'route-label-extra', color: '#0d9488' };
    }
    return { typeLabel: '💰 Ưu tiên thu', colorClass: 'route-label-collect', color: '#198754' };
  }

  function getMissionStopColor(stop) {
    var map = {
      'route-label-new': '#0d6efd',
      'route-label-extra': '#0d9488',
      'route-label-collect': '#198754',
      'route-label-appt': '#dc3545',
      'route-label-upcoming': '#6f42c1',
      'route-label-checked': '#6c757d',
      'route-label-manual': '#475569',
      'route-label-0': '#0d6efd',
      'route-label-1': '#198754',
      'route-label-2': '#fd7e14'
    };
    var info = getMissionRouteLabelInfo(stop);
    return map[stop.colorClass] || info.color || '#0d6efd';
  }

  function getMissionNavigation(stop) {
    if (!stop) return null;
    var loc = stop.loc || {};
    if (loc.gpsChinh) return { coord: loc.gpsChinh, label: 'GPS chính' };
    var extras = loc.gpsExtra || [];
    for (var i = 0; i < extras.length; i++) {
      if (extras[i] && extras[i].coord) return { coord: extras[i].coord, label: extras[i].label || ('GPS ' + (i + 1)) };
    }
    if (loc.gpsApNew) return { coord: loc.gpsApNew, label: 'GPS ấp mới' };
    if (loc.gpsApOld) return { coord: loc.gpsApOld, label: 'GPS ấp cũ' };
    if (stop.coord) return { coord: stop.coord, label: stop.coordLabel || 'GPS ấp' };
    return null;
  }

  function buildNavigationUrl(stop) {
    var nav = getMissionNavigation(stop);
    if (!nav || !nav.coord) return '#';
    return 'https://www.google.com/maps/dir/?api=1&destination=' + nav.coord.lat + ',' + nav.coord.lng;
  }

  function buildMissionApPanel(rowIndex, customer, loc) {
    loc = loc || {};
    var newAddr = toText(getField(customer, ['WARD_HO_KHAU_AP_NEW'])) || toText(loc.apNew);
    var oldAddr = toText(getField(customer, ['WARD_HO_KHAU_AP_OLD'])) || toText(loc.apOld);
    var newGps = loc.gpsApNew ? (loc.gpsApNew.lat.toFixed(6) + ', ' + loc.gpsApNew.lng.toFixed(6)) : toText(getField(customer, ['GPS_AP_NEW']));
    var oldGps = loc.gpsApOld ? (loc.gpsApOld.lat.toFixed(6) + ', ' + loc.gpsApOld.lng.toFixed(6)) : toText(getField(customer, ['GPS_AP_OLD']));
    return '' +
      '<div class="small fw-bold text-warning-emphasis mb-1">🛰️ Lấy lại GPS ấp theo địa chỉ khách</div>' +
      '<div class="row g-2">' +
        '<div class="col-12 col-md-6">' +
          '<label class="form-label-sm">Địa chỉ Ấp mới</label>' +
          '<input id="missionApNewAddr_' + rowIndex + '" class="form-control form-control-sm mb-1" value="' + escapeHtml(newAddr) + '" placeholder="Ấp mới..." />' +
          '<div class="input-group input-group-sm">' +
            '<input id="missionApNewGps_' + rowIndex + '" class="form-control" value="' + escapeHtml(newGps) + '" placeholder="Lat, Lng" />' +
            '<button type="button" class="btn btn-outline-primary" onclick="captureMissionApGps(' + rowIndex + ', \'new\')">📍</button>' +
            '<button type="button" class="btn btn-success" onclick="saveMissionApField(' + rowIndex + ', \'new\')">Lưu</button>' +
          '</div>' +
        '</div>' +
        '<div class="col-12 col-md-6">' +
          '<label class="form-label-sm">Địa chỉ Ấp cũ</label>' +
          '<input id="missionApOldAddr_' + rowIndex + '" class="form-control form-control-sm mb-1" value="' + escapeHtml(oldAddr) + '" placeholder="Ấp cũ..." />' +
          '<div class="input-group input-group-sm">' +
            '<input id="missionApOldGps_' + rowIndex + '" class="form-control" value="' + escapeHtml(oldGps) + '" placeholder="Lat, Lng" />' +
            '<button type="button" class="btn btn-outline-primary" onclick="captureMissionApGps(' + rowIndex + ', \'old\')">📍</button>' +
            '<button type="button" class="btn btn-success" onclick="saveMissionApField(' + rowIndex + ', \'old\')">Lưu</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function captureMissionApGps(rowIndex, type) {
    if (!navigator.geolocation) { showToast('Trình duyệt không hỗ trợ định vị.', 'danger'); return; }
    showToast('Đang lấy GPS hiện tại...', 'primary');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var gps = pos.coords.latitude.toFixed(6) + ', ' + pos.coords.longitude.toFixed(6);
      var input = document.getElementById('missionAp' + (type === 'old' ? 'Old' : 'New') + 'Gps_' + rowIndex);
      if (input) input.value = gps;
      showToast('Đã lấy GPS: ' + gps, 'success');
    }, function () {
      showToast('Không lấy được GPS hiện tại.', 'danger');
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  function saveMissionApField(rowIndex, type) {
    var target = Number(rowIndex);
    var stop = findMissionStop(target);
    var customer = stop ? stop.customer : (state.allData || []).find(function (c, idx) { return Number(getCustomerRowIndex(c, idx + 2)) === target; });
    if (!customer) return;
    var suffix = type === 'old' ? 'Old' : 'New';
    var addrEl = document.getElementById('missionAp' + suffix + 'Addr_' + target);
    var gpsEl = document.getElementById('missionAp' + suffix + 'Gps_' + target);
    var addrVal = addrEl ? addrEl.value.trim() : '';
    var gpsVal = gpsEl ? gpsEl.value.trim() : '';
    var patch = {};
    if (type === 'old') {
      patch.WARD_HO_KHAU_AP_OLD = addrVal;
      patch.GPS_AP_OLD = gpsVal;
    } else {
      patch.WARD_HO_KHAU_AP_NEW = addrVal;
      patch.GPS_AP_NEW = gpsVal;
    }
    Object.keys(patch).forEach(function (k) { customer[k] = patch[k]; });
    if (stop) {
      if (type === 'old') { stop.loc.apOld = addrVal; stop.loc.gpsApOld = parseGpsCoord(gpsVal); }
      else { stop.loc.apNew = addrVal; stop.loc.gpsApNew = parseGpsCoord(gpsVal); }
      applyStopDestinationFromLoc(stop);
      if (state.locationByIndex) state.locationByIndex[target] = stop.loc;
    }
    var payload = { rowIndex: target, monthTab: state.selectedMonth, data: patch };
    window.F88_API.post('updateCustomer', payload).then(function () {
      writeMissionCache();
      if (state.routeBuilt) saveMissionRoute();
      showToast('Đã lưu GPS ấp ' + (type === 'old' ? 'cũ' : 'mới') + '.', 'success');
      renderMissionList();
      renderMissionMap();
    }).catch(function (error) {
      console.error(error);
      if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
        window.F88Offline.enqueue({ kind: 'updateCustomer', payload: payload });
        renderMissionList();
        renderMissionMap();
        showToast('Mất mạng: đã lưu GPS ấp trên máy, sẽ đồng bộ sau.', 'warning');
        return;
      }
      showToast('Không lưu được GPS ấp.', 'danger');
    });
  }

  function buildMissionGpsPanel(rowIndex, customer, loc) {
    var extras = ensureLocGpsExtra(loc, customer);
    var rows = extras.map(function (g) {
      var val = g.raw || '';
      return '<div class="mission-gps-row">' +
        '<span class="gps-label">' + escapeHtml(g.label) + '</span>' +
        '<input id="missionGpsExtra_' + rowIndex + '_' + g.index + '" class="form-control form-control-sm" value="' + escapeHtml(val) + '" placeholder="Lat, Lng" onclick="event.stopPropagation()" />' +
        '<button type="button" class="btn btn-sm btn-outline-primary" title="Lấy GPS hiện tại" onclick="captureMissionExtraGps(' + rowIndex + ', ' + g.index + ')">📍</button>' +
        '<button type="button" class="btn btn-sm btn-success" onclick="saveMissionExtraGps(' + rowIndex + ', ' + g.index + ')">Lưu</button>' +
        '</div>';
    }).join('');
    return '<div class="small fw-bold text-primary mb-1">🛰️ GPS 1 – 5 (chỉ lưu điểm, không check)</div>' +
      '<div class="small text-secondary mb-2">Khi chưa có GPS chính, điểm đến tuyến sẽ lấy lần lượt GPS 1 → GPS 5, sau đó mới tới GPS ấp. Các điểm GPS 1–5 hiện thêm trên bản đồ.</div>' +
      rows;
  }

  function captureMissionExtraGps(rowIndex, extraIdx) {
    var target = Number(rowIndex);
    var idx = Number(extraIdx);
    if (!navigator.geolocation) { showToast('Trình duyệt không hỗ trợ định vị GPS.', 'danger'); return; }
    showToast('Đang lấy GPS hiện tại...', 'primary');
    navigator.geolocation.getCurrentPosition(function (pos) {
      var gps = pos.coords.latitude.toFixed(6) + ', ' + pos.coords.longitude.toFixed(6);
      var input = document.getElementById('missionGpsExtra_' + target + '_' + idx);
      if (input) input.value = gps;
      showToast('Đã lấy GPS ' + idx + ': ' + gps + ' (bấm Lưu để lưu điểm).', 'success');
    }, function () {
      showToast('Không lấy được GPS hiện tại.', 'danger');
    }, { enableHighAccuracy: true, timeout: 12000 });
  }

  function saveMissionExtraGps(rowIndex, extraIdx) {
    var target = Number(rowIndex);
    var idx = Number(extraIdx);
    if (!(idx >= 1 && idx <= 5)) return;
    var field = 'GPS_' + idx;
    var input = document.getElementById('missionGpsExtra_' + target + '_' + idx);
    var value = input ? input.value.trim() : '';
    if (value && !parseGpsCoord(value)) {
      showToast('Tọa độ GPS ' + idx + ' không hợp lệ (cần dạng Lat, Lng).', 'danger');
      return;
    }
    var stop = findMissionStop(target);
    var customer = stop ? stop.customer : (state.allData || []).find(function (c, idx) { return Number(getCustomerRowIndex(c, idx + 2)) === target; });
    if (!customer) { showToast('Không tìm thấy khách để lưu GPS.', 'danger'); return; }
    var oldValue = toText(getField(customer, [field]));
    customer[field] = value;
    var loc = stop ? stop.loc : null;
    if (loc) {
      var extras = ensureLocGpsExtra(loc, customer);
      extras[idx - 1] = { index: idx, field: field, label: 'GPS ' + idx, raw: value, coord: parseGpsCoord(value) };
      loc.gpsExtra = extras;
      applyStopDestinationFromLoc(stop);
      if (state.locationByIndex) state.locationByIndex[target] = loc;
    }
    function refreshAfterSave() {
      writeMissionCache();
      if (state.routeBuilt) saveMissionRoute();
      renderMissionList();
      renderMissionMap();
    }
    var payload = { rowIndex: target, monthTab: state.selectedMonth, data: {} };
    payload.data[field] = value;
    window.F88_API.post('updateCustomer', payload).then(function () {
      refreshAfterSave();
      showToast('Đã lưu ' + field + ' (không check).', 'success');
    }).catch(function (error) {
      console.error(error);
      if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
        refreshAfterSave();
        window.F88Offline.enqueue({ kind: 'updateCustomer', payload: payload });
        showToast('Mất mạng: đã lưu ' + field + ' trên máy, sẽ đồng bộ sau.', 'warning');
        return;
      }
      customer[field] = oldValue;
      if (loc) {
        var ex = ensureLocGpsExtra(loc, customer);
        ex[idx - 1] = { index: idx, field: field, label: 'GPS ' + idx, raw: oldValue, coord: parseGpsCoord(oldValue) };
        loc.gpsExtra = ex;
        applyStopDestinationFromLoc(stop);
      }
      renderMissionList();
      renderMissionMap();
      showToast('Không lưu được ' + field + '.', 'danger');
    });
  }

  function openMissionApPanelFromMap(rowIndex) {
    var target = Number(rowIndex);
    if (!target) return;
    if (state.map && typeof state.map.closePopup === 'function') state.map.closePopup();
    var inRoute = (state.stops || []).some(function (s) { return Number(s.rowIndex) === target; });
    if (!inRoute) state.checkedTodayOpen = true;
    state.expandedRow = target;
    renderMissionList();
    var panel = document.getElementById('missionApPanel_' + target);
    if (panel) panel.classList.remove('d-none');
    var item = findMissionCardEl(target);
    if (item && typeof item.scrollIntoView === 'function') item.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Danh sách "đã check hôm nay" lấy theo thời gian Check_Time của TOÀN BỘ khách,
  // không phụ thuộc khách có nằm trong tuyến hay không.
  function buildCheckedStopFromCustomer(c, rowIndex, stop, context) {
    if (!stop) stop = buildMissionStopFromCustomer(c, rowIndex, context);
    stop.customer = c;
    stop.rowIndex = rowIndex;
    stop.checkedToday = true;
    stop.typeLabel = '✅ Đã check hôm nay';
    stop.colorClass = 'route-label-checked';
    stop.order = '';
    stop.plannedTime = null;
    stop.plannedText = 'Đã check';
    stop.hamletStopCount = 1;
    if (!stop.loc) stop.loc = (state.locationByIndex || {})[rowIndex] || null;
    if (stop.loc) ensureLocGpsExtra(stop.loc, c);
    return stop;
  }

  function getCheckedTodayStops() {
    var key = todayKey();
    ensureMissionLocationMaps();
    var stopByRow = {};
    (state.stops || []).forEach(function (s) { stopByRow[Number(s.rowIndex)] = s; });
    var context = buildCoverageContext();
    var entries = [];
    var seen = {};
    (state.allData || []).forEach(function (c, idx) {
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      if (seen[rowIndex]) return;
      if (!isCheckedOnDate(c, key)) return;
      seen[rowIndex] = true;
      entries.push({
        stop: buildCheckedStopFromCustomer(c, rowIndex, stopByRow[rowIndex], context),
        time: parseDate(getField(c, ['Check_Time']))
      });
    });
    entries.sort(function (a, b) { return (b.time ? b.time.getTime() : 0) - (a.time ? a.time.getTime() : 0); });
    return entries.map(function (e) { return e.stop; });
  }

  // ── Vùng "Đang làm việc" ──────────────────────────────────────────────
  // Tích độc lập với tuyến: khách được ghim lên đầu trang, tuyến bên dưới giữ nguyên.
  function saveMissionWorkingSet() {
    try {
      localStorage.setItem(WORKING_CACHE_KEY, JSON.stringify({
        selectedMonth: state.selectedMonth,
        open: state.workingOpen,
        entries: state.workingEntries || []
      }));
    } catch (e) {}
  }

  function loadMissionWorkingSet(monthKey) {
    state.workingEntries = [];
    try {
      var raw = localStorage.getItem(WORKING_CACHE_KEY);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (!saved || saved.selectedMonth !== monthKey || !Array.isArray(saved.entries)) return;
      state.workingEntries = saved.entries.filter(function (e) { return e && (e.id || e.rowIndex); });
      if (saved.open === false) state.workingOpen = false;
    } catch (e) {}
  }

  function clearMissionWorkingSet() {
    state.workingEntries = [];
    try { localStorage.removeItem(WORKING_CACHE_KEY); } catch (e) {}
  }

  function clearMissionWorkingList() {
    if (!state.workingEntries.length) return;
    clearMissionWorkingSet();
    renderMissionList();
    renderMissionMap();
    showToast('Đã xóa danh sách đang làm việc.', 'info');
  }

  function isMissionWorking(stopOrRowIndex) {
    if (!state.workingEntries.length) return false;
    var customer = null;
    var rowIndex = 0;
    if (stopOrRowIndex && typeof stopOrRowIndex === 'object') {
      customer = stopOrRowIndex.customer;
      rowIndex = Number(stopOrRowIndex.rowIndex);
    } else {
      rowIndex = Number(stopOrRowIndex);
    }
    if (!rowIndex) return false;
    var id = customer ? historyIdentity(customer) : '';
    if (!id) {
      var stop = findMissionStop(rowIndex);
      if (stop && stop.customer) {
        customer = stop.customer;
        id = historyIdentity(customer);
      }
    }
    if (!id) id = 'row:' + rowIndex;
    return state.workingEntries.some(function (e) {
      return e.id === id || Number(e.rowIndex) === rowIndex;
    });
  }

  function toggleMissionWorking(rowIndex) {
    var target = Number(rowIndex);
    var stop = findMissionStop(target);
    var customer = (stop && stop.customer) || null;
    var id = customer ? historyIdentity(customer) : ('row:' + target);
    if (!id) {
      showToast('Không tìm thấy khách để đánh dấu.', 'warning');
      return;
    }
    var pos = -1;
    for (var i = 0; i < state.workingEntries.length; i++) {
      var e = state.workingEntries[i];
      if (e.id === id || Number(e.rowIndex) === target) { pos = i; break; }
    }
    if (pos >= 0) {
      state.workingEntries.splice(pos, 1);
    } else {
      state.workingEntries.push({
        id: id,
        rowIndex: target,
        name: (stop && stop.name) || (customer ? toText(getField(customer, ['Ten_khach_hang'])) : '') || ''
      });
    }
    saveMissionWorkingSet();
    renderMissionList();
    renderMissionMap();
  }

  function toggleMissionWorkingOpen() {
    state.workingOpen = !state.workingOpen;
    saveMissionWorkingSet();
    renderMissionWorkingList();
  }

  function getWorkingStops() {
    if (!state.workingEntries.length) return [];
    ensureMissionLocationMaps();
    var stopByRow = {};
    (state.stops || []).forEach(function (s) { stopByRow[Number(s.rowIndex)] = s; });
    var checkedByRow = {};
    (state.checkedTodayStops || []).forEach(function (s) { checkedByRow[Number(s.rowIndex)] = s; });
    var byId = {};
    var byRow = {};
    (state.allData || []).forEach(function (c, idx) {
      var rIdx = getCustomerRowIndex(c, idx + 2);
      var id = historyIdentity(c);
      if (id && !byId[id]) byId[id] = { customer: c, rowIndex: rIdx };
      if (!byRow[rIdx]) byRow[rIdx] = { customer: c, rowIndex: rIdx };
    });
    var context = null;
    var stops = [];
    var keptEntries = [];
    state.workingEntries.forEach(function (entry) {
      var hit = (entry.id && byId[entry.id]) || byRow[Number(entry.rowIndex)];
      if (!hit) return;
      keptEntries.push({
        id: entry.id || historyIdentity(hit.customer) || ('row:' + hit.rowIndex),
        rowIndex: hit.rowIndex,
        name: toText(getField(hit.customer, ['Ten_khach_hang'])) || entry.name || ''
      });
      var base = stopByRow[hit.rowIndex] || checkedByRow[hit.rowIndex];
      var stop = base ? Object.assign({}, base)
        : buildMissionStopFromCustomer(hit.customer, hit.rowIndex, context || (context = buildCoverageContext()));
      stop.customer = hit.customer;
      stop.rowIndex = hit.rowIndex;
      stop.inRoute = !!stopByRow[hit.rowIndex];
      if (!stop.loc) stop.loc = (state.locationByIndex || {})[hit.rowIndex] || null;
      if (stop.loc) ensureLocGpsExtra(stop.loc, hit.customer);
      stops.push(stop);
    });
    stops.forEach(function (s, i) { s.workingOrder = i + 1; });
    if (keptEntries.length !== state.workingEntries.length) {
      state.workingEntries = keptEntries;
      saveMissionWorkingSet();
    }
    return stops;
  }

  function renderMissionWorkingList() {
    var card = document.getElementById('missionWorkingCard');
    var listEl = document.getElementById('missionWorkingList');
    var stops = getWorkingStops();
    setText('missionWorkingCount', String(stops.length));
    if (!card || !listEl) return;
    card.classList.toggle('d-none', !stops.length);
    if (!stops.length) {
      listEl.innerHTML = '';
      return;
    }
    listEl.innerHTML = stops.map(function (stop) { return renderMissionStopCard(stop, true, true); }).join('');
    var bodyEl = document.getElementById('missionWorkingBody');
    if (bodyEl) bodyEl.classList.toggle('d-none', !state.workingOpen);
    var btn = document.getElementById('missionWorkingToggleBtn');
    if (btn) btn.textContent = state.workingOpen ? '▴ Thu gọn' : '▾ Mở danh sách';
  }

  function openMissionWorkingDetail(rowIndex) {
    var target = Number(rowIndex);
    var sel = '.route-item[data-row="' + target + '"]';
    var el = document.querySelector('#missionList ' + sel) || document.querySelector('#missionCheckedTodayList ' + sel);
    if (!el) {
      showToast('Không tìm thấy khách trong danh sách tuyến bên dưới.', 'warning');
      return;
    }
    var region = el.parentElement;
    if (region && region.classList.contains('d-none')) {
      state.checkedTodayOpen = true;
      renderMissionList();
      el = document.querySelector('#missionCheckedTodayList ' + sel);
      if (!el) return;
    }
    if (!el.classList.contains('is-open')) toggleMissionCustomer(target);
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderMissionStopCard(stop, inCheckedRegion, compact) {
    var c = stop.customer;
    var rowIndex = stop.rowIndex;
    var isOpen = Number(state.expandedRow) === Number(rowIndex);
    var loc = stop.loc || {};
    var photos = readPhotos(c, rowIndex);
    var photo = photos[0] || '';
    var checkInfo = getCustomerCheckTypeInfo(c);
    if (stop.checkCount > checkInfo.total) checkInfo.total = stop.checkCount;
    var isChecked = !!stop.checkedToday;
    var isWorking = isMissionWorking(stop);
    var workingCheckHtml = '<label class="working-pin-check' + (isWorking ? ' is-on' : '') + '" title="Tích để ghim khách lên danh sách Đang làm việc (không đổi tuyến)" onclick="event.stopPropagation()">' +
      '<input type="checkbox"' + (isWorking ? ' checked' : '') + ' onchange="toggleMissionWorking(' + rowIndex + ')" /> 🎯 Đang làm</label>';
    var gpsChinhText = loc.gpsChinh ? (loc.gpsChinh.lat.toFixed(6) + ', ' + loc.gpsChinh.lng.toFixed(6)) : '---';
    var gpsNewText = loc.gpsApNew ? (loc.gpsApNew.lat.toFixed(6) + ', ' + loc.gpsApNew.lng.toFixed(6)) : '---';
    var gpsOldText = loc.gpsApOld ? (loc.gpsApOld.lat.toFixed(6) + ', ' + loc.gpsApOld.lng.toFixed(6)) : '---';
    var gpsExtras = loc.gpsExtra && loc.gpsExtra.length ? loc.gpsExtra : buildGpsExtraList(c);
    var gpsExtraLine = gpsExtras.map(function (g) {
      return '<b>' + escapeHtml(g.label) + ':</b> ' + (g.coord ? (g.coord.lat.toFixed(6) + ', ' + g.coord.lng.toFixed(6)) : '---');
    }).join(' • ');
    var destText = stop.coord ? (stop.coord.lat.toFixed(6) + ', ' + stop.coord.lng.toFixed(6)) : 'Chưa có tọa độ';
    var apNewShort = loc.apNew || '---';
    var apOldShort = loc.apOld || '---';
    var shortAddress = 'Mới: ' + apNewShort + ' • Cũ: ' + apOldShort + (loc.xa ? ' • ' + loc.xa : '');
    var noteText = stop.noteText || toText(getField(c, ['Ghi_chu']));
    var sameHamletBadge = (!inCheckedRegion && stop.hamletStopCount > 1)
      ? '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle" title="Cùng ấp: ' + escapeHtml(shortAddress) + '">🏘️ Cùng ấp</span>'
      : '';
    var nav = getMissionNavigation(stop);
    var dirUrl = buildNavigationUrl(stop);
    var phone = toText(getField(c, ['sdt']));
    var debt = parseMoney(getField(c, ['Du_no_goc', 'Du_no_phan_bo', 'Du_no']));
    var totalRec = parseMoney(getField(c, ['TOTAL_RECOVERY', 'TOTAL_RECOVERY(Tổng tiền đã thanh toán)']));
    var ratio = (debt + totalRec) > 0 ? Math.round((totalRec / (debt + totalRec)) * 1000) / 10 : null;
    var paidPeriodsRaw = toText(getField(c, ['So_ky_da_dong']));
    var paidPeriodsText = paidPeriodsRaw === '' ? '—' : paidPeriodsRaw + ' kỳ';
    var dueDaysRaw = toText(getField(c, ['Ngay_qua_han', 'Ngay_qua_han_Adjust']));
    var bucket = toText(getField(c, ['Bucket_hien_tai', 'Bucket_phan_bo (2)', 'Bucket_goc', 'Bucket_phan_bo', 'Bucket']));
    var noteCase = toText(getField(c, ['Note_case', 'Note case']));
    var nguon = toText(getField(c, ['Nguon', 'Nguồn']));
    var lyDoKho = toText(getField(c, ['Ly_do_kho', 'Lý do khó', 'LyDoKho']));
    var xeStatus = (window.F88Priority && window.F88Priority.normalizeVehicle)
      ? window.F88Priority.normalizeVehicle(getField(c, ['Tinh_trang_xe', 'Tình trạng xe', 'TinhTrangXe']))
      : toText(getField(c, ['Tinh_trang_xe']));
    var cif = toText(getField(c, ['CIF_CODE', 'CIF']));
    var contactName = toText(getField(c, ['Nguoi_lien_he']));
    var kpiGrid = '<div class="route-kpi-grid">' +
      '<div class="route-kpi-item"><span class="k-label">💰 Dư nợ gốc</span><span class="k-value text-danger">' + (debt > 0 ? escapeHtml(formatMoney(debt)) : '---') + '</span></div>' +
      '<div class="route-kpi-item"><span class="k-label">💼 Lũy kế thu' + (ratio !== null ? ' (' + ratio + '%)' : '') + '</span><span class="k-value text-success">' + (totalRec > 0 ? escapeHtml(formatMoney(totalRec)) : '---') + '</span></div>' +
      '<div class="route-kpi-item"><span class="k-label">📅 Số kỳ đã đóng</span><span class="k-value">' + escapeHtml(paidPeriodsText) + '</span></div>' +
      '<div class="route-kpi-item"><span class="k-label">⏳ Quá hạn' + (bucket ? ' • 📦 ' + escapeHtml(bucket) : '') + '</span><span class="k-value">' + (dueDaysRaw ? escapeHtml(dueDaysRaw) + ' ngày' : '---') + '</span></div>' +
      '</div>';
    var profileParts = [];
    if (noteCase) profileParts.push('<b>🏷️ Note case:</b> ' + escapeHtml(noteCase));
    if (xeStatus) profileParts.push('<b>🚗 Xe:</b> ' + escapeHtml(xeStatus));
    if (lyDoKho) profileParts.push('<b>🚧 Lý do khó:</b> ' + escapeHtml(lyDoKho));
    if (nguon) profileParts.push('<b>🔖 Nguồn:</b> ' + escapeHtml(nguon));
    if (cif) profileParts.push('<b>🆔 CIF:</b> ' + escapeHtml(cif));
    if (contactName) profileParts.push('<b>👤 Liên hệ:</b> ' + escapeHtml(contactName));
    var profileLine = profileParts.length ? '<div class="info-line">' + profileParts.join(' • ') + '</div>' : '';
    var infoBox = '<div class="route-info-box">' +
      '<div class="info-line"><b>🏠 Ấp mới:</b> ' + escapeHtml(loc.apNew || '---') + ' • <b>Ấp cũ:</b> ' + escapeHtml(loc.apOld || '---') + '</div>' +
      '<div class="info-line"><b>📍 Xã/Thường trú:</b> ' + escapeHtml(loc.xa || '---') + ' • <b>📞 SĐT:</b> ' + escapeHtml(phone || '---') + '</div>' +
      '<div class="info-line"><b>🛰️ GPS chính:</b> ' + escapeHtml(gpsChinhText) + ' • <b>GPS ấp mới:</b> ' + escapeHtml(gpsNewText) + ' • <b>GPS ấp cũ:</b> ' + escapeHtml(gpsOldText) + '</div>' +
      '<div class="info-line"><b>🛰️ GPS 1–5:</b> ' + gpsExtraLine + '</div>' +
      '<div class="info-line"><b>🧭 Điểm đến tuyến:</b> ' + escapeHtml(destText) +
        ' <span class="badge ' + (stop.coordApprox ? 'bg-warning text-dark' : 'bg-success-subtle text-success-emphasis border border-success-subtle') + '">' + escapeHtml(stop.coordLabel || 'Chưa có GPS') + '</span>' +
        (stop.hamletInfo && stop.hamletInfo.approx
          ? (stop.hamletInfo.approxCommuneCenter
              ? ' <span class="small text-warning-emphasis">trung tâm xã' + (stop.hamletInfo.commune ? ' ' + escapeHtml(stop.hamletInfo.commune) : '') + '</span>'
              : ' <span class="small text-warning-emphasis">gần ' + escapeHtml(stop.hamletInfo.approxNeighbor || '') + (stop.hamletInfo.approxSameCommune ? ' (cùng xã)' : '') + '</span>')
          : '') +
      '</div>' +
      (noteText ? '<div class="info-line text-success-emphasis"><b>📝 Ghi chú:</b> ' + escapeHtml(noteText) + '</div>' : '') +
      profileLine +
      '</div>';
    var scoreLine = '<div class="small text-secondary mb-2">⭐ Điểm ưu tiên: <b>' + stop.score + '</b>' +
      (stop.caseScore !== null && stop.caseScore !== undefined ? ' • 💼 Điểm case: <b>' + stop.caseScore + '</b>' : '') +
      ' • Điểm tuyến (gồm số lần check): <b>' + (stop.routeScore != null ? stop.routeScore : stop.score) + '</b> • Check trong kỳ: <b>' + checkInfo.total + ' lần</b>' + (checkInfo.typeText ? ' (' + escapeHtml(checkInfo.typeText) + ')' : '') + ' • Dự kiến: <b>' + escapeHtml(stop.plannedText) + '</b>' +
      (stop.appointmentUpcoming && stop.appointmentDateText ? ' • <span class="text-warning-emphasis fw-bold">📅 Check trước hẹn ' + escapeHtml(stop.appointmentDateText) + '</span>' : '') + '</div>';
    var maxPhotos = (window.F88Photos && window.F88Photos.MAX_PHOTOS) || 12;
    var cardClass = 'route-item' + (isOpen ? ' is-open' : '') + (isChecked ? ' route-item-checked' : '') + (compact ? ' route-item-working' : '');
    var cardOnclick = compact ? 'openMissionWorkingDetail(' + rowIndex + ')' : 'toggleMissionCustomer(' + rowIndex + ')';
    var headBlock = '' +
      '<div class="' + cardClass + '" data-row="' + rowIndex + '" onclick="' + cardOnclick + '">' +
        '<div class="route-head">' +
          '<div class="route-head-top">' +
            (inCheckedRegion ? '' : '<span class="route-drag-handle" title="Kéo lên/xuống để sắp xếp" onclick="event.stopPropagation()" onpointerdown="onMissionDragStart(event, ' + rowIndex + ')" onpointermove="onMissionDragMove(event)" onpointerup="onMissionDragEnd(event)" onpointercancel="onMissionDragEnd(event)">⋮⋮</span>') +
            '<span class="route-label ' + stop.colorClass + '">' + escapeHtml(stop.typeLabel) + '</span>' +
            '<span class="route-order">' + (stop.workingOrder
              ? ('🎯' + stop.workingOrder + (stop.order ? ' · #' + stop.order : ''))
              : ((isChecked && !stop.order) ? '✓' : '#' + stop.order)) + '</span>' +
            '<span class="route-time">' + (isChecked ? '✅ ' : '⏰ ') + escapeHtml(stop.plannedText) + '</span>' +
            (compact
              ? '<button type="button" class="route-open-btn" onclick="event.stopPropagation(); openMissionWorkingDetail(' + rowIndex + ')">🔎 Chi tiết ▾</button>'
              : '<button type="button" class="route-open-btn" onclick="event.stopPropagation(); toggleMissionCustomer(' + rowIndex + ')">' + (isOpen ? 'Thu gọn ▴' : 'Chi tiết ▾') + '</button>') +
          '</div>' +
          '<div class="route-name-row">' +
            '<span class="route-name">' + escapeHtml(stop.name) + '</span>' +
            (isChecked ? '<span class="badge bg-success text-white">✅ Đã check</span>' : '') +
            sameHamletBadge +
            (stop.workingOrder && !stop.inRoute ? '<span class="badge bg-light text-dark border" title="Khách được ghim nhưng không nằm trong tuyến hiện tại">⬆️ Ngoài tuyến</span>' : '') +
            (photos.length ? '<button type="button" class="btn btn-sm btn-outline-secondary py-0 px-2" title="Mở ảnh khách" onclick="event.stopPropagation(); openMissionPhotoModal(' + rowIndex + ', 0)">📷 ' + photos.length + '</button>' : '') +
          '</div>' +
          '<div class="route-address-head" title="' + escapeHtml(shortAddress) + '">📍 ' + escapeHtml(shortAddress) + '</div>' +
          '<div class="route-badges-head">' +
            workingCheckHtml +
            '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">📊 ' + checkInfo.total + ' lần check</span>' +
            (checkInfo.onlyAo ? '<span class="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle">🛡️ Ảo</span>' : '') +
            (checkInfo.hasGps ? '<span class="badge bg-success text-white">📍 GPS thật · 🏠 Đã tìm ra nhà</span>' : '') +
            (stop.gomAdded ? '<span class="badge bg-primary-subtle text-primary-emphasis border border-primary-subtle" title="Khách chưa check được gom vào tuyến theo ưu tiên ấp/xã">➕ Gom ấp/xã</span>' : '') +
            (state.bigContractMode !== 'off' && stop.isBigContract ? '<span class="badge bg-danger-subtle text-danger-emphasis border border-danger-subtle" title="Hợp đồng vay ước tính ≥ ' + escapeHtml(formatMoney(BIG_CONTRACT_MIN)) + ' (dư nợ gốc + lũy kế đã thu)">💰 HĐ ' + Math.round((stop.contractValue || 0) / 1000000) + 'tr</span>' : '') +
            (stop.caseScore !== null && stop.caseScore !== undefined ? '<span class="badge border ' + escapeHtml(stop.caseTierCls || 'bg-light text-dark') + '" title="' + escapeHtml(stop.caseTierLabel || '') + ' — chỉ dữ liệu tab kỳ' + (missionCaseCriteria().ignoreDue ? ', không tính ngày tới hạn' : '') + '">💼 ' + stop.caseScore + (stop.casePull ? ' (kéo vào tuyến)' : '') + '</span>' : '') +
            ((!checkInfo.hasAo && !checkInfo.hasGps && checkInfo.total > 0) ? '<span class="badge bg-light text-dark border">❔ Chưa rõ ảo/thật</span>' : '') +
            (noteText ? '<span class="text-secondary small text-truncate" style="max-width:200px;" title="' + escapeHtml(noteText) + '">📝 ' + escapeHtml(noteText) + '</span>' : '') +
            (!inCheckedRegion ? '<button type="button" class="route-delete-btn ms-auto" title="Xóa khách khỏi lộ trình" onclick="event.stopPropagation(); removeMissionStop(' + rowIndex + ')">🗑 Xóa</button>' : '') +
          '</div>' +
        '</div>';
    if (compact) {
      return headBlock +
        '<div class="route-badges-head mt-1">' +
          '<button type="button" class="btn btn-sm fw-bold text-white" style="background-color:#6f42c1;" onclick="event.stopPropagation(); performMissionCheck(' + rowIndex + ', \'AO\')">🛡️ Check Ảo</button>' +
          '<button type="button" class="btn btn-sm btn-success fw-bold" onclick="event.stopPropagation(); performMissionCheck(' + rowIndex + ', \'GPS\')">📍 Check GPS</button>' +
          '<a class="btn btn-sm btn-outline-primary fw-bold" href="' + dirUrl + '" target="_blank" rel="noopener" onclick="event.stopPropagation()">🧭 Chỉ đường</a>' +
          (phone ? '<a class="btn btn-sm btn-outline-success fw-bold" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '" onclick="event.stopPropagation()">📞 Gọi</a>' : '') +
          '<button type="button" class="btn btn-sm btn-outline-secondary fw-bold" title="Ảnh cả ấp để hỏi dân" onclick="event.stopPropagation(); openMissionAskBoard(' + rowIndex + ')">📷 Hỏi dân</button>' +
        '</div>' +
      '</div>';
    }
    return headBlock +
        '<div class="route-detail ' + (isOpen ? '' : 'd-none') + '" onclick="event.stopPropagation()">' +
          '<div class="row g-2">' +
            '<div class="col-12 col-md-4">' +
              renderMissionPhotoBlockHtml(c, rowIndex) +
              '<div class="route-photo-actions">' +
                '<label class="btn btn-sm btn-outline-secondary mb-0" onclick="event.stopPropagation()">📷 Thêm ảnh<input type="file" accept="image/*" multiple class="d-none" onchange="handleMissionPhotoUpload(' + rowIndex + ', this)" /></label>' +
                (photos.length ? '<button type="button" class="btn btn-sm btn-outline-primary" onclick="openMissionPhotoModal(' + rowIndex + ', 0)">🔍 Xem (' + photos.length + ')</button>' : '') +
                (photos.length ? '<button type="button" class="btn btn-sm btn-outline-danger btn-full" onclick="deleteMissionPhoto(' + rowIndex + ')">🗑️ Xóa tất cả ảnh</button>' : '') +
              '</div>' +
              '<div class="small text-secondary mt-1">Tối đa ' + maxPhotos + ' ảnh/khách (lưu trên máy này).</div>' +
              '<div class="mt-2"><a class="btn btn-outline-primary w-100 fw-bold" href="' + dirUrl + '" target="_blank" rel="noopener">🧭 Điều hướng ưu tiên' + (nav && nav.label ? ' (' + escapeHtml(nav.label) + ')' : '') + '</a></div>' +
            '</div>' +
            '<div class="col-12 col-md-8">' +
              kpiGrid +
              infoBox +
              scoreLine +
              '<div class="route-action-grid">' +
                '<button type="button" class="btn fw-bold text-white" style="background-color:#6f42c1;" onclick="performMissionCheck(' + rowIndex + ', \'AO\')">🛡️ Check Ảo</button>' +
                '<button type="button" class="btn btn-success fw-bold" onclick="performMissionCheck(' + rowIndex + ', \'GPS\')">📍 Check GPS</button>' +
                '<button type="button" class="btn btn-outline-warning fw-bold" onclick="toggleMissionPanel(' + rowIndex + ', \'ap\')">🛰️ GPS ấp</button>' +
                '<button type="button" class="btn btn-outline-primary fw-bold" onclick="toggleMissionPanel(' + rowIndex + ', \'gps\')">🛰️ GPS 1–5</button>' +
                '<button type="button" class="btn btn-outline-secondary fw-bold" onclick="toggleMissionPanel(' + rowIndex + ', \'classify\')">🏷️ Phân loại</button>' +
                (phone ? '<a class="btn btn-outline-success" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '">📞 Gọi ' + escapeHtml(phone) + '</a>' : '') +
                (!inCheckedRegion ? '<button type="button" class="btn btn-outline-danger fw-bold btn-full" onclick="removeMissionStop(' + rowIndex + ')">🗑 Xóa khỏi lộ trình</button>' : '') +
              '</div>' +
              '<div id="missionApPanel_' + rowIndex + '" class="d-none mb-2 p-2 bg-light border rounded" onclick="event.stopPropagation()">' +
                buildMissionApPanel(rowIndex, c, loc) +
              '</div>' +
              '<div id="missionGpsPanel_' + rowIndex + '" class="d-none mb-2 p-2 bg-light border rounded" onclick="event.stopPropagation()">' +
                buildMissionGpsPanel(rowIndex, c, loc) +
              '</div>' +
              '<div id="missionClassifyPanel_' + rowIndex + '" class="d-none mb-2 p-2 bg-light border rounded" onclick="event.stopPropagation()">' +
                '<div class="small fw-bold text-secondary mb-1">🏷️ Phân loại khách hàng (chọn để cập nhật):</div>' +
                (checkInfo.houseFound && toText(getField(c, ['Trang_thai_tim_nha'])) !== 'Gặp khách hàng'
                  ? '<div class="small text-primary mb-1">🏠 Đã có check GPS nên vẫn tính là thật và đã tìm ra nhà' + (toText(getField(c, ['Check_Ao'])) ? ' (các lần check ảo sau không hạ trạng thái)' : '') + '.</div>'
                  : '') +
                '<div class="row g-2">' + buildMissionClassifySelects(c, rowIndex) + '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function applyCheckedTodayFromData() {
    var key = todayKey();
    var byRow = {};
    (state.allData || []).forEach(function (c, idx) { byRow[getCustomerRowIndex(c, idx + 2)] = c; });
    (state.stops || []).forEach(function (s) {
      var c = byRow[Number(s.rowIndex)] || s.customer;
      if (c) s.customer = c;
      s.checkedToday = !!c && isCheckedOnDate(c, key);
    });
  }

  function renderMissionList() {
    var listEl = document.getElementById('missionList');
    var checkedEl = document.getElementById('missionCheckedTodayList');
    applyCheckedTodayFromData();
    var stops = state.stops || [];
    var activeStops = stops.filter(function (s) { return !s.checkedToday; });
    var checkedStops = getCheckedTodayStops();
    state.checkedTodayStops = checkedStops;
    setText('missionListCount', String(activeStops.length));
    setText('missionCheckedTodayCount', String(checkedStops.length));
    if (listEl) {
      if (!activeStops.length) {
        listEl.innerHTML = state.routeBuilt
          ? '<div class="text-center text-muted py-4">Không còn khách trong tuyến (tất cả đã check hôm nay hoặc đã tất toán).</div>'
          : '<div class="text-center text-muted py-4">Chưa có tuyến. Chọn thiết lập bên trên rồi bấm <b>🚀 Lập tuyến</b> để bắt đầu.</div>';
      } else {
        listEl.innerHTML = activeStops.map(function (stop) {
          return renderMissionStopCard(stop, false);
        }).join('');
      }
    }
    if (checkedEl) {
      checkedEl.innerHTML = checkedStops.length
        ? checkedStops.map(function (stop) { return renderMissionStopCard(stop, true); }).join('')
        : '<div class="small text-muted py-2">Chưa có khách nào check hôm nay.</div>';
      checkedEl.classList.toggle('d-none', !state.checkedTodayOpen);
    }
    var toggleBtn = document.getElementById('missionCheckedTodayToggleBtn');
    if (toggleBtn) toggleBtn.textContent = state.checkedTodayOpen ? '▴ Thu gọn' : '▾ Mở danh sách';
    renderMissionWorkingList();
  }

  function toggleMissionCheckedToday() {
    state.checkedTodayOpen = !state.checkedTodayOpen;
    var el = document.getElementById('missionCheckedTodayList');
    if (el) el.classList.toggle('d-none', !state.checkedTodayOpen);
    var btn = document.getElementById('missionCheckedTodayToggleBtn');
    if (btn) btn.textContent = state.checkedTodayOpen ? '▴ Thu gọn' : '▾ Mở danh sách';
  }

  var HISTORY_TYPE_LABEL = { yesterday: 'hôm qua', dayBefore: 'hôm kia' };

  function resetMissionHistory() {
    state.history = { yesterday: createHistoryBucket(), dayBefore: createHistoryBucket() };
    state.historyMonthRows = {};
    renderMissionHistorySections();
  }

  function renderMissionHistorySections() {
    ['yesterday', 'dayBefore'].forEach(function (type) {
      var h = state.history && state.history[type];
      if (!h) return;
      var prefix = type === 'yesterday' ? 'missionYesterday' : 'missionDayBefore';
      var baseLabel = type === 'yesterday' ? 'Khách check hôm qua' : 'Khách check hôm kia';
      var dateText = formatDateDisplay(getHistoryDate(type));
      var labelEl = document.getElementById(prefix + 'Label');
      var metaEl = document.getElementById(prefix + 'Meta');
      var bodyEl = document.getElementById(prefix + 'Body');
      var btnEl = document.getElementById(prefix + 'ToggleBtn');
      if (labelEl) labelEl.textContent = (h.open ? '▴ ' : '▾ ') + baseLabel + ' (' + dateText + ')';
      if (metaEl) {
        if (h.loading) metaEl.textContent = 'Đang tải...';
        else if (h.loaded) metaEl.textContent = h.items.length + ' khách' + (h.source === 'local' ? ' • dữ liệu kỳ' : '');
        else metaEl.textContent = 'Bấm để tải';
      }
      if (btnEl) btnEl.disabled = !!h.loading;
      if (!bodyEl) return;
      if (!h.open) {
        bodyEl.classList.add('d-none');
        bodyEl.innerHTML = '';
        return;
      }
      bodyEl.classList.remove('d-none');
      if (h.loading) {
        bodyEl.innerHTML = '<div class="small text-secondary py-2">⏳ Đang tải danh sách khách check ' + HISTORY_TYPE_LABEL[type] + '...</div>';
        return;
      }
      var html = '';
      if (h.note) html += '<div class="small text-warning-emphasis mb-2">⚠️ ' + escapeHtml(h.note) + '</div>';
      if (!h.items.length) html += '<div class="small text-muted py-2">Không có khách nào check ' + HISTORY_TYPE_LABEL[type] + ' (' + dateText + ').</div>';
      else html += h.items.map(function (item) { return renderMissionHistoryItem(item, type); }).join('');
      bodyEl.innerHTML = html;
    });
  }

  function renderMissionHistoryItem(item, type) {
    var badgeText = type === 'yesterday' ? '✅ Check hôm qua' : '✅ Check hôm kia';
    var c = item.customer;
    var name = c ? (toText(getField(c, ['Ten_khach_hang'])) || item.name || 'Khách hàng') : (item.name || 'Khách hàng');
    var phone = c ? toText(getField(c, ['sdt'])) : '';
    var contract = c ? toText(getField(c, ['so_hd'])) : (item.soHd || '');
    var addr = '';
    if (c) {
      var ap = toText(getField(c, ['WARD_HO_KHAU_AP_NEW'])) || toText(getField(c, ['WARD_HO_KHAU_AP_OLD']));
      var xa = toText(getField(c, ['WARD_HO_KHAU'])) || toText(getField(c, ['WARD_TAM_TRU']));
      addr = [ap, xa].filter(Boolean).join(' • ');
    }
    var checkInfo = c ? getCustomerCheckTypeInfo(c) : { total: 0, hasAo: false, hasGps: false, onlyAo: false, typeText: '' };
    var histType = toText(item.type).toUpperCase();
    var dayGps = histType.indexOf('GPS') !== -1;
    var dayAo = histType.indexOf('AO') !== -1;
    var everReal = checkInfo.hasGps;
    var typeBadges = '';
    if (dayGps || everReal) typeBadges += '<span class="badge bg-success text-white">🛰️ GPS thật · 🏠 Đã tìm ra nhà</span>';
    if (dayAo && !dayGps) typeBadges += '<span class="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle">🛡️ hôm đó check ảo</span>';
    if (!typeBadges && checkInfo.typeText) typeBadges += '<span class="badge bg-light text-dark border">' + escapeHtml(checkInfo.typeText) + '</span>';
    return '' +
      '<div class="history-item">' +
        '<div class="d-flex align-items-center gap-2 flex-wrap">' +
          '<span class="route-label route-label-checked">' + badgeText + '</span>' +
          '<span class="history-name">' + escapeHtml(name) + '</span>' +
          typeBadges +
          (item.matched
            ? '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">📊 ' + checkInfo.total + ' lần check</span>'
            : '<span class="badge bg-light text-secondary border">Không có trong kỳ hiện tại</span>') +
          (contract ? '<span class="small history-meta ms-auto">HĐ: ' + escapeHtml(contract) + '</span>' : '') +
        '</div>' +
        (addr ? '<div class="small history-meta text-truncate mt-1">📍 ' + escapeHtml(addr) + '</div>' : '') +
        (phone ? '<div class="small history-meta mt-1">📞 ' + escapeHtml(phone) + '</div>' : '') +
      '</div>';
  }

  function historyIdentity(customer) {
    var contract = normalizeContract(getField(customer, ['so_hd']));
    if (contract) return 'hd:' + contract;
    var cif = normalizeContract(getField(customer, ['CIF_CODE', 'CIF']));
    if (cif) return 'cif:' + cif;
    return 'nm:' + normalizeCustomerName(getField(customer, ['Ten_khach_hang']));
  }

  function monthKeyFromDateKey(dateKey) {
    var parts = String(dateKey || '').split('-');
    if (parts.length !== 3) return '';
    return parts[1] + parts[0];
  }

  // Check_Time nằm theo kỳ, nên ngày hôm qua/hôm kia rơi sang kỳ khác vẫn phải thấy.
  function fetchHistoryMonthRows(monthKey) {
    if (!state.historyMonthRows) state.historyMonthRows = {};
    if (state.historyMonthRows[monthKey]) return Promise.resolve(state.historyMonthRows[monthKey]);
    if (!window.F88_API || typeof window.F88_API.fetch !== 'function') return Promise.resolve([]);
    return window.F88_API.fetch('getData', { month: monthKey }).then(function (res) {
      var rows = res && Array.isArray(res.data) ? res.data : [];
      state.historyMonthRows[monthKey] = rows;
      return rows;
    }).catch(function () { return []; });
  }

  function buildLocalHistoryItems(dateKey, rows, keyPrefix, taken) {
    var list = [];
    var seen = {};
    (rows || state.allData || []).forEach(function (c, idx) {
      var d = parseDate(getField(c, ['Check_Time']));
      if (!d || formatDateKey(d) !== dateKey) return;
      var identity = historyIdentity(c);
      if (taken && taken[identity]) return;
      if (taken) taken[identity] = true;
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      var key = (keyPrefix || 'r:') + rowIndex;
      if (seen[key]) return;
      seen[key] = true;
      list.push({
        key: key,
        matched: true,
        fromApi: false,
        customer: c,
        rowIndex: rowIndex,
        name: toText(getField(c, ['Ten_khach_hang'])) || 'Khách hàng',
        soHd: toText(getField(c, ['so_hd'])),
        cif: toText(getField(c, ['CIF_CODE', 'CIF'])),
        type: '',
        checkedAt: ''
      });
    });
    return list;
  }

  function matchRowsForHistoryRecord(rows, rec) {
    var contract = normalizeContract(rec.soHd);
    if (contract) {
      for (var ci = 0; ci < rows.length; ci++) {
        if (normalizeContract(getField(rows[ci], ['so_hd'])) === contract) {
          return { customer: rows[ci], rowIndex: getCustomerRowIndex(rows[ci], ci + 2) };
        }
      }
    }
    var cif = normalizeContract(rec.cif);
    if (cif) {
      for (var ii = 0; ii < rows.length; ii++) {
        if (normalizeContract(getField(rows[ii], ['CIF_CODE', 'CIF'])) === cif) {
          return { customer: rows[ii], rowIndex: getCustomerRowIndex(rows[ii], ii + 2) };
        }
      }
    }
    var name = normalizeCustomerName(rec.name);
    if (name) {
      var matches = [];
      rows.forEach(function (c, idx) {
        if (normalizeCustomerName(getField(c, ['Ten_khach_hang'])) === name) {
          matches.push({ customer: c, rowIndex: getCustomerRowIndex(c, idx + 2) });
        }
      });
      if (matches.length === 1) return matches[0];
    }
    return null;
  }

  function matchHistoryRecordToCustomer(rec, monthKey) {
    var rows = state.allData || [];
    if (rec.monthTab && normalizeMonthKey(rec.monthTab) === monthKey && Number(rec.rowIndex) > 0) {
      for (var i = 0; i < rows.length; i++) {
        var rIdx = getCustomerRowIndex(rows[i], i + 2);
        if (rIdx === Number(rec.rowIndex)) return { customer: rows[i], rowIndex: rIdx };
      }
    }
    var hit = matchRowsForHistoryRecord(rows, rec);
    if (hit) return hit;
    var recMonth = normalizeMonthKey(rec.monthTab || '');
    var loaded = state.historyMonthRows || {};
    var keys = Object.keys(loaded);
    for (var k = 0; k < keys.length; k++) {
      if (recMonth && keys[k] !== recMonth) continue;
      hit = matchRowsForHistoryRecord(loaded[k] || [], rec);
      if (hit) return hit;
    }
    return null;
  }

  function mergeHistoryItems(apiRecords, localItems, monthKey, dateKey) {
    var map = {};
    var order = [];
    function addOrMerge(item, fromApi) {
      var existing = map[item.key];
      if (!existing) {
        map[item.key] = item;
        order.push(item.key);
        return;
      }
      if (!existing.customer && item.customer) {
        existing.customer = item.customer;
        existing.rowIndex = item.rowIndex;
        existing.matched = true;
      }
      if (!existing.name && item.name) existing.name = item.name;
      if (!existing.soHd && item.soHd) existing.soHd = item.soHd;
      if (!existing.cif && item.cif) existing.cif = item.cif;
      if (item.fromApi || fromApi) {
        if (item.type) existing.type = item.type;
        if (item.checkedAt) existing.checkedAt = item.checkedAt;
        existing.fromApi = true;
      }
    }
    localItems.forEach(function (it) { addOrMerge(it, false); });
    (apiRecords || []).forEach(function (rec) {
      if (!rec) return;
      if (rec.date && rec.date !== dateKey) return;
      var match = matchHistoryRecordToCustomer(rec, monthKey);
      var key = match
        ? ('r:' + match.rowIndex)
        : ('x:' + toText(rec.monthTab) + ':' + toText(rec.rowIndex) + ':' + normalizeContract(rec.soHd) + ':' + normalizeContract(rec.cif) + ':' + normalizeCustomerName(rec.name));
      addOrMerge({
        key: key,
        matched: !!match,
        fromApi: true,
        customer: match ? match.customer : null,
        rowIndex: match ? match.rowIndex : (Number(rec.rowIndex) || 0),
        name: toText(rec.name),
        soHd: toText(rec.soHd),
        cif: toText(rec.cif),
        type: toText(rec.type),
        checkedAt: toText(rec.checkedAt)
      }, true);
    });
    var items = order.map(function (k) { return map[k]; });
    items.sort(function (a, b) {
      if (a.matched !== b.matched) return a.matched ? -1 : 1;
      var at = toText(a.checkedAt);
      var bt = toText(b.checkedAt);
      if (at && bt && at !== bt) return bt.localeCompare(at);
      return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
    });
    return items;
  }

  function toggleMissionHistory(type) {
    var h = state.history && state.history[type];
    if (!h) return;
    if (h.open) {
      h.open = false;
      renderMissionHistorySections();
      return;
    }
    h.open = true;
    if (!h.loaded && !h.loading) {
      loadMissionHistory(type);
      return;
    }
    renderMissionHistorySections();
  }

  function loadMissionHistory(type) {
    var h = state.history && state.history[type];
    if (!h || h.loading) return;
    var monthKey = state.selectedMonth;
    var dateKey = formatDateKey(getHistoryDate(type));
    h.loading = true;
    h.loaded = false;
    h.items = [];
    h.note = '';
    h.source = '';
    h.dateKey = dateKey;
    renderMissionHistorySections();
    var dataMonthKey = monthKeyFromDateKey(dateKey) || monthKey;
    var taken = {};
    var localItems = buildLocalHistoryItems(dateKey, state.allData, 'r:', taken);
    var apiPromise;
    if (window.F88_API && typeof window.F88_API.fetch === 'function') {
      apiPromise = window.F88_API.fetch('getCheckHistory', { dates: dateKey }).catch(function (err) {
        console.warn('Không tải được lịch sử check:', err);
        return { success: false, records: [] };
      });
    } else {
      apiPromise = Promise.resolve({ success: false, records: [] });
    }
    // Ngày hôm qua/hôm kia thuộc kỳ khác thì quét thêm Check_Time của kỳ đó.
    var extraPromise = dataMonthKey !== monthKey
      ? fetchHistoryMonthRows(dataMonthKey).then(function (rows) {
          return buildLocalHistoryItems(dateKey, rows, 'k' + dataMonthKey + ':r:', taken);
        })
      : Promise.resolve([]);
    Promise.all([apiPromise, extraPromise]).then(function (results) {
      if (state.selectedMonth !== monthKey || state.history[type] !== h) return;
      var res = results[0] || {};
      var extraItems = Array.isArray(results[1]) ? results[1] : [];
      var apiOk = !!(res && res.success !== false && Array.isArray(res.records));
      var apiRecords = apiOk ? res.records : [];
      var items = mergeHistoryItems(apiRecords, localItems.concat(extraItems), monthKey, dateKey);
      h.items = items;
      h.loaded = true;
      h.loading = false;
      var hasLocalOnly = items.some(function (it) { return !it.fromApi; });
      if (apiOk && apiRecords.length) {
        h.source = hasLocalOnly ? 'local' : 'api';
        if (hasLocalOnly) h.note = 'Một phần khách chỉ thấy qua Check_Time trên máy (chưa có bản ghi lịch sử trên máy chủ).';
      } else {
        h.source = 'local';
        h.note = apiOk
          ? 'Máy chủ chưa có bản ghi lịch sử cho ngày này – đang hiển thị theo Check_Time của các kỳ đã tải.'
          : 'Chưa tải được lịch sử từ máy chủ (cần triển khai lại Apps Script để lưu lịch sử check) – đang hiển thị theo Check_Time của các kỳ đã tải.';
      }
      renderMissionHistorySections();
    }).catch(function (err) {
      console.error(err);
      if (state.selectedMonth !== monthKey || state.history[type] !== h) return;
      h.items = mergeHistoryItems([], localItems, monthKey, dateKey);
      h.loaded = true;
      h.loading = false;
      h.source = 'local';
      h.note = 'Không tải được lịch sử – đang hiển thị theo Check_Time của các kỳ đã tải.';
      renderMissionHistorySections();
    });
  }

  function renderMissionMap() {
    if (!window.L || !state.map) return;
    if (state.mapLayer) state.mapLayer.clearLayers();
    else {
      state.mapLayer = L.layerGroup().addTo(state.map);
    }
    var stops = state.stops || [];
    applyCheckedTodayFromData();
    var activeStops = stops.filter(function (s) { return !s.checkedToday; });
    var checkedStops = getCheckedTodayStops();
    state.checkedTodayStops = checkedStops;
    var latlngs = [];
    if (state.userLocation) {
      var userMarker = L.marker([state.userLocation.lat, state.userLocation.lng], {
        icon: L.divIcon({
          className: 'my-location-marker',
          html: '<div style="width:16px;height:16px;border-radius:50%;background:#dc3545;border:3px solid #fff;box-shadow:0 0 8px rgba(0,0,0,.35);"></div>',
          iconSize: [16, 16], iconAnchor: [8, 8]
        })
      }).addTo(state.mapLayer);
      userMarker.bindPopup('<b>📍 Vị trí hiện tại</b>');
    }
    var allCoords = [];
    function addStopMarker(stop) {
      if (!stop.coord) return;
      var isTailChecked = stop.checkedToday && !stop.order;
      var color = getMissionStopColor(stop);
      var approxBorder = stop.coordApprox ? 'dashed' : 'solid';
      var checkedStyle = stop.checkedToday ? 'opacity:.5;filter:grayscale(.65);' : '';
      var isWorking = isMissionWorking(stop);
      var workingStyle = isWorking ? 'box-shadow:0 0 0 3px #f59e0b,0 2px 6px rgba(0,0,0,.35);' : '';
      var badgeText = isTailChecked ? '✓' : stop.order;
      var icon = L.divIcon({
        className: 'route-number-marker',
        html: '<div class="route-badge-alt" style="background:' + color + ';border-style:' + approxBorder + ';' + checkedStyle + workingStyle + '">' + badgeText + '</div>',
        iconSize: [26, 26], iconAnchor: [13, 13]
      });
      var marker = L.marker([stop.coord.lat, stop.coord.lng], { icon: icon }).addTo(state.mapLayer);
      var nav = getMissionNavigation(stop);
      var navUrl = buildNavigationUrl(stop);
      var rowIndex = stop.rowIndex;
      marker.bindPopup(
        '<div style="min-width:220px;font-size:12px;">' +
          '<div class="fw-bold text-primary">' + (stop.order ? '#' + stop.order + ' • ' : '') + escapeHtml(stop.name) + (stop.checkedToday ? ' <span class="badge bg-success">Đã check</span>' : '') + (isWorking ? ' <span class="badge bg-warning text-dark">🎯 Đang làm</span>' : '') + '</div>' +
          '<div>' + escapeHtml(stop.hamletInfo ? stop.hamletInfo.label : '') + '</div>' +
          '<div>⏰ ' + escapeHtml(stop.plannedText) + ' • ' + escapeHtml(stop.typeLabel) + '</div>' +
          '<div>🧭 ' + escapeHtml(stop.coordLabel || 'GPS') + (stop.hamletInfo && stop.hamletInfo.approx
            ? (stop.hamletInfo.approxCommuneCenter ? ' • trung tâm xã' : ' • gần ' + escapeHtml(stop.hamletInfo.approxNeighbor || ''))
            : '') + '</div>' +
          '<div class="small text-secondary">Điều hướng ưu tiên: ' + escapeHtml(nav && nav.label ? nav.label : 'GPS') + '</div>' +
          '<div class="d-flex flex-wrap gap-1 mt-2">' +
            '<button type="button" class="btn btn-sm fw-bold text-white" style="background-color:#6f42c1;" onclick="performMissionCheck(' + rowIndex + ', \'AO\')">🛡️ Check Ảo</button>' +
            '<button type="button" class="btn btn-sm btn-success fw-bold" onclick="performMissionCheck(' + rowIndex + ', \'GPS\')">📍 Check GPS</button>' +
            '<button type="button" class="btn btn-sm ' + (isWorking ? 'btn-warning' : 'btn-outline-warning') + ' fw-bold" onclick="toggleMissionWorking(' + rowIndex + ')">' + (isWorking ? '🎯 Bỏ đang làm' : '🎯 Đang làm') + '</button>' +
            '<button type="button" class="btn btn-sm btn-outline-warning fw-bold" onclick="openMissionApPanelFromMap(' + rowIndex + ')">🛰️ Lấy lại GPS ấp</button>' +
            '<a class="btn btn-sm btn-outline-primary" href="' + navUrl + '" target="_blank" rel="noopener">🧭 ' + escapeHtml(nav && nav.label ? nav.label : 'Điều hướng') + '</a>' +
          '</div>' +
        '</div>'
      );
      if (stop.order) latlngs.push([stop.coord.lat, stop.coord.lng]);
      allCoords.push([stop.coord.lat, stop.coord.lng]);
    }
    function addExtraGpsMarkers(stop) {
      var loc = stop.loc || {};
      if (!loc.gpsExtra || !loc.gpsExtra.length) {
        if (stop.customer) ensureLocGpsExtra(loc, stop.customer);
      }
      var extras = (stop.loc && stop.loc.gpsExtra) || [];
      if (!extras.length) return;
      var usedIdx = -1;
      if (stop.coordLabel && stop.coordLabel.indexOf('GPS ') === 0) {
        var parsedIdx = Number(stop.coordLabel.replace('GPS ', ''));
        if (!isNaN(parsedIdx) && parsedIdx >= 1 && parsedIdx <= 5) usedIdx = parsedIdx;
      }
      extras.forEach(function (g) {
        if (!g || !g.coord) return;
        var isUsedDest = (g.index === usedIdx) ||
          (stop.coord && Math.abs(stop.coord.lat - g.coord.lat) < 1e-6 && Math.abs(stop.coord.lng - g.coord.lng) < 1e-6);
        var lat = g.coord.lat;
        var lng = g.coord.lng;
        if (isUsedDest) lat += 0.00018;
        var extraIcon = L.divIcon({
          className: 'route-extra-gps-marker',
          html: '<div style="border-radius:999px;padding:1px 6px;font-size:10px;font-weight:800;color:#fff;background:#0d9488;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.3);white-space:nowrap;">GPS' + g.index + '</div>',
          iconSize: [40, 20], iconAnchor: [20, 10]
        });
        var m = L.marker([lat, lng], { icon: extraIcon }).addTo(state.mapLayer);
        allCoords.push([g.coord.lat, g.coord.lng]);
        m.bindPopup(
          '<div style="min-width:200px;font-size:12px;">' +
            '<div class="fw-bold text-primary">' + escapeHtml(stop.name) + '</div>' +
            '<div>🛰️ <b>' + escapeHtml(g.label) + '</b> (điểm phụ – không check)</div>' +
            '<div>' + g.coord.lat.toFixed(6) + ', ' + g.coord.lng.toFixed(6) + '</div>' +
            '<div class="small ' + (isUsedDest ? 'text-success fw-bold' : 'text-secondary') + '">' + (isUsedDest ? 'Đang dùng làm điểm đến của khách' : 'Dự phòng (điểm đến hiện tại: ' + escapeHtml(stop.coordLabel || 'chưa có') + ')') + '</div>' +
          '</div>'
        );
      });
    }
    activeStops.forEach(function (stop) {
      addStopMarker(stop);
      addExtraGpsMarkers(stop);
    });
    var checkedSeen = {};
    activeStops.forEach(function (s) { checkedSeen[Number(s.rowIndex)] = true; });
    checkedStops.forEach(function (stop) {
      var key = Number(stop.rowIndex);
      if (checkedSeen[key]) return;
      checkedSeen[key] = true;
      addStopMarker(stop);
      addExtraGpsMarkers(stop);
    });
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: '#0d6efd', weight: 4, opacity: 0.75 }).addTo(state.mapLayer);
    }
    if (allCoords.length) {
      var bounds = L.latLngBounds(allCoords);
      if (state.userLocation) bounds.extend([state.userLocation.lat, state.userLocation.lng]);
      state.map.fitBounds(bounds, { padding: [24, 24], maxZoom: 16 });
    } else if (state.userLocation) {
      state.map.setView([state.userLocation.lat, state.userLocation.lng], 14);
    }
  }

  function initMissionMap() {
    if (!window.L) return;
    if (state.map) return;
    state.map = L.map('missionMap').setView([10.03, 105.77], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.map);
  }

  function updateNextCheckInfo() {
    var el = document.getElementById('missionNextCheck');
    if (!el) return;
    var stops = (state.stops || []).filter(function (s) { return !s.checkedToday; });
    if (!stops.length) {
      el.textContent = '✅ Đã check xong toàn bộ tuyến hôm nay.';
      return;
    }
    var now = Date.now();
    var nextStop = stops.find(function (s) { return s.plannedTime && s.plannedTime.getTime() >= now; }) || stops[stops.length - 1];
    var diffMs = nextStop.plannedTime.getTime() - now;
    if (diffMs > 0) {
      var mins = Math.ceil(diffMs / 60000);
      el.textContent = '⏰ Khách kế tiếp: #' + nextStop.order + ' ' + nextStop.name + ' lúc ' + nextStop.plannedText +
        ' – còn khoảng ' + mins + ' phút (mỗi khách cách ' + state.intervalMinutes + ' phút).';
    } else {
      el.textContent = '🔔 Đã đến giờ check: #' + nextStop.order + ' ' + nextStop.name + ' (dự kiến ' + nextStop.plannedText + ').';
    }
  }

  function toggleMissionCustomer(rowIndex) {
    var target = Number(rowIndex);
    if (!target) return;
    var isSame = Number(state.expandedRow) === target;
    var nextExpanded = isSame ? null : target;
    if (state.pendingResort) {
      state.expandedRow = nextExpanded;
      buildMission();
      return;
    }
    state.expandedRow = nextExpanded;
    var items = document.querySelectorAll('.route-item[data-row]:not(.route-item-working)');
    Array.prototype.forEach.call(items, function (item) {
      var row = Number(item.getAttribute('data-row'));
      var open = !isSame && row === target;
      item.classList.toggle('is-open', open);
      var detail = item.querySelector('.route-detail');
      if (detail) detail.classList.toggle('d-none', !open);
      var chev = item.querySelector('.route-open-btn');
      if (chev) chev.textContent = open ? 'Thu gọn ▴' : 'Chi tiết ▾';
    });
  }

  function toggleMissionPanel(rowIndex, type) {
    var suffix = type === 'ap' ? 'missionApPanel_' : (type === 'gps' ? 'missionGpsPanel_' : 'missionClassifyPanel_');
    var panelId = suffix + rowIndex;
    var panel = document.getElementById(panelId);
    if (!panel) return;
    var willShow = panel.classList.contains('d-none');
    ['missionApPanel_', 'missionGpsPanel_', 'missionClassifyPanel_'].forEach(function (prefix) {
      if (prefix === suffix) return;
      var other = document.getElementById(prefix + rowIndex);
      if (other) other.classList.add('d-none');
    });
    panel.classList.toggle('d-none', !willShow);
  }

  function advanceMissionAfterCheck(previousOrder, checkedRowIndex) {
    var stops = state.stops || [];
    var checkedStop = stops.find(function (s) { return Number(s.rowIndex) === Number(checkedRowIndex); });
    if (checkedStop) {
      checkedStop.checkedToday = true;
      checkedStop.typeLabel = '✅ Đã check hôm nay';
      checkedStop.colorClass = 'route-label-checked';
      checkedStop.checkCount = getCustomerCheckCount(checkedStop.customer);
      checkedStop.order = '';
      checkedStop.plannedTime = null;
      checkedStop.plannedText = 'Đã check';
      checkedStop.hamletStopCount = 1;
      var checkedIdx = stops.indexOf(checkedStop);
      if (checkedIdx >= 0) {
        stops.splice(checkedIdx, 1);
        stops.push(checkedStop);
      }
    }
    refreshMissionStopOrders();
    var prevOrd = Number(previousOrder || 0);
    var nextStop = null;
    stops.forEach(function (s) {
      if (s.checkedToday) return;
      if (Number(s.order) > prevOrd && (!nextStop || Number(s.order) < Number(nextStop.order))) nextStop = s;
    });
    if (!nextStop) {
      nextStop = stops.find(function (s) { return !s.checkedToday; }) || null;
    }
    state.expandedRow = nextStop ? nextStop.rowIndex : null;
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    if (nextStop) {
      setTimeout(function () {
        var el = findMissionCardEl(nextStop.rowIndex);
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }

  function updateMissionCustomerField(rowIndex, fieldName, value) {
    var target = Number(rowIndex);
    var stop = findMissionStop(target);
    var customer = stop ? stop.customer : (state.allData || []).find(function (c, idx) {
      return Number(getCustomerRowIndex(c, idx + 2)) === target;
    });
    if (!customer) return;
    var oldValue = customer[fieldName];
    var wasPending = !!state.pendingResort;
    customer[fieldName] = value;
    state.pendingResort = true;
    if (!window.F88_API || typeof window.F88_API.post !== 'function') return;
    var payload = { rowIndex: target, monthTab: state.selectedMonth, data: {} };
    payload.data[fieldName] = value;
    window.F88_API.post('updateCustomer', payload).then(function () {
      writeMissionCache();
      saveMissionRoute();
      showToast('Đã cập nhật phân loại (tuyến sẽ xếp lại khi đóng/mở khách khác).', 'success');
    }).catch(function (error) {
      console.error(error);
      if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
        writeMissionCache();
        saveMissionRoute();
        window.F88Offline.enqueue({ kind: 'updateCustomer', payload: payload });
        showToast('Mất mạng: đã lưu phân loại trên máy, sẽ đồng bộ sau.', 'warning');
        return;
      }
      customer[fieldName] = oldValue;
      state.pendingResort = wasPending;
      var item = findMissionCardEl(target);
      var selectEl = item ? item.querySelector('select[data-field="' + fieldName + '"]') : null;
      if (selectEl) selectEl.value = String(oldValue == null ? '' : oldValue);
      if (Number(state.expandedRow) !== target) buildMission();
      showToast('Không cập nhật được phân loại.', 'danger');
    });
  }

  function performMissionCheck(rowIndex, type) {
    var target = Number(rowIndex);
    var stop = findMissionStop(target);
    if (!stop) return;
    if (!state.selectedMonth) { showToast('Chưa chọn kỳ tháng.', 'danger'); return; }
    var customer = stop.customer;
    var previousOrder = stop.order;
    var checkDate = formatDateKey(new Date());
    var checkTime = new Date().toLocaleDateString('vi-VN');
    var nextCount = getCustomerCheckCount(customer) + 1;
    var checkPatch = { Check_Time: checkTime, So_lan_check: nextCount };
    if (type === 'GPS') checkPatch.Check_GPS = 'Đã Check GPS';
    else checkPatch.Check_Ao = 'Đã Check Áo';

    function saveWithGps(gps) {
      if (type === 'GPS' && gps) checkPatch.GPS_Chinh = gps;
      var updateData = {};
      if (type === 'GPS') {
        updateData.Check_GPS = 'Đã Check GPS';
        updateData.Check_Time = checkTime;
        if (gps) updateData.GPS_Chinh = gps;
      } else {
        updateData.Check_Ao = 'Đã Check Áo';
        updateData.Check_Time = checkTime;
      }
      var updatePayload = { rowIndex: target, monthTab: state.selectedMonth, data: updateData };
      var checkPayload = {
        soHd: toText(getField(customer, ['so_hd'])),
        rowIndex: target,
        monthTab: state.selectedMonth,
        type: type,
        absoluteCount: nextCount,
        checkDate: checkDate
      };
      var beforePatch = {};
      Object.keys(checkPatch).forEach(function (k) { beforePatch[k] = customer[k]; });
      Object.keys(checkPatch).forEach(function (k) { customer[k] = checkPatch[k]; });
      writeMissionCache();
      window.F88_API.post('updateCustomer', updatePayload).then(function () {
        return window.F88_API.post('recordCheckMonth', checkPayload);
      }).then(function () {
        var keepReal = type !== 'GPS' && getCustomerCheckTypeInfo(customer).hasGps;
        showToast('Đã check ' + (type === 'GPS' ? 'GPS' : 'áo') + ' khách ' + stop.name + (keepReal ? ' • vẫn giữ 📍GPS thật / 🏠đã tìm ra nhà' : '') + ' – tự chuyển khách kế tiếp.', 'success');
        advanceMissionAfterCheck(previousOrder, target);
      }).catch(function (error) {
        console.error(error);
        if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
          window.F88Offline.enqueue({ kind: 'check', updatePayload: updatePayload, checkPayload: checkPayload });
          showToast('Mất mạng: đã lưu check trên máy, sẽ đồng bộ sau.', 'warning');
          advanceMissionAfterCheck(previousOrder, target);
          return;
        }
        Object.keys(beforePatch).forEach(function (k) {
          if (beforePatch[k] === undefined) delete customer[k];
          else customer[k] = beforePatch[k];
        });
        renderMissionList();
        showToast('Check thất bại.', 'danger');
      });
    }

    if (type === 'GPS') {
      if (!navigator.geolocation) { showToast('Trình duyệt không hỗ trợ định vị GPS.', 'danger'); return; }
      showToast('Đang lấy vị trí GPS...', 'primary');
      navigator.geolocation.getCurrentPosition(function (pos) {
        saveWithGps(pos.coords.latitude.toFixed(6) + ', ' + pos.coords.longitude.toFixed(6));
      }, function () {
        showToast('Không lấy được GPS hiện tại.', 'danger');
      }, { enableHighAccuracy: true, timeout: 12000 });
    } else {
      saveWithGps(null);
    }
  }

  function ensureMissionLocationMaps() {
    if (state.hamletInfos && state.locationByIndex) return;
    var knownEntries = buildKnownApEntries();
    var hamletInfos = {};
    var locationByIndex = {};
    (state.allData || []).forEach(function (c, idx) {
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      locationByIndex[rowIndex] = buildCustomerLocationInfo(c, knownEntries, hamletInfos);
    });
    resolveHamletCoordinates(knownEntries, hamletInfos, locationByIndex);
    state.hamletInfos = hamletInfos;
    state.locationByIndex = locationByIndex;
  }

  function refreshMissionStopOrders() {
    var stops = state.stops || [];
    if (stops.length && !state.startTime) {
      var now = new Date();
      state.startTime = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes(), 0, 0);
    }
    var activeOrder = 0;
    stops.forEach(function (s) {
      if (s.checkedToday) {
        s.order = '';
        s.plannedTime = null;
        s.plannedText = 'Đã check';
        s.colorClass = 'route-label-checked';
        s.typeLabel = '✅ Đã check hôm nay';
        return;
      }
      activeOrder += 1;
      s.order = activeOrder;
      s.plannedTime = new Date(state.startTime.getTime() + (activeOrder - 1) * state.intervalMinutes * 60000);
      s.plannedText = formatTime(s.plannedTime);
      if (dateOnly(s.plannedTime).getTime() !== dateOnly(state.startTime).getTime()) {
        var diffDays = Math.round((dateOnly(s.plannedTime) - dateOnly(state.startTime)) / 86400000);
        s.plannedText += ' (+' + diffDays + ' ngày)';
      }
    });
    var counts = {};
    stops.forEach(function (s) {
      if (s.checkedToday) return;
      counts[s.hamletKey] = (counts[s.hamletKey] || 0) + 1;
    });
    stops.forEach(function (s) {
      s.hamletStopCount = s.checkedToday ? 1 : (counts[s.hamletKey] || 1);
    });
  }

  function buildMissionStopFromCustomer(customer, rowIndex, contextOverride) {
    ensureMissionLocationMaps();
    var loc = (state.locationByIndex || {})[rowIndex] ||
      buildCustomerLocationInfo(customer, buildKnownApEntries(), state.hamletInfos || {});
    ensureLocGpsExtra(loc, customer);
    var hInfo = (state.hamletInfos || {})[loc.hamletKey] || {};
    var context = contextOverride || buildCoverageContext();
    var evalResult = (window.F88Priority && typeof window.F88Priority.evaluate === 'function')
      ? window.F88Priority.evaluate(customer, context)
      : { score: 0, classification: { hdScore: 0, timNhaScore: 0, doKhoScore: 0 }, flags: {} };
    var checkCount = getCustomerCheckCount(customer);
    var name = toText(getField(customer, ['Ten_khach_hang'])) || 'Khách hàng';
    var noteText = toText(getField(customer, ['Ghi_chu']));
    var dest = getLocDestination(loc, hInfo);
    var coord = dest.coord;
    var coordLabel = dest.label;

    var appointment = parseDate(getField(customer, ['Ngay_hen', 'NgayHen']));
    var appointmentDiffDays = appointment ? Math.round((dateOnly(appointment) - dateOnly(new Date())) / 86400000) : null;
    var apptTodayOrOverdue = appointment && appointmentDiffDays <= 0;
    var apptUpcoming = !!(appointment && appointmentDiffDays > 0);
    var planDate = parseDate(getField(customer, ['kehoachngay', 'KehoachNgay']));
    var planToday = !!(planDate && isSameToday(planDate));
    var isNew = checkCount === 0;
    var isCollect = evalResult.score >= 40 || evalResult.classification.hdScore >= 3;
    var isCheckExtra = checkCount === 1 && !isCollect;
    var contractValue = getContractLoanValue(customer);
    var routeScore = evalResult.score + (checkCount === 0 ? 8 : (checkCount === 1 ? 4 : 0));
    var checkedToday = hasCheckedToday(customer);
    var labelInfo;
    if (checkedToday) {
      labelInfo = { typeLabel: '✅ Đã check hôm nay', colorClass: 'route-label-checked' };
    } else if (isNew || isCollect || isCheckExtra || apptTodayOrOverdue || apptUpcoming || planToday) {
      labelInfo = getMissionRouteLabelInfo({
        appointmentTodayOrOverdue: apptTodayOrOverdue,
        planToday: planToday,
        appointmentUpcoming: apptUpcoming,
        isNew: isNew,
        isCheckExtra: isCheckExtra
      });
    } else {
      labelInfo = { typeLabel: '➕ Thêm tay', colorClass: 'route-label-manual' };
    }
    return {
      customer: customer,
      rowIndex: rowIndex,
      name: name,
      noteText: noteText,
      hamletKey: loc.hamletKey,
      hamletInfo: hInfo,
      loc: loc,
      coord: coord,
      coordLabel: coordLabel,
      coordApprox: !!dest.approx,
      score: evalResult.score,
      routeScore: routeScore,
      evalResult: evalResult,
      checkCount: checkCount,
      contractValue: contractValue,
      isBigContract: contractValue >= BIG_CONTRACT_MIN,
      isNew: isNew,
      isCollect: isCollect,
      isCheckExtra: isCheckExtra,
      checkedToday: checkedToday,
      appointmentTodayOrOverdue: apptTodayOrOverdue,
      appointmentUpcoming: apptUpcoming,
      appointmentDate: appointment,
      appointmentDateText: appointment ? appointment.toLocaleDateString('vi-VN') : '',
      planToday: planToday,
      typeLabel: labelInfo.typeLabel,
      colorClass: labelInfo.colorClass,
      order: '',
      plannedTime: null,
      plannedText: checkedToday ? 'Đã check' : '',
      hamletStopCount: 1
    };
  }

  function renderMissionAddResults(query) {
    var box = document.getElementById('missionAddResults');
    if (!box) return;
    var raw = String(query || '').trim();
    var q = normalizePlace(raw);
    state.addSearchResults = [];
    if (!raw || !q) {
      box.innerHTML = '';
      return;
    }
    var existing = {};
    (state.stops || []).forEach(function (s) { existing[Number(s.rowIndex)] = true; });
    var results = [];
    (state.allData || []).forEach(function (c, idx) {
      var rowIndex = getCustomerRowIndex(c, idx + 2);
      if (existing[rowIndex]) return;
      if (toText(getField(c, ['Trang_thai_hd'])) === 'Đã tất toán') return;
      var name = toText(getField(c, ['Ten_khach_hang'])) || 'Khách hàng';
      var phone = toText(getField(c, ['sdt']));
      var contract = toText(getField(c, ['so_hd']));
      var searchText = normalizePlace(name) + ' ' + normalizePlace(phone) + ' ' + normalizePlace(contract);
      if (searchText.indexOf(q) === -1) return;
      var xa = toText(getField(c, ['WARD_HO_KHAU', 'WARD_TAM_TRU']));
      var ap = toText(getField(c, ['WARD_HO_KHAU_AP_NEW']));
      results.push({
        rowIndex: rowIndex,
        name: name,
        address: (ap ? ap + ' • ' : '') + xa,
        checkedToday: hasCheckedToday(c)
      });
    });
    results = results.slice(0, 12);
    state.addSearchResults = results;
    if (!results.length) {
      box.innerHTML = '<div class="small text-muted">Không tìm thấy khách phù hợp (hoặc đã có trong lộ trình).</div>';
      return;
    }
    box.innerHTML = results.map(function (r) {
      return '<button type="button" class="btn btn-sm btn-outline-primary w-100 text-start mb-1 mission-add-result" onclick="addMissionCustomer(' + r.rowIndex + ')">' +
        '<span class="fw-bold">👤 ' + escapeHtml(r.name) + '</span>' +
        (r.checkedToday ? ' <span class="badge bg-secondary">Đã check hôm nay</span>' : '') +
        (r.address ? '<span class="small text-secondary d-block">📍 ' + escapeHtml(r.address) + '</span>' : '') +
        '</button>';
    }).join('');
  }

  function addMissionCustomer(rowIndex) {
    var target = Number(rowIndex);
    var found = null;
    (state.allData || []).some(function (c, idx) {
      if (Number(getCustomerRowIndex(c, idx + 2)) === target) { found = c; return true; }
      return false;
    });
    if (!found) { showToast('Không tìm thấy khách để thêm.', 'danger'); return; }
    if ((state.stops || []).some(function (s) { return Number(s.rowIndex) === target; })) {
      showToast('Khách đã có trong lộ trình.', 'warning');
      return;
    }
    var stop = buildMissionStopFromCustomer(found, target);
    if (stop.checkedToday) {
      showToast('Khách đã check hôm nay – đang nằm trong vùng "Đã check hôm nay", không thêm vào tuyến.', 'warning');
      return;
    }
    if (!state.stops) state.stops = [];
    state.stops.push(stop);
    state.routeBuilt = true;
    refreshMissionStopOrders();
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    var input = document.getElementById('missionAddSearch');
    if (input) input.value = '';
    renderMissionAddResults('');
    showToast('Đã thêm ' + stop.name + ' vào lộ trình.', 'success');
    setTimeout(function () {
      var el = findMissionCardEl(target);
      if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }

  function onMissionAddSearch(value) {
    renderMissionAddResults(value);
  }

  function removeMissionStop(rowIndex) {
    var target = Number(rowIndex);
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === target; });
    if (!stop) return;
    if (!window.confirm('Xóa khách "' + stop.name + '" khỏi kế hoạch lộ trình?\n(Không xóa dữ liệu khách trong Google Sheets)')) return;
    state.stops = (state.stops || []).filter(function (s) { return Number(s.rowIndex) !== target; });
    if (Number(state.expandedRow) === target) state.expandedRow = null;
    refreshMissionStopOrders();
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    showToast('Đã xóa khách khỏi lộ trình.', 'info');
  }

  var missionDragState = null;
  function onMissionDragStart(e, rowIndex) {
    var handle = e.currentTarget;
    var item = handle ? handle.closest('.route-item') : null;
    if (!item) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    missionDragState = { rowIndex: Number(rowIndex), item: item, pointerId: e.pointerId, moved: false };
    item.classList.add('is-dragging');
    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMissionDragMove(e) {
    if (!missionDragState || e.pointerId !== missionDragState.pointerId) return;
    e.preventDefault();
    var y = e.clientY;
    var dragging = missionDragState.item;
    var items = Array.prototype.slice.call(document.querySelectorAll('#missionList .route-item'));
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      if (el === dragging) continue;
      var rect = el.getBoundingClientRect();
      if (y >= rect.top && y <= rect.bottom) {
        var before = y < rect.top + rect.height / 2;
        if (before) el.parentNode.insertBefore(dragging, el);
        else el.parentNode.insertBefore(dragging, el.nextSibling);
        missionDragState.moved = true;
        break;
      }
    }
  }
  function commitMissionListOrderFromDom() {
    var domRows = Array.prototype.slice.call(document.querySelectorAll('#missionList .route-item')).map(function (el) {
      return Number(el.getAttribute('data-row'));
    });
    var byRow = {};
    (state.stops || []).forEach(function (s) { byRow[Number(s.rowIndex)] = s; });
    var ordered = [];
    domRows.forEach(function (row) {
      var s = byRow[row];
      if (!s) return;
      ordered.push(s);
      delete byRow[row];
    });
    (state.stops || []).forEach(function (s) {
      if (byRow[Number(s.rowIndex)]) ordered.push(s);
    });
    state.stops = ordered.filter(function (s) { return !s.checkedToday; })
      .concat(ordered.filter(function (s) { return s.checkedToday; }));
    refreshMissionStopOrders();
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    showToast('Đã cập nhật thứ tự lộ trình.', 'success');
  }
  function onMissionDragEnd(e) {
    if (!missionDragState) return;
    if (e && e.pointerId !== undefined && e.pointerId !== missionDragState.pointerId) return;
    var stateRef = missionDragState;
    missionDragState = null;
    stateRef.item.classList.remove('is-dragging');
    if (stateRef.moved) commitMissionListOrderFromDom();
  }

  function changeMissionSettings() {
    state.intervalMinutes = 40;
    readMissionCriterionControls();
    // Chỉ cập nhật thiết lập/ô chọn; tuyến chỉ được lập khi bấm "Lập tuyến".
    buildMission({ controlsOnly: true });
  }

  function onMissionGomToggle() {
    state.intervalMinutes = 40;
    readMissionCriterionControls();
    if (!state.routeBuilt) {
      buildMission({ controlsOnly: true });
      return;
    }
    buildMission();
    showToast(state.preferCommune ? 'Đã gom lại tuyến theo xã.' : (state.preferHamlet ? 'Đã gom lại tuyến theo ấp.' : 'Tuyến chỉ giữ theo điểm ưu tiên.'), 'success');
  }

  function onMissionScopeToggle() {
    state.intervalMinutes = 40;
    readMissionCriterionControls();
    if (!state.routeBuilt) {
      buildMission({ controlsOnly: true });
      return;
    }
    buildMission();
    var msg;
    if (state.stayInAnchor) {
      msg = (state.anchorKeepLabels || []).length
        ? 'Đã giới hạn tuyến trong ấp mốc đã chọn.'
        : 'Chưa chọn ấp mốc nên chưa giới hạn được ấp.';
    } else {
      msg = 'Đã bỏ giới hạn ấp mốc.';
    }
    if (state.bigContractMode === 'only') msg += ' Đang giữ khách có HĐ vay ≥ ' + formatMoney(BIG_CONTRACT_MIN) + '.';
    else if (state.bigContractMode === 'add') msg += ' Đã thêm/ưu tiên khách có HĐ vay ≥ ' + formatMoney(BIG_CONTRACT_MIN) + '.';
    showToast(msg, 'success');
  }

  function onMissionCaseToggle() {
    state.intervalMinutes = 40;
    readMissionCriterionControls();
    if (!window.F88Priority || typeof window.F88Priority.caseScore !== 'function') {
      showToast('api.js chưa có bộ chấm case — bấm Ctrl+F5 để nạp bản mới.', 'danger');
      return;
    }
    if (!state.routeBuilt) {
      buildMission({ controlsOnly: true });
      return;
    }
    buildMission();
    var min = missionCaseMinScore();
    var msg = state.caseMode === 'only'
      ? ('💼 Chỉ giữ khách có điểm case ≥ ' + min + (missionCaseCriteria().ignoreDue ? ' (không tính ngày tới hạn)' : '') + '.')
      : (state.caseMode === 'add' ? '💼 Đã cộng/trừ điểm tuyến theo hồ sơ case.' : 'Đã bỏ tiêu chí điểm case.');
    showToast(msg, 'success');
  }

  function startMissionRoute() {
    state.startTime = null;
    state.expandedRow = null;
    state.pendingResort = false;
    state.intervalMinutes = 40;
    readMissionCriterionControls();
    if (state.startByGps) {
      locateMissionUser(false).then(function () {
        buildMission();
        setMissionCriteriaOpen(false);
        showToast('Đã lập tuyến từ vị trí GPS hiện tại.', 'success');
      });
    } else {
      buildMission();
      setMissionCriteriaOpen(false);
      showToast('Đã lập tuyến.', 'success');
    }
  }

  function replanMissionRoute() {
    startMissionRoute();
  }

  function changeMissionMonth(value) {
    state.expandedRow = null;
    state.pendingResort = false;
    state.stops = [];
    state.routeBuilt = false;
    state.startTime = null;
    clearMissionRouteCache();
    clearMissionWorkingSet();
    loadMissionData(value);
  }

  function reloadMissionData() {
    if (!state.selectedMonth) return Promise.resolve();
    return loadMissionData(state.selectedMonth).then(function () {
      showToast('Đã tải lại nhiệm vụ ngày.', 'success');
    });
  }

  function initMissionPage() {
    initMissionMap();
    loadMonths().then(function (months) {
      var month = pickDefaultMonth(months);
      if (!month) {
        setNote('Chưa có kỳ tháng nào trong sheet.');
        return;
      }
      var select = document.getElementById('missionMonthSelect');
      if (select) select.value = month;
      return loadMissionData(month);
    }).catch(function (error) {
      console.error(error);
      setNote('Không tải được danh sách kỳ: ' + (error && error.message ? error.message : ''));
      showToast('Không tải được danh sách kỳ.', 'danger');
    });
    locateMissionUser(false);
    state.countdownTimer = setInterval(updateNextCheckInfo, 30000);
  }

  window.changeMissionSettings = changeMissionSettings;
  window.onMissionGomToggle = onMissionGomToggle;
  window.onMissionScopeToggle = onMissionScopeToggle;
  window.onMissionCaseToggle = onMissionCaseToggle;
  window.toggleMissionCriteria = toggleMissionCriteria;
  window.changeMissionMonth = changeMissionMonth;
  window.reloadMissionData = reloadMissionData;
  window.startMissionRoute = startMissionRoute;
  window.replanMissionRoute = replanMissionRoute;
  window.locateMissionUser = locateMissionUser;
  window.onMissionCommuneChange = onMissionCommuneChange;
  window.onMissionHamletInput = onMissionHamletInput;
  window.onMissionHamletChange = onMissionHamletChange;
  window.onMissionHamletSelectChange = onMissionHamletSelectChange;
  window.onMissionAddSearch = onMissionAddSearch;
  window.addMissionCustomer = addMissionCustomer;
  window.removeMissionStop = removeMissionStop;
  window.onMissionDragStart = onMissionDragStart;
  window.onMissionDragMove = onMissionDragMove;
  window.onMissionDragEnd = onMissionDragEnd;
  window.toggleMissionCustomer = toggleMissionCustomer;
  window.toggleMissionPanel = toggleMissionPanel;
  window.updateMissionCustomerField = updateMissionCustomerField;
  window.performMissionCheck = performMissionCheck;
  window.handleMissionPhotoUpload = handleMissionPhotoUpload;
  window.openMissionPhotoModal = openMissionPhotoModal;
  window.openMissionAskBoard = openMissionAskBoard;
  window.deleteMissionPhoto = deleteMissionPhoto;
  window.deleteMissionPhotoAt = deleteMissionPhotoAt;
  window.captureMissionApGps = captureMissionApGps;
  window.saveMissionApField = saveMissionApField;
  window.openMissionApPanelFromMap = openMissionApPanelFromMap;
  window.captureMissionExtraGps = captureMissionExtraGps;
  window.saveMissionExtraGps = saveMissionExtraGps;
  window.toggleMissionCheckedToday = toggleMissionCheckedToday;
  window.toggleMissionWorking = toggleMissionWorking;
  window.toggleMissionWorkingOpen = toggleMissionWorkingOpen;
  window.clearMissionWorkingList = clearMissionWorkingList;
  window.openMissionWorkingDetail = openMissionWorkingDetail;
  window.toggleMissionHistory = toggleMissionHistory;

  if (window.F88Auth && typeof window.F88Auth.whenReady === 'function') {
    window.F88Auth.whenReady(initMissionPage);
  } else {
    document.addEventListener('DOMContentLoaded', initMissionPage);
  }
})();
