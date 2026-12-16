'use strict';
/* Module: design-box (builds 21-23). FORMAthing's box engine (boxPlan, boxPanels, the book's flex bend, drawers,
   cupboards and cabinets), kept in a closure so its names stay out of the page, with the Box maker screen at the end.
   The cabinet maker screen is in design-cabinet.js and uses the same engine. */
const DZ_BOX = (() => {
/* A small stand-in for THREE.Vector3: the box engine only places panels in 3D for FORMAthing's preview. */
const THREE = { Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  clone() { return new THREE.Vector3(this.x, this.y, this.z); } add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  addScaledVector(v, k) { this.x += v.x * k; this.y += v.y * k; this.z += v.z * k; return this; }
  negate() { return this.multiplyScalar(-1); }
  multiplyScalar(k) { this.x *= k; this.y *= k; this.z *= k; return this; }
  setX(v) { this.x = v; return this; } setY(v) { this.y = v; return this; } setZ(v) { this.z = v; return this; }
  normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.multiplyScalar(1 / l); } } };
/* The narrowest a flex-cut slit or rib can be: about one beam width. Kerf itself is added at Export, not here. */
const kerfBeam = () => 0.15;
const kerfOf = () => 0.15;
let boxSpec={w:120,h:80,d:100,inside:false,t:3,finger:6,kerf:0.2,fit:0,lid:'closed',
  shape:'box',hf:40,sides:6,radius:20,top:'closed',src:'rrect',slitW:0.8,slitPitch:2.5,catch:true,catchGrip:0.15,cols:1,rows:1,tray:false,trayH:30,drawers:1,dWidths:null,dHeights:null,drawerFit:0,doorFit:0,lidFit:0,trayFit:0,keyFit:0,latchFit:0,shelfFit:0,hinge:'out',bayShelves:1,cab:null,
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
// the least side gap for something that turns or slides (see boxEase in design-apps.js)
const BOX_TURN=0.1;
function boxPinGeom(T,fit,t){
  const c=boxEase(t,T/2+0.3,T*(Math.SQRT2-1)/2+0.15);   // air behind the lid: the corner's swing, and some
  const r=T*Math.SQRT2/2+boxEase(t,0.2,0.05);           // the tongue's half-diagonal, and clearance to turn
  const wall=Math.max(1.5,T*0.5);       // material left round the hole
  const Az=T+c+T/2;                     // the pin's centre, in from the outside of the back
  return {c, r, wall, Az, cl:boxEase(t,Math.max(0.3,(+fit||0)+0.2),BOX_TURN), ear:r-T/2+wall, earLen:Az+r+wall};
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
      const cl=boxEase(s.lidFit,Math.max(0.3,(+s.fit||0)+0.2),BOX_TURN), sH=Math.max(2*T,6), dmax=sH+T+cl;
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
      const pin=boxPinGeom(T,s.fit,s.lidFit);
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
  /* A LIVING HINGE lid (ScS): the back, a flex-cut bend and the lid are one strip. The back is jointed to the sides
     and base up to where the bend starts; the bend turns a quarter circle over the top back edge; the lid lies on
     the front and the sides, which stop one thickness short of the top, their back top corners rounded inside it. */
  if(sh==='box'&&s.lid==='flex'){
    const R=Math.max(3*T,Math.min(+s.flexR||Math.max(10,4*T),Math.min(Y,Z)/2)), Lb=Math.PI/2*(R-T/2), Yb=Y-R, Yf=Y-T;
    if(Yb-2*T<1)return {...out,error:'Too low for a living hinge lid - make the box taller'};
    if(Z-R<3*T)return {...out,error:'Too short front to back for a living hinge lid'};
    const nYb=boxFingerCount(Yb,T,f), nYf=boxFingerCount(Yf,T,f);
    const bp=brdBendPlan({x0:0,x1:X,y0:Yb,y1:Yb+Lb},{...boxBookBend(s),dir:'h',len:Math.max(6,Math.min(+s.bkLen||20,(X-2*T)/3))});
    if(bp.error)return {...out,error:'Living hinge: '+bp.error};
    out.lhinge={R,Lb,Yb,Yf,nYb,wYb:(Yb-2*T)/nYb,nYf,wYf:(Yf-2*T)/nYf,bend:bp};
    minW=Math.min(minW,out.lhinge.wYb,out.lhinge.wYf);
  }
  /* A KNUCKLE hinge (ScS): the lid lies on the walls, and at each end of the back a stack of three leaves turns on
     a rod (a dowel or filament) behind the back wall: the two outer leaves tabbed into the back, the middle one
     tabbed into the lid. The rod sits far enough behind and above the back that the lid clears both as it opens. */
  if(sh==='box'&&s.lid==='knuckle'){
    const Yf=Y-T, d=Math.max(1,Math.min(8,+s.knD||3)), rb=d/2+Math.max(2,T*0.8), c=rb+T/2, H1=Math.max(4*T,12), Lt=Math.max(15,5*T), g=boxEase(s.lidFit,0.3,BOX_TURN);
    if(Yf-T-H1<T)return {...out,error:'Too low for a knuckle hinge - make the box taller'};
    if(Z<Lt+3*T)return {...out,error:'Too short front to back for a knuckle hinge'};
    const off=Math.max(3*T+4,X*0.18), xcs=[-X/2+off,X/2-off];
    if(X-2*off<3*T+2*g+2)return {...out,error:'Too narrow for two knuckle hinges'};
    const nYf=boxFingerCount(Yf,T,f);
    out.knuckle={Yf,nYf,wYf:(Yf-2*T)/nYf,d,rb,c,H1,Lt,g,xcs};
    minW=Math.min(minW,out.knuckle.wYf);
  }
  if(lid){
    out.Yf=Y-T;
    if(out.Yf-2*T<1)return {...out,error:'Too shallow for a hinged lid - the front has to stand more than twice the thickness below it'};
    out.nYf=boxFingerCount(out.Yf,T,f); out.wYf=(out.Yf-2*T)/out.nYf;
    minW=Math.min(minW,out.wYf);
    out.pin=boxPinGeom(T,s.fit,s.lidFit);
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
    const CW=boxCells(X-2*T-(cols-1)*T,cols,s.cW), CD=boxCells(Z-2*T-(rows-1)*T,rows,s.cD), cx=Math.min(...CW), cz=Math.min(...CD);
    if(Math.min(cx,cz)<Math.max(2*T,8))return {...out,error:CW.length>1&&Array.isArray(s.cW)||CD.length>1&&Array.isArray(s.cD)?'A compartment is too small - make the smallest one bigger':'Too many compartments for that size'};
    const xs=boxCellLines(-X/2+T,CW,T), zs=boxCellLines(-Z/2+T,CD,T);
    out.sdiv={cols,rows,xs,zs,cx,cz,k,dTop,hBack:hAt(0),hFront};
  }
  if(sh==='box'&&s.lid==='lift'){
    // the walls stop one thickness short, and the lid makes up the height
    out.lift=true; out.Yw=Y-T; out.cl=boxEase(s.lidFit,Math.max(0.3,(+s.fit||0)+0.2));
    if(out.Yw-2*T<1)return {...out,error:'Too shallow for a lift-off lid'};
    out.nYw=boxFingerCount(out.Yw,T,f); out.wYw=(out.Yw-2*T)/out.nYw;
    minW=Math.min(out.wX,out.wZ,out.wYw);
    if(Math.min(X,Z)-2*T-2*out.cl<2*T)return {...out,error:'Too small for a lift-off lid'};
  }
  if(sh==='box'&&s.lid==='slide'){
    const cl=boxEase(s.lidFit,Math.max(0.3,(+s.fit||0)+0.2),BOX_TURN), sH=Math.max(2*T,6), yb=Y-sH-T-cl;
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
    const topLimit=out.open?Y:out.lift?out.Yw-T:out.slide?out.slide.yb:out.lhinge?out.lhinge.Yb:Y-T;
    const room=topLimit-(out.open?0:cl)-T;
    let trayH=0;
    if(s.tray){
      trayH=Math.min(+s.trayH||30,grid?room-Math.max(3*T,10):room);
      const tc=boxEase(s.trayFit,cl), tX=X-2*T-2*tc, tZ=Z-2*T-2*tc;
      if(trayH<3*T+2)return {...out,error:grid?'No room above the dividers for that tray - make it shallower or the box taller':'Too shallow for an inner tray'};
      if(Math.min(tX,tZ)<4*T+4)return {...out,error:'Too small inside for an inner tray'};
      out.tray={X:tX,Z:tZ,H:trayH,cl:tc,y:T};
      for(const L of [tX,tZ,trayH]){ const n=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/n); }
    }
    if(grid){
      const Hd=room-trayH;
      if(Hd<Math.max(3*T,10))return {...out,error:'Too shallow for dividers'};
      const CW=boxCells(X-2*T-(cols-1)*T,cols,s.cW), CD=boxCells(Z-2*T-(rows-1)*T,rows,s.cD), cx=Math.min(...CW), cz=Math.min(...CD);
      if(Math.min(cx,cz)<Math.max(2*T,8))return {...out,error:CW.length>1&&Array.isArray(s.cW)||CD.length>1&&Array.isArray(s.cD)?'A compartment is too small - make the smallest one bigger':'Too many compartments for that size'};
      const xs=boxCellLines(-X/2+T,CW,T), zs=boxCellLines(-Z/2+T,CD,T);
      let th=Math.max(4,Math.min(30,Hd*0.4)), h0=(Hd-th)/2;
      /* ScS: on a low box the divider tabs reach up into the knuckle leaves' tabs in the back: they go under them */
      if(out.knuckle&&xs.length){ const hT=out.knuckle.Yf-out.knuckle.H1-2;
        if(h0+th>hT){ h0=Math.max(2,hT-th); th=hT-h0; if(th<4)return {...out,error:'Too low for a knuckle hinge with compartments - make the box taller'}; } }
      out.div={cols,rows,Hd,xs,zs,cx,cz,th,h0};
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
  if(!pl.lid&&!pl.lift&&!pl.slide&&!pl.lhinge&&!pl.knuckle){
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
  if(pl.knuckle){
    const {Yf,nYf,d,rb,c,H1,Lt,g,xcs}=pl.knuckle, V=(x,y,z)=>new THREE.Vector3(x,y,z), cl=Math.max(0.15,(+fit||0)+0.1), rodCl=boxEase(boxSpec.lidFit,cl,0.03);
    const wall=nm=>P(nm,X,Yf,[...K.core(X,Yf),...K.corners(X,Yf),...K.lo(X,nX,true),[T,Yf-T,X-T,Yf],...K.lf(Yf,nYf,true),...K.rt(X,Yf,nYf,true)]);
    const front=wall('Front'), back=wall('Back');
    const side=nm=>P(nm,Z,Yf,[...K.core(Z,Yf),...K.lo(Z,nZ,false),...K.lf(Yf,nYf,false),...K.rt(Z,Yf,nYf,false),[T,Yf-T,Z-T,Yf]]);
    const lidP=P('Lid',X,Z,[[0,0,X,Z]]);
    /* a leaf in its own plane, a running back from the back wall's outside and b up, as [u,h] = [a-a0, b-b0] */
    const arcPts=(cx,cy,r,a0,a1)=>{ const o=[]; for(let i=0;i<=12;i++){ const t=a0+(a1-a0)*i/12; o.push([cx+r*Math.cos(t),cy+r*Math.sin(t)]); } return o; };
    const hy=Y+rb, extra=[]; let n=0;
    const leaf=(name,x0,outline,tab,a0,b0)=>{ const sh=([a,b])=>[a-a0,b-b0];
      return {name,W:0,H:0,rects:[[tab[0]-a0,tab[1]-b0,tab[2]-a0,tab[3]-b0]],polys:[outline.map(sh)],holeRects:[],circles:[[c-a0,hy-b0,d/2+rodCl]],
        frame:{A:V(x0,b0,-Z/2-a0),ea:V(0,0,-1),eh:V(0,1,0),ec:V(1,0,0)}}; };
    const fixL=(nm,x0)=>{ const bl=Yf-H1, a0=-T, b0=bl;
      const out=[[0,bl],[c+rb,bl],[c+rb,hy],...arcPts(c,hy,rb,0,Math.PI),[0,hy]];
      back.holeRects.push([x0+X/2-cl,bl+T-cl,x0+X/2+T+cl,Yf-T+cl]);
      const L=leaf(nm,x0,out,[-T-0.01,bl+T,0.01,Yf-T],a0,b0); L.W=c+rb+T; L.H=hy+rb-bl; return L; };
    const movL=(nm,x0)=>{ const a0=-Lt, b0=Y-T;
      const out=[[-Lt,Y],[c,Y],...arcPts(c,hy,rb,-Math.PI/2,Math.PI/2),[-Lt,Y+2*rb]];
      lidP.holeRects.push([x0+X/2-cl,T-cl,x0+X/2+T+cl,Lt-T+cl]);
      const L=leaf(nm,x0,out,[-Lt+T,Y-T-0.01,-T,Y+0.01],a0,b0); L.W=Lt+c+rb; L.H=2*rb+T; return L; };
    for(const xc of xcs){ n++;
      extra.push(fixL('Hinge leaf '+n+'a',xc-1.5*T-g),movL('Lid hinge leaf '+n,xc-T/2),fixL('Hinge leaf '+n+'b',xc+T/2+g)); }
    return [front,back,lidP,side('Left'),side('Right'),tb('Bottom'),...extra];
  }
  if(pl.lhinge){
    const {R,Lb,Yb,Yf,nYb,nYf,bend}=pl.lhinge, Ls=Yb+Lb+(Z-R), V=(x,y,z)=>new THREE.Vector3(x,y,z);
    const front=P('Front',X,Yf,[...K.core(X,Yf),...K.corners(X,Yf),...K.lo(X,nX,true),[T,Yf-T,X-T,Yf],...K.lf(Yf,nYf,true),...K.rt(X,Yf,nYf,true)]);
    /* the inside of the bend: the side's back top corner cut away outside it */
    const ri=R-T, arc=[]; for(let i=0;i<=16;i++){ const a=Math.PI*i/32; arc.push([R-ri*Math.cos(a),Yb+ri*Math.sin(a)]); }
    const side=nm=>P(nm,Z,Yf,[...K.core(Z,Yf),...K.lo(Z,nZ,false),...K.lf(Yb,nYb,false),...K.rt(Z,Yf,nYf,false),[T,Yf-T,Z-T,Yf]],
      {holePolys:[[[-1,Yb],...arc,[R,Yf+1],[-1,Yf+1]]]});
    const backRects=[[T,T,X-T,Yb],...K.corners(X,Yb),...K.lo(X,nX,true),...K.lf(Yb,nYb,true),...K.rt(X,Yb,nYb,true)];
    /* what is cut: one strip, the back at the bottom, then the bend, then the lid */
    /* asm: Assemble takes it as one flex part, set where the back stands and bent up the strip where the cut is, so
       it arrives joined to the Bottom with the lid over the top. As with the book cover, the card's y runs down from
       the far end (the lid's front edge). Bends fold the rest about that first stretch, so A is the lid shut on top:
       its front edge on the walls, -eh running back along it, the thickness going up. */
    const strip=Object.assign(P('Back',X,Ls,[...backRects,[0,Yb,X,Ls]],{holeRects:bend.rects.slice()}),{name:'Back, bend and lid',boardOnly:true,slotAs:'Back',
      bend:[{id:'lhinge',axis:'height',start:round2(Yb),length:round2(Lb),open_radius:round2(R-T/2),dir:1}],
      asm:{kind:'bend',mirror:false,A:V(-X/2,Y-T,Z/2),ea:V(1,0,0),ec:V(0,1,0),eh:V(0,0,1)}});
    /* what the 3D view draws: the back flat, the bend in short flat pieces, the lid flat */
    const back3=Object.assign(P('Back',X,Yb,backRects),{sceneOnly:true});
    const c=[-Z/2+R,Y-R], N=8, bends=[];
    for(let i=0;i<N;i++){ const a0=Math.PI/2*i/N, a1=Math.PI/2*(i+1)/N, p0=[c[0]-R*Math.cos(a0),c[1]+R*Math.sin(a0)], p1=[c[0]-R*Math.cos(a1),c[1]+R*Math.sin(a1)];
      const dz=p1[0]-p0[0], dy=p1[1]-p0[1], L=Math.hypot(dz,dy), am=(a0+a1)/2;
      bends.push({name:'Living hinge '+(i+1),W:X,H:L,rects:[[0,0,X,L]],polys:[],holeRects:[],circles:[],sceneOnly:true,
        frame:{A:V(-X/2,p0[1],p0[0]),ea:V(1,0,0),eh:V(0,dy/L,dz/L),ec:V(0,-Math.sin(am),Math.cos(am))}}); }
    const lid3=Object.assign(P('Lid',X,Z-R,[[0,0,X,Z-R]]),{sceneOnly:true,frame:{...fr.Lid,A:V(-X/2,Y,-Z/2+R)}});
    return [front,strip,back3,...bends,lid3,side('Left'),side('Right'),tb('Bottom')];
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
  const slCl=boxEase(s.lidFit,Math.max(0.3,(+s.fit||0)+0.2),BOX_TURN), slH=Math.max(2*T,6), slYb=Y-slH-T-slCl;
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
  /* a slot has to stay clear of the corner the wall shares with its neighbour: 2 mm of wood (ScS; it was 0.5, which
     left strips that snap), by narrower tabs first and fewer of them after that */
  const full=m=>Math.min(f,si/m/2), tw=m=>Math.min(full(m),2*(T*out.tp+si/(2*m)-short-2)-(+s.fit||0));
  while(m>1&&tw(m)<Math.min(full(m),Math.max(4,T)))m--;
  if(tw(m)<Math.min(full(m),3))return {...out,error:'The sides are too short for the base tabs'};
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
    const pin=boxPinGeom(T,s.fit,s.lidFit);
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
    const cl=boxEase(boxSpec.lidFit,Math.max(0.3,fit+0.2)), rr=pl.Ri-cl/Math.cos(PI/n), outer=[], rim=[];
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
  /* ScS: a divider across is cut square, so its whole top edge stands at one height. That is taken at its front face,
     where the slope is lowest: taken at its middle, the front edge stood up into the lid on a steep slope. */
  const hX=u=>hAt(u+T/2);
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
      holeRects:zs.map(z=>{ const u=z+Z/2; return [u-w/2,-1,u+w/2,hX(u)/2+fit/2]; }),
      frame:{A:V(x-T/2,T,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}});
    slotIn('Back', [x+X/2-w/2,T+b0-fit/2,x+X/2+w/2,T+b1+fit/2]);
    slotIn('Front',[x+X/2-w/2,T+f0-fit/2,x+X/2+w/2,T+f1+fit/2]);
  });
  zs.forEach((z,j)=>{
    const u=z+Z/2, h=hX(u), [c0,c1]=band(h);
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
  const slotIn=(nm,rect)=>{ for(const p of pans.filter(q=>q.name===nm||q.slotAs===nm))p.holeRects=(p.holeRects||[]).concat([rect]); };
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
    /* drawerFit closes the drawer's gap: 0 the usual clearance, 1 none (no kerf zone here: kerf is added at Export) */
    const cl=Math.max(0.3,(+s.fit||0)+0.2)*(1-Math.max(0,Math.min(1,+s.drawerFit||0))), zb=-Z/2+T, auto=Math.round((Hw-T)/2*10)/10-cl;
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
  const cl=boxEase(boxSpec.latchFit,Math.max(0.3,(+fit||0)+0.2),0.05);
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
/* ScS: the outline of a rounded rectangle, centred, its arcs cut into straights no more than tol inside them */
function boxRRectRing(X,Z,r,tol){
  const n=Math.max(4,Math.ceil((Math.PI/2)/(2*Math.acos(Math.max(-1,1-tol/Math.max(r,1e-6)))))), out=[];
  const cs=[[X/2-r,Z/2-r,0],[-X/2+r,Z/2-r,1],[-X/2+r,-Z/2+r,2],[X/2-r,-Z/2+r,3]];
  for(const [cx,cz,q] of cs)for(let i=0;i<=n;i++){ const a=(q+i/n)*Math.PI/2; out.push({x:cx+r*Math.cos(a),y:cz+r*Math.sin(a)}); }
  return out; }
function boxRingBB(rings){ let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const r of rings)for(const q of r){ x0=Math.min(x0,q.x); y0=Math.min(y0,q.y); x1=Math.max(x1,q.x); y1=Math.max(y1,q.y); }
  return {x0,y0,w:x1-x0,h:y1-y0}; }
function boxPlanRound(out,s,T,f){
  const rmin=Math.max(3*T,6), Y=+s.h;
  Object.assign(out,{Y,rmin,src:'rrect'});
  {
    const X=+s.w, Z=+s.d, want=+s.radius||0;
    const r=Math.max(rmin,Math.min(want,Math.min(X,Z)/2));
    Object.assign(out,{X,Z,r,raised:want<rmin,perim:2*(X-2*r)+2*(Z-2*r)+2*Math.PI*(r-T/2)});
    if(Math.min(X,Z)<2*rmin)return {...out,error:'Too small - the corners need at least '+nfmt(rmin)+'mm of radius to bend'};
  }
  if(Math.min(out.X,out.Z)<2*rmin+4*T)return {...out,error:'Too small for a bent wall in '+nfmt(T)+'mm stock'};
  if(Y-(out.top==='lift'?3:2)*T<10)return {...out,error:'Too short for the wall'};
  return out;
}
function boxRoundPanels(pl,fit){
  const C=window.ClipperLib, T=pl.T, Y=pl.Y, f=Math.max(2,+boxSpec.finger||10);
  const closed=pl.top==='closed', lift=pl.top==='lift';
  // each round offset can sit that far inside the true arc, and the wall is offset three times over
  const off=(paths,d)=>{ const co=new C.ClipperOffset(2,0.005*BOOL_SCALE);
    co.AddPaths(paths,C.JoinType.jtRound,C.EndType.etClosedPolygon); const o=[]; co.Execute(o,d*BOOL_SCALE); return o; };
  const src=[boxRRectRing(pl.X,pl.Z,pl.r,0.02)];
  let paths=brdToClip(src);
  const rm=pl.rmin;
  paths=off(off(paths,rm),-rm);          // hollows rounded out
  paths=off(off(paths,-rm),rm);          // points rounded off
  if(brdFromClip(paths).length!==1)throw new Error('That outline does not make one simple wall');
  const mids=brdFromClip(off(paths,-T/2));
  if(mids.length!==1)throw new Error('That outline is too narrow somewhere for the wall');
  // the middle of the wall, resampled evenly
  const ring=mids[0], segs=[]; let P=0;
  for(let i=0;i<ring.length;i++){ const a=ring[i], b=ring[(i+1)%ring.length], L=Math.hypot(b.x-a.x,b.y-a.y);
    if(L>1e-9){ segs.push({a,b,s:P,L}); P+=L; } }
  const at=s=>{ s=((s%P)+P)%P; let lo=0, hi=segs.length-1;
    while(lo<hi){ const md=(lo+hi+1)>>1; if(segs[md].s<=s)lo=md; else hi=md-1; }
    const g=segs[lo], t=(s-g.s)/g.L; return {x:g.a.x+(g.b.x-g.a.x)*t, y:g.a.y+(g.b.y-g.a.y)*t}; };
  const N=Math.max(96,Math.ceil(P/1.5)), ds=P/N;
  let pts=[]; for(let i=0;i<N;i++)pts.push(at(i*ds));
  let area=0; for(let i=0;i<N;i++){ const p=pts[i], q=pts[(i+1)%N]; area+=p.x*q.y-q.x*p.y; }
  const sgn=area>0?1:-1;
  const tang=(arr,i)=>{ const p=arr[(i-1+N)%N], q=arr[(i+1)%N]; const l=Math.hypot(q.x-p.x,q.y-p.y)||1; return {x:(q.x-p.x)/l,y:(q.y-p.y)/l}; };
  // how sharply it turns at each sample: straight, or a curve that needs the flex cut
  const bend=a=>{ const out=[]; for(let i=0;i<N;i++){ const t0=tang(a,i), t1=tang(a,(i+1)%N);
    out.push(Math.abs(Math.atan2(t0.x*t1.y-t0.y*t1.x,t0.x*t1.x+t0.y*t1.y))); } return out; };
  let turn=bend(pts);
  const isCurve=i=>turn[i]>0.0035*ds;
  // start the strip in the middle of the longest straight run
  let bestLen=0, bestMid=0;
  for(let i=0;i<N;i++){
    if(isCurve(i)||!isCurve((i-1+N)%N))continue;
    let j=i; while(j-i<N&&!isCurve(j%N))j++;
    if(j-i>bestLen){ bestLen=j-i; bestMid=(i+Math.floor((j-i)/2))%N; }
  }
  if(bestLen>0){ pts=pts.slice(bestMid).concat(pts.slice(0,bestMid)); turn=bend(pts); }
  const nrm=pts.map((p,i)=>{ const t=tang(pts,i); return sgn>0?{x:t.y,y:-t.x}:{x:-t.y,y:t.x}; });
  /* WHERE THE WALL BENDS. Not one radius: a rounded box is straights and
     corners, and the strip has to be told about each corner on its own. Each
     run of samples that actually turns becomes one fold - its length is how
     far along the strip it runs, and its radius is that length over the total
     angle it turns through, which is the radius the samples themselves
     describe rather than any radius typed in. The straights between them are
     left as gaps, and the chain carries each fold on from wherever the one
     before it left off, so four corners of ninety degrees close the strip
     into the loop the plate needs.

     The fold's own direction is the sign of its turn. The strip's thickness
     is laid along the normal, outward or inward depending on which way the
     outline runs, chosen below so that placing the strip is a rotation and
     never a reflection - and with that choice made, a left turn curves
     toward the thickness direction and a right turn away from it, whichever
     way round the outline goes. */
  const signedTurn=[];
  for(let i=0;i<N;i++){ const t0=tang(pts,i), t1=tang(pts,(i+1)%N);
    signedTurn.push(Math.atan2(t0.x*t1.y-t0.y*t1.x,t0.x*t1.x+t0.y*t1.y)); }
  const wallZones=[];
  for(let i=0;i<N;){
    if(!isCurve(i)){ i++; continue; }
    let j=i, th=0;
    while(j<N&&isCurve(j)){ th+=signedTurn[j]; j++; }
    if(Math.abs(th)<=1e-4||j<=i){ i=j; continue; }
    /* THE RADIUS THE SAMPLES THEMSELVES DESCRIBE, taken where the turning
       is steadiest instead of averaged over the whole run.

       A tangent here is measured across a sample's two neighbours, which
       smooths the two ends of a corner into a ramp, so the stretch that
       counts as "turning" reaches a little way into the straights either
       side. Dividing the run's whole length by its total angle therefore
       gave a radius a good tenth too large - 20.95mm where the outline's
       own corners are 18.5 - and four corners each a tenth too flat left
       the strip more than a millimetre too big to close round its plate.

       The total ANGLE is unaffected by the smoothing, since smoothing moves
       turning about but cannot invent or destroy it. So the angle is taken
       from the whole run, the radius from the plateau in the middle of it,
       and the arc's true length follows as radius times angle. The upper
       quartile rather than the maximum, so one noisy sample cannot set it. */
    const mags=[]; for(let k=i;k<j;k++)mags.push(Math.abs(signedTurn[k]));
    mags.sort((a,b)=>b-a);
    const turnPeak=mags[Math.min(mags.length-1,Math.floor(mags.length/4))]||0;
    const R=turnPeak>1e-9?ds/turnPeak:(j-i)*ds/Math.abs(th);
    const Larc=Math.max(ds,R*Math.abs(th));
    // and centred on where the turning actually is, not on the ragged run
    let m0=0, m1=0;
    for(let k=i;k<j;k++){ const wgt=Math.abs(signedTurn[k]); m0+=wgt; m1+=wgt*(k+0.5)*ds; }
    const ctr=m0>1e-12?m1/m0:(i+(j-i)/2)*ds;
    wallZones.push({id:'curve'+(wallZones.length+1),axis:'width',
      start:round2(Math.max(0,ctr-Larc/2)),length:round2(Larc),
      open_radius:round2(R),dir:th>0?1:-1});
    i=j;
  }
  const pointN=s=>{ const x=s/ds, i=Math.min(N-1,Math.floor(x)), t=x-i;
    const a=pts[i], b=pts[(i+1)%N], na=nrm[i], nb=nrm[(i+1)%N];
    let nx=na.x+(nb.x-na.x)*t, ny=na.y+(nb.y-na.y)*t; const l=Math.hypot(nx,ny)||1;
    return {p:{x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}, n:{x:nx/l,y:ny/l}}; };
  // the ground the wall covers between two points along its middle
  const band=(s0,s1,outX,inX)=>{ const steps=Math.max(2,Math.ceil((s1-s0)/ds)), o=[], n=[];
    for(let k=0;k<=steps;k++){ const q=pointN(s0+(s1-s0)*k/steps);
      o.push({x:q.p.x+q.n.x*outX,y:q.p.y+q.n.y*outX}); n.push({x:q.p.x-q.n.x*inX,y:q.p.y-q.n.y*inX}); }
    return o.concat(n.reverse()); };
  const outerLoop=pts.map((p,i)=>({x:p.x+nrm[i].x*T/2,y:p.y+nrm[i].y*T/2}));
  const innerLoop=pts.map((p,i)=>({x:p.x-nrm[i].x*T/2,y:p.y-nrm[i].y*T/2}));
  /* THE FLEX CUT. A strip of wood bends when every column of it can twist,
     and it cannot while anything runs solid along its length - so the columns
     alternate. One kind is cut right out through both long edges (through a
     tab too, if one is there), held together by a bridge in the middle; the
     other is held at both edges and cut through the middle. Nothing is left
     running along the edges, so there is no frame to stop it bending.

     Slit is the width of each cut once it has been cut - kerf compensation
     is allowed for, so it is what the laser leaves, not what it draws - and it
     is what lets the inside of the bend close up. Pitch is from one column to
     the next; what is left between two slits is the bit that twists. The cut
     carries on a little past each end of a curve, so the bend eases in. */
  const sw=Math.max(+boxSpec.slitW||0.8,kerfBeam()+0.05);
  const cs=Math.max(sw+0.8,+boxSpec.slitPitch||2.5);
  const runs=[], ext=Math.max(3,2*cs);
  for(let i=0;i<N;i++){
    if(turn[i]<=0.0035*ds)continue;
    const s0=Math.max(0,i*ds-ext), s1=Math.min(P,(i+1)*ds+ext), last=runs[runs.length-1];
    if(last&&s0<=last[1]+3)last[1]=s1; else runs.push([s0,s1]);
  }
  const inRun=(s0,s1)=>runs.some(([r0,r1])=>s1>r0&&s0<r1);
  // tabs, evenly round, none across the seam - and kept off the curves while the straights can carry them
  const m0=Math.max(3,Math.round(P/(2*f))), tl=Math.min(f,P/m0/2);
  let centres=[]; for(let j=0;j<m0;j++)centres.push((j+0.5)*P/m0);
  const onStraights=centres.filter(c=>!inRun(c-tl/2-1,c+tl/2+1));
  if(onStraights.length>=3)centres=onStraights;
  const m=centres.length;
  const tabFoot=centres.map(c=>band(c-tl/2,c+tl/2,T/2,T/2));
  const notch=centres.map(c=>brdToClip([band(c-tl/2-fit/2,c+tl/2+fit/2,T/2+1,T/2+fit/2)]));
  const plateRings=brdFromClip(brdClipFold('subtract',[brdToClip([outerLoop]),...notch])).filter(r=>r.length>2);
  const shift=rings=>{ const bb=boxRingBB(rings); return {bb,rings:rings.map(r=>r.map(q=>({x:q.x-bb.x0,y:q.y-bb.y0})))}; };
  const plate=shift(plateRings);
  const panels=[{name:'Bottom',W:plate.bb.w,H:plate.bb.h,boardRings:plate.rings,
    asm:{kind:'flat',rings:plateRings,y:0}}];
  if(closed)panels.push({name:'Top',W:plate.bb.w,H:plate.bb.h,boardRings:plate.rings,
    asm:{kind:'flat',rings:plateRings,y:Y-T}});
  // the strip, flat: body between the plates, tabs into them, slits where it bends
  const topBody=(closed||lift)?Y-T:Y;
  const rects=[[0,T,P,topBody]];
  for(const c of centres){
    rects.push([c-tl/2,0,c+tl/2,T]);
    if(closed)rects.push([c-tl/2,Y-T,c+tl/2,Y]);
  }
  const lo=T, hi=topBody, mid=(lo+hi)/2, gap=Math.max(2,T*0.8);
  const ls=Math.max(4,Math.min(30,(hi-lo-2*gap)/2)), period=ls+gap;
  // the stretches of one column that are cut: through the edges, or held at them
  const column=through=>{
    const bridges=[], c0=mid+(through?0:period/2);
    for(let k=-40;k<=40;k++){ const c=c0+k*period; if(c-gap/2>lo+gap&&c+gap/2<hi-gap)bridges.push(c); }
    if(through&&!bridges.length)bridges.push(mid);        // never cut a column clean in two
    bridges.sort((x,y)=>x-y);
    const out=[]; let start=through?-1:lo+gap;
    for(const c of bridges){ if(c-gap/2-start>=2)out.push([start,c-gap/2]); start=c+gap/2; }
    const end=through?Y+1:hi-gap;
    if(end-start>=2)out.push([start,end]);
    return out;
  };
  const cutThrough=column(true), cutHeld=column(false);
  const holeRects=[], holePolys=[]; let slits=0, col=0, rib=null;
  for(const [sa,sb] of runs){
    for(let u=sa+cs/2;u<=sb-cs/2+1e-9;u+=cs){
      for(const [h0,h1] of ((col++)%2===0?cutThrough:cutHeld)){ holeRects.push([u-sw/2,h0,u+sw/2,h1]); slits++; }
    }
  }
  const seamPolys=[], seamN=0;
  /* The wall, as the one strip it is cut from - tabs, flex cut and seam all
     part of it - rather than a curved solid welded up from a band and two
     rows of tabs. The frame puts its starting straight down on the plate:
     the strip begins in the middle of the longest straight run, which is the
     stretch the fold holds still, and its thickness runs along the normal,
     the side chosen so the placement is a rotation rather than a reflection. */
  {
    const t0=tang(pts,0), n0=nrm[0], hT=T/2, V3=(x,y,z)=>new THREE.Vector3(x,y,z);
    const inward=sgn>0;
    const ec=inward?V3(-n0.x,0,-n0.y):V3(n0.x,0,n0.y);
    const A=V3(pts[0].x-ec.x*hT, Y, pts[0].y-ec.z*hT);
    panels.push({name:'Wall',W:P,H:Y,rects,holeRects,holePolys,polys:seamPolys,circles:[],
      bend:wallZones,
      asm:{kind:'bend',mirror:false,A,ea:V3(t0.x,0,t0.y),ec,eh:V3(0,1,0)}});
    /* ScS: what the 3D view draws for the wall - flat facets round its outside face, a sheet thick inward */
    const keep=[0]; let last=0;
    for(let i=1;i<N;i++){ const c=isCurve(i)||isCurve(i-1), edge=isCurve(i)!==isCurve(i-1);
      if(edge||(c&&i-last>=3)){ keep.push(i); last=i; } }
    keep.push(N);
    for(let k=0;k+1<keep.length;k++){ const p=outerLoop[keep[k]], q=outerLoop[keep[k+1]%N], L=Math.hypot(q.x-p.x,q.y-p.y); if(L<1e-6)continue;
      const ea=V3((q.x-p.x)/L,0,(q.y-p.y)/L), m=nrm[keep[k]], m2=nrm[keep[k+1]%N], nx=m.x+m2.x, ny=m.y+m2.y, nl=Math.hypot(nx,ny)||1;
      panels.push({name:'Wall '+(k+1),W:L,H:topBody-T,rects:[[0,0,L,topBody-T]],polys:[],holeRects:[],circles:[],sceneOnly:true,
        frame:{A:V3(p.x,T,p.y),ea,eh:V3(0,1,0),ec:V3(-nx/nl,0,-ny/nl)}}); }
  }
  /* A LIFT-OFF LID: a plate the shape of the outside of the wall, resting on
     its plain top edge, and glued under it a rim the shape of the inside, a
     little smaller, that drops into the wall and keeps the lid from sliding. */
  if(lift){
    const cl=boxEase(boxSpec.lidFit,Math.max(0.3,(+fit||0)+0.2));
    const lidR=brdFromClip(brdClipFold('add',[brdToClip([outerLoop]),brdToClip([outerLoop])])).filter(r=>r.length>2);
    const inner=brdClipFold('add',[brdToClip([innerLoop]),brdToClip([innerLoop])]);
    const rimR=brdFromClip(off(inner,-cl)).filter(r=>r.length>2);
    const L1=shift(lidR), L2=shift(rimR);
    panels.push({name:'Lid',W:L1.bb.w,H:L1.bb.h,boardRings:L1.rings,asm:{kind:'flat',rings:lidR,y:Y-T}});
    panels.push({name:'Lid rim',W:L2.bb.w,H:L2.bb.h,boardRings:L2.rings,asm:{kind:'flat',rings:rimR,y:Y-2*T}});
  }
  pl.built={P,slits,runs:runs.length,tabs:m,pieces:1,rib,seam:seamN};
  return panels;
}
function boxPanels(pl,fit){
  if(pl.shape==='book')return boxBookPanels(pl,fit);
  if(pl.shape==='poly')return boxPolyPanels(pl,fit);
  if(pl.shape==='round')return boxRoundPanels(pl,fit);
  if(pl.shape==='slope')return boxSlopeInterior(pl,fit,boxSlopePanels(pl,fit));
  if(pl.shape==='drawer')return boxCabExtras(pl,fit,boxDrawerPanels(pl,fit));
  if(pl.shape==='geo')return boxGeoPanels(pl,fit);
  if(pl.shape==='gearbox')return boxGearPanels(pl,fit);
  if(pl.shape==='cupboard')return boxCabExtras(pl,fit,boxCupboardPanels(pl,fit));
  if(pl.shape==='cabinet')return boxCabExtras(pl,fit,boxCabinetPanels(pl,fit));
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
}
function boxPlanDrawer(out,s,T,f){
  const {widths,heights}=boxDrawerLists(s), dd=+s.d;
  const C=widths.length, R=heights.length, cl=boxDrawerLoose(s), sg=boxDrawerGap(s);
  const X=widths.reduce((a,w)=>a+w+2*sg,0)+(C-1)*T+2*T;
  const Y=heights.reduce((a,h)=>a+h+sg,0)+(R-1)*T+2*T;
  const Z=dd+cl+T;
  Object.assign(out,{X,Y,Z,widths,heights,dd,C,R,N:C*R,cl,sg,drawer:true});
  if(!(dd>0)||widths.some(w=>!(w>0))||heights.some(h=>!(h>0)))return {...out,error:'Set the drawer sizes'};
  if(Math.min(...widths,...heights,dd)-2*T<4)return {...out,error:'A drawer is too small for '+nfmt(T)+'mm stock'};
  // each column's inside left edge, and each row's floor, the rows listed from the top
  out.colX=[]; { let x=-X/2+T; for(const w of widths){ out.colX.push(x); x+=w+2*sg+T; } }
  out.rowY=[]; { let y=Y-T; for(const h of heights){ y-=h+sg; out.rowY.push(y); y-=T; } }
  out.shelf={sz:Math.max(6,Math.min(60,(Z-T)*0.4))};
  let minW=Infinity;
  for(const L of [X,Y,Z,dd,...widths,...heights]){ const n=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/n); }
  if(minW-(+s.fit||0)<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  return out;
}
function boxDrawerPanels(pl,fit){
  const {X,Y,Z,T,widths,heights,dd,sg,colX,rowY}=pl, f=+boxSpec.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const car=boxCubePanels(X,Y,Z,T,f,fit,['Back','Left','Right','Top','Bottom']);
  const face=nm=>car.find(p=>p.face===nm), out=car.slice();
  const w=T+fit, sz=pl.shelf.sz, zm=(T+Z)/2;          // zm: half way into the depth, measured from the back
  const shelfYs=rowY.slice(0,-1).map(y=>y-T);         // each shelf's underside
  const partXs=colX.slice(1).map(x=>x-T);             // each partition's left face
  shelfYs.forEach((sy,k)=>{
    const rects=[[T,T,X-T,Z],[0,zm-sz/2,T,zm+sz/2],[X-T,zm-sz/2,X,zm+sz/2]];
    // a tab into the back in the middle of every column, clear of the partitions
    widths.forEach((cw,c)=>{ const bay=cw+2*sg, bw=Math.max(6,Math.min(80,bay*0.4)), u=colX[c]+bay/2+X/2;
      rects.push([u-bw/2,0,u+bw/2,T]);
      face('Back').holeRects.push([u-bw/2-fit/2,sy-fit/2,u+bw/2+fit/2,sy+T+fit/2]); });
    out.push({name:'Shelf '+(k+1),W:X,H:Z,rects,polys:[],circles:[],
      // halved with every partition: slotted in from the front, half the depth
      holeRects:partXs.map(px=>{ const u=px+T/2+X/2; return [u-w/2,zm-fit/2,u+w/2,Z+1]; }),
      frame:{A:V(-X/2,sy,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}});
    for(const nm of ['Left','Right'])face(nm).holeRects.push([zm-sz/2-fit/2,sy-fit/2,zm+sz/2+fit/2,sy+T+fit/2]);
  });
  partXs.forEach((px,k)=>{
    out.push({name:'Partition '+(k+1),W:Z,H:Y,polys:[],circles:[],
      rects:[[T,T,Z,Y-T],[zm-sz/2,0,zm+sz/2,T],[zm-sz/2,Y-T,zm+sz/2,Y]],
      // halved with every shelf: slotted in from the back, half the depth
      holeRects:shelfYs.map(sy=>[-1,sy-fit/2,zm+fit/2,sy+T+fit/2]),
      frame:{A:V(px,0,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}});
    const u=px+T/2+X/2;
    for(const nm of ['Top','Bottom'])face(nm).holeRects.push([u-w/2,zm-sz/2-fit/2,u+w/2,zm+sz/2+fit/2]);
  });
  heights.forEach((dh,r)=>widths.forEach((dw,c)=>{
    const dp=boxCubePanels(dw,dh,dd,T,f,fit,['Front','Back','Left','Right','Bottom'],
      {offset:V(colX[c]+sg+dw/2,rowY[r],Z/2-dd/2),prefix:'Drawer '+(r+1)+'.'+(c+1)+' '});
    const pr=Math.min(18,dh/3,dw/4,dh-2*T-2), key=(r+1)+'.'+(c+1);
    out.push(...dp,...boxAddHandle(dp.find(p=>p.face==='Front'),[0,0,dw,dh],
      {kind:'drawer',prefix:'Drawer '+key+' ',cutout:pr>=5?[dw/2,dh,pr]:null},fit));
    out.push(...boxDrawerGrip(out,dp.find(p=>p.face==='Front'),false,{x0:colX[c]+sg,x1:colX[c]+sg+dw,top:rowY[r]+dh},null));
  }));
  return out;
}
function boxPlanCupboard(out,s,T,f){
  const {widths,heights}=boxDrawerLists(s), Z=+s.d;
  const C=widths.length, R=heights.length;
  const gap=boxEase(s.doorFit,Math.max(0.5,(+s.fit||0)+0.3),BOX_TURN), pin=boxPinGeom(T,s.fit,s.doorFit);
  const gapH=boxEase(s.doorFit,T/2+0.8,T*(Math.SQRT2-1)/2+0.15);                     // air on the hinge side, for the door's corner to turn through
  const e=pin.r-T/2+pin.wall;             // how far the doors sit back, so their pin holes have wood in front
  const X=widths.reduce((a,w)=>a+w,0)+(C+1)*T, Y=heights.reduce((a,h)=>a+h,0)+(R+1)*T;
  const n=Math.max(0,Math.min(6,Math.round(+(s.bayShelves==null?1:s.bayShelves)||0)));
  const hinge=['left','right','out'].includes(s.hinge)?s.hinge:'out';
  Object.assign(out,{X,Y,Z,widths,heights,C,R,N:C*R,gap,gapH,e,pin,n,hinge,cupboard:true});
  if(!(Z>0)||widths.some(w=>!(w>0))||heights.some(h=>!(h>0)))return {...out,error:'Set the cupboard sizes'};
  const zf=Z/2-e; out.zf=zf;
  if(Z-2*T-e<20)return {...out,error:'Too shallow for doors - make it deeper'};
  if(Math.min(...widths)-gapH-gap<3*T+10)return {...out,error:'An opening is too narrow for a door'};
  if(Math.min(...heights)-2*gap<3*T+10)return {...out,error:'An opening is too low for a door'};
  if(n&&Math.min(...heights)-n*T<(n+1)*10)return {...out,error:'Too many shelves for the height of an opening'};
  for(let r=0;r<heights.length;r++){ const at=cupShelfAt(s,r);
    if(boxShelfCustom(n,at)){ const why=boxShelfProblem(heights[r],boxShelfYs(heights[r],n,at,T),T); if(why)return {...out,error:'Row '+(r+1)+': '+why}; } }
  out.colX=[]; { let x=-X/2+T; for(const w of widths){ out.colX.push(x); x+=w+T; } }
  out.rowY=[]; { let y=Y-T; for(const h of heights){ y-=h; out.rowY.push(y); y-=T; } }
  out.shelf={sz:Math.max(6,Math.min(60,(Z-T)*0.4))};
  out.sides=widths.map((_,c)=>hinge==='left'?'L':hinge==='right'?'R':(c>(C-1)/2?'R':'L'));
  // how far a door opens: its section turned about the pin until it meets the front of the wall beside it
  const dw=Math.min(...widths)-gapH-gap;
  out.doorAngle=Math.max(30,Math.min(110,boxLidClearAngle(
    [[gapH,zf-T],[gapH+dw,zf-T],[gapH+dw,zf],[gapH,zf]],
    [[[-T,zf-T-40],[0,zf-T-40],[0,Z/2],[-T,Z/2]]],[gapH+T/2,zf-T/2])-2));
  let minW=Infinity;
  for(const L of [X,Y,Z]){ const k=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/k); }
  if(minW-(+s.fit||0)<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  return out;
}
function boxCupboardPanels(pl,fit){
  const {X,Y,Z,T,widths,heights,colX,rowY,gap,gapH,pin,n,zf}=pl, f=+boxSpec.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  const car=boxCubePanels(X,Y,Z,T,f,fit,['Back','Left','Right','Top','Bottom']);
  const face=nm=>car.find(p=>p.face===nm), out=car.slice();
  const w=T+fit, sz=pl.shelf.sz, zm=(T+Z)/2;
  const shelfYs=rowY.slice(0,-1).map(y=>y-T), partXs=colX.slice(1).map(x=>x-T);
  const shelves=[], parts=[];
  shelfYs.forEach((sy,k)=>{
    const rects=[[T,T,X-T,Z],[0,zm-sz/2,T,zm+sz/2],[X-T,zm-sz/2,X,zm+sz/2]];
    widths.forEach((cw,c)=>{ const bw=Math.max(6,Math.min(80,cw*0.4)), u=colX[c]+cw/2+X/2;
      rects.push([u-bw/2,0,u+bw/2,T]);
      face('Back').holeRects.push([u-bw/2-fit/2,sy-fit/2,u+bw/2+fit/2,sy+T+fit/2]); });
    const p={name:'Shelf '+(k+1),W:X,H:Z,rects,polys:[],circles:[],
      holeRects:partXs.map(px=>{ const u=px+T/2+X/2; return [u-w/2,zm-fit/2,u+w/2,Z+1]; }),
      frame:{A:V(-X/2,sy,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}};
    out.push(p); shelves.push(p);
    for(const nm of ['Left','Right'])face(nm).holeRects.push([zm-sz/2-fit/2,sy-fit/2,zm+sz/2+fit/2,sy+T+fit/2]);
  });
  partXs.forEach((px,k)=>{
    const p={name:'Partition '+(k+1),W:Z,H:Y,polys:[],circles:[],
      rects:[[T,T,Z,Y-T],[zm-sz/2,0,zm+sz/2,T],[zm-sz/2,Y-T,zm+sz/2,Y]],
      holeRects:shelfYs.map(sy=>[-1,sy-fit/2,zm+fit/2,sy+T+fit/2]),
      frame:{A:V(px,0,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}};
    out.push(p); parts.push(p);
    const u=px+T/2+X/2;
    for(const nm of ['Top','Bottom'])face(nm).holeRects.push([u-w/2,zm-sz/2-fit/2,u+w/2,zm+sz/2+fit/2]);
  });
  const az=zf-T/2;
  heights.forEach((h,r)=>widths.forEach((cw,c)=>{
    const side=pl.sides[c], x0=colX[c], y0=rowY[r];
    const floor=r===heights.length-1?face('Bottom'):shelves[r], ceil=r===0?face('Top'):shelves[r-1];
    const ax=side==='L'?x0+gapH+T/2:x0+cw-gapH-T/2;
    for(const q of [floor,ceil])q.circles.push([ax+X/2,az+Z/2,pin.r]);      // the pin holes above and below
    const dw=cw-gapH-gap, dh=h-2*gap, left=side==='L'?x0+gapH:x0+gap, base=T+gap;
    const pu=side==='L'?T/2:dw-T/2;
    const rp=Math.max(4,Math.min(8,dw/8,dh/8)), fu=side==='L'?dw-rp-6:rp+6;   // a finger hole by the opening edge
    /* A shelf between two openings holds the pin of the door above it AND the
       one below, in the same hole, so each goes only half way in; into the
       carcass top and bottom a pin goes right through. */
    const pinFrom=r===heights.length-1?0:T/2, pinTo=r===0?dh+2*base:dh+2*base-T/2, key=(r+1)+'.'+(c+1);
    const door={name:'Door '+key,W:dw,H:dh+2*base,polys:[],holeRects:[],
      rects:[[0,base,dw,base+dh],[pu-T/2,pinFrom,pu+T/2,base+1],[pu-T/2,base+dh-1,pu+T/2,pinTo]],
      circles:[],
      doorAxis:{x:ax,y:y0+h/2,z:az,side,angle:pl.doorAngle},
      frame:{A:V(left,y0-T,zf),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
    out.push(door,...boxAddHandle(door,[0,base,dw,base+dh],{kind:'door',side,prefix:'Door '+key+' ',owner:'Door '+key,cutout:[fu,base+dh/2,rp]},fit));
    const ysR=boxShelfYs(h,n,cupShelfAt(boxSpec,r),T);
    out.push(...boxDoorCatchParts({name:'Catch '+key,op:[x0,y0,x0+cw,y0+h],sides:side,zBack:zf-T,gap,ceil,floor,
      room:n?h-(ysR[n-1]+T):null,doors:[{pn:door,A:{x:left,y:y0-T}}]}));
    if(n){
      // shelves inside the opening: into the side panels, halfway into a partition shared with the next opening
      const sp=(h-n*T)/(n+1), zb=zf-T-Math.max(1,0.25*T+0.5), depthH=zb+Z/2;
      const tl=c===0?T:T/2, tr=c===widths.length-1?T:T/2;
      const zi=(T+depthH)/2, si=Math.max(6,Math.min(50,(depthH-T)*0.4)), bw=Math.max(6,Math.min(60,cw*0.4));
      for(let k=1;k<=n;k++){
        const y=y0+ysR[k-1];
        out.push({name:'Shelf '+(r+1)+'.'+(c+1)+'.'+k,W:cw+tl+tr,H:depthH,polys:[],holeRects:[],circles:[],
          rects:[[tl,T,tl+cw,depthH],[0,zi-si/2,tl,zi+si/2],[tl+cw,zi-si/2,tl+cw+tr,zi+si/2],[tl+cw/2-bw/2,0,tl+cw/2+bw/2,T]],
          frame:{A:V(x0-tl,y,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}});
        const slot=[zi-si/2-fit/2,y-fit/2,zi+si/2+fit/2,y+T+fit/2];
        (c===0?face('Left'):parts[c-1]).holeRects.push(slot);
        (c===widths.length-1?face('Right'):parts[c]).holeRects.push(slot);
        const u=x0+cw/2+X/2; face('Back').holeRects.push([u-bw/2-fit/2,y-fit/2,u+bw/2+fit/2,y+T+fit/2]);
      }
    }
  }));
  return out;
}
// compartment sizes: the ones asked for (mm, in any order of size), scaled together to fill the room there is; equal when none are
function boxCells(room,n,list){
  const L=Array.isArray(list)?list.map(Number).filter(v=>isFinite(v)&&v>0):[], avg=L.length?L.reduce((a,v)=>a+v,0)/L.length:1;
  const w=Array.from({length:n},(_,i)=>L[i]||avg), sum=w.reduce((a,v)=>a+v,0);
  return w.map(v=>v*room/sum);
}
// the centre lines of the dividers between those compartments
function boxCellLines(x0,cells,T){ const out=[]; let x=x0; for(let i=0;i<cells.length-1;i++){ x+=cells[i]; out.push(x+T/2); x+=T; } return out; }
const CAB_DEFAULT={w:600,h:720,d:320,front:'inset',cols:[
  {w:null,cells:[{h:140,type:'drawer',hinge:'L',shelves:0},{h:140,type:'drawer',hinge:'L',shelves:0},{h:null,type:'door',hinge:'L',shelves:1}]},
  {w:null,cells:[{h:null,type:'door',hinge:'R',shelves:2}]}]};
const boxCab=s=>{ if(!s.cab||!Array.isArray(s.cab.cols))s.cab=JSON.parse(JSON.stringify(CAB_DEFAULT)); return s.cab; };
// sizes that are set, and Auto ones sharing what is left
function cabShare(list,total,label){
  const fixed=list.filter(v=>v!=null).reduce((a,v)=>a+v,0), autos=list.filter(v=>v==null).length;
  if(autos){ const each=(total-fixed)/autos;
    return each>0?{sizes:list.map(v=>v==null?each:v)}:{error:label+' leave no room for the Auto ones - '+nfmt(Math.round(fixed))+'mm set, '+nfmt(Math.round(total))+'mm there'}; }
  if(Math.abs(fixed-total)>0.01)return {error:label+' add up to '+nfmt(Math.round(fixed*100)/100)+'mm, but '+nfmt(Math.round(total*100)/100)+'mm is there - set one to Auto'};
  return {sizes:list.slice()};
}
function boxPlanCabinet(out,s,T,f){
  const cab=boxCab(s), X=+cab.w, Y=+cab.h, Z=+cab.d, C=cab.cols.length, over=cab.front==='overlay';
  const gap0=Math.max(0.5,(+s.fit||0)+0.3), gap=boxEase(s.doorFit,gap0,over?0.2:BOX_TURN), pin=boxPinGeom(T,s.fit,s.doorFit), gapH=boxEase(s.doorFit,T/2+0.8,T*(Math.SQRT2-1)/2+0.15), e=pin.r-T/2+pin.wall;
  Object.assign(out,{X,Y,Z,C,over,gap,gapH,e,pin,cabinet:true,dd:Z-T-gap0,dg:boxDrawerGap(s)});
  if(!(X>0&&Y>0&&Z>0))return {...out,error:'Set the cabinet size'};
  const wr=cabShare(cab.cols.map(c=>c.w),X-(C+1)*T,'The column widths'); if(wr.error)return {...out,error:wr.error};
  const cols=[]; let x=-X/2+T;
  for(let c=0;c<C;c++){
    const col=cab.cols[c], n=col.cells.length, cw=wr.sizes[c];
    if(cw<3*T+10)return {...out,error:'Column '+(c+1)+' is too narrow'};
    const hr=cabShare(col.cells.map(k=>k.h),Y-2*T-(n-1)*T,'Column '+(c+1)+'\u2019s section heights'); if(hr.error)return {...out,error:hr.error};
    let y=Y-T; const cells=[];
    col.cells.forEach((k,i)=>{ const h=hr.sizes[i]; y-=h; cells.push({type:k.type,hinge:k.hinge,shelves:k.type==='drawer'?0:k.shelves,shelfAt:k.type==='drawer'?null:k.shelfAt,h,y0:y,i}); y-=T; });
    cols.push({x0:x,w:cw,cells}); x+=cw+T;
  }
  out.cols=cols; out.zf=over?Z/2+gap+T:Z/2-e;
  if(!over&&Z-2*T-e<20)return {...out,error:'Too shallow for inset doors - make it deeper'};
  let minLeaf=Infinity, minW=Infinity;
  const fingers=L=>{ const n=boxFingerCount(L,T,f); minW=Math.min(minW,(L-2*T)/n); };
  [X,Y,Z].forEach(fingers);
  for(const [c,col] of cols.entries())for(const k of col.cells){
    const tag='Column '+(c+1)+', section '+(k.i+1);
    if(k.h<3*T+10)return {...out,error:tag+' is too low'};
    if(k.shelves&&k.h-k.shelves*T<(k.shelves+1)*10)return {...out,error:tag+' has too many shelves for its height'};
    if(boxShelfCustom(k.shelves,k.shelfAt)){ const why=boxShelfProblem(k.h,boxShelfYs(k.h,k.shelves,k.shelfAt,T),T); if(why)return {...out,error:tag+': '+why}; }
    if(k.type==='door'){ const leaf=k.hinge==='D'?(col.w-2*gapH-gap)/2:col.w-gapH-gap;
      if(leaf<3*T+10)return {...out,error:tag+' is too narrow for '+(k.hinge==='D'?'a double door':'a door')};
      minLeaf=Math.min(minLeaf,leaf); }
    if(k.type==='drawer'){ if(out.dd<4*T+10)return {...out,error:'Too shallow for drawers'};
      [col.w-2*out.dg,k.h-out.dg,out.dd].forEach(fingers); }
  }
  out.doorAngle=over?100:isFinite(minLeaf)?Math.max(30,Math.min(110,boxLidClearAngle(
    [[gapH,out.zf-T],[gapH+minLeaf,out.zf-T],[gapH+minLeaf,out.zf],[gapH,out.zf]],
    [[[-T,out.zf-T-40],[0,out.zf-T-40],[0,Z/2],[-T,Z/2]]],[gapH+T/2,out.zf-T/2])-2)):95;
  if(minW-(+s.fit||0)<=0.2)return {...out,error:'Those fingers are too narrow for that fit'};
  return out;
}
function boxCabinetPanels(pl,fit){
  const {X,Y,Z,T,cols,gap,gapH,pin,zf,over,dd,dg}=pl, C=cols.length, f=+boxSpec.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  /* ScS: NO BACK leaves the back panel out (the edges it met go plain, the panels inside reach the back), and
     PEGS make the shelves loose, resting on pegs in rows of holes in the walls either side, every 32 mm */
  const nb=boxSpec.cabNoBack===true, pegs=boxSpec.cabPegs===true, pd=Math.max(2,Math.min(10,+boxSpec.pegD||5)), zb=nb?0:T;
  const car=boxCubePanels(X,Y,Z,T,f,fit,nb?['Left','Right','Top','Bottom']:['Back','Left','Right','Top','Bottom']);
  const none={holeRects:[]}, face=nm=>car.find(p=>p.face===nm)||none, out=car.slice();
  const w=T+fit, sz=Math.max(6,Math.min(60,(Z-T)*0.4)), zm=(T+Z)/2;
  const parts=[];
  for(let c=1;c<C;c++){
    const px=cols[c].x0-T;
    const p={name:'Partition '+c,W:Z,H:Y,polys:[],circles:[],holeRects:[],
      rects:[[zb,T,Z,Y-T],[zm-sz/2,0,zm+sz/2,T],[zm-sz/2,Y-T,zm+sz/2,Y]],
      frame:{A:V(px,0,-Z/2),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}};
    out.push(p); parts.push(p);
    const u=px+T/2+X/2;
    for(const nm of ['Top','Bottom'])face(nm).holeRects.push([u-w/2,zm-sz/2-fit/2,u+w/2,zm+sz/2+fit/2]);
  }
  const wallL=c=>c===0?face('Left'):parts[c-1], wallR=c=>c===C-1?face('Right'):parts[c];
  // a level panel inside a column - a divider or a shelf - tabbed into the walls either side and the back
  const level=(name,c,y,depthH,loose)=>{
    const col=cols[c], cw=col.w, tl=c===0?T:T/2, tr=c===C-1?T:T/2;
    if(loose){ const cl=boxEase(boxSpec.shelfFit,Math.max(0.5,fit+0.4),BOX_TURN);
      const p={name,W:cw+tl+tr,H:depthH,polys:[],holeRects:[],circles:[],org:col.x0-tl,rects:[[tl+cl,zb+cl,tl+cw-cl,depthH-cl]],
        frame:{A:V(col.x0-tl,y,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}};
      out.push(p); return p; }
    const zi=(T+depthH)/2, si=Math.max(6,Math.min(50,(depthH-T)*0.4)), bw=Math.max(6,Math.min(60,cw*0.4));
    const p={name,W:cw+tl+tr,H:depthH,polys:[],holeRects:[],circles:[],org:col.x0-tl,
      rects:[[tl,zb,tl+cw,depthH],[0,zi-si/2,tl,zi+si/2],[tl+cw,zi-si/2,tl+cw+tr,zi+si/2],...(nb?[]:[[tl+cw/2-bw/2,0,tl+cw/2+bw/2,T]])],
      frame:{A:V(col.x0-tl,y,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,1,0)}};
    const slot=[zi-si/2-fit/2,y-fit/2,zi+si/2+fit/2,y+T+fit/2];
    wallL(c).holeRects.push(slot); wallR(c).holeRects.push(slot);
    const u=col.x0+cw/2+X/2; face('Back').holeRects.push([u-bw/2-fit/2,y-fit/2,u+bw/2+fit/2,y+T+fit/2]);
    out.push(p); return p;
  };
  /* peg holes either side of a section, two rows front to back, every 32 mm through its height, lined up with each
     shelf so a shelf sits on the pegs where it is drawn */
  const pegHoles=(c,y0,h,ys,dH)=>{ const m=Math.max(pd+4,Math.min(40,(dH-zb)*0.2)), us=[zb+m,dH-m], rows=[];
    for(const yv of ys){ for(let yy=y0+yv-pd/2;yy>y0+pd;yy-=32)rows.push(yy); for(let yy=y0+yv-pd/2+32;yy<y0+h-pd;yy+=32)rows.push(yy); }
    const uniq=[]; for(const r of rows.sort((a,b)=>a-b))if(!uniq.some(q=>Math.abs(q-r)<pd+3))uniq.push(r);
    for(const wl of [wallL(c),wallR(c)])for(const yy of uniq)for(const u of us)wl.circles.push([u,yy,pd/2+Math.max(0.1,fit/2)]); };
  const hole=(pn,x,z)=>pn.circles.push([pn.org!=null?x-pn.org:x+X/2,z+Z/2,pin.r]);
  cols.forEach((col,c)=>{
    const n=col.cells.length, cw=col.w, x0=col.x0;
    const divs=col.cells.slice(0,-1).map((k,i)=>level('Divider '+(c+1)+'.'+(i+1),c,k.y0-T,Z));
    col.cells.forEach((k,i)=>{
      const key=(c+1)+'.'+(i+1), y0=k.y0, h=k.h, last=i===n-1;
      const floor=last?face('Bottom'):divs[i], ceil=i===0?face('Top'):divs[i-1];
      // what an overlay front covers: the opening, the carcass edge, half of a shared partition or divider
      const oL=x0-(c===0?T:T/2)+gap/2, oR=x0+cw+(c===C-1?T:T/2)-gap/2;
      const oB=y0-(last?T:T/2)+gap/2, oT=y0+h+(i===0?T:T/2)-gap/2;
      if(k.shelves){ const m=k.shelves, ys=boxShelfYs(h,m,k.shelfAt,T);
        const dH=(k.type==='door'&&!over)?zf-T-Math.max(1,0.25*T+0.5)+Z/2:Z;
        for(let j=1;j<=m;j++)level('Shelf '+key+'.'+j,c,y0+ys[j-1],dH,pegs);
        if(pegs)pegHoles(c,y0,h,ys,dH); }
      if(k.type==='door'){
        const leaves=[];
        if(over){
          if(k.hinge==='D'){ const mid=(oL+oR)/2; leaves.push({side:'L',a:oL,b:mid-gap/2},{side:'R',a:mid+gap/2,b:oR}); }
          else leaves.push({side:k.hinge==='R'?'R':'L',a:oL,b:oR});
        }else if(k.hinge==='D'){ const lw=(cw-2*gapH-gap)/2; leaves.push({side:'L',a:x0+gapH,b:x0+gapH+lw},{side:'R',a:x0+cw-gapH-lw,b:x0+cw-gapH}); }
        else if(k.hinge==='R')leaves.push({side:'R',a:x0+gap,b:x0+cw-gapH});
        else leaves.push({side:'L',a:x0+gapH,b:x0+cw-gap});
        const made=[];
        for(const lf of leaves){
          const dw=lf.b-lf.a, nm='Door '+key+(leaves.length>1?' '+lf.side:'');
          const rp=Math.max(4,Math.min(8,dw/8,h/8)), fu=lf.side==='L'?dw-rp-6:rp+6;
          const hw={kind:'door',side:lf.side,prefix:nm+' ',owner:nm};
          if(over){
            const dh=oT-oB;
            const pn={name:nm,W:dw,H:dh,polys:[],holeRects:[],rects:[[0,0,dw,dh]],circles:[],
              // about its FRONT hinge-side edge, where a hinge on the face goes: turning about the back
              // edge swung the front corner sideways into the next front, only a reveal away
              doorAxis:{x:lf.side==='L'?lf.a:lf.b,y:(oB+oT)/2,z:zf,side:lf.side,angle:pl.doorAngle},
              frame:{A:V(lf.a,oB,zf),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
            out.push(pn,...boxAddHandle(pn,[0,0,dw,dh],{...hw,cutout:[fu,dh/2,rp]},fit));
            made.push({pn,A:{x:lf.a,y:oB}});
          }else{
            const ax=lf.side==='L'?lf.a+T/2:lf.b-T/2, az=zf-T/2, dh=h-2*gap, base=T+gap, pu=lf.side==='L'?T/2:dw-T/2;
            hole(floor,ax,az); hole(ceil,ax,az);
            // right through the carcass top and bottom; half way into a divider, which may hold another door's pin
            const from=last?0:T/2, to=i===0?dh+2*base:dh+2*base-T/2;
            const pn={name:nm,W:dw,H:dh+2*base,polys:[],holeRects:[],
              rects:[[0,base,dw,base+dh],[pu-T/2,from,pu+T/2,base+1],[pu-T/2,base+dh-1,pu+T/2,to]],
              circles:[],
              doorAxis:{x:ax,y:y0+h/2,z:az,side:lf.side,angle:pl.doorAngle},
              frame:{A:V(lf.a,y0-T,zf),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
            out.push(pn,...boxAddHandle(pn,[0,base,dw,base+dh],{...hw,cutout:[fu,base+dh/2,rp]},fit));
            made.push({pn,A:{x:lf.a,y:y0-T}});
          }
        }
        out.push(...boxDoorCatchParts({name:'Catch '+key,op:[x0,y0,x0+cw,y0+h],sides:k.hinge==='D'?'D':(k.hinge==='R'?'R':'L'),
          zBack:over?Z/2:zf-T,gap,ceil,floor,over,room:k.shelves?h-(boxShelfYs(h,k.shelves,k.shelfAt,T)[k.shelves-1]+T):null,doors:made}));
      }
      if(k.type==='drawer'){
        const dw=cw-2*dg, dh=h-dg;
        const dp=boxCubePanels(dw,dh,dd,T,f,fit,['Front','Back','Left','Right','Bottom'],
          {offset:V(x0+dg+dw/2,y0,(over?Z/2+gap:Z/2)-dd/2),prefix:'Drawer '+key+' '});
        out.push(...dp);
        if(over){
          const fw=oR-oL, fh=oT-oB, fr=Math.min(18,fh/3,fw/4);
          const face={name:'Drawer '+key+' face',W:fw,H:fh,polys:[],holeRects:[],rects:[[0,0,fw,fh]],circles:[],
            frame:{A:V(oL,oB,Z/2+gap+T),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
          out.push(face,...boxAddHandle(face,[0,0,fw,fh],{kind:'drawer',prefix:'Drawer '+key+' ',cutout:fr>=5?[fw/2,fh,fr]:null},fit));
          out.push(...boxDrawerGrip(out,face,true,{x0:x0+dg,x1:x0+dg+dw,top:y0+dh,front:dp.find(p=>p.face==='Front')},ceil));
        }else{
          const pr=Math.min(18,dh/3,dw/4,dh-2*T-2);
          out.push(...boxAddHandle(dp.find(p=>p.face==='Front'),[0,0,dw,dh],{kind:'drawer',prefix:'Drawer '+key+' ',cutout:pr>=5?[dw/2,dh,pr]:null},fit));
          out.push(...boxDrawerGrip(out,dp.find(p=>p.face==='Front'),false,{x0:x0+dg,x1:x0+dg+dw,top:y0+dh},ceil));
        }
      }
    });
  });
  return out;
}
/* Cabinet maker extras (ScS), on whatever carcass it made: a window cut in every door, leaving a frame of the width
   asked for (a sheet of acrylic glued behind makes it a glass door); a top board glued on, standing past the sides
   and front; and a plinth under it, an open frame of four jointed walls set back at the front. */
function boxCabExtras(pl,fit,pans){
  const s=boxSpec, X=pl.X, Y=pl.Y, Z=pl.Z, T=pl.T, f=+s.finger, V=(x,y,z)=>new THREE.Vector3(x,y,z);
  if(!(X>0&&Y>0&&Z>0))return pans;
  if(s.cabGlass==='window'){ const fw=Math.max(15,+s.glassW||40);
    for(const p of pans){ if(!p.doorAxis||!p.rects?.length)continue; const [x0,y0,x1,y1]=p.rects[0];
      if(x1-x0-2*fw>=10&&y1-y0-2*fw>=10)p.holeRects=(p.holeRects||[]).concat([[x0+fw,y0+fw,x1-fw,y1-fw]]); } }
  const o=Math.max(0,Math.min(100,+s.topOver||0));
  /* a turn button over a top door swings up past the top, so there the board stops level with the front */
  const oz=pans.some(p=>/Turn button/.test(p.name)&&p.frame&&p.frame.A.y+p.H>Y)?0:o;
  if(o>0)pans.push({name:'Top board',W:X+2*o,H:Z+oz,rects:[[0,0,X+2*o,Z+oz]],polys:[],holeRects:[],circles:[],
    frame:{A:V(-X/2-o,Y+T,-Z/2),ea:V(1,0,0),eh:V(0,0,1),ec:V(0,-1,0)}});
  /* a hanging rail glued across the back at the top, outside, with two keyholes: the round end goes over a screw
     head in the wall and the cabinet drops onto the slot. It holds the cabinet a sheet off the wall. */
  if(s.cabHang==='rail'){ const hr=Math.max(20,Math.min(Y/3,+s.railH||60)), hd=Math.max(5,Math.min(16,+s.screwHead||10)), sw=Math.max(2.5,Math.min(hd-2,hd*0.5));
    const rail={name:'Hanging rail',W:X,H:hr,rects:[[0,0,X,hr]],polys:[],holeRects:[],circles:[],
      frame:{A:V(-X/2,Y-hr,-Z/2),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
    const k=Math.max(hd+10,Math.min(X*0.15,120)), lo=hr*0.3, hi=Math.min(hr-sw/2-4,lo+hd+6);
    if(X>2*k+hd&&hi>lo)for(const u of [k,X-k]){ rail.circles.push([u,lo,hd/2],[u,hi,sw/2]); rail.holeRects.push([u-sw/2,lo,u+sw/2,hi]); }
    pans.push(rail); }
  if(s.cabBase==='plinth'){ const hp=Math.max(4*T,Math.min(200,+s.plinthH||60)), r=Math.min(40,Math.max(0,(Z-6*T)/4)), Zp=Z-r;
    if(Zp>6*T&&X>6*T)pans.push(...boxCubePanels(X,hp,Zp,T,f,fit,['Front','Back','Left','Right'],{offset:V(0,-hp,-r/2),prefix:'Plinth '})); }
  return pans;
}
function boxCabClean(c){
  if(!c||typeof c!=='object')return null;
  const num=(v,lo,hi)=>{ if(v==null||v==='')return null; v=+v; return isFinite(v)&&v>=lo&&v<=hi?v:null; };
  const out={w:num(c.w,20,5000)||600,h:num(c.h,20,5000)||720,d:num(c.d,20,3000)||320,front:c.front==='overlay'?'overlay':'inset',cols:[]};
  for(const col of (Array.isArray(c.cols)?c.cols:[]).slice(0,8)){
    const cells=[];
    for(const k of (Array.isArray(col&&col.cells)?col.cells:[]).slice(0,10)){
      const kk={h:num(k&&k.h,5,5000),type:['open','door','drawer'].includes(k&&k.type)?k.type:'open',
        hinge:['L','R','D'].includes(k&&k.hinge)?k.hinge:'L',shelves:Math.max(0,Math.min(6,Math.round(+(k&&k.shelves)||0)))};
      const sa=boxShelfClean(k&&k.shelfAt,kk.shelves); if(sa)kk.shelfAt=sa;   // this cell's shelf heights, with this cell
      cells.push(kk);
    }
    if(!cells.length)cells.push({h:null,type:'open',hinge:'L',shelves:0});
    out.cols.push({w:num(col&&col.w,5,5000),cells});
  }
  if(!out.cols.length)out.cols.push({w:null,cells:[{h:null,type:'open',hinge:'L',shelves:0}]});
  return out;
}
// the gap each side of a drawer, in mm: below 0 the drawer is bigger than its opening
function boxDrawerGap(s){
  const {t,k}=boxDrawerTight(s);
  return t<=1?boxDrawerLoose(s)*(1-t):-(k/2)*(t-1)/BOX_FIT_KZ;
}
function boxDrawerLists(s){
  const clean=(v,n)=>Array.isArray(v)?v.map(Number).filter(x=>isFinite(x)&&x>0).slice(0,n):[];
  let widths=clean(s.dWidths,6), heights=clean(s.dHeights,8);
  if(!widths.length)widths=[+s.w];
  if(!heights.length)heights=Array(Math.max(1,Math.min(8,Math.round(+s.drawers||1)))).fill(+s.h);
  return {widths,heights};
}
const boxDrawerLoose=s=>Math.max(0.5,(+s.fit||0)+0.3);
function boxDrawerTight(s){
  const k=kerfOf('finger'), t=Math.max(0,Math.min(k>0?1+BOX_FIT_KZ:1,+s.drawerFit||0));
  return {t,k,max:k>0?1+BOX_FIT_KZ:1,hot:t>1+1e-9};
}
// the cupboard's heights for one row of openings
const cupShelfAt=(s,r)=>Array.isArray(s.shelfRows)?s.shelfRows[r]||null:null;
const boxShelfCustom=(n,at)=>Array.isArray(at)&&at.length===n&&n>0;
/* A handle on a front. pn is the panel, body the face [u0,h0,u1,h1] in its
   own coordinates. o: {kind:'drawer'|'door', side (a door's hinge side),
   prefix (for the parts' names), owner (the door's name, for the scene),
   cutout ([u,h,r] - the finger pull as it has always been)}. Returns the
   parts it adds. */
function boxAddHandle(pn,body,o,fit){
  const s=boxSpec, kind=boxHandleKind(s), T=+s.t, fr=pn.frame, parts=[];
  const bw=body[2]-body[0], bh=body[3]-body[1], size=+s.handleSize>0?+s.handleSize:null;
  const door=o.kind==='door', alongU=!door;           // a drawer's handle runs across, a door's runs up
  const long=alongU?bw:bh;
  if(kind==='none')return parts;
  if(kind==='cutout'){
    if(o.cutout){ const [cu,ch,r0]=o.cutout, r=size?Math.min(size/2,door?Math.min(bw,bh)/3:Math.min(bh/2.2,bw/3)):r0;
      if(r>=(door?3:5))pn.circles.push([cu,ch,r]); }
    return parts;
  }
  const hc=body[1]+bh/2;
  const edgeU=m=>o.side==='L'?body[2]-m:body[0]+m;    // a door's handle, in from its opening edge
  if(kind==='slot'){
    const wid=Math.max(8,Math.min(16,(alongU?bh:bw)*0.3));
    const len=Math.max(wid+4,Math.min(size||Math.max(30,Math.min(90,long*0.35)),long-12));
    const cu=door?edgeU(wid/2+8):body[0]+bw/2;
    pn.holePolys=(pn.holePolys||[]).concat([boxStadium(cu,hc,len,wid,alongU)]);
    return parts;
  }
  if(!fr)return parts;
  const V=(x,y,z)=>new THREE.Vector3(x,y,z), at=(u,h,d)=>fr.A.clone().addScaledVector(fr.ea,u).addScaledVector(fr.eh,h).addScaledVector(fr.ec,d);
  const out=fr.ec.clone().negate();
  const peg=(T+(+fit||0))/2;
  if(kind==='knob'){
    /* ScS: the neck keeps 2 mm of wood outside the corners of its square hole, and the cap is a little wider */
    const nk=2*peg*Math.SQRT2+4, room=Math.min(bw,bh)-6;
    const D=Math.max(12,Math.min(size||Math.max(16,Math.min(30,Math.min(bw,bh)*0.35)),room),Math.min(nk+3,room));
    const d=Math.min(D,Math.max(nk,D*0.55)), cu=door?edgeU(D/2+8):body[0]+bw/2;
    pn.holeRects.push([cu-peg,hc-peg,cu+peg,hc+peg]);
    const sq=c=>[[c-peg,c-peg,c+peg,c+peg]];
    const disc=(nm,dd,depth)=>({name:o.prefix+nm,W:dd,H:dd,rects:[],polys:[boxCirclePoly(dd/2,dd/2,dd/2)],holeRects:sq(dd/2),circles:[],
      handleOf:o.owner,frame:{A:at(cu-dd/2,hc-dd/2,-depth),ea:fr.ea.clone(),eh:fr.eh.clone(),ec:fr.ec.clone()}});
    parts.push(disc('knob',D,2*T),disc('knob neck',d,T));
    parts.push({name:o.prefix+'knob peg',W:3*T,H:T,rects:[[0,0,3*T,T]],polys:[],holeRects:[],circles:[],handleOf:o.owner,
      frame:{A:at(cu-T/2,hc-T/2,T),ea:out,eh:fr.eh.clone(),ec:fr.ea.clone()}});
    return parts;
  }
  if(kind==='bar'){
    const Lb=Math.max(30,Math.min(size||Math.max(40,Math.min(128,long*0.45)),long-10));
    const P=Math.max(16,Math.min(26,Lb*0.3)), lw=Math.max(6,2*T), gt=Math.max(8,2.5*T), f2=(+fit||0)/2;
    const cu=door?edgeU(T/2+14):body[0]+bw/2;
    if(alongU){
      pn.holeRects.push([cu-Lb/2-f2,hc-T/2-f2,cu-Lb/2+lw+f2,hc+T/2+f2],[cu+Lb/2-lw-f2,hc-T/2-f2,cu+Lb/2+f2,hc+T/2+f2]);
    }else{
      pn.holeRects.push([cu-T/2-f2,hc-Lb/2-f2,cu+T/2+f2,hc-Lb/2+lw+f2],[cu-T/2-f2,hc+Lb/2-lw-f2,cu+T/2+f2,hc+Lb/2+f2]);
    }
    // the pull itself, standing out from the front: two legs whose ends go through, and the grip across them
    const H=T+P, r=Math.min(gt*0.6,lw);
    const outline=[[0,0],[lw,0],[lw,H-gt],[Lb-lw,H-gt],[Lb-lw,0],[Lb,0],[Lb,H-r]];
    for(let i=1;i<=6;i++){ const a=Math.PI/2*i/6; outline.push([Lb-r+r*Math.cos(a),H-r+r*Math.sin(a)]); }
    for(let i=0;i<=6;i++){ const a=Math.PI/2+Math.PI/2*i/6; outline.push([r+r*Math.cos(a),H-r+r*Math.sin(a)]); }
    const along=alongU?fr.ea.clone():fr.eh.clone(), cross=alongU?fr.eh.clone():fr.ea.clone();
    const o0=alongU?at(cu-Lb/2,hc-T/2,T):at(cu-T/2,hc-Lb/2,T);
    parts.push({name:o.prefix+'handle',W:Lb,H,rects:[],polys:[outline],holeRects:[],circles:[],handleOf:o.owner,
      frame:{A:o0,ea:along,eh:out,ec:cross}});
    return parts;
  }
  return parts;
}
const boxHandleKind=s=>BOX_HANDLES.some(h=>h[0]===s.handle)?s.handle:'cutout';
const BOX_HANDLES=[
  ['cutout','Cut-out','A finger pull cut into the front: a half-round notch on a drawer, a round hole on a door'],
  ['slot','Slot','A long rounded finger slot through the front'],
  ['knob','Knob','A round knob made of three small parts - a cap, a neck and a square peg - glued through a square hole'],
  ['bar','Bar','A bridge-shaped pull standing out from the front, its legs tabbed through two slots'],
  ['none','None','A plain front - for bought handles, or none']];
/* ---- shelf heights -------------------------------------------------------
   Shelves are spaced evenly until their heights are set. A set height is
   how far the underside of that shelf is above the floor of its section,
   in mm, listed from the bottom shelf up - the clear space under it. They
   are set by dragging a shelf in the front view or typing it in, and Even
   puts them back. Changing how many shelves there are, or splitting and
   merging a section, starts them even again. */
function boxShelfYs(h,n,at,T){
  if(!(n>0))return [];
  if(Array.isArray(at)&&at.length===n&&at.every(v=>isFinite(+v)))return at.map(Number);
  const sp=(h-n*T)/(n+1), out=[];
  for(let j=1;j<=n;j++)out.push(j*sp+(j-1)*T);
  return out;
}
/* The catch block behind a door (or a pair of leaves). op: the opening
   [x0,y0,x1,y1] in world x and y; sides: 'L' (hinged left, opens at the
   right), 'R', or 'D' for a double door meeting in the middle; zBack: where
   the back of the door is; gap: its clearance; room: the height free above
   the top shelf. doors: [{pn, A:{x,y}}] - each leaf, with where its panel's
   corner sits, to put its magnet hole in. */
function boxDoorCatchParts(o){
  const s=boxSpec, kind=boxDoorCatch(s); if(kind==='none')return [];
  const T=+s.t, V=(x,y,z)=>new THREE.Vector3(x,y,z), m=boxMagD(s), hole=m/2+0.05;
  const [x0,y0,x1,y1]=o.op, double=o.sides==='D';
  if(kind==='turn')return boxTurnButton(o,T,V);
  if(kind==='grip')return boxDoorGrip(o,T,V);
  let bh=Math.max(14,m+8); if(o.room!=null)bh=Math.min(bh,o.room-1);
  if(bh<10)return [];
  const bw=double?Math.max(24,2*(m+8)):Math.max(14,m+8);
  const bx0=double?(x0+x1)/2-bw/2:o.sides==='L'?x1-bw:x0;
  const by0=y1-bh;
  const blk={name:o.name,W:bw,H:bh,rects:[[0,0,bw,bh]],polys:[],holeRects:[],circles:[],
    frame:{A:V(bx0,by0,o.zBack),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
  if(kind==='magnet'){
    const cy=by0+bh/2;
    // each magnet well behind its door's edge, clear of the gap
    const cxs=double?[(x0+x1)/2-o.gap/2-m/2-2.5,(x0+x1)/2+o.gap/2+m/2+2.5]
      :[o.sides==='L'?x1-o.gap-Math.max(m/2+2.5,(bw-o.gap)/2):x0+o.gap+Math.max(m/2+2.5,(bw-o.gap)/2)];
    cxs.forEach((cx,i)=>{
      blk.circles.push([cx-bx0,cy-by0,hole]);
      const d=o.doors[double?i:0]; if(d)d.pn.circles.push([cx-d.A.x,cy-d.A.y,hole]);
    });
  }
  return [blk];
}
const boxDoorCatch=s=>BOX_DOOR_CATCHES.some(h=>h[0]===s.doorCatch)?s.doorCatch:'none';
const BOX_DOOR_CATCHES=[
  ['none','None','Nothing behind the doors'],
  ['stop','Stop','A small block behind each door’s opening edge, so it closes flush and cannot swing in'],
  ['magnet','Magnet','The stop block, with a hole through it and through the door for a round magnet in each'],
  ['turn','Button','A wooden turn button on a square pin sticking out of the edge above each door: turned down it holds the door shut, turned up the door opens - doors set into the opening only'],
  ['grip','Catch','A tab at the top and bottom of each door’s opening edge, pressed into a notch in the panels above and below a hair narrower than it, so the door stays shut - the box lid’s catch, on a door. A door laid over the front gets a tongue off its back instead, into a notch in the panel edge']];
/* DRAWER FIT. How closely a drawer fills its compartment, set by one slider
   (boxSpec.drawerFit). 0 is the clearance drawers have always had; 1 leaves
   no gap at all, the drawer exactly the size of its opening; past 1 is the
   kerf zone, where the drawer grows by up to half a kerf a side more than
   its opening. Every part is already kerf-compensated when it is made, so
   that last stretch is an interference fit: very tight, and the panel says
   so. The clearance behind a drawer is not part of it, so an inset front
   still sits flush. With no kerf set there is no kerf zone to go into. */
const BOX_FIT_KZ=0.5;
/* THE GRIP CATCH ON A DRAWER. A drawer runs straight in and out, so a catch
   only has to meet the panel above it square: two tabs up off the top edge
   of its front - either side of the finger pull - into notches cut back
   from that panel's front edge, flared at the mouth and GRIP narrower than
   the tab where it comes to rest. An overlay front stands out in front of
   the carcass, so it has a tongue off its back instead, held by a tab
   through a slot in it, as an overlay door's is - kept above the drawer box,
   and below the panel's top face, so it rubs neither. front: the drawer's
   front (or its overlay face); box: {x0,x1,top} of the drawer box; plate:
   the panel above it, or null to look for it in list. */
function boxDrawerGrip(list,front,over,box,plate){
  if(boxSpec.drawerCatch!=='grip'||!front||!front.frame)return [];
  const T=+boxSpec.t, V=(x,y,z)=>new THREE.Vector3(x,y,z), gi=Math.max(0,+boxSpec.catchGrip||0), L=Math.max(2*T,6), lead=Math.max(0.4,gi+0.3);
  const f=front.frame, fz0=Math.min(f.A.z,f.A.z+f.ec.z*T), fz1=Math.max(f.A.z,f.A.z+f.ec.z*T);
  const yRange=p=>{ const a=p.frame.A.y, b=a+p.frame.ec.y*T; return [Math.min(a,b),Math.max(a,b)]; };
  if(!plate){ let best=null;
    for(const p of list){ const g=p.frame; if(!g||Math.abs(g.eh.z)<0.99||Math.abs(g.ec.y)<0.99)continue;
      const [yl]=yRange(p), x0=g.A.x, x1=g.A.x+p.W*g.ea.x;
      if(yl<box.top-0.01||yl>box.top+2*T+5||Math.min(x0,x1)>box.x0||Math.max(x0,x1)<box.x1)continue;
      if(!best||yl<yRange(best)[0])best=p; }
    plate=best; }
  if(!plate)return [];
  const g=plate.frame, zE=g.A.z+plate.H*g.eh.z, [pyL,pyH]=yRange(plate);
  const toP=(x,z)=>{ const q=V(x,g.A.y,z).sub(g.A); return [q.dot(g.ea),q.dot(g.eh)]; };
  const toF=(x,y)=>{ const q=V(x,y,f.A.z).sub(f.A); return [q.dot(f.ea),q.dot(f.eh)]; };
  const w=box.x1-box.x0, inset=Math.max(T+L/2+lead+2,0.2*w);
  if(w<2*inset+L+4)return [];
  const parts=[], ga=(T-gi)/2;
  [box.x0+inset,box.x1-inset].forEach((xw,i)=>{
    const [cu,ch]=toP(xw,zE-4);
    if((plate.circles||[]).some(c=>Math.hypot(c[0]-cu,c[1]-ch)<c[2]+L/2+lead+1.5))return;
    // a tab up off a drawer's front, into the panel above to within half a millimetre of its top
    const tabOn=fr=>{
      const q=fr.frame, z0=Math.min(q.A.z,q.A.z+q.ec.z*T), z1=Math.max(q.A.z,q.A.z+q.ec.z*T);
      const zl=Math.min(z1,zE-0.8), zb=z0-0.3; if(zl-z0<1)return false;      // too little of it behind the edge to grip
      const tF=(x,y)=>{ const d=V(x,y,q.A.z).sub(q.A); return [d.dot(q.ea),d.dot(q.eh)]; };
      const a=tF(xw-L/2,box.top-1), b=tF(xw+L/2,pyH-0.5);
      fr.rects.push([Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]);
      const a0=xw-L/2+gi/2, b0=xw+L/2-gi/2;
      (plate.holePolys=plate.holePolys||[]).push([[xw-L/2-lead,zE+1],[xw+L/2+lead,zE+1],[xw+L/2+lead,zE],[b0,zl],[b0,zb],[a0,zb],[a0,zl],[xw-L/2-lead,zE]].map(([x,z])=>toP(x,z)));
      return true;
    };
    if(!over)tabOn(front);
    else{
      const reach=8, zIn=zE-reach, yL=pyL-Math.max(0,Math.min(8,pyL-box.top-0.5)), yH=pyH-0.5, H=yH-yL;
      // the tab through the front stays inside this front - a divider's other half is the next front's
      const fy0=Math.min(f.A.y,f.A.y+front.H*f.eh.y), fy1=Math.max(f.A.y,f.A.y+front.H*f.eh.y);
      const lo=Math.max(yL+0.5,fy0+0.5), hi=Math.min(yH-0.5,fy1-0.5);
      // no room for a tongue's tab in this front (the lower half of a shared divider): a tab off the drawer box's own front instead
      if(hi-lo<1.5){ if(box.front)tabOn(box.front); return; }
      const ht=Math.min(6,hi-lo), yc=(lo+hi)/2;
      parts.push({name:front.name.replace(/ face$/,'')+' catch '+(i+1),W:fz1-zIn,H,polys:[],holeRects:[],circles:[],
        rects:[[0,0,fz0-zIn,H],[fz0-zIn-0.5,yc-ht/2-yL,fz1-zIn,yc+ht/2-yL]],
        frame:{A:V(xw-T/2,yL,zIn),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}});
      const [u,h]=toF(xw,yc);
      front.holeRects.push([u-(T+0.1)/2,h-ht/2-0.05,u+(T+0.1)/2,h+ht/2+0.05]);
      (plate.holePolys=plate.holePolys||[]).push([[xw-T/2-lead,zE+1],[xw+T/2+lead,zE+1],[xw+T/2+lead,zE],[xw+ga,zE-0.8],[xw+ga,zIn-0.3],[xw-ga,zIn-0.3],[xw-ga,zE-0.8],[xw-T/2-lead,zE]].map(([x,z])=>toP(x,z)));
    }
  });
  return parts;
}
const boxCirclePoly=(cu,ch,r,n)=>{ const out=[]; n=n||48; const R=r/Math.cos(Math.PI/n);
  for(let i=0;i<n;i++){ const a=2*Math.PI*i/n; out.push([cu+R*Math.cos(a),ch+R*Math.sin(a)]); } return out; };
const boxStadium=(cu,ch,len,wid,alongU)=>{ const r=wid/2, half=Math.max(0,len/2-r), out=[], N=12;
  for(let i=0;i<=N;i++){ const a=-Math.PI/2+Math.PI*i/N; out.push([half+r*Math.cos(a),r*Math.sin(a)]); }
  for(let i=0;i<=N;i++){ const a=Math.PI/2+Math.PI*i/N; out.push([-half+r*Math.cos(a),r*Math.sin(a)]); }
  return out.map(([a,b])=>alongU?[cu+a,ch+b]:[cu+b,ch+a]); };
function boxDoorGrip(o,T,V){
  if(!o.ceil||!o.floor)return [];
  if(o.over)return boxDoorGripOver(o,T,V);
  const gi=Math.max(0,+boxSpec.catchGrip||0), L=Math.max(2*T,6), lead=Math.max(0.4,gi+0.3);
  const zB=o.zBack, zF=zB+T;
  for(const d of o.doors||[]){
    const pn=d.pn; if(!pn||!pn.doorAxis||pn.rects.length<3)continue;
    const left=pn.doorAxis.side==='L', uo=left?pn.W:0, uc=uo+(left?-1:1)*(L/2+lead+1.5), xw=d.A.x+uc;
    const notch=plate=>{
      const f=plate.frame, zE=f.A.z+plate.H*f.eh.z;
      const toP=(x,z)=>{ const q=V(x,f.A.y,z).sub(f.A); return [q.dot(f.ea),q.dot(f.eh)]; };
      const zl=Math.min(zF,zE-0.8), zb=zB-0.3, a0=xw-L/2+gi/2, b0=xw+L/2-gi/2;
      const [cu,ch]=toP(xw,(zl+zb)/2);
      if((plate.circles||[]).some(c=>Math.hypot(c[0]-cu,c[1]-ch)<c[2]+L/2+lead+1.5))return null;
      return [[xw-L/2-lead,zE+1],[xw+L/2+lead,zE+1],[xw+L/2+lead,zE],[b0,zl],[b0,zb],[a0,zb],[a0,zl],[xw-L/2-lead,zE]].map(([x,z])=>toP(x,z));
    };
    const nf=notch(o.floor), nc=notch(o.ceil); if(!nf||!nc)continue;
    (o.floor.holePolys=o.floor.holePolys||[]).push(nf); (o.ceil.holePolys=o.ceil.holePolys||[]).push(nc);
    const pb=pn.rects[1], pt=pn.rects[2];
    pn.rects.push([uc-L/2,pt[1],uc+L/2,pt[3]],[uc-L/2,pb[1],uc+L/2,pb[3]]);
  }
  return [];
}
/* THE TURN BUTTON. A door set into its opening has nothing in front of it
   but the thin front edges of the carcass, too thin to take a pin - so the
   panel over the door grows one: a square tab, as thick as the stock and as
   wide, straight out of its front edge. The button turns on it - a round
   hole just big enough for the square's corners - and a small washer glued
   on the end keeps it there. It hangs down over the door's front near its
   opening edge (over both leaves of a pair); turned up, the door is free.
   It sits in front of whichever is further forward, the door or the edge,
   so it never rubs either. A door laid over the front of the carcass has
   no edge to take the pin, so it gets no button. */
function boxTurnButton(o,T,V){
  const [x0,y0,x1,y1]=o.op, double=o.sides==='D', ceil=o.ceil;
  if(o.over||!ceil||!ceil.frame)return [];
  const fit=Math.max(0,+boxSpec.fit||0), f=ceil.frame;
  const zF=o.zBack+T, zEdge=f.A.z+ceil.H*f.eh.z, zB=Math.max(zF,zEdge)+0.5;
  let R=Math.max(5,0.9*T+3); if(double)R=Math.max(R,o.gap/2+4);
  const xt=double?(x0+x1)/2:o.sides==='L'?x1-o.gap-R-1:x0+o.gap+R+1;
  const yc=y1+T/2, La=T/2+o.gap+10, rh=T*Math.SQRT1_2+fit/2+0.15;
  const zR=zB+T+0.3, zEnd=zR+T+0.2;
  // the pin: out of the panel above, square, through the button and the washer
  const toPanel=(x,z)=>{ const d=V(x,yc,z).sub(f.A); return [d.dot(f.ea),d.dot(f.eh)]; };
  const c1=toPanel(xt-T/2,zEdge-1), c2=toPanel(xt+T/2,zEnd);
  ceil.rects.push([Math.min(c1[0],c2[0]),Math.min(c1[1],c2[1]),Math.max(c1[0],c2[0]),Math.max(c1[1],c2[1])]);
  const btn={name:o.name.replace('Catch','Turn button'),W:2*R,H:La+R,rects:[],holeRects:[],
    polys:[boxStadium(R,(La+R)/2,La+R,2*R,false)],circles:[[R,La,rh]],
    frame:{A:V(xt-R,yc-La,zB+T),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
  const w=Math.max(T+6,2*R-2), q=T/2+0.05;
  const washer={name:o.name.replace('Catch','Turn washer'),W:w,H:w,rects:[[0,0,w,w]],polys:[],circles:[],
    holeRects:[[w/2-q,w/2-q,w/2+q,w/2+q]],
    frame:{A:V(xt-w/2,yc-w/2,zR+T),ea:V(1,0,0),eh:V(0,1,0),ec:V(0,0,-1)}};
  return [btn,washer];
}
/* THE GRIP CATCH on a door laid over the front. Such a door has no pins,
   and the carcass edges are behind it, so it cannot grow a tab into them:
   instead a TONGUE stands square off its back near the opening edge, held by
   a tab through a slot in the door, and slides straight back into a notch
   in the front edge of the panel above (and one below) as the door shuts -
   the notch flared at the mouth, and GRIP narrower than the board where the
   tongue comes to rest. It is flush with the carcass's outer top and bottom,
   and where two doors share a divider their tongues have half of it each,
   as pins do. The tongues ride with the door. */
function boxDoorGripOver(o,T,V){
  const gi=Math.max(0,+boxSpec.catchGrip||0), lead=Math.max(0.4,gi+0.3), parts=[], [x0,,x1]=o.op, reach=8;
  for(const d of o.doors||[]){
    const pn=d.pn; if(!pn||!pn.doorAxis)continue;
    const zf=pn.frame.A.z, zDB=zf-T, left=pn.doorAxis.side==='L';
    const xe=left?d.A.x+pn.W:d.A.x, xt=left?Math.min(xe,x1)-T/2-4:Math.max(xe,x0)+T/2+4;
    const plan=(plate,top)=>{
      const f=plate.frame, zE=f.A.z+plate.H*f.eh.z, zIn=zE-reach;
      const ya=f.A.y, yb=f.A.y+f.ec.y*T, pyL=Math.min(ya,yb), pyH=Math.max(ya,yb), pyM=(pyL+pyH)/2;
      const shared=!/^(Top|Bottom)$/.test(plate.name);
      const yL=top?pyL-reach:(shared?pyM:pyL), yH=top?(shared?pyM:pyH):pyH+reach, yc=(yL+yH)/2;
      const toP=(x,z)=>{ const q=V(x,f.A.y,z).sub(f.A); return [q.dot(f.ea),q.dot(f.eh)]; };
      const [cu,ch]=toP(xt,(zE+zIn)/2);
      if((plate.circles||[]).some(c=>Math.hypot(c[0]-cu,c[1]-ch)<c[2]+T/2+lead+1.5))return null;
      const g=(T-gi)/2;
      const notch=[[xt-T/2-lead,zE+1],[xt+T/2+lead,zE+1],[xt+T/2+lead,zE],[xt+g,zE-0.8],[xt+g,zIn-0.3],[xt-g,zIn-0.3],[xt-g,zE-0.8],[xt-T/2-lead,zE]].map(([x,z])=>toP(x,z));
      const tongue={name:pn.name.replace('Door','Catch')+(top?' top':' bottom'),W:zf-zIn,H:yH-yL,polys:[],holeRects:[],circles:[],
        rects:[[0,0,zDB-zIn,yH-yL],[zDB-zIn-0.5,yc-3-yL,zf-zIn,yc+3-yL]],handleOf:pn.name,
        frame:{A:V(xt-T/2,yL,zIn),ea:V(0,0,1),eh:V(0,1,0),ec:V(1,0,0)}};
      return {plate,notch,tongue,yc};
    };
    const a=plan(o.ceil,true), b=plan(o.floor,false); if(!a||!b)continue;
    for(const q of [a,b]){
      (q.plate.holePolys=q.plate.holePolys||[]).push(q.notch); parts.push(q.tongue);
      const u=xt-d.A.x, h=q.yc-d.A.y;
      pn.holeRects.push([u-(T+0.1)/2,h-3.05,u+(T+0.1)/2,h+3.05]);
    }
  }
  return parts;
}
const boxShelfClean=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>isFinite(+x))?v.map(x=>Math.round(+x*10)/10):null;
// what is wrong with a set of shelf heights, or null
function boxShelfProblem(h,ys,T){
  let prev=0;
  for(let j=0;j<ys.length;j++){
    if(ys[j]-prev<10-1e-6)return 'shelf '+(j+1)+' is less than 10mm above '+(j?'the shelf below it':'the bottom');
    prev=ys[j]+T;
  }
  if(ys.length&&h-prev<10-1e-6)return 'the top shelf is less than 10mm below the top';
  return null;
}
const BOX_START = JSON.stringify(boxSpec);
return { defaults: () => JSON.parse(BOX_START), plan: (e) => { boxSpec = e; return boxPlan(); }, panels: boxPanels, rings: boxPanelRings, bookLatches: BOX_BOOK_LATCHES, bendPatterns: BEND_PATTERNS,
  handles: BOX_HANDLES, doorCatches: BOX_DOOR_CATCHES, cabDefault: () => JSON.parse(JSON.stringify(CAB_DEFAULT)),
  shelfYs: boxShelfYs, shelfClean: boxShelfClean, drawerLists: boxDrawerLists };
})();

/* ---------- Box maker app ---------- */
/* One section for Box, Slope and Poly; Book is a lid choice on Box (a cover strip that bends at the spine, four walls
   only, so it is not offered on Poly). Poly leaves out the hinged doors on its walls. Everything is drawn without
   kerf: Export adds it. */
const DZ_BOX_KEY = 'scs_box';
const DZ_BOX_LIDS = {
  box: [['closed', 'Closed', 'A closed box: the top is jointed on like the other five'], ['open', 'Open', 'No lid, an open tray'],
    ['hinged', 'Hinged', 'A lid that swings open on square pins turning in round holes in the sides, no hardware'],
    ['knuckle', 'Knuckle', 'Two hinges of three interlocking leaves behind the back wall, turning on a rod through them: a 3 mm dowel or filament, set under Rod'],
    ['flex', 'Living hinge', 'The back, a flex-cut bend and the lid cut as one strip. The bend curves over the back top edge, so the lid opens with no pins or hardware'],
    ['lift', 'Lift-off', 'A plate on the walls with a rim underneath that drops inside; the height includes the lid'],
    ['slide', 'Sliding', 'A lid that slides out through the front, in a slot in each side under a rail'],
    ['book', 'Book', 'A book box: back cover, spine and front cover cut as one strip that bends at the spine with a flex cut']],
  slope: [['closed', 'Open', 'Open at the top, like a card holder or a tray'], ['hinged', 'Hinged', 'A lid hinged along the slope on square pins'],
    ['slide', 'Sliding', 'A lid that slides down the slope and out through the front']],
  poly: [['closed', 'Closed', 'A top slotted through the walls'], ['open', 'Open', 'No top'], ['lift', 'Lift-off', 'A top with a rim that drops inside']],
  round: [['closed', 'Closed', 'A top with notches the wall tabs drop into, like the base'], ['open', 'Open', 'No top, an open tray'], ['lift', 'Lift-off', 'A lid on the top edge of the wall, with a rim underneath that drops inside']] };
/* Starting points for the step-by-step window. Sizes are mm; inside: true means they are the space inside. */
const DZ_BOX_PRESETS = [
  { id: 'default', name: 'Default', note: 'A plain closed box', s: {} },
  { id: 'card', name: 'Business card box', note: 'Holds about 100 cards on edge', s: { w: 92, h: 42, d: 58, inside: true, lid: 'lift' } },
  { id: 'deck', name: 'Playing card box', note: 'One deck lying flat, sliding lid', s: { w: 67, h: 23, d: 92, inside: true, lid: 'slide' } },
  { id: 'tea', name: 'Tea box', note: '4 by 2 compartments for tea bags', s: { w: 290, h: 80, d: 150, inside: true, lid: 'hinged', cols: 4, rows: 2 } },
  { id: 'trinket', name: 'Trinket box', note: 'Hinged, 3 by 2 compartments', s: { w: 150, h: 60, d: 100, lid: 'hinged', cols: 3, rows: 2 } },
  { id: 'jewel', name: 'Jewellery box', note: 'With a lift-out tray', s: { w: 200, h: 110, d: 140, lid: 'lift', cols: 2, rows: 1, tray: true, trayH: 35 } },
  { id: 'pencil', name: 'Pencil box', note: 'Long, with a sliding lid', s: { w: 210, h: 40, d: 70, lid: 'slide' } },
  { id: 'watch', name: 'Watch box', note: '4 compartments in a row', s: { w: 300, h: 80, d: 120, lid: 'hinged', cols: 4, rows: 1 } },
  { id: 'dice', name: 'Dice box', note: 'Small cube, lift-off lid', s: { w: 50, h: 50, d: 50, inside: true, lid: 'lift' } },
  { id: 'coaster', name: 'Coaster holder', note: 'Open top, for 100 mm coasters', s: { w: 106, h: 50, d: 106, inside: true, lid: 'open' } },
  { id: 'crate', name: 'Storage crate', note: 'Open top', s: { w: 300, h: 150, d: 200, lid: 'open' } },
  { id: 'gift', name: 'Gift box', note: 'Lift-off lid with a key handle', s: { w: 160, h: 100, d: 160, lid: 'lift', liftKey: true } },
  { id: 'recipe', name: 'Recipe card holder', note: 'Sloped, for 6 by 4 inch cards', s: { kind: 'slope', w: 160, h: 120, hf: 60, d: 120, inside: true, lid: 'closed' } },
  { id: 'tray', name: 'Display tray', note: 'Sloped and low', s: { kind: 'slope', w: 200, h: 60, hf: 30, d: 150, lid: 'closed' } },
  { id: 'rounded', name: 'Rounded box', note: 'Bent wall, lift-off lid', s: { kind: 'round', w: 160, h: 80, d: 110, radius: 25, lid: 'lift' } },
  { id: 'hex', name: 'Hexagon box', note: 'Six sides, lift-off top', s: { kind: 'poly', sides: 6, w: 120, h: 60, lid: 'lift' } },
  { id: 'oct', name: 'Octagon tray', note: 'Eight sides, open', s: { kind: 'poly', sides: 8, w: 180, h: 40, lid: 'open' } },
  { id: 'book', name: 'Book box', note: 'A book with a flex spine', s: { lid: 'book', w: 150, h: 210, d: 45, bkSized: true } }];
/* a template over the defaults: the material (thickness, fingers, fit) stays as it was, as that is the stock in hand */
function dzBoxPreset(s, id, keepMat = true) { const P = DZ_BOX_PRESETS.find(x => x.id === id) || DZ_BOX_PRESETS[0], mat = keepMat ? { t: s.t, finger: s.finger, fit: s.fit } : {}, view = s.view;
  Object.keys(s).forEach(k => delete s[k]); Object.assign(s, DZ_BOX.defaults(), { kind: 'box' }, P.s, ...(keepMat ? [Object.fromEntries(Object.entries(mat).filter(([, v]) => v != null))] : []), { preset: P.id }, view ? { view } : {}); }
const dzBoxPresetSize = (P) => { const q = Object.assign(DZ_BOX.defaults(), P.s); return `${r2(q.w)} × ${r2(q.h)} × ${r2(q.kind === 'poly' ? q.w : q.d)}${q.inside ? ' inside' : ''}`; };
function dzBoxSpec() { let s = {}; try { s = JSON.parse(localStorage.getItem(DZ_BOX_KEY) || '{}'); } catch {}
  return Object.assign(DZ_BOX.defaults(), { kind: 'box' }, s); }
const dzBoxSave = (s) => localStorage.setItem(DZ_BOX_KEY, JSON.stringify(s));
/* The spec the engine reads: the section tab and the lid choice folded into FORMAthing's own fields. */
function dzBoxEngineSpec(s) { const e = { ...s, kerf: 0 }, kind = s.kind || 'box';
  if (kind === 'box' && s.lid === 'book') e.shape = 'book';
  else { e.shape = kind; const ok = DZ_BOX_LIDS[kind].map(x => x[0]); if (!ok.includes(e.lid)) e.lid = ok[0]; }
  if (kind === 'poly' || kind === 'round') { e.top = e.lid === 'open' ? 'open' : e.lid === 'lift' ? 'lift' : 'closed'; e.polyDoors = 0; }
  if (kind === 'round') { e.src = 'rrect'; e.bedLen = 0; e.rbSeam = 'none'; }
  return e; }
/* The parts, worked out and laid flat in rows. */
function dzBoxParts(s) { const kind = s.kind || 'box', lid = dzBoxEngineSpec(s).lid, two = kind === 'box' || kind === 'poly';
  const sup = two && s.support && (lid === 'lift' || lid === 'open'), key = two && s.liftKey && lid === 'lift';
  if (!sup && !key) return dzBoxLay(dzBoxEngineSpec(s));
  const P = dzBoxLay(dzBoxEngineSpec(sup ? { ...s, lid: 'closed' } : s), (items, pl) => dzBoxExtras(s, items, pl, sup, key, lid));
  if (sup && lid === 'lift' && !P.error) P.liftE = dzBoxEngineSpec({ ...s, lid: 'lift' }); return P; }
/* What the 3D view draws: the engine's panels for the spec the parts came from (and the lift-off lid's, a sheet
   higher, on a support top), with the outlines this module changed (the holed top, the slotted lid and rim) put in
   place of the engine's, each back in its own panel's coordinates; and the key handle, which the engine knows
   nothing of. */
/* The book box in 3D: put together as Assemble puts it together when the box is sent, cover bent round its walls.
   That takes a moment, so it is worked out once for each size and kept; redo() draws it when it is ready. */
const DZ_BX_BOOK = { key: '', model: null, busy: '' };
function dzBoxBook3d(P, redo) { const key = JSON.stringify(P.e);
  if (DZ_BX_BOOK.key === key && DZ_BX_BOOK.model) return DZ_BX_BOOK.model;
  if (DZ_BX_BOOK.busy !== key) { DZ_BX_BOOK.busy = key; (async () => { let M = null;
    try { const objs = P.items.map(it => { const o = { id: dzId(), t: 'path', c: '#000000', name: it.name }; dzSetSubs(o, it.rings.map(r => ({ z: true, p: r.map(q => N(r2(q.x + it.dx), r2(q.y + it.dy))) }))); return o; });
      const asm = await dzAsmFromModel(objs, { src: [{ e: P.e }] }, {}), AM = asm && dzAsmModel({ doc: { objs, asm } });
      if (AM?.parts?.length) M = { parts: AM.parts.map(p => ({ name: p.name, rings: p.rings, t: p.t, m: p.m, bends: p.bends })) }; } catch (err) { console.warn(err); }
    if (DZ_BX_BOOK.busy !== key) return; DZ_BX_BOOK.busy = ''; DZ_BX_BOOK.key = key; DZ_BX_BOOK.model = M || { error: 'The book box could not be drawn in 3D.' }; redo?.(); })(); }
  return { error: 'Drawing the book box…' }; }
function dzBox3dModel(s, P, redo) { if (P.error) return { error: P.error }; const e = P.e;
  if (e.shape === 'book') return dzBoxBook3d(P, redo);
  const over = {}, sh = (r, d) => d ? r.map(x => x.map(q => ({ x: q.x + d.x, y: q.y + d.y }))) : r;
  for (const it of P.items) if (it.ov3) over[it.src3 || it.name] = sh(it.rings, it.shift);
  const src = [{ e }]; if (P.liftE) src.push({ e: P.liftE, only: ['Lid', 'Lid rim'], dy: P.pl.T });
  const k = P.items.find(i => i.name === 'Key handle');
  return { src, over, lid: dzBoxEngineSpec(s).lid, key: k ? { rings: k.rings, base: k.base, w: k.w, t: k.t } : null }; }
/* Support top and key handle (ScS additions on FORMAthing's parts).
   SUPPORT TOP: a tall box wants holding square at the top as well as the bottom, so the walls are the closed box's,
   jointed into a top plate too, and that plate has a hole the shape of the lift-off lid's rim, a ledge narrower all
   round. The lift-off lid (plate and rim) sits on it with the rim dropped into the hole; with an Open lid there is
   no lid, just the opening. KEY HANDLE: two slots through the lid and its rim, and a flat key whose two prongs push
   down through both, standing up as the handle. Clipper works in hundredths of a micron: 1000 to the millimetre. */
const DZ_BX_CS = 1000;
const dzBxCircle = (cx, cy, r) => Array.from({ length: 64 }, (_, i) => ({ x: cx + r * Math.cos(i / 64 * Math.PI * 2), y: cy + r * Math.sin(i / 64 * Math.PI * 2) }));
const dzBxC = (rings) => rings.map(r => r.map(q => ({ X: Math.round(q.x * DZ_BX_CS), Y: Math.round(q.y * DZ_BX_CS) })));
const dzBxR = (paths) => paths.map(p => p.map(q => ({ x: q.X / DZ_BX_CS, y: q.Y / DZ_BX_CS })));
function dzBxOffset(rings, mm) { const C = ClipperLib, o = new C.ClipperOffset(2, 0.25), out = new C.Paths(); o.AddPaths(dzBxC(rings), C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(out, mm * DZ_BX_CS); return dzBxR(out); }
function dzBxClip(type, a, b) { const C = ClipperLib, c = new C.Clipper(), out = new C.Paths(), F = C.PolyFillType.pftEvenOdd;
  c.AddPaths(dzBxC(a), C.PolyType.ptSubject, true); c.AddPaths(dzBxC(b), C.PolyType.ptClip, true); c.Execute(C.ClipType[type], out, F, F); return dzBxR(out); }
function dzBxMid(ring) { let a = 0, x = 0, y = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length], k = p.x * q.y - q.x * p.y; a += k; x += (p.x + q.x) * k; y += (p.y + q.y) * k; }
  return a ? { x: x / (3 * a), y: y / (3 * a) } : ring[0]; }
const dzBxBig = (rings) => rings.reduce((b, r) => Math.abs(ClipperLib.Clipper.Area(dzBxC([r])[0])) > Math.abs(ClipperLib.Clipper.Area(dzBxC([b])[0])) ? r : b, rings[0]);
function dzBxBox(rings) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const q of r) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  return { x0, y0, w: x1 - x0, h: y1 - y0 }; }
function dzBoxExtras(s, items, pl, sup, key, lid) {
  if (typeof ClipperLib === 'undefined') return 'The shape tools did not load. Reload the app.';
  const T = pl.T, clear = 0.3 + Math.max(0, +s.fit || 0), put = (it, rings) => { it.rings = rings; it.bb = dzBxBox(rings); };
  if (sup) { const L = dzBoxItems(dzBoxEngineSpec({ ...s, lid: 'lift' })); if (L.error) return L.error;
    const top = items.find(i => i.name === 'Top'), rim = L.items.find(i => i.name === 'Lid rim'), plate = L.items.find(i => i.name === 'Lid');
    if (!top || !rim) return 'This box has no top to support';
    const ledge = Math.max(2, +s.ledge || 8), tr = dzBxBig(top.rings), rr = dzBxBig(rim.rings), a = dzBxMid(tr), b = dzBxMid(rr);
    let rim0 = [rr.map(q => ({ x: q.x - b.x + a.x, y: q.y - b.y + a.y }))];
    /* a round hole: the biggest circle the rim's shape holds, centred */
    if (s.holeShape === 'round') { const rad = Math.min(...rim0[0].map((p, i) => { const q = rim0[0][(i + 1) % rim0[0].length], dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1; return Math.abs((a.x - p.x) * dy - (a.y - p.y) * dx) / L; }));
      rim0 = [dzBxCircle(a.x, a.y, rad)]; }
    const hole = dzBxOffset(rim0, -ledge);
    if (!hole.length) return 'The ledge is too wide for this box';
    put(top, dzBxClip('ctDifference', top.rings, hole)); top.name = 'Top support'; top.src3 = 'Top'; top.ov3 = true;
    if (lid === 'lift') { const nr = dzBxOffset(rim0, -ledge - boxEase(s.lidFit, clear)); if (!nr.length) return 'The ledge is too wide for this box';
      put(rim, nr); rim.shift = { x: b.x - a.x, y: b.y - a.y }; rim.ov3 = true; items.push(plate, rim); } }
  if (key) { const plate = items.find(i => i.name === 'Lid'), rim = items.find(i => i.name === 'Lid rim'); if (!plate || !rim) return null;
    const pw = 8, gap = Math.max(16, +s.keyGap || 24), sl = (it) => { const m = dzBxMid(dzBxBig(it.rings)), kc = boxEase(s.keyFit, clear), w = pw + kc, t = T + kc;
      return [-1, 1].map(k => [{ x: m.x + k * gap / 2 - w / 2, y: m.y - t / 2 }, { x: m.x + k * gap / 2 + w / 2, y: m.y - t / 2 }, { x: m.x + k * gap / 2 + w / 2, y: m.y + t / 2 }, { x: m.x + k * gap / 2 - w / 2, y: m.y + t / 2 }]); };
    if (rim.bb.w < gap + pw + 10 || rim.bb.h < 12) return 'The lid is too small for a key handle';
    put(plate, dzBxClip('ctDifference', plate.rings, sl(plate))); put(rim, dzBxClip('ctDifference', rim.rings, sl(rim))); plate.ov3 = rim.ov3 = true;
    /* the key: a grip in the chosen style standing on a base line at y = H, two prongs below it as long as the lid is
       thick (plate and rim) and a hair more */
    const W = gap + pw + 16, H = 20, P = 2 * T + 0.5, st = s.keyStyle || 'round', rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    let grip, hole = [];
    if (st === 'square') grip = [rect(0, 0, W, H)];
    else if (st === 'arch') { const R2 = W / 2, pts = [{ x: W, y: R2 + 2 }]; for (let i = 0; i <= 32; i++) { const t = i / 32 * Math.PI; pts.push({ x: R2 + R2 * Math.cos(t), y: R2 + 2 - R2 * Math.sin(t) }); } pts.push({ x: 0, y: R2 + 2 });
      grip = [pts]; hole = [dzBxCircle(R2, R2 + 2 - R2 / 2.4, Math.max(5, R2 / 2.4 - 3))]; grip = dzBxClip('ctUnion', grip, [rect(0, R2, W, R2 + 2)]); }
    else if (st === 'ring') { const R2 = W / 2; grip = dzBxClip('ctUnion', [dzBxCircle(R2, R2, R2)], [rect(4, R2, W - 4, 2 * R2 + 2)]); hole = [dzBxCircle(R2, R2, R2 - 6)]; }
    else { const r = 6, pts = []; for (let i = 0; i <= 8; i++) { const t = Math.PI + i / 16 * Math.PI; pts.push({ x: r + r * Math.cos(t), y: r + r * Math.sin(t) }); }
      for (let i = 8; i <= 16; i++) { const t = Math.PI + i / 16 * Math.PI; pts.push({ x: W - r + r * Math.cos(t), y: r + r * Math.sin(t) }); } pts.push({ x: W, y: H }, { x: 0, y: H }); grip = [pts]; }
    const base = dzBxBox(grip).y0 + dzBxBox(grip).h, prongs = [-1, 1].map(k => rect(W / 2 + k * gap / 2 - pw / 2, base - 0.01, W / 2 + k * gap / 2 + pw / 2, base + P));
    let kr = dzBxClip('ctUnion', grip, prongs); if (hole.length) kr = dzBxClip('ctDifference', kr, hole);
    items.push({ name: 'Key handle', rings: kr, bb: dzBxBox(kr), base, w: W, t: T }); }
  return null; }
/* Any engine spec (box, drawer, cupboard, cabinet) worked out and laid flat in rows. */
function dzBoxItems(e) { let pl;
  try { pl = DZ_BOX.plan(e); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; } if (pl.error) return { error: pl.error };
  let pans; try { pans = DZ_BOX.panels(pl, Math.max(0, +e.fit || 0)); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; }
  const items = [];
  for (const pn of pans) { if (pn.sceneOnly) continue; const rings = DZ_BOX.rings(pn, 0, 0, false); if (!rings.length) continue; items.push({ name: pn.name, rings, bb: dzBxBox(rings) }); }
  return { items, pl }; }
function dzBoxLay(e, fix) { let pl;
  /* a setting the engine cannot build shows as a message in the panel, never as a broken page */
  try { pl = DZ_BOX.plan(e); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; } if (pl.error) return { error: pl.error };
  let pans; try { pans = DZ_BOX.panels(pl, Math.max(0, +e.fit || 0)); } catch (err) { console.warn(err); return { error: 'That box could not be made: ' + err.message }; }
  const items = [];
  for (const pn of pans) { if (pn.sceneOnly) continue; const rings = DZ_BOX.rings(pn, 0, 0, false); if (!rings.length) continue;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const q of r) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    items.push({ name: pn.name, rings, bb: { x0, y0, w: x1 - x0, h: y1 - y0 } }); }
  if (!items.length) return { error: 'That box made no parts' };
  if (fix) { let why; try { why = fix(items, pl); } catch (err) { console.warn(err); why = 'That box could not be made: ' + err.message; } if (why) return { error: why }; }
  items.sort((a, b) => b.bb.h - a.bb.h);   /* tallest first, so each row is about one height */
  const gap = Math.max(6, pl.T * 2), area = items.reduce((a, it) => a + (it.bb.w + gap) * (it.bb.h + gap), 0), rowMax = Math.max(...items.map(it => it.bb.w), Math.sqrt(area) * 1.5);
  let x = 0, y = 0, rowH = 0, W = 0;
  for (const it of items) { if (x > 0 && x + it.bb.w > rowMax) { x = 0; y += rowH + gap; rowH = 0; } it.dx = x - it.bb.x0; it.dy = y - it.bb.y0; x += it.bb.w + gap; rowH = Math.max(rowH, it.bb.h); W = Math.max(W, x - gap); }
  return { items, W, H: y + rowH, pl, e };
}
/* a compartment size list, shown as the sizes the box works out (blank when they are equal) */
function dzBoxCellTxt(s, k, l, nk, tip) { const n = Math.round(+s[nk] || 1); if (n < 2) return '';
  let v = ''; if (Array.isArray(s[k]) && s[k].length) { try { const p = DZ_BOX.plan(dzBoxEngineSpec(s)), g = p.div || p.sdiv; const lines = k === 'cW' ? g?.xs : g?.zs, T = p.T, span = k === 'cW' ? p.X : p.Z;
    if (lines) { const e = [-span / 2 + T - T / 2, ...lines, span / 2 - T + T / 2]; v = e.slice(1).map((x, i) => r2(x - e[i] - T)).join(', '); } } catch {} if (!v) v = s[k].join(', '); }
  return `<div class="dz-af dz-aftxt" data-tip="${esc(tip)}"><span>${l}</span><input class="in" data-bxl="${k}" value="${esc(v)}" placeholder="equal"></div>`; }
function dzBoxForm(s) {
  const kind = s.kind || 'box', lids = DZ_BOX_LIDS[kind], lid = lids.some(x => x[0] === s.lid) ? s.lid : lids[0][0], book = kind === 'box' && lid === 'book';
  const D = DZ_BOX.defaults(), F = { ledge: 8, keyGap: 24, trayH: 30, cols: 1, rows: 1, bkSlit: 0.5, bkPitch: 3, bkLen: 20, bkBridge: 3, bkOver: 3, bkDrawD: 0 };
  const sec = dzAf.sec, seg = (k, v, o) => dzAf.seg('bx', k, v, o), num = (k, l, v, t, a, b, st = 1, u = 'mm') => dzAf.stp('bxn', k, l, v, t, a, b, st, u, D[k] ?? F[k]), hd = dzAf.hd;
  let h = seg('kind', kind, [['box', 'Box', 'Six square panels, jointed on every edge'], ['slope', 'Slope', 'A front lower than the back, like a recipe card holder or a display tray'], ['poly', 'Poly', '3 to 12 sides, with fingers up every corner and the base slotted through the walls'], ['round', 'Rounded', 'Rounded corners: one wall strip bent round the base and top, with a flex cut at each corner']]);
  let z = '';
  if (book) z = num('w', 'Width', s.w, 'The cover width, from the outside of the spine to the fore-edge', 30, 2400) + num('h', 'Height', s.h, 'The cover height', 30, 2400) + num('d', 'Thick', s.d, 'Cover to cover; the spine bends round this', 10, 200);
  else if (kind === 'slope') z = num('w', 'Width', s.w, 'Left to right', 20, 2400) + num('h', 'Back', s.h, 'Height at the back', 10, 2400) + num('hf', 'Front', s.hf, 'Height at the front, no taller than the back', 5, 2400) + num('d', 'Depth', s.d, 'Front to back', 20, 2400);
  else if (kind === 'poly') z = num('w', 'Across', s.w, 'Across the polygon', 20, 2400) + num('h', 'Height', s.h, 'Height of the walls', 10, 2400) + num('sides', 'Sides', s.sides, 'How many walls', 3, 12, 1, '');
  else if (kind === 'round') z = num('w', 'Width', s.w, 'Left to right, outside', 30, 2400) + num('h', 'Height', s.h, 'Height, outside, including the base and top', 20, 2400) + num('d', 'Depth', s.d, 'Front to back, outside', 30, 2400) + num('radius', 'Corners', s.radius, 'How round the corners are, outside. Never less than 3 sheets, so the wall can bend round it', 0, 300);
  else z = num('w', 'Width', s.w, 'Left to right', 20, 2400) + num('h', 'Height', s.h, 'Height', 10, 2400) + num('d', 'Depth', s.d, 'Front to back', 20, 2400);
  if (!book && kind !== 'round') z += seg('inside', s.inside ? '1' : '0', [['0', 'Outside', 'The sizes are the outside of the box'], ['1', 'Inside', 'The sizes are the space inside; the panels are added round it']]);
  h += sec('bx-size', book ? 'Book' : 'Size', z);
  const jf = +s.fit || 0, lg = Math.max(0.3, jf + 0.2), fit = (k, l, what, g, m) => dzAf.fit('bxn', k, l, s[k], what, g, m);
  /* what a lid has to be tight against, by its kind */
  const lidF = { hinged: ['How tight the lid sits between the sides, and its pins in their holes', lg, 0.1], slide: ['How tight the lid runs in its slots', lg, 0.1], lift: ['How tight the rim under the lid drops into the box', lg, 0], knuckle: ['How close the hinge leaves sit to each other, and how tight the rod is in its holes', 0.3, 0.1] }[lid];
  let l = seg('lid', lid, lids) + (lidF && !book ? fit('lidFit', lid === 'knuckle' || lid === 'hinged' ? 'Hinge fit' : 'Lid fit', ...lidF) : '') + (lid === 'hinged' && kind !== 'round' ? dzAf.grip('bxn', s) : '');
  if (book) l += num('bkOver', 'Overhang', s.bkOver, 'How far the covers stand past the walls', 0, 20, 0.5) + seg('bkSpine', s.bkSpine === 'square' ? 'square' : 'round', [['round', 'Round', 'The spine curves round in a half circle'], ['square', 'Square', 'A flat spine, with a bend at each corner']])
    + `${hd('Latch', 'What holds the book shut')}${seg('bkLatchType', s.bkLatchType || 'tab', DZ_BOX.bookLatches)}${['tab', 'snap', 'key'].includes(s.bkLatchType || 'tab') ? fit('latchFit', 'Latch fit', 'How tight the latch goes through its slot in the cover', lg, 0.05) : ''}`
    + `${hd('Drawer', 'A drawer that slides out through the fore-edge, under a divider')}${seg('bkDrawer', s.bkDrawer === 'fore' ? 'fore' : 'none', [['none', 'None', 'No drawer: one open space under the cover'], ['fore', 'Fore-edge', 'A divider parallel to the covers; behind it a drawer slides out through the fore-edge']])}`
    + (s.bkDrawer === 'fore' ? num('bkDrawD', 'Depth', +s.bkDrawD || 0, 'How deep the drawer is, back cover to divider. 0 makes it half the inside', 0, 200, 0.5)
      + fit('drawerFit', 'Drawer fit', 'How tight the drawer fits', lg, 0) : '');
  if ((kind === 'box' || kind === 'poly') && (lid === 'lift' || lid === 'open')) { l += hd('Support top', 'A top plate jointed into the walls, with a hole in it: holds a tall box square') + seg('support', s.support ? '1' : '0', [['0', 'None', 'The walls are open at the top, as usual'], ['1', 'Support top', 'A top plate jointed into the walls like the bottom, with a hole in it: holds a tall box square. A lift-off lid drops its rim into the hole']]);
    if (s.support) l += seg('holeShape', s.holeShape === 'round' ? 'round' : 'same', [['same', 'Same shape', 'The hole follows the shape of the box'], ['round', 'Round', 'A round hole, the biggest that fits, centred']]) + num('ledge', 'Ledge', s.ledge || 8, 'How far the support top reaches in from the walls', 2, 40, 0.5); }
  if ((kind === 'box' || kind === 'poly') && lid === 'lift') { l += hd('Lid handle', 'A key through two slots in the lid, as a handle') + seg('liftKey', s.liftKey ? '1' : '0', [['0', 'None', 'No handle'], ['1', 'Key', 'Two slots through the lid and its rim, and a key that pushes into them as a handle']]);
    if (s.liftKey) l += seg('keyStyle', s.keyStyle || 'round', [['round', 'Rounded', 'A grip with rounded top corners'], ['square', 'Square', 'A plain square grip'], ['arch', 'Arch', 'A half-round grip with a finger hole'], ['ring', 'Ring', 'A round loop to hook a finger through']]) + num('keyGap', 'Prongs', s.keyGap || 24, 'From one prong of the key to the other, centre to centre', 16, 80) + fit('keyFit', 'Key fit', 'How tight the key pushes into its slots in the lid', 0.3 + jf, 0); }
  if (kind === 'box' && lid === 'knuckle') l += num('knD', 'Rod', s.knD || 3, 'The rod the hinges turn on: a dowel, a nail or a length of 3D printer filament. Its holes are cut a little bigger than this', 1, 8, 0.25);
  h += sec('bx-lid', kind === 'poly' || kind === 'round' ? 'Top' : 'Lid and hinge', l);
  if (kind === 'round') h += sec('bx-flex', 'Flex cut', num('slitW', 'Slit', s.slitW, 'How wide each cut at the corners is', 0.2, 3, 0.1) + num('slitPitch', 'Pitch', s.slitPitch, 'From one column of cuts to the next; smaller bends more easily', 1, 10, 0.1));
  if (book) h += sec('bx-flex', 'Flex cut', seg('bkPat', s.bkPat || 'straight', DZ_BOX.bendPatterns.filter(p => p.id !== 'custom').map(p => [p.id, p.name, p.tip]))
    + num('bkSlit', 'Slit', s.bkSlit, 'How wide each cut is', 0.2, 3, 0.1) + num('bkPitch', 'Pitch', s.bkPitch, 'From one column of cuts to the next; smaller bends more easily', 1, 10, 0.1) + num('bkLen', 'Length', s.bkLen, 'How long each cut is between bridges', 5, 60) + num('bkBridge', 'Bridge', s.bkBridge, 'Solid wood left between two cuts in a column', 1, 10, 0.5), false, s.bkPat || 'straight');
  if ((kind === 'box' && !book) || kind === 'slope') h += sec('bx-in', 'Compartments', num('cols', 'Across', s.cols || 1, 'Compartments left to right', 1, 12, 1, '') + num('rows', 'Deep', s.rows || 1, 'Compartments front to back', 1, 12, 1, '')
    + dzBoxCellTxt(s, 'cW', 'Widths', 'cols', 'Each compartment left to right, inside, in mm, separated by commas. They are scaled together to fill the box, so 1, 2, 1 works too. Blank makes them equal')
    + dzBoxCellTxt(s, 'cD', 'Depths', 'rows', 'Each compartment front to back, inside, in mm, separated by commas. They are scaled together to fill the box. Blank makes them equal')
    + (kind === 'box' ? seg('tray', s.tray ? '1' : '0', [['0', 'No tray', 'No inner tray'], ['1', 'Tray', 'A lift-out tray inside, with a finger slot each end']]) + (s.tray ? num('trayH', 'Tray', s.trayH || 30, 'How deep the tray is, outside', 10, 200) + fit('trayFit', 'Tray fit', 'How tight the tray fits between the walls', Math.max(0.5, jf + 0.3), 0) : '') : ''), false, `${s.cols || 1} × ${s.rows || 1}`);
  h += sec('bx-mat', 'Material', num('t', 'Thick', s.t, 'The sheet thickness', 1, 12, 0.5) + num('finger', 'Finger', s.finger, 'About how wide each finger is', 3, 40) + num('fit', 'Fit', s.fit, 'Extra gap in every joint, for a looser fit. Kerf is added at Export, not here', 0, 1, 0.05), false, `${r2(s.t)} mm`);
  return h;
}
/* The view from above: the walls, the compartments with their inside sizes, and a grip on each divider to drag it.
   Only a box (not a book) and a sloped box have compartments to show. */
const dzBoxTopOk = (s) => ((s.kind || 'box') === 'box' && s.lid !== 'book') || s.kind === 'slope';
function dzBoxTopCells(lo, hi, lines, T) { const e = [lo - T / 2, ...lines, hi + T / 2]; return e.slice(1).map((x, i) => x - e[i] - T); }
function dzBoxDrawTop(el, s, fit, svgEl) { const svg = svgEl || $('#dz-appsvg', el); let p = null; try { p = DZ_BOX.plan(dzBoxEngineSpec(s)); } catch {}
  if (!p || p.error) { svg.innerHTML = ''; return; }
  const { X, Z, T } = p, g = p.div || p.sdiv || { xs: [], zs: [] }, fs = Math.max(X, Z) / 28, ox = X / 2, oz = Z / 2, d = el._topDrag;
  const CW = dzBoxTopCells(-X / 2 + T, X / 2 - T, g.xs, T), CD = dzBoxTopCells(-Z / 2 + T, Z / 2 - T, g.zs, T);
  let h = `<rect x="0" y="0" width="${X}" height="${Z}" fill="#b98a55" stroke="#5c4128" stroke-width="${fs * 0.06}"/><rect x="${T}" y="${T}" width="${X - 2 * T}" height="${Z - 2 * T}" fill="#2a2622"/>`;
  g.xs.forEach(x => { h += `<rect x="${x + ox - T / 2}" y="${T}" width="${T}" height="${Z - 2 * T}" fill="#b98a55"/>`; });
  g.zs.forEach(z => { h += `<rect x="${T}" y="${z + oz - T / 2}" width="${X - 2 * T}" height="${T}" fill="#b98a55"/>`; });
  /* each compartment's inside size, in its middle */
  let x0 = T; CW.forEach((w, i) => { let z0 = T; CD.forEach((dd, j) => { const f = Math.max(fs * 0.3, Math.min(fs * 0.6, w * 0.16, dd * 0.3));
    h += `<text x="${x0 + w / 2}" y="${z0 + dd / 2 + f * 0.35}" font-size="${f}" text-anchor="middle" class="dz-boxtopl">${Math.round(w)} × ${Math.round(dd)}</text>`; z0 += dd + T; }); x0 += w + T; });
  const grip = fs * 0.9;
  g.xs.forEach((x, i) => { const hot = d && d.ax === 'x' && d.i === i; h += `<rect class="dz-cabgrip${hot ? ' on' : ''}" data-drag="x:${i}" x="${x + ox - grip / 2}" y="${T}" width="${grip}" height="${Z - 2 * T}" style="cursor:ew-resize"><title>Divider ${i + 1}. Drag to move it</title></rect>`; });
  g.zs.forEach((z, i) => { const hot = d && d.ax === 'z' && d.i === i; h += `<rect class="dz-cabgrip${hot ? ' on' : ''}" data-drag="z:${i}" x="${T}" y="${z + oz - grip / 2}" width="${X - 2 * T}" height="${grip}" style="cursor:ns-resize"><title>Divider ${i + 1}. Drag to move it</title></rect>`; });
  h += `<text x="${X / 2}" y="${Z + fs * 1.1}" font-size="${fs * 0.7}" text-anchor="middle" class="dz-cabtop">Front</text>`;
  if (!g.xs.length && !g.zs.length) h += `<text x="${X / 2}" y="${-fs * 0.6}" font-size="${fs * 0.6}" text-anchor="middle" class="dz-cabtop">Set Across or Deep to more than 1 for compartments</text>`;
  svg.innerHTML = h; el._top = { p, CW, CD };
  const pad = Math.max(X, Z) * 0.08, fr = [-pad, -pad * 1.4, X + 2 * pad, Z + 2.6 * pad]; if (svgEl) return svgEl.setAttribute('viewBox', fr.map(r2).join(' ')); el._fit = fr; if (fit) el._zoomFit?.(); }
function dzBoxPreview(el, s, fit = true) { const svg = $('#dz-appsvg', el), st = $('#dz-bxstat', el), P = dzBoxParts(s); el._box = P;
  dzApp3d(el, s.view === '3d', () => dzBox3dModel(s, P, () => { if (el._box === P && s.view === '3d') dzBoxPreview(el, s, false); el._wiz?.redo(false); }));
  if (P.error) { svg.innerHTML = ''; st.innerHTML = `<p class="dz-bxerr">${esc(P.error)}</p>`; $('#dz-bxsend', el).disabled = true; return; }
  if (s.view === 'top' && dzBoxTopOk(s)) { dzBoxDrawTop(el, s, fit); st.innerHTML = `<p class="muted tiny">${P.items.length} parts · ${r2(P.pl.T)} mm stock · drag a divider to move it, Shift for 10 mm steps</p>`; $('#dz-bxsend', el).disabled = false; return; }
  const big = Math.max(P.W, P.H), pad = big * 0.05, fs = big / 55;
  svg.innerHTML = P.items.map(it => `<path d="${it.rings.map(r => 'M' + r.map(q => r2(q.x + it.dx) + ' ' + r2(q.y + it.dy)).join('L') + 'Z').join('')}" class="dz-bxpart" fill-rule="evenodd" vector-effect="non-scaling-stroke"/>
    <text x="${r2(it.bb.x0 + it.dx + it.bb.w / 2)}" y="${r2(it.bb.y0 + it.dy + it.bb.h / 2)}" font-size="${r2(Math.max(fs * 0.4, Math.min(fs, it.bb.h * 0.16, it.bb.w * 0.1)))}" class="dz-bxlbl">${esc(it.name)}</text>`).join('');
  el._fit = [-pad, -pad, P.W + 2 * pad, P.H + 2 * pad]; el._zoomFit?.();
  const trayW = (s.kind || 'box') === 'box' && s.tray && !(s.lid === 'book') ? (s.lid === 'hinged' ? 'The hinge pins cross the top of the box, so the tray will not lift out past them' : (s.support && (s.lid === 'lift' || s.lid === 'open')) ? 'The support top overhangs the walls, so the tray will not lift out past it' : '') : '';
  st.innerHTML = (trayW ? `<p class="dz-bxwarn">${esc(trayW)}. It can only go in while the box is put together, and will be stuck inside after.</p>` : '') + `<p class="muted tiny">${P.items.length} parts · laid out ${r2(P.W)} × ${r2(P.H)} mm · ${r2(P.pl.T)} mm stock</p>`; $('#dz-bxsend', el).disabled = false; }
function dzBoxMount(el) { const s = dzBoxSpec(), host = $('#dz-bxform', el); let t = null;
  /* opened from the Apps page: a fresh box from the Default template, and the step-by-step window */
  const fresh = dzAppFresh(); if (fresh) { dzBoxPreset(s, 'default', false); dzBoxSave(s); }
  dzAppViewSeg(el, s, [['top', 'Top', 'From above: drag the dividers to size the compartments'], ['parts', 'Parts', 'The parts laid out flat, as they will be cut'], ['3d', '3D', 'The box put together: drag to turn it, open the lid, lift the tray']], () => { dzBoxSave(s); dzBoxPreview(el, s); });
  /* the rail on the left is the tool strip: the view, and zoom for the flat parts */
  const rail = $('.dz-apprail', el), ib = (a, ic, tip, on) => `<button type="button" class="dz-ib ${on ? 'on' : ''}" ${a} data-tip="${esc(tip)}" aria-label="${esc(tip)}">${ic}</button>`;
  const strip = () => { const v3 = s.view === '3d', top = s.view === 'top' && dzBoxTopOk(s); $('#dz-appview [data-v="top"]', el)?.toggleAttribute('hidden', !dzBoxTopOk(s));
    rail.innerHTML = (dzBoxTopOk(s) ? ib('data-bxview="top"', dzAfIc('view', 'front'), 'Top: from above. Drag the dividers to size the compartments', top) : '') + ib('data-bxview="parts"', dzAfIc('view', 'parts'), 'Parts: laid out flat, as they will be cut', !v3 && !top) + ib('data-bxview="3d"', dzAfIc('view', '3d'), '3D: the box put together. Drag to turn it, open the lid, lift the tray', v3)
    + (v3 ? '' : '<span class="dz-asmstripd"></span>' + ib('data-z="0.8"', dzAsmI('plus'), 'Zoom in') + ib('data-z="1.25"', dzAsmI('minus'), 'Zoom out') + ib('data-z="0"', dzAsmI('fit'), 'Fit the parts'))
    + '<span class="dz-asmstripd"></span>' + ib('data-bxsplit', dzAppSplitIc, 'Split: the top or parts view and the 3D side by side. Drag the bar between them to share the room', dzAppSplit().on && !v3) + ib('data-bxwiz', dzAsmI('steps'), 'Step by step: back to the New box window, with everything as it is now'); };
  el.classList.add('dz-appstrip'); strip();
  el._splitOk = true;
  rail.addEventListener('click', (e) => { if (e.target.closest('[data-bxwiz]')) return el._bxWiz?.();
    if (e.target.closest('[data-bxsplit]')) { const on = !(dzAppSplit().on && s.view !== '3d'); dzAppSplitSet({ on }); if (on && s.view === '3d') $(`#dz-appview [data-v="${dzBoxTopOk(s) ? 'top' : 'parts'}"]`, el)?.click(); else dzBoxPreview(el, s); return strip(); } const b = e.target.closest('[data-bxview]'); if (!b) return; $(`#dz-appview [data-v="${b.dataset.bxview}"]`, el)?.click(); strip(); });
  { const d = $('#dz-bxreset', el); d.className = 'dz-ib'; d.innerHTML = dzAsmI('reset'); d.setAttribute('aria-label', 'Every setting back to its default'); }
  let hist = null; const redo = (form, fit = true) => { dzBoxSave(s); if (form) host.innerHTML = dzBoxForm(s); dzBoxPreview(el, s, fit); strip(); hist?.note(); el._wiz?.redo(form); };
  /* the top view: drag a divider; the compartments either side of it trade size */
  const bindTop = (svg, wiz) => {
  svg.addEventListener('pointerdown', (e) => { const gr = e.target.closest('[data-drag]'); if (!gr || (!wiz && s.view !== 'top') || !el._top) return; e.preventDefault();
    const [ax, si] = gr.dataset.drag.split(':'), i = +si, cells = (ax === 'x' ? el._top.CW : el._top.CD).slice();
    el._topDrag = { ax, i, cells, id: e.pointerId, inv: svg.getScreenCTM().inverse(), p0: new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), T: el._top.p.T };
    try { svg.setPointerCapture(e.pointerId); } catch {} });
  svg.addEventListener('pointermove', (e) => { const d = el._topDrag; if (!d || e.pointerId !== d.id) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(d.inv), delta = d.ax === 'x' ? p.x - d.p0.x : p.y - d.p0.y, st = e.shiftKey ? 10 : 1;
    const a = d.cells[d.i], b = d.cells[d.i + 1], min = Math.max(2 * d.T, 8), na = Math.max(min, Math.min(a + b - min, Math.round((a + delta) / st) * st));
    const c = d.cells.slice(); c[d.i] = na; c[d.i + 1] = a + b - na; s[d.ax === 'x' ? 'cW' : 'cD'] = c.map(v => Math.round(v * 10) / 10); dzBoxDrawTop(el, s, false, wiz ? svg : null); });
  const topEnd = (e) => { const d = el._topDrag; if (!d || e.pointerId !== d.id) return; el._topDrag = null; redo(true, false); };
  svg.addEventListener('pointerup', topEnd); svg.addEventListener('pointercancel', topEnd); };
  bindTop($('#dz-appsvg', el), false);
  host.innerHTML = dzBoxForm(s); dzBoxPreview(el, s); hist = dzAppHist(el, s, () => { clearTimeout(t); redo(true); });
  const onClick = (e) => { const b = e.target.closest('[data-bx]'); if (!b) return; const k = b.dataset.bx, v = b.dataset.v;
    if (['inside', 'tray', 'support', 'liftKey'].includes(k)) s[k] = v === '1'; else s[k] = v;
    /* the first time the book is picked it gets a book's size, as FORMAthing does */
    if (k === 'lid' && v === 'book' && !s.bkSized) Object.assign(s, { w: 150, h: 210, d: 45, bkSized: true }); redo(true); };
  const onInput = (e) => { const lk = e.target.dataset.bxl; if (lk) { const L = e.target.value.split(/[,;\s]+/).map(Number).filter(v => isFinite(v) && v > 0); s[lk] = L.length ? L.slice(0, 12) : null; if (L.length > 1) s[lk === 'cW' ? 'cols' : 'rows'] = Math.min(12, L.length); clearTimeout(t); t = setTimeout(() => redo(false), 250); return; }
    const k = e.target.dataset.bxn; if (!k) return; const v = matNum(e.target.value); if (v == null) return; s[k] = v; clearTimeout(t); t = setTimeout(() => redo(false), 250); };
  host.addEventListener('click', onClick); host.addEventListener('input', onInput);
  /* the step-by-step window: on opening from the Apps page, and from its button on the rail */
  el._bxWiz = () => { if (!el._wiz) dzBoxWizard(el, s, onClick, onInput, () => redo(true), bindTop); }; if (fresh) el._bxWiz();
  $('#dz-bxsend', el).addEventListener('click', () => { clearTimeout(t); dzBoxSave(s); dzBoxPreview(el, s, false); dzBoxSend(el, s); });
  $('#dz-bxreset', el).addEventListener('click', async () => { if (!await ask('Put every Box maker setting back to its default?')) return; localStorage.removeItem(DZ_BOX_KEY); Object.keys(s).forEach(k => delete s[k]); Object.assign(s, dzBoxSpec()); redo(true); }); }
/* The step-by-step window: the same controls as the panel, one part of it at a time, with a small 3D view of the box
   as it is so far. Every change goes straight into the box, so Finish, Skip, Escape or a click outside all leave it
   in the maker as set so far, to be changed further there. */
function dzBoxWizSteps(s) { const kind = s.kind || 'box', lids = DZ_BOX_LIDS[kind], lid = lids.some(x => x[0] === s.lid) ? s.lid : lids[0][0], book = kind === 'box' && lid === 'book';
  return [{ k: 'size', t: book ? 'Type and book' : 'Type and size', secs: ['bx-size'], kind: true }, { k: 'lid', t: kind === 'poly' || kind === 'round' ? 'Top' : 'Lid', secs: ['bx-lid'] }]
    .concat(book || kind === 'round' ? [{ k: 'flex', t: 'Flex cut', secs: ['bx-flex'] }] : []).concat((kind === 'box' && !book) || kind === 'slope' ? [{ k: 'in', t: 'Compartments', secs: ['bx-in'] }] : [])
    .concat([{ k: 'mat', t: 'Material', secs: ['bx-mat'] }]); }
function dzBoxWizard(el, s, onClick, onInput, apply, bindTop) {
  dzAppWizard(el, { title: 'New box', app: 'Box maker', steps: () => dzBoxWizSteps(s), form: () => dzBoxForm(s), presets: DZ_BOX_PRESETS, presetOn: () => s.preset || 'default', presetSize: dzBoxPresetSize,
    preset: (id) => { dzBoxPreset(s, id); apply(); }, model: () => dzBox3dModel(s, el._box, () => el._wiz?.redo(false)), onClick, onInput,
    flat: (svg) => { if (!dzBoxTopOk(s)) return ''; dzBoxDrawTop(el, s, false, svg); return (+s.cols || 1) > 1 || (+s.rows || 1) > 1 ? 'From above: drag a divider to size the compartments' : 'From above: set Across or Deep for compartments, then drag the dividers'; },
    bindFlat: (svg) => bindTop(svg, true), flatName: 'Top view',
    grid: { can: () => { const c = Math.round(+s.cols || 1), r = Math.round(+s.rows || 1); return { 'col+': c < 12, 'col-': c > 1, 'row+': r < 12, 'row-': r > 1,
        tips: { 'col+': 'One more compartment across', 'col-': 'One fewer compartment across', 'row+': 'One more compartment front to back', 'row-': 'One fewer compartment front to back' } }; },
      go: (op) => { const k = op[0] === 'c' ? 'cols' : 'rows', l = op[0] === 'c' ? 'cW' : 'cD'; s[k] = Math.max(1, Math.min(12, Math.round(+s[k] || 1) + (op[3] === '+' ? 1 : -1))); s[l] = null; apply(); } } }); }
/* A new design on the machine's bed, the parts as cut paths in the middle of it, then open it. */
async function dzBoxSend(el, s) { const P = el._box; if (!P || P.error) return;
  const m = await dzMachine(), W = Math.max(+m?.bed_w || 400, P.W + 10), H = Math.max(+m?.bed_h || 400, P.H + 10), ox = (W - P.W) / 2, oy = (H - P.H) / 2, g = P.items.length > 1 ? dzId() : null;
  const kind = s.kind === 'box' && s.lid === 'book' ? 'Book box' : { box: 'Box', slope: 'Slope box', poly: 'Poly box', round: 'Rounded box' }[s.kind || 'box'];
  const objs = P.items.map(it => { const o = { id: dzId(), t: 'path', c: '#000000', name: it.name }; if (g) o.g = g;
    dzSetSubs(o, it.rings.map(r => ({ z: true, p: r.map(q => N(r2(q.x + it.dx + ox), r2(q.y + it.dy + oy))) }))); return o; });
  const name = `${kind} ${r2(s.w)}×${r2(s.h)}${s.kind === 'poly' ? '' : '×' + r2(s.d)}`;
  /* the parts arrive joined up on Assemble's map, as the app's 3D view has them */
  let asm = null; try { asm = await dzAsmFromModel(objs, (s.kind || 'box') === 'box' && s.lid === 'book' && !P.error ? { src: [{ e: P.e }] } : dzBox3dModel(s, P), (s.kind || 'box') === 'poly' ? { kind: 'poly', sides: Math.max(3, Math.min(12, +s.sides || 6)) } : (s.kind || 'box') === 'box' && s.lid !== 'book' ? { kind: 'cube' } : {}); } catch (err) { console.warn(err); }
  /* a book box's parts in a grid leave the cover's belts running far round the map: it arrives laid out as Sort lays it */
  /* the walls stand in the back cover's slot lines, all the same: one sheet in. Fitted to the box maker's model the
     fore-edge wall came out half a sheet forward, as its latch tab is on the board but not in that model */
  if (asm && kind === 'Book box') try { const St = { doc: { objs, asm } }, Pp = dzAsmParts(St), T = +asm.T || +s.t || 3;
    for (const l of asm.links) for (const [pe, ce] of [[l.a, l.b], [l.b, l.a]]) { const g = Pp.find(p => p.id === pe[0])?.g, E = g?.edges[pe[1]]; if (E?.slot != null && E.side === 'in' && Pp.find(p => p.id === ce[0])) { l.oy = -T; delete l.ox; delete l.oz; } } } catch (err) { console.warn(err); }
  if (asm && kind === 'Book box') try { dzAsmSort({ doc: { objs, asm } }, asm); } catch (err) { console.warn(err); }
  else if (asm) try { dzAsmAutoStacks(objs, asm); } catch (err) { console.warn(err); }
  const id = await Rec.insert('designs', { name, sheet_w: W, sheet_h: H, machine_id: m?.id || null, doc: JSON.stringify(asm ? { objs, asm } : { objs }) });
  toast(`${name}: ${objs.length} parts sent to a new design.${W > (+m?.bed_w || 400) || H > (+m?.bed_h || 400) ? ' The sheet was made bigger than your bed to fit them all.' : ''}`, 3200);
  location.hash = '#design-edit/' + id; }
