const fs = require('fs'), path = require('path');
const three = fs.readFileSync(path.join(__dirname, 'three.min.js'), 'utf8');
const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const tpl = fs.readFileSync(path.join(__dirname, 'template.html'), 'utf8');
const texDir = path.join(__dirname, 'assets');
const texData = {};
if (fs.existsSync(texDir)) {
  for (const f of fs.readdirSync(texDir)) {
    if (/\.jpg$/i.test(f)) texData[path.basename(f, path.extname(f))] = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(texDir, f)).toString('base64');
  }
}
const texScript = 'const TEXDATA = ' + JSON.stringify(texData) + ';';
const modelsJs = fs.existsSync(path.join(__dirname, 'assets', 'models.js')) ? fs.readFileSync(path.join(__dirname, 'assets', 'models.js'), 'utf8') : 'const MODEL_DATA = {};';
const audioData = {};
const audioDir = path.join(__dirname, 'assets', 'audio');
if (fs.existsSync(audioDir)) {
  for (const f of fs.readdirSync(audioDir)) {
    if (/\.mp3$/i.test(f)) audioData[path.basename(f, path.extname(f))] = 'data:audio/mpeg;base64,' + fs.readFileSync(path.join(audioDir, f)).toString('base64');
  }
}
const audioScript = 'const AUDIO_DATA = ' + JSON.stringify(audioData) + ';';
const out = tpl.replace('/*__THREE__*/', () => three).replace('/*__TEX__*/', () => texScript).replace('/*__MODELS__*/', () => modelsJs).replace('/*__AUDIO__*/', () => audioScript).replace('/*__APP__*/', () => app);
const dest = path.join(__dirname, '北海宝塔微缩场景_海环版_v33.html');
fs.writeFileSync(dest, out, 'utf8');
console.log('written', dest, out.length, 'bytes');
console.log('external refs in app:', /(src=|href=|url\()\s*["']?https?:/i.test(app));
console.log('external refs in tpl:', /(src=|href=)\s*["']?https?:/i.test(tpl));
