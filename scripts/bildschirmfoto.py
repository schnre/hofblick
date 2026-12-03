#!/usr/bin/env python3
"""Bildschirmfoto einer Route (für Agenten zur Sichtkontrolle).

Vorher den Entwicklungsserver starten:  npx vite --port 5173 &   (anderer Port: PORT=5174 …)
Verwendung:
  python3 scripts/bildschirmfoto.py '#/felder' /tmp/felder.png            # Handy (390×844)
  python3 scripts/bildschirmfoto.py '#/felder' /tmp/felder.png --breit    # Tablet/PC (1280×800)
  python3 scripts/bildschirmfoto.py '#/felder' /tmp/f.png --js "localStorage.setItem('x','1')"
Mit --warten 5000 länger warten (z. B. Karte). Mit --js läuft der Code nach dem ersten Laden, danach wird neu geladen.
Hinweis: geo.admin.ch ist aus der Entwicklungsumgebung nicht erreichbar – Karten bleiben leer.
"""
import os
import sys
from playwright.sync_api import sync_playwright

route, ziel = sys.argv[1], sys.argv[2]
breit = '--breit' in sys.argv
js = sys.argv[sys.argv.index('--js') + 1] if '--js' in sys.argv else None
warten = int(sys.argv[sys.argv.index('--warten') + 1]) if '--warten' in sys.argv else 1500  # ms nach dem Laden
basis = f"http://localhost:{os.environ.get('PORT', '5173')}/"  # anderer Port: PORT=5174 python3 …

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'])
    seite = b.new_page(viewport={'width': 1280, 'height': 800} if breit else {'width': 390, 'height': 844}, device_scale_factor=2)
    meldungen = []
    seite.on('console', lambda m: meldungen.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') else None)
    seite.on('pageerror', lambda e: meldungen.append(f'pageerror: {e}'))
    seite.goto(basis + route)
    if js:
        seite.evaluate(js)
        seite.goto(basis + route)
        seite.reload()
    seite.wait_for_timeout(warten)
    seite.screenshot(path=ziel, full_page=False)
    for m in meldungen[:20]:
        print(m)
    b.close()
print('gespeichert:', ziel)
