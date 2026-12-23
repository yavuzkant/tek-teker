# Demir Rider

Tek dokunuşla oynanan mobil motosiklet oyunu: İstanbul, Sürmene, Ankara, Paris ve Kapadokya. Tarayıcıda çalışır, telefonda ana ekrana eklenebilir.

## Nasıl oynanır

- **Yerde basılı tut:** gaz verir, ön teker kalkar. Fazla tutarsan devrilirsin.
- **Bırak:** ön teker iner.
- **Havada basılı tut:** ters takla.
- **Altınlar ve skor** para kazandırır; garajda yeni motor, parça, boya ve jant alınır.
- **Yoldaki eşyalar** (vazo, hamsi kasası, simit, baget, çömlek) tek tekerle kırılır.
- **10 nazar boncuğu** bir kazadan korur.
- Arkandan hava kovalar: Lodos, Sis, Ayaz, Sağanak ya da Toz fırtınası.

Klavyede boşluk ya da yukarı ok gaz, `P` duraklatma.

## Hesaplar

Hesapsız, misafir olarak da sürülebilir; misafirin parası ve tablo skoru olmaz. Hesap için kullanıcı adı ve parola yeterli, e-posta istenmez. Parolalar Supabase Auth'ta şifrelenmiş durur. E-posta olmadığı için unutulan parola uygulamadan yenilenemez.

## Geliştirme

```sh
npm install
cp .env.example .env.local   # Supabase adresi ve publishable anahtarı
npm run dev
```

- `npm run build`: tip kontrolü ve üretim derlemesi
- `npm run sim`: botlarla şehir ve motor dengesi testi
- `scripts/test_play.py`: yerel Supabase kopyasıyla uçtan uca test

| Dosya | İçerik |
| --- | --- |
| `src/sim.ts`, `src/terrain.ts` | Fizik, kurallar, yol üretimi |
| `src/maps.ts` | Şehirler: renkler, yol karakteri |
| `src/scenery.ts` | Şehir manzaraları, kumaş desenleri, yol kenarı |
| `src/bikes.ts` | Motorlar, parçalar, fiyatlar, motor çizimi |
| `src/render.ts`, `src/audio.ts` | Sahne çizimi ve sesler |
| `src/net.ts` | Hesap, para, garaj, skor çağrıları |
| `src/main.ts` | Ekranlar ve oyun döngüsü |
| `supabase/` | Veritabanı şeması ve hesap açma fonksiyonu |

Para ve satın almalar sunucuda hesaplanır; tablolara dışarıdan doğrudan erişim yoktur. Skor, sunucudaki tur süresiyle karşılaştırılır. Bu bariz sahte skorları eler, tam bir hile koruması değildir.
