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
    ['export_cert', 'Export compliance certificate or end-use certificate', 'end_use', false, 12], ['counsel', 'Other compliance documents', 'documents', false, null]
  ].map(function (r) { return { key: r[0], label: r[1], category: r[2], restricted: r[3], validity_months: r[4] }; });

  // OEMs and partners from our ecosystem. Their document requirements here are placeholders to confirm.
  function oem(slug, name, kind, docs, cats, regions, lines, partner) {
    return { id: 'oem-' + slug, slug: slug, name: name, kind: kind, required_docs: docs, required_categories: cats, regions: regions, product_lines: lines,
      release_contact: 'compliance@' + slug + '.example', release_channel: 'secure_link', partner_of: partner || null, active: true };
  }
  var OEMS = [
    oem('dell', 'Dell Technologies', 'oem', ['registrations', 'eus', 'ownershipDoc'], ['entity', 'ownership', 'end_use', 'site', 'screening'], ['US', 'CA'], ['PowerEdge XE', 'NVIDIA HGX']),
    oem('supermicro', 'Supermicro', 'oem', ['registrations', 'eus'], ['entity', 'end_use', 'site', 'screening'], ['US', 'EU', 'APAC'], ['GPU SuperServer', 'NVIDIA HGX', 'GB200 NVL72']),
    oem('lenovo', 'Lenovo', 'oem', ['registrations', 'eus'], ['entity', 'end_use', 'screening'], ['US', 'EU', 'APAC'], ['ThinkSystem SR680a']),
    oem('asus', 'ASUS', 'oem', ['registrations'], ['entity', 'end_use'], ['APAC', 'US'], ['ESC GPU servers']),
    oem('cisco', 'Cisco', 'oem', ['registrations', 'tax_form'], ['entity', 'tax', 'end_use'], ['US', 'EU'], ['UCS C885A', 'Nexus fabric']),
    oem('ingram', 'Ingram Micro', 'distributor', ['registrations', 'tax_form', 'credit_app', 'trade_refs'], ['entity', 'tax', 'financial'], ['US', 'AU'], ['Distribution']),
    oem('cdw', 'CDW', 'distributor', ['registrations', 'tax_form', 'credit_app'], ['entity', 'tax', 'financial'], ['US', 'CA'], ['Distribution']),
    oem('arc', 'Arc Compute', 'partner', ['registrations', 'eus'], ['entity', 'end_use', 'site'], ['US', 'CA'], ['GPU clusters']),
    oem('penguin', 'Penguin Solutions', 'integrator', ['registrations', 'eus', 'dcAttest'], ['entity', 'end_use', 'site', 'screening'], ['US'], ['HPC and AI clusters']),
    oem('exxact', 'Exxact', 'integrator', ['registrations'], ['entity', 'end_use'], ['US'], ['GPU workstations and servers']),
    oem('rackstar', 'Rackstar Networks', 'partner', ['registrations', 'eus'], ['entity', 'end_use'], ['US'], ['Aivres B300'], 'Aivres'),
    oem('core4', 'Core4 Solutions', 'partner', ['registrations', 'eus'], ['entity', 'end_use'], ['US'], ['Supermicro systems'], 'Supermicro')
  ];
  var INVENTORY = { // sample only
    'oem-dell': { family: 'B300 HGX', units: 128, as_of: d(-2) }, 'oem-supermicro': { family: 'B300 HGX', units: 256, as_of: d(-1) },
    'oem-lenovo': { family: 'H200', units: 0, as_of: d(-6) }, 'oem-asus': { family: 'B200', units: 64, as_of: d(-3) },
    'oem-cisco': null, 'oem-ingram': { family: 'RTX PRO 6000', units: 400, as_of: d(-4) }, 'oem-cdw': null,
    'oem-arc': { family: 'H200', units: 96, as_of: d(-9) }, 'oem-penguin': { family: 'GB200 NVL72', units: 2, as_of: d(-12) },
    'oem-exxact': { family: 'B200', units: 32, as_of: d(-40) }, 'oem-rackstar': { family: 'Aivres B300', units: 48, as_of: d(-1) }, 'oem-core4': null
  };

  var CONSENT = 'AUTHORIZATION TO RELEASE COMPLIANCE INFORMATION\n\nOn behalf of the Client named above, I authorize Chief Negotiators LLC and Strategic Supply Partners Pty Ltd ("we") to disclose the information and documents in the categories selected above, as they stand in the Client\'s compliance file at the time of each release, to each original equipment manufacturer, distributor or authorized partner selected above (each an "OEM"), solely so that the OEM can review the Client for quotes, allocation, end-user and export compliance, credit and order processing for the products the Client has asked us to source.\n\nWe will release information only to OEMs the Client has selected and not excluded, only in the categories selected, and only while this authorization is active. Each release is recorded, and the Client can see in its compliance hub which OEM received which information and when.\n\nThe Client may withdraw this authorization or exclude any OEM at any time in the compliance hub or in writing. Withdrawal stops future releases. It does not recall information already released, which each OEM holds under its own privacy and confidentiality terms.\n\nThis authorization expires twelve months from signature unless withdrawn sooner. The Client confirms the information in its file is accurate and will tell us of any change, so that we do not release out-of-date information.\n\nI confirm I am authorized to sign this on behalf of the Client.';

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
        { email: 'casey@northwind.example', name: 'Casey Morgan', title: 'General Counsel', role: 'signer', active: true, last_seen_at: null }
      ],
      vetting: { ref: 'GB-NW26A1', status: 'approved', approval_expires: d(290) },
      oems: OEMS, prefs: { 'oem-dell': 'open', 'oem-supermicro': 'open', 'oem-rackstar': 'open', 'oem-cisco': 'excluded' },
      documents: docs, doc_types: DOC_TYPES, categories: CATEGORIES,
      consent: { version: '2026-12-draft-1', body: CONSENT, approved_by_counsel: false },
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

  var KEY = 'cn-hub-demo-v1', S;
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
      case 'auth/verify': if (body.code !== '123456') fail('That code is not right. In the demo, use 123456.'); log(body.email, 'client', 'Signed in'); return { session: 'demo' };
      case 'me': return JSON.parse(JSON.stringify({ client: S.client, member: S.member, members: S.member.role === 'owner' ? S.members : [], vetting: S.vetting,
        oems: S.oems.map(function (o) { return { id: o.id, slug: o.slug, name: o.name, kind: o.kind, regions: o.regions, product_lines: o.product_lines, required_docs: o.required_docs, required_categories: o.required_categories, partner_of: o.partner_of }; }),
        prefs: Object.keys(S.prefs).map(function (k) { return { oem_id: k, choice: S.prefs[k] }; }),
        documents: S.documents, doc_types: DOC_TYPES, categories: CATEGORIES, consent: S.consent, authorizations: S.authorizations,
        releases: S.releases.filter(function (r) { return r.status === 'released' || r.status === 'acknowledged'; }),
        audit: S.audit.slice(0, 40) }));
      case 'prefs':
        if (typeof body.open_to_new_oems === 'boolean') { S.client.open_to_new_oems = body.open_to_new_oems; log(who, 'client', body.open_to_new_oems ? 'Opened to new OEMs added later' : 'Closed to new OEMs added later'); break; }
        var o = oemById(body.oem_id); if (!o) fail('Which OEM?');
        if (body.choice === 'clear') { delete S.prefs[o.id]; log(who, 'client', 'Cleared choice for ' + o.name); }
        else {
          S.prefs[o.id] = body.choice; log(who, 'client', (body.choice === 'open' ? 'Marked open: ' : 'Excluded: ') + o.name);
          if (body.choice === 'excluded') S.releases.forEach(function (r) { if (r.oem_id === o.id && (r.status === 'prepared' || r.status === 'approved')) { r.status = 'withdrawn'; r.withdraw_reason = 'Client excluded this OEM'; } });
        }
        break;
      case 'docs/upload': {
        var t = docType(body.doc_key); if (!t) fail('Unknown document type.');
        S.documents.forEach(function (x) { if (x.doc_key === body.doc_key && x.status !== 'superseded') x.status = x.status === 'verified' ? 'superseded' : (x.status === 'rejected' ? 'superseded' : x.status); });
        var nd = { id: id('doc'), doc_key: body.doc_key, file_name: body.file_name, size_bytes: body.size || 0, sha256: fakeHash(), status: 'received', uploaded_by: who, uploaded_at: new Date().toISOString(),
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
        S.releases.forEach(function (r) { if (r.authorization_id === a.id && (r.status === 'prepared' || r.status === 'approved')) { r.status = 'withdrawn'; r.withdraw_reason = 'Authorization withdrawn'; } });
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
      return JSON.parse(JSON.stringify({ client: S.client, vetting: S.vetting, auth: a, documents: S.documents, doc_types: DOC_TYPES, categories: CATEGORIES, releases: S.releases, audit: S.audit.slice(0, 60),
        matrix: S.oems.map(function (o) {
          var pkg = a ? packageFor(o.id) : { categories: o.required_categories, documents: [] };
          return { oem: o, choice: S.prefs[o.id] || null, authorized: covers(a, o.id), stock: INVENTORY[o.id] || null, has_stock: hasStock(o.id),
            blockers: blockers(o.id, pkg.categories), pkg: pkg };
        }) }));
    },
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
      if (!r || r.status !== 'prepared') fail('Only a prepared package can be approved.');
      if (['approver', 'admin'].indexOf(S.desk.who) < 0) fail('Only an approver can approve a release.');
      if (DESKERS[S.desk.who] === r.prepared_by) fail('A release needs a second person: the approver cannot be the one who prepared it.');
      var b = blockers(r.oem_id, r.categories); if (b.length) fail('Release locked: ' + b.join(' '));
      r.status = 'approved'; r.approved_by = DESKERS[S.desk.who]; r.approved_at = new Date().toISOString();
      log(DESKERS[S.desk.who], 'desk', 'Approved package for ' + r.oem_name, r.ref); save();
    },
    send: function (relId) {
      var r = S.releases.filter(function (y) { return y.id === relId; })[0];
      if (!r || r.status !== 'approved') fail('Only an approved package can be sent.');
      var b = blockers(r.oem_id, r.categories); if (b.length) fail('Release locked: ' + b.join(' '));
      r.status = 'released'; r.released_by = DESKERS[S.desk.who]; r.released_at = new Date().toISOString(); r.recipient = oemById(r.oem_id).release_contact; r.channel = 'secure_link';
      log(DESKERS[S.desk.who], 'desk', 'Released package to ' + r.oem_name + ' (demo: nothing was sent)', r.ref); save();
    },
    withdraw: function (relId, reason) {
      var r = S.releases.filter(function (y) { return y.id === relId; })[0];
      if (!r || ['prepared', 'approved'].indexOf(r.status) < 0) fail(r && r.status === 'released' ? 'A released package cannot be recalled here. Ask the OEM in writing.' : 'Nothing to withdraw.');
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
