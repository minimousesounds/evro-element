// Подсказки под полем поиска (Figma: Search suggestions): категория, четыре товара и «Показать все».
import { createSearch } from './match';
import { money } from './cart';

interface Item { id: string; sku: string; title: string; brand: string; price: number; stock: boolean; url: string; photo: boolean; cross: string[] }
interface Cat { title: string; url: string; count: number }
const BASE = import.meta.env.BASE_URL;
const MAX = 4;

type Index = { find: (q: string) => { items: Item[]; exact: boolean; cat?: Cat } };
let loading: Promise<Index | null> | undefined;
function load() {
  return (loading ??= fetch(`${BASE}search-index.json`)
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then(({ products, categories }: { products: Item[]; categories: Cat[] }) => {
      const inProducts = createSearch(products.map((p) => `${p.sku} ${p.title} ${p.brand}`), products.map((p) => p.cross));
      const inCats = createSearch(categories.map((c) => c.title));
      return {
        find: (q: string) => {
          const r = inProducts(q);
          const c = inCats(q);
          return { items: r.hits.map((i) => products[i]), exact: r.exact, cat: c.exact ? categories[c.hits[0]] : undefined };
        },
      };
    })
    .catch(() => {
      loading = undefined; // нет связи: попробуем при следующем вводе, обычный поиск работает и так
      return null;
    }));
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};
const svg = (paths: string) =>
  `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const GRID = svg('<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>');
const ARROW = svg('<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>');
const link = (url: string) => BASE.replace(/\/$/, '') + url;

document.querySelectorAll<HTMLFormElement>('form[role="search"]').forEach((form, n) => {
  const input = form.querySelector<HTMLInputElement>('input[name="q"]');
  if (!input) return;
  const box = el('div', 'sugg');
  box.id = `sugg-${n}`;
  box.setAttribute('role', 'listbox');
  box.setAttribute('aria-label', 'Подсказки');
  box.hidden = true;
  form.append(box);
  input.autocomplete = 'off';
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': box.id, 'aria-expanded': 'false' })) input.setAttribute(k, v);

  let options: HTMLAnchorElement[] = [];
  let active = -1;
  let timer: number | undefined;

  const show = (open: boolean) => {
    box.hidden = !open;
    input.setAttribute('aria-expanded', String(open));
    if (!open) mark(-1);
  };
  const mark = (i: number) => {
    active = i;
    options.forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
    if (i >= 0) input.setAttribute('aria-activedescendant', options[i].id);
    else input.removeAttribute('aria-activedescendant');
  };
  const option = (cls: string, href: string) => {
    const a = el('a', cls);
    a.href = href;
    a.id = `${box.id}-${options.length}`;
    a.tabIndex = -1;
    a.setAttribute('role', 'option');
    a.setAttribute('aria-selected', 'false');
    options.push(a);
    return a;
  };

  const render = async () => {
    const q = input.value.trim();
    if (q.length < 2) return show(false);
    const index = await load();
    if (!index || q !== input.value.trim() || document.activeElement !== input) return;
    const { items, exact, cat } = index.find(q);
    options = [];
    if (!items.length) return show(false);
    const nodes: HTMLElement[] = [];
    if (cat) {
      const a = option('sugg__cat', link(cat.url));
      a.innerHTML = GRID;
      a.append(el('b', '', cat.title), el('span', '', `${cat.count} поз.`));
      nodes.push(a, el('hr'));
    }
    for (const p of items.slice(0, MAX)) {
      const a = option('sugg__item', link(p.url));
      const pic = el('span', 'sugg__pic');
      if (p.photo) pic.append(Object.assign(el('img'), { src: `${BASE}thumbs/${p.id}.webp`, alt: '', width: 48, height: 48 }));
      const text = el('span', 'sugg__text');
      text.append(el('span', 'mono', p.sku), el('b', '', p.title));
      const right = el('span', 'sugg__right');
      right.append(el('b', '', money(p.price)), el('span', p.stock ? 'is-stock' : 'is-order', p.stock ? 'В наличии' : 'Под заказ'));
      a.append(pic, text, right);
      nodes.push(a);
    }
    const all = option('sugg__all', `${BASE}search/?q=${encodeURIComponent(q)}`);
    all.append(el('b', '', `${exact ? 'Показать все' : 'Показать похожие'}: ${items.length}`));
    all.insertAdjacentHTML('beforeend', ARROW);
    nodes.push(el('hr'), all);
    box.replaceChildren(...nodes);
    show(true);
    mark(-1);
  };

  input.addEventListener('focus', () => {
    load();
    // на странице поиска в поле уже стоит запрос: подсказки только когда его меняют
    if (box.childElementCount) render();
  });
  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(render, 120);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !box.hidden) {
      e.preventDefault();
      show(false);
    }
    if (box.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const len = options.length;
      mark(e.key === 'ArrowDown' ? (active + 1) % len : (active <= 0 ? len : active) - 1);
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      options[active].click();
    }
  });
  box.addEventListener('mousedown', (e) => e.preventDefault()); // фокус остаётся в поле, клик по ссылке срабатывает
  form.addEventListener('focusout', (e) => !form.contains(e.relatedTarget as Node) && show(false));
});
