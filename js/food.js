// Норма корма в день и калькулятор «сколько какого корма давать».
// Это ориентир по общепринятой формуле, а не замена совету ветеринара.
import * as health from './health.js';

// Сколько калорий нужно коту в покое: 70 × вес^0,75
const restingKcal = (kg) => 70 * Math.pow(kg, 0.75);

// Множитель к «норме в покое». Котятам нужно больше энергии,
// взрослым — по образу жизни (поле «Образ жизни» в профиле кота).
// Коэффициенты — общепринятые ветеринарные (WSAVA/NRC).
const LIFESTYLE = {
  neutered: { k: 1.0, who: 'стерилизованного домашнего кота' },
  intact: { k: 1.4, who: 'нестерилизованного кота' },
  active: { k: 1.6, who: 'очень активного кота' },
  diet: { k: 0.8, who: 'кота, которому нужно похудеть' },
};
function factor(cat) {
  if (cat.birthDate) {
    const months = (Date.now() - new Date(cat.birthDate)) / (30.4 * 86400000);
    // котёнку нужно тем меньше «запаса», чем ближе он к взрослому
    if (months < 4) return { k: 3, who: 'котёнка до 4 месяцев' };
    if (months < 6) return { k: 2.5, who: 'котёнка 4–6 месяцев' };
    if (months < 9) return { k: 2, who: 'котёнка 6–9 месяцев' };
    if (months < 12) return { k: 1.5, who: 'котёнка 9–12 месяцев' };
  }
  return LIFESTYLE[cat.lifestyle] || LIFESTYLE.neutered;
}

// Норма в ккал в день, округлённая до 5
export const dailyKcal = (cat, kg) => Math.round(restingKcal(kg) * factor(cat).k / 5) * 5;

// Рисует блок нормы с калькулятором в box.
// cat — профиль, lastWeight — последняя запись веса, foods — корма «сейчас».
export function renderNorm(box, cat, lastWeight, foods) {
  if (!lastWeight) {
    box.innerHTML = '<div class="norm"><p class="hint">Добавь вес в журнале здоровья, и здесь появится примерная норма корма в день.</p></div>';
    return;
  }
  const norm = dailyKcal(cat, lastWeight.kg);
  const f = factor(cat);
  const withKcal = foods.filter((x) => x.kcal);

  box.innerHTML = `<div class="norm">
    Норма в день: <strong>~${norm} ккал</strong>
    <div class="calc"></div>
    <p class="hint">Расчёт для ${f.who} весом ${lastWeight.kg.toLocaleString('ru-RU')} кг: 70 × вес<sup>0,75</sup> × ${String(f.k).replace('.', ',')}.
    Образ жизни меняется в профиле кота. Потребность у разных котов отличается на 20–30%, поэтому норма на пачке корма — тоже хороший ориентир.
    Главная проверка — вес: взвешивай кота раз в месяц. Если он держится, порция подходит; растёт — уменьшай, падает — увеличивай.
    Это не замена совету ветеринара. Лакомства тоже считаются.</p>
  </div>`;
  const calc = box.querySelector('.calc');

  if (!withKcal.length) {
    calc.innerHTML = '<p class="hint">Укажи у корма калорийность с упаковки (ккал на 100 г), и здесь появится, сколько граммов давать.</p>';
    return;
  }

  // Строка на каждый корм: поле «даю, г» и подсказка справа
  for (const food of withKcal) {
    const row = document.createElement('label');
    row.className = 'calc-row';
    row.innerHTML = '<span class="calc-name"><b></b><small></small></span><input type="number" inputmode="decimal" min="0" max="2000" step="1" placeholder="г">';
    row.querySelector('b').textContent = food.name;
    row.querySelector('small').textContent = `${food.kcal} ккал / 100 г`;
    const input = row.querySelector('input');
    input.value = food.dailyGrams || '';
    input.oninput = () => update();
    // запоминаем, сколько даём, когда поле теряет фокус
    input.onchange = () => health.saveEntry({ ...food, dailyGrams: input.value ? Number(input.value) : '' });
    row.dataset.kcal = food.kcal;
    calc.append(row);
  }
  calc.insertAdjacentHTML('beforeend', '<p class="calc-result"></p>');

  // Пересчёт: сколько калорий уже «занято» и сколько граммов добрать
  function update() {
    const rows = [...calc.querySelectorAll('.calc-row')];
    const filled = rows.filter((r) => r.querySelector('input').value);
    const given = filled.reduce((sum, r) => sum + (Number(r.querySelector('input').value) * r.dataset.kcal) / 100, 0);
    const left = norm - given;
    for (const r of rows) {
      const input = r.querySelector('input');
      if (input.value) { input.placeholder = 'г'; continue; }
      // в пустом поле подсказка: сколько граммов, чтобы добрать норму
      input.placeholder = left > 0 ? `~${Math.round((left / r.dataset.kcal) * 100)}` : '0';
    }
    const result = calc.querySelector('.calc-result');
    if (!filled.length) {
      result.textContent = 'Серым — сколько граммов в день, если кормить только этим кормом. Впиши, сколько даёшь одного корма, и увидишь, сколько добрать другим.';
    } else if (filled.length < rows.length) {
      result.textContent = left > 0
        ? `Уже ${Math.round(given)} ккал, осталось ~${Math.round(left)}. Серым — сколько добрать в граммах.`
        : `Уже ${Math.round(given)} ккал — норма набрана, больше давать не нужно.`;
    } else {
      result.textContent = `Итого ${Math.round(given)} ккал из ~${norm} (${Math.round((given / norm) * 100)}% нормы).`;
    }
  }
  update();
}
