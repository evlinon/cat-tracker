// Этап 5: сканер заключения ветеринара.
// Шаг 1 — recognize(): достаёт текст из фото прямо в браузере (библиотека Tesseract.js).
// Шаг 2 — parseVisit(): раскладывает текст по полям простыми правилами.
// Позже шаг 1 или 2 можно заменить на Claude, остальной код не изменится.

import { shrinkPhoto } from './cats.js';

const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

// Библиотека большая, поэтому загружаем её только при первом скане
let loading = null;
function loadTesseract() {
  loading ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = TESSERACT_URL;
    s.onload = () => resolve(window.Tesseract);
    s.onerror = () => { loading = null; reject(new Error('Не удалось загрузить распознавание. Нужен интернет.')); };
    document.head.append(s);
  });
  return loading;
}

// Что делает библиотека — по-русски, чтобы было видно, что она не зависла
const STEPS = {
  'loading tesseract core': 'Загружаю распознавание…',
  'initializing tesseract': 'Запускаю распознавание…',
  'loading language traineddata': 'Скачиваю русский язык (только в первый раз)…',
  'initializing api': 'Готовлюсь читать…',
};
const TIME_LIMIT = 120; // секунд, потом сдаёмся и говорим об этом

// Фото → текст. onStatus получает строку вроде «Читаю текст: 40%».
export async function recognize(file, onStatus = () => {}) {
  onStatus('Загружаю распознавание…');
  const Tesseract = await loadTesseract();
  // Фото с телефона огромное (4000 px и больше), а для текста хватает 1600 px.
  // Маленькое фото читается в несколько раз быстрее.
  const image = await shrinkPhoto(file, 1600);
  const job = Tesseract.recognize(image, 'rus+eng', {
    logger: (m) => {
      if (m.status === 'recognizing text') onStatus(`Читаю текст: ${Math.round(m.progress * 100)}%`);
      else if (STEPS[m.status]) onStatus(STEPS[m.status]);
    },
  });
  const timeout = new Promise((_, reject) => setTimeout(
    () => reject(new Error('Распознавание идёт слишком долго. Попробуй фото поближе и при хорошем свете.')),
    TIME_LIMIT * 1000));
  const { data } = await Promise.race([job, timeout]);
  return data.text;
}

// ---------- Правила ----------
const MONTHS = ['январ', 'феврал', 'март', 'апрел', 'ма', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];
const pad = (n) => String(n).padStart(2, '0');

// Все даты в тексте: «12.03.2026», «12/03/26», «12 марта 2026»
function findDates(text) {
  const found = [];
  for (const m of text.matchAll(/(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})/g)) {
    found.push({ at: m.index, d: +m[1], mo: +m[2], y: +m[3] });
  }
  for (const m of text.matchAll(/(\d{1,2})\s+([а-яё]+)\s+(\d{4})/gi)) {
    const mo = MONTHS.findIndex((p) => m[2].toLowerCase().startsWith(p)) + 1;
    if (mo) found.push({ at: m.index, d: +m[1], mo, y: +m[3] });
  }
  return found
    .map((x) => ({ at: x.at, value: `${x.y < 100 ? 2000 + x.y : x.y}-${pad(x.mo)}-${pad(x.d)}` }))
    .filter((x) => x.value >= '2000' && x.value.slice(5, 7) <= '12' && x.value.slice(8) <= '31')
    .sort((a, b) => a.at - b.at);
}

// Текст после слова-метки, например «Причина: осмотр» → «осмотр»
function after(text, words) {
  const m = text.match(new RegExp(`(?:${words})[а-яё.]*(?:[^:\\n]{0,25}:)?\\s*(.+)`, 'i'));
  return m ? m[1].trim() : '';
}

const VACCINES = /(нобивак|nobivac|мультифел|пуревакс|purevax|фелоцел|felocell|рабизин|rabisin|бешенств)[^\n,;]*/i;

// Текст → поля визита. Чего нет в тексте, остаётся пустым.
export function parseVisit(text) {
  const d = new Date(); // сегодня по местному времени, не по Гринвичу
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.length > 2);
  const dates = findDates(text);
  const past = dates.filter((d) => d.value <= today);
  const future = dates.filter((d) => d.value > today);

  const result = {
    date: past[0]?.value || '',
    clinic: lines.find((l) => /клиник|ветцентр|вет\.? ?центр|госпитал|ветеринарн|ооо|ип /i.test(l)) || '',
    reason: after(text, 'причина|жалоб|цель визита|повод'),
    // заключение: всё, что идёт после «Заключение / Диагноз / Рекомендации»
    notes: (text.match(/(заключени|диагноз|рекомендаци)[\s\S]*/i)?.[0] || text).replace(/^заключени[ея]\s*:?\s*/i, '').trim(),
    weight: null,
    vaccine: null,
  };
  const doctor = after(text, 'врач|доктор');
  if (doctor && !result.clinic.includes(doctor)) result.clinic = [result.clinic, doctor].filter(Boolean).join(', ');

  const w = text.match(/(?:вес|масса)[^\d\n]{0,15}(\d{1,2}(?:[.,]\d{1,3})?)/i) || text.match(/(\d{1,2}[.,]\d{1,3})\s*кг/i);
  const kg = w && Number(w[1].replace(',', '.'));
  if (kg > 0.1 && kg < 30) result.weight = { kg, date: result.date || today };

  // прививка: сначала ищем известные вакцины, потом просто слово «вакцинация»
  const title = text.match(VACCINES)?.[0] || after(text, 'вакцинаци|привив');
  if (title) result.vaccine = { title: title.slice(0, 60), date: result.date || today, nextDate: future[0]?.value || '' };

  return result;
}
