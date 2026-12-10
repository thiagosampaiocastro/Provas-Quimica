// Ajusta o projeto Android gerado pelo Capacitor: permissão de câmera, ícones, abertura e versão.
import fs from 'node:fs';
import path from 'node:path';

const A = 'android/app/src/main';
const res = path.join(A, 'res');

// câmera (getUserMedia no WebView) e permissão opcional do hardware
const mf = path.join(A, 'AndroidManifest.xml');
let m = fs.readFileSync(mf, 'utf8');
if (!m.includes('android.permission.CAMERA')) {
  m = m.replace('<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.INTERNET" />\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />');
}
// a tela em pé facilita enquadrar o cartão
m = m.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="portrait"');
fs.writeFileSync(mf, m);

// ícones
for (const d of fs.readdirSync('res')) {
  if (!d.startsWith('mipmap-')) continue;
  for (const f of fs.readdirSync(path.join('res', d))) fs.copyFileSync(path.join('res', d, f), path.join(res, d, f));
}
fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1D7A4C</color>\n</resources>\n');

// abertura: fundo claro com o ícone no centro, no lugar da imagem padrão do Capacitor
for (const d of fs.readdirSync(res)) {
  const p = path.join(res, d, 'splash.png');
  if (fs.existsSync(p)) fs.rmSync(p);
}
fs.copyFileSync('res/splash_icon.png', path.join(res, 'drawable/splash_icon.png'));
fs.writeFileSync(path.join(res, 'drawable/splash.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n    <item android:drawable="@color/splash_bg"/>\n    <item android:width="120dp" android:height="120dp" android:gravity="center" android:drawable="@drawable/splash_icon"/>\n</layer-list>\n');
fs.writeFileSync(path.join(res, 'values/splash_bg.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="splash_bg">#F3F6F4</color>\n</resources>\n');

// versão: VERSION_CODE (número da execução do CI) e VERSION_NAME
const bg = 'android/app/build.gradle';
let g = fs.readFileSync(bg, 'utf8');
const code = parseInt(process.env.VERSION_CODE || '1', 10), name = process.env.VERSION_NAME || '1.0.' + code;
g = g.replace(/versionCode \d+/, 'versionCode ' + code).replace(/versionName "[^"]*"/, `versionName "${name}"`);
fs.writeFileSync(bg, g);
console.log('Android ajustado: versão', name, '(' + code + ')');
