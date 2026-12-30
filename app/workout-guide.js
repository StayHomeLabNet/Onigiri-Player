'use strict';
// 3D WebGL articulated mannequin & 2D fallback movement guide for workout exercises.
window.createWorkoutGuide = function(root,translate) {
  const tr = translate;
  const supported = [
    'デッドバグ','プランク','サイドプランク（右）','サイドプランク（左）','バードドッグ',
    'キャット・カウ','肩回し','ヒップリフト','スクワット','リバースランジ','カーフレイズ',
    '腕立て伏せ','マウンテンクライマー','休憩','ストレッチ'
  ];

  let name = '', displayTitle = '', elapsed = 0, last = 0, frame = 0, playing = true, sessionPaused = false;

  // --- DOM layout ---
  const header = document.createElement('div'); header.className = 'workout-guide-head';
  const heading = document.createElement('strong');
  const legend = document.createElement('span'); legend.className = 'workout-guide-legend';
  const legendDot = document.createElement('i'); legendDot.className = 'workout-guide-dot';
  const legendText = document.createElement('span');
  legendText.textContent = tr('色付き＝主に使う部位・動かす手足','Highlighted = active muscles / moving limbs');
  legend.append(legendDot,legendText);
  header.append(heading,legend);

  const stage = document.createElement('div'); stage.className = 'workout-guide-stage';
  const canvas3d = document.createElement('canvas');
  canvas3d.width = 640; canvas3d.height = 340;
  canvas3d.className = 'workout-guide-canvas3d';
  canvas3d.setAttribute('role','img');
  const canvas = document.createElement('canvas');
  canvas.width = 600; canvas.height = 280;
  canvas.setAttribute('role','img');

  const overlay = document.createElement('div'); overlay.className = 'workout-guide-overlay';
  const angleBar = document.createElement('div'); angleBar.className = 'workout-guide-angles';
  const angleButtons = [];
  const dragHint = document.createElement('span'); dragHint.className = 'workout-guide-hint';
  dragHint.textContent = tr('ドラッグで回転','Drag to rotate');
  overlay.append(angleBar,dragHint);

  const breathBar = document.createElement('div'); breathBar.className = 'workout-guide-breath';
  const breathLabel = document.createElement('span');
  const breathFill = document.createElement('div'); breathFill.className = 'workout-guide-breath-fill';
  const breathTrack = document.createElement('div'); breathTrack.className = 'workout-guide-breath-track';
  breathTrack.append(breathFill);
  breathBar.append(breathLabel,breathTrack);

  stage.append(canvas3d,canvas,overlay,breathBar);

  const cue = document.createElement('p'), tip = document.createElement('p');
  const controls = document.createElement('div'); controls.className = 'row';
  const pause = document.createElement('button'); pause.type = 'button';
  const speed = document.createElement('select');
  speed.setAttribute('aria-label',tr('見本の再生速度','Demonstration speed'));
  for (const [label,value] of [['1×','1'],['0.5×','0.5'],['0.25×','0.25']]) speed.add(new Option(label,value));
  const easyLabel = document.createElement('label'), easy = document.createElement('input');
  const easyTextNode = document.createTextNode(tr('やさしい動作','Easier variation'));
  easy.type = 'checkbox'; easyLabel.append(easy,easyTextNode);
  const viewLabel = document.createElement('label'), view = document.createElement('select');
  const viewTextNode = document.createTextNode(tr('表示','View'));
  viewLabel.append(viewTextNode,view);
  view.add(new Option(tr('3D WebGL','3D WebGL'),'3d'));
  view.add(new Option(tr('2D','2D'),'2d'));
  controls.append(pause,speed,easyLabel,viewLabel);
  root.append(header,stage,cue,tip,controls);

  // --- Camera state ---
  let camYaw = -0.68, camPitch = 0.24, camDist = 3.2, zoomScale = 1.0, targetYaw = -0.68, targetPitch = 0.24;
  let camPreset = 'iso', autoOrbit = false, dragging = false, dragX = 0, dragY = 0;

  function setPreset(preset) {
    camPreset = preset;
    autoOrbit = preset === 'orbit';
    if (preset === 'iso') { targetYaw = -0.68; targetPitch = 0.24; }
    else if (preset === 'side') { targetYaw = 0.0; targetPitch = 0.14; }
    else if (preset === 'front') { targetYaw = -Math.PI / 2; targetPitch = 0.16; }
    else if (preset === 'orbit') { targetPitch = 0.24; }
    for (const btn of angleButtons) btn.setAttribute('aria-pressed',String(btn.dataset.preset === preset));
  }

  const angleDefs = [
    ['iso','斜め','3/4'],
    ['side','横','Side'],
    ['front','正面','Front'],
    ['orbit','自動回転','Orbit']
  ];
  for (const [id,ja,en] of angleDefs) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.dataset.preset = id;
    btn.textContent = tr(ja,en);
    btn.onclick = () => setPreset(id);
    angleBar.append(btn);
    angleButtons.push(btn);
  }
  setPreset('iso');

  canvas3d.addEventListener('pointerdown',e => {
    dragging = true; dragX = e.clientX; dragY = e.clientY;
    autoOrbit = false;
    for (const btn of angleButtons) btn.setAttribute('aria-pressed','false');
    canvas3d.setPointerCapture?.(e.pointerId);
  });
  canvas3d.addEventListener('pointermove',e => {
    if (!dragging) return;
    const dx = e.clientX - dragX, dy = e.clientY - dragY;
    dragX = e.clientX; dragY = e.clientY;
    targetYaw -= dx * 0.011;
    targetPitch = Math.max(0.05,Math.min(1.15,targetPitch + dy * 0.008));
  });
  const endDrag = () => { dragging = false; };
  canvas3d.addEventListener('pointerup',endDrag);
  canvas3d.addEventListener('pointercancel',endDrag);
  canvas3d.addEventListener('wheel',e => {
    e.preventDefault();
    zoomScale = Math.max(0.7,Math.min(1.45,zoomScale + e.deltaY * 0.0008));
  },{passive:false});

  // --- Context setup ---
  const context = canvas.getContext('2d');
  const gl = canvas3d.getContext('webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true})
    || canvas3d.getContext('experimental-webgl',{antialias:true,alpha:true,preserveDrawingBuffer:true});
  let webglReady = Boolean(gl);

  function updateViewVisibility() {
    const use3d = view.value === '3d' && webglReady;
    canvas3d.hidden = !use3d;
    overlay.hidden = !use3d;
    breathBar.hidden = !use3d;
    canvas.hidden = use3d;
  }
  if (!gl) { view.value = '2d'; view.options[0].disabled = true; }
  view.onchange = updateViewVisibility;
  updateViewVisibility();

  // --- Math utilities ---
  const v3 = (x,y,z) => [x,y,z];
  const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale = (a,s) => [a[0]*s,a[1]*s,a[2]*s];
  const lerp = (a,b,t) => a + (b - a) * t;
  const lerp3 = (a,b,t) => [lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const len = a => Math.hypot(a[0],a[1],a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0]/l,a[1]/l,a[2]/l]; };
  const smooth = t => t * t * (3 - 2 * t);

  function mat4Perspective(fov,aspect,near,far) {
    const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
    return new Float32Array([
      f/aspect,0,0,0,
      0,f,0,0,
      0,0,(far+near)*nf,-1,
      0,0,2*far*near*nf,0
    ]);
  }
  function mat4LookAt(eye,center,up) {
    const z = norm(sub(eye,center));
    const x = norm(cross(up,z));
    const y = cross(z,x);
    return new Float32Array([
      x[0],y[0],z[0],0,
      x[1],y[1],z[1],0,
      x[2],y[2],z[2],0,
      -dot(x,eye),-dot(y,eye),-dot(z,eye),1
    ]);
  }
  function mat4Mul(a,b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
      }
    }
    return out;
  }
  function mat4Basis(origin,xAxis,yAxis,zAxis,sx,sy,sz) {
    return new Float32Array([
      xAxis[0]*sx,xAxis[1]*sx,xAxis[2]*sx,0,
      yAxis[0]*sy,yAxis[1]*sy,yAxis[2]*sy,0,
      zAxis[0]*sz,zAxis[1]*sz,zAxis[2]*sz,0,
      origin[0],origin[1],origin[2],1
    ]);
  }
  function basisFromSegment(a,b) {
    const dir = sub(b,a), length = len(dir);
    const y = length > 1e-5 ? scale(dir,1/length) : [0,1,0];
    const ref = Math.abs(y[1]) < 0.92 ? [0,1,0] : [1,0,0];
    const x = norm(cross(ref,y));
    const z = cross(x,y);
    return {mid:lerp3(a,b,0.5),length,x,y,z};
  }

  function parseColor(cssColor,fallback) {
    const raw = (cssColor || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(raw)) {
      const n = parseInt(raw.slice(1),16);
      return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
    }
    if (/^#[0-9a-f]{3}$/i.test(raw)) {
      return [
        parseInt(raw[1]+raw[1],16)/255,
        parseInt(raw[2]+raw[2],16)/255,
        parseInt(raw[3]+raw[3],16)/255
      ];
    }
    const rgb = raw.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (rgb) return [Number(rgb[1])/255,Number(rgb[2])/255,Number(rgb[3])/255];
    return fallback;
  }

  // --- WebGL resources (Lit solid meshes + unlit lines) ---
  let litProg, lineProg, meshes = {}, gridBuf, gridCount = 0;

  function createMesh(positions,normals,indices) {
    const pBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,pBuf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(positions),gl.STATIC_DRAW);
    const nBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,nBuf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(normals),gl.STATIC_DRAW);
    const iBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,iBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW);
    return {pBuf,nBuf,iBuf,count:indices.length};
  }

  function buildSphere(lat = 14,lon = 20) {
    const pos = [], nrm = [], idx = [];
    for (let y = 0; y <= lat; y++) {
      const v = y / lat, phi = v * Math.PI;
      const sp = Math.sin(phi), cp = Math.cos(phi);
      for (let x = 0; x <= lon; x++) {
        const u = x / lon, theta = u * Math.PI * 2;
        const nx = sp * Math.cos(theta), ny = cp, nz = sp * Math.sin(theta);
        pos.push(nx,ny,nz); nrm.push(nx,ny,nz);
      }
    }
    for (let y = 0; y < lat; y++) {
      for (let x = 0; x < lon; x++) {
        const a = y*(lon+1)+x, b = a+lon+1;
        idx.push(a,b,a+1,b,b+1,a+1);
      }
    }
    return createMesh(pos,nrm,idx);
  }

  // Smooth tapered limb cylinder along Y in [-0.5, 0.5]
  function buildLimb(rTop = 0.85,rBot = 1.0,seg = 18) {
    const pos = [], nrm = [], idx = [];
    const rings = [
      [-0.5,rBot*0.72,-0.65],
      [-0.42,rBot,-0.15],
      [0.0,(rTop+rBot)*0.54,0.0],
      [0.42,rTop,0.15],
      [0.5,rTop*0.72,0.65]
    ];
    for (let r = 0; r < rings.length; r++) {
      const [y,rad,ny] = rings[r];
      const nr = Math.sqrt(Math.max(0.01,1 - ny*ny));
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(ca*rad,y,sa*rad);
        nrm.push(ca*nr,ny,sa*nr);
      }
    }
    for (let r = 0; r < rings.length - 1; r++) {
      for (let i = 0; i < seg; i++) {
        const a = r*(seg+1)+i, b = a+seg+1;
        idx.push(a,b,a+1,b,b+1,a+1);
      }
    }
    return createMesh(pos,nrm,idx);
  }

  function buildBox() {
    const faces = [
      [[0,1,0],[[-.5,.5,-.5],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5]]],
      [[0,-1,0],[[-.5,-.5,.5],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5]]],
      [[0,0,1],[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],
      [[0,0,-1],[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]],
      [[1,0,0],[[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]]],
      [[-1,0,0],[[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]]]
    ];
    const pos = [], nrm = [], idx = [];
    faces.forEach(([n,verts],fi) => {
      verts.forEach(v => { pos.push(...v); nrm.push(...n); });
      const base = fi * 4;
      idx.push(base,base+1,base+2,base,base+2,base+3);
    });
    return createMesh(pos,nrm,idx);
  }

  function buildDisc(seg = 24) {
    const pos = [0,0,0], nrm = [0,1,0], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      pos.push(Math.cos(a),0,Math.sin(a));
      nrm.push(0,1,0);
    }
    for (let i = 1; i <= seg; i++) idx.push(0,i+1,i);
    return createMesh(pos,nrm,idx);
  }

  function compileProgram(vsSrc,fsSrc) {
    const compile = (type,src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s,src); gl.compileShader(s);
      if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s) || 'WebGL shader failed');
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p,compile(gl.VERTEX_SHADER,vsSrc));
    gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'WebGL program failed');
    return p;
  }

  function initWebglResources() {
    litProg = compileProgram(
      `attribute vec3 a_pos;
       attribute vec3 a_nrm;
       uniform mat4 u_vp;
       uniform mat4 u_model;
       varying vec3 v_nrm;
       varying vec3 v_world;
       void main() {
         vec4 world = u_model * vec4(a_pos, 1.0);
         v_world = world.xyz;
         v_nrm = normalize(mat3(u_model) * a_nrm);
         gl_Position = u_vp * world;
       }`,
      `precision mediump float;
       varying vec3 v_nrm;
       varying vec3 v_world;
       uniform vec3 u_color;
       uniform float u_alpha;
       uniform float u_emissive;
       uniform vec3 u_eye;
       uniform float u_unlit;
       void main() {
         if (u_unlit > 0.5) {
           gl_FragColor = vec4(u_color, u_alpha);
           return;
         }
         vec3 N = normalize(v_nrm);
         vec3 V = normalize(u_eye - v_world);
         vec3 L1 = normalize(vec3(2.2, 3.8, 2.6));
         vec3 L2 = normalize(vec3(-2.6, 1.4, -1.8));
         float diff1 = max(dot(N, L1), 0.0);
         float diff2 = max(dot(N, L2), 0.0) * 0.35;
         float hemi = 0.5 + 0.5 * N.y;
         vec3 ambient = mix(vec3(0.24, 0.27, 0.34), vec3(0.56, 0.62, 0.72), hemi) * 0.62;
         vec3 H = normalize(L1 + V);
         float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.26;
         float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8) * (0.28 + u_emissive * 0.35);
         vec3 col = u_color * (ambient + diff1 * 0.78 + diff2) + vec3(spec) + mix(vec3(0.75, 0.85, 1.0), u_color, 0.5) * rim + u_color * u_emissive * 0.22;
         gl_FragColor = vec4(col, u_alpha);
       }`
    );
    lineProg = compileProgram(
      `attribute vec3 a_pos;
       uniform mat4 u_vp;
       void main() { gl_Position = u_vp * vec4(a_pos, 1.0); }`,
      `precision mediump float;
       uniform vec4 u_color;
       void main() { gl_FragColor = u_color; }`
    );

    meshes.sphere = buildSphere(14,20);
    meshes.limb = buildLimb(0.86,1.0,18);
    meshes.limbSlim = buildLimb(0.76,0.94,16);
    meshes.box = buildBox();
    meshes.disc = buildDisc(24);

    // Floor grid lines at y = 0.002
    const g = [];
    const extent = 2.0, step = 0.4;
    for (let i = -5; i <= 5; i++) {
      const p = i * step;
      g.push(-extent,0.002,p, extent,0.002,p);
      g.push(p,0.002,-extent, p,0.002,extent);
    }
    gridCount = g.length / 3;
    gridBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,gridBuf);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(g),gl.STATIC_DRAW);
  }
  if (gl) {
    try { initWebglResources(); }
    catch (error) { console.warn('Workout WebGL unavailable:',error); webglReady = false; view.value = '2d'; view.options[0].disabled = true; updateViewVisibility(); }
    canvas3d.addEventListener('webglcontextlost',event => {
      event.preventDefault();
      webglReady = false;
      updateViewVisibility();
    });
    canvas3d.addEventListener('webglcontextrestored',() => {
      try { initWebglResources(); webglReady = true; view.options[0].disabled = false; updateViewVisibility(); }
      catch (error) { console.warn('Workout WebGL restore failed:',error); webglReady = false; updateViewVisibility(); }
    });
  }

  function drawMesh(mesh,model,color,alpha = 1,emissive = 0,unlit = 0) {
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.pBuf);
    const aPos = gl.getAttribLocation(litProg,'a_pos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos,3,gl.FLOAT,false,0,0);

    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.nBuf);
    const aNrm = gl.getAttribLocation(litProg,'a_nrm');
    gl.enableVertexAttribArray(aNrm);
    gl.vertexAttribPointer(aNrm,3,gl.FLOAT,false,0,0);

    gl.uniformMatrix4fv(gl.getUniformLocation(litProg,'u_model'),false,model);
    gl.uniform3fv(gl.getUniformLocation(litProg,'u_color'),color);
    gl.uniform1f(gl.getUniformLocation(litProg,'u_alpha'),alpha);
    gl.uniform1f(gl.getUniformLocation(litProg,'u_emissive'),emissive);
    gl.uniform1f(gl.getUniformLocation(litProg,'u_unlit'),unlit);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,mesh.iBuf);
    gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_SHORT,0);
  }

  // --- Exercise 3D Pose Solver ---
  // Coordinate system: X = right (facing direction for side poses is -X), Y = up (floor is y = 0), Z = depth (left = +Z, right = -Z)
  function poseForExercise(exName,phase,isEasy) {
    const s = (1 - Math.cos(phase * Math.PI * 2)) / 2; // 0 -> 1 -> 0 smooth
    const half = phase < 0.5 ? smooth(phase * 2) : smooth((1 - phase) * 2);
    const altA = phase < 0.5 ? Math.sin(phase * 2 * Math.PI) : 0; // first half 0->1->0
    const altB = phase >= 0.5 ? Math.sin((phase - 0.5) * 2 * Math.PI) : 0; // second half 0->1->0
    const ef = isEasy ? 0.55 : 1.0;

    // Default neutral standing pose facing -X, feet at y = 0.04
    const P = {
      pelvis: v3(0,0.92,0),
      chest: v3(0,1.36,0),
      neck: v3(0,1.49,0),
      head: v3(0,1.64,0),
      lookDir: v3(-1,0,0),
      shoulderL: v3(0,1.40,0.20),
      shoulderR: v3(0,1.40,-0.20),
      elbowL: v3(0.02,1.11,0.25),
      elbowR: v3(0.02,1.11,-0.25),
      wristL: v3(-0.04,0.84,0.24),
      wristR: v3(-0.04,0.84,-0.24),
      hipL: v3(0,0.90,0.12),
      hipR: v3(0,0.90,-0.12),
      kneeL: v3(-0.02,0.48,0.13),
      kneeR: v3(-0.02,0.48,-0.13),
      ankleL: v3(0.02,0.06,0.13),
      ankleR: v3(0.02,0.06,-0.13),
      toeL: v3(-0.12,0.03,0.13),
      toeR: v3(-0.12,0.03,-0.13)
    };
    let active = new Set();
    let mat = false;
    let breath = {text: tr('自然な呼吸','Breathe naturally'), ratio: 0.5};
    let centerY = 0.78;
    let guideLine = null;

    if (exName === 'スクワット') {
      const d = s * ef;
      const hipX = 0.34 * d, hipY = 0.92 - 0.38 * d;
      P.pelvis = v3(hipX,hipY,0);
      P.hipL = v3(hipX,hipY - 0.02,0.14);
      P.hipR = v3(hipX,hipY - 0.02,-0.14);
      P.chest = v3(hipX - 0.22 * d,hipY + 0.43 - 0.04 * d,0);
      P.neck = add(P.chest,v3(-0.05 * d,0.13,0));
      P.head = add(P.neck,v3(-0.03 * d,0.15,0));
      P.lookDir = v3(-1,-0.08 * d,0);
      P.shoulderL = add(P.chest,v3(0,0.03,0.20));
      P.shoulderR = add(P.chest,v3(0,0.03,-0.20));
      // Arms reach forward for balance as hips drop
      P.elbowL = add(P.shoulderL,v3(-0.12 - 0.20 * d,-0.26 + 0.20 * d,0.02));
      P.elbowR = add(P.shoulderR,v3(-0.12 - 0.20 * d,-0.26 + 0.20 * d,-0.02));
      P.wristL = add(P.elbowL,v3(-0.10 - 0.22 * d,-0.24 + 0.22 * d,-0.02));
      P.wristR = add(P.elbowR,v3(-0.10 - 0.22 * d,-0.24 + 0.22 * d,0.02));
      P.kneeL = v3(-0.14 * d,0.48 - 0.05 * d,0.16);
      P.kneeR = v3(-0.14 * d,0.48 - 0.05 * d,-0.16);
      P.ankleL = v3(0.02,0.06,0.15);
      P.ankleR = v3(0.02,0.06,-0.15);
      P.toeL = v3(-0.13,0.03,0.16);
      P.toeR = v3(-0.13,0.03,-0.16);
      active = new Set(['pelvis','thighL','thighR','calfL','calfR']);
      breath = phase < 0.5
        ? {text: tr('吸う · ゆっくり下ろす','Inhale · Lower'), ratio: phase * 2}
        : {text: tr('吐く · 床を押して立つ','Exhale · Stand up'), ratio: (1 - phase) * 2};
    } else if (exName === 'プランク') {
      mat = true; centerY = 0.34;
      const br = Math.sin(phase * Math.PI * 2) * 0.014;
      const shY = 0.42 + br, hipY = isEasy ? 0.34 + br : 0.39 + br;
      P.chest = v3(-0.42,shY,0);
      P.neck = v3(-0.56,shY + 0.04,0);
      P.head = v3(-0.70,shY + 0.06,0);
      P.lookDir = v3(-0.35,-0.94,0);
      P.pelvis = v3(0.05,hipY,0);
      P.shoulderL = v3(-0.42,shY,0.19);
      P.shoulderR = v3(-0.42,shY,-0.19);
      P.elbowL = v3(-0.44,0.06,0.19);
      P.elbowR = v3(-0.44,0.06,-0.19);
      P.wristL = v3(-0.72,0.05,0.12);
      P.wristR = v3(-0.72,0.05,-0.12);
      P.hipL = v3(0.05,hipY,0.12);
      P.hipR = v3(0.05,hipY,-0.12);
      if (isEasy) {
        P.kneeL = v3(0.45,0.06,0.12);
        P.kneeR = v3(0.45,0.06,-0.12);
        P.ankleL = v3(0.76,0.16,0.12);
        P.ankleR = v3(0.76,0.16,-0.12);
        P.toeL = v3(0.84,0.12,0.12);
        P.toeR = v3(0.84,0.12,-0.12);
      } else {
        P.kneeL = v3(0.46,0.23,0.11);
        P.kneeR = v3(0.46,0.23,-0.11);
        P.ankleL = v3(0.84,0.11,0.11);
        P.ankleR = v3(0.84,0.11,-0.11);
        P.toeL = v3(0.86,0.03,0.11);
        P.toeR = v3(0.86,0.03,-0.11);
      }
      active = new Set(['torso','pelvis','upperArmL','upperArmR']);
      guideLine = [P.head, isEasy ? P.kneeL : P.ankleL];
      breath = {text: tr('体幹を保って自然な呼吸','Brace core · Breathe steadily'), ratio: 0.35 + 0.3 * s};
    } else if (exName === 'サイドプランク（右）' || exName === 'サイドプランク（左）') {
      mat = true; centerY = 0.42;
      const rightSide = exName === 'サイドプランク（右）';
      const dir = rightSide ? 1 : -1;
      const br = Math.sin(phase * Math.PI * 2) * 0.015;
      // Body oriented along X, facing +Z (or -Z)
      const shY = 0.56 + br, hipY = (isEasy ? 0.36 : 0.42) + br;
      P.chest = v3(-0.34,shY,0);
      P.pelvis = v3(0.10,hipY,0);
      P.neck = v3(-0.48,shY + 0.05,0);
      P.head = v3(-0.62,shY + 0.10,0);
      P.lookDir = v3(0,0,dir);
      // Bottom shoulder supports on forearm, top shoulder stacked above
      const botSh = v3(-0.34,shY - 0.16,0);
      const topSh = v3(-0.34,shY + 0.16,0);
      const botEl = v3(-0.36,0.06,0);
      const botWr = v3(-0.36,0.05,dir * 0.28);
      const topEl = v3(-0.18,shY + 0.20,-dir * 0.04);
      const topWr = v3(0.06,hipY + 0.16,0);
      const botHip = v3(0.10,hipY - 0.10,0);
      const topHip = v3(0.10,hipY + 0.10,0);
      const botKn = isEasy ? v3(0.46,0.07,-dir * 0.08) : v3(0.50,0.22,0);
      const topKn = isEasy ? v3(0.50,0.24,dir * 0.04) : v3(0.50,0.32,0);
      const botAn = isEasy ? v3(0.68,0.07,-dir * 0.30) : v3(0.88,0.07,0);
      const topAn = isEasy ? v3(0.86,0.07,dir * 0.05) : v3(0.88,0.16,0);
      if (rightSide) {
        P.shoulderR = botSh; P.elbowR = botEl; P.wristR = botWr;
        P.shoulderL = topSh; P.elbowL = topEl; P.wristL = topWr;
        P.hipR = botHip; P.kneeR = botKn; P.ankleR = botAn; P.toeR = add(botAn,v3(0.02,-0.03,dir*0.10));
        P.hipL = topHip; P.kneeL = topKn; P.ankleL = topAn; P.toeL = add(topAn,v3(0.02,-0.02,dir*0.10));
        active = new Set(['torso','pelvis','upperArmR','foreArmR']);
      } else {
        P.shoulderL = botSh; P.elbowL = botEl; P.wristL = botWr;
        P.shoulderR = topSh; P.elbowR = topEl; P.wristR = topWr;
        P.hipL = botHip; P.kneeL = botKn; P.ankleL = botAn; P.toeL = add(botAn,v3(0.02,-0.03,dir*0.10));
        P.hipR = topHip; P.kneeR = topKn; P.ankleR = topAn; P.toeR = add(topAn,v3(0.02,-0.02,dir*0.10));
        active = new Set(['torso','pelvis','upperArmL','foreArmL']);
      }
      guideLine = [P.head, isEasy ? botKn : botAn];
      breath = {text: tr('脇腹を引き上げてキープ','Lift waist · Keep aligned'), ratio: 0.35 + 0.3 * s};
    } else if (exName === 'バードドッグ') {
      mat = true; centerY = 0.42;
      const rA = altA * ef, rB = altB * ef;
      P.chest = v3(-0.26,0.54,0);
      P.pelvis = v3(0.26,0.52,0);
      P.neck = v3(-0.40,0.56,0);
      P.head = v3(-0.54,0.58,0);
      P.lookDir = v3(-0.4,-0.9,0);
      P.shoulderL = v3(-0.26,0.53,0.18);
      P.shoulderR = v3(-0.26,0.53,-0.18);
      P.hipL = v3(0.26,0.51,0.13);
      P.hipR = v3(0.26,0.51,-0.13);
      // Resting hands/knees
      const elL0 = v3(-0.27,0.29,0.18), wrL0 = v3(-0.28,0.04,0.18);
      const elR0 = v3(-0.27,0.29,-0.18), wrR0 = v3(-0.28,0.04,-0.18);
      const knL0 = v3(0.26,0.07,0.13), anL0 = v3(0.64,0.06,0.13);
      const knR0 = v3(0.26,0.07,-0.13), anR0 = v3(0.64,0.06,-0.13);
      // Extended opposite arm/leg
      P.elbowR = lerp3(elR0,v3(-0.56,0.56,-0.16),rA);
      P.wristR = lerp3(wrR0,v3(-0.86,0.58,-0.15),rA);
      P.kneeL = lerp3(knL0,v3(0.66,0.50,0.12),rA);
      P.ankleL = lerp3(anL0,v3(1.04,0.51,0.12),rA);

      P.elbowL = lerp3(elL0,v3(-0.56,0.56,0.16),rB);
      P.wristL = lerp3(wrL0,v3(-0.86,0.58,0.15),rB);
      P.kneeR = lerp3(knR0,v3(0.66,0.50,-0.12),rB);
      P.ankleR = lerp3(anR0,v3(1.04,0.51,-0.12),rB);

      P.toeL = add(P.ankleL,v3(0.06,-0.04,0));
      P.toeR = add(P.ankleR,v3(0.06,-0.04,0));
      active = phase < 0.5
        ? new Set(['upperArmR','foreArmR','thighL','calfL','torso'])
        : new Set(['upperArmL','foreArmL','thighR','calfR','torso']);
      breath = (altA > 0.15 || altB > 0.15)
        ? {text: tr('吐く · 対角の手足を遠くへ伸ばす','Exhale · Reach opposite arm & leg'), ratio: Math.max(altA,altB)}
        : {text: tr('吸う · ゆっくり戻して左右交代','Inhale · Return & switch sides'), ratio: 0.15};
    } else if (exName === 'デッドバグ') {
      mat = true; centerY = 0.34;
      const rA = altA * ef, rB = altB * ef;
      // Supine on mat
      P.pelvis = v3(0.24,0.12,0);
      P.chest = v3(-0.24,0.14,0);
      P.neck = v3(-0.38,0.14,0);
      P.head = v3(-0.52,0.15,0);
      P.lookDir = v3(0,1,0);
      P.shoulderL = v3(-0.24,0.16,0.20);
      P.shoulderR = v3(-0.24,0.16,-0.20);
      P.hipL = v3(0.24,0.13,0.13);
      P.hipR = v3(0.24,0.13,-0.13);
      // Tabletop arms (straight up) and legs (90 deg)
      const elL0 = v3(-0.24,0.45,0.20), wrL0 = v3(-0.24,0.72,0.19);
      const elR0 = v3(-0.24,0.45,-0.20), wrR0 = v3(-0.24,0.72,-0.19);
      const knL0 = v3(0.24,0.52,0.14), anL0 = v3(0.62,0.52,0.14);
      const knR0 = v3(0.24,0.52,-0.14), anR0 = v3(0.62,0.52,-0.14);

      P.elbowR = lerp3(elR0,v3(-0.54,0.26,-0.20),rA);
      P.wristR = lerp3(wrR0,v3(-0.82,0.20,-0.20),rA);
      P.kneeL = lerp3(knL0,v3(0.64,0.24,0.14),rA);
      P.ankleL = lerp3(anL0,v3(1.00,0.18,0.14),rA);

      P.elbowL = lerp3(elL0,v3(-0.54,0.26,0.20),rB);
      P.wristL = lerp3(wrL0,v3(-0.82,0.20,0.20),rB);
      P.kneeR = lerp3(knR0,v3(0.64,0.24,-0.14),rB);
      P.ankleR = lerp3(anR0,v3(1.00,0.18,-0.14),rB);

      P.toeL = add(P.ankleL,v3(0.05,0.08,0));
      P.toeR = add(P.ankleR,v3(0.05,0.08,0));
      active = phase < 0.5
        ? new Set(['upperArmR','foreArmR','thighL','calfL','torso'])
        : new Set(['upperArmL','foreArmL','thighR','calfR','torso']);
      breath = (altA > 0.15 || altB > 0.15)
        ? {text: tr('吐く · 腰を床につけたまま伸ばす','Exhale · Keep lower back down'), ratio: Math.max(altA,altB)}
        : {text: tr('吸う · 90度ポジションへ戻す','Inhale · Return to tabletop'), ratio: 0.15};
    } else if (exName === 'キャット・カウ') {
      mat = true; centerY = 0.42;
      // cat (+1) rounds spine up, cow (-1) arches spine down
      const curve = Math.sin(phase * Math.PI * 2) * ef;
      P.chest = v3(-0.24,0.56 + curve * 0.10,0);
      P.pelvis = v3(0.28,0.52 + curve * 0.05,0);
      P.spineMid = v3(0.02,0.54 + curve * 0.15,0);
      P.neck = v3(-0.39,0.56 + curve * 0.02,0);
      P.head = v3(-0.51,0.54 - curve * 0.12,0);
      P.lookDir = norm(v3(-0.7,-0.4 - curve * 0.7,0));
      P.shoulderL = v3(-0.26,0.52 + curve * 0.04,0.18);
      P.shoulderR = v3(-0.26,0.52 + curve * 0.04,-0.18);
      P.elbowL = v3(-0.27,0.28,0.18); P.elbowR = v3(-0.27,0.28,-0.18);
      P.wristL = v3(-0.28,0.04,0.18); P.wristR = v3(-0.28,0.04,-0.18);
      P.hipL = v3(0.28,0.51 + curve * 0.03,0.13);
      P.hipR = v3(0.28,0.51 + curve * 0.03,-0.13);
      P.kneeL = v3(0.28,0.07,0.13); P.kneeR = v3(0.28,0.07,-0.13);
      P.ankleL = v3(0.66,0.06,0.13); P.ankleR = v3(0.66,0.06,-0.13);
      P.toeL = v3(0.76,0.04,0.13); P.toeR = v3(0.76,0.04,-0.13);
      active = new Set(['torso','pelvis','neck']);
      breath = curve >= 0
        ? {text: tr('吐く · 背中を丸めておへそを見る','Exhale · Round your spine (Cat)'), ratio: Math.abs(curve)}
        : {text: tr('吸う · 胸を開いて目線を前へ','Inhale · Open your chest (Cow)'), ratio: Math.abs(curve)};
    } else if (exName === '肩回し') {
      const a = phase * Math.PI * 2;
      const rad = (isEasy ? 0.15 : 0.24);
      const liftY = Math.sin(a) * rad * 0.85;
      const fwdX = -Math.cos(a) * rad;
      P.shoulderL = v3(fwdX * 0.28,1.40 + liftY * 0.28,0.20);
      P.shoulderR = v3(fwdX * 0.28,1.40 + liftY * 0.28,-0.20);
      P.elbowL = add(P.shoulderL,v3(fwdX,liftY - 0.16,0.18));
      P.elbowR = add(P.shoulderR,v3(fwdX,liftY - 0.16,-0.18));
      P.wristL = lerp3(P.elbowL,P.shoulderL,0.35);
      P.wristL[1] += 0.08; P.wristL[2] -= 0.06;
      P.wristR = lerp3(P.elbowR,P.shoulderR,0.35);
      P.wristR[1] += 0.08; P.wristR[2] += 0.06;
      active = new Set(['upperArmL','upperArmR','foreArmL','foreArmR']);
      breath = {text: tr('肩甲骨から後ろへ大きく回す','Roll shoulders back in big circles'), ratio: (Math.sin(a) + 1) / 2};
    } else if (exName === 'ヒップリフト') {
      mat = true; centerY = 0.34;
      const lift = s * 0.30 * ef;
      P.head = v3(-0.62,0.14,0);
      P.neck = v3(-0.48,0.14,0);
      P.chest = v3(-0.30,0.15 + lift * 0.22,0);
      P.lookDir = v3(0,1,0);
      P.pelvis = v3(0.16,0.13 + lift,0);
      P.shoulderL = v3(-0.30,0.15 + lift * 0.18,0.20);
      P.shoulderR = v3(-0.30,0.15 + lift * 0.18,-0.20);
      P.elbowL = v3(-0.04,0.08,0.26); P.elbowR = v3(-0.04,0.08,-0.26);
      P.wristL = v3(0.24,0.05,0.28); P.wristR = v3(0.24,0.05,-0.28);
      P.hipL = v3(0.16,0.13 + lift,0.13);
      P.hipR = v3(0.16,0.13 + lift,-0.13);
      P.kneeL = v3(0.56,0.44 + lift * 0.25,0.13);
      P.kneeR = v3(0.56,0.44 + lift * 0.25,-0.13);
      P.ankleL = v3(0.68,0.06,0.13);
      P.ankleR = v3(0.68,0.06,-0.13);
      P.toeL = v3(0.82,0.03,0.13);
      P.toeR = v3(0.82,0.03,-0.13);
      active = new Set(['pelvis','thighL','thighR','torso']);
      guideLine = [P.chest, P.kneeL];
      breath = phase < 0.5
        ? {text: tr('吐く · かかとで押してお尻を持ち上げる','Exhale · Press heels & lift hips'), ratio: phase * 2}
        : {text: tr('吸う · 背骨を上から順に下ろす','Inhale · Roll spine back down'), ratio: (1 - phase) * 2};
    } else if (exName === 'リバースランジ') {
      const d = Math.max(altA,altB) * ef;
      const rightBack = phase < 0.5;
      const drop = 0.28 * d;
      P.pelvis = v3(0.06 * d,0.92 - drop,0);
      P.chest = v3(0.02 * d,1.36 - drop,0);
      P.neck = add(P.chest,v3(0,0.13,0));
      P.head = add(P.neck,v3(0,0.15,0));
      P.shoulderL = add(P.chest,v3(0,0.03,0.20));
      P.shoulderR = add(P.chest,v3(0,0.03,-0.20));
      P.elbowL = add(P.shoulderL,v3(0.04,-0.26,0.06));
      P.elbowR = add(P.shoulderR,v3(0.04,-0.26,-0.06));
      P.wristL = add(P.pelvis,v3(-0.08,0.06,0.16));
      P.wristR = add(P.pelvis,v3(-0.08,0.06,-0.16));
      P.hipL = add(P.pelvis,v3(0,-0.02,0.12));
      P.hipR = add(P.pelvis,v3(0,-0.02,-0.12));
      const fKnee = v3(-0.24 * d,0.48 - 0.04 * d,0);
      const fAnkle = v3(-0.14 * d,0.06,0);
      const bKnee = v3(0.32 * d,0.48 - 0.36 * d,0);
      const bAnkle = v3(0.68 * d,0.08 + 0.06 * d,0);
      if (rightBack) {
        P.kneeL = add(fKnee,v3(0,0,0.13)); P.ankleL = add(fAnkle,v3(0,0,0.13)); P.toeL = add(P.ankleL,v3(-0.14,-0.03,0));
        P.kneeR = add(bKnee,v3(0,0,-0.13)); P.ankleR = add(bAnkle,v3(0,0,-0.13)); P.toeR = v3(0.64 * d - 0.04,0.03,-0.13);
        active = new Set(['thighL','thighR','pelvis','calfL']);
      } else {
        P.kneeR = add(fKnee,v3(0,0,-0.13)); P.ankleR = add(fAnkle,v3(0,0,-0.13)); P.toeR = add(P.ankleR,v3(-0.14,-0.03,0));
        P.kneeL = add(bKnee,v3(0,0,0.13)); P.ankleL = add(bAnkle,v3(0,0,0.13)); P.toeL = v3(0.64 * d - 0.04,0.03,0.13);
        active = new Set(['thighL','thighR','pelvis','calfR']);
      }
      breath = d > 0.2
        ? {text: tr('吸う · 一歩後ろへ引いて腰を落とす','Inhale · Step back & lower'), ratio: d}
        : {text: tr('吐く · 前足で押して戻る','Exhale · Push through front foot'), ratio: 0.2};
    } else if (exName === 'カーフレイズ') {
      const rise = s * 0.11 * ef;
      for (const k of ['pelvis','chest','neck','head','shoulderL','shoulderR','elbowL','elbowR','wristL','wristR','hipL','hipR','kneeL','kneeR']) {
        P[k][1] += rise;
      }
      P.ankleL = v3(0.02,0.06 + rise,0.13);
      P.ankleR = v3(0.02,0.06 + rise,-0.13);
      P.toeL = v3(-0.12,0.03,0.13);
      P.toeR = v3(-0.12,0.03,-0.13);
      // Hands slightly forward as if resting lightly for balance
      P.elbowL = add(P.shoulderL,v3(-0.10,-0.25,0.04));
      P.elbowR = add(P.shoulderR,v3(-0.10,-0.25,-0.04));
      P.wristL = add(P.elbowL,v3(-0.18,0.02,-0.02));
      P.wristR = add(P.elbowR,v3(-0.18,0.02,0.02));
      active = new Set(['calfL','calfR']);
      breath = phase < 0.5
        ? {text: tr('吐く · かかとを高く持ち上げる','Exhale · Lift heels high'), ratio: phase * 2}
        : {text: tr('吸う · ゆっくりかかとを下ろす','Inhale · Lower heels slowly'), ratio: (1 - phase) * 2};
    } else if (exName === '腕立て伏せ') {
      mat = true; centerY = 0.36;
      const d = s * ef;
      const topShY = 0.58, botShY = 0.22;
      const shY = lerp(topShY,botShY,d);
      const hipY = isEasy ? lerp(0.36,0.19,d) : lerp(0.45,0.20,d);
      P.chest = v3(-0.38,shY,0);
      P.neck = v3(-0.52,shY + 0.04,0);
      P.head = v3(-0.66,shY + 0.06,0);
      P.lookDir = v3(-0.4,-0.9,0);
      P.pelvis = v3(0.08,hipY,0);
      P.shoulderL = v3(-0.38,shY,0.20);
      P.shoulderR = v3(-0.38,shY,-0.20);
      P.wristL = v3(-0.40,0.04,0.26);
      P.wristR = v3(-0.40,0.04,-0.26);
      // Elbows flare slightly back at ~45 deg on descent
      P.elbowL = lerp3(v3(-0.38,0.32,0.24),v3(-0.20,0.26,0.38),d);
      P.elbowR = lerp3(v3(-0.38,0.32,-0.24),v3(-0.20,0.26,-0.38),d);
      P.hipL = v3(0.08,hipY,0.12);
      P.hipR = v3(0.08,hipY,-0.12);
      if (isEasy) {
        P.kneeL = v3(0.48,0.06,0.12); P.kneeR = v3(0.48,0.06,-0.12);
        P.ankleL = v3(0.76,0.18,0.12); P.ankleR = v3(0.76,0.18,-0.12);
        P.toeL = v3(0.84,0.14,0.12); P.toeR = v3(0.84,0.14,-0.12);
      } else {
        P.kneeL = v3(0.48,lerp(0.26,0.14,d),0.11);
        P.kneeR = v3(0.48,lerp(0.26,0.14,d),-0.11);
        P.ankleL = v3(0.84,0.11,0.11); P.ankleR = v3(0.84,0.11,-0.11);
        P.toeL = v3(0.86,0.03,0.11); P.toeR = v3(0.86,0.03,-0.11);
      }
      active = new Set(['torso','upperArmL','upperArmR','foreArmL','foreArmR']);
      guideLine = [P.head, isEasy ? P.kneeL : P.ankleL];
      breath = phase < 0.5
        ? {text: tr('吸う · 胸を床へ近づける','Inhale · Lower chest with control'), ratio: phase * 2}
        : {text: tr('吐く · 床を力強く押し上げる','Exhale · Push the floor away'), ratio: (1 - phase) * 2};
    } else if (exName === 'マウンテンクライマー') {
      mat = true; centerY = 0.36;
      const driveL = altA * ef, driveR = altB * ef;
      P.chest = v3(-0.38,0.56,0);
      P.neck = v3(-0.52,0.59,0);
      P.head = v3(-0.65,0.60,0);
      P.lookDir = v3(-0.4,-0.9,0);
      P.pelvis = v3(0.08,0.44,0);
      P.shoulderL = v3(-0.38,0.55,0.19); P.shoulderR = v3(-0.38,0.55,-0.19);
      P.elbowL = v3(-0.39,0.30,0.20); P.elbowR = v3(-0.39,0.30,-0.20);
      P.wristL = v3(-0.40,0.04,0.20); P.wristR = v3(-0.40,0.04,-0.20);
      P.hipL = v3(0.08,0.43,0.12); P.hipR = v3(0.08,0.43,-0.12);

      P.kneeL = lerp3(v3(0.48,0.24,0.12),v3(-0.14,0.30,0.13),driveL);
      P.ankleL = lerp3(v3(0.84,0.11,0.12),v3(0.18,0.18,0.13),driveL);
      P.toeL = lerp3(v3(0.86,0.03,0.12),v3(0.16,0.10,0.13),driveL);

      P.kneeR = lerp3(v3(0.48,0.24,-0.12),v3(-0.14,0.30,-0.13),driveR);
      P.ankleR = lerp3(v3(0.84,0.11,-0.12),v3(0.18,0.18,-0.13),driveR);
      P.toeR = lerp3(v3(0.86,0.03,-0.12),v3(0.16,0.10,-0.13),driveR);

      active = phase < 0.5
        ? new Set(['torso','thighL','calfL'])
        : new Set(['torso','thighR','calfR']);
      breath = {text: tr('リズミカルに膝を胸へ引き寄せる','Drive knees steadily toward chest'), ratio: Math.max(driveL,driveR)};
    } else if (exName === '休憩') {
      const br = s;
      P.chest[1] += br * 0.025;
      P.neck[1] += br * 0.025;
      P.head[1] += br * 0.025;
      P.shoulderL[1] += br * 0.03; P.shoulderR[1] += br * 0.03;
      P.elbowL = add(P.shoulderL,v3(-0.04,-0.29,0.06 + br * 0.03));
      P.elbowR = add(P.shoulderR,v3(-0.04,-0.29,-0.06 - br * 0.03));
      P.wristL = add(P.elbowL,v3(-0.06,-0.24,0.04 + br * 0.04));
      P.wristR = add(P.elbowR,v3(-0.06,-0.24,-0.04 - br * 0.04));
      active = new Set(['torso']);
      breath = phase < 0.5
        ? {text: tr('深く息を吸う','Inhale deeply'), ratio: phase * 2}
        : {text: tr('ゆっくり息を吐く','Exhale slowly'), ratio: (1 - phase) * 2};
    } else {
      // ストレッチ: overhead side bend
      const sway = Math.sin(phase * Math.PI * 2) * ef;
      const bendZ = sway * 0.24;
      P.chest = v3(0,1.36 - Math.abs(sway) * 0.04,bendZ);
      P.neck = v3(0,1.49 - Math.abs(sway) * 0.05,bendZ * 1.25);
      P.head = v3(0,1.63 - Math.abs(sway) * 0.06,bendZ * 1.45);
      P.shoulderL = add(P.chest,v3(0,0.02 - sway * 0.05,0.20));
      P.shoulderR = add(P.chest,v3(0,0.02 + sway * 0.05,-0.20));
      P.elbowL = add(P.shoulderL,v3(-0.02,0.26,0.03 + bendZ * 0.4));
      P.elbowR = add(P.shoulderR,v3(-0.02,0.26,-0.03 + bendZ * 0.4));
      P.wristL = v3(-0.02,1.92 - Math.abs(sway) * 0.09,bendZ * 1.9 + 0.04);
      P.wristR = v3(-0.02,1.92 - Math.abs(sway) * 0.09,bendZ * 1.9 - 0.04);
      active = new Set(['torso','upperArmL','upperArmR']);
      breath = {text: tr('息を吐きながら体側を心地よく伸ばす','Exhale · Gently lengthen your side'), ratio: Math.abs(sway)};
    }
    return {P,active,mat,breath,centerY,guideLine};
  }

  // --- 3D WebGL Renderer ---
  function draw3d() {
    if (!webglReady || view.value !== '3d') return;
    const dpr = Math.min(window.devicePixelRatio || 1,2);
    const rect = canvas3d.getBoundingClientRect();
    const cssW = rect.width > 0 ? rect.width : 640;
    const cssH = Math.round(cssW * (340 / 640));
    const targetW = Math.max(320,Math.round(cssW * dpr));
    const targetH = Math.max(170,Math.round(cssH * dpr));
    if (canvas3d.width !== targetW || canvas3d.height !== targetH) {
      canvas3d.width = targetW;
      canvas3d.height = targetH;
    }

    const phase = (elapsed % 6) / 6;
    const {P,active,mat,breath,centerY,guideLine} = poseForExercise(name,phase,easy.checked);

    // Update breath indicator
    breathLabel.textContent = breath.text;
    breathFill.style.width = Math.round(Math.max(0.08,Math.min(1,breath.ratio)) * 100) + '%';

    // Smooth camera interpolation
    if (autoOrbit && !dragging) targetYaw += 0.008;
    camYaw += (targetYaw - camYaw) * 0.14;
    camPitch += (targetPitch - camPitch) * 0.14;
    const baseDist = mat ? 2.75 : 3.55;
    camDist += (baseDist * zoomScale - camDist) * 0.16;

    const target = [0,mat ? centerY : 0.88,0];
    const eye = [
      target[0] + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      target[1] + Math.sin(camPitch) * camDist,
      target[2] + Math.cos(camYaw) * Math.cos(camPitch) * camDist
    ];

    const proj = mat4Perspective(0.62,canvas3d.width / canvas3d.height,0.1,30);
    const viewM = mat4LookAt(eye,target,[0,1,0]);
    const vp = mat4Mul(proj,viewM);

    // Theme colors
    const styles = getComputedStyle(root);
    const accent = parseColor(styles.getPropertyValue('--accent'),[0.42,0.78,0.98]);
    const bodyBase = [0.84,0.88,0.93];
    const jointBase = [0.58,0.65,0.75];
    const headBase = [0.91,0.93,0.96];
    const visorColor = [0.16,0.22,0.32];
    const matColor = [0.18,0.26,0.34];

    gl.viewport(0,0,canvas3d.width,canvas3d.height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);

    // 1. Floor grid
    gl.useProgram(lineProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(lineProg,'u_vp'),false,vp);
    gl.uniform4f(gl.getUniformLocation(lineProg,'u_color'),0.55,0.64,0.78,0.22);
    gl.bindBuffer(gl.ARRAY_BUFFER,gridBuf);
    const lPos = gl.getAttribLocation(lineProg,'a_pos');
    gl.enableVertexAttribArray(lPos);
    gl.vertexAttribPointer(lPos,3,gl.FLOAT,false,0,0);
    gl.drawArrays(gl.LINES,0,gridCount);

    // 2. Lit 3D objects
    gl.useProgram(litProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(litProg,'u_vp'),false,vp);
    gl.uniform3fv(gl.getUniformLocation(litProg,'u_eye'),eye);

    // Yoga mat for floor exercises
    if (mat) {
      const mMat = mat4Basis([0.08,0.008,0],[1,0,0],[0,1,0],[0,0,1],2.05,0.016,0.82);
      drawMesh(meshes.box,mMat,matColor,0.95,0,0);
    }

    // Contact shadows projected onto floor (y = 0.017 on mat, 0.005 on floor)
    const shadowY = mat ? 0.018 : 0.005;
    gl.depthMask(false);
    const shadowPoints = [
      [P.pelvis,0.20],[P.chest,0.21],[P.head,0.14],
      [P.ankleL,0.11],[P.ankleR,0.11],[P.kneeL,0.10],[P.kneeR,0.10],
      [P.wristL,0.09],[P.wristR,0.09],[P.elbowL,0.09],[P.elbowR,0.09]
    ];
    for (const [pt,baseR] of shadowPoints) {
      const h = Math.max(0,pt[1]);
      const r = baseR * (1 + h * 0.45);
      const a = Math.max(0.03,0.34 / (1 + h * 2.4));
      const sm = mat4Basis([pt[0],shadowY,pt[2]],[1,0,0],[0,1,0],[0,0,1],r,1,r);
      drawMesh(meshes.disc,sm,[0.04,0.06,0.10],a,0,1);
    }
    gl.depthMask(true);

    // Helpers for drawing body segments & joints
    const drawLimb = (a,b,radius,partKey,slim = false) => {
      const seg = basisFromSegment(a,b);
      if (seg.length < 1e-4) return;
      const isAct = active.has(partKey);
      const col = isAct ? accent : bodyBase;
      const m = mat4Basis(seg.mid,seg.x,seg.y,seg.z,radius,seg.length,radius);
      drawMesh(slim ? meshes.limbSlim : meshes.limb,m,col,1,isAct ? 0.45 : 0,0);
    };
    const drawJoint = (pt,radius,partKey) => {
      const isAct = active.has(partKey);
      const col = isAct ? accent : jointBase;
      const m = mat4Basis(pt,[1,0,0],[0,1,0],[0,0,1],radius,radius,radius);
      drawMesh(meshes.sphere,m,col,1,isAct ? 0.4 : 0,0);
    };

    // Torso (Pelvis block + Lower/Upper spine for realistic bending like Cat-Cow)
    const spineMid = P.spineMid || lerp3(P.pelvis,P.chest,0.48);
    const torsoAct = active.has('torso');
    const pelvisAct = active.has('pelvis');

    // Pelvis volume (wide across hipL - hipR)
    {
      const hipDir = norm(sub(P.hipL,P.hipR));
      const upDir = norm(sub(spineMid,P.pelvis));
      const fwdDir = norm(cross(hipDir,upDir));
      const orthoUp = cross(fwdDir,hipDir);
      const m = mat4Basis(P.pelvis,fwdDir,orthoUp,hipDir,0.105,0.11,0.17);
      drawMesh(meshes.sphere,m,pelvisAct ? accent : bodyBase,1,pelvisAct ? 0.45 : 0,0);
    }

    // Abdomen (pelvis -> spineMid)
    {
      const seg = basisFromSegment(P.pelvis,spineMid);
      const shDir = norm(sub(P.shoulderL,P.shoulderR));
      const fwd = norm(cross(shDir,seg.y));
      const right = cross(seg.y,fwd);
      const m = mat4Basis(seg.mid,fwd,seg.y,right,0.095,Math.max(0.14,seg.length * 1.15),0.135);
      drawMesh(meshes.limb,m,torsoAct ? accent : bodyBase,1,torsoAct ? 0.45 : 0,0);
    }

    // Ribcage / Chest (spineMid -> chest)
    {
      const seg = basisFromSegment(spineMid,P.chest);
      const shDir = norm(sub(P.shoulderL,P.shoulderR));
      const fwd = norm(cross(shDir,seg.y));
      const right = cross(seg.y,fwd);
      const m = mat4Basis(lerp3(spineMid,P.chest,0.62),fwd,seg.y,right,0.115,Math.max(0.16,seg.length * 1.12),0.185);
      drawMesh(meshes.sphere,m,torsoAct ? accent : bodyBase,1,torsoAct ? 0.45 : 0,0);
    }

    // Neck & Head + Face Visor (so facing direction is unmistakable)
    drawLimb(P.chest,P.neck,0.052,'neck',true);
    drawLimb(P.neck,P.head,0.048,'neck',true);
    {
      const look = norm(P.lookDir || [-1,0,0]);
      const upRef = Math.abs(look[1]) < 0.9 ? [0,1,0] : [1,0,0];
      const side = norm(cross(upRef,look));
      const headUp = cross(look,side);
      const mHead = mat4Basis(P.head,look,headUp,side,0.115,0.128,0.105);
      drawMesh(meshes.sphere,mHead,headBase,1,0,0);
      // Visor on front of face
      const visorPos = add(P.head,add(scale(look,0.09),scale(headUp,0.015)));
      const mVisor = mat4Basis(visorPos,look,headUp,side,0.038,0.042,0.075);
      drawMesh(meshes.sphere,mVisor,visorColor,1,0,0);
    }

    // Shoulders & Arms
    drawJoint(P.shoulderL,0.062,'upperArmL');
    drawJoint(P.shoulderR,0.062,'upperArmR');
    drawLimb(P.shoulderL,P.elbowL,0.048,'upperArmL');
    drawLimb(P.shoulderR,P.elbowR,0.048,'upperArmR');
    drawJoint(P.elbowL,0.044,'foreArmL');
    drawJoint(P.elbowR,0.044,'foreArmR');
    drawLimb(P.elbowL,P.wristL,0.039,'foreArmL',true);
    drawLimb(P.elbowR,P.wristR,0.039,'foreArmR',true);
    drawJoint(P.wristL,0.042,'foreArmL');
    drawJoint(P.wristR,0.042,'foreArmR');

    // Hips & Legs & Feet
    drawJoint(P.hipL,0.068,'thighL');
    drawJoint(P.hipR,0.068,'thighR');
    drawLimb(P.hipL,P.kneeL,0.068,'thighL');
    drawLimb(P.hipR,P.kneeR,0.068,'thighR');
    drawJoint(P.kneeL,0.056,'calfL');
    drawJoint(P.kneeR,0.056,'calfR');
    drawLimb(P.kneeL,P.ankleL,0.052,'calfL',true);
    drawLimb(P.kneeR,P.ankleR,0.052,'calfR',true);
    drawJoint(P.ankleL,0.044,'calfL');
    drawJoint(P.ankleR,0.044,'calfR');
    drawLimb(P.ankleL,P.toeL,0.038,'calfL',true);
    drawLimb(P.ankleR,P.toeR,0.038,'calfR',true);

    // Optional alignment guide line (e.g., straight body line for Plank / Push-up / Hip lift)
    if (guideLine) {
      const glBuf = gl.createBuffer();
      gl.useProgram(lineProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(lineProg,'u_vp'),false,vp);
      gl.uniform4f(gl.getUniformLocation(lineProg,'u_color'),accent[0],accent[1],accent[2],0.55);
      gl.bindBuffer(gl.ARRAY_BUFFER,glBuf);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([...guideLine[0],...guideLine[1]]),gl.STREAM_DRAW);
      const lp = gl.getAttribLocation(lineProg,'a_pos');
      gl.enableVertexAttribArray(lp);
      gl.vertexAttribPointer(lp,3,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.LINES,0,2);
      gl.deleteBuffer(glBuf);
    }

    canvas3d.setAttribute('aria-label',name + ' · ' + cue.textContent);
  }

  // --- 2D Fallback Renderer + Cue/Tip Updater ---
  function relabel() {
    pause.textContent = playing ? tr('見本を一時停止','Pause demonstration') : tr('見本を再生','Play demonstration');
    legendText.textContent = tr('色付き＝主に使う部位・動かす手足','Highlighted = active muscles / moving limbs');
    dragHint.textContent = tr('ドラッグで回転','Drag to rotate');
    angleDefs.forEach(([,ja,en],idx) => { if (angleButtons[idx]) angleButtons[idx].textContent = tr(ja,en); });
    speed.setAttribute('aria-label',tr('見本の再生速度','Demonstration speed'));
    easyTextNode.nodeValue = tr('やさしい動作','Easier variation');
    viewTextNode.nodeValue = tr('表示','View');
    if (view.options[0]) view.options[0].textContent = tr('3D WebGL','3D WebGL');
    if (view.options[1]) view.options[1].textContent = tr('2D','2D');
    if (name) heading.textContent = (displayTitle || name) + ' · ' + tr('動作ガイド（見本）','Movement demonstration');
    if (!root.hidden && supported.includes(name)) draw();
  }
  easy.onchange = () => { if (!root.hidden && supported.includes(name)) draw(); };
  pause.onclick = () => { playing = !playing; relabel(); };
  function line(points,color,width = 10) {
    context.beginPath(); context.strokeStyle = color; context.lineWidth = width; context.lineCap = 'round';
    points.forEach(([x,y],i) => i ? context.lineTo(x,y) : context.moveTo(x,y)); context.stroke();
  }
  function draw() {
    const phase = elapsed % 6 / 6, bend = (1-Math.cos(phase*Math.PI*2))/2;
    const easyFactor = easy.checked ? .55 : 1;
    const draw2dActive = canvas3d.hidden || !webglReady;
    const accent = getComputedStyle(root).getPropertyValue('--accent').trim() || '#a5adff';
    const ink = getComputedStyle(root).getPropertyValue('--ink').trim() || '#f1f5f9';
    let head = [300,80];

    if (draw2dActive) {
      context.clearRect(0,0,600,280);
      line([[65,245],[535,245]],'#7b8794',2);
    }

    if (name === 'スクワット') {
      if (draw2dActive) {
        const depth = bend*easyFactor;
        const hip = [300-48*depth,145+42*depth], shoulder = [300-10*depth,77+45*depth], knee = [307+27*depth,195+8*depth];
        line([shoulder,hip,knee,[300,238]],ink);
        line([shoulder,[345,105+depth*25],[385,100+depth*27]],accent,8);
        line([[300,238],[330,238]],ink,8); head = [shoulder[0],shoulder[1]-26];
      }
      cue.textContent = phase < .5 ? tr('吸いながら、ゆっくりお尻を後ろへ','Inhale and lower your hips slowly') : tr('吐きながら、足裏で床を押して戻る','Exhale and push through your feet to stand');
      tip.textContent = tr('足裏を床につけ、膝とつま先の向きをそろえます。やさしい動作は浅く曲げます。','Keep feet planted and knees aligned with toes. Bend less for the easier variation.');
    } else if (name === 'プランク') {
      if (draw2dActive) {
        const hip = [320,145], shoulder = [205,119];
        line([shoulder,hip,easy.checked ? [380,238] : [485,232]],ink);
        line([shoulder,[185,235],[245,235]],accent,9);
        head = [167,107];
      }
      cue.textContent = tr('姿勢を保ち、自然な呼吸を続ける','Hold your posture and breathe naturally');
      tip.textContent = tr('肘は肩の下。腰を反らさず、お腹を支えます。やさしい動作は膝を床につけます。','Elbows under shoulders, brace your abdomen without arching. Rest knees on the floor for the easier variation.');
    } else if (name === 'バードドッグ') {
      if (draw2dActive) {
        const reach = bend*easyFactor;
        const shoulder = [245,132], hip = [355,137];
        line([shoulder,hip],ink);
        line([shoulder,[235,185],[235,238]],'#7b8794',8);
        line([hip,[365,232],[420,232]],'#7b8794',8);
        line([shoulder,[225-35*reach,185-50*reach],[235-110*reach,238-106*reach]],accent,9);
        line([hip,[370+37*reach,232-95*reach],[425+70*reach,232-95*reach]],accent,9);
        head = [212,116];
      }
      cue.textContent = phase < .5 ? tr('吐きながら、対角の手足を伸ばす','Exhale and extend the opposite arm and leg') : tr('吸いながら戻す · 次は反対側','Inhale and return · alternate sides');
      tip.textContent = tr('色付きは対角の手足。左右交互に、腰をひねらず動かします。やさしい動作は小さく伸ばします。','Highlighted limbs are opposite arm and leg. Alternate sides without twisting. Reach less for the easier variation.');
    } else if (name === 'デッドバグ') {
      if (draw2dActive) {
        const reach = bend*easyFactor, hip = [320,175], shoulder = [250,175];
        line([[165,205],hip,shoulder,[120,205]],ink);
        line([hip,[360+35*reach,195+20*reach],[415+55*reach,235]],accent,9);
        line([shoulder,[225-35*reach,145-25*reach],[170-55*reach,105-35*reach]],accent,9);
        head = [105,195];
      }
      cue.textContent = phase < .5 ? tr('吐きながら、対角の手足をゆっくり伸ばす','Exhale and slowly extend opposite arm and leg') : tr('吸いながら、腰を床に近づけて戻す','Inhale, keep your lower back down, and return');
      tip.textContent = tr('仰向けでお腹を軽く締め、腰が反らない範囲で手足を動かします。','Brace gently while supine and move only as far as you can without arching your lower back.');
    } else if (name === 'サイドプランク（右）' || name === 'サイドプランク（左）') {
      if (draw2dActive) {
        const hip = [325,145], shoulder = [220,105];
        line([shoulder,hip,[430,205]],ink);
        line([shoulder,[185,205],[255,205]],accent,9);
        line([hip,[375,190],[405,238]],ink,9);
        head = [185,82];
      }
      cue.textContent = phase < .5 ? tr('体を一直線に保ち、ゆっくり呼吸する','Keep your body in one line and breathe slowly') : tr('肩をすくめず、脇腹で支える','Keep your shoulders relaxed and brace your side');
      tip.textContent = tr('肘を肩の下に置きます。やさしい動作は下の膝を床につけます。','Place your elbow under your shoulder. Rest the lower knee for the easier variation.');
    } else if (name === 'キャット・カウ') {
      if (draw2dActive) {
        const arch = (bend-.5)*2*easyFactor, back = [250,145+arch*28], hip = [375,145-arch*28];
        line([[170,238],back,hip,[460,238]],ink);
        line([back,[220,195],[205,238]],accent,8); line([hip,[400,195],[420,238]],accent,8);
        head = [145,220-arch*18];
      }
      cue.textContent = phase < .5 ? tr('息を吐きながら背中を丸める','Exhale and round your back') : tr('息を吸いながら胸を開く','Inhale and open your chest');
      tip.textContent = tr('手を肩の下、膝を腰の下に置き、無理なく背骨を動かします。','Place hands under shoulders and knees under hips; move your spine gently.');
    } else if (name === '肩回し') {
      if (draw2dActive) {
        const angle = phase*Math.PI*2, shoulder = [300,118], radius = easy.checked ? 22 : 35;
        line([[300,118],[300,205],[280,238]],ink); line([[300,205],[330,238]],ink);
        line([shoulder,[300+radius*Math.cos(angle),118+radius*Math.sin(angle)],[300+radius*1.15*Math.cos(angle),118+radius*1.15*Math.sin(angle)]],accent,9);
        head = [300,75];
      }
      cue.textContent = tr('肩をすくめず、後ろへ大きく回す','Keep your shoulders relaxed and make a large backward circle');
      tip.textContent = tr('肩ではなく腕の重さを使い、痛みのない範囲で回します。','Let the arms move freely and stay within a pain-free range.');
    } else if (name === 'ヒップリフト') {
      if (draw2dActive) {
        const lift = bend*35*easyFactor, hip = [315,190-lift];
        line([[120,205],[220,205],hip,[420,235]],ink); line([hip,[350,235],[380,238]],accent,9);
        head = [105,195];
      }
      cue.textContent = phase < .5 ? tr('吐きながら、お尻を持ち上げる','Exhale and lift your hips') : tr('吸いながら、背骨を順に下ろす','Inhale and lower your spine with control');
      tip.textContent = tr('かかとで床を押し、腰を反らしすぎずお尻を締めます。','Press through your heels and squeeze your glutes without over-arching your back.');
    } else if (name === 'リバースランジ') {
      if (draw2dActive) {
        const reach = bend*easyFactor, front = [305,230], back = [420+55*reach,238];
        line([[300,145],[300,205],front],ink); line([[300,205],[back[0],210],[back[0],238]],accent,9);
        line([[300,145],[335,170],[380,155]],ink,8); head = [300,115];
      }
      cue.textContent = phase < .5 ? tr('吸いながら、一歩後ろへ引く','Inhale and step one foot back') : tr('吐きながら、前足で床を押して戻る','Exhale and push through the front foot to return');
      tip.textContent = tr('前の膝をつま先より前に出しすぎず、背中を伸ばします。','Keep your front knee aligned and your torso tall.');
    } else if (name === 'カーフレイズ') {
      if (draw2dActive) {
        const rise = bend*18*easyFactor;
        line([[300,145],[300,205],[285,238-rise]],ink); line([[300,205],[325,238-rise]],ink); line([[285,238-rise],[345,238-rise]],accent,8);
        head = [300,115];
      }
      cue.textContent = phase < .5 ? tr('息を吐きながら、かかとを上げる','Exhale and raise your heels') : tr('吸いながら、ゆっくり下ろす','Inhale and lower slowly');
      tip.textContent = tr('壁などで支え、足首をまっすぐ保ちます。','Use a wall for balance and keep your ankles aligned.');
    } else if (name === '腕立て伏せ') {
      if (draw2dActive) {
        const depth = bend*22*easyFactor, shoulder = [205,125+depth], hip = [330,150+depth];
        line([shoulder,hip,[485,232]],ink); line([shoulder,[180,205+depth],[245,235]],accent,9);
        head = [170,105+depth];
      }
      cue.textContent = phase < .5 ? tr('吸いながら、胸をゆっくり下ろす','Inhale and lower your chest slowly') : tr('吐きながら、床を押して戻る','Exhale and push the floor away');
      tip.textContent = tr('頭から膝またはかかとまで一直線に保ちます。','Keep a straight line from your head to your knees or heels.');
    } else if (name === 'マウンテンクライマー') {
      if (draw2dActive) {
        const knee = bend < .5 ? [350,185] : [235,185];
        line([[190,125],[320,145],[485,232]],ink); line([[190,125],[170,235],[230,235]],accent,9);
        line([[320,145],knee,[knee[0]+45,232]],accent,9); head = [165,105];
      }
      cue.textContent = tr('腰を安定させ、左右の膝を交互に胸へ近づける','Keep your hips steady and alternate driving your knees toward your chest');
      tip.textContent = tr('肩を手首の上に置き、無理のない速さで動きます。','Keep shoulders over wrists and move at a controlled pace.');
    } else if (name === '休憩') {
      if (draw2dActive) {
        line([[300,135],[300,200],[275,238]],ink); line([[300,200],[330,238]],ink); line([[300,160],[245,195]],accent,8); line([[300,160],[355,195]],accent,8);
        head = [300,100];
      }
      cue.textContent = tr('水分を取り、自然な呼吸で休みます','Take a sip of water and breathe naturally');
      tip.textContent = tr('苦しさや痛みがあれば無理をせず、必要なら中止してください。','Stop if you feel pain or excessive discomfort.');
    } else {
      if (draw2dActive) {
        const lean = Math.sin(phase*Math.PI*2)*15*easyFactor;
        line([[300,130],[300+lean,195],[275,238]],ink); line([[300+lean,195],[330,238]],ink);
        line([[300+lean,155],[235-lean,190]],accent,8); line([[300+lean,155],[365+lean,190]],accent,8);
        head = [300+lean,100];
      }
      cue.textContent = tr('息を吐きながら、ゆっくり体を伸ばす','Exhale and lengthen your body slowly');
      tip.textContent = tr('反動を使わず、心地よい範囲で伸ばします。','Move without bouncing and stay within a comfortable range.');
    }

    if (draw2dActive) {
      context.beginPath(); context.arc(...head,18,0,Math.PI*2); context.strokeStyle = ink; context.lineWidth = 8; context.stroke();
      canvas.setAttribute('aria-label',name+' · '+cue.textContent);
    } else {
      draw3d();
    }
  }

  function tick(now) {
    frame = 0;
    if (!root.isConnected) return;
    if (!root.hidden && !root.closest('[hidden]') && document.visibilityState !== 'hidden') {
      if (last && playing && !sessionPaused) elapsed += Math.min(.1,(now-last)/1000)*Number(speed.value);
      draw();
    }
    last = now;
    frame = requestAnimationFrame(tick);
  }

  return {
    supports: exName => supported.includes(exName),
    relabel,
    show(next,paused = false,title = next) {
      if (name !== next) {
        name = next; elapsed = 0;
        playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        easy.checked = false;
      }
      displayTitle = title || next || '';
      root.hidden = !supported.includes(name);
      sessionPaused = paused;
      relabel();
      if (!frame) frame = requestAnimationFrame(tick);
    }
  };
};
