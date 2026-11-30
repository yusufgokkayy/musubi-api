#!/usr/bin/env node
// YEREL DENEME: bellek içi DB'li sunucu + tüm kelimeler + hazır hesaplar + bot çıktısı.
// Canlıya ve gerçek DB'ye DOKUNMAZ; kapatınca her şey silinir.
//   node scripts/story-bot/deneme-sunucu.js [--veri ~/Belgeler/musubi-veri] [--port 5055]
// Kayıt OLMA: .env'deki mail ayarları gerçek mail gönderir; hazır hesapları kullan.
const path = require('path'), fs = require('fs'), os = require('os');
const { execFile } = require('child_process');
const KOK = path.resolve(__dirname, '../..');
process.chdir(KOK);
const arg = (ad, vars) => { const i = process.argv.indexOf(ad); return i === -1 ? vars : process.argv[i + 1]; };
const PORT = Number(arg('--port', 5055));
const VERI = path.resolve(arg('--veri', path.join(os.homedir(), 'Belgeler/musubi-veri')));
const SIFRE = 'Deneme12345!';
const ANAHTAR = process.env.DENEME_ANAHTAR || require('crypto').randomBytes(32).toString('hex');

(async () => {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    const mongod = await MongoMemoryServer.create();
    Object.assign(process.env, {
        MONGO_URI: mongod.getUri('deneme'), NODE_ENV: 'development', SIMULATOR_ENABLED: 'true', STORY_BOT_TOKEN: ANAHTAR,
        CLIENT_URL: `http://localhost:${PORT}`, UPLOAD_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'musubi-deneme-'))
    });
    const app = require(path.join(KOK, 'app'));
    const mongoose = require('mongoose');
    await mongoose.connect(process.env.MONGO_URI);
    const User = require(path.join(KOK, 'models/User'));
    const Word = require(path.join(KOK, 'models/Word'));
    const ProgressService = require(path.join(KOK, 'modules/progress/progress.service'));
    const StreakService = require(path.join(KOK, 'modules/streak/streak.service'));
    const { buildLevel } = require(path.join(KOK, 'seeds/build-words'));
    for (const l of ['N5', 'N4', 'N3', 'N2', 'N1']) await Word.insertMany(buildLevel(VERI, l));
    console.log('kelimeler:', await Word.countDocuments());

    const hesaplar = [
        { email: 'admin@deneme.local', role: 'admin', name: 'Admin' },
        { email: 'n5@deneme.local', activeLevel: 'N5', name: 'Ayşe' },
        { email: 'n4@deneme.local', activeLevel: 'N4', name: 'Mehmet' }
    ];
    for (const h of hesaplar) {
        const u = await User.create({ surname: 'Deneme', password: SIFRE, isEmailVerified: true, ...h });
        await ProgressService.initializeProgress(u._id);
        await StreakService.initializeStreak(u._id);
    }

    await new Promise(r => app.listen(PORT, r));
    const BASE = `http://localhost:${PORT}/api`;
    const bot = (tarih, seviye) => new Promise((res) => execFile('node', [path.join(__dirname, 'index.js'), '--tarih', tarih, '--seviye', seviye], {
        env: { ...process.env, STORY_BOT_BASE: BASE, STORY_BOT_TOKEN: ANAHTAR }
    }, (err, out, e) => { process.stdout.write(out + e); res(); }));
    const gun = (ek) => new Date(Date.now() + 3 * 3600e3 + ek * 864e5).toISOString().slice(0, 10);
    await bot(gun(0), 'N5,N4,N3,N2,N1');   // bugün: şeritte hemen görünür
    await bot(gun(1), 'N5');               // yarın: panelde "Zamanlandı", şeritte görünmez

    // Canlıdaki kalıcı hikâyeler (alfabeler, türkçe gibi…): ~/Belgeler/musubi-hikayeler varsa
    // şerit canlıdaki gibi görünsün diye onlar da yüklenir (açık + koyu)
    const HIKAYELER = path.join(os.homedir(), 'Belgeler/musubi-hikayeler');
    if (!process.argv.includes('--kalicisiz') && fs.existsSync(path.join(HIKAYELER, 'manifest.json'))) {
        const cagir = async (method, url, token, body) => {
            const form = body instanceof FormData;
            const res = await fetch(BASE + url, { method, headers: { ...(token && { Authorization: 'Bearer ' + token }), ...(body && !form && { 'Content-Type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body) });
            const j = await res.json();
            if (!res.ok) throw new Error(`${url} ${res.status} ${j.message}`);
            return j;
        };
        const token = (await cagir('POST', '/auth/login', null, { email: 'admin@deneme.local', password: SIFRE })).accessToken;
        const yukle = async (ad, preset) => {
            const fd = new FormData();
            fd.append('preset', preset);
            fd.append('image', new Blob([fs.readFileSync(path.join(HIKAYELER, 'png', ad + '.png'))]), ad + '.png');
            return (await cagir('POST', '/uploads', token, fd)).data.key;
        };
        for (const m of JSON.parse(fs.readFileSync(path.join(HIKAYELER, 'manifest.json')))) {
            const slides = [];
            for (const sl of m.slides) slides.push({ imageKey: await yukle(sl, 'story'), darkImageKey: await yukle(sl + '-dark', 'story') });
            await cagir('POST', '/stories', token, {
                title: m.title, coverKey: await yukle(m.cover, 'storyCover'), coverDarkKey: await yukle(m.cover + '-dark', 'storyCover'), slides
            });
        }
        console.log('kalıcı hikâyeler yüklendi (canlıdakilerin kopyası)');
    }

    console.log(`
=== DENEME SUNUCUSU HAZIR (kapatmak için Ctrl+C / görevi durdur) ===
Simülatör : http://localhost:${PORT}/sim/   →  n5@deneme.local  ya da  n4@deneme.local
Panel     : http://localhost:${PORT}/admin/ →  admin@deneme.local
Şifre (hepsi): ${SIFRE}
`);
})().catch(e => { console.error(e); process.exit(1); });
