// Этап 4: напоминания.
// Собираем ближайшие дела по всем котам в блок «Скоро» на главном экране
// и умеем добавить событие в календарь телефона (файл .ics).
import * as health from './health.js';
import { formatDate } from './cats.js';

const DAYS_AHEAD = 30; // прививки и процедуры показываем за 30 дней
const FOOD_DAYS_AHEAD = 5; // о корме напоминаем за 5 дней

function daysUntil(date) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(date + 'T00:00:00') - today) / 86400000);
}

// Все ближайшие дела одного кота
async function collect(cat) {
  const items = [];
  for (const type of ['vaccine', 'routine']) {
    const entries = await health.listEntries(cat.id, type);
    for (const e of health.latestPerTitle(entries)) {
      const due = health.nextDue(e);
      if (due && daysUntil(due) <= DAYS_AHEAD) {
        items.push({ cat, type, entry: e, due, title: type === 'vaccine' ? `${e.title} (прививка)` : e.title });
      }
    }
  }
  // Планы: с датой — в общий список (если скоро), без даты или нескоро — в «Когда-нибудь»
  for (const e of await health.listEntries(cat.id, 'plan')) {
    if (e.done === 'yes') continue;
    const icon = (health.CATEGORIES.find((c) => c.value === e.category)?.label || '').split(' ')[0];
    const title = icon ? `${icon} ${e.title}` : e.title;
    if (e.date && daysUntil(e.date) <= DAYS_AHEAD) items.push({ cat, type: 'plan', entry: e, due: e.date, title });
    else items.push({ cat, type: 'plan', entry: e, due: '', later: true, title });
  }
  // Пора взвеситься: последнему весу больше месяца
  const [lastWeight] = await health.listEntries(cat.id, 'weight');
  if (lastWeight) {
    const due = health.addInterval(lastWeight.date, 1, 'months');
    if (daysUntil(due) <= 0) items.push({ cat, type: 'weight', entry: lastWeight, due, title: 'пора взвесить' });
  }
  const foods = health.currentFoods(await health.listEntries(cat.id, 'food'));
  for (const f of foods) {
    if (!f.packDate || !f.packDays) continue;
    const due = health.addInterval(f.packDate, Number(f.packDays), 'days');
    if (daysUntil(due) <= FOOD_DAYS_AHEAD) items.push({ cat, type: 'food', entry: f, due, title: `заканчивается ${f.name}` });
  }
  return items;
}

// «через 3 дн.», «сегодня», «просрочено на 2 дн.»
function whenText(item) {
  if (item.later) return item.entry.date ? formatDate(item.entry.date) : 'Без даты';
  const d = daysUntil(item.due);
  if (item.type === 'food') {
    return d <= 0 ? 'Пачка, наверное, уже закончилась' : `Пачка закончится примерно ${formatDate(item.due)}`;
  }
  if (item.type === 'weight') return `Взвешивали ${formatDate(item.entry.date)}`;
  if (d < 0) return `Просрочено на ${-d} дн.`;
  if (d === 0) return 'Сегодня';
  return `Через ${d} дн., ${formatDate(item.due)}`;
}

// Рисуем блок «Скоро». onChange — что сделать после нажатия «Сделано».
export async function renderUpcoming(box, cats, onChange) {
  const all = (await Promise.all(cats.map(collect))).flat();
  const items = all.filter((i) => !i.later).sort((a, b) => a.due.localeCompare(b.due));
  const later = all.filter((i) => i.later)
    .sort((a, b) => (a.entry.date || '9').localeCompare(b.entry.date || '9'));
  box.innerHTML = '';
  if (!cats.length) return;

  box.insertAdjacentHTML('beforeend', `<h3 class="section-title">Скоро</h3><ul class="reminders"></ul>
    <h4 class="later-title" hidden>Когда-нибудь</h4><ul class="reminders later"></ul>
    <div class="plan-add"><button class="link-btn">+ Запланировать</button></div>`);
  const [list, laterList] = box.querySelectorAll('ul');
  box.querySelector('.later-title').hidden = !later.length;
  addPlanButton(box.querySelector('.plan-add'), cats);
  for (const item of [...items, ...later]) {
    const d = item.due ? daysUntil(item.due) : 999;
    const li = document.createElement('li');
    li.className = `reminder ${d <= 0 ? 'red' : d <= 7 ? 'soon' : ''}`;
    li.innerHTML = `<div class="reminder-text"><strong></strong><small></small></div>
      <button class="mini-btn" data-act="cal" aria-label="Добавить в календарь">📅</button>`;
    li.querySelector('strong').textContent = `${item.cat.name}: ${item.title}`;
    li.querySelector('small').textContent = whenText(item);

    // Кнопка «готово»: для процедуры — «Сделано», для корма — «Купили»,
    // для прививки — только если её ещё ни разу не делали
    if (item.type === 'weight') {
      // «Взвесить» просто открывает анкету нового веса
      const weigh = document.createElement('button');
      weigh.className = 'mini-btn';
      weigh.textContent = 'Взвесить';
      weigh.onclick = () => (location.hash = `entry/${item.cat.id}/weight`);
      li.append(weigh);
    } else if (item.type !== 'vaccine' || item.entry.planned === 'yes') {
      const done = document.createElement('button');
      done.className = 'mini-btn';
      done.textContent = item.type === 'food' ? 'Купили' : 'Сделано';
      // Сначала спрашиваем прямо в строке, чтобы случайное нажатие ничего не меняло
      done.onclick = () => askSure(li, item, async () => {
        const newId = await markDone(item);
        // если дату следующего раза указывают вручную (и у прививки) — сразу спрашиваем новую
        if (item.entry.repeatMode === 'date' || item.type === 'vaccine') location.hash = `entry/${item.cat.id}/${item.type}/${newId}`;
        else {
          await onChange();
          showUndo(item, newId, onChange);
        }
      });
      li.append(done);
    }
    // в календарь можно добавить только дело с датой
    if (item.due) li.querySelector('[data-act=cal]').onclick = () => addToCalendar(item);
    else li.querySelector('[data-act=cal]').remove();
    li.querySelector('.reminder-text').onclick = () =>
      (location.hash = `health/${item.cat.id}/${item.type}`);
    (item.later ? laterList : list).append(li);
  }
}

// Строка напоминания превращается в вопрос «Точно?» с кнопками «Да» и «Нет».
// (Окно confirm() работает не везде, поэтому спрашиваем прямо на странице.)
function askSure(li, item, onYes) {
  const question = item.type === 'food' ? 'Купили новую пачку сегодня?' : 'Точно сделано сегодня?';
  const ask = document.createElement('div');
  ask.className = 'reminder-ask';
  ask.innerHTML = `<span></span>
    <button class="mini-btn" data-act="no">Нет</button>
    <button class="mini-btn mini-yes" data-act="yes">Да</button>`;
  ask.querySelector('span').textContent = `${item.cat.name}: ${question}`;
  const old = [...li.children];
  old.forEach((el) => (el.hidden = true));
  li.append(ask);
  ask.querySelector('[data-act=no]').onclick = () => { ask.remove(); old.forEach((el) => (el.hidden = false)); };
  ask.querySelector('[data-act=yes]').onclick = (e) => { e.target.disabled = true; onYes(); };
}

// После «Да» несколько секунд внизу видна плашка «Отменить»
let undoTimer = null;
function showUndo(item, newId, onChange) {
  document.querySelector('.toast')?.remove();
  clearTimeout(undoTimer);
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.innerHTML = '<span></span><button class="link-btn">Отменить</button>';
  toast.querySelector('span').textContent = item.type === 'food' ? 'Отмечено: новая пачка' : 'Отмечено: сделано сегодня';
  // план «Врач»: предлагаем сразу записать визит с этой датой
  if (item.type === 'plan' && item.entry.category === 'doctor') {
    const visit = document.createElement('button');
    visit.className = 'link-btn';
    visit.textContent = 'Записать';
    visit.onclick = () => {
      toast.remove();
      prefill = { type: 'visit', date: health.isoDate(new Date()), reason: item.entry.title };
      location.hash = `entry/${item.cat.id}/visit`;
    };
    toast.querySelector('span').textContent = 'Сделано. Записать как визит к врачу?';
    toast.querySelector('span').after(visit);
  }
  toast.querySelector('button:last-child').onclick = async () => {
    toast.remove();
    clearTimeout(undoTimer);
    // процедура — удаляем новую запись; корм и первый раз — возвращаем как было
    if (item.type === 'food' || item.type === 'plan' || item.entry.planned === 'yes') await health.saveEntry(item.entry);
    else await health.deleteEntry(newId);
    onChange();
  };
  document.body.append(toast);
  undoTimer = setTimeout(() => toast.remove(), item.type === 'plan' && item.entry.category === 'doctor' ? 10000 : 6000);
  // ушли на другой экран — плашка больше не нужна
  window.addEventListener('hashchange', () => toast.remove(), { once: true });
}

// «Сделано сегодня»: процедура — новая запись с сегодняшней датой
// (история сохраняется), корм — новая пачка куплена сегодня.
function markDone(item) {
  const today = health.isoDate(new Date());
  if (item.type === 'food') return health.saveEntry({ ...item.entry, packDate: today });
  // план: отмечаем сделанным, он уходит в историю
  if (item.type === 'plan') return health.saveEntry({ ...item.entry, done: 'yes', doneDate: today });
  // Запланированная впервые: та же запись становится «сделано сегодня»
  if (item.entry.planned === 'yes') return health.saveEntry({ ...item.entry, planned: '', date: today });
  const { id, ...copy } = item.entry; // id убираем, чтобы создалась новая запись
  return health.saveEntry({ ...copy, date: today, nextDate: copy.repeatMode === 'date' ? '' : copy.nextDate });
}

// Кнопка «+ Запланировать»: один кот — сразу анкета, несколько — «Для кого?»
function addPlanButton(box, cats) {
  const btn = box.querySelector('button');
  btn.onclick = () => {
    if (cats.length === 1) return (location.hash = `entry/${cats[0].id}/plan`);
    box.innerHTML = '<span class="plan-who">Для кого?</span>';
    for (const cat of cats) {
      const b = document.createElement('button');
      b.className = 'mini-btn';
      b.textContent = cat.name;
      b.onclick = () => (location.hash = `entry/${cat.id}/plan`);
      box.append(b);
    }
  };
}

// Заранее заполненные поля для следующей анкеты (визит из плана «Врач»)
let prefill = null;
export function takePrefill(type) {
  const p = prefill?.type === type ? prefill : null;
  prefill = null;
  return p;
}

// ---------- Календарь ----------
// .ics — общий формат событий. Календарь телефона открывает его
// и сам присылает уведомление: в 9:00 за 3 дня и в 9:00 в сам день.
const icsText = (s) => s.replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
const icsDate = (iso) => iso.replaceAll('-', '');

function buildIcs(item) {
  // Просроченное ставим на сегодня: событие в прошлом не напомнит
  const today = health.isoDate(new Date());
  const start = item.due < today ? today : item.due;
  const next = health.addInterval(start, 1, 'days'); // событие на весь день
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const e = item.entry;
  // Процедура повторяется: один раз добавила — календарь напоминает всегда
  const freq = { days: 'DAILY', weeks: 'WEEKLY', months: 'MONTHLY' }[e.unit] || 'MONTHLY';
  const rrule = item.type === 'routine' && !['date', 'none'].includes(e.repeatMode)
    ? [`RRULE:FREQ=${freq};INTERVAL=${e.every}`] : [];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Moi koty//RU', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${crypto.randomUUID()}@moi-koty`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(start)}`,
    `DTEND;VALUE=DATE:${icsDate(next)}`,
    ...rrule,
    `SUMMARY:${icsText(`🐱 ${item.cat.name}: ${item.title}`)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Напоминание', 'TRIGGER:-P2DT15H', 'END:VALARM',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Напоминание', 'TRIGGER:PT9H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function addToCalendar(item) {
  const text = buildIcs(item);
  // iPhone открывает событие сразу, если перейти по такой ссылке
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
    location.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(text);
    return;
  }
  // Android и компьютер: скачиваем файл, его можно открыть в календаре
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  a.download = 'napominanie.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
