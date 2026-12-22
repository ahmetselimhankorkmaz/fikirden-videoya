# Fikirden Videoya

Onayladığım bir fikri; senaryosu, seslendirmesi, animasyonu ve altyazısıyla bitmiş bir dikey videoya dönüştüren üretim hattı.

![Sistemin ürettiği örnek videodan bir bölüm](docs/ornek.gif)

*In short: a Node.js pipeline that turns a human-approved idea into a finished vertical video. Claude Code writes the script, code validates it, ElevenLabs narrates it, and Remotion renders it. Code comments and docs are in Turkish.*

## Neden yaptım?

Kısa eğitim videoları hazırlarken en çok zamanı kurgu alıyordu. Her videoyu tek tek kurgulamak yerine kurguyu yapan sistemi kurdum.

Kayıtlı bir üretimde fikirden 38 saniyelik bitmiş videoya geçen süre:

| Adım | Süre |
|---|---|
| Senaryo ve kural denetimi | 4 dk 17 sn |
| Seslendirme | 10 sn |
| Render, kapak ve kontrol kareleri | 1 dk 25 sn |
| **Toplam** | **5 dk 52 sn** |

## Nasıl çalışıyor?

```mermaid
flowchart LR
  A[Haftalık araştırma] --> B[Puanlama ve 4 fikir]
  B --> C{İnsan onayı}
  C --> D[Senaryo ve plan]
  D --> E{Kural denetimi}
  E -- uymuyor, en çok 3 deneme --> D
  E -- uygun --> F[Seslendirme]
  F --> G[Render]
  G --> H[Arşiv]
```

| Dosya | Görevi |
|---|---|
| `automation/lib/weekly.mjs` | Konuları araştırır, puanlar, eler |
| `automation/lib/script.mjs` | Senaryoyu yazdırır ve denetler |
| `automation/lib/voice.mjs` | Sesi üretir, kelime zamanlarını çıkarır |
| `automation/lib/render.mjs` | Planları zamana yerleştirir, videoyu oluşturur |
| `automation/lib/pipeline.mjs` | Adımları sırayla çalıştırır |
| `src/reel/` | Ekrandaki sahneler (React ve Remotion) |

### Öne çıkan üç karar

**Yapay zekânın çıktısına güvenmiyorum, kodla denetliyorum.** Senaryo; kelime sayısı, okuma süresi, kaynaklar ve uydurma kişisel deneyim gibi kurallardan geçiyor. Uymazsa hatalar geri gönderilip yeniden yazdırılıyor. Üç denemede de olmazsa üretim duruyor.

**Kurgu saniyeye değil kelimeye bağlı.** Her sahne, seslendirmedeki bir kelimede başlıyor. Ses değişince kurgu kendiliğinden kayıyor.

**Onaysız üretim yok.** Hangi fikrin video olacağına insan karar veriyor.

![Farklı sahne türleri](docs/planlar.png)

## Dene

Node.js 20 veya üstü gerekir. İlk deneme için **hiçbir anahtar gerekmez**:

```bash
npm install
npm run ornek
```

Hazır senaryo ve kelime zamanlarından sessiz bir video üretir: `out/ornek/video.mp4`. Süre bilgisayarına göre değişir.

```bash
npm test
```

### Kendi videonu üret

1. [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) kurulu ve girişli olmalı.
2. `.env.example` dosyasını `.env` olarak kopyala, ElevenLabs anahtarını yaz.
3. `automation/config.json` içinde `voiceId` alanını doldur.
4. `npm run tekil -- ornek/konu.json`

Haftalık araştırma için `automation/takip-listesi.ornek.json` dosyasını `takip-listesi.json` olarak kopyalayıp doldur, sonra `npm run haftalik` çalıştır. Onayladığın fikirlerin numaralarını o haftanın klasöründeki `onay.json` dosyasına yaz (`{"onaylanan": [1, 3]}`) ve `npm run uret` ile üret.

## Sınırları

- Senaryo kuralları Türkçeye ve yaklaşık 40 saniyelik videolara göre ayarlı.
- Kod, bir kaynağın araştırmada gerçekten görüldüğünü denetler; kaynağın iddiayı doğru desteklediğini denetlemez. Son kontrol insanda.
- Otomatik yayınlama yok.

## Nasıl geliştirildi?

Sistemi Claude Code ile geliştirdim. Ne yapacağını, kurallarını ve görsel dilini ben belirledim; kodun büyük bölümünü Claude Code yazdı.

## Haklar

Karakter tasarımı izinsiz kullanılamaz. Logolar sahiplerinin markasıdır ve yalnızca ilgili ürünü göstermek için kullanılır. Remotion'ın kendi lisans koşulları vardır.

**Ahmet Selimhan Korkmaz** · [LinkedIn](https://www.linkedin.com/in/ahmet-selimhan-korkmaz-aa4043417)
