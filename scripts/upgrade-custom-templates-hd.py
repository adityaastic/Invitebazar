"""
Upgrade all 56 custom InviteBazar templates (IM258-IM314) to ultra-premium
Full-HD illustrated templates:
  1) Renders 18 Full-HD 1080x1920 14s animated clean theme videos with Ken Burns
     motion, subtle floating golden bokeh/petals, shimmer, and wedding audio
     (public/templates/themes/<theme>.mp4 -> s3HDVideoUrl).
  2) Upgrades all 56 source.json files with tailored editorial font pairings,
     high-contrast luxury palettes, ornamental gold dividers, and safe-zone layout.
  3) Renders 56 crisp 720x1280 HD WebP thumbnails (public/templates/custom/<slug>/thumbnail-hd.webp).
  4) Renders 56 compact 540x960 8s baked-text hover preview MP4s
     (public/templates/custom/<slug>/preview.mp4 -> s3VideoUrl) so hovering any
     card plays the full illustrated invitation with animated sample text.
  5) Updates src/data/templates.json cleanly.
"""

import json
import math
import os
import random
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(os.getcwd())
ART_DIR = ROOT / "storage" / "theme-art"
THEMES_DIR = ROOT / "public" / "templates" / "themes"
CUSTOM_DIR = ROOT / "public" / "templates" / "custom"
TEMPLATES_JSON = ROOT / "src" / "data" / "templates.json"
FONTS_STORAGE = ROOT / "storage" / "fonts"
TEMPLATE_MAKER_DIR = Path(r"D:\template-maker")
AUDIO_SRC = TEMPLATE_MAKER_DIR / "public" / "assets" / "audio" / "wedding-song.mp3"

# Pick an existing theme mp4 as audio fallback if wedding-song.mp3 is unavailable
FALLBACK_AUDIO_MP4 = THEMES_DIR / "ivory-palace.mp4"

THEMES_DIR.mkdir(parents=True, exist_ok=True)

# 18 illustrated themes + 1 existing pahadi-wedding
THEME_CONFIG = {
    "sikh-gurudwara": {
        "dark": False,
        "primary": "#6E1D1B",
        "secondary": "#8B5E1A",
        "accent": "#C49533",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "devotional-satsang": {
        "dark": False,
        "primary": "#7A1E14",
        "secondary": "#8E5210",
        "accent": "#C98924",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
    },
    "sehra-courtyard": {
        "dark": True,
        "primary": "#FCE8B2",
        "secondary": "#F2C97D",
        "accent": "#E5B454",
        "shadow": "rgba(25,4,8,0.65)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "peshwai-paithani": {
        "dark": False,
        "primary": "#761428",
        "secondary": "#875316",
        "accent": "#C48D2B",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
    },
    "pool-party-tropical": {
        "dark": False,
        "primary": "#0C4A5E",
        "secondary": "#B83B5E",
        "accent": "#D49B38",
        "shadow": None,
        "title_font": "Playfair Display",
        "sub_font": "Montserrat",
        "particle": "sparkle",
    },
    "pool-party-boho": {
        "dark": False,
        "primary": "#6B2D38",
        "secondary": "#8F5238",
        "accent": "#C98A5B",
        "shadow": None,
        "title_font": "Playfair Display",
        "sub_font": "Cormorant Garamond",
        "particle": "rose",
    },
    "mayra-marigold": {
        "dark": False,
        "primary": "#7E1719",
        "secondary": "#945012",
        "accent": "#D48824",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
    },
    "starry-lantern": {
        "dark": True,
        "primary": "#FFF0C8",
        "secondary": "#EBD094",
        "accent": "#E3B85A",
        "shadow": "rgba(8,12,28,0.72)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "pastel-rose": {
        "dark": False,
        "primary": "#68293A",
        "secondary": "#7D5248",
        "accent": "#C49566",
        "shadow": None,
        "title_font": "Playfair Display",
        "sub_font": "Cormorant Garamond",
        "particle": "rose",
    },
    "udaipur-lake": {
        "dark": True,
        "primary": "#FFF5DA",
        "secondary": "#F7D994",
        "accent": "#E5BE66",
        "shadow": "rgba(18,26,52,0.75)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "baraat-haveli": {
        "dark": False,
        "primary": "#7B1818",
        "secondary": "#8E4B15",
        "accent": "#C7862B",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "marigold",
    },
    "banarasi-brocade": {
        "dark": True,
        "primary": "#FDEAB6",
        "secondary": "#F2CA7B",
        "accent": "#E5B24B",
        "shadow": "rgba(42,6,10,0.70)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "ivory-gold-palace": {
        "dark": False,
        "primary": "#6C1D24",
        "secondary": "#7E591E",
        "accent": "#BE933B",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "sunset-beach": {
        "dark": False,
        "primary": "#6A2426",
        "secondary": "#8A4624",
        "accent": "#C98548",
        "shadow": None,
        "title_font": "Playfair Display",
        "sub_font": "Cormorant Garamond",
        "particle": "sparkle",
    },
    "peacock-mandala": {
        "dark": True,
        "primary": "#FCE9B4",
        "secondary": "#EBD08B",
        "accent": "#DFB04F",
        "shadow": "rgba(4,28,26,0.72)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
    "lotus-radha-krishna": {
        "dark": True,
        "primary": "#FFF1C8",
        "secondary": "#F2D186",
        "accent": "#E3B652",
        "shadow": "rgba(8,22,48,0.75)",
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "rose",
    },
    "christian-ivory-pearl": {
        "dark": False,
        "primary": "#3D3430",
        "secondary": "#7B6148",
        "accent": "#BFA065",
        "shadow": None,
        "title_font": "Cormorant Garamond",
        "sub_font": "Playfair Display",
        "particle": "sparkle",
    },
    "nikah-emerald-gold": {
        "dark": True,
        "primary": "#FCEBB8",
        "secondary": "#E9CA7E",
        "accent": "#DFB451",
        "shadow": "rgba(4,30,22,0.75)",
        "title_font": "Cinzel",
        "sub_font": "Amiri",
        "particle": "gold",
    },
    "pahadi-wedding": {
        "dark": False,
        "primary": "#6E1D1B",
        "secondary": "#7E591E",
        "accent": "#BE933B",
        "shadow": None,
        "title_font": "Cinzel",
        "sub_font": "Playfair Display",
        "particle": "gold",
    },
}

# Exact 1-to-1 mapping of all 56 custom templates to their bespoke illustrated theme
TEMPLATE_THEME_MAP = {
    "custom_ib_im258": "sikh-gurudwara",
    "custom_ib_im259": "devotional-satsang",
    "custom_ib_im260": "sehra-courtyard",
    "custom_ib_im261": "baraat-haveli",
    "custom_ib_im262": "peshwai-paithani",
    "custom_ib_im263": "peshwai-paithani",
    "custom_ib_im264": "pool-party-tropical",
    "custom_ib_im265": "pool-party-boho",
    "custom_ib_im266": "mayra-marigold",
    "custom_ib_im267": "banarasi-brocade",
    "custom_ib_im268": "mayra-marigold",
    "custom_ib_im269": "devotional-satsang",
    "custom_ib_im270": "starry-lantern",
    "custom_ib_im271": "pastel-rose",
    "custom_ib_im272": "banarasi-brocade",
    "custom_ib_im273": "udaipur-lake",
    "custom_ib_im275": "starry-lantern",
    "custom_ib_im276": "baraat-haveli",
    "custom_ib_im277": "pastel-rose",
    "custom_ib_im278": "banarasi-brocade",
    "custom_ib_im279": "ivory-gold-palace",
    "custom_ib_im280": "sunset-beach",
    "custom_ib_im281": "peacock-mandala",
    "custom_ib_im282": "sehra-courtyard",
    "custom_ib_im283": "lotus-radha-krishna",
    "custom_ib_im284": "udaipur-lake",
    "custom_ib_im285": "christian-ivory-pearl",
    "custom_ib_im286": "nikah-emerald-gold",
    "custom_ib_im287": "sehra-courtyard",
    "custom_ib_im288": "pastel-rose",
    "custom_ib_im289": "sikh-gurudwara",
    "custom_ib_im290": "devotional-satsang",
    "custom_ib_im291": "mayra-marigold",
    "custom_ib_im292": "baraat-haveli",
    "custom_ib_im293": "pastel-rose",
    "custom_ib_im294": "starry-lantern",
    "custom_ib_im295": "ivory-gold-palace",
    "custom_ib_im296": "banarasi-brocade",
    "custom_ib_im297": "mayra-marigold",
    "custom_ib_im298": "pool-party-tropical",
    "custom_ib_im299": "pool-party-boho",
    "custom_ib_im300": "banarasi-brocade",
    "custom_ib_im301": "sehra-courtyard",
    "custom_ib_im302": "ivory-gold-palace",
    "custom_ib_im303": "pahadi-wedding",
    "custom_ib_im304": "peshwai-paithani",
    "custom_ib_im305": "peshwai-paithani",
    "custom_ib_im306": "ivory-gold-palace",
    "custom_ib_im307": "pastel-rose",
    "custom_ib_im308": "baraat-haveli",
    "custom_ib_im309": "sunset-beach",
    "custom_ib_im310": "lotus-radha-krishna",
    "custom_ib_im311": "sikh-gurudwara",
    "custom_ib_im312": "devotional-satsang",
    "custom_ib_im313": "sehra-courtyard",
    "custom_ib_im314": "ivory-gold-palace",
}


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def pick_font_file(kind: str) -> Path | None:
    tm_fonts = TEMPLATE_MAKER_DIR / "public" / "fonts"
    candidates = {
        "title_bold": [
            tm_fonts / "Cinzel-600.ttf",
            FONTS_STORAGE / "Italiana-500.ttf",
            Path(r"C:\Windows\Fonts\georgiab.ttf"),
        ],
        "title_med": [
            tm_fonts / "Cinzel-500.ttf",
            tm_fonts / "Cinzel-400.ttf",
            Path(r"C:\Windows\Fonts\georgia.ttf"),
        ],
        "italic": [
            tm_fonts / "CormorantGaramond-600-Italic.ttf",
            FONTS_STORAGE / "Carattere-500.ttf",
            Path(r"C:\Windows\Fonts\georgiai.ttf"),
        ],
        "body": [
            tm_fonts / "CormorantGaramond-600.ttf",
            FONTS_STORAGE / "Fanwood_Text-500.ttf",
            Path(r"C:\Windows\Fonts\georgia.ttf"),
        ],
    }
    for p in candidates.get(kind, []):
        if p.exists():
            return p
    return None


def load_ttf(kind: str, size: int) -> ImageFont.FreeTypeFont:
    p = pick_font_file(kind)
    if p:
        return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


def load_art_resized(theme: str, w: int, h: int) -> np.ndarray:
    """Loads illustrated artwork as RGB uint8 numpy array (h, w, 3) with center-crop cover + Lanczos4."""
    src_path = ART_DIR / f"{theme}.jpg"
    img = Image.open(src_path).convert("RGB")
    iw, ih = img.size
    sc = max(w / iw, h / ih)
    nw, nh = int(round(iw * sc)), int(round(ih * sc))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    left = (nw - w) // 2
    top = (nh - h) // 2
    cropped = resized.crop((left, top, left + w, top + h))
    # Subtle unsharp mask for editorial print crispness
    cropped = cropped.filter(ImageFilter.UnsharpMask(radius=1.0, percent=65, threshold=3))
    return np.array(cropped, dtype=np.uint8)


def get_audio_source() -> Path | None:
    if AUDIO_SRC.exists():
        return AUDIO_SRC
    if FALLBACK_AUDIO_MP4.exists():
        return FALLBACK_AUDIO_MP4
    return None


def render_animated_theme_video(theme: str):
    """Renders a 14s 1080x1920 24fps clean animated HD video from storage/theme-art/<theme>.jpg."""
    out_mp4 = THEMES_DIR / f"{theme}.mp4"
    cfg = THEME_CONFIG[theme]
    w, h = 1080, 1920
    fps = 24
    dur = 14
    total_frames = fps * dur

    # Oversample slightly (1140x2026) so smooth Ken Burns zoom has zero upscaling blur
    pad_w, pad_h = int(w * 1.06), int(h * 1.06)
    base_rgb = load_art_resized(theme, pad_w, pad_h)
    base_bgr = cv2.cvtColor(base_rgb, cv2.COLOR_RGB2BGR)

    # Seed subtle luxury floating particles (golden bokeh / soft petals / sparkles)
    rng = random.Random(hash(theme) & 0xFFFFFFFF)
    particles = []
    ptype = cfg["particle"]
    count = 34
    for _ in range(count):
        px = rng.uniform(0.05, 0.95) * w
        py = rng.uniform(0.0, 1.0) * h
        rad = rng.uniform(2.5, 8.0) if ptype != "marigold" else rng.uniform(4.0, 9.0)
        vy = rng.uniform(-22.0, -8.0) if ptype in ("gold", "sparkle") else rng.uniform(14.0, 32.0)
        vx = rng.uniform(-10.0, 10.0)
        phase = rng.uniform(0, math.tau)
        alpha = rng.uniform(0.22, 0.58)
        if ptype == "gold":
            col = (145, 225, 255)  # warm gold in BGR
        elif ptype == "marigold":
            col = (50, 165, 252) if rng.random() > 0.35 else (95, 210, 255)
        elif ptype == "rose":
            col = (185, 165, 248) if rng.random() > 0.4 else (160, 225, 255)
        else:
            col = (220, 248, 255)
        particles.append((px, py, rad, vx, vy, phase, alpha, col))

    audio = get_audio_source()
    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{w}x{h}", "-r", str(fps),
        "-i", "-",
    ]
    if audio:
        cmd += ["-stream_loop", "-1", "-i", str(audio), "-map", "0:v:0", "-map", "1:a:0?"]
    else:
        cmd += ["-map", "0:v:0"]

    cmd += [
        "-t", str(dur),
        "-c:v", "libx264", "-preset", "fast", "-crf", "19",
        "-profile:v", "high", "-level", "4.2",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    ]
    if audio:
        cmd += ["-c:a", "aac", "-b:a", "128k", "-shortest"]
    cmd.append(str(out_mp4))

    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    try:
        for fi in range(total_frames):
            t = fi / fps
            # Smooth seamless sinusoidal Ken Burns zoom (1.00 -> 1.045 -> 1.00)
            p = 0.5 - 0.5 * math.cos(math.tau * t / dur)
            zoom = 1.0 + 0.045 * p
            cw_f = pad_w / zoom
            ch_f = pad_h / zoom
            # Gentle subtle pan drift
            dx = math.sin(math.tau * t / dur) * 8.0
            dy = math.cos(math.tau * t / dur) * 6.0
            x0 = int(max(0, min(pad_w - cw_f, (pad_w - cw_f) / 2.0 + dx)))
            y0 = int(max(0, min(pad_h - ch_f, (pad_h - ch_f) / 2.0 + dy)))
            crop = base_bgr[y0:y0 + int(ch_f), x0:x0 + int(cw_f)]
            frame = cv2.resize(crop, (w, h), interpolation=cv2.INTER_LINEAR)

            # Overlay subtle glowing bokeh / petals
            overlay = frame.copy()
            for px, py, rad, vx, vy, phase, base_a, col in particles:
                cx_p = int((px + vx * t + math.sin(t * 1.1 + phase) * 14.0) % w)
                cy_p = int((py + vy * t) % h)
                twinkle = 0.55 + 0.45 * math.sin(t * 2.4 + phase)
                # Keep particles gentler in the middle text area
                in_center = (0.20 * w < cx_p < 0.80 * w) and (0.24 * h < cy_p < 0.72 * h)
                a = base_a * twinkle * (0.35 if in_center else 1.0)
                if a < 0.06:
                    continue
                r_int = max(2, int(round(rad)))
                cv2.circle(overlay, (cx_p, cy_p), r_int + 3, col, -1, lineType=cv2.LINE_AA)
                cv2.circle(frame, (cx_p, cy_p), max(1, r_int // 2), (245, 250, 255), -1, lineType=cv2.LINE_AA)
            cv2.addWeighted(overlay, 0.28, frame, 0.72, 0, frame)

            proc.stdin.write(frame.tobytes())

        proc.stdin.close()
        proc.wait()
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg failed for theme {theme}")
    finally:
        if proc.stdin and not proc.stdin.closed:
            proc.stdin.close()

    kb = out_mp4.stat().st_size // 1024
    return f"  [theme HD 1080p] {out_mp4.name} ({kb} KB)"


def draw_wrapped_centered(
    draw: ImageDraw.ImageDraw,
    text: str,
    cx: float,
    y: float,
    font: ImageFont.FreeTypeFont,
    color: tuple,
    max_w: int,
    line_gap: int = 10,
    shadow_col: tuple | None = None,
) -> float:
    paragraphs = text.split("\n")
    lines = []
    for para in paragraphs:
        words = para.split()
        cur = ""
        for w_tok in words:
            cand = f"{cur} {w_tok}".strip()
            bb = draw.textbbox((0, 0), cand, font=font)
            if bb[2] - bb[0] <= max_w or not cur:
                cur = cand
            else:
                lines.append(cur)
                cur = w_tok
        if cur:
            lines.append(cur)
    curr_y = y
    for line in lines:
        bb = draw.textbbox((0, 0), line, font=font)
        tw = bb[2] - bb[0]
        th = bb[3] - bb[1]
        tx = cx - tw / 2
        if shadow_col:
            draw.text((tx, curr_y + 3), line, font=font, fill=shadow_col)
        draw.text((tx, curr_y), line, font=font, fill=color)
        curr_y += th + line_gap
    return curr_y


def extract_texts_from_source(source_path: Path) -> dict:
    raw = json.loads(source_path.read_text(encoding="utf-8"))
    out = {}
    def walk(els):
        for el in els or []:
            if el.get("type") == "text" and el.get("dynamic"):
                out[el.get("name", "")] = str(el.get("text") or "")
            if isinstance(el.get("elements"), list):
                walk(el["elements"])
    walk((raw.get("source") or raw).get("elements"))
    return out


def build_upgraded_source_json(texts: dict, theme: str) -> dict:
    cfg = THEME_CONFIG[theme]
    p_col = cfg["primary"]
    s_col = cfg["secondary"]
    acc_col = cfg["accent"]
    sh_col = cfg["shadow"]
    t_font = cfg["title_font"]
    s_font = cfg["sub_font"]

    top_line = texts.get("Invitation-Line", "TOGETHER WITH THEIR FAMILIES")
    main_name = texts.get("Couple-Name", "Aarav & Ananya")
    sub_line = texts.get("Subtitle-Line", "Cordially Invite You")
    date_line = texts.get("Event-Date", "Saturday, 24th January 2027")
    s2_title = texts.get("Venue-Heading", "CELEBRATION & VENUE")
    venue_line = texts.get("Venue-Details", "The Royal Heritage Palace, Jaipur")
    rsvp_line = texts.get("RSVP-Line", "With Love & Warm Regards")

    def txt_el(name, track, time_s, dur_s, y_pct, w_pct, h_pct, font_fam, weight, fsize, color, text, italic=False):
        el = {
            "type": "text",
            "name": name,
            "dynamic": True,
            "track": track,
            "time": time_s,
            "duration": dur_s,
            "x": "50%",
            "y": y_pct,
            "width": w_pct,
            "height": h_pct,
            "x_alignment": "50%",
            "y_alignment": "50%",
            "font_family": font_fam,
            "font_weight": weight,
            "font_size": fsize,
            "fill_color": color,
            "text": text,
            "animations": [
                {"type": "fade", "time": 0, "duration": 0.85, "easing": "quadratic-out"},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True, "easing": "quadratic-out"},
            ],
        }
        if italic:
            el["font_style"] = "italic"
        if sh_col:
            el["shadow_color"] = sh_col
            el["shadow_blur"] = "1.2 vmin"
            el["shadow_y"] = "0.25 vmin"
        return el

    def divider_el(name, track, time_s, dur_s, y_pct):
        return {
            "type": "shape",
            "name": name,
            "track": track,
            "time": time_s,
            "duration": dur_s,
            "x": "50%",
            "y": y_pct,
            "width": "32%",
            "height": "0%",
            "x_anchor": "50%",
            "y_anchor": "50%",
            "path": "M 0 0 L 100 0 L 100 100 L 0 100 L 0 0 Z",
            "stroke_color": acc_col,
            "stroke_width": "0.28 vmin",
            "animations": [
                {"type": "scale", "time": 0, "duration": 0.8, "easing": "quadratic-out"},
                {"type": "fade", "time": "end", "duration": 0.6, "reversed": True},
            ],
        }

    # For udaipur-lake, position text cleanly inside the upper-mid twilight sapphire arch (24%-62%)
    is_pahadi = theme == "pahadi-wedding"
    if is_pahadi:
        y1, yd1, y2, y3, y4 = "17%", "22%", "29%", "38%", "46%"
    else:
        y1, yd1, y2, y3, y4 = "30%", "35%", "43.5%", "54%", "63%"

    scene1 = [
        txt_el("Invitation-Line", 2, 0.35, 6.85, y1, "70%", "4.5%", t_font, "600", "2.6 vmin", s_col, top_line),
        divider_el("Divider-Top", 2, 0.5, 6.7, yd1),
        txt_el("Couple-Name", 3, 0.65, 6.55, y2, "74%", "10.5%", t_font, "700", "5.8 vmin", p_col, main_name),
        txt_el("Subtitle-Line", 4, 0.95, 6.25, y3, "70%", "6.5%", s_font, "600", "3.4 vmin", s_col, sub_line, italic=True),
        txt_el("Event-Date", 5, 1.25, 5.95, y4, "72%", "5.5%", t_font, "600", "3.1 vmin", p_col, date_line),
    ]

    scene2 = [
        txt_el("Venue-Heading", 2, 0.35, 5.85, "31%", "70%", "5%", t_font, "600", "2.9 vmin", s_col, s2_title),
        divider_el("Divider-Venue", 2, 0.5, 5.7, "36.5%"),
        txt_el("Venue-Details", 3, 0.65, 5.55, "47%", "72%", "13%", s_font, "600", "4.0 vmin", p_col, venue_line, italic=False),
        txt_el("RSVP-Line", 4, 1.0, 5.2, "61%", "70%", "6%", s_font, "600", "3.2 vmin", s_col, rsvp_line, italic=True),
    ]

    return {
        "output_format": "mp4",
        "width": 1080,
        "height": 1920,
        "frame_rate": 24,
        "duration": 14,
        "elements": [
            {
                "type": "composition",
                "name": "Scene-1",
                "track": 1,
                "time": 0,
                "duration": 7.5,
                "elements": scene1,
            },
            {
                "type": "composition",
                "name": "Scene-2",
                "track": 1,
                "time": 7.5,
                "duration": 6.5,
                "elements": scene2,
            },
        ],
    }


def render_hd_thumbnail_and_text_overlay(
    slug: str,
    theme: str,
    texts: dict,
    out_webp: Path,
) -> Image.Image:
    """Renders crisp 720x1280 HD WebP thumbnail + returns transparent text overlay RGBA for preview MP4."""
    w, h = 720, 1280
    cfg = THEME_CONFIG[theme]
    p_rgb = hex_to_rgb(cfg["primary"])
    s_rgb = hex_to_rgb(cfg["secondary"])
    acc_rgb = hex_to_rgb(cfg["accent"])
    sh_rgba = (15, 6, 12, 165) if cfg["dark"] else None

    if theme == "pahadi-wedding":
        pahadi_thumb = TEMPLATE_MAKER_DIR / "public" / "assets" / "thumbnails" / "scene-1.jpg"
        if pahadi_thumb.exists():
            bg = Image.open(pahadi_thumb).convert("RGBA").resize((w, h), Image.Resampling.LANCZOS)
        else:
            bg = Image.fromarray(load_art_resized("ivory-gold-palace", w, h)).convert("RGBA")
    else:
        bg = Image.fromarray(load_art_resized(theme, w, h)).convert("RGBA")

    text_layer = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(text_layer)
    cx = w / 2

    top_line = texts.get("Invitation-Line", "")
    main_name = texts.get("Couple-Name", "")
    sub_line = texts.get("Subtitle-Line", "")
    date_line = texts.get("Event-Date", "")
    venue_line = texts.get("Venue-Details", "")

    f_top = load_ttf("title_med", 20)
    f_main = load_ttf("title_bold", 46 if len(main_name) <= 18 else (38 if len(main_name) <= 28 else 32))
    f_sub = load_ttf("italic", 29)
    f_date = load_ttf("title_med", 23)
    f_venue = load_ttf("body", 24)

    if theme == "pahadi-wedding":
        y = int(h * 0.145)
        y = draw_wrapped_centered(draw, top_line, cx, y, load_ttf("title_bold", 42), (*p_rgb, 255), int(w * 0.62), 6, sh_rgba)
        y += 10
        draw.line([(cx - 72, y), (cx + 72, y)], fill=(*acc_rgb, 220), width=2)
        draw.ellipse([cx - 5, y - 5, cx + 5, y + 5], fill=(*acc_rgb, 245))
        y += 18
        y = draw_wrapped_centered(draw, main_name, cx, y, f_main, (*p_rgb, 255), int(w * 0.78), 8, sh_rgba)
        y += 10
        y = draw_wrapped_centered(draw, sub_line, cx, y, f_sub, (*s_rgb, 248), int(w * 0.72), 6, sh_rgba)
        y += 12
        draw_wrapped_centered(draw, date_line, cx, y, f_date, (*p_rgb, 248), int(w * 0.74), 6, sh_rgba)
    else:
        y = int(h * 0.275)
        y = draw_wrapped_centered(draw, top_line, cx, y, f_top, (*s_rgb, 245), int(w * 0.68), 6, sh_rgba)
        y += 18
        draw.line([(cx - 84, y), (cx + 84, y)], fill=(*acc_rgb, 215), width=2)
        draw.polygon([(cx, y - 6), (cx + 6, y), (cx, y + 6), (cx - 6, y)], fill=(*acc_rgb, 245))
        y += 28
        y = draw_wrapped_centered(draw, main_name, cx, y, f_main, (*p_rgb, 255), int(w * 0.74), 10, sh_rgba)
        y += 16
        y = draw_wrapped_centered(draw, sub_line, cx, y, f_sub, (*s_rgb, 245), int(w * 0.68), 6, sh_rgba)
        y += 24
        draw.line([(cx - 56, y), (cx + 56, y)], fill=(*acc_rgb, 185), width=2)
        y += 24
        y = draw_wrapped_centered(draw, date_line, cx, y, f_date, (*p_rgb, 250), int(w * 0.72), 6, sh_rgba)
        y += 10
        if venue_line:
            draw_wrapped_centered(draw, venue_line, cx, y, f_venue, (*s_rgb, 235), int(w * 0.68), 6, sh_rgba)

    composite = Image.alpha_composite(bg, text_layer)
    out_webp.parent.mkdir(parents=True, exist_ok=True)
    composite.convert("RGB").save(out_webp, "WEBP", quality=90, method=4)
    return text_layer


def render_hover_preview_mp4(theme_mp4: Path, text_layer_rgba: Image.Image, out_preview_mp4: Path):
    """Creates a crisp, lightweight 7s 540x960 hover preview MP4 with animated text fade-in over the illustrated video."""
    # Save temporary text PNG for super-fast FFmpeg overlay filter
    tmp_png = out_preview_mp4.parent / "_tmp_text_overlay.png"
    text_small = text_layer_rgba.resize((540, 960), Image.Resampling.LANCZOS)
    text_small.save(tmp_png, "PNG")
    try:
        # Smooth fade-in of invitation text from 0.25s to 1.1s over the illustrated animated video
        cmd = [
            "ffmpeg", "-v", "error", "-y",
            "-i", str(theme_mp4),
            "-loop", "1", "-i", str(tmp_png),
            "-filter_complex",
            "[0:v]scale=540:960:flags=lanczos[bg];"
            "[1:v]format=rgba,fade=t=in:st=0.2:d=0.85:alpha=1[txt];"
            "[bg][txt]overlay=0:0:shortest=1[out]",
            "-map", "[out]", "-map", "0:a:0?",
            "-t", "7",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "23",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            "-c:a", "aac", "-b:a", "96k",
            "-shortest",
            str(out_preview_mp4),
        ]
        subprocess.run(cmd, check=True)
    finally:
        if tmp_png.exists():
            tmp_png.unlink()


def main():
    templates = json.loads(TEMPLATES_JSON.read_text(encoding="utf-8"))
    custom_templates = [t for t in templates if str(t.get("_id", "")).startswith("custom_")]
    print(f"Found {len(custom_templates)} custom templates to upgrade.")

    # Step 1: Render all 18 Full-HD 1080x1920 animated theme videos in parallel (4 workers)
    themes_to_render = [k for k in THEME_CONFIG.keys() if k != "pahadi-wedding"]
    print(f"\n=== 1) Rendering {len(themes_to_render)} Full-HD 1080p illustrated theme videos ===")
    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = {pool.submit(render_animated_theme_video, th): th for th in themes_to_render}
        for fut in as_completed(futs):
            print(fut.result(), flush=True)

    # Step 2: Upgrade all 56 custom templates (source.json + HD WebP thumbnail + baked hover preview.mp4)
    print(f"\n=== 2) Upgrading all {len(custom_templates)} custom templates (source.json + HD thumbnail + preview.mp4) ===")

    def process_one(tpl):
        tid = tpl["_id"]
        slug = tpl["slug"]
        theme = TEMPLATE_THEME_MAP[tid]
        tpl_dir = CUSTOM_DIR / slug
        src_path = tpl_dir / "source.json"
        texts = extract_texts_from_source(src_path)

        # Write upgraded source.json
        new_src = build_upgraded_source_json(texts, theme)
        src_path.write_text(json.dumps(new_src, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

        # Render crisp 720x1280 HD WebP thumbnail (both thumbnail-hd.webp for cache-busted R2 & thumbnail.webp locally)
        hd_thumb = tpl_dir / "thumbnail-hd.webp"
        text_layer = render_hd_thumbnail_and_text_overlay(slug, theme, texts, hd_thumb)
        # Also keep thumbnail.webp updated locally
        (tpl_dir / "thumbnail.webp").write_bytes(hd_thumb.read_bytes())

        # Render compact baked-text hover preview.mp4
        theme_mp4 = THEMES_DIR / f"{theme}.mp4"
        preview_mp4 = tpl_dir / "preview.mp4"
        render_hover_preview_mp4(theme_mp4, text_layer, preview_mp4)

        # Update catalog paths (R2 thumbnail URL will be updated in upload step)
        tpl["s3HDVideoUrl"] = f"/templates/themes/{theme}.mp4"
        tpl["s3VideoUrl"] = f"/templates/custom/{slug}/preview.mp4"
        tpl["duration"] = "14"
        return f"  [ok] {tpl['title']} -> theme={theme}"

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(process_one, tpl) for tpl in custom_templates]
        done = 0
        for fut in as_completed(futs):
            done += 1
            msg = fut.result()
            if done % 8 == 0 or done == len(custom_templates):
                print(f"  Progress: {done}/{len(custom_templates)} ({msg.strip()})", flush=True)

    TEMPLATES_JSON.write_text(json.dumps(templates, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("\nALL 56 CUSTOM TEMPLATES UPGRADED TO FULL-HD ILLUSTRATED ARTWORK!")


if __name__ == "__main__":
    main()
