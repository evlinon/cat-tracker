// Экран «Какой корм выбрать»: сравнение кормов для котят в Алматы.
// Цены меняются — обновлять их здесь, в списке FOODS, и дату в CHECKED.

export const CHECKED = '8 декабря 2026';

// kaspi / wb — цена в тенге и ссылка на товар. kg — вес упаковки.
const FOODS = [
  {
    name: 'Pro Plan Delicate Kitten',
    about: 'Индейка. Для котят с чувствительным пищеварением. Хороший корм: если живот в порядке, менять не обязательно.',
    kg: 1.5,
    kaspi: [9200, 'https://kaspi.kz/shop/p/pro-plan-delicate-dlja-kotjat-s-chuvstvitel-nym-pischevareniem-indeika-1-5-kg-100524968/?c=750000000'],
    wb: [8210, 'https://global.wildberries.ru/catalog/208599303/detail.aspx'],
  },
  {
    name: 'Royal Canin Kitten',
    about: 'Птица. Классический корм для котят до 12 месяцев, продаётся почти везде.',
    kg: 2,
    kaspi: [14485, 'https://kaspi.kz/shop/p/royal-canin-kitten-dlja-kotjat-ptitsa-2-kg-100115920/?c=750000000'],
    wb: [12710, 'https://global.wildberries.ru/catalog/208368400/detail.aspx'],
  },
  {
    name: 'Monge Kitten, курица',
    about: 'Основная линия Monge: мясо на первом месте, гарнир — рис. Есть ещё говядина и утка.',
    kg: 1.5,
    kaspi: [12000, 'https://kaspi.kz/shop/p/monge-kitten-dlja-kotjat-kuritsa-1-5-kg-110585616/?c=750000000'],
    wb: [9990, 'https://global.wildberries.ru/catalog/213431721/detail.aspx'],
  },
  {
    name: 'Monge Kitten, говядина',
    about: 'Та же линия, другое мясо. Удобно, если на курицу аллергия.',
    kg: 1.5,
    kaspi: [12850, 'https://kaspi.kz/shop/p/monge-kitten-dlja-kotjat-govjadina-1-5-kg-107320142/?c=750000000'],
    wb: [11080, 'https://global.wildberries.ru/catalog/213340856/detail.aspx'],
  },
  {
    name: 'Monge Bwild Kitten, гусь',
    about: 'Линия Bwild: больше мяса, мало злаков.',
    kg: 1.5,
    kaspi: [14300, 'https://kaspi.kz/shop/p/monge-bwild-kitten-dlja-kotjat-gusjatina-1-5-kg-100518597/?c=750000000'],
    wb: [12040, 'https://global.wildberries.ru/catalog/213424453/detail.aspx'],
  },
  {
    name: 'Grandorf Craft Kitten',
    about: 'Ягнёнок и индейка, мало злаков. Хорошие отзывы, но самый дорогой из списка. На Kaspi дешевле, чем на WB.',
    kg: 2,
    kaspi: [20900, 'https://kaspi.kz/shop/p/grandorf-craft-kitten-dlja-kotjat-jagnenok-indeika-2-kg-116420559/?c=750000000'],
    wb: [21490, 'https://global.wildberries.ru/catalog/196946237/detail.aspx'],
  },
  {
    name: 'AlphaPet Superpremium Kitten',
    about: 'Цыплёнок. Недорогой российский корм (с 2022 года). Отзывы смешанные: на упаковке неполный состав, рецепт иногда меняют, у части котов расстройство живота.',
    kg: 1.5,
    kaspi: [9600, 'https://kaspi.kz/shop/p/alphapet-superpremium-kitten-dlja-kotjat-tsyplenok-1-5-kg-114700171/?c=750000000'],
    wb: [10820, 'https://global.wildberries.ru/catalog/211405290/detail.aspx'],
  },
];

const money = (n) => `${Math.round(n).toLocaleString('ru-RU')} ₸`;
// Сколько стоит месяц (30 дней), если давать grams сухого в день
const perMonth = (price, kg, grams) => (price / kg) * (grams * 30 / 1000);

// Рисует экран в box
export function renderGuide(box) {
  box.innerHTML = `
    <p class="type-desc">Сухие корма для котят до года, которые продаются в Алматы.
      На Kaspi указана самая низкая цена среди продавцов, на Wildberries — цена со скидкой.
      Цены проверены ${CHECKED} и меняются, особенно на WB.</p>
    <label class="field"><span>Сколько сухого корма даёшь в день, г</span>
      <input id="guide-grams" type="number" inputmode="numeric" min="1" max="300" value="60"></label>
    <div id="guide-list" class="guide-list"></div>

    <h3 class="section-title">Как перейти на новый корм</h3>
    <ol class="guide-steps">
      <li><b>Дни 1–3:</b> ¼ нового корма, ¾ старого</li>
      <li><b>Дни 4–6:</b> половина на половину</li>
      <li><b>Дни 7–9:</b> ¾ нового, ¼ старого</li>
      <li><b>С 10-го дня:</b> только новый</li>
    </ol>
    <p class="hint">Если стул стал жидким, вернись на шаг назад и переходи медленнее.
      Влажный корм лучше брать той же марки, что и сухой.</p>

    <h3 class="section-title">Что запомнить</h3>
    <ul class="guide-steps">
      <li>Корм для котят — до 12 месяцев, потом для взрослых.</li>
      <li>После кастрации — корм для стерилизованных.</li>
      <li>Мешок 10 кг котёнку не нужен: открытый корм лучше съесть за 1–2 месяца.</li>
      <li>Сколько граммов давать, смотри в плитке «Корм» на карточке кота.</li>
    </ul>`;

  const input = box.querySelector('#guide-grams');
  const list = box.querySelector('#guide-list');

  function draw() {
    const grams = Number(input.value) || 60;
    list.innerHTML = '';
    for (const f of FOODS) {
      const card = document.createElement('div');
      card.className = 'guide-card';
      card.innerHTML = `<strong></strong><p class="hint"></p>
        <table class="guide-prices">
          <tr><th></th><th>${String(f.kg).replace('.', ',')} кг</th><th>в месяц</th></tr>
          <tr><td><a target="_blank" rel="noopener" data-shop="kaspi">Kaspi</a></td><td>${money(f.kaspi[0])}</td><td>${money(perMonth(f.kaspi[0], f.kg, grams))}</td></tr>
          <tr><td><a target="_blank" rel="noopener" data-shop="wb">Wildberries</a></td><td>${money(f.wb[0])}</td><td>${money(perMonth(f.wb[0], f.kg, grams))}</td></tr>
        </table>`;
      card.querySelector('strong').textContent = f.name;
      card.querySelector('p').textContent = f.about;
      card.querySelector('[data-shop="kaspi"]').href = f.kaspi[1];
      card.querySelector('[data-shop="wb"]').href = f.wb[1];
      list.append(card);
    }
  }
  input.oninput = draw;
  draw();
}
