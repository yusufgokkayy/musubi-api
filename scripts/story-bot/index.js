#!/usr/bin/env node
// Otomatik hikâye botu — şimdilik "kelime" (günün kelimesi, seviye başına bir hikâye).
//
// Kullanım:
//   node scripts/story-bot [--tarih YYYY-MM-DD] [--seviye N5,N4] [--kuru] [--taslak] [--veri DİZİN] [--cikti DİZİN]
//
//   --tarih   Yalnızca bu gün (İstanbul). Verilmezse BUGÜN, YARIN ve ÖBÜR GÜNÜN eksikleri (plan.js);
//             hikâye startsAt ile gününün 00:00'ına kadar gizli kalır.
//   --kuru    Yalnızca çiz (cikti/ altına PNG + ozet.png), hiçbir şey yükleme.
//   --taslak  Yükle ama yayına alma (isActive:false) — ilk hafta elle kontrol için.
//   --veri    Kelimeleri API yerine yerel veri dizininden oku (~/Belgeler/musubi-veri). Yalnızca --kuru ile.
//
// Ortam (yükleme için): STORY_BOT_BASE (ör. https://.../api) ve STORY_BOT_TOKEN. Anahtar, sunucudaki
// STORY_BOT_TOKEN ile aynı olmalı (en az 32 karakter: openssl rand -hex 32). Hesap gerekmez.
//
// Yükleme İDEMPOTENT: aynı gün + seviye için otomatik hikâye zaten varsa (taslak olsa da) çizilmez bile.
// Panelden SİLİNEN hikâye ise eksik sayılır ve yeniden üretilir: beğenilmeyen silinmez, yayından
// kaldırılır. Bir hikâye hata verirse diğerleri sürer, iş sonunda hata ile biter. Her çalıştırmada
// süresi 7 günden fazla geçmiş OTOMATİK hikâyeler (görselleri ve görüntülenme kayıtlarıyla) silinir;
// elle eklenen hikâyelere dokunulmaz.
const path = require('path');
const { gununHikayesi, diziKaynagi } = require('./kelime');
const { tarayiciAc, hikayeCiz, ozetCiz } = require('./cizim');
const { istemci } = require('./api');
const { hedefGunler, eksikler, gunBaslangici } = require('./plan');

const SEVIYELER = ['N5', 'N4', 'N3', 'N2', 'N1'];
const TEMIZLIK_GUN = 7;

const arg = (ad) => {
    const i = process.argv.indexOf(ad);
    return i === -1 ? undefined : process.argv[i + 1];
};
const bayrak = (ad) => process.argv.includes(ad);

async function main() {
    const tarih = arg('--tarih');
    if (tarih !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) throw new Error(`--tarih YYYY-MM-DD olmalı: ${tarih}`);
    const gunler = tarih ? [tarih] : hedefGunler(Date.now());
    const seviyeler = (arg('--seviye') || SEVIYELER.join(',')).split(',');
    if (seviyeler.some(s => !SEVIYELER.includes(s))) throw new Error(`Geçersiz seviye: ${seviyeler}`);
    const kuru = bayrak('--kuru');
    const veriDizini = arg('--veri');
    if (veriDizini && !kuru) throw new Error('--veri yalnızca --kuru ile kullanılır (canlıya veri her zaman API\'den)');
    const cikti = path.resolve(arg('--cikti') || path.join(__dirname, 'cikti'));

    let api = null, liste = [];
    if (!kuru || !veriDizini) {
        // Yapıştırırken kaçan boşluk/satır sonu anahtarı bozmasın (sunucu da kırpıyor)
        const base = (process.env.STORY_BOT_BASE || '').trim().replace(/\/$/, '');
        const token = (process.env.STORY_BOT_TOKEN || '').trim();
        if (!base || !token) throw new Error('STORY_BOT_BASE ve STORY_BOT_TOKEN gerekli (ya da --kuru --veri)');
        api = istemci(base, token);
        // Anahtar yanlışsa çizime hiç başlama
        liste = await api.otomatikListe();
    }

    // Seviyenin kaynağı günler arasında ortak: çekilen sayfalar önbellekte kalır
    const kaynaklar = new Map();
    const kelimeKaynagi = (seviye) => {
        if (!kaynaklar.has(seviye)) kaynaklar.set(seviye, kaynakAc(seviye));
        return kaynaklar.get(seviye);
    };
    const kaynakAc = (seviye) => {
        if (!veriDizini) return api.kelimeKaynagi(seviye);
        // Seed ile aynı dönüştürme: DB'deki Word belgesinin birebir aynısı (romaji, exampleFurigana dahil)
        const { buildLevel } = require('../../seeds/build-words');
        const tum = SEVIYELER.flatMap(l => buildLevel(path.resolve(veriDizini), l) || []);
        const belgeler = tum.filter(w => w.jlptLevel === seviye);
        if (!belgeler.length) throw new Error(`${veriDizini} içinde ${seviye} verisi yok`);
        return diziKaynagi(belgeler, tum);
    };

    // Kuru çalıştırma eksiğe bakmaz, hepsini çizer
    const isler = kuru ? gunler.map(t => ({ tarih: t, seviyeler })) : eksikler(liste, gunler, seviyeler);
    console.log(`Günler ${gunler.join(', ')} · seviyeler ${seviyeler.join(',')} · ${kuru ? 'KURU (yükleme yok)' : bayrak('--taslak') ? 'TASLAK yükleme' : 'YAYIN'}`);

    const hatalar = [];
    const dene = async (ad, is) => {
        try { return await is(); } catch (e) {
            hatalar.push(`${ad}: ${e.message}`);
            console.error(`  HATA ${ad}: ${e.message}`);
        }
    };

    if (!kuru) await dene('temizlik', async () => {
        const sinir = Date.now() - TEMIZLIK_GUN * 86400000;
        for (const s of liste) {
            if (s.source === 'auto' && s.expiresAt && Date.parse(s.expiresAt) < sinir) {
                await api.hikayeSil(s.id);
                console.log(`  temizlendi: ${s.title} ${s.levels.join(',')} (${s.startsAt?.slice(0, 10)})`);
            }
        }
    });

    if (!isler.length) console.log('Eksik hikâye yok.');
    else {
        const tarayici = await tarayiciAc();
        try {
            for (const { tarih: gun, seviyeler: eksik } of isler) {
                console.log(gun);
                const satirlar = [];
                for (const seviye of eksik) await dene(`${gun} ${seviye}`, async () => {
                    const { w, hikaye } = await gununHikayesi(kelimeKaynagi(seviye), gun, seviye);
                    const cizim = await hikayeCiz(tarayici, hikaye, path.join(cikti, gun, seviye));
                    satirlar.push({ cizim, ad: `${seviye} ${w.kanji}` });
                    console.log(`  ${seviye}: ${w.kanji}（${w.kana}）${w.meaningTr || w.meaning} · ${hikaye.slaytlar.length} slayt`);
                    if (!kuru) console.log(`  ${seviye}: yüklendi ${await yukle(api, gun, seviye, hikaye, cizim)}`);
                });
                if (satirlar.length) await dene(`${gun} özet`, async () =>
                    console.log('  Özet:', await ozetCiz(tarayici, satirlar, path.join(cikti, gun, 'ozet.png'))));
            }
        } finally {
            await tarayici.close();
        }
    }

    if (api) console.log(`API isteği: ${api.sayac.istek} (son yanıtta kalan sınır: ${api.sayac.kalan ?? '?'})`);
    if (hatalar.length) throw new Error(`${hatalar.length} iş başarısız`);
}

async function yukle(api, tarih, seviye, hikaye, cizim) {
    const baslangic = gunBaslangici(tarih);
    // Kapak iki temada aynı (kırmızı zemin): koyu kapak yüklenmez, uygulama açık olana düşer
    const coverKey = await api.gorselYukle(cizim.kapak, 'storyCover');
    const slides = [];
    for (const sl of cizim.slaytlar) {
        slides.push({
            imageKey: await api.gorselYukle(sl.acik, 'story'),
            darkImageKey: await api.gorselYukle(sl.koyu, 'story')
        });
    }
    return api.hikayeOlustur({
        title: hikaye.baslik,
        coverKey,
        slides,
        levels: [seviye],
        source: 'auto',
        startsAt: baslangic.toISOString(),
        expiresAt: new Date(baslangic.getTime() + 86400000).toISOString(),
        isActive: !bayrak('--taslak')
    });
}

main().catch(e => {
    console.error('HATA:', e.message);
    process.exit(1);
});
