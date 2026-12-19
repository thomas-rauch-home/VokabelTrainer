// Aussprache prüfen ohne Safari-Spracherkennung: aufnehmen und mit Whisper auf dem Gerät erkennen.
const Whisper = (() => {
  let worker = null;
  let ready = false;
  let loadPromise = null;
  let progressListeners = new Set();
  const pending = new Map();
  let nextId = 1;

  function supported() {
    return window.isSecureContext && !!window.Worker && !!window.WebAssembly &&
      !!(navigator.mediaDevices && window.MediaRecorder) && !!(window.AudioContext || window.webkitAudioContext);
  }

  function getWorker() {
    if (worker) return worker;
    worker = new Worker('whisper-worker.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') progressListeners.forEach(f => f(data.loaded, data.total));
      if (data.type === 'result' || (data.type === 'error' && data.id)) {
        const p = pending.get(data.id);
        if (!p) return;
        pending.delete(data.id);
        data.type === 'result' ? p.resolve(data.text) : p.reject(new Error(data.message));
      }
    };
    return worker;
  }

  // Lädt das Modell (einmalig ca. 80 MB). onProgress(geladen, gesamt) in Bytes.
  function load(onProgress) {
    if (onProgress) progressListeners.add(onProgress);
    if (ready) return Promise.resolve();
    if (!loadPromise) {
      loadPromise = new Promise((resolve, reject) => {
        const w = getWorker();
        const handler = ({ data }) => {
          if (data.type === 'ready') { ready = true; w.removeEventListener('message', handler); resolve(); }
          if (data.type === 'error' && !data.id) { w.removeEventListener('message', handler); loadPromise = null; reject(new Error(data.message)); }
        };
        w.addEventListener('message', handler);
        w.onerror = e => { loadPromise = null; reject(new Error(e.message || 'Worker-Fehler')); };
        w.postMessage({ type: 'load' });
      });
    }
    return loadPromise.finally(() => onProgress && progressListeners.delete(onProgress));
  }

  // --- Aufnahme ---
  let stream = null;
  async function getStream() {
    if (stream && stream.getAudioTracks().some(t => t.readyState === 'live')) return stream;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
    return stream;
  }

  // Nimmt auf, bis stop() aufgerufen wird oder maxMs vergangen sind. Liefert {stop, done}.
  async function startRecording(maxMs = 4000) {
    const s = await getStream();
    const rec = new MediaRecorder(s);
    const chunks = [];
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise(res => (rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType }))));
    rec.start();
    const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs);
    return {
      stop() { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); },
      done,
    };
  }

  // Blob -> 16 kHz Mono Float32Array, wie Whisper es braucht
  async function toPCM16k(blob) {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const ab = await blob.arrayBuffer();
    const buf = await new Promise((res, rej) => {
      const p = ctx.decodeAudioData(ab, res, rej); // ältere Safaris kennen nur die Callback-Form
      if (p && p.then) p.then(res, rej);
    });
    ctx.close && ctx.close();
    const len = Math.ceil(buf.duration * 16000);
    const off = new OfflineAudioContext(1, Math.max(len, 1), 16000);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0);
  }

  async function transcribe(blob, language) {
    await load();
    const audio = await toPCM16k(blob);
    const id = nextId++;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      getWorker().postMessage({ type: 'transcribe', id, audio, language }, [audio.buffer]);
    });
  }

  return { supported, load, startRecording, transcribe, get ready() { return ready; } };
})();
