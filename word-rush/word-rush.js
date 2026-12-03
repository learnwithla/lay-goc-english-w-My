'use strict';
const $ = id => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d');
const saveKey = 'word-rush-a0-v1';
const duration = 22;
const count = 20;
const floor = 667;
const spacing = 1050;
const widths = [1564,1456,1456,1456,1456,1564];
const obstacles = Array.from({length:count}, (_,i) => ({
  x:1050 + i*spacing + (i>=10 ? 500 : 0),
  type:[0,1,2,0,2,1][i%6]
}));
let checkpoint;
let finish = obstacles[19].x + 620;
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
const extraTrack = Math.max(0,finish - obstacles[19].x - 620);
obstacles.forEach((obstacle,i)=>{obstacle.x+=extraTrack*i/19;});
checkpoint = obstacles[9].x + 470;
const props = ['Obstacle_Log','Obstacle_Puddle','Obstacle_Low_Stump','Rest_Water_Tap'].map(name => asset('A0_Components/A0_'+name+'.png'));
const hamster = asset('Golden Hamster Animation Sprite Sheet.png');
const reward = asset('Golden Chestnut in a Sage Burr.png');
let state = 'home', beforePause, dialogMode, index = 0, x = 120;
let seconds = duration, last = 0, elapsed = 0, jumpTime = 0, yJump = 0;
let answer, raf = 0;
const spriteBottom = [255,567,891,1210];
const spriteTop = [0,314,627,941];
const ready = image => image.complete && image.naturalWidth > 0;
const normalize = word => word.trim().toLocaleLowerCase('vi').replace(/[.;,!?]+$/,'');
const shuffle = items => {
  const result = [...items];
  for(let i=result.length-1;i>0;i--){
    const j = Math.floor(Math.random()*(i+1));
    [result[i],result[j]] = [result[j],result[i]];
  }
  return result;
};
const topics = Map.groupBy(WORD_RUSH_A0, item => item.t);
function readSave(){
  try { return localStorage.getItem(saveKey); } catch { return null; }
}
function save(progress){
  try { localStorage.setItem(saveKey,progress); } catch {}
}
function updateHome(){
  $('saved').textContent = readSave()==='10' ? 'Đã lưu tại vòi nước · chặng 2/2' :
    readSave()==='20' ? 'Đã hoàn thành A0 · có thể chơi lại' : '';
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
function makeQuestion(position){
  const pool = [...topics.values()][position%topics.size];
  const item = pool[(Math.floor(position/topics.size)*7 + position%topics.size)%pool.length];
  const reverse = position>=10 && position%2===1;
  const key = reverse ? 'w' : 'vi';
  const pivot = item[key];
  const seen = new Set([normalize(pivot)]);
  const distractors = [];
  for(const candidate of shuffle(pool)){
    const label = candidate[key];
    if(normalize(candidate.w)===normalize(item.w) || !label || seen.has(normalize(label))) continue;
    if(normalize(candidate.vi)===normalize(item.vi)) continue;
    seen.add(normalize(label));
    distractors.push(label);
    if(distractors.length===2) break;
  }
  return {prompt:reverse ? 'Từ nào có nghĩa là “'+item.vi+'”?' : '“'+item.w+'” nghĩa là gì?', options:shuffle([pivot,...distractors]), answer:pivot};
}
function ask(){
  state = 'question';
  const q = makeQuestion(index);
  answer = q.answer;
  $('question').textContent = q.prompt;
  $('feedback').replaceChildren();
  $('choices').replaceChildren(...q.options.map(label => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.onclick = () => choose(label);
    return button;
  }));
  seconds = duration;
  setClock();
  $('quiz').hidden = false;
  $('choices').firstElementChild.focus({preventScroll:true});
}
function choose(label){
  if(state!=='question') return;
  if(label!==answer){
    state='retry';
    $('feedback').textContent = (label===null?'Hết giờ. ':'Chưa đúng. ')+'Đáp án là “'+answer+'”.';
    for(const button of $('choices').children) button.disabled=true;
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
  openPrompt('pause','Bạn muốn chạy tiếp không?','Tiếp tục');
}
function goHome(){
  state='home';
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
  index=!replay && readSave()==='10' ? 10 : 0;
  x=index===10 ? checkpoint : 120;
  yJump=0;
  elapsed=0;
  last=0;
  $('quiz').hidden=true;
  $('status').textContent='';
  $('home').hidden=true;
  $('play').hidden=false;
  state='run';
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
      if(index===10){
        save(10);
        state='checkpoint';
        x=checkpoint;
        openPrompt('checkpoint','Hamster đã tới vòi nước. Chạy tiếp chặng 2 nhé?','Chạy tiếp');
      }else state=index===count?'finishRun':'run';
    }
  }else if(state==='finishRun'){
    x=Math.min(finish,x+275*dt);
    if(x===finish){
      state='done';
      save(20);
      $('status').textContent='Đã vượt 20 chướng ngại và nhận hạt dẻ vàng.';
      openPrompt('next','Đã qua ải A0! Sang ải A1 luôn không?','Sang ải A1');
    }
  }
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
