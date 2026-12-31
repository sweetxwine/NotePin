// Interactions: sheets, forms, saving, undo, backups.
'use strict';

// ---- Toasts and saving ----
let undoState = null, toastTimer = 0;
function toast(message, undo = false) {
  const box = document.getElementById('toasts');
  box.innerHTML = put(html`<div class="toast"><span>${message}</span>${undo ? btn('Undo', 'undo', { cls: 'link' }) : ''}</div>`);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.innerHTML = ''; undoState = null; }, undo ? 8000 : 3500);
}
// Every change goes through here: change, save, redraw, and offer Undo when it removes something.
function commit(change, message = '', { undo = false } = {}) {
  const before = structuredClone(Store.data);
  change(Store.data);
  const ok = Store.save();
  if (!ok) Store.data = before; // What is on screen always matches what is stored.
  undoState = ok && undo ? before : null;
  if (!ok) toast('That could not be saved. See the note at the top.');
  else if (message) toast(message, undo);
  render();
  return ok;
}

// ---- Sheets ----
let sheetEl = null;
function openSheet(title, body, { submit, label = 'Save', cls = '', footer = '' } = {}) {
  closeSheet();
  const el = document.createElement('dialog');
  el.className = 'sheet ' + cls;
  el.setAttribute('aria-label', title);
  el.innerHTML = put(html`<form method="dialog" novalidate><header><h2>${title}</h2>${btn(icon('close'), 'close', { cls: 'icon-button', extra: new Markup('aria-label="Close"') })}</header><div class="sheet-body"><p class="form-error" role="alert" hidden></p>${body}</div>${submit ? html`<footer><button type="submit" class="button primary wide">${label}</button>${footer}</footer>` : ''}</form>`);
  const form = el.querySelector('form');
  let dirty = false;
  form.addEventListener('input', () => { dirty = true; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!submit) return;
    const button = form.querySelector('footer [type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    showError('');
    try {
      const after = await submit(new FormData(form), form);
      if (sheetEl === el && after !== 'stay') closeSheet();
    } catch (err) {
      if (sheetEl === el) showError(err.message || 'That did not work. Try again.');
    } finally { button.disabled = false; }
  });
  const showError = m => { const p = form.querySelector('.form-error'); p.textContent = m; p.hidden = !m; if (m) p.scrollIntoView({ block: 'nearest' }); };
  // A stray tap outside only closes a sheet that has nothing typed in it.
  el.addEventListener('click', e => { if (e.target === el && !dirty) closeSheet(); });
  el.addEventListener('close', () => { if (sheetEl === el) closeSheet(); });
  document.body.append(el);
  sheetEl = el;
  el.showModal();
  document.documentElement.classList.add('locked');
  showPhotos(el);
  return el;
}
function closeSheet() {
  if (!sheetEl) return;
  const el = sheetEl;
  el.keepDraft?.();
  sheetEl = null;
  if (el.open) el.close();
  el.remove();
  document.documentElement.classList.remove('locked');
}
const field = (label, name, value = '', attrs = '') => html`<label class="field">${label}<input name="${name}" value="${value}" ${new Markup(attrs)}></label>`;
const area = (label, name, value = '', attrs = '') => html`<label class="field">${label}<textarea name="${name}" ${new Markup(attrs)}>${value}</textarea></label>`;
const choose = (label, name, items, value) => html`<label class="field">${label}<select name="${name}">${items.map(([v, l]) => html`<option value="${v}" ${v === value ? new Markup('selected') : ''}>${l}</option>`)}</select></label>`;
const photoPick = label => html`<div class="row"><label class="button file-button">${icon('photo')}${label}<input type="file" class="sr" name="photo" accept="image/*"></label><span class="quiet" data-file-name></span></div>`;
const need = (value, message) => { const v = String(value || '').trim(); if (!v) throw Error(message); return v; };
const radios = (legend, name, items, value) => html`<fieldset><legend>${legend}</legend><div class="chips wrap">${items.map(([v, l]) => html`<label class="chip pick"><input type="radio" name="${name}" value="${v}" ${v === value ? new Markup('checked') : ''}><span>${l}</span></label>`)}</div></fieldset>`;

// ---- Boards ----
function boardSheet(id) {
  const b = data().boards.find(x => x.id === id);
  openSheet(b ? 'Edit board' : 'New board', html`${field('Name', 'name', b?.name, 'maxlength="80" autofocus placeholder="Dream room" autocomplete="off"')}
    ${radios('Colour', 'color', [['0', 'Lavender'], ['1', 'Sage'], ['2', 'Rose'], ['3', 'Butter']], String(b?.color ?? data().boards.length % 4))}`, {
    label: b ? 'Save board' : 'Make board',
    footer: b ? btn('Delete board', 'delete-board', { id: b.id, cls: 'link danger' }) : '',
    submit: f => {
      const name = need(f.get('name'), 'Give the board a name.'), color = Number(f.get('color'));
      const made = { id: uid(), name, color, pins: [] };
      commit(() => b ? Object.assign(b, { name, color }) : data().boards.push(made), b ? 'Board saved' : 'Board made');
      if (!b) location.hash = '#/board/' + made.id;
    }
  });
}

// ---- Saving pins ----
const linkCopy = p => ({ id: p.id, title: p.title, note: '', url: p.url, image: p.image, tint: p.tint, photo: p.photo, added: p.added });
const boardChoices = () => [...data().boards.map(b => [b.id, b.name]), ['__new', 'New board']];
const boardPicker = (value, extra = []) => html`${radios('Board', 'board', [...extra, ...boardChoices()], value)}<div data-when="board=__new" ${value === '__new' ? '' : new Markup('hidden')}>${field('Board name', 'boardName', '', 'maxlength="80" autocomplete="off"')}</div>`;
const favouriteBoard = () => data().boards.some(b => b.id === data().lastBoard) ? data().lastBoard : data().boards[0]?.id || '__new';
function takeBoard(f) {
  if (f.get('board') !== '__new') return f.get('board');
  const name = need(f.get('boardName'), 'Give the new board a name.');
  return { name };
}
function boardFrom(choice) {
  if (typeof choice === 'object') {
    const b = { id: uid(), name: choice.name, color: data().boards.length % 4, pins: [] };
    data().boards.push(b);
    return b;
  }
  return data().boards.find(b => b.id === choice);
}
// Adds to a board unless the same link is already there. Returns the pin that is on the board.
function pinTo(board, pin) {
  const same = pin.url && board.pins.find(p => p.url === pin.url);
  if (!same) board.pins.push(pin);
  data().lastBoard = board.id;
  return { pin: same || pin, already: Boolean(same) };
}

function feedSheet(id) {
  const pin = [...Pinterest._feeds.values()].flatMap(f => f.pins).find(p => p.id === id);
  if (!pin) return;
  const where = data().boards.filter(b => b.pins.some(p => p.url === pin.url));
  openSheet(pin.title || 'Save this pin', html`<div class="preview" style="background:${pin.tint || 'var(--soft)'}">${picture(pin, { sizes: '90vw' })}</div>
    ${where.length ? html`<p class="quiet">Already on ${where.map(b => b.name).join(', ')}.</p>` : ''}
    ${boardPicker(favouriteBoard())}${field('Title', 'title', pin.title, 'maxlength="160" autocomplete="off" placeholder="What do you like about it?"')}
    <a class="link" href="${pin.url}" target="_blank" rel="noopener noreferrer">Open on Pinterest ${icon('out')}</a>`, {
    label: 'Save pin',
    submit: f => {
      const choice = takeBoard(f);
      let done;
      const ok = commit(() => { const b = boardFrom(choice); done = { b, ...pinTo(b, { ...pin, id: uid(), title: f.get('title').trim() || 'Saved idea', note: '', photo: '', added: Date.now() }) }; });
      if (ok) toast(done.already ? 'Already on ' + done.b.name : 'Saved to ' + done.b.name);
    }
  });
}

function pinSheet({ board = '', goal = '', url = '' } = {}) {
  let found = null, looking = 0;
  const goals = data().goals.filter(g => !g.doneAt);
  const el = openSheet('Save a pin', html`<div class="paste-row">${field('Link', 'url', url, 'type="url" inputmode="url" placeholder="Paste a link from Pinterest" autocomplete="off" autocapitalize="off"')}${btn('Paste', 'paste')}</div>
    <p class="quiet" id="found" role="status">Any web link works. Pinterest links bring their picture along.</p><div id="found-pic"></div>
    ${field('Title', 'title', '', 'maxlength="160" autocomplete="off"')}
    ${photoPick('Use my own photo')}
    ${boardPicker(board || favouriteBoard(), goal ? [['', 'No board']] : [])}
    ${goals.length ? choose('Use for a goal (optional)', 'goal', [['', 'Not yet'], ...goals.map(g => [g.id, g.name])], goal) : ''}`, {
    label: 'Save pin',
    submit: async f => {
      await check(true);
      const typed = f.get('url').trim(), file = f.get('photo');
      const link = found?.url || (typed ? Pinterest.identify(typed).url : '');
      if (typed && !link) throw Error('That does not look like a web link. Copy it again from Pinterest.');
      if (!link && !file?.size) throw Error('Paste a link or choose a photo.');
      const choice = takeBoard(f), title = (el.querySelector('[name=title]').value.trim()) || found?.pin?.title || 'Saved idea';
      const photo = file?.size ? await Photos.add(await preparePhoto(file)) : '';
      const pin = { id: uid(), title, note: '', url: link, image: found?.pin?.image || null, tint: found?.pin?.tint || '', photo, added: Date.now() };
      let message = 'Pin saved';
      const ok = commit(() => {
        let kept = pin;
        const b = choice === '' ? null : boardFrom(choice);
        if (b) { const r = pinTo(b, pin); kept = r.pin; message = r.already ? 'Already on ' + b.name : 'Saved to ' + b.name; }
        const g = data().goals.find(x => x.id === (f.get('goal') || goal));
        if (g && !g.inspiration.some(p => p.id === kept.id || (kept.url && p.url === kept.url))) g.inspiration.push(linkCopy(kept));
      });
      if (ok) toast(message);
    }
  });
  const input = el.querySelector('[name=url]'), status = el.querySelector('#found'), pic = el.querySelector('#found-pic'), titleBox = el.querySelector('[name=title]');
  let last = '', running = null, auto = '';
  function check(final = false) {
    const value = input.value.trim();
    if (value === last) return running;
    last = value;
    found = null;
    pic.innerHTML = '';
    const turn = ++looking;
    if (!value || Pinterest.identify(value).kind === 'none') { status.textContent = value && final ? 'That is not a web link yet.' : ''; return running = null; }
    status.textContent = 'Looking up this link…';
    return running = Pinterest.lookup(value).then(r => {
      if (turn !== looking || !el.isConnected) return;
      found = r;
      if (r.pin) {
        status.textContent = 'Found it.';
        pic.innerHTML = put(html`<div class="preview" style="background:${r.pin.tint || 'var(--soft)'}">${picture(r.pin, { sizes: '90vw' })}</div>`);
        if (!titleBox.value.trim() || titleBox.value === auto) titleBox.value = auto = r.pin.title;
      } else if (r.kind === 'feed') status.textContent = 'This is a whole Pinterest board or profile. It will be saved as a link. To browse its pins, add it in Explore.';
      else status.textContent = r.kind === 'web' ? 'Link ready. Add a title, or a photo if you want a picture.' : 'The picture could not be loaded, but the link will be saved. You can add a screenshot as the photo.';
    });
  }
  let wait = 0;
  input.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(check, 350); });
  el.addEventListener('paste-done', () => check());
  if (url) check();
}

function pinDetail(id) {
  const hit = findPin(id);
  if (!hit) return;
  const { pin, board } = hit, goals = data().goals.filter(g => g.inspiration.some(p => p.id === pin.id || (pin.url && p.url === pin.url)));
  openSheet(pin.title, html`${hasPicture(pin) ? html`<div class="preview" style="background:${pin.tint || 'var(--soft)'}">${picture(pin, { sizes: '90vw' })}</div>` : ''}
    ${pin.note ? html`<p class="words">${pin.note}</p>` : ''}
    <p class="quiet">On ${board.name}${goals.length ? '. Used for ' + goals.map(g => g.name).join(', ') : ''}.</p>
    <div class="actions">${btn(html`${icon('goals')}Use for a goal`, 'pin-goal', { id: pin.id })}${btn(html`${icon('journal')}Write about it`, 'write-pin', { id: pin.id })}${btn(html`${icon('edit')}Edit pin`, 'edit-pin', { id: pin.id })}${pin.url ? html`<a class="button" href="${safeLink(pin.url)}" target="_blank" rel="noopener noreferrer">${icon('out')}Open link</a>` : ''}</div>
    ${btn('Remove pin', 'delete-pin', { id: pin.id, cls: 'link danger' })}`);
}
function pinEdit(id) {
  const hit = findPin(id);
  if (!hit) return;
  const { pin, board } = hit;
  openSheet('Edit pin', html`${field('Title', 'title', pin.title, 'maxlength="160" autocomplete="off"')}${area('Note', 'note', pin.note, 'maxlength="2000" rows="3" placeholder="Why did you save this?"')}${boardPicker(board.id)}
    ${photoPick(pin.photo ? 'Replace photo' : 'Add a photo')}`, {
    label: 'Save pin',
    submit: async f => {
      const title = need(f.get('title'), 'Give the pin a title.'), choice = takeBoard(f), file = f.get('photo');
      const photo = file?.size ? await Photos.add(await preparePhoto(file)) : pin.photo;
      commit(() => {
        Object.assign(pin, { title, note: f.get('note').trim(), photo });
        const b = boardFrom(choice);
        if (b && b !== board) { board.pins = board.pins.filter(p => p !== pin); b.pins.push(pin); }
        const update = p => { if (p.id === pin.id) Object.assign(p, { title, photo }); };
        data().goals.forEach(g => g.inspiration.forEach(update));
        data().entries.forEach(e => e.inspiration.forEach(update));
      }, 'Pin saved');
    }
  });
}
function pinGoal(id) {
  const hit = findPin(id);
  if (!hit) return;
  const goals = data().goals.filter(g => !g.doneAt);
  openSheet('Use for a goal', html`${radios('Goal', 'goal', [...goals.map(g => [g.id, g.name]), ['__new', 'New goal']], goals[0]?.id || '__new')}<div data-when="goal=__new" ${goals.length ? new Markup('hidden') : ''}>${field('What do you want to do?', 'goalName', '', 'maxlength="100" autocomplete="off"')}</div>`, {
    label: 'Add to goal',
    submit: f => {
      const fresh = f.get('goal') === '__new', name = fresh ? need(f.get('goalName'), 'Give the goal a name.') : '';
      const gid = fresh ? uid() : f.get('goal');
      commit(() => {
        if (fresh) data().goals.push({ id: gid, name, why: '', date: '', board: hit.board.id, doneAt: 0, tasks: [], inspiration: [] });
        const g = data().goals.find(x => x.id === gid);
        if (!g.inspiration.some(p => p.id === id)) g.inspiration.push(linkCopy(hit.pin));
      }, fresh ? 'Goal set. Now add a first step.' : 'Added to goal');
      location.hash = '#/goal/' + gid;
    }
  });
}

// ---- Goals and rituals ----
function goalSheet(id) {
  const g = data().goals.find(x => x.id === id);
  openSheet(g ? 'Edit goal' : 'New goal', html`${field('What do you want to do?', 'name', g?.name, 'maxlength="100" autocomplete="off" autofocus placeholder="Make my room feel like mine"')}
    ${field('Why does it matter? (optional)', 'why', g?.why, 'maxlength="500" autocomplete="off"')}
    ${g ? '' : area('First steps, one per line (optional)', 'steps', '', 'rows="3" placeholder="Clear the desk&#10;Choose a lamp"')}
    ${field('Target date (optional)', 'date', g?.date, 'type="date"')}
    ${data().boards.length ? choose('Board (optional)', 'board', [['', 'None'], ...data().boards.map(b => [b.id, b.name])], g?.board || '') : ''}`, {
    label: g ? 'Save goal' : 'Set goal',
    footer: g ? btn('Delete goal', 'delete-goal', { id: g.id, cls: 'link danger' }) : '',
    submit: f => {
      const name = need(f.get('name'), 'Give the goal a name.');
      const common = { name, why: f.get('why').trim(), date: f.get('date'), board: f.get('board') || '' };
      const made = { id: uid(), ...common, doneAt: 0, inspiration: [], tasks: String(f.get('steps') || '').split('\n').map(s => s.trim().slice(0, 140)).filter(Boolean).map(s => ({ id: uid(), name: s, done: false, doneAt: 0 })) };
      commit(() => g ? Object.assign(g, common) : data().goals.push(made), g ? 'Goal saved' : 'Goal set');
      if (!g) location.hash = '#/goal/' + made.id;
    }
  });
}
function stepSheet(ids) {
  const [gid, tid] = ids.split('|'), g = data().goals.find(x => x.id === gid), i = g?.tasks.findIndex(t => t.id === tid);
  if (!g || i < 0) return;
  openSheet('Edit step', html`${field('Step', 'name', g.tasks[i].name, 'maxlength="140" autocomplete="off"')}<div class="row">${i > 0 ? btn('Move up', 'move-step', { id: ids + '|-1' }) : ''}${i < g.tasks.length - 1 ? btn('Move down', 'move-step', { id: ids + '|1' }) : ''}</div>`, {
    label: 'Save step', footer: btn('Delete step', 'delete-step', { id: ids, cls: 'link danger' }),
    submit: f => { const name = need(f.get('name'), 'A step needs a name.'); commit(() => { g.tasks[i].name = name; }, 'Step saved'); }
  });
}
function habitSheet(id) {
  const h = data().habits.find(x => x.id === id);
  openSheet(h ? 'Edit ritual' : 'New daily ritual', html`${field('What would you like to do each day?', 'name', h?.name, 'maxlength="60" autocomplete="off" autofocus placeholder="Read ten pages"')}`, {
    label: h ? 'Save ritual' : 'Add ritual', footer: h ? btn('Delete ritual', 'delete-habit', { id: h.id, cls: 'link danger' }) : '',
    submit: f => { const name = need(f.get('name'), 'Give the ritual a name.'); commit(() => h ? h.name = name : data().habits.push({ id: uid(), name, days: [] }), h ? 'Ritual saved' : 'Ritual added'); }
  });
}
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = document.createElement('div');
  box.className = 'confetti';
  box.innerHTML = Array.from({ length: 36 }, (_, i) => '<i style="left:' + (i * 37 % 100) + '%;animation-delay:' + (i % 9) * 55 + 'ms;--spin:' + (i % 2 ? 540 : -420) + 'deg;--tone:var(--tone-' + i % 4 + ')"></i>').join('');
  document.body.append(box);
  setTimeout(() => box.remove(), 2800);
}

// ---- Writing ----
const draftKey = id => 'notepin-draft-' + (id || 'new');
const readDraft = id => { try { return JSON.parse(localStorage.getItem(draftKey(id))); } catch { return null; } };
const dropDraft = id => { try { localStorage.removeItem(draftKey(id)); } catch { /* nothing to drop */ } };

function entrySheet(id, start = {}) {
  const e = data().entries.find(x => x.id === id), draft = readDraft(id);
  // Coming from a prompt, pin or goal starts that new page, unless words are waiting in a draft.
  const v = { title: '', body: '', date: dayKey(), mood: data().moods[dayKey()] || '', goal: '', prompt: '', inspiration: [], ...e, ...start, ...(draft || {}) };
  let photos = [...(e?.photos || [])], pending = [];
  const el = openSheet(e ? 'Edit reflection' : 'Write', html`
    ${draft ? html`<p class="draft-note">Picked up where you left off. ${btn('Start fresh', 'drop-draft', { id: id || '', cls: 'link' })}</p>` : ''}
    ${v.prompt ? html`<p class="hand asked">${v.prompt}</p>` : ''}${v.inspiration?.length ? html`<div class="strip">${v.inspiration.map(p => html`<span class="strip-item">${hasPicture(p) ? html`<span class="strip-pic">${picture(p, { size: 'small', alt: '' })}</span>` : ''}<span>${p.title}</span></span>`)}</div>` : ''}
    <label class="sr" for="entry-body">Your reflection</label><textarea id="entry-body" name="body" class="big-write" rows="9" autofocus placeholder="${v.prompt ? 'Your answer' : 'What is on your mind?'}">${v.body}</textarea>
    <fieldset class="mood-pick"><legend>Mood</legend><div class="moods">${MOODS.map(m => html`<label class="mood"><input class="sr" type="radio" name="mood" value="${m}" ${v.mood === m ? new Markup('checked') : ''}>${face(m)}<span>${m}</span></label>`)}</div></fieldset>
    <div class="photo-row" id="entry-photos"></div>
    <label class="button file-button">${icon('photo')}Add photos<input type="file" class="sr" id="entry-files" accept="image/*" multiple></label>
    ${field('Title (optional)', 'title', v.title, 'maxlength="120" autocomplete="off"')}
    <div class="two">${field('Date', 'date', v.date, 'type="date" max="' + dayKey() + '"')}${choose('About a goal', 'goal', [['', 'None'], ...data().goals.map(g => [g.id, g.name])], v.goal)}</div>`, {
    cls: 'sheet-tall', label: e ? 'Save changes' : 'Keep this',
    submit: async f => {
      const body = need(f.get('body'), 'Write a few words first.');
      const date = day(f.get('date')) || dayKey();
      const added = [];
      for (const p of pending) added.push(await Photos.add(p.blob));
      const next = { title: f.get('title').trim(), body, date, mood: f.get('mood') || '', goal: f.get('goal'), prompt: v.prompt, inspiration: v.inspiration, photos: [...photos, ...added] };
      const made = { id: e?.id || uid(), created: e?.created || Date.now(), ...next };
      const ok = commit(d => {
        if (e) Object.assign(d.entries.find(x => x.id === e.id), next); else d.entries.unshift(made);
        if (next.mood && !d.moods[date]) d.moods[date] = next.mood;
        sortEntries(d);
      }, e ? 'Reflection saved' : 'Kept in your journal');
      if (!ok) throw Error('This could not be saved because storage is full. Your words are still here. Copy them, or export a backup.');
      dropDraft(id);
      clearTimeout(timer);
      el.saved = true;
      pending.forEach(p => URL.revokeObjectURL(p.url));
      location.hash = '#/entry/' + made.id;
    }
  });
  const form = el.querySelector('form');
  let timer = 0;
  const keep = () => {
    if (el.saved) return;
    const f = new FormData(form);
    const now = { body: f.get('body'), title: f.get('title'), date: f.get('date'), mood: f.get('mood') || '', goal: f.get('goal'), prompt: v.prompt, inspiration: v.inspiration };
    if (!now.body.trim() && !e) return dropDraft(id);
    try { localStorage.setItem(draftKey(id), JSON.stringify(now)); } catch { /* the sheet still holds the words */ }
  };
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(keep, 250); });
  el.keepDraft = keep;
  const box = el.querySelector('#entry-photos');
  const draw = () => {
    box.innerHTML = put(html`${photos.map(p => html`<span><img data-photo="${p}" alt="Attached photo">${btn(icon('close'), 'drop-photo', { id: p, cls: 'strip-x', extra: new Markup('aria-label="Remove photo"') })}</span>`)}${pending.map(p => html`<span><img src="${p.url}" alt="Attached photo">${btn(icon('close'), 'drop-photo', { id: p.url, cls: 'strip-x', extra: new Markup('aria-label="Remove photo"') })}</span>`)}`);
    showPhotos(box);
  };
  draw();
  box.addEventListener('click', ev => {
    const b = ev.target.closest('[data-action="drop-photo"]');
    if (!b) return;
    photos = photos.filter(p => p !== b.dataset.id);
    pending = pending.filter(p => p.url !== b.dataset.id);
    draw();
  });
  el.querySelector('#entry-files').addEventListener('change', async ev => {
    const files = [...ev.target.files].slice(0, 12 - photos.length - pending.length);
    const error = el.querySelector('.form-error');
    error.hidden = true;
    for (const file of files) {
      try { const blob = await preparePhoto(file); pending.push({ blob, url: URL.createObjectURL(blob) }); }
      catch (err) { error.textContent = err.message; error.hidden = false; }
    }
    ev.target.value = '';
    draw();
  });
}

// ---- Explore: adding a board ----
function followSheet() {
  openSheet('Add a Pinterest board', html`<p>Paste the link to a public board, or to your own profile, and its newest pins show up in Explore.</p><div class="paste-row">${field('Board or profile link', 'url', '', 'inputmode="url" autocomplete="off" autocapitalize="off" placeholder="pinterest.com/name/board"')}${btn('Paste', 'paste')}</div><p class="quiet" id="found" role="status"></p>`, {
    label: 'Add to Explore',
    submit: async f => {
      const raw = f.get('url').trim(), link = await Pinterest.lookup(/^@?[\w.]+$/.test(raw) && !raw.includes('.') ? 'https://www.pinterest.com/' + raw.replace('@', '') + '/' : raw);
      if (link.kind !== 'feed') throw Error(link.kind === 'short' ? 'Short links do not work for boards. Open the board in Safari and copy its full address.' : 'Paste a board link like pinterest.com/name/board.');
      let feed;
      try { feed = await Pinterest.feed(link.path); }
      catch (err) { throw Error(err.missing ? 'Pinterest could not find that board. Check that it is public.' : 'Pinterest did not answer. Try again in a moment.'); }
      feedPath = link.path;
      commit(d => { if (!d.follows.some(x => x.path === link.path)) d.follows.unshift({ path: link.path, name: feed.name.slice(0, 80) }); }, feed.name + ' added');
    }
  });
}

// ---- Backups ----
async function exportBackup() {
  toast('Preparing your backup…');
  try {
    const name = 'notepin-backup-' + dayKey() + '.json', file = new File([await Store.backup()], name, { type: 'application/json' });
    let sent = false;
    if (onIphone() && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); sent = true; }
      catch (err) {
        if (err.name === 'AbortError') return toast('Backup cancelled');
        // iPhones only allow sharing right after a tap, so offer one more.
        return openSheet('Backup ready', html`<p>Choose Save to Files, or send it to yourself.</p>`, { label: 'Save backup', submit: async () => { await navigator.share({ files: [file] }); commit(d => { d.lastBackup = Date.now(); }, 'Backup saved'); } });
      }
    }
    if (!sent) download(file, name);
    commit(d => { d.lastBackup = Date.now(); }, 'Backup saved');
  } catch { toast('The backup could not be made. Reload and try again.'); }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function chooseRestore(file) {
  let backup;
  try { backup = await Store.readBackup(await file.text()); } catch (err) { return toast(err.message); }
  const src = backup.data || backup.old;
  openSheet('Restore this backup?', html`<p>It holds ${count(src.boards.length, 'board')}, ${count(src.goals.length, 'goal')} and ${count(src.entries.length, 'reflection')}.</p>${radios('How should it come back?', 'mode', [['merge', 'Add to what is here'], ['replace', 'Replace everything here']], 'merge')}`, {
    label: 'Restore',
    submit: async f => {
      const before = structuredClone(Store.data);
      let ok;
      try { ok = await Store.restore(backup, f.get('mode')); } catch { ok = false; }
      if (!ok) { Store.data = before; Store.save(); throw Error('There was not enough room to restore this backup. Nothing was changed.'); }
      applyTheme();
      location.hash = '#/home';
      undoState = before;
      toast('Backup restored', true);
      render();
    }
  });
}

// ---- Taps ----
const findGoal = id => data().goals.find(g => g.id === id);
const ACTIONS = {
  close: () => closeSheet(),
  menu: () => openSheet('Menu', html`<div class="menu">${go('How NotePin works', 'guide', 'button')}${go('Settings and backups', 'settings', 'button')}${go('Explore ideas', 'explore', 'button')}</div>`),
  add: () => openSheet('Add', html`<div class="menu">${btn(html`${icon('pin')}Save a pin`, 'new-pin')}${btn(html`${icon('journal')}Write a reflection`, 'new-entry')}${btn(html`${icon('goals')}Set a goal`, 'new-goal')}${btn(html`${icon('check')}Add a daily ritual`, 'new-habit')}${btn(html`${icon('boards')}Make a board`, 'new-board')}</div>`),
  undo: () => { if (!undoState) return; Store.data = undoState; undoState = null; Store.save(); applyTheme(); toast('Put back'); render(); },

  'new-board': () => boardSheet(),
  'edit-board': id => boardSheet(id),
  'delete-board': id => { closeSheet(); commit(d => { d.boards = d.boards.filter(b => b.id !== id); d.goals.forEach(g => { if (g.board === id) g.board = ''; }); }, 'Board deleted', { undo: true }); location.hash = '#/boards'; },

  'new-pin': id => pinSheet({ board: id }),
  'new-pin-goal': id => pinSheet({ goal: id }),
  'open-pin': pinDetail,
  'edit-pin': pinEdit,
  'pin-goal': pinGoal,
  'delete-pin': id => { closeSheet(); commit(d => d.boards.forEach(b => { b.pins = b.pins.filter(p => p.id !== id); }), 'Pin removed', { undo: true }); },
  'unlink-pin': ids => { const [gid, pid] = ids.split('|'); commit(() => { const g = findGoal(gid); g.inspiration = g.inspiration.filter(p => p.id !== pid); }, 'Removed from goal', { undo: true }); },
  'save-feed': feedSheet,
  'show-feed': id => { feedPath = id; render(); },
  'add-follow': followSheet,
  unfollow: id => { feedPath = TOPICS[0].path; commit(d => { d.follows = d.follows.filter(f => f.path !== id); }, 'Removed from Explore', { undo: true }); },
  paste: async (id, el) => {
    const input = el.closest('form').querySelector('[name=url]'), status = el.closest('form').querySelector('#found');
    try {
      const value = (await navigator.clipboard.readText()).trim();
      const found = /https?:\/\/\S+/i.exec(value);
      if (!found) { status.textContent = 'There is no link on your clipboard. In Pinterest, tap Share, then Copy link.'; return; }
      input.value = found[0];
      sheetEl?.dispatchEvent(new Event('paste-done'));
    } catch { status.textContent = 'Touch and hold the box, then tap Paste.'; input.focus(); }
  },

  'new-goal': () => goalSheet(),
  'edit-goal': id => goalSheet(id),
  'delete-goal': id => { closeSheet(); commit(d => { d.goals = d.goals.filter(g => g.id !== id); d.entries.forEach(e => { if (e.goal === id) e.goal = ''; }); }, 'Goal deleted', { undo: true }); location.hash = '#/goals'; },
  'finish-goal': id => { commit(() => { findGoal(id).doneAt = Date.now(); }, 'Goal complete. Well done.'); confetti(); },
  'reopen-goal': id => commit(() => { findGoal(id).doneAt = 0; }, 'Goal reopened'),
  'edit-step': stepSheet,
  'move-step': ids => { const [gid, tid, by] = ids.split('|'); closeSheet(); commit(() => { const t = findGoal(gid).tasks, i = t.findIndex(x => x.id === tid); t.splice(i + Number(by), 0, ...t.splice(i, 1)); }); },
  'delete-step': ids => { const [gid, tid] = ids.split('|'); closeSheet(); commit(() => { const g = findGoal(gid); g.tasks = g.tasks.filter(t => t.id !== tid); }, 'Step deleted', { undo: true }); },
  'new-habit': () => habitSheet(),
  'edit-habit': id => habitSheet(id),
  'delete-habit': id => { closeSheet(); commit(d => { d.habits = d.habits.filter(h => h.id !== id); }, 'Ritual deleted', { undo: true }); },

  'set-mood': id => commit(d => { if (d.moods[dayKey()] === id) delete d.moods[dayKey()]; else d.moods[dayKey()] = id; }),
  'next-prompt': () => { promptSkip++; render(); },
  'write-prompt': () => entrySheet('', { prompt: promptFor(dayKey(), promptSkip) }),
  'new-entry': () => entrySheet(''),
  'write-day': id => entrySheet('', { date: id, mood: data().moods[id] || '' }),
  'write-goal': id => entrySheet('', { goal: id }),
  'write-pin': id => { const hit = findPin(id); if (hit) entrySheet('', { inspiration: [linkCopy(hit.pin)] }); },
  'edit-entry': id => entrySheet(id),
  'drop-draft': id => { if (sheetEl) sheetEl.saved = true; dropDraft(id); entrySheet(id); },
  'delete-entry': id => { commit(d => { d.entries = d.entries.filter(e => e.id !== id); }, 'Reflection deleted', { undo: true }); dropDraft(id); location.hash = '#/journal'; },
  month: by => { const [y, m] = month.split('-').map(Number); month = dayKey(new Date(y, m - 1 + Number(by), 1, 12)).slice(0, 7); pickedDay = ''; render(); },
  'pick-day': id => { pickedDay = pickedDay === id ? '' : id; render(); },

  'set-theme': id => { commit(d => { d.theme = id; }); applyTheme(); },
  export: exportBackup,
  'download-rescued': id => { try { download(new Blob([localStorage.getItem(id) || ''], { type: 'text/plain' }), id + '.txt'); } catch { toast('That data could not be opened.'); } }
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (el && ACTIONS[el.dataset.action]) ACTIONS[el.dataset.action](el.dataset.id, el);
  else if (e.target.closest('dialog a[href^="#"]')) closeSheet();
});

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.step) {
    const [gid, tid] = el.dataset.step.split('|'), g = findGoal(gid), t = g?.tasks.find(x => x.id === tid);
    if (!t) return;
    commit(() => { t.done = el.checked; t.doneAt = el.checked ? Date.now() : 0; });
    if (el.checked && g.tasks.every(x => x.done)) { confetti(); toast('That was the last step of ' + g.name); }
  } else if (el.dataset.habit) {
    commit(d => { const h = d.habits.find(x => x.id === el.dataset.habit), now = dayKey(); h.days = el.checked ? [...new Set([...h.days, now])] : h.days.filter(x => x !== now); });
  } else if (el.id === 'restore' && el.files[0]) {
    chooseRestore(el.files[0]);
    el.value = '';
  } else if (el.type === 'file' && el.name === 'photo') {
    el.closest('.row').querySelector('[data-file-name]').textContent = el.files[0] ? 'Photo chosen' : '';
  } else if (el.form && el.name) {
    el.form.querySelectorAll('[data-when]').forEach(box => {
      const [name, value] = box.dataset.when.split('=');
      if (name === el.name) box.hidden = el.value !== value;
    });
  }
});
document.addEventListener('input', e => {
  if (!('journalSearch' in e.target.dataset)) return;
  query = e.target.value;
  const box = document.getElementById('journal-list');
  box.innerHTML = put(journalList());
  showPhotos(box);
});

const FORMS = {
  search: f => { const q = f.get('q').trim(); if (q) { window.open(Pinterest.searchUrl(q), '_blank', 'noopener'); toast('Copy a pin’s link there, then tap plus here to save it.'); } },
  'add-step': (f, form) => {
    const name = f.get('name').trim(), g = findGoal(form.dataset.id);
    if (!name || !g) return;
    commit(() => { g.tasks.push({ id: uid(), name, done: false, doneAt: 0 }); g.doneAt = 0; });
    const box = document.getElementById('new-step');
    box.value = ''; box.focus();
  },
  name: f => commit(d => { d.name = f.get('name').trim(); }, 'Name saved'),
  welcome: f => {
    commit(d => {
      d.name = String(f.get('name') || '').trim();
      f.getAll('board').forEach(name => d.boards.push({ id: uid(), name, color: d.boards.length % 4, pins: [] }));
      d.welcomed = true;
    });
    navigator.storage?.persist?.().catch(() => {});
    scrollTo(0, 0);
  }
};
document.addEventListener('submit', e => {
  const run = FORMS[e.target.dataset?.form];
  if (!run) return;
  e.preventDefault();
  run(new FormData(e.target), e.target);
});

// ---- Moving around ----
let here = location.hash;
const scrolls = new Map();
addEventListener('hashchange', () => {
  scrolls.set(here, lastScroll);
  here = location.hash;
  closeSheet();
  if (!['journal', 'entry'].includes(route().name)) { query = ''; pickedDay = ''; }
  render();
  const lists = ['home', 'boards', 'board', 'explore', 'journal', 'goals'];
  scrollTo(0, lists.includes(route().name) ? scrolls.get(here) || 0 : 0);
});
let lastScroll = 0;
addEventListener('scroll', () => { if (location.hash === here) lastScroll = scrollY; }, { passive: true });

let columns = columnCount();
addEventListener('resize', () => { if (columnCount() !== columns) { columns = columnCount(); render(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// Coming back later: refresh the date, and never lose a half-written page.
let drawnDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sheetEl?.keepDraft?.();
  else if (drawnDay !== dayKey()) { drawnDay = dayKey(); promptSkip = 0; month = drawnDay.slice(0, 7); render(); }
});
// Another tab saved something: use its version so neither overwrites the other.
addEventListener('storage', e => {
  if (e.key !== DATA_KEY || !e.newValue) return;
  const d = Store.parse(e.newValue);
  if (d) { closeSheet(); undoState = null; Store.data = cleanData(d); applyTheme(); render(); }
});

(async () => {
  await Store.load();
  applyTheme();
  render();
  if (!Store.problem) Photos.tidy(Store.data).catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
})();
