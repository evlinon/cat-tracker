// Хранение данных. Всё сохранение собрано в этом файле:
// если человек вошёл через Google — данные в облаке (cloud.js),
// если не вошёл — в браузере этого телефона (IndexedDB), как раньше.
// Остальной код не знает, где лежат данные.

// Облако подключаем осторожно: если Firebase не загрузился
// (нет интернета при первом открытии), приложение работает как раньше.
export const cloud = await import('./cloud.js').catch((err) => {
  console.warn('Облако недоступно:', err);
  return null;
});
if (cloud) await cloud.ready;
const inCloud = () => !!cloud?.user;

const DB_NAME = 'cat-tracker';
const DB_VERSION = 2; // увеличиваем, когда добавляем новые «таблицы»

let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      // Вызывается при первом запуске и когда DB_VERSION выросла:
      // создаём недостающие «таблицы», старые данные не трогаем.
      req.onupgradeneeded = (e) => {
        const db = req.result;
        if (e.oldVersion < 1) db.createObjectStore('cats', { keyPath: 'id' });
        // Этап 2: записи о здоровье (прививки, визиты, вес).
        // Индекс catId позволяет быстро найти все записи одного кота.
        if (e.oldVersion < 2) {
          db.createObjectStore('health', { keyPath: 'id' }).createIndex('catId', 'catId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

// Маленький помощник: выполнить действие с хранилищем и дождаться результата
async function run(storeName, mode, action) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = action(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

const local = {
  getAll: (store) => run(store, 'readonly', (s) => s.getAll()),
  getOne: (store, id) => run(store, 'readonly', (s) => s.get(id)),
  save: (store, item) => run(store, 'readwrite', (s) => s.put(item)),
  remove: (store, id) => run(store, 'readwrite', (s) => s.delete(id)),
  getByIndex: (store, index, value) => run(store, 'readonly', (s) => s.index(index).getAll(value)),
};

const pick = () => (inCloud() ? cloud : local);
export const getAll = async (store) => pick().getAll(store);
export const getOne = async (store, id) => pick().getOne(store, id);
export const save = async (store, item) => pick().save(store, item);
export const remove = async (store, id) => pick().remove(store, id);
export const getByIndex = async (store, index, value) => pick().getByIndex(store, index, value);

// Первый вход на этом телефоне: копируем котов из браузера в облако.
// Кота, который уже есть в облаке (тот же id), не трогаем.
// Копия в браузере остаётся — она видна, если выйти из аккаунта.
// Возвращает, сколько котов перенесли.
export async function uploadLocal() {
  if (!inCloud()) return 0;
  const key = `uploaded-${cloud.user.uid}`;
  try { if (localStorage.getItem(key)) return 0; } catch {}
  let count = 0;
  for (const cat of await local.getAll('cats')) {
    if (cloud.getOne('cats', cat.id)) continue;
    cloud.save('cats', cat);
    for (const e of await local.getByIndex('health', 'catId', cat.id)) cloud.save('health', e);
    count++;
  }
  try { localStorage.setItem(key, '1'); } catch {}
  return count;
}
