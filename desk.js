/* Compliance Hub · desk console (OEM releases). Reviewers sign in on review.html; this page reuses that session.
   Every write goes through RLS and the database guards, so the page cannot release what the rules forbid.
   ?demo=1 runs against hub-demo.js with sample data. */
(function () {
  'use strict';
  var SB_URL = 'https://stpkhpxhqzgruorrupaw.supabase.co';
  var SB_KEY = (window.HUB_SB_KEY || '');
  var DEMO = /[?&]demo=1\b/.test(location.search) || window.HUB_FORCE_DEMO === true;
  var root = document.getElementById('desk-root');
  var st = { data: null, clients: [], clientId: null, view: 'matrix', withdrawing: null, rejecting: null, scr: {} };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(s) { if (!s) return ''; var x = new Date(s.length === 10 ? s + 'T12:00:00' : s); return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }); }
  function fmtTime(s) { var x = new Date(s); return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function toast(m, bad) { var t = document.createElement('div'); t.className = 'toast' + (bad ? ' err' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 4200); }
  function catLabel(k) { var c = (st.data.categories || []).filter(function (x) { return x.key === k; })[0]; return c ? c.label : k; }
  function docLabel(k) { var t = (st.data.doc_types || []).filter(function (x) { return x.key === k; })[0]; return t ? t.label : k; }

  // ---------- live adapter (Supabase, reviewer JWT, RLS) ----------
  var live = (function () {
    var sb = null, me = null;
    function q(p) { return p.then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; }); }
    function edge(route, body) { return sb.auth.getSession().then(function (r) { return fetch(SB_URL + '/functions/v1/compliance-hub?r=' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.data.session.access_token }, body: JSON.stringify(body) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); }
    function init() {
      if (!window.supabase || !SB_KEY) return Promise.reject(new Error('Desk is not configured.'));
      sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { storageKey: 'cnssp-vetting-auth', persistSession: true } });
      return sb.auth.getSession().then(function (r) {
        var s = r.data && r.data.session; if (!s) throw new Error('signin');
        return q(sb.from('vetting_reviewers').select('email,role').eq('email', s.user.email.toLowerCase()).maybeSingle()).then(function (rev) { if (!rev) throw new Error('Not a compliance desk member.'); me = rev; });
      });
    }
    function clients() { return q(sb.from('hub_clients').select('id,ref,legal_name,display_name,status,brand,desk_approval,created_at').order('legal_name')); }
    function data(clientId) {
      return Promise.all([
        q(sb.from('hub_clients').select('*').eq('id', clientId).single()),
        q(sb.from('hub_oems').select('*').eq('active', true).order('name')),
        q(sb.from('hub_oem_prefs').select('oem_id,choice').eq('client_id', clientId)),
        q(sb.from('hub_authorizations').select('*').eq('client_id', clientId).eq('status', 'active').order('signed_at', { ascending: false }).limit(1)),
        q(sb.from('hub_documents').select('*').eq('client_id', clientId).order('uploaded_at', { ascending: false })),
        q(sb.from('hub_releases').select('*').eq('client_id', clientId).order('prepared_at', { ascending: false })),
        q(sb.from('hub_audit').select('at,actor,actor_kind,action,target').eq('client_id', clientId).order('id', { ascending: false }).limit(60)),
        q(sb.from('hub_doc_types').select('*').order('sort')),
        q(sb.from('hub_oem_inventory').select('oem_id,product_family,units,as_of,valid_until').gte('as_of', new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)).order('as_of', { ascending: false })),
        q(sb.from('hub_form_instances').select('id,template_key,status,needs_resign,signer_name,signer_email,signed_at,po_ref,created_at,hub_form_templates(title,oem_slug,signer)').eq('client_id', clientId).neq('status', 'superseded').order('created_at', { ascending: false })),
        q(sb.from('hub_screenings').select('id,template_key,status,score,hard_stop,completed_by,completed_at,intake_revision').eq('client_id', clientId).neq('status', 'superseded')),
        q(sb.from('hub_audit').select('at,actor,target,detail').eq('client_id', clientId).eq('action', 'client.update_sent').neq('target', 'resume').order('id', { ascending: false }).limit(40)),
        q(sb.from('hub_release_approvers').select('step,email,name').order('step')),
        q(sb.from('reps').select('id,name,email').eq('off_board', false).order('name')).catch(function () { return []; })
      ]).then(function (r) {
        var c = r[0], oems = r[1], prefs = {}, auth = r[3][0] || null, docs = r[4], inv = {};
        r[2].forEach(function (p) { prefs[p.oem_id] = p.choice; });
        r[8].forEach(function (i) { if (!inv[i.oem_id]) inv[i.oem_id] = { family: i.product_family, units: i.units, as_of: i.as_of }; });
        var reps = r[13].filter(function (x) { return /@(thechiefnegotiators\.com|strategicsupplypartners\.com\.au)$/i.test(x.email || ''); });
        return Promise.all([c.vetting_id ? q(sb.from('vetting_submissions').select('ref,status,approval_expires').eq('id', c.vetting_id).single()) : Promise.resolve({ status: 'none' }),
          c.account_id ? q(sb.from('accounts').select('owner_id').eq('id', c.account_id).maybeSingle()).catch(function () { return null; }) : Promise.resolve(null),
          // GPU buyer vettings the desk can link to this file, best matches first (same email, the file's ref, or the company name)
          q(sb.from('vetting_submissions').select('id,ref,entity_name,contact_email,status,created_at,answers->>quoteRef').eq('kind', 'buyer').order('created_at', { ascending: false }).limit(200)).catch(function () { return []; }),
          q(sb.from('hub_members').select('email').eq('client_id', clientId)).catch(function () { return []; }),
          edge('desk/file-vetting', { client_id: clientId, decision: 'status' }).catch(function () { return null; })]).then(function (vv) {
          var vet = vv[0], own = vv[1] && reps.filter(function (x) { return x.id === vv[1].owner_id; })[0];
          var mails = (vv[3] || []).map(function (m) { return (m.email || '').toLowerCase(); }), nm = (c.legal_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          var cands = (vv[2] || []).map(function (v) {
            var en = (v.entity_name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
            v.match = (v.quoteRef || '').trim().toUpperCase() === (c.ref || '').toUpperCase() ? 'file ref' : mails.indexOf((v.contact_email || '').toLowerCase()) >= 0 ? 'same email' : (nm.length > 3 && en.length > 3 && (en.indexOf(nm) >= 0 || nm.indexOf(en) >= 0)) ? 'same company' : '';
            return v; }).sort(function (a, b) { return (b.match ? 1 : 0) - (a.match ? 1 : 0); });
          var D = { file_vetting: vv[4], vet_candidates: cands, reps: reps, crm_rep: own || null, approvers: r[12], live_forms: r[9], live_screenings: r[10], updates: r[11].map(function (u) { return { at: u.at, kind: u.target, oem: u.detail && u.detail.oem, message: u.detail && u.detail.message, actor: u.actor, sent: u.detail && u.detail.sent, recipients: u.detail && u.detail.recipients }; }), client: c, vetting: vet, auth: auth, documents: docs, doc_types: r[7], categories: window.HUB_CATEGORIES || [], audit: r[6].map(function (e) { return { at: e.at, actor: e.actor, kind: e.actor_kind, action: e.action, target: e.target }; }),
            releases: r[5].map(function (x) { var o = oems.filter(function (y) { return y.id === x.oem_id; })[0]; x.oem_name = o ? o.name : 'OEM'; return x; }) };
          return Promise.all(oems.map(function (o) {
            var pkg = pkgFor(o, auth, docs, r[7]);
            return (auth ? q(sb.rpc('hub_release_blockers', { p_client: clientId, p_auth: auth.id, p_oem: o.id, p_categories: pkg.categories.length ? pkg.categories : o.required_categories, p_docs: pkg.documents })) : Promise.resolve(['No signed authorization from the client.']))
              .then(function (b) { return { oem: o, choice: prefs[o.id] || null, authorized: !!auth && b.every(function (x) { return x.indexOf('not authorized release') < 0; }), stock: inv[o.id] || null, has_stock: !!(inv[o.id] && inv[o.id].units > 0), blockers: b || [], pkg: pkg }; });
          })).then(function (m) { D.matrix = m; return D; });
        });
      });
    }
    function pkgFor(o, auth, docs, types) {
      var cats = (o.required_categories || []).filter(function (c) { return !auth || auth.data_categories.indexOf(c) >= 0; });
      function ok(x) { return x.status === 'verified' && (!x.expires_on || x.expires_on >= new Date().toISOString().slice(0, 10)); }
      var chosen = [];
      (o.required_docs || []).forEach(function (k) { var x = docs.filter(function (y) { return y.doc_key === k && ok(y); })[0]; if (x) chosen.push(x); });
      docs.forEach(function (x) { var t = types.filter(function (y) { return y.key === x.doc_key; })[0]; if (!t || !ok(x) || chosen.indexOf(x) >= 0) return; if (t.restricted && (o.required_docs || []).indexOf(x.doc_key) < 0) return; if (cats.indexOf(t.category) >= 0) chosen.push(x); });
      return { categories: cats, documents: chosen.map(function (x) { return x.id; }) };
    }
    return {
      init: init, clients: clients, data: data, who: function () { return me && me.role; }, email: function () { return me && me.email; },
      verifyDoc: function (id, okay, note) { return q(sb.from('hub_documents').update({ status: okay ? 'verified' : 'rejected', review_note: okay ? null : note }).eq('id', id)); },
      prepare: function (row, opp) { var a = st.data.auth; return q(sb.from('hub_releases').insert({ client_id: st.clientId, authorization_id: a.id, oem_id: row.oem.id, purpose: a.purpose, opportunity: opp || null, categories: row.pkg.categories, document_ids: row.pkg.documents, manifest: { built_from: 'desk' }, package_sha256: a.package_sha256 })); },
      approve: function (id) { var x = st.data.releases.filter(function (y) { return y.id === id; })[0]; return q(sb.from('hub_releases').update({ status: x && x.status === 'first_approved' ? 'approved' : 'first_approved' }).eq('id', id)); },
      withdraw: function (id, reason) { return q(sb.from('hub_releases').update({ status: 'withdrawn', withdraw_reason: reason }).eq('id', id)); },
      ack: function (id) { return q(sb.from('hub_releases').update({ status: 'acknowledged' }).eq('id', id)); },
      notify: function (kind, message) { return sb.auth.getSession().then(function (r) { return fetch(SB_URL + '/functions/v1/compliance-hub?r=desk/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.data.session.access_token }, body: JSON.stringify({ client_id: st.clientId, kind: kind, message: message }) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); },
      send: function (id) { return sb.auth.getSession().then(function (r) { return fetch(SB_URL + '/functions/v1/compliance-hub?r=desk/release', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.data.session.access_token }, body: JSON.stringify({ release_id: id }) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); },
      preview: function (id) { return edge('desk/release-preview', { release_id: id }); },
      verifyChain: function () { return q(sb.rpc('hub_audit_verify')); },
      setRep: function (email) { return q(sb.from('hub_clients').update({ owner_rep: email || null }).eq('id', st.clientId)); },
      linkVetting: function (id) { return q(sb.from('hub_clients').update({ vetting_id: id || null }).eq('id', st.clientId)); },
      fileVetting: function (decision, reason) { return edge('desk/file-vetting', { client_id: st.clientId, decision: decision, reason: reason || null }); },
      fileApprove: function (decision, reason) { return sb.auth.getSession().then(function (r) { return fetch(SB_URL + '/functions/v1/compliance-hub?r=desk/file-approve', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.data.session.access_token }, body: JSON.stringify({ client_id: st.clientId, decision: decision, reason: reason || null }) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); },
      fileQ: function (extra) { return edge('desk/file-questionnaire', Object.assign({ client_id: st.clientId }, extra || {})); },
      veraInvite: function (p) { return edge('desk/vera-invite', Object.assign({ client_id: st.clientId }, p)); },
      answers: function (route, body) { return edge(route, Object.assign({ client_id: st.clientId }, body || {})); },
      order: function (answers) { return sb.auth.getSession().then(function (r) { return fetch(SB_URL + '/functions/v1/compliance-hub?r=desk/order', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + r.data.session.access_token }, body: JSON.stringify({ client_id: st.clientId, answers: answers || null }) }); }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error); return j; }); }); }
    };
  })();

  // ---------- demo adapter ----------
  var demo = {
    init: function () { return Promise.resolve(); }, clients: function () { var d = window.HubDemo.desk.data(); return Promise.resolve([d.client]); },
    data: function () { return Promise.resolve(window.HubDemo.desk.data()); }, who: function () { return window.HubDemo.desk.who(); }, email: function () { return window.HubDemo.desk.who() + '@thechiefnegotiators.example'; },
    verifyDoc: function (id, ok, note) { return wrap(function () { window.HubDemo.desk.verifyDoc(id, ok, note); }); },
    prepare: function (row, opp) { return wrap(function () { window.HubDemo.desk.prepare(row.oem.id, opp); }); },
    approve: function (id) { return wrap(function () { window.HubDemo.desk.approve(id); }); },
    withdraw: function (id, r) { return wrap(function () { window.HubDemo.desk.withdraw(id, r); }); },
    ack: function (id) { return wrap(function () { window.HubDemo.desk.ack(id); }); },
    send: function (id) { return wrap(function () { window.HubDemo.desk.send(id); }); },
    notify: function (k, m) { return wrap(function () { window.HubDemo.desk.notify(k, m); }); },
    verifyChain: function () { return Promise.resolve([]); },
    setRep: function () { return Promise.resolve(); },
    linkVetting: function () { return Promise.resolve(); },
    fileVetting: function (decision) { var c = window.HubDemo.desk.data().client; c.file_vetting = decision === 'decline' ? 'declined' : (c.file_vetting === 'first_approved' ? 'approved' : 'first_approved'); return Promise.resolve(); },
    order: function () { return Promise.resolve(null); },
    preview: function () { return Promise.reject(new Error('The file preview works on live files. Open the desk without ?demo=1.')); },
    answers: function () { return Promise.reject(new Error('The answers editor works on live files. Open the desk without ?demo=1.')); },
    veraInvite: function (p) { return Promise.resolve(p.send ? { ok: true, emailed: false, to: p.contact.email } : { ok: true, preview: true, to: p.contact.email, subject: 'Thank you, we\'re starting your compliance file', html: '<p style="font-family:sans-serif;padding:20px">Sample data: the live desk shows the real email here.</p>' }); },
    fileApprove: function (decision) { var c = window.HubDemo.desk.data().client; c.desk_approval = decision === 'decline' ? 'declined' : (c.desk_approval === 'pending' ? 'first_approved' : 'approved'); return Promise.resolve(); },
    siteSigned: function (k) { return wrap(function () { window.HubDemo.desk.siteSigned(k); }); },
    screen: function (k, a, done) { return wrap(function () { window.HubDemo.desk.screen(k, a, done); }); },
    rescreen: function (k) { return wrap(function () { window.HubDemo.desk.rescreen(k); }); }
  };
  function wrap(f) { return new Promise(function (res, rej) { try { f(); res(); } catch (e) { rej(e); } }); }
  var D = DEMO ? demo : live;

  // ---------- views ----------
  function frame(inner) {
    var role = D.who();
    return (DEMO ? '<div class="sample-bar"><b>Sample data.</b> Fictional client, placeholder OEM requirements and made-up stock levels. Releases here send nothing.</div>' : '') +
      '<header class="hub-top"><div class="wrap"><div class="hub-mast"><span class="lockup"><img class="cn" src="assets/brand/cn-white.png" alt="The Chief Negotiators"><span class="bar"></span><img class="ssp" src="assets/brand/ssp-white.png" alt="Strategic Supply Partners"></span>' +
      '<span class="client-mark">Compliance desk' + (DEMO ? '<span class="view-switch" style="margin-left:10px">' + ['analyst', 'approver', 'admin'].map(function (r) { return '<button data-as="' + r + '" aria-pressed="' + (role === r) + '">' + r[0].toUpperCase() + r.slice(1) + '</button>'; }).join('') + '</span>' : '<br><b>' + esc(D.email() || '') + ' · ' + esc(role || '') + '</b>') + '</span></div>' +
      '<div class="hub-hero"><div class="eyebrow">OEM releases</div><h1>Release only what the client signed for.</h1><p>Each package is checked against the client\'s signed authorization, OEM choices, verified documents and vetting at the moment it is prepared, approved and sent. Two people approve every release before it is sent.</p>' +
      (st.clients.length > 1 ? '<div class="field" style="max-width:360px;margin-top:14px"><select id="pick">' + st.clients.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === st.clientId ? ' selected' : '') + '>' + esc(c.legal_name) + ' · ' + esc(c.ref) + (c.status === 'closed' ? ' · closed' : c.desk_approval === 'pending' || c.desk_approval === 'first_approved' ? ' · awaiting approval' : '') + '</option>'; }).join('') + '</select></div>' : '') +
      '<nav class="hub-tabs">' + [['matrix', 'Who can receive']].concat(!DEMO || window.HUB_QUESTIONS ? [['forms', 'Forms and screening']] : []).concat(window.HubAnswers ? [['answers', 'Answers']] : []).concat([['releases', 'Release log'], ['updates', 'Client updates'], ['docs', 'Document review'], ['audit', 'Audit']]).map(function (t) { return '<button data-v="' + t[0] + '" aria-selected="' + (st.view === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav></div></div></header>' +
      '<main class="hub-main"><div class="wrap">' + inner + '</div></main>';
  }
  function head() {
    var d = st.data, a = d.auth;
    return fileApproval(d) + '<div class="grid g3" style="margin-bottom:18px"><div class="card"><div class="kicker">Client</div><h3>' + esc(d.client.legal_name) + '</h3><div class="small muted">' + esc(d.client.ref) + ' · ' + esc(d.client.status) + '</div>' + repLine(d) + '</div>' +
      '<div class="card"><div class="kicker">Buyer vetting</div>' + fileVetCard(d) + vetLine(d) + '</div>' +
      '<div class="card"><div class="kicker">Signed authorization</div>' + (a ? '<h3>' + esc(a.ref) + ' · ' + (a.scope_mode === 'all_open' ? 'all open OEMs' : a.oem_ids.length + ' OEMs') + '</h3><div class="small muted">' + esc(a.signer_name) + ' · valid to ' + fmtDate(a.valid_until) + '<br>' + a.data_categories.map(catLabel).map(esc).join(', ') + '</div>' : '<h3 style="color:var(--err)">None</h3><div class="small muted">Nothing can be released until the client signs.</div>') + '</div></div>';
  }
  // Self-started files (Dec 14 2026): the step 1 approver approves first, then step 2. Either can decline, which ends the client's access.
  function fileApproval(d) {
    var c = d.client, s = c.desk_approval;
    if (!s || s === 'not_needed') return '';
    var ap = d.approvers || [], n1 = (ap.filter(function (x) { return x.step === 1; })[0] || {}).name || 'Step 1', n2 = (ap.filter(function (x) { return x.step === 2; })[0] || {}).name || 'step 2';
    var txt = { pending: 'This buyer started the file themselves on ' + fmtDate(c.self_started_at) + '. ' + n1 + ' approves first, then ' + n2 + '. Nothing can be released until both approvals are in.',
      first_approved: n1 + ' approved on ' + fmtDate(c.file_first_approved_at) + '. The final approval is ' + n2 + '\'s.',
      approved: 'Self-started file, approved by ' + (c.file_first_approved_by || '') + ' and ' + (c.file_approved_by || '') + ' on ' + fmtDate(c.file_approved_at) + '.',
      declined: 'Declined: ' + (c.file_decline_reason || '') + ' The client can no longer sign in.' }[s] || '';
    var open = s === 'pending' || s === 'first_approved';
    return '<div class="card" style="margin-bottom:18px;border-left:4px solid #D2B67E"><div class="kicker">Self-started file · desk approval</div><h3>' +
      ({ pending: 'Waiting for ' + esc(n1) + '\'s approval', first_approved: 'Waiting for ' + esc(n2) + '\'s final approval', approved: 'Approved', declined: 'Declined' }[s]) + '</h3><p class="small muted">' + esc(txt) + '</p>' +
      (open ? '<div class="row"><button class="btn gold" data-fa="approve">' + (s === 'pending' ? 'Approve (step 1)' : 'Give final approval') + '</button><button class="btn ghost" data-fa="decline">Decline</button></div>' : '') + '</div>';
  }
  // One buyer form (Dec 15 2026): the completed questionnaire is the vetting. Step 1 approves, then step 2; either can decline.
  // An earlier standalone GPU buyer vetting, if linked, still counts.
  function fileVetCard(d) {
    var c = d.client, s = c.file_vetting || null, fv = d.file_vetting || {}, v = d.vetting || {};
    var ap = d.approvers || [], n1 = (ap.filter(function (x) { return x.step === 1; })[0] || {}).name || 'Step 1', n2 = (ap.filter(function (x) { return x.step === 2; })[0] || {}).name || 'step 2';
    var linkedOk = ['approved', 'conditional'].indexOf(v.status) >= 0 && !(v.approval_expires && v.approval_expires < new Date().toISOString().slice(0, 10));
    var expired = s === 'approved' && c.file_vetting_expires && c.file_vetting_expires < new Date().toISOString().slice(0, 10);
    var open = typeof fv.open === 'number' ? fv.open : null;
    var h = s === 'approved' && !expired ? 'Approved' : s === 'first_approved' ? 'Waiting for ' + n2 : s === 'declined' ? 'Declined' : linkedOk ? 'Approved (earlier vetting)' : open ? 'Questionnaire not complete' : 'Waiting for ' + n1;
    var t = s === 'approved' ? (expired ? 'Past its re-vetting date. Approve the file again.' : 'Approved by ' + (c.file_vetting_first_by || '') + ' and ' + (c.file_vetting_by || '') + '. Re-vet by ' + fmtDate(c.file_vetting_expires) + '.')
      : s === 'first_approved' ? n1 + ' approved on ' + fmtDate(c.file_vetting_first_at) + '. The final approval is ' + n2 + '\'s.'
      : s === 'declined' ? 'Declined: ' + (c.file_vetting_note || '') + ' Releases stay blocked.'
      : linkedOk ? 'Linked vetting ' + (v.ref || '') + (v.approval_expires ? ', re-vet by ' + fmtDate(v.approval_expires) : '') + '.'
      : open ? open + ' required question' + (open === 1 ? '' : 's') + ' still open. Approve once the buyer finishes.'
      : open === 0 ? 'The questionnaire is complete. ' + n1 + ' approves first, then ' + n2 + '.' : n1 + ' approves the completed questionnaire first, then ' + n2 + '.';
    if (fv.changed_since && s) t += ' The client has changed answers since this decision.';
    var canAct = !(s === 'approved' && !expired) && (open === 0 || DEMO || s === 'first_approved');
    return '<h3' + (s === 'declined' ? ' style="color:var(--err)"' : '') + '>' + esc(h) + '</h3><div class="small muted">' + esc(t) + '</div>' +
      (canAct ? '<div class="row" style="margin-top:8px"><button class="btn sm gold" data-fv="approve">' + (s === 'first_approved' ? 'Give final approval' : 'Approve (step 1)') + '</button>' + (s === 'declined' ? '' : '<button class="btn sm ghost" data-fv="decline">Decline</button>') + '</div>' : '');
  }
  // Account rep: gets the unfinished-file alerts with Luisa and Amanda. The file's own pick, else the CRM account owner.
  // Link the buyer's GPU buyer vetting to the file. Release checks need a linked vetting that is approved or conditional.
  function vetLine(d) {
    if (DEMO) return '';
    var cs = d.vet_candidates || [], cur = d.client.vetting_id || '';
    if (!cs.length && !cur) return '';
    if (cur && !cs.some(function (v) { return v.id === cur; })) cs = [{ id: cur, ref: d.vetting.ref || 'Linked vetting', entity_name: '', contact_email: '', status: d.vetting.status || '', match: '' }].concat(cs);
    var opts = '<option value="">' + (cur ? 'Unlink this vetting' : 'None linked') + '</option>' + cs.map(function (v) {
      return '<option value="' + esc(v.id) + '"' + (v.id === cur ? ' selected' : '') + '>' + esc((v.match ? '★ ' + v.match + ': ' : '') + v.ref + ' · ' + (v.entity_name || 'no name') + ' · ' + (v.contact_email || '') + ' · ' + v.status) + '</option>'; }).join('');
    var sug = !cur && cs.filter(function (v) { return v.match; }).length;
    return '<label class="small muted" style="display:block;margin-top:8px">' + (cur ? 'Earlier GPU buyer vetting' : sug ? 'Or link an earlier GPU buyer vetting: ' + sug + ' likely match' + (sug > 1 ? 'es' : '') + ' (★)' : 'Or link an earlier GPU buyer vetting') + '<select id="vetpick" style="display:block;width:100%;margin-top:4px">' + opts + '</select></label>';
  }
  function repLine(d) {
    if (!d.reps || !d.reps.length) return '';
    var cur = (d.client.owner_rep || '').toLowerCase(), crm = d.crm_rep;
    var opts = '<option value="">' + (crm ? 'CRM account owner: ' + esc(crm.name) : 'No account rep') + '</option>' + d.reps.map(function (x) {
      var e = (x.email || '').toLowerCase(); return '<option value="' + esc(e) + '"' + (e === cur ? ' selected' : '') + '>' + esc(x.name + ' (' + e + ')') + '</option>'; }).join('');
    return '<label class="small muted" style="display:block;margin-top:8px">Account rep, gets unfinished-file alerts<select id="reppick" style="display:block;width:100%;margin-top:4px">' + opts + '</select></label>';
  }
  function matrix() {
    var d = st.data;
    var rows = d.matrix.slice().sort(function (x, y) { return (y.blockers.length === 0) - (x.blockers.length === 0) || (y.has_stock - x.has_stock); });
    return head() + '<section class="card"><div class="spread"><div><div class="kicker">Who can receive this file now</div><h2>OEM release matrix</h2><p class="sub">Ready means the client authorized it, has not excluded it, and every document it needs is verified and in date. Stock is what our OEM contacts last told us' + (DEMO ? ' (sample figures)' : '') + '.</p></div></div>' +
      '<table class="t matrix"><tr><th>OEM</th><th>Client choice</th><th>Stock</th><th>Status</th><th></th></tr>' + rows.map(function (r) {
        var ready = r.blockers.length === 0, pending = d.releases.filter(function (x) { return x.oem_id === r.oem.id && (x.status === 'prepared' || x.status === 'first_approved' || x.status === 'approved'); })[0];
        return '<tr><td><b>' + esc(r.oem.name) + '</b><div class="small muted">' + esc(r.oem.kind) + '</div></td>' +
          '<td>' + (r.choice === 'open' ? '<span class="pill ok">Open</span>' : r.choice === 'excluded' ? '<span class="pill err">Excluded</span>' : '<span class="pill">Undecided</span>') + '</td>' +
          '<td class="small">' + (r.stock ? (r.has_stock ? '<span class="yes">' + esc(r.stock.units) + ' · ' + esc(r.stock.family) + '</span>' : '<span class="no">None</span>') + '<div class="muted">as of ' + fmtDate(r.stock.as_of) + '</div>' : '<span class="no">No update</span>') + '</td>' +
          '<td>' + (ready ? '<span class="pill ok">Ready to prepare</span><div class="small muted" style="margin-top:4px">' + r.pkg.categories.map(catLabel).map(esc).join(', ') + ' · ' + r.pkg.documents.length + ' docs</div>' : r.blockers.map(function (b) { return '<div class="lockreason">' + esc(b) + '</div>'; }).join('')) + '</td>' +
          '<td>' + (pending ? '<span class="pill gold">' + esc(statusLabel(pending.status)) + '</span>' : ready ? '<button class="btn sm" data-prep="' + esc(r.oem.id) + '">Prepare package</button>' : '') + '</td></tr>';
      }).join('') + '</table></section>';
  }
  function statusLabel(s) { return { first_approved: 'approval 1 of 2', approved: 'approved, ready to send' }[s] || s; }
  function releases() {
    var d = st.data, me = (D.email() || '').toLowerCase(), ap = d.approvers || [], s1 = ap.filter(function (a) { return a.step === 1; })[0], s2 = ap.filter(function (a) { return a.step === 2; })[0];
    var n1 = s1 ? s1.name : 'the first approver', n2 = s2 ? s2.name : 'the final approver';
    return head() + '<section class="card"><div class="kicker">Release log</div><h2>Packages</h2><p class="sub">Every package needs two approvals before it is sent: ' + esc(n1) + ' first, then ' + esc(n2) + '. The rules are checked again at each step, and each approver gets an email when it is their turn. A sent package cannot be recalled here.</p>' +
      (d.releases.length ? '<table class="t"><tr><th>Ref</th><th>OEM</th><th>Contents</th><th>Trail</th><th>Status</th><th></th></tr>' + d.releases.map(function (r) {
        var btn = '';
        if (r.status === 'prepared') btn = (DEMO || !s1 || s1.email === me ? '<button class="btn sm" data-ap="' + esc(r.id) + '">Approve (step 1 of 2)</button> ' : '<span class="small muted">Waiting for ' + esc(n1) + '</span> ') + '<button class="btn sm ghost" data-wd="' + esc(r.id) + '">Withdraw</button>';
        if (r.status === 'first_approved') btn = (DEMO || !s2 || s2.email === me ? '<button class="btn sm" data-ap="' + esc(r.id) + '">Final approval</button> ' : '<span class="small muted">Waiting for ' + esc(n2) + '</span> ') + '<button class="btn sm ghost" data-wd="' + esc(r.id) + '">Withdraw</button>';
        if (r.status === 'approved') btn = '<button class="btn sm gold" data-send="' + esc(r.id) + '">Send package to the team</button> <button class="btn sm ghost" data-wd="' + esc(r.id) + '">Withdraw</button>';
        if (r.status === 'prepared' || r.status === 'first_approved' || r.status === 'approved') btn += ' <button class="btn sm ghost" data-pv="' + esc(r.id) + '">Preview file</button>';
        if (r.status === 'released') btn = '<button class="btn sm ghost" data-ack="' + esc(r.id) + '">OEM confirmed receipt</button>';
        var form = st.withdrawing === r.id ? '<div class="field" style="margin-top:8px"><input id="wdr" placeholder="Why is it being withdrawn?"><div class="row" style="margin-top:6px"><button class="btn sm danger" data-wdgo="' + esc(r.id) + '">Withdraw</button><button class="btn sm ghost" data-wdno="1">Cancel</button></div></div>' : '';
        return '<tr><td class="mono small">' + esc(r.ref) + '</td><td><b>' + esc(r.oem_name) + '</b>' + (r.opportunity ? '<div class="small muted">' + esc(r.opportunity) + '</div>' : '') + '</td><td class="small">' + r.categories.map(catLabel).map(esc).join(', ') + '<br><span class="muted">' + r.document_ids.length + ' documents</span></td>' +
          '<td class="small">Prepared ' + esc(r.prepared_by) + '<br>' + (r.first_approved_by ? 'First approval ' + esc(r.first_approved_by) + '<br>' : '') + (r.approved_by ? 'Final approval ' + esc(r.approved_by) + '<br>' : '') + (r.released_at ? 'Sent ' + fmtDate(r.released_at) + ' to ' + esc(r.recipient || '') : '') + (r.withdraw_reason ? '<span style="color:var(--err)">' + esc(r.withdraw_reason) + '</span>' : '') + '</td>' +
          '<td><span class="pill ' + ({ released: 'ok', acknowledged: 'ok', withdrawn: 'err', approved: 'gold', first_approved: 'gold' }[r.status] || '') + '">' + esc(statusLabel(r.status)) + '</span></td><td style="white-space:nowrap">' + btn + form + '</td></tr>';
      }).join('') + '</table>' : '<p class="muted small">No packages yet. Prepare one from the release matrix.</p>') + '</section>';
  }
  function docs() {
    var d = st.data;
    return head() + '<section class="card"><div class="kicker">Document review</div><h2>Check each document before it can be released</h2><table class="t"><tr><th>Document</th><th>File</th><th>Uploaded</th><th>Status</th><th></th></tr>' +
      d.documents.filter(function (x) { return x.status !== 'superseded'; }).map(function (x) {
        var rej = st.rejecting === x.id ? '<div class="field" style="margin-top:8px"><input id="rjn" placeholder="What does the client need to fix?"><div class="row" style="margin-top:6px"><button class="btn sm danger" data-rjgo="' + esc(x.id) + '">Send back</button><button class="btn sm ghost" data-rjno="1">Cancel</button></div></div>' : '';
        return '<tr><td><b>' + esc(docLabel(x.doc_key)) + '</b></td><td class="small">' + esc(x.file_name) + '<div class="hash">sha256 ' + esc(String(x.sha256).slice(0, 16)) + '…</div></td><td class="small">' + fmtDate(x.uploaded_at) + '<br><span class="muted">' + esc(x.uploaded_by) + '</span></td>' +
          '<td><span class="pill ' + ({ verified: 'ok', rejected: 'err', received: 'gold' }[x.status] || '') + '">' + esc(x.status) + '</span>' + (x.expires_on ? '<div class="small muted">to ' + fmtDate(x.expires_on) + '</div>' : '') + '</td>' +
          '<td style="white-space:nowrap">' + (x.status === 'received' ? '<button class="btn sm" data-vok="' + esc(x.id) + '">Verify</button> <button class="btn sm ghost" data-vrj="' + esc(x.id) + '">Send back</button>' : '') + rej + '</td></tr>';
      }).join('') + '</table></section>';
  }
  // ---------- co-branded status updates to the client (owners and signers), each with a one-click link to their file ----------
  var KINDS = [['in_review', 'In the compliance review'], ['info_needed', 'The reviewers asked for more'], ['approved', 'File submitted to the manufacturer'], ['reminder', 'Reminder: items still open'], ['update', 'General update']];
  function kindLabel(k) { var x = KINDS.filter(function (y) { return y[0] === k; })[0]; return x ? x[1] : k === 'submitted' ? 'Questionnaire complete (automatic)' : k; }
  function updatesView() {
    var ups = st.data.updates || [];
    return head() + '<div class="grid g2"><section class="card"><div class="kicker">Keep the client in the loop</div><h2>Send an update</h2>' +
      '<p class="sub">Goes to the client\'s owners and signers in the CN and SSP design, with the note that NVIDIA and the manufacturer set the review timing, and a one-click link back to their file. Never name a distributor or supply partner here.' + (DEMO ? ' Demo: nothing is sent.' : ' While the hub is in dry run, every email goes only to the dry-run inbox.') + '</p>' +
      '<div class="field"><label for="ukind">Kind of update</label><select id="ukind">' + KINDS.map(function (k) { return '<option value="' + k[0] + '">' + k[1] + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="umsg">Message to the client (needed for "asked for more" and general updates)</label><textarea id="umsg" rows="5" placeholder="For example: The reviewers asked for the data center\'s street address and the expected installation date."></textarea></div>' +
      '<button class="btn" data-a="notify">Send update</button></section>' +
      '<section class="card"><div class="kicker">History</div><h2>' + (ups.length ? ups.length + ' update' + (ups.length > 1 ? 's' : '') + ' sent' : 'Nothing sent yet') + '</h2><ul class="tl">' +
      ups.map(function (u) { return '<li><time>' + fmtTime(u.at) + '</time><span><b>' + esc(kindLabel(u.kind)) + '</b>' + (u.oem ? ' · ' + esc(u.oem) : '') + (u.message ? '<br><span class="small">' + esc(u.message) + '</span>' : '') + '<br><span class="small muted">' + esc(u.actor || '') + (u.recipients != null ? ' · ' + (u.sent || 0) + ' of ' + u.recipients + ' emailed' : '') + '</span></span></li>'; }).join('') + '</ul></section></div>';
  }

  function audit() {
    return head() + '<section class="card"><div class="spread"><div><div class="kicker">Audit</div><h2>Tamper-evident log</h2><p class="sub">Each entry is chained to the one before it with a SHA-256 hash, so any edit or deletion shows up when the chain is checked.</p></div><button class="btn ghost" data-a="chain">Check the chain</button></div><ul class="tl">' +
      st.data.audit.map(function (e) { return '<li><time>' + fmtTime(e.at) + '</time><span>' + esc(e.action) + (e.target ? ' <span class="muted">· ' + esc(e.target) + '</span>' : '') + '<br><span class="small muted">' + esc(e.actor) + ' · ' + esc(e.kind) + '</span></span></li>'; }).join('') + '</ul></section>';
  }

  function formsView() {
    var d = st.data;
    if (!DEMO) {
      return head() + inviteCard() + fileCard() + orderCard() + '<section class="card"><div class="kicker">OEM forms</div><h2>Prepared and signed forms</h2><table class="t"><tr><th>Form</th><th>Status</th><th>Signer</th></tr>' +
        (d.live_forms || []).map(function (f) { var t = f.hub_form_templates || {}; return '<tr><td><b>' + esc(t.title || f.template_key) + '</b>' + (f.po_ref ? '<div class="small muted">PO ' + esc(f.po_ref) + '</div>' : '') + '</td><td><span class="pill ' + (f.needs_resign ? 'err' : f.status === 'signed' ? 'ok' : 'gold') + '">' + (f.needs_resign ? 'sign again' : esc(f.status)) + '</span></td><td class="small">' + esc(f.signer_name || '') + (f.signed_at ? '<br>' + fmtDate(f.signed_at) : '') + '</td></tr>'; }).join('') +
        '</table></section><section class="card" style="margin-top:18px"><div class="kicker">Desk screenings</div><table class="t"><tr><th>Checklist</th><th>Status</th><th>Result</th></tr>' +
        (d.live_screenings || []).map(function (x) { return '<tr><td>' + esc(x.template_key) + '</td><td>' + esc(x.status) + '</td><td>' + (x.hard_stop ? '<span class="pill err">Hard stop</span>' : x.score != null ? 'Score ' + esc(x.score) : '') + '</td></tr>'; }).join('') + '</table></section>';
    }
    var rows = d.forms || [], label = { signed: ['ok', 'Signed'], ready: ['warn', 'With the client to sign'], resign: ['err', 'Answers changed. Client to sign again'], needs_answers: ['', 'Client answers open'], waiting_site: ['gold', 'Waiting on the data center'] };
    var html = head() + '<section class="card"><div class="kicker">OEM forms</div><h2>Each OEM\'s form, built from the client\'s answers</h2><p class="sub">The client and the data center sign their own forms in the hub. Nobody on the desk can sign one. A signed form lands in Document review for you to verify like any other document.</p>' +
      (rows.length ? '<table class="t"><tr><th>Form</th><th>Signer</th><th>Status</th><th></th></tr>' + rows.map(function (f) {
        var l = label[f.status] || ['', f.status];
        return '<tr><td><b>' + esc(f.title) + '</b>' + (f.status === 'needs_answers' ? '<div class="small muted">' + f.open.length + ' answer' + (f.open.length > 1 ? 's' : '') + ' open</div>' : '') + '</td><td class="small">' + (f.signer === 'data_center' ? 'Data center' + (f.site_contact && f.site_contact.name ? ': ' + esc(f.site_contact.name) : '') : 'Client') + '</td>' +
          '<td><span class="pill ' + l[0] + '">' + l[1] + '</span>' + (f.signed && f.status === 'signed' ? '<div class="small muted">' + esc(f.signed.signer) + ' · ' + fmtDate(f.signed.signed_at) + '</div>' : '') + '</td>' +
          '<td>' + (f.status === 'waiting_site' ? '<button class="btn sm ghost" data-site="' + esc(f.key) + '" title="Stands in for the site signing from its own link">Simulate the site signing</button>' : '') + '</td></tr>';
      }).join('') + '</table>' : '<p class="small muted">The questionnaire is not loaded in this view.</p>') + '</section>';
    var spec = d.screening_spec;
    if (spec) Object.keys(spec).forEach(function (k) { html += screeningCard(k, spec[k], (d.screenings || {})[k]); });
    return html;
  }
  // This order: the desk's own answers (PO, part numbers and quantities, ECCN...). Per-PO forms wait on these.
  // An RTX card in the order lines or in the client's CRM quotes adds the PNY export questionnaire.
  function orderCard() {
    var o = st.order;
    if (!o) { if (!st.orderLoading) { st.orderLoading = true; D.order().then(function (r) { st.order = r || { questions: [] }; st.orderLoading = false; render(); }).catch(function (e) { st.orderLoading = false; st.order = { questions: [], error: e.message }; render(); }); } return '<section class="card" style="margin-bottom:18px"><div class="kicker">This order</div><p class="small muted">Loading the order details...</p></section>'; }
    if (!o.questions.length) return o.error ? '<section class="card" style="margin-bottom:18px"><div class="kicker">This order</div><p class="small muted">' + esc(o.error) + '</p></section>' : '';
    return '<section class="card" style="margin-bottom:18px"><div class="spread"><div><div class="kicker">This order</div><h2>Order details for the per-order forms</h2><p class="sub">The client never sees these questions. Each signed per-order form is tied to the PO entered here.</p></div>' +
      '<div class="small" style="text-align:right">' + (o.rtx && o.rtx.length ? '<span class="pill gold">RTX found: PNY questionnaire required</span><div class="muted" style="margin-top:6px">' + o.rtx.slice(0, 4).map(esc).join('<br>') + '</div>' : '<span class="pill">No RTX card found</span>') + '</div></div>' +
      o.questions.map(function (q) {
        var v = o.answers[q.id], id = 'ord_' + q.id.replace(/\W/g, '_');
        var input = q.type === 'textarea' ? '<textarea id="' + id + '" data-ord="' + esc(q.id) + '" rows="3">' + esc(v || '') + '</textarea>'
          : q.type === 'yesno' ? '<select id="' + id + '" data-ord="' + esc(q.id) + '"><option value=""></option><option value="yes"' + (v === 'yes' ? ' selected' : '') + '>Yes</option><option value="no"' + (v === 'no' ? ' selected' : '') + '>No</option></select>'
          : '<input id="' + id + '" data-ord="' + esc(q.id) + '" value="' + esc(v == null ? '' : v) + '">';
        return '<div class="field"><label for="' + id + '">' + esc(q.label) + (q.required ? '' : ' <span class="muted">(optional)</span>') + '</label>' + input + '<div class="small muted">' + (q.help ? esc(q.help) + ' ' : '') + (q.used_by.length ? 'Used by: ' + q.used_by.map(esc).join(', ') : '') + '</div></div>';
      }).join('') + '<div class="row" style="margin-top:10px"><button class="btn sm" data-a="ordsave">Save order details</button></div></section>';
  }
  // The client's questionnaire as the desk sees it (Dec 15 2026): the manufacturers picked, what is still missing
  // (highlighted), what Vera filled from forwarded paperwork, and the supplier questions, held until we shop the requirement.
  function fileCard() {
    var f = st.fileQ;
    if (!f) { if (!st.fileLoading) { st.fileLoading = true; D.fileQ().then(function (r) { st.fileQ = r; st.fileLoading = false; render(); }).catch(function (e) { st.fileLoading = false; st.fileQ = { error: e.message }; render(); }); } return '<section class="card" style="margin-bottom:18px"><div class="kicker">Client file</div><p class="small muted">Loading the questionnaire...</p></section>'; }
    if (f.error) return '<section class="card" style="margin-bottom:18px"><div class="kicker">Client file</div><p class="small muted">' + esc(f.error) + '</p></section>';
    var can = ['analyst', 'approver', 'admin'].indexOf(D.who()) >= 0, miss = f.missing || [];
    return '<section class="card" style="margin-bottom:18px"><div class="spread"><div><div class="kicker">Client file</div><h2>' + f.answered + ' of ' + f.required + ' required answers in</h2>' +
      '<p class="sub">' + (f.submitted_at ? 'Submitted by the client ' + fmtTime(f.submitted_at) + '. ' : 'Not submitted yet. ') + (f.from_paperwork ? f.from_paperwork + ' answer' + (f.from_paperwork > 1 ? 's' : '') + ' filled from paperwork forwarded to Vera. ' : '') + 'Picking a manufacturer here adds only the questions its forms need.</p></div>' +
      '<div style="text-align:right"><span class="pill ' + (miss.length || !f.picked ? 'warn' : 'ok') + '">' + (!f.picked ? 'No manufacturer picked' : miss.length ? miss.length + ' still needed' : 'Complete') + '</span></div></div>' +
      '<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px">' + f.manufacturers.map(function (m) {
        var on = m.choice === 'open';
        return '<button class="btn sm ' + (on ? '' : 'ghost') + '" data-fpick="' + esc(m.id) + '" data-on="' + (on ? 1 : 0) + '"' + (can && m.choice !== 'excluded' ? '' : ' disabled') + ' title="' + (m.choice === 'excluded' ? 'The client excluded this manufacturer' : on ? 'Picked. Click to remove' : 'Click to pick for the client') + '">' + (on ? '✓ ' : '') + esc(m.name) + (m.choice === 'excluded' ? ' (excluded)' : '') + '</button>';
      }).join('') + '</div>' +
      (miss.length ? '<h3 style="margin-top:16px">Still needed</h3><ul class="tl">' + miss.slice(0, 60).map(function (q) { return '<li style="background:var(--warn-wash,#FBF3E2);padding:6px 10px;border-radius:4px"><span><span class="small muted">' + esc(q.section) + '</span><br>' + esc(q.label) + '</span></li>'; }).join('') + '</ul>' + (miss.length > 60 ? '<p class="small muted">and ' + (miss.length - 60) + ' more</p>' : '') : '') +
      (f.differ && f.differ.length ? '<div class="spread" style="margin-top:12px;padding:10px 12px;border:1px solid var(--gold);border-radius:8px;background:var(--wash)"><div class="small"><b>' + f.differ.length + ' suggested change' + (f.differ.length > 1 ? 's' : '') + ' from new paperwork</b> need' + (f.differ.length > 1 ? '' : 's') + ' an admin\'s OK: ' + f.differ.map(function (d) { return esc(d.label); }).join('; ') + '.</div><button class="btn sm gold" data-v="answers">Review in Answers</button></div>' : '') +
      '<div class="spread" style="margin-top:14px;border-top:1px solid var(--line-2);padding-top:12px"><div class="small">' + (f.supply_open ? '<b>Supplier forms are released</b> for the client to sign' + (f.supply_opened_by ? ' (opened by ' + esc(f.supply_opened_by) + (f.supply_opened_at ? ', ' + fmtDate(f.supply_opened_at) : '') + ')' : '') + '.'
        : '<b>Supplier forms are held</b>. The client already answers every supplier question in the questionnaire; release the forms for signing once we have shopped the requirement.') + '</div>' +
      (can ? '<button class="btn sm ' + (f.supply_open ? 'ghost' : '') + '" data-fsupply="' + (f.supply_open ? 0 : 1) + '">' + (f.supply_open ? 'Hold supplier forms' : 'Release supplier forms') + '</button>' : '') + '</div></section>';
  }
  // A file Vera opened from a teammate's forwarded paperwork (Dec 15 2026, Amanda): enter the client's real company name and
  // contact, preview the thank-you email, then send it. The client gets a one-click link into their file. Nothing goes out
  // until someone on the desk presses Send.
  function inviteCard() {
    var f = st.fileQ; if (!f || f.error || !f.vera_contact) return '';
    var can = ['analyst', 'approver', 'admin'].indexOf(D.who()) >= 0, c = f.company || {}, v = f.vera_contact || {}, I = st.inv || (st.inv = { legal: c.legal_name || '', shown: c.display_name || '', name: v.name || '', title: v.title || '', email: v.email || '' });
    var sent = f.invites || [], clients = (f.members || []);
    var fld = function (id, label, val, hint) { return '<div class="field"><label for="' + id + '">' + label + '</label><input id="' + id + '" value="' + esc(val || '') + '"' + (can ? '' : ' disabled') + '>' + (hint ? '<div class="small muted">' + hint + '</div>' : '') + '</div>'; };
    return '<section class="card" style="margin-bottom:18px"><div class="spread"><div><div class="kicker">Opened by Vera</div><h2>Client details and invite</h2>' +
      '<p class="sub">Vera opened this file from forwarded paperwork. Check the company name and the client contact, then send them a thank-you email with a link to finish and authorize their file.</p></div>' +
      '<div style="text-align:right">' + (sent.length ? '<span class="pill ok">Invited ' + fmtTime(sent[0].at) + '</span><div class="small muted" style="margin-top:6px">' + esc(sent[0].target) + '</div>' : clients.length ? '<span class="pill">' + clients.length + ' contact' + (clients.length > 1 ? 's' : '') + ' on file</span>' : '<span class="pill warn">Client not invited yet</span>') + '</div></div>' +
      '<div class="grid g2">' + fld('inv_legal', 'Legal company name', I.legal) + fld('inv_shown', 'Name the client goes by <span class="muted">(optional)</span>', I.shown) +
      fld('inv_name', 'Contact full name', I.name, 'They sign as this name, so use their full legal name.') + fld('inv_title', 'Contact title', I.title) + fld('inv_email', 'Contact email', I.email, 'A company address is best. Our own addresses cannot sign client forms.') + '</div>' +
      (can ? '<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-a="invprev">Preview email</button><button class="btn sm" data-a="invsend"' + (st.invPreview ? '' : ' disabled title="Preview the email first"') + '>Send invite to client</button></div>' : '<p class="small muted">An analyst, approver or admin sends the invite.</p>') +
      (st.invPreview ? '<div class="small muted" style="margin-top:12px">To ' + esc(st.invPreview.to) + ' · Subject: ' + esc(st.invPreview.subject) + '</div><iframe title="Email preview" sandbox="" style="width:100%;height:720px;border:1px solid var(--line-2);border-radius:6px;margin-top:6px;background:#fff" srcdoc="' + esc(st.invPreview.html) + '"></iframe>' : '') +
      '</section>';
  }
  function invRead() { var g = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }; st.inv = { legal: g('inv_legal'), shown: g('inv_shown'), name: g('inv_name'), title: g('inv_title'), email: g('inv_email').toLowerCase() }; return { legal_name: st.inv.legal, display_name: st.inv.shown || null, contact: { name: st.inv.name, title: st.inv.title || null, email: st.inv.email } }; }
  function screeningCard(k, sp, saved) {
    var done = saved && saved.status === 'complete', cur = st.scr[k] || (saved ? saved.items : null) || {};
    if (!st.scr[k]) { st.scr[k] = {}; Object.keys(cur).forEach(function (f) { st.scr[k][f] = cur[f]; }); cur = st.scr[k]; }
    var w = sp.weights || {}, total = 0, stop = false, open = 0;
    sp.items.forEach(function (it) { var a = cur[it.field]; if (!a) open++; else if (a === 'Yes') { total += w[it.field] || 0; if ((w[it.field] || 0) >= 999) stop = true; } });
    var stale = done && saved.revision !== st.data.intake_revision;
    return '<section class="card" style="margin-top:18px"><div class="spread"><div><div class="kicker">Desk screening · not shown to the client</div><h2>' + esc(sp.title) + '</h2>' +
      '<p class="sub">Suggestions come from the client\'s answers. Each item needs an analyst\'s own Yes or No; open items are never treated as clear.' + (sp.weights ? ' Scored with the checklist\'s own weights. Any item weighted 999 is a hard stop.' : '') + '</p></div>' +
      '<div style="text-align:right">' + (sp.weights ? '<div class="score' + (stop ? ' stop' : '') + '">' + (stop ? 'Hard stop' : total) + '</div>' : '') + '<div class="small muted">' + (done ? (stale ? '<span class="pill warn">Answers changed. Screen again</span>' : '<span class="pill ' + (saved.hard_stop ? 'err' : 'ok') + '">Completed by ' + esc(saved.by) + '</span>') : open + ' of ' + sp.items.length + ' open') + '</div></div></div>' +
      '<table class="t"><tr><th>Item</th><th>Suggested</th><th>Analyst</th></tr>' + sp.items.map(function (it) {
        var a = cur[it.field];
        return '<tr><td><b>' + esc(it.label) + '</b><div class="small muted">' + esc(it.basis || '') + '</div></td><td>' + (it.suggested ? '<span class="pill ' + (it.suggested === 'Yes' ? 'warn' : '') + '">' + esc(it.suggested) + '</span>' : '<span class="small muted">Analyst check</span>') + '</td>' +
          '<td style="white-space:nowrap">' + ['Yes', 'No'].map(function (v) { return '<label class="chk" style="margin-right:8px"><input type="radio" name="s_' + esc(k) + '_' + esc(it.field) + '" data-scr="' + esc(k) + '" data-fld="' + esc(it.field) + '" value="' + v + '"' + (a === v ? ' checked' : '') + (done ? ' disabled' : '') + '> ' + v + '</label>'; }).join('') + '</td></tr>';
      }).join('') + '</table><div class="row" style="margin-top:12px">' +
      (done ? '<button class="btn sm ghost" data-rescr="' + esc(k) + '">Start a new screening</button>' : '<button class="btn sm ghost" data-scrsave="' + esc(k) + '">Save draft</button><button class="btn sm" data-scrdone="' + esc(k) + '">Complete screening</button>') + '</div></section>';
  }
  function answersView() { return '<div id="ans-host"></div>'; }
  function render() {
    if (!st.data) return;
    root.innerHTML = frame({ matrix: matrix, forms: formsView, releases: releases, updates: updatesView, docs: docs, audit: audit, answers: answersView }[st.view]());
    // The answers editor keeps its own state, so it lives in one element that survives desk re-renders.
    var host = document.getElementById('ans-host');
    if (host && window.HubAnswers) { st.ansEl = st.ansEl || document.createElement('div'); host.replaceWith(st.ansEl); window.HubAnswers.mount(st.ansEl, D.answers, toast, st.clientId); }
  }
  function load() { return D.data(st.clientId).then(function (d) { st.data = d; render(); }); }
  function run(p, ok) { return p.then(function () { if (ok) toast(ok); return load(); }).catch(function (e) { toast(e.message, true); }); }

  root.addEventListener('click', function (e) {
    var t = e.target.closest('button,[data-a]'); if (!t) return; var ds = t.dataset;
    if (ds.v) { st.view = ds.v; render(); }
    if (ds.as) { window.HubDemo.desk.as(ds.as); render(); toast('Now acting as the ' + ds.as); }
    if (ds.prep) { var row = st.data.matrix.filter(function (r) { return r.oem.id === ds.prep; })[0]; run(D.prepare(row), 'Package prepared. It now needs two approvals.').then(function () { st.view = 'releases'; render(); }); }
    if (ds.ap) { var was = (st.data.releases.filter(function (y) { return y.id === ds.ap; })[0] || {}).status; run(D.approve(ds.ap), was === 'first_approved' ? 'Final approval recorded. It is ready to send.' : 'First approval recorded. The final approver has been emailed.'); }
    if (ds.site) run(D.siteSigned(ds.site), 'Recorded as signed by the site (demo). It is now in Document review.');
    if (ds.scrsave) run(D.screen(ds.scrsave, st.scr[ds.scrsave] || {}, false), 'Draft saved.');
    if (ds.scrdone) run(D.screen(ds.scrdone, st.scr[ds.scrdone] || {}, true), 'Screening completed.');
    if (ds.rescr) { st.scr[ds.rescr] = {}; run(D.rescreen(ds.rescr), 'New screening started.'); }
    // One send per click: the button locks until the result is back, so a double click cannot send a package twice.
    if (ds.send) { if (st.sending) return; st.sending = true; t.disabled = true; run(D.send(ds.send), DEMO ? 'Marked released (demo: nothing was sent).' : 'Sent to the account rep and logged. Once it is submitted to the manufacturer, send the client an In review update.').finally(function () { st.sending = false; }); }
    // The exact compliance file the send would attach (cover, contents with hashes, answers by category), opened in a new tab.
    if (ds.pv) {
      if (st.previewing) return; st.previewing = true; t.disabled = true; var w0 = window.open('', '_blank');
      toast('Building the compliance file...');
      D.preview(ds.pv).then(function (j) {
        var bin = atob(j.pdf), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        var url = URL.createObjectURL(new Blob([u], { type: 'application/pdf' }));
        if (w0) w0.location.href = url; else { var a = document.createElement('a'); a.href = url; a.download = j.name || 'compliance-file.pdf'; a.click(); }
        toast('Preview ready. Nothing was sent.');
      }).catch(function (e) { if (w0) w0.close(); toast(e.message || 'Could not build the preview.', true); }).finally(function () { st.previewing = false; t.disabled = false; });
    }
    if (ds.ack) run(D.ack(ds.ack), 'Receipt recorded.');
    if (ds.fa) {
      if (ds.fa === 'decline') { var why = window.prompt('Why are you declining this file? The client loses access. We do not email them.'); if (!why || why.trim().length < 10) return toast('Give a reason of at least 10 characters.', true); run(D.fileApprove('decline', why.trim()), 'File declined. The client can no longer sign in.'); }
      else run(D.fileApprove('approve'), st.data.client.desk_approval === 'pending' ? 'First approval recorded. The final approver has been emailed.' : 'File approved. The client was emailed.');
    }
    if (ds.fv) {
      if (ds.fv === 'decline') { var fw = window.prompt('Why are you declining this buyer\'s vetting? Releases stay blocked. We do not email the client.'); if (!fw || fw.trim().length < 10) return toast('Give a reason of at least 10 characters.', true); run(D.fileVetting('decline', fw.trim()), 'Vetting declined. Releases stay blocked.'); }
      else run(D.fileVetting('approve'), st.data.client.file_vetting === 'first_approved' ? 'Vetting approved. Releases can go ahead once the rest is in place.' : 'First vetting approval recorded. The final approver has been emailed.');
    }
    if (ds.wd) { st.withdrawing = ds.wd; render(); }
    if (ds.wdno) { st.withdrawing = null; render(); }
    if (ds.wdgo) run(D.withdraw(ds.wdgo, (document.getElementById('wdr').value || '').trim()), 'Withdrawn.').then(function () { st.withdrawing = null; render(); });
    if (ds.vok) run(D.verifyDoc(ds.vok, true), 'Verified.');
    if (ds.vrj) { st.rejecting = ds.vrj; render(); }
    if (ds.rjno) { st.rejecting = null; render(); }
    if (ds.rjgo) run(D.verifyDoc(ds.rjgo, false, (document.getElementById('rjn').value || '').trim()), 'Sent back to the client.').then(function () { st.rejecting = null; render(); });
    if (ds.a === 'notify') { var uk = document.getElementById('ukind').value, um = (document.getElementById('umsg').value || '').trim(); run(D.notify(uk, um), DEMO ? 'Update recorded (demo: nothing was sent).' : 'Update sent to the client and logged.'); }
    if (ds.fpick) { var pk = {}; pk[ds.fpick] = ds.on === '1' ? 'clear' : 'open'; D.fileQ({ picks: pk }).then(function (r) { st.fileQ = r; render(); toast('Saved. The client now sees only the questions those manufacturers need.'); }).catch(function (x) { toast(x.message, true); }); }
    if (ds.a === 'invprev') { D.veraInvite(invRead()).then(function (r) { st.invPreview = r; render(); }).catch(function (x) { toast(x.message, true); }); }
    if (ds.a === 'invsend') {
      var p = invRead(); if (!st.invPreview) return toast('Preview the email first.', true);
      if (String(st.invPreview.to || '').toLowerCase() !== p.contact.email) { st.invPreview = null; render(); return toast('The email address changed. Preview again before sending.', true); }
      if (st.invSending || !confirm('Send the thank-you invite to ' + p.contact.email + ' now? This saves the company and contact details on the file and emails the client a link to finish it.')) return;
      st.invSending = true; t.disabled = true;
      D.veraInvite(Object.assign(p, { send: true })).then(function (r) { st.invPreview = null; st.fileQ = null; toast(r.emailed ? 'Invite sent to ' + r.to + '.' : DEMO ? 'Saved (demo: nothing was sent).' : 'Details saved, but the email did not go out. Try again in a few minutes.', !r.emailed && !DEMO); return load(); })
        .catch(function (x) { toast(x.message, true); }).finally(function () { st.invSending = false; });
    }
    if (ds.fsupply) { if (ds.fsupply === '1' && !confirm('Release the supplier forms for this client to sign? Do this once we have shopped their requirement.')) return; D.fileQ({ supply_open: ds.fsupply === '1' }).then(function (r) { st.fileQ = r; render(); toast(r.supply_open ? 'Supplier forms are released to the client. We sent no email.' : 'Supplier forms are held again.'); }).catch(function (x) { toast(x.message, true); }); }
    if (ds.a === 'ordsave') {
      var ans = {}; Array.prototype.forEach.call(root.querySelectorAll('[data-ord]'), function (el) { ans[el.dataset.ord] = el.value.trim(); });
      D.order(ans).then(function (r) { st.order = r; render(); toast(r && r.changed ? 'Order details saved. Forms that used them update now.' : 'Nothing changed.'); }).catch(function (x) { toast(x.message, true); });
    }
    if (ds.a === 'chain') D.verifyChain().then(function (b) { toast(b && b.length ? 'Chain broken at entry ' + b[0].broken_at + '. Escalate to an admin.' : 'Chain intact: no entry has been changed or removed.', b && b.length); }).catch(function (x) { toast(x.message, true); });
  });
  root.addEventListener('change', function (e) {
    if (e.target.id === 'pick') { st.clientId = e.target.value; st.scr = {}; st.order = null; st.fileQ = null; st.inv = null; st.invPreview = null; load(); }
    if (e.target.id === 'vetpick') { var vp = e.target.value, vc = (st.data.vet_candidates || []).filter(function (v) { return v.id === vp; })[0];
      if (!vp && !confirm('Unlink the earlier vetting from this file? Releases then need the desk to approve the completed file as the vetting.')) { render(); return; }
      if (vc && !vc.match && !confirm('This vetting does not match the file by email, ref or company. Link ' + vc.ref + ' (' + (vc.entity_name || '') + ') to ' + st.data.client.legal_name + '?')) { render(); return; }
      run(D.linkVetting(vp), vp ? 'Vetting ' + (vc ? vc.ref : '') + ' linked. Release checks now use it.' : 'Vetting unlinked.'); }
    if (e.target.id === 'reppick') run(D.setRep(e.target.value), e.target.value ? 'Account rep saved. They now get the unfinished-file alerts.' : 'Account rep set to the CRM account owner.');
    if (e.target.dataset.scr) { (st.scr[e.target.dataset.scr] = st.scr[e.target.dataset.scr] || {})[e.target.dataset.fld] = e.target.value; render(); }
  });

  window.HubDesk = {
    start: function () {
      return D.init().then(D.clients).then(function (cs) {
        // Open files first, closed ones last, so the picker leads with live work.
        cs = cs.filter(function (c) { return c.status !== 'closed'; }).concat(cs.filter(function (c) { return c.status === 'closed'; }));
        st.clients = cs;
        var want = new URLSearchParams(location.search).get('client');
        // Default (Dec 19): never a closed file. An open file awaiting desk
        // approval first, then the newest open file, then whatever there is.
        var open = cs.filter(function (c) { return c.status !== 'closed'; });
        var newest = open.slice().sort(function (a, b) { return String(b.created_at || '') < String(a.created_at || '') ? -1 : String(b.created_at || '') > String(a.created_at || '') ? 1 : 0; })[0];
        st.clientId = (cs.filter(function (c) { return c.id === want; })[0] || open.filter(function (c) { return c.desk_approval === 'pending' || c.desk_approval === 'first_approved'; })[0] || newest || cs[0] || {}).id;
        return st.clientId ? load() : (root.innerHTML = frame('<div class="card">No client files yet.</div>')); })
        .catch(function (e) { root.innerHTML = '<div class="signin"><h2>Compliance desk</h2><p class="muted">' + (e.message === 'signin' ? 'Sign in on the review desk first, then come back.' : esc(e.message)) + '</p><a class="btn" href="review.html">Go to the review desk</a></div>'; });
    },
    refresh: function () { return st.clientId ? load() : null; }
  };
  if (!window.HUB_DEFER_START) window.HubDesk.start();
})();
