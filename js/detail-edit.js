/* ============================================================
   WeCare — Order Detail · EDIT mode rendering
   Inline editing, searchable patient/product dropdowns,
   editable products table, live routing preview.
   ============================================================ */

function renderDetailEdit(o) {
  const isNew = isNewOrder;
  const p = o.patient;
  const selfpay = p.payerType === "selfpay";
  const payerOpts = PAYERS.filter(x => x !== "Self-pay").map(x => `<option ${x === p.payer ? "selected" : ""}>${x}</option>`).join("");
  const roField = (v) => `<div class="ef-ro${v ? "" : " empty"}">${v ? String(v).replace(/</g, "&lt;") : "Auto-filled from patient"}</div>`;

  /* live routing preview */
  const previewStatus = routeStatus(o);
  const reasons = routePreviewReason(o);

  /* products table rows (editable) */
  const itemRows = o.items.map((it, i) => `
    <tr>
      <td><div class="it-name">${it.name}</div><div class="it-hcpcs">${it.hcpcs}${it.selfpay ? " · MSRP" : ""}</div></td>
      <td class="num"><input class="qty-input" type="number" min="1" value="${it.qty}" oninput="setItemQty(${i}, this.value)"></td>
      <td class="num">${money(it.cost)}</td>
      <td class="num">${money(it.billable != null ? it.billable * it.qty : null)}</td>
      <td class="num owe">${money(it.owes)}</td>
      <td class="rm"><button class="icon-mini" title="Remove" onclick="removeItem(${i})">${icon("trash")}</button></td>
    </tr>`).join("");

  const addRow = addingProduct
    ? `<tr class="add-row"><td colspan="6">
        <div class="combo">
          <input id="prodInput" placeholder="Search products by name or HCPCS…" oninput="filterProducts(this.value)" onfocus="openProdList()" onblur="setTimeout(()=>{const l=document.getElementById('prodList');if(l)l.classList.remove('open')},150)" autocomplete="off">
          <div class="combo-list" id="prodList"></div>
        </div></td></tr>`
    : `<tr class="add-row"><td colspan="6"><button class="add-btn" onclick="showAddProduct()">${icon("plus")} Add product</button></td></tr>`;

  return `
  <div class="page editing">
    <div class="detail-head">
      <div class="dh-top">
        <div class="dh-id">
          <h1>${o.id}</h1>
          <span class="edit-status">Will be saved as ${statusPill(previewStatus)}</span>
        </div>
      </div>
    </div>

    <div class="detail-grid">
      <div class="col-left">
        <div class="card">
          <div class="card-head"><h3>${icon("users")} Patient &amp; insurance</h3>${o.createdVia === "upload" ? `<span class="th-count">From upload</span>` : ""}</div>
          <div class="card-body">
            <div class="efields">
              <div class="ef full">
                <label>Patient ${p.aiName ? aiBadge() : ""}</label>
                <div class="combo">
                  <input id="patientInput" value="${(p.name || "").replace(/"/g, "&quot;")}" placeholder="Search patients…" oninput="filterPatients(this.value);typePatientName(this.value)" onfocus="openPatientList()" onblur="closePatientList()" autocomplete="off">
                  ${icon("search")}
                  <div class="combo-list" id="patientList"></div>
                </div>
              </div>
              <div class="ef">
                <label>Payment type</label>
                <select class="pay-select" onchange="setPaymentType(this.value)">
                  <option value="insurance" ${!selfpay ? "selected" : ""}>Insurance</option>
                  <option value="selfpay" ${selfpay ? "selected" : ""}>Self-pay (MSRP)</option>
                </select>
              </div>
              <div class="ef"><label>Date of birth</label>${roField(p.dob)}</div>
              ${selfpay ? "" : `<div class="ef"><label>Insurance payer</label>${roField(p.payer)}</div>
              <div class="ef"><label>Member ID</label>${roField(p.memberId)}</div>`}
              <div class="ef full"><label>Shipping address</label>${roField(p.address)}</div>
              <div class="ef"><label>Email</label>${roField(p.email || (PATIENTS.find(x => x.name === p.name) || {}).email)}</div>
              <div class="ef"><label>Phone</label>${roField(p.phone || (PATIENTS.find(x => x.name === p.name) || {}).phone)}</div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-head"><h3>${icon("box")} Products ${o.items.length ? `<span class="th-count">${o.items.length}</span>` : ""}</h3></div>
          <div class="card-body pad-sm">
            <table class="items-table editable">
              <thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Unit cost</th><th class="num">Billable</th><th class="num">Owes</th><th class="rm"></th></tr></thead>
              <tbody>${itemRows}${addRow}</tbody>
            </table>
          </div>
        </div>

        ${(function(){
          const measureItems = o.items.filter(it => productNeedsMeasure(it.hcpcs));
          if (!measureItems.length) return "";
          const names = measureItems.map(i => i.name).join(", ");
          const plural = measureItems.length > 1;
          return `
        <div class="card meas-card">
          <div class="card-head"><h3>${icon("ruler")} Measurements</h3></div>
          <div class="card-body">
            ${o.measureOnFile
              ? `<div class="meas-found">
                   <span class="mf-ic">${icon("check")}</span>
                   <div class="mf-tx"><b>Measurements on file &amp; applied</b><span>Required for ${names}. Pre-populated on this order.</span></div>
                   <button class="btn" onclick="setMeasure(false)" style="margin-left:auto;flex:none;">Remove</button>
                 </div>`
              : `<div class="meas-missing">
                   <span class="mm-ic">${icon("alert")}</span>
                   <div class="mm-tx"><b>Measurements required</b><span>${names} ${plural ? "are custom-fit and need" : "is custom-fit and needs"} measurements before this order can proceed.</span></div>
                 </div>
                 <div class="meas-pick-label">How do you want to handle measurements?</div>
                 <div class="choice-grid meas-pick">
                   ${measChoice(o, "upload", "upload", "Upload measurement file", "Attach a completed form or scan")}
                   ${measChoice(o, "email",  "mail",   "Email patient to schedule", "Send the self-measure form to collect them")}
                   ${measChoice(o, "later",  "clock",  "Save for later", "Keep this in draft and decide afterward")}
                 </div>
                 ${measMethodPanel(o)}`}
          </div>
        </div>`;
        })()}
      </div>
    </div>

    <div class="edit-foot">
      <button class="btn" onclick="cancelEdit()">Cancel</button>
      <button class="btn success" onclick="saveEdit()">${icon("check")} ${isNew ? "Create order" : "Save changes"}</button>
    </div>
  </div>`;
}

/* ---- measurement method picker (edit mode) ---- */
function measChoice(o, key, ic, title, sub) {
  const sel = (o.measMethod || "") === key;
  return `<button type="button" class="choice ${sel ? "sel" : ""}" onclick="setMeasMethod('${key}')">
    <span class="ch-ic">${icon(ic)}</span>
    <span class="ch-tx"><b>${title}</b><span>${sub}</span></span>
    <span class="ch-radio"></span>
  </button>`;
}
function measMethodPanel(o) {
  const m = o.measMethod || "";
  if (m === "upload") {
    return `<div class="meas-panel">
      <label class="meas-drop" onclick="uploadMeasure()">
        <span class="md-ic">${icon("upload")}</span>
        <span class="md-tx"><b>Drop a file here or click to upload</b><span>PDF, JPG or PNG · the agent reads the values automatically</span></span>
      </label>
    </div>`;
  }
  if (m === "email") {
    return `<div class="meas-panel">
      <div class="meas-info">${icon("mail")}<div class="mi-tx"><b>Email the self-measure form to the patient</b><span>The order stays in draft until the patient returns it; the agent applies the values on its own.</span></div></div>
      <button type="button" class="btn primary" onclick="openScheduleModal('${o.id}')">${icon("send")} Compose the email</button>
    </div>`;
  }
  if (m === "later") {
    return `<div class="meas-panel">
      <div class="meas-info">${icon("clock")}<div class="mi-tx"><b>Saved for later</b><span>This order will be created as a draft and parked under “Missing info” until measurements are added.</span></div></div>
    </div>`;
  }
  return "";
}

/* checklist shown in the routing preview */
function routePreviewReason(d) {
  const selfpay = d.patient.payerType === "selfpay";
  const out = [];
  out.push({ ok: !!d.patient.name, text: d.patient.name ? "Patient selected" : "Select a patient" });
  out.push({ ok: !!d.patient.address && !!d.patient.dob && (selfpay || !!d.patient.memberId), text: "Demographics & insurance complete" });
  out.push({ ok: d.items.length > 0, text: d.items.length ? d.items.length + " product" + (d.items.length > 1 ? "s" : "") + " added" : "Add at least one product" });
  out.push({ ok: d.measureOnFile, text: d.measureOnFile ? "Measurements on file" : "Measurements pending" });
  if (d.req.managerApproval) out.push({ ok: false, text: "Will need manager approval (HCPCS on sign-off list)" });
  if (d.req.priorAuth) out.push({ ok: false, text: "Will need insurance prior authorization" });
  return out;
}
