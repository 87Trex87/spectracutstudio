'use strict';
/* Module: design-box (build 21). The Box maker app: FORMAthing's box engine (boxPlan, boxPanels and the book's flex
   bend), kept in a closure so its names stay out of the page, with the ScS screen at the end. */
const DZ_BOX = (() => {
/* A small stand-in for THREE.Vector3: the box engine only places panels in 3D for FORMAthing's preview. */
const THREE = { Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new THREE.Vector3(this.x, this.y, this.z); } add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; }
  setX(v) { this.x = v; return this; } setY(v) { this.y = v; return this; } setZ(v) { this.z = v; return this; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.multiplyScalar(1 / l); } } };
/* The narrowest a flex-cut slit or rib can be: about one beam width. Kerf itself is added at Export, not here. */
const kerfBeam = () => 0.15;
let boxSpec={w:120,h:80,d:100,inside:false,t:3,finger:10,kerf:0.2,fit:0,lid:'closed',
  shape:'box',hf:40,sides:6,radius:20,top:'closed',src:'rrect',slitW:0.8,slitPitch:2.5,catch:true,catchGrip:0.15,cols:1,rows:1,tray:false,trayH:30,drawers:1,dWidths:null,dHeights:null,drawerFit:0,hinge:'out',bayShelves:1,cab:null,
  rbPat:'straight',rbSeam:'plain',rbLen:0,rbBridge:0,rbPW:null,
  bkOver:3,bkSpine:'round',bkLatch:true,bkLatchType:'tab',bkFormer:true,handle:'cutout',handleSize:null,doorCatch:'none',magD:6,bedLen:0,bkPat:'straight',bkSlit:0.8,bkPitch:2.5,bkLen:20,bkBridge:3,bkPW:null,bkSized:false,
  geo:'ticosa',geoW:200,geoJoint:'clip',geoArm:6,geoIn:9,geoOpen:0,
  gbKind:'slide',gbMod:3,gbAxle:5,gbBlades:6,gbPort:0};
const nfmt=v=>{
  const n=+v;
  if(!isFinite(n))return '';
  return String(Math.round(n*1e4)/1e4);   // 0.1+0.2 is not 0.30000000000000004
};
/* ---- to Clipper and back --------------------------------------------- */
const brdToClip=rings=>rings.filter(r=>r.length>2).map(r=>
  r.map(q=>({X:Math.round(q.x*BOOL_SCALE),Y:Math.round(q.y*BOOL_SCALE)})));
const BOOL_SCALE=1000;    // Clipper counts in integers, so work in microns
let _clipLoad=null;
const brdFromClip=paths=>paths.filter(p=>p.length>2).map(p=>
  p.map(q=>({x:q.X/BOOL_SCALE,y:q.Y/BOOL_SCALE})));
function brdExec(ct,a,b){
  const C=window.ClipperLib, c=new C.Clipper();
  c.AddPaths(a,C.PolyType.ptSubject,true);
  if(b&&b.length)c.AddPaths(b,C.PolyType.ptClip,true);
  const out=[];
  /* Even-odd on both sides, because that is how this board's outlines are
     authored and drawn: a ring's hole is a second contour, and which way
     round it runs is not something the user should have to think about. */
  c.Execute(ct,out,C.PolyFillType.pftEvenOdd,C.PolyFillType.pftEvenOdd);
  return out;
}
/* Folded one operand at a time rather than all at once, because the two
   readings differ once there are three shapes: Intersect must mean the part
   common to ALL of them, not the part of the first that meets any of the
   others. Subtract is the odd one out - the base is cut by everything above
   it together, so the rest are welded first. */
function brdClipFold(op,groups){
  const C=window.ClipperLib;
  if(!groups.length)return[];
  if(groups.length===1)return groups[0];
  if(op==='subtract'){
    let clip=groups[1];
    for(let i=2;i<groups.length;i++)clip=brdExec(C.ClipType.ctUnion,clip,groups[i]);
    return brdExec(C.ClipType.ctDifference,groups[0],clip);
  }
  const ct=op==='add'?C.ClipType.ctUnion
          :op==='intersect'?C.ClipType.ctIntersection
          :op==='xor'?C.ClipType.ctXor
          :C.ClipType.ctUnion;      // unknown: weld, the least destructive read
  let acc=groups[0];
  for(let i=1;i<groups.length;i++)acc=brdExec(ct,acc,groups[i]);
  return acc;
}
function boxPinGeom(T,fit){
  const c=T/2+0.3;                      // air behind the lid: the corner's swing, and some
  const r=T*Math.SQRT2/2+0.2;           // the tongue's half-diagonal, and clearance to turn
  const wall=Math.max(1.5,T*0.5);       // material left round the hole
  const Az=T+c+T/2;                     // the pin's centre, in from the outside of the back
  return {c, r, wall, Az, cl:Math.max(0.3,(+fit||0)+0.2), ear:r-T/2+wall, earLen:Az+r+wall};
}
// the angle the lid swings to: open, and resting back against the box before it would bind
const BOX_LID_ANGLE=95;
function boxFingerCount(L,t,f){
  let n=Math.max(1,Math.round((L-2*t)/Math.max(0.5,f)));
  if(n%2===0)n=n>1?n-1:1;
  return n;
}
/* THE SHAPES OF BOX.
     Box    six square panels, closed or with a hinged lid.
     Slope  the front lower than the back and the top open - a recipe card
            holder, a display tray. Only the top edge of each side slopes, so
            every joint is still square and the fit is as exact as a box's.
     Poly   3 to 12 walls round a regular polygon, the base and top slotted
            through them. See boxPolyPanels for what an angled corner can
            and cannot do with a square-cut edge.
     Round  a base and top of any smooth outline, and one long wall bent
            round them by a flex cut. See boxRoundPanels. */
function boxPlan(){
  const s=boxSpec, sh=s.shape||'box', T=+s.t, f=+s.finger;
  const out={shape:sh,T,top:s.top==='open'?'open':(s.top==='lift'&&(sh==='round'||sh==='poly')?'lift':(s.top==='hinged'||s.top==='slide')&&sh==='poly'?s.top:'closed'),X:0,Y:0,Z:0};
  if(!(T>0))return {...out,error:'Set the thickness'};
  if(sh==='poly')return typeof boxPlanPoly==='function'?boxPlanPoly(out,s,T,f):{...out,error:'Not available'};
  if(sh==='round')return typeof boxPlanRound==='function'?boxPlanRound(out,s,T,f):{...out,error:'Not available'};
  if(sh==='drawer')return boxPlanDrawer(out,s,T,f);
  if(sh==='book')return boxPlanBook(out,s,T,f);
  if(sh==='geo')return boxPlanGeo(out,s,T,f);
  if(sh==='gearbox')return boxPlanGear(out,s,T,f);
  if(sh==='cupboard')return boxPlanCupboard(out,s,T,f);
  if(sh==='cabinet')return boxPlanCabinet(out,s,T,f);
  const add=s.inside?2*T:0;
  const X=s.w+add, Y=s.h+add, Z=s.d+add, lid=sh==='box'&&s.lid==='hinged';
  Object.assign(out,{X,Y,Z,lid,open:sh==='box'&&s.lid==='open'});
  const shortest=Math.min(X,Y,Z);
  if(shortest-2*T<1)return {...out,error:'Too small for '+nfmt(T)+'mm stock - every side must be more than twice the thickness'};
  out.nX=boxFingerCount(X,T,f); out.nY=boxFingerCount(Y,T,f); out.nZ=boxFingerCount(Z,T,f);
  out.wX=(X-2*T)/out.nX; out.wY=(Y-2*T)/out.nY; out.wZ=(Z-2*T)/out.nZ;
  let minW=Math.min(out.wX,out.wY,out.wZ);
  if(sh==='slope'){
    out.Yf=(+s.hf)+add;
    if(out.Yf>Y)return {...out,error:'The front has to be no taller than the back'};
    if(out.Yf-2*T<1)return {...out,error:'The front is too low for '+nfmt(T)+'mm stock'};
    out.nYf=boxFingerCount(out.Yf,T,f); out.wYf=(out.Yf-2*T)/out.nYf;
    minW=Math.min(minW,out.wYf);
    out.slope=Math.atan2(Y-out.Yf,Z)*180/Math.PI;
    /* Steeper than 45 degrees, the slope cuts the side away behind its top back
       fingers and leaves them loose. The back edge is jointed only as high as
       the side still reaches at its inner face, and the back takes the corner
       above that. */
    const kS=(Y-out.Yf)/Z;
    if(kS>1){
      out.Yj=Y-kS*T;
      if(out.Yj-2*T<1)return {...out,error:'Too steep a slope for '+nfmt(T)+'mm stock - make it deeper or the front taller'};
      out.nYj=boxFingerCount(out.Yj,T,f); out.wYj=(out.Yj-2*T)/out.nYj;
      minW=Math.min(minW,out.wYj);
    }
    if(s.lid==='slide'){
      /* The lid runs in the slope, a rail's depth under it, and out through
         a window in the front - the square box's sliding lid turned to lie
         along the slope. Everything is measured along the slope (s, from the
         top of the back) and down square to it (d). */
      const al=Math.atan2(Y-out.Yf,Z), ca=Math.cos(al), sa=Math.sin(al), k=Math.tan(al);
      const cl=Math.max(0.3,(+s.fit||0)+0.2), sH=Math.max(2*T,6), dmax=sH+T+cl;
      const sd={ca,sa,k,cl,sH,dmax,rr:Math.max(4,Math.min(9,(X-2*T)/8))};
      sd.hw1=Y-k*(Z-T)-sH/ca;                 // the top of the front's window
      sd.hw0=Y-k*Z-dmax/ca;                   // and its bottom
      sd.s0=(T+dmax*sa)/ca;                   // where the slot starts, clear of the back
      sd.hb=Y-sd.s0*sa-dmax*ca;               // the slot's lowest point at the back
      sd.l0=sd.s0+cl; sd.l1=(Z+(sH+cl)*sa)/ca; // the lid, from the back to flush with the front
      out.slide=sd;
      if(out.Yf-sd.hw1<T)return {...out,error:'The front is too low for a rail over a sliding lid'};
      if(sd.hw0-3*T<1)return {...out,error:'The front is too low for a sliding lid'};
      if(sd.hb-3*T<1)return {...out,error:'Too shallow at the back for a sliding lid'};
      sd.nb=boxFingerCount(sd.hb,T,f); sd.wb=(sd.hb-2*T)/sd.nb;
      sd.nf=boxFingerCount(sd.hw0,T,f); sd.wf=(sd.hw0-2*T)/sd.nf;
      minW=Math.min(out.wX,out.wZ,sd.wb,sd.wf);
      if(X-T-2*cl<4*T)return {...out,error:'Too narrow for a sliding lid'};
      if(sd.l1-sd.l0<2*sd.rr+4*T+6)return {...out,error:'Too short front to back for a sliding lid'};
    }
    if(s.lid==='hinged'){
      const al=Math.atan2(Y-out.Yf,Z), ca=Math.cos(al), sa=Math.sin(al);
      Object.assign(out,{lid:true,ca,sa});
      out.Yfp=out.Yf-T/ca;
      if(out.Yfp-2*T<1)return {...out,error:'The front is too low to carry a lid in '+nfmt(T)+'mm stock'};
      out.nYfp=boxFingerCount(out.Yfp,T,f); out.wYfp=(out.Yfp-2*T)/out.nYfp;
      minW=Math.min(minW,out.wYfp);
      const pin=boxPinGeom(T,s.fit);
      // the same distance in from the outside of the back as a box's lid pin
      const Au=pin.Az, Fu=Au+(T/2)*sa;
      Object.assign(pin,{Au, Ah:Y-Fu*Math.tan(al)-(T/2)*ca, sPin:Fu/ca, L:Z/ca,
        earE:pin.r-T/2+pin.wall, earU:Au+pin.r+pin.wall});
      out.pin=pin;
      if(pin.earU+sa*pin.earE>Z-2*T)return {...out,error:'Too short front to back for the lid pins'};
      if(X-2*T-2*pin.cl<2*T)return {...out,error:'Too narrow for a hinged lid'};
      const Pt=(sv,d)=>[sv*ca-d*sa, Y-sv*sa-d*ca], sB=pin.sPin-T/2;
      out.lidAngle=Math.max(30,Math.min(100,boxLidClearAngle(
        [Pt(sB,0),Pt(pin.L,0),Pt(pin.L,T),Pt(sB,T)],[[[0,0],[T,0],[T,Y],[0,Y]]],[Au,pin.Ah])-2));
      const c=boxCatchGeom(T,s);
      if(c){ c.s0=(Z-T-c.gap)/ca-c.L;
        if(c.s0*ca-T*sa>=pin.earU+sa*pin.earE+2)out.catch=c; else out.catchNote='no room for a catch between the pins and the front'; }
    }
  }
  if(lid){
    out.Yf=Y-T;
    if(out.Yf-2*T<1)return {...out,error:'Too shallow for a hinged lid - the front has to stand more than twice the thickness below it'};
    out.nYf=boxFingerCount(out.Yf,T,f); out.wYf=(out.Yf-2*T)/out.nYf;
    minW=Math.min(minW,out.wYf);
    out.pin=boxPinGeom(T,s.fit);
    if(out.pin.earLen>Z-2*T)return {...out,error:'Too short front to back for the lid pins'};
    if(X-2*T-2*out.pin.cl<2*T)return {...out,error:'Too narrow for a hinged lid'};
    const c=boxCatchGeom(T,s);
    if(c){ c.s0=Z-T-c.gap-c.L;
      if(c.s0>=out.pin.earLen+2)out.catch=c; else out.catchNote='no room for a catch between the pins and the front'; }
    const lt=boxLidLatch(s), room=X-2*T-2*out.pin.cl-4;
    if(lt==='key'){
      // the key's hole wants wood either side of it, so the tab is wider than the plain one would be
      const Lt=Math.max(8,Math.min(24,X*0.2)), kw=Math.max(5,Math.min(10,Lt*0.45)), tw=Math.max(Lt,kw+2*Math.max(2.5,T));
      if(tw<=room&&Z-T>tw)out.keyLock={tw,kw}; else out.catchNote='no room for a key lock across the front';
    }
    if(lt==='magnet'){
      const m=boxMagD(s), bw=m+8, bh=Math.max(10,m+6);
      if(bw<=room&&bh<Z-2*T-out.pin.earLen)out.magLatch={m,bw,bh}; else out.catchNote='no room for the magnet block behind the front';
    }
  }
  if(sh==='slope'&&!out.error&&((+s.cols||1)>1||(+s.rows||1)>1)){
    const cols=Math.max(1,Math.min(12,Math.round(+s.cols||1))), rows=Math.max(1,Math.min(12,Math.round(+s.rows||1)));
    const Yf=out.Yf, k=(Y-Yf)/Z, ca=Math.cos(Math.atan2(Y-Yf,Z));
    const cl=Math.max(0.5,(+s.fit||0)+0.3);
    /* How far below the slope line anything inside has to stop. See the note
       in the build script: square to the slope, then dropped vertically. */
    const dTop=s.lid==='hinged'?T/ca+cl : s.lid==='slide'?out.slide.dmax/ca+cl : 0;
    const hAt=u=>Y-k*u-T-dTop;                 // a divider's top, above the base
    const hFront=hAt(Z);
    if(hFront<Math.max(3*T,10))return {...out,error:'Too low at the front for dividers - raise the front or leave off the compartments'};
    const cx=(X-2*T-(cols-1)*T)/cols, cz=(Z-2*T-(rows-1)*T)/rows;
    if(Math.min(cx,cz)<Math.max(2*T,8))return {...out,error:'Too many compartments for that size'};
    const xs=[], zs=[];
    for(let i=1;i<cols;i++)xs.push(-X/2+T+i*cx+(i-1)*T+T/2);
    for(let j=1;j<rows;j++)zs.push(-Z/2+T+j*cz+(j-1)*T+T/2);
    out.sdiv={cols,rows,xs,zs,cx,cz,k,dTop,hBack:hAt(0),hFront};
  }
  if(sh==='box'&&s.lid==='lift'){
    // the walls stop one thickness short, and the lid makes up the height
    out.lift=true; out.Yw=Y-T; out.cl=Math.max(0.3,(+s.fit||0)+0.2);
    if(out.Yw-2*T<1)return {...out,error:'Too shallow for a lift-off lid'};
    out.nYw=boxFingerCount(out.Yw,T,f); out.wYw=(out.Yw-2*T)/out.nYw;
    minW=Math.min(out.wX,out.wZ,out.wYw);
    if(Math.min(X,Z)-2*T-2*out.cl<2*T)return {...out,error:'Too small for a lift-off lid'};
  }
  if(sh==='box'&&s.lid==='slide'){
    const cl=Math.max(0.3,(+s.fit||0)+0.2), sH=Math.max(2*T,6), yb=Y-sH-T-cl;
    out.slide={cl,sH,yb,ys:yb+T+cl,rr:Math.max(4,Math.min(9,(X-2*T)/8))};
    if(yb-3*T<1)return {...out,error:'Too shallow for a sliding lid'};
    out.slide.n=boxFingerCount(yb,T,f); out.slide.w=(yb-2*T)/out.slide.n;
    minW=Math.min(out.wX,out.wZ,out.slide.w);
    if(X-T-2*cl<4*T)return {...out,error:'Too narrow for a sliding lid'};
    if(Z<2*out.slide.rr+4*T+6)return {...out,error:'Too short front to back for a sliding lid'};
  }
  if(sh==='box'&&((+s.cols||1)>1||(+s.rows||1)>1||s.tray)){
    const cols=Math.max(1,Math.min(12,Math.round(+s.cols||1))), rows=Math.max(1,Math.min(12,Math.round(+s.rows||1)));
    const cl=Math.max(0.5,(+s.fit||0)+0.3), grid=cols>1||rows>1;
    // as high as anything inside may reach: the top, a lid's underside, a lift-off rim, a sliding lid
    const topLimit=out.open?Y:out.lift?out.Yw-T:out.slide?out.slide.yb:Y-T;
    const room=topLimit-(out.open?0:cl)-T;
    let trayH=0;
    if(s.tray){
      trayH=Math.min(+s.trayH||30,grid?room-Math.max(3*T,10):room);
      const tX=X-2*T-2*cl, tZ=Z-2*T-2*cl;
      if(trayH<3*T+2)return {...out,error:grid?'No room above the dividers for that tray - make it shallower or the box taller':'Too shallow for an inner tray'};
      if(Math.min(tX,tZ)<4*T+4)return {...out,error:'Too small inside for an inner tray'};
      out.tray={X:tX,Z:tZ,H:trayH,cl,y:T};
      for(const L of [tX,tZ,trayH]){ const n=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/n); }
    }
    if(grid){
      const Hd=room-trayH;
      if(Hd<Math.max(3*T,10))return {...out,error:'Too shallow for dividers'};
      const cx=(X-2*T-(cols-1)*T)/cols, cz=(Z-2*T-(rows-1)*T)/rows;
      if(Math.min(cx,cz)<Math.max(2*T,8))return {...out,error:'Too many compartments for that size'};
      const xs=[], zs=[];
      for(let i=1;i<cols;i++)xs.push(-X/2+T+i*cx+(i-1)*T+T/2);
      for(let j=1;j<rows;j++)zs.push(-Z/2+T+j*cz+(j-1)*T+T/2);
      const th=Math.max(4,Math.min(30,Hd*0.4));
      out.div={cols,rows,Hd,xs,zs,cx,cz,th,h0:(Hd-th)/2};
      if(out.tray)out.tray.y=T+Hd;
    }
  }
  if(minW-s.fit<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  return out;
}
/* A hinged lid's latch, on the plain box: the friction catch as ever, or a
   key lock or a magnet at the middle of the front - the same two the book
   box has. Older boxes only had the catch on or off, so that is read too. */
const BOX_LID_LATCHES=[
  ['catch','Catch','A small tab each side of the lid near the front, pressed into a notch a hair narrower than it, so the lid stays shut'],
  ['key','Key lock','A tab up from the front wall through a notch in the lid, and a tapered key pushed through the tab on top of the lid - the lid cannot open until the key is pulled'],
  ['magnet','Magnet','A block glued inside the top of the front wall and the lid above it each take a round magnet'],
  ['none','None','The lid just rests closed']];
function boxCatchGeom(T,s){
  if(s.catch===false)return null;
  if(s.shape==='box'&&boxLidLatch(s)!=='catch')return null;
  const L=Math.max(2*T,6), i=Math.max(0,+s.catchGrip||0);
  return {L,i,lead:Math.max(0.4,i+0.3),dl:T/3,gap:Math.max(2,T)};
}
// the notch, as [along the lid, depth down from the lid's top face]
function boxCatchNotch(c,s0,T){
  const s1=s0+c.L, a=s0+c.i/2, b=s1-c.i/2;
  return [[s0-c.lead,-1],[s1+c.lead,-1],[s1+c.lead,0],[b,c.dl],[b,T],[a,T],[a,c.dl],[s0-c.lead,0]];
}
/* The fingers along one edge of length L, as the stretches this panel fills,
   inside the two corners. */
function boxFingers(L,T,n,even,fit){
  const w=(L-2*T)/n, out=[];
  for(let k=0;k<n;k++){
    if(((k%2)===0)!==even)continue;
    const a=T+k*w+(k>0?fit/2:0), b=T+(k+1)*w-(k<n-1?fit/2:0);
    if(b-a>0.01)out.push([a,b]);
  }
  return out;
}
/* Rectangles [u0,h0,u1,h1] in a panel's own coordinates - u across, h UP
   from its bottom edge - for its middle, its corners and each edge. */
function boxKit(T,fit){
  const F=(L,n,even)=>boxFingers(L,T,n,even,fit);
  return {
    core:(W,H)=>[[T,T,W-T,H-T]],
    corners:(W,H)=>[[0,0,T,T],[W-T,0,W,T],[0,H-T,T,H],[W-T,H-T,W,H]],
    lo:(W,n,even)=>F(W,n,even).map(([a,b])=>[a,0,b,T]),
    hi:(W,H,n,even)=>F(W,n,even).map(([a,b])=>[a,H-T,b,H]),
    lf:(L,n,even)=>F(L,n,even).map(([a,b])=>[0,a,T,b]),
    rt:(W,L,n,even)=>F(L,n,even).map(([a,b])=>[W-T,a,W,b]),
  };
}
/* Where each panel goes: world = A + u*ea + h*eh + (depth into the stock)*ec,
   the box centred on x and z and standing on y = 0. */
function boxFrames(X,Y,Z){
  const V=(x,y,z)=>new THREE.Vector3(x,y,z);
  return {
    Front: {A:V(-X/2,0, Z/2), ea:V(1,0,0), eh:V(0,1,0), ec:V(0,0,-1)},
    Back:  {A:V(-X/2,0,-Z/2), ea:V(1,0,0), eh:V(0,1,0), ec:V(0,0,1)},
    Top:   {A:V(-X/2,Y,-Z/2), ea:V(1,0,0), eh:V(0,0,1), ec:V(0,-1,0)},
    Lid:   {A:V(-X/2,Y,-Z/2), ea:V(1,0,0), eh:V(0,0,1), ec:V(0,-1,0)},
    Bottom:{A:V(-X/2,0,-Z/2), ea:V(1,0,0), eh:V(0,0,1), ec:V(0,1,0)},
    // a side's u runs from the BACK, which is what puts a lid pin where its hole is
    Left:  {A:V(-X/2,0,-Z/2), ea:V(0,0,1), eh:V(0,1,0), ec:V(1,0,0)},
    Right: {A:V( X/2,0,-Z/2), ea:V(0,0,1), eh:V(0,1,0), ec:V(-1,0,0)},
  };
}
function boxSquarePanels(pl,fit){
  const {X,Y,Z,T,nX,nY,nZ}=pl, K=boxKit(T,fit), fr=boxFrames(X,Y,Z);
  const P=(...a)=>boxPanel(fr,...a);
  // top and bottom: the odd fingers against front and back, the even against the sides
  const tb=nm=>P(nm,X,Z,[...K.core(X,Z),...K.lo(X,nX,false),...K.hi(X,Z,nX,false),...K.lf(Z,nZ,true),...K.rt(X,Z,nZ,true)]);
  if(pl.open)return boxCubePanels(X,Y,Z,T,+boxSpec.finger,fit,['Front','Back','Left','Right','Bottom']);
  if(!pl.lid&&!pl.lift&&!pl.slide){
    const fb=nm=>P(nm,X,Y,[...K.core(X,Y),...K.corners(X,Y),...K.lo(X,nX,true),...K.hi(X,Y,nX,true),...K.lf(Y,nY,true),...K.rt(X,Y,nY,true)]);
    const lr=nm=>P(nm,Z,Y,[...K.core(Z,Y),...K.lo(Z,nZ,false),...K.hi(Z,Y,nZ,false),...K.lf(Y,nY,false),...K.rt(Z,Y,nY,false)]);
    return [fb('Front'),fb('Back'),tb('Top'),lr('Left'),lr('Right'),tb('Bottom')];
  }
  if(pl.slide){
    /* A SLIDING LID runs in a slot through each side, half a thickness into
       it, and out through a window in the front, with a rail over it the
       whole way round. A slot cut through a side would cut its rail off, so
       the joints change near the top: below the slot the edges are jointed
       as usual; the side takes the back corner from just under the slot to
       the top, which is what holds its rail on; the front keeps the outer
       half of each corner beside its window, which holds the front's rail
       on; and the lid stops against the back. */
    const {yb,ys,cl,n,rr}=pl.slide;
    const front=P('Front',X,Y,[[T,T,X-T,yb],...K.corners(X,yb),...K.lo(X,nX,true),
      ...K.lf(yb,n,true),...K.rt(X,yb,n,true),
      [0,yb-1,T/2,ys+1],[X-T/2,yb-1,X,ys+1],        // beside the window
      [0,ys,X,Y]]);                                 // the rail over it
    const back=P('Back',X,Y,[[T,T,X-T,Y],[0,0,T,T],[X-T,0,X,T],...K.lo(X,nX,true),
      ...K.lf(yb,n,true),...K.rt(X,yb,n,true)]);
    const side=nm=>P(nm,Z,Y,[[T,T,Z-T,yb],...K.lo(Z,nZ,false),...K.lf(yb,n,false),...K.rt(Z,yb,n,false),
      [0,yb-T,T,Y],                                 // the back corner, holding the rail
      [0,ys,Z-T,Y]]);                               // the rail over the slot
    const lidF=fr.Lid, lidP=P('Lid',X,Z,[[T/2+cl,T+cl,X-T/2-cl,Z]],
      {circles:[[X/2,Z-T-rr-3,rr]],frame:{...lidF,A:lidF.A.clone().setY(yb+T)}});
    return [front,back,lidP,side('Left'),side('Right'),tb('Bottom')];
  }
  if(pl.lift){
    /* An open box one thickness short of the height - front and back owning
       their corners and plain along the top, the sides plain along the top -
       with a plate on it the size of the box, and a rim glued under the plate
       that drops between the walls with a little clearance all round. */
    const {Yw,nYw,cl}=pl, fw=boxFrames(X,Yw,Z), Q=(...a)=>boxPanel(fw,...a);
    const fb=nm=>Q(nm,X,Yw,[...K.core(X,Yw),...K.corners(X,Yw),...K.lo(X,nX,true),
      [T,Yw-T,X-T,Yw],...K.lf(Yw,nYw,true),...K.rt(X,Yw,nYw,true)]);
    const lr=nm=>Q(nm,Z,Yw,[...K.core(Z,Yw),...K.lo(Z,nZ,false),...K.lf(Yw,nYw,false),
      ...K.rt(Z,Yw,nYw,false),[T,Yw-T,Z-T,Yw]]);
    const lidF=fr.Lid, rimF={...lidF,A:lidF.A.clone().setY(Yw)};
    const lidP=P('Lid',X,Z,[[0,0,X,Z]]);
    const rimP=Object.assign(P('Lid',X,Z,[[T+cl,T+cl,X-T-cl,Z-T-cl]]),{name:'Lid rim',frame:rimF});
    return [fb('Front'),fb('Back'),lidP,rimP,lr('Left'),lr('Right'),tb('Bottom')];
  }
  const {Yf,nYf,pin}=pl;
  const front=P('Front',X,Yf,[...K.core(X,Yf),...K.corners(X,Yf),...K.lo(X,nX,true),
    [T,Yf-T,X-T,Yf],...K.lf(Yf,nYf,true),...K.rt(X,Yf,nYf,true)]);
  const back=P('Back',X,Y,[...K.core(X,Y),...K.corners(X,Y),...K.lo(X,nX,true),
    [T,Y-T,X-T,Y],...K.lf(Y,nY,true),...K.rt(X,Y,nY,true)]);
  const side=nm=>P(nm,Z,Y+pin.ear,[...K.core(Z,Y),...K.lo(Z,nZ,false),...K.lf(Y,nY,false),
    ...K.rt(Z,Yf,nYf,false),         // fingers against the lower front
    [Z-T,Yf,Z,Y],                    // the top front corner the front no longer reaches
    [T,Y-T,Z-T,Y],                   // a plain top edge beside the lid
    [0,Y,pin.earLen,Y+pin.ear]],     // the ear over the hole
    {circles:[[pin.Az,Y-T/2,pin.r]],
     holePolys:pl.catch?[boxCatchNotch(pl.catch,pl.catch.s0,T).map(([sv,d])=>[sv,Y-d])]:[]});
  const lid=P('Lid',X,Z,[
    [T+pin.cl,T+pin.c,X-T-pin.cl,Z],             // the lid itself, between the sides
    [0,T+pin.c,T+pin.cl,2*T+pin.c],              // a square pin through the left side
    [X-T-pin.cl,T+pin.c,X,2*T+pin.c]],           // and through the right
    {pinH:pin.Az});
  if(pl.catch){ const c=pl.catch; lid.rects.push([0,c.s0,T+pin.cl+1,c.s0+c.L],[X-T-pin.cl-1,c.s0,X,c.s0+c.L]); }
  const extra=[], V=(x,y,z)=>new THREE.Vector3(x,y,z), cl=Math.max(0.3,(+fit||0)+0.2), mid=X/2;
  if(pl.keyLock){
    /* The book box's tusk lock, on the front. The tab comes up from the
       front wall through a notch in the lid's front edge and stands proud of
       it, with a hole just above the lid; the key lies flat on the lid and
       goes through the hole front to back. It is tapered, so the further it
       goes the harder it draws the lid down, and the hole starts a hair
       inside the lid so the key always bears on it. */
    const {tw,kw}=pl.keyLock, h1=Y+T+cl, tip=h1+Math.max(2.5,T);
    front.rects.push([mid-tw/2,Yf-1,mid+tw/2,tip]);
    front.holeRects.push([mid-kw/2-cl/2,Y-0.3,mid+kw/2+cl/2,h1]);
    lid.holeRects.push([mid-tw/2-cl,Z-T-cl,mid+tw/2+cl,Z+1]);
    const Lw=Math.max(24,4*T+14), g=Math.min(8,kw), wa=kw-1.2, wb=kw+1.2, wh=kw+6, Lk=Lw+g, H2=wh/2;
    extra.push({name:'Lock key',W:Lk,H:wh,rects:[],holeRects:[],circles:[[Lw+g/2,H2,Math.min(1.5,g/4)]],
      polys:[[[0,H2-wa/2],[Lw,H2-wb/2],[Lw,0],[Lk,0],[Lk,wh],[Lw,wh],[Lw,H2+wb/2],[0,H2+wa/2]]],
      // flat on the lid, the tip toward the back, where its width matches the hole; the head out past the front to pull it by
      frame:{A:V(-H2,Y,Z/2-T/2-Lw/2),ea:V(0,0,1),eh:V(1,0,0),ec:V(0,1,0)}});
  }
  if(pl.magLatch){
    // a magnet in the lid over a block glued to the inside of the front wall, just under the lid
    const {m,bw,bh}=pl.magLatch, r=m/2+0.05;
    lid.circles.push([mid,Z-T-bh/2,r]);
    extra.push({name:'Latch block',W:bw,H:bh,rects:[[0,0,bw,bh]],polys:[],holeRects:[],circles:[[bw/2,bh/2,r]],
      frame:{A:V(-bw/2,Y-2*T,Z/2-T-bh),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}});
  }
  return [front,back,lid,side('Left'),side('Right'),tb('Bottom'),...extra];
}
/* A sloped box. Front and back are as a lidded box has them - plain top
   edges, their corners their own - and the sides are cut along the line from
   the top of the back to the top of the front. The sides stay square to the
   front, back and base, so every joint is an ordinary right-angled one; the
   front and back simply have square tops, a shade proud of the slope on
   their inside edge. */
function boxSlopePanels(pl,fit){
  const {X,Y,Z,T,nX,nY,nZ,Yf}=pl, K=boxKit(T,fit), fr=boxFrames(X,Y,Z);
  const P=(...a)=>boxPanel(fr,...a);
  const lid=!!pl.lid, Yfr=lid?pl.Yfp:Yf, nYfr=lid?pl.nYfp:pl.nYf;
  // with a lid the front stands one lid-thickness lower, measured square to the slope
  const front=P('Front',X,Yfr,[...K.core(X,Yfr),...K.corners(X,Yfr),...K.lo(X,nX,true),
    [T,Yfr-T,X-T,Yfr],...K.lf(Yfr,nYfr,true),...K.rt(X,Yfr,nYfr,true)]);
  const Yj=pl.Yj||Y, nYj=pl.Yj?pl.nYj:nY;
  const back=P('Back',X,Y,[...K.core(X,Y),...K.corners(X,Y),...K.lo(X,nX,true),
    [T,Y-T,X-T,Y],...K.lf(Yj,nYj,true),...K.rt(X,Yj,nYj,true),
    ...(pl.Yj?[[0,Yj-T,T,Y],[X-T,Yj-T,X,Y]]:[])]);   // above the joint, the corner is the back's
  const k=(Y-Yf)/Z;
  const extra={clip:[[-1,-1],[Z+1,-1],[Z+1,Yf-k],[-1,Y+k]]};
  if(lid){
    // an ear standing square off the slope over each hole, clear of the back's corner
    const {pin,sa,ca}=pl, hs=u=>Y-k*u, e=pin.earE;
    extra.postPolys=[[[T,hs(T)-1],[pin.earU,hs(pin.earU)-1],[pin.earU+sa*e,hs(pin.earU)+ca*e],[T+sa*e,hs(T)+ca*e]]];
    extra.circles=[[pin.Au,pin.Ah,pin.r]];
    if(pl.catch)extra.holePolys=[boxCatchNotch(pl.catch,pl.catch.s0,T).map(([sv,d])=>[sv*ca-d*sa,Y-sv*sa-d*ca])];
  }
  const side=nm=>P(nm,Z,Y,[...K.core(Z,Y),...K.lo(Z,nZ,false),...K.lf(Yj,nYj,false),
    ...K.rt(Z,Yfr,nYfr,false),[Z-T,Yfr,Z,Y],[T,Y-T,Z-T,Y]],{...extra});
  const bottom=P('Bottom',X,Z,[...K.core(X,Z),...K.lo(X,nX,false),...K.hi(X,Z,nX,false),...K.lf(Z,nZ,true),...K.rt(X,Z,nZ,true)]);
  if(pl.slide){
    /* As the square box's sliding lid: below the slot the edges are jointed
       as usual; each side takes the back corner from just under its slot to
       the top, which holds its rail on; the front keeps the outer half of
       each corner beside its window, and its own rail over it. */
    const sd=pl.slide, {ca,sa}=sd, Pt=(sv,d)=>[sv*ca-d*sa,Y-sv*sa-d*ca], far=sd.l1+20;
    const sFront=P('Front',X,Yf,[[T,T,X-T,sd.hw0],...K.corners(X,sd.hw0),...K.lo(X,nX,true),
      ...K.lf(sd.hw0,sd.nf,true),...K.rt(X,sd.hw0,sd.nf,true),
      [0,sd.hw0-1,T/2,sd.hw1+1],[X-T/2,sd.hw0-1,X,sd.hw1+1],     // beside the window
      [0,sd.hw1,X,Yf]]);                                         // the rail over it
    const sBack=P('Back',X,Y,[[T,T,X-T,Y],[0,0,T,T],[X-T,0,X,T],...K.lo(X,nX,true),
      ...K.lf(sd.hb,sd.nb,true),...K.rt(X,sd.hb,sd.nb,true)]);
    const sSide=nm=>P(nm,Z,Y,[[T,T,Z-T,Y],...K.lo(Z,nZ,false),...K.lf(sd.hb,sd.nb,false),...K.rt(Z,sd.hw0,sd.nf,false),
      [Z-T,Yf-1,Z,Y]],                                           // over the front, up to the slope
      {clip:extra.clip,
       // the back corner, holding the rail - added after the slope is cut, so it reaches the back's full height
       postPolys:[[[0,sd.hb-T],[T,sd.hb-T],[T,Y],[0,Y]]],
       holePolys:[[Pt(sd.s0,sd.sH),Pt(far,sd.sH),Pt(far,sd.dmax),Pt(sd.s0,sd.dmax)]],   // the slot
       holeRects:[[Z-T,sd.hw0-T,Z+1,Yf]]});                      // the front's corner, beside its window
    const V=(x,y,z)=>new THREE.Vector3(x,y,z), dT=sd.sH+sd.cl;
    const lidP={name:'Lid',W:X,H:sd.l1,polys:[],holeRects:[],circles:[[X/2,sd.l1-T-sd.rr-3,sd.rr]],
      rects:[[T/2+sd.cl,sd.l0,X-T/2-sd.cl,sd.l1]],
      frame:{A:V(-X/2,Y-dT*ca,-Z/2-dT*sa),ea:V(1,0,0),eh:V(0,-sa,ca),ec:V(0,-ca,-sa)}};
    return [sFront,sBack,lidP,sSide('Left'),sSide('Right'),bottom];
  }
  if(!lid)return [front,back,side('Left'),side('Right'),bottom];
  /* The lid lies IN the slope: its u across, its h down the slope from the top
     of the back, its thickness square to the slope. Same pins as a box's lid,
     and the hole in each side is where the middle of the lid's thickness
     crosses them. */
  const {pin,sa,ca}=pl, sB=pin.sPin-T/2, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const lidP={name:'Lid',W:X,H:pin.L,polys:[],holeRects:[],circles:[],pinH:pin.sPin,
    rects:[[T+pin.cl,sB,X-T-pin.cl,pin.L],[0,sB,T+pin.cl,sB+T],[X-T-pin.cl,sB,X,sB+T]],
    frame:{A:V(-X/2,Y,-Z/2),ea:V(1,0,0),eh:V(0,-sa,ca),ec:V(0,-ca,-sa)}};
  if(pl.catch){ const c=pl.catch; lidP.rects.push([0,c.s0,T+pin.cl+1,c.s0+c.L],[X-T-pin.cl-1,c.s0,X,c.s0+c.L]); }
  return [front,back,lidP,side('Left'),side('Right'),bottom];
}
/* How far a lid can open before it touches anything: its cross-section
   turned about the pin, a degree at a time, against the parts beside it -
   all convex, so the separating-axis test settles each step exactly. */
function boxLidClearAngle(lidPts,obstacles,A){
  const rot=(p,t)=>{ const c=Math.cos(t), s=Math.sin(t), x=p[0]-A[0], y=p[1]-A[1]; return [A[0]+x*c-y*s, A[1]+x*s+y*c]; };
  const apart=(Pp,Q)=>{
    for(const poly of [Pp,Q])for(let i=0;i<poly.length;i++){
      const a=poly[i], b=poly[(i+1)%poly.length], nx=b[1]-a[1], ny=a[0]-b[0];
      let p0=Infinity,p1=-Infinity,q0=Infinity,q1=-Infinity;
      for(const p of Pp){ const d=p[0]*nx+p[1]*ny; p0=Math.min(p0,d); p1=Math.max(p1,d); }
      for(const q of Q){ const d=q[0]*nx+q[1]*ny; q0=Math.min(q0,d); q1=Math.max(q1,d); }
      if(p1<=q0+1e-6||q1<=p0+1e-6)return true;
    }
    return false;
  };
  let last=0;
  for(let deg=1;deg<=140;deg++){
    const L=lidPts.map(p=>rot(p,deg*Math.PI/180));
    if(obstacles.some(o=>!apart(L,o)))break;
    last=deg;
  }
  return last;
}
function boxPlanPoly(out,s,T,f){
  const PI=Math.PI;
  const n=Math.max(3,Math.min(12,Math.round(+s.sides||6)));
  const R=(+s.w)/2, Y=+s.h, lift=out.top==='lift', hinged=out.top==='hinged', sliding=out.top==='slide';
  // a sliding lid: every wall but the two carrying it stops at the lid's underside
  const slCl=Math.max(0.3,(+s.fit||0)+0.2), slH=Math.max(2*T,6), slYb=Y-slH-T-slCl;
  const Yw=lift?Y-T:sliding?slYb:Y;
  /* A hinged lid turns on pins through two walls that face each other across
     the box, and they have to face left and right so it opens at the front.
     With 4, 8 or 12 sides they already do; with 6 or 10 the box is turned a
     quarter so they do - a corner then points to the front. */
  const rot=(hinged||sliding)&&n%4===2?PI/2:0;
  const a=R*Math.cos(PI/n), side=2*R*Math.sin(PI/n);
  const Ri=(a-T)/Math.cos(PI/n), si=2*Ri*Math.sin(PI/n);
  /* At a corner sharper than square - a triangle's - the rule for the other
     shapes no longer holds: the wall that runs to the corner would poke out
     past its neighbour's outer face, and the neighbour would have to stop much
     further back. There the owner is pulled back just far enough to stay
     inside the other wall's face, and the other wall stops where the two no
     longer meet - found by testing their cross-sections against each other,
     not by a formula that only holds for square and wider. */
  const phiC=2*PI/n;
  let short=T*Math.sin(phiC), pull=0;
  if(phiC>PI/2+1e-9){
    pull=-T*Math.cos(phiC)/Math.sin(phiC);
    const cB=Math.cos(phiC), sB=Math.sin(phiC);
    const own=[[-6*T,-T],[-pull,-T],[-pull,0],[-6*T,0]];
    const other=s0=>[[s0,-T],[s0+6*T,-T],[s0+6*T,0],[s0,0]].map(([s,t])=>[s*cB+t*sB,-s*sB+t*cB]);
    const apart=(A,B)=>{ for(const poly of [A,B])for(let i=0;i<poly.length;i++){
        const a=poly[i], b=poly[(i+1)%poly.length], nx=b[1]-a[1], ny=a[0]-b[0];
        let p0=Infinity,p1=-Infinity,q0=Infinity,q1=-Infinity;
        for(const p of A){ const d=p[0]*nx+p[1]*ny; p0=Math.min(p0,d); p1=Math.max(p1,d); }
        for(const q of B){ const d=q[0]*nx+q[1]*ny; q0=Math.min(q0,d); q1=Math.max(q1,d); }
        if(p1<=q0+1e-9||q1<=p0+1e-9)return true; }
      return false; };
    let lo=0, hi=6*T;
    for(let k=0;k<48;k++){ const mid=(lo+hi)/2; if(apart(own,other(mid)))hi=mid; else lo=mid; }
    short=hi+0.01;
  }
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<n;i++){ const th=PI/2-PI/n+2*PI*i/n+rot, x=R*Math.cos(th), z=R*Math.sin(th);
    x0=Math.min(x0,x); x1=Math.max(x1,x); z0=Math.min(z0,z); z1=Math.max(z1,z); }
  Object.assign(out,{n,R,Y,Yw,rot,X:x1-x0,Z:z1-z0,a,side,Ri,si,short,pull,phi:360/n,tp:Math.tan(PI/n)});
  if(!(R>0)||!(Y>0))return {...out,error:'Set the size'};
  if(hinged&&n%2)return {...out,error:'A hinged lid needs an even number of sides, so two walls face each other to carry its pins'};
  if(sliding&&n%2)return {...out,error:'A sliding lid needs an even number of sides, so two walls face each other to carry it'};
  if(a-T<2*T)return {...out,error:'Too small across for '+nfmt(T)+'mm stock'};
  if((lift||sliding?Yw-2*T:Y-4*T)<4)return {...out,error:'Too short for the base and top to slot in'};
  if(side-2*short<Math.max(2,f))return {...out,error:'The sides are too short for corner fingers - fewer sides, or a wider box'};
  let m=Math.max(1,Math.round(si/(2*f)));
  const tw=m=>Math.min(f,si/m/2);
  // a slot has to stay clear of the corner the wall shares with its neighbour
  const clear=m=>T*out.tp+si/(2*m)-tw(m)/2>=short+0.5;
  while(m>1&&!clear(m))m--;
  if(!clear(m))return {...out,error:'The sides are too short for the base tabs'};
  out.m=m; out.tw=tw(m);
  out.nH=boxFingerCount(Yw,0,f); out.wH=Yw/out.nH;
  if(out.wH-s.fit<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  if(sliding){
    /* THE SLIDING LID runs in a slot through the two walls facing left and
       right, under a rail, and every other wall stops at its underside, so it
       slides out over them. It is the outline of the box cut to the width
       the slots allow, so it covers the top and sits flush with the outside;
       only its edges reach into the slots, and they stop short of the back,
       where the wall's rail is held on. */
    const zStop=-side/2+Math.max(short,T*out.tp)+Math.max(T,3);
    const w=a-T/2-slCl, zf=n%4===0?a:R;
    out.slide={cl:slCl,sH:slH,yb:slYb,zStop,w,zf,rr:Math.max(4,Math.min(9,2*w/8)),travel:2*zf};
    if(zStop+slCl+4*T>side/2)return {...out,error:'The sides are too short for a sliding lid - more sides, or a bigger box'};
    if(2*zf<2*out.slide.rr+4*T+6)return {...out,error:'Too small for a sliding lid'};
  }
  if(hinged){
    /* THE HINGED LID sits inside the walls, flush with their tops, on square
       pins that turn in round holes near the back of the two walls facing
       left and right, with an ear over each hole. It rests on a LEDGE - a
       strip round the inside, slotted through the walls like a top would be -
       which stops short in front of the pins, because behind them the lid
       dips into the box as it opens. */
    const pin=boxPinGeom(T,s.fit);
    const zc=-side/2+Math.max(short,T*out.tp)+0.5;      // clear of the back corner
    pin.za=zc+pin.r+pin.wall;                           // the pins' axis
    pin.zr=pin.za+T*Math.SQRT2/2+0.5;                   // where the ledge starts
    pin.zt=pin.za+pin.r+pin.wall+(+s.fit||0)/2+0.5;     // where its tabs may start
    pin.rl=Ri-pin.cl/Math.cos(PI/n);                    // the lid, clear of the walls
    pin.w=Math.max(2*T,5);                              // the ledge's width
    out.pin=pin;
    if(pin.zt+2*T>si/2)return {...out,error:'Too small front to back for the lid pins'};
    if(a-T-pin.w<2*T)return {...out,error:'Too small across for the lid ledge'};
    let zl0=Infinity, zl1=-Infinity;
    for(let i=0;i<n;i++){ const z=pin.rl*Math.sin(PI/2-PI/n+2*PI*i/n+rot); zl0=Math.min(zl0,z); zl1=Math.max(zl1,z); }
    out.lidAngle=Math.max(30,Math.min(100,boxLidClearAngle([[zl0,Y-T],[zl1,Y-T],[zl1,Y],[zl0,Y]],
      [[[pin.zr,Y-2*T],[zl1+T,Y-2*T],[zl1+T,Y-T],[pin.zr,Y-T]]],[pin.za,Y-T/2])-2));
    const c=boxCatchGeom(T,s);
    if(c){ c.z1=side/2-Math.max(short,T*out.tp)-2; c.z0=c.z1-c.L;
      if(c.z0>=pin.za+pin.r+pin.wall+2)out.catch=c; else out.catchNote='no room for a catch between the pins and the front'; }
  }
  /* DOORS IN THE WALLS. Any wall can be a door instead: the same wall's
     outline, less a gap all round, swinging out on square pins through the
     base and the top (or, under a hinged lid, the ledge the lid rests on) -
     the way a cupboard door does. The base and top reach out under and over
     it to hold the pins. With a hinged lid a door has to be in front of the
     lid's pins, where the ledge runs, and not in the two walls carrying them. */
  const want=[...new Set((Array.isArray(s.polyDoors)?s.polyDoors:[]).map(Number).filter(i=>Number.isInteger(i)&&i>=0&&i<n))];
  if(want.length){
    if(!(out.top==='closed'||hinged))return {...out,error:'A door pins into the base and the top - choose a Closed or Hinged top for doors'};
    const gap=Math.max(0.6,(+s.fit||0)+0.4);
    if(side-2*short-2*gap<4*T+4)return {...out,error:'The walls are too narrow for a door - fewer sides, or a wider box'};
    if(Y-4*T-2*gap<6*T)return {...out,error:'Too short for a door'};
    if(hinged)for(const i of want){
      const t0=PI/2-PI/n+2*PI*i/n+rot, t1=t0+2*PI/n, mz=(Math.sin(t0)+Math.sin(t1))/2;
      if(Math.abs(mz)<1e-6)return {...out,error:'Wall '+(i+1)+' carries a lid pin - pick a wall in front of the pins for a door'};
      const zmin=Math.min(R*Math.sin(t0),R*Math.sin(t1),Ri*Math.sin(t0),Ri*Math.sin(t1));
      if(zmin<out.pin.zr+1)return {...out,error:'Under a hinged lid a door goes in front of the lid\u2019s pins - wall '+(i+1)+' is behind them'};
    }
    out.doors={list:want,gap,pin:boxPinGeom(T,s.fit),hinge:s.pdHinge==='right'?'right':'left'};
  }
  return out;
}
function boxPolyPanels(pl,fit){
  const {n,R,Y,T,si,short,m,tw,nH,wH,side,tp}=pl, PI=Math.PI, rot=pl.rot||0;
  const V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const th=i=>PI/2-PI/n+2*PI*i/n+rot;
  const Vo=i=>({x:R*Math.cos(th(i)),z:R*Math.sin(th(i))});
  const Vi=i=>({x:pl.Ri*Math.cos(th(i)),z:pl.Ri*Math.sin(th(i))});
  const closed=pl.top==='closed', lift=pl.top==='lift', hinged=pl.top==='hinged', Yw=pl.Yw, pin=pl.pin;
  const sl=pl.top==='slide'?pl.slide:null;
  const tabs=[]; for(let j=0;j<m;j++)tabs.push(si*(j+0.5)/m);
  // the base sits one thickness up; the top one thickness down
  const plates=[{name:'Bottom',y0:T,up:true}];
  if(closed)plates.push({name:'Top',y0:Y-2*T,up:false});
  // one wall, the same for every side: its right corner owns the even fingers
  const wall=[[short,0,side-short,Yw]];
  for(let k=0;k<nH;k++){
    const h0=k*wH+(k>0?fit/2:0), h1=(k+1)*wH-(k<nH-1?fit/2:0);
    wall.push(k%2===0?[side-short,h0,side-(pl.pull||0),h1]:[pl.pull||0,h0,short,h1]);
  }
  const slotAt=(t,y0)=>{ const u=T*tp+t; return [u-tw/2-fit/2,y0-fit/2,u+tw/2+fit/2,y0+T+fit/2]; };
  // the plates' outline, and a tab out through each wall - kept per wall, with how far back it reaches
  const inner=[]; for(let i=0;i<n;i++){ const q=Vi(i); inner.push([q.x+R,q.z+R]); }
  const tabInfo=[];
  for(let i=0;i<n;i++){
    const a=Vi(i), b=Vi((i+1)%n), list=[];
    const ex=(b.x-a.x)/si, ez=(b.z-a.z)/si;
    const mx=(a.x+b.x)/2, mz=(a.z+b.z)/2, ml=Math.hypot(mx,mz), ox=mx/ml*T, oz=mz/ml*T;
    for(const t of tabs){
      const p0x=a.x+ex*(t-tw/2), p0z=a.z+ez*(t-tw/2), p1x=a.x+ex*(t+tw/2), p1z=a.z+ez*(t+tw/2);
      // reaching half a millimetre back into the plate, so on a slanted edge the
      // tab is welded on rather than touching it along a line the rounding misses
      const bx=-ox/T*0.5, bz=-oz/T*0.5;
      list.push({t,zmin:Math.min(p0z,p1z,p0z+oz,p1z+oz),zmax:Math.max(p0z,p1z,p0z+oz,p1z+oz),pin:Math.abs(mz)<1e-6,
        poly:[[p0x+bx+R,p0z+bz+R],[p1x+bx+R,p1z+bz+R],[p1x+ox+R,p1z+oz+R],[p0x+ox+R,p0z+oz+R]]});
    }
    tabInfo.push(list);
  }
  // the doors: each one, the strip of base and top that reaches out to hold it, and its pin holes
  const DR=pl.doors, doorSet=new Set(DR?DR.list:[]), doorExt=[], doorPins=[], doorParts=[], doorTopTabs=[], notchTop=[], notchBot=[];
  if(DR)for(const i of DR.list){
    const a=Vo(i), b=Vo((i+1)%n), ea=V(b.x-a.x,0,b.z-a.z).normalize(), ec=V(-(a.x+b.x)/2,0,-(a.z+b.z)/2).normalize();
    const W=(u,d)=>[a.x+ea.x*u+ec.x*d+R,a.z+ea.z*u+ec.z*d+R];
    /* The door stands back from the wall line, as a cupboard's does, far
       enough that its pin hole has a full wall of wood between it and the
       plate's outer edge - in line with the walls it would break out. */
    const e=Math.max(0,DR.pin.r+DR.pin.wall-T/2);
    doorExt.push([W(short,0),W(side-short,0),W(side-short,e+T+0.5),W(short,e+T+0.5)]);
    // seen from outside a wall runs right to left, so a door hinged on the right turns at its low end
    // on its hinge side the door stands off the end of the strip far enough that the pin's hole keeps a wall of wood there too
    const low=DR.hinge==='right', hg=Math.max(DR.gap,DR.pin.r+DR.pin.wall-T/2);
    const u0=short+(low?hg:DR.gap), u1=side-short-(low?DR.gap:hg), pu=low?u0+T/2:u1-T/2;
    const y0d=2*T+DR.gap, y1d=Y-2*T-DR.gap, pp=W(pu,e+T/2);
    doorPins.push([pp[0],pp[1],DR.pin.r]);
    const rp=Math.max(4,Math.min(8,(u1-u0)/8)), fu=low?u1-rp-6:u0+rp+6, nm='Door '+(i+1);
    const door={name:nm,W:side,H:Yw,polys:[],holeRects:[],circles:[],
      rects:[[u0,y0d,u1,y1d],[pu-T/2,T,pu+T/2,y0d+1],[pu-T/2,y1d-1,pu+T/2,Y-T]],
      doorAxis:{x:pp[0]-R,y:(y0d+y1d)/2,z:pp[1]-R,side:low?'R':'L',angle:110},
      frame:{A:V(a.x+ec.x*e,0,a.z+ec.z*e),ea,eh:V(0,1,0),ec}};
    doorParts.push(door,...boxAddHandle(door,[u0,y0d,u1,y1d],{kind:'door',side:low?'L':'R',prefix:nm+' ',owner:nm,cutout:[fu,(y0d+y1d)/2,rp]},fit));
    /* ITS CATCH, worked in the wall's own terms - along it, up, and in from
       its outer line - so it is the same on whichever way the wall faces.
       A stop is a block under the top (or the lid's ledge) just behind the
       door's opening edge; a magnet goes through that block and the door.
       A turn button turns on a square pin out of the top's outer edge, over
       the door, as a cupboard's does out of the panel above its door. */
    const ck=boxSpec.doorCatch==='grip'?'grip':boxDoorCatch(boxSpec), P3=(u,y,d)=>V(a.x+ea.x*u+ec.x*d,y,a.z+ea.z*u+ec.z*d);
    const open1=low?u1:u0, inw=low?-1:1;           // the opening edge, and which way is back along the door from it
    if(ck==='stop'||ck==='magnet'){
      const m=boxMagD(boxSpec), bw=Math.min(Math.max(14,m+8),u1-u0-2*T), bh=Math.max(14,m+8), yb=Y-2*T-bh;
      const ub=low?open1-bw:open1;
      const blk={name:'Catch '+(i+1),W:bw,H:bh,rects:[[0,0,bw,bh]],polys:[],holeRects:[],circles:[],
        frame:{A:P3(ub,yb,e+T),ea,eh:V(0,1,0),ec}};
      if(ck==='magnet'){
        const r=m/2+0.05, cu=open1+inw*Math.max(m/2+2.5,bw/2), cy=yb+bh/2;
        blk.circles.push([cu-ub,bh/2,r]); door.circles.push([cu,cy,r]);
      }
      doorParts.push(blk);
    }else if(ck==='grip'){
      /* THE BOX'S CATCH, on a door: a tab at the top and the bottom of its
         opening edge, into the top and base as far as the pins go, and a
         notch in each for it - open to the outside, since the edge swings in
         square to the wall at the last, with a lead-in at the mouth and GRIP
         narrower than the tab where it comes to rest, so it is pressed in
         and held by friction. */
      const L=Math.max(2*T,6), gi=Math.max(0,+boxSpec.catchGrip||0), lead=Math.max(0.4,gi+0.3);
      const uc=open1+inw*(L/2+lead+1.5), a0=uc-L/2+gi/2, b0=uc+L/2-gi/2, dEnd=e+T+0.3;
      door.rects.push([uc-L/2,y1d-1,uc+L/2,Y-T],[uc-L/2,T,uc+L/2,y0d+1]);
      const notch=[W(uc-L/2-lead,-1),W(uc+L/2+lead,-1),W(uc+L/2+lead,0),W(b0,e),W(b0,dEnd),W(a0,dEnd),W(a0,e),W(uc-L/2-lead,0)];
      notchTop.push(notch); notchBot.push(notch.map(q=>q.slice()));
    }else if(ck==='turn'){
      const R2=Math.max(5,0.9*T+3), ut=open1+inw*(R2+1), yc=Y-1.5*T, La=0.5*T+DR.gap+10;
      const rh=T*Math.SQRT1_2+(+fit||0)/2+0.15, dB=-0.5-T, dW=dB-0.3-T, dEnd=dW-0.2;
      // the pin, out of the top's outer edge
      doorTopTabs.push([W(ut-T/2,1),W(ut+T/2,1),W(ut+T/2,dEnd),W(ut-T/2,dEnd)]);
      doorParts.push({name:'Turn button '+(i+1),W:2*R2,H:La+R2,rects:[],holeRects:[],
        polys:[boxStadium(R2,(La+R2)/2,La+R2,2*R2,false)],circles:[[R2,La,rh]],
        frame:{A:P3(ut-R2,yc-La,dB),ea,eh:V(0,1,0),ec}});
      const w=Math.max(T+6,2*R2-2), q=T/2+0.05;
      doorParts.push({name:'Turn washer '+(i+1),W:w,H:w,rects:[[0,0,w,w]],polys:[],circles:[],
        holeRects:[[w/2-q,w/2-q,w/2+q,w/2+q]],
        frame:{A:P3(ut-w/2,yc-w/2,dW),ea,eh:V(0,1,0),ec}});
    }
  }
  const cat=pl.catch;
  // a ledge tab keeps clear of the pins, and of the catch's notch in the same wall
  const ledgeTab=tb=>hinged&&tb.zmin>=pin.zt&&!(cat&&tb.pin&&tb.zmax>cat.z0-cat.lead-2&&tb.zmin<cat.z1+cat.lead+2);
  const panels=[];
  for(let i=0;i<n;i++){
    const a=Vo(i), b=Vo((i+1)%n);
    const ea=V(b.x-a.x,0,b.z-a.z).normalize();
    const ec=V(-(a.x+b.x)/2,0,-(a.z+b.z)/2).normalize();   // inward, square to the wall
    if(doorSet.has(i))continue;
    // beside a door a wall keeps no fingers at that corner - there is nothing there to take them
    const rects=wall.filter((r,k)=>!(k>0&&((k-1)%2===0?doorSet.has((i+1)%n):doorSet.has((i-1+n)%n))));
    const holes=[], circles=[], holePolys=[];
    for(const p of plates)for(const t of tabs)holes.push(slotAt(t,p.y0));
    if(hinged){
      for(const tb of tabInfo[i])if(ledgeTab(tb))holes.push(slotAt(tb.t,Y-2*T));
      if(Math.abs(ec.z)<1e-6){
        // a wall facing left or right carries a pin: the hole, and an ear over it
        const uh=(pin.za-a.z)*ea.z;
        circles.push([uh,Y-T/2,pin.r]);
        rects.push([uh-pin.r-pin.wall,Y-1,uh+pin.r+pin.wall,Y+pin.r-T/2+pin.wall]);
        if(cat)holePolys.push(boxCatchNotch(cat,cat.z0,T).map(([z,d])=>[(z-a.z)*ea.z,Y-d]));
      }
    }
    if(sl&&Math.abs(ec.z)<1e-6){
      // a wall that carries the lid: on up past the others, a slot the lid runs in, a rail over it
      const uz=z=>(z-a.z)*ea.z, u1=uz(sl.zStop), u2=uz(side/2+1);
      rects.push([0,sl.yb,side,Y]);
      holes.push([Math.min(u1,u2),sl.yb,Math.max(u1,u2),sl.yb+T+sl.cl]);
    }
    panels.push({name:'Wall '+(i+1),W:side,H:Yw,rects,holeRects:holes,holePolys,polys:[],circles,
      frame:{A:V(a.x,0,a.z),ea,eh:V(0,1,0),ec}});
  }
  const allTabs=tabInfo.flatMap((l,i)=>doorSet.has(i)?[]:l.map(tb=>tb.poly));
  for(const p of plates){
    panels.push({name:p.name,W:2*R,H:2*R,rects:[],polys:[inner,...allTabs,...doorExt,...(p.up?[]:doorTopTabs)],holePolys:(p.up?notchBot:notchTop).map(r=>r.map(q=>q.slice())),holeRects:[],circles:doorPins.map(c=>c.slice()),
      frame:p.up?{A:V(-R,T,-R),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}
                :{A:V(-R,Y-T,-R),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,-1,0)}});
  }
  // a lift-off lid: the outside of the walls on top of them, and a rim under it inside them
  if(lift){
    const cl=Math.max(0.3,fit+0.2), rr=pl.Ri-cl/Math.cos(PI/n), outer=[], rim=[];
    for(let i=0;i<n;i++){ const q=Vo(i); outer.push([q.x+R,q.z+R]); rim.push([rr*Math.cos(th(i))+R,rr*Math.sin(th(i))+R]); }
    const up=y=>({A:V(-R,y,-R),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)});
    panels.push({name:'Lid',W:2*R,H:2*R,rects:[],polys:[outer],holeRects:[],circles:[],frame:up(Yw)});
    panels.push({name:'Lid rim',W:2*R,H:2*R,rects:[],polys:[rim],holeRects:[],circles:[],frame:up(Yw-T)});
  }
  if(sl){
    const outer=[]; for(let i=0;i<n;i++){ const q=Vo(i); outer.push([q.x+R,q.z+R]); }
    const edge=R+pl.a-T-sl.cl, stop=sl.zStop+sl.cl+R;
    panels.push({name:'Lid',W:2*R,H:2*R,rects:[],polys:[outer],
      clip:[[R-sl.w,-1],[R+sl.w,-1],[R+sl.w,2*R+1],[R-sl.w,2*R+1]],       // as wide as the slots allow
      holeRects:[[edge,-1,2*R+1,stop],[-1,-1,2*R-edge,stop]],              // its edges stop short of the back
      circles:[[R,R+sl.zf-T-sl.rr-3,sl.rr]],                               // a finger hole near the front
      frame:{A:V(-R,sl.yb+T,-R),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,-1,0)}});
  }
  if(hinged){
    const lidPoly=[], open=[], ro=(pl.a-T-pin.w)/Math.cos(PI/n);
    for(let i=0;i<n;i++){ const c=Math.cos(th(i)), s=Math.sin(th(i));
      lidPoly.push([pin.rl*c+R,pin.rl*s+R]); open.push([ro*c+R,ro*s+R]); }
    const kept=tabInfo.flatMap((l,i)=>doorSet.has(i)?[]:l.filter(ledgeTab).map(tb=>tb.poly));
    if(!kept.length)throw new Error('Too small for the lid ledge to slot into the walls');
    const hz=pin.za+R, down=y=>({A:V(-R,y,-R),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,-1,0)});
    panels.push({name:'Lid',W:2*R,H:2*R,polys:[lidPoly],holeRects:[],circles:[],pinH:hz,
      rects:[[R-pl.a,hz-T/2,R-pl.a+T+pin.cl+1,hz+T/2],        // a pin out through the left wall
             [R+pl.a-T-pin.cl-1,hz-T/2,R+pl.a,hz+T/2],        // and the right
             ...(cat?[[R-pl.a,cat.z0+R,R-pl.a+T+pin.cl+1,cat.z1+R],   // the catch tabs
                      [R+pl.a-T-pin.cl-1,cat.z0+R,R+pl.a,cat.z1+R]]:[])],
      frame:down(Y)});
    panels.push({name:'Lid ledge',W:2*R,H:2*R,rects:[],polys:[inner,...kept,...doorExt,...doorTopTabs],holePolys:[open,...notchTop],holeRects:[],circles:doorPins.map(c=>c.slice()),
      clip:[[-1,pin.zr+R],[2*R+1,pin.zr+R],[2*R+1,2*R+1],[-1,2*R+1]],
      frame:down(Y-T)});
  }
  return [...panels,...doorParts];
}
const BOX_RANK={Front:0,Back:0,Top:1,Bottom:1,Left:2,Right:2};
// the side beyond each edge of a panel: [bottom (h=0), top (h=H), left (u=0), right (u=W)]
const BOX_FACE_EDGES={Front:['Bottom','Top','Left','Right'],Back:['Bottom','Top','Left','Right'],
  Top:['Back','Front','Left','Right'],Bottom:['Back','Front','Left','Right'],
  Left:['Bottom','Top','Back','Front'],Right:['Bottom','Top','Back','Front']};
function boxCubePanels(X,Y,Z,T,f,fit,faces,opt){
  opt=opt||{};
  const K=boxKit(T,fit), fr=boxFrames(X,Y,Z), has=new Set(faces), off=opt.offset||new THREE.Vector3();
  const dims={Front:[X,Y],Back:[X,Y],Top:[X,Z],Bottom:[X,Z],Left:[Z,Y],Right:[Z,Y]};
  const cnt=L=>boxFingerCount(L,T,f);
  return faces.map(nm=>{
    const [W,H]=dims[nm], [eb,et,el,er]=BOX_FACE_EDGES[nm], r=BOX_RANK[nm];
    const even=nb=>r<BOX_RANK[nb];
    const rects=[[T,T,W-T,H-T]];
    rects.push(...(has.has(eb)?K.lo(W,cnt(W),even(eb)):[[T,0,W-T,T]]));
    rects.push(...(has.has(et)?K.hi(W,H,cnt(W),even(et)):[[T,H-T,W-T,H]]));
    rects.push(...(has.has(el)?K.lf(H,cnt(H),even(el)):[[0,T,T,H-T]]));
    rects.push(...(has.has(er)?K.rt(W,H,cnt(H),even(er)):[[W-T,T,W,H-T]]));
    // a corner is this panel's when no side present beside it outranks it
    const own=(a,b)=>[a,b].every(nb=>!has.has(nb)||BOX_RANK[nb]>r);
    if(own(eb,el))rects.push([0,0,T,T]);
    if(own(eb,er))rects.push([W-T,0,W,T]);
    if(own(et,el))rects.push([0,H-T,T,H]);
    if(own(et,er))rects.push([W-T,H-T,W,H]);
    const f0=fr[nm];
    return {name:(opt.prefix||'')+nm,face:nm,W,H,rects,polys:[],holeRects:[],circles:[],
      frame:{...f0,A:f0.A.clone().add(off)}};
  });
}
/* The dividers a SLOPED box's plan asks for. The square box's are rectangles
   all of one height; these are cut to the slope, so they are built here rather
   than bent out of boxInterior. See the note in the build script. */
function boxSlopeInterior(pl,fit,pans){
  const d=pl.sdiv;
  if(!d)return pans;
  const {X,Y,Z,T}=pl, {xs,zs,k,dTop}=d;
  const V=(x,y,z)=>new THREE.Vector3(x,y,z), out=pans.slice(), w=T+fit;
  const hAt=u=>Y-k*u-T-dTop;
  const slotIn=(nm,rect)=>{ const p=pans.find(q=>q.name===nm); if(p)p.holeRects=(p.holeRects||[]).concat([rect]); };
  /* A tab band centred in the height available at that end - the SHORTEST part
     of the end, one thickness in, so the clip cannot reach a tab's corner. */
  const band=h=>{ const th=Math.max(4,Math.min(30,h*0.4)), h0=(h-th)/2; return [h0,h0+th]; };
  xs.forEach((x,i)=>{
    const hb=hAt(0), [b0,b1]=band(hAt(T)), [f0,f1]=band(hAt(Z));
    out.push({name:'Divider '+(i+1),W:Z,H:hb,polys:[],circles:[],
      rects:[[T,0,Z-T,hb],[0,b0,T,b1],[Z-T,f0,Z,f1]],
      // the side's own clip line, dropped by the base - same slope, one rule
      clip:[[-1,-1],[Z+1,-1],[Z+1,hAt(Z)-k],[-1,hAt(0)+k]],
      // halved with every divider across: slotted up from the bottom
      holeRects:zs.map(z=>{ const u=z+Z/2; return [u-w/2,-1,u+w/2,hAt(u)/2+fit/2]; }),
      frame:{A:V(x-T/2,T,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}});
    slotIn('Back', [x+X/2-w/2,T+b0-fit/2,x+X/2+w/2,T+b1+fit/2]);
    slotIn('Front',[x+X/2-w/2,T+f0-fit/2,x+X/2+w/2,T+f1+fit/2]);
  });
  zs.forEach((z,j)=>{
    const u=z+Z/2, h=hAt(u), [c0,c1]=band(h);
    out.push({name:'Divider across '+(j+1),W:X,H:h,polys:[],circles:[],
      rects:[[T,0,X-T,h],[0,c0,T,c1],[X-T,c0,X,c1]],
      // halved the other way: slotted down from the top
      holeRects:xs.map(x=>{ const ux=x+X/2; return [ux-w/2,h/2-fit/2,ux+w/2,h+1]; }),
      frame:{A:V(-X/2,T,z-T/2),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,1)}});
    for(const nm of ['Left','Right'])slotIn(nm,[u-w/2,T+c0-fit/2,u+w/2,T+c1+fit/2]);
  });
  return out;
}
// the dividers and tray a square box's plan asks for, and the slots they need in its walls
function boxInterior(pl,fit,pans){
  const d=pl.div, t=pl.tray;
  if(!d&&!t)return pans;
  const {X,Z,T}=pl, V=(x,y,z)=>new THREE.Vector3(x,y,z), f=+boxSpec.finger, out=pans.slice();
  const slotIn=(nm,rect)=>{ const p=pans.find(q=>q.name===nm); if(p)p.holeRects=(p.holeRects||[]).concat([rect]); };
  if(d){
    const {Hd,xs,zs,th,h0}=d, h1=h0+th, w=T+fit;
    const ends=L=>[[0,h0,T,h1],[L-T,h0,L,h1]];
    xs.forEach((x,i)=>{
      // front to back, slotted up from the bottom where the cross dividers pass
      out.push({name:'Divider '+(i+1),W:Z,H:Hd,rects:[[T,0,Z-T,Hd],...ends(Z)],polys:[],circles:[],
        holeRects:zs.map(z=>{ const u=z+Z/2; return [u-w/2,-1,u+w/2,Hd/2+fit/2]; }),
        frame:{A:V(x-T/2,T,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}});
      for(const nm of ['Front','Back'])slotIn(nm,[x+X/2-w/2,T+h0-fit/2,x+X/2+w/2,T+h1+fit/2]);
    });
    zs.forEach((z,j)=>{
      // across, slotted down from the top
      out.push({name:'Divider across '+(j+1),W:X,H:Hd,rects:[[T,0,X-T,Hd],...ends(X)],polys:[],circles:[],
        holeRects:xs.map(x=>{ const u=x+X/2; return [u-w/2,Hd/2-fit/2,u+w/2,Hd+1]; }),
        frame:{A:V(-X/2,T,z-T/2),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,1)}});
      for(const nm of ['Left','Right'])slotIn(nm,[z+Z/2-w/2,T+h0-fit/2,z+Z/2+w/2,T+h1+fit/2]);
    });
  }
  if(t){
    const tp=boxCubePanels(t.X,t.H,t.Z,T,f,fit,['Front','Back','Left','Right','Bottom'],{offset:V(0,t.y,0),prefix:'Tray '});
    // a finger slot near the top of each end, to lift it out by
    const sh=Math.min(12,t.H-2*T-4), sw=Math.min(40,t.Z*0.4);
    if(sh>=6&&sw>=sh+6)for(const nm of ['Left','Right']){
      const p=tp.find(q=>q.face===nm), cu=t.Z/2, top=t.H-T-2, r=sh/2;
      p.holeRects.push([cu-sw/2+r,top-sh,cu+sw/2-r,top]);
      p.circles.push([cu-sw/2+r,top-r,r],[cu+sw/2-r,top-r,r]);
    }
    out.push(...tp);
  }
  return out;
}
const BOX_BOOK_LATCHES=[['tab','Tab','A tab on the fore-edge wall comes up through a slot in the front cover and holds it shut'],
  ['snap','Snap','A springy arm cut in the fore-edge wall, with a barb that clicks over the edge of a slot in the front cover - press the barb to open'],
  ['key','Key lock','A tab on the fore-edge wall comes up through the front cover, and a tapered key pushed through the hole in it locks the cover down'],
  ['magnet','Magnet','A block inside the fore-edge wall and the front cover each take a round magnet'],
  ['none','None','The front cover just rests on the walls']];
function boxPlanBook(out,s,T,f){
  const X=+s.w, Y=+s.h, Z=+s.d, over=Math.max(0,+s.bkOver||0), round=s.bkSpine!=='square';
  const lt=boxBookLatch(s);
  Object.assign(out,{X,Y,Z,over,round,book:true,latch:lt!=='none',latchType:lt,former:s.bkFormer!==false});
  if(!(X>0&&Y>0&&Z>0))return {...out,error:'Set the book size'};
  const rmin=Math.max(3*T,6), Hw=Z-2*T;
  if((Z-T)/2<rmin)return {...out,error:'Too thin to bend the spine in '+nfmt(T)+'mm stock - make it at least '+nfmt(Math.ceil(2*rmin+T))+'mm thick'};
  let xa, arc, R=0, rc=0, flat=0;
  if(round){ R=(Z-T)/2; xa=-X/2+Z/2; arc=Math.PI*R; }
  else{ rc=rmin; flat=Z-T-2*rc; xa=-X/2+T/2+rc; arc=Math.PI*rc+flat; }
  const opt=boxBookBend(s);
  const La=X/2-xa, P=2*La+arc, ext=Math.max(2,2*Math.max(opt.pitch,opt.slit+0.4));
  // the walls' frame: clear of the bend cut at the spine, short of the covers' overhang elsewhere
  const xs=xa+ext+1, xe=X/2-over, Bx=xe-xs, By=Y-2*over;
  Object.assign(out,{R,rc,flat,xa,arc,La,P,ext,xs,xe,Bx,By,Hw});
  if(Bx<4*T+10)return {...out,error:'Too narrow inside for the walls - make it wider or thinner'};
  if(By<4*T+10)return {...out,error:'Too short inside for the walls - make it taller or the overhang smaller'};
  out.inner={w:Bx-2*T,h:By-2*T,d:Hw};
  // the bend cut: one run round a round spine, one at each corner of a square one (joined if they meet)
  const q=Math.PI*rc/2;
  let runs=round?[[La-ext,La+arc+ext]]:[[La-ext,La+q+ext],[La+q+flat-ext,La+arc+ext]];
  if(runs.length===2&&runs[1][0]<=runs[0][1]+opt.pitch)runs=[[runs[0][0],runs[1][1]]];
  const plans=[];
  for(const [u0,u1] of runs){
    const p=brdBendPlan({x0:u0,x1:u1,y0:-1,y1:Y+1},opt);
    if(p.error)return {...out,error:'Spine: '+p.error};
    plans.push(p);
  }
  out.flex={plans,pat:plans[0].pat,slits:plans.reduce((a,p)=>a+p.slits,0),rib:Math.min(...plans.map(p=>p.rib)),sw:plans[0].sw};
  out.latchL=Math.max(8,Math.min(24,By*0.25));
  let minW=Infinity;
  for(const L of [Bx,By,Hw+T]){ const n=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/n); }
  if(minW-(+s.fit||0)<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  /* THE FORE-EDGE DRAWER. A divider parallel to the covers splits the inside:
     in front of it the compartment the cover opens onto, behind it a drawer
     that slides out through the fore-edge - where the fore-edge wall was,
     which now stands only above the divider. */
  if(s.bkDrawer==='fore'){
    // its depth, back cover to divider, as asked - or, left blank, half the inside
    const cl=Math.max(0.3,(+s.fit||0)+0.2), zb=-Z/2+T, auto=Math.round((Hw-T)/2*10)/10-cl;
    const dMin=2*T+4, dMax=Math.floor(((Z/2-T)-2*T-T-cl-zb)*10)/10;
    const dd=+s.bkDrawD>0?+s.bkDrawD:auto, zs=zb+dd+cl, front=(Z/2-T)-(zs+T);
    if(dMax<dMin)return {...out,error:'Too thin for a drawer as well - make the book thicker'};
    if(dd<dMin)return {...out,error:'The drawer has to be at least '+nfmt(dMin)+'mm deep to hold together'};
    if(front<2*T)return {...out,error:'That drawer leaves no room in front for the cover - '+nfmt(dMax)+'mm deep at most in this book'};
    if(lt==='snap'&&Math.min(28,Hw+T-2*T)+2>front)return {...out,error:'Too little fore-edge wall left above the drawer for a snap latch - use another latch or a thicker book'};
    out.drawer={zs,zb,cl,dd,front,dMax,auto:!(+s.bkDrawD>0)};
  }
  return out;
}
function boxBookPanels(pl,fit){
  const {X,Y,Z,T,xa,La,P,xs,Bx,By,Hw,over,arc}=pl, f=+boxSpec.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const CL=window.ClipperLib;
  // the walls: a box whose back is the back cover, open at the front where the front cover lands
  const Zc=Hw+T;
  const cube=boxCubePanels(Bx,By,Zc,T,f,fit,['Back','Left','Right','Top','Bottom'],{offset:V(xs+Bx/2,over,-T/2)});
  const backP=cube.find(p=>p.face==='Back');
  const names={Left:'Spine wall',Right:'Fore-edge wall',Top:'Top wall',Bottom:'Bottom wall'};
  const walls=cube.filter(p=>p!==backP).map(p=>Object.assign(p,{name:names[p.face]}));
  const fore=walls.find(p=>p.face==='Right'), mid=By/2, Lt=pl.latchL, LT=pl.latchType;
  const cl=Math.max(0.3,(+fit||0)+0.2);
  // the slot in the front cover, world x and height; the latch's other parts
  let slot=null, magnet=null; const extra=[];
  if(LT==='tab'){
    fore.rects.push([Zc,mid-Lt/2,Zc+T,mid+Lt/2]);
    slot=[pl.xe-T-cl-0.5,over+mid-Lt/2-cl,pl.xe+cl,over+mid+Lt/2+cl];
  }else if(LT==='snap'){
    /* An arm free on both sides, rooted deep in the wall, so it can bend
       sideways. Its barb sticks out past the slot's end, with a sloped face
       that pushes the arm aside on the way in and a flat one that catches on
       the cover. It bends away from the barb, so that side's slit is wide
       enough to let it. */
    const tw=Math.max(2.5,Math.min(3,T)), Ls=Math.min(28,Zc-2*T), b=cl+0.6, bh=Math.max(2.5,T);
    const a0=mid-tw/2, a1=mid+tw/2, thin=Math.max(0.8,kerfBeam()+0.3);
    fore.rects.push([Zc,a0,Zc+T+0.2+bh,a1]);
    fore.polys.push([[Zc+T+0.2,a1],[Zc+T+0.2,a1+b],[Zc+T+0.2+bh,a1]]);
    fore.holeRects.push([Zc-Ls,a0-(b+0.4),Zc+0.5,a0],[Zc-Ls,a1,Zc+0.5,a1+thin]);
    slot=[pl.xe-T-cl-0.5,over+a0-cl,pl.xe+cl,over+a1+cl];
  }else if(LT==='key'){
    /* A tusk lock. The tab comes up through the cover as the plain tab does,
       but longer, with a hole in it just above the cover. A tapered key,
       cut from the same sheet, goes through the hole flat on the cover: the
       further it is pushed, the tighter it draws the cover down. The hole
       starts a little inside the cover so the key always bears on it. */
    const kw=Math.max(5,Math.min(10,Lt*0.45)), side=Math.max(2.5,T), tw=Math.max(Lt,kw+2*side);
    const h0=Zc+T-0.3, h1=Zc+T+T+cl, tip=h1+Math.max(2.5,T);
    fore.rects.push([Zc,mid-tw/2,tip,mid+tw/2]);
    fore.holeRects.push([h0,mid-kw/2-cl/2,h1,mid+kw/2+cl/2]);
    slot=[pl.xe-T-cl-0.5,over+mid-tw/2-cl,pl.xe+cl,over+mid+tw/2+cl];
    // the key: a wedge 2.4mm wider at its back than its tip, and a head to pull it by
    const Lw=Math.max(24,4*T+14), g=Math.min(8,kw), wa=kw-1.2, wb=kw+1.2, wh=kw+6, Lk=Lw+g, H2=wh/2;
    const key=[[0,H2-wa/2],[Lw,H2-wb/2],[Lw,0],[Lk,0],[Lk,wh],[Lw,wh],[Lw,H2+wb/2],[0,H2+wa/2]];
    extra.push({name:'Lock key',W:Lk,H:wh,rects:[],polys:[key],holeRects:[],circles:[[Lw+g/2,H2,Math.min(1.5,g/4)]],
      // flat on the cover, tip toward the spine, sitting where its width matches the hole
      frame:{A:V(pl.xe-T/2-Lw/2,over+mid-H2,Z/2),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,1)}});
  }else if(LT==='magnet'){
    const m=boxMagD(boxSpec), bw=m+8, bh=Math.max(14,m+8), cx=pl.xe-T-bw/2, cy=over+mid;
    extra.push({name:'Latch block',W:bw,H:bh,rects:[[0,0,bw,bh]],polys:[],holeRects:[],circles:[[bw/2,bh/2,m/2+0.05]],
      rideOn:'Cover',
      frame:{A:V(pl.xe-T-bw,cy-bh/2,Z/2-T),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}});
    magnet=[cx,cy,m/2+0.05];
  }
  // the top and bottom walls carried round into the spine, the shape of its inside (h runs from the back cover's outside)
  if(pl.former){
    const uc=xa-xs, cl=Math.max(0,+fit||0), end=[];
    const arc=(cu,ch,r,a0,a1)=>{ const n=Math.max(8,Math.ceil(Math.abs(a1-a0)*r/0.5)); for(let i=0;i<=n;i++){ const a=a0+(a1-a0)*i/n; end.push([cu+r*Math.cos(a),ch+r*Math.sin(a)]); } };
    if(pl.round)arc(uc,Z/2,Z/2-T-cl,Math.PI/2,1.5*Math.PI);
    else{ const zc=Z/2-T/2-pl.rc, ri=pl.rc-T/2-cl;
      arc(uc,Z/2+zc,ri,Math.PI/2,Math.PI); arc(uc,Z/2-zc,ri,Math.PI,1.5*Math.PI); }
    // down the spine wall's face, round the inside of the spine and back
    for(const w of walls)if(w.face==='Top'||w.face==='Bottom')w.polys.push([[0,T+cl],[0,Zc-cl],...end]);
  }
  if(pl.drawer)extra.push(...boxBookDrawer(pl,fit,backP,walls));
  // the slots the walls' tabs go down through: where the walls reach the back and a back panel would not
  const backRings=boxPanelRings(backP,0,0,false);
  const foot=brdToClip([[{x:0,y:0},{x:Bx,y:0},{x:Bx,y:By},{x:0,y:By}]]);
  const slots=brdFromClip(brdClipFold('subtract',[foot,brdToClip(backRings)])).filter(r=>r.length>2)
    .map(r=>r.map(p=>({x:xs+p.x,y:over+By-p.y})));           // world x, and height up from the bottom
  // the strip, flat: the back cover from its fore-edge (u=0), round the spine, to the front cover's fore-edge (u=P)
  const holePolys=[];
  for(const r of slots)holePolys.push(r.map(p=>[X/2-p.x,p.y]));
  for(const p of pl.flex.plans)for(const r of p.rings)holePolys.push(r.map(q=>[q.x,q.y]));
  const fu=x=>La+arc+(x-xa);
  /* THE COVER, as one piece. Its own u runs from the BACK cover's fore-edge
     (u=0), round the spine, to the front cover's fore-edge (u=P), and the
     fold is the spine: a half circle round a round one, two quarter circles
     with a straight between them round a square one, which is exactly how
     the flex cut above is laid out. The radii are the spine's own at
     mid-thickness, so the fold turns through a true half turn and the front
     cover comes back parallel to the back - a round spine of radius R over
     an arc of length pi*R turns 180 degrees, and so do two quarters of rc.
     WHICH END STAYS PUT. A chain of folds always holds the low end of the
     strip still and swings everything past it, so whichever cover sits at
     u=0 is the one that rests. It has to be the BACK cover: a book lies on
     its back and you lift the FRONT, and holding the front instead made the
     back swing up off the table, which is not how a book behaves.

     The strip is already numbered from the back cover's fore-edge, so it is
     taken unmirrored and the back cover is the end that rests. Running the
     outline that way round rather than mirrored reverses the fold's own
     handedness against the thickness, so the spine turns the other way:
     dir is -1, and the front cover still comes over the top to meet it. */
  const q2=Math.PI*pl.rc/2;
  const spineZones=pl.round
    ?[{id:'spine',axis:'width',start:round2(La),length:round2(arc),open_radius:round2(pl.R),dir:-1}]
    :[{id:'spine1',axis:'width',start:round2(La),length:round2(q2),open_radius:round2(pl.rc),dir:-1},
      {id:'spine2',axis:'width',start:round2(La+q2+pl.flat),length:round2(q2),open_radius:round2(pl.rc),dir:-1}];
  const cover={name:'Cover',W:P,H:Y,rects:[[0,0,P,Y]],polys:[],holeRects:slot?[[fu(slot[0]),slot[1],fu(slot[2]),slot[3]]]:[],
    circles:magnet?[[fu(magnet[0]),magnet[1],magnet[2]]]:[],holePolys,
    bend:spineZones,
    /* A is where the outline's own (0,0) corner sits at zero thickness: the
       back cover's fore-edge, at the top of its height, on the face the
       thickness is measured down from. */
    asm:{kind:'bend',mirror:false,A:V(xa+La,Y,-Z/2+T),ea:V(-1,0,0),ec:V(0,0,-1),eh:V(0,1,0)}};
  /* The back cover, the spine and the front cover were three stand-in panels
     here, because the scene could not bend the one piece they stood for. It
     can now, so they are gone - and with them the front cover's door hinge,
     since the fold is the hinge. */
  pl.built={P,slits:pl.flex.slits,pieces:1};
  const bed=+boxSpec.bedLen||0;
  if(bed>0){
    const reach=splitReach(splitOpt,T)+(+splitOpt.fit||0)+1, m2=splitDims(splitOpt,T).depth+2;
    const span=pts=>{ let a=Infinity,b=-Infinity,lo=Infinity,hi=-Infinity; for(const [u,h] of pts){ a=Math.min(a,u); b=Math.max(b,u); lo=Math.min(lo,h); hi=Math.max(hi,h); } return {a,b,lo,hi}; };
    const avoid=[];
    // the bend cut, well clear
    for(const p of pl.flex.plans){ const q=span(p.rings.flat().map(v=>[v.x,v.y])); avoid.push([q.a-m2,q.b+m2]); }
    // slots: clear of the line, and clear of the keys where they reach into the middle of the height
    /* The slots, where they really have width. A row of them along an edge
       comes back from the clipper as one comb joined by lines of no width,
       so each stretch is found by looking across the ring, not at its box. */
    const spans=ring=>{ const us=[...new Set(ring.map(q=>q[0]))].sort((x,y)=>x-y), out=[];
      for(let i=0;i+1<us.length;i++){ const m=(us[i]+us[i+1])/2, ys=[];
        for(let j=0;j<ring.length;j++){ const p=ring[j], q=ring[(j+1)%ring.length];
          if((p[0]<m)!==(q[0]<m))ys.push({y:p[1]+(q[1]-p[1])*(m-p[0])/(q[0]-p[0])}); }
        ys.sort((x,y)=>x.y-y.y);
        let lo=Infinity, hi=-Infinity, len=0;
        for(let k=0;k+1<ys.length;k+=2){ const d=ys[k+1].y-ys[k].y; if(d>1e-6){ len+=d; lo=Math.min(lo,ys[k].y); hi=Math.max(hi,ys[k+1].y); } }
        if(len>1e-6){ const last=out[out.length-1];
          if(last&&Math.abs(last.b-us[i])<1e-9){ last.b=us[i+1]; last.lo=Math.min(last.lo,lo); last.hi=Math.max(last.hi,hi); }
          else out.push({a:us[i],b:us[i+1],lo,hi}); } }
      return out; };
    for(const r of slots)for(const q of spans(r.map(p=>[X/2-p.x,p.y]))){
      const inBand=q.hi>Y*0.12&&q.lo<Y*0.88;
      avoid.push([q.a-(inBand?m2:2),q.b+(inBand?m2:2)]); }
    for(const r of cover.holeRects)avoid.push([Math.min(r[0],r[2])-m2,Math.max(r[0],r[2])+m2]);
    for(const c of cover.circles)avoid.push([c[0]-c[2]-m2,c[0]+c[2]+m2]);
    const us=boxSplitPositions(P,avoid,bed,reach);
    if(us.error)throw new Error('Cover: '+us.error);
    cover.splitUs=us; pl.built.pieces=us.length+1;
  }
  return [cover,...walls,...extra];
}
function boxPanels(pl,fit){
  if(pl.shape==='book')return boxBookPanels(pl,fit);
  if(pl.shape==='poly')return boxPolyPanels(pl,fit);
  if(pl.shape==='round')return boxRoundPanels(pl,fit);
  if(pl.shape==='slope')return boxSlopeInterior(pl,fit,boxSlopePanels(pl,fit));
  if(pl.shape==='drawer')return boxDrawerPanels(pl,fit);
  if(pl.shape==='geo')return boxGeoPanels(pl,fit);
  if(pl.shape==='gearbox')return boxGearPanels(pl,fit);
  if(pl.shape==='cupboard')return boxCupboardPanels(pl,fit);
  if(pl.shape==='cabinet')return boxCabinetPanels(pl,fit);
  return boxInterior(pl,fit,boxSquarePanels(pl,fit));
}
/* One panel's outline on the board, drawn at (ox, oy) with the board's y
   running down, and mirrored left to right when asked - which a laser part
   can always be, by turning the sheet over. Rectangles and polygons are
   welded, cut back to the clip if there is one, and the holes taken out.
   Circles are drawn as a polygon OUTSIDE the circle, so a pin sized to the
   circle still turns. A panel already worked out in board coordinates
   (a round box's plates) is simply moved into place. */
function boxPanelRings(pn,ox,oy,mirror){
  if(pn.boardRings)return pn.boardRings.map(r=>r.map(q=>({x:ox+q.x,y:oy+q.y})));
  const W=pn.W, H=pn.H;
  const XY=(u,h)=>({x:ox+(mirror?W-u:u),y:oy+H-h});
  const orient=ring=>{ let A=0; for(let i=0;i<ring.length;i++){ const p=ring[i],q=ring[(i+1)%ring.length]; A+=p.x*q.y-q.x*p.y; }
    return A<0?ring.slice().reverse():ring; };
  const rect=([u0,h0,u1,h1])=>{ const p=XY(u0,h0), q=XY(u1,h1);
    const x0=Math.min(p.x,q.x), x1=Math.max(p.x,q.x), y0=Math.min(p.y,q.y), y1=Math.max(p.y,q.y);
    return brdToClip([[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}]]); };
  const poly=pts=>brdToClip([orient(pts.map(([u,h])=>XY(u,h)))]);
  const N=64;
  const circ=([cu,ch,r])=>{ const c=XY(cu,ch), R=r/Math.cos(Math.PI/N), pts=[];
    for(let i=0;i<N;i++){ const t=i/N*Math.PI*2; pts.push({x:c.x+Math.cos(t)*R,y:c.y+Math.sin(t)*R}); }
    return brdToClip([orient(pts)]); };
  const CL=window.ClipperLib;
  let acc=brdClipFold('add',[...(pn.rects||[]).map(rect),...(pn.polys||[]).map(poly)]);
  if(pn.clip)acc=brdClipFold('intersect',[acc,poly(pn.clip)]);
  // added after the clip: an ear that stands up past a sloped edge
  if(pn.postPolys&&pn.postPolys.length)acc=brdClipFold('add',[acc,...pn.postPolys.map(poly)]);
  const holes=[...(pn.holeRects||[]).map(rect),...(pn.circles||[]).map(circ),...(pn.holePolys||[]).map(poly)];
  /* Every hole taken out in ONE pass. Folding them in one at a time
     re-processed all the holes gathered so far for each new one, and a round
     box's wall has thousands of flex slits - a tall one took 25 seconds and
     froze the page. The holes all run the same way round, so a non-zero fill
     on the cutting side takes out any that overlap exactly once. (The body is
     still welded a piece at a time: it has only a handful of pieces, and a
     single pass left finger joints that only touch along an edge unwelded.) */
  if(holes.length){
    const c=new CL.Clipper(), o=[];
    c.AddPaths(acc,CL.PolyType.ptSubject,true);
    for(const h of holes)if(h&&h.length)c.AddPaths(h,CL.PolyType.ptClip,true);
    c.Execute(CL.ClipType.ctDifference,o,CL.PolyFillType.pftEvenOdd,CL.PolyFillType.pftNonZero);
    acc=o;
  }
  return brdFromClip(acc).filter(r=>r.length>2);
}
const boxLidLatch=s=>BOX_LID_LATCHES.some(q=>q[0]===s.lidLatch)?s.lidLatch:(s.catch===false?'none':'catch');
const boxMagD=s=>Math.max(2,Math.min(30,+s.magD||6));
const boxBookLatch=s=>BOX_BOOK_LATCHES.some(q=>q[0]===s.bkLatchType)?s.bkLatchType:(s.bkLatch===false?'none':'tab');
const boxBookBend=s=>({dir:'v',slit:+s.bkSlit||0.8,pitch:+s.bkPitch||2.5,len:+s.bkLen||20,bridge:+s.bkBridge||3,
  pattern:BEND_PATTERNS.some(p=>p.id===s.bkPat)?s.bkPat:'straight',pw:s.bkPW||{},custom:bend.custom});
const boxPanel=(fr,name,W,H,rects,extra)=>Object.assign(
  {name,W,H,rects,polys:[],holeRects:[],circles:[],frame:fr[name]},extra||{});
const BEND_PATTERNS=[
  {id:'straight',name:'Straight',tip:'Plain slits, the classic lattice hinge'},
  {id:'bone',name:'Bone',w:1.8,wl:'Ends',curvy:true,
    tip:'Slits with a round hole at each end, also called dog bone or bowling pin. The round ends spread the strain, so the tips do not crack'},
  {id:'diamond',name:'Diamond',w:3,
    tip:'Long diamonds that nest beside the next column’s bridges, leaving thin, even ribs. Very flexible'},
  {id:'hex',name:'Hex',w:2.2,
    tip:'Stretched hexagons, a honeycomb that nests the same way. Stiffer than diamonds'},
  {id:'oval',name:'Oval',w:2,curvy:true,
    tip:'Long ovals: no corners for a crack to start from'},
  {id:'wave',name:'Wave',w:1.6,wl:'Swing',curvy:true,
    tip:'An S-shaped slit. A longer cut in the same space, so the part bends further'},
  {id:'custom',name:'Custom',w:2,curvy:true,
    tip:'Any closed shape from the board, repeated down every column. A skinny shape that mirrors both ways bends best'}];
// the bend cut: slit is what the laser leaves, pitch column to column, length of each cut, bridge the wood between cuts
let bend={dir:'v',slit:0.8,pitch:2.5,len:12,bridge:3,pattern:'straight',pw:{},custom:null};
function brdBendPlan(a,opt){
  const x0=Math.min(a.x0,a.x1), x1=Math.max(a.x0,a.x1), y0=Math.min(a.y0,a.y1), y1=Math.max(a.y0,a.y1);
  const W=x1-x0, H=y1-y0, v=opt.dir!=='h';
  const sw=Math.max(+opt.slit||0.8,kerfBeam()+0.05);
  const cs=Math.max(sw+0.4,+opt.pitch||2.5);
  const gap=Math.max(0.5,+opt.bridge||3), ls=Math.max(1,+opt.len||12), period=ls+gap;
  const lo=v?y0:x0, hi=v?y1:x1, ac0=v?x0:y0, ac1=v?x1:y1;
  const pat=bendPat(opt.pattern);
  const base={W,H,sw,cs,cols:0,slits:0,rects:[],rings:[],pat};
  if(ac1-ac0<cs)return {...base,error:'The box is narrower than one column at that pitch'};
  if(hi-lo<2*gap+2)return {...base,error:'The box is too short for a cut and its bridges'};
  const mid=(lo+hi)/2;
  if(pat.id!=='straight'){
    if(pat.id==='custom'&&!(opt.custom&&opt.custom.pts))return {...base,error:'Pick a shape for the custom cut'};
    const tile=bendTile(pat.id,ls,bendPatW(opt,pat.id),sw,opt.custom);
    const shift=(r,da,dt)=>r.map(([q,t])=>[q+da,t+dt]);
    // the thinnest wood the pattern leaves: beside the next column, and the one after
    const rib=Math.min(bendRingGap(tile,shift(tile,cs,period/2)),bendRingGap(tile,shift(tile,cs,-period/2)),
      bendRingGap(tile,shift(tile,2*cs,0)),bendRingGap(tile,shift(tile,0,period)));
    const rr=v=>nfmt(Math.round(v*100)/100);
    if(rib<=0.001)return {...base,rib:0,error:'The cuts run into each other - make them narrower or raise the pitch'};
    const minRib=Math.max(0.3,kerfBeam());
    if(rib<minRib)return {...base,rib,error:'Only '+rr(rib)+'mm of wood between the cuts - make them narrower or raise the pitch'};
    const rings=[]; let cols=0, pts=0;
    for(let u=ac0+cs/2;u<=ac1-cs/2+1e-9;u+=cs){
      const through=cols%2===0, t0=through?lo:lo+gap, t1=through?hi:hi-gap, c0=mid+(through?period/2:0);
      const k0=Math.floor((t0-c0-ls)/period), k1=Math.ceil((t1-c0+ls)/period);
      for(let k=k0;k<=k1;k++){
        const st=c0+k*period-ls/2;
        if(st+ls<=t0+1e-9||st>=t1-1e-9)continue;
        let r=shift(tile,0,st);
        // a cut the box's ends go through keeps the part inside them
        if(st<t0-1e-9||st+ls>t1+1e-9){
          r=bendClipT(r,t0,t1); if(r.length<3)continue;
          let m0=Infinity,m1=-Infinity; for(const q of r){ m0=Math.min(m0,q[1]); m1=Math.max(m1,q[1]); }
          if(m1-m0<0.5)continue;
        }
        rings.push(r.map(([q,t])=>v?{x:u+q,y:t}:{x:t,y:u+q})); pts+=r.length;
      }
      cols++;
      if(rings.length>8000||pts>400000)return {...base,error:'That is too many cuts - raise the pitch or make the box smaller'};
    }
    if(!rings.length)return {...base,error:'That box makes no cuts'};
    return {W,H,sw,cs,cols,slits:rings.length,rects:[],rings,rib,pat};
  }
  const column=through=>{
    const bridges=[], c0=mid+(through?0:period/2);
    for(let k=-400;k<=400;k++){ const c=c0+k*period; if(c-gap/2>lo+gap&&c+gap/2<hi-gap)bridges.push(c); }
    if(through&&!bridges.length)bridges.push(mid);        // never cut a column clean in two
    bridges.sort((p,q)=>p-q);
    const out=[]; let start=through?lo:lo+gap;
    for(const c of bridges){ if(c-gap/2-start>=1)out.push([start,c-gap/2]); start=c+gap/2; }
    const end=through?hi:hi-gap;
    if(end-start>=1)out.push([start,end]);
    return out;
  };
  const cutThrough=column(true), cutHeld=column(false), rects=[];
  let cols=0;
  for(let u=ac0+cs/2;u<=ac1-cs/2+1e-9;u+=cs){
    for(const [h0,h1] of (cols%2===0?cutThrough:cutHeld))
      rects.push(v?[u-sw/2,h0,u+sw/2,h1]:[h0,u-sw/2,h1,u+sw/2]);
    cols++;
    if(rects.length>8000)return {...base,error:'That is too many cuts - raise the pitch or make the box smaller'};
  }
  if(!rects.length)return {...base,error:'That box makes no cuts'};
  const rings=rects.map(([x0,y0,x1,y1])=>[{x:x0,y:y0},{x:x1,y:y0},{x:x1,y:y1},{x:x0,y:y1}]);
  return {W,H,sw,cs,cols,slits:rects.length,rects,rings,rib:cs-sw,pat};
}
const bendPat=id=>BEND_PATTERNS.find(p=>p.id===id)||BEND_PATTERNS[0];
const round2=n=>Math.round((+n||0)*100)/100;
/* One cut as a closed ring of [a,t] points. */
function bendTile(id,L,w,sw,custom){
  const hs=sw/2, out=[];
  if(id==='bone'){
    let r=Math.max(w/2,hs+0.05); r=Math.min(r,L/4);
    if(r<=hs+0.01)return [[-hs,0],[hs,0],[hs,L],[-hs,L]];
    const dy=Math.sqrt(r*r-hs*hs), al=Math.atan2(dy,hs), N=18;
    const arc=(cy,a0,a1)=>{ for(let i=0;i<=N;i++){ const a=a0+(a1-a0)*i/N; out.push([r*Math.cos(a),cy+r*Math.sin(a)]); } };
    // up the right side, over the far end, down the left, round the near end
    arc(L-r,-al,Math.PI+al);
    arc(r,Math.PI-al,2*Math.PI+al);
    return out;
  }
  if(id==='diamond'){
    const h=Math.max(w/2,hs);
    return [[-hs,0],[hs,0],[h,L/2],[hs,L],[-hs,L],[-h,L/2]];
  }
  if(id==='hex'){
    const h=Math.max(w/2,hs), k=L*0.3;          // long tapers, so the next column's nest in them
    return [[-hs,0],[hs,0],[h,k],[h,L-k],[hs,L],[-hs,L],[-h,L-k],[-h,k]];
  }
  if(id==='oval'){
    const h=Math.max(w/2,hs), N=36;
    for(let i=0;i<N;i++){ const a=2*Math.PI*i/N; out.push([h*Math.cos(a),L/2+L/2*Math.sin(a)]); }
    return out;
  }
  if(id==='wave'){
    const A=Math.max(0,(w-sw)/2), N=40, k=2*Math.PI/L, side=[];
    for(let i=0;i<=N;i++){ const t=L*i/N, c=A*Math.sin(k*t), d=A*k*Math.cos(k*t);
      side.push([c,t,hs*Math.sqrt(1+d*d)]); }
    for(const [c,t,e] of side)out.push([c+e,t]);
    for(let i=side.length-1;i>=0;i--){ const [c,t,e]=side[i]; out.push([c-e,t]); }
    return out;
  }
  if(id==='custom'&&custom&&custom.pts&&custom.pts.length>2)
    return custom.pts.map(([u,v])=>[u*Math.max(w,0.1),v*L]);
  return [[-hs,0],[hs,0],[hs,L],[-hs,L]];
}
/* The drawer's parts, and what it changes in the walls. Worked in world
   millimetres and mapped into each panel through its own frame, so no
   panel's axes have to be remembered here. */
function boxBookDrawer(pl,fit,backP,walls){
  const {Z,T,xs,xe,Bx,By,over}=pl, {zs,zb,cl}=pl.drawer, f=+boxSpec.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const fore=walls.find(p=>p.face==='Right'), spineW=walls.find(p=>p.face==='Left');
  const topW=walls.find(p=>p.face==='Top'), botW=walls.find(p=>p.face==='Bottom');
  const toP=(pn,x,y,z)=>{ const d=V(x,y,z).sub(pn.frame.A); return [d.dot(pn.frame.ea),d.dot(pn.frame.eh)]; };
  const box=(pn,x0,x1,y0,y1,z0,z1)=>{ let u0=Infinity,u1=-Infinity,h0=Infinity,h1=-Infinity;
    for(const x of [x0,x1])for(const y of [y0,y1])for(const z of [z0,z1]){ const [u,h]=toP(pn,x,y,z); u0=Math.min(u0,u); u1=Math.max(u1,u); h0=Math.min(h0,h); h1=Math.max(h1,h); }
    return [u0,h0,u1,h1]; };
  const zTop=zs+T, far=60;
  // the fore-edge wall: only above the divider - everything from the back cover up to it is cut away
  fore.holeRects.push(box(fore,xe-T-1,xe+1,over-far,over+By+far,-Z/2-far,zTop));
  // the top and bottom walls: their fore-end corner goes, where the drawer's face now is
  for(const w of [topW,botW])w.holeRects.push(box(w,xe-T,xe+far,over-far,over+By+far,-Z/2-far,zTop));
  // the back panel reaches the fore-edge strip, so the cover has no slots there any more
  backP.rects.push(box(backP,xe-T-0.01,xe+1,over-1,over+By+1,-Z/2,-Z/2+T));
  const fitc=Math.max(0,+fit||0), parts=[];
  // the divider, between the spine wall, top and bottom walls, out to the fore-edge
  const dv={name:'Drawer divider',W:Bx,H:By,polys:[],holeRects:[],holePolys:[],circles:[],
    rects:[[T,T,Bx,By-T],[Bx-T,0,Bx,T],[Bx-T,By-T,Bx,By]],
    frame:{A:V(xs,over,zs),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,1)}};
  const tw=Math.max(2*T,Math.min(20,(Bx-2*T)/5));
  for(const t of [0.35,0.65]){
    const ua=T+(Bx-2*T)*t-tw/2, ub=ua+tw;
    dv.rects.push([ua,By-T,ub,By],[ua,0,ub,T]);
    topW.holeRects.push(box(topW,xs+ua-fitc/2,xs+ub+fitc/2,0,0,zs-fitc/2,zTop+fitc/2));
    botW.holeRects.push(box(botW,xs+ua-fitc/2,xs+ub+fitc/2,0,0,zs-fitc/2,zTop+fitc/2));
  }
  { const ha=By/2-tw/2, hb=By/2+tw/2;
    dv.rects.push([0,ha,T,hb]);
    spineW.holeRects.push(box(spineW,0,0,over+ha-fitc/2,over+hb+fitc/2,zs-fitc/2,zTop+fitc/2)); }
  parts.push(dv);
  // the drawer box: open toward the divider; its bottom on the back cover, its front behind the face
  const xL=xs+T+cl, xR=xe-T, yB=over+T+cl, dh=By-2*T-2*cl, zT=zs-cl, dd=zT-zb, dw=xR-xL;
  const dp=boxCubePanels(dw,dh,dd,T,f,fit,['Back','Left','Right','Top','Bottom'],{offset:V((xL+xR)/2,yB,(zb+zT)/2),prefix:'Drawer '});
  const nm={Back:'Drawer bottom',Left:'Drawer back',Right:'Drawer front',Top:'Drawer side 1',Bottom:'Drawer side 2'};
  for(const p of dp)p.name=nm[p.face]||p.name;
  // the face: full height, flush with the walls; a finger pull at the edge by the divider, through the drawer front behind it too
  const zF=zb+0.3, Wf=zT-zF, Hf=By-2*cl, pr=Math.max(5,Math.min(12,Wf/3,Hf/4));
  const face={name:'Drawer face',W:Wf,H:Hf,rects:[[0,0,Wf,Hf]],polys:[],holeRects:[],holePolys:[],circles:[],
    frame:{A:V(xe,over+cl,zF),ea:V(0,0,1),eh:V(0,1,0),ec:V(-1,0,0)}};
  const [pu,ph]=toP(face,xe,over+By/2,zT); face.circles.push([pu,ph,pr]);
  const dfront=dp.find(p=>p.face==='Right'); if(dfront){ const [u,h]=toP(dfront,xR,over+By/2,zT); dfront.circles.push([u,h,pr]); }
  /* THE CATCH: two tabs off the face's edge by the divider, either side of
     the pull, into notches in the divider's front edge - flared at the
     mouth, GRIP narrower than the tab where it comes to rest. */
  if(boxSpec.drawerCatch==='grip'){
    const gi=Math.max(0,+boxSpec.catchGrip||0), L=Math.max(2*T,6), lead=Math.max(0.4,gi+0.3);
    for(const t of [0.2,0.8]){
      const hc=Hf*t, yw=over+cl+hc;
      if(Math.abs(yw-(over+By/2))<pr+L/2+2)continue;
      const [a0,,b0]=box(face,xe,xe,0,0,zT-1,zTop-0.5);
      face.rects.push([Math.min(a0,b0),hc-L/2,Math.max(a0,b0),hc+L/2]);
      const dh2=yw-over, g=gi/2;
      dv.holePolys.push([[Bx+1,dh2-L/2-lead],[Bx+1,dh2+L/2+lead],[Bx,dh2+L/2+lead],[Bx-0.8,dh2+L/2-g],[Bx-T-0.3,dh2+L/2-g],[Bx-T-0.3,dh2-L/2+g],[Bx-0.8,dh2-L/2+g],[Bx,dh2-L/2-lead]]);
    }
  }
  parts.push(...dp,face);
  return parts;
}
// the width a pattern's cut is drawn at: what was typed for it, or its own starting value
const bendPatW=(o,id)=>{ const v=o.pw&&+o.pw[id]; return v>0?v:(bendPat(id).w||1); };
function bendRingGap(A,B){
  const segD=bendPtSeg;
  const inside=(p,R)=>{ let c=false; for(let i=0,j=R.length-1;i<R.length;j=i++){ const a=R[i], b=R[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])c=!c; } return c; };
  if(inside(A[0],B)||inside(B[0],A))return 0;
  const cross=(p,q,r,s)=>{ const d=(q[0]-p[0])*(s[1]-r[1])-(q[1]-p[1])*(s[0]-r[0]); if(Math.abs(d)<1e-12)return false;
    const u=((r[0]-p[0])*(s[1]-r[1])-(r[1]-p[1])*(s[0]-r[0]))/d, v=((r[0]-p[0])*(q[1]-p[1])-(r[1]-p[1])*(q[0]-p[0]))/d;
    return u>=0&&u<=1&&v>=0&&v<=1; };
  let m=Infinity;
  for(let i=0;i<A.length;i++){ const a0=A[i], a1=A[(i+1)%A.length];
    for(let j=0;j<B.length;j++){ const b0=B[j], b1=B[(j+1)%B.length];
      if(cross(a0,a1,b0,b1))return 0;
      m=Math.min(m,segD(a0,b0,b1),segD(b0,a0,a1)); } }
  return m;
}
// the least distance between two rings, 0 if they cross or one holds the other
function bendPtSeg(p,a,b){
  const vx=b[0]-a[0], vy=b[1]-a[1], L=vx*vx+vy*vy;
  let s=L<1e-12?0:((p[0]-a[0])*vx+(p[1]-a[1])*vy)/L; s=Math.max(0,Math.min(1,s));
  return Math.hypot(p[0]-a[0]-vx*s,p[1]-a[1]-vy*s);
}
// keep the part of a ring between two values of t (Sutherland-Hodgman, one side at a time)
function bendClipT(ring,t0,t1){
  const cut=(pts,keep,at)=>{ const o=[];
    for(let i=0;i<pts.length;i++){ const p=pts[i], q=pts[(i+1)%pts.length], ip=keep(p), iq=keep(q);
      if(ip)o.push(p);
      if(ip!==iq){ const s=(at-p[1])/(q[1]-p[1]); o.push([p[0]+(q[0]-p[0])*s,at]); } }
    return o; };
  let r=cut(ring,p=>p[1]>=t0,t0); if(r.length<3)return [];
  r=cut(r,p=>p[1]<=t1,t1); return r.length<3?[]:r;
}const BOX_START = JSON.stringify(boxSpec);
return { defaults: () => JSON.parse(BOX_START), plan: (e) => { boxSpec = e; return boxPlan(); }, panels: boxPanels, rings: boxPanelRings, bookLatches: BOX_BOOK_LATCHES, bendPatterns: BEND_PATTERNS };
})();

/* ---------- Box maker app ---------- */
/* One section for Box, Slope and Poly; Book is a lid choice on Box (a cover strip that bends at the spine, four walls
   only, so it is not offered on Poly). Poly leaves out the hinged doors on its walls. Everything is drawn without
   kerf: Export adds it. */
const DZ_BOX_KEY = 'scs_box';
const DZ_BOX_LIDS = {
  box: [['closed', 'Closed', 'A closed box: the top is jointed on like the other five'], ['open', 'Open', 'No lid, an open tray'],
    ['hinged', 'Hinged', 'A lid that swings open on square pins turning in round holes in the sides, no hardware'],
    ['lift', 'Lift-off', 'A plate on the walls with a rim underneath that drops inside; the height includes the lid'],
    ['slide', 'Sliding', 'A lid that slides out through the front, in a slot in each side under a rail'],
    ['book', 'Book', 'A book box: back cover, spine and front cover cut as one strip that bends at the spine with a flex cut']],
  slope: [['closed', 'Open', 'Open at the top, like a card holder or a tray'], ['hinged', 'Hinged', 'A lid hinged along the slope on square pins'],
    ['slide', 'Sliding', 'A lid that slides down the slope and out through the front']],
  poly: [['closed', 'Closed', 'A top slotted through the walls'], ['open', 'Open', 'No top'], ['lift', 'Lift-off', 'A top with a rim that drops inside']] };
function dzBoxSpec() { let s = {}; try { s = JSON.parse(localStorage.getItem(DZ_BOX_KEY) || '{}'); } catch {}
  return Object.assign(DZ_BOX.defaults(), { kind: 'box' }, s); }
const dzBoxSave = (s) => localStorage.setItem(DZ_BOX_KEY, JSON.stringify(s));
/* The spec the engine reads: the section tab and the lid choice folded into FORMAthing's own fields. */
function dzBoxEngineSpec(s) { const e = { ...s, kerf: 0 }, kind = s.kind || 'box';
  if (kind === 'box' && s.lid === 'book') e.shape = 'book';
  else { e.shape = kind; const ok = DZ_BOX_LIDS[kind].map(x => x[0]); if (!ok.includes(e.lid)) e.lid = ok[0]; }
  if (kind === 'poly') { e.top = e.lid === 'open' ? 'open' : e.lid === 'lift' ? 'lift' : 'closed'; e.polyDoors = 0; }
  return e; }
/* The parts, worked out and laid flat in rows. */
function dzBoxParts(s) { const e = dzBoxEngineSpec(s); let pl;
  /* a setting the engine cannot build shows as a message in the panel, never as a broken page */
  try { pl = DZ_BOX.plan(e); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; } if (pl.error) return { error: pl.error };
  let pans; try { pans = DZ_BOX.panels(pl, Math.max(0, +e.fit || 0)); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; }
  const items = [];
  for (const pn of pans) { if (pn.sceneOnly) continue; const rings = DZ_BOX.rings(pn, 0, 0, false); if (!rings.length) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const q of r) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    items.push({ name: pn.name, rings, bb: { x0, y0, w: x1 - x0, h: y1 - y0 } }); }
  if (!items.length) return { error: 'That box made no parts' };
  const gap = Math.max(6, pl.T * 2), area = items.reduce((a, it) => a + (it.bb.w + gap) * (it.bb.h + gap), 0), rowMax = Math.max(...items.map(it => it.bb.w), Math.sqrt(area) * 1.5);
  let x = 0, y = 0, rowH = 0, W = 0;
  for (const it of items) { if (x > 0 && x + it.bb.w > rowMax) { x = 0; y += rowH + gap; rowH = 0; } it.dx = x - it.bb.x0; it.dy = y - it.bb.y0; x += it.bb.w + gap; rowH = Math.max(rowH, it.bb.h); W = Math.max(W, x - gap); }
  return { items, W, H: y + rowH, pl, e };
}
function dzBoxForm(s) {
  const kind = s.kind || 'box', lids = DZ_BOX_LIDS[kind], lid = lids.some(x => x[0] === s.lid) ? s.lid : lids[0][0], book = kind === 'box' && lid === 'book';
  const seg = (k, v, opts) => `<div class="dz-seg">${opts.map(([id, l, t]) => `<button type="button" class="dz-tb ${String(v) === id ? 'on' : ''}" data-bx="${k}" data-v="${id}" data-tip="${esc(t)}">${l}</button>`).join('')}</div>`;
  const num = (k, l, v, t, u = 'mm') => `<label class="dz-bxf" data-tip="${esc(t)}"><span>${l}</span><span class="unit-in"><input class="in" inputmode="decimal" data-bxn="${k}" value="${v ?? ''}"><span>${u}</span></span></label>`;
  let h = seg('kind', kind, [['box', 'Box', 'Six square panels, jointed on every edge'], ['slope', 'Slope', 'A front lower than the back, like a recipe card holder or a display tray'], ['poly', 'Poly', '3 to 12 sides, with fingers up every corner and the base slotted through the walls']]);
  h += `<div class="dz-shg">${book ? 'Book' : 'Size'}</div><div class="dz-bxgrid">`;
  if (book) h += num('w', 'Width', s.w, 'The cover width, from the outside of the spine to the fore-edge') + num('h', 'Height', s.h, 'The cover height') + num('d', 'Thick', s.d, 'Cover to cover; the spine bends round this');
  else if (kind === 'slope') h += num('w', 'Width', s.w, 'Left to right') + num('h', 'Back', s.h, 'Height at the back') + num('hf', 'Front', s.hf, 'Height at the front, no taller than the back') + num('d', 'Depth', s.d, 'Front to back');
  else if (kind === 'poly') h += num('w', 'Across', s.w, 'Across the polygon') + num('h', 'Height', s.h, 'Height of the walls') + num('sides', 'Sides', s.sides, '3 to 12 walls', '');
  else h += num('w', 'Width', s.w, 'Left to right') + num('h', 'Height', s.h, 'Height') + num('d', 'Depth', s.d, 'Front to back');
  h += `</div>${book ? '' : seg('inside', s.inside ? '1' : '0', [['0', 'Outside', 'The sizes are the outside of the box'], ['1', 'Inside', 'The sizes are the space inside; the panels are added round it']])}`;
  h += `<div class="dz-shg">Material and fingers</div><div class="dz-bxgrid">${num('t', 'Thickness', s.t, 'The sheet thickness')}${num('finger', 'Finger', s.finger, 'About how wide each finger is')}${num('fit', 'Fit', s.fit, 'Extra gap in every joint, for a looser fit. Kerf is added at Export, not here')}</div>`;
  h += `<div class="dz-shg">${kind === 'poly' ? 'Top' : 'Lid and hinge'}</div>${seg('lid', lid, lids)}`;
  if (book) h += `<div class="dz-bxgrid">${num('bkOver', 'Overhang', s.bkOver, 'How far the covers stand past the walls')}</div>${seg('bkSpine', s.bkSpine === 'square' ? 'square' : 'round', [['round', 'Round spine', 'The spine curves round in a half circle'], ['square', 'Square spine', 'A flat spine, with a bend at each corner']])}
    <div class="dz-shg">Latch</div>${seg('bkLatchType', s.bkLatchType || 'tab', DZ_BOX.bookLatches)}
    <div class="dz-shg">Flex cut at the spine</div>${seg('bkPat', s.bkPat || 'straight', DZ_BOX.bendPatterns.filter(p => p.id !== 'custom').map(p => [p.id, p.name, p.tip]))}
    <div class="dz-bxgrid">${num('bkSlit', 'Slit', s.bkSlit, 'How wide each cut is')}${num('bkPitch', 'Pitch', s.bkPitch, 'From one column of cuts to the next; smaller bends more easily')}${num('bkLen', 'Length', s.bkLen, 'How long each cut is between bridges')}${num('bkBridge', 'Bridge', s.bkBridge, 'Solid wood left between two cuts in a column')}</div>`;
  if (kind === 'box' && !book) h += `<div class="dz-shg">Inside</div><div class="dz-bxgrid">${num('cols', 'Across', s.cols || 1, 'Compartments left to right, 1 to 12', '')}${num('rows', 'Deep', s.rows || 1, 'Compartments front to back, 1 to 12', '')}</div>${seg('tray', s.tray ? '1' : '0', [['0', 'No tray', 'No inner tray'], ['1', 'Tray', 'A lift-out tray inside, with a finger slot each end']])}${s.tray ? `<div class="dz-bxgrid">${num('trayH', 'Tray depth', s.trayH || 30, 'How deep the tray is, outside')}</div>` : ''}`;
  if (kind === 'slope') h += `<div class="dz-shg">Inside</div><div class="dz-bxgrid">${num('cols', 'Across', s.cols || 1, 'Compartments left to right', '')}${num('rows', 'Deep', s.rows || 1, 'Compartments front to back', '')}</div>`;
  return h;
}
function dzBoxPreview(el, s) { const svg = $('#dz-appsvg', el), st = $('#dz-bxstat', el), P = dzBoxParts(s); el._box = P;
  if (P.error) { svg.innerHTML = ''; st.innerHTML = `<p class="dz-bxerr">${esc(P.error)}</p>`; $('#dz-bxsend', el).disabled = true; return; }
  const big = Math.max(P.W, P.H), pad = big * 0.05, fs = big / 55;
  svg.innerHTML = P.items.map(it => `<path d="${it.rings.map(r => 'M' + r.map(q => r2(q.x + it.dx) + ' ' + r2(q.y + it.dy)).join('L') + 'Z').join('')}" class="dz-bxpart" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>
    <text x="${r2(it.bb.x0 + it.dx + it.bb.w / 2)}" y="${r2(it.bb.y0 + it.dy + it.bb.h / 2)}" font-size="${r2(Math.max(fs * 0.4, Math.min(fs, it.bb.h * 0.16, it.bb.w * 0.1)))}" class="dz-bxlbl">${esc(it.name)}</text>`).join('');
  el._fit = [-pad, -pad, P.W + 2 * pad, P.H + 2 * pad]; el._zoomFit?.();
  st.innerHTML = `<p class="muted tiny">${P.items.length} parts · laid out ${r2(P.W)} × ${r2(P.H)} mm · ${r2(P.pl.T)} mm stock</p>`; $('#dz-bxsend', el).disabled = false; }
function dzBoxMount(el) { const s = dzBoxSpec(), host = $('#dz-bxform', el);
  const redo = (form) => { dzBoxSave(s); if (form) host.innerHTML = dzBoxForm(s); dzBoxPreview(el, s); };
  host.innerHTML = dzBoxForm(s); dzBoxPreview(el, s);
  host.addEventListener('click', (e) => { const b = e.target.closest('[data-bx]'); if (!b) return; const k = b.dataset.bx, v = b.dataset.v;
    if (k === 'inside' || k === 'tray') s[k] = v === '1'; else s[k] = v;
    /* the first time the book is picked it gets a book's size, as FORMAthing does */
    if (k === 'lid' && v === 'book' && !s.bkSized) Object.assign(s, { w: 150, h: 210, d: 45, bkSized: true }); redo(true); });
  let t = null; host.addEventListener('input', (e) => { const k = e.target.dataset.bxn; if (!k) return; const v = matNum(e.target.value); if (v == null) return; s[k] = v; clearTimeout(t); t = setTimeout(() => redo(false), 250); });
  $('#dz-bxsend', el).addEventListener('click', () => dzBoxSend(el, s));
  $('#dz-bxreset', el).addEventListener('click', async () => { if (!await ask('Put every Box maker setting back to its default?')) return; localStorage.removeItem(DZ_BOX_KEY); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, dzBoxSpec()); redo(true); }); }
/* A new design on the machine's bed, the parts as cut paths in the middle of it, then open it. */
async function dzBoxSend(el, s) { const P = el._box; if (!P || P.error) return;
  const m = await dzMachine(), W = Math.max(+m?.bed_w || 400, P.W + 10), H = Math.max(+m?.bed_h || 400, P.H + 10), ox = (W - P.W) / 2, oy = (H - P.H) / 2, g = P.items.length > 1 ? dzId() : null;
  const kind = s.kind === 'box' && s.lid === 'book' ? 'Book box' : { box: 'Box', slope: 'Slope box', poly: 'Poly box' }[s.kind || 'box'];
  const objs = P.items.map(it => { const o = { id: dzId(), t: 'path', c: '#000000', name: it.name }; if (g) o.g = g;
    dzSetSubs(o, it.rings.map(r => ({ z: true, p: r.map(q => N(r2(q.x + it.dx + ox), r2(q.y + it.dy + oy))) }))); return o; });
  const name = `${kind} ${r2(s.w)}×${r2(s.h)}${s.kind === 'poly' ? '' : '×' + r2(s.d)}`;
  const id = await Rec.insert('designs', { name, sheet_w: W, sheet_h: H, machine_id: m?.id || null, doc: JSON.stringify({ objs }) });
  toast(`${name}: ${objs.length} parts sent to a new design.${W > (+m?.bed_w || 400) || H > (+m?.bed_h || 400) ? ' The sheet was made bigger than your bed to fit them all.' : ''}`, 3200);
  location.hash = '#design-edit/' + id; }
