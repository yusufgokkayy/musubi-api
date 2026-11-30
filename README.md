<div align="center">

<img src="assets/musubi-logo.png" width="72" alt="Musubi">

# 結 Musubi API

**Türkçe konuşanlar için JLPT (N5–N1) temelli Japonca kelime öğrenme uygulamasının arka ucu**

Node.js · Express 5 · MongoDB · JWT · FCM · GitHub Actions

</div>

> **EN:** Backend of a Japanese vocabulary app for Turkish speakers: spaced repetition, daily lesson pools, placement test, streaks, push notifications and an admin panel. 75 HTTP routes, 14 models, 367 tests. Source-available for evaluation only, see [LICENSE](LICENSE).

| Anasayfa | Günün kelimesi | Kütüphane | Hafıza |
|---|---|---|---|
| ![Anasayfa](docs/ekran/anasayfa.png) | ![Hikâye](docs/ekran/hikaye.png) | ![Kütüphane](docs/ekran/kutuphane.png) | ![Hafıza](docs/ekran/hafiza.png) |

Görüntüler, API'yi gerçek istemci gibi kullanan ve bu depoda bulunan web simülatöründen.

## Bu depo nedir

Çalışan bir ürünün arka ucunun **inceleme kopyası**. Geliştirme gizli bir depoda sürüyor; burada geçmiş, kelime verisi ve iç yazışmalar yok. Arka uç, simülatör ve yönetim paneli bu depoda; mobil uygulama (Flutter) ekip arkadaşıma ait ve burada değil.

## Nereye bakmalı

| Konu | Dosya |
|---|---|
| Günlük ders, aralıklı tekrar, cevap akışı | [modules/userword/userword.service.js](modules/userword/userword.service.js) |
| Kimlik doğrulama, cihaz oturumları, hesap silme | [modules/auth/auth.service.js](modules/auth/auth.service.js) |
| Seviye tespit sınavı | [modules/quiz/quiz.service.js](modules/quiz/quiz.service.js) |
| Saat dilimi ve yaz saati hesapları | [utils/date.util.js](utils/date.util.js) |
| Her gün hikâye üreten bot | [scripts/story-bot/](scripts/story-bot/) |
| Testler | [tests/api.test.js](tests/api.test.js) |
| Uçların tamamı | [docs/API.md](docs/API.md) |
| Ayrıntılı mimari | [docs/DETAYLI-BELGE.md](docs/DETAYLI-BELGE.md) |

## Çözülen problemlerden birkaçı

**Aynı cevabın iki kez sayılması.** Çift dokunma ya da otomatik yeniden deneme, aynı kelimeyi iki kez ilerletebiliyordu. Kayıtlar iyimser eşzamanlılıkla korunuyor; kaybeden istek taze durumu okuyup etkisiz dala düşüyor. Eşzamanlı istek testleri bunu koruyor.

**Her isteğin üç kez sayılması.** Yolsuz bağlanmış iki yönlendirici istek sınırını `/api` trafiğine de uyguluyordu. Yük altında fark edildi, sayaç izlenerek bulundu, limitler açıkken çalışan ayrı bir testle kilitlendi: [tests/rate-limit.test.js](tests/rate-limit.test.js).

**"Bugün" kimin bugünü?** Seri, havuz ve bildirimler kullanıcının kendi saat dilimine göre hesaplanıyor; takvim aritmetiği yaz saati geçişinde gün atlamıyor.

**Hesap silerken veriyi korumak.** Kişisel kayıtlar siliniyor, tekrar geçmişi ise geri bağlanamayan rastgele bir kimlikle anonimleştiriliyor.

**Japonca cümleyi doğru yerden kırmak.** Ruby etiketleri araya girince tarayıcı ifade sınırını kaybediyor. Bot, cümleyi kanji ve ardından gelen ekten oluşan birimlere bölüyor, uzun birimleri sözcük sınırından ayırıyor. 6.256 örnek cümlenin hepsi tarayıcıda ölçüldü, taşan yok: [scripts/story-bot/sablonlar.js](scripts/story-bot/sablonlar.js).

**Zamanında gelmeyen zamanlayıcı.** Günlük işin tetiği yaklaşık 14 saat geç geldi. Bot artık günde dört kez üç günün eksiklerini tamamlıyor; geç kalan, hatta bir gün hiç gelmeyen tetik içeriği aksatmıyor. Senaryo testte: [scripts/story-bot/plan.js](scripts/story-bot/plan.js).

## Güvenlik

- Yenileme jetonları veritabanında yalnız SHA-256 özetiyle durur; cihaz başına oturum
- Sorgu operatörü enjeksiyonuna karşı gövde denetimi, giriş ve mail bekletmeleri, isteğe bağlı Firebase App Check
- Yüklenen görseller yeniden kodlanır (EXIF temizlenir), dosya adı içeriğin özetidir
- Bot bir kullanıcı hesabıyla değil, dar yetkili anahtarla girer: yalnız kelime okur, hikâye görseli yükler, süreli hikâye ekler ve süresi dolmuşu siler ([modules/story-bot/](modules/story-bot/))
- Yönetici yetkisi panelden verilemez, sunucu erişimi gerektirir

## Çalıştırma

```bash
npm ci
npm test        # 367 test, bellek içi MongoDB; .env ve kelime verisi gerekmez
```

Testler Node 20 ve 22'de geçiyor. Uygulamayı çalıştırmak için [.env.example](.env.example) doldurulmalı; kelime verisi depoya dahil değildir.

## Sayılarla

| | |
|---|---|
| HTTP ucu | 75 |
| Veri modeli / modül | 14 / 15 |
| Arka uç kodu (yorum ve boş satır hariç) | ~6.600 satır |
| Test kodu (yorum ve boş satır hariç) | ~5.400 satır |

## Yönetim paneli

![Panel](docs/ekran/panel.png)

## Lisans

Tüm hakları saklıdır. Kod yalnız incelenmek üzere görünür; kopyalanamaz, kullanılamaz, model eğitiminde kullanılamaz. Ayrıntı: [LICENSE](LICENSE).
