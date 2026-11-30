// "Kelime" hikâyesi: her seviye için günün kelimesi. LLM YOK — içerik tamamen doğrulanmış
// kelime verisinden (Word koleksiyonu, GET /api/words) gelir.
//
// SEÇİM DURUMSUZ ve AZ İSTEKLİ: hangi gün hangi kelimenin çıkacağı (tarih, seviye) ikilisinden
// hesaplanır, hiçbir yerde "kullanılanlar" tutulmaz. Müfredat sırası 100'lük SAYFALARA bölünür;
// her gün bir sayfaya düşer, P sayfalık her turda o sayfanın sıradaki UYGUN kelimesi alınır.
// Yalnızca o sayfa çekilir (tüm listeyi çekmek gecede ~110 istekti, 15 dk / 300 sınırına takıldı).
//
// TEKRAR ARALIĞI: bir kelime, sayfasındaki uygun kelime sayısı × P gün sonra döner. Önceki sürüm
// tüm liste üzerinde permütasyon alıp uygun olmayan konumda bir sonrakine kayıyordu; kayan gün
// başka günün kelimesine denk geliyor, N1'de aynı kelime 9 gün sonra yeniden çıkıyordu (30.11.2026).

const { uygunsuz, uygunsuzAnlam } = require('./suzgec');

const BASLANGIC = Date.UTC(2026, 0, 1);

// Tarihe bağlı ama sabit "rastgele" sıralama (şık seçimi ve sırası)
const fnv1a = (s) => {
    let h = 0x811c9dc5;
    for (const ch of s) {
        h ^= ch.codePointAt(0);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
};
const SAYFA = 100;

const KANJI = /[㐀-鿿豈-﫿々]/;
const duzMetin = (s) => (s || '').replace(/\[[^\]]*\]/g, '').replaceAll('**', '');

// Hikâyeye uygun kelime: kanjili (kana kelimeler de geçerli ama "günün kelimesi" olarak
// kanjililer daha öğretici), örnek cümlesi (furiganalı + çevirili) var, cümle ekrana sığacak
// kadar kısa, anlam tek satırlık.
const uygunMu = (w) =>
    Boolean(w) && KANJI.test(w.kanji) && !/[〜～]/.test(w.kanji) && !uygunsuz(w) &&
    Boolean(w.exampleFurigana && w.exampleTr) &&
    [...duzMetin(w.exampleFurigana)].length <= 24 &&
    (w.meaningTr || w.meaning || '').length <= 32 &&
    w.type !== 'kalıp';

const gunNo = (tarih) => Math.floor((Date.parse(tarih + 'T00:00:00Z') - BASLANGIC) / 86400000);

// Sayfa sayısıyla aralarında asal adım: ardışık günler müfredatta komşu sayfalara düşmesin,
// ama her turda her sayfa tam bir kez gelsin
const ebob = (a, b) => (b ? ebob(b, a % b) : a);
const adim = (P) => [7, 5, 3, 11, 13].find(a => ebob(a, P) === 1) ?? 1;

// kaynak: { toplam(): Promise<number>, sayfa(no): Promise<Word[]> } — no 0 tabanlı, müfredat sırası
// Dönüş: { w, sayfa, sayfaNo } (sayfa = çeldiricilerin seçileceği komşu kelimeler)
async function gununKelimesi(kaynak, tarih) {
    const toplam = await kaynak.toplam();
    if (!toplam) throw new Error('Seviyede kelime yok');
    // Sondaki yarım sayfa döngüye girmez: birkaç kelimelik sayfa çabuk tükenip aynı kelimeyi
    // erken geri getiriyordu (N4'te son sayfa 6 kelime → 54 günde tekrar)
    const P = Math.max(1, Math.floor(toplam / SAYFA));
    const gun = gunNo(tarih), tur = Math.floor(gun / P);
    if (gun < 0) throw new Error(`Tarih başlangıçtan önce: ${tarih}`);
    for (let k = 0; k < P; k++) {
        const sayfaNo = (adim(P) * gun + k) % P;
        const sayfa = await kaynak.sayfa(sayfaNo);
        const uygun = sayfa.filter(uygunMu)
            .map(w => ({ w, h: fnv1a(`${w.kanji}|${w.kana || ''}`) }))
            .sort((a, b) => a.h - b.h || (a.w.kanji < b.w.kanji ? -1 : 1));
        // Sayfada hiç uygun kelime yoksa (gerçek veride yok) sonraki sayfaya bakılır
        if (uygun.length) return { w: uygun[tur % uygun.length].w, sayfa, sayfaNo };
    }
    throw new Error('Seviyede hikâyeye uygun kelime yok');
}

// Bellekteki dizi için kaynak (yerel --veri modu ve testler). API ile aynı sıra: frequencyRank.
// tumKelimeler: kanji araması için bütün seviyeler (verilmezse yalnızca bu seviye)
const diziKaynagi = (kelimeler, tumKelimeler = kelimeler) => {
    const sirali = [...kelimeler].sort((a, b) => (a.frequencyRank ?? 0) - (b.frequencyRank ?? 0));
    return {
        toplam: async () => sirali.length,
        sayfa: async (no) => sirali.slice(no * SAYFA, (no + 1) * SAYFA),
        ara: async (kanji) => tumKelimeler.filter(w => w.kanji.includes(kanji))
    };
};

// ---- zenginleştirme (hepsi veriden; LLM yok) -------------------------------------------

// Şıkta uzun anlam taşmasın: 28 karakteri geçen anlamın yalnızca ilk virgüllü parçası
const kisaAnlam = (w) => {
    const m = (w.meaningTr || w.meaning || '').trim();
    return m.length <= 28 ? m : m.split(/[,;]/)[0].trim();
};

// Bir kelimenin anlam parçaları (parantez içleri atılmış). İki şıktan birinin bir parçası
// diğerinde de varsa ikisi birden doğru görünebilir: 維持 "sürdürme, koruma" ↔ "koruma, himaye".
// Kısaltılmış değil TAM anlama, ayrıca İngilizcesine bakılır: Türkçesi farklı yazılmış eş
// anlamlılar (謙虚/質素 gibi) orada yakalanır.
const parcalar = (metin, dil) => (metin || '').replace(/[（(][^）)]*[）)]/g, ' ').toLocaleLowerCase(dil)
    .split(/[,;/、]/).map(p => p.replace(/^(to|a|an|the)\s+/, '').replace(/\s+/g, ' ').trim()).filter(Boolean);
const ilkSozcuk = (m) => m.split(/[\s,;(]/)[0].toLocaleLowerCase('tr');
function anlamlariAyri(a, b) {
    if (ilkSozcuk(kisaAnlam(a)) === ilkSozcuk(kisaAnlam(b))) return false;
    const kesisir = (x, y) => x.some(p => y.includes(p));
    return !kesisir(parcalar(a.meaningTr, 'tr'), parcalar(b.meaningTr, 'tr')) &&
        !kesisir(parcalar(a.meaning, 'en'), parcalar(b.meaning, 'en'));
}

// Şık olamayacaklar: ek ve sayaçlar ("bir …", "her … (ön ek)") yanındaki tam anlamlı doğru cevabı
// ele verir; tuvalet şıkkı da yakışıksız (kelimenin kendisi günün kelimesi olabilir).
const SIK_DISI = /…|\.\.\.|[〜～]|\([^)]*(?:ön ?ek|son ?ek|sayac|sayaç)[^)]*\)|(?<!\p{L})(?:tuvalet|hela(?!\p{L}))/u;
const sikOlabilir = (x) => !SIK_DISI.test(`${x.kanji} ${x.meaningTr || x.meaning || ''}`.toLocaleLowerCase('tr'));

// Türkçede i-sıfat, na-sıfat ve bağlaşık sıfat anlamları aynı biçimde: birbirine şık olabilirler
const turAilesi = (t) => (/sıfat/.test(t || '') ? 'sıfat' : t);

// "Ne demek?" şıkları: doğru anlam + havuzdan (aynı seviye, müfredatta yakın) AYNI TÜRDEN iki
// çeldirici (farklı türden şık cevabı ele veriyor: "korkunç / meslek / yaklaştırmak"). Üçünün
// anlamı da birbirinden ayrıdır. Havuzda yoksa null. Sıra ve seçim tarihe göre sabit.
function secenekler(w, havuz, tarih) {
    const adaylar = havuz
        .filter(x => x && x.kanji !== w.kanji && turAilesi(x.type) === turAilesi(w.type) &&
            sikOlabilir(x) && !uygunsuzAnlam(x) && kisaAnlam(x) && anlamlariAyri(w, x))
        .sort((a, b) => fnv1a(tarih + a.kanji) - fnv1a(tarih + b.kanji));
    const ikiAyri = (liste) => {
        const secilen = [];
        for (const x of liste) {
            if (secilen.every(y => anlamlariAyri(x, y))) secilen.push(x);
            if (secilen.length === 2) return secilen;
        }
        return null;
    };
    const celdiriciler = ikiAyri(adaylar);
    if (!celdiriciler) return null;
    const dogru = kisaAnlam(w);
    const sik = [dogru, ...celdiriciler.map(kisaAnlam)]
        .sort((a, b) => fnv1a(tarih + '#' + a) - fnv1a(tarih + '#' + b));
    return { secenekler: sik, harf: 'ABC'[sik.indexOf(dogru)] };
}

const SEVIYE_NO = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 };

// "Aynı kanji başka kelimelerde": kelimedeki kanjileri taşıyan kelimeler — önce aynı ya da daha
// kolay seviyeden (öğrencinin tanıyabileceği), yetmezse EN FAZLA BİR ÜST seviyeden (N5'te aynı
// kanjili başka N5 kelimesi çoğu zaman yok). Satırda seviye yazar. Kanji başına ≤2, toplam ≤3.
async function kanjiAilesi(w, ara, seviye) {
    const kanjiler = [...new Set([...w.kanji].filter(c => KANJI.test(c) && c !== '々'))].slice(0, 3);
    const secilen = [];
    for (const k of kanjiler) {
        const bulunan = (await ara(k))
            .filter(x => x.kanji !== w.kanji && !uygunsuzAnlam(x) && SEVIYE_NO[x.jlptLevel] >= SEVIYE_NO[seviye] - 1 &&
                !secilen.some(y => y.kanji === x.kanji) && kisaAnlam(x).length <= 22)
            .sort((a, b) => SEVIYE_NO[b.jlptLevel] - SEVIYE_NO[a.jlptLevel] ||
                [...a.kanji].length - [...b.kanji].length || a.kanji.localeCompare(b.kanji))
            .slice(0, 2);
        secilen.push(...bulunan.map(x => ({ ...x, _kanji: k })));
        if (secilen.length >= 3) break;
    }
    return secilen.length ? { kanjiler, kelimeler: secilen.slice(0, 3) } : null;
}

// Okunuş ipucu — YALNIZCA küçük っ (ardından ünsüzle başlayan hece geliyorsa). "Uzun ses" ipucu
// bilerek YOK: kana yazımından anlaşılmıyor, 場合 ば+あい ve 湖 みず+うみ gibi kelimelerde ek
// sınırı var ve uzun okunmuyor (30.11.2026'da veride bulundu). Yanlış ipucundansa hiç ipucu.
function okunusIpucu(w, seviye) {
    if (!['N5', 'N4', 'N3'].includes(seviye)) return null;
    if (!/っ[かきくけこさしすせそたちつてとぱぴぷぺぽ]/.test(w.kana || '')) return null;
    return {
        baslik: 'Okunuş ipucu: *っ*',
        metin: 'Küçük っ bir anlık duraksamadır: ardından gelen ünsüz *çift* okunur.',
        not: `*${w.kana}* → ${w.romaji || ''}`
    };
}

// Kelime → hikâye içeriği (şablonlar.js'in anladığı slayt dizisi). Sıra:
//   1 soru (Ne demek? A/B/C) · 2 cevap (kelime kartı) · 3 cümlede · 4 aynı kanji (varsa) · 5 okunuş ipucu (varsa)
function kelimeHikayesi(w, seviye, { sik = null, aile = null, ipucu = null } = {}) {
    const baslangicSeviyesi = seviye === 'N5' || seviye === 'N4';
    const slaytlar = [];
    if (sik) {
        slaytlar.push({ sablon: 'soru', kelime: w.kanji, kana: w.kana, soru: 'Ne demek?', secenekler: sik.secenekler });
    }
    slaytlar.push({
        sablon: 'kelime',
        cevap: sik ? `CEVAP: ${sik.harf}` : null,
        kelime: w.kanji,
        kana: w.kana,
        // Romaji yalnızca ilk iki seviyede: N3'ten sonra kana okunabiliyor varsayılır
        romaji: baslangicSeviyesi ? w.romaji : null,
        tur: w.type,
        anlam: w.meaningTr || w.meaning
    });
    slaytlar.push({ sablon: 'ornek', baslik: 'Cümlede', jp: w.exampleFurigana, ceviri: w.exampleTr });
    if (aile) {
        slaytlar.push({
            sablon: 'liste',
            baslik: `Aynı kanji: *${aile.kanjiler.join(' ')}*`,
            ogeler: aile.kelimeler.map(x => ({
                jp: x.kanji, okunus: x.kana,
                // Bölünmez boşluk: seviye tek başına alt satıra düşmesin
                anlam: `${kisaAnlam(x)}\u00a0·\u00a0${x.jlptLevel}`
            }))
        });
    }
    if (ipucu) slaytlar.push({ sablon: 'aciklama', ...ipucu });
    return { baslik: 'kelime', kapak: { glif: w.kanji }, etiket: `GÜNÜN KELİMESİ · ${seviye}`, slaytlar };
}

// Günün sayfasında aynı türden iki çeldirici yoksa komşu sayfalara bakılır. İstek sınırı için en
// fazla EK_SAYFA sayfa; yine bulunmazsa soru slaydı hiç konmaz (alakasız şıktan iyidir).
const EK_SAYFA = 6;
async function siklar(kaynak, w, sayfa, sayfaNo, tarih) {
    const P = Math.max(1, Math.ceil(await kaynak.toplam() / SAYFA));
    let havuz = sayfa;
    for (let k = 0; ; k++) {
        const sik = secenekler(w, havuz, tarih);
        if (sik || k >= Math.min(EK_SAYFA, P - 1)) return sik;
        havuz = [...havuz, ...await kaynak.sayfa((sayfaNo + k + 1) % P)];
    }
}

// Kaynaktan günün kelimesini seçip zenginleştirir: seviye başına ~1 sayfa + kanji başına 1 arama
async function gununHikayesi(kaynak, tarih, seviye) {
    const { w, sayfa, sayfaNo } = await gununKelimesi(kaynak, tarih);
    const sik = await siklar(kaynak, w, sayfa, sayfaNo, tarih);
    const aile = await kanjiAilesi(w, kaynak.ara, seviye);
    const ipucu = okunusIpucu(w, seviye);
    return { w, hikaye: kelimeHikayesi(w, seviye, { sik, aile, ipucu }) };
}

module.exports = { gununKelimesi, gununHikayesi, kelimeHikayesi, diziKaynagi, uygunMu, secenekler, kanjiAilesi, okunusIpucu };
