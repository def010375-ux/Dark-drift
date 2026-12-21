import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';
import {GLTFLoader} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js/+esm';

export async function start(){
  const res=await fetch('./maps/nyc.glb.gz');
  if(!res.ok)throw new Error('нет файла maps/nyc.glb.gz');
  let data=await res.arrayBuffer();
  const head=new Uint8Array(data,0,2);
  if(head[0]===31&&head[1]===139)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const gltf=await new GLTFLoader().parseAsync(data,'');
  const {colliders,spawn,bounds}=gltf.scene.userData;
  const low=(navigator.deviceMemory||4)<=4;
  const renderer=new T.WebGLRenderer({antialias:!low,powerPreference:'high-performance'});
  renderer.setPixelRatio(low?1:Math.min(devicePixelRatio,1.75));
  const scene=new T.Scene();scene.background=new T.Color(0x8fb1d6);
  scene.fog=new T.Fog(0x8fb1d6,150,low?350:650);
  const camera=new T.PerspectiveCamera(65,1,.5,low?360:900);
  const sun=new T.DirectionalLight(0xfff0dd,2.2);sun.position.set(80,200,60);
  scene.add(new T.HemisphereLight(0xcfe0ff,0x555050,1.8),sun,gltf.scene);
  gltf.scene.traverse(o=>{if(o.material){o.material.metalness=Math.min(o.material.metalness,.2);if(low)o.material.normalMap=null}});

  const car=new T.Group();
  const box=(w,h,d,y,z,c)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color:c,roughness:.4}));m.position.set(0,y,z);car.add(m)};
  box(1.9,.6,4.3,.65,0,0xc8341f);box(1.7,.55,2,1.2,-.3,0x10151c);box(2,.45,.8,.3,1.35,0x08090a);box(2,.45,.8,.3,-1.35,0x08090a);
  scene.add(car);

  const css=document.createElement('style');
  css.textContent='body{margin:0;overflow:hidden;touch-action:none}canvas{display:block}.c{position:fixed;width:76px;height:76px;border-radius:50%;border:1px solid #fff7;background:#0008;color:#fff;font:700 22px system-ui;user-select:none;touch-action:none}';
  document.head.append(css);document.body.replaceChildren(renderer.domElement);
  const keys={};
  const button=(text,key,pos)=>{const b=document.createElement('button');b.className='c';b.textContent=text;b.style.cssText=pos;
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[key]=1};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys[key]=0;document.body.append(b);return b};
  button('◀','ArrowLeft','left:16px;bottom:24px');button('▶','ArrowRight','left:104px;bottom:24px');
  button('▲','ArrowUp','right:16px;bottom:110px');button('▼','ArrowDown','right:104px;bottom:24px');
  button('☰','',"left:12px;top:12px;width:48px;height:48px").onclick=()=>location.reload();
  addEventListener('keydown',e=>keys[e.code]=1);addEventListener('keyup',e=>keys[e.code]=0);
  addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
  const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};
  addEventListener('resize',resize);resize();

  let x=spawn[0],z=spawn[2],yaw=0,v=0,last=performance.now();
  const R=1.3;
  const hit=(px,pz)=>px<bounds[0]||pz<bounds[1]||px>bounds[2]||pz>bounds[3]||colliders.some(b=>px>b[0]-R&&px<b[2]+R&&pz>b[1]-R&&pz<b[3]+R);
  const down=(a,b)=>keys[a]||keys[b]?1:0;
  const want=new T.Vector3();
  renderer.setAnimationLoop(now=>{
    const dt=Math.min((now-last)/1000,.05);last=now;
    const gas=down('ArrowUp','KeyW'),brake=down('ArrowDown','KeyS');
    v+=(gas*14-brake*(v>0?26:8))*dt;
    v*=Math.exp(-(gas||brake?.25:.9)*dt);
    v=T.MathUtils.clamp(v,-8,36);
    yaw+=(down('ArrowLeft','KeyA')-down('ArrowRight','KeyD'))*dt*1.9*T.MathUtils.clamp(v/10,-1,1);
    // подшаги, чтобы не проскакивать сквозь стены
    for(let i=0;i<4;i++){
      const nx=x+Math.sin(yaw)*v*dt/4,nz=z+Math.cos(yaw)*v*dt/4;
      if(!hit(nx,nz)){x=nx;z=nz}else if(!hit(nx,z)){x=nx;v*=.93}else if(!hit(x,nz)){z=nz;v*=.93}else{v*=-.25;break}
    }
    car.position.set(x,spawn[1],z);car.rotation.y=yaw;
    want.set(x-Math.sin(yaw)*10,spawn[1]+4.5,z-Math.cos(yaw)*10);
    if(!camera.userData.ready){camera.position.copy(want);camera.userData.ready=1}
    camera.position.lerp(want,1-Math.exp(-6*dt));camera.lookAt(x,spawn[1]+1.5,z);
    renderer.render(scene,camera);
  });
}
