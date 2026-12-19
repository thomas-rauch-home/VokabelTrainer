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

  // Die Safari-Spracherkennung ist auf manchen iPads unzuverlässig (hört nur beim ersten Mal zu).
  // Deshalb ist sie standardmäßig aus und wird in den Einstellungen eingeschaltet.
  const enabled = () => !!(Store.data.settings && Store.data.settings.useWebSpeech);
  function canRecognize(ignoreSetting) {
    return !!Recognition && !recognitionBroken && window.isSecureContext && (ignoreSetting || enabled());
  }

  // Verständliche Erklärung, warum die Spracherkennung nicht geht.
  function explain(err) {
    if (!window.isSecureContext) return 'Spracheingabe geht nur über https (z. B. GitHub Pages), nicht über http://…';
    if (!Recognition) return 'Dieser Browser hat keine Spracherkennung. Nutze das Mikrofon auf der Tastatur.';
    const code = err && err.message;
    if (!err && !enabled()) return 'Safari-Spracherkennung ist in den Einstellungen aus. Nutze das 🎤 auf der Tastatur.';
    if (code === 'not-allowed') return 'Mikrofon nicht erlaubt. Einstellungen → Apps → Safari → Mikrofon → Erlauben.';
    if (code === 'service-not-allowed') return 'Spracherkennung ist aus. Einstellungen → Siri → „Siri“ bzw. Diktieren unter Allgemein → Tastatur einschalten.';
    if (code === 'audio-capture') return 'Kein Mikrofon gefunden oder es wird gerade von einer anderen App genutzt.';
    if (code === 'timeout') return 'Die Spracherkennung reagiert nicht. Wird die App über https geöffnet? Sonst das Mikrofon auf der Tastatur nutzen.';
    if (code === 'network') return 'Die Spracherkennung braucht gerade Internet.';
    if (code === 'no-speech') return 'Ich habe nichts gehört. Sprich direkt nach dem Vorlesen laut und deutlich.';
    if (code === 'aborted') return 'Die Spracherkennung wurde unterbrochen (aborted). Nochmal versuchen?';
    return 'Spracheingabe hat nicht geklappt (' + (code || 'unbekannt') + '). Nutze das Mikrofon auf der Tastatur.';
  }

  // Safari ab iOS 27 hat einen Fehler (WebKit-Bug 321436): Nach der ersten Runde bekommt die
  // Spracherkennung zwar das Mikrofon ("audiostart"), hört aber nie Sprache. Was laut Berichten hilft:
  //  1. vorher etwas per Sprachausgabe vorlesen ("Cue"),
  //  2. ca. 400 ms nach dem Ende der Sprachausgabe einen NEUEN Erkenner starten,
  //  3. den Erkenner nie per stop()/abort() abbrechen, sondern von selbst enden lassen.
  // Quelle: https://github.com/wujiajun/vocabflow/pull/113
  let running = null; // Promise, das erfüllt wird, wenn der letzte Erkenner von selbst beendet ist

  function speakAndWait(text, lang, log) {
    return new Promise(res => {
      if (!synth || !text) return res();
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang;
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = 0.95;
      let finished = false;
      const fin = why => { if (finished) return; finished = true; log && log('Vorlesen fertig (' + why + ')'); res(); };
      u.onend = () => fin('end');
      u.onerror = () => fin('error');
      // Falls das iPad das Ende nicht meldet
      setTimeout(() => fin('Zeit'), 1500 + text.length * 150);
      synth.speak(u);
    });
  }

  // Hört einmal zu und liefert die erkannten Varianten.
  // cue: {text, lang} wird vorher vorgelesen (z. B. das deutsche Wort, das sie übersetzen soll).
  async function listen(lang, log, ignoreSetting, cue) {
    if (!canRecognize(ignoreSetting)) throw new Error('unsupported');
    const L = msg => log && log(msg);
    if (running) { L('warte, bis die letzte Runde zu Ende ist …'); await running; }
    await speakAndWait(cue ? cue.text : 'Jetzt sprechen', cue ? cue.lang : 'de-DE', log);
    await new Promise(r => setTimeout(r, 400));

    return new Promise((resolve, reject) => {
      const r = new Recognition();
      r.lang = lang;
      r.interimResults = true;
      r.maxAlternatives = 5;
      r.continuous = false;
      let done = false;
      let heard = [];
      let endRunning;
      running = new Promise(res => (endRunning = res));
      const settle = (fn, val) => { if (done) return; done = true; fn(val); };

      ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'nomatch']
        .forEach(t => r.addEventListener(t, () => L(t)));
      r.onresult = ev => {
        const alts = [];
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          for (const alt of ev.results[i]) if (alt.transcript.trim()) alts.push(alt.transcript.trim());
        }
        if (alts.length) heard = alts;
        const last = ev.results[ev.results.length - 1];
        L('result: „' + (heard[0] || '') + '“' + (last && last.isFinal ? ' (fertig)' : ''));
        // Fertiges Ergebnis sofort melden, den Erkenner aber von selbst enden lassen
        if (last && last.isFinal && heard.length) settle(resolve, heard);
      };
      r.onerror = ev => {
        L('error: ' + ev.error);
        if (['service-not-allowed', 'not-allowed', 'audio-capture'].includes(ev.error)) recognitionBroken = true;
        heard.length ? settle(resolve, heard) : settle(reject, new Error(ev.error || 'error'));
      };
      r.onend = () => {
        L('end');
        clearTimeout(lastResort);
        running = null;
        endRunning();
        heard.length ? settle(resolve, heard) : settle(reject, new Error('no-speech'));
      };
      // Nur als letzter Ausweg nach 20 s abbrechen
      const lastResort = setTimeout(() => {
        L('keine Rückmeldung nach 20 s, breche ab');
        try { r.abort(); } catch (e) {}
        running = null;
        endRunning();
        heard.length ? settle(resolve, heard) : settle(reject, new Error('timeout'));
      }, 20000);
      try { r.start(); }
      catch (e) {
        L('start-Fehler: ' + e.message);
        clearTimeout(lastResort);
        running = null;
        endRunning();
        settle(reject, new Error('aborted'));
      }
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
