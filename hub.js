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
  var st = { me: null, tab: 'overview', qsec: null, qdraft: {}, signing: null, auth: { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }, email: '', codeSent: false };

  // ---------- utilities ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtDate(s) { if (!s) return ''; var x = new Date(s.length === 10 ? s + 'T12:00:00' : s); return x.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }); }
  function fmtTime(s) { var x = new Date(s); return x.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + x.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function daysTo(s) { return s ? Math.round((new Date(s + 'T12:00:00') - new Date()) / 864e5) : null; }
  function toast(m, bad) { var t = document.createElement('div'); t.className = 'toast' + (bad ? ' err' : ''); t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 3800); }
  function api(route, body) {
    if (DEMO) return window.HubDemo.client(route, body);
    return fetch(FN + '?r=' + encodeURIComponent(route), { method: route === 'me' ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-session': store.get(SKEY) || '' }, body: route === 'me' ? undefined : JSON.stringify(body || {}) })
      .then(function (r) { return r.json().then(function (j) { if (r.status === 401) { store.del(SKEY); clearWork(); render(); } if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  // Drafts, a half-done signature and the authorization wizard belong to the person who was signed in.
  function clearWork() { st.me = null; st.qdraft = {}; st.signing = null; st.revoking = false; st.auth = { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }; }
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
    var tabs = me ? [['overview', 'Overview']].concat(me.questionnaire ? [['questionnaire', 'Questionnaire', qOpenCount()], ['oems', 'Manufacturers'], ['forms', 'Forms to sign', formsToSign().length]] : [['oems', 'Manufacturers']])
      .concat([['documents', 'Documents', needDocs()], ['authorize', 'Authorize'], ['activity', 'Activity']])
      .concat(me.member.role === 'owner' ? [['team', 'Team']] : []) : [];
    return (DEMO ? '<div class="sample-bar"><b>Sample data.</b> A fictional client with placeholder OEM requirements. Nothing here is sent anywhere. <a href="#" data-a="reset">Reset demo</a></div>' : '') +
      '<header class="hub-top"><div class="wrap"><div class="hub-mast">' +
      '<span class="lockup"><img class="cn" src="assets/brand/cn-white.png" alt="The Chief Negotiators"><span class="bar"></span><img class="ssp" src="assets/brand/ssp-white.png" alt="Strategic Supply Partners"></span>' +
      (c ? '<span class="client-mark"><span>Prepared for<br><b>' + esc(name) + '</b></span><span class="logo">' + esc(initials) + '</span></span>' : '<span class="secure"><i></i>Secure client portal</span>') +
      '</div>' + (me ? '<div class="hub-hero"><div class="eyebrow">Compliance Hub · ' + esc(c.ref) + '</div><h1>One compliance file. Released only where you say.</h1>' +
      '<p>Keep your company information and documents current in one place, choose the manufacturers you are open to, and sign once to let us share your file with them. You can see every release and change your mind at any time. NVIDIA and the manufacturer run the compliance review and set its timing; we keep you updated at every step.</p>' +
      '<nav class="hub-tabs" role="tablist">' + tabs.map(function (t) { return '<button role="tab" data-tab="' + esc(t[0]) + '" aria-selected="' + (st.tab === t[0]) + '">' + t[1] + (t[2] ? '<span class="n">' + t[2] + '</span>' : '') + '</button>'; }).join('') + '</nav></div>' : '') +
      '</div></header><main class="hub-main"><div class="wrap">' + inner + '</div></main>' +
      '<footer class="hub-foot"><div class="wrap">Chief Negotiators LLC · Strategic Supply Partners Pty Ltd · <a href="privacy.html">Privacy</a>' + (me ? ' · Signed in as ' + esc(me.member.email) + ' · <a href="#" data-a="signout">Sign out</a>' : '') + '</div></footer>';
  }

  // ---------- sign in ----------
  function signin() {
    if (st.mode === 'start') return startForm();
    return '<div class="signin"><div class="kicker">Client sign-in</div><h2>Your Compliance Hub</h2><p class="muted small">Enter the email address on your compliance file. We send a one-time code each time you sign in, so there is no password to keep. Every email we send you also has a one-click link back to your file.</p>' +
      (!st.codeSent ? '<div class="field"><label for="em">Work email</label><input id="em" type="email" autocomplete="email" value="' + esc(st.email || (DEMO ? 'jordan@northwind.example' : '')) + '"></div><button class="btn" data-a="code">Email me a code</button>'
        : '<div class="field"><label for="cd">Six-digit code sent to ' + esc(st.email) + '</label><input id="cd" inputmode="numeric" maxlength="6" autocomplete="one-time-code"' + (DEMO ? ' placeholder="Demo code: 123456"' : '') + '></div><div class="row"><button class="btn" data-a="verify">Sign in</button><button class="btn ghost" data-a="back">Use another email</button></div>') +
      '<div class="start-cta"><b>Buying GPUs and new to us?</b><span class="muted small">Start your compliance file in a minute. We email you a code to confirm your address.</span><button class="btn ghost" data-a="tostart">Start a GPU file</button></div></div>';
  }
  // A buyer opens their own file (Amanda, Dec 14 2026). Clients are never told they are approved, only that the file was submitted (Amanda, Dec 15 2026).
  function startForm() {
    var f = st.start || {};
    if (st.startSent) return '<div class="signin"><div class="kicker">Start a GPU file</div><h2>Check your email</h2><p class="muted small">We sent a six-digit code to <b>' + esc(f.email) + '</b>. Enter it here to open your file. It works for 10 minutes.</p>' +
      '<div class="field"><label for="scd2">Six-digit code</label><input id="scd2" inputmode="numeric" maxlength="6" autocomplete="one-time-code"' + (DEMO ? ' placeholder="Demo code: 123456"' : '') + '></div>' +
      '<div class="row"><button class="btn" data-a="startverify">Open my file</button><button class="btn ghost" data-a="startback">Change details</button></div></div>';
    function fld(id, label, type, ac, req) { return '<div class="field"><label for="' + id + '">' + label + (req ? '' : ' <span class="muted">(optional)</span>') + '</label><input id="' + id + '" type="' + type + '" autocomplete="' + ac + '" value="' + esc(f[id.slice(3)] || '') + '"></div>'; }
    return '<div class="signin start"><div class="kicker">Start a GPU file</div><h2>Open your compliance file</h2>' +
      '<p class="muted small">Tell us who you are and we email you a code to confirm your work address. Your file opens straight away. You answer one questionnaire, we fill in every manufacturer\'s forms from it, and you review and sign. Nothing is shared with any manufacturer until you sign a release authorization and our desk has checked your file.</p>' +
      fld('st-legal_name', 'Company legal name', 'text', 'organization', 1) + fld('st-name', 'Your full name', 'text', 'name', 1) + fld('st-title', 'Your title', 'text', 'organization-title', 0) +
      fld('st-email', 'Work email', 'email', 'email', 1) + fld('st-phone', 'Phone', 'tel', 'tel', 0) + fld('st-country', 'Country', 'text', 'country-name', 0) +
      '<div class="hp" aria-hidden="true"><label for="st-website">Website</label><input id="st-website" type="text" tabindex="-1" autocomplete="off"></div>' +
      '<div class="row"><button class="btn" data-a="startgo">Email me a code</button><button class="btn ghost" data-a="tosignin">I already have a file</button></div></div>';
  }

  // Forms the client never provides: we fill these from the questionnaire (Amanda, Dec 8 2026).
  var WE_PREP = { eus: 1, dcAttest: 1, credit_app: 1, tax_form: 1 };
  function weFill(t) { return !!(t.form || WE_PREP[t.key]); }

  // ---------- overview ----------
  function needDocs() {
    if (!st.me) return 0;
    var req = {}; st.me.oems.forEach(function (o) { if (prefOf(o.id) === 'open') o.required_docs.forEach(function (k) { req[k] = 1; }); });
    return Object.keys(req).filter(function (k) { if (isFormDoc(k) || WE_PREP[k]) return false; var x = currentDoc(k); return !x || x.status === 'rejected' || (x.expires_on && daysTo(x.expires_on) < 0); }).length + supplyDocsOpen();
  }
  // Supply partner checklist (Dec 23 2026): documents only the client has, needed before signing. After-deployment photos come later.
  function supplyDocsOpen() { if (!st.me) return 0; return st.me.doc_types.filter(function (t) { if (!t.supply || t.later) return false; var x = currentDoc(t.key); return !x || x.status === 'rejected'; }).length; }
  function openCount() { return qOpenCount() + supplyDocsOpen(); }
  // Our desk's review of the completed questionnaire is the buyer vetting (Dec 15 2026). One form for the buyer; this step is ours.
  function vetStep(me, vetOk, qOpen) {
    var t = 'Our desk reviews your completed file', fv = me.client.file_vetting, v = me.vetting;
    if (vetOk) return [t, 'Your file has been submitted.', true, 'overview'];
    if (fv === 'declined' || (v && ['declined', 'on_hold'].indexOf(v.status) >= 0)) return [t, 'Our compliance desk will contact you about your file.', false, 'overview'];
    if (v && v.status === 'info_requested') return [t, 'Our compliance desk needs a little more from you. We will email you what is needed.', false, 'overview'];
    if (qOpen) return [t, 'Starts when you submit your file. Nothing goes to any manufacturer until our desk has checked your file.', false, 'overview'];
    return [t, 'Your questionnaire is complete and our compliance desk is reviewing it. You can keep going with your forms and documents.', false, 'overview'];
  }
  function overview() {
    var me = st.me, a = activeAuth(), open = me.oems.filter(function (o) { return prefOf(o.id) === 'open'; });
    var vetOk = me.client.file_vetting === 'approved' || (me.vetting && ['approved', 'conditional'].indexOf(me.vetting.status) >= 0);
    var missing = needDocs();
    var qOpen = qOpenCount(), toSign = formsToSign().length, waitSite = myForms().filter(function (f) { return f.status === 'waiting_site'; }).length;
    var sub = me.file && me.file.submitted_at, qDone = qOpen === 0 && !!sub;
    var steps = [
      ['Enter your company basics and choose your manufacturers', open.length ? 'Working with ' + open.map(function (o) { return o.name; }).join(', ') + '.' : 'Start with your company basics, then pick the manufacturers you are open to.', open.length > 0, me.questionnaire ? 'questionnaire' : 'oems']]
      .concat(me.questionnaire ? [
      ['Answer their questions and submit your file', qOpen ? qOpen + ' item' + (qOpen > 1 ? 's' : '') + ' still needed. You can fill them in any order.' : sub ? 'Submitted ' + fmtDate(sub) + '.' : 'Every answer is in. Submit your file on the last page.', qDone, 'questionnaire'],
      vetStep(me, vetOk, qDone ? 0 : 1),
      ['Sign each manufacturer\'s forms', openCount() && lockedForms().length ? lockedForms().length + ' form' + (lockedForms().length > 1 ? 's open' : ' opens') + ' for signing once your questions and documents are complete.' : toSign ? toSign + ' form' + (toSign > 1 ? 's' : '') + ' pre-filled and ready for your signature.' + (waitSite ? ' ' + waitSite + ' waiting on your data center.' : '') : (waitSite ? waitSite + ' waiting on your data center\'s signer.' : 'All signed.'), toSign === 0 && waitSite === 0, 'forms']] : [])
      .concat([
      ['Upload your documents', missing ? missing + ' still needed or out of date.' : 'Everything your file needs is on file.', missing === 0 && open.length > 0, 'documents'],
      ['Sign the release authorization', a ? 'Signed ' + fmtDate(a.signed_at) + ' by ' + a.signer_name + '. Valid until ' + fmtDate(a.valid_until) + '.' : me.questionnaire && openCount() ? 'Opens once your questions and documents are complete. We share nothing until you sign.' : 'Not signed yet. We share nothing until you sign.', !!a, 'authorize']
    ]).concat(me.questionnaire ? [] : [vetStep(me, vetOk, 1)]);
    var done = steps.filter(function (s) { return s[2]; }).length, pct = Math.round(done / steps.length * 100);
    var firstOpen = steps.findIndex(function (s) { return !s[2] && s[3] !== 'overview'; });   // the desk review is our step, not the client's
    var expiring = me.documents.filter(function (x) { return x.status === 'verified' && x.expires_on && daysTo(x.expires_on) <= 30; });
    var rel = me.releases || [];
    var pend = { pending: 'Our compliance desk is reviewing your new file. You can keep going in the meantime: answer the questionnaire and sign your forms. Nothing is shared with any manufacturer until our desk has checked your file and you sign the release authorization.', first_approved: 'Our compliance desk is checking your new file. You can keep going in the meantime.' }[me.client.desk_approval];
    return (pend ? '<div class="note pend"><b>Desk review in progress.</b> ' + esc(pend) + '</div>' : '') + '<div class="grid g2"><section class="card"><div class="kicker">Readiness</div><h2>' + (pct === 100 ? 'Your file is ready to share' : 'Your file is ' + pct + '% ready') + '</h2>' +
      '<div class="ready" style="margin-top:12px"><div class="ring" style="--p:' + pct + '"><div><div><b>' + done + '/' + steps.length + '</b><br><span>steps</span></div></div></div><ul class="steps">' +
      steps.map(function (s, i) { return '<li class="' + (s[2] ? 'done' : (i === firstOpen ? 'now' : '')) + '"><span class="ck">' + (s[2] ? '✓' : '') + '</span><div><div class="t">' + s[0] + '</div><div class="d">' + esc(s[1]) + '</div></div></li>'; }).join('') +
      '</ul></div></section>' +
      '<section class="card"><div class="kicker">Where your file has gone</div><h2>' + (rel.length ? rel.length + ' release' + (rel.length > 1 ? 's' : '') : 'No releases yet') + '</h2><p class="sub">Every time we share your file with an OEM, it shows here with exactly what went.</p>' +
      (rel.length ? '<table class="t"><tr><th>OEM</th><th>Shared</th><th>When</th></tr>' + rel.slice(0, 5).map(function (r) { return '<tr><td><b>' + esc(oemName(r.oem_id)) + '</b><div class="small muted">' + esc(r.purpose || '') + '</div></td><td class="small">' + r.categories.map(catLabel).map(esc).join(', ') + '</td><td class="small">' + fmtDate(r.released_at) + (r.status === 'acknowledged' ? '<br><span class="pill ok">Received</span>' : '') + '</td></tr>'; }).join('') + '</table>' : '<p class="muted small">Nothing has been shared. ' + (a ? 'We will prepare a package when an OEM you are open to has stock that fits your order.' : 'Sign the authorization when you are ready.') + '</p>') +
      '</section></div>' +
      (expiring.length ? '<section class="card" style="margin-top:18px"><div class="kicker">Coming up</div><h3>Documents to renew</h3>' + expiring.map(function (x) { var n = daysTo(x.expires_on); return '<div class="spread small" style="padding:8px 0;border-top:1px solid var(--line-2)"><span>' + esc(docLabel(x.doc_key)) + '</span><span class="pill ' + (n < 0 ? 'err' : 'warn') + '">' + (n < 0 ? 'Expired ' + fmtDate(x.expires_on) : 'Expires ' + fmtDate(x.expires_on)) + '</span></div>'; }).join('') + '</section>' : '') +
      reviewCard() +
      '<section class="card" style="margin-top:18px"><div class="spread"><div><div class="kicker">Next step</div><h3>' + (firstOpen < 0 ? 'Nothing needed from you right now' : esc(steps[firstOpen][0])) + '</h3></div>' +
      (firstOpen < 0 ? '' : '<button class="btn gold" data-tab="' + steps[firstOpen][3] + '">Continue</button>') + '</div></section>';
  }

  // ---------- the NVIDIA compliance review: where the file stands and every update we have sent ----------
  var UPD = { submitted: 'Questionnaire complete', in_review: 'Sent to the compliance review', info_needed: 'The reviewers asked for more', approved: 'File submitted', reminder: 'Reminder', update: 'Update from our desk' };
  function reviewCard() {
    var me = st.me, j = me.journey, ups = me.updates || [];
    if (!j && !me.review_note) return '';
    return '<section class="card review" style="margin-top:18px"><div class="grid g2"><div><div class="kicker">NVIDIA compliance review</div><h2>Your journey</h2>' +
      (j ? '<ol class="journey">' + j.map(function (s) { return '<li class="' + s[1] + '"><span class="dot">' + (s[1] === 'done' ? '✓' : '') + '</span><span>' + esc(s[0]) + (s[1] === 'now' ? ' <span class="pill gold">Now</span>' : '') + '</span></li>'; }).join('') + '</ol>' : '') +
      (me.review_note ? '<div class="note"><b>How long does it take?</b><br>' + esc(me.review_note) + '</div>' : '') + '</div>' +
      '<div><div class="kicker">Updates</div><h2>' + (ups.length ? 'Latest from our desk' : 'No updates yet') + '</h2>' +
      (ups.length ? '<ul class="timeline">' + ups.slice(0, 8).map(function (u) { return '<li><div class="small muted">' + fmtTime(u.at) + '</div><b>' + esc(UPD[u.kind] || 'Update') + (u.oem ? ': ' + esc(u.oem) : '') + '</b>' + (u.message ? '<div class="small" style="white-space:pre-wrap">' + esc(u.message) + '</div>' : '') + '</li>'; }).join('') + '</ul>'
        : '<p class="muted small">We email you at every step, and each update shows here too. You never have to chase us for news.</p>') +
      '</div></div></section>';
  }

  // ---------- documents ----------
  function documents() {
    var me = st.me, byCat = {};
    me.doc_types.forEach(function (t) { if (t.form && !me.questionnaire) return; (byCat[t.category] = byCat[t.category] || []).push(t); });
    var required = {}; me.oems.forEach(function (o) { if (prefOf(o.id) === 'open') o.required_docs.forEach(function (k) { (required[k] = required[k] || []).push(o.name); }); });
    return '<section class="card"><div class="spread"><div><div class="kicker">Document vault</div><h2>Your compliance documents</h2><p class="sub">Stored privately and encrypted. Our desk checks each one before it can be shared, and nothing leaves without your signed authorization.</p></div>' +
      '<span class="pill gold">' + me.documents.filter(function (x) { return x.status === 'verified'; }).length + ' verified</span></div>' +
      me.categories.filter(function (c) { return byCat[c.key]; }).map(function (c) {
        return '<div class="cat"><h4>' + esc(c.label) + (c.restricted ? ' · shared only with an OEM that requires it' : '') + '</h4>' + byCat[c.key].map(function (t) {
          var of = t.ours ? ourFormFor(t.key) : null;
          if (t.ours && !(of && oursNeeded(of))) t = Object.assign({}, t, { ours: false, form: null,   // not needed on this file: a plain, optional upload
            note: of && of.when ? 'Only if you apply for credit terms in the last step of the questionnaire. We then prepare it from your answers for you to sign.' : '' });
          var x = currentDoc(t.key), need = required[t.key];
          var badge = !x ? (weFill(t) ? '<span class="pill gold">We fill this</span>' : t.supply && t.later ? '<span class="pill">After deployment</span>' : need || t.supply ? '<span class="pill warn">Needed</span>' : '<span class="pill">Optional</span>')
            : x.status === 'verified' ? (x.expires_on && daysTo(x.expires_on) < 0 ? '<span class="pill err">Expired</span>' : x.expires_on && daysTo(x.expires_on) <= 30 ? '<span class="pill warn">Renew soon</span>' : '<span class="pill ok"><span class="dot"></span>Verified</span>')
            : x.status === 'rejected' ? '<span class="pill err">Needs a new copy</span>' : '<span class="pill gold">In review</span>';
          return '<div class="doc"><div><div class="lab">' + esc(t.label) + '</div><div class="file">' +
            (!x && t.ours ? 'Nothing to upload. We prepare this from your questionnaire answers and you sign it in the forms tab. You can upload your own instead' + (need ? '. Needed by ' + esc(need.join(', ')) : '')
            : !x && t.form ? 'Produced from your questionnaire answers and signed in the OEM forms tab' + (need ? '. Needed by ' + esc(need.join(', ')) : '') : !x && WE_PREP[t.key] ? 'Nothing to upload. We fill this form from your questionnaire answers when an OEM needs it, and you only sign it' + (need ? '. Needed by ' + esc(need.join(', ')) : '') : x ? esc(x.file_name) + ' · ' + fmtDate(x.uploaded_at) + (x.expires_on ? ' · valid to ' + fmtDate(x.expires_on) : '') + (x.review_note ? '<br><span style="color:var(--err)">' + esc(x.review_note) + '</span>' : '') : (t.supply ? esc(t.note) : need ? 'Needed by ' + esc(need.join(', ')) : t.note ? esc(t.note) : 'Upload if you have it')) +
            '</div></div>' + badge + (t.ours ? '<div class="row"><button class="btn sm ghost" data-tab="forms">Review and sign</button>' + (canUpload() ? '<label class="drop">' + (x ? 'Replace' : 'Upload my own') + '<input type="file" data-up="' + esc(t.key) + '" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"></label>' : '') + '</div>'
              : t.form ? '<button class="btn sm ghost" data-tab="forms">Sign in OEM forms</button>' : WE_PREP[t.key] ? '<span></span>' : canUpload() ? '<label class="drop">' + (x ? 'Replace' : 'Upload') + '<input type="file" data-up="' + esc(t.key) + '" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"></label>' : '<span></span>') + '</div>';
        }).join('') + '</div>';
      }).join('') + '</section>';
  }
  var OUTSIDE = 'Signed outside the hub: ';
  function upload(key, file, title) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) return toast('Files can be up to 25 MB.', true);
    if (DEMO) return act(api('docs/upload', { doc_key: key, file_name: file.name, size: file.size, title: title || null }), 'Uploaded. Our desk will check it shortly.');
    toast('Uploading ' + file.name + '…');
    api('docs/upload-url', { doc_key: key, file_name: file.name, size: file.size }).then(function (u) {
      return fetch(u.upload_url, { method: 'PUT', headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: file })
        .then(function (r) { if (!r.ok) throw new Error('The upload did not finish. Please try again.'); return api('docs/confirm', { path: u.path, doc_key: key, file_name: file.name, title: title || null }); });
    }).then(function () { toast('Uploaded. Our desk will check it shortly.'); return refresh(); }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- OEM choices ----------
  function oems() {
    var me = st.me, ro = !canSign();
    var kinds = { oem: 'Manufacturers', distributor: 'Distributors', integrator: 'Integrators', partner: 'Authorized partners' };
    return '<section class="card"><div class="spread"><div><div class="kicker">Your choice, always</div><h2>Which manufacturers are you open to?</h2><p class="sub">We only ask the questions the manufacturers you mark open need, and we only ever share your file with manufacturers you mark open and include in your signed authorization. An exclusion always wins and stops anything not yet sent.</p></div>' +
      '<label class="choice" style="max-width:360px;margin:0"><input type="checkbox" data-a="newoems"' + (me.client.open_to_new_oems ? ' checked' : '') + (ro ? ' disabled' : '') + '><span><b>Include manufacturers we add later</b><span class="d">Only if your authorization covers all open manufacturers. You can exclude any of them.</span></span></label></div>' +
      (ro ? '<p class="notice">Only an owner or authorized signer on your file can change manufacturer choices.</p>' : '') +
      Object.keys(kinds).map(function (k) {
        var list = me.oems.filter(function (o) { return o.kind === k; }); if (!list.length) return '';
        return '<h4 class="kicker" style="margin:20px 0 10px">' + kinds[k] + '</h4><div class="oems">' + list.map(function (o) {
          var p = prefOf(o.id);
          return '<div class="oem ' + (p || '') + '"><div class="spread"><span class="name">' + esc(o.name) + '</span>' + (p === 'open' ? '<span class="pill ok">Open</span>' : p === 'excluded' ? '<span class="pill err">Excluded</span>' : '<span class="pill">No choice</span>') + '</div>' +
            '<div class="meta">' + esc((o.product_lines || []).join(' · ')) + (o.partner_of ? ' · ' + esc(o.partner_of) + ' partner' : '') + '</div>' +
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
    if (me.questionnaire && openCount() > 0) { var qn = qOpenCount(), dn = supplyDocsOpen(); return '<section class="card">' + head + '<h2>' + (qn ? 'Finish your questionnaire first' : 'Upload your documents first') + '</h2><p class="sub">You sign once every question is answered and your documents are in, so what you authorize covers your complete file. ' + (qn ? qn + ' question' + (qn > 1 ? 's' : '') + (dn ? ' and ' : ' ') : '') + (dn ? dn + ' document' + (dn > 1 ? 's' : '') + ' ' : '') + 'still needed.</p>' + (a ? currentAuth(a) : '') + '<div class="row" style="margin-top:14px"><button class="btn" data-tab="' + (qn ? 'questionnaire' : 'documents') + '">' + (qn ? 'Finish the questionnaire' : 'Upload my documents') + '</button></div></section>'; }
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
        '<p class="notice" style="margin-top:14px">We submit your file on your behalf directly to the manufacturers above, and to nobody else unless you tell us otherwise.</p>' +
        '<h3 style="margin:18px 0 8px">Authorization wording <span class="pill">' + esc(me.consent.version) + '</span></h3><div class="consent">' + esc(me.consent.body) + '</div>';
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
      (me.audit && me.audit.length ? '' : '<li><span class="small muted">No activity recorded yet.</span></li>') + (me.audit || []).map(function (e) { return '<li><time>' + fmtTime(e.at) + '</time><span>' + esc(e.action) + (e.target ? ' <span class="muted">· ' + esc(e.target) + '</span>' : '') + '<br><span class="small muted">' + esc(e.actor) + '</span></span></li>'; }).join('') + '</ul></section></div>';
  }
  function team() {
    return '<section class="card"><div class="kicker">Team</div><h2>People on this file</h2><p class="sub">Owners and signers can sign authorizations and change OEM choices. Contributors upload documents. Viewers can only look. To add someone, ask your Chief Negotiators lead.</p>' +
      '<table class="t"><tr><th>Name</th><th>Role</th><th>Last signed in</th></tr>' + st.me.members.map(function (m) { return '<tr><td><b>' + esc(m.name || m.email) + '</b><div class="small muted">' + esc(m.title || '') + ' · ' + esc(m.email) + '</div></td><td><span class="pill ' + (m.role === 'owner' || m.role === 'signer' ? 'gold' : '') + '">' + esc(m.role) + '</span></td><td class="small">' + (m.last_seen_at ? fmtDate(m.last_seen_at) : 'Not yet') + '</td></tr>'; }).join('') + '</table></section>';
  }


  // ---------- questionnaire ----------
  function isFormDoc(k) { var t = st.me.doc_types.filter(function (x) { return x.key === k; })[0]; return !!(t && t.form); }
  function ans() { var a = {}, b = (st.me.intake && st.me.intake.answers) || {}; Object.keys(b).forEach(function (k) { a[k] = b[k]; }); Object.keys(st.qdraft).forEach(function (k) { a[k] = st.qdraft[k]; }); return a; }
  function has(v) { return !(v == null || v === '' || (Array.isArray(v) && !v.length)); }
  function applies(q, a, d) {   // a question applies when its condition holds and the question it hangs on applies too
    var w = q.when; if (!w) return true; if ((d || 0) > 10) return false;
    var p = st.me && st.me.questionnaire ? st.me.questionnaire.questions.filter(function (x) { return x.id === w.q; })[0] : null;
    if (p && !applies(p, a, (d || 0) + 1)) return false;
    var v = a[w.q]; if ('eq' in w) return v === w.eq; if ('ne' in w) return has(v) && v !== w.ne; return has(v); }
  // held: supply partner forms wait until our desk has shopped the requirement and opens them.
  function myForms() { return (st.me.forms || []).filter(function (f) { return !f.held && prefOf(f.oem_id) !== 'excluded' && (!isOurs(f) || oursNeeded(f)); }); }
  // A company document we prepare is needed only when an OEM the client is open to (every OEM, if none is chosen yet)
  // requires its document type, or, for the credit application and trade references, once the client applies for credit
  // terms in the optional last step (Dec 15 2026: "the main stuff should only be the OEM docs").
  function oursNeeded(f) {
    if (f.when) return applies({ when: f.when }, ans());
    var req = {};
    st.me.oems.forEach(function (o) { if (prefOf(o.id) === 'open') (o.required_docs || []).forEach(function (k) { req[k] = 1; }); });
    return !!req[f.doc_key];
  }
  function ourFormFor(docKey) { return (st.me.forms || []).filter(function (f) { return isOurs(f) && f.doc_key === docKey; })[0] || null; }
  function formsToSign() { return myForms().filter(function (f) { return f.signer === 'client' && (f.status === 'ready' || f.status === 'resign') && !signLocked(f); }); }
  function lockedForms() { return myForms().filter(signLocked); }
  // Our company documents (group "file": ownership, board, trade references, credit application) belong to no OEM.
  function isOurs(f) { return f.group === 'file'; }
  function isSupply(f) { return !isOurs(f) && (f.group === 'supply' || f.oem_id == null); }
  // Dec 15 2026, Amanda: basic KYC first, then the manufacturers, "and then from there you'll be able to know which
  // questions they need to answer next. Only ask those." Nothing is asked for a manufacturer that is not picked.
  // Dec 23 2026: supply partner questions are asked up front with the rest, even while signing their forms waits on our desk.
  function wantedForms() { return (st.me.forms || []).filter(function (f) { return prefOf(f.oem_id) !== 'excluded' && (!isOurs(f) || oursNeeded(f)) && (f.oem_id == null || prefOf(f.oem_id) === 'open'); }); }
  // Nothing is signed until every supplier and manufacturer question is answered (Dec 23 2026). The server enforces it too.
  function signLocked(f) { return !!f.locked || (openCount() > 0 && ['ready', 'resign', 'waiting_site'].indexOf(f.status) >= 0); }
  function isBasic(q) { return q.stage === 'basic' || q.used_by.indexOf('basic') >= 0; }
  function neededQs() {   // basic KYC, our buyer vetting, the optional credit terms step, and what the picked manufacturers' forms use
    var keys = { basic: 1, vetting: 1, credit_terms: 1 }; wantedForms().forEach(function (f) { keys[f.key] = 1; });
    return st.me.questionnaire.questions.filter(function (q) { return q.used_by.some(function (k) { return keys[k]; }); });
  }
  function picked() { return st.me.oems.some(function (o) { return prefOf(o.id) === 'open'; }); }
  function missingQs() { var a = ans(); return neededQs().filter(function (q) { return q.required && applies(q, a) && !has(a[q.id]); }); }
  function qOpenCount() { if (!st.me || !st.me.questionnaire) return 0; return missingQs().length + (picked() ? 0 : 1); }
  function flagged(q, v) { var f = q.flag; if (!f || !has(v)) return false; if ('eq' in f) return v === f.eq; if ('ne' in f) return v !== f.ne; return false; }
  function input(q, v, ro) {
    var id = 'q_' + q.id.replace(/\W/g, '_'), dis = ro ? ' disabled' : '', dq = ' data-q="' + esc(q.id) + '"';
    if (q.type === 'yesno') return '<div class="row">' + ['yes', 'no'].map(function (o) { return '<label class="chk"><input type="radio" name="' + id + '" value="' + o + '"' + dq + (v === o ? ' checked' : '') + dis + '> ' + (o === 'yes' ? 'Yes' : 'No') + '</label>'; }).join('') + '</div>';
    if (q.type === 'choice') return '<select id="' + id + '"' + dq + dis + '><option value="">Choose</option>' + q.options.map(function (o) { return '<option' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    if (q.type === 'multi') { var cur = Array.isArray(v) ? v : []; return '<div class="row multi">' + q.options.map(function (o) { return '<label class="chk"><input type="checkbox" data-qm="' + esc(q.id) + '" value="' + esc(o) + '"' + (cur.indexOf(o) >= 0 ? ' checked' : '') + dis + '> ' + esc(o) + '</label>'; }).join('') + '</div>'; }
    if (q.type === 'textarea' || q.type === 'address') return '<textarea id="' + id + '" rows="' + (q.type === 'address' ? 2 : 4) + '"' + dq + dis + '>' + esc(v || '') + '</textarea>';
    if (q.type === 'countries') return '<input id="' + id + '"' + dq + ' data-list="1" value="' + esc((v || []).join(', ')) + '" placeholder="Separate countries with commas"' + dis + '>';
    if (q.type === 'owners') {
      var rows = (v && v.length ? v : [{ name: '', pct: '', country: '' }]);
      return '<div class="owners">' + rows.map(function (r, i) {
        return '<div class="own-row"><input placeholder="Name" value="' + esc(r.name) + '" data-own="' + esc(q.id) + '" data-i="' + i + '" data-f="name"' + dis + '>' +
          '<input placeholder="%" inputmode="decimal" value="' + esc(r.pct) + '" data-own="' + esc(q.id) + '" data-i="' + i + '" data-f="pct"' + dis + '>' +
          '<input placeholder="Country" value="' + esc(r.country) + '" data-own="' + esc(q.id) + '" data-i="' + i + '" data-f="country"' + dis + '>' +
          (ro ? '' : '<button class="btn sm ghost" data-a="ownrm" data-own="' + esc(q.id) + '" data-i="' + i + '" aria-label="Remove">×</button>') + '</div>';
      }).join('') + (ro ? '' : '<button class="btn sm ghost" data-a="ownadd" data-own="' + esc(q.id) + '">Add an owner</button>') + '</div>';
    }
    var typ = { url: 'url', email: 'email', phone: 'tel', number: 'number' }[q.type] || 'text';
    return '<input id="' + id + '" type="' + typ + '"' + dq + ' value="' + esc(v == null ? '' : v) + '"' + dis + '>';
  }
  // ---------- questionnaire: one page at a time, Next on every page ----------
  // Blank answers never stop the client moving on; only Submit needs everything (Dec 15 2026).
  function qPages() {
    var Qn = st.me.questionnaire, a = ans(), need = neededQs();
    var pages = [{ key: 'basic', title: 'Company basics', intro: 'The details every manufacturer asks for. You enter them once.', qs: need.filter(function (q) { return isBasic(q) && applies(q, a); }) },
      { key: 'makers', title: 'Manufacturers' }];
    Qn.sections.forEach(function (sx) {
      var qs = need.filter(function (q) { return !isBasic(q) && q.section === sx.key && applies(q, a); });
      if (qs.length) pages.push({ key: sx.key, title: sx.title, intro: sx.intro, qs: qs });
    });
    pages.push({ key: 'review', title: 'Review and submit' });
    return pages;
  }
  function pageMissing(pg, a) { return pg.key === 'makers' ? (picked() ? 0 : 1) : (pg.qs || []).filter(function (q) { return q.required && !has(a[q.id]); }).length; }
  function startPage(pages, a) {
    if (!picked()) return pageMissing(pages[0], a) ? 'basic' : 'makers';
    var p = pages.filter(function (x) { return x.key !== 'review' && pageMissing(x, a); })[0];
    return p ? p.key : 'review';
  }
  function makersPage(ro) {
    var P = st.picks || (st.picks = {});
    st.me.oems.forEach(function (o) { if (!(o.id in P)) P[o.id] = prefOf(o.id) === 'open'; });
    return '<p class="sub">Choose every manufacturer you are open to working with. We then ask only the questions their forms need, and fill those forms in for you to sign. You can change this at any time.</p>' +
      (ro ? '<p class="small muted">Only an owner or authorized signer on your file can choose manufacturers.</p>' : '') +
      '<div class="makers">' + st.me.oems.map(function (o) {
        var on = !!P[o.id];
        return '<button type="button" class="maker" data-pick="' + esc(o.id) + '" aria-pressed="' + on + '"' + (ro ? ' disabled' : '') + '><span class="tick">' + (on ? '✓' : '') + '</span>' +
          '<span><span class="name">' + esc(o.name) + '</span>' + ((o.product_lines || []).length ? '<span class="meta">' + esc(o.product_lines.join(' · ')) + '</span>' : '') + '</span></button>';
      }).join('') + '</div>' +
      (ro ? '' : '<div class="row small" style="margin-top:10px"><button class="btn sm ghost" data-a="pickall">Select all</button><button class="btn sm ghost" data-a="picknone">Clear</button></div>');
  }
  function reviewPage(pages, a, ro) {
    var miss = [], f = st.me.file || {};
    pages.forEach(function (pg) {
      if (pg.key === 'makers' && !picked()) miss.push({ page: pg, label: 'Choose at least one manufacturer' });
      (pg.qs || []).forEach(function (q) { if (q.required && !has(a[q.id])) miss.push({ page: pg, q: q, label: q.label }); });
    });
    var head = f.submitted_at ? '<div class="qdone">Submitted ' + fmtTime(f.submitted_at) + '. Our desk is reviewing your file, and you can still update any answer.</div>' : '';
    return head + (miss.length ? '<p class="sub"><b>' + miss.length + ' item' + (miss.length > 1 ? 's are' : ' is') + ' still needed</b> before you can submit. Everything else is saved.</p><ul class="misslist">' + miss.map(function (m) {
        return '<li><span><span class="small muted">' + esc(m.page.title) + '</span><br>' + esc(m.label) + '</span><button class="btn sm ghost" data-a="qgo" data-p="' + esc(m.page.key) + '"' + (m.q ? ' data-q="' + esc(m.q.id) + '"' : '') + '>Go to it</button></li>';
      }).join('') + '</ul>'
      : '<p class="sub">Every required answer is in. Submit your file and our desk takes it from here. We fill in each manufacturer\'s forms from your answers for you to review and sign.</p>') +
      (ro ? '' : '<div class="row" style="margin-top:14px"><button class="btn gold" data-a="qsubmit"' + (miss.length ? ' aria-disabled="true"' : '') + '>' + (f.submitted_at ? 'Submit compliance file again' : 'Submit compliance file') + '</button></div>');
  }
  function questionnaire() {
    var me = st.me, a = ans(), ro = me.member.role === 'viewer', pages = qPages();
    if (!st.qpage || !pages.some(function (x) { return x.key === st.qpage; })) st.qpage = startPage(pages, a);
    var i = pages.findIndex(function (x) { return x.key === st.qpage; }), pg = pages[i];
    var req = missingQs(), need = neededQs().filter(function (q) { return q.required && applies(q, a); });
    var done = need.length - req.length, total = need.length + 1, okN = done + (picked() ? 1 : 0), pct = Math.round(okN / total * 100), dirty = Object.keys(st.qdraft).length;
    var body = pg.key === 'makers' ? makersPage(!canSign()) : pg.key === 'review' ? reviewPage(pages, a, ro) :
      (pg.intro ? '<p class="sub">' + esc(pg.intro) + '</p>' : '') + pg.qs.map(function (q) {
        var v = a[q.id], miss = q.required && !has(v);
        return '<div class="qitem' + (miss ? ' open' : '') + (miss && st.showMiss ? ' miss' : '') + '" id="qi_' + esc(q.id.replace(/\W/g, '_')) + '"><label class="ql" for="q_' + esc(q.id.replace(/\W/g, '_')) + '">' + esc(q.label) + (q.required ? '' : ' <span class="muted small">(if it applies)</span>') + '</label>' +
          (q.help ? '<div class="small muted">' + esc(q.help) + '</div>' : '') + input(q, v, ro) +
          (flagged(q, v) ? '<div class="qflag">Our desk will go over this answer with you before any manufacturer sees it.</div>' : '') + '</div>';
      }).join('');
    var next = pages[i + 1];
    return '<section class="card"><div class="spread"><div><div class="kicker">Your compliance file</div><h2>Answer once. We fill in each manufacturer\'s forms.</h2>' +
      '<p class="sub">Start with your company basics, then choose the manufacturers you are open to. We only ask what those manufacturers need, and we turn your answers into their forms so you only review and sign. You can skip anything and come back to it; everything just needs to be in before you submit.</p></div>' +
      '<div class="qprog"><b>' + pct + '%</b><span>' + okN + ' of ' + total + ' required done</span><div class="bar"><i style="width:' + pct + '%"></i></div></div></div></section>' +
      '<div class="qwrap"><nav class="qnav" aria-label="Questionnaire pages">' + pages.map(function (x, n) {
        var m = x.key === 'review' ? 0 : pageMissing(x, a);
        return '<button data-qpage="' + esc(x.key) + '" aria-selected="' + (x.key === st.qpage) + '"><span>' + (n + 1) + '. ' + esc(x.title) + '</span>' + (x.key === 'review' ? '' : '<span class="pill ' + (m ? '' : 'ok') + '">' + (m ? m + ' left' : '✓') + '</span>') + '</button>';
      }).join('') + '</nav><section class="card qsec"><div class="kicker">Step ' + (i + 1) + ' of ' + pages.length + '</div><h3>' + esc(pg.title) + '</h3>' + body +
      (ro && pg.key !== 'makers' && pg.key !== 'review' ? '<p class="small muted">You have view access, so answers are read-only.</p>' : '') +
      '<div class="qfoot">' + (i > 0 ? '<button class="btn ghost" data-a="qback">Back</button>' : '<span></span>') +
      '<span class="small muted">' + (dirty ? dirty + ' unsaved, saved when you move on' : (me.intake && me.intake.updated_at ? 'Saved ' + fmtTime(me.intake.updated_at) : '')) + '</span>' +
      (next ? '<button class="btn" data-a="qnext">' + (next.key === 'review' ? 'Next: review and submit' : 'Next') + '</button>' : '<button class="btn ghost" data-a="qlater">Email me a link to finish later</button>') + '</div>' +
      '</section></div>';
  }
  // Saves the unsaved answers and the manufacturer picks in the background, so moving between pages never waits on them.
  function saveWork() {
    var jobs = [], sent = st.qdraft, keys = Object.keys(sent);
    if (keys.length && st.me.member.role !== 'viewer') jobs.push(api('intake/save', { answers: sent }).then(function (r) {
      keys.forEach(function (k) { if (st.qdraft[k] === sent[k]) delete st.qdraft[k]; });
      if (r.flagged && r.flagged.length) toast('Saved. ' + r.flagged.length + ' signed form' + (r.flagged.length > 1 ? 's need' : ' needs') + ' signing again.');
    }));
    var P = st.picks, picks = {}, n = 0;
    if (P && canSign()) Object.keys(P).forEach(function (id) { var cur = prefOf(id); if (P[id] && cur !== 'open') { picks[id] = 'open'; n++; } else if (!P[id] && cur === 'open') { picks[id] = 'clear'; n++; } });
    if (n) {
      st.me.prefs = (st.me.prefs || []).filter(function (x) { return !picks[x.oem_id]; }).concat(Object.keys(picks).filter(function (id) { return picks[id] === 'open'; }).map(function (id) { return { oem_id: id, choice: 'open' }; }));
      jobs.push(api('prefs', { picks: picks }));
    }
    if (!jobs.length) return Promise.resolve();
    return Promise.all(jobs).then(function () { return refresh(); }).catch(function (x) { toast(x.message, true); });
  }
  function goPage(key, qid) {
    st.qpage = key; saveWork(); render(); window.scrollTo(0, 0);
    if (qid) setTimeout(function () { var el = document.getElementById('qi_' + qid.replace(/\W/g, '_')); if (el) { el.scrollIntoView({ block: 'center' }); var f = el.querySelector('input,select,textarea'); if (f) f.focus(); } }, 30);
  }

  function markDirty() { var b = root.querySelector('[data-a="qsave"]'); if (b) b.disabled = false; }

  // ---------- OEM forms ----------
  function forms() {
    var me = st.me, byOem = {}, order = [], supply = [], ours = [];
    (me.forms || []).forEach(function (f) { if (f.held) return; if (isOurs(f)) { if (oursNeeded(f)) ours.push(f); return; } if (isSupply(f)) { supply.push(f); return; } if (!byOem[f.oem_id]) { byOem[f.oem_id] = []; order.push(f.oem_id); } byOem[f.oem_id].push(f); });
    order.sort(function (x, y) { var r = { open: 0, null: 1, excluded: 2 }; return r[prefOf(x)] - r[prefOf(y)]; });
    function typeOf(f) { return me.doc_types.filter(function (x) { return x.form === f.key; })[0] || null; }
    function docOf(f) { var t = typeOf(f); return t ? currentDoc(t.key) : null; }
    function row(f, ex) {
      var x = docOf(f), up = f.uploaded, pill = {
        signed: x && x.status === 'verified' ? '<span class="pill ok"><span class="dot"></span>Signed and verified</span>' : '<span class="pill gold">Signed. In review</span>',
        uploaded: '<span class="pill gold">Signed copy uploaded. In review</span>',
        uploaded_verified: '<span class="pill ok"><span class="dot"></span>Signed copy verified</span>',
        own_uploaded: '<span class="pill gold">Your own copy uploaded. In review</span>',
        own_verified: '<span class="pill ok"><span class="dot"></span>Your own copy verified</span>',
        ready: '<span class="pill warn">Ready for your signature</span>', resign: '<span class="pill err">Answers changed. Sign again</span>',
        needs_answers: '<span class="pill">' + f.open.length + ' answer' + (f.open.length > 1 ? 's' : '') + ' needed</span>',
        waiting_site: up && up.stale ? '<span class="pill err">Answers changed. Data center signs again</span>' : '<span class="pill gold">Needs the data center\'s signature</span>',
        waiting_desk: '<span class="pill gold">Waiting on order details</span>' }[f.status];
      var sc = f.site_contact || {}, site = sc.name ? ' (' + esc(sc.name) + (sc.title ? ', ' + esc(sc.title) : '') + (sc.company ? ' at ' + esc(sc.company) : '') + ')' : '';
      var who = f.signer === 'data_center' ? 'Signed by the data center owner or operator' : 'Signed by an owner or authorized signer';
      var detail = f.status === 'signed' ? 'Signed by ' + esc(f.signed.signer) + ' on ' + fmtDate(f.signed.signed_at) + '. Your completed copy is ready to download.'
        : f.status === 'uploaded' || f.status === 'uploaded_verified' ? 'Signed copy ' + esc(up.file) + ' uploaded on ' + fmtDate(up.at) + '.'
        : f.status === 'own_uploaded' || f.status === 'own_verified' ? 'You uploaded your own ' + esc(f.title.toLowerCase()) + ' (' + esc(f.own_upload.file) + ', ' + fmtDate(f.own_upload.at) + '), so we use it in place of ours.'
        : f.status === 'needs_answers' ? 'Answer the open questions and this form is ready.'
        : f.status === 'waiting_site' ? 'The data center signs this form' + site + '. Download it, have them sign it, and upload the signed copy here.' + (up && up.stale ? ' An answer it used changed after the last signed copy, so it needs a new signature.' : '')
        : f.status === 'waiting_desk' ? 'We add the order details this form needs' + (f.waiting_on && f.waiting_on.length ? ' (' + esc(f.waiting_on.join(', ')) + ')' : '') + ' once your order is placed. Then it is ready for your signature.'
        : f.status === 'resign' ? (up && up.stale ? 'You changed an answer this form used after the signed copy was uploaded. Sign the new version here, or download, sign and upload it.' : 'You changed an answer this form used after it was signed. Check the new version and sign again.')
        : f.countersign ? 'Every company named in this order signs this form, including the end user and the data center, and the purchaser of record completes and signs its own section. Sign your part here, or download it, collect the other signatures, and upload the signed copy.' + (f.per_po ? ' One for each purchase order.' : '')
        : isOurs(f) ? 'We prepared this from your answers. Open it, check it, and sign it here. Nothing to write or upload.'
        : f.stamp ? 'Needs your signature and company stamp. Sign it here, or download it, sign and stamp it, and upload the signed copy.' + (f.per_po ? ' Signed for each purchase order.' : '')
        : who + '.' + (f.per_po ? ' Signed for each purchase order.' : '');
      if (signLocked(f) && !ex) return '<div class="form-row"><div><div class="lab">' + esc(f.title) + '</div><div class="small muted">Opens for signing once every question is answered, including the supplier and manufacturer questions, and your documents are uploaded. Then you review it and sign once.</div></div><div class="fr-right"><span class="pill">' + (qOpenCount() ? 'Finish questionnaire first' : 'Upload documents first') + '</span><div class="row">' +
        (f.sample && f.signer === 'client' ? '<a class="btn sm ghost" href="' + esc(f.sample) + '" target="_blank" rel="noopener">Preview</a>' : '') + (qOpenCount() ? '<button class="btn sm" data-tab="questionnaire">Finish the questionnaire</button>' : '<button class="btn sm" data-tab="documents">Upload my documents</button>') + '</div></div></div>';
      var t = typeOf(f), upOk = f.can_upload && t && canUpload() && !ex && f.status !== 'needs_answers' && f.status !== 'waiting_desk' && f.status !== 'signed';
      var btns = (f.sample && !ex && f.signer === 'client' ? '<a class="btn sm ghost" href="' + esc(f.sample) + '" target="_blank" rel="noopener">Open pre-filled form</a>' : '') +
        (f.download && !ex ? '<a class="btn sm ghost" href="' + esc(f.download) + '" rel="noopener">Download to sign</a>' : '') +
        (f.status === 'signed' && f.signed && f.signed.copy ? '<a class="btn sm" href="' + esc(f.signed.copy) + '" target="_blank" rel="noopener">Download signed copy</a>' : '') +
        (upOk ? '<label class="drop">' + (up ? 'Replace signed copy' : 'Upload signed copy') + '<input type="file" data-up="' + esc(t.key) + '" data-form="' + esc(f.title) + '" accept=".pdf,.png,.jpg,.jpeg"></label>' : '') +
        (f.status === 'needs_answers' && !ex && wantedForms().some(function (w) { return w.key === f.key; }) ? '<button class="btn sm" data-a="goq" data-q1="' + esc(f.open[0]) + '">Answer them</button>' : '') +
        ((f.status === 'ready' || f.status === 'resign') && f.signer === 'client' && !ex ? (canSign() ? '<button class="btn sm gold" data-a="fsign" data-f="' + esc(f.key) + '">Review and sign</button>' : '<span class="small muted">An owner or signer signs this.</span>') : '');
      var panel = st.signing && st.signing.key === f.key ? signPanel(f) : '';
      return '<div class="form-row"><div><div class="lab">' + esc(f.title) + '</div><div class="small muted">' + detail + '</div></div><div class="fr-right">' + pill + '<div class="row">' + btns + '</div></div></div>' + panel;
    }
    var qn = qOpenCount(), dn = supplyDocsOpen();
    return (qn || dn ? '<div class="note pend"><b>Answer everything first, then sign.</b> ' + (qn ? qn + ' questionnaire item' + (qn > 1 ? 's' : '') + (dn ? ' and ' : ' ') : '') + (dn ? dn + ' document' + (dn > 1 ? 's' : '') + ' ' : '') + 'still needed. Your forms open for signing as soon as everything is in, so you sign each one once. <button class="btn sm ghost" data-tab="' + (qn ? 'questionnaire' : 'documents') + '">' + (qn ? 'Finish the questionnaire' : 'Upload my documents') + '</button></div>' : '') +
      '<section class="card"><div class="kicker">OEM forms</div><h2>Each OEM\'s own form, filled in from your answers</h2>' +
      '<p class="sub">Open the pre-filled form, check every answer, then sign it here. We never fill in a signature, date or stamp, and nobody at Chief Negotiators signs for you. Forms the data center signs, and forms that need your company stamp, can be downloaded pre-filled, signed outside the hub, and uploaded back into your file.</p></section>' +
      order.map(function (oid) {
        var ex = prefOf(oid) === 'excluded';
        return '<section class="card formgrp' + (ex ? ' dim' : '') + '"><div class="spread"><h3>' + esc(oemName(oid)) + '</h3>' + (ex ? '<span class="pill err">Excluded. No need to sign.</span>' : prefOf(oid) === 'open' ? '<span class="pill ok">Open</span>' : '<span class="pill">Undecided</span>') + '</div>' +
          byOem[oid].map(function (f) { return row(f, ex); }).join('') + '</section>';
      }).join('') +
      (ours.length ? '<section class="card formgrp"><div class="spread"><h3>Your company documents</h3><span class="pill gold">We prepare these</span></div>' +
        '<p class="small muted">We produce these from your questionnaire answers, so you only review and sign. You see one here when a manufacturer you are open to asks for it, and the credit application and trade references once you apply for credit terms. If you would rather use your own, upload it in Documents and we use yours instead.</p>' +
        ours.map(function (f) { return row(f, false); }).join('') + '</section>' : '') +
      (supply.length ? '<section class="card formgrp"><div class="spread"><h3>For our supply partners</h3><span class="pill">Needed with each order</span></div>' +
        '<p class="small muted">The partners who supply your hardware run their own due diligence. We fill their questionnaire from your answers, so there is nothing new to write.</p>' +
        supply.map(function (f) { return row(f, false); }).join('') + '</section>' : '');
  }
  function signPanel(f) {
    var S = st.signing, nm = st.me.member.name;
    return '<div class="signpanel"><p class="small">You are signing <b>' + esc(f.title) + '</b> for ' + esc(st.me.client.legal_name) + '. Please open the pre-filled form and read every answer and statement before you sign. If anything is wrong, fix it in the questionnaire first.</p>' +
      '<div class="grid g2"><div class="field"><label for="fsig">Type your full name to sign (' + esc(nm) + ')</label><input id="fsig" value="' + esc(S.sig) + '" autocomplete="name"></div>' +
      '<div class="field"><label for="fttl">Your title</label><input id="fttl" value="' + esc(S.title || st.me.member.title || '') + '"></div></div>' +
      '<label class="chk"><input type="checkbox" id="fread"' + (S.read ? ' checked' : '') + '> I have read this pre-filled form. Its answers are true, complete and accurate, and I am authorized to sign it for the company.</label>' +
      (S.sent ? '<div class="field" style="margin-top:10px"><label for="fcd">Six-digit code sent to ' + esc(st.me.member.email) + '</label><input id="fcd" inputmode="numeric" maxlength="6"' + (DEMO ? ' placeholder="Demo code: 123456"' : '') + '></div>' : '') +
      '<div class="row" style="margin-top:10px">' + (S.sent ? '<button class="btn gold" data-a="fsigngo">Sign</button>' : '<button class="btn" data-a="fcode">Email me a code to sign</button>') + '<button class="btn ghost" data-a="fcancel">Cancel</button></div></div>';
  }

  // ---------- render + events ----------
  function render() {
    if (st.me && !st.me.questionnaire && (st.tab === 'questionnaire' || st.tab === 'forms')) st.tab = 'overview';
    var v = !st.me ? signin() : { overview: overview, documents: documents, oems: oems, questionnaire: questionnaire, forms: forms, authorize: authorize, activity: activity, team: team }[st.tab]();
    root.innerHTML = frame(v);
  }
  function A() { return st.auth; }
  root.addEventListener('click', function (e) {
    var t = e.target.closest('[data-tab],[data-a],[data-pref],[data-qpage],[data-pick]'); if (!t) return;
    if (t.dataset.qpage) return goPage(t.dataset.qpage);
    if (t.dataset.pick) { if (t.disabled) return; st.picks = st.picks || {}; st.picks[t.dataset.pick] = !st.picks[t.dataset.pick]; render(); return; }
    if (t.dataset.tab) { if (st.tab === 'questionnaire') saveWork(); st.tab = t.dataset.tab; st.picks = null; if (st.tab !== 'authorize') st.auth.step = 0; render(); window.scrollTo(0, 0); if (st.tab === 'forms' && !DEMO) refresh().catch(function () {}); return; }
    if (t.dataset.pref) {   // shown at once; saved in the background
      var oid = t.dataset.oem, ch = t.dataset.pref;
      st.me.prefs = (st.me.prefs || []).filter(function (x) { return x.oem_id !== oid; }).concat(ch === 'clear' ? [] : [{ oem_id: oid, choice: ch }]); render();
      return api('prefs', { oem_id: oid, choice: ch }).then(function () { if (ch === 'excluded') toast('Excluded. Nothing goes to this manufacturer.'); return refresh(); }).catch(function (x) { toast(x.message, true); refresh(); });
    }
    var a = t.dataset.a; e.preventDefault();
    if (a === 'reset') { window.HubDemo.reset(); st.auth = { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }; refresh(); }
    if (a === 'code') { st.email = (document.getElementById('em').value || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.email)) return toast('Enter a valid email address.', true); api('auth/start', { email: st.email }).then(function () { st.codeSent = true; render(); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'back') { st.codeSent = false; render(); }
    if (a === 'tostart') { st.mode = 'start'; st.startSent = false; render(); }
    if (a === 'tosignin') { st.mode = 'signin'; render(); }
    if (a === 'startback') { st.startSent = false; render(); }
    if (a === 'startgo') {
      var v = function (id) { var x = document.getElementById('st-' + id); return x ? x.value.trim() : ''; };
      st.start = { legal_name: v('legal_name'), name: v('name'), title: v('title'), email: v('email').toLowerCase(), phone: v('phone'), country: v('country') };
      if (st.start.legal_name.length < 2) return toast('Enter your company\'s legal name.', true);
      if (st.start.name.length < 2) return toast('Enter your full name.', true);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(st.start.email)) return toast('Enter a valid work email address.', true);
      api('start/begin', Object.assign({ website: v('website') }, st.start)).then(function () { st.startSent = true; render(); }).catch(function (x) { toast(x.message, true); });
    }
    if (a === 'startverify') api('start/verify', { email: st.start.email, code: document.getElementById('scd2').value.trim() })
      .then(function (r) { store.set(SKEY, r.session); st.mode = 'signin'; st.startSent = false; st.tab = 'questionnaire'; toast('Your file is open. Start with the questionnaire.'); return refresh(); })
      .catch(function (x) { toast(x.message, true); });
    if (a === 'verify') api('auth/verify', { email: st.email, code: document.getElementById('cd').value.trim() }).then(function (r) { store.set(SKEY, r.session); return refresh(); }).catch(function (x) { toast(x.message, true); });
    if (a === 'signout') api('auth/signout').finally(function () { store.del(SKEY); clearWork(); st.codeSent = false; st.tab = 'overview'; render(); });
    if (a === 'newauth') { st.auth.step = 1; render(); }
    if (a === 'qlater') return api('link/email').then(function (r) { toast(r.emailed ? 'Sent. Check your inbox for a one-click link back to your file.' : (r.note || 'Check your inbox.')); }).catch(function (x) { toast(x.message, true); });
    if (a === 'qnext' || a === 'qback') { var pgs = qPages(), ix = pgs.findIndex(function (x) { return x.key === st.qpage; }), to = pgs[ix + (a === 'qnext' ? 1 : -1)]; if (to) goPage(to.key); return; }
    if (a === 'qgo') { st.showMiss = true; return goPage(t.dataset.p, t.dataset.q); }
    if (a === 'pickall' || a === 'picknone') { st.picks = {}; st.me.oems.forEach(function (o) { st.picks[o.id] = a === 'pickall'; }); render(); return; }
    if (a === 'qsubmit') {
      if (qOpenCount()) { st.showMiss = true; render(); return toast('A few items are still needed. They are listed here, and highlighted on each page.', true); }
      return saveWork().then(function () { return api('intake/submit'); }).then(function (r) {
        if (!r.complete) { st.showMiss = true; toast('A few items are still needed. They are listed here.', true); return refresh(); }
        st.showMiss = false; toast('Submitted. Thank you. We emailed you what happens next.'); return refresh();
      }).catch(function (x) { toast(x.message, true); });
    }
    if (a === 'ownadd' || a === 'ownrm') { var qa = ans(), list = (qa[t.dataset.own] || []).map(function (r) { return { name: r.name, pct: r.pct, country: r.country }; }); if (a === 'ownadd') list.push({ name: '', pct: '', country: '' }); else list.splice(+t.dataset.i, 1); st.qdraft[t.dataset.own] = list; render(); }
    if (a === 'goq') { st.tab = 'questionnaire'; var pg1 = qPages().filter(function (x) { return (x.qs || []).some(function (q) { return q.id === t.dataset.q1; }); })[0]; return goPage(pg1 ? pg1.key : startPage(qPages(), ans()), t.dataset.q1); }
    if (a === 'fsign') { st.signing = { key: t.dataset.f, sig: '', title: '', read: false, sent: false }; render(); }
    if (a === 'fcancel') { st.signing = null; render(); }
    if (a === 'fcode') { var sg = st.signing; sg.sig = document.getElementById('fsig').value.trim(); sg.title = document.getElementById('fttl').value.trim(); sg.read = document.getElementById('fread').checked;
      if (!sg.read) return toast('Please confirm you have read the pre-filled form.', true);
      if (!st.me.member.name) return toast('Your profile has no full name yet, so you cannot sign. Ask your Chief Negotiators lead to add it.', true); 
      if (sg.sig.toLowerCase() !== st.me.member.name.toLowerCase()) return toast('Type your full name exactly as shown: ' + st.me.member.name, true);
      api(DEMO ? 'authorize/code' : 'forms/code', { key: sg.key }).then(function () { sg.sent = true; render(); toast('Code sent to ' + st.me.member.email); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'fsigngo') { var sg2 = st.signing; api('forms/sign', { key: sg2.key, signature_text: sg2.sig, signer_title: sg2.title, code: document.getElementById('fcd').value.trim() })
      .then(function () { st.signing = null; toast('Signed. Our desk will check it before it can go to the OEM.'); return refresh(); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'revoke') { st.revoking = true; render(); }
    if (a === 'revokeno') { st.revoking = false; render(); }
    if (a === 'revokego') { var why = (document.getElementById('why').value || '').trim(); api('authorize/revoke', { id: activeAuth().id, reason: why }).then(function () { st.revoking = false; toast('Authorization withdrawn. Nothing more will be shared.'); return refresh(); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'aback') { A().step = Math.max(activeAuth() ? 0 : 1, A().step - 1); render(); }
    if (a === 'anext') {
      if (A().step === 1 && A().scope === 'selected' && !A().oems.length) return toast('Tick at least one OEM.', true);
      if (A().step === 2) { if (!A().cats.length) return toast('Tick at least one kind of information.', true); A().purpose = document.getElementById('purp').value.trim(); if (!A().purpose) return toast('Add the purpose.', true); }
      A().step++; render();
    }
    if (a === 'sigcode') { if (!st.me.member.name) return toast('Your profile has no full name yet, so you cannot sign. Ask your Chief Negotiators lead to add it.', true); A().sig = document.getElementById('sig').value.trim(); A().title = document.getElementById('ttl').value.trim(); if (A().sig.toLowerCase() !== st.me.member.name.toLowerCase()) return toast('Type your full name exactly as shown: ' + st.me.member.name, true); api('authorize/code').then(function () { A().sent = true; render(); toast('Code sent to ' + st.me.member.email); }).catch(function (x) { toast(x.message, true); }); }
    if (a === 'sign') {
      var code = document.getElementById('scd').value.trim();
      api('authorize', { scope_mode: A().scope, oem_ids: A().scope === 'selected' ? A().oems : [], data_categories: A().cats, purpose: A().purpose, signer_title: A().title, signature_text: A().sig, code: code })
        .then(function () { st.auth = { step: 0, scope: 'selected', oems: [], cats: [], purpose: '', title: '', sig: '', code: '', sent: false }; toast('Thank you. Your file is authorized. We submit it on your behalf only to the manufacturers you selected, and your signed forms are ready to download.'); st.tab = 'forms'; return refresh(); }).catch(function (x) { toast(x.message, true); });
    }
  });
  root.addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.up) { var fl = t.files[0]; t.value = ''; upload(t.dataset.up, fl, t.dataset.form ? OUTSIDE + t.dataset.form : null); }
    if (t.dataset.qm) { var mv = (ans()[t.dataset.qm] || []).slice(), mi = mv.indexOf(t.value); if (t.checked && mi < 0) mv.push(t.value); if (!t.checked && mi >= 0) mv.splice(mi, 1); st.qdraft[t.dataset.qm] = mv; render(); }
    if (t.dataset.q) { var qv = t.value; if (t.dataset.list) qv = qv.split(',').map(function (x) { return x.trim(); }).filter(Boolean); if (t.type === 'number' && qv !== '') qv = +qv; st.qdraft[t.dataset.q] = qv; if (t.type === 'radio' || t.tagName === 'SELECT') render(); else markDirty(); }
    if (t.dataset.own) { var cur = ans()[t.dataset.own] || [], rows = cur.map(function (r) { return { name: r.name, pct: r.pct, country: r.country }; }); while (rows.length <= +t.dataset.i) rows.push({ name: '', pct: '', country: '' });
      rows[+t.dataset.i][t.dataset.f] = t.dataset.f === 'pct' && t.value !== '' && isFinite(+t.value) ? +t.value : t.value; st.qdraft[t.dataset.own] = rows; markDirty(); }
    if (t.dataset.a === 'newoems') act(api('prefs', { open_to_new_oems: t.checked }), 'Saved.');
    if (t.name === 'scope') { A().scope = t.value; render(); }
    if (t.dataset.aoem) { var o = A().oems, i = o.indexOf(t.dataset.aoem); if (t.checked && i < 0) o.push(t.dataset.aoem); if (!t.checked && i >= 0) o.splice(i, 1); }
    if (t.dataset.acat) { var c = A().cats, j = c.indexOf(t.dataset.acat); if (t.checked && j < 0) c.push(t.dataset.acat); if (!t.checked && j >= 0) c.splice(j, 1); }
  });
  root.addEventListener('input', function (e) { if (e.target.id === 'sig') { A().sig = e.target.value; var l = root.querySelector('.sigline'); if (l) l.textContent = e.target.value; } });

  function resume() {   // one-click link from one of our emails: ?resume=<token>&tab=<tab>
    var q = new URLSearchParams(location.search), tok = q.get('resume'), tab = q.get('tab');
    if (!tok) return false;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* keep going */ }
    api('auth/link', { token: tok }).then(function (r) { store.set(SKEY, r.session); if (/^(overview|questionnaire|forms|documents|authorize|oems|activity|team)$/.test(tab || '')) st.tab = tab; return refresh(); })
      .catch(function (x) { if (store.get(SKEY)) return refresh().catch(function () { render(); }); render(); toast(x.message, true); });
    return true;
  }
  window.HubClient = { start: function () { if (resume()) return; if (/[?&]start=1\b/.test(location.search) && !store.get(SKEY)) st.mode = 'start'; if (store.get(SKEY)) refresh().catch(function () { render(); }); else render(); }, reset: function () { st.me = null; }, refresh: function () { if (st.me) refresh(); } };
  if (!window.HUB_DEFER_START) window.HubClient.start();
})();
