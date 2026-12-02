/* Topic exercise player for the 5,000-word course. */
function initCoursePractice({ $, escapeHTML, playChoice, speakText }) {
  const state = { topic:null, items:[], index:0, answers:{}, submitted:false, review:false, selectedWord:null };
  const key = section => 'cungmy_course_answers_v1_' + section;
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
    return topic.questions.flatMap(q => q.kind === 'coverage'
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
    $('practiceSet').innerHTML=topics.map(t=>`<option value="${t.section}">${esc(t.topic)} � ${t.questions.length} d?ng</option>`).join('');
    $('practiceSet').value=String(topics.some(x=>String(x.section)===String(preferred))?preferred:topics[0]?.section||'');
  }
  function filterPractice(level,preferred) {
    if(!level) { $('practiceCard').innerHTML='<div class="empty">Ch?n tr�nh d? d? b?t d?u.</div>'; return; }
    populatePracticeSets(level,preferred||$('practiceSet').value);
    const topic=COURSE_EXERCISES.find(x=>String(x.section)===$('practiceSet').value);
    if(!topic) return;
    state.topic=topic; state.items=topicItems(topic); state.selectedWord=null;
    try { const data=JSON.parse(localStorage.getItem(key(topic.section)))||{}; state.answers=data.answers||{};state.submitted=Boolean(data.submitted);state.index=Math.max(0,Math.min(state.items.length-1,Number(data.index)||0)); }
    catch { state.answers={};state.submitted=false;state.index=0; }
    state.review=false; renderPractice();
  }
  function resultLine(q,a) {
    if(!state.submitted || !auto(q)) return '';
    const right=isCorrect(q,a);
    const answer=q.kind==='match' ? q.words.map((w,i)=>w+'  '+q.meanings[q.correct[i]]).join('; ') : q.kind==='trap' ? q.correct+' � '+(q.explain||'Ki?m tra l?i nghia trong b? t?.') : q.correct;
    return `<div class="course-feedback ${right?'course-good':'course-bad'}" role="status"><strong>${right?'D�ng r?i':'C?n �n l?i'}</strong><p>D�p �n: ${esc(answer)}</p></div>`;
  }
  function renderPractice() {
    const q=current(); if(!q)return;
    const a=saved(); const total=state.items.length, done=state.items.filter(x=>answered(x,state.answers[x.id]||{})).length;
    $('practiceCount').textContent=`C�u ${state.index+1}/${total} � da l�m ${done}`;
    $('practiceBar').style.width=((state.index+1)/total*100)+'%';
    let input='';
    if(q.kind==='match') {
      const pairs=a.pairs||[];
      input=`<p class="course-hint">Ch?m m?t t?, r?i ch?m nghia tuong ?ng. C� th? ch?n l?i d? s?a.</p><div class="course-match">
        <div>${q.words.map((w,i)=>`<button type="button" data-word="${i}" class="course-choice ${state.selectedWord===i?'active':''} ${pairs[i]!==undefined?'paired':''}">${i+1}. ${esc(w)} ${pairs[i]!==undefined?' '+String.fromCharCode(65+Number(pairs[i])):''}</button>`).join('')}</div>
        <div>${q.meanings.map((m,i)=>`<button type="button" data-meaning="${i}" class="course-choice ${pairs.includes(i)?'paired':''}">${String.fromCharCode(65+i)}. ${esc(m)}</button>`).join('')}</div></div>`;
    } else if(q.kind==='trap') {
      input=`<div class="course-choices">${['d�ng','sai'].map(x=>`<button type="button" data-choice="${x}" class="course-choice ${a.choice===x?'active':''}">${x==='d�ng'?'D�ng':'Sai'}</button>`).join('')}</div><label class="course-label">Gi?i th�ch l?a ch?n c?a b?n<textarea data-field="explanation" rows="4" placeholder="Vi?t nghia d�ng v� ph�n bi?t hai t?...">${esc(a.explanation||'')}</textarea></label>`;
    } else if(q.kind==='pos') {
      input=`<label class="course-label">Ch?n lo?i t?<select data-field="choice"><option value="">Ch?n m?t lo?i t?</option>${['n.','v.','adj.','adv.','pron.','prep.','conj.','intj.','int.','det.','num.','phr.','phrase'].map(x=>`<option value="${x}" ${a.choice===x?'selected':''}>${x}</option>`).join('')}</select></label><label class="course-label">D?t m?t c�u d�ng t? n�y (gi�o vi�n duy?t)<textarea data-field="sentence" rows="4" placeholder="Vi?t c�u c?a b?n...">${esc(a.sentence||'')}</textarea></label>`;
    } else if(q.kind==='recall'||q.kind==='ipa'||q.kind==='coverage') {
      input=`${q.kind==='ipa'?`<button type="button" class="course-listen" data-speak="${esc(q.correct)}">?? Nghe ph�t �m Anh-M?</button>`:''}<label class="course-label">T? ti?ng Anh<input data-field="value" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(a.value||'')}" placeholder="Nh?p t? ho?c c?m t?"></label>${q.kind==='recall'?'<p class="course-hint">Ch? hoa v� ch? thu?ng d?u du?c ch?p nh?n.</p>':''}`;
    } else {
      input=`<label class="course-label">${q.kind==='dialogue'?'Nh?p h?i tho?i ho?c n?i dung b?n s? n�i':'Vi?t c�u tr? l?i'}<textarea data-field="value" rows="7" placeholder="Vi?t c�u tr? l?i c?a b?n; b�i n�i v� vi?t c?n gi�o vi�n nh?n x�t.">${esc(a.value||'')}</textarea></label><p class="course-hint">B�i n�y luu tr�n thi?t b? c?a b?n. Gi�o vi�n ch?m theo: d�ng nghia, d�ng lo?i t?, d�ng ng? c?nh v� y�u c?u l?p lu?n c?a level.</p>`;
    }
    $('practiceCard').innerHTML=`<article class="course-question"><div class="week-tag">${esc(state.topic.level)} � ${esc(state.topic.topic)} � ${esc(q.title)}</div><h3>C�u ${state.index+1}</h3><p class="course-prompt">${promptText(q.prompt)}</p>${input}${resultLine(q,a)}</article>`;
    $('practicePrev').disabled=state.index===0;
    $('practiceNext').disabled=state.index===total-1;
    $('practiceReveal').textContent=state.submitted?'Xem k?t qu?':'N?p b�i';
    $('practiceShuffle').hidden=!state.submitted;
    $('practiceReset').hidden=!state.submitted;
    $('practiceShuffle').textContent='L�m l?i c�u sai';
    $('practiceReset').textContent='L�m l?i to�n b?';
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
    if(missing>=0){state.index=missing;persist();renderPractice();$('practiceCard').insertAdjacentHTML('afterbegin','<p class="course-alert" role="alert">L�m c�u n�y tru?c khi n?p nh�.</p>');return;}
    state.submitted=true;persist();showSummary();
  }
  function showSummary(){
    const autoItems=state.items.filter(auto),correct=autoItems.filter(q=>isCorrect(q,state.answers[q.id]||{}));
    const open=state.items.filter(q=>!auto(q));
    const wrong=autoItems.filter(q=>!isCorrect(q,state.answers[q.id]||{}));
    $('practiceCard').innerHTML=`<section class="course-summary"><h3>Da n?p b�i � ${esc(state.topic.topic)}</h3><p><strong>${correct.length}/${autoItems.length}</strong> c�u t? ch?m d�ng � ${open.length} c�u n�i/vi?t ch? gi�o vi�n nh?n x�t.</p><p>Ti�u ch� b�i m?: d�ng t? d�ng nghia, d�ng lo?i t?, d�ng ng? c?nh v� tr? l?i d? y�u c?u c?a c?p d?.</p><div class="course-review-list">${state.items.map((q,i)=>`<button type="button" data-review="${i}" class="course-choice">${i+1}. ${esc(q.title)} � ${auto(q)?(isCorrect(q,state.answers[q.id]||{})?'D�ng':'C?n �n'):'Gi�o vi�n duy?t'}</button>`).join('')}</div><p>${wrong.length?'Ch?n "L�m l?i c�u sai" d? th? l?i nh?ng c�u t? ch?m chua d�ng.':'R?t t?t! C� th? xem l?i t?ng c�u ho?c chuy?n ch? d?.'}</p></section>`;
    $('practiceReveal').textContent='Xem k?t qu?'; $('practiceShuffle').hidden=!wrong.length;$('practiceReset').hidden=false;
    $('practiceCard').querySelectorAll('[data-review]').forEach(b=>b.addEventListener('click',()=>{state.index=Number(b.dataset.review);persist();renderPractice();}));
  }
  function retry(wrongOnly) {
    if(wrongOnly){const wrong=state.items.filter(q=>auto(q)&&!isCorrect(q,state.answers[q.id]||{}));wrong.forEach(q=>delete state.answers[q.id]);state.index=state.items.indexOf(wrong[0]);}
    else{state.answers={};state.index=0;}
    state.submitted=false;persist();renderPractice();
  }
  $('practiceSet').addEventListener('change',()=>filterPractice(state.topic?.level,$('practiceSet').value));
  $('practicePrev').addEventListener('click',practicePrev);
  $('practiceNext').addEventListener('click',practiceNext);
  $('practiceReveal').addEventListener('click',practiceToggle);
  $('practiceShuffle').addEventListener('click',()=>retry(true));
  $('practiceReset').addEventListener('click',()=>retry(false));
  return {filterPractice,practiceNext,practicePrev,practiceToggle};
}

