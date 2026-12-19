// Texterkennung aus Fotos (Buchseite, Vokabelheft) mit Tesseract.js.
// Die Bibliothek wird erst beim ersten Foto aus dem Netz geladen (ca. 10–20 MB inkl. Sprachdaten).
const OCR = (() => {
  const SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js';
  const LANGS = { en: 'eng+deu', fr: 'fra+deu' };
  let loading;

  function load() {
    if (window.Tesseract) return Promise.resolve();
    if (!loading) loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = SRC;
      s.onload = res;
      s.onerror = () => { loading = null; rej(new Error('Texterkennung konnte nicht geladen werden (Internet nötig).')); };
      document.head.append(s);
    });
    return loading;
  }

  // Liefert den erkannten Text. onProgress bekommt Werte von 0 bis 1.
  async function recognize(file, lang, onProgress) {
    await load();
    const worker = await Tesseract.createWorker(LANGS[lang] || 'eng+deu', 1, {
      logger: m => { if (m.status === 'recognizing text' && onProgress) onProgress(m.progress); },
    });
    try {
      const { data } = await worker.recognize(file);
      return data.text;
    } finally {
      await worker.terminate();
    }
  }

  // Macht aus erkanntem Text Zeilen im Format "fremd = deutsch".
  // Spalten werden an Tabs, mehreren Leerzeichen, " - " oder "=" getrennt.
  function toPairs(text) {
    return text.split('\n')
      .map(l => l.replace(/[|_]+/g, ' ').trim())
      .filter(l => l.length > 1 && /[a-zA-ZÀ-ÿ]/.test(l))
      .map(l => {
        const parts = l.split(/\t| {2,}| [-–—] |=|;/).map(p => p.trim()).filter(Boolean);
        return parts.length >= 2 ? parts[0] + ' = ' + parts.slice(1).join(', ') : parts[0];
      })
      .join('\n');
  }

  return { recognize, toPairs };
})();
