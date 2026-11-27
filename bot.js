// BugPing botu: commit'leri izler, hata olunca gruba tek mesaj atar, gruptaki komutlara cevap verir.
// Aynı anda birden fazla açık hatayı ayrı ayrı takip eder (Hata #1, Hata #2 …).
// Mesaj biçimi: *kalın*, `kod`, _italik_, @İsim (etiket). Arayüz bunları biçimlendirir.
const path = require('path');
const { analizEt, eylemUygula, git, claudeVar } = require('./analiz');
const veri = require('./veri');

const BOT = 'BugPing';

const sonUnlu = (ad) => { const u = String(ad).toLocaleLowerCase('tr-TR').match(/[aeıioöuü]/g) || ['e']; return u[u.length - 1]; };
const unluyleBiter = (ad) => /[aeıioöuü]$/i.test(ad);
// Türkçe ekler: Aykut'un / Dilara'nın, Aykut'a / Sude'ye
const iyelik = (ad) => `${ad}'${unluyleBiter(ad) ? 'n' : ''}${{ a: 'ın', ı: 'ın', e: 'in', i: 'in', o: 'un', u: 'un', ö: 'ün', ü: 'ün' }[sonUnlu(ad)]}`;
const bulunma = (ad) => `${ad}'${/[fstkçşhp]$/i.test(ad) ? 't' : 'd'}${'aıou'.includes(sonUnlu(ad)) ? 'a' : 'e'}`; // Aykut'ta, Sude'de
const yonelme = (ad) =>`${ad}'${unluyleBiter(ad) ? 'y' : ''}${'aıou'.includes(sonUnlu(ad)) ? 'a' : 'e'}`;

const kucuk = (s) => String(s || '').toLocaleLowerCase('tr-TR');
const kelimeler = (s) => kucuk(s).replace(/[^a-zçğıöşü0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2);
const kok = (w) => w.slice(0, 5);

function benzerlik(a, b) {
  const x = new Set(kelimeler(a)); const y = new Set(kelimeler(b));
  if (!x.size || !y.size) return 0;
  let ortak = 0;
  x.forEach((w) => { if (y.has(w)) ortak += 1; });
  return ortak / Math.min(x.size, y.size);
}

class Bot {
  constructor({ repo, testKomutu, gonder }) {
    this.repo = repo;
    this.proje = path.basename(repo);
    this.testKomutu = testKomutu;
    this.gonder = gonder; // ({kimden, metin, ek}) => void
    this.sonHead = null;
    this.aciklar = []; // { no, kayitId, rapor, acildi, ilgilenen }
    this.sayac = 0;
    this.calisiyor = false;
  }

  soyle(metin, ek) { this.gonder({ kimden: BOT, metin, ek }); }

  sayiMetni(s) {
    if (!s || s.toplam == null) return '';
    return `${s.gecen}/${s.toplam} geçiyor`;
  }

  hataEtiketi(a) {
    const r = a.rapor;
    const neyi = (r.testDosyalari || []).map((d) => path.basename(d).replace(/^test_|\.test\.js$|\.py$/g, '')).join(', ') || r.hata.testAdlari[0] || '?';
    return `#${a.no} ${neyi}${r.suclu ? ` (${r.suclu.yazar})` : ''}${a.ilgilenen ? ` · ilgilenen @${a.ilgilenen}` : ''}`;
  }

  /* ---------- izleme ---------- */
  async baslat() {
    this.sonHead = await git(this.repo, ['rev-parse', 'HEAD']);
    setInterval(() => this.yokla(), 2000);
  }

  async yokla() {
    if (this.calisiyor) return;
    const head = await git(this.repo, ['rev-parse', 'HEAD']);
    if (!head || head === this.sonHead) return;
    this.calisiyor = true;
    try {
      const tamam = await this.yeniCommit();
      if (tamam !== false) this.sonHead = head;
    } finally { this.calisiyor = false; }
  }

  async yeniCommit() {
    const bilinen = this.aciklar.flatMap((a) => a.rapor.testDosyalari || []);
    const rapor = await analizEt(this.repo, this.testKomutu, () => {}, { bilinenDosyalar: bilinen });
    if (rapor.durum === 'mesgul') return false; // bir sonraki yoklamada tekrar dene

    // Testleri artık geçen açık hataları kapat
    const kirikDosyalar = rapor.durum === 'temiz' ? [] : (rapor.tumTestDosyalari || []);
    const kapananlar = this.aciklar.filter((a) => (a.rapor.testDosyalari || []).length && !(a.rapor.testDosyalari || []).some((d) => kirikDosyalar.includes(d)));
    if (rapor.durum === 'temiz') this.aciklar.forEach((a) => { if (!kapananlar.includes(a)) kapananlar.push(a); });
    kapananlar.forEach((a) => {
      const k = this.kapat(a, { duzelten: rapor.head.yazar, yontem: 'commit', cozum: `${rapor.head.kisa} "${rapor.head.mesaj}"` });
      this.soyle(`✅ *Hata #${a.no} kapandı* (${this.sayiMetni(rapor.sayi)}). @${iyelik(rapor.head.yazar)} commit'i düzeltti: \`${rapor.head.kisa}\` "${rapor.head.mesaj}"\n⏱ Hata *${veri.sure(k.ms)}* sürdü.`);
    });

    if (rapor.durum === 'kirik') await this.hataAc(rapor);
    else if (rapor.durum === 'bilinen' && !kapananlar.length) {
      this.soyle(`🔴 @${iyelik(rapor.head.yazar)} commit'i (\`${rapor.head.kisa}\`) sonrasında hâlâ açık: ${this.aciklar.map((a) => this.hataEtiketi(a)).join(' · ')}`);
    }
    return true;
  }

  async dosyaSahibi(dosya, haric) {
    // Önce görev dağılımına bak (data/atama.json), yoksa git blame ile en çok satırı yazan kişi
    const atama = veri.atamaOku();
    const atanan = Object.entries(atama).find(([, a]) => (a.dosyalar || []).includes(dosya));
    if (atanan) return atanan[0] === haric ? null : { ad: atanan[0], alan: atanan[1].alan, atama: true };
    const out = await git(this.repo, ['blame', '--line-porcelain', 'HEAD', '--', dosya]);
    if (!out) return null;
    const say = {};
    out.split('\n').forEach((s) => { if (s.startsWith('author ')) { const a = s.slice(7); say[a] = (say[a] || 0) + 1; } });
    const toplam = Object.values(say).reduce((a, b) => a + b, 0);
    const [ad, n] = Object.entries(say).sort((a, b) => b[1] - a[1])[0] || [];
    if (!ad || ad === haric) return null;
    return { ad, oran: Math.round((n / toplam) * 100) };
  }

  async hataAc(rapor) {
    const { hata, suclu, sayi } = rapor;
    const imza = `${hata.testAdlari.join(' ')} ${hata.mesaj} ${hata.detay}`;
    const v = veri.oku();
    const eski = v.hatalar.filter((h) => h.kapandi).map((h) => {
      const ayniDosya = (h.testDosyalari || []).some((d) => (rapor.testDosyalari || []).includes(d));
      // iki tarafta da test dosyası biliniyorsa aynı dosya şart (benzer hata mesajı yetmez)
      if ((h.testDosyalari || []).length && (rapor.testDosyalari || []).length) return { h, p: ayniDosya ? 1 : 0 };
      return { h, p: benzerlik(imza, h.imza) };
    }).filter((x) => x.p >= 0.5).sort((a, b) => b.p - a.p)[0];
    const sahip = suclu && rapor.dosyalar[0] ? await this.dosyaSahibi(rapor.dosyalar[0], suclu.yazar) : null;
    const suclununGorevi = suclu ? v.gorevler.find((g) => g.kisi === suclu.yazar && !g.bitis) : null;

    const kayit = {
      id: veri.yeniId('h'),
      acildi: new Date().toISOString(),
      kapandi: null,
      testler: hata.testAdlari,
      testDosyalari: rapor.testDosyalari,
      imza,
      suclu: suclu ? { kisa: suclu.kisa, mesaj: suclu.mesaj, yazar: suclu.yazar } : null,
      dosyalar: rapor.dosyalar,
      ilgilenen: null,
      duzelten: null,
      yontem: null,
      cozum: null,
    };
    veri.guncelle((d) => { d.hatalar.push(kayit); });
    this.sayac += 1;
    const acik = { no: this.sayac, kayitId: kayit.id, rapor, acildi: Date.now(), ilgilenen: null, sahip: sahip ? sahip.ad : null };
    this.aciklar.push(acik);

    const s = [];
    const n = hata.kirikAdet || sayi.kirilan || hata.testAdlari.length || 1;
    s.push(`🔴 *Hata #${acik.no}* · ${n} test kırıldı · ${this.proje} (${this.sayiMetni(sayi)})`);
    if (hata.testAdlari.length) s.push(`Kırılan: ${hata.testAdlari.map((t) => `"${t}"`).join(', ')}${hata.mesaj ? ` → _${hata.mesaj.slice(0, 90)}_` : ''}`);
    if (suclu) {
      s.push('');
      s.push(`🎯 Suçlu commit: \`${suclu.kisa}\` "${suclu.mesaj}" · @${suclu.yazar} · ${suclu.ne}`);
      const testteGorunuyor = hata.konum && !rapor.dosyalar.includes(hata.konum.dosya);
      s.push(testteGorunuyor
        ? `📍 Hata \`${hata.konum.dosya}\` içinde görünüyor ama değişiklik \`${rapor.dosyalar.join(', ')}\` dosyasında`
        : `📍 Değişen dosya: \`${rapor.dosyalar.join(', ')}\``);
    } else if (rapor.kaynak === 'calisma-alani') {
      s.push('🎯 Son commit sağlam, sorun henüz commit edilmemiş değişikliklerde.');
    } else {
      s.push(`🤔 Son ${rapor.incelenen.length} commit'in hepsinde testler kırık, bozan commit daha eskide.`);
    }
    if (rapor.oneri) {
      s.push('');
      s.push(`💡 ${rapor.oneri.aciklama}`);
      s.push(`🔧 Önerilen düzeltme (\`${rapor.oneri.dosya}\`${rapor.oneri.satir ? `, ${rapor.oneri.satir}. satır` : ''}):`);
    }
    if (sahip && sahip.atama) s.push(`👤 \`${rapor.dosyalar[0]}\` @${yonelme(sahip.ad)} atanmış (${sahip.alan}). Değişikliği @${suclu.yazar} yaptı, birlikte bakın.`);
    else if (sahip) s.push(`👤 \`${rapor.dosyalar[0]}\` dosyasının %${sahip.oran}'ini @${sahip.ad} yazdı, fikir verebilir.`);
    if (suclununGorevi) s.push(`📌 @${iyelik(suclu.yazar)} açık görevi: "${suclununGorevi.baslik}"`);
    if (eski) {
      const h = eski.h;
      s.push(`🧠 Bu test ${veri.sure(Date.now() - Date.parse(h.acildi))} önce de kırılmıştı${h.suclu ? ` (${iyelik(h.suclu.yazar)} commit'i)` : ''}. @${h.duzelten} ${veri.sure(Date.parse(h.kapandi) - Date.parse(h.acildi))}'da çözmüştü: ${h.cozum}`);
    }
    if (this.aciklar.length > 1) s.push(`📋 Açık hatalar: ${this.aciklar.map((a) => this.hataEtiketi(a)).join(' · ')}`);
    s.push('');
    s.push(`⏱ ${rapor.sure} saniyede bulundu (${rapor.incelenen.length} commit tarandı${rapor.hizliDosya ? ', sadece kırılan test dosyası koşuldu' : ''})`);
    const no = this.aciklar.length > 1 ? ` ${acik.no}` : '';
    const komutlar = [`\`ben${no}\` → sahiplen`];
    if (rapor.oneri) komutlar.push(`\`düzelt${no}\` → öneriyi uygula`);
    if (suclu) komutlar.push(`\`geri al${no}\` → commit'i geri al`);
    s.push(komutlar.join(' · '));
    if (!claudeVar() && suclu) s.push('_Claude bağlı değil: açıklama ve düzeltme önerisi kapalı._');

    let ek = null;
    if (rapor.oneri) {
      ek = { tur: 'diff', baslik: rapor.oneri.dosya, icerik: `${rapor.oneri.eski.split('\n').map((x) => `-${x}`).join('\n')}\n${rapor.oneri.yeni.split('\n').map((x) => `+${x}`).join('\n')}` };
    } else if (rapor.diff) {
      ek = { tur: 'diff', baslik: `${rapor.dosyalar.join(', ')} · bozan değişiklik`, icerik: rapor.diff };
    }
    this.soyle(s.join('\n'), ek);
  }

  kapat(acik, { duzelten, yontem, cozum }) {
    const ms = Date.now() - acik.acildi;
    veri.guncelle((d) => {
      const h = d.hatalar.find((x) => x.id === acik.kayitId);
      if (h) Object.assign(h, { kapandi: new Date().toISOString(), duzelten, yontem, cozum, ilgilenen: h.ilgilenen || duzelten });
    });
    this.aciklar = this.aciklar.filter((a) => a !== acik);
    return { ms };
  }

  // Komutun hangi hatayı kastettiğini bul: "ben 2" → #2; numara yoksa tek açık hata / kişinin üstlendiği / sahipsiz tek hata
  hedefSec(kisi, no, sahiplenme) {
    if (!this.aciklar.length) return { yok: true };
    if (no) {
      const a = this.aciklar.find((x) => x.no === no);
      return a ? { acik: a } : { mesaj: `#${no} numaralı açık bir hata yok. Açık olanlar: ${this.aciklar.map((x) => this.hataEtiketi(x)).join(' · ')}` };
    }
    if (this.aciklar.length === 1) return { acik: this.aciklar[0] };
    const benim = this.aciklar.filter((a) => a.ilgilenen === kisi);
    if (!sahiplenme && benim.length === 1) return { acik: benim[0] };
    const sahipsiz = this.aciklar.filter((a) => !a.ilgilenen);
    if (sahiplenme && sahipsiz.length === 1) return { acik: sahipsiz[0] };
    return { mesaj: `@${kisi} birden fazla açık hata var, numarasını yaz (örn. \`ben 2\`):\n${this.aciklar.map((a) => `• ${this.hataEtiketi(a)}`).join('\n')}` };
  }

  /* ---------- komutlar ---------- */
  async mesaj(kisi, metin) {
    const m = kucuk(metin).trim();
    const sayi = (m.match(/#?(\d+)\s*$/) || [])[1];
    const no = sayi ? Number(sayi) : null;
    const govde = m.replace(/\s*#?\d+\s*$/, '');
    try {
      if (/^(yardım|yardim|komutlar|\/help)$/.test(m)) return this.yardim();
      if (/^ben( bakıyorum| bakarım| ilgileniyorum)?$/.test(govde)) return this.sahiplen(kisi, no);
      if (/^(düzelt|duzelt)$/.test(govde)) return this.eylem(kisi, 'oneri', no);
      if (/^geri ?al$/.test(govde)) return this.eylem(kisi, 'geri_al', no);
      if (/^durum$/.test(m)) return this.durum();
      if (/^son( commitler)?$/.test(m)) return this.son();
      if (/^(en son )?nerede kald[ıi]m\??$/.test(m)) return this.neredeKaldim(kisi);
      if (/^(dosyalarım|dosyalarim|atama|atamalar)$/.test(m)) return this.dosyalarim(kisi, m.startsWith('atama'));
      if (/^görevler$|^gorevler$/.test(m)) return this.gorevler();
      if (/^bitti$|^bitirdim$/.test(m)) return this.bitti(kisi);
      if (/^rapor$/.test(m)) return this.rapor();
      if (/^ortamlar$/.test(m)) return this.ortamListesi();
      if (/^(issue'?larım|issuelarim|issue'?larim|bana atananlar)$/.test(m)) return this.issueListesi(kisi);
      if (/^(issue'?lar|issuelar|açık issue'?lar)$/.test(m)) return this.issueListesi(null);
      if (/^(neden )?bende (çalışmıyor|calismiyor|çalışmıyo|çalışmadı)\??$/.test(m)) return this.ortamFarki(kisi, null);
      const o = metin.match(/^\s*ortam(?:\s+@?(\S+))?\s*$/i);
      if (o) return this.ortamFarki(kisi, o[1] || null);
      const g = metin.match(/^\s*(?:yapıyorum|yapiyorum|ben şunu yapacağım|yapacağım|yapacagim|alıyorum)\s*:\s*(.+)$/i);
      if (g) return this.gorevAl(kisi, g[1].trim());
    } catch (e) {
      this.soyle(`⚠️ Bir sorun çıktı: ${e.message || e}`);
    }
    return null; // komut değil: normal sohbet, bot karışmaz
  }

  yardim() {
    this.soyle([
      '*BugPing komutları*',
      '`ben` → açık hatayı üstlen (birden fazlaysa `ben 2`)',
      '`düzelt` / `geri al` → hatayı düzelt',
      '`durum` → testler ve açık hatalar',
      '`son` → son 5 commit, kim attı',
      '`nerede kaldım` → en son ne üzerinde çalıştın',
      '`dosyalarım` / `atama` → sana / herkese atanan dosyalar',
      '`yapıyorum: <iş>` → görevi al, çakışma varsa uyarırım',
      '`görevler` · `bitti` → görev listesi / görevi kapat',
      '`rapor` → proje raporu',
      '`bende çalışmıyor` / `ortam <kişi>` → ortamını çalışan biriyle karşılaştır',
      '`ortamlar` → kimin ortam bilgisi var',
      '`issue\'larım` / `issue\'lar` → sana atanan / tüm açık GitHub issue\'ları',
    ].join('\n'));
  }

  /* ---------- GitHub issue'ları ---------- */
  issueAcildi(i, kim, yenidenAcildi) {
    const s = [`📋 *${yenidenAcildi ? 'Issue yeniden açıldı' : 'Yeni issue'} #${i.no}:* "${i.baslik}"${kim && kim !== '?' ? ` · açan @${kim}` : ''}`];
    if (i.etiketler.length) s.push(`🏷️ ${i.etiketler.map((e) => `\`${e}\``).join(' ')}`);
    if (i.atananlar.length) s.push(`👤 ${i.atananlar.map((a) => `@${yonelme(a)}`).join(', ')} atandı. Haberin olsun!`);
    else s.push('👤 Henüz kimseye atanmadı.');
    if (i.etiketler.some((e) => /bug|hata|acil|urgent|critical/i.test(e))) s.push('⚠️ Acil/bug etiketli, öncelik verin.');
    if (i.url) s.push(i.url);
    this.soyle(s.join('\n'));
  }

  issueAtandi(i, atanan, kim) {
    const v = veri.oku();
    const acikGorev = v.gorevler.filter((g) => g.kisi === atanan && !g.bitis);
    const s = [`👤 Issue #${i.no} "${i.baslik}" @${yonelme(atanan)} atandı${kim && kim !== '?' ? ` (atayan @${kim})` : ''}.`];
    if (acikGorev.length) s.push(`📌 @${iyelik(atanan)} şu an açık görevi var: "${acikGorev[acikGorev.length - 1].baslik}". Önceliği konuşun.`);
    s.push(`@${atanan} üstlenmek için \`yapıyorum: issue #${i.no}\` yazabilirsin.`);
    this.soyle(s.join('\n'));
  }

  issueKapandi(i, kim) {
    this.soyle(`✅ *Issue #${i.no} kapandı:* "${i.baslik}"${kim && kim !== '?' ? ` · kapatan @${kim}` : ''}${i.atananlar.length ? `. Emeği geçen: ${i.atananlar.map((a) => `@${a}`).join(', ')}` : ''}`);
  }

  issueListesi(kisi) {
    const liste = this.github ? this.github.acikOlanlar(kisi) : [];
    const satir = (i) => `• #${i.no} "${i.baslik}"${i.atananlar.length ? ` · ${i.atananlar.map((a) => `@${a}`).join(', ')}` : ' · atanmamış'}${i.etiketler.length ? ` · ${i.etiketler.map((e) => `\`${e}\``).join(' ')}` : ''}`;
    // Açık test hataları da listeye girer: kişi bozduysa, ilgileniyorsa ya da kırılan dosya onunsa
    const hatalar = this.aciklar.filter((a) => !kisi || a.ilgilenen === kisi || a.sahip === kisi || (a.rapor.suclu && a.rapor.suclu.yazar === kisi));
    const rol = (a) => {
      if (!kisi) return '';
      if (a.ilgilenen === kisi) return ' · sen ilgileniyorsun';
      if (a.rapor.suclu && a.rapor.suclu.yazar === kisi) return ' · senin commit\'in bozdu';
      return ' · senin dosyan';
    };
    const s = [];
    s.push(`*${kisi ? `@${iyelik(kisi)} issue'ları` : 'Açık issue\'lar'}*`);
    s.push(liste.length ? liste.map(satir).join('\n') : (kisi ? '_Sana atanmış açık issue yok_ 🎉' : '_Açık issue yok_ 🎉'));
    if (hatalar.length) {
      s.push('', `*🔴 Açık test hataları${kisi ? ' (seni ilgilendiren)' : ''}*`);
      s.push(hatalar.map((a) => `• Hata ${this.hataEtiketi(a)}${rol(a)}`).join('\n'));
      s.push(this.aciklar.length > 1 ? 'Üstlenmek için `ben <no>` yaz.' : 'Üstlenmek için `ben` yaz.');
    }
    return this.soyle(s.join('\n'));
  }

  /* ---------- "bende çalışıyor, sende çalışmıyor" ---------- */
  ortamGeldi(iz) {
    veri.ortamYaz(iz);
    const { ozet } = require('./ortamfark');
    const s = [`🖥️ @${iz.kisi} ortam bilgisini paylaştı: ${ozet(iz)}`];
    const calisan = veri.ortamlar().find((x) => x.kisi !== iz.kisi && x.test.ok);
    if (!iz.test.ok) {
      if (iz.test.hata) s.push(`_${require('./ortamfark').kisaYol(iz.test.hata).slice(0, 140)}_`);
      if (calisan) s.push(`@${iz.kisi} \`bende çalışmıyor\` yaz, @${calisan.kisi} ile farkını bulayım.`);
    }
    this.soyle(s.join('\n'));
  }

  ortamListesi() {
    const { ozet } = require('./ortamfark');
    const liste = veri.ortamlar();
    if (!liste.length) return this.soyle('Henüz kimse ortam bilgisi paylaşmadı. Her üye kendi bilgisayarında bir kez:\n`node ortam.js --kisi <adın> --proje <klasör> --test "<test komutu>"`');
    return this.soyle(`*Ekip ortamları*\n${liste.map((x) => `• @${x.kisi}: ${ozet(x)}`).join('\n')}`);
  }

  ortamFarki(kisi, hedefAd) {
    const { karsilastir, ozet } = require('./ortamfark');
    const liste = veri.ortamlar();
    const ben = liste.find((x) => x.kisi === kisi);
    if (!ben) return this.soyle(`@${kisi} önce kendi bilgisayarında şunu çalıştır, ortamını görebileyim:\n\`node ortam.js --kisi ${kisi} --proje <proje klasörü> --test "<test komutu>"\``);
    let o;
    if (hedefAd) {
      o = liste.find((x) => kucuk(x.kisi) === kucuk(hedefAd.replace(/^@/, '')));
      if (!o) return this.soyle(`@${hedefAd.replace(/^@/, '')} henüz ortam bilgisi paylaşmamış.`);
    } else {
      o = liste.filter((x) => x.kisi !== kisi && x.test.ok).sort((a, b) => b.zaman.localeCompare(a.zaman))[0];
      if (!o) return this.soyle('Karşılaştıracak, testleri geçen bir ekip arkadaşı ortamı yok. `ortamlar` yazıp kimlerin paylaştığına bak.');
    }
    // Sorun yaşayan taraf "a": testi kırık olan; ikisi de aynıysa komutu yazan
    const [a, b] = !ben.test.ok || o.test.ok ? [ben, o] : [o, ben];
    const { farklar, ayni } = karsilastir(a, b);
    const s = [`🖥️ *Ortam farkı:* @${a.kisi} (${a.test.ok ? '✅' : '❌'} testler) ↔ @${b.kisi} (${b.test.ok ? '✅' : '❌'} testler)`];
    if (!a.test.ok && a.test.hata) s.push(`${bulunma(a.kisi)}ki hata: _${require('./ortamfark').kisaYol(a.test.hata).slice(0, 140)}_`);
    s.push('');
    const ilk = farklar[0];
    if (!ilk) s.push('Önemli bir ortam farkı bulamadım. Sorun büyük ihtimalle kodda ya da veride.');
    else {
      s.push(`💡 *Muhtemel sebep:* ${ilk.metin}`);
      if (ilk.cozum) s.push(`🔧 ${ilk.cozum}`);
    }
    const digerleri = farklar.slice(1, 5);
    if (digerleri.length) { s.push(''); s.push('Diğer farklar:'); digerleri.forEach((f) => s.push(`${f.puan >= 8 ? '⚠️' : 'ℹ️'} ${f.metin}`)); }
    if (ayni.length) s.push(`✓ Aynı olanlar: ${ayni.join(', ')}`);
    return this.soyle(s.join('\n'));
  }

  sahiplen(kisi, no) {
    const h = this.hedefSec(kisi, no, true);
    if (h.yok) return this.soyle(`@${kisi} şu an açık bir hata yok 🎉`);
    if (h.mesaj) return this.soyle(h.mesaj);
    const a = h.acik;
    if (a.ilgilenen && a.ilgilenen !== kisi) {
      return this.soyle(`@${kisi} Hata #${a.no} ile zaten @${a.ilgilenen} ilgileniyor. Yardım etmek istersen ona yaz.`);
    }
    a.ilgilenen = kisi;
    veri.guncelle((d) => { const k = d.hatalar.find((x) => x.id === a.kayitId); if (k) k.ilgilenen = kisi; });
    return this.soyle(`🔧 @${kisi} Hata #${a.no} ile ilgileniyor. Diğerleri boşuna uğraşmasın 🙏`);
  }

  async eylem(kisi, tur, no) {
    const h = this.hedefSec(kisi, no, false);
    if (h.yok) return this.soyle(`@${kisi} düzeltilecek açık bir hata yok.`);
    if (h.mesaj) return this.soyle(h.mesaj);
    const a = h.acik;
    if (tur === 'oneri' && !a.rapor.oneri) {
      return this.soyle(claudeVar()
        ? 'Bu hata için güvenli bir düzeltme önerisi çıkmadı. `geri al` yazabilirsin.'
        : 'Claude bağlı olmadığı için düzeltme önerisi yok. `geri al` ile bozan commit\'i geri alabilirsin.');
    }
    this.soyle(tur === 'oneri' ? `⏳ Hata #${a.no}: düzeltme uygulanıyor, testler koşuyor…` : `⏳ Hata #${a.no}: commit geri alınıyor, testler koşuyor…`);
    const r = await eylemUygula(this.repo, this.testKomutu, a.rapor, tur);
    if (!r.ok) return this.soyle(`⚠️ ${r.mesaj}`);
    const rap = a.rapor;
    const cozum = tur === 'oneri' ? `${rap.oneri.dosya}: ${rap.oneri.yeni.trim().slice(0, 120)}` : `\`${rap.suclu.kisa}\` geri alındı`;
    const k = this.kapat(a, { duzelten: kisi, yontem: tur === 'oneri' ? 'öneri' : 'geri alma', cozum });
    const durum = r.hepsiYesil
      ? `✅ *Testler yeşil* (${this.sayiMetni(r.sayi)})`
      : `✅ *Hata #${a.no} kapandı* (${this.sayiMetni(r.sayi)})${this.aciklar.length ? `\n📋 Hâlâ açık: ${this.aciklar.map((x) => this.hataEtiketi(x)).join(' · ')}` : ''}`;
    return this.soyle(`${durum}\n⏱ Hata *${veri.sure(k.ms)}* sürdü, @${kisi} düzeltti.\n_${r.not}_`);
  }

  async durum() {
    const bilinen = this.aciklar.flatMap((a) => a.rapor.testDosyalari || []);
    const rapor = await analizEt(this.repo, this.testKomutu, () => {}, { bilinenDosyalar: bilinen });
    if (rapor.durum === 'mesgul') return this.soyle('Şu an bir analiz sürüyor, birazdan tekrar dene.');
    if (rapor.durum === 'temiz') return this.soyle(`🟢 Testler yeşil (${this.sayiMetni(rapor.sayi)}). Son commit: \`${rapor.head.kisa}\` "${rapor.head.mesaj}" · ${rapor.head.yazar}`);
    const s = [`🔴 Testler kırık (${this.sayiMetni(rapor.sayi)}).`];
    if (this.aciklar.length) s.push(...this.aciklar.map((a) => `• ${this.hataEtiketi(a)}${a.ilgilenen ? '' : ' · henüz kimse üstlenmedi'}`));
    if (rapor.durum === 'kirik') s.push('• Takip edilmeyen yeni bir kırılma da var, bir sonraki commit\'te analiz ederim.');
    return this.soyle(s.join('\n'));
  }

  async son() {
    const out = await git(this.repo, ['log', '-5', '--format=%h%x1f%an%x1f%ar%x1f%s']);
    const satir = (out || '').split('\n').filter(Boolean).map((l) => {
      const [h, a, ne, s] = l.split('\x1f');
      return `\`${h}\` ${a} · ${this.zamanTr(ne)} · ${s}`;
    });
    this.soyle(`*Son 5 commit*\n${satir.join('\n')}`);
  }

  zamanTr(ne) {
    return ne.replace(/seconds? ago/, 'sn önce').replace(/minutes? ago/, 'dk önce').replace(/hours? ago/, 'saat önce')
      .replace(/days? ago/, 'gün önce').replace(/weeks? ago/, 'hafta önce');
  }

  dosyalarim(kisi, herkes) {
    const atama = veri.atamaOku();
    if (!Object.keys(atama).length) return this.soyle('Bu projede dosya ataması yapılmamış.');
    const satir = (k) => `• @${k} · ${atama[k].alan}: ${(atama[k].dosyalar || []).map((d) => `\`${path.basename(d)}\``).join(', ')}`;
    if (herkes || !atama[kisi]) return this.soyle(`*Görev dağılımı*\n${Object.keys(atama).map(satir).join('\n')}`);
    const acikta = this.aciklar.filter((a) => (a.rapor.dosyalar || []).some((d) => atama[kisi].dosyalar.includes(d)));
    return this.soyle(`${satir(kisi)}${acikta.length ? `\n⚠️ Dosyalarında açık hata: ${acikta.map((a) => this.hataEtiketi(a)).join(' · ')}` : '\n🟢 Dosyalarında açık hata yok.'}`);
  }

  async neredeKaldim(kisi) {
    const out = await git(this.repo, ['log', `--author=${kisi}`, '-3', '--format=%h%x1f%ar%x1f%s', '--name-only']);
    const v = veri.oku();
    const acik = v.gorevler.filter((g) => g.kisi === kisi && !g.bitis);
    const s = [`📍 @${kisi}, kaldığın yer:`];
    const commitler = [];
    (out || '').split('\n').forEach((l) => {
      if (l.includes('\x1f')) { const [h, ne, mesaj] = l.split('\x1f'); commitler.push({ h, ne, mesaj, dosyalar: [] }); }
      else if (l.trim() && commitler.length) commitler[commitler.length - 1].dosyalar.push(l.trim());
    });
    if (commitler.length) {
      const c = commitler[0];
      s.push(`• Son commit'in ${this.zamanTr(c.ne)}: \`${c.h}\` "${c.mesaj}"`);
      const dosyalar = [...new Set(commitler.flatMap((x) => x.dosyalar))].slice(0, 5);
      if (dosyalar.length) s.push(`• Son çalıştığın dosyalar: ${dosyalar.map((d) => `\`${d}\``).join(', ')}`);
    } else s.push('• Henüz commit\'in yok.');
    if (acik.length) acik.forEach((g) => s.push(`• Açık görevin: "${g.baslik}" (${veri.sure(Date.now() - Date.parse(g.basla))} önce aldın)`));
    else s.push('• Açık görevin yok, `yapıyorum: <iş>` ile alabilirsin.');
    this.aciklar.filter((a) => a.rapor.suclu && a.rapor.suclu.yazar === kisi).forEach((a) => {
      s.push(`• ⚠️ Commit'in testleri kırdı: Hata #${a.no} (\`${a.rapor.suclu.kisa}\`)${a.ilgilenen ? ` · @${a.ilgilenen} ilgileniyor` : ''}`);
    });
    this.aciklar.filter((a) => a.ilgilenen === kisi).forEach((a) => s.push(`• 🔧 Üstlendiğin açık hata: Hata #${a.no}`));
    this.soyle(s.join('\n'));
  }

  async gorevAl(kisi, baslik) {
    const v = veri.oku();
    const uyarilar = [];
    // 1) başkasının açık göreviyle çakışma
    v.gorevler.filter((g) => !g.bitis && g.kisi !== kisi).forEach((g) => {
      const ortak = kelimeler(baslik).map(kok).filter((w) => kelimeler(g.baslik).map(kok).includes(w));
      if (ortak.length) uyarilar.push(`⚠️ @${g.kisi} da benzer bir iş üzerinde: "${g.baslik}"`);
    });
    // 2) son 24 saatte başkasının dokunduğu dosyalarla çakışma
    const out = await git(this.repo, ['log', '--since=24 hours ago', '--format=@@%an', '--name-only']);
    const dosyaKisi = {};
    let yazar = null;
    (out || '').split('\n').forEach((l) => {
      if (l.startsWith('@@')) yazar = l.slice(2);
      else if (l.trim() && yazar && yazar !== kisi) (dosyaKisi[l.trim()] = dosyaKisi[l.trim()] || new Set()).add(yazar);
    });
    const koklar = kelimeler(baslik).map(kok);
    const benzer = (dosya) => {
      const ad = kucuk(dosya.split('/').pop().replace(/\.[^.]+$/, '').replace(/\.test$|^test_/, ''));
      return koklar.some((k) => ad.startsWith(k.slice(0, 3)) && k.startsWith(ad.slice(0, 3)));
    };
    Object.entries(dosyaKisi).forEach(([dosya, kisiler]) => {
      if (benzer(dosya)) uyarilar.push(`⚠️ \`${dosya}\` dosyasında son 24 saatte ${[...kisiler].map((x) => `@${x}`).join(', ')} çalıştı. Merge çakışması olmasın, konuşun.`);
    });
    // 3) başkasına atanmış dosya
    Object.entries(veri.atamaOku()).filter(([k]) => k !== kisi).forEach(([k, a]) => {
      const d = (a.dosyalar || []).find(benzer);
      if (d) uyarilar.push(`👤 \`${d}\` @${yonelme(k)} atanmış (${a.alan}), ona da haber ver.`);
    });
    const gorev = { id: veri.yeniId('g'), kisi, baslik, basla: new Date().toISOString(), bitis: null };
    veri.guncelle((d) => { d.gorevler.push(gorev); });
    this.soyle([`📌 @${kisi} şu işi aldı: *${baslik}*`, ...[...new Set(uyarilar)]].join('\n'));
  }

  gorevler() {
    const acik = veri.oku().gorevler.filter((g) => !g.bitis);
    if (!acik.length) return this.soyle('Açık görev yok. `yapıyorum: <iş>` ile görev alabilirsiniz.');
    return this.soyle(`*Kim ne yapıyor?*\n${acik.map((g) => `• @${g.kisi}: ${g.baslik} (${veri.sure(Date.now() - Date.parse(g.basla))})`).join('\n')}`);
  }

  bitti(kisi) {
    let kapanan = null;
    veri.guncelle((d) => {
      const acik = d.gorevler.filter((g) => g.kisi === kisi && !g.bitis);
      kapanan = acik[acik.length - 1] || null;
      if (kapanan) kapanan.bitis = new Date().toISOString();
    });
    if (!kapanan) return this.soyle(`@${kisi} açık görevin yok.`);
    return this.soyle(`🏁 @${kisi} "${kapanan.baslik}" görevini bitirdi (${veri.sure(Date.parse(kapanan.bitis) - Date.parse(kapanan.basla))}).`);
  }

  async rapor() {
    const { raporVerisi } = require('./rapor');
    const r = await raporVerisi(this.repo);
    this.soyle([
      '📊 *Proje raporu hazır*',
      `${r.ozet.commit} commit · ${r.ozet.kisi} kişi · ${r.ozet.gorevBiten} görev tamamlandı`,
      `Hata: ${r.ozet.hata} · ortalama düzelme süresi *${r.ozet.ortDuzelme}*`,
      `En riskli dosya: \`${r.riskli[0] ? r.riskli[0].dosya : '-'}\``,
      'Detaylı rapor: /rapor',
    ].join('\n'));
  }
}

module.exports = { Bot, BOT };
