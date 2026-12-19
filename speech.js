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
    if (code === 'no-speech') return 'Ich habe nichts gehört. Tippe auf 🎤 und sprich direkt danach laut und deutlich.';
    if (code === 'aborted') return 'Die Spracherkennung wurde unterbrochen (aborted). Nochmal versuchen?';
    return 'Spracheingabe hat nicht geklappt (' + (code || 'unbekannt') + '). Nutze das Mikrofon auf der Tastatur.';
  }

  // Safari auf dem iPad hat einen Fehler: Ein zweites Erkennungs-Objekt bekommt oft keinen Ton mehr.
  // Deshalb gibt es nur EIN Objekt, das immer wieder gestartet wird. Läuft es noch, wird es erst
  // sauber beendet. Safari liefert außerdem oft nur Zwischenergebnisse, die werden mitgenommen.
  let rec = null;
  let active = false;
  let handlers = {};
  let currentLog = null;

  function getRec() {
    if (rec) return rec;
    rec = new Recognition();
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.continuous = false;
    const L = msg => currentLog && currentLog(msg);
    ['audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'nomatch'].forEach(t => rec.addEventListener(t, () => L(t)));
    rec.onstart = () => { active = true; L('start'); handlers.start && handlers.start(); };
    rec.onend = () => { active = false; L('end'); handlers.end && handlers.end(); };
    rec.onresult = ev => {
      const l = ev.results[ev.results.length - 1];
      L('result: „' + (l && l[0] ? l[0].transcript : '') + '“' + (l && l.isFinal ? ' (fertig)' : ''));
      handlers.result && handlers.result(ev);
    };
    rec.onerror = ev => { L('error: ' + ev.error); handlers.error && handlers.error(ev); };
    return rec;
  }

  // Wartet, bis eine noch laufende Erkennung wirklich beendet ist (höchstens 1 s).
  function idle() {
    if (!active) return Promise.resolve();
    return new Promise(res => {
      const prev = handlers;
      handlers = { end: () => { prev.end && prev.end(); res(); } };
      try { rec.abort(); } catch (e) {}
      setTimeout(() => { active = false; res(); }, 1000);
    });
  }

  // Hört einmal zu und liefert die erkannten Varianten.
  async function listen(lang, log, ignoreSetting) {
    if (!canRecognize(ignoreSetting)) throw new Error('unsupported');
    if (synth) synth.cancel(); // laufende Sprachausgabe stört das Mikrofon
    const r = getRec();
    currentLog = log || null;
    await idle();
    return new Promise((resolve, reject) => {
      r.lang = lang;
      let done = false;
      let heard = [];
      let lastActivity = Date.now();
      const started = Date.now();
      const settle = (fn, val) => {
        if (done) return;
        done = true;
        clearInterval(tick);
        handlers = {};
        if (active) { try { r.stop(); } catch (e) {} }
        fn(val);
      };
      // Nach 1,5 s Stille seit dem letzten erkannten Wort beenden, spätestens nach 10 s.
      const tick = setInterval(() => {
        const now = Date.now();
        if (heard.length && now - lastActivity > 1500) settle(resolve, heard);
        else if (now - started > 10000) settle(reject, new Error('no-speech'));
      }, 300);
      let sessionStarted = false;
      handlers = {
        start: () => { sessionStarted = true; },
        result: ev => {
          lastActivity = Date.now();
          const alts = [];
          for (let i = ev.resultIndex; i < ev.results.length; i++) {
            for (const alt of ev.results[i]) if (alt.transcript.trim()) alts.push(alt.transcript.trim());
          }
          if (alts.length) heard = alts;
          const last = ev.results[ev.results.length - 1];
          if (last && last.isFinal && heard.length) settle(resolve, heard);
        },
        error: ev => {
          if (['service-not-allowed', 'not-allowed', 'audio-capture'].includes(ev.error)) recognitionBroken = true;
          heard.length ? settle(resolve, heard) : settle(reject, new Error(ev.error || 'error'));
        },
        // Ein "end" von der vorherigen Runde ignorieren
        end: () => { if (!sessionStarted) return; heard.length ? settle(resolve, heard) : settle(reject, new Error('no-speech')); },
      };
      try { r.start(); }
      catch (e) {
        if (log) log('start-Fehler: ' + e.message + ', versuche es mit neuem Objekt');
        // Altes Objekt hängt noch: verwerfen und mit einem neuen nochmal versuchen
        try { r.abort(); } catch (x) {}
        rec = null; active = false;
        try { getRec().lang = lang; rec.start(); }
        catch (e2) { settle(reject, new Error('aborted')); }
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
