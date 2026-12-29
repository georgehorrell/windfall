"""Packs the renders of tools/buildings_display.py into game/assets/buildings/display.webp.   usage: python3 -I tools/buildings_atlas.py <render dir> <out.webp>"""
import sys, os; from PIL import Image, ImageEnhance
D, OUT = sys.argv[1:3]; A = Image.new('RGB', (1024, 2048), (60, 50, 40)); have = [k for k in range(16) if os.path.exists(f'{D}/d{k}.png')]
for k in range(16): i = Image.open(f'{D}/d{k if k in have else have[k % len(have)]}.png').convert('RGB').resize((512, 256), Image.LANCZOS); A.paste(ImageEnhance.Color(ImageEnhance.Contrast(i).enhance(1.12)).enhance(1.12), (k % 2 * 512, k // 2 * 256))
A.save(OUT, quality=84, method=6); print(len(have), 'of 16', os.path.getsize(OUT) // 1024, 'KB')
