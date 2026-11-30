const crypto = require('crypto');
const AppError = require('../utils/AppError');

// Hikâye botunun anahtarı (STORY_BOT_TOKEN). Bot bir kullanıcı hesabı DEĞİLDİR:
// bu anahtar req.user oluşturmaz, yalnızca /api/story-bot altındaki birkaç ucu
// açar. Admin hesabının şifresi yerine bu kullanılır ki sızarsa kaybedilecek
// şey "otomatik hikâye ekleyebilmek"ten ibaret kalsın.
const MIN_UZUNLUK = 32;

const ozet = (metin) => crypto.createHash('sha256').update(metin).digest();

// Her istekte okunur: anahtarı Railway'de değiştirmek eskisini anında geçersiz kılar.
// Kısa anahtar hiç yokmuş sayılır (tahmin edilebilir bir değerle kapı açılmasın).
const beklenen = () => {
    const anahtar = (process.env.STORY_BOT_TOKEN || '').trim();
    return anahtar.length >= MIN_UZUNLUK ? anahtar : null;
};

const requireBotKey = (req, res, next) => {
    const anahtar = beklenen();
    // Tanımlı değilse uç YOK gibi davranır
    if (!anahtar) return next(new AppError('Bulunamadı', 404));

    const gelen = /^Bearer (\S+)$/.exec(req.get('authorization') || '')?.[1];
    // Özetler karşılaştırılır: uzunlukları hep eşit, süre içerikten bağımsız
    if (!gelen || !crypto.timingSafeEqual(ozet(gelen), ozet(anahtar))) {
        return next(new AppError('Bot anahtarı geçersiz', 401));
    }
    next();
};

module.exports = { requireBotKey, MIN_UZUNLUK };
