// Bắt buộc: bộ chấm "điểm case" phải cho ra kết quả GIỐNG HỆT trước và sau khi chuyển
// từ priority.js sang api.js (dùng chung cho map + nhiệm vụ).
//   node test-case-score.js --capture priority.js   → sinh case-score-golden.json (chạy TRƯỚC khi refactor)
//   node test-case-score.js                          → đối chiếu api.js (F88Priority.caseScore) với golden
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const GOLDEN = path.join(__dirname, "case-score-golden.json");

// Các dòng khách tổng hợp.cover đủ nhánh: note_case, bucket, số kỳ, hoàn trả, quá hạn,
// dư nợ, đã thu kỳ này, ngày trả cuối, tỉnh tạm trú/hộ khẩu/shop, ấp.
const FIXTURES = [
  { label: "B1 + Paid/ptp + 12 kỳ + hoàn trả cao", Ten_khach_hang: "A", Note_case: "Paid/ptp tháng trước", Bucket_hien_tai: "B1", So_ky_da_dong: "12", TOTAL_RECOVERY: "80000000", Du_no_goc: "20000000", Ngay_qua_han: "15", So_tien_thanh_toan: "3000000", LAST_DATE: "2026-12-01", PROVINCE_SHOP: "Hồ Chí Minh", PROVINCE_TAM_TRU: "Hồ Chí Minh", WARD_TAM_TRU: "Ấp 1", WARD_HO_KHAU: "Ấp 1" },
  { label: "B5 + 1 kỳ + quá hạn lâu", Ten_khach_hang: "B", Note_case: "", Bucket_hien_tai: "B5", So_ky_da_dong: "1", TOTAL_RECOVERY: "3000000", Du_no_goc: "60000000", Ngay_qua_han: "900", So_tien_thanh_toan: "", LAST_DATE: "2024-02-02", PROVINCE_SHOP: "Bình Dương", PROVINCE_TAM_TRU: "Cà Mau" },
  { label: "B3 New + 3 kỳ + nợ nhỏ", Ten_khach_hang: "C", Note_case: "B3 New", Bucket_goc: "B3", So_ky_da_dong: "3", TOTAL_RECOVERY: "9000000", Du_no_goc: "800000", Ngay_qua_han: "45", LAST_DATE: "2026-11-11" },
  { label: "B4 + 8 kỳ + hoàn trả 40%", Ten_khach_hang: "D", Note_case: "Thuyên chuyển", Bucket_hien_tai: "B4", So_ky_da_dong: "8", TOTAL_RECOVERY: "40000000", Du_no_goc: "60000000", Ngay_qua_han: "130", So_tien_thanh_toan: "500000", LAST_DATE: "2026-06-06", PROVINCE_SHOP: "Đồng Nai", PROVINCE_HO_KHAU: "Đồng Nai" },
  { label: "11 kỳ, nợ 20tr, quá hạn 200", Ten_khach_hang: "E", Bucket_hien_tai: "B2", So_ky_da_dong: "11", TOTAL_RECOVERY: "120000000", Du_no_goc: "20000000", Ngay_qua_han: "200", LAST_DATE: "2026-01-05" },
  { label: "5 kỳ, hoàn trả 65%", Ten_khach_hang: "F", Bucket_hien_tai: "B2", So_ky_da_dong: "5", TOTAL_RECOVERY: "70000000", Du_no_goc: "38000000", Ngay_qua_han: "75", So_tien_thanh_toan: "1200000", LAST_DATE: "2026-12-10" },
  { label: "2 kỳ, hoàn trả 5%", Ten_khach_hang: "G", Bucket_hien_tai: "B3", So_ky_da_dong: "2", TOTAL_RECOVERY: "2000000", Du_no_goc: "38000000", Ngay_qua_han: "360", LAST_DATE: "2023-09-09" },
  { label: "Không số kỳ, không dư nợ", Ten_khach_hang: "H", Ngay_qua_han: "", So_tien_thanh_toan: "" },
  { label: "Chưa quá hạn (0 ngày)", Ten_khach_hang: "I", Bucket_hien_tai: "B1", So_ky_da_dong: "14", TOTAL_RECOVERY: "200000000", Du_no_goc: "9000000", Ngay_qua_han: "0", LAST_DATE: "2026-12-20", So_tien_thanh_toan: "2000000" },
  { label: "Quá hạn 1200+", Ten_khach_hang: "J", Note_case: "Paid/ptp tháng trước", Bucket_hien_tai: "B5", So_ky_da_dong: "20", TOTAL_RECOVERY: "150000000", Du_no_goc: "4000000", Ngay_qua_han: "1500", LAST_DATE: "2022-01-01" },
  { label: "Ngày hẹn kiểu slash + chữ", Ten_khach_hang: "K", Bucket_phan_bo: "B2", So_ky_da_dong: "9 kỳ", TOTAL_RECOVERY: "1.2 tỷ", Du_no_goc: "12tr", Ngay_qua_han: "87 ngày", LAST_DATE: "05/12/2026", So_tien_thanh_toan: "1tr" },
  { label: "Chỉ có WARD, không tỉnh", Ten_khach_hang: "L", WARD_TAM_TRU: "ấp 3", WARD_HO_KHAU: "Ấp 3", Bucket_hien_tai: "B3", So_ky_da_dong: "6", Du_no_goc: "5000000", Ngay_qua_han: "30" },
  { label: "Dư nợ 0", Ten_khach_hang: "M", So_ky_da_dong: "4", TOTAL_RECOVERY: "0", Du_no_goc: "0", Ngay_qua_han: "10", Bucket_hien_tai: "B1" },
  { label: "Không có Note_case nhưng B1", Ten_khach_hang: "N", Bucket_hien_tai: "B1", So_ky_da_dong: "7", TOTAL_RECOVERY: "30000000", Du_no_goc: "10000000", Ngay_qua_han: "20", LAST_DATE: "2026-10-10" },
  { label: "Tỉnh shop khớp hộ khẩu", Ten_khach_hang: "O", Note_case: "Paid/ptp tháng trước", Bucket_hien_tai: "B2", So_ky_da_dong: "10", TOTAL_RECOVERY: "90000000", Du_no_goc: "11000000", Ngay_qua_han: "40", PROVINCE_SHOP: "Tây Ninh", PROVINCE_HO_KHAU: "Tây Ninh", LAST_DATE: "2026-12-05" },
  { label: "Trả gần nhất 200 ngày trước", Ten_khach_hang: "P", Bucket_hien_tai: "B3", So_ky_da_dong: "6", TOTAL_RECOVERY: "25000000", Du_no_goc: "7000000", Ngay_qua_han: "50", LAST_DATE: "2026-06-01" }
];

function stripDiacriticsForPlace(v) {
  return String(v || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

function makeSandbox() {
  const store = {};
  const node = (id) => {
    const n = {
      id: id, value: "", innerHTML: "", textContent: "", checked: false, disabled: false, style: {}, dataset: {},
      addEventListener() {}, focus() {}, scrollIntoView() {}, appendChild() {}, remove() {}, click() {}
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
  };
  const nodes = {};
  const sandbox = {
    console: console, JSON: JSON, Math: Math, Date: Date, Number: Number, String: String,
    Array: Array, Object: Object, RegExp: RegExp, Error: Error, isNaN: isNaN, isFinite: isFinite,
    parseInt: parseInt, parseFloat: parseFloat, setTimeout: setTimeout, clearTimeout: clearTimeout,
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    Promise: Promise, Blob: function () {}, Intl: Intl,
    URL: { createObjectURL: () => "blob:x", revokeObjectURL: () => {} },
    document: {
      getElementById: (id) => (nodes[id] || (nodes[id] = node(id))),
      querySelector: () => node("q"), querySelectorAll: () => [],
      createElement: () => node("c"), addEventListener() {}, activeElement: null,
      get body() { return node("body"); }
    },
    localStorage: {
      getItem: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }
    },
    alert: () => {}, confirm: () => true, bootstrap: { Toast: function () { return { show() {} }; } },
    fetch: () => Promise.reject(new Error("test không gọi mạng"))
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.window.F88Auth = { whenReady: () => {}, logout: () => {}, ready: () => true };
  sandbox.window.F88_API = { fetch: () => Promise.resolve({}), post: () => Promise.resolve({}), buildUrl: () => "" };
  sandbox.window.F88Offline = { count: () => 0, flush: () => {}, enqueue: () => {}, isNetworkError: () => false };
  sandbox.window.normalizePlaceText = stripDiacriticsForPlace;
  sandbox.__nodes = nodes;
  sandbox.__store = store;
  return sandbox;
}

function runSource(sandbox, file, unwrap) {
  const src = fs.readFileSync(path.join(__dirname, file), "utf8");
  if (!unwrap) { vm.runInNewContext(src, sandbox, { filename: file }); return src; }
  const open = src.indexOf("(function () {");
  const body = open >= 0 ? src.slice(open + "(function () {".length, src.lastIndexOf("})();")) : src;
  vm.runInNewContext(body, sandbox, { filename: file });
  return body;
}

// golden = điểm của bản cũ (evaluateCaseScore trong priority.js, luôn tính ⏳ quá hạn).
// sau refactor = F88Priority.caseScore trong api.js.
function scoreWithFile(file, options) {
  const sandbox = makeSandbox();
  const opts = options || {};
  if (file === "api.js") {
    runSource(sandbox, "api.js", false);
    const fn = sandbox.window.F88Priority && sandbox.window.F88Priority.caseScore;
    if (typeof fn !== "function") throw new Error("api.js chưa export F88Priority.caseScore");
    return FIXTURES.map((row) => ({ label: row.label, out: fn(Object.assign({}, row), opts) }));
  }
  runSource(sandbox, "api.js", false);
  runSource(sandbox, file, true);
  const fn = sandbox.evaluateCaseScore
    || (sandbox.window.F88Priority && sandbox.window.F88Priority.caseScore);
  if (typeof fn !== "function") throw new Error("Không tìm thấy bộ chấm case trong " + file);
  return FIXTURES.map((row) => ({ label: row.label, out: fn(Object.assign({}, row), opts) }));
}

const args = process.argv.slice(2);
if (args[0] === "--capture") {
  const file = args[1] || "priority.js";
  const rows = scoreWithFile(file, {});
  const missing = rows.filter((r) => !r.out).length;
  if (missing) throw new Error("Capture không lấy được điểm cho " + missing + " dòng — sửa scoreWithFile.");
  fs.writeFileSync(GOLDEN, JSON.stringify(rows, null, 2));
  console.log("Đã ghi golden " + rows.length + " dòng từ " + file);
  process.exit(0);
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

if (!fs.existsSync(GOLDEN)) {
  console.log("Chưa có " + path.basename(GOLDEN) + " — chạy: node test-case-score.js --capture priority.js");
  process.exit(1);
}
const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
const now = scoreWithFile("api.js", {});
const noDue = scoreWithFile("api.js", { ignoreDue: true });

const keys = ["score", "tierKey", "tierLabel", "tierCls", "tierCss", "debt", "periods",
  "recoveryRatio", "overdueDays", "bucket", "noteCase", "paidMonth", "hasData"];
function flat(o) {
  if (!o) return null;
  const out = {};
  keys.forEach((k) => { out[k] = typeof o[k] === "number" && !Number.isFinite(o[k]) ? "nonfinite" : o[k]; });
  // "🗓 Trả gần nhất N ngày trước" đổi chữ N theo ngày chạy; chỉ giữ nguyên thang điểm để so.
  out.parts = (o.parts || []).map((p) => (p.label + "=" + p.value).replace(/(🗓 Trả gần nhất )\d+( ngày trước)/, "$1N$2"));
  return out;
}

golden.forEach((g) => {
  const mine = now.filter((r) => r.label === g.label)[0];
  eq("case " + g.label, flat(mine && mine.out), flat(g.out));
});

// Bỏ ngày tới hạn: chỉ được phép khác nhau ở hạng tử ⏳ quá hạn.
let dueTouched = 0;
golden.forEach((g) => {
  const base = flat(now.filter((r) => r.label === g.label)[0].out);
  const alt = flat(noDue.filter((r) => r.label === g.label)[0].out);
  const hadDue = base.parts.some((p) => p.indexOf("⏳") === 0);
  if (!hadDue) {
    eq("bỏ hạn không đổi " + g.label, alt.parts, base.parts);
    return;
  }
  dueTouched++;
  const stripped = base.parts.filter((p) => p.indexOf("⏳") !== 0);
  eq("bỏ hạn xoá đúng hạng tử " + g.label, alt.parts, stripped);
  const expect = stripped.reduce((sum, p) => sum + Number(String(p).slice(String(p).lastIndexOf("=") + 1)), 0);
  eq("điểm cộng đúng " + g.label, alt.score, expect);
});
if (!dueTouched) { fail++; console.log("FAIL golden không có dòng nào bị chấm ⏳ quá hạn"); }

const sb = makeSandbox();
runSource(sb, "api.js", false);
const shared = sb.window.F88Priority || {};
eq("api.js export caseScore", typeof shared.caseScore, "function");
eq("api.js export wardOf", typeof shared.wardOf, "function");
eq("api.js export sameWard", typeof shared.sameWard, "function");
eq("api.js export criteria", typeof shared.criteria, "object");
eq("priority.js dùng bộ chấm chung", /F88Priority\.caseScore/.test(fs.readFileSync(path.join(__dirname, "priority.js"), "utf8")), true);

// Nút 🗓 trên trang ưu tiên: bật là bỏ ⏳ và nhớ sang lần sau / trang khác.
const ui = makeSandbox();
runSource(ui, "api.js", false);
runSource(ui, "priority.js", true);
const page = ui.window;
const pageState = page.priorityState;
const engine = page.F88Priority.caseScore;
const row0 = Object.assign({}, FIXTURES[0]);
const baseRow0 = engine(row0, {});
const dueTerm = baseRow0.parts.filter((p) => p.label.indexOf("⏳") === 0)[0];

function noThrow(label, fn) {
  try { fn(); pass++; } catch (error) {
    fail++;
    console.log("FAIL " + label + " → " + error.message + "\n" + String(error.stack).split("\n").slice(1, 3).join("\n"));
  }
}

noThrow("updatePriorityCaseControls lúc chưa bật case", () => page.updatePriorityCaseControls());
const dueBtnNode = ui.__nodes.priorityCaseDueBtn;
eq("nút 🗓 ẩn khi chưa bật case", dueBtnNode.classList.contains("d-none"), true);
page.togglePriorityCaseMode();
page.updatePriorityCaseControls();
eq("nút 🗓 hiện khi bật case", dueBtnNode.classList.contains("d-none"), false);
page.togglePriorityCaseIgnoreDue();
eq("state.caseIgnoreDue bật", pageState.caseIgnoreDue, true);
const altRow0 = page.evaluateCaseScore(Object.assign({}, row0));
eq("evaluateCaseScore bỏ hạng tử ⏳", altRow0.parts.some((p) => p.label.indexOf("⏳") === 0), false);
eq("điểm trừ đúng phần ⏳", altRow0.score, baseRow0.score - dueTerm.value);
eq("vẫn còn ⏳ khi tắt tiêu chí", baseRow0.parts.some((p) => p.label.indexOf("⏳") === 0), true);
eq("ghi tiêu chí xuống localStorage", /"ignoreDue":true/.test(ui.__store.f88_priority_criteria_v1 || ""), true);
pageState.caseIgnoreDue = false;
page.restoreCaseCriteria();
eq("restoreCaseCriteria đọc lại được", pageState.caseIgnoreDue, true);
page.changePriorityCaseMinScore("55");
eq("điểm case tối thiểu cũng được nhớ", Number(JSON.parse(ui.__store.f88_priority_criteria_v1).minScore), 55);
noThrow("renderPriorityList lúc bật cả 2 tiêu chí", () => page.renderPriorityList());

const prioHtml = fs.readFileSync(path.join(__dirname, "priority.html"), "utf8");
eq("priority.html có nút 🗓", /id="priorityCaseDueBtn"/.test(prioHtml), true);
eq("priority.html nối onclick", /onclick="togglePriorityCaseIgnoreDue\(\)"/.test(prioHtml), true);

console.log("\n" + pass + " passed, " + fail + " failed (điểm case)");
process.exit(fail ? 1 : 0);
