# AGNO

Sınav notlarından ders ortalaması, harf ve AGNO hesaplayan statik site. Sunucu, Node, derleme adımı yok.

## Çalıştırma
`index.html` dosyasına çift tıkla. (VS Code'da istersen "Live Server" eklentisi.)

## Dosyalar
- `index.html`, `style.css`, `app.js`: site
- `data/universities.js`: üniversite kuralları (harf katsayıları, varsayılan harf sınırları, final barajı, varsayılan ağırlık) ve program listesi
- `data/ytu/<program no>.js`: o programın dersleri. Sadece bölüm seçilince yüklenir (10-25 KB). Numara, Bologna'daki program id'si.

Notlar sadece kullanıcının tarayıcısında (localStorage) durur; "Sıfırla" butonu hepsini siler.

## Ders dosyası biçimi
- `exams`: ağırlık şablonları `[vize sayısı, vizelerin toplam %'si, [[diğer, %], ...], final %]`
- `terms["1-1"]`: 1. sınıf güz. Ders: `[kod, ad, yerel kredi, AKTS, şablon no]`
  - şablon no `null`: Bologna'da ağırlık girilmemiş, `defaultExams` kullanılır
  - 6. değer `1`: Bologna'daki ağırlık %60/%40 kuralına uymuyordu, orantılı düzeltildi
  - şablon no `-1`: seçmeli yeri, 6. değer hangi `pools` havuzlarından seçileceği
- `pools`: seçmeli havuzları

## YTÜ kaynakları (22.12.2026)
- Dersler, krediler, ağırlıklar: bologna.yildiz.edu.tr (63 lisans programı, 4.710 ders sayfası)
- Dönem içi %60 / final %40, ham ortalama en az 40, harf katsayıları: Önlisans ve Lisans Yönetmeliği md. 26-28
- Final en az 40: YTÜ Sınav Yönergesi 4.2-k (Senato 2025)
- Varsayılan harf sınırları (80/72/64/56/48/40/25/10): Harita Müh. HRT2341 2025-26 ölçme yönergesi. YTÜ geneli için resmi sabit tablo yok, harfler çanla verilir.
