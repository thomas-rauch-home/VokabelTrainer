// Sucht Übersetzungsvorschläge im Netz (MyMemory, kostenlos, ohne Schlüssel).
const Translate = (() => {
  async function suggest(text, from, to) {
    text = text.trim();
    if (!text) return [];
    const url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) +
      '&langpair=' + from + '|' + to;
    const res = await fetch(url);
    if (!res.ok) throw new Error('Übersetzungsdienst nicht erreichbar');
    const json = await res.json();
    const out = [];
    const add = t => {
      if (!t) return;
      t = String(t).trim().replace(/[.!]$/, '');
      if (!t || t.length > 80) return;
      if (t.toLowerCase() === text.toLowerCase()) return;
      if (!out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t);
    };
    add(json.responseData && json.responseData.translatedText);
    (json.matches || [])
      .filter(m => (m.quality == null || Number(m.quality) >= 50))
      .sort((a, b) => (b.match || 0) - (a.match || 0))
      .forEach(m => add(m.translation));
    return out.slice(0, 6);
  }
  return { suggest };
})();
