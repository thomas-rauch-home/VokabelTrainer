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
    if (code === 'no-speech') return 'Ich habe nichts gehört. Tippe auf 🎤 und sprich direkt danach laut und deutlich.';
    if (code === 'aborted') return 'Die Spracherkennung wurde unterbrochen (aborted). Nochmal versuchen?';
    return 'Spracheingabe hat nicht geklappt (' + (code || 'unbekannt') + '). Nutze das Mikrofon auf der Tastatur.';
  }

  // Hört einmal zu und liefert die erkannten Varianten.
  // Safari auf dem iPad liefert oft keine "fertigen" Ergebnisse. Deshalb werden auch Zwischenergebnisse
  // gesammelt und am Ende das letzte davon genommen.
  function listen(lang, log) {
    return new Promise((resolve, reject) => {
      if (!canRecognize()) return reject(new Error('unsupported'));
      if (synth) synth.cancel(); // laufende Sprachausgabe stört das Mikrofon
      const r = new Recognition();
      r.lang = lang;
      r.interimResults = true;
      r.maxAlternatives = 5;
      r.continuous = false;
      let done = false;
      let heard = [];
      let lastActivity = Date.now();
      const settle = (fn, val) => { if (done) return; done = true; clearInterval(tick); fn(val); };
      // Nach 1,5 s Stille seit dem letzten erkannten Wort beenden, spätestens nach 10 s.
      const started = Date.now();
      const tick = setInterval(() => {
        const now = Date.now();
        if ((heard.length && now - lastActivity > 1500) || now - started > 10000) {
          try { r.stop(); } catch (e) {}
          // Falls danach nichts mehr kommt
          setTimeout(() => heard.length ? settle(resolve, heard) : settle(reject, new Error(now - started > 10000 ? 'timeout' : 'no-speech')), 1200);
        }
      }, 300);
      r.onresult = ev => {
        lastActivity = Date.now();
        const alts = [];
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          for (const alt of ev.results[i]) if (alt.transcript.trim()) alts.push(alt.transcript.trim());
        }
        if (alts.length) heard = alts;
        const last = ev.results[ev.results.length - 1];
        if (last && last.isFinal && heard.length) { try { r.stop(); } catch (e) {} settle(resolve, heard); }
      };
      r.onerror = ev => {
        if (['service-not-allowed', 'not-allowed', 'audio-capture'].includes(ev.error)) recognitionBroken = true;
        if (heard.length) settle(resolve, heard);
        else settle(reject, new Error(ev.error || 'error'));
      };
      r.onend = () => { heard.length ? settle(resolve, heard) : settle(reject, new Error('no-speech')); };
      if (log) ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'end', 'nomatch']
        .forEach(t => r.addEventListener(t, () => log(t)));
      if (log) {
        r.addEventListener('result', ev => { const l = ev.results[ev.results.length - 1]; log('result: „' + (l && l[0] ? l[0].transcript : '') + '“' + (l && l.isFinal ? ' (fertig)' : '')); });
        r.addEventListener('error', ev => log('error: ' + ev.error + (ev.message ? ' – ' + ev.message : '')));
      }
      try { r.start(); } catch (e) { if (log) log('start-Fehler: ' + e.message); recognitionBroken = true; settle(reject, e); }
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
