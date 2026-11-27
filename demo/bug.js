// Sahne anı: masum görünen ama alarmı bozan bir commit, ardından da alakasız bir commit atar.
// Kullanım:  node demo/bug.js [hedef-klasör]      (varsayılan: ../suru-takip)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HEDEF = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'suru-takip'));
const g = (args) => execFileSync('git', ['-C', HEDEF, ...args], { stdio: 'pipe' });
function commit(yazar, mesaj) {
  g(['add', '-A']);
  g(['-c', `user.name=${yazar}`, '-c', `user.email=${yazar.toLowerCase().replace('ş','s')}@goatofdata.dev`, 'commit', '-q', '-m', mesaj]);
}

// Bug: "veriyi temizleyelim" derken sıcaklık artık sayı değil metin dönüyor.
// "39.8" + 0.4 = "39.80.4" → sayı değil → ateşli keçinin alarmı hiç çalmıyor.
const sensor = path.join(HEDEF, 'src', 'sensor.js');
fs.writeFileSync(sensor, fs.readFileSync(sensor, 'utf8').replace(
  "  return { kupe, sicaklik: parseFloat(sicaklik), zaman };",
  "  // Bazı tasmalar boşluklu gönderiyor, temizleyelim\n  return { kupe: kupe.trim(), sicaklik: sicaklik.trim(), zaman: zaman.trim() };",
), 'utf8');
commit('Aykut', 'refactor: sensör verisindeki boşlukları temizle');

// Alakasız, masum bir commit: bug artık en son commit'te değil.
const suru = path.join(HEDEF, 'src', 'suru.js');
fs.writeFileSync(suru, fs.readFileSync(suru, 'utf8').replace(
  "  { kupe: 'TR-2001', ad: 'Sarıkız', tur: 'inek' },",
  "  { kupe: 'TR-2001', ad: 'Sarıkız', tur: 'inek' },\n  { kupe: 'TR-1026', ad: 'Fındık', tur: 'keçi' },",
), 'utf8');
commit('Sude', 'sürüye Fındık eklendi');

console.log('Bug\'lı commit atıldı (ardından bir masum commit). Testler artık kırmızı.');
