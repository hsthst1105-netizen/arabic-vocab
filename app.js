(() => {
  'use strict';

  const KEY = 'arabic-vocab:v1';
  const SORT_KEY = 'arabic-vocab:sort';
  const $ = (s) => document.querySelector(s);

  // ── 저장 ─────────────────────────────────
  const SEEDED_KEY = 'arabic-vocab:seeded';   // 이미 넣은 엑셀 단어 번호들
  const hadData = !!localStorage.getItem(KEY);
  let words = load();
  let sort = localStorage.getItem(SORT_KEY) || 'no';

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function seed() {
    const t = Date.now();
    return (window.SEED_WORDS || []).map((w, i) => clean({ ...w, id: uid() + i, added: t - (1000 - i) }));
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr.map(clean).filter(Boolean);
      }
    } catch (e) { /* 손상된 저장값이면 처음 단어장으로 */ }
    return seed();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(words)); }
    catch (e) { toast('저장 공간이 부족합니다. 백업 파일을 저장해 두세요.'); }
  }
  function clean(w) {
    if (!w || !String(w.word || '').trim()) return null;
    const no = parseInt(w.no, 10);
    return {
      id: String(w.id || uid()),
      no: Number.isFinite(no) && no > 0 ? no : null,
      word: String(w.word).trim(),
      meaning: String(w.meaning ?? '').trim(),
      pron: String(w.pron ?? '').trim(),
      note: String(w.note ?? '').trim(),
      added: Number(w.added) || Date.now(),
    };
  }
  if (!hadData) save();

  // words.js 에 새로 생긴 엑셀 단어를 이미 쓰던 폰에도 넣어 줌.
  // 한 번 넣은 번호는 기록해 두므로, 사용자가 지운 단어는 다시 생기지 않음.
  function mergeSeed() {
    const seeds = window.SEED_WORDS || [];
    let done;
    try { done = JSON.parse(localStorage.getItem(SEEDED_KEY) || 'null'); } catch (e) { done = null; }
    if (!Array.isArray(done)) {
      // 기록이 없으면: 새 설치는 전부 이미 들어갔고, 예전 설치는 처음 36개까지 들어가 있음
      done = seeds.filter((s) => !hadData || s.no <= 36).map((s) => s.no);
    }
    const doneSet = new Set(done);
    const have = new Set(words.map((w) => norm(w.word)));
    const usedNo = new Set(words.map((w) => w.no));
    const fresh = [];
    for (const s of seeds) {
      if (doneSet.has(s.no)) continue;
      doneSet.add(s.no);
      if (have.has(norm(s.word))) continue;
      const w = clean({ ...s, id: uid(), added: Date.now() + fresh.length });
      if (!w) continue;
      have.add(norm(w.word));
      fresh.push(w);
    }
    // 엑셀 번호를 그대로 쓰고, 이미 다른 단어가 쓰는 번호만 맨 뒤로
    const clash = fresh.filter((w) => usedNo.has(w.no));
    fresh.forEach((w) => { if (!clash.includes(w)) usedNo.add(w.no); });
    let next = Math.max(0, ...usedNo) + 1;
    clash.forEach((w) => { w.no = next++; });
    words.push(...fresh);
    const added = fresh.length;
    try { localStorage.setItem(SEEDED_KEY, JSON.stringify([...doneSet])); } catch (e) {}
    // 44번에 잘못 붙였던 메모를 지우고 엑셀 표기(هَل)로 맞춤 (사용자가 고치지 않은 경우만)
    let fixed = false;
    for (const w of words) {
      if (w.note === '질문을 시작하는 말 (엑셀에는 43번과 같은 جِدّاً로 적혀 있었음)') {
        w.note = '';
        if (w.word === 'هَلْ') w.word = 'هَل';
        fixed = true;
      }
    }
    if (added || fixed) save();
    if (added) setTimeout(() => toast(`새 단어 ${added}개가 추가됐어요`), 400);
  }

  // ── 검색용 정규화 ─────────────────────────
  // 하라캇(모음 부호)·타트윌을 빼고, 알리프/야/타 마르부타 변형을 하나로 묶어
  // "كبير" 로 검색해도 "كَبير" 가 나오게 함.
  const HARAKAT = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
  function normAr(s) {
    return s.replace(HARAKAT, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي');
  }
  function norm(s) { return normAr(String(s).toLowerCase()).replace(/\s+/g, ' ').trim(); }
  function bare(s) { return s.replace(HARAKAT, ''); }

  // ── 정렬 ─────────────────────────────────
  const arColl = new Intl.Collator('ar');
  const koColl = new Intl.Collator('ko', { sensitivity: 'base' });
  function sorted(list) {
    const a = list.slice();
    const byNo = (x, y) => (x.no ?? 1e9) - (y.no ?? 1e9) || x.added - y.added;
    if (sort === 'ar') a.sort((x, y) => arColl.compare(normAr(x.word), normAr(y.word)));
    else if (sort === 'en') a.sort((x, y) => koColl.compare(x.meaning, y.meaning));
    else if (sort === 'new') a.sort((x, y) => y.added - x.added);
    else a.sort(byNo);
    return a;
  }

  // ── 목록 그리기 ───────────────────────────
  const list = $('#list'), empty = $('#empty'), q = $('#q');

  function esc(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function hl(text, needle) {
    if (!needle) return esc(text);
    const i = text.toLowerCase().indexOf(needle);
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + needle.length)) + '</mark>' + esc(text.slice(i + needle.length));
  }

  function match(w, nq, raw) {
    if (!nq) return 0;
    if (/^\d+$/.test(raw) && w.no === +raw) return 1;
    const nw = norm(w.word);
    if (nw === nq) return 2;
    if (nw.startsWith(nq)) return 3;
    const m = norm(w.meaning);
    if (m.split(/[,;/]\s*/).some((p) => p === nq || p.startsWith(nq))) return 4;
    if (nw.includes(nq)) return 5;
    if (m.includes(nq)) return 6;
    if (norm(w.pron).includes(nq)) return 7;
    if (norm(w.note).includes(nq)) return 8;
    return -1;
  }

  function render() {
    const raw = q.value.trim();
    const nq = norm(raw);
    $('#clearQ').hidden = !raw;
    let shown;
    if (nq) {
      shown = words.map((w) => [w, match(w, nq, raw)]).filter(([, s]) => s > 0);
      const base = sorted(shown.map(([w]) => w));
      const rank = new Map(shown.map(([w, s]) => [w.id, s]));
      shown = base.sort((a, b) => rank.get(a.id) - rank.get(b.id));
    } else {
      shown = sorted(words);
    }

    $('#count').textContent = nq ? `${shown.length} / ${words.length}` : `${words.length}개`;
    const lower = raw.toLowerCase();
    list.innerHTML = shown.map((w) => {
      const sub = [w.pron, w.note].filter(Boolean).join(' · ');
      return `<li class="item"><button class="row" data-id="${esc(w.id)}">
        <span class="no">${w.no ?? ''}</span>
        <span class="m"><span class="meaning">${hl(w.meaning || '(뜻 없음)', lower)}</span>${sub ? `<span class="sub">${hl(sub, lower)}</span>` : ''}</span>
        <span class="w" lang="ar">${esc(w.word)}</span>
      </button>${SPEAK ? `<button class="say" data-say="${esc(w.id)}" aria-label="${esc(w.meaning || '단어')} 발음 듣기">${SPK_ICON}</button>` : ''}</li>`;
    }).join('');

    empty.hidden = shown.length > 0;
    if (!shown.length) {
      empty.innerHTML = nq
        ? `"${esc(raw)}" 검색 결과가 없습니다.<br><button class="btn primary" id="addFromSearch">이 단어 추가하기</button>`
        : '단어가 없습니다. 아래 + 버튼으로 추가하세요.';
      const b = $('#addFromSearch');
      if (b) b.onclick = () => openEditor(null, raw);
    }
  }

  // ── 검색 ─────────────────────────────────
  q.addEventListener('input', render);
  $('#clearQ').onclick = () => { q.value = ''; render(); q.focus(); };

  // ── 다이얼로그 공통 ───────────────────────
  document.querySelectorAll('dialog').forEach((d) => {
    d.addEventListener('click', (e) => {
      if (e.target === d || e.target.closest('[data-close]')) d.close();
    });
  });

  // ── 상세 ─────────────────────────────────
  const detail = $('#detail');
  let current = null;
  list.addEventListener('click', (e) => {
    const say = e.target.closest('.say');
    if (say) {
      const w = words.find((x) => x.id === say.dataset.say);
      if (w) speak(w.word, say);
      return;
    }
    const row = e.target.closest('.row');
    if (!row) return;
    const w = words.find((x) => x.id === row.dataset.id);
    if (w) openDetail(w);
  });
  function openDetail(w) {
    current = w;
    $('#dNo').textContent = w.no ? `No. ${w.no}` : '';
    $('#dWord').textContent = w.word;
    $('#dPron').textContent = w.pron ? `[${w.pron}]` : '';
    $('#dMeaning').textContent = w.meaning || '(뜻 없음)';
    $('#dNote').textContent = w.note;
    detail.showModal();
  }
  $('#speakBtn').onclick = (e) => current && speak(current.word, e.currentTarget);
  $('#editBtn').onclick = () => { detail.close(); openEditor(current); };
  $('#delBtn').onclick = () => {
    if (!current) return;
    const w = current, idx = words.indexOf(w);
    if (idx < 0) return;
    words.splice(idx, 1);
    save(); render(); detail.close();
    toast(`"${w.meaning || bare(w.word)}" 삭제됨`, '되돌리기', () => {
      words.splice(Math.min(idx, words.length), 0, w); save(); render();
    });
  };

  // ── 추가 / 수정 ───────────────────────────
  const editor = $('#editor'), form = $('#form');
  let editing = null;
  function nextNo() { return words.reduce((m, w) => Math.max(m, w.no || 0), 0) + 1; }

  function openEditor(w, prefill) {
    editing = w || null;
    form.reset();
    $('#formTitle').textContent = w ? '단어 수정' : '단어 추가';
    $('#dup').hidden = true;
    if (w) {
      form.word.value = w.word;
      form.meaning.value = w.meaning;
      form.pron.value = w.pron;
      form.note.value = w.note;
      form.no.value = w.no ?? '';
    } else if (prefill) {
      // 검색어가 아랍 문자면 아랍어 칸에, 아니면 뜻 칸에
      if (/[؀-ۿ]/.test(prefill)) form.word.value = prefill; else form.meaning.value = prefill;
    }
    form.no.placeholder = String(nextNo());
    editor.showModal();
    (prefill && !/[؀-ۿ]/.test(prefill) ? form.word : (w ? form.meaning : form.word)).focus();
    checkDup();
  }
  function checkDup() {
    const v = norm(form.word.value);
    const d = v && words.find((x) => x !== editing && norm(x.word) === v);
    const el = $('#dup');
    el.hidden = !d;
    if (d) el.textContent = `이미 있는 단어입니다: ${d.no ? 'No.' + d.no + ' ' : ''}${d.word} — ${d.meaning}`;
  }
  form.word.addEventListener('input', checkDup);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const data = clean({
      id: editing?.id,
      added: editing?.added,
      word: form.word.value,
      meaning: form.meaning.value,
      pron: form.pron.value,
      note: form.note.value,
      no: form.no.value || (editing ? editing.no : nextNo()),
    });
    if (!data) return;
    if (editing) Object.assign(editing, data);
    else words.push(data);
    save();
    editor.close();
    render();
    toast(editing ? '수정했습니다' : `추가했습니다 (No. ${data.no})`);
    editing = null;
  });
  $('#addBtn').onclick = () => openEditor(null, q.value.trim());

  // ── 발음 (기기 음성 합성) ──────────────────
  // 폰에 깔린 음성 엔진의 아랍어 목소리로 읽음. 없으면 설치 방법을 안내.
  const SPEAK = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
  const SPK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
  let slow = localStorage.getItem('arabic-vocab:slow') === '1';
  let arVoice = null;
  function isArVoice(v) { return /^ar([-_]|$)|^arb?$/i.test(v.lang) || /arabic|العربية|아랍/i.test(v.name); }
  function pickVoice() {
    const vs = SPEAK ? speechSynthesis.getVoices() : [];
    const ar = vs.filter(isArVoice);
    // 네트워크 음성(구글)이 대체로 더 자연스러움
    arVoice = ar.find((v) => !v.localService) || ar.find((v) => /sa|eg/i.test(v.lang)) || ar[0] || null;
    return vs.length;
  }
  function voicesReady() {
    return new Promise((res) => {
      if (pickVoice()) return res();
      let done = false;
      const fin = () => { if (!done) { done = true; pickVoice(); res(); } };
      speechSynthesis.addEventListener('voiceschanged', fin, { once: true });
      setTimeout(fin, 1200);
    });
  }
  if (SPEAK) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }

  let speakingEl = null;
  function mark(el, on) {
    if (speakingEl && speakingEl !== el) speakingEl.classList.remove('speaking');
    speakingEl = on ? el : null;
    if (el) el.classList.toggle('speaking', on);
  }
  let lastErr = '';
  let player = null;
  // 폰에 아랍어 목소리가 없을 때: 구글 번역의 아랍어 음성을 받아서 재생 (인터넷 필요)
  function onlineUrl(text) {
    return 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=ar&q=' + encodeURIComponent(text);
  }
  function playOnline(text, el) {
    try { if (player) { player.pause(); player.onended = player.onerror = null; } } catch (e) {}
    try { speechSynthesis.cancel(); } catch (e) {}
    const a = new Audio(onlineUrl(text));
    player = a;
    a.playbackRate = slow ? 0.7 : 1;
    if ('preservesPitch' in a) a.preservesPitch = true;
    a.onplaying = () => { lastErr = ''; mark(el, true); };
    a.onended = () => mark(el, false);
    a.onerror = () => {
      mark(el, false);
      lastErr = navigator.onLine ? 'online-audio-failed' : 'offline';
      toast(navigator.onLine ? '발음을 받아 오지 못했어요' : '인터넷에 연결되어 있어야 발음을 들을 수 있어요', '점검', openDiag);
    };
    a.play().catch((e) => {
      if (e && e.name === 'NotAllowedError') return;
      // onerror 가 따로 처리
    });
  }
  async function speak(text, el, opts = {}) {
    if (!opts.lang) {
      if (SPEAK) await voicesReady();
      if (!arVoice) return playOnline(text, el);   // 기기 아랍어 목소리가 없으면 인터넷 음성
    }
    if (!SPEAK) return openVoiceHelp(true);
    try { speechSynthesis.cancel(); } catch (e) {}
    try { if (player) player.pause(); } catch (e) {}
    const u = new SpeechSynthesisUtterance(text);
    if (opts.voice) u.voice = opts.voice; else if (arVoice && !opts.lang) u.voice = arVoice;
    u.lang = opts.lang || (arVoice && arVoice.lang) || 'ar-SA';
    u.rate = slow ? 0.55 : 0.85;
    let started = false, failed = false;
    u.onstart = () => { started = true; lastErr = ''; mark(el, true); };
    u.onend = () => mark(el, false);
    u.onerror = (e) => {
      mark(el, false);
      lastErr = (e && e.error) || 'error';
      if (lastErr === 'interrupted' || lastErr === 'canceled') return;
      failed = true;
      if (!opts.lang) playOnline(text, el);        // 기기 음성이 실패하면 인터넷 음성으로
      else toast('발음을 재생하지 못했어요 (' + lastErr + ')', '점검', openDiag);
    };
    setTimeout(() => {
      if (!started && !failed && !lastErr) {
        lastErr = 'no-start'; mark(el, false);
        try { speechSynthesis.cancel(); } catch (e) {}
        if (!opts.lang) playOnline(text, el); else toast('소리가 나지 않았나요?', '점검', openDiag);
      }
    }, 2500);
    setTimeout(() => { try { speechSynthesis.resume(); speechSynthesis.speak(u); } catch (e) { lastErr = String(e && e.message || e); } }, 60);
  }

  // ── 발음 점검 ─────────────────────────────
  const diag = $('#diag');
  function browserName() {
    const ua = navigator.userAgent;
    if (/SamsungBrowser\/([\d.]+)/.test(ua)) return '삼성 인터넷 ' + RegExp.$1;
    if (/EdgA?\/([\d.]+)/.test(ua)) return 'Edge ' + RegExp.$1;
    if (/Chrome\/([\d.]+)/.test(ua)) return '크롬 ' + RegExp.$1;
    if (/Version\/([\d.]+).*Safari/.test(ua)) return 'Safari ' + RegExp.$1;
    return ua.slice(0, 60);
  }
  function diagText() {
    const vs = SPEAK ? speechSynthesis.getVoices() : [];
    const ar = vs.filter(isArVoice);
    const langs = [...new Set(vs.map((v) => v.lang))].sort().join(', ');
    return [
      '브라우저: ' + browserName(),
      '앱으로 실행: ' + (matchMedia('(display-mode: standalone)').matches ? '예' : '아니오'),
      '음성 읽기 지원: ' + (SPEAK ? '예' : '아니오'),
      '목소리 개수: ' + vs.length + (langs ? ' (' + langs + ')' : ''),
      '아랍어 목소리: ' + (ar.length ? ar.map((v) => v.name + ' / ' + v.lang).join(', ') : '없음'),
      '선택된 목소리: ' + (arVoice ? arVoice.name : '없음 → 인터넷 음성 사용'),
      '인터넷 연결: ' + (navigator.onLine ? '예' : '아니오'),
      '마지막 오류: ' + (lastErr || '없음'),
    ].join('\n');
  }
  function openDiag() {
    let out;
    try { pickVoice(); out = diagText(); } catch (e) { out = '점검 중 오류: ' + (e && e.message || e); }
    $('#diagOut').textContent = out;
    try { diag.open || diag.showModal(); } catch (e) { toast('점검 화면을 열지 못했어요: ' + (e && e.message || e)); }
  }
  $('#dgAr').onclick = (e) => { speak('مَرْحَباً', e.currentTarget); setTimeout(() => { $('#diagOut').textContent = diagText(); }, 3200); };
  $('#dgKo').onclick = (e) => {
    const ko = SPEAK && speechSynthesis.getVoices().find((v) => /^ko/i.test(v.lang));
    speak('안녕하세요', e.currentTarget, { lang: 'ko-KR', voice: ko });
    setTimeout(() => { $('#diagOut').textContent = diagText(); }, 3200);
  };
  $('#dgCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(diagText()); toast('복사했어요. 채팅에 붙여 넣어 주세요'); }
    catch (e) { toast('복사가 안 되면 화면을 캡처해 주세요'); }
  };

  function setSlow(v) {
    slow = v;
    localStorage.setItem('arabic-vocab:slow', v ? '1' : '0');
    document.querySelectorAll('.slow-toggle').forEach((b) => { b.setAttribute('aria-pressed', String(v)); });
  }
  document.querySelectorAll('.slow-toggle').forEach((b) => b.addEventListener('click', () => setSlow(!slow)));
  setSlow(slow);

  const help = $('#voiceHelp');
  function openVoiceHelp(noApi) {
    $('#vhNoApi').hidden = !noApi;
    $('#vhSteps').hidden = noApi;
    help.showModal();
  }
  $('#vhTest').onclick = async () => {
    pickVoice();
    if (arVoice) { help.close(); speak('مَرْحَباً'); toast('아랍어 음성을 찾았어요'); }
    else toast('아직 아랍어 음성이 없어요. 설치 후 앱을 완전히 닫았다 다시 열어 보세요');
  };

  // ── 암기 모드 ─────────────────────────────
  const quiz = $('#quiz');
  let deck = [], qi = 0, flipped = false;
  let qMode = localStorage.getItem('arabic-vocab:quiz') || 'ar'; // ar: 아랍어 보고 뜻 맞히기
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function drawCard() {
    const w = deck[qi];
    flipped = false;
    $('#qPos').textContent = `${qi + 1} / ${deck.length}`;
    $('#qFlipMode').textContent = qMode === 'ar' ? '아랍어 → 뜻' : '뜻 → 아랍어';
    const front = $('#qFront'), back = $('#qBack');
    if (qMode === 'ar') {
      front.className = 'q-front ar'; front.lang = 'ar'; front.dir = 'rtl'; front.textContent = w.word;
      back.className = 'q-back'; back.removeAttribute('lang'); back.dir = 'auto';
      back.textContent = w.meaning + (w.pron ? `  [${w.pron}]` : '');
    } else {
      front.className = 'q-front'; front.removeAttribute('lang'); front.dir = 'auto'; front.textContent = w.meaning;
      back.className = 'q-back ar'; back.lang = 'ar'; back.dir = 'rtl'; back.textContent = w.word;
    }
    back.hidden = true;
    $('#qHint').hidden = false;
    $('#qPrev').disabled = qi === 0;
    $('#qNext').textContent = qi === deck.length - 1 ? '다시 섞기' : '다음';
  }
  $('#quizBtn').onclick = () => {
    // 검색 중이면 검색 결과만으로 암기
    const raw = q.value.trim(), nq = norm(raw);
    const base = nq ? words.filter((w) => match(w, nq, raw) > 0) : words;
    if (!base.length) return toast('단어가 없습니다');
    deck = shuffle(base.slice()); qi = 0;
    drawCard(); quiz.showModal();
  };
  $('#qCard').onclick = () => {
    flipped = !flipped;
    $('#qBack').hidden = !flipped;
    $('#qHint').hidden = flipped;
  };
  $('#qNext').onclick = () => {
    if (qi < deck.length - 1) qi++; else { shuffle(deck); qi = 0; }
    drawCard();
  };
  $('#qPrev').onclick = () => { if (qi > 0) { qi--; drawCard(); } };
  $('#qSpeak').onclick = (e) => deck[qi] && speak(deck[qi].word, e.currentTarget);
  $('#qFlipMode').onclick = () => {
    qMode = qMode === 'ar' ? 'mean' : 'ar';
    localStorage.setItem('arabic-vocab:quiz', qMode);
    drawCard();
  };

  // ── 메뉴 ─────────────────────────────────
  const menu = $('#menu'), menuBtn = $('#menuBtn');
  function setMenu(open) { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', open); }
  function markSort() {
    menu.querySelectorAll('[data-act^="sort-"]').forEach((b) => b.classList.toggle('on', b.dataset.act === 'sort-' + sort));
  }
  menuBtn.onclick = (e) => { e.stopPropagation(); markSort(); setMenu(menu.hidden); };
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) setMenu(false); });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    setMenu(false);
    const act = b.dataset.act;
    if (act.startsWith('sort-')) {
      sort = act.slice(5); localStorage.setItem(SORT_KEY, sort); render(); window.scrollTo(0, 0);
    } else if (act === 'export-csv') exportCsv();
    else if (act === 'export-json') exportJson();
    else if (act === 'import') $('#file').click();
    else if (act === 'diag') openDiag();
    else if (act === 'reset') {
      if (confirm(`추가·수정한 단어를 모두 지우고 엑셀 단어장(${(window.SEED_WORDS || []).length}개)으로 되돌릴까요?\n먼저 백업 파일을 저장해 두는 것을 권합니다.`)) {
        words = seed(); save();
        try { localStorage.setItem(SEEDED_KEY, JSON.stringify((window.SEED_WORDS || []).map((s) => s.no))); } catch (e) {} render(); toast('처음 단어장으로 되돌렸습니다');
      }
    }
  });

  // ── 내보내기 / 불러오기 ───────────────────
  function stamp() { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; }
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function csvCell(v) { v = String(v ?? ''); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function exportCsv() {
    const rows = [['NO.', 'Word', 'Meaning', '발음', '메모']]
      .concat(sorted(words).map((w) => [w.no ?? '', w.word, w.meaning, w.pron, w.note]));
    // BOM 을 붙여야 엑셀에서 아랍어·한글이 깨지지 않음
    download(`아랍어_단어장_${stamp()}.csv`, '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
  }
  function exportJson() {
    download(`아랍어_단어장_백업_${stamp()}.json`, JSON.stringify({ app: 'arabic-vocab', version: 1, words }, null, 1), 'application/json');
  }
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQ) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else cell += c;
      } else if (c === '"') inQ = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  $('#file').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let text = await f.text();
    text = text.replace(/^﻿/, '');
    let incoming = [];
    try {
      if (/\.json$/i.test(f.name) || text.trim().startsWith('{') || text.trim().startsWith('[')) {
        const j = JSON.parse(text);
        incoming = (Array.isArray(j) ? j : j.words || []);
      } else {
        const rows = parseCsv(text);
        const head = rows[0].map((h) => h.trim().toLowerCase());
        const hasHead = head.some((h) => /word|meaning|아랍|뜻/.test(h));
        const col = (re, d) => { const i = head.findIndex((h) => re.test(h)); return hasHead && i >= 0 ? i : d; };
        const iNo = col(/^no|번호/, 0), iW = col(/word|아랍/, 1), iM = col(/meaning|뜻/, 2), iP = col(/발음|pron/, 3), iN = col(/메모|note/, 4);
        incoming = rows.slice(hasHead ? 1 : 0).map((r) => ({ no: r[iNo], word: r[iW], meaning: r[iM], pron: r[iP], note: r[iN] }));
      }
    } catch (err) {
      return toast('파일을 읽지 못했습니다');
    }
    incoming = incoming.map((w) => clean({ ...w, id: undefined })).filter(Boolean);
    if (!incoming.length) return toast('불러올 단어가 없습니다');

    const replace = confirm(`${incoming.length}개 단어를 찾았습니다.\n\n[확인] 지금 단어장을 이 파일로 바꾸기\n[취소] 지금 단어장에 없는 단어만 추가하기`);
    if (replace) {
      words = incoming;
      toast(`${incoming.length}개로 바꿨습니다`);
    } else {
      const have = new Set(words.map((w) => norm(w.word)));
      let n = 0;
      for (const w of incoming) {
        if (have.has(norm(w.word))) continue;
        if (w.no == null || words.some((x) => x.no === w.no)) w.no = nextNo();
        words.push(w); have.add(norm(w.word)); n++;
      }
      toast(`${n}개 추가 (중복 ${incoming.length - n}개 제외)`);
    }
    save(); render();
  });

  // ── 토스트 ───────────────────────────────
  let toastT;
  function toast(msg, actLabel, act) {
    const t = $('#toast');
    t.innerHTML = '';
    const s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
    if (actLabel) {
      const b = document.createElement('button'); b.textContent = actLabel;
      b.onclick = () => { act(); t.classList.remove('show'); };
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), actLabel ? 5000 : 2200);
  }

  // ── 다른 탭에서 바뀌면 반영 ─────────────────
  window.addEventListener('storage', (e) => { if (e.key === KEY) { words = load(); render(); } });

  // ── 오프라인 지원 ─────────────────────────
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  mergeSeed();
  render();
})();
