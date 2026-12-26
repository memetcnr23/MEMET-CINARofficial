#!/usr/bin/env python3
"""Render AZMET TV® transparent lower-third GIF and full-alpha masters."""
from __future__ import annotations

import base64
import io
import os
import subprocess
import tempfile
import urllib.request
from pathlib import Path

import cairosvg
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "graphics"
OUT.mkdir(parents=True, exist_ok=True)

LOGO_URL = "https://cnr-muzik-tv.vercel.app/azmet-tv-logo.svg"
SYMBOL_URL = "https://cnr-muzik-tv.vercel.app/azmet-symbol.webp"
W, H, FPS, FRAMES = 1920, 1080, 15, 135
ARTIST = os.getenv("AZMET_ARTIST", "[ARTIST NAME]")[:80]
SONG = os.getenv("AZMET_SONG", "[SONG TITLE]")[:100]
INFO = os.getenv("AZMET_INFO", "[ALBUM / YEAR / LABEL]")[:120]

FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")
FONT_BOLD = str(FONT_DIR / "DejaVuSans-Bold.ttf")
FONT_REG = str(FONT_DIR / "DejaVuSans.ttf")
FONT_COND = str(FONT_DIR / "DejaVuSansCondensed-Bold.ttf")

def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "AZMET-TV-LowerThird-Renderer/1.0"})
    with urllib.request.urlopen(req, timeout=30) as response:
        if response.status != 200:
            raise RuntimeError(f"Could not fetch official logo asset: {url} ({response.status})")
        return response.read()

def load_official_logo() -> Image.Image:
    logo = fetch(LOGO_URL).decode("utf-8")
    symbol = Image.open(io.BytesIO(fetch(SYMBOL_URL))).convert("RGBA")
    png_buffer = io.BytesIO()
    symbol.save(png_buffer, format="PNG", optimize=True)
    symbol_uri = "data:image/png;base64," + base64.b64encode(png_buffer.getvalue()).decode("ascii")
    logo = logo.replace('href="/azmet-symbol.webp"', f'href="{symbol_uri}"')
    png = cairosvg.svg2png(bytestring=logo.encode("utf-8"), output_width=900, output_height=298)
    return Image.open(io.BytesIO(png)).convert("RGBA")

def font(path: str, size: int):
    return ImageFont.truetype(path, size)

def ease(v: float) -> float:
    v = max(0.0, min(1.0, v))
    return v * v * (3.0 - 2.0 * v)

def alpha_scaled(image: Image.Image, opacity: float) -> Image.Image:
    if opacity >= 0.999:
        return image
    result = image.copy()
    a = result.getchannel("A").point(lambda p: int(p * max(0.0, min(1.0, opacity))))
    result.putalpha(a)
    return result

def vertical_gradient(size, top, bottom, alpha=255):
    width, height = size
    column = Image.new("RGBA", (1, height))
    column.putdata([
        tuple(int(top[i] * (1 - y / max(1, height - 1)) + bottom[i] * (y / max(1, height - 1))) for i in range(3)) + (alpha,)
        for y in range(height)
    ])
    return column.resize((width, height), Image.Resampling.BILINEAR)

def text_with_gradient(canvas: Image.Image, text: str, xy, fnt, colors, max_width=None):
    x, y = xy
    probe = ImageDraw.Draw(Image.new("L", (1, 1)))
    if max_width:
        while fnt.size > 12 and probe.textbbox((0, 0), text, font=fnt)[2] > max_width:
            fnt = font(FONT_BOLD, fnt.size - 1)
    left, top, right, bottom = probe.textbbox((0, 0), text, font=fnt)
    pad = 9
    width, height = max(1, right-left+pad*2), max(1, bottom-top+pad*2)
    mask = Image.new("L", (width, height), 0)
    md = ImageDraw.Draw(mask)
    md.text((pad-left, pad-top), text, font=fnt, fill=255)
    shadow = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    shadow.putalpha(mask.filter(ImageFilter.GaussianBlur(4)))
    canvas.alpha_composite(shadow, (x+2, y+3))
    grad = vertical_gradient((width, height), colors[0], colors[1])
    grad.putalpha(mask)
    canvas.alpha_composite(grad, (x, y))

def panel_layer(pw: int) -> Image.Image:
    x0, y0, h = 462, 832, 154
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    shadow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((x0+5, y0+12, x0+pw+6, y0+h+15), radius=12, fill=(0,0,0,140))
    layer.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(17)))
    panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    pd = ImageDraw.Draw(panel)
    right = x0 + pw
    pd.polygon([(x0,y0),(right,y0),(right-27,y0+h),(x0,y0+h)], fill=(12,14,20,246), outline=(176,184,197,175))
    pd.line((x0+2,y0+3,right-4,y0+3), fill=(255,255,255,90), width=2)
    pd.line((x0+2,y0+h-4,right-30,y0+h-4), fill=(225,229,237,145), width=2)
    pd.line((x0,y0+8,x0,y0+h-8), fill=(239,15,39,255), width=5)
    pd.line((x0+3,y0+h-9,right-33,y0+h-9), fill=(226,14,36,220), width=3)
    # subtle brushed-metal hairlines
    for x in range(x0+16, max(x0+16,right-30), 9):
        pd.line((x,y0+8,x,y0+h-12), fill=(255,255,255,5), width=1)
    # metallic top edge / channel stamp
    if pw > 600:
        pd.text((right-420,y0+12), "AZMET TV®  ·  MUSIC VIDEO IDENTIFICATION", font=font(FONT_BOLD,12), fill=(174,181,191,190))
    panel.putalpha(panel.getchannel("A"))
    layer.alpha_composite(panel)
    return layer

def draw_text_layer(artist_alpha: float, song_alpha: float, info_alpha: float) -> Image.Image:
    layer = Image.new("RGBA", (W, H), (0,0,0,0))
    # Each text group is revealed independently, in broadcast-safe reading order.
    if artist_alpha > 0.001:
        artist = Image.new("RGBA", (W, H), (0,0,0,0))
        d = ImageDraw.Draw(artist)
        d.rounded_rectangle((510, 876, 531, 879), radius=2, fill=(255,40,60,255))
        d.text((548, 865), "ARTIST / SANATÇI", font=font(FONT_BOLD, 15), fill=(255,86,106,255), spacing=0)
        text_with_gradient(artist, ARTIST, (548, 887), font(FONT_BOLD, 30), ((255,255,255),(194,202,213)), 1150)
        layer.alpha_composite(alpha_scaled(artist, artist_alpha))
    if song_alpha > 0.001:
        song = Image.new("RGBA", (W, H), (0,0,0,0))
        d = ImageDraw.Draw(song)
        d.line((548, 930, 1712, 930), fill=(212,220,231,165), width=2)
        d.line((548, 930, 780, 930), fill=(246,26,49,255), width=2)
        text_with_gradient(song, SONG, (548, 940), font(FONT_COND, 38), ((255,255,255),(175,185,201)), 1150)
        layer.alpha_composite(alpha_scaled(song, song_alpha))
    if info_alpha > 0.001:
        info = Image.new("RGBA", (W, H), (0,0,0,0))
        ImageDraw.Draw(info).text((1710, 952), INFO, font=font(FONT_REG, 15), fill=(195,202,213,220), anchor="ra")
        layer.alpha_composite(alpha_scaled(info, info_alpha))
    return layer

def sweep_layer(x: float, opacity: float) -> Image.Image:
    layer = Image.new("RGBA", (W, H), (0,0,0,0))
    if opacity <= 0:
        return layer
    glow = Image.new("RGBA", (W, H), (0,0,0,0))
    gd = ImageDraw.Draw(glow)
    gd.polygon([(x-70,815),(x+65,815),(x+300,1005),(x+160,1005)], fill=(238,12,38,int(90*opacity)))
    layer.alpha_composite(glow.filter(ImageFilter.GaussianBlur(23)))
    d = ImageDraw.Draw(layer)
    d.polygon([(x,818),(x+13,818),(x+245,1000),(x+232,1000)], fill=(255,255,255,int(125*opacity)))
    return layer

def render_frame(logo: Image.Image, variant: str, frame_no: int) -> Image.Image:
    t = frame_no / FPS
    canvas = Image.new("RGBA", (W,H), (0,0,0,0))
    is_end = variant == "ending"

    # Logo entrance is directionally different in the closing version.
    enter_start = 0.10 if not is_end else 0.05
    logo_p = ease((t-enter_start)/1.15)
    exit_p = ease((t-7.0)/2.0)
    logo_opacity = max(0.0, min(1.0, logo_p) * (1-exit_p))
    if logo_opacity > 0.001:
        target_w, target_h = 390, 129
        flip = 0.55 + 0.45 * logo_p
        lw = max(1, int(target_w * flip))
        lh = max(1, int(target_h * (0.88 + 0.12*logo_p)))
        lm = logo.resize((lw,lh), Image.Resampling.LANCZOS)
        target_x = 78
        shift = (1-logo_p) * (78 if is_end else -78)
        if exit_p > 0:
            shift += exit_p * (52 if is_end else -52)
        lx, ly = int(target_x + shift), 830 + int((1-logo_p)*10)
        # restrained red halo, kept fully within transparent pixels
        halo = Image.new("RGBA", (W,H), (0,0,0,0))
        hd = ImageDraw.Draw(halo)
        hd.ellipse((lx+35,ly+18,lx+target_w-12,ly+target_h-4), fill=(219,0,24,52))
        canvas.alpha_composite(halo.filter(ImageFilter.GaussianBlur(20)))
        canvas.alpha_composite(alpha_scaled(lm, logo_opacity), (lx,ly))

    # Panel expands from left for opening and from right for closing.
    panel_start = 2.0 if not is_end else 1.65
    panel_p = ease((t-panel_start)/1.15)
    panel_exit = ease((t-7.0)/1.8)
    visible_w = int(1370 * panel_p * (1-panel_exit))
    if visible_w > 0:
        layer = panel_layer(max(1,visible_w))
        if is_end and t < 3.0:
            # modest right-origin motion on the end variation
            move = int((1-panel_p) * 70)
            moved = Image.new("RGBA",(W,H),(0,0,0,0))
            moved.alpha_composite(layer, (move,0))
            layer = moved
        canvas.alpha_composite(layer)

    # Text reveals in staggered, masked phases; it stays still during the hold.
    artist_p = ease((t-3.0)/0.7)
    song_p = ease((t-3.65)/0.7)
    info_p = ease((t-4.2)/0.65)
    text_exit = 1-ease((t-7.0)/1.6)
    if visible_w > 760:
        artist_alpha = min(artist_p, panel_p) * text_exit
        song_alpha = min(song_p, panel_p) * text_exit
        info_alpha = min(info_p, panel_p) * text_exit
        canvas.alpha_composite(draw_text_layer(artist_alpha, song_alpha, info_alpha))

    # Thin moving light stroke, then a final signature streak on exit.
    if not is_end and t < 1.6:
        canvas.alpha_composite(sweep_layer(int(-120 + (t/1.6)*2050), 0.9*(1-t/1.6)))
    if is_end and t > 7.0:
        canvas.alpha_composite(sweep_layer(int(-160 + ((t-7.0)/2.0)*2100), 0.88*(1-exit_p*.25)))
    # faint red lower edge reflection, only while the panel exists
    if visible_w > 0:
        edge = Image.new("RGBA",(W,H),(0,0,0,0))
        ed=ImageDraw.Draw(edge)
        ed.line((468,995,468+visible_w-35,995),fill=(245,18,41,90),width=2)
        canvas.alpha_composite(edge.filter(ImageFilter.GaussianBlur(3)))
    return canvas

def write_sequence(variant: str, logo: Image.Image):
    frames = [render_frame(logo, variant, i) for i in range(FRAMES)]
    stem = f"azmet-tv-lower-third-{variant}"
    # Full-alpha 1920x1080 animated WebP and APNG masters.
    duration = round(1000/FPS)
    webp = OUT / f"{stem}.webp"
    frames[0].save(webp, "WEBP", save_all=True, append_images=frames[1:],
                   duration=duration, loop=0, lossless=True, method=6, exact=True)
    apng = OUT / f"{stem}.apng"
    frames[0].save(apng, "PNG", save_all=True, append_images=frames[1:],
                   duration=duration, loop=0, disposal=2, blend=0, optimize=True)

    # GIF has binary palette transparency; retain the full-alpha masters above.
    gif_frames = []
    for frame in frames:
        small = frame.resize((960,540), Image.Resampling.LANCZOS)
        alpha = small.getchannel("A")
        pal = small.convert("RGB").quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        transparent_mask = alpha.point(lambda v: 255 if v < 96 else 0)
        pal.paste(255, mask=transparent_mask)
        pal.info["transparency"] = 255
        gif_frames.append(pal)
    gif = OUT / f"{stem}.gif"
    gif_frames[0].save(gif, "GIF", save_all=True, append_images=gif_frames[1:],
                       duration=duration, loop=0, transparency=255, disposal=2, optimize=True)

    # Transparent VP9 WebM. Source PNG frames retain full alpha.
    with tempfile.TemporaryDirectory(prefix=f"azmet-{variant}-") as tmp:
        for i, frame in enumerate(frames):
            frame.save(Path(tmp) / f"frame-{i:04d}.png", optimize=True)
        webm = OUT / f"{stem}.webm"
        subprocess.run([
            "ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS),
            "-i", str(Path(tmp) / "frame-%04d.png"),
            "-c:v", "libvpx-vp9", "-pix_fmt", "yuva420p", "-auto-alt-ref", "0",
            "-crf", "28", "-b:v", "0", str(webm)
        ], check=True)
    print(f"{variant}: " + ", ".join(f"{p.name}={p.stat().st_size}" for p in (gif,webp,apng,webm)))

def main():
    logo = load_official_logo()
    write_sequence("opening", logo)
    write_sequence("ending", logo)

if __name__ == "__main__":
    main()
