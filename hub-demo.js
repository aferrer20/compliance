/* Compliance Hub · demo mode (?demo=1). An in-memory stand-in for the compliance-hub function and the desk
   tables, with the same release rules as the database guards, so the whole flow can be clicked through.
   Everything here is SAMPLE DATA: a fictional client, and OEM document requirements and stock that are
   placeholders, not real terms or real inventory. */
(function () {
  'use strict';
  var today = new Date();
  function d(days) { var x = new Date(today.getTime() + days * 864e5); return x.toISOString().slice(0, 10); }
  function ts(mins) { return new Date(today.getTime() - mins * 6e4).toISOString(); }
  function id(p) { return p + '-' + Math.random().toString(36).slice(2, 10); }
  function ref(p) { return p + '-' + Math.random().toString(36).slice(2, 10).toUpperCase().slice(0, 8); }
  function fakeHash() { var s = ''; for (var i = 0; i < 64; i++) s += '0123456789abcdef'[Math.floor(Math.random() * 16)]; return s; }

  var CATEGORIES = [
    { key: 'entity', label: 'Company and registration' },
    { key: 'ownership', label: 'Ownership, management and board' },
    { key: 'transaction', label: 'Order details and rollout schedule' },
    { key: 'end_use', label: 'End user, workloads and end use' },
    { key: 'site', label: 'Data center and networking' },
    { key: 'screening', label: 'Export screening answers' },
    { key: 'financial', label: 'Funding and financial references' },
    { key: 'tax', label: 'Tax forms and certificates' },
    { key: 'insurance', label: 'Insurance certificates' },
    { key: 'identity', label: 'Owner identity documents', restricted: true },
    { key: 'documents', label: 'Other compliance documents' }
  ];
  var DOC_TYPES = [
    ['registrations', 'Corporate registrations', 'entity', false, 12], ['good_standing', 'Certificate of good standing', 'entity', false, 6],
    ['ownershipDoc', 'Ownership and management structure', 'ownership', false, 12], ['board', 'Board of directors', 'ownership', false, 12],
    ['ids', 'Government ID for each owner of 25% or more', 'identity', true, null], ['tax_form', 'Tax form (W-9, W-8BEN-E or local equivalent)', 'tax', false, 36],
    ['resale_cert', 'Resale or tax exemption certificate', 'tax', false, 12], ['pof', 'Proof of funds or financing commitment', 'financial', true, 3],
    ['bank_ref', 'Bank reference letter', 'financial', true, 6], ['financials', 'Financial statements', 'financial', true, 12],
    ['credit_app', 'Credit application', 'financial', false, 12], ['trade_refs', 'Trade references', 'financial', false, 12],
    ['coi', 'Certificate of insurance', 'insurance', false, 12], ['leases', 'Signed lease or hosting contract', 'site', false, null],
    ['dcAttest', 'Data center attestation (signed by the operator)', 'site', false, 12], ['eus', 'Signed End-User Statement (OEM template)', 'end_use', false, null],
    ['export_cert', 'Export compliance certificate or end-use certificate', 'end_use', false, 12], ['counsel', 'Other compliance documents', 'documents', false, null],
    // signed OEM forms: produced from the questionnaire and signed in the hub, not uploaded
    ['dell_kyc', 'Dell KYC questionnaire (signed)', 'end_use', false, 12, 'dell-kyc'], ['lenovo_euc', 'Lenovo end user certification (signed)', 'end_use', false, 12, 'lenovo-euc'],
    ['lenovo_dca', 'Lenovo data centre attestation (signed by the site)', 'site', false, 12, 'lenovo-dca'], ['smc_eus', 'Supermicro end use and user statement (signed, per PO)', 'end_use', false, null, 'smc-eus'],
    ['smc_aic_hq', 'Supermicro advanced IC headquarters certification (signed)', 'end_use', false, 12, 'smc-aic-hq'], ['smc_dca', 'Supermicro data center attestation (signed by the operator)', 'site', false, 12, 'smc-dca'],
    ['aivres_dd', 'Aivres due diligence questionnaire (signed)', 'end_use', false, 12, 'aivres-dd'], ['aivres_eus', 'Aivres end user and use statement (signed)', 'end_use', false, 12, 'aivres-eus'],
    ['giga_soa', 'Giga Computing statement of assurance (signed)', 'end_use', false, 12, 'giga-soa']
  ].map(function (r) { return { key: r[0], label: r[1], category: r[2], restricted: r[3], validity_months: r[4], form: r[5] || null }; });
  var Q = window.HUB_QUESTIONS || null;   // the questionnaire is served by the hub function; the preview loads a copy

  // OEMs and partners from our ecosystem. Dell, Lenovo, Supermicro, Aivres and Giga use their own forms (supplied Dec 9);
  // the others' requirements are placeholders to confirm.
  function oem(slug, name, kind, docs, cats, regions, lines, partner, screenings) {
    return { id: 'oem-' + slug, slug: slug, name: name, kind: kind, required_docs: docs, required_categories: cats, regions: regions, product_lines: lines,
      required_screenings: screenings || [], confirmed: ['dell', 'lenovo', 'supermicro', 'aivres', 'giga'].indexOf(slug) >= 0,
      release_contact: 'compliance@' + slug + '.example', release_channel: 'secure_link', partner_of: partner || null, active: true };
  }
  var OEMS = [
    oem('dell', 'Dell Technologies', 'oem', Q ? ['registrations', 'ownershipDoc', 'dell_kyc'] : ['registrations', 'eus', 'ownershipDoc'], ['entity', 'ownership', 'end_use', 'site', 'screening'], ['US', 'CA'], ['PowerEdge XE', 'NVIDIA HGX'], null, Q && window.HUB_SCREENING ? ['dell-risk'] : []),
    oem('supermicro', 'Supermicro', 'oem', Q ? ['registrations', 'smc_eus', 'smc_aic_hq', 'smc_dca'] : ['registrations', 'eus'], ['entity', 'end_use', 'site', 'screening'], ['US', 'EU', 'APAC'], ['GPU SuperServer', 'NVIDIA HGX', 'GB200 NVL72']),
    oem('lenovo', 'Lenovo', 'oem', Q ? ['registrations', 'lenovo_euc', 'lenovo_dca'] : ['registrations', 'eus'], ['entity', 'end_use', 'site', 'screening'], ['US', 'EU', 'APAC'], ['ThinkSystem SR680a']),
    oem('aivres', 'Aivres', 'oem', Q ? ['registrations', 'aivres_dd', 'aivres_eus'] : ['registrations', 'eus'], ['entity', 'ownership', 'end_use', 'site'], ['US'], ['KR9288 (B300)', 'NVIDIA HGX']),
    oem('giga', 'Giga Computing', 'oem', Q ? ['registrations', 'giga_soa'] : ['registrations', 'eus'], ['entity', 'end_use'], ['US', 'APAC'], ['GIGABYTE G-series GPU servers']),
    oem('asus', 'ASUS', 'oem', ['registrations'], ['entity', 'end_use'], ['APAC', 'US'], ['ESC GPU servers']),
    oem('cisco', 'Cisco', 'oem', ['registrations', 'tax_form'], ['entity', 'tax', 'end_use'], ['US', 'EU'], ['UCS C885A', 'Nexus fabric']),
  ];
  var INVENTORY = { // sample only
    'oem-dell': { family: 'B300 HGX', units: 128, as_of: d(-2) }, 'oem-supermicro': { family: 'B300 HGX', units: 256, as_of: d(-1) },
    'oem-lenovo': { family: 'H200', units: 0, as_of: d(-6) }, 'oem-asus': { family: 'B200', units: 64, as_of: d(-3) },
    'oem-cisco': null,
    'oem-aivres': { family: 'B300 HGX', units: 72, as_of: d(-2) }, 'oem-giga': { family: 'B200', units: 40, as_of: d(-5) }
  };

  var CONSENT = 'AUTHORIZATION TO SUBMIT COMPLIANCE INFORMATION\n\nOn behalf of the Client named above, I authorize Chief Negotiators LLC and Strategic Supply Partners Pty Ltd ("we", "us") to submit the Client\'s compliance file, as it stands at the time of each submission, to each manufacturer selected above (each a "Manufacturer"). The file includes the information in the categories selected above and the forms the Client has signed in the Compliance Hub.\n\nPurpose. We submit the file only so that each Manufacturer, and NVIDIA where its review applies, can review the Client for quotes, allocation, end-user and export compliance, order processing and, only if the Client applies for credit terms, credit, for the products the Client has asked us to source.\n\nWho receives it. We submit the file on the Client\'s behalf directly to the Manufacturers selected and not excluded, and to nobody else unless the Client tells us otherwise in writing or in the Compliance Hub. If the Client signs a supply partner\'s form in the Compliance Hub for an order, we may give that signed form, and only the information in it, to the supply partner fulfilling that order. Each submission is recorded, and the Client can see in the Compliance Hub what went to whom and when.\n\nSubmitting on the Client\'s behalf. The Client authorizes us to deliver the signed forms and documents in its file to each Manufacturer as the Client\'s own submission. We never sign anything for the Client and never change a signed form.\n\nElectronic signature. The Client agrees that a typed name confirmed with a one-time code sent to the signer\'s email address is the signer\'s signature on this authorization and on each form signed in the Compliance Hub, with the same effect as a handwritten signature.\n\nAccuracy. The Client confirms that the information in its file is true, complete and accurate, and will tell us promptly of any change so that we do not submit out-of-date information.\n\nNo guarantee. Each Manufacturer and NVIDIA decide the outcome and timing of their review. We cannot guarantee approval, allocation or timing.\n\nStorage and records. The Client\'s information may be stored and processed in the United States, Australia and the countries where the Manufacturers carry out their review. We keep the file and a record of each submission for as long as export and trade compliance record-keeping rules require.\n\nWithdrawal and term. The Client may withdraw this authorization or exclude any Manufacturer at any time in the Compliance Hub or in writing. Withdrawal stops future submissions. It does not recall information already submitted, which each Manufacturer holds under its own terms. This authorization expires twelve months from signature unless withdrawn sooner.\n\nI confirm that I am authorized to sign this on behalf of the Client.';

  function seed() {
    var docs = [
      ['registrations', 'Northwind-Certificate-of-Incorporation.pdf', 'verified', d(240)], ['good_standing', 'Good-Standing-Delaware.pdf', 'verified', d(120)],
      ['ownershipDoc', 'Northwind-Cap-Table-and-Officers.pdf', 'verified', d(300)], ['board', 'Board-Resolution-2026.pdf', 'received', d(320)],
      ['tax_form', 'W-9-Northwind.pdf', 'verified', d(900)], ['eus', 'End-User-Statement-signed.pdf', 'received', null],
      ['coi', 'COI-2026.pdf', 'verified', d(14)], ['pof', 'Proof-of-Funds-Letter.pdf', 'rejected', d(60)]
    ].map(function (r, i) {
      return { id: 'doc-' + i, doc_key: r[0], file_name: r[1], status: r[2], expires_on: r[3], size_bytes: 180000 + i * 37000, sha256: fakeHash(),
        uploaded_by: 'jordan@northwind.example', uploaded_at: ts(60 * 24 * (9 - i)), review_note: r[2] === 'rejected' ? 'Letter is older than 90 days. Please send a current one on bank letterhead.' : null };
    });
    return {
      client: { id: 'client-1', ref: 'CH-7Q2M4KXA', brand: 'cn', legal_name: 'Northwind Compute Ltd', display_name: 'Northwind Compute', status: 'active', open_to_new_oems: false },
      member: { email: 'jordan@northwind.example', name: 'Jordan Avery', title: 'Chief Operating Officer', role: 'owner' },
      members: [
        { email: 'jordan@northwind.example', name: 'Jordan Avery', title: 'Chief Operating Officer', role: 'owner', active: true, last_seen_at: ts(5) },
        { email: 'sam@northwind.example', name: 'Sam Lee', title: 'Procurement Lead', role: 'contributor', active: true, last_seen_at: ts(60 * 30) },
        { email: 'casey@northwind.example', name: 'Casey Morgan', title: 'Chief Compliance Officer', role: 'signer', active: true, last_seen_at: null }
      ],
      vetting: { ref: 'GB-NW26A1', status: 'approved', approval_expires: d(290) },
      oems: OEMS, prefs: { 'oem-dell': 'open', 'oem-supermicro': 'open', 'oem-aivres': 'open', 'oem-cisco': 'excluded' },
      intake: { answers: Q ? JSON.parse(JSON.stringify(Q.sample_answers)) : {}, revision: 1, updated_at: ts(60 * 24 * 2) },
      signed: {}, screenings: {},
      documents: docs, doc_types: DOC_TYPES, categories: CATEGORIES,
      consent: { version: 'CN-SSP 2026-12', body: CONSENT },
      authorizations: [], releases: [],
      audit: [
        { at: ts(60 * 24 * 12), actor: 'desk@thechiefnegotiators.example', kind: 'desk', action: 'File opened', target: 'CH-7Q2M4KXA' },
        { at: ts(60 * 24 * 11), actor: 'jordan@northwind.example', kind: 'client', action: 'Signed in', target: '' },
        { at: ts(60 * 24 * 10), actor: 'jordan@northwind.example', kind: 'client', action: 'Buyer dossier submitted', target: 'GB-NW26A1' },
        { at: ts(60 * 24 * 6), actor: 'approver@thechiefnegotiators.example', kind: 'desk', action: 'Vetting approved', target: 'GB-NW26A1' },
        { at: ts(60 * 24 * 3), actor: 'jordan@northwind.example', kind: 'client', action: 'Marked Cisco as excluded', target: 'Cisco' }
      ],
      desk: { who: 'analyst' }
    };
  }

  var KEY = 'cn-hub-demo-v2', S;
  function load() { try { S = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) { S = null; } if (!S) S = seed(); }
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function log(actor, kind, action, target) { S.audit.unshift({ at: new Date().toISOString(), actor: actor, kind: kind, action: action, target: target || '' }); }
  function oemById(i) { for (var k = 0; k < S.oems.length; k++) if (S.oems[k].id === i) return S.oems[k]; return null; }
  function label(key) { for (var k = 0; k < DOC_TYPES.length; k++) if (DOC_TYPES[k].key === key) return DOC_TYPES[k].label; return key; }
  function docType(key) { for (var k = 0; k < DOC_TYPES.length; k++) if (DOC_TYPES[k].key === key) return DOC_TYPES[k]; return null; }
  function activeAuth() { for (var k = 0; k < S.authorizations.length; k++) if (S.authorizations[k].status === 'active') return S.authorizations[k]; return null; }
  function fail(m) { var e = new Error(m); throw e; }
  var DESKERS = { analyst: 'analyst@thechiefnegotiators.example', approver: 'approver@thechiefnegotiators.example', admin: 'admin@thechiefnegotiators.example' };

  function covers(a, oemId) {
    if (!a || a.status !== 'active' || a.valid_until < d(0)) return false;
    if (S.prefs[oemId] === 'excluded') return false;
    if (a.scope_mode === 'selected') return a.oem_ids.indexOf(oemId) >= 0;
    return S.prefs[oemId] === 'open' || (S.client.open_to_new_oems && !S.prefs[oemId]);
  }
  function verifiedDoc(key) {
    for (var k = 0; k < S.documents.length; k++) { var x = S.documents[k]; if (x.doc_key === key && x.status === 'verified' && (!x.expires_on || x.expires_on >= d(0))) return x; }
    return null;
  }
  // ---------- questionnaire and OEM forms ----------
  function has(v) { return !(v == null || v === '' || (Array.isArray(v) && !v.length)); }
  function applies(q, ans) { var w = q.when; if (!w) return true; var v = ans[w.q]; if ('eq' in w) return v === w.eq; if ('ne' in w) return has(v) && v !== w.ne; return has(v); }
  function qById(i) { if (!Q) return null; for (var k = 0; k < Q.questions.length; k++) if (Q.questions[k].id === i) return Q.questions[k]; return null; }
  function openFor(f) { var a = S.intake.answers; return f.depends.filter(function (i) { var q = qById(i); return q && q.required && applies(q, a) && !has(a[i]); }); }
  function docKeyFor(formKey) { for (var k = 0; k < DOC_TYPES.length; k++) if (DOC_TYPES[k].form === formKey) return DOC_TYPES[k].key; return null; }
  function siteSigns(f) { return f.signer === 'data_center' && S.intake.answers['dc.third_party'] !== 'no'; }
  var REVIEW_NOTE = "Your GPU order goes through NVIDIA's compliance review, which NVIDIA runs with the manufacturer. They decide how long it takes, so we can't speed it up or promise a date. What we can do is send them a complete file, answer their questions quickly, and keep you updated at every step.";
  function journey() {
    if (!Q) return null;
    var rows = formRows(), open = rows.some(function (f) { return f.status === 'needs_answers'; }), sign = rows.some(function (f) { return f.signer === 'client' && (f.status === 'ready' || f.status === 'resign'); });
    var rel = S.releases.some(function (r) { return r.status === 'released' || r.status === 'acknowledged'; });
    var done = [!open, !open && !sign, S.authorizations.some(function (a) { return a.status === 'active'; }), rel, rel && (S.updates || []).some(function (u) { return u.kind === 'approved'; })];
    var first = done.indexOf(false);
    return ['Answer the questionnaire', 'Sign your pre-filled forms', 'Sign the release authorization', 'Our desk checks your file', 'NVIDIA and manufacturer compliance review']
      .map(function (l, i) { return [l, done[i] ? 'done' : i === first ? 'now' : 'next']; });
  }
  function formRows() {
    if (!Q) return [];
    return Q.forms.map(function (f) {
      var sg = S.signed[f.key] || null, open = openFor(f), st, site = siteSigns(f), dk = docKeyFor(f.key);
      var up = S.documents.filter(function (x) { return x.doc_key === dk && x.status !== 'superseded' && x.status !== 'rejected' && /^Signed outside the hub: /.test(x.title || ''); })[0] || null;
      if (up) st = up.status === 'verified' ? 'uploaded_verified' : 'uploaded';
      else if (sg && !sg.needs_resign) st = 'signed';
      else if (open.length) st = 'needs_answers';
      else if (site) st = 'waiting_site';
      else if (sg && sg.needs_resign) st = 'resign';
      else st = 'ready';
      var supply = f.oem === 'supply' || f.oem_id == null;
      return { key: f.key, oem_id: supply ? null : f.oem_id, group: supply ? 'supply' : 'oem', title: f.title, signer: site ? 'data_center' : 'client', per_po: f.per_po, sample: f.sample, status: st,
        stamp: !!f.stamp, can_upload: site || !!f.stamp, download: !open.length && (site || f.stamp) ? f.sample : null,
        uploaded: up && { file: up.file_name, by: up.uploaded_by, at: up.uploaded_at, stale: false },
        open: open, signed: sg, site_contact: site ? { name: S.intake.answers['dc.contact_name'] || '', title: S.intake.answers['dc.contact_title'] || '', company: S.intake.answers['dc.owner_name'] || '' } : null };
    });
  }
  function recordSignature(f, signer, title, email) {
    var dk = docKeyFor(f.key); if (!dk) fail('No document type for this form.');
    S.documents.forEach(function (x) { if (x.doc_key === dk && x.status !== 'superseded') x.status = 'superseded'; });
    var nd = { id: id('doc'), doc_key: dk, file_name: f.title.replace(/[^A-Za-z0-9]+/g, '-') + '-signed.pdf', size_bytes: 240000, sha256: fakeHash(), status: 'received', uploaded_by: email,
      uploaded_at: new Date().toISOString(), expires_on: docType(dk).validity_months ? d(docType(dk).validity_months * 30) : null };
    S.documents.unshift(nd);
    S.signed[f.key] = { revision: S.intake.revision, signer: signer, title: title, email: email, signed_at: nd.uploaded_at, doc_id: nd.id, needs_resign: false };
    return nd;
  }

  // Mirrors public.hub_release_blockers in the database.
  function blockers(oemId, cats) {
    var out = [], a = activeAuth(), o = oemById(oemId);
    if (S.client.status !== 'active') out.push('Client file is ' + S.client.status + '.');
    if (['approved', 'conditional'].indexOf(S.vetting.status) < 0) out.push('Client vetting is not approved.');
    else if (S.vetting.approval_expires < d(0)) out.push('Client vetting is past its re-vetting date.');
    if (!a) out.push('No signed authorization from the client.');
    else {
      if (!covers(a, oemId)) out.push('The client has not authorized release to this OEM, or has excluded it.');
      var extra = cats.filter(function (c) { return a.data_categories.indexOf(c) < 0; });
      if (extra.length) out.push('Not authorized for: ' + extra.join(', ') + '.');
    }
    if (!o || !o.active) out.push('This OEM is not active in the ecosystem.');
    else {
      var needCats = o.required_categories.filter(function (c) { return cats.indexOf(c) < 0; });
      if (needCats.length) out.push('This OEM also needs: ' + needCats.join(', ') + '.');
      var miss = o.required_docs.filter(function (k) { return !verifiedDoc(k); });
      if (miss.length) out.push('Missing or unverified documents this OEM requires: ' + miss.map(label).join(', ') + '.');
      o.required_docs.forEach(function (k) { var t = docType(k), sg = t && t.form && S.signed[t.form];
        if (sg && sg.needs_resign) out.push('The client\'s answers changed after signing: ' + t.label + '. It needs signing again.'); });
      (o.required_screenings || []).forEach(function (k) { var sc = S.screenings[k], nm = window.HUB_SCREENING && window.HUB_SCREENING[k] ? window.HUB_SCREENING[k].title : k;
        if (!sc || sc.status !== 'complete') out.push('Complete the desk screening first: ' + nm + '.');
        else if (sc.hard_stop) out.push('The desk screening found a hard stop: ' + nm + '. Do not release.');
        else if (sc.revision !== S.intake.revision) out.push('The client\'s answers changed since the screening: ' + nm + '. Screen again.'); });
    }
    return out;
  }
  function packageFor(oemId) {
    var o = oemById(oemId), a = activeAuth();
    var cats = o.required_categories.filter(function (c) { return !a || a.data_categories.indexOf(c) >= 0; });
    var docs = o.required_docs.map(verifiedDoc).filter(Boolean);
    S.documents.forEach(function (x) { // add other verified docs in authorized categories, never restricted ones the OEM didn't ask for
      var t = docType(x.doc_key); if (x.status !== 'verified' || docs.indexOf(x) >= 0 || !t) return;
      if (t.restricted && o.required_docs.indexOf(x.doc_key) < 0) return;
      if (cats.indexOf(t.category) >= 0) docs.push(x);
    });
    return { categories: cats, documents: docs.map(function (x) { return x.id; }) };
  }
  function hasStock(oemId) { var i = INVENTORY[oemId]; return !!(i && i.units > 0 && i.as_of >= d(-30)); }

  // ---------- client API (same routes as the compliance-hub function) ----------
  function client(route, body) {
    body = body || {};
    var who = S.member.email;
    switch (route) {
      case 'auth/start': return { ok: true, message: 'Demo: use code 123456.' };
      case 'start/begin': return { ok: true, message: 'Demo: use code 123456.' };
      case 'start/verify': if (body.code !== '123456') fail('That code is not right. In the demo, use 123456.'); S.client.desk_approval = 'pending'; log(body.email, 'client', 'Started a new file'); return { session: 'demo' };
      case 'auth/verify': if (body.code !== '123456') fail('That code is not right. In the demo, use 123456.'); log(body.email, 'client', 'Signed in'); return { session: 'demo' };
      case 'me': return JSON.parse(JSON.stringify({ client: S.client, member: S.member, members: S.member.role === 'owner' ? S.members : [], vetting: S.vetting,
        oems: S.oems.filter(function (o) { return o.kind === 'oem'; }).map(function (o) { return { id: o.id, slug: o.slug, name: o.name, kind: o.kind, regions: o.regions, product_lines: o.product_lines, required_docs: o.required_docs, required_categories: o.required_categories, partner_of: o.partner_of }; }),
        prefs: Object.keys(S.prefs).map(function (k) { return { oem_id: k, choice: S.prefs[k] }; }),
        documents: S.documents, doc_types: DOC_TYPES, categories: CATEGORIES, consent: S.consent, authorizations: S.authorizations,
        releases: S.releases.filter(function (r) { return r.status === 'released' || r.status === 'acknowledged'; }),
        audit: S.audit.slice(0, 40),
        questionnaire: Q ? { version: Q.version, sections: Q.sections, questions: Q.questions } : null, intake: S.intake, forms: formRows(),
        review_note: REVIEW_NOTE, journey: journey(), file: { submitted_at: S.submitted_at || null }, updates: (S.updates || []).slice().reverse() }));
      case 'intake/submit': S.submitted_at = new Date().toISOString(); log(who, 'client', 'Submitted the compliance file'); save(); return { ok: true, complete: true };
      case 'link/email': log(who, 'client', 'Asked for a link to finish later'); return { ok: true, emailed: true };
      case 'intake/save': {
        if (S.member.role === 'viewer') fail('Viewers cannot change answers.');
        var a0 = S.intake.answers, changed = [];
        Object.keys(body.answers || {}).forEach(function (k) {
          if (!qById(k)) return; var v = body.answers[k];
          if (JSON.stringify(has(v) ? v : null) !== JSON.stringify(has(a0[k]) ? a0[k] : null)) { changed.push(k); if (has(v)) a0[k] = v; else delete a0[k]; }
        });
        if (!changed.length) return { ok: true, changed: 0 };
        S.intake.revision++; S.intake.updated_at = new Date().toISOString();
        var flagged = [];
        Q.forms.forEach(function (f) { var sg = S.signed[f.key]; if (sg && !sg.needs_resign && f.depends.some(function (i) { return changed.indexOf(i) >= 0; })) { sg.needs_resign = true; flagged.push(f.title); } });
        log(who, 'client', 'Updated ' + changed.length + ' answer' + (changed.length > 1 ? 's' : ''), flagged.length ? 'to sign again: ' + flagged.join(', ') : '');
        save(); return { ok: true, changed: changed.length, flagged: flagged, emailed: 'resume' };
      }
      case 'forms/sign': {
        var f = formRows().filter(function (x) { return x.key === body.key; })[0]; if (!f) fail('Which form?');
        if (['owner', 'signer'].indexOf(S.member.role) < 0) fail('Only an owner or authorized signer can sign.');
        if (f.signer !== 'client') fail('The data center\'s own signer signs this form.');
        if (f.status === 'needs_answers') fail('Answer the open questions first.');
        if (f.status === 'signed') fail('Already signed.');
        if (body.code !== '123456') fail('That code is not right. In the demo, use 123456.');
        if ((body.signature_text || '').trim().toLowerCase() !== S.member.name.toLowerCase()) fail('Type your full name exactly as shown to sign.');
        recordSignature(f, S.member.name, body.signer_title || S.member.title, who);
        log(who, 'client', 'Signed ' + f.title); save(); return { ok: true };
      }
      case 'prefs':
        if (body.picks && typeof body.picks === 'object') { Object.keys(body.picks).forEach(function (id) { var o2 = oemById(id); if (!o2) return; if (body.picks[id] === 'clear') delete S.prefs[id]; else S.prefs[id] = body.picks[id]; }); log(who, 'client', 'Chose manufacturers'); break; }
        if (typeof body.open_to_new_oems === 'boolean') { S.client.open_to_new_oems = body.open_to_new_oems; log(who, 'client', body.open_to_new_oems ? 'Opened to new OEMs added later' : 'Closed to new OEMs added later'); break; }
        var o = oemById(body.oem_id); if (!o) fail('Which OEM?');
        if (body.choice === 'clear') { delete S.prefs[o.id]; log(who, 'client', 'Cleared choice for ' + o.name); }
        else {
          S.prefs[o.id] = body.choice; log(who, 'client', (body.choice === 'open' ? 'Marked open: ' : 'Excluded: ') + o.name);
          if (body.choice === 'excluded') S.releases.forEach(function (r) { if (r.oem_id === o.id && (r.status === 'prepared' || r.status === 'first_approved' || r.status === 'approved')) { r.status = 'withdrawn'; r.withdraw_reason = 'Client excluded this OEM'; } });
        }
        break;
      case 'docs/upload': {
        var t = docType(body.doc_key); if (!t) fail('Unknown document type.');
        S.documents.forEach(function (x) { if (x.doc_key === body.doc_key && x.status !== 'superseded') x.status = x.status === 'verified' ? 'superseded' : (x.status === 'rejected' ? 'superseded' : x.status); });
        var nd = { id: id('doc'), doc_key: body.doc_key, title: body.title || null, file_name: body.file_name, size_bytes: body.size || 0, sha256: fakeHash(), status: 'received', uploaded_by: who, uploaded_at: new Date().toISOString(),
          expires_on: t.validity_months ? d(t.validity_months * 30) : null };
        S.documents.unshift(nd); log(who, 'client', 'Uploaded ' + t.label, body.file_name); break;
      }
      case 'authorize/code': return { ok: true };
      case 'authorize': {
        if (['owner', 'signer'].indexOf(S.member.role) < 0) fail('Only an owner or authorized signer can sign.');
        if (body.code !== '123456') fail('That code is not right. In the demo, use 123456.');
        if ((body.signature_text || '').trim().toLowerCase() !== S.member.name.toLowerCase()) fail('Type your full name exactly as shown to sign.');
        if (body.scope_mode === 'selected' && !(body.oem_ids || []).length) fail('Select at least one OEM.');
        if (!(body.data_categories || []).length) fail('Select the information you authorize us to share.');
        S.authorizations.forEach(function (a) { if (a.status === 'active') { a.status = 'superseded'; } });
        var na = { id: id('auth'), ref: ref('RA'), scope_mode: body.scope_mode, oem_ids: body.oem_ids || [], data_categories: body.data_categories, purpose: body.purpose,
          signer_name: S.member.name, signer_title: body.signer_title || S.member.title, signer_email: who, signed_at: new Date().toISOString(), valid_until: d(364), status: 'active',
          consent_version: S.consent.version, package_sha256: fakeHash() };
        S.authorizations.unshift(na); log(who, 'client', 'Signed release authorization', na.ref); save(); return { authorization: na };
      }
      case 'authorize/revoke': {
        var a = activeAuth(); if (!a || a.id !== body.id) fail('That authorization is not active.');
        if ((body.reason || '').trim().length < 10) fail('Tell us briefly why (at least 10 characters).');
        a.status = 'revoked'; a.revoked_at = new Date().toISOString(); a.revoke_reason = body.reason;
        S.releases.forEach(function (r) { if (r.authorization_id === a.id && (r.status === 'prepared' || r.status === 'first_approved' || r.status === 'approved')) { r.status = 'withdrawn'; r.withdraw_reason = 'Authorization withdrawn'; } });
        log(who, 'client', 'Withdrew release authorization', a.ref); break;
      }
      case 'auth/signout': break;
      default: fail('Unknown route.');
    }
    save(); return { ok: true };
  }

  // ---------- desk (what the reviewer console reads and writes through RLS) ----------
  var desk = {
    as: function (role) { S.desk.who = role; save(); },
    who: function () { return S.desk.who; },
    data: function () {
      var a = activeAuth();
      return JSON.parse(JSON.stringify({ client: S.client, vetting: S.vetting, auth: a, documents: S.documents, doc_types: DOC_TYPES, categories: CATEGORIES, releases: S.releases, audit: S.audit.slice(0, 60), updates: (S.updates || []).slice().reverse(),
        forms: formRows(), intake_revision: S.intake.revision, screenings: S.screenings, screening_spec: window.HUB_SCREENING || null,
        matrix: S.oems.map(function (o) {
          var pkg = a ? packageFor(o.id) : { categories: o.required_categories, documents: [] };
          return { oem: o, choice: S.prefs[o.id] || null, authorized: covers(a, o.id), stock: INVENTORY[o.id] || null, has_stock: hasStock(o.id),
            blockers: blockers(o.id, pkg.categories), pkg: pkg };
        }) }));
    },
    siteSigned: function (key) {   // demo only: stands in for the data center signer completing the form from their own link
      var f = formRows().filter(function (x) { return x.key === key; })[0]; if (!f || f.status !== 'waiting_site') fail('This form is not waiting on the site.');
      var c = f.site_contact; recordSignature(f, c.name || 'Site signer', c.title || '', (S.intake.answers['dc.contact_email'] || 'signer@site.example'));
      log(c.name || 'Data center signer', 'site', 'Signed ' + f.title + ' (demo)'); save();
    },
    screen: function (key, answers, complete) {
      var spec = window.HUB_SCREENING && window.HUB_SCREENING[key]; if (!spec) fail('No screening for this form.');
      var w = spec.weights || {}, total = 0, stop = false, open = 0, items = {};
      spec.items.forEach(function (it) { var a = answers[it.field] || null; items[it.field] = a; if (!a) open++; else if (a === 'Yes') { total += (w[it.field] || 0); if ((w[it.field] || 0) >= 999) stop = true; } });
      if (complete && open) fail('Answer every item before completing (' + open + ' open).');
      var prev = S.screenings[key];
      if (prev && prev.status === 'complete' && !complete) fail('A completed screening is kept as it was. Start a new one.');
      S.screenings[key] = { items: items, score: spec.weights ? total : null, hard_stop: stop, status: complete ? 'complete' : 'draft', revision: S.intake.revision,
        by: DESKERS[S.desk.who], at: new Date().toISOString() };
      if (complete) log(DESKERS[S.desk.who], 'desk', 'Completed ' + spec.title + (stop ? ' (hard stop)' : ''), '');
      save();
    },
    rescreen: function (key) { delete S.screenings[key]; save(); },
    verifyDoc: function (docId, ok, note) {
      var x = S.documents.filter(function (y) { return y.id === docId; })[0]; if (!x) fail('Document not found.');
      if (!ok && (note || '').trim().length < 10) fail('Say why the document was rejected (at least 10 characters).');
      x.status = ok ? 'verified' : 'rejected'; x.review_note = ok ? null : note; x.reviewed_by = DESKERS[S.desk.who];
      log(DESKERS[S.desk.who], 'desk', (ok ? 'Verified ' : 'Rejected ') + label(x.doc_key), x.file_name); save();
    },
    prepare: function (oemId, opp) {
      var pkg = packageFor(oemId), b = blockers(oemId, pkg.categories);
      if (b.length) fail('Release locked: ' + b.join(' '));
      var a = activeAuth(), o = oemById(oemId);
      var r = { id: id('rel'), ref: ref('RL'), oem_id: oemId, oem_name: o.name, authorization_id: a.id, authorization_ref: a.ref, purpose: a.purpose, opportunity: opp || null,
        categories: pkg.categories, document_ids: pkg.documents, status: 'prepared', prepared_by: DESKERS[S.desk.who], prepared_at: new Date().toISOString(), package_sha256: fakeHash() };
      S.releases.unshift(r); log(DESKERS[S.desk.who], 'desk', 'Prepared package for ' + o.name, r.ref); save(); return r;
    },
    approve: function (relId) {
      var r = S.releases.filter(function (y) { return y.id === relId; })[0];
      if (!r || (r.status !== 'prepared' && r.status !== 'first_approved')) fail('Only a package waiting for approval can be approved.');
      if (['approver', 'admin'].indexOf(S.desk.who) < 0) fail('Only an approver can approve a release.');
      if (r.status === 'first_approved' && DESKERS[S.desk.who] === r.first_approved_by) fail('The two approvals must come from two different people.');
      var b = blockers(r.oem_id, r.categories); if (b.length) fail('Release locked: ' + b.join(' '));
      if (r.status === 'prepared') { r.status = 'first_approved'; r.first_approved_by = DESKERS[S.desk.who]; r.first_approved_at = new Date().toISOString(); log(DESKERS[S.desk.who], 'desk', 'First approval for ' + r.oem_name, r.ref); }
      else { r.status = 'approved'; r.approved_by = DESKERS[S.desk.who]; r.approved_at = new Date().toISOString(); log(DESKERS[S.desk.who], 'desk', 'Final approval for ' + r.oem_name, r.ref); }
      save();
    },
    send: function (relId) {
      var r = S.releases.filter(function (y) { return y.id === relId; })[0];
      if (!r || r.status !== 'approved') fail('Only an approved package can be sent.');
      var b = blockers(r.oem_id, r.categories); if (b.length) fail('Release locked: ' + b.join(' '));
      r.status = 'released'; r.released_by = DESKERS[S.desk.who]; r.released_at = new Date().toISOString(); r.recipient = oemById(r.oem_id).release_contact; r.channel = 'secure_link';
      log(DESKERS[S.desk.who], 'desk', 'Released package to ' + r.oem_name + ' (demo: nothing was sent)', r.ref);
      var o = oemById(r.oem_id); (S.updates = S.updates || []).push({ at: r.released_at, kind: 'in_review', oem: o && o.kind === 'oem' ? o.name : 'our supply partner', message: null, actor: DESKERS[S.desk.who] }); save();
    },
    notify: function (kind, message) {
      if (['in_review', 'info_needed', 'approved', 'reminder', 'update'].indexOf(kind) < 0) fail('Choose the kind of update.');
      if ((kind === 'info_needed' || kind === 'update') && (message || '').trim().length < 10) fail('Write the message for the client (at least 10 characters).');
      (S.updates = S.updates || []).push({ at: new Date().toISOString(), kind: kind, oem: null, message: (message || '').trim() || null, actor: DESKERS[S.desk.who] });
      log(DESKERS[S.desk.who], 'desk', 'Sent the client an update (demo: nothing was sent)', kind); save();
    },
    withdraw: function (relId, reason) {
      var r = S.releases.filter(function (y) { return y.id === relId; })[0];
      if (!r || ['prepared', 'first_approved', 'approved'].indexOf(r.status) < 0) fail(r && r.status === 'released' ? 'A released package cannot be recalled here. Ask the OEM in writing.' : 'Nothing to withdraw.');
      if ((reason || '').trim().length < 10) fail('Record why the package was withdrawn (at least 10 characters).');
      r.status = 'withdrawn'; r.withdraw_reason = reason; log(DESKERS[S.desk.who], 'desk', 'Withdrew package for ' + r.oem_name, r.ref); save();
    },
    ack: function (relId) { var r = S.releases.filter(function (y) { return y.id === relId; })[0]; if (r && r.status === 'released') { r.status = 'acknowledged'; r.ack_at = new Date().toISOString(); log(DESKERS[S.desk.who], 'desk', r.oem_name + ' confirmed receipt', r.ref); save(); } }
  };

  load();
  window.HubDemo = {
    client: function (route, body) { return new Promise(function (res, rej) { setTimeout(function () { try { res(client(route, body)); } catch (e) { rej(e); } }, 180); }); },
    desk: desk,
    reset: function () { S = seed(); save(); },
    label: label
  };
})();
