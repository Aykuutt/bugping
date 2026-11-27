// Botun kalıcı verisi: hatalar ve görevler (data/veri.json).
// Grup sohbetinin kendisi kaydedilmez; sadece bota verilen komutların sonucu tutulur.
const fs = require('fs');
const path = require('path');

const DOSYA = path.join(__dirname, 'data', 'veri.json');

function oku() {
  try {
    const v = JSON.parse(fs.readFileSync(DOSYA, 'utf8'));
    return { hatalar: v.hatalar || [], gorevler: v.gorevler || [] };
  } catch (e) {
    return { hatalar: [], gorevler: [] };
  }
}

function yaz(v) {
  fs.mkdirSync(path.dirname(DOSYA), { recursive: true });
  fs.writeFileSync(DOSYA, JSON.stringify(v, null, 2), 'utf8');
}

function guncelle(fn) {
  const v = oku();
  const sonuc = fn(v);
  yaz(v);
  return sonuc;
}

const yeniId = (onek) => `${onek}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

function sure(ms) {
  const sn = Math.max(0, Math.round(ms / 1000));
  if (sn < 60) return `${sn} sn`;
  const dk = Math.floor(sn / 60);
  if (dk < 60) return `${dk} dk${sn % 60 ? ` ${sn % 60} sn` : ''}`;
  const sa = Math.floor(dk / 60);
  if (sa < 24) return `${sa} sa${dk % 60 ? ` ${dk % 60} dk` : ''}`;
  return `${Math.floor(sa / 24)} gün${sa % 24 ? ` ${sa % 24} sa` : ''}`;
}

// Kime hangi dosyanın atandığı (data/atama.json, demo kurulumu yazar; yoksa boş)
function atamaOku() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'atama.json'), 'utf8')); } catch (e) { return {}; }
}

// Ekip üyelerinin ortam parmak izleri (data/ortamlar/<kisi>.json, ortam.js üretir)
const ORTAM_DIZIN = path.join(__dirname, 'data', 'ortamlar');
const guvenliAd = (ad) => String(ad).replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 40);
function ortamYaz(iz) {
  fs.mkdirSync(ORTAM_DIZIN, { recursive: true });
  fs.writeFileSync(path.join(ORTAM_DIZIN, `${guvenliAd(iz.kisi)}.json`), JSON.stringify(iz, null, 2), 'utf8');
}
function ortamlar() {
  try {
    return fs.readdirSync(ORTAM_DIZIN).filter((f) => f.endsWith('.json'))
      .map((f) => { try { return JSON.parse(fs.readFileSync(path.join(ORTAM_DIZIN, f), 'utf8')); } catch (e) { return null; } })
      .filter(Boolean);
  } catch (e) { return []; }
}

module.exports = { oku, yaz, guncelle, yeniId, sure, atamaOku, ortamYaz, ortamlar, guvenliAd, DOSYA };
