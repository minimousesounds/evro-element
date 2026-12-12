"""Убирает фон с фото товаров: остаётся сам товар на белом (jpg) или прозрачном (png) фоне.

    python scripts/remove_bg.py                      # все фото в public/uploads/products
    python scripts/remove_bg.py sp926m.jpg sp690.jpg # только эти
    python scripts/remove_bg.py --out папка          # не трогать сайт, сложить результат в папку для просмотра

Нужен `pip install "rembg[cpu]"` (при первом запуске скачивает модель BiRefNet ~1 ГБ, около минуты на фото).
Оригиналы сохраняются в photos-original/ и при повторном запуске берутся оттуда,
поэтому скрипт можно гонять сколько угодно раз. Имена файлов не меняются, ссылки в товарах остаются.
"""

import argparse
import shutil
import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

ROOT = Path(__file__).resolve().parent.parent
PHOTOS = ROOT / "public" / "uploads" / "products"
ORIGINALS = ROOT / "photos-original"
EXTS = {".jpg", ".jpeg", ".png", ".webp"}
PAD = 0.06  # поля вокруг товара, доля от большей стороны


def process(src: Path, session) -> Image.Image:
    img = Image.open(src).convert("RGB")
    cut = remove(img, session=session, post_process_mask=True)
    alpha = cut.getchannel("A").point(lambda a: 255 if a > 24 else 0)
    box = alpha.getbbox()
    if not box:
        raise ValueError("товар не найден")
    cut = cut.crop(box)
    pad = int(max(cut.size) * PAD)
    canvas = Image.new("RGBA", (cut.width + 2 * pad, cut.height + 2 * pad), (255, 255, 255, 0))
    canvas.alpha_composite(cut, (pad, pad))
    return canvas


def save(img: Image.Image, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.suffix.lower() == ".png":
        img.save(dest, optimize=True)
        return
    white = Image.new("RGBA", img.size, (255, 255, 255, 255))
    white.alpha_composite(img)
    white.convert("RGB").save(dest, quality=88, optimize=True, progressive=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("files", nargs="*", help="имена файлов в public/uploads/products")
    ap.add_argument("--out", help="папка для результата вместо сайта")
    ap.add_argument("--model", default="birefnet-general")
    args = ap.parse_args()

    files = [PHOTOS / f for f in args.files] if args.files else sorted(p for p in PHOTOS.iterdir() if p.suffix.lower() in EXTS)
    session = new_session(args.model)
    ORIGINALS.mkdir(exist_ok=True)
    failed = 0
    for path in files:
        original = ORIGINALS / path.name
        if not original.exists():
            if not path.exists():
                print(f"нет файла: {path.name}")
                failed += 1
                continue
            shutil.copy2(path, original)
        try:
            result = process(original, session)
        except Exception as e:  # одно плохое фото не должно останавливать остальные
            print(f"{path.name}: {e}")
            failed += 1
            continue
        save(result, Path(args.out) / path.name if args.out else path)
        print(f"ok {path.name}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
