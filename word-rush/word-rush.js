'use strict';
const $ = id => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d');
const saveKey = 'word-rush-a0-v2';
const count = 30;
const halfway = count / 2;
let duration = 22, questions = [];
const floor = 667;
const spacing = 1050;
const widths = [1564,1456,1456,1456,1456,1564];
const obstacles = Array.from({length:count}, (_,i) => ({
  x:1050 + i*spacing + (i>=halfway ? 500 : 0),
  type:[0,1,2,0,2,1][i%6]
}));
let checkpoint;
let finish = obstacles.at(-1).x + 620;
const asset = path => {
  const image = new Image();
  image.src = path;
  return image;
};
const backgrounds = widths.map((_,i) => asset('A0_Rung_Hat_De/A0_Canh_0'+(i+1)+'.jpg'));
const map = [];
let mapWidth = 0;
function addScenery(scene, mirror=false){
  map.push({scene,mirror,left:mapWidth,width:widths[scene]});
  mapWidth+=widths[scene];
}
[0,1,2,3].forEach(scene=>addScenery(scene));
while(mapWidth+widths[4]+widths[5]<finish+700){
  addScenery(3,true);addScenery(2,true);
  addScenery(2);addScenery(3);
}
addScenery(4);addScenery(5);
finish = Math.max(finish,mapWidth - 460);
const extraTrack = Math.max(0,finish - obstacles.at(-1).x - 620);
obstacles.forEach((obstacle,i)=>{obstacle.x+=extraTrack*i/(count-1);});
checkpoint = obstacles[halfway-1].x + 470;
const props = ['Obstacle_Log','Obstacle_Puddle','Obstacle_Low_Stump','Rest_Water_Tap'].map(name => asset('A0_Components/A0_'+name+'.png'));
const hamster = asset('Golden Hamster Animation Sprite Sheet.png');
const reward = asset('Golden Chestnut in a Sage Burr.png');
let state = 'home', beforePause, dialogMode, index = 0, x = 120;
let seconds = duration, last = 0, elapsed = 0, jumpTime = 0, yJump = 0;
let answer, raf = 0;
const spriteBottom = [255,567,891,1210];
const spriteTop = [0,314,627,941];
const ready = image => image.complete && image.naturalWidth > 0;
function pick(arr, rnd){return arr[Math.floor(rnd()*arr.length)];}
function sample(arr, n, rnd){
  const pool = arr.slice(); const out=[];
  while(out.length<n && pool.length){
    const i = Math.floor(rnd()*pool.length);
    out.push(pool.splice(i,1)[0]);
  }
  return out;
}

function maskToken(tok){
  const letters = tok.replace(/[^A-Za-zÀ-ỹ]/g,"");
  if(letters.length<=2) return tok;
  // giữ ký tự không phải chữ cái (dấu nháy đơn...) ở nguyên vị trí
  const chars = tok.split("");
  let letterIdx=-1;
  const letterPositions=[];
  chars.forEach((c,i)=>{ if(/[A-Za-zÀ-ỹ]/.test(c)) letterPositions.push(i); });
  letterPositions.forEach((pos,idx)=>{
    if(idx!==0 && idx!==letterPositions.length-1) chars[pos]="_";
  });
  return chars.join("");
}
function maskWord(w){ return w.split(" ").map(maskToken).join(" "); }
function anagram(w, rnd){
  const letters = w.replace(/\s+/g,"").split("");
  let tries=0, out;
  do{
    out = shuffledArrLocal(letters, rnd).join("");
    tries++;
  }while(out.toLowerCase()===letters.join("").toLowerCase() && tries<6);
  return out.toUpperCase().split("").join(" ");
}
function shuffledArrLocal(arr, rnd){
  const a=arr.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
function normalizeAns(s){
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"")
    .replace(/['’.]/g,"").replace(/\s+/g," ").trim();
}

/* =================== SINH CÂU HỎI THEO ĐỘ KHÓ =================== */
// Trả về {kind, prompt, sub, options?, correctIndex?, correctText?, meta}
function genQuestion(levelKey, item, pool, difficultyTier, rnd){
  const others = pool.filter(w=>w.w!==item.w);

  function meaningMC(){
    const distractors = sample(others.filter(o=>o.vi!==item.vi), 3, rnd);
    const opts = shuffledArrLocal([item, ...distractors], rnd);
    return {
      kind:"mc",
      qtag:"Chọn nghĩa đúng",
      prompt:`“${item.w}” nghĩa là gì?`,
      sub: item.ipa ? `IPA: ${item.ipa}` : "",
      options: opts.map(o=>o.vi),
      correctIndex: opts.findIndex(o=>o.w===item.w),
    };
  }
  function ipaToWord(){
    if(!item.ipa) return meaningMC();
    const sameLenish = others.filter(o=>o.pos===item.pos);
    const base = sameLenish.length>=3? sameLenish : others;
    const distractors = sample(base.filter(o=>o.w!==item.w),3,rnd);
    const opts = shuffledArrLocal([item, ...distractors], rnd);
    return {
      kind:"mc",
      qtag:"Nghe phiên âm, chọn từ",
      prompt:`Từ nào có phiên âm ${item.ipa||"(không rõ)"} ?`,
      sub:`Gợi ý nghĩa: ${item.vi}`,
      options: opts.map(o=>o.w),
      correctIndex: opts.findIndex(o=>o.w===item.w),
    };
  }
  function fillBlank(){
    return {
      kind:"type",
      qtag:"Điền chữ còn thiếu",
      prompt:`Từ có nghĩa “${item.vi}”, gợi ý chính tả:`,
      sub:`${maskWord(item.w)}  (${item.pos||""})`,
      correctText:item.w,
    };
  }
  function anagramQ(){
    const hasSpace = item.w.includes(" ");
    if(hasSpace || item.w.length < 3) return fillBlank();
    return {
      kind:"type",
      qtag:"Giải mã chữ xáo trộn",
      prompt:`Sắp xếp lại các chữ cái sau thành 1 từ đúng nghĩa “${item.vi}”:`,
      sub: anagram(item.w, rnd),
      correctText:item.w,
    };
  }
  function oddOneOut(){
    const otherTopic = pick([...new Set(others.filter(o=>o.t!==item.t).map(o=>o.t))],rnd);
    const sameTopic = others.filter(o=>o.t===otherTopic);
    const diffTopic = sameTopic;
    if(sameTopic.length<3 || diffTopic.length<1) return meaningMC();
    const group = sample(sameTopic,3,rnd);
    const odd = item; // item là từ "lạc loài" vì khác chủ đề với 3 từ kia
    const opts = shuffledArrLocal([odd,...group], rnd);
    return {
      kind:"mc",
      qtag:"Tìm từ lạc loài",
      prompt:"4 từ dưới đây, từ nào không cùng nhóm chủ đề với 3 từ còn lại?",
      sub: opts.map(o=>o.w).join("  •  "),
      options: opts.map(o=>`${o.w} (${o.vi})`),
      correctIndex: opts.findIndex(o=>o.w===odd.w),
      hideDefaultRender:true,
    };
  }
  function trueFalseTrap(){
    const isTrue = rnd()<0.5;
    const fakeMeaning = pick(others.filter(o=>normalizeAns(o.vi)!==normalizeAns(item.vi)),rnd).vi;
    const shownMeaning = isTrue? item.vi : fakeMeaning;
    return {
      kind:"tf",
      qtag:"Bẫy nghĩa — Đúng hay Sai?",
      prompt:`“${item.w}” có nghĩa là “${shownMeaning}”.`,
      sub:"Chọn Đúng hoặc Sai",
      correctBool:isTrue,
      revealText: isTrue? null : `Nghĩa đúng của “${item.w}” là “${item.vi}”.`,
    };
  }
  function viToEnTyped(){
    return {
      kind:"type",
      qtag:"Dịch ngược — không gợi ý chữ cái",
      prompt:`Từ tiếng Anh nào có nghĩa là “${item.vi}”?`,
      sub:`(${item.pos||""})`,
      correctText:item.w,
      hardType:true,
    };
  }
  function closeDistractorsMC(){
    const samePos = others.filter(o=>o.pos===item.pos && o.t===item.t);
    const base = samePos.length>=3? samePos : others.filter(o=>o.pos===item.pos);
    const pickBase = base.length>=3? base: others;
    const distractors = sample(pickBase.filter(o=>o.vi!==item.vi),3,rnd);
    const opts = shuffledArrLocal([item,...distractors],rnd);
    return {
      kind:"mc",
      qtag:"Bẫy nghĩa gần giống",
      prompt:`“${item.w}” (${item.pos||""}) — nghĩa chính xác nhất?`,
      sub:item.ipa||"",
      options:opts.map(o=>o.vi),
      correctIndex:opts.findIndex(o=>o.w===item.w),
    };
  }

  const bank = {
    1:[meaningMC, ipaToWord],
    2:[fillBlank, ipaToWord],
    3:[anagramQ, oddOneOut],
    4:[trueFalseTrap, viToEnTyped],
    5:[closeDistractorsMC, viToEnTyped, anagramQ],
  };
  const fns = bank[difficultyTier] || bank[1];
  return pick(fns, rnd)();
}

function tierForPosition(i, count){
  const p = i/count;
  if(p<=0.2) return 1;
  if(p<=0.4) return 2;
  if(p<=0.6) return 3;
  if(p<=0.8) return 4;
  return 5;
}
function timeForTier(tier, isBoss){
  const base = {1:22,2:19,3:17,4:14,5:12}[tier];
  return isBoss? base-2 : base;
}



function readSave(){
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey));
    if(saved && [0, halfway, count].includes(saved.progress) &&
       Array.isArray(saved.questions) && saved.questions.length === count &&
       saved.questions.every(q=>q && typeof q.prompt==='string' && typeof q.answer==='string' && Number.isFinite(q.time)
         && (q.kind==='type' || (Array.isArray(q.options) && q.options.includes(q.answer))))) return saved;
  } catch {}
  return null;
}
function save(progress){
  try { localStorage.setItem(saveKey,JSON.stringify({progress,questions})); } catch {}
}
function updateHome(){
  const progress=readSave()?.progress;
  $('saved').textContent = progress===halfway ? 'Đã lưu tại vòi nước · chặng 2/2' :
    progress===count ? 'Đã hoàn thành A0 · có thể chơi lại' : '';
}
function setProgress(){
  $('progress').textContent = index+' / '+count+' chướng ngại';
}
function setClock(){
  $('clock').firstElementChild.style.transform = 'scaleX('+Math.max(0,seconds/duration)+')';
  const value = Math.ceil(seconds);
  $('clock').setAttribute('aria-valuenow',value);
  $('remaining').textContent = value+' giây';
}

function buildQuestions(){
  const unique = [...new Map(WORD_RUSH_A0.filter(item=>item.w && item.vi && item.t).map(item=>[normalizeAns(item.w),item])).values()];
  return shuffledArrLocal(unique,Math.random).slice(0,count).map((item,i)=>{
    const tier=tierForPosition(i+1,count);
    const pool=[item,...unique.filter(other=>other!==item && normalizeAns(other.vi)!==normalizeAns(item.vi))];
    const q=genQuestion('A0',item,pool,tier,Math.random);
    const options=q.kind==='tf'?['Đúng','Sai']:q.options;
    const answer=q.kind==='type'?q.correctText:q.kind==='tf'?(q.correctBool?'Đúng':'Sai'):options[q.correctIndex];
    return {...q,options:options&&[...new Map(options.map(label=>[normalizeAns(label),label===answer?answer:label])).values()],answer,time:timeForTier(tier,false)};
  });
}
function ask(){
  state = 'question';
  const q = questions[index];
  answer = q.answer;
  duration = q.time;
  $('clock').setAttribute('aria-valuemax',duration);
  $('question-kind').textContent=q.qtag;
  $('question').textContent = q.prompt;
  $('question-sub').textContent = q.sub || '';
  $('feedback').replaceChildren();
  if(q.kind==='type'){
    const form=document.createElement('form');
    const input=document.createElement('input');
    input.type='text'; input.required=true; input.autocomplete='off'; input.spellcheck=false;
    input.placeholder='Nhập từ tiếng Anh'; input.setAttribute('aria-label','Câu trả lời');
    const button=document.createElement('button');
    button.type='submit'; button.textContent='Gửi';
    form.onsubmit=event=>{event.preventDefault();if(input.value.trim()) choose(input.value);};
    form.append(input,button);
    $('choices').replaceChildren(form);
  }else{
    $('choices').replaceChildren(...q.options.map(label => {
      const button=document.createElement('button');
      button.type='button'; button.textContent=label; button.onclick=()=>choose(label);
      return button;
    }));
  }
  seconds = duration;
  setClock();
  $('quiz').hidden = false;
  $('choices').querySelector('input,button')?.focus({preventScroll:true});
}
function choose(label){
  if(state!=='question') return;
  if(label===null || normalizeAns(label)!==normalizeAns(answer)){
    state='retry';
    $('feedback').textContent = (label===null?'Hết giờ. ':'Chưa đúng. ')+'Đáp án là “'+answer+'”.';
    for(const control of $('choices').querySelectorAll('button,input')) control.disabled=true;
    const retry = document.createElement('button');
    retry.type='button';
    retry.textContent='Thử lại';
    retry.onclick=ask;
    $('feedback').append(retry);
    retry.focus({preventScroll:true});
    return;
  }
  $('quiz').hidden=true;
  jumpTime=0;
  state='jump';
  syncGameAudio();
  jumpSound.currentTime=0;
  playAudio(jumpSound);
}
function openPrompt(mode, title, confirm, cancel='Trang chủ'){
  dialogMode=mode;
  $('prompt-title').textContent=title;
  $('confirm').textContent=confirm;
  $('cancel').textContent=cancel;
  $('confirm').disabled=false;
  $('prompt').showModal();
  $('confirm').focus();
}
function pause(){
  if(!['run','question','retry','jump','finishRun'].includes(state)) return;
  beforePause=state;
  state='paused';
  syncGameAudio();
  openPrompt('pause','Bạn muốn chạy tiếp không?','Tiếp tục');
}
function goHome(){
  state='home';
  syncGameAudio();
  if(document.fullscreenElement) document.exitFullscreen()?.catch(()=>{});
  if($('prompt').open) $('prompt').close();
  cancelAnimationFrame(raf);
  raf=0;
  $('play').hidden=true;
  $('home').hidden=false;
  updateHome();
  $('start').focus();
}
$('pause').onclick=pause;
$('confirm').onclick=()=>{
  if(dialogMode==='next'){
    $('prompt-title').textContent='Ải A1 đang chuẩn bị. Bạn có thể chơi lại Rừng Hạt Dẻ.';
    $('confirm').textContent='Chơi lại A0';
    dialogMode='replay';
    return;
  }
  $('prompt').close();
  if(dialogMode==='replay'){start(true);return;}
  state=dialogMode==='pause'?beforePause:'run';
};
$('cancel').onclick=goHome;
$('prompt').addEventListener('cancel',event=>{
  event.preventDefault();
  if(dialogMode==='pause' || dialogMode==='checkpoint') $('confirm').click();
  else goHome();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});
function start(replay=false){
  enableEffectsGain();
  const saved = replay ? null : readSave();
  const resume = saved?.progress === halfway;
  questions = resume ? saved.questions : buildQuestions();
  index = resume ? halfway : 0;
  save(index);
  x=index===halfway ? checkpoint : 120;
  yJump=0;
  elapsed=0;
  last=0;
  $('quiz').hidden=true;
  $('status').textContent='';
  $('home').hidden=true;
  $('play').hidden=false;
  state='run';
  syncGameAudio();
  setProgress();
  $('pause').focus();
  cancelAnimationFrame(raf);
  raf=requestAnimationFrame(frame);
}
$('start').onclick=()=>{
  start();
  document.documentElement.requestFullscreen?.()?.catch(()=>{});
};
function draw(){
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
  }
  const scale=h/941, worldWidth=w/scale;
  const camera=Math.max(0,Math.min(mapWidth-worldWidth,x-worldWidth*.24));
  ctx.setTransform(dpr*scale,0,0,dpr*scale,-camera*dpr*scale,0);
  ctx.fillStyle='#b5d8ea';
  ctx.fillRect(camera,0,worldWidth,941);
  for(const tile of map){
    const image=backgrounds[tile.scene];
    if(tile.left+tile.width<=camera || tile.left>=camera+worldWidth || !ready(image)) continue;
    ctx.save();
    if(tile.mirror){
      ctx.translate(tile.left+tile.width,0);
      ctx.scale(-1,1);
      ctx.drawImage(image,0,0,tile.width+.5,941);
    }else ctx.drawImage(image,tile.left,0,tile.width+.5,941);
    ctx.restore();
  }
  function drawProp(image,at,width){
    if(!ready(image)||at+width<camera||at-width>camera+worldWidth) return;
    const height=width*image.naturalHeight/image.naturalWidth;
    ctx.drawImage(image,at-width/2,floor-height,width,height);
  }
  obstacles.forEach(o=>drawProp(props[o.type],o.x,[145,156,115][o.type]));
  drawProp(props[3],checkpoint,134);
  drawProp(reward,finish+65,96);
  if(ready(hamster)){
    const pose=state==='paused'?beforePause:state;
    const row=pose==='jump'?2:pose==='done'?3:['run','finishRun'].includes(pose)?1:0;
    const cell=Math.floor(elapsed*(row===1?11:6))%4;
    const sx=Math.round(cell*313.5), sw=Math.round((cell+1)*313.5)-sx;
    const sh=spriteBottom[row]-spriteTop[row];
    const size=0.64;
    const spriteScale = hamster.naturalWidth / 1254;
    ctx.drawImage(hamster,sx*spriteScale,spriteTop[row]*spriteScale,sw*spriteScale,sh*spriteScale,x-sw*size/2,floor-sh*size-yJump,sw*size,sh*size);
  }
}
function frame(now){
  const dt=last?Math.min(.05,(now-last)/1000):0;
  last=now;
  if(!['paused','checkpoint'].includes(state)) elapsed+=dt;
  if(state==='run'){
    const stop=obstacles[index].x-186;
    x=Math.min(stop,x+230*dt);
    if(x>=stop) ask();
  }else if(state==='question'){
    seconds=Math.max(0,seconds-dt);
    setClock();
    if(seconds===0) choose(null);
  }else if(state==='jump'){
    jumpTime+=dt;
    const p=Math.min(1,jumpTime/.72);
    x=obstacles[index].x-186+340*p;
    yJump=172*Math.sin(Math.PI*p);
    if(p===1){
      index++;
      yJump=0;
      setProgress();
      if(index===halfway){
        save(halfway);
        state='checkpoint';
        x=checkpoint;
        openPrompt('checkpoint','Hamster đã tới vòi nước. Chạy tiếp chặng 2 nhé?','Chạy tiếp');
      }else state=index===count?'finishRun':'run';
    }
  }else if(state==='finishRun'){
    x=Math.min(finish,x+275*dt);
    if(x===finish){
      state='done';
      save(count);
      $('status').textContent='Đã vượt 30 chướng ngại và nhận hạt dẻ vàng.';
      openPrompt('next','Đã qua ải A0! Sang ải A1 luôn không?','Sang ải A1');
    }
  }
  syncGameAudio();
  draw();
  if(state!=='home') raf=requestAnimationFrame(frame);
}
updateHome();

const levelFan = document.querySelector('.wr-level-fan');
const fanCards = [...levelFan.querySelectorAll('.wr-level-card')];
function rotateLevelCards(direction){
  for(const card of fanCards){
    const slot = Number(card.dataset.fanSlot);
    card.dataset.fanSlot = (slot + direction + 7) % 5 - 2;
  }
}
$('wr-prev').onclick = () => rotateLevelCards(1);
$('wr-next').onclick = () => rotateLevelCards(-1);
for(const card of fanCards.filter(card => card.id !== 'start')){
  card.onclick = () => rotateLevelCards(-Number(card.dataset.fanSlot));
}
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  setInterval(() => {
    if(state === 'home' && !document.hidden && !$('home').matches(':hover, :focus-within')) rotateLevelCards(-1);
  },3000);
}
const musicKey = 'word-rush-music-muted';
function makeAudio(name,volume,loop=false){
  const audio = new Audio(new URL('audio/'+name, document.baseURI).href);
  audio.preload = 'none';
  audio.volume = volume;
  audio.loop = loop;
  return audio;
}
const music = makeAudio('background-music.mp3',.10,true);
const runningSound = makeAudio('run.wav',1,true);
const jumpSound = makeAudio('jump.wav',1);
let effectsContext;
function enableEffectsGain(){
  if(!effectsContext){
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if(!AudioEngine) return;
    effectsContext = new AudioEngine();
    const gain = effectsContext.createGain();
    gain.gain.value = 3;
    gain.connect(effectsContext.destination);
    for(const effect of [runningSound,jumpSound]){
      effectsContext.createMediaElementSource(effect).connect(gain);
    }
  }
  if(effectsContext.state === 'suspended') effectsContext.resume().catch(()=>{});
}
let musicMuted = false;
try { musicMuted = localStorage.getItem(musicKey)==='true'; } catch {}
let musicActive = false, runningActive = false;
function playAudio(audio){ audio.play().catch(()=>{}); }
function syncGameAudio(){
  const visible = !document.hidden;
  const shouldPlayMusic = visible && !musicMuted && !['home','paused','done'].includes(state);
  const shouldRun = visible && (state==='run' || state==='finishRun');
  if(shouldPlayMusic!==musicActive){
    musicActive=shouldPlayMusic;
    if(musicActive) playAudio(music);
    else music.pause();
  }
  if(shouldRun!==runningActive){
    runningActive=shouldRun;
    if(runningActive) playAudio(runningSound);
    else runningSound.pause();
  }
  if(!visible || state==='home' || state==='paused') jumpSound.pause();
}
const musicButton = $('wr-music');
function updateMusicButton(){
  musicButton.textContent = musicMuted ? 'Bật nhạc nền' : 'Tắt nhạc nền';
}
musicButton.onclick = () => {
  musicMuted = !musicMuted;
  try { localStorage.setItem(musicKey,String(musicMuted)); } catch {}
  updateMusicButton();
  syncGameAudio();
};
updateMusicButton();
document.addEventListener('visibilitychange',syncGameAudio);
