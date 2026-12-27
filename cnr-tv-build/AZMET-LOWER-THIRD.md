# AZMET TV® — Premium Animated Lower Third

This package contains a live-player overlay and two transparent vector masters.

## Included
- `public/azmet-tv-logo.webp` — official supplied AZMET TV® logo; unchanged.
- `public/azmet-tv-lower-third-opening.svg` — 1920×1080 transparent opening master.
- `public/azmet-tv-lower-third-ending.svg` — matching 1920×1080 transparent ending master.
- `components/azmet-exact-lower-third.tsx` and `app/azmet-premium-lower-third.css` — data-driven overlay for the scheduled music-video player.

## Editable fields
In either SVG master, replace the text:
- `ARTIST NAME`
- `SONG TITLE`
- `ALBUM / YEAR / LABEL`

The website overlay reads artist, song, album, release year, label/publisher and category directly from the current scheduled clip.

## Alpha and formats
The SVG canvas is transparent; only the lower-third artwork is drawn. The embedded logo loads the original AZMET TV® SVG from the site. SVG is the editable, lossless alpha master. GIF has palette-limited transparency; use the SVG master for broadcast compositing or convert to WebM/animated WebP with alpha for full-quality playback.

The website animation is timed to a 9-second opening and a 9-second closing sequence, with the closing version scheduled for the final 9 seconds of each clip.
