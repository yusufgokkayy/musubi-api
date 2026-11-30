// scripts/story-bot: tarayıcı gerektirmeyen kısımlar (şablon işaretlemesi + kelime seçimi)
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { rubyHtml, cumleHtml, SABLONLAR } = require('../scripts/story-bot/sablonlar');
const { gununKaydi } = require('../scripts/story-bot/api');
const { gununKelimesi, gununHikayesi, diziKaynagi, uygunMu, secenekler, kanjiAilesi, okunusIpucu } = require('../scripts/story-bot/kelime');

describe('story-bot şablonları', () => {
    it('furigana: kanji dizisinin üstüne okunuş, **…** vurgu', () => {
        assert.equal(rubyHtml('東京[とうきょう]**駅[えき]**で'),
            '<ruby>東京<rt>とうきょう</rt></ruby><b><ruby>駅<rt>えき</rt></ruby></b>で');
    });

    it('furigana: okunuş kelimenin tamamından sonra gelirse ek ayrılır (若々しい, 省エネ)', () => {
        assert.equal(rubyHtml('若々しい[わかわかしい]'), '<ruby>若々<rt>わかわか</rt></ruby>しい');
        assert.equal(rubyHtml('省エネ[しょうえね]'), '<ruby>省<rt>しょう</rt></ruby>エネ');
        // Normal biçim etkilenmez: önceki kanjiler ve kana araya girmez
        assert.equal(rubyHtml('大学で勉強[べんきょう]'), '大学で<ruby>勉強<rt>べんきょう</rt></ruby>');
    });

    const birimler = (s) => cumleHtml(s).replace(/<rt>.*?<\/rt>/g, '').replace(/<\/?(ruby)>/g, '')
        .match(/<span class="u">.*?<\/span>(?=<wbr>|$)/g).map(u => u.replace(/<\/?span[^>]*>/g, ''));
    const duz = (s) => birimler(s).map(u => u.replace(/<\/?b>/g, ''));

    it('satır kırma birimleri: kanji + ardından gelen kana bölünmez (覚めました), vurgu korunur', () => {
        assert.deepEqual(birimler('外[そと]の**騒々しい[そうぞうしい]**音[おと]で目[め]が覚[さ]めました。'),
            ['外の', '<b>騒々</b><b>しい</b>', '音で', '目が', '覚めました。']);
    });

    it('satır kırma: hedef kelimenin içi bölünmez, bitişik kanji ayrılmaz', () => {
        assert.deepEqual(duz('今日[きょう]の**晩[ばん]ご飯[はん]**はカレーですよ。'), ['今日の', '晩ご飯は', 'カレーですよ。']);
        assert.deepEqual(duz('駅[えき]までの道[みち]を**ご存[ぞん]じ**ですか。'), ['駅までの', '道を', 'ご存じですか。']);
        assert.deepEqual(duz('市民[しみん]**会館[かいかん]**で会[あ]う。'), ['市民会館で', '会う。']);
    });

    it('satır kırma: katakana sözcük ve uzun kana bölünmez', () => {
        assert.deepEqual(duz('来週[らいしゅう]、市民[しみん]**会館[かいかん]**でコンサートが開[ひら]かれます。'),
            ['来週、', '市民会館で', 'コンサートが', '開かれます。']);
        assert.deepEqual(duz('**排気[はいき]ガス**が大気[たいき]を'), ['排気ガスが', '大気を']);
        assert.deepEqual(duz('シートベルトはあなたの**命[いのち]**を守[まも]ります。'), ['シートベルトは', 'あなたの', '命を', '守ります。']);
        assert.deepEqual(duz('このパンは**固[かた]**くなってしまいました。'), ['この', 'パンは', '固く', 'なって', 'しまいました。']);
    });

    it('satır kırma: hiçbir birim ekrana sığmayacak kadar uzun değil, noktalama satır başına düşmez', () => {
        for (const s of ['**お子[こ]さん**は何[なん]人[にん]いらっしゃいますか。', 'この建物[たてもの]は**元々[もともと]**小[しょう]学校[がっこう]だったそうです。',
            '支店[してん]の**営業[えいぎょう]成績[せいせき]**トップになった。', '先生[せんせい]に発音[はつおん]を**褒[ほ]め**られて、うれしかったです。']) {
            for (const u of duz(s)) {
                assert.ok([...u.replace(/[、。]/g, '')].length <= 11, u);
                assert.ok(!/^[、。！？」ー]/.test(u), u);
            }
            assert.equal(duz(s).join(''), s.replace(/\[[^\]]*\]|\*\*/g, ''), 'metin aynen korunur');
        }
    });

    it('liste: üç karakteri geçen kelimede anlam alta iner', () => {
        const html = SABLONLAR.liste({ ogeler: [{ jp: '発音', anlam: 'a' }, { jp: '図書館', anlam: 'b' }, { jp: '発展する', anlam: 'c' }] });
        assert.deepEqual(html.match(/class="row[^"]*"/g).map(c => c.includes('dikey')).slice(1), [false, false, true]);
    });

    it('HTML kaçışı: veri içindeki < > & işaretlemeye dönüşmez', () => {
        assert.equal(rubyHtml('<b>&'), '&lt;b&gt;&amp;');
        assert.ok(!SABLONLAR.kelime({ kelime: '<x>', anlam: 'a' }).includes('<x>'));
    });
});

describe('story-bot kelime seçimi', () => {
    const kelime = (kanji, i, ek = {}) => ({
        kanji, kana: 'か' + i, romaji: 'ka', type: 'isim', meaningTr: 'a' + 'bcdefghijklmnoprstuvyzabcdefghijklmnopr'[i] + i, frequencyRank: i,
        exampleFurigana: `${kanji}[か]です。`, exampleTr: 'Bu.', ...ek
    });
    const liste = Array.from({ length: 40 }, (_, i) => kelime('字' + String.fromCharCode(0x4e00 + i), i));

    const gun = (g) => new Date(Date.UTC(2026, 10, 30) + g * 864e5).toISOString().slice(0, 10);

    it('aynı tarih aynı kelime; girdi sırası sonucu değiştirmez', async () => {
        const a = await gununKelimesi(diziKaynagi(liste), gun(0));
        assert.equal((await gununKelimesi(diziKaynagi([...liste].reverse()), gun(0))).w.kanji, a.w.kanji);
    });

    it('uygun olmayan kelimeler sırayı kaydırmaz: her sayfanın uygunları bitmeden tekrar yok', async () => {
        // 350 kelime = 3 tam sayfa (yarım sayfa döngü dışı); üçte ikisi uygunsuz (gerçek N1 oranına yakın). Eski yöntem burada tekrarlıyordu.
        const buyuk = Array.from({ length: 350 }, (_, i) =>
            kelime('語' + String.fromCharCode(0x5000 + i), i, i % 3 ? { exampleTr: '' } : {}));
        const sayfaBasi = [0, 1, 2].map(p => buyuk.slice(p * 100, p * 100 + 100).filter(uygunMu).length);
        const guvenli = Math.min(...sayfaBasi) * 3;
        const gorulen = new Set();
        for (let g = 0; g < guvenli; g++) gorulen.add((await gununKelimesi(diziKaynagi(buyuk), gun(g))).w.kanji);
        assert.equal(gorulen.size, guvenli);
    });

    it('uzun cümleli, örneksiz, kalıp, kanasız ve hassas kelimeler seçilmez', () => {
        for (const w of [
            kelime('長文', 1, { exampleFurigana: '字'.repeat(30) }),
            kelime('無例', 2, { exampleTr: '' }),
            kelime('型型', 3, { type: 'kalıp' }),
            kelime('これ', 4),
            kelime('来〜', 6),
            kelime('死亡', 5)
        ]) assert.equal(uygunMu(w), false, w.kanji);
        assert.equal(uygunMu(liste[0]), true);
    });

    it('az istek: yalnızca tek sayfa çekilir', async () => {
        let bakilan = 0;
        const kaynak = diziKaynagi(liste);
        await gununKelimesi({ ...kaynak, sayfa: (i) => { bakilan++; return kaynak.sayfa(i); } }, gun(0));
        assert.equal(bakilan, 1);
    });

    it('şıklar: doğru cevap tam bir kez, iki farklı çeldirici; harf doğru şıkkı gösterir', () => {
        const w = liste[3];
        const sik = secenekler(w, liste, '2026-11-26');
        assert.equal(sik.secenekler.length, 3);
        assert.equal(new Set(sik.secenekler).size, 3);
        assert.equal(sik.secenekler['ABC'.indexOf(sik.harf)], w.meaningTr);
        assert.deepEqual(secenekler(w, liste, '2026-11-26'), sik, 'aynı gün aynı şıklar');
    });

    it('şıklar: iki çeldirici aynı ya da ortak anlamlı olamaz (01.12.2026 無邪気: iki kez "alçakgönüllü")', () => {
        const k = (kanji, meaningTr, meaning) => ({ kanji, meaningTr, meaning, type: 'na-sıfat' });
        const w = k('無邪気', 'saf, masum', 'innocent');
        const havuz = [
            k('謙虚', 'alçakgönüllü', 'humble'), k('質素', 'alçakgönüllü', 'frugal, humble'),   // birebir aynı
            k('a', 'kibirli; gösterişli', 'arrogant'), k('b', 'Gösterişli, süslü', 'showy'), // ortak parça
            k('c', 'mütevazı', 'humble (person)')                                       // İngilizcesi ortak
        ];
        for (let g = 1; g <= 28; g++) {
            const { secenekler: o } = secenekler(w, havuz, `2026-12-${String(g).padStart(2, '0')}`);
            // Havuzda yalnız iki ayrı anlam var: şıklarda her birinden tam bir tane olmalı
            const gosteris = o.filter(m => /gösteri/i.test(m)).length;
            const tevazu = o.filter(m => ['alçakgönüllü', 'mütevazı'].includes(m)).length;
            assert.deepEqual([o.length, gosteris, tevazu], [3, 1, 1], o.join(' | '));
        }
    });

    it('şıklar: çeldirici doğru cevapla ortak anlam taşıyamaz, kısaltmada görünmese bile', () => {
        const k = (kanji, meaningTr, meaning = kanji) => ({ kanji, meaningTr, meaning, type: 'isim' });
        const w = k('維持', 'sürdürme, koruma');
        const havuz = [k('保護', 'koruma, himaye'), k('x', 'bakım ve onarım işlerinin tümü, sürdürme'),
            k('継続', 'devam ettirme', 'to 維持'), k('y', 'sürdürme (iş)'), k('伝統', 'gelenek'), k('条件', 'şart')];
        for (let g = 1; g <= 28; g++) {
            const { secenekler: o } = secenekler(w, havuz, `2026-12-${String(g).padStart(2, '0')}`);
            assert.deepEqual([...o].sort(), ['gelenek', 'sürdürme, koruma', 'şart'].sort());
        }
        assert.equal(secenekler(w, havuz.slice(0, 5), '2026-12-01'), null, 'iki ayrı çeldirici yoksa soru yok');
    });

    it('şıklar: yalnız aynı türden; sıfat türleri birbirine şık olabilir, yoksa soru yok', () => {
        const k = (kanji, meaningTr, type) => ({ kanji, meaningTr, meaning: kanji, type });
        const w = k('a', 'korkunç', 'i-sıfat');
        const isimler = Array.from({ length: 12 }, (_, i) => k('i' + i, 'masa' + i, 'isim'));
        assert.equal(secenekler(w, [...isimler, k('b', 'mavi', 'i-sıfat')], '2026-12-01'), null);
        for (let g = 1; g <= 20; g++) {
            const { secenekler: o } = secenekler(w, [...isimler, k('b', 'mavi', 'i-sıfat'), k('c', 'sakin', 'na-sıfat')], `2026-12-${String(g).padStart(2, '0')}`);
            assert.deepEqual([...o].sort(), ['korkunç', 'mavi', 'sakin']);
        }
    });

    it('şıklar: ek, sayaç ve tuvalet şık olmaz; benzer sözcükler olur', () => {
        const k = (kanji, meaningTr) => ({ kanji, meaningTr, meaning: kanji, type: 'isim' });
        const w = k('a', 'gezme');
        const kotu = ['bir …', 'her bir ... yani', 'her (ön ek)', 'gibi (son ek)', 'adet (giysi sayacı)', 'Tuvalet, hela', 'hela'].map((m, i) => k('k' + i, m));
        kotu.push(k('〜様', 'sayın'));
        for (let g = 1; g <= 28; g++) {
            const { secenekler: o } = secenekler(w, [...kotu, k('b', 'helal gıda'), k('c', 'sayaç')], `2026-12-${String(g).padStart(2, '0')}`);
            assert.deepEqual([...o].sort(), ['gezme', 'helal gıda', 'sayaç']);
        }
    });

    it('şıklar: günün sayfasında aynı türden çeldirici yoksa komşu sayfalara bakılır, sınırlı sayıda', async () => {
        const cok = Array.from({ length: 1000 }, (_, i) => ({
            ...kelime('語' + String.fromCharCode(0x5000 + i), 1), frequencyRank: i, type: 'isim', meaningTr: 'ad' + i, meaning: 'n' + i
        }));
        const t = gun(0);
        const { w, sayfaNo } = await gununKelimesi(diziKaynagi(cok), t);
        const dene = async (uzaklik) => {
            const s = cok.map(x => (x.kanji === w.kanji ? { ...x, type: 'zarf' } : x));
            for (const j of [1, 2]) s[((sayfaNo + uzaklik) % 10) * 100 + j] = { ...s[((sayfaNo + uzaklik) % 10) * 100 + j], type: 'zarf' };
            const { hikaye } = await gununHikayesi(diziKaynagi(s), t, 'N5');
            return hikaye.slaytlar.some(x => x.sablon === 'soru');
        };
        assert.equal(await dene(1), true);
        assert.equal(await dene(6), true);
        assert.equal(await dene(8), false, 'istek sınırı: altı ek sayfadan ötesine bakılmaz');
    });

    it('kanji ailesi: aynı kanjili, en fazla bir üst seviyeden; kendisi hariç', async () => {
        const tum = [
            { kanji: '学期', kana: 'がっき', jlptLevel: 'N3', meaningTr: 'dönem' },
            { kanji: '学校', kana: 'がっこう', jlptLevel: 'N5', meaningTr: 'okul' },
            { kanji: '学問', kana: 'がくもん', jlptLevel: 'N1', meaningTr: 'ilim' },
            { kanji: '期待', kana: 'きたい', jlptLevel: 'N2', meaningTr: 'beklenti' }
        ];
        const aile = await kanjiAilesi(tum[0], async (k) => tum.filter(w => w.kanji.includes(k)), 'N3');
        assert.deepEqual(aile.kelimeler.map(w => w.kanji), ['学校', '期待'], 'N1 (iki üst) girmez, kendisi girmez');
    });

    it('okunuş ipucu: yalnızca っ + ünsüz; uzun ses ipucu yok (場合, 湖 yanlış çıkıyordu)', () => {
        assert.match(okunusIpucu({ kana: 'がっき', romaji: 'gakki' }, 'N3').baslik, /っ/);
        for (const kana of ['ばあい', 'みずうみ', 'ものおと', 'おおきい', 'おもう', 'あっ']) {
            assert.equal(okunusIpucu({ kana }, 'N4'), null, kana);
        }
        assert.equal(okunusIpucu({ kana: 'がっき' }, 'N2'), null, 'N2-N1 ipucu yok');
    });
});

describe('story-bot aynı gün kontrolü', () => {
    const gun = new Date('2026-12-01T00:00:00+03:00');
    const s = (bas, bit, ek) => ({ id: 1, source: 'auto', levels: ['N2'], startsAt: bas && new Date(bas).toISOString(), expiresAt: bit && new Date(bit).toISOString(), ...ek });
    const G = '2026-12-01T00:00:00+03:00', B = '2026-12-02T00:00:00+03:00';

    it('aynı günün hikâyesini tanır; panelden saati erkene ya da geriye alınmış olsa da', () => {
        for (const x of [s(G, B), s('2026-11-30T20:25:00+03:00', B), s('2026-12-01T09:00:00+03:00', B), s(G, null)]) {
            assert.ok(gununKaydi([x], 'N2', gun), JSON.stringify(x));
        }
    });

    it('başka gün, başka seviye, elle eklenen ve bitişi uzatılmış önceki gün sayılmaz', () => {
        for (const x of [
            s('2026-11-30T00:00:00+03:00', G), s(B, '2026-12-03T00:00:00+03:00'), s('2026-11-30T00:00:00+03:00', B),
            s(G, B, { levels: ['N3'] }), s(G, B, { source: 'manual' }), s(null, B)
        ]) assert.equal(gununKaydi([x], 'N2', gun), undefined, JSON.stringify(x));
    });
});

describe('story-bot planı', () => {
    const { hedefGunler, eksikler, gunBaslangici } = require('../scripts/story-bot/plan');
    const an = (s) => Date.parse(s);
    const SEV = ['N5', 'N4', 'N3', 'N2', 'N1'];
    const kayit = (tarih, seviye, ek) => ({
        source: 'auto', levels: [seviye], isActive: false, startsAt: gunBaslangici(tarih).toISOString(),
        expiresAt: new Date(gunBaslangici(tarih).getTime() + 864e5).toISOString(), ...ek
    });

    it('bugün, yarın, öbür gün; gün İstanbul saatine göre', () => {
        assert.deepEqual(hedefGunler(an('2026-12-01T15:00:00+03:00')), ['2026-12-01', '2026-12-02', '2026-12-03']);
        // UTC'de hâlâ 1 Aralık ama İstanbul'da 2 Aralık
        assert.deepEqual(hedefGunler(an('2026-12-01T22:30:00Z')), ['2026-12-02', '2026-12-03', '2026-12-04']);
        assert.deepEqual(hedefGunler(an('2026-12-31T09:00:00+03:00')), ['2026-12-31', '2027-01-01', '2027-01-02']);
    });

    it('bitmesine iki saatten az kalan güne üretilmez', () => {
        assert.equal(hedefGunler(an('2026-12-01T22:00:00+03:00'))[0], '2026-12-01');
        assert.deepEqual(hedefGunler(an('2026-12-01T22:00:01+03:00')), ['2026-12-02', '2026-12-03']);
    });

    it('yalnızca eksikler, yakın günden uzağa; taslak da var sayılır', () => {
        const liste = [...SEV.map(s => kayit('2026-12-01', s)), kayit('2026-12-02', 'N5'), kayit('2026-12-02', 'N2', { isActive: true })];
        assert.deepEqual(eksikler(liste, ['2026-12-01', '2026-12-02', '2026-12-03'], SEV), [
            { tarih: '2026-12-02', seviyeler: ['N4', 'N3', 'N1'] }, { tarih: '2026-12-03', seviyeler: SEV }
        ]);
        assert.deepEqual(eksikler(SEV.map(s => kayit('2026-12-01', s)), ['2026-12-01'], SEV), []);
    });

    it('14 saat geciken ve bir gün hiç gelmeyen tetikte hiçbir gün hikâyesiz kalmaz', () => {
        // Her gün 4 tetik (00:17, 06:17… UTC), hepsi 14 saat gecikmeli; 5. günün tetikleri hiç gelmiyor
        const liste = [], ilk = an('2026-12-01T00:17:00Z'), bosKalan = [];
        const tetikler = Array.from({ length: 12 * 4 }, (_, i) => ilk + i * 6 * 36e5).filter((_, i) => Math.floor(i / 4) !== 4).map(t => t + 14 * 36e5);
        const calis = (t) => eksikler(liste, hedefGunler(t), SEV).forEach(g => g.seviyeler.forEach(s => liste.push({ ...kayit(g.tarih, s), uretim: t })));
        tetikler.forEach(calis);
        for (let g = 2; g <= 12; g++) {
            const gun = `2026-12-${String(g).padStart(2, '0')}`;
            for (const s of SEV) {
                const k = liste.filter(x => x.startsAt === gunBaslangici(gun).toISOString() && x.levels[0] === s);
                if (k.length !== 1 || k[0].uretim > gunBaslangici(gun).getTime()) bosKalan.push(`${gun} ${s}`);
            }
        }
        assert.deepEqual(bosKalan, [], 'her gün başlamadan önce tam bir kez üretilmiş olmalı');
    });
});

describe('story-bot süzgeci', () => {
    const { hassasAnlam, uygunsuz } = require('../scripts/story-bot/suzgec');

    it('rahatsız edici anlamları eler', () => {
        for (const a of ['zehir', 'alçak, aşağılık', 'ölüm (resmî, kaza vb.)', 'vefat etmek, ölmek', 'silah', 'savaş, mücadele', 'hırsız',
            'deprem', 'sarhoş olmak', 'ırk', 'aptal, salak', 'İntihar', 'çıplak, çıplaklık', 'boşanma', 'yumruklamak, vurmak', 'ceza', 'içki, alkol; sake', 'ordu, askerî kuvvet']) assert.ok(hassasAnlam(a), a);
    });

    it('içinde benzer harfler geçen masum anlamlara dokunmaz', () => {
        for (const a of ['bölüm, departman', 'alışkanlık, huy', 'gölün kıyısı', 'ölçü', 'ölçek', 'bölünme', 'soğukkanlı, sakin',
            'alçak, düşük; kısa (boy)', 'alçakgönüllü', 'farklı', 'taşınmak', 'sıcakkanlı', 'kırk', 'şiddetli yağmur', 'çalışırken', 'katılmak', 'acı, baharatlı', 'içten', 'askıya almak'])
            assert.ok(!hassasAnlam(a), a);
    });

    it('anlamı masum ama örnek cümlesi rahatsız edici kelime de elenir', () => {
        const w = { kanji: '動機', meaningTr: 'sebep, güdü', example: '', exampleTr: 'Polis, suçun işlenme sebebini araştırıyor.' };
        assert.ok(uygunsuz(w));
        assert.ok(!uygunsuz({ ...w, exampleTr: 'Japonca öğrenme sebebim animeler.' }));
    });

    it('şıklarda ve kanji ailesinde de görünmez', async () => {
        const k = (kanji, meaningTr, ek) => ({ kanji, kana: 'か', type: 'isim', meaningTr, jlptLevel: 'N5', ...ek });
        const w = k('木材', 'kereste');
        // 20 gün × 12 kötü adaya karşı 2 iyi: kural kalkarsa kötülerden biri mutlaka seçilir
        const havuz = [w, k('椅子', 'sandalye'), k('机', 'masa'),
            ...Array.from({ length: 12 }, (_, i) => k('毒' + i, ['zehir', 'silah', 'suçlu', 'savaş'][i % 4] + ' ' + i))];
        for (let g = 1; g <= 20; g++) {
            const sik = secenekler(w, havuz, `2026-12-${String(g).padStart(2, '0')}`);
            assert.deepEqual([...sik.secenekler].sort(), ['kereste', 'masa', 'sandalye']);
        }
        const aile = await kanjiAilesi(w, async () => [k('木刀', 'silah'), k('木曜日', 'perşembe')], 'N5');
        assert.deepEqual(aile.kelimeler.map(x => x.kanji), ['木曜日']);
    });
});
