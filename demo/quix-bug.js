// Sahne anı: QuixBugs'taki gerçek tek satırlık bug'ı bir ekip üyesinin commit'iyle koda sokar,
// ardından başka birinin alakasız (masum) bir commit'ini atar.
// Kullanım:
//   node demo/quix-bug.js                          → Aykut, Sude'nin gcd dosyasını bozar (varsayılan sahne)
//   node demo/quix-bug.js quicksort Nuri           → Nuri kendi quicksort'unu bozar (ikinci hata için)
//   node demo/quix-bug.js <algoritma> <yazar> "<commit mesajı>"
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HEDEF = path.resolve(process.env.HEDEF || path.join(__dirname, '..', '..', 'ekip-algoritma'));
const KAYNAK = path.join(__dirname, 'quixbugs');
const [ad = 'gcd', yazar = 'Aykut', mesaj] = process.argv.slice(2);
const MESAJLAR = {
  gcd: 'refactor: gcd argüman sırası sadeleştirildi',
  quicksort: 'perf: quicksort karşılaştırması sadeleştirildi',
  rpn_eval: 'refactor: rpn_eval operand sırası',
  pascal: 'refactor: pascal döngü sınırı',
  sieve: 'refactor: sieve koşulu kısaltıldı',
  kth: 'refactor: kth özyineleme sadeleştirildi',
};

const g = (args) => execFileSync('git', ['-C', HEDEF, ...args], { stdio: 'pipe' }).toString().trim();
function commit(kim, msj) {
  g(['add', '-A']);
  g(['-c', `user.name=${kim}`, '-c', `user.email=${kim.toLowerCase()}@goatofdata.dev`, 'commit', '-q', '-m', msj]);
}

const bugDosya = path.join(KAYNAK, `${ad}.bug.py`);
if (!fs.existsSync(bugDosya)) {
  console.error(`Bilinmeyen algoritma: ${ad}. Seçenekler: ${fs.readdirSync(KAYNAK).filter((f) => f.endsWith('.bug.py')).map((f) => f.replace('.bug.py', '')).join(', ')}`);
  process.exit(1);
}
fs.writeFileSync(path.join(HEDEF, 'algoritmalar', `${ad}.py`), fs.readFileSync(bugDosya, 'utf8'), 'utf8');
commit(yazar, mesaj || MESAJLAR[ad] || `refactor: ${ad} sadeleştirildi`);

// Masum commit: bug artık en son commit'te değil
const masumKisi = ['Dilara', 'Sude', 'Nuri', 'Aykut'].find((k) => k !== yazar);
const readme = path.join(HEDEF, 'README.md');
fs.appendFileSync(readme, `\n<!-- ${new Date().toISOString()} -->\n`, 'utf8');
commit(masumKisi, 'docs: README biçim düzeltmesi');

console.log(`${yazar}, ${ad} algoritmasını bozan commit'i attı (ardından ${masumKisi} masum bir commit attı).`);
