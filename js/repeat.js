// Поле «Когда повторять» в анкете процедуры. Два варианта:
// «каждые [2] [месяца]» или «следующий раз [дата]».
// Число и единица стоят в одной строке, чтобы читалось как фраза.

const UNITS = [
  { value: 'days', label: 'дней' },
  { value: 'weeks', label: 'недель' },
  { value: 'months', label: 'месяцев' },
];

export function repeatField(entry) {
  const box = document.createElement('div');
  box.className = 'field repeat';
  box.innerHTML = `
    <span>Когда повторять *</span>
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

  // Показываем только нужную строку; обязательна только видимая
  function sync() {
    const isDate = box.querySelector('[value=date]').checked;
    box.querySelector('.repeat-every').hidden = isDate;
    box.querySelector('.repeat-date').hidden = !isDate;
    every.required = !isDate;
    next.required = isDate;
  }
  box.onchange = sync;
  sync();
  return box;
}

// «раз в 2 мес.» или «следующий раз 7 января»
export function repeatText(e, formatDate) {
  if (e.repeatMode === 'date') return e.nextDate ? `следующий раз ${formatDate(e.nextDate)}` : 'дата следующего раза не указана';
  const short = { days: 'дн.', weeks: 'нед.', months: 'мес.' }[e.unit] || 'мес.';
  return `раз в ${e.every} ${short}`;
}
