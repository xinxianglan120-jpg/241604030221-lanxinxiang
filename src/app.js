/* 北海宝塔 · 三渲二微缩地图（单场景）— 确定性 update(t) 模块：塔体/海瀑布/自然侧/人文侧/船塔灯/交互状态机 */
'use strict';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mulberry32(seed) { let s = seed >>> 0; return () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rng = mulberry32(20261225);

/* ---------- renderer / scene / camera ---------- */
const appEl = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
appEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// v28：天顶深→地平浅的渐变天空（替代 v27 大面积单色平青；applyTimeOfDay 按时辰/天气重绘）
const skyCanvas = document.createElement('canvas'); skyCanvas.width = 4; skyCanvas.height = 256;
const skyCtx = skyCanvas.getContext('2d');
const skyTex = new THREE.CanvasTexture(skyCanvas);
skyTex.colorSpace = THREE.SRGBColorSpace;
skyTex.minFilter = skyTex.magFilter = THREE.LinearFilter;
scene.background = skyTex;
scene.fog = new THREE.Fog('#c9edfb', 55, 130);
const camera = new THREE.PerspectiveCamera(34, window.innerWidth / window.innerHeight, 0.1, 600); // v22：远裁剪面放宽，适配竖屏全图 fit

const hemi = new THREE.HemisphereLight(0xe8f7ff, 0x6ba2c4, 0.78); // v28：白天降环境光，暗部保色不保灰；夜间基线 0.2 不动
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d0, 2.85);
sun.position.set(14, 22, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -20; sun.shadow.camera.right = 20;
sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -18;
sun.shadow.camera.near = 4; sun.shadow.camera.far = 75; // 扩框纳入云层高度，云影能落到岛上
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun); scene.add(sun.target);
const fill = new THREE.DirectionalLight(0xbfe0ff, 0.55);
fill.position.set(-12, 8, -10);
scene.add(fill);

/* ---------- toon + basic materials ---------- */
function makeGradient(stops) {
  const data = new Uint8Array(stops);
  const tex = new THREE.DataTexture(data, stops.length, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter; tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}
const GRAD4 = makeGradient([76, 148, 232, 255]); // v28：亮顶阶 232/255 让白云/红瓦/暖沙真正亮起（v27 的 200 阶是观感发灰主因），暗阶 76 保色阶层次
const matCache = new Map();
function T(color) {
  const key = String(color);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshToonMaterial({ color: new THREE.Color(color), gradientMap: GRAD4 }));
  return matCache.get(key);
}
function BMat(color) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color) }); }

/* ---------- canvas textures ---------- */
function makeTex(w, h, fn, opts) {
  opts = opts || {};
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (opts.repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(opts.repeat[0], opts.repeat[1]); }
  return tex;
}
const texTowerWall = makeTex(512, 512, (g, w, h) => {
  g.fillStyle = '#f3e8cf'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8d9b8'; g.fillRect(0, h * 0.78, w, h * 0.22);
  g.strokeStyle = '#6d4a2f'; g.lineWidth = 14; g.strokeRect(10, 10, w - 20, h - 20);
  g.lineWidth = 8;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(w * i / 4, 14); g.lineTo(w * i / 4, h - 14); g.stroke(); }
  g.beginPath(); g.moveTo(14, h * 0.3); g.lineTo(w - 14, h * 0.3); g.stroke();
  g.fillStyle = '#31454e';
  const win = (x, y, ww, hh) => {
    g.fillRect(x, y, ww, hh);
    g.strokeStyle = '#8a6a45'; g.lineWidth = 5; g.strokeRect(x + 3, y + 3, ww - 6, hh - 6);
    g.beginPath(); g.moveTo(x + ww / 2, y + 4); g.lineTo(x + ww / 2, y + hh - 4);
    g.moveTo(x + 4, y + hh / 2); g.lineTo(x + ww - 4, y + hh / 2); g.stroke();
  };
  win(w * 0.07, h * 0.38, w * 0.14, h * 0.3); win(w * 0.32, h * 0.38, w * 0.14, h * 0.3);
  win(w * 0.57, h * 0.38, w * 0.14, h * 0.3); win(w * 0.82 - w * 0.14, h * 0.38, w * 0.14, h * 0.3);
  win(w * 0.42, h * 0.06, w * 0.16, h * 0.16);
  g.fillStyle = '#a83a2e'; g.fillRect(0, h - 26, w, 12);
});
function photoTex(key, rx, ry) { // PolyHaven CC0 diffuse（构建时 base64 嵌入 TEXDATA），缺失时返回 null 走canvas后备
  if (typeof TEXDATA === 'undefined' || !TEXDATA[key]) return null;
  const img = new Image();
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  img.onload = () => { tex.needsUpdate = true; };
  img.src = TEXDATA[key];
  return tex;
}
function b64ToF32(s) { const bin = atob(s); const buf = new ArrayBuffer(bin.length); const u8 = new Uint8Array(buf); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Float32Array(buf); }
function b64ToU32(s) { const bin = atob(s); const buf = new ArrayBuffer(bin.length); const u8 = new Uint8Array(buf); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return new Uint32Array(buf); }
const modelCache = {};
function buildModel(key) { // PolyHaven 模型（降面+顶点色烘焙后嵌入 MODEL_DATA），无数据返回 null 走程序后备
  const d = (typeof MODEL_DATA !== 'undefined') ? MODEL_DATA[key] : null;
  if (!d) return null;
  if (modelCache[key]) return modelCache[key].clone(true);
  const g = new THREE.Group();
  for (const p of d.parts) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(b64ToF32(p.pos), 3));
    if (p.nor) geo.setAttribute('normal', new THREE.BufferAttribute(b64ToF32(p.nor), 3));
    if (p.vcol) geo.setAttribute('color', new THREE.BufferAttribute(b64ToF32(p.vcol), 3));
    if (p.uv) geo.setAttribute('uv', new THREE.BufferAttribute(b64ToF32(p.uv), 2));
    geo.setIndex(new THREE.BufferAttribute(b64ToU32(p.idx), 1));
    let mat;
    if (p.uv && p.tex) {
      const img = new Image(); const t = new THREE.Texture(img);
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
      img.onload = () => { t.needsUpdate = true; }; img.src = p.tex;
      mat = new THREE.MeshToonMaterial({ map: t, gradientMap: GRAD4 });
    } else {
      mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD4 });
    }
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  g.userData.size = d.size; g.userData.height = d.height;
  modelCache[key] = g;
  return g.clone(true);
}
const texStone = makeTex(256, 256, (g, w, h) => { // v28：暖米石替代灰绿石，去灰
  g.fillStyle = '#d4c7a8'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#9c8a6b'; g.lineWidth = 3;
  const rows = 4;
  for (let r = 0; r <= rows; r++) { g.beginPath(); g.moveTo(0, h * r / rows); g.lineTo(w, h * r / rows); g.stroke(); }
  for (let r = 0; r < rows; r++) for (let cx = 0; cx < 3; cx++) { const off = (r % 2) * w / 6; g.beginPath(); g.moveTo(off + w * cx / 3, h * r / rows); g.lineTo(off + w * cx / 3, h * (r + 1) / rows); g.stroke(); }
}, { repeat: [3, 3] });
const texSand = makeTex(256, 256, (g, w, h) => { // v28：暖金沙滩
  g.fillStyle = '#ffe6a8'; g.fillRect(0, 0, w, h);
  const r2 = mulberry32(7);
  for (let i = 0; i < 2600; i++) { g.fillStyle = r2() > 0.5 ? '#f4d58e' : '#fff3cf'; g.fillRect(r2() * w, r2() * h, 2, 2); }
}, { repeat: [2, 2] });
const texPaving = makeTex(256, 256, (g, w, h) => { // v28：暖石铺装
  g.fillStyle = '#cbbda0'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#95846a'; g.lineWidth = 4;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(w * i / 4, 0); g.lineTo(w * i / 4, h); g.moveTo(0, h * i / 4); g.lineTo(w, h * i / 4); g.stroke(); }
}, { repeat: [3, 3] });
const texMud = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8d8474'; g.fillRect(0, 0, w, h);
  const r2 = mulberry32(11);
  for (let i = 0; i < 90; i++) { g.fillStyle = r2() > 0.5 ? '#7d7463' : '#9c927f'; g.beginPath(); g.ellipse(r2() * w, r2() * h, 8 + r2() * 26, 5 + r2() * 14, r2() * 3, 0, 7); g.fill(); }
}, { repeat: [2, 2] });
function waterfallTexture(repeatX) {
  return makeTex(256, 256, (g, w, h) => {
    // 近不透明水幕：竖向渐变底 + 全高连续流纹（横向环绕绘制保证平铺无缝）+ 底部浪花带
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, 'rgba(168,222,238,0.92)');
    base.addColorStop(0.55, 'rgba(196,236,248,0.95)');
    base.addColorStop(1, 'rgba(232,250,255,0.98)');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const r2 = mulberry32(31);
    const streak = (x, wd, style) => { g.fillStyle = style; g.fillRect(x, 0, wd, h); g.fillRect(x - w, 0, wd, h); g.fillRect(x + w, 0, wd, h); };
    for (let i = 0; i < 90; i++) { // 连续流纹（整幅}）
      const x = r2() * w, wd = 1.5 + r2() * 4;
      streak(x, wd, i % 3 ? 'rgba(255,255,255,0.5)' : 'rgba(110,190,215,0.45)');
    }
    for (let i = 0; i < 34; i++) { // 明亮流光短段（滚动时位移）
      const x = r2() * w, y0 = r2() * h, len = 30 + r2() * 60, wd = 2 + r2() * 3.5;
      const grad = g.createLinearGradient(0, y0, 0, y0 + len);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.85)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(x, y0, wd, len); g.fillRect(x - w, y0, wd, len); g.fillRect(x + w, y0, wd, len);
    }
    // 底部浪花沫带（半圆点缀）
    for (let i = 0; i < 42; i++) {
      const x = r2() * w, y = h - 6 - r2() * 30, rr = 5 + r2() * 11;
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
      g.beginPath(); g.arc(x - w, y, rr, 0, 7); g.fill();
      g.beginPath(); g.arc(x + w, y, rr, 0, 7); g.fill();
    }
    // 顶边淡入（与崖面衔接），底边不淡（落入海面）
    g.globalCompositeOperation = 'destination-out';
    const tg = g.createLinearGradient(0, 0, 0, h * 0.07);
    tg.addColorStop(0, 'rgba(0,0,0,1)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = tg; g.fillRect(0, 0, w, h * 0.07);
    g.globalCompositeOperation = 'source-over';
  }, { repeat: [repeatX, 1] });
}
const texSmoke = makeTex(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.55, 'rgba(235,240,244,0.45)'); grad.addColorStop(1, 'rgba(235,240,244,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const texGlow = makeTex(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,238,190,1)'); grad.addColorStop(0.4, 'rgba(255,210,120,0.55)'); grad.addColorStop(1, 'rgba(255,210,120,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
function textSignTex(text, kind, fontSize) {
  if (kind === 'v') return makeTex(96, 320, (g, w, h) => {
    g.fillStyle = '#7a2f26'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e9c98a'; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14);
    g.fillStyle = '#f7e3ae'; g.font = 'bold 54px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = text.split('');
    chars.forEach((ch, i) => g.fillText(ch, w / 2, 52 + i * (h - 80) / Math.max(1, chars.length - 0.2)));
  });
  const big = (fontSize || 42) > 70;
  return makeTex(big ? 320 : 256, big ? 112 : 80, (g, w, h) => {
    g.fillStyle = '#7a2f26'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e9c98a'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#f7e3ae'; g.font = 'bold ' + (fontSize || 42) + 'px "Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 3);
  });
}
const texPlaster = makeTex(512, 96, (g, w, h) => {
  g.fillStyle = '#9aa5a0'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#e8ece7'; g.lineWidth = 5; g.fillStyle = '#e8ece7';
  const r2 = mulberry32(41);
  for (let i = 0; i < 7; i++) {
    const cx = 36 + i * (w - 72) / 6, cy = h / 2;
    if (i % 3 === 0) { // 蝠：弧翼
      g.beginPath(); g.arc(cx - 16, cy, 18, Math.PI * 0.9, Math.PI * 1.9); g.stroke();
      g.beginPath(); g.arc(cx + 16, cy, 18, Math.PI * 1.1, Math.PI * 0.1, true); g.stroke();
      g.beginPath(); g.arc(cx, cy + 2, 7, 0, 7); g.fill();
    } else if (i % 3 === 1) { // 石榴：圆果+蒂
      g.beginPath(); g.arc(cx, cy + 4, 16, 0, 7); g.fill();
      g.beginPath(); g.moveTo(cx - 6, cy - 12); g.lineTo(cx, cy - 24); g.lineTo(cx + 6, cy - 12); g.fill();
    } else { // 如意云：卷云
      g.beginPath(); g.arc(cx - 8, cy, 13, Math.PI * 0.2, Math.PI * 1.5); g.stroke();
      g.beginPath(); g.arc(cx + 10, cy + 4, 9, Math.PI * 1.2, Math.PI * 2.6); g.stroke();
    }
    void r2;
  }
}, { repeat: [1, 1] });
const texShellPanel = makeTex(384, 256, (g, w, h) => {
  g.fillStyle = '#1f6f74'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#f2e8cf'; g.lineWidth = 4;
  const shell = (cx, cy, r) => {
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(cx, cy, r * (0.35 + k * 0.18), Math.PI * 0.15, Math.PI * 1.65); g.stroke(); }
    g.beginPath(); g.arc(cx, cy, r * 0.16, 0, 7); g.fillStyle = '#f2e8cf'; g.fill();
  };
  shell(90, 80, 52); shell(240, 70, 38); shell(160, 165, 64); shell(310, 160, 44); shell(70, 195, 30);
  g.fillStyle = '#f2e8cf'; g.font = 'bold 30px "Microsoft YaHei",sans-serif'; g.textAlign = 'center';
  g.fillText('贝 雕', w / 2, h - 18);
});
const texLighthouse = makeTex(128, 256, (g, w, h) => {
  g.fillStyle = '#f5f1e6'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d23b2e';
  g.fillRect(0, 0, w, h * 0.22); g.fillRect(0, h * 0.42, w, h * 0.2); g.fillRect(0, h * 0.72, w, h * 0.2);
}, { repeat: [2, 1] });
const texCanopy = makeTex(128, 128, (g, w, h) => {
  const cols = ['#d96a4a', '#f6ead2'];
  for (let i = 0; i < 8; i++) { g.fillStyle = cols[i % 2]; g.fillRect(w * i / 8, 0, w / 8, h); }
}, { repeat: [2, 1] });
const texSeaDisc = makeTex(512, 512, (g, w, h) => {
  g.fillStyle = '#2e8fa3'; g.fillRect(0, 0, w, h);
  const r2 = mulberry32(53);
  for (let i = 0; i < 140; i++) {
    g.strokeStyle = r2() > 0.5 ? 'rgba(200,245,250,0.5)' : 'rgba(20,90,110,0.45)';
    g.lineWidth = 2 + r2() * 3;
    const x = r2() * w, y = r2() * h, len = 14 + r2() * 30;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + len, y + (r2() - 0.5) * 8); g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 7;
  g.beginPath(); g.arc(w / 2, h / 2, w * 0.47, 0, 7); g.stroke();
});

/* ---------- geometry helpers ---------- */
const EDGE_MAT = new THREE.LineBasicMaterial({ color: new THREE.Color('#23404c') });
function shadowed(mesh, cast, recv) { mesh.castShadow = cast !== false; mesh.receiveShadow = recv !== false; return mesh; }
function addEdges(mesh, threshold) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, threshold || 28), EDGE_MAT);
  mesh.add(e); return mesh;
}
function box(parent, w, h, d, color, x, y, z, o) {
  o = o || {};
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), o.mat || T(color));
  m.position.set(x, y, z);
  if (o.ry) m.rotation.y = o.ry;
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  shadowed(m, o.cast, o.recv);
  if (o.edge) addEdges(m);
  parent.add(m); return m;
}
function cyl(parent, rTop, rBot, h, color, x, y, z, o) {
  o = o || {};
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, o.seg || 14), o.mat || T(color));
  m.position.set(x, y, z);
  if (o.ry) m.rotation.y = o.ry;
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  shadowed(m, o.cast, o.recv);
  parent.add(m); return m;
}
function cone4(parent, r, h, color, x, y, z, o) {
  o = o || {};
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 4, 1), o.mat || T(color));
  m.position.set(x, y, z);
  m.rotation.y = Math.PI / 4;
  if (o.sx || o.sz) m.scale.set(o.sx || 1, 1, o.sz || 1);
  shadowed(m, o.cast, o.recv);
  parent.add(m); return m;
}
function blob(parent, r, color, x, y, z, o) {
  o = o || {};
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), o.mat || T(color));
  m.position.set(x, y, z);
  m.scale.set(o.sx || 1, o.sy || 1, o.sz || 1);
  m.rotation.set(rng() * 0.6, rng() * 3, rng() * 0.6);
  shadowed(m, o.cast, o.recv);
  parent.add(m); return m;
}
/* ---------- 自然模型精模通用构件（v16 自然批：合批几何控 drawCalls，统一 GRAD4 三渲二） ---------- */
const NAT_LEAF_D = '#1e6d28', NAT_LEAF_M = '#2c8732', NAT_LEAF_L = '#3da23c', NAT_LEAF_H = '#67bd4c'; // v28：翠绿植被，去暗闷
const NAT_BARK = '#6d5340', NAT_BARK_D = '#4e3623', NAT_ROOT = '#7a4a34';
function tintGeo(g, hex) {
  const c = new THREE.Color(hex), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function mergeFlat(geos) {
  const flat = geos.map((g) => g.index ? g.toNonIndexed() : g);
  let n = 0; for (const g of flat) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const g of flat) {
    const p = g.attributes.position, cc = g.attributes.color; g.computeVertexNormals();
    const nn = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const k = (o + i) * 3;
      pos[k] = p.getX(i); pos[k + 1] = p.getY(i); pos[k + 2] = p.getZ(i);
      nor[k] = nn.getX(i); nor[k + 1] = nn.getY(i); nor[k + 2] = nn.getZ(i);
      col[k] = cc ? cc.getX(i) : 1; col[k + 1] = cc ? cc.getY(i) : 1; col[k + 2] = cc ? cc.getZ(i) : 1;
    }
    o += p.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
const NAT_LEAF_MAT = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4, flatShading: true });
const NAT_BARK_MAT = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4, flatShading: true });
const NAT_ROCK_MAT = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4, flatShading: true });
function segGeo(a, b, rTop, rBot, seg) { // 两点之间的锥柱（枝干/气根/叶轴）
  const d = new THREE.Vector3().subVectors(b, a), len = Math.max(d.length(), 1e-4);
  const g = new THREE.CylinderGeometry(rTop, rBot, len, seg || 6, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}
function lobeGeo(r, hex, x, y, z, sx, sy, sz, ry, rx, rz) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  g.scale(sx || 1.12, sy || 0.78, sz || 1);
  if (ry) g.rotateY(ry); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return tintGeo(g, hex);
}
function bladeGeo(a, b, w, hex) { // 细长三棱叶尖（棕榈羽叶/草叶）
  const d = new THREE.Vector3().subVectors(b, a), len = Math.max(d.length(), 1e-4);
  const g = new THREE.ConeGeometry(w, len, 3, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return tintGeo(g, hex);
}
function facetedRockGeo(r, seed, baseHex) { // 多面体切面岩 + 底部湿痕色带
  const rr = mulberry32(seed || 13), g = new THREE.IcosahedronGeometry(r, 0).toNonIndexed();
  const p = g.attributes.position, cache = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = x.toFixed(3) + ',' + y.toFixed(3) + ',' + z.toFixed(3);
    let v = cache.get(key);
    if (!v) { const f = 0.8 + rr() * 0.4; v = [x * f, y * (0.66 + rr() * 0.24), z * f]; cache.set(key, v); }
    p.setXYZ(i, v[0], v[1], v[2]);
  }
  g.computeVertexNormals();
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) + r * 0.72) / (r * 1.44);
    c.set(t < 0.30 ? '#4f7076' : (t < 0.50 ? '#6b7b7d' : (t < 0.78 ? (baseHex || '#838a89') : '#a9aba2')));
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const bushMats = ['#2d8a34', '#42a344', '#399a3c', '#237a2c'].map((c) => new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: GRAD4, flatShading: true })); // v28：鲜绿灌木
function bushCluster(parent, x, y, z, s, seed) { // v16：短干+放射分叉枝+底暗顶亮三层多团叶冠（2 drawCalls 替 22）
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s || 1); parent.add(g);
  const r = mulberry32(seed), bark = [], leaves = [];
  const V = (x3, y3, z3) => new THREE.Vector3(x3, y3, z3);
  bark.push(tintGeo(segGeo(V(0, 0, 0), V(0, 0.34, 0), 0.045, 0.085, 7), NAT_BARK));
  for (let bi = 0; bi < 5; bi++) {
    const a = bi * Math.PI * 2 / 5 + r() * 0.4, len = 0.28 + r() * 0.12;
    const tip = V(Math.cos(a) * len, 0.42 + r() * 0.18, Math.sin(a) * len);
    bark.push(tintGeo(segGeo(V(0, 0.30, 0), tip, 0.018, 0.036, 5), NAT_BARK_D));
    leaves.push(lobeGeo(0.13 + r() * 0.07, NAT_LEAF_M, tip.x, tip.y + 0.05, tip.z, 1.15, 0.72, 1, r() * 3, r() * 0.5, r() * 0.3));
  }
  for (let i = 0; i < 8; i++) { // 底层暗叶团（宽、压低，撑出体积与阴影色阶）
    const a = i * Math.PI * 2 / 8 + (r() - 0.5) * 0.28, rad = 0.26 + r() * 0.16;
    leaves.push(lobeGeo(0.17 + r() * 0.09, i % 3 ? NAT_LEAF_D : NAT_LEAF_M, Math.cos(a) * rad, 0.28 + r() * 0.14, Math.sin(a) * rad, 1.18, 0.72, 1, r() * 3));
  }
  for (let i = 0; i < 5; i++) { // 中层与顶光叶团
    const a = i * Math.PI * 2 / 5 + 0.4 + r() * 0.3, rad = 0.10 + r() * 0.16;
    leaves.push(lobeGeo(0.15 + r() * 0.08, i % 2 ? NAT_LEAF_L : NAT_LEAF_H, Math.cos(a) * rad, 0.50 + r() * 0.18, Math.sin(a) * rad, 1.08, 0.82, 1, r() * 3));
  }
  for (let i = 0; i < 6; i++) { // 冠缘碎叶（破规则轮廓）
    const a = r() * Math.PI * 2, rad = 0.38 + r() * 0.12;
    leaves.push(lobeGeo(0.075 + r() * 0.055, i % 2 ? NAT_LEAF_M : NAT_LEAF_L, Math.cos(a) * rad, 0.30 + r() * 0.38, Math.sin(a) * rad, 1.1, 0.75, 1, r() * 3));
  }
  const bm = new THREE.Mesh(mergeFlat(bark), NAT_BARK_MAT); shadowed(bm); g.add(bm);
  const lm = new THREE.Mesh(mergeFlat(leaves), NAT_LEAF_MAT); shadowed(lm); g.add(lm);
  return g;
}
function forkedTree(parent, x, y, z, s, seed, species) { // v16：分叉枝干 + 三层多团树冠；banyan 加垂落气根（2 drawCalls）
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s || 1); parent.add(g);
  const r = mulberry32(seed), banyan = species === 'banyan';
  const V = (x3, y3, z3) => new THREE.Vector3(x3, y3, z3);
  const bark = [], leaves = [];
  const trunkH = banyan ? 0.95 : 1.12, trunkTop = V((r() - 0.5) * 0.06, trunkH, (r() - 0.5) * 0.06);
  bark.push(tintGeo(segGeo(V(0, 0, 0), V(0, trunkH * 0.5, 0), 0.105, 0.16, 8), NAT_BARK));
  bark.push(tintGeo(segGeo(V(0, trunkH * 0.5, 0), trunkTop, 0.085, 0.105, 8), NAT_BARK));
  const branchN = banyan ? 7 : 6, spread = banyan ? 0.68 : 0.46;
  for (let bi = 0; bi < branchN; bi++) {
    const a = bi * Math.PI * 2 / branchN + (r() - 0.5) * 0.25;
    const mid = V(Math.cos(a) * spread * 0.52, trunkH + 0.18 + r() * 0.14, Math.sin(a) * spread * 0.52);
    const tip = V(Math.cos(a) * spread, trunkH + 0.42 + r() * 0.20, Math.sin(a) * spread);
    bark.push(tintGeo(segGeo(trunkTop, mid, 0.034, 0.062, 6), NAT_BARK_D));
    bark.push(tintGeo(segGeo(mid, tip, 0.016, 0.034, 5), NAT_BARK));
    if (banyan && bi % 2 === 0) { // 榕树气根：自横枝垂落到地（略斜，读得出方向）
      const rx = Math.cos(a) * spread * 0.82, rz = Math.sin(a) * spread * 0.82;
      bark.push(tintGeo(segGeo(V(rx, mid.y + 0.04, rz), V(rx * 1.08, 0.02, rz * 1.08), 0.014, 0.024, 5), '#7a5c42'));
    }
    leaves.push(lobeGeo(banyan ? 0.30 + r() * 0.12 : 0.26 + r() * 0.10, iTone(0), tip.x, tip.y + 0.06, tip.z, 1.2, 0.72, 1, r() * 3));
  }
  const rings = [
    { n: banyan ? 11 : 9, rad: banyan ? 0.58 : 0.44, yy: trunkH + 0.22, size: 0.22, tone: [NAT_LEAF_D, NAT_LEAF_M] },
    { n: banyan ? 8 : 7, rad: banyan ? 0.40 : 0.30, yy: trunkH + 0.52, size: 0.24, tone: [NAT_LEAF_M, NAT_LEAF_L] },
    { n: banyan ? 5 : 4, rad: banyan ? 0.20 : 0.16, yy: trunkH + 0.78, size: 0.21, tone: [NAT_LEAF_L, NAT_LEAF_H] },
  ];
  for (const ring of rings) for (let i = 0; i < ring.n; i++) {
    const a = i * Math.PI * 2 / ring.n + r() * 0.4, rad = ring.rad * (0.78 + r() * 0.36);
    leaves.push(lobeGeo(ring.size * (0.8 + r() * 0.42), ring.tone[i % 2],
      Math.cos(a) * rad, ring.yy + (r() - 0.5) * 0.16, Math.sin(a) * rad, 1.16, 0.76, 1, r() * 3));
  }
  for (let i = 0; i < 8; i++) { // 冠缘碎叶
    const a = r() * Math.PI * 2, rad = (banyan ? 0.72 : 0.52) + r() * 0.10;
    leaves.push(lobeGeo(0.095 + r() * 0.06, i % 2 ? NAT_LEAF_M : NAT_LEAF_L, Math.cos(a) * rad, trunkH + 0.14 + r() * 0.68, Math.sin(a) * rad, 1.1, 0.75, 1, r() * 3));
  }
  const bm = new THREE.Mesh(mergeFlat(bark), NAT_BARK_MAT); shadowed(bm); g.add(bm);
  const lm = new THREE.Mesh(mergeFlat(leaves), NAT_LEAF_MAT); shadowed(lm); g.add(lm);
  return g;
}
function iTone(k) { return k ? NAT_LEAF_M : NAT_LEAF_L; }
function palmTrunkGeo(curve, seed) { // 弯曲+环纹+根部膨大的棕榈干（1 drawCall）
  const N = 24, R = 10, pos = [], nor = [], col = [], idx = [];
  const frames = curve.computeFrenetFrames(N, false), c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const u = i / N, pt = curve.getPointAt(u), Nv = frames.normals[i], Bv = frames.binormals[i];
    const rad = 0.122 * (1 - 0.40 * u) + 0.014 * Math.sin(u * Math.PI * 2 * 12) + (u < 0.10 ? (0.10 - u) * 0.65 : 0);
    c.set(Math.sin(u * Math.PI * 2 * 12) > 0 ? '#9a7850' : '#6f5233');
    for (let j = 0; j < R; j++) {
      const a = j / R * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = Nv.x * ca + Bv.x * sa, ny = Nv.y * ca + Bv.y * sa, nz = Nv.z * ca + Bv.z * sa;
      pos.push(pt.x + nx * rad, pt.y + ny * rad, pt.z + nz * rad); nor.push(nx, ny, nz);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) {
    const a = i * R + j, b = i * R + (j + 1) % R, d = (i + 1) * R + j, e = (i + 1) * R + (j + 1) % R;
    idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  void seed;
  return g;
}
function pinnaGeo(a, dir, len, w, hex) { // v20：真椰子线状披针小叶——单折 V 形革质截面（中脉隆起、两翼下折、深绿背），长宽比 15–20:1
  const up = new THREE.Vector3(0, 1, 0);
  const lat = new THREE.Vector3().crossVectors(up, dir);
  if (lat.lengthSq() < 1e-4) lat.set(0, 0, 1); else lat.normalize();
  const mid = a.clone().addScaledVector(dir, len * 0.42);
  const tip = a.clone().addScaledVector(dir, len).addScaledVector(up, -len * 0.06); // 革质硬挺，叶尖微垂
  const L = mid.clone().addScaledVector(lat, w * 0.50).addScaledVector(up, -w * 0.26); // V 折两翼下折
  const R = mid.clone().addScaledVector(lat, -w * 0.50).addScaledVector(up, -w * 0.26);
  const M = mid.clone().addScaledVector(up, w * 0.16);   // 中脉隆起
  const K = mid.clone().addScaledVector(up, -w * 0.34);  // 背面 V 折龙骨
  const C = new THREE.Color(hex);
  const CD = C.clone().multiplyScalar(0.62);             // 深绿背面
  const CM = new THREE.Color(Math.min(1, C.r * 1.14), Math.min(1, C.g * 1.14), Math.min(1, C.b * 1.14)); // 中脉亮脊
  const pos = [], col = [];
  const tri = (p, q, s, c) => { for (const v of [p, q, s]) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); } };
  tri(a, L, M, CM); tri(a, M, R, CM); tri(L, tip, M, C); tri(M, tip, R, C); // 上叶面
  tri(a, K, L, CD); tri(a, R, K, CD); tri(L, K, tip, CD); tri(R, tip, K, CD); // 下叶面 + 革质折边
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
function palmCrownGeo(seed, nFrond, scale, droop) { // v20：真椰子 Cocos nucifera 冠——21–24 片三层复叶 × 每叶 28–34 对密羽 V 折小叶 + 叶柄纤维鞘 + 椰子果串（单 mesh 合批）
  const r = mulberry32(seed), geos = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  const GOLD = 2.39996323; // 黄金角排布，多层冠幅均匀不叠成放射状
  const nNew = Math.max(4, Math.round(nFrond * 0.25));
  const nMid = Math.max(7, Math.round(nFrond * 0.40));
  for (let fi = 0; fi < nFrond; fi++) {
    const tier = fi < nNew ? 0 : (fi < nNew + nMid ? 1 : 2); // 0 新叶上扬 / 1 中层平展 / 2 老叶下垂
    const yaw = fi * GOLD + tier * 0.32 + (r() - 0.5) * 0.10;
    const L = (tier === 0 ? 1.38 : tier === 1 ? 1.62 : 1.54) * scale * (0.94 + r() * 0.12);
    const rise = (tier === 0 ? 0.88 : tier === 1 ? 0.62 : 0.40) * scale;
    const fall = (tier === 0 ? 0.40 : tier === 1 ? 0.64 : 0.88) * scale * droop;
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const P = (u, dy, lat) => V(cs * u * L - sn * lat, rise * Math.sin(u * Math.PI * 0.72) - fall * Math.pow(u, 2.1) + dy, sn * u * L + cs * lat);
    let prev = P(0, 0, 0);
    for (let s = 1; s <= 6; s++) { // 叶轴：粗壮叶柄 + 基部上扬、中段拱起、叶尖弓形下弯
      const cur = P(s / 6, 0, 0);
      const rTop = (0.046 - s * 0.040 / 6) * scale;       // b 端（向叶尖）渐细
      const rBot = (0.046 - (s - 1) * 0.040 / 6) * scale; // a 端（近叶柄）粗壮
      geos.push(tintGeo(segGeo(prev, cur, rTop, rBot, 5), s % 2 ? '#3b7338' : '#4a8441'));
      prev = cur;
    }
    // 叶柄基部纤维鞘：棕色短片包住茎顶
    for (let f = 0; f < 3; f++) {
      const fa = yaw + (f - 1) * 0.45;
      const sheath = new THREE.TetrahedronGeometry(0.055 * scale, 0);
      sheath.scale(0.8, 1.7, 0.55);
      sheath.translate(Math.cos(fa) * 0.045 * scale, -0.04 * scale, Math.sin(fa) * 0.045 * scale);
      geos.push(tintGeo(sheath, f % 2 ? '#8a6a45' : '#a07d55'));
    }
    const nPairs = 28 + Math.floor(r() * 7); // 每叶 28–34 对小叶（真椰子 80–100 对按比例风格化收敛）
    for (let k = 0; k < nPairs; k++) {
      const u = 0.08 + (k + 0.5) / nPairs * 0.86;
      const env = Math.pow(Math.sin(Math.PI * Math.min(1, (u - 0.04) / 0.96)), 0.62); // 中段最长、两端渐短
      const len = (0.09 + 0.36 * env) * scale;
      const wid = len / (16 + r() * 3); // 长宽比 16–19:1，线状披针革质小叶
      const tang = P(Math.min(1, u + 0.02), 0, 0).sub(P(Math.max(0, u - 0.02), 0, 0)).normalize();
      for (const side of [-1, 1]) {
        const a = P(u, 0.004, side * 0.014 * scale);
        const dir = tang.clone().multiplyScalar(0.72)
          .add(V(-sn * side, 0, cs * side).multiplyScalar(0.62))
          .add(V(0, -0.32 + (r() - 0.5) * 0.05, 0)).normalize(); // 朝叶尖斜出、规则密羽
        const hex = (k % 5 === 0) ? '#356b34' : (side > 0 ? '#4d8a44' : '#5d9a4e');
        geos.push(pinnaGeo(a, dir, len, wid, hex));
      }
    }
  }
  const nc = 5 + Math.floor(r() * 2);
  for (let i = 0; i < nc; i++) { // 椰子果串（冠下成簇）
    const a = i / nc * Math.PI * 2 + r() * 0.3, rad = 0.14 + r() * 0.07;
    const nut = new THREE.IcosahedronGeometry(0.11 * scale, 0);
    nut.translate(Math.cos(a) * rad, -0.16 - r() * 0.09, Math.sin(a) * rad);
    geos.push(tintGeo(nut, i % 2 ? '#6d8a4a' : '#8a6a45'));
  }
  return mergeFlat(geos);
}

/* ---------- world root & registries ---------- */
const world = new THREE.Group(); world.name = 'world'; scene.add(world);
const GY = 0.12; // 大平面顶面
const fxRoots = [];
function regFx(group, fx, name) { group.userData.fx = fx; group.userData.fxName = name; fxRoots.push(group); }
const waterfalls = []; // {tex, speed, group:'base'|'drip'|'canal'|'sea'}
const surfFoam = [], crabGroups = [], basicTintMats = []; let surfLine = null, fallFoam = null, fallMistMat = null, seaRingMat = null, fallSplashMat = null, updateSeaRing = null, updateSurfFoam = null; const dripFoam = []; // 海边动效 + 螃蟹群 + 水面昼夜染色注册 + 瀑布雾/水花
// v23：夜间水面/泡沫有独立明度下限，避免被通用 bMul=0.3 压成灰黑；白天 nightLamp=0 时走原公式，像素不加不减。
const NIGHT_WATER_TINT = new THREE.Color('#d7ecff'); // 月光蓝：运河/海裙/池水等水体表面
const NIGHT_FOAM_TINT = new THREE.Color('#e9f5ff'); // 月光白：尾迹泡沫/水帘/浪线等高光
const _nightTint = new THREE.Color();
const SEA_R = 24;                        // 超加大海环外半径
// 统一海浪场：船体摇晃、海面顶点起伏、岸线泡沫进退共用相位；靠岸与外缘衰减到 0，和沙滩/seaSkirt 无缝衔接
function waveMask(r) { return sstep(11.4, 13.2, r) * (1 - sstep(SEA_R - 2.4, SEA_R - 0.2, r)); }
function seaWave(x, z, t) {
  const m = waveMask(Math.hypot(x, z));
  if (m <= 0.001) return 0;
  return m * (
    0.110 * Math.sin(x * 0.78 + z * 0.46 + t * 1.70) +
    0.065 * Math.sin(-x * 0.62 + z * 1.05 + t * 2.30 + 1.2) +
    0.032 * Math.sin(x * 1.45 - z * 1.20 + t * 3.10 + 2.4)
  );
}
const seaGulls = [];                     // 绕岛海鸥
const BOAT_SPRAY_N = 96; let boatSprayInst = null, boatRoosterFan = null; const boatSprayDummy = new THREE.Object3D(), boatSprayCol = new THREE.Color(); let speedboat = null; // 环岛快艇 + 尾迹水花三件套
function makeCurtain(parent, w, h, x, yTop, z, ry, group, speed) {
  // 三层错位水幕模型：波浪挤出几何（底边外 flare）+ 各层独立纹理相位/速度 + 顶沿浪花唇
  const segX = Math.max(12, Math.min(64, Math.round(w * 4)));
  const geo = new THREE.PlaneGeometry(w, h, segX, 8);
  const pos = geo.attributes.position;
  for (let vi = 0; vi < pos.count; vi++) {
    const vx = pos.getX(vi), vy = pos.getY(vi);
    const v = (vy + h / 2) / h; // 0=底 1=顶
    const flare = (1 - v) * (1 - v) * 0.22;
    pos.setZ(vi, Math.sin(vx * 1.9) * 0.05 + Math.sin(vx * 4.7 + 1.3) * 0.022 + flare);
  }
  geo.computeVertexNormals();
  const outX = Math.sin(ry), outZ = Math.cos(ry);
  const baseSpeed = speed || 0.55;
  let front = null;
  [1, 0.78, 0.58].forEach((op, li) => {
    const tex = waterfallTexture(3);
    tex.offset.set(li * 0.23, li * 0.37);
    const mat = new THREE.MeshToonMaterial({ map: tex, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, gradientMap: GRAD4 });
    basicTintMats.push({ m: mat, base: new THREE.Color('#ffffff'), nightMin: 1.0, nightTint: NIGHT_FOAM_TINT }); // v23：夜间不被 bMul 压暗；月光下仍是蓝白水帘，随源 light/sun 自然变暗
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x + outX * li * 0.055, yTop - h / 2, z + outZ * li * 0.055);
    m.rotation.y = ry; m.renderOrder = 6 + li;
    parent.add(m);
    waterfalls.push({ tex, speed: baseSpeed * (1 + li * 0.14), group: group || 'base' });
    if (li === 0) front = m;
  });
  const lip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.24), new THREE.MeshToonMaterial({ color: new THREE.Color('#8a9a92'), gradientMap: GRAD4 })); // 唇板改吃光Toon（原Basic不吃光，雨夜发亮）
  basicTintMats.push({ m: lip.material, base: new THREE.Color('#8a9a92'), nightMin: 0.58, nightTint: NIGHT_WATER_TINT });
  lip.position.set(x + outX * 0.1, yTop + 0.03, z + outZ * 0.1); lip.rotation.y = ry; lip.renderOrder = 7;
  parent.add(lip);
  return front;
}
const smokeSprites = [], strataList = [], palmsSway = [], mooredBoats = [], fissureMats = [];
let eruptionMat = null, shakeAmp = 0; // 火山裂隙发光材质 + 喷发震屏幅度
const lavaDark = new THREE.Color('#7a2a16'), lavaBright = new THREE.Color('#ff7a26');
const lavaMat = BMat('#7a2a16');
const lanternMat = BMat('#8a7a5a');
const lanternGlowMat = new THREE.SpriteMaterial({ map: texGlow, transparent: true, opacity: 0, depthWrite: false });
function addLantern(parent, x, y, z, s) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.13 * (s || 1), 10, 8), lanternMat);
  b.scale.y = 0.85; g.add(b);
  const spr = new THREE.Sprite(lanternGlowMat); spr.scale.set(1.15, 1.15, 1); spr.renderOrder = 8; g.add(spr);
  return g;
}
const texRoofTile = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(90,90,90,0.55)'; g.lineWidth = 3;
  const rh = 32;
  for (let y = 0; y < h + rh; y += rh) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke();
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, y, 16, 0, Math.PI); g.stroke(); }
  }
}, { repeat: [3, 2] });
texRoofTile.anisotropy = 8; // 瓦纹理各向异性：移动视角时屋顶不闪烁摩尔纹

/* ---------- 建筑精模通用构件（v14 建筑批：实例化小件控 drawCalls，统一 GRAD4 三渲二） ---------- */
const ARCH_STONE = '#b5aa92', ARCH_STONE_L = '#d4c7ab', ARCH_STONE_D = '#8c8169'; // v28：暖石构件，去灰绿
const ARCH_WOOD = '#8a4f2a', ARCH_WOOD_L = '#ad6d3c', ARCH_WOOD_D = '#613a20'; // v28：暖木
const ARCH_GOLD = '#c9a35b';
function instParts(parent, items, mat, cast) {
  if (!items || !items.length) return null;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, items.length);
  const dm = new THREE.Object3D();
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    dm.position.set(it.x, it.y, it.z);
    if (it.q) dm.quaternion.copy(it.q);
    else dm.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    dm.scale.set(it.w, it.h, it.d);
    dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
  }
  im.instanceMatrix.needsUpdate = true;
  shadowed(im, cast !== false, true);
  parent.add(im); return im;
}
function archLanternCage(parent, x, y, z, s) { // 灯笼外框（保留 addLantern 球体与点亮联动）
  const r = 0.155 * (s || 1), g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  cyl(g, r * 0.74, r * 0.74, 0.035, ARCH_WOOD_D, 0, r * 0.92, 0, { seg: 8, cast: false });
  cyl(g, r * 0.66, r * 0.66, 0.035, ARCH_WOOD_D, 0, -r * 0.92, 0, { seg: 8, cast: false });
  const ribs = [];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; ribs.push({ x: Math.cos(a) * r * 0.94, y: 0, z: Math.sin(a) * r * 0.94, w: 0.016, h: r * 1.84, d: 0.016 }); }
  instParts(g, ribs, T(ARCH_WOOD_D), false);
  cyl(g, 0.008, 0.008, 0.16, ARCH_WOOD_D, 0, r * 0.92 + 0.08, 0, { seg: 5, cast: false });
  return g;
}
function gableRoof(parent, W, D, y, pitchH, zc, roofMat, wallMat, ridgeColor) {
  // v21：有厚度瓦檐 + 厚封檐板 + 正确 YZ 朝向的山墙三角收边（消除两侧横向突出的裸三角尖鳍）
  const half = D / 2, sl = Math.hypot(half, pitchH), ang = Math.atan2(pitchH, half);
  [-1, 1].forEach((sg) => {
    const sf = box(parent, W + 0.16, 0.095, sl, ridgeColor, 0, y + pitchH / 2, zc + sg * half / 2, { mat: roofMat });
    sf.rotation.x = sg * ang;
    const soffit = box(parent, W + 0.16, 0.035, sl - 0.04, ARCH_WOOD_D, 0, y + pitchH / 2 - 0.058, zc + sg * half / 2, { cast: false }); // 檐底托板（瓦檐厚度）
    soffit.rotation.x = sg * ang;
    box(parent, W + 0.24, 0.12, 0.10, ARCH_WOOD_D, 0, y - 0.02, zc + sg * half, { edge: true }); // 檐口封板（加厚收口）
    const ribs = [], tails = [];
    for (let x = -W / 2; x <= W / 2 + 0.001; x += 0.145) {
      ribs.push({ x, y: y + pitchH / 2 + 0.052, z: zc + sg * half / 2, w: 0.022, h: 0.024, d: sl - 0.04, rx: sg * ang });
      tails.push({ x, y: y - 0.085, z: zc + sg * (half + 0.045), w: 0.032, h: 0.055, d: 0.13 }); // 椽尾
    }
    instParts(parent, ribs, T('#6b4b3b'), false);
    instParts(parent, tails, T(ARCH_WOOD_D), false);
  });
  const ridge = cyl(parent, 0.065, 0.065, W + 0.18, ridgeColor, 0, y + pitchH + 0.045, zc, { seg: 8, rz: Math.PI / 2 }); // 屋脊沿 X 轴
  [-1, 1].forEach((sg) => { // 脊端吻兽座
    box(parent, 0.11, 0.10, 0.13, ridgeColor, sg * (W / 2 + 0.07), y + pitchH + 0.075, zc);
  });
  [-1, 1].forEach((sg) => { // 山墙三角：YZ 平面、沿 X 挤出 0.09，与双坡屋面严丝合缝，不横向探出
    const sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(half, 0); sh.lineTo(0, pitchH); sh.closePath();
    const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false }), wallMat);
    gm.rotation.y = Math.PI / 2;
    gm.position.set(sg > 0 ? W / 2 - 0.09 : -W / 2, y + 0.02, zc); shadowed(gm); parent.add(gm);
    [-1, 1].forEach((s2) => { // 博风板沿两坡收边，压住山墙与瓦面交界
      const bp = box(parent, 0.09, 0.075, sl - 0.02, ARCH_WOOD_D, sg * (W / 2 + 0.01), y + pitchH / 2 + 0.02, zc + s2 * half / 2);
      bp.rotation.x = s2 * ang;
    });
    box(parent, 0.10, 0.07, D + 0.12, ARCH_WOOD_D, sg * (W / 2 + 0.01), y + 0.015, zc, { cast: false }); // 山墙底水平收边
  });
  return ridge;
}
function barQuat(a, b) {
  return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3().subVectors(b, a).normalize());
}
function hipRoof(parent, size, h, y, roofMat, ridgeColor) {
  // 四角攒尖瓦顶：锥芯 + 向宝顶收拢的瓦垄 + 四条戗脊 + 檐口封板/椽尾 + 起翘角
  const core = cone4(parent, size / Math.SQRT2, h, ridgeColor, 0, y + h / 2, 0, { mat: roofMat });
  const half = size / 2, ribs = [], hips = [], tails = [];
  for (let k = 0; k < 4; k++) {
    const rot = k * Math.PI / 2, ca = Math.cos(rot), sa = Math.sin(rot);
    const P = (x, yy, z) => new THREE.Vector3(ca * x - sa * z, y + yy, sa * x + ca * z);
    for (let j = -4; j <= 4; j++) {
      const u = j * (half * 0.21);
      const a = P(u, 0.025, half + 0.012), b = P(0, h + 0.025, 0.012); // 瓦垄自檐口收拢至宝顶
      ribs.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, w: 0.022, h: 0.022, d: a.distanceTo(b), q: barQuat(a, b) });
      const t = P(u, -0.055, half + 0.045);
      tails.push({ x: t.x, y: t.y, z: t.z, w: 0.03, h: 0.05, d: 0.11, ry: rot });
    }
    const c1 = P(half, 0.045, half), c2 = P(0, h + 0.045, 0); // 戗脊沿角至顶
    hips.push({ x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2, z: (c1.z + c2.z) / 2, w: 0.055, h: 0.06, d: c1.distanceTo(c2), q: barQuat(c1, c2) });
    const fp = P(0, -0.01, half);
    box(parent, size + 0.14, 0.085, 0.08, ARCH_WOOD_D, fp.x, fp.y, fp.z, { ry: rot, edge: true }); // 檐口封板
    const up = P(half + 0.07, 0.07, half + 0.07);
    box(parent, 0.14, 0.11, 0.14, ARCH_GOLD, up.x, up.y, up.z, { ry: rot + Math.PI / 4, rz: -0.28 }); // 檐角起翘
  }
  instParts(parent, ribs, T('#6b4b3b'), false);
  instParts(parent, hips, T(ridgeColor), false);
  instParts(parent, tails, T(ARCH_WOOD_D), false);
  return core;
}

/* ---------- 道具精模通用构件（v17 批4：合批几何控 drawCalls，统一 GRAD4 三渲二） ---------- */
const PROP_MAT = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4 });
function geoAdd(list, g, hex, x, y, z, rx, ry, rz, sx, sy, sz) {
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
  if (sx || sy || sz) g.scale(sx || 1, sy || 1, sz || 1);
  g.translate(x, y, z); list.push(tintGeo(g, hex));
}
function clamDomeGeo(R, H, ribs, inside) {
  const segT = 48, segP = 10, pos = [], col = [], idx = [];
  const cBase = new THREE.Color(inside ? '#e8d4c6' : '#bda284');
  const cCrest = new THREE.Color(inside ? '#fff6ec' : '#d9c2a2');
  const cRim = new THREE.Color(inside ? '#f2dfd8' : '#a8917a');
  for (let i = 0; i <= segP; i++) {
    const u = i / segP, phi = u * Math.PI * 0.5;
    for (let j = 0; j <= segT; j++) {
      const th = j / segT * Math.PI * 2, rib = Math.cos(ribs * th);
      const rr = R * Math.sin(phi) * (1 + 0.048 * rib * Math.pow(u, 2.2));
      const yy = H * Math.cos(phi) * (1 + 0.055 * rib * Math.pow(u, 1.5));
      pos.push(Math.cos(th) * rr, yy, Math.sin(th) * rr);
      const c = cBase.clone().lerp(cCrest, 0.5 + 0.5 * rib).lerp(cRim, Math.pow(u, 2.5) * 0.6);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < segP; i++) for (let j = 0; j < segT; j++) {
    const a = i * (segT + 1) + j, b = a + segT + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function canopySlopeGeo(W, L, sag, folds) {
  const nx = 20, nz = 6, pos = [], uv = [], idx = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    const u = i / nx, v = j / nz, x = (u - 0.5) * W, z = (v - 0.5) * L;
    const fold = Math.sin(u * Math.PI * folds * 2) * 0.025;
    const drape = -sag * Math.sin(v * Math.PI) * Math.sin(u * Math.PI) + fold * (0.35 + v);
    pos.push(x, drape, z); uv.push(u * 3, v);
  }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const a = i * (nz + 1) + j, b = a + nz + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function stallGoodsGeo(kind) {
  const G = [];
  if (kind === 0) { // 海鲜摊：碎冰盘 + 鱼 + 虾 + 扇贝 + 鱼篮
    geoAdd(G, new THREE.BoxGeometry(0.66, 0.06, 0.36), '#d8eef4', -0.30, 0.90, 0.08);
    geoAdd(G, new THREE.BoxGeometry(0.68, 0.02, 0.38), '#a9c9d4', -0.30, 0.865, 0.08);
    for (let i = 0; i < 3; i++) {
      const fx = -0.52 + i * 0.21, fz = 0.02 + (i % 2) * 0.11;
      geoAdd(G, new THREE.SphereGeometry(0.09, 10, 6), i % 2 ? '#7fa8b8' : '#b5c7c2', fx, 0.97, fz, 0, 0.1 * i, 0, 1.65, 0.42, 0.62);
      geoAdd(G, new THREE.ConeGeometry(0.055, 0.10, 4), '#6e96a8', fx - 0.15, 0.97, fz, 0, 0, Math.PI / 2);
    }
    for (let i = 0; i < 5; i++) {
      const sx = -0.54 + i * 0.12, sz = 0.19;
      geoAdd(G, new THREE.TorusGeometry(0.045, 0.022, 5, 8, Math.PI * 1.35), '#e8785a', sx, 0.96, sz, Math.PI / 2, 0.4, i * 0.5);
    }
    for (let i = 0; i < 3; i++) geoAdd(G, new THREE.CylinderGeometry(0.055, 0.045, 0.022, 8), '#f0e0c8', -0.48 + i * 0.16, 0.945, -0.06);
    geoAdd(G, new THREE.CylinderGeometry(0.17, 0.13, 0.22, 10), '#a88a68', 0.34, 0.98, -0.05);
    for (let i = 0; i < 3; i++) geoAdd(G, new THREE.SphereGeometry(0.065, 8, 6), '#8ab6c6', 0.28 + i * 0.06, 1.10, -0.05, 0, 0, 0, 1.5, 0.45, 0.7);
    geoAdd(G, new THREE.SphereGeometry(0.10, 10, 6), '#f2f0e6', 0.06, 0.90, 0.22, 0, 0, 0, 1.1, 0.45, 1.1);
  } else if (kind === 1) { // 水果摊：双层木框 + 芒果/火龙果/香蕉/青瓜
    geoAdd(G, new THREE.BoxGeometry(0.66, 0.08, 0.38), '#b38b5e', -0.30, 0.90, 0.06);
    geoAdd(G, new THREE.BoxGeometry(0.66, 0.05, 0.04), '#6d4a2f', -0.30, 0.94, 0.25);
    for (let i = 0; i < 4; i++) geoAdd(G, new THREE.SphereGeometry(0.075, 9, 7), '#e8a642', -0.52 + i * 0.14, 0.99, 0.02, 0, 0, 0, 1.35, 0.85, 1);
    for (let i = 0; i < 3; i++) geoAdd(G, new THREE.SphereGeometry(0.078, 9, 7), '#d96a8a', -0.44 + i * 0.15, 1.00, 0.15, 0, 0, 0, 1, 1.2, 1);
    for (let i = 0; i < 3; i++) geoAdd(G, new THREE.TorusGeometry(0.085, 0.025, 5, 9, Math.PI * 0.9), '#e8cf62', -0.46 + i * 0.15, 1.055, 0.15, Math.PI / 2, 0, 0.4);
    geoAdd(G, new THREE.BoxGeometry(0.44, 0.10, 0.34), '#c6a073', 0.34, 0.91, 0.04);
    for (let i = 0; i < 4; i++) geoAdd(G, new THREE.SphereGeometry(0.075, 9, 7), '#7fa08a', 0.20 + (i % 2) * 0.16, 0.99 + (i > 1 ? 0.11 : 0), -0.04 + Math.floor(i / 2) * 0.14);
    geoAdd(G, new THREE.CylinderGeometry(0.14, 0.11, 0.20, 10), '#a88a68', 0.34, 1.02, -0.24);
  } else { // 糖水摊：大陶瓮 + 四碗糖水（不同配料）+ 叠杯 + 糖浆罐
    geoAdd(G, new THREE.CylinderGeometry(0.14, 0.17, 0.26, 12), '#b97a56', -0.42, 1.00, -0.06);
    geoAdd(G, new THREE.CylinderGeometry(0.155, 0.155, 0.03, 12), '#e0c7a4', -0.42, 1.145, -0.06);
    geoAdd(G, new THREE.SphereGeometry(0.035, 8, 6), '#c9a35b', -0.42, 1.18, -0.06);
    const tops = ['#8a3b3b', '#e8d9c0', '#7fa08a', '#f5f0e0'];
    for (let i = 0; i < 4; i++) {
      const bx = -0.16 + i * 0.19, bz = 0.14;
      geoAdd(G, new THREE.SphereGeometry(0.085, 10, 6), '#f2f0e6', bx, 0.92, bz, 0, 0, 0, 1.05, 0.5, 1.05);
      geoAdd(G, new THREE.CylinderGeometry(0.075, 0.075, 0.012, 10), tops[i], bx, 0.958, bz);
    }
    for (let i = 0; i < 3; i++) geoAdd(G, new THREE.CylinderGeometry(0.042, 0.032, 0.10, 8), '#dce8e4', 0.28 + i * 0.095, 0.92, -0.08);
    geoAdd(G, new THREE.CylinderGeometry(0.075, 0.08, 0.16, 9), '#c98e58', 0.58, 0.95, 0.12);
  }
  return mergeFlat(G);
}
function fishingGearGeo() {
  const G = [];
  // 盘卷渔网：多层扁环 + 交叉绳股
  for (let i = 0; i < 3; i++) geoAdd(G, new THREE.TorusGeometry(0.23 - i * 0.05, 0.028, 6, 16), '#4e6b62', -0.28, 0.035 + i * 0.032, 0.08, Math.PI / 2, 0, 0);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    geoAdd(G, new THREE.BoxGeometry(0.42, 0.014, 0.014), '#688479', -0.28, 0.11, 0.08, 0, a, 0);
  }
  // 浮球串：三只橙/蓝浮球系在绳上
  [[0.18, 0.09, '#e26841'], [0.30, 0.075, '#3f8fa8'], [0.42, 0.09, '#e26841']].forEach(([fx, fz, c]) => {
    geoAdd(G, new THREE.SphereGeometry(0.075, 10, 8), c, fx, 0.075, fz);
    geoAdd(G, new THREE.TorusGeometry(0.076, 0.009, 4, 10), '#e8dcc0', fx, 0.075, fz, 0, Math.PI / 2, 0);
  });
  // 竹筐两只（含口沿与提梁）+ 木箱
  [[-0.02, -0.22, 0.14], [0.24, -0.26, 0.11]].forEach(([bx, bz, r]) => {
    geoAdd(G, new THREE.CylinderGeometry(r, r * 0.78, 0.20, 10), '#c2a26c', bx, 0.10, bz);
    geoAdd(G, new THREE.TorusGeometry(r, 0.016, 5, 12), '#8a6a45', bx, 0.20, bz, Math.PI / 2, 0, 0);
    for (let k = 0; k < 3; k++) geoAdd(G, new THREE.TorusGeometry(r * (0.85 + k * 0.06), 0.008, 4, 12), '#9a7a52', bx, 0.05 + k * 0.06, bz, Math.PI / 2, 0, 0);
  });
  geoAdd(G, new THREE.BoxGeometry(0.30, 0.22, 0.24), '#8a6a45', -0.44, 0.11, -0.22, 0, 0.25, 0);
  geoAdd(G, new THREE.BoxGeometry(0.33, 0.03, 0.27), '#6d4a2f', -0.44, 0.235, -0.22, 0, 0.25, 0);
  return mergeFlat(G);
}
/* ---------- 海面 + 大平面底座（16×16）+ 边缘海瀑 ---------- */
{
  const seaTex = makeTex(512, 512, (g, w, h) => { // 大波纹疏纹（禁细密雨点纹）
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    const r2 = mulberry32(97);
    for (let i = 0; i < 14; i++) {
      const x = r2() * w, y = r2() * h, len = 70 + r2() * 110, amp = 8 + r2() * 10;
      g.strokeStyle = 'rgba(62,148,168,0.16)'; g.lineWidth = 7 + r2() * 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + len / 2, y - amp, x + len, y);
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.32)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(x + 6, y - 6);
      g.quadraticCurveTo(x + len / 2, y - amp - 5, x + len - 6, y - 4);
      g.stroke();
    }
  }, { repeat: [3, 3] });
  const seaMat = new THREE.MeshBasicMaterial({ map: seaTex, transparent: true, opacity: 0.97 });
  seaMat.color = new THREE.Color('#4faecb');
  // （浮空岛：删大海面，不再有铺满屏底的海平面）
  const stoneMat2 = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  // 不规则圆岛轮廓：超椭圆（近圆带方角余量）× 角度扰动；所有岛体几何共用同一轮廓函数
  function shapeF(th) {
    const n = 2.4, c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th));
    const sup = Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n);
    const irr = 1 + 0.045 * Math.sin(3 * th + 0.7) + 0.03 * Math.sin(7 * th + 2.1);
    return sup * irr;
  }
  function displaceRadial(geo) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      if (r < 1e-4) continue;
      const f = shapeF(Math.atan2(z, x));
      p.setX(i, x * f); p.setZ(i, z * f);
    }
    geo.computeVertexNormals();
    return geo;
  }
  // 岛体剖面（由内向外、由上向下）：地面盘 → 石缘 → 沙滩坡 → 水下裙边 → 浅滩环 → 深海面
  const texGrass = makeTex(512, 512, (g, w, h) => { // v16：草地色块层次（不规则有机斑块+碎叶点，非纯色平涂）
    g.fillStyle = '#7cc46a'; g.fillRect(0, 0, w, h); // v28：鲜绿草地
    const gr = mulberry32(61), tones = ['#6db64d', '#95c95c', '#a3d569', '#5fae4a', '#b8db7a'];
    for (let i = 0; i < 140; i++) {
      g.fillStyle = tones[i % tones.length]; g.globalAlpha = 0.26 + gr() * 0.30;
      g.beginPath(); g.ellipse(gr() * w, gr() * h, 12 + gr() * 46, 8 + gr() * 30, gr() * 3, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 620; i++) { g.fillStyle = gr() > 0.5 ? 'rgba(84,136,76,0.20)' : 'rgba(222,240,190,0.26)'; g.fillRect(gr() * w, gr() * h, 3 + gr() * 5, 2 + gr() * 3); }
  }, { repeat: [4, 4] });
  const topDisc = new THREE.Mesh(displaceRadial(new THREE.CircleGeometry(9.6, 72).rotateX(-Math.PI / 2)), new THREE.MeshToonMaterial({ map: texSand, color: new THREE.Color('#ffe3a0'), gradientMap: GRAD4 })); // v28：暖黄沙滩
  topDisc.position.y = 0.12; topDisc.receiveShadow = true; world.add(topDisc);
  // 草地盘：不规则收缩边缘（露出参差沙缘），配多层绿斑纹理，破纯色半圆
  const grassGeo = displaceRadial(new THREE.CircleGeometry(9.6, 96, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2));
  { const gp = grassGeo.attributes.position; for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), z = gp.getZ(i), rr = Math.hypot(x, z); if (rr < 0.01) continue;
    const th = Math.atan2(z, x), f = 0.965 - 0.032 * (0.5 + 0.5 * Math.sin(th * 7 + 0.9)) - 0.018 * (0.5 + 0.5 * Math.sin(th * 15 - 0.4));
    gp.setX(i, x * f); gp.setZ(i, z * f);
  } grassGeo.computeVertexNormals(); }
  const greenDisc = new THREE.Mesh(grassGeo, new THREE.MeshToonMaterial({ map: texGrass, color: new THREE.Color('#ffffff'), gradientMap: GRAD4 }));
  greenDisc.position.y = 0.135; greenDisc.receiveShadow = true; world.add(greenDisc);
  const beachTex = texSand.clone(); beachTex.repeat.set(26, 2); beachTex.needsUpdate = true; // 沙滩坡面专用高重复（防横向拉伸）
  const beachSlope = new THREE.Mesh(displaceRadial(new THREE.CylinderGeometry(9.58, 10.25, 1.25, 72, 1, true)), new THREE.MeshToonMaterial({ map: beachTex, color: new THREE.Color('#ffecba'), gradientMap: GRAD4 }));
  beachSlope.position.y = -0.505; beachSlope.receiveShadow = true; world.add(beachSlope); // 坡顶与盘面同高(y0.12)并收进盘缘下0.02（封透光蓝缝，原9.62@0.105留0.015缝）
  const dampBand = new THREE.Mesh(displaceRadial(new THREE.CylinderGeometry(10.25, 10.78, 0.4, 72, 1, true)), new THREE.MeshToonMaterial({ map: beachTex, color: new THREE.Color('#f2ce80'), gradientMap: GRAD4 }));
  dampBand.position.y = -1.35; world.add(dampBand);
  const wetBand = new THREE.Mesh(displaceRadial(new THREE.CylinderGeometry(10.78, 11.3, 0.37, 72, 1, true)), new THREE.MeshToonMaterial({ map: beachTex, color: new THREE.Color('#d9a95e'), gradientMap: GRAD4 }));
  wetBand.position.y = -1.74; world.add(wetBand);
  // 浮空岛底部：收锥岩体（11.3 → 2.3）+ 尖底续锥，向下探出约 6.5 单位
  const underMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#8a7a68'), gradientMap: GRAD4, flatShading: true });
  const roughen = (geo) => { const p = geo.attributes.position; for (let vi = 0; vi < p.count; vi++) { const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi); const rr = Math.hypot(vx, vz); if (rr > 0.01) { const th = Math.atan2(vz, vx); const f = shapeF(th) * (1 + Math.sin(th * 7 + vy * 2.2) * 0.07 + Math.sin(th * 13 - vy * 3.7) * 0.03); p.setX(vi, vx * f); p.setZ(vi, vz * f); } } geo.computeVertexNormals(); return geo; };
  const underM = new THREE.Mesh(roughen(new THREE.CylinderGeometry(11.3, 2.3, 3.1, 72, 6, true)), underMat);
  underM.position.y = -3.45; world.add(underM);
  const tipM = new THREE.Mesh(roughen(new THREE.CylinderGeometry(2.3, 0.3, 1.5, 48, 3, true)), underMat);
  tipM.position.y = -5.7; world.add(tipM);
  // 浅滩层：可流动纹理（软斑 + 波光弧，offset 滚动 = 动效）
  const shallowTex = makeTex(256, 256, (g, w, h) => {
    g.fillStyle = '#a5dcee'; g.fillRect(0, 0, w, h);
    const r3 = mulberry32(53);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.35)' : 'rgba(120,200,220,0.35)';
      g.beginPath(); g.ellipse(r3() * w, r3() * h, 14 + r3() * 30, 6 + r3() * 12, r3() * 3, 0, 7); g.fill();
    }
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.5;
      const x = r3() * w, y = r3() * h;
      g.beginPath(); g.arc(x, y, 8 + r3() * 16, r3() * 3, r3() * 3 + 1.6); g.stroke();
    }
  }, { repeat: [9, 9] });
  // 海面外延：岛周海环向外铺（贴沙坡水线）→ 环缘垂帘成瀑向下流（浮空岛边缘海）→ 帘底泡沫环
  const seaRingTex = makeTex(256, 256, (g, w, h) => { // v21：中性白底 + 同色相轻暗块 + 白色波峰泡沫线（深度色由顶点色硬阶给出）
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    const rs = mulberry32(23);
    for (let i = 0; i < 26; i++) {
      const cx = rs() * w, cy = rs() * h, rw = 24 + rs() * 46, rh = 10 + rs() * 20, ang = (rs() - 0.5) * 0.6;
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(18,72,92,0.10)';
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        g.beginPath(); g.ellipse(cx + ox, cy + oy, rw, rh, ang, 0, 7); g.fill();
      }
    }
    for (let i = 0; i < 20; i++) {
      const x = rs() * w, y = rs() * h, len = 24 + rs() * 58, amp = (4 + rs() * 10) * (rs() > 0.5 ? 1 : -1);
      g.strokeStyle = i % 3 ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.68)';
      g.lineWidth = 1.6 + rs() * 2.0; g.lineCap = 'round';
      for (const ox of [-w, 0, w]) {
        g.beginPath(); g.moveTo(x + ox, y);
        g.quadraticCurveTo(x + ox + len / 2, y - amp, x + ox + len, y + (rs() - 0.5) * 5);
        g.stroke();
      }
    }
  }, { repeat: [7, 7] });
  // v21 三渲二深度三带硬阶（调研北海银滩：近岸浅碧/青绿 → 中层蓝 → 深处沉稳深蓝；带间不平滑渐变）
  const SEA_BANDS = [
    { r0: 11.20, r1: 14.00, seg: 4, col: '#8fd2bd' }, // 浅滩青绿
    { r0: 14.00, r1: 18.80, seg: 6, col: '#4e9ab6' }, // 中层蓝
    { r0: 18.80, r1: SEA_R - 0.02, seg: 6, col: '#2d6385' }, // 深处沉稳深蓝
  ];
  {
    const pos = [], idx = [], bandCol = [], baseCol = [];
    for (const bd of SEA_BANDS) {
      const g = displaceRadial(new THREE.RingGeometry(bd.r0, bd.r1, 160, bd.seg).rotateX(-Math.PI / 2));
      const off = pos.length / 3, p = g.attributes.position, c = new THREE.Color(bd.col);
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), 0, p.getZ(i)); bandCol.push(c.r, c.g, c.b); baseCol.push(c.r, c.g, c.b); }
      const ix = g.index.array;
      for (let i = 0; i < ix.length; i++) idx.push(off + ix[i]);
    }
    const seaRingGeo = new THREE.BufferGeometry();
    seaRingGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    seaRingGeo.setAttribute('color', new THREE.Float32BufferAttribute(baseCol, 3));
    seaRingGeo.setIndex(idx);
    const seaBaseXZ = new Float32Array(pos.length / 3 * 2);
    for (let i = 0; i < pos.length / 3; i++) { seaBaseXZ[i * 2] = pos[i * 3]; seaBaseXZ[i * 2 + 1] = pos[i * 3 + 2]; }
    const seaRing = new THREE.Mesh(seaRingGeo, new THREE.MeshBasicMaterial({ map: seaRingTex, vertexColors: true, transparent: true, opacity: 0.97 }));
    seaRing.position.y = -1.9; world.add(seaRing); seaRingMat = seaRing.material; // 贴沙滩底部，外延后在帘口坠落
    updateSeaRing = function(t) {
      const p = seaRingGeo.attributes.position, c = seaRingGeo.attributes.color;
      for (let i = 0; i < p.count; i++) {
        const x = seaBaseXZ[i * 2], z = seaBaseXZ[i * 2 + 1];
        p.setY(i, seaWave(x, z, t));
        const f = clamp(seaWave(x, z, t) / 0.20, -1, 1);
        const bright = f > 0.42 ? 1.16 : (f > -0.05 ? 1.00 : 0.84); // 浪峰/平水/浪谷硬三阶，保色相不发灰
        c.setXYZ(i, bandCol[i * 3] * bright, bandCol[i * 3 + 1] * bright, bandCol[i * 3 + 2] * bright);
      }
      p.needsUpdate = true; c.needsUpdate = true;
    };
    waterfalls.push({ tex: seaRingTex, speed: 0.012, group: 'seaRing' });
  }
  // 浅滩青绿带 + 岸边浅色水线：沙滩 → 湿沙 → 浅滩青绿 → 立体白泡沫 → 海面，明暗分层明确
  const shallowRing = new THREE.Mesh(displaceRadial(new THREE.RingGeometry(11.18, 12.15, 144).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#8fd2bd'), transparent: true, opacity: 0.72, depthWrite: false }));
  shallowRing.position.y = -1.875; shallowRing.renderOrder = 2; world.add(shallowRing);
  basicTintMats.push({ m: shallowRing.material, base: new THREE.Color('#8fd2bd'), nightMin: 0.56, nightTint: NIGHT_WATER_TINT });
  surfLine = new THREE.Mesh(displaceRadial(new THREE.RingGeometry(11.24, 11.62, 72).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e6faf3'), transparent: true, opacity: 0.55, depthWrite: false }));
  surfLine.position.y = -1.855; surfLine.renderOrder = 3; world.add(surfLine);
  basicTintMats.push({ m: surfLine.material, base: new THREE.Color('#e6faf3'), nightMin: 0.78, nightTint: NIGHT_FOAM_TINT });
  box(world, 0.5, 0.13, 16, '#d8d0b8', 0, 0.065, 0, { cast: false }); // 中轴道
  { // v16：草地边缘不规则草簇 + 地被色斑（各 1 drawCall，破纯色平涂）
    const tuft = mergeFlat([
      bladeGeo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.10, 0.20, 0.03), 0.028, '#5d8a4a'),
      bladeGeo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.25, -0.04), 0.026, '#6a9a55'),
      bladeGeo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.11, 0.18, 0.02), 0.024, '#4d7d43'),
    ]);
    const gr = mulberry32(311), N = 96, im = new THREE.InstancedMesh(tuft, NAT_LEAF_MAT, N), dm = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      if (i < 64) {
        const th = Math.PI / 2 + (i / 64) * Math.PI + (gr() - 0.5) * 0.06;
        const sf = 1 + 0.045 * Math.sin(3 * th + 0.7) + 0.03 * Math.sin(7 * th + 2.1);
        const rad = (8.2 + gr() * 0.95) * sf;
        dm.position.set(Math.cos(th) * rad, 0.145, Math.sin(th) * rad);
      } else {
        dm.position.set(-0.48 - gr() * 0.85, 0.145, -7.2 + gr() * 14.4);
      }
      dm.rotation.set(0, gr() * 6.28, 0); dm.scale.setScalar(0.75 + gr() * 0.7);
      dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
    }
    im.instanceMatrix.needsUpdate = true; shadowed(im, false); world.add(im);
    const patchGeo = tintGeo(new THREE.IcosahedronGeometry(1, 0).scale(1, 0.06, 0.8), '#8fb573');
    const pc = new THREE.InstancedMesh(patchGeo, NAT_LEAF_MAT, 28);
    for (let i = 0; i < 28; i++) {
      const th = Math.PI / 2 + gr() * Math.PI, rad = (2.8 + gr() * 5.6);
      dm.position.set(Math.cos(th) * rad, 0.145, Math.sin(th) * rad);
      dm.rotation.set(0, gr() * 6.28, 0); dm.scale.set(0.28 + gr() * 0.45, 1, 0.22 + gr() * 0.35);
      dm.updateMatrix(); pc.setMatrixAt(i, dm.matrix);
    }
    pc.instanceMatrix.needsUpdate = true; pc.receiveShadow = true; pc.castShadow = false; world.add(pc);
  }
  // 立体岸线泡沫：低模不规则泡沫团实例化，高低错落/大小不一/边缘不规则，随浪进退涨落
  const foamGeo = new THREE.SphereGeometry(1, 8, 6);
  const fp = foamGeo.attributes.position, fRnd = mulberry32(61);
  for (let i = 0; i < fp.count; i++) { const f = 0.90 + fRnd() * 0.20; fp.setXYZ(i, fp.getX(i) * f, fp.getY(i) * f, fp.getZ(i) * f); }
  foamGeo.computeVertexNormals();
  const foamMat3 = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), gradientMap: GRAD4 });
  const foamData = [], foamRng = mulberry32(31);
  for (let a = 0; a < Math.PI * 2; a += 0.052) { // 沿岸线：主泡沫脊，每处 3 团错落
    const r0 = 11.45 * shapeF(a);
    for (let k = 0; k < 3; k++) {
      foamData.push({
        ang: a + (foamRng() - 0.5) * 0.042, r: r0 + (k - 1) * 0.21 + (foamRng() - 0.5) * 0.30,
        size: 0.16 + foamRng() * 0.22, sy: 0.45 + foamRng() * 0.62,
        sx: 1.05 + foamRng() * 0.80, sz: 0.85 + foamRng() * 0.70,
        yOff: (foamRng() - 0.38) * 0.13, phase: foamRng() * 6.28,
        rotY: foamRng() * 6.28, tone: foamRng(), kind: 0,
      });
    }
    if (foamRng() > 0.38) { // 外圈碎泡沫（随浪时隐时现）
      foamData.push({
        ang: a + (foamRng() - 0.5) * 0.045, r: r0 + 0.65 + foamRng() * 0.95,
        size: 0.11 + foamRng() * 0.13, sy: 0.38 + foamRng() * 0.38,
        sx: 1 + foamRng() * 0.6, sz: 0.8 + foamRng() * 0.5,
        yOff: 0, phase: foamRng() * 6.28, rotY: foamRng() * 6.28, tone: 0.5 + foamRng() * 0.5, kind: 1,
      });
    }
  }
  for (let a = 0; a < Math.PI * 2; a += 0.055) { // 外缘海环浪唇小泡沫团（与 seaSkirt 顶齐平衔接）
    const r0 = (SEA_R + 0.10 + 0.22 * (0.5 + 0.5 * Math.sin(18 * a + 0.6))) * shapeF(a);
    foamData.push({
      ang: a, r: r0, size: 0.10 + foamRng() * 0.10, sy: 0.30 + foamRng() * 0.25,
      sx: 1.15 + foamRng() * 0.6, sz: 0.9 + foamRng() * 0.5,
      yOff: 0, phase: foamRng() * 6.28, rotY: foamRng() * 6.28, tone: 0.6 + foamRng() * 0.4, kind: 2,
    });
  }
  const foamInst = new THREE.InstancedMesh(foamGeo, foamMat3, foamData.length);
  foamInst.name = 'surfFoam3D'; foamInst.frustumCulled = false; foamInst.renderOrder = 4;
  const foamDummy = new THREE.Object3D(), foamCol = new THREE.Color();
  foamData.forEach((d, i) => {
    foamCol.set(d.tone > 0.55 ? '#f6fffb' : (d.tone > 0.2 ? '#e5f8f0' : '#d0efe4'));
    foamInst.setColorAt(i, foamCol);
  });
  foamInst.instanceColor.needsUpdate = true;
  world.add(foamInst);
  updateSurfFoam = function(t) {
    for (let i = 0; i < foamData.length; i++) {
      const d = foamData[i], cyc = Math.sin(t * 1.55 + d.phase);
      const rr = d.r + (d.kind === 2 ? 0 : cyc * (d.kind === 1 ? 0.28 : 0.16));
      const x = Math.cos(d.ang) * rr, z = Math.sin(d.ang) * rr;
      const h = d.kind === 2 ? 0 : seaWave(x, z, t);
      const swell = 0.82 + 0.24 * (0.5 + 0.5 * cyc);
      const vis = d.kind === 1 ? clamp((cyc + 0.25) * 1.4, 0, 1) : 1;
      const s = d.size * swell * vis;
      foamDummy.position.set(x, -1.855 + h * 0.85 + (d.kind === 2 ? 0.025 : cyc * 0.045) + d.yOff, z);
      foamDummy.rotation.set(0, d.rotY + cyc * 0.2, 0);
      foamDummy.scale.set(s * d.sx, s * d.sy, s * d.sz);
      foamDummy.updateMatrix();
      foamInst.setMatrixAt(i, foamDummy.matrix);
    }
    foamInst.instanceMatrix.needsUpdate = true;
  };
  // 海环外缘的白色浪花唇（扇贝形泡沫边）
  {
    const cc = 240, cp = [], ci = [];
    for (let i = 0; i <= cc; i++) {
      const th = (i % cc) / cc * Math.PI * 2, sf = shapeF(th);
      const outer = SEA_R + 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(18 * th + 0.6)) + 0.04 * Math.sin(43 * th + 1.3);
      cp.push(Math.cos(th) * (SEA_R - 0.38) * sf, -1.889, Math.sin(th) * (SEA_R - 0.38) * sf);
      cp.push(Math.cos(th) * outer * sf, -1.889, Math.sin(th) * outer * sf);
    }
    for (let i = 0; i < cc; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; ci.push(a, c, b, b, c, d); }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3));
    cg.setIndex(ci); cg.computeVertexNormals();
    const cm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f0fbf7'), transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false });
    basicTintMats.push({ m: cm, base: new THREE.Color('#f0fbf7'), nightMin: 0.80, nightTint: NIGHT_FOAM_TINT });
    const rimFoam = new THREE.Mesh(cg, cm); rimFoam.name = 'seaRimFoam'; rimFoam.renderOrder = 5; world.add(rimFoam);
  }
  // 海环厚度：沿外缘向下拉出整圈立壁，与海面三带同色阶硬切（不平滑渐变）
  {
    const NC = 240, NR = 8;
    const skirtY0 = -1.889, skirtY1 = -5.35;
    const skPos = [], skCol = [], skIdx = [];
    const topCol = new THREE.Color('#8fd2bd'), midCol = new THREE.Color('#4e9ab6'), deepCol = new THREE.Color('#2d6385');
    const cc = new THREE.Color();
    for (let j = 0; j <= NR; j++) {
      const f = j / NR, y = skirtY0 + (skirtY1 - skirtY0) * f;
      const taper = 1 - 0.045 * f * f; // 底部略收，避免呆板的直筒
      cc.copy(f < 0.34 ? topCol : (f < 0.67 ? midCol : deepCol)); // 硬阶三带，保色相
      for (let i = 0; i <= NC; i++) {
        const th = (i % NC) / NC * Math.PI * 2, sf = shapeF(th);
        const outR = (SEA_R + 0.08 + 0.22 * (0.5 + 0.5 * Math.sin(18 * th + 0.6)) + 0.04 * Math.sin(43 * th + 1.3)) * sf;
        const rr = outR * taper;
        skPos.push(Math.cos(th) * rr, y, Math.sin(th) * rr);
        const lum = 1 + 0.025 * Math.sin(th * 11 + f * 8);
        skCol.push(cc.r * lum, cc.g * lum, cc.b * lum);
      }
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NC; i++) {
      const a = j * (NC + 1) + i, b = a + 1, c = a + NC + 1, d = c + 1;
      skIdx.push(a, c, b, b, c, d);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(skPos, 3));
    sg.setAttribute('color', new THREE.Float32BufferAttribute(skCol, 3));
    sg.setIndex(skIdx); sg.computeVertexNormals();
    const sm = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    basicTintMats.push({ m: sm, base: new THREE.Color('#ffffff'), nightMin: 0.60, nightTint: NIGHT_WATER_TINT });
    const seaSkirt = new THREE.Mesh(sg, sm); seaSkirt.name = 'seaSkirt'; seaSkirt.renderOrder = 1; world.add(seaSkirt);
  }

}
/* ---------- 小山 + 高灯塔（冠头岭） ---------- */
const hillGroup = new THREE.Group(); hillGroup.name = 'hill'; hillGroup.position.set(-2.6, GY, -4.6); world.add(hillGroup);
const beamGroup = new THREE.Group();
const texBeam = makeTex(64, 256, (g, w, h) => { // 光束渐变：灯端（画布顶=锥尖）收、峰值后向远端渐弱到无
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, 'rgba(255,248,215,0)');
  gr.addColorStop(0.16, 'rgba(255,248,215,0.9)');
  gr.addColorStop(0.45, 'rgba(255,244,190,0.42)');
  gr.addColorStop(0.8, 'rgba(255,242,185,0.12)');
  gr.addColorStop(1, 'rgba(255,242,185,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const beamMat = new THREE.MeshBasicMaterial({ map: texBeam, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
const beamMatOuter = new THREE.MeshBasicMaterial({ map: texBeam, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
const beamMoteMat = new THREE.SpriteMaterial({ map: texGlow, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
const beamMotes = []; // 光尘粒子（沿束漂移）
const lampRoomMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffe2a0'), emissive: new THREE.Color('#ffca66'), emissiveIntensity: 0.35, gradientMap: GRAD4 });
{
  cyl(hillGroup, 1.5, 3.4, 2.2, '#6d7d5a', 0, 1.1, 0, { seg: 8 });
  cyl(hillGroup, 0.95, 1.7, 1.1, '#7d8b64', 0, 2.7, 0, { seg: 8 });
  bushCluster(hillGroup, 3.0, 0, 1.9, 1.15, 71); // 山脚灌木簇（落地，替贴坡半埋绿球——那是"翘起来"的板）
  bushCluster(hillGroup, -3.2, 0, 1.3, 1.0, 72);
  bushCluster(hillGroup, 0.7, 0, 3.5, 0.9, 73);
  // 山腰石阶：贴东南坡面逐级嵌入（每级按该高度坡面半径定位，踏面探出坡面、底部埋入坡体，不穿模不悬空）
  const stairMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#d8cdb0'), gradientMap: GRAD4 });
  const stAng = 0.5;
  for (let i = 0; i < 8; i++) {
    const yTop = 0.42 + i * 0.38;
    const rSurf = yTop < 2.2 ? 3.4 - (yTop / 2.2) * 1.9 : 1.7 - ((yTop - 2.2) / 1.1) * 0.75;
    const rc = rSurf - 0.14;
    box(hillGroup, 0.85, 0.17, 0.55, '#d8cdb0', Math.sin(stAng) * rc, yTop - 0.085, Math.cos(stAng) * rc, { mat: stairMat, ry: stAng, cast: false });
  }
  /* 灯塔（v15 地标批）：收分曲线塔身 + 实体红白横纹 + 灯室玻璃/灯芯/环廊 + 门窗 + 基座礁石台阶 */
  const lhStone = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  const lhWhite = new THREE.MeshToonMaterial({ color: new THREE.Color('#f5f1e6'), gradientMap: GRAD4 });
  const lhRed = new THREE.MeshToonMaterial({ color: new THREE.Color('#e03b28'), gradientMap: GRAD4 });
  const lhSeam = new THREE.MeshToonMaterial({ color: new THREE.Color('#8f3a2c'), gradientMap: GRAD4 });
  const lhIron = new THREE.MeshToonMaterial({ color: new THREE.Color('#37474f'), gradientMap: GRAD4 });
  const lhGold = new THREE.MeshToonMaterial({ color: new THREE.Color('#c9a35b'), gradientMap: GRAD4 });
  // 基座：两层石砌台明 + 环座礁石（实例化低模，压 drawCalls）
  cyl(hillGroup, 1.04, 1.14, 0.24, '#8a948e', 0, 3.44, 0, { seg: 18, mat: lhStone });
  cyl(hillGroup, 0.88, 1.00, 0.22, '#b2b8af', 0, 3.66, 0, { seg: 18, mat: lhStone });
  cyl(hillGroup, 0.76, 0.82, 0.12, '#8a948e', 0, 3.82, 0, { seg: 20, mat: lhStone });
  {
    const rr = mulberry32(84), rocks = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (rr() - 0.5) * 0.16, r = 1.00 + rr() * 0.28;
      rocks.push({ x: Math.cos(a) * r, y: 3.34 + rr() * 0.14, z: Math.sin(a) * r, w: 0.22 + rr() * 0.20, h: 0.16 + rr() * 0.16, d: 0.22 + rr() * 0.18, ry: rr() * 3 });
    }
    instParts(hillGroup, rocks, T('#6f7b76'), true);
  }
  // 塔身：Lathe 凹曲收分（底 r0.66 → 顶 r0.41，带轻微卷杀）
  const lhY0 = 3.88, lhH = 3.16;
  const lhR = (f) => 0.66 - 0.25 * Math.pow(f, 0.86) + 0.014 * Math.sin(Math.PI * f);
  const lhProf = [];
  for (let i = 0; i <= 14; i++) { const f = i / 14; lhProf.push(new THREE.Vector2(lhR(f), lhY0 + f * lhH)); }
  const lhBody = new THREE.Mesh(new THREE.LatheGeometry(lhProf, 24), lhWhite);
  shadowed(lhBody); hillGroup.add(lhBody);
  // 实体红白横纹：4 道略外凸的红漆环带 + 上下分界压线（有厚度，不是贴图）
  [[0.015, 0.195], [0.335, 0.515], [0.655, 0.835], [0.945, 1.0]].forEach(([f0, f1]) => {
    const y0 = lhY0 + f0 * lhH, y1 = lhY0 + f1 * lhH, r0 = lhR(f0) + 0.017, r1 = lhR(f1) + 0.017;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 24, 1, true), lhRed);
    band.position.y = (y0 + y1) / 2; shadowed(band); hillGroup.add(band);
    const seam = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.006, r0 + 0.006, 0.024, 24, 1, true), lhSeam);
    seam.position.y = y0; seam.castShadow = false; hillGroup.add(seam);
  });
  // 塔门（朝东南坡面石阶）+ 三扇螺旋小窗（凹框 + 玻璃 + 窗台）
  {
    const dg = new THREE.Group(); dg.position.set(Math.sin(0.52) * 0.675, 4.30, Math.cos(0.52) * 0.675); dg.rotation.y = 0.52; hillGroup.add(dg);
    box(dg, 0.34, 0.64, 0.08, '#6b6259', 0, 0, 0, { edge: true });
    box(dg, 0.25, 0.54, 0.05, '#8c4320', 0, -0.02, 0.045, { cast: false });
    box(dg, 0.28, 0.06, 0.14, '#a9b2ac', 0, -0.34, 0.05, { cast: false });
    const doorTop = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 12, 1, false, 0, Math.PI), lhIron);
    doorTop.rotation.z = Math.PI / 2; doorTop.rotation.y = Math.PI / 2; doorTop.position.set(0, 0.28, 0.05); dg.add(doorTop); // 补门楣弧
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), lhGold); knob.position.set(0.08, -0.04, 0.08); dg.add(knob);
    // 门前小石阶（顺坡嵌进山体）
    [[0.44, 4.06, 0.12], [0.62, 3.90, 0.12]].forEach(([dd, yy, h]) => box(hillGroup, 0.52, h, 0.30, '#b2b8af', Math.sin(0.52) * dd, yy, Math.cos(0.52) * dd, { ry: 0.52, cast: false }));
    [[0.28, 1.32], [0.57, 3.35], [0.80, 5.25]].forEach(([f, ang]) => {
      const wg = new THREE.Group(); wg.position.set(Math.sin(ang) * (lhR(f) + 0.01), lhY0 + f * lhH, Math.cos(ang) * (lhR(f) + 0.01)); wg.rotation.y = ang; hillGroup.add(wg);
      cyl(wg, 0.085, 0.085, 0.05, '#37474f', 0, 0, 0.018, { seg: 10, rx: Math.PI / 2 });
      const gl = new THREE.Mesh(new THREE.CircleGeometry(0.062, 10), T('#9ad9e8')); gl.position.z = 0.048; wg.add(gl);
      box(wg, 0.17, 0.035, 0.09, '#b2b8af', 0, -0.095, 0.03, { cast: false });
    });
  }
  // 观景台圆盘 + 环绕栏杆（16 根望柱 + 上下扶手，实例化）
  cyl(hillGroup, 0.68, 0.70, 0.18, '#37474f', 0, 7.05, 0, { seg: 28, mat: lhIron });
  cyl(hillGroup, 0.72, 0.72, 0.05, '#8a948e', 0, 7.14, 0, { seg: 28, mat: lhStone });
  {
    const posts = [], N = 16;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; posts.push({ x: Math.cos(a) * 0.64, y: 7.32, z: Math.sin(a) * 0.64, w: 0.028, h: 0.34, d: 0.028 }); }
    instParts(hillGroup, posts, lhIron, false);
    [7.18, 7.49].forEach((yy) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.022, 6, 28), lhIron); ring.rotation.x = Math.PI / 2; ring.position.y = yy; hillGroup.add(ring); });
  }
  // 灯室：八棱玻璃 + 金属竖梃 + 菲涅尔透镜环 + 内发光灯芯（lampRoomMat 联动扫海亮度）
  cyl(hillGroup, 0.40, 0.40, 0.08, '#37474f', 0, 7.22, 0, { seg: 16, mat: lhIron });
  {
    const glassMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#cfeef5'), transparent: true, opacity: 0.42, gradientMap: GRAD4, side: THREE.DoubleSide });
    const gCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.52, 8, 1, true), glassMat);
    gCyl.position.y = 7.52; gCyl.castShadow = false; hillGroup.add(gCyl);
    const mull = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mull.push({ x: Math.cos(a) * 0.35, y: 7.52, z: Math.sin(a) * 0.35, w: 0.026, h: 0.54, d: 0.026, ry: -a }); }
    instParts(hillGroup, mull, lhIron, false);
    cyl(hillGroup, 0.39, 0.39, 0.07, '#37474f', 0, 7.80, 0, { seg: 16, mat: lhIron }); // 灯室上圈
    cyl(hillGroup, 0.17, 0.17, 0.44, '#ffe2a0', 0, 7.52, 0, { seg: 16, mat: lampRoomMat }); // 灯芯柱
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), lampRoomMat); core.position.y = 7.64; hillGroup.add(core);
    [7.40, 7.54, 7.68].forEach((yy) => { const lens = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.018, 6, 18), lhGold); lens.rotation.x = Math.PI / 2; lens.position.y = yy; hillGroup.add(lens); });
  }
  const capRound = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.50, 16), lhIron);
  capRound.position.set(0, 8.08, 0); shadowed(capRound); hillGroup.add(capRound);
  { // 屋盖放射肋：沿锥面从檐口收至宝顶，不戳出轮廓
    const roofRibs = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const p0 = new THREE.Vector3(Math.cos(a) * 0.70, 7.85, Math.sin(a) * 0.70);
      const p1 = new THREE.Vector3(0, 8.31, 0);
      roofRibs.push({ x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2, z: (p0.z + p1.z) / 2, w: 0.022, h: 0.022, d: p0.distanceTo(p1), q: barQuat(p0, p1) });
    }
    instParts(hillGroup, roofRibs, T('#26343b'), false);
  }
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), lhIron); finial.position.set(0, 8.36, 0); hillGroup.add(finial);
  cyl(hillGroup, 0.016, 0.022, 0.38, '#26343b', 0, 8.56, 0, { seg: 6, cast: false }); // 避雷针
  { // 风向标：方位十字杆 + 箭形风标（针杆中下段，不戳破剪影）
    const vane = new THREE.Group(); vane.position.set(0, 8.64, 0); vane.rotation.y = 0.55; hillGroup.add(vane);
    cyl(vane, 0.010, 0.010, 0.28, lhGold, 0, 0, 0, { seg: 5, rz: Math.PI / 2, cast: false });
    box(vane, 0.16, 0.07, 0.012, lhGold, 0.10, 0, 0, { cast: false });
    const tip = cone4(vane, 0.042, 0.10, lhGold, 0.22, 0, 0, { cast: false }); tip.rotation.z = -Math.PI / 2;
    cyl(vane, 0.008, 0.008, 0.18, lhGold, 0, 0, 0, { seg: 5, rx: Math.PI / 2, cast: false });
  }
  beamGroup.position.set(0, 7.6, 0);
  const beam = new THREE.Mesh(new THREE.ConeGeometry(2.0, 15, 20, 1, true), beamMat); // 内锥加长加宽（光的范围拉大）
  beam.rotation.z = Math.PI / 2; beam.position.x = 7.5; beam.renderOrder = 7;
  beamGroup.add(beam);
  const beamOuter = new THREE.Mesh(new THREE.ConeGeometry(3.6, 16, 20, 1, true), beamMatOuter); // 外层晕锥（破死板硬边）
  beamOuter.rotation.z = Math.PI / 2; beamOuter.position.x = 8; beamOuter.renderOrder = 6;
  beamGroup.add(beamOuter);
  { const mr = mulberry32(19); for (let i = 0; i < 22; i++) { const mote = new THREE.Sprite(beamMoteMat); const ms = 0.16 + mr() * 0.32; mote.scale.set(ms, ms, 1); beamGroup.add(mote); beamMotes.push({ sp: mote, phase: mr(), speed: 0.1 + mr() * 0.16, oy: (mr() - 0.5) * 2, oz: (mr() - 0.5) * 2, sc: ms }); } } // 光尘（update沿束漂移）
  hillGroup.add(beamGroup);
  regFx(hillGroup, 2, '冠头岭灯塔 · 扫海');
}
/* ---------- 大士阁小亭 + 南珠顶珠位（山腰左） ---------- */
const topPavilion = new THREE.Group(); topPavilion.name = 'dashige'; topPavilion.position.set(-6.7, GY, -2.6); topPavilion.scale.setScalar(1.18); world.add(topPavilion);
const topLampMat = BMat('#6b5a3a');
const orbMat = BMat('#e9dcc0');
const topLight = new THREE.PointLight(0xffd9a0, 0, 20, 1.4);
const topGlowMat = new THREE.SpriteMaterial({ map: texGlow, transparent: true, opacity: 0, depthWrite: false });
{
  const woodMat = new THREE.MeshToonMaterial({ map: texTowerWall, color: new THREE.Color('#c49a68'), gradientMap: GRAD4 });
  const roofMat = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color('#8c4320'), gradientMap: GRAD4 });
  /* 石台基：两级台明 + 压边 + 三级踏跺与垂带 */
  box(topPavilion, 2.34, 0.12, 2.19, ARCH_STONE_D, 0, 0.06, 0, { edge: true });
  box(topPavilion, 2.20, 0.07, 2.05, ARCH_STONE_L, 0, 0.155, 0);
  box(topPavilion, 1.94, 0.10, 1.84, '#7a5230', 0, 0.24, 0, { edge: true }); // 木地板台
  const planks = [];
  for (let pz = -0.84; pz <= 0.84; pz += 0.21) planks.push({ x: 0, y: 0.292, z: pz, w: 1.88, h: 0.012, d: 0.014 });
  instParts(topPavilion, planks, T(ARCH_WOOD_D), false);
  [[1.12, 0.07, 0.44, 1.22], [0.84, 0.16, 0.36, 1.12], [0.56, 0.25, 0.28, 1.02]].forEach(([d, y, w, z]) => box(topPavilion, w, 0.10, d, '#a9b2ac', 0, y, z, { edge: true }));
  [-0.60, 0.60].forEach((sx) => box(topPavilion, 0.10, 0.26, 0.62, ARCH_STONE_L, sx, 0.16, 1.10)); // 踏步垂带
  /* 下层阁身 + 四柱（石鼓柱础/柱头/斗拱） */
  box(topPavilion, 1.30, 1.00, 1.24, '#a97d4f', 0, 0.80, 0, { mat: woodMat, edge: true });
  box(topPavilion, 1.38, 0.08, 1.32, ARCH_WOOD_D, 0, 0.33, 0); // 木裙板压条
  [[0.78, 0.72], [0.78, -0.72], [-0.78, 0.72], [-0.78, -0.72]].forEach(([x, z]) => {
    cyl(topPavilion, 0.11, 0.13, 0.10, ARCH_STONE, x, 0.34, z, { seg: 10 }); // 石鼓础
    cyl(topPavilion, 0.06, 0.085, 1.32, '#6d4a2f', x, 1.03, z, { seg: 10 });
    box(topPavilion, 0.17, 0.10, 0.17, '#8a5f3d', x, 1.33, z); // 柱头
    box(topPavilion, 0.28, 0.07, 0.22, '#8c4320', x, 1.43, z); // 斗拱坐斗
    instParts(topPavilion, [
      { x: x - 0.10, y: 1.50, z, w: 0.06, h: 0.06, d: 0.28 },
      { x: x + 0.10, y: 1.50, z, w: 0.06, h: 0.06, d: 0.28 },
    ], T(ARCH_WOOD_L), false);
  });
  /* 四面格扇窗（凹框 + 透光纸面 + 真格棂 + 门扇裙板，保留 topLampMat 联动） */
  [[0, 0.64, 0], [0, -0.64, Math.PI], [0.66, 0, Math.PI / 2], [-0.66, 0, -Math.PI / 2]].forEach(([wx, wz, wry], wi) => {
    const wg = new THREE.Group(); wg.position.set(wx, 0.85, wz); wg.rotation.y = wry; topPavilion.add(wg);
    box(wg, 0.64, 0.68, 0.055, '#4e3623', 0, 0, 0, { cast: false }); // 深凹窗洞
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.56), topLampMat); pane.position.z = 0.032; wg.add(pane);
    const bars = [];
    for (let gx = -0.20; gx <= 0.20; gx += 0.10) bars.push({ x: gx, y: 0, z: 0.048, w: 0.022, h: 0.58, d: 0.03 });
    for (let gy = -0.22; gy <= 0.22; gy += 0.11) bars.push({ x: 0, y: gy, z: 0.048, w: 0.54, h: 0.02, d: 0.03 });
    bars.push({ x: -0.30, y: 0, z: 0.052, w: 0.04, h: 0.68, d: 0.07 });
    bars.push({ x: 0.30, y: 0, z: 0.052, w: 0.04, h: 0.68, d: 0.07 });
    bars.push({ x: 0, y: 0.34, z: 0.052, w: 0.64, h: 0.045, d: 0.07 });
    bars.push({ x: 0, y: -0.34, z: 0.052, w: 0.64, h: 0.045, d: 0.07 });
    instParts(wg, bars, T(ARCH_WOOD_D), false);
    if (wi === 0) { // 正面木门：双扇裙板 + 门环 + 门槛
      box(wg, 0.42, 0.34, 0.035, '#6d4a2f', 0, -0.30, 0.055, { cast: false });
      box(wg, 0.36, 0.26, 0.02, '#8a5f3d', 0, -0.30, 0.075, { cast: false });
      [-0.07, 0.07].forEach((kx) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.008, 5, 10), T(ARCH_GOLD)); ring.position.set(kx, -0.24, 0.09); wg.add(ring); });
      box(wg, 0.54, 0.06, 0.14, ARCH_STONE_L, 0, -0.48, 0.06);
    }
  });
  /* 回廊栏杆：望柱 + 寻杖 + 宝瓶栏板（实例化） */
  const rail = (rx, rz, ry, len) => {
    const rg = new THREE.Group(); rg.position.set(rx, 0.30, rz); rg.rotation.y = ry; topPavilion.add(rg);
    box(rg, len, 0.07, 0.075, ARCH_WOOD_L, 0, 0.44, 0);
    box(rg, len, 0.055, 0.065, ARCH_WOOD_D, 0, 0.20, 0);
    const bal = [];
    for (let i = 0; i <= 6; i++) bal.push({ x: -len / 2 + (len / 6) * i, y: 0.32, z: 0, w: 0.045, h: 0.24, d: 0.045 });
    instParts(rg, bal, T('#6d4a2f'), false);
    [-len / 2, len / 2].forEach((ex) => {
      box(rg, 0.08, 0.50, 0.08, ARCH_WOOD_D, ex, 0.27, 0);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), T(ARCH_GOLD)); cap.position.set(ex, 0.56, 0); rg.add(cap);
    });
  };
  rail(-0.42, 0.90, 0, 0.72); rail(0.42, 0.90, 0, 0.72); rail(0.90, 0, Math.PI / 2, 1.68); rail(-0.90, 0, Math.PI / 2, 1.68);
  /* 两层攒尖瓦顶：檐板/瓦垄/戗脊/起翘角 */
  box(topPavilion, 1.86, 0.10, 1.76, '#7a5230', 0, 1.46, 0); // 下檐椽板
  hipRoof(topPavilion, 2.30, 0.54, 1.50, roofMat, '#8c4320');
  box(topPavilion, 1.16, 0.34, 1.10, '#a97d4f', 0, 1.94, 0, { mat: woodMat, edge: true }); // 上层阁身
  instParts(topPavilion, [
    { x: -0.34, y: 1.96, z: 0.56, w: 0.34, h: 0.22, d: 0.03 }, { x: 0.34, y: 1.96, z: 0.56, w: 0.34, h: 0.22, d: 0.03 },
    { x: 0, y: 1.96, z: -0.56, w: 0.68, h: 0.22, d: 0.03 },
  ], T('#4e3623'), false);
  instParts(topPavilion, [-0.20, 0, 0.20].map((ux) => ({ x: ux, y: 1.96, z: 0.58, w: 0.018, h: 0.22, d: 0.02 })), T(ARCH_GOLD), false);
  hipRoof(topPavilion, 1.56, 0.50, 2.10, roofMat, '#8c4320');
  cyl(topPavilion, 0.035, 0.06, 0.42, ARCH_GOLD, 0, 2.72, 0, { seg: 8 }); // 宝顶
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), T(ARCH_GOLD)); fin.position.set(0, 2.97, 0); topPavilion.add(fin);
  /* 匾额 + 灯笼（大士阁三字，厚匾带金框与托架） */
  box(topPavilion, 0.76, 0.28, 0.08, '#4a3421', 0, 1.44, 0.99, { edge: true });
  const dp = new THREE.Mesh(new THREE.PlaneGeometry(0.70, 0.23), new THREE.MeshToonMaterial({ map: textSignTex('大士阁', 'h'), gradientMap: GRAD4 }));
  dp.position.set(0, 1.44, 1.035); topPavilion.add(dp);
  instParts(topPavilion, [
    { x: -0.36, y: 1.44, z: 1.035, w: 0.025, h: 0.26, d: 0.025 }, { x: 0.36, y: 1.44, z: 1.035, w: 0.025, h: 0.26, d: 0.025 },
    { x: 0, y: 1.57, z: 1.035, w: 0.74, h: 0.025, d: 0.025 }, { x: 0, y: 1.31, z: 1.035, w: 0.74, h: 0.025, d: 0.025 },
  ], T(ARCH_GOLD), false);
  [-0.78, 0.78].forEach((lx) => { addLantern(topPavilion, lx, 1.26, 0.80, 0.95); archLanternCage(topPavilion, lx, 1.26, 0.80, 0.95); });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), topLampMat);
  lamp.position.set(0, 0.85, 0); topPavilion.add(lamp);
  topLight.position.set(0, 0.9, 0); topPavilion.add(topLight);
  const gl = new THREE.Sprite(topGlowMat); gl.scale.set(3.0, 3.0, 1); gl.position.set(0, 0.9, 0); gl.renderOrder = 8; topPavilion.add(gl);
  regFx(topPavilion, 2, '大士阁 · 南珠');
}
/* ---------- 自然侧（左） ---------- */
/* 火山岛 + 五彩滩 + 滴水崖（交互1，样片区） */
const volcanoGroup = new THREE.Group(); volcanoGroup.name = 'volcano'; volcanoGroup.position.set(-5.85, GY, 0.85); volcanoGroup.scale.set(1.08, 1.28, 1.08); world.add(volcanoGroup);
{
  // 火山锥（v15 地标批）：岩层色带 + 放射沟壑 + 层理台阶 + 口沿不规则，顶点色三渲二分阶
  const volcMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4, flatShading: true });
  const coneGeo = new THREE.CylinderGeometry(0.92, 2.05, 2.3, 48, 14, true);
  const volcR = (y, th) => {
    const v = clamp(y / 2.3, 0, 1);
    const gully = Math.pow(Math.max(0, Math.cos(th * 8 + 0.55 * Math.sin(y * 2.1))), 6) * (1 - v) * 0.075;
    const ledge = 0.032 * Math.sin(y * 8.6 + 0.4 * Math.sin(th * 3));
    return (2.05 - 1.13 * v) * (1 + Math.sin(th * 5 + y * 1.7) * 0.065 + Math.sin(th * 11 - y * 3.1) * 0.03 - gully) + ledge;
  };
  {
    const p = coneGeo.attributes.position, col = new Float32Array(p.count * 3), cc = new THREE.Color();
    const rockBands = ['#5b5147', '#a0815c', '#6e5e4e', '#ad9169', '#605549', '#8c7459'];
    for (let vi = 0; vi < p.count; vi++) {
      const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi), rr = Math.hypot(vx, vz);
      if (rr > 0.01) {
        const th = Math.atan2(vz, vx), yy = vy + 1.15;
        const nr = volcR(yy, th);
        p.setX(vi, vx / rr * nr); p.setZ(vi, vz / rr * nr);
        const bi = Math.floor(clamp(yy * 2.7 + Math.sin(th * 3 + yy * 1.4) * 0.45, 0, 5.99));
        cc.set(rockBands[bi]);
        const gully = Math.pow(Math.max(0, Math.cos(th * 8 + 0.55 * Math.sin(yy * 2.1))), 6);
        cc.multiplyScalar(1 - 0.22 * gully * (1 - yy / 2.3) + 0.06 * Math.sin(th * 7 + yy * 9)); // 沟壑压暗 + 层理明暗
        col[vi * 3] = cc.r; col[vi * 3 + 1] = cc.g; col[vi * 3 + 2] = cc.b;
      }
    }
    coneGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    coneGeo.computeVertexNormals();
  }
  const coneM = new THREE.Mesh(coneGeo, volcMat); coneM.position.y = 1.15; shadowed(coneM); volcanoGroup.add(coneM);
  // 三道外凸层理岩檐（实体台阶，打破圆锥直筒感）
  [0.42, 1.02, 1.62].forEach((ly, li) => {
    const r0 = volcR(ly, 0) + 0.055;
    const ledgeGeo = new THREE.CylinderGeometry(r0 - 0.12, r0, 0.09, 36, 1, true);
    const lp = ledgeGeo.attributes.position;
    for (let vi = 0; vi < lp.count; vi++) { const x = lp.getX(vi), z = lp.getZ(vi), rr2 = Math.hypot(x, z); if (rr2 > 0.01) { const th = Math.atan2(z, x); const s = (volcR(ly, th) + 0.05) / (r0 - 0.02); lp.setX(vi, x * s); lp.setZ(vi, z * s); } }
    ledgeGeo.computeVertexNormals();
    const lm = new THREE.Mesh(ledgeGeo, T(li % 2 ? '#a38768' : '#5d5348'));
    lm.position.y = ly; shadowed(lm, false); volcanoGroup.add(lm);
  });
  const rimGeo = new THREE.TorusGeometry(0.72, 0.24, 10, 30); rimGeo.rotateX(Math.PI / 2);
  { const p = rimGeo.attributes.position; for (let vi = 0; vi < p.count; vi++) { const vx = p.getX(vi), vy = p.getY(vi), vz = p.getZ(vi); const th = Math.atan2(vz, vx); const f = 1 + Math.sin(th * 7 + 1.3) * 0.045 + Math.sin(th * 13) * 0.02; p.setX(vi, vx * f); p.setZ(vi, vz * f); p.setY(vi, vy + Math.sin(th * 9) * 0.028); } rimGeo.computeVertexNormals(); }
  const rimM = new THREE.Mesh(rimGeo, new THREE.MeshToonMaterial({ color: new THREE.Color('#5d554c'), gradientMap: GRAD4, flatShading: true }));
  rimM.position.y = 2.18; shadowed(rimM); volcanoGroup.add(rimM);
  const bowlM = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.3, 0.55, 20, 1, true), new THREE.MeshToonMaterial({ color: new THREE.Color('#3a3330'), gradientMap: GRAD4, side: THREE.DoubleSide }));
  bowlM.position.y = 1.95; volcanoGroup.add(bowlM);
  const texLava = makeTex(128, 128, (g, w, h) => { // 降饱和岩浆面纹理（暗红褐底+裂纹+灰亮斑）
    g.fillStyle = '#8a5240'; g.fillRect(0, 0, w, h);
    const rl = mulberry32(61);
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = i % 2 ? 'rgba(70,38,30,0.8)' : 'rgba(178,130,102,0.8)';
      g.lineWidth = 2 + rl() * 3; g.lineCap = 'round';
      const x = rl() * w, y = rl() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rl() - 0.5) * 46, y + (rl() - 0.5) * 46); g.stroke();
    }
    for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(196,150,118,0.55)'; g.beginPath(); g.arc(rl() * w, rl() * h, 3 + rl() * 5, 0, 7); g.fill(); }
  });
  lavaMat.map = texLava; lavaMat.needsUpdate = true;
  const lava = cyl(volcanoGroup, 0.44, 0.44, 0.08, '#7a2a16', 0, 1.78, 0, { seg: 14, mat: lavaMat });
  lava.castShadow = false;
  { // 火山口内壁层阶 + 熔岩结壳裂纹（互动0随 fissureMats 一同烧红发光）
    const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.54, 0.12, 20, 1, true), T('#2d2826'));
    inner.position.y = 1.94; inner.castShadow = false; volcanoGroup.add(inner);
    const crustMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#5b3a2c'), emissive: new THREE.Color('#ff5a1e'), emissiveIntensity: 0, gradientMap: GRAD4 });
    fissureMats.push(crustMat);
    for (let i = 0; i < 3; i++) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.18 + i * 0.10, 0.016, 5, 14, Math.PI * 1.25), crustMat);
      arc.rotation.x = Math.PI / 2; arc.rotation.z = i * 2.05; arc.position.y = 1.832; volcanoGroup.add(arc);
    }
    const rimArc = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.018, 5, 22), crustMat);
    rimArc.rotation.x = Math.PI / 2; rimArc.position.y = 1.828; volcanoGroup.add(rimArc);
  }
  { // 涠洲岛玄武岩柱状节理：六棱石柱簇（实例化 1 drawCall，4 处出露于山腰与山脚）
    const cr = mulberry32(207), N = 52, dm = new THREE.Object3D();
    const hex = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), gradientMap: GRAD4, flatShading: true }), N);
    const cc = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const a0 = [0.35, 1.95, 3.40, 5.55][i % 4];
      const th = a0 + (cr() - 0.5) * 0.58;
      const h = 0.42 + cr() * 0.52, yMid = h * 0.5;
      const baseY = 0.22 + cr() * 0.52; // 簇状出露于山腰，不只贴山脚
      const r = volcR(baseY + h * 0.4, th) - 0.10 + (cr() - 0.5) * 0.12;
      dm.position.set(Math.cos(th) * r, baseY + h * 0.5 - 0.16, Math.sin(th) * r);
      dm.rotation.set((cr() - 0.5) * 0.10, cr() * 6.28, (cr() - 0.5) * 0.10);
      const w = 0.095 + cr() * 0.060;
      dm.scale.set(w, h, w); dm.updateMatrix(); hex.setMatrixAt(i, dm.matrix);
      cc.set(cr() > 0.5 ? '#5d666a' : (cr() > 0.5 ? '#6d7578' : '#4f585c')); hex.setColorAt(i, cc);
    }
    hex.instanceMatrix.needsUpdate = true; hex.instanceColor.needsUpdate = true;
    shadowed(hex); volcanoGroup.add(hex);
    // 南坡主柱状节理露头条带：紧密六棱石柱成排错落（涠洲岛海蚀崖特征，1 drawCall）
    const cr2 = mulberry32(219), N2 = 22, dm2 = new THREE.Object3D();
    const col2 = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), gradientMap: GRAD4, flatShading: true }), N2);
    for (let i = 0; i < N2; i++) {
      const th = 0.18 + (i % 11) * 0.078 + (cr2() - 0.5) * 0.02;
      const yTop = 0.62 + Math.floor(i / 11) * 0.44 + cr2() * 0.20;
      const h = 0.38 + cr2() * 0.30;
      const r = volcR(yTop, th) - 0.03;
      dm2.position.set(Math.cos(th) * r, yTop - h * 0.5 + 0.06, Math.sin(th) * r);
      dm2.rotation.set(0.16, cr2() * 6.28, -0.10);
      const w = 0.075 + cr2() * 0.025;
      dm2.scale.set(w, h, w); dm2.updateMatrix(); col2.setMatrixAt(i, dm2.matrix);
      cc.set(cr2() > 0.48 ? '#7a8385' : '#606a6d'); col2.setColorAt(i, cc);
    }
    col2.instanceMatrix.needsUpdate = true; col2.instanceColor.needsUpdate = true;
    shadowed(col2); volcanoGroup.add(col2);
  }
  { // 坡面植被斑块：成片贴坡的粗面苔绿团（实例化，与裸岩分界清晰）
    const cr = mulberry32(211), N = 36, dm = new THREE.Object3D();
    const patch = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), gradientMap: GRAD4, flatShading: true }), N);
    const cc = new THREE.Color(), nrm = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const th = [0.95, 2.70, 4.55][i % 3] + (cr() - 0.5) * 0.76;
      const y = 0.42 + cr() * 0.98, r = volcR(y, th) + 0.012;
      dm.position.set(Math.cos(th) * r, y, Math.sin(th) * r);
      nrm.set(Math.cos(th) * 0.44, 0.90, Math.sin(th) * 0.44).normalize();
      dm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
      const s = 0.13 + cr() * 0.11;
      dm.scale.set(s * (1.0 + cr() * 0.6), s * 0.42, s * (1.0 + cr() * 0.5));
      dm.updateMatrix(); patch.setMatrixAt(i, dm.matrix);
      cc.set(cr() > 0.45 ? '#4d7d43' : '#5d8a4a'); patch.setColorAt(i, cc);
    }
    patch.instanceMatrix.needsUpdate = true; patch.instanceColor.needsUpdate = true;
    shadowed(patch, false); volcanoGroup.add(patch);
  }
  { // 山脚礁石滩：朝西/西北岛缘过渡的碎岩（实例化，落地不悬空）
    const cr = mulberry32(215), N = 26, dm = new THREE.Object3D();
    const rock = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), gradientMap: GRAD4, flatShading: true }), N);
    const cc = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const th = i < 20 ? 2.15 + cr() * 2.15 : cr() * 6.28;
      const r = 2.12 + cr() * 0.98, s = 0.13 + cr() * 0.17;
      dm.position.set(Math.cos(th) * r, s * 0.26, Math.sin(th) * r);
      dm.rotation.set(cr() * 3, cr() * 6.28, cr() * 3);
      dm.scale.set(s * 1.3, s * 0.62, s); dm.updateMatrix(); rock.setMatrixAt(i, dm.matrix);
      cc.set(cr() > 0.5 ? '#6b6259' : '#7d7468'); rock.setColorAt(i, cc);
    }
    rock.instanceMatrix.needsUpdate = true; rock.instanceColor.needsUpdate = true;
    shadowed(rock); volcanoGroup.add(rock);
  }
  [[0.2, 0.19, '#5d554c'], [1.5, 0.14, '#6b6259'], [2.9, 0.2, '#524c44'], [4.3, 0.15, '#6b6259'], [5.5, 0.18, '#5d554c'], [0.9, 0.12, '#6b6259'], [3.7, 0.13, '#5d554c']].forEach(([a, r, c], ri) => { // 火山口沿多面体碎石
    const rockMat = new THREE.MeshToonMaterial({ map: texStone, color: new THREE.Color(c), gradientMap: GRAD4, flatShading: true });
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), rockMat);
    rock.position.set(Math.sin(a) * 0.74, 2.16 + (ri % 3) * 0.04, Math.cos(a) * 0.74);
    rock.rotation.set(ri * 1.3, ri * 2.1, ri * 0.7);
    rock.scale.set(1.25, 0.62, 0.9);
    shadowed(rock); volcanoGroup.add(rock);
  });
  for (let i = 0; i < 11; i++) {
    const sm = new THREE.SpriteMaterial({ map: texSmoke, transparent: true, opacity: 0.5, depthWrite: false });
    const sp = new THREE.Sprite(sm); sp.renderOrder = 9; volcanoGroup.add(sp);
    smokeSprites.push({ sp, phase: i / 11, ox: 0, oy: 2.35, oz: 0 });
  }
  eruptionMat = new THREE.SpriteMaterial({ map: texGlow, color: new THREE.Color('#ff8a3c'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); // 喷发光晕
  const eruptionGlow = new THREE.Sprite(eruptionMat); eruptionGlow.scale.set(2.6, 1.6, 1); eruptionGlow.position.set(0, 2.5, 0); eruptionGlow.renderOrder = 9; volcanoGroup.add(eruptionGlow);
  { // 山体裂隙：锯齿折线贴锥面（平时暗色岩缝，互动0烧成岩浆红发光）+ 两条岔裂
    const frng = mulberry32(29);
    const coneR = (y) => 2.05 - (y / 2.3) * 1.13;
    const mkFissure = (az0, yTop, yBot, tubR, drift) => {
      const pts = []; const n = 6;
      for (let i = 0; i <= n; i++) {
        const yy = yTop + (yBot - yTop) * (i / n);
        const az = az0 + drift * (i / n) + (frng() - 0.5) * 0.16;
        const rr2 = coneR(yy) - 0.015;
        pts.push(new THREE.Vector3(Math.sin(az) * rr2, yy, Math.cos(az) * rr2));
      }
      const fm2 = new THREE.MeshToonMaterial({ color: new THREE.Color('#3d3129'), emissive: new THREE.Color('#ff5a1e'), emissiveIntensity: 0, gradientMap: GRAD4 });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, tubR, 5), fm2);
      volcanoGroup.add(tube); fissureMats.push(fm2);
    };
    mkFissure(0.8, 2.0, 0.3, 0.05, 0.35);
    mkFissure(2.4, 1.95, 0.45, 0.045, -0.3);
    mkFissure(4.1, 2.0, 0.35, 0.05, 0.25);
    mkFissure(5.4, 1.9, 0.5, 0.04, -0.4);
    mkFissure(1.5, 1.5, 0.7, 0.028, 0.5); // 岔裂（细）
    mkFissure(3.3, 1.45, 0.75, 0.028, -0.5);
  }
  // 五彩滩层理崖（局部右前）
  const cliff = new THREE.Group(); cliff.position.set(-1.05, 0, 2.75); cliff.rotation.y = 0.55; volcanoGroup.add(cliff); // 五彩滩：斜崖剖面（岩层条带逐层后退成坡面，替圆盘叠罗汉）
  const strataCols = ['#d25230', '#c98a52', '#ddc491', '#8d7d6b', '#b5715a', '#d6c096'];
  box(cliff, 2.55, 1.95, 0.55, '#7d6f61', 0, 0.95, -0.62, { edge: true }); // 崖体背坡（条带后衬，不露空）
  strataCols.forEach((c, i) => {
    const mat = new THREE.MeshToonMaterial({ color: new THREE.Color(c), gradientMap: GRAD4 });
    const band = box(cliff, 2.65 - i * 0.07, 0.33, 0.42, c, (i % 2 ? 0.05 : -0.05), 0.17 + i * 0.31, 0.05 - i * 0.13, { mat, edge: true });
    band.rotation.x = 0.1; // 条带微倾，顺坡面
    strataList.push({ mat, base: new THREE.Color(c) });
  });
  box(cliff, 2.3, 0.22, 0.8, '#6b6259', 0, 2.02, -0.55); // 崖顶台面（碎石压顶，blob在上）
  // （崖脚灰石已删——挡岩层条带认不出；崖顶绿球改灌木簇）
  bushCluster(cliff, 0.4, 2.02, 0.1, 0.75, 63);
  bushCluster(cliff, -0.42, 2.02, -0.12, 0.65, 64);
  // （崖顶碎石已删——两颗z超出顶台悬在崖面外）
  // 滴水崖（局部左前）
  const drip = new THREE.Group(); drip.position.set(2.3, 0, 0.7); drip.rotation.y = 0.85; volcanoGroup.add(drip);
  box(drip, 1.55, 1.7, 0.85, '#6a6f72', 0, 0.85, 0, { edge: true });
  box(drip, 1.75, 0.16, 1.0, '#5d7a4a', 0, 1.78, 0);
  box(drip, 1.6, 0.14, 0.3, '#5d625f', 0, 1.68, 0.45, { cast: false }); // 崖沿出水唇
  bushCluster(drip, 0.48, 1.86, 0, 0.85, 61); // 崖顶灌木簇（替两个光滑绿球）
  bushCluster(drip, -0.52, 1.86, 0.08, 0.7, 62);
  makeCurtain(drip, 1.45, 1.78, 0, 1.72, 0.5, 0, 'drip', 0.85); // 帘面加宽至崖面近全宽，底边没入水洼
  const pool = new THREE.Mesh(new THREE.CircleGeometry(0.85, 20), BMat('#7fd4e0'));
  basicTintMats.push({ m: pool.material, base: new THREE.Color('#7fd4e0'), nightMin: 0.60, nightTint: NIGHT_WATER_TINT });
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.03, 0.95); drip.add(pool);
  { // 落水翻涌沫：落点 churn 沫环（涨缩）+ 12 片碎沫（涨大淡出循环+微升），update 里驱动
    const pfr = mulberry32(67);
    const churn = new THREE.Mesh(new THREE.CircleGeometry(0.52, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), transparent: true, opacity: 0.75, depthWrite: false }));
    churn.rotation.x = -Math.PI / 2; churn.position.set(0, 0.045, 0.92); churn.scale.set(1.3, 0.8, 1); churn.renderOrder = 3; drip.add(churn);
    dripFoam.push({ m: churn, phase: 0, churn: true });
    for (let i = 0; i < 12; i++) {
      const ang = pfr() * 6.28, rad = Math.pow(pfr(), 1.4) * 0.62;
      const fd = new THREE.Mesh(new THREE.CircleGeometry(0.09 + pfr() * 0.1, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), transparent: true, opacity: 0.9, depthWrite: false }));
      fd.rotation.x = -Math.PI / 2;
      fd.position.set(Math.cos(ang) * rad * 1.15, 0.055, 0.92 + Math.sin(ang) * rad * 0.75);
      fd.renderOrder = 4; drip.add(fd);
      dripFoam.push({ m: fd, phase: pfr(), baseY: 0.055 });
    }
  }
  blob(drip, 0.42, '#5d625f', -0.85, 0.35, 0.35, { sy: 0.7 });
  blob(drip, 0.36, '#6a6f72', 0.82, 0.3, 0.3, { sy: 0.7 });
  const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: texSmoke, transparent: true, opacity: 0.4, depthWrite: false }));
  mist.scale.set(1.7, 1.1, 1); mist.position.set(0, 0.35, 0.85); mist.renderOrder = 8; drip.add(mist);
  regFx(volcanoGroup, 0, '火山岛 · 五彩滩');
}
/* 银滩 + 棕榈 */
const texBark = makeTex(128, 256, (g, w, h) => { // 棕榈干环纹（平色画布）
  g.fillStyle = '#8a6a45'; g.fillRect(0, 0, w, h);
  const rr = mulberry32(83);
  for (let y = 0; y < h; y += 18) {
    g.fillStyle = 'rgba(90,64,38,0.55)'; g.fillRect(0, y, w, 5);
    g.fillStyle = 'rgba(180,145,100,0.5)'; g.fillRect(0, y + 5, w, 3);
  }
  for (let i = 0; i < 260; i++) { g.fillStyle = rr() > 0.5 ? 'rgba(110,82,52,0.5)' : 'rgba(165,130,92,0.5)'; g.fillRect(rr() * w, rr() * h, 3, 2); }
}, { repeat: [1, 3] });
const barkMat = new THREE.MeshToonMaterial({ map: texBark, gradientMap: GRAD4 });
function palm(parent, x, z, hgt, lean, phase) { // v16：弯干环纹 + 羽状复叶分层 + 椰子串；每棵姿态/高度/朝向各异
  const g = new THREE.Group(); g.position.set(x, GY, z); g.rotation.y = phase * 1.7 + lean * 0.8; parent.add(g);
  const leanX = Math.sin(lean) * hgt * 0.55, leanZ = Math.cos(phase * 2.3) * hgt * 0.16;
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(leanX * 0.20, hgt * 0.60, leanZ * 0.20), new THREE.Vector3(leanX, hgt, leanZ));
  const trunkM = new THREE.Mesh(palmTrunkGeo(curve, phase), NAT_BARK_MAT); shadowed(trunkM); g.add(trunkM);
  const top = new THREE.Group(); top.position.set(leanX, hgt, leanZ); g.add(top);
  const crown = new THREE.Mesh(palmCrownGeo(Math.round(phase * 100) + 11, 20 + (Math.round(phase * 10) % 5), 0.94 + (phase % 0.4), 0.92 + (phase % 0.25)), NAT_LEAF_MAT); // v20：21–24 片三层复叶（4 棵 22/24/21/24 片），真椰子 20–40 片
  shadowed(crown); top.add(crown);
  palmsSway.push({ top, phase });
  return g;
}
const beachGroup = new THREE.Group(); beachGroup.name = 'silverbeach'; world.add(beachGroup);
{
  const sandMat = new THREE.MeshToonMaterial({ map: texSand, gradientMap: GRAD4 });
  const skirt = cyl(beachGroup, 2.72, 2.8, 0.1, '#e7dcc2', -5.0, GY + 0.05, 6.0, { seg: 26, mat: sandMat });
  skirt.scale.set(1.18, 1, 0.76); skirt.rotation.y = 0.4;
  const sand = cyl(beachGroup, 2.5, 2.7, 0.22, '#f4ecd9', -5.0, GY + 0.11, 6.0, { seg: 26, mat: sandMat });
  sand.scale.set(1.15, 1, 0.72); sand.rotation.y = 0.4;
  palm(beachGroup, -7.45, 5.85, 2.4, 0.35, 0.2);
  palm(beachGroup, -5.6, 7.85, 2.1, -0.3, 1.4);
  palm(beachGroup, -3.5, 7.3, 2.5, 0.22, 2.6);
  palm(beachGroup, -6.6, 6.6, 1.9, -0.42, 3.9);
  [['#d96a4a', -6.3, 6.95], ['#2e8fa3', -4.45, 7.45], ['#e8b64c', -4.1, 6.5]].forEach(([c, x, z]) => {
    const pole = cyl(beachGroup, 0.035, 0.035, 1.05, '#8a6a45', x, GY + 0.65, z, { seg: 6 });
    pole.rotation.z = 0.14;
    const umMat = new THREE.MeshToonMaterial({ map: texCanopy, color: new THREE.Color(c), gradientMap: GRAD4 });
    const um = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.5, 10), umMat);
    um.position.set(x - 0.07, GY + 1.3, z); um.rotation.z = 0.14; shadowed(um); beachGroup.add(um);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), T('#f2e8cf'));
    fin.position.set(x - 0.14, GY + 1.58, z); beachGroup.add(fin);
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), T('#e35d7a'));
  ball.position.set(-4.6, GY + 0.4, 7.0); shadowed(ball); beachGroup.add(ball);
  box(beachGroup, 1.1, 0.06, 0.55, '#e35d7a', -5.8, GY + 0.25, 6.9, { ry: 0.4, cast: false }); // 沙滩巾
  cyl(beachGroup, 0.16, 0.12, 0.3, '#e8b64c', -4.4, GY + 0.35, 5.6, { seg: 10 }); // 沙桶
  // 沙滩填充：贝壳/海星散布、沙丘、草丛、木栈道、冲浪板（密度销项）
  // （贝壳/海星小点已删——画面太杂）
  [[-6.8, 6.0, 0.5], [-4.3, 7.15, 0.42], [-5.9, 5.35, 0.36]].forEach(([x, z, r]) => {
    blob(beachGroup, r, '#e7dcc2', x, GY + 0.2, z, { sy: 0.32, cast: false });
  });
  // （沙后小尖刺草丛已删——多余建模残渣，不留）
  for (let i = 0; i < 5; i++) { // 木栈道（沙滩→东侧）
    box(beachGroup, 0.52, 0.06, 0.95, i % 2 ? '#9a7a52' : '#8a6a45', -3.75 + i * 0.56, GY + 0.16, 6.35 - i * 0.12, { ry: 0.18, cast: false });
  }
  const board = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.95, 3, 10), T('#2e8fa3'));
  board.scale.set(1, 1, 0.28); board.position.set(-7.55, GY + 0.8, 6.3); board.rotation.z = 0.28; board.rotation.y = 0.5; shadowed(board); beachGroup.add(board);
  box(beachGroup, 0.1, 0.9, 0.06, '#f2e8cf', -7.52, GY + 0.8, 6.37, { ry: 0.5, cast: false });
  // 沙堡 + 躺椅（前缘空地）
  cyl(beachGroup, 0.34, 0.42, 0.34, '#e0cda4', -5.35, GY + 0.38, 6.45, { seg: 10 });
  cyl(beachGroup, 0.13, 0.16, 0.42, '#e0cda4', -5.62, GY + 0.42, 6.32, { seg: 8 });
  cyl(beachGroup, 0.13, 0.16, 0.42, '#e0cda4', -5.08, GY + 0.42, 6.58, { seg: 8 });
  cyl(beachGroup, 0.02, 0.02, 0.5, '#8a6a45', -5.35, GY + 0.78, 6.45, { seg: 6 });
  box(beachGroup, 0.26, 0.14, 0.03, '#d2533a', -5.21, GY + 0.95, 6.45, { cast: false });
  cyl(beachGroup, 0.14, 0.11, 0.26, '#d2533a', -4.9, GY + 0.34, 6.25, { seg: 10 }); // 第2沙桶
  const spade = box(beachGroup, 0.08, 0.04, 0.42, '#e8b64c', -5.07, GY + 0.26, 6.4, { ry: 0.7, cast: false });
  spade.rotation.x = 0.15;
  [[-4.85, 7.65, 0.3], [-6.05, 7.6, -0.15]].forEach(([x, z, ry]) => {
    const ch = new THREE.Group(); ch.position.set(x, GY + 0.22, z); ch.rotation.y = ry; beachGroup.add(ch);
    box(ch, 0.55, 0.07, 1.05, '#2e8fa3', 0, 0.08, 0.1, { cast: false });
    const back = box(ch, 0.55, 0.06, 0.55, '#e8b64c', 0, 0.28, -0.42, { cast: false }); back.rotation.x = -0.75;
  });
  // （脚印/散布草丛已删——减杂）
}
/* 红树林 */
const mangroveGroup = new THREE.Group(); mangroveGroup.name = 'mangrove'; mangroveGroup.position.set(-2.1, GY, 0.1); world.add(mangroveGroup);
{
  const mudMat = new THREE.MeshToonMaterial({ map: texMud, gradientMap: GRAD4 });
  box(mangroveGroup, 3.4, 0.14, 2.6, '#8d8474', 0, 0.07, 0, { mat: mudMat, cast: false }); // 泥滩收缩（避中轴/灯柱）
  const treeAt = (x, z, s, lean) => { // v16：拱形支柱根 + 泥面呼吸根桩 + 三层宽扁树冠（2 drawCalls）
    const g = new THREE.Group(); g.position.set(x, 0.12, z); g.scale.setScalar(s); mangroveGroup.add(g);
    const V = (x3, y3, z3) => new THREE.Vector3(x3, y3, z3), crng = mulberry32(97 + Math.round(x * 10));
    const bark = [], leaves = [];
    const tr0 = V(0, 0, 0), tr1 = V(lean * 0.18, 0.64, 0), tr2 = V(lean * 0.34, 1.36, 0);
    bark.push(tintGeo(segGeo(tr0, tr1, 0.10, 0.16, 7), NAT_BARK));
    bark.push(tintGeo(segGeo(tr1, tr2, 0.085, 0.10, 7), NAT_BARK));
    for (let i = 0; i < 7; i++) { // 拱形支柱根：自树干斜撑入泥滩，入泥段加深湿色
      const a = i * Math.PI * 2 / 7 + 0.35 + (crng() - 0.5) * 0.22;
      const dx = Math.cos(a), dz = Math.sin(a), reach = 0.54 + crng() * 0.20;
      const p0 = V(dx * 0.06, 0.76 + crng() * 0.26, dz * 0.06);
      const p1 = V(dx * reach * 0.55, 0.50 + crng() * 0.12, dz * reach * 0.55);
      const p2 = V(dx * reach, 0.01, dz * reach);
      bark.push(tintGeo(segGeo(p0, p1, 0.030, 0.046, 6), NAT_ROOT));
      bark.push(tintGeo(segGeo(p1, p2, 0.038, 0.056, 6), '#5a3828'));
      if (i % 2 === 0) { // 短钝呼吸根桩（低矮成簇，非尖刺残渣）
        const bx = dx * (reach + 0.12), bz = dz * (reach + 0.12);
        bark.push(tintGeo(segGeo(V(bx, 0.01, bz), V(bx + dx * 0.03, 0.13 + crng() * 0.05, bz + dz * 0.03), 0.024, 0.034, 5), '#6b4530'));
      }
    }
    for (let bi = 0; bi < 6; bi++) { // 冠下分叉枝伸进叶层
      const a = bi * Math.PI / 3 + crng() * 0.4, rr = 0.46 + crng() * 0.16;
      const tip = V(Math.cos(a) * rr, 1.62 + crng() * 0.18, Math.sin(a) * rr);
      bark.push(tintGeo(segGeo(tr2, tip, 0.018, 0.038, 5), NAT_BARK_D));
      leaves.push(lobeGeo(0.22 + crng() * 0.08, NAT_LEAF_M, tip.x, tip.y + 0.04, tip.z, 1.2, 0.62, 1, crng() * 3));
    }
    const rings = [
      { n: 10, rad: 0.62, yy: 1.58, size: 0.24, tone: NAT_LEAF_D },
      { n: 8, rad: 0.44, yy: 1.82, size: 0.23, tone: NAT_LEAF_M },
      { n: 5, rad: 0.22, yy: 2.02, size: 0.20, tone: NAT_LEAF_L },
    ];
    for (const ring of rings) for (let i = 0; i < ring.n; i++) {
      const a = i * Math.PI * 2 / ring.n + crng() * 0.4, rad = ring.rad * (0.80 + crng() * 0.30);
      leaves.push(lobeGeo(ring.size * (0.82 + crng() * 0.36), (i % 3 === 0 && ring.tone === NAT_LEAF_M) ? NAT_LEAF_H : ring.tone,
        Math.cos(a) * rad + lean * -0.18, ring.yy + (crng() - 0.5) * 0.12, Math.sin(a) * rad, 1.22, 0.62, 1, crng() * 3));
    }
    for (let i = 0; i < 7; i++) { // 冠缘碎叶
      const a = crng() * Math.PI * 2, rad = 0.72 + crng() * 0.12;
      leaves.push(lobeGeo(0.09 + crng() * 0.05, i % 2 ? NAT_LEAF_M : NAT_LEAF_L, Math.cos(a) * rad, 1.52 + crng() * 0.46, Math.sin(a) * rad, 1.1, 0.62, 1, crng() * 3));
    }
    const bm = new THREE.Mesh(mergeFlat(bark), NAT_BARK_MAT); shadowed(bm); g.add(bm);
    const lm = new THREE.Mesh(mergeFlat(leaves), NAT_LEAF_MAT); shadowed(lm); g.add(lm);
  };
  treeAt(-1.3, -0.9, 1.0, 0.12); treeAt(0.4, 0.7, 1.15, -0.1); treeAt(1.2, -0.8, 0.85, 0.2); treeAt(-0.2, 0.9, 0.8, -0.18);
  [[0.9, 1.5], [-1.1, 0.3], [1.3, -1.2]].forEach(([x, z], i) => { // 螃蟹放大可辨：宽身+双螯+步足+眼柄
    const cg = new THREE.Group(); cg.position.set(x, 0.22, z); cg.rotation.y = i * 2.1; mangroveGroup.add(cg); crabGroups.push(cg); // 时辰联动出没
    const bd = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), T('#d2533a')); bd.scale.set(1.3, 0.55, 1); cg.add(bd);
    const cl1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), T('#e8853a')); cl1.position.set(0.2, 0.04, 0.24); cg.add(cl1);
    const cl2 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), T('#e8853a')); cl2.position.set(-0.19, 0.04, 0.22); cg.add(cl2);
    [-1, 1].forEach((sgn) => {
      for (let k = 0; k < 3; k++) {
        const leg = box(cg, 0.22, 0.04, 0.05, '#b04a34', sgn * 0.3, -0.02, -0.08 + k * 0.11, { cast: false });
        leg.rotation.y = sgn * (0.5 + k * 0.25);
      }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), T('#2e2a28'));
      eye.position.set(sgn * 0.09, 0.13, 0.14); cg.add(eye);
    });
  });
  { // 弹涂鱼放大可辨：躯干+背鳍+尾鳍+双眼+胸鳍
    const sk = new THREE.Group(); sk.position.set(-0.55, 0.3, 0.95); sk.rotation.y = 0.7; mangroveGroup.add(sk);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.45, 4, 10), T('#7a9bb0'));
    body.rotation.z = Math.PI / 2; body.scale.set(1, 1, 0.75); sk.add(body);
    box(sk, 0.55, 0.18, 0.04, '#5d8ab0', -0.02, 0.16, 0, { cast: false });
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 8), T('#6d8ca8'));
    tail.scale.set(1, 1, 0.35); tail.rotation.z = Math.PI / 2; tail.position.set(-0.45, 0, 0); sk.add(tail);
    [-1, 1].forEach((sgn) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), T('#2e2a28'));
      eye.position.set(0.3, 0.14, sgn * 0.08); sk.add(eye);
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 6), T('#8aa8bc'));
      fin.position.set(0.22, -0.08, sgn * 0.16); fin.rotation.set(0.6 * sgn, 0, 0.8); sk.add(fin);
    });
  }
  { // 浅滩潮沟：不规则浅水洼 + 深色湿泥边，与支柱根入泥处衔接（金海湾特征）
    const poolGeos = [], rimGeos = [];
    [[0.30, -0.60, 0.86, 1.0, 0.4], [-1.05, 0.65, 0.52, 0.8, 1.9], [1.15, 0.55, 0.46, 0.72, 3.1]].forEach(([px, pz, r, sz, ph], pi) => {
      const mk = (rad, yy) => {
        const sh = new THREE.Shape();
        for (let i = 0; i <= 20; i++) {
          const a = i / 20 * Math.PI * 2, f = 1 + 0.18 * Math.sin(a * 3 + ph) + 0.10 * Math.sin(a * 5 - ph);
          const x = Math.cos(a) * rad * f, z = Math.sin(a) * rad * sz * f;
          if (i === 0) sh.moveTo(x, z); else sh.lineTo(x, z);
        }
        const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(px, yy, pz);
        return g;
      };
      rimGeos.push(mk(r * 1.16, 0.144));
      poolGeos.push(mk(r, 0.150 + pi * 0.001));
    });
    const rim = new THREE.Mesh(mergeFlat(rimGeos), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6b6152'), transparent: true, opacity: 0.72, depthWrite: false }));
    rim.renderOrder = 2; mangroveGroup.add(rim);
    const pool = new THREE.Mesh(mergeFlat(poolGeos), new THREE.MeshBasicMaterial({ color: new THREE.Color('#6fb6c4'), transparent: true, opacity: 0.78, depthWrite: false }));
    pool.renderOrder = 3; mangroveGroup.add(pool);
  }
}
/* 云朵（远）：v30 淡积云重做——平底扇贝横宽云，单朵宽:高 2.5–4:1、宽:深≈2:1；
   底排 5–7 横向瓣底切齐同一水平云底面（中央最大、两侧错落），顶部仅 1–2 个偏置小瓣，不叠柱；
   底部 15–25% 蓝灰影带、顶部亮白三渲二色阶；8 朵云底齐平高度带，慢漂移；天气横向放大绝不竖柱。 */
const clouds = [];
let cloudMat = null;
const CLOUD_NIGHT_TINT = new THREE.Color('#9ab4cc');
const CLOUD_VARIANTS = {
  sun:   { xz: 1.00, y: 1.00, dy:  0.0, color: '#ffffff', op: 0.78 },
  cloud: { xz: 1.22, y: 1.00, dy: -0.5, color: '#eef4f8', op: 0.82 },
  rain:  { xz: 1.28, y: 0.92, dy: -1.6, color: '#c2cfd9', op: 0.68 },
};
const CLOUD_SCALE_v33 = 0.76; // v33：云整体缩小 24%，宽:高/平底/高度带不变
function cumulusLobes(seed, W, H, D) {
  const rr = mulberry32(seed);
  const N = 5 + Math.floor(rr() * 3); // 5–7 底排横向瓣
  const out = [];
  const span = W * 0.70;
  for (let k = 0; k < N; k++) {
    const t = N > 1 ? (k / (N - 1) - 0.5) * 2 : 0;
    const cen = 1 - 0.40 * Math.abs(t) + (rr() - 0.5) * 0.10; // 中央最大、两侧递减错落
    const rx = W * 0.178 * cen * (0.92 + 0.16 * rr());
    const ry = H * 0.44 * cen * (0.90 + 0.18 * rr());
    const rz = D * 0.45 * cen * (0.92 + 0.16 * rr());
    out.push({ cx: t * span * 0.5, cy: ry * 0.76, cz: (rr() - 0.5) * D * 0.14, rx, ry, rz });
  }
  const topN = 1 + (rr() > 0.5 ? 1 : 0); // 顶部仅 1–2 偏置小瓣，不叠柱
  for (let k = 0; k < topN; k++) {
    const cx = (k ? 0.11 : -0.10) * W + (rr() - 0.5) * W * 0.05;
    const rx = W * (0.105 + 0.03 * rr()), ry = H * 0.20, rz = D * 0.30;
    out.push({ cx, cy: H - ry * 0.90, cz: (rr() - 0.5) * D * 0.10, rx, ry, rz });
  }
  return out;
}
function cumulusLobeMesh(L, H, mat) {
  const g = new THREE.IcosahedronGeometry(1, 1).toNonIndexed();
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const cTop = new THREE.Color('#ffffff'), cMid = new THREE.Color('#dcefff'), cSh = new THREE.Color('#4b8ed0');
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * L.rx + L.cx, y = p.getY(i) * L.ry + L.cy, z = p.getZ(i) * L.rz + L.cz;
    if (y < 0) y = 0; // 平底切齐同一水平云底面
    p.setXYZ(i, x, y, z);
  }
  for (let i = 0; i < p.count; i += 3) {
    const my = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const c = my < H * 0.24 ? cSh : (my < H * 0.62 ? cMid : cTop); // 蓝灰影带只占底部 24%
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
{
  cloudMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.12, vertexColors: true, gradientMap: GRAD4, transparent: true, depthWrite: true, opacity: 0.78 });
  cloudMat.userData.vividSkip = true;
  // 8 朵大小错落；px/py/pz 为竖屏云底，hx/hy/hz 为桌面云底，统一高度带 ~13
  const layouts = [
    { W: 17.0, H: 5.312, D: 8.5, rot: -0.245, px: 5.000, py: 15.728, pz: 20.000, hx: 5.000, hy: 15.159, hz: 20.000 },
    { W: 12.5, H: 3.571, D: 6.25, rot: -0.175, px: -2.000, py: 15.646, pz: 19.000, hx: -2.000, hy: 15.176, hz: 19.000 },
    { W: 14.5, H: 3.816, D: 7.25, rot: -0.105, px: -6.000, py: 15.158, pz: 8.000, hx: -6.000, hy: 15.611, hz: 8.000 },
    { W: 9.5, H: 2.969, D: 4.75, rot: -0.035, px: -10.000, py: 15.570, pz: -1.000, hx: -10.000, hy: 15.225, hz: -1.000 },
    { W: 15.5, H: 4.429, D: 7.75, rot: 0.035, px: 14.000, py: 15.167, pz: -2.000, hx: 14.000, hy: 15.525, hz: -2.000 },
    { W: 11.0, H: 2.895, D: 5.5, rot: 0.105, px: 5.000, py: 15.445, pz: -10.000, hx: 5.000, hy: 15.784, hz: -10.000 },
    { W: 13.0, H: 4.062, D: 6.5, rot: 0.175, px: -5.000, py: 15.816, pz: -9.000, hx: -5.000, hy: 15.689, hz: -9.000 },
    { W: 9.0, H: 2.571, D: 4.5, rot: 0.245, px: 17.000, py: 15.833, pz: 7.000, hx: 17.000, hy: 15.630, hz: 7.000 },
  ];
  for (let i = 0; i < layouts.length; i++) {
    const L = layouts[i], cg = new THREE.Group();
    const lobes = cumulusLobes(100 + i * 17, L.W, L.H, L.D);
    for (const lb of lobes) cg.add(cumulusLobeMesh(lb, L.H, cloudMat));
    cg.rotation.y = L.rot; cg.scale.set(1, 1, 1);
    const home = { x0: L.hx, baseY: L.hy, z: L.hz, scale: CLOUD_SCALE_v33 };
    const port = { x0: L.px, baseY: L.py, z: L.pz, scale: CLOUD_SCALE_v33 };
    cg.position.set(L.hx, L.hy, L.hz);
    cg.userData.baseScale = new THREE.Vector3(1, 1, 1); cg.userData.baseY = L.hy;
    world.add(cg);
    clouds.push({ g: cg, x0: L.hx, baseY: L.hy, phase: i * 2.2, drift: 0.24 + ((i * 7) % 9) * 0.03,
      driftAmp: 0.85 + (i % 3) * 0.25, home, portrait: port, W: L.W, D: L.D, curScale: CLOUD_SCALE_v33, shIsl: null, shSea: null });
  }
}
/* v32 云影：宽扁软影贴 + 岛面/海面双层按世界半径遮罩衔接；云影位置逐帧由云心沿真实天文太阳射线投射，
   随云漂移同步、随太阳方位偏转（晨偏西、午近云正下、昏偏东），强度随天气/昼夜，不压黑建筑与交互高亮。 */
const texCloudShadow = makeTex(256, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const rr = mulberry32(7331);
  for (let i = 0; i < 5; i++) {
    const cx = w * (0.17 + i * 0.165), cy = h * (0.5 + (rr() - 0.5) * 0.07);
    const r = h * (0.30 + 0.17 * (1 - Math.abs(i - 2) / 2.5));
    const grd = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.80)');
    grd.addColorStop(0.52, 'rgba(255,255,255,0.40)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  }
});
function cloudShadowMaterial(island) {
  return new THREE.ShaderMaterial({
    uniforms: { uTex: { value: texCloudShadow }, uColor: { value: new THREE.Vector3(0.035, 0.12, 0.18) },
      uOpacity: { value: 0 }, uMode: { value: island ? 0 : 1 } },
    vertexShader: 'varying vec2 vUv; varying vec2 vW; void main(){ vUv=uv; vec4 wp=modelMatrix*vec4(position,1.0); vW=wp.xz; gl_Position=projectionMatrix*viewMatrix*wp; }',
    fragmentShader: 'uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity; uniform float uMode; varying vec2 vUv; varying vec2 vW; void main(){ float a=texture2D(uTex,vUv).a*uOpacity; float r=length(vW); float m=uMode<0.5?(1.0-smoothstep(10.6,12.2,r)):(smoothstep(10.9,12.6,r)*(1.0-smoothstep(22.0,24.0,r))); a*=m; if(a<0.002) discard; gl_FragColor=vec4(uColor,a); }',
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
}
const cloudShadowMatIsl = cloudShadowMaterial(true), cloudShadowMatSea = cloudShadowMaterial(false);
const cloudShadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
for (let i = 0; i < clouds.length; i++) {
  const c = clouds[i];
  const si = new THREE.Mesh(cloudShadowGeo, cloudShadowMatIsl);
  si.position.set(c.g.position.x, GY + 0.025, c.g.position.z); si.renderOrder = 3; si.frustumCulled = false; world.add(si);
  const ss = new THREE.Mesh(cloudShadowGeo, cloudShadowMatSea);
  ss.position.set(c.g.position.x, -1.55, c.g.position.z); ss.renderOrder = 3; ss.frustumCulled = false; world.add(ss);
  c.shIsl = si; c.shSea = ss;
}
function updateCloudShadows() {
  const d = (useMoonNow() ? moonAstroPos(timeHour) : sunAstroPos(timeHour)).clone().normalize();
  const dy = Math.max(0.18, d.y);
  const sxOff = 12.5 * Math.tanh(-17.4 * d.x / dy / 12.5);
  const szOff = 9.0 * Math.tanh(-17.4 * d.z / dy / 9.0);
  const spread = 1 + Math.min(0.16, Math.hypot(sxOff, szOff) * 0.009);
  const cv = CLOUD_VARIANTS[weatherMode] || CLOUD_VARIANTS.sun;
  for (const c of clouds) {
    const px = c.g.position.x + sxOff, pz = c.g.position.z + szOff;
    const w = c.W * c.curScale * cv.xz * spread * 1.28, dd = c.D * c.curScale * cv.xz * spread * 1.36;
    for (const [m, yy] of [[c.shIsl, GY + 0.025], [c.shSea, -1.55]]) {
      m.position.set(px, yy, pz); m.scale.set(w, 1, dd); m.rotation.y = c.g.rotation.y;
    }
  }
  const elS = Math.sin((timeHour - 6) / 12 * Math.PI), sunVis = clamp((elS + 0.18) / 0.2, 0, 1);
  const wOp = weatherMode === 'cloud' ? 0.50 : (weatherMode === 'rain' ? 0.18 : 0.42);
  const moonOp = nightLamp * 0.025 * Math.max(0, d.y);
  cloudShadowMatIsl.uniforms.uOpacity.value = wOp * sunVis + moonOp;
  cloudShadowMatSea.uniforms.uOpacity.value = wOp * 0.88 * sunVis + moonOp * 0.6;
  const vis = cloudShadowMatIsl.uniforms.uOpacity.value > 0.004;
  for (const c of clouds) { c.shIsl.visible = vis; c.shSea.visible = vis; }
}
function applyCloudSkyLayout() {
  const portrait = camera.aspect < 0.75;
  const v = CLOUD_VARIANTS[weatherMode] || CLOUD_VARIANTS.sun;
  for (const c of clouds) {
    const a = (portrait && c.portrait) ? c.portrait : c.home;
    c.x0 = a.x0; c.baseY = a.baseY; c.curScale = a.scale;
    c.g.scale.set(a.scale * v.xz, a.scale * v.y, a.scale * v.xz);
    c.g.userData.baseScale.set(a.scale * v.xz, a.scale * v.y, a.scale * v.xz);
    c.g.userData.baseY = a.baseY;
    c.g.position.x = a.x0; c.g.position.z = a.z;
    c.g.position.y = a.baseY + v.dy + Math.sin(simT * 0.32 + c.phase) * 0.22;
  }
  updateCloudShadows();
}
/* ---------- 太阳 / 月亮 / 雨（时辰天气系统） ---------- */
/* v29 太阳真弧线：世界固定 R=150 远天穹，视直径恒定 1.15°。
   桌面主弧方位 179.1°→-100.1°（扫幅 93°），竖屏 -179°→-107°（扫幅 72°）；
   高度真升真落：晨昏贴云海低处、正午明显抬升，全天光向随日盘射线实时改变。
   两条轨迹均避开 v26 加厚下移后的云团与岛体，日盘/光晕擦云为 0。
   月亮与太阳共享 R=150 与恒定视直径校准，沿同一条净空弧线错时 12h 运行。 */
const SUN_TRACK_v29 = [
  [5, 15.7013, -111.4717, -99.1339],

  [5.25, 8.2453, -92.3492, -117.9137],

  [5.5, -7.1149, -63.3927, -135.7599],

  [5.75, -11.8056, -60.7114, -136.6556],

  [6, -14.3237, -61.0105, -136.2811],

  [6.25, -17.8992, -60.7862, -135.9583],

  [6.5, -21.4365, -61.0105, -135.3447],

  [6.75, -24.9538, -61.2346, -134.6389],

  [7, -28.4905, -61.0105, -134.0373],

  [7.25, -32.0781, -60.1498, -133.6151],

  [7.5, -35.7034, -58.9108, -133.2471],

  [7.75, -39.346, -57.5159, -132.83],

  [8, -42.9773, -56.191, -132.2706],

  [8.25, -46.587, -54.9752, -131.5575],

  [8.5, -50.1848, -53.7552, -130.7359],

  [8.75, -53.7673, -52.5311, -129.8058],

  [9, -57.3311, -51.303, -128.7678],

  [9.25, -60.9248, -50.071, -127.5972],

  [9.5, -64.5263, -48.8352, -126.2992],

  [9.75, -68.0285, -47.5957, -124.9271],

  [10, -71.3292, -46.3525, -123.5459],

  [10.25, -74.424, -45.0473, -122.1957],

  [10.5, -77.3628, -43.6993, -120.8527],

  [10.75, -80.1284, -42.4258, -119.4969],

  [11, -82.7036, -41.3456, -118.1129],

  [11.25, -85.0497, -40.4207, -116.7592],

  [11.5, -87.1936, -39.6125, -115.4475],

  [11.75, -89.2132, -39.0401, -114.0915],

  [12, -91.1815, -38.8229, -112.5998],

  [12.25, -93.0044, -39.0401, -111.0227],

  [12.5, -94.6769, -39.6125, -109.3944],

  [12.75, -96.393, -40.4207, -107.5851],

  [13, -98.3368, -41.3456, -105.4533],

  [13.25, -100.5912, -42.4258, -102.8662],

  [13.5, -103.0029, -43.6993, -99.9039],

  [13.75, -105.4076, -45.0473, -96.747],

  [14, -107.6657, -46.3525, -93.5924],

  [14.25, -109.7625, -47.5957, -90.4812],

  [14.5, -111.7618, -48.8352, -87.3179],

  [14.75, -113.6623, -50.071, -84.1057],

  [15, -115.4627, -51.303, -80.8478],

  [15.25, -117.2113, -52.4736, -77.5115],

  [15.5, -118.8887, -53.6024, -74.1097],

  [15.75, -120.3962, -54.8039, -70.7199],

  [16, -121.64, -56.191, -67.4261],

  [16.25, -122.594, -57.8935, -64.18],

  [16.5, -123.3065, -59.8124, -60.9753],

  [16.75, -123.818, -61.7197, -57.9636],

  [17, -124.193, -63.3927, -55.2943],

  [17.25, -124.4779, -64.632, -53.1786],

  [17.5, -124.679, -65.6086, -51.4845],

  [17.75, -124.79, -66.655, -49.8454],

  [18, -124.7739, -68.0986, -47.8962],

  [18.25, -125.2311, -67.9527, -46.8999],

  [18.5, -124.0454, -72.7214, -42.7122],

  [18.75, -114.6905, -92.3492, -28.5956],

  [19, -102.2843, -107.901, -19.8821],

  [19.25, -96.1164, -114.2732, -14.2575],

  [19.5, -91.8433, -118.2016, -9.6531],
]; // [hour, x, y, z]，桌面宽屏 R=150 天穹坐标
const SUN_TRACK_v29_PORTRAIT = [
  [5.5, -63.618, -28.717, -132.771],
  [6, -67.229, -28.089, -131.116],
  [7, -73.064, -26.583, -128.277],
  [8, -78.488, -23.905, -125.572],
  [9, -83.595, -22.145, -122.562],
  [10, -89.221, -17.249, -119.34],
  [11, -94.42, -13.291, -115.794],
  [12, -97.8, -11.283, -113.171],
  [13, -100.903, -13.25, -110.195],
  [14, -105.199, -17.145, -105.543],
  [15, -109.242, -21.969, -100.417],
  [16, -112.816, -25.702, -95.456],
  [17, -115.569, -32.43, -89.956],
  [18, -118.112, -41.97, -82.389],
  [18.5, -117.521, -49.89, -78.739],
]; // v33：手机默认取景放大后重解 R=150 净空弧，05:30–18:30 全天入框、正午岛正上方 // [hour, x, y, z]，竖屏窄横向 FOV 的 R=150 净空日弧
const SUN_SKY_R = 150;                       // 远景天穹半径（日/月统一，与相机缩放无关）
const SUN_ANGULAR_DIAMETER = 1.15;            // 太阳视直径°（全天恒定）
const SUN_GLOW_DIAMETER = 4.3;                // 太阳光晕基准视直径°（近地平线略增）
const MOON_ANGULAR_DIAMETER = 1.15;           // 月亮视直径°（与太阳同法校准，恒定不随缩放漂）
const MOON_GLOW_DIAMETER = 3.6;               // 月晕基准视直径°（比日晕收敛）
const _sunSkyPos = V3(0, 0, 0), _moonSkyPos = V3(0, 0, 0);
function skyPosAt(T, hour, out) {
  let a = T[0], b = T[T.length - 1];
  if (hour <= a[0]) b = a;
  else if (hour >= b[0]) a = b;
  else { let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][0] <= hour) lo = m; else hi = m; } a = T[lo]; b = T[hi]; }
  const k = b === a ? 0 : (hour - a[0]) / (b[0] - a[0]);
  return out.set(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k).normalize().multiplyScalar(SUN_SKY_R);
}
function sunSkyPos(hour) {
  return skyPosAt(camera.aspect < 0.75 ? SUN_TRACK_v29_PORTRAIT : SUN_TRACK_v29, hour, _sunSkyPos);
}
/* v33 月亮专用夜弧：R=150 远天穹，默认视角上中偏右稳定可见，整夜不贴边、不被云裁切；
   桌面/竖屏各一条，夜时 18:30→次日 05:30 连续缓移，白天不可见时端点钳制。 */
const MOON_TRACK_v33 = [
  [18.5, -43.083, -40.718, -137.789], [21, -58.167, -39.711, -132.437],
  [24, -74.911, -37.376, -124.464],   [27, -67.478, -39.455, -128.024],
  [29.5, -49.184, -41.792, -135.404],
];
const MOON_TRACK_v33_PORTRAIT = [
  [18.5, -75.284, -30.920, -126.001], [21, -81.992, -25.151, -123.064],
  [24, -88.453, -17.226, -119.914],   [27, -85.182, -22.217, -121.452],
  [29.5, -77.773, -31.108, -124.433],
];
function moonSkyPos(hour) {
  const h = hour < 18.5 ? hour + 24 : hour;
  return skyPosAt(camera.aspect < 0.75 ? MOON_TRACK_v33_PORTRAIT : MOON_TRACK_v33, h, _moonSkyPos);
}
/* v32 真实天文射线：北海 21.5°N、太阳赤纬 +18°（夏至前后），正午高度角 86.5°、方位 180° 略偏南，
   约 05:30 东偏北升、18:30 西偏北落，方位全天 E→S→W 连续扫。R=150 与视觉日盘一致，光照/云影严格取此射线。 */
const BEIHAI_LAT = 21.5 * Math.PI / 180, SUN_DECL = 18 * Math.PI / 180;
const _sunAstroPos = V3(0, 0, 0), _moonAstroPos = V3(0, 0, 0);
function astroDirAt(hour, decl, out) {
  const H = (hour - 12) * Math.PI / 12; // 时角：上午负、正午 0、下午正
  const sinAlt = Math.sin(BEIHAI_LAT) * Math.sin(decl) + Math.cos(BEIHAI_LAT) * Math.cos(decl) * Math.cos(H);
  const alt = Math.asin(clamp(sinAlt, -1, 1));
  const sinA = -Math.cos(decl) * Math.sin(H);
  const cosA = Math.sin(decl) * Math.cos(BEIHAI_LAT) - Math.cos(decl) * Math.sin(BEIHAI_LAT) * Math.cos(H);
  const A = Math.atan2(sinA, cosA); // 自北顺时针：东 90°、南 180°、西 270°
  return out.set(Math.cos(alt) * Math.sin(A), Math.sin(alt), -Math.cos(alt) * Math.cos(A)).multiplyScalar(SUN_SKY_R);
}
function sunAstroPos(hour) { return astroDirAt(hour, SUN_DECL, _sunAstroPos); }
function moonAstroPos(hour) { return astroDirAt((hour + 12) % 24, SUN_DECL, _moonAstroPos); }
const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd76a'), transparent: true, fog: false }));
sunMesh.visible = false; world.add(sunMesh);
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: new THREE.Color('#ffdf8a'), transparent: true, opacity: 0, depthWrite: false, fog: false }));
sunGlow.scale.set(11, 11, 1); world.add(sunGlow);
const moonMesh = new THREE.Mesh(new THREE.SphereGeometry(1.15, 18, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8eef8'), transparent: true, opacity: 0, fog: false }));
moonMesh.visible = false; world.add(moonMesh);
const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: texGlow, color: new THREE.Color('#cfe0ff'), transparent: true, opacity: 0, depthWrite: false, fog: false }));
moonGlow.scale.set(6, 6, 1); world.add(moonGlow);
const RAIN_N = 240;
const rainGeo = new THREE.BufferGeometry();
{ const rp = new Float32Array(RAIN_N * 6); const rr9 = mulberry32(97);
  for (let i = 0; i < RAIN_N; i++) { const x = (rr9() - 0.5) * 34, y = rr9() * 18, z = (rr9() - 0.5) * 34; rp.set([x, y, z, x + 0.12, y + 0.8, z], i * 6); }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3)); }
const rainGroup = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: new THREE.Color('#bcd8e8'), transparent: true, opacity: 0.5 }));
rainGroup.visible = false; rainGroup.frustumCulled = false; world.add(rainGroup);
// 灯笼真光源（点光暖光池，解决"光源周围没影子没亮度"：发光贴图本身不照亮周围）
const pearlLight = new THREE.PointLight(0xffca7a, 0, 10, 1.8); pearlLight.position.set(0, GY + 1.9, 6.6); world.add(pearlLight); // 离珠体远些防烧白
const arcadeLight = new THREE.PointLight(0xffc98a, 0, 12, 1.8); arcadeLight.position.set(4.9, GY + 2.7, 8.9); world.add(arcadeLight); // 从墙前0.2m退到1.3m外（原近距离烧出白斑）
const stallLight = new THREE.PointLight(0xffc98a, 0, 10, 1.8); stallLight.position.set(6.8, GY + 2.7, 1.6); world.add(stallLight);
// 接触影盘（树/柱/摊/台基底部的柔和暗影，任何时刻都压地，防悬浮感）
const contactMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#16241e'), transparent: true, opacity: 0.22, depthWrite: false });
function contactDisc(x, z, r, y) {
  const d = new THREE.Mesh(new THREE.CircleGeometry(r, 20), contactMat);
  d.rotation.x = -Math.PI / 2; d.position.set(x, y === undefined ? GY + 0.03 : y, z); d.renderOrder = 1; world.add(d);
}
contactDisc(-1.7, 4.6, 1.15); contactDisc(1.7, 4.6, 1.05); contactDisc(-2.0, 2.0, 1.0); contactDisc(2.0, 2.0, 1.2);
contactDisc(-0.8, 3.6, 0.55); contactDisc(0.8, 3.6, 0.55); contactDisc(-0.8, 2.2, 0.55); contactDisc(0.8, 2.2, 0.55);
contactDisc(7.15, 3.2, 1.25); contactDisc(7.15, 1.6, 1.25); contactDisc(7.15, 0.0, 1.25);
contactDisc(-6.7, -2.6, 1.7); contactDisc(0, 5.95, 1.85); contactDisc(7.0, 4.9, 1.1);
/* ---------- 人文侧（右） ---------- */
/* 骑楼老街 */
const arcadeRow = new THREE.Group(); arcadeRow.name = 'arcade'; world.add(arcadeRow);
/* 北海老街骑楼材质（珠海路实景口径：赭黄/米灰/青灰墙面、灰砖底层、灰塑同色浮雕、满洲窗彩玻、瓦顶） */
const texBrick = makeTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8f8f84'; g.fillRect(0, 0, w, h);
  const rr = mulberry32(19);
  const bh = 24, bw = 62;
  for (let row = 0; row < h / bh; row++) {
    for (let cx = -1; cx < w / bw + 1; cx++) {
      const off = (row % 2) * bw / 2;
      g.fillStyle = ['#96988c', '#87897e', '#9d9d91', '#82847a'][Math.floor(rr() * 4)];
      g.fillRect(cx * bw + off + 2, row * bh + 2, bw - 4, bh - 4);
    }
  }
  g.fillStyle = 'rgba(70,72,64,0.25)';
  for (let i = 0; i < 14; i++) g.fillRect(rr() * w, 0, 3 + rr() * 5, 40 + rr() * 120);
}, { repeat: [2, 1] });
const texWallPlaster = makeTex(256, 256, (g, w, h) => { // 干净平纹石膏（去原污渍斑+返潮渐变，墙面只留极淡竖纹）
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  const rr = mulberry32(23);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(170,155,130,${0.03 + rr() * 0.03})`; g.fillRect(rr() * w, 0, 1.5 + rr() * 3, h); }
  for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(160,145,120,${0.04 + rr() * 0.04})`; g.fillRect(rr() * w, rr() * h, 2, 2); }
}, { repeat: [1, 1] });
const texFriezeGrey = makeTex(512, 96, (g, w, h) => { // 灰塑同色浮雕：深影打底+浅面盖印
  g.fillStyle = '#969e97'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#868f88'; g.fillRect(0, 0, w, 7); g.fillRect(0, h - 7, w, 7);
  const motif = (cx, cy, dark, light) => {
    g.strokeStyle = dark; g.fillStyle = dark; g.lineWidth = 5;
    g.beginPath(); g.arc(cx - 14, cy + 2, 17, Math.PI * 0.9, Math.PI * 1.95); g.stroke();
    g.beginPath(); g.arc(cx + 14, cy + 2, 17, Math.PI * 1.05, Math.PI * 0.1, true); g.stroke();
    g.beginPath(); g.arc(cx, cy + 4, 7, 0, 7); g.fill();
    g.beginPath(); g.arc(cx, cy - 4, 13, Math.PI * 0.15, Math.PI * 1.5); g.stroke();
    g.strokeStyle = light; g.fillStyle = light;
    g.beginPath(); g.arc(cx - 16, cy, 17, Math.PI * 0.9, Math.PI * 1.95); g.stroke();
    g.beginPath(); g.arc(cx + 12, cy, 17, Math.PI * 1.05, Math.PI * 0.1, true); g.stroke();
    g.beginPath(); g.arc(cx - 2, cy + 2, 7, 0, 7); g.fill();
    g.beginPath(); g.arc(cx - 2, cy - 6, 13, Math.PI * 0.15, Math.PI * 1.5); g.stroke();
  };
  for (let i = 0; i < 7; i++) motif(40 + i * (w - 80) / 6, h / 2, '#7e877f', '#b2bab0');
}, { repeat: [1, 1] });
const texManWindow = makeTex(128, 176, (g, w, h) => { // 满洲窗：深木框 + 彩玻格（ muted 绿/琥珀/玫瑰/蓝）
  g.fillStyle = '#453322'; g.fillRect(0, 0, w, h);
  const cols = 3, rows = 5, colsArr = ['#7fa88f', '#d9b36a', '#c08a72', '#87a9ba', '#a8b98a', '#b5c4a4'];
  const rr = mulberry32(59);
  const pw = w / cols, ph = h / rows;
  for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
    g.fillStyle = colsArr[Math.floor(rr() * colsArr.length)];
    g.fillRect(cx * pw + 5, cy * ph + 5, pw - 10, ph - 10);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(cx * pw + 5, cy * ph + 5, pw - 10, 6);
  }
  g.strokeStyle = '#33261a'; g.lineWidth = 5;
  for (let cx = 0; cx <= cols; cx++) { g.beginPath(); g.moveTo(cx * pw, 0); g.lineTo(cx * pw, h); g.stroke(); }
  for (let cy = 0; cy <= rows; cy++) { g.beginPath(); g.moveTo(0, cy * ph); g.lineTo(w, cy * ph); g.stroke(); }
});
const texShopfront = makeTex(256, 128, (g, w, h) => {
  g.fillStyle = '#3d2c1c'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d9a75a'; g.fillRect(26, 30, 58, 62); g.fillRect(172, 30, 58, 62);
  g.fillStyle = '#6d4a2f'; g.fillRect(100, 16, 56, h - 16);
  g.strokeStyle = '#2c1f12'; g.lineWidth = 4;
  [26, 55, 84].forEach((x) => { g.strokeRect(x, 30, 29, 62); });
  [172, 201, 230].forEach((x) => { g.strokeRect(x, 30, 29, 62); });
  g.strokeRect(100, 16, 56, h - 16);
  g.fillStyle = 'rgba(255,220,150,0.5)'; g.fillRect(26, 30, 58, 20); g.fillRect(172, 30, 58, 20);
});
/*__ROOF_TEX__*/
const brickMat = new THREE.MeshToonMaterial({ map: texBrick, gradientMap: GRAD4 });
const friezeMat = new THREE.MeshToonMaterial({ map: texFriezeGrey, gradientMap: GRAD4 });
const manWinMat = new THREE.MeshToonMaterial({ map: texManWindow, gradientMap: GRAD4, emissive: new THREE.Color('#ffb45e'), emissiveMap: texManWindow, emissiveIntensity: 0 }); // 满洲窗：互动1时彩玻透光发亮（框体同色相乘不亮）
const shopMat = new THREE.MeshToonMaterial({ map: texShopfront, gradientMap: GRAD4, emissive: new THREE.Color('#ff9a3c'), emissiveMap: texShopfront, emissiveIntensity: 0 }); // 店面暖窗同步点亮
function arcadeBuilding(parent, x, z, ry, signText, wallColor, roofColor, roofKey) {
  const g = new THREE.Group(); g.position.set(x, GY, z); g.rotation.y = ry; parent.add(g);
  const W = 1.75, D = 1.65, groundH = 1.45, upperH = 2.0, topY = groundH + upperH;
  const bodyZ = -0.22, bodyD = D - 0.45, bodyFront = bodyZ + bodyD / 2; // 0.38
  const frontZ = 0.02 + (D - 0.02) / 2; // 上层临街立面 0.835（骑楼上楼层出挑至柱廊前沿）
  const colZ = D / 2 - 0.05; // 0.775
  const wallMat = new THREE.MeshToonMaterial({ map: texWallPlaster, color: new THREE.Color(wallColor), gradientMap: GRAD4 });
  const trimMat = new THREE.MeshToonMaterial({ color: new THREE.Color(wallColor).multiplyScalar(0.86), gradientMap: GRAD4 });
  const roofMat = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color(roofColor), gradientMap: GRAD4 });
  /* 1. 墙面分层：石基座 + 灰砖底层 + 腰线 + 出挑上层 + 檐口 */
  box(g, W + 0.10, 0.20, bodyD + 0.10, ARCH_STONE_D, 0, 0.10, bodyZ, { edge: true });
  box(g, W + 0.14, 0.055, bodyD + 0.14, ARCH_STONE_L, 0, 0.225, bodyZ);
  box(g, W, groundH - 0.22, bodyD, '#8f8f84', 0, 0.23 + (groundH - 0.22) / 2, bodyZ, { mat: brickMat, edge: true });
  box(g, W + 0.08, 0.07, bodyD + 0.08, '#b8b2a0', 0, groundH - 0.035, bodyZ); // 底层压顶石带
  box(g, W, upperH, D - 0.02, wallColor, 0, groundH + upperH / 2, 0.02, { mat: wallMat, edge: true });
  box(g, W + 0.10, 0.075, D + 0.03, trimMat, 0, groundH + 0.055, 0.02); // 二层勒脚线
  box(g, W + 0.07, 0.065, 0.09, trimMat, 0, groundH + 0.80, frontZ + 0.025); // 窗台腰线
  box(g, W + 0.18, 0.10, D + 0.12, trimMat, 0, topY - 0.04, 0.02, { edge: true }); // 檐口出挑
  const corniceDent = [];
  for (let dx = -W / 2; dx <= W / 2 + 0.001; dx += 0.14) corniceDent.push({ x: dx, y: topY - 0.115, z: frontZ + 0.06, w: 0.06, h: 0.07, d: 0.07 });
  instParts(g, corniceDent, T(ARCH_STONE_L), false);
  [-1, 1].forEach((sg) => { // 角壁柱（石灰岩色调，与灰塑线脚协调）
    box(g, 0.10, upperH - 0.14, 0.10, '#c7bda4', sg * (W / 2 - 0.045), groundH + upperH / 2, frontZ + 0.045);
    box(g, 0.14, 0.10, 0.14, '#a89f8c', sg * (W / 2 - 0.045), groundH + 0.12, frontZ + 0.055);
    box(g, 0.06, groundH - 0.24, 0.44, '#888b80', sg * (W / 2 - 0.04), groundH / 2 + 0.12, 0.60); // 廊内侧墙暗面
  });
  /* 2. 廊后店面：凹进框套 + 木门扇立体框 + 门槛（保留 shopMat 发光联动） */
  const shop = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.3, groundH - 0.28), shopMat);
  shop.position.set(0, groundH / 2 - 0.05, bodyFront + 0.012); g.add(shop);
  box(g, W - 0.24, 0.08, 0.16, '#8f8f84', 0, 0.06, bodyFront + 0.07); // 石门槛
  box(g, 0.07, groundH - 0.24, 0.11, ARCH_WOOD, -W / 2 + 0.13, groundH / 2 - 0.04, bodyFront + 0.05);
  box(g, 0.07, groundH - 0.24, 0.11, ARCH_WOOD, W / 2 - 0.13, groundH / 2 - 0.04, bodyFront + 0.05);
  box(g, W - 0.20, 0.08, 0.11, ARCH_WOOD, 0, groundH - 0.15, bodyFront + 0.05); // 门楣
  box(g, 0.56, 0.055, 0.05, ARCH_WOOD_D, 0, groundH / 2 - 0.04, bodyFront + 0.035); // 双扇门中缝
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), T(ARCH_GOLD));
  knob.position.set(-0.06, groundH / 2 - 0.04, bodyFront + 0.07); g.add(knob);
  /* 3. 骑楼柱廊：柱础/柱身/柱头 + 拱券 + 拱心石 + 梁枋 + 廊顶明暗层次 */
  [-W / 2 + 0.18, 0, W / 2 - 0.18].forEach((cx) => {
    box(g, 0.25, 0.08, 0.25, ARCH_STONE_D, cx, 0.04, colZ);
    cyl(g, 0.115, 0.135, 0.14, ARCH_STONE, cx, 0.15, colZ, { seg: 8 });
    cyl(g, 0.072, 0.084, groundH - 0.36, '#e8dcc0', cx, groundH / 2 + 0.03, colZ, { seg: 10 });
    cyl(g, 0.095, 0.072, 0.07, '#efe4cc', cx, groundH - 0.24, colZ, { seg: 8 }); // 柱颈环
    box(g, 0.23, 0.10, 0.23, '#d9c9a8', cx, groundH - 0.16, colZ); // 柱头
    box(g, 0.29, 0.05, 0.25, ARCH_STONE_L, cx, groundH - 0.09, colZ); // 柱头冠板
  });
  [-0.3475, 0.3475].forEach((ax) => {
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.048, 6, 14, Math.PI), T('#d9c9a8'));
    arch.position.set(ax, groundH - 0.34, colZ); shadowed(arch); g.add(arch);
    box(g, 0.085, 0.11, 0.10, ARCH_STONE_L, ax, groundH - 0.34 + 0.275, colZ); // 拱心石
  });
  box(g, W + 0.14, 0.14, 0.16, '#9a8a6d', 0, groundH - 0.055, colZ, { edge: true }); // 梁枋
  box(g, W + 0.18, 0.05, 0.19, '#c7b695', 0, groundH + 0.03, colZ);
  box(g, W + 0.02, 0.045, 0.50, '#6e6049', 0, groundH - 0.02, 0.60); // 廊顶暗色天花（明暗层次）
  const ceilBeams = [];
  for (let bx = -W / 2 + 0.12; bx <= W / 2 - 0.1; bx += 0.30) ceilBeams.push({ x: bx, y: groundH - 0.055, z: 0.60, w: 0.05, h: 0.06, d: 0.48 });
  instParts(g, ceilBeams, T(ARCH_WOOD_D), false);
  box(g, W + 0.05, 0.07, 0.24, '#c9b995', 0, 0.035, frontZ + 0.12); // 门前踏步
  /* 4. 灰塑浮雕带：上下压线 + 齿饰 */
  box(g, W, 0.40, 0.07, '#969e97', 0, groundH + 0.42, frontZ + 0.075, { mat: friezeMat, cast: false });
  box(g, W + 0.10, 0.055, 0.12, ARCH_STONE_L, 0, groundH + 0.205, frontZ + 0.075);
  box(g, W + 0.12, 0.06, 0.13, ARCH_STONE_L, 0, groundH + 0.635, frontZ + 0.075);
  const friezeDent = [];
  for (let dx = -W / 2 + 0.06; dx <= W / 2 - 0.05; dx += 0.13) friezeDent.push({ x: dx, y: groundH + 0.175, z: frontZ + 0.11, w: 0.055, h: 0.045, d: 0.05 });
  instParts(g, friezeDent, T(ARCH_STONE_D), false);
  /* 5. 满洲窗：真实外框+进深+竖横棂+窗台牛腿+百叶（保留 manWinMat 彩玻与互动点亮） */
  const mull = [], hoods = [], shutter = [];
  [-0.52, 0, 0.52].forEach((cx) => {
    const wy = groundH + 1.28;
    box(g, 0.465, 0.725, 0.055, '#3a2c1e', cx, wy, frontZ + 0.005, { cast: false }); // 深凹窗洞底
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.66), manWinMat);
    win.position.set(cx, wy, frontZ + 0.038); g.add(win);
    hoods.push({ x: cx, y: wy + 0.36, z: frontZ + 0.065, w: 0.53, h: 0.065, d: 0.13 });
    hoods.push({ x: cx, y: wy - 0.365, z: frontZ + 0.065, w: 0.55, h: 0.065, d: 0.15 });
    hoods.push({ x: cx - 0.21, y: wy - 0.42, z: frontZ + 0.06, w: 0.055, h: 0.08, d: 0.10 });
    hoods.push({ x: cx + 0.21, y: wy - 0.42, z: frontZ + 0.06, w: 0.055, h: 0.08, d: 0.10 });
    for (let k = -1; k <= 1; k += 2) mull.push({ x: cx + k * 0.225, y: wy, z: frontZ + 0.07, w: 0.045, h: 0.75, d: 0.09 });
    mull.push({ x: cx, y: wy + 0.355, z: frontZ + 0.07, w: 0.49, h: 0.045, d: 0.09 });
    for (let r = -1; r <= 1; r++) mull.push({ x: cx, y: wy + r * 0.165, z: frontZ + 0.062, w: 0.42, h: 0.025, d: 0.035 });
    mull.push({ x: cx - 0.068, y: wy, z: frontZ + 0.062, w: 0.023, h: 0.68, d: 0.035 });
    mull.push({ x: cx + 0.068, y: wy, z: frontZ + 0.062, w: 0.023, h: 0.68, d: 0.035 });
    if (cx !== 0) for (let s = 0; s < 5; s++) shutter.push({ x: cx + (cx < 0 ? -0.275 : 0.275), y: wy - 0.26 + s * 0.13, z: frontZ + 0.045, w: 0.09, h: 0.085, d: 0.028, rx: -0.28 }); // 百叶窗扇
  });
  instParts(g, mull, T(ARCH_WOOD_D), false);
  instParts(g, hoods, T('#b6aa8f'), false);
  instParts(g, shutter, T('#7fa08a'), false);
  [-0.45, 0.45].forEach((cx) => { // 背面满洲窗 + 框
    const bw = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.66), manWinMat);
    bw.position.set(cx, groundH + 1.28, -0.795 - 0.012); bw.rotation.y = Math.PI; g.add(bw);
    box(g, 0.48, 0.74, 0.05, ARCH_WOOD_D, cx, groundH + 1.28, -0.795 - 0.028, { cast: false });
  });
  box(g, W + 0.06, 0.08, 0.06, '#8a7a5f', 0, groundH + 0.82, -0.84, { cast: false }); // 背腰线
  cyl(g, 0.045, 0.045, topY - 0.25, '#6d6d63', W / 2 - 0.14, (topY - 0.25) / 2 + 0.05, -0.88, { seg: 7 }); // 雨水管
  instParts(g, [0.8, 2.1, 3.0].map((yy) => ({ x: W / 2 - 0.14, y: yy, z: -0.855, w: 0.12, h: 0.045, d: 0.09 })), T(ARCH_STONE_D), false);
  /* 6. 竖招牌：厚木牌 + 金边 + 上下饰头 + 铁支架（文字纹理原样保留） */
  const sx = W / 2 - 0.28, sz = frontZ + 0.11;
  box(g, 0.42, 1.92, 0.10, '#4a3421', sx, groundH + 1.05, sz, { edge: true });
  const signMat = new THREE.MeshToonMaterial({ map: textSignTex(signText, 'v'), gradientMap: GRAD4 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.85), signMat);
  sign.position.set(sx, groundH + 1.05, sz + 0.056); g.add(sign);
  instParts(g, [
    { x: sx - 0.19, y: groundH + 1.05, z: sz + 0.055, w: 0.025, h: 1.9, d: 0.025 },
    { x: sx + 0.19, y: groundH + 1.05, z: sz + 0.055, w: 0.025, h: 1.9, d: 0.025 },
    { x: sx, y: groundH + 1.99, z: sz + 0.055, w: 0.40, h: 0.025, d: 0.025 },
    { x: sx, y: groundH + 0.11, z: sz + 0.055, w: 0.40, h: 0.025, d: 0.025 },
    { x: sx - 0.05, y: groundH + 1.98, z: sz - 0.03, w: 0.04, h: 0.05, d: 0.16 },
    { x: sx + 0.05, y: groundH + 0.12, z: sz - 0.03, w: 0.04, h: 0.05, d: 0.16 },
  ], T(ARCH_GOLD), false);
  /* 7. 屋顶：临街女儿墙三式 + 真双坡瓦顶（瓦垄/屋脊/檐口/椽尾/山墙） */
  box(g, W + 0.14, 0.52, 0.15, wallColor, 0, topY + 0.24, frontZ + 0.03, { mat: wallMat });
  box(g, W + 0.26, 0.09, 0.24, '#6a5a48', 0, topY + 0.53, frontZ + 0.03);
  if (signText === '商行') { // 三角山花 + 宝珠 + 灰塑圆章
    const tri = new THREE.Shape(); tri.moveTo(-0.48, 0); tri.lineTo(0.48, 0); tri.lineTo(0, 0.4); tri.closePath();
    const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.14, bevelEnabled: false }), wallMat);
    ped.position.set(0, topY + 0.55, frontZ + 0.03); shadowed(ped); g.add(ped);
    const orb2 = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), T(ARCH_GOLD)); orb2.position.set(0, topY + 0.98, frontZ + 0.10); g.add(orb2);
    const med = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 12), T(ARCH_GOLD)); med.position.set(0, topY + 0.64, frontZ + 0.18); g.add(med);
  } else if (signText === '茶楼') { // 阶梯墙头 + 压顶帽
    [-0.72, -0.36, 0, 0.36, 0.72].forEach((cx2, ci2) => {
      const hh = 0.16 + (ci2 === 2 ? 0.14 : 0);
      box(g, 0.3, hh, 0.18, wallColor, cx2, topY + 0.62, frontZ + 0.03, { mat: wallMat });
      box(g, 0.34, 0.045, 0.22, '#6a5a48', cx2, topY + 0.62 + hh / 2, frontZ + 0.03);
    });
  } else { // 圆弧墙头 + 两端卷草
    const arcTop = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), wallMat);
    arcTop.scale.set(W * 0.62, 0.34, 0.4);
    arcTop.position.set(0, topY + 0.5, frontZ + 0.03); shadowed(arcTop); g.add(arcTop);
    [-0.62, 0.62].forEach((cx3) => { const curl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), T('#6a5a48')); curl.position.set(cx3, topY + 0.56, frontZ + 0.12); g.add(curl); });
  }
  gableRoof(g, W, 1.66, topY + 0.12, 0.48, -0.04, roofMat, wallMat, roofColor);
  box(g, W + 0.14, 0.26, 0.12, wallColor, 0, topY + 0.13, -0.855, { mat: wallMat }); // 后女儿墙
  /* 8. 生活细节：空调外机 / 晾晒 / 灯笼外框 */
  box(g, 0.17, 0.32, 0.40, '#d6d9d2', W / 2 + 0.10, groundH + 1.05, -0.36, { edge: true });
  const fan = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.02, 5, 12), T('#4f5a58'));
  fan.position.set(W / 2 + 0.19, groundH + 1.08, -0.36); fan.rotation.y = Math.PI / 2; g.add(fan);
  cyl(g, 0.012, 0.012, 0.65, '#8a948e', W / 2 + 0.10, groundH + 0.55, -0.50, { seg: 5, cast: false });
  cyl(g, 0.014, 0.014, 0.92, '#b59b72', 0, groundH + 1.82, -0.87, { seg: 6, cast: false, rz: Math.PI / 2 }); // 晾衣竹竿
  [-0.28, 0.02, 0.30].forEach((lx, li) => {
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28 + li * 0.04), T(['#f2e2c8', '#a8c7d6', '#e2b9a4'][li]));
    cloth.position.set(lx, groundH + 1.66, -0.89); cloth.rotation.y = Math.PI; shadowed(cloth, false); g.add(cloth);
  });
  [-1, 1].forEach((sg) => {
    const lx = sg * (W / 2 - 0.3), ly = groundH - 0.25, lz = D / 2 + 0.18;
    addLantern(g, lx, ly, lz, 1); archLanternCage(g, lx, ly, lz, 1);
    cyl(g, 0.012, 0.012, 0.22, ARCH_WOOD_D, lx, ly + 0.28, lz - 0.12, { seg: 5, cast: false, rx: -0.5 }); // 挑灯横担
  });
  return g;
}
arcadeBuilding(arcadeRow, 3.1, 6.4, 0, '商行', '#e3bc82', '#d94f2b', 'roofred');
arcadeBuilding(arcadeRow, 4.9, 6.4, 0, '茶楼', '#b3bfa0', '#77807e', 'roofgrey');
arcadeBuilding(arcadeRow, 6.7, 6.4, 0, '桥港', '#ecd9ae', '#9a5f4a', 'roofred'); // 用户认定最右竖招牌两字为「桥港」
regFx(arcadeRow, 1, '骑楼老街 · 亮灯');
const texWoodPlank = makeTex(256, 256, (g, w, h) => { // 木板平纹（摊柜/船体共用，纯三渲二；须在摊位之前定义）
  g.fillStyle = '#a87a52'; g.fillRect(0, 0, w, h);
  const rr = mulberry32(37);
  for (let y = 0; y < h; y += 36) {
    g.fillStyle = (y / 36) % 2 ? '#9c6f49' : '#b3855c'; g.fillRect(0, y, w, 34);
    g.fillStyle = 'rgba(70,45,25,0.8)'; g.fillRect(0, y + 34, w, 2);
    g.fillRect(rr() * w, y, 3, 34);
  }
}, { repeat: [2, 1] });
/* 侨港夜市街 */
const qiaogang = new THREE.Group(); qiaogang.name = 'qiaogang'; world.add(qiaogang);
{
  const canopyMat = new THREE.MeshToonMaterial({ map: texCanopy, gradientMap: GRAD4, side: THREE.DoubleSide });
  const stallWoodMat = new THREE.MeshToonMaterial({ map: texWoodPlank, color: new THREE.Color('#cbb59a'), gradientMap: GRAD4 });
  const stall = (x, z, ry, signText, kind) => {
    const g = new THREE.Group(); g.position.set(x, GY, z); g.rotation.y = ry; qiaogang.add(g);
    box(g, 1.40, 0.78, 0.72, '#8a6a45', 0, 0.39, 0, { mat: stallWoodMat, edge: true }); // 木板柜台（底面贴地y0，精确落地不穿插）
    box(g, 1.50, 0.07, 0.84, '#6d4a2f', 0, 0.84, 0.02, { edge: true }); // 台面压沿
    const grooves = [];
    for (let gy = 0.14; gy <= 0.74; gy += 0.15) grooves.push({ x: 0, y: gy, z: 0.368, w: 1.32, h: 0.016, d: 0.02 });
    for (let gx = -0.64; gx <= 0.64; gx += 0.32) grooves.push({ x: gx, y: 0.39, z: 0.368, w: 0.022, h: 0.72, d: 0.02 });
    instParts(g, grooves, T('#5f4229'), false); // 柜面木板缝与框格
    box(g, 1.26, 0.06, 0.05, '#5f4229', 0, 0.06, 0.375); // 底踢脚
    // 前招牌：厚木牌 + 金边 + 字牌（海鲜/水果/糖水）
    box(g, 1.24, 0.24, 0.06, '#7a2f26', 0, 0.62, 0.39, { edge: true });
    const sm = new THREE.MeshToonMaterial({ map: textSignTex(signText, 'h'), gradientMap: GRAD4 });
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.19), sm); sp.position.set(0, 0.62, 0.425); g.add(sp);
    instParts(g, [
      { x: -0.61, y: 0.62, z: 0.425, w: 0.022, h: 0.22, d: 0.022 },
      { x: 0.61, y: 0.62, z: 0.425, w: 0.022, h: 0.22, d: 0.022 },
      { x: 0, y: 0.745, z: 0.425, w: 1.24, h: 0.026, d: 0.022 },
      { x: 0, y: 0.495, z: 0.425, w: 1.24, h: 0.026, d: 0.022 },
    ], T(ARCH_GOLD), false);
    [[-0.62, -0.3], [0.62, -0.3], [-0.62, 0.42], [0.62, 0.42]].forEach(([px, pz]) => {
      box(g, 0.11, 0.06, 0.11, ARCH_STONE_D, px, 0.03, pz); // 柱脚石
      cyl(g, 0.04, 0.045, 2.05, '#6d5340', px, 1.02, pz, { seg: 6 });
      box(g, 0.11, 0.07, 0.11, ARCH_WOOD_L, px, 2.04, pz); // 柱头
    });
    box(g, 1.32, 0.05, 0.05, ARCH_WOOD_D, 0, 2.02, 0.42); // 前檐横梁
    box(g, 1.32, 0.05, 0.05, ARCH_WOOD_D, 0, 2.02, -0.30); // 后檐横梁
    // 双坡条纹棚布：褶皱下垂 + 波浪檐幔 + 撑杆（v18 收窄，三摊彼此留净距）
    const canF = new THREE.Mesh(canopySlopeGeo(1.46, 0.76, 0.05, 6), canopyMat);
    canF.position.set(0, 2.12, 0.34); canF.rotation.x = 0.55; shadowed(canF, false); g.add(canF);
    const canB = new THREE.Mesh(canopySlopeGeo(1.46, 0.76, 0.05, 6), canopyMat);
    canB.position.set(0, 2.12, -0.30); canB.rotation.x = -0.55; shadowed(canB, false); g.add(canB);
    const ridge = cyl(g, 0.045, 0.045, 1.52, '#6d4a2f', 0, 2.34, 0.02, { seg: 7 }); ridge.rotation.z = Math.PI / 2;
    [-0.76, 0.76].forEach((rx) => box(g, 0.07, 0.11, 0.07, ARCH_GOLD, rx, 2.37, 0.02)); // 脊端饰头
    const valance = [];
    for (let vx = -0.64; vx <= 0.64; vx += 0.12) valance.push({ x: vx, y: 1.90, z: 0.66, w: 0.105, h: 0.13, d: 0.025, rz: (Math.round(vx / 0.12) % 2 ? 0.20 : -0.20) }); // 波浪檐幔
    instParts(g, valance, T('#f6ead2'), false);
    [-0.62, 0.62].forEach((bx) => { // 斜撑 + 檐口拉绳
      const br = box(g, 0.04, 0.42, 0.04, ARCH_WOOD_D, bx, 1.86, 0.21); br.rotation.x = 0.72;
      cyl(g, 0.008, 0.008, 0.34, '#b59b72', bx, 1.95, 0.56, { seg: 5, cast: false, rx: 0.5 });
    });
    const goods = new THREE.Mesh(stallGoodsGeo(kind), PROP_MAT);
    shadowed(goods); g.add(goods); // 海鲜/水果/糖水合批货品（1 drawCall）
    box(g, 0.30, 0.26, 0.30, '#8a6a45', 0.84, 0.13, 0.18, { mat: stallWoodMat, edge: true, ry: 0.3 }); // 侧边木箱
    box(g, 0.26, 0.22, 0.26, '#9a7a52', 0.82, 0.37, 0.16, { mat: stallWoodMat, edge: true, ry: -0.2 });
    [-0.56, 0.56].forEach((lx) => { cyl(g, 0.012, 0.012, 0.26, '#3a2c1e', lx, 1.8, 0.52, { seg: 5 }); addLantern(g, lx, 1.62, 0.52, 0.9); archLanternCage(g, lx, 1.62, 0.52, 0.9); });
  };
  stall(7.72, 2.50, -Math.PI / 2, '海鲜', 0); // v18：三摊沿运河东岸均匀排布，宽度收窄、净距 0.10，不压牌坊/桥梯
  stall(7.72, 0.94, -Math.PI / 2, '水果', 1);
  stall(7.72, -0.62, -Math.PI / 2, '糖水', 2);
  { // 串灯：摊位西前檐之间垂线（灯泡共用 lanternMat，交互1点亮）
    const pts = [new THREE.Vector3(7.10, 2.25, 3.10), new THREE.Vector3(7.04, 1.98, 2.25), new THREE.Vector3(7.10, 2.25, 1.40), new THREE.Vector3(7.04, 1.98, 0.55), new THREE.Vector3(7.10, 2.25, -0.30)];
    const curve2 = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(new THREE.TubeGeometry(curve2, 32, 0.015, 5), T('#3a2c1e'));
    wire.castShadow = false; qiaogang.add(wire);
    const sockets = [];
    for (let i = 1; i < 14; i++) {
      const bp = curve2.getPoint(i / 14);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), lanternMat);
      bulb.position.set(bp.x, bp.y - 0.07, bp.z); qiaogang.add(bulb);
      sockets.push({ x: bp.x, y: bp.y - 0.01, z: bp.z, w: 0.026, h: 0.035, d: 0.026 }); // 灯座（修灯泡悬空）
    }
    instParts(qiaogang, sockets, T('#3a2c1e'), false);
  }
  const ag = new THREE.Group(); ag.position.set(8.35, GY, 4.40); ag.rotation.y = 0.10; ag.scale.setScalar(1.10); qiaogang.add(ag); // v21：放大立于三摊入口轴线南端偏东，正面迎默认镜头，两柱对联全露，与摊位/渠/骑楼均留净空
  [-0.95, 0.95].forEach((px) => {
    box(ag, 0.52, 0.14, 0.52, ARCH_STONE_D, px, 0.07, 0, { edge: true }); // 石础
    box(ag, 0.44, 0.10, 0.44, ARCH_STONE_L, px, 0.19, 0);
    box(ag, 0.32, 2.16, 0.32, '#a83a2e', px, 1.30, 0, { edge: true }); // 朱漆立柱
    box(ag, 0.36, 0.08, 0.36, ARCH_GOLD, px, 0.30, 0); // 柱脚铜箍
    box(ag, 0.38, 0.12, 0.38, ARCH_GOLD, px, 2.36, 0); // 柱头铜箍
    instParts(ag, [
      { x: px - 0.10, y: 1.30, z: 0.17, w: 0.025, h: 1.96, d: 0.025 },
      { x: px + 0.10, y: 1.30, z: 0.17, w: 0.025, h: 1.96, d: 0.025 },
    ], T('#7a2f26'), false); // 立柱竖槽
  });
  box(ag, 2.62, 0.50, 0.42, '#8a2f26', 0, 2.45, 0, { edge: true }); // 额枋
  box(ag, 2.72, 0.07, 0.50, ARCH_GOLD, 0, 2.20, 0);
  box(ag, 2.72, 0.07, 0.50, ARCH_GOLD, 0, 2.70, 0);
  instParts(ag, [-0.68, -0.23, 0.23, 0.68].map((bx) => ({ x: bx, y: 2.86, z: 0, w: 0.18, h: 0.12, d: 0.34 })), T('#6d4a2f'), false); // 斗拱
  instParts(ag, [-0.68, 0, 0.68].map((bx) => ({ x: bx, y: 2.95, z: 0, w: 0.46, h: 0.085, d: 0.42 })), T('#a83a2e'), false); // 挑檐枋
  [-1, 1].forEach((sg) => { // 雀替云纹
    const sp = box(ag, 0.34, 0.22, 0.10, ARCH_GOLD, sg * 0.72, 2.14, 0.24); sp.rotation.z = sg * 0.35;
  });
  const gateRoofMat = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color('#d94f2b'), gradientMap: GRAD4 });
  gableRoof(ag, 2.82, 0.96, 2.96, 0.34, 0, gateRoofMat, T('#a83a2e'), '#d94f2b'); // 牌坊瓦顶
  box(ag, 2.06, 0.62, 0.12, '#4a3421', 0, 2.45, 0.26, { edge: true }); // 加厚大字匾额
  const pm = new THREE.MeshToonMaterial({ map: textSignTex('侨港', 'h', 90), gradientMap: GRAD4 });
  const pp = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 0.56), pm); pp.position.set(0, 2.45, 0.325); ag.add(pp);
  instParts(ag, [
    { x: -1.00, y: 2.45, z: 0.32, w: 0.04, h: 0.60, d: 0.04 },
    { x: 1.00, y: 2.45, z: 0.32, w: 0.04, h: 0.60, d: 0.04 },
    { x: 0, y: 2.74, z: 0.32, w: 2.04, h: 0.04, d: 0.04 },
    { x: 0, y: 2.16, z: 0.32, w: 2.04, h: 0.04, d: 0.04 },
  ], T(ARCH_GOLD), false);
  [-1, 1].forEach((sg, ci) => { // 朱漆金字对联（立柱正面）
    const px = sg * 0.95;
    box(ag, 0.24, 1.72, 0.04, '#7a2f26', px, 1.28, 0.19, { edge: true });
    const cm2 = new THREE.MeshToonMaterial({ map: textSignTex(ci === 0 ? '海丝古港' : '侨港夜市', 'v'), gradientMap: GRAD4 });
    const cp = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 1.64), cm2); cp.position.set(px, 1.28, 0.215); ag.add(cp);
  });
  [-0.95, 0.95].forEach((lx) => { addLantern(ag, lx, 2.0, 0.25, 1.1); archLanternCage(ag, lx, 2.0, 0.25, 1.1); });
  regFx(qiaogang, 1, '侨港夜市 · 开摊');
}
/* 运河 + 外沙桥 */
const canalGroup = new THREE.Group(); canalGroup.name = 'canal'; world.add(canalGroup);
const moorRopes = new THREE.Group(); moorRopes.name = 'moorRopes'; canalGroup.add(moorRopes); // v19：木船系缆（过桥交互时隐藏）
const BRIDGE_Z = -2.2;
const SAIL_START = new THREE.Vector3(5.84, GY + 0.12, 1.2), SAIL_END = new THREE.Vector3(5.84, GY + 0.12, -4.6); // v19：靠东岸停泊，西侧留通行水道
{
  const canalTex = makeTex(256, 256, (g, w, h) => { // 运河水：柔纵纹+疏亮弧（去原硬条纹死板感）
    g.fillStyle = '#62b7d9'; g.fillRect(0, 0, w, h);
    const rc2 = mulberry32(37);
    for (let i = 0; i < 46; i++) { g.fillStyle = i % 3 ? 'rgba(255,255,255,0.18)' : 'rgba(60,150,195,0.2)'; g.fillRect(rc2() * w, 0, 1 + rc2() * 3, h); }
    for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 2; g.beginPath(); g.arc(rc2() * w, rc2() * h, 5 + rc2() * 9, rc2() * 3, rc2() * 2 + 1.2); g.stroke(); }
  }, { repeat: [1, 5] });
  const canalMat = new THREE.MeshBasicMaterial({ map: canalTex, transparent: true, opacity: 0.96, depthWrite: false });
  basicTintMats.push({ m: canalMat, base: new THREE.Color('#ffffff'), nightMin: 0.62, nightTint: NIGHT_WATER_TINT });
  const cw = new THREE.Mesh(new THREE.PlaneGeometry(1.78, 11.6), canalMat); // 加宽加长：两缘压进石岸下、两端抵石口（封缝）
  cw.rotation.x = -Math.PI / 2; cw.position.set(5.6, GY + 0.06, -2.65); cw.renderOrder = 4;
  canalGroup.add(cw);
  box(canalGroup, 1.86, 0.12, 0.36, '#b2bab2', 5.6, GY + 0.06, 3.18, { cast: false }); // 南端低石槛（替原高灰长梁，消除斜插观感）
  [-0.95, 0.95].forEach((dx) => box(canalGroup, 0.22, 0.30, 0.46, '#8a948e', 5.6 + dx, GY + 0.15, 3.18, { cast: false })); // 石口端墩
  box(canalGroup, 2.1, 0.26, 0.4, '#8a948e', 5.6, GY + 0.13, -8.35, { cast: false }); // 北端石口（近方）
  waterfalls.push({ tex: canalTex, speed: 0.16, group: 'canal' });
  const bankMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#9aa5a0'), gradientMap: GRAD4 }); // 桥体纯色toon（不用照片石纹）
  box(canalGroup, 0.28, 0.24, 9.6, '#9aa5a0', 4.72, GY + 0.12, -3.0, { mat: bankMat, cast: false });
  box(canalGroup, 0.28, 0.24, 9.6, '#9aa5a0', 6.48, GY + 0.12, -3.0, { mat: bankMat, cast: false });
  { // v19：东岸系缆桩 + 两根微垂缆绳（木船贴岸停泊，过桥时随 sailPose 隐藏）
    const ropeMat = T('#b59b72');
    [[1.72, 1.40], [-0.12, -0.40]].forEach(([bz, pz]) => {
      cyl(canalGroup, 0.055, 0.065, 0.26, '#6d4a2f', 6.48, GY + 0.36, pz, { seg: 8 });
      cyl(canalGroup, 0.075, 0.075, 0.04, ARCH_GOLD, 6.48, GY + 0.50, pz, { seg: 8, cast: false });
      const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(6.24, 0.62, bz), new THREE.Vector3(6.36, 0.52, (bz + pz) / 2), new THREE.Vector3(6.48, 0.48, pz)), 8, 0.014, 5, false), ropeMat);
      rope.castShadow = false; moorRopes.add(rope);
    });
  }
  const bg = new THREE.Group(); bg.position.set(5.6, GY, BRIDGE_Z); canalGroup.add(bg);
  box(bg, 3.4, 0.28, 1.55, '#a9b2ac', 0, 1.62, 0, { mat: bankMat, edge: true });
  for (let si = 0; si < 6; si++) { // 两端步梯（实体踏步，不用斜坡）
    const syTop = 1.62 - si * 0.27, sxOff = 1.87 + si * 0.34;
    box(bg, 0.36, syTop + 0.02, 1.55, '#9aa5a0', -sxOff, syTop / 2 - 0.01, 0, { mat: bankMat });
    box(bg, 0.36, syTop + 0.02, 1.55, '#9aa5a0', sxOff, syTop / 2 - 0.01, 0, { mat: bankMat });
  }
  [-1.08, 1.08].forEach((px) => {
    box(bg, 0.42, 1.55, 1.35, '#8a948e', px, 0.78, 0); // 桥墩
    box(bg, 0.46, 0.34, 1.40, '#5e777b', px, 0.17, 0, { cast: false }); // 桥墩入水湿痕色带
    box(bg, 0.50, 0.06, 1.44, '#9fb6b4', px, 0.35, 0, { cast: false }); // 水线淡色边
  });
  const arch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.16, 8, 20, Math.PI), T('#8a948e'));
  arch.position.set(0, 0.62, 0); shadowed(arch); bg.add(arch); // 拱顶压在桥面板下（净空不变）
  const voussoirs = [], paving = [];
  for (let i = 0; i <= 10; i++) {
    const aa = 0.08 + (Math.PI - 0.16) * i / 10;
    const vx = Math.cos(aa) * 1.06, vy = 0.62 + Math.sin(aa) * 1.06;
    [-0.64, 0.64].forEach((vz) => voussoirs.push({ x: vx, y: vy, z: vz, w: 0.22, h: 0.14, d: 0.12, rz: aa - Math.PI / 2 }));
  }
  instParts(bg, voussoirs, T('#b2bab2'), false); // 拱券石（两侧石砌券脸）
  [-0.64, 0.64].forEach((vz) => {
    const sideArch = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.10, 6, 18, Math.PI), T('#7f8984'));
    sideArch.position.set(0, 0.62, vz); shadowed(sideArch); bg.add(sideArch);
    box(bg, 0.20, 0.26, 0.16, '#c8cfc6', 0, 1.54, vz, { edge: true }); // 拱心石
    [-1.05, 1.05].forEach((sx) => box(bg, 0.56, 0.72, 0.16, '#8a948e', sx, 1.16, vz)); // 拱肩石
  });
  { // 桥侧石匾「外沙桥」
    box(bg, 0.96, 0.24, 0.06, '#a9b2ac', 0, 1.40, 0.70, { edge: true });
    const bm = new THREE.MeshToonMaterial({ map: textSignTex('外沙桥', 'h'), gradientMap: GRAD4 });
    const bp = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.19), bm); bp.position.set(0, 1.40, 0.74); bg.add(bp);
  }
  for (let px = -1.6; px <= 1.6; px += 0.40) paving.push({ x: px, y: 1.775, z: 0, w: 0.37, h: 0.025, d: 1.42 });
  instParts(bg, paving, T('#bcc4bd'), false); // 桥面石板缝
  [-0.82, 0.82].forEach((sz) => box(bg, 3.6, 0.07, 0.12, ARCH_STONE_L, 0, 1.78, sz)); // 桥面缘石
  [-1.08, 1.08].forEach((sx) => [-0.75, 0.75].forEach((sz) => {
    const cut = cone4(bg, 0.28, 0.85, '#8a948e', sx, 0.42, sz); cut.scale.set(0.5, 1, 1); // 桥墩分水尖
  }));
  [-0.72, 0.72].forEach((zr) => {
    box(bg, 3.6, 0.09, 0.11, '#7a5230', 0, 2.15, zr);
    box(bg, 3.66, 0.055, 0.15, ARCH_WOOD_L, 0, 2.22, zr); // 望柱压顶
    const bal = [];
    for (let xr = -1.7; xr <= 1.7; xr += 0.28) bal.push({ x: xr, y: 1.95, z: zr, w: 0.045, h: 0.34, d: 0.045 });
    instParts(bg, bal, T('#8a5f3d'), false);
    const caps = [], beads = [];
    [-1.7, -0.85, 0, 0.85, 1.7].forEach((xr) => {
      box(bg, 0.10, 0.44, 0.10, '#7a5230', xr, 1.96, zr);
      caps.push({ x: xr, y: 2.20, z: zr, w: 0.14, h: 0.06, d: 0.14 });
      beads.push({ x: xr, y: 2.27, z: zr, w: 0.075, h: 0.08, d: 0.075 }); // 望柱宝瓶柱头
    });
    instParts(bg, caps, T(ARCH_WOOD_L), false);
    instParts(bg, beads, T(ARCH_GOLD), false);
  });
  cyl(bg, 0.035, 0.045, 0.3, '#6d4a2f', -1.75, 2.28, 0.72, { seg: 6 }); addLantern(bg, -1.75, 2.52, 0.72, 1.05); archLanternCage(bg, -1.75, 2.52, 0.72, 1.05);
  cyl(bg, 0.035, 0.045, 0.3, '#6d4a2f', 1.75, 2.28, -0.72, { seg: 6 }); addLantern(bg, 1.75, 2.52, -0.72, 1.05); archLanternCage(bg, 1.75, 2.52, -0.72, 1.05);
  regFx(canalGroup, 1, '外沙桥 · 过船');
}
/* 老码头 + 地角渔村 + 渔船 */
/* 模型船已删（与画风冲突）；码头只留台、箱、网，运河通行靠丝路帆船 */
const wharfGroup = new THREE.Group(); wharfGroup.name = 'wharf'; world.add(wharfGroup);
{
  const bankMat2 = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  box(wharfGroup, 1.9, 0.55, 1.2, '#9aa5a0', 6.0, GY + 0.28, -6.4, { mat: bankMat2, edge: true }); // 缩小并内收（原2.4宽探出岛缘悬空）
  [-0.65, 0, 0.65].forEach((dx) => cyl(wharfGroup, 0.13, 0.16, 0.55, '#4a4a52', 6.0 + dx, GY + 0.75, -6.0, { seg: 9 }));
  box(wharfGroup, 2.1, 0.3, 1.35, '#8a948e', 6.0, GY + 0.02, -6.4, { mat: bankMat2 }); // 石基座落地（压住台底，不悬空）
  // （码头台上箱子/绿网堆已删——用户指认的那堆不要了；台面只留系船桩）
  // （搁浅翻扣船已删——此前一直没落地，不再挤牙膏）
  const house = (x, z, ry, wc) => { // 地角渔村屋：分层基座/墙面/真瓦顶/框棂窗/门洞进深/生活小品
    const g = new THREE.Group(); g.position.set(x, GY, z); g.rotation.y = ry; wharfGroup.add(g);
    const wallMat = new THREE.MeshToonMaterial({ map: texWallPlaster, color: new THREE.Color(wc), gradientMap: GRAD4 });
    const roofMat = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color('#8a4b2c'), gradientMap: GRAD4 });
    box(g, 1.58, 0.14, 1.38, ARCH_STONE_D, 0, 0.07, 0, { edge: true });
    box(g, 1.5, 0.28, 1.3, '#8a948e', 0, 0.28, 0);
    box(g, 1.56, 0.05, 1.36, ARCH_STONE_L, 0, 0.445, 0); // 裙脚压顶
    box(g, 1.5, 0.76, 1.3, wc, 0, 0.85, 0, { mat: wallMat, edge: true });
    box(g, 1.74, 0.10, 1.54, '#6d4a2f', 0, 1.24, 0, { edge: true }); // 檐口板
    const rafters = [];
    for (let rx = -0.75; rx <= 0.75; rx += 0.25) rafters.push({ x: rx, y: 1.18, z: 0.79, w: 0.035, h: 0.05, d: 0.14 });
    instParts(g, rafters, ARCH_WOOD_D, false); // 檐下椽尾
    gableRoof(g, 1.50, 1.32, 1.29, 0.68, 0, roofMat, wallMat, '#8a4b2c');
    // 木门（外框+门洞暗面+双扇板+门环+两级石阶）
    box(g, 0.50, 0.82, 0.08, '#6d4a2f', -0.32, 0.60, 0.67, { cast: false });
    box(g, 0.42, 0.74, 0.03, '#38291b', -0.32, 0.60, 0.66, { cast: false });
    box(g, 0.36, 0.68, 0.03, '#8a5f3d', -0.32, 0.59, 0.705, { cast: false });
    box(g, 0.028, 0.66, 0.02, ARCH_WOOD_D, -0.32, 0.59, 0.725, { cast: false });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), T(ARCH_GOLD)); knob.position.set(-0.22, 0.58, 0.73); g.add(knob);
    box(g, 0.64, 0.06, 0.16, '#9aa5a0', -0.32, 0.03, 0.74);
    box(g, 0.60, 0.10, 0.26, '#9aa5a0', -0.32, 0.09, 0.80); // 门前两级石阶
    // 窗（凹框+格栅+百叶+窗台）正面与侧面
    [[0.38, 0.80, 0.66, 0], [0.76, 0.80, 0, Math.PI / 2]].forEach(([wx, wy, wz, wry]) => {
      const wg = new THREE.Group(); wg.position.set(wx, wy, wz); wg.rotation.y = wry; g.add(wg);
      box(wg, 0.45, 0.53, 0.055, '#6d4a2f', 0, 0, 0, { cast: false });
      box(wg, 0.35, 0.43, 0.025, '#31454e', 0, 0, 0.028, { cast: false });
      const bars = [];
      [-0.09, 0, 0.09].forEach((bx) => bars.push({ x: bx, y: 0, z: 0.048, w: 0.018, h: 0.43, d: 0.02 }));
      [-0.11, 0.11].forEach((by) => bars.push({ x: 0, y: by, z: 0.048, w: 0.35, h: 0.018, d: 0.02 }));
      instParts(wg, bars, ARCH_WOOD_D, false);
      box(wg, 0.54, 0.06, 0.12, '#9aa5a0', 0, -0.285, 0.03, { cast: false });
      instParts(wg, [-0.27, 0.27].map((sx) => ({ x: sx, y: 0, z: 0.045, w: 0.10, h: 0.48, d: 0.025 })), T('#7fa08a'), false); // 百叶窗扇
    });
    cyl(g, 0.09, 0.11, 0.42, '#d25230', 0.45, 1.88, -0.3, { seg: 9 }); // 烟囱
    box(g, 0.24, 0.06, 0.24, '#7a4a38', 0.45, 2.10, -0.3); // 烟囱帽
    cyl(g, 0.012, 0.012, 0.78, '#b59b72', 0, 1.08, -0.72, { seg: 6, cast: false, rz: Math.PI / 2 }); // 晾衣杆
    [-0.20, 0.15].forEach((lx, li) => {
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.26), T(li ? '#a8c7d6' : '#f2e2c8'));
      cloth.position.set(lx, 0.93, -0.74); cloth.rotation.y = Math.PI; shadowed(cloth, false); g.add(cloth);
    });
  };
  house(7.55, -3.65, -Math.PI / 2, '#f0e8d2'); house(7.65, -5.45, -Math.PI / 2, '#dce8da'); // 两渔村屋移到运河东岸，沿河错开朝西；不再挤在汉墓亭身后
}
/* 丝路帆船（交互2航行，v18：放样木船体 + 甲板船舱 + 可折桅杆渔具 + 栏杆吃水线） */
const sailBoat = new THREE.Group(); sailBoat.name = 'silkboat'; world.add(sailBoat);
let mastGroup, sailMesh;
const flagSegs = []; const flagSpring = { a: 0, v: 0 }; const sailYards = []; // 保留过桥折叠接口
{
  sailBoat.position.copy(SAIL_START);
  const hullTex = makeTex(256, 256, (g, w, h) => { // 船体木纹板缝（浅底，乘顶点色出木纹色阶）
    g.fillStyle = '#f2e6d2'; g.fillRect(0, 0, w, h);
    const rr = mulberry32(61);
    for (let y = 0; y < h; y += 28) {
      g.fillStyle = (y / 28) % 2 ? '#e4d5bc' : '#f7edd9'; g.fillRect(0, y, w, 26);
      g.fillStyle = 'rgba(92,60,34,0.55)'; g.fillRect(0, y + 26, w, 2);
      for (let k = 0; k < 3; k++) g.fillRect(rr() * w, y, 2, 26);
    }
    for (let i = 0; i < 30; i++) {
      const yy = rr() * h; g.strokeStyle = 'rgba(110,74,44,0.16)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(w * 0.3, yy + 3, w * 0.7, yy - 3, w, yy + 1); g.stroke();
    }
  }, { repeat: [3, 1] });
  const hullMatS = new THREE.MeshToonMaterial({ map: hullTex, vertexColors: true, gradientMap: GRAD4, flatShading: true });
  const darkWood = T('#6d4a2f'), creamMat = T('#f0e8d2'), glassMat = T('#31454e');
  // 放样船壳：7 个横剖面（船头上翘、舷弧收分、船尾微翘）；v19 船身收窄贴东岸，局部 y≈-0.065 对应运河水面 0.18
  const ST = [[-1.62, 0.029, -0.02, 0.62], [-1.30, 0.197, -0.15, 0.53], [-0.88, 0.344, -0.18, 0.45], [-0.28, 0.418, -0.19, 0.42], [0.38, 0.418, -0.18, 0.42], [0.98, 0.369, -0.15, 0.45], [1.40, 0.287, -0.10, 0.50]];
  // 吃水线色带：下 19% 为水下湿木，19–23% 浅色吃水线，其上为干舷木色（水面只贴船底两侧）
  const PRO = [[0.00, 0.00, '#4a3020'], [0.52, 0.06, '#5a3c26'], [0.86, 0.19, '#59402a'], [0.90, 0.23, '#c99a62'], [0.95, 0.30, '#8c5f3c'], [0.98, 0.70, '#a9784c'], [1.02, 1.00, '#6d4a2f']];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const hp = (st, s, row) => V(s * st[1] * row[0], st[2] + (st[3] - st[2]) * row[1], st[0]);
  const pos = [], col = [];
  const tri = (a, b, c, hex) => { const C = new THREE.Color(hex); for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); col.push(C.r, C.g, C.b); } };
  for (let i = 0; i < ST.length - 1; i++) for (const s of [-1, 1]) for (let j = 0; j < PRO.length - 1; j++) {
    const a = hp(ST[i], s, PRO[j]), b = hp(ST[i + 1], s, PRO[j]);
    const c = hp(ST[i + 1], s, PRO[j + 1]), d = hp(ST[i], s, PRO[j + 1]);
    const hex = PRO[j + 1][2];
    if (s < 0) { tri(a, b, c, hex); tri(a, c, d, hex); } else { tri(a, c, b, hex); tri(a, d, c, hex); }
  }
  for (let j = 0; j < PRO.length - 1; j++) { // 船尾封板（方尾）
    const a = hp(ST[6], -1, PRO[j]), b = hp(ST[6], 1, PRO[j]);
    const c = hp(ST[6], 1, PRO[j + 1]), d = hp(ST[6], -1, PRO[j + 1]);
    tri(a, b, c, PRO[j + 1][2]); tri(a, c, d, PRO[j + 1][2]);
  }
  for (let i = 0; i < ST.length - 1; i++) { // 内藏甲板：随舷弧微翘，两侧收进舷墙内
    const deckY = (z) => 0.34 + 0.18 * Math.pow(Math.max(0, (-z - 0.4) / 1.22), 2);
    const a = V(-ST[i][1] * 0.86, deckY(ST[i][0]), ST[i][0]);
    const b = V(ST[i][1] * 0.86, deckY(ST[i][0]), ST[i][0]);
    const c = V(ST[i + 1][1] * 0.86, deckY(ST[i + 1][0]), ST[i + 1][0]);
    const d = V(-ST[i + 1][1] * 0.86, deckY(ST[i + 1][0]), ST[i + 1][0]);
    tri(a, c, b, '#c9a878'); tri(a, d, c, '#c9a878'); // v19：甲板法线朝上（原绕序反面被剔除，俯视透出运河水面）
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, hullMatS); shadowed(hullMesh); sailBoat.add(hullMesh);
  box(sailBoat, 0.15, 0.13, 2.65, '#4e3522', 0, -0.16, -0.05); // 龙骨（吃水下）
  box(sailBoat, 0.07, 0.40, 0.26, '#5d3f2a', 0, 0.08, 1.50); // 舵板入水
  box(sailBoat, 0.05, 0.05, 0.40, '#6d4a2f', 0, 0.56, 1.26, { rz: 0.06 }); // 舵柄
  // 船舷栏杆：舷墙立柱 + 顺舷弧木扶手（不超桥洞净空）
  const stanch = [], railP = [], railS = [];
  for (let i = 1; i < ST.length; i++) {
    const st = ST[i], y = st[3] + 0.07, xx = st[1] * 1.00;
    stanch.push({ x: -xx, y, z: st[0], w: 0.032, h: 0.16, d: 0.032 }, { x: xx, y, z: st[0], w: 0.032, h: 0.16, d: 0.032 });
    railP.push(V(-xx, st[3] + 0.15, st[0])); railS.push(V(xx, st[3] + 0.15, st[0]));
  }
  instParts(sailBoat, stanch, darkWood, false);
  [[railP, '#5d3f2a'], [railS, '#5d3f2a']].forEach(([pts, c]) => {
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.023, 6, false), T(c));
    shadowed(t, false); sailBoat.add(t);
  });
  // 船舱：木压沿 + 米白舱壁 + 侧窗/前窗/后门 + 前后脊瓦顶（舱顶世界 1.375 < 桥洞内顶 1.50）
  box(sailBoat, 0.68, 0.06, 0.92, '#6d4a2f', 0, 0.36, 0.74, { edge: true });
  box(sailBoat, 0.62, 0.56, 0.84, '#f0e8d2', 0, 0.66, 0.74, { mat: creamMat, edge: true });
  box(sailBoat, 0.40, 0.20, 0.035, '#31454e', 0, 0.72, 0.312, { cast: false }); // 前舱窗
  [-0.32, 0.32].forEach((sx) => {
    box(sailBoat, 0.035, 0.19, 0.30, '#31454e', sx, 0.72, 0.76, { cast: false });
    box(sailBoat, 0.045, 0.025, 0.34, '#6d4a2f', sx, 0.83, 0.76, { cast: false });
  });
  box(sailBoat, 0.26, 0.44, 0.04, '#6d4a2f', 0, 0.60, 1.17, { cast: false }); // 舱门
  {
    const cabRoof = new THREE.Group(); cabRoof.position.set(0, 0, 0.74); cabRoof.rotation.y = Math.PI / 2; sailBoat.add(cabRoof);
    const roofMat = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color('#d94f2b'), gradientMap: GRAD4 });
    gableRoof(cabRoof, 0.88, 0.74, 0.86, 0.18, 0, roofMat, creamMat, '#d25230');
  }
  // 可折桅杆（过外沙桥时由 sailPose 折平）：桅干 + 横桁卷帆 + 支索 + 小红三角旗
  mastGroup = new THREE.Group(); mastGroup.position.set(0, 0.42, -0.38); sailBoat.add(mastGroup);
  box(sailBoat, 0.16, 0.08, 0.16, '#5d3f2a', 0, 0.43, -0.38); // 桅座（不随桅折）
  cyl(mastGroup, 0.030, 0.052, 1.50, '#6d4a2f', 0, 0.75, 0, { seg: 8 });
  box(mastGroup, 0.28, 0.032, 0.045, '#6d4a2f', 0, 1.14, 0);
  cyl(mastGroup, 0.052, 0.052, 0.60, '#e8dec4', 0, 1.00, 0.10, { seg: 8, rz: Math.PI / 2 }); // 卷收的帆布
  [-0.20, 0, 0.20].forEach((rx) => cyl(mastGroup, 0.058, 0.058, 0.018, '#8a6a45', rx, 1.00, 0.10, { seg: 8, rz: Math.PI / 2, cast: false }));
  [[V(0, 1.44, 0), V(0, 0.54, -1.32)], [V(0, 1.44, 0), V(0, 0.60, 1.22)]].forEach(([a, b]) => {
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 2, 0.007, 4, false), T('#b59b72'));
    t.castShadow = false; mastGroup.add(t);
  });
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.12), new THREE.MeshToonMaterial({ color: new THREE.Color('#d25230'), side: THREE.DoubleSide, gradientMap: GRAD4 }));
  pennant.position.set(0.14, 1.40, 0.02); pennant.rotation.y = Math.PI / 2; mastGroup.add(pennant);
  // 甲板渔具：竹篙 + 鱼篓 + 盘网 + 木箱（低矮，不触桥洞）
  cyl(sailBoat, 0.016, 0.020, 1.08, '#b59b72', -0.40, 0.66, -0.25, { seg: 6, rx: -0.14, rz: 0.10 });
  cyl(sailBoat, 0.016, 0.020, 0.94, '#b59b72', -0.34, 0.62, -0.32, { seg: 6, rx: -0.10, rz: -0.08 });
  cyl(sailBoat, 0.14, 0.11, 0.22, '#a88a68', 0.24, 0.47, -0.35, { seg: 10 });
  const net = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 5, 12), T('#4e6b62'));
  net.rotation.x = Math.PI / 2; net.position.set(-0.18, 0.40, -0.02); net.castShadow = false; sailBoat.add(net);
  box(sailBoat, 0.24, 0.18, 0.22, '#8a6a45', 0.22, 0.45, 0.10, { edge: true });
  addLantern(sailBoat, 0.30, 0.84, 0.32, 0.68);
  regFx(sailBoat, 1, '丝路商船 · 过外沙桥');
}
/* ---------- 绕岛海鸥（v21 黑尾鸥成鸟真形态：白头胸腹、浅灰背与内翼、黑翼尖白斑、黄喙红点、橙黄蹼足、白平尾） ---------- */
{
  const grng = mulberry32(90417);
  const gullMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD4, side: THREE.DoubleSide });
  const W = '#f8fbff', GREY = '#b9c6ce', SLATE = '#6e7d88', BLACK = '#252d34', YELLOW = '#e8b43c', RED = '#d64832', ORANGE = '#e29a38', EYE = '#1d262c';
  const part = (g, hex, x, y, z, sx, sy, sz, rx, ry, rz) => {
    if (sx || sy || sz) g.scale(sx || 1, sy || 1, sz || 1);
    if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz);
    if (x || y || z) g.translate(x, y, z);
    return tintGeo(g, hex);
  };
  const bodyGeo = new THREE.SphereGeometry(0.17, 12, 10); bodyGeo.scale(0.92, 0.80, 2.55);
  { // 背与翅上浅灰、头胸腹纯白（按 y 硬分色）
    const p = bodyGeo.attributes.position, col = new Float32Array(p.count * 3), cW = new THREE.Color(W), cG = new THREE.Color(GREY);
    for (let i = 0; i < p.count; i++) { const c = p.getY(i) > 0.035 ? cG : cW; col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b; }
    bodyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  const gullParts = [bodyGeo,
    part(new THREE.SphereGeometry(0.10, 8, 6), W, 0, 0.035, 0.38, 0.9, 0.85, 1.2), // 颈
    part(new THREE.SphereGeometry(0.115, 10, 8), W, 0, 0.075, 0.50, 1, 0.95, 1.05), // 头
    part(new THREE.ConeGeometry(0.036, 0.17, 6), YELLOW, 0, 0.065, 0.66, 1, 1, 1, Math.PI / 2), // 黄喙
    part(new THREE.ConeGeometry(0.022, 0.09, 6), YELLOW, 0, 0.046, 0.77, 1, 1, 1, Math.PI / 2 + 0.25), // 略下弯喙尖
    part(new THREE.SphereGeometry(0.014, 6, 5), RED, 0, 0.044, 0.735), // 下喙红斑
  ];
  for (const sx of [-1, 1]) {
    gullParts.push(part(new THREE.SphereGeometry(0.027, 6, 5), W, sx * 0.082, 0.105, 0.54));
    gullParts.push(part(new THREE.SphereGeometry(0.019, 6, 5), EYE, sx * 0.092, 0.108, 0.55));
    gullParts.push(part(new THREE.CylinderGeometry(0.010, 0.010, 0.13, 5), ORANGE, sx * 0.065, -0.13, -0.10, 1, 1, 1, 0.6)); // 橙黄脚
    gullParts.push(part(new THREE.ConeGeometry(0.055, 0.10, 3), ORANGE, sx * 0.065, -0.19, -0.16, 1, 0.25, 1, Math.PI / 2 + 0.4)); // 蹼
  }
  for (let k = -2; k <= 2; k++) gullParts.push(part(new THREE.BoxGeometry(0.055, 0.014, 0.24), W, k * 0.058, 0.01, -0.50, 1, 1, 1, -0.08, k * 0.10)); // 白色平尾扇
  const gullBodyGeo = mergeFlat(gullParts);
  const wingGeo = (side) => { // 长尖翼滑翔型：内翼灰→中翼灰蓝→外翼黑+白色翼镜，上灰下白、有厚边
    const st = [
      { x: 0.10, y: 0.02, zL:  0.24, zT: -0.22, up: GREY,  dn: W },
      { x: 0.52, y: 0.07, zL:  0.18, zT: -0.20, up: GREY,  dn: W },
      { x: 0.96, y: 0.06, zL:  0.10, zT: -0.14, up: SLATE, dn: '#dce6ec' },
      { x: 1.34, y: 0.02, zL:  0.02, zT: -0.08, up: BLACK, dn: '#4d5a63' },
      { x: 1.62, y: -0.02, zL: -0.05, zT: -0.07, up: BLACK, dn: BLACK },
    ];
    const pos = [], col = [], C = new THREE.Color();
    const tri = (a, b, c, hex) => {
      C.set(hex); if (side < 0) { const t = b; b = c; c = t; }
      for (const v of [a, b, c]) { pos.push(v[0] * side, v[1], v[2]); col.push(C.r, C.g, C.b); }
    };
    const P = (s, lead, dy) => [s.x, s.y + (dy || 0), lead ? s.zL : s.zT];
    for (let i = 0; i < st.length - 1; i++) {
      const a = st[i], b = st[i + 1];
      const A = P(a, true), B = P(a, false), C2 = P(b, true), D = P(b, false);
      const A2 = P(a, true, 0.018), B2 = P(a, false, 0.018), C3 = P(b, true, 0.018), D2 = P(b, false, 0.018);
      tri(A2, C3, B2, a.up); tri(B2, C3, D2, b.up); // 上表面
      tri(A, B, C2, a.dn); tri(B, D, C2, b.dn);     // 下表面
      tri(A, C2, A2, a.up); tri(A2, C2, C3, b.up); // 前缘厚边
      tri(B2, B, D2, a.dn); tri(D2, B, D, b.dn);   // 后缘厚边
      if (i === 3) { // 黑翼尖白色翼镜（上表面斜白斑）
        const mA = [a.x + (b.x - a.x) * 0.20, a.y + 0.021, a.zL * 0.55 + a.zT * 0.45];
        const mB = [a.x + (b.x - a.x) * 0.66, b.y + 0.021, b.zL * 0.55 + b.zT * 0.45];
        const mC = [mB[0], mB[1], mB[2] - 0.048], mD = [mA[0], mA[1], mA[2] - 0.048];
        tri(mA, mB, mC, W); tri(mA, mC, mD, W);
      }
    }
    const tip = st[st.length - 1];
    tri([tip.x - 0.10, tip.y + 0.021, tip.zL], [tip.x + 0.01, tip.y + 0.019, tip.zL - 0.01], [tip.x - 0.04, tip.y + 0.021, tip.zT - 0.01], W);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  };
  const wingRGeo = wingGeo(1), wingLGeo = wingGeo(-1);
  for (let i = 0; i < 8; i++) {
    const grp = new THREE.Group(); grp.name = 'seagull' + i;
    const body = new THREE.Mesh(gullBodyGeo, gullMat); shadowed(body, false); grp.add(body);
    const wingR = new THREE.Mesh(wingRGeo, gullMat); wingR.position.set(0.11, 0.045, 0.02); shadowed(wingR, false); grp.add(wingR);
    const wingL = new THREE.Mesh(wingLGeo, gullMat); wingL.position.set(-0.11, 0.045, 0.02); shadowed(wingL, false); grp.add(wingL);
    grp.scale.setScalar(0.94 + grng() * 0.34);
    world.add(grp);
    const rad0 = 16.2 + grng() * 2.4;
    const ecc = (grng() - 0.5) * 0.26;
    seaGulls.push({
      grp, wingR, wingL,
      angle0: i / 8 * Math.PI * 2 + (grng() - 0.5) * 0.4,
      speed: 0.16 + grng() * 0.11,
      phase: grng() * 6.28, flapSpeed: 4.5 + grng() * 1.3,
      rx: rad0 * (1 + ecc), rz: rad0 * (1 - ecc),
      cx: (grng() - 0.5) * 1.2, cz: (grng() - 0.5) * 1.2,
      h: 5.7 + grng() * 3.3, bob: 0.5 + grng() * 0.5, bob2: 0.25 + grng() * 0.4,
      radAmp: 0.8 + grng() * 0.7, radFreq: 2 + Math.floor(grng() * 2), radPhase: grng() * 6.28,
      wob: 0.12 + grng() * 0.12, wobSpeed: 0.25 + grng() * 0.25
    });
  }
}
/* ---------- 海边快艇（第 4 个可点交互：环岛） ---------- */
const BOAT_A0 = 2.8, BOAT_ORBIT_R = 15.8, BOAT_Y = -1.86; // 停靠在默认机位看得到的左前海面
const boatPathR = (a) => BOAT_ORBIT_R + 0.35 * Math.sin(a * 2.0);
speedboat = new THREE.Group(); speedboat.name = 'speedboat'; world.add(speedboat);
const boatBody = new THREE.Group(); boatBody.name = 'boatBody'; speedboat.add(boatBody);
let boatFlagMesh = null;
{
  const hullW = T('#f4f0e2'), orange = T('#e26841'), navy = T('#243f4d'), brass = T('#c9a35b'), chrome = T('#cfd8dc');
  // 曲线船体：7 站放样，V 底外飘舷 + 上翘尖艏 + 平艉，顶点色分吃水线/船身/橙舷带/白舷沿
  const stations = [
    { z: -1.62, hw: 0.018, keel: 0.24, gun: 0.66, rake: 0.24 },
    { z: -1.30, hw: 0.28,  keel: 0.02, gun: 0.56, rake: 0.14 },
    { z: -0.84, hw: 0.46,  keel: -0.03, gun: 0.49, rake: 0.05 },
    { z: -0.20, hw: 0.55,  keel: -0.05, gun: 0.46, rake: 0 },
    { z:  0.46, hw: 0.56,  keel: -0.05, gun: 0.46, rake: 0 },
    { z:  1.02, hw: 0.52,  keel: -0.02, gun: 0.49, rake: 0 },
    { z:  1.28, hw: 0.48,  keel: 0.08, gun: 0.52, rake: 0 },
  ];
  const us = [-1, -0.94, -0.86, -0.72, -0.52, -0.26, 0, 0.26, 0.52, 0.72, 0.86, 0.94, 1];
  const colOf = (h) => h < 0.30 ? '#215c7a' : (h < 0.68 ? '#2a7c9e' : (h < 0.86 ? '#e26841' : '#f4f0e2'));
  const hp = [], hc = [], hi = [];
  for (const st of stations) {
    for (const u of us) {
      const a = Math.abs(u), h = Math.pow(a, 1.45);
      const x = Math.sign(u) * st.hw * Math.pow(a, 0.72);
      const y = st.keel + (st.gun - st.keel) * h;
      const z = st.z + st.rake * h;
      hp.push(x, y, z);
      const c = new THREE.Color(colOf(h)); hc.push(c.r, c.g, c.b);
    }
  }
  const NU = us.length;
  for (let s = 0; s < stations.length - 1; s++) for (let k = 0; k < NU - 1; k++) {
    const a = s * NU + k, b = a + 1, c = a + NU, d = c + 1;
    hi.push(a, b, c, b, d, c);
  }
  const stN = stations.length - 1, base = stN * NU;
  for (let k = 1; k < NU - 1; k++) hi.push(base, base + k, base + k + 1); // 平艉封板
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
  hullGeo.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
  hullGeo.setIndex(hi); hullGeo.computeVertexNormals();
  const hullMesh = new THREE.Mesh(hullGeo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: GRAD4, side: THREE.DoubleSide }));
  shadowed(hullMesh); boatBody.add(hullMesh);
  // 甲板
  const dp = [], di = [];
  for (const st of stations) {
    dp.push(-st.hw * 0.92, st.gun - 0.045, st.z + st.rake);
    dp.push( st.hw * 0.92, st.gun - 0.045, st.z + st.rake);
  }
  for (let s = 0; s < stations.length - 1; s++) { const a = s * 2; di.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const deckGeo = new THREE.BufferGeometry();
  deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  deckGeo.setIndex(di); deckGeo.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deckGeo, T('#e6dec8')); shadowed(deckMesh, false); boatBody.add(deckMesh);
  // 舷沿压条 + 深色护舷线（贴合船身曲线）
  const railCurve = (side, yOff, rad, col) => {
    const pts = stations.map(st => V3(side * st.hw * 0.98, st.gun + yOff, st.z + st.rake));
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, rad, 5, false), T(col));
    shadowed(tube, false); boatBody.add(tube);
  };
  railCurve(-1, 0.005, 0.026, '#f4f0e2'); railCurve(1, 0.005, 0.026, '#f4f0e2');
  railCurve(-1, -0.20, 0.018, '#1d4f68'); railCurve(1, -0.20, 0.018, '#1d4f68');
  // 驾驶舱：前倾风挡 + 侧窗 + 顶棚橙檐 + 舱内方向盘座椅
  box(boatBody, 0.72, 0.48, 0.86, '#f4f0e2', 0, 0.66, 0.16, { mat: hullW, edge: true });
  const wind = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.34, 0.045), new THREE.MeshToonMaterial({ color: new THREE.Color('#9ad9e8'), transparent: true, opacity: 0.78, gradientMap: GRAD4 }));
  wind.position.set(0, 0.79, -0.30); wind.rotation.x = -0.36; shadowed(wind, false); boatBody.add(wind);
  box(boatBody, 0.74, 0.035, 0.06, navy, 0, 0.64, -0.32, { cast: false });
  [-0.36, 0.36].forEach((sx) => {
    box(boatBody, 0.03, 0.30, 0.62, '#9ad9e8', sx, 0.78, 0.16, { cast: false });
    box(boatBody, 0.045, 0.36, 0.045, navy, sx, 0.76, -0.27, { cast: false });
  });
  box(boatBody, 0.82, 0.07, 0.98, '#f4f0e2', 0, 0.96, 0.16, { mat: hullW, edge: true });
  box(boatBody, 0.84, 0.035, 1.00, '#e26841', 0, 0.915, 0.16, { mat: orange, cast: false });
  const wheel2 = new THREE.Mesh(new THREE.TorusGeometry(0.10, 0.022, 6, 12), navy);
  wheel2.rotation.x = 0.45; wheel2.position.set(0, 0.66, -0.14); boatBody.add(wheel2);
  box(boatBody, 0.24, 0.22, 0.20, '#a87c3f', -0.20, 0.55, 0.22, { cast: false });
  box(boatBody, 0.24, 0.22, 0.20, '#a87c3f',  0.20, 0.55, 0.22, { cast: false });
  // 桅杆/天线 + 小旗 + 航行灯
  cyl(boatBody, 0.022, 0.03, 0.72, '#6b5a46', -0.26, 1.35, 0.46, { seg: 6 });
  cyl(boatBody, 0.014, 0.018, 0.52, chrome, 0.26, 1.24, 0.46, { seg: 6 });
  const flagGeo = new THREE.BufferGeometry();
  flagGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0.16, 0, 0.36, 0.08, 0.02], 3));
  flagGeo.setIndex([0, 1, 2]); flagGeo.computeVertexNormals();
  boatFlagMesh = new THREE.Mesh(flagGeo, new THREE.MeshToonMaterial({ color: new THREE.Color('#e26841'), side: THREE.DoubleSide, gradientMap: GRAD4 }));
  boatFlagMesh.position.set(-0.26, 1.61, 0.46); boatBody.add(boatFlagMesh);
  const navL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), T('#e26841'));
  navL.position.set(-0.52, 0.58, -0.62); boatBody.add(navL);
  const navR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), T('#5fbf7a'));
  navR.position.set(0.52, 0.58, -0.62); boatBody.add(navR);
  const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), T('#ffe9a0'));
  topLight.position.set(-0.26, 1.72, 0.46); boatBody.add(topLight);
  // 船头栏杆：立柱 + 双层扶手
  const railPts = [
    { z: -1.24, x: 0.30, y: 0.55 }, { z: -0.94, x: 0.44, y: 0.50 },
    { z: -0.62, x: 0.51, y: 0.47 }, { z: -0.34, x: 0.54, y: 0.45 },
  ];
  [-1, 1].forEach((side) => {
    railPts.forEach((p) => cyl(boatBody, 0.015, 0.015, 0.25, chrome, side * p.x, p.y + 0.10, p.z, { seg: 6, cast: false }));
    const pts = railPts.map(p => V3(side * p.x, p.y + 0.21, p.z));
    const pts2 = railPts.map(p => V3(side * p.x, p.y + 0.08, p.z));
    [pts, pts2].forEach((pp) => {
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pp), 10, 0.014, 5, false), chrome);
      tube.castShadow = false; boatBody.add(tube);
    });
  });
  // 船头系缆桩 + 舱口 + 锚
  cyl(boatBody, 0.035, 0.045, 0.08, brass, 0, 0.62, -1.15, { seg: 8, cast: false });
  box(boatBody, 0.36, 0.035, 0.44, '#d4cbb4', 0, 0.53, -0.86, { cast: false });
  box(boatBody, 0.055, 0.16, 0.055, navy, 0, 0.44, -1.42, { cast: false });
  // 救生圈 + 舷侧防撞球 + 艉板舷外机
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 14), orange);
  ring.position.set(0.37, 0.70, 0.55); ring.rotation.y = Math.PI / 2; boatBody.add(ring);
  [-0.59, 0.59].forEach((sx) => {
    [-0.05, 0.62].forEach((zz) => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), navy);
      f.scale.set(0.65, 1.55, 0.9); f.position.set(sx, 0.28, zz); boatBody.add(f);
    });
  });
  box(boatBody, 0.44, 0.32, 0.36, '#263e48', 0, 0.54, 1.32, { edge: true }); // 舷外机
  box(boatBody, 0.16, 0.30, 0.16, '#263e48', 0, 0.24, 1.42); // 机脚
  cyl(boatBody, 0.09, 0.09, 0.03, chrome, 0, 0.12, 1.52, { seg: 8, rx: Math.PI / 2, cast: false }); // 螺旋桨
  speedboat.scale.setScalar(1.12);
  speedboat.userData.fx = 3; speedboat.userData.fxName = '海环快艇 · 环岛'; fxRoots.push(speedboat);
  // v21 尾迹水花三件套：船尾白色水花扇 + V 形尾迹泡沫带 + 船首/舷侧喷溅（世界坐标拖轨迹）
  {
    const sm = new THREE.MeshToonMaterial({ color: new THREE.Color('#f6fffb'), gradientMap: GRAD4 });
    boatSprayInst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), sm, BOAT_SPRAY_N);
    boatSprayInst.name = 'boatSpray'; boatSprayInst.frustumCulled = false; boatSprayInst.renderOrder = 4; world.add(boatSprayInst);
    basicTintMats.push({ m: sm, base: new THREE.Color('#f6fffb'), nightMin: 1.0, nightTint: NIGHT_FOAM_TINT }); // v23：尾迹泡沫与岸边白色泡沫同口径，夜间只吃月光/环境光，不再吃 bMul=0.3
    // 船尾上扬扇形水幕（rooster tail fan）：3 片叠层白沫扇，随船尾朝向立起
    const fp = [], fi = [];
    for (let s = 0; s < 3; s++) {
      const o = fp.length / 3, wd = 0.46 + s * 0.07, hh = 0.58 + s * 0.10, bz = 0.10 + s * 0.14;
      fp.push(-wd, 0.05, bz, 0, hh, bz + 0.52, 0, 0.04, bz, wd, 0.05, bz, 0, hh, bz + 0.52);
      fi.push(o, o + 1, o + 2, o + 3, o + 4, o + 5);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setIndex(fi);
    const fm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f6fffb'), transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    boatRoosterFan = new THREE.Mesh(fg, fm); boatRoosterFan.name = 'boatRoosterFan';
    boatRoosterFan.renderOrder = 5; world.add(boatRoosterFan);
    basicTintMats.push({ m: fm, base: new THREE.Color('#f6fffb'), nightMin: 0.82, nightTint: NIGHT_FOAM_TINT });
  }
}
/* 合浦汉墓文物展（铜凤灯/陶壶/琉璃珠） */
const hepuGroup = new THREE.Group(); hepuGroup.name = 'hepu'; hepuGroup.position.set(3.3, GY, -5.4); hepuGroup.rotation.y = 1.35; world.add(hepuGroup); // 往东南挪贴河岸，展台朝河（东偏南）
{
  const stoneMatH = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  const roofMatH = new THREE.MeshToonMaterial({ map: texRoofTile, color: new THREE.Color('#1a8c78'), gradientMap: GRAD4 });
  box(hepuGroup, 2.74, 0.09, 2.04, ARCH_STONE_D, 0, 0.045, 0, { edge: true }); // 台基下碱
  box(hepuGroup, 2.6, 0.14, 1.9, '#a9b2ac', 0, 0.16, 0, { mat: stoneMatH, edge: true });
  box(hepuGroup, 2.68, 0.045, 1.98, ARCH_STONE_L, 0, 0.25, 0); // 台明压边
  box(hepuGroup, 0.9, 0.12, 0.32, '#bcc4bd', 0, 0.06, 1.10); // 前踏步
  [[-1.05, -0.7], [1.05, -0.7], [-1.05, 0.7], [1.05, 0.7]].forEach(([x, z]) => {
    cyl(hepuGroup, 0.11, 0.13, 0.10, ARCH_STONE, x, 0.32, z, { seg: 10 }); // 柱础
    cyl(hepuGroup, 0.07, 0.09, 1.36, '#7a5230', x, 1.05, z, { seg: 8 });
    box(hepuGroup, 0.18, 0.10, 0.18, '#8a5f3d', x, 1.63, z); // 柱头
    box(hepuGroup, 0.28, 0.07, 0.24, '#8c4320', x, 1.71, z); // 斗拱
  });
  box(hepuGroup, 2.34, 0.09, 1.64, '#7a5230', 0, 1.66, 0); // 檐枋
  hipRoof(hepuGroup, 2.55, 0.80, 1.65, roofMatH, '#1a8c78'); // 四角攒尖瓦顶（原3.1顶盖缩小，文物可见）
  box(hepuGroup, 0.44, 0.08, 0.20, '#7a5230', 0, 2.48, 0); // 屋脊
  cyl(hepuGroup, 0.08, 0.1, 0.22, ARCH_GOLD, 0, 2.62, 0, { seg: 8 }); // 脊端宝珠座
  const finH = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), T(ARCH_GOLD)); finH.position.set(0, 2.77, 0); hepuGroup.add(finH);
  [-1.05, 1.05].forEach((sx) => { // 两侧栏杆
    box(hepuGroup, 0.06, 0.05, 1.36, '#8a5f3d', sx, 0.68, 0);
    instParts(hepuGroup, [-0.6, -0.3, 0, 0.3, 0.6].map((rz) => ({ x: sx, y: 0.48, z: rz, w: 0.04, h: 0.34, d: 0.04 })), T(ARCH_WOOD_D), false);
  });
  box(hepuGroup, 2.0, 0.55, 0.9, '#6d4a2f', 0, 0.45, -0.15, { edge: true }); // 展柜后退（加框）
  instParts(hepuGroup, [
    { x: -0.98, y: 0.45, z: 0.31, w: 0.05, h: 0.56, d: 0.05 }, { x: 0.98, y: 0.45, z: 0.31, w: 0.05, h: 0.56, d: 0.05 },
    { x: 0, y: 0.74, z: 0.31, w: 2.0, h: 0.05, d: 0.05 },
  ], T(ARCH_GOLD), false);
  box(hepuGroup, 2.2, 0.28, 1.0, '#9aa5a0', 0, 0.30, 0.55, { mat: stoneMatH, edge: true }); // 亭前展台（文物放大摆前排）
  const bronze = '#a87c3f';
  cyl(hepuGroup, 0.07, 0.13, 0.55, bronze, -0.75, 0.72, 0.55, { seg: 10 }); // 铜凤灯座放大
  const fb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), T(bronze)); fb.position.set(-0.75, 1.05, 0.55); fb.scale.set(1, 0.85, 1.35); hepuGroup.add(fb);
  const fh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), T(bronze)); fh.position.set(-0.75, 1.28, 0.3); hepuGroup.add(fh);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 8), T(bronze)); beak.rotation.x = -Math.PI / 2.3; beak.position.set(-0.75, 1.24, 0.12); hepuGroup.add(beak);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.4, 8), T(bronze)); tail.rotation.x = Math.PI / 2.6; tail.position.set(-0.75, 1.02, 0.92); hepuGroup.add(tail); // 凤尾上翘
  const jar = (x, c) => { // 波斯陶壶放大（双耳+口沿）
    const jb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), T(c)); jb.scale.y = 1.2; jb.scale.z = 0.9; jb.position.set(x, 0.78, 0.55); hepuGroup.add(jb);
    cyl(hepuGroup, 0.12, 0.18, 0.24, c, x, 1.12, 0.55, { seg: 10 });
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), T(c)); rim2.rotation.x = Math.PI / 2; rim2.position.set(x, 1.24, 0.55); hepuGroup.add(rim2);
    [-1, 1].forEach((sg2) => { const ear = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 6, 10, Math.PI), T(c)); ear.position.set(x + sg2 * 0.27, 0.95, 0.55); ear.rotation.z = sg2 > 0 ? -Math.PI / 2 : Math.PI / 2; hepuGroup.add(ear); });
  };
  jar(-0.05, '#b06a48'); jar(0.45, '#7fa08a');
  for (let i = 0; i < 6; i++) { // 琉璃珠串（放大成排）
    const bgm = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), BMat(i % 2 ? '#7fd4c8' : '#c8a2d8'));
    bgm.position.set(0.92, 0.52, 0.35 + i * 0.09); hepuGroup.add(bgm);
  }
}
/* 南珠（开合扇贝托珠 + 三级石阶水池，前中） */
const pearlGroup = new THREE.Group(); pearlGroup.name = 'pearl'; pearlGroup.position.set(0, GY, 5.95); pearlGroup.scale.setScalar(1.22); world.add(pearlGroup);
const texPearl = makeTex(256, 256, (g, w, h) => { // 珠光色阶：月白主体+冷青反射带+暖金底反光+高光点
  const grd = g.createLinearGradient(0, 0, w * 0.4, h);
  grd.addColorStop(0, '#fffdf6'); grd.addColorStop(0.30, '#f7f0e4');
  grd.addColorStop(0.54, '#d6e8f0'); grd.addColorStop(0.72, '#f5e6dc');
  grd.addColorStop(1, '#e4d3b8'); g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(180,214,236,0.42)'; g.fillRect(0, h * 0.45, w, h * 0.09);
  g.fillStyle = 'rgba(255,252,235,0.85)'; g.beginPath(); g.ellipse(w * 0.30, h * 0.25, w * 0.13, h * 0.07, -0.4, 0, 6.28); g.fill();
});
const pearlMat = new THREE.MeshToonMaterial({ color: new THREE.Color('#fffaf0'), map: texPearl, emissive: new THREE.Color('#ffdf9e'), emissiveIntensity: 0.15, gradientMap: GRAD4 });
const pearlGlowMat = new THREE.SpriteMaterial({ map: texGlow, transparent: true, opacity: 0, depthWrite: false });
const SHELL_MAT = new THREE.MeshToonMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, gradientMap: GRAD4, side: THREE.DoubleSide });
let pearlMesh;
{
  // 三级石阶台（统一收口，替原基座与后补两阶重叠）
  const stepMat = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  cyl(pearlGroup, 1.62, 1.72, 0.12, '#9aa5a0', 0, 0.06, 0, { seg: 28, mat: stepMat });
  cyl(pearlGroup, 1.40, 1.50, 0.12, '#a9b2ac', 0, 0.18, 0, { seg: 28, mat: stepMat });
  cyl(pearlGroup, 1.18, 1.28, 0.14, '#bcc2b8', 0, 0.31, 0, { seg: 28, mat: stepMat });
  const carv = [];
  for (let i = 0; i < 28; i++) {
    const a = i / 28 * Math.PI * 2;
    carv.push({ x: Math.cos(a) * 1.47, y: 0.11, z: Math.sin(a) * 1.47, w: 0.028, h: 0.10, d: 0.05, ry: -a });
    if (i % 2 === 0) carv.push({ x: Math.cos(a) * 1.24, y: 0.24, z: Math.sin(a) * 1.24, w: 0.026, h: 0.09, d: 0.045, ry: -a });
  }
  instParts(pearlGroup, carv, T('#7d8884'), false); // 石阶刻槽
  // 水池：石唇 + 浅水面 + 两道水纹亮环
  const poolRim = new THREE.Mesh(new THREE.TorusGeometry(1.10, 0.055, 8, 32), T('#d6d8c8'));
  poolRim.rotation.x = Math.PI / 2; poolRim.position.y = 0.40; pearlGroup.add(poolRim);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.07, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#78bfd0'), transparent: true, opacity: 0.82 }));
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.395; pearlGroup.add(pool);
  for (let i = 0; i < 2; i++) {
    const wr = new THREE.Mesh(new THREE.TorusGeometry(0.52 + i * 0.30, 0.012, 4, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color('#dff6fb'), transparent: true, opacity: 0.55 }));
    wr.rotation.x = Math.PI / 2; wr.position.y = 0.402; pearlGroup.add(wr);
  }
  { // 贝雕弧形铭牌（贴一级石阶外立面，保留原纹样 + 金边框）
    const plaque = new THREE.Mesh(new THREE.CylinderGeometry(1.46, 1.58, 0.24, 16, 1, true, -0.52, 1.04), new THREE.MeshToonMaterial({ map: texShellPanel, gradientMap: GRAD4 }));
    plaque.position.set(0, 0.14, 0); pearlGroup.add(plaque);
    const pf = [];
    for (let k = -2; k <= 2; k++) { const a = k * 0.24; pf.push({ x: Math.sin(a) * 1.54, y: 0.14, z: Math.cos(a) * 1.54, w: 0.022, h: 0.24, d: 0.026, ry: a }); }
    instParts(pearlGroup, pf, T(ARCH_GOLD), false);
  }
  // 下壳：14 瓣扇贝纹 + 内壁珠母层（替原球形贝壳唇石块）
  const lowOut = new THREE.Mesh(clamDomeGeo(1.02, 0.40, 14, false), SHELL_MAT);
  lowOut.rotation.x = Math.PI; lowOut.position.y = 0.86; shadowed(lowOut); pearlGroup.add(lowOut);
  const lowIn = new THREE.Mesh(clamDomeGeo(0.95, 0.35, 14, true), SHELL_MAT);
  lowIn.rotation.x = Math.PI; lowIn.position.y = 0.89; pearlGroup.add(lowIn);
  // 上壳：后铰微启（约 30°），开合姿态清晰，控制体量不似伞盖
  const upper = new THREE.Group(); upper.position.set(0, 0.90, -0.84); upper.rotation.x = -0.50; pearlGroup.add(upper);
  const upOut = new THREE.Mesh(clamDomeGeo(0.82, 0.26, 14, false), SHELL_MAT);
  upOut.position.z = 0.82; shadowed(upOut); upper.add(upOut);
  const upIn = new THREE.Mesh(clamDomeGeo(0.77, 0.22, 14, true), SHELL_MAT);
  upIn.position.set(0, -0.02, 0.82); upper.add(upIn);
  cyl(pearlGroup, 0.05, 0.05, 1.18, ARCH_GOLD, 0, 0.90, -0.84, { seg: 8, rx: Math.PI / 2, cast: false }); // 贝壳铰链
  cyl(pearlGroup, 0.40, 0.46, 0.07, '#b98d5a', 0, 0.84, 0.02, { seg: 18 }); // 金色珠垫
  pearlMesh = new THREE.Mesh(new THREE.SphereGeometry(0.42, 36, 28), pearlMat);
  pearlMesh.position.set(0, 1.06, 0.04);
  // 月白高光 + 冷青反射弧带：让珠子读得出珠光层次
  const pearlHiMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffdf4') });
  const ph1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), pearlHiMat);
  ph1.scale.set(1.05, 0.62, 0.5); ph1.position.set(-0.16, 0.27, 0.30); pearlMesh.add(ph1);
  const ph2 = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), pearlHiMat);
  ph2.position.set(0.13, 0.10, 0.38); pearlMesh.add(ph2);
  const refl = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.022, 5, 24, Math.PI * 0.85), new THREE.MeshBasicMaterial({ color: new THREE.Color('#cfe9f5'), transparent: true, opacity: 0.55 }));
  refl.rotation.set(0.4, -0.3, 0.6); pearlMesh.add(refl);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.018, 6, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c4'), transparent: true, opacity: 0.52 }));
  halo.rotation.x = 1.05; halo.position.copy(pearlMesh.position); pearlGroup.add(halo);
  shadowed(pearlMesh); pearlGroup.add(pearlMesh);
  const pglow = new THREE.Sprite(pearlGlowMat); pglow.scale.set(2.35, 2.35, 1); pglow.position.set(0, 1.06, 0.04); pglow.renderOrder = 8; pearlGroup.add(pglow);
  regFx(pearlGroup, 2, '南珠魂 · 发光');
}
/* （独立贝雕屏风已删——反复穿模/藏着/认不出；贝雕改做南珠台座弧形铭牌，见pearlGroup石座） */
/* 中轴街区填充（南珠魂→桥头主轴：石板道/灯柱/圆树/绿篱/花坛/长椅，填中央空地） */
const centerGroup = new THREE.Group(); centerGroup.name = 'centeraxis'; world.add(centerGroup);
{
  const slabMatA = new THREE.MeshToonMaterial({ map: texStone, gradientMap: GRAD4 });
  for (let i = 0; i < 11; i++) { // 中轴石板（z 5.4 → -3.6）
    box(centerGroup, 1.15, 0.07, 0.72, '#cfc4a8', 0, GY + 0.07, 5.4 - i * 0.9, { mat: slabMatA, cast: false, ry: (i % 2 ? 0.03 : -0.03) });
  }
  for (let i = 0; i < 4; i++) { // 横向石板（轴道→外沙桥 ramp，西接 -2.0）
    box(centerGroup, 0.95, 0.07, 1.15, '#cfc4a8', 1.0 + i * 0.92, GY + 0.07, -2.2, { mat: slabMatA, cast: false });
  }
  const lampPost = (px, pz) => { // 路灯：八角石基座 + 收分灯杆 + 铜箍 + 弯臂悬灯（保留点亮联动）
    const g = new THREE.Group(); g.position.set(px, GY, pz); centerGroup.add(g);
    cyl(g, 0.14, 0.18, 0.12, ARCH_STONE_D, 0, 0.06, 0, { seg: 8 });
    cyl(g, 0.095, 0.12, 0.12, ARCH_STONE_L, 0, 0.17, 0, { seg: 8 });
    cyl(g, 0.042, 0.065, 1.34, '#37474f', 0, 0.90, 0, { seg: 8 });
    cyl(g, 0.075, 0.075, 0.05, ARCH_GOLD, 0, 0.32, 0, { seg: 8, cast: false });
    cyl(g, 0.068, 0.068, 0.05, ARCH_GOLD, 0, 1.50, 0, { seg: 8, cast: false });
    const dir = px > 0 ? -1 : 1;
    const arm = box(g, 0.30, 0.04, 0.04, '#37474f', dir * 0.15, 1.59, 0); arm.rotation.z = dir * 0.22;
    cyl(g, 0.011, 0.011, 0.14, '#37474f', dir * 0.28, 1.53, 0, { seg: 5, cast: false });
    addLantern(g, dir * 0.28, 1.40, 0, 1.15);
    archLanternCage(g, dir * 0.28, 1.40, 0, 1.15);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), T(ARCH_GOLD)); fin.position.set(0, 1.62, 0); g.add(fin);
  };
  for (let i = 0; i < 2; i++) { const pz = 3.6 - i * 1.4; [-0.8, 0.8].forEach((px) => lampPost(px, pz)); }
  // v16：榕树（宽冠+气根）与圆冠树交替，分叉枝干可读、三层明暗树冠；每棵 2 drawCalls
  forkedTree(centerGroup, -1.7, GY, 4.6, 1.05, 161, 'banyan');
  forkedTree(centerGroup, 1.7, GY, 4.6, 0.95, 162, 'round');
  forkedTree(centerGroup, -2.0, GY, 2.0, 0.88, 163, 'round');
  forkedTree(centerGroup, 2.0, GY, 2.0, 1.10, 164, 'banyan');
  const planter = (x, z, seed) => { // 石砌花坛：压顶石框 + 泥土 + 灌木簇 + 小花
    const g = new THREE.Group(); g.position.set(x, GY, z); centerGroup.add(g);
    box(g, 1.28, 0.26, 0.62, '#9aa5a0', 0, 0.13, 0, { edge: true });
    box(g, 1.36, 0.06, 0.70, ARCH_STONE_L, 0, 0.29, 0);
    box(g, 1.12, 0.04, 0.46, '#6d5a46', 0, 0.30, 0, { cast: false });
    bushCluster(g, -0.32, 0.32, 0, 0.52, seed); bushCluster(g, 0.34, 0.32, 0.02, 0.52, seed + 1);
    const flA = [], flB = [];
    for (let i = 0; i < 8; i++) (i % 2 ? flA : flB).push({ x: -0.45 + (i % 4) * 0.30, y: 0.54, z: i < 4 ? -0.14 : 0.16, w: 0.06, h: 0.06, d: 0.06 });
    instParts(g, flA, T('#f2d67c'), false); instParts(g, flB, T('#e88ba0'), false);
  };
  planter(2.95, 3.55, 81); planter(2.95, 0.45, 85);
  const bench = (x, z, ry) => { // 长椅：条板座面/靠背 + 铸铁腿 + 扶手（只摆干地，不插泥滩）
    const g = new THREE.Group(); g.position.set(x, GY, z); g.rotation.y = ry; centerGroup.add(g);
    const slats = [];
    for (let i = 0; i < 3; i++) slats.push({ x: 0, y: 0.34, z: -0.12 + i * 0.12, w: 0.98, h: 0.035, d: 0.09 });
    for (let i = 0; i < 2; i++) slats.push({ x: 0, y: 0.48 + i * 0.13, z: 0.20, w: 0.98, h: 0.09, d: 0.032 });
    instParts(g, slats, T('#8a6a45'), false);
    const iron = [];
    [-0.42, 0.42].forEach((lx) => {
      iron.push({ x: lx, y: 0.16, z: -0.12, w: 0.055, h: 0.32, d: 0.055 });
      iron.push({ x: lx, y: 0.16, z: 0.16, w: 0.055, h: 0.32, d: 0.055 });
      iron.push({ x: lx, y: 0.48, z: 0.20, w: 0.045, h: 0.36, d: 0.045, rx: -0.12 });
      iron.push({ x: lx, y: 0.44, z: 0.02, w: 0.05, h: 0.04, d: 0.36 }); // 扶手
    });
    instParts(g, iron, T('#37474f'), false);
  };
  bench(1.35, 0.30, Math.PI / 2); bench(1.35, -1.45, Math.PI / 2);
  { // 渔港道具成组：盘卷渔网 + 浮球串 + 竹筐 + 木箱（合批 1 drawCall，紧靠运河西岸）
    const fg = new THREE.Mesh(fishingGearGeo(), PROP_MAT);
    fg.position.set(3.95, GY, 0.35); shadowed(fg); centerGroup.add(fg);
  }
  [[-3.0, 3.2, 0.88, 181], [1.6, 3.4, 0.78, 182], [3.1, 1.3, 0.82, 183], [-1.3, -2.9, 0.86, 184]].forEach(([x, z, s, seed]) => {
    bushCluster(centerGroup, x, GY, z, s, seed); // 替光滑绿球：多团块+明暗层次
  });
  regFx(centerGroup, 1, '中轴灯柱 · 亮灯');
}
/* 地面起伏：草丘 / NW灌木 / 岩岸 / 广场台阶 / 骑楼门前台（v16：多色阶切面+成组礁石+湿痕） */
{
  const moundGeo = (r, sy, dark, light, seed) => {
    const rr = mulberry32(seed), g = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), th = Math.atan2(z, x), k = 1 + 0.08 * Math.sin(th * 5 + seed) + 0.04 * Math.sin(th * 9 - seed);
      p.setXYZ(i, x * k, y * sy + Math.sin(th * 7 + seed) * 0.02, z * k);
    }
    g.computeVertexNormals();
    const col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) { c.set(p.getY(i) > r * sy * 0.25 ? light : dark); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  };
  const mound = (x, z, r, c, sy, seed) => {
    const dark = c === '#dcc795' || c === '#e0cda4' ? '#c8b183' : '#7fa873';
    const light = c === '#dcc795' || c === '#e0cda4' ? '#e8d8ae' : '#b0cf9c';
    const m = new THREE.Mesh(moundGeo(r, sy || 0.24, dark, light, seed || 7), NAT_LEAF_MAT);
    m.position.set(x, GY + 0.02, z); m.castShadow = false; m.receiveShadow = true; world.add(m);
  };
  mound(-6.6, -4.6, 1.7, '#8fb573', 0.24, 11); mound(-1.1, -5.9, 1.5, '#9dc49a', 0.24, 12); mound(-6.9, 3.7, 1.25, '#a8bf7d', 0.24, 13);
  mound(2.3, -3.3, 1.05, '#dcc795', 0.2, 14); mound(-4.9, -7.0, 1.35, '#9dc49a', 0.24, 15); mound(3.9, 4.0, 0.95, '#e0cda4', 0.2, 16);
  mound(-7.2, -0.8, 1.1, '#93b578', 0.24, 17); mound(0.6, -6.9, 0.9, '#9dc49a', 0.2, 18);
  // NW 角灌木丛：多团块层叠（替光滑绿球）
  bushCluster(world, -6.9, GY, -6.1, 0.92, 191);
  bushCluster(world, -6.1, GY, -6.7, 0.72, 192);
  bushCluster(world, -7.3, GY, -5.4, 0.66, 193);
  // 岩岸：西缘与北缘成组切面礁石（大小错落，底部湿痕色带，合批 1 drawCall）
  const rockGeos = [], haloItems = [], rockRng = mulberry32(207);
  const addRock = (x, z, r, rot, seed) => {
    const g = facetedRockGeo(r, seed, '#838a89');
    g.rotateY(rot); g.scale(1.25, 0.72, 1); g.translate(x, GY + r * 0.30, z);
    rockGeos.push(g);
    haloItems.push({ x, z, r: r * 1.45 });
  };
  [[-7.65, -3.3, 0.50], [-7.7, -2.0, 0.40], [-7.6, -0.7, 0.55], [-1.2, -7.65, 0.45], [0.1, -7.7, 0.38], [2.6, -7.6, 0.50], [3.7, -7.65, 0.36], [-7.7, 4.6, 0.42], [-7.65, 5.9, 0.34]].forEach(([x, z, r], i) => {
    addRock(x, z, r, i * 1.7, 210 + i);
    addRock(x + (rockRng() - 0.5) * 0.62, z + (rockRng() - 0.5) * 0.62, r * (0.46 + rockRng() * 0.24), rockRng() * 6, 230 + i);
    if (i % 2 === 0) addRock(x + (rockRng() - 0.5) * 0.9, z + (rockRng() - 0.5) * 0.9, r * 0.34, rockRng() * 6, 250 + i);
  });
  const shoreRock = new THREE.Mesh(mergeFlat(rockGeos), NAT_ROCK_MAT); shadowed(shoreRock); world.add(shoreRock);
  { // 岩脚湿痕环：贴沙滩/水线的深色湿沙晕，与礁石底部湿色带衔接
    const hg = new THREE.CircleGeometry(1, 12); hg.rotateX(-Math.PI / 2);
    const hi = new THREE.InstancedMesh(hg, new THREE.MeshBasicMaterial({ color: new THREE.Color('#9aab9f'), transparent: true, opacity: 0.45, depthWrite: false }), haloItems.length);
    const dm = new THREE.Object3D();
    haloItems.forEach((it, i) => { dm.position.set(it.x, GY + 0.012, it.z); dm.scale.set(it.r, 1, it.r * 0.8); dm.updateMatrix(); hi.setMatrixAt(i, dm.matrix); });
    hi.instanceMatrix.needsUpdate = true; world.add(hi);
  }
  // （南珠魂三级石阶台已并入 pearlGroup 建模，消除重叠面）
  // 银滩补沙丘（切面多色阶沙丘）
  mound(-7.3, 7.6, 0.85, '#e7dcc2', 0.30, 41);
  mound(-3.4, 7.8, 0.70, '#e7dcc2', 0.30, 42);
  mound(-6.2, 5.2, 0.60, '#e0cda4', 0.30, 43);
  // 骑楼门前人行台
  box(world, 6.2, 0.15, 0.75, '#c9b995', 4.9, GY + 0.05, 7.62, { cast: false });
}
/* ---------- P5 交互状态机 / 环境动画 / 环绕控制 / 主循环 ---------- */
camera.near = 0.25; camera.far = 250; camera.updateProjectionMatrix(); // near:far = 1000:1
const DUR = [7, 8, 8, 10];
const FX_NAMES = ['火山岛 · 五彩滩', '骑楼侨港 · 外沙桥', '大士阁南珠 · 灯塔扫海', '海环快艇 · 环岛'];
const lastDurations = [0, 0, 0, 0], runCounts = [0, 0, 0, 0];
let simT = 0, active = -1, activeStart = 0, endcardUntil = -1, smokeAcc = 0, beamAcc = 0;
const lanternOn = new THREE.Color('#ffd98a'), lanternOff = new THREE.Color('#8a7a5a');
const topLampOff = new THREE.Color('#6b5a3a'), pearlGlowCol = new THREE.Color('#ffe9b0'), pearlBaseCol = new THREE.Color('#e9dcc0');
const strataGlow = strataList.map((s) => { const c = s.base.clone(); c.offsetHSL(0.02, 0.35, 0.10); return c; });
const tagEl = document.getElementById('tag'), endcardEl = document.getElementById('endcard');
function showEndcard(text) { endcardEl.textContent = text; endcardEl.classList.add('show'); endcardUntil = simT + 3.2; }
/* v33 四点温和标记：小光圈 + 名称小字，呼吸微动、夜间发亮，触发后淡出并在结束后冷却 2.2s 渐回；不拦截点击。 */
const MARK_NAMES = ['火山岛', '骑楼侨港', '大士阁南珠', '海环快艇'];
const MARK_ANCHORS = [V3(-5.85, GY + 4.55, 0.85), V3(6.1, GY + 2.55, 7.1), V3(0, GY + 4.05, 5.95), V3(0, 0, 0)];
const markWrap = document.createElement('div'); markWrap.id = 'fxMarks'; document.body.appendChild(markWrap);
const fxMarks = MARK_NAMES.map((nm) => { const d = document.createElement('div'); d.className = 'fxmark';
  d.innerHTML = '<span class="ring"></span><span class="lbl">' + nm + '</span>'; markWrap.appendChild(d); return d; });
const markFade = [1, 1, 1, 1], markEnd = [-1, -1, -1, -1];
const _mkPos = new THREE.Vector3();
function updateFxMarkers(t, dt) {
  for (let i = 0; i < 4; i++) {
    const d = fxMarks[i];
    const cool = (active < 0 && markEnd[i] >= 0 && simT - markEnd[i] < 2.2);
    const target = (active === i || cool) ? 0.0 : (active >= 0 ? 0.42 : 1.0);
    markFade[i] += (target - markFade[i]) * Math.min(1, dt * 7);
    const br = 0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.45);
    _mkPos.copy(i === 3 ? speedboat.position : MARK_ANCHORS[i]);
    _mkPos.y += (i === 3 ? 1.55 : 0) + Math.sin(t * 1.5 + i * 1.1) * 0.12;
    _mkPos.project(camera);
    const onScreen = _mkPos.z > -1 && _mkPos.z < 1 && Math.abs(_mkPos.x) < 0.92 && Math.abs(_mkPos.y) < 0.90;
    const op = onScreen ? markFade[i] * (0.80 + 0.20 * br) : 0;
    d.style.opacity = op.toFixed(3);
    d.style.display = op < 0.015 ? 'none' : 'flex';
    if (op < 0.015) continue;
    d.style.left = ((_mkPos.x * 0.5 + 0.5) * window.innerWidth).toFixed(1) + 'px';
    d.style.top = ((-_mkPos.y * 0.5 + 0.5) * window.innerHeight).toFixed(1) + 'px';
    d.style.transform = 'translate(-50%,-50%) scale(' + (0.94 + 0.10 * br).toFixed(3) + ')';
    d.classList.toggle('night', nightLamp > 0.45);
  }
}
function trigger(i) {
  if (active >= 0 || i < 0 || i > 3) return false;
  active = i; activeStart = simT; runCounts[i]++; markFade[i] = 0; markEnd[i] = -1;
  playInteractionSound(i); // v25：0火山/1骑楼人声/2南珠光效/3快艇引擎+破浪，各有专属时长；不再让交互1/3只响 tick
  return true;
}
const segT = (p, a, b) => sstep(a, b, p);
const envOf = (p) => sstep(0, 0.16, p) * (1 - sstep(0.84, 1, p));
function sailPose(p) {
  let z;
  if (p < 0.26) z = lerp(SAIL_START.z, -1.05, segT(p, 0, 0.26));
  else if (p < 0.34) z = -1.05;
  else if (p < 0.50) z = lerp(-1.05, -3.55, segT(p, 0.34, 0.50));
  else if (p < 0.58) z = lerp(-3.55, SAIL_END.z, segT(p, 0.50, 0.58));
  else if (p < 0.64) z = SAIL_END.z;
  else if (p < 0.72) z = lerp(SAIL_END.z, -3.55, segT(p, 0.64, 0.72));
  else if (p < 0.78) z = -3.55;
  else if (p < 0.90) z = lerp(-3.55, SAIL_START.z, segT(p, 0.78, 0.90));
  else z = SAIL_START.z;
  const foldA = segT(p, 0.26, 0.34) * (1 - segT(p, 0.48, 0.56));
  const foldB = segT(p, 0.72, 0.78) * (1 - segT(p, 0.88, 0.96));
  const fold = Math.max(foldA, foldB);
  let ry = Math.PI * segT(p, 0.58, 0.64);
  if (p >= 0.90) ry = Math.PI + Math.PI * segT(p, 0.90, 1.0);
  sailBoat.position.set(SAIL_START.x, SAIL_START.y + Math.sin(simT * 2.3) * 0.025, z);
  sailBoat.rotation.set(Math.sin(simT * 1.7) * 0.02, ry, Math.sin(simT * 2.1) * 0.02);
  if (mastGroup) mastGroup.rotation.x = -1.45 * fold; // 折得更平（桅尖净空拱顶，不穿模）
  if (sailMesh) { // 收帆：过桥时帆布卷小下滑、横桁缩短贴桅（折桅翻转会把帆面扫出桥洞，必须收）
    sailMesh.scale.set(1 - 0.72 * fold, 1 - 0.68 * fold, 1);
    sailMesh.position.set(0, lerp(1.62, 0.9, fold), lerp(0.42, 0.12, fold));
  }
  sailYards.forEach((ym) => { ym.scale.set(1, 1, 1 - 0.78 * fold); });
  updateFlag(0.016, fold * 2.1, simT, 0.05); // 旗被拱洞压折→出洞弹簧弹回（欠阻尼超调）
}
function updateFlag(dt, target, t, waveAmp) {
  const acc = (target - flagSpring.a) * 110 - flagSpring.v * 7; // k=110 c=7 欠阻尼
  flagSpring.v += acc * dt; flagSpring.a += flagSpring.v * dt;
  flagSpring.a = clamp(flagSpring.a, -0.9, 2.8);
  flagSegs.forEach((s, i) => { s.rotation.x = flagSpring.a / 3 + Math.sin(t * 3.1 + i * 1.3) * waveAmp * (i + 1) * 0.4; });
}
function updateSpeedboat(t, pBoat) {
  const a = pBoat < 0 ? BOAT_A0 : BOAT_A0 - pBoat * Math.PI * 2;
  const rr = boatPathR(a);
  const bx = Math.cos(a) * rr, bz = Math.sin(a) * rr;
  const fx = Math.sin(a), fz = -Math.cos(a); // 船头方向（与 -a 偏航一致）
  const sx = Math.cos(a), sz = Math.sin(a);  // 右舷方向
  // 四点采样同一海浪场，升沉+横摇+纵摇与浪相位呼应；环岛时叠加克制的艏仰与速度感
  const hBow = seaWave(bx + fx * 1.35, bz + fz * 1.35, t);
  const hStern = seaWave(bx - fx * 1.25, bz - fz * 1.25, t);
  const hPort = seaWave(bx - sx * 0.62, bz - sz * 0.62, t);
  const hStbd = seaWave(bx + sx * 0.62, bz + sz * 0.62, t);
  const moving = pBoat >= 0;
  const pitch = Math.atan2(hBow - hStern, 2.6) * 0.9 + (moving ? 0.052 + 0.016 * Math.sin(t * 4.2 + a * 3) : 0);
  const roll = Math.atan2(hStbd - hPort, 1.24) * 0.9 + (moving ? -0.03 * Math.sin(a * 2) : 0);
  const heave = (hBow + hStern + hPort + hStbd) * 0.25 + Math.sin(t * 0.92 + a) * 0.014;
  speedboat.position.set(bx, BOAT_Y + heave, bz);
  speedboat.rotation.set(0, -a, 0);
  boatBody.rotation.set(pitch, 0, roll);
  if (boatFlagMesh) boatFlagMesh.rotation.y = Math.sin(t * 6.2 + a) * 0.24 + (moving ? 0.30 : 0.06);
  const fade = pBoat < 0 ? 0 : sstep(0.015, 0.08, pBoat) * (1 - sstep(0.92, 0.995, pBoat));
  if (boatSprayInst) {
    const dm = boatSprayDummy;
    const spd = 0.16 + 0.84 * fade; // idle 收小、航行满幅
    const sternX = bx - fx * 1.50, sternZ = bz - fz * 1.50, sternY = BOAT_Y + heave + 0.16;
    const bowX = bx + fx * 1.35, bowZ = bz + fz * 1.35;
    if (boatRoosterFan) {
      boatRoosterFan.position.set(sternX, sternY - 0.02, sternZ);
      boatRoosterFan.rotation.set(0, -a, 0);
      boatRoosterFan.scale.set(0.75 + 0.25 * fade, (0.18 + 0.82 * fade) * (0.92 + 0.08 * Math.sin(t * 11)), 0.8 + 0.2 * fade);
      boatRoosterFan.material.opacity = 0.16 + 0.48 * fade;
    }
    for (let i = 0; i < 32; i++) { // 0..31 船尾白色水花扇（rooster tail）：世界坐标抛物线高抛轨迹
      const age = (t * 1.75 + i / 32) % 1;
      const spread = ((i * 7) % 11 - 5) / 5;
      const back = age * (1.45 + 0.75 * Math.abs(spread));
      const wx = sternX - fx * back + sx * spread * age * 0.70;
      const wz = sternZ - fz * back + sz * spread * age * 0.70;
      const wy = sternY + (2.10 * age - 2.00 * age * age) * spd;
      const sz0 = (0.10 + 0.16 * Math.sin(age * Math.PI)) * spd * (1 - 0.28 * Math.abs(spread));
      dm.position.set(wx, wy, wz); dm.rotation.set(age * 3, i * 1.7, 0);
      dm.scale.set(sz0 * (1 + age * 0.5), sz0 * 0.78, sz0 * (1 + age * 0.5));
      dm.updateMatrix(); boatSprayInst.setMatrixAt(i, dm.matrix);
      boatSprayCol.set(age > 0.72 ? '#dbf3ee' : '#f8fffc'); boatSprayInst.setColorAt(i, boatSprayCol);
    }
    for (let j = 0; j < 48; j++) { // 32..79 V 形尾迹泡沫带（左右各 24 团密排，沿真实航迹外扩贴海面）
      const side = j < 24 ? -1 : 1, k = j % 24;
      const ta = a + 0.025 + k * 0.032, tr = boatPathR(ta), lat = 0.20 + k * 0.050;
      const wx = Math.cos(ta) * (tr + side * lat), wz = Math.sin(ta) * (tr + side * lat);
      const wy = BOAT_Y + seaWave(wx, wz, t) + 0.035;
      const kf = k / 23, sz0 = (0.16 + k * 0.011) * (0.10 + 0.90 * fade) * (1 - kf * kf * 0.40);
      dm.position.set(wx, wy, wz); dm.rotation.set(0, ta + side * 0.4, 0);
      dm.scale.set(sz0 * 1.25, sz0 * 0.22, sz0 * 2.05);
      dm.updateMatrix(); boatSprayInst.setMatrixAt(32 + j, dm.matrix);
      boatSprayCol.set(kf > 0.6 ? '#d4f0e9' : '#f6fffb'); boatSprayInst.setColorAt(32 + j, boatSprayCol);
    }
    for (let j = 0; j < 16; j++) { // 80..95 船首/舷侧喷溅（左右各 8 滴，细碎贴水）
      const side = j < 8 ? -1 : 1, k = j % 8, age = (t * 2.1 + k / 8) % 1;
      const srcX = k < 4 ? bowX : bx + sx * side * 0.56;
      const srcZ = k < 4 ? bowZ : bz + sz * side * 0.56;
      const wx = srcX + sx * side * (0.14 + age * 0.42) - fx * age * 0.25;
      const wz = srcZ + sz * side * (0.14 + age * 0.42) - fz * age * 0.25;
      const wy = BOAT_Y + seaWave(wx, wz, t) + 0.05 + (0.52 * age - 0.72 * age * age) * spd;
      const sz0 = (0.055 + 0.055 * Math.sin(age * Math.PI)) * spd;
      dm.position.set(wx, wy, wz); dm.rotation.set(age * 2.5, k * 1.1, side * 0.4);
      dm.scale.set(sz0, sz0 * 1.15, sz0);
      dm.updateMatrix(); boatSprayInst.setMatrixAt(80 + j, dm.matrix);
      boatSprayCol.set('#f8fffc'); boatSprayInst.setColorAt(80 + j, boatSprayCol);
    }
    boatSprayInst.instanceMatrix.needsUpdate = true;
    if (boatSprayInst.instanceColor) boatSprayInst.instanceColor.needsUpdate = true;
  }
}
/* ================= 时辰圆盘 · 天气 · 音效 ================= */
let timeHour = 8.8, weatherMode = 'sun', nightLamp = 0, crabF = 1, prevNightOn = false;
const SKY_NIGHT = new THREE.Color('#141f38'), SKY_DAY = new THREE.Color('#afe5fa'), SKY_DUSK = new THREE.Color('#f6a56f'), SKY_RAIN = new THREE.Color('#8ca6ba'); // v28：地平浅色，配天顶深蓝渐变
const SKY_TOP_NIGHT = new THREE.Color('#08142d'), SKY_TOP_DAY = new THREE.Color('#2a9de2'), SKY_TOP_DUSK = new THREE.Color('#4a68a8'), SKY_TOP_RAIN = new THREE.Color('#5c7d98'); // v28：天顶色
const SUN_DAY = new THREE.Color('#fff9ec'), SUN_DUSK = new THREE.Color('#ff8a3d'), SUN_NIGHT = new THREE.Color('#8fb0e8'); // v28：日光近中性亮白，云顶不偏米灰
const skyCol = new THREE.Color(), skyTopCol = new THREE.Color(), skyMidCol = new THREE.Color();
const SHICHEN = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
function shichenName(h) { return SHICHEN[Math.floor(((h + 1) % 24) / 2)] + '时'; }
/* ---- 音效引擎 v25：外置素材（水声/背景乐嵌入）沿用；程序合成交互声改为统一SFX总线 ----
   v24 根因：trigger() 只给交互0装了 playRumble()、交互2装了双咔哒，交互1/3都落进 else playTick()（0.07s）。
   因此快艇10s全程只有起触发时的一声“嘀”，没有引擎/水花声音节点；指针触摸解锁本身正常。v25只改声音。 */
let audioCtx = null, bgmEl = null, waterEl = null, soundOn = true, bgmOn = true, audioStarted = false;
let nextGullCry = 1.5;
let audioMaster = null, sfxBus = null, sfxOut = null, bgmBus = null, waterBus = null, sfxState = null;
const sfxLog = [];
const AUDIO_MIX = { sfx: 0.38 }; // SFX 总线；实测交互平均RMS低于BGM+水环境底噪，背景乐/水保留原 .42/.13 元素音量
function audioNoiseBuffer(dur, mode, seed) {
  const sr = audioCtx.sampleRate, n = Math.max(1, Math.ceil(dur * sr)), buf = audioCtx.createBuffer(1, n, sr), d = buf.getChannelData(0), r = mulberry32(seed >>> 0);
  if (mode === 'brown') { let b = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.2; } }
  else if (mode === 'pink') { let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.16; } }
  else { for (let i = 0; i < n; i++) d[i] = r() * 2 - 1; }
  return buf;
}
function audioSyllableBuffer(dur, level, seed) { // 4–9Hz 随机音节包络（带停顿），低通噪声经带通后像远处多人低语
  const sr = 4000, n = Math.ceil(dur * sr), buf = audioCtx.createBuffer(1, n, sr), d = buf.getChannelData(0), r = mulberry32(seed >>> 0);
  let left = 0, target = 0, cur = 0; const a = 1 - Math.exp(-1 / (sr * 0.018));
  for (let i = 0; i < n; i++) {
    left -= 1 / sr;
    if (left <= 0) { const q = r(); target = q < 0.24 ? 0.04 : (0.32 + 0.68 * r()); left = 0.09 + r() * 0.16; }
    cur += (target - cur) * a; d[i] = cur * level;
  }
  return buf;
}
function sfxRegister(kind, label, t0, dur, data) {
  const ev = Object.assign({ kind, label, duration: dur, startAudio: t0, startSim: simT, stopped: false }, data);
  sfxState = ev;
  const meta = { id: sfxLog.length + 1, kind, label, duration: dur, startAudio: +t0.toFixed(4), startSim: +simT.toFixed(3), ...(ev.meta || {}) };
  sfxLog.push(meta); if (sfxLog.length > 32) sfxLog.shift();
  return ev;
}
function stopInteractionSound() {
  const s = sfxState; if (!s) return;
  if (audioCtx) {
    const now = audioCtx.currentTime;
    for (const src of (s.sources || [])) { try { src.stop(now + 0.035); } catch (e) {} }
    for (const g of (s.gains || [])) { try { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0.0001, now, 0.012); } catch (e) {} }
  }
  s.stopped = true; sfxState = null;
}
function initAudio() {
  if (audioStarted && audioCtx) { if (audioCtx.state === 'suspended' && soundOn) audioCtx.resume().catch(() => {}); return; }
  let ac = null; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; }
  if (!ac) { audioStarted = false; audioCtx = null; return; }
  audioCtx = ac; audioStarted = true;
  audioMaster = ac.createGain(); audioMaster.gain.value = 1; audioMaster.connect(ac.destination);
  bgmBus = ac.createGain(); bgmBus.gain.value = 1; bgmBus.connect(audioMaster);
  waterBus = ac.createGain(); waterBus.gain.value = 1; waterBus.connect(audioMaster);
  sfxBus = ac.createGain(); sfxBus.gain.value = AUDIO_MIX.sfx;
  sfxOut = ac.createDynamicsCompressor(); sfxOut.threshold.value = -8; sfxOut.knee.value = 6; sfxOut.ratio.value = 12; sfxOut.attack.value = 0.002; sfxOut.release.value = 0.12;
  sfxBus.connect(sfxOut); sfxOut.connect(audioMaster);
  const AD = (typeof AUDIO_DATA !== 'undefined' && AUDIO_DATA) ? AUDIO_DATA : {};
  // 外置 BGM/水底噪也接入同一 WebAudio master（经 MediaElementSource），用于统一静音/可测混合总线；元素音量仍为原 0.42/0.13。
  if (AD.bgm) { bgmEl = new Audio(AD.bgm); bgmEl.loop = true; bgmEl.volume = 0.42; try { ac.createMediaElementSource(bgmEl).connect(bgmBus); } catch (e) {} if (bgmOn) bgmEl.play().catch(() => {}); }
  if (AD.water) { waterEl = new Audio(AD.water); waterEl.loop = true; waterEl.volume = 0.13; try { ac.createMediaElementSource(waterEl).connect(waterBus); } catch (e) {} waterEl.play().catch(() => {}); }
  initRainAudio();
}
/* ---- v26 雨声：程序合成四层（雨幕宽带 + 低频闷响 + 打叶颗粒 + 打水面细滴），
   强度随雨势平滑起落；独立 rainBus → rainAnalyser → audioMaster，齿轮静音 suspend 同步管住。 ---- */
let rainBus = null, rainAnalyser = null, rainSources = null, rainStrength = 0, rainAudioRunning = false, rainAudioLog = [], lastRainRealMs = 0;
const RAIN_MIX = { master: 0.42, curtain: 0.26, air: 0.11, low: 0.14, leaf: 0.16, surface: 0.14, drops: 0.13 };
function rainGrainBuffer(dur, seed, rate, decay) { // 稀疏雨滴脉冲：每滴为短噪声爆点，按指数衰减，循环无缝
  const sr = audioCtx.sampleRate, n = Math.ceil(dur * sr), buf = audioCtx.createBuffer(1, n, sr), d = buf.getChannelData(0), r = mulberry32(seed >>> 0);
  let next = 0;
  while (next < n) {
    const len = Math.floor(sr * (0.004 + r() * 0.010));
    let env = 0.25 + 0.75 * r();
    const dk = Math.exp(-1 / (sr * decay));
    for (let i = 0; i < len && next + i < n; i++) { d[next + i] += (r() * 2 - 1) * env; env *= dk; }
    next += Math.floor(sr / rate * (0.35 + r() * 1.3));
  }
  return buf;
}
function initRainAudio() {
  if (!audioCtx || rainBus) return;
  const ctx = audioCtx, dur = 6.0;
  rainBus = ctx.createGain(); rainBus.gain.value = 0;
  rainAnalyser = ctx.createAnalyser(); rainAnalyser.fftSize = 1024;
  rainBus.connect(rainAnalyser); rainAnalyser.connect(audioMaster);
  const mk = (buf, type, freq, Q, level) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = Q;
    const g = ctx.createGain(); g.gain.value = level;
    src.connect(f).connect(g).connect(rainBus); src.start();
    return { src, f, g };
  };
  const pink = audioNoiseBuffer(dur, 'pink', 260101), white = audioNoiseBuffer(dur, 'white', 260102), brown = audioNoiseBuffer(dur, 'brown', 260103);
  rainSources = {
    curtain: mk(pink, 'bandpass', 1550, 0.38, RAIN_MIX.curtain),
    air: mk(white, 'lowpass', 5800, 0.50, RAIN_MIX.air),
    low: mk(brown, 'lowpass', 320, 0.60, RAIN_MIX.low),
    leaf: mk(rainGrainBuffer(dur, 260201, 26, 0.0022), 'bandpass', 3900, 0.85, RAIN_MIX.leaf),
    surface: mk(rainGrainBuffer(dur, 260202, 18, 0.0036), 'bandpass', 1750, 0.70, RAIN_MIX.surface),
    drops: mk(rainGrainBuffer(dur, 260203, 9, 0.0060), 'bandpass', 820, 1.10, RAIN_MIX.drops),
  };
}
function rainWaveform() {
  if (!rainAnalyser) return { rms: 0, peak: 0, waveform: [] };
  const arr = new Float32Array(rainAnalyser.fftSize);
  rainAnalyser.getFloatTimeDomainData(arr);
  let s = 0, peak = 0;
  for (let i = 0; i < arr.length; i++) { s += arr[i] * arr[i]; peak = Math.max(peak, Math.abs(arr[i])); }
  const waveform = [];
  for (let i = 0; i < 64; i++) waveform.push(+arr[i * 16].toFixed(4));
  return { rms: +Math.sqrt(s / arr.length).toFixed(5), peak: +peak.toFixed(5), waveform };
}
function updateRainAudio() {
  const nowMs = performance.now();
  const dtReal = lastRainRealMs ? clamp((nowMs - lastRainRealMs) / 1000, 0, 0.25) : 0;
  lastRainRealMs = nowMs;
  const target = (weatherMode === 'rain' && soundOn) ? 1 : 0;
  rainStrength += (target - rainStrength) * Math.min(1, dtReal * (target > rainStrength ? 2.2 : 1.5));
  if (Math.abs(target - rainStrength) < 0.0005) rainStrength = target;
  if (rainBus && audioCtx) {
    const gust = 0.90 + 0.10 * Math.sin(simT * 0.47) + 0.05 * Math.sin(simT * 1.13 + 1.2);
    rainBus.gain.value = soundOn ? rainStrength * gust * RAIN_MIX.master : 0;
    if (rainSources) rainSources.curtain.f.frequency.value = 1300 + 650 * gust;
    const on = rainStrength > 0.02 && soundOn;
    if (on !== rainAudioRunning) {
      rainAudioRunning = on;
      rainAudioLog.push({ event: on ? 'start' : 'stop', audioT: +audioCtx.currentTime.toFixed(3), simT: +simT.toFixed(3), weather: weatherMode, strength: +rainStrength.toFixed(4) });
      if (rainAudioLog.length > 32) rainAudioLog.shift();
    }
  }
}
window.addEventListener('pointerdown', () => { initAudio(); if (audioCtx && audioCtx.state === 'suspended' && soundOn) audioCtx.resume().catch(() => {}); }, { passive: true });
function playTick() {
  if (!audioCtx || !soundOn) return;
  const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t0 = audioCtx.currentTime;
  o.type = 'sine'; o.frequency.value = 760; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.065, t0 + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
  o.connect(g).connect(sfxBus); o.start(t0); o.stop(t0 + 0.07);
}
function sfxClickPair(tBase, level) { // 两段机械木/瓷轻扣
  const srcs = [], gains = [];
  [0, 0.09].forEach((off, i) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = tBase + off;
    o.type = 'square'; o.frequency.value = i ? 1150 : 1650;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.05); srcs.push(o); gains.push(g);
  });
  return { sources: srcs, gains };
}
function playSwitch() { if (!audioCtx || !soundOn) return; sfxClickPair(audioCtx.currentTime, 0.085); } // 灯塔夜间开关/南珠开合机械头声
function sfxChime(tBase, freq, level, decay) { // 暖木质小铃，正弦分音 + 轻金属泛音
  const r = { sources: [], gains: [] };
  [[1, 1], [2.005, 0.22], [3.01, 0.08]].forEach(([ratio, amp]) => {
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = freq * ratio;
    g.gain.setValueAtTime(0.0001, tBase); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, level * amp), tBase + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, tBase + decay);
    o.connect(g).connect(sfxBus); o.start(tBase); o.stop(tBase + decay + 0.03); r.sources.push(o); r.gains.push(g);
  });
  return r;
}
function playRumble() { // 交互0 火山：棕色噪声地鸣 + 次低音扫频；7s 内起-峰-落，全部渐入渐出
  if (!audioCtx || !soundOn) return null;
  const t0 = audioCtx.currentTime, dur = DUR[0], end = t0 + dur;
  const src = audioCtx.createBufferSource(); src.buffer = audioNoiseBuffer(dur + 0.06, 'brown', 241107);
  const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.65;
  lp.frequency.setValueAtTime(118, t0); lp.frequency.exponentialRampToValueAtTime(190, t0 + dur * 0.42); lp.frequency.exponentialRampToValueAtTime(112, end - 0.02);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.38); g.gain.setValueAtTime(0.25, t0 + dur * 0.56); g.gain.exponentialRampToValueAtTime(0.17, t0 + dur * 0.82); g.gain.exponentialRampToValueAtTime(0.0001, end - 0.025);
  src.connect(lp).connect(g).connect(sfxBus); src.start(t0); src.stop(end + 0.03);
  const o = audioCtx.createOscillator(), og = audioCtx.createGain(); o.type = 'sine';
  o.frequency.setValueAtTime(44, t0); o.frequency.exponentialRampToValueAtTime(25, t0 + dur * 0.86);
  og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(0.09, t0 + 0.28); og.gain.setValueAtTime(0.095, t0 + dur * 0.55); og.gain.exponentialRampToValueAtTime(0.0001, end - 0.025);
  o.connect(og).connect(sfxBus); o.start(t0); o.stop(end + 0.03);
  return sfxRegister('volcano', '火山地鸣：棕噪低通扫频 + 次低音', t0, dur, { sources: [src, o], gains: [g, og], meta: { nodes: 6, noise: 'brown LP 118→190→112Hz', subHz: [44, 25], peaks: [0.25, 0.095], attack: 0.38, release: 'dur-0.82dur→dur-0.025' } });
}
function startArcadeAmbience() { // 交互1 骑楼侨港：灯火亮起 + 夜市多人低语氛围 + 两声远处小铃，8s
  if (!audioCtx || !soundOn) return null;
  const ctx = audioCtx, t0 = ctx.currentTime, dur = DUR[1], end = t0 + dur;
  const mix = ctx.createGain(); mix.connect(sfxBus);
  mix.gain.setValueAtTime(0.0001, t0); mix.gain.exponentialRampToValueAtTime(1, t0 + 0.42); mix.gain.setValueAtTime(1, end - 1.3); mix.gain.exponentialRampToValueAtTime(0.0001, end - 0.02);
  const sources = [], gains = [mix];
  const startStop = (s) => { s.start(t0); s.stop(end + 0.03); sources.push(s); };
  const air = ctx.createBufferSource(); air.buffer = audioNoiseBuffer(dur + 0.08, 'pink', 250711);
  const airLp = ctx.createBiquadFilter(); airLp.type = 'lowpass'; airLp.frequency.value = 780; airLp.Q.value = 0.5; const airG = ctx.createGain(); airG.gain.value = 0.30;
  air.connect(airLp).connect(airG).connect(mix); startStop(air);
  const specs = [[470, 2.0, 0.105, -0.55, 3.4], [690, 2.5, 0.082, 0.42, 4.2], [1030, 3.0, 0.066, -0.2, 5.1], [1480, 3.7, 0.048, 0.62, 4.7]];
  const voices = [];
  specs.forEach((sp, k) => {
    const s = ctx.createBufferSource(); s.buffer = audioNoiseBuffer(dur + 0.08, 'white', 250800 + k * 37);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = sp[0]; bp.Q.value = sp[1];
    const amp = ctx.createGain(); amp.gain.value = 0;
    const env = ctx.createBufferSource(); env.buffer = audioSyllableBuffer(dur + 0.08, sp[2], 251000 + k * 53); env.connect(amp.gain);
    s.connect(bp).connect(amp);
    if (ctx.createStereoPanner) { const pan = ctx.createStereoPanner(); pan.pan.value = sp[3]; amp.connect(pan).connect(mix); } else amp.connect(mix);
    s.start(t0); s.stop(end + 0.03); env.start(t0); env.stop(end + 0.03); sources.push(s, env); voices.push({ formantHz: sp[0], q: sp[1], syllableRate: sp[4], level: sp[2], pan: sp[3] });
  });
  [ { f: 880, t: t0 + 0.55, lv: 0.045, dec: 0.85 }, { f: 1174.66, t: t0 + 3.65, lv: 0.036, dec: 0.95 } ].forEach((b) => { const c = sfxChime(b.t, b.f, b.lv, b.dec); sources.push(...c.sources); gains.push(...c.gains); });
  return sfxRegister('arcade', '骑楼侨港：夜市人声低语氛围 + 灯火暖铃', t0, dur, { sources, gains, meta: { nodes: sources.length + gains.length, bed: 'pink LP780', voices, bells: [{ hz: 880, at: 0.55, decay: 0.85 }, { hz: 1174.66, at: 3.65, decay: 0.95 }], attack: 0.42, releaseStart: dur - 1.3, releaseEnd: dur - 0.02 } });
}
function startPearlEffect() { // 交互2 大士阁南珠：开/合两声轻扣 + 随光效强弱起伏的温润钟琴泛音与高光微粒，8s
  if (!audioCtx || !soundOn) return null;
  const ctx = audioCtx, t0 = ctx.currentTime, dur = DUR[2], end = t0 + dur;
  const sources = [], gains = [];
  const open = sfxClickPair(t0, 0.075); sources.push(...open.sources); gains.push(...open.gains);
  const close = sfxClickPair(end - 0.48, 0.058); sources.push(...close.sources); gains.push(...close.gains);
  const pearlLevel = ctx.createGain(); pearlLevel.connect(sfxBus);
  const N = 192, curve = new Float32Array(N + 1); for (let i = 0; i <= N; i++) curve[i] = envOf(i / N);
  pearlLevel.gain.setValueCurveAtTime(curve, t0, dur); // 与 e2 光效包络同形（1.28s升起、沿用、最后1.28s收）
  const pearlTone = ctx.createGain(); pearlTone.gain.value = 0.68; pearlTone.connect(pearlLevel); gains.push(pearlTone);
  const parts = [[523.25, 'sine', 0.105], [659.25, 'sine', 0.075], [783.99, 'triangle', 0.052], [1046.5, 'sine', 0.040], [1568.0, 'sine', 0.018]];
  parts.forEach(([hz, type, lv]) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz; g.gain.value = lv; o.connect(g).connect(pearlTone); o.start(t0); o.stop(end + 0.04); sources.push(o); });
  const glint = ctx.createOscillator(), glintG = ctx.createGain(); glint.type = 'sine'; glint.frequency.setValueAtTime(1568, t0); glint.frequency.exponentialRampToValueAtTime(2093, t0 + dur * 0.16); glint.frequency.setValueAtTime(2093, t0 + dur * 0.84); glint.frequency.exponentialRampToValueAtTime(1568, end - 0.02); glintG.gain.value = 0.018; glint.connect(glintG).connect(pearlTone); glint.start(t0); glint.stop(end + 0.04); sources.push(glint);
  const spark = ctx.createBufferSource(); spark.buffer = audioNoiseBuffer(dur + 0.08, 'white', 251216); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 4800; hp.Q.value = 0.7; const sg = ctx.createGain(); sg.gain.value = 0.025; spark.connect(hp).connect(sg).connect(pearlTone); spark.start(t0); spark.stop(end + 0.04); sources.push(spark);
  const lfo = ctx.createOscillator(), ld = ctx.createGain(); lfo.type = 'sine'; lfo.frequency.value = 4.1; ld.gain.value = 0.10; lfo.connect(ld).connect(pearlTone.gain); lfo.start(t0); lfo.stop(end + 0.04); sources.push(lfo); gains.push(ld);
  return sfxRegister('pearl', '大士阁南珠：开合机关 + 光效钟琴泛音', t0, dur, { sources, gains, meta: { nodes: sources.length + gains.length, openClicksAt: [0, 0.09], closeClicksAt: [+(dur - 0.48).toFixed(2), +(dur - 0.39).toFixed(2)], partialsHz: parts.map((p) => p[0]), glintHz: [1568, 2093], shimmerLfoHz: 4.1, lfoDepth: 0.10, envelope: 'envOf(p): 0.16*8=1.28s rise, hold to 6.72s, fade by 8s', attack: 1.28, releaseStart: 6.72 } });
}
function audioBoatSignals(p, tVisual) {
  // 真实路径：a=BOAT_A0-p*2π，r=15.8+0.35 sin(2a)；v、曲率κ决定转速/推力，wet 与 updateSpeedboat 的尾迹 fade 同式。
  const a = BOAT_A0 - p * Math.PI * 2, r = boatPathR(a), dr = 0.7 * Math.cos(2 * a), ddr = -1.4 * Math.sin(2 * a);
  const v = Math.sqrt(r * r + dr * dr), kap = Math.abs(r * r + 2 * dr * dr - r * ddr) / Math.pow(r * r + dr * dr, 1.5);
  const speedNorm = clamp((v - 15.462) / (16.139 - 15.462), 0, 1), turnNorm = clamp((kap - 0.05902) / (0.06716 - 0.05902), 0, 1);
  const wet = sstep(0.015, 0.08, p) * (1 - sstep(0.92, 0.995, p)); // 与 updateSpeedboat() fade 完全同式、同 p
  const rpm = 54 + 15 * speedNorm + 11 * turnNorm;
  const tailPulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 1.75 * tVisual + 0.7); // 与32片尾花扇 age 周期1.75同频
  const bowPulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 2.1 * tVisual + 0.3);   // 与16滴艏喷 age 周期2.1同频
  return { a, r, v, kap, speedNorm, turnNorm, wet, rpm, tailPulse, bowPulse, engineGain: 0.066 + 0.068 * speedNorm + 0.036 * turnNorm, waterGain: 0.038 + 0.022 * speedNorm + 0.022 * tailPulse + 0.018 * bowPulse };
}
function startBoatAudio() { // 交互3 快艇环岛：速度/曲率调制的引擎 + 与尾迹飞溅同步的宽带水花，10s起落
  if (!audioCtx || !soundOn) return null;
  const ctx = audioCtx, t0 = ctx.currentTime, dur = DUR[3], end = t0 + dur, sr = ctx.sampleRate;
  const wetCurve = () => { const N = 160, out = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const p = i / N; out[i] = sstep(0.015, 0.08, p) * (1 - sstep(0.92, 0.995, p)); } return out; };
  const engineLevel = ctx.createGain(), waterLevel = ctx.createGain(); engineLevel.connect(sfxBus); waterLevel.connect(sfxBus);
  engineLevel.gain.setValueCurveAtTime(wetCurve(), t0, dur); waterLevel.gain.setValueCurveAtTime(wetCurve(), t0, dur); // 渐入0.8s；9.2s起渐出至10s（与尾迹同包络）
  const engineGain = ctx.createGain(); engineGain.gain.value = 0.0001; engineGain.connect(engineLevel);
  const oSaw = ctx.createOscillator(), mainLp = ctx.createBiquadFilter(), sawMix = ctx.createGain();
  oSaw.type = 'sawtooth'; mainLp.type = 'lowpass'; mainLp.Q.value = 0.9; sawMix.gain.value = 0.55;
  oSaw.connect(mainLp).connect(sawMix).connect(engineGain);
  const oTri = ctx.createOscillator(), triMix = ctx.createGain(); oTri.type = 'triangle'; triMix.gain.value = 0.24; oTri.connect(triMix).connect(engineGain);
  const oSub = ctx.createOscillator(), subMix = ctx.createGain(); oSub.type = 'sine'; subMix.gain.value = 0.22; oSub.connect(subMix).connect(engineGain);
  const lfo = ctx.createOscillator(), lfoDepth = ctx.createGain(); lfo.type = 'sine'; lfoDepth.gain.value = 0.015; lfo.connect(lfoDepth).connect(engineGain.gain);
  const waterGain = ctx.createGain(); waterGain.gain.value = 0.0001; waterGain.connect(waterLevel);
  const pinkBuf = audioNoiseBuffer(dur + 0.2, 'pink', 252410), whiteBuf = audioNoiseBuffer(dur + 0.2, 'white', 252411);
  const wash = ctx.createBufferSource(); wash.buffer = pinkBuf; const bpWash = ctx.createBiquadFilter(); bpWash.type = 'bandpass'; bpWash.frequency.value = 1050; bpWash.Q.value = 0.48; const washG = ctx.createGain(); washG.gain.value = 0.62; wash.connect(bpWash).connect(washG).connect(waterGain);
  const hiss = ctx.createBufferSource(); hiss.buffer = whiteBuf; const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2100; hp.Q.value = 0.55; const lpHi = ctx.createBiquadFilter(); lpHi.type = 'lowpass'; lpHi.frequency.value = 6200; lpHi.Q.value = 0.45; const hissG = ctx.createGain(); hissG.gain.value = 0.30; hiss.connect(hp).connect(lpHi).connect(hissG).connect(waterGain);
  const lowWash = ctx.createBufferSource(); lowWash.buffer = pinkBuf; const lpLow = ctx.createBiquadFilter(); lpLow.type = 'lowpass'; lpLow.frequency.value = 380; lpLow.Q.value = 0.5; const lowG = ctx.createGain(); lowG.gain.value = 0.72; lowWash.connect(lpLow).connect(lowG).connect(waterGain);
  for (const s of [oSaw, oTri, oSub, lfo, wash, hiss, lowWash]) { s.start(t0); s.stop(end + 0.12); }
  // v25：把10s的转速/油门/水花脉动全部预排成 AudioParam 曲线——与帧率/后台节流无关，起止与波形严格落在 t0..t0+10s。
  const CN = 200, cvRpm = new Float32Array(CN + 1), cvCut = new Float32Array(CN + 1), cvEng = new Float32Array(CN + 1), cvWater = new Float32Array(CN + 1), cvLfoHz = new Float32Array(CN + 1), cvLfoAmp = new Float32Array(CN + 1), trace = [];
  for (let i = 0; i <= CN; i++) {
    const p = i / CN, tv = simT + p * dur, sig = audioBoatSignals(p, tv);
    cvRpm[i] = sig.rpm; cvCut[i] = 330 + 6.8 * sig.rpm + 110 * sig.turnNorm; cvEng[i] = sig.engineGain; cvWater[i] = sig.waterGain; cvLfoHz[i] = sig.rpm * 0.5; cvLfoAmp[i] = 0.017 * (0.65 + 0.35 * sig.speedNorm);
    if (i % 5 === 0) trace.push({ audioT: +(t0 + p * dur).toFixed(3), elapsedAudio: +(p * dur).toFixed(3), p: +p.toFixed(3), wet: +sig.wet.toFixed(3), speedNorm: +sig.speedNorm.toFixed(3), turnNorm: +sig.turnNorm.toFixed(3), rpmHz: +sig.rpm.toFixed(2), engineTone: +sig.engineGain.toFixed(4), waterTone: +sig.waterGain.toFixed(4), tailPulse: +sig.tailPulse.toFixed(3), bowPulse: +sig.bowPulse.toFixed(3) });
  }
  oSaw.frequency.setValueCurveAtTime(cvRpm, t0, dur); oTri.frequency.setValueCurveAtTime(new Float32Array(cvRpm.map((x) => x * 2.015 + 0.6)), t0, dur); oSub.frequency.setValueCurveAtTime(cvRpm, t0, dur);
  mainLp.frequency.setValueCurveAtTime(cvCut, t0, dur); engineGain.gain.setValueCurveAtTime(cvEng, t0, dur); waterGain.gain.setValueCurveAtTime(cvWater, t0, dur); lfo.frequency.setValueCurveAtTime(cvLfoHz, t0, dur); lfoDepth.gain.setValueCurveAtTime(cvLfoAmp, t0, dur);
  const ev = sfxRegister('boat', '快艇环岛：速度/曲率引擎 + 破浪水花', t0, dur, { sources: [oSaw, oTri, oSub, lfo, wash, hiss, lowWash], gains: [engineLevel, waterLevel, engineGain, waterGain, sawMix, triMix, subMix, lfoDepth, washG, hissG, lowG], nodes: { oSaw, oTri, oSub, lfo, mainLp, lfoDepth, engineGain, waterGain, waterLevel, engineLevel }, meta: { nodes: 22, curvePoints: CN + 1, engine: 'sawtooth+triangle+sine through LP + AM', rpmNormMapping: 'rpm=54+15*speedNorm+11*turnNorm', speedNormFormula: '(v-15.462)/(16.139-15.462)', turnNormFormula: '((κ-0.05902)/(0.06716-0.05902))', envelope: 'wet(p)=sstep(.015,.08,p)*(1-sstep(.92,.995,p)); same as speedboat spray fade', waterLayers: ['pink BP1050 Q.48','white HP2100/LP6200','pink LP380'], splashPulseHz: [1.75, 2.1], rpmRange: [Math.min(...cvRpm), Math.max(...cvRpm)], lfoHzRange: [Math.min(...cvLfoHz), Math.max(...cvLfoHz)], trace } });
  return ev;
}
function tickInteractionAudio() {
  const s = sfxState; if (!s || !audioCtx) return;
  const now = audioCtx.currentTime;
  if (now > s.startAudio + s.duration + 0.3) sfxState = null;
}
function playInteractionSound(i) { // 由 trigger(i) 调用：0/1/2/3 各有专属完整时长程序合成；交互1/3不再只响一声 tick
  if (!audioCtx || !soundOn) return null;
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  stopInteractionSound();
  if (i === 0) return playRumble();
  if (i === 1) return startArcadeAmbience();
  if (i === 2) return startPearlEffect();
  if (i === 3) return startBoatAudio();
  return null;
}
function playGullCry() { // 海鸥叫声保留原合成（2–4声短促下滑带通锯齿，1350–1800Hz带通），改走SFX总线并补偿增益
  if (!audioCtx || !soundOn) return;
  const t0 = audioCtx.currentTime;
  const calls = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < calls; i++) {
    const s = t0 + i * (0.16 + Math.random() * 0.05);
    const o = audioCtx.createOscillator(), f = audioCtx.createBiquadFilter(), g = audioCtx.createGain();
    o.type = 'sawtooth';
    const base = 1150 + Math.random() * 450;
    o.frequency.setValueAtTime(base, s);
    o.frequency.exponentialRampToValueAtTime(base * 0.66, s + 0.085);
    o.frequency.exponentialRampToValueAtTime(base * 0.82, s + 0.14);
    o.frequency.exponentialRampToValueAtTime(base * 0.52, s + 0.22);
    f.type = 'bandpass'; f.frequency.setValueAtTime(1700, s); f.Q.value = 5.5;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(0.11 + Math.random() * 0.05, s + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, s + 0.24);
    o.connect(f).connect(g).connect(sfxBus); o.start(s); o.stop(s + 0.26);
  }
}
/* ---- 圆盘UI ---- */
const dialStyle = document.createElement('style');
dialStyle.textContent = '#timePanel{position:fixed;right:14px;bottom:64px;width:176px;padding:10px 12px 12px;background:rgba(18,38,48,.78);color:#eaf6f8;border:1px solid rgba(255,255,255,.18);border-radius:16px;z-index:8;backdrop-filter:blur(6px);font-family:"Microsoft YaHei","PingFang SC",sans-serif;text-align:center;box-shadow:0 8px 24px rgba(10,30,40,.35);display:none}'
  + '#timePanel .tp-title{font-size:13px;font-weight:bold;letter-spacing:.3em;margin-bottom:6px}'
  + '#dial{position:relative;width:128px;height:128px;margin:0 auto;border-radius:50%;border:2px solid rgba(255,230,160,.75);background:radial-gradient(circle at 50% 42%,#2e5a6e 0%,#173a4a 72%);cursor:pointer;touch-action:none}'
  + '#dial .tk{position:absolute;left:50%;top:50%;width:2px;height:9px;background:rgba(255,244,200,.75);transform-origin:0 0}'
  + '#dial .dn{position:absolute;transform:translate(-50%,-50%);font-size:11px;font-weight:bold;color:#ffe9a8;text-shadow:0 1px 3px rgba(0,0,0,.75);pointer-events:none}'
  + '#dialHand{position:absolute;left:calc(50% - 1.5px);bottom:50%;width:3px;height:48px;background:#ffd76a;border-radius:2px;transform-origin:50% 100%}'
  + '#dialPin{position:absolute;left:calc(50% - 5px);top:calc(50% - 5px);width:10px;height:10px;border-radius:50%;background:#ffe9a8;border:1px solid #8a6a2a}'
  + '#timeLabel{font-size:17px;font-weight:bold;margin:7px 0 8px;color:#ffe9a8;letter-spacing:.04em}'
  + '#gearTip{position:fixed;right:64px;bottom:21px;color:#eaf6f8;background:rgba(18,38,48,.8);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:3px 9px;font-size:11px;letter-spacing:.04em;pointer-events:none;z-index:9;transition:opacity .2s;box-shadow:0 4px 14px rgba(10,30,40,.3)}'
  + '#gearTip.hidden{opacity:0}'
  + '#timePanel .tp-row{display:flex;gap:6px;justify-content:center;margin-bottom:7px}'
  + '#timePanel button{background:rgba(255,255,255,.12);color:#eaf6f8;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:4px 12px;font-size:12px;cursor:pointer}'
  + '#timePanel button.on{background:#ffd76a;color:#173f4a;border-color:#ffd76a;font-weight:bold}'
  + '#timePanel .tp-credit{font-size:10px;opacity:.55;margin-top:6px;line-height:1.5}'
  + '#timePanel.open{display:block}'
  + '#gearBtn{position:fixed;right:14px;bottom:14px;width:42px;height:42px;padding:0;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:rgba(18,38,48,.82);color:#eaf6f8;font-size:22px;line-height:40px;text-align:center;cursor:pointer;z-index:10;backdrop-filter:blur(6px);box-shadow:0 6px 18px rgba(10,30,40,.3)}'
  + '#gearBtn.on{background:rgba(255,215,106,.92);color:#173f4a}'
  + '@media (max-width:700px){#title{left:10px;top:8px}#title .t1{font-size:20px;letter-spacing:.12em}#title .t2{font-size:10px;letter-spacing:.18em}#hint{left:8px;right:54px;bottom:8px;white-space:normal;font-size:10px;line-height:1.35;letter-spacing:.02em;padding:5px 10px;border-radius:9px}#gearBtn{right:10px;bottom:10px;width:38px;height:38px;font-size:20px;line-height:36px}#gearTip{right:10px;bottom:56px;font-size:10px;padding:2px 8px}#timePanel{right:8px;top:46px;bottom:auto;transform:scale(.76);transform-origin:top right}}';
document.head.appendChild(dialStyle);
const timePanel = document.createElement('div'); timePanel.id = 'timePanel';
timePanel.innerHTML = '<div class="tp-title">时 辰</div><div id="dial"><div id="dialHand"></div><div id="dialPin"></div></div><div id="timeLabel">--</div><div class="tp-row"><button data-w="sun" class="wx on">晴</button><button data-w="cloud" class="wx">多云</button><button data-w="rain" class="wx">雨</button></div><button id="sndBtn">音效：开</button> <button id="bgmBtn" class="on">背景乐：开</button><div class="tp-credit">背景乐《Ripples》Kevin MacLeod (CC-BY)<br>水声 OpenGameArt CC0</div>';
document.body.appendChild(timePanel);
const gearBtn = document.getElementById('gearBtn'), gearTipEl = document.getElementById('gearTip');
const mobileMQ = window.matchMedia('(max-width: 700px)');
let settingsOpen = !mobileMQ.matches;
function setSettingsOpen(v) {
  settingsOpen = !!v;
  timePanel.classList.toggle('open', settingsOpen);
  if (gearTipEl) gearTipEl.classList.toggle('hidden', settingsOpen);
  if (gearBtn) { gearBtn.classList.toggle('on', settingsOpen); gearBtn.setAttribute('aria-expanded', settingsOpen ? 'true' : 'false'); }
}
timePanel.addEventListener('pointerdown', (e) => e.stopPropagation());
timePanel.addEventListener('click', (e) => e.stopPropagation());
if (gearBtn) gearBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); setSettingsOpen(!settingsOpen); if (audioStarted) playTick(); });
setSettingsOpen(settingsOpen);
const onMobileMQ = (e) => setSettingsOpen(!e.matches);
if (mobileMQ.addEventListener) mobileMQ.addEventListener('change', onMobileMQ); else if (mobileMQ.addListener) mobileMQ.addListener(onMobileMQ);
const dialEl = timePanel.querySelector('#dial'), handEl = timePanel.querySelector('#dialHand'), labelEl = timePanel.querySelector('#timeLabel');
/* v33 太阳向表盘：12 正午朝上、6 晨右、18 昏左、0 子夜朝下，与日盘方向一致；
   刻度 + 0/6/12/18 数字 + 大字读数；相对增量拖拽，按下不跳，灵敏度 0.42（约 2.4 圈对应 24h）。 */
for (let hh = 0; hh < 24; hh++) {
  const tk = document.createElement('span'); tk.className = 'tk';
  const major = hh % 6 === 0, mid = hh % 3 === 0;
  tk.style.transform = 'rotate(' + ((12 - hh) * 15) + 'deg) translateY(-58px) rotate(180deg)';
  tk.style.height = (major ? 11 : (mid ? 8 : 5)) + 'px';
  tk.style.background = major ? 'rgba(255,232,160,.95)' : (mid ? 'rgba(255,244,200,.72)' : 'rgba(255,244,200,.42)');
  dialEl.appendChild(tk);
}
for (const hh of [0, 6, 12, 18]) {
  const lb = document.createElement('span'); lb.className = 'dn'; lb.textContent = String(hh).padStart(2, '0');
  const ang = (12 - hh) * 15 * Math.PI / 180;
  lb.style.left = (50 + Math.sin(ang) * 39) + '%'; lb.style.top = (50 - Math.cos(ang) * 39) + '%';
  dialEl.appendChild(lb);
}
let lastTickHour = -1, dialDown = false, dialLastAngle = 0, dialAnchorHour = 0, dialAccum = 0;
const DIAL_SENS = 0.42;
function setHour(h) {
  timeHour = ((h % 24) + 24) % 24;
  handEl.style.transform = 'rotate(' + ((12 - timeHour) * 15) + 'deg)';
  const hh = Math.floor(timeHour), mm = Math.floor((timeHour - hh) * 60);
  labelEl.textContent = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + ' · ' + shichenName(timeHour);
  if (hh !== lastTickHour) { lastTickHour = hh; playTick(); }
}
function dialAngle(e) {
  const r = dialEl.getBoundingClientRect();
  return Math.atan2(e.clientX - (r.left + r.width / 2), -((e.clientY - (r.top + r.height / 2)))) * 180 / Math.PI;
}
dialEl.addEventListener('pointerdown', (e) => {
  dialDown = true; dialLastAngle = dialAngle(e); dialAnchorHour = timeHour; dialAccum = 0;
  try { dialEl.setPointerCapture(e.pointerId); } catch (_) {}
});
dialEl.addEventListener('pointermove', (e) => {
  if (!dialDown) return;
  const a = dialAngle(e); let d = a - dialLastAngle;
  while (d > 180) d -= 360; while (d < -180) d += 360;
  dialAccum += d; dialLastAngle = a;
  setHour(dialAnchorHour - dialAccum / 360 * 24 * DIAL_SENS);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) dialEl.addEventListener(ev, () => { dialDown = false; });
function setWeather(w) {
  weatherMode = w;
  timePanel.querySelectorAll('.wx').forEach((b) => b.classList.toggle('on', b.dataset.w === w));
  rainGroup.visible = (w === 'rain');
  applyCloudSkyLayout(); // v30：多云横向放大、雨天压低变灰，宽:高比恒定绝不竖柱
  // （海环颜色由applyTimeOfDay每帧按天气+昼夜统一写）
}
timePanel.querySelectorAll('.wx').forEach((b) => b.addEventListener('click', () => { setWeather(b.dataset.w); playTick(); }));
const sndBtn = timePanel.querySelector('#sndBtn');
sndBtn.addEventListener('click', () => {
  soundOn = !soundOn; sndBtn.textContent = '音效：' + (soundOn ? '开' : '关'); sndBtn.classList.toggle('on', soundOn);
  if (soundOn) { initAudio(); if (audioCtx) audioCtx.resume(); if (bgmEl && bgmOn) bgmEl.play().catch(() => {}); if (waterEl) waterEl.play().catch(() => {});
    if (audioCtx) rainAudioLog.push({ event: 'unmute', audioT: +audioCtx.currentTime.toFixed(3), simT: +simT.toFixed(3), weather: weatherMode, strength: +rainStrength.toFixed(4) }); }
  else { stopInteractionSound(); if (rainBus) rainBus.gain.value = 0; if (bgmEl) bgmEl.pause(); if (waterEl) waterEl.pause(); if (audioCtx) audioCtx.suspend();
    if (audioCtx) rainAudioLog.push({ event: 'mute', audioT: +audioCtx.currentTime.toFixed(3), simT: +simT.toFixed(3), weather: weatherMode, strength: +rainStrength.toFixed(4) }); }
});
sndBtn.classList.add('on');
const bgmBtn = timePanel.querySelector('#bgmBtn');
bgmBtn.addEventListener('click', () => {
  bgmOn = !bgmOn; bgmBtn.textContent = '背景乐：' + (bgmOn ? '开' : '关'); bgmBtn.classList.toggle('on', bgmOn);
  if (bgmOn) { initAudio(); if (bgmEl && soundOn) bgmEl.play().catch(() => {}); }
  else if (bgmEl) bgmEl.pause();
  playTick();
});
function useMoonNow() { return Math.sin((timeHour - 6) / 12 * Math.PI) < -0.18; }
function applyTimeOfDay(t, dt) {
  const ts = (timeHour - 6) / 12, elS = Math.sin(ts * Math.PI);
  const dayF = sstep(-0.06, 0.24, elS);
  const duskF = clamp(1 - Math.abs(elS) * 3.0, 0, 1) * (elS > -0.3 ? 1 : 0);
  nightLamp = 1 - sstep(-0.1, 0.14, elS);
  const wMul = weatherMode === 'rain' ? 0.38 : (weatherMode === 'cloud' ? 0.62 : 1);
  const sunSky = sunSkyPos(timeHour); // v32：R=150 视觉日盘净空弧（沙盘俯视相机下的透视投影）
  const moonSky = moonSkyPos(timeHour); // v32：同弧错时 12h 视觉月盘
  const sunAstro = sunAstroPos(timeHour); // v32：21.5°N 真实天文太阳射线，决定光向与云影
  const moonAstro = moonAstroPos(timeHour); // v32：夜间月光射线（错时 12h）
  const useMoon = elS < -0.18;        // 太阳圆盘完全淡出后才交给月亮补光，光向严格跟随当日/当月天文射线
  if (useMoon) sun.position.copy(moonAstro).normalize().multiplyScalar(38);
  else sun.position.copy(sunAstro).normalize().multiplyScalar(38); // 与天文射线误差 0°
  sun.color.copy(SUN_NIGHT).lerp(SUN_DAY, dayF).lerp(SUN_DUSK, duskF * 0.65);
  sun.intensity = (0.32 + 2.73 * dayF) * wMul; // v28：白天 3.05 提亮受光面；夜间 0.32 基线不动
  hemi.intensity = (0.2 + 0.58 * dayF) * (weatherMode === 'rain' ? 0.78 : 1); // v28：白天 0.78 少洗灰暗部；夜间 0.2 基线不动，保 v23 夜间地板
  const cv = CLOUD_VARIANTS[weatherMode] || CLOUD_VARIANTS.sun;
  cloudMat.color.set(cv.color).lerp(CLOUD_NIGHT_TINT, (1 - dayF) * 0.25); // v30：夜间随月光偏蓝灰不黑死
  cloudMat.emissiveIntensity = weatherMode === 'rain' ? 0.05 : (0.05 + 0.07 * dayF); // 夜间保底 0.05 不黑死
  // v28：天顶深→地平浅的渐变天空（晴/黄昏/夜/雨按时辰平滑过渡），雾色取地平色自然衔接
  skyCol.copy(SKY_NIGHT).lerp(SKY_DAY, dayF).lerp(SKY_DUSK, duskF * 0.5);
  skyTopCol.copy(SKY_TOP_NIGHT).lerp(SKY_TOP_DAY, dayF).lerp(SKY_TOP_DUSK, duskF * 0.5);
  if (weatherMode !== 'sun') {
    const wk = weatherMode === 'rain' ? 0.55 : 0.28;
    skyCol.lerp(SKY_RAIN, wk); skyTopCol.lerp(SKY_TOP_RAIN, wk);
  }
  skyMidCol.copy(skyTopCol).lerp(skyCol, 0.55);
  const skyGrd = skyCtx.createLinearGradient(0, 0, 0, 256);
  skyGrd.addColorStop(0, '#' + skyTopCol.getHexString());
  skyGrd.addColorStop(0.55, '#' + skyMidCol.getHexString());
  skyGrd.addColorStop(1, '#' + skyCol.getHexString());
  skyCtx.fillStyle = skyGrd; skyCtx.fillRect(0, 0, 4, 256);
  skyTex.needsUpdate = true;
  if (scene.fog) scene.fog.color.copy(skyCol);
  const bMul = (0.3 + 0.7 * dayF) * (weatherMode === 'rain' ? 0.72 : 1); // 水面类不吃光材质跟昼夜/天气变暗（雨天不再发亮）
  // v23 夜间水光下限：白天 nightLamp=0，完全沿用原 bMul 乘法；只在入夜后把「水体表面」托到月光蓝下限，
  // 「泡沫/水帘高光」不再被 bMul 压暗（Toon 由场景灯自然压暗，Basic 用月光白 tint + 明度下限）。
  const nightMul = (floor) => lerp(bMul, Math.max(bMul, floor), nightLamp);
  for (const bt of basicTintMats) {
    if (nightLamp > 0 && bt.nightMin != null) {
      _nightTint.setRGB(1, 1, 1).lerp(bt.nightTint || NIGHT_WATER_TINT, nightLamp);
      bt.m.color.copy(bt.base).multiply(_nightTint).multiplyScalar(nightMul(bt.nightMin));
    } else {
      bt.m.color.copy(bt.base).multiplyScalar(bMul);
    }
  }
  if (seaRingMat) {
    seaRingMat.color.set(weatherMode === 'rain' ? '#9ad8d0' : '#ffffff'); // v27：雨天浅滩去灰，保留 v21 三带色相/硬阶
    if (nightLamp > 0) { _nightTint.setRGB(1, 1, 1).lerp(NIGHT_WATER_TINT, nightLamp); seaRingMat.color.multiply(_nightTint).multiplyScalar(nightMul(0.60)); }
    else seaRingMat.color.multiplyScalar(bMul); // 白天/黄昏沿用原式：雨天保青蓝色相不发灰
  }
  if (fallSplashMat) fallSplashMat.opacity = (0.32 + 0.16 * Math.sin(t * 2.3 + 1)) * (0.4 + 0.6 * bMul);
  sunMesh.position.copy(sunSky);
  sunMesh.material.opacity = elS > -0.18 ? clamp((elS + 0.18) / 0.2, 0, 1) * (1 - (1 - wMul) * 0.4) : 0;
  sunMesh.visible = sunMesh.material.opacity > 0.02;
  // v24 视觉大小：不再用 34/radius 的镜头 shrink 补丁；按“该帧相机到远日球的实际距离 × 恒定视角”求世界半径。
  const sunDist = sunMesh.position.distanceTo(camera.position);
  sunMesh.scale.setScalar(sunDist * Math.tan(SUN_ANGULAR_DIAMETER * Math.PI / 360) / 1.7);
  const sunGlowDeg = SUN_GLOW_DIAMETER + (1 - Math.min(1, Math.abs(elS))) * 0.7; // 近地平线的大气光晕略大，球体直径不变
  const sunGlowWorld = 2 * sunDist * Math.tan(sunGlowDeg * Math.PI / 360);
  sunGlow.position.copy(sunMesh.position); sunGlow.material.opacity = sunMesh.material.opacity * 0.7; sunGlow.visible = sunMesh.visible; sunGlow.scale.set(sunGlowWorld, sunGlowWorld, 1);
  // v29：月亮挪至 R=150 远天穹，按相机到月盘实际距离 × 恒定视角校准大小，与太阳同法；删 skyFit 缩放补偿
  const moonHandoff = sunMesh.material.opacity <= 0.02 ? 1 : 0; // 太阳全淡出后月亮才亮
  moonMesh.position.copy(moonSky);
  moonMesh.material.opacity = nightLamp * 0.95 * moonHandoff * (weatherMode === 'rain' ? 0.25 : 1);
  moonMesh.visible = moonMesh.material.opacity > 0.03;
  const moonDist = moonMesh.position.distanceTo(camera.position);
  moonMesh.scale.setScalar(moonDist * Math.tan(MOON_ANGULAR_DIAMETER * Math.PI / 360) / 1.15);
  const moonGlowWorld = 2 * moonDist * Math.tan(MOON_GLOW_DIAMETER * Math.PI / 360);
  moonGlow.position.copy(moonMesh.position); moonGlow.material.opacity = moonMesh.material.opacity * 0.42;
  moonGlow.visible = moonMesh.visible; moonGlow.scale.set(moonGlowWorld, moonGlowWorld, 1);
  const crabTarget = (weatherMode !== 'rain' && ((timeHour > 5 && timeHour < 9.5) || (timeHour > 16.5 && timeHour < 20))) ? 1 : 0;
  crabF += (crabTarget - crabF) * Math.min(1, dt * 1.8);
  for (const cg of crabGroups) { cg.visible = crabF > 0.03; cg.scale.setScalar(Math.max(0.001, crabF)); }
  if (rainGroup.visible) {
    const rp = rainGeo.attributes.position;
    for (let i = 0; i < RAIN_N; i++) { let y = rp.getY(i * 2); y -= dt * 17; if (y < 0) y = 16 + (i % 7); rp.setY(i * 2, y); rp.setY(i * 2 + 1, y + 0.8); }
    rp.needsUpdate = true;
  }
  if (waterEl && audioStarted && soundOn) { const tv = weatherMode === 'rain' ? 0.3 : 0.13; if (Math.abs(waterEl.volume - tv) > 0.01) waterEl.volume = tv; }
  updateRainAudio(); // v26：雨幕/打叶/打水面四层合成随雨势起落（真实时间包络），独立于交互 SFX 与 BGM/水环境
  updateCloudShadows(); // v32：云影随云漂移 + 天文太阳方位逐帧投射
  document.getElementById('title').classList.toggle('night', nightLamp > 0.45);
  const nlOn = nightLamp > 0.5;
  if (nlOn !== prevNightOn) { prevNightOn = nlOn; if (audioStarted) playSwitch(); }
}
setHour(8.8);
function applyInteractions(t, dt) {
  let e0 = 0, e1 = 0, e2 = 0, p1 = -1, pBoat = -1;
  if (active >= 0) {
    const el = simT - activeStart;
    if (el >= DUR[active]) {
      lastDurations[active] = el;
      const done = active; active = -1; markEnd[done] = simT;
      sailBoat.position.copy(SAIL_START); sailBoat.rotation.set(0, 0, 0);
      if (mastGroup) mastGroup.rotation.x = 0;
      beamGroup.rotation.y = 0;
      showEndcard(FX_NAMES[done] + '　实测 ' + el.toFixed(2) + ' 秒');
    } else {
      const p = el / DUR[active];
      if (active === 0) e0 = envOf(p);
      else if (active === 1) { e1 = envOf(p); p1 = p; }
      else if (active === 2) e2 = envOf(p);
      else pBoat = p;
    }
  }
  // 交互0 火山：岩浆亮 + 裂隙烧红发光（脉动）+ 喷发光晕 + 白烟冲高加速 + 震屏
  lavaMat.color.copy(lavaDark).lerp(lavaBright, e0);
  strataList.forEach((s, i) => { s.mat.color.copy(s.base).lerp(strataGlow[i], e0); });
  fissureMats.forEach((m, i) => { m.emissiveIntensity = e0 * (1.5 + 0.6 * Math.sin(t * 9 + i * 1.7)); m.color.set('#3d3129').lerp(new THREE.Color('#8a2c14'), e0); });
  if (eruptionMat) eruptionMat.opacity = e0 * (0.55 + 0.2 * Math.sin(t * 11));
  smokeAcc += dt * 0.07 * (1 + 3.2 * e0);
  shakeAmp = e0 * (0.05 + 0.045 * (0.5 + 0.5 * Math.sin(t * 6.3))); // 喷发期画面抖动（applyCamera内施加）
  // 交互1 灯笼 + 帆船（夜灯牌：入夜自动亮灯，与互动取大）
  const eff1 = Math.max(e1, nightLamp);
  lanternMat.color.copy(lanternOff).lerp(lanternOn, eff1);
  lanternGlowMat.opacity = 0.85 * eff1;
  manWinMat.emissiveIntensity = 0.9 * eff1; manWinMat.color.copy(new THREE.Color('#b5aca0')).lerp(new THREE.Color('#ffffff'), eff1); // 上层满洲窗随互动/夜透光
  shopMat.emissiveIntensity = 0.95 * eff1; shopMat.color.copy(new THREE.Color('#a89a8c')).lerp(new THREE.Color('#ffffff'), eff1); // 下层店面暖窗同步亮
  arcadeLight.intensity = 7 * eff1; stallLight.intensity = 6 * eff1; // 真点光源照亮灯周地面与邻近物体（降强防爆白）
  if (p1 >= 0) sailPose(p1);
  else { sailBoat.position.y = SAIL_START.y + Math.sin(t * 1.6) * 0.015; if (mastGroup) mastGroup.rotation.x = 0; updateFlag(dt, 0, t, 0.09); if (sailMesh) { sailMesh.scale.set(1, 1, 1); sailMesh.position.set(0, 1.62, 0.42); } sailYards.forEach((ym) => ym.scale.set(1, 1, 1)); }
  moorRopes.visible = (p1 < 0); // v19：停泊系缆只在木船靠岸时可见，过桥航行时收起
  updateSpeedboat(t, pBoat);
  // 交互2 顶阁 / 南珠 / 灯塔光束
  const effTop = Math.max(e2, nightLamp * 0.85);
  topLampMat.color.copy(topLampOff).lerp(lanternOn, effTop);
  orbMat.color.copy(pearlBaseCol).lerp(pearlGlowCol, e2);
  topLight.intensity = 14 * effTop;
  topGlowMat.opacity = 0.9 * effTop;
  pearlMat.emissiveIntensity = 0.15 + 2.2 * e2 + nightLamp * 0.6;
  pearlLight.intensity = 7 * Math.max(e2, nightLamp);
  pearlGlowMat.opacity = 0.9 * e2 + nightLamp * 0.3;
  const ps = 1 + 0.14 * e2 * (0.5 + 0.5 * Math.sin(t * 3));
  pearlMesh.scale.set(ps, ps, ps);
  lampRoomMat.emissiveIntensity = 0.35 + 2.0 * e2 + nightLamp * 1.6;
  const beamEff = Math.max(e2, nightLamp * 0.9); // 夜里灯塔自动扫海
  beamMat.opacity = (0.3 + 0.04 * Math.sin(t * 2.7)) * beamEff; // 柔光呼吸，不再死板实白
  beamMatOuter.opacity = 0.15 * beamEff;
  beamMoteMat.opacity = 0.55 * beamEff;
  if (beamEff > 0.02) { beamAcc += dt * 0.9; beamGroup.rotation.y = beamAcc; beamGroup.rotation.z = Math.sin(t * 0.7) * 0.05; }
  for (const mt of beamMotes) { // 光尘沿束向外漂移+横向浮动，到头回绕灯端
    const mx = 0.6 + ((mt.phase + t * mt.speed) % 1) * 13.5;
    const spread = mx * 0.11;
    mt.sp.position.set(mx, mt.oy * spread + Math.sin(t * 2.1 + mt.phase * 20) * 0.09, mt.oz * spread + Math.cos(t * 1.7 + mt.phase * 14) * 0.09);
    const fade = clamp(mx / 3, 0, 1) * clamp((14 - mx) / 3, 0, 1);
    mt.sp.scale.set(mt.sc * (0.8 + fade * 0.5), mt.sc * (0.8 + fade * 0.5), 1);
  }
  // 环境动画
  for (const w of waterfalls) {
    let m = 1;
    if (w.group === 'drip') m = 1 + 2.5 * e0;
    else if (w.group === 'base') m = 1 + 1.8 * e2;
    else if (w.group === 'canal') m = 1 + 0.6 * e1;
    w.tex.offset.y += w.speed * m * dt; // 水纹向下流（关掉上行）
    if (w.tex2) w.tex2.offset.y += w.speed * m * dt;
  }
  if (updateSeaRing) updateSeaRing(t); if (updateSurfFoam) updateSurfFoam(t); // 海浪起伏 + 立体岸线泡沫随浪进退涨落
  if (surfLine) { const sp = 1 + 0.02 * Math.sin(t * 1.3); surfLine.scale.set(sp, 1, sp); surfLine.material.opacity = 0.5 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.3)); }
  if (fallFoam) { const fp = 1 + 0.035 * Math.sin(t * 1.9 + 1); fallFoam.scale.set(fp, 1, fp); fallFoam.material.opacity = 0.4 + 0.25 * (0.5 + 0.5 * Math.sin(t * 1.9)); }
  if (fallMistMat) fallMistMat.opacity = 0.24 + 0.09 * Math.sin(t * 1.6 + 2); // 瀑布脚水雾呼吸
  for (const f of dripFoam) { const cyc = (t * 0.85 + f.phase) % 1; if (f.churn) { const pp = 1 + 0.22 * Math.sin(t * 2.2); f.m.scale.set(1.3 * pp, 0.8 * pp, 1); f.m.material.opacity = 0.6 + 0.25 * Math.sin(t * 2.2 + 1); } else { const pp = 0.55 + cyc * 1.15; f.m.scale.set(pp, pp, 1); f.m.position.y = f.baseY + Math.sin(cyc * Math.PI) * 0.05; f.m.material.opacity = 0.95 * (1 - cyc * 0.75); } }
  for (const s of smokeSprites) {
    const c = (s.phase + smokeAcc) % 1;
    s.sp.position.set(s.ox + c * 0.9 + Math.sin((c + s.phase) * 9) * 0.12, s.oy + c * (1.9 + 1.6 * e0), s.oz + Math.cos((c + s.phase) * 7) * 0.15); // 喷发时白烟冲得更高
    const sc = 0.65 + c * (1.7 + 1.1 * e0);
    s.sp.scale.set(sc, sc, 1);
    s.sp.material.color.set('#9a938c').lerp(new THREE.Color('#ffffff'), e0); // 喷发烟转白
    s.sp.material.opacity = (0.26 + 0.34 * e0) * (1 - c) * sstep(0.04, 0.32, c);
  }
  for (const p of palmsSway) { p.top.rotation.z = Math.sin(t * 1.3 + p.phase) * 0.06; p.top.rotation.x = Math.cos(t * 1.05 + p.phase) * 0.04; }
  for (const b of mooredBoats) { b.g.position.y = b.baseY + Math.sin(t * 1.4 + b.phase) * 0.04; b.g.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.03; }
  for (const c of clouds) {
    // v24：放大后的云团保留慢漂移，只改为小幅往返，避免旧 58m 回卷边界把大团突然瞬移；t=0 时回到排版中心。
    c.g.position.x = c.x0 + (Math.sin(t * c.drift + c.phase) - Math.sin(c.phase)) * c.driftAmp;
    c.g.position.y = c.g.userData.baseY - (weatherMode === 'sun' ? 0 : 1.3) + Math.sin(t * 0.32 + c.phase) * 0.22;
  }
  const gullShow = weatherMode !== 'rain' && timeHour >= 6.2 && timeHour <= 18.3; // 雨、夜间不登场；晴/多云白天登场
  if (gullShow && t > nextGullCry) { playGullCry(); nextGullCry = t + 3.8 + Math.random() * 4.0; }
  else if (!gullShow && nextGullCry < t) nextGullCry = t + 2.5;
  for (const g of seaGulls) {
    g.grp.visible = gullShow;
    if (!gullShow) continue;
    const path = (tt) => {
      const aa = g.angle0 + tt * g.speed + g.wob * Math.sin(tt * g.wobSpeed + g.phase);
      const wave = 1 + 0.055 * g.radAmp * Math.sin(aa * g.radFreq + g.radPhase) + 0.035 * Math.sin(2 * aa + g.phase);
      return [g.cx + Math.cos(aa) * g.rx * wave, g.h + g.bob * Math.sin(tt * 0.8 + g.phase) + g.bob2 * Math.sin(2 * aa + g.phase * 1.7), g.cz + Math.sin(aa) * g.rz * wave];
    };
    const p0 = path(t), p1 = path(t + 0.06);
    g.grp.position.set(p0[0], p0[1], p0[2]);
    g.grp.rotation.y = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
    g.grp.rotation.z = Math.sin(t * 0.55 + g.phase) * 0.16;
    const fl = 0.10 + (0.26 + 0.20 * Math.sin(t * 0.33 + g.phase)) * Math.sin(t * g.flapSpeed + g.phase + 0.8 * Math.sin(t * 0.42 + g.phase));
    g.wingR.rotation.z = fl;
    g.wingL.rotation.z = -fl;
  }
  applyTimeOfDay(t, dt); // 时辰/天气联动（太阳方位·光照·螃蟹·雨）
  if (endcardUntil > 0 && simT > endcardUntil) { endcardEl.classList.remove('show'); endcardUntil = -1; }
}
/* 环绕控制（自研，无 addon）— v22：按宽高比自适应 fit + 绝对基线捏合，根治闪烁与最小缩放裁图 */
const mapShapeF = (th) => { // 与海环轮廓同公式，用于精确 fit 采样
  const n = 2.4, c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th));
  return Math.pow(Math.pow(c, n) + Math.pow(s, n), -1 / n) * (1 + 0.045 * Math.sin(3 * th + 0.7) + 0.03 * Math.sin(7 * th + 2.1));
};
const MAP_FIT_PTS = (() => {
  const pts = [];
  for (let k = 0; k < 72; k++) {
    const th = k / 72 * Math.PI * 2, sf = mapShapeF(th), out = (SEA_R + 0.45) * sf;
    pts.push(V3(Math.cos(th) * out, -1.889, Math.sin(th) * out));          // 海面最外缘
    pts.push(V3(Math.cos(th) * out * 0.955, -5.35, Math.sin(th) * out * 0.955)); // 海裙底缘
  }
  pts.push(V3(-2.6, GY + 8.6, -4.6)); // 灯塔尖（主体最高点）
  return pts;
})();
let fitRadius = 95, minRadius = 12, maxRadius = 125, autoFov = 34;
function computeFitRadius(th, elv, margin) { // 透视精确 fit：竖屏按宽 fit、宽屏/横屏按高 fit（自动取更紧轴）
  const tanV = Math.tan(camera.fov * Math.PI / 360), tanH = tanV * camera.aspect;
  const dir = V3(Math.cos(elv) * Math.sin(th), Math.sin(elv), Math.cos(elv) * Math.cos(th));
  const right = V3(Math.cos(th), 0, -Math.sin(th));
  const up = new THREE.Vector3().crossVectors(dir, right);
  const T = V3(0, 2.1, 0), d = V3(0, 0, 0);
  let R = 0;
  for (const P of MAP_FIT_PTS) {
    d.copy(P).sub(T);
    const df = d.dot(dir), x = Math.abs(d.dot(right)), y = Math.abs(d.dot(up));
    R = Math.max(R, df + x / (margin * tanH), df + y / (margin * tanV));
  }
  return R;
}
function updateViewportFit() {
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  autoFov = camera.aspect < 0.75 ? 46 : (camera.aspect < 1.0 ? 40 : 34); // 竖屏放宽 fov，压低 fit 距离与透视拉伸
  camera.fov = autoFov;
  fitRadius = computeFitRadius(0.7, 0.70, 0.90);
  minRadius = 12;
  maxRadius = fitRadius * 1.32; // 最小缩放：整图四边留白（手机仍可拉远看全图）
  camera.far = Math.max(600, maxRadius * 3.0);
  camera.updateProjectionMatrix();
  applyCloudSkyLayout(); // v24：按竖屏/宽屏选云带与太阳弧（同一批8团、同一远日穹；桌面与 Blender 全景用宽屏版）
}
const VIEWS = {
  home:  { theta: 0.7, el: 0.70, r: () => fitRadius * (camera.aspect < 0.75 ? 0.78 : 1.04), tgt: V3(0, 2.1, 0) },
  front: { theta: 0, el: 0.62, r: () => computeFitRadius(0, 0.62, 0.90) * 1.04, tgt: V3(0, 2.1, 0) },
  back:  { theta: Math.PI, el: 0.62, r: () => computeFitRadius(Math.PI, 0.62, 0.90) * 1.04, tgt: V3(0, 2.1, 0) },
  left:  { theta: -Math.PI / 2, el: 0.62, r: () => computeFitRadius(-Math.PI / 2, 0.62, 0.90) * 1.04, tgt: V3(0, 2.1, 0) },
  right: { theta: Math.PI / 2, el: 0.62, r: () => computeFitRadius(Math.PI / 2, 0.62, 0.90) * 1.04, tgt: V3(0, 2.1, 0) },
  top:   { theta: 0.7, el: 1.35, r: () => computeFitRadius(0.7, 1.35, 0.90) * 1.04, tgt: V3(0, 2.1, 0) },
};
let theta = 0.7, el = 0.70, radius = 95;
const camTarget = V3(0, 2.1, 0);
function applyCamera() {
  el = clamp(el, 0.12, 1.45); radius = clamp(radius, minRadius, maxRadius);
  const shx = shakeAmp > 0 ? Math.sin(simT * 47) * shakeAmp : 0; // 火山喷发震屏（确定性抖动）
  const shy = shakeAmp > 0 ? Math.cos(simT * 53) * shakeAmp * 0.7 : 0;
  camera.position.set(
    camTarget.x + radius * Math.cos(el) * Math.sin(theta) + shx,
    camTarget.y + radius * Math.sin(el) + shy,
    camTarget.z + radius * Math.cos(el) * Math.cos(theta));
  camera.lookAt(camTarget.x + shx * 0.5, camTarget.y + shy * 0.5, camTarget.z);
  // v27：相机 fit 拉远后海环距相机约 90–130，旧 near=113.6 已开始雾化海三带与云；再后退雾距，海/云不吃雾洗白，仅留远空气透视
  scene.fog.near = Math.max(75, radius * 1.9);
  scene.fog.far = Math.max(180, radius * 4.2);
  // v29：日/月同挂 R=150 远天穹 + 恒定视角校准，旧的 clamp(34/radius,0.28,1) skyFit 缩放已全部移除。
  // v33：拉近看细节时云自动淡出让位（半径小→透明度降），不糊岛中央；云影独立保留。
  if (cloudMat) {
    const cv = CLOUD_VARIANTS[weatherMode] || CLOUD_VARIANTS.sun;
    const zFade = sstep(26, 96, radius);
    cloudMat.opacity = (cv.op || 0.78) * (0.05 + 0.95 * zFade);
  }
}
function setView(name) {
  const v = VIEWS[name]; if (!v) return false;
  theta = v.theta; el = v.el; radius = clamp(v.r(), minRadius, maxRadius); camTarget.copy(v.tgt); applyCamera(); return true;
}
const cvs = renderer.domElement;
cvs.style.touchAction = 'none';
const pointers = new Map();
let downX = 0, downY = 0, downT = 0, lastX = 0, lastY = 0, panMode = false, pinchMoved = false;
let pinchBaseDist = 0, pinchBaseRadius = 0; // 绝对基线：杜绝逐指事件复合放大造成的捏合闪跳
const raycaster = new THREE.Raycaster();
function pickFx(cx, cy) {
  const nd = new THREE.Vector2((cx / window.innerWidth) * 2 - 1, -(cy / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(nd, camera);
  const occHits = raycaster.intersectObjects([mangroveGroup, beachGroup], true); // 非交互区遮挡纠正（悬停泥滩不再误报灯塔）
  const occD = occHits.length ? occHits[0].distance : Infinity;
  const hits = raycaster.intersectObjects(fxRoots, true);
  for (const h of hits) {
    if (h.distance > occD - 0.05) continue;
    let o = h.object;
    while (o) { if (o.userData && o.userData.fx !== undefined) return o.userData; o = o.parent; }
  }
  return null;
}
cvs.addEventListener('contextmenu', (e) => e.preventDefault());
const stopBrowserGesture = (e) => { e.preventDefault(); };
cvs.addEventListener('touchstart', stopBrowserGesture, { passive: false });
cvs.addEventListener('touchmove', stopBrowserGesture, { passive: false });
cvs.addEventListener('gesturestart', stopBrowserGesture, { passive: false });
cvs.addEventListener('gesturechange', stopBrowserGesture, { passive: false });
function beginPinch() {
  const pts = [...pointers.values()];
  pinchBaseDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  pinchBaseRadius = radius; pinchMoved = true;
}
cvs.addEventListener('pointerdown', (e) => {
  try { cvs.setPointerCapture(e.pointerId); } catch (_) {} // 合成事件/捕获失效不中断手势状态机
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    downX = lastX = e.clientX; downY = lastY = e.clientY; downT = performance.now(); pinchMoved = false;
    panMode = (e.button === 2 || e.ctrlKey); pinchBaseDist = 0;
  } else if (pointers.size === 2) {
    beginPinch();
  }
});
cvs.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) {
    if (pointers.size === 0 && e.pointerType === 'mouse') cvs.style.cursor = pickFx(e.clientX, e.clientY) ? 'pointer' : '';
    return;
  }
  // 先把本指最新坐标入表，再按两指当前真实距离算绝对比例：事件到达顺序不影响结果
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size >= 2) {
    const pts = [...pointers.values()];
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (pinchBaseDist > 4 && d > 4) {
      const targetR = clamp(pinchBaseRadius * pinchBaseDist / d, minRadius, maxRadius);
      radius = lerp(radius, targetR, 0.65); // 低通抑制单指细微抖动，不复合误差
      applyCamera();
    }
    pinchMoved = true;
  } else {
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    lastX = e.clientX; lastY = e.clientY;
    if (panMode) {
      const right = V3(1, 0, 0).applyQuaternion(camera.quaternion);
      const upv = V3(0, 1, 0).applyQuaternion(camera.quaternion);
      const s = radius * 0.0012;
      camTarget.addScaledVector(right, -dx * s).addScaledVector(upv, dy * s);
      camTarget.x = clamp(camTarget.x, -10, 10); camTarget.z = clamp(camTarget.z, -10, 10); camTarget.y = clamp(camTarget.y, 0, 10);
    } else { theta -= dx * 0.005; el += dy * 0.005; } // Y轴不反转：拖拽向下=相机降低
    applyCamera();
  }
});
function endPointer(e) {
  const wasSingle = pointers.size === 1 && pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if (wasSingle && !pinchMoved) {
    const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
    const dur = performance.now() - downT;
    if (dist < 7 && dur < 500) { const fx = pickFx(e.clientX, e.clientY); if (fx) trigger(fx.fx); }
  }
  // 两指→单指时重置拖动基准为存活手指，避免旧坐标引发视角猛跳
  if (pointers.size === 1) { const p = [...pointers.values()][0]; lastX = p.x; lastY = p.y; panMode = false; }
  if (pointers.size < 2) pinchBaseDist = 0;
  if (pointers.size === 0) { pinchMoved = false; panMode = false; }
}
cvs.addEventListener('pointerup', endPointer);
cvs.addEventListener('pointercancel', endPointer);
cvs.addEventListener('lostpointercapture', endPointer);
cvs.addEventListener('wheel', (e) => { e.preventDefault(); radius = clamp(radius * Math.exp(e.deltaY * 0.001), minRadius, maxRadius); applyCamera(); }, { passive: false });
cvs.addEventListener('dblclick', () => setView('home'));
/* 主循环 + 调试钩子 */
window.__beihai = {
  trigger(i) { return trigger(i); },
  setHour(h) { setHour(h); return timeHour; },
  setWeather(w) { setWeather(w); return weatherMode; },
  setView(name) { return setView(name); },
  state() {
    camera.updateMatrixWorld();
    const tip = V3(-2.6, GY + 8.6, -4.6).project(camera);
    return {
      t: simT, active, busy: active >= 0, durations: DUR.slice(),
      lastDurations: lastDurations.slice(), runCounts: runCounts.slice(),
      drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
      theta, el, radius, target: camTarget.toArray(), timeHour, weather: weatherMode, nightLamp, crabF,
      fov: camera.fov, aspect: +camera.aspect.toFixed(4), fitRadius: +fitRadius.toFixed(2),
      minRadius: +minRadius.toFixed(2), maxRadius: +maxRadius.toFixed(2), canvasSize: [cvs.width, cvs.height],
      audio: { started: audioStarted, ctx: audioCtx ? audioCtx.state : 'none', bgm: bgmEl ? !bgmEl.paused : false, water: waterEl ? !waterEl.paused : false,
        rain: { strength: +rainStrength.toFixed(4), running: rainAudioRunning, gain: rainBus ? +rainBus.gain.value.toFixed(5) : 0, ...rainWaveform() } },
      celestial: (() => {
        const sp = sunSkyPos(timeHour), mp = moonSkyPos(timeHour);
        const sa = sunAstroPos(timeHour), ma = moonAstroPos(timeHour);
        const az = (v) => +((Math.atan2(v.x, -v.z) * 180 / Math.PI + 360) % 360).toFixed(2); // 北0 东90 南180 西270
        const el = (v) => +(Math.asin(clamp(v.y / v.length(), -1, 1)) * 180 / Math.PI).toFixed(2);
        const l = sun.position.clone().normalize(), ref = (useMoonNow() ? ma : sa).clone().normalize();
        const q = sp.clone().project(camera);
        return { sunAz: az(sa), sunEl: el(sa), moonAz: az(ma), moonEl: el(ma),
          sunR: +sp.length().toFixed(1), moonR: +mp.length().toFixed(1),
          sunVisible: sunMesh.visible, moonVisible: moonMesh.visible,
          sunScale: +sunMesh.scale.x.toFixed(4), moonScale: +moonMesh.scale.x.toFixed(4),
          sunGlowScale: +sunGlow.scale.x.toFixed(3), moonGlowScale: +moonGlow.scale.x.toFixed(3),
          lightErrorDeg: +(Math.acos(clamp(l.dot(ref), -1, 1)) * 180 / Math.PI).toFixed(4),
          sunVisualNDC: [+q.x.toFixed(3), +q.y.toFixed(3)] };
      })(),
      cloudShadows: clouds.map(c => ({ cx: +c.shIsl.position.x.toFixed(2), cz: +c.shIsl.position.z.toFixed(2),
        cloudX: +c.g.position.x.toFixed(2), cloudZ: +c.g.position.z.toFixed(2),
        w: +c.shIsl.scale.x.toFixed(2), d: +c.shIsl.scale.z.toFixed(2),
        op: +cloudShadowMatIsl.uniforms.uOpacity.value.toFixed(4), vis: c.shIsl.visible })),
      tipNDC: { x: tip.x, y: tip.y, z: tip.z },
    };
  },
  rainAudioEvidence() {
    return { started: audioStarted, ctx: audioCtx ? audioCtx.state : 'none', soundOn, weather: weatherMode,
      strength: +rainStrength.toFixed(4), running: rainAudioRunning, gain: rainBus ? +rainBus.gain.value.toFixed(5) : 0,
      layers: rainSources ? Object.keys(rainSources) : [], mix: RAIN_MIX, log: rainAudioLog.slice(), ...rainWaveform() };
  },
};
let resizeQueued = false, lastW = 0, lastH = 0, lastDpr = 0;
function syncSize() { // 合并 resize 到单帧；尺寸未变绝不重建 WebGL 缓冲（避免地址栏/手势引发的黑帧闪烁）
  resizeQueued = false;
  const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  if (w === lastW && h === lastH && dpr === lastDpr) return;
  const homeR = () => fitRadius * (camera.aspect < 0.75 ? 0.78 : 1.04);
  const wasHome = Math.abs(radius - homeR()) < 0.6;
  lastW = w; lastH = h; lastDpr = dpr;
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  cvs.style.width = w + 'px'; cvs.style.height = h + 'px';
  updateViewportFit();
  radius = wasHome ? homeR() : clamp(radius, minRadius, maxRadius);
  applyCamera();
}
function requestResize() { if (!resizeQueued) { resizeQueued = true; requestAnimationFrame(syncSize); } }
window.addEventListener('resize', requestResize);
if (window.visualViewport) window.visualViewport.addEventListener('resize', requestResize);
/* v27：一次性去灰——只提植被/建筑/道具 Toon 材质与画布纹理色度（保亮度），
   跳过云材质、Basic 海三带/泡沫与 v23 夜间下限注册材质；不改几何/相机/太阳轨迹/交互时长。 */
function vividPalette() {
  const hs = {}, seenMat = new Set(), seenTex = new Set();
  scene.traverse(o => {
    if (!o.material) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      if (m.isMeshToonMaterial && !m.userData.vividSkip && m.color && !seenMat.has(m)) {
        seenMat.add(m);
        m.color.getHSL(hs);
        if (hs.s > 0.02) m.color.setHSL(hs.h, clamp(hs.s * 1.30 + 0.04, 0, 0.96), hs.l); // v28：加大去灰力度，暗部保色不保灰
      }
      if (m.map && m.map.image instanceof HTMLCanvasElement && !seenTex.has(m.map)) {
        seenTex.add(m.map);
        const cv = m.map.image, g = cv.getContext('2d');
        const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
          d[i] = clamp(L + (r - L) * 1.26, 0, 255);
          d[i + 1] = clamp(L + (gg - L) * 1.26, 0, 255);
          d[i + 2] = clamp(L + (b - L) * 1.26, 0, 255);
        }
        g.putImageData(img, 0, 0);
        m.map.needsUpdate = true;
      }
    }
  });
}
vividPalette();
syncSize();
setView('home');
applyInteractions(0, 0);
let lastMs = null;
renderer.setAnimationLoop((nowMs) => {
  if (lastMs === null) lastMs = nowMs;
  let dt = (nowMs - lastMs) / 1000; lastMs = nowMs;
  dt = clamp(dt, 0, 0.05);
  simT += dt;
  applyInteractions(simT, dt);
  tickInteractionAudio(); // v25：只清理已结束的合成事件引用（快艇转速/油门/水花已由 AudioParam 曲线预排；不改场景/时长）
  applyCamera();
  updateFxMarkers(simT, dt); // v33：四点温和标记呼吸微动 / 触发淡出冷却 / 夜晚可见
  renderer.render(scene, camera);
});
