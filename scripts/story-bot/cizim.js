// HTML → PNG (puppeteer-core + yerel Chromium/Chrome/Brave). Tarayıcı indirilmez:
// CHROME_PATH verilmezse bilinen yollar denenir (GitHub Actions'ta google-chrome hazır gelir).
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const { slaytHtml, kapakHtml } = require('./sablonlar');

const TARAYICILAR = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/brave-browser'];

async function tarayiciAc() {
    const yol = TARAYICILAR.find(p => p && fs.existsSync(p));
    if (!yol) throw new Error('Tarayıcı bulunamadı; CHROME_PATH ver');
    return puppeteer.launch({ executablePath: yol, headless: true, args: ['--no-sandbox', '--disable-gpu', '--no-first-run'] });
}

async function cek(sayfa, html, en, boy, dosya) {
    await sayfa.setViewport({ width: en, height: boy, deviceScaleFactor: 1 });
    await sayfa.setContent(html, { waitUntil: 'load' });
    await sayfa.evaluate(() => document.fonts.ready);
    await sayfa.screenshot({ path: dosya });
    return dosya;
}

// Hikâye içeriğini dizine çizer. Dönüş: { kapak, slaytlar: [{ acik, koyu }] } (dosya yolları)
async function hikayeCiz(tarayici, hikaye, dizin) {
    fs.mkdirSync(dizin, { recursive: true });
    const sayfa = await tarayici.newPage();
    try {
        const kapak = await cek(sayfa, kapakHtml(hikaye.kapak), 512, 512, path.join(dizin, 'kapak.png'));
        const slaytlar = [];
        for (const [i, sl] of hikaye.slaytlar.entries()) {
            const etiket = hikaye.slaytlar.length > 1 && i > 0 ? `${hikaye.etiket} · ${i + 1}` : hikaye.etiket;
            slaytlar.push({
                acik: await cek(sayfa, slaytHtml(sl, etiket, 'acik'), 1080, 1920, path.join(dizin, `${i + 1}.png`)),
                koyu: await cek(sayfa, slaytHtml(sl, etiket, 'koyu'), 1080, 1920, path.join(dizin, `${i + 1}-koyu.png`))
            });
        }
        return { kapak, slaytlar };
    } finally {
        await sayfa.close();
    }
}

// Gözden geçirme için tek sayfa özet: her hikâye bir satır (kapak + açık + koyu slaytlar)
async function ozetCiz(tarayici, satirlar, dosya) {
    const img = (p, cls) => `<img class="${cls}" src="data:image/png;base64,${fs.readFileSync(p).toString('base64')}">`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#777;font-family:Inter,sans-serif;width:max-content}
.s{display:flex;align-items:center;gap:14px;margin-bottom:24px}
.b{width:110px;color:#fff;font-weight:800;font-size:22px}
.k{width:140px;height:140px;border-radius:50%}
.sl{width:270px;height:480px;border-radius:10px}
</style></head><body>${satirlar.map(s => `<div class="s"><div class="b">${s.ad}</div>${img(s.cizim.kapak, 'k')}${
        s.cizim.slaytlar.map(sl => img(sl.acik, 'sl') + img(sl.koyu, 'sl')).join('')}</div>`).join('')}</body></html>`;
    const sayfa = await tarayici.newPage();
    try {
        await sayfa.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });
        await sayfa.setContent(html, { waitUntil: 'load' });
        await sayfa.screenshot({ path: dosya, fullPage: true });
    } finally {
        await sayfa.close();
    }
    return dosya;
}

module.exports = { tarayiciAc, hikayeCiz, ozetCiz };
