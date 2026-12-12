{
const cv=document.getElementById('c'),ctx=cv.getContext('2d'),mainEl=document.getElementById('main');
const G=9.81,R=0.02,TL=2.74,HW=0.7625,NZ=1.37,NH=0.1525,FLOOR=-0.76,E=0.88,SLOW=0.82;
const REACH=0.17;
const LV={easy:{spd:1.5,err:.12,T:[1.0,1.2],aim:.35,jit:.12},normal:{spd:2.3,err:.07,T:[.75,.98],aim:.5,jit:.06},hard:{spd:3.4,err:.035,T:[.55,.78],aim:.62,jit:.025}};
let lv='normal';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=(a,b)=>a+Math.random()*(b-a);

let W=0,H=0,focal=1;
function resize(){const d=Math.min(2,devicePixelRatio||1);W=mainEl.clientWidth;H=mainEl.clientHeight;cv.width=W*d;cv.height=H*d;ctx.setTransform(d,0,0,d,0,0);focal=Math.min(W*1.2,H*1.45)}
const ro=new ResizeObserver(resize);ro.observe(mainEl);resize();

// camera
const C={x:0,y:1.45,z:-1.85};let F,Rt,U;
function setCam(){const tx=C.x*.5,ty=-.1,tz=1.45;let fx=tx-C.x,fy=ty-C.y,fz=tz-C.z;const l=Math.hypot(fx,fy,fz);F=[fx/l,fy/l,fz/l];const rl=Math.hypot(F[2],F[0]);Rt=[F[2]/rl,0,-F[0]/rl];U=[F[1]*Rt[2]-F[2]*Rt[1],F[2]*Rt[0]-F[0]*Rt[2],F[0]*Rt[1]-F[1]*Rt[0]]}
function pj(x,y,z){const px=x-C.x,py=y-C.y,pz=z-C.z;const cz=px*F[0]+py*F[1]+pz*F[2];if(cz<.05)return null;const s=focal/cz;return{x:W/2+(px*Rt[0]+py*Rt[1]+pz*Rt[2])*s,y:H*.46-(px*U[0]+py*U[1]+pz*U[2])*s,s}}
function unproj(mx,my,py){const a=(mx-W/2)/focal,b=-(my-H*.46)/focal;const d=[F[0]+Rt[0]*a+U[0]*b,F[1]+Rt[1]*a+U[1]*b,F[2]+Rt[2]*a+U[2]*b];if(d[1]>-1e-3)return null;const t=(py-C.y)/d[1];return{x:C.x+d[0]*t,z:C.z+d[2]*t}}
function poly(pts,fill){ctx.beginPath();let ok=true;pts.forEach((p,i)=>{const q=pj(...p);if(!q){ok=false;return}i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)});if(!ok)return;ctx.closePath();ctx.fillStyle=fill;ctx.fill()}

// state
const P={x:0,y:.15,z:-.3,vx:0,vz:0,px:0,pz:-.3};
const A={x:0,y:.15,z:TL+.35,tx:0,ptx:0};
const b={x:0,y:.3,z:-.2,vx:0,vy:0,vz:0,stage:'',hitter:'',net:false};
let phase='menu',server='P',score={P:0,A:0},timer=0,trail=[],mouse={x:0,y:0,has:false},firstServer='P';

// audio
let ac=null;
function sfx(f,v=.25,d=.07){if(!ac)return;const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(v,ac.currentTime);g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d)}

// physics
function physStep(o,h){
  const pz=o.z,py=o.y;
  o.x+=o.vx*h;o.z+=o.vz*h;o.y+=o.vy*h-.5*G*h*h;o.vy-=G*h;
  if(!o.net&&(pz-NZ)*(o.z-NZ)<=0&&pz!==o.z&&Math.abs(o.x)<HW+.15&&o.y<NH+R&&o.y>-.03){o.z=pz;o.vz*=-.15;o.vx*=.3;o.vy*=.2;o.net=true;return'net'}
  if(o.y<R&&py>=R&&o.vy<0&&Math.abs(o.x)<=HW&&o.z>=0&&o.z<=TL){o.y=2*R-o.y;o.vy=-o.vy*E;o.vx*=.97;o.vz*=.97;return'table'}
  if(o.y<FLOOR+R&&o.vy<0){o.y=FLOOR+R;o.vy*=-.55;o.vx*=.7;o.vz*=.7;return'floor'}
  return null;
}
function shoot(tx,tz,T){
  for(let i=0;i<50;i++){
    const vx=(tx-b.x)/T,vz=(tz-b.z)/T,vy=(R-b.y+.5*G*T*T)/T;
    const tn=(NZ-b.z)/vz,yn=b.y+vy*tn-.5*G*tn*tn;
    if(yn>NH+R+.035||i==49){b.vx=vx;b.vy=vy;b.vz=vz;break}
    T+=.04;
  }
  b.net=false;
}
function serveShot(tx,tz2){
  const s=Math.sign(tz2-b.z);let best=null;
  for(let vz=2;vz<=7;vz+=.1)for(let T1=.1;T1<=.6;T1+=.02){
    const bz=b.z+s*vz*T1;
    if(!(s>0?bz>.1&&bz<NZ-.12:bz<TL-.1&&bz>NZ+.12))continue;
    const vy0=(R-b.y+.5*G*T1*T1)/T1,vi=vy0-G*T1;if(vi>=0)continue;
    const vy2=-E*vi,T2=2*vy2/G,vz2=vz*.97,lz=bz+s*vz2*T2;
    const tn=Math.abs(NZ-bz)/vz2,yn=R+vy2*tn-.5*G*tn*tn;if(yn<NH+R+.02)continue;
    const sc=Math.abs(lz-tz2)+(yn-NH)*.5;
    if(!best||sc<best.sc)best={sc,vz,vy0,T:T1+T2};
  }
  b.vz=s*best.vz;b.vy=best.vy0;b.vx=(tx-b.x)/best.T;b.net=false;
}
function predict(zp){const s={...b};for(let i=0;i<900;i++){physStep(s,1/240);if(s.z>=zp||s.y<=FLOOR+R)break}return s}

// rules
const other=w=>w==='P'?'A':'P',sideOf=z=>z<NZ?'P':'A';
function onBounce(){
  const S=sideOf(b.z);
  if(b.stage==='serve'){S===b.hitter?b.stage='over':pointTo(other(b.hitter),'Aufschlagfehler')}
  else if(b.stage==='over'){S!==b.hitter?b.stage='bounced':pointTo(other(b.hitter),'Eigene Seite')}
  else if(b.stage==='bounced')pointTo(b.hitter,'Doppelaufprall');
}
function onOut(){if(b.stage==='bounced')pointTo(b.hitter,'Nicht erreicht');else pointTo(other(b.hitter),b.net?'Netz':'Aus')}
function pointTo(w,why){
  if(phase!=='rally')return;
  score[w]++;phase='point';timer=1.5;
  show(w==='P'?'Punkt für dich':'Punkt für CPU',why);
  sfx(w==='P'?660:220,.18,.25);
  updScore();
}
function serverFor(){const t=score.P+score.A;const n=(score.P>=10&&score.A>=10)?t:Math.floor(t/2);return n%2===0?firstServer:other(firstServer)}
function nextServe(){
  const {P:p,A:a}=score;
  if((p>=11||a>=11)&&Math.abs(p-a)>=2){phase='over';const win=p>a;openOv(win?'Gewonnen!':'Verloren',`Endstand ${p} : ${a}`,win?'Noch eine Runde':'Revanche');return}
  server=serverFor();phase=server==='P'?'holdP':'holdA';timer=rnd(.7,1.2);b.stage='';trail=[];
  show(server==='P'?'Dein Aufschlag':'',server==='P'?'Klicken oder tippen':'');
  updScore();
}
const msg=document.getElementById('msg');let msgT=0;
function show(t,s){msg.innerHTML=t?t+(s?`<small>${s}</small>`:''):'';msg.style.opacity=t?1:0;msgT=1.6}
function updScore(){sp.textContent=score.P;sa.textContent=score.A;dp.classList.toggle('on',server==='P'&&phase!=='over');da.classList.toggle('on',server==='A'&&phase!=='over')}
const sp=document.getElementById('sp'),sa=document.getElementById('sa'),dp=document.getElementById('dp'),da=document.getElementById('da');

function playerHit(){
  const off=(b.x-P.x)/REACH,fwd=clamp(P.vz,-1,7);
  let T=clamp(1.02-fwd*.085,.4,1.08),tz=NZ+clamp(.55+fwd*.13,.15,1.7);
  let tx=clamp(P.vx*.13+off*.3+b.x*.25,-1.4,1.4);
  if(Math.abs(off)>.78){tx+=rnd(-.45,.45);tz+=rnd(-.2,.45);T+=.1}
  shoot(tx,tz,T);b.hitter='P';b.stage='over';sfx(520+fwd*40,.3,.06);
}
function aiHit(){
  const L=LV[lv],fast=Math.abs(b.vz)>5.5?.12:0;
  let tz=rnd(.25,1.05),side=P.x>0?-1:1;
  let tx=Math.random()<.65?side*rnd(.15,L.aim):rnd(-L.aim,L.aim);
  let T=rnd(...L.T);
  if(lv==='hard'&&b.y>.35)T*=.75;
  if(Math.random()<L.err+fast){Math.random()<.5?tz=rnd(-.35,-.08):tx=Math.sign(tx||1)*rnd(.85,1.05)}
  shoot(tx,tz,T);b.hitter='A';b.stage='over';sfx(480,.25,.06);
}

// input
cv.addEventListener('pointermove',e=>{const r=cv.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;mouse.has=true});
cv.addEventListener('pointerdown',e=>{
  const r=cv.getBoundingClientRect();mouse.x=e.clientX-r.left;mouse.y=e.clientY-r.top;mouse.has=true;
  audio();
  if(phase==='holdP'){phase='toss';b.vy=2.3;b.vx=b.vz=0;show('','')}
});
function audio(){try{if(!ac)ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch(e){}}
document.querySelectorAll('.seg button').forEach(bt=>bt.addEventListener('click',()=>{lv=bt.dataset.lv;document.querySelectorAll('.seg button').forEach(x=>x.setAttribute('aria-pressed',x===bt));if(phase!=='menu'&&phase!=='over')startGame()}));
const ov=document.getElementById('ov');
function openOv(t,p,btn){document.getElementById('ovt').textContent=t;document.getElementById('ovp').textContent=p;document.getElementById('ovl').hidden=true;document.getElementById('go').textContent=btn;ov.hidden=false;updScore()}
function startGame(){score={P:0,A:0};firstServer=Math.random()<.5?'P':'A';ov.hidden=true;nextServe()}
document.getElementById('go').addEventListener('click',()=>{audio();startGame()});

// update
function update(h,rdt){
  setCam();
  // player paddle
  if(mouse.has){const q=unproj(mouse.x,mouse.y,.15);if(q){P.x=clamp(q.x,-1.3,1.3);P.z=clamp(q.z,-.85,-.02)}}
  const ivx=(P.x-P.px)/rdt,ivz=(P.z-P.pz)/rdt,k=Math.min(1,rdt*18);
  P.vx+=(ivx-P.vx)*k;P.vz+=(ivz-P.vz)*k;
  const pz0=P.pz;P.px=P.x;P.pz=P.z;
  const incomingP=phase==='rally'&&b.hitter==='A';
  P.y+=((incomingP?clamp(b.y,.03,.65):.15)-P.y)*Math.min(1,rdt*12);
  C.x+=(P.x*.3-C.x)*Math.min(1,rdt*4);

  // AI
  const L=LV[lv];
  if(phase==='rally'&&b.hitter==='P'){A.tx=A.ptx}else if(phase==='holdA'||phase==='toss'&&server==='A'){}else A.tx=0;
  const dx=A.tx-A.x,mv=L.spd*h;A.x+=Math.abs(dx)<mv?dx:Math.sign(dx)*mv;
  const incomingA=phase==='rally'&&b.hitter==='P';
  A.y+=((incomingA?clamp(b.y,.03,.65):.15)-A.y)*Math.min(1,rdt*10);

  // phases
  if(msgT>0){msgT-=rdt;if(msgT<=0&&phase!=='holdP')msg.style.opacity=0}
  if(phase==='holdP'){b.x=P.x+.02;b.y=P.y+.12;b.z=P.z+.04;b.vx=b.vy=b.vz=0}
  if(phase==='holdA'){b.x=A.x-.02;b.y=A.y+.12;b.z=A.z-.04;timer-=h;if(timer<=0){phase='toss';b.vy=2.3}}
  if(phase==='toss'){
    const s=server==='P'?P:A;b.x=s.x+.02;b.z=s.z+(server==='P'?.04:-.04);b.vx=b.vz=0;
    if(b.vy<0&&b.y<=s.y+.08){
      if(server==='P')serveShot(clamp(P.vx*.12-P.x*.2,-.6,.6),NZ+clamp(.65+P.vz*.08,.3,1.25));
      else serveShot(rnd(-.55,.55),rnd(.25,1.05));
      b.hitter=server;b.stage='serve';phase='rally';sfx(520,.28,.06);
      aiPlan();
    }
  }
  if(phase==='point'){timer-=h;if(timer<=0)nextServe()}

  if(phase==='toss'||phase==='rally'||phase==='point'){
    const bz0=b.z;
    for(let i=0;i<6;i++){const ev=physStep(b,h/6);
      if(ev==='table'){sfx(900,.22,.05);if(phase==='rally')onBounce()}
      if(ev==='net')sfx(200,.15,.08);
      if(ev==='floor'){if(b.vy>.4)sfx(300,.1,.05);if(phase==='rally')onOut()}
    }
    if(phase==='rally'&&(Math.abs(b.x)>4||b.z<-2.5||b.z>6))onOut();
    if(phase==='rally'&&b.stage==='bounced'&&b.hitter==='A'){
      if((bz0-pz0)>0&&(b.z-P.z)<=0&&Math.abs(b.x-P.x)<REACH&&b.y>-.35){playerHit();aiPlan()}
    }
    if(phase==='rally'&&b.stage==='bounced'&&b.hitter==='P'){
      if(bz0<A.z&&b.z>=A.z&&Math.abs(b.x-A.x)<REACH&&b.y>-.35)aiHit();
    }
    if(phase==='rally'){trail.push([b.x,b.y,b.z]);if(trail.length>14)trail.shift()}else if(trail.length)trail.shift();
  }
}
function aiPlan(){const s=predict(A.z);A.ptx=clamp(s.x+rnd(-1,1)*LV[lv].jit,-1.4,1.4)}

// draw
function draw(){
  setCam();
  const back=pj(0,FLOOR,6.5),hy=back?back.y:H*.3;
  // wall
  let g=ctx.createLinearGradient(0,0,0,hy);g.addColorStop(0,'#0b0709');g.addColorStop(1,'#2a1a20');
  ctx.fillStyle=g;ctx.fillRect(0,0,W,hy+1);
  // stand lights
  for(let i=0;i<9;i++){const q=pj(-6+i*1.5,1.6,6.5);if(!q)continue;const rg=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,q.s*.9);rg.addColorStop(0,'#ffe9b066');rg.addColorStop(1,'#ffe9b000');ctx.fillStyle=rg;ctx.fillRect(q.x-q.s,q.y-q.s,q.s*2,q.s*2)}
  // floor
  g=ctx.createLinearGradient(0,hy,0,H);g.addColorStop(0,'#5e1015');g.addColorStop(1,'#b3242a');
  ctx.fillStyle=g;ctx.fillRect(0,hy,W,H-hy);
  // floor glow under table
  const c0=pj(0,FLOOR,1.37);if(c0){const rg=ctx.createRadialGradient(c0.x,c0.y,0,c0.x,c0.y,c0.s*3.2);rg.addColorStop(0,'#ff6a5a40');rg.addColorStop(1,'#ff6a5a00');ctx.fillStyle=rg;ctx.fillRect(0,hy,W,H-hy)}
  // floor lines
  ctx.strokeStyle='#ffffff30';ctx.lineWidth=2;ctx.beginPath();
  [[-2.6,-1],[2.6,-1],[2.6,4],[-2.6,4]].forEach((p,i)=>{const q=pj(p[0],FLOOR,p[1]);q&&(i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y))});ctx.closePath();ctx.stroke();
  // barriers
  poly([[-7,FLOOR,6],[7,FLOOR,6],[7,FLOOR+.6,6],[-7,FLOOR+.6,6]],'#17111a');
  poly([[-7,FLOOR+.55,6],[7,FLOOR+.55,6],[7,FLOOR+.6,6],[-7,FLOOR+.6,6]],'#ffd23f');
  for(const sx of[-3.6,3.6]){poly([[sx,FLOOR,-1.2],[sx,FLOOR,6],[sx,FLOOR+.6,6],[sx,FLOOR+.6,-1.2]],'#1d1520');poly([[sx,FLOOR+.55,-1.2],[sx,FLOOR+.55,6],[sx,FLOOR+.6,6],[sx,FLOOR+.6,-1.2]],'#ffd23f')}
  for(const x of[-3.2,0,3.2]){const q=pj(x,FLOOR+.28,5.99);if(q){ctx.fillStyle='#ff5a4e';ctx.font=`800 ${q.s*.32}px "Barlow Condensed",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('PING PONG',q.x,q.y)}}
  // table shadow + legs
  poly([[-.9,FLOOR,-.1],[.9,FLOOR,-.1],[.9,FLOOR,2.9],[-.9,FLOOR,2.9]],'#00000055');
  const under=b.y<0&&Math.abs(b.x)<HW&&b.z>0&&b.z<TL&&phase!=='menu';
  for(const z of[TL-.4,.4]){poly([[-.6,-.04,z],[.6,-.04,z],[.48,FLOOR,z],[-.48,FLOOR,z]],'#1b1b22');poly([[-.6,-.04,z],[.6,-.04,z],[.6,-.1,z],[-.6,-.1,z]],'#2b2b35')}
  if(under)drawBall();
  // table top
  poly([[-HW,0,0],[HW,0,0],[HW,-.04,0],[-HW,-.04,0]],'#123a74');
  const t0=pj(0,0,0),t1=pj(0,0,TL);
  if(t0&&t1){g=ctx.createLinearGradient(0,t0.y,0,t1.y);g.addColorStop(0,'#2565c4');g.addColorStop(1,'#1a4c99')}
  poly([[-HW,0,0],[HW,0,0],[HW,0,TL],[-HW,0,TL]],g);
  const w=.02,li='#f4f4f4';
  poly([[-HW,0,0],[HW,0,0],[HW,0,w],[-HW,0,w]],li);poly([[-HW,0,TL-w],[HW,0,TL-w],[HW,0,TL],[-HW,0,TL]],li);
  poly([[-HW,0,0],[-HW+w,0,0],[-HW+w,0,TL],[-HW,0,TL]],li);poly([[HW-w,0,0],[HW,0,0],[HW,0,TL],[HW-w,0,TL]],li);
  poly([[-.003,0,0],[.003,0,0],[.003,0,TL],[-.003,0,TL]],'#f4f4f4cc');
  // light glare
  const gc=pj(0,0,1.2);if(gc){const rg=ctx.createRadialGradient(gc.x,gc.y,0,gc.x,gc.y,gc.s*1.1);rg.addColorStop(0,'#ffffff22');rg.addColorStop(1,'#ffffff00');ctx.fillStyle=rg;ctx.fillRect(gc.x-gc.s*1.2,gc.y-gc.s*1.2,gc.s*2.4,gc.s*2.4)}
  // far objects
  const ballFar=b.z>NZ;
  drawPaddle(A,'#1d1d22',false);
  if(ballFar&&!under&&phase!=='menu')drawBall();
  drawNet();
  if(!ballFar&&!under&&phase!=='menu')drawBall();
  drawPaddle(P,'#d8282e',true);
}
function drawNet(){
  const x0=-HW-.15,x1=HW+.15;
  poly([[x0,0,NZ],[x1,0,NZ],[x1,NH,NZ],[x0,NH,NZ]],'#10101870');
  ctx.strokeStyle='#ffffff26';ctx.lineWidth=1;ctx.beginPath();
  for(let x=x0;x<=x1;x+=.04){const a=pj(x,0,NZ),c=pj(x,NH,NZ);if(a&&c){ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y)}}
  for(let y=.03;y<NH;y+=.03){const a=pj(x0,y,NZ),c=pj(x1,y,NZ);if(a&&c){ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y)}}
  ctx.stroke();
  poly([[x0,NH-.015,NZ],[x1,NH-.015,NZ],[x1,NH,NZ],[x0,NH,NZ]],'#f4f4f4');
  for(const x of[x0,x1])poly([[x-.012,-.02,NZ],[x+.012,-.02,NZ],[x+.012,NH+.01,NZ],[x-.012,NH+.01,NZ]],'#2a2a33');
}
function drawBall(){
  // trail
  if(trail.length>1){ctx.lineCap='round';for(let i=1;i<trail.length;i++){const a=pj(...trail[i-1]),c=pj(...trail[i]);if(!a||!c)continue;ctx.strokeStyle=`rgba(255,210,63,${i/trail.length*.55})`;ctx.lineWidth=Math.max(1,R*c.s*1.3*i/trail.length);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(c.x,c.y);ctx.stroke()}}
  // shadow
  const onT=Math.abs(b.x)<=HW&&b.z>=0&&b.z<=TL&&b.y>=0,sy=onT?.001:FLOOR+.001,sh=pj(b.x,sy,b.z);
  if(sh){const d=Math.max(.2,1-(b.y-sy)*.8);ctx.fillStyle=`rgba(0,0,0,${.45*d})`;ctx.beginPath();ctx.ellipse(sh.x,sh.y,R*sh.s*1.2,R*sh.s*.5,0,0,7);ctx.fill()}
  const q=pj(b.x,b.y,b.z);if(!q)return;const r=Math.max(4,R*q.s*1.35);
  const rg=ctx.createRadialGradient(q.x-r*.35,q.y-r*.35,r*.1,q.x,q.y,r);rg.addColorStop(0,'#fff');rg.addColorStop(1,'#e9ddd0');
  ctx.fillStyle=rg;ctx.beginPath();ctx.arc(q.x,q.y,r,0,7);ctx.fill();
}
function drawPaddle(o,col,near){
  const q=pj(o.x,o.y,o.z);if(!q)return;const r=.085*q.s;
  const tilt=clamp((o.vx||0)*.08,-.5,.5)+(near?.35:-.35);
  ctx.save();ctx.translate(q.x,q.y);ctx.rotate(tilt);ctx.globalAlpha=near?.93:1;
  ctx.fillStyle='#00000040';ctx.beginPath();ctx.ellipse(r*.12,r*.12,r,r*1.08,0,0,7);ctx.fill();
  ctx.fillStyle='#c99a62';ctx.fillRect(-r*.16,r*.8,r*.32,r*1.15);
  ctx.fillStyle=near?'#1d8f4e':'#2f6fd6';ctx.fillRect(-r*.18,r*1.15,r*.36,r*.85);
  ctx.fillStyle='#e2b783';ctx.beginPath();ctx.ellipse(0,0,r*1.05,r*1.13,0,0,7);ctx.fill();
  ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,0,r,r*1.08,0,0,7);ctx.fill();
  ctx.fillStyle='#ffffff18';ctx.beginPath();ctx.ellipse(-r*.3,-r*.35,r*.45,r*.3,-.6,0,7);ctx.fill();
  ctx.restore();
}

let last=performance.now();
function frame(t){const rdt=Math.min(.033,Math.max(.001,(t-last)/1000));last=t;update(rdt*SLOW,rdt);draw();requestAnimationFrame(frame)}
setCam();requestAnimationFrame(frame);
}
