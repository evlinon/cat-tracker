// Обрезка фото кругом: фото можно двигать пальцем и увеличивать
// ползунком (или двумя пальцами). Возвращает квадратную картинку
// 600×600 или null, если нажали «Отмена».

const OUT = 600; // размер сохранённого фото в пикселях

export function cropPhoto(file) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => open(img, resolve);
    img.onerror = () => resolve(null);
    img.src = URL.createObjectURL(file);
  });
}

function open(img, resolve) {
  // Окно обрезки создаём прямо из кода и удаляем после
  const wrap = document.createElement('div');
  wrap.className = 'cropper';
  wrap.innerHTML = `
    <p class="cropper-title">Выбери, что будет в круге</p>
    <div class="crop-box"><canvas></canvas><div class="crop-mask"></div></div>
    <label class="crop-zoom">🔍 <input type="range" min="1" max="4" step="0.01" value="1" aria-label="Масштаб"></label>
    <div class="crop-actions">
      <button type="button" class="btn" data-act="cancel">Отмена</button>
      <button type="button" class="btn btn-primary" data-act="ok">Готово</button>
    </div>`;
  document.body.append(wrap);

  const canvas = wrap.querySelector('canvas');
  const range = wrap.querySelector('input');
  const S = Math.min(320, window.innerWidth - 48); // размер окошка на экране
  canvas.width = canvas.height = S * 2;            // ×2 для чётких экранов
  canvas.style.width = canvas.style.height = `${S}px`;
  const ctx = canvas.getContext('2d');

  // base — масштаб, при котором фото ровно закрывает окошко
  const base = S / Math.min(img.width, img.height);
  let zoom = 1;
  let x = (S - img.width * base) / 2; // левый верхний угол фото в окошке
  let y = (S - img.height * base) / 2;

  // Не даём фото «уехать» так, чтобы появилась пустота
  function clamp() {
    const w = img.width * base * zoom, h = img.height * base * zoom;
    x = Math.min(0, Math.max(S - w, x));
    y = Math.min(0, Math.max(S - h, y));
  }

  function draw() {
    clamp();
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(img, x, y, img.width * base * zoom, img.height * base * zoom);
  }

  // Меняем масштаб так, чтобы точка (cx, cy) осталась на месте
  function setZoom(z, cx = S / 2, cy = S / 2) {
    z = Math.min(4, Math.max(1, z));
    x = cx - (cx - x) * (z / zoom);
    y = cy - (cy - y) * (z / zoom);
    zoom = z;
    range.value = z;
    draw();
  }

  // Перетаскивание одним пальцем и «щипок» двумя
  const pointers = new Map();
  let pinch = null;
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  canvas.onpointermove = (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      x += e.clientX - prev.x;
      y += e.clientY - prev.y;
      draw();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) setZoom(zoom * (dist / pinch));
      pinch = dist;
    }
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    pinch = null;
  };
  canvas.onwheel = (e) => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.1 : 0.9)); };
  range.oninput = () => setZoom(Number(range.value));

  function close(result) {
    URL.revokeObjectURL(img.src);
    wrap.remove();
    resolve(result);
  }
  wrap.querySelector('[data-act=cancel]').onclick = () => close(null);
  wrap.querySelector('[data-act=ok]').onclick = () => {
    // Рисуем то же самое, но в большом размере, и сохраняем как JPEG
    const out = document.createElement('canvas');
    out.width = out.height = OUT;
    const k = OUT / S;
    out.getContext('2d').drawImage(img, x * k, y * k, img.width * base * zoom * k, img.height * base * zoom * k);
    close(out.toDataURL('image/jpeg', 0.85));
  };

  draw();
}
