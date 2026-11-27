// Demo: GitHub'ın issue olaylarında webhook ile gönderdiği isteğin aynısını yerel BugPing sunucusuna yollar.
// (Gerçek kullanımda bu isteği GitHub kendisi gönderir: repo Settings → Webhooks → /api/github, olay: Issues.)
// Kullanım:
//   node demo/issue.js ac "<başlık>" <açan> [atanan] [etiket,etiket]
//   node demo/issue.js ata <no> <atanan> <atayan>
//   node demo/issue.js kapat <no> <kapatan>
// Hazır sahne:  node demo/issue.js sahne   → Dilara mobil login hatası için issue açar, Nuri'ye atar
const fs = require('fs');
const path = require('path');

const SUNUCU = process.env.SUNUCU || 'http://localhost:4400';
const DURUM = path.join(__dirname, '..', 'data', 'demo-issuelar.json');

const oku = () => { try { return JSON.parse(fs.readFileSync(DURUM, 'utf8')); } catch (e) { return { sira: 11, issuelar: {} }; } };
const yaz = (d) => { fs.mkdirSync(path.dirname(DURUM), { recursive: true }); fs.writeFileSync(DURUM, JSON.stringify(d, null, 2), 'utf8'); };
const kullanici = (login) => ({ login });

async function gonder(action, issue, sender, assignee) {
  const govde = { action, issue, sender: kullanici(sender), ...(assignee ? { assignee: kullanici(assignee) } : {}), repository: { full_name: 'Aykuutt/bugping' } };
  const r = await fetch(`${SUNUCU}/api/github`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-GitHub-Event': 'issues' }, body: JSON.stringify(govde) });
  console.log(`${action} #${issue.number} → ${r.status} ${(await r.json()).mesaj}`);
}

function issueNesnesi(d) {
  return {
    // Demo issue'ları GitHub'da gerçekten yok, o yüzden link gönderilmez (gerçek webhook'ta GitHub kendi linkini yollar)
    number: d.no, title: d.baslik, state: d.durum, html_url: null,
    user: kullanici(d.acan), assignees: d.atananlar.map(kullanici), labels: d.etiketler.map((name) => ({ name })),
  };
}

(async () => {
  const [islem, ...a] = process.argv.slice(2);
  const d = oku();
  if (islem === 'ac' || islem === 'sahne') {
    const [baslik, acan, atanan, etiket] = islem === 'sahne'
      ? ['Login sayfası mobilde taşıyor', 'Dilara', null, 'bug,acil']
      : a;
    d.sira += 1;
    const yeni = { no: d.sira, baslik, acan, atananlar: atanan ? [atanan] : [], etiketler: etiket ? etiket.split(',') : [], durum: 'open' };
    d.issuelar[yeni.no] = yeni;
    yaz(d);
    await gonder('opened', issueNesnesi(yeni), acan);
    if (islem === 'sahne') {
      await new Promise((r) => setTimeout(r, 2500));
      yeni.atananlar = ['Nuri'];
      yaz(d);
      await gonder('assigned', issueNesnesi(yeni), 'Aykut', 'Nuri');
    }
  } else if (islem === 'ata') {
    const [no, atanan, atayan] = a;
    const i = d.issuelar[no];
    if (!i) return console.error(`#${no} bulunamadı`);
    if (!i.atananlar.includes(atanan)) i.atananlar.push(atanan);
    yaz(d);
    await gonder('assigned', issueNesnesi(i), atayan || 'Aykut', atanan);
  } else if (islem === 'kapat') {
    const [no, kapatan] = a;
    const i = d.issuelar[no];
    if (!i) return console.error(`#${no} bulunamadı`);
    i.durum = 'closed';
    yaz(d);
    await gonder('closed', issueNesnesi(i), kapatan || 'Aykut');
  } else {
    console.log('Kullanım: node demo/issue.js sahne | ac "<başlık>" <açan> [atanan] [etiket,..] | ata <no> <atanan> <atayan> | kapat <no> <kapatan>');
  }
})();
