// Поле «Когда повторять» в анкете процедуры. Два варианта:
// «каждые [2] [месяца]» или «следующий раз [дата]».
// Число и единица стоят в одной строке, чтобы читалось как фраза.

const UNITS = [
  { value: 'days', label: 'дней' },
  { value: 'weeks', label: 'недель' },
  { value: 'months', label: 'месяцев' },
];

export function repeatField(entry) {
  const wrap = document.createElement('div');

  // Сначала: уже делали (указываем последний раз) или ещё нет
  // (планируем первый раз). У старых записей planned нет — значит «уже делали».
  const when = document.createElement('div');
  when.className = 'field';
  when.innerHTML = `
    <div class="seg" role="radiogroup">
      <label><input type="radio" name="planned" value=""> Уже делали</label>
      <label><input type="radio" name="planned" value="yes"> Ещё не делали</label>
    </div>
    <label class="field when-done"><span>Последний раз *</span>
      <input name="date" type="date"></label>
    <label class="field when-first"><span>Первый раз запланировать на *</span>
      <input name="firstDate" type="date"></label>`;
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const done = when.querySelector('[name=date]');
  const first = when.querySelector('[name=firstDate]');
  done.max = today; // «последний раз» не может быть в будущем
  const planned = entry?.planned === 'yes';
  when.querySelector(`[name=planned][value="${planned ? 'yes' : ''}"]`).checked = true;
  done.value = planned ? '' : entry?.date || today;
  first.value = planned ? entry.firstDate : '';

  const box = document.createElement('div');
  box.className = 'field repeat';
  box.innerHTML = `
    <span class="repeat-label">Когда повторять *</span>
    <div class="seg" role="radiogroup">
      <label><input type="radio" name="repeatMode" value="every"> Каждые…</label>
      <label><input type="radio" name="repeatMode" value="date"> Точная дата</label>
    </div>
    <div class="repeat-every">
      каждые
      <input name="every" type="number" inputmode="numeric" min="1" max="365" step="1" aria-label="Сколько">
      <select name="unit" aria-label="Чего"></select>
    </div>
    <div class="repeat-date">
      следующий раз
      <input name="nextDate" type="date" aria-label="Дата следующего раза">
    </div>`;

  const unit = box.querySelector('select');
  for (const u of UNITS) unit.add(new Option(u.label, u.value));
  const every = box.querySelector('[name=every]');
  const next = box.querySelector('[name=nextDate]');

  // Заполняем из сохранённой записи (у старых записей режима нет — значит «каждые»)
  const mode = entry?.repeatMode || 'every';
  every.value = entry?.every || 1;
  unit.value = entry?.unit || 'months';
  next.value = entry?.nextDate || '';
  box.querySelector(`[value=${mode}]`).checked = true;

  // Показываем только нужные строки. Скрытые поля выключаем (disabled):
  // тогда они не обязательны и не попадают в сохранённую запись.
  function show(el, on) {
    el.hidden = !on;
    el.querySelectorAll('input, select').forEach((i) => (i.disabled = !on));
  }
  function sync() {
    const isFirst = when.querySelector('[name=planned][value=yes]').checked;
    const isDate = box.querySelector('[value=date]').checked;
    show(when.querySelector('.when-done'), !isFirst);
    show(when.querySelector('.when-first'), isFirst);
    box.querySelector('.repeat-label').textContent = isFirst ? 'Потом повторять *' : 'Когда повторять *';
    show(box.querySelector('.repeat-every'), !isDate);
    show(box.querySelector('.repeat-date'), isDate);
    done.required = first.required = every.required = next.required = true;
  }
  wrap.onchange = sync;
  wrap.append(when, box);
  sync();
  return wrap;
}

// «раз в 2 мес.» или «следующий раз 7 января»
export function repeatText(e, formatDate) {
  if (e.repeatMode === 'date') return e.nextDate ? `следующий раз ${formatDate(e.nextDate)}` : 'дата следующего раза не указана';
  const short = { days: 'дн.', weeks: 'нед.', months: 'мес.' }[e.unit] || 'мес.';
  return `раз в ${e.every} ${short}`;
}
