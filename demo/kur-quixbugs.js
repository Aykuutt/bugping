// QuixBugs veri setinden 12 algoritmayı 4 kişiye dağıtan, ~3 günlük gerçekçi geçmişi olan demo projesini kurar.
// Kaynak: QuixBugs (Lin, Koppel, Chen, Solar-Lezama, 2017) · MIT lisansı · demo/quixbugs/LICENSE
// Her algoritmanın doğru hali ve veri setindeki gerçek tek satırlık bug'ı demo/quixbugs içinde.
// Kullanım:  node demo/kur-quixbugs.js [hedef-klasör]     (varsayılan: ../ekip-algoritma)
// Sahnede bug için:  node demo/quix-bug.js               (Aykut, Sude'nin gcd dosyasını bozar)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HEDEF = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'ekip-algoritma'));
const KAYNAK = path.join(__dirname, 'quixbugs');
const DATA = path.join(__dirname, '..', 'data');
const SIMDI = Date.now();
const saatOnce = (s) => new Date(SIMDI - s * 3600 * 1000);
const t = (s) => saatOnce(s).toISOString();

const ATAMA = {
  Nuri: { alan: 'Sıralama', algoritmalar: ['quicksort', 'bucketsort', 'kth'] },
  Aykut: { alan: 'Arama ve diziler', algoritmalar: ['find_in_sorted', 'max_sublist_sum', 'pascal'] },
  Sude: { alan: 'Matematik', algoritmalar: ['gcd', 'sieve', 'get_factors'] },
  Dilara: { alan: 'Metin ve ifadeler', algoritmalar: ['is_valid_parenthesization', 'rpn_eval', 'wrap'] },
};
const eposta = (ad) => `${ad.toLowerCase()}@goatofdata.dev`;

function yaz(dosya, icerik) {
  const p = path.join(HEDEF, dosya);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, icerik, 'utf8');
}
function git(args, env) {
  return execFileSync('git', ['-C', HEDEF, ...args], { stdio: 'pipe', env: { ...process.env, ...env } }).toString().trim();
}
function commit(yazar, mesaj, saat) {
  const tarih = saatOnce(saat).toISOString();
  git(['add', '-A']);
  git(['-c', `user.name=${yazar}`, '-c', `user.email=${eposta(yazar)}`, 'commit', '-q', '-m', mesaj],
    { GIT_AUTHOR_DATE: tarih, GIT_COMMITTER_DATE: tarih });
  return git(['rev-parse', '--short', 'HEAD']);
}
const dogru = (ad) => fs.readFileSync(path.join(KAYNAK, `${ad}.py`), 'utf8');
const bugli = (ad) => fs.readFileSync(path.join(KAYNAK, `${ad}.bug.py`), 'utf8');

function algoritmaEkle(ad) {
  yaz(`algoritmalar/${ad}.py`, dogru(ad));
  yaz(`tests/veri/${ad}.json`, fs.readFileSync(path.join(KAYNAK, `${ad}.json`), 'utf8'));
  yaz(`tests/test_${ad}.py`, `import json
from pathlib import Path

import pytest

from algoritmalar.${ad} import ${ad}

VERI = [json.loads(s) for s in (Path(__file__).parent / "veri" / "${ad}.json").read_text(encoding="utf-8").splitlines() if s.strip()]


@pytest.mark.parametrize("girdi,beklenen", VERI)
def test_${ad}(girdi, beklenen):
    assert ${ad}(*girdi) == beklenen
`);
}

// Klasörün kendisini değil içini temizle (açık bir terminal/Explorer silmeyi engelleyebilir)
fs.mkdirSync(HEDEF, { recursive: true });
for (const ad of fs.readdirSync(HEDEF)) fs.rmSync(path.join(HEDEF, ad), { recursive: true, force: true, maxRetries: 3 });
execFileSync('git', ['init', '-q', '-b', 'main', HEDEF]);

const atamaTablosu = Object.entries(ATAMA).map(([k, a]) => `| ${k} | ${a.alan} | ${a.algoritmalar.map((x) => `\`${x}\``).join(', ')} |`).join('\n');

/* ---------- geçmiş ---------- */
yaz('README.md', `# Ekip Algoritma Kütüphanesi

Goat of Data ekibinin ortak algoritma kütüphanesi. Algoritmalar ve test verileri QuixBugs veri setinden (MIT) alınmıştır.

\`\`\`
python -m pytest
\`\`\`
`);
yaz('pytest.ini', '[pytest]\ntestpaths = tests\naddopts = -q -p no:cacheprovider\n');
yaz('.gitignore', '__pycache__/\n.pytest_cache/\n');
yaz('algoritmalar/__init__.py', '');
yaz('tests/__init__.py', '');
commit('Sude', 'proje iskeleti: pytest ve klasör yapısı', 76);

const H = {};
algoritmaEkle('quicksort'); commit('Nuri', 'quicksort eklendi', 74.2);
algoritmaEkle('find_in_sorted'); commit('Aykut', 'ikili arama (find_in_sorted) eklendi', 73.1);
algoritmaEkle('gcd'); commit('Sude', 'gcd eklendi', 72.4);
algoritmaEkle('is_valid_parenthesization'); commit('Dilara', 'parantez doğrulama eklendi', 71.3);
algoritmaEkle('bucketsort'); commit('Nuri', 'bucketsort eklendi', 66);
algoritmaEkle('rpn_eval'); commit('Dilara', 'ters Polonya gösterimi hesaplayıcı (rpn_eval)', 62.2);
algoritmaEkle('max_sublist_sum'); commit('Aykut', 'en büyük alt dizi toplamı', 58);
algoritmaEkle('sieve'); commit('Sude', 'asal sayı eleği (sieve)', 54.5);
// 2 gün önce: Aykut, Sude'nin gcd dosyasını "sadeleştirirken" bozdu; Sude 15 dk'da düzeltti
yaz('algoritmalar/gcd.py', bugli('gcd'));
H.eskiBug = commit('Aykut', 'refactor: gcd argüman sırası sadeleştirildi', 52);
yaz('algoritmalar/gcd.py', dogru('gcd'));
H.eskiDuzeltme = commit('Sude', 'fix: gcd özyineleme sırası geri alındı', 51.75);
algoritmaEkle('kth'); commit('Nuri', 'kth (k. en küçük eleman) eklendi', 48);
algoritmaEkle('wrap'); commit('Dilara', 'metin kaydırma (wrap) eklendi', 45.4);
algoritmaEkle('pascal'); commit('Aykut', 'Pascal üçgeni eklendi', 30);
algoritmaEkle('get_factors'); commit('Sude', 'asal çarpanlara ayırma (get_factors)', 28.1);
yaz('README.md', `# Ekip Algoritma Kütüphanesi

Goat of Data ekibinin ortak algoritma kütüphanesi. Algoritmalar ve test verileri QuixBugs veri setinden (MIT) alınmıştır.

## Kim neden sorumlu?

| Kişi | Alan | Algoritmalar |
|---|---|---|
${atamaTablosu}

\`\`\`
python -m pytest
\`\`\`
`);
commit('Sude', 'docs: görev dağılımı tablosu', 6);
yaz('algoritmalar/quicksort.py', dogru('quicksort').replace('def quicksort(arr):', '# Ortalama O(n log n), en kötü O(n^2)\ndef quicksort(arr):'));
commit('Nuri', 'quicksort: karmaşıklık notu', 4.1);

/* ---------- bot verisi ---------- */
const atama = {};
Object.entries(ATAMA).forEach(([k, a]) => { atama[k] = { alan: a.alan, dosyalar: a.algoritmalar.map((x) => `algoritmalar/${x}.py`) }; });
const veri = {
  hatalar: [{
    id: 'h1',
    acildi: t(52),
    kapandi: t(51.75),
    testler: ['test_gcd'],
    testDosyalari: ['tests/test_gcd.py'],
    imza: 'test_gcd RecursionError maximum recursion depth exceeded',
    suclu: { kisa: H.eskiBug, mesaj: 'refactor: gcd argüman sırası sadeleştirildi', yazar: 'Aykut' },
    dosyalar: ['algoritmalar/gcd.py'],
    ilgilenen: 'Sude',
    duzelten: 'Sude',
    yontem: 'commit',
    cozum: `${H.eskiDuzeltme} "fix: gcd özyineleme sırası geri alındı"`,
  }],
  gorevler: [
    { id: 'g1', kisi: 'Sude', baslik: 'Proje iskeleti', basla: t(77), bitis: t(75.9) },
    { id: 'g2', kisi: 'Nuri', baslik: 'quicksort', basla: t(75.5), bitis: t(74.1) },
    { id: 'g3', kisi: 'Aykut', baslik: 'İkili arama', basla: t(74.5), bitis: t(73) },
    { id: 'g4', kisi: 'Sude', baslik: 'gcd', basla: t(73.5), bitis: t(72.3) },
    { id: 'g5', kisi: 'Dilara', baslik: 'Parantez doğrulama', basla: t(72.5), bitis: t(71.2) },
    { id: 'g6', kisi: 'Nuri', baslik: 'bucketsort', basla: t(67.5), bitis: t(65.9) },
    { id: 'g7', kisi: 'Dilara', baslik: 'RPN hesaplayıcı', basla: t(64), bitis: t(62.1) },
    { id: 'g8', kisi: 'Aykut', baslik: 'Alt dizi toplamı', basla: t(59.5), bitis: t(57.9) },
    { id: 'g9', kisi: 'Sude', baslik: 'Asal sayı eleği', basla: t(56), bitis: t(54.4) },
    { id: 'g10', kisi: 'Nuri', baslik: 'kth', basla: t(49.5), bitis: t(47.9) },
    { id: 'g11', kisi: 'Dilara', baslik: 'Metin kaydırma', basla: t(47), bitis: t(45.3) },
    { id: 'g12', kisi: 'Aykut', baslik: 'Pascal üçgeni', basla: t(31.5), bitis: t(29.9) },
    { id: 'g13', kisi: 'Sude', baslik: 'Asal çarpanlar', basla: t(29.5), bitis: t(28) },
    { id: 'g14', kisi: 'Aykut', baslik: 'Sayı algoritmalarını sadeleştirme', basla: t(1.3), bitis: null },
    { id: 'g15', kisi: 'Nuri', baslik: 'Sıralama performansı', basla: t(0.9), bitis: null },
  ],
};
fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'veri.json'), JSON.stringify(veri, null, 2), 'utf8');
fs.writeFileSync(path.join(DATA, 'atama.json'), JSON.stringify(atama, null, 2), 'utf8');
// GitHub kullanıcı adı → ekipteki ad (issue bildirimlerinde etiketlemek için); demo issue sayacını sıfırla
fs.writeFileSync(path.join(DATA, 'github-ekip.json'), JSON.stringify({ Aykuutt: 'Aykut' }, null, 2), 'utf8');
fs.rmSync(path.join(DATA, 'demo-issuelar.json'), { force: true });

console.log(`Ekip algoritma projesi kuruldu: ${HEDEF} (${git(['rev-list', '--count', 'HEAD'])} commit, 4 kişi, 12 algoritma)`);
// "Bende çalışıyor, sende çalışmıyor" demosu için ortam kayıtları (bu commit'e göre)
try {
  console.log(execFileSync(process.execPath, [path.join(__dirname, 'ortam-demo.js'), HEDEF], { stdio: 'pipe' }).toString().trim());
} catch (e) {
  console.log(`Ortam kayıtları üretilemedi: ${String(e.message).split('\n')[0]}`);
}
console.log('Sunucu:  node server.js ../ekip-algoritma "python -m pytest"');
console.log('Sahnede bug için:  node demo/quix-bug.js');
