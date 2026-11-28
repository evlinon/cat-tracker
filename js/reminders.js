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
  const d = daysUntil(item.due);
  if (item.type === 'food') {
    return d <= 0 ? 'Пачка, наверное, уже закончилась' : `Пачка закончится примерно ${formatDate(item.due)}`;
  }
  if (d < 0) return `Просрочено на ${-d} дн.`;
  if (d === 0) return 'Сегодня';
  return `Через ${d} дн., ${formatDate(item.due)}`;
}

// Рисуем блок «Скоро». onChange — что сделать после нажатия «Сделано».
export async function renderUpcoming(box, cats, onChange) {
  const items = (await Promise.all(cats.map(collect))).flat()
    .sort((a, b) => a.due.localeCompare(b.due));
  box.innerHTML = '';
  if (!items.length) return;

  box.insertAdjacentHTML('beforeend', '<h3 class="section-title">Скоро</h3><ul class="reminders"></ul>');
  const list = box.querySelector('ul');
  for (const item of items) {
    const d = daysUntil(item.due);
    const li = document.createElement('li');
    li.className = `reminder ${d <= 0 ? 'red' : d <= 7 ? 'soon' : ''}`;
    li.innerHTML = `<div class="reminder-text"><strong></strong><small></small></div>
      <button class="mini-btn" data-act="cal" aria-label="Добавить в календарь">📅</button>`;
    li.querySelector('strong').textContent = `${item.cat.name}: ${item.title}`;
    li.querySelector('small').textContent = whenText(item);

    // Кнопка «готово»: для процедуры — «Сделано», для корма — «Купили»
    if (item.type !== 'vaccine') {
      const done = document.createElement('button');
      done.className = 'mini-btn';
      done.textContent = item.type === 'food' ? 'Купили' : 'Сделано';
      done.onclick = async () => {
        const newId = await markDone(item);
        // если дату следующего раза указывают вручную — сразу спрашиваем новую
        if (item.entry.repeatMode === 'date') location.hash = `entry/${item.cat.id}/routine/${newId}`;
        else onChange();
      };
      li.append(done);
    }
    li.querySelector('[data-act=cal]').onclick = () => addToCalendar(item);
    li.querySelector('.reminder-text').onclick = () =>
      (location.hash = `health/${item.cat.id}/${item.type}`);
    list.append(li);
  }
}

// «Сделано сегодня»: процедура — новая запись с сегодняшней датой
// (история сохраняется), корм — новая пачка куплена сегодня.
function markDone(item) {
  const today = health.isoDate(new Date());
  if (item.type === 'food') return health.saveEntry({ ...item.entry, packDate: today });
  const { id, ...copy } = item.entry; // id убираем, чтобы создалась новая запись
  return health.saveEntry({ ...copy, date: today, nextDate: copy.repeatMode === 'date' ? '' : copy.nextDate });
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
  const rrule = item.type === 'routine' && e.repeatMode !== 'date'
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
