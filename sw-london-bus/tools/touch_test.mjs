/* A plausible thumb at the wheel, without a page: node tools/touch_test.mjs <pad|touch|new>: touch is without the help of drive_touch.js, new with it [--fps 60] [--seeds 2] [--set all|lane|turn|short] [--help gentle] [--v]
   The person sees the road 150-250 ms late, decides eight times a second, pushes in 5-8 px steps, lets go often, and knows only 'full' and 'nothing' on the pedals. The pad: the same person with a stick and triggers. */
import fs from 'fs'; import { world } from './drive_test.mjs';
const A0=process.argv.slice(2), mode=A0[0]||'touch', opt=(k,d)=>{const i=A0.indexOf('--'+k);return i<0?d:A0[i+1];}, V=A0.includes('--v');
const fps=+opt('fps',60), seeds=+opt('seeds',2), help=opt('help','gentle'), set=opt('set','all'), who=opt('who','steady'), CL=who!=='steady', NOHANDS=who==='nohands', MPH=.44704, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const c=await world(), D=c.mods.drive,b=c.state.bus,S=D.sim,ax=c.mods.input.axes, DOOR0=D.door??4.3; for(const q of c.mods.net.signals){q.state=()=>'g';q.wait=()=>0;}
let Tm=null; const tf=new URL('../game/play/touch.js',import.meta.url); if(fs.existsSync(tf)) Tm=await import(tf);
const SEG={ rich:[['R68-in',12100,12420],['R68-in',11250,11660]], lane:[['33-out',1380,2650],['R68-in',6200,7440],['33-in',5300,6500],['R68-in',2050,2560],['R68-out',7650,8620],['33-out',7060,8380]], turn:[['R68-in',5300,5700],['R68-out',5000,5450],['R68-in',10440,10860],['R68-in',11250,11660],['R68-in',12100,12420],['R68-in',13090,13190],['33-in',6700,7300],['R68-out',3520,4130],['R68-in',6040,6480],['33-out',5180,5560]] };
const list=set==='all'?[...SEG.lane,...SEG.turn]:set==='short'?[SEG.lane[1],SEG.turn[0],SEG.turn[3],SEG.turn[7]]:SEG[set];
let ev=[]; for(const k of ['collision','kerb','harsh','recover']) c.on(k,e=>ev.push([k,e?.type||e?.kind||e?.obstacle?.kind||'',+b.s.toFixed(0),+(e?.g||e?.speed||0).toFixed(2)]));
const EX=2.1-5*.12, GA=Math.min(1,.62+5*.076), curve=v=>Math.sign(v)*Math.abs(v)**EX*GA, inv=v=>Math.sign(v)*(Math.abs(v)/GA)**(1/EX), HALF=84;
const tot={}; const add=(k,v)=>tot[k]=(tot[k]||0)+v; const gaps=[],alongs=[],rows=[];
for (const seed of Array.from({length:seeds},(_,i)=>i+1)) for (const [r,s0,s1] of list) {
  let sd=seed*7919+s0; const rnd=()=>(sd=sd*16807%2147483647)/2147483647; for(let i=0;i<5;i++)rnd();
  c.settings={steerHelp:help}; c.emit('settings',c.settings); const R=c.data.routes[r],L=R.drive,p0=L.at(s0); await c.mods.net.ensure(p0.x,p0.y,500); c.mods.furniture.obstaclesNear(p0.x,p0.y,300); await new Promise(z=>setTimeout(z,120)); c.time+=400; ev=[];
  ax.steer=ax.throttle=ax.brake=0; ax.touch=mode==='new'; D.reset(s0,r); D.auto.on=false; b.handbrake=false; const isT=mode!=='pad'; c.mods.input.device=isT?'touch':'pad'; const M=isT&&Tm&&mode==='new'?new Tm.TouchDrive(c):null;
  const wall=1/fps, dt=Math.min(.05,wall), lag=(CL?.25:.15)+rnd()*.1+(fps<50?1.5*wall:0), px1=5+rnd()*3, hist=[]; let tw=0,next=0,want=0,down=false,x=0,xT=0,upT=0,nextUp=1.5+rnd()*2.5,go=0,br=0,pt=0,hold=0,stopI=R.stops.findIndex(s=>s.s>s0+25),still=0,wait=0,lastDir=0,rev=0,ls=0,n=0,sq=0,mx=0,mxS=0,mov=0,yj=0,py=0,over=0,helpS=0,missed=0,served=0,ox=[],bias=(rnd()-.5)*(CL?.3:.1),gain=CL?1.3+rnd()*.7:1, stops=[], latS=0;
  while(b.s<s1&&tw<700){
    tw+=wall; hist.push([tw,b.x,b.y,b.h,b.v,b.s,b.off]); while(hist.length>1&&hist[1][0]<=tw-lag)hist.shift(); const [,X,Y,H_,v,s,off]=hist[0];
    const st=R.stops[stopI], d=st?st.s-(D.DOOR??DOOR0)-s:1e9;
    if(isT){ if(st&&d<50&&b.v<10&&d>-2)b.ind=1; else if(b.ind===1)b.ind=0; } else if(st&&d<50&&d>-2&&v<10)b.ind=1; else if(b.ind===1)b.ind=0;
    if(tw>=next){ next=tw+.11+rnd()*.04;
      // eyes: a point some way up the road, on the line one would drive
      const la=(7+v*1.1)*(CL?.75:1),q=s+la,sh=D.track.shift(q),P=L.at(clamp(q,0,L.length)),h=L.smoothHeading(q),tx=P.x-Math.sin(h)*sh,ty=P.y+Math.cos(h)*sh,e0=Math.atan2(ty-Y,tx-X)-H_,e=Math.atan2(Math.sin(e0),Math.cos(e0))+(rnd()-.5)*.012;
      want=clamp(e*(v>6?5:2.6)*gain,-1,1); if(NOHANDS)want=0; if(Math.abs(want)<(CL?.1:.05))want=0;
      // feet
      let vt=b.limit*MPH*(CL?1.08:.97); for(let k=0;k<34;k+=3)vt=Math.min(vt,Math.sqrt((CL?5:3.4)+(CL?1.9:1.4)/Math.max(.004,Math.abs(D.track.curv(s+k)))+1.7*k));
      let need=0; if(st&&d>-1.2){const m=Math.max(.25,d*(1+bias)-v*lag); need=v*v/2/m;}
      if(wait>0){go=0;br=isT?0:.35;} else if(isT){ if(tw>=pt){ const g0=go,b0=br; const lim=st&&d<4&&d>-1.2&&v<1.2;
          if(br){ if(!(v>vt+.3||need>.55))br=0; } else if(v>vt+1.1||need>(CL?1.7:1.05)||lim&&d<.5&&v>.05){br=1;go=0;} 
          if(!br){ if(go){ if(v>vt-.1||need>.5)go=0; } else if(v<vt-.9&&need<.35&&!(lim&&d<.6))go=1; }
          if(g0!==go||b0!==br)pt=tw+.22+rnd()*.12; } }
      else { const a=need>(CL?1:.6)?-need*1.05:v>vt+.4?(CL?-1.4:-.9):clamp((vt-v)*.6,-.6,1); go=a>0?clamp(a,.0,.75):0; br=a<-.1?clamp(Math.sqrt(-a/2.7)*.95,0,.7):0; if(st&&d<.4&&d>-1.2){go=0;br=.45;} }
      // thumb
      if(isT){ const wx=(M?M.inv(want):inv(want))*HALF; if(tw>nextUp){down=false;upT=tw+.25+rnd()*.3;nextUp=upT+1.5+rnd()*2.5;} if(want===0&&rnd()<.35){down=false;} else if(tw>=upT&&want!==0){ if(!down){down=true;x=0;} } xT=down?Math.round(wx*(1+(rnd()-.5)*.25)/px1)*px1:0; } else xT=clamp(inv(want)*(1+(rnd()-.5)*.1),-1,1);
    }
    if(isT){ if(down){const m=320*wall; x+=clamp(xT-x,-m,m);} else x=0; const q=clamp(x/HALF,-1,1); if(M)M.update(dt,{x:q,down,go,br},ax); else {ax.steer=curve(q);ax.throttle=go;ax.brake=br;} }
    else { const m=6*wall; x+=clamp(xT-x,-m,m); ax.steer=curve(x);ax.throttle=go;ax.brake=br; }
    c.step(dt);
    const ha=Math.round(b.lock*1000)/1000-ls; if(Math.abs(ha)>.012){const g=Math.sign(ha); if(g!==lastDir&&lastDir)rev++; lastDir=g; ls=b.lock;}
    if(b.v>2){const o=b.off-D.track.shift(b.s); sq+=o*o;n++; if(Math.abs(o)>Math.abs(mx)){mx=o;mxS=b.s;} mov+=dt; helpS+=b.help||0; latS+=Math.abs(S.ay);} if(b.v>b.limit*MPH+1.1)over+=dt;
    if(st){ const dd=st.s-(D.DOOR??DOOR0)-b.s; if(wait>0){wait-=dt; if(wait<=0){stopI++; if(stopI>=R.stops.length)stopI=1e6;}} else if(b.v<.05&&Math.abs(dd)<9){still+=dt; if(still>.9){const g=D.gap(); gaps.push(g??4);alongs.push(-dd);stops.push([-dd,g]);served++;still=0;wait=1.5;}} else {still=0; if(dd<-9){missed++;stopI++;ev.push(['missed','',b.s|0,0]);}} }
  }
  const cnt=k=>ev.filter(e=>e[0]===k).length, hb=ev.filter(e=>e[0]==='harsh'&&e[1]==='brake').length; for(const [k,v] of Object.entries({km:(b.s-s0)/1000,t:tw,mov,kerb:cnt('kerb'),coll:cnt('collision'),rec:cnt('recover'),harshB:hb,harsh:cnt('harsh'),rev,sq,n,over,helpS,latS,missed,served,dnf:b.s<s1?1:0}))add(k,v);
  if(V)console.log(r,s0,'seed',seed,'to',b.s|0,'t',tw|0,'rms',Math.sqrt(sq/n).toFixed(2),'max',mx.toFixed(2)+'@'+(mxS|0),'rev',rev,'stops',stops.map(q=>q[0].toFixed(1)+'/'+q[1]?.toFixed(2)).join(' '),ev.filter(e=>e[0]!=='harsh'||V).map(e=>e.filter(z=>z!=='').join(':')).join(' ').slice(0,300));
  await new Promise(z=>setImmediate(z));
}
const T=tot,ok=gaps.filter((g,i)=>g<=.7&&Math.abs(alongs[i])<=2.5).length,abs=alongs.map(Math.abs);
console.log(`${mode} ${who} help ${help} ${fps}fps: ${T.km.toFixed(1)}km ${(T.km*3600/T.t/1.609).toFixed(1)}mph avg | kerb ${T.kerb} coll ${T.coll} rec ${T.rec} dnf ${T.dnf} | harsh brake ${T.harshB} other ${T.harsh-T.harshB} | rms ${Math.sqrt(T.sq/T.n).toFixed(2)} wheel reversals/min ${(T.rev/T.mov*60).toFixed(0)} | over limit ${(T.over/T.mov*100).toFixed(1)}% | stops ${T.served} missed ${T.missed} good ${ok} |along| ${(abs.reduce((a,b)=>a+b,0)/abs.length).toFixed(2)} max ${Math.max(...abs).toFixed(1)} gap ${(gaps.reduce((a,b)=>a+b,0)/gaps.length).toFixed(2)} max ${Math.max(...gaps).toFixed(2)} | helper ${(T.helpS/T.n).toFixed(2)}`); process.exit(0);
