// Корзина хранится в браузере покупателя (localStorage), сервера нет.
export interface CartItem {
  id: string;
  sku: string;
  title: string;
  price: number;
  url: string;
  image: string;
  qty: number;
  /** минимальная партия, меньше не продаём */
  min?: number;
  /** аналог: показываем это в корзине, на оформлении и в письме с заказом, чтобы не было споров «думал, что оригинал» */
  analog?: boolean;
}

const KEY = 'ee-cart';

export function readCart(): CartItem[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartItem[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  updateCounter();
  document.dispatchEvent(new CustomEvent('cart:change'));
}

export function addToCart(item: Omit<CartItem, 'qty'>, qty = 1) {
  const items = readCart();
  const found = items.find((i) => i.id === item.id);
  if (found) found.qty += qty;
  else items.push({ ...item, qty });
  writeCart(items);
}

export const cartTotal = (items: CartItem[]) => items.reduce((s, i) => s + i.price * i.qty, 0);
export const cartCount = (items: CartItem[]) => items.reduce((s, i) => s + i.qty, 0);
export const money = (n: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(n) + ' ₽';

function updateCounter() {
  const n = cartCount(readCart());
  document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((el) => {
    el.textContent = String(n);
    el.hidden = n === 0;
  });
}

let toastTimer: number | undefined;
const CLOSE_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
function hideToast() {
  const el = document.getElementById('toast');
  if (el) el.hidden = true;
  window.clearTimeout(toastTimer);
}
function toast(product: string, image: string) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.innerHTML = `${image ? '<img class="toast__thumb" alt="" />' : ''}<div class="toast__text"><b>Добавлено в корзину</b><span></span></div>`
    + `<div class="toast__actions"><a class="btn btn--s" href="${import.meta.env.BASE_URL}cart/">Открыть</a>`
    + `<button class="toast__close" type="button" aria-label="Закрыть">${CLOSE_SVG}</button></div>`;
  el.querySelector('.toast__text span')!.textContent = product;
  const img = el.querySelector<HTMLImageElement>('.toast__thumb');
  if (img) img.src = image;
  el.hidden = false;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(hideToast, 5000);
}
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('.toast__close')) hideToast();
});

export const MAX_QTY = 9999;

/** Ставит количество товара в корзине; 0 убирает товар. */
export function setQty(id: string, qty: number) {
  const n = Math.min(MAX_QTY, Math.max(0, Math.floor(qty) || 0));
  const items = readCart();
  writeCart(n ? items.map((i) => (i.id === id ? { ...i, qty: n } : i)) : items.filter((i) => i.id !== id));
}

// Кнопка «В корзину» со степпером: [data-cart-ctl] на обёртке, внутри [data-ctl-add], [data-ctl-stepper], [data-ctl-go].
// В карточке после добавления кнопка превращается в степпер, связанный с корзиной.
// На странице товара (data-mode="page") степпер виден всегда: до добавления это просто выбор количества.
const ctls = () => document.querySelectorAll<HTMLElement>('[data-cart-ctl]');
const qtyIn = (id: string) => readCart().find((i) => i.id === id)?.qty ?? 0;
const minOf = (ctl: HTMLElement) => Math.max(1, Number(ctl.dataset.min) || 1);

function sync(ctl: HTMLElement) {
  const qty = qtyIn(ctl.dataset.cartCtl!);
  const page = ctl.dataset.mode === 'page';
  const input = ctl.querySelector<HTMLInputElement>('input')!;
  const stepper = ctl.querySelector<HTMLElement>('[data-ctl-stepper]')!;
  ctl.querySelector<HTMLElement>('[data-ctl-add]')!.hidden = qty > 0;
  const go = ctl.querySelector<HTMLElement>('[data-ctl-go]');
  if (go) go.hidden = qty === 0;
  if (!page) stepper.hidden = qty === 0;
  if (qty > 0 && document.activeElement !== input) input.value = String(qty);
  stepper.toggleAttribute('data-one', !page && qty > 0 && qty <= minOf(ctl));
}

function itemOf(ctl: HTMLElement): Omit<CartItem, 'qty'> {
  const d = ctl.dataset;
  return { id: d.cartCtl!, sku: d.sku || '', title: d.title || '', price: Number(d.price) || 0, url: d.url || '', image: d.image || '', min: minOf(ctl), analog: d.analog === '1' };
}

document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const ctl = target.closest<HTMLElement>('[data-cart-ctl]');
  if (!ctl) return;
  const id = ctl.dataset.cartCtl!;
  const input = ctl.querySelector<HTMLInputElement>('input')!;
  const step = target.closest<HTMLElement>('[data-ctl-step]');
  if (step) {
    const min = minOf(ctl);
    const next = (Number(input.value) || 0) + Number(step.dataset.ctlStep);
    // ниже минимальной партии в карточке значит «убрать», на странице товара — остаться на минимуме
    if (qtyIn(id)) setQty(id, next >= min ? next : ctl.dataset.mode === 'page' ? min : 0);
    else input.value = String(Math.min(MAX_QTY, Math.max(min, next)));
    return;
  }
  if (!target.closest('[data-ctl-add]')) return;
  const min = minOf(ctl);
  const qty = ctl.dataset.mode === 'page' ? Math.min(MAX_QTY, Math.max(min, Number(input.value) || min)) : min;
  addToCart(itemOf(ctl), qty);
  toast(`${ctl.dataset.title} ${ctl.dataset.sku}`, ctl.dataset.image || '');
});

// Количество можно просто вписать: сохраняем по уходу из поля или Enter
document.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  const ctl = input.closest<HTMLElement>('[data-cart-ctl]');
  if (!ctl || input.tagName !== 'INPUT') return;
  const id = ctl.dataset.cartCtl!;
  const min = minOf(ctl);
  const n = Math.min(MAX_QTY, Math.max(0, Math.floor(Number(input.value)) || 0));
  // вписали меньше партии — поднимаем до партии; 0 в карточке убирает товар
  const fixed = n === 0 && ctl.dataset.mode !== 'page' ? 0 : Math.max(min, n);
  if (qtyIn(id)) setQty(id, fixed);
  else input.value = String(Math.max(min, n));
  sync(ctl);
});
document.addEventListener('keydown', (e) => {
  const input = e.target as HTMLElement;
  if (e.key === 'Enter' && input.matches('[data-cart-ctl] input')) (input as HTMLInputElement).blur();
});
// Клик по числу выделяет его целиком, чтобы сразу вписать новое
document.addEventListener('focusin', (e) => {
  const input = e.target as HTMLElement;
  if (input.matches('[data-cart-ctl] input, .stepper input')) (input as HTMLInputElement).select();
});

const syncAll = () => ctls().forEach(sync);
document.addEventListener('cart:change', syncAll);
window.addEventListener('storage', syncAll);
window.addEventListener('pageshow', syncAll);
syncAll();

updateCounter();
window.addEventListener('storage', updateCounter);
