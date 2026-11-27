// GitHub issue'larını ekip grubuna taşır: açılan, atanan, kapanan issue'lar gruba düşer, atanan kişi etiketlenir.
// İki yol:
//  1) Webhook (gerçek kullanım): GitHub → repo Settings → Webhooks → http(s)://<sunucu>/api/github, olay: Issues.
//     GITHUB_WEBHOOK_SECRET ayarlıysa imza (X-Hub-Signature-256) doğrulanır.
//  2) İzleme (token gerektirmez, public repo): GITHUB_REPO=sahip/repo ayarlanırsa API dakikada bir kontrol edilir.
// GitHub kullanıcı adı → ekipteki ad eşleştirmesi: data/github-ekip.json ({"Aykuutt": "Aykut"}), yoksa kullanıcı adı aynen kullanılır.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const EKIP_DOSYA = path.join(__dirname, 'data', 'github-ekip.json');

function ekipEsle(login) {
  if (!login) return '?';
  try {
    const harita = JSON.parse(fs.readFileSync(EKIP_DOSYA, 'utf8'));
    return harita[login] || login;
  } catch (e) { return login; }
}

function imzaGecerli(gizli, govde, imza) {
  if (!gizli) return true; // gizli anahtar yoksa doğrulama yapılmaz (demo)
  if (!imza) return false;
  const beklenen = `sha256=${crypto.createHmac('sha256', gizli).update(govde).digest('hex')}`;
  const a = Buffer.from(beklenen); const b = Buffer.from(imza);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

class GitHubKopru {
  constructor({ bot }) {
    this.bot = bot;
    this.issuelar = new Map(); // no → { no, baslik, url, durum, atananlar[], etiketler[], acan }
  }

  ozet(issue) {
    return {
      no: issue.number,
      baslik: issue.title,
      url: issue.html_url,
      durum: issue.state,
      acan: ekipEsle(issue.user && issue.user.login),
      atananlar: (issue.assignees || (issue.assignee ? [issue.assignee] : [])).map((a) => ekipEsle(a.login)),
      etiketler: (issue.labels || []).map((l) => (typeof l === 'string' ? l : l.name)),
    };
  }

  // GitHub "issues" olayı (webhook ya da izlemeden üretilen)
  olay(action, issue, sender, assignee) {
    if (!issue || issue.pull_request) return; // PR'lar issue gibi gelir, onları atla
    const o = this.ozet(issue);
    this.issuelar.set(o.no, o);
    const kim = ekipEsle(sender && sender.login);
    if (action === 'opened') this.bot.issueAcildi(o, kim);
    else if (action === 'assigned') this.bot.issueAtandi(o, ekipEsle(assignee && assignee.login), kim);
    else if (action === 'closed') this.bot.issueKapandi(o, kim);
    else if (action === 'reopened') this.bot.issueAcildi(o, kim, true);
  }

  // Webhook isteği: { olay: X-GitHub-Event, govde: ham metin, imza: X-Hub-Signature-256 }
  webhook({ olay, govde, imza }) {
    if (!imzaGecerli(process.env.GITHUB_WEBHOOK_SECRET, govde, imza)) return { kod: 401, mesaj: 'İmza geçersiz' };
    if (olay === 'ping') return { kod: 200, mesaj: 'pong' };
    if (olay !== 'issues') return { kod: 202, mesaj: 'Yoksayıldı' };
    let p;
    try { p = JSON.parse(govde); } catch (e) { return { kod: 400, mesaj: 'JSON değil' }; }
    this.olay(p.action, p.issue, p.sender, p.assignee);
    return { kod: 200, mesaj: 'Tamam' };
  }

  // Token'sız izleme (public repo): yeni/kapanan/atanan issue'ları dakikada bir fark eder
  izle(repo, aralikMs = 60000) {
    let etag = null;
    let ilk = true;
    const onceki = new Map();
    const tur = async () => {
      try {
        const r = await fetch(`https://api.github.com/repos/${repo}/issues?state=all&sort=updated&per_page=30`, {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'bugping', ...(etag ? { 'If-None-Match': etag } : {}) },
        });
        if (r.status === 304 || !r.ok) return;
        etag = r.headers.get('etag');
        const liste = (await r.json()).filter((i) => !i.pull_request);
        for (const i of liste) {
          const o = this.ozet(i);
          const eski = onceki.get(o.no);
          onceki.set(o.no, o);
          this.issuelar.set(o.no, o);
          if (ilk) continue; // ilk turda sadece mevcut durumu öğren, gruba yazma
          if (!eski) this.bot.issueAcildi(o, o.acan);
          else {
            if (eski.durum !== o.durum) (o.durum === 'closed' ? this.bot.issueKapandi(o, '?') : this.bot.issueAcildi(o, '?', true));
            o.atananlar.filter((a) => !eski.atananlar.includes(a)).forEach((a) => this.bot.issueAtandi(o, a, null));
          }
        }
        ilk = false;
      } catch (e) { /* ağ hatası: bir sonraki turda tekrar dene */ }
    };
    tur();
    setInterval(tur, aralikMs);
  }

  acikOlanlar(kisi) {
    return [...this.issuelar.values()].filter((i) => i.durum === 'open' && (!kisi || i.atananlar.includes(kisi)));
  }
}

module.exports = { GitHubKopru };
