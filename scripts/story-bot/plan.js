// Bu çalıştırmada hangi hikâyeler üretilecek?
//
// GitHub zamanlanmış işleri saatlerce geciktirebiliyor, bazen hiç başlatmıyor (30.11.2026'da 22:00 işi
// ertesi gün 11:47'de başladı). Bu yüzden bot günde birkaç kez çalışır ve her seferinde BUGÜN, YARIN
// ve ÖBÜR GÜNÜN eksiklerini tamamlar: geç kalan, hatta bir gün hiç gelmeyen tetik şeridi boş bırakmaz.
const { gununKaydi } = require('./api');

const SAAT = 3600000, GUN = 24 * SAAT;
const GUN_SAYISI = 3;
// Bitmesine bundan az kalmış güne hikâye üretilmez
const EN_AZ_KALAN = 2 * SAAT;

// İstanbul'un takvim günü (Türkiye 2016'dan beri sabit UTC+3, yaz saati yok)
const istanbulGunu = (ms) => new Date(ms + 3 * SAAT).toISOString().slice(0, 10);
const gunBaslangici = (tarih) => new Date(`${tarih}T00:00:00+03:00`);

const hedefGunler = (simdi) => Array.from({ length: GUN_SAYISI }, (_, i) => istanbulGunu(simdi + i * GUN))
    .filter(t => gunBaslangici(t).getTime() + GUN - simdi >= EN_AZ_KALAN);

// → [{ tarih, seviyeler }], yakın günden uzağa; eksiği olmayan gün listede yer almaz
const eksikler = (liste, gunler, seviyeler) => gunler
    .map(tarih => ({ tarih, seviyeler: seviyeler.filter(s => !gununKaydi(liste, s, gunBaslangici(tarih))) }))
    .filter(g => g.seviyeler.length);

module.exports = { hedefGunler, eksikler, gunBaslangici, istanbulGunu };
