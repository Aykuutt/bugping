# BugPing · Goat of Data

> **Bug'ı sen arama, cevap grubuna gelsin. Sen koduna dön.**

Kod bozulduğunda ekibin grubuna **tek mesaj**: kim bozdu, neden bozuldu, nasıl düzelir.

## Neden? Yazılımcının zamanı kod dışı işlere gidiyor

Bir yazılımcının günü sadece kod yazmakla geçmiyor: hatayı aramak, log okumak, "kim bozdu, kim bakıyor?" diye sormak, "nerede kalmıştım?" diye hatırlamaya çalışmak, "bende neden çalışmıyor?" diye ortam farkı aramak, kime hangi işin atandığını takip etmek… Bunlar her gün saatler götürüyor ve her biri odağı bölüyor; bölünmeden sonra işe tam dönmek ise dakikalar sürüyor. BugPing bu **kod dışı işleri yazılımcının yerine yapar**, yazılımcıya kalan iş kod yazmak olur: daha kolay, daha verimli.

| Her gün yapılan kod dışı iş | BugPing ile |
|---|---|
| Hatayı aramak, log okumak | Bot suçlu commit'i kendisi bulur, testle kanıtlar |
| "Kim bozdu, kim bakıyor?" | Gruba kendisi yazar, `ben` ile sahiplenilir |
| "Nerede kalmıştım?" | `nerede kaldım` |
| "Bende neden çalışmıyor?" | `bende çalışmıyor` |
| Kime ne atandı, hangi issue açık | GitHub issue bildirimi + `issue'larım` |
| Proje sonunda kim ne yaptı | Otomatik proje raporu |

- Her commit'te testleri otomatik koşar. Kırılırsa geçmiş commit'leri tek tek dener (sadece kırılan test dosyasını, ayrı bir çalışma ağacında) ve **testleri bozan commit'i** bulur.
- Gruba tek mesaj atar: kırılan testler, suçlu commit, yazarı (etiketli), hatanın göründüğü yer ile asıl değişikliğin yeri, **dosyanın kime atandığı**, kişinin açık görevi, **hata hafızası** ("bu test 2 gün önce de kırılmıştı, Sude 15 dk'da çözmüştü") ve diff.
- **Aynı anda birden fazla hatayı** ayrı ayrı takip eder (Hata #1, Hata #2). Komutlar numarayla hedeflenir: `ben 2`, `geri al 1`.
- `ANTHROPIC_API_KEY` varsa Claude kök nedeni Türkçe açıklar ve tek satırlık düzeltme önerir (`düzelt` komutu açılır).
- Proje sonu **raporu**: kişi bazında katkı, uzmanlık alanı, çalışma saatleri, kod sahipliği, riskli dosyalar, hata geçmişi, ortalama düzelme süresi.
- Hem `pytest` (Python) hem `node --test` (JavaScript) projeleriyle çalışır.

Demoda WhatsApp grubu bilgisayarda simüle edilir. Analiz, testler, düzeltmeler ve rapor gerçek projede gerçekten çalışır.

> **PAÜ Hackathon 2026 · "Bir yazılımcının hayatını nasıl kolaylaştırabiliriz?"** · Takım: Goat of Data (Nuri, Aykut, Sude, Dilara)

## Ekran görüntüleri

| Hata alarmı | `ben` → `geri al` | `bende çalışmıyor` |
|---|---|---|
| ![Alarm](docs/alarm.png) | ![Ben ve geri al](docs/ben-geri-al.png) | ![Bende çalışmıyor](docs/bende-calismiyor.png) |

![Proje raporu](docs/rapor.png)

## Pazarlama planı

| | |
|---|---|
| **Hedef kitle** | Öğrenci ve hackathon ekipleri, startup'lar, 2–20 kişilik yazılım ekipleri |
| **Değer önerisi** | Bug başına saatler yerine saniyeler; ekibin zaten konuştuğu yerde, commit anında |
| **Fiyat** | Freemium: 5 kişiye kadar ücretsiz. Pro: ekip başı ayda 249 ₺ (WhatsApp/Slack, rapor, Claude ile düzeltme önerisi) |
| **Kanallar** | GitHub Marketplace / Actions, üniversite toplulukları (GDSC, IEEE, ACM), hackathon sponsorluğu, Product Hunt |
| **İlk 6 ay** | PAÜ'de ve diğer üniversitelerde 50 öğrenci ekibiyle pilot, ardından küçük yazılım şirketleri |
| **Büyüme döngüsü** | Her alarm mesajı gruptaki herkese BugPing'i tanıtır; yeni üye geldikçe ekip içinde yayılır |
| **Başarı ölçütü** | Ortalama hata düzelme süresi, aktif ekip sayısı, ücretliye geçen ekip oranı |

## Rakipler ve farkımız

| Rakip | Ne yapıyor | Eksiği | Yazılımcının eforu | BugPing |
|---|---|---|---|---|
| CI bildirimleri (GitHub Actions e-postası) | "Build kırıldı" der | Kim bozdu, neden, nasıl düzelir yok | Log'ları açıp kendisi okur | Suçlu commit, yazarı, asıl dosya ve düzeltme tek mesajda |
| AI asistanlar (Copilot, ChatGPT, Cursor) | Sorarsan açıklar | Ekibi ve geçmişi bilmez; cevabı tahmindir | Hatayı fark eder, log'u kopyalar, yapıştırır, doğru soruyu sorar, cevabı ekibe anlatır | Sen sormadan gelir, sonucu testle kanıtlar, ekibin hepsi aynı anda görür |
| Hata izleme (Sentry vb.) | Canlıdaki hatayı yakalar | İş işten geçtikten sonra; commit ile bağı zayıf | Panoya girip olayı commit'e kendisi bağlar | Commit anında, canlıya çıkmadan yakalar |
| `git bisect` araçları | Suçlu commit'i bulur | Sadece terminalde, sonucu tek kişi görür | Komutları bilip elle çalıştırır | Otomatik, ekibin grubunda, sonucu herkes görür |
| GitHub → WhatsApp bildirim botları | Push/CI olayını iletir | Sadece "kırıldı" bilgisini taşır | Sebebi yine kendisi arar | Analiz + ekip iletişimi (`ben`, `nerede kaldım`, `bende çalışmıyor`) |

**Fark: sıfır efor.** Diğer araçlarda yazılımcı hatayı fark eder, log kopyalar, soru sorar, cevabı ekibe anlatır. BugPing'de kimse sormaz: bot commit anında kendisi gelir, suçlu commit'i **testleri gerçekten çalıştırarak kanıtlar** (yapay zekâ tahmini değil), sonucu **ekibin hepsine aynı anda** yazar ve **ekibin hata hafızasını** hatırlar. Yazılımcının yaptığı tek şey `ben` ya da `geri al` yazmak.

Parçaların her biri ayrı ayrı var; BugPing bunları **ekibin konuştuğu yerde tek akışta** birleştirir.

## Ana demo: QuixBugs ile ekip algoritma kütüphanesi

[QuixBugs](https://github.com/jkoppel/QuixBugs) (MIT CSAIL, 2017, MIT lisansı) program onarımı araştırmalarında kullanılan bir veri seti: her algoritmada **gerçek, tek satırlık bir bug** var. Bundan 12 algoritma seçildi (sonsuz döngüye giren `bitcount`, `sqrt`, `find_first_in_sorted` ve yavaş olan `mergesort` elendi) ve 4 kişiye dağıtıldı:

| Kişi | Alan | Algoritmalar |
|---|---|---|
| Nuri | Sıralama | quicksort, bucketsort, kth |
| Aykut | Arama ve diziler | find_in_sorted, max_sublist_sum, pascal |
| Sude | Matematik | gcd, sieve, get_factors |
| Dilara | Metin ve ifadeler | is_valid_parenthesization, rpn_eval, wrap |

Doğru haller, bug'lı haller ve test verileri `demo/quixbugs/` içinde (lisans: `demo/quixbugs/LICENSE`).

### Çalıştırma

Gerekenler: Node.js ve **pytest kurulu bir Python** (`python -m pip install pytest`). Bilgisayarda birden fazla Python varsa pytest'in kurulu olduğunun tam yolunu verin.

```powershell
node demo/kur-quixbugs.js
```
```powershell
node server.js ../ekip-algoritma "python -m pytest"
```
Tarayıcıda http://localhost:4400 (grup) ve http://localhost:4400/rapor (rapor). Test komutu çalışmıyorsa bot açılışta gruba uyarı yazar.

Claude ile: önce `npm install @anthropic-ai/sdk`, sonra
```powershell
$env:ANTHROPIC_API_KEY = "sk-ant-..."; node server.js ../ekip-algoritma "python -m pytest"
```

### Sahne akışı (7 dk sunum için ~2,5 dk demo)

1. `node demo/kur-quixbugs.js`, sonra sunucuyu başlat, grubu projeksiyona yansıt.
2. İkinci terminalde: `node demo/quix-bug.js` → **Aykut, Sude'nin `gcd` dosyasını "sadeleştirirken" bozar** (QuixBugs'taki gerçek bug), ardından Dilara masum bir commit atar.
3. ~11 sn içinde gruba 🔴 **Hata #1** düşer: suçlu Aykut, dosya Sude'ye atanmış, hata test dosyasında görünüyor ama sorun `algoritmalar/gcd.py` içinde, hafıza "bu test 2 gün önce de kırılmıştı, Sude 15 dk'da çözmüştü" diyor.
4. (İsteğe bağlı) `node demo/quix-bug.js quicksort Nuri` → **Hata #2**. Bot iki hatayı ayrı tutar.
5. Yazanı **Sude** yap → `ben` (iki hata varsa `ben 1`) → `geri al` → ✅ "Hata #1 kapandı".
6. Yazanı **Nuri** yap → `yapıyorum: sıralama performansı`, `nerede kaldım`, `geri al`.
7. `atama` ve `rapor` yaz, rapor sayfasını aç: kişi kartları, uzmanlık alanları, kod sahipliği, riskli dosyalar.

Başka bug'lar: `node demo/quix-bug.js <algoritma> <yazar>` (örn. `rpn_eval Dilara`, `pascal Aykut`, `sieve Sude`).
Demoyu baştan almak için: sunucuyu durdur, `node demo/kur-quixbugs.js` çalıştır, sunucuyu yeniden başlat.

## "Bende çalışıyor, sende çalışmıyor" (ortam farkı)

Her ekip üyesi kendi bilgisayarında **bir kez** çalıştırır:

```powershell
node ortam.js --kisi Dilara --proje ../ekip-algoritma --test "python -m pytest"
```

Toplananlar: işletim sistemi, Node sürümü, `python` yazınca **hangi Python'un açıldığı** ve orada pytest olup olmadığı, bilgisayardaki diğer Python'lar, testlerin o makinede geçip geçmediği, paket sürümleri, git commit'i ve commit edilmemiş değişiklik sayısı, ortam değişkenlerinin **sadece adları** (değerleri asla gönderilmez). Sunucu kapalıysa `--kaydet` ile `data/ortamlar/` altına yazar.

Gruba `bende çalışmıyor` yazınca bot, testleri geçen bir arkadaşın ortamıyla karşılaştırıp **muhtemel sebebi ve çözümü** söyler. `ortam Sude` ile belirli biriyle, `ortamlar` ile hepsini görürsün.

**Demo:** `kur-quixbugs.js` bu bilgisayarda iki gerçek ortam kaydı üretir. Sude'de pytest'li Python 3.11 ile testler geçiyor. Dilara'da ise PATH'te pytest'siz Python 3.14 önde, `python -m pytest` kırılıyor (bu projeyi yaparken bizim de başımıza gelen sorun). Sahnede Dilara olarak `bende çalışmıyor` yaz. Bilgisayarda pytest'siz ikinci bir Python yoksa Dilara'nın kaydı simüle edilir ve `simule: true` olarak işaretlenir.

## GitHub issue bildirimleri

GitHub'da bir issue **açılınca, birine atanınca ya da kapanınca** gruba mesaj düşer ve atanan kişi **etiketlenir** (gerçek WhatsApp'ta @etiket, grup sessizdeyken bile bildirim düşürür). Atanan kişinin açık bir görevi varsa bot "önceliği konuşun" der; `bug` / `acil` etiketli issue'lar ayrıca vurgulanır.

- **Webhook (gerçek kullanım):** repo Settings → Webhooks → `https://<sunucu>/api/github`, olay: *Issues*. `GITHUB_WEBHOOK_SECRET` ayarlıysa imza doğrulanır.
- **İzleme (token gerektirmez):** `GITHUB_REPO=sahip/repo` ile başlatılırsa public repo dakikada bir kontrol edilir.
- GitHub kullanıcı adı → ekipteki ad eşleştirmesi: `data/github-ekip.json` (ör. `{"Aykuutt": "Aykut"}`).
- Gruptan: `issue'larım` (sana atananlar), `issue'lar` (tüm açıklar).

**Demo:** GitHub'ın webhook ile gönderdiği isteğin aynısını yerel sunucuya yollar (gerçek repoya issue açmaz):
```powershell
node demo/issue.js sahne
```
(Dilara "Login sayfası mobilde taşıyor" issue'sunu açar, Aykut onu Nuri'ye atar.) Diğerleri: `node demo/issue.js ac "<başlık>" <açan> [atanan] [etiket]`, `ata <no> <kişi> <atayan>`, `kapat <no> <kişi>`.

## İkinci demo: SürüTakip (Node.js)

```powershell
node demo/kur.js
```
```powershell
node server.js ../suru-takip "node --test"
```
Sahne bug'ı: `node demo/bug.js` (Aykut'un "boşlukları temizle" commit'i ateşli hayvanın alarmını susturur).

## Komutlar (gruba yazılır)

| Komut | Ne yapar |
|---|---|
| `ben` / `ben 2` | Açık hatayı üstlenir ("Sude Hata #1 ile ilgileniyor") |
| `düzelt` | Claude'un önerdiği düzeltmeyi uygular, testleri koşar |
| `geri al` / `geri al 2` | Bozan commit'i geri alır, testleri koşar |
| `durum` | Testler ve açık hatalar |
| `son` | Son 5 commit, kim attı |
| `nerede kaldım` | Son commit'in, dosyaların, açık görevin, kırdığın/üstlendiğin hatalar |
| `dosyalarım` / `atama` | Sana / herkese atanan dosyalar |
| `yapıyorum: <iş>` | Görevi alır; aynı iş, dosya ya da başkasına atanmış dosya varsa uyarır |
| `görevler` / `bitti` | Kim ne yapıyor / görevi kapat |
| `rapor` | Rapor özeti + link |
| `bende çalışmıyor` / `ortam <kişi>` | Ortamını çalışan biriyle karşılaştırır, muhtemel sebebi söyler |
| `ortamlar` | Kimin ortam bilgisi var, özetleri |
| `issue'larım` / `issue'lar` | Sana atanan / tüm açık GitHub issue'ları |
| `yardım` | Komut listesi |

Normal sohbet mesajlarına bot karışmaz ve sohbet diske kaydedilmez.

## Dosyalar

- `analiz.js`: testler (pytest ve node --test), suçlu commit taraması, Claude önerisi, düzeltme/geri alma
- `bot.js`: grup mesajları, komutlar, çoklu hata takibi
- `rapor.js`: rapor verisi (git + bot kayıtları + atama)
- `veri.js`: hatalar, görevler (`data/veri.json`) ve dosya ataması (`data/atama.json`)
- `server.js`: sunucu, canlı mesaj akışı
- `public/index.html`: grup ekranı · `public/rapor.html`: rapor
- `ortam.js`: ortam parmak izi toplayıcı · `ortamfark.js`: iki ortamı karşılaştırma
- `demo/kur-quixbugs.js`, `demo/quix-bug.js`, `demo/quixbugs/`: QuixBugs ekip demosu · `demo/ortam-demo.js`: ortam kayıtları
- `demo/kur.js`, `demo/bug.js`: SürüTakip demosu
