/* ============================================================
   WeCare — app shell · sidebar · notifications · toast · router
   ============================================================ */

let notifOpen = false;
let sidebarCollapsed = localStorage.getItem("wc_sidebar") === "1";

/* ---------- shared helpers ---------- */
function money(v) { return v == null ? "—" : "$" + Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function statusPill(status, sm) {
  const s = STATUS[status];
  return `<span class="pill ${s.cls}${sm ? " sm" : ""}"><span class="pdot"></span>${s.label}</span>`;
}

/* ============================================================
   SHELL
   ============================================================ */
function renderShell() {
  const needsAttn = ORDERS.filter(needsAttention).length;
  return `
  <div class="app${sidebarCollapsed ? " sidebar-collapsed" : ""}" id="app">
    <aside class="sidebar">
      <div class="brand">
        <span class="mark">${icon("heart")}</span>
        <span class="name">We<b>Care</b></span>
        <button class="rail-toggle" onclick="toggleSidebar()" title="Collapse sidebar" aria-label="Collapse sidebar">${icon("collapse")}</button>
      </div>
      <nav class="nav">
        <div class="nav-label">Workspace</div>
        <a class="nav-item active" href="#/" title="Orders">${icon("inbox")} <span class="nav-tx">Orders</span> <span class="count">${needsAttn}</span></a>
        <a class="nav-item" href="#/" title="Patients" onclick="toast('Patients directory is out of scope for this prototype','warn');return false;">${icon("users")} <span class="nav-tx">Patients</span></a>
        <a class="nav-item" href="#/" title="Products" onclick="toast('Product catalog is out of scope for this prototype','warn');return false;">${icon("box")} <span class="nav-tx">Products</span></a>
        <a class="nav-item" href="#/" title="Fee schedules" onclick="toast('Fee schedules are out of scope for this prototype','warn');return false;">${icon("table")} <span class="nav-tx">Fee schedules</span></a>
        <a class="nav-item" href="#/" title="Documents" onclick="toast('Documents library is out of scope for this prototype','warn');return false;">${icon("file")} <span class="nav-tx">Documents</span></a>
        <div class="nav-label">Agent</div>
        <a class="nav-item" href="#/" title="Automations" onclick="toast('Agent settings are out of scope for this prototype','warn');return false;">${icon("sparkle")} <span class="nav-tx">Automations</span></a>
        <a class="nav-item" href="#/" title="Settings" onclick="toast('Settings are out of scope for this prototype','warn');return false;">${icon("settings")} <span class="nav-tx">Settings</span></a>
      </nav>
      <div class="sidebar-foot">
        <span class="avatar">AR</span>
        <span class="who"><b>Alex Rivera</b><br><span>Operations manager</span></span>
      </div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="rail-show" onclick="toggleSidebar()" title="Expand sidebar" aria-label="Expand sidebar">${icon("expand")}</button>
        <div class="search">
          ${icon("search")}
          <input placeholder="Search orders, patients, HCPCS codes…" />
          <span class="kbd">⌘K</span>
        </div>
        <div class="topbar-right">
          <div class="notif-wrap">
            <button class="icon-btn" onclick="toggleNotif(event)" aria-label="Notifications">
              ${icon("bell")}<span class="dot"></span>
            </button>
            <div id="notifPanel"></div>
          </div>
          <span class="avatar" title="Alex Rivera">AR</span>
        </div>
      </header>
      <main id="view"></main>
    </div>
  </div>
  <div class="toast-wrap" id="toastWrap"></div>`;
}

function toggleSidebar() {
  sidebarCollapsed = !sidebarCollapsed;
  localStorage.setItem("wc_sidebar", sidebarCollapsed ? "1" : "0");
  const app = document.getElementById("app");
  if (app) app.classList.toggle("sidebar-collapsed", sidebarCollapsed);
}

/* ============================================================
   NOTIFICATIONS — action-required only
   ============================================================ */
function toggleNotif(e) { e.stopPropagation(); notifOpen = !notifOpen; renderNotif(); }
function renderNotif() {
  const el = document.getElementById("notifPanel");
  if (!el) return;
  if (!notifOpen) { el.innerHTML = ""; return; }
  const items = buildNotifications();
  const body = items.length ? items.map(n => `
    <div class="notif ${n.kind === "confirm" ? "info" : "action"}" onclick="go('${n.order}')">
      <span class="nicon">${icon(n.kind === "approval" ? "gavel" : n.kind === "confirm" ? "sparkle" : "alert")}</span>
      <div class="ntext">${n.text}<div class="chip-mini">${n.chip}</div><div class="nt-time">${n.time}</div></div>
    </div>`).join("") : `<div class="notif-empty">${icon("check")} You're all caught up — nothing needs action.</div>`;
  el.innerHTML = `
    <div class="notif-panel" onclick="event.stopPropagation()">
      <div class="notif-head"><h4>Action required</h4><span class="notif-count">${items.length}</span></div>
      ${body}
    </div>`;
}
document.addEventListener("click", () => { if (notifOpen) { notifOpen = false; renderNotif(); } if (newMenuOpen) closeNewMenu(); if (typeof sortMenuOpen !== "undefined" && sortMenuOpen) closeSortMenu(); });

/* ============================================================
   GENERIC MODAL
   ============================================================ */
function openModal(html) {
  let l = document.getElementById("modalLayer");
  if (!l) { l = document.createElement("div"); l.id = "modalLayer"; document.body.appendChild(l); }
  l.innerHTML = `<div class="modal-overlay" onclick="closeModal()"><div class="modal" onclick="event.stopPropagation()">${html}</div></div>`;
}
function closeModal() { const l = document.getElementById("modalLayer"); if (l) l.innerHTML = ""; }

/* ============================================================
   TOAST
   ============================================================ */
function toast(msg, type) {
  const wrap = document.getElementById("toastWrap");
  if (!wrap) return;
  const t = document.createElement("div");
  t.className = "toast" + (type === "warn" ? " warn" : "");
  t.innerHTML = `<span class="ti">${icon(type === "warn" ? "alert" : "check")}</span>${msg}`;
  wrap.appendChild(t);
  setTimeout(() => { t.style.transition = "opacity .3s, transform .3s"; t.style.opacity = "0"; t.style.transform = "translateY(10px)"; setTimeout(() => t.remove(), 300); }, 2600);
}

/* ============================================================
   ROUTER
   ============================================================ */
function go(id) { location.hash = "#/order/" + id; }
function route() {
  const view = document.getElementById("view");
  if (!view) return;
  notifOpen = false; renderNotif();
  const h = location.hash;
  if (h.startsWith("#/order/")) {
    const id = h.replace("#/order/", "");
    view.innerHTML = renderDetail(id);
    window.scrollTo(0, 0);
  } else {
    /* leaving any edit session when returning to the list */
    if (editMode) { editMode = false; editDraft = null; isNewOrder = false; }
    view.innerHTML = renderDashboard();
  }
}
window.addEventListener("hashchange", route);
window.addEventListener("DOMContentLoaded", () => {
  document.getElementById("root").innerHTML = renderShell();
  renderNotif();
  route();
});
