# Fesleğen

KTÜ IST4017 Web Programlama, Proje 3. İtalyan restoranı için sipariş, masa rezervasyonu ve personel paneli.

## Windows'ta hızlı başlangıç

ZIP dosyasını çıkarın ve Baslat.cmd dosyasını çalıştırın. İlk kurulum için Python 3.12, py başlatıcısı ve internet gerekir. ZIP derlenmiş arayüzü içerir. Git deposundan kuruyorsanız Node.js 24 ve npm de gereklidir. Tarayıcı açılmazsa terminaldeki adresi izleyin. Normalde http://127.0.0.1:8036/ kullanılır. Pencereyi kapatmayın. Durdurmak için Ctrl+C kullanın.

| Kullanıcı | Şifre | Yetki |
| --- | --- | --- |
| ece | Sofra123 | Müşteri |
| can | Sofra123 | İkinci müşteri |
| usta | Sofra123 | Personel |

Giriş ekranındaki demo düğmeleri ece ve usta hesaplarını açar. Örnek hesaplar yalnız yerel gösterim içindir.

## Geliştirme kurulumu

Python 3.12, Node.js 24 LTS (en az 22.12) ve npm 11 kullanın. Windows PowerShell'de depo kökünde başlayın.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r sunucu/requirements.txt
cd sunucu
if (!(Test-Path .env)) { ..\.venv\Scripts\python.exe -c "import secrets,pathlib; pathlib.Path('.env').write_text('SECRET_KEY='+secrets.token_urlsafe(48))" }
..\.venv\Scripts\python.exe -m app.tohum
..\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

.env.example ayar isimlerini gösterir. DATABASE_URL varsayılanı sqlite:///./feslegen.db değeridir. Önce tohum komutunu çalıştırın. Kullanıcı varsa bu komut mevcut verilere dokunmaz. Menü kategorileri ve örnek hesaplar ilk tohumlamada oluşur. Geliştirme sırasında API belgesi http://127.0.0.1:8000/docs adresindedir.

İkinci terminalde proje kökünden devam edin.

```powershell
cd istemci
npm install
npm run dev
```

http://localhost:5173/ adresini açın. Vite /api isteklerini 8000 portuna iletir. Baslat.cmd hazır dist klasörünü kullanır. Ön yüz kodunu değiştirdiğinizde npm run build komutunu yeniden çalıştırın.

## Testler

```powershell
cd sunucu
..\.venv\Scripts\python.exe -m pytest -q
cd ../istemci
npx tsc --noEmit
npm run build
```

29 test, geçici SQLite dosyası üzerinde çalışır. Test istemcisi bir kullanımdan kalkma uyarısı verebilir. Vite, React Router içindeki use client yönergesini atladığını bildirebilir.

## Uç noktalar

| Yol | İşlem |
| --- | --- |
| POST /auth/kayit, POST /auth/token, GET /auth/ben | JSON ile kayıt, form ile giriş, profil |
| GET /menu | Herkese açık kategoriler ve ürünler |
| POST /urunler, PUT /urunler/{id}, PATCH /urunler/{id}/mevcut | Personel ürün yönetimi |
| POST /siparisler, POST /siparisler/{id}/kalemler, POST /siparisler/{id}/onayla | Müşterinin üç adımlı siparişi |
| GET /siparisler/{id}/kalemler | Sahibi veya personel |
| GET /siparisler/benim?sayfa=1&boyut=10, GET /siparisler/aktif | Kişisel geçmiş veya mutfak listesi |
| PATCH /siparisler/{id}/durum | Sahip iptali veya personel ilerletmesi |
| GET ve POST /masalar | Personel için liste ve tanımlama |
| GET /masalar/musait | tarih, saatDilimi, kisi ile arama |
| POST /rezervasyonlar, DELETE /rezervasyonlar/{id} | Müşteri rezervasyonu ve iptali |
| GET /rezervasyonlar/benim, GET /rezervasyonlar?tarih=YYYY-AA-GG | Müşterinin kayıtları veya personelin günlük listesi |

## Ek puan özellikleri ve doğrulama

- **E4** Swagger'da ece ile giriş yapın. POST /siparisler/tek-adim yoluna `{"kalemler":[{"urunId":1,"adet":2}]}` gönderin. Sipariş tek işlemde açılır ve onaylanır. Menü arayüzü zorunlu üç adımlı akışı kullanır.
- **E5** İki müşteriyle aynı masa, tarih ve dilimi seçin. İkinci istek 409 döner. İptal sonrası saat yeniden açılır. test_race eşzamanlı gönderimi sınar.
- **E6** usta ile bir siparişi teslim edin. GET /raporlar/gunluk ve Rapor ekranında siparişin onaylandığı gün için ciro, teslim sayısı ve en çok satan beş ürün değişir.

## Sınırlar ve teslim

Yerel eğitim uygulamasıdır. Ödeme ve kurye takibi içermez. Tarih denetimi gün düzeyindedir. Aynı gün içinde geçmiş bir saat seçilebilir. Sepet aynı tarayıcıdaki kullanıcılar arasında ortaktır. JWT sekme bazında sessionStorage içinde üç saat saklanır. Başarısız siparişlerin taslakları geçmiş ve mutfak listelerinde gösterilmez. Saat ve tarih sunucunun yerel saatine dayanır.

## Tanıtım videosu
https://youtu.be/VIDEO_KODUN
Rapor.pdf tasarım ve yapay zekâ beyanını içerir. OpenAI Codex genel geliştirme, test ve dokümantasyon için kullanıldı. Menü görseli yapay zekâ ile üretildi. Oturum ve Windows başlatma kodu Pusula projesinden uyarlandı.

Demo-Sessiz.mp4 ekran görüntülerinden oluşan taslaktır. Anlatim.txt dosyasındaki her bölüm 12 saniyelik bir ekrana karşılık gelir. Teslimden önce sesli anlatım ekleyin, ekip bilgilerinizi tamamlayın, kodu inceleyin ve GitHub deposu ile video bağlantısını dersin teslim yönergesine göre paylaşın. .env, veritabanı, .venv ve node_modules paylaşılmamalıdır.
