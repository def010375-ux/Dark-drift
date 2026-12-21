import * as T from 'https://cdn.jsdelivr.net/npm/three@0.160.0/+esm';
import {GLTFLoader} from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js/+esm';

export async function start(){
  const res=await fetch('./maps/nyc.bin');
  if(!res.ok)throw new Error('нет файла maps/nyc.bin');
  let data=await res.arrayBuffer();
  const head=new Uint8Array(data,0,2);
  if(head[0]===31&&head[1]===139)data=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const gltf=await new GLTFLoader().parseAsync(data,'');
  const {colliders,spawn,bounds}=gltf.scene.userData;
  const low=(navigator.deviceMemory||4)<=4;
  const renderer=new T.WebGLRenderer({antialias:!low,powerPreference:'high-performance'});
  renderer.setPixelRatio(low?1:Math.min(devicePixelRatio,1.75));
  const scene=new T.Scene();scene.background=new T.Color(0x0b0e14);
  scene.fog=new T.Fog(0x0b0e14,15,low?180:280);
  const camera=new T.PerspectiveCamera(68,1,.3,300);
  const moon=new T.DirectionalLight(0x9fb4d8,.5);moon.position.set(80,200,60);
  scene.add(new T.HemisphereLight(0x8fa3c8,0x2a2622,.8),moon,gltf.scene);
  // пересчёт границ: без этого части города отсекаются как невидимые
  gltf.scene.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingBox();o.geometry.computeBoundingSphere();o.material.metalness=Math.min(o.material.metalness,.2);if(low)o.material.normalMap=null}});

  const lamp=new T.SpotLight(0xffd9a0,5,90,.6,.7,0);scene.add(lamp,lamp.target);
  const N=low?600:1400,sp=new Float32Array(N*3);
  for(let i=0;i<N*3;i++)sp[i]=Math.random()*(i%3===1?12:40);
  const flakes=new T.BufferGeometry();flakes.setAttribute('position',new T.BufferAttribute(sp,3));
  const snow=new T.Points(flakes,new T.PointsMaterial({color:0xc8d2e0,size:.06}));snow.frustumCulled=false;scene.add(snow);

  const css=document.createElement('style');
  css.textContent='body{margin:0;overflow:hidden;touch-action:none;background:#000}canvas{display:block}.c{position:fixed;width:76px;height:76px;border-radius:18px;border:1px solid #fff4;background:#0008;color:#fff;font:700 22px system-ui;user-select:none;touch-action:none}#spd{position:fixed;left:24px;bottom:118px;color:#fff;font:300 34px system-ui}';
  const hud=document.createElement('div');hud.id='spd';
  document.head.append(css);document.body.replaceChildren(renderer.domElement,hud);
  const keys={};
  const button=(text,key,pos)=>{const b=document.createElement('button');b.className='c';b.textContent=text;b.style.cssText=pos;
    b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[key]=1};
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>keys[key]=0;document.body.append(b);return b};
  button('◀','ArrowLeft','left:16px;bottom:24px');button('▶','ArrowRight','left:104px;bottom:24px');
  button('▲','ArrowUp','right:16px;bottom:110px');button('▼','ArrowDown','right:104px;bottom:24px');
  button('☰','','left:12px;top:12px;width:48px;height:48px').onclick=()=>location.reload();
  addEventListener('keydown',e=>keys[e.code]=1);addEventListener('keyup',e=>keys[e.code]=0);
  addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
  const resize=()=>{renderer.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()};
  addEventListener('resize',resize);resize();

  let x=spawn[0],z=spawn[2],yaw=0,v=0,last=performance.now();
  const R=1.3,y=spawn[1];
  const hit=(px,pz)=>px<bounds[0]||pz<bounds[1]||px>bounds[2]||pz>bounds[3]||colliders.some(b=>px>b[0]-R&&px<b[2]+R&&pz>b[1]-R&&pz<b[3]+R);
  const down=(a,b)=>keys[a]||keys[b]?1:0;
  renderer.setAnimationLoop(now=>{
    const dt=Math.min((now-last)/1000,.05);last=now;
    const gas=down('ArrowUp','KeyW'),brake=down('ArrowDown','KeyS');
    v+=(gas*14-brake*(v>0?26:8))*dt;
    v*=Math.exp(-(gas||brake?.25:.9)*dt);
    v=T.MathUtils.clamp(v,-8,36);
    yaw+=(down('ArrowLeft','KeyA')-down('ArrowRight','KeyD'))*dt*1.9*T.MathUtils.clamp(v/10,-1,1);
    const ox=x,oz=z;
    for(let i=0;i<4;i++){
      const nx=x+Math.sin(yaw)*v*dt/4,nz=z+Math.cos(yaw)*v*dt/4;
      if(!hit(nx,nz)){x=nx;z=nz}else if(!hit(nx,z)){x=nx;v*=.93}else if(!hit(x,nz)){z=nz;v*=.93}else{v*=-.25;break}
    }
    const fx=Math.sin(yaw),fz=Math.cos(yaw);
    camera.position.set(x,y+1.3,z);camera.lookAt(x+fx*10,y+1.15,z+fz*10);
    lamp.position.set(x,y+1,z);lamp.target.position.set(x+fx*20,y,z+fz*20);
    for(let i=0;i<N*3;i+=3){
      sp[i]=(sp[i]-(x-ox)+40)%40;sp[i+1]=(sp[i+1]-2*dt+12)%12;sp[i+2]=(sp[i+2]-(z-oz)+40)%40;
    }
    flakes.attributes.position.needsUpdate=true;snow.position.set(x-20,y,z-20);
    hud.textContent=Math.round(Math.abs(v)*3.6)+' км/ч';
    renderer.render(scene,camera);
  });
}
