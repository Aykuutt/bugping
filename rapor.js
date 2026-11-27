// Proje raporu: git geçmişi + bot kayıtlarından (hatalar, görevler) kişi ve takım istatistikleri.
// Not: kişi bazında "en çok hata yapan" sıralaması bilerek yok; hatalar dosya ve takım düzeyinde gösterilir.
const { git } = require('./analiz');
const veri = require('./veri');

async function commitler(repo) {
  const out = await git(repo, ['log', '--no-merges', '--format=@@%h%x1f%an%x1f%at%x1f%s', '--numstat']);
  const liste = [];
  (out || '').split('\n').forEach((l) => {
    if (l.startsWith('@@')) {
      const [kisa, yazar, at, mesaj] = l.slice(2).split('\x1f');
      liste.push({ kisa, yazar, zaman: Number(at) * 1000, mesaj, dosyalar: [] });
    } else if (l.trim() && liste.length) {
      const [e, s, dosya] = l.split('\t');
      liste[liste.length - 1].dosyalar.push({ dosya, ekle: Number(e) || 0, sil: Number(s) || 0 });
    }
  });
  return liste.reverse(); // eskiden yeniye
}

async function sahiplik(repo, dosya) {
  const out = await git(repo, ['blame', '--line-porcelain', 'HEAD', '--', dosya]);
  const say = {};
  (out || '').split('\n').forEach((s) => { if (s.startsWith('author ')) { const a = s.slice(7); say[a] = (say[a] || 0) + 1; } });
  return say;
}

const modul = (dosya) => {
  const atanan = Object.values(veri.atamaOku()).find((a) => (a.dosyalar || []).some((d) => d === dosya || d.replace(/^algoritmalar\/(.+)\.py$/, 'tests/test_$1.py') === dosya || d.replace(/^algoritmalar\/(.+)\.py$/, 'tests/veri/$1.json') === dosya));
  if (atanan) return atanan.alan;
  const dosyaAdi = dosya.split('/').pop();
  if (/^\.|\.ini$|\.toml$|\.cfg$|__init__\.py$/.test(dosyaAdi)) return 'Ayar';
  const ad = dosyaAdi.replace(/\.test\.js$|\.js$|\.md$|\.json$/, '');
  return { sensor: 'Sensör', saglik: 'Sağlık', sut: 'Süt', suru: 'Sürü', README: 'Doküman', package: 'Ayar' }[ad] || ad;
};

async function raporVerisi(repo) {
  const cs = await commitler(repo);
  const v = veri.oku();
  const kisiler = [...new Set(cs.map((c) => c.yazar))];

  const kisi = {};
  kisiler.forEach((k) => {
    kisi[k] = { ad: k, commit: 0, ekle: 0, sil: 0, dosyalar: new Set(), modul: {}, saat: Array(24).fill(0), test: 0, ilk: null, son: null };
  });
  cs.forEach((c) => {
    const p = kisi[c.yazar];
    p.commit += 1;
    p.saat[new Date(c.zaman).getHours()] += 1;
    p.ilk = p.ilk || c.zaman;
    p.son = c.zaman;
    c.dosyalar.forEach((d) => {
      p.ekle += d.ekle; p.sil += d.sil; p.dosyalar.add(d.dosya);
      const m = modul(d.dosya);
      p.modul[m] = (p.modul[m] || 0) + d.ekle + d.sil;
      if (/test/.test(d.dosya)) p.test += d.ekle;
    });
  });

  // Görevler
  kisiler.forEach((k) => {
    const g = v.gorevler.filter((x) => x.kisi === k);
    const biten = g.filter((x) => x.bitis);
    kisi[k].gorevBiten = biten.length;
    kisi[k].gorevAcik = g.filter((x) => !x.bitis).map((x) => x.baslik);
    kisi[k].ortGorevMs = biten.length ? biten.reduce((a, x) => a + (Date.parse(x.bitis) - Date.parse(x.basla)), 0) / biten.length : null;
    const duzeltti = v.hatalar.filter((h) => h.duzelten === k && h.kapandi);
    kisi[k].hataDuzeltti = duzeltti.length;
  });

  // Dosya bazında risk: değişiklik sıklığı + hata sayısı
  const dosya = {};
  cs.forEach((c) => c.dosyalar.forEach((d) => {
    if (/^tests?\//.test(d.dosya)) return;
    const x = dosya[d.dosya] = dosya[d.dosya] || { dosya: d.dosya, degisim: 0, satir: 0, kisiler: new Set(), hata: 0 };
    x.degisim += 1; x.satir += d.ekle + d.sil; x.kisiler.add(c.yazar);
  }));
  v.hatalar.forEach((h) => (h.dosyalar || []).forEach((d) => { if (dosya[d]) dosya[d].hata += 1; }));
  const riskli = Object.values(dosya)
    .map((x) => ({ dosya: x.dosya, degisim: x.degisim, satir: x.satir, kisi: x.kisiler.size, hata: x.hata, puan: x.degisim + x.hata * 3 + (x.kisiler.size - 1) }))
    .sort((a, b) => b.puan - a.puan);

  // Kaynak kodda kim ne kadar yazdı (bugünkü haliyle)
  const sahip = {};
  const kaynaklar = Object.keys(dosya).filter((x) => /^(src|algoritmalar)\/.+\.(js|py)$/.test(x) && !/__init__/.test(x));
  const sonuclar = await Promise.all(kaynaklar.map((d) => sahiplik(repo, d)));
  kaynaklar.forEach((d, i) => { sahip[d] = sonuclar[i]; });

  // Günlük zaman çizelgesi
  const gunKey = (t) => new Date(t).toISOString().slice(0, 10);
  const gunler = {};
  cs.forEach((c) => {
    const g = gunler[gunKey(c.zaman)] = gunler[gunKey(c.zaman)] || { gun: gunKey(c.zaman), commit: {}, hata: 0 };
    g.commit[c.yazar] = (g.commit[c.yazar] || 0) + 1;
  });
  v.hatalar.forEach((h) => { const k = gunKey(Date.parse(h.acildi)); (gunler[k] = gunler[k] || { gun: k, commit: {}, hata: 0 }).hata += 1; });

  const kapali = v.hatalar.filter((h) => h.kapandi);
  const ortMs = kapali.length ? kapali.reduce((a, h) => a + (Date.parse(h.kapandi) - Date.parse(h.acildi)), 0) / kapali.length : null;

  return {
    olusturuldu: new Date().toISOString(),
    ozet: {
      commit: cs.length,
      kisi: kisiler.length,
      gorevBiten: v.gorevler.filter((g) => g.bitis).length,
      gorevAcik: v.gorevler.filter((g) => !g.bitis).length,
      hata: v.hatalar.length,
      hataAcik: v.hatalar.filter((h) => !h.kapandi).length,
      ortDuzelme: ortMs == null ? '-' : veri.sure(ortMs),
      ortDuzelmeMs: ortMs,
      ekle: cs.reduce((a, c) => a + c.dosyalar.reduce((x, d) => x + d.ekle, 0), 0),
      sil: cs.reduce((a, c) => a + c.dosyalar.reduce((x, d) => x + d.sil, 0), 0),
      ilk: cs[0] ? cs[0].zaman : null,
      son: cs.length ? cs[cs.length - 1].zaman : null,
    },
    kisiler: kisiler.map((k) => ({
      ...kisi[k],
      dosyalar: kisi[k].dosyalar.size,
      ortGorev: kisi[k].ortGorevMs == null ? '-' : veri.sure(kisi[k].ortGorevMs),
      modul: Object.entries(kisi[k].modul).sort((a, b) => b[1] - a[1]),
    })),
    riskli,
    sahip,
    gunler: Object.values(gunler).sort((a, b) => a.gun.localeCompare(b.gun)),
    hatalar: v.hatalar.map((h) => ({
      acildi: h.acildi, kapandi: h.kapandi, testler: h.testler, dosyalar: h.dosyalar, duzelten: h.duzelten,
      yontem: h.yontem, sureMs: h.kapandi ? Date.parse(h.kapandi) - Date.parse(h.acildi) : null,
      sure: h.kapandi ? veri.sure(Date.parse(h.kapandi) - Date.parse(h.acildi)) : 'açık',
    })),
    commitler: cs.map((c) => ({ kisa: c.kisa, yazar: c.yazar, zaman: c.zaman, mesaj: c.mesaj, ekle: c.dosyalar.reduce((a, d) => a + d.ekle, 0), sil: c.dosyalar.reduce((a, d) => a + d.sil, 0) })),
  };
}

module.exports = { raporVerisi };
