// /api/story-bot: hikâye botunun anahtarlı, dar yetkili kapısı.
// In-memory MongoDB; gerçek DB'ye, depolamaya ve internete dokunmaz.
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const sharp = require('sharp');
const jwt = require('jsonwebtoken');
const { MongoMemoryServer } = require('mongodb-memory-server');

const ANAHTAR = crypto.randomBytes(32).toString('hex');
const GUN = 24 * 3600 * 1000;
let mongod, server, BASE, dizin, Story, Word, User;

const startMemoryServer = () => MongoMemoryServer.create().catch(() => {
    process.env.MONGOMS_DISTRO = 'ubuntu-22.04';
    return MongoMemoryServer.create();
});

const cagir = async (method, yol, { body, anahtar = ANAHTAR } = {}) => {
    const form = body instanceof FormData;
    const res = await fetch(BASE + yol, {
        method,
        headers: {
            ...(anahtar && { Authorization: `Bearer ${anahtar}` }),
            ...(body && !form && { 'Content-Type': 'application/json' })
        },
        body: form ? body : body && JSON.stringify(body)
    });
    return { status: res.status, json: await res.json().catch(() => ({})) };
};
const bot = (method, yol, ops) => cagir(method, '/api/story-bot' + yol, ops);

const key = (klasor, harf = 'a') => `${klasor}/${harf.repeat(32)}.webp`;
const iso = (ms) => new Date(Date.now() + ms).toISOString();
const govde = (ek = {}) => ({
    title: 'kelime', coverKey: key('story-covers'), slides: [{ imageKey: key('stories'), darkImageKey: key('stories', 'b') }],
    levels: ['N5'], startsAt: iso(3600e3), expiresAt: iso(GUN), ...ek
});
const elleHikaye = (ek = {}) => Story.create({
    title: 'alfabeler', coverKey: key('story-covers', 'c'), slides: [{ imageKey: key('stories', 'd') }], ...ek
});
const gorsel = async (preset) => {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: crypto.randomBytes(1)[0] % 2 ? 'red' : 'blue' } }).png().toBuffer();
    const fd = new FormData();
    if (preset) fd.append('preset', preset);
    fd.append('image', new Blob([png]), 'x.png');
    return fd;
};

describe('hikâye botu anahtarı', () => {
    before(async () => {
        dizin = await fs.mkdtemp(path.join(os.tmpdir(), 'musubi-bot-test-'));
        process.env.UPLOAD_DIR = dizin;
        process.env.NODE_ENV = 'test';
        process.env.CLIENT_URL = 'http://localhost:5000';
        process.env.JWT_SECRET = 'test-jwt-secret';
        process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
        mongod = await startMemoryServer();
        const app = require('../app');
        [Story, Word, User] = ['Story', 'Word', 'User'].map(m => require('../models/' + m));
        await mongoose.connect(mongod.getUri('bot'));
        server = app.listen(0);
        BASE = `http://127.0.0.1:${server.address().port}`;
        await Word.create({ kanji: '水', kana: 'みず', romaji: 'mizu', meaning: 'water', meaningTr: 'su', type: 'isim', jlptLevel: 'N5', isCore: true, frequencyRank: 1 });
    });
    after(async () => {
        server?.close();
        await mongoose.disconnect();
        await mongod?.stop();
        await fs.rm(dizin, { recursive: true, force: true });
    });
    beforeEach(async () => {
        process.env.STORY_BOT_TOKEN = ANAHTAR;
        await Story.deleteMany({});
    });

    const UCLAR = [['GET', '/words'], ['POST', '/uploads'], ['GET', '/stories'], ['POST', '/stories'], ['DELETE', '/stories/64b000000000000000000000']];

    describe('kapı', () => {
        it('anahtar tanımlı değilse ya da kısaysa bütün uçlar 404', async () => {
            for (const deger of ['', '   ', 'kisa-anahtar', 'x'.repeat(31)]) {
                process.env.STORY_BOT_TOKEN = deger;
                for (const [m, y] of UCLAR) assert.equal((await bot(m, y, { anahtar: deger || 'x' })).status, 404, `${m} ${y} (${deger})`);
            }
            delete process.env.STORY_BOT_TOKEN;
            for (const [m, y] of UCLAR) assert.equal((await bot(m, y, { anahtar: 'undefined' })).status, 404);
        });

        it('anahtarsız ve yanlış anahtarla bütün uçlar 401', async () => {
            for (const [m, y] of UCLAR) {
                for (const anahtar of [null, 'yanlis', ANAHTAR.slice(0, -1), ANAHTAR + '0', ANAHTAR.toUpperCase()]) {
                    assert.equal((await bot(m, y, { anahtar })).status, 401, `${m} ${y}`);
                }
            }
        });

        it('anahtar yalnızca Bearer başlığında kabul edilir', async () => {
            assert.equal((await bot('GET', `/stories?token=${ANAHTAR}`, { anahtar: null })).status, 401);
            const res = await fetch(BASE + '/api/story-bot/stories', { headers: { Authorization: ANAHTAR } });
            assert.equal(res.status, 401);
        });

        it('sunucudaki değerin kenar boşluğu/satır sonu sorun çıkarmaz', async () => {
            process.env.STORY_BOT_TOKEN = ` ${ANAHTAR}\n`;
            assert.equal((await bot('GET', '/stories')).status, 200);
        });

        it('anahtar değişince eskisi hemen geçersiz', async () => {
            process.env.STORY_BOT_TOKEN = 'y'.repeat(64);
            assert.equal((await bot('GET', '/stories')).status, 401);
        });

        it('bot anahtarı kullanıcı ve admin uçlarını AÇMAZ', async () => {
            const id = (await elleHikaye())._id;
            for (const [m, y] of [
                ['GET', '/api/words'], ['GET', '/api/stories'], ['GET', '/api/stories/admin'], ['POST', '/api/stories'],
                ['PUT', `/api/stories/${id}`], ['DELETE', `/api/stories/${id}`], ['PUT', '/api/stories/order'],
                ['POST', '/api/uploads'], ['DELETE', '/api/uploads?key=' + key('stories')], ['GET', '/api/home'], ['GET', '/api/auth/me']
            ]) {
                const { status } = await cagir(m, y, { body: m === 'GET' || m === 'DELETE' ? undefined : {} });
                assert.ok([401, 404].includes(status), `${m} ${y} → ${status}`);
            }
            assert.ok(await Story.exists({ _id: id }));
        });

        it('admin oturumu bot uçlarını açmaz', async () => {
            const admin = await User.create({ name: 'A', surname: 'B', email: 'a@example.com', password: 'Testsifre123!', isEmailVerified: true, role: 'admin' });
            const token = jwt.sign({ id: admin._id }, process.env.JWT_SECRET);
            assert.equal((await bot('GET', '/stories', { anahtar: token })).status, 401);
        });

        it('listede olmayan işlemler yok: güncelleme, sıralama, görsel silme', async () => {
            const id = (await elleHikaye())._id;
            for (const [m, y] of [['PUT', `/stories/${id}`], ['PUT', '/stories/order'], ['DELETE', '/uploads?key=' + key('stories')], ['GET', '/stories/admin'], ['GET', '/users']]) {
                assert.equal((await bot(m, y, m === 'PUT' ? { body: {} } : {})).status, 404, `${m} ${y}`);
            }
        });
    });

    it('kelimeleri okur', async () => {
        const { status, json } = await bot('GET', '/words?jlptLevel=N5&limit=100&page=1');
        assert.equal(status, 200);
        assert.equal(json.data.total, 1);
        assert.equal(json.data.words[0].kanji, '水');
    });

    it('yalnız hikâye görseli yükler', async () => {
        const iyi = await bot('POST', '/uploads', { body: await gorsel('storyCover') });
        assert.equal(iyi.status, 201);
        assert.match(iyi.json.data.key, /^story-covers\/[a-f0-9]{32}\.webp$/);
        for (const p of ['word', '../x', null]) assert.equal((await bot('POST', '/uploads', { body: await gorsel(p) })).status, 400, String(p));
        const fd = new FormData();
        fd.append('preset', 'story');
        fd.append('image', new Blob(['<svg/>']), 'x.png');
        assert.equal((await bot('POST', '/uploads', { body: fd })).status, 400);
    });

    it('listede yalnız otomatik hikâyeler var', async () => {
        await elleHikaye();
        const { json: { data: { id } } } = await bot('POST', '/stories', { body: govde() });
        const { json } = await bot('GET', '/stories');
        assert.deepEqual(json.data.map(s => s.id), [id]);
        assert.equal(json.data[0].source, 'auto');
        assert.deepEqual(json.data[0].levels, ['N5']);
    });

    describe('hikâye ekleme', () => {
        it('source her zaman auto; sabitleme ve sıra gövdeden alınmaz', async () => {
            const { status, json } = await bot('POST', '/stories', { body: govde({ source: 'manual', isPinned: true, order: -999, createdBy: '64b000000000000000000000' }) });
            assert.equal(status, 201);
            const s = await Story.findById(json.data.id).lean();
            assert.equal(s.source, 'auto');
            assert.equal(s.isPinned, false);
            assert.notEqual(s.order, -999);
            assert.equal(s.createdBy, undefined);
            assert.equal(s.slides[0].darkImageKey, key('stories', 'b'));
        });

        it('taslak yüklenebilir', async () => {
            const { json } = await bot('POST', '/stories', { body: govde({ isActive: false }) });
            assert.equal((await Story.findById(json.data.id)).isActive, false);
        });

        const REDLER = {
            'gövde yok': null,
            'başlık yok': govde({ title: undefined }),
            'başlık uzun': govde({ title: 'x'.repeat(25) }),
            'bitiş yok': govde({ expiresAt: undefined }),
            'bitiş null (süresiz)': govde({ expiresAt: null }),
            'başlangıç yok': govde({ startsAt: undefined }),
            'bozuk tarih': govde({ expiresAt: 'yarın' }),
            'sayı tarih': govde({ expiresAt: Date.now() + GUN }),
            'bitiş geçmişte': govde({ startsAt: iso(-2 * GUN), expiresAt: iso(-GUN) }),
            'bitiş başlangıçtan önce': govde({ startsAt: iso(2 * GUN), expiresAt: iso(GUN) }),
            '8 günden uzun': govde({ startsAt: iso(0), expiresAt: iso(9 * GUN) }),
            '30 günden ileri': govde({ startsAt: iso(31 * GUN), expiresAt: iso(32 * GUN) }),
            'kapak kelime klasöründen': govde({ coverKey: key('words') }),
            'kapak dizin dışı': govde({ coverKey: '../../.env' }),
            'koyu kapak kelime klasöründen': govde({ coverDarkKey: key('words') }),
            'slayt kelime klasöründen': govde({ slides: [{ imageKey: key('words') }] }),
            'koyu slayt kelime klasöründen': govde({ slides: [{ imageKey: key('stories'), darkImageKey: key('words') }] }),
            'slayt yok': govde({ slides: [] }),
            'slayt null': govde({ slides: [null] }),
            '11 slayt': govde({ slides: Array(11).fill({ imageKey: key('stories') }) }),
            'geçersiz seviye': govde({ levels: ['N6'] })
        };
        for (const [ad, body] of Object.entries(REDLER)) {
            it(`reddeder: ${ad}`, async () => {
                assert.equal((await bot('POST', '/stories', { body: body ?? undefined })).status, 400);
                assert.equal(await Story.countDocuments(), 0);
            });
        }

        it('yayındaki otomatik hikâye 50 ile sınırlı; süresi dolan ve elle eklenen sayılmaz', async () => {
            const ortak = { title: 'x', coverKey: key('story-covers'), slides: [{ imageKey: key('stories') }] };
            await Story.insertMany([
                ...Array.from({ length: 49 }, () => ({ ...ortak, source: 'auto', expiresAt: new Date(Date.now() + GUN) })),
                ...Array.from({ length: 10 }, () => ({ ...ortak, source: 'auto', expiresAt: new Date(Date.now() - GUN) })),
                ...Array.from({ length: 10 }, () => ortak)
            ]);
            assert.equal((await bot('POST', '/stories', { body: govde() })).status, 201);
            assert.equal((await bot('POST', '/stories', { body: govde() })).status, 409);
        });
    });

    describe('hikâye silme', () => {
        it('süresi dolmuş otomatik hikâyeyi siler', async () => {
            const s = await elleHikaye({ source: 'auto', expiresAt: new Date(Date.now() - 1000) });
            assert.equal((await bot('DELETE', `/stories/${s._id}`)).status, 200);
            assert.equal(await Story.countDocuments(), 0);
        });

        it('elle eklenene, yayındakine ve süresize dokunamaz', async () => {
            const korunanlar = [
                await elleHikaye(),
                await elleHikaye({ expiresAt: new Date(Date.now() - 1000) }),
                await elleHikaye({ isPinned: true, source: 'manual' }),
                await elleHikaye({ source: 'auto', expiresAt: new Date(Date.now() + GUN) }),
                await elleHikaye({ source: 'auto', expiresAt: null })
            ];
            for (const s of korunanlar) assert.equal((await bot('DELETE', `/stories/${s._id}`)).status, 404);
            assert.equal(await Story.countDocuments(), korunanlar.length);
            assert.equal((await bot('DELETE', '/stories/bozuk-id')).status, 400);
        });

        it('elle eklenen hikâyenin görselini kullanan otomatik hikâye silinince görsel kalır', async () => {
            const { json: { data: { key: k } } } = await bot('POST', '/uploads', { body: await gorsel('story') });
            await elleHikaye({ slides: [{ imageKey: k }] });
            const s = await elleHikaye({ source: 'auto', slides: [{ imageKey: k }], expiresAt: new Date(Date.now() - 1000) });
            assert.equal((await bot('DELETE', `/stories/${s._id}`)).status, 200);
            await fs.access(path.join(dizin, k));
        });
    });
});
