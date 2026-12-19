// Spracherkennung mit Whisper direkt auf dem Gerät (läuft in einem eigenen Thread).
// Bibliothek: Transformers.js. Das Modell wird beim ersten Mal geladen (ca. 80 MB) und
// danach im Browser-Speicher gehalten, es funktioniert dann auch offline.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

const MODEL = 'onnx-community/whisper-base';
env.allowLocalModels = false;
env.useBrowserCache = true;

let asrPromise = null;

function load() {
  if (!asrPromise) {
    asrPromise = (async () => {
      const files = {};
      const progress_callback = p => {
        if (p.status === 'progress' && p.total) {
          files[p.file] = [p.loaded, p.total];
          let loaded = 0, total = 0;
          for (const [l, t] of Object.values(files)) { loaded += l; total += t; }
          self.postMessage({ type: 'progress', loaded, total });
        }
      };
      let device = 'wasm';
      try { if (self.navigator.gpu && await self.navigator.gpu.requestAdapter()) device = 'webgpu'; } catch (e) {}
      const opts = { progress_callback, device, dtype: device === 'webgpu' ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8' };
      try {
        return await pipeline('automatic-speech-recognition', MODEL, opts);
      } catch (e) {
        if (device === 'webgpu') return pipeline('automatic-speech-recognition', MODEL, { progress_callback, device: 'wasm', dtype: 'q8' });
        throw e;
      }
    })();
    asrPromise.catch(() => { asrPromise = null; });
  }
  return asrPromise;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      await load();
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'transcribe') {
      const asr = await load();
      const out = await asr(data.audio, { language: data.language, task: 'transcribe' });
      self.postMessage({ type: 'result', id: data.id, text: (out.text || '').trim() });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: data.id, message: String(e && e.message || e) });
  }
};
