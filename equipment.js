import * as THREE from './vendor/three.module.min.js';

// Small, editable teaching props. Their dimensions are provisional references,
// not a claim to reproduce the user's exact physical equipment.
export function populateTables(ctx){
  const {root,fixed,box,cylinder,sphere,plane,textureCanvas,textTexture,material,natural,register,togglePC}=ctx;
  const rounded=natural.roundedBox;
  const metal=material('#75858c',{metalness:.55,roughness:.46});
  const graphite=material('#283840',{roughness:.72});
  function wire(parent,points,color,radius=.003){
    const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,18,radius,6,false),material(color));parent.add(mesh);return mesh;
  }
  function topLabel(parent,w,d,x,y,z,texture){const mesh=plane(parent,w,d,x,y,z,texture);mesh.rotation.x=-Math.PI/2;return mesh;}

  // A laptop replaces the large desktop monitor on the collaboration table.
  const laptop=new THREE.Group();laptop.position.set(-2.15,.831,.35);root.add(laptop);
  rounded(laptop,.46,.023,.32,0,0,0,metal,.018);
  const keyboard=textureCanvas(640,400,(g,w,h)=>{
    g.fillStyle='#9ba9ac';g.fillRect(0,0,w,h);
    for(let r=0;r<5;r++)for(let c=0;c<12;c++){g.fillStyle='#34464f';g.fillRect(28+c*49,20+r*39,41,29);g.fillStyle='#b5c0bd';g.font='11px Arial';g.fillText('1234567890QWERTYUIOPASDFGHJKLZXCVBNM'[(r*12+c)%36]||'·',37+c*49,39+r*39);}
    g.fillStyle='#7b8d92';g.fillRect(228,254,184,107);g.strokeStyle='#4f6e75';g.lineWidth=2;g.strokeRect(228,254,184,107);
  });
  topLabel(laptop,.425,.28,0,.012,0,keyboard);
  const lid=new THREE.Group();lid.position.set(0,.013,-.145);lid.rotation.x=-.14;laptop.add(lid);
  rounded(lid,.46,.286,.018,0,.143,0,graphite,.014);
  sphere(lid,.003,.003,.001,0,.276,.010,'#111c20');
  for(const x of [-.15,.15]){const hinge=cylinder(laptop,.008,.055,x,.015,-.143,graphite);hinge.rotation.z=Math.PI/2;}
  const laptopScreen=plane(lid,.427,.25,0,.145,.010,textTexture('','','#132c37','#132c37',1024,576));
  laptopScreen.material.toneMapped=false;
  register(laptop,'pc',{label:'Portátil',radius:.024,markerHeight:.52,activate:togglePC});

  // Tablet with touchable topic pages, lying naturally on the tabletop.
  const tablet=new THREE.Group();tablet.position.set(-1.12,.828,.51);tablet.rotation.y=-.16;root.add(tablet);
  rounded(tablet,.235,.018,.325,0,0,0,natural.surface('#c5cac7','plastic'),.016);
  const tabletScreen=topLabel(tablet,.208,.29,0,.011,0,textTexture('LUBIT','EXPLORA', '#ebfff6','#1b6676',640,880));
  tabletScreen.material.toneMapped=false;
  cylinder(tablet,.007,.002,0,.012,.151,'#7e9295');
  const tabletPages=[['EXPLORA','Robótica y creación'],['CONECTA','Programación y electrónica'],['COMPARTE','Ideas para aprender juntos']];
  tablet.userData.page=-1;
  const nextTabletPage=()=>{
    tablet.userData.page=(tablet.userData.page+1)%tabletPages.length;
    const [title,subtitle]=tabletPages[tablet.userData.page];
    tabletScreen.material.map.dispose();
    tabletScreen.material.map=textureCanvas(640,880,(g,w,h)=>{
      g.fillStyle='#e4f1e7';g.fillRect(0,0,w,h);g.fillStyle='#195768';g.font='600 35px Arial';g.fillText('LUBIT',48,78);
      g.fillStyle=['#167ca0','#218c57','#ca6e21'][tablet.userData.page];g.beginPath();g.arc(w/2,340,140,0,Math.PI*2);g.fill();
      g.strokeStyle='#f4fff5';g.lineWidth=11;g.strokeRect(250,270,140,140);g.beginPath();g.moveTo(265,340);g.lineTo(300,375);g.lineTo(365,305);g.stroke();
      g.fillStyle='#1c4c57';g.font='600 60px Arial';g.fillText(title,48,600);g.font='26px Arial';g.fillText(subtitle,48,663);
      g.fillStyle='#73bfa5';g.fillRect(48,752,170,9);g.fillStyle='#708b86';g.font='22px Arial';g.fillText('Toca para descubrir',48,810);
    });tabletScreen.material.needsUpdate=true;
  };
  nextTabletPage();
  register(tablet,'tablet',{label:'Tableta',radius:.013,markerHeight:.36,activate:nextTabletPage,actionLabel:()=> 'Cambiar actividad'});

  // A board and breadboard form one movable kit; jumper leads follow it.
  const kit=new THREE.Group();kit.position.set(2.24,.840,-.39);kit.rotation.y=-.12;root.add(kit);
  rounded(kit,.43,.018,.235,0,-.012,0,natural.woodMaterial,.016);
  rounded(kit,.162,.012,.105,-.115,.008,0,'#147da8',.008);
  for(const x of [-.18,-.053])for(const z of [-.036,.036]){cylinder(kit,.004,.004,x,.016,z,metal);cylinder(kit,.0018,.005,x,.019,z,graphite);}
  box(kit,.032,.028,.036,-.197,.02,-.015,metal);box(kit,.026,.025,.027,-.185,.019,.036,graphite);
  box(kit,.047,.013,.029,-.108,.021,.005,graphite);
  for(const z of [-.044,.044])for(let i=0;i<7;i++)box(kit,.010,.016,.011,-.16+i*.015,.022,z,graphite);
  const circuitPrint=textureCanvas(800,500,(g,w,h)=>{
    g.fillStyle='#1d7391';g.fillRect(0,0,w,h);g.strokeStyle='#488a99';g.lineWidth=4;
    for(let i=0;i<11;i++){const x=65+i*60,y=95+(i%3)*90;g.beginPath();g.moveTo(x,45);g.lineTo(x,y);g.lineTo(x+22,y+24);g.lineTo(x+22,450);g.stroke();}
    g.strokeStyle='#d4ded3';g.lineWidth=2;g.strokeRect(12,12,w-24,h-24);
    g.fillStyle='#dae4d6';g.font='bold 45px Arial';g.fillText('ARDUINO',330,170);g.font='26px Arial';g.fillText('UNO',620,170);
    g.font='19px Arial';for(let i=0;i<8;i++){g.fillText(String(i),90+i*75,57);g.fillText('A'+i,90+i*75,470);}
    g.strokeRect(255,220,260,122);g.strokeRect(34,190,120,160);
  });
  const print=topLabel(kit,.158,.101,-.115,.0145,0,circuitPrint);print.material.dispose();print.material=new THREE.MeshStandardMaterial({map:circuitPrint,roughness:.72});
  rounded(kit,.21,.026,.12,.093,.009,0,'#e9e8df',.007);
  const boardTexture=textureCanvas(600,320,(g,w,h)=>{
    g.fillStyle='#f8f2df';g.fillRect(0,0,w,h);g.strokeStyle='#c4634f';g.lineWidth=3;g.beginPath();g.moveTo(20,27);g.lineTo(w-20,27);g.stroke();
    g.strokeStyle='#4383a1';g.beginPath();g.moveTo(20,h-27);g.lineTo(w-20,h-27);g.stroke();
    g.fillStyle='#65726b';for(let y=68;y<270;y+=35)for(let x=28;x<580;x+=28)g.fillRect(x,y,5,6);
    g.fillStyle='#d6cdb7';g.fillRect(14,152,w-28,10);
  });
  topLabel(kit,.202,.116,.093,.023,0,boardTexture);
  wire(kit,[[-.1,.035,-.04],[-.02,.082,-.06],[.085,.06,-.05],[.12,.03,-.035]],'#d9443d');
  wire(kit,[[-.14,.035,.04],[-.01,.07,.08],[.10,.045,.07],[.15,.03,.035]],'#287cb5');
  wire(kit,[[-.06,.035,.03],[-.005,.048,.04],[.045,.035,.025]],'#dfa72b');
  for(const [x,y,z] of [[-.1,.032,-.04],[.12,.03,-.035],[-.14,.032,.04],[.15,.03,.035],[-.06,.032,.03],[.045,.03,.025]])rounded(kit,.009,.018,.009,x,y,z,graphite,.002);
  const ledMat=new THREE.MeshStandardMaterial({color:'#d7472f',emissive:'#ff401c',emissiveIntensity:.02,roughness:.35});
  sphere(kit,.013,.018,.013,.11,.04,-.006,ledMat);
  for(const x of [.104,.116])box(kit,.002,.022,.002,x,.025,-.006,metal);
  // A real component silhouette: axial resistor with colour bands and bent leads.
  const resistor=cylinder(kit,.0045,.035,.15,.036,.012,'#c6ab79');resistor.rotation.z=Math.PI/2;
  for(const [x,color] of [[.139,'#9b3d29'],[.146,'#262829'],[.154,'#c78626']]){
    const band=cylinder(kit,.0047,.003,x,.036,.012,color);band.rotation.z=Math.PI/2;
  }
  wire(kit,[[.12,.025,.012],[.12,.036,.012],[.132,.036,.012]],'#8d9995',.001);
  wire(kit,[[.168,.036,.012],[.18,.036,.012],[.18,.025,.012]],'#8d9995',.001);
  wire(kit,[[-.215,.018,-.015],[-.24,.025,-.085],[-.18,.022,-.12],[-.07,.018,-.12]],'#3e4c50',.003);
  rounded(kit,.024,.010,.015,-.07,.018,-.12,metal,.002);
  kit.userData.powered=false;
  const toggleLed=()=>{kit.userData.powered=!kit.userData.powered;};
  kit.userData.animate=(dt,time)=>{ledMat.emissiveIntensity=kit.userData.powered?(Math.sin(time*5)>0?3:.12):.02;};
  register(kit,'arduino',{label:'Arduino y protoboard',radius:.023,markerHeight:.39,activate:toggleLed,actionLabel:()=>kit.userData.powered?'Apagar LED':'Encender LED'});

  // The existing educational robot is now movable and its wheels animate.
  const robot=new THREE.Group();robot.position.set(2.43,.834,.16);root.add(robot);
  rounded(robot,.28,.035,.36,0,.03,0,natural.surface('#c4cdce','plastic'),.035);
  rounded(robot,.18,.095,.19,0,.105,.015,natural.surface('#e5e5d9','plastic'),.026);
  rounded(robot,.13,.012,.08,0,.16,.018,'#297c65',.008);
  for(const x of [-.038,.038])box(robot,.025,.012,.035,x,.175,.014,graphite);
  for(const x of [-.105,.105])for(const z of [-.13,.13])cylinder(robot,.007,.007,x,.052,z,metal);
  for(const x of [-.108,.108])for(const z of [-.11,.11]){
    rounded(robot,.04,.04,.045,x,.055,z,metal,.006);
    const axle=cylinder(robot,.005,.05,x>0?.135:-.135,.055,z,graphite);axle.rotation.z=Math.PI/2;
  }
  wire(robot,[[.05,.165,.02],[.09,.15,.11],[.108,.07,.11]],'#c74832',.0025);
  topLabel(robot,.07,.026,0,.155,.075,textTexture('LUBIT','','#23586b','#e5e5d9',640,200));
  const wheels=[];
  for(const x of [-.16,.16])for(const z of [-.11,.11]){
    const wheel=new THREE.Group();wheel.position.set(x,.055,z);wheel.rotation.z=Math.PI/2;robot.add(wheel);
    cylinder(wheel,.07,.045,0,0,0,natural.surface('#272b2b','plastic'));
    for(const side of [-1,1]){
      cylinder(wheel,.035,.004,0,side*.024,0,'#c4b58d');
      cylinder(wheel,.01,.006,0,side*.027,0,metal);
    }
    for(let i=0;i<16;i++){const a=i*Math.PI/8;const tread=rounded(wheel,.013,.047,.01,Math.sin(a)*.069,0,Math.cos(a)*.069,graphite,.002);tread.rotation.y=a;}
    // Wheel tread instances follow their wheel, preserving the rotation animation.
    const treads=wheel.children.filter(m=>m.geometry===wheel.children.at(-1).geometry);
    const treadInstances=new THREE.InstancedMesh(treads[0].geometry,treads[0].material,treads.length);
    for(const [i,tread] of treads.entries()){tread.updateMatrix();treadInstances.setMatrixAt(i,tread.matrix);wheel.remove(tread);}wheel.add(treadInstances);
    wheels.push(wheel);
  }
  rounded(robot,.12,.065,.025,0,.19,-.08,'#377a88',.007);
  for(const x of [-.034,.034]){
    const sensor=cylinder(robot,.023,.025,x,.2,-.105,metal);sensor.rotation.x=Math.PI/2;
    sphere(robot,.018,.018,.003,x,.2,-.12,graphite);
  }
  robot.userData.powered=false;
  robot.userData.animate=dt=>{if(robot.userData.powered)for(const wheel of wheels)wheel.rotateY(dt*4);};
  register(robot,'robot',{label:'Robot educativo',radius:.02,markerHeight:.46,activate:()=>{robot.userData.powered=!robot.userData.powered;},actionLabel:()=>robot.userData.powered?'Detener ruedas':'Activar ruedas'});

  // A pair of recognizable VR hand controllers, rather than anonymous blocks.
  for(const [id,x,z,angle] of [['controller-left',1.03,.14,.15],['controller-right',1.31,-.04,-.18]]){
    const controller=new THREE.Group();controller.position.set(x,.837,z);controller.rotation.y=angle;root.add(controller);
    rounded(controller,.047,.034,.13,0,0,.025,natural.surface('#e9e8df','plastic'),.018);
    sphere(controller,.045,.025,.05,0,.014,-.035,'#e9ecdf');
    const ring=new THREE.Mesh(new THREE.TorusGeometry(.051,.006,6,24),material('#dfe6db'));ring.rotation.x=-Math.PI/2;ring.position.set(0,.045,-.035);controller.add(ring);
    cylinder(controller,.009,.009,-.015,.037,-.044,graphite);cylinder(controller,.005,.004,.014,.038,-.028,material('#677d79'));
    wire(controller,[[0,-.005,.085],[.023,.002,.105],[.031,.002,.13],[.011,.002,.145],[-.01,.002,.115],[0,-.005,.085]],'#707976',.0015);
    register(controller,id,{kind:'controller',label:id==='controller-left'?'Mando izquierdo':'Mando derecho',radius:.024,markerHeight:.33,marker:false});
  }

  // Everyday workshop details: notebook, pen cup, a charging lead and a kit tray.
  const notebook=new THREE.Group();notebook.position.set(2.14,.825,.69);notebook.rotation.y=.19;fixed.add(notebook);
  rounded(notebook,.25,.012,.31,0,0,0,'#b76b39',.009);rounded(notebook,.235,.010,.296,.003,.009,0,'#e6e0cf',.005);
  for(const y of [.007,.010,.013])box(notebook,.230,.0006,.002,.003,y,.149,'#bfb9a9');
  const bindingGeometry=new THREE.TorusGeometry(.008,.0012,6,14);
  for(let z=-.13;z<=.135;z+=.027){const loop=new THREE.Mesh(bindingGeometry,metal);loop.position.set(-.119,.010,z);notebook.add(loop);}
  const notes=textureCanvas(600,760,(g,w,h)=>{
    g.fillStyle='#f9f1dc';g.fillRect(0,0,w,h);g.strokeStyle='#aabec0';g.lineWidth=1.4;for(let y=145;y<h;y+=51){g.beginPath();g.moveTo(55,y);g.lineTo(w-25,y);g.stroke();}
    g.strokeStyle='#d09b89';g.beginPath();g.moveTo(84,0);g.lineTo(84,h);g.stroke();
    g.fillStyle='#315d72';g.font='italic 39px "Segoe Print", cursive';g.fillText('Ideas para LUBIT',104,104);g.font='italic 30px "Segoe Print", cursive';
    ['1. Explorar','2. Probar el LED','3. Compartir la idea'].forEach((line,i)=>g.fillText(line,100,200+i*102));
    g.strokeStyle='#517385';g.lineWidth=3;g.beginPath();g.arc(330,560,42,0,Math.PI*2);g.stroke();g.strokeRect(309,605,42,21);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;g.beginPath();g.moveTo(330+Math.cos(a)*57,560+Math.sin(a)*57);g.lineTo(330+Math.cos(a)*72,560+Math.sin(a)*72);g.stroke();}
    g.fillStyle='#9c8a6a';for(let y=35;y<h;y+=47){g.beginPath();g.arc(25,y,7,0,Math.PI*2);g.fill();}
  });
  topLabel(notebook,.231,.292,.003,.015,0,notes);
  const pencil=new THREE.Group();pencil.position.set(.06,.021,.005);pencil.rotation.y=.27;notebook.add(pencil);
  const barrel=new THREE.Mesh(new THREE.CylinderGeometry(.004,.004,.17,6),material('#c79537'));barrel.rotation.x=Math.PI/2;pencil.add(barrel);
  const point=new THREE.Mesh(new THREE.ConeGeometry(.004,.022,6),material('#c7ae87'));point.rotation.x=-Math.PI/2;point.position.z=-.096;pencil.add(point);
  const graphiteTip=new THREE.Mesh(new THREE.ConeGeometry(.0015,.007,6),graphite);graphiteTip.rotation.x=-Math.PI/2;graphiteTip.position.z=-.106;pencil.add(graphiteTip);
  const eraser=cylinder(pencil,.0043,.012,0,0,.091,'#b9857a');eraser.rotation.x=Math.PI/2;
  natural.contactShadow(notebook,.31,.36,0,-.005,0,.5);
  const cup=new THREE.Group();cup.position.set(-2.57,.819,-.05);fixed.add(cup);
  const cupProfile=[new THREE.Vector2(0,0),new THREE.Vector2(.04,0),new THREE.Vector2(.044,.006),new THREE.Vector2(.045,.084),new THREE.Vector2(.04,.087),new THREE.Vector2(.037,.08),new THREE.Vector2(.036,.009),new THREE.Vector2(0,.009)];
  cup.add(new THREE.Mesh(new THREE.LatheGeometry(cupProfile,24),natural.surface('#c8cbb9','plastic')));
  natural.contactShadow(cup,.13,.13,0,.001,0,.7);
  for(const [i,color] of ['#355b8c','#b24c39','#45825a','#d5a238'].entries()){
    const pen=cylinder(cup,.004,.17,(i-1.5)*.013,.12,(i%2)*.015-.009,color);pen.rotation.z=(i-1.5)*.09;
  }
  // The portable laptop uses its internal battery; no fixed cable remains behind when lifted.
  // An open organizer with compartments and identifiable loose electronics.
  const tray=new THREE.Group();tray.position.set(1.45,.826,.67);tray.rotation.y=-.10;fixed.add(tray);
  const trayBlue=natural.surface('#227eb2','plastic'),trayInside=natural.surface('#80abc0','plastic');
  rounded(tray,.47,.014,.29,0,0,0,trayBlue,.018);
  for(const x of [-.229,.229])rounded(tray,.012,.083,.29,x,.043,0,trayBlue,.006);
  for(const z of [-.139,.139])rounded(tray,.47,.083,.012,0,.043,z,trayBlue,.006);
  for(const x of [-.075,.075])box(tray,.006,.06,.265,x,.033,0,trayInside);
  rounded(tray,.1,.012,.09,-.15,.018,-.035,'#298b65',.006);
  for(const x of [-.178,-.144,-.11])box(tray,.018,.019,.033,x,.035,-.035,graphite);
  for(let i=0;i<4;i++){
    const x=-.035+i*.021;
    cylinder(tray,.009,.022,x,.025,.035,i%2?'#385e75':'#ad6c32');
    natural.rod(tray,[x-.003,.02,.03],[x-.003,.01,.055],.001,metal);
  }
  for(let i=0;i<3;i++)wire(tray,[[.10,.022,-.07+i*.025],[.15,.045,-.08+i*.025],[.20,.028,.02+i*.02],[.16,.016,.08]],['#b94436','#d5ad38','#3b7894'][i],.002);
  natural.contactShadow(tray,.58,.40,0,-.002,0,.6);

  // Mouse on a fabric pad, a mug and a slightly skewed worksheet, without crowding the tables.
  const mouseArea=new THREE.Group();mouseArea.position.set(-2.38,.821,.73);mouseArea.rotation.y=-.12;fixed.add(mouseArea);
  rounded(mouseArea,.23,.004,.19,0,0,0,natural.surface('#344d59','fabric'),.022);
  // A wireless mouse has a domed shell and no loose, unfinished cable.
  rounded(mouseArea,.060,.006,.096,.012,.005,-.005,graphite,.025);
  const mouseShell=new THREE.Mesh(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),natural.surface('#303c43','plastic'));mouseShell.scale.set(.030,.025,.048);mouseShell.position.set(.012,.008,-.005);mouseArea.add(mouseShell);
  const scroll=cylinder(mouseArea,.005,.013,.012,.031,-.025,'#78817e');scroll.rotation.z=Math.PI/2;
  wire(mouseArea,[[.012,.032,-.01],[.012,.030,-.025],[.012,.025,-.039]],'#657276',.0005);
  const mug=new THREE.Group();mug.position.set(-1.08,.819,.15);mug.rotation.y=.7;fixed.add(mug);
  const profile=[new THREE.Vector2(0,0),new THREE.Vector2(.031,0),new THREE.Vector2(.04,.082),new THREE.Vector2(.036,.084),new THREE.Vector2(.028,.009),new THREE.Vector2(0,.009)];
  const ceramic=new THREE.MeshStandardMaterial({color:'#e3ddc9',roughness:.3});
  mug.add(new THREE.Mesh(new THREE.LatheGeometry(profile,40),ceramic));
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.038,.002,8,40),ceramic);rim.rotation.x=Math.PI/2;rim.position.y=.083;mug.add(rim);
  cylinder(mug,.0335,.001,0,.069,0,material('#513829',{roughness:.25}));
  const handle=new THREE.Mesh(new THREE.TorusGeometry(.023,.005,10,32),ceramic);handle.scale.set(.78,1.08,1);handle.position.set(.039,.045,0);mug.add(handle);
  natural.contactShadow(mug,.12,.12,0,.001,0,.7);
  const sheet=new THREE.Group();sheet.position.set(-2.12,.820,-.46);sheet.rotation.y=-.19;fixed.add(sheet);
  rounded(sheet,.20,.001,.28,0,0,0,'#f0ebda',.002);
  const work=textureCanvas(480,640,(g,w,h)=>{
    g.fillStyle='#f3eedf';g.fillRect(0,0,w,h);g.fillStyle='#456b77';g.font='28px Arial';g.fillText('Notas de la práctica',32,55);g.strokeStyle='#829b9b';g.lineWidth=2;
    for(let y=110;y<460;y+=43){g.beginPath();g.moveTo(32,y);g.lineTo(w-32,y);g.stroke();}
    g.font='italic 22px "Segoe Print", cursive';g.fillText('Conectar · probar · crear',38,155);g.strokeRect(70,482,130,90);g.beginPath();g.moveTo(200,525);g.lineTo(340,525);g.stroke();g.beginPath();g.arc(359,525,20,0,Math.PI*2);g.stroke();
  });topLabel(sheet,.196,.276,0,.001,0,work);

  return {laptopScreen};
}
