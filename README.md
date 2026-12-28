# EV-SLOT — Elektrikli Araç Şarj Rezervasyonu

- **Proje Kodu:** `2403013008`
- **Sürüm / Teslim Tarihi:** `v1.0 · 28.12.2026`
- **Koordinatör:** Merve Çelik (TR)
- **Teknoloji Yığını:** React, Vite, TypeScript, Tailwind CSS

Ortak şarj noktalarında zaman çakışmalarını önleyen, bekleme listesi yönetimi ve filo şarj planlama modülleri sunan çalışan web prototipidir. **Harici API anahtarı veya `.env` dosyası gerektirmez**; tarayıcıda doğrudan `localStorage` kalıcılığıyla çalışır.

## Modüller

1. **Ortak İstasyon Şeması ve Envanter (`src/components/StationInventory.tsx`)**
   - 4 farklı işletmeye ait (EnerjiAğ, VoltMerkez, YeşilŞarj, EkoGüç) AC/DC istasyonları listeler.
   - İşletme, konektör tipi (`AC Type 2`, `DC CCS2`, `DC CHAdeMO`), müsaitlik durumu (`Müsait`, `Rezerveli`, `Bakımda`) ve hızlı arama ile filtreleme sağlar.
   - *İşletme / Operatör* rolüyle istasyon bakım durumu değiştirilebilir ve ortak şemaya yeni istasyon eklenebilir.

2. **Çakışma Önlemeli Zaman Dilimi Rezervasyonu (`src/components/ReservationCalendar.tsx`)**
   - Saatlik çizelge üzerinden istasyon + tarih + saat aralığı seçerek rezervasyon oluşturur.
   - Çakışma varsa uyarı gösterir, aynı istasyonda veya uyumlu istasyonlarda alternatif boş saatler önerir.
   - **20 Eşzamanlı Talep Testi:** Aynı slot için yarışan 20 talebi atomik kilitle işler; yalnızca **1 başarılı rezervasyon** oluşur (`0` çift rezervasyon), diğer talepler bekleme listesine veya çakışma günlüğüne kaydedilir.

3. **Bekleme Listesi ve Bildirim Akışı (`src/components/WaitlistPanel.tsx`)**
   - Dolu slotlar için bekleme sırası (FIFO) tutar.
   - Aktif bir rezervasyon iptal edildiğinde sıradaki kullanıcıya otomatik slot önerisi ve bildirim oluşturur.

4. **Filo Yönetimi, Çakışma Raporu ve Doğrulama (`src/components/FleetOverview.tsx`)**
   - Filo araçlarının şarj planlarını ve çakışmalarını gösterir.
   - Engellenen talepler için çakışma günlüğü ve CSV dışa aktarma sunar.
   - `TV-01`–`TV-06` kabul ölçütü doğrulama tablosunu ve `WP1`–`WP5` / `M1`–`M8` iş planı Gantt tablosunu içerir.

## Roller (Sol Menüden Geçiş)

- **Sürücü:** Bireysel istasyon arama, rezervasyon ve bekleme listesi takibi.
- **Filo Yöneticisi:** Çoklu araç şarj planlama, çakışma çözümü ve doğrulama raporu.
- **İşletme / Operatör:** Ortak istasyon şeması, bakım durumu ve yeni istasyon ekleme.

## Veri Yönetimi

- Tüm veriler tarayıcıda `localStorage` (`ev_slot_state_v2`) altında otomatik saklanır.
- Sol menünün altındaki **Demo Verisini Sıfırla** butonu verileri başlangıç durumuna döndürür.
- Harici sunucu, veritabanı, API anahtarı veya `.env` yapılandırması gerekmez.

## Kabul Ölçütleri (`TV-01` – `TV-06`)

| Kod | Başlık | Kabul Ölçütü |
| --- | --- | --- |
| `TV-01` | 20 Eşzamanlı Talep Testi | Aynı slotta 20 yarışan talepte yalnızca 1 onay, 0 çift rezervasyon. |
| `TV-02` | Çakışma Önleme ve Bekleme Listesi Akışı | Çakışma uyarısı + alternatif saat önerisi + iptalde otomatik öneri. |
| `TV-03` | Ortak İstasyon Envanteri ve Filtreleme | 4 işletme, AC/DC konektör, durum filtresi ve hızlı arama. |
| `TV-04` | Rol Geçişi ve Yetki Görünümleri | Sürücü, Filo Yöneticisi ve İşletme / Operatör rol geçişi. |
| `TV-05` | Yerel Kalıcılık (`localStorage`) | Yenileme sonrası verilerin korunması. |
| `TV-06` | Demo Verisi Sıfırlama ve Bağımsız Çalışma | Sıfırlama butonu + harici API/`.env` olmadan çalışma. |

## İş Paketleri (`WP1`–`WP5`) ve Dönemler (`M1`–`M8`)

- **WP1 · Yönetim (M1–M8):** Takvim, risk ve kalite takibi → `D1.1` (M2)
- **WP2 · İhtiyaç ve tasarım (M1–M3):** Gereksinimler (FG/KG), mimari ve veri modeli → `D2.1` (M3)
- **WP3 · Geliştirme (M3–M6):** React/Vite prototipi ve 20 eşzamanlı talep testi → `D3.1` (M6)
- **WP4 · Pilot ve değerlendirme (M6–M8):** Kabul testleri ve pilot raporu → `MS1` (M6), `D4.1` (M8)
- **WP5 · İletişim ve kullanım (M1–M8):** Yaygınlaştırma, `README.md` ve sunum → `D5.1` (M8)

## Yerel Kurulum

```bash
npm install
npm run dev
```

Üretim derlemesi:

```bash
npm run build
```
