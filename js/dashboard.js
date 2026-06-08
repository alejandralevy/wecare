/* ============================================================
   WeCare — Orders dashboard (table + filters + new-order menu)
   ============================================================ */

let activeFilter = "all";
let searchQuery = "";
let sortMode = "newest";
let newMenuOpen = false;
let sortMenuOpen = false;

function waitingIconName(kind) {
  return kind === "action" ? "alert" : kind === "ext" ? "shield" : kind === "deliver" ? "truck" : "clock";
}

/* ---- New-order dropdown ---- */
function toggleNewMenu(e) {
  if (e) e.stopPropagation();
  newMenuOpen = !newMenuOpen;
  const m = document.getElementById("newMenu");
  if (m) m.classList.toggle("open", newMenuOpen);
}
function closeNewMenu() {
  newMenuOpen = false;
  const m = document.getElementById("newMenu");
  if (m) m.classList.remove("open");
}

function renderDashboard() {
  const cards = PRIMARY.map(k => {
    const f = FILTERS[k];
    const count = filterCount(k);
    const isNew = k === "new";
    return `
    <button class="scard tone-${f.tone} ${activeFilter === k ? "active" : ""}" onclick="setFilter('${k}')">
      <span class="sc-ic">${icon(f.icon)}</span>
      <span class="sc-body">
        <span class="sc-num">${count}</span>
        <span class="sc-label">${f.label}</span>
      </span>
      ${count > 0 && (k === "attention" || k === "approval") ? `<span class="sc-flag">action</span>` : ""}
      ${isNew && count > 0 ? `<span class="sc-flag teal">to confirm</span>` : ""}
    </button>`;
  }).join("");

  const chips = SECONDARY.map(k => {
    const f = FILTERS[k];
    return `<button class="chip tone-${f.tone} ${activeFilter === k ? "active" : ""}" onclick="setFilter('${k}')">${f.label}<span class="chip-n">${filterCount(k)}</span></button>`;
  }).join("");

  const f = FILTERS[activeFilter] || FILTERS.all;
  const rows = currentRows();

  return `
  <div class="page">
    <div class="page-head">
      <div class="ph-left">
        <h1>Orders</h1>
        <p class="sub">Manage your orders — agent-created and manual, all in one place.</p>
      </div>
      <div class="ph-actions">
        <button class="btn" onclick="toast('Export is out of scope for this prototype','warn')">${icon("download")} Export</button>
        <div class="new-wrap">
          <button class="btn primary" onclick="toggleNewMenu(event)">${icon("plus")} New order ${icon("caret")}</button>
          <div class="new-menu" id="newMenu" onclick="event.stopPropagation()">
            <button class="nm-item" onclick="startManualOrder()">
              <span class="nm-ic">${icon("edit")}</span>
              <span class="nm-tx"><b>Manual</b><span>Open a blank order and fill it in</span></span>
            </button>
            <button class="nm-item" onclick="startUploadOrder()">
              <span class="nm-ic">${icon("upload")}</span>
              <span class="nm-tx"><b>File upload</b><span>Drop a document — the agent extracts it</span></span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="scards">${cards}</div>
    <div class="chiprow">${chips}</div>

    <div class="search-bar">
      ${icon("search")}
      <input id="tableSearch" autocomplete="off" placeholder="Search by patient, order number or item…" value="${searchQuery.replace(/"/g, "&quot;")}" oninput="onSearch(this.value)">
      <button class="sb-clear" id="sbClear" style="${searchQuery ? "" : "display:none"}" onclick="clearSearch()">${icon("x")}</button>
    </div>

    <div class="tablecard">
      <div class="table-head">
        <div class="th-title">${f.label} <span class="badge" id="rowCount">${rows.length}</span></div>
        <div class="sort-wrap">
          <button class="sort-btn" onclick="toggleSortMenu(event)">${icon("sort")} <span>Sort: <b id="sortLabel">${SORT_MODES[sortMode].label}</b></span> ${icon("caret")}</button>
          <div class="sort-menu" id="sortMenu" onclick="event.stopPropagation()">
            ${Object.keys(SORT_MODES).map(k => `<button class="sort-opt ${sortMode === k ? "sel" : ""}" onclick="setSort('${k}')">${SORT_MODES[k].label}${sortMode === k ? icon("check") : ""}</button>`).join("")}
          </div>
        </div>
      </div>
      <table class="orders">
        <thead>
          <tr>
            <th style="width:15%;">Order</th>
            <th style="width:13%;">Received</th>
            <th style="width:21%;">Status</th>
            <th style="width:21%;">Patient</th>
            <th style="width:24%;">Items</th>
            <th style="width:6%;"></th>
          </tr>
        </thead>
        <tbody id="ordersBody">${rows.length ? rows.map(orderRow).join("") : emptyRow()}</tbody>
      </table>
    </div>
  </div>`;
}

function currentRows() {
  const f = FILTERS[activeFilter] || FILTERS.all;
  let rows = ORDERS.filter(f.match);
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    rows = rows.filter(o => {
      const hay = [o.id, o.patient.name || "", o.patient.payer || "", o.items[0].name, o.items[0].hcpcs].join(" ").toLowerCase();
      return hay.includes(q);
    });
  }
  return sortOrdersBy(rows, sortMode);
}
function emptyRow() {
  return `<tr><td colspan="6"><div class="empty">${icon("search")}<div>No orders match — try a different filter or search.</div></div></td></tr>`;
}
function refreshRows() {
  const rows = currentRows();
  const tb = document.getElementById("ordersBody");
  if (tb) tb.innerHTML = rows.length ? rows.map(orderRow).join("") : emptyRow();
  const rc = document.getElementById("rowCount"); if (rc) rc.textContent = rows.length;
}
function onSearch(v) {
  searchQuery = v;
  const clr = document.getElementById("sbClear"); if (clr) clr.style.display = v ? "" : "none";
  refreshRows();
}
function clearSearch() {
  searchQuery = "";
  const inp = document.getElementById("tableSearch"); if (inp) { inp.value = ""; inp.focus(); }
  const clr = document.getElementById("sbClear"); if (clr) clr.style.display = "none";
  refreshRows();
}

function orderRow(o) {
  const grp = statusGroup(o);
  const rowCls = grp === "attention" ? "row-attention" : grp === "external" ? "row-external" : grp === "done" ? "row-done" : "row-flowing";
  const it = o.items[0];
  const totalUnits = o.items.reduce((s, x) => s + (x.qty || 1), 0);
  let itemLabel;
  if (o.items.length > 1) {
    itemLabel = `<span class="item-main">${it.name}</span><span class="item-more">+${o.items.length - 1} more · ${totalUnits} units total</span>`;
  } else {
    itemLabel = `<span class="item-main">${it.name}${it.qty > 1 ? ` <span class="qty">×${it.qty}</span>` : ""}</span><span class="item-sub">HCPCS ${it.hcpcs}</span>`;
  }

  /* status cell: pill on top, waiting underneath */
  const w = waitingFor(o);
  let waitLine = "";
  if (w) {
    const wcls = w.kind === "action" ? "w-action" : w.kind === "ext" ? "w-ext" : w.kind === "deliver" ? "w-deliver" : "w-flow";
    waitLine = `<span class="wait-under ${wcls}">${icon(waitingIconName(w.kind))} ${w.label}</span>`;
  } else {
    waitLine = `<span class="wait-under w-none">No action needed</span>`;
  }

  const patient = o.patient.name
    ? `<span class="cell-patient">${o.patient.name}<span class="payer">${o.patient.payer}</span></span>`
    : `<span class="cell-patient">Unknown patient<span class="payer unknown">Awaiting therapist reply</span></span>`;

  return `
  <tr class="${rowCls}${o.unseen ? " row-unseen" : ""}" onclick="go('${o.id}')">
    <td><span class="ord-id">${o.unseen ? `<span class="unseen-dot" title="New — not opened yet"></span>` : ""}${o.id}</span></td>
    <td><span class="cell-received">${o.received ? o.received.label : "—"}</span></td>
    <td><div class="status-cell"><div class="pill-row">${statusPill(o.status)}${o.aiCreated && o.status === "created" ? `<span class="ai-tag" title="Created by the agent">${icon("sparkle")} AI</span>` : ""}</div>${waitLine}</div></td>
    <td>${patient}</td>
    <td class="cell-item">${itemLabel}</td>
    <td class="chevcell">${icon("chevron")}</td>
  </tr>`;
}

function setFilter(key) {
  activeFilter = key;
  document.getElementById("view").innerHTML = renderDashboard();
}

/* ---- Sort dropdown ---- */
function toggleSortMenu(e) {
  if (e) e.stopPropagation();
  sortMenuOpen = !sortMenuOpen;
  const m = document.getElementById("sortMenu");
  if (m) m.classList.toggle("open", sortMenuOpen);
}
function closeSortMenu() {
  sortMenuOpen = false;
  const m = document.getElementById("sortMenu");
  if (m) m.classList.remove("open");
}
function setSort(mode) {
  sortMode = mode;
  closeSortMenu();
  const lbl = document.getElementById("sortLabel"); if (lbl) lbl.textContent = SORT_MODES[mode].label;
  document.querySelectorAll("#sortMenu .sort-opt").forEach(b => b.classList.remove("sel"));
  refreshRows();
  document.getElementById("view").innerHTML = renderDashboard();
}
