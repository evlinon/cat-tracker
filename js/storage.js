// Хранение данных в браузере (IndexedDB).
// Всё сохранение собрано в этом файле: на этапе 6 заменим его на облако,
// а остальной код менять почти не придётся.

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

export const getAll = (store) => run(store, 'readonly', (s) => s.getAll());
export const getOne = (store, id) => run(store, 'readonly', (s) => s.get(id));
export const save = (store, item) => run(store, 'readwrite', (s) => s.put(item));
export const remove = (store, id) => run(store, 'readwrite', (s) => s.delete(id));
export const getByIndex = (store, index, value) =>
  run(store, 'readonly', (s) => s.index(index).getAll(value));
