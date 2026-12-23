# Mən Deyiləm: qaydalar və iş planı

Brauzerdə oynanan mafiya oyunu. Qeydiyyat yoxdur: otaq yarat, kodu qrupa at, dostlar ad yazıb girsin.

Bu fayl oyunun qaydaları və iş planıdır, texniki həll `ARCHITECTURE.md`-dədir. Kod bu fayllarla uyğun gəlmirsə, ya kod düzəlir, ya da əvvəlcə fayl PR ilə dəyişir.

**Məqsəd:** qrupla oynamaq və ortaq repoda işləməyi öyrənmək. Məhsul deyil, şəxsi məlumat saxlanmır. Sadə həll həmişə üstündür.

---

## 1. Otaqlar

- İstənilən adam otaq yarada bilər. Eyni anda çoxlu otaq paralel oynanır və bir-birini görmür.
- Otaq kodu 5 simvoldur. Qarışan simvollar (`0 O 1 I L`) istifadə olunmur.
- Giriş: ana səhifədə kod yazmaqla və ya `/r/KOD` linki ilə.
- Oyunçu yalnız ad yazır, maksimum 20 simvol. Eyni otaqda eyni ad ola bilməz (böyük-kiçik hərf fərqi sayılmır).
- Otaqda maksimum 20 nəfər. Oyun üçün minimum 5 onlayn nəfər, 7+ tövsiyə olunur.
- "Başla" basılanda onlayn olan hamı oyuna düşür. Oflayn olan bu oyunu gözləyir.
- Oyun gedərkən girən adam **tamaşaçıdır**: açıq məlumatı görür, yazmır, səs vermir. Ölü oyunçu sayılmır, ölülər chatını görmür.
- 24 saat istifadə olunmayan otaq bağlanır.

### Host

- Otağı yaradan hostdur. Adi oyunçudur, heç kimin rolunu görmür.
- 30 saniyə əlaqəsi olmayan oyunçu oflayn görünür.
- Host çıxsa və ya 60 saniyə əlaqəsi olmasa, hostluq otağa ən əvvəl girmiş onlayn oyunçuya keçir.
- Lobbidə və oyun bitəndən sonra host istənilən adamı çıxara bilər. Oyun gedərkən yalnız 60 saniyə əlaqəsi olmayanı.
- Oyun bitəndə host "Yenidən oyna" basır: hamı lobbiyə qayıdır, kod eynidir, gözləyənlər də oyuna düşür.

### Ayarlar (yalnız lobbidə)

| Ayar | Seçimlər | Standart |
|---|---|---|
| Rejim | Onlayn / Eyni otaqda | Onlayn |
| Ölənin rolu açılsın | Hə / Yox | Hə |
| Mafiya sayı | Avtomatik / 1-4 | Avtomatik |
| Həkim, Don, Məşuqə, Manyak | Hər biri ayrıca açıq / bağlı | Açıq |
| Səsvermə vaxtı | 1 / 2 / 3 dəqiqə | 2 dəqiqə |
| Səsli otaq (3-cü mərhələdən) | Açıq / Bağlı, yalnız onlayn rejimdə | Açıq |

- Oyun başlayandan sonra ayarlar dəyişmir.
- "Ölənin rolu açılsın" bağlıdırsa, yalnız ad elan olunur. Oyun bitəndə bütün rollar hər halda açılır.
- Mafiya sayı əl ilə seçiləndə oyunçuların üçdə birindən az olmalıdır, yoxsa oyun başlamır və səbəb yazılır.

---

## 2. Rollar

| Rol | Kod | Tərəf | Gecə hərəkəti | Nə vaxt var |
|---|---|---|---|---|
| Vətəndaş | `citizen` | Şəhər | Yoxdur | Qalan hamı |
| Mafiya | `mafia` | Mafiya | Birlikdə qurban seçir | Həmişə |
| Komissar | `commissar` | Şəhər | Bir nəfəri ya yoxlayır, ya vurur | Həmişə |
| Həkim | `doctor` | Şəhər | Bir nəfəri xilas edir | 5+ |
| Məşuqə | `mistress` | Şəhər | Bir nəfəri bloklayır | 7+ |
| Manyak | `maniac` | Tək | Bir nəfəri öldürür | 8+ |
| Don | `don` | Mafiya | Mafiya ilə qurban seçir, bərabərlikdə onun seçimi keçir | Mafiya 2+ olanda |

### Avtomatik mafiya sayı (Don daxil)

| Oyunçu | Mafiya |
|---|---|
| 5-8 | 1 |
| 9-13 | 2 |
| 14-18 | 3 |
| 19-20 | 4 |

Bu, sadə simulyasiyadan çıxan başlanğıc bölgüdür, balans zəmanəti deyil. Kodda bir cədvəldə saxlanılır, real oyunlardan sonra dəyişdirilir.

### Ümumi qayda

Hər seçimdə "Heç kim" var. Həkimdən başqa heç kim özünü seçə bilməz. Hədəf həmişə canlı oyunçudur.

### Mafiya və Don

- Mafiya üzvləri bir-birini tanıyır və gecə bir-birinin seçimini canlı görür.
- Hər üzv bir qurbana və ya "Heç kim"ə səs verir. Öz üzvünü seçə bilməz.
- Ən çox səs alan ölür. "Heç kim" ən çox səs alıbsa (bərabərlik də daxil), qətl yoxdur. Heç kim səs verməyibsə, yenə qətl yoxdur.
- İki və ya daha çox adam bərabərdirsə: Donun seçimi onlardan biridirsə, o keçir. Yoxsa bərabər olanlardan biri təsadüfi seçilir.
- Don öləndə yerinə heç kim keçmir.

### Komissar

- Hər gecə ikisindən birini edir: **yoxlayır** və ya **vurur**. "Hazıram" basana qədər dəyişə bilər, yalnız son seçimi sayılır.
- Yoxlamanın cavabı: "Mafiya" (Don da daxil), "Manyak" və ya "Təmiz".
- Vurduğu adam ölür, yoxlama cavabı gəlmir. Günahsızı da vura bilər. Güllənin sayına hədd yoxdur.
- Birinci gecə yalnız yoxlaya bilər.

### Həkim

- Seçdiyi adam həmin gecə mafiyadan, manyakdan və komissarın gülləsindən qorunur.
- Eyni adamı iki gecə ardıcıl seçə bilməz. Bloklanmış seçim də sayılır.
- Özünü oyunda bir dəfə seçə bilər. Həmin gecə bloklansa da, haqqı xərclənir.

### Məşuqə

- Seçdiyi adamın həmin gecəki hərəkəti ləğv olunur.
- Mafiya üzvünü (Don da daxil) seçsə, yalnız onun səsi sayılmır. Mafiya tək odursa, qətl olmur.
- Eyni adamı iki gecə ardıcıl seçə bilməz.

### Manyak

- Hər gecə bir nəfəri öldürür. Hamıya qarşı təkdir.

---

## 3. Oyunun gedişi

```
lobby → role_reveal → night → morning → discussion → voting → vote_result → night → ...
                                 ↘ finished                       ↘ finished
```

Canlı oyunçu çıxanda qalib bilinirsə, oyun başqa mərhələdən də birbaşa `finished` ola bilər.

| Mərhələ | Müddət | Nə olur |
|---|---|---|
| `role_reveal` | 15 san | Hər kəs öz rolunu görür |
| `night` | Maksimum 45 san | Gecə seçimləri |
| `morning` | 10 san | Kim öldü elan olunur, komissarın cavabı gəlir |
| `discussion` | 30 san | Yalnız müzakirə, səs verilmir |
| `voting` | Maksimum host ayarı | Açıq səsvermə, müzakirə davam edir |
| `vote_result` | 10 san | Kim asıldı elan olunur |

### Birinci gecə

Qətl yoxdur ki, heç kim oynamadan ölməsin.

- Komissar yoxlayır, Məşuqə bloklayır.
- Qalan hamı (mafiya, Don, manyak və həkim də) "Kimdən şübhələnirsən?" sualına cavab verir.
- Həkimin haqqı xərclənmir.

### Gecə seçimi

- Gecə rolu olmayan hər gecə "Kimdən şübhələnirsən?" sualına cavab verir. Bu cavab oyuna təsir etmir və heç kimə göstərilmir. Məqsəd: kimin rolu olduğu telefona toxunmasından bilinməsin.
- Seçim toxunan kimi yadda qalır və dəyişdirilə bilər. **"Hazıram"** basandan sonra dəyişmir. Seçim etmədən də basmaq olar, onda hərəkət yoxdur.
- Bütün canlılar "Hazıram" basıbsa, gecə dərhal bitir. Kimin basdığı başqalarına göstərilmir.
- Vaxt bitəndə "Hazıram" basmayanların son seçimi sayılır. Seçim etməyənin hərəkəti yoxdur.
- Hədəf gecə bitməmiş oyundan çıxıbsa, seçim edilməmiş sayılır.
- Komissarın cavabı səhər gəlir. Bloklanana səhər şəxsi mesaj gəlir: "Bu gecə bloklandın".

### Gecənin hesablanması

1. Məşuqənin bloku
2. Komissarın yoxlaması
3. Həkimin seçimi
4. Mafiyanın, manyakın və komissarın qətli, eyni anda
5. Həkimin qoruduğu adam ölənlərdən çıxarılır
6. Qalib səhər elanından sonra yoxlanılır

- Həmin gecə ölən rolun hərəkəti yenə işləyir. Mafiya, manyak və komissar bir-birini öldürə bilər.
- Kimin öldürdüyü (komissarın gülləsi də) və həkimin kimi qoruduğu elan olunmur.

### Səsvermə

- Canlı hər kəs başqa canlıya və ya "Heç kim"ə səs verir.
- Səslər hamıya görünür və səsvermə bitənə qədər dəyişdirilə bilər.
- Bütün canlılar səs verən kimi səsvermə dərhal bitir. "Heç kim" də səsdir.
- Ən çox səs alan asılır. Bərabərlikdə, "Heç kim" ən çox səs alanda və ya heç kim səs verməyəndə heç kim asılmır.
- Səsvermə bitməmiş çıxana verilən səslər edilməmiş sayılır, sahibləri yenidən səs verməlidir.

### Qalib

Nə vaxt yoxlanılır:

- `morning` və `vote_result` bitəndə. Əvvəl elan görünür, sonra `finished` açılır.
- Canlı oyunçu başqa mərhələdə çıxanda dərhal. `morning` və `vote_result`-da çıxsa, mərhələnin sonunda.

Bu sıra ilə yoxlanılır:

1. Heç kim sağ deyil: **heç-heçə**.
2. Mafiya və manyak yoxdur: **Şəhər** qalib.
3. Manyak yoxdur, mafiya sayı ≥ qalanların sayı: **Mafiya** qalib.
4. Mafiya yoxdur, manyak sağdır, cəmi ≤ 2 nəfər qalıb: **Manyak** qalib.
5. Ardıcıl 3 raund heç kim ölməyib və çıxmayıb: **heç-heçə**.

Raund bir gecə və ondan sonrakı səsvermədir. Sakit raundların sayı səsvermə bitəndə yenilənir: həmin raundda ölən, asılan və ya çıxan varsa 0 olur, yoxsa 1 artır. Qətlsiz birinci raund sayılmır. Canlı oyunçu çıxanda say dərhal 0 olur.

### Çıxanlar

- Brauzer bağlansa və ya internet kəsilsə, yer itmir. Eyni brauzerdən girəndə oyunçu davam edir.
- Oyun gedərkən hər ekranda menyu var: oyunçuların siyahısı, "Otaqdan çıx", hostda isə əlaqəsi kəsilən canlını çıxarmaq.
- "Otaqdan çıx" basan və ya host tərəfindən çıxarılan canlı oyunçu ölü sayılır, həmin mərhələdəki seçimi ləğv olunur.
- Hamı çıxsa, oyun dayanır. Kimsə qayıdanda qaldığı yerdən davam edir.

---

## 4. Chat və səs

| Kim | Lobbi və final | Müzakirə və səsvermə | Gecə | Digər mərhələlər |
|---|---|---|---|---|
| Canlılar | Ümumi | Ümumi | Bağlı | Bağlı |
| Canlı mafiya | Ümumi | Ümumi | Mafiya chatı | Bağlı |
| Ölənlər | Ümumi | Ölülər chatı | Ölülər chatı | Ölülər chatı |
| Tamaşaçı | Ümumi | Yalnız oxuyur | Yalnız oxuyur | Yalnız oxuyur |

- Cədvəl kimin hara **yaza** bildiyini göstərir. Ümumi chatı hamı həmişə oxuyur.
- Lobbi və oyun chatı ayrıdır: oyunda yalnız bu oyunun, lobbidə yalnız lobbinin mesajları görünür.
- Mafiya və ölülər chatını yalnız öz üzvləri görür. Ölən mafiya yeni mafiya mesajlarını görmür.
- Ölən oyunçu ölülər chatında özü ölməzdən əvvəl yazılanları da görür. Chat açılanda bu oyunun son 100 mesajı gəlir.
- Mesaj maksimum 500 simvol, saniyədə 1 mesaj.
- Hər oyunçunun öz rəngi var: chatda, siyahılarda və səslərdə eynidir. Rəng giriş sırasından gəlir, rolla əlaqəsi yoxdur.

**Səs (3-cü mərhələ, yalnız onlayn rejimdə):**

- Lobbi və finalda hamı danışır.
- Müzakirə və səsvermədə canlılar danışır, qalanlar dinləyir.
- Gecə yalnız canlı mafiya öz otağında danışır. Qalan hamı səsdən ayrılır.
- Digər mərhələlərdə səs yoxdur.
- Mikrofonu işləməyən chatla oynayır.

---

## 5. İş bölgüsü

| | Xəyal | Dostu |
|---|---|---|
| Sahə | Oyun məntiqi, baza, API, testlər | Ekranlar, dizayn, chat, səs interfeysi |
| Qovluqlar | `src/engine`, `src/server`, `src/app/api`, `supabase` | `src/app` (`api` xaric), `src/components`, `src/client` |
| Ortaq | `SPEC.md`, `ARCHITECTURE.md`, `src/shared` | `SPEC.md`, `ARCHITECTURE.md`, `src/shared` |

### Mərhələ 0: başlanğıc (birlikdə)

- [ ] Repo, collaborator, `main` qorunur
- [ ] Next.js skeleti, `src/shared/types.ts`
- [ ] Boş sayt Vercel-də açılır

### Mərhələ 1: paralel iş

- [ ] Xəyal: rolların paylanması, gecə, səsvermə, qalib + testlər
- [ ] Xəyal: cədvəllər, API, `buildRoomView`
- [ ] Dostu: saxta `RoomView` datası ilə bütün ekranlar

### Mərhələ 2: ilk oynanan versiya

- [ ] Saxta data real API ilə əvəz olunur, chat işləyir
- [ ] "Eyni otaqda" rejimi ilə real oyun
- [ ] Onlayn rejimdə chatla oyun (səs üçün qrup zəngi istifadə etmək olar)

### Mərhələ 3: səs

- [ ] Xəyal: səs otaqları və tokenlər
- [ ] Dostu: səs interfeysi, kim danışır göstəricisi
- [ ] iPhone və Android-də sınaq

### Mütləq testlər

- [ ] 5-20 oyunçunun hər biri üçün rol sayları düzgündür
- [ ] Birinci gecə heç kim ölmür, həkimin haqqı xərclənmir
- [ ] Məşuqə tək mafiyanı bloklayanda qətl olmur
- [ ] Həkim həm mafiyadan, həm manyakdan qoruyur
- [ ] Mafiya və manyak eyni gecə bir-birini öldürür
- [ ] Mafiya səsverməsi: bərabərlik, "Heç kim", bloklanmış Don
- [ ] Komissarın gülləsi: həkim qoruyur, məşuqə bloklayır, birinci gecə atılmır
- [ ] Gündüz bərabərliyində heç kim asılmır
- [ ] Son səs səsverməni bir dəfə bitirir
- [ ] Qalib şərtlərinin hər biri və sırası
- [ ] `RoomView` şəhərliyə, ölüyə və tamaşaçıya gizli heç nə göstərmir
- [ ] Eyni anda 10 `advance` yalnız bir keçid yaradır
- [ ] Son saniyədə qəbul olunmuş səs nəticəyə düşür
- [ ] Köhnə mərhələnin gecikmiş hərəkəti rədd olunur

### Git qaydaları

- `main`-ə birbaşa push yoxdur, yalnız PR və o biri şəxsin təsdiqi.
- Branch adları: `engine/...`, `api/...`, `ui/...`, `voice/...`
- Hərə öz qovluğunda işləyir. Ortaq faylı dəyişəndə əvvəl yazışın.
- Commit mesajları qısa və konkretdir.
- `.env` faylları repoya düşmür. `.env.example`-da yalnız dəyişən adları olur.

---

## 6. v2 (indi yazılmır)

Serjant, Vəkil, Kamikadze, Şahid, İntiharçı rolları, kamera, statistika.
