// Speichert alle Daten lokal auf dem Gerät (localStorage).
const Store = (() => {
  const KEY = 'vokabeltrainer.v1';

  const empty = () => ({
    version: 1,
    subjects: [],   // {id, name, lang, lessons: [{id, name}]}
    words: [],      // {id, subjectId, lessonId, de, foreign, created, lastAsked, asked, history: [bool], box}
    stats: { stars: 0, streak: 0, lastDay: null, today: { date: null, correct: 0 }, dailyGoal: CONFIG.dailyGoalDefault },
    settings: { autoSpeak: true, useWebSpeech: false },
  });

  let data = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return empty();
      const d = Object.assign(empty(), JSON.parse(raw));
      d.settings = Object.assign(empty().settings, d.settings);
      return d;
    } catch (e) {
      console.error('Laden fehlgeschlagen', e);
      return empty();
    }
  }

  function save() {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  // Bitten, dass Safari die Daten nicht automatisch löscht
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  return {
    get data() { return data; },
    save,
    uid,
    exportJSON() { return JSON.stringify(data, null, 2); },
    importJSON(text) {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.words)) {
        throw new Error('Das ist keine gültige Sicherung.');
      }
      data = Object.assign(empty(), parsed);
      save();
    },
  };
})();
