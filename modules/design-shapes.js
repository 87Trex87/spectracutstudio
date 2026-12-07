/* Module: design-shapes. FORMAthing's shape generators and the Shapes menu (build 19).
   The generator code below is FORMAthing's own (BRD_GEN and its gear engine), kept in a closure so its helper names
   stay out of the page. Each returns subpaths centred on 0,0 with relative handles; dzShSubs converts them. */
const DZ_SHAPE_GEN = (() => {
const brdTidy = v => Math.round(v * 1e4) / 1e4;
/* Box of a FORMAthing sub, measured on the flattened curve. */
function shBox(sub) { const P = []; const n = sub.nodes, m = n.length, z = sub.closed !== false;
  for (let i = 0; i < (z ? m : m - 1); i++) { const a = n[i], b = n[(i + 1) % m];
    for (let k = 0; k <= 24; k++) { const t = k / 24, u = 1 - t, c = [a.x, a.x + a.ox, b.x + b.ix, b.x], d = [a.y, a.y + a.oy, b.y + b.iy, b.y];
      P.push([u*u*u*c[0] + 3*u*u*t*c[1] + 3*u*t*t*c[2] + t*t*t*c[3], u*u*u*d[0] + 3*u*u*t*d[1] + 3*u*t*t*d[2] + t*t*t*d[3]]); } }
  if (!P.length) return null; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }; }
const BRD_KAPPA=0.5522847498307936;   // circular arc as a cubic, the standard constant
const bnode=(x,y,ix,iy,ox,oy,t)=>({x,y,ix:ix||0,iy:iy||0,ox:ox||0,oy:oy||0,t:t||'corner'});
const bsub=(nodes,closed)=>({nodes,closed:closed!==false});

/* Parametric generators. Each returns subpaths centred on the origin, so a
   shape's own transform is the only thing that places it. They are kept as
   `gen` on the path so a shape can be regenerated when its parameters
   change, and they produce ordinary nodes so the node tool can take any of
   them apart. */
/* An elliptical arc as cubics, in quarter turns at most - the same split the
   pie slice makes, pulled out because five of the shapes below want it.
   `close` adds the chord back to where it started. */
function brdArcNodes(cx,cy,a,b,from,sweep,close){
  const steps=Math.max(1,Math.ceil(Math.abs(sweep)/(Math.PI/2)));
  const da=sweep/steps, kf=(4/3)*Math.tan(da/4);
  const n=[];
  for(let i=0;i<=steps;i++){
    const t=from+da*i;
    const x=cx+Math.cos(t)*a, y=cy+Math.sin(t)*b;
    const tx=-Math.sin(t)*a*kf, ty=Math.cos(t)*b*kf;
    n.push(bnode(x,y, i?-tx:0, i?-ty:0, i<steps?tx:0, i<steps?ty:0,'smooth'));
  }
  if(close&&n.length){ n[0].ix=0; n[0].iy=0; n[n.length-1].ox=0; n[n.length-1].oy=0; }
  return n;
}
/* The heart in a unit square, and where its curves actually reach. Worked
   out on first use rather than at load, because it wants the flattener and
   the flattener is defined further down the file. */
let _heartU=null;
function brdHeartUnit(){
  if(_heartU)return _heartU;
  const n=[
    bnode( 0,-0.30,  0.25,-0.45, -0.25,-0.45,'sym'),   // the cleft
    bnode(-1,-0.20,  0,-0.55,  0, 0.40,'corner'),      // the left lobe
    bnode( 0, 1.00, -0.45,-0.40, 0.45,-0.40,'sym'),    // the point
    bnode( 1,-0.20,  0, 0.40,  0,-0.55,'corner')];     // the right lobe
  const b=shBox(bsub(n));
  _heartU={n,b};
  return _heartU;
}
/* A finished sub scaled to fill a box exactly. For the shapes whose curves
   reach past the points that made them - a cloud's puffs, a heart's lobes -
   where the only way to know how far is to flatten it and look. */
function brdFitSub(sub,W,H){
  const b=shBox(sub);
  if(!b||b.w<1e-9||b.h<1e-9)return sub;
  const sx=W/b.w, sy=H/b.h;
  return bsub(sub.nodes.map(q=>bnode((q.x-b.cx)*sx,(q.y-b.cy)*sy,
    q.ix*sx,q.iy*sy, q.ox*sx,q.oy*sy, q.t)),sub.closed);
}
const BRD_GEN={
  /* ---- eleven more, from the list every drawing program has ----------
     Chosen for a machine that cuts: the ones that are a shape you would
     actually cut or engrave, built the same way as everything above - nodes
     centred on the origin, curves as real cubics rather than as polygons
     with a lot of sides. Cog is left out because this app has real involute
     gears a few lines down, and a decorative cog beside them would be a
     worse version of a better thing. */
  triangle:(g)=>{ const w=g.w/2,h=g.h/2;
    // the apex slides, so one generator gives isoceles, right and scalene
    const a=Math.max(0,Math.min(1,g.apex==null?0.5:g.apex));
    return[bsub([bnode(-w+g.w*a,-h),bnode(w,h),bnode(-w,h)])]; },
  diamond:(g)=>{ const w=g.w/2,h=g.h/2;
    return[bsub([bnode(0,-h),bnode(w,0),bnode(0,h),bnode(-w,0)])]; },
  /* A star whose points alternate between two lengths. Twelve points of one
     length is a sun; twelve alternating is the thing Affinity calls a double
     star, and it is the same loop with one more radius in it. */
  dstar:(g)=>{ const p=Math.max(3,Math.min(40,g.points|0||6));
    const R=g.w/2;
    const r2=R*Math.max(0.05,Math.min(1,g.outer2==null?0.72:g.outer2));
    const ri=R*Math.max(0.05,Math.min(0.95,g.inner==null?0.4:g.inner));
    const n=[];
    for(let i=0;i<p*4;i++){
      const a=-Math.PI/2+i*Math.PI/(p*2);
      const rad=(i%2)?ri:((i%4)?r2:R);
      n.push(bnode(Math.cos(a)*rad,Math.sin(a)*rad));
    }
    return[bsub(n)]; },
  /* The square star: the inner points sit on a straight line between their
     neighbours, so every arm is a clean triangle and the middle is a regular
     polygon rather than a dimple. */
  sqstar:(g)=>{ const p=Math.max(3,Math.min(40,g.points|0||4));
    const R=g.w/2, half=Math.PI/p;
    const ri=R*Math.cos(half)*Math.max(0.1,Math.min(1,g.inner==null?0.62:g.inner));
    const n=[];
    for(let i=0;i<p*2;i++){ const a=-Math.PI/2+i*half, rad=(i%2)?ri:R;
      n.push(bnode(Math.cos(a)*rad,Math.sin(a)*rad)); }
    return[bsub(n)]; },
  /* A circular segment: the part of a disc on one side of a chord. Cut the
     disc at a height and keep the cap. */
  /* A circular segment: the part of a disc below a chord. The chord sits at
     a height, the arc runs between the two points where it crosses the rim,
     and the way round is the one that passes through the bottom.
     The first version solved for the angle with acos and then subtracted the
     wrong pair, which at the default came out as a sweep of zero - two nodes
     in the same place and nothing on the board. */
  segment:(g)=>{ const a=g.w/2,b=g.h/2;
    const keep=Math.max(0.04,Math.min(1,g.cut==null?0.5:g.cut));
    const yc=b-2*b*keep;                    // where the chord sits, y downward
    const th=Math.asin(Math.max(-1,Math.min(1,yc/b)));
    return[bsub(brdArcNodes(0,0,a,b,th,Math.PI-2*th,true))]; },
  /* A crescent: the outer rim of one disc with a second taken out of it, cut
     as two arcs that meet rather than as a boolean, so it stays one clean
     outline with no join to go wrong. */
  /* A crescent, as two arcs that SHARE THEIR ENDS rather than as one disc
     with another taken out of it - no boolean, one clean outline, and the
     horns land exactly on the rim.
     The horns are set past the vertical by `horn` degrees, which is what
     curls them inward and makes the shape read as a moon rather than as a
     lens. The inner arc is then the ellipse through both horns and through
     one point on the axis, which fixes its centre and both its radii:
     centred at the horns' own x, reaching the horns at its top and bottom
     and the hollow at its side.
     The first version pushed a copy of the outer ellipse sideways, so the
     two arcs never met and the outline closed itself with a jump. */
  crescent:(g)=>{ const a=g.w/2,b=g.h/2;
    const k=Math.max(0.08,Math.min(0.92,g.thick==null?0.45:g.thick));
    const s=Math.max(5,Math.min(80,g.horn==null?40:g.horn))*Math.PI/180;
    const hx=-a*Math.sin(s), hy=b*Math.cos(s);   // the horn, top and bottom
    const xi=a*(1-k);                            // how far in the hollow goes
    const n=brdArcNodes(0,0,a,b,-(Math.PI/2+s),Math.PI+2*s,false);
    const m=brdArcNodes(hx,0,xi-hx,hy,Math.PI/2,-Math.PI,false);
    /* The join at each end is a corner, not a curve: the two arcs arrive
       from different circles and a smooth flag there would have the handles
       of one pulling the other off the rim. */
    n[n.length-1].ox=0; n[n.length-1].oy=0; n[n.length-1].t='corner';
    m[0].ix=0; m[0].iy=0; m[0].t='corner';
    m[m.length-1].ox=0; m[m.length-1].oy=0; m[m.length-1].t='corner';
    n[0].ix=0; n[0].iy=0; n[0].t='corner';
    return[bsub(n.concat(m.slice(1,-1)))]; },
  /* A teardrop: a circle at the bottom, drawn out to a point at the top. */
  tear:(g)=>{ const a=g.w/2,b=g.h/2;
    const k=a*BRD_KAPPA;
    const cy=b-a;                            // the round part sits at the foot
    return[bsub([
      bnode(0,-b,0,0,0,0,'corner'),
      bnode(a,cy,0,-(cy+b)*0.42,0,k*1.0,'smooth'),
      bnode(0,cy+a,k,0,-k,0,'sym'),
      bnode(-a,cy,0,k,0,-(cy+b)*0.42,'smooth')])]; },
  /* A heart, as four cubics: the two lobes and the point. */
  /* A heart. Handles guessed at a quarter of the width made a shield: the
     lobes have to swing out well past the shoulder and come back, which
     means control points further apart than the anchors they belong to.
     These are the four cubics everybody draws it with, written once in a
     unit square and then MEASURED - because the top of a lobe is a point on
     a curve, not one of its control points, and only a flattening knows
     where it really is. Measured once, cached, and scaled to the box, so the
     shape fills exactly the width and height the panel says it does. */
  heart:(g)=>{ const u=brdHeartUnit(), b=u.b;
    const sx=g.w/b.w, sy=g.h/b.h;
    return[bsub(u.n.map(q=>bnode((q.x-b.cx)*sx,(q.y-b.cy)*sy,
      q.ix*sx,q.iy*sy, q.ox*sx,q.oy*sy, q.t)))]; },
  /* A cloud: bumps round an ellipse, each one a half-circle sitting on the
     rim. Score it, engrave it, or cut a sign out of it. */
  /* A cloud: a ring of round puffs, each one a half-circle standing on the
     chord between two points of an ellipse. One cubic per puff, with both of
     a node's handles pointing OUTWARD rather than through it - which is what
     makes the join between two puffs a cusp instead of a smooth blend, and a
     cusp between two bulges is exactly what a cloud is.
     The first version pushed its control points along the chord as well as
     across it, which turned every puff into a spike and the whole thing into
     a splat.
     The base ellipse is shrunk by cos+sin of the half-angle so the puffs land
     ON the stated box rather than outside it. */
  cloud:(g)=>{
    const p=Math.max(5,Math.min(40,g.bumps|0||9));
    const a=g.w/2, b=g.h/2;
    const P=[];
    for(let i=0;i<p;i++){ const t=-Math.PI/2+i*2*Math.PI/p;
      P.push({x:Math.cos(t)*a,y:Math.sin(t)*b}); }
    const K=4/3, n=[];
    for(let i=0;i<p;i++){
      const A=P[i], B=P[(i+1)%p], C=P[(i-1+p)%p];
      const dx=B.x-A.x, dy=B.y-A.y, L=Math.hypot(dx,dy)||1;
      const ex=A.x-C.x, ey=A.y-C.y, M=Math.hypot(ex,ey)||1;
      n.push(bnode(A.x,A.y,
        (ey/M)*K*(M/2), (-ex/M)*K*(M/2),
        (dy/L)*K*(L/2), (-dx/L)*K*(L/2), 'corner'));
    }
    /* The puffs stand OUTSIDE the ellipse they grew from, by an amount that
       depends on the chord and so on the aspect, which no single factor can
       correct for. So it is measured and scaled - the one way to be sure a
       shape fills the box the panel says it does. */
    return[brdFitSub(bsub(n),g.w,g.h)]; },
  /* A speech balloon: a rounded rectangle with a tail off the bottom edge.
     The tail is cut into the run along the bottom, so the whole thing is one
     outline. */
  callout:(g)=>{ const w=g.w/2,h=g.h/2;
    const tail=Math.max(0.05,Math.min(0.6,g.tail==null?0.26:g.tail));
    const at=Math.max(0,Math.min(1,g.at==null?0.3:g.at));
    const body=h*2*(1-tail), by=-h+body;      // where the balloon's floor is
    const r=Math.max(0,Math.min(g.r==null?Math.min(w,body/2)/3:g.r,Math.min(w,body/2)));
    const k=r*BRD_KAPPA, n=[];
    const tx=-w+2*w*at;
    n.push(bnode(-w+r,-h,-k,0,0,0,'smooth'));
    n.push(bnode( w-r,-h,0,0,k,0,'smooth'));
    n.push(bnode( w,-h+r,0,-k,0,0,'smooth'));
    n.push(bnode( w, by-r,0,0,0,k,'smooth'));
    n.push(bnode( w-r,by,k,0,0,0,'smooth'));
    n.push(bnode(Math.min(w-r,tx+w*0.16),by));
    n.push(bnode(tx,h));                       // the point of the tail
    n.push(bnode(Math.max(-w+r,tx-w*0.06),by));
    n.push(bnode(-w+r,by,0,0,-k,0,'smooth'));
    n.push(bnode(-w, by-r,0,k,0,0,'smooth'));
    n.push(bnode(-w,-h+r,0,0,0,-k,'smooth'));
    return[bsub(n)]; },
  /* An Archimedean spiral, as an OPEN path. There is no inside to a spiral,
     so it cannot become a solid - it is a line to score or engrave, and the
     layer list says so the way it does for any open path. */
  spiral:(g)=>{ const R=g.w/2;
    const turns=Math.max(0.25,Math.min(12,g.turns==null?3:g.turns));
    const r0=R*Math.max(0,Math.min(0.9,g.hole==null?0.08:g.hole));
    const per=16, steps=Math.max(8,Math.round(turns*per));
    const n=[];
    for(let i=0;i<=steps;i++){
      const u=i/steps, a=-Math.PI/2+u*turns*2*Math.PI, rad=r0+(R-r0)*u;
      const x=Math.cos(a)*rad, y=Math.sin(a)*rad;
      /* The tangent of r=r0+ku is (dr/da)*rhat + r*ahat, and a cubic through
         a step of da holds it to a fraction of a hair at sixteen a turn. */
      const da=turns*2*Math.PI/steps, dr=(R-r0)/steps;
      const tx=dr*Math.cos(a)-rad*Math.sin(a)*da, ty=dr*Math.sin(a)+rad*Math.cos(a)*da;
      n.push(bnode(x,y,i? -tx/3:0, i? -ty/3:0, i<steps?tx/3:0, i<steps?ty/3:0,'smooth'));
    }
    return[bsub(n,false)]; },

  rect:(g)=>{ const w=g.w/2,h=g.h/2;
    return[bsub([bnode(-w,-h),bnode(w,-h),bnode(w,h),bnode(-w,h)])]; },
  roundrect:(g)=>{ const w=g.w/2,h=g.h/2;
    const r=Math.max(0,Math.min(g.r==null?Math.min(w,h)/3:g.r,Math.min(w,h)));
    const k=r*BRD_KAPPA, n=[];
    /* The first node closes the path as well as starting it, so it needs the
       handle that ends the last corner's curve. Without it that corner was
       only half a curve and sagged in - 8mm at the middle of a 60mm radius. */
    n.push(bnode(-w+r,-h,-k,0,0,0,'smooth'));
    n.push(bnode( w-r,-h,0,0,k,0,'smooth'));
    n.push(bnode( w,-h+r,0,-k,0,0,'smooth'));
    n.push(bnode( w, h-r,0,0,0,k,'smooth'));
    n.push(bnode( w-r,h,k,0,0,0,'smooth'));
    n.push(bnode(-w+r,h,0,0,-k,0,'smooth'));
    n.push(bnode(-w, h-r,0,k,0,0,'smooth'));
    n.push(bnode(-w,-h+r,0,0,0,-k,'smooth'));
    return[bsub(n)]; },
  ellipse:(g)=>{ const a=g.w/2,b=g.h/2, kx=a*BRD_KAPPA, ky=b*BRD_KAPPA;
    return[bsub([
      bnode( 0,-b,-kx,0, kx,0,'sym'),
      bnode( a, 0, 0,-ky, 0,ky,'sym'),
      bnode( 0, b, kx,0,-kx,0,'sym'),
      bnode(-a, 0, 0,ky, 0,-ky,'sym')])]; },
  ngon:(g)=>{ const s=Math.max(3,Math.min(64,g.sides|0||6)), r=g.w/2, n=[];
    for(let i=0;i<s;i++){ const a=-Math.PI/2+i*2*Math.PI/s;
      n.push(bnode(Math.cos(a)*r,Math.sin(a)*r)); }
    return[bsub(n)]; },
  star:(g)=>{ const p=Math.max(3,Math.min(60,g.points|0||5));
    const R=g.w/2, r=R*Math.max(0.05,Math.min(0.95,g.inner==null?0.45:g.inner)), n=[];
    for(let i=0;i<p*2;i++){ const a=-Math.PI/2+i*Math.PI/p, rad=(i%2)?r:R;
      n.push(bnode(Math.cos(a)*rad,Math.sin(a)*rad)); }
    return[bsub(n)]; },
  /* A pie slice: the arc as a run of cubics, then back to the middle. Split
     into quarter-turns at most, because one cubic cannot hold a wide arc to
     any useful accuracy. */
  arc:(g)=>{ const r=g.w/2;
    const a0=(g.from==null?-90:g.from)*Math.PI/180;
    let sweep=(g.sweep==null?270:g.sweep)*Math.PI/180;
    sweep=Math.max(-Math.PI*2,Math.min(Math.PI*2,sweep));
    // a zero sweep is a shape with no area: invisible, and unclickable
    if(Math.abs(sweep)<Math.PI/180)sweep=(sweep<0?-1:1)*Math.PI/180;
    const steps=Math.max(1,Math.ceil(Math.abs(sweep)/(Math.PI/2)));
    const da=sweep/steps, k=(4/3)*Math.tan(da/4)*r;
    const n=[];
    if(Math.abs(Math.abs(sweep)-Math.PI*2)>1e-6)n.push(bnode(0,0));
    for(let i=0;i<=steps;i++){
      const a=a0+da*i, cx=Math.cos(a)*r, cy=Math.sin(a)*r;
      const tx=-Math.sin(a)*k, ty=Math.cos(a)*k;
      n.push(bnode(cx,cy,i?-tx:0,i?-ty:0,i<steps?tx:0,i<steps?ty:0,'smooth'));
    }
    return[bsub(n)]; },
  /* Two contours in one path: the second is a hole. The hole runs the other
     way round, which is the winding convention every renderer and every
     clipping library expects. */
  ring:(g)=>{ const a=g.w/2,b=g.h/2;
    const t=Math.max(0.05,Math.min(0.95,g.inner==null?0.6:g.inner));
    const ia=a*t, ib=b*t;
    const ka=a*BRD_KAPPA, kb=b*BRD_KAPPA, kia=ia*BRD_KAPPA, kib=ib*BRD_KAPPA;
    return[
      bsub([bnode(0,-b,-ka,0,ka,0,'sym'),bnode(a,0,0,-kb,0,kb,'sym'),
            bnode(0,b,ka,0,-ka,0,'sym'),bnode(-a,0,0,kb,0,-kb,'sym')]),
      bsub([bnode(0,-ib,kia,0,-kia,0,'sym'),bnode(-ia,0,0,-kib,0,kib,'sym'),
            bnode(0,ib,-kia,0,kia,0,'sym'),bnode(ia,0,0,kib,0,-kib,'sym')])]; },
  capsule:(g)=>{ const w=g.w/2,h=g.h/2, r=Math.min(w,h), k=r*BRD_KAPPA;
    if(w<=h)return BRD_GEN.ellipse(g);
    const f=w-r;                      // where the straight side ends
    /* The cap's outermost node sits at f+r, which is the requested half
       width. Putting it at f instead - the first version - pulled both ends
       in by a radius and a 220mm capsule came out 137mm wide. */
    return[bsub([
      bnode(-f,-r,-k,0,0,0,'smooth'),  bnode(f,-r,0,0,k,0,'smooth'),   // the first node ends the last cap's curve too
      bnode(f+r,0,0,-k,0,k,'sym'),     bnode(f,r,k,0,0,0,'smooth'),
      bnode(-f,r,0,0,-k,0,'smooth'),   bnode(-f-r,0,0,k,0,-k,'sym'),
      ])]; },
  cross:(g)=>{ const w=g.w/2,h=g.h/2;
    const t=Math.max(0.05,Math.min(0.95,g.arm==null?0.34:g.arm));
    const ax=w*t, ay=h*t;
    return[bsub([
      bnode(-ax,-h),bnode(ax,-h),bnode(ax,-ay),bnode(w,-ay),
      bnode(w,ay),bnode(ax,ay),bnode(ax,h),bnode(-ax,h),
      bnode(-ax,ay),bnode(-w,ay),bnode(-w,-ay),bnode(-ax,-ay)])]; },
  arrow:(g)=>{ const w=g.w/2,h=g.h/2;
    const sh=Math.max(0.05,Math.min(0.95,g.shaft==null?0.45:g.shaft));
    const hd=Math.max(0.05,Math.min(0.95,g.head==null?0.45:g.head));
    const sy=h*sh, hx=w-g.w*hd;
    return[bsub([
      bnode(-w,-sy),bnode(hx,-sy),bnode(hx,-h),bnode(w,0),
      bnode(hx,h),bnode(hx,sy),bnode(-w,sy)])]; },
  trapezoid:(g)=>{ const w=g.w/2,h=g.h/2;
    const t=Math.max(0.02,Math.min(1,g.top==null?0.6:g.top))*w;
    return[bsub([bnode(-w,h),bnode(w,h),bnode(t,-h),bnode(-t,-h)])]; },
  lshape:(g)=>{ const w=g.w/2,h=g.h/2;
    const ax=w*2*Math.max(0.05,Math.min(0.95,g.armW==null?0.38:g.armW));
    const ay=h*2*Math.max(0.05,Math.min(0.95,g.armH==null?0.38:g.armH));
    return[bsub([
      bnode(-w,-h),bnode(-w+ax,-h),bnode(-w+ax,h-ay),bnode(w,h-ay),
      bnode(w,h),bnode(-w,h)])]; },
};
const GEAR_A=20*Math.PI/180;                 // pressure angle: the 20 degrees everything is cut to
const gearInv=a=>Math.tan(a)-a;              // the involute function, inv(a) = tan a - a
const GEAR_ZMIN={rack:2,gear:5,gearint:12,crown:8,crownrack:2};
const gearTeeth=g=>Math.max(GEAR_ZMIN[g&&g.type]||4,
  Math.min(240,Math.round(+g.teeth||16)));
function gearSpec(gen,k){
  const s=k||1, z=gearTeeth(gen), fit=Math.max(0,+gen.fit||0);
  if(gen.type==='rack'){
    const W=Math.max(10,(+gen.w||200)*s), pitch=W/z;
    /* Two rows of teeth, one on each edge, in step with each other: a bar
       that can be driven from either side, or pushed by two pinions at
       once. It needs a web of wood down the middle, so a bar cut this way
       has to be more than four and a half modules deep. */
    const sides=Math.max(1,Math.min(2,Math.round(+gen.sides||1)));
    return {kind:'rack',z,fit,pitch,m:pitch/Math.PI,W,sides,
      H:Math.max(4,(+gen.h||30)*s)};
  }
  if(gen.type==='gearint'){
    const D=Math.max(20,(+gen.w||180)*s);
    /* CUT ON THE OUTSIDE AS WELL and a ring gear is two gears in one piece,
       turning as one: teeth inside for what runs within it, teeth outside
       for what drives it. There has to be wood between the two rows, so the
       outer count is held far enough above the inner one to leave some -
       and written back, so the field says what was cut. */
    let outer=Math.max(0,Math.min(240,Math.round(+gen.outer||0)));
    if(outer&&outer<z+6){ outer=z+6; if(typeof gen.outer==='number')gen.outer=outer; }
    const rimAsked=Math.max(1,(+gen.rim||8)*s);
    const m=outer?Math.max(0.2,D/(outer+2))
                 :Math.max(0.2,(D/2-rimAsked)/(z/2+1.25));   // D/2 = rp + 1.25m + rim
    const rp=m*z/2;
    const rim=outer?(m*outer/2-1.25*m)-(rp+1.25*m):rimAsked;
    return {kind:'gearint',z,m,fit,rp,rb:rp*Math.cos(GEAR_A),ra:rp-m,rf:rp+1.25*m,rim,D,
      outer,rpOut:outer?m*outer/2:0,
      pitch:Math.PI*m};
  }
  if(gen.type==='crownrack'){
    /* A bar of slots. Its length is its teeth, as a rack's is, and the only
       other thing it needs to know is what it is cut from: the slot is the
       rack tooth space read off one crown addendum above the pitch line. */
    const W=Math.max(10,(+gen.w||200)*s), pitch=W/z, m=pitch/Math.PI;
    const ply=Math.max(0.5,(+gen.ply||6)*s);
    const pz=Math.max(5,Math.min(240,Math.round(+gen.pz||16)));
    const add=Math.min(0.6*m,Math.max(0.25*m,ply-m));
    return {kind:'crownrack',z,pz,fit,pitch,m,W,ply,add,cl:0.6*s,need:1.25*m,
      H:Math.max(ply+6,(+gen.h||24)*s)};
  }
  if(gen.type==='crown'){
    /* A crown's diameter is its pitch circle, plus the band the pinion
       sweeps across, plus a rim - so the module comes back out of the drawn
       size the same way a ring gear's does. */
    const D=Math.max(40,(+gen.w||240)*s);
    const ply=Math.max(0.5,(+gen.ply||6)*s);
    const pz=Math.max(5,Math.min(240,Math.round(+gen.pz||16)));
    /* The band, and so the whole diameter, depends on the module through
       the pinion it is cut for, so the module cannot be divided back out in
       one line as it can for a ring gear. It is settled instead, which
       takes four or five passes and always lands in the same place. */
    let m=Math.max(0.2,(D-ply-4*s)/(z+2));
    let q=null;
    for(let i=0;i<8;i++){
      q=gearCrownGeom(m,z,pz,ply,s);
      m=Math.max(0.2,m*D/q.D);
    }
    q=gearCrownGeom(m,z,pz,ply,s);
    return {kind:'crown',z,pz,m,fit,ply,rp:q.rp,add:q.add,cl:q.cl,D,band:q.band,
      ra:D/2,rf:Math.max(1,q.band[0]),
      need:1.25*m,                                  // the thinnest sheet that will drive
      bore:Math.max(0,(+gen.bore||0)*s),boreKind:gen.boreKind||'round',
      pitch:Math.PI*m};
  }
  const D=Math.max(6,(+gen.w||100)*s), m=D/(z+2), rp=m*z/2;
  return {kind:'gear',z,m,fit,rp,rb:rp*Math.cos(GEAR_A),ra:rp+m,rf:Math.max(0.4,rp-1.25*m),D,
    pitch:Math.PI*m,
    bore:Math.max(0,(+gen.bore||0)*s),spokes:Math.max(0,Math.min(12,Math.round(+gen.spokes||0))),
    boreKind:gen.boreKind||'round',spokeKind:gen.spokeKind||'sector'};
}
function gearOuterView(sp){
  if(!(sp&&sp.kind==='gearint'&&sp.outer>0))return null;
  const rp=sp.m*sp.outer/2;
  return {kind:'gear',z:sp.outer,m:sp.m,fit:sp.fit,rp,rb:rp*Math.cos(GEAR_A),
    ra:rp+sp.m,rf:Math.max(0.4,rp-1.25*sp.m),D:2*(rp+sp.m),pitch:sp.pitch,
    bore:0,spokes:0,boreKind:'round',spokeKind:'sector',even:sp.even,p:sp.p,outside:true};
}
function gearHalfAngle(sp,r,inner){
  const ar=Math.acos(Math.max(-1,Math.min(1,sp.rb/Math.max(r,sp.rb))));
  const base=Math.PI/(2*sp.z)-sp.fit/(2*sp.rp);
  return inner ? base-gearInv(GEAR_A)+gearInv(ar)
               : base+gearInv(GEAR_A)-gearInv(ar);
}
/* Where the flank runs out. On a small gear the flanks meet before the tip
   circle does - the tooth comes to a point - and carrying on past that
   crosses the profile over itself, which cuts as a spike or as nothing. */
function gearTipRadius(sp,inner){
  if(gearHalfAngle(sp,sp.ra,inner)>1e-4)return sp.ra;
  let lo=sp.rp, hi=sp.ra;                    // lo always has width, hi never does
  for(let i=0;i<48;i++){
    const mid=(lo+hi)/2;
    if(gearHalfAngle(sp,mid,inner)>1e-4)lo=mid; else hi=mid;
  }
  return lo;
}
/* THE ROOT, AS THE CUTTER LEAVES IT.

   A real gear is not drawn, it is CUT: a straight-sided rack rolls along
   the pitch circle and whatever it sweeps away is gone. The corner of that
   cutter traces a trochoid, and that curve - not a radial line - is the
   root fillet. It matters far more than it sounds. Below about 17 teeth the
   corner swings inside the base circle and scoops part of the flank away:
   undercut. A gear drawn with a tidy radial root instead KEEPS the material
   the cutter would have taken, and that leftover is exactly what a partner
   gear's tip runs into. Measured here before it was fixed, a 12 tooth
   pinion fouled its 24 tooth wheel at 156 places in three teeth of turn;
   with the trochoid there are none.

   phi is how far the gear has turned while the rack slid rp*phi along. The
   corner starts at (rp - dedendum, half a space) and is read back into the
   gear's own frame, which is the whole of the mathematics. */
function gearTrochoid(sp,steps){
  const m=sp.m, rp=sp.rp, g=2*Math.PI/sp.z;
  const ded=rp-sp.rf;                                  // how deep the cutter tooth reaches
  /* The cutter tooth cuts the SPACE, so its centreline sits half a pitch
     from the tooth centre, and it tapers toward its tip at the pressure
     angle - so its corner stands further out, not nearer, than its waist. */
  const xc=sp.rf, yc=Math.PI*m/4-sp.fit/2+ded*Math.tan(GEAR_A);
  const f0=-yc/rp;                                     // where the corner dips closest to the centre
  const N=Math.max(16,steps||40), out=[];
  for(let i=0;i<=N;i++){
    /* Only the branch on the way DOWN. The corner rises again afterwards,
       but by then later positions of the cutter have taken that material,
       so the rising half is not part of the edge. */
    const f=f0-1.8*g+1.8*g*i/N;
    const Y=yc+rp*f, c=Math.cos(f), si=Math.sin(f);
    const x=xc*c+Y*si, y=-xc*si+Y*c;
    out.push({x,y,r:Math.hypot(x,y),a:Math.atan2(y,x)});
  }
  return out;
}
/* Half a tooth: down the involute from the tip until the cutter's corner
   got there first, along the trochoid to the bottom, and round the root to
   the middle of the space, where the next tooth's mirror takes over. */
function gearToothHalf(sp,steps){
  const g=2*Math.PI/sp.z, rb=sp.rb, rt=gearTipRadius(sp,false);
  const rEnd=Math.max(rb,sp.rf);
  const N=Math.max(6,steps||12), inv=[];
  for(let k=0;k<=N;k++){
    const r=rt+(rEnd-rt)*k/N;
    const a=gearHalfAngle(sp,Math.max(r,rb),false);
    inv.push({x:r*Math.cos(a),y:r*Math.sin(a)});
  }
  const tro=gearTrochoid(sp);
  const seg=(p,q,r,s)=>{
    const d=(q.x-p.x)*(s.y-r.y)-(q.y-p.y)*(s.x-r.x);
    if(Math.abs(d)<1e-12)return null;
    const t=((r.x-p.x)*(s.y-r.y)-(r.y-p.y)*(s.x-r.x))/d;
    const u=((r.x-p.x)*(q.y-p.y)-(r.y-p.y)*(q.x-p.x))/d;
    if(t<0||t>1||u<0||u>1)return null;
    return {x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};
  };
  let cut=null;
  for(let i=0;i+1<inv.length&&!cut;i++)
    for(let j=0;j+1<tro.length;j++){
      const h=seg(inv[i],inv[i+1],tro[j],tro[j+1]);
      if(h){ cut={...h,i,j}; break; }
    }
  const half=[];
  const push=q=>{ const p0=half[half.length-1];
    if(!p0||Math.hypot(q.x-p0.x,q.y-p0.y)>1e-4)half.push({x:q.x,y:q.y}); };
  if(cut){
    for(let k=0;k<=cut.i;k++)push(inv[k]);
    push(cut);
    for(let j=cut.j+1;j<tro.length;j++){
      const q=tro[j];
      if(q.a>=g/2){                                    // the root reaches the middle of the space
        const pv=tro[j-1], t=(g/2-pv.a)/((q.a-pv.a)||1e-9);
        push({x:pv.x+(q.x-pv.x)*t,y:pv.y+(q.y-pv.y)*t});
        return half;
      }
      push(q);
    }
    // and the flat root, out to the middle of the space
    const last=half[half.length-1], a0=Math.atan2(last.y,last.x);
    if(a0<g/2-1e-6){
      const steps2=Math.max(2,Math.ceil((g/2-a0)/0.05));
      for(let k=1;k<=steps2;k++){
        const a=a0+(g/2-a0)*k/steps2;
        push({x:sp.rf*Math.cos(a),y:sp.rf*Math.sin(a)});
      }
    }
  }else{
    // nothing crossed: a plain involute, then radially in and round the root
    for(const q of inv)push(q);
    const a=gearHalfAngle(sp,Math.max(rb,sp.rf),false);
    if(sp.rf<rb)push({x:sp.rf*Math.cos(a),y:sp.rf*Math.sin(a)});
    const a0=Math.min(a,g/2), steps2=Math.max(2,Math.ceil((g/2-a0)/0.05));
    for(let k=1;k<=steps2;k++){
      const t=a0+(g/2-a0)*k/steps2;
      push({x:sp.rf*Math.cos(t),y:sp.rf*Math.sin(t)});
    }
  }
  return half;
}
function gearToothRing(sp,inner,steps){
  const z=sp.z, g=2*Math.PI/z;
  const at=(r,a)=>({x:r*Math.cos(a),y:r*Math.sin(a)});
  let tooth=[];
  if(inner){
    /* A ring gear's tooth hangs inward from the rim, so its root is the
       OUTER circle and its tip the inner one. No trochoid: it is cut with a
       shaper, and its root sits where no mating tip reaches. */
    const N=Math.max(3,steps||7), rb=sp.rb, rf=sp.rf, rt=gearTipRadius(sp,true);
    const rEnd=Math.max(rb,rt);
    const hAt=r=>gearHalfAngle(sp,Math.max(r,rb),true);
    const hRoot=Math.min(g/2*0.98,Math.max(1e-4,hAt(rf)));
    const hTip=Math.max(0,hAt(rEnd));
    tooth.push(at(rf,-hRoot));
    for(let k=0;k<=N;k++){ const r=rf+(rEnd-rf)*k/N; tooth.push(at(r,-hAt(r))); }
    if(rt<rEnd-1e-9){ tooth.push(at(rt,-hTip)); tooth.push(at(rt,hTip)); }
    for(let k=N;k>=0;k--){ const r=rf+(rEnd-rf)*k/N; tooth.push(at(r,hAt(r))); }
    tooth.push(at(rf,hRoot));
    const a0=hRoot, a1=g-hRoot;                  // round the rim to the next tooth
    for(let k=1;k<3;k++)tooth.push(at(rf,a0+(a1-a0)*k/3));
  }else{
    const half=gearToothHalf(sp,steps);
    tooth=half.slice().reverse().map(q=>({x:q.x,y:-q.y})).concat(half);
  }
  // every tooth is the same tooth, turned
  const out=[];
  for(let i=0;i<z;i++){
    const f=i*g, c=Math.cos(f), s=Math.sin(f);
    for(const q of tooth){
      const x=q.x*c-q.y*s, y=q.x*s+q.y*c;
      const prev=out[out.length-1];
      if(!prev||Math.hypot(x-prev.x,y-prev.y)>1e-4)out.push(bnode(x,y));
    }
  }
  return out;
}
// a circle as four bezier nodes, wound whichever way round is wanted
function gearCircle(r,cw){
  const k=r*BRD_KAPPA;
  const n=[bnode(0,-r,-k,0,k,0,'sym'),bnode(r,0,0,-k,0,k,'sym'),
           bnode(0,r,k,0,-k,0,'sym'),bnode(-r,0,0,k,0,-k,'sym')];
  return cw?n:[n[0],n[3],n[2],n[1]].map(q=>bnode(q.x,q.y,q.ox,q.oy,q.ix,q.iy,'sym'));
}
/* What turns a disc into a wheel: a bore for the axle, and lightening
   sectors with a hub in the middle and a rim left under the teeth. Skipped
   whenever there is not enough room for an arm worth having, because a gear
   with nothing left in it is not a saving. */
/* THE BORE. A round hole spins on its shaft, which is exactly what a wheel
   must not do when it is being driven: a motor shaft with a flat, a square
   or a hex key needs a hole of the same shape or the gear turns on it and
   the drive is lost. The size is the shaft's - across the flats for a
   square or a hex, and the diameter for the other two. */
const GEAR_BORES=[['round','Round','A plain round hole, for a shaft that is clamped or glued'],
  ['d','D-flat','A round hole with one flat, the way most geared motor shafts come'],
  ['square','Square','Square, measured across the flats'],
  ['hex','Hex','Hexagonal, measured across the flats - a hex key or a nut driver'],
  ['none','None','No hole at all']];
const GEAR_SPOKES=[['sector','Spokes','Curved sectors between a hub and the rim'],
  ['holes','Holes','Round lightening holes on a circle']];
/* A HOLE CANNOT BE BIGGER THAN THE PART. Nothing held the bore against the
   wheel it is cut in: 200mm of shaft typed into a 52mm gear took the whole
   wheel away and left a ring of teeth joined to nothing - and past the tips,
   nothing at all, a layer that cuts as empty air. The bore is held to what
   leaves a wall of wood inside the roots, and the number is PUT BACK in the
   shape so the field says what was cut rather than what was asked for; a
   field that quietly means something else is the trap this whole panel has
   been trying to avoid. */
function gearBoreFit(g,rIn,want){
  const w=want==null?Math.max(0,+g.bore||0):Math.max(0,want);
  const wall=Math.max(1.2,rIn*0.08);
  const max=Math.max(0,2*(rIn-wall));
  if(w<=max)return w;
  g.bore=(typeof brdTidy==='function')?brdTidy(max):max;
  return max;
}
function gearBoreSub(d,kind){
  const r=Math.max(0.3,d/2);
  if(kind==='none')return null;
  if(!kind||kind==='round')return bsub(gearCircle(r,false));
  const pts=[];
  if(kind==='square'){
    for(const q of [[-r,-r],[-r,r],[r,r],[r,-r]])pts.push(bnode(q[0],q[1]));
  }else if(kind==='hex'){
    const R=r/Math.cos(Math.PI/6);                 // across the flats, not the corners
    for(let i=5;i>=0;i--){ const a=i*Math.PI/3+Math.PI/6; pts.push(bnode(R*Math.cos(a),R*Math.sin(a))); }
  }else{
    const flat=r*0.85, th=Math.acos(Math.max(-1,Math.min(1,flat/r))), N=36;
    for(let i=N;i>=0;i--){ const a=th+(2*Math.PI-2*th)*i/N; pts.push(bnode(r*Math.cos(a),r*Math.sin(a))); }
  }
  return bsub(pts);
}
function gearHoles(sp){
  const subs=[];
  if(sp.bore>0.5){ const b=gearBoreSub(sp.bore,sp.boreKind); if(b)subs.push(b); }
  const n=sp.spokes;
  if(n>=2){
    const hub=Math.max(sp.bore/2+Math.max(4,1.2*sp.m),sp.rf*0.2);
    const rim=sp.rf-Math.max(3,sp.m);
    const arm=Math.max(4,1.5*sp.m);
    if(sp.spokeKind==='holes'){
      /* Round holes instead of sectors: less material taken out, more left
         between them, and nothing to catch a finger or a file. */
      const mid=(hub+rim)/2, room=Math.min(rim-hub,2*mid*Math.sin(Math.PI/n));
      const dh=room-Math.max(3,sp.m);
      if(dh>=4)for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n+Math.PI/n;
        const cx=mid*Math.cos(a), cy=mid*Math.sin(a);
        subs.push(bsub(gearCircle(dh/2,false).map(q=>bnode(q.x+cx,q.y+cy,q.ix,q.iy,q.ox,q.oy,q.t))));
      }
      return subs;
    }
    if(rim-hub>=10){
      const g=2*Math.PI/n, gapIn=arm/hub/2, gapOut=arm/rim/2;
      if(g-2*gapIn>0.12)for(let i=0;i<n;i++){
        const f=i*g+g/2, a0=f-g/2, a1=f+g/2;
        const steps=Math.max(3,Math.ceil((g-2*gapOut)*rim/3));
        const nd=[];
        for(let k=0;k<=steps;k++){
          const a=(a0+gapOut)+((a1-gapOut)-(a0+gapOut))*k/steps;
          nd.push(bnode(rim*Math.cos(a),rim*Math.sin(a)));
        }
        for(let k=steps;k>=0;k--){
          const a=(a0+gapIn)+((a1-gapIn)-(a0+gapIn))*k/steps;
          nd.push(bnode(hub*Math.cos(a),hub*Math.sin(a)));
        }
        subs.push(bsub(nd));
      }
    }
  }
  return subs;
}
BRD_GEN.gear=(g)=>{
  const sp=gearSpec(g,1);
  sp.bore=gearBoreFit(g,sp.rf);          // and the field follows the cut
  return [bsub(gearToothRing(sp,false))].concat(gearHoles(sp));
};
BRD_GEN.gearint=(g)=>{
  const sp=gearSpec(g,1);
  const out=gearOuterView(sp);
  // the rim outside - plain, or cut as a gear in its own right - and the
  // toothed bore inside it wound the other way
  return [out?bsub(gearToothRing(out,false)):bsub(gearCircle(sp.rf+sp.rim,true)),
          bsub(gearToothRing(sp,true).reverse())];
};
/* A rack is a gear with an infinite pitch radius, so its flanks are
   straight lines leaning at the pressure angle. Teeth along the top, so it
   reads as a rack the moment it lands. */
BRD_GEN.rack=(g)=>{
  const sp=gearSpec(g,1);
  const W=sp.W, H=sp.H, m=sp.m, p=sp.pitch, t=Math.tan(GEAR_A);
  const yTip=-H/2, yPitch=yTip+m;
  /* Cut on both edges the roots have to stop short of each other, or the
     bar is two strips of ply that happen to be drawn together. */
  const yRoot=Math.min(sp.sides>1?-1:H/2-1,yTip+2.25*m);
  const th=Math.max(p*0.06,(p/2-sp.fit)/2);          // half a tooth, at the pitch line
  const top=Math.max(p*0.04,th-m*t);
  const root=Math.min(p/2-0.05,th+(yRoot-yPitch)*t);
  const n=[bnode(-W/2,yRoot)];
  for(let i=0;i<sp.z;i++){
    const xc=-W/2+p/2+i*p;
    n.push(bnode(xc-root,yRoot),bnode(xc-top,yTip),bnode(xc+top,yTip),bnode(xc+root,yRoot));
  }
  n.push(bnode(W/2,yRoot));
  if(sp.sides>1){
    // the same row again on the far edge, tooth above tooth
    n.push(bnode(W/2,-yRoot));
    for(let i=sp.z-1;i>=0;i--){
      const xc=-W/2+p/2+i*p;
      n.push(bnode(xc+root,-yRoot),bnode(xc+top,-yTip),bnode(xc-top,-yTip),bnode(xc-root,-yRoot));
    }
    n.push(bnode(-W/2,-yRoot));
  }else{
    n.push(bnode(W/2,H/2),bnode(-W/2,H/2));
  }
  return [bsub(n)];
};
BRD_GEN.ratchet=(g)=>{
  const z=Math.max(4,Math.min(200,Math.round(+g.teeth||16)));
  const R=Math.max(6,(+g.w||120)/2);
  const depth=Math.max(0.04,Math.min(0.4,+g.depth==null?0.14:+g.depth));
  const r=R*(1-depth);
  const lean=Math.max(0,Math.min(35,+g.lean==null?8:+g.lean))*Math.PI/180;
  const n=[];
  for(let i=0;i<z;i++){
    const a=i*2*Math.PI/z;
    n.push(bnode(R*Math.cos(a),R*Math.sin(a)));                 // the tip the pawl drops behind
    n.push(bnode(r*Math.cos(a+lean),r*Math.sin(a+lean)));       // the face it bears on, undercut
  }
  const subs=[bsub(n)];
  const bore=gearBoreFit(g,r);           // inside the teeth, not through them
  if(bore>0.5){ const b=gearBoreSub(bore,g.boreKind); if(b)subs.push(b); }
  return subs;
};
BRD_GEN.pawl=(g)=>{
  const L=Math.max(20,+g.w||70), w=Math.max(5,+g.h||14);
  const bore=gearBoreFit(g,w/2,+g.bore||4);   // the arm is only so wide
  const n=[];
  const N=14;
  for(let i=0;i<=N;i++){ const a=Math.PI/2+Math.PI*i/N; n.push(bnode(w/2*Math.cos(a),w/2*Math.sin(a))); }
  n.push(bnode(L-0.5*w,-w/2),bnode(L,-0.175*w),bnode(L,0.175*w),bnode(L-0.5*w,w/2));
  const subs=[bsub(n)];
  if(bore>0.5){ const b=gearBoreSub(bore,g.boreKind); if(b)subs.push(b); }
  const band=Math.min(3,w/4);
  if(L>3*w)subs.push(bsub(gearCircle(band,false).map(q=>bnode(q.x+L*0.6,q.y,q.ix,q.iy,q.ox,q.oy,q.t))));
  return subs;
};
function gearCrownGeom(m,N,pz,ply,s){
  const k=s||1, cl=0.6*k;
  const rp=m*pz/2, ra=rp+m;
  const add=Math.min(0.6*m,Math.max(0.25*m,ply-m));
  const hc=rp-add;                                  // the pinion's axle, above the face
  const chord=Math.sqrt(Math.max(1e-6,ra*ra-hc*hc));// how far along the face it reaches
  const Rc=m*N/2;
  const R0=Rc-ply/2-cl, R1=Math.hypot(Rc+ply/2,chord)+cl;
  return {rp:Rc,add,hc,chord,cl,band:[R0,R1],rim:m+2*k,D:2*(R1+m+2*k)};
}
function gearCrownRing(sp){
  const key=[sp.z,sp.pz,sp.m.toFixed(4),sp.ply.toFixed(3),sp.fit.toFixed(3)].join('/');
  const memo=gearCrownRing.memo||(gearCrownRing.memo={});
  if(memo[key])return memo[key];
  const m=sp.m, N=sp.z, zp=sp.pz;
  const rp=m*zp/2, ra=rp+m, rf=Math.max(0.4,rp-1.25*m);
  const hc=rp-sp.add;                        // the pinion's axle, above the plate's face
  /* The pinion, described the way the involute functions here want it. Its
     own fit is left at nominal: cutting the slot for a full thickness tooth
     can only leave room to spare, never take it away. */
  const pin={z:zp,m,fit:0,rp,rb:rp*Math.cos(GEAR_A),ra,rf,pitch:Math.PI*m};
  const tipR=gearTipRadius(pin,false);
  const gp=2*Math.PI/zp, gc=2*Math.PI/N;
  const solid=(u,phi)=>{
    const rho=Math.hypot(u,hc);
    if(rho>tipR)return false;
    if(rho<=rf)return true;
    let d=Math.atan2(-hc,u)-phi;
    d=((d%gp)+gp)%gp; if(d>gp/2)d-=gp;
    return Math.abs(d)<=gearHalfAngle(pin,rho,false);
  };
  const R0=sp.band[0], R1=sp.band[1], K=30, M=256;
  const dr=(R1-R0)/K;
  const hit=[]; for(let i=0;i<K;i++)hit.push(new Uint8Array(M));
  const x0=sp.rp-sp.ply/2, x1=sp.rp+sp.ply/2;
  /* ALONG THE WHOLE CHORD, not one pitch of it: the wood above the pitch
     plane is only an addendum thick, so the pinion is below the plate's
     face for a good way either side of the contact - three crown teeth at
     once on a coarse pair - and every one of those teeth has to be swept. */
  const chord=Math.sqrt(Math.max(1e-6,tipR*tipR-hc*hc));
  /* How finely to roll it. The wall is the edge of everything the pinion
     touched, so a coarse roll leaves scallops on it: at this step they are
     about two hundredths of a millimetre, finer than the kerf that will cut
     it and far finer than the fit that will be taken off it. */
  const du=Math.min(0.06,m/40), steps=80;
  /* One crown pitch is a whole cycle: turn the crown by 2pi/N and the
     pinion turns by exactly one of its own pitches, so everything past that
     is a repeat. Angles are folded into one pitch as they are collected,
     which is the same statement made the other way round. */
  for(let st=-steps;st<=steps;st++){
    const th=gc*0.55*st/steps, phi=th*N/zp;
    for(let u=-chord;u<=chord;u+=du){
      if(!solid(u,phi))continue;
      /* The radii this scrap of pinion covers, walked bin by bin rather
         than by sampling across the thickness: a sample step coarser than a
         bin leaves gaps that read as teeth and are not. */
      const ri0=Math.hypot(x0,u), ri1=Math.hypot(x1,u);
      let i0=Math.floor((ri0-R0)/dr), i1=Math.floor((ri1-R0)/dr);
      if(i1<0||i0>=K)continue;
      i0=Math.max(0,i0); i1=Math.min(K-1,i1);
      for(let i=i0;i<=i1;i++){
        const r=R0+(i+0.5)*dr;
        if(r<Math.abs(u))continue;
        const x=Math.sqrt(r*r-u*u);
        if(x<x0-1e-9||x>x1+1e-9)continue;
        let d=Math.atan2(u,x)-th;
        d=((d%gc)+gc)%gc;
        const c=Math.round(d/gc*M), w=Math.max(1,Math.ceil(du/r/gc*M));
        for(let k=c-w;k<=c+w;k++)hit[i][((k%M)+M)%M]=1;
      }
    }
  }
  /* What is left standing at each radius: the longest unbroken run of
     circle the pinion never reached. */
  const tooth=[];
  for(let i=0;i<K;i++){
    const h=hit[i];
    /* A ring of radius the pinion never reached at all is not a tooth, it
       is a radius outside the mesh - solid ply on the inside, and nothing
       on the outside. Counting those as teeth ran the toothed band out to
       the edge of the sweep, where the slot walls met and the pinion had
       3.2mm of wood to chew through. */
    let any=false; for(let k=0;k<M;k++)if(h[k]){any=true;break;}
    if(!any){ tooth.push(null); continue; }
    let best=0,bestEnd=-1,on=0;
    for(let k=0;k<2*M;k++){
      if(h[k%M]){ if(on>best){best=on;bestEnd=k-1;} on=0; }
      else{ on++; if(on>=M){best=M;bestEnd=k;break;} }
    }
    if(on>best){best=on;bestEnd=2*M-1;}
    // kept as a width and a middle, which survives running off the end of
    // the pitch; two edges taken modulo the pitch do not
    tooth.push(best<=0?null:{w:best/M*gc,c:(bestEnd+1-best/2)/M*gc});
  }
  /* EVERY BAND HAS TO SHOW THE SAME TOOTH. The sweep is folded into one
     pitch, and a tooth that happens to sit across the seam comes back with
     its two edges the wrong way round - so one band of radius would be cut
     a whole pitch away from the one beside it, and the slot walls would
     cross. Measured, that left 3.2mm of wood standing in the pinion's way
     on a 90 tooth crown. So the middles are all brought alongside one
     reference before any of them becomes an edge. */
  const minT0=0.12*gc;
  let ref=null;
  for(const t of tooth)if(t&&t.w>=minT0){ ref=t.c; break; }
  if(ref==null)return memo[key]={pts:[],live:0,tooth:0};
  for(const t of tooth)if(t){
    t.c-=Math.round((t.c-ref)/gc)*gc;
    t.a=t.c-t.w/2; t.b=t.c+t.w/2;
  }
  /* The band that actually carries teeth. Out past it the pinion's far
     teeth sweep everything away, so that is where the disc stops: the rim
     IS the tooth tips, and what would have been a loose ring of ply beyond
     them is simply not cut. */
  const minT=minT0;
  let first=-1,last=-1;
  for(let i=0;i<K;i++){
    if(tooth[i]&&tooth[i].w>=minT){ if(first<0)first=i; last=i; }
    else if(first>=0&&i>last+1)break;
  }
  if(first<0)return memo[key]={pts:[],live:0,tooth:0};
  const rIn=R0+first*dr, rOut=R0+(last+1)*dr;
  const f=Math.max(0,sp.fit)/2;
  const pts=[];
  /* One closed outline: down one side of a tooth, across the floor of the
     slot, up the far side of the next, then round its tip. */
  for(let t=0;t<N;t++){
    const base=t*gc;
    for(let i=last;i>=first;i--){
      const r=R0+(i+0.5)*dr, q=tooth[i]||tooth[first];
      pts.push([r,base+q.b-f/r]);
    }
    const q0=tooth[first];
    pts.push([rIn-f,base+q0.b-f/rIn]);
    pts.push([rIn-f,base+gc+q0.a+f/rIn]);
    for(let i=first;i<=last;i++){
      const r=R0+(i+0.5)*dr, q=tooth[i]||tooth[first];
      pts.push([r,base+gc+q.a+f/r]);
    }
  }
  const out=pts.map(q=>[Math.min(rOut,q[0])*Math.cos(q[1]),Math.min(rOut,q[0])*Math.sin(q[1])]);
  if(Object.keys(memo).length>20)gearCrownRing.memo={};
  return gearCrownRing.memo[key]={pts:out,live:rOut-rIn,rOut,rIn,
    tooth:tooth[Math.floor((first+last)/2)].w*sp.rp};
}
BRD_GEN.crown=(g)=>{
  const sp=gearSpec(g,1);
  sp.bore=gearBoreFit(g,Math.max(2,sp.band[0]-2));    // the bore stops short of the slots
  const ring=gearCrownRing(sp);
  const subs=[ring.pts.length?bsub(ring.pts.map(q=>bnode(q[0],q[1])))
                            :bsub(gearCircle(sp.D/2,true))];
  if(sp.bore>0.5){ const b=gearBoreSub(sp.bore,sp.boreKind); if(b)subs.push(b); }
  return subs;
};
function gearCrownRackSlot(sp){
  const key=[sp.pz,sp.m.toFixed(4),sp.ply.toFixed(3),sp.fit.toFixed(3)].join('/');
  const memo=gearCrownRackSlot.memo||(gearCrownRackSlot.memo={});
  if(memo[key]!=null)return memo[key];
  const m=sp.m, zp=sp.pz, p=sp.pitch;
  const rp=m*zp/2, ra=rp+m, rf=Math.max(0.4,rp-1.25*m), hc=rp-sp.add;
  const pin={z:zp,m,fit:0,rp,rb:rp*Math.cos(GEAR_A),ra,rf,pitch:p};
  const tipR=gearTipRadius(pin,false), gp=2*Math.PI/zp;
  const chord=Math.sqrt(Math.max(1e-6,tipR*tipR-hc*hc));
  const solid=(u,phi)=>{
    const rho=Math.hypot(u,hc);
    if(rho>tipR)return false;
    if(rho<=rf)return true;
    let d=Math.atan2(-hc,u)-phi;
    d=((d%gp)+gp)%gp; if(d>gp/2)d-=gp;
    return Math.abs(d)<=gearHalfAngle(pin,rho,false);
  };
  const M=512, hit=new Uint8Array(M), du=Math.min(0.05,m/50), steps=120;
  for(let st=0;st<=steps;st++){
    const phi=gp*st/steps;                    // one tooth is one pitch, and a whole cycle
    for(let u=-chord;u<=chord;u+=du){
      if(!solid(u,phi))continue;
      let d=(u-phi*rp)%p; d=((d%p)+p)%p;
      const c=Math.round(d/p*M), w=Math.max(1,Math.ceil(du/p*M));
      for(let k=c-w;k<=c+w;k++)hit[((k%M)+M)%M]=1;
    }
  }
  let best=0,on=0;
  for(let k=0;k<2*M;k++){ if(hit[k%M]){ best=Math.max(best,on); on=0; } else on++; }
  best=Math.max(best,on);
  const tooth=Math.min(p-0.4,best/M*p);
  memo[key]=Math.max(0.4,p-tooth+Math.max(0,sp.fit));
  return memo[key];
}
BRD_GEN.crownrack=(g)=>{
  const sp=gearSpec(g,1);
  const W=sp.W, H=sp.H, p=sp.pitch;
  const slot=Math.min(p-Math.max(0.8,sp.m*0.3),gearCrownRackSlot(sp));
  const band=Math.min(H-2,sp.ply+2*sp.cl);
  const subs=[bsub([bnode(-W/2,-H/2),bnode(W/2,-H/2),bnode(W/2,H/2),bnode(-W/2,H/2)])];
  for(let i=0;i<sp.z;i++){
    const xc=-W/2+p/2+i*p;
    subs.push(bsub([bnode(xc-slot/2,-band/2),bnode(xc+slot/2,-band/2),
                    bnode(xc+slot/2,band/2),bnode(xc-slot/2,band/2)]));
  }
  return subs;
};
return BRD_GEN;
})();

/* ---------- The Shapes menu ---------- */
/* One rail button opens a tile picker: the four drag-to-draw tools first, then FORMAthing's generated shapes in its
   own groups, then Documents (page, card and envelope sizes). A tile adds the shape at its usual size in the middle
   of what is on screen, as an ordinary path the node, corner and contour tools can take apart. */
const DZ_SH_DRAW = [['rect', 'Rectangle', 'Drag to draw a rectangle (R)'], ['ellipse', 'Ellipse', 'Drag to draw a circle or ellipse (E)'], ['poly', 'Polygon', 'Drag to draw a polygon'], ['star', 'Star', 'Drag to draw a star']];
const DZ_SHAPES = [
  ['Basic', [['rect', 'Rectangle', 200, 140], ['roundrect', 'Rounded', 200, 140, { r: 28 }], ['ellipse', 'Ellipse', 180, 180], ['ngon', 'Polygon', 180, 180, { sides: 6 }], ['triangle', 'Triangle', 180, 160, { apex: 0.5 }], ['diamond', 'Diamond', 160, 200], ['trapezoid', 'Trapezoid', 200, 140, { top: 0.6 }], ['lshape', 'L-shape', 180, 180, { armW: 0.38, armH: 0.38 }], ['capsule', 'Capsule', 220, 110], ['cross', 'Cross', 180, 180, { arm: 0.34 }], ['arrow', 'Arrow', 220, 140, { shaft: 0.45, head: 0.45 }]]],
  ['Stars and curves', [['star', 'Star', 180, 180, { points: 5, inner: 0.45 }], ['dstar', 'Double star', 180, 180, { points: 6, outer2: 0.72, inner: 0.4 }], ['sqstar', 'Square star', 180, 180, { points: 4, inner: 0.62 }], ['arc', 'Pie', 180, 180, { from: -90, sweep: 270 }], ['ring', 'Ring', 180, 180, { inner: 0.6 }], ['segment', 'Segment', 180, 180, { cut: 0.5 }], ['crescent', 'Crescent', 180, 180, { thick: 0.45, horn: 40 }], ['spiral', 'Spiral', 180, 180, { turns: 3, hole: 0.08 }]]],
  ['Pictures', [['tear', 'Teardrop', 150, 200], ['heart', 'Heart', 180, 170], ['cloud', 'Cloud', 220, 140, { bumps: 9 }], ['callout', 'Speech', 200, 150, { r: 22, tail: 0.26, at: 0.3 }]]],
  ['Gears and motion', [['gear', 'Gear', 104, 104, { teeth: 24, bore: 6, spokes: 0, fit: 0.2 }, 'Spur gear: 24 involute teeth at module 4, 6 mm bore, 0.2 mm fit'], ['gearint', 'Ring gear', 170, 170, { teeth: 36, rim: 8, fit: 0.2 }, 'Internal ring gear: 36 teeth at module 4, for a planetary set'], ['rack', 'Rack', 201.06, 30, { teeth: 16, fit: 0.2 }, 'Rack: 16 teeth at module 4, turning becomes travel'], ['crown', 'Crown gear', 211.2, 211.2, { teeth: 48, pz: 16, ply: 6, bore: 6, fit: 0.2 }, 'Crown gear: slots that take a 16 tooth pinion stood on edge, for 6 mm stock'], ['crownrack', 'Flat rack', 251.33, 24, { teeth: 20, pz: 16, ply: 6, fit: 0.2 }, 'Flat rack: a slotted bar a pinion stood on edge drives along, for 6 mm stock'], ['ratchet', 'Ratchet', 120, 120, { teeth: 24, bore: 5, depth: 0.14, lean: 8 }, 'Ratchet wheel: turns one way and locks the other'], ['pawl', 'Pawl', 70, 14, { bore: 5 }, 'Pawl: the arm that drops into a ratchet, with a pivot and a band hole']]]];
const DZ_DOCS = [['Pages', [['A0', 841, 1189], ['A1', 594, 841], ['A2', 420, 594], ['A3', 297, 420], ['A4', 210, 297], ['A5', 148, 210], ['A6', 105, 148], ['A7', 74, 105]]],
  ['Cards', [['Business card', 90, 50], ['ID-1 card', 85.6, 53.98], ['US card', 88.9, 50.8], ['JP card', 91, 55], ['Square card', 55, 55], ['Bookmark', 55, 180]]],
  ['Flyers and folds', [['DL flyer', 99, 210], ['A4 trifold', 297, 210], ['A5 trifold', 210, 148], ['A3 bifold', 420, 297]]],
  ['Envelopes', [['C4', 229, 324], ['C5', 162, 229], ['C6', 114, 162], ['DL', 110, 220]]],
  ['US sizes', [['Letter', 215.9, 279.4], ['Legal', 215.9, 355.6], ['Tabloid', 279.4, 431.8]]],
  ['Posters', [['B2', 500, 707], ['B1', 707, 1000], ['B0', 1000, 1414]]]];
const dzDocOpt = () => { try { return Object.assign({ orient: 'nat', round: false, r: 3 }, JSON.parse(localStorage.getItem('scs_dz_doc') || '{}')); } catch { return { orient: 'nat', round: false, r: 3 }; } };
const dzDocWH = (w, h, o) => (o.orient === 'port' && w > h) || (o.orient === 'land' && h > w) ? [h, w] : [w, h];
const DZ_SH_T = { corner: 0, smooth: 1, sym: 2 };
const dzShFind = (id) => { for (const [, L] of DZ_SHAPES) { const s = L.find(x => x[0] === id); if (s) return s; } return null; };

/* FORMAthing nodes (centred on 0,0, handles relative) as ScS subs (absolute, handles absolute). */
function dzShSubs(type, w, h, opt, cx, cy) {
  const g = Object.assign({ type, w, h }, opt || {}), out = DZ_SHAPE_GEN[type](g) || [], R = (v) => Math.round(v * 1e4) / 1e4;
  return out.filter(s => s.nodes.length > 1).map(s => ({ z: s.closed !== false, p: s.nodes.map(q => N(R(cx + q.x), R(cy + q.y), R(cx + q.x + q.ix), R(cy + q.y + q.iy), R(cx + q.x + q.ox), R(cy + q.y + q.oy), DZ_SH_T[q.t] || 0)) }));
}
/* Tile pictures, drawn from the generators themselves, worked out once. */
let dzShThumbs = null;
function dzShThumb(subs) { const b = dzSubsBox(subs), k = 18 / Math.max(b.w, b.h, 1e-6);
  const f = dzMapSubs(subs, (x, y) => [12 + (x - b.x - b.w / 2) * k, 12 + (y - b.y - b.h / 2) * k]);
  return `<svg viewBox="0 0 24 24"><path d="${dzPathD(f)}" fill-rule="evenodd"/></svg>`; }
function dzShapePop(S) {
  if (!dzShThumbs) { dzShThumbs = {}; for (const [, L] of DZ_SHAPES) for (const [id, , w, h, o] of L) { try { dzShThumbs[id] = dzShThumb(dzShSubs(id, w, h, o, 0, 0)); } catch { dzShThumbs[id] = ''; } } }
  const D = dzDocOpt(), T = (a, b) => `<div class="dz-shg">${a}</div><div class="dz-tiles">${b}</div>`;
  const seg = (v, l, t) => `<button type="button" class="dz-tb ${D.orient === v ? 'on' : ''}" data-shopt="orient:${v}" data-tip="${t}">${l}</button>`;
  let h = T('Draw', DZ_SH_DRAW.map(([k, l, t]) => `<button type="button" class="dz-tile dz-tool ${S.tool === k ? 'on' : ''}" data-tool="${k}" data-tip="${t}">${DZ_TOOLS.find(x => x[0] === k)?.[2] ? `<svg viewBox="0 0 24 24">${DZ_TOOLS.find(x => x[0] === k)[2]}</svg>` : ''}<span>${l}</span></button>`).join(''));
  for (const [gn, L] of DZ_SHAPES) h += T(gn, L.map(([id, l, w, hh, , tip]) => `<button type="button" class="dz-tile" data-shp="${id}" data-tip="${esc(tip || `Add a ${l.toLowerCase()}, ${w} × ${hh} mm`)}">${dzShThumbs[id]}<span>${l}</span></button>`).join(''));
  h += `<div class="dz-shg">Documents</div><div class="dz-shopts">${seg('nat', 'As listed', 'Each size the way it is normally quoted: A4 upright, a business card on its side')}${seg('port', 'Tall', 'Every size upright')}${seg('land', 'Wide', 'Every size on its side')}
    <button type="button" class="dz-tb ${D.round ? 'on' : ''}" data-shopt="round" data-tip="Add them with rounded corners">${D.round ? 'Rounded' : 'Square'}</button>
    <span class="dz-num" data-tip="Corner radius in mm"><span>R</span><input type="number" id="dz-shr" min="0" step="0.5" value="${D.r}" ${D.round ? '' : 'disabled'}></span></div>`;
  for (const [gn, L] of DZ_DOCS) h += `<div class="dz-shsub">${gn}</div><div class="dz-tiles">${L.map(([n, w, hh]) => { const [a, b] = dzDocWH(w, hh, D), k = 19 / Math.max(a, b), W = Math.max(3, a * k), H = Math.max(3, b * k);
    return `<button type="button" class="dz-tile" data-shdoc="${esc(n)}" data-tip="${esc(`${n}: ${a} × ${b} mm`)}"><svg viewBox="0 0 24 24"><rect x="${r2((24 - W) / 2)}" y="${r2((24 - H) / 2)}" width="${r2(W)}" height="${r2(H)}" rx="${D.round ? r2(Math.min(W, H) * 0.12) : 0}"/></svg><span>${esc(n)}</span><small>${a}×${b}</small></button>`; }).join('')}</div>`;
  return h;
}
function dzShapeRail(S) { const on = DZ_SH_DRAW.some(x => x[0] === S.tool);
  return `<details class="dz-menu dz-shmenu"><summary class="dz-ib dz-shbtn ${on ? 'on' : ''}" data-tip="Shapes: rectangles, stars, gears and page sizes" aria-label="Shapes"><svg viewBox="0 0 24 24"><rect x="3" y="12" width="9" height="9" rx="1"/><circle cx="16.5" cy="7.5" r="4.5"/><path d="M5 9l3-6 3 6z"/></svg></summary><div class="dz-pop dz-shpop" id="dz-shpop"></div></details>`; }
/* Where a new shape goes: the middle of what is on screen, kept on the sheet, and no bigger than the sheet. */
function dzShapeAdd(S, subsAt, w, h, name) {
  const v = S.view, W = S.rec.sheet_w, H = S.rec.sheet_h, k = Math.min(1, (W * 0.9) / w, (H * 0.9) / h), sw = w * k, sh = h * k;
  const cx = Math.max(sw / 2, Math.min(W - sw / 2, v.x + v.w / 2)), cy = Math.max(sh / 2, Math.min(H - sh / 2, v.y + v.h / 2));
  const subs = subsAt(sw, sh, r2(cx), r2(cy)); if (!subs.length) return toast('That shape came out empty');
  const o = { id: dzId(), t: 'path', c: S.colour, name }; dzSetSubs(o, subs); S._addDrawn(o); S._setTool('select');
  toast(`${name} · ${r2(o.w)} × ${r2(o.h)} mm${k < 1 ? ' (shrunk to fit the sheet)' : ''}`, 2200);
}
/* Clicks inside the Shapes menu. True when handled. */
function dzShapeClick(S, e) {
  const m = e.target.closest('.dz-shmenu'); if (!m) return false;
  if (e.target.closest('summary')) { if (!m.open) $('#dz-shpop', S.el).innerHTML = dzShapePop(S); return false; }
  const ro = !!S.rec.ghost, t = e.target.closest('[data-tool]'); if (t) { m.open = false; return false; }
  const op = e.target.closest('[data-shopt]'); if (op) { const D = dzDocOpt(), [k, v] = op.dataset.shopt.split(':'); if (k === 'round') D.round = !D.round; else D[k] = v;
    localStorage.setItem('scs_dz_doc', JSON.stringify(D)); $('#dz-shpop', S.el).innerHTML = dzShapePop(S); return true; }
  const sp = e.target.closest('[data-shp]'), dc = e.target.closest('[data-shdoc]'); if (!sp && !dc) return true;
  m.open = false; if (ro) return true;
  if (sp) { const [id, l, w, h, o] = dzShFind(sp.dataset.shp); dzShapeAdd(S, (sw, sh, cx, cy) => dzShSubs(id, sw, sh, o, cx, cy), w, h, l); return true; }
  for (const [, L] of DZ_DOCS) { const d = L.find(x => x[0] === dc.dataset.shdoc); if (!d) continue; const D = dzDocOpt(), [w, h] = dzDocWH(d[1], d[2], D);
    dzShapeAdd(S, (sw, sh, cx, cy) => { const r = Math.max(0, Math.min(Math.min(sw, sh) / 2, +D.r || 0)); return D.round && r > 0 ? dzShSubs('roundrect', sw, sh, { r }, cx, cy) : dzShSubs('rect', sw, sh, null, cx, cy); }, w, h, d[0]); }
  return true;
}
function dzShapeInput(S, e) { if (e.target.id !== 'dz-shr') return false; const D = dzDocOpt(); D.r = Math.max(0, +e.target.value || 0); localStorage.setItem('scs_dz_doc', JSON.stringify(D)); return true; }
