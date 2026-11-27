// Ortam parmak izi: "bende çalışıyor, sende çalışmıyor" sorununu bulmak için her ekip üyesi kendi bilgisayarında bir kez çalıştırır.
// Toplananlar: işletim sistemi, Node sürümü, "python" komutunun hangi Python'u açtığı ve pytest'in olup olmadığı,
// testlerin o makinede geçip geçmediği, ilgili paket sürümleri, git durumu, ortam değişkenlerinin SADECE ADLARI (değerleri asla).
// Kullanım:
//   node ortam.js --kisi Dilara --proje ../ekip-algoritma --test "python -m pytest"
//   [--sunucu http://localhost:4400]   bota gönderir (varsayılan)
//   [--kaydet]                          sunucuya göndermeden data/ortamlar/<kisi>.json olarak kaydeder
const fs = require('fs');
const os = require('os');
const path = require('path');
const { exec, execFile } = require('child_process');
const { sayilar, hataCoz } = require('./analiz');

function arg(ad, vars) {
  const i = process.argv.indexOf(`--${ad}`);
  if (i < 0) return vars;
  const d = process.argv[i + 1];
  return d && !d.startsWith('--') ? d : true;
}

const KISI = arg('kisi');
const PROJE = path.resolve(arg('proje', '.'));
const TEST = arg('test', 'python -m pytest');
const SUNUCU = arg('sunucu', 'http://localhost:4400');
const KAYDET = !!arg('kaydet', false);

const kos = (komut, cwd) => new Promise((resolve) => {
  const env = { ...process.env, NO_COLOR: '1', PY_COLORS: '0', PYTHONIOENCODING: 'utf-8' };
  exec(komut, { cwd, env, timeout: 120000, maxBuffer: 2e7, windowsHide: true }, (err, so, se) => {
    resolve({ ok: !err, kod: err ? err.code : 0, stdout: so || '', out: `${so || ''}\n${se || ''}`.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').trim() });
  });
});
const dosya = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { timeout: 30000, windowsHide: true }, (err, so, se) => resolve({ ok: !err, out: `${so || ''}\n${se || ''}`.trim() }));
});
const ilkSatir = (s) => String(s || '').split(/\r?\n/).find((x) => x.trim()) || '';

async function pythonBilgisi(yol) {
  const v = await dosya(yol, ['--version']);
  const surum = (v.out.match(/Python (\d+\.\d+\.\d+)/) || [])[1] || null;
  const p = surum ? await dosya(yol, ['-m', 'pytest', '--version']) : { ok: false, out: '' };
  return {
    yol,
    surum,
    sahte: !surum && /not found|Microsoft Store|bulunamad/i.test(v.out), // Windows "Store'dan yükle" kısayolu
    pytest: p.ok ? (p.out.match(/pytest (\d+\.\d+\.\d+)/) || [])[1] || 'var' : null,
  };
}

async function pythonlar() {
  const bul = process.platform === 'win32' ? await kos('where python') : await kos('which -a python3 python');
  const yollar = [...new Set(bul.out.split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !/INFO:|not find/i.test(s)))].slice(0, 4);
  const liste = [];
  for (const y of yollar) liste.push(await pythonBilgisi(y));
  return liste;
}

// Test komutu hangi Python'u kullanıyor? ("python -m pytest" → PATH'teki ilk python; tam yol verilmişse o)
async function testPythonu(py) {
  const ilk = (TEST.match(/^\s*"?([^"\s]+)"?/) || [])[1] || '';
  if (!/^python[\d.]*(\.exe)?$|^py(\.exe)?$/i.test(path.basename(ilk))) return null;
  if (/^python3?(\.exe)?$/i.test(ilk)) return py[0] || null;
  return pythonBilgisi(ilk);
}

async function testBilgisi() {
  const t = await kos(TEST, PROJE);
  const s = sayilar(t.out);
  const h = t.ok ? null : hataCoz(t.out, PROJE);
  const hataSatiri = t.ok ? null
    : (t.out.split(/\r?\n/).find((x) => /No module named|not recognized|not found|ModuleNotFound|Cannot find module|command not found/i.test(x))
      || (h && h.mesaj) || ilkSatir(t.out));
  return { komut: TEST, ok: t.ok, sayi: s, hata: hataSatiri ? hataSatiri.trim().slice(0, 200) : null, kirikTestler: h ? h.testAdlari.slice(0, 5) : [] };
}

async function paketler() {
  const sonuc = {};
  // Node: package.json bağımlılıkları ve node_modules'teki kurulu sürüm
  try {
    const pj = JSON.parse(fs.readFileSync(path.join(PROJE, 'package.json'), 'utf8'));
    Object.keys({ ...pj.dependencies, ...pj.devDependencies }).forEach((ad) => {
      try { sonuc[`npm:${ad}`] = JSON.parse(fs.readFileSync(path.join(PROJE, 'node_modules', ad, 'package.json'), 'utf8')).version; } catch (e) { sonuc[`npm:${ad}`] = null; }
    });
  } catch (e) { /* node projesi değil */ }
  // Python: test komutundaki Python'un pip listesi (requirements.txt varsa sadece onlar, yoksa pytest)
  const pyKomut = (TEST.match(/^\s*("[^"]+"|\S+)/) || [])[1];
  if (pyKomut && /python|py(\.exe)?"?$/i.test(pyKomut)) {
    const l = await kos(`${pyKomut} -m pip list --format=json`, PROJE);
    let liste = [];
    try { liste = JSON.parse(l.stdout.trim()); } catch (e) { /* pip yok */ }
    let istenen = ['pytest'];
    try { istenen = fs.readFileSync(path.join(PROJE, 'requirements.txt'), 'utf8').split(/\r?\n/).map((s) => s.split(/[=<>~! ]/)[0].trim().toLowerCase()).filter(Boolean); } catch (e) { /* yok */ }
    istenen.forEach((ad) => { const p = liste.find((x) => x.name.toLowerCase() === ad); sonuc[`pip:${ad}`] = p ? p.version : null; });
  }
  return sonuc;
}

function ortamDegiskenleri() {
  // Projede kullanılan ortam değişkenlerini kaynak koddan bul + bilinen birkaç tane. Sadece "tanımlı mı" bilgisi.
  const adlar = new Set(['ANTHROPIC_API_KEY', 'NODE_ENV', 'PYTHONPATH', 'VIRTUAL_ENV', 'DATABASE_URL']);
  const tara = (dizin, derinlik) => {
    if (derinlik > 3) return;
    let girdiler = [];
    try { girdiler = fs.readdirSync(dizin, { withFileTypes: true }); } catch (e) { return; }
    girdiler.forEach((g) => {
      if (/^(node_modules|\.git|__pycache__|\.venv|venv)$/.test(g.name)) return;
      const p = path.join(dizin, g.name);
      if (g.isDirectory()) tara(p, derinlik + 1);
      else if (/\.(js|ts|py|mjs|cjs)$/.test(g.name)) {
        const icerik = fs.readFileSync(p, 'utf8');
        for (const m of icerik.matchAll(/process\.env\.([A-Z0-9_]+)|os\.environ(?:\.get)?\(?\[?['"]([A-Z0-9_]+)['"]|os\.getenv\(['"]([A-Z0-9_]+)['"]/g)) adlar.add(m[1] || m[2] || m[3]);
      }
    });
  };
  tara(PROJE, 0);
  const sonuc = {};
  [...adlar].sort().forEach((ad) => { sonuc[ad] = process.env[ad] != null && process.env[ad] !== ''; });
  return sonuc;
}

async function gitBilgisi() {
  const g = (args) => dosya('git', ['-C', PROJE, ...args]);
  const head = await g(['rev-parse', '--short', 'HEAD']);
  const dal = await g(['rev-parse', '--abbrev-ref', 'HEAD']);
  const kirli = await g(['status', '--porcelain']);
  return {
    head: head.ok ? head.out : null,
    dal: dal.ok ? dal.out : null,
    degisiklik: kirli.ok ? kirli.out.split(/\r?\n/).filter(Boolean).length : null,
  };
}

async function main() {
  if (!KISI || KISI === true) {
    console.error('Kullanım: node ortam.js --kisi <adın> --proje <klasör> --test "<test komutu>"');
    process.exit(1);
  }
  console.log(`${KISI} için ortam bilgisi toplanıyor…`);
  const py = await pythonlar();
  const iz = {
    kisi: String(KISI),
    zaman: new Date().toISOString(),
    sistem: { platform: process.platform, surum: os.release(), mimari: process.arch },
    node: process.version,
    python: { komut: py[0] || null, hepsi: py, test: await testPythonu(py) },
    test: await testBilgisi(),
    paketler: await paketler(),
    degiskenler: ortamDegiskenleri(),
    git: await gitBilgisi(),
  };
  const ozet = `Node ${iz.node} · python → ${iz.python.komut ? (iz.python.komut.surum || 'çalışmıyor') : 'yok'}${iz.python.komut && iz.python.komut.pytest ? ` (pytest ${iz.python.komut.pytest})` : ''} · testler ${iz.test.ok ? '✅' : '❌'}`;

  if (!KAYDET) {
    try {
      const r = await fetch(`${SUNUCU}/api/ortam`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(iz) });
      if (r.ok) { console.log(`Gönderildi: ${ozet}`); return; }
    } catch (e) { /* sunucuya ulaşılamadı: dosyaya kaydet */ }
    console.log('Sunucuya ulaşılamadı, dosyaya kaydediliyor.');
  }
  const hedef = path.join(__dirname, 'data', 'ortamlar', `${iz.kisi}.json`);
  fs.mkdirSync(path.dirname(hedef), { recursive: true });
  fs.writeFileSync(hedef, JSON.stringify(iz, null, 2), 'utf8');
  console.log(`Kaydedildi: ${hedef}\n${ozet}`);
}

main();
