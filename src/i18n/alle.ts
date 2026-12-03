// Lädt alle Textdateien (für die Prüfung auf fehlende Übersetzungen).
import './kern';
import.meta.glob('../module/*/texte.ts', { eager: true });
