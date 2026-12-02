import * as THREE from './vendor/three.module.min.js';
import {populateTables} from './equipment.js';
import {createRealism} from './realism.js';

const $ = id => document.getElementById(id);
const ROOM = { width:12, depth:8, height:3.1 }; // Provisional until measured.
// The door is on the +X side wall, around the corner from the unchanged whiteboard.
// Along that side wall: door, two cabinets, then the row of computers.
const DOORWAY = {x:ROOM.width/2,z:-2.95,width:1.4,height:2.35};
const ENTRY = {x:DOORWAY.x-.7,z:DOORWAY.z,yaw:Math.PI/2+.4};
const ENTRY_PHOTO_ID = '092';
const UP = new THREE.Vector3(0,1,0);
const clamp = THREE.MathUtils.clamp;
const state = { mode:'360', index:0, yaw:0, pitch:0, sound:false, held:null, tv:false, tvPage:0, pc:false, loading:false, snapReady:true, researchActive:false, researchStep:0, researchCompleted:false };
const canvas=$('scene');
let renderer, camera, scene, rig, panorama, modelRoot, photoMarkers, modelMarkers, scenes;
let pcScreen, tvScreen, worldPanel, floor, cube, headset, currentInfo=null;
let sourceTexture=null, loadSerial=0, toastTimer, audioContext, previousTime=0;
const raycaster=new THREE.Raycaster();
const pointer=new THREE.Vector2();
const keys=new Set();
const controllers=[];
const interactives=[];
const markers=[];
const grabbables=[];
const equipmentObjects=new Map();
const animatedEquipment=[];
const obstacles=[];
const materials=new Map();
const boxGeometry=new THREE.BoxGeometry(1,1,1);
const cylinderGeometry=new THREE.CylinderGeometry(1,1,1,16);
const sphereGeometry=new THREE.SphereGeometry(1,24,16);
const tempMatrix=new THREE.Matrix4();
const tempPosition=new THREE.Vector3();
const tempDirection=new THREE.Vector3();
const tempQuaternion=new THREE.Quaternion();

function material(color, extra={}) {
  const key=color+JSON.stringify(extra);
  if(!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({color,roughness:.8,...extra}));
  return materials.get(key);
}
function box(parent,w,h,d,x,y,z,mat) {
  const mesh=new THREE.Mesh(boxGeometry,typeof mat==='object'?mat:material(mat));
  mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function cylinder(parent,r,h,x,y,z,mat) {
  const mesh=new THREE.Mesh(cylinderGeometry,typeof mat==='object'?mat:material(mat));
  mesh.scale.set(r,h,r);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function sphere(parent,rx,ry,rz,x,y,z,mat) {
  const mesh=new THREE.Mesh(sphereGeometry,typeof mat==='object'?mat:material(mat));
  mesh.scale.set(rx,ry,rz);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function textureCanvas(w,h,draw) {
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  draw(canvas.getContext('2d'),w,h);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}
function textTexture(title,subtitle='',color='#163c55',bg='#f7f8f1',width=1024,height=400) {
  return textureCanvas(width,height,(ctx,w,h)=>{
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    if(title||subtitle){ctx.fillStyle='#47c6a5';ctx.fillRect(60,52,65,8);}
    ctx.fillStyle=color;ctx.font='600 70px Arial';ctx.fillText(title,60,160);
    ctx.fillStyle=color;ctx.globalAlpha=.75;ctx.font='27px Arial';
    subtitle.split('\n').forEach((line,i)=>ctx.fillText(line,62,225+i*41));
  });
}
function plane(parent,w,h,x,y,z,texture) {
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function roundedRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function markerTexture(symbol) {
  return textureCanvas(128,128,(ctx)=>{
    ctx.fillStyle='#ffffff';ctx.beginPath();ctx.arc(64,64,52,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#144b44';ctx.beginPath();ctx.arc(64,64,44,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#69e5bc';ctx.lineWidth=2;ctx.beginPath();ctx.arc(64,64,35,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#ffffff';ctx.font='600 44px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(symbol,64,64);
  });
}
const symbolTextures={};
function addMarker(parent,position,label,action,symbol='+',model=false) {
  const group=new THREE.Group();group.position.copy(position);parent.add(group);
  symbolTextures[symbol]??=markerTexture(symbol);
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:symbolTextures[symbol],depthTest:false,transparent:true}));
  sprite.scale.setScalar(model?.18:.48);sprite.renderOrder=9;group.add(sprite);
  const labelMap=textureCanvas(512,80,(ctx,w,h)=>{
    ctx.fillStyle='#11384bec';roundedRect(ctx,3,3,w-6,h-6,20);
    ctx.font='500 27px Arial';ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,w/2,h/2);
  });
  const caption=new THREE.Sprite(new THREE.SpriteMaterial({map:labelMap,depthTest:false,transparent:true}));
  caption.scale.set(model?.8:1.7,model?.125:.265,1);caption.position.y=model?.21:-.42;caption.renderOrder=8;group.add(caption);
  caption.visible=!model;
  sprite.userData={action,label,marker:true,caption};
  markers.push({group,sprite,base:group.position.y,model});
  return group;
}
function photoPosition(u,v,r=8) {
  const theta=(u-.5)*Math.PI*2, phi=(v-.5)*Math.PI;
  return new THREE.Vector3(Math.sin(theta)*Math.cos(phi)*r,-Math.sin(phi)*r,-Math.cos(theta)*Math.cos(phi)*r);
}
function registerEquipment(object,id,options={}){
  const kind=options.kind||id;
  object.userData={...object.userData,kind,equipmentId:id,grabbable:true,home:object.position.clone(),homeQuaternion:object.quaternion.clone(),radius:options.radius??.08,activate:options.activate,actionLabel:options.actionLabel};
  object.userData.action=()=>{object.userData.activate?.();showInfo(kind,object);};
  equipmentObjects.set(id,object);if(!equipmentObjects.has(kind))equipmentObjects.set(kind,object);
  grabbables.push(object);interactives.push(object);
  if(object.userData.animate)animatedEquipment.push(object);
  if(options.marker!==false){
    const marker=addMarker(modelMarkers,object.position.clone().add(new THREE.Vector3(0,options.markerHeight??.38,0)),options.label||info[kind]?.title||id,object.userData.action,'◇',true);
    marker.userData.follow=object;marker.userData.offset=options.markerHeight??.38;
  }
}
function clearPhotoMarkers() {
  photoMarkers.traverse(o=>{if(o.isSprite&&!Object.values(symbolTextures).includes(o.material.map)){o.material.map?.dispose();o.material.dispose();}});
  photoMarkers.clear();for(let i=markers.length-1;i>=0;i--)if(!markers[i].model)markers.splice(i,1);
}
const panoramaPoints={
  '085':[[.315,.40,'Televisor','tv'],[.21,.55,'Impresión 3D','printer'],[.54,.56,'Realidad virtual','vr']],
  '087':[[.20,.54,'Computadores','pc'],[.50,.55,'Mesa colaborativa','robot']],
  '088':[[.49,.42,'Televisor','tv'],[.17,.56,'Experimentación','robot'],[.86,.57,'Robótica','robot']],
  '089':[[.55,.59,'Computador portátil','pc'],[.44,.58,'Visores de realidad virtual','vr'],[.47,.54,'Electrónica','robot']],
  '090':[[.37,.55,'Estaciones de cómputo','pc'],[.60,.40,'Laboratorio LUBIT','welcome']],
  '091':[[.44,.57,'Kits de robótica','robot'],[.65,.43,'Televisor','tv']],
  '092':[[.43,.57,'Objetos de aprendizaje','robot'],[.70,.43,'Televisor','tv']],
  '093':[[.30,.55,'Computadores','pc'],[.47,.55,'Mesas de experimentación','robot'],[.86,.38,'Televisor','tv']]
};
async function loadPhoto(index) {
  const serial=++loadSerial;
  state.index=(index+scenes.length)%scenes.length;state.loading=true;
  const data=scenes[state.index];
  $('loading').hidden=false;
  $('loading').querySelector('strong').textContent='Abriendo '+data.title.toLowerCase();
  $('loading').querySelector('small').textContent='Cargando fotografía 360°…';
  updateSceneUI();
  try {
    const texture=await new THREE.TextureLoader().loadAsync(data.src);
    if(serial!==loadSerial){texture.dispose();return;}
    texture.colorSpace=THREE.SRGBColorSpace;texture.minFilter=THREE.LinearFilter;texture.generateMipmaps=false;
    const max=renderer.capabilities.maxTextureSize;
    if(texture.image.width>max)throw new Error('Esta vista supera la capacidad gráfica del dispositivo.');
    const old=sourceTexture;sourceTexture=texture;panorama.material.map=texture;panorama.material.needsUpdate=true;old?.dispose();
    if(state.mode==='360'){state.yaw=data.yaw||0;state.pitch=0;rig.position.set(0,0,0);camera.position.set(0,1.6,0);}
    clearPhotoMarkers();
    for(const [u,v,label,id] of panoramaPoints[data.id])addMarker(photoMarkers,photoPosition(u,v),label,()=>showInfo(id),'+');
    addMarker(photoMarkers,photoPosition(.435,.70),'Punto anterior',()=>loadPhoto(state.index-1),'←');
    addMarker(photoMarkers,photoPosition(.565,.70),'Punto siguiente',()=>loadPhoto(state.index+1),'→');
    addMarker(photoMarkers,photoPosition(.5,.79),'Explorar en 3D',()=>setMode('3d'),'◇');
    state.loading=false;$('loading').hidden=true;
  } catch(error){
    if(serial!==loadSerial)return;
    state.loading=false;$('loading').hidden=true;toast('No se pudo cargar la foto. Prueba otro punto o vuelve a intentarlo.');console.error(error);
  }
}
function updateSceneUI() {
  document.querySelectorAll('.scene-card').forEach((el,i)=>{el.classList.toggle('active',i===state.index);el.setAttribute('aria-current',i===state.index?'true':'false');});
  if(state.mode==='360'){
    $('sceneEyebrow').textContent='PUNTO '+String(state.index+1).padStart(2,'0')+' / 08';
    $('sceneTitle').textContent=scenes[state.index].title;$('sceneSubtitle').textContent=scenes[state.index].subtitle;
  }
}
function toast(message) {
  $('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),4400);
}
function tone(frequency=520,duration=.13) {
  if(!state.sound)return;
  try {
    audioContext??=new (window.AudioContext||window.webkitAudioContext)();audioContext.resume();
    const osc=audioContext.createOscillator(),gain=audioContext.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(frequency,audioContext.currentTime);
    gain.gain.setValueAtTime(.09,audioContext.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioContext.currentTime+duration);
    osc.connect(gain).connect(audioContext.destination);osc.start();osc.stop(audioContext.currentTime+duration);
  }catch{}
}
function speak(text) {
  if(!('speechSynthesis'in window)){toast('La narración no está disponible en este navegador.');return;}
  speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='es-CO';utterance.rate=.95;speechSynthesis.speak(utterance);
}
const info={
  welcome:{title:'Laboratorio LUBIT',category:'INVESTIGACIÓN · IDIOMAS · TECNOLOGÍA',text:'Un espacio para explorar, crear y aprender con tecnología. Esta primera prueba reúne tus fotografías reales y un modelo 3D provisional del laboratorio.'},
  pc:{title:'Computador portátil',category:'APRENDIZAJE DIGITAL',text:'Un portátil para trabajar y compartir ideas en la mesa. Puedes encender su pantalla, tomarlo y observarlo desde otros ángulos.'},
  tv:{title:'Pantalla del laboratorio',category:'APRENDEMOS JUNTOS',text:'Enciende el televisor y cambia su contenido: bienvenida, equipos del laboratorio o el reto de Arduino. En VR, cada selección avanza al siguiente contenido y después apaga la pantalla.'},
  vr:{title:'Realidad virtual',category:'EXPLORACIÓN INMERSIVA',text:'Los visores permiten explorar entornos virtuales. En el modelo 3D puedes tomar el visor de muestra y observarlo desde otros ángulos.'},
  robot:{title:'Robot educativo',category:'APRENDER HACIENDO',text:'Explora el pequeño robot del laboratorio. Puedes activar el giro de sus ruedas, detenerlas y tomarlo para observar sus componentes.'},
  tablet:{title:'Tableta de actividades',category:'EXPLORA · CONECTA · COMPARTE',text:'Selecciona una actividad para descubrir los temas del laboratorio. Puedes cambiar la pantalla y tomar la tableta para verla de cerca.'},
  arduino:{title:'Arduino y protoboard',category:'ELECTRÓNICA Y PROGRAMACIÓN',text:'Explora la placa, la protoboard y sus cables. Activa la demostración para observar el LED intermitente. También puedes tomar el conjunto y girarlo para ver sus detalles.'},
  controller:{title:'Mando de realidad virtual',category:'INTERACCIÓN EN VR',text:'Este mando de muestra acompaña al visor sobre la mesa. Puedes tomarlo, girarlo y observar sus botones y correa.'},
  equipment:{title:'Equipos de las mesas',category:'ELIGE QUÉ EXPLORAR',text:'Acércate a un equipo, descubre su función y prueba sus acciones. Los objetos pueden tomarse y girarse; el portátil, la tableta, Arduino y el robot tienen demostraciones.'},
  printer:{title:'Impresión 3D',category:'DE LA IDEA AL OBJETO',text:'La zona de fabricación permite crear objetos físicos a partir de diseños digitales. Esta fotografía conserva la ubicación y apariencia de los equipos del laboratorio.'},
  cube:{title:'Cubo interactivo',category:'OBJETO DE PRUEBA',text:'Este objeto demuestra cómo funcionarán los materiales del laboratorio virtual. Puedes tomarlo, acercarlo y soltarlo. Cada selección activa una señal sonora si el sonido está habilitado.'}
};
const researchSteps=[
  {target:'pc',jump:'pc',title:'Formula la propuesta',text:'Acércate al computador portátil y selecciónalo. Allí se define el problema, el objetivo, las actividades y las evidencias del proyecto.',done:'La propuesta quedó formulada y documentada.'},
  {target:'arduino',jump:'objects',title:'Construye el prototipo',text:'Ve a la mesa de electrónica y selecciona el kit Arduino. Activa el LED para representar la construcción de una primera solución.',done:'El prototipo respondió y quedó listo para probarse.'},
  {target:'robot',jump:'objects',title:'Comprueba el funcionamiento',text:'Selecciona el robot educativo y activa sus ruedas. Observa el resultado como parte de una prueba controlada.',done:'La prueba permitió comprobar el funcionamiento del prototipo.'},
  {target:'vr',jump:'devices',title:'Comunica los resultados',text:'Busca el visor de realidad virtual y selecciónalo. Esta estación representa la presentación de resultados y la apropiación del conocimiento.',done:'Los resultados quedaron listos para compartirse y convertirse en nuevo conocimiento.'}
];
function researchActions(step){
  return [
    {label:'Ir a la estación',main:true,action:()=>{jumpTo(step.jump);toast('Busca y selecciona: '+step.title.toLowerCase()+'.');}},
    {label:'Cancelar ruta',action:cancelResearchRoute}
  ];
}
function showResearchMessage(data,actions=[]){
  currentInfo='research';
  $('infoTitle').textContent=data.title;$('infoCategory').textContent=data.category;$('infoText').textContent=data.text;
  const container=$('infoActions');container.replaceChildren();
  for(const item of actions){const button=document.createElement('button');button.textContent=item.label;button.className=item.main?'main-action':'';button.addEventListener('click',item.action);container.appendChild(button);}
  $('infoPanel').hidden=false;
  if(renderer.xr.isPresenting)showWorldInfo(data);
  tone(620);
}
function updateResearchUI(){
  const status=$('researchStatus');
  $('researchButton').classList.toggle('active',state.researchActive);
  if(state.researchCompleted){status.hidden=false;status.textContent='RUTA COMPLETADA · 4/4';$('bottomStatus').textContent='PROCESO DE INVESTIGACIÓN COMPLETADO';return;}
  status.hidden=!state.researchActive;
  if(state.researchActive){status.textContent='RUTA DE INVESTIGACIÓN · '+(state.researchStep+1)+'/4';$('bottomStatus').textContent='ESTACIÓN '+(state.researchStep+1)+' DE 4';}
  else if(state.mode==='3d')$('bottomStatus').textContent='COMPUTADOR · TV · OBJETOS INTERACTIVOS';
}
function startResearchRoute(){
  if(state.mode!=='3d')setMode('3d');
  jumpTo('entry');state.researchActive=true;state.researchCompleted=false;state.researchStep=0;updateResearchUI();
  showResearchMessage({title:'Investiga, construye y comparte',category:'RUTA GUIADA · LABORATORIO LUBIT',text:'Completa cuatro estaciones para conocer cómo una oportunidad se convierte en una propuesta, un prototipo probado y un resultado de investigación. Primera misión: '+researchSteps[0].text},researchActions(researchSteps[0]));
  toast('Ruta iniciada. Completa las cuatro estaciones.');
}
function completeResearchStep(){
  const completed=researchSteps[state.researchStep];state.researchStep++;
  if(state.researchStep>=researchSteps.length){
    state.researchActive=false;state.researchCompleted=true;updateResearchUI();
    showResearchMessage({title:'Ruta de investigación completada',category:'RESULTADO · LUBIT',text:'Completaste formulación, prototipado, prueba y divulgación. El recorrido demuestra cómo los recursos del LUBIT apoyan el desarrollo y la comunicación de proyectos de investigación.'},[
      {label:'Repetir ruta',main:true,action:startResearchRoute},{label:'Continuar explorando',action:()=>{closeInfo();jumpTo('entry');}}
    ]);
    tone(880,.28);return;
  }
  updateResearchUI();const next=researchSteps[state.researchStep];
  showResearchMessage({title:'Paso completado',category:'AVANCE · '+state.researchStep+' DE 4',text:completed.done+' Siguiente estación: '+next.text},researchActions(next));
}
function cancelResearchRoute(){state.researchActive=false;state.researchCompleted=false;state.researchStep=0;updateResearchUI();closeInfo();toast('Ruta de investigación cancelada. Puedes iniciarla de nuevo cuando quieras.');}
function showInfo(id,object=null) {
  if(state.researchActive&&researchSteps[state.researchStep]?.target===id){completeResearchStep();return;}
  if(!object&&state.mode==='3d')object=equipmentObjects.get(id)||null;
  const data={...(info[id]||info.welcome)};currentInfo=id;
  if(state.mode==='360'&&id==='pc'){data.title='Estaciones de cómputo';data.text='Los computadores del laboratorio acompañan las actividades de aprendizaje. En el modelo 3D puedes explorar el portátil de la mesa.';}
  if(state.mode==='3d'){
    if(id==='arduino')data.text+=object?.userData.powered?' El LED está encendido y parpadea.':' El LED está apagado.';
    if(id==='robot')data.text+=object?.userData.powered?' Las ruedas están en movimiento.':' Las ruedas están detenidas.';
    if(id==='tablet')data.text+=' Actividad actual: '+['Explora','Conecta','Comparte'][object?.userData.page??0]+'.';
    if(id==='tv'&&state.tv)data.text+=' Contenido actual: '+['Bienvenida','Equipos del laboratorio','Reto de Arduino'][state.tvPage]+'.';
  }
  $('infoTitle').textContent=data.title;$('infoCategory').textContent=data.category;$('infoText').textContent=data.text;
  const actions=$('infoActions');actions.replaceChildren();
  const actionButton=(text,action,main=false)=>{const b=document.createElement('button');b.textContent=text;b.className=main?'main-action':'';b.addEventListener('click',action);actions.appendChild(b);};
  if(state.mode==='360')actionButton('Probar en 3D →',()=>{setMode('3d');if(id==='pc'||id==='tv')jumpTo(id);else jumpTo('objects');},true);
  else {
    if(id==='pc')actionButton(state.pc?'Apagar pantalla':'Encender pantalla',()=>{state.pc=!state.pc;refreshScreens();showInfo('pc',object);},true);
    else if(id==='tv'){
      actionButton(state.tv?'Apagar televisor':'Encender televisor',()=>{state.tv=!state.tv;refreshScreens();showInfo('tv');},true);
      if(state.tv)actionButton('Cambiar contenido',()=>{state.tvPage=(state.tvPage+1)%3;refreshScreens();showInfo('tv');});
    }else if(object?.userData.activate)actionButton(object.userData.actionLabel?.()||'Activar equipo',()=>{object.userData.activate();showInfo(id,object);},true);
    if(object?.userData.grabbable){
      actionButton(state.held===object?'Soltar objeto':'Tomar objeto',()=>{if(state.held===object)releaseObject();else takeObject(object,camera);showInfo(id,object);},!object.userData.activate);
      if(state.held===object)actionButton('Girar objeto',()=>{object.rotateY(Math.PI/4);object.rotateX(Math.PI/8);tone(460);});
    }
    if(id==='equipment'){
      for(const [key,label] of [['pc','Portátil'],['tablet','Tableta'],['arduino','Kit Arduino'],['robot','Robot'],['vr','Visor VR'],['controller-left','Mando izquierdo'],['controller-right','Mando derecho'],['cube','Cubo']]){
        actionButton(label,()=>{const target=equipmentObjects.get(key);jumpTo(['pc','tablet','vr'].includes(key)?'devices':'objects');showInfo(target.userData.kind,target);});
      }
    }
  }
  actionButton('Escuchar explicación',()=>{state.sound=true;updateAudioUI();speak(data.text);});
  $('infoPanel').hidden=false;
  if(renderer.xr.isPresenting)showWorldInfo(data);
  tone(id==='cube'?880:540);
}
function closeInfo(){ $('infoPanel').hidden=true;currentInfo=null;if(worldPanel)worldPanel.visible=false; }
function showWorldInfo(data) {
  const texture=textureCanvas(1024,512,(ctx,w,h)=>{
    ctx.fillStyle='#f8faf4';ctx.fillRect(0,0,w,h);ctx.fillStyle='#258573';ctx.fillRect(50,45,80,8);
    ctx.font='600 48px Arial';ctx.fillStyle='#153b51';ctx.fillText(data.title,50,123);
    ctx.font='29px Arial';ctx.fillStyle='#4c6775';let line='',y=193;
    for(const word of data.text.split(' ')){if(ctx.measureText(line+word).width>w-110){ctx.fillText(line,50,y);y+=43;line='';}line+=word+' ';}ctx.fillText(line,50,y);
    ctx.font='22px Arial';ctx.fillStyle='#20846b';ctx.fillText('Gatillo: activar equipo · Agarre: tomar objetos',50,465);
  });
  if(!worldPanel)worldPanel=plane(scene,1.4,.7,0,1.6,0,texture);
  else{worldPanel.material.map.dispose();worldPanel.material.map=texture;}
  const eye=renderer.xr.getCamera(camera);eye.getWorldPosition(tempPosition);eye.getWorldDirection(tempDirection);
  worldPanel.position.copy(tempPosition).addScaledVector(tempDirection,1.65);worldPanel.position.y=Math.max(1.2,worldPanel.position.y);
  worldPanel.lookAt(tempPosition);worldPanel.visible=true;
  worldPanel.userData.until=performance.now()+11000;
}
function refreshScreens() {
  const tvPages=[['BIENVENIDO A LUBIT','Un laboratorio para crear y aprender\nInvestigación, idiomas y tecnología'],['EXPLORA LAS MESAS','Portátil · tableta · robótica\nSelecciona un equipo y descubre su función'],['RETO: ENCIENDE EL LED','1. Busca el kit de Arduino\n2. Activa la demostración y observa la luz']];
  for(const [screen,on,kind] of [[pcScreen,state.pc,'pc'],[tvScreen,state.tv,'tv']]){
    if(!screen)continue;
    screen.material.map?.dispose();
    screen.material.map=on?textTexture(kind==='tv'?tvPages[state.tvPage][0]:'LUBIT · EXPLORA',kind==='tv'?tvPages[state.tvPage][1]:'Tu próxima idea empieza aquí\nSelecciona un objeto para descubrirlo','#f7fffb','#12394c',1024,576):textTexture('','', '#172833','#0c151c',1024,576);
    screen.material.needsUpdate=true;
  }
}

function buildModel(){
  modelRoot=new THREE.Group();scene.add(modelRoot);modelRoot.visible=false;
  const fixed=new THREE.Group();modelRoot.add(fixed);
  const natural=createRealism({textureCanvas}),rounded=natural.roundedBox;
  const wall=natural.surface('#eeeee5'),steel=material('#464c4d',{metalness:.35,roughness:.5}),blue=natural.surface('#1448ad','fabric'),black=natural.surface('#20272b','plastic'),lightMetal=material('#929c9d',{metalness:.55,roughness:.45});
  floor=new THREE.Mesh(new THREE.PlaneGeometry(ROOM.width,ROOM.depth),natural.floorMaterial);floor.rotation.x=-Math.PI/2;floor.userData.floor=true;floor.receiveShadow=true;modelRoot.add(floor);
  const wood=natural.woodMaterial;
  box(fixed,ROOM.width,.12,ROOM.depth,0,-.07,0,'#b9b3a3');
  box(fixed,ROOM.width,ROOM.height,.15,0,ROOM.height/2,4.08,wall);
  box(fixed,.15,ROOM.height,ROOM.depth,-6.08,ROOM.height/2,0,wall);
  // Close the previous opening in the whiteboard wall. The entrance is on the side wall.
  box(fixed,ROOM.width,ROOM.height,.15,0,ROOM.height/2,-4.08,wall);
  const doorNear=DOORWAY.z-DOORWAY.width/2,doorFar=DOORWAY.z+DOORWAY.width/2;
  box(fixed,.15,ROOM.height,doorNear+ROOM.depth/2,6.08,ROOM.height/2,(doorNear-ROOM.depth/2)/2,wall);
  box(fixed,.15,ROOM.height,ROOM.depth/2-doorFar,6.08,ROOM.height/2,(doorFar+ROOM.depth/2)/2,wall);
  box(fixed,.15,ROOM.height-DOORWAY.height,DOORWAY.width,6.08,(ROOM.height+DOORWAY.height)/2,DOORWAY.z,wall);
  box(fixed,ROOM.width,.12,ROOM.depth,0,ROOM.height+.07,0,material('#f5f5ed',{emissive:'#e4e5dd',emissiveIntensity:.2}));
  box(fixed,.035,.12,ROOM.depth,-5.98,.06,0,'#b6b9b2');
  for(const [depth,z] of [[doorNear+ROOM.depth/2,(doorNear-ROOM.depth/2)/2],[ROOM.depth/2-doorFar,(doorFar+ROOM.depth/2)/2]])box(fixed,.035,.12,depth,5.98,.06,z,'#b6b9b2');
  for(const z of [-3.98,3.98])box(fixed,ROOM.width,.12,.035,0,.06,z,'#b6b9b2');
  // Fine panel joints follow the plain white ceiling in the reference photos.
  for(const z of [-3,-1,1,3])box(fixed,ROOM.width,.003,.008,0,3.103,z,'#dadcd4');
  for(const x of [-4,-2,0,2,4])box(fixed,.008,.003,ROOM.depth,x,3.103,0,'#dadcd4');
  // Ceiling light panels and trims.
  for(const x of [-3.7,0,3.7])for(const z of [-2.5,0,2.5]){
    box(fixed,.66,.025,.66,x,ROOM.height-.025,z,'#c3c6c0');
    box(fixed,.59,.028,.59,x,ROOM.height-.045,z,material('#fffdf3',{emissive:'#fff8e8',emissiveIntensity:.9}));
  }
  for(let z=-3;z<=3;z+=1.2)box(fixed,.038,.012,.04,-5.97,2.84,z,lightMetal);
  // Vertical blinds along the window wall.
  box(fixed,.05,1.55,6.8,-5.97,2.03,0,'#dae4df');
  for(let z=-3.32;z<3.4;z+=.105)box(fixed,.058,1.5,.085,-5.91,2.03,z,z% .21>.105?'#e6e4d7':'#deded0');
  box(fixed,.13,.07,6.85,-5.87,2.83,0,'#c0c4ba');
  box(fixed,.13,.06,6.85,-5.87,1.25,0,'#c0c4ba');
  // Whiteboard and TV.
  box(fixed,3.8,1.27,.07,.6,1.92,-3.94,lightMetal);
  box(fixed,3.68,1.15,.081,.6,1.92,-3.89,'#f7f8f2');
  box(fixed,3.6,.025,.12,.6,1.3,-3.82,'#9ba6a4');
  const boardNotes=textureCanvas(1280,520,(g,w,h)=>{
    g.fillStyle='#f7f8f2';g.fillRect(0,0,w,h);g.fillStyle='#426573';g.font='italic 54px "Segoe Print", cursive';g.fillText('Ideas para la próxima práctica',48,82);
    g.font='italic 38px "Segoe Print", cursive';g.fillText('1. Explorar el laboratorio',58,173);g.fillText('2. Conectar y probar el LED',58,244);g.fillText('3. Compartir lo que aprendimos',58,315);
    g.strokeStyle='#688775';g.lineWidth=4;g.strokeRect(872,164,138,94);g.beginPath();g.moveTo(1010,211);g.lineTo(1114,211);g.stroke();g.beginPath();g.arc(1150,211,32,0,Math.PI*2);g.stroke();
    g.fillStyle='#ab6243';g.font='italic 33px "Segoe Print", cursive';g.fillText('¿Qué cambiarías?',825,376);g.beginPath();g.moveTo(824,394);g.bezierCurveTo(920,402,1100,387,1180,397);g.stroke();
  });
  plane(fixed,3.48,1.04,.6,1.92,-3.84,boardNotes);
  for(const [i,color] of ['#3475a3','#c36145','#477954'].entries()){
    const marker=cylinder(fixed,.009,.14,-.32+i*.19,1.33,-3.77,color);marker.rotation.z=Math.PI/2;
  }
  rounded(fixed,.14,.035,.055,1.8,1.33,-3.77,blue,.015);
  for(const [x,color] of [[-1.13,'#d08b3f'],[2.32,'#3c8297']])sphere(fixed,.016,.016,.005,x,2.41,-3.835,color);
  const tvGroup=new THREE.Group();tvGroup.position.set(-2.55,2.17,-3.83);modelRoot.add(tvGroup);
  rounded(tvGroup,1.82,1.06,.09,0,0,0,black,.025);
  box(tvGroup,.34,.2,.06,0,0,-.07,steel);
  sphere(tvGroup,.004,.004,.002,.77,-.496,.047,'#87a49a');
  tvScreen=plane(tvGroup,1.72,.96,0,0,.051,textTexture('','','#172833','#0c151c',1024,576));
  tvGroup.userData.action=()=>{if(!state.tv){state.tv=true;state.tvPage=0;}else if(state.tvPage<2)state.tvPage++;else state.tv=false;refreshScreens();showInfo('tv');};tvGroup.userData.kind='tv';interactives.push(tvGroup);
  addMarker(modelMarkers=new THREE.Group(),new THREE.Vector3(-2.55,1.55,-3.58),'Activar televisor',tvGroup.userData.action,'+',true);modelRoot.add(modelMarkers);
  // White aluminium frame, glazed upper leaf and lower louvers from photos 088/092.
  const doorFrame=material('#edf0ea',{metalness:.22,roughness:.48});
  const entrance=new THREE.Group();entrance.position.set(DOORWAY.x,0,DOORWAY.z);entrance.rotation.y=-Math.PI/2;fixed.add(entrance);
  for(const x of [-DOORWAY.width/2,DOORWAY.width/2])box(entrance,.065,DOORWAY.height,.13,x,DOORWAY.height/2,.02,doorFrame);
  box(entrance,DOORWAY.width+.06,.065,.13,0,DOORWAY.height,.02,doorFrame);
  box(entrance,DOORWAY.width,.025,.22,0,.006,0,'#bdbfb6');
  const door=new THREE.Group();door.position.set(-.67,0,.05);door.rotation.y=-Math.PI/2;entrance.add(door);
  for(const x of [.03,1.29])box(door,.06,2.29,.06,x,1.145,0,doorFrame);
  for(const y of [.03,.91,2.26])box(door,1.32,.06,.06,.66,y,0,doorFrame);
  box(door,1.2,1.29,.02,.66,1.585,0,material('#c4ded9',{transparent:true,opacity:.25,roughness:.23}));
  box(door,1.2,.82,.03,.66,.47,0,'#e4e8e0');
  for(let y=.1;y<.85;y+=.065)box(door,1.17,.029,.065,.66,y,0,'#c0c8c2');
  box(door,.035,.15,.05,1.21,1.01,.05,lightMetal);box(door,.17,.027,.028,1.15,1.06,.085,lightMetal);
  plane(entrance,.65,.2,0,2.58,.09,textTexture('SALIDA','','#f6fff3','#238353',640,200));
  // Back wall identity, deliberately using editable text rather than invented logos.
  plane(fixed,3.6,1.2,0,2.18,3.97,textTexture('L U B I T','Laboratorio de investigación\nIdiomas y tecnología','#aa8137','#eff0e8'));fixed.children.at(-1).rotation.y=Math.PI;
  const brandPanel=plane(fixed,1.7,.9,5.97,2.12,1.7,textTexture('LUBIT','CREAR · EXPLORAR\nAPRENDER','#f3fff9','#153d50'));brandPanel.rotation.y=-Math.PI/2;
  // Cabinets.
  function cabinet(x,z,rotation=0){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;fixed.add(g);
    rounded(g,.92,1.7,.5,0,.88,0,natural.surface('#7f898b'),.018);
    rounded(g,.93,.035,.51,0,1.74,0,lightMetal,.014);
    for(const [i,y] of [.28,.69,1.10,1.51].entries()){
      rounded(g,.845,.365,.035,0,y,.264,natural.surface(i%2?'#939a9b':'#8d9799'),.012);
      box(g,.21,.036,.01,0,y+.059,.289,'#435055');
      for(const x of [-.096,.096])box(g,.018,.025,.045,x,y+.071,.307,lightMetal);
      rounded(g,.21,.016,.019,0,y+.08,.328,lightMetal,.006);
      box(g,.16,.058,.006,0,y-.04,.286,'#67767a');
      plane(g,.14,.041,0,y-.04,.291,textTexture('LUBIT 0'+(i+1),'','#566368','#e5e2cf',640,200));
    }
    for(const x of [-.37,.37])for(const z of [-.17,.17])cylinder(g,.023,.045,x,.023,z,black);
    natural.contactShadow(g,1.3,.85,0,.003,0,.55);
    obstacles.push({x,z,w:Math.abs(Math.cos(rotation))*1.1+Math.abs(Math.sin(rotation))*.72,d:Math.abs(Math.cos(rotation))*.72+Math.abs(Math.sin(rotation))*1.1});
  }
  // Two side-by-side filing cabinets follow the door, then the computers continue.
  cabinet(5.71,-1.56,-Math.PI/2);cabinet(5.71,-.58,-Math.PI/2);
  // The opposite corner also has a pair on the same wall, with clear PC spacing.
  cabinet(-5.36,3.65,Math.PI);cabinet(-4.36,3.65,Math.PI);
  function chair(parent,x,z,rotation=0,office=false){
    const g=new THREE.Group();g.position.set(x+.012*Math.sin(x*3+z*5),0,z+.015*Math.cos(x*4-z*2));g.rotation.y=rotation+.035*Math.sin(x*2-z);parent.add(g);
    const seat=office?natural.surface('#303538','fabric'):blue;
    rounded(g,office?.48:.44,.068,office?.46:.43,0,.463,0,seat,.07);
    const back=rounded(g,office?.47:.45,office?.48:.35,.057,0,office?.78:.73,.20,seat,.055);back.rotation.x=-.13;
    // A curved padded back, steel supports and rubber feet keep the chairs human-scale.
    if(office){
      cylinder(g,.033,.36,0,.26,0,lightMetal);
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5,ex=Math.sin(a)*.27,ez=Math.cos(a)*.27;
        natural.rod(g,[0,.12,0],[ex,.07,ez],.018,lightMetal);
        const wheel=cylinder(g,.03,.037,ex,.035,ez,black);wheel.rotation.z=Math.PI/2;
      }
      for(const x of [-.27,.27]){natural.rod(g,[x,.46,.1],[x,.64,.08],.013,lightMetal);rounded(g,.055,.033,.26,x,.66,.02,black,.02);}
    }else{
      for(const sx of [-1,1])for(const sz of [-1,1]){
        natural.rod(g,[sx*.175,.435,sz*.14],[sx*.205,.03,sz*.205],.013,lightMetal);
        cylinder(g,.017,.035,sx*.205,.018,sz*.205,black);
      }
      for(const x of [-.17,.17])natural.rod(g,[x,.43,.17],[x,.83,.23],.011,lightMetal);
      natural.rod(g,[-.175,.20,.16],[.175,.20,.16],.009,lightMetal);
    }
    natural.contactShadow(g,.78,.78,0,.002,0,.36);
  }

  function table(parent,x,z,w,d,rotation=0,top=wood,collide=true){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;parent.add(g);
    rounded(g,w,.055,d,0,.755,0,top,.025);box(g,w-.1,.06,.04,0,.69,-d/2+.08,steel);
    for(const sx of [-1,1])for(const sz of [-1,1])box(g,.045,.72,.045,sx*(w/2-.09),.36,sz*(d/2-.08),steel);
    if(collide)obstacles.push({x,z,w:Math.abs(Math.cos(rotation))*w+Math.abs(Math.sin(rotation))*d,d:Math.abs(Math.cos(rotation))*d+Math.abs(Math.sin(rotation))*w});
    return g;
  }
  let workstationCount=0;
  const leadGeometries=new Map();
  function lead(parent,points,radius=.0025){
    const key=JSON.stringify([points,radius]);
    if(!leadGeometries.has(key))leadGeometries.set(key,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),32,radius,6,false));
    const mesh=new THREE.Mesh(leadGeometries.get(key),black);parent.add(mesh);return mesh;
  }
  const headphoneArc=new THREE.TorusGeometry(.065,.008,8,32,Math.PI);headphoneArc.rotateX(-Math.PI/2);
  const earCushion=new THREE.TorusGeometry(.018,.0055,8,24);earCushion.rotateX(-Math.PI/2);earCushion.scale(.85,1,1.4);
  function monitor(parent,x,z,rotation=0,active=false){
    const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotation;parent.add(g);
    rounded(g,.51,.32,.036,0,1.07,0,black,.012);
    const screen=plane(g,.466,.272,0,1.07,.019,active?textTexture('LUBIT','EXPLORA EL LABORATORIO','#e7fff5','#16495e',800,460):textTexture('','','#101e24','#101e24',32,18));
    box(g,.043,.11,.04,0,.87,0,black);cylinder(g,.1,.017,0,.795,.025,black);
    rounded(g,.36,.012,.12,0,.789,.23,black,.008);
    const keyboard=textureCanvas(480,160,(ctx)=>{ctx.fillStyle='#242a2b';ctx.fillRect(0,0,480,160);for(let r=0;r<5;r++)for(let c=0;c<16;c++){ctx.fillStyle='#555c5d';ctx.fillRect(8+c*29,8+r*29,23,21);}});
    const keys=plane(g,.35,.11,0,.7955,.23,keyboard);keys.rotation.x=-Math.PI/2;
    sphere(g,.023,.013,.036,.24,.796,.24,black);
    sphere(g,.002,.002,.002,.215,.932,.02,material('#84b7d0',{emissive:'#66a6c7',emissiveIntensity:.6}));

    // Every power lead joins a rear socket, a plug and an underside power strip.
    rounded(g,.027,.025,.016,.14,.963,-.026,black,.004);
    lead(g,[[.14,.963,-.034],[.15,.89,-.09],[.14,.82,-.19],[.16,.796,-.28],[.17,.776,-.358],[.17,.698,-.37],[.12,.627,-.29],[.105,.63,-.205]],.003);
    rounded(g,.29,.028,.065,.05,.67,-.205,'#d7d8cc',.009);
    for(const sx of [-.045,.03,.105]){box(g,.024,.002,.026,sx,.655,-.205,'#647171');}
    rounded(g,.033,.026,.033,.105,.643,-.205,black,.005);
    lead(g,[[-.095,.67,-.205],[-.16,.64,-.285],[-.22,.55,-.37],[-.235,.42,-.39],[-.22,.36,-.379]],.003);
    rounded(g,.10,.075,.026,-.22,.36,-.433,'#c6cec7',.01);
    rounded(g,.038,.041,.038,-.22,.36,-.400,black,.007);
    for(const sx of [-.26,-.18])sphere(g,.002,.002,.001,sx,.36,-.419,'#9a9d92');

    // Keyboard and mouse terminate in a small USB hub; its upstream lead reaches the PC.
    rounded(g,.09,.015,.035,.08,.790,.02,black,.006);
    for(const sx of [.055,.08,.105])rounded(g,.018,.008,.014,sx,.790,.044,lightMetal,.002);
    lead(g,[[.06,.793,.169],[.057,.788,.135],[.069,.789,.085],[.08,.790,.051]],.0016);
    lead(g,[[.24,.796,.204],[.25,.788,.16],[.22,.788,.10],[.155,.788,.075],[.105,.790,.051]],.0016);
    lead(g,[[.08,.790,.002],[.074,.80,-.035],[-.07,.845,-.06],[-.09,.952,-.031]],.0018);
    rounded(g,.023,.012,.014,-.09,.952,-.025,lightMetal,.003);
    if(workstationCount++%3===0){
      // Headphones rest flat beside the screen, clear of the keyboard and its display.
      const headphones=new THREE.Group();headphones.position.set(-.344,.800,.10);g.add(headphones);
      headphones.add(new THREE.Mesh(headphoneArc,black));
      for(const sx of [-.065,.065]){
        rounded(headphones,.036,.026,.065,sx,0,.018,black,.015);
        const cushion=new THREE.Mesh(earCushion,natural.surface('#293438','fabric'));cushion.position.set(sx,.018,.018);headphones.add(cushion);
        sphere(headphones,.011,.002,.023,sx,.014,.018,'#111b20');
      }
      lead(g,[[-.409,.800,.148],[-.417,.790,.19],[-.32,.788,.16],[-.22,.788,.105],[-.13,.788,.115],[-.06,.788,.07],[.018,.788,.08],[.055,.790,.051]],.0017);
      natural.contactShadow(g,.19,.20,-.344,.783,.10,.45);
    }
    box(g,.045,.025,.03,0,1.245,.01,'#202c30');
    return {g,screen};
  }
  // Workstations around three sides of the room.
  for(const x of [-3.15,-1.75,-.35,1.05,2.45,3.85]){
    const t=table(fixed,x,3.56,1.35,.68,Math.PI,wood);
    monitor(t,0,0);chair(fixed,x,2.62,Math.PI);
  }
  for(const z of [.55,1.65,2.75]){
    const t=table(fixed,5.56,z,.9,.68,-Math.PI/2,wood);monitor(t,0,0);chair(fixed,4.61,z,-Math.PI/2);
  }
  for(const z of [-1.9,-.5,.9,2.3]){
    const t=table(fixed,-5.56,z,1.35,.68,Math.PI/2,wood);monitor(t,0,0);chair(fixed,-4.61,z,Math.PI/2);
  }
  // Two central round islands, assembled from coloured curved modules.
  // The dimensions are provisional; the colour scheme follows the photographs.
  function roundTable(x,z,colors){
    const g=new THREE.Group();g.position.set(x,0,z);fixed.add(g);
    const radius=1.08,inner=.24;
    for(let i=0;i<4;i++){
      const start=i*Math.PI/2+.012,end=(i+1)*Math.PI/2-.012;
      const shape=new THREE.Shape();shape.absarc(0,0,radius,start,end,false);
      shape.lineTo(Math.cos(end)*inner,Math.sin(end)*inner);shape.absarc(0,0,inner,end,start,true);shape.closePath();
      const geometry=new THREE.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelSize:.009,bevelThickness:.008,bevelSegments:2,curveSegments:24,steps:1});
      geometry.rotateX(-Math.PI/2);
      const top=new THREE.Mesh(geometry,natural.surface(colors[i],'plastic'));top.position.y=.765;g.add(top);
      for(const angle of [start+.18,end-.18]){
        const lx=Math.cos(angle)*.86,lz=-Math.sin(angle)*.86;
        cylinder(g,.025,.73,lx,.365,lz,steel);
      }
    }
    const rim=new THREE.Mesh(new THREE.TorusGeometry(radius,.018,6,80),steel);rim.rotation.x=Math.PI/2;rim.position.y=.75;g.add(rim);
    natural.contactShadow(g,2.7,2.7,0,.003,0,.58);
    obstacles.push({x,z,r:radius,innerR:inner});
    for(const angle of [Math.PI/4,3*Math.PI/4,5*Math.PI/4,7*Math.PI/4]){
      const cx=x+Math.cos(angle)*1.58,cz=z+Math.sin(angle)*1.58;
      chair(fixed,cx,cz,Math.atan2(cx-x,cz-z));
    }
    return g;
  }
  roundTable(-1.8,.2,['#0075d5','#ffc300','#36be29','#f07117']);
  roundTable(1.8,.2,['#36be29','#0075d5','#ffc300','#f07117']);
  // Following the whiteboard and TV from the door: the fabrication corner.
  table(fixed,-4.45,-3.38,2.65,.8,0,wood);
  box(fixed,.6,.53,.44,-4,.76+.265,-3.4,'#d9ded7');box(fixed,.54,.09,.46,-4,1.24,-3.4,black);box(fixed,.4,.08,.03,-4,1.02,-3.16,'#899b96');
  // A simple framed 3D printer, with clearly visible volume.
  box(fixed,.48,.045,.44,-4.95,.81,-3.4,'#242e35');
  for(const x of [-5.16,-4.74])for(const z of [-3.6,-3.2])box(fixed,.025,.58,.025,x,1.1,z,'#303d42');
  box(fixed,.48,.04,.44,-4.95,1.4,-3.4,'#26343a');box(fixed,.36,.025,.33,-4.95,.9,-3.4,'#7d999c');
  // Printer details: output paper, a small control panel and vents.
  rounded(fixed,.37,.028,.25,-4,1.045,-3.10,'#cbd0c7',.02);
  box(fixed,.30,.004,.23,-4,1.062,-3.09,'#edece1');
  rounded(fixed,.14,.055,.012,-4.15,1.16,-3.17,'#24414b',.008);
  for(let i=0;i<7;i++)box(fixed,.15,.006,.006,-3.83,.92+i*.022,-3.172,'#6b7777');
  const spool=cylinder(fixed,.14,.045,-5.19,1.1,-3.46,'#f0eee2');spool.rotation.z=Math.PI/2;
  for(const x of [-5.218,-5.162]){const flange=cylinder(fixed,.153,.008,x,1.1,-3.46,black);flange.rotation.z=Math.PI/2;}
  box(fixed,.026,.36,.025,-4.97,1.14,-3.45,lightMetal);
  rounded(fixed,.075,.07,.055,-4.97,1.13,-3.45,black,.01);
  cylinder(fixed,.011,.028,-4.97,1.08,-3.45,'#b59c63');
  rounded(fixed,.075,.045,.075,-4.95,.936,-3.38,'#cd8d3b',.01);
  // Soft seats along the front wall.
  for(const [x,color] of [[-.85,'#e84c2f'],[-.05,'#f45a32'],[.75,'#1648b4'],[1.55,'#1d51b9']]){
    const fabric=natural.surface(color,'fabric');
    const bag=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),fabric);
    const points=bag.geometry.attributes.position;
    for(let i=0;i<points.count;i++){
      const px=points.getX(i),py=points.getY(i),pz=points.getZ(i),angle=Math.atan2(pz,px);
      const wrinkle=1+.055*Math.sin(angle*9+py*4)*(1-Math.abs(py));
      points.setXYZ(i,px*.36*wrinkle,Math.max(.018,(py+1)*.27-.07*Math.exp(-(px*px+pz*pz)*5)),pz*.37*wrinkle-.06*py);
    }
    bag.geometry.computeVertexNormals();bag.position.set(x,0,-3.45);fixed.add(bag);
    natural.contactShadow(fixed,.9,.9,x,.003,-3.45,.6);
  }
  // Small extinguisher near the door.
  cylinder(fixed,.065,.4,5.35,.66,-3.84,'#c5392e');box(fixed,.07,.04,.08,5.35,.89,-3.84,'#343d40');
  // The movable cube and virtual headset are separate from static instances.
  cube=new THREE.Group();cube.position.set(1.75,.90,-.51);modelRoot.add(cube);
  rounded(cube,.16,.16,.16,0,0,0,natural.surface('#438f7b','plastic'),.012);
  const cubeLabel=plane(cube,.12,.075,0,0,.081,textTexture('L+','','#ffffff','#438f7b',320,180));
  registerEquipment(cube,'cube',{label:'Cubo interactivo',radius:.08,markerHeight:.4});
  headset=new THREE.Group();headset.position.set(-1.5,.895,-.51);headset.rotation.y=.25;modelRoot.add(headset);
  rounded(headset,.32,.15,.14,0,0,0,natural.surface('#e6e5dc','plastic'),.045);
  rounded(headset,.275,.115,.06,0,-.007,.085,natural.surface('#343b3b','fabric'),.035);
  for(const x of [-.105,.105]){
    rounded(headset,.031,.067,.009,x,.004,-.073,black,.014);
    sphere(headset,.010,.010,.004,x,.014,-.08,'#121d24');
  }
  const strap=new THREE.Mesh(new THREE.TorusGeometry(.13,.014,8,32,Math.PI*1.5),natural.surface('#a7aaa1','fabric'));strap.rotation.x=Math.PI/2;strap.position.z=.07;headset.add(strap);
  const topStrap=rounded(headset,.045,.008,.20,0,.081,.08,natural.surface('#b6b9af','fabric'),.01);topStrap.rotation.x=.16;
  registerEquipment(headset,'vr',{label:'Visor de realidad virtual',radius:.08,markerHeight:.35});
  const added=populateTables({root:modelRoot,fixed,box,cylinder,sphere,plane,textureCanvas,textTexture,material,natural,register:registerEquipment,togglePC:()=>{state.pc=!state.pc;refreshScreens();}});
  pcScreen=added.laptopScreen;
  addMarker(modelMarkers,new THREE.Vector3(DOORWAY.x-.25,1.35,DOORWAY.z),'Volver al recorrido 360°',()=>setMode('360'),'←',true);
  addMarker(modelMarkers,new THREE.Vector3(DOORWAY.x-1.15,1.35,DOORWAY.z+.8),'Iniciar ruta de investigación',startResearchRoute,'▶',true);
  const lights=new THREE.Group();modelRoot.add(lights);
  lights.add(new THREE.HemisphereLight('#fffaf1','#929384',1.45));
  const sunlight=new THREE.DirectionalLight('#fff4df',2.1);sunlight.position.set(-4.8,6,1.5);lights.add(sunlight);
  sunlight.castShadow=true;sunlight.shadow.mapSize.set(2048,2048);
  Object.assign(sunlight.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.5,far:20});
  sunlight.shadow.bias=-.00015;sunlight.shadow.normalBias=.012;
  renderer.xr.addEventListener('sessionstart',()=>{sunlight.shadow.mapSize.set(1024,1024);sunlight.shadow.map?.dispose();sunlight.shadow.map=null;});
  renderer.xr.addEventListener('sessionend',()=>{sunlight.shadow.mapSize.set(2048,2048);sunlight.shadow.map?.dispose();sunlight.shadow.map=null;});
  const fill=new THREE.DirectionalLight('#d4edff',.5);fill.position.set(-5,3,2);lights.add(fill);
  modelRoot.updateMatrixWorld(true);
  modelRoot.traverse(mesh=>{
    if(!mesh.isMesh)return;
    if(mesh.material.isMeshBasicMaterial){
      if(!mesh.material.transparent&&mesh.parent&&fixed.getObjectById(mesh.id)){
        const old=mesh.material;mesh.material=new THREE.MeshStandardMaterial({map:old.map,color:old.color,side:old.side,roughness:.9});old.dispose();
      }else return;
    }
    mesh.receiveShadow=true;
    const bounds=new THREE.Box3().setFromObject(mesh);
    // Large enclosing surfaces and high window blinds must not block the room's fill light.
    mesh.castShadow=bounds.max.y<1.85&&bounds.getSize(new THREE.Vector3()).length()<5;
  });
  // Batch repeated furniture into instances to keep the headset draw-call count modest.
  batchStatic(fixed);
  refreshScreens();
}
function batchStatic(root){
  root.updateMatrixWorld(true);const groups=new Map(),leaves=[];
  root.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const key=o.geometry.uuid+'|'+o.material.uuid+'|'+o.castShadow+'|'+o.receiveShadow;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);leaves.push(o);});
  for(const meshes of groups.values()){
    if(meshes.length<2)continue;
    const instanced=new THREE.InstancedMesh(meshes[0].geometry,meshes[0].material,meshes.length);instanced.castShadow=meshes[0].castShadow;instanced.receiveShadow=meshes[0].receiveShadow;
    meshes.forEach((mesh,i)=>{instanced.setMatrixAt(i,mesh.matrixWorld);mesh.removeFromParent();});root.add(instanced);instanced.computeBoundingSphere();
  }
}
function validPosition(x,z){
  if(Math.abs(x)>ROOM.width/2-.32||Math.abs(z)>ROOM.depth/2-.32)return false;
  return !obstacles.some(o=>o.r?Math.hypot(x-o.x,z-o.z)<o.r+.19:Math.abs(x-o.x)<o.w/2+.19&&Math.abs(z-o.z)<o.d/2+.19);
}
function moveRig(dx,dz){const p=rig.position;if(validPosition(p.x+dx,p.z))p.x+=dx;if(validPosition(p.x,p.z+dz))p.z+=dz;}
function jumpTo(target){
  if(state.mode!=='3d')setMode('3d');
  releaseObject();
  const spots={workstations:{x:.05,z:2.30,yaw:Math.PI,pitch:-.57},cabinets:{x:-1,z:1.45,yaw:2.09,pitch:-.12},entry:{...ENTRY,pitch:-.13},front:{x:-1.5,z:2.9,yaw:-.65,pitch:-.1},tables:{x:0,z:2.15,yaw:0,pitch:-.35},devices:{x:-1.8,z:-1.65,yaw:Math.PI,pitch:-.38},pc:{x:-2.15,z:1.8,yaw:0,pitch:-.26},tv:{x:-2.55,z:-1.05,yaw:0,pitch:-.06},objects:{x:1.75,z:-1.65,yaw:Math.PI,pitch:-.46}};
  const p=spots[target]||spots.objects;rig.position.set(p.x,0,p.z);state.yaw=p.yaw;state.pitch=p.pitch;camera.position.set(0,1.6,0);
  $('experience').classList.toggle('table-view',['tables','devices','pc','objects','workstations'].includes(target));
  const captions={workstations:['Equipos y conexiones','Audífonos al lado del monitor · cables conectados y recogidos'],cabinets:['Gabinetes del rincón','Dos gabinetes juntos · después continúa la fila de computadores'],entry:['Desde la entrada','Gabinetes y computadores a la izquierda · tablero y TV a la derecha'],front:['Puerta y gabinetes','Puerta en la pared lateral · dos gabinetes · fila de computadores'],devices:['Mesa de trabajo','Portátil, tableta y realidad virtual'],pc:['Computador portátil','Una mesa para trabajar y compartir ideas'],tv:['Pantalla del laboratorio','Contenidos para aprender juntos'],objects:['Mesa de electrónica','Arduino, robótica y objetos de aprendizaje']};
  if(captions[target]){$('sceneTitle').textContent=captions[target][0];$('sceneSubtitle').textContent=captions[target][1];}
  if(renderer.xr.isPresenting){rig.rotation.y=p.yaw;state.yaw=0;}
  closeInfo();tone(420);
}
function setMode(mode){
  if(state.mode===mode)return;
  releaseObject();closeInfo();state.mode=mode;
  panorama.visible=mode==='360';photoMarkers.visible=mode==='360';modelRoot.visible=mode==='3d';
  scene.fog=mode==='3d'?new THREE.Fog('#e5e9e4',18,36):null;
  scene.background=new THREE.Color(mode==='3d'?'#e5e9e4':'#d2dad5');
  $('experience').classList.toggle('model-mode',mode==='3d');
  $('experience').classList.remove('table-view');
  $('tourBar').hidden=mode==='3d';$('modelBar').hidden=mode!=='3d';$('movePad').hidden=mode!=='3d';
  $('mode360').classList.toggle('active',mode==='360');$('mode360').setAttribute('aria-pressed',String(mode==='360'));
  $('mode3d').classList.toggle('active',mode==='3d');$('mode3d').setAttribute('aria-pressed',String(mode==='3d'));
  $('modeDescription').textContent=mode==='3d'?'PRIMERA VERSIÓN · ESCALA PROVISIONAL':'TU LABORATORIO, EN 360°';
  $('lookHint').querySelector('span').textContent=mode==='3d'?'W A S D para caminar · arrastra para mirar':'Arrastra para mirar alrededor';
  $('bottomStatus').textContent=mode==='3d'?'COMPUTADOR · TV · OBJETOS INTERACTIVOS':'8 VISTAS REALES DEL LABORATORIO';
  rig.rotation.set(0,0,0);rig.position.set(0,0,0);camera.position.set(0,1.6,0);
  if(mode==='3d'){
    rig.position.set(ENTRY.x,0,ENTRY.z);state.yaw=ENTRY.yaw;state.pitch=-.13;
    $('sceneEyebrow').textContent='MODELO 3D · PROTOTIPO';$('sceneTitle').textContent='Desde la entrada';$('sceneSubtitle').textContent='Gabinetes y computadores a la izquierda · tablero y TV a la derecha';
    toast('Usa W A S D para caminar. Pulsa los objetos marcados.');
  }else{state.yaw=scenes[state.index].yaw||0;state.pitch=0;updateSceneUI();}
  updateResearchUI();
  canvas.focus({preventScroll:true});
}
function updateAudioUI(){$('audioToggle').setAttribute('aria-pressed',String(state.sound));$('audioToggle').setAttribute('aria-label',state.sound?'Desactivar sonido':'Activar sonido');$('audioToggle').title=state.sound?'Desactivar sonido':'Activar sonido';$('audioToggle').querySelector('span').hidden=state.sound;}
function takeObject(object,parent){
  if(!object)return;
  releaseObject();modelRoot.updateMatrixWorld(true);parent.updateMatrixWorld(true);parent.attach(object);
  if(parent===camera){object.position.set(.18,-.04,-.8);object.rotation.set(.15,-.2,0);}
  else{object.position.set(0,0,-.13);object.rotation.set(0,0,0);}
  state.held=object;object.userData.holder=parent;object.userData.velocity=0;tone(820);
  if(parent===camera)toast('Objeto en la mano. Pulsa «Soltar objeto» o la tecla E para dejarlo.');
}
function supportHeight(x,z,radius){
  const supported=obstacles.some(o=>o.r?Math.hypot(x-o.x,z-o.z)<o.r&&Math.hypot(x-o.x,z-o.z)>(o.innerR||0):Math.abs(x-o.x)<o.w/2+.02&&Math.abs(z-o.z)<o.d/2+.02);
  return (supported?.79:0)+radius;
}
function releaseObject(){
  if(!state.held)return;
  const object=state.held;modelRoot.updateMatrixWorld(true);object.updateMatrixWorld(true);modelRoot.attach(object);
  object.position.x=clamp(object.position.x,-5.6,5.6);object.position.z=clamp(object.position.z,-3.6,3.6);
  object.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(object);object.userData.dropOffset=object.position.y-bounds.min.y;
  object.userData.velocity=0;object.userData.holder=null;object.userData.falling=true;state.held=null;tone(320);
  if(!renderer.xr.isPresenting)toast('Objeto soltado. «Restablecer» lo devuelve a su mesa.');
}
function resetObjects(){releaseObject();for(const object of grabbables){object.position.copy(object.userData.home);object.quaternion.copy(object.userData.homeQuaternion);object.userData.falling=false;object.userData.velocity=0;object.userData.dropOffset=null;}closeInfo();tone(440);toast('Los objetos volvieron a su mesa.');}
function objectFromIntersection(object){
  let node=object;while(node){if(node.userData?.action)return node;node=node.parent;}return null;
}
function targetIsVisible(object){for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;}
function visibleTargets(){return state.mode==='3d'?[modelMarkers,...interactives]:[photoMarkers];}
function castPointer(clientX,clientY){
  const rect=canvas.getBoundingClientRect();pointer.set((clientX-rect.left)/rect.width*2-1,-(clientY-rect.top)/rect.height*2+1);
  raycaster.setFromCamera(pointer,camera);return raycaster.intersectObjects(visibleTargets(),true).find(hit=>targetIsVisible(hit.object)&&objectFromIntersection(hit.object));
}
function activateHit(hit){if(!hit)return false;const target=objectFromIntersection(hit.object);if(target){target.userData.action();return true;}return false;}

function setupPointer(){
  let dragging=false,startX=0,startY=0,lastX=0,lastY=0,moved=0;
  canvas.addEventListener('pointerdown',e=>{if(renderer.xr.isPresenting)return;dragging=true;startX=lastX=e.clientX;startY=lastY=e.clientY;moved=0;canvas.setPointerCapture(e.pointerId);canvas.classList.add('dragging');});
  canvas.addEventListener('pointermove',e=>{
    if(dragging){const dx=e.clientX-lastX,dy=e.clientY-lastY;state.yaw-=dx*.004;state.pitch=clamp(state.pitch-dy*.003,-1.35,1.35);lastX=e.clientX;lastY=e.clientY;moved=Math.hypot(e.clientX-startX,e.clientY-startY);}
    else if(!renderer.xr.isPresenting){
      const hit=castPointer(e.clientX,e.clientY);canvas.classList.toggle('targeting',!!hit);
      for(const m of markers)if(m.model)m.sprite.userData.caption.visible=hit?.object===m.sprite;
    }
  });
  function end(e){if(!dragging)return;dragging=false;canvas.classList.remove('dragging');if(moved<7)activateHit(castPointer(e.clientX,e.clientY));}
  canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',()=>{dragging=false;canvas.classList.remove('dragging');});
  canvas.addEventListener('wheel',e=>{e.preventDefault();camera.fov=clamp(camera.fov+e.deltaY*.025,45,90);camera.updateProjectionMatrix();},{passive:false});
  window.addEventListener('keydown',e=>{
    if($('helpDialog').open)return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();keys.add(e.code);}
    if(e.code==='KeyE'&&!e.repeat&&state.mode==='3d'){if(state.held){const held=state.held;releaseObject();showInfo(held.userData.kind,held);}else{raycaster.setFromCamera(new THREE.Vector2(0,0),camera);const hit=raycaster.intersectObjects(grabbables,true)[0];const target=hit&&objectFromIntersection(hit.object);if(target?.userData.grabbable&&hit.distance<3)takeObject(target,camera);}}
    if(e.code==='Escape')closeInfo();
  });
  window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>keys.clear());
  document.querySelectorAll('[data-move]').forEach(b=>{
    const code={forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD'}[b.dataset.move];
    b.addEventListener('pointerdown',e=>{e.preventDefault();keys.add(code);b.setPointerCapture(e.pointerId);});
    b.addEventListener('pointerup',()=>keys.delete(code));b.addEventListener('pointercancel',()=>keys.delete(code));b.addEventListener('lostpointercapture',()=>keys.delete(code));
  });
}

function setupUI(){
  scenes.forEach((data,i)=>{
    const button=document.createElement('button');button.className='scene-card';button.setAttribute('aria-label','Ir a '+data.title);
    const wrap=document.createElement('div');wrap.className='thumb-wrap';const img=document.createElement('img');img.src=data.thumb;img.alt='';img.loading='lazy';wrap.appendChild(img);
    const number=document.createElement('span');number.className='scene-number';number.textContent=String(i+1).padStart(2,'0');wrap.appendChild(number);
    const label=document.createElement('span');label.className='scene-label';label.textContent=data.title;button.append(wrap,label);
    button.addEventListener('click',()=>{closeInfo();loadPhoto(i);});$('sceneList').appendChild(button);
  });
  $('prevScene').addEventListener('click',()=>loadPhoto(state.index-1));$('nextScene').addEventListener('click',()=>loadPhoto(state.index+1));
  $('mode360').addEventListener('click',()=>setMode('360'));$('mode3d').addEventListener('click',()=>setMode('3d'));
  $('audioToggle').addEventListener('click',()=>{state.sound=!state.sound;updateAudioUI();if(!state.sound)window.speechSynthesis?.cancel();else tone(580);toast(state.sound?'Sonido activado':'Sonido desactivado');});
  $('researchButton').addEventListener('click',startResearchRoute);
  $('closeInfo').addEventListener('click',closeInfo);
  $('helpButton').addEventListener('click',()=>$('helpDialog').showModal());
  $('closeHelp').addEventListener('click',()=>$('helpDialog').close());$('startExploring').addEventListener('click',()=>$('helpDialog').close());
  document.querySelectorAll('[data-jump]').forEach(button=>button.addEventListener('click',()=>{jumpTo(button.dataset.jump);if(!['entry','front'].includes(button.dataset.jump))showInfo(button.dataset.jump==='objects'?'equipment':button.dataset.jump);}));
  $('resetObjects').addEventListener('click',resetObjects);
}
function controllerRay(controller){
  tempMatrix.identity().extractRotation(controller.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);raycaster.ray.direction.set(0,0,-1).applyMatrix4(tempMatrix);
}
async function setupXR(){
  renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local-floor');
  for(let i=0;i<2;i++){
    const controller=renderer.xr.getController(i);rig.add(controller);controllers.push(controller);
    const lineGeo=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(),new THREE.Vector3(0,0,-1)]);
    const line=new THREE.Line(lineGeo,new THREE.LineBasicMaterial({color:'#67e6c5',transparent:true,opacity:.75}));line.scale.z=6;controller.add(line);controller.userData.line=line;
    controller.addEventListener('connected',e=>{controller.userData.input=e.data;});
    controller.addEventListener('disconnected',()=>{controller.userData.input=null;if(state.held?.userData.holder===controller)releaseObject();});
    controller.addEventListener('selectstart',()=>{
      controllerRay(controller);
      const hit=raycaster.intersectObjects(visibleTargets(),true).find(h=>targetIsVisible(h.object)&&objectFromIntersection(h.object));
      if(hit){const target=objectFromIntersection(hit.object);if(target.userData.kind==='pc'||target.userData.kind==='tv')target.userData.action();else activateHit(hit);return;}
      if(state.mode==='3d'){
        const ground=raycaster.intersectObject(floor)[0];
        if(ground&&validPosition(ground.point.x,ground.point.z)){
          renderer.xr.getCamera(camera).getWorldPosition(tempPosition);
          rig.position.x+=ground.point.x-tempPosition.x;rig.position.z+=ground.point.z-tempPosition.z;closeInfo();tone(400);
        }
      }
    });
    controller.addEventListener('squeezestart',()=>{
      if(state.mode!=='3d')return;
      controllerRay(controller);const hit=raycaster.intersectObjects(grabbables,true)[0];let target=hit&&objectFromIntersection(hit.object);
      if(!target||hit.distance>2.5){controller.getWorldPosition(tempPosition);target=grabbables.find(o=>o.getWorldPosition(new THREE.Vector3()).distanceTo(tempPosition)<.3);}
      if(target){takeObject(target,controller);showWorldInfo(info[target.userData.kind]);}
    });
    controller.addEventListener('squeezeend',()=>{if(state.held?.userData.holder===controller)releaseObject();});
    const grip=renderer.xr.getControllerGrip(i);rig.add(grip);
    const handle=cylinder(grip,.025,.12,0,-.015,.025,'#e5eee9');handle.rotation.x=-.3;
    sphere(grip,.032,.023,.045,0,.04,0,'#e5eee9');
  }
  $('vrButton').addEventListener('click',async()=>{
    if(renderer.xr.isPresenting){await renderer.xr.getSession().end();return;}
    if(!window.isSecureContext){toast('Para entrar en VR, abre el enlace HTTPS del laboratorio en las Meta Quest.');return;}
    if(!navigator.xr){toast('Abre este enlace en el navegador de tus Meta Quest para entrar en VR.');return;}
    try{
      if(!await navigator.xr.isSessionSupported('immersive-vr')){toast('Este dispositivo no ofrece VR inmersiva. Puedes explorar desde esta pantalla.');return;}
      const session=await navigator.xr.requestSession('immersive-vr',{optionalFeatures:['local-floor','bounded-floor']});
      closeInfo();releaseObject();rig.rotation.y=state.yaw;state.yaw=0;
      await renderer.xr.setSession(session);$('vrButton').querySelector('span').textContent='Salir de VR';
    }catch(error){toast('No se pudo iniciar VR. Comprueba los permisos del navegador del visor.');console.warn(error);}
  });
  renderer.xr.addEventListener('sessionend',()=>{
    releaseObject();camera.position.set(0,1.6,0);state.yaw=rig.rotation.y;rig.rotation.set(0,0,0);state.pitch=0;
    $('vrButton').querySelector('span').textContent='Entrar en VR';closeInfo();
  });
}
function moveXR(dt){
  if(state.mode!=='3d')return;
  for(const controller of controllers){
    const source=controller.userData.input;if(!source?.gamepad)continue;
    const axes=source.gamepad.axes;const x=axes.length>2?axes[2]:axes[0]||0,y=axes.length>3?axes[3]:axes[1]||0;
    if(source.handedness==='left'&&(Math.abs(x)>.18||Math.abs(y)>.18)){
      renderer.xr.getCamera(camera).getWorldDirection(tempDirection);tempDirection.y=0;tempDirection.normalize();
      const right=new THREE.Vector3().crossVectors(tempDirection,UP).normalize();
      moveRig((tempDirection.x*-y+right.x*x)*dt*1.5,(tempDirection.z*-y+right.z*x)*dt*1.5);
    }
    if(source.handedness==='right'){
      if(Math.abs(x)>.7&&state.snapReady){
        renderer.xr.getCamera(camera).getWorldPosition(tempPosition);rig.rotation.y-=Math.sign(x)*Math.PI/6;rig.updateMatrixWorld(true);
        const moved=renderer.xr.getCamera(camera).getWorldPosition(new THREE.Vector3());rig.position.x+=tempPosition.x-moved.x;rig.position.z+=tempPosition.z-moved.z;state.snapReady=false;
      }
      if(Math.abs(x)<.3)state.snapReady=true;
    }
  }
}
function frame(time){
  const dt=Math.min((time-previousTime)/1000||0,.04);previousTime=time;
  if(!renderer.xr.isPresenting){
    camera.rotation.order='YXZ';camera.rotation.set(state.pitch,state.yaw,0);
    if(state.mode==='3d'){
      const forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);
      const right=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
      if(forward||right){const n=Math.hypot(forward,right);moveRig((-Math.sin(state.yaw)*forward+Math.cos(state.yaw)*right)*dt*1.8/n,(-Math.cos(state.yaw)*forward-Math.sin(state.yaw)*right)*dt*1.8/n);}
    }
  }else moveXR(dt);
  if(state.mode==='3d')for(const object of grabbables){
    if(!object.userData.falling||object===state.held)continue;
    object.userData.velocity+=dt*4;object.position.y-=object.userData.velocity*dt;
    const support=supportHeight(object.position.x,object.position.z,object.userData.dropOffset??object.userData.radius);
    if(object.position.y<=support){object.position.y=support;object.userData.falling=false;object.userData.velocity=0;}
  }
  const t=time/1000;
  if(state.mode==='3d')for(const object of animatedEquipment)object.userData.animate(dt,t);
  for(const marker of markers){
    const target=marker.group.userData.follow;
    if(target){marker.group.visible=state.held!==target;if(state.held!==target){target.getWorldPosition(tempPosition);marker.group.position.copy(tempPosition);marker.group.position.y+=marker.group.userData.offset+Math.sin(t*1.9)*.012;}}
    else marker.group.position.y=marker.base+Math.sin(t*1.9)*.012;
  }
  if(worldPanel?.visible&&time>worldPanel.userData.until)worldPanel.visible=false;
  renderer.render(scene,camera);
}
async function init(){
  scenes=await fetch('./scenes.json').then(r=>{if(!r.ok)throw new Error('No se encontró el listado de panorámicas.');return r.json();});
  scene=new THREE.Scene();scene.background=new THREE.Color('#d2dad5');
  camera=new THREE.PerspectiveCamera(75,innerWidth/innerHeight,.025,100);camera.position.set(0,1.6,0);
  rig=new THREE.Group();rig.add(camera);scene.add(rig);
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1;
  const geo=new THREE.SphereGeometry(45,80,40);geo.scale(-1,1,1);
  panorama=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:'white',toneMapped:false}));panorama.rotation.y=-Math.PI/2;panorama.position.y=1.6;scene.add(panorama);
  photoMarkers=new THREE.Group();photoMarkers.position.y=1.6;scene.add(photoMarkers);
  setupUI();buildModel();setupPointer();setupXR();
  window.addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  renderer.setAnimationLoop(frame);
  await loadPhoto(Math.max(0,scenes.findIndex(data=>data.id===ENTRY_PHOTO_ID)));
  const params=new URLSearchParams(location.search);
  if(params.get('modo')==='3d'){
    setMode('3d');
    if(['entry','front','tv','pc','objects','devices','tables','cabinets','workstations'].includes(params.get('vista')))jumpTo(params.get('vista'));
  }
}
init().catch(error=>{console.error(error);$('loading').hidden=true;$('errorMessage').textContent=error.message||'Tu navegador necesita soporte WebGL 2 para mostrar esta experiencia.';$('fatalError').hidden=false;});
