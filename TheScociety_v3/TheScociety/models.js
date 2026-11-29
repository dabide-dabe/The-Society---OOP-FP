/* =====================================================================
 *  THE SCOCIETY · LSPU SPCC — OOP MODEL LAYER  (models.js)
 *  ---------------------------------------------------------------------
 *  HOW TO FIND THE FOUR PILLARS: press Ctrl+F and search these tags.
 *
 *   [ABSTRACTION]   Entity, Post, Store are ABSTRACT classes (cannot be
 *                   instantiated, they force subclasses to implement
 *                   methods). Organization and AuthService are facades that
 *                   hide complex rules behind simple methods.
 *   [ENCAPSULATION] Data is hidden in #private fields and only reachable
 *                   through getters / setters that validate the value.
 *   [INHERITANCE]   Entity > Person > Member > Officer > President
 *                   Entity > Post > Announcement
 *                   Entity > Post > Activity > Event
 *                   Store  > LocalStore / MemoryStore
 *   [POLYMORPHISM]  The same method name behaves differently per class:
 *                   permissions(), navItems(), quickActions(), describe(),
 *                   kind(), icon(), write()/read().
 *   [RELATIONSHIP]  Composition, association and dependency between classes.
 *   [CONSTRUCTOR]   Constructors that set attributes and call super().
 *   [ACCESS]        Access modifiers: #private, public, static.
 * ===================================================================== */
'use strict';

/* ------------------------------ helpers ------------------------------ */
const uid = () => (globalThis.crypto && crypto.randomUUID)
  ? crypto.randomUUID()
  : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoToday = () => isoOf(new Date());
const isoPlus = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoOf(d); };

const YEAR_LEVELS = Object.freeze(['1st Year', '2nd Year', '3rd Year', '4th Year']);
const STATUSES = Object.freeze(['Active', 'Pending']);
const PRIORITIES = Object.freeze(['Normal', 'Important', 'Urgent']);
const POSITIONS = Object.freeze(['President', 'Vice President', 'Secretary', 'Treasurer', 'Auditor', 'Public Relations Officer']);

/** Every permission in the system and its plain-language meaning. */
const PERMISSION_LABELS = Object.freeze({
  'announcements.view': 'Read announcements',
  'officers.view': 'See the officer list',
  'activities.view': 'See organization activities',
  'events.view': 'Browse events and RSVP',
  'resources.view': 'Download member resources',
  'profile.view': 'See own profile and participation',
  'members.view': 'Open the member directory, filter and search',
  'members.manage': 'Add, edit and remove members',
  'members.approve': 'Accept or decline membership requests',
  'members.track': 'Track member participation and attendance',
  'announcements.post': 'Post and delete announcements',
  'events.manage': 'Create events and record attendance',
  'activities.manage': 'Plan and update activities',
  'resources.officer': 'Open officer-only resources',
  'officers.assign': 'Assign or revoke officer positions (President only)'
});

/* Custom error types.  [INHERITANCE] they extend the built-in Error class. */
class PermissionError extends Error { constructor(m) { super(m); this.name = 'PermissionError'; } }
class ValidationError extends Error { constructor(m, code = '') { super(m); this.name = 'ValidationError'; this.code = code; } }

/* =====================================================================
 *  1.  PEOPLE   Entity > Person > Member > Officer > President
 * ===================================================================== */

/** [ABSTRACTION] Abstract base class. `new Entity()` throws, so only
 *  concrete subclasses (Person, Post, Account ...) can ever be created.
 *  [ENCAPSULATION] #id and #createdAt are private and read-only. */
class Entity {
  #id;          // [ACCESS] private field
  #createdAt;   // [ACCESS] private field

  // [CONSTRUCTOR]
  constructor(id = null, createdAt = null) {
    if (new.target === Entity) throw new TypeError('Entity is abstract and cannot be instantiated.');
    this.#id = id || uid();
    this.#createdAt = createdAt || new Date().toISOString();
  }
  get id() { return this.#id; }                 // getter only → read-only
  get createdAt() { return this.#createdAt; }

  /** [ABSTRACTION] abstract method: every subclass MUST override it. */
  describe() { throw new Error(`${this.constructor.name} must implement describe()`); }

  toJSON() { return { id: this.#id, createdAt: this.#createdAt }; }
}

/** [INHERITANCE] Person extends Entity.
 *  [ENCAPSULATION] #name / #email are validated by their setters. */
class Person extends Entity {
  #name;
  #email;

  constructor(d) {                    // [CONSTRUCTOR] calls super()
    super(d.id, d.createdAt);
    this.name = d.name;               // runs the validating setter
    this.email = d.email;
  }
  get name() { return this.#name; }
  set name(v) {
    v = String(v || '').trim();
    if (v.length < 2) throw new ValidationError('Please enter a full name.');
    this.#name = v;
  }
  get email() { return this.#email; }
  set email(v) {
    v = String(v || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw new ValidationError('Please enter a valid email address.');
    this.#email = v;
  }
  get firstName() { return this.#name.split(/\s+/)[0]; }
  get initials() { return this.#name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase(); }

  describe() { return `${this.#name} <${this.#email}>`; }       // implements the abstract method
  toJSON() { return { ...super.toJSON(), name: this.#name, email: this.#email }; }
}

/** [INHERITANCE] Member extends Person.  The default (least-privileged) user. */
class Member extends Person {
  #status;
  static PERMISSIONS = Object.freeze([
    'announcements.view', 'officers.view', 'activities.view', 'events.view', 'resources.view', 'profile.view'
  ]);

  constructor(d) {                    // [CONSTRUCTOR]
    super(d);
    this.studentId = d.studentId || '';
    this.course = d.course || '';
    this.year = d.year || YEAR_LEVELS[0];
    this.joinedAt = d.joinedAt || isoToday();
    this.status = d.status || 'Active';
  }
  get status() { return this.#status; }
  set status(v) {                      // [ENCAPSULATION] only valid statuses accepted
    if (!STATUSES.includes(v)) throw new ValidationError('Status must be Active or Pending.');
    this.#status = v;
  }
  get isApproved() { return this.#status === 'Active'; }
  get role() { return 'Member'; }

  /* ----- [POLYMORPHISM] these methods are OVERRIDDEN in Officer/President ----- */
  permissions() { return [...Member.PERMISSIONS]; }
  can(permission) { return this.permissions().includes(permission); }
  navItems() {
    return [
      { view: 'dashboard', label: 'Home', icon: 'grid' },
      { view: 'announcements', label: 'Announcements', icon: 'bell' },
      { view: 'officers', label: 'Officers', icon: 'award' },
      { view: 'activities', label: 'Activities', icon: 'sparkle' },
      { view: 'events', label: 'Events', icon: 'calendar' },
      { view: 'resources', label: 'Resources', icon: 'book' },
      { view: 'profile', label: 'My Profile', icon: 'user' },
      { view: 'records', label: 'OOP Map', icon: 'layers' }
    ];
  }
  quickActions() {
    return [
      { label: 'Read announcements', hint: 'Latest news from your officers', icon: 'bell', act: 'goto', arg: 'announcements' },
      { label: 'Join an event', hint: 'RSVP to upcoming gatherings', icon: 'calendar', act: 'goto', arg: 'events' },
      { label: 'Meet your officers', hint: 'Who is serving this term', icon: 'award', act: 'goto', arg: 'officers' },
      { label: 'Get resources', hint: 'Reviewers, templates, forms', icon: 'book', act: 'goto', arg: 'resources' }
    ];
  }
  describe() { return `${super.describe()} · ${this.course} · ${this.year}`; }

  toJSON() {
    return { ...super.toJSON(), type: 'member', studentId: this.studentId, course: this.course,
             year: this.year, joinedAt: this.joinedAt, status: this.#status };
  }

  /** [ABSTRACTION] Factory that hides which subclass is created from stored data. */
  static fromJSON(d) {
    const Cls = { member: Member, officer: Officer, president: President }[d.type] || Member;
    return new Cls(d);
  }
  /** Turn a member into an officer (keeps same id so every relationship stays valid). */
  static promote(member, position) {
    const Cls = position === 'President' ? President : Officer;
    return new Cls({ ...member.toJSON(), position });
  }
  /** Turn an officer back into a plain member. */
  static demote(officer) { return new Member({ ...officer.toJSON() }); }
}

/** [INHERITANCE] Officer extends Member → gets everything Member has, plus management powers.
 *  [POLYMORPHISM] overrides role, permissions(), navItems(), quickActions(), describe(). */
class Officer extends Member {
  constructor(d) {                    // [CONSTRUCTOR]
    super(d);
    this.position = d.position || 'Officer';
  }
  get role() { return 'Officer'; }
  permissions() {                     // [POLYMORPHISM] same name, wider result
    return [...super.permissions(),
      'members.view', 'members.manage', 'members.approve', 'members.track',
      'announcements.post', 'events.manage', 'activities.manage', 'resources.officer'];
  }
  navItems() {                        // [POLYMORPHISM] officers get a Members page
    const items = super.navItems();
    items.splice(2, 0, { view: 'members', label: 'Members', icon: 'users' });
    return items;
  }
  quickActions() {
    return [
      { label: 'Post announcement', hint: 'Inform all members', icon: 'bell', act: 'newAnnouncement' },
      { label: 'Create event', hint: 'Open registration', icon: 'calendar', act: 'newEvent' },
      { label: 'Review requests', hint: 'Accept new members', icon: 'check', act: 'goto', arg: 'members' },
      { label: 'Add member', hint: 'Register to the roster', icon: 'users', act: 'addMember' }
    ];
  }
  describe() { return `${this.position}: ${super.describe()}`; }
  toJSON() { return { ...super.toJSON(), type: 'officer', position: this.position }; }
}

/** [INHERITANCE] President extends Officer (3 levels below Entity).
 *  Only the President may assign / revoke other officers. */
class President extends Officer {
  constructor(d) { super({ ...d, position: 'President' }); }
  get role() { return 'President'; }
  permissions() { return [...super.permissions(), 'officers.assign']; }   // [POLYMORPHISM]
  toJSON() { return { ...super.toJSON(), type: 'president' }; }
}

/* =====================================================================
 *  2.  ACCOUNT   (stores a hashed password – never the plain text)
 * ===================================================================== */
class Account extends Entity {
  #hash;                              // [ENCAPSULATION] password hash is private
  constructor(d) {                    // [CONSTRUCTOR]
    super(d.id, d.createdAt);
    this.memberId = d.memberId;       // [RELATIONSHIP] association: Account → Member (1 to 1)
    this.lastLogin = d.lastLogin || null;
    this.#hash = d.hash || Account.hash(d.password);
  }
  /** Demo-only hash (FNV-1a). A real system would use bcrypt/argon2 on a server. */
  static hash(pw) {
    let h = 0x811c9dc5;
    for (const ch of 'scociety:' + String(pw)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16);
  }
  verify(pw) { return this.#hash === Account.hash(pw); }     // password is checked, never exposed
  touch() { this.lastLogin = new Date().toISOString(); }
  describe() { return `Account of member ${this.memberId}`; }
  toJSON() { return { ...super.toJSON(), memberId: this.memberId, lastLogin: this.lastLogin, hash: this.#hash }; }
}

/* =====================================================================
 *  3.  POSTS   Entity > Post > Announcement | Activity > Event
 * ===================================================================== */

/** [ABSTRACTION] Post is abstract: you can only create Announcement, Activity or Event. */
class Post extends Entity {
  #title;
  constructor(d) {                    // [CONSTRUCTOR]
    super(d.id, d.createdAt);
    if (new.target === Post) throw new TypeError('Post is abstract and cannot be instantiated.');
    this.title = d.title;
    this.body = d.body || '';
    this.authorId = d.authorId || null;   // [RELATIONSHIP] association: Post → Officer (author)
    this.date = d.date || isoToday();
  }
  get title() { return this.#title; }
  set title(v) {                      // [ENCAPSULATION]
    v = String(v || '').trim();
    if (!v) throw new ValidationError('A title is required.');
    this.#title = v;
  }
  /** [ABSTRACTION] abstract methods – each subclass answers differently ([POLYMORPHISM]). */
  kind() { throw new Error('Post subclasses must implement kind()'); }
  icon() { return 'sparkle'; }
  describe() { return `${this.kind()}: ${this.#title}`; }
  get sortDate() { return this.date; }
  toJSON() { return { ...super.toJSON(), title: this.#title, body: this.body, authorId: this.authorId, date: this.date }; }
}

class Announcement extends Post {     // [INHERITANCE]
  #priority = 'Normal';
  constructor(d) { super(d); this.priority = d.priority || 'Normal'; }
  get priority() { return this.#priority; }
  set priority(v) {
    if (!PRIORITIES.includes(v)) throw new ValidationError('Invalid priority.');
    this.#priority = v;
  }
  kind() { return 'Announcement'; }   // [POLYMORPHISM]
  icon() { return 'bell'; }
  get sortDate() { return this.createdAt.slice(0, 10); }
  toJSON() { return { ...super.toJSON(), type: 'announcement', priority: this.#priority }; }
}

class Activity extends Post {         // [INHERITANCE]
  constructor(d) {
    super(d);
    this.venue = d.venue || 'TBA';
    this.status = d.status || 'Planned';
  }
  kind() { return 'Activity'; }       // [POLYMORPHISM]
  icon() { return 'sparkle'; }
  isPast() { return this.date < isoToday(); }
  toJSON() { return { ...super.toJSON(), type: 'activity', venue: this.venue, status: this.status }; }
}

/** Event extends Activity (Entity > Post > Activity > Event) and adds RSVP + attendance tracking. */
class Event extends Activity {
  #rsvps = [];                        // [ENCAPSULATION] who registered (member ids)
  #attended = [];                     // [ENCAPSULATION] who actually came
  constructor(d) {
    super(d);
    this.category = d.category || 'General Assemblies';
    this.#rsvps = [...(d.rsvps || [])];
    this.#attended = [...(d.attended || [])];
  }
  get rsvps() { return [...this.#rsvps]; }           // copies, so outside code can't mutate
  get attended() { return [...this.#attended]; }
  hasRsvp(id) { return this.#rsvps.includes(id); }
  wasPresent(id) { return this.#attended.includes(id); }
  rsvp(id) { if (!this.hasRsvp(id)) this.#rsvps.push(id); }
  cancelRsvp(id) { this.#rsvps = this.#rsvps.filter(x => x !== id); this.#attended = this.#attended.filter(x => x !== id); }
  markAttendance(id, present) {
    this.#attended = this.#attended.filter(x => x !== id);
    if (present) { this.#attended.push(id); this.rsvp(id); }
  }
  kind() { return 'Event'; }          // [POLYMORPHISM] overrides Activity.kind()
  icon() { return 'calendar'; }
  describe() { return `${super.describe()} (${this.#rsvps.length} RSVPs)`; }
  toJSON() { return { ...super.toJSON(), type: 'event', category: this.category, rsvps: this.#rsvps, attended: this.#attended }; }
}

/** Factory: stored JSON → the right Post subclass. */
Post.fromJSON = d => new ({ announcement: Announcement, activity: Activity, event: Event }[d.type] || Activity)(d);

/* =====================================================================
 *  4.  STORAGE   Store (abstract) > LocalStore | MemoryStore
 * ===================================================================== */
/** [ABSTRACTION] Defines WHAT a store must do, not HOW. */
class Store {
  constructor() { if (new.target === Store) throw new TypeError('Store is abstract.'); }
  read(key) { throw new Error('read() not implemented'); }
  write(key, value) { throw new Error('write() not implemented'); }
  remove(key) { throw new Error('remove() not implemented'); }
  /** Picks the best store available in this browser. */
  static create() {
    try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return new LocalStore(); }
    catch { return new MemoryStore(); }
  }
}
class LocalStore extends Store {      // [INHERITANCE] + [POLYMORPHISM] same API, saves in the browser
  read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  write(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  remove(k) { localStorage.removeItem(k); }
}
class MemoryStore extends Store {     // [INHERITANCE] + [POLYMORPHISM] same API, saves in memory only
  #m = new Map();
  read(k) { return this.#m.has(k) ? JSON.parse(this.#m.get(k)) : null; }
  write(k, v) { this.#m.set(k, JSON.stringify(v)); }
  remove(k) { this.#m.delete(k); }
}

/* =====================================================================
 *  5.  ORGANIZATION   – the aggregate that owns everything
 *  [ABSTRACTION] callers use simple methods (approveMember, rsvp...) and
 *  never touch the hidden lists or the permission rules inside.
 *  [RELATIONSHIP] COMPOSITION: Organization "has" people, accounts, posts.
 * ===================================================================== */
const DATA_KEY = 'scociety_v3_data';
const SESSION_KEY = 'scociety_v3_session';

class Organization {
  #people = [];                       // [ENCAPSULATION] private collections
  #accounts = [];
  #posts = [];
  #store;

  constructor(store) {                // [CONSTRUCTOR] dependency injection of a Store
    this.#store = store;
    const saved = store.read(DATA_KEY);
    saved ? this.#hydrate(saved) : this.#seed();
  }

  /* ---------- read-only views (copies, not the real arrays) ---------- */
  get people() { return [...this.#people]; }
  get officers() { return this.#people.filter(p => p instanceof Officer); }            // instanceof uses inheritance
  get pendingRequests() { return this.#people.filter(p => !p.isApproved); }
  get announcements() { return this.#posts.filter(p => p instanceof Announcement); }
  get activities() { return this.#posts.filter(p => p instanceof Activity && !(p instanceof Event)); }
  get events() { return this.#posts.filter(p => p instanceof Event); }
  get feed() { return [...this.#posts]; }
  findPerson(id) { return this.#people.find(p => p.id === id) || null; }
  accountOf(memberId) { return this.#accounts.find(a => a.memberId === memberId) || null; }
  #match(identity) {
    const q = String(identity || '').trim().toLowerCase();
    return this.#people.find(p => p.email === q || p.studentId.toLowerCase() === q) || null;
  }

  /** Participation tracking for one person. */
  participation(personId) {
    const ev = this.events, past = ev.filter(e => e.isPast());
    return {
      rsvps: ev.filter(e => e.hasRsvp(personId)).length,
      attended: ev.filter(e => e.wasPresent(personId)).length,
      pastEvents: past.length
    };
  }

  /* ---------- private guard used by every protected action ---------- */
  #authorize(actor, permission) {     // [ENCAPSULATION] + [ABSTRACTION]
    if (!actor || !actor.can(permission)) {
      throw new PermissionError(`Your role (${actor ? actor.role : 'guest'}) is not allowed to do this.`);
    }
  }
  #commit() { this.#store.write(DATA_KEY, this.#serialize()); }
  #event(id) {
    const e = this.events.find(x => x.id === id);
    if (!e) throw new ValidationError('Event not found.');
    return e;
  }
  #ensureUnique(d, ignoreId = null) {
    const clash = this.#people.find(p => p.id !== ignoreId &&
      (p.email === String(d.email).trim().toLowerCase() || (d.studentId && p.studentId.toLowerCase() === String(d.studentId).trim().toLowerCase())));
    if (clash) throw new ValidationError('That email or student ID is already on the roster.');
  }

  /* ---------- self-service: sign up & log in (no actor needed) ---------- */
  /** Only people on the roster (or who ask to be added) can hold an account. */
  selfRegister(d) {
    if (String(d.password || '').length < 8) throw new ValidationError('Password must be at least 8 characters.');
    const byId = this.#match(d.studentId), byMail = this.#match(d.email);
    const found = byId || byMail;
    let person, outcome;
    if (found) {
      if (byId && byMail && byId !== byMail || String(found.email) !== String(d.email).trim().toLowerCase() ||
          found.studentId.toLowerCase() !== String(d.studentId).trim().toLowerCase()) {
        throw new ValidationError('Student ID and email do not match our member roster.');
      }
      if (this.accountOf(found.id)) throw new ValidationError('An account already exists for this member. Please log in.');
      person = found;
      outcome = found.isApproved ? 'active' : 'pending';
    } else {
      person = new Member({ name: d.name, email: d.email, studentId: d.studentId, course: d.course, year: d.year, status: 'Pending' });
      this.#people.push(person);
      outcome = 'requested';          // an officer must accept this person first
    }
    this.#accounts.push(new Account({ memberId: person.id, password: d.password }));
    if (outcome === 'active') this.accountOf(person.id).touch();
    this.#commit();
    return { outcome, person };
  }
  authenticate(identity, password) {
    const person = this.#match(identity), acc = person && this.accountOf(person.id);
    if (!acc || !acc.verify(password)) throw new ValidationError('Login failed. Check your email / student ID and password.');
    if (!person.isApproved) throw new ValidationError('Your membership request is still waiting for officer approval.', 'PENDING');
    acc.touch(); this.#commit();
    return person;
  }

  /* ---------- member management (officers) ---------- */
  addMember(actor, d) {
    this.#authorize(actor, 'members.manage');
    this.#ensureUnique(d);
    const m = new Member({ ...d, status: d.status || 'Active' });
    this.#people.push(m); this.#commit(); return m;
  }
  updateMember(actor, id, d) {
    this.#authorize(actor, 'members.manage');
    const m = this.findPerson(id); if (!m) throw new ValidationError('Member not found.');
    this.#ensureUnique(d, id);
    m.name = d.name; m.email = d.email; m.studentId = d.studentId || ''; m.course = d.course; m.year = d.year; m.status = d.status;
    this.#commit(); return m;
  }
  removeMember(actor, id) {
    this.#authorize(actor, 'members.manage');
    const m = this.findPerson(id); if (!m) return;
    if (m.id === actor.id) throw new ValidationError('You cannot remove yourself.');
    if (m instanceof President) throw new ValidationError('The President cannot be removed.');
    this.#people = this.#people.filter(p => p.id !== id);
    this.#accounts = this.#accounts.filter(a => a.memberId !== id);
    this.events.forEach(e => e.cancelRsvp(id));
    this.#commit();
  }
  approveMember(actor, id) {
    this.#authorize(actor, 'members.approve');
    const m = this.findPerson(id); if (!m) throw new ValidationError('Request not found.');
    m.status = 'Active'; this.#commit();
  }
  declineMember(actor, id) {
    this.#authorize(actor, 'members.approve');
    const m = this.findPerson(id);
    if (m && m.isApproved) throw new ValidationError('This member is already active.');
    this.#people = this.#people.filter(p => p.id !== id);
    this.#accounts = this.#accounts.filter(a => a.memberId !== id);
    this.#commit();
  }

  /* ---------- officer assignment (President only) ---------- */
  assignOfficer(actor, id, position) {
    this.#authorize(actor, 'officers.assign');
    const m = this.findPerson(id);
    if (!m || !m.isApproved) throw new ValidationError('Choose an active member.');
    if (!position) throw new ValidationError('Choose a position.');
    if (position === 'President' && this.officers.some(o => o instanceof President && o.id !== id)) {
      throw new ValidationError('There is already a President. Revoke that position first.');
    }
    const i = this.#people.indexOf(m);
    this.#people[i] = Member.promote(m, position);       // polymorphic replacement, same id
    this.#commit();
  }
  revokeOfficer(actor, id) {
    this.#authorize(actor, 'officers.assign');
    const o = this.findPerson(id);
    if (!(o instanceof Officer)) return;
    if (o.id === actor.id) throw new ValidationError('You cannot revoke your own position.');
    this.#people[this.#people.indexOf(o)] = Member.demote(o);
    this.#commit();
  }

  /* ---------- posts ---------- */
  postAnnouncement(actor, d) {
    this.#authorize(actor, 'announcements.post');
    const a = new Announcement({ ...d, authorId: actor.id });
    this.#posts.push(a); this.#commit(); return a;
  }
  createEvent(actor, d) {
    this.#authorize(actor, 'events.manage');
    const e = new Event({ ...d, authorId: actor.id });
    this.#posts.push(e); this.#commit(); return e;
  }
  addActivity(actor, d) {
    this.#authorize(actor, 'activities.manage');
    const a = new Activity({ ...d, authorId: actor.id });
    this.#posts.push(a); this.#commit(); return a;
  }
  setActivityStatus(actor, id, status) {
    this.#authorize(actor, 'activities.manage');
    const a = this.#posts.find(p => p.id === id);
    if (a) { a.status = status; this.#commit(); }
  }
  deletePost(actor, id) {
    const p = this.#posts.find(x => x.id === id); if (!p) return;
    this.#authorize(actor, p instanceof Announcement ? 'announcements.post'
                         : p instanceof Event ? 'events.manage' : 'activities.manage');
    this.#posts = this.#posts.filter(x => x.id !== id); this.#commit();
  }

  /* ---------- events (everyone may RSVP, officers record attendance) ---------- */
  rsvp(actor, eventId, going = true) {
    this.#authorize(actor, 'events.view');
    const e = this.#event(eventId);
    if (e.isPast()) throw new ValidationError('This event has already happened.');
    going ? e.rsvp(actor.id) : e.cancelRsvp(actor.id);
    this.#commit();
  }
  setAttendance(actor, eventId, personId, present) {
    this.#authorize(actor, 'events.manage');
    this.#event(eventId).markAttendance(personId, present);
    this.#commit();
  }

  /* ---------- persistence ---------- */
  #serialize() {
    return { people: this.#people, accounts: this.#accounts, posts: this.#posts };   // toJSON() runs on each item
  }
  #hydrate(d) {
    this.#people = (d.people || []).map(Member.fromJSON);
    this.#accounts = (d.accounts || []).map(a => new Account(a));
    this.#posts = (d.posts || []).map(Post.fromJSON);
  }
  reset() { this.#store.remove(DATA_KEY); this.#store.remove(SESSION_KEY); this.#people = []; this.#accounts = []; this.#posts = []; this.#seed(); }

  /** Demo data: one President, one officer, members, one pending request. */
  #seed() {
    const P = (Cls, d) => { const p = new Cls({ course: 'BS Psychology', ...d }); this.#people.push(p); return p; };
    const juan = P(President, { id: 'p-juan', name: 'Juan Dela Cruz', email: 'juan@student.lspu.edu.ph', studentId: '2026-0001', year: '4th Year' });
    const maria = P(Officer, { id: 'p-maria', name: 'Maria Santos', email: 'maria@student.lspu.edu.ph', studentId: '2026-0002', course: 'BS Education', year: '3rd Year', position: 'Secretary' });
    const angela = P(Member, { id: 'p-angela', name: 'Angela Garcia', email: 'angela@student.lspu.edu.ph', studentId: '2026-0004', year: '4th Year' });
    const paolo = P(Member, { id: 'p-paolo', name: 'Paolo Villanueva', email: 'paolo@student.lspu.edu.ph', studentId: '2026-0006', course: 'BS Education', year: '2nd Year' });
    P(Member, { id: 'p-carlo', name: 'Carlo Mendoza', email: 'carlo@student.lspu.edu.ph', studentId: '2026-0005', course: 'BS IT', year: '3rd Year' });     // on roster, no account yet
    const joshua = P(Member, { id: 'p-joshua', name: 'Joshua Reyes', email: 'joshua@student.lspu.edu.ph', studentId: '2026-0003', course: 'BS IT', year: '1st Year', status: 'Pending' });
    [[juan, 'officer123'], [maria, 'officer123'], [angela, 'member123'], [paolo, 'member123'], [joshua, 'member123']]
      .forEach(([p, pw]) => this.#accounts.push(new Account({ memberId: p.id, password: pw })));

    const stamp = n => isoPlus(n) + 'T08:00:00.000Z';      // seed posts get different dates
    const A = (d) => this.#posts.push(new Announcement({ authorId: juan.id, ...d }));
    A({ id: 'n1', title: 'Welcome to the new term!', body: 'We are glad to have you in The Scociety family. Check the events page for this month\'s gatherings and RSVP early.', priority: 'Important', createdAt: stamp(-9) });
    A({ id: 'n2', title: 'Fellowship night rehearsal', body: 'Worship team rehearsal is this week at the SPCC chapel. Bring your instruments and a willing heart.', priority: 'Normal', createdAt: stamp(-4) });
    A({ id: 'n3', title: 'Waiver forms due', body: 'Please download and submit your activity participation waiver before the Campus Fellowship.', priority: 'Urgent', createdAt: stamp(-1) });

    const act = (d) => this.#posts.push(new Activity({ authorId: maria.id, ...d }));
    act({ id: 'a1', title: 'Campus Fellowship Setup', date: isoPlus(5), venue: 'SPCC Campus', body: 'Stage, sound system and seating preparation.', status: 'Planned' });
    act({ id: 'a2', title: 'Year-End Thanksgiving', date: isoPlus(19), venue: 'LSPU SPCC', body: 'Organization thanksgiving and fellowship.', status: 'Planned' });
    act({ id: 'a3', title: 'Community Outreach', date: isoPlus(-20), venue: 'Barangay Chapel', body: 'Feeding program and sharing with the community.', status: 'Completed' });

    const ev = (d) => this.#posts.push(new Event({ authorId: juan.id, ...d }));
    ev({ id: 'e0', title: 'Praise & Worship Night', date: isoPlus(-14), venue: 'SPCC Chapel', body: 'An evening of worship and testimonies.', category: 'General Assemblies', rsvps: [angela.id, paolo.id, maria.id], attended: [angela.id, paolo.id, maria.id] });
    ev({ id: 'e1', title: 'Campus Fellowship', date: isoPlus(6), venue: 'SPCC Campus', body: 'Worship, sharing, and fellowship.', category: 'General Assemblies', rsvps: [angela.id] });
    ev({ id: 'e2', title: 'Bible Study Workshop', date: isoPlus(11), venue: 'Room 204', body: 'A guided workshop on scripture study.', category: 'Workshops' });
    ev({ id: 'e3', title: 'Inter-Organization Praise Competition', date: isoPlus(16), venue: 'University Gym', body: 'Music and creative expression competition.', category: 'Competitions' });
    this.#commit();
  }
}

/* =====================================================================
 *  6.  AUTH SERVICE   – keeps track of who is logged in
 *  [RELATIONSHIP] DEPENDENCY: AuthService uses Organization + Store.
 * ===================================================================== */
class AuthService {
  #org; #store;
  constructor(org, store) { this.#org = org; this.#store = store; }       // [CONSTRUCTOR]
  /** The logged-in Member / Officer / President object (or null). [POLYMORPHISM] */
  get current() {
    const id = this.#store.read(SESSION_KEY);
    const p = id && this.#org.findPerson(id);
    return p && p.isApproved ? p : null;
  }
  signIn(identity, password) {
    const p = this.#org.authenticate(identity, password);
    this.#store.write(SESSION_KEY, p.id); return p;
  }
  signUp(d) {
    const r = this.#org.selfRegister(d);
    if (r.outcome === 'active') this.#store.write(SESSION_KEY, r.person.id);
    return r;
  }
  signOut() { this.#store.remove(SESSION_KEY); }
}
