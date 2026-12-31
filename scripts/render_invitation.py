import argparse
import base64
import io
import ipaddress
import json
import math
import os
import re
import socket
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

# Guard against decompression-bomb images and keep OpenCV thread pool server-friendly
Image.MAX_IMAGE_PIXELS = 40_000_000
cv2.setNumThreads(min(2, max(1, os.cpu_count() or 1)))

WINDOWS_FONTS = Path(r"C:\Windows\Fonts")
TEMPLATE_MAKER_FONTS = Path(r"D:\template-maker\public\fonts")

FONT_ALIAS_MAP: dict[str, str] = {
    "cinzel": "Cinzel",
    "cinzel decorative": "Cinzel Decorative",
    "cookie": "Cookie",
    "artifika": "Artifika",
    "ropstone": "Cinzel",
    "amdavad unicode": "Noto Serif Gujarati",
    "hidayatullah demo": "Amiri",
    "alhabsyi demo version": "Amiri",
    "mutiara ramadhan demo": "Scheherazade New",
    "hikmah ramadhan demo": "Scheherazade New",
    "syamsiah arabic": "Amiri",
    "brittany signature": "Great Vibes",
    "candlescript demo version": "Alex Brush",
    "back to black demo": "Pacifico",
    "back to black bold demo": "Pacifico",
    "blenda script": "Lobster Two",
    "edwardian script itc": "Great Vibes",
    "magnolia script": "Dancing Script",
    "wedding paradise": "Great Vibes",
    "playlist": "Sacramento",
    "amoresa": "Parisienne",
    "beautifully": "Allura",
    "dandeleon vintage demo": "Alex Brush",
    "grange sofany": "Parisienne",
    "bagnard": "EB Garamond",
    "bagnard sans": "Cinzel",
    "catchy mager": "Playfair Display",
    "agaramond regularsc": "EB Garamond",
    "agrevuecyr-roman": "Cormorant Garamond",
    "time roman": "Libre Baskerville",
    "romic std": "Cormorant Garamond",
    "ravenscroft": "Cinzel Decorative",
    "grandi ligatura": "Cormorant Garamond",
    "quentincaps": "Cinzel",
    "augillion": "Playfair Display",
    "aurora": "Cormorant Garamond",
    "odessa let": "Playfair Display",
    "canva sans": "Plus Jakarta Sans",
    "lemon milk": "Montserrat",
    "junction": "Plus Jakarta Sans",
    "budmo": "Fredoka",
    "hobo": "Fredoka",
    "comic mono": "Space Mono",
    "bonthing": "Montserrat",
    "kylets": "Cinzel",
    "thei personal use": "Playfair Display",
}


def resolve_font_family(raw_family: str) -> str:
    clean = (raw_family or "").strip()
    if not clean:
        return "Cinzel"
    return FONT_ALIAS_MAP.get(clean.lower(), clean)


def parse_rotation_deg(val) -> float:
    if isinstance(val, (int, float)):
        return float(val)
    if isinstance(val, str):
        m = re.match(r"^(-?[\d.]+)\s*(?:°|deg)?$", val.strip(), re.I)
        if m:
            return float(m.group(1))
    if isinstance(val, list) and val and isinstance(val[0], dict):
        return parse_rotation_deg(val[0].get("value", 0))
    return 0.0


def clamp(v: float, lo: float, hi: float) -> float:
    return lo if v < lo else (hi if v > hi else v)


def apply_easing(p: float, easing: str = "quadratic-out") -> float:
    t = clamp(p, 0.0, 1.0)
    if easing == "linear":
        return t
    if easing == "quadratic-in":
        return t * t
    if easing == "quadratic-in-out":
        return 2 * t * t if t < 0.5 else 1 - ((-2 * t + 2) ** 2) / 2
    if easing == "cubic-out":
        return 1 - (1 - t) ** 3
    return 1 - (1 - t) * (1 - t)


def parse_pct(val, fallback: float) -> float:
    if isinstance(val, (int, float)) and math.isfinite(val):
        return float(val) / 100.0 if val > 1.0 else float(val)
    if isinstance(val, str):
        m = re.match(r"^\s*(-?[\d.]+)\s*%\s*$", val)
        if m:
            return float(m.group(1)) / 100.0
        try:
            n = float(val.strip())
            return n / 100.0 if n > 1.0 else n
        except ValueError:
            pass
    return fallback


def parse_dim(val, total: float, fallback: float) -> float:
    if val is None:
        return fallback
    if isinstance(val, (int, float)) and math.isfinite(val):
        return float(val)
    if isinstance(val, str):
        s = val.strip()
        m = re.match(r"^(-?[\d.]+)\s*%$", s)
        if m:
            return (float(m.group(1)) / 100.0) * total
        m = re.match(r"^(-?[\d.]+)\s*vmin$", s, re.I)
        if m:
            return (float(m.group(1)) / 100.0) * min(total, 1080.0)
        m = re.match(r"^(-?[\d.]+)\s*(?:px)?$", s, re.I)
        if m:
            return float(m.group(1))
    return fallback


def parse_font_size(val, cw: float, ch: float):
    if val is None:
        return None
    if isinstance(val, (int, float)) and math.isfinite(val):
        return float(val)
    if isinstance(val, str):
        s = val.strip()
        m = re.match(r"^([\d.]+)\s*vmin$", s, re.I)
        if m:
            return (float(m.group(1)) / 100.0) * min(cw, ch)
        m = re.match(r"^([\d.]+)\s*vh$", s, re.I)
        if m:
            return (float(m.group(1)) / 100.0) * ch
        m = re.match(r"^([\d.]+)\s*vw$", s, re.I)
        if m:
            return (float(m.group(1)) / 100.0) * cw
        m = re.match(r"^([\d.]+)\s*(?:px|pt)?$", s, re.I)
        if m:
            return float(m.group(1))
    return None


def parse_scale(val) -> float:
    if isinstance(val, (int, float)) and math.isfinite(val):
        return float(val) / 100.0 if val > 10.0 else float(val)
    if isinstance(val, str):
        m = re.match(r"^\s*(-?[\d.]+)\s*%\s*$", val)
        if m:
            return float(m.group(1)) / 100.0
        try:
            n = float(val.strip())
            return n / 100.0 if n > 10.0 else n
        except ValueError:
            pass
    return 1.0


def parse_color_rgba(color_str: str, default=(255, 255, 255, 255)) -> tuple[int, int, int, int]:
    if not isinstance(color_str, str):
        return default
    s = color_str.strip()
    if s.startswith("#"):
        h = s[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        if len(h) == 6:
            return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
        if len(h) == 8:
            return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), int(h[6:8], 16))
    m = re.match(r"rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)", s, re.I)
    if m:
        r, g, b = int(float(m.group(1))), int(float(m.group(2))), int(float(m.group(3)))
        a = int(round(float(m.group(4)) * 255)) if m.group(4) is not None else 255
        return (clamp_u8(r), clamp_u8(g), clamp_u8(b), clamp_u8(a))
    return default


def clamp_u8(v: int) -> int:
    return max(0, min(255, int(v)))


def has_indic_script(text: str) -> bool:
    for ch in text:
        cp = ord(ch)
        if 0x0900 <= cp <= 0x0D7F:
            return True
    return False


class FontResolver:
    def __init__(self, cache_dir: Path):
        self.cache_dir = cache_dir
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self._path_cache: dict[tuple[str, int, bool], Path] = {}
        self._font_objs: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}

    def _safe_name(self, family: str, weight: int, italic: bool) -> str:
        clean = re.sub(r"[^a-zA-Z0-9_-]+", "_", family.strip())
        return f"{clean}-{weight}{'-italic' if italic else ''}.ttf"

    def _download_google_font(self, family: str, weight: int, italic: bool) -> Path | None:
        clean_family = family.strip()
        if not re.match(r"^[a-zA-Z0-9 _-]{1,64}$", clean_family):
            return None
        dest = (self.cache_dir / self._safe_name(clean_family, weight, italic)).resolve()
        if not dest.is_relative_to(self.cache_dir.resolve()):
            return None
        if dest.exists() and dest.stat().st_size > 1024:
            return dest

        # Try exact weight + italic via CSS2 (curl UA returns direct .ttf URLs)
        fam_q = urllib.parse.quote(clean_family).replace("%20", "+")
        ital_flag = "1" if italic else "0"
        urls_to_try = [
            f"https://fonts.googleapis.com/css2?family={fam_q}:ital,wght@{ital_flag},{weight}",
            f"https://fonts.googleapis.com/css2?family={fam_q}:wght@{weight}",
            f"https://fonts.googleapis.com/css2?family={fam_q}",
        ]
        headers = {"User-Agent": "curl/7.68.0"}
        max_font_bytes = 5 * 1024 * 1024
        for css_url in urls_to_try:
            try:
                req = urllib.request.Request(css_url, headers=headers)
                with urllib.request.urlopen(req, timeout=8) as r:
                    css = r.read(131_072).decode("utf-8", errors="ignore")
                m = re.search(r"url\((https://fonts\.gstatic\.com/[^)\s\"']+\.ttf)\)", css)
                if m:
                    ttf_url = m.group(1)
                    req2 = urllib.request.Request(ttf_url, headers=headers)
                    with urllib.request.urlopen(req2, timeout=12) as r2:
                        data = r2.read(max_font_bytes + 1)
                    if 1024 < len(data) <= max_font_bytes:
                        tmp = dest.with_name(f"{dest.name}.{os.getpid()}.tmp")
                        tmp.write_bytes(data)
                        tmp.replace(dest)
                        return dest
            except Exception:
                continue
        return None

    def resolve_path(self, family: str, weight: int, italic: bool, text: str = "") -> Path:
        # Use Nirmala UI for Indic scripts (Punjabi/Gurmukhi, Hindi/Devanagari, Gujarati, etc.)
        if has_indic_script(text):
            nirmala = WINDOWS_FONTS / ("NirmalaB.ttf" if weight >= 600 else "Nirmala.ttf")
            if nirmala.exists():
                return nirmala

        key = (family.lower().strip(), 700 if weight >= 600 else 400, italic)
        if key in self._path_cache:
            return self._path_cache[key]

        # Check bundled fonts from D:\template-maker if available
        fl = family.lower().strip()
        if fl == "cinzel" and TEMPLATE_MAKER_FONTS.exists():
            c_path = TEMPLATE_MAKER_FONTS / ("Cinzel-600.ttf" if weight >= 550 else "Cinzel-500.ttf")
            if c_path.exists():
                self._path_cache[key] = c_path
                return c_path
        if "cormorant" in fl and TEMPLATE_MAKER_FONTS.exists():
            cg_path = TEMPLATE_MAKER_FONTS / (
                f"CormorantGaramond-600{'-Italic' if italic else ''}.ttf"
            )
            if cg_path.exists():
                self._path_cache[key] = cg_path
                return cg_path

        # Try Google Fonts download & cache
        if fl not in ("georgia", "times new roman", "arial", "verdana", "palatino linotype", "trebuchet ms"):
            dl = self._download_google_font(family, weight, italic)
            if dl and dl.exists():
                self._path_cache[key] = dl
                return dl

        # Fallback to Windows system fonts
        fallbacks = [
            WINDOWS_FONTS / ("georgiab.ttf" if weight >= 600 else "georgiai.ttf" if italic else "georgia.ttf"),
            WINDOWS_FONTS / ("timesbd.ttf" if weight >= 600 else "timesi.ttf" if italic else "times.ttf"),
            WINDOWS_FONTS / "arial.ttf",
        ]
        for fb in fallbacks:
            if fb.exists():
                self._path_cache[key] = fb
                return fb
        raise RuntimeError("No usable TrueType font found on system.")

    def get_font(self, family: str, weight: int, italic: bool, size: int, text: str = "") -> ImageFont.FreeTypeFont:
        p = self.resolve_path(family, weight, italic, text)
        sz = max(10, int(round(size)))
        k = (str(p), sz)
        if k not in self._font_objs:
            self._font_objs[k] = ImageFont.truetype(str(p), size=sz)
        return self._font_objs[k]


def parse_dim_keyframes(val, total: float, fallback: float, el_duration: float = 10.0) -> tuple[float, list[tuple[float, float]]]:
    if isinstance(val, list):
        stops = []
        for item in val:
            if isinstance(item, dict):
                raw_t = item.get("time", 0.0)
                t = float(el_duration) if raw_t == "end" else float(raw_t)
                v = parse_dim(item.get("value"), total, fallback)
                stops.append((t, v))
        stops.sort(key=lambda x: x[0])
        return (stops[0][1] if stops else fallback, stops)
    return (parse_dim(val, total, fallback), [])


def parse_scale_keyframes(val, el_duration: float = 10.0) -> tuple[float, list[tuple[float, float]]]:
    if isinstance(val, list):
        stops = []
        for item in val:
            if isinstance(item, dict):
                raw_t = item.get("time", 0.0)
                t = float(el_duration) if raw_t == "end" else float(raw_t)
                v = parse_scale(item.get("value", 1.0))
                stops.append((t, v))
        stops.sort(key=lambda x: x[0])
        return (stops[0][1] if stops else 1.0, stops)
    return (parse_scale(val), [])


def parse_keyframes(val) -> list[tuple[float, float]]:
    return parse_scale_keyframes(val)[1]


def sample_keyframes(stops: list[tuple[float, float]], t: float, fallback: float = 1.0, eased: bool = False) -> float:
    if not stops:
        return fallback
    if t <= stops[0][0]:
        return stops[0][1]
    if t >= stops[-1][0]:
        return stops[-1][1]
    for i in range(len(stops) - 1):
        t0, v0 = stops[i]
        t1, v1 = stops[i + 1]
        if t0 <= t <= t1:
            p = (t - t0) / max(1e-5, t1 - t0)
            if eased:
                p = apply_easing(p, "quadratic-in-out")
            return v0 + (v1 - v0) * p
    return fallback


def parse_renderscript(raw_json: dict, video_duration: float) -> dict:
    src = raw_json.get("source", raw_json)
    cw = float(src.get("width") or 1080)
    ch = float(src.get("height") or 1920)
    raw_fps = src.get("frame_rate")
    if isinstance(raw_fps, (int, float)):
        fps = float(raw_fps)
    elif isinstance(raw_fps, str):
        m_fps = re.search(r"[\d.]+", raw_fps)
        fps = float(m_fps.group(0)) if m_fps else 30.0
    else:
        fps = 30.0

    root_scale_x = []
    root_scale_y = []
    elements = []
    seen_field_ids: dict[str, int] = {}

    def allocate_field_id(raw_name: str, suffix: str, is_dynamic: bool) -> str:
        base_key = f"{raw_name}.{suffix}"
        if not is_dynamic:
            return base_key
        count = seen_field_ids.get(base_key, 0) + 1
        seen_field_ids[base_key] = count
        return base_key if count == 1 else f"{raw_name}#{count}.{suffix}"

    def parse_anims(raw_anims) -> list[dict]:
        out = []
        for a in raw_anims or []:
            if isinstance(a, dict):
                tm = a.get("time", 0)
                out.append({
                    "type": str(a.get("type") or "fade"),
                    "time": tm,
                    "duration": float(a.get("duration") or 0.7),
                    "easing": str(a.get("easing") or "quadratic-out"),
                    "reversed": bool(a.get("reversed") or tm == "end"),
                    "split": a.get("split"),
                    "order": a.get("order"),
                })
        return out

    def walk(els, p_left, p_top, p_w, p_h, p_start, p_end, depth, ancestors):
        for el in els:
            tp = str(el.get("type") or "")
            name = str(el.get("name") or el.get("id") or "Element")
            rel_t = float(el["time"]) if isinstance(el.get("time"), (int, float)) else 0.0
            start_t = p_start + rel_t
            has_dur = isinstance(el.get("duration"), (int, float)) and el["duration"] > 0
            raw_end = start_t + float(el["duration"]) if has_dur else p_end
            end_t = min(p_end, raw_end)
            el_dur = max(0.1, end_t - start_t) if math.isfinite(end_t) else max(1.0, video_duration)

            sx_base, sx_kf = parse_scale_keyframes(el.get("x_scale", 1.0), el_dur)
            sy_base, sy_kf = parse_scale_keyframes(el.get("y_scale", 1.0), el_dur)
            x_base, x_kf = parse_dim_keyframes(el.get("x"), p_w, p_w * 0.5, el_dur)
            y_base, y_kf = parse_dim_keyframes(el.get("y"), p_h, p_h * 0.5, el_dur)
            rot_deg = parse_rotation_deg(el.get("z_rotation") if el.get("z_rotation") is not None else el.get("rotation"))

            raw_w = parse_dim(el.get("width"), p_w, p_w * (0.4 if tp == "image" else (0.3 if tp == "shape" else 1.0)))
            raw_h = parse_dim(el.get("height"), p_h, p_h * (0.25 if tp == "image" else (0.0 if tp == "shape" else 0.08)))
            min_dim = 0.0 if tp == "shape" else 16.0
            base_w = max(min_dim, raw_w if sx_kf else raw_w * sx_base)
            base_h = max(min_dim, raw_h if sy_kf else raw_h * sy_base)

            xa = parse_pct(el.get("x_anchor"), 0.5)
            ya = parse_pct(el.get("y_anchor"), 0.5)
            bw = max(min_dim, base_w * (sx_base if sx_kf else 1.0))
            bh = max(min_dim, base_h * (sy_base if sy_kf else 1.0))
            bleft = p_left + x_base - xa * bw
            btop = p_top + y_base - ya * bh

            if tp == "composition":
                comp_w = parse_dim(el.get("width"), p_w, p_w) if el.get("width") is not None else p_w
                comp_h = parse_dim(el.get("height"), p_h, p_h) if el.get("height") is not None else p_h
                comp_anims = parse_anims(el.get("animations"))
                comp_op = parse_pct(el.get("opacity"), 1.0)
                has_anim_tr = bool(
                    x_kf or y_kf or sx_kf or sy_kf or sx_base != 1.0 or sy_base != 1.0
                    or comp_anims or comp_op != 1.0
                )
                if has_anim_tr:
                    next_anc = list(ancestors) + [{
                        "startTime": start_t,
                        "endTime": min(end_t, video_duration + 0.5),
                        "width": comp_w,
                        "height": comp_h,
                        "xAnchor": xa,
                        "yAnchor": ya,
                        "baseX": p_left + (x_base if el.get("x") is not None else xa * comp_w),
                        "baseY": p_top + (y_base if el.get("y") is not None else ya * comp_h),
                        "baseScaleX": sx_base,
                        "baseScaleY": sy_base,
                        "xKeyframes": [(kt, p_left + kv) for kt, kv in x_kf],
                        "yKeyframes": [(kt, p_top + kv) for kt, kv in y_kf],
                        "scaleXKeyframes": sx_kf,
                        "scaleYKeyframes": sy_kf,
                        "opacity": comp_op,
                        "animations": comp_anims,
                    }]
                    comp_l, comp_t = 0.0, 0.0
                else:
                    next_anc = ancestors
                    comp_l = p_left + x_base - xa * comp_w if el.get("x") is not None else p_left
                    comp_t = p_top + y_base - ya * comp_h if el.get("y") is not None else p_top
                children = el.get("elements") if isinstance(el.get("elements"), list) else []
                walk(children, comp_l, comp_t, comp_w, comp_h, start_t, end_t, depth + 1, next_anc)
                continue

            if tp in ("text", "image", "shape"):
                anims = parse_anims(el.get("animations"))

                fc = el.get("fill_color")
                fill_color = "transparent" if tp == "shape" else "#ffffff"
                fill_grad = None
                if isinstance(fc, str):
                    fill_color = fc
                elif isinstance(fc, list) and fc:
                    stops = []
                    for i, s in enumerate(fc):
                        if isinstance(s, dict) and isinstance(s.get("color"), str):
                            stops.append((parse_pct(s.get("offset"), i / max(1, len(fc) - 1)), s["color"]))
                    if stops:
                        fill_color = stops[0][1]
                        if len(stops) >= 2:
                            fill_grad = stops

                rw = el.get("font_weight", 500)
                fw = 500
                if isinstance(rw, (int, float)):
                    fw = int(rw)
                elif isinstance(rw, str):
                    try:
                        fw = int(rw)
                    except ValueError:
                        fw = 700 if "bold" in rw.lower() else 500

                lh_raw = parse_pct(el.get("line_height"), 1.2)
                lh = 1.2 if lh_raw < 0.6 else (lh_raw / 100.0 if lh_raw > 3.0 else lh_raw)
                is_dyn = bool(el.get("dynamic"))
                fid_suffix = "source" if tp == "image" else ("shape" if tp == "shape" else "text")

                elements.append({
                    "id": str(el.get("id") or f"{name}_{len(elements)}"),
                    "name": name,
                    "fieldId": allocate_field_id(name, fid_suffix, is_dyn),
                    "type": tp,
                    "dynamic": is_dyn,
                    "track": int(el.get("track") or (10 if tp == "text" else (4 if tp == "shape" else 5))),
                    "startTime": start_t,
                    "endTime": min(end_t, video_duration + 0.5),
                    "ancestorTransforms": ancestors,
                    "boxLeft": bleft,
                    "boxTop": btop,
                    "boxWidth": bw,
                    "boxHeight": bh,
                    "parentLeft": p_left,
                    "parentTop": p_top,
                    "baseX": x_base,
                    "baseY": y_base,
                    "baseWidth": base_w,
                    "baseHeight": base_h,
                    "xAnchor": xa,
                    "yAnchor": ya,
                    "xKeyframes": x_kf,
                    "yKeyframes": y_kf,
                    "scaleXKeyframes": sx_kf,
                    "scaleYKeyframes": sy_kf,
                    "rotationDeg": rot_deg,
                    "text": str(el.get("text") or ""),
                    "fontFamily": resolve_font_family(str(el.get("font_family") or "Cinzel")),
                    "fontWeight": fw,
                    "fontItalic": str(el.get("font_style") or "").lower() == "italic",
                    "fontSize": parse_font_size(el.get("font_size"), cw, ch),
                    "fontSizeMax": parse_font_size(el.get("font_size_maximum"), cw, ch),
                    "lineHeight": lh,
                    "letterSpacing": parse_pct(el.get("letter_spacing"), 0.0) if el.get("letter_spacing") is not None else 0.0,
                    "textTransform": el.get("text_transform"),
                    "xAlignment": parse_pct(el.get("x_alignment"), 0.5),
                    "yAlignment": parse_pct(el.get("y_alignment"), 0.5),
                    "fillColor": fill_color,
                    "fillGradient": fill_grad,
                    "strokeColor": el.get("stroke_color"),
                    "strokeWidth": parse_font_size(el.get("stroke_width"), cw, ch) or (2.0 if tp == "shape" else 0.0),
                    "shadowColor": el.get("shadow_color"),
                    "shadowBlur": parse_font_size(el.get("shadow_blur"), cw, ch) or 0.0,
                    "source": str(el.get("source") or ""),
                    "shapePath": str(el.get("path") or ""),
                    "colorOverlay": el.get("color_overlay"),
                    "borderRadius": parse_dim(el.get("border_radius"), min(bw or 100.0, bh or 100.0), 0.0),
                    "opacity": parse_pct(el.get("opacity"), 1.0),
                    "animations": anims,
                })

    root_els = src.get("elements") if isinstance(src.get("elements"), list) else []
    walk(root_els, 0.0, 0.0, cw, ch, 0.0, video_duration + 0.5, 0, [])
    elements.sort(key=lambda e: e["track"])

    return {
        "width": cw,
        "height": ch,
        "fps": fps,
        "rootScaleX": root_scale_x,
        "rootScaleY": root_scale_y,
        "elements": elements,
    }


def apply_transform(text: str, tr: str | None) -> str:
    if not tr:
        return text
    if tr == "uppercase":
        return text.upper()
    if tr == "lowercase":
        return text.lower()
    if tr == "capitalize":
        return text.title()
    return text


def measure_text_w(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, ls: float) -> float:
    if not text:
        return 0.0
    return float(draw.textlength(text, font=font)) + max(0, len(text) - 1) * ls


def wrap_lines(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_w: float, ls: float) -> list[str]:
    out = []
    for para in text.split("\n"):
        if not para.strip():
            out.append("")
            continue
        words = para.split()
        cur = ""
        for w in words:
            cand = f"{cur} {w}" if cur else w
            if measure_text_w(draw, cand, font, ls) > max_w and cur:
                out.append(cur)
                cur = w
            else:
                cur = cand
        if cur:
            out.append(cur)
    return out or [""]


MAX_REMOTE_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB


def _get_allowed_image_hosts() -> set[str]:
    hosts = {
        "d3u6p79xhaw6jk.cloudfront.net",
        "images.unsplash.com",
        "pub-f17751d8864f4e24b38afbcde69211b7.r2.dev",
        "invitebazar.in",
        "www.invitebazar.in",
        "invitemaker.in",
        "www.invitemaker.in",
    }
    r2_url = os.environ.get("NEXT_PUBLIC_R2_PUBLIC_URL", "").strip()
    if r2_url:
        try:
            h = urllib.parse.urlparse(r2_url).hostname
            if h:
                hosts.add(h.lower())
        except Exception:
            pass
    return hosts


def _is_safe_remote_image_url(url: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(url)
    except Exception:
        return False
    if parsed.scheme != "https":
        return False
    if parsed.username or parsed.password:
        return False
    if parsed.port not in (None, 443):
        return False
    host = (parsed.hostname or "").lower().strip(".")
    if not host:
        return False
    allowed = _get_allowed_image_hosts()
    if host not in allowed:
        return False
    # Resolve DNS and ensure every address is globally routable (blocks localhost/metadata/RFC1918)
    try:
        infos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not infos:
        return False
    for info in infos:
        ip_str = info[4][0]
        try:
            ip_obj = ipaddress.ip_address(ip_str)
            if not ip_obj.is_global:
                return False
        except ValueError:
            return False
    return True


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not _is_safe_remote_image_url(newurl):
            raise urllib.error.URLError("Blocked unsafe redirect target")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def load_image_from_src(src: str, allow_local: bool = False) -> Image.Image | None:
    if not src or not isinstance(src, str):
        return None
    try:
        if src.startswith("data:image/"):
            header, b64 = src.split(",", 1)
            # Only allow raster image data URLs (no SVG) and cap size to 10 MB
            if not re.match(r"^data:image/(jpeg|jpg|png|webp|gif|avif);base64$", header.strip(), re.I):
                return None
            if len(b64) > int(MAX_REMOTE_IMAGE_BYTES * 1.4):
                return None
            raw = base64.b64decode(b64, validate=True)
            if len(raw) > MAX_REMOTE_IMAGE_BYTES:
                return None
            return Image.open(io.BytesIO(raw)).convert("RGBA")
        if src.startswith("https://"):
            if not _is_safe_remote_image_url(src):
                return None
            opener = urllib.request.build_opener(_SafeRedirectHandler())
            req = urllib.request.Request(src, headers={"User-Agent": "InviteBazar-Renderer/1.0"})
            with opener.open(req, timeout=15) as r:
                data = r.read(MAX_REMOTE_IMAGE_BYTES + 1)
                if len(data) > MAX_REMOTE_IMAGE_BYTES:
                    return None
                return Image.open(io.BytesIO(data)).convert("RGBA")
        if allow_local:
            p = Path(src).resolve()
            if p.exists() and p.is_file():
                return Image.open(p).convert("RGBA")
    except Exception:
        return None
    return None


def build_element_sprite(
    el: dict,
    scale_x: float,
    scale_y: float,
    values: dict,
    style_overrides: dict,
    fonts: FontResolver,
    script_has_ganesh_cue: bool = False,
    script_width: float = 1080.0,
) -> dict | None:
    """Pre-renders an element into a tight RGBA sprite (with bounding box in output video pixels)
    for super-fast per-frame NumPy alpha compositing."""
    bx = el["boxLeft"] * scale_x
    by = el["boxTop"] * scale_y
    bw = max(0.0 if el["type"] == "shape" else 8.0, el["boxWidth"] * scale_x)
    bh = max(0.0 if el["type"] == "shape" else 8.0, el["boxHeight"] * scale_y)

    if el["type"] == "shape":
        stroke_col = parse_color_rgba(el.get("strokeColor") or el.get("colorOverlay") or "#d4af37")
        fill_raw = el.get("fillColor")
        fill_col = parse_color_rgba(fill_raw) if fill_raw and fill_raw != "transparent" else None
        sw_px = max(2, int(round((el.get("strokeWidth") or 2.5) * min(scale_x, scale_y))))
        raw_path = str(el.get("shapePath") or "").strip()
        m_line = re.match(
            r"^M\s*(-?[\d.]+)\s+(-?[\d.]+)\s+L\s*(-?[\d.]+)\s+(-?[\d.]+)\s*$",
            raw_path,
            re.I,
        )
        if m_line:
            dx = (float(m_line.group(3)) - float(m_line.group(1))) * scale_x
            dy = (float(m_line.group(4)) - float(m_line.group(2))) * scale_y
            sx_pt = (el["parentLeft"] + el["baseX"]) * scale_x
            sy_pt = (el["parentTop"] + el["baseY"]) * scale_y
            x_min = min(sx_pt, sx_pt + dx) - sw_px - 2
            y_min = min(sy_pt, sy_pt + dy) - sw_px - 2
            iw = max(8, int(round(abs(dx) + sw_px * 2 + 6)))
            ih = max(8, int(round(abs(dy) + sw_px * 2 + 6)))
            img = Image.new("RGBA", (iw, ih), (0, 0, 0, 0))
            d = ImageDraw.Draw(img)
            d.line(
                [(sx_pt - x_min, sy_pt - y_min), (sx_pt + dx - x_min, sy_pt + dy - y_min)],
                fill=stroke_col,
                width=sw_px,
            )
            return {
                "el": el,
                "x": int(round(x_min)),
                "y": int(round(y_min)),
                "rgba": np.array(img, dtype=np.float32),
            }

        pad = sw_px + 4
        iw = max(8, int(round(bw)) + pad * 2)
        ih = max(8, int(round(bh)) + pad * 2)
        img = Image.new("RGBA", (iw, ih), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        if bh <= 2 and bw > 4:
            d.line([(pad, pad), (pad + bw, pad)], fill=stroke_col, width=sw_px)
        elif bw <= 2 and bh > 4:
            d.line([(pad, pad), (pad, pad + bh)], fill=stroke_col, width=sw_px)
        else:
            d.rectangle(
                [pad, pad, pad + max(1, bw), pad + max(1, bh)],
                fill=fill_col,
                outline=stroke_col if el.get("strokeColor") else None,
                width=sw_px if el.get("strokeColor") else 0,
            )
        return {
            "el": el,
            "x": int(round(bx)) - pad,
            "y": int(round(by)) - pad,
            "rgba": np.array(img, dtype=np.float32),
            "pad": pad,
        }

    if el["type"] == "image":
        src = values.get(el["fieldId"], el["source"]) if el["dynamic"] else el["source"]
        is_loadable = isinstance(src, str) and (
            src.startswith("data:image/") or src.startswith("https://")
        )
        if is_loadable:
            pil_img = load_image_from_src(src)
            if pil_img is None:
                return None
            tw, th = max(2, int(round(bw))), max(2, int(round(bh)))
            # Object-cover resize
            sc = max(tw / pil_img.width, th / pil_img.height)
            rw, rh = max(tw, int(round(pil_img.width * sc))), max(th, int(round(pil_img.height * sc)))
            resized = pil_img.resize((rw, rh), Image.Resampling.LANCZOS)
            left = (rw - tw) // 2
            top = (rh - th) // 2
            cropped = resized.crop((left, top, left + tw, top + th))

            br = el.get("borderRadius", 0.0) * min(scale_x, scale_y)
            if br > 1:
                mask = Image.new("L", (tw, th), 0)
                md = ImageDraw.Draw(mask)
                md.rounded_rectangle([0, 0, tw - 1, th - 1], radius=min(br, min(tw, th) / 2), fill=255)
                cropped.putalpha(mask)

            rot_deg = float(el.get("rotationDeg") or 0.0)
            if abs(rot_deg) > 0.05:
                cropped = cropped.rotate(-rot_deg, resample=Image.Resampling.BICUBIC, expand=True)
                cx_g = int(round(bx + bw / 2.0))
                cy_g = int(round(by + bh / 2.0))
                return {
                    "el": el,
                    "x": cx_g - cropped.width // 2,
                    "y": cy_g - cropped.height // 2,
                    "rgba": np.array(cropped, dtype=np.float32),
                }

            return {
                "el": el,
                "x": int(round(bx)),
                "y": int(round(by)),
                "rgba": np.array(cropped, dtype=np.float32),
            }
        elif not el["dynamic"]:
            aspect = bw / max(1.0, bh)
            cx_norm = (el["boxLeft"] + el["boxWidth"] / 2.0) / max(1.0, script_width)
            is_centered = 0.38 <= cx_norm <= 0.62
            r2_base = os.environ.get(
                "NEXT_PUBLIC_R2_PUBLIC_URL",
                "https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev",
            ).rstrip("/")
            medallion_path = Path(__file__).resolve().parent.parent / "public" / "ornaments" / "ganesh-medallion.png"
            is_medallion = (
                script_has_ganesh_cue
                and is_centered
                and not el.get("colorOverlay")
                and 140.0 <= el["boxWidth"] <= 480.0
                and 140.0 <= el["boxHeight"] <= 480.0
                and 0.65 <= aspect <= 1.5
            )
            if is_medallion:
                med = (
                    Image.open(medallion_path).convert("RGBA")
                    if medallion_path.exists()
                    else load_image_from_src(f"{r2_base}/ornaments/ganesh-medallion.png")
                )
                if med is not None:
                    size = max(16, int(round(min(bw, bh) * 0.86)))
                    med_resized = med.resize((size, size), Image.Resampling.LANCZOS)
                    cx_glob = int(round(bx + bw / 2.0))
                    cy_glob = int(round(by + bh / 2.0))
                    return {
                        "el": el,
                        "x": cx_glob - size // 2,
                        "y": cy_glob - size // 2,
                        "rgba": np.array(med_resized, dtype=np.float32),
                    }
            if is_centered and (aspect >= 1.7 or (bool(el.get("colorOverlay")) and max(el["boxWidth"], el["boxHeight"]) <= 280.0)):
                col = parse_color_rgba(el.get("colorOverlay") or "#9a7b2c")
                max_alpha = 220 if el.get("colorOverlay") else 135
                half_w = int(round(min(180 * scale_x, max(46 * scale_x, min(bw, bh) * 0.72))))
                sw = half_w * 2 + 16
                sh = max(24, int(round(24 * scale_y)))
                img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
                d = ImageDraw.Draw(img)
                cx_l, cy_l = sw // 2, sh // 2
                for dx in range(-half_w, half_w + 1):
                    fade = 1.0 - abs(dx) / max(1, half_w)
                    a = int(round(max_alpha * min(1.0, fade * 1.4)))
                    d.rectangle([cx_l + dx, cy_l - 1, cx_l + dx, cy_l], fill=(col[0], col[1], col[2], a))
                r_d = max(3, int(round(5 * scale_y)))
                d.polygon(
                    [(cx_l, cy_l - r_d), (cx_l + r_d, cy_l), (cx_l, cy_l + r_d), (cx_l - r_d, cy_l)],
                    fill=(col[0], col[1], col[2], min(240, max_alpha + 20)),
                )
                cx_glob = int(round(bx + bw / 2.0))
                cy_glob = int(round(by + bh / 2.0))
                return {
                    "el": el,
                    "x": cx_glob - sw // 2,
                    "y": cy_glob - sh // 2,
                    "rgba": np.array(img, dtype=np.float32),
                }
        return None

    if el["type"] == "text":
        raw_text = values.get(el["fieldId"], el["text"]) if el["dynamic"] else el["text"]
        text = apply_transform(str(raw_text or ""), el.get("textTransform")).strip()
        if not text:
            return None

        ov = style_overrides.get(el["fieldId"]) or {}
        fam = resolve_font_family(ov.get("fontFamily") or el["fontFamily"] or "Cinzel")
        fw = 700 if ov.get("bold") else el["fontWeight"]
        italic = bool(ov.get("italic")) if "italic" in ov else el["fontItalic"]
        size_scale = float(ov.get("fontSizeScale") or 1.0)
        align_ov = ov.get("align")
        x_align = 0.0 if align_ov == "left" else (1.0 if align_ov == "right" else (0.5 if align_ov == "center" else el["xAlignment"]))

        dummy = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        ddraw = ImageDraw.Draw(dummy)

        explicit_sz = el["fontSize"] * scale_y if el["fontSize"] else None
        max_sz_prop = el["fontSizeMax"] * scale_y if el["fontSizeMax"] else None
        hi = explicit_sz if explicit_sz else min(max_sz_prop or (bh * 0.96), bh * 1.05, 220.0 * scale_y)
        lo = 10.0 * scale_y
        hi = max(lo + 2.0, hi)

        best_sz = lo
        best_lines = [text]
        for _ in range(11):
            mid = (lo + hi) / 2.0
            ls_px = el["letterSpacing"] * mid
            font = fonts.get_font(fam, fw, italic, int(round(mid)), text)
            lines = wrap_lines(ddraw, text, font, bw * 0.99, ls_px)
            tot_h = (
                mid * min(el["lineHeight"], 1.15)
                if len(lines) == 1
                else mid + (len(lines) - 1) * mid * el["lineHeight"]
            )
            widest = max((measure_text_w(ddraw, ln, font, ls_px) for ln in lines), default=0.0)
            if tot_h <= bh * 0.94 and widest <= bw * 1.0:
                best_sz = mid
                best_lines = lines
                lo = mid + 0.5
            else:
                hi = mid - 0.5

        final_sz = max(10.0, best_sz * size_scale)
        ls_px = el["letterSpacing"] * final_sz
        font = fonts.get_font(fam, fw, italic, int(round(final_sz)), text)
        lines = wrap_lines(ddraw, text, font, bw * 1.05, ls_px) if abs(size_scale - 1.0) > 0.01 else best_lines

        pad = int(round(max(24, final_sz * 0.55)))
        sw = int(round(bw)) + pad * 2
        sh = int(round(bh)) + pad * 2

        fill_rgba = parse_color_rgba(ov.get("color") or el["fillColor"])
        stroke_w = int(round(el["strokeWidth"] * scale_y)) if el.get("strokeColor") and el.get("strokeWidth") else 0
        stroke_rgba = parse_color_rgba(el["strokeColor"]) if stroke_w > 0 else None

        # Render glyph alpha mask first (allows crisp linear gradient fills!)
        text_img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        tdraw = ImageDraw.Draw(text_img)

        line_step = final_sz * el["lineHeight"]
        total_block_h = final_sz if len(lines) == 1 else final_sz + (len(lines) - 1) * line_step
        start_y = pad + (bh - total_block_h) * el["yAlignment"] + final_sz / 2.0

        def draw_lines_onto(draw_obj: ImageDraw.ImageDraw, col: tuple[int, int, int, int], dx=0.0, dy=0.0, sw_px=0, scol=None):
            for li, ln in enumerate(lines):
                if not ln:
                    continue
                y = start_y + li * line_step + dy
                lw = measure_text_w(draw_obj, ln, font, ls_px)
                left = pad + (bw - lw) * x_align + dx
                if abs(ls_px) < 0.05:
                    draw_obj.text(
                        (left, y),
                        ln,
                        font=font,
                        fill=col,
                        anchor="lm",
                        stroke_width=sw_px,
                        stroke_fill=scol,
                    )
                else:
                    cx = left
                    for ch in ln:
                        draw_obj.text(
                            (cx, y),
                            ch,
                            font=font,
                            fill=col,
                            anchor="lm",
                            stroke_width=sw_px,
                            stroke_fill=scol,
                        )
                        cx += float(draw_obj.textlength(ch, font=font)) + ls_px

        # Optional drop shadow
        base_img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
        if el.get("shadowColor"):
            sh_col = parse_color_rgba(el["shadowColor"], (0, 0, 0, 140))
            sh_img = Image.new("RGBA", (sw, sh), (0, 0, 0, 0))
            sh_draw = ImageDraw.Draw(sh_img)
            draw_lines_onto(sh_draw, sh_col, dx=0.0, dy=max(1.5, 2.5 * scale_y))
            blur_r = max(1.0, (el.get("shadowBlur") or 5.0) * scale_y * 0.6)
            sh_img = sh_img.filter(ImageFilter.GaussianBlur(radius=blur_r))
            base_img.alpha_composite(sh_img)

        draw_lines_onto(tdraw, fill_rgba, sw_px=stroke_w, scol=stroke_rgba)

        # Apply vertical gradient fill if defined and no solid override color
        if not ov.get("color") and el.get("fillGradient") and len(el["fillGradient"]) >= 2:
            stops = el["fillGradient"]
            c0 = parse_color_rgba(stops[0][1])
            c1 = parse_color_rgba(stops[-1][1])
            arr_t = np.array(text_img, dtype=np.float32)
            t_col = np.linspace(0.0, 1.0, sh, dtype=np.float32)[:, None]
            for ch_i in range(3):
                arr_t[:, :, ch_i] = c0[ch_i] * (1.0 - t_col) + c1[ch_i] * t_col
            text_img = Image.fromarray(np.clip(arr_t, 0, 255).astype(np.uint8), "RGBA")

        base_img.alpha_composite(text_img)
        return {
            "el": el,
            "x": int(round(bx)) - pad,
            "y": int(round(by)) - pad,
            "rgba": np.array(base_img, dtype=np.float32),
            "pad": pad,
        }

    return None


def compute_anim_window(animations: list[dict], start_t: float, end_t: float, t: float) -> tuple[float, float, str]:
    local_t = t - start_t
    rem = end_t - t
    enter_anim = next((a for a in animations if not a["reversed"] and a["time"] != "end"), None)
    exit_anim = next((a for a in animations if a["reversed"] or a["time"] == "end"), None)

    enter_p = 1.0
    if enter_anim:
        st = float(enter_anim["time"]) if isinstance(enter_anim["time"], (int, float)) else 0.0
        enter_p = apply_easing((local_t - st) / max(0.05, enter_anim["duration"]), enter_anim["easing"])

    exit_p = 1.0
    if exit_anim:
        exit_dur = max(0.05, exit_anim["duration"])
        exit_start_local = float(exit_anim["time"]) if isinstance(exit_anim["time"], (int, float)) else (end_t - start_t - exit_dur)
        if local_t >= exit_start_local:
            exit_p = apply_easing(max(0.0, exit_start_local + exit_dur - local_t) / exit_dur, exit_anim["easing"])
        elif exit_anim["time"] == "end" and rem < exit_dur:
            exit_p = apply_easing(rem / exit_dur, exit_anim["easing"])

    active_type = ""
    if enter_p < 0.999 and enter_anim:
        active_type = enter_anim["type"]
    elif exit_p < 0.999 and exit_anim:
        active_type = exit_anim["type"]

    return enter_p, exit_p, active_type


def compute_anim(el: dict, t: float) -> tuple[float, float, str]:
    return compute_anim_window(el["animations"], el["startTime"], el["endTime"], t)


def _prepare_sprite_buffers(sp: dict) -> dict:
    """Pre-separates contiguous BGR (float32) & normalized alpha [0..1] (float32) ONCE
    per sprite instead of flipping channels and dividing by 255 on every video frame."""
    rgba = sp["rgba"]
    el = sp["el"]
    sp["bgr"] = np.ascontiguousarray(rgba[:, :, 2::-1], dtype=np.float32)
    sp["alpha"] = np.ascontiguousarray(rgba[:, :, 3:4] * (1.0 / 255.0), dtype=np.float32)
    sp["has_dyn_tr"] = bool(
        (el.get("ancestorTransforms") or [])
        or el.get("xKeyframes")
        or el.get("yKeyframes")
        or el.get("scaleXKeyframes")
        or el.get("scaleYKeyframes")
    )
    # Static sprites never need original RGBA again — free it immediately to cut RAM ~50%
    if not sp["has_dyn_tr"]:
        sp.pop("rgba", None)
    return sp


def composite_sprite_bgr(frame: np.ndarray, sprite: dict, t: float, scale_x: float = 1.0, scale_y: float = 1.0):
    el = sprite["el"]
    enter_p, exit_p, active_type = compute_anim(el, t)
    p = min(enter_p, exit_p)

    ancestors = el.get("ancestorTransforms") or []
    anc_alpha = 1.0
    if ancestors:
        for tr in ancestors:
            anc_alpha *= float(tr.get("opacity", 1.0))
            if tr.get("animations"):
                a_ep, a_xp, _ = compute_anim_window(tr["animations"], tr["startTime"], tr.get("endTime", el["endTime"]), t)
                anc_alpha *= min(a_ep, a_xp)
                if anc_alpha <= 0.005:
                    return

    alpha_scale = el["opacity"] * anc_alpha * p
    if alpha_scale <= 0.005:
        return

    pad = int(sprite.get("pad", 0))
    fh, fw = frame.shape[:2]
    dy = 0
    if active_type in ("text-fly", "text-slide", "slide") and p < 0.999:
        dy = int(round((1.0 - p) * 26.0 * (fh / 1920.0)))

    if sprite.get("has_dyn_tr"):
        local_t = t - el["startTime"]
        kf_sx = sample_keyframes(el.get("scaleXKeyframes") or [], local_t, 1.0, eased=True)
        kf_sy = sample_keyframes(el.get("scaleYKeyframes") or [], local_t, 1.0, eased=True)
        cur_x = sample_keyframes(el.get("xKeyframes") or [], local_t, el["baseX"], eased=True)
        cur_y = sample_keyframes(el.get("yKeyframes") or [], local_t, el["baseY"], eased=True)
        cur_bw = el["baseWidth"] * kf_sx
        cur_bh = el["baseHeight"] * kf_sy
        bleft = el["parentLeft"] + cur_x - el["xAnchor"] * cur_bw
        btop = el["parentTop"] + cur_y - el["yAnchor"] * cur_bh

        total_sx = kf_sx
        total_sy = kf_sy
        for tr in reversed(ancestors):
            ct = t - tr["startTime"]
            tx = sample_keyframes(tr["xKeyframes"], ct, tr["baseX"], eased=True)
            ty = sample_keyframes(tr["yKeyframes"], ct, tr["baseY"], eased=True)
            csx = sample_keyframes(tr["scaleXKeyframes"], ct, tr["baseScaleX"], eased=True)
            csy = sample_keyframes(tr["scaleYKeyframes"], ct, tr["baseScaleY"], eased=True)
            bleft = tx + (bleft - tr["xAnchor"] * tr["width"]) * csx
            btop = ty + (btop - tr["yAnchor"] * tr["height"]) * csy
            total_sx *= csx
            total_sy *= csy

        if abs(total_sx - 1.0) > 0.005 or abs(total_sy - 1.0) > 0.005:
            rgba_src = sprite["rgba"]
            nh = max(2, int(round(rgba_src.shape[0] * total_sy)))
            nw = max(2, int(round(rgba_src.shape[1] * total_sx)))
            resized = cv2.resize(rgba_src, (nw, nh), interpolation=cv2.INTER_AREA)
            bgr_full = resized[:, :, 2::-1]
            alpha_full = resized[:, :, 3:4] * (1.0 / 255.0)
            pad_x = int(round(pad * total_sx))
            pad_y = int(round(pad * total_sy))
        else:
            bgr_full = sprite["bgr"]
            alpha_full = sprite["alpha"]
            pad_x = pad
            pad_y = pad

        x0 = int(round(bleft * scale_x)) - pad_x
        y0 = int(round(btop * scale_y)) - pad_y + dy
    else:
        bgr_full = sprite["bgr"]
        alpha_full = sprite["alpha"]
        x0 = sprite["x"]
        y0 = sprite["y"] + dy

    sh, sw = bgr_full.shape[:2]
    x1 = x0 + sw
    y1 = y0 + sh

    # Intersect with frame bounds
    ix0, iy0 = max(0, x0), max(0, y0)
    ix1, iy1 = min(fw, x1), min(fh, y1)
    if ix0 >= ix1 or iy0 >= iy1:
        return

    sx0, sy0 = ix0 - x0, iy0 - y0
    sx1, sy1 = sx0 + (ix1 - ix0), sy0 + (iy1 - iy0)

    sub_bgr = bgr_full[sy0:sy1, sx0:sx1]
    sub_alpha = alpha_full[sy0:sy1, sx0:sx1]

    # Feathered left-to-right wipe reveal for text-reveal / staggered text-appear
    if active_type in ("text-reveal", "text-appear") and p < 0.999:
        feather = max(30.0, sw * 0.16)
        sweep_x = (sw + feather) * p
        xs = np.arange(sx0, sx1, dtype=np.float32)
        wmask = np.clip((sweep_x - xs) / feather, 0.0, 1.0)[None, :, None]
        a = sub_alpha * (el["opacity"] * anc_alpha) * wmask
    elif abs(alpha_scale - 1.0) > 1e-4:
        a = sub_alpha * alpha_scale
    else:
        a = sub_alpha

    # Algebraic identity: roi*(1 - a) + bgr*a == roi + (bgr - roi)*a (half the ops & fewer temp arrays)
    roi = frame[iy0:iy1, ix0:ix1].astype(np.float32)
    diff = sub_bgr - roi
    diff *= a
    roi += diff
    np.clip(roi, 0.0, 255.0, out=roi)
    frame[iy0:iy1, ix0:ix1] = roi.astype(np.uint8)


def render_invitation(
    source_path: Path,
    video_path: Path,
    payload_path: Path,
    fonts_dir: Path,
    out_path: Path,
):
    with source_path.open("r", encoding="utf-8") as f:
        raw_source = json.load(f)
    with payload_path.open("r", encoding="utf-8") as f:
        payload = json.load(f)

    values = payload.get("values") or {}
    style_overrides = payload.get("styleOverrides") or {}
    quality = payload.get("quality", "hd")

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open background video: {video_path}")

    in_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    in_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    video_dur = total_frames / max(1.0, fps)

    if quality == "preview":
        out_w, out_h = 540, 960
    elif quality == "fast":
        out_w, out_h = 720, 1280
    else:
        # Always export crisp native Full-HD (at least 1080x1920 for portrait)
        out_w = max(in_w, 1080)
        out_h = max(in_h, 1920)
        if out_w % 2 != 0:
            out_w += 1
        if out_h % 2 != 0:
            out_h += 1

    script = parse_renderscript(raw_source, video_dur)
    scale_x = out_w / script["width"]
    scale_y = out_h / script["height"]

    fonts = FontResolver(fonts_dir)
    all_text_blob = " ".join(
        f"{e.get('name', '')} {e.get('text', '')}"
        for e in script["elements"]
        if e.get("type") == "text"
    )
    has_non_hindu = bool(
        re.search(
            r"\b(nikah|bismillah|allah|quran|mashallah|inshallah|walima|eid|mubarak|christian|church|jesus|christ|holy matrimony|anand karaj|waheguru|ik onkar|gurudwara|sikh|jain|parna|navkar|namokar|mahavir|jinendra|tapasya|tapasvi|derasar|varsitap|paryushan|tirthankar|birthday|baby shower|gender reveal|pool party|cocktail|retirement)\b|(જિનેન્દ્ર|પારણા|તપસ્યા|વર્ષીતપ|દેરાસર|જૈન|जिनेंद्र|पारणा|तपस्या|जैन)",
            all_text_blob,
            re.I,
        )
    )
    script_has_ganesh_cue = (not has_non_hindu) and bool(
        re.search(
            r"(श्री\s*गणेश|गणेशाय|ganesh|ganpati|bappa|shlok|namah|mantra|ॐ)",
            all_text_blob,
            re.I,
        )
    )
    sprites = []
    for el in script["elements"]:
        sp = build_element_sprite(
            el,
            scale_x,
            scale_y,
            values,
            style_overrides,
            fonts,
            script_has_ganesh_cue=script_has_ganesh_cue,
            script_width=script["width"],
        )
        if sp is not None:
            sprites.append(_prepare_sprite_buffers(sp))

    out_path.parent.mkdir(parents=True, exist_ok=True)
    ffmpeg_threads = str(min(4, max(2, os.cpu_count() or 2)))
    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "bgr24",
        "-s", f"{out_w}x{out_h}", "-r", f"{fps:.6f}",
        "-i", "-",
        "-i", str(video_path),
        "-map", "0:v:0", "-map", "1:a:0?",
        "-c:v", "libx264", "-threads", ffmpeg_threads,
        "-preset", "medium" if quality == "hd" else "fast",
        "-crf", "17" if quality == "hd" else "19",
        "-profile:v", "high", "-level", "4.2",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "256k" if quality == "hd" else "192k",
        "-shortest",
        str(out_path),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    f_idx = 0
    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                break
            t = f_idx / fps

            if frame.shape[1] != out_w or frame.shape[0] != out_h:
                interp = cv2.INTER_LANCZOS4 if out_w > frame.shape[1] else cv2.INTER_AREA
                frame = cv2.resize(frame, (out_w, out_h), interpolation=interp)

            # Composite all active elements at timestamp t
            for sp in sprites:
                el = sp["el"]
                if el["startTime"] <= t <= el["endTime"]:
                    composite_sprite_bgr(frame, sp, t, scale_x, scale_y)

            # Apply subtle root composition Ken Burns zoom if present
            zx = sample_keyframes(script["rootScaleX"], t, 1.0)
            zy = sample_keyframes(script["rootScaleY"], t, 1.0)
            if abs(zx - 1.0) > 0.001 or abs(zy - 1.0) > 0.001:
                M = np.array([
                    [zx, 0.0, (1.0 - zx) * out_w / 2.0],
                    [0.0, zy, (1.0 - zy) * out_h / 2.0],
                ], dtype=np.float32)
                frame = cv2.warpAffine(frame, M, (out_w, out_h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

            proc.stdin.write(frame.tobytes())
            f_idx += 1
            if f_idx % 120 == 0:
                print(f"Progress: {f_idx}/{total_frames}", flush=True)

        proc.stdin.close()
        proc.wait()
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg exited with code {proc.returncode}")
    finally:
        cap.release()
        if proc.stdin and not proc.stdin.closed:
            proc.stdin.close()

    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"DONE: {out_path} ({out_w}x{out_h}, {f_idx} frames, {size_mb:.2f} MB)", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Render customized InviteBazar MP4 video from clean HD background + source.json.")
    parser.add_argument("--source", required=True)
    parser.add_argument("--video", required=True)
    parser.add_argument("--payload", required=True)
    parser.add_argument("--fonts-dir", required=True)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    render_invitation(
        Path(args.source),
        Path(args.video),
        Path(args.payload),
        Path(args.fonts_dir),
        Path(args.out),
    )


if __name__ == "__main__":
    main()
