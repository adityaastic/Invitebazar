"""
Incremental unique-artwork applier:
Scans both the conversation artifact directory and storage/theme-art/ for any
per-template unique artwork files named `im<NNN>_<tag>*.jpg`, then for each one:
  1) Copies to storage/theme-art/im<NNN>-unique.jpg
  2) Auto-measures center safe-zone luminance for razor-sharp text contrast
  3) Renders its own 14s 1080x1920 24fps clean animated HD video -> public/templates/themes/im<NNN>-unique.mp4
  4) Upgrades public/templates/custom/<slug>/source.json
  5) Renders crisp 720x1280 thumbnail-hd.webp & 540x960 baked-text hover preview.mp4
  6) Updates src/data/templates.json (s3HDVideoUrl & s3VideoUrl)
"""

import json
import os
import re
import shutil
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(os.getcwd())
sys.path.insert(0, str(ROOT / "scripts"))
import importlib.util

spec = importlib.util.spec_from_file_location("upmod", ROOT / "scripts" / "upgrade-custom-templates-hd.py")
upmod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upmod)

ARTIFACT_DIR = Path(r"C:\Users\Administrator\.gemini\antigravity\brain\eefeaf98-1ee4-4a7e-9c9c-5a52153c3620")
ART_DIR = ROOT / "storage" / "theme-art"
THEMES_DIR = ROOT / "public" / "templates" / "themes"
CUSTOM_DIR = ROOT / "public" / "templates" / "custom"
TEMPLATES_JSON = ROOT / "src" / "data" / "templates.json"

# Optional custom palette overrides per template ID (falls back to auto luminance palette)
CUSTOM_PALETTES = {
    "custom_ib_im305": {
        "dark": False,
        "primary": "#0F4D37",
        "secondary": "#8B5A18",
        "accent": "#C69332",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "custom_ib_im304": {
        "dark": False,
        "primary": "#7D161A",
        "secondary": "#8F5014",
        "accent": "#CC8C28",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
        "upper_safe": True,
    },
    "custom_ib_im302": {
        "dark": False,
        "primary": "#7E1622",
        "secondary": "#8A5416",
        "accent": "#C98D2B",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "custom_ib_im300": {
        "dark": False,
        "primary": "#86141A",
        "secondary": "#8B5614",
        "accent": "#CC912C",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
    },
}


def auto_palette(img_path: Path, tid: str) -> dict:
    if tid in CUSTOM_PALETTES:
        return CUSTOM_PALETTES[tid]
    img = Image.open(img_path).convert("RGB")
    w, h = img.size
    crop = np.array(img.crop((int(w * 0.22), int(h * 0.24), int(w * 0.78), int(h * 0.65))), dtype=np.float32)
    luma = float((0.299 * crop[:, :, 0] + 0.587 * crop[:, :, 1] + 0.114 * crop[:, :, 2]).mean())
    if luma < 145:
        return {
            "dark": True,
            "primary": "#FCE9B6",
            "secondary": "#F0CA7D",
            "accent": "#E2B250",
            "shadow": "rgba(12,6,14,0.72)",
            "title_font": "Cinzel",
            "sub_font": "Playfair Display",
            "particle": "gold",
        }
    return {
        "dark": False,
        "primary": "#6F1A22",
        "secondary": "#865218",
        "accent": "#C48F2E",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    }


def discover_unique_artworks() -> dict[str, Path]:
    found: dict[str, Path] = {}
    # 1. Check artifact dir for im<NNN>_*.jpg (prefer non-v2 primary unless only v2 exists)
    if ARTIFACT_DIR.exists():
        for p in sorted(ARTIFACT_DIR.glob("im[0-9][0-9][0-9]_*.jpg")):
            if "_v2_" in p.name:
                continue
            m = re.match(r"^(im\d{3})_", p.name.lower())
            if m:
                tid = f"custom_ib_{m.group(1)}"
                found[tid] = p
    # 2. Also check storage/theme-art/im<NNN>-unique.jpg
    for p in sorted(ART_DIR.glob("im[0-9][0-9][0-9]-unique.jpg")):
        m = re.match(r"^(im\d{3})-unique\.jpg$", p.name.lower())
        if m:
            tid = f"custom_ib_{m.group(1)}"
            found.setdefault(tid, p)
    return found


def main():
    force = "--force" in sys.argv
    templates = json.loads(TEMPLATES_JSON.read_text(encoding="utf-8"))
    by_id = {t["_id"]: t for t in templates}
    discovered = discover_unique_artworks()
    print(f"Discovered {len(discovered)} per-template unique artworks: {sorted(discovered.keys())}")

    to_process = []
    for tid, src_img in sorted(discovered.items()):
        tpl = by_id.get(tid)
        if not tpl:
            continue
        code = tid.replace("custom_ib_", "")
        theme_key = f"{code}-unique"
        dst_art = ART_DIR / f"{theme_key}.jpg"
        dst_mp4 = THEMES_DIR / f"{theme_key}.mp4"
        if not force and dst_mp4.exists() and tpl.get("s3HDVideoUrl") == f"/templates/themes/{theme_key}.mp4":
            continue
        if src_img.resolve() != dst_art.resolve():
            shutil.copy2(src_img, dst_art)
        upmod.THEME_CONFIG[theme_key] = auto_palette(dst_art, tid)
        to_process.append((tpl, theme_key))

    if not to_process:
        print("All discovered unique artworks are already applied!")
        return

    print(f"Rendering {len(to_process)} unique Full-HD 1080p theme videos...")
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(upmod.render_animated_theme_video, tk) for _, tk in to_process]
        for f in as_completed(futs):
            print(f.result(), flush=True)

    print(f"Updating {len(to_process)} source.json + HD thumbnails + hover preview MP4s...")
    def build_one(tpl, theme_key):
        slug = tpl["slug"]
        tpl_dir = CUSTOM_DIR / slug
        src_path = tpl_dir / "source.json"
        texts = upmod.extract_texts_from_source(src_path)
        new_src = upmod.build_upgraded_source_json(texts, theme_key)
        # If artwork has tall couple/mandap at bottom (like IM304), shift text slightly upward so it sits cleanly above the couple
        if upmod.THEME_CONFIG[theme_key].get("upper_safe"):
            for comp in new_src["elements"]:
                for el in comp.get("elements", []):
                    y_val = float(str(el.get("y", "40%")).replace("%", ""))
                    el["y"] = f"{max(18.0, y_val - 7.5):.1f}%"
        src_path.write_text(json.dumps(new_src, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        hd_thumb = tpl_dir / "thumbnail-hd.webp"
        text_layer = upmod.render_hd_thumbnail_and_text_overlay(slug, theme_key, texts, hd_thumb)
        (tpl_dir / "thumbnail.webp").write_bytes(hd_thumb.read_bytes())

        theme_mp4 = THEMES_DIR / f"{theme_key}.mp4"
        preview_mp4 = tpl_dir / "preview.mp4"
        upmod.render_hover_preview_mp4(theme_mp4, text_layer, preview_mp4)

        tpl["s3HDVideoUrl"] = f"/templates/themes/{theme_key}.mp4"
        tpl["s3VideoUrl"] = f"/templates/custom/{slug}/preview.mp4"
        tpl["duration"] = "14"
        return f"  [applied unique] {tpl['title']} -> {theme_key}"

    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(build_one, tpl, tk) for tpl, tk in to_process]
        for f in as_completed(futs):
            print(f.result(), flush=True)

    TEMPLATES_JSON.write_text(json.dumps(templates, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Updated src/data/templates.json successfully!")


if __name__ == "__main__":
    main()
