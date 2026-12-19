// Texterkennung aus Fotos (Buchseite, Vokabelheft) mit Tesseract.js.
// Die Bibliothek wird beim ersten Mal aus dem Netz geladen und danach vom Browser zwischengespeichert.
// Beschleunigt durch: verkleinertes Graustufen-Bild, wiederverwendeter Worker, Vorladen beim Öffnen.
const OCR = (() => {
  const SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@7/dist/tesseract.min.js';
  const LANGS = { en: 'eng+deu', fr: 'fra+deu' };
  const MAX_SIDE = 1800; // Pixel. Für Buchseiten reicht das, iPad-Fotos haben 4000+ Pixel.
  let loading;
  const workers = {}; // je Sprache ein Worker, der offen bleibt
  let progressCb = null;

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

  function getWorker(lang) {
    const key = LANGS[lang] || 'eng+deu';
    if (!workers[key]) {
      workers[key] = load().then(() => Tesseract.createWorker(key, 1, {
        logger: m => { if (m.status === 'recognizing text' && progressCb) progressCb(m.progress); },
      })).catch(e => { delete workers[key]; throw e; });
    }
    return workers[key];
  }

  // Lädt Bibliothek und Sprachdaten schon im Hintergrund, bevor ein Foto kommt.
  function warmUp(lang) { getWorker(lang).catch(() => {}); }

  // Bild verkleinern und in Graustufen umwandeln: deutlich schneller, kaum schlechter erkannt.
  async function prepare(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!bmp) return file;
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    const ctx = c.getContext('2d');
    ctx.filter = 'grayscale(1) contrast(1.3)';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close && bmp.close();
    return c;
  }

  // Liefert den erkannten Text. onProgress bekommt Werte von 0 bis 1.
  async function recognize(file, lang, onProgress) {
    const [worker, image] = await Promise.all([getWorker(lang), prepare(file)]);
    progressCb = onProgress;
    try {
      const { data } = await worker.recognize(image);
      return data.text;
    } finally {
      progressCb = null;
    }
  }

  // Macht aus kopiertem oder erkanntem Text Zeilen im Format "fremd = deutsch".
  // Erkennt: Trenner (Tab, mehrere Leerzeichen, " - ", "=", ";"), deutsche Artikel mitten in der Zeile
  // ("dog der Hund") und Listen, die erst alle Fremdwörter und dann alle deutschen Wörter enthalten
  // (so kopiert das iPad oft zweispaltige Vokabellisten).
  const DE_START = /^(der|die|das|ein|eine|einen|sich|zu|jdn\.?|jdm\.?|etw\.?)\s/i;
  const DE_INNER = /\s(der|die|das|ein|eine|sich|zu|jdn\.?|jdm\.?|etw\.?)\s/;

  function germanScore(t) {
    let s = 0;
    if (/[äöüßÄÖÜ]/.test(t)) s += 2;
    if (DE_START.test(t)) s += 2;
    if (/^[A-ZÄÖÜ]/.test(t)) s += 1;
    if (/(ung|keit|heit|lich|ieren|en)$/.test(t)) s += 0.5;
    if (/^(the|to|a|an|le|la|les|l'|un|une|des)\s/i.test(t)) s -= 2;
    return s;
  }

  function cleanLines(text) {
    return text.replace(/\r/g, '').split('\n')
      .map(l => l.replace(/[|_•·]+/g, ' ').replace(/^\s*\d+[.)]\s*/, '').trim())
      .filter(l => l.length > 1 && /[a-zA-ZÀ-ÿ]/.test(l));
  }

  function splitLine(l) {
    const parts = l.split(/\t| {2,}| [-–—] |\s*=\s*|\s*;\s*/).map(p => p.trim()).filter(Boolean);
    if (parts.length >= 2) return [parts[0], parts.slice(1).join(', ')];
    const m = l.match(DE_INNER);
    if (m && m.index > 0) return [l.slice(0, m.index).trim(), l.slice(m.index).trim()];
    return [l];
  }

  function toPairs(text) {
    const lines = cleanLines(text);
    const split = lines.map(splitLine);
    const singles = split.filter(x => x.length === 1).length;

    // Spaltenweise kopiert: erste Hälfte fremd, zweite Hälfte deutsch
    if (singles === lines.length && lines.length >= 4 && lines.length % 2 === 0) {
      const half = lines.length / 2;
      const a = lines.slice(0, half), b = lines.slice(half);
      const avg = arr => arr.reduce((s, t) => s + germanScore(t), 0) / arr.length;
      if (avg(b) - avg(a) >= 0.75) return a.map((t, i) => t + ' = ' + b[i]).join('\n');
      // oder abwechselnd: fremd, deutsch, fremd, deutsch …
      const odd = lines.filter((_, i) => i % 2 === 1), even = lines.filter((_, i) => i % 2 === 0);
      if (avg(odd) - avg(even) >= 0.75) return even.map((t, i) => t + ' = ' + odd[i]).join('\n');
    }
    return split.map(x => x.length === 2 ? x[0] + ' = ' + x[1] : x[0]).join('\n');
  }

  return { recognize, toPairs, warmUp };
})();
