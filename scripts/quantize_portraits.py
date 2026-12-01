#!/usr/bin/env python3
"""Deterministic studio portrait quantization & 64x64 pixel-grid alignment pipeline.

Recovers each expression sheet's native pixel-art lattice to remove JPEG artifacts,
segments the 3 busts (neutral left, happy center, surprised right), aligns all 3 busts
per character onto a uniform 64x64 canvas (bottom-anchored shoulders, 4px top margin,
solid #efe4cf cream plaster background), downsamples cleanly with per-character
facial-contrast phase selection, and quantizes in perceptual CIE Lab space onto the
Master Pastoral Palette plus a compact 11-color portrait ramp (46 colors <= 48).
"""

from __future__ import annotations

import argparse
from collections import deque
from dataclasses import dataclass
from pathlib import Path
import re
from typing import Iterable

import numpy as np
from PIL import Image

TARGET_SIZE = 64
TOP_PADDING_PX = 4
SIDE_PADDING_PX = 2
BACKGROUND_HEX = "#efe4cf"
BACKGROUND_RGB = (239, 228, 207)

# Compact 11-color portrait bridge ramp paired with the 35 master palette colors (total = 46 <= 48).
PORTRAIT_BRIDGE_HEXES: tuple[str, ...] = (
    "#fce2c4",  # warm peach skin highlight
    "#f5c496",  # warm skin main tone
    "#d9946c",  # warm skin mid shadow
    "#a66444",  # deep skin shadow
    "#ea8b82",  # warm rosy coral blush
    "#2e2438",  # warm-dark pixel ink outline
    "#472a20",  # deep brow / beard / hair shadow
    "#9e5232",  # warm chestnut hair
    "#faf6ee",  # crisp eye highlight / teeth / scarf cream
    "#2a3040",  # dark slate hair / shirt shadow
    "#244d5c",  # deep teal shadow
)

EXPRESSIONS: tuple[str, str, str] = ("neutral", "happy", "surprised")

DEFAULT_SOURCE_SHEETS: dict[str, Path] = {
    "mina": Path(
        "/Users/damao/.gemini/antigravity/brain/1b0098cd-721a-4d54-a2f2-91db907be8e1/mina_portrait_sheet_1796106849595.jpg"
    ),
    "bram": Path(
        "/Users/damao/.gemini/antigravity/brain/1b0098cd-721a-4d54-a2f2-91db907be8e1/bram_portraits_1796106850844.jpg"
    ),
    "sora": Path(
        "/Users/damao/.gemini/antigravity/brain/1b0098cd-721a-4d54-a2f2-91db907be8e1/sora_portrait_sheet_1796106852999.jpg"
    ),
    "oren": Path(
        "/Users/damao/.gemini/antigravity/brain/1b0098cd-721a-4d54-a2f2-91db907be8e1/elder_oren_portrait_sheet_v2_1796106877006.jpg"
    ),
}


@dataclass(frozen=True)
class BustCrop:
    rgb: np.ndarray
    fg_mask: np.ndarray

    @property
    def width(self) -> int:
        return int(self.rgb.shape[1])

    @property
    def height(self) -> int:
        return int(self.rgb.shape[0])


def hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    clean = hex_color.lstrip("#")
    return (int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16))


def load_master_palette(palette_ts_path: Path) -> list[str]:
    text = palette_ts_path.read_text(encoding="utf-8")
    match = re.search(r"export const PALETTE = \{(.*?)\} as const;", text, re.S)
    if not match:
        raise ValueError(f"Could not locate PALETTE block in {palette_ts_path}")
    master_hexes = [h.lower() for h in re.findall(r"#[0-9a-fA-F]{6}", match.group(1))]
    combined: list[str] = []
    seen: set[str] = set()
    for hex_color in (*master_hexes, *(h.lower() for h in PORTRAIT_BRIDGE_HEXES)):
        if hex_color not in seen:
            seen.add(hex_color)
            combined.append(hex_color)
    return combined


def rgb_to_lab(rgb_u8: np.ndarray) -> np.ndarray:
    """Convert (..., 3) uint8 sRGB array to CIE Lab (D65)."""
    srgb = rgb_u8.astype(np.float64) / 255.0
    linear = np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)
    m = np.array(
        [
            [0.4124564, 0.3575761, 0.1804375],
            [0.2126729, 0.7151522, 0.0721750],
            [0.0193339, 0.1191920, 0.9503041],
        ],
        dtype=np.float64,
    )
    xyz = linear @ m.T
    xyz_ref = np.array([0.95047, 1.00000, 1.08883], dtype=np.float64)
    xyz_norm = xyz / xyz_ref
    delta = 6.0 / 29.0
    f = np.where(
        xyz_norm > delta**3,
        np.cbrt(xyz_norm),
        xyz_norm / (3.0 * delta**2) + 4.0 / 29.0,
    )
    l = 116.0 * f[..., 1] - 16.0
    a = 500.0 * (f[..., 0] - f[..., 1])
    b = 200.0 * (f[..., 1] - f[..., 2])
    return np.stack([l, a, b], axis=-1)


def detect_native_grid_dims(arr: np.ndarray) -> tuple[int, int]:
    """Detect the sheet's native pixel-art dimensions by maximizing cell-edge gradients."""
    f = arr.astype(np.float64)
    dx = np.abs(np.diff(f, axis=1)).mean(axis=(0, 2))
    dy = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
    h, w, _ = arr.shape
    nw = max(
        range(220, 256),
        key=lambda n: float(
            dx[np.clip(np.round(np.arange(1, n) * (w / n)).astype(int) - 1, 0, len(dx) - 1)].mean()
        ),
    )
    nh = max(
        range(120, 148),
        key=lambda n: float(
            dy[np.clip(np.round(np.arange(1, n) * (h / n)).astype(int) - 1, 0, len(dy) - 1)].mean()
        ),
    )
    return nw, nh


def recover_native_grid(arr: np.ndarray, nw: int, nh: int) -> np.ndarray:
    """Sample the central region of each native cell via median to remove JPEG noise cleanly."""
    h, w, _ = arr.shape
    native = np.zeros((nh, nw, 3), dtype=np.uint8)
    for y in range(nh):
        y0 = int(round((y + 0.25) * h / nh))
        y1 = max(y0 + 1, int(round((y + 0.75) * h / nh)))
        for x in range(nw):
            x0 = int(round((x + 0.25) * w / nw))
            x1 = max(x0 + 1, int(round((x + 0.75) * w / nw)))
            native[y, x] = np.median(arr[y0:y1, x0:x1], axis=(0, 1)).astype(np.uint8)
    return native


def flood_exterior_background(
    crop_rgb: np.ndarray,
    sheet_bg: np.ndarray,
    threshold: float = 24.0,
) -> np.ndarray:
    """Marks exterior background via border BFS so interior cream/white pixels stay untouched."""
    h, w, _ = crop_rgb.shape
    dist = np.linalg.norm(crop_rgb.astype(np.float64) - sheet_bg[None, None, :], axis=2)
    bg_candidate = dist <= threshold

    exterior_bg = np.zeros((h, w), dtype=bool)
    queue: deque[tuple[int, int]] = deque()

    for x in range(w):
        if bg_candidate[0, x]:
            exterior_bg[0, x] = True
            queue.append((0, x))
        if bg_candidate[h - 1, x] and not exterior_bg[h - 1, x]:
            exterior_bg[h - 1, x] = True
            queue.append((h - 1, x))
    for y in range(h):
        if bg_candidate[y, 0] and not exterior_bg[y, 0]:
            exterior_bg[y, 0] = True
            queue.append((y, 0))
        if bg_candidate[y, w - 1] and not exterior_bg[y, w - 1]:
            exterior_bg[y, w - 1] = True
            queue.append((y, w - 1))

    while queue:
        cy, cx = queue.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not exterior_bg[ny, nx] and bg_candidate[ny, nx]:
                exterior_bg[ny, nx] = True
                queue.append((ny, nx))

    return ~exterior_bg


def segment_three_busts(sheet_path: Path) -> list[BustCrop]:
    arr = np.array(Image.open(sheet_path).convert("RGB"), dtype=np.uint8)
    nw, nh = detect_native_grid_dims(arr)
    native = recover_native_grid(arr, nw, nh)

    bg_samples = np.concatenate(
        [
            native[:4, :4].reshape(-1, 3),
            native[:4, -4:].reshape(-1, 3),
            native[-4:, :4].reshape(-1, 3),
            native[-4:, -4:].reshape(-1, 3),
        ],
        axis=0,
    )
    sheet_bg = np.median(bg_samples, axis=0)
    fg_rough = np.linalg.norm(native.astype(np.float64) - sheet_bg[None, None, :], axis=2) > 20.0

    col_fg = fg_rough.any(axis=0)
    runs: list[tuple[int, int]] = []
    in_run = False
    start = 0
    for x, active in enumerate(col_fg):
        if active and not in_run:
            in_run = True
            start = x
        elif not active and in_run:
            in_run = False
            runs.append((start, x - 1))
    if in_run:
        runs.append((start, len(col_fg) - 1))

    bust_spans = [r for r in runs if r[1] - r[0] + 1 >= 10]
    if len(bust_spans) != 3:
        raise ValueError(
            f"Expected 3 bust horizontal clusters in {sheet_path.name}, found {len(bust_spans)}: {bust_spans}"
        )

    busts: list[BustCrop] = []
    for raw_x0, raw_x1 in bust_spans:
        ys = np.where(fg_rough[:, raw_x0 : raw_x1 + 1].any(axis=1))[0]
        raw_y0 = int(ys[0])
        raw_y1 = int(ys[-1])

        pad_x0 = max(0, raw_x0 - 1)
        pad_x1 = min(nw - 1, raw_x1 + 1)
        pad_y0 = max(0, raw_y0 - 1)
        pad_y1 = min(nh - 1, raw_y1 + 1)

        crop = native[pad_y0 : pad_y1 + 1, pad_x0 : pad_x1 + 1]
        fg = flood_exterior_background(crop, sheet_bg)
        fys, fxs = np.where(fg)
        busts.append(
            BustCrop(
                rgb=crop[int(fys.min()) : int(fys.max()) + 1, int(fxs.min()) : int(fxs.max()) + 1],
                fg_mask=fg[int(fys.min()) : int(fys.max()) + 1, int(fxs.min()) : int(fxs.max()) + 1],
            )
        )
    return busts


def select_best_phase_y(busts: list[BustCrop], scale: float, avail_w: int, avail_h: int) -> float:
    """Pick uniform vertical sampling phase per character preserving eye/mouth line clarity."""
    best_ph = 0.5
    best_score = -1.0
    for ph in (0.25, 0.35, 0.45, 0.5, 0.55, 0.65, 0.75):
        total_score = 0.0
        for bust in busts:
            sh, sw = bust.height, bust.width
            dw = max(1, min(avail_w, int(round(sw * scale))))
            dh = max(1, min(avail_h, int(round(sh * scale))))
            sys = np.clip(np.floor((np.arange(dh) + ph) * sh / dh).astype(int), 0, sh - 1)
            sxs = np.clip(np.floor((np.arange(dw) + 0.5) * sw / dw).astype(int), 0, sw - 1)
            sub = bust.rgb[np.ix_(sys, sxs)].astype(np.float64)
            sub_fg = bust.fg_mask[np.ix_(sys, sxs)]

            y0, y1 = int(dh * 0.25), int(dh * 0.68)
            x0, x1 = int(dw * 0.20), int(dw * 0.80)
            face = sub[y0:y1, x0:x1]
            face_fg = sub_fg[y0:y1, x0:x1]
            luma = 0.299 * face[:, :, 0] + 0.587 * face[:, :, 1] + 0.114 * face[:, :, 2]
            vdiff = np.abs(np.diff(luma, axis=0)) * (face_fg[:-1] & face_fg[1:])
            total_score += float(vdiff.sum())
        if total_score > best_score:
            best_score = total_score
            best_ph = ph
    return best_ph


def downsample_and_quantize_bust(
    bust: BustCrop,
    scale: float,
    phase_y: float,
    palette_rgb: np.ndarray,
    palette_lab: np.ndarray,
) -> Image.Image:
    avail_w = TARGET_SIZE - SIDE_PADDING_PX * 2
    avail_h = TARGET_SIZE - TOP_PADDING_PX
    sh, sw = bust.height, bust.width
    dw = max(1, min(avail_w, int(round(sw * scale))))
    dh = max(1, min(avail_h, int(round(sh * scale))))
    ox = (TARGET_SIZE - dw) // 2
    oy = TARGET_SIZE - dh

    sys = np.clip(np.floor((np.arange(dh) + phase_y) * sh / dh).astype(int), 0, sh - 1)
    sxs = np.clip(np.floor((np.arange(dw) + 0.5) * sw / dw).astype(int), 0, sw - 1)
    sampled_rgb = bust.rgb[np.ix_(sys, sxs)]
    sampled_fg = bust.fg_mask[np.ix_(sys, sxs)]

    canvas = np.tile(np.array(BACKGROUND_RGB, dtype=np.uint8), (TARGET_SIZE, TARGET_SIZE, 1))
    if sampled_fg.any():
        fg_lab = rgb_to_lab(sampled_rgb[sampled_fg])
        diffs = fg_lab[:, None, :] - palette_lab[None, :, :]
        nearest_idx = np.argmin(np.sum(diffs * diffs, axis=2), axis=1)
        patch = np.tile(np.array(BACKGROUND_RGB, dtype=np.uint8), (dh, dw, 1))
        patch[sampled_fg] = palette_rgb[nearest_idx]
        canvas[oy : oy + dh, ox : ox + dw] = patch

    return Image.fromarray(canvas, mode="RGB")


def generate_portraits(
    repo_root: Path,
    sources: dict[str, Path] | None = None,
    output_dir: Path | None = None,
) -> tuple[list[Path], set[str]]:
    palette_hexes = load_master_palette(repo_root / "src" / "content" / "palette.ts")
    if len(palette_hexes) > 48:
        raise ValueError(f"Combined portrait palette has {len(palette_hexes)} colors (> 48 limit)")

    palette_rgb = np.array([hex_to_rgb(h) for h in palette_hexes], dtype=np.uint8)
    palette_lab = rgb_to_lab(palette_rgb)

    src_map = sources or DEFAULT_SOURCE_SHEETS
    out_dir = output_dir or (repo_root / "public" / "assets" / "portraits")
    out_dir.mkdir(parents=True, exist_ok=True)

    avail_w = TARGET_SIZE - SIDE_PADDING_PX * 2
    avail_h = TARGET_SIZE - TOP_PADDING_PX

    written_paths: list[Path] = []
    used_hexes: set[str] = set()

    for char_id, sheet_path in src_map.items():
        busts = segment_three_busts(sheet_path)
        max_w = max(b.width for b in busts)
        max_h = max(b.height for b in busts)
        uniform_scale = min(avail_w / max_w, avail_h / max_h)
        phase_y = select_best_phase_y(busts, uniform_scale, avail_w, avail_h)

        for expr, bust in zip(EXPRESSIONS, busts):
            out_img = downsample_and_quantize_bust(
                bust, uniform_scale, phase_y, palette_rgb, palette_lab
            )
            out_path = out_dir / f"{char_id}_{expr}.png"
            out_img.save(out_path, format="PNG", optimize=True)
            written_paths.append(out_path)

            arr = np.array(out_img).reshape(-1, 3)
            for r, g, b in np.unique(arr, axis=0):
                used_hexes.add(f"#{int(r):02x}{int(g):02x}{int(b):02x}")

    return written_paths, used_hexes


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Quantize Glimmerbrook character portraits to 64x64 PNGs."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=Path(__file__).resolve().parent.parent,
        help="Repository root directory containing src/content/palette.ts",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Optional output directory (defaults to <repo-root>/public/assets/portraits)",
    )
    args = parser.parse_args(list(argv) if argv is not None else None)

    written, used_hexes = generate_portraits(args.repo_root, output_dir=args.out_dir)
    palette_total = len(load_master_palette(args.repo_root / "src" / "content" / "palette.ts"))
    print(
        f"Generated {len(written)} 64x64 portraits using {len(used_hexes)} unique colors "
        f"(palette cap: {palette_total} <= 48):"
    )
    for path in written:
        print(f"  - {path.relative_to(args.repo_root)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
