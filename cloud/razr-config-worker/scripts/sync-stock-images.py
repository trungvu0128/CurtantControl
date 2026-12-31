#!/usr/bin/env python3
"""Sync curtain backdrop and Razr II room preview images from app source into public/stock/*.webp."""

from pathlib import Path
from PIL import Image, ImageOps

SCRIPT_DIR = Path(__file__).resolve().parent
WORKER_DIR = SCRIPT_DIR.parent
REPO_ROOT = WORKER_DIR.parent.parent
BACKGROUNDS_DIR = REPO_ROOT / "src" / "CurtantControl" / "Backgrounds"
RAZR2_ASSETS_DIR = REPO_ROOT / "src" / "CurtantControl" / "Assets" / "RazrII"
STOCK_DIR = WORKER_DIR / "public" / "stock"

MAX_DIM = 480
WEBP_QUALITY = 84
WEBP_METHOD = 6
EXPECTED_COUNT = 25


def convert_to_webp(src: Path, dst: Path) -> tuple[tuple[int, int], tuple[int, int], int]:
    with Image.open(src) as im:
        im = ImageOps.exif_transpose(im)
        has_alpha = im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info)
        converted = im.convert("RGBA" if has_alpha else "RGB")
        orig_size = converted.size
        if max(converted.size) > MAX_DIM:
            converted.thumbnail((MAX_DIM, MAX_DIM), Image.Resampling.LANCZOS)
        new_size = converted.size
        converted.save(dst, format="WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
    return orig_size, new_size, dst.stat().st_size


def main() -> None:
    STOCK_DIR.mkdir(parents=True, exist_ok=True)
    sources = [
        *sorted(BACKGROUNDS_DIR.glob("*.png")),
        # Only room JPGs belong in stock; skip camera.png app UI icon.
        *sorted(RAZR2_ASSETS_DIR.glob("*.jpg")),
    ]

    written: list[Path] = []
    total_bytes = 0
    for src in sources:
        dst = STOCK_DIR / f"{src.stem}.webp"
        orig_size, new_size, size_bytes = convert_to_webp(src, dst)
        written.append(dst)
        total_bytes += size_bytes
        print(
            f"{src.relative_to(REPO_ROOT)} -> {dst.name} "
            f"({orig_size[0]}x{orig_size[1]} -> {new_size[0]}x{new_size[1]}, {size_bytes:,} B)"
        )

    assert len(written) == EXPECTED_COUNT, f"Expected {EXPECTED_COUNT} WebP files, wrote {len(written)}"
    print(f"\nSynced {len(written)} WebP stock images ({total_bytes:,} bytes total) into {STOCK_DIR}")


if __name__ == "__main__":
    main()
