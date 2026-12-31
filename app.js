// Screens. Each function returns markup for one screen; experience.js handles taps.
'use strict';

const root = document.getElementById('app');
const data = () => Store.data;

// ---- Safe templates: every value is escaped unless it is already markup ----
class Markup { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const put = v => v instanceof Markup ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null ? '' : esc(v);
const html = (parts, ...values) => new Markup(parts.reduce((out, p, i) => out + put(values[i - 1]) + p));

const ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20h-5.5v-6h-5v6H4z"/>',
  boards: '<rect x="4" y="4" width="7" height="10" rx="1.5"/><rect x="13" y="4" width="7" height="6" rx="1.5"/><rect x="13" y="12" width="7" height="8" rx="1.5"/><rect x="4" y="16" width="7" height="4" rx="1.5"/>',
  journal: '<path d="M6 4h12a1.5 1.5 0 0 1 1.5 1.5V20H6.5A2 2 0 0 1 4.5 18V5.5A1.5 1.5 0 0 1 6 4zM8.5 4v16M12 8.5h4M12 12h4"/>',
  goals: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', back: '<path d="m14.5 5-7 7 7 7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  menu: '<path d="M4 7.5h16M4 12h16M4 16.5h16"/>', next: '<path d="m9.5 5 7 7-7 7"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  edit: '<path d="m5 19 1-4L16 5l3 3L9 18z"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4 4"/>',
  photo: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 5-4 3 2 3-3 4 4"/>',
  pin: '<path d="M9 4h6l-.7 6 3.2 3.5H6.5L9.7 10zM12 13.5V20"/>', out: '<path d="M9 5H5v14h14v-4M13 5h6v6M19 5l-9 9"/>'
};
const icon = name => new Markup('<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>');

// ---- Moods: small hand-drawn faces ----
const FACES = {
  Happy: ['#f3c969', '<path d="M12 21q8 8 16 0"/>'],
  Calm: ['#a9c6b4', '<path d="M14 23q6 4 12 0"/>'],
  Focused: ['#a99bdc', '<path d="M15 24h10"/>'],
  Tired: ['#a7bcd6', '<path d="M16 25q4-3 8 0"/>'],
  Unsure: ['#e7b48f', '<path d="M13 24q3.5-3 7 0t7 0"/>'],
  Low: ['#d79ab0', '<path d="M13 26q7-6 14 0"/>']
};
function face(mood) {
  const f = FACES[mood];
  if (!f) return '';
  const eyes = mood === 'Calm' || mood === 'Tired' ? '<path d="M11 16.5q2.5 2 5 0M24 16.5q2.5 2 5 0"/>' : '<path d="M14 15v2.5M26 15v2.5"/>';
  return new Markup('<svg class="face" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2.5c10 0 17.5 6.5 17.5 17S31 37.5 20 37.5 2.5 30.5 2.5 19.5 10 2.5 20 2.5z" fill="' + f[0] + '"/><g fill="none" stroke="#33254a" stroke-width="2.4" stroke-linecap="round">' + eyes + f[1] + '</g></svg>');
}
const moodOn = d => data().moods[d] || data().entries.find(e => e.date === d && e.mood)?.mood || '';

// ---- Words ----
const PROMPTS = [
  'What made you smile today, even briefly?', 'What are you looking forward to?', 'What would make tomorrow feel lighter?', 'Describe today in three words, then say why.',
  'What did you do today that past you would be proud of?', 'Who made a difference to your week?', 'What are you ready to let go of?', 'Which of your saved ideas do you keep coming back to, and why?',
  'What does a really good ordinary day look like for you?', 'What did you learn about yourself lately?', 'What is one small thing you could do for yourself tonight?', 'Where do you feel most like yourself?',
  'What is taking up the most space in your mind?', 'What is going better than you expected?', 'What would you try if nobody were watching?', 'Write about a place you would like to wake up in.',
  'What song, book or film fits this week?', 'What did you say no to, and how did it feel?', 'What do you want to remember about today?', 'What is one step you have been putting off? What is in the way?',
  'What are three things within reach that you like looking at?', 'What does rest look like for you right now?', 'What would you tell a friend who had your day?', 'What do you want more of next month?'
];
const dayNumber = key => Math.round(new Date(key + 'T12:00:00').getTime() / 864e5);
const promptFor = (key, skip = 0) => PROMPTS[(dayNumber(key) + skip) % PROMPTS.length];

const niceDate = (key, opts = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(key + 'T12:00:00').toLocaleDateString(undefined, opts);
function dueText(key) {
  if (!key) return '';
  const n = dayNumber(key) - dayNumber(dayKey());
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n > 1 && n < 22) return n + ' days to go';
  return (n < 0 ? 'Was due ' : 'By ') + niceDate(key, { day: 'numeric', month: 'short', year: 'numeric' });
}
const count = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);
const entryTitle = e => e.title || e.body.trim().split('\n')[0].slice(0, 70) || 'Untitled';

// ---- Building blocks ----
const go = (label, route, cls = 'link') => html`<a class="${cls}" href="#/${route}">${label}</a>`;
function btn(label, action, { id = '', cls = 'button', extra = '' } = {}) {
  return html`<button type="button" class="${cls}" data-action="${action}" data-id="${id}" ${extra}>${label}</button>`;
}
function picture(pin, { size = 'large', sizes = '46vw', alt = pin.title } = {}) {
  if (pin.photo) return html`<img data-photo="${pin.photo}" alt="${alt}">`;
  if (!pin.image) return '';
  const { small, large, w, h } = pin.image;
  return size === 'small'
    ? html`<img src="${small}" alt="${alt}" loading="lazy" decoding="async">`
    : html`<img src="${large}" srcset="${small} 236w, ${large} 564w" sizes="${sizes}" width="${w}" height="${h}" alt="${alt}" loading="lazy" decoding="async">`;
}
const hasPicture = p => Boolean(p.photo || p.image);
const allPins = () => data().boards.flatMap(b => b.pins);
const findPin = id => { for (const b of data().boards) { const pin = b.pins.find(p => p.id === id); if (pin) return { board: b, pin }; } return null; };
const savedUrls = () => new Set(allPins().map(p => p.url).filter(Boolean));

function pinTile(p) {
  return html`<button type="button" class="pin ${hasPicture(p) ? '' : 'pin-text'}" data-action="open-pin" data-id="${p.id}">
    ${hasPicture(p) ? html`<span class="pin-image" style="${p.image ? 'aspect-ratio:' + p.image.w + '/' + p.image.h : 'min-height:120px'};background:${p.tint || 'var(--soft)'}">${picture(p, { alt: '' })}</span>` : ''}
    <span class="pin-title">${p.title}</span>${p.note ? html`<span class="pin-note">${p.note}</span>` : ''}</button>`;
}
function feedTile(p, saved) {
  return html`<button type="button" class="pin" data-action="save-feed" data-id="${p.id}" aria-label="${(saved ? 'Saved: ' : 'Save: ') + (p.title || 'Untitled pin')}">
    <span class="pin-image" style="aspect-ratio:${p.image.w}/${p.image.h};background:${p.tint || 'var(--soft)'}">${picture(p, { alt: '' })}<span class="pin-save ${saved ? 'is-saved' : ''}">${icon(saved ? 'check' : 'plus')}</span></span>
    ${p.title ? html`<span class="pin-title">${p.title}</span>` : ''}</button>`;
}
const columnCount = () => innerWidth >= 980 ? 4 : innerWidth >= 640 ? 3 : 2;
function masonry(items, tile) {
  const cols = Array.from({ length: columnCount() }, () => ({ h: 0, items: [] }));
  items.forEach(p => {
    const c = cols.reduce((a, b) => b.h < a.h - 0.01 ? b : a);
    c.items.push(tile(p));
    c.h += (p.image ? p.image.h / p.image.w : p.photo ? 1 : 0.3) + 0.25;
  });
  return html`<div class="masonry">${cols.map(c => html`<div>${c.items}</div>`)}</div>`;
}
function boardCover(b) {
  const pics = b.pins.filter(hasPicture).slice(-3).reverse();
  return html`<span class="cover cover-${pics.length} tone-${b.color}">${pics.length ? pics.map(p => html`<span>${picture(p, { alt: '', sizes: '30vw' })}</span>`) : html`<span class="cover-empty">${icon('pin')}</span>`}</span>`;
}
const boardCard = b => html`<a class="board" href="#/board/${b.id}">${boardCover(b)}<strong>${b.name}</strong><span class="quiet">${count(b.pins.length, 'pin')}</span></a>`;

function goalCover(g) {
  return g.inspiration.find(hasPicture) || data().boards.find(b => b.id === g.board)?.pins.findLast?.(hasPicture) || null;
}
const goalDone = g => g.tasks.filter(t => t.done).length;
function meter(g) {
  const pct = g.tasks.length ? Math.round(goalDone(g) / g.tasks.length * 100) : g.doneAt ? 100 : 0;
  return html`<span class="meter" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Progress"><i style="width:${pct}%"></i></span>`;
}
function goalCard(g) {
  const cover = goalCover(g);
  return html`<a class="goal" href="#/goal/${g.id}">${cover ? html`<span class="goal-pic">${picture(cover, { size: 'small', alt: '' })}</span>` : ''}
    <span class="goal-text"><strong>${g.name}</strong><span class="quiet">${g.doneAt ? 'Completed ' + niceDate(dayKey(new Date(g.doneAt)), { day: 'numeric', month: 'long' }) : [g.tasks.length ? goalDone(g) + ' of ' + count(g.tasks.length, 'step') : 'No steps yet', dueText(g.date)].filter(Boolean).join(', ')}</span>${g.doneAt ? '' : meter(g)}</span></a>`;
}
function stepRow(g, t, where = 'goal') {
  return html`<li class="step ${t.done ? 'is-done' : ''}"><label><input type="checkbox" class="tick" data-step="${g.id}|${t.id}" ${t.done ? new Markup('checked') : ''}><span>${t.name}${where === 'home' ? html`<a class="quiet" href="#/goal/${g.id}">${g.name}</a>` : ''}</span></label>${where === 'goal' ? btn(icon('edit'), 'edit-step', { id: g.id + '|' + t.id, cls: 'icon-button', extra: new Markup('aria-label="Edit step ' + esc(t.name) + '"') }) : ''}</li>`;
}
function habitRow(h) {
  const now = dayKey(), done = h.days.includes(now);
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(now, i - 6));
  return html`<li class="habit ${done ? 'is-done' : ''}"><label><input type="checkbox" class="tick" data-habit="${h.id}" ${done ? new Markup('checked') : ''}><span>${h.name}</span></label>
    <button type="button" class="week" data-action="edit-habit" data-id="${h.id}" aria-label="Edit ${h.name}. Done ${week.filter(d => h.days.includes(d)).length} of the last 7 days">${week.map(d => html`<i class="${h.days.includes(d) ? 'on' : ''}"></i>`)}</button></li>`;
}
function entryCard(e) {
  const goal = data().goals.find(g => g.id === e.goal);
  return html`<a class="entry" href="#/entry/${e.id}">
    <span class="entry-day"><b>${niceDate(e.date, { day: 'numeric' })}</b>${niceDate(e.date, { weekday: 'short' })}</span>
    <span class="entry-text"><strong>${entryTitle(e)}</strong>${(e.title ? e.body : e.body.trim().split('\n').slice(1).join(' ')).trim() ? html`<span class="entry-peek">${e.title ? e.body : e.body.trim().split('\n').slice(1).join(' ')}</span>` : ''}${goal ? html`<span class="quiet">For ${goal.name}</span>` : ''}</span>
    ${e.photos[0] ? html`<span class="entry-pic"><img data-photo="${e.photos[0]}" alt=""></span>` : ''}${face(e.mood)}</a>`;
}
const empty = (words, action) => html`<div class="empty"><p>${words}</p>${action}</div>`;
const heading = (title, side = '') => html`<div class="heading"><h2>${title}</h2>${side}</div>`;
const pageTitle = (title, side = '', back = '') => html`${back}<div class="page-title"><h1>${title}</h1>${side}</div>`;
const backLink = (label, route) => html`<a class="back" href="#/${route}">${icon('back')}${label}</a>`;

// ---- Home ----
let promptSkip = 0;
function todaysPin() {
  const pins = allPins().filter(hasPicture);
  return pins.length ? pins[dayNumber(dayKey()) * 7 % pins.length] : null;
}
function weekLine() {
  const start = Date.now() - 7 * 864e5, from = shiftDay(dayKey(), -6), d = data();
  const steps = d.goals.reduce((n, g) => n + g.tasks.filter(t => t.done && t.doneAt > start).length, 0);
  const notes = d.entries.filter(e => e.date >= from && e.date <= dayKey()).length;
  const pins = allPins().filter(p => p.added > start).length;
  const bits = [steps && count(steps, 'step') + ' done', notes && count(notes, 'reflection'), pins && count(pins, 'new pin')].filter(Boolean);
  return bits.length ? 'This week: ' + bits.join(', ').replace(/, ([^,]*)$/, ' and $1') + '.' : '';
}
function lookBack() {
  const now = dayKey(), [y, m, dd] = now.split('-').map(Number);
  const past = (yy, mm) => { const t = new Date(yy, mm - 1, dd, 12); return t.getDate() === dd ? dayKey(t) : ''; };
  for (const [label, key] of [['A year ago today', past(y - 1, m)], ['Six months ago today', past(y, m - 6)], ['A month ago today', past(y, m - 1)], ['A week ago today', shiftDay(now, -7)]]) {
    const e = key && data().entries.find(x => x.date === key);
    if (e) return { label, e };
  }
  return null;
}
function homeScreen() {
  const d = data(), now = dayKey(), hour = new Date().getHours();
  const hello = hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const star = todaysPin(), mood = d.moods[now], memory = lookBack(), week = weekLine();
  const next = d.goals.filter(g => !g.doneAt).map(g => ({ g, t: g.tasks.find(t => !t.done) })).filter(x => x.t).sort((a, b) => (a.g.date || '9999').localeCompare(b.g.date || '9999')).slice(0, 4);
  const wrote = d.entries.some(e => e.date === now);
  return html`
  <section class="hero">
    <div class="hero-words"><p class="hand">${niceDate(now)}</p><h1>${hello}${d.name ? html`, <span class="nowrap">${d.name}</span>` : ''}</h1>${week ? html`<p class="quiet">${week}</p>` : ''}</div>
    ${star ? html`<button type="button" class="polaroid" data-action="open-pin" data-id="${star.id}"><span class="tape"></span><span class="polaroid-pic">${picture(star, { sizes: '50vw', alt: '' })}</span><span class="hand">${star.title}</span></button>`
      : html`<a class="polaroid" href="#/explore"><span class="tape"></span><span class="polaroid-pic"><img src="./hero-studio.svg" alt=""></span><span class="hand">find your first idea</span></a>`}
  </section>
  ${installHint()}
  <section class="mood-check" aria-label="Mood"><h2>${mood ? 'Feeling ' + mood.toLowerCase() + ' today' : 'How are you feeling?'}</h2>
    <div class="moods">${MOODS.map(m => html`<button type="button" class="mood ${mood === m ? 'on' : ''}" data-action="set-mood" data-id="${m}" aria-pressed="${mood === m}">${face(m)}<span>${m}</span></button>`)}</div></section>
  <section class="prompt"><p class="hand">${promptFor(now, promptSkip)}</p><div class="row">${btn(wrote ? 'Write some more' : 'Write about it', 'write-prompt', { cls: 'button primary' })}${btn('Another question', 'next-prompt', { cls: 'link' })}</div></section>
  ${heading('Today', btn('Add a ritual', 'new-habit', { cls: 'link' }))}
  ${d.habits.length || next.length ? html`<ul class="steps sheet-card">${d.habits.map(habitRow)}${next.map(x => stepRow(x.g, x.t, 'home'))}</ul>` : empty('Small things you do daily and the next step of each goal show up here.', html`<div class="row center">${btn('Set a goal', 'new-goal')}${btn('Add a ritual', 'new-habit')}</div>`)}
  ${heading('Boards', go('See all', 'boards'))}
  ${d.boards.length ? html`<div class="shelf">${[...d.boards].sort((a, b) => Math.max(0, ...b.pins.map(p => p.added)) - Math.max(0, ...a.pins.map(p => p.added))).slice(0, 8).map(boardCard)}</div>` : empty('Boards keep your ideas together.', btn('Make a board', 'new-board'))}
  ${memory ? html`${heading(memory.label)}<div class="entries">${entryCard(memory.e)}</div>` : ''}
  ${backupHint()}`;
}
const onIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
function installHint() {
  if (!onIphone() || installed()) return '';
  return html`<aside class="hint"><strong>Add NotePin to your Home Screen before you start</strong><p>Tap Share in Safari, then Add to Home Screen. The app keeps its own storage, so notes written here in Safari may not follow you there.</p></aside>`;
}
function backupHint() {
  const d = data(), size = d.entries.length + allPins().length;
  if (size < 8 || Date.now() - d.lastBackup < 21 * 864e5) return '';
  return html`<aside class="hint"><strong>${d.lastBackup ? 'It has been a while since your last backup' : 'Keep a copy of your pages'}</strong><p>Everything lives on this device only. A backup file protects it.</p>${btn('Back up now', 'export')}</aside>`;
}

// ---- Boards and Explore ----
const tabs = on => html`<nav class="tabs" aria-label="Boards">${go('My boards', 'boards', on === 'boards' ? 'on' : '')}${go('Explore', 'explore', on === 'explore' ? 'on' : '')}</nav>`;
function boardsScreen() {
  const d = data();
  return html`${tabs('boards')}${pageTitle('Your boards', btn('New board', 'new-board'))}
  ${d.boards.length ? html`<div class="boards">${d.boards.map(boardCard)}</div>` : empty('A board is a place for one kind of idea, like your room, a trip or things to make.', btn('Make your first board', 'new-board', { cls: 'button primary' }))}`;
}
function boardScreen(id) {
  const b = data().boards.find(x => x.id === id);
  if (!b) return missing('This board no longer exists.', 'boards', 'Your boards');
  const goals = data().goals.filter(g => g.board === b.id);
  return html`${backLink('Your boards', 'boards')}${pageTitle(b.name, btn('Edit', 'edit-board', { id: b.id, cls: 'link' }))}
  ${goals.length ? html`<p class="quiet">Inspiring ${goals.map((g, i) => html`${i ? ', ' : ''}${go(g.name, 'goal/' + g.id)}`)}</p>` : ''}
  <div class="row">${btn('Save a pin', 'new-pin', { id: b.id, cls: 'button primary' })}${go('Browse ideas', 'explore', 'button')}</div>
  ${b.pins.length ? masonry([...b.pins].reverse(), pinTile) : empty('Nothing pinned here yet. Browse ideas, or paste a link from Pinterest.', '')}`;
}
let feedPath = TOPICS[0].path;
function exploreScreen() {
  const follows = data().follows;
  const chip = f => html`<button type="button" class="chip ${f.path === feedPath ? 'on' : ''}" data-action="show-feed" data-id="${f.path}" aria-pressed="${f.path === feedPath}">${f.name}</button>`;
  return html`${tabs('explore')}${pageTitle('Find ideas')}
  <form class="search" data-form="search"><label class="sr" for="q">Search Pinterest</label><input id="q" name="q" type="search" placeholder="Search all of Pinterest" autocomplete="off" enterkeyhint="search" required><button class="button" type="submit">Search ${icon('out')}</button></form>
  <div class="chips">${follows.map(chip)}${TOPICS.map(chip)}${btn(html`${icon('plus')}Add a Pinterest board`, 'add-follow', { cls: 'chip chip-add' })}</div>
  <div id="feed" aria-live="polite"><p class="quiet center-text">Loading pins…</p></div>`;
}
async function loadFeed() {
  const path = feedPath;
  let out;
  try {
    const feed = await Pinterest.feed(path);
    const saved = savedUrls(), follow = data().follows.find(f => f.path === path);
    out = html`${follow ? html`<div class="row between"><p class="quiet">${feed.name}</p>${btn('Remove from Explore', 'unfollow', { id: path, cls: 'link' })}</div>` : ''}
      ${feed.pins.length ? masonry(feed.pins, p => feedTile(p, saved.has(p.url))) : empty('This board has no public pins to show.', '')}
      <p class="quiet center-text"><a class="link" href="https://www.pinterest.com/${path}/" target="_blank" rel="noopener noreferrer">See more on Pinterest ${icon('out')}</a></p>`;
  } catch (err) {
    out = err.missing ? empty('Pinterest could not find this board. It may be private, renamed or removed.', data().follows.some(f => f.path === path) ? btn('Remove from Explore', 'unfollow', { id: path }) : '')
      : empty(navigator.onLine === false ? 'You are offline. Your own boards still work.' : 'Pinterest did not answer. You can still search above and paste a link.', btn('Try again', 'show-feed', { id: path }));
  }
  const box = document.getElementById('feed');
  if (box && path === feedPath) box.innerHTML = put(out);
}

// ---- Journal ----
let month = dayKey().slice(0, 7), pickedDay = '', query = '';
function calendar() {
  const [y, m] = month.split('-').map(Number), now = dayKey();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
  const written = new Set(data().entries.map(e => e.date));
  const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i, 12).toLocaleDateString(undefined, { weekday: 'narrow' }));
  return html`<section class="calendar sheet-card" aria-label="Calendar"><div class="row between">${btn(icon('back'), 'month', { id: '-1', cls: 'icon-button', extra: new Markup('aria-label="Previous month"') })}<h2>${niceDate(month + '-01', { month: 'long', year: 'numeric' })}</h2>${btn(icon('next'), 'month', { id: '1', cls: 'icon-button', extra: new Markup('aria-label="Next month"' + (month >= now.slice(0, 7) ? ' disabled' : '')) })}</div>
  <div class="days">${names.map(n => html`<span class="day-name" aria-hidden="true">${n}</span>`)}${Array.from({ length: lead }, () => html`<span></span>`)}${Array.from({ length: days }, (_, i) => {
    const key = month + '-' + String(i + 1).padStart(2, '0'), mood = moodOn(key);
    return html`<button type="button" class="day ${key === now ? 'today' : ''} ${key === pickedDay ? 'on' : ''} ${written.has(key) ? 'written' : ''}" data-action="pick-day" data-id="${key}" aria-pressed="${key === pickedDay}" ${key > now ? new Markup('disabled') : ''} style="${mood ? '--mood:' + FACES[mood][0] : ''}" aria-label="${niceDate(key) + (mood ? ', felt ' + mood.toLowerCase() : '') + (written.has(key) ? ', has a reflection' : '')}">${i + 1}</button>`;
  })}</div></section>`;
}
function journalList() {
  const q = query.trim().toLowerCase();
  const items = data().entries.filter(e => (!pickedDay || e.date === pickedDay) && (!q || (e.title + ' ' + e.body + ' ' + e.mood).toLowerCase().includes(q)));
  if (pickedDay && !q) {
    const mood = moodOn(pickedDay);
    return html`${heading(niceDate(pickedDay), btn('Show all', 'pick-day', { id: pickedDay, cls: 'link' }))}${mood ? html`<p class="quiet">You felt ${mood.toLowerCase()}.</p>` : ''}<div class="entries">${items.map(entryCard)}</div>${items.length ? '' : empty('Nothing written on this day.', btn('Write for this day', 'write-day', { id: pickedDay }))}`;
  }
  if (!items.length) return q ? empty('No reflections mention “' + query.trim() + '”.', '') : empty('Your journal starts with one line. It can be short.', btn('Write a reflection', 'new-entry', { cls: 'button primary' }));
  const groups = new Map();
  items.forEach(e => { const k = e.date.slice(0, 7); groups.set(k, [...(groups.get(k) || []), e]); });
  return html`${[...groups].map(([k, es]) => html`${heading(niceDate(k + '-01', { month: 'long', year: 'numeric' }))}<div class="entries">${es.map(entryCard)}</div>`)}`;
}
function journalScreen() {
  return html`${pageTitle('Journal', btn('Write', 'new-entry', { cls: 'button primary' }))}<div class="split"><div>${calendar()}</div><div>
  ${data().entries.length > 3 ? html`<label class="search-box">${icon('search')}<span class="sr">Search your journal</span><input type="search" data-journal-search value="${query}" placeholder="Search your journal"></label>` : ''}
  <div id="journal-list">${journalList()}</div></div></div>`;
}
function entryScreen(id) {
  const e = data().entries.find(x => x.id === id);
  if (!e) return missing('This reflection no longer exists.', 'journal', 'Journal');
  const goal = data().goals.find(g => g.id === e.goal);
  return html`${backLink('Journal', 'journal')}<article class="page"><header><p class="hand">${niceDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>${e.title ? html`<h1>${e.title}</h1>` : ''}${e.mood ? html`<p class="mood-line">${face(e.mood)} ${e.mood}</p>` : ''}</header>
  ${e.prompt ? html`<p class="asked">${e.prompt}</p>` : ''}<div class="words">${e.body}</div>
  ${e.photos.length ? html`<div class="photos">${e.photos.map(p => html`<img data-photo="${p}" alt="Photo from this day">`)}</div>` : ''}
  ${e.inspiration.length ? html`<div class="strip">${e.inspiration.map(linkedPin)}</div>` : ''}
  ${goal ? html`<p class="quiet">Written about ${go(goal.name, 'goal/' + goal.id)}</p>` : ''}</article>
  <div class="row">${btn('Edit', 'edit-entry', { id: e.id })}${btn('Delete', 'delete-entry', { id: e.id, cls: 'link danger' })}</div>`;
}
function linkedPin(p) {
  const inner = html`${hasPicture(p) ? html`<span class="strip-pic">${picture(p, { size: 'small', alt: '' })}</span>` : ''}<span>${p.title}</span>`;
  return findPin(p.id) ? btn(inner, 'open-pin', { id: p.id, cls: 'strip-item' }) : p.url ? html`<a class="strip-item" href="${safeLink(p.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : html`<span class="strip-item">${inner}</span>`;
}

// ---- Goals ----
function goalsScreen() {
  const d = data(), open = d.goals.filter(g => !g.doneAt), done = d.goals.filter(g => g.doneAt).sort((a, b) => b.doneAt - a.doneAt);
  return html`${pageTitle('Goals', btn('New goal', 'new-goal', { cls: 'button primary' }))}
  ${open.length ? html`<div class="goals">${open.map(goalCard)}</div>` : empty(done.length ? 'Everything is done. What is next?' : 'Pick something you want, then break it into steps small enough to start.', btn('Set a goal', 'new-goal'))}
  ${heading('Daily rituals', btn('Add', 'new-habit', { cls: 'link' }))}
  ${d.habits.length ? html`<ul class="steps sheet-card">${d.habits.map(habitRow)}</ul><p class="quiet">Dots show the last seven days. Tap them to edit.</p>` : empty('Little habits like ten pages or a glass of water, ticked off each day.', '')}
  ${done.length ? html`${heading('Completed')}<div class="goals">${done.map(goalCard)}</div>` : ''}`;
}
function goalScreen(id) {
  const d = data(), g = d.goals.find(x => x.id === id);
  if (!g) return missing('This goal no longer exists.', 'goals', 'Goals');
  const board = d.boards.find(b => b.id === g.board), cover = goalCover(g), notes = d.entries.filter(e => e.goal === g.id);
  const allDone = g.tasks.length && g.tasks.every(t => t.done);
  return html`${backLink('Goals', 'goals')}<div class="goal-head">${cover ? html`<span class="goal-cover"><span class="tape"></span>${picture(cover, { sizes: '40vw', alt: '' })}</span>` : ''}<div>${pageTitle(g.name)}${g.why ? html`<p class="hand">${g.why}</p>` : ''}<p class="quiet">${g.doneAt ? 'Completed ' + niceDate(dayKey(new Date(g.doneAt))) : dueText(g.date)}</p>${btn('Edit goal', 'edit-goal', { id: g.id, cls: 'link' })}</div></div>
  ${g.tasks.length ? meter(g) : ''}
  ${heading('Steps', g.tasks.length ? html`<span class="quiet">${goalDone(g)} of ${g.tasks.length}</span>` : '')}
  <div class="sheet-card">${g.tasks.length ? html`<ul class="steps">${g.tasks.map(t => stepRow(g, t))}</ul>` : ''}
  <form class="add-step" data-form="add-step" data-id="${g.id}"><label class="sr" for="new-step">New step</label><input id="new-step" name="name" maxlength="140" placeholder="${g.tasks.length ? 'Add another step' : 'What could you do first?'}" autocomplete="off" enterkeyhint="done" required><button class="icon-button" type="submit" aria-label="Add step">${icon('plus')}</button></form></div>
  ${g.doneAt ? btn('Reopen goal', 'reopen-goal', { id: g.id }) : allDone ? html`<div class="finish"><p>Every step is done.</p>${btn('Mark goal complete', 'finish-goal', { id: g.id, cls: 'button primary' })}</div>` : ''}
  ${heading('Inspiration', btn('Add a pin', 'new-pin-goal', { id: g.id, cls: 'link' }))}
  ${g.inspiration.length ? html`<div class="strip">${g.inspiration.map(p => html`<span class="strip-wrap">${linkedPin(p)}${btn(icon('close'), 'unlink-pin', { id: g.id + '|' + p.id, cls: 'strip-x', extra: new Markup('aria-label="Remove ' + esc(p.title) + ' from this goal"') })}</span>`)}</div>` : ''}
  ${board ? html`<p class="quiet">From your board ${go(board.name, 'board/' + board.id)}</p>` : g.inspiration.length ? '' : html`<p class="quiet">Attach a pin so you can see what you are working towards.</p>`}
  ${heading('Reflections', btn('Write', 'write-goal', { id: g.id, cls: 'link' }))}
  ${notes.length ? html`<div class="entries">${notes.map(entryCard)}</div>` : html`<p class="quiet">Notes you write about this goal collect here.</p>`}`;
}

// ---- Guide, settings, welcome ----
function guideScreen() {
  const steps = [
    ['Put NotePin on your Home Screen', 'In Safari, tap Share, then Add to Home Screen. Open NotePin from its icon from then on, so everything stays in one place.', ''],
    ['Collect ideas', 'Explore shows pins inside NotePin. Tap one you like and choose a board. Add your own public Pinterest boards there too.', go('Open Explore', 'explore', 'button')],
    ['Save from the Pinterest app', 'On any pin, tap Share, then Copy link. Come back here, tap the plus button, then Save a pin and Paste.', btn('Save a pin', 'new-pin')],
    ['Turn an idea into a goal', 'Open a saved pin and tap Use for a goal. Add small steps, and the next one appears on your Home page.', go('Open Goals', 'goals', 'button')],
    ['Write a little', 'Tap how you feel, or answer the question on Home. What you type is kept as a draft, even if you close it halfway.', btn('Write a reflection', 'new-entry')],
    ['Keep a copy', 'Your pages live on this device only. Nobody else can read them, but nobody else can restore them either. Back up now and then, and before changing phones.', btn('Back up now', 'export')]
  ];
  return html`${backLink('Home', 'home')}${pageTitle('How NotePin works')}<ol class="guide">${steps.map(([t, d, a]) => html`<li><h2>${t}</h2><p>${d}</p>${a}</li>`)}</ol>`;
}
function settingsScreen() {
  const d = data(), rescued = Store.rescued();
  const names = { auto: 'Match my phone', lavender: 'Lavender', rose: 'Rose', sage: 'Sage', midnight: 'Midnight' };
  return html`${backLink('Home', 'home')}${pageTitle('Settings')}
  <form class="sheet-card form" data-form="name"><label class="field">Your name<input name="name" value="${d.name}" maxlength="40" autocomplete="given-name"></label><button class="button" type="submit">Save name</button></form>
  ${heading('Look')}<div class="themes">${THEMES.map(t => html`<button type="button" class="theme theme-${t} ${d.theme === t ? 'on' : ''}" data-action="set-theme" data-id="${t}" aria-pressed="${d.theme === t}"><i></i>${names[t]}</button>`)}</div>
  ${heading('Your pages')}<div class="sheet-card form"><p class="quiet">Everything is stored on this device. ${d.lastBackup ? 'Last backup: ' + niceDate(dayKey(new Date(d.lastBackup)), { day: 'numeric', month: 'long', year: 'numeric' }) + '.' : 'You have not made a backup yet.'} Backup files are not locked, so keep them somewhere private.</p>
  <div class="row">${btn('Back up now', 'export', { cls: 'button primary' })}<label class="button file-button">Restore a backup<input type="file" class="sr" id="restore" accept=".json,application/json"></label></div></div>
  ${rescued.length ? html`${heading('Set-aside data')}<div class="sheet-card form"><p class="quiet">This data could not be read, so it was kept separately.</p>${rescued.map(k => btn('Download ' + niceDate(dayKey(new Date(Number(k.split('-').pop()))), { day: 'numeric', month: 'long' }), 'download-rescued', { id: k }))}</div>` : ''}`;
}
const missing = (words, route, label) => html`${backLink(label, route)}${empty(words, '')}`;

const STARTERS = ['Dream room', 'Study corner', 'Places to go', 'My style', 'Things to make', 'Good food', 'Feeling well'];
function welcomeScreen() {
  return html`<main class="welcome"><div class="polaroid"><span class="tape"></span><span class="polaroid-pic"><img src="./hero-studio.svg" alt=""></span><span class="hand">your space</span></div>
  <form data-form="welcome"><h1>Welcome to NotePin</h1><p>Collect ideas you love, turn them into goals, and write about the days in between.</p>${installHint()}
  <label class="field">What should NotePin call you?<input name="name" maxlength="40" autocomplete="given-name" placeholder="Your first name" value="${data().name}"></label>
  ${data().boards.length ? '' : html`<fieldset><legend>What would you like to collect?</legend><div class="chips wrap">${STARTERS.map((s, i) => html`<label class="chip pick"><input type="checkbox" name="board" value="${s}" ${i < 1 ? new Markup('checked') : ''}><span>${s}</span></label>`)}</div></fieldset>`}
  <button class="button primary wide" type="submit">Open my NotePin</button></form></main>`;
}

// ---- Routing and drawing ----
const route = () => { const [name, id] = (location.hash.replace(/^#\/?/, '') || 'home').split('/'); return { name, id: id ? decodeURIComponent(id) : '' }; };
const SCREENS = { home: homeScreen, boards: boardsScreen, board: boardScreen, explore: exploreScreen, journal: journalScreen, entry: entryScreen, goals: goalsScreen, goal: goalScreen, guide: guideScreen, settings: settingsScreen };
const TAB = { home: 'home', boards: 'boards', board: 'boards', explore: 'boards', journal: 'journal', entry: 'journal', goals: 'goals', goal: 'goals' };

function render() {
  const focus = document.activeElement?.closest?.('#app [data-action],#app [data-step],#app [data-habit],#app input[id]');
  const again = focus && (focus.id ? '#' + CSS.escape(focus.id) : focus.dataset.step ? '[data-step="' + CSS.escape(focus.dataset.step) + '"]' : focus.dataset.habit ? '[data-habit="' + CSS.escape(focus.dataset.habit) + '"]' : '[data-action="' + focus.dataset.action + '"][data-id="' + CSS.escape(focus.dataset.id || '') + '"]');
  const problem = Store.problem ? html`<aside class="hint problem" role="alert"><strong>Something needs your attention</strong><p>${Store.problem}</p></aside>` : '';
  if (!data().welcomed) { root.innerHTML = put(html`${problem}${welcomeScreen()}`); return; }
  const { name, id } = route(), screen = SCREENS[name] || homeScreen, tab = TAB[SCREENS[name] ? name : 'home'];
  const item = (key, label) => html`<a href="#/${key}" class="${tab === key ? 'on' : ''}" ${tab === key ? new Markup('aria-current="page"') : ''}>${icon(key)}<span>${label}</span></a>`;
  root.innerHTML = put(html`<header class="top"><a class="brand" href="#/home"><img src="./icon.svg" alt="" width="32" height="32">NotePin</a>${btn(icon('menu'), 'menu', { cls: 'icon-button', extra: new Markup('aria-label="Menu"') })}</header>
  <main class="shell screen-${name}">${problem}${screen(id)}</main>
  <nav class="nav" aria-label="Main">${item('home', 'Home')}${item('boards', 'Boards')}<button type="button" class="add" data-action="add" aria-label="Add something">${icon('plus')}</button>${item('journal', 'Journal')}${item('goals', 'Goals')}</nav>`);
  if (name === 'explore') loadFeed();
  showPhotos(root);
  if (again) root.querySelector(again)?.focus({ preventScroll: true });
}
function showPhotos(where) {
  where.querySelectorAll('img[data-photo]').forEach(async img => {
    try {
      const url = await Photos.url(img.dataset.photo);
      if (url) img.src = url; else img.classList.add('lost');
    } catch { img.classList.add('lost'); }
  });
}
function applyTheme() {
  const t = data().theme, dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const real = t === 'auto' ? (dark ? 'midnight' : 'lavender') : t;
  document.documentElement.dataset.theme = real;
  document.querySelector('meta[name="theme-color"]').content = { lavender: '#ece6f5', rose: '#f8e6ea', sage: '#e6ede2', midnight: '#1d1830' }[real];
}
