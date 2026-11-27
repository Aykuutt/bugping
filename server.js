// BugPing sunucusu: projeyi izler, ekip grubunu (demo için WhatsApp benzeri ekran) canlı tutar, raporu sunar.
// Kullanım:  node server.js [proje-klasörü] [test-komutu]
//   örn.     node server.js ../suru-takip "node --test"
// Claude açıklaması için: $env:ANTHROPIC_API_KEY ayarlı olmalı (yoksa suçlu commit + geri al çalışır).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { Bot, BOT } = require('./bot');
const { raporVerisi } = require('./rapor');
const { git, claudeVar } = require('./analiz');

const PORT = Number(process.env.PORT) || 4400;
const REPO = path.resolve(process.argv[2] || process.env.REPO || path.join(__dirname, '..', 'suru-takip'));
const TEST_CMD = process.argv[3] || process.env.TEST_CMD || 'node --test';
const PUB = path.join(__dirname, 'public');

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };

/* ---------- grup sohbeti (sadece bellekte, diske yazılmaz) ---------- */
const mesajlar = [];
const dinleyiciler = new Set();
let sira = 0;

function yayinla(m) {
  const kayit = { id: ++sira, zaman: Date.now(), ...m };
  mesajlar.push(kayit);
  if (mesajlar.length > 300) mesajlar.shift();
  const veri = `data: ${JSON.stringify(kayit)}\n\n`;
  dinleyiciler.forEach((res) => res.write(veri));
  return kayit;
}

const bot = new Bot({ repo: REPO, testKomutu: TEST_CMD, gonder: yayinla });

// GitHub issue'ları: webhook (/api/github) her zaman açık; GITHUB_REPO=sahip/repo verilirse public repo dakikada bir izlenir
const { GitHubKopru } = require('./github');
const github = new GitHubKopru({ bot });
bot.github = github;
if (process.env.GITHUB_REPO) github.izle(process.env.GITHUB_REPO);

function json(res, data, kod = 200) {
  res.writeHead(kod, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

async function govde(req) {
  let s = '';
  for await (const p of req) s += p;
  try { return JSON.parse(s || '{}'); } catch (e) { return {}; }
}

async function ekip() {
  const out = await git(REPO, ['log', '--format=%an']);
  return [...new Set((out || '').split('\n').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'tr'));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname === '/api/olaylar') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      mesajlar.forEach((m) => res.write(`data: ${JSON.stringify(m)}\n\n`));
      dinleyiciler.add(res);
      const nabiz = setInterval(() => res.write(': nabız\n\n'), 20000);
      req.on('close', () => { dinleyiciler.delete(res); clearInterval(nabiz); });
      return undefined;
    }
    if (url.pathname === '/api/mesaj' && req.method === 'POST') {
      const { kisi, metin } = await govde(req);
      if (!kisi || !metin || !String(metin).trim()) return json(res, { ok: false }, 400);
      yayinla({ kimden: String(kisi).slice(0, 40), metin: String(metin).slice(0, 1000) });
      json(res, { ok: true });
      bot.mesaj(String(kisi), String(metin));
      return undefined;
    }
    if (url.pathname === '/api/github' && req.method === 'POST') {
      let ham = '';
      for await (const p of req) ham += p;
      const r = github.webhook({ olay: req.headers['x-github-event'], govde: ham, imza: req.headers['x-hub-signature-256'] });
      return json(res, { mesaj: r.mesaj }, r.kod);
    }
    if (url.pathname === '/api/ortam' && req.method === 'POST') {
      const iz = await govde(req);
      if (!iz || !iz.kisi || !iz.test || !iz.python || !iz.git || !iz.sistem) return json(res, { ok: false, mesaj: 'Eksik ortam bilgisi' }, 400);
      iz.kisi = require('./veri').guvenliAd(iz.kisi);
      bot.ortamGeldi(iz);
      return json(res, { ok: true });
    }
    if (url.pathname === '/api/durum') {
      return json(res, { repo: path.basename(REPO), ekip: await ekip(), claude: claudeVar(), bot: BOT, test: TEST_CMD });
    }
    if (url.pathname === '/api/rapor') return json(res, await raporVerisi(REPO));

    const istek = url.pathname === '/' ? '/index.html' : url.pathname === '/rapor' ? '/rapor.html' : decodeURIComponent(url.pathname);
    const dosya = path.normalize(path.join(PUB, istek));
    if (!dosya.startsWith(PUB)) { res.writeHead(403); return res.end('Yasak'); }
    return fs.readFile(dosya, (err, data) => {
      if (err) { res.writeHead(404); return res.end('Bulunamadı'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      return res.end(data);
    });
  } catch (e) {
    res.writeHead(500);
    return res.end(String(e));
  }
});

server.listen(PORT, '127.0.0.1', async () => {
  await bot.baslat();
  yayinla({ kimden: BOT, metin: `👋 *BugPing* gruba katıldı. \`${path.basename(REPO)}\` projesini izliyorum.\nHer commit'te testleri koşarım, kırılırsa kim, neden ve nasıl düzelir tek mesajla yazarım.\nKomutlar için \`yardım\` yazın.` });
  console.log(`BugPing hazır: http://localhost:${PORT}   (rapor: http://localhost:${PORT}/rapor)`);
  console.log(`İzlenen proje: ${REPO}`);
  console.log(`Test komutu: ${TEST_CMD}`);
  console.log(claudeVar() ? 'Claude bağlı: açıklama ve düzeltme önerisi açık' : 'Claude yok (ANTHROPIC_API_KEY ile açılır): suçlu commit + geri al çalışır');
  // Test komutu bu bilgisayarda çalışıyor mu? (ör. pytest yanlış Python'a kurulmuş olabilir)
  const { exec } = require('child_process');
  exec(TEST_CMD, { cwd: REPO, timeout: 120000, windowsHide: true, maxBuffer: 2e7 }, (err, so, se) => {
    const out = `${so || ''}\n${se || ''}`;
    if (/No module named|not recognized|not found|bulunamad|ModuleNotFoundError: No module named 'pytest'/i.test(out) && !/passed|failed|ℹ tests/.test(out)) {
      const satir = out.split(/\r?\n/).find((s) => /No module|not recognized|not found/i.test(s)) || out.trim().split(/\r?\n/).pop();
      console.error(`UYARI: test komutu çalışmıyor: ${satir}`);
      yayinla({ kimden: BOT, metin: `⚠️ Test komutu bu bilgisayarda çalışmıyor: \`${TEST_CMD}\`\n_${satir.trim().slice(0, 160)}_\nPython kullanıyorsanız pytest'in kurulu olduğu Python'un tam yolunu verin.` });
    } else {
      console.log('Test komutu çalışıyor.');
    }
  });
});
