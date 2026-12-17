"use strict";

const levelOptions = [["unassigned", "Non attribué"], ["beginner", "Débutant"],
  ["developing", "En progression"], ["advanced", "Avancé"]];
const statusOptions = [["", "À confirmer"], ["active", "Actif"], ["trial", "Essai"]];
const stateLabels = {ready: "Prêt", blocked: "Bloqué", needsReview: "À revoir", excluded: "Exclu et revu"};
const monthColumns = "KLMNOP";

function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && value >= "0001-01-01" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function validName(value) {
  return typeof value === "string" && value.trim().length > 0 && Array.from(value.trim()).length <= 160
    && !/[\x00-\x1f]/.test(value);
}

function normalizePhone(value, country) {
  if (!value.trim()) return null;
  if (!/^\+?[\d .()-]+$/.test(value.trim())) throw Error("Choisir un seul numéro principal confirmé. Les cellules composées restent conservées dans la source.");
  let phone = value.replace(/[ .()-]/g, "");
  if (phone.startsWith("00")) phone = "+" + phone.slice(2);
  if (/^\d{8}$/.test(phone)) {
    if (country !== "TN") throw Error("Confirmer le pays Tunisie pour conserver ce numéro local.");
    phone = "+216" + phone;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) throw Error("Saisir un téléphone international valide ou conserver le contact sans téléphone.");
  return phone;
}

function sourceMarker(source, column) {
  const raw = source.cells[column]?.raw;
  if (raw === null || raw === undefined) return {raw: null, status: "blank"};
  const status = {P: "paid", A: "pending", NP: "unpaid", "-": "unknown"}[raw.trim().toUpperCase()];
  return {raw, status: status || "invalid"};
}

function paymentPlan(review, source, decision) {
  const approvedCells = review.ownerApprovals?.preStartPayment?.cells || [];
  return Array.from(monthColumns, (column, index) => {
    const marker = sourceMarker(source, column);
    const month = index + 6;
    const nextMonth = `2026-${String(month + 1).padStart(2, "0")}-01`;
    const preStart = validDate(decision.startsOn) && decision.startsOn >= nextMonth;
    const approvedExclusion = approvedCells.includes(column + source.row);
    const conflict = approvedCells.length > 0 && approvedExclusion !== preStart;
    return {...marker, cell: column + source.row, month, selected: !preStart,
      conflict, permitted: !preStart || (marker.status === "unknown" && review.preStartPolicy === "exclude_pre_start")};
  });
}

function assessRow(review, source) {
  const decision = review.decisions[source.row] || {};
  const required = [], confirmation = [], optional = [];
  const add = (list, code, message) => list.push({code, message});
  if (decision.decision === "exclude" && decision.reviewed === true) {
    return {row: source.row, state: "excluded", required, confirmation, optional, payments: []};
  }
  if (!["beginner", "developing", "advanced"].includes(decision.level))
    add(required, "level", "Choisir un niveau évalué. Le schéma actuel exige un niveau attribué.");
  if (!["active", "trial"].includes(decision.status))
    add(required, "status", "Confirmer le statut d’inscription actif ou essai.");
  if (!validName(decision.displayName)) add(required, "name", "Saisir un nom utilisable de 1 à 160 caractères.");
  if ((source.issues || []).some(issue => ["invalid_plan", "invalid_payment_marker", "invalid_document_marker", "invalid_start_date"].includes(issue)))
    add(required, "mapping", "Une valeur source nécessite une correction du mapping avant compilation.");
  if (source.issues?.includes("missing_swimmer_identity") && !decision.identityConfirmed)
    add(confirmation, "identity", "Confirmer l’identité incomplète ou le nom disponible sans inventer de complément.");
  if ((source.duplicateRows?.length || source.issues?.includes("duplicate_swimmer_candidate")) && !decision.duplicateConfirmed)
    add(confirmation, "duplicate", "Comparer les identités proches, puis confirmer leur conservation séparée ou exclure explicitement une ligne.");
  if (decision.birthDate) {
    if (!validDate(decision.birthDate) || decision.birthDate > review.referenceDate)
      add(required, "birthDate", "Corriger la date de naissance ou la laisser inconnue. Elle ne peut pas être future.");
  } else if (source.issues?.includes("ambiguous_birth_date") && !decision.birthUnknownApproved) {
    add(confirmation, "birthUnknown", "Date source ambiguë. Confirmer une date ou cocher l’acceptation d’une date inconnue.");
  } else add(optional, "birthOptional", "Date de naissance inconnue autorisée par le schéma.");
  if (validDate(decision.birthDate) && source.cells.D?.raw) {
    const birth = new Date(decision.birthDate), reference = new Date(review.referenceDate);
    const beforeBirthday = reference.getUTCMonth() < birth.getUTCMonth()
      || (reference.getUTCMonth() === birth.getUTCMonth() && reference.getUTCDate() < birth.getUTCDate());
    const age = reference.getUTCFullYear() - birth.getUTCFullYear() - Number(beforeBirthday);
    if (Number(source.cells.D.raw) !== age)
      add(optional, "sourceAge", "L’âge source diffère de l’âge calculé à la date de revue. La référence du classeur est inconnue. Conserver l’original sans déduire une autre naissance.");
  }
  if (decision.startsOn && !validDate(decision.startsOn))
    add(required, "startsOn", "Corriger la date de début au format AAAA-MM-JJ ou choisir un début inconnu.");
  if (!decision.startsOn && !decision.unknownStartApproved)
    add(confirmation, "startUnknown", "Confirmer le début ou accepter explicitement un début inconnu, sans le déduire des paiements.");
  else if (!decision.startsOn) add(optional, "startOptional", "Début inconnu explicitement accepté.");
  if (!["keep", "omit"].includes(decision.contactAction))
    add(confirmation, "contactAction", "Choisir conserver ou omettre le contact tuteur. Les coordonnées sont facultatives.");
  if ((source.cells.F?.raw || "").includes("/"))
    add(optional, "compoundSource", "Le téléphone source contient plusieurs numéros. Choisir un seul numéro si vous le conservez, ou laisser le téléphone importé vide. La cellule originale reste intacte.");
  if (decision.contactAction === "keep") {
    if (!validName(decision.contactName)) add(required, "contactName", "Un contact conservé doit avoir un nom. Vous pouvez aussi omettre le contact.");
    try {
      if (!normalizePhone(decision.contactPhone || "", review.phoneCountry))
        add(optional, "phoneOptional", "Contact nommé conservé sans téléphone. Cette omission est autorisée.");
    } catch (error) { add(confirmation, "phone", error.message); }
  } else add(optional, "contactOptional", "Le contact tuteur peut être omis. Aucun lien Parent vérifié n’est créé.");
  if (review.preStartPolicy !== "exclude_pre_start")
    add(confirmation, "policy", "La politique d’exclusion des tirets approuvée doit être conservée.");
  const payments = paymentPlan(review, source, decision);
  if (payments.some(payment => payment.status === "invalid"))
    add(required, "paymentMarker", "Un marqueur de paiement source ne possède pas de mapping approuvé.");
  if (payments.some(payment => !payment.permitted || payment.conflict))
    add(confirmation, "paymentDates", "Le début proposé contredit les exclusions approuvées ou écarte un autre marqueur. Réconcilier les dates et obtenir une nouvelle décision si nécessaire.");
  if (decision.decision !== "include") add(confirmation, "decision", "Choisir Inclure, ou Exclure pour écarter explicitement cette ligne.");
  if (decision.reviewed !== true) add(confirmation, "reviewed", "Cocher Ligne revue après vérification.");
  const state = required.length ? "blocked" : confirmation.length ? "needsReview" : "ready";
  return {row: source.row, state, required, confirmation, optional, payments};
}

function summarize(review) {
  const rows = review.originalRows.map(source => assessRow(review, source));
  const ready = rows.filter(row => row.state === "ready");
  const readySources = review.originalRows.filter(source => ready.some(row => row.row === source.row));
  const contacts = readySources.filter(source => review.decisions[source.row].contactAction === "keep").length;
  const plans = new Set(readySources.map(source => Number(source.cells.H?.raw)));
  const originalStates = {paid: 0, pending: 0, unpaid: 0, unknown: 0, blank: 0, invalid: 0};
  const selectedStates = {...originalStates};
  for (const source of review.originalRows) for (const column of monthColumns) originalStates[sourceMarker(source, column).status]++;
  for (const row of ready) for (const payment of row.payments) if (payment.selected) selectedStates[payment.status]++;
  const allContacts = review.originalRows.filter(source => Boolean(source.cells.E?.raw?.trim())).length;
  const fullStates = {...originalStates};
  let approvedExcluded = 0;
  const approvedCells = review.ownerApprovals?.preStartPayment?.cells || [];
  for (const source of review.originalRows) for (const column of monthColumns) {
    if (approvedCells.includes(column + source.row)) { fullStates[sourceMarker(source, column).status]--; approvedExcluded++; }
  }
  const fullSourceProjection = {swimmers: rows.length, privateDetails: rows.length, guardians: allContacts,
    guardianLinks: allContacts, plans: new Set(review.originalRows.map(source => Number(source.cells.H?.raw))).size,
    subscriptions: rows.length, documents: rows.length * 2, monthlyObservations: rows.length * 6 - approvedExcluded,
    paymentEvidence: rows.length * 6, sourceLinks: rows.length * 2 + allContacts, verifiedParentLinks: 0, authUsers: 0};
  return {format: "shark-readiness-v1", sourceSha256: review.source.sha256, executionAuthorized: false,
    ready: ready.length, blocked: rows.filter(row => row.state === "blocked").length,
    needsReview: rows.filter(row => row.state === "needsReview").length,
    excluded: rows.filter(row => row.state === "excluded").length,
    reviewed: Object.values(review.decisions).filter(decision => decision.reviewed === true).length,
    fullSourceProjection, fullSourcePaymentStates: fullStates,
    sourceRows: rows.length, sourcePaymentEvidence: rows.length * 6, originalStates, selectedStates,
    expected: {swimmers: ready.length, privateDetails: ready.length, guardians: contacts, guardianLinks: contacts,
      plans: plans.size, subscriptions: ready.length, documents: ready.length * 2,
      monthlyObservations: Object.values(selectedStates).reduce((a, b) => a + b, 0),
      paymentEvidence: rows.length * 6, sourceLinks: ready.length * 2 + contacts, verifiedParentLinks: 0, authUsers: 0}, rows};
}

function validateLoaded(loaded, original) {
  if (loaded.format !== original.format || JSON.stringify(loaded.source) !== JSON.stringify(original.source)
    || loaded.referenceDate !== original.referenceDate
    || JSON.stringify(loaded.originalRows) !== JSON.stringify(original.originalRows)
    || !loaded.decisions || Object.keys(loaded.decisions).sort().join() !== Object.keys(original.decisions).sort().join())
    throw Error("Source ou format différent.");
  const textKeys = ["decision", "displayName", "level", "status", "birthDate", "startsOn", "contactAction", "contactName", "contactPhone", "ownerNote"];
  const boolKeys = ["reviewed", "birthUnknownApproved", "unknownStartApproved", "identityConfirmed", "duplicateConfirmed"];
  for (const decision of Object.values(loaded.decisions)) {
    if (!decision || textKeys.some(key => typeof decision[key] !== "string") || boolKeys.some(key => typeof decision[key] !== "boolean"))
      throw Error("Décisions incomplètes ou invalides.");
  }
  if (original.ownerApprovals?.preStartPayment?.approved) {
    loaded.preStartPolicy = original.preStartPolicy;
    loaded.ownerApprovals = structuredClone(original.ownerApprovals);
  }
  return loaded;
}

globalThis.SharkReview = {assessRow, summarize, normalizePhone, validateLoaded};

if (typeof document !== "undefined") {
  const original = JSON.parse(document.getElementById("source").textContent);
  let review = structuredClone(original);
  globalThis.getOwnerReview = () => review;
  const $ = id => document.getElementById(id);
  let dirty = false;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function field(container, row, key, title, options, type = "text", prefix = "r") {
    const label = element("label", title);
    const input = document.createElement(options ? "select" : "input");
    input.id = prefix + row + "-" + key;
    input.dataset.key = key;
    input.dataset.row = String(row);
    if (options) for (const [value, text] of options) {
      const option = element("option", text);
      option.value = value;
      input.append(option);
    }
    else input.type = type;
    if (type === "checkbox") { input.checked = Boolean(review.decisions[row][key]); label.className = "check"; }
    else input.value = review.decisions[row][key] ?? "";
    input.addEventListener("change", () => {
      review.decisions[row][key] = type === "checkbox" ? input.checked : input.value;
      dirty = true;
      $("status").textContent = "Modifications à enregistrer dans le fichier JSON privé.";
      update();
    });
    label.append(input);
    container.append(label);
  }

  function readableSourceDate(cell) {
    if (!cell?.raw) return "Inconnue";
    const serial = Number(cell.raw);
    if (cell.date_style && cell.kind === "n" && Number.isInteger(serial) && serial > 60 && serial < 2958466) {
      const day = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
      return day.toISOString().slice(0, 10);
    }
    return cell.raw;
  }

  function comparison(container, source) {
    if (!source.duplicateRows?.length) return;
    const block = element("div", undefined, "comparison scroll");
    const table = element("table");
    table.append(element("caption", "Comparaison des identités proches · valeurs originales"));
    const head = element("tr");
    for (const title of ["Ligne", "Prénom / nom", "Naissance brute", "Tuteur", "Téléphone brut"]) head.append(element("th", title));
    table.append(head);
    for (const row of [source.row, ...source.duplicateRows]) {
      const other = review.originalRows.find(candidate => candidate.row === row);
      if (!other) continue;
      const tr = element("tr");
      for (const text of [row, [other.cells.B?.raw, other.cells.C?.raw].filter(Boolean).join(" "),
        readableSourceDate(other.cells.G), other.cells.E?.raw || "Absent", other.cells.F?.raw || "Absent"]) tr.append(element("td", text));
      table.append(tr);
    }
    block.append(table, element("p", "Des noms proches peuvent appartenir à des personnes différentes. Vérifier les identités avant toute exclusion. Les dates Excel numériques restent visibles dans les valeurs originales."));
    container.append(block);
  }

  function build() {
    $("country").value = review.phoneCountry || "";
    $("policy").value = review.preStartPolicy;
    $("policy").disabled = Boolean(original.ownerApprovals?.preStartPayment?.approved);
    $("policyDecision").textContent = "Décision propriétaire approuvée — 12 tirets avant début exclus, 186 preuves conservées. Projection du classeur complet après revue — 174 mois opérationnels.";
    $("directory").replaceChildren();
    $("rows").replaceChildren();
    for (const source of review.originalRows) {
      const row = source.row;
      const tr = element("tr");
      tr.dataset.row = row;
      tr.append(element("td", row));
      const name = element("td"); name.dataset.name = row; tr.append(name);
      const level = element("td"); field(level, row, "level", "Niveau", levelOptions, "text", "t"); tr.append(level);
      const status = element("td"); field(status, row, "status", "Inscription", statusOptions, "text", "t"); tr.append(status);
      const state = element("td"); state.dataset.state = row; tr.append(state);
      const action = element("td"), button = element("button", "Revoir"); button.type = "button";
      button.setAttribute("aria-label", "Revoir la ligne Excel " + row);
      button.addEventListener("click", () => { const card = $("card" + row); card.open = true; card.scrollIntoView({block: "start"}); card.querySelector("summary").focus(); });
      action.append(button); tr.append(action); $("directory").append(tr);

      const card = element("details", undefined, "row"); card.id = "card" + row; card.dataset.row = row;
      card.append(element("summary"));
      const validation = element("div", undefined, "validation"); validation.id = "validation" + row;
      validation.setAttribute("aria-live", "polite"); card.append(validation);
      card.append(element("p", `Source tuteur — ${source.cells.E?.raw || "Absent"} · Téléphone source — ${source.cells.F?.raw || "Absent"} · Naissance source — ${readableSourceDate(source.cells.G)} · Début source — ${readableSourceDate(source.cells.Q)}`, "muted"));
      const grid = element("div", undefined, "grid"); card.append(grid);
      field(grid, row, "decision", "Décision", [["hold", "En attente"], ["include", "Inclure après revue"], ["exclude", "Exclure, conserver la preuve"]]);
      field(grid, row, "displayName", "Nom à importer · obligatoire");
      field(grid, row, "level", "Niveau évalué · obligatoire", levelOptions);
      field(grid, row, "status", "Inscription · obligatoire", statusOptions);
      field(grid, row, "birthDate", "Naissance · facultative", null, "date");
      field(grid, row, "birthUnknownApproved", "Accepter la date ambiguë comme inconnue", null, "checkbox");
      field(grid, row, "startsOn", "Début d’abonnement confirmé", null, "date");
      field(grid, row, "unknownStartApproved", "Accepter explicitement un début inconnu", null, "checkbox");
      field(grid, row, "contactAction", "Contact tuteur · facultatif", [["hold", "Choisir conserver ou omettre"], ["keep", "Conserver un contact nommé"], ["omit", "Omettre le contact pour cet import"]]);
      field(grid, row, "contactName", "Nom du contact, si conservé");
      field(grid, row, "contactPhone", "Un téléphone confirmé · facultatif", null, "tel");
      if (source.issues?.includes("missing_swimmer_identity")) field(grid, row, "identityConfirmed", "Identité incomplète vérifiée", null, "checkbox");
      if (source.duplicateRows?.length || source.issues?.includes("duplicate_swimmer_candidate")) field(grid, row, "duplicateConfirmed", "Identités comparées, conservation séparée confirmée", null, "checkbox");
      field(grid, row, "ownerNote", "Note privée de décision");
      field(grid, row, "reviewed", "Ligne revue par le propriétaire", null, "checkbox");
      comparison(card, source);
      const raw = element("details"); raw.append(element("summary", "Valeurs originales immuables · A à Q, ligne " + row));
      const wrap = element("div", undefined, "scroll"), table = element("table", undefined, "raw");
      const head = element("tr"); for (const label of ["Cellule", "Valeur brute", "Type"]) head.append(element("th", label)); table.append(head);
      for (const column of "ABCDEFGHIJKLMNOPQ") {
        const cell = source.cells[column] || {raw: null, kind: "absente"};
        const line = element("tr");
        for (const value of [column + row, cell.raw === null ? "[cellule vide]" : cell.raw, cell.kind + (cell.date_style ? " / date Excel" : "")]) line.append(element("td", value));
        table.append(line);
      }
      wrap.append(table); raw.append(wrap); card.append(raw); $("rows").append(card);
    }
    update();
  }

  function update() {
    const report = summarize(review);
    $("progress").max = report.sourceRows; $("progress").value = report.reviewed;
    $("progressText").textContent = `${report.reviewed} / ${report.sourceRows} lignes cochées revues · ${report.ready} prêtes · ${report.blocked + report.needsReview} encore non résolues · ${report.excluded} exclues et revues.`;
    $("totals").textContent = `${report.ready} prêtes · ${report.blocked} bloquées par des informations obligatoires · ${report.needsReview} à confirmer · ${report.sourcePaymentEvidence} observations source conservées.`;
    let shown = 0;
    for (const result of report.rows) {
      const row = result.row, decision = review.decisions[row];
      const visible = $("filter").value === "all" || $("filter").value === result.state;
      if (visible) shown++;
      $("directory").querySelector(`[data-row="${row}"]`).hidden = !visible;
      $("card" + row).hidden = !visible;
      document.querySelector(`[data-name="${row}"]`).textContent = decision.displayName;
      const state = document.querySelector(`[data-state="${row}"]`);
      state.replaceChildren(element("strong", stateLabels[result.state], result.state));
      const messages = [...result.required, ...result.confirmation];
      if (messages.length) {
        state.append(element("small", `${result.required.length} obligatoires · ${result.confirmation.length} à confirmer`));
        state.append(element("small", messages[0].message));
      }
      $("card" + row).querySelector("summary").textContent = `Ligne ${row} — ${decision.displayName} · ${stateLabels[result.state]}`;
      const validation = $("validation" + row); validation.replaceChildren();
      for (const [key, title, className] of [["required", "OBLIGATOIRE", "required"], ["confirmation", "À CONFIRMER", "confirmation"], ["optional", "FACULTATIF", "optional"]]) {
        if (!result[key].length) continue;
        const block = element("div", undefined, className); block.append(element("h3", title));
        const list = element("ul"); for (const item of result[key]) list.append(element("li", item.message)); block.append(list); validation.append(block);
      }
      if (result.state === "ready") validation.append(element("p", "Ligne prête selon les décisions saisies. Le compilateur vérifiera également les identifiants et les cellules originales.", "ready"));
      for (const input of document.querySelectorAll(`[data-row="${row}"][data-key]`)) {
        const value = decision[input.dataset.key];
        if (input.type === "checkbox") input.checked = Boolean(value); else input.value = value ?? "";
      }
    }
    $("filterCount").textContent = `${shown} / ${report.sourceRows} lignes affichées.`;
    $("reconciliation").textContent = `Source complète — ${report.sourceRows} nageurs, ${report.sourcePaymentEvidence} marqueurs — ${report.originalStates.paid} payés, ${report.originalStates.pending} en attente, ${report.originalStates.unpaid} impayés, ${report.originalStates.unknown} inconnus, ${report.originalStates.blank} vides.`;
    $("counts").replaceChildren();
    const labels = {swimmers: "Nageurs", privateDetails: "Fiches privées", guardians: "Contacts tuteurs", guardianLinks: "Liens de contact non vérifiés", plans: "Formules", subscriptions: "Abonnements", documents: "Observations de documents", monthlyObservations: "Observations mensuelles opérationnelles", paymentEvidence: "Preuves de paiement originales", sourceLinks: "Liens de provenance", verifiedParentLinks: "Liens Parent vérifiés", authUsers: "Comptes utilisateurs"};
    for (const [key, label] of Object.entries(labels)) { const tr = element("tr"); tr.append(element("td", label), element("td", report.expected[key]), element("td", report.fullSourceProjection[key])); $("counts").append(tr); }
    $("paymentCounts").textContent = `Pour les lignes prêtes — ${report.selectedStates.paid} payés, ${report.selectedStates.pending} en attente, ${report.selectedStates.unpaid} impayés, ${report.selectedStates.unknown} inconnus, ${report.selectedStates.blank} vides. Les 12 tirets approuvés restent exclus.`;
    $("batchWarning").textContent = report.ready === report.sourceRows ? "Toutes les lignes sont prêtes pour la compilation locale du candidat." : "Les seules lignes prêtes peuvent former un lot partiel. Les lignes en attente restent différées. La compilation locale et une approbation d’exécution restent nécessaires.";
  }

  function download(value, filename) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], {type: "application/json"}));
    const link = element("a"); link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  $("save").addEventListener("click", () => { download(review, "OWNER-REVIEW.private.json"); dirty = false; $("status").textContent = "Téléchargement JSON demandé. Conserver le fichier dans le dossier privé et vérifier sa présence avant de fermer."; });
  $("saveReadiness").addEventListener("click", () => download(summarize(review), "IMPORT-READINESS.private.json"));
  $("load").addEventListener("change", async event => {
    try {
      const file = event.target.files[0]; if (!file) return;
      const loaded = validateLoaded(JSON.parse(await file.text()), original);
      review = loaded; build(); dirty = false;
      $("status").textContent = "Décisions reprises. La politique approuvée des 12 exclusions est conservée.";
    } catch { $("status").textContent = "Fichier refusé. Choisir une revue JSON complète du même classeur avec les cellules originales intactes."; }
    event.target.value = "";
  });
  $("country").addEventListener("change", () => { review.phoneCountry = $("country").value || null; dirty = true; update(); });
  $("policy").addEventListener("change", () => { review.preStartPolicy = $("policy").value; dirty = true; update(); });
  $("filter").addEventListener("change", update);
  window.addEventListener("beforeunload", event => { if (dirty) { event.preventDefault(); event.returnValue = ""; } });
  build();
}
