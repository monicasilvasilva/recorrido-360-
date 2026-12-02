import * as THREE from './vendor/three.module.min.js';

// Reusable, lightweight geometry and surfaces; no downloaded textures or shaders.
export function createRealism({textureCanvas}) {
  const geometries=new Map(),surfaces=new Map();
  let seed=617;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function grain(kind){
    const texture=textureCanvas(256,256,(g,w,h)=>{
      g.fillStyle=kind==='fabric'?'#c8c8c8':'#f7f7f7';g.fillRect(0,0,w,h);
      for(let i=0;i<10000;i++){
        const value=kind==='fabric'?125+random()*85:212+random()*43;
        g.fillStyle=`rgba(${value},${value},${value},${kind==='fabric'?.27:.12})`;
        g.fillRect(random()*w,random()*h,1,kind==='fabric'?3:1);
      }
      if(kind==='fabric'){
        for(let i=0;i<w;i+=4){g.fillStyle=i%8?'#bbb':'#ddd';g.globalAlpha=.22;g.fillRect(i,0,1,h);g.fillRect(0,i,w,1);}g.globalAlpha=1;
      }
    });
    texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.set(kind==='fabric'?3:2,kind==='fabric'?3:2);
    texture.anisotropy=4;return texture;
  }
  const grains={paint:grain('paint'),fabric:grain('fabric'),plastic:grain('plastic')};
  function surface(color,kind='paint'){
    const key=color+kind;if(surfaces.has(key))return surfaces.get(key);
    const bump=grains[kind].clone();bump.colorSpace=THREE.NoColorSpace;
    const mat=new THREE.MeshStandardMaterial({color,map:grains[kind],bumpMap:bump,bumpScale:kind==='fabric'?.0012:.00035,roughness:kind==='fabric'?.94:kind==='plastic'?.55:.82});
    surfaces.set(key,mat);return mat;
  }
  function roundedBox(parent,w,h,d,x,y,z,mat,r=.025){
    // Extrude the smallest dimension, rounding the large visible face.
    const axis=h<=w&&h<=d?'y':d<=w?'z':'x';
    const a=axis==='x'?d:w,b=axis==='y'?d:h,t=axis==='y'?h:axis==='z'?d:w;
    r=Math.min(r,a*.45,b*.45);const bevel=Math.min(t*.3,r*.25);
    const key=[w,h,d,r,axis].join('|');
    let geo=geometries.get(key);
    if(!geo){
      const x0=-a/2+bevel,y0=-b/2+bevel,x1=a/2-bevel,y1=b/2-bevel,q=Math.max(.0001,r-bevel);
      const shape=new THREE.Shape();shape.moveTo(x0+q,y0);shape.lineTo(x1-q,y0);shape.quadraticCurveTo(x1,y0,x1,y0+q);shape.lineTo(x1,y1-q);shape.quadraticCurveTo(x1,y1,x1-q,y1);shape.lineTo(x0+q,y1);shape.quadraticCurveTo(x0,y1,x0,y1-q);shape.lineTo(x0,y0+q);shape.quadraticCurveTo(x0,y0,x0+q,y0);
      geo=new THREE.ExtrudeGeometry(shape,{depth:t-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2,curveSegments:5,steps:1});
      geo.translate(0,0,-t/2+bevel);if(axis==='y')geo.rotateX(-Math.PI/2);if(axis==='x')geo.rotateY(Math.PI/2);geometries.set(key,geo);
    }
    const mesh=new THREE.Mesh(geo,typeof mat==='object'?mat:surface(mat,'plastic'));mesh.position.set(x,y,z);mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  const shadowTexture=textureCanvas(128,128,(g,w,h)=>{
    const radial=g.createRadialGradient(w/2,h/2,5,w/2,h/2,w/2);radial.addColorStop(0,'rgba(28,24,18,.48)');radial.addColorStop(.48,'rgba(28,24,18,.23)');radial.addColorStop(1,'rgba(28,24,18,0)');g.fillStyle=radial;g.fillRect(0,0,w,h);
  });
  const shadowMaterials=new Map();
  function contactShadow(parent,w,d,x,y,z,opacity=.5){
    const key='shadow|'+w+'|'+d;
    if(!geometries.has(key))geometries.set(key,new THREE.PlaneGeometry(w,d));
    if(!shadowMaterials.has(opacity))shadowMaterials.set(opacity,new THREE.MeshBasicMaterial({map:shadowTexture,transparent:true,opacity,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1}));
    const mesh=new THREE.Mesh(geometries.get(key),shadowMaterials.get(opacity));mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function rod(parent,from,to,r,mat){
    const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a);
    const key='rod|'+r+'|'+delta.length().toFixed(5);let geo=geometries.get(key);if(!geo){geo=new THREE.CylinderGeometry(r,r,delta.length(),8);geometries.set(key,geo);}
    const mesh=new THREE.Mesh(geo,mat);mesh.position.copy(a).add(b).multiplyScalar(.5);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());parent.add(mesh);return mesh;
  }
  const floorTexture=textureCanvas(1024,1024,(g,w,h)=>{
    g.fillStyle='#a9a596';g.fillRect(0,0,w,h);
    for(let row=0;row<4;row++)for(let col=0;col<4;col++){
      const shade=Math.floor(random()*9);g.fillStyle=`rgb(${211+shade},${204+shade},${185+shade})`;g.fillRect(col*256+2,row*256+2,252,252);
      const gradient=g.createLinearGradient(col*256,row*256,(col+1)*256,(row+1)*256);gradient.addColorStop(0,'rgba(255,255,255,.12)');gradient.addColorStop(1,'rgba(111,100,78,.04)');g.fillStyle=gradient;g.fillRect(col*256+3,row*256+3,250,250);
    }
    for(let i=0;i<42000;i++){g.fillStyle=random()>.5?'rgba(106,98,81,.045)':'rgba(255,255,255,.12)';g.fillRect(random()*w,random()*h,random()*3+1,1);}
  });
  floorTexture.wrapS=floorTexture.wrapT=THREE.RepeatWrapping;floorTexture.repeat.set(12/2.4,8/2.4);floorTexture.anisotropy=8;
  const floorBump=floorTexture.clone();floorBump.colorSpace=THREE.NoColorSpace;
  const floorMaterial=new THREE.MeshStandardMaterial({map:floorTexture,bumpMap:floorBump,bumpScale:.004,roughness:.67});
  const woodTexture=textureCanvas(512,256,(g,w,h)=>{
    g.fillStyle='#d8bc91';g.fillRect(0,0,w,h);
    for(let i=0;i<500;i++){
      const y=random()*h;g.strokeStyle=`rgba(119,84,47,${.025+random()*.07})`;g.lineWidth=.4+random();g.beginPath();g.moveTo(0,y);
      for(let x=0;x<=w;x+=16)g.lineTo(x,y+Math.sin(x*.015+i*.37)*(1+random()*2));g.stroke();
    }
  });woodTexture.anisotropy=4;
  const woodMaterial=new THREE.MeshStandardMaterial({map:woodTexture,roughness:.62});
  return {surface,roundedBox,contactShadow,rod,floorMaterial,woodMaterial};
}
