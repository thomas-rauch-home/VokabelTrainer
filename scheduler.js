// Entscheidet, welche Vokabeln abgefragt werden.
// Priorität aus: Zeit seit letzter Abfrage, letzte Ergebnisse, Anlagedatum.
const Scheduler = (() => {
  const DAY = 24 * 60 * 60 * 1000;

  function interval(word) {
    const i = Math.min(word.box || 0, CONFIG.intervals.length - 1);
    return CONFIG.intervals[i];
  }

  // 1. Zeit seit der letzten Abfrage, relativ zur Pause des Karteikasten-Fachs.
  //    1.0 heißt "genau fällig", größer heißt "überfällig". Nie abgefragt = fällig.
  function overdueScore(word, now) {
    if (!word.lastAsked) return 1.5;
    const days = (now - word.lastAsked) / DAY;
    const pause = Math.max(interval(word), 0.25); // Fach 0: nach ca. 6 Stunden wieder dran
    return Math.min(days / pause, 3);
  }

  // 2. Fehler in den letzten Abfragen, die jüngste Abfrage zählt am meisten. Ergebnis 0..1.
  function errorScore(word) {
    const h = (word.history || []).slice(-CONFIG.historyLength).reverse(); // neueste zuerst
    if (!h.length) return 0;
    let sum = 0, max = 0;
    h.forEach((ok, i) => {
      const w = CONFIG.historyLength - i;
      max += w;
      if (!ok) sum += w;
    });
    return sum / max;
  }

  // 3. Bonus für neue Vokabeln: neu angelegt und noch selten abgefragt. Ergebnis 0..1.
  function freshScore(word, now) {
    if ((word.asked || 0) >= CONFIG.freshMinAsked) return 0;
    const age = (now - word.created) / DAY;
    if (age > CONFIG.freshDays) return 0;
    return 1 - age / CONFIG.freshDays;
  }

  function priority(word, now = Date.now()) {
    const w = CONFIG.weights;
    return (
      w.overdue * overdueScore(word, now) +
      w.errors * errorScore(word) +
      w.fresh * freshScore(word, now) +
      w.random * Math.random()
    );
  }

  function isDue(word, now = Date.now()) {
    return overdueScore(word, now) >= 1 || errorScore(word) > 0.3;
  }

  // Wählt die Vokabeln für eine Runde aus.
  function pickRound(words, size = CONFIG.roundSize) {
    const now = Date.now();
    return words
      .map(word => ({ word, p: priority(word, now) }))
      .sort((a, b) => b.p - a.p)
      .slice(0, size)
      .map(x => x.word);
  }

  // Ergebnis einer Abfrage eintragen.
  function record(word, correct) {
    word.history = (word.history || []).concat(correct).slice(-CONFIG.historyLength);
    word.asked = (word.asked || 0) + 1;
    word.lastAsked = Date.now();
    word.box = correct ? Math.min((word.box || 0) + 1, CONFIG.intervals.length - 1) : 0;
  }

  return { priority, pickRound, record, isDue, errorScore };
})();
