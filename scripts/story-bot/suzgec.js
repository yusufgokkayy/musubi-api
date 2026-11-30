// "Günün kelimesi" herkesin anasayfasında, bağlamı olmadan ve büyük yazıyla çıkar; kullanıcıların
// bir kısmı reşit değil. Ölüm, şiddet, suç, cinsellik, hakaret, savaş ve afet çağrışımlı kelimeler
// MÜFREDATTA kalır, yalnız hikâyeye seçilmez. Fazla elemek zararsız (aday bol), eksik elemek zararlı.
//
// Türkçe kökler KELİME BAŞINDAN eşleşir: düz arama "bölüm"ü ölüm, "alışkanlık"ı kan, "gölün"ü ölü
// sanıyordu. Yalnız anlam değil örnek cümle, şıklar ve kanji ailesi de denetlenir (30.11.2026:
// 毒 "zehir" ve 卑劣 "alçak, aşağılık" seçilmişti).
const KOKLER = [
    // ölüm
    'ölüm', 'ölmek', 'ölen', 'ölmüş', 'öldü', 'öldür', 'ölü(?!\\p{L})', 'ölüler', 'vefat', 'merhum', 'cenaze', 'mezar', 'ceset',
    'intihar', 'idam', 'yetim',
    // şiddet, suç, silah
    'cinayet', 'katil(?!\\p{L})', 'kan(?:lı|ama|adı)(?!\\p{L})', 'yarala', 'zehir', 'silah', 'tüfek', 'tabanca', 'nükleer', 'bomba', 'terör',
    'saldır', 'şiddet(?!l)', 'dövmek', 'işkence', 'vahşet', 'dehşet', 'tehdit', 'rehin', 'kurban', 'mağdur', 'suç', 'hırsız', 'soygun',
    'soymak', 'yağma', 'zimmet', 'dolandır', 'tutukla', 'gözaltı', 'hapis', 'hapse', 'cezaevi', 'mahk[uû]m', 'sanık', 'şüpheli', 'zanlı',
    'kelepçe', 'kumpas', 'komplo', 'ateş (?:et|aç)',
    'yumruk', 'tekme', 'ceza(?!p)', 'acımasız', 'zalim', 'feci(?!\\p{L})', 'tahribat', 'kırılıp', 'ordu(?!\\p{L})', 'askerî', 'askeri', 'asker(?!\\p{L})',
    // savaş, düşmanlık, ayrımcılık
    'savaş', 'düşman', 'esir', 'tutsak', 'işgal', 'çatışma', 'soykırım', 'köle', 'ırk(?!\\p{L}{4})', 'nefret',
    // cinsellik, madde
    'cinsel', 'seks', 'taciz', 'tecavüz', 'çıplak(?! ayak)', 'fuhuş', 'zina', 'kaçamak', 'uyuşturucu', 'sarhoş', 'ayyaş', 'alkol', 'içki', 'sigara', 'kumar',
    // hakaret
    'aşağılık', 'alçakça', 'aptal', 'budala', 'ahmak', 'salak', 'iğrenç', 'tiksin', 'hakaret', 'söv', 'küfür', 'küfret', 'lanet', 'uğursuz',
    'çirkin', 'şişman', 'kaba, sert',
    // afet, ağır hastalık, yıkım
    'deprem', 'tsunami', 'afet', 'felaket', 'facia', 'trajedi', 'yangın', 'boğul', 'kanser', 'tümör', 'felç', 'verem', 'salgın', 'otopsi',
    'iflas', 'boşan', 'kürtaj', 'sefalet', 'sefil'
];
const TR = new RegExp(`(?<!\\p{L})(?:${KOKLER.join('|')})`, 'u');

// Japoncadan: çeviri yumuşatılmış olsa bile kanjinin kendisi yeter. 必死 gibi masumlar da elenir.
const JP = /[死殺葬屍墓毒銃爆撃斬刑囚姦淫娼賭麻]|遺体|自殺|犯罪|犯人|犯す|暴力|乱暴|戦争|兵器|武器|テロ|誘拐|強盗|泥棒|虐待|奴隷|地獄|病気|癌|殴|拷問|処刑|全滅|墜落|沈没|残酷|危害|軍|裸|酔|浮気|不倫|離婚|地震|津波|火事|火災|災害/;

const metin = (s) => (s || '').toLocaleLowerCase('tr');
const hassasAnlam = (s) => TR.test(metin(s));

// Kelime (ve varsa örnek cümlesi) hikâyede gösterilebilir mi?
const uygunsuz = (w) =>
    JP.test(w.kanji) || hassasAnlam(w.meaningTr || w.meaning) ||
    JP.test((w.example || '')) || hassasAnlam(w.exampleTr);

// Yan yerde (şık, kanji ailesi) örnek cümle görünmez: yalnız kelime ve anlamı denetlenir
const uygunsuzAnlam = (w) => JP.test(w.kanji) || hassasAnlam(w.meaningTr || w.meaning);

module.exports = { uygunsuz, uygunsuzAnlam, hassasAnlam };
