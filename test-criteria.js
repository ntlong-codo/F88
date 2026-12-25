// Bộ chấm case + tiêu chí dùng chung (api.js) và cách trang map/nhiệm vụ nối vào.
//   node test-criteria.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function makeSandbox() {
  const store = {};
  const nodes = {};
  function node(id) {
    const n = {
      id: id, value: "", innerHTML: "", textContent: "", checked: false, disabled: false,
      style: {}, dataset: {}, options: [],
      addEventListener() {}, focus() {}, blur() {}, remove() {}, appendChild() {}, click() {},
      setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [],
      closest: () => null, scrollIntoView() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 })
    };
    n.classes = new Set();
    n.classList = {
      contains: (c) => n.classes.has(c),
      add: (c) => n.classes.add(c),
      remove: (c) => n.classes.delete(c),
      toggle: (c, force) => {
        var want = force === undefined ? !n.classes.has(c) : !!force;
        if (want) n.classes.add(c); else n.classes.delete(c);
        return want;
      }
    };
    return n;
  }
  const sandbox = {
    console: console, JSON: JSON, Math: Math, Date: Date, Number: Number, String: String,
    Array: Array, Object: Object, RegExp: RegExp, Error: Error, Map: Map, Set: Set, Promise: Promise,
    isNaN: isNaN, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat, Intl: Intl,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    Blob: function () {}, URL: { createObjectURL: () => "blob:x", revokeObjectURL: () => {} },
    navigator: { geolocation: { getCurrentPosition() {} }, clipboard: { writeText: () => Promise.resolve() } },
    document: {
      getElementById: (id) => (nodes[id] || (nodes[id] = node(id))),
      querySelector: () => node("q"), querySelectorAll: () => [],
      createElement: () => node("c"), addEventListener() {}, activeElement: null,
      documentElement: node("html"),
      get body() { return node("body"); }
    },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }
    },
    alert: () => {}, confirm: () => true, bootstrap: {
      Toast: function () { return { show() {} }; },
      Offcanvas: function () { return { show() {}, hide() {} }; },
      Modal: function () { return { show() {}, hide() {} }; }
    },
    L: {
      map: () => ({ setView: () => ({ on: () => {} }), on: () => {}, remove: () => {} }),
      marker: () => ({ bindPopup: () => ({ bindTooltip: () => ({ addTo: () => ({}) }) }), addTo: () => ({}) }),
      tileLayer: () => ({ addTo: () => ({}) }), layerGroup: () => ({ addTo: () => ({}), clearLayers() {} })
    },
    addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    fetch: () => Promise.reject(new Error("test không gọi mạng"))
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.window.F88Auth = { whenReady: () => {}, logout: () => {}, ready: () => true };
  sandbox.window.F88_API = { fetch: () => Promise.resolve({}), post: () => Promise.resolve({}), buildUrl: () => "" };
  sandbox.window.F88Offline = { count: () => 0, flush: () => {}, enqueue: () => {}, isNetworkError: () => false };
  sandbox.__nodes = nodes;
  sandbox.__store = store;
  return sandbox;
}

function runFile(sandbox, file) {
  const src = fs.readFileSync(path.join(__dirname, file), "utf8");
  vm.runInNewContext(src, sandbox, { filename: file });
}

function unwrapBody(sandbox, file) {
  const src = fs.readFileSync(path.join(__dirname, file), "utf8");
  const open = src.indexOf("(function () {");
  const body = src.slice(open + "(function () {".length, src.lastIndexOf("})();"));
  vm.runInNewContext(body, sandbox, { filename: file });
}

let pass = 0;
let fail = 0;
function eq(label, got, want) {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  if (a === b) { pass++; return; }
  fail++;
  console.log("FAIL " + label + "\n   got  " + a + "\n   want " + b);
}
function ok(label, cond, got) {
  if (cond) { pass++; return; }
  fail++;
  console.log("FAIL " + label + (got === undefined ? "" : " → " + JSON.stringify(got)));
}
function noThrow(label, fn) {
  try { fn(); pass++; } catch (error) {
    fail++;
    console.log("FAIL " + label + " → " + error.message + "\n" + String(error.stack).split("\n").slice(1, 3).join("\n"));
  }
}

// ── api.js: tiêu chí chung + luật ấp ────────────────────────────────────
const api = makeSandbox();
runFile(api, "api.js");
const P = api.window.F88Priority;
ok("export caseScore", typeof P.caseScore === "function");
ok("export wardOf", typeof P.wardOf === "function");
ok("export sameWard", typeof P.sameWard === "function");
ok("export setCriteria", typeof P.setCriteria === "function");
eq("tiêu chí mặc định", P.criteria, { ignoreDue: false, minScore: 0, sameWardOnly: false });

P.setCriteria({ ignoreDue: true, sameWardOnly: true });
eq("bật tiêu chí ghi xuống localStorage", /"ignoreDue":true/.test(api.__store.f88_priority_criteria_v1 || ""), true);
const api2 = makeSandbox();
api2.__store.f88_priority_criteria_v1 = api.__store.f88_priority_criteria_v1;
runFile(api2, "api.js");
eq("trang khác đọc lại được tiêu chí", api2.window.F88Priority.criteria, { ignoreDue: true, minScore: 0, sameWardOnly: true });
api2.window.F88Priority.setCriteria({ minScore: -5, khongCo: 1, caseMode: true });
eq("minScore âm bị chặn về 0", api2.window.F88Priority.criteria.minScore, 0);
eq("khoá lạ không được lưu", Object.keys(api2.window.F88Priority.criteria).sort(), ["ignoreDue", "minScore", "sameWardOnly"]);
eq("localStorage chỉ chứa 3 khoá", Object.keys(JSON.parse(api2.__store.f88_priority_criteria_v1)).sort(), ["ignoreDue", "minScore", "sameWardOnly"]);

const AP_ROWS = {
  moi: { WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU_AP_OLD: "Ấp 2", WARD_HO_KHAU: "Xã A" },
  cu: { WARD_HO_KHAU_AP_OLD: "ấp 1", WARD_HO_KHAU: "xã a" },
  khac: { WARD_HO_KHAU_AP_NEW: "Ấp 2", WARD_HO_KHAU: "Xã A" },
  chiXa: { WARD_HO_KHAU: "Xã A" },
  tamTru: { WARD_TAM_TRU: "Xã B" },
  khong: {}
};
eq("ấp mới thắng ấp cũ", P.wardOf(AP_ROWS.moi).ap, "Ấp 1");
eq("lùi về ấp cũ khi thiếu ấp mới", P.wardOf(AP_ROWS.cu).ap, "ấp 1");
eq("chỉ có xã thì chưa tính là ấp", P.wardOf(AP_ROWS.chiXa).hasAp, false);
eq("label khi thiếu ấp", P.wardOf(AP_ROWS.chiXa).label, "Chưa rõ ấp");
eq("không có địa chỉ vẫn có key", typeof P.wardOf(AP_ROWS.khong).key, "string");
eq("key không phân biệt dấu + đ", P.wardOf(AP_ROWS.cu).key, P.wardOf({ WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU: "Xã A" }).key);
eq("cùng xã khác ấp → key khác nhau", P.wardOf(AP_ROWS.moi).key === P.wardOf(AP_ROWS.khac).key, false);
eq("sameWard chấp nhận viết hoa/thường", P.sameWard(AP_ROWS.moi, AP_ROWS.cu), true);
eq("sameWard khác ấp", P.sameWard(AP_ROWS.moi, AP_ROWS.khac), false);
eq("sameWard từ chối khách thiếu ấp", P.sameWard(AP_ROWS.chiXa, AP_ROWS.moi), false);
eq("sameWard hai khách cùng xã nhưng thiếu ấp", P.sameWard(AP_ROWS.chiXa, { WARD_HO_KHAU: "Xã A" }), false);
eq("sameWard với dữ liệu rỗng", P.sameWard(null, AP_ROWS.moi), false);
// Key bỏ hết dấu + ký tự lạ để so sánh được dù sheet ghi kiểu khác nhau.
eq("key bỏ dấu và ký tự lạ", P.wardOf(AP_ROWS.moi).key, "ap1xaa");

const DUE_ROW = { Bucket_hien_tai: "B1", So_ky_da_dong: "3", Du_no_goc: "20000000", TOTAL_RECOVERY: "5000000", Ngay_qua_han: "15" };
eq("bỏ ngày tới hạn đổi điểm", P.caseScore(DUE_ROW, { ignoreDue: true }).score !== P.caseScore(DUE_ROW, {}).score, true);
ok("ignoreDue được phản ánh trong kết quả", P.caseScore(DUE_ROW, { ignoreDue: true }).ignoreDue === true);

// ── map.js: chế độ 💼 + ấp ───────────────────────────────────────────────
const map = makeSandbox();
runFile(map, "api.js");
noThrow("nạp map.js", () => runFile(map, "map.js"));
const M = map.window;
const MAP_ROWS = [
  Object.assign({ rowIndex: 1, Ten_khach_hang: "A", WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B1", So_ky_da_dong: "12", TOTAL_RECOVERY: "80000000", Du_no_goc: "20000000", Ngay_qua_han: "15" }, {}),
  Object.assign({ rowIndex: 2, Ten_khach_hang: "B", WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B1", So_ky_da_dong: "9", TOTAL_RECOVERY: "60000000", Du_no_goc: "15000000", Ngay_qua_han: "20" }),
  Object.assign({ rowIndex: 3, Ten_khach_hang: "C", WARD_HO_KHAU_AP_NEW: "Ấp 2", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B1", So_ky_da_dong: "12", TOTAL_RECOVERY: "90000000", Du_no_goc: "25000000", Ngay_qua_han: "10" }),
  Object.assign({ rowIndex: 4, Ten_khach_hang: "D", WARD_HO_KHAU_AP_NEW: "Ấp 2", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B5", So_ky_da_dong: "1", TOTAL_RECOVERY: "3000000", Du_no_goc: "60000000", Ngay_qua_han: "900" }),
  Object.assign({ rowIndex: 5, Ten_khach_hang: "E", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B4", So_ky_da_dong: "4", TOTAL_RECOVERY: "4000000", Du_no_goc: "40000000", Ngay_qua_han: "300" })
];
M.mapState.priorityRanks = {};
noThrow("map bật tiêu chí mặc định", () => M.F88Priority.setCriteria({ ignoreDue: false, minScore: 0, sameWardOnly: false }));
let kept;
noThrow("applyMapCaseRanking", () => { kept = M.applyMapCaseRanking(MAP_ROWS); });
eq("map giữ đủ khách khi chưa lọc", kept.length, 5);
eq("map xếp theo điểm case giảm dần", kept.map((c) => c.Ten_khach_hang), ["C", "A", "B", "E", "D"]);
eq("map đánh số thứ tự ưu tiên", Object.keys(M.mapState.priorityRanks).length, 5);
ok("map ghi điểm case từng khách", M.mapState.caseScores.get(MAP_ROWS[0]).score > 0);
ok("badge case có điểm", /💼/.test(M.mapCaseBadgeHtml(MAP_ROWS[0])));
ok("note map hiện hạng 🟢", /🟢/.test(M.__nodes.mapCriteriaNote.innerHTML), M.__nodes.mapCriteriaNote.innerHTML);

M.F88Priority.setCriteria({ minScore: 40 });
noThrow("lọc điểm case tối thiểu", () => { kept = M.applyMapCaseRanking(MAP_ROWS); });
ok("lọc điểm case loại khách điểm thấp", kept.length < 5 && kept.map((c) => c.Ten_khach_hang).indexOf("D") === -1, kept.map((c) => c.Ten_khach_hang));

M.F88Priority.setCriteria({ minScore: 0, sameWardOnly: true });
noThrow("lọc cùng ấp", () => { kept = M.applyMapCaseRanking(MAP_ROWS); });
eq("cùng ấp chỉ giữ ấp của khách đầu bảng", kept.map((c) => c.Ten_khach_hang), ["C", "D"]);
eq("ấp mốc được ghi ra", M.mapState.caseAnchor, "Ấp 2 • Xã A");
ok("note map nói rõ ấp mốc", /chỉ ấp/.test(M.__nodes.mapCriteriaNote.innerHTML), M.__nodes.mapCriteriaNote.innerHTML);

M.F88Priority.setCriteria({ sameWardOnly: false });
const withDue = M.applyMapCaseRanking(MAP_ROWS).map((c) => c.Ten_khach_hang);
M.F88Priority.setCriteria({ ignoreDue: true });
const noDue = M.applyMapCaseRanking(MAP_ROWS).map((c) => c.Ten_khach_hang);
eq("bỏ ngày tới hạn vẫn đủ khách", noDue.length, withDue.length);
M.F88Priority.setCriteria({ ignoreDue: false });
const WARD_ONLY = [{ rowIndex: 9, Ten_khach_hang: "Z", Ngay_qua_han: "10" }];
noThrow("cùng ấp khi không ai có ấp", () => { M.F88Priority.setCriteria({ sameWardOnly: true }); M.applyMapCaseRanking(WARD_ONLY); });
ok("báo khi chưa xác định được ấp mốc", /Chưa xác định được ấp mốc/.test(M.__nodes.mapCriteriaNote.innerHTML), M.__nodes.mapCriteriaNote.innerHTML);
M.F88Priority.setCriteria({ sameWardOnly: false });
noThrow("syncMapCaseControls bật", () => M.syncMapCaseControls(true));
eq("nút 🗓 hiện khi ở chế độ case", M.__nodes.mapCaseDueBtn.classList.contains("d-none"), false);
noThrow("syncMapCaseControls tắt", () => M.syncMapCaseControls(false));
eq("nút 🗓 ẩn khi rời chế độ case", M.__nodes.mapCaseDueBtn.classList.contains("d-none"), true);
eq("map xuất hàm toggle", typeof M.toggleMapCaseIgnoreDue, "function");
eq("map xuất chọn điểm case", typeof M.changeMapCaseMinScore, "function");
eq("map xuất nút cùng ấp", typeof M.toggleMapCaseSameWard, "function");

// ── mission.js: cùng bộ tiêu chí cho điểm tuyến ─────────────────────────
const mis = makeSandbox();
runFile(mis, "api.js");
noThrow("nạp mission.js", () => unwrapBody(mis, "mission.js"));
const MS = mis.window;
ok("mission expose state khi mở IIFE", !!MS.state);
// Luật ấp của api.js phải cho ra đúng hamletKey mà nhiệm vụ đang dùng (mission.js:809).
noThrow("nhiệm vụ tính được hamletKey mẫu", () => {
  const samples = [
    { WARD_HO_KHAU_AP_NEW: "Ấp 3", WARD_HO_KHAU: "Xã A" },
    { WARD_HO_KHAU_AP_OLD: "ấp 3", WARD_HO_KHAU: "xã a" },
    { WARD_HO_KHAU: "Xã A" },
    { WARD_TAM_TRU: "Xã B" },
    {}
  ];
  eq("key ấp khớp nhiệm vụ", samples.map((row) => MS.F88Priority.wardOf(row).key),
    samples.map((row) => MS.buildCustomerLocationInfo(row, [], {}).hamletKey));
});
MS.state.caseMode = "only";
MS.F88Priority.setCriteria({ minScore: 0 });
eq("mission 'only' dùng mức mặc định 35", MS.missionCaseMinScore(), 35);
MS.F88Priority.setCriteria({ minScore: 55 });
eq("mission 'only' tôn trọng mức chung", MS.missionCaseMinScore(), 55);
MS.state.caseMode = "add";
eq("mission 'add' lấy mức chung nguyên bản", MS.missionCaseMinScore(), 55);
MS.F88Priority.setCriteria({ minScore: 0 });
MS.state.caseMode = "off";
eq("mission tắt tiêu chí → không cộng điểm", MS.missionCaseBoost({ hasData: true, tierKey: "very" }), 0);
MS.state.caseMode = "add";
eq("mission 🟢 được cộng", MS.missionCaseBoost({ hasData: true, tierKey: "very" }), 12);
eq("mission 🟡 được cộng", MS.missionCaseBoost({ hasData: true, tierKey: "good" }), 6);
eq("mission 🔴 bị trừ", MS.missionCaseBoost({ hasData: true, tierKey: "poor" }), -6);
eq("mission khách chưa có hồ sơ → 0", MS.missionCaseBoost({ hasData: false, tierKey: "poor" }), 0);
MS.F88Priority.setCriteria({ ignoreDue: true });
const oneRow = { Bucket_hien_tai: "B1", So_ky_da_dong: "3", Du_no_goc: "20000000", TOTAL_RECOVERY: "5000000", Ngay_qua_han: "15" };
eq("mission chấm theo tiêu chí chung", MS.missionCaseScoreOf(oneRow), MS.F88Priority.caseScore(oneRow, { ignoreDue: true }));
MS.F88Priority.setCriteria({ ignoreDue: false });
noThrow("syncMissionCaseControls", () => MS.syncMissionCaseControls());
ok("hint mission nói rõ dùng chung", /dùng chung với trang Ưu tiên/.test(mis.__nodes.missionCaseHint.innerHTML), mis.__nodes.missionCaseHint.innerHTML);
MS.state.caseMode = "only";
MS.F88Priority.setCriteria({ minScore: 0 });
noThrow("sync hint chế độ only", () => MS.syncMissionCaseControls());
ok("hint hiện mức mặc định 35", /35 \(mặc định\)/.test(mis.__nodes.missionCaseHint.innerHTML), mis.__nodes.missionCaseHint.innerHTML);
eq("mission xuất hàm toggle case", typeof MS.onMissionCaseToggle, "function");

// mission lưu + khôi phục được tiêu chí case
const saved = JSON.parse(JSON.stringify({ caseMode: "only" }));
ok("saveMissionRoute ghi caseMode", /caseMode: state\.caseMode/.test(fs.readFileSync(path.join(__dirname, "mission.js"), "utf8")), true);
ok("restoreMissionRoute đọc caseMode", /state\.caseMode = \['off', 'add', 'only'\]\.indexOf\(saved\.caseMode\)/.test(fs.readFileSync(path.join(__dirname, "mission.js"), "utf8")), true);
ok("stop mang theo điểm case", /caseScore: s\.caseScore === undefined \? null : s\.caseScore/.test(fs.readFileSync(path.join(__dirname, "mission.js"), "utf8")), true);
eq("dữ liệu mẫu vẫn còn caseMode", saved.caseMode, "only");

// ── Nút/bảng nối đúng id trong HTML ────────────────────────────────────
const mapHtml = fs.readFileSync(path.join(__dirname, "map.html"), "utf8");
const missionHtml = fs.readFileSync(path.join(__dirname, "mission.html"), "utf8");
ok("map.html có chế độ 💼", /<option value="case">/.test(mapHtml), true);
ok("map.html có chọn điểm case", /id="mapCaseMinScore"/.test(mapHtml), true);
ok("map.html có nút 🗓", /onclick="toggleMapCaseIgnoreDue\(\)"/.test(mapHtml), true);
ok("map.html có nút 🏘", /onclick="toggleMapCaseSameWard\(\)"/.test(mapHtml), true);
ok("map.html có chỗ ghi chú tiêu chí", /id="mapCriteriaNote"/.test(mapHtml), true);
ok("mission.html có chọn 💼", /id="missionCaseMode"/.test(missionHtml), true);
ok("mission.html có nút 🗓", /id="missionCaseIgnoreDue"/.test(missionHtml), true);
ok("mission.html có hint", /id="missionCaseHint"/.test(missionHtml), true);
const mapJs = fs.readFileSync(path.join(__dirname, "map.js"), "utf8");
ok("map gọi F88Priority.caseScore", /engine\.caseScore\(/.test(mapJs), true);
ok("map ẩn điều khiển khi rời chế độ case", /syncMapCaseControls\(priorityMode === 'case'\)/.test(mapJs), true);
ok("map tính điểm 1 lần mỗi khách", /window\.mapState\.caseScores = buildMapCaseScores\(rows\)/.test(mapJs), true);
ok("mission gọi F88Priority.caseScore", /shared\.caseScore\(customer/.test(fs.readFileSync(path.join(__dirname, "mission.js"), "utf8")), true);

console.log("\n" + pass + " passed, " + fail + " failed (tiêu chí case chung)");
process.exit(fail ? 1 : 0);
