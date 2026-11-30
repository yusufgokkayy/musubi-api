// Musubi API istemcisi. Bot bir kullanıcı hesabıyla DEĞİL, STORY_BOT_TOKEN anahtarıyla girer ve
// yalnızca /story-bot uçlarını görür: kelime okuma, hikâye görseli yükleme, otomatik hikâye
// ekleme/listeleme, süresi dolmuş otomatik hikâyeyi silme (modules/story-bot).
const fs = require('fs');

function istemci(base, token) {
    // İstek sınırına (429) takılırsa sunucunun söylediği kadar bekleyip yeniden dener;
    // toplam bekleme 20 dakikayı geçerse vazgeçer (GitHub Actions işi 40 dakikada kesilir)
    let toplamBekleme = 0;
    const sayac = { istek: 0, kalan: null };
    const cagir = async (method, yol, govde) => {
        const form = govde instanceof FormData;
        sayac.istek++;
        const res = await fetch(`${base}/story-bot${yol}`, {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(govde && !form && { 'Content-Type': 'application/json' })
            },
            body: form ? govde : govde && JSON.stringify(govde)
        });
        const json = await res.json().catch(() => ({}));
        if (res.headers.get('ratelimit-remaining')) sayac.kalan = Number(res.headers.get('ratelimit-remaining'));
        if (res.status === 429) {
            const sn = Number(res.headers.get('retry-after')) || json.retryAfterSeconds || 60;
            if (toplamBekleme + sn <= 20 * 60) {
                toplamBekleme += sn;
                console.log(`  istek sınırı: ${sn} sn bekleniyor (${method} ${yol})`);
                await new Promise(r => setTimeout(r, sn * 1000));
                return cagir(method, yol, govde);
            }
        }
        if (!res.ok) throw new Error(`${method} ${yol} → ${res.status} ${json.message || ''}`.trim());
        return json;
    };

    return {
        sayac,
        // Seviyenin çekirdek kelimeleri, müfredat sırasında, SAYFA SAYFA ve önbellekli:
        // bot yalnızca günün sayfasını (ve toplam için ilk sayfayı) çeker
        kelimeKaynagi(seviye) {
            const LIMIT = 100;
            const sayfalar = new Map();
            let toplam = null;
            const sayfa = async (no) => {
                if (!sayfalar.has(no)) {
                    const { data } = await cagir('GET', `/words?jlptLevel=${seviye}&limit=${LIMIT}&page=${no}`);
                    toplam = data.total;
                    sayfalar.set(no, data.words);
                }
                return sayfalar.get(no);
            };
            return {
                toplam: async () => toplam ?? (await sayfa(1), toplam),
                // no 0 tabanlı (API 1 tabanlı)
                sayfa: (no) => sayfa(no + 1),
                // Aynı kanjiyi taşıyan kelimeler, tüm seviyelerde (kanji alanında arama)
                ara: async (kanji) => (await cagir('GET', `/words?q=${encodeURIComponent(kanji)}&limit=50`)).data.words
                    .filter(w => w.kanji.includes(kanji))
            };
        },
        async gorselYukle(dosya, preset) {
            const fd = new FormData();
            fd.append('preset', preset);
            fd.append('image', new Blob([fs.readFileSync(dosya)], { type: 'image/png' }), 'x.png');
            return (await cagir('POST', '/uploads', fd)).data.key;
        },
        otomatikListe: async () => (await cagir('GET', '/stories')).data,
        hikayeOlustur: async (govde) => (await cagir('POST', '/stories', govde)).data.id,
        hikayeSil: (id) => cagir('DELETE', `/stories/${id}`)
    };
}

// O gün + seviye için otomatik hikâye zaten var mı? Panelden başlangıç saati erkene alınmış olabilir:
// başlangıç tutmasa da AYNI ANDA biten hikâye o günündür. Bitişi uzatılmış ÖNCEKİ günün hikâyesi
// o günün sanılmasın diye başlangıcın en fazla bir gün geride olması aranır.
const GUN_MS = 86400000;
const gununKaydi = (liste, seviye, baslangic) => liste.find(s => {
    if (s.source !== 'auto' || !s.levels.includes(seviye) || !s.startsAt) return false;
    const bas = Date.parse(s.startsAt), gun = baslangic.getTime();
    if (bas === gun) return true;
    return Boolean(s.expiresAt) && Date.parse(s.expiresAt) === gun + GUN_MS && bas > gun - GUN_MS;
});

module.exports = { istemci, gununKaydi };
