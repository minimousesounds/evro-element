import type { APIRoute } from 'astro';
import { getProducts } from '../lib/catalog';

// Актуальные цены для корзины: она хранит цену на момент добавления и сверяется с этим списком.
// Формат: { id: [цена, в наличии 1/0, минимальная партия] }. Скрытых товаров нет: их больше не продаём.
export const GET: APIRoute = async () => {
  const items = Object.fromEntries((await getProducts()).map((p) => [p.id, [p.data.price, p.data.inStock ? 1 : 0, p.data.minQty]]));
  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
