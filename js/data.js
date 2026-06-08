/* ============================================================
   WeCare — data model (v2)
   Simplified status lifecycle · conditional requirements ·
   combined authorizations · comments. All mock data.
   ============================================================ */

/* ---- Status lifecycle (simplified) ----
   draft → created → waiting_auth → invoiced → paid →
   out_for_delivery → delivered → closed   (+ rejected) */
const STATUS = {
  draft:            { label: "Draft",            cls: "s-orange", rank: 1 },
  created:          { label: "Created",          cls: "s-teal",   rank: 3 },
  waiting_auth:     { label: "Waiting Auth.",    cls: "s-yellow", rank: 2 },
  invoiced:         { label: "Invoiced",         cls: "s-blue",   rank: 4 },
  paid:             { label: "Paid",             cls: "s-indigo", rank: 5 },
  out_for_delivery: { label: "Out for Delivery", cls: "s-cyan",   rank: 6 },
  delivered:        { label: "Delivered",        cls: "s-teal",   rank: 7 },
  closed:           { label: "Closed",           cls: "s-green",  rank: 8 },
  rejected:         { label: "Rejected",         cls: "s-red",    rank: 0.5 },
};
/* the canonical ordered list, for the manual status-override control */
const STATUS_ORDER = ["draft", "created", "waiting_auth", "invoiced", "paid", "out_for_delivery", "delivered", "closed", "rejected"];

/* an order needs a human when: it's a draft, it was rejected,
   or it's waiting on the internal manager approval */
function needsAttention(o) {
  if (o.status === "draft") return true;
  if (o.status === "rejected") return true;
  if (o.status === "created") return true;   // agent-created, awaiting your confirmation
  if (o.status === "waiting_auth" && o.auth && o.auth.manager === "pending") return true;
  return false;
}
/* agent-created orders that need a human to accept them before they flow */
function needsConfirmation(o) { return o.status === "created"; }
/* visual grouping for row calmness */
function statusGroup(o) {
  if (needsAttention(o)) return "attention";
  if (o.status === "waiting_auth") return "external";       // prior-auth only — agent waits
  if (o.status === "closed" || o.status === "delivered") return "done";
  return "flowing";
}
/* derived "waiting on" — shown under the status pill */
function waitingFor(o) {
  switch (o.status) {
    case "draft":            return { label: o.patient.name ? "Measurements" : "Patient data", kind: "action" };
    case "waiting_auth":
      if (o.auth && o.auth.manager === "pending") return { label: "Manager approval", kind: "action" };
      return { label: "Insurance prior auth", kind: "ext" };
    case "created":          return { label: "Confirm to start", kind: "action" };
    case "invoiced":         return { label: "Patient payment", kind: "flow" };
    case "paid":             return { label: "Vendor to ship", kind: "flow" };
    case "out_for_delivery": return { label: "Delivery", kind: "deliver" };
    case "delivered":        return { label: "POD signature", kind: "flow" };
    case "rejected":         return { label: "Fix & resubmit", kind: "action" };
    default:                 return null;
  }
}

/* Catalog — used by searchable product dropdown + pricing */
const PRODUCTS = [
  { name: "Medi Arm Sleeve 20-30",               hcpcs: "A6545", cost: 42,  billable: 120, auth: false },
  { name: "Medi Custom Arm Sleeve 30-40",        hcpcs: "A6549", cost: 95,  billable: 260, auth: true,  approval: true, measure: true },
  { name: "Medi Compression Gauntlet 20-30",     hcpcs: "A6541", cost: 48,  billable: 130, auth: false },
  { name: "Silicone Breast Prosthesis",          hcpcs: "L8030", cost: 180, billable: 420, auth: true,  approval: true, measure: true },
  { name: "Jobst Mastectomy Bra",                hcpcs: "L8000", cost: 30,  billable: 85,  auth: false },
  { name: "Jobst Opaque Knee-High 20-30",        hcpcs: "A6530", cost: 36,  billable: 105, auth: false },
  { name: "Sigvaris Compression Stocking 20-30", hcpcs: "A6533", cost: 38,  billable: 110, auth: false },
];
function productByHcpcs(h) { return PRODUCTS.find(p => p.hcpcs === h); }
function productNeedsMeasure(h) { const p = productByHcpcs(h); return !!(p && p.measure); }
function orderNeedsMeasure(o) { return (o.items || []).some(it => productNeedsMeasure(it.hcpcs)); }

/* Patients — used by searchable patient dropdown */
const PATIENTS = [
  { name: "Maria Gonzalez", payer: "Medicare",         payerType: "insurance", memberId: "1EG4-TE5-MK72", dob: "Mar 14, 1958", address: "418 Linden Ave, Apt 2B, Sacramento, CA 95814", email: "maria.gonzalez@gmail.com", phone: "(916) 555-0148" },
  { name: "Susan Carter",   payer: "Aetna",            payerType: "insurance", memberId: "AET-5521-009",  dob: "Nov 30, 1971", address: "12 Maple Court, Folsom, CA 95630", email: "susan.carter@gmail.com", phone: "(916) 555-0192" },
  { name: "Linda Brooks",   payer: "UnitedHealthcare", payerType: "insurance", memberId: "UHC-908-44192", dob: "Jul 2, 1965",  address: "77 Calle Verde, Roseville, CA 95661", email: "linda.brooks@gmail.com", phone: "(916) 555-0173" },
  { name: "Donna Pierce",   payer: "Blue Cross",       payerType: "insurance", memberId: "BCBS-44-7781",  dob: "Feb 9, 1960",  address: "905 Oak Ridge Dr, Davis, CA 95616", email: "donna.pierce@gmail.com", phone: "(530) 555-0121" },
  { name: "Patricia Nolan", payer: "Self-pay",         payerType: "selfpay",   memberId: "—",            dob: "Aug 22, 1954", address: "230 Bluebird Ln, Elk Grove, CA 95624", email: "patricia.nolan@gmail.com", phone: "(916) 555-0164" },
];
const PAYERS = ["Medicare", "Aetna", "UnitedHealthcare", "Blue Cross", "Self-pay"];
const APPROVAL_LIST = ["A6549", "L8030"];   // HCPCS needing internal manager sign-off
function hcpcsNeedsApproval(h) { return APPROVAL_LIST.includes(h); }

/* ---- Agent pipeline (the real lifecycle) ---- */
const PIPELINE = [
  { key: "received",  label: "Order received",       base: "Parsed from therapist email" },
  { key: "measure",   label: "Measurements", base: "Required for custom-fit items" },
  { key: "authz",     label: "Waiting authorizations", base: "Manager sign-off · insurance prior auth", auth: true },
  { key: "invoice",   label: "Invoice sent",          base: "DocuSign + Stripe link" },
  { key: "payment",   label: "Payment received",      base: "Self-pay billed at MSRP" },
  { key: "vendor",    label: "Order sent to vendor",  base: "Drop-ship routed to vendor" },
  { key: "delivery",  label: "Out for delivery",      base: "In transit to patient" },
  { key: "delivered", label: "Delivered",             base: "Package received by patient" },
  { key: "pod",       label: "POD signed",            base: "Proof of delivery signed" },
  { key: "closed",    label: "Closed",                base: "Insurance billed · order complete" },
];
function tl(map) {
  return PIPELINE.map(s => {
    const o = map[s.key] || {};
    return {
      key: s.key, label: s.label,
      detail: o.detail !== undefined ? o.detail : s.base,
      time: o.time || "",
      state: o.state || "pending",
      auth: !!s.auth,
    };
  });
}

/* line-item helper */
function li(hcpcs, qty, owes, opts) {
  const p = productByHcpcs(hcpcs);
  return Object.assign({ name: p.name, hcpcs, qty, cost: p.cost, billable: p.billable, owes }, opts || {});
}

const ORDERS = [
  /* ---------------- ORD-1009 — NEW · agent-created, awaiting confirmation → manager approval ---------------- */
  {
    id: "ORD-1009", status: "created", createdVia: "email", aiCreated: true,
    received: { ts: new Date(2026,5,7,9,5).getTime(), label: "Jun 7, 9:05 AM" },
    measurements: { source: "Self-measured form (therapist)", taken: "Jun 7, 2026", values: [["Wrist","15 cm"],["Forearm","23 cm"],["Bicep","30 cm"],["Sleeve length","51 cm"]] },
    lastActivity: "4 min ago", stale: false, unseen: true,
    req: { measurement: true, managerApproval: true, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Donna Pierce", payer: "Blue Cross", payerType: "insurance", memberId: "BCBS-44-7781", dob: "Feb 9, 1960", address: "905 Oak Ridge Dr, Davis, CA 95616", email: "donna.pierce@gmail.com", phone: "(530) 555-0121", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6549", 1, 52, { ai: true }) ],
    notes: "The agent parsed this order from a therapist email and prepared everything, including the measurements. Accept to start — it will route to manager approval for the custom sleeve (A6549).",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Today \u00b7 09:05", detail: "Email from rachel.pt@northbayrehab.com" },
      measure:  { state: "done", time: "Today \u00b7 09:05", detail: "Measurements found & applied" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1010 — NEW · agent-created, awaiting confirmation → measurement form ---------------- */
  {
    id: "ORD-1010", status: "created", createdVia: "email", aiCreated: true,
    received: { ts: new Date(2026,5,7,8,40).getTime(), label: "Jun 7, 8:40 AM" },
    lastActivity: "29 min ago", stale: false, unseen: true,
    req: { measurement: true, managerApproval: true, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Linda Brooks", payer: "UnitedHealthcare", payerType: "insurance", memberId: "UHC-908-44192", dob: "Jul 2, 1965", address: "77 Calle Verde, Roseville, CA 95661", email: "linda.brooks@gmail.com", phone: "(916) 555-0173", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6549", 1, 52, { ai: true }) ],
    notes: "Demographics parsed from the email. This custom-fit sleeve needs measurements — accept to email the measurement form to the patient.",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Today \u00b7 08:40", detail: "Email from oncology rehab dept" },
      measure:  { state: "current", detail: "Custom-fit item needs measurements \u2014 accept to email the form" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1001 — manager approval pending (the star) ---------------- */
  {
    id: "ORD-1001", status: "waiting_auth", createdVia: "email",
    received: { ts: new Date(2026,5,7,8,14).getTime(), label: "Jun 7, 8:14 AM" },
    measurements: { source: "Self-measured form (therapist)", taken: "Jun 7, 2026", values: [["Wrist","16 cm"],["Forearm","24 cm"],["Bicep","31 cm"],["Sleeve length","52 cm"]] },
    lastActivity: "12 min ago", stale: false, unseen: true,
    req: { measurement: true, managerApproval: true, priorAuth: true },
    auth: { manager: "pending", prior: "approved" },
    patient: { name: "Maria Gonzalez", payer: "Medicare", payerType: "insurance", memberId: "1EG4-TE5-MK72", dob: "Mar 14, 1958", address: "418 Linden Ave, Apt 2B, Sacramento, CA 95814", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6549", 1, 52, { ai: true }), li("A6541", 1, 26, { ai: true }) ],
    notes: "Self-measured form on file. HCPCS A6549 is on the internal manager-approval list.",
    comments: [
      { author: "Alex Rivera", initials: "AR", time: "10 min ago", text: "Medicare prior auth already cleared. Just needs my sign-off on the custom sleeve before it goes out." },
    ],
    timeline: tl({
      received:  { state: "done", time: "Today · 08:14", detail: "Email from rachel.pt@northbayrehab.com" },
      measure:   { state: "done", time: "Today · 08:15", detail: "Measurements found & applied" },
      authz:     { state: "current", detail: "Prior auth approved · awaiting manager sign-off on A6549" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1004 — manager approval pending (data resolved, no prior auth) ---------------- */
  {
    id: "ORD-1004", status: "waiting_auth", createdVia: "email",
    received: { ts: new Date(2026,5,7,7,50).getTime(), label: "Jun 7, 7:50 AM" },
    measurements: { source: "Clinic measurement form", taken: "Jun 7, 2026", values: [["Wrist","15 cm"],["Forearm","23 cm"],["Bicep","29 cm"],["Sleeve length","50 cm"]] },
    lastActivity: "40 min ago", stale: false, unseen: true,
    req: { measurement: true, managerApproval: true, priorAuth: false },
    auth: { manager: "pending", prior: null },
    patient: { name: "Susan Carter", payer: "Aetna", payerType: "insurance", memberId: "AET-5521-009", dob: "Nov 30, 1971", address: "12 Maple Court, Folsom, CA 95630", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6549", 1, 52, { ai: true }) ],
    notes: "Demographics were missing from the first email; the agent followed up and now has everything. A6549 needs your sign-off.",
    comments: [],
    timeline: tl({
      received:  { state: "done", time: "Today · 07:50", detail: "Email from oncology rehab dept" },
      measure:   { state: "done", time: "Today · 08:33", detail: "Measurements on file" },
      authz:     { state: "current", detail: "No prior auth required by Aetna · awaiting manager sign-off on A6549" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1007 — Draft, missing data + measurement ---------------- */
  {
    id: "ORD-1007", status: "draft", createdVia: "email",
    received: { ts: new Date(2026,5,4,16,40).getTime(), label: "Jun 4, 4:40 PM" },
    lastActivity: "2 days ago", stale: true,
    req: { measurement: true, managerApproval: true, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: null, payer: null, payerType: "unknown", memberId: null, dob: null, address: null },
    items: [ li("A6549", 1, null, { ai: true, billable: null }) ],
    notes: "The therapist email was missing patient demographics and measurements. An email was sent to the therapist to collect them, and this was saved as a draft.",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Jun 4 · 16:40", detail: "Email from clinic intake form" },
      measure:  { state: "current", detail: "Patient data & measurements missing — emailed therapist to collect them" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1005 — Waiting prior auth (external, no manager action) ---------------- */
  {
    id: "ORD-1005", status: "waiting_auth", createdVia: "email",
    received: { ts: new Date(2026,5,6,7,30).getTime(), label: "Jun 6, 7:30 AM" },
    measurements: { source: "Therapist fitting confirmation", taken: "Jun 6, 2026", values: [["Band","36"],["Cup","C"],["Chest wall","14 cm"],["Drop","Moderate"]] },
    lastActivity: "5 hours ago", stale: false,
    req: { measurement: true, managerApproval: false, priorAuth: true },
    auth: { manager: null, prior: "pending" },
    patient: { name: "Linda Brooks", payer: "UnitedHealthcare", payerType: "insurance", memberId: "UHC-908-44192", dob: "Jul 2, 1965", address: "77 Calle Verde, Roseville, CA 95661", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("L8030", 1, 84, { ai: true }) ],
    notes: "L8030 requires prior authorization from UHC. Agent submitted the request and is polling the payer portal. No human action needed.",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Jun 6 · 07:30", detail: "Email from oncology rehab dept" },
      measure:  { state: "done", time: "Jun 6 · 07:31", detail: "Fitting confirmed by therapist" },
      authz:    { state: "current", detail: "Prior auth submitted to UHC · ref #PA-77140 · est. 24–48h" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "pending" },
      { name: "Patient invoice", desc: "DocuSign + Stripe", state: "pending" },
      { name: "Proof of delivery", desc: "Signed after delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1006 — Invoiced, awaiting payment ---------------- */
  {
    id: "ORD-1006", status: "invoiced", createdVia: "email",
    received: { ts: new Date(2026,5,6,9,40).getTime(), label: "Jun 6, 9:40 AM" },
    lastActivity: "3 hours ago", stale: false,
    req: { measurement: true, managerApproval: false, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Maria Gonzalez", payer: "Medicare", payerType: "insurance", memberId: "1EG4-TE5-MK72", dob: "Mar 14, 1958", address: "418 Linden Ave, Apt 2B, Sacramento, CA 95814", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6533", 1, 22, { ai: true }) ],
    notes: "Documents generated and invoice delivered. The agent is waiting on the Stripe payment webhook — no human action needed.",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Jun 6 · 09:40" },
      measure:  { state: "done", time: "Jun 6 · 09:41", detail: "On file" },
      authz:    { state: "skipped", detail: "No authorizations required" },
      invoice:  { state: "done", time: "Jun 6 · 09:44", detail: "Sent via DocuSign + Stripe" },
      payment:  { state: "current", detail: "Awaiting Stripe payment webhook" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
      { name: "Patient invoice", desc: "Sent · awaiting payment", state: "Sent", stateCls: "s-blue" },
      { name: "Proof of delivery", desc: "Awaits delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1002 — Paid, vendor placing order ---------------- */
  {
    id: "ORD-1002", status: "paid", createdVia: "email",
    received: { ts: new Date(2026,5,5,10,2).getTime(), label: "Jun 5, 10:02 AM" },
    lastActivity: "1 hour ago", stale: false,
    req: { measurement: true, managerApproval: false, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Susan Carter", payer: "Aetna", payerType: "insurance", memberId: "AET-5521-009", dob: "Nov 30, 1971", address: "12 Maple Court, Folsom, CA 95630", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6545", 2, 40, { ai: true }) ],
    notes: "No prior auth or manager approval needed. Payment cleared; the agent notified the vendor and is waiting for them to ship.",
    comments: [],
    timeline: tl({
      received: { state: "done", time: "Jun 5 · 10:02" },
      measure:  { state: "done", time: "Jun 5 · 10:03", detail: "On file" },
      authz:    { state: "skipped", detail: "No authorizations required" },
      invoice:  { state: "done", time: "Jun 5 · 10:06", detail: "Sent via DocuSign + Stripe" },
      payment:  { state: "done", time: "Today · 13:11", detail: "Stripe webhook: paid $40.00" },
      vendor:   { state: "current", detail: "Vendor notified — awaiting Medi to ship the drop-ship order" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
      { name: "Patient invoice", desc: "Paid $40.00", state: "Paid", stateCls: "s-indigo" },
      { name: "Proof of delivery", desc: "Awaits delivery", state: "pending" },
    ],
  },

  /* ---------------- ORD-1008 — Out for delivery ---------------- */
  {
    id: "ORD-1008", status: "out_for_delivery", createdVia: "email",
    received: { ts: new Date(2026,5,3,14,20).getTime(), label: "Jun 3, 2:20 PM" },
    lastActivity: "20 min ago", stale: false, unseen: true,
    req: { measurement: true, managerApproval: false, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Linda Brooks", payer: "UnitedHealthcare", payerType: "insurance", memberId: "UHC-908-44192", dob: "Jul 2, 1965", address: "77 Calle Verde, Roseville, CA 95661", aiName: true, aiIns: true, aiAddr: true },
    items: [ li("A6530", 1, 21, { ai: true }) ],
    notes: "Paid and drop-shipped. The carrier is in transit; the agent is tracking it and will close the order once the POD is signed.",
    comments: [],
    timeline: tl({
      received:  { state: "done", time: "Jun 3 · 14:20" },
      measure:   { state: "done", time: "Jun 3 · 14:21", detail: "On file" },
      authz:     { state: "skipped", detail: "No authorizations required" },
      invoice:   { state: "done", time: "Jun 3 · 14:25", detail: "Sent via DocuSign + Stripe" },
      payment:   { state: "done", time: "Jun 3 · 18:02", detail: "Stripe webhook: paid $21.00" },
      vendor:    { state: "done", time: "Jun 3 · 18:03", detail: "Drop-shipped by Jobst" },
      delivery:  { state: "current", detail: "In transit · FedEx 7741 2290 5530 · est. delivery tomorrow" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
      { name: "Patient invoice", desc: "Paid $21.00", state: "Paid", stateCls: "s-indigo" },
      { name: "Proof of delivery", desc: "Sent — awaiting signature", state: "Out", stateCls: "s-cyan" },
    ],
  },

  /* ---------------- ORD-1003 — Closed (self-pay) ---------------- */
  {
    id: "ORD-1003", status: "closed", createdVia: "manual",
    received: { ts: new Date(2026,5,2,11,20).getTime(), label: "Jun 2, 11:20 AM" },
    lastActivity: "Yesterday", stale: false,
    req: { measurement: true, managerApproval: false, priorAuth: false },
    auth: { manager: null, prior: null },
    patient: { name: "Patricia Nolan", payer: "Self-pay", payerType: "selfpay", memberId: "—", dob: "Aug 22, 1954", address: "230 Bluebird Ln, Elk Grove, CA 95624", aiName: false, aiIns: false, aiAddr: false },
    items: [ li("L8000", 1, 85, { ai: false, selfpay: true }) ],
    notes: "Self-pay order priced at MSRP. Created manually, then flowed through the agent end-to-end: paid, drop-shipped, POD signed and billing closed.",
    comments: [
      { author: "Alex Rivera", initials: "AR", time: "Yesterday", text: "Patient called to confirm delivery — all good. Closing out." },
    ],
    timeline: tl({
      received:  { state: "done", time: "Jun 2 · 11:20", detail: "Created manually by Alex Rivera" },
      measure:   { state: "done", time: "Jun 2 · 11:21", detail: "On file" },
      authz:     { state: "skipped", detail: "Self-pay — no authorizations required" },
      invoice:   { state: "done", time: "Jun 2 · 11:24", detail: "Sent via DocuSign + Stripe" },
      payment:   { state: "done", time: "Jun 2 · 15:09", detail: "Stripe webhook: paid $85.00" },
      vendor:    { state: "done", time: "Jun 2 · 15:10", detail: "Drop-shipped by Jobst" },
      delivery:  { state: "done", time: "Jun 4 · 09:30", detail: "In transit" },
      delivered: { state: "done", time: "Jun 4 · 13:30", detail: "Delivered to patient" },
      pod:       { state: "done", time: "Jun 5 · 10:48", detail: "DocuSign webhook: POD signed" },
      closed:    { state: "done", time: "Jun 5 · 10:48", detail: "Insurance billing triggered — order closed" },
    }),
    docs: [
      { name: "Encounter form", desc: "Internal summary", state: "Generated", stateCls: "s-green" },
      { name: "Patient invoice", desc: "Paid $85.00", state: "Paid", stateCls: "s-indigo" },
      { name: "Proof of delivery", desc: "Signed Jun 5", state: "Signed", stateCls: "s-green" },
    ],
  },
];
function getOrder(id) { return ORDERS.find(o => o.id === id); }

/* sort by attention: manager-approval-pending first, then drafts/rejected,
   then external waits, then everything flowing, done last */
function sortedOrders(list) {
  return [...list].sort((a, b) => attnRank(a) - attnRank(b));
}
function attnRank(o) {
  if (o.status === "waiting_auth" && o.auth && o.auth.manager === "pending") return 0;
  if (o.status === "created") return 0.4;   // fresh agent orders surface near the top
  return STATUS[o.status].rank;
}
function receivedTs(o) { return (o.received && o.received.ts) || 0; }

/* ---- Sorting: default newest-received first, plus user choices ---- */
const SORT_MODES = {
  newest:    { label: "Newest first",    cmp: (a, b) => receivedTs(b) - receivedTs(a) },
  oldest:    { label: "Oldest first",    cmp: (a, b) => receivedTs(a) - receivedTs(b) },
  attention: { label: "Needs attention", cmp: (a, b) => (attnRank(a) - attnRank(b)) || (receivedTs(b) - receivedTs(a)) },
  status:    { label: "Status",          cmp: (a, b) => (STATUS[a.status].rank - STATUS[b.status].rank) || (receivedTs(b) - receivedTs(a)) },
};
function sortOrdersBy(list, mode) {
  const m = SORT_MODES[mode] || SORT_MODES.newest;
  return [...list].sort(m.cmp);
}

/* ---- Filters: four prioritised cards + secondary chips ---- */
const FILTERS = {
  attention: { label: "Needs attention",  icon: "alert",   tone: "red",    match: needsAttention },
  approval:  { label: "Needs approval",   icon: "gavel",   tone: "yellow", match: o => o.status === "waiting_auth" && o.auth && o.auth.manager === "pending" },
  draft:     { label: "Missing info",     icon: "form",    tone: "orange", match: o => o.status === "draft" },
  new:       { label: "New",              icon: "sparkle", tone: "teal",   match: o => o.status === "created" },
  all:       { label: "All orders",       icon: "layers",  tone: "slate",  match: () => true },
  prior:     { label: "Prior auth",       icon: "shield",  tone: "blue",   match: o => o.status === "waiting_auth" && (!o.auth || o.auth.manager !== "pending") },
  invoiced:  { label: "Awaiting payment", icon: "card",    tone: "blue",   match: o => o.status === "invoiced" },
  paid:      { label: "With vendor",      icon: "truck",   tone: "indigo", match: o => o.status === "paid" },
  shipping:  { label: "In delivery",      icon: "truck",   tone: "cyan",   match: o => o.status === "out_for_delivery" || o.status === "delivered" },
  closed:    { label: "Closed",           icon: "check",   tone: "green",  match: o => o.status === "closed" },
};
const PRIMARY = ["attention", "new", "approval", "draft"];
const SECONDARY = ["all", "prior", "invoiced", "paid", "shipping", "closed"];
function filterCount(key) { return ORDERS.filter(FILTERS[key].match).length; }

/* ---- Notifications: ONLY action-required (missing info · approval needed) ---- */
function buildNotifications() {
  const items = [];
  ORDERS.forEach(o => {
    if (o.status === "created") {
      items.push({ order: o.id, kind: "confirm", text: `<b>${o.patient.name || "New order"}</b> · agent order to confirm`, chip: `${o.items[0].hcpcs} · ${o.items[0].name}`, time: o.lastActivity });
    } else if (o.status === "waiting_auth" && o.auth && o.auth.manager === "pending") {
      items.push({ order: o.id, kind: "approval", text: `<b>${o.patient.name}</b> · order needs your approval`, chip: `${o.items[0].hcpcs} · ${o.items[0].name}`, time: o.lastActivity });
    } else if (o.status === "draft") {
      items.push({ order: o.id, kind: "data", text: `<b>${o.patient.name || "Incomplete order"}</b> · missing information`, chip: o.patient.name ? "Measurements needed" : "Patient data needed", time: o.lastActivity });
    }
  });
  return items;
}
