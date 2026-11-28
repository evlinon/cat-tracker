// Облако (Firebase): вход через Google и общие данные котов.
// Когда человек вошёл, все его коты и их записи лежат в Firestore,
// а здесь мы держим их копию в памяти, чтобы экраны работали быстро.
// Firestore сам обновляет эту копию, если кто-то другой что-то поменял.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, collection, doc, query, where, onSnapshot, setDoc, deleteDoc,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
// persistentLocalCache: данные сохраняются и в телефоне, поэтому
// приложение работает без интернета, а изменения уходят в облако позже.
const db = initializeFirestore(app, { localCache: persistentLocalCache() });

export let user = null; // кто вошёл (null — никто)
const data = { cats: new Map(), health: new Map() };
let stopAll = () => {};
let changed = () => {};

// app.js передаёт сюда функцию «перерисовать экран»
export function onChange(fn) { changed = fn; }

// ready — обещание «уже понятно, вошёл ли человек, и коты загружены»
let markReady;
export const ready = new Promise((r) => (markReady = r));

onAuthStateChanged(auth, async (u) => {
  stopAll();
  data.cats.clear();
  data.health.clear();
  user = u;
  if (u) await listen(u.uid);
  markReady();
  changed();
});

// Слушаем котов, в списке members которых есть этот человек,
// и записи о здоровье каждого такого кота.
function listen(uid) {
  const healthStops = new Map();
  return new Promise((resolve) => {
    let first = true;
    const q = query(collection(db, 'cats'), where('members', 'array-contains', uid));
    const stopCats = onSnapshot(q, async (snap) => {
      const waits = [];
      for (const ch of snap.docChanges()) {
        const id = ch.doc.id;
        if (ch.type === 'removed') {
          data.cats.delete(id);
          healthStops.get(id)?.();
          healthStops.delete(id);
          for (const [eid, e] of data.health) if (e.catId === id) data.health.delete(eid);
        } else {
          data.cats.set(id, ch.doc.data());
          if (!healthStops.has(id)) waits.push(listenHealth(id, healthStops));
        }
      }
      if (first) { first = false; await Promise.all(waits); resolve(); } else changed();
    }, (err) => { console.error(err); resolve(); });
    stopAll = () => { stopCats(); for (const stop of healthStops.values()) stop(); };
  });
}

function listenHealth(catId, healthStops) {
  return new Promise((resolve) => {
    let first = true;
    healthStops.set(catId, onSnapshot(collection(db, 'cats', catId, 'health'), (snap) => {
      for (const ch of snap.docChanges()) {
        if (ch.type === 'removed') data.health.delete(ch.doc.id);
        else data.health.set(ch.doc.id, ch.doc.data());
      }
      if (first) { first = false; resolve(); } else changed();
    }, (err) => { console.error(err); resolve(); }));
  });
}

// ---------- Вход и выход ----------
export async function signIn() {
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    // если браузер не дал открыть окно — входим через переход на страницу Google
    if (err.code === 'auth/popup-blocked') await signInWithRedirect(auth, provider);
    else if (err.code !== 'auth/popup-closed-by-user' && err.code !== 'auth/cancelled-popup-request') throw err;
  }
}
export const signOutNow = () => signOut(auth);

// ---------- Те же действия, что в storage.js, только в облаке ----------
// Запись в облако не ждём: Firestore сразу обновляет копию в телефоне,
// а на сервер отправит, когда будет интернет.
const send = (promise) => promise.catch((err) => console.error('Облако:', err));

function ref(store, item) {
  return store === 'cats' ? doc(db, 'cats', item.id) : doc(db, 'cats', item.catId, 'health', item.id);
}

export const getAll = (store) => [...data[store].values()];
export const getOne = (store, id) => data[store].get(id);
export const getByIndex = (store, index, value) => getAll(store).filter((x) => x[index] === value);

export function save(store, item) {
  if (store === 'cats') {
    const old = data.cats.get(item.id);
    // members — кто ведёт кота. Новому коту — только тот, кто его создал.
    item = { ...item, members: old?.members || [user.uid] };
  }
  data[store].set(item.id, item);
  send(setDoc(ref(store, item), item));
}

export function remove(store, id) {
  const item = data[store].get(id);
  if (!item) return;
  data[store].delete(id);
  send(deleteDoc(ref(store, item)));
}
