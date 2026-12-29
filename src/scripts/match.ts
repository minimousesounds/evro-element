// Поиск по каталогу: порядок слов, окончания, опечатки, русские буквы в артикуле и русские названия марок.
// Чистые функции без DOM, работают в браузере на странице поиска и в фильтре категории.

/** Как марку или деталь называют покупатели → слова, которые есть в карточках. Несколько слов = нужны все. */
const SYNONYMS: Record<string, string> = {
  катерпиллер: 'caterpillar', катерпиллар: 'caterpillar', кэт: 'caterpillar', кат: 'caterpillar', cat: 'caterpillar',
  джисиби: 'jcb', джсб: 'jcb', клаас: 'claas', клас: 'claas', манн: 'mann', перкинс: 'perkins', скания: 'scania',
  дональдсон: 'donaldson', флитгард: 'fleetguard', исузу: 'isuzu', либхер: 'liebherr', хайфай: 'hifi', хифи: 'hifi',
  вабко: 'wabco', ситроен: 'citroen', хонда: 'honda', шкода: 'scoda', skoda: 'scoda', kamaz: 'камаз', помпа: 'насос водяной', печка: 'отопитель',
};
const STOP = new Set(['для', 'на', 'и', 'в', 'с', 'от', 'к', 'по']);

const low = (s: string) => s.toLowerCase().replace(/ё/g, 'е');
const compact = (s: string) => low(s).replace(/[^a-zа-я0-9]+/g, '');
const hasDigit = (s: string) => /\d/.test(s);

const LOOK: Record<string, string> = { а: 'a', в: 'b', с: 'c', е: 'e', н: 'h', к: 'k', м: 'm', о: 'o', р: 'p', т: 't', х: 'x', у: 'y' };
const SOUND: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', з: 'z', и: 'i', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ш: 'sh',
};
const swap = (s: string, first: Record<string, string>, second: Record<string, string> = {}) => [...s].map((c) => first[c] ?? second[c] ?? c).join('');
/** Артикул, набранный русскими буквами: по виду букв (НФ → HF) и по звучанию (СП → SP). */
const codeVariants = (s: string) => [...new Set([s, swap(s, LOOK, SOUND), swap(s, SOUND)])];

/** Основа слова: без окончания и сдвоенных букв («маслянного» → «маслян»). */
function stem(w: string): string {
  const s = low(w).replace(/(.)\1+/g, '$1');
  if (!/^[а-я]+$/.test(s) || s.length < 5) return s;
  const cut = s.replace(/(ами|ями|ого|его|ому|ему|ыми|ими|ый|ий|ой|ая|яя|ое|ее|ые|ие|ых|их|ую|юю|ов|ев|ей|ам|ям|ах|ях|ом|ем|ым|им|[аяоеыиуюьй])$/, '');
  return cut.length >= 3 ? cut : s;
}
const words = (s: string) => low(s).match(/[a-zа-я]+/g) ?? [];

/** Расстояние между словами: сколько букв пропущено, заменено или переставлено. */
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
/** Ближайшее слово из списка, если похоже на опечатку. */
function closest(w: string, vocab: string[]): string | undefined {
  const limit = w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0;
  let best: string | undefined;
  let min = limit + 1;
  if (limit)
    for (const v of vocab) {
      if (v[0] !== w[0] || Math.abs(v.length - w.length) > limit) continue;
      const n = distance(w, v);
      if (n < min) [min, best] = [n, v];
    }
  return best;
}

const SYN = new Map(Object.entries(SYNONYMS).map(([k, v]) => [stem(k), v.split(' ').map(stem)]));

export interface SearchResult {
  /** номера подходящих карточек, лучшие первыми */
  hits: number[];
  /** false: всех слов сразу нет ни в одной карточке, показаны самые похожие */
  exact: boolean;
}

/** crosses: номера других производителей, которые заменяет товар, например «Mann W 917». */
export function createSearch(texts: string[], crosses: string[][] = []) {
  const docs = texts.map((t, i) => ({
    flat: compact(t),
    tokens: low(t).split(/\s+/).map(compact),
    stems: words(t.replace(/^\S*\d\S*/, '')).map(stem), // слова без артикула в начале
    cross: (crosses[i] ?? []).map((c) => ({ flat: compact(c), brand: stem(words(c)[0] ?? '') })),
  }));
  // короче трёх знаков по чужим номерам не ищем: «12» нашлось бы почти везде
  const crossHas = (i: number, codes: string[]) => docs[i].cross.filter((c) => codes.some((v) => v.length > 2 && hasDigit(v) && c.flat.includes(v)));
  const vocab = [...new Set(docs.flatMap((d) => d.stems))];

  return (query: string): SearchResult => {
    const all = docs.map((_, i) => i);
    const flat = compact(query);
    if (!flat) return { hits: all, exact: true };

    const whole = codeVariants(flat);
    const isWhole = docs.map((d) => whole.some((v) => d.flat.includes(v)));
    // сначала артикулы, которые начинаются с запроса («SP» → SP677), потом слова с этого места, потом середина («VSPZ»)
    const wholeOrder = (i: number) => (whole.some((v) => docs[i].flat.startsWith(v)) ? -3 : whole.some((v) => docs[i].tokens.some((t) => t.startsWith(v))) ? -2 : -1);
    const isCross = docs.map((_, i) => crossHas(i, whole).length > 0);

    let parts = low(query).split(/[\s,;()"«»]+/).filter((p) => compact(p));
    if (parts.length > 1) parts = parts.filter((p) => !STOP.has(p));

    // марку чужого номера засчитываем только вместе с самим номером: «mann w917», но не просто «mann»
    const numbers = parts.filter(hasDigit).map((p) => codeVariants(compact(p)));
    const crossBrand = docs.map((_, i) => numbers.flatMap((n) => crossHas(i, n)).map((c) => c.brand));

    // на каждую часть запроса: в какой позиции карточки она нашлась, -1 если нет
    const found = parts.map((part) => {
      if (hasDigit(part)) {
        const codes = codeVariants(compact(part));
        return docs.map((d, i) => (codes.some((c) => d.flat.includes(c)) ? 0 : crossHas(i, codes).length ? 50 : -1));
      }
      const list = words(part).map(stem);
      const at = (needs: string[]) =>
        docs.map((d) => {
          const pos = needs.map((n) => d.stems.findIndex((s) => s.startsWith(n)));
          return pos.includes(-1) ? -1 : Math.min(...pos);
        });
      const some = (r: number[]) => r.some((n) => n >= 0);
      const merge = (a: number[], b: number[]) => a.map((n, i) => (n >= 0 ? n : b[i]));
      const syn = (w: string) => SYN.get(w);
      let res = at(list);
      if (list.length === 1 && syn(list[0])) res = merge(res, at(syn(list[0])!));
      if (list.length === 1) {
        const names = [list[0], ...(syn(list[0]) ?? [])];
        res = merge(res, crossBrand.map((b) => (names.some((n) => n.length > 1 && b.some((x) => x.startsWith(n))) ? 50 : -1)));
      }
      if (some(res)) return res;
      // ничего не нашлось: пробуем исправить опечатку
      const fixed = list.flatMap((w) => {
        if (vocab.some((v) => v.startsWith(w))) return [w];
        const c = closest(w, [...vocab, ...SYN.keys()]);
        return c ? (syn(c) ?? [c]) : [w];
      });
      res = at(fixed);
      if (some(res)) return res;
      // короткий код без цифр внутри артикула, например «ulpk»
      const codes = codeVariants(compact(part));
      return compact(part).length < 2 ? res : docs.map((d) => (codes.some((c) => d.flat.includes(c)) ? 9 : -1));
    });

    const order = (i: number) => (isWhole[i] ? wholeOrder(i) : isCross[i] ? 50 : Math.min(...found.map((f) => (f[i] < 0 ? 99 : f[i]))));
    const full = all.filter((i) => isWhole[i] || isCross[i] || (found.length > 0 && found.every((f) => f[i] >= 0)));
    if (full.length) return { hits: full.sort((a, b) => order(a) - order(b) || a - b), exact: true };

    // неизвестный артикул похожим не заменяем: лучше честно сказать, что его нет
    if (parts.some((p, k) => hasDigit(p) && found[k].every((n) => n < 0))) return { hits: [], exact: false };

    // частичные совпадения: редкое слово (марка) важнее частого («фильтр»)
    const weight = found.map((f) => {
      const n = f.filter((x) => x >= 0).length;
      return n ? 1 / n : 0;
    });
    const score = all.map((i) => found.reduce((s, f, k) => s + (f[i] >= 0 ? weight[k] : 0), 0));
    const top = Math.max(0, ...score);
    if (!top) return { hits: [], exact: false };
    return { hits: all.filter((i) => score[i] >= top * 0.999), exact: false };
  };
}
