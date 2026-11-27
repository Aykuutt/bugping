// Kırık testin kök nedenini bulan motor.
// 1) testleri çalıştırır, kaç testin kırıldığını ve hatanın göründüğü yeri çıkarır
// 2) git geçmişinde geriye yürüyüp testlerin son geçtiği commit'i bulur
//    (ayrı bir çalışma ağacında; hızlı olsun diye sadece kırılan test dosyasını koşar)
// 3) bozan commit'in diff'ini çıkarır
// 4) ANTHROPIC_API_KEY varsa Claude'a kök nedeni ve en küçük düzeltmeyi sordurur
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, exec } = require('child_process');

const MAX_GERI = 20;

function git(cwd, args) {
  return new Promise((resolve) => {
    execFile('git', ['-C', cwd, ...args], { maxBuffer: 2e7, windowsHide: true }, (err, out) => {
      resolve(err ? null : out.replace(/\s+$/, ''));
    });
  });
}

function testKos(cwd, komut) {
  return new Promise((resolve) => {
    const basla = Date.now();
    // Renkli çıktı satır okumayı bozar: rengi kapat, yine de gelen ANSI kodlarını temizle
    const env = { ...process.env, NO_COLOR: '1', PY_COLORS: '0', FORCE_COLOR: '0', PYTHONIOENCODING: 'utf-8' };
    exec(komut, { cwd, env, timeout: 180000, maxBuffer: 2e7, windowsHide: true }, (err, so, se) => {
      const temiz = `${so || ''}\n${se || ''}`.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
      resolve({ ok: !err, out: temiz, ms: Date.now() - basla });
    });
  });
}

function neZaman(sn) {
  const fark = Math.max(0, Date.now() / 1000 - sn);
  if (fark < 60) return 'az önce';
  if (fark < 3600) return `${Math.floor(fark / 60)} dk önce`;
  if (fark < 86400) return `${Math.floor(fark / 3600)} saat önce`;
  return `${Math.floor(fark / 86400)} gün önce`;
}

async function commitBilgi(cwd, ref) {
  const l = await git(cwd, ['log', '-1', '--format=%H%x1f%h%x1f%s%x1f%an%x1f%ae%x1f%ct', ref]);
  if (!l) return null;
  const [hash, kisa, mesaj, yazar, eposta, ct] = l.split('\x1f');
  return { hash, kisa, mesaj, yazar, eposta, ne: neZaman(Number(ct)) };
}

/* ---------- test çıktısını okuma ---------- */
function sayilar(out) {
  // pytest özeti: "5 failed, 77 passed, 1 warning in 0.63s"
  const ozet = out.split(/\r?\n/).filter((s) => /\b(passed|failed)\b/.test(s) && / in [\d.]+s\b/.test(s)).pop();
  if (ozet) {
    const al = (ad) => Number((ozet.match(new RegExp(`(\\d+) ${ad}`)) || [])[1] || 0);
    const kirilan = al('failed') + al('errors?');
    const gecen = al('passed');
    return { toplam: kirilan + gecen, gecen, kirilan };
  }
  // node --test özeti: "ℹ tests 8 / ℹ pass 6 / ℹ fail 2"
  const al = (ad) => {
    const m = out.match(new RegExp(`(?:^|\\s)(?:ℹ|#)?\\s*${ad}\\s+(\\d+)`, 'm'));
    return m ? Number(m[1]) : null;
  };
  return { toplam: al('tests'), gecen: al('pass'), kirilan: al('fail') };
}

function hataCoz(out, repo) {
  const satirlar = out.split(/\r?\n/);
  const adlar = [];
  const dosyalar = [];
  const ciftler = [];
  let pyMesaj = '';
  for (const s of satirlar) {
    // pytest: "FAILED tests/test_gcd.py::test_gcd[girdi1-13] - RecursionError: ..."
    const p = s.match(/^(?:FAILED|ERROR) (\S+?)::([\w.]+)(?:\[[^\]]*\])?(?: - (.*))?$/);
    if (p) {
      if (!adlar.includes(p[2])) adlar.push(p[2]);
      const c = ciftler.find((x) => x.ad === p[2] && x.dosya === p[1]);
      if (c) c.adet += 1; else ciftler.push({ ad: p[2], dosya: p[1], adet: 1 });
      if (!dosyalar.includes(p[1])) dosyalar.push(p[1]);
      if (!pyMesaj && p[3]) pyMesaj = p[3].replace(/\.\.\.$/, '');
      continue;
    }
    // node --test: "✖ ateşli keçi için alarm çalar (0.7ms)" ve "test at test\saglik.test.js:9:1"
    const m = s.match(/^\s*(?:✖|not ok \d+ -)\s+(.*?)(?:\s+\([\d.]+ms\))?\s*$/);
    if (m && !/failing tests/.test(m[1]) && !adlar.includes(m[1])) adlar.push(m[1]);
    const n = s.match(/^\s*test at (.+?):\d+:\d+\s*$/);
    if (n) { const d = n[1].replace(/\\/g, '/'); if (!dosyalar.includes(d)) dosyalar.push(d); }
  }
  const eSatiri = satirlar.find((s) => /^E\s+\S/.test(s));
  const mesaj = (eSatiri ? eSatiri.replace(/^E\s+/, '') : '')
    || pyMesaj
    || (satirlar.find((s) => /(Error|Exception|AssertionError|FAIL)/.test(s) && !/^\s*at\s/.test(s)) || '').trim();
  const detay = (satirlar.find((s) => /!==|!=|expected|beklenen|received/i.test(s) && !/^\s*at\s/.test(s) && !s.includes(mesaj)) || '').trim();
  let konum = null;
  const repoN = path.resolve(repo).toLowerCase();
  for (const s of satirlar) {
    const m = s.match(/\(?((?:[A-Za-z]:)?[^\s()]+?\.(?:js|ts|mjs|cjs|py)):(\d+)(?::\d+)?\)?/);
    if (!m || /node:|node_modules|internal\//.test(m[1])) continue;
    const tam = path.resolve(repo, m[1]);
    if (!tam.toLowerCase().startsWith(repoN)) continue;
    konum = { dosya: path.relative(repo, tam).replace(/\\/g, '/'), satir: Number(m[2]) };
    break;
  }
  if (!dosyalar.length && konum && /(^|\/)(test|tests|__tests__)\/|\.test\.|\.spec\.|test_/.test(konum.dosya)) dosyalar.push(konum.dosya);
  return { testAdlari: adlar, testDosyalari: dosyalar, ciftler, mesaj, detay, konum };
}

// Hızlı mod: node --test / pytest kullanılıyorsa sadece verilen test dosyalarını koş
function hizliKomut(testKomutu, dosyalar) {
  const k = testKomutu.trim();
  if (dosyalar && dosyalar.length && (/node\s+--test\s*$/.test(k) || /pytest\b/.test(k))) {
    return { komut: `${k} ${dosyalar.map((d) => `"${d}"`).join(' ')}`, dosyalar };
  }
  return { komut: testKomutu, dosyalar: [] };
}

/* ---------- Claude ---------- */
let istemci = null;
let denendi = false;
function claude() {
  if (!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)) return null;
  if (denendi) return istemci;
  denendi = true;
  try {
    const Anthropic = require('@anthropic-ai/sdk');
    istemci = new Anthropic();
  } catch (e) { istemci = null; }
  return istemci;
}

const SEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['kok_neden', 'aciklama', 'dosya', 'eski', 'yeni'],
  properties: {
    kok_neden: { type: 'string', description: 'Tek cümlelik kök neden, Türkçe' },
    aciklama: { type: 'string', description: 'Testin neden kırıldığı, en fazla 2 cümle, Türkçe, sade dil' },
    dosya: { type: 'string', description: 'Düzeltilecek dosyanın depo içindeki göreli yolu' },
    eski: { type: 'string', description: 'Dosyada birebir ve tek bir kez geçen, değiştirilecek kod parçası' },
    yeni: { type: 'string', description: 'Yerine gelecek düzeltilmiş kod' },
  },
};

async function claudeyaSor({ hata, testOut, diff, dosyalar }) {
  const c = claude();
  if (!c) return null;
  const dosyaMetni = Object.entries(dosyalar).map(([d, icerik]) => `--- ${d} ---\n${icerik}`).join('\n\n');
  const istem = [
    'Bir yazılım projesinde testler kırıldı. Kök nedeni bul ve en küçük düzeltmeyi öner.',
    'Düzeltme, bozan commit\'in amacını korumalı (geri almak yerine hatayı onar).',
    '"eski" alanı dosyada birebir ve tek bir kez geçmeli; boşlukları aynen koru.',
    'Bu bir telefona gidecek bildirim: açıklamayı kısa tut.',
    '',
    `Kırılan testler: ${hata.testAdlari.join(', ')}`,
    `Hata: ${hata.mesaj} ${hata.detay}`,
    '',
    'Test çıktısı:', testOut.slice(-4000),
    '',
    'Testleri bozan commit\'in diff\'i:', diff.slice(0, 8000),
    '',
    'İlgili dosyaların şu anki hali:', dosyaMetni.slice(0, 20000),
  ].join('\n');
  try {
    const yanit = await c.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SEMA } },
      messages: [{ role: 'user', content: istem }],
    });
    if (yanit.stop_reason === 'refusal') return { hata: 'Claude bu isteği yanıtlamadı.' };
    const metin = yanit.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return JSON.parse(metin);
  } catch (e) {
    return { hata: `Claude'a ulaşılamadı: ${e.message || e}` };
  }
}

/* ---------- analiz ---------- */
let mesgul = false;

// adim(metin) ilerlemeyi bildirir; sonuç olarak bir rapor döner
// secenek.bilinenDosyalar: zaten açık hatalara ait test dosyaları (yeni hatayı ayırt etmek için)
async function analizEt(repo, testKomutu, adim = () => {}, secenek = {}) {
  if (mesgul) return { durum: 'mesgul' };
  mesgul = true;
  const basla = Date.now();
  let agac = null;
  try {
    const head = await commitBilgi(repo, 'HEAD');
    adim('Testler çalışıyor…');
    const ilk = await testKos(repo, testKomutu);
    const sayi = sayilar(ilk.out);
    if (ilk.ok) return { durum: 'temiz', head, sayi, testMs: ilk.ms, sure: ((Date.now() - basla) / 1000).toFixed(1) };

    const tumHata = hataCoz(ilk.out, repo);
    const bilinen = secenek.bilinenDosyalar || [];
    const yeni = tumHata.testDosyalari.filter((d) => !bilinen.includes(d));
    if (tumHata.testDosyalari.length && !yeni.length) return { durum: 'bilinen', head, sayi, hata: tumHata, tumTestDosyalari: tumHata.testDosyalari };
    const odak = yeni.length ? yeni : tumHata.testDosyalari;
    const hata = { ...tumHata, testDosyalari: odak };
    if (tumHata.ciftler.length) {
      const bunlar = tumHata.ciftler.filter((c) => odak.includes(c.dosya));
      hata.testAdlari = [...new Set(bunlar.map((c) => c.ad))];
      hata.kirikAdet = bunlar.reduce((a, c) => a + c.adet, 0);
    }
    // hatanın göründüğü yer bu hatanın test dosyası olsun (başka açık hatanınki değil)
    if (odak.length && (!hata.konum || !odak.includes(hata.konum.dosya))) {
      const aranan = `${odak[0]}:`;
      const bulunan = ilk.out.replace(/\\/g, '/').split('\n').find((s) => s.includes(aranan));
      const satir = bulunan ? parseInt(bulunan.slice(bulunan.indexOf(aranan) + aranan.length), 10) : NaN;
      hata.konum = { dosya: odak[0], satir: Number.isNaN(satir) ? null : satir };
    }
    adim(`${hata.testAdlari.length || 1} test kırıldı, kök neden aranıyor…`);

    const hizli = hizliKomut(testKomutu, odak);
    const kayitlar = (await git(repo, ['log', `-n${MAX_GERI + 1}`, '--format=%H'])) || '';
    const hashler = kayitlar.split('\n').filter(Boolean);
    const incelenen = [];
    let suclu = null;
    let yesilBulundu = false;

    if (hashler.length) {
      agac = fs.mkdtempSync(path.join(os.tmpdir(), 'bugping-'));
      fs.rmSync(agac, { recursive: true, force: true });
      if ((await git(repo, ['worktree', 'add', '--detach', '-f', agac, hashler[0]])) === null) agac = null;
    }
    if (agac) {
      for (let i = 0; i < hashler.length; i += 1) {
        await git(agac, ['checkout', '-q', '--detach', '-f', hashler[i]]);
        const c = await commitBilgi(agac, 'HEAD');
        const t = await testKos(agac, hizli.komut);
        incelenen.push({ ...c, ok: t.ok });
        adim(`${c.kisa} "${c.mesaj}" → ${t.ok ? 'geçti' : 'kırık'}`);
        if (t.ok) { yesilBulundu = true; suclu = i === 0 ? null : await commitBilgi(repo, hashler[i - 1]); break; }
      }
    }

    let diff = '';
    let dosyalar = [];
    let kaynak = 'bulunamadi';
    if (yesilBulundu && !suclu) {
      kaynak = 'calisma-alani';
      diff = (await git(repo, ['diff', 'HEAD'])) || '';
      dosyalar = ((await git(repo, ['diff', '--name-only', 'HEAD'])) || '').split('\n').filter(Boolean);
    } else if (suclu) {
      kaynak = 'commit';
      diff = (await git(repo, ['show', '--format=', '--unified=2', suclu.hash])) || '';
      dosyalar = ((await git(repo, ['show', '--format=', '--name-only', suclu.hash])) || '').split('\n').filter(Boolean);
    }

    let oneri = null;
    let uyari = null;
    if (diff && claude()) {
      adim('Claude düzeltme hazırlıyor…');
      const ilgili = new Set(dosyalar);
      if (hata.konum) ilgili.add(hata.konum.dosya);
      const icerikler = {};
      for (const d of [...ilgili].slice(0, 8)) {
        try { icerikler[d] = fs.readFileSync(path.join(repo, d), 'utf8'); } catch (e) { /* silinmiş */ }
      }
      oneri = await claudeyaSor({ hata, testOut: ilk.out, diff, dosyalar: icerikler });
      if (oneri && oneri.hata) { uyari = oneri.hata; oneri = null; }
      if (oneri) {
        // önerinin hangi satıra düştüğünü bul (bildirimde göstermek için)
        try {
          const icerik = fs.readFileSync(path.resolve(repo, oneri.dosya), 'utf8');
          const i = icerik.indexOf(oneri.eski);
          if (i >= 0) oneri.satir = icerik.slice(0, i).split('\n').length;
        } catch (e) { /* önemli değil */ }
      }
    }

    return {
      durum: 'kirik',
      head,
      sayi,
      hata,
      suclu,
      kaynak,
      incelenen,
      diff: diff.slice(0, 6000),
      dosyalar,
      oneri,
      uyari,
      hizliDosya: hizli.dosyalar.length > 0,
      testDosyalari: odak,
      tumTestDosyalari: tumHata.testDosyalari,
      testOut: ilk.out.slice(-3000),
      sure: ((Date.now() - basla) / 1000).toFixed(1),
    };
  } finally {
    if (agac) {
      await git(repo, ['worktree', 'remove', '--force', agac]);
      await git(repo, ['worktree', 'prune']);
    }
    mesgul = false;
  }
}

// Bildirimdeki butonların yaptığı işler
async function eylemUygula(repo, testKomutu, rapor, tur) {
  if (!rapor || rapor.durum !== 'kirik') return { ok: false, mesaj: 'Bu bildirim artık geçerli değil.' };
  if (tur === 'oneri') {
    const o = rapor.oneri;
    if (!o) return { ok: false, mesaj: 'Uygulanacak bir öneri yok.' };
    const hedef = path.resolve(repo, o.dosya);
    if (!hedef.toLowerCase().startsWith(path.resolve(repo).toLowerCase() + path.sep)) return { ok: false, mesaj: 'Öneri depo dışını gösteriyor.' };
    let icerik;
    try { icerik = fs.readFileSync(hedef, 'utf8'); } catch (e) { return { ok: false, mesaj: `${o.dosya} okunamadı.` }; }
    if (icerik.split(o.eski).length !== 2) return { ok: false, mesaj: 'Önerilen satır dosyada artık yok (kod değişmiş olabilir).' };
    fs.writeFileSync(hedef, icerik.replace(o.eski, o.yeni), 'utf8');
  } else if (tur === 'geri_al') {
    if (!rapor.suclu) return { ok: false, mesaj: 'Geri alınacak commit yok.' };
    if ((await git(repo, ['revert', '--no-commit', rapor.suclu.hash])) === null) {
      await git(repo, ['revert', '--abort']);
      return { ok: false, mesaj: 'Commit geri alınamadı (çakışma var).' };
    }
  } else return { ok: false, mesaj: 'Bilinmeyen işlem.' };

  // Bu hatanın testleri geçiyor mu? (başka açık hatalar olabilir, onlar ayrı)
  const hizli = hizliKomut(testKomutu, rapor.testDosyalari || []);
  const odak = hizli.dosyalar.length ? await testKos(repo, hizli.komut) : null;
  const t = await testKos(repo, testKomutu);
  const sayi = sayilar(t.out);
  const ok = odak ? odak.ok : t.ok;
  return {
    ok,
    hepsiYesil: t.ok,
    sayi,
    mesaj: ok ? 'Testler geçiyor.' : 'Değişiklik uygulandı ama testler hâlâ kırık.',
    not: 'Değişiklik çalışma alanında, commit etmek sana kalmış.',
  };
}

module.exports = { analizEt, eylemUygula, git, commitBilgi, sayilar, hataCoz, claudeVar: () => !!claude() };
