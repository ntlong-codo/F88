// Ảnh đại diện / ảnh người thân + bảng ảnh hỏi dân theo ấp.
//   node test-photoboard.js
const fs = require("fs");
const path = require("path");
const vm = require("vm");

function makeSandbox(extra) {
  const store = (extra && extra.store) || {};
  const nodes = {};
  let elSeq = 0;
  function node(id) {
    const n = {
      value: "", innerHTML: "", textContent: "", checked: false, disabled: false,
      style: {}, dataset: {}, options: [], files: null,
      focus() {}, blur() {}, appendChild() {}, click() {}, scrollIntoView() {},
      querySelectorAll: () => [],
      closest: () => null, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }),
      // Ghi lại listener để test mô phỏng bấm nút, vuốt màn hình.
      __listeners: {},
      addEventListener(type, cb) { (this.__listeners[type] = this.__listeners[type] || []).push(cb); },
      removeEventListener(type, cb) {
        const list = this.__listeners[type] || [];
        const i = list.indexOf(cb);
        if (i > -1) list.splice(i, 1);
      },
      dispatch(type, ev) {
        (n.__listeners[type] || []).slice().forEach((cb) => cb(Object.assign(
          { type: type, target: n, preventDefault() {}, stopPropagation() {} }, ev || {}
        )));
      },
      __attrs: {},
      setAttribute(k, v) { n.__attrs[k] = String(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(n.__attrs, k) ? n.__attrs[k] : null; }
    };
    // Gán el.id trong code cũng làm getElementById tìm ra nó, giống DOM thật.
    let ownId = id;
    Object.defineProperty(n, "id", {
      get: () => ownId,
      set: (v) => { ownId = v; nodes[v] = n; }
    });
    n.remove = () => {
      n.__removed = true;
      if (ownId && nodes[ownId] === n) delete nodes[ownId];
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
    // Id trong overlay là duy nhất nên tra theo registry là đủ cho assert innerHTML.
    n.querySelector = (sel) => (String(sel).charAt(0) === "#" ? byId(String(sel).slice(1)) : null);
    return n;
  }
  function byId(id) { return nodes[id] || (nodes[id] = node(id)); }
  const sandbox = {
    console: console, JSON: JSON, Math: Math, Date: Date, Number: Number, String: String,
    Array: Array, Object: Object, RegExp: RegExp, Error: Error, Map: Map, Set: Set, Promise: Promise,
    isNaN: isNaN, isFinite: isFinite, parseInt: parseInt, parseFloat: parseFloat, Intl: Intl,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: () => 0, clearInterval: () => {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    encodeURIComponent: encodeURIComponent, decodeURIComponent: decodeURIComponent,
    Blob: function () {}, URL: { createObjectURL: () => "blob:x", revokeObjectURL: () => {} },
    Image: function () { this.width = 10; this.height = 10; },
    FileReader: function () { this.readAsDataURL = () => {}; },
    navigator: { geolocation: { getCurrentPosition() {} }, clipboard: { writeText: () => Promise.resolve() } },
    document: {
      getElementById: (id) => nodes[id] || null,
      querySelector: () => node("q"), querySelectorAll: () => [],
      createElement: () => node("el" + (elSeq += 1)),
      __listeners: {},
      addEventListener(type, cb) { (this.__listeners[type] = this.__listeners[type] || []).push(cb); },
      removeEventListener(type, cb) {
        const list = this.__listeners[type] || [];
        const i = list.indexOf(cb);
        if (i > -1) list.splice(i, 1);
      },
      dispatchEvent(ev) {
        (this.__listeners[ev && ev.type] || []).slice().forEach((cb) => cb(ev));
        return true;
      },
      activeElement: null,
      documentElement: node("html"), body: node("body")
    },
    CustomEvent: function (type, init) { this.type = type; this.detail = (init || {}).detail; },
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
      divIcon: () => ({}), featureGroup: () => ({ addTo: () => ({}) }),
      tileLayer: () => ({ addTo: () => ({}) }), layerGroup: () => ({ addTo: () => ({}), clearLayers() {} })
    },
    addEventListener() {}, removeEventListener() {},
    fetch: () => Promise.reject(new Error("test không gọi mạng"))
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.window.F88Auth = { whenReady: () => {}, logout: () => {}, ready: () => true, isAuthed: () => true };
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
  vm.runInNewContext(src.slice(open + "(function () {".length, src.lastIndexOf("})();")), sandbox, { filename: file });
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

const sb = makeSandbox();
runFile(sb, "api.js");
const PH = sb.window.F88Photos;
const P = sb.window.F88Priority;
ok("export setRole", typeof PH.setRole === "function");
ok("export getAllDetailed", typeof PH.getAllDetailed === "function");
ok("export photoRoles", typeof PH.photoRoles === "function");
ok("export openAskBoard", typeof PH.openAskBoard === "function");

const ME = { so_hd: "HD01", Ten_khach_hang: "Nguyễn Văn A", sdt: "0905111222", Trang_thai_tim_nha: "Đã tới Ấp", rowIndex: 1,
  WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU: "Xã A", Bucket_hien_tai: "B1", So_ky_da_dong: "9" };

// ── 1. Tương thích dữ liệu cũ ────────────────────────────────────────────
const K = "f88_customer_photo_" + encodeURIComponent("hd01");
sb.__store[K] = JSON.stringify(["data:img:1", "data:img:2"]);
eq("đọc mảng chuỗi cũ", PH.getAll(ME, 1), ["data:img:1", "data:img:2"]);
eq("role cũ để trống", PH.getAllDetailed(ME, 1).map((p) => p.role), ["", ""]);
sb.__store[K] = "data:img:only";
eq("đọc 1 ảnh data URL cũ", PH.getAll(ME, 1), ["data:img:only"]);
sb.__store[K] = "{sai json";
eq("json hỏng → rỗng", PH.getAll(ME, 1), []);

// ── 2. Chọn ảnh đại diện ─────────────────────────────────────────────────
const at = (url) => PH.getAll(ME, 1).indexOf(url);   // thứ đổi khi ảnh đại diện nhảy lên đầu
PH.remove(ME, 1);
PH.addMany(ME, 1, ["data:img:1", "data:img:2", "data:img:3"]);
eq("thêm 3 ảnh", PH.getAll(ME, 1).length, 3);
eq("chưa chọn → ảnh 1 làm đại diện", PH.photoRoles(ME, 1).avatar, "data:img:1");
eq("chưa chọn avatar → isAvatarPicked false", PH.photoRoles(ME, 1).isAvatarPicked, false);
eq("chọn ảnh 3 làm đại diện", PH.setRole(ME, 1, at("data:img:3"), "avatar"), true);
eq("ảnh đại diện lên đầu cho mọi trang", PH.getAll(ME, 1), ["data:img:3", "data:img:1", "data:img:2"]);
eq("indexCard dùng getAll[0] là đủ", PH.get(ME, 1), "data:img:3");
eq("isAvatarPicked true", PH.photoRoles(ME, 1).isAvatarPicked, true);
eq("role lưu xuống localStorage", /"role":"avatar"/.test(sb.__store[K]), true);
PH.setRole(ME, 1, at("data:img:2"), "avatar");
eq("chọn ảnh khác thì ảnh cũ bỏ đại diện", PH.getAll(ME, 1)[0], "data:img:2");
eq("chỉ còn 1 ảnh đại diện", PH.getAllDetailed(ME, 1).filter((p) => p.role === "avatar").length, 1);
eq("index ngoài phạm vi → false", PH.setRole(ME, 1, 99, "avatar"), false);
eq("role lạ → bỏ chọn ảnh", PH.setRole(ME, 1, at("data:img:2"), "xyz"), true);
eq("bỏ chọn thì ảnh khác vẫn nguyên", PH.getAll(ME, 1).length, 3);
PH.setRole(ME, 1, at("data:img:2"), "avatar");

// ── 3. Ảnh người thân ───────────────────────────────────────────────────
eq("chưa có ảnh người thân", PH.photoRoles(ME, 1).relative, "");
eq("gán ảnh người thân", PH.setRole(ME, 1, at("data:img:3"), "relative"), true);
eq("người thân được nhớ", PH.photoRoles(ME, 1).relative, "data:img:3");
eq("ảnh đại diện không bị mất khi gán người thân", PH.get(ME, 1), "data:img:2");
PH.setRole(ME, 1, at("data:img:1"), "relative");
eq("nhiều ảnh người thân được", PH.getAllDetailed(ME, 1).filter((p) => p.role === "relative").length, 2);
eq("đại diện vẫn đứng đầu", PH.getAll(ME, 1)[0], "data:img:2");
eq("một ảnh không mang 2 vai trò", (PH.setRole(ME, 1, at("data:img:2"), "relative"), PH.photoRoles(ME, 1).isAvatarPicked), false);
PH.setRole(ME, 1, at("data:img:2"), "avatar");
eq("bỏ role 1 ảnh người thân", PH.setRole(ME, 1, at("data:img:1"), ""), true);
eq("còn 1 ảnh người thân", PH.getAllDetailed(ME, 1).filter((p) => p.role === "relative").length, 1);

// ── 4. Xóa ảnh giữ nguyên vai trò ────────────────────────────────────────
eq("xóa ảnh thường", PH.removeAt(ME, 1, at("data:img:1")), true);
eq("đại diện không đổi sau khi xóa", PH.get(ME, 1), "data:img:2");
eq("người thân không đổi sau khi xóa", PH.photoRoles(ME, 1).relative, "data:img:3");
eq("còn 2 ảnh", PH.getAll(ME, 1).length, 2);
eq("xóa luôn vai trò khi xóa hết ảnh", (PH.remove(ME, 1), PH.getAll(ME, 1)), []);
eq("hết ảnh thì avatar rỗng", PH.photoRoles(ME, 1).avatar, "");
eq("photoRoles khách không ảnh", PH.photoRoles(ME, 1), { total: 0, hasPhoto: false, avatar: "", avatarIndex: -1, isAvatarPicked: false, relative: "", relativeIndex: -1 });

// ── 5. boardItems ───────────────────────────────────────────────────────
const AP1 = { WARD_HO_KHAU_AP_NEW: "Ấp 1", WARD_HO_KHAU: "Xã A" };
const ROWS = [
  Object.assign({ so_hd: "HD01", Ten_khach_hang: "Nguyễn Văn A", sdt: "0905111222", Trang_thai_tim_nha: "Đã tới Ấp", rowIndex: 1 }, AP1),
  Object.assign({ so_hd: "HD02", Ten_khach_hang: "Trần Thị B", rowIndex: 2 }, AP1),
  Object.assign({ so_hd: "HD03", Ten_khach_hang: "Lê Văn C", Trang_thai_tim_nha: "Gặp khách hàng", rowIndex: 3 }, AP1),
  Object.assign({ so_hd: "HD04", Ten_khach_hang: "Phạm Nữ D", Trang_thai_tim_nha: "Có người biết", rowIndex: 4 }, AP1),
  Object.assign({ so_hd: "HD05", Ten_khach_hang: "Khách Tất Toán", Trang_thai_hd: "Đã tất toán", rowIndex: 5 }, AP1),
  Object.assign({ so_hd: "HD06", Ten_khach_hang: "Ở Ấp Khác", rowIndex: 6, WARD_HO_KHAU_AP_NEW: "Ấp 2", WARD_HO_KHAU: "Xã A" })
];
PH.addMany(ROWS[0], 1, ["data:a1", "data:a2"]);
PH.setRole(ROWS[0], 1, 1, "avatar");
PH.setRole(ROWS[0], 1, 1, "relative");
PH.addMany(ROWS[3], 4, ["data:d1"]);
let items = PH.boardItems(ROWS);
eq("loại khách đã tất toán", items.some((i) => i.name === "Khách Tất Toán"), false);
eq("bảng giữ đủ 5 khách còn lại", items.length, 5);
eq("chưa tìm ra nhà + đã có ảnh lên đầu", items[0].name, "Nguyễn Văn A");
eq("chưa có ảnh giữa, khách đã gặp xuống cuối", items.map((i) => i.name), ["Nguyễn Văn A", "Ở Ấp Khác", "Trần Thị B", "Phạm Nữ D", "Lê Văn C"]);
eq("ảnh hiện trên bảng = ảnh đại diện", items.filter((i) => i.name === "Nguyễn Văn A")[0].photo, "data:a2");
eq("recognize ảnh người thân", items.filter((i) => i.name === "Nguyễn Văn A")[0].relative, "data:a1");
eq("đếm số ảnh", items.filter((i) => i.name === "Trần Thị B")[0].photoCount, 0);
eq("trạng thái chưa tìm", items.filter((i) => i.name === "Trần Thị B")[0].status.key, "none");
eq("trạng thái đã gặp khách", items.filter((i) => i.name === "Lê Văn C")[0].status.found, true);
eq("ấp lấy từ F88Priority", items[0].ward.key, P.wardOf(ROWS[2]).key);
eq("SĐT để tìm kiếm", items.filter((i) => i.name === "Nguyễn Văn A")[0].phone, "0905111222");
eq("bảng rỗng khi chỉ có khách tất toán", PH.boardItems([ROWS[4]]), []);

// ── 6. Bảng vuốt từng khách ─────────────────────────────────────────────
function resetAskNodes() {
  Object.keys(sb.__nodes).forEach((key) => { if (key.indexOf("f88Ask") === 0) delete sb.__nodes[key]; });
}
function cardNode(id) { return { id: id, closest: () => null }; }
function chipNode(filterKey) { return { id: "", closest: () => ({ getAttribute: () => filterKey }) }; }
const stage = () => sb.__nodes.f88AskStage;

let opened = null;
noThrow("mở bảng", () => { opened = PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1 • Xã A" }); });
eq("bảng mở được", opened, true);
const board = sb.__nodes.f88AskBoard;
ok("mặc định hiện 1 khách/lượt kèm nút ‹ ›", /id="f88AskPrev"/.test(stage().innerHTML) && /id="f88AskNext"/.test(stage().innerHTML), stage().innerHTML.slice(0, 200));
ok("họ tên khách hiện phía trên ảnh", /Nguyễn Văn A/.test(stage().innerHTML));
ok("ảnh hiện ra là ảnh đại diện", /data:a2/.test(stage().innerHTML));
ok("có nút 🧑 Người thân", /id="f88AskRel"/.test(stage().innerHTML));
ok("nút 🧑 ghi số ảnh người thân", /🧑 Người thân 1/.test(stage().innerHTML), stage().innerHTML.slice(-260));
ok("khách chưa có ảnh được báo rõ", !/Chưa có ảnh – mở album để thêm/.test(stage().innerHTML));
ok("có nút đổi sang danh sách", /id="f88AskView"/.test(board.innerHTML));
ok("có dòng hướng dẫn vuốt", /Vuốt trái \/ phải/.test(board.innerHTML));
eq("đếm khách + vị trí 1/4", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 1/4");
board.dispatch("click", { target: cardNode("f88AskNext") });
eq("bấm › sang khách kế", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 2/4");
ok("khách thứ 2 là Trần Thị B", /Trần Thị B/.test(stage().innerHTML), stage().innerHTML.slice(0, 200));
ok("khách không ảnh hiện chữ chưa có ảnh", /Chưa có ảnh – mở album để thêm/.test(stage().innerHTML));
board.dispatch("click", { target: cardNode("f88AskPrev") });
eq("bấm ‹ quay lại khách 1", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 1/4");
sb.document.dispatchEvent({ type: "keydown", key: "ArrowRight" });
eq("phím → cũng sang khách", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 2/4");
stage().dispatch("touchstart", { touches: [{ clientX: 320, clientY: 260 }] });
stage().dispatch("touchend", { changedTouches: [{ clientX: 190, clientY: 268 }] });
eq("vuốt trái sang khách 3", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 3/4");
ok("khách 3 là Phạm Nữ D", /Phạm Nữ D/.test(stage().innerHTML));
stage().dispatch("touchstart", { touches: [{ clientX: 100, clientY: 260 }] });
stage().dispatch("touchend", { changedTouches: [{ clientX: 210, clientY: 250 }] });
eq("vuốt phải quay lại khách 2", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 2/4");
stage().dispatch("touchstart", { touches: [{ clientX: 300, clientY: 260 }] });
stage().dispatch("touchend", { changedTouches: [{ clientX: 280, clientY: 420 }] });
eq("vuốt dọc không làm nhảy khách", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 2/4");
stage().dispatch("mousedown", { clientX: 400, clientY: 200 });
stage().dispatch("mouseup", { clientX: 100, clientY: 205 });
eq("kéo chuột cũng sang khách", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 3/4");
board.dispatch("click", { target: cardNode("f88AskNext") });   // khách 4
board.dispatch("click", { target: cardNode("f88AskNext") });   // vòng về 1
eq("kéo hết danh sách thì vòng lại đầu", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 1/4");
board.dispatch("click", { target: chipNode("noPhoto") });
eq("chip 📷 Chưa có ảnh còn 2 khách", sb.__nodes.f88AskCount.textContent, "2 khách · 0 có ảnh · 1/2");
board.dispatch("click", { target: chipNode("relative") });
ok("chip 🧑 còn đúng khách có ảnh người thân", /Nguyễn Văn A/.test(stage().innerHTML), stage().innerHTML.slice(200, 520));
board.dispatch("click", { target: chipNode("all") });
const search = sb.__nodes.f88AskSearch;
search.value = "le van";
search.dispatch("input", { target: search });
eq("tìm không dấu vẫn ra khách", sb.__nodes.f88AskCount.textContent, "1 khách · 0 có ảnh · 1/1");
ok("kết quả tìm là Lê Văn C", /Lê Văn C/.test(stage().innerHTML));
search.value = "";
search.dispatch("input", { target: search });
eq("xóa tìm kiếm vẫn giữ khách đang xem", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 4/4");
board.dispatch("click", { target: cardNode("f88AskView") });
ok("đổi sang lưới vẫn có data-ask-at", /data-ask-at="0"/.test(stage().innerHTML), stage().innerHTML.slice(0, 160));
ok("lưới hiện cả 4 tên", /Lê Văn C/.test(stage().innerHTML) && /Trần Thị B/.test(stage().innerHTML));
eq("nhớ chế độ lưới", sb.__store.f88_ask_view_v1, "grid");
eq("lưới không có vị trí n/N", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh");
board.dispatch("click", { target: cardNode("f88AskView") });
eq("quay lại chế độ vuốt", sb.__store.f88_ask_view_v1, "swipe");
// bảng trống + mở nhiều lần
eq("bảng trống → không mở", PH.openAskBoard([ROWS[4]], {}), false);
resetAskNodes();
eq("mở 2 lần không dồn overlay", PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1" }), true);
// ── 6b. Mở đúng khách đang xem (anchor) ─────────────────────────────────
resetAskNodes();
PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1", anchor: ROWS[2] });
eq("mở kèm anchor nhảy thẳng tới khách đó", sb.__nodes.f88AskCount.textContent, "4 khách · 2 có ảnh · 4/4");
ok("hiện tên khách được anchor", /Lê Văn C/.test(stage().innerHTML));
resetAskNodes();
PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1" });
// ── 6c. Album đổi thì bảng vẽ lại ───────────────────────────────────────
sb.__nodes.f88AskCount.textContent = "";
PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1", anchor: ROWS[1] });
eq("khách B chưa có ảnh", /Trần Thị B/.test(stage().innerHTML) && !/data:b1/.test(stage().innerHTML), true);
PH.addMany(ROWS[1], 2, ["data:b1"]);
ok("thêm ảnh xong bảng hiện ảnh mới", /data:b1/.test(stage().innerHTML), stage().innerHTML.slice(200, 700));
ok("số khách có ảnh tăng lên 3", /3 có ảnh/.test(sb.__nodes.f88AskCount.textContent), sb.__nodes.f88AskCount.textContent);
// ── 6d. Bảng thông tin người thân ──────────────────────────────────────
ROWS[0].Nguoi_lien_he = "Nguyễn Thị Em";
ROWS[0].dalienhe_phone = "0905333444";
eq("đọc người liên hệ", PH.relativeInfo(ROWS[0], 1).name, "Nguyễn Thị Em");
eq("đọc SĐT người liên hệ", PH.relativeInfo(ROWS[0], 1).phone, "0905333444");
eq("ảnh người thân theo role", PH.relativeInfo(ROWS[0], 1).photos.map((p) => p.url), ["data:a1"]);
eq("ghi chú người thân rỗng ban đầu", PH.relativeInfo(ROWS[0], 1).note, "");
eq("lưu ghi chú", PH.setRelativeNote(ROWS[0], 1, "con gái, ở nhà buổi tối"), true);
eq("đọc lại ghi chú", PH.getRelativeNote(ROWS[0], 1), "con gái, ở nhà buổi tối");
eq("xóa ghi chú", (PH.setRelativeNote(ROWS[0], 1, ""), PH.getRelativeNote(ROWS[0], 1)), "");
PH.setRelativeNote(ROWS[0], 1, "con gái, ở nhà buổi tối");
let relOpen = null;
noThrow("mở bảng người thân", () => { relOpen = PH.openRelativePanel(PH.boardItems([ROWS[0]])[0]); });
eq("bảng người thân mở được", relOpen, true);
const relPanel = sb.__nodes.f88AskRelative;
ok("bảng ghi tên khách", /Nguyễn Văn A/.test(relPanel.innerHTML));
ok("bảng hiện người liên hệ", /Nguyễn Thị Em/.test(relPanel.innerHTML));
ok("bảng có nút gọi tel:", /href="tel:0905333444"/.test(relPanel.innerHTML), relPanel.innerHTML.slice(0, 400));
ok("bảng hiện ảnh đã check 🧑", /data-rel-at=/.test(relPanel.innerHTML) && /data:a1/.test(relPanel.innerHTML));
ok("bảng có ô ghi chú", /id="f88AskRelNote"/.test(relPanel.innerHTML));
ok("bảng có nút mở album", /id="f88AskRelAlbum"/.test(relPanel.innerHTML));
eq("ô ghi chú nạp nội dung cũ", sb.__nodes.f88AskRelNote.value, "con gái, ở nhà buổi tối");
ok("ô ghi chú nghe nhập liệu", (sb.__nodes.f88AskRelNote.__listeners.input || []).length === 1);
relPanel.dispatch("click", { target: { id: "f88AskRelClose", closest: () => null } });
ok("bấm ✕ đóng bảng người thân", !sb.__nodes.f88AskRelative);
// khách chưa có ảnh người thân vẫn mở được bảng để đi chọn
resetAskNodes();
PH.openAskBoard([ROWS[1]], { title: "Ấp 1" });
noThrow("mở bảng người thân cho khách chưa có ảnh", () => PH.openRelativePanel(PH.boardItems([ROWS[1]])[0]));
ok("chưa có ảnh thì chỉ dẫn cách chọn", /Chưa có ảnh nào được check/.test(sb.__nodes.f88AskRelative.innerHTML));
sb.__nodes.f88AskRelative.dispatch("click", { target: { id: "f88AskRelClose", closest: () => null } });
// Escape đóng bảng người thân trước, rồi mới đóng bảng ảnh
resetAskNodes();
PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1" });
PH.openRelativePanel(PH.boardItems([ROWS[0]])[0]);
sb.document.dispatchEvent({ type: "keydown", key: "Escape" });
ok("Escape đóng bảng người thân trước", !sb.__nodes.f88AskRelative && !!sb.__nodes.f88AskBoard);
sb.document.dispatchEvent({ type: "keydown", key: "Escape" });
ok("Escape lần nữa đóng bảng ảnh", !sb.__nodes.f88AskBoard);
delete sb.__store.f88_ask_view_v1;

// ── 7. Nút trên nhiệm vụ ────────────────────────────────────────────────
const mis = makeSandbox();
runFile(mis, "api.js");
noThrow("nạp mission.js", () => unwrapBody(mis, "mission.js"));
const MS = mis.window;
const apRows = ROWS.slice(0, 4).concat([ROWS[5]]);
MS.state.allData = apRows;
MS.state.selectedMonth = "122026";
MS.state.stops = [{ rowIndex: 1, name: "Nguyễn Văn A", customer: ROWS[0] }];
let boardArgs = null;
MS.F88Photos.openAskBoard = (rows, opts) => { boardArgs = { count: rows.length, title: opts && opts.title, period: opts && opts.period, pool: (opts && opts.pool || []).length, wardKey: opts && opts.wardKey }; return true; };
noThrow("mở bảng từ thẻ điểm dừng", () => MS.openMissionAskBoard(1));
eq("bảng nhiệm vụ gom đúng 4 khách cùng ấp", boardArgs.count, 4);
eq("bảng nhiệm vụ ghi tên ấp", boardArgs.title, "Ấp 1 • Xã A");
eq("nhiệm vụ gửi kỳ để danh sách ấp đúng kỳ", boardArgs.period, "122026");
eq("nhiệm vụ gửi cả dữ liệu kỳ để thêm khách", boardArgs.pool, 5);
ok("nhiệm vụ gửi khoá ấp", typeof boardArgs.wardKey === "string" && boardArgs.wardKey.length > 0, boardArgs.wardKey);
let fallbackCalls = 0;
MS.F88Photos.openAskBoard = () => { fallbackCalls += 1; return true; };
MS.state.allData = [];
noThrow("chưa tải dữ liệu tháng vẫn mở được", () => MS.openMissionAskBoard(1));
eq("bảng fallback chỉ có khách đang đứng", fallbackCalls, 1);
MS.F88Photos = { openModal: () => true };
const toasts = [];
MS.showToast = (m, t) => toasts.push([m, t]);
noThrow("api.js cũ không làm vỡ nút", () => MS.openMissionAskBoard(1));
ok("báo Ctrl+F5 khi api.js cũ", toasts.some((t) => /Ctrl\+F5/.test(t[0])), toasts);
const missionSrc = fs.readFileSync(path.join(__dirname, "mission.js"), "utf8");
ok("thẻ điểm dừng có nút 📷 Hỏi dân", /openMissionAskBoard\(' \+ rowIndex \+ '\)/.test(missionSrc), true);
ok("nút 📷 có trong hàng action gọn", /📷 Hỏi dân/.test(missionSrc), true);
ok("mission normalize ảnh kiểu mới", /function photoUrls\(items\)/.test(missionSrc), true);
// dữ liệu kiểu object cũ vẫn đọc ra chuỗi url
eq("photoUrls chịu được kiểu object", MS.photoUrls([{ u: "data:x", role: "avatar" }, "data:y", null]), ["data:x", "data:y"]);

// ── 8. Nút trên bản đồ ──────────────────────────────────────────────────
const mp = makeSandbox();
runFile(mp, "api.js");
noThrow("nạp map.js", () => runFile(mp, "map.js"));
const MM = mp.window;
MM.mapState.allData = apRows;
MM.mapState.filteredData = apRows.slice(0, 2);
MM.mapState.selectedMonth = "112026";
let mapBoard = null;
MM.F88Photos.openAskBoard = (rows, opts) => { mapBoard = { count: rows.length, title: opts && opts.title, period: opts && opts.period, pool: (opts && opts.pool || []).length, wardKey: opts && opts.wardKey }; return true; };
noThrow("mở bảng từ popup map", () => MM.openMapAskBoard(3));
eq("bảng map gom đủ khách ấp (kể cả ngoài 20 điểm hiện)", mapBoard.count, 4);
eq("bảng map ghi tên ấp", mapBoard.title, "Ấp 1 • Xã A");
eq("map gửi kỳ + pool + khoá ấp", [mapBoard.period, mapBoard.pool, mapBoard.wardKey], ["112026", 5, P.wardOf(ROWS[0]).key]);
const popupHtml = MM.buildCustomerPopupHtml(ROWS[0]);
ok("popup khách có nút 📷 Hỏi dân", /openMapAskBoard\(1\)/.test(popupHtml), popupHtml.slice(-260));
ok("popup nhóm cũng có nút 📷", /title="Ảnh cả ấp để hỏi dân" onclick="window\.openMapAskBoard/.test(fs.readFileSync(path.join(__dirname, "map.js"), "utf8")), true);
MM.F88Photos = { openModal: () => true };
const mapToasts = [];
MM.showToast = (m, t) => mapToasts.push([m, t]);
noThrow("map không vỡ khi api.js cũ", () => MM.openMapAskBoard(3));
ok("map báo Ctrl+F5", mapToasts.some((t) => /Ctrl\+F5/.test(t[0])), mapToasts);

// ── 9. Modal có nút chọn vai trò ────────────────────────────────────────
const apiSrc = fs.readFileSync(path.join(__dirname, "api.js"), "utf8");
ok("modal có nút ⭐ Ảnh đại diện", /data-role="avatar"/.test(apiSrc), true);
ok("modal có nút 🧑 Ảnh người thân", /data-role="relative"/.test(apiSrc), true);
ok("modal có nút bỏ chọn", /✕ Bỏ chọn/.test(apiSrc), true);
ok("modal có ô thêm ảnh", /id="f88PhotoAdd"/.test(apiSrc), true);
ok("thumb tô màu theo vai trò", /item\.role === 'avatar' \? '#fbbf24'/.test(apiSrc), true);
ok("hình cũ kiểu chuỗi vẫn đọc được", /function normalizePhoto\(raw\)/.test(apiSrc), true);
ok("modal luôn đọc .u của ảnh", /list\[idx\]\.u/.test(apiSrc), true);
ok("get() trả về url chuỗi", typeof PH.get({ so_hd: "HD01" }, 1) === "string" || PH.get(ME, 1).slice(0, 5) === "data:", PH.get(ME, 1));
const indexSrc = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");
ok("index vẫn lấy ảnh đầu = avatar", /const customerPhoto = customerPhotos\[0\]/.test(indexSrc), true);

// ── 10. matchPlace: gõ chữ cái không được lọc nhằm ấp ──────────────────
ok("export foldText", typeof P.foldText === "function");
ok("export matchPlace", typeof P.matchPlace === "function");
eq("query rỗng → khớp hết", P.matchPlace("", "Ấp 1"), true);
eq("ấp 1 khớp Ấp 1", P.matchPlace("ấp 1", "Ấp 1"), true);
eq("ấp 1 KHÔNG nhằm Ấp 11", P.matchPlace("ấp 1", "Ấp 11"), false);
eq("ấp 11 tìm ra Ấp 11", P.matchPlace("ấp 11", "Ấp 11"), true);
eq("số 4 không nhằm 40", P.matchPlace("4", "Ấp 40"), false);
eq("gõ không dấu", P.matchPlace("ap 4", "Ấp 4"), true);
eq("gõ sai dấu vẫn ra", P.matchPlace("dong thuan", "Ấp Đông Thuận"), true);
eq("chữ khớp đầu từ", P.matchPlace("thuan", "Ấp Thuận Hòa"), true);
eq("1 chữ không khớp bừa", P.matchPlace("t", "Ấp Tân Hưng"), false);
eq("tên ấp khác xã không dính", P.matchPlace("ấp 1 đông thuận", "Ấp 1", "Xã Bình Thuận"), false);
eq("gõ cả ấp + xã thì ra", P.matchPlace("ấp 1 đông thuận", "Ấp 1", "Xã Đông Thuận"), true);
eq("tìm theo xã riêng", P.matchPlace("xã đông thuận", ["Ấp 1", "Đông Hòa"], "Xã Đông Thuận"), true);
eq("đánh đố 'khu 3' vẫn ra Khu 3", P.matchPlace("khu 3", "Khu 3"), true);
eq("ấp 4a không nhận số 4", P.matchPlace("4", "Ấp 4A"), false);
eq("placeTokens bỏ từ loại", P.placeTokens("Ấp 4, Xã Đông Thuận"), ["4", "dong", "thuan"]);
eq("foldText giữ khoảng trắng", P.foldText("Đông   Thuận"), "dong thuan");

const apSrc = fs.readFileSync(path.join(__dirname, "ap.html"), "utf8");
ok("trang ấp dùng matchPlace thay vì includes", /matchPlace\(keyword, item\.ap, \[item\.xaphuong/.test(apSrc), true);
ok("trang ấp bỏ so sánh includes thô", !/searchText\.includes\(keyword\)/.test(apSrc), true);
ok("index có state apText", /apText: ''/.test(indexSrc), true);
ok("index lọc ấp bằng matchPlace", /window\.F88Priority\.matchPlace\(apText, apEntry\.label/.test(indexSrc), true);
ok("index giữ ấp khi tên xã trúng", /xaSelfMatch/.test(indexSrc), true);
ok("index bỏ xã không còn ấp nào", /if \(apText && placeMatch && !xaSelfMatch && !shownApEntries\.length\) return null;/.test(indexSrc), true);
ok("index có setApTextFilter", /function setApTextFilter\(value\)/.test(indexSrc) && /window\.setApTextFilter = setApTextFilter/.test(indexSrc), true);
ok("index tự mở ấp khi trúng 1 ấp", /function autoExpandApSelection\(entries\)/.test(indexSrc) && /autoExpandApSelection\(apEntries\)/.test(indexSrc), true);
ok("index tắt lọc ấp thì xóa từ khóa", /window\.appState\.apText = '';\s*const apTextBox/.test(indexSrc), true);
const indexHtmlSrc = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
ok("index.html có ô tìm ấp", /id="apTextFilter"/.test(indexHtmlSrc) && /setApTextFilter\(this\.value\)/.test(indexHtmlSrc), true);
ok("view danh sách khách của ấp có nút 📷 Ảnh cả ấp", /id="askApPhotosBtn"/.test(indexSrc) && /photos\.openAskBoard\(childEntry\.customers/.test(indexSrc), true);
ok("nút ấp báo Ctrl+F5 khi api.js cũ", /Ctrl\+F5 để nạp bảng ảnh hỏi dân/.test(indexSrc), true);
ok("api.js gỡ bảng vuốt cũ", /if \(typeof closeActiveAskBoard === 'function'\) closeActiveAskBoard\(\);/.test(apiSrc), true);
ok("api.js báo sự kiện khi sửa album", /function emitPhotosChange\(\)/.test(apiSrc), true);

// ── 11. Hồ sơ ấp (F88Ap) ────────────────────────────────────────────────
const AP = sb.window.F88Ap;
ok("export F88Ap", typeof AP === "object" && AP !== null);
sb.__store.f88_ap_list_cache_v1 = JSON.stringify({
  updatedAt: 1,
  apNew: [
    { rowIndex: 2, ap: "Ấp 1", xaphuong: "Xã A", tinhtp: "Cần Thơ", GPS: "10.03, 105.77", ten_cu: "Ấp 4",
      dac_diem: "ấp kinh doanh, khó tìm người",
      can_bo: "Trưởng ấp | Nguyễn Văn B | 0912345678 | 10.031234, 105.771234 | Có hợp tác\nCông an ấp | Lê Thị C | 0987654321 | | Không hợp tác",
      ghi_chu: "gửi xe ngoài chợ" },
    { rowIndex: 3, ap: "Ấp 11", xaphuong: "Xã A", tinhtp: "Cần Thơ", GPS: "" }
  ],
  apOld: [{ rowIndex: 2, ap: "Ấp 5", xaphuong: "Xã B", quanhuyen: "Huyện X", tinhtp: "Cần Thơ", GPS: "10.1, 105.8" }]
});
sb.__store.f88_ap_cache_v1 = JSON.stringify({
  updatedAt: 2,
  ap_new: [{ rowIndex: 2, ap: "Ấp 1", xaphuong: "Xã A", GPS: "9.9, 9.9", dac_diem: "ấp rộng" }],
  ap_old: []
});
const recs = AP.readRecords();
eq("gộp 2 cache ra 3 ấp", recs.length, 3);
const ap1 = recs.filter((r) => r.ap === "Ấp 1")[0];
eq("ưu tiên dữ liệu cache đầu, không đè GPS", ap1.gps, "10.03, 105.77");
eq("bù chỗ trống từ cache sau", recs.filter((r) => r.ap === "Ấp 5")[0].quanhuyen, "Huyện X");
eq("findAp theo tên", AP.findAp("Ấp 1", "Xã A").ten_cu, "Ấp 4");
eq("findAp theo khoá ấp chuẩn", AP.findAp("", "", P.wardOf(ROWS[0]).key).ap, "Ấp 1");
eq("findAp theo tên cũ", AP.findAp("Ấp 4", "Xã A").ap, "Ấp 1");
eq("ấp chưa có hồ sơ trong cache → null", AP.findAp("", "", P.wardOf(ROWS[5]).key), null);
eq("trùng tên ấp nhưng khác xã → null", AP.findAp("Ấp 1", "Xã B"), null);
eq("ấp ở tab trước sáp nhập vẫn tìm ra", AP.findAp("Ấp 5", "Xã B").xaphuong, "Xã B");
eq("không có ấp → null", AP.findAp("Ấp 99", "Xã Z"), null);
const cadreRows = AP.cadres(ap1.can_bo);
eq("đọc 2 cán bộ", cadreRows.length, 2);
eq("chức vụ + tên", [cadreRows[0].role, cadreRows[0].name], ["Trưởng ấp", "Nguyễn Văn B"]);
eq("SĐT cán bộ", cadreRows[0].phone, "0912345678");
eq("GPS nhà cán bộ", cadreRows[0].gps, "10.031234, 105.771234");
eq("hợp tác → yes", cadreRows[0].coopState, "yes");
eq("không hợp tác → no", cadreRows[1].coopState, "no");
eq("dòng thiếu GPS vẫn đọc được tên", cadreRows[1].name, "Lê Thị C");
const oneLine = AP.cadres("Anh Tư tổ trưởng 0905111222");
eq("dòng không có | vẫn tách được SĐT", [oneLine[0].phone, oneLine[0].role], ["0905111222", "Anh Tư tổ trưởng"]);
eq("dòng rỗng bị bỏ", AP.cadres("\n  \n"), []);
eq("đặc điểm tách danh sách", AP.dacDiemList(ap1.dac_diem), ["ấp kinh doanh", "khó tìm người"]);
eq("ấp kinh doanh → info", AP.dacDiemTone("ấp kinh doanh"), "info");
eq("khó tìm người → hard", AP.dacDiemTone("khó tìm người"), "hard");
eq("ấp rộng → hard", AP.dacDiemTone("ấp rộng"), "hard");
eq("buôn xong bỏ đi → hard", AP.dacDiemTone("buôn xong bỏ đi"), "hard");
eq("dễ kiếm nhà → good", AP.dacDiemTone("dễ kiếm nhà"), "good");
eq("chữ chứa 'de' không nhầm good", AP.dacDiemTone("đèo cao"), "info");
ok("chip đặc điểm tô màu", /⚠️ khó tìm người/.test(AP.dacDiemHtml(ap1.dac_diem)), AP.dacDiemHtml(ap1.dac_diem).slice(0, 200));
ok("hồ sơ cán bộ có nút gọi", /href="tel:0912345678"/.test(AP.cadresHtml(ap1)), AP.cadresHtml(ap1).slice(0, 260));
ok("cán bộ có 🧭 tới GPS nhà", /maps\/dir\/\?api=1&destination=10\.031234%2C105\.771234/.test(AP.cadresHtml(ap1)), AP.cadresHtml(ap1).slice(0, 300));
ok("cán bộ không hợp tác hiện ❌", /❌ Công an ấp/.test(AP.cadresHtml(ap1)), AP.cadresHtml(ap1).slice(260, 620));
AP.updateApLocal(ap1, { gps: "10.5, 105.5", GPS: "10.5, 105.5" });
const patchedNew = JSON.parse(sb.__store.f88_ap_list_cache_v1).apNew[0];
const patchedApPage = JSON.parse(sb.__store.f88_ap_cache_v1).ap_new[0];
eq("sửa GPS xong cập nhật cache nhiệm vụ", patchedNew.GPS, "10.5, 105.5");
eq("sửa GPS xong cập nhật cache trang ấp", patchedApPage.GPS, "10.5, 105.5");
eq("không ghi nhầm ấp khác", JSON.parse(sb.__store.f88_ap_list_cache_v1).apNew[1].GPS, "");
sb.__store.f88_ap_list_cache_v1 = JSON.stringify({
  updatedAt: 3,
  apNew: [{ rowIndex: 2, ap: "Ấp 1", xaphuong: "Xã A", tinhtp: "Cần Thơ", GPS: "10.03, 105.77", ten_cu: "Ấp 4",
    dac_diem: "ấp kinh doanh, khó tìm người", can_bo: "Trưởng ấp | Nguyễn Văn B | 0912345678 | 10.031234, 105.771234 | Có hợp tác", ghi_chu: "gửi xe ngoài chợ" }],
  apOld: []
});
delete sb.__store.f88_ap_cache_v1;

// ── 12. Bảng ấp: hồ sơ, GPS, thêm/ẩn khách (chỉ trên máy) ───────────────
const boardNode = () => sb.__nodes.f88AskBoard;
const boardCalls = [];
const realPost = sb.window.F88_API.post;
sb.window.F88_API.post = (action, body) => { boardCalls.push(action); return Promise.resolve({ success: true }); };
resetAskNodes();
noThrow("mở bảng kèm ấp + kỳ", () => PH.openAskBoard(ROWS.slice(0, 4), {
  title: "Ấp 1 • Xã A", ap: "Ấp 1", period: "122026", pool: ROWS.slice(0, 4).concat([ROWS[5]])
}));
ok("bảng có nút 🧾 hồ sơ ấp", /id="f88AskApBtn"/.test(boardNode().innerHTML));
ok("bảng có nút 📍 GPS ấp", /id="f88AskGpsBtn"/.test(boardNode().innerHTML));
ok("bảng có nút ➕ thêm khách", /id="f88AskAddBtn"/.test(boardNode().innerHTML));
ok("bảng có nút 📋 danh sách ấp", /id="f88AskRosterBtn"/.test(boardNode().innerHTML));
eq("nút đổi kiểu xem không bị trùng id", (boardNode().innerHTML.match(/id="f88AskView"/g) || []).length, 1);
eq("nút hồ sơ nhận diện được ấp", sb.__nodes.f88AskApBtn.textContent, "🧾 Hồ sơ ấp");
eq("ấp đã có GPS → nút 📍 ✓", sb.__nodes.f88AskGpsBtn.textContent, "📍 GPS ấp ✓");
ok("thẻ khách có nút ➖ ẩn", /id="f88AskHide"/.test(stage().innerHTML), stage().innerHTML.slice(-260));
boardNode().dispatch("click", { target: { id: "f88AskApBtn", closest: () => null } });
const infoPanel = sb.__nodes.f88ApInfo;
ok("bấm 🧾 mở hồ sơ ấp", !!infoPanel);
ok("hồ sơ ghi ấp trước sáp nhập", /Trước sáp nhập: Ấp 4/.test(infoPanel.innerHTML), infoPanel.innerHTML.slice(0, 300));
ok("hồ sơ hiện đặc điểm", /ấp kinh doanh/.test(infoPanel.innerHTML));
ok("hồ sơ hiện cán bộ + SĐT", /href="tel:0912345678"/.test(infoPanel.innerHTML));
ok("hồ sơ hiện ghi chú ấp", /gửi xe ngoài chợ/.test(infoPanel.innerHTML));
ok("hồ sơ có nút lưu GPS", /id="f88ApInfoGps"/.test(infoPanel.innerHTML));
ok("hồ sơ dẫn ra trang Ấp để sửa", /href="ap\.html"/.test(infoPanel.innerHTML));
infoPanel.dispatch("click", { target: { id: "f88ApInfoClose", closest: () => null } });
ok("bấm ✕ đóng hồ sơ ấp", !sb.__nodes.f88ApInfo);
// thêm khách khác ấp bằng cách gõ tên
boardNode().dispatch("click", { target: { id: "f88AskAddBtn", closest: () => null } });
const addPanel = sb.__nodes.f88AskAdd;
ok("bấm ➕ mở ô tìm khách trong kỳ", !!addPanel && /id="f88AskAddSearch"/.test(addPanel.innerHTML));
const addSearch = sb.__nodes.f88AskAddSearch;
const countRe = (n, at) => new RegExp("^" + n + " khách · \\d+ có ảnh · " + at + "/" + n + "$");
addSearch.value = "o ap khac";
addSearch.dispatch("input", { target: addSearch });
ok("gõ không dấu vẫn ra khách ấp khác", /f88AskAddPick_0/.test(sb.__nodes.f88AskAddList.innerHTML) && /Ở Ấp Khác/.test(sb.__nodes.f88AskAddList.innerHTML), sb.__nodes.f88AskAddList.innerHTML.slice(0, 300));
ok("kết quả ghi ấp của khách", /Ấp 2 • Xã A/.test(sb.__nodes.f88AskAddList.innerHTML), sb.__nodes.f88AskAddList.innerHTML.slice(0, 300));
ok("kết quả hiện đủ tên khách", /1 khách khớp/.test(sb.__nodes.f88AskAddList.innerHTML) || /f88AskAddPick_0/.test(sb.__nodes.f88AskAddList.innerHTML));
addPanel.dispatch("click", { target: { id: "f88AskAddPick_0", closest: () => null } });
ok("thêm khách → bảng có 5", countRe(5, 1).test(sb.__nodes.f88AskCount.textContent), sb.__nodes.f88AskCount.textContent);
const slotKey = Object.keys(JSON.parse(sb.__store.f88_ask_roster_v1))[0];
eq("danh sách ấp nhớ theo kỳ + ấp", slotKey, "122026@" + P.wardOf(ROWS[0]).key);
eq("khách thêm tay lưu đúng danh tính", JSON.parse(sb.__store.f88_ask_roster_v1)[slotKey].added.map((e) => e.k), ["hd06"]);
ok("thêm xong khách biến khỏi danh sách tìm", !/f88AskAddPick_0/.test(sb.__nodes.f88AskAddList.innerHTML), sb.__nodes.f88AskAddList.innerHTML.slice(0, 200));
addPanel.dispatch("click", { target: { id: "f88AskAddClose", closest: () => null } });
ok("bấm ✕ đóng ô tìm khách", !sb.__nodes.f88AskAdd);
boardNode().dispatch("click", { target: { id: "f88AskView", closest: () => null } });   // sang lưới để thấy khách thêm
ok("lưới hiện khách mới thêm", /Ở Ấp Khác/.test(stage().innerHTML), stage().innerHTML.slice(0, 400));
ok("khách thêm tay có dấu ➕", /➕<\/span>/.test(stage().innerHTML), stage().innerHTML.slice(0, 400));
boardNode().dispatch("click", { target: { id: "f88AskView", closest: () => null } });   // về vuốt
// ẩn khách đang xem rồi hiện lại
const nameShown = (stage().innerHTML.match(/id="f88AskName"[^>]*>([^<]+)</) || [])[1] || "";
boardNode().dispatch("click", { target: { id: "f88AskHide", closest: () => null } });
ok("ẩn khách giảm còn 4", countRe(4, 1).test(sb.__nodes.f88AskCount.textContent), sb.__nodes.f88AskCount.textContent);
const rosterAfterHide = JSON.parse(sb.__store.f88_ask_roster_v1)[slotKey];
eq("lưu 1 khách bị ẩn", rosterAfterHide.hidden.length, 1);
ok("khách bị ẩn ghi cả tên", !!rosterAfterHide.hidden[0].n && rosterAfterHide.hidden[0].n === nameShown, [rosterAfterHide.hidden[0].n, nameShown]);
eq("ẩn/thêm khách không gọi backend", boardCalls, []);
ok("ẩn xong có nhắc mở 📋", /Ấp trên máy/.test(sb.__nodes.f88AskNote.textContent), sb.__nodes.f88AskNote.textContent);
boardNode().dispatch("click", { target: { id: "f88AskRosterBtn", closest: () => null } });
const rosterPanel = sb.__nodes.f88AskRoster;
const rosterBody = () => sb.__nodes.f88AskRosterBody.innerHTML;
ok("bấm 📋 mở danh sách ấp", !!rosterPanel && /f88AskRosterBody/.test(rosterPanel.innerHTML), rosterPanel ? rosterPanel.innerHTML.slice(0, 400) : null);
ok("danh sách ấp ghi khách đang ẩn", /KHÁCH ĐANG ẨN · 1/.test(rosterBody()), rosterBody().slice(0, 400));
ok("danh sách ấp ghi khách thêm tay", /KHÁCH THÊM VÀO ẤP · 1/.test(rosterBody()), rosterBody().slice(0, 400));
ok("có nút hiện lại từng khách", /f88AskRosterShow_0/.test(rosterBody()), rosterBody().slice(0, 400));
ok("có nút hiện tất cả", /f88AskRosterShowAll/.test(rosterBody()));
rosterPanel.dispatch("click", { target: { id: "f88AskRosterShowAll", closest: () => null } });
ok("hiện lại đủ 5 khách", /^5 khách · \d+ có ảnh · \d+\/5$/.test(sb.__nodes.f88AskCount.textContent), sb.__nodes.f88AskCount.textContent);
eq("danh sách ẩn rỗng sau khi hiện hết", JSON.parse(sb.__store.f88_ask_roster_v1)[slotKey].hidden.length, 0);
rosterPanel.dispatch("click", { target: { id: "f88AskRosterDel_0", closest: () => null } });
ok("bỏ khách thêm tay khỏi bảng", /^4 khách · \d+ có ảnh · \d+\/4$/.test(sb.__nodes.f88AskCount.textContent), sb.__nodes.f88AskCount.textContent);
rosterPanel.dispatch("click", { target: { id: "f88AskRosterClose", closest: () => null } });
ok("bấm ✕ đóng danh sách ấp", !sb.__nodes.f88AskRoster);
//Escape đóng bảng con trước, đóng bảng ảnh sau
boardNode().dispatch("click", { target: { id: "f88AskApBtn", closest: () => null } });
sb.document.dispatchEvent({ type: "keydown", key: "Escape" });
ok("Escape đóng hồ sơ ấp trước", !sb.__nodes.f88ApInfo && !!boardNode());
sb.document.dispatchEvent({ type: "keydown", key: "Escape" });
ok("Escape nữa đóng bảng ảnh", !boardNode());
delete sb.__store.f88_ask_roster_v1;

// ── 13. Lưu GPS ấp ngay trong bảng ─────────────────────────────────────
const posts = [];
sb.window.F88_API.post = (action, body) => { posts.push([action, body]); return Promise.resolve({ success: true }); };
resetAskNodes();
PH.openAskBoard(ROWS.slice(0, 4), { title: "Ấp 1 • Xã A", ap: "Ấp 1", period: "122026", pool: ROWS });
sb.__nodes.f88AskGpsBtn.textContent = "";
boardNode().dispatch("click", { target: { id: "f88AskGpsBtn", closest: () => null } });
ok("bấm 📍 mở bảng GPS ấp", !!sb.__nodes.f88ApGps);
ok("ô GPS nạp tọa độ cũ", /id="f88ApGpsInput"[^>]*value="10\.03, 105\.77"/.test(sb.__nodes.f88ApGps.innerHTML), sb.__nodes.f88ApGps.innerHTML.slice(0, 400));
ok("bảng GPS có nút lấy vị trí hiện tại", /id="f88ApGpsHere"/.test(sb.__nodes.f88ApGps.innerHTML));
sb.__nodes.f88ApGpsInput.value = "10.123456,105.654321";
sb.__nodes.f88ApGpsSave.dispatch("click", { target: sb.__nodes.f88ApGpsSave });
eq("gọi updateApGps đúng dòng", posts.map((p) => p[0]), ["updateApGps"]);
eq("payload GPS ấp", [posts[0][1].tabName, posts[0][1].rowIndex], ["ap_new", 2]);
const finish = () => {
  eq("GPS gửi dạng chuẩn", posts[0][1].gps, "10.123456, 105.654321");
  ok("lưu xong báo đã lưu", /Đã lưu GPS ấp/.test(sb.__nodes.f88ApGpsNote.textContent), sb.__nodes.f88ApGpsNote.textContent);
  eq("cache ấp trên máy đổi theo", JSON.parse(sb.__store.f88_ap_list_cache_v1).apNew[0].GPS, "10.123456, 105.654321");
  eq("nút 📍 đổi thành ✓", sb.__nodes.f88AskGpsBtn.textContent, "📍 GPS ấp ✓");
  ok("mở lại hồ sơ ấp thấy GPS mới", /10\.123456, 105\.654321/.test(sb.__nodes.f88ApInfo.innerHTML), sb.__nodes.f88ApInfo.innerHTML.slice(0, 400));
  // ── 14. Nối dây trong nguồn ──────────────────────────────────────────
  const mapSrc = fs.readFileSync(path.join(__dirname, "map.js"), "utf8");
  const gsSrc = fs.readFileSync(path.join(__dirname, "AppScript_F88.gs"), "utf8");
  ok("gs khai báo cột hồ sơ ấp", /var AP_PROFILE_HEADERS = \['ten_cu', 'dac_diem', 'can_bo', 'ghi_chu'\];/.test(gsSrc), true);
  ok("gs tạo sẵn cột hồ sơ ấp", /AP_PROFILE_HEADERS\.length\)\.setValues/.test(gsSrc) && /AP_PROFILE_HEADERS\.forEach/.test(gsSrc), true);
  ok("gs chặn xoá cột hồ sơ ấp", /Cột hồ sơ ấp — app đọc/.test(gsSrc), true);
  ok("gs trả hồ sơ ấp cho app", /apProfileValues\(row\)/.test(gsSrc) && /AP_PROFILE_HEADERS\.forEach\(function \(name\) \{ out\[name\] = profile/.test(gsSrc), true);
  ok("form sửa ấp có ô ấp cũ", /key: 'ten_cu'/.test(apSrc) && /Ấp trước sáp nhập/.test(apSrc), true);
  ok("form sửa ấp có đặc điểm + cán bộ + ghi chú", /key: 'dac_diem'/.test(apSrc) && /key: 'can_bo'/.test(apSrc) && /key: 'ghi_chu'/.test(apSrc), true);
  ok("form ấp dùng textarea cho ô dài", /field\.type === 'area'/.test(apSrc) && /<textarea class="form-control"/.test(apSrc), true);
  ok("form ấp có nút chọn nhanh đặc điểm", /appendApDacDiemTag/.test(apSrc) && /AP_DAC_DIEM_PRESETS/.test(apSrc), true);
  ok("form ấp có nút thêm cán bộ", /appendApCadreLine/.test(apSrc), true);
  ok("thẻ ấp + popup ấp hiện hồ sơ", (apSrc.match(/apProfileCardHtml\(item\)/g) || []).length >= 2, true);
  ok("tìm ấp tính cả tên cũ", /item\.xaphuong, item\.quanhuyen, item\.tinhtp, item\.ten_cu/.test(apSrc), true);
  ok("api.js đọc 2 cache ấp", /AP_CACHE_KEYS = \['f88_ap_list_cache_v1', 'f88_ap_cache_v1'\]/.test(apiSrc), true);
  ok("index gửi kỳ + pool cho bảng ảnh", /period: window\.appState\.selectedMonth/.test(indexSrc) && /pool: window\.appState\.allData/.test(indexSrc), true);
  ok("mission gửi kỳ + pool", /period: state\.selectedMonth/.test(missionSrc) && /pool: pool/.test(missionSrc), true);
  ok("map gửi kỳ + pool", /period: window\.mapState\.selectedMonth/.test(mapSrc) && /pool: pool/.test(mapSrc), true);
  ok("bảng ảnh không ghi sheet khi ẩn/thêm", !/updateApRecord|updateCustomer/.test(apiSrc.slice(apiSrc.indexOf("function openAskBoard"))), true);
  console.log("\n" + pass + " passed, " + fail + " failed (bảng ảnh hỏi dân)");
  process.exit(fail ? 1 : 0);
};
setTimeout(finish, 40);
