'use strict';
const $ = id => document.getElementById(id);
const canvas = $('scene'), ctx = canvas.getContext('2d');

const levels={
 'B1+':{name:'Trạm Vũ Trụ Hạt Dẻ',count:70,checkpoints:[10,20,30,40,50,60],floor:640,reward:'lời chào từ alien'},
 B1:{name:'Thành Phố Trên Mây',count:60,checkpoints:[12,24,36,48],floor:690,reward:'rương kho báu'},
 A0:{name:'Rừng Hạt Dẻ',count:30,checkpoints:[15],floor:667,words:WORD_RUSH_A0,reward:'hạt dẻ vàng'},
 A2:{name:'Đảo Hải Đăng',count:50,checkpoints:[12,25,38],floor:790,reward:'tôm hùm'},
 A1:{name:'Phố Chợ Cuối Tuần',count:40,checkpoints:[12,26],floor:734,words:WORD_RUSH_A1,reward:'bánh croissant vàng'}
};
let level='A0', count=30, floor=667, duration=22, questions=[];
let backgrounds,map,mapWidth,obstacles,checkpoints,finish,props,hamster,reward;
const assetCache=new Map();
function asset(path){
 if(!assetCache.has(path)){const img=new Image();img.src=path;assetCache.set(path,img);}
 return assetCache.get(path);
}
function configureLevel(key){
 level=key;
 ({count,floor}=levels[key]);
 const city=key==='A1', island=key==='A2', sky=key==='B1', space=key==='B1+';
 const widths=space?[1580,1488,1488,1488,1488,1488,1580]:sky?[1580,1488,1488,1488,1580]:island?[1580,1488,1488,1580]:city?[1800,1800,2100,2100,2100,2100]:[1564,1456,1456,1456,1456,1564];
 backgrounds=widths.map((_,i)=>asset(space?'b1plus/scene-0'+(i+1)+'.jpg':sky?'b1/scene-0'+(i+1)+'.jpg':island?'a2/scene-0'+(i+1)+'.jpg':city?'a1/scene-0'+(i+1)+'.jpg':'A0_Rung_Hat_De/A0_Canh_0'+(i+1)+'.jpg'));
 map=[];mapWidth=0;
 function tile(scene,mirror=false,width=widths[scene]){
   map.push({scene,mirror,left:mapWidth,width,fullWidth:widths[scene]});
   mapWidth+=width;
 }
 if(city||island||sky||space){
   const sceneCounts=space?Array(7).fill(10):sky?[12,12,12,12,12]:island?[12,13,13,12]:[6,6,7,7,7,7];
   const spacing=1220;
   let position=1050;
   const skyObstacles=[[0,3,4],[1,3,2],[2,5,0],[3,5,6],[0,2,3]];
   obstacles=[];
   for(const [scene,total] of sceneCounts.entries()){
     for(let i=0;i<total;i++){
       obstacles.push({x:position,type:space?(scene+i)%6:sky?skyObstacles[scene][i%3]:(scene+i)%(island?6:3)});
       position+=spacing+(levels[key].checkpoints.includes(obstacles.length)?500:0);
     }
     const end=scene===sceneCounts.length-1?obstacles.at(-1).x+1040:position-spacing/2;
     let mirror=false;
     while(mapWidth<end){
       tile(scene,mirror,Math.min(widths[scene],end-mapWidth));
       mirror=!mirror;
     }
   }
   finish=mapWidth-420;
   props=Array.from({length:space?6:sky?8:island?6:5},(_,i)=>asset((space?'b1plus':sky?'b1':island?'a2':'a1')+'/prop-0'+(i+1)+'.png'));
 }else{
   obstacles=Array.from({length:count},(_,i)=>({x:1050+i*1050+(i>=15?500:0),type:[0,1,2,0,2,1][i%6]}));
   [0,1,2,3].forEach(i=>tile(i));
   while(mapWidth+widths[4]+widths[5]<obstacles.at(-1).x+1320){tile(3,true);tile(2,true);tile(2);tile(3);}
   tile(4);tile(5);
   finish=Math.max(obstacles.at(-1).x+620,mapWidth-460);
   const extra=finish-obstacles.at(-1).x-620;
   obstacles.forEach((o,i)=>{o.x+=extra*i/(count-1);});
   props=['Obstacle_Log','Obstacle_Puddle','Obstacle_Low_Stump','Rest_Water_Tap'].map(n=>asset('A0_Components/A0_'+n+'.png'));
 }
 hamster=asset(space?'b1plus/hamster.png':sky?'b1/hamster.png':island?'a2/hamster.png':city?'a1/hamster.png':'Golden Hamster Animation Sprite Sheet.png');
 reward=asset(space?'b1plus/alien.png':sky?'b1/chest.png':island?'a2/lobster.png':city?'a1/croissant.png':'Golden Chestnut in a Sage Burr.png');
 checkpoints=new Map(levels[key].checkpoints.map(i=>[i,obstacles[i-1].x+470]));
}
let state = 'home', beforePause, dialogMode, index = 0, x = 120;
let seconds = duration, last = 0, elapsed = 0, jumpTime = 0, yJump = 0;
let answer, raf = 0, waterTime = 0, restTime = 0, sips = 0;
const restDuration=3;
const spriteBottom = [255,567,891,1210];
const spriteTop = [0,314,627,941];
const ready = image => image.complete && image.naturalWidth > 0;

function normalizeAns(s){return s.trim().toLowerCase().normalize('NFKC').replace(/[‘’]/g,"'").replace(/[‐‑]/g,'-').replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ')}
const posOf=o=>(o.pos||'').split(/[., /]/)[0];
const alternates=[
 ['sock','socks'],['motorbike','motorbikes','motorcycle','motorcycles'],['bicycle','bicycles','bike','bikes'],
 ['movie','film'],['store','shop'],['pants','trousers'],['sneakers','trainers'],['color','colour'],
 ['favorite','favourite'],['gray','grey'],['center','centre'],['neighbor','neighbour'],['neighborhood','neighbourhood'],
 ['sofa','couch'],['flat','apartment'],['elevator','lift'],['trash','rubbish','garbage'],
 ['airplane','aeroplane'],['mum','mom'],['sales assistant','shop assistant'],
 ['shoe','shoes'],['boot','boots'],['egg','eggs'],['man','men'],['woman','women'],
 ['child','children'],['foot','feet'],['tooth','teeth'],['mouse','mice'],
 ['theater','theatre'],['movie theater','cinema'],['pharmacy','drugstore','chemist'],
 ['fridge','refrigerator'],['tv','television'],['program','programme'],['vacation','holiday'],
 ['cellphone','cell phone','mobile phone'],['sweater','jumper'],['cookie','biscuit'],
 ['truck','lorry'],['return ticket','round-trip ticket','round trip ticket']
];
const aliases=new Map(alternates.flatMap(g=>g.map(w=>[w,g])));
const basicAliases=new Map(basicAlternateGroups.flatMap(([pos,...words])=>words.map(word=>[pos+'|'+word,words])));
const glossIndex=new Map();
for(const w of [...WORD_RUSH_A0,...WORD_RUSH_A1]){
 if(!w.w||!w.vi)continue;
 const key=posOf(w)+'|'+normalizeAns(w.vi);
 if(!glossIndex.has(key))glossIndex.set(key,[]);
 glossIndex.get(key).push(w.w);
}
function acceptedAnswers(item){
 const key=posOf(item)+'|'+normalizeAns(item.vi);
 return [...new Set((glossIndex.get(key)||[item.w]).flatMap(w=>{
   w=normalizeAns(w);
   if((w==='bike'||w==='bikes')&&!/^xe đạp([;,/]|$)/i.test(item.vi))return [w];
   return [...(aliases.get(w)||[w]),...(basicAliases.get(posOf(item)+'|'+w)||[])];
 }))];
}
function sameSense(a,b){
 const keys=normalizeAns(a.vi).split(/\s*[,;/]\s*/);
 return normalizeAns(b.vi).split(/\s*[,;/]\s*/).some(s=>keys.includes(s))
   || acceptedAnswers(a).includes(normalizeAns(b.w));
}
function shuffled(items){
 const result=[...items];
 for(let i=result.length-1;i>0;i--){const k=Math.floor(Math.random()*(i+1));[result[i],result[k]]=[result[k],result[i]];}
 return result;
}
function domain(t=''){
 t=t.toLowerCase();
 for(const [name,pattern] of [['food',/food|restaurant|drink/],['clothes',/clothes|appearance/],
 ['places',/city|town|neighbou|transport|direction|travel|places/],['home',/home|house|furniture/],
 ['time',/time|weekend|frequen|habit|routine/],['people',/people|family|introduc|greet/],
 ['health',/health|body|face/]])if(pattern.test(t))return name;
 return t;
}
function makeQuestion(item,pool,i){
 const reverse=i%3===1, key=reverse?'w':'vi';
 const choices=[];
 for(const o of shuffled(pool)){
  if(o===item||posOf(o)!==posOf(item)||domain(o.t)!==domain(item.t)||sameSense(item,o))continue;
  if(sameSense(o,item)||choices.some(d=>sameSense(d,o)||sameSense(o,d)||normalizeAns(d[key])===normalizeAns(o[key])))continue;
  choices.push(o);
  if(choices.length===3)break;
 }
 if(i%4===3||choices.length<2){
  const wordCount=item.w.trim().split(/\s+/).length;
  return {
   kind:'type',qtag:wordCount===1?'Nhập từ tiếng Anh':'Nhập cụm từ tiếng Anh',
   prompt:'Viết tiếng Anh cho nghĩa “'+item.vi+'”.',
   sub:wordCount===1?'Nhập từ phù hợp.':'Nhập cụm từ phù hợp.',
   answer:item.w,accepted:acceptedAnswers(item),time:22
  };
 }
 return {kind:'mc',qtag:reverse?'Chọn từ tiếng Anh':'Chọn nghĩa đúng',
  prompt:reverse?'Từ nào có nghĩa “'+item.vi+'”?':'“'+item.w+'” nghĩa là gì?',
  sub:'',answer:item[key],accepted:[normalizeAns(item[key])],options:shuffled([item[key],...choices.map(o=>o[key])]),time:18};
}
function answersForQuestion(q,key=level){
 if(q.kind!=='type')return [normalizeAns(q.answer)];
 const word=normalizeAns(q.answer);
 const variants=contextualAlternates[key]?.[word] ??
   (key==='B1+'?contextualAlternates.B1[word]:null) ?? [];
 const item=levels[key].words?.find(entry=>normalizeAns(entry.w)===word);
 return [...new Set([word,...q.accepted,...variants,...(item?acceptedAnswers(item):[])].map(normalizeAns))];
}
function buildQuestions(key=level){
 if(key==='A2'||key==='B1'||key==='B1+'){
  const source=key==='A2'?WORD_RUSH_A2:key==='B1'?WORD_RUSH_B1:WORD_RUSH_B1PLUS;
  const bank=source.map(([word,meaning,sentence,...distractors])=>({
   ...(distractors.length?{options:shuffled([word,...distractors.filter(option=>normalizeAns(option)!==normalizeAns(word))])}:{}),
   kind:distractors.length?'mc':'type', qtag:distractors.length?(sentence.includes('___')?'Chọn đáp án phù hợp':'Suy luận từ tình huống'):'Điền từ hoặc cụm từ còn thiếu',
   prompt:sentence, sub:sentence.includes('___')?'Nghĩa của phần cần điền: '+meaning:'Dựa vào thông tin trong tình huống để chọn đáp án.',
   explanation:sentence.includes('___')?'':meaning,
   answer:word,
   accepted:[normalizeAns(word)],
   time:key==='B1+'?32:25
  }));
  const boundaries=[0,...levels[key].checkpoints,levels[key].count];
  return boundaries.slice(1).flatMap((end,i)=>shuffled(bank.slice(boundaries[i],end)));
 }
 const pool=[...new Map(levels[key].words.filter(o=>o.w?.trim()&&o.vi?.trim()).map(o=>[normalizeAns(o.w),o])).values()];
 const seen=new Set(), seenGlosses=new Set(), result=[];
 for(const item of shuffled(pool)){
  const group=acceptedAnswers(item);
  const gloss=normalizeAns(item.vi);
  if(seenGlosses.has(gloss)||group.some(w=>seen.has(w)))continue;
  seenGlosses.add(gloss);
  group.forEach(w=>seen.add(w));
  result.push(makeQuestion(item,pool,result.length));
  if(result.length===levels[key].count)break;
 }
 return result;
}

function readSave(key=level){
 try{return JSON.parse(localStorage.getItem('word-rush-'+key.toLowerCase()+'-v3'));}catch{return null;}
}
function save(progress){
 try{localStorage.setItem('word-rush-'+level.toLowerCase()+'-v3',JSON.stringify({progress,questions,questionRevision:2}));}catch{}
}
function updateHome(){
 $('saved').textContent=Object.keys(levels).map(key=>{
   const progress=readSave(key)?.progress;
   return levels[key].checkpoints.includes(progress)?key+' · Đã lưu sau câu '+progress:'';
 }).filter(Boolean).join('  |  ');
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
    input.placeholder=q.prompt.includes('___')?'Nhập phần còn thiếu':q.qtag; input.setAttribute('aria-label','Câu trả lời');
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
  const q=questions[index];
  const accepted=answersForQuestion(q);
  if(label===null || !accepted.includes(normalizeAns(label))){
    state='retry';
    const alternatives=accepted.filter(word=>word!==normalizeAns(answer)).slice(0,3);
    const extra=alternatives.length?' Cũng nhận: '+alternatives.join(', ')+'.':'';
    $('feedback').textContent = (label===null?'Hết giờ. ':'Chưa đúng. ')+'Đáp án gợi ý: “'+answer+'”.'+extra+(q.explanation?' '+q.explanation+'.':'');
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
function openPrompt(mode, title, confirm, cancel='Chọn trình độ'){
  dialogMode=mode;
  $('prompt-title').textContent=title;
  $('confirm').textContent=confirm;
  $('cancel').textContent=cancel;
  $('confirm').disabled=false;
  $('prompt').showModal();
  $('confirm').focus();
}
function pause(){
  if(!['run','question','retry','jump','finishRun','restApproach','checkpoint'].includes(state)) return;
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
  $(level==='A0'?'start':level==='B1+'?'start-b1plus':'start-'+level.toLowerCase()).focus();
}
$('pause').onclick=pause;
$('confirm').onclick=()=>{
  if(dialogMode==='next'){$('prompt').close();start({A0:'A1',A1:'A2',A2:'B1',B1:'B1+'}[level]);return;}
  $('prompt').close();
  if(dialogMode==='replay'){start(level,true);return;}
  state=dialogMode==='pause'?beforePause:'run';
};
$('cancel').onclick=goHome;
$('wr-level-back').onclick=goHome;
$('prompt').addEventListener('cancel',event=>{
  event.preventDefault();
  if(dialogMode==='pause') $('confirm').click();
  else goHome();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause();});

function start(key='A0',replay=false){
 enableEffectsGain();
 configureLevel(key);
 const saved=replay?null:readSave();
 let resume=checkpoints.has(saved?.progress)?saved.progress:0;
 if(!replay&&!saved&&key==='A0'){try{if(JSON.parse(localStorage.getItem('word-rush-a0-v2'))?.progress===15)resume=15;}catch{}}
 const valid=resume&&saved?.questionRevision===2&&saved?.questions?.length===count&&saved.questions.every(q=>Array.isArray(q.accepted));
 questions=valid?saved.questions:buildQuestions();
 index=resume;
 save(index);
 x=checkpoints.get(index)??120;
 $('wr-map-title').textContent=levels[key].name;
 canvas.setAttribute('aria-label','Hamster chạy qua '+levels[key].name);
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

for(const [id,key] of [['start','A0'],['start-a1','A1'],['start-a2','A2'],['start-b1','B1'],['start-b1plus','B1+']]){
 $(id).onclick=()=>{start(key);document.documentElement.requestFullscreen?.()?.catch(()=>{});};
}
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
  ctx.fillStyle=level==='B1+'?'#11102e':'#b5d8ea';
  ctx.fillRect(camera,0,worldWidth,941);
  for(const tile of map){
    const image=backgrounds[tile.scene];
    if(tile.left+tile.width<=camera || tile.left>=camera+worldWidth || !ready(image)) continue;
    ctx.save();
    const sourceWidth=image.naturalWidth*tile.width/tile.fullWidth;
    if(tile.mirror){
      ctx.translate(tile.left+tile.width,0);
      ctx.scale(-1,1);
      ctx.drawImage(image,image.naturalWidth-sourceWidth,0,sourceWidth,image.naturalHeight,0,0,tile.width+.5,941);
    }else ctx.drawImage(image,0,0,sourceWidth,image.naturalHeight,tile.left,0,tile.width+.5,941);
    ctx.restore();
  }
  function drawProp(image,at,width,offsetY=0){
    if(!ready(image)||at+width<camera||at-width>camera+worldWidth) return;
    const height=width*image.naturalHeight/image.naturalWidth;
    ctx.drawImage(image,at-width/2,floor-height+offsetY,width,height);
  }
  obstacles.forEach(o=>drawProp(props[o.type],o.x,(level==='B1'?[145,156,115,150,90,135,120]:[145,156,115,150,142,105])[o.type]));
  if(level==='A1') {drawProp(props[3],checkpoints.get(12)+320,190);drawProp(props[4],finish-360,195);}
  {
    const tap=asset('a2/tap.png');
    for(const stop of checkpoints.values()){
      const at=stop+93;
      drawProp(tap,at,160);
      if(!ready(tap)||at+160<camera||at-160>camera+worldWidth) continue;
      const phase=(waterTime*1.7)%1;
      ctx.fillStyle='rgba(93,221,244,'+(1-phase*.65)+')';
      ctx.beginPath();
      ctx.ellipse(at+22,floor-72+phase*32,3,5,0,0,Math.PI*2);
      ctx.fill();
    }
  }
  if(level==='B1+' && (state==='done'||state==='finishRun'&&x>=finish-200)){
    drawProp(reward,finish+35,350,5*Math.sin(elapsed*4));
  }
  if(level==='B1') {drawProp(props[7],finish-245,230);drawProp(reward,finish-20,350);}
  else if(level==='A2') drawProp(reward,finish-25,350);
  else if(level!=='B1+') drawProp(reward,finish+(level==='A1'?20:65),level==='A1'?270:96);
  if(ready(hamster)){
    const pose=state==='paused'?beforePause:state;
    const row=pose==='jump'?2:pose==='done'?3:['run','restApproach','finishRun'].includes(pose)?1:0;
    const drinking=pose==='checkpoint';
    const bob=drinking?9*Math.sin(Math.PI*(restTime%1))**2:0;
    const cell=drinking?0:Math.floor(elapsed*(row===1?11:6))%4;
    if(level==='A2'||level==='B1'||level==='B1+'){ 
      const sw=hamster.naturalWidth/4, sh=hamster.naturalHeight/4;
      const top=(level==='B1+'?[34,34,18,10]:level==='B1'?[40,40,24,8]:[38,38,24,13])[row];
      const height=(level==='B1+'?[102,102,114,128]:level==='B1'?[94,96,110,125]:[94,96,112,120])[row];
      ctx.drawImage(hamster,cell*sw,row*sh+top,sw,height,x-89,floor-height*1.13-yJump+bob,178,height*1.13-bob);
      return;
    }
    const sx=Math.round(cell*313.5), sw=Math.round((cell+1)*313.5)-sx;
    const sh=(level==='A1'?[258,580,890,1204][row]:spriteBottom[row])-spriteTop[row];
    const size=0.64;
    const spriteScale = hamster.naturalWidth / 1254;
    ctx.drawImage(hamster,sx*spriteScale,spriteTop[row]*spriteScale,sw*spriteScale,sh*spriteScale,x-sw*size/2,floor-sh*size-yJump+bob,sw*size,sh*size-bob);
  }
}
function frame(now){
  const dt=last?Math.min(.05,(now-last)/1000):0;
  last=now;
  if(state!=='paused') waterTime+=dt;
  if(!['paused','checkpoint'].includes(state)) elapsed+=dt;
  if(state==='run'){
    const stop=obstacles[index].x-186;
    x=Math.min(stop,x+230*dt);
    if(x>=stop) ask();
  }else if(state==='restApproach'){
    const stop=checkpoints.get(index);
    x=Math.min(stop,x+330*dt);
    if(x>=stop){
      restTime=0;
      sips=0;
      $('status').textContent='Hamster đang uống nước…';
      state='checkpoint';
    }
  }else if(state==='checkpoint'){
    restTime+=dt;
    if(restTime>=sips && sips<3){
      playWaterSip();
      sips++;
    }
    if(restTime>=restDuration){
      $('status').textContent='';
      state='run';
    }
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
      if(checkpoints.has(index)){
        save(index);
        state='restApproach';
      }else state=index===count?'finishRun':'run';
    }
  }else if(state==='finishRun'){
    x=Math.min(finish,x+275*dt);
    if(x===finish){
      state='done';
      save(count);
      $('status').textContent='Đã vượt '+count+' chướng ngại và nhận '+levels[level].reward+'.';
      if(level==='A0')openPrompt('next','Đã qua ải A0! Sang ải A1 luôn không?','Sang ải A1');
      else if(level==='A2')openPrompt('next','Đã qua ải A2 và nhận tôm hùm! Sang B1 nhé?','Sang ải B1');
      else if(level==='B1')openPrompt('next','Đã nhận rương kho báu! Sang Trạm Vũ Trụ Hạt Dẻ nhé?','Sang ải B1+');
      else if(level==='B1+')openPrompt('replay','Hello, space explorer!','Chơi lại B1+');
      else openPrompt('next','Đã qua ải A1 và nhận bánh croissant vàng! Sang ải A2 luôn không?','Sang ải A2');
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
for(const card of fanCards.filter(card => card.classList.contains('wr-level-locked'))){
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
const music = makeAudio('background-music.mp3',.05,true);
const runningSound = makeAudio('run.wav',1,true);
const jumpSound = makeAudio('jump.wav',1);
let effectsContext, effectsGain;
function enableEffectsGain(){
  if(!effectsContext){
    const AudioEngine = window.AudioContext || window.webkitAudioContext;
    if(!AudioEngine) return;
    effectsContext = new AudioEngine();
    effectsGain = effectsContext.createGain();
    effectsGain.gain.value = 3;
    effectsGain.connect(effectsContext.destination);
    for(const effect of [runningSound,jumpSound]){
      effectsContext.createMediaElementSource(effect).connect(effectsGain);
    }
  }
  if(effectsContext.state === 'suspended') effectsContext.resume().catch(()=>{});
}
function playWaterSip(){
  if(!effectsContext || effectsContext.state!=='running') return;
  const now=effectsContext.currentTime;
  for(const [delay,from,to,volume] of [[0,420,170,.065],[.09,610,240,.037],[.17,315,130,.045]]){
    const start=now+delay;
    const tone=effectsContext.createOscillator();
    const envelope=effectsContext.createGain();
    tone.type='sine';
    tone.frequency.setValueAtTime(from,start);
    tone.frequency.exponentialRampToValueAtTime(to,start+.105);
    envelope.gain.setValueAtTime(.001,start);
    envelope.gain.linearRampToValueAtTime(volume,start+.022);
    envelope.gain.exponentialRampToValueAtTime(.001,start+.12);
    tone.connect(envelope).connect(effectsGain);
    tone.start(start);
    tone.stop(start+.13);
  }
}

let musicMuted = false;
try { musicMuted = localStorage.getItem(musicKey)==='true'; } catch {}
let musicActive = false, runningActive = false;
function playAudio(audio){ audio.play().catch(()=>{}); }
function syncGameAudio(){
  const visible = !document.hidden;
  const shouldPlayMusic = visible && !musicMuted && !['home','paused','done'].includes(state);
  const shouldRun = visible && ['run','restApproach','finishRun'].includes(state);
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
