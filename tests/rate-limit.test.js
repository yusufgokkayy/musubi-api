// Genel istek sınırı (generalLimiter) her isteği TEK kez saymalı. Ana süit (api.test.js)
// limitleri NODE_ENV=test ile kapatıyor; bu dosya ayrı süreçte limitler AÇIK çalışır.
//
// 25.11.2026 regresyonu: landing ve legal router'ları app'e yolsuz bağlıyken
// router.use(generalLimiter) yazıyordu → /api'ye gelen her istek 3 kez sayılıyordu
// (kullanıcının fiilî sınırı 300 değil 100; simülatör trafiği de genel kovayı yiyordu).
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5000';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret';

describe('istek sınırı sayımı', () => {
    let server, BASE;
    before(async () => {
        const app = require('../app');
        server = app.listen(0);
        BASE = `http://127.0.0.1:${server.address().port}`;
    });
    after(() => server.close());

    const kalan = async (yol, basliklar = {}) =>
        Number((await fetch(BASE + yol, { headers: basliklar })).headers.get('ratelimit-remaining'));

    it('bir /api isteği genel kovadan tam 1 hak düşer', async () => {
        const a = await kalan('/api/olmayan-uc');
        const b = await kalan('/api/olmayan-uc');
        assert.equal(a - b, 1);
    });

    it('simülatör istekleri genel kovaya dokunmaz', async () => {
        const once = await kalan('/api/olmayan-uc');
        await fetch(BASE + '/api/olmayan-uc', { headers: { 'X-Musubi-Client': 'simulator' } });
        await fetch(BASE + '/api/olmayan-uc', { headers: { 'X-Musubi-Client': 'simulator' } });
        const sonra = await kalan('/api/olmayan-uc');
        assert.equal(once - sonra, 1, 'aradaki iki simülatör isteği sayılmamalı');
    });

    it('hukuki sayfa da sınırlı ve tek sayılır', async () => {
        const a = await kalan('/legal');
        const b = await kalan('/legal');
        assert.equal(a - b, 1);
    });
});
