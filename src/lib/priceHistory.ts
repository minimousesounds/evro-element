import { execSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// История цен берётся из git: каждая правка цены (ботом, импортом прайса или в админке) — коммит в src/content/products.
// В сборке на GitHub нужен полный клон (fetch-depth: 0), иначе истории нет и пометок просто не будет.

/** Сколько дней старая цена должна была действовать, чтобы её можно было показать зачёркнутой. */
const HELD_DAYS = 14;
/** Сколько дней после снижения висит пометка. */
const SHOW_DAYS = 30;
/** Меньше этого снижение не отмечаем: «было 1 000, стало 990» выглядит несерьёзно. */
const MIN_DROP = 0.03;

interface PriceEvent { date: string; price: number }
interface History { prices: Map<string, PriceEvent[]>; updated: string | null }

let cache: History | undefined;

const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);

function load(): History {
  if (cache) return cache;
  const prices = new Map<string, PriceEvent[]>();
  let updated: string | null = null;
  try {
    const log = execSync('git log --reverse --no-renames --format=@@C%cs -p --unified=0 -- :/src/content/products', {
      // из папки этого файла: dev-сервер может быть запущен не из корня репозитория
      cwd: dirname(fileURLToPath(import.meta.url)),
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let date = '';
    let id = '';
    for (const line of log.split('\n')) {
      if (line.startsWith('@@C')) date = line.slice(3).trim();
      else if (line.startsWith('+++ ')) id = line.match(/src\/content\/products\/(.+)\.md$/)?.[1] ?? '';
      else if (id && /^\+(price|inStock):/.test(line)) {
        // дата последней правки цены или наличия: «Цены и наличие обновлены …»
        if (!updated || date > updated) updated = date;
        const m = line.match(/^\+price:\s*([\d.]+)/);
        if (!m) continue;
        const list = prices.get(id) ?? [];
        const price = Number(m[1]);
        if (list.at(-1)?.price !== price) list.push({ date, price });
        prices.set(id, list);
      }
    }
  } catch {
    // нет git или истории: сайт собирается без пометок
  }
  cache = { prices, updated };
  return cache;
}

/** Дата последнего изменения цен или наличия в каталоге (YYYY-MM-DD) или null. */
export function catalogUpdated(): string | null {
  return load().updated;
}

const dayMonth = (date: string) => new Date(date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

/** «Цены и наличие обновлены 21 декабря» или null, если истории нет. */
export function updatedLabel(): string | null {
  const d = catalogUpdated();
  return d ? `Цены и наличие обновлены ${dayMonth(d)}` : null;
}

/** «21 декабря» для даты YYYY-MM-DD. */
export { dayMonth };

export interface PriceDrop {
  /** прежняя цена, которая действовала не меньше HELD_DAYS дней */
  was: number;
  /** когда цену снизили */
  since: string;
  /** последний день, когда пометку показываем; дальше её прячет скрипт на странице */
  until: string;
}

/**
 * Честная пометка «Цена снижена»: только если последняя правка — снижение,
 * прежняя цена реально действовала не меньше двух недель и со снижения прошло не больше месяца.
 */
export function priceDrop(id: string, price: number, today = new Date().toISOString().slice(0, 10)): PriceDrop | null {
  const list = load().prices.get(id);
  if (!list || list.length < 2) return null;
  const last = list.at(-1)!;
  if (last.price !== price || list.at(-2)!.price <= price) return null;
  const until = addDays(last.date, SHOW_DAYS);
  if (today > until) return null;
  // ближайшая к снижению цена, которая продержалась не меньше двух недель
  for (let k = list.length - 2; k >= 0; k--) {
    if (days(list[k].date, list[k + 1].date) < HELD_DAYS) continue;
    const was = list[k].price;
    return was >= price * (1 + MIN_DROP) ? { was, since: last.date, until } : null;
  }
  return null;
}
