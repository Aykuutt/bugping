// "Bende çalışıyor, sende çalışmıyor": iki ortam parmak izini karşılaştırıp farkları önem sırasıyla çıkarır.
// Uzun bilgisayar yollarını kısalt (okunur olsun, kullanıcı klasör adları gruba düşmesin): C:\Users\x\...\Python311\python.exe → …\Python311\python.exe
const kisaYol = (metin) => String(metin || '').replace(/[A-Za-z]:[\\/](?:[^\\/:"\s]+[\\/])*?([^\\/:"\s]+[\\/][^\\/:"\s]+)(?=["\s:]|$)/g, '…\\$1');
const pyAd = (p) => (p ? (p.surum ? `Python ${p.surum}` : (p.sahte ? 'Windows Store kısayolu (gerçek Python değil)' : 'çalışmayan Python')) : 'Python yok');
const anaSurum = (v) => String(v || '').replace(/^v/, '').split('.').slice(0, 2).join('.');
// Türkçe ekler: Aykut'ta / Sude'de / Dilara'da, Aykut'un / Dilara'nın
const sonUnlu = (ad) => { const u = String(ad).toLocaleLowerCase('tr-TR').match(/[aeıioöuü]/g) || ['e']; return u[u.length - 1]; };
const unluyleBiter = (ad) => /[aeıioöuü]$/i.test(ad);
const da = (ad) => `${ad}'${/[fstkçşhp]$/i.test(ad) ? 't' : 'd'}${'aıou'.includes(sonUnlu(ad)) ? 'a' : 'e'}`;
const nin = (ad) => `${ad}'${unluyleBiter(ad) ? 'n' : ''}${{ a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }[sonUnlu(ad)]}`;
const sistemAd = (s) => ({ win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[s.platform] || s.platform);

function ozet(iz) {
  const tp = iz.python.test || iz.python.komut;
  const py = tp ? `${pyAd(tp)}${tp.pytest ? ` + pytest ${tp.pytest}` : tp.surum ? ' (pytest yok)' : ''}` : 'Python yok';
  const t = iz.test.ok ? `✅ ${iz.test.sayi.gecen}/${iz.test.sayi.toplam}` : '❌';
  return `${sistemAd(iz.sistem)} · Node ${anaSurum(iz.node)} · ${py} · testler ${t}`;
}

// a: sorun yaşayan (bende çalışmıyor), b: çalışan
function karsilastir(a, b) {
  const farklar = []; // { puan, metin, cozum }
  const ayni = [];
  const A = a.kisi; const B = b.kisi;
  const ta = a.python.test; const tb = b.python.test;

  // 1) Test komutunun açtığı Python ve pytest
  if (ta || tb) {
    if (ta && ta.sahte) {
      farklar.push({ puan: 10, metin: `${da(A)} \`python\` yazınca gerçek Python değil, Windows Store kısayolu açılıyor.`, cozum: 'Python\'u kur ya da Ayarlar → Uygulama yürütme diğer adları\'ndan python kısayolunu kapat.' });
    } else if (tb && tb.pytest && ta && !ta.pytest) {
      const pytestliBaska = (a.python.hepsi || []).find((p) => p.pytest);
      farklar.push({
        puan: 10,
        metin: `${nin(A)} test komutu ${pyAd(ta)} açıyor ve orada *pytest kurulu değil*. ${da(B)} ${pyAd(tb)} + pytest ${tb.pytest}.`,
        cozum: pytestliBaska
          ? `${nin(A)} bilgisayarında pytest'li bir ${pyAd(pytestliBaska)} zaten var ama \`python\` yazınca o açılmıyor. Testi \`"${kisaYol(pytestliBaska.yol)}" -m pytest\` ile çalıştır ya da PATH'te onu öne al.`
          : `\`python -m pip install pytest\``,
      });
    } else if (ta && tb && anaSurum(ta.surum) !== anaSurum(tb.surum)) {
      farklar.push({ puan: 4, metin: `Python sürümü farklı: ${da(A)} ${ta.surum}, ${da(B)} ${tb.surum}.`, cozum: 'Ekipte tek bir Python sürümünde anlaşın (ör. .python-version dosyası).' });
    } else if (ta && tb) ayni.push(`Python ${ta.surum}`);
    const cokluPython = (a.python.hepsi || []).filter((p) => p.surum).length;
    if (cokluPython > 1 && !farklar.some((f) => f.puan === 10)) {
      farklar.push({ puan: 3, metin: `${nin(A)} bilgisayarında ${cokluPython} ayrı Python var: ${(a.python.hepsi || []).filter((p) => p.surum).map((p) => p.surum).join(', ')}. Hangisinin açıldığına dikkat.`, cozum: null });
    }
  }

  // 2) Node
  if (anaSurum(a.node).split('.')[0] !== anaSurum(b.node).split('.')[0]) {
    farklar.push({ puan: 5, metin: `Node ana sürümü farklı: ${da(A)} ${a.node}, ${da(B)} ${b.node}.`, cozum: 'Aynı Node sürümünü kullanın (ör. .nvmrc).' });
  } else ayni.push(`Node ${anaSurum(a.node)}`);

  // 3) Paketler
  Object.keys({ ...a.paketler, ...b.paketler }).forEach((p) => {
    const va = a.paketler[p]; const vb = b.paketler[p];
    const ad = p.replace(/^(npm|pip):/, '');
    if (vb && !va && !(p === 'pip:pytest' && farklar.some((f) => f.puan === 10))) farklar.push({ puan: 8, metin: `\`${ad}\` ${da(B)} kurulu (${vb}), ${da(A)} yok.`, cozum: p.startsWith('npm:') ? '`npm install`' : `\`python -m pip install ${ad}\`` });
    else if (va && vb && va !== vb) farklar.push({ puan: 3, metin: `\`${ad}\` sürümü farklı: ${da(A)} ${va}, ${da(B)} ${vb}.`, cozum: 'Sürümleri sabitleyin (package-lock / requirements.txt).' });
  });

  // 4) Ortam değişkenleri (sadece tanımlı mı)
  Object.keys(b.degiskenler || {}).forEach((ad) => {
    if (b.degiskenler[ad] && !(a.degiskenler || {})[ad]) farklar.push({ puan: 6, metin: `\`${ad}\` ortam değişkeni ${da(B)} tanımlı, ${da(A)} değil.`, cozum: `${A} kendi \`${ad}\` değerini tanımlamalı (değer paylaşılmaz).` });
  });

  // 5) Git
  if (a.git.head && b.git.head && a.git.head !== b.git.head) farklar.push({ puan: 5, metin: `Farklı commit'tesiniz: ${A} \`${a.git.head}\`, ${B} \`${b.git.head}\`.`, cozum: '`git pull` ile aynı commit\'e gelin.' });
  else if (a.git.head) ayni.push(`aynı commit (\`${a.git.head}\`)`);
  if (a.git.degisiklik) farklar.push({ puan: 4, metin: `${da(A)} commit edilmemiş ${a.git.degisiklik} değişiklik var.`, cozum: '`git status` ile bak; deneme amaçlıysa `git stash`.' });

  // 6) İşletim sistemi
  if (a.sistem.platform !== b.sistem.platform) farklar.push({ puan: 2, metin: `İşletim sistemi farklı: ${A} ${sistemAd(a.sistem)}, ${B} ${sistemAd(b.sistem)} (dosya yolları, satır sonları).`, cozum: null });
  else ayni.push(sistemAd(a.sistem));

  farklar.sort((x, y) => y.puan - x.puan);
  return { farklar, ayni };
}

module.exports = { karsilastir, ozet, kisaYol };
