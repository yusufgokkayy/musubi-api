// Hikâye slayt şablonları: içerik (JSON) → HTML. Görsel dil ~/Belgeler/musubi-hikayeler/build.js
// ile aynı (31.10.2026'da canlıya çıkan 5 hikâye): 1080×1920, kenar ≥150 px, üst ≥250 px
// (9:19.5 ekranda kenarlar kırpılıyor, üstte ilerleme çubuğu var), Latin Inter, Japonca Noto Sans CJK JP.
//
// Şablonlar GENEL: "Kelime" hikâyesi de ileride LLM ile yazılıp onaylanan bilgi kartları da
// (Benzerlik, Farkı ne?, İstisna…) aynı türlerle çizilir. Bir slayt = { sablon, ...alanlar }.

const css = `
:root{--bg:#fff;--text:#141414;--text2:#3d3a3b;--muted:#8a8587;--line:#e6e2e4;--surface:#f4f2f3;--mark:#c6c1c4;--accent:#bc002d}
html.dark{--bg:#111013;--text:#f3f1f2;--text2:#c6c1c4;--muted:#8d8790;--line:#2f2b31;--surface:#1a181b;--mark:#4a454c;--accent:#ff6b85}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1920px;background:var(--bg);color:var(--text);
  font-family:"Inter","Noto Sans CJK JP",sans-serif;-webkit-font-smoothing:antialiased}
.jpf{font-family:"Noto Sans CJK JP",sans-serif}
.page{position:absolute;inset:0;padding:340px 150px 240px;display:flex;flex-direction:column;justify-content:center}
.tag{position:absolute;top:250px;left:150px;font-size:30px;font-weight:700;letter-spacing:.18em;color:var(--accent)}
.brand{position:absolute;bottom:150px;left:0;right:0;text-align:center;font-size:30px;font-weight:700;letter-spacing:.12em;color:var(--mark)}
h1{font-size:96px;line-height:1.15;font-weight:900;letter-spacing:-.01em}
h2{font-size:74px;line-height:1.2;font-weight:900}
p{font-size:46px;line-height:1.5;color:var(--text2);margin-top:36px}
.red{color:var(--accent)}
.word{line-height:1.1;font-weight:700;color:var(--accent);white-space:nowrap}
.kana{font-size:64px;font-weight:700;color:var(--text2);margin-top:24px}
.rom{font-size:40px;color:var(--muted);margin-top:10px;letter-spacing:.02em}
.chip{align-self:flex-start;font-size:30px;font-weight:700;letter-spacing:.12em;padding:10px 22px;border-radius:999px;background:var(--surface);color:var(--text2);margin-top:56px}
.meaning{font-size:96px;line-height:1.15;font-weight:900;margin-top:28px}
.sentence{font-size:68px;line-height:1.9;font-weight:700;line-break:strict;text-wrap:balance}
.sentence .u{white-space:nowrap}
.sentence rt{font-size:30px;font-weight:500;color:var(--muted);letter-spacing:0}
.sentence b{color:var(--accent)}
.sentence b rt{color:var(--accent)}
.trans{font-size:50px;line-height:1.45;color:var(--text2);margin-top:40px;padding-left:36px;border-left:8px solid var(--line)}
.rows{margin-top:56px;display:flex;flex-direction:column;gap:22px}
.row{display:flex;align-items:center;gap:36px;padding:32px 40px;border:2px solid var(--line);border-radius:32px}
.row .jp{font-size:64px;font-weight:700;min-width:200px;white-space:nowrap}
.row.dikey{flex-direction:column;align-items:flex-start;gap:12px}
.row .tx{display:flex;flex-direction:column}
.row .t{font-size:44px;font-weight:700}
.row .r{font-size:34px;color:var(--muted)}
.vs{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:56px}
.vs .col{padding:36px;border-radius:32px;background:var(--surface)}
.vs .lbl{font-size:30px;font-weight:700;letter-spacing:.12em;color:var(--muted)}
.vs .val{font-size:56px;font-weight:700;margin-top:14px;line-height:1.3}
.opts{margin-top:64px;display:flex;flex-direction:column;gap:24px}
.opt{display:flex;align-items:center;gap:32px;padding:34px 40px;border:3px solid var(--line);border-radius:32px;font-size:50px;font-weight:700}
.opt b{display:flex;align-items:center;justify-content:center;width:76px;height:76px;flex:none;border-radius:50%;background:var(--surface);color:var(--accent);font-size:40px}
.hint{margin-top:56px;font-size:36px;font-weight:700;color:var(--muted);letter-spacing:.04em}
.answer{align-self:flex-start;font-size:34px;font-weight:800;letter-spacing:.08em;color:var(--accent);margin-bottom:40px}
.note{margin-top:56px;padding:36px 40px;border-radius:32px;background:var(--surface);font-size:38px;line-height:1.5;color:var(--text2)}
.note b{color:var(--text)}
`;

const esc = (s) => String(s ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Veritabanındaki örnek cümle biçimi (seeds/furigana-merge.js): 東京[とうきょう]**駅[えき]**で…
// Kanji dizisi + [okunuş] → <ruby>, **…** → vurgulu hedef kelime. Önce kaçış, sonra işaretleme:
// köşeli parantez ve yıldız kaçıştan etkilenmez.
const KANJI = '\\u3400-\\u9fff\\uf900-\\ufaff々〆ヵヶ';
const rubyHtml = (s) => esc(s)
    // Veride (N1/N2'de 13 cümle) okunuş bazen kanjiden değil kelimenin TAMAMINDAN sonra gelir:
    // 若々しい[わかわかしい], 省エネ[しょうえね]. Kana eki okunuşun sonuyla eşleşiyorsa ruby yalnızca
    // kanjinin üstüne konur (若々[わかわか]しい); eşleşmezse okunuş bütün kelimenin üstüne konur.
    .replace(new RegExp(`([${KANJI}]+)([ぁ-ゖァ-ヺー]*)\\[([^\\]]+)\\]`, 'g'), (_, kanji, ek, okunus) => {
        const hira = ek.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
        if (!ek) return `<ruby>${kanji}<rt>${okunus}</rt></ruby>`;
        if (okunus.endsWith(hira) && okunus.length > hira.length) {
            return `<ruby>${kanji}<rt>${okunus.slice(0, -hira.length)}</rt></ruby>${ek}`;
        }
        return `<ruby>${kanji}${ek}<rt>${okunus}</rt></ruby>`;
    })
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

// Satır kırma: Japonca'da boşluk yok, tarayıcı her karakterden kırabiliyor ("覚|めました").
// Chrome'un word-break:auto-phrase'i ruby etiketleri araya girince ifadeyi tanıyamıyor.
// Bu yüzden cümle "birim"lere bölünür, birimler nowrap'tır, satır yalnızca birim aralarında kırılır:
//   - kanji (ya da kanji dizisi) + ardından gelen kana ve noktalama: 外の, 音で, 覚めました
//   - kanjiden önceki kana kendi birimidir (この); hiraganadan sonra gelen katakana yeni birim açar
//     (この|セーターを) ama kanjiye bitişikse ayrılmaz (排気ガス)
//   - hedef kelimenin (**…**) içi hiç bölünmez: 晩ご飯, お出かけ, ご存じ
// 10 karakteri geçen birim ekrana sığmaz: sondaki kanası sözcüklere ayrılır (シートベルトは|あなたの).
const BIRIM_SINIRI = 10;
const kanjiIle = new RegExp(`^[${KANJI}]`);
const gorunenMetin = (html) => html.replace(/<rt>.*?<\/rt>/g, '').replace(/<[^>]+>/g, '');
// Karakter cinsinden en: uzun okunuş kanjiden geniş olabilir (商標 + しょうひょう); rt 30 px, yazı 68 px
const en = (a) => Math.max([...a.metin].length, [...(a.html.match(/<rt>(.*?)<\/rt>/)?.[1] ?? '')].length * 30 / 68);
const sozcukAyirici = new Intl.Segmenter('ja', { granularity: 'word' });
// Öncekine yapışan parçalar: tek karakter (parçacık, noktalama) ve çekim/bağlama ekleri
const YAPISIK = /^(?:.|です|でし|でした|でしょう|ます|まし|ました|ませ|ません|ましょう|から|まで|より|ので|のに|ながら|たり|たら|ても|でも|には|では|とは|って|てい|いる|いま|いた|いて|ない|なかっ|かっ|かった|くて|なかった|ください|くださ|くれ|くれる|くれた|だけ|しか|ごろ|ほど|れる|られ|られる|せる|させ|する|して|した|しま|しまし|[、。！？」』）・]+)$/u;

// Sözcük ayırıcı yardımcı fiilleri yanlış yerden bölüyor (しま|いま|した): bunlar bütün alınır
const YARDIMCI = /(?=しま[いっ]|ござい|いらっしゃ|なっ[てた]|なりま|くださ|いただ|もら[えいっ]|できま|そうです)/;
// Uzun birimi en fazla BIRIM_SINIRI karakterlik gruplara ayırır: virgülden sonra, sözcük aralarında,
// sığmıyorsa çekim eklerinin ya da kanji dizisinin arasında. Noktalama hiçbir zaman satır başına düşmez.
const uzunBirim = (atomlar) => {
    const gruplar = [{ html: '', n: 0, virgul: false }];
    const koy = (html, metin, ayrilabilir, n = [...metin].length) => {
        let g = gruplar.at(-1);
        const noktalama = /^[、。！？」』）・ー]/.test(metin);
        if (g.n && !noktalama && (g.virgul || ayrilabilir || g.n + n > BIRIM_SINIRI)) {
            gruplar.push(g = { html: '', n: 0, virgul: false });
        }
        g.html += html;
        // Sondaki noktalama sınırı aşabilir (11. karakter ekrana sığıyor), yer saymaz
        g.n += noktalama && n === 1 ? 0 : n;
        g.virgul = metin.endsWith('、');
    };
    for (const a of atomlar) {
        // Kaçış (&amp;) taşıyan metin ve hedef kelime bölünmez
        if (!a.kana || a.vurgulu || /[&<]/.test(a.html)) { koy(a.html, a.metin, false, en(a)); continue; }
        let ilk = true; // ilk sözcük önündeki kanjiye aittir (okurigana)
        for (const parca of a.html.split(YARDIMCI)) {
            let yardimci = parca.search(YARDIMCI) === 0;
            for (const { segment } of sozcukAyirici.segment(parca)) {
                koy(segment, segment, yardimci || (!ilk && !YAPISIK.test(segment)));
                ilk = yardimci = false;
            }
        }
    }
    return gruplar.map(g => g.html);
};

function cumleHtml(s) {
    const birimler = []; // birim = [{ html, metin, kana, vurgulu }]
    let onceki = ''; // '' (cümle başı) | 'kanji' | 'kana' | 'katakana'
    const ekle = (atom, yeniBirim) => {
        if (yeniBirim || !birimler.length) birimler.push([]);
        birimler.at(-1).push(atom);
    };
    s.split('**').forEach((parca, i) => {
        const vurgulu = i % 2 === 1;
        if (!parca) return;
        const parcalar = rubyHtml(parca).split(new RegExp(`(<ruby>.*?</ruby>|[${KANJI}])`)).filter(Boolean)
            // hiragana → katakana geçişinden de böl (kaçış içeren metne dokunma)
            .flatMap(p => (p.startsWith('<ruby>') || p.includes('&') ? [p] : p.split(/(?<=[^ァ-ヺー])(?=[ァ-ヺ])/)));
        parcalar.forEach((p, j) => {
            const kanji = p.startsWith('<ruby>') || kanjiIle.test(p);
            const katakana = /^[ァ-ヺ]/.test(p);
            // Hedef kelimenin başı yeni birimdir; kanjiye bitişik kanji (市民**会館**) ve katakanaya
            // bitişik katakana bölünmez. Hedef kelimenin içi hiç bölünmez.
            const bitisik = (kanji && onceki === 'kanji') || (katakana && (onceki === 'kanji' || onceki === 'katakana'));
            const yeni = vurgulu ? j === 0 && !bitisik : (kanji || katakana) && !bitisik;
            ekle({ html: vurgulu ? `<b>${p}</b>` : p, metin: gorunenMetin(p), kana: !kanji, vurgulu }, yeni);
            onceki = kanji ? 'kanji' : /[ァ-ヺー]$/.test(p) ? 'katakana' : 'kana';
        });
    });
    const span = (html) => `<span class="u">${html}</span>`;
    // Birimler arasında açık kırılma noktası (<wbr>) şart: nowrap iki span yan yana geldiğinde
    // tarayıcı aralarında da kırmıyor (ölçüldü, cümle ekrandan taştı)
    return birimler.map(b => {
        if (b.reduce((n, a) => n + en(a), 0) <= BIRIM_SINIRI) return span(b.map(a => a.html).join(''));
        return uzunBirim(b).map(span).join('<wbr>');
    }).join('<wbr>');
}

// Kısa metinlerde satır içi vurgu: *kırmızı* (yalnızca bilgi kartları için)
const vurgu = (s) => esc(s).replace(/\*(.+?)\*/g, '<span class="red">$1</span>');

// Kelime uzadıkça yazı küçülür; satır kırılmaz (white-space:nowrap)
const kelimeBoyu = (w) => {
    const n = [...w].length;
    return n <= 2 ? 300 : n === 3 ? 240 : n === 4 ? 190 : n <= 6 ? 140 : 110;
};

const SABLONLAR = {
    // Kelime kartı: büyük kelime, okunuş, (romaji), tür, anlam
    kelime: (s) => `
        ${s.cevap ? `<div class="answer">${esc(s.cevap)}</div>` : ''}
        <div class="word jpf" style="font-size:${kelimeBoyu(s.kelime)}px">${esc(s.kelime)}</div>
        ${s.kana && s.kana !== s.kelime ? `<div class="kana jpf">${esc(s.kana)}</div>` : ''}
        ${s.romaji ? `<div class="rom">${esc(s.romaji)}</div>` : ''}
        ${s.tur ? `<div class="chip">${esc(s.tur.toLocaleUpperCase('tr'))}</div>` : ''}
        <div class="meaning">${esc(s.anlam)}</div>`,

    // Kendini sına: büyük kelime + şıklar; cevap bir SONRAKİ slaytta açılır (hikâye görsel,
    // gerçek düğme yok — dokunup geçmek "cevabı gör" olur)
    soru: (s) => `
        <div class="word jpf" style="font-size:${Math.min(kelimeBoyu(s.kelime), 220)}px">${esc(s.kelime)}</div>
        ${s.kana && s.kana !== s.kelime ? `<div class="kana jpf">${esc(s.kana)}</div>` : ''}
        <h2 style="margin-top:64px">${esc(s.soru)}</h2>
        <div class="opts">${s.secenekler.map((o, i) => `<div class="opt"><b>${'ABC'[i]}</b><span>${esc(o)}</span></div>`).join('')}</div>
        <div class="hint">${esc(s.ipucu || 'Cevap bir sonraki sayfada →')}</div>`,

    // Örnek cümle: furiganalı Japonca + çeviri
    ornek: (s) => `
        ${s.baslik ? `<h2 style="margin-bottom:56px">${vurgu(s.baslik)}</h2>` : ''}
        <div class="sentence jpf" lang="ja">${cumleHtml(s.jp)}</div>
        <div class="trans">${esc(s.ceviri)}</div>`,

    // Bilgi kartı başlığı: büyük glif (isteğe bağlı) + başlık + kısa giriş
    baslik: (s) => `
        ${s.glif ? `<div class="word jpf" style="font-size:${kelimeBoyu(s.glif)}px;margin-bottom:60px">${esc(s.glif)}</div>` : ''}
        <h1>${vurgu(s.baslik)}</h1>
        ${s.metin ? `<p>${vurgu(s.metin)}</p>` : ''}`,

    // Düz açıklama paragrafı (+ isteğe bağlı not kutusu)
    aciklama: (s) => `
        ${s.baslik ? `<h2>${vurgu(s.baslik)}</h2>` : ''}
        <p>${vurgu(s.metin)}</p>
        ${s.not ? `<div class="note">${vurgu(s.not)}</div>` : ''}`,

    // Satır listesi: [{ jp, okunus, anlam }]. Üç karakteri geçen kelime yandaki anlama biniyordu
    // (発展する): onlarda anlam kelimenin altına iner
    liste: (s) => `
        ${s.baslik ? `<h2>${vurgu(s.baslik)}</h2>` : ''}
        ${s.metin ? `<p>${vurgu(s.metin)}</p>` : ''}
        <div class="rows">${s.ogeler.map(o => `
            <div class="row${[...o.jp].length > 3 ? ' dikey' : ''}"><div class="jp jpf">${esc(o.jp)}</div>
            <div class="tx"><span class="t">${esc(o.anlam)}</span>${o.okunus ? `<span class="r jpf">${esc(o.okunus)}</span>` : ''}</div></div>`).join('')}
        </div>`,

    // İki sütunlu karşılaştırma: Türkçe ↔ Japonca, ya da は ↔ が
    karsilastirma: (s) => `
        ${s.baslik ? `<h2>${vurgu(s.baslik)}</h2>` : ''}
        <div class="vs">${s.sutunlar.map(c => `
            <div class="col"><div class="lbl">${esc(c.etiket)}</div><div class="val jpf">${esc(c.deger)}</div></div>`).join('')}
        </div>
        ${s.not ? `<div class="note">${vurgu(s.not)}</div>` : ''}`
};

const slaytHtml = (slayt, etiket, tema) => {
    const govde = SABLONLAR[slayt.sablon];
    if (!govde) throw new Error(`Bilinmeyen şablon: ${slayt.sablon}`);
    return `<!doctype html><html lang="tr" class="${tema === 'koyu' ? 'dark' : ''}"><head><meta charset="utf-8"><style>${css}</style></head>
<body><div class="tag">${esc(etiket)}</div><div class="page">${govde(slayt)}</div><div class="brand">musubi</div></body></html>`;
};

// Kapak: 512×512, uygulama daireye kırpar. Kırmızı zemin + beyaz glif (canlıdaki kapaklarla aynı dil)
const kapakHtml = ({ glif, zemin = '#bc002d', renk = '#fff' }) => {
    // Daireye kırpıldığında kenarlar gider: glif en fazla ~430 px genişlikte kalmalı
    const boy = Math.min(280, Math.floor(430 / [...glif].length));
    return `<!doctype html><html><head><meta charset="utf-8"><style>
*{margin:0;padding:0}html,body{width:512px;height:512px;background:${zemin}}
body{display:flex;align-items:center;justify-content:center;color:${renk};white-space:nowrap;
font-family:"Noto Sans CJK JP",sans-serif;font-weight:700;font-size:${boy}px;line-height:1}
</style></head><body>${esc(glif)}</body></html>`;
};

module.exports = { slaytHtml, kapakHtml, rubyHtml, cumleHtml, SABLONLAR };
