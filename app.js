const $ = id => document.getElementById(id);
    const escapeHTML = s => String(s ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    function getVocabExample(item) {
      const directIndex = VOCAB_DATA.indexOf(item);
      const glossaryItem = directIndex >= 0 && GLOSSARY_DATA && Array.isArray(GLOSSARY_DATA.items) ? GLOSSARY_DATA.items[directIndex] : null;
      if (glossaryItem && glossaryItem.example) return glossaryItem.example;
      const norm = s => String(s || '').trim().toLowerCase();
      const fallback = GLOSSARY_DATA && Array.isArray(GLOSSARY_DATA.items) ? GLOSSARY_DATA.items.find(x => Number(x.section) === Number(item.section) && norm(x.term) === norm(item.term)) : null;
      return fallback && fallback.example ? fallback.example : '';
    }
    function setRoute(route) {
      document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === route));
      document.querySelectorAll('[data-route]').forEach(b => b.classList.toggle('active', b.dataset.route === route));
      location.hash = route;
      queueMicrotask(() => { if(window.syncStudyHamster) window.syncStudyHamster(); });
      window.scrollTo({top:0, behavior:'smooth'});
    }
    document.querySelectorAll('[data-route]').forEach(el => el.addEventListener('click', () => setRoute(el.dataset.route)));
    window.addEventListener('hashchange', () => { const r = location.hash.replace('#','') || 'home'; if(['home','vocab','practice','glossary','resources'].includes(r)) setRoute(r); });
    if (location.hash) { const r = location.hash.replace('#',''); if(['home','vocab','practice','glossary','resources'].includes(r)) setRoute(r); }


    // Level paths are curated topic groups from the existing vocabulary bank.
    const LEVEL_SECTIONS = {
      A0:[1,2,3,5,7,10,11,12,14,20,22,30,35,41,45,53,58,59,69],
      A1:[4,6,8,9,13,15,16,17,18,19,21,23,24,25,26,27,31,32,33,34,37,38,43,44,48,50,51,60,61],
      A2:[28,29,36,39,40,42,46,47,49,52,54,55,56,57,62,63,64,65,66,70,71,72,73,74,77,79,80,81],
      B1:[67,68,75,76,78,82,83,84,85,86],
      B1plus:[67,68,75,76,78,82,83,84,85,86]
    };
    const LEVEL_LABEL = {A0:'A0 · Bắt đầu',A1:'A1 · Quen dần',A2:'A2 · Mở rộng',B1:'B1 · Tự tin',B1plus:'B1+ · Thử thách'};
    const LEVEL_KEY = 'cungmy_study_level_v1';
    const JOURNEY_KEY = 'cungmy_active_seconds_v1';
    const WATER_KEY = 'cungmy_hamster_water_v1';
    const PARENT_KEY = 'cungmy_hamster_call_v1';
    const SPACE_KEY = 'cungmy_space_test_v3';
    let selectedLevel = localStorage.getItem(LEVEL_KEY) || '';
    if(!LEVEL_SECTIONS[selectedLevel]) selectedLevel = '';
    let activeSeconds = Number(localStorage.getItem(JOURNEY_KEY)) || 0;
    let lastStudyAction = 0;
    let parentCall = localStorage.getItem(PARENT_KEY) || '';
    let spaceSeen = localStorage.getItem(SPACE_KEY) === 'done';
    const SPACE_TEST_START_KEY = 'cungmy_space_test_start_v3';
    let spaceTestStart = Number(localStorage.getItem(SPACE_TEST_START_KEY) ?? activeSeconds);
    if(localStorage.getItem(SPACE_TEST_START_KEY) === null) localStorage.setItem(SPACE_TEST_START_KEY,String(activeSeconds));
    let spaceTimer;
    let waterState;
    try { waterState = JSON.parse(localStorage.getItem(WATER_KEY)) || {}; } catch { waterState = {}; }
    waterState.nextAt = Number.isFinite(Number(waterState.nextAt)) && Number(waterState.nextAt) > 0 ? Number(waterState.nextAt) : 300;
    waterState.boostLeft = Math.max(0,Math.min(60,Number(waterState.boostLeft) || 0));
    waterState.bonusMeters = Math.max(0,Number(waterState.bonusMeters) || 0);
    function saveWater() { localStorage.setItem(WATER_KEY,JSON.stringify(waterState)); }
    let audioContext;
    function playSound(kind) {
      try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if(!AudioContextClass) return;
        audioContext ||= new AudioContextClass();
        if(audioContext.state === 'suspended') audioContext.resume();
        const now = audioContext.currentTime;
        const tones = kind === 'rocket' ? [[170,520,.56,.11],[240,780,.72,.08],[620,1050,.35,.045]] : [[520,690,.10,.065],[730,960,.16,.055]];
        tones.forEach(([from,to,duration,volume],i) => {
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          oscillator.type = kind === 'rocket' ? 'sawtooth' : 'sine';
          const at = now + (kind === 'rocket' ? i*.19 : i*.105);
          oscillator.frequency.setValueAtTime(from,at);
          oscillator.frequency.exponentialRampToValueAtTime(to,at+duration);
          gain.gain.setValueAtTime(.0001,at);
          gain.gain.exponentialRampToValueAtTime(volume,at+.025);
          gain.gain.exponentialRampToValueAtTime(.0001,at+duration);
          oscillator.connect(gain).connect(audioContext.destination);
          oscillator.start(at); oscillator.stop(at+duration+.02);
        });
      } catch (_) { /* Audio may be unavailable or blocked by the browser. */ }
    }
    function closeSpace() { clearTimeout(spaceTimer); $('hamsterSpace').hidden = true; lastStudyAction = Date.now(); updateJourney(); }
    function launchSpace() {
      clearTimeout(spaceTimer);
      $('hamsterSpace').hidden = false;
      $('closeHamsterSpace').focus();
      playSound('rocket');
      spaceTimer = setTimeout(() => { if(!$('hamsterSpace').hidden) closeSpace(); },30000);
    }
    function maybeShowSpace() {
      if(activeSeconds - spaceTestStart < 30 || !$('hamsterParentOverlay').hidden || !$('hamsterSpace').hidden) return;
      spaceTestStart = activeSeconds;
      localStorage.setItem(SPACE_TEST_START_KEY,String(spaceTestStart));
      spaceSeen = true;
      localStorage.setItem(SPACE_KEY,'done');
      $('replayHamsterSpace').textContent = 'Xem lại chuyến bay';
      launchSpace();
    }
    function setParentCall(value) {
      parentCall = String(value || 'Bạn').trim().slice(0,24) || 'Bạn';
      localStorage.setItem(PARENT_KEY,parentCall);
      $('hamsterParentOverlay').hidden = true;
      updateJourney();
    }
    document.querySelectorAll('[data-parent-call]').forEach(button => button.addEventListener('click', () => setParentCall(button.dataset.parentCall)));
    $('saveHamsterName').addEventListener('click', () => {
      const name = $('hamsterName').value.trim();
      if(name) setParentCall(name); else $('hamsterName').focus();
    });
    $('hamsterName').addEventListener('keydown', event => { if(event.key === 'Enter') { event.preventDefault(); $('saveHamsterName').click(); } });
    $('skipHamsterCall').addEventListener('click', () => setParentCall('Bạn'));
    $('changeHamsterCall').addEventListener('click', () => { $('hamsterParentOverlay').hidden = false; $('hamsterParentOverlay').querySelector('button').focus(); });
    $('closeHamsterSpace').addEventListener('click', closeSpace);
    $('replayHamsterSpace').addEventListener('click', launchSpace);
    $('replayHamsterSpace').hidden = false;
    $('replayHamsterSpace').textContent = spaceSeen ? 'Xem lại chuyến bay' : 'Xem thử chuyến bay';
    if(!parentCall) { $('hamsterParentOverlay').hidden = false; }
    $('hamsterWater').addEventListener('click', () => {
      if(activeSeconds < waterState.nextAt || waterState.boostLeft > 0) return;
      waterState.boostLeft = 60;
      waterState.nextAt = activeSeconds + 300;
      lastStudyAction = Date.now();
      saveWater(); updateJourney();
    });
    const normalizeTerm = s => String(s || '').trim().toLocaleLowerCase('en').replace(/\s+/g,' ');
    function courseLevel(item) {
      const oxford = OXFORD_LEVEL_BY_ID[item.id];
      if (oxford === 'A1') return LEVEL_SECTIONS.A0.includes(Number(item.section)) ? 'A0' : 'A1';
      if (oxford === 'A2' || oxford === 'B1') return oxford;
      if (oxford === 'B2' || oxford === 'C1') return 'advanced';
      return Object.keys(LEVEL_SECTIONS).find(level => LEVEL_SECTIONS[level].includes(Number(item.section))) || 'advanced';
    }
    function matchesLevel(item) {
      const target = selectedLevel || 'A0';
      return courseLevel(item) === (target === 'B1plus' ? 'B1' : target);
    }
    function levelVocabItems() {
      return VOCAB_DATA.filter(matchesLevel);
    }
    function levelPracticeItems() {
      const terms = new Set(levelVocabItems().map(item => normalizeTerm(item.term)));
      return PRACTICE_DATA.filter(item => terms.has(normalizeTerm(item.answer_text)));
    }
    // A 20 cm wheel at one revolution per second travels about 377 m per 10 minutes.
    const STAGE_SECONDS = 600;
    const STAGE_METERS = Math.round(Math.PI * .2 * STAGE_SECONDS);
    const hamsterScene = document.querySelector('.my-hamster-scene');
    const GHOST_LINE_COUNT = 12;
    function syncStudyHamster() {
      const route = document.querySelector('.view.active')?.id;
      const away = Boolean(selectedLevel) && route !== 'home';
      const destination = away ? $('companionWheel') : $('hamsterHomeSlot');
      if(hamsterScene.parentElement !== destination) destination.appendChild(hamsterScene);
      $('hamsterCompanion').classList.toggle('visible', away);
      const studying = !document.hidden && ['vocab','practice'].includes(route) && Date.now() - lastStudyAction <= 90000;
      hamsterScene.classList.toggle('ghost', !studying);
      hamsterScene.setAttribute('aria-label', studying ? 'Chú hamster đang chạy cùng bạn' : 'Bóng ma hamster đang chờ bạn học');
      $('hamsterCaption').textContent = studying ? 'Hamster đang chạy cùng bạn' : 'Hamster đang chờ bạn học';
      const lineIndex = Math.floor(Date.now() / 14000) % GHOST_LINE_COUNT;
      const call = parentCall || 'Bạn';
      const prefix = call + ' ơi';
      const ghostLine = [prefix + ', học đi mà huhuhu... con khát quá!',prefix + ', một thẻ thôi cũng được, con đợi nè.',prefix + ', con sắp hóa ma thật rồi đó...',prefix + ', cứu con bằng một từ mới đi!',prefix + ', vòng quay vắng quá, học cùng con nha?',prefix + ', học 5 phút rồi cho con uống nước nhé.',prefix + ', con nhớ tiếng lật flashcard quá...',prefix + ', còn ở đó không? Con đang chờ.',prefix + ', không học là con bay lơ lửng luôn đó.',prefix + ', một câu đúng là con có sức chạy liền!',prefix + ', hôm nay mình học chút xíu thôi, được không?',prefix + ', huhuhu, đừng để con chạy một mình.'][lineIndex];
      const line = studying ? (activeSeconds >= waterState.nextAt && waterState.boostLeft === 0 ? prefix + ', cho con uống nước với!' : 'Con đang chạy cùng ' + call.toLowerCase() + '. Cứ tiếp tục nhé!') : ghostLine;
      $('hamsterSpeechHome').textContent = line;
      $('hamsterSpeechMini').textContent = line;
    }
    window.syncStudyHamster = syncStudyHamster;
    function updateJourney() {
      const completed = Math.floor(activeSeconds / STAGE_SECONDS);
      const remaining = STAGE_SECONDS - activeSeconds % STAGE_SECONDS;
      const distance = completed * STAGE_METERS + Math.floor(waterState.bonusMeters);
      const progress = Math.round((activeSeconds % STAGE_SECONDS) / STAGE_SECONDS * 100);
      const left = Math.ceil(remaining / 60);
      const distanceLabel = distance >= 1000 ? (distance / 1000).toFixed(2).replace(/0+$/,'').replace(/\\.$/,'') + ' km' : distance + ' m';
      $('journeyDistance').textContent = distanceLabel;
      $('journeyTime').textContent = Math.floor(activeSeconds / 60) + ' phút học tập trung · còn ' + left + ' phút đến chặng tiếp theo';
      $('companionDistance').textContent = distanceLabel;
      $('companionProgress').textContent = 'Còn ' + left + ' phút đến chặng tiếp theo';
      $('companionBar').style.width = progress + '%';
      syncStudyHamster();
      $('hamsterCompanion').classList.toggle('boosted', waterState.boostLeft > 0);
      $('hamsterWater').disabled = activeSeconds < waterState.nextAt || waterState.boostLeft > 0;
      $('waterText').textContent = waterState.boostLeft > 0 ? 'Đang chạy x2 · ' + waterState.boostLeft + 's' : activeSeconds >= waterState.nextAt ? 'Cho hamster uống nước' : 'Còn ' + Math.ceil((waterState.nextAt - activeSeconds)/60) + ' phút để có nước';
    }
    document.addEventListener('pointerdown', () => { lastStudyAction = Date.now(); updateJourney(); }, {passive:true});
    document.addEventListener('keydown', () => { lastStudyAction = Date.now(); updateJourney(); });
    setInterval(() => {
      if(!selectedLevel || document.hidden || !$('hamsterParentOverlay').hidden || !$('hamsterSpace').hidden || !['vocab','practice'].includes(document.querySelector('.view.active')?.id) || Date.now() - lastStudyAction > 90000) { updateJourney(); return; }
      activeSeconds++;
      if(waterState.boostLeft > 0) { waterState.boostLeft--; waterState.bonusMeters += Math.PI * .2; }
      if(activeSeconds % 5 === 0 || activeSeconds % STAGE_SECONDS === 0) { localStorage.setItem(JOURNEY_KEY,String(activeSeconds)); saveWater(); }
      updateJourney();
    },1000);
    updateJourney();
    window.addEventListener('pagehide', () => { localStorage.setItem(JOURNEY_KEY,String(activeSeconds)); saveWater(); });
    function chooseLevel(level) {
      playSound('level');
      selectedLevel = level;
      localStorage.setItem(LEVEL_KEY, level);
      lastStudyAction = Date.now();
      $('vocabLevelLabel').textContent = 'Trình độ ' + LEVEL_LABEL[level];
      $('practiceLevelLabel').textContent = 'Trình độ ' + LEVEL_LABEL[level];
      populateVocabSections();
      $('vocabSection').value = 'all';
      $('vocabSearch').value = '';
      $('practiceSet').value = 'all';
      $('practiceSearch').value = '';
      filterVocab();
      filterPractice();
      setRoute('vocab');
      updateJourney();
    }
    document.querySelectorAll('[data-level]').forEach(button => button.addEventListener('click', () => chooseLevel(button.dataset.level)));

    const topics = [...new Map(VOCAB_DATA.map(x => [x.section, x.topic])).entries()].sort((a,b)=>a[0]-b[0]);
    const vocabState = { index:0, revealed:false, items:[] };
    function populateVocabSections() {
      $('vocabSection').innerHTML = '<option value="all">Tất cả chủ đề trong level</option>' + topics.filter(([num]) => levelVocabItems().some(item => Number(item.section) === num)).map(([num, topic]) => `<option value="${num}">${num}. ${escapeHTML(topic)}</option>`).join('');
    }
    function currentVocabList() {
      const section = $('vocabSection').value;
      const q = $('vocabSearch').value.trim().toLowerCase();
      return VOCAB_DATA.filter(item => {
        const sectionOK = matchesLevel(item) && (section === 'all' || item.section === Number(section));
        const text = `${item.term} ${item.vi} ${item.phonetic} ${item.topic} ${item.pos}`.toLowerCase();
        return sectionOK && (!q || text.includes(q));
      });
    }
    function filterVocab() { vocabState.items = currentVocabList(); vocabState.index=0; vocabState.revealed=false; renderVocab(); }
    function vocabProgress() { return vocabState.items.length ? ((vocabState.index+1)/vocabState.items.length)*100 : 0; }
    function renderVocab() {
      const items = vocabState.items;
      $('vocabCount').textContent = items.length ? `${vocabState.index+1} / ${items.length} thẻ` : '0 thẻ';
      $('vocabBar').style.width = vocabProgress() + '%';
      if (!items.length) { $('flashCard').innerHTML = '<div class="empty">Không có thẻ nào khớp với bộ lọc này.</div>'; return; }
      const item = items[vocabState.index];
      const example = getVocabExample(item);
      const exampleBlock = example ? `<div class="flash-example"><span class="flash-example-label">Ví dụ dễ áp dụng</span><p class="flash-example-sentence">${escapeHTML(example)}</p><div class="flash-example-vn">Đọc câu này thành tiếng để luyện phản xạ.</div></div>` : '';
      if (!vocabState.revealed) {
        $('flashCard').innerHTML = `<div><div class="week-tag">#${item.id} • ${item.section}. ${escapeHTML(item.topic)} • ${escapeHTML(item.pos)} • ${OXFORD_LEVEL_BY_ID[item.id] ? 'Oxford ' + OXFORD_LEVEL_BY_ID[item.id] : 'Chưa đối chiếu Oxford'}</div><p class="term term-line"><span>${escapeHTML(item.term)}</span><span class="speaker-btn" role="button" tabindex="0" aria-label="Nghe phát âm: ${escapeHTML(item.term)}" title="Nghe phát âm">🔊</span></p><p class="card-phonetic">${escapeHTML(item.phonetic)}</p><p class="speaker-note"><span class="dot"></span>Bấm loa để nghe phát âm tiếng Anh bằng giọng nữ nếu trình duyệt hỗ trợ</p><p class="hint">Bấm vào thẻ hoặc nhấn phím Space để xem nghĩa tiếng Việt.</p></div>`;
        $('vocabFlip').textContent = 'Xem nghĩa tiếng Việt';
      } else {
        $('flashCard').innerHTML = `<div><div class="week-tag">#${item.id} • ${item.section}. ${escapeHTML(item.topic)}</div><p class="vi">${escapeHTML(item.vi)}</p><p class="small-info"><strong>${escapeHTML(item.term)}</strong> <span class="speaker-btn" role="button" tabindex="0" aria-label="Nghe phát âm: ${escapeHTML(item.term)}" title="Nghe phát âm">🔊</span><br>${escapeHTML(item.phonetic)} • ${escapeHTML(item.pos)}</p>${exampleBlock}<p class="hint">Bấm lại để ẩn nghĩa tiếng Việt.</p></div>`;
        $('vocabFlip').textContent = 'Ẩn nghĩa tiếng Việt';
      }
    }
    let preferredEnglishVoice = null;
    function refreshPreferredEnglishVoice() {
      if(!('speechSynthesis' in window)) return null;
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      if(!voices || !voices.length) return null;
      const englishVoices = voices.filter(v => /^en[-_]/i.test(v.lang || ''));
      const voicePool = englishVoices.length ? englishVoices : voices;
      const femaleVoiceNames = [
        'Samantha','Ava','Allison','Susan','Victoria','Karen','Moira','Tessa','Fiona','Serena',
        'Microsoft Aria','Microsoft Jenny','Microsoft Zira','Google US English','Google UK English Female',
        'Female','Woman','Natural'
      ];
      preferredEnglishVoice = voicePool.find(v => femaleVoiceNames.some(name => (v.name || '').toLowerCase().includes(name.toLowerCase())))
        || voicePool.find(v => /^en-US/i.test(v.lang || ''))
        || voicePool[0]
        || null;
      return preferredEnglishVoice;
    }
    if('speechSynthesis' in window) {
      refreshPreferredEnglishVoice();
      window.speechSynthesis.onvoiceschanged = refreshPreferredEnglishVoice;
    }
    function speakCurrentVocab(event) {
      if(event) { event.preventDefault(); event.stopPropagation(); }
      if(!vocabState.items.length) return;
      const item = vocabState.items[vocabState.index];
      const text = String(item.term || '').trim();
      if(!text) return;
      if(!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        alert('Trình duyệt này chưa hỗ trợ phát âm tự động. Chị thử mở bằng Chrome, Edge hoặc Safari nhé.');
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = refreshPreferredEnglishVoice();
      if(voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang || 'en-US';
      } else {
        utterance.lang = 'en-US';
      }
      utterance.rate = 0.9;
      utterance.pitch = 1.15;
      utterance.volume = 1;
      window.speechSynthesis.speak(utterance);
    }
    function handleFlashCardClick(event) {
      if(event.target.closest('.speaker-btn')) { speakCurrentVocab(event); return; }
      vocabToggle();
    }
    function handleFlashCardKeydown(event) {
      if(event.target.closest('.speaker-btn') && (event.key === 'Enter' || event.code === 'Space')) {
        speakCurrentVocab(event);
      }
    }
    function vocabNext() { if(!vocabState.items.length) return; vocabState.index=(vocabState.index+1)%vocabState.items.length; vocabState.revealed=false; renderVocab(); maybeShowSpace(); }
    function vocabPrev() { if(!vocabState.items.length) return; vocabState.index=(vocabState.index-1+vocabState.items.length)%vocabState.items.length; vocabState.revealed=false; renderVocab(); }
    function vocabToggle() { if(!vocabState.items.length) return; vocabState.revealed=!vocabState.revealed; renderVocab(); }
    function vocabShuffle() { if(vocabState.items.length<2) return; let idx=Math.floor(Math.random()*vocabState.items.length); if(idx===vocabState.index) idx=(idx+1)%vocabState.items.length; vocabState.index=idx; vocabState.revealed=false; renderVocab(); }
    $('vocabSection').addEventListener('input', filterVocab); $('vocabSearch').addEventListener('input', filterVocab);
    $('flashCard').addEventListener('click', handleFlashCardClick); $('flashCard').addEventListener('keydown', handleFlashCardKeydown); $('vocabFlip').addEventListener('click', vocabToggle); $('vocabNext').addEventListener('click', vocabNext); $('vocabPrev').addEventListener('click', vocabPrev); $('vocabShuffle').addEventListener('click', vocabShuffle);

    const practiceState = { index:0, items:[], revealed:false, selected:null, shuffled:false };
    function populatePracticeSets() {
      const sets = Math.ceil(PRACTICE_DATA.length / 100);
      $('practiceSet').innerHTML = '<option value="all">Tất cả bộ câu hỏi</option>' + Array.from({length:sets}, (_,i)=>`<option value="${i+1}">Bộ ${i+1} — Câu ${i*100+1}-${Math.min((i+1)*100,PRACTICE_DATA.length)}</option>`).join('');
    }
    function currentPracticeList() {
      const set = $('practiceSet').value;
      const q = $('practiceSearch').value.trim().toLowerCase();
      const allowed = new Set(levelPracticeItems().map(item => item.id));
      return PRACTICE_DATA.filter(item => {
        const setOK = allowed.has(item.id) && (set === 'all' || item.set === Number(set));
        const text = `${item.id} ${item.prompt} ${item.original_prompt} ${item.A} ${item.B} ${item.C} ${item.answer_text}`.toLowerCase();
        return setOK && (!q || text.includes(q));
      });
    }
    function filterPractice() { practiceState.items=currentPracticeList(); practiceState.index=0; practiceState.revealed=false; practiceState.selected=null; practiceState.shuffled=false; renderPractice(); }
    function practiceProgress() { return practiceState.items.length ? ((practiceState.index+1)/practiceState.items.length)*100 : 0; }
    function renderPractice() {
      const items = practiceState.items;
      $('practiceCount').textContent = items.length ? `${practiceState.index+1} / ${items.length} câu` : '0 câu';
      $('practiceBar').style.width = practiceProgress() + '%';
      if(!items.length) { $('practiceCard').innerHTML = '<div class="empty">Không có câu hỏi nào khớp với bộ lọc này.</div>'; return; }
      const item = items[practiceState.index];
      const show = practiceState.revealed || practiceState.selected;
      const optionHTML = ['A','B','C'].map(letter => {
        let cls='answer';
        if(show) {
          if(letter === item.answer) cls += ' correct';
          else if(letter === practiceState.selected) cls += ' wrong';
          else cls += ' muted';
        }
        return `<button class="${cls}" data-answer="${letter}"><span class="letter">${letter}</span><span>${escapeHTML(item[letter])}</span></button>`;
      }).join('');
      const result = show ? `<div class="result"><strong>Đáp án: ${item.answer} — ${escapeHTML(item.answer_text)}</strong><br>Đọc lại cả câu hỏi và đáp án đúng thành tiếng một lần.</div>` : '';
      $('practiceCard').innerHTML = `<div><div class="week-tag">Câu ${item.id} • Bộ ${item.set}</div><p class="question">${escapeHTML(item.prompt)}</p><div class="answers">${optionHTML}</div>${result}</div>`;
      document.querySelectorAll('.answer').forEach(btn => btn.addEventListener('click', () => { practiceState.selected = btn.dataset.answer; practiceState.revealed=true; renderPractice(); }));
      $('practiceReveal').textContent = show ? 'Ẩn đáp án' : 'Xem đáp án';
    }
    function practiceNext() { if(!practiceState.items.length) return; practiceState.index=(practiceState.index+1)%practiceState.items.length; practiceState.revealed=false; practiceState.selected=null; renderPractice(); }
    function practicePrev() { if(!practiceState.items.length) return; practiceState.index=(practiceState.index-1+practiceState.items.length)%practiceState.items.length; practiceState.revealed=false; practiceState.selected=null; renderPractice(); }
    function practiceToggle() { if(!practiceState.items.length) return; practiceState.revealed=!practiceState.revealed; practiceState.selected=null; renderPractice(); }
    function shuffleArray(arr) { const copy=[...arr]; for(let i=copy.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [copy[i],copy[j]]=[copy[j],copy[i]]; } return copy; }
    function practiceShuffle() { practiceState.items=shuffleArray(currentPracticeList()); practiceState.index=0; practiceState.revealed=false; practiceState.selected=null; practiceState.shuffled=true; renderPractice(); }
    function practiceReset() { practiceState.items=currentPracticeList(); practiceState.index=0; practiceState.revealed=false; practiceState.selected=null; practiceState.shuffled=false; renderPractice(); }
    populatePracticeSets();
    $('practiceSet').addEventListener('input', filterPractice); $('practiceSearch').addEventListener('input', filterPractice);
    $('practiceReveal').addEventListener('click', practiceToggle); $('practiceNext').addEventListener('click', practiceNext); $('practicePrev').addEventListener('click', practicePrev); $('practiceShuffle').addEventListener('click', practiceShuffle); $('practiceReset').addEventListener('click', practiceReset);
    document.addEventListener('keydown', e => {
      const tag = document.activeElement.tagName;
      if(['INPUT','SELECT','TEXTAREA'].includes(tag)) return;
      const active = document.querySelector('.view.active')?.id;
      if(e.key==='ArrowRight') active==='vocab' ? vocabNext() : active==='practice' ? practiceNext() : null;
      if(e.key==='ArrowLeft') active==='vocab' ? vocabPrev() : active==='practice' ? practicePrev() : null;
      if(e.code==='Space') { if(document.activeElement?.classList?.contains('speaker-btn')) return; e.preventDefault(); active==='vocab' ? vocabToggle() : active==='practice' ? practiceToggle() : null; }
    });


    /* Vocabulary topic table */
    const glossaryState = { section: 1 };
    const glossarySections = GLOSSARY_DATA.sections || [];
    const glossaryItems = GLOSSARY_DATA.items || [];
    function speakText(text, event) {
      if(event) { event.preventDefault(); event.stopPropagation(); }
      const spoken = String(text || '').replace(/\([^)]*\)/g, '').trim();
      if(!spoken) return;
      if(!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        alert('Trình duyệt này chưa hỗ trợ phát âm tự động. Hãy thử mở bằng Chrome, Edge hoặc Safari.');
        return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spoken);
      const voice = refreshPreferredEnglishVoice();
      if(voice) utterance.voice = voice;
      utterance.lang = voice?.lang || 'en-US';
      utterance.rate = 0.92;
      utterance.pitch = 1.15;
      utterance.volume = 1;
      window.speechSynthesis.speak(utterance);
    }
    function glossaryMatches(item, q) {
      if(!q) return true;
      return `${item.term} ${item.vi} ${item.definition} ${item.example} ${item.topic}`.toLowerCase().includes(q);
    }
    function renderGlossaryToc() {
      const q = $('glossarySearch')?.value.trim().toLowerCase() || '';
      $('glossaryToc').innerHTML = glossarySections.map(sec => {
        const total = glossaryItems.filter(item => item.section === sec.section && glossaryMatches(item, q)).length;
        const active = sec.section === glossaryState.section ? ' active' : '';
        return `<button class="toc-row${active}" data-glossary-section="${sec.section}"><strong>${sec.section}. ${escapeHTML(sec.topic)}</strong><span>${total || sec.count} terms</span></button>`;
      }).join('');
    }
    function renderGlossary() {
      if(!$('glossaryRows')) return;
      const q = $('glossarySearch').value.trim().toLowerCase();
      const sec = glossarySections.find(s => s.section === glossaryState.section) || glossarySections[0];
      const rows = glossaryItems.filter(item => item.section === glossaryState.section && glossaryMatches(item, q));
      $('glossaryTitle').textContent = sec ? `${sec.section}. ${sec.topic}` : 'Bảng từ vựng';
      $('glossaryMeta').innerHTML = `<span class="pill">${rows.length} / ${sec?.count || rows.length} terms</span><span class="pill">Click 🔊 để nghe phát âm</span>`;
      $('glossaryCount').textContent = `${glossaryItems.length} từ vựng`;
      $('glossaryRows').innerHTML = rows.length ? rows.map(item => `
        <tr>
          <td>
            <div class="term-cell">
              <button class="mini-speaker" data-speak-term="${escapeHTML(item.term)}" aria-label="Nghe phát âm: ${escapeHTML(item.term)}" title="Nghe phát âm">🔊</button>
              <div class="term-main">
                <div class="glossary-term">${escapeHTML(item.term)}</div>
                <div class="glossary-ipa">${escapeHTML(item.ipa || '/tap 🔊/')}</div>
                <div class="glossary-topic-tag">${item.section}. ${escapeHTML(item.topic)}</div>
              </div>
            </div>
          </td>
          <td>
            <div class="vi-meaning">${escapeHTML(item.vi || 'Nghĩa đang cập nhật')}</div>
            <div class="example-line"><strong>Example:</strong> ${escapeHTML(item.example || '')}</div>
          </td>
        </tr>`).join('') : '<tr><td colspan="2"><div class="empty">Không có thuật ngữ nào khớp với tìm kiếm này.</div></td></tr>';
      renderGlossaryToc();
    }
    if($('glossaryToc')) {
      $('glossaryToc').addEventListener('click', e => {
        const btn = e.target.closest('[data-glossary-section]');
        if(!btn) return;
        glossaryState.section = Number(btn.dataset.glossarySection);
        renderGlossary();
      });
      $('glossarySearch').addEventListener('input', renderGlossary);
      document.addEventListener('click', e => {
        const btn = e.target.closest('[data-speak-term]');
        if(btn) speakText(btn.dataset.speakTerm, e);
      });
    }

    /* Resource vault: Google Sheet connected */
    const RESOURCE_API_URL = 'https://script.google.com/macros/s/AKfycbzFUikr_jA-N_UiLaF4gTxqZ20Xm2DUzDeXIBmfO4KIv_HMIexkSx2IatW-hFmN2NQb8Q/exec';
    const RESOURCE_LOCAL_BACKUP_KEY = 'cungmy_resource_backup_v2';
    let resourceItems = [];
    let resourceSaveTimer = null;

    function setResourceStatus(message) {
      if($('resourceCount')) $('resourceCount').textContent = message;
    }
    function normalizeResource(item) {
      return {
        id: item.id || item.rowId || '',
        title: item.title || '',
        url: item.url || '',
        topic: item.topic || '',
        note: item.note || '',
        addedBy: item.addedBy || '',
        status: item.status || 'active'
      };
    }
    async function resourceRequest(action, payload = {}) {
      const body = JSON.stringify({ action, ...payload });
      const res = await fetch(RESOURCE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body
      });
      const data = await res.json();
      if(!data.ok) throw new Error(data.error || 'Google Sheet request failed');
      return data;
    }
    async function loadResources() {
      if(!$('resourceRows')) return;
      setResourceStatus('Đang tải từ Google Sheet...');
      try {
        const res = await fetch(RESOURCE_API_URL + '?action=list&v=' + Date.now());
        const data = await res.json();
        const list = Array.isArray(data) ? data : (data.resources || data.items || []);
        resourceItems = list.map(normalizeResource).filter(item => item.status !== 'deleted');
        localStorage.setItem(RESOURCE_LOCAL_BACKUP_KEY, JSON.stringify(resourceItems));
        renderResources();
      } catch (error) {
        console.error(error);
        try { resourceItems = JSON.parse(localStorage.getItem(RESOURCE_LOCAL_BACKUP_KEY) || '[]'); } catch(e) { resourceItems = []; }
        renderResources();
        setResourceStatus('Chưa kết nối được Google Sheet');
        if(!resourceItems.length && $('resourceRows')) {
          $('resourceRows').innerHTML = '<tr><td colspan="4"><div class="empty">Chưa tải được dữ liệu từ Google Sheet. Kiểm tra lại quyền Web App hoặc thử refresh trang.</div></td></tr>';
        }
      }
    }
    function clearResourceInputs() { ['resourceTitle','resourceUrl','resourceTopic','resourceNote'].forEach(id => { if($(id)) $(id).value = ''; }); }
    function resourceHref(url) {
      const clean = String(url || '').trim();
      if(!clean) return '#';
      if(/^https?:\/\//i.test(clean)) return clean;
      return 'https://' + clean.replace(/^\/+/, '');
    }
    function renderResources() {
      if(!$('resourceRows')) return;
      const q = $('resourceSearch').value.trim().toLowerCase();
      const rows = resourceItems.map((item, index) => ({...item, index})).filter(item => !q || `${item.title} ${item.url} ${item.topic} ${item.note}`.toLowerCase().includes(q));
      setResourceStatus(`${rows.length} tài nguyên`);
      $('resourceRows').innerHTML = rows.length ? rows.map(item => `
        <tr class="resource-row" data-resource-index="${item.index}" data-resource-id="${escapeHTML(item.id)}">
          <td><div class="resource-title editable-cell" contenteditable="true" data-field="title">${escapeHTML(item.title)}</div><div class="link-tools"><a class="resource-link" href="${escapeHTML(resourceHref(item.url))}" target="_blank" rel="noopener noreferrer">${escapeHTML(item.url || 'Paste link here')}</a><button class="mini-link-btn" data-edit-url="${item.index}" type="button">Sửa link</button></div></td>
          <td><div class="editable-cell" contenteditable="true" data-field="topic">${escapeHTML(item.topic || '')}</div></td>
          <td><div class="editable-cell" contenteditable="true" data-field="note">${escapeHTML(item.note || '')}</div></td>
          <td><button class="danger-btn" data-delete-resource="${item.index}">Xóa</button></td>
        </tr>`).join('') : '<tr><td colspan="4"><div class="empty">Chưa có tài nguyên nào.</div></td></tr>';
    }
    async function addResource() {
      const title = $('resourceTitle').value.trim();
      const url = $('resourceUrl').value.trim();
      const topic = $('resourceTopic').value.trim();
      const note = $('resourceNote').value.trim();
      if(!title && !url) { alert('Nhập ít nhất tên tài nguyên hoặc link nhé.'); return; }
      const item = { title: title || 'Untitled resource', url, topic, note, addedBy: '' };
      resourceItems.unshift({...item, id:'temp-' + Date.now()});
      clearResourceInputs(); renderResources(); setResourceStatus('Đang lưu...');
      try {
        await resourceRequest('add', item);
        await loadResources();
      } catch(error) {
        console.error(error);
        setResourceStatus('Lỗi lưu. Kiểm tra Google Sheet.');
        alert('Chưa lưu được vào Google Sheet. Kiểm tra lại Apps Script Web App URL/quyền truy cập.');
      }
    }
    function queueResourceUpdate(index) {
      clearTimeout(resourceSaveTimer);
      resourceSaveTimer = setTimeout(async () => {
        const item = resourceItems[index];
        if(!item || !item.id || item.id.startsWith('temp-')) return;
        setResourceStatus('Đang tự lưu...');
        try {
          await resourceRequest('update', item);
          setResourceStatus(`${resourceItems.length} tài nguyên · Đã lưu`);
          localStorage.setItem(RESOURCE_LOCAL_BACKUP_KEY, JSON.stringify(resourceItems));
        } catch(error) {
          console.error(error);
          setResourceStatus('Lỗi tự lưu');
        }
      }, 700);
    }
    if($('resourceRows')) {
      loadResources();
      $('addResource').addEventListener('click', addResource);
      $('clearResourceInputs').addEventListener('click', clearResourceInputs);
      $('resourceSearch').addEventListener('input', renderResources);
      $('resourceRows').addEventListener('input', e => {
        const cell = e.target.closest('[data-field]');
        const row = e.target.closest('[data-resource-index]');
        if(!cell || !row) return;
        const index = Number(row.dataset.resourceIndex);
        resourceItems[index][cell.dataset.field] = cell.textContent.trim();
        queueResourceUpdate(index);
      });
      $('resourceRows').addEventListener('click', async e => {
        const editUrl = e.target.closest('[data-edit-url]');
        if(editUrl) {
          const index = Number(editUrl.dataset.editUrl);
          const item = resourceItems[index];
          if(!item) return;
          const nextUrl = prompt('Dán link mới vào đây:', item.url || '');
          if(nextUrl === null) return;
          item.url = nextUrl.trim();
          renderResources();
          queueResourceUpdate(index);
          return;
        }
        const del = e.target.closest('[data-delete-resource]');
        if(!del) return;
        const index = Number(del.dataset.deleteResource);
        const item = resourceItems[index];
        if(!item) return;
        if(!confirm('Xóa tài nguyên này khỏi Kho Tàng Học?')) return;
        resourceItems.splice(index, 1); renderResources(); setResourceStatus('Đang xóa...');
        try {
          if(item.id && !item.id.startsWith('temp-')) await resourceRequest('delete', {id:item.id});
          await loadResources();
        } catch(error) {
          console.error(error);
          setResourceStatus('Lỗi xóa');
        }
      });
    }

    if(selectedLevel) { $('vocabLevelLabel').textContent = 'Trình độ ' + LEVEL_LABEL[selectedLevel]; $('practiceLevelLabel').textContent = 'Trình độ ' + LEVEL_LABEL[selectedLevel]; }
    populateVocabSections(); filterVocab(); filterPractice(); renderGlossary(); renderResources();
