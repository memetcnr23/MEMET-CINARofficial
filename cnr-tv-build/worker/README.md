# AzMet TV® — Sürekli yayın ve kayıt servisi

Bu klasör, AzMet TV kalıcı klip kütüphanesindeki MP4 dosyalarını YouTube kullanmadan oynatan FFmpeg yayın worker'ını ve MediaMTX yayın kaynağını içerir. Uygulama veya tarayıcı kapansa da sürekli çalışan bu container yayını sürdürür.

## Gereksinimler

- Sürekli çalışan Linux VM veya container host
- Docker Engine ve Docker Compose
- Kalıcı disk: /data için yeterli alan; kapasite hedef bitrate ve saklama süresine göre belirlenmeli
- Vercel Blob public store ve BLOB_READ_WRITE_TOKEN
- Supabase projesinin ACTIVE olması ve yeni migration'ın uygulanması
- Vercel Production ortamında yalnızca sunucu tarafında SUPABASE_SERVICE_ROLE_KEY veya SUPABASE_SECRET_KEY
- Vercel Production ortamında AZMET_BROADCAST_WORKER_TOKEN
- Yayın kullanım hakları doğrulanmış HTTPS medya dosyaları

## Kurulum

1. Supabase SQL Editor'da supabase/migrations/202612260001_azmet_tv_broadcast.sql dosyasını uygulayın.
2. Vercel Production ortamına SUPABASE_SERVICE_ROLE_KEY ve AZMET_BROADCAST_WORKER_TOKEN ekleyin. Worker token için uzun, rastgele bir değer üretin. Bu anahtarları GitHub'a veya tarayıcı koduna koymayın.
3. Vercel Blob store'u projeye bağlayın ve BLOB_READ_WRITE_TOKEN değerini alın.
4. worker/.env.example dosyasını worker/.env olarak kopyalayın. APP_BASE_URL, AZMET_BROADCAST_WORKER_TOKEN ve BLOB_READ_WRITE_TOKEN değerlerini girin.
5. cnr-tv-build klasöründen docker compose -f worker/docker-compose.yml up -d --build komutunu çalıştırın.
6. Yönetim panelinde worker, yayın ve kayıt durumlarını doğrulayın.
7. Public HLS oynatımı için MediaMTX HLS adresini TLS ile yayınlayan bir alan adı ve reverse proxy kurun. NEXT_PUBLIC_CNR_HLS_URL değerini https://stream.example.com/azmet-live/index.m3u8 şeklinde ayarlayıp web uygulamasını yeniden deploy edin.

## Yayın ve kayıt davranışı

- Worker yalnızca AzMet TV klip kütüphanesindeki etkin ve yüklemesi tamamlanmış videoları oynatır. Klipleri her gün aynı deterministik rastgele sıraya koyar; aynı UTC saatinde web oynatıcısı ve worker aynı klibe, aynı saniyeye hizalanır. YouTube katalogları veya iframe oynatıcısı bu yayın kaynağında kullanılmaz.
- Etkin haftalık slotta medya veya reklam kuşağı tanımlanmışsa slot içeriğini, aksi durumda lisansı uygun medya listesini kullanır.
- FFmpeg kaynak videoyu 1920×1080 çıkışa dönüştürür, kanal metin logosunu ve alt bandı görüntüye işler, RTMP ile MediaMTX'e gönderir.
- MediaMTX aynı yayın kaynağını HLS olarak sunar.
- Ayrı FFmpeg süreçleri HLS kaynağını günlük ve saatlik MP4 dosyalarına kaydeder.
- Türkiye saatiyle gün/saat değişiminde önceki dosya kapatılır, Vercel Blob'a multipart yüklenir ve Supabase arşiv tablosuna kaydedilir.
- Upload başarısız olursa dosya yerel diskte bırakılır; worker sonraki denemede tekrar yüklemeyi dener.

## Önemli sınırlamalar

- Bu worker altyapısı AI tarafından tam program senaryosu/video üretim servisi değildir. Program tablosunda hazır medya adresi varsa onu oynatabilir; AI video üretimi ayrı API/model ve maliyet bütçesi gerektirir.
- İlk sürüm alt bant ve köşe marka yazısını FFmpeg filtreleriyle görüntüye işler. Fizik tabanlı 3D logo parçalanma animasyonu ve her programa özel motion grafik paketi henüz uygulanmamıştır.
- MediaMTX portları 1935 RTMP ve 8888 HLS güvenlik katmanı olmadan internete açılmamalı. HLS'yi TLS reverse proxy arkasından sunun; RTMP giriş portunu yalnızca worker erişimine sınırlandırın.
- Worker host'un yerel diski kalıcı olmalıdır. Upload tamamlanmadan dosyalar silinmez. Günlük kayıt MP4, saatlik kesitler ayrı MP4 olarak kaydedilir.
- 24 saat 5 Mbit/s ortalama video yaklaşık 54 GB/gün, 30 günde yaklaşık 1.62 TB ham depolama üretir. Gerçek boyut bitrate, codec ve içerik yapısına bağlıdır.

Bu kaynak dosyalarını repoya eklemek worker'ı başlatmaz. Gerçek 7/24 yayın ve kayıt için Docker Compose dosyası, kalıcı disk ve MediaMTX ile birlikte sürekli açık Linux sunucusunda çalıştırılmalıdır. Vercel sunucusuz işlevleri tek başına sürekli FFmpeg süreci çalıştırmaz.