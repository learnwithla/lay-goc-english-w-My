/* Topic exercise player for the 5,000-word course. */
function initCoursePractice({ $, escapeHTML, playChoice, speakText }) {
  const state = { topic:null, items:[], index:0, answers:{}, submitted:false, review:false, selectedWord:null, mode:'quick', round:1 };
  const key = section => 'cungmy_course_answers_' + (state.topic?.level === 'A0' ? 'v4_' : 'v2_') + state.mode + '_' + section + (state.topic?.level === 'A0' && state.mode === 'quick' ? '_round' + state.round : '');
  const norm = value => String(value || '').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en');
  const current = () => state.items[state.index];
  const saved = () => state.answers[current()?.id] ?? {};
  const esc = escapeHTML;
  const promptText = text => esc(String(text || '')).replace(/\n/g,'<br>');
  const auto = q => ['match','recall','trap','ipa','pos','coverage'].includes(q.kind);
  const choose = (id,value) => {
    state.answers[id] = value;
    localStorage.setItem(key(state.topic.section),JSON.stringify({answers:state.answers,submitted:state.submitted,index:state.index}));
  };
  function topicItems(topic) {
    const quickNumbers = [1,2,5,6,7,4];
    const questions=state.mode==='quick' ? (topic.level === 'A0' ? topic.questions.filter(q=>q.round===state.round) : quickNumbers.map(n=>topic.questions.find(q=>q.n===n)).filter(Boolean)) : topic.questions;
    return questions.flatMap(q => q.kind === 'coverage'
      ? q.items.map((item,i) => ({...q,id:topic.section+'-'+q.n+'-'+i,kind:'coverage',prompt:item,correct:q.correct[i]}))
      : [{...q,id:topic.section+'-'+q.n}]);
  }
  function isCorrect(q,a) {
    if(q.kind === 'match') return Array.isArray(a.pairs) && q.correct.every((x,i)=>Number(a.pairs[i])===x);
    if(q.kind === 'trap') return a.choice === q.correct;
    if(q.kind === 'pos') return norm(a.choice).replace(/\.$/,'') === norm(q.correct).replace(/\.$/,'');
    if(['recall','ipa','coverage'].includes(q.kind)) {
      const accepted = COURSE_WORDS.filter(w => w.level===state.topic.level && w.topic===state.topic.topic && w.vi===COURSE_WORDS.find(x=>norm(x.term)===norm(q.correct) && x.level===state.topic.level)?.vi).map(x=>norm(x.term));
      return norm(a.value)===norm(q.correct) || accepted.includes(norm(a.value));
    }
    return null;
  }
  const answered = (q,a) => q.kind==='match' ? Array.isArray(a.pairs)&&a.pairs.filter(x=>x!==null&&x!==undefined).length===4
    : ['recall','ipa','coverage'].includes(q.kind) ? Boolean(a.value?.trim())
    : q.kind==='trap' ? Boolean(a.choice && a.explanation?.trim())
    : q.kind==='pos' ? Boolean(a.choice && a.sentence?.trim())
    : Boolean(a.value?.trim());
  function persist() {
    if(state.topic) localStorage.setItem(key(state.topic.section),JSON.stringify({answers:state.answers,submitted:state.submitted,index:state.index}));
  }
  function populatePracticeSets(level,preferred) {
    const topics=COURSE_EXERCISES.filter(x=>x.level===level);
    $('practiceSet').innerHTML=topics.map(t=>`<option value="${t.section}">${esc(t.topic)} · ${t.questions.length} câu</option>`).join('');
    $('practiceSet').value=String(topics.some(x=>String(x.section)===String(preferred))?preferred:topics[0]?.section||'');
  }
  function filterPractice(level,preferred) {
    if(!level) { $('practiceCard').innerHTML='<div class="empty">Chọn trình độ để bắt đầu.</div>'; return; }
    populatePracticeSets(level,preferred||$('practiceSet').value);
    const topic=COURSE_EXERCISES.find(x=>String(x.section)===$('practiceSet').value);
    if(!topic) return;
    const changedTopic = state.topic?.section !== topic.section;
    if(changedTopic) state.round = 1;
    state.mode=$('practiceMode').value;
    state.topic=topic;
    $('practiceIntro').textContent=topic.level==='A0'?'Mỗi vòng chỉ có 5 từ. Nhìn bảng từ và nghĩa, bấm loa nghe rồi chép từ vào ô. Có thể xem bảng trong lúc làm; chưa cần viết câu hay đọc IPA.':'Chọn chủ đề để làm từng câu một. Ghép cặp, điền từ, nghe IPA, chọn loại từ và viết/nói theo tình huống. Bài tự chấm chỉ hiện đáp án sau khi nộp; bài mở cần giáo viên nhận xét.';
    $('practiceRound').hidden=topic.level!=='A0' || state.mode!=='quick';
    $('practiceRound').value=String(state.round);
    $('practiceMode').options[0].textContent=topic.level==='A0'?'Một vòng · 5 từ':'Bài nhanh · 6 câu';
    $('practiceMode').options[1].textContent=topic.level==='A0'?'Toàn bộ · 25 từ':'Bài đầy đủ · mọi dạng';
    state.items=topicItems(topic); state.selectedWord=null;
    try { const data=JSON.parse(localStorage.getItem(key(topic.section)))||{}; state.answers=data.answers||{};state.submitted=Boolean(data.submitted);state.index=Math.max(0,Math.min(state.items.length-1,Number(data.index)||0)); }
    catch { state.answers={};state.submitted=false;state.index=0; }
    state.review=false; renderPractice();
  }
  function resultLine(q,a) {
    if(!state.submitted || !auto(q)) return '';
    const right=isCorrect(q,a);
    const answer=q.kind==='match' ? q.words.map((w,i)=>w+' → '+q.meanings[q.correct[i]]).join('; ') : q.kind==='trap' ? q.correct+' · '+(q.explain||'Kiểm tra lại nghĩa trong bộ từ.') : q.correct;
    return `<div class="course-feedback ${right?'course-good':'course-bad'}" role="status"><strong>${right?'Đúng rồi':'Cần ôn lại'}</strong><p>Đáp án: ${esc(answer)}</p></div>`;
  }
  function renderPractice() {
    const q=current(); if(!q)return;
    const a=saved(); const total=state.items.length, done=state.items.filter(x=>answered(x,state.answers[x.id]||{})).length;
    $('practiceCount').textContent=`Câu ${state.index+1}/${total} · đã làm ${done}`;
    $('practiceBar').style.width=((state.index+1)/total*100)+'%';
    let input='';
    if(q.kind==='match') {
      const pairs=a.pairs||[];
      input=`<p class="course-hint">Chạm một từ, rồi chạm nghĩa tương ứng. Có thể chọn lại để sửa.</p><div class="course-match">
        <div>${q.words.map((w,i)=>`<button type="button" data-word="${i}" class="course-choice ${state.selectedWord===i?'active':''} ${pairs[i]!==undefined?'paired':''}">${i+1}. ${esc(w)} ${pairs[i]!==undefined?'↔ '+String.fromCharCode(65+Number(pairs[i])):''}</button>`).join('')}</div>
        <div>${q.meanings.map((m,i)=>`<button type="button" data-meaning="${i}" class="course-choice ${pairs.includes(i)?'paired':''}">${String.fromCharCode(65+i)}. ${esc(m)}</button>`).join('')}</div></div>`;
    } else if(q.kind==='trap') {
      input=`<div class="course-choices">${['đúng','sai'].map(x=>`<button type="button" data-choice="${x}" class="course-choice ${a.choice===x?'active':''}">${x==='đúng'?'Đúng':'Sai'}</button>`).join('')}</div><label class="course-label">Giải thích lựa chọn của bạn<textarea data-field="explanation" rows="4" placeholder="Viết nghĩa đúng và phân biệt hai từ...">${esc(a.explanation||'')}</textarea></label>`;
    } else if(q.kind==='pos') {
      input=`<label class="course-label">Chọn loại từ<select data-field="choice"><option value="">Chọn một loại từ</option>${['n.','v.','adj.','adv.','pron.','prep.','conj.','intj.','int.','det.','num.','phr.','phrase'].map(x=>`<option value="${x}" ${a.choice===x?'selected':''}>${x}</option>`).join('')}</select></label><label class="course-label">Đặt một câu dùng từ này (giáo viên duyệt)<textarea data-field="sentence" rows="4" placeholder="Viết câu của bạn...">${esc(a.sentence||'')}</textarea></label>`;
    } else if(q.kind==='recall'||q.kind==='ipa'||q.kind==='coverage') {
      input=`${q.bank?`<p class="course-hint">Vòng ${q.round}/5 · Có thể nhìn bảng khi làm. Bấm loa để nghe và đọc theo.</p><div class="course-word-bank">${q.bank.map(w=>`<div class="course-bank-item"><button type="button" class="course-listen" data-speak="${esc(w.term)}" aria-label="Nghe ${esc(w.term)}">🔊</button><strong>${esc(w.term)}</strong><span>${esc(w.vi)}</span></div>`).join('')}</div>`:''}${q.kind==='ipa'?`<button type="button" class="course-listen" data-speak="${esc(q.correct)}">🔊 Nghe phát âm Anh–Mỹ</button>`:''}<label class="course-label">Từ tiếng Anh<input data-field="value" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(a.value||'')}" placeholder="${q.bank?'Nhìn bảng rồi chép từ':'Nhập từ hoặc cụm từ'}"></label>${q.kind==='recall'?q.bank?'<p class="course-hint">Chữ hoa và chữ thường đều được chấp nhận. Chưa cần tự viết câu.</p>':`<label class="course-label">Đặt câu với từ này (giáo viên nhận xét)<textarea data-field="sentence" rows="3" placeholder="Câu của bạn...">${esc(a.sentence||'')}</textarea></label><p class="course-hint">Chữ hoa và chữ thường đều được chấp nhận.</p>`:''}`;
    } else {
      input=`<label class="course-label">${q.kind==='dialogue'?'Nhập hội thoại hoặc nội dung bạn sẽ nói':'Viết câu trả lời'}<textarea data-field="value" rows="7" placeholder="Viết câu trả lời của bạn; bài nói và viết cần giáo viên nhận xét.">${esc(a.value||'')}</textarea></label><p class="course-hint">Bài này lưu trên thiết bị của bạn. Giáo viên chấm theo: đúng nghĩa, đúng loại từ, đúng ngữ cảnh và yêu cầu lập luận của level.</p>`;
    }
    $('practiceCard').innerHTML=`<article class="course-question"><div class="week-tag">${esc(state.topic.level)} · ${esc(state.topic.topic)} · ${esc(q.title)}</div><h3>Câu ${state.index+1}</h3><p class="course-prompt">${promptText(q.prompt)}</p>${input}${resultLine(q,a)}</article>`;
    $('practicePrev').disabled=state.index===0;
    $('practiceNext').disabled=state.index===total-1;
    $('practiceReveal').textContent=state.submitted?'Xem kết quả':'Nộp bài';
    $('practiceShuffle').hidden=!state.submitted;
    $('practiceReset').hidden=!state.submitted;
    $('practiceShuffle').textContent='Làm lại câu sai';
    $('practiceReset').textContent='Làm lại toàn bộ';
  }
  $('practiceCard').addEventListener('input',e=>{
    const f=e.target.dataset.field;if(!f)return;
    const a={...saved(),[f]:e.target.value};choose(current().id,a);
    if(f==='choice')playChoice();
  });
  $('practiceCard').addEventListener('click',e=>{
    const target=e.target.closest('button');if(!target)return;
    const q=current(),a={...saved()};
    if(target.dataset.word!==undefined){state.selectedWord=Number(target.dataset.word);playChoice();renderPractice();}
    else if(target.dataset.meaning!==undefined){
      if(state.selectedWord===null)return;
      const pairs=[...(a.pairs||[])];const meaning=Number(target.dataset.meaning);
      pairs.forEach((v,i)=>{if(v===meaning)pairs[i]=null;});pairs[state.selectedWord]=meaning;
      choose(q.id,{...a,pairs});state.selectedWord=null;playChoice();renderPractice();
    } else if(target.dataset.choice){choose(q.id,{...a,choice:target.dataset.choice});playChoice();renderPractice();}
    else if(target.dataset.speak){speakText(target.dataset.speak,e);}
  });
  function practiceNext(){if(state.index<state.items.length-1){state.index++;state.selectedWord=null;persist();playChoice();renderPractice();}}
  function practicePrev(){if(state.index>0){state.index--;state.selectedWord=null;persist();playChoice();renderPractice();}}
  function practiceToggle(){
    if(state.submitted){showSummary();return;}
    const missing=state.items.findIndex(q=>!answered(q,state.answers[q.id]||{}));
    if(missing>=0){state.index=missing;persist();renderPractice();$('practiceCard').insertAdjacentHTML('afterbegin','<p class="course-alert" role="alert">Làm câu này trước khi nộp nhé.</p>');return;}
    state.submitted=true;persist();showSummary();
  }
  function showSummary(){
    const autoItems=state.items.filter(auto),correct=autoItems.filter(q=>isCorrect(q,state.answers[q.id]||{}));
    const open=state.items.filter(q=>!auto(q));
    const wrong=autoItems.filter(q=>!isCorrect(q,state.answers[q.id]||{}));
    $('practiceCard').innerHTML=`<section class="course-summary"><h3>Đã nộp bài · ${esc(state.topic.topic)}</h3><p><strong>${correct.length}/${autoItems.length}</strong> ${state.topic.level==='A0'?'từ đúng trong vòng này.':`câu tự chấm đúng · ${open.length} câu nói/viết chờ giáo viên nhận xét.`}</p>${state.topic.level==='A0'?'<p>Có thể nhìn bảng từ khi làm. Chọn vòng tiếp theo để học thêm 5 từ.</p>':'<p>Tiêu chí bài mở: dùng từ đúng nghĩa, đúng loại từ, đúng ngữ cảnh và trả lời đủ yêu cầu của cấp độ.</p>'}<div class="course-review-list">${state.items.map((q,i)=>`<button type="button" data-review="${i}" class="course-choice">${i+1}. ${esc(q.title)} · ${auto(q)?(isCorrect(q,state.answers[q.id]||{})?'Đúng':'Cần ôn'):'Giáo viên duyệt'}</button>`).join('')}</div>${state.topic.level==='A0'?'':'<button type="button" class="course-listen" data-copy-open>Sao chép bài viết để gửi giáo viên</button>'}<p>${wrong.length?'Chọn “Làm lại câu sai” để thử lại những câu tự chấm chưa đúng.':'Rất tốt! Có thể xem lại từng câu hoặc chuyển chủ đề.'}</p></section>`;
    $('practiceReveal').textContent='Xem kết quả'; $('practiceShuffle').hidden=!wrong.length;$('practiceReset').hidden=false;
    $('practiceCard').querySelectorAll('[data-review]').forEach(b=>b.addEventListener('click',()=>{state.index=Number(b.dataset.review);persist();renderPractice();}));
    $('practiceCard').querySelector('[data-copy-open]')?.addEventListener('click',async e=>{
      const text=[state.topic.level+' · '+state.topic.topic,...state.items.filter(q=>!auto(q)||['recall','trap','pos'].includes(q.kind)).map(q=>{
        const a=state.answers[q.id]||{};
        return q.title+'\n'+q.prompt+'\n'+[a.value,a.sentence,a.explanation].filter(Boolean).join('\n');
      })].join('\n\n');
      try { await navigator.clipboard.writeText(text);e.target.textContent='Đã sao chép · dán vào tin nhắn gửi giáo viên'; }
      catch { e.target.textContent='Trình duyệt chưa cho sao chép; hãy chọn và chép câu trả lời trên màn hình.'; }
    });
  }
  function retry(wrongOnly) {
    if(wrongOnly){const wrong=state.items.filter(q=>auto(q)&&!isCorrect(q,state.answers[q.id]||{}));wrong.forEach(q=>delete state.answers[q.id]);state.index=state.items.indexOf(wrong[0]);}
    else{state.answers={};state.index=0;}
    state.submitted=false;persist();renderPractice();
  }
  $('practiceSet').addEventListener('change',()=>filterPractice(state.topic?.level,$('practiceSet').value));
  $('practiceMode').addEventListener('change',()=>filterPractice(state.topic?.level,$('practiceSet').value));
  $('practiceRound').addEventListener('change',()=>{state.round=Number($('practiceRound').value)||1;filterPractice(state.topic?.level,$('practiceSet').value);});
  $('practicePrev').addEventListener('click',practicePrev);
  $('practiceNext').addEventListener('click',practiceNext);
  $('practiceReveal').addEventListener('click',practiceToggle);
  $('practiceShuffle').addEventListener('click',()=>retry(true));
  $('practiceReset').addEventListener('click',()=>retry(false));
  return {filterPractice,practiceNext,practicePrev,practiceToggle};
}

