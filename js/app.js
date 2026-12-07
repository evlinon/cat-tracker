// Главный файл: переключает экраны и реагирует на нажатия.
import { listCats, getCat, saveCat, deleteCat, ageText, formatDate, birthFromAge, ageParts } from './cats.js';
import { cropPhoto } from './cropper.js';
import * as health from './health.js';
import { renderNorm } from './food.js';
import { recognize, parseVisit } from './scanner.js';
import { renderUpcoming, takePrefill } from './reminders.js';
import { repeatField, whenField } from './repeat.js';
import { setupBackup } from './backup.js';
import { renderGuide } from './guide.js';
import { cloud, uploadLocal } from './storage.js';

const $ = (id) => document.getElementById(id);

let currentCatId = null; // какой кот сейчас открыт
let formPhoto = '';      // фото, выбранное в анкете
let keepScroll = false;  // true, пока экран перерисовывается из-за облака

// ---------- Переключение экранов ----------
// Адрес страницы хранит текущий экран (#cat/123), поэтому
// кнопка «Назад» на телефоне тоже работает.
function show(view, title) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== `view-${view}`;
  $('title').textContent = title;
  $('back-btn').hidden = view === 'list';
  $('edit-btn').hidden = view !== 'cat'; // «Изменить» — только на карточке кота
  // При обновлении из облака остаёмся на том же месте экрана
  if (!keepScroll) window.scrollTo(0, 0);
}

async function route() {
  const [page, id, type, entryId] = location.hash.slice(1).split('/');
  if (page === 'new') return openForm(null);
  if (page === 'edit') return openForm(await getCat(id));
  if (page === 'cat') return openCat(id);
  if (page === 'health') return openHealth(id, type);
  if (page === 'entry') return openEntry(id, type, entryId);
  if (page === 'backup') return openBackup();
  if (page === 'guide') return openGuide();
  if (page === 'join') return openJoin(id, type);
  return openList();
}
window.addEventListener('hashchange', route);
$('back-btn').onclick = () => history.back();

// ---------- Фото: картинка или лапка, если фото нет ----------
function setAvatar(el, cat) {
  el.style.backgroundImage = cat.photo ? `url(${cat.photo})` : '';
  el.textContent = cat.photo ? '' : '🐱';
}

// ---------- Экран 1: список ----------
async function openList() {
  const cats = await listCats();
  const list = $('cat-list');
  list.innerHTML = '';
  for (const cat of cats) {
    const li = document.createElement('li');
    li.className = 'cat-item';
    li.innerHTML = '<div class="avatar"></div><div><strong></strong><small></small></div>';
    setAvatar(li.querySelector('.avatar'), cat);
    li.querySelector('strong').textContent = cat.name; // textContent безопасен для любого текста
    const age = ageText(cat.birthDate);
    li.querySelector('small').textContent = [cat.birthApprox && age ? `≈ ${age}` : age, cat.breed].filter(Boolean).join(' · ');
    li.onclick = () => (location.hash = `cat/${cat.id}`);
    list.append(li);
  }
  $('empty').hidden = cats.length > 0;
  await renderUpcoming($('upcoming'), cats, openList); // блок «Скоро»
  renderAccount();
  show('list', 'Мои коты');
}
$('add-btn').onclick = () => (location.hash = 'new');
$('backup-btn').onclick = () => (location.hash = 'backup');
function openBackup() {
  $('backup-desc').textContent = cloud?.user
    ? 'Данные уже в облаке и видны на любом телефоне после входа. Копия здесь — на всякий случай или чтобы перенести котов в другой аккаунт.'
    : 'Данные хранятся только в этом браузере. Чтобы перенести их на другой телефон или сайт, сохрани копию здесь и загрузи её там.';
  show('backup', 'Резервная копия');
}
setupBackup($); // кнопки экрана «Резервная копия»

// ---------- Экран 2: анкета ----------
function openForm(cat) {
  const form = $('cat-form');
  form.reset();
  currentCatId = cat ? cat.id : null;
  form.name.value = cat?.name || '';
  form.birthDate.value = cat?.birthDate || '';
  form.birthDate.max = health.isoDate(new Date()); // нельзя выбрать будущее
  // если раньше указывали примерный возраст — показываем его
  setAgeMode(!!cat?.birthApprox);
  if (cat?.birthApprox) {
    const { years, months } = ageParts(cat.birthDate);
    form.ageYears.value = years;
    form.ageMonths.value = months;
  }
  form.breed.value = cat?.breed || '';
  form.forbidden.value = cat?.forbidden || '';
  form.lifestyle.value = cat?.lifestyle || 'neutered';
  setFormPhoto(cat?.photo || '');
  show('form', cat ? 'Изменить' : 'Новый кот');
}

function setFormPhoto(photo) {
  formPhoto = photo;
  $('photo-preview').src = photo;
  $('photo-preview').hidden = !photo;
  $('photo-placeholder').hidden = !!photo;
}

$('photo-input').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = ''; // чтобы то же фото можно было выбрать снова
  if (!file) return;
  const photo = await cropPhoto(file); // окно обрезки кругом
  if (photo) setFormPhoto(photo);
};

// Переключатель «точная дата» ↔ «примерный возраст»
let ageMode = false;
function setAgeMode(on) {
  ageMode = on;
  $('cat-form').birthDate.hidden = on;
  $('age-inputs').hidden = !on;
  $('age-toggle').textContent = on ? 'Знаю точную дату рождения' : 'Не знаю дату — укажу примерный возраст';
}
$('age-toggle').onclick = () => setAgeMode(!ageMode);

$('cat-form').onsubmit = async (e) => {
  e.preventDefault(); // не перезагружать страницу
  const form = e.target;
  const cat = await saveCat({
    id: currentCatId,
    name: form.name.value,
    // примерный возраст превращаем в примерную дату рождения
    birthDate: ageMode
      ? (form.ageYears.value || form.ageMonths.value ? birthFromAge(form.ageYears.value, form.ageMonths.value) : '')
      : form.birthDate.value,
    birthApprox: ageMode,
    breed: form.breed.value,
    forbidden: form.forbidden.value,
    lifestyle: form.lifestyle.value,
    photo: formPhoto,
  });
  location.replace(`#cat/${cat.id}`); // replace: «Назад» не вернёт в анкету
};

// ---------- Экран 3: карточка ----------
async function openCat(id) {
  const cat = await getCat(id);
  if (!cat) return (location.hash = '');
  currentCatId = cat.id;
  setAvatar($('profile-photo'), cat);
  $('profile-name').textContent = cat.name;
  const age = ageText(cat.birthDate);
  $('profile-age').textContent = cat.birthApprox && age ? `≈ ${age}` : age;
  $('profile-birth').textContent = !cat.birthDate ? 'не указана'
    : cat.birthApprox ? 'неизвестна, возраст примерный' : formatDate(cat.birthDate);
  $('profile-breed').textContent = cat.breed || 'не указана';
  $('profile-forbidden').hidden = !cat.forbidden;
  $('profile-forbidden').querySelector('p').textContent = cat.forbidden || '';
  await renderTiles(cat.id);
  renderShare(cat);
  show('cat', cat.name);
}

// Плитки журнала (прививки, визиты, вес, корма) с последней записью
async function renderTiles(catId) {
  const boxes = { health: $('tiles'), food: $('food-tiles') }; // два раздела
  for (const box of Object.values(boxes)) box.innerHTML = '';
  for (const [type, info] of Object.entries(health.TYPES)) {
    const box = boxes[info.section];
    const sum = health.tileSummary(type, await health.listEntries(catId, type));
    const btn = document.createElement('button');
    btn.className = `tile ${sum.level || ''}`;
    btn.innerHTML = '<span class="tile-icon"></span><span><span class="label"></span><strong></strong><small></small></span>';
    btn.querySelector('.tile-icon').textContent = info.icon;
    btn.querySelector('.label').textContent = info.title;
    btn.querySelector('strong').textContent = sum.main;
    btn.querySelector('small').textContent = sum.sub;
    btn.onclick = () => (location.hash = `health/${catId}/${type}`);
    box.append(btn);
  }
}

$('edit-btn').onclick = () => (location.hash = `edit/${currentCatId}`);
$('guide-btn').onclick = () => (location.hash = 'guide');

// ---------- Экран «Какой корм выбрать» ----------
function openGuide() {
  renderGuide($('view-guide'));
  show('guide', 'Какой корм выбрать');
}
$('delete-btn').onclick = async () => {
  if (!armed($('delete-btn'))) return;
  await health.deleteAllForCat(currentCatId);
  await deleteCat(currentCatId);
  location.replace('#');
};

// ---------- Экран 4: список записей ----------
let healthType = null; // какой вид записей открыт: vaccine, visit или weight
let currentEntry = null;

async function openHealth(catId, type) {
  const info = health.TYPES[type];
  if (!info) return (location.hash = '');
  currentCatId = catId;
  healthType = type;
  const entries = await health.listEntries(catId, type);
  if (type === 'food') entries.sort((x, y) => !!x.endDate - !!y.endDate); // сначала то, что ест сейчас
  // планы: сначала несделанные, ближайшие сверху, без даты — в конце
  if (type === 'plan') entries.sort((x, y) => (x.done === 'yes') - (y.done === 'yes') || (x.date || '9').localeCompare(y.date || '9'));

  // Над списком: для веса — график, для кормов — норма в день
  $('extra').innerHTML = '';
  // Пояснение, что это за раздел (есть у «Процедур»)
  if (info.description) $('extra').insertAdjacentHTML('beforeend', '<p class="type-desc"></p>');
  if (info.description) $('extra').querySelector('.type-desc').textContent = info.description;
  if (type === 'weight') $('extra').insertAdjacentHTML('beforeend', health.weightChart(entries));
  if (type === 'food') {
    const [cat, weights] = await Promise.all([getCat(catId), health.listEntries(catId, 'weight')]);
    renderNorm($('extra'), cat, weights[0], health.currentFoods(entries));
  }

  const list = $('entry-list');
  list.innerHTML = '';
  for (const e of entries) {
    const t = health.entryText(type, e, entries);
    const li = document.createElement('li');
    li.className = `entry-item ${t.status?.level || ''}`;
    li.innerHTML = '<strong></strong><small></small>';
    li.querySelector('strong').textContent = t.main;
    li.querySelector('small').textContent = t.sub;
    if (t.status) li.insertAdjacentHTML('beforeend', '<small class="status"></small>');
    if (t.status) li.querySelector('.status').textContent = t.status.text;
    if (t.notes) li.insertAdjacentHTML('beforeend', '<p class="notes"></p>');
    if (t.notes) li.querySelector('.notes').textContent = t.notes;
    li.onclick = () => (location.hash = `entry/${catId}/${type}/${e.id}`);
    list.append(li);
  }
  $('entry-empty').hidden = entries.length > 0;
  show('health', info.title);
}
$('add-entry-btn').onclick = () => (location.hash = `entry/${currentCatId}/${healthType}`);

// ---------- Экран 5: анкета записи ----------
// Поля берутся из описания в health.js, поэтому одна анкета
// подходит и для прививки, и для визита, и для веса.
async function openEntry(catId, type, entryId) {
  const info = health.TYPES[type];
  if (!info) return (location.hash = '');
  currentCatId = catId;
  healthType = type;
  currentEntry = entryId ? await health.getEntry(entryId) : null;
  const prefill = entryId ? null : takePrefill(type);
  const today = health.isoDate(new Date()); // по местному времени, не по Гринвичу

  const box = $('entry-fields');
  box.innerHTML = '';
  for (const f of info.fields) {
    // особое поле «Когда повторять» у процедур
    if (f.type === 'repeat') { box.append(repeatField(currentEntry)); continue; }
    // «уже делали / ещё не делали» у прививок
    if (f.type === 'when') { box.append(whenField(currentEntry, f.done, f.first)); continue; }
    // выбор одного варианта кнопками-«чипсами» (категория плана);
    // повторное нажатие снимает выбор — поле необязательное
    if (f.type === 'chips') {
      const field = document.createElement('div');
      field.className = 'field';
      field.innerHTML = '<span></span><div class="seg chips"></div>';
      field.querySelector('span').textContent = f.label;
      for (const o of f.options) {
        const chip = document.createElement('label');
        chip.innerHTML = `<input type="radio" name="${f.key}">`;
        chip.querySelector('input').value = o.value;
        chip.querySelector('input').checked = currentEntry?.[f.key] === o.value;
        chip.append(o.label);
        field.querySelector('.seg').append(chip);
      }
      let was = null; // что было выбрано до нажатия
      field.onpointerdown = () => (was = field.querySelector('input:checked'));
      field.onclick = (e) => {
        if (e.target.tagName === 'INPUT' && e.target === was) { e.target.checked = false; was = null; }
      };
      box.append(field);
      continue;
    }
    const label = document.createElement('label');
    label.className = f.onlyDone ? 'field only-done' : 'field';
    label.innerHTML = '<span></span>';
    label.querySelector('span').textContent = f.label;
    const tag = f.type === 'textarea' || f.type === 'select' ? f.type : 'input';
    const input = document.createElement(tag);
    if (tag === 'input') input.type = f.type;
    // выпадающий список: добавляем варианты
    for (const o of f.options || []) input.add(new Option(o.label, o.value));
    input.name = f.key;
    input.required = !!f.required;
    if (f.placeholder) input.placeholder = f.placeholder;
    if (f.type === 'number') Object.assign(input, { step: f.step, min: f.min, max: f.max, inputMode: 'decimal' });
    if (f.type === 'date' && !f.allowFuture) input.max = today;
    // новая запись: обязательная дата по умолчанию — сегодня
    input.value = currentEntry ? currentEntry[f.key] ?? '' : (f.key === 'date' && f.required ? today : '');
    // «Записать как визит» из плана: заполняем поля заранее
    if (!currentEntry && prefill?.[f.key]) input.value = prefill[f.key];
    label.append(input);
    if (f.hint) label.insertAdjacentHTML('beforeend', `<small>${f.hint}</small>`); // подсказка под полем
    box.append(label);
  }
  // сканер показываем только для нового визита
  $('scan-box').hidden = type !== 'visit' || !!currentEntry;
  $('scan-status').textContent = '';
  $('scan-extra').innerHTML = '';
  scanned = null;
  $('delete-entry-btn').hidden = !currentEntry;
  show('entry', currentEntry ? info.one : `${info.one}: новая запись`);
}

// ---------- Сканер заключения (этап 5) ----------
let scanned = null; // что сканер нашёл в последнем фото

$('scan-input').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = ''; // чтобы можно было выбрать то же фото ещё раз
  if (!file) return;
  const status = $('scan-status');
  try {
    const text = await recognize(file, (msg) => (status.textContent = msg));
    scanned = parseVisit(text);
  } catch (err) {
    status.textContent = err.message;
    return;
  }
  // заполняем найденные поля, остальные не трогаем
  const form = $('entry-form');
  for (const key of ['date', 'clinic', 'reason', 'notes']) {
    if (scanned[key]) form.elements[key].value = scanned[key];
  }
  status.textContent = 'Готово! Проверь поля и поправь, если что-то не так.';

  // если нашлись вес или прививка — предлагаем добавить их галочкой
  const box = $('scan-extra');
  box.innerHTML = '';
  const offers = [];
  if (scanned.weight) offers.push(['weight', `Добавить вес ${scanned.weight.kg} кг`]);
  if (scanned.vaccine) offers.push(['vaccine', `Добавить прививку «${scanned.vaccine.title}»`]);
  for (const [kind, text] of offers) {
    const label = document.createElement('label');
    label.className = 'scan-offer';
    label.innerHTML = `<input type="checkbox" data-kind="${kind}" checked> <span></span>`;
    label.querySelector('span').textContent = text;
    box.append(label);
  }
};

$('entry-form').onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target)); // все поля анкеты разом
  // у плана сохраняем отметку «сделано», которой нет в анкете
  const keep = healthType === 'plan' && currentEntry ? { done: currentEntry.done, doneDate: currentEntry.doneDate } : {};
  await health.saveEntry({ ...data, ...keep, id: currentEntry?.id, catId: currentCatId, type: healthType });
  // отмеченные галочки сканера: сохраняем вес и прививку с датой визита
  for (const box of $('scan-extra').querySelectorAll('input:checked')) {
    const kind = box.dataset.kind;
    await health.saveEntry({ ...scanned[kind], date: data.date, catId: currentCatId, type: kind });
  }
  history.back(); // возвращаемся к списку
};

$('delete-entry-btn').onclick = async () => {
  if (!armed($('delete-entry-btn'))) return;
  await health.deleteEntry(currentEntry.id);
  history.back();
};

// Удаление в два нажатия: первое «взводит» кнопку, второе удаляет.
// (Окно confirm() работает не везде, например в предпросмотре.)
function armed(btn) {
  if (btn.classList.contains('armed')) return true;
  const text = btn.textContent;
  btn.classList.add('armed');
  btn.textContent = 'Нажми ещё раз, чтобы удалить';
  setTimeout(() => { btn.classList.remove('armed'); btn.textContent = text; }, 3000);
  return false;
}

// ---------- Этап 6: вход через Google и облако ----------
let accountNote = ''; // короткое сообщение под кнопкой (перенос, ошибка)

function renderAccount() {
  const box = $('account');
  box.hidden = !cloud; // облако не загрузилось — блок не показываем
  if (!cloud) return;
  const text = document.createElement('p');
  const btn = document.createElement('button');
  if (cloud.user) {
    text.textContent = `☁️ Данные в облаке · ${cloud.user.displayName || cloud.user.email}`;
    btn.className = 'link-btn';
    btn.textContent = 'Выйти';
    btn.onclick = () => { accountNote = ''; cloud.signOutNow(); };
  } else {
    text.textContent = 'Войди через Google, чтобы данные хранились в облаке и кота можно было вести вдвоём.';
    btn.className = 'btn btn-wide';
    btn.textContent = 'Войти через Google';
    btn.onclick = () => cloud.signIn().catch((err) => {
      accountNote = `Не получилось войти: ${err.message}`;
      renderAccount();
    });
  }
  const note = document.createElement('small');
  note.textContent = accountNote;
  box.replaceChildren(text, btn, note);
}

// Вызывается при входе, выходе и когда данные в облаке поменялись
// (например, второй человек добавил запись).
let started = false;   // первый показ экрана уже был?
let pending = false;   // пришли изменения, пока человек печатал
const isTyping = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);

async function refresh() {
  const moved = await uploadLocal(); // первый вход: переносим котов из телефона
  if (moved) accountNote = `Перенесли в облако котов: ${moved}.`;
  // При запуске показываем любой экран, даже анкету (иначе после
  // перезагрузки на анкете кнопки не работают).
  if (!started) { started = true; return route(); }
  // экраны с формами не перерисовываем, чтобы не стереть то, что вводят
  const page = location.hash.slice(1).split('/')[0];
  if (['new', 'edit', 'entry'].includes(page)) return;
  // человек печатает (например, граммы в калькуляторе) — дождёмся, пока закончит
  if (isTyping()) { pending = true; return; }
  keepScroll = true;
  try { await route(); } finally { keepScroll = false; }
}
cloud?.onChange(refresh);
// Поле ввода потеряло фокус и новое не выбрано — догоняем отложенное обновление
document.addEventListener('focusout', () => setTimeout(() => {
  if (pending && !isTyping()) { pending = false; refresh(); }
}, 0));

// Блок «Кого видят изменения» в карточке кота
function renderShare(cat) {
  $('share').hidden = !cloud?.user;
  if (!cloud?.user) return;
  $('share-members').textContent = `Кота ведут: ${cloud.memberNames(cat).join(', ')}`;
  $('invite-status').textContent = '';
}

$('invite-btn').onclick = async () => {
  const link = cloud.inviteLink(currentCatId);
  const text = 'Помоги вести кота в приложении «Мои коты»';
  // на телефоне откроется меню «Поделиться» (WhatsApp, Telegram и т.д.)
  if (navigator.share) {
    try { await navigator.share({ title: 'Мои коты', text, url: link }); return; } catch (err) {
      if (err.name === 'AbortError') return; // человек закрыл меню
    }
  }
  try {
    await navigator.clipboard.writeText(link);
    $('invite-status').textContent = `Ссылка скопирована, отправь её: ${link}`;
  } catch {
    $('invite-status').textContent = `Отправь эту ссылку: ${link}`;
  }
};

// Экран для того, кто открыл ссылку-приглашение
async function openJoin(catId, code) {
  show('join', 'Приглашение');
  const text = $('join-text');
  if (!cloud) { text.textContent = 'Нет связи с облаком. Проверь интернет и открой ссылку ещё раз.'; return; }
  $('join-btn').hidden = !!cloud.user;
  if (!cloud.user) {
    text.textContent = 'Тебя пригласили вместе вести кота. Войди через Google, и кот появится в твоём списке.';
    return;
  }
  text.textContent = 'Подключаемся к коту…';
  try {
    await cloud.join(catId, code);
    location.hash = `cat/${catId}`;
  } catch (err) {
    console.error(err);
    text.textContent = 'Не получилось: ссылка устарела или неверная. Попроси прислать новую.';
  }
}
$('join-btn').onclick = () => cloud.signIn().catch((err) => ($('join-text').textContent = `Не получилось войти: ${err.message}`));

refresh();
