/* Compliance desk · Answers editor (Dec 23 2026).
   Every questionnaire answer on a file: where it came from (Vera and the document, the client, or a desk admin), its
   history with restore, and Vera's suggested changes to answers a person typed. Desk admins edit in place; every save
   goes through compliance-hub (desk/answer-save), which checks the role, cleans the value and keeps the history.
   desk.js mounts it with HubAnswers.mount(el, api, toast). */
(function () {
  'use strict';
  var S = null;
  var ICON = {
    doc: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 1.5h5.5L13 5v9.5H4z"/><path d="M9.5 1.5V5H13"/></svg>',
    user: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="5.5" r="2.8"/><path d="M2.8 14c.8-2.8 2.9-4.2 5.2-4.2s4.4 1.4 5.2 4.2"/></svg>',
    shield: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M8 1.5l5.5 2v4.3c0 3.3-2.4 5.7-5.5 6.7-3.1-1-5.5-3.4-5.5-6.7V3.5z"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.4 1.6"/></svg>',
    pen: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.8 2.2l3 3L5.5 13.5H2.5v-3z"/></svg>',
    hist: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9"/><path d="M2.5 2v3h3"/><path d="M8 5v3.2l2 1.3"/></svg>'
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ago(s) {
    if (!s) return '';
    var m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; if (m < 1440) return Math.round(m / 60) + 'h ago';
    var d = new Date(s); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
  }
  function stamp(s) { var d = new Date(s); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function blank(v) { return v == null || v === '' || (Array.isArray(v) && !v.length); }
  function fmt(v) {
    if (blank(v)) return '';
    if (v === 'yes') return 'Yes'; if (v === 'no') return 'No';
    if (Array.isArray(v)) return v.map(function (x) { return x && typeof x === 'object' ? [x.name, x.pct ? x.pct + '%' : '', x.country].filter(Boolean).join(' · ') : x; }).join(Array.isArray(v) && v[0] && typeof v[0] === 'object' ? '\n' : ', ');
    return String(v);
  }
  function who(e) { return e ? String(e).split('@')[0].replace(/^./, function (c) { return c.toUpperCase(); }) : ''; }
  function badge(src) {
    if (!src) return '';
    var s = src.source;
    if (s === 'vera') return '<span class="ans-src vera" title="' + esc('Read by Vera from ' + (src.ref || 'forwarded paperwork') + (src.at ? ', ' + stamp(src.at) : '')) + '">' + ICON.doc + 'Vera · ' + esc(String(src.ref || 'paperwork').split(', ')[0].slice(0, 42)) + '</span>';
    if (s === 'client') return '<span class="ans-src client" title="' + esc('Typed by the client ' + (src.actor || '') + (src.at ? ', ' + stamp(src.at) : '')) + '">' + ICON.user + 'Client · ' + esc(who(src.actor)) + '</span>';
    if (s === 'desk') return '<span class="ans-src desk" title="' + esc('Set on the desk by ' + (src.actor || '') + (src.ref ? ' (' + src.ref + ')' : '') + (src.at ? ', ' + stamp(src.at) : '')) + '">' + ICON.shield + 'Admin · ' + esc(who(src.actor)) + '</span>';
    return '<span class="ans-src earlier" title="Entered before answer tracking began">' + ICON.clock + 'Earlier entry</span>';
  }
  function ring(pct, size, stroke, cls) {
    var r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, pct)));
    return '<svg viewBox="0 0 ' + size + ' ' + size + '"' + (cls ? ' class="' + cls + '"' : '') + '><circle class="trk" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + stroke + '"/>' +
      '<circle class="val" cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke-width="' + stroke + '" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '"/></svg>';
  }

  // ---------- data ----------
  function load(keep) {
    if (!keep) { S.data = null; draw(); }
    return S.api('desk/answers', {}).then(function (d) { S.data = d; S.err = null; draw(); })
      .catch(function (e) { S.err = e.message; draw(); });
  }
  function qById(id) { return (S.data.questions || []).filter(function (q) { return q.id === id; })[0]; }
  function visible() {
    var d = S.data, term = S.term.trim().toLowerCase();
    return d.questions.filter(function (q) {
      if (!S.showNA && !q.applies && blank(q.value)) return false;
      if (S.section && q.section !== S.section) return false;
      if (S.filter === 'open' && !(q.needed && blank(q.value))) return false;
      if (S.filter === 'vera' && !(q.source && q.source.source === 'vera')) return false;
      if (S.filter === 'desk' && !(q.source && q.source.source === 'desk')) return false;
      if (term && (q.label + ' ' + (q.help || '') + ' ' + fmt(q.value)).toLowerCase().indexOf(term) < 0) return false;
      return true;
    });
  }

  // ---------- views ----------
  function strip() {
    var d = S.data, st = d.stats, done = st.needed - st.open, pct = st.needed ? done / st.needed : 1;
    var mix = { vera: 0, client: 0, desk: 0, earlier: 0 }, last = null;
    d.questions.forEach(function (q) { if (!blank(q.value) && q.source) { mix[q.source.source] = (mix[q.source.source] || 0) + 1; if (!last || q.source.at > last.at) last = q.source; } });
    var tot = mix.vera + mix.client + mix.desk + mix.earlier || 1;
    var seg = [['vera', 'From Vera', 'var(--ans-v)'], ['client', 'Client', 'var(--ans-c)'], ['desk', 'Admin', 'var(--ans-d)'], ['earlier', 'Earlier', 'var(--ans-e)']];
    return '<section class="ans-strip"><div class="ans-top">' +
      '<div class="ans-ring">' + ring(pct, 112, 8) + '<div class="lbl"><b>' + Math.round(pct * 100) + '%</b><span>Required</span></div></div>' +
      '<div class="ans-head"><div class="eyebrow">' + esc(d.client.ref) + ' · Questionnaire · rev ' + esc(d.revision) + '</div><h2>' + esc(d.client.name) + '</h2>' +
      '<p>' + done + ' of ' + st.needed + ' required answers in.' + (last ? ' Last change ' + ago(last.at) + (last.source === 'vera' ? ' by Vera' : last.actor ? ' by ' + esc(who(last.actor)) : '') + '.' : '') +
      (d.can_edit ? '' : ' View only: desk admins can edit.') + '</p>' +
      (d.can_edit ? '<button class="btn sm gold" style="margin-top:12px" data-reread="1"' + (S.rereading ? ' disabled' : '') + '>' + (S.rereading ? 'Vera is reading the paperwork…' : 'Re-read paperwork with Vera') + '</button>' : '') + '</div>' +
      '<div class="ans-stats"><div class="ans-stat' + (st.open ? ' hot' : '') + '"><b>' + st.open + '</b><span>Open</span></div>' +
      '<div class="ans-stat' + (st.pending ? ' hot' : '') + '"><b>' + st.pending + '</b><span>Need your OK</span></div>' +
      '<div class="ans-stat"><b>' + mix.vera + '</b><span>From paperwork</span></div></div></div>' +
      '<div class="ans-mix"><div class="bar">' + seg.map(function (s) { return mix[s[0]] ? '<i style="width:' + (100 * mix[s[0]] / tot).toFixed(1) + '%;background:' + s[2] + '"></i>' : ''; }).join('') + '</div>' +
      '<div class="leg">' + seg.map(function (s) { return '<span><i class="ans-dot" style="background:' + s[2] + '"></i>' + s[1] + '<em>' + mix[s[0]] + '</em></span>'; }).join('') + '</div></div></section>';
  }
  function suggestions() {
    var sg = S.data.suggestions || [];
    if (!sg.length) return '';
    return '<section class="ans-sugg"><div class="hd"><div><div class="kicker">Vera · new paperwork</div><h3>' + sg.length + ' suggested change' + (sg.length > 1 ? 's' : '') + ' need' + (sg.length > 1 ? '' : 's') + ' your OK</h3>' +
      '<p>These answers were typed by the client or the desk, so Vera did not overwrite them. Accept to use the document\'s value; the old one stays in history.</p></div>' +
      (S.data.can_edit && sg.length > 1 ? '<button class="btn sm gold" data-sgall="1">Accept all ' + sg.length + '</button>' : '') + '</div>' +
      sg.map(function (x) {
        return '<div class="ans-sg"><div><div class="q"><small>' + esc(secTitle(x.section)) + '</small>' + esc(x.label) + '</div>' +
          '<div class="ans-diff"><div class="was"><span class="tag">On file now</span><s>' + esc(fmt(x.current) || 'blank') + '</s></div><div class="arrow">→</div>' +
          '<div class="now"><span class="tag">' + esc(String(x.source_ref || 'New paperwork').slice(0, 60)) + ' · ' + esc(ago(x.created_at)) + '</span>' + esc(fmt(x.proposed)) + '</div></div></div>' +
          (S.data.can_edit ? '<div class="act"><button class="btn sm" data-sg="' + esc(x.id) + '" data-dec="accept">Accept</button><button class="btn sm ghost" data-sg="' + esc(x.id) + '" data-dec="dismiss">Keep current</button></div>' : '<div></div>') + '</div>';
      }).join('') + '</section>';
  }
  function secTitle(k) { var s = (S.data.sections || []).filter(function (x) { return x.key === k; })[0]; return s ? s.title : (k || 'Other'); }
  function tools() {
    var d = S.data, open = d.questions.filter(function (q) { return q.needed && blank(q.value); }).length,
      vera = d.questions.filter(function (q) { return q.source && q.source.source === 'vera' && !blank(q.value); }).length,
      desk = d.questions.filter(function (q) { return q.source && q.source.source === 'desk' && !blank(q.value); }).length;
    var f = [['all', 'All questions', null], ['open', 'Open items', open], ['vera', 'From Vera', vera], ['desk', 'Edited by admins', desk]];
    return '<div class="ans-tools"><div class="ans-seg" role="group" aria-label="Filter">' + f.map(function (x) {
      return '<button data-flt="' + x[0] + '" aria-pressed="' + (S.filter === x[0]) + '">' + x[1] + (x[2] != null ? '<span class="n">' + x[2] + '</span>' : '') + '</button>'; }).join('') + '</div>' +
      '<div class="ans-search"><input id="ans-term" type="text" placeholder="Search questions and answers" value="' + esc(S.term) + '" autocomplete="off"></div>' +
      '<label class="ans-toggle"><input type="checkbox" id="ans-na"' + (S.showNA ? ' checked' : '') + '> Show questions that don\'t apply</label></div>';
  }
  function rail() {
    var d = S.data;
    var rows = [{ key: null, title: 'All sections' }].concat(d.sections.filter(function (s) { return d.questions.some(function (q) { return q.section === s.key; }); }));
    return '<nav class="ans-rail" aria-label="Sections">' + rows.map(function (s) {
      var qs = d.questions.filter(function (q) { return (s.key == null || q.section === s.key) && q.needed; }), open = qs.filter(function (q) { return blank(q.value); }).length;
      var pct = qs.length ? (qs.length - open) / qs.length : 1;
      return '<button data-sec="' + esc(s.key || '') + '" aria-current="' + (S.section === s.key) + '"><span class="mini">' + ring(pct, 26, 3.5) + '</span><span class="nm">' + esc(s.title) + '</span>' +
        '<span class="cnt' + (open ? ' open' : '') + '">' + (open ? open + ' open' : qs.length ? '✓' : '') + '</span></button>';
    }).join('') + '</nav>';
  }
  function editor(q) {
    var v = S.draft, id = 'ans-in';
    var body;
    if (q.type === 'yesno') body = '<div class="ans-yn">' + ['yes', 'no'].map(function (o) { return '<button data-yn="' + o + '" aria-pressed="' + (v === o) + '">' + (o === 'yes' ? 'Yes' : 'No') + '</button>'; }).join('') + '</div>';
    else if (q.type === 'choice') body = '<select id="' + id + '"><option value="">Choose…</option>' + (q.options || []).map(function (o) { return '<option' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select>';
    else if (q.type === 'multi') body = '<div class="ans-chips">' + (q.options || []).map(function (o) { return '<label><input type="checkbox" data-mul value="' + esc(o) + '"' + ((v || []).indexOf(o) >= 0 ? ' checked' : '') + '>' + esc(o) + '</label>'; }).join('') + '</div>';
    else if (q.type === 'owners') {
      var rows = (v && v.length ? v : [{ name: '', pct: '', country: '' }]);
      body = '<div class="ans-own"><span class="h">Name</span><span class="h">%</span><span class="h">Country</span><span></span>' + rows.map(function (o, i) {
        return '<input data-own="' + i + '" data-k="name" value="' + esc(o.name) + '"><input data-own="' + i + '" data-k="pct" value="' + esc(o.pct) + '"><input data-own="' + i + '" data-k="country" value="' + esc(o.country) + '">' +
          '<button class="ans-ib" data-ownrm="' + i + '" title="Remove">×</button>'; }).join('') + '</div><div><button class="btn sm ghost" data-ownadd="1">+ Add owner</button></div>';
    }
    else if (q.type === 'textarea' || q.type === 'address') body = '<textarea id="' + id + '" rows="3">' + esc(v || '') + '</textarea>';
    else if (q.type === 'countries') body = '<input type="text" id="' + id + '" value="' + esc((v || []).join(', ')) + '" placeholder="Separate countries with commas">';
    else body = '<input type="text" id="' + id + '" value="' + esc(v || '') + '"' + (q.type === 'email' ? ' inputmode="email"' : q.type === 'number' ? ' inputmode="decimal"' : q.type === 'phone' ? ' inputmode="tel"' : '') + '>';
    return '<div class="ans-ed">' + body +
      (q.signed_on && q.signed_on.length ? '<div class="ans-warn">Changing this asks the client to re-sign: ' + esc(q.signed_on.join(', ')) + '.</div>' : '') +
      '<div class="ans-edbar"><button class="btn sm" data-save="' + esc(q.id) + '"' + (S.saving ? ' disabled' : '') + '>' + (S.saving ? 'Saving…' : 'Save') + '</button><button class="btn sm ghost" data-cancel="1">Cancel</button>' +
      (!blank(q.value) ? '<button class="ans-link" data-clear="' + esc(q.id) + '">Clear answer</button>' : '') +
      '<span class="hint">' + (q.type === 'textarea' || q.type === 'address' ? 'Ctrl+Enter to save' : 'Enter to save') + ' · Esc to cancel</span></div></div>';
  }
  function history(q) {
    var h = q.history || [];
    if (!h.length) return '<div class="ans-hist"><div class="row"><span class="ans-when">No changes recorded yet.</span></div></div>';
    return '<div class="ans-hist">' + h.map(function (e, i) {
      return '<div class="row"><div>' + badge(e) + '</div><div class="v">' + (blank(e.prev) ? '' : '<s>' + esc(fmt(e.prev)) + '</s>  →  ') + esc(fmt(e.value) || 'Cleared') +
        '<div class="ans-when">' + esc(stamp(e.at)) + (e.ref && e.source !== 'vera' ? ' · ' + esc(e.ref) : '') + '</div></div>' +
        (i === 0 ? '<span class="cur">Current</span>' : S.data.can_edit && !q.locked ? '<button class="btn sm ghost" data-restore="' + esc(q.id) + '" data-hi="' + i + '">Restore</button>' : '<span></span>') + '</div>';
    }).join('') + '</div>';
  }
  function row(q) {
    var open = q.needed && blank(q.value), edit = S.editing === q.id;
    return '<div class="ans-q' + (open ? ' open' : '') + (!q.applies ? ' na' : '') + (S.flash === q.id ? ' flash' : '') + '" id="ansq-' + esc(q.id) + '">' +
      '<div><div class="lab">' + esc(q.label) + (q.needed ? '<span class="req">Required</span>' : '') + '</div>' + (q.help ? '<div class="help">' + esc(q.help) + '</div>' : '') +
      '<div class="meta">' + (blank(q.value) ? (open ? '<span class="ans-flag">Open</span>' : '') : badge(q.source) + (q.source && q.source.at ? '<span class="ans-when">' + esc(ago(q.source.at)) + '</span>' : '')) +
      (!q.applies ? '<span class="ans-flag lock">Doesn\'t apply to this file</span>' : '') + (q.locked ? '<span class="ans-flag lock">Signer only</span>' : '') + '</div></div>' +
      '<div>' + (edit ? editor(q) : '<div class="valrow"><div class="val' + (blank(q.value) ? ' empty' : '') + '">' + (blank(q.value) ? (open ? 'Not answered yet' : 'No answer') : esc(fmt(q.value))) + '</div>' +
        '<div class="tools">' + (S.data.can_edit && !q.locked ? '<button class="ans-ib" data-edit="' + esc(q.id) + '" title="Edit" aria-label="Edit ' + esc(q.label) + '">' + ICON.pen + '</button>' : '') +
        '<button class="ans-ib" data-hist="' + esc(q.id) + '" title="History" aria-label="History" aria-expanded="' + (S.hist === q.id) + '">' + ICON.hist + '</button></div></div>') + '</div>' +
      (S.hist === q.id ? history(q) : '') + '</div>';
  }
  function list() {
    var qs = visible();
    if (!qs.length) return '<div class="ans-list"><div class="ans-empty"><b>' + (S.filter === 'open' ? 'Nothing open here' : 'No matching questions') + '</b>' +
      (S.filter === 'open' ? 'Every required answer in this view is in.' : 'Try another filter or clear the search.') + '</div></div>';
    var by = {};
    qs.forEach(function (q) { (by[q.section] = by[q.section] || []).push(q); });
    return S.data.sections.concat([{ key: undefined, title: 'Other' }]).filter(function (s) { return by[s.key]; }).map(function (s) {
      var open = by[s.key].filter(function (q) { return q.needed && blank(q.value); }).length;
      return '<section class="ans-sec"><h4>' + esc(s.title) + '<span class="mono">' + by[s.key].length + ' question' + (by[s.key].length > 1 ? 's' : '') + (open ? ' · ' + open + ' open' : '') + '</span></h4>' +
        '<div class="ans-list">' + by[s.key].map(row).join('') + '</div></section>';
    }).join('');
  }
  function draw() {
    if (!S || !S.el) return;
    if (S.err && !S.data) { S.el.innerHTML = '<div class="ans"><div class="card"><div class="kicker">Answers</div><p class="small muted">' + esc(S.err) + '</p><button class="btn sm ghost" data-reload="1">Try again</button></div></div>'; return; }
    if (!S.data) { S.el.innerHTML = '<div class="ans"><div class="ans-strip"><div class="ans-skel" style="width:40%"></div><div class="ans-skel" style="width:70%"></div></div><div class="card"><div class="ans-skel"></div><div class="ans-skel" style="width:80%"></div><div class="ans-skel" style="width:60%"></div></div></div>'; return; }
    var focus = document.activeElement && document.activeElement.id === 'ans-term' ? document.activeElement.selectionStart : null;
    S.el.innerHTML = '<div class="ans">' + strip() + suggestions() + tools() + '<div class="ans-grid">' + rail() + '<div>' + list() + '</div></div></div>';
    if (focus != null) { var t = document.getElementById('ans-term'); if (t) { t.focus(); t.setSelectionRange(focus, focus); } }
    if (S.editing) { var inp = S.el.querySelector('#ans-in, .ans-own input'); if (inp && document.activeElement !== inp) { inp.focus(); if (inp.select && inp.tagName === 'INPUT') inp.select(); } }
  }

  // ---------- editing ----------
  function readDraft(q) {
    if (q.type === 'yesno') return S.draft;
    if (q.type === 'multi') return Array.prototype.map.call(S.el.querySelectorAll('[data-mul]:checked'), function (x) { return x.value; });
    if (q.type === 'owners') return S.draft;
    var el = S.el.querySelector('#ans-in'); var v = el ? el.value : '';
    if (q.type === 'countries') return v.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    return v.trim();
  }
  function syncOwners() {
    var rows = (S.draft || []).slice();
    Array.prototype.forEach.call(S.el.querySelectorAll('[data-own]'), function (el) { var i = +el.dataset.own; rows[i] = rows[i] || { name: '', pct: '', country: '' }; rows[i][el.dataset.k] = el.value; });
    S.draft = rows;
  }
  function save(q, value, opts) {
    opts = opts || {};
    if (S.saving) return;
    if (!opts.skipWarn && q.signed_on && q.signed_on.length && !confirm('This answer is on signed paperwork: ' + q.signed_on.join(', ') + '.\n\nSaving the change asks the client to re-sign. Continue?')) return;
    S.saving = true; draw();
    S.api('desk/answer-save', { id: q.id, value: blank(value) ? null : value, restore: !!opts.restore }).then(function (r) {
      S.saving = false; S.editing = null; S.draft = null;
      if (!r.changed) { S.toast('No change to save.'); draw(); return; }
      S.flash = q.id; S.toast(opts.restore ? 'Restored. The earlier value is back and the change is logged.' : value == null || blank(value) ? 'Answer cleared and logged.' : 'Saved. Logged with your name.');
      return load(true).then(function () { setTimeout(function () { if (S.flash === q.id) S.flash = null; }, 1700); });
    }).catch(function (e) { S.saving = false; draw(); S.toast(e.message, true); });
  }
  function decide(ids, dec) {
    if (S.saving) return; S.saving = true;
    var go = ids.reduce(function (p, id) { return p.then(function () { return S.api('desk/suggestion', { id: id, decision: dec }); }); }, Promise.resolve());
    go.then(function () { S.saving = false; S.toast(dec === 'accept' ? (ids.length > 1 ? ids.length + ' changes accepted.' : 'Accepted. The new value is on file and the old one is in history.') : 'Kept the current answer.'); return load(true); })
      .catch(function (e) { S.saving = false; S.toast(e.message, true); load(true); });
  }

  function onClick(e) {
    var t = e.target.closest('button'); if (!t || !S.data && !t.dataset.reload) return; var ds = t.dataset;
    if (ds.reload) return load();
    if (ds.flt) { S.filter = ds.flt; draw(); }
    if (ds.sec !== undefined) { S.section = ds.sec || null; draw(); window.scrollTo({ top: S.el.getBoundingClientRect().top + window.scrollY - 10, behavior: 'smooth' }); }
    if (ds.edit) { var q0 = qById(ds.edit); S.editing = ds.edit; S.hist = null; S.draft = q0.type === 'owners' ? JSON.parse(JSON.stringify(q0.value || [])) : q0.value; draw(); }
    if (ds.cancel) { S.editing = null; S.draft = null; draw(); }
    if (ds.hist) { S.hist = S.hist === ds.hist ? null : ds.hist; draw(); }
    if (ds.yn) { S.draft = ds.yn; draw(); }
    if (ds.ownadd) { syncOwners(); S.draft = (S.draft || []).concat([{ name: '', pct: '', country: '' }]); draw(); }
    if (ds.ownrm) { syncOwners(); S.draft.splice(+ds.ownrm, 1); draw(); }
    if (ds.save) { var q = qById(ds.save); if (q.type === 'owners') { syncOwners(); S.draft = S.draft.filter(function (o) { return o.name || o.pct || o.country; }); } save(q, readDraft(q)); }
    if (ds.clear) { var qc = qById(ds.clear); if (confirm('Clear the answer to "' + qc.label + '"? The current value stays in history.')) save(qc, null); }
    if (ds.restore) { var qr = qById(ds.restore), h = qr.history[+ds.hi]; if (confirm('Restore "' + (fmt(h.value) || 'blank') + '" for ' + qr.label + '?')) save(qr, h.value, { restore: true }); }
    if (ds.sg) decide([ds.sg], ds.dec);
    if (ds.reread && !S.rereading) {
      if (!confirm('Ask Vera to read the documents on this file again?\n\nBlank answers get filled and answers from earlier paperwork update to the newest document. Answers the client or an admin typed are never changed; any that differ show here for your OK. Nothing is sent to the client.')) return;
      S.rereading = true; draw();
      S.api('desk/vera-reread', {}).then(function (r) {
        S.rereading = false;
        S.toast('Vera read ' + r.read.length + ' document' + (r.read.length === 1 ? '' : 's') + ': ' + r.filled + ' filled, ' + r.replaced + ' updated' + (r.waiting ? ', ' + r.waiting + ' waiting for your OK.' : '.'));
        return load(true);
      }).catch(function (e) { S.rereading = false; draw(); S.toast(e.message, true); });
    }
    if (ds.sgall) { var all = S.data.suggestions.map(function (x) { return x.id; }); if (confirm('Accept all ' + all.length + ' suggested changes from the new paperwork? Every old value stays in history.')) decide(all, 'accept'); }
  }
  function onKey(e) {
    if (!S.editing) return;
    var q = qById(S.editing); if (!q) return;
    if (e.key === 'Escape') { S.editing = null; S.draft = null; draw(); return; }
    if (e.key === 'Enter' && (e.target.tagName === 'INPUT' || ((e.ctrlKey || e.metaKey) && e.target.tagName === 'TEXTAREA'))) {
      if (e.target.id === 'ans-term') return;
      e.preventDefault();
      if (q.type === 'owners') { syncOwners(); S.draft = S.draft.filter(function (o) { return o.name || o.pct || o.country; }); }
      save(q, readDraft(q));
    }
  }
  function onInput(e) {
    if (e.target.id === 'ans-term') { S.term = e.target.value; clearTimeout(S.tt); S.tt = setTimeout(draw, 120); }
    if (e.target.id === 'ans-na') { S.showNA = e.target.checked; draw(); }
  }

  window.HubAnswers = {
    // el: a container kept across desk renders; key: the client id; api(route, body) posts to compliance-hub with the client id and returns the JSON; toast(msg, bad).
    mount: function (el, api, toast, key) {
      if (!S || S.el !== el) {
        if (S && S.el) { S.el.removeEventListener('click', onClick); S.el.removeEventListener('keydown', onKey); S.el.removeEventListener('input', onInput); S.el.removeEventListener('change', onInput); }
        el.addEventListener('click', onClick); el.addEventListener('keydown', onKey); el.addEventListener('input', onInput); el.addEventListener('change', onInput);
        S = null;
      }
      if (!S || S.key !== key) {
        S = { el: el, key: key, api: api, toast: toast, data: null, filter: 'all', section: null, term: '', showNA: false, editing: null, draft: null, hist: null, saving: false };
        return load();
      }
      S.api = api; S.toast = toast; draw();
    },
    reload: function () { return S ? load(true) : null; }
  };
})();
