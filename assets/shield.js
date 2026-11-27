/* A small offline mesh viewer. The reflection map represents the studio lights. */
(() => {
  'use strict';
  const canvas = document.getElementById('object-view');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', {alpha:true});
  const buffer = document.createElement('canvas');
  const paint = buffer.getContext('2d', {alpha:true});
  const tau = Math.PI * 2;
  const clamp = (a,lo,hi) => Math.min(hi, Math.max(lo,a));
  const normalized = (x,y,z) => {
    const d = Math.hypot(x,y,z) || 1;
    return [x/d,y/d,z/d];
  };
  const mix = (a,b,t) => a + (b-a)*t;
  const smooth = (a,b,v) => {const t=clamp((v-a)/(b-a),0,1); return t*t*(3-2*t);};
  const mesh = () => ({points:[],faces:[]});
  function vertex(m,p,n) { m.points.push([...p,...n]); return m.points.length-1; }
  const face = (m,a,b,c,mat) => m.faces.push([a,b,c,mat]);
  function strip(m,a,b,mat) {
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      face(m,a[i],a[j],b[j],mat); face(m,a[i],b[j],b[i],mat);
    }
  }
  const rounded = (w,h,r,n=10) => {
    const pts=[];
    for(let k=0;k<4;k++) {
      const sx=k===0||k===3?1:-1, sy=k<2?1:-1;
      for(let i=0;i<=n;i++){
        const a=(k+i/n)*Math.PI/2;
        pts.push([sx*(w/2-r)+r*Math.cos(a),sy*(h/2-r)+r*Math.sin(a)]);
      }
    }
    return pts;
  };
  const area = p => p.reduce((s,v,i)=>s+v[0]*p[(i+1)%p.length][1]-v[1]*p[(i+1)%p.length][0],0);
  const cross = (a,b,c) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function fill(m,p,ring,mat) {
    const ids=p.map((_,i)=>i);
    let safety=p.length*p.length;
    while(ids.length>2 && safety-->0) {
      let found=false;
      for(let i=0;i<ids.length;i++){
        const a=ids[(i+ids.length-1)%ids.length],b=ids[i],c=ids[(i+1)%ids.length];
        if(cross(p[a],p[b],p[c])<0.00000001) continue;
        if(ids.some(k=>k!==a&&k!==b&&k!==c&&cross(p[a],p[b],p[k])>=0&&cross(p[b],p[c],p[k])>=0&&cross(p[c],p[a],p[k])>=0)) continue;
        face(m,ring[a],ring[b],ring[c],mat); ids.splice(i,1); found=true; break;
      }
      if(!found) break;
    }
  }
  function solid(m,poly,x,y,z,depth,bevel,mat,edge=mat) {
    const p=area(poly)<0?[...poly].reverse():poly;
    const normals=p.map((v,i)=>{
      const a=p[(i+p.length-1)%p.length], b=p[(i+1)%p.length];
      const n1=normalized(v[1]-a[1],a[0]-v[0],0), n2=normalized(b[1]-v[1],v[0]-b[0],0);
      const n=normalized(n1[0]+n2[0],n1[1]+n2[1],0);
      return [n[0],n[1],1/Math.max(.48,n[0]*n1[0]+n[1]*n1[1])];
    });
    let prev=null;
    const specs=[];
    for(let i=0;i<=5;i++){ const a=(1-i/5)*Math.PI/2; specs.push([-(1-Math.cos(a))*bevel,-depth/2+(1-Math.sin(a))*bevel,Math.cos(a),-Math.sin(a)]); }
    for(let i=0;i<=5;i++){ const a=i/5*Math.PI/2; specs.push([-(1-Math.cos(a))*bevel,depth/2-(1-Math.sin(a))*bevel,Math.cos(a),Math.sin(a)]); }
    for(let s=0;s<specs.length;s++){
      const [d,sz,k,nz]=specs[s];
      const xy=p.map((v,i)=>[x+v[0]+d*normals[i][0]*normals[i][2],y+v[1]+d*normals[i][1]*normals[i][2]]);
      const ring=xy.map((v,i)=>vertex(m,[...v,z+sz],[normals[i][0]*k,normals[i][1]*k,nz]));
      if(prev) strip(m,prev,ring,edge);
      if(s===0||s===specs.length-1) fill(m,xy,ring,mat);
      prev=ring;
    }
  }
  // Rotationally machined components, with an optional axis along the shackle.
  function lathe(m,x,y,z,profile,axis='z',segments=96) {
    const orient=(a,b,c)=>axis==='y'?[a,c,-b]:[a,b,c];
    for(let i=1;i<profile.length;i++){
      const [ra,za]=profile[i-1], [rb,zb,mat]=profile[i];
      const len=Math.hypot(rb-ra,zb-za)||1, nr=(zb-za)/len, nz=(ra-rb)/len;
      const rows=[[],[]];
      for(let j=0;j<segments;j++){
        const a=j*tau/segments, c=Math.cos(a),s=Math.sin(a);
        const normal=orient(nr*c,nr*s,nz);
        for(const [k,r,h] of [[0,ra,za],[1,rb,zb]]){
          const v=orient(r*c,r*s,h);
          rows[k].push(vertex(m,[v[0]+x,v[1]+y,v[2]+z],normal));
        }
      }
      strip(m,rows[0],rows[1],mat);
    }
  }
  function shackle(m) {
    const curve=[[-.72,.27,0,1],[-.72,.88,0,1]];
    for(let i=1;i<=58;i++){
      const a=Math.PI-i*Math.PI/58;
      curve.push([.72*Math.cos(a),.88+.72*Math.sin(a),Math.sin(a),-Math.cos(a)]);
    }
    curve.push([.72,.27,0,-1]);
    let prev;
    for(const [x,y,dx,dy] of curve){
      const ring=[];
      for(let i=0;i<40;i++){
        const a=tau*i/40, n=[dy*Math.cos(a),-dx*Math.cos(a),Math.sin(a)];
        ring.push(vertex(m,[x+.188*n[0],y+.188*n[1],.188*n[2]],n));
      }
      if(prev) strip(m,prev,ring,0);
      prev=ring;
    }
  }
  function lock() {
    const m=mesh(), body=rounded(2.26,1.57,.26,12), cy=-.46;
    shackle(m);
    solid(m,body,0,cy,-.02,.88,.115,1,1);
    // Shell seams and polished front lip.
    solid(m,rounded(2.257,1.566,.26),0,cy,-.235,.023,.006,3);
    solid(m,rounded(2.237,1.55,.255),0,cy,.286,.023,.006,3);
    solid(m,rounded(2.15,1.465,.228),0,cy,.411,.05,.022,0);
    solid(m,rounded(2.122,1.439,.216),0,cy,.433,.037,.017,1);
    for(const x of [-.72,.72]){
      lathe(m,x,.305,0,[[.23,0],[.258,.022,3],[.258,.047,1],[.235,.067,0],[.199,.072,0],[.188,.068,3]],'y',64);
    }
    const dial=[[.542,.446],[.586,.464,3],[.609,.485,0],[.615,.507,0],[.614,.535,1],[.599,.552,0],
      [.567,.567,0],[.55,.562,3],[.54,.563,0],[.532,.578,0],[.508,.588,0],[.501,.582,3],
      [.49,.59,0],[.475,.605,0],[.457,.606,0],[.448,.591,3],[.438,.592,3],[.429,.609,2],
      [.405,.625,2],[.384,.632,2],[.378,.628,5],[.372,.633,2],[.122,.645,2],[0,.646,2]];
    lathe(m,0,cy+.005,0,dial);
    const hole=[];
    for(let i=0;i<=40;i++){
      const a=(-.32+i/40*1.64)*Math.PI;
      hole.push([.106*Math.cos(a),.066+.106*Math.sin(a)]);
    }
    hole.push([-.075,-.177],[.075,-.177]);
    solid(m,hole,0,cy,.65,.016,.006,3,5);
    for(const x of [-.86,.86])for(const off of [-.475,.475]){
      lathe(m,x,cy+off,0,[[.045,.451],[.051,.456,3],[.05,.463,0],[.042,.468,1],[0,.468,1]],'z',24);
      solid(m,rounded(.044,.01,.004,2),x,cy+off,.469,.003,.001,3);
    }
    return m;
  }
  function key(){
    const m=mesh();
    const blade=[[-.23,.15],[.23,.15],[.23,-.47],[.37,-.59],[.37,-.77],[.21,-.83],[.21,-.93],[.33,-1.03],[.33,-1.17],[.17,-1.21],[.17,-1.38],[-.05,-1.56],[-.23,-1.36]];
    solid(m,blade,0,-.03,0,.245,.048,0);
    solid(m,rounded(.045,1.29,.022),-.094,-.72,.125,.018,.008,1);
    lathe(m,0,.66,0,[[.37,-.18],[.56,-.18,1],[.636,-.146,0],[.675,-.081,0],[.683,.07,1],[.65,.146,0],[.604,.18,0],[.566,.179,3],[.551,.192,2],[.44,.202,2],[.427,.194,5],[.412,.2,2],[.388,.196,0],[.349,.15,0],[.344,-.13,1],[.37,-.18,0]]);
    solid(m,rounded(.55,.17,.055),0,.035,0,.32,.04,1,0);
    return m;
  }
  function shield(){
    const m=mesh(), profile=[[-1.02,.92],[-.67,.997],[0,1.29],[.67,.997],[1.02,.92],[1.017,.17],[.98,-.22],[.86,-.55],[.64,-.9],[.34,-1.17],[0,-1.39],[-.34,-1.17],[-.64,-.9],[-.86,-.55],[-.98,-.22],[-1.017,.17]];
    const scaled=s=>profile.map(v=>[v[0]*s,v[1]*s]);
    solid(m,profile,0,0,0,.39,.105,1,0);
    solid(m,scaled(.92),0,0,.183,.115,.046,0);
    solid(m,scaled(.856),0,0,.238,.09,.04,3,1);
    solid(m,scaled(.803),0,0,.28,.07,.032,2,2);
    const tick=[[-.49,.015],[-.352,.157],[-.126,-.065],[.376,.439],[.529,.282],[-.124,-.371]];
    solid(m,tick,0,0,.337,.079,.029,0,1);
    return m;
  }
  const builders=[lock,key,shield],models=[lock(),null,shield()];
  // A softly lit studio with dark flags and long rectangular strip lights.
  function environment(x,y,z){
    const ground=smooth(-.12,-.66,y);
    let l=.13+.1*y + .24*ground;
    l+=.19*Math.exp(-16*(y+.14)*(y+.14));
    l+=.17*Math.max(0,-x*.56+y*.62+z*.53);
    const panel=(nx,ny,nz,ax,ay,az,w,h,blur,light)=>{
      const depth=x*nx+y*ny+z*nz;
      if(depth<=0) return;
      const ux=ny*az-nz*ay,uy=nz*ax-nx*az,uz=nx*ay-ny*ax;
      const u=Math.abs((x*ax+y*ay+z*az)/depth);
      const v=Math.abs((x*ux+y*uy+z*uz)/depth);
      const falloff=.6+.4*Math.exp(-.9*(u*u/(w*w)+v*v/(h*h)));
      l+=light*falloff*(1-smooth(w,w+blur,u))*(1-smooth(h,h+blur,v));
    };
    panel(-.77,.22,.596,.612,0,.791,.47,1.56,.22,1.04);
    panel(.811,.31,.493,.519,0,-.855,.19,1.65,.13,1.0);
    panel(.11,.889,-.445,.97,0,.24,1.22,.49,.26,.9);
    panel(-.53,.13,-.837,.845,0,-.535,.55,.98,.16,.49);
    panel(.08,.29,.954,.997,0,-.084,.58,.105,.115,.3);
    panel(.32,-.04,-.947,-.947,0,-.32,.41,.088,.075,.49);
    return clamp(l,0,1.42);
  }
  const envWidth=512,envHeight=256,envMap=new Float32Array(envWidth*envHeight);
  for(let y=0;y<envHeight;y++){
    const lat=Math.PI*(y/(envHeight-1)-.5),c=Math.cos(lat),s=Math.sin(lat);
    for(let x=0;x<envWidth;x++){
      const a=tau*(x/envWidth-.5);
      envMap[y*envWidth+x]=environment(c*Math.sin(a),s,c*Math.cos(a));
    }
  }
  // Look up the reflection and diffuse lighting by view-space surface normal.
  const size=288, materials=[
    [.69,.705,.71,.99,.075], // polished steel
    [.295,.318,.327,.85,.075], // satin gunmetal
    [.071,.396,.839,.48,.34], // anodized amber
    [.079,.084,.083,.36,.35], // dark recess
    [.5,.51,.515,.8,.1],
    [.031,.231,.518,.42,.30]
  ];
  const shading=materials.map(()=>new Uint32Array(size*size));
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const nx=2*i/(size-1)-1,ny=2*j/(size-1)-1,nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
    const rx=2*nx*nz,ry=2*ny*nz,rz=2*nz*nz-1;
    const ex=clamp(Math.floor((Math.atan2(rx,rz)/tau+.5)*envWidth),0,envWidth-1);
    const ey=clamp(Math.round((Math.asin(clamp(ry,-1,1))/Math.PI+.5)*(envHeight-1)),0,envHeight-1);
    const refl=envMap[ey*envWidth+ex], diffuse=.55+.45*clamp(-.43*nx+.64*ny+.51*nz,0,1);
    for(let k=0;k<materials.length;k++){
      const [r,g,b,s,d]=materials[k],f=(1-nz)**4*.13;
      const value=c=>clamp(Math.round(255*Math.pow(Math.max(0,c*(refl*s+diffuse*d)+f*refl),.76)),0,255);
      shading[k][j*size+i]=(255<<24)|(value(b)<<16)|(value(g)<<8)|value(r);
    }
  }
  const defaults=[[-.51,.23,-.153],[-.48,.13,-.58],[-.43,.16,-.12]];
  let current=2, yaw=defaults[2][0],pitch=defaults[2][1],roll=defaults[2][2];
  let drag, frame=0, idle=0;
  function draw(){
    frame=0;
    const bounds=canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height) return;
    const dpr=clamp(window.devicePixelRatio||1,1.5,1.8);
    const scale=drag?Math.min(1,480/bounds.width):Math.min(dpr,1050/bounds.width);
    const w=Math.max(1,Math.round(bounds.width*scale)),h=Math.max(1,Math.round(bounds.height*scale));
    const dw=Math.round(bounds.width*dpr),dh=Math.round(bounds.height*dpr);
    if(canvas.width!==dw||canvas.height!==dh){ canvas.width=dw; canvas.height=dh; }
    if(buffer.width!==w||buffer.height!==h){ buffer.width=w; buffer.height=h; }
    const bitmap=paint.createImageData(w,h),rgb=new Uint32Array(bitmap.data.buffer),depth=new Float32Array(w*h);
    const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
    const transform=(x,y,z)=>{
      const a=cy*x+sy*z, b=cp*y-sp*(-sy*x+cy*z);
      return [cr*a-sr*b,sr*a+cr*b,sp*y+cp*(-sy*x+cy*z)];
    };
    const zoom=Math.min(w*.312,h*(current===0?.263:current===1?.298:.25));
    const oy=h*(current===0?.514:current===1?.466:.40),ox=w*.5;
    const points=models[current].points.map(p=>{
      const [x,y,z]=transform(p[0],p[1],p[2]),[nx,ny,nz]=transform(p[3],p[4],p[5]), inv=1/(7-z);
      return [ox+x*7*inv*zoom,oy-y*7*inv*zoom,inv,nx,ny,nz,p[0],p[1],p[2]];
    });
    for(const [ia,ib,ic,mat] of models[current].faces){
      const a=points[ia],b=points[ib],c=points[ic];
      const abx=b[0]-a[0],aby=b[1]-a[1],acx=c[0]-a[0],acy=c[1]-a[1],det=abx*acy-aby*acx;
      if(Math.abs(det)<.00002) continue;
      const s=1/det, dx1=acy*s,dy1=-acx*s,dx2=-aby*s,dy2=abx*s;
      const x0=Math.max(0,Math.ceil(Math.min(a[0],b[0],c[0])-.5)),x1=Math.min(w-1,Math.floor(Math.max(a[0],b[0],c[0])-.5));
      const y0=Math.max(0,Math.ceil(Math.min(a[1],b[1],c[1])-.5)),y1=Math.min(h-1,Math.floor(Math.max(a[1],b[1],c[1])-.5));
      const material=shading[mat];
      for(let y=y0;y<=y1;y++){
        let u=(x0+.5-a[0])*dx1+(y+.5-a[1])*dy1, v=(x0+.5-a[0])*dx2+(y+.5-a[1])*dy2;
        for(let x=x0;x<=x1;x++,u+=dx1,v+=dx2){
          if(u<-.000002||v<-.000002||u+v>1.000002) continue;
          const t=1-u-v,index=y*w+x,z=t*a[2]+u*b[2]+v*c[2];
          if(z<=depth[index]) continue;
          depth[index]=z;
          let nx=t*a[3]+u*b[3]+v*c[3],ny=t*a[4]+u*b[4]+v*c[4];
          const nz=t*a[5]+u*b[5]+v*c[5];
          const lx=t*a[6]+u*b[6]+v*c[6],ly=t*a[7]+u*b[7]+v*c[7],lz=t*a[8]+u*b[8]+v*c[8];
          const screenX=(x-ox)/zoom,screenY=(oy-y)/zoom;
          // Perspective changes the reflection across a flat plate. A slight crown
          // in the stamped front shell catches the softbox at each rounded shoulder.
          nx+=screenX*.09; ny+=screenY*.09;
          let occlusion=1,grain=0;
          if(current===0&&mat===1&&lz>.443){
            nx+=.058*lx;ny+=.065*(ly+.46);
            const rd=Math.hypot(lx-.018,ly+.479);
            occlusion*=.62+.38*smooth(.585,.705,rd);
            grain=1.1*Math.sin(ly*954+.18*Math.sin(lx*28))+.6*Math.sin(ly*547+lx*8);
          }
          if(current===0&&mat===2){
            const rd=Math.hypot(lx,ly+.455);
            nx+=lx*.2;ny+=(ly+.455)*.2;
            grain=2*Math.sin(rd*1350);
          }
          if(current===2&&mat===2){nx+=lx*.13;ny+=ly*.12;}
          const length=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1);
          const fx=clamp((nx*length+1)*(size-1)/2,0,size-1.001),fy=clamp((ny*length+1)*(size-1)/2,0,size-1.001);
          const tx=fx|0,ty=fy|0,cell=ty*size+tx;
          const c0=material[cell],c1=material[cell+1],c2=material[cell+size],c3=material[cell+size+1],ux=fx-tx,uy=fy-ty;
          const channel=shift=>mix(mix((c0>>>shift)&255,(c1>>>shift)&255,ux),mix((c2>>>shift)&255,(c3>>>shift)&255,ux),uy);
          // Fine variations in the machined finish follow the screen-space grain.
          const noise=grain+((Math.imul(x+1,4139)^Math.imul(y+1,71261))>>>3)%3-1;
          const r=clamp(channel(0)*occlusion+noise,0,255),g=clamp(channel(8)*occlusion+noise,0,255),bColor=clamp(channel(16)*occlusion+noise,0,255);
          rgb[index]=(255<<24)|(bColor<<16)|(g<<8)|r;
        }
      }
    }
    paint.putImageData(bitmap,0,0);
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,dw,dh);
    ctx.save();
    ctx.translate(dw*.51,dh*.899);
    ctx.scale(zoom*1.62*dw/w,zoom*.177*dh/h);
    const halo=ctx.createRadialGradient(0,0,.02,0,0,1);
    halo.addColorStop(0,'rgba(28,31,29,.23)');halo.addColorStop(.34,'rgba(46,46,37,.14)');halo.addColorStop(.73,'rgba(60,58,48,.045)');halo.addColorStop(1,'rgba(60,58,48,0)');
    ctx.fillStyle=halo;ctx.fillRect(-1,-1,2,2);ctx.restore();
    ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(buffer,0,0,dw,dh);
  }
  function request(){if(!frame) frame=requestAnimationFrame(draw);}
  window.setAtlasModel=index=>{
    if(!Number.isInteger(index)||index<0||index>=builders.length) return;
    if(!models[index])models[index]=builders[index]();
    current=index; [yaw,pitch,roll]=defaults[index]; drag=null; request();
  };
  canvas.tabIndex=0;
  canvas.style.touchAction='pan-y';
  canvas.style.cursor='grab';
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||drag) return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}; canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';
  });
  canvas.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    yaw=drag.yaw+(e.clientX-drag.x)*.012;
    pitch=clamp(drag.pitch+(e.clientY-drag.y)*.009,-1.15,1.15);request();
  });
  function release(e){if(!drag||e.pointerId!==drag.id)return;drag=null;canvas.style.cursor='grab';request();}
  canvas.addEventListener('pointerup',release);canvas.addEventListener('pointercancel',release);canvas.addEventListener('lostpointercapture',release);
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home') [yaw,pitch,roll]=defaults[current];
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')yaw+=e.key==='ArrowLeft'?-.14:.14;
    else pitch=clamp(pitch+(e.key==='ArrowUp'?.12:-.12),-1.15,1.15);
    request();
  });
  if('ResizeObserver' in window)new ResizeObserver(()=>{clearTimeout(idle);idle=setTimeout(request,35);}).observe(canvas);
  else window.addEventListener('resize',request);
  request();
})();

