// Zentrale Einstellungen. Hier lassen sich die Gewichte der Abfrage-Priorität nachjustieren.
const CONFIG = {
  version: '1.10',
  // Sprachen, die als Fach angelegt werden können
  languages: {
    en: { name: 'Englisch', flag: '🇬🇧', speech: 'en-GB', whisper: 'english' },
    fr: { name: 'Französisch', flag: '🇫🇷', speech: 'fr-FR', whisper: 'french' },
  },

  // Pause (in Tagen) je Karteikasten-Fach. Fach 0 = neu oder zuletzt falsch.
  intervals: [0, 1, 3, 7, 14, 30],

  // Gewichte für die Priorität einer Vokabel (siehe scheduler.js)
  weights: {
    overdue: 1.0,   // wie lange die letzte Abfrage her ist, relativ zur Pause
    errors: 2.0,    // Fehler in den letzten Abfragen
    fresh: 1.5,     // Bonus für neu angelegte Vokabeln
    random: 0.3,    // etwas Zufall, damit die Reihenfolge variiert
  },
  historyLength: 5,       // so viele letzte Ergebnisse werden gemerkt
  freshDays: 14,          // so lange gilt eine Vokabel als "neu"
  freshMinAsked: 3,       // ... solange sie seltener als so oft abgefragt wurde
  roundSize: 10,          // Vokabeln pro Übungsrunde
  dailyGoalDefault: 20,   // richtige Antworten pro Tag als Tagesziel
};
