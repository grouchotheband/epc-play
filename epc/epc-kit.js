/* EPC kit: reusable drawing pieces pulled from settled builds.
   Every function takes the canvas 2D context first, so any build can use it.
   Sources: Where's the One v8 (solids, layered title), The Long Zoom 90 (merkaba, saucer,
   planets, laser, shock ring, "you are here" arrow), Star Trek Speed Limit (lap dial, Verne rocket, engraved Earth). */
(function(){
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),lerp=(a,b,f)=>a+(b-a)*f,ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const STACK=['#0fa6a4','#7a3f8e','#d93895','#e69b30','#d0c709'],CREAM='#e6e4d6',SOFT='#cfd6ff',GOLD='#ffd21f';

const SOL=(()=>{const t=[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]],pairs=a=>{const e=[];for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)e.push([i,j]);return e};
  const cube=[];for(const x of[-1,1])for(const y of[-1,1])for(const z of[-1,1])cube.push([x*.75,y*.75,z*.75]);
  const ce=[];cube.forEach((a,i)=>cube.forEach((b,j)=>{if(j>i&&a.filter((v,k)=>v!==b[k]).length===1)ce.push([i,j])}));
  const oc=[[1.2,0,0],[-1.2,0,0],[0,1.2,0],[0,-1.2,0],[0,0,1.2],[0,0,-1.2]],oe=pairs(oc).filter(([i,j])=>Math.floor(i/2)!==Math.floor(j/2));
  const mk=t.concat(t.map(p=>p.map(v=>-v)));const me=pairs(t).concat(pairs(t).map(([i,j])=>[i+4,j+4]));
  return {tet:[t,pairs(t)],cube:[cube,ce],oct:[oc,oe],mer:[mk,me]}})();

function glow(z,x,y,r,col){const g=z.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');z.fillStyle=g;z.beginPath();z.arc(x,y,r,0,TAU);z.fill()}

/* Layered EPC title: cream text over the five-colour stack. cx = centre x. */
function layered(z,txt,cx,y,size){z.font='800 '+size+'px Unbounded';z.textAlign='center';const d=Math.max(2,size/22);
  String(txt).split('\n').forEach((ln,i)=>{const yy=y+i*size*1.18;for(let j=STACK.length-1;j>=0;j--){z.fillStyle=STACK[j];z.fillText(ln,cx,yy+(j+1)*d)}z.fillStyle=CREAM;z.fillText(ln,cx,yy)})}

/* Wireframe Platonic solid. kind: 'tet' | 'cube' | 'oct' | 'mer' (merkaba). */
function solid(z,kind,x,y,size,col,spin,alpha=1,w=2.5){const [V,E]=SOL[kind];const a=spin,b=spin*.73+1.1,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  const Q=V.map(([px,py,pz])=>{let x1=px*ca-pz*sa,z1=px*sa+pz*ca;let y1=py*cb-z1*sb;return [x+x1*size,y+y1*size]});
  z.globalAlpha=alpha;z.strokeStyle=col;z.lineWidth=w;z.beginPath();for(const [i,j] of E){z.moveTo(Q[i][0],Q[i][1]);z.lineTo(Q[j][0],Q[j][1])}z.stroke();
  z.fillStyle=col;for(const q of Q){z.beginPath();z.arc(q[0],q[1],w*1.1,0,TAU);z.fill()}z.globalAlpha=1}

/* Psychedelic glowing merkaba (Long Zoom). spike 0..1 pumps it. */
function merkaba(z,x,y,r,t,spike=0){const TV=SOL.tet[0],TE=SOL.tet[1],rr=r*(1+.08*Math.sin(t*3)+spike*.25),cy=y+Math.sin(t*1.7)*r*.06,ay=t*1.1,ax=.5+Math.sin(t*.6)*.2,hue=((t*24+200)%360+360)%360;
  const pr=v=>{let[px,py,q]=v;const c=Math.cos(ay),s=Math.sin(ay);[px,q]=[px*c+q*s,-px*s+q*c];const c2=Math.cos(ax),s2=Math.sin(ax);[py,q]=[py*c2-q*s2,py*s2+q*c2];return[x+px*rr*.58,cy-py*rr*.58]};
  z.save();z.globalCompositeOperation='lighter';glow(z,x,cy,rr*1.6,`hsla(${hue},90%,70%,${.25+spike*.4})`);
  [TV.map(pr),TV.map(v=>pr(v.map(q=>-q)))].forEach((P,si)=>{const h=(hue+si*150)%360;for(const pass of[0,1]){z.strokeStyle=pass?`hsla(${h},100%,85%,.95)`:`hsla(${h},100%,60%,.3)`;z.lineWidth=Math.max(1,rr/(pass?18:6));for(const[a,b]of TE){z.beginPath();z.moveTo(...P[a]);z.lineTo(...P[b]);z.stroke()}}});z.restore()}

/* Saucer with shimmering force field. w = width. hit = seconds since a laser hit (or -1). */
function saucer(z,x,y,w,t,hit=-1){const hue=(t*90)%360,tilt=Math.sin(t*1.3)*.06;y+=Math.sin(t*2.2)*w*.03;
  z.save();z.translate(x,y);z.rotate(tilt);z.save();z.scale(1,.5);glow(z,0,w*.18,w*.9,`hsla(${hue},95%,70%,.4)`);z.restore();
  const fr=1+(hit>=0?Math.sin(hit*30)*.05*Math.exp(-hit*3):0);z.save();z.globalCompositeOperation='lighter';
  for(let k=0;k<2;k++){z.strokeStyle=`hsla(${(hue+k*120)%360},95%,75%,${k?.2:.45})`;z.lineWidth=k?w*.03:Math.max(1,w*.008);z.beginPath();z.ellipse(0,-w*.03,w*.64*fr,w*.3*fr,0,0,TAU);z.stroke()}z.restore();
  const dg=z.createLinearGradient(0,-w*.3,0,0);dg.addColorStop(0,'rgba(200,240,255,.9)');dg.addColorStop(1,'rgba(60,110,170,.6)');z.fillStyle=dg;z.beginPath();z.ellipse(0,-w*.07,w*.2,w*.17,0,Math.PI,TAU);z.fill();
  const bg=z.createLinearGradient(0,-w*.1,0,w*.1);bg.addColorStop(0,'#e7ecf4');bg.addColorStop(.45,'#8e9aae');bg.addColorStop(.55,'#4a5466');bg.addColorStop(1,'#1c212c');z.fillStyle=bg;z.beginPath();z.ellipse(0,0,w*.5,w*.1,0,0,TAU);z.fill();
  for(let i=0;i<9;i++){const a=Math.PI*(.12+.76*i/8),on=.5+.5*Math.sin(t*10-i*.9);z.fillStyle=`hsla(${(hue+i*40)%360},100%,${60+on*25}%,${.4+on*.6})`;z.beginPath();z.arc(Math.cos(a)*w*.44,Math.sin(a)*w*.07,Math.max(1.5,w*.022),0,TAU);z.fill()}z.restore()}

/* Painted planet: 'Mercury','Venus','Earth','Moon','Mars','Jupiter','Saturn','Uranus','Neptune'. */
const PCOL={Mercury:'#9a958c',Venus:'#e8cf9a',Earth:'#2f6fc0',Moon:'#b9b9b9',Mars:'#c45a35',Jupiter:'#d9b98c',Saturn:'#e3cf9c',Uranus:'#8fd6dc',Neptune:'#3a5fd6'};
function planet(z,n,x,y,r){const c=PCOL[n]||'#888',rg=n==='Uranus',ring=f=>{z.save();z.translate(x,y);z.rotate(rg?1.45:-.38);const R=r*(rg?1.5:1.75);z.beginPath();z.ellipse(0,0,R,R*(rg?.3:.26),0,f?0:Math.PI,f?Math.PI:TAU);z.strokeStyle=rg?'rgba(200,240,245,.4)':'rgba(232,214,160,.85)';z.lineWidth=Math.max(1,r*(rg?.05:.24));z.stroke();z.restore()};
  if(n==='Saturn'||rg)ring(false);z.save();z.beginPath();z.arc(x,y,r,0,TAU);z.clip();z.fillStyle=c;z.fillRect(x-r,y-r,2*r,2*r);
  const band=cs=>cs.forEach((q,i)=>{z.fillStyle=q;z.fillRect(x-r,y-r+2*r*i/cs.length,2*r,2*r/cs.length+1)});
  if(n==='Jupiter'){band(['#e9d8b8','#b98a5e','#efe2c6','#a8774d','#e6cfa6','#c49a6c','#efe2c6','#b38455','#e3cba2']);z.fillStyle='#c1543a';z.beginPath();z.ellipse(x+r*.3,y+r*.28,r*.2,r*.11,0,0,TAU);z.fill()}
  else if(n==='Saturn')band(['#efe0b0','#d8c48e','#f1e5bd','#cdb683','#ecdcac','#d6c08a']);
  else if(n==='Mars'){z.fillStyle='#9c3c24';for(const[a,b,s]of[[-.3,.1,.35],[.25,-.15,.25],[.1,.35,.2]]){z.beginPath();z.arc(x+a*r,y+b*r,s*r,0,TAU);z.fill()}z.fillStyle='#f4f1ea';z.beginPath();z.ellipse(x,y-r*.92,r*.4,r*.16,0,0,TAU);z.fill()}
  else if(n==='Earth'){z.fillStyle='#3f8f4a';for(const[a,b,s]of[[-.35,-.1,.38],[.3,.2,.3],[.05,-.45,.2]]){z.beginPath();z.arc(x+a*r,y+b*r,s*r,0,TAU);z.fill()}}
  else if(n==='Neptune'){z.fillStyle='#2a42b0';z.fillRect(x-r,y-r*.2,2*r,r*.18)}
  else if(n==='Venus'){z.strokeStyle='rgba(255,245,215,.55)';z.lineWidth=Math.max(1,r*.12);for(let i=-2;i<=2;i++){z.beginPath();z.ellipse(x,y+i*r*.32,r*1.1,r*.35,.25,0,Math.PI);z.stroke()}}
  else if(n==='Mercury'||n==='Moon'){z.fillStyle='rgba(80,80,90,.5)';for(const[a,b,s]of[[-.3,-.2,.28],[.2,-.3,.18],[-.1,.25,.22],[.35,.2,.14]]){z.beginPath();z.arc(x+a*r,y+b*r,s*r,0,TAU);z.fill()}}
  const sh=z.createRadialGradient(x-r*.45,y-r*.45,r*.1,x,y,r*1.15);sh.addColorStop(0,'rgba(255,255,255,.18)');sh.addColorStop(.55,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,.55)');z.fillStyle=sh;z.fillRect(x-r,y-r,2*r,2*r);z.restore();if(n==='Saturn'||rg)ring(true)}

/* Twinkling star field. Call starfield(n) once, then stars(z,field,W,H,t). */
function starfield(n=200,seed=7){let s=seed;const r=()=>(s=(s*16807)%2147483647)/2147483647;return Array.from({length:n},()=>[r(),r(),r(),r()])}
function stars(z,field,W,H,t,a=1){for(const s of field){z.globalAlpha=a*(.25+.5*Math.abs(Math.sin(t*1.5+s[2]*9)));z.fillStyle=SOFT;const r=Math.max(1,W/420)*(1+s[3]);z.fillRect(s[0]*W,s[1]*H,r,r)}z.globalAlpha=1}

/* Laser beam from -> to. u = 0..1 extension, flick = time for flicker. */
function laser(z,from,to,u,flick,w=4){const tip=[lerp(from[0],to[0],u),lerp(from[1],to[1],u)],fl=1+.25*Math.sin(flick*97),hue=(flick*160)%360;
  z.save();z.globalCompositeOperation='lighter';z.lineCap='round';for(const[k,c,a]of[[7,`hsl(${hue},95%,60%)`,.22],[3,`hsl(${(hue+50)%360},95%,68%)`,.6],[1.1,'#fff',1]]){z.globalAlpha=a;z.strokeStyle=c;z.lineWidth=w*k*(k>2?fl:1);z.beginPath();z.moveTo(...from);z.lineTo(...tip);z.stroke()}
  z.globalAlpha=1;glow(z,tip[0],tip[1],w*9*fl,'rgba(255,255,255,.9)');z.restore()}

/* Chromatic shock ring. u = 0..1 progress, R = max radius. */
function shock(z,x,y,u,R,w=10){if(u<0||u>1)return;const a=1-u;z.save();z.globalCompositeOperation='lighter';for(const[dr,c,m]of[[-.02,'#ff3b6b',1],[0,'#fff',1.6],[.02,'#3bd5ff',1]]){z.globalAlpha=a*.8;z.strokeStyle=c;z.lineWidth=Math.max(2,w*a*m);z.beginPath();z.arc(x,y,Math.max(1,u*R*(1+dr)),0,TAU);z.stroke()}z.restore()}

/* "You are here" pop-in arrow tag. u = seconds since it appeared. fs = font px. */
function hereArrow(z,x,y,label,u,fs=60){if(u<0)return;const pop=u<.22?lerp(2.4,.92,ease(u/.22)):u<.34?lerp(.92,1,ease((u-.22)/.12)):1;z.save();z.globalAlpha=Math.min(1,u/.06);z.translate(x,y);z.rotate(-.05);z.scale(pop,pop);
  z.font=`800 ${fs}px Inter,system-ui,sans-serif`;const bw=z.measureText(label).width+fs*.8,bh=fs*1.35,ty=-bh-fs*.75;z.shadowColor='rgba(0,0,0,.8)';z.shadowBlur=fs*.4;z.fillStyle=GOLD;z.beginPath();z.roundRect(-bw/2,ty,bw,bh,fs*.18);z.fill();z.beginPath();z.moveTo(-fs*.42,ty+bh-1);z.lineTo(fs*.42,ty+bh-1);z.lineTo(0,0);z.closePath();z.fill();
  z.shadowBlur=0;z.fillStyle='#111';z.textAlign='center';z.textBaseline='middle';z.fillText(label,0,ty+bh/2+fs*.04);z.restore()}

/* Lap-dial clock (one lap = one unit; finished laps stack as EPC-colour rings). */
function lapDial(z,cx,cy,R,laps,col,label){const TH=R*.08,n=Math.floor(laps+1e-6),fr=laps-n;z.lineCap='butt';
  for(let i=0;i<=n;i++){if(i===n&&fr<=0)break;z.strokeStyle=STACK[i%5];z.lineWidth=TH+.7;z.beginPath();z.arc(cx,cy,R+8+(i+.5)*TH,-Math.PI/2,i<n?Math.PI*1.5:-Math.PI/2+fr*TAU);z.stroke()}
  z.fillStyle='rgba(10,14,34,.92)';z.beginPath();z.arc(cx,cy,R,0,TAU);z.fill();z.strokeStyle=col;z.lineWidth=4;z.stroke();
  for(let i=0;i<12;i++){const an=i/12*TAU,r0=i%3?R*.88:R*.8;z.strokeStyle=i%3?'#4a557f':CREAM;z.lineWidth=i%3?2:4;z.beginPath();z.moveTo(cx+Math.sin(an)*r0,cy-Math.cos(an)*r0);z.lineTo(cx+Math.sin(an)*R*.95,cy-Math.cos(an)*R*.95);z.stroke()}
  const an=laps*TAU;z.lineCap='round';z.strokeStyle=CREAM;z.lineWidth=R*.05;z.beginPath();z.moveTo(cx,cy);z.lineTo(cx+Math.sin(an)*R*.85,cy-Math.cos(an)*R*.85);z.stroke();z.fillStyle=col;z.beginPath();z.arc(cx,cy,R*.06,0,TAU);z.fill();
  if(label){z.textAlign='center';z.fillStyle=col;z.font=`700 ${Math.round(R*.2)}px Inter`;z.fillText(label,cx,cy+R+R*.55+n*TH)}}

/* Verne capsule rocket. img = loaded verne-capsule-body.png (falls back to a drawn rocket). */
function rocket(z,img,x,y,ang,sc,t,flame=true){z.save();z.translate(x,y);z.rotate(ang);z.scale(sc,sc);
  if(flame){const f=.85+.15*Math.sin(t*37),L=118*f,g=z.createLinearGradient(0,32,0,32+L);g.addColorStop(0,'rgba(240,238,226,.95)');g.addColorStop(1,'rgba(240,238,226,0)');z.strokeStyle=g;z.lineCap='round';for(let i=-6;i<=6;i++){const u=i/6;z.lineWidth=i%2?1.6:2.6;z.beginPath();z.moveTo(-6+u*26,34);z.lineTo(-6+u*46,32+L*(1-.18*Math.abs(u)));z.stroke()}}
  if(img&&img.naturalWidth){const w=90,h=w*img.naturalHeight/img.naturalWidth;z.shadowColor='rgba(230,228,214,.45)';z.shadowBlur=22;z.drawImage(img,-w/2,-62,w,h)}
  else{z.fillStyle=CREAM;z.beginPath();z.moveTo(0,-56);z.bezierCurveTo(22,-34,20,10,16,40);z.lineTo(-16,40);z.bezierCurveTo(-20,10,-22,-34,0,-56);z.fill();z.fillStyle='#d93895';z.beginPath();z.moveTo(0,-56);z.bezierCurveTo(10,-46,14,-38,15,-32);z.lineTo(-15,-32);z.bezierCurveTo(-14,-38,-10,-46,0,-56);z.fill()}
  z.restore()}

/* Engraved line-art Earth (Star Trek style): spinning meridians, night side. */
function lineEarth(z,x,y,r,t){z.save();z.fillStyle='rgba(230,228,214,.08)';z.beginPath();z.arc(x,y,r*1.12,0,TAU);z.fill();z.beginPath();z.arc(x,y,r,0,TAU);z.fillStyle='#0d1f3c';z.fill();z.save();z.clip();
  const lw=Math.max(1,r/100),ink='rgba(230,228,214,';for(let i=0;i<12;i++){const l=i*Math.PI/6+t*.7,sn=Math.sin(l),front=Math.cos(l)>0;z.strokeStyle=ink+(front?'.75)':'.14)');z.lineWidth=front?lw*1.2:lw;z.beginPath();z.ellipse(x,y,Math.max(Math.abs(sn)*r,.5),r,0,-Math.PI/2,Math.PI/2,sn<0);z.stroke()}
  z.strokeStyle=ink+'.7)';z.lineWidth=lw;for(let i=-2;i<=2;i++){const yy=y+Math.sin(i/3*Math.PI/2*1.6)*r*.95,hw=Math.sqrt(Math.max(0,r*r-(yy-y)**2));z.beginPath();z.moveTo(x-hw,yy);z.lineTo(x+hw,yy);z.stroke()}
  z.beginPath();z.arc(x+r*.55,y+r*.25,r*1.02,0,TAU);z.fillStyle='rgba(3,5,12,.45)';z.fill();z.restore();z.strokeStyle=CREAM;z.lineWidth=lw*2;z.beginPath();z.arc(x,y,r,0,TAU);z.stroke();z.restore()}

/* Engraving look for any photo: grayscale, contrast, sepia, scan lines. */
function engraved(z,img,x,y,w,h){if(!img||!img.naturalWidth)return false;const k=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*k,ih=img.naturalHeight*k;
  z.save();z.beginPath();z.rect(x,y,w,h);z.clip();z.filter='grayscale(1) contrast(1.35) sepia(.35) brightness(.9)';z.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);z.filter='none';z.fillStyle='rgba(5,7,15,.28)';for(let yy=y;yy<y+h;yy+=6)z.fillRect(x,yy,w,2);z.restore();return true}

window.EPC={TAU,clamp,lerp,ease,STACK,CREAM,SOFT,GOLD,SOL,glow,layered,solid,merkaba,saucer,planet,starfield,stars,laser,shock,hereArrow,lapDial,rocket,lineEarth,engraved};
})();
