// Резервная копия: все данные (коты с фото и все записи) одним текстом JSON.
// Нужна, чтобы перенести данные на другой телефон или в другой браузер:
// данные хранятся в браузере, и у каждого адреса сайта они свои.
import * as storage from './storage.js';

const STORES = ['cats', 'health'];

// Собираем всё в один объект и превращаем в текст
export async function exportText() {
  const data = { app: 'moi-koty', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) data[s] = await storage.getAll(s);
  return JSON.stringify(data);
}

// Загружаем текст обратно. Записи с тем же id заменяются, остальные
// добавляются — то, что уже есть в приложении, не удаляется.
export async function importText(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Это не похоже на резервную копию: текст не читается.'); }
  if (data?.app !== 'moi-koty') throw new Error('Это не резервная копия приложения «Мои коты».');
  const counts = {};
  for (const s of STORES) {
    const items = Array.isArray(data[s]) ? data[s] : [];
    for (const item of items) if (item?.id) await storage.save(s, item);
    counts[s] = items.length;
  }
  return counts;
}

// Подключаем кнопки экрана «Резервная копия»
export function setupBackup($) {
  const status = (text) => ($('backup-status').textContent = text);

  // Скачать файл. В некоторых местах (например, в предпросмотре Claude)
  // скачивание запрещено — тогда поможет кнопка «Скопировать».
  $('backup-download').onclick = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([await exportText()], { type: 'application/json' }));
    a.download = `moi-koty-${new Date().toLocaleDateString('sv')}.json`; // 2026-11-28 по местному времени
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    status('Если файл не скачался, нажми «Скопировать как текст».');
  };

  $('backup-copy').onclick = async () => {
    const text = await exportText();
    $('backup-text').value = text;
    $('backup-text').hidden = false;
    try {
      await navigator.clipboard.writeText(text);
      status('Скопировано! Теперь открой новый сайт → «Резервная копия» → вставь текст в поле ниже и нажми «Загрузить из текста».');
    } catch {
      // буфер обмена недоступен — выделяем текст, чтобы скопировать вручную
      $('backup-text').select();
      status('Не получилось скопировать автоматически. Текст выделен в поле — скопируй его вручную.');
    }
  };

  async function load(text) {
    try {
      const c = await importText(text);
      status(`Готово! Загружено котов: ${c.cats}, записей: ${c.health}.`);
      $('restore-text').value = '';
    } catch (err) {
      status(err.message);
    }
  }
  $('restore-file').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) await load(await file.text());
  };
  $('restore-paste').onclick = () => load($('restore-text').value.trim());
}
