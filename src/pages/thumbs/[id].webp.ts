import type { APIRoute, GetStaticPaths } from 'astro';
import { fileURLToPath } from 'node:url';
import { publicDir } from 'astro:config/server';
import sharp from 'sharp';
import { getProducts } from '../../lib/catalog';

// Маленькие фото для подсказок в поиске и таблицы в категории (до 72 px, чётко на плотных экранах): единицы КБ вместо 50–115 КБ у полных. Делаются при сборке сайта.
export const getStaticPaths = (async () =>
  (await getProducts()).filter((p) => p.data.images.length).map((p) => ({ params: { id: p.id }, props: { image: p.data.images[0] } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const data = await sharp(fileURLToPath(new URL(`.${props.image}`, publicDir))).resize(144, 144, { fit: 'contain', background: '#fff' }).flatten({ background: '#fff' }).webp({ quality: 80 }).toBuffer();
  return new Response(new Uint8Array(data), { headers: { 'Content-Type': 'image/webp' } });
};
