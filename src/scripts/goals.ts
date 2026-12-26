// Цели Яндекс Метрики. Личные данные покупателя сюда не передаём, только действие, артикулы и сумму.
// Чтобы цель появилась в отчётах, в Метрике нужна цель «JavaScript-событие» с тем же идентификатором.
import site from '../data/site.json';

export type Goal = 'order' | 'add_to_cart' | 'callback' | 'lead' | 'notify' | 'call' | 'email' | 'messenger';

export function goal(name: Goal, params?: Record<string, unknown>) {
  const w = window as unknown as { ym?: (...args: unknown[]) => void };
  // на копии сайта и при блокировщике рекламы счётчика нет
  if (site.yandexMetrika && w.ym) w.ym(Number(site.yandexMetrika), 'reachGoal', name, params);
}

/** Событие электронной торговли: Метрика сама забирает его из dataLayer. */
export function ecommerce(event: Record<string, unknown>) {
  const w = window as unknown as { dataLayer?: unknown[] };
  (w.dataLayer ||= []).push({ ecommerce: { currencyCode: 'RUB', ...event } });
}

document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
  if (!a) return;
  const href = a.getAttribute('href')!;
  if (href.startsWith('tel:')) goal('call');
  else if (href.startsWith('mailto:')) goal('email');
  else if (a.dataset.messenger) goal('messenger', { messenger: a.dataset.messenger });
});
