/* Compliance Hub · client app. Talks only to the compliance-hub function (never to the CRM tables).
   ?demo=1 runs against hub-demo.js with sample data. */
(function () {
  'use strict';
  var FN = 'https://stpkhpxhqzgruorrupaw.supabase.co/functions/v1/compliance-hub';
  var DEMO = /[?&]demo=1\b/.test(location.search) || window.HUB_FORCE_DEMO === true;
  var SKEY = 'cn-hub-session';
  var root = document.getElementById('hub-root');
  var store = { get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return store.m[k] || null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) { store.m[k] = v; } }, del: function (k) { try { sessionStorage.removeItem(k); } catch (e) { delete store.m[k]; } }, m: {} };
  var st = { me: null, tab: 'overview', auth: { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }, email: '', codeSent: false };

  // ---------- utilities ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(s) { if (!s) return ''; var x = new Date(s.length === 10 ? s + 'T12:00:00' : s); return x.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  function fmtTime(s) { var x = new Date(s); return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function daysTo(s) { return s ? Math.round((new Date(s + 'T12:00:00') - new Date()) / 864e5) : null; }
  function toast(m, bad) { var t = document.createElement('div'); t.className = 'toast' + (bad ? ' err' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3800); }
  function api(route, body) {
    if (DEMO) return window.HubDemo.client(route, body);
    return fetch(FN + '?r=' + encodeURIComponent(route), { method: route === 'me' ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-session': store.get(SKEY) || '' }, body: route === 'me' ? undefined : JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (j) { if (r.status === 401) { store.del(SKEY); st.me = null; render(); } if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  function act(p, ok) { return p.then(function () { if (ok) toast(ok); return refresh(); }).catch(function (e) { toast(e.message, true); }); }
  function refresh() { return api('me').then(function (me) { st.me = me; render(); }); }
  function prefOf(oemId) { var p = (st.me.prefs || []).filter(function (x) { return x.oem_id === oemId; })[0]; return p ? p.choice : null; }
  function activeAuth() { return (st.me.authorizations || []).filter(function (a) { return a.status === 'active'; })[0] || null; }
  function catLabel(k) { var c = st.me.categories.filter(function (x) { return x.key === k; })[0]; return c ? c.label : k; }
  function docLabel(k) { var t = st.me.doc_types.filter(function (x) { return x.key === k; })[0]; return t ? t.label : k; }
  function oemName(i) { var o = st.me.oems.filter(function (x) { return x.id === i; })[0]; return o ? o.name : 'OEM'; }
  function currentDoc(key) { return st.me.documents.filter(function (x) { return x.doc_key === key && x.status !== 'superseded'; })[0] || null; }
  function canSign() { return ['owner', 'signer'].indexOf(st.me.member.role) >= 0; }
  function canUpload() { return st.me.member.role !== 'viewer'; }

  // ---------- frame ----------
  function frame(inner) {
    var me = st.me, c = me && me.client;
    var name = c ? (c.display_name || c.legal_name) : '';
    var initials = name.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    var tabs = me ? [['overview', 'Overview'], ['documents', 'Documents', needDocs()], ['oems', 'OEM choices'], ['authorize', 'Authorize'], ['activity', 'Activity']]
      .concat(me.member.role === 'owner' ? [['team', 'Team']] : []) : [];
    return (DEMO ? '<div class="sample-bar"><b>Sample data.</b> A fictional client with placeholder OEM requirements. Nothing here is sent anywhere. <a href="#" data-a="reset">Reset demo</a></div>' : '') +
      '<header class="hub-top"><div class="wrap"><div class="hub-mast">' +
      '<span class="lockup"><img class="cn" src="assets/brand/cn-white.png" alt="The Chief Negotiators"><span class="bar"></span><img class="ssp" src="assets/brand/ssp-white.png" alt="Strategic Supply Partners"></span>' +
      (c ? '<span class="client-mark"><span>Prepared for<br><b>' + esc(name) + '</b></span><span class="logo">' + esc(initials) + '</span></span>' : '<span class="secure"><i></i>Secure client portal</span>') +
      '</div>' + (me ? '<div class="hub-hero"><div class="eyebrow">Compliance Hub · ' + esc(c.ref) + '</div><h1>One compliance file. Released only where you say.</h1>' +
      '<p>Keep your company information and documents current in one place, choose the manufacturers you are open to, and sign once to let us share your file with them. You can see every release and change your mind at any time.</p>' +
      '<nav class="hub-tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-tab="' + esc(t[0]) + '" aria-selected="' + (st.tab === t[0]) + '">' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</nav></div>' : '') +
      '</div></header><main class="hub-main"><div class="wrap">' + inner + '</div></main>' +
      '<footer class="hub-foot"><div class="wrap">Chief Negotiators LLC · Strategic Supply Partners Pty Ltd · <a href="privacy.html">Privacy</a>' + (me ? ' · Signed in as ' + esc(me.member.email) + ' · <a href="#" data-a="signout">Sign out</a>' : '') + '</div></footer>';
  }

  // ---------- sign in ----------
  function signin() {
    return '<div class="signin"><div class="kicker">Client sign-in</div><h2>Your Compliance Hub</h2><p class="muted small">Enter the email address we invited. We send a one-time code each time you sign in, so there is no password to keep.</p>' +
      (!st.codeSent ? '<div class="field"><label for="em">Work email</label><input id="em" type="email" autocomplete="email" value="' + esc(st.email || (DEMO ? 'jordan@northwind.example' : '')) + '"></div><button class="btn" data-a="code">Email me a code</button>'
        : '<div class="field"><label for="cd">Six-digit code sent to ' + esc(st.email) + '</label><input id="cd" inputmode="numeric" maxlength="6" autocomplete="one-time-code"' + (DEMO ? ' placeholder="Demo code: 123456"' : '') + '></div><div class="row"><button class="btn" data-a="verify">Sign in</button><button class="btn ghost" data-a="back">Use another email</button></div>') +
      '</div>';
  }

  // ---------- overview ----------
  function needDocs() {
    if (!st.me) return 0;
    var req = {}; st.me.oems.forEach(function (o) { if (prefOf(o.id) === 'open') o.required_docs.forEach(function (k) { req[k] = 1; }); });
    return Object.keys(req).filter(function (k) { var x = currentDoc(k); return !x || x.status === 'rejected' || (x.expires_on && daysTo(x.expires_on) < 0); }).length;
  }
  function overview() {
    var me = st.me, a = activeAuth(), open = me.oems.filter(function (o) { return prefOf(o.id) === 'open'; });
    var vetOk = me.vetting && ['approved', 'conditional'].indexOf(me.vetting.status) >= 0;
    var missing = needDocs();
    var steps = [
      ['Company profile and buyer dossier', vetOk ? 'Approved' + (me.vetting.approval_expires ? '. Re-vetting due ' + fmtDate(me.vetting.approval_expires) + '.' : '.') : 'Under review by our compliance desk.', vetOk],
      ['Choose the OEMs you are open to', open.length ? open.length + ' open, ' + me.oems.filter(function (o) { return prefOf(o.id) === 'excluded'; }).length + ' excluded.' : 'None chosen yet.', open.length > 0 || me.client.open_to_new_oems],
      ['Upload the documents those OEMs need', missing ? missing + ' still needed or out of date.' : 'Everything your open OEMs need is on file.', missing === 0 && open.length > 0],
      ['Sign the release authorization', a ? 'Signed ' + fmtDate(a.signed_at) + ' by ' + a.signer_name + '. Valid until ' + fmtDate(a.valid_until) + '.' : 'Not signed yet. We share nothing until you sign.', !!a]
    ];
    var done = steps.filter(function (s) { return s[2]; }).length, pct = Math.round(done / steps.length * 100);
    var firstOpen = steps.findIndex ? steps.findIndex(function (s) { return !s[2]; }) : -1;
    var expiring = me.documents.filter(function (x) { return x.status === 'verified' && x.expires_on && daysTo(x.expires_on) <= 30; });
    var rel = me.releases || [];
    return '<div class="grid g2"><section class="card"><div class="kicker">Readiness</div><h2>' + (pct === 100 ? 'Your file is ready to share' : 'Your file is ' + pct + '% ready') + '</h2>' +
      '<div class="ready" style="margin-top:12px"><div class="ring" style="--p:' + pct + '"><div><div><b>' + done + '/' + steps.length + '</b><br><span>steps</span></div></div></div><ul class="steps">' +
      steps.map(function (s, i) { return '<li class="' + (s[2] ? 'done' : (i === firstOpen ? 'now' : '')) + '"><span class="ck">' + (s[2] ? '✓' : '') + '</span><div><div class="t">' + s[0] + '</div><div class="d">' + esc(s[1]) + '</div></div></li>'; }).join('') +
      '</ul></div></section>' +
      '<section class="card"><div class="kicker">Where your file has gone</div><h2>' + (rel.length ? rel.length + ' release' + (rel.length > 1 ? 's' : '') : 'No releases yet') + '</h2><p class="sub">Every time we share your file with an OEM, it shows here with exactly what went.</p>' +
      (rel.length ? '<table class="t"><tr><th>OEM</th><th>Shared</th><th>When</th></tr>' + rel.slice(0, 5).map(function (r) { return '<tr><td><b>' + esc(oemName(r.oem_id)) + '</b><div class="small muted">' + esc(r.purpose || '') + '</div></td><td class="small">' + r.categories.map(catLabel).map(esc).join(', ') + '</td><td class="small">' + fmtDate(r.released_at) + (r.status === 'acknowledged' ? '<br><span class="pill ok">Received</span>' : '') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">Nothing has been shared. ' + (a ? 'We will prepare a package when an OEM you are open to has stock that fits your order.' : 'Sign the authorization when you are ready.') + '</p>') +
      '</section></div>' +
      (expiring.length ? '<section class="card" style="margin-top:18px"><div class="kicker">Coming up</div><h3>Documents to renew</h3>' + expiring.map(function (x) { var n = daysTo(x.expires_on); return '<div class="spread small" style="padding:8px 0;border-top:1px solid var(--line-2)"><span>' + esc(docLabel(x.doc_key)) + '</span><span class="pill ' + (n < 0 ? 'err' : 'warn') + '">' + (n < 0 ? 'Expired ' + fmtDate(x.expires_on) : 'Expires ' + fmtDate(x.expires_on)) + '</span></div>'; }).join('') + '</section>' : '') +
      '<section class="card" style="margin-top:18px"><div class="spread"><div><div class="kicker">Next step</div><h3>' + (firstOpen < 0 ? 'Nothing needed from you right now' : esc(steps[firstOpen][0])) + '</h3></div>' +
      (firstOpen >= 0 ? '<button class="btn gold" data-tab="' + ['overview', 'oems', 'documents', 'authorize'][firstOpen] + '">Continue</button>' : '') + '</div></section>';
  }

  // ---------- documents ----------
  function documents() {
    var me = st.me, byCat = {};
    me.doc_types.forEach(function (t) { (byCat[t.category] = byCat[t.category] || []).push(t); });
    var required = {}; me.oems.forEach(function (o) { if (prefOf(o.id) === 'open') o.required_docs.forEach(function (k) { (required[k] = required[k] || []).push(o.name); }); });
    return '<section class="card"><div class="spread"><div><div class="kicker">Document vault</div><h2>Your compliance documents</h2><p class="sub">Stored privately and encrypted. Our desk checks each one before it can be shared, and nothing leaves without your signed authorization.</p></div>' +
      '<span class="pill gold">' + me.documents.filter(function (x) { return x.status === 'verified'; }).length + ' verified</span></div>' +
      me.categories.filter(function (c) { return byCat[c.key]; }).map(function (c) {
        return '<div class="cat"><h4>' + esc(c.label) + (c.restricted ? ' · shared only with an OEM that requires it' : '') + '</h4>' + byCat[c.key].map(function (t) {
          var x = currentDoc(t.key), need = required[t.key];
          var badge = !x ? (need ? '<span class="pill warn">Needed</span>' : '<span class="pill">Optional</span>')
            : x.status === 'verified' ? (x.expires_on && daysTo(x.expires_on) < 0 ? '<span class="pill err">Expired</span>' : x.expires_on && daysTo(x.expires_on) <= 30 ? '<span class="pill warn">Renew soon</span>' : '<span class="pill ok"><span class="dot"></span>Verified</span>')
            : x.status === 'rejected' ? '<span class="pill err">Needs a new copy</span>' : '<span class="pill gold">In review</span>';
          return '<div class="doc"><div><div class="lab">' + esc(t.label) + '</div><div class="file">' +
            (x ? esc(x.file_name) + ' · ' + fmtDate(x.uploaded_at) + (x.expires_on ? ' · valid to ' + fmtDate(x.expires_on) : '') + (x.review_note ? '<br><span style="color:var(--err)">' + esc(x.review_note) + '</span>' : '') : (need ? 'Needed by ' + esc(need.join(', ')) : 'Upload if you have it')) +
            '</div></div>' + badge + (canUpload() ? '<label class="drop">' + (x ? 'Replace' : 'Upload') + '<input type="file" data-up="' + esc(t.key) + '" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"></label>' : '<span></span>') + '</div>';
        }).join('') + '</div>';
      }).join('') + '</section>';
  }
  function upload(key, file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return toast('Files can be up to 25 MB.', true);
    if (DEMO) return act(api('docs/upload', { doc_key: key, file_name: file.name, size: file.size }), 'Uploaded. Our desk will check it shortly.');
    toast('Uploading ' + file.name + '…');
    api('docs/upload-url', { doc_key: key, file_name: file.name, size: file.size }).then(function (u) {
      return fetch(u.upload_url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: file })
        .then(function (r) { if (!r.ok) throw new Error('The upload did not finish. Please try again.'); return api('docs/confirm', { path: u.path, doc_key: key, file_name: file.name }); });
    }).then(function () { toast('Uploaded. Our desk will check it shortly.'); return refresh(); }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- OEM choices ----------
  function oems() {
    var me = st.me, ro = !canSign();
    var kinds = { oem: 'Manufacturers', distributor: 'Distributors', integrator: 'Integrators', partner: 'Authorized partners' };
    return '<section class="card"><div class="spread"><div><div class="kicker">Your choice, always</div><h2>Which OEMs are you open to?</h2><p class="sub">We only ever share your file with OEMs you mark open and include in your signed authorization. An exclusion always wins and stops anything not yet sent.</p></div>' +
      '<label class="choice" style="max-width:360px;margin:0"><input type="checkbox" data-a="newoems"' + (me.client.open_to_new_oems ? ' checked' : '') + (ro ? ' disabled' : '') + '><span><b>Include OEMs we add later</b><span class="d">Only if your authorization covers all open OEMs. You can exclude any of them.</span></span></label></div>' +
      (ro ? '<p class="counsel">Only an owner or authorized signer on your file can change OEM choices.</p>' : '') +
      Object.keys(kinds).map(function (k) {
        var list = me.oems.filter(function (o) { return o.kind === k; }); if (!list.length) return '';
        return '<h4 class="kicker" style="margin:20px 0 10px">' + kinds[k] + '</h4><div class="oems">' + list.map(function (o) {
          var p = prefOf(o.id);
          return '<div class="oem ' + (p || '') + '"><div class="spread"><span class="name">' + esc(o.name) + '</span>' + (p === 'open' ? '<span class="pill ok">Open</span>' : p === 'excluded' ? '<span class="pill err">Excluded</span>' : '<span class="pill">No choice</span>') + '</div>' +
            '<div class="meta">' + esc((o.product_lines || []).join(' · ')) + (o.partner_of ? ' · ' + esc(o.partner_of) + ' partner' : '') + '</div>' +
            '<div class="meta">Needs: ' + (o.required_docs.length ? esc(o.required_docs.map(docLabel).join(', ')) : 'company details only') + '</div>' +
            '<div class="seg" role="group" aria-label="Choice for ' + esc(o.name) + '"><button class="o" aria-pressed="' + (p === 'open') + '" data-pref="open" data-oem="' + esc(o.id) + '"' + (ro ? ' disabled' : '') + '>Open</button><button class="x" aria-pressed="' + (p === 'excluded') + '" data-pref="excluded" data-oem="' + esc(o.id) + '"' + (ro ? ' disabled' : '') + '>Exclude</button><button class="n" aria-pressed="' + (!p) + '" data-pref="clear" data-oem="' + esc(o.id) + '"' + (ro ? ' disabled' : '') + '>Undecided</button></div></div>';
        }).join('') + '</div>';
      }).join('') + '</section>';
  }

  // ---------- authorize ----------
  function authorize() {
    var me = st.me, a = activeAuth(), A = st.auth;
    var head = '<div class="kicker">Release authorization</div>';
    if (!canSign()) return '<section class="card">' + head + '<h2>Signing is for an owner or authorized signer</h2><p class="sub">Ask the owner of your file to sign, or to add you as a signer.</p>' + (a ? currentAuth(a) : '') + '</section>';
    if (a && A.step === 0) return '<section class="card">' + head + '<h2>Your authorization is active</h2>' + currentAuth(a) +
      (st.revoking ? '<div class="card" style="margin-top:16px;border-color:#EBC7C1"><h3>Withdraw this authorization?</h3><p class="sub">This stops all future releases straight away, including any package we have prepared but not sent. It does not recall what was already shared.</p><div class="field"><label for="why">Tell us briefly why</label><textarea id="why" rows="2"></textarea></div><div class="row"><button class="btn danger" data-a="revokego">Withdraw now</button><button class="btn ghost" data-a="revokeno">Keep it</button></div></div>'
        : '<div class="row" style="margin-top:16px"><button class="btn ghost" data-a="newauth">Sign an updated authorization</button><button class="btn danger" data-a="revoke">Withdraw authorization</button></div>') + '</section>';
    if (A.step === 0) A.step = 1;
    var open = me.oems.filter(function (o) { return prefOf(o.id) === 'open'; });
    if (!A.oems.length && A.step === 1) A.oems = open.map(function (o) { return o.id; });
    if (!A.cats.length && A.step === 1) { var need = {}; open.forEach(function (o) { o.required_categories.forEach(function (c) { need[c] = 1; }); }); A.cats = Object.keys(need).length ? Object.keys(need) : ['entity', 'end_use']; }
    var names = ['Who', 'What', 'Review', 'Sign'];
    var bar = '<div class="stepper">' + names.map(function (n, i) { return '<span class="' + (i + 1 < A.step ? 'done' : i + 1 === A.step ? 'on' : '') + '">' + (i + 1) + ' · ' + n + '</span>'; }).join('') + '</div>';
    var body = '';
    if (A.step === 1) {
      body = '<h2>Who may we share your file with?</h2><p class="sub">Pick the OEMs this authorization covers. Excluded OEMs are never included.</p>' +
        '<label class="choice"><input type="radio" name="scope" value="selected"' + (A.scope === 'selected' ? ' checked' : '') + '><span><b>Only the OEMs I tick below</b><span class="d">Most control. Adding an OEM later means signing again.</span></span></label>' +
        '<label class="choice"><input type="radio" name="scope" value="all_open"' + (A.scope === 'all_open' ? ' checked' : '') + '><span><b>Any OEM I mark open' + (me.client.open_to_new_oems ? ', including ones added later' : '') + '</b><span class="d">Most flexible. We release to whichever open OEM has stock that fits your order. You can exclude any OEM at any time.</span></span></label>' +
        (A.scope === 'selected' ? '<div class="oems" style="margin-top:12px">' + me.oems.filter(function (o) { return prefOf(o.id) !== 'excluded'; }).map(function (o) {
          return '<label class="choice" style="margin:0"><input type="checkbox" data-aoem="' + esc(o.id) + '"' + (A.oems.indexOf(o.id) >= 0 ? ' checked' : '') + '><span><b>' + esc(o.name) + '</b><span class="d">' + (prefOf(o.id) === 'open' ? 'Marked open' : 'Undecided') + '</span></span></label>';
        }).join('') + '</div>' : '');
    } else if (A.step === 2) {
      body = '<h2>What may we share?</h2><p class="sub">Only these parts of your file can go to the OEMs above. We pre-ticked what your open OEMs ask for.</p>' +
        me.categories.map(function (c) {
          var who = me.oems.filter(function (o) { return o.required_categories.indexOf(c.key) >= 0 && prefOf(o.id) === 'open'; }).map(function (o) { return o.name; });
          return '<label class="choice"><input type="checkbox" data-acat="' + esc(c.key) + '"' + (A.cats.indexOf(c.key) >= 0 ? ' checked' : '') + '><span><b>' + esc(c.label) + '</b><span class="d">' + (c.restricted ? 'Sensitive. Shared only with an OEM that requires it. ' : '') + (who.length ? 'Asked for by ' + esc(who.join(', ')) : 'Not required by your open OEMs') + '</span></span></label>';
        }).join('') +
        '<div class="field" style="margin-top:14px"><label for="purp">Purpose</label><input id="purp" maxlength="300" value="' + esc(A.purpose || 'Quotes, allocation and order processing for the GPU systems we have asked you to source') + '"></div>';
    } else if (A.step === 3) {
      var scopeText = A.scope === 'all_open' ? 'Any OEM marked open' + (me.client.open_to_new_oems ? ', including OEMs added later' : '') + ' (currently ' + open.map(function (o) { return o.name; }).join(', ') + ')' : A.oems.map(oemName).join(', ');
      body = '<h2>Review what you are signing</h2><table class="t"><tr><td class="muted" style="width:160px">Client</td><td><b>' + esc(me.client.legal_name) + '</b></td></tr><tr><td class="muted">OEMs</td><td>' + esc(scopeText) + '</td></tr>' +
        '<tr><td class="muted">Information</td><td>' + A.cats.map(catLabel).map(esc).join(', ') + '</td></tr><tr><td class="muted">Purpose</td><td>' + esc(A.purpose) + '</td></tr><tr><td class="muted">Valid</td><td>12 months from signature, unless you withdraw it sooner</td></tr></table>' +
        '<h3 style="margin:18px 0 8px">Authorization wording <span class="pill">' + esc(me.consent.version) + '</span></h3><div class="consent">' + esc(me.consent.body) + '</div>' +
        (!me.consent.approved_by_counsel ? '<p class="counsel" style="margin-top:12px">Draft wording for review by counsel before go-live.</p>' : '');
    } else if (A.step === 4) {
      body = '<h2>Sign</h2><p class="sub">Type your full name as it appears on your profile (' + esc(me.member.name) + '). We email you a code to confirm it is you, and you get a copy of what you signed.</p>' +
        '<div class="grid g2"><div class="field"><label for="sig">Full name</label><input id="sig" autocomplete="name" value="' + esc(A.sig) + '"></div><div class="field"><label for="ttl">Title</label><input id="ttl" value="' + esc(A.title || me.member.title || '') + '"></div></div>' +
        '<div class="sigline">' + esc(A.sig) + '</div><div class="small muted" style="margin:4px 0 16px">Signed for ' + esc(me.client.legal_name) + ' · ' + new Date().toLocaleDateString() + '</div>' +
        (!A.sent ? '<button class="btn" data-a="sigcode">Email me a signing code</button>' : '<div class="field" style="max-width:260px"><label for="scd">Code from your email</label><input id="scd" inputmode="numeric" maxlength="6"' + (DEMO ? ' placeholder="Demo code: 123456"' : '') + '></div>');
    }
    var nav = '<div class="spread" style="margin-top:18px"><button class="btn ghost" data-a="aback"' + (A.step === 1 && !a ? ' disabled' : '') + '>Back</button>' +
      (A.step < 4 ? '<button class="btn" data-a="anext">' + (A.step === 3 ? 'I have read this, continue' : 'Continue') + '</button>' : A.sent ? '<button class="btn gold" data-a="sign">Sign authorization</button>' : '<span></span>') + '</div>';
    return '<section class="card">' + head + bar + body + nav + '</section>';
  }
  function currentAuth(a) {
    return '<table class="t" style="margin-top:10px"><tr><td class="muted" style="width:160px">Reference</td><td class="mono">' + esc(a.ref) + '</td></tr><tr><td class="muted">Signed</td><td>' + esc(a.signer_name) + ', ' + esc(a.signer_title) + ' · ' + fmtDate(a.signed_at) + '</td></tr>' +
      '<tr><td class="muted">OEMs</td><td>' + (a.scope_mode === 'all_open' ? 'Any OEM marked open' + (st.me.client.open_to_new_oems ? ', including ones added later' : '') : esc(a.oem_ids.map(oemName).join(', '))) + '</td></tr>' +
      '<tr><td class="muted">Information</td><td>' + a.data_categories.map(catLabel).map(esc).join(', ') + '</td></tr><tr><td class="muted">Valid until</td><td>' + fmtDate(a.valid_until) + '</td></tr></table>';
  }

  // ---------- activity / team ----------
  function activity() {
    var me = st.me, rel = me.releases || [], auths = me.authorizations || [];
    return '<div class="grid g2"><section class="card"><div class="kicker">Release log</div><h2>Every release of your file</h2>' +
      (rel.length ? '<table class="t"><tr><th>Ref</th><th>OEM</th><th>What</th><th>When</th></tr>' + rel.map(function (r) { return '<tr><td class="mono small">' + esc(r.ref) + '</td><td><b>' + esc(oemName(r.oem_id)) + '</b></td><td class="small">' + r.categories.map(catLabel).map(esc).join(', ') + '<br><span class="muted">' + (r.document_ids || []).length + ' document' + ((r.document_ids || []).length === 1 ? '' : 's') + '</span></td><td class="small">' + fmtDate(r.released_at) + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">No releases yet.</p>') +
      '<h3 style="margin-top:20px">Authorizations</h3>' + (auths.length ? '<table class="t"><tr><th>Ref</th><th>Signed</th><th>Status</th></tr>' + auths.map(function (a) { return '<tr><td class="mono small">' + esc(a.ref) + '</td><td class="small">' + esc(a.signer_name) + ' · ' + fmtDate(a.signed_at) + '</td><td><span class="pill ' + (a.status === 'active' ? 'ok' : a.status === 'revoked' ? 'err' : '') + '">' + esc(a.status) + '</span></td></tr>'; }).join('') + '</table>' : '<p class="muted small">None signed yet.</p>') +
      '</section><section class="card"><div class="kicker">Audit trail</div><h2>Who did what</h2><p class="sub">Recorded on a tamper-evident log. Entries cannot be edited or deleted.</p><ul class="tl">' +
      (me.audit || []).map(function (e) { return '<li><time>' + fmtTime(e.at) + '</time><span>' + esc(e.action) + (e.target ? ' <span class="muted">· ' + esc(e.target) + '</span>' : '') + '<br><span class="small muted">' + esc(e.actor) + '</span></span></li>'; }).join('') + '</ul></section></div>';
  }
  function team() {
    return '<section class="card"><div class="kicker">Team</div><h2>People on this file</h2><p class="sub">Owners and signers can sign authorizations and change OEM choices. Contributors upload documents. Viewers can only look. To add someone, ask your Chief Negotiators lead.</p>' +
      '<table class="t"><tr><th>Name</th><th>Role</th><th>Last signed in</th></tr>' + st.me.members.map(function (m) { return '<tr><td><b>' + esc(m.name || m.email) + '</b><div class="small muted">' + esc(m.title || '') + ' · ' + esc(m.email) + '</div></td><td><span class="pill ' + (m.role === 'owner' || m.role === 'signer' ? 'gold' : '') + '">' + esc(m.role) + '</span></td><td class="small">' + (m.last_seen_at ? fmtDate(m.last_seen_at) : 'Not yet') + '</td></tr>'; }).join('') + '</table></section>';
  }

  // ---------- render + events ----------
  function render() {
    var v = !st.me ? signin() : { overview: overview, documents: documents, oems: oems, authorize: authorize, activity: activity, team: team }[st.tab]();
    root.innerHTML = frame(v);
  }
  function A() { return st.auth; }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab],[data-a],[data-pref]'); if (!t) return;
    if (t.dataset.tab) { st.tab = t.dataset.tab; if (st.tab !== 'authorize') st.auth.step = 0; render(); window.scrollTo(0, 0); return; }
    if (t.dataset.pref) return act(api('prefs', { oem_id: t.dataset.oem, choice: t.dataset.pref }), t.dataset.pref === 'excluded' ? 'Excluded. Nothing goes to this OEM.' : 'Saved.');
    var a = t.dataset.a; e.preventDefault();
    if (a === 'reset') { window.HubDemo.reset(); st.auth = { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }; refresh(); }
    if (a === 'code') { st.email = (document.getElementById('em').value || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.email)) return toast('Enter a valid email address.', true); api('auth/start', { email: st.email }).then(function () { st.codeSent = true; render(); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'back') { st.codeSent = false; render(); }
    if (a === 'verify') api('auth/verify', { email: st.email, code: document.getElementById('cd').value.trim() }).then(function (r) { store.set(SKEY, r.session); return refresh(); }).catch(function (x) { toast(x.message, true); });
    if (a === 'signout') api('auth/signout').finally(function () { store.del(SKEY); st.me = null; st.codeSent = false; render(); });
    if (a === 'newauth') { st.auth.step = 1; render(); }
    if (a === 'revoke') { st.revoking = true; render(); }
    if (a === 'revokeno') { st.revoking = false; render(); }
    if (a === 'revokego') { var why = (document.getElementById('why').value || '').trim(); api('authorize/revoke', { id: activeAuth().id, reason: why }).then(function () { st.revoking = false; toast('Authorization withdrawn. Nothing more will be shared.'); return refresh(); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'aback') { A().step = Math.max(activeAuth() ? 0 : 1, A().step - 1); render(); }
    if (a === 'anext') {
      if (A().step === 1 && A().scope === 'selected' && !A().oems.length) return toast('Tick at least one OEM.', true);
      if (A().step === 2) { if (!A().cats.length) return toast('Tick at least one kind of information.', true); A().purpose = document.getElementById('purp').value.trim(); if (!A().purpose) return toast('Add the purpose.', true); }
      A().step++; render();
    }
    if (a === 'sigcode') { A().sig = document.getElementById('sig').value.trim(); A().title = document.getElementById('ttl').value.trim(); if (A().sig.toLowerCase() !== st.me.member.name.toLowerCase()) return toast('Type your full name exactly as shown: ' + st.me.member.name, true); api('authorize/code').then(function () { A().sent = true; render(); toast('Code sent to ' + st.me.member.email); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'sign') {
      var code = document.getElementById('scd').value.trim();
      api('authorize', { scope_mode: A().scope, oem_ids: A().scope === 'selected' ? A().oems : [], data_categories: A().cats, purpose: A().purpose, signer_title: A().title, signature_text: A().sig, code: code })
        .then(function () { st.auth = { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }; toast('Signed. A copy is on its way to your inbox.'); return refresh(); }).catch(function (x) { toast(x.message, true); });
    }
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.up) upload(t.dataset.up, t.files[0]);
    if (t.dataset.a === 'newoems') act(api('prefs', { open_to_new_oems: t.checked }), 'Saved.');
    if (t.name === 'scope') { A().scope = t.value; render(); }
    if (t.dataset.aoem) { var o = A().oems, i = o.indexOf(t.dataset.aoem); if (t.checked && i < 0) o.push(t.dataset.aoem); if (!t.checked && i >= 0) o.splice(i, 1); }
    if (t.dataset.acat) { var c = A().cats, j = c.indexOf(t.dataset.acat); if (t.checked && j < 0) c.push(t.dataset.acat); if (!t.checked && j >= 0) c.splice(j, 1); }
  });
  root.addEventListener('input', function (e) { if (e.target.id === 'sig') { A().sig = e.target.value; var l = root.querySelector('.sigline'); if (l) l.textContent = e.target.value; } });

  window.HubClient = { start: function () { if (store.get(SKEY)) refresh().catch(function () { render(); }); else render(); }, reset: function () { st.me = null; }, refresh: function () { if (st.me) refresh(); } };
  if (!window.HUB_DEFER_START) window.HubClient.start();
})();
