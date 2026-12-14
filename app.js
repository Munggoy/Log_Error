'use strict';
const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const ico = name => `<svg class="svg" aria-hidden="true" viewBox="0 0 24 24">${icons[name]}</svg>`;
$$('[data-i]').forEach(i => { i.outerHTML = ico(i.dataset.i); });

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem('bio:' + key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem('bio:' + key, JSON.stringify(value)); }
  catch { /* Private viewing still supports the current session. */ }
}
let toastId;
function notify(message) {
  clearTimeout(toastId);
  $('#toast').textContent = message;
  toastId = setTimeout(() => { $('#toast').textContent = ''; }, 3000);
}

const mobile = matchMedia('(max-width: 860px)');
const favorites = new Set(read('saved', []));
const completed = new Set(read('studied', []));
const main = $('#main');
const drawer = $('#drawer');
const viewer = $('#viewer');
const search = $('#query');
const allFigures = groups.flatMap(([, ids]) => ids.map(String));
function asset(path) {
  return window.embeddedFiles?.[path] || path;
}
const figurePath = id => asset(`assets/formulas/${id}.webp`);
const figureSource = id => Number(id) ? `Лекция, с. ${id}` : 'Studfile';
const sourceUrl = id => Number(id) ? (lectureUrl && lectureUrl + '#page=' + id) :
  (id === 'chondroitin' ? studfile.cartilage : studfile.sugars);
const normalize = str => str.toLowerCase().replaceAll('ё', 'е').replaceAll('a', 'а')
  .replace(/[^\p{L}\d]+/gu, ' ').trim();
const matches = (text, term) => term.split(' ').every(word => text.includes(word));
const bold = line => line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const idOf = t => parseInt(t.id, 10);
const byId = num => tickets.find(t => idOf(t) === Number(num));
const ticketName = t => `Билет № ${t.id}`;
const qImages = q => [...q.body.filter(s => s.startsWith('@')).map(s => s.slice(1)), ...q.gallery.map(String)];
const qIndex = q => normalize([q.text, ...q.body, q.extra, ...qImages(q).map(id => diagrams[id])].join(' '));
let active = byId(read('last', 1)) || tickets[0];
let section;
let collapsed = false;
let gallery = [];
let frame = 0;

function saveButton(t, className = '') {
  const saved = favorites.has(t.id);
  const title = saved ? 'Убрать из избранного' : 'Добавить в избранное';
  return `<button type="button" class="icon bookmark ${className}" data-save="${idOf(t)}"
    title="${title}" aria-label="${title}, ${ticketName(t)}" aria-pressed="${saved}">${ico('bookmark')}</button>`;
}

function renderList() {
  const query = normalize(search.value).replace(/^билет\s*/, '').trim();
  const results = [];
  for (const t of tickets) {
    const direct = !query || normalize(t.id).startsWith(query) || matches(normalize(t.label), query);
    const pos = direct || /^\d+[а]?$/.test(query) ? -1 : t.questions.findIndex(q => matches(qIndex(q), query));
    if (!direct && pos < 0) continue;
    const current = section === 'ticket' && t === active;
    results.push(`<div class="ticket-row ${current ? 'selected' : ''}">
      <button data-go="${idOf(t)}" data-index="${pos}" ${current ? 'aria-current="page"' : ''}>
        <span class="row-title">${ticketName(t)}${completed.has(t.id) ? '<span aria-label="Изучен">' + ico('circle-check') + '</span>' : ''}</span>
        <span class="caption">${pos >= 0 ? 'Вопрос ' + (pos+1) + ' · ' : ''}${t.label}</span>
      </button>
      ${saveButton(t)}
    </div>`);
  }
  $('#list').innerHTML = results.join('') || '<div class="no-results">Билетов не найдено<button data-clear>Сбросить поиск</button></div>';
  $('#total').textContent = results.length;
  $('#done').max = tickets.length;
  $('#done').value = completed.size;
  $('#counter').textContent = `${completed.size} из ${tickets.length}`;
}
function revealActive() {
  const el = $('#list .selected');
  if (el) {
    const { top, bottom } = el.getBoundingClientRect();
    const box = $('#list').getBoundingClientRect();
    if (bottom > box.bottom || top < box.top) $('#list').scrollTop += top - box.top;
  } else $('#list').scrollTop = 0;
}
function openList(focus) {
  if (mobile.matches && !drawer.open) {
    drawer.append($('#tickets'));
    drawer.showModal();
    revealActive();
  }
  if (focus) { search.focus(); search.select(); }
}
drawer.onclose = () => { if (!drawer.open) $('#rail').append($('#tickets')); };
$('#close-rail').onclick = () => drawer.close();
mobile.onchange = () => { if (!mobile.matches) drawer.close(); };
search.oninput = renderList;
search.onkeydown = e => {
  if (e.key === 'Enter') { e.preventDefault(); $('#list [data-go]')?.click(); }
  if (e.key === 'Escape' && search.value) {
    e.preventDefault();
    search.value = ''; renderList();
  }
};
$('#random').onclick = () => {
  const pool = tickets.filter(t => t !== active);
  go(pool[Math.floor(Math.random() * pool.length)]);
};

function imageBlock(id) {
  return `<figure class="figure ${Number(id) ? '' : 'external'}">
    <button class="view-image" data-figure="${id}" aria-label="Увеличить. ${diagrams[id]}">
      <img width="${sizes[id][0]}" height="${sizes[id][1]}" src="${figurePath(id)}" alt="${diagrams[id]}">
      <span>${ico('maximize-2')}</span>
    </button>
    <figcaption>${diagrams[id]} <span>${figureSource(id)}</span></figcaption>
  </figure>`;
}
function tile(id) {
  return `<button class="tile" data-figure="${id}">
    <span class="preview ${Number(id) ? '' : 'external'}"><img loading="lazy" alt="" src="${figurePath(id)}"></span>
    <span>${diagrams[id]}</span><small>${figureSource(id)}</small>
  </button>`;
}
function paragraphs(lines) {
  let html = '', list = false;
  for (const line of lines) {
    const bullet = line.startsWith('•');
    if (list !== bullet) html += bullet ? '<ul>' : '</ul>';
    list = bullet;
    if (line.startsWith('@')) html += imageBlock(line.slice(1));
    else if (line.startsWith('#')) html += `<h3>${line.slice(1)}</h3>`;
    else if (line.startsWith('!')) html += `<p class="key">${bold(line.slice(1))}</p>`;
    else if (bullet) html += `<li>${bold(line.slice(1))}</li>`;
    else html += `<p>${bold(line)}</p>`;
  }
  return html + (list ? '</ul>' : '');
}
function card(q, i) {
  const sources = q.pages && !lectureUrl
    ? `<span>${ico('book-open')}Лекции, с. ${q.pages}</span>`
    : q.pages ? `<a class="source" href="${lectureUrl}#page=${parseInt(q.pages,10)}" target="_blank" rel="noopener noreferrer">
        ${ico('book-open')}Лекции, с. ${q.pages} ${ico('external-link')}</a>`
    : `<a class="source" href="${studfile.cartilage}" target="_blank" rel="noopener noreferrer">${ico('book-open')}Дополнение · Studfile ${ico('external-link')}</a>`;
  return `<article class="card panel" id="question-${i+1}">
    <h2><button class="question" aria-expanded="${!collapsed}" aria-controls="answer-${i}">
      <span class="number">${i+1}</span><span>${q.text}</span>${ico('chevron-down')}
    </button></h2>
    <div class="answer" id="answer-${i}" ${collapsed ? 'hidden' : ''}>
      <div class="prose">${paragraphs(q.body)}</div>
      ${q.gallery.length ? `<details class="more schemes">
        <summary>${ico('images')}Схемы к ответу <span class="count">${q.gallery.length}</span>${ico('chevron-down')}</summary>
        <div class="tiles">${q.gallery.map(tile).join('')}</div>
      </details>` : ''}
      ${q.extra ? `<details class="more hint">
        <summary>${ico('lightbulb')}Для понимания ${ico('chevron-down')}</summary><p>${q.extra}</p>
      </details>` : ''}
      <footer>${sources}<span>${ico('clock-3')}${q.minutes} мин</span></footer>
    </div>
  </article>`;
}
function learned() {
  const studied = completed.has(active.id);
  $('#learn').setAttribute('aria-pressed', studied);
  $('#learn').innerHTML = ico(studied ? 'circle-check' : 'check') + (studied ? 'Билет изучен' : 'Отметить изученным');
}
function reader() {
  const idx = tickets.indexOf(active);
  const arrow = (step) => {
    const t = tickets[(idx + step + tickets.length) % tickets.length];
    const label = step < 0 ? 'Предыдущий' : 'Следующий';
    return `<button data-go="${idOf(t)}" class="step" title="${label} билет">${step < 0 ? ico('arrow-left') : ''}<span>${ticketName(t)}</span>${step > 0 ? ico('arrow-right') : ''}</button>`;
  };
  main.innerHTML = `<section class="banner">
    <div class="art"><img src="${asset('assets/molecule.webp')}" alt=""></div>
    <div class="eyebrow">${ico('graduation-cap')}Обмен углеводов</div>
    <h1>${ticketName(active)}</h1>
    <div class="meta"><span>${ico('book-open')}3 вопроса</span><span>${ico('clock-3')}20–30 мин</span>
      <button id="scan" title="Показать фото билета">${ico('scan-line')}Оригинал</button>
    </div>
    ${saveButton(active, 'hero-save')}
  </section>
  <div class="bar">
    <nav aria-label="Перейти к вопросу">${active.questions.map((_,i) => `<button data-jump="${i}">Вопрос ${i+1}</button>`).join('')}</nav>
    <div class="bar-tools">
      <button id="visibility"></button>
      <button class="icon" title="Печать билета" aria-label="Печать билета" id="print">${ico('printer')}</button>
    </div>
  </div>
  <div class="questions">${active.questions.map(card).join('')}</div>
  <div class="reader-foot">${arrow(-1)}<button class="primary" id="learn"></button>${arrow(1)}</div>`;
  learned();
  $('#learn').onclick = () => {
    toggle(completed, active.id, 'studied');
    learned(); renderList();
    notify(completed.has(active.id) ? 'Билет отмечен как изученный' : 'Можно повторить билет');
  };
  $('#scan').onclick = () => openPicture(['scan']);
  $('#print').onclick = () => window.print();
  $('#visibility').onclick = () => {
    collapsed = $$('.answer:not([hidden])').length > 0;
    $$('.question').forEach(button => expandAnswer(button, !collapsed));
    updateMode(); window.scrollTo(0,0);
  };
  updateMode();
}
function updateMode() {
  const hidden = !$('.answer:not([hidden])');
  if (hidden || !$('.answer[hidden]')) collapsed = hidden;
  const label = hidden ? 'Показать ответы' : 'Скрыть ответы';
  $('#visibility').innerHTML = ico(hidden ? 'eye' : 'eye-off') + `<span>${label}</span>`;
  $('#visibility').title = label;
  $('#visibility').setAttribute('aria-label', label);
}
function expandAnswer(button, expanded) {
  button.setAttribute('aria-expanded', expanded);
  document.getElementById(button.getAttribute('aria-controls')).hidden = !expanded;
}
function jump(i, reveal = false) {
  const target = $$('.card')[i];
  if (!target) return;
  if (reveal) {
    expandAnswer(target.querySelector('.question'), true);
    updateMode();
  }
  target.scrollIntoView({ block: 'start' });
  trackScroll();
}
function trackScroll() {
  $('#up').hidden = window.scrollY < 520;
  const reading = section === 'ticket' && window.scrollY > 210;
  $('#location').hidden = !reading;
  if (reading) $('#location').textContent = ticketName(active);
  if (section !== 'ticket') return;
  const baseline = $('.top').offsetHeight + $('.bar').offsetHeight + 40;
  const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const current = atEnd && !$("#answer-2").hidden ? 2 : $$('.card').findLastIndex(card => card.getBoundingClientRect().top <= baseline);
  $$('[data-jump]').forEach((el,i) => {
    if (i === Math.max(current,0)) el.setAttribute('aria-current','location');
    else el.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll', trackScroll, {passive:true});
$('#up').onclick = $('#location').onclick = () => window.scrollTo(0,0);


function savedPage() {
  const saved = tickets.filter(t => favorites.has(t.id));
  main.innerHTML = `<div class="page-title"><h1>Избранное</h1><span class="count">${saved.length}</span></div>
    ${saved.length ? saved.map(t => `<div class="panel saved-ticket">
      <div><button data-go="${idOf(t)}">${ticketName(t)}</button>${saveButton(t)}</div>
      ${t.questions.map((q,i) => `<button data-index="${i}" data-go="${idOf(t)}"><b>${i+1}</b> ${q.text}</button>`).join('')}
    </div>`).join('') :
    `<div class="empty panel">${ico('bookmark')}<h2>Пока нет избранных билетов</h2>
      <p>Нажмите на закладку рядом с билетом, чтобы вернуться к нему позже.</p>
      <button class="primary" data-go="${idOf(active)}">К билетам</button></div>`}`;
}
let filteredFigures;
function formulasPage() {
  main.innerHTML = `<div class="page-title"><h1>Формулы и схемы</h1><span class="count" id="amount"></span></div>
    <div class="filters">
      <label class="field">${ico('search')}<input type="search" id="find-image" placeholder="Поиск по названию или странице" aria-label="Поиск по формулам"></label>
      <select id="group" aria-label="Выбрать тему">
        <option value="-1">Все темы</option>
        ${groups.map(([name],i) => `<option value="${i}">${name}</option>`).join('')}
      </select>
    </div><div id="results"></div>`;
  function refresh() {
    const term = normalize($('#find-image').value);
    const group = +$('#group').value;
    filteredFigures = [];
    $('#results').innerHTML = groups.map(([name,ids],i) => {
      if (group !== -1 && group !== i) return '';
      const found = ids.filter(id => /^\d+$/.test(term) ? String(id) === term :
        matches(normalize([name, diagrams[id], figureSource(id)].join(' ')), term));
      filteredFigures.push(...found.map(String));
      return found.length ? `<section class="collection"><h2>${name}</h2><div class="tiles">${found.map(tile).join('')}</div></section>` : '';
    }).join('') || '<div class="no-results">Схемы не найдены<button data-clear-images>Сбросить фильтры</button></div>';
    $('#amount').textContent = filteredFigures.length;
  }
  $('#group').onchange = $('#find-image').oninput = refresh;
  refresh();
}
function render() {
  const route = location.hash.slice(1);
  section = ['saved','formulas'].includes(route) ? route : 'ticket';
  if (section === 'ticket') {
    active = byId(route.replace(/^ticket-/,'')) || active;
    save('last',idOf(active)); reader();
  } else if (section === 'saved') savedPage();
  else formulasPage();
  document.title = $('h1').textContent + ' · Биохимия';
  $$('[data-section]').forEach(btn => {
    if (btn.dataset.section === section) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  renderList();
  window.scrollTo(0,0);
  revealActive(); trackScroll();
}
function navigate(key) {
  if (viewer.open) viewer.close();
  if (drawer.open) drawer.close();
  if (location.hash !== '#' + key) {
    try { history.pushState(null, '', '#' + key); }
    catch { location.hash = key; }
  }
  render();
}
function go(t, pos = -1) {
  search.value = ''; search.blur();
  navigate('ticket-' + idOf(t));
  if (pos >= 0) jump(pos, true);
}
function toggle(set, id, key) {
  if (set.has(id)) set.delete(id);
  else set.add(id);
  save(key, [...set]);
}
function favorite(t) {
  toggle(favorites, t.id, 'saved');
  const stored = favorites.has(t.id);
  $$('[data-save="' + idOf(t) + '"]').forEach(button => {
    button.setAttribute('aria-pressed',stored);
    button.title = stored ? 'Убрать из избранного' : 'Добавить в избранное';
    button.setAttribute('aria-label', button.title + ', ' + ticketName(t));
  });
  if (section === 'saved') savedPage();
  notify(stored ? 'Добавлено в избранное' : 'Убрано из избранного');
}
document.addEventListener('click', e => {
  const button = e.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.section === 'ticket') {
    if (mobile.matches) openList(false);
    else go(active);
  } else if (data.section) navigate(data.section);
  else if (data.go) go(byId(data.go), Number(data.index ?? -1));
  else if (data.save) favorite(byId(data.save));
  else if (data.jump) jump(+data.jump, true);
  else if ('clear' in data) { search.value = ''; renderList(); search.focus(); }
  else if ('clearImages' in data) formulasPage();
  else if (button.classList.contains('question')) {
    expandAnswer(button, button.getAttribute('aria-expanded') === 'false');
    updateMode();
  } else if (data.figure) {
    const card = button.closest('article');
    const ids = card ? [...card.querySelectorAll('[data-figure]')].map(b => b.dataset.figure) : filteredFigures;
    openPicture(ids, ids.indexOf(data.figure));
  }
});
window.addEventListener('hashchange', () => {
  if (viewer.open) viewer.close();
  if (drawer.open) drawer.close();
  render();
});
history.scrollRestoration = 'manual';

// The dialog shows one original scan or a sequence of diagrams from the current question.
function openPicture(ids, start = 0) {
  gallery = ids; frame = start;
  displayPicture();
  viewer.showModal();
  $('#exit').focus();
}
function zoom(on) {
  $('#canvas').classList.toggle('zoom', on);
  const control = $('[data-zoom]');
  control.innerHTML = ico(on ? 'zoom-out' : 'zoom-in');
  control.setAttribute('aria-label', on ? 'Уменьшить' : 'Увеличить');
  $('#canvas').scrollTo(0,0);
}
function displayPicture() {
  const id = gallery[frame];
  const scan = id === 'scan';
  const picture = $('#picture');
  const origin = $('#origin');
  zoom(false);
  picture.src = scan ? asset(`assets/tickets/${active.page}.webp`) : figurePath(id);
  picture.alt = $('#picture-title').textContent = scan ? ticketName(active) + ' · Оригинал' : diagrams[id];
  picture.classList.toggle('sugar', !scan && !Number(id) && id !== 'chondroitin');
  const url = sourceUrl(scan ? active.page : id);
  if (url) origin.href = url;
  else origin.removeAttribute('href');
  origin.innerHTML = (scan ? 'PDF, с. ' + active.page : figureSource(id)) + (url ? ico('external-link') : '');
  $('#picture-controls').hidden = gallery.length === 1;
  $('#position').textContent = `${frame + 1} из ${gallery.length}`;
}
function changePicture(step) {
  frame = (frame + step + gallery.length) % gallery.length;
  displayPicture();
}
$('#prev').onclick = () => changePicture(-1);
$('#next').onclick = () => changePicture(1);
$('#exit').onclick = () => viewer.close();
$('[data-zoom]').onclick = $('#picture').onclick = () => zoom(!$('#canvas').classList.contains('zoom'));
for (const modal of [viewer, drawer]) {
  modal.onclick = e => {
    if (e.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) modal.close();
  };
}

function theme(dark) {
  document.documentElement.toggleAttribute('data-dark',dark);
  $('#theme').innerHTML = ico(dark ? 'sun' : 'moon');
  $('#theme').title = dark ? 'Светлая тема' : 'Тёмная тема';
  $('#theme').setAttribute('aria-label', $('#theme').title);
  $('meta[name=theme-color]').content = dark ? '#151522' : '#f6f7fb';
}
theme(read('dark',false));
$('#theme').onclick = () => {
  const dark = !document.documentElement.hasAttribute('data-dark');
  save('dark',dark); theme(dark);
};

// Persist a deadline so that the timer doesn't drift while a tab is in the background.
const timer = read('timer', { minutes:25, seconds:1500, until:0 });
const popup = $('#timer-options');
const play = $('#play');
function timerMenu(show) {
  popup.hidden = !show;
  $('#clock').setAttribute('aria-expanded',show);
}
function tick() {
  if (timer.until) {
    timer.seconds = Math.max(0, Math.ceil((timer.until - Date.now()) / 1000));
    if (!timer.seconds) {
      timer.until = 0;
      notify('Время на билет вышло');
      syncTimer();
    }
  }
  $('#clock span').textContent = [Math.floor(timer.seconds / 60), timer.seconds % 60].map(n => String(n).padStart(2,'0')).join(':');
}
function syncTimer() {
  play.innerHTML = ico(timer.until ? 'pause' : 'play');
  play.title = timer.until ? 'Приостановить таймер' : 'Запустить таймер';
  play.setAttribute('aria-label',play.title);
  $('.timer').classList.toggle('finished',timer.seconds === 0);
  $$('[data-min]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.min === timer.minutes));
  save('timer',timer); tick();
}
function resetTimer(mins) {
  timer.minutes = mins; timer.until = 0; timer.seconds = mins * 60;
  syncTimer(); timerMenu(false);
}
$$('[data-min]').forEach(b => { b.onclick = () => resetTimer(+b.dataset.min); });
$('#reset').onclick = () => resetTimer(timer.minutes);
$('#clock').onclick = () => timerMenu(popup.hidden);
play.onclick = () => {
  tick();
  if (!timer.seconds) resetTimer(timer.minutes);
  timer.until = timer.until ? 0 : Date.now() + timer.seconds * 1000;
  syncTimer(); timerMenu(false);
};
document.addEventListener('click', e => {
  if (!e.target.closest('.timer') && !popup.hidden) timerMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  if (viewer.open) {
    if (e.key === 'ArrowLeft') changePicture(-1);
    if (e.key === 'ArrowRight') changePicture(1);
    return;
  }
  if (e.key === 'Escape') timerMenu(false);
  if (e.target.matches('input,select,textarea') || drawer.open) return;
  if (e.key === '/') {
    e.preventDefault();
    if (section === 'formulas') $('#find-image').focus();
    else openList(true);
  }
  if (section !== 'ticket') return;
  if (/^[123]$/.test(e.key)) jump(+e.key - 1, true);
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    const step = e.key === 'ArrowLeft' ? -1 : 1;
    go(tickets[(tickets.indexOf(active)+step+tickets.length) % tickets.length]);
  }
});
window.addEventListener('beforeprint', () => {
  $$('main img').forEach(img => { img.loading = 'eager'; });
});
setInterval(() => { if (timer.until) tick(); }, 300);
syncTimer();
render();
