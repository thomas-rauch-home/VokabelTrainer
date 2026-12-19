// Sprachausgabe (Vorlesen), Spracherkennung (Aussprache prüfen) und Aufnahme als Ersatz.
const Speech = (() => {
  const synth = window.speechSynthesis;
  let voices = [];

  function loadVoices() { voices = synth ? synth.getVoices() : []; }
  if (synth) {
    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
  }

  function pickVoice(lang) {
    const base = lang.slice(0, 2);
    return voices.find(v => v.lang === lang && v.localService)
      || voices.find(v => v.lang === lang)
      || voices.find(v => v.lang.startsWith(base));
  }

  function speak(text, lang) {
    if (!synth || !text) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.rate = 0.9;
    synth.speak(u);
  }

  // --- Spracherkennung ---
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognitionBroken = false;

  function canRecognize() { return !!Recognition && !recognitionBroken && window.isSecureContext; }

  // Verständliche Erklärung, warum die Spracherkennung nicht geht.
  function explain(err) {
    if (!window.isSecureContext) return 'Spracheingabe geht nur über https (z. B. GitHub Pages), nicht über http://…';
    if (!Recognition) return 'Dieser Browser hat keine Spracherkennung. Nutze das Mikrofon auf der Tastatur.';
    const code = err && err.message;
    if (code === 'not-allowed') return 'Mikrofon nicht erlaubt. Einstellungen → Apps → Safari → Mikrofon → Erlauben.';
    if (code === 'service-not-allowed') return 'Spracherkennung ist aus. Einstellungen → Siri → „Siri“ bzw. Diktieren unter Allgemein → Tastatur einschalten.';
    if (code === 'audio-capture') return 'Kein Mikrofon gefunden oder es wird gerade von einer anderen App genutzt.';
    if (code === 'timeout') return 'Die Spracherkennung reagiert nicht. Wird die App über https geöffnet? Sonst das Mikrofon auf der Tastatur nutzen.';
    if (code === 'network') return 'Die Spracherkennung braucht gerade Internet.';
    if (code === 'no-speech' || code === 'aborted') return 'Ich habe nichts gehört. Nochmal versuchen?';
    return 'Spracheingabe hat nicht geklappt (' + (code || 'unbekannt') + '). Nutze das Mikrofon auf der Tastatur.';
  }

  // Hört einmal zu und liefert die erkannten Varianten (bis zu 5).
  function listen(lang) {
    return new Promise((resolve, reject) => {
      if (!canRecognize()) return reject(new Error('unsupported'));
      const r = new Recognition();
      r.lang = lang;
      r.interimResults = false;
      r.maxAlternatives = 5;
      r.continuous = false;
      let done = false;
      const timer = setTimeout(() => { try { r.stop(); } catch (e) {} }, 6000);
      // Manche iPads melden gar nichts zurück. Dann nach 9 Sekunden mit Fehler abbrechen statt ewig zu warten.
      const guard = setTimeout(() => { if (!done) { done = true; try { r.abort(); } catch (e) {} reject(new Error('timeout')); } }, 9000);
      const finish = () => { clearTimeout(timer); clearTimeout(guard); };
      r.onresult = ev => {
        if (done) return;
        done = true;
        finish();
        const alts = [];
        for (const res of ev.results) for (const alt of res) alts.push(alt.transcript);
        resolve(alts);
      };
      r.onerror = ev => {
        finish();
        if (['service-not-allowed', 'not-allowed', 'audio-capture'].includes(ev.error)) recognitionBroken = true;
        if (!done) { done = true; reject(new Error(ev.error || 'error')); }
      };
      r.onend = () => { finish(); if (!done) { done = true; resolve([]); } };
      try { r.start(); } catch (e) { done = true; finish(); recognitionBroken = true; reject(e); }
    });
  }

  // --- Aufnahme als Ersatz: selbst aufnehmen und vergleichen ---
  async function record(ms = 3000) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    const chunks = [];
    rec.ondataavailable = e => chunks.push(e.data);
    const stopped = new Promise(res => (rec.onstop = res));
    rec.start();
    await new Promise(res => setTimeout(res, ms));
    rec.stop();
    await stopped;
    stream.getTracks().forEach(t => t.stop());
    return URL.createObjectURL(new Blob(chunks, { type: rec.mimeType }));
  }

  function canRecord() { return !!(navigator.mediaDevices && window.MediaRecorder); }

  return { speak, listen, canRecognize, record, canRecord, explain };
})();
