// "Bende çalışıyor, sende çalışmıyor" demosu için iki GERÇEK ortam kaydı üretir (tek bilgisayarda):
//   Sude   → pytest kurulu Python ile testler (geçer)
//   Dilara → PATH'te pytest'siz bir Python önde, "python -m pytest" (kırılır)
// Bilgisayarda pytest'siz bir Python yoksa Dilara'nın kaydı simüle edilir ve bu açıkça işaretlenir.
// Kullanım:  node demo/ortam-demo.js [proje-klasörü]     (varsayılan: ../ekip-algoritma)
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const PROJE = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'ekip-algoritma'));
const ORTAM = path.join(__dirname, '..', 'ortam.js');
const DIZIN = path.join(__dirname, '..', 'data', 'ortamlar');

function pythonlar() {
  const bul = process.platform === 'win32' ? spawnSync('where', ['python'], { encoding: 'utf8' }) : spawnSync('which', ['-a', 'python3', 'python'], { encoding: 'utf8' });
  const yollar = [...new Set((bul.stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean))];
  return yollar.map((yol) => {
    const v = spawnSync(yol, ['--version'], { encoding: 'utf8', timeout: 20000 });
    const surum = ((v.stdout || '') + (v.stderr || '')).match(/Python (\d+\.\d+\.\d+)/);
    if (!surum) return null;
    const p = spawnSync(yol, ['-m', 'pytest', '--version'], { encoding: 'utf8', timeout: 30000 });
    return { yol, surum: surum[1], pytest: p.status === 0 };
  }).filter(Boolean);
}

fs.rmSync(DIZIN, { recursive: true, force: true });
const liste = pythonlar();
const iyi = liste.find((p) => p.pytest);
const kotu = liste.find((p) => !p.pytest);
if (!iyi) {
  console.log('Ortam demosu atlandı: pytest kurulu bir Python bulunamadı (python -m pip install pytest).');
  process.exit(0);
}
const kos = (kisi, test, env) => execFileSync(process.execPath, [ORTAM, '--kisi', kisi, '--proje', PROJE, '--test', test, '--kaydet'], { env: { ...process.env, ...env }, stdio: 'pipe' }).toString().trim().split('\n').pop();

console.log(`Sude: ${kos('Sude', `"${iyi.yol}" -m pytest`, {})}`);
if (kotu) {
  const ayrac = process.platform === 'win32' ? ';' : ':';
  console.log(`Dilara: ${kos('Dilara', 'python -m pytest', { PATH: `${path.dirname(kotu.yol)}${ayrac}${process.env.PATH}` })}`);
} else {
  // Gerçek bir bozuk ortam üretilemedi: Sude'nin kaydından türet, simüle olduğunu işaretle
  const sude = JSON.parse(fs.readFileSync(path.join(DIZIN, 'Sude.json'), 'utf8'));
  const dilara = JSON.parse(JSON.stringify(sude));
  Object.assign(dilara, { kisi: 'Dilara', simule: true, zaman: new Date().toISOString() });
  dilara.python.test = { ...dilara.python.test, surum: '3.14.0', pytest: null, yol: 'python' };
  dilara.python.komut = dilara.python.test;
  dilara.paketler = { ...dilara.paketler, 'pip:pytest': null };
  dilara.test = { komut: 'python -m pytest', ok: false, sayi: { toplam: null, gecen: null, kirilan: null }, hata: 'No module named pytest', kirikTestler: [] };
  fs.writeFileSync(path.join(DIZIN, 'Dilara.json'), JSON.stringify(dilara, null, 2), 'utf8');
  console.log('Dilara: simüle edildi (bu bilgisayarda pytest\'siz ikinci bir Python yok)');
}
