/* ============================================================
   WeCare — Order Detail (read + inline edit) · the single place
   to create, view and edit an order.
   ============================================================ */

let editMode = false;
let editDraft = null;     // working copy when editing / creating
let isNewOrder = false;
let addingProduct = false;

/* ---------- helpers ---------- */
function defaultDocs() {
  return [
    { name: "Encounter form", desc: "Internal summary", state: "pending" },
    { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
    { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
  ];
}
function nextOrderId() {
  const nums = ORDERS.map(o => parseInt(o.id.replace("ORD-", ""), 10)).filter(n => !isNaN(n));
  return "ORD-" + (Math.max.apply(null, nums.length ? nums : [1000]) + 1);
}
function computeOwes(item, selfpay) {
  if (item.billable == null) return null;
  return selfpay ? item.billable * item.qty : Math.round(item.billable * 0.2);
}

/* ============================================================
   ENTRY POINTS (from the New-order dropdown)
   ============================================================ */
function startManualOrder() {
  closeNewMenu();
  isNewOrder = true; editMode = true; addingProduct = true;
  editDraft = {
    id: nextOrderId(), status: "draft", createdVia: "manual",
    patient: { name: "", payer: "Medicare", payerType: "insurance", memberId: "", dob: "", address: "" },
    items: [], measureOnFile: false,
    req: { measurement: true, managerApproval: false, priorAuth: false },
    auth: { manager: null, prior: null },
    docs: defaultDocs(), comments: [],
    timeline: tl({ received: { state: "current", detail: "Created manually by Alex Rivera · draft" } }),
    lastActivity: "just now",
  };
  location.hash = "#/order/" + editDraft.id;
}
function startUploadOrder() {
  closeNewMenu();
  showExtractOverlay();
  setTimeout(() => {
    hideExtractOverlay();
    const pat = PATIENTS[0];
    /* the agent extracted everything except the measurement form for the custom-fit item */
    isNewOrder = true; editMode = true; addingProduct = false;
    editDraft = {
      id: nextOrderId(), status: "draft", createdVia: "upload",
      patient: Object.assign({}, pat),
      items: [ li("A6549", 1, 52) ],
      measureOnFile: false,
      req: { measurement: true, managerApproval: true, priorAuth: false },
      auth: { manager: null, prior: null },
      docs: defaultDocs(), comments: [],
      timeline: tl({ received: { state: "current", detail: "Document uploaded & parsed" } }),
      lastActivity: "just now",
    };
    showExtractionReview();
  }, 1500);
}
/* Review modal: what was extracted, what is missing, what's needed */
function showExtractionReview() {
  const d = editDraft;
  const p = d.patient;
  const fields = [
    { k: "Patient name", v: p.name, ok: !!p.name },
    { k: "Date of birth", v: p.dob, ok: !!p.dob },
    { k: "Insurance payer", v: p.payer, ok: !!p.payer },
    { k: "Member ID", v: p.memberId, ok: !!p.memberId },
    { k: "Shipping address", v: p.address, ok: !!p.address },
    { k: "Email", v: p.email, ok: !!p.email },
    { k: "Phone", v: p.phone, ok: !!p.phone },
    { k: "Product", v: d.items[0] ? d.items[0].name + " (" + d.items[0].hcpcs + ")" : null, ok: !!d.items.length },
    { k: "Measurements", v: d.measureOnFile ? "On file" : null, ok: !!d.measureOnFile },
  ];
  const found = fields.filter(f => f.ok).length;
  const missing = fields.length - found;
  const row = f => `<div class="ex-row ${f.ok ? "ok" : "no"}"><span class="ex-ic">${icon(f.ok ? "check" : "x")}</span><span class="ex-k">${f.k}</span><span class="ex-v">${f.ok ? f.v : "Not found in document"}</span></div>`;
  const missingNames = fields.filter(f => !f.ok).map(f => f.k.toLowerCase()).join(" and ");
  openModal(`
    <div class="modal-head">
      <span class="mh-ic">${icon("file")}</span>
      <div><h2>Review extracted order</h2><p>We pulled these details from your document. Confirm what's missing before creating the order.</p></div>
      <button class="btn ghost mh-close" onclick="cancelExtraction()">${icon("x")}</button>
    </div>
    <div class="modal-body">
      <div class="extract-summary">
        <div class="ex-stat found"><span class="es-ic">${icon("check")}</span><div><div class="es-n">${found}</div><div class="es-l">Fields extracted</div></div></div>
        <div class="ex-stat miss"><span class="es-ic">${icon("alert")}</span><div><div class="es-n">${missing}</div><div class="es-l">Still missing</div></div></div>
      </div>
      <div class="ex-sec-label">Extracted from document</div>
      <div class="ex-list">${fields.filter(f => f.ok).map(row).join("")}</div>
      ${missing ? `<div class="ex-sec-label">Missing — needed before the order can proceed</div><div class="ex-list">${fields.filter(f => !f.ok).map(row).join("")}</div>` : ""}
      ${missing ? `<div class="ex-needed">${icon("alert")}<div class="en-tx">The order needs <b>${missingNames}</b> before it can move forward. Continue to fill these in now.</div></div>` : ""}
    </div>
    <div class="modal-foot">
      <span class="ex-srcfile">${icon("file")} order_northbay_rehab.pdf</span>
      <span class="spacer"></span>
      <button class="btn" onclick="cancelExtraction()">Cancel</button>
      <button class="btn primary" onclick="proceedFromExtraction()">${icon("edit")} Review &amp; complete order</button>
    </div>`);
}
function cancelExtraction() {
  closeModal();
  editMode = false; editDraft = null; isNewOrder = false;
  location.hash = "#/";
}
function proceedFromExtraction() {
  closeModal();
  location.hash = "#/order/" + editDraft.id;
  if (location.hash === "#/order/" + editDraft.id) route();
}
function showExtractOverlay() {
  let l = document.getElementById("overlayLayer");
  if (!l) { l = document.createElement("div"); l.id = "overlayLayer"; document.body.appendChild(l); }
  l.innerHTML = `<div class="x-overlay"><div class="x-box"><div class="spin"></div><h4>Reading the order document…</h4><p>Extracting patient, insurance, product and measurements.</p><div class="src">${icon("file")} order_northbay_rehab.pdf</div></div></div>`;
}
function hideExtractOverlay() { const l = document.getElementById("overlayLayer"); if (l) l.innerHTML = ""; }

/* ============================================================
   EDIT lifecycle on an existing order
   ============================================================ */
function enterEdit(id) {
  const o = getOrder(id); if (!o) return;
  isNewOrder = false; editMode = true; addingProduct = false;
  editDraft = JSON.parse(JSON.stringify(o));
  if (editDraft.measureOnFile === undefined) editDraft.measureOnFile = !!(o.req && o.req.measurement);
  rerenderDetail(id);
}
function cancelEdit() {
  const wasNew = isNewOrder;
  const id = editDraft ? editDraft.id : null;
  editMode = false; editDraft = null; isNewOrder = false; addingProduct = false;
  if (wasNew) location.hash = "#/";
  else rerenderDetail(id);
}
function rerenderDetail(id) {
  const v = document.getElementById("view");
  if (v) v.innerHTML = renderDetail(id);
}

/* ---- field setters on the draft ---- */
function dSet(path, val) {
  const parts = path.split(".");
  let o = editDraft;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = val;
}
function setPayer(v) {
  editDraft.patient.payer = v;
  editDraft.patient.payerType = v === "Self-pay" ? "selfpay" : "insurance";
  recalcDraft(); rerenderDetail(editDraft.id);
}
function setPaymentType(type) {
  editDraft.patient.payerType = type;
  if (type === "selfpay") {
    editDraft.patient.payer = "Self-pay";
    editDraft.patient.memberId = "";
  } else if (editDraft.patient.payer === "Self-pay" || !editDraft.patient.payer) {
    editDraft.patient.payer = "Medicare";
  }
  recalcDraft(); rerenderDetail(editDraft.id);
}
function setMeasure(on) { editDraft.measureOnFile = on; rerenderDetail(editDraft.id); }
function setMeasMethod(m) { editDraft.measMethod = m; rerenderDetail(editDraft.id); }
function uploadMeasure() {
  editDraft.measureFile = "measurement_form.pdf";
  editDraft.measureOnFile = true;
  toast("Measurement file uploaded & applied");
  rerenderDetail(editDraft.id);
}

/* recompute pricing + requirements from items/patient */
function recalcDraft() {
  const selfpay = editDraft.patient.payerType === "selfpay";
  editDraft.items.forEach(it => {
    const p = productByHcpcs(it.hcpcs);
    if (p) { it.cost = p.cost; it.billable = p.billable; }
    it.selfpay = selfpay;
    it.owes = computeOwes(it, selfpay);
  });
  editDraft.req.managerApproval = editDraft.items.some(it => hcpcsNeedsApproval(it.hcpcs));
  editDraft.req.priorAuth = !selfpay && editDraft.items.some(it => { const p = productByHcpcs(it.hcpcs); return p && p.auth; });
  editDraft.req.measurement = editDraft.items.some(it => productNeedsMeasure(it.hcpcs));
}

/* ---- patient combobox ---- */
function choosePatient(idx) {
  const p = PATIENTS[idx];
  editDraft.patient = Object.assign({}, p);
  recalcDraft(); rerenderDetail(editDraft.id);
}
function filterPatients(q) {
  const list = document.getElementById("patientList"); if (!list) return;
  q = q.trim().toLowerCase();
  const matches = PATIENTS.map((p, i) => ({ p, i })).filter(({ p }) => p.name.toLowerCase().includes(q) || p.payer.toLowerCase().includes(q));
  const addRow = `<button type="button" class="combo-add" onmousedown="event.preventDefault()">${icon("plus")} Add new patient</button>`;
  const opts = matches.length
    ? matches.map(({ p, i }) => `<div class="combo-opt" onmousedown="choosePatient(${i})"><b>${p.name}</b><span>${p.payer}${p.memberId !== "—" ? " · " + p.memberId : ""}</span></div>`).join("")
    : `<div class="combo-empty">No patient found.</div>`;
  list.innerHTML = addRow + opts;
  list.classList.add("open");
}
function openPatientList() { filterPatients(document.getElementById("patientInput").value || ""); }
function closePatientList() { const l = document.getElementById("patientList"); if (l) setTimeout(() => l.classList.remove("open"), 120); }
function typePatientName(v) { editDraft.patient.name = v; }

/* ---- product combobox ---- */
function showAddProduct() { addingProduct = true; rerenderDetail(editDraft.id); setTimeout(() => { const i = document.getElementById("prodInput"); if (i) i.focus(); }, 30); }
function chooseProduct(idx) {
  const p = PRODUCTS[idx];
  const selfpay = editDraft.patient.payerType === "selfpay";
  const it = { name: p.name, hcpcs: p.hcpcs, qty: 1, cost: p.cost, billable: p.billable, owes: null, selfpay };
  it.owes = computeOwes(it, selfpay);
  editDraft.items.push(it);
  recalcDraft(); addingProduct = false; rerenderDetail(editDraft.id);
}
function filterProducts(q) {
  const list = document.getElementById("prodList"); if (!list) return;
  q = q.trim().toLowerCase();
  const matches = PRODUCTS.map((p, i) => ({ p, i })).filter(({ p }) => p.name.toLowerCase().includes(q) || p.hcpcs.toLowerCase().includes(q));
  list.innerHTML = matches.length
    ? matches.map(({ p, i }) => `<div class="combo-opt" onmousedown="chooseProduct(${i})"><b>${p.name}</b><span>HCPCS ${p.hcpcs} · bills ${money(p.billable)}${p.approval ? " · needs approval" : ""}${p.auth ? " · prior auth" : ""}</span></div>`).join("")
    : `<div class="combo-empty">No product matches “${q}”.</div>`;
  list.classList.add("open");
}
function openProdList() { filterProducts(document.getElementById("prodInput").value || ""); }
function setItemQty(i, v) {
  v = Math.max(1, parseInt(v) || 1);
  editDraft.items[i].qty = v;
  editDraft.items[i].owes = computeOwes(editDraft.items[i], editDraft.patient.payerType === "selfpay");
  rerenderDetail(editDraft.id);
}
function removeItem(i) { editDraft.items.splice(i, 1); recalcDraft(); rerenderDetail(editDraft.id); }

/* ---- save ---- */
function routeStatus(d) {
  const selfpay = d.patient.payerType === "selfpay";
  const needsMeasure = d.items.some(it => productNeedsMeasure(it.hcpcs));
  const missing = !d.patient.name || !d.patient.dob || (!selfpay && !d.patient.memberId) || !d.patient.address;
  if (missing || !d.items.length) return "draft";
  if (needsMeasure && !d.measureOnFile) return "draft";
  if (d.req.managerApproval) return "waiting_auth";
  if (d.req.priorAuth) return "waiting_auth";
  return "created";
}
function saveEdit() {
  const d = editDraft;
  if (!d.patient.name) { toast("Add a patient before saving", "warn"); return; }
  if (!d.items.length) { toast("Add at least one product before saving", "warn"); return; }
  recalcDraft();
  d.status = routeStatus(d);
  d.lastActivity = "just now"; d.stale = false;
  /* auth state */
  d.auth = { manager: d.req.managerApproval ? "pending" : null, prior: d.req.priorAuth ? "pending" : null };
  /* rebuild timeline to match */
  d.timeline = buildTimeline(d);
  d.req.measurement = d.items.some(it => productNeedsMeasure(it.hcpcs));

  if (isNewOrder) {
    delete d.measureOnFile_hidden;
    ORDERS.unshift(d);
    editMode = false; isNewOrder = false; const id = d.id; editDraft = null;
    toast(id + " created — " + STATUS[d.status].label);
    location.hash = "#/order/" + id;
    route();
  } else {
    const o = getOrder(d.id);
    Object.assign(o, d);
    editMode = false; editDraft = null;
    toast("Order updated");
    rerenderDetail(o.id);
  }
}
function buildTimeline(d) {
  const map = {};
  const needsMeasure = d.items.some(it => productNeedsMeasure(it.hcpcs));
  map.received = { state: "done", time: "Just now", detail: d.createdVia === "upload" ? "Document uploaded & parsed" : d.createdVia === "manual" ? "Created manually by Alex Rivera" : "Parsed from therapist email" };
  if (d.status === "draft") {
    if (needsMeasure && !d.measureOnFile) map.measure = { state: "current", detail: "Measurements needed — schedule a fitting with the patient" };
    else map.measure = { state: "current", detail: "Awaiting remaining patient data" };
  } else {
    map.measure = needsMeasure
      ? { state: "done", time: "Just now", detail: "Measurements on file" }
      : { state: "skipped", detail: "No custom-fit items — measurement not required" };
    if (d.req.managerApproval || d.req.priorAuth) {
      map.authz = { state: "current", detail: authDetail(d) };
    } else {
      map.authz = { state: "skipped", detail: "No authorizations required" };
      map.invoice = { state: "current", detail: "Ready to generate documents & send invoice" };
    }
  }
  return tl(map);
}
function authDetail(d) {
  const parts = [];
  if (d.req.managerApproval) parts.push("manager sign-off");
  if (d.req.priorAuth) parts.push("insurance prior auth");
  return "Waiting on " + parts.join(" + ");
}

/* ============================================================
   RENDER — chooses read vs edit
   ============================================================ */
function renderDetail(id) {
  const editing = editMode && editDraft && editDraft.id === id;
  const o = editing ? editDraft : getOrder(id);
  if (!o) { location.hash = "#/"; return ""; }
  if (!editing && o.unseen) o.unseen = false;
  return editing ? renderDetailEdit(o) : renderDetailRead(o);
}

/* ---------- READ MODE ---------- */
function renderDetailRead(o) {
  const w = waitingFor(o);
  let waitChip = "";
  if (w) {
    const wc = w.kind === "action" ? "w-action" : w.kind === "ext" ? "w-ext" : w.kind === "deliver" ? "w-deliver" : "";
    waitChip = `<span class="waiting-chip ${wc}">${icon(waitingIconName(w.kind))} ${w.label}</span>`;
  } else {
    waitChip = `<span class="waiting-chip">${icon("check")} No action needed</span>`;
  }
  const createdVia = o.createdVia === "manual" ? "Created manually" : o.createdVia === "upload" ? "From uploaded document" : "From therapist email";

  return `
  <div class="page">
    <a class="back-link" href="#/">${icon("arrowleft")} Back to orders</a>
    <div class="detail-head">
      <div class="dh-top">
        <div class="dh-id">
          <h1>${o.id}</h1>
          ${statusPill(o.status)}
          ${waitChip}
        </div>
        <div class="dh-actions">
          <button class="btn" onclick="enterEdit('${o.id}')">${icon("edit")} Edit</button>
        </div>
      </div>
      <div class="dh-meta">
        <div class="m"><span class="k">Patient</span><span class="v">${o.patient.name || "Unknown — incomplete"}</span></div>
        <div class="m"><span class="k">Payer</span><span class="v">${o.patient.payer || "—"}${o.patient.payerType === "selfpay" ? " · MSRP" : ""}</span></div>
        <div class="m"><span class="k">${o.items.length > 1 ? "Items" : "Item"}</span><span class="v">${o.items.length > 1 ? o.items.length + " line items" : (o.items[0] ? o.items[0].name : "—")}</span></div>
        <div class="m"><span class="k">Source</span><span class="v">${createdVia}</span></div>
      </div>
    </div>

    ${renderAlert(o)}

    <div class="detail-grid">
      <div class="col-left">
        ${renderPatientCard(o)}
        ${renderItemsCard(o)}
        ${renderMeasureCard(o)}
        ${renderDocsCard(o)}
        ${renderCommentsCard(o)}
      </div>
      <div class="col-right">
        ${renderActionsCard(o)}
        ${renderTimeline(o)}
      </div>
    </div>
  </div>`;
}

/* ---- single contextual alert (no duplicate approval UI) ---- */
function renderAlert(o) {
  if (o.status === "created") {
    const needMeas = orderNeedsMeasure(o) && !o.measurements;
    const next = needMeas
      ? "email the measurement form to the patient"
      : o.req.managerApproval ? "route it to manager approval"
      : o.req.priorAuth ? "submit the insurance prior authorization"
      : "generate the documents and send the invoice";
    return `<div class="flags"><div class="flag f-teal">
      <span class="fi">${icon("sparkle")}</span>
      <div class="ftxt"><b>Agent created this order — confirm to start</b><span>The agent parsed ${o.createdVia === "upload" ? "the uploaded document" : "the therapist email"} and prepared this order. Once you accept, it will automatically ${next}.</span></div>
      <div class="fact"><button class="btn danger-ghost" onclick="rejectOrder('${o.id}')">${icon("x")} Reject</button><button class="btn success" onclick="acceptOrder('${o.id}')">${icon("check")} Accept &amp; start</button></div>
    </div></div>`;
  }
  if (o.status === "waiting_auth" && o.auth && o.auth.manager === "pending") {
    return `<div class="flags"><div class="flag f-yellow">
      <span class="fi">${icon("gavel")}</span>
      <div class="ftxt"><b>Manager approval required (internal)</b><span>HCPCS <code>${(o.items.find(i=>hcpcsNeedsApproval(i.hcpcs))||o.items[0]).hcpcs}</code> is on the manager sign-off list. This order is paused here, waiting for your sign-off.${o.auth.prior === "approved" ? " Insurance prior auth is already cleared." : ""}</span></div>
      <div class="fact"><button class="btn danger-ghost" onclick="rejectOrder('${o.id}')">${icon("x")} Reject</button><button class="btn success" onclick="approveOrder('${o.id}')">${icon("check")} Approve</button></div>
    </div></div>`;
  }
  if (o.status === "waiting_auth") {
    return `<div class="flags"><div class="flag f-blue">
      <span class="fi">${icon("shield")}</span>
      <div class="ftxt"><b>Prior authorization in progress (external)</b><span>A prior-authorization request was submitted to ${o.patient.payer}. No action needed — it continues automatically once the payer responds.</span></div>
    </div></div>`;
  }
  if (o.status === "draft") {
    const missingData = !o.patient.name || !o.patient.address;
    return `<div class="flags"><div class="flag f-orange">
      <span class="fi">${icon("alert")}</span>
      <div class="ftxt"><b>${missingData ? "Incomplete order" : "Measurements required"}</b><span>${missingData ? "Some required information is missing. Complete it right here and hand it back to the agent." : "The custom-fit item needs measurements before this order can proceed."}</span></div>
      <div class="fact"><button class="btn primary" onclick="enterEdit('${o.id}')">${icon("edit")} Complete order</button></div>
    </div></div>`;
  }
  if (o.status === "rejected") {
    return `<div class="flags"><div class="flag f-orange">
      <span class="fi">${icon("x")}</span>
      <div class="ftxt"><b>Declined by manager</b><span>Fix the flagged issue and resubmit, or cancel the order.</span></div>
    </div></div>`;
  }
  if (o.status === "closed") {
    return `<div class="flags"><div class="flag f-green">
      <span class="fi">${icon("check")}</span>
      <div class="ftxt"><b>Closed &amp; billed</b><span>POD signed and insurance billing triggered. This order completed end-to-end through the agent.</span></div>
    </div></div>`;
  }
  return "";
}

/* ---- patient & insurance (read) ---- */
function aiBadge() { return ""; }
function renderPatientCard(o) {
  const p = o.patient;
  const ref = PATIENTS.find(x => x.name === p.name) || {};
  const email = p.email || ref.email || "";
  const phone = p.phone || ref.phone || "";
  const f = (k, v, ai, missing) => `<div class="field"><div class="fk">${k}</div><div class="fv ${missing ? "missing" : ""}">${v || "Not provided"}</div></div>`;
  return `
  <div class="card">
    <div class="card-head"><h3>${icon("users")} Patient &amp; insurance</h3></div>
    <div class="card-body">
      <div class="fields">
        ${f("Patient name", p.name, p.aiName, !p.name)}
        ${f("Date of birth", p.dob, p.aiName, !p.dob)}
        ${f("Payer", p.payer, p.aiIns, !p.payer)}
        ${f("Member ID", p.payerType === "selfpay" ? "Self-pay" : p.memberId, p.aiIns, p.payerType !== "selfpay" && !p.memberId)}
        <div class="field"><div class="fk">Payment type</div><div class="fv">${p.payerType === "selfpay" ? "Self-pay (priced at MSRP)" : "Insurance"}</div></div>
        <div class="fields-trio">
          ${f("Shipping address", p.address, p.aiAddr, !p.address)}
          ${f("Email", email, p.aiAddr, false)}
          ${f("Phone", phone, p.aiAddr, false)}
        </div>
      </div>
    </div>
  </div>`;
}

/* ---- line items as a structured table (read) ---- */
function renderItemsCard(o) {
  const hasNums = o.items.some(it => it.billable != null);
  const rows = o.items.map(it => {
    const lineBill = it.billable != null ? it.billable * it.qty : null;
    return `<tr>
      <td><div class="it-name">${it.name}</div></td>
      <td class="mono">${it.hcpcs}</td>
      <td class="num">${it.qty}</td>
      <td class="num">${money(it.cost)}</td>
      <td class="num">${money(lineBill)}</td>
      <td class="num owe">${money(it.owes)}</td>
    </tr>`;
  }).join("");
  const totBill = o.items.reduce((s, it) => s + ((it.billable || 0) * it.qty), 0);
  const totOwe = o.items.reduce((s, it) => s + (it.owes || 0), 0);
  return `
  <div class="card">
    <div class="card-head"><h3>${icon("box")} Products ${o.items.length ? `<span class="th-count">${o.items.length}</span>` : ""}</h3></div>
    <div class="card-body pad-sm">
      ${o.items.length ? `<table class="items-table">
        <thead><tr><th>Product</th><th>HCPCS</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Billable</th><th class="num">Patient owes</th></tr></thead>
        <tbody>${rows}</tbody>
        ${hasNums ? `<tfoot><tr><td colspan="4"></td><td class="num tot-k">${money(totBill)}</td><td class="num owe tot-k">${money(totOwe)}</td></tr></tfoot>` : ""}
      </table>` : `<div class="li-empty">No products yet.</div>`}
    </div>
  </div>`;
}

/* ---- measurements: Case A applied · Case B schedule ---- */
function renderMeasureCard(o) {
  if (!orderNeedsMeasure(o)) return "";
  const customNames = o.items.filter(it => productNeedsMeasure(it.hcpcs)).map(it => it.name).join(", ");
  if (o.measurements) {
    const vals = o.measurements.values.map(([k, v]) => `<div class="mv"><span class="mvk">${k}</span><span class="mvv">${v}</span></div>`).join("");
    return `
    <div class="card meas-card">
      <div class="card-head"><h3>${icon("ruler")} Measurements</h3></div>
      <div class="card-body">
        <div class="meas-found">
          <span class="mf-ic">${icon("check")}</span>
          <div class="mf-tx"><b>Measurements found &amp; applied</b><span>${o.measurements.source} · taken ${o.measurements.taken}. Pre-populated for ${customNames}.</span></div>
        </div>
        <div class="meas-values">${vals}</div>
      </div>
    </div>`;
  }
  return `
  <div class="card meas-card">
    <div class="card-head"><h3>${icon("ruler")} Measurements</h3></div>
    <div class="card-body">
      <div class="meas-missing">
        <span class="mm-ic">${icon("alert")}</span>
        <div class="mm-tx"><b>Measurements required</b><span>${customNames} ${o.items.filter(it=>productNeedsMeasure(it.hcpcs)).length > 1 ? "are custom-fit and need" : "is custom-fit and needs"} measurements on file before this order can proceed. Schedule a fitting with the patient.</span></div>
      </div>
      <div class="meas-actions">
        <button class="btn primary" onclick="openScheduleModal('${o.id}')">${icon("video")} Email to schedule fitting</button>
      </div>
    </div>
  </div>`;
}

/* ---- documents: already-prepared assets (download + email) ---- */
function renderDocsCard(o) {
  const docIcons = { "Encounter form": "file", "Patient invoice": "card", "Proof of delivery": "pen" };
  const docMeta = {
    "Encounter form": "Internal order summary",
    "Patient invoice": "Itemized invoice · DocuSign + Stripe",
    "Proof of delivery": "Delivery confirmation form",
  };
  const rows = o.docs.map((d, i) => {
    const statusPill = (d.state && d.state !== "pending")
      ? `<span class="pill ${d.stateCls || "s-green"} sm">${d.state}</span>`
      : `<span class="doc-ready-pill">${icon("check")} Ready</span>`;
    return `<div class="doc generated">
      <span class="dicon">${icon(docIcons[d.name] || "file")}</span>
      <div class="dmeta"><div class="dname">${d.name}</div><div class="ddesc">${docMeta[d.name] || d.desc}</div></div>
      <div class="dstate">${statusPill}</div>
      <div class="doc-actions">
        <button class="btn xs" onclick="toast('Downloading ${d.name}','')">${icon("download")} Download</button>
        <button class="btn xs primary" onclick="openDocEmail(event, '${o.id}', ${i})">${icon("mail")} Send</button>
      </div>
    </div>`;
  }).join("");
  return `
  <div class="card">
    <div class="card-head"><h3>${icon("file")} Documents</h3><span class="th-count">${o.docs.length} ready</span></div>
    <div class="card-body pad-sm">${rows}</div>
  </div>`;
}

/* ---- comments (single internal user: Alex) ---- */
function renderCommentsCard(o) {
  const list = (o.comments || []).length
    ? o.comments.map(c => `<div class="cmt"><span class="cmt-av">${c.initials}</span><div class="cmt-body"><div class="cmt-head"><b>${c.author}</b><span>${c.time}</span></div><div class="cmt-text">${c.text}</div></div></div>`).join("")
    : `<div class="cmt-empty">No notes yet. Add context for your team.</div>`;
  return `
  <div class="card">
    <div class="card-head"><h3>${icon("message")} Notes &amp; comments</h3></div>
    <div class="card-body pad-sm">
      <div class="cmt-list">${list}</div>
      <div class="cmt-compose">
        <span class="cmt-av">AR</span>
        <textarea id="cmtInput" rows="1" placeholder="Add a note…" oninput="growArea(this)"></textarea>
        <button class="btn xs primary" onclick="addComment('${o.id}')">${icon("send")} Post</button>
      </div>
    </div>
  </div>`;
}
function growArea(el) { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight, 120) + "px"; }
function addComment(id) {
  const inp = document.getElementById("cmtInput"); if (!inp || !inp.value.trim()) return;
  const o = getOrder(id);
  o.comments = o.comments || [];
  o.comments.push({ author: "Alex Rivera", initials: "AR", time: "just now", text: inp.value.trim().replace(/</g, "&lt;") });
  rerenderDetail(id);
  toast("Note added");
}

/* ---- agent timeline (the star) — new lifecycle sequence ---- */
function renderTimeline(o) {
  const steps = o.timeline.map((st, idx) => {
    let cls = st.state;
    let nodeIcon;
    if (st.state === "done") nodeIcon = icon("check");
    else if (st.state === "current") nodeIcon = icon(st.key === "delivery" ? "truck" : st.key === "authz" ? "pause" : "clock");
    else if (st.state === "warn") nodeIcon = icon("alert");
    else if (st.state === "skipped") nodeIcon = `<span class="tdash"></span>`;
    else nodeIcon = `<span class="tdot"></span>`;
    /* combined authorizations sub-rows */
    let sub = "";
    if (st.auth && (o.req.managerApproval || o.req.priorAuth) && st.state !== "skipped") {
      const aRow = (label, state) => {
        const cl = state === "approved" ? "ok" : state === "pending" ? "pend" : state === "rejected" ? "no" : "na";
        const ic = state === "approved" ? "check" : state === "rejected" ? "x" : state === "pending" ? "clock" : "pause";
        const txt = state === "approved" ? "Approved" : state === "pending" ? "Pending" : state === "rejected" ? "Rejected" : "Not required";
        return `<div class="auth-row ${cl}">${icon(ic)} <span class="ar-label">${label}</span><span class="ar-state">${txt}</span></div>`;
      };
      const rows = [];
      if (o.req.priorAuth || o.auth.prior) rows.push(aRow("Insurance prior auth (external)", o.auth.prior));
      if (o.req.managerApproval || o.auth.manager) rows.push(aRow("Manager approval (internal)", o.auth.manager));
      sub = `<div class="auth-rows">${rows.join("")}</div>`;
    }
    return `
    <div class="tstep ${cls} ${st.key}">
      <div class="tl-rail"><div class="tnode">${nodeIcon}</div><div class="tl-line"></div></div>
      <div class="tbody">
        <div class="tlabel">${st.label}</div>
        ${st.detail ? `<div class="tdetail">${st.detail}</div>` : ""}
        ${sub}
        ${st.time ? `<div class="ttime">${st.time}</div>` : ""}
      </div>
    </div>`;
  }).join("");
  const isLive = o.status !== "closed" && o.status !== "rejected";
  return `
  <div class="card timeline-card">
    <div class="tl-head">
      <span class="ai-orb">${icon("clock")}</span>
      <h3>Order timeline</h3>
      ${isLive ? `<span class="live"><span class="lv-dot"></span>In progress</span>` : `<span class="live done">${icon("check")} Complete</span>`}
    </div>
    <div class="timeline">${steps}</div>
  </div>`;
}

/* ---- actions + manual status override ---- */
function renderActionsCard(o) {
  let inner = "";
  if (o.status === "draft") {
    inner = `<button class="btn primary" onclick="enterEdit('${o.id}')">${icon("edit")} Complete order</button>
      <button class="btn" onclick="toast('Re-sent data request to therapist','')">${icon("mail")} Re-request from therapist</button>`;
  } else if (o.status === "created") {
    inner = `<p class="actions-hint">Review the order, then use <b>Accept &amp; start</b> above. The agent continues on its own — sending the measurement form or routing to approval.</p>`;
  } else if (o.status === "waiting_auth" && o.auth.manager === "pending") {
    inner = `<p class="actions-hint">Use the approval banner above to approve or reject. Approving releases the documents and sends the invoice.</p>`;
  } else if (o.status === "waiting_auth") {
    inner = `<button class="btn" onclick="toast('Checked payer portal — still pending','')">${icon("shield")} Check auth status</button>`;
  } else if (o.status === "invoiced") {
    inner = `<button class="btn" onclick="toast('Reminder sent to patient','')">${icon("send")} Resend invoice</button>
      <button class="btn" onclick="markPaid('${o.id}')">${icon("dollar")} Mark as paid</button>`;
  } else if (o.status === "paid") {
    inner = `<button class="btn" onclick="toast('Opening vendor order','')">${icon("truck")} View vendor order</button>`;
  } else if (o.status === "out_for_delivery") {
    inner = `<button class="btn" onclick="toast('Opening carrier tracking','')">${icon("truck")} Track shipment</button>`;
  } else if (o.status === "delivered") {
    inner = `<button class="btn" onclick="toast('POD reminder sent','')">${icon("pen")} Nudge for POD signature</button>`;
  } else if (o.status === "rejected") {
    inner = `<button class="btn primary" onclick="enterEdit('${o.id}')">${icon("edit")} Edit &amp; resubmit</button>`;
  } else {
    inner = `<button class="btn" onclick="toast('Downloading document bundle','')">${icon("download")} Download all PDFs</button>`;
  }

  /* manual status override */
  const opts = STATUS_ORDER.map(s => `<option value="${s}" ${o.status === s ? "selected" : ""}>${STATUS[s].label}</option>`).join("");
  const override = `
    <div class="override">
      <div class="ov-label">${icon("refresh")} Manual status override</div>
      <p class="ov-hint">Fallback if an automation or integration fails.</p>
      <select class="ov-select" onchange="overrideStatus('${o.id}', this.value)">${opts}</select>
    </div>`;

  return `
  <div class="card">
    <div class="card-head"><h3>Actions</h3></div>
    <div class="card-body">
      <div class="actions-list">${inner}</div>
      ${override}
    </div>
  </div>`;
}

/* ============================================================
   READ-MODE interactions
   ============================================================ */
function acceptOrder(id) {
  const o = getOrder(id);
  o.unseen = false; o.lastActivity = "just now"; o.stale = false;
  const needMeas = orderNeedsMeasure(o) && !o.measurements;

  /* branch A — measurements missing → email the measurement form */
  if (needMeas) {
    o.status = "draft";
    setStep(o, "measure", "current", "Measurement form emailed to patient — awaiting return");
    toast("Accepted — emailing the measurement form to the patient");
    rerenderDetail(id);
    openScheduleModal(id);
    return;
  }
  /* branch B — needs authorizations → manager approval / prior auth */
  if (o.req.managerApproval || o.req.priorAuth) {
    o.status = "waiting_auth";
    o.auth = {
      manager: o.req.managerApproval ? "pending" : null,
      prior:   o.req.priorAuth ? "pending" : (o.auth ? o.auth.prior : null),
    };
    setStep(o, "measure", o.measurements ? "done" : "skipped", o.measurements ? "Measurements on file" : "No measurement required");
    setStep(o, "authz", "current", authDetail(o));
    toast(o.req.managerApproval ? "Accepted — routed to manager approval" : "Accepted — prior auth submitted to payer");
    rerenderDetail(id);
    return;
  }
  /* branch C — nothing pending → continue to documents & invoice */
  o.status = "invoiced";
  setStep(o, "authz", "skipped", "No authorizations required");
  setStep(o, "invoice", "done", "3 PDFs generated · invoice sent via DocuSign + Stripe");
  setStep(o, "payment", "current", "Awaiting Stripe payment webhook");
  o.docs = [
    { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
    { name: "Patient invoice", desc: "Sent · awaiting payment", state: "Sent", stateCls: "s-blue" },
    { name: "Proof of delivery", desc: "Awaits delivery", state: "pending" },
  ];
  toast("Accepted — documents generated and invoice sent");
  rerenderDetail(id);
}
function approveOrder(id) {
  const o = getOrder(id);
  o.auth.manager = "approved";
  o.status = "invoiced";
  o.lastActivity = "just now"; o.stale = false;
  setStep(o, "authz", "done", "Manager approved by Alex Rivera · just now");
  setStep(o, "invoice", "done", "3 PDFs generated · invoice sent via DocuSign + Stripe");
  setStep(o, "payment", "current", "Awaiting Stripe payment webhook");
  o.docs = [
    { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
    { name: "Patient invoice", desc: "Sent · awaiting payment", state: "Sent", stateCls: "s-blue" },
    { name: "Proof of delivery", desc: "Awaits delivery", state: "pending" },
  ];
  toast("Approved — agent is generating documents and sending the invoice");
  rerenderDetail(id);
}
function rejectOrder(id) {
  const o = getOrder(id);
  o.auth.manager = "rejected"; o.status = "rejected";
  o.lastActivity = "just now";
  setStep(o, "authz", "warn", "Manager declined by Alex Rivera · just now");
  toast("Order rejected — sent back for correction", "warn");
  rerenderDetail(id);
}
function markPaid(id) {
  const o = getOrder(id);
  o.status = "paid"; o.lastActivity = "just now";
  setStep(o, "payment", "done", "Payment received · just now");
  setStep(o, "vendor", "current", "Vendor notified — awaiting shipment");
  toast("Marked as paid — vendor order placed");
  rerenderDetail(id);
}
function overrideStatus(id, val) {
  const o = getOrder(id);
  o.status = val; o.lastActivity = "just now";
  if (val === "waiting_auth" && (!o.auth || !o.auth.manager)) o.auth = { manager: "pending", prior: o.auth ? o.auth.prior : null };
  toast("Status manually set to " + STATUS[val].label, "warn");
  rerenderDetail(id);
}
function generateDoc(id, i) {
  const o = getOrder(id);
  o.docs[i].state = "Generated"; o.docs[i].stateCls = "s-green"; o.docs[i].desc = "Generated just now";
  toast(o.docs[i].name + " generated");
  rerenderDetail(id);
}
function attachDoc(id) {
  const o = getOrder(id);
  o.attachments = o.attachments || [];
  o.attachments.push("scan_" + (o.attachments.length + 1) + ".pdf");
  toast("Document attached");
  rerenderDetail(id);
}
/* ============================================================
   EMAIL & SCHEDULING MODALS (documents + measurements)
   ============================================================ */
function patientEmail(o) {
  if (!o.patient || !o.patient.name) return "patient@email.com";
  const parts = o.patient.name.toLowerCase().split(" ");
  return parts[0] + "." + parts[parts.length - 1] + "@email.com";
}
function therapistEmail() { return "rachel.pt@northbayrehab.com"; }

let emailState = null;
function openDocEmail(e, id, i) {
  if (e) e.stopPropagation();
  emailState = { orderId: id, docIndex: i, recipient: "patient", other: "" };
  renderEmailModal();
}
function selectRecipient(r) { emailState.recipient = r; renderEmailModal(); }
function setOtherEmail(v) { emailState.other = v; }
function renderEmailModal() {
  const o = getOrder(emailState.orderId);
  const d = o.docs[emailState.docIndex];
  const pe = patientEmail(o), te = therapistEmail();
  const choice = (key, ic, title, sub) => `<button class="choice ${emailState.recipient === key ? "sel" : ""}" onclick="selectRecipient('${key}')"><span class="ch-ic">${icon(ic)}</span><span class="ch-tx"><b>${title}</b><span>${sub}</span></span><span class="ch-radio"></span></button>`;
  openModal(`
    <div class="modal-head">
      <span class="mh-ic">${icon("mail")}</span>
      <div><h2>Send ${d.name}</h2><p>Choose who should receive this document.</p></div>
      <button class="btn ghost mh-close icon-btn-x" onclick="closeModal()">${icon("x")}</button>
    </div>
    <div class="modal-body">
      <div class="choice-grid">
        ${choice("patient", "user", "Patient", o.patient.name ? `${o.patient.name} · ${pe}` : "No patient on file")}
        ${choice("therapist", "users", "Therapist", te)}
        ${choice("other", "userplus", "Other recipient", "Enter an email address")}
      </div>
      ${emailState.recipient === "other" ? `<div class="mfield"><label>Recipient email</label><input type="email" placeholder="name@example.com" value="${emailState.other.replace(/"/g, "&quot;")}" oninput="setOtherEmail(this.value)"></div>` : ""}
    </div>
    <div class="modal-foot">
      <span class="ex-srcfile">${icon("file")} ${d.name.replace(/\s+/g, "_").toLowerCase()}.pdf</span>
      <span class="spacer"></span>
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn primary" onclick="sendDocEmail()">${icon("send")} Send email</button>
    </div>`);
}
function sendDocEmail() {
  const o = getOrder(emailState.orderId);
  const d = o.docs[emailState.docIndex];
  if (emailState.recipient === "other" && !emailState.other.trim()) { toast("Enter a recipient email", "warn"); return; }
  const to = emailState.recipient === "patient" ? (o.patient.name || "patient")
    : emailState.recipient === "therapist" ? "the therapist"
    : emailState.other.trim();
  closeModal();
  toast(`${d.name} sent to ${to}`);
}

let scheduleState = null;
function openScheduleModal(id) { scheduleState = { orderId: id, mode: "video" }; renderScheduleModal(); }
function selectScheduleMode(m) { scheduleState.mode = m; renderScheduleModal(); }
function renderScheduleModal() {
  const o = getOrder(scheduleState.orderId);
  const pe = patientEmail(o);
  const choice = (key, ic, title, sub) => `<button class="choice ${scheduleState.mode === key ? "sel" : ""}" onclick="selectScheduleMode('${key}')"><span class="ch-ic">${icon(ic)}</span><span class="ch-tx"><b>${title}</b><span>${sub}</span></span><span class="ch-radio"></span></button>`;
  openModal(`
    <div class="modal-head">
      <span class="mh-ic">${icon("ruler")}</span>
      <div><h2>Schedule a fitting</h2><p>Email the patient to book a measurement appointment.</p></div>
      <button class="btn ghost mh-close icon-btn-x" onclick="closeModal()">${icon("x")}</button>
    </div>
    <div class="modal-body">
      <div class="choice-grid">
        ${choice("video", "video", "Video appointment", "Remote guided self-measurement over video")}
        ${choice("inperson", "building", "In-person visit", "Patient comes to the clinic for a fitting")}
      </div>
      <div class="mfield"><label>Send to</label><input type="email" value="${o.patient.name ? pe : ""}" placeholder="patient@email.com"></div>
    </div>
    <div class="modal-foot">
      <span class="spacer"></span>
      <button class="btn" onclick="closeModal()">Cancel</button>
      <button class="btn primary" onclick="sendSchedule()">${icon("send")} Send scheduling email</button>
    </div>`);
}
function sendSchedule() {
  const o = getOrder(scheduleState.orderId);
  const kind = scheduleState.mode === "video" ? "video appointment" : "in-person visit";
  closeModal();
  toast(`Scheduling email sent to ${o.patient.name || "patient"} — ${kind}`);
}

function setStep(o, key, state, detail) {
  const st = o.timeline.find(s => s.key === key);
  if (!st) return;
  st.state = state;
  if (detail !== undefined) st.detail = detail;
  if (state === "done") st.time = st.time || "just now";
}
