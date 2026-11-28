// Всё, что касается котов: создание, подсчёт возраста, сжатие фото.
import * as storage from './storage.js';

export const listCats = async () =>
  (await storage.getAll('cats')).sort((a, b) => a.name.localeCompare(b.name, 'ru'));

export const getCat = (id) => storage.getOne('cats', id);
export const deleteCat = (id) => storage.remove('cats', id);

export function saveCat(data) {
  const cat = {
    id: data.id || crypto.randomUUID(), // уникальный номер кота
    name: data.name.trim(),
    birthDate: data.birthDate || '',     // строка вида 2023-05-14
    breed: (data.breed || '').trim(),
    photo: data.photo || '',             // картинка в виде текста (data URL)
    forbidden: (data.forbidden || '').trim(), // аллергии и запреты
    birthApprox: !!data.birthApprox,
    lifestyle: data.lifestyle || 'neutered', // для нормы корма, см. food.js     // true — дата посчитана из примерного возраста
  };
  return storage.save('cats', cat).then(() => cat);
}

// Русские окончания: 1 год, 2 года, 5 лет
function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// Возраст по дате рождения, например «2 года 3 месяца»
export function ageText(birthDate, today = new Date()) {
  if (!birthDate) return '';
  const birth = new Date(birthDate + 'T00:00:00');
  if (birth > today) return 'ещё не родился';

  let months = (today.getFullYear() - birth.getFullYear()) * 12
             + (today.getMonth() - birth.getMonth());
  if (today.getDate() < birth.getDate()) months--;

  if (months < 1) {
    const days = Math.floor((today - birth) / 86400000);
    return `${days} ${plural(days, 'день', 'дня', 'дней')}`;
  }

  const y = Math.floor(months / 12), m = months % 12;
  const parts = [];
  if (y) parts.push(`${y} ${plural(y, 'год', 'года', 'лет')}`);
  if (m) parts.push(`${m} ${plural(m, 'месяц', 'месяца', 'месяцев')}`);
  return parts.join(' ');
}

// Возраст в годах и месяцах → примерная дата рождения.
// Храним дату, поэтому примерный возраст тоже «растёт» сам.
export function birthFromAge(years, months) {
  const d = new Date();
  d.setMonth(d.getMonth() - (Number(years) || 0) * 12 - (Number(months) || 0));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Обратно: дата рождения → полных лет и месяцев
export function ageParts(birthDate) {
  const b = new Date(birthDate + 'T00:00:00'), t = new Date();
  let m = (t.getFullYear() - b.getFullYear()) * 12 + t.getMonth() - b.getMonth();
  if (t.getDate() < b.getDate()) m--;
  return { years: Math.floor(m / 12), months: m % 12 };
}

// Фото с телефона весит несколько мегабайт. Уменьшаем его,
// чтобы быстро обрабатывалось (нужно сканеру заключений).
export function shrinkPhoto(file, maxSize = 600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

// Дата по-русски: «10 августа 2023 г.»
export const formatDate = (d) =>
  new Date(d + 'T00:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
