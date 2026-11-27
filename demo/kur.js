// SürüTakip demo deposunu 4 kişilik, ~3 günlük gerçekçi bir geçmişle sıfırdan kurar (son durumda testler yeşil).
// Ayrıca botun veri deposunu (data/veri.json) bu geçmişle uyumlu başlangıç verisiyle doldurur.
// Kullanım:  node demo/kur.js [hedef-klasör]      (varsayılan: ../suru-takip)
// Sahnede bug için:  node demo/bug.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HEDEF = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'suru-takip'));
const VERI = path.join(__dirname, '..', 'data', 'veri.json');
const SIMDI = Date.now();
const saatOnce = (s) => new Date(SIMDI - s * 3600 * 1000);

const EKIP = {
  Sude: 'sude@goatofdata.dev',
  Nuri: 'nuri@goatofdata.dev',
  Dilara: 'dilara@goatofdata.dev',
  Aykut: 'aykut@goatofdata.dev',
};

function yaz(dosya, icerik) {
  const p = path.join(HEDEF, dosya);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, icerik.replace(/^\n/, ''), 'utf8');
}
function git(args, env) {
  return execFileSync('git', ['-C', HEDEF, ...args], { stdio: 'pipe', env: { ...process.env, ...env } }).toString().trim();
}
function commit(yazar, mesaj, saat) {
  const tarih = saatOnce(saat).toISOString();
  git(['add', '-A']);
  git(['-c', `user.name=${yazar}`, '-c', `user.email=${EKIP[yazar]}`, 'commit', '-q', '-m', mesaj],
    { GIT_AUTHOR_DATE: tarih, GIT_COMMITTER_DATE: tarih });
  return git(['rev-parse', '--short', 'HEAD']);
}

// Klasörün kendisini değil içini temizle: klasör bir terminalde/Explorer'da açıksa Windows silmeye izin vermez
fs.mkdirSync(HEDEF, { recursive: true });
for (const ad of fs.readdirSync(HEDEF)) fs.rmSync(path.join(HEDEF, ad), { recursive: true, force: true, maxRetries: 3 });
execFileSync('git', ['init', '-q', '-b', 'main', HEDEF]);

/* ---------- dosya sürümleri ---------- */
const SENSOR_1 = `
// Tasma sensöründen gelen ham satırı çözer.
// Örnek satır: "TR-1024;38.6;2026-11-27T03:00"
function okumaCoz(satir) {
  const [kupe, sicaklik, zaman] = satir.split(';');
  return { kupe, sicaklik: parseFloat(sicaklik), zaman };
}

module.exports = { okumaCoz };
`;
const SENSOR_2 = `
// Tasma sensöründen gelen ham satırı çözer.
// Örnek satır: "TR-1024;38.6;2026-11-27T03:00"
function okumaCoz(satir) {
  const [kupe, sicaklik, zaman] = satir.split(';');
  return { kupe, sicaklik: parseFloat(sicaklik), zaman };
}

// Sensör bazen boş ya da bozuk zaman damgası gönderiyor
function zamanGecerli(zaman) {
  return !Number.isNaN(Date.parse(zaman));
}

module.exports = { okumaCoz, zamanGecerli };
`;
const SENSOR_3 = `
// Tasma sensöründen gelen ham satırı çözer.
// Örnek satır: "TR-1024;38.6;2026-11-27T03:00"
function okumaCoz(satir) {
  const [kupe, sicaklik, zaman] = satir.split(';');
  return { kupe, sicaklik: parseFloat(sicaklik), zaman };
}

// Sensör bazen boş ya da bozuk zaman damgası gönderiyor
function zamanGecerli(zaman) {
  return !Number.isNaN(Date.parse(zaman));
}

// Tasma pili: %20 altı uyarı, %5 altı kritik
function pilDurumu(yuzde) {
  if (yuzde < 5) return 'kritik';
  if (yuzde < 20) return 'düşük';
  return 'iyi';
}

module.exports = { okumaCoz, zamanGecerli, pilDurumu };
`;

const SURU_1 = `
const SURU = [
  { kupe: 'TR-1024', ad: 'Pamuk', tur: 'keçi' },
  { kupe: 'TR-1025', ad: 'Boncuk', tur: 'keçi' },
  { kupe: 'TR-2001', ad: 'Sarıkız', tur: 'inek' },
];

const hayvanBul = (kupe) => SURU.find((h) => h.kupe === kupe) || null;

module.exports = { SURU, hayvanBul };
`;
const SURU_2 = `
const SURU = [
  { kupe: 'TR-1024', ad: 'Pamuk', tur: 'keçi' },
  { kupe: 'TR-1025', ad: 'Boncuk', tur: 'keçi' },
  { kupe: 'TR-2001', ad: 'Sarıkız', tur: 'inek' },
];

const hayvanBul = (kupe) => SURU.find((h) => h.kupe === kupe) || null;
const adlaBul = (ad) => SURU.find((h) => h.ad.toLowerCase() === String(ad).toLowerCase()) || null;

module.exports = { SURU, hayvanBul, adlaBul };
`;

const SAGLIK_1 = `
const { okumaCoz } = require('./sensor');

const ATES_ESIGI = 40; // °C, keçi için
const KALIBRASYON = 0.4; // tasma deriye tam değmediği için ölçüm biraz düşük gelir

// Ham sensör satırına bakıp hayvan için ateş alarmı çalmalı mı söyler.
function atesAlarmi(satir) {
  const okuma = okumaCoz(satir);
  const gercek = okuma.sicaklik + KALIBRASYON;
  return gercek >= ATES_ESIGI;
}

module.exports = { atesAlarmi, ATES_ESIGI };
`;
const SAGLIK_BOZUK = SAGLIK_1.replace(
  "const ATES_ESIGI = 40; // °C, keçi için",
  "const ATES_ESIGI = 40; // °C, keçi için\nconst PAY = 1; // yanlış alarmları azaltmak için tolerans",
).replace('  return gercek >= ATES_ESIGI;', '  return gercek >= ATES_ESIGI + PAY;');
const SAGLIK_2 = `
const { okumaCoz } = require('./sensor');

const ATES_ESIGI = 40; // °C, keçi için
const HIPOTERMI_ESIGI = 37; // °C altı tehlikeli
const KALIBRASYON = 0.4; // tasma deriye tam değmediği için ölçüm biraz düşük gelir

// Ham sensör satırına bakıp hayvan için ateş alarmı çalmalı mı söyler.
function atesAlarmi(satir) {
  const okuma = okumaCoz(satir);
  const gercek = okuma.sicaklik + KALIBRASYON;
  return gercek >= ATES_ESIGI;
}

// Gece soğukta kalan hayvanlar için düşük ısı uyarısı
function hipotermiUyarisi(satir) {
  const okuma = okumaCoz(satir);
  return okuma.sicaklik + KALIBRASYON < HIPOTERMI_ESIGI;
}

module.exports = { atesAlarmi, hipotermiUyarisi, ATES_ESIGI };
`;

const SUT_1 = `
// Günlük süt verimlerinden (litre) haftalık rapor çıkarır.
function haftalikOrtalama(gunluk) {
  if (!gunluk.length) return 0;
  const toplam = gunluk.reduce((a, b) => a + b, 0);
  return Math.round((toplam / gunluk.length) * 10) / 10;
}

module.exports = { haftalikOrtalama };
`;
const SUT_2 = `
// Günlük süt verimlerinden (litre) haftalık rapor çıkarır.
function haftalikOrtalama(gunluk) {
  if (!gunluk.length) return 0;
  const toplam = gunluk.reduce((a, b) => a + b, 0);
  return Math.round((toplam / gunluk.length) * 10) / 10;
}

function haftalikToplam(gunluk) {
  return Math.round(gunluk.reduce((a, b) => a + b, 0) * 10) / 10;
}

module.exports = { haftalikOrtalama, haftalikToplam };
`;
const SUT_3 = `
// Günlük süt verimlerinden (litre) haftalık rapor çıkarır.
function haftalikOrtalama(gunluk) {
  if (!gunluk.length) return 0;
  const toplam = gunluk.reduce((a, b) => a + b, 0);
  return Math.round((toplam / gunluk.length) * 10) / 10;
}

function haftalikToplam(gunluk) {
  return Math.round(gunluk.reduce((a, b) => a + b, 0) * 10) / 10;
}

// Çiftçiye gidecek tek satırlık özet
function raporSatiri(ad, gunluk) {
  return \`\${ad}: ortalama \${haftalikOrtalama(gunluk)} L, toplam \${haftalikToplam(gunluk)} L\`;
}

module.exports = { haftalikOrtalama, haftalikToplam, raporSatiri };
`;

const T_SENSOR_1 = `
const test = require('node:test');
const assert = require('node:assert');
const { okumaCoz } = require('../src/sensor');

test('sensör satırı küpe numarasını okur', () => {
  assert.strictEqual(okumaCoz('TR-1024;38.6;2026-11-27T03:00').kupe, 'TR-1024');
});
`;
const T_SENSOR_2 = `${T_SENSOR_1}
test('bozuk zaman damgası geçersiz sayılır', () => {
  const { zamanGecerli } = require('../src/sensor');
  assert.strictEqual(zamanGecerli('dün gece'), false);
});
`;
const T_SENSOR_3 = `${T_SENSOR_2}
test('pil yüzde 3 ise kritik', () => {
  const { pilDurumu } = require('../src/sensor');
  assert.strictEqual(pilDurumu(3), 'kritik');
});
`;
const T_SAGLIK_1 = `
const test = require('node:test');
const assert = require('node:assert');
const { atesAlarmi } = require('../src/saglik');

test('sağlıklı keçi için alarm çalmaz', () => {
  assert.strictEqual(atesAlarmi('TR-1024;38.6;2026-11-27T03:00'), false);
});

test('ateşli keçi için alarm çalar', () => {
  assert.strictEqual(atesAlarmi('TR-1025;39.8;2026-11-27T03:00'), true);
});
`;
const T_SAGLIK_2 = `${T_SAGLIK_1}
test('üşüyen keçi için hipotermi uyarısı', () => {
  const { hipotermiUyarisi } = require('../src/saglik');
  assert.strictEqual(hipotermiUyarisi('TR-1024;36.1;2026-11-27T04:00'), true);
});
`;
const T_SUT_1 = `
const test = require('node:test');
const assert = require('node:assert');
const { haftalikOrtalama } = require('../src/sut');

test('haftalık süt ortalaması', () => {
  assert.strictEqual(haftalikOrtalama([2.1, 2.3, 1.9, 2.0, 2.2, 2.4, 2.1]), 2.1);
});
`;
const T_SUT_2 = `${T_SUT_1}
test('haftalık süt toplamı', () => {
  const { haftalikToplam } = require('../src/sut');
  assert.strictEqual(haftalikToplam([2.1, 2.3, 1.9, 2.0, 2.2, 2.4, 2.1]), 15);
});
`;
const README_1 = `
# SürüTakip

Tasma sensörleriyle sürü sağlığı takibi.

\`\`\`
npm test
\`\`\`
`;
const README_2 = `
# SürüTakip

Tasma sensörleriyle sürü sağlığı takibi. Ateşi yükselen ya da üşüyen hayvan için çiftçiye gece de olsa alarm gider.

- \`src/sensor.js\`: tasma verisini çözer, pil ve zaman kontrolü
- \`src/saglik.js\`: ateş ve hipotermi alarmları
- \`src/sut.js\`: süt verimi raporları

\`\`\`
npm test
\`\`\`
`;

/* ---------- geçmiş ---------- */
const H = {};
yaz('package.json', `
{
  "name": "suru-takip",
  "version": "1.0.0",
  "description": "Akıllı çiftlik: tasma sensörlerinden sürü sağlığı takibi",
  "scripts": { "test": "node --test" }
}
`);
yaz('src/sensor.js', SENSOR_1); yaz('src/suru.js', SURU_1); yaz('test/sensor.test.js', T_SENSOR_1);
H.kurulum = commit('Sude', 'ilk kurulum: sürü listesi ve sensör okuyucu', 76);
yaz('README.md', README_1);
commit('Sude', 'docs: README', 75.2);
yaz('src/saglik.js', SAGLIK_1); yaz('test/saglik.test.js', T_SAGLIK_1);
commit('Nuri', 'sağlık modülü: ateş alarmı ve testleri', 70.5);
yaz('src/sut.js', SUT_1); yaz('test/sut.test.js', T_SUT_1);
commit('Dilara', 'süt verimi raporu eklendi', 66);
yaz('src/saglik.js', SAGLIK_BOZUK);
H.eskiBug = commit('Nuri', 'alarm: yanlış alarmlar için tolerans eklendi', 52);
yaz('src/saglik.js', SAGLIK_1);
H.eskiDuzeltme = commit('Dilara', 'fix: ateş alarmı eşiği eski haline getirildi', 51.55);
yaz('src/sensor.js', SENSOR_2); yaz('test/sensor.test.js', T_SENSOR_2);
commit('Aykut', 'sensör: bozuk zaman damgası kontrolü', 48);
yaz('src/suru.js', SURU_2);
commit('Sude', 'sürü: hayvanı adıyla bulma', 45);
yaz('src/sut.js', SUT_2); yaz('test/sut.test.js', T_SUT_2);
commit('Dilara', 'süt: haftalık toplam', 30);
yaz('src/saglik.js', SAGLIK_2); yaz('test/saglik.test.js', T_SAGLIK_2);
commit('Nuri', 'sağlık: hipotermi (düşük ısı) uyarısı', 28.2);
yaz('src/sensor.js', SENSOR_3); yaz('test/sensor.test.js', T_SENSOR_3);
commit('Aykut', 'sensör: tasma pil durumu', 26);
yaz('README.md', README_2);
commit('Sude', 'docs: modül açıklamaları', 6);
yaz('src/sut.js', SUT_3);
commit('Dilara', 'süt: çiftçiye tek satırlık rapor', 4);

/* ---------- botun başlangıç verisi (bu geçmişle uyumlu) ---------- */
const t = (s) => saatOnce(s).toISOString();
const veri = {
  hatalar: [{
    id: 'h1',
    acildi: t(52),
    kapandi: t(51.55),
    testler: ['ateşli keçi için alarm çalar'],
    imza: 'ateşli keçi için alarm çalar AssertionError Expected values to be strictly equal false true',
    suclu: { kisa: H.eskiBug, mesaj: 'alarm: yanlış alarmlar için tolerans eklendi', yazar: 'Nuri' },
    dosyalar: ['src/saglik.js'],
    ilgilenen: 'Dilara',
    duzelten: 'Dilara',
    yontem: 'commit',
    cozum: `${H.eskiDuzeltme} "fix: ateş alarmı eşiği eski haline getirildi"`,
  }],
  gorevler: [
    { id: 'g1', kisi: 'Sude', baslik: 'Proje iskeleti', basla: t(77), bitis: t(75) },
    { id: 'g2', kisi: 'Nuri', baslik: 'Ateş alarmı', basla: t(72), bitis: t(70.4) },
    { id: 'g3', kisi: 'Dilara', baslik: 'Süt verimi raporu', basla: t(68), bitis: t(65.9) },
    { id: 'g4', kisi: 'Aykut', baslik: 'Sensör zaman kontrolü', basla: t(49.5), bitis: t(47.9) },
    { id: 'g5', kisi: 'Sude', baslik: 'Hayvanı adla arama', basla: t(46), bitis: t(44.9) },
    { id: 'g6', kisi: 'Dilara', baslik: 'Haftalık süt toplamı', basla: t(31), bitis: t(29.9) },
    { id: 'g7', kisi: 'Nuri', baslik: 'Hipotermi uyarısı', basla: t(30), bitis: t(28.1) },
    { id: 'g8', kisi: 'Aykut', baslik: 'Tasma pil durumu', basla: t(27.5), bitis: t(25.9) },
    { id: 'g9', kisi: 'Sude', baslik: 'README güncelleme', basla: t(6.5), bitis: t(5.9) },
    { id: 'g10', kisi: 'Dilara', baslik: 'Çiftçiye tek satır rapor', basla: t(5), bitis: t(3.9) },
    { id: 'g11', kisi: 'Aykut', baslik: 'Sensör verisini temizleme', basla: t(1.2), bitis: null },
    { id: 'g12', kisi: 'Nuri', baslik: 'Süt alarmı', basla: t(0.8), bitis: null },
  ],
};
fs.mkdirSync(path.dirname(VERI), { recursive: true });
fs.writeFileSync(VERI, JSON.stringify(veri, null, 2), 'utf8');
fs.rmSync(path.join(path.dirname(VERI), 'atama.json'), { force: true }); // bu demoda dosya ataması yok

console.log(`SürüTakip kuruldu: ${HEDEF} (${git(['rev-list', '--count', 'HEAD'])} commit, 4 kişi)`);
console.log('Testler yeşil. Sahnede bug için:  node demo/bug.js');
