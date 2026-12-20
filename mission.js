(function () {
  var MISSION_CACHE_PREFIX = 'f88_mission_cache_';
  var PHOTO_PREFIX = 'f88_mission_photo_';
  var AP_CACHE_KEY = 'f88_ap_list_cache_v1';
  var ROUTE_CACHE_KEY = 'f88_mission_route_v1';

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
    countdownTimer: null
  };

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

  function getCustomerCheckTypeInfo(customer) {
    var checkGps = toText(getField(customer, ['Check_GPS']));
    var checkAo = toText(getField(customer, ['Check_Ao']));
    var hasAo = checkAo !== '';
    var hasGps = checkGps !== '';
    var total = getCustomerCheckCount(customer);
    var parts = [];
    if (hasAo) parts.push('Ảo');
    if (hasGps) parts.push('GPS thật');
    return {
      total: total,
      hasAo: hasAo,
      hasGps: hasGps,
      typeText: parts.join(' + ')
    };
  }

  function hasCheckedToday(customer) {
    var checkDate = parseDate(getField(customer, ['Check_Time']));
    if (!isSameToday(checkDate)) return false;
    return true;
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
            isNew: s.isNew,
            isCollect: s.isCollect,
            isCheckExtra: s.isCheckExtra,
            checkedToday: !!s.checkedToday,
            appointmentTodayOrOverdue: s.appointmentTodayOrOverdue,
            appointmentUpcoming: s.appointmentUpcoming,
            appointmentDateText: s.appointmentDateText,
            planToday: s.planToday,
            typeLabel: s.typeLabel,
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
      var byRow = {};
      state.allData.forEach(function (c, idx) { byRow[String(getCustomerRowIndex(c, idx + 2))] = c; });
      var restoredStops = saved.stops.map(function (s) {
        var fresh = byRow[String(s.rowIndex)];
        if (fresh) s.customer = fresh;
        s.plannedTime = s.plannedTimeMs ? new Date(s.plannedTimeMs) : null;
        if (s.checkedToday == null) s.checkedToday = false;
        if (s.score == null) s.score = 0;
        if (s.routeScore == null) s.routeScore = s.score;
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
    return { apNew: apNewRaw, apOld: apOldRaw, xa: xaRaw, hamletKey: hamletKey, gpsChinh: parseGpsCoord(getField(customer, ['GPS_Chinh'])), gpsApNew: parseGpsCoord(getField(customer, ['GPS_AP_NEW'])), gpsApOld: parseGpsCoord(getField(customer, ['GPS_AP_OLD'])) };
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
        var p = loc.gpsChinh || loc.gpsApNew || loc.gpsApOld;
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
      var p = loc.gpsChinh || loc.gpsApNew || loc.gpsApOld;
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
          var p = loc.gpsChinh || loc.gpsApNew || loc.gpsApOld;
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
      totalChecks += n;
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

      var coord = loc.gpsChinh || loc.gpsApNew || loc.gpsApOld;
      var coordLabel = '';
      if (loc.gpsChinh) coordLabel = 'GPS chính';
      else if (loc.gpsApNew) coordLabel = 'GPS ấp mới';
      else if (loc.gpsApOld) coordLabel = 'GPS ấp cũ';
      if (!coord && hInfo.coord) {
        coord = hInfo.coord;
        if (hInfo.approx) {
          coordLabel = hInfo.approxCommuneCenter
            ? (hInfo.noAp ? 'Chưa có ấp – trung tâm xã' : 'Ấp kế chưa GPS – trung tâm xã')
            : 'Ấp kế chưa GPS';
        } else {
          coordLabel = 'GPS ấp';
        }
      }
      if (!coord) coordLabel = 'Chưa có GPS';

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
      // Điểm kéo khách vào tuyến có cộng ưu tiên theo số lần check (0 lần / mới 1 lần).
      var checkBoost = checkCount === 0 ? 8 : (checkCount === 1 ? 4 : 0);
      var routeScore = evalResult.score + checkBoost;
      if (!isNew && !isCollect && !isCheckExtra && !apptTodayOrOverdue && !planToday && !apptUpcoming) return;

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
        coordApprox: !!(hInfo.approx && !loc.gpsChinh && !loc.gpsApNew && !loc.gpsApOld),
        score: evalResult.score,
        routeScore: routeScore,
        evalResult: evalResult,
        checkCount: checkCount,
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
    state.startByGps = !!document.getElementById('missionStartByGps')?.checked;
    state.includeUpcomingAppt = !!document.getElementById('missionIncludeUpcomingAppt')?.checked;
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
        var list = interleaveCustomers(grouped[key] || []);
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
      var anchoredGroups = buildAnchoredKeyGroups(hamletOptions, grouped, coordsByKey, anchors, startPoint);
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
      var routeKeys = hamletOptions.map(function (h) { return h.key; });
      var hamletOrder = nearestNeighborKeysWeighted(routeKeys, coordsByKey, grouped, startPoint);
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
        var list = interleaveCustomers(grouped[key] || []);
        if (!list.length) return;
        if (maxStops > 0 && plainItems.length > 0 && plainItems.length + list.length > maxStops) return;
        var allowed = list;
        if (maxStops > 0 && plainItems.length === 0 && list.length > maxStops) allowed = list.slice(0, maxStops);
        allowed.forEach(function (item) { plainItems.push(item); });
      });
      groupsItems.push({ anchor: null, items: plainItems });
    }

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
    state.stops = stops;
    state.routeBuilt = true;
    state.startTime = startTime;
    state.routeDistanceKm = distanceKm;
    renderMissionStats();
    renderMissionList();
    renderMissionMap();
    updateNextCheckInfo();
    saveMissionRoute();
    if (state.pendingResort) state.pendingResort = false;
  }

  function renderMissionStats() {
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

  function getPhotoKey(customer, rowIndex) {
    var raw = toText(getField(customer, ['so_hd'])) || toText(getField(customer, ['CIF_CODE', 'CIF'])) ||
      toText(getField(customer, ['Ten_khach_hang'])) || ('row' + rowIndex);
    return encodeURIComponent(raw.toLowerCase());
  }

  function readPhoto(customer, rowIndex) {
    if (window.F88Photos && typeof window.F88Photos.get === 'function') {
      return window.F88Photos.get(customer, rowIndex);
    }
    try { return localStorage.getItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex)) || ''; } catch (e) { return ''; }
  }

  function savePhoto(customer, rowIndex, dataUrl) {
    if (window.F88Photos && typeof window.F88Photos.save === 'function') {
      var ok = window.F88Photos.save(customer, rowIndex, dataUrl);
      if (!ok) showToast('Không lưu được ảnh trên máy (bộ nhớ đầy).', 'danger');
      return ok;
    }
    try {
      localStorage.setItem(PHOTO_PREFIX + getPhotoKey(customer, rowIndex), dataUrl);
      return true;
    } catch (e) {
      showToast('Không lưu được ảnh trên máy (bộ nhớ đầy).', 'danger');
      return false;
    }
  }

  function compressImageFile(file, callback) {
    if (window.F88Photos && typeof window.F88Photos.compressFile === 'function') {
      window.F88Photos.compressFile(file, callback);
      return;
    }
    callback('');
  }

  function updateMissionPhotoUi(rowIndex, hasPhoto, dataUrl) {
    var img = document.getElementById('missionPhoto_' + rowIndex);
    var empty = document.getElementById('missionPhotoEmpty_' + rowIndex);
    if (img && empty) {
      if (hasPhoto) {
        img.src = dataUrl || readPhoto((state.stops || []).find(function (s) { return Number(s.rowIndex) === Number(rowIndex); })?.customer, rowIndex);
        img.classList.remove('d-none');
        empty.classList.add('d-none');
      } else {
        img.src = '';
        img.classList.add('d-none');
        empty.classList.remove('d-none');
      }
    }
    var viewBtn = document.getElementById('missionPhotoView_' + rowIndex);
    var delBtn = document.getElementById('missionPhotoDelete_' + rowIndex);
    if (viewBtn) viewBtn.classList.toggle('d-none', !hasPhoto);
    if (delBtn) delBtn.classList.toggle('d-none', !hasPhoto);
  }

  function handleMissionPhotoUpload(rowIndex, inputEl) {
    var file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === Number(rowIndex); });
    if (!stop) return;
    compressImageFile(file, function (dataUrl) {
      if (!dataUrl) { showToast('Không đọc được ảnh.', 'danger'); return; }
      if (!savePhoto(stop.customer, rowIndex, dataUrl)) return;
      updateMissionPhotoUi(rowIndex, true, dataUrl);
      showToast('Đã lưu ảnh nhận diện trên máy này.', 'success');
    });
    inputEl.value = '';
  }

  function openMissionPhotoModal(rowIndex) {
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === Number(rowIndex); });
    if (!stop) return;
    if (window.F88Photos && typeof window.F88Photos.openModal === 'function') {
      if (!window.F88Photos.openModal(stop.customer, rowIndex)) showToast('Khách chưa có ảnh.', 'warning');
    }
  }

  function deleteMissionPhoto(rowIndex) {
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === Number(rowIndex); });
    if (!stop) return;
    if (!window.confirm('Xóa ảnh nhận diện khách này trên máy?')) return;
    if (window.F88Photos && typeof window.F88Photos.remove === 'function') {
      window.F88Photos.remove(stop.customer, rowIndex);
    } else {
      try { localStorage.removeItem(PHOTO_PREFIX + getPhotoKey(stop.customer, rowIndex)); } catch (e) {}
    }
    updateMissionPhotoUi(rowIndex, false);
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
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === target; });
    var customer = stop ? stop.customer : (state.allData || []).find(function (c) { return getCustomerRowIndex(c, 0) === target; });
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
    }
    var payload = { rowIndex: target, monthTab: state.selectedMonth, data: patch };
    window.F88_API.post('updateCustomer', payload).then(function () {
      writeMissionCache();
      saveMissionRoute();
      showToast('Đã lưu GPS ấp ' + (type === 'old' ? 'cũ' : 'mới') + '.', 'success');
      renderMissionList();
    }).catch(function (error) {
      console.error(error);
      if (window.F88Offline && typeof window.F88Offline.isNetworkError === 'function' && window.F88Offline.isNetworkError(error)) {
        window.F88Offline.enqueue({ kind: 'updateCustomer', payload: payload });
        showToast('Mất mạng: đã lưu GPS ấp trên máy, sẽ đồng bộ sau.', 'warning');
        return;
      }
      showToast('Không lưu được GPS ấp.', 'danger');
    });
  }

  function openMissionApPanelFromMap(rowIndex) {
    var target = Number(rowIndex);
    if (!target) return;
    if (state.map && typeof state.map.closePopup === 'function') state.map.closePopup();
    state.expandedRow = target;
    renderMissionList();
    var panel = document.getElementById('missionApPanel_' + target);
    if (panel) panel.classList.remove('d-none');
    var item = document.querySelector('#missionList .route-item[data-row="' + target + '"]');
    if (item && typeof item.scrollIntoView === 'function') item.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function renderMissionList() {
    var listEl = document.getElementById('missionList');
    if (!listEl) return;
    var stops = state.stops || [];
    setText('missionListCount', String(stops.length));
    if (!stops.length) {
      listEl.innerHTML = state.routeBuilt
        ? '<div class="text-center text-muted py-4">Không có khách phù hợp cho tuyến hôm nay (có thể tất cả đã check hôm nay hoặc đã tất toán).</div>'
        : '<div class="text-center text-muted py-4">Chưa có tuyến. Chọn thiết lập bên trên rồi bấm <b>🚀 Lập tuyến</b> để bắt đầu.</div>';
      return;
    }
    listEl.innerHTML = stops.map(function (stop) {
      var c = stop.customer;
      var rowIndex = stop.rowIndex;
      var isOpen = Number(state.expandedRow) === Number(rowIndex);
      var loc = stop.loc || {};
      var photo = readPhoto(c, rowIndex);
      var checkInfo = getCustomerCheckTypeInfo(c);
      if (stop.checkCount > checkInfo.total) checkInfo.total = stop.checkCount;
      var isChecked = !!stop.checkedToday;
      var gpsChinhText = loc.gpsChinh ? (loc.gpsChinh.lat.toFixed(6) + ', ' + loc.gpsChinh.lng.toFixed(6)) : '---';
      var gpsNewText = loc.gpsApNew ? (loc.gpsApNew.lat.toFixed(6) + ', ' + loc.gpsApNew.lng.toFixed(6)) : '---';
      var gpsOldText = loc.gpsApOld ? (loc.gpsApOld.lat.toFixed(6) + ', ' + loc.gpsApOld.lng.toFixed(6)) : '---';
      var destText = stop.coord ? (stop.coord.lat.toFixed(6) + ', ' + stop.coord.lng.toFixed(6)) : 'Chưa có tọa độ';
      var apNewShort = loc.apNew || '---';
      var apOldShort = loc.apOld || '---';
      var shortAddress = 'Mới: ' + apNewShort + ' • Cũ: ' + apOldShort + (loc.xa ? ' • ' + loc.xa : '');
      var noteText = stop.noteText || toText(getField(c, ['Ghi_chu']));
      var sameHamletBadge = stop.hamletStopCount > 1
        ? '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle" title="Cùng ấp: ' + escapeHtml(shortAddress) + '">🏘️ Cùng ấp</span>'
        : '';
      var photoEmptyCls = photo ? 'd-none' : 'route-photo-empty';
      var imgCls = photo ? 'route-photo' : 'route-photo d-none';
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
      var metricsLine = '<div class="small text-secondary mb-1">' +
        '<b>💰 Dư nợ gốc:</b> ' + (debt > 0 ? escapeHtml(formatMoney(debt)) : '---') +
        ' • <b>💼 Lũy kế thu:</b> ' + (totalRec > 0 ? escapeHtml(formatMoney(totalRec)) : '---') + (ratio !== null ? ' (' + ratio + '%)' : '') +
        ' • <b>📅 Số kỳ:</b> ' + escapeHtml(paidPeriodsText) +
        ' • <b>⏳ Quá hạn:</b> ' + (dueDaysRaw ? escapeHtml(dueDaysRaw) + ' ngày' : '---') +
        (bucket ? ' • <b>📦 Bucket:</b> ' + escapeHtml(bucket) : '') +
        '</div>';
      var profileLine = '<div class="small text-secondary mb-1">' +
        (noteCase ? '<b>🏷️ Note case:</b> ' + escapeHtml(noteCase) + ' • ' : '') +
        (xeStatus ? '<b>🚗 Xe:</b> ' + escapeHtml(xeStatus) + ' • ' : '') +
        (lyDoKho ? '<b>🚧 Lý do khó:</b> ' + escapeHtml(lyDoKho) + ' • ' : '') +
        (nguon ? '<b>🔖 Nguồn:</b> ' + escapeHtml(nguon) + ' • ' : '') +
        (cif ? '<b>🆔 CIF:</b> ' + escapeHtml(cif) + ' • ' : '') +
        (contactName ? '<b>👤 Liên hệ:</b> ' + escapeHtml(contactName) : '') +
        '</div>';
      return '' +
        '<div class="route-item' + (isOpen ? ' is-open' : '') + (isChecked ? ' route-item-checked' : '') + '" data-row="' + rowIndex + '" onclick="toggleMissionCustomer(' + rowIndex + ')">' +
          '<div class="d-flex align-items-center gap-2">' +
            '<span class="route-label ' + stop.colorClass + '">' + escapeHtml(stop.typeLabel) + '</span>' +
            '<span class="fw-bold text-primary">' + ((isChecked && !stop.order) ? '✓' : '#' + stop.order) + '</span>' +
            '<div class="flex-grow-1 min-w-0">' +
              '<div class="d-flex align-items-center gap-1 flex-wrap">' +
                '<span class="fw-bold text-primary text-truncate">' + escapeHtml(stop.name) + '</span>' +
                (isChecked ? '<span class="badge bg-success text-white">✅ Đã check</span>' : '') +
                (stop.hamletStopCount > 1 ? sameHamletBadge : '') +
                (photo ? '<button type="button" class="btn btn-sm btn-outline-secondary py-0 px-1" title="Mở ảnh khách" onclick="event.stopPropagation(); openMissionPhotoModal(' + rowIndex + ')">📷</button>' : '') +
              '</div>' +
              '<div class="small text-secondary text-truncate route-address-line" title="' + escapeHtml(shortAddress) + '">📍 ' + escapeHtml(shortAddress) + '</div>' +
              '<div class="small text-secondary d-flex gap-1 align-items-center flex-wrap">' +
                '<span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">📊 ' + checkInfo.total + ' lần check</span>' +
                (checkInfo.hasAo ? '<span class="badge bg-secondary-subtle text-secondary-emphasis border border-secondary-subtle">🛡️ Ảo</span>' : '') +
                (checkInfo.hasGps ? '<span class="badge bg-success-subtle text-success-emphasis border border-success-subtle">📍 GPS thật</span>' : '') +
                ((!checkInfo.hasAo && !checkInfo.hasGps && checkInfo.total > 0) ? '<span class="badge bg-light text-dark border">❔ Chưa rõ ảo/thật</span>' : '') +
                (noteText ? '<span class="text-truncate" style="max-width:240px;" title="' + escapeHtml(noteText) + '">📝 ' + escapeHtml(noteText) + '</span>' : '') +
              '</div>' +
            '</div>' +
            '<span class="route-time">' + (isChecked ? '✅ ' : '⏰ ') + escapeHtml(stop.plannedText) + '</span>' +
            '<button type="button" class="btn btn-sm btn-outline-primary py-0 px-2" onclick="event.stopPropagation(); toggleMissionCustomer(' + rowIndex + ')">' + (isOpen ? 'Đóng' : 'Mở') + '</button>' +
            '<span class="priority-chevron text-muted small">' + (isOpen ? '▴' : '▾') + '</span>' +
          '</div>' +
          '<div class="route-detail mt-2 ' + (isOpen ? '' : 'd-none') + '" onclick="event.stopPropagation()">' +
            '<div class="row g-2">' +
              '<div class="col-12 col-md-4">' +
                '<img id="missionPhoto_' + rowIndex + '" class="' + imgCls + '" src="' + escapeHtml(photo || '') + '" alt="Ảnh nhận diện khách" />' +
                '<div id="missionPhotoEmpty_' + rowIndex + '" class="' + photoEmptyCls + '">Chưa có ảnh nhận diện</div>' +
                '<div class="d-flex gap-1 mt-1 flex-wrap">' +
                  '<label class="btn btn-sm btn-outline-secondary mb-0" onclick="event.stopPropagation()">📷 Tải ảnh<input type="file" accept="image/*" class="d-none" onchange="handleMissionPhotoUpload(' + rowIndex + ', this)" /></label>' +
                  '<button type="button" id="missionPhotoView_' + rowIndex + '" class="btn btn-sm btn-outline-primary ' + (photo ? '' : 'd-none') + '" onclick="openMissionPhotoModal(' + rowIndex + ')">🔍 Xem ảnh</button>' +
                  '<button type="button" id="missionPhotoDelete_' + rowIndex + '" class="btn btn-sm btn-outline-danger ' + (photo ? '' : 'd-none') + '" onclick="deleteMissionPhoto(' + rowIndex + ')">🗑️ Xóa ảnh</button>' +
                '</div>' +
                '<div class="mt-1"><a class="btn btn-sm btn-outline-primary w-100" href="' + dirUrl + '" target="_blank" rel="noopener">🧭 Điều hướng ưu tiên' + (nav && nav.label ? ' (' + escapeHtml(nav.label) + ')' : '') + '</a></div>' +
              '</div>' +
              '<div class="col-12 col-md-8">' +
                '<div class="small mb-1"><b>🏠 Ấp mới:</b> ' + escapeHtml(loc.apNew || '---') + ' • <b>Ấp cũ:</b> ' + escapeHtml(loc.apOld || '---') + '</div>' +
                '<div class="small mb-1"><b>📍 Xã/Thường trú:</b> ' + escapeHtml(loc.xa || '---') + ' • <b>📞 SĐT:</b> ' + escapeHtml(phone || '---') + '</div>' +
                '<div class="route-gps-line mb-1"><b>🛰️ GPS chính:</b> ' + escapeHtml(gpsChinhText) + ' • <b>GPS ấp mới:</b> ' + escapeHtml(gpsNewText) + ' • <b>GPS ấp cũ:</b> ' + escapeHtml(gpsOldText) + '</div>' +
                '<div class="route-gps-line mb-1"><b>🧭 Điểm đến tuyến:</b> ' + escapeHtml(destText) +
                  ' <span class="badge ' + (stop.coordApprox ? 'bg-warning text-dark' : 'bg-success-subtle text-success-emphasis border border-success-subtle') + '">' + escapeHtml(stop.coordLabel || 'Chưa có GPS') + '</span>' +
                  (stop.hamletInfo && stop.hamletInfo.approx
                    ? (stop.hamletInfo.approxCommuneCenter
                        ? ' <span class="small text-warning-emphasis">trung tâm xã' + (stop.hamletInfo.commune ? ' ' + escapeHtml(stop.hamletInfo.commune) : '') + '</span>'
                        : ' <span class="small text-warning-emphasis">gần ' + escapeHtml(stop.hamletInfo.approxNeighbor || '') + (stop.hamletInfo.approxSameCommune ? ' (cùng xã)' : '') + '</span>')
                    : '') +
                '</div>' +
                metricsLine +
                (noteText ? '<div class="small mb-1 text-success-emphasis"><b>📝 Ghi chú:</b> ' + escapeHtml(noteText) + '</div>' : '') +
                profileLine +
                '<div class="small text-secondary mb-2">⭐ Điểm ưu tiên: <b>' + stop.score + '</b> • Điểm tuyến (gồm số lần check): <b>' + (stop.routeScore != null ? stop.routeScore : stop.score) + '</b> • Check trong kỳ: <b>' + checkInfo.total + ' lần</b>' + (checkInfo.typeText ? ' (' + escapeHtml(checkInfo.typeText) + ')' : '') + ' • Dự kiến: <b>' + escapeHtml(stop.plannedText) + '</b>' +
                  (stop.appointmentUpcoming && stop.appointmentDateText ? ' • <span class="text-warning-emphasis fw-bold">📅 Check trước hẹn ' + escapeHtml(stop.appointmentDateText) + '</span>' : '') + '</div>' +
                '<div class="d-flex gap-1 flex-wrap mb-2">' +
                  '<button type="button" class="btn btn-sm fw-bold text-white" style="background-color:#6f42c1;" onclick="performMissionCheck(' + rowIndex + ', \'AO\')">🛡️ Check Ảo</button>' +
                  '<button type="button" class="btn btn-sm btn-success fw-bold" onclick="performMissionCheck(' + rowIndex + ', \'GPS\')">📍 Check GPS</button>' +
                  '<button type="button" class="btn btn-sm btn-outline-warning fw-bold" onclick="toggleMissionPanel(' + rowIndex + ', \'ap\')">🛰️ Lấy lại GPS ấp</button>' +
                  '<button type="button" class="btn btn-sm btn-outline-secondary fw-bold" onclick="toggleMissionPanel(' + rowIndex + ', \'classify\')">🏷️ Phân loại</button>' +
                  (phone ? '<a class="btn btn-sm btn-outline-success" href="tel:' + escapeHtml(phone.replace(/[^\d+]/g, '')) + '">📞 Gọi</a>' : '') +
                '</div>' +
                '<div id="missionApPanel_' + rowIndex + '" class="d-none mb-2 p-2 bg-light border rounded" onclick="event.stopPropagation()">' +
                  buildMissionApPanel(rowIndex, c, loc) +
                '</div>' +
                '<div id="missionClassifyPanel_' + rowIndex + '" class="d-none mb-2 p-2 bg-light border rounded" onclick="event.stopPropagation()">' +
                  '<div class="small fw-bold text-secondary mb-1">🏷️ Phân loại khách hàng (chọn để cập nhật):</div>' +
                  '<div class="row g-2">' + buildMissionClassifySelects(c, rowIndex) + '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function renderMissionMap() {
    if (!window.L || !state.map) return;
    if (state.mapLayer) state.mapLayer.clearLayers();
    else {
      state.mapLayer = L.layerGroup().addTo(state.map);
    }
    var stops = state.stops || [];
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
    var colors = ['#0d6efd', '#198754', '#dc3545'];
    stops.forEach(function (stop) {
      if (!stop.coord) return;
      var isTailChecked = stop.checkedToday && !stop.order;
      var color = getMissionStopColor(stop);
      var approxBorder = stop.coordApprox ? 'dashed' : 'solid';
      var checkedStyle = stop.checkedToday ? 'opacity:.5;filter:grayscale(.65);' : '';
      var badgeText = isTailChecked ? '✓' : stop.order;
      var icon = L.divIcon({
        className: 'route-number-marker',
        html: '<div class="route-badge-alt" style="background:' + color + ';border-style:' + approxBorder + ';' + checkedStyle + '">' + badgeText + '</div>',
        iconSize: [26, 26], iconAnchor: [13, 13]
      });
      var marker = L.marker([stop.coord.lat, stop.coord.lng], { icon: icon }).addTo(state.mapLayer);
      var nav = getMissionNavigation(stop);
      var navUrl = buildNavigationUrl(stop);
      var rowIndex = stop.rowIndex;
      marker.bindPopup(
        '<div style="min-width:220px;font-size:12px;">' +
          '<div class="fw-bold text-primary">' + (stop.order ? '#' + stop.order + ' • ' : '') + escapeHtml(stop.name) + (stop.checkedToday ? ' <span class="badge bg-success">Đã check</span>' : '') + '</div>' +
          '<div>' + escapeHtml(stop.hamletInfo ? stop.hamletInfo.label : '') + '</div>' +
          '<div>⏰ ' + escapeHtml(stop.plannedText) + ' • ' + escapeHtml(stop.typeLabel) + '</div>' +
          '<div>🧭 ' + escapeHtml(stop.coordLabel || 'GPS') + (stop.hamletInfo && stop.hamletInfo.approx
            ? (stop.hamletInfo.approxCommuneCenter ? ' • trung tâm xã' : ' • gần ' + escapeHtml(stop.hamletInfo.approxNeighbor || ''))
            : '') + '</div>' +
          '<div class="small text-secondary">Điều hướng ưu tiên: ' + escapeHtml(nav && nav.label ? nav.label : 'GPS') + '</div>' +
          '<div class="d-flex flex-wrap gap-1 mt-2">' +
            '<button type="button" class="btn btn-sm fw-bold text-white" style="background-color:#6f42c1;" onclick="performMissionCheck(' + rowIndex + ', \'AO\')">🛡️ Check Ảo</button>' +
            '<button type="button" class="btn btn-sm btn-success fw-bold" onclick="performMissionCheck(' + rowIndex + ', \'GPS\')">📍 Check GPS</button>' +
            '<button type="button" class="btn btn-sm btn-outline-warning fw-bold" onclick="openMissionApPanelFromMap(' + rowIndex + ')">🛰️ Lấy lại GPS ấp</button>' +
            '<a class="btn btn-sm btn-outline-primary" href="' + navUrl + '" target="_blank" rel="noopener">🧭 ' + escapeHtml(nav && nav.label ? nav.label : 'Điều hướng') + '</a>' +
          '</div>' +
        '</div>'
      );
      if (stop.order) latlngs.push([stop.coord.lat, stop.coord.lng]);
    });
    if (latlngs.length > 1) {
      L.polyline(latlngs, { color: '#0d6efd', weight: 4, opacity: 0.75 }).addTo(state.mapLayer);
    }
    var allCoords = stops.filter(function (s) { return !!s.coord; }).map(function (s) { return [s.coord.lat, s.coord.lng]; });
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
    var items = document.querySelectorAll('#missionList .route-item');
    Array.prototype.forEach.call(items, function (item) {
      var row = Number(item.getAttribute('data-row'));
      var open = !isSame && row === target;
      item.classList.toggle('is-open', open);
      var detail = item.querySelector('.route-detail');
      if (detail) detail.classList.toggle('d-none', !open);
      var chev = item.querySelector('.priority-chevron');
      if (chev) chev.textContent = open ? '▴' : '▾';
    });
  }

  function toggleMissionPanel(rowIndex, type) {
    var panelId = type === 'ap' ? ('missionApPanel_' + rowIndex) : ('missionClassifyPanel_' + rowIndex);
    var otherId = type === 'ap' ? ('missionClassifyPanel_' + rowIndex) : ('missionApPanel_' + rowIndex);
    var panel = document.getElementById(panelId);
    var other = document.getElementById(otherId);
    if (!panel) return;
    var willShow = panel.classList.contains('d-none');
    if (other) other.classList.add('d-none');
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
        var el = document.querySelector('#missionList .route-item[data-row="' + nextStop.rowIndex + '"]');
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    }
  }

  function updateMissionCustomerField(rowIndex, fieldName, value) {
    var target = Number(rowIndex);
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === target; });
    var customer = stop ? stop.customer : (state.allData || []).find(function (c) {
      return getCustomerRowIndex(c, 0) === target;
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
      var item = document.querySelector('#missionList .route-item[data-row="' + target + '"]');
      var selectEl = item ? item.querySelector('select[data-field="' + fieldName + '"]') : null;
      if (selectEl) selectEl.value = String(oldValue == null ? '' : oldValue);
      if (Number(state.expandedRow) !== target) buildMission();
      showToast('Không cập nhật được phân loại.', 'danger');
    });
  }

  function performMissionCheck(rowIndex, type) {
    var target = Number(rowIndex);
    var stop = (state.stops || []).find(function (s) { return Number(s.rowIndex) === target; });
    if (!stop) return;
    if (!state.selectedMonth) { showToast('Chưa chọn kỳ tháng.', 'danger'); return; }
    var customer = stop.customer;
    var previousOrder = stop.order;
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
        absoluteCount: nextCount
      };
      var beforePatch = {};
      Object.keys(checkPatch).forEach(function (k) { beforePatch[k] = customer[k]; });
      Object.keys(checkPatch).forEach(function (k) { customer[k] = checkPatch[k]; });
      writeMissionCache();
      window.F88_API.post('updateCustomer', updatePayload).then(function () {
        return window.F88_API.post('recordCheckMonth', checkPayload);
      }).then(function () {
        showToast('Đã check ' + (type === 'GPS' ? 'GPS' : 'áo') + ' khách ' + stop.name + ' – tự chuyển khách kế tiếp.', 'success');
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

  function changeMissionSettings() {
    state.intervalMinutes = 40;
    state.maxStops = Number(document.getElementById('missionMaxStops')?.value || 0) || 0;
    state.startByGps = !!document.getElementById('missionStartByGps')?.checked;
    state.includeUpcomingAppt = !!document.getElementById('missionIncludeUpcomingAppt')?.checked;
    // Chỉ cập nhật thiết lập/ô chọn; tuyến chỉ được lập khi bấm "Lập tuyến".
    buildMission({ controlsOnly: true });
  }

  function startMissionRoute() {
    state.startTime = null;
    state.expandedRow = null;
    state.pendingResort = false;
    state.intervalMinutes = 40;
    state.maxStops = Number(document.getElementById('missionMaxStops')?.value || 0) || 0;
    state.startByGps = !!document.getElementById('missionStartByGps')?.checked;
    state.includeUpcomingAppt = !!document.getElementById('missionIncludeUpcomingAppt')?.checked;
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
  window.toggleMissionCustomer = toggleMissionCustomer;
  window.toggleMissionPanel = toggleMissionPanel;
  window.updateMissionCustomerField = updateMissionCustomerField;
  window.performMissionCheck = performMissionCheck;
  window.handleMissionPhotoUpload = handleMissionPhotoUpload;
  window.openMissionPhotoModal = openMissionPhotoModal;
  window.deleteMissionPhoto = deleteMissionPhoto;
  window.captureMissionApGps = captureMissionApGps;
  window.saveMissionApField = saveMissionApField;
  window.openMissionApPanelFromMap = openMissionApPanelFromMap;

  if (window.F88Auth && typeof window.F88Auth.whenReady === 'function') {
    window.F88Auth.whenReady(initMissionPage);
  } else {
    document.addEventListener('DOMContentLoaded', initMissionPage);
  }
})();
