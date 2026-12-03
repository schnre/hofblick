# Hofblick

Der Bauernhof in 3D: Felder, Fruchtfolge, Düngung, Stall und Kühe in einer App.
Bauart wie [Chuchi](https://github.com/schnre/swipe-chuchi): Vite + TypeScript ohne UI-Framework,
GitHub Pages, installierbare PWA, Daten lokal auf dem Gerät (IndexedDB), Supabase später optional.

- Plan: [`docs/PLAN.md`](docs/PLAN.md)
- Regeln für die Entwicklung (auch für KI-Agenten): [`docs/AGENTEN.md`](docs/AGENTEN.md)

## Entwicklung

```bash
npm install
npm run dev        # lokal starten
npm test           # Tests (Vitest)
npm run validate   # Regeldaten und Texte prüfen
npm run build      # validieren, Typen prüfen, bauen → dist/
```

## Datenquellen

Feldflächen: Bundesamt für Landwirtschaft BLW (Landwirtschaftliche Nutzungsflächen, über geo.admin.ch).
Gelände, Luftbild, Gebäude: © swisstopo. Die Empfehlungen ersetzen weder den ÖLN-Nachweis noch die
Suisse-Bilanz noch die Beratung.

## Veröffentlichen (GitHub Pages)

1. Repo (z. B. `schnre/hofblick`) anlegen und pushen (Branch `main`).
2. Unter *Settings → Pages* als Quelle **GitHub Actions** wählen.
3. Jeder Push auf `main` läuft durch *Validate* und wird danach von *Deploy* veröffentlicht.
