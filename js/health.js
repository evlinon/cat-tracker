// Журнал: прививки, визиты к ветеринару, вес и корма.
// Все записи лежат в одном хранилище 'health', вид записи — в поле type.
import * as storage from './storage.js';
import { formatDate } from './cats.js';
import { repeatText } from './repeat.js';

// Варианты для выпадающих списков в анкете корма
const KINDS = [
  { value: '', label: '—' },
  { value: 'dry', label: 'Сухой' },
  { value: 'wet', label: 'Влажный' },
  { value: 'natural', label: 'Натуральный' },
  { value: 'treat', label: 'Лакомство' },
];
const RATINGS = [
  { value: '', label: '—' },
  { value: 'like', label: '👍 Нравится' },
  { value: 'meh', label: '😐 Ест без охоты' },
  { value: 'refuse', label: '👎 Не ест' },
  { value: 'bad', label: '⚠️ Плохая реакция' },
];
// Категории планов: помогают не думать, «процедура это или врач»
export const CATEGORIES = [
  { value: 'doctor', label: '🩺 Врач' },
  { value: 'care', label: '✂️ Уход' },
  { value: 'shop', label: '🛒 Покупки' },
  { value: 'other', label: '📌 Другое' },
];
// пустое значение («—») в списке записей не показываем
const labelOf = (list, v) => (v ? list.find((o) => o.value === v)?.label || '' : '');

// Описание видов записей. Анкета строится по этому списку полей,
// поэтому новый вид записи (например, «лекарства») добавляется здесь.
// section — в каком разделе карточки кота стоит плитка.
export const TYPES = {
  vaccine: {
    section: 'health', title: 'Прививки', icon: '💉', one: 'Прививка',
    fields: [
      { key: 'title', label: 'Название *', type: 'text', required: true, placeholder: 'Например, комплексная' },
      // «уже делали» — дата прививки, «ещё не делали» — дата первой (см. repeat.js)
      { key: 'when', type: 'when', done: 'Дата прививки *', first: 'Запланировать на *' },
      { key: 'nextDate', label: 'Следующая прививка', type: 'date', allowFuture: true, onlyDone: true },
    ],
  },
  visit: {
    section: 'health', title: 'Визиты к ветеринару', icon: '🩺', one: 'Визит',
    fields: [
      { key: 'date', label: 'Дата *', type: 'date', required: true },
      { key: 'clinic', label: 'Клиника или врач', type: 'text' },
      { key: 'reason', label: 'Причина', type: 'text', placeholder: 'Например, осмотр' },
      { key: 'notes', label: 'Заключение', type: 'textarea' },
    ],
  },
  weight: {
    section: 'health', title: 'Вес', icon: '⚖️', one: 'Вес',
    fields: [
      { key: 'date', label: 'Дата *', type: 'date', required: true },
      { key: 'kg', label: 'Вес, кг *', type: 'number', required: true, step: '0.01', min: '0.1', max: '30' },
    ],
  },
  // Этап 3: корма. Корм без даты окончания — тот, что кот ест сейчас.
  food: {
    section: 'food', title: 'Корма', icon: '🍽️', one: 'Корм',
    fields: [
      { key: 'name', label: 'Корм *', type: 'text', required: true, placeholder: 'Например, Purina Pro Plan Sterilised' },
      { key: 'kind', label: 'Тип', type: 'select', options: KINDS },
      { key: 'date', label: 'Начали давать *', type: 'date', required: true },
      { key: 'endDate', label: 'Перестали давать', type: 'date', hint: 'Оставь пустым, если кот ест его сейчас' },
      { key: 'rating', label: 'Как зашёл', type: 'select', options: RATINGS },
      { key: 'scheme', label: 'Схема кормления', type: 'text', placeholder: 'Например, утром и вечером по 40 г' },
      { key: 'kcal', label: 'Калорийность, ккал на 100 г', type: 'number', step: '1', min: '1', max: '1000', hint: 'Есть на упаковке. Нужна, чтобы посчитать граммы в день' },
      // Этап 4: когда пачка закончится, корм появится в блоке «Скоро»
      { key: 'packDate', label: 'Купили пачку', type: 'date' },
      { key: 'packDays', label: 'Пачки хватает примерно на, дней', type: 'number', step: '1', min: '1', max: '365', hint: 'Напомним за 5 дней до конца пачки' },
      { key: 'notes', label: 'Заметки', type: 'textarea', placeholder: 'Например, после него чесался' },
    ],
  },
  // Планы: разовые дела «на потом» — кастрация, груминг, купить переноску.
  // Дата и категория необязательны. Сделанный план остаётся в истории.
  plan: {
    section: 'health', title: 'Планы', icon: '📋', one: 'План',
    description: 'Разовые дела на будущее: кастрация, груминг, купить переноску, сдать анализы. Дата не обязательна — план без даты будет в «Скоро» в разделе «Когда-нибудь». Регулярное (блохи, глистогонное, когти) удобнее вести в «Процедурах».',
    emptyHint: 'Кастрация, груминг, покупки — всё, что предстоит',
    fields: [
      { key: 'title', label: 'Что предстоит *', type: 'text', required: true, placeholder: 'Например, кастрация, груминг, купить переноску' },
      { key: 'date', label: 'Когда (если знаешь)', type: 'date', allowFuture: true },
      { key: 'category', label: 'Категория', type: 'chips', options: CATEGORIES },
      { key: 'notes', label: 'Заметки', type: 'textarea', placeholder: 'Например, клиника на Ленина, спросить про наркоз' },
    ],
  },
  // Этап 4: регулярные процедуры. Следующая дата = последний раз + интервал
  // или просто указанная дата следующего раза.
  routine: {
    section: 'health', title: 'Процедуры', icon: '🗓️', one: 'Процедура',
    // Описание показываем над списком и на пустой плитке
    description: 'Регулярные дела по уходу, которые легко забыть: обработка от блох и клещей, глистогонное, стрижка когтей, чистка ушей. Укажи, когда делала в последний раз (или когда сделать впервые) и как часто повторять, — приложение напомнит в блоке «Скоро» на главном экране.',
    emptyHint: 'Блохи, глистогонное, когти — напомним вовремя',
    fields: [
      { key: 'title', label: 'Что делаем *', type: 'text', required: true, placeholder: 'Например, обработка от блох и клещей' },
      // «уже делали / ещё не делали», дата и «каждые N…» или «дата следующего раза» — см. repeat.js
      { key: 'repeat', type: 'repeat' },
      { key: 'notes', label: 'Заметки', type: 'textarea', placeholder: 'Например, капли Bravecto' },
    ],
  },
};

// ---------- Работа с данными ----------
// Записи кота одного вида, новые сверху
export async function listEntries(catId, type) {
  const all = await storage.getByIndex('health', 'catId', catId);
  return all.filter((e) => e.type === type).sort((a, b) => b.date.localeCompare(a.date));
}

export const getEntry = (id) => storage.getOne('health', id);
export const deleteEntry = (id) => storage.remove('health', id);

// Возвращает id записи (в облаке storage.save ничего не возвращает)
export async function saveEntry(entry) {
  const item = { ...entry, id: entry.id || crypto.randomUUID() };
  if (item.type === 'weight') item.kg = Number(item.kg);
  if (item.type === 'food') item.kcal = item.kcal ? Number(item.kcal) : '';
  if (item.type === 'routine') item.every = Number(item.every) || '';
  if (item.type === 'routine' || item.type === 'vaccine') {
    // Запланировано впервые: для сортировки считаем датой записи дату первого раза
    if (item.planned === 'yes') { item.date = item.firstDate; if (item.type === 'vaccine') item.nextDate = ''; }
    else { item.planned = ''; item.firstDate = ''; }
  }
  await storage.save('health', item);
  return item.id;
}

// Когда удаляем кота, удаляем и его записи
export async function deleteAllForCat(catId) {
  for (const e of await storage.getByIndex('health', 'catId', catId)) await deleteEntry(e.id);
}

// ---------- Подсчёты ----------
const kg = (n) => `${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} кг`;

function daysUntil(date) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return Math.round((new Date(date + 'T00:00:00') - today) / 86400000);
}

// Статус следующей прививки: просрочена (red), скоро (soon) или нормально
export function nextDateStatus(nextDate) {
  if (!nextDate) return null;
  const d = daysUntil(nextDate);
  if (d < 0) return { level: 'red', text: `Просрочена с ${formatDate(nextDate)}` };
  if (d === 0) return { level: 'red', text: 'Следующая — сегодня' };
  if (d <= 30) return { level: 'soon', text: `Следующая через ${d} дн. (${formatDate(nextDate)})` };
  return { level: 'ok', text: `Следующая ${formatDate(nextDate)}` };
}

// Дата в виде строки 2026-12-07 по местному времени
export const isoDate = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Прибавить к дате n дней, недель или месяцев
export function addInterval(date, n, unit) {
  const d = new Date(date + 'T00:00:00');
  if (unit === 'days') d.setDate(d.getDate() + n);
  else if (unit === 'weeks') d.setDate(d.getDate() + n * 7);
  else d.setMonth(d.getMonth() + n);
  return isoDate(d);
}

// Когда следующий раз: у прививки дата указана; у процедуры
// либо указана, либо считается «последний раз + интервал»
export function nextDue(e) {
  if (e.planned === 'yes') return e.firstDate; // ещё не делали — ждём первый раз
  if (e.type !== 'routine') return e.nextDate;
  if (e.repeatMode === 'none') return ''; // разовая: сделали — и больше не напоминаем
  return e.repeatMode !== 'date' ? addInterval(e.date, e.every, e.unit) : e.nextDate;
}

// Для каждого названия берём только последнюю запись:
// старая просроченная уже не важна, если сделали повторно.
// entries должны быть отсортированы от новых к старым.
export function latestPerTitle(entries) {
  const latest = new Map();
  for (const e of entries) if (!latest.has(e.title.toLowerCase())) latest.set(e.title.toLowerCase(), e);
  return [...latest.values()];
}

// Статус: у запланированной впервые пишем «Первый раз…» вместо «Следующая…»
function plannedStatus(e) {
  const st = nextDateStatus(nextDue(e));
  if (st && e.planned === 'yes') st.text = st.text.replace('Следующая', 'Первый раз');
  return st;
}

// Ближайшая следующая дата среди прививок или процедур
function nearestDue(entries) {
  return latestPerTitle(entries).filter(nextDue)
    .sort((a, b) => nextDue(a).localeCompare(nextDue(b)))[0];
}

// Короткая сводка для плитки в карточке кота
export function tileSummary(type, entries) {
  if (!entries.length) return { main: 'Нет записей', sub: TYPES[type].emptyHint || 'Нажми, чтобы добавить' };
  const last = entries[0];
  if (type === 'vaccine' || type === 'routine') {
    const next = nearestDue(entries);
    const st = next && plannedStatus(next);
    return { main: next ? next.title : last.title, sub: st ? st.text : `Сделано ${formatDate(last.date)}`, level: st?.level };
  }
  if (type === 'visit') return { main: formatDate(last.date), sub: last.reason || last.clinic || '' };
  if (type === 'plan') {
    const open = entries.filter((e) => e.done !== 'yes');
    if (!open.length) return { main: 'Всё сделано', sub: 'Нажми, чтобы добавить новый план' };
    const dated = open.filter((e) => e.date).sort((a, b) => a.date.localeCompare(b.date));
    const first = dated[0] || open[0];
    const st = first.date && nextDateStatus(first.date);
    return { main: first.title, sub: `${open.length > 1 ? `Всего планов: ${open.length}. ` : ''}${first.date ? formatDate(first.date) : 'Когда-нибудь'}`, level: st?.level === 'ok' ? null : st?.level };
  }
  if (type === 'food') {
    const now = currentFoods(entries);
    if (!now.length) return { main: 'Сейчас ничего не отмечено', sub: `История: ${entries.length} корм.` };
    return {
      main: now.map((f) => f.name).join(', '),
      sub: now.map((f) => f.scheme).filter(Boolean).join('; ') || 'Ест сейчас',
      level: now.some((f) => f.rating === 'bad') ? 'red' : null,
    };
  }
  const prev = entries[1];
  const diff = prev ? last.kg - prev.kg : 0;
  const diffText = prev && diff ? ` (${diff > 0 ? '+' : '−'}${kg(Math.abs(Math.round(diff * 100) / 100))})` : '';
  return { main: kg(last.kg) + diffText, sub: `от ${formatDate(last.date)}` };
}

// Строка в списке записей. all — все записи этого вида:
// если прививку уже сделали повторно, старая запись не «просрочена».
export function entryText(type, e, all = []) {
  if (type === 'vaccine') {
    const redone = all.some((o) => o !== e && o.title.toLowerCase() === e.title.toLowerCase() && o.date > e.date);
    if (e.planned === 'yes') return { main: e.title, sub: 'Ещё не делали', status: plannedStatus(e) };
    return { main: e.title, sub: formatDate(e.date), status: redone ? null : nextDateStatus(e.nextDate) };
  }
  if (type === 'routine') {
    const redone = all.some((o) => o !== e && o.title.toLowerCase() === e.title.toLowerCase() && o.date > e.date);
    const done = e.planned === 'yes' ? 'Ещё не делали, потом' : `Сделано ${formatDate(e.date)} ·`;
    return { main: e.title, sub: `${done} ${repeatText(e, formatDate)}`, status: redone ? null : plannedStatus(e), notes: e.notes };
  }
  if (type === 'visit') return { main: formatDate(e.date), sub: [e.reason, e.clinic].filter(Boolean).join(' · '), notes: e.notes };
  if (type === 'plan') {
    const when = e.done === 'yes' ? `✓ Сделано ${formatDate(e.doneDate)}` : e.date ? formatDate(e.date) : 'Когда-нибудь';
    const st = e.done !== 'yes' && e.date ? nextDateStatus(e.date) : null;
    return { main: e.title, sub: [labelOf(CATEGORIES, e.category), when].filter(Boolean).join(' · '), status: st && { ...st, text: st.text.replace('Следующая', 'Срок') }, notes: e.notes };
  }
  if (type === 'food') {
    const period = e.endDate ? `${formatDate(e.date)} — ${formatDate(e.endDate)}` : `ест сейчас, с ${formatDate(e.date)}`;
    const rating = labelOf(RATINGS, e.rating);
    return {
      main: e.name,
      sub: [labelOf(KINDS, e.kind), period, e.scheme].filter(Boolean).join(' · '),
      status: rating ? { level: { bad: 'red', refuse: 'soon' }[e.rating] || '', text: rating } : null,
      notes: e.notes,
    };
  }
  return { main: kg(e.kg), sub: formatDate(e.date) };
}

// Корма, которые кот ест сейчас (без даты окончания)
export const currentFoods = (entries) => entries.filter((e) => !e.endDate);

// ---------- График веса ----------
// Рисуем сами в SVG: это простая картинка из линий и точек.
export function weightChart(entries) {
  const pts = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  if (pts.length < 2) return '';
  const W = 320, H = 150, L = 40, R = 12, T = 12, B = 24; // размеры и отступы
  const t = pts.map((p) => new Date(p.date).getTime());
  const v = pts.map((p) => p.kg);
  let lo = Math.min(...v), hi = Math.max(...v);
  if (hi - lo < 0.5) { lo -= 0.25; hi += 0.25; } // чтобы ровная линия не была на краю
  const x = (i) => L + ((t[i] - t[0]) / (t.at(-1) - t[0] || 1)) * (W - L - R);
  const y = (val) => T + (1 - (val - lo) / (hi - lo)) * (H - T - B);
  const line = pts.map((_, i) => `${x(i).toFixed(1)},${y(v[i]).toFixed(1)}`).join(' ');
  const dots = pts.map((_, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(v[i]).toFixed(1)}" r="4"/>`).join('');
  const num = (n) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  const short = (d) => new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="График веса">
    <line class="grid" x1="${L}" x2="${W - R}" y1="${y(hi)}" y2="${y(hi)}"/>
    <line class="grid" x1="${L}" x2="${W - R}" y1="${y(lo)}" y2="${y(lo)}"/>
    <text x="${L - 6}" y="${y(hi) + 4}" text-anchor="end">${num(hi)}</text>
    <text x="${L - 6}" y="${y(lo) + 4}" text-anchor="end">${num(lo)}</text>
    <text x="${L}" y="${H - 6}">${short(pts[0].date)}</text>
    <text x="${W - R}" y="${H - 6}" text-anchor="end">${short(pts.at(-1).date)}</text>
    <polyline points="${line}"/>${dots}
  </svg>`;
}
