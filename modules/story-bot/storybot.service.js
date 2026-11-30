const Story = require('../../models/Story');
const AppError = require('../../utils/AppError');
const StoryService = require('../story/story.service');

// Anahtar sızarsa verilebilecek zararın tavanı. Bot günde 5 hikâye ekliyor ve
// her biri 24 saatlik; sınırlar ileride eklenecek türlere (haftanın tekrarı vb.)
// pay bırakır.
const AZAMI_CANLI = 50;                       // süresi dolmamış otomatik hikâye
const AZAMI_OMUR_MS = 8 * 24 * 3600 * 1000;   // bir hikâyenin yayında kalacağı süre
const AZAMI_ILERI_MS = 30 * 24 * 3600 * 1000; // başlangıç en fazla ne kadar ileride
const AZAMI_SLAYT = 10;

// Bot yalnızca hikâye klasörlerindeki görselleri kullanabilir. Genel kontrol
// (KEY_PATTERN) words/ klasörünü de kabul ediyor; o hâliyle bir kelime görseli
// otomatik hikâyeye bağlanıp hikâyeyle birlikte diskten silinebilirdi.
const SLAYT_KEY = /^stories\/[a-f0-9]{32}\.webp$/;
const KAPAK_KEY = /^story-covers\/[a-f0-9]{32}\.webp$/;
const keyOlmali = (desen, key, alan) => {
    if (typeof key !== 'string' || !desen.test(key)) throw new AppError(`Geçersiz görsel anahtarı (${alan})`, 400);
};

const tarih = (deger, ad) => {
    const ms = typeof deger === 'string' ? Date.parse(deger) : NaN;
    if (Number.isNaN(ms)) throw new AppError(`${ad} gerekli (ISO tarih)`, 400);
    return ms;
};

const StoryBotService = {
    // Yalnızca otomatik hikâyeler ve botun karar vermek için baktığı alanlar
    async list() {
        const stories = await Story.find({ source: 'auto' })
            .select('title levels startsAt expiresAt isActive').sort({ startsAt: 1 }).lean();
        return stories.map(s => ({
            id: s._id, title: s.title, levels: s.levels ?? [], source: 'auto',
            startsAt: s.startsAt ?? null, expiresAt: s.expiresAt ?? null, isActive: s.isActive
        }));
    },

    async create({ title, coverKey, coverDarkKey, slides, levels, startsAt, expiresAt, isActive } = {}) {
        if (typeof title !== 'string') throw new AppError('Başlık zorunlu', 400);
        keyOlmali(KAPAK_KEY, coverKey, 'kapak');
        if (coverDarkKey !== undefined && coverDarkKey !== null) keyOlmali(KAPAK_KEY, coverDarkKey, 'koyu kapak');
        if (!Array.isArray(slides) || !slides.length || slides.length > AZAMI_SLAYT) {
            throw new AppError(`1–${AZAMI_SLAYT} slayt gerekli`, 400);
        }
        const temizSlaytlar = slides.map((s, i) => {
            keyOlmali(SLAYT_KEY, s?.imageKey, `slayt ${i + 1}`);
            if (s.darkImageKey !== undefined && s.darkImageKey !== null) keyOlmali(SLAYT_KEY, s.darkImageKey, `slayt ${i + 1} koyu`);
            return { imageKey: s.imageKey, darkImageKey: s.darkImageKey ?? null };
        });

        // Süresiz otomatik hikâye olmaz: bot durursa şeritte bayat içerik kalmasın
        const simdi = Date.now();
        const bas = tarih(startsAt, 'startsAt');
        const bit = tarih(expiresAt, 'expiresAt');
        if (bit <= simdi) throw new AppError('Bitiş tarihi geçmişte olamaz', 400);
        if (bit - bas > AZAMI_OMUR_MS) throw new AppError('Otomatik hikâye en fazla 8 gün yayında kalabilir', 400);
        if (bas - simdi > AZAMI_ILERI_MS) throw new AppError('Başlangıç en fazla 30 gün ileride olabilir', 400);

        const canli = await Story.countDocuments({ source: 'auto', expiresAt: { $gt: new Date(simdi) } });
        if (canli >= AZAMI_CANLI) throw new AppError('Yayındaki otomatik hikâye sayısı sınırda', 409);

        return StoryService.createStory({
            title, coverKey, coverDarkKey, slides: temizSlaytlar, levels, startsAt, expiresAt, isActive,
            source: 'auto'
        });
    },

    // Yalnızca SÜRESİ DOLMUŞ otomatik hikâye silinir. Elle eklenen ya da hâlâ
    // yayında olan hikâye için "yok" denir.
    async remove(id) {
        const silinebilir = await Story.exists({ _id: id, source: 'auto', expiresAt: { $lte: new Date() } });
        if (!silinebilir) throw new AppError('Silinebilir otomatik hikâye bulunamadı', 404);
        await StoryService.deleteStory(id);
    }
};

module.exports = StoryBotService;
