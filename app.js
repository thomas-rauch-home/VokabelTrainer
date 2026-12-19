// VokabelTrainer: Oberfläche und Ablauf.
(() => {
  const $ = sel => document.querySelector(sel);
  const view = $('#view');
  const D = () => Store.data;

  // ---------- Hilfsfunktionen ----------
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function h(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content;
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), Math.max(2200, msg.length * 60));
  }

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const dayKey = (d = new Date()) => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const langOf = subject => CONFIG.languages[subject.lang];
  const subjectById = id => D().subjects.find(s => s.id === id);
  const wordsOf = (subjectId, lessonId) => D().words.filter(w => w.subjectId === subjectId && (!lessonId || w.lessonId === lessonId));

  // Antworten vergleichen. Liefert 'right', 'almost' (nur Akzente/Großschreibung falsch) oder 'wrong'.
  const stripAccents = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const normCase = s => String(s)
    .replace(/[’`´]/g, "'")
    .replace(/\(.*?\)/g, ' ')
    .replace(/[.,!?;:"«»]/g, ' ')
    .replace(/\s+/g, ' ').trim();
  const norm = s => normCase(s).toLowerCase();
  const variants = (answer, f = norm) => String(answer).split(/[,;/]/).map(f).filter(Boolean).concat(f(answer));
  const PREFIX = /^(to|the|a|an|le|la|les|l'|un|une|des|der|die|das|ein|eine) ?/i;
  const optionalPrefix = s => s.replace(PREFIX, '');

  // Antworten vergleichen. Liefert
  //  'right'  – richtig
  //  'almost' – nur Akzente falsch (zählt als richtig, mit Hinweis)
  //  'case'   – nur Groß-/Kleinschreibung falsch (zählt als falsch, mit Hinweis)
  //  'wrong'  – falsch
  // caseSensitive: beim Eintippen wird auf Groß-/Kleinschreibung geachtet, bei Spracherkennung nicht.
  function compare(input, answer, caseSensitive = false) {
    if (!norm(input)) return 'wrong';
    const match = f => {
      const i = f(input), vs = variants(answer, f);
      return vs.includes(i) || vs.some(v => optionalPrefix(v) === optionalPrefix(i));
    };
    const loose = s => stripAccents(optionalPrefix(norm(s)));
    if (match(caseSensitive ? normCase : norm)) return 'right';
    if (caseSensitive && match(norm)) return 'case';
    if (variants(answer).some(v => loose(v) === loose(input))) {
      if (caseSensitive && !variants(answer, normCase).some(v => stripAccents(optionalPrefix(v)) === stripAccents(optionalPrefix(normCase(input))))) return 'case';
      return 'almost';
    }
    return 'wrong';
  }

  // ---------- Statistik und Motivation ----------
  function rollDay() {
    const s = D().stats;
    const today = dayKey();
    if (s.today.date !== today) s.today = { date: today, correct: 0 };
    return s;
  }

  function countPractice(correct) {
    const s = rollDay();
    const today = dayKey();
    if (s.lastDay !== today) {
      const y = new Date(); y.setDate(y.getDate() - 1);
      s.streak = s.lastDay === dayKey(y) ? s.streak + 1 : 1;
      s.lastDay = today;
      if (s.streak > 1) toast(`🔥 ${s.streak} Tage am Stück!`);
    }
    if (correct) {
      s.stars++;
      const before = s.today.correct;
      s.today.correct++;
      if (before < s.dailyGoal && s.today.correct >= s.dailyGoal) {
        setTimeout(() => { confetti(); toast('🎉 Tagesziel geschafft!'); }, 300);
      }
    }
    updateTopbar();
  }

  function updateTopbar() {
    const s = rollDay();
    const y = new Date(); y.setDate(y.getDate() - 1);
    const streakAlive = s.lastDay === dayKey() || s.lastDay === dayKey(y);
    $('#stars').textContent = s.stars;
    $('#streak').textContent = streakAlive ? s.streak : 0;
  }

  function confetti() {
    const c = $('#confetti');
    const ctx = c.getContext('2d');
    c.width = innerWidth; c.height = innerHeight;
    const colors = ['#4f6df5', '#ff6b6b', '#ffd93d', '#6bcb77', '#c77dff'];
    const parts = Array.from({ length: 140 }, () => ({
      x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5,
      vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4,
      r: 4 + Math.random() * 6, a: Math.random() * Math.PI, color: colors[Math.floor(Math.random() * colors.length)],
    }));
    const end = performance.now() + 2500;
    c.style.display = 'block';
    (function frame(t) {
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.a += 0.1;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
        ctx.fillStyle = p.color; ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6);
        ctx.restore();
      });
      if (t < end) requestAnimationFrame(frame);
      else { ctx.clearRect(0, 0, c.width, c.height); c.style.display = 'none'; }
    })(performance.now());
  }

  // ---------- Navigation ----------
  function go(hash) { location.hash = hash; }

  function setHeader(title, backTo) {
    $('#title').textContent = title;
    const b = $('#back');
    b.hidden = !backTo;
    b.onclick = () => go(backTo);
  }

  function route() {
    Speech.stopAll?.();
    const [, page, a, b] = location.hash.split('/');
    view.innerHTML = '';
    window.scrollTo(0, 0);
    if (page === 'subject' && subjectById(a)) return renderSubject(a, b);
    if (page === 'practice' && subjectById(a)) return renderPracticeSetup(a, b);
    if (page === 'settings') return renderSettings();
    renderHome();
  }

  // ---------- Startseite ----------
  function renderHome() {
    setHeader('VokabelTrainer');
    const s = rollDay();
    const pct = Math.min(100, Math.round(100 * s.today.correct / s.dailyGoal));
    const subjects = D().subjects;

    view.append(h(`
      <section class="card goal">
        <div class="goal-text">Tagesziel: <b>${s.today.correct}</b> von ${s.dailyGoal} richtigen Antworten</div>
        <div class="bar"><div style="width:${pct}%"></div></div>
      </section>
      <section class="subjects">
        ${subjects.map(sub => {
          const ws = wordsOf(sub.id);
          const due = ws.filter(w => Scheduler.isDue(w)).length;
          return `
          <div class="card subject">
            <div class="subject-head"><span class="flag">${langOf(sub).flag}</span><h2>${esc(sub.name)}</h2></div>
            <p class="muted">${ws.length} Vokabeln · ${due} fällig</p>
            <div class="row">
              <button class="btn primary" data-practice="${sub.id}" ${ws.length ? '' : 'disabled'}>Üben</button>
              <button class="btn" data-open="${sub.id}">Vokabeln</button>
            </div>
          </div>`;
        }).join('')}
        <div class="card subject add">
          <h2>Neues Fach</h2>
          <div class="row">
            ${Object.entries(CONFIG.languages).map(([k, l]) =>
              `<button class="btn" data-add-lang="${k}">${l.flag} ${l.name}</button>`).join('')}
          </div>
        </div>
      </section>
      <p class="center"><button class="btn link" id="to-settings">⚙️ Einstellungen und Sicherung</button></p>
    `));

    view.querySelectorAll('[data-practice]').forEach(b => b.onclick = () => go('#/practice/' + b.dataset.practice));
    view.querySelectorAll('[data-open]').forEach(b => b.onclick = () => go('#/subject/' + b.dataset.open));
    view.querySelectorAll('[data-add-lang]').forEach(b => b.onclick = () => {
      const lang = b.dataset.addLang;
      const name = prompt('Name des Fachs:', CONFIG.languages[lang].name);
      if (!name) return;
      const sub = { id: Store.uid(), name: name.trim(), lang, lessons: [] };
      D().subjects.push(sub);
      Store.save();
      go('#/subject/' + sub.id);
    });
    $('#to-settings').onclick = () => go('#/settings');
  }

  // ---------- Fach: Lektionen und Vokabeln ----------
  function renderSubject(subjectId, lessonId) {
    const sub = subjectById(subjectId);
    const lang = langOf(sub);
    if (!lessonId && sub.lessons.length) lessonId = sub.lessons[sub.lessons.length - 1].id;
    const lesson = sub.lessons.find(l => l.id === lessonId);
    setHeader(`${lang.flag} ${sub.name}`, '#/');

    const words = lesson ? wordsOf(sub.id, lesson.id) : [];
    view.append(h(`
      <section class="tabs">
        ${sub.lessons.map(l => `<button class="tab ${l.id === lessonId ? 'active' : ''}" data-lesson="${l.id}">${esc(l.name)}</button>`).join('')}
        <button class="tab add" id="add-lesson">+ Lektion</button>
      </section>
      ${!lesson ? `<section class="card"><p>Lege zuerst eine Lektion an, z. B. „Unit 1“.</p></section>` : `
      <section class="card">
        <h2>Neue Vokabel</h2>
        <form id="add-word" autocomplete="off">
          <label>${lang.name}
            <div class="input-row">
              <input name="foreign" lang="${sub.lang}" autocapitalize="off" spellcheck="false" placeholder="z. B. ${sub.lang === 'fr' ? 'la maison' : 'house'}">
              <button type="button" class="btn small" data-dictate="foreign" title="Einsprechen">🎤</button>
              <button type="button" class="btn small" data-translate="foreign" title="Übersetzung suchen">🔎</button>
            </div>
          </label>
          <label>Deutsch
            <div class="input-row">
              <input name="de" lang="de" autocapitalize="off" placeholder="z. B. das Haus">
              <button type="button" class="btn small" data-dictate="de" title="Einsprechen">🎤</button>
              <button type="button" class="btn small" data-translate="de" title="Übersetzung suchen">🔎</button>
            </div>
          </label>
          <div id="suggestions" class="chips"></div>
          <button class="btn primary" type="submit">Speichern</button>
        </form>
        <details class="bulk">
          <summary>Mehrere Vokabeln auf einmal einfügen</summary>
          <p class="muted">Eine Vokabel pro Zeile, ${lang.name} und Deutsch getrennt durch Tab, „;“ oder „=“. So kann man auch Listen aus Excel einfügen. Fehlt die deutsche Seite, wird die Übersetzung im Netz gesucht.</p>
          <div class="row wrap">
            <button type="button" class="btn" id="paste">📋 Kopierten Text einfügen</button>
            <label class="btn">📷 Foto einer Seite<input type="file" id="photo" accept="image/*" hidden></label>
            <span class="muted" id="ocr-status"></span>
          </div>
          <p class="muted small">Am schnellsten: In der Fotos-App auf das Text-Symbol tippen, Text markieren, „Kopieren“, dann hier „Kopierten Text einfügen“. Oder ins Textfeld tippen und „Text scannen“ wählen.</p>
          <textarea id="bulk-text" rows="6" placeholder="${sub.lang === 'fr' ? 'le chien = der Hund' : 'dog = der Hund'}"></textarea>
          <button class="btn" id="bulk-add">Einfügen</button>
        </details>
      </section>
      <section class="card">
        <div class="row between">
          <h2>${esc(lesson.name)} <span class="muted">(${words.length})</span></h2>
          <div class="row">
            <button class="btn primary" id="practice-lesson" ${words.length ? '' : 'disabled'}>Diese Lektion üben</button>
            <button class="btn small" id="export-lesson" title="Vokabeln exportieren">📤</button>
            <label class="btn small" title="Vokabeln aus Datei importieren">📥<input type="file" id="import-lesson" accept=".csv,.txt,.tsv,text/csv,text/plain" hidden></label>
            <button class="btn small" id="rename-lesson" title="Umbenennen">✏️</button>
            <button class="btn small danger" id="delete-lesson" title="Lektion löschen">🗑</button>
          </div>
        </div>
        <ul class="wordlist">
          ${words.slice().reverse().map(w => `
            <li>
              <button class="icon-btn" data-speak="${w.id}" aria-label="Vorlesen">🔊</button>
              <span class="foreign">${esc(w.foreign)}</span>
              <span class="de">${esc(w.de)}</span>
              <span class="level" title="Karteikasten-Fach">${'●'.repeat(w.box || 0)}${'○'.repeat(CONFIG.intervals.length - 1 - (w.box || 0))}</span>
              <button class="icon-btn" data-edit="${w.id}" aria-label="Bearbeiten">✏️</button>
              <button class="icon-btn" data-del="${w.id}" aria-label="Löschen">✕</button>
            </li>`).join('')}
        </ul>
      </section>`}
    `));

    view.querySelectorAll('[data-lesson]').forEach(b => b.onclick = () => go(`#/subject/${sub.id}/${b.dataset.lesson}`));
    $('#add-lesson').onclick = () => {
      const name = prompt('Name der Lektion:', `Unit ${sub.lessons.length + 1}`);
      if (!name) return;
      const l = { id: Store.uid(), name: name.trim() };
      sub.lessons.push(l);
      Store.save();
      go(`#/subject/${sub.id}/${l.id}`);
    };
    if (!lesson) return;

    const form = $('#add-word');
    const sugBox = $('#suggestions');
    form.foreign.focus();

    // Vokabel einsprechen statt tippen. Danach wird automatisch die Übersetzung gesucht.
    view.querySelectorAll('[data-dictate]').forEach(b => b.onclick = async () => {
      const field = b.dataset.dictate;
      if (!Speech.canRecognize()) {
        form[field].focus();
        toast(field === 'de'
          ? 'Jetzt auf 🎤 der Tastatur tippen und sprechen.'
          : `Jetzt auf 🎤 der Tastatur tippen und sprechen. Vorher mit 🌐 die ${lang.name === 'Englisch' ? 'englische' : 'französische'} Tastatur wählen, sonst versteht das iPad Deutsch.`);
        return;
      }
      b.classList.add('listening');
      const oldPh = form[field].placeholder;
      form[field].placeholder = '🎤 Ich höre zu … jetzt sprechen';
      try {
        const heard = await Speech.listen(field === 'de' ? 'de-DE' : lang.speech, null, false, { text: 'Bitte sprechen', lang: 'de-DE' });
        if (heard.length) {
          form[field].value = heard[0];
          view.querySelector(`[data-translate="${field}"]`).click();
        } else toast('Ich habe nichts verstanden.');
      } catch (e) {
        toast(Speech.explain(e));
        form[field].focus();
      } finally { b.classList.remove('listening'); form[field].placeholder = oldPh; }
    });

    view.querySelectorAll('[data-translate]').forEach(b => b.onclick = async () => {
      const fromField = b.dataset.translate;
      const toField = fromField === 'de' ? 'foreign' : 'de';
      const text = form[fromField].value;
      if (!text.trim()) { toast('Bitte zuerst ein Wort eingeben.'); return; }
      sugBox.innerHTML = '<span class="muted">Suche Übersetzungen …</span>';
      try {
        const [from, to] = fromField === 'de' ? ['de', sub.lang] : [sub.lang, 'de'];
        const list = await Translate.suggest(text, from, to);
        sugBox.innerHTML = list.length
          ? '<span class="muted">Vorschläge:</span>' + list.map(t => `<button type="button" class="chip">${esc(t)}</button>`).join('')
          : '<span class="muted">Keine Vorschläge gefunden. Bitte selbst eintragen.</span>';
        sugBox.querySelectorAll('.chip').forEach(c => c.onclick = () => {
          form[toField].value = c.textContent;
          sugBox.querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === c));
        });
      } catch (e) {
        sugBox.innerHTML = '<span class="muted">Keine Verbindung zum Übersetzungsdienst. Bitte selbst eintragen.</span>';
      }
    });

    // Nach dem Eintippen oder Diktieren automatisch Vorschläge für das andere Feld suchen
    ['foreign', 'de'].forEach(field => form[field].addEventListener('change', () => {
      const other = field === 'de' ? 'foreign' : 'de';
      if (form[field].value.trim() && !form[other].value.trim()) view.querySelector(`[data-translate="${field}"]`).click();
    }));

    form.onsubmit = ev => {
      ev.preventDefault();
      const foreign = form.foreign.value.trim();
      const de = form.de.value.trim();
      if (!foreign || !de) { toast('Bitte beide Felder ausfüllen.'); return; }
      addWord(sub, lesson, foreign, de);
      Store.save();
      toast('Gespeichert ✔');
      renderAgain();
    };

    // Texterkennung schon vorladen, sobald der Bereich geöffnet wird
    view.querySelector('.bulk').addEventListener('toggle', e => { if (e.target.open) OCR.warmUp(sub.lang); });

    const bulkBox = $('#bulk-text');
    const appendPairs = text => {
      const pairs = OCR.toPairs(text);
      if (!pairs) { toast('Kein Text gefunden.'); return; }
      bulkBox.value = (bulkBox.value.trim() ? bulkBox.value.trim() + '\n' : '') + pairs;
      const n = pairs.split('\n').length;
      $('#ocr-status').textContent = `${n} Zeilen übernommen. Bitte kurz prüfen, dann „Einfügen“.`;
    };
    $('#paste').onclick = async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) { toast('Die Zwischenablage ist leer.'); return; }
        appendPairs(text);
      } catch (e) {
        toast('Bitte ins Textfeld tippen und „Einsetzen“ wählen.');
        bulkBox.focus();
      }
    };
    // Auch normales Einsetzen ins Textfeld wird gleich in Paare aufgeteilt
    bulkBox.addEventListener('paste', e => {
      const text = e.clipboardData && e.clipboardData.getData('text/plain');
      if (!text || !text.includes('\n')) return;
      e.preventDefault();
      appendPairs(text);
    });

    $('#photo').onchange = async e => {
      const file = e.target.files[0];
      if (!file) return;
      const status = $('#ocr-status');
      status.textContent = 'Bereite Texterkennung vor … (beim ersten Mal dauert das etwas länger)';
      try {
        const text = await OCR.recognize(file, sub.lang, p => { status.textContent = `Erkenne Text … ${Math.round(p * 100)} %`; });
        const pairs = OCR.toPairs(text);
        const box = $('#bulk-text');
        box.value = (box.value.trim() ? box.value.trim() + '\n' : '') + pairs;
        status.textContent = pairs ? 'Fertig. Bitte kurz prüfen und korrigieren, dann „Einfügen“.' : 'Kein Text erkannt. Versuch ein schärferes Foto.';
      } catch (err) {
        status.textContent = err.message || 'Texterkennung fehlgeschlagen.';
      }
      e.target.value = '';
    };

    $('#bulk-add').onclick = async () => {
      const btn = $('#bulk-add');
      const lines = $('#bulk-text').value.split('\n').map(l => l.trim()).filter(Boolean);
      let n = 0, missing = 0;
      btn.disabled = true;
      for (const line of lines) {
        const parts = line.split(/\t|;|=/).map(p => p.trim()).filter(Boolean);
        if (parts.length >= 2) { addWord(sub, lesson, parts[0], parts.slice(1).join(', ')); n++; continue; }
        if (parts.length === 1) {
          btn.textContent = `Suche Übersetzung für „${parts[0]}“ …`;
          try {
            const [t] = await Translate.suggest(parts[0], sub.lang, 'de');
            if (t) { addWord(sub, lesson, parts[0], t); n++; } else missing++;
          } catch (err) { missing++; }
        }
      }
      Store.save();
      toast(`${n} Vokabeln eingefügt` + (missing ? `, ${missing} ohne Übersetzung übersprungen` : ''));
      renderAgain();
    };

    view.querySelectorAll('[data-speak]').forEach(b => b.onclick = () => {
      const w = D().words.find(x => x.id === b.dataset.speak);
      Speech.speak(w.foreign, lang.speech);
    });
    view.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const w = D().words.find(x => x.id === b.dataset.del);
      if (!confirm(`„${w.foreign}“ löschen?`)) return;
      D().words = D().words.filter(x => x !== w);
      Store.save();
      renderAgain();
    });
    view.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => {
      const w = D().words.find(x => x.id === b.dataset.edit);
      const foreign = prompt(lang.name + ':', w.foreign);
      if (foreign === null) return;
      const de = prompt('Deutsch:', w.de);
      if (de === null) return;
      w.foreign = foreign.trim() || w.foreign;
      w.de = de.trim() || w.de;
      Store.save();
      renderAgain();
    });
    $('#export-lesson').onclick = () => exportWords(sub, lesson, words);
    $('#import-lesson').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      const n = importWords(sub, lesson, await f.text());
      Store.save();
      toast(`${n} Vokabeln importiert`);
      renderAgain();
    };
    $('#practice-lesson').onclick = () => go(`#/practice/${sub.id}/${lesson.id}`);
    $('#rename-lesson').onclick = () => {
      const name = prompt('Neuer Name:', lesson.name);
      if (!name) return;
      lesson.name = name.trim();
      Store.save();
      renderAgain();
    };
    $('#delete-lesson').onclick = () => {
      if (!confirm(`Lektion „${lesson.name}“ mit ${words.length} Vokabeln löschen?`)) return;
      sub.lessons = sub.lessons.filter(l => l !== lesson);
      D().words = D().words.filter(w => w.lessonId !== lesson.id);
      Store.save();
      go('#/subject/' + sub.id);
    };

    function renderAgain() { view.innerHTML = ''; renderSubject(sub.id, lesson.id); }
  }

  // ---------- Vokabellisten als CSV (für Excel, Numbers, zum Weitergeben) ----------
  const csvCell = v => /[";\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v);

  function parseCSV(text) {
    text = text.replace(/^\uFEFF/, '');
    const firstLine = text.split('\n')[0];
    const sep = firstLine.includes('\t') ? '\t' : firstLine.includes(';') ? ';' : ',';
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    row.push(cell); rows.push(row);
    return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
  }

  async function shareOrDownload(content, name, type) {
    const file = new File([content], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
  }

  function exportWords(sub, lesson, words) {
    const lang = langOf(sub);
    const lines = [[lang.name, 'Deutsch'].join(';')]
      .concat(words.map(w => [w.foreign, w.de].map(csvCell).join(';')));
    const safe = s => s.replace(/[^\wäöüÄÖÜß-]+/g, '_');
    shareOrDownload('\uFEFF' + lines.join('\r\n'), `${safe(sub.name)}-${safe(lesson.name)}.csv`, 'text/csv');
  }

  // Importiert Zeilen "fremd;deutsch". Eine Kopfzeile wird erkannt und übersprungen, Doppelte werden ausgelassen.
  function importWords(sub, lesson, text) {
    const existing = new Set(wordsOf(sub.id, lesson.id).map(w => norm(w.foreign)));
    const header = new Set(['deutsch', 'german', 'allemand', CONFIG.languages[sub.lang].name.toLowerCase(), 'englisch', 'französisch', 'english', 'français', 'francais']);
    let n = 0;
    parseCSV(text).forEach(([foreign, de], i) => {
      if (!foreign || !de) return;
      if (i === 0 && header.has(foreign.toLowerCase()) && header.has(de.toLowerCase())) return;
      if (existing.has(norm(foreign))) return;
      existing.add(norm(foreign));
      addWord(sub, lesson, foreign, de);
      n++;
    });
    return n;
  }

  function addWord(sub, lesson, foreign, de) {
    D().words.push({
      id: Store.uid(), subjectId: sub.id, lessonId: lesson.id,
      foreign, de, created: Date.now(), lastAsked: null, asked: 0, history: [], box: 0,
    });
  }

  // ---------- Üben ----------
  const MODES = {
    card: { label: '🃏 Karteikarten', desc: 'Lösung eintippen oder sagen' },
    type: { label: '⌨️ Eintippen', desc: 'Lösung nur schreiben' },
    choice: { label: '🔘 Auswahl', desc: 'Aus 4 Antworten wählen' },
    speak: { label: '🎤 Aussprechen', desc: 'Aussprache üben' },
    mix: { label: '🎲 Gemischt', desc: 'Alles durcheinander' },
  };
  const DIRS = { toForeign: 'Deutsch → Fremdsprache', toGerman: 'Fremdsprache → Deutsch', both: 'Beide Richtungen' };
  const lastChoice = { mode: 'mix', dir: 'both' };

  function renderPracticeSetup(subjectId, lessonId) {
    const sub = subjectById(subjectId);
    const lesson = sub.lessons.find(l => l.id === lessonId);
    setHeader(`${langOf(sub).flag} ${lesson ? lesson.name : sub.name} üben`, lesson ? `#/subject/${sub.id}/${lesson.id}` : '#/');
    const pool = wordsOf(sub.id, lesson && lesson.id);

    view.append(h(`
      <section class="card">
        <h2>Wie möchtest du üben?</h2>
        <div class="grid modes">
          ${Object.entries(MODES).map(([k, m]) => `
            <button class="mode ${k === lastChoice.mode ? 'active' : ''}" data-mode="${k}">
              <b>${m.label}</b><span>${m.desc}</span>
            </button>`).join('')}
        </div>
        <h2>Richtung</h2>
        <div class="row wrap">
          ${Object.entries(DIRS).map(([k, l]) => `<button class="tab ${k === lastChoice.dir ? 'active' : ''}" data-dir="${k}">${l}</button>`).join('')}
        </div>
        <p class="muted">${pool.length} Vokabeln, davon ${pool.filter(w => Scheduler.isDue(w)).length} fällig. Eine Runde hat bis zu ${CONFIG.roundSize} Vokabeln, die wichtigsten zuerst.</p>
        <button class="btn primary big" id="start" ${pool.length ? '' : 'disabled'}>Los geht's!</button>
      </section>
    `));
    view.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
      lastChoice.mode = b.dataset.mode;
      view.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === b));
    });
    view.querySelectorAll('[data-dir]').forEach(b => b.onclick = () => {
      lastChoice.dir = b.dataset.dir;
      view.querySelectorAll('[data-dir]').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#start').onclick = () => startRound(sub, pool, lastChoice.mode, lastChoice.dir, lesson);
  }

  function startRound(sub, pool, mode, dir, lesson) {
    if ((mode === 'speak' || mode === 'mix') && Whisper.supported() && !D().settings.useWebSpeech) Whisper.load().catch(() => {});
    const lang = langOf(sub);
    const round = Scheduler.pickRound(pool);
    const results = [];
    let idx = 0;
    const backTo = lesson ? `#/practice/${sub.id}/${lesson.id}` : `#/practice/${sub.id}`;

    next();

    function next() {
      if (idx >= round.length) return finish();
      const word = round[idx];
      let m = mode === 'mix' ? shuffle(['card', 'type', 'type', 'choice', ...((Whisper.supported() || Speech.canRecognize()) ? ['speak'] : [])])[0] : mode;
      if (m === 'choice' && pool.length < 4) m = 'type';
      let d = dir === 'both' ? (Math.random() < 0.5 ? 'toForeign' : 'toGerman') : dir;
      if (m === 'speak') d = 'toForeign';
      const prompt = d === 'toForeign' ? word.de : word.foreign;
      const answer = d === 'toForeign' ? word.foreign : word.de;
      const answerLang = d === 'toForeign' ? sub.lang : 'de';

      view.innerHTML = '';
      setHeader(`${lang.flag} ${idx + 1} / ${round.length}`, backTo);
      view.append(h(`
        <section class="card quiz">
          <div class="progress"><div style="width:${100 * idx / round.length}%"></div></div>
          <p class="muted">${d === 'toForeign' ? `Wie heißt das auf ${lang.name}?` : 'Was heißt das auf Deutsch?'}</p>
          <div class="prompt">
            <span>${esc(prompt)}</span>
            ${d === 'toGerman' ? '<button class="icon-btn big" id="say-prompt" aria-label="Vorlesen">🔊</button>' : ''}
          </div>
          <div id="answer-area"></div>
          <div id="feedback"></div>
        </section>
      `));
      if (d === 'toGerman') {
        $('#say-prompt').onclick = () => Speech.speak(word.foreign, lang.speech);
        if (D().settings.autoSpeak) Speech.speak(word.foreign, lang.speech);
      }
      const area = $('#answer-area');

      const done = (correct, note) => {
        Scheduler.record(word, correct);
        countPractice(correct);
        Store.save();
        results.push({ word, correct });
        showFeedback(correct, note);
      };

      function showFeedback(correct, note) {
        area.querySelectorAll('button, input').forEach(el => el.disabled = true);
        $('#feedback').append(h(`
          <div class="feedback ${correct ? 'ok' : 'bad'}">
            <div class="verdict">${correct ? '✅ Richtig! ⭐' : '❌ Leider falsch'}</div>
            ${note ? `<div>${note}</div>` : ''}
            <div class="solution">
              <span>${esc(word.foreign)}</span>
              <button class="icon-btn" id="say-solution" aria-label="Vorlesen">🔊</button>
              <span class="muted">= ${esc(word.de)}</span>
            </div>
            <button class="btn primary big" id="next">Weiter</button>
          </div>`));
        $('#say-solution').onclick = () => Speech.speak(word.foreign, lang.speech);
        if (D().settings.autoSpeak && d === 'toForeign') Speech.speak(word.foreign, lang.speech);
        $('#next').onclick = () => { idx++; next(); };
        $('#next').focus();
      }

      // Karteikarte und Eintippen: Die Lösung muss eingegeben werden, bei Karteikarten auch gesprochen.
      // Nur eine richtige Eingabe bzw. Aussprache zählt als gewusst.
      if (m === 'card' || m === 'type') {
        const canSpeak = m === 'card' && Whisper.supported();
        area.append(h(`
          <form id="type-form" class="input-row" autocomplete="off">
            <input id="type-input" lang="${answerLang}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${canSpeak ? 'Eintippen oder 🎤 sagen' : 'Deine Antwort'}">
            ${canSpeak ? '<button type="button" class="btn small" id="say-answer" title="Antwort sagen">🎤</button>' : ''}
            <button class="btn primary" type="submit">Prüfen</button>
          </form>
          ${answerLang === 'fr' ? `<div class="accents">${['é', 'è', 'ê', 'à', 'â', 'ç', 'ô', 'î', 'û', 'ù', 'ë', 'ï', 'œ'].map(c => `<button type="button" class="chip">${c}</button>`).join('')}</div>` : ''}
          <p class="muted center" id="card-status"></p>
          ${m === 'card' ? '<p class="center"><button type="button" class="btn link" id="dont-know">Weiß ich nicht – Karte umdrehen</button></p>' : ''}
        `));
        const input = $('#type-input');
        const status = $('#card-status');
        input.focus();
        area.querySelectorAll('.accents .chip').forEach(c => c.onclick = () => {
          const pos = input.selectionStart ?? input.value.length;
          input.value = input.value.slice(0, pos) + c.textContent + input.value.slice(pos);
          input.focus();
          input.setSelectionRange(pos + 1, pos + 1);
        });
        $('#type-form').onsubmit = ev => {
          ev.preventDefault();
          if (!input.value.trim()) return;
          const r = compare(input.value, answer, true);
          if (r === 'almost') done(true, 'Fast perfekt! Achte auf die Akzente.');
          else if (r === 'case') done(false, `Fast! Achte auf die Groß- und Kleinschreibung. Deine Antwort: „${esc(input.value)}“`);
          else done(r === 'right', r === 'right' ? '' : `Deine Antwort: „${esc(input.value)}“`);
        };
        if (m === 'card') $('#dont-know').onclick = () => done(false);
        if (canSpeak) {
          Whisper.load().catch(() => {});
          const micBtn = $('#say-answer');
          let recording = null, tries = 0;
          micBtn.onclick = async () => {
            if (recording) { recording.stop(); return; }
            try {
              if (window.speechSynthesis) speechSynthesis.cancel();
              recording = await Whisper.startRecording(4000);
            } catch (e) { toast('Kein Zugriff aufs Mikrofon.'); return; }
            micBtn.classList.add('listening');
            micBtn.textContent = '⏹';
            status.textContent = Whisper.ready ? 'Sprich jetzt … (⏹ zum Beenden)' : 'Sprich jetzt … Die Spracherkennung wird beim ersten Mal geladen (ca. 80 MB).';
            const blob = await recording.done;
            recording = null;
            micBtn.classList.remove('listening');
            micBtn.textContent = '⏳';
            micBtn.disabled = true;
            status.textContent = 'Ich höre es mir an …';
            try {
              const text = await Whisper.transcribe(blob, answerLang === 'de' ? 'german' : lang.whisper);
              tries++;
              if (text && compare(text, answer) !== 'wrong') return done(true, `Ich habe „${esc(text)}“ verstanden. Super!`);
              if (tries < 3) {
                status.textContent = text ? `Ich habe „${text}“ verstanden. Nochmal sagen oder eintippen! (${tries}/3)` : `Nichts verstanden. Nochmal! (${tries}/3)`;
                micBtn.textContent = '🎤';
                micBtn.disabled = false;
                return;
              }
              done(false, text ? `Ich habe „${esc(text)}“ verstanden.` : '');
            } catch (e) {
              status.textContent = 'Spracherkennung nicht verfügbar. Bitte eintippen.';
              micBtn.remove();
            }
          };
        }
      }

      if (m === 'choice') {
        const others = shuffle(pool.filter(w => w !== word)).slice(0, 3)
          .map(w => d === 'toForeign' ? w.foreign : w.de);
        const options = shuffle([answer, ...others]);
        area.append(h(`<div class="grid choices">${options.map((o, i) => `<button class="btn big choice" data-i="${i}">${esc(o)}</button>`).join('')}</div>`));
        area.querySelectorAll('.choice').forEach(b => b.onclick = () => {
          const ok = options[b.dataset.i] === answer;
          b.classList.add(ok ? 'ok' : 'bad');
          if (!ok) area.querySelectorAll('.choice').forEach(x => { if (options[x.dataset.i] === answer) x.classList.add('ok'); });
          done(ok);
        });
      }

      if (m === 'speak') renderSpeak(area, word, lang, done);
    }

    function finish() {
      const right = results.filter(r => r.correct).length;
      const pct = results.length ? Math.round(100 * right / results.length) : 0;
      const wrong = results.filter(r => !r.correct).map(r => r.word);
      view.innerHTML = '';
      setHeader('Runde geschafft!', backTo);
      const msg = pct === 100 ? 'Perfekt! Alles richtig! 🏆' : pct >= 80 ? 'Super gemacht! 🌟' : pct >= 50 ? 'Gut! Weiter so! 💪' : 'Dranbleiben, das wird! 🍀';
      view.append(h(`
        <section class="card center">
          <div class="result-big">${right} / ${results.length}</div>
          <h2>${msg}</h2>
          <p>Du hast ${right} ⭐ gesammelt.</p>
          ${wrong.length ? `<div class="left"><h3>Diese üben wir bald nochmal:</h3><ul class="wordlist">${wrong.map(w => `<li><span class="foreign">${esc(w.foreign)}</span><span class="de">${esc(w.de)}</span></li>`).join('')}</ul></div>` : ''}
          <div class="row center">
            <button class="btn" id="home">Zur Übersicht</button>
            <button class="btn primary big" id="again">Noch eine Runde</button>
          </div>
        </section>`));
      if (pct >= 80) confetti();
      $('#home').onclick = () => go('#/');
      $('#again').onclick = () => startRound(sub, pool, mode, dir, lesson);
    }
  }

  // Aussprache: automatische Prüfung, wenn das iPad zuhören kann, sonst Aufnahme und Vergleich.
  function renderSpeak(area, word, lang, done) {
    const tryRecognition = () => {
      area.innerHTML = '';
      area.append(h(`
        <div class="center">
          <button class="btn primary big mic" id="mic">🎤 Antippen und sprechen</button>
          <p class="muted" id="mic-status"></p>
          <button class="btn link" id="hear">Erst anhören 🔊</button>
          <button class="btn link" id="kbd-instead">Tastatur-Mikrofon nutzen</button>
          <button class="btn link" id="skip">Weiß ich nicht</button>
        </div>`));
      $('#hear').onclick = () => Speech.speak(word.foreign, lang.speech);
      $('#skip').onclick = () => done(false);
      $('#kbd-instead').onclick = () => dictation();
      let attempts = 0;
      $('#mic').onclick = async () => {
        const status = $('#mic-status');
        status.textContent = `Ich lese das Wort vor. Danach sag es auf ${lang.name}.`;
        $('#mic').classList.add('listening');
        $('#mic').disabled = true;
        try {
          const heard = await Speech.listen(lang.speech, msg => { if (msg === 'audiostart') status.textContent = '🎤 Jetzt sprechen!'; }, true, { text: word.de, lang: 'de-DE' });
          $('#mic').classList.remove('listening');
          $('#mic').disabled = false;
          attempts++;
          const ok = heard.some(t => compare(t, word.foreign) !== 'wrong');
          if (ok) return done(true, `Ich habe „${esc(heard[0])}“ verstanden. Toll ausgesprochen!`);
          if (attempts < 3) {
            status.textContent = heard.length
              ? `Ich habe „${heard[0]}“ verstanden. Versuch es nochmal! (${attempts}/3)`
              : `Ich habe nichts verstanden. Versuch es nochmal! (${attempts}/3)`;
            return;
          }
          done(false, heard.length ? `Ich habe „${esc(heard[0])}“ verstanden.` : '');
        } catch (e) {
          $('#mic').classList.remove('listening');
          $('#mic').disabled = false;
          if (!Speech.canRecognize()) { toast(Speech.explain(e)); return Whisper.supported() ? whisperMode() : dictation(); }
          status.textContent = Speech.explain(e);
        }
      };
    };

    const fallback = () => {
      area.innerHTML = '';
      if (!Speech.canRecord()) {
        area.append(h(`
          <div class="center">
            <p>Sprich das Wort laut aus und hör dir dann die richtige Aussprache an.</p>
            <button class="btn big" id="hear">🔊 Richtige Aussprache</button>
            <div class="row center">
              <button class="btn big bad" id="no">Klang anders</button>
              <button class="btn big ok" id="yes">Klang gleich</button>
            </div>
          </div>`));
      } else {
        area.append(h(`
          <div class="center">
            <button class="btn primary big mic" id="rec">⏺ Aufnehmen (3 Sekunden)</button>
            <div id="compare" hidden>
              <p>Vergleiche deine Aufnahme mit der richtigen Aussprache:</p>
              <div class="row center">
                <button class="btn big" id="mine">▶️ Meine Aufnahme</button>
                <button class="btn big" id="hear">🔊 Richtig</button>
              </div>
              <div class="row center">
                <button class="btn big bad" id="no">Klang anders</button>
                <button class="btn big ok" id="yes">Klang gleich</button>
              </div>
            </div>
          </div>`));
        let audio;
        $('#rec').onclick = async () => {
          $('#rec').classList.add('listening');
          $('#rec').textContent = '⏺ Ich nehme auf …';
          try {
            const url = await Speech.record(3000);
            audio = new Audio(url);
            $('#rec').classList.remove('listening');
            $('#rec').textContent = '⏺ Nochmal aufnehmen';
            $('#compare').hidden = false;
            audio.onended = () => Speech.speak(word.foreign, lang.speech);
            audio.play();
          } catch (e) {
            toast('Kein Zugriff aufs Mikrofon.');
            $('#rec').classList.remove('listening');
          }
        };
        $('#mine').onclick = () => audio && audio.play();
      }
      $('#hear').onclick = () => Speech.speak(word.foreign, lang.speech);
      $('#yes').onclick = () => done(true);
      $('#no').onclick = () => done(false);
    };

    // Standard: Diktieren über das Mikrofon der iPad-Tastatur, danach wird der Text verglichen.
    const dictation = () => {
      area.innerHTML = '';
      area.append(h(`
        <div class="center">
          <p>Tippe ins Feld, dann auf <b>🎤</b> der Tastatur, und sprich das Wort auf ${lang.name}.<br>
          <span class="muted small">Vorher einmal mit 🌐 die ${lang.name === 'Englisch' ? 'englische' : 'französische'} Tastatur wählen.</span></p>
          <form id="dict-form" class="input-row" autocomplete="off">
            <input id="dict-input" lang="${lang.speech}" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="🎤 hier hinein sprechen">
            <button class="btn primary" type="submit">Prüfen</button>
          </form>
          <p class="muted" id="dict-status"></p>
          <button class="btn link" id="hear">Erst anhören 🔊</button>
          <button class="btn link" id="rec-instead">Lieber aufnehmen und vergleichen</button>
          <button class="btn link" id="skip">Weiß ich nicht</button>
        </div>`));
      const input = $('#dict-input');
      input.focus();
      $('#hear').onclick = () => Speech.speak(word.foreign, lang.speech);
      $('#skip').onclick = () => done(false);
      $('#rec-instead').onclick = fallback;
      let attempts = 0;
      $('#dict-form').onsubmit = ev => {
        ev.preventDefault();
        const said = input.value.trim();
        if (!said) return;
        attempts++;
        if (compare(said, word.foreign) !== 'wrong') return done(true, `Das iPad hat „${esc(said)}“ verstanden. Toll ausgesprochen!`);
        if (attempts < 3) {
          $('#dict-status').textContent = `Verstanden wurde „${said}“. Versuch es nochmal! (${attempts}/3)`;
          input.value = '';
          input.focus();
          return;
        }
        done(false, `Verstanden wurde „${esc(said)}“.`);
      };
    };

    // Standard: aufnehmen und mit Whisper direkt auf dem iPad erkennen
    const whisperMode = () => {
      area.innerHTML = '';
      area.append(h(`
        <div class="center">
          <button class="btn primary big mic" id="wrec">🎤 Antippen und sprechen</button>
          <p class="muted" id="w-status">${Whisper.ready ? '' : 'Beim ersten Mal wird die Spracherkennung geladen (ca. 80 MB).'}</p>
          <button class="btn link" id="hear">Erst anhören 🔊</button>
          <button class="btn link" id="kbd-instead">Tastatur-Mikrofon nutzen</button>
          <button class="btn link" id="skip">Weiß ich nicht</button>
        </div>`));
      const btn = $('#wrec'), status = $('#w-status');
      $('#hear').onclick = () => Speech.speak(word.foreign, lang.speech);
      $('#skip').onclick = () => done(false);
      $('#kbd-instead').onclick = () => dictation();
      const showLoad = (l, t) => { if (t && !Whisper.ready) status.textContent = `Lade Spracherkennung … ${Math.round(100 * l / t)} %`; };
      Whisper.load(showLoad).catch(() => {});
      let attempts = 0, recording = null;
      btn.onclick = async () => {
        if (recording) { recording.stop(); return; }
        try {
          if (window.speechSynthesis) speechSynthesis.cancel();
          recording = await Whisper.startRecording(4000);
        } catch (e) {
          toast('Kein Zugriff aufs Mikrofon. Einstellungen → Apps → Safari → Mikrofon.');
          return dictation();
        }
        btn.classList.add('listening');
        btn.textContent = '⏹ Fertig (antippen)';
        status.textContent = `Sag das Wort auf ${lang.name} …`;
        const blob = await recording.done;
        recording = null;
        btn.classList.remove('listening');
        btn.disabled = true;
        btn.textContent = '⏳ Ich höre es mir an …';
        try {
          const text = await Whisper.transcribe(blob, lang.whisper);
          attempts++;
          const ok = text && compare(text, word.foreign) !== 'wrong';
          if (ok) return done(true, `Ich habe „${esc(text)}“ verstanden. Toll ausgesprochen!`);
          btn.disabled = false;
          btn.textContent = '🎤 Nochmal versuchen';
          if (attempts < 3) {
            status.textContent = text ? `Ich habe „${text}“ verstanden. Versuch es nochmal! (${attempts}/3)` : `Ich habe nichts verstanden. Nochmal! (${attempts}/3)`;
            return;
          }
          done(false, text ? `Ich habe „${esc(text)}“ verstanden.` : '');
        } catch (e) {
          btn.disabled = false;
          btn.textContent = '🎤 Nochmal versuchen';
          status.textContent = 'Die Spracherkennung konnte nicht geladen werden (Internet nötig beim ersten Mal). ' + (e.message || '');
        }
      };
    };

    if (D().settings.useWebSpeech && Speech.canRecognize()) tryRecognition();
    else if (Whisper.supported()) whisperMode();
    else dictation();
  }

  // ---------- Einstellungen ----------
  function renderSettings() {
    setHeader('Einstellungen', '#/');
    const s = D().stats;
    view.append(h(`
      <section class="card">
        <h2>Üben</h2>
        <label>Tagesziel (richtige Antworten pro Tag)
          <input type="number" id="goal" min="5" max="200" step="5" value="${s.dailyGoal}">
        </label>
        <label class="check"><input type="checkbox" id="auto-speak" ${D().settings.autoSpeak ? 'checked' : ''}> Vokabeln automatisch vorlesen</label>
        <p>Aussprache-Prüfung: Die App nimmt auf und erkennt die Sprache mit Whisper direkt auf dem iPad. Das Modell wird einmalig geladen (ca. 80 MB) und funktioniert danach offline.</p>
        <button class="btn" id="load-whisper">${Whisper.ready ? '✅ Spracherkennung geladen' : '⬇️ Spracherkennung jetzt laden'}</button>
        <p class="muted" id="load-whisper-status"></p>
        <label class="check"><input type="checkbox" id="use-webspeech" ${D().settings.useWebSpeech ? 'checked' : ''}> Stattdessen Safari-Spracherkennung nutzen (experimentell)</label>
        <p class="muted small">Die Safari-Spracherkennung hört auf manchen iPads nur beim ersten Mal zu (Fehler in iOS). Vokabeln anlegen geht immer über das 🎤 der iPad-Tastatur.</p>
        <button class="btn" id="test-mic">🎤 Spracheingabe testen</button>
        <p class="muted" id="test-mic-result"></p>
      </section>
      <section class="card">
        <h2>Sicherung</h2>
        <p class="muted">Alle Vokabeln und der Lernfortschritt liegen nur auf diesem iPad. Mach ab und zu eine Sicherung, z. B. in die Dateien-App oder iCloud.</p>
        <div class="row wrap">
          <button class="btn" id="export">📤 Sicherung speichern</button>
          <label class="btn">📥 Sicherung laden<input type="file" id="import" accept="application/json,.json" hidden></label>
        </div>
      </section>
      <p class="center muted small">Version ${CONFIG.version}</p>
      <section class="card">
        <h2>Fächer</h2>
        <ul class="wordlist">
          ${D().subjects.map(sub => `<li><span>${langOf(sub).flag} ${esc(sub.name)}</span><span class="muted">${wordsOf(sub.id).length} Vokabeln</span><button class="icon-btn" data-del-sub="${sub.id}" aria-label="Fach löschen">🗑</button></li>`).join('')}
        </ul>
      </section>
    `));
    $('#test-mic').onclick = async () => {
      const out = $('#test-mic-result');
      if (!Speech.canRecognize(true)) { out.textContent = Speech.explain(new Error('unsupported')); return; }
      const t0 = Date.now();
      const lines = ['Sag etwas auf Deutsch …'];
      const show = () => { out.innerHTML = lines.map(esc).join('<br>'); };
      const log = msg => { lines.push(((Date.now() - t0) / 1000).toFixed(1) + ' s: ' + msg); show(); };
      log('Modus: ' + (navigator.standalone || matchMedia('(display-mode: standalone)').matches ? 'Home-Bildschirm-App' : 'Safari-Tab'));
      try {
        const heard = await Speech.listen('de-DE', log, true, { text: 'Sag etwas', lang: 'de-DE' });
        lines.push(`Verstanden: „${heard[0]}“ ✅`);
      } catch (e) { lines.push('❌ ' + Speech.explain(e)); }
      show();
    };
    $('#load-whisper').onclick = async () => {
      const st = $('#load-whisper-status');
      if (!Whisper.supported()) { st.textContent = 'Auf diesem Gerät nicht möglich (https und Mikrofon nötig).'; return; }
      st.textContent = 'Lade …';
      try {
        await Whisper.load((l, t) => { st.textContent = `Lade … ${Math.round(100 * l / t)} % (${Math.round(l / 1e6)} von ${Math.round(t / 1e6)} MB)`; });
        st.textContent = 'Fertig. Die Aussprache-Prüfung ist bereit ✅';
        $('#load-whisper').textContent = '✅ Spracherkennung geladen';
      } catch (e) { st.textContent = 'Laden fehlgeschlagen: ' + e.message; }
    };
    $('#use-webspeech').onchange = e => { D().settings.useWebSpeech = e.target.checked; Store.save(); };
    $('#goal').onchange = e => { s.dailyGoal = Math.max(1, parseInt(e.target.value, 10) || CONFIG.dailyGoalDefault); Store.save(); toast('Gespeichert'); };
    $('#auto-speak').onchange = e => { D().settings.autoSpeak = e.target.checked; Store.save(); };
    $('#export').onclick = async () => {
      shareOrDownload(Store.exportJSON(), `vokabeln-${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
    };
    $('#import').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (!confirm('Die Sicherung ersetzt alle aktuellen Vokabeln und den Fortschritt. Fortfahren?')) return;
      try { Store.importJSON(await f.text()); toast('Sicherung geladen'); updateTopbar(); route(); }
      catch (err) { alert(err.message); }
    };
    view.querySelectorAll('[data-del-sub]').forEach(b => b.onclick = () => {
      const sub = subjectById(b.dataset.delSub);
      if (!confirm(`Fach „${sub.name}“ mit allen Vokabeln löschen?`)) return;
      D().subjects = D().subjects.filter(x => x !== sub);
      D().words = D().words.filter(w => w.subjectId !== sub.id);
      Store.save();
      route();
    });
  }

  // ---------- Start ----------
  window.addEventListener('hashchange', route);
  updateTopbar();
  route();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker:', e));
  }

  // Für Tests
  window.__vt = { compare, parseCSV, importWords, exportWords };
})();
