/* =====================================================================
 *  THE SCOCIETY · LSPU SPCC — USER INTERFACE LAYER  (app.js)
 *  ---------------------------------------------------------------------
 *  All business rules live in models.js (the OOP layer). This file only
 *  DRAWS screens and forwards clicks to the objects:
 *
 *      const U = auth.current;     // a Member, Officer or President object
 *      U.navItems()                // [POLYMORPHISM] each class returns its own menu
 *      U.can('members.manage')     // [POLYMORPHISM] each class has its own permissions
 *      org.approveMember(U, id)    // [ABSTRACTION]  rules are hidden inside Organization
 * ===================================================================== */

/* ------------------------------ setup ------------------------------ */
const store = Store.create();                 // LocalStore or MemoryStore  [POLYMORPHISM]
const org = new Organization(store);          // [RELATIONSHIP] composition root
const auth = new AuthService(org, store);     // [RELATIONSHIP] dependency on org + store
const THEME = 'scociety_theme_v3';

let U = null;                                 // the logged-in user object
let view = 'dashboard', eventFilter = 'All', resourceFilter = 'All', resourceSearch = '';
const MF = { q: '', status: 'All', course: 'All', year: 'All', sort: 'name' };   // member filters

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const avCls = s => 'av' + ([...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) % 5);
const avatar = (p, big) => `<div class="avatar ${big ? 'lg' : ''} ${avCls(p.name)}" aria-hidden="true">${esc(p.initials)}</div>`;
const catCls = c => ({ Workshops: 'c-teal', 'General Assemblies': 'c-gold', Competitions: 'c-rose' }[c] || 'c-navy');
const catTone = c => ({ Workshops: 'teal', 'General Assemblies': '', Competitions: 'rose' }[c] ?? 'navy');
const statCls = s => ({ Active: 's-ok', Pending: 's-warn', Planned: 's-info', Ongoing: 's-ok', Completed: 's-mute' }[s] || 's-info');
const byDate = (a, b) => (a.date || '').localeCompare(b.date || '');
const emptyMsg = t => `<div class="empty">${t}</div>`;
const nameOf = id => (org.findPerson(id) || { name: 'Officer' }).name;
function dparts(d) { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? { m: '—', d: '--', w: '' } : { m: MON[t.getMonth()], d: t.getDate(), w: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][t.getDay()] }; }
function fmtDate(d) { const t = new Date(d + 'T00:00:00'); return isNaN(t) ? esc(d) : `${MON[t.getMonth()]} ${t.getDate()}, ${t.getFullYear()}`; }
function fmtStamp(s) { return s ? fmtDate(s.slice(0, 10)) : 'Never'; }
const badge = (d, tone = '', sm) => { const p = dparts(d); return `<div class="datebadge ${tone} ${sm ? 'sm' : ''}"><small>${p.m}</small><strong>${p.d}</strong></div>`; };
const btnA = (cls, icon, label, act, arg = '') => `<button class="btn ${cls}" data-act="${act}" data-arg="${esc(arg)}">${icon ? ic(icon) : ''}${label}</button>`;

function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('toastshow'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('toastshow'), 2800); }

/** Runs an action on the model, refreshes the screen and shows friendly errors. */
function run(fn, okMsg) {
  try { fn(); refresh(); if (okMsg) toast(okMsg); }
  catch (err) {
    if (err instanceof ValidationError || err instanceof PermissionError) toast(err.message);
    else throw err;
  }
}

/* ------------------------------ theme ------------------------------ */
function setTheme(t) {
  document.body.classList.toggle('dark', t === 'dark');
  try { localStorage.setItem(THEME, t); } catch { }
  const icon = ic(t === 'dark' ? 'sun' : 'moon');
  $('#themeToggle').innerHTML = icon; $('#landingTheme').innerHTML = icon;
}
function initTheme() {
  let t = null; try { t = localStorage.getItem(THEME); } catch { }
  setTheme(t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
}
const toggleTheme = () => setTheme(document.body.classList.contains('dark') ? 'light' : 'dark');

/* =====================================================================
 *  LANDING PAGE  (welcome + log in + sign up)
 * ===================================================================== */
const PHRASES = ['Welcome home.', 'You belong here.', 'Grow in faith, together.', 'Serve with joy.', 'Faith. Fellowship. Service.'];

function initLanding() {
  // decorative rays
  let r = ''; for (let i = 0; i < 40; i++) { const a = i * 9 * Math.PI / 180, in_ = 120, out = i % 2 ? 170 : 195; r += `<line x1="${200 + in_ * Math.cos(a)}" y1="${200 + in_ * Math.sin(a)}" x2="${200 + out * Math.cos(a)}" y2="${200 + out * Math.sin(a)}"/>`; }
  $('#landingRays').innerHTML = r;
  // rotating welcome phrases
  let i = 0; const el = $('#rotor');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    setInterval(() => { el.classList.add('out'); setTimeout(() => { i = (i + 1) % PHRASES.length; el.textContent = PHRASES[i]; el.classList.remove('out'); }, 450); }, 3400);
  }
  $$('.tab').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $$('.demochip').forEach(b => b.onclick = () => {
    const [id, pw] = b.dataset.demo.split('|'); showTab('login');
    $('#loginForm [name=identity]').value = id; $('#loginForm [name=password]').value = pw; $('#loginError').textContent = '';
  });

  $('#loginForm').onsubmit = e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const err = $('#loginError'); err.textContent = '';
    try { U = auth.signIn(d.identity, d.password); e.target.reset(); enterPortal(); toast(`Welcome back, ${U.firstName}!`); }
    catch (ex) { if (ex instanceof ValidationError) { err.textContent = ex.message; } else throw ex; }
  };
  $('#signupForm').onsubmit = e => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const err = $('#signupError'); err.textContent = '';
    if (d.password !== d.confirm) { err.textContent = 'Passwords do not match.'; return; }
    try {
      const r = auth.signUp(d); e.target.reset();
      if (r.outcome === 'active') { U = r.person; enterPortal(); toast(`Account created. Welcome, ${U.firstName}!`); }
      else {
        showTab('login');
        showNotice(r.outcome === 'requested'
          ? 'Request sent! You are not on the roster yet, so an officer will review your membership. You can log in once you are accepted.'
          : 'Account created. Your membership is still pending, so an officer must accept you before you can log in.');
      }
    } catch (ex) { if (ex instanceof ValidationError) { err.textContent = ex.message; } else throw ex; }
  };
}
function showNotice(msg, warn) { const n = $('#authNotice'); n.textContent = msg; n.classList.toggle('warn', !!warn); n.classList.remove('hidden'); }
function showTab(t) {
  $$('.tab').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
  $('#loginForm').classList.toggle('hidden', t !== 'login'); $('#signupForm').classList.toggle('hidden', t !== 'signup');
  $('#authTitle').textContent = t === 'login' ? 'Welcome back' : 'Join the family';
  $('#authSub').textContent = t === 'login' ? 'Log in to enter your member portal.' : 'Create your account to join The Scociety.';
  $('#authNotice').classList.add('hidden'); $('#loginError').textContent = ''; $('#signupError').textContent = '';
}

function enterPortal() {
  $('#landing').classList.add('hidden'); $('#portal').classList.remove('hidden');
  view = 'dashboard'; Object.assign(MF, { q: '', status: 'All', course: 'All', year: 'All', sort: 'name' });
  const f = $('#contactForm').elements; f.name.value = U.name; f.email.value = U.email;
  setView('dashboard');
}
function leavePortal() {
  closeModal(); auth.signOut(); U = null; $('#portal').classList.add('hidden'); $('#landing').classList.remove('hidden'); showTab('login'); window.scrollTo(0, 0);
}

/* =====================================================================
 *  PORTAL CHROME (sidebar, header) — built from the user object
 * ===================================================================== */
function refresh() { if (!U) return; U = org.findPerson(U.id) || U; updateChrome(); render(); }
function updateChrome() {
  const pending = U.can('members.approve') ? org.pendingRequests.length : 0;
  // [POLYMORPHISM] U.navItems() returns a different menu for Member vs Officer
  $('#sidenav').innerHTML = '<span class="navlabel">Workspace</span>' + U.navItems().map(n =>
    `<button class="nav ${n.view === view ? 'active' : ''}" data-act="goto" data-arg="${n.view}">${ic(n.icon)}<span>${n.label}</span>${n.view === 'members' && pending ? `<b class="count">${pending}</b>` : ''}</button>`).join('');
  $('#usercard').innerHTML = `${avatar(U)}<div><b>${esc(U.name)}</b><small>${esc(U.role === 'Member' ? 'Member' : U.position)}</small></div>`;
  const rp = $('#rolepill'); rp.className = 'rolepill ' + (U.role === 'Member' ? '' : 'officer');
  rp.innerHTML = `${ic(U.role === 'Member' ? 'user' : 'shield', 'sm')} ${U.role === 'Member' ? 'Member' : esc(U.position)}`;
  $('#profileBtn').innerHTML = `${ic('user', 'sm')} ${esc(U.firstName)}`;
}

const TITLES = { dashboard: 'Dashboard', announcements: 'Announcements', members: 'Member Management', officers: 'Officers', activities: 'Activities', events: 'Events & RSVP', resources: 'Resources', profile: 'My Profile', records: 'OOP Map' };
function setView(v) {
  if (!U.navItems().some(n => n.view === v)) v = 'dashboard';      // role guard on screens
  view = v; $('#viewtitle').textContent = (v === 'dashboard' ? (U.can('members.view') ? 'Officer Dashboard' : 'Member Home') : TITLES[v]);
  refresh(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
function render() {
  const V = { dashboard, announcements, members, officers, activities, events: eventsView, resources: resourcesView, profile, records };
  $('#app').innerHTML = (V[view] || dashboard)();
  bindViewInputs();
}

/* ---------- shared view helpers ---------- */
function rays() { let l = ''; for (let i = 0; i < 24; i++) { const a = i * 15 * Math.PI / 180; l += `<line x1="${105 + 54 * Math.cos(a)}" y1="${105 + 54 * Math.sin(a)}" x2="${105 + (i % 2 ? 84 : 100) * Math.cos(a)}" y2="${105 + (i % 2 ? 84 : 100) * Math.sin(a)}"/>`; } return `<svg class="rays" viewBox="0 0 210 210" aria-hidden="true"><g stroke="#f0cc7e" stroke-opacity=".45" stroke-width="1.5" stroke-linecap="round">${l}</g><circle cx="105" cy="105" r="50" fill="none" stroke="#fff" stroke-opacity=".18"/><circle cx="105" cy="105" r="72" fill="none" stroke="#fff" stroke-opacity=".10" stroke-dasharray="3 7"/></svg>`; }
function banner({ kicker, title, text, actions = '', icon = 'cross', chips = '', compact = true }) {
  return `<section class="banner ${compact ? 'compact' : ''}"><div class="banner-body"><span class="kicker">${kicker}</span><h2>${title}</h2><p>${text}</p>${chips ? `<div class="banner-chips">${chips}</div>` : ''}${actions ? `<div class="banner-actions">${actions}</div>` : ''}</div><div class="banner-art">${rays()}<div class="glass">${ic(icon)}</div></div></section>`;
}
const stat = (label, val, note, icon, tone) => `<div class="stat t-${tone}"><div class="chip-icon">${ic(icon)}</div><label>${label}</label><strong>${val}</strong><small>${note}</small></div>`;
const searchbox = (id, ph, val = '') => `<div class="searchbox">${ic('search')}<input class="search" id="${id}" placeholder="${ph}" value="${esc(val)}" aria-label="${ph}"></div>`;
const selectBox = (id, label, opts, val) => `<label class="selectbox" aria-label="${label}"><select id="${id}">${opts.map(o => `<option value="${esc(o.v ?? o)}"${(o.v ?? o) === val ? ' selected' : ''}>${esc(o.l ?? o)}</option>`).join('')}</select></label>`;
const donut = (a, total, label) => { const C = 2 * Math.PI * 58, pct = total ? a / total : 0; return `<div class="donut"><svg viewBox="0 0 148 148"><circle class="track" cx="74" cy="74" r="58"/>${total ? `<circle class="seg-b" cx="74" cy="74" r="58" stroke-dasharray="${C}" stroke-dashoffset="0"/><circle class="seg-a" cx="74" cy="74" r="58" stroke-dasharray="${Math.max(C * pct - 4, 0)} ${C}"/>` : ''}</svg><div class="center"><strong>${total}</strong><span>${label}</span></div></div>`; };
const bar = (label, note, pct, cls = '') => `<div class="barrow"><div class="lbl">${label}<span>${note}</span></div><div class="progress"><i class="${cls}" style="width:${Math.min(100, pct)}%"></i></div></div>`;

/* =====================================================================
 *  DASHBOARD  (one function, two experiences, chosen by permission)
 * ===================================================================== */
function dashboard() {
  const isOff = U.can('members.view');
  const upcoming = org.events.filter(e => !e.isPast()).sort(byDate);
  const sched = [...upcoming, ...org.activities.filter(a => !a.isPast() && a.status !== 'Completed')].sort(byDate);
  const anns = org.announcements.sort((a, b) => b.sortDate.localeCompare(a.sortDate) || b.createdAt.localeCompare(a.createdAt));
  const mine = org.participation(U.id), ppl = org.people, active = ppl.filter(p => p.isApproved).length, pend = org.pendingRequests.length;

  const head = banner({
    compact: false, icon: isOff ? 'shield' : 'cross',
    kicker: isOff ? `Officer · ${esc(U.position)}` : 'Member home',
    title: `Welcome back, ${esc(U.firstName)}`,
    text: isOff ? 'Manage members, post announcements and run events. Everything officers need is one click away.'
                : 'Here is what is happening in your fellowship. Read the latest news, join events and stay connected.',
    actions: isOff ? btnA('gold', 'bell', 'Post announcement', 'newAnnouncement') + btnA('ghost', 'check', pend ? `Review requests (${pend})` : 'Review requests', 'goto', 'members')
                   : btnA('gold', 'calendar', 'Browse events', 'goto', 'events') + btnA('ghost', 'bell', 'Read announcements', 'goto', 'announcements')
  });
  const stats = isOff
    ? [stat('Total Members', ppl.length, 'On the roster', 'users', 'navy'), stat('Active Members', active, 'Approved accounts', 'check', 'teal'), stat('Pending Requests', pend, 'Waiting for review', 'clock', 'gold'), stat('Upcoming Events', upcoming.length, 'Open for RSVP', 'calendar', 'rose')]
    : [stat('Upcoming Events', upcoming.length, 'Open for RSVP', 'calendar', 'navy'), stat('My RSVPs', mine.rsvps, 'Events you joined', 'check', 'teal'), stat('Events Attended', mine.attended, `Out of ${mine.pastEvents} past events`, 'award', 'gold'), stat('Announcements', anns.length, 'Posted by officers', 'bell', 'rose')];

  const p1 = `<div class="panel"><h3>Latest announcements</h3><p class="sub">News from your officers.</p><div class="list">${anns.slice(0, 3).map(a => `<div class="item"><div class="row-lead"><div class="chip-icon t-${a.priority === 'Urgent' ? 'rose' : a.priority === 'Important' ? 'gold' : 'navy'}">${ic('bell')}</div><div class="grow"><b>${esc(a.title)}</b><div class="muted">${fmtDate(a.sortDate)}</div></div></div><span class="tag plain pri-${a.priority}">${a.priority}</span></div>`).join('') || emptyMsg('No announcements yet')}</div><div class="foot"><button class="linkbtn" data-act="goto" data-arg="announcements">All announcements${ic('arrow')}</button></div></div>`;
  const p2 = `<div class="panel"><h3>Coming up</h3><p class="sub">Events and activities, soonest first.</p><div class="list">${sched.slice(0, 4).map(x => `<div class="item"><div class="row-lead">${badge(x.date, '', 1)}<div class="grow"><b>${esc(x.title)}</b><div class="muted">${esc(x.venue)}</div></div></div><span class="tag plain ${x.kind() === 'Event' ? 'c-gold' : 'c-navy'}">${x.kind()}</span></div>`).join('') || emptyMsg('Nothing scheduled')}</div><div class="foot"><button class="linkbtn" data-act="goto" data-arg="events">Open events${ic('arrow')}</button></div></div>`;
  const p3 = isOff
    ? `<div class="panel"><h3>Membership</h3><p class="sub">Active vs. pending records.</p><div class="donutwrap">${donut(active, ppl.length, 'members')}<div class="legend"><span><i></i><b>${active}</b> Active</span><span><i class="b"></i><b>${pend}</b> Pending</span></div></div><div class="foot"><button class="linkbtn" data-act="goto" data-arg="members">Manage members${ic('arrow')}</button></div></div>`
    : `<div class="panel"><h3>My participation</h3><p class="sub">Your involvement this term.</p>${bar('Attendance', `${mine.attended} of ${mine.pastEvents}`, mine.pastEvents ? mine.attended / mine.pastEvents * 100 : 0, 'teal')}${bar('Joined events', `${mine.rsvps} of ${org.events.length}`, org.events.length ? mine.rsvps / org.events.length * 100 : 0, 'gold')}${bar('Upcoming RSVPs', `${upcoming.filter(e => e.hasRsvp(U.id)).length} of ${upcoming.length}`, upcoming.length ? upcoming.filter(e => e.hasRsvp(U.id)).length / upcoming.length * 100 : 0)}<div class="foot"><button class="linkbtn" data-act="goto" data-arg="profile">View my profile${ic('arrow')}</button></div></div>`;

  // [POLYMORPHISM] quickActions() differs per class (Member vs Officer)
  const tiles = U.quickActions().map(q => `<button class="tile" data-act="${q.act}" data-arg="${q.arg || ''}"><div class="chip-icon t-${['navy', 'gold', 'teal', 'rose'][U.quickActions().indexOf(q)]}">${ic(q.icon)}</div><b>${q.label}</b><span class="h">${q.hint}</span></button>`).join('');

  return head + `<div class="grid">${stats.join('')}</div><div class="cols-3">${p1}${p2}${p3}</div>`
    + `<div class="sectionrow"><div><h2>${isOff ? 'Quick actions' : 'Jump to'}</h2><p class="muted">${isOff ? 'Common officer tasks.' : 'Where would you like to go?'}</p></div></div><div class="tiles">${tiles}</div>`
    + `<div class="sectionrow"><div><h2>Upcoming events</h2><p class="muted">RSVP and join the next gathering.</p></div><button class="btn sm" data-act="goto" data-arg="events">View all events${ic('arrow')}</button></div><div class="eventgrid">${upcoming.slice(0, 3).map(eventCard).join('') || emptyMsg('No upcoming events')}</div>`;
}

/* =====================================================================
 *  ANNOUNCEMENTS   members read · officers post & delete
 * ===================================================================== */
function announcements() {
  const list = org.announcements.sort((a, b) => b.sortDate.localeCompare(a.sortDate) || b.createdAt.localeCompare(a.createdAt)), canPost = U.can('announcements.post');
  const n = p => list.filter(a => a.priority === p).length, tot = list.length || 1;
  return banner({ kicker: 'Announcements', title: canPost ? 'Keep the family informed' : 'What\'s happening', text: canPost ? 'Post news, reminders and urgent notices that every member can read.' : 'Stay up to date with the latest news from your officers.', icon: 'bell',
    chips: `<span><b>${list.length}</b> posted</span><span><b>${n('Urgent')}</b> urgent</span>`, actions: canPost ? btnA('gold', 'plus', 'Post announcement', 'newAnnouncement') : '' })
  + `<div class="cols-7-5"><div class="panel"><h3>Bulletin board</h3><p class="sub">Newest first.</p><div class="postlist">${list.map(a => `<article class="post ${a.priority}"><div class="ph"><h4>${esc(a.title)}</h4><span class="tag plain pri-${a.priority}">${a.priority}</span></div><p>${esc(a.body)}</p><div class="meta"><span>${ic('user', 'sm')}${esc(nameOf(a.authorId))}</span><span>${ic('clock', 'sm')}${fmtDate(a.sortDate)}</span>${canPost ? `<button class="smallbtn danger" style="margin-left:auto" data-act="delPost" data-arg="${a.id}">${ic('trash', 'sm')}Delete</button>` : ''}</div></article>`).join('') || emptyMsg('No announcements yet.')}</div></div>
  <div class="panel"><h3>By priority</h3><p class="sub">How notices are distributed.</p>${bar('Urgent', `${n('Urgent')} of ${list.length}`, n('Urgent') / tot * 100, 'gold')}${bar('Important', `${n('Important')} of ${list.length}`, n('Important') / tot * 100)}${bar('Normal', `${n('Normal')} of ${list.length}`, n('Normal') / tot * 100, 'teal')}<div class="callout">${ic(canPost ? 'shield' : 'eye')}<div><small>${canPost ? 'Officer tools' : 'Members view'}</small><b>${canPost ? 'You can post & delete' : 'Read-only access'}</b></div></div></div></div>`;
}

/* =====================================================================
 *  MEMBERS   (officers only)  add · remove · accept · filter · track
 * ===================================================================== */
function memberRows() {
  let rows = org.people.filter(p => {
    const q = MF.q.toLowerCase();
    return (!q || `${p.name} ${p.email} ${p.studentId} ${p.course}`.toLowerCase().includes(q))
      && (MF.status === 'All' || p.status === MF.status)
      && (MF.course === 'All' || p.course === MF.course)
      && (MF.year === 'All' || p.year === MF.year);
  });
  const att = p => org.participation(p.id).attended;
  rows.sort(MF.sort === 'newest' ? (a, b) => b.joinedAt.localeCompare(a.joinedAt) : MF.sort === 'active' ? (a, b) => att(b) - att(a) : (a, b) => a.name.localeCompare(b.name));
  return rows;
}
function memberTable() {
  const rows = memberRows();
  return `<div class="tablewrap"><table><thead><tr><th>Member</th><th>Program</th><th>Status</th><th>Participation tracker</th><th>Last login</th><th>Actions</th></tr></thead><tbody>${rows.map(p => {
    const t = org.participation(p.id), acc = org.accountOf(p.id), isMe = p.id === U.id;
    return `<tr><td><div class="person">${avatar(p)}<div><b>${esc(p.name)}</b>${p instanceof Officer ? ` <span class="tag plain c-gold">${esc(p.position)}</span>` : ''}<div class="muted">${esc(p.email)} · ${esc(p.studentId || '—')}</div></div></div></td><td>${esc(p.course)}<div class="muted">${esc(p.year)}</div></td><td><span class="tag ${statCls(p.status)}">${p.status}</span><div class="muted">${acc ? 'Has account' : 'No account yet'}</div></td><td class="trk"><small><b>${t.attended}</b> attended · <b>${t.rsvps}</b> RSVPs</small><div class="progress"><i class="teal" style="width:${t.pastEvents ? t.attended / t.pastEvents * 100 : 0}%"></i></div></td><td class="num">${fmtStamp(acc && acc.lastLogin)}</td><td><div class="actions">${!p.isApproved ? `<button class="smallbtn" data-act="approve" data-arg="${p.id}">${ic('check', 'sm')}Accept</button>` : ''}<button class="smallbtn" data-act="editMember" data-arg="${p.id}" aria-label="Edit ${esc(p.name)}">${ic('edit', 'sm')}Edit</button>${isMe || p instanceof President ? '' : `<button class="smallbtn danger" data-act="removeMember" data-arg="${p.id}" aria-label="Remove ${esc(p.name)}">${ic('trash', 'sm')}Remove</button>`}</div></td></tr>`;
  }).join('') || `<tr><td colspan="6"><div class="empty" style="border:0">No members match these filters.</div></td></tr>`}</tbody></table></div>`;
}
function members() {
  const ppl = org.people, active = ppl.filter(p => p.isApproved).length, req = org.pendingRequests;
  const courses = ['All', ...new Set(ppl.map(p => p.course).filter(Boolean))];
  return banner({ kicker: 'Member management', title: 'Every member, one family', text: 'Accept new members, filter the roster and track who joins and attends.', icon: 'users',
    chips: `<span><b>${ppl.length}</b> total</span><span><b>${active}</b> active</span><span><b>${req.length}</b> pending</span>`, actions: btnA('gold', 'plus', 'Add member', 'addMember') })
  + (req.length ? `<div class="sectionrow" style="margin-top:0"><div><h2>Membership requests</h2><p class="muted">${req.length} waiting for an officer's decision.</p></div></div><div class="reqgrid">${req.map(p => `<div class="req"><div class="person">${avatar(p)}<div><b>${esc(p.name)}</b><div class="muted">${esc(p.course)} · ${esc(p.year)}<br>${esc(p.email)} · ${esc(p.studentId)}</div></div></div><div class="actions">${btnA('primary sm', 'check', 'Accept', 'approve', p.id)}${btnA('sm warn', 'x', 'Decline', 'decline', p.id)}</div></div>`).join('')}</div>` : '')
  + `<div class="toolbar">${searchbox('mq', 'Search name, email, ID, course…', MF.q)}<div class="filters">${selectBox('mstatus', 'Status', ['All', 'Active', 'Pending'].map(v => ({ v, l: v === 'All' ? 'All statuses' : v })), MF.status)}${selectBox('mcourse', 'Course', courses.map(v => ({ v, l: v === 'All' ? 'All courses' : v })), MF.course)}${selectBox('myear', 'Year', ['All', ...YEAR_LEVELS].map(v => ({ v, l: v === 'All' ? 'All years' : v })), MF.year)}${selectBox('msort', 'Sort', [{ v: 'name', l: 'Sort: Name' }, { v: 'newest', l: 'Sort: Newest' }, { v: 'active', l: 'Sort: Most active' }], MF.sort)}</div></div><div id="mtable">${memberTable()}</div>`;
}

/* =====================================================================
 *  OFFICERS   everyone sees · only the President assigns
 * ===================================================================== */
function officers() {
  const o = org.officers, canAssign = U.can('officers.assign');
  const order = x => { const i = POSITIONS.indexOf(x.position); return i < 0 ? 99 : i; };
  const vacant = POSITIONS.filter(p => !o.some(x => x.position === p));
  return banner({ kicker: 'Leadership', title: 'Servant leaders of The Scociety', text: canAssign ? 'As President you can assign and revoke officer positions.' : 'Meet the officers serving this term.', icon: 'award',
    chips: `<span><b>${o.length}</b> assigned</span><span><b>${vacant.length}</b> open</span>`, actions: canAssign ? btnA('gold', 'plus', 'Assign officer', 'assignOfficer') : `<span class="tag plain" style="background:rgba(255,255,255,.14);color:#fff">${ic('lock', 'sm')} Only the President can assign officers</span>` })
  + `<div class="cols-3">${o.sort((a, b) => order(a) - order(b)).map(x => `<article class="ocard">${avatar(x, 1)}<span class="role">${esc(x.position)}</span><h3>${esc(x.name)}</h3><div class="meta">${esc(x.course)} · ${esc(x.year)}</div><div class="meta">${esc(x.email)}</div>${canAssign && x.id !== U.id ? `<div class="actions"><button class="smallbtn danger" data-act="revokeOfficer" data-arg="${x.id}">${ic('trash', 'sm')}Revoke</button></div>` : ''}</article>`).join('')}${vacant.map(p => `<article class="ocard vacant"><div class="avatar lg">${ic('user')}</div><span class="role">${esc(p)}</span><h3>Position open</h3><div class="meta">No one assigned yet</div>${canAssign ? `<div class="actions"><button class="smallbtn" data-act="assignOfficer" data-arg="${esc(p)}">${ic('plus', 'sm')}Assign</button></div>` : ''}</article>`).join('')}</div>`;
}

/* =====================================================================
 *  ACTIVITIES   members view · officers manage
 * ===================================================================== */
function activities() {
  const a = org.activities.sort(byDate), canManage = U.can('activities.manage'), n = s => a.filter(x => x.status === s).length, tot = a.length || 1, next = a.find(x => x.status !== 'Completed');
  return banner({ kicker: 'Activity planner', title: 'Plan it. Pray over it. Do it.', text: canManage ? 'Plan, record, and update organization activities.' : 'See what the organization is planning and has completed.', icon: 'sparkle',
    chips: `<span><b>${a.length}</b> activities</span><span><b>${n('Planned')}</b> planned</span>`, actions: canManage ? btnA('gold', 'plus', 'Add activity', 'newActivity') : '' })
  + `<div class="cols-7-5"><div class="panel"><h3>Timeline</h3><p class="sub">All activities in date order.</p><div class="timeline">${a.map(x => `<div class="tl">${badge(x.date)}<div><h4>${esc(x.title)}</h4><p>${esc(x.body || 'No description provided.')}</p><div class="meta"><span>${ic('pin', 'sm')}${esc(x.venue)}</span><span>${ic('clock', 'sm')}${fmtDate(x.date)}</span></div></div><div class="side">${canManage ? `<label class="selectbox"><select data-change="actStatus" data-id="${x.id}" aria-label="Status">${['Planned', 'Ongoing', 'Completed'].map(s => `<option${s === x.status ? ' selected' : ''}>${s}</option>`).join('')}</select></label><button class="smallbtn danger" data-act="delPost" data-arg="${x.id}" aria-label="Delete ${esc(x.title)}">${ic('trash', 'sm')}Delete</button>` : `<span class="tag ${statCls(x.status)}">${x.status}</span>`}</div></div>`).join('') || emptyMsg('No activities yet')}</div></div>
  <div class="panel"><h3>Progress overview</h3><p class="sub">Where every activity stands.</p>${bar('Planned', `${n('Planned')} of ${a.length}`, n('Planned') / tot * 100)}${bar('Ongoing', `${n('Ongoing')} of ${a.length}`, n('Ongoing') / tot * 100, 'gold')}${bar('Completed', `${n('Completed')} of ${a.length}`, n('Completed') / tot * 100, 'teal')}${next ? `<div class="callout">${badge(next.date, '', 1)}<div><small>Next up</small><b>${esc(next.title)}</b></div></div>` : `<div class="callout">${ic('check')}<div><b>All caught up</b><small>Nothing scheduled</small></div></div>`}</div></div>`;
}

/* =====================================================================
 *  EVENTS   members RSVP · officers create, manage, record attendance
 * ===================================================================== */
function eventCard(e) {
  const past = e.isPast(), going = e.hasRsvp(U.id), p = dparts(e.date), canManage = U.can('events.manage');
  const main = past ? `<button class="btn block" disabled>${e.wasPresent(U.id) ? ic('check') + 'You attended' : 'Event ended'}</button>`
    : going ? `<button class="btn block" data-act="cancelRsvp" data-arg="${e.id}">${ic('check')}Registered · Cancel</button>`
            : `<button class="btn block primary" data-act="rsvp" data-arg="${e.id}">Register / RSVP</button>`;
  return `<article class="eventcard"><div class="cap"><span class="tag ${catCls(e.category)}">${esc(e.category)}</span><span class="muted">${past ? 'Past event' : p.w}</span></div><div class="body"><div class="top">${badge(e.date, catTone(e.category))}<h3>${esc(e.title)}</h3></div><p class="desc">${esc(e.body)}</p><div class="facts"><span>${ic('pin')}<b>${esc(e.venue)}</b></span><span>${ic('clock')}${fmtDate(e.date)}</span><span>${ic('users')}${e.rsvps.length} RSVP${e.rsvps.length === 1 ? '' : 's'}${past ? ` · ${e.attended.length} attended` : ''}</span></div><div class="btnrow">${main}${canManage ? `<button class="btn" data-act="manageEvent" data-arg="${e.id}" title="Manage">${ic('edit')}Manage</button>` : ''}</div></div></article>`;
}
function eventsView() {
  const cats = ['All', 'Workshops', 'General Assemblies', 'Competitions'], canManage = U.can('events.manage');
  const list = org.events.sort(byDate).filter(e => eventFilter === 'All' || e.category === eventFilter);
  const up = list.filter(e => !e.isPast()), past = list.filter(e => e.isPast());
  return banner({ kicker: 'Events & registration', title: 'Gather, grow and celebrate', text: canManage ? 'Create events, watch RSVPs and record who attended.' : 'Browse organization events and RSVP to what moves you.', icon: 'calendar',
    chips: `<span><b>${org.events.filter(e => !e.isPast()).length}</b> upcoming</span><span><b>${org.events.length}</b> total</span>`, actions: canManage ? btnA('gold', 'plus', 'Create event', 'newEvent') : '' })
  + `<div class="eventfilters">${cats.map(c => `<button class="filterbtn ${eventFilter === c ? 'active' : ''}" data-act="evFilter" data-arg="${c}">${c}</button>`).join('')}</div>`
  + `<div class="eventgrid">${up.map(eventCard).join('') || emptyMsg('No upcoming events in this category.')}</div>`
  + (past.length ? `<div class="sectionrow"><div><h2>Past events</h2><p class="muted">Attendance is tracked for these.</p></div></div><div class="eventgrid">${past.map(eventCard).join('')}</div>` : '');
}
function manageEvent(id) {
  const e = org.events.find(x => x.id === id); if (!e) return;
  const people = org.people.filter(p => p.isApproved).sort((a, b) => (e.hasRsvp(b.id) - e.hasRsvp(a.id)) || a.name.localeCompare(b.name));
  openModal(`<h2 id="modalTitle">${esc(e.title)}</h2><p class="muted">${fmtDate(e.date)} · ${esc(e.venue)} · ${e.rsvps.length} RSVPs · ${e.attended.length} attended</p>
  <div class="attlist">${people.map(p => `<div class="att"><div class="person">${avatar(p)}<div><b>${esc(p.name)}</b><div class="muted">${e.hasRsvp(p.id) ? 'RSVP\'d' : 'No RSVP'}</div></div></div><label><input type="checkbox" data-change="attend" data-event="${e.id}" data-person="${p.id}" ${e.wasPresent(p.id) ? 'checked' : ''}> Attended</label></div>`).join('')}</div>
  <div class="modalfoot"><button class="btn warn" data-act="delPost" data-arg="${e.id}">${ic('trash')}Delete event</button><button class="btn primary" data-act="close">Done</button></div>`, true);
}

/* =====================================================================
 *  RESOURCES   some for everyone, some for officers only
 * ===================================================================== */
const RESOURCES = [
  { id: 'r1', title: 'Organization Orientation Reviewer', category: 'Reviewers', description: 'Orientation guide and organization introduction.', file: 'orientation-reviewer.txt', audience: 'all' },
  { id: 'r2', title: 'Meeting Minutes Template', category: 'Meeting Minutes', description: 'Template for organization meeting documentation.', file: 'minutes-template.txt', audience: 'all' },
  { id: 'r3', title: 'Activity Participation Waiver', category: 'Waivers', description: 'Participation waiver reference form.', file: 'participation-waiver.txt', audience: 'all' },
  { id: 'r4', title: 'Announcement: December Fellowship', category: 'Announcements', description: 'Details and reminders for upcoming fellowship.', file: 'fellowship-announcement.txt', audience: 'all' },
  { id: 'r5', title: 'Officer Handbook', category: 'Officer Tools', description: 'Duties, procedures and approval guidelines for officers.', file: 'officer-handbook.txt', audience: 'officers' },
  { id: 'r6', title: 'Event Planning & Attendance Sheet', category: 'Officer Tools', description: 'Checklist for planning events and logging attendance.', file: 'event-attendance-sheet.txt', audience: 'officers' }
];
const resIcon = { Reviewers: 'book', 'Meeting Minutes': 'file', Waivers: 'lock', Announcements: 'bell', 'Officer Tools': 'shield' };
const resTone = { Reviewers: 'navy', 'Meeting Minutes': 'gold', Waivers: 'rose', Announcements: 'teal', 'Officer Tools': 'gold' };
const resTag = { Reviewers: 'c-navy', 'Meeting Minutes': 'c-gold', Waivers: 'c-rose', Announcements: 'c-teal', 'Officer Tools': 'c-gold' };
function visibleResources() {
  return RESOURCES.filter(r => r.audience === 'all' || U.can('resources.officer'))
    .filter(r => (resourceFilter === 'All' || r.category === resourceFilter) && `${r.title} ${r.description} ${r.category}`.toLowerCase().includes(resourceSearch.toLowerCase()));
}
function resourceGrid() {
  const list = visibleResources();
  return list.map(r => `<article class="resourcecard"><div class="chip-icon t-${resTone[r.category]}">${ic(resIcon[r.category])}</div><div class="rb"><span class="tag plain ${resTag[r.category]}" style="align-self:flex-start">${r.category}${r.audience === 'officers' ? ' · Officers only' : ''}</span><h3>${esc(r.title)}</h3><p class="p">${esc(r.description)}</p><button class="btn sm primary" data-act="download" data-arg="${r.id}">${ic('download', 'sm')}Download</button></div></article>`).join('') || emptyMsg('No matching resources.');
}
function resourcesView() {
  const off = U.can('resources.officer'), cats = ['All', 'Reviewers', 'Meeting Minutes', 'Waivers', 'Announcements', ...(off ? ['Officer Tools'] : [])];
  return banner({ kicker: 'Resources', title: 'Everything you need, in one place', text: 'Search and download reviewers, templates and forms.', icon: 'book',
    chips: `<span><b>${RESOURCES.filter(r => r.audience === 'all' || off).length}</b> resources</span>${off ? `<span>${ic('shield', 'sm')} Officer tools unlocked</span>` : ''}` })
  + `<div class="toolbar">${searchbox('resourceSearch', 'Search resources…', resourceSearch)}<span class="muted" id="rcount">${visibleResources().length} results</span></div><div class="eventfilters">${cats.map(c => `<button class="filterbtn ${resourceFilter === c ? 'active' : ''}" data-act="resFilter" data-arg="${c}">${c}</button>`).join('')}</div><div class="resourcegrid" id="rgrid">${resourceGrid()}</div>${off ? '' : `<div class="notice">${ic('lock')}<span><b>Officer tools</b> such as the handbook and attendance sheet are visible to officers only.</span></div>`}`;
}

/* =====================================================================
 *  PROFILE   what MY role can and cannot do
 * ===================================================================== */
function profile() {
  const t = org.participation(U.id), acc = org.accountOf(U.id), mine = new Set(U.permissions());   // [POLYMORPHISM]
  return banner({ kicker: 'My profile', title: esc(U.name), text: `Signed in as ${U.role === 'Member' ? 'a Member' : esc(U.position)}. Here is what your role allows.`, icon: 'user', chips: `<span><b>${mine.size}</b> permissions</span><span><b>${t.attended}</b> events attended</span>` })
  + `<div class="cols-7-5"><div class="panel"><h3>What I can do</h3><p class="sub">Permissions come from my class: ${esc(U.constructor.name)}.</p><div class="perms">${Object.entries(PERMISSION_LABELS).map(([k, l]) => `<div class="perm ${mine.has(k) ? 'on' : 'off'}">${ic(mine.has(k) ? 'check' : 'lock')}<span>${l}</span></div>`).join('')}</div></div>
  <div class="panel"><div class="profilehead">${avatar(U, 1)}<h3>${esc(U.name)}</h3><span class="tag plain ${U.role === 'Member' ? 'c-navy' : 'c-gold'}">${esc(U.role === 'Member' ? 'Member' : U.position)}</span></div><dl class="kv"><dt>Email</dt><dd>${esc(U.email)}</dd><dt>Student ID</dt><dd>${esc(U.studentId)}</dd><dt>Program</dt><dd>${esc(U.course)}</dd><dt>Year level</dt><dd>${esc(U.year)}</dd><dt>Member since</dt><dd>${fmtDate(U.joinedAt)}</dd><dt>Last login</dt><dd>${fmtStamp(acc && acc.lastLogin)}</dd></dl>${bar('Attendance', `${t.attended} of ${t.pastEvents}`, t.pastEvents ? t.attended / t.pastEvents * 100 : 0, 'teal')}</div></div>`;
}

/* =====================================================================
 *  OOP MAP   where each pillar lives in the source code
 * ===================================================================== */
function records() {
  const where = items => `<ul class="where">${items.map(([f, t]) => `<li>${ic('code')}<span><b>${f}</b> — ${t}</span></li>`).join('')}</ul>`;
  const pillars = [
    ['Encapsulation', 'lock', 'navy', '[ENCAPSULATION]', 'Data is hidden in private #fields and exposed only through getters and setters that validate every change.', [['models.js · Person', '#name / #email with validating setters'], ['models.js · Account', '#hash — the password is never readable, only verify()'], ['models.js · Organization', '#people, #accounts, #posts + private #authorize()']]],
    ['Inheritance', 'layers', 'gold', '[INHERITANCE]', 'Child classes reuse and extend a parent. Officer is a Member; a President is an Officer.', [['models.js · People', 'Entity → Person → Member → Officer → President'], ['models.js · Posts', 'Post → Announcement, Activity → Event'], ['models.js · Storage', 'Store → LocalStore, MemoryStore']]],
    ['Polymorphism', 'sparkle', 'rose', '[POLYMORPHISM]', 'One method name, many behaviours. The same call gives a Member or an Officer a different result.', [['models.js · Member/Officer', 'permissions(), navItems(), quickActions()'], ['models.js · Post family', 'kind() and icon() per post type'], ['app.js · updateChrome()', 'U.navItems() builds a different menu per role']]],
    ['Abstraction', 'shield', 'teal', '[ABSTRACTION]', 'Abstract classes define WHAT must exist; facades hide HOW it works behind simple methods.', [['models.js · Entity, Post, Store', 'abstract — new Entity() throws an error'], ['models.js · Organization', 'approveMember(), rsvp() hide all the rules'], ['models.js · AuthService', 'signIn() / signUp() hide hashing and roster checks']]]
  ];
  const tree = `Entity            (abstract)
├─ Person
│  └─ Member
│     └─ Officer
│        └─ President
├─ Account
└─ Post           (abstract)
   ├─ Announcement
   └─ Activity
      └─ Event

Store             (abstract)
├─ LocalStore
└─ MemoryStore

Organization  ◆── people, accounts, posts
AuthService   ┄┄> Organization, Store`;
  const rel = [['Inheritance', 'is-a', 'Officer <b>is a</b> Member; Event <b>is an</b> Activity.'], ['Composition', 'owns', 'Organization <b>owns</b> its people, accounts and posts.'], ['Association', 'uses', 'Account → Member (memberId); Event ↔ Member (RSVPs & attendance); Post → Officer (author).'], ['Dependency', 'needs', 'AuthService <b>depends on</b> Organization and Store.'], ['Encapsulation', 'hides', 'Event keeps its RSVP list <b>private</b>; callers use rsvp() and cancelRsvp().'], ['Polymorphism', 'varies', 'Store.write() saves to the browser or to memory, depending on the subclass in use.']];
  const checks = ['Classes, objects, attributes and methods', 'Constructors that call super()', 'Access modifiers: #private, public, static', 'All four pillars, tagged in the code', 'Role-based features for Members and Officers', 'Meaningful relationships between classes', 'User-friendly, responsive interface', 'Roster-based accounts with officer approval'];
  return banner({ kicker: 'Source code guide', title: 'The four pillars of OOP', text: 'Search the tags below in <b>models.js</b> to see each pillar in the real source code.', icon: 'layers', chips: '<span><b>models.js</b> OOP classes</span><span><b>app.js</b> interface</span>' })
  + `<div class="cols-2">${pillars.map(([n, i, t, tag, d, w]) => `<div class="panel pillar t-${t}"><div class="chip-icon">${ic(i)}</div><h3>${n}</h3><span class="tagline">Ctrl+F “${tag}”</span><p>${d}</p>${where(w)}</div>`).join('')}</div>`
  + `<div class="sectionrow"><div><h2>Class design</h2><p class="muted">Hierarchy and how the classes relate.</p></div></div><div class="cols-2"><div class="panel"><h3>Class hierarchy</h3><p class="sub">Indentation shows inheritance.</p><pre class="tree">${esc(tree)}</pre></div><div class="panel"><h3>Relationships</h3><p class="sub">How objects work together.</p><div class="rel">${rel.map(([a, b, c]) => `<div><span class="tag c-navy plain">${a}</span><span>${c}</span></div>`).join('')}</div></div></div>`
  + `<div class="panel" style="margin-top:16px"><h3>Requirement checklist</h3><p class="sub">What this system demonstrates.</p><ul class="checklist">${checks.map(c => `<li>${ic('check')}${c}</li>`).join('')}</ul></div>`;
}

/* =====================================================================
 *  MODALS & FORMS
 * ===================================================================== */
function openModal(html, wide) { $('#modalbody').innerHTML = html; $('.modalbox').classList.toggle('wide', !!wide); $('#modal').classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); }
function field(f) {
  const v = f.value ?? '';
  if (f.type === 'select') return `<label>${f.label}<select name="${f.name}">${f.options.map(o => { const val = o.v ?? o; return `<option value="${esc(val)}"${val === v ? ' selected' : ''}>${esc(o.l ?? o)}</option>`; }).join('')}</select></label>`;
  if (f.type === 'textarea') return `<label>${f.label}<textarea name="${f.name}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea></label>`;
  return `<label>${f.label}<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${f.required ? 'required' : ''} placeholder="${esc(f.placeholder || '')}"></label>`;
}
function formModal({ title, fields, submit = 'Save', onSubmit }) {
  openModal(`<h2 id="modalTitle">${title}</h2><form class="form" id="mform" novalidate>${fields.map(f => Array.isArray(f) ? `<div class="formrow">${f.map(field).join('')}</div>` : field(f)).join('')}<div class="error" id="mferr"></div><button class="btn primary" type="submit">${submit}</button></form>`);
  const first = $('#mform input,#mform select'); if (first) first.focus();
  $('#mform').onsubmit = e => {
    e.preventDefault();
    try { onSubmit(Object.fromEntries(new FormData(e.target))); closeModal(); refresh(); }
    catch (err) { if (err instanceof ValidationError || err instanceof PermissionError) $('#mferr').textContent = err.message; else throw err; }
  };
}
const memberFields = (m = {}) => [
  { name: 'name', label: 'Full name', required: true, value: m.name },
  { name: 'email', label: 'University email', type: 'email', required: true, value: m.email },
  [{ name: 'studentId', label: 'Student ID', required: true, value: m.studentId, placeholder: '2026-0000' }, { name: 'year', label: 'Year level', type: 'select', options: YEAR_LEVELS, value: m.year }],
  [{ name: 'course', label: 'Program / Course', required: true, value: m.course }, { name: 'status', label: 'Status', type: 'select', options: STATUSES, value: m.status || 'Active' }]
];

/* =====================================================================
 *  ACTIONS  (button clicks → model methods)   data-act="name"
 * ===================================================================== */
const ACT = {
  goto: v => setView(v),
  close: closeModal,
  theme: toggleTheme,
  logout: () => leavePortal(),
  reset: () => { if (confirm('Reset all demo data and log out?')) { org.reset(); leavePortal(); toast('Demo data reset'); } },

  addMember: () => formModal({ title: 'Add member to roster', submit: 'Add member', fields: memberFields(), onSubmit: d => { org.addMember(U, d); toast('Member added. They can now sign up with their Student ID and email.'); } }),
  editMember: id => { const m = org.findPerson(id); if (m) formModal({ title: 'Edit member', fields: memberFields(m), onSubmit: d => { org.updateMember(U, id, d); toast('Member updated'); } }); },
  removeMember: id => { const m = org.findPerson(id); if (m && confirm(`Remove ${m.name} from the organization?`)) run(() => org.removeMember(U, id), 'Member removed'); },
  approve: id => run(() => org.approveMember(U, id), 'Member accepted. They can now log in.'),
  decline: id => { if (confirm('Decline this membership request?')) run(() => org.declineMember(U, id), 'Request declined'); },

  assignOfficer: pos => {
    const cands = org.people.filter(p => p.isApproved && !(p instanceof Officer));
    if (!cands.length) { toast('No active members available to assign.'); return; }
    formModal({ title: 'Assign officer', submit: 'Assign', fields: [
      { name: 'id', label: 'Member', type: 'select', options: cands.map(c => ({ v: c.id, l: `${c.name} · ${c.course}` })) },
      { name: 'position', label: 'Position', type: 'select', options: POSITIONS.filter(p => !org.officers.some(o => o.position === p)), value: pos }],
      onSubmit: d => { org.assignOfficer(U, d.id, d.position); toast('Officer assigned'); } });
  },
  revokeOfficer: id => { const o = org.findPerson(id); if (o && confirm(`Revoke ${o.name}'s officer position?`)) run(() => org.revokeOfficer(U, id), 'Position revoked'); },

  newAnnouncement: () => formModal({ title: 'Post announcement', submit: 'Post', fields: [
    { name: 'title', label: 'Title', required: true }, { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES },
    { name: 'body', label: 'Message', type: 'textarea', required: true }],
    onSubmit: d => { org.postAnnouncement(U, d); toast('Announcement posted'); } }),
  newEvent: () => formModal({ title: 'Create event', submit: 'Create event', fields: [
    { name: 'title', label: 'Title', required: true }, [{ name: 'date', label: 'Date', type: 'date', required: true, value: isoPlus(7) }, { name: 'venue', label: 'Venue', required: true }],
    { name: 'category', label: 'Category', type: 'select', options: ['Workshops', 'General Assemblies', 'Competitions'] }, { name: 'body', label: 'Description', type: 'textarea' }],
    onSubmit: d => { org.createEvent(U, d); toast('Event created'); } }),
  newActivity: () => formModal({ title: 'Plan activity', submit: 'Add activity', fields: [
    { name: 'title', label: 'Title', required: true }, [{ name: 'date', label: 'Date', type: 'date', required: true, value: isoPlus(7) }, { name: 'venue', label: 'Venue', required: true }],
    { name: 'status', label: 'Status', type: 'select', options: ['Planned', 'Ongoing', 'Completed'] }, { name: 'body', label: 'Description', type: 'textarea' }],
    onSubmit: d => { org.addActivity(U, d); toast('Activity added'); } }),
  delPost: id => { if (confirm('Delete this item?')) { closeModal(); run(() => org.deletePost(U, id), 'Deleted'); } },

  rsvp: id => run(() => org.rsvp(U, id, true), 'RSVP confirmed!'),
  cancelRsvp: id => run(() => org.rsvp(U, id, false), 'RSVP cancelled'),
  manageEvent: id => manageEvent(id),
  evFilter: c => { eventFilter = c; render(); },
  resFilter: c => { resourceFilter = c; render(); },
  download: id => {
    const r = RESOURCES.find(x => x.id === id); if (!r) return;
    const blob = new Blob([`The Scociety - LSPU SPCC\n${r.title}\n\n${r.description}\n\nDemo resource preview. Replace this content with the organization's approved file.`], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = r.file; a.click(); URL.revokeObjectURL(a.href); toast('Download started');
  }
};
const CHG = {
  actStatus: el => run(() => org.setActivityStatus(U, el.dataset.id, el.value), 'Status updated'),
  attend: el => { try { org.setAttendance(U, el.dataset.event, el.dataset.person, el.checked); refresh(); const keep = $('.modalbox').scrollTop; manageEvent(el.dataset.event); $('.modalbox').scrollTop = keep; } catch (err) { if (err instanceof ValidationError || err instanceof PermissionError) toast(err.message); else throw err; } }
};

function bindViewInputs() {
  const q = $('#mq'); if (q) {
    const upd = () => { $('#mtable').innerHTML = memberTable(); };
    q.oninput = () => { MF.q = q.value; upd(); };
    [['mstatus', 'status'], ['mcourse', 'course'], ['myear', 'year'], ['msort', 'sort']].forEach(([id, k]) => { $('#' + id).onchange = e => { MF[k] = e.target.value; upd(); }; });
  }
  const rs = $('#resourceSearch'); if (rs) rs.oninput = () => { resourceSearch = rs.value; $('#rgrid').innerHTML = resourceGrid(); $('#rcount').textContent = `${visibleResources().length} results`; };
}

/* ------------------------------ global events ------------------------------ */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && ACT[el.dataset.act]) { e.preventDefault(); ACT[el.dataset.act](el.dataset.arg || ''); return; }
  if (e.target.id === 'modal') closeModal();
});
document.addEventListener('change', e => { const el = e.target.closest('[data-change]'); if (el && CHG[el.dataset.change]) CHG[el.dataset.change](el); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
$('#close').onclick = closeModal;
$('#themeToggle').onclick = toggleTheme; $('#landingTheme').onclick = toggleTheme;
$('#logoutBtn').onclick = ACT.logout; $('#reset').onclick = ACT.reset;
$('#profileBtn').onclick = () => setView('profile');
$('#contactForm').onsubmit = async e => {
  e.preventDefault(); const b = $('#contactSubmit'); b.disabled = true; b.textContent = 'Sending…';
  await new Promise(r => setTimeout(r, 650));
  e.target.reset(); if (U) { e.target.elements.name.value = U.name; e.target.elements.email.value = U.email; }
  b.disabled = false; b.innerHTML = ic('send') + 'Send feedback'; toast('Thank you. Your feedback was recorded in this demo.');
};

/* ------------------------------ boot ------------------------------ */
initTheme(); initLanding();
U = auth.current;                                 // restore session if one exists
if (U) enterPortal();
