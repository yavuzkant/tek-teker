# Tek Teker

Kapadokya'da tek dokunuşla oynanan mobil motosiklet oyunu. Tarayıcıda çalışır, telefonda ana ekrana eklenebilir.

## Nasıl oynanır

- **Yerde basılı tut:** gaz verir, ön teker kalkar. Tek teker gittikçe puan toplarsın; fazla tutarsan devrilirsin.
- **Bırak:** ön teker iner.
- **Havada basılı tut:** ters takla. Tamamladığın takla puan ve hız verir.
- **Çömlekler:** ön teker havadayken çarparsan kırıp puan alırsın, yerdeyken çarparsan yavaşlarsın.
- **Nazar boncukları:** 10 tane toplayınca bir kazadan ya da fırtınadan korur.
- **Toz fırtınası:** arkandan gelir ve gittikçe hızlanır.

Klavyede boşluk ya da yukarı ok gaz, `P` duraklatma.

## Geliştirme

```sh
npm install
cp .env.example .env.local   # Supabase adresi ve publishable anahtarı
npm run dev
```

- `npm run build`: tip kontrolü ve üretim derlemesi (`dist/`)
- `npm run sim`: farklı beceride botlarla denge testi

## Yapı

| Dosya | İçerik |
| --- | --- |
| `src/sim.ts` | Fizik ve oyun kuralları |
| `src/terrain.ts` | Yol, boncuk ve çömlek üretimi |
| `src/render.ts` | Canvas çizimi |
| `src/audio.ts` | WebAudio ile üretilen sesler |
| `src/db.ts` | Supabase çağrıları |
| `src/main.ts` | Girdi, ekranlar, oyun döngüsü |
| `supabase/migrations` | Veritabanı şeması |

Skor tabloları dışarıya kapalıdır. Oyun yalnızca `start_run`, `submit_score` ve `leaderboard` fonksiyonlarını çağırır; skor, sunucudaki tur süresiyle karşılaştırılarak kaydedilir. Bu kontrol bariz sahte skorları eler, tam bir hile koruması değildir.
