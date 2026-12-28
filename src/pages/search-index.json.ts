import type { APIRoute } from 'astro';
import { getCategories, getProducts, categoryUrl, productUrl } from '../lib/catalog';

// Данные для подсказок в поиске, загружаются, когда человек встал в поле (src/scripts/search-suggest.ts).
export const GET: APIRoute = async () => {
  const products = await getProducts();
  const categories = await getCategories();
  const body = {
    products: products.map(({ id, data: d }, i) => ({ id, sku: d.sku, title: d.title, brand: d.brand, price: d.price, stock: d.inStock, url: productUrl(products[i]), photo: d.images.length > 0, cross: d.replaces.map((r) => `${r.brand} ${r.number}`) })),
    categories: categories.map((c) => ({ title: c.data.title, url: categoryUrl(c), count: products.filter((p) => p.data.category.id === c.id).length })),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
