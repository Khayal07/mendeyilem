# Mən Deyiləm: arxitektura

Oyun qaydaları `SPEC.md`-dədir. Bu fayl onların texniki həllidir.

## 1. Çərçivə

- 5-20 nəfərlik dost oyunu, bir neçə paralel otaq. İki nəfər yazır, xərc 0, deploy Vercel.
- Qeydiyyat, parol, şəxsi məlumat yoxdur.
- **Qorunan bir şey var: rollar.** Brauzer alətlərini açan adam başqasının rolunu görməməlidir. Bundan artıq təhlükəsizlik qatı qurulmur.
- Prioritet: işlək olsun → rol sızmasın → kod sadə qalsın.

## 2. Ümumi sxem

```mermaid
flowchart LR
  B["Brauzer (Next.js UI)"]
  A["API (Vercel Functions)"]
  E["Engine (təmiz TypeScript)"]
  D[("Supabase Postgres")]
  L["LiveKit Cloud (3-cü mərhələ)"]

  B -->|"hər 2 saniyə GET /state"| A
  B -->|"seçim, səs, mesaj"| A
  A --> E
  A --> D
  A -.->|"otaq açır, bağlayır"| L
  B <-.->|"səs"| L
```

Server hər şeyi bilir, brauzer yalnız öz görə biləcəyini alır. Brauzer bazaya birbaşa qoşulmur.

| Hissə | Seçim |
|---|---|
| UI və API | Next.js (App Router), TypeScript |
| Baza | Supabase Postgres |
| Yenilənmə | Polling, hər 2 saniyə |
| Giriş yoxlaması | Zod |
| Test | Vitest |
| Səs (3-cü mərhələ) | LiveKit Cloud |

## 3. Qatlar

| Qat | Qovluq | Məsuliyyət |
|---|---|---|
| Ortaq | `src/shared` | Tiplər, sabitlər (mafiya cədvəli, müddətlər) |
| Engine | `src/engine` | Bütün oyun qaydaları. Baza, şəbəkə, `Date.now()`, `Math.random()` yoxdur |
| Server | `src/server` | Baza, token yoxlaması, `buildRoomView`, sonra səs |
| API | `src/app/api` | Sorğunu yoxlayır, serveri çağırır |
| Klient | `src/client` | Polling, taymer, API çağırışları |
| UI | `src/app`, `src/components` | Ekranlar, yalnız `src/client` ilə işləyir |

```ts
createGame(playerIds: string[], settings: RoomSettings, rng: Rng): GameState
availableActions(state: GameState, playerId: string): AvailableAction[]
isPhaseComplete(state: GameState, actions: Action[]): boolean
advancePhase(state: GameState, actions: Action[], rng: Rng): GameState
removePlayer(state: GameState, playerId: string): GameState
phaseSeconds(phase: Phase, settings: RoomSettings): number | null
```

`rng` kənardan gəlir: serverdə `crypto`, testdə sabit toxum. Eyni giriş eyni nəticə verir.

## 4. Baza

```sql
create table rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_id uuid,
  settings jsonb not null,
  game_id uuid,
  version int not null default 0,
  last_active_at timestamptz not null default now()
);

create table players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms on delete cascade,
  name text not null,
  token_hash text not null unique,
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  left_at timestamptz
);
create unique index players_name on players (room_id, lower(name)) where left_at is null;
create index players_room on players (room_id);

create table games (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms on delete cascade,
  state jsonb not null,
  phase_id uuid not null default gen_random_uuid(),
  phase_ends_at timestamptz,
  version int not null default 0
);

create table actions (
  phase_id uuid not null,
  game_id uuid not null references games on delete cascade,
  player_id uuid not null references players on delete cascade,
  kind text not null,
  target_id uuid,
  primary key (phase_id, player_id, kind)
);

create table messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references rooms on delete cascade,
  game_id uuid references games on delete cascade,
  channel text not null,
  player_id uuid not null references players on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);
create index messages_room on messages (room_id, id);

alter table rooms enable row level security;
alter table players enable row level security;
alter table games enable row level security;
alter table actions enable row level security;
alter table messages enable row level security;
```

- `games.state`: rollar, canlılar, mərhələ, raund, hadisələr, həkimin və məşuqənin son hədəfi, həkimin özünü seçmək haqqı, son səsvermənin səsləri, sakit raund sayğacı, qalib.
- Hər mərhələnin öz `phase_id`-si var. Hərəkətlər ona bağlıdır, ona görə köhnə mərhələnin gecikmiş sorğusu yeni mərhələyə düşə bilməz.
- RLS açıqdır, policy yoxdur: baza yalnız serverin açarı ilə oxunur.
- İcazələr migrasiyada əl ilə verilir: `service_role` yalnız lazım olanı alır, `anon` və `authenticated` nə cədvələ, nə funksiyaya çata bilir.
- Tam SQL `supabase/migrations`-dadır. Aşağıdakı funksiyalar qısaldılıb.

### Yarış vəziyyətləri

Bir qayda hamısını həll edir: **oyuna hər yazı `games.version`-u artırır, mərhələ keçidi yalnız versiya dəyişməyibsə yazılır.** `version` daxilidir, brauzerə göndərilmir.

```sql
-- Seçim və ya səs. false = gec qaldın, mərhələ bitib.
create function submit_action(p_game uuid, p_phase uuid, p_player uuid, p_kind text, p_target uuid)
returns boolean language plpgsql as $$
begin
  update games set version = version + 1
   where id = p_game and phase_id = p_phase and clock_timestamp() < phase_ends_at;
  if not found then return false; end if;

  -- "Hazıram" basandan sonra seçim dəyişmir
  if exists (select 1 from actions
              where phase_id = p_phase and player_id = p_player and kind = 'ready') then
    return false;
  end if;

  -- Yalnız son seçim qalır: komissar yoxlamadan vurmağa keçə bilər
  if p_kind <> 'ready' then
    delete from actions where phase_id = p_phase and player_id = p_player and kind <> p_kind;
  end if;

  insert into actions (phase_id, game_id, player_id, kind, target_id)
  values (p_phase, p_game, p_player, p_kind, p_target)
  on conflict (phase_id, player_id, kind) do update set target_id = excluded.target_id;
  return true;
end $$;

-- Mərhələ keçidi. false = başqası qabaqladı və ya yeni seçim gəldi, yenidən oxu.
create function commit_game(p_game uuid, p_version int, p_state jsonb, p_seconds int)
returns boolean language plpgsql as $$
begin
  update games
     set state = p_state, version = version + 1, phase_id = gen_random_uuid(),
         phase_ends_at = clock_timestamp() + make_interval(secs => p_seconds)
   where id = p_game and version = p_version;
  return found;
end $$;

revoke execute on function submit_action, commit_game from public, anon, authenticated;
grant execute on function submit_action, commit_game to service_role;
```

Keçidin addımları:

1. Əvvəl `games` sətri, **sonra** `actions` oxunur. Sıra vacibdir.
2. Vaxt bitməyibsə və mərhələ tamamlanmayıbsa (gecə hamı "Hazıram", səsvermədə hamı səs), heç nə edilmir. Vaxt bazanın saatı ilə yoxlanır.
3. Engine yeni vəziyyəti hesablayır.
4. `commit_game` oxunan `version` ilə çağırılır. `false` gəlsə, 1-ci addımdan təkrar, maksimum 3 dəfə. `phase_id` artıq başqadırsa, keçidi başqası edib, bu uğurdur.

Keçid bir funksiyadır (`src/server/transition.ts`) və üç yerdən çağırılır: `/advance`, "Hazıram" və səs, çıxış və çıxarma. **Oyuna sonuncu yazan keçidi yoxlayır**, ona görə eyni anda yazanların heç biri mərhələni açıq qoymur. Seçim və ya çıxış yazılıb, keçid alınmayıbsa, sorğu yenə uğurludur: növbəti `/advance` oyunu davam etdirir.

Oyunçu oyundan çıxanda da eyni yol: `removePlayer` → versiya yoxlaması ilə yazı (`leave_room`), amma mərhələ və vaxt dəyişmir. İstisna: çıxışdan sonra qalib bilinirsə, mərhələ `finished` olur. Onda yeni `phase_id` yazılır, `finished`-in müddəti olmadığı üçün `phase_ends_at` boş qalır. Çıxanın `actions` sətirlərini engine nəzərə almır. Çıxan "Hazıram" basmayan və ya səs verməyən son adam idisə, `leave_room`-dan dərhal sonra `commit_game` çağırılır: çıxanın tokeni artıq yaramadığı üçün otaq yenidən oxunmur, versiyanın dəyişmədiyini `commit_game` özü yoxlayır. Oyunun sonunda hamı birdən çıxdığı üçün çıxış və çıxarma 25 dəfəyə qədər təkrar edilir, cəhdlər arasında 10-60 ms təsadüfi gözləmə var.

Lobbi üçün eyni prinsip `rooms.version` ilədir: giriş, çıxış, ayar, host dəyişməsi və start onu artırır, start oxuduğu versiya ilə yazılır. İki dəfə "Başla" basılsa, ikincisi heç nə etmir. 20 nəfər limiti giriş yazısının içində yoxlanır.

### Atomik yazılar

Yazı bir neçə cədvələ toxunursa və ya yoxlama ilə yazı arasında başqası girə bilərsə, SQL funksiyası ilə gedir. Qalan hər şey versiya şərti ilə adi `UPDATE`-dir.

| Funksiya | Nə edir | Cavab |
|---|---|---|
| `submit_action` | Seçim və ya səs | `false`: gec qaldın |
| `commit_game` | Mərhələ keçidi | `false`: versiya köhnədir |
| `create_room` | Otaq və host birlikdə | `false`: kod tutulub |
| `join_room` | 24 saat, 20 nəfər və ad yoxlaması, sonra giriş | `OK`, `NOT_FOUND`, `ROOM_FULL`, `NAME_TAKEN` |
| `start_game` | Oyun və `rooms.game_id` birlikdə | `false`: versiya köhnədir və ya oyun artıq var |
| `leave_room` | Çıxış, yeni host və oyunun vəziyyəti birlikdə | `false`: versiya köhnədir |
| `read_room` | Bir sorğuda bazanın vaxtı, otaq, oyunçular, oyun, seçimlər və mesajlar | `NOT_FOUND`, `UNAUTHORIZED` və ya məlumat |
| `post_message` | "Saniyədə 1 mesaj" yoxlaması və yazı | `OK`, `TOO_FAST` |

Yeni hostu və vəziyyəti server hesablayır, SQL oyun qaydası bilmir. Onlayn heç kim yoxdursa, `host_id` boş qalır və ilk qayıdan oyunçu host olur. Kilid sırası həmişə `rooms`, `games`, `players`-dir. `post_message` otağın sətrini kilidləyir ki, mesajların `id` sırası yazılma sırası ilə eyni olsun: yoxsa brauzer böyük `id`-ni əvvəl görər və kiçik `id`-li mesaj `after`-dən sonra heç vaxt gəlməz.

## 5. Axınlar

### 5.1 Giriş

1. `POST /join` ad göndərir, server təsadüfi token qaytarır. Bazada tokenin SHA-256 hash-i qalır.
2. Brauzer tokeni `localStorage`-da otaq koduna görə saxlayır və hər sorğuda `Authorization` başlığında göndərir.
3. Səhifə yenilənəndə və ya qayıdanda eyni token eyni oyunçunu tapır.

### 5.2 Yenilənmə

- Brauzer hər **2 saniyədə** `GET /state?after={son mesajın id-si}` çağırır. Cavab tam `RoomView`-dur, chatdan yalnız yeni mesajlar gəlir. İlk çağırışda son 100 mesaj.
- Hədd yalnız baxanın oxuya bildiyi kanallara aiddir: baza hər kanalın son 100 mesajını verir, `buildRoomView` icazəsiz kanalları atıb son 100-ü saxlayır.
- `game.id` dəyişəndə (lobbi → oyun, oyun → lobbi) və oyunçu özü öləndə brauzer chatı təmizləyir və mesajları `after=0` ilə yenidən istəyir.
- İnterval hamı üçün və bütün mərhələlərdə eynidir, ona görə kimin nə etdiyini göstərmir.
- Öz hərəkətindən sonra, vaxt bitəndə və ekrana qayıdanda dərhal soruşur.
- Eyni anda yalnız bir `state` sorğusu gedir.
- `last_seen_at` bu sorğu ilə yenilənir (10 saniyədə bir dəfədən çox yazılmır), `rooms.last_active_at` isə dəqiqədə bir dəfə. Bunu `read_room` özü edir, ayrıca heartbeat yoxdur.
- Oflayn hostun əvəzlənməsi də burada yoxlanır.
- Gizli tabda polling dayanır. Lobbidə və finalda 10 dəqiqə toxunulmasa, dayanır və "Davam et" düyməsi çıxır. Bu, unudulmuş tabların limiti yeməsinin qarşısını alır.

### 5.3 Mərhələ keçidi

Vercel-də fon taymeri yoxdur. Vaxt bitəndə brauzerlər `POST /advance` çağırır, qərarı server verir. Gecə hamı "Hazıram" basanda və səsvermədə hamı səs verəndə keçid son `POST /action`-ın, gözlənilən son adam çıxanda isə `POST /leave` və ya `POST /remove`-un içində olur. Hamı çıxıbsa, qayıdan ilk adam bir mərhələ keçirir və yeni vaxt başlayır.

```mermaid
sequenceDiagram
  participant P as Brauzerlər
  participant A as API
  participant D as Postgres

  P->>A: POST /action (phaseId, hədəf)
  A->>A: canlıdır? rolu uyğundur? hədəf icazəlidir?
  A->>D: submit_action
  Note over P: vaxt bitdi
  P->>A: POST /advance (10 brauzer eyni anda)
  A->>D: games, sonra actions oxunur
  A->>A: advancePhase
  A->>D: commit_game(version)
  Note over A,D: biri yazır, qalanları false alır
  P->>A: GET /state
  A-->>P: hərəyə öz RoomView-u
```

### 5.4 Gizlilik

Brauzerə gedən hər şey bir funksiyadan çıxır: `buildRoomView(viewer, data)`. `GameState` heç vaxt birbaşa qaytarılmır. Baxan dörd növdür: canlı, ölü, tamaşaçı, final.

| Məlumat | Kim görür |
|---|---|
| Öz rolu və seçimləri | Özü |
| Mafiya üzvləri, onların gecə seçimləri | Canlı mafiya |
| Komissarın cavabı, "bloklandın" | Yalnız özü |
| Ölənin rolu | Ayar açıqdırsa hamı |
| Gündüz səsləri | Hamı |
| Kimin "Hazıram" basdığı | Heç kim (yalnız öz düyməsi) |
| Mafiya chatı / ölülər chatı | Canlı mafiya / bu oyunda ölənlər |
| Bütün rollar | Finalda hamı |

Lobbi və oyun chatı ayrıdır: oyunda yalnız `game_id`-si bu oyun olan, lobbidə yalnız `game_id`-si boş olan mesajlar qaytarılır. Əvvəlki oyunun hadisələri yeni oyunda qaytarılmır. Cavab `Cache-Control: no-store` ilə gedir.

### 5.5 Səs (3-cü mərhələ)

Mikrofon icazələrini dəyişmək əvəzinə hər səsli hissənin **öz otağı** var:

| Hissə | Otaq adı | Kim danışır | Kim dinləyir |
|---|---|---|---|
| Lobbi, final | `lobby-{phaseId və ya roomId}` | Hamı | Hamı |
| Müzakirə + səsvermə | `day-{gameId}-{raund}` | Canlılar | Hamı |
| Gecə | `night-{gameId}-{raund}` | Canlı mafiya | Canlı mafiya |

1. Mərhələ dəyişəndə server köhnə otağı silir (hamı ayrılır), yenisini açır.
2. Brauzer `RoomView.voice.room` dəyişdiyini görür, yeni token alıb qoşulur.
3. Token yalnız bir otaq üçündür. Otaq adları təkrarlanmır, ona görə köhnə token ən çoxu artıq boş olan otağa aparır.
4. Gecə hamı ümumi otaqdan ayrılır, ona görə siyahıdan mafiya bilinmir. Həm də gecə yalnız mafiya dəqiqə xərcləyir.
5. Silmə uğursuz olsa, oyun dayanmır: brauzer özü də ayrılır, server növbəti keçiddə yenidən silir. Dost oyunu üçün bu qalıq risk qəbul olunur.

## 6. API

Bütün yollar `/api/rooms` altındadır. Yeganə istisna `GET /api/cron/cleanup`-dır (§8).

| Metod | Yol | İş | Kim |
|---|---|---|---|
| POST | `/` | Otaq yaradır | Hamı |
| POST | `/:code/join` | Otağa girir, token qaytarır | Hamı |
| GET | `/:code/state` | `RoomView` | Üzv |
| PATCH | `/:code/settings` | Ayarlar, lobbidə | Host |
| POST | `/:code/start` | Oyunu başladır | Host |
| POST | `/:code/restart` | Finaldan lobbiyə | Host |
| POST | `/:code/action` | Gecə seçimi, "Hazıram", səs. `phaseId` məcburidir | Canlı |
| POST | `/:code/advance` | Vaxtı bitmiş mərhələni keçirir | Üzv |
| POST | `/:code/messages` | Chat | İcazəsi olan |
| POST | `/:code/remove` | Oyunçunu çıxarır | Host |
| POST | `/:code/leave` | Otaqdan çıxır | Üzv |
| POST | `/:code/voice-token` | LiveKit tokeni (3-cü mərhələ) | İcazəsi olan |

- `start` və `restart` təkrar gəlsə, `OK` qaytarır və heç nə etmir. `advance` vaxt çatmayıbsa da belədir.
- `action`: köhnə `phaseId` və bitmiş vaxt `PHASE_OVER` verir. Təkrar gələn "Hazıram" həmişə `OK`-dir, gecə artıq bitmiş olsa da: ilk cavab şəbəkədə itə bilər.

Sorğu və cavab tipləri: `src/shared/api.ts`. Bütün cavablar `Cache-Control: no-store` ilə gedir.

Xəta: `{ "error": { "code": "NOT_HOST", "message": "..." } }`. Daxili məlumat (SQL, cədvəl adı) cavaba düşmür.

| HTTP | Kodlar |
|---|---|
| 400 | `BAD_REQUEST` (sorğunun forması səhvdir), `BAD_SETTINGS` |
| 401 | `UNAUTHORIZED` (token yaramır və ya oyunçu artıq otaqda deyil: brauzer tokeni silir, ad ekranını açır) |
| 403 | `NOT_HOST`, `NOT_ALLOWED` |
| 404 | `NOT_FOUND` |
| 409 | `NAME_TAKEN`, `ROOM_FULL`, `PHASE_OVER` |
| 429 | `TOO_FAST` |
| 500 | `INTERNAL` (gözlənilməz xəta və ya bütün cəhdlərdən sonra da versiya toqquşması) |

## 7. Ortaq tiplər

Fayl: `src/shared/types.ts`. UI ilə serverin müqaviləsidir, dəyişiklik ayrıca PR ilə olur.

```ts
export type Role =
  | "citizen" | "mafia" | "don" | "commissar"
  | "doctor" | "mistress" | "maniac";

export type Phase =
  | "role_reveal" | "night" | "morning"
  | "discussion" | "voting" | "vote_result" | "finished";

export type Winner = "town" | "mafia" | "maniac" | "draw";
export type Channel = "all" | "mafia" | "dead";

export type ActionKind =
  | "mafia_kill" | "commissar_check" | "commissar_kill"
  | "doctor_save" | "mistress_block" | "maniac_kill"
  | "suspect"   // oyuna təsir etməyən seçim
  | "ready"     // gecə seçimini bağlayır
  | "vote";

export interface RoomSettings {
  mode: "online" | "in_person";
  revealRoleOnDeath: boolean;
  mafiaCount: "auto" | 1 | 2 | 3 | 4;
  roles: { doctor: boolean; don: boolean; mistress: boolean; maniac: boolean };
  votingSeconds: 60 | 120 | 180;
  voice: boolean;        // 3-cü mərhələyə qədər həmişə false
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  online: boolean;
  status: "waiting" | "alive" | "dead"; // waiting = lobbidədir və ya növbəti oyunu gözləyir
  role: Role | null;     // yalnız görməyə icazə varsa dolur
}

export interface AvailableAction {
  kind: ActionKind;
  targetIds: string[];      // icazəli hədəfləri server verir
  chosen: boolean;          // seçim edilib
  chosenId: string | null;  // chosen = true və null: "Heç kim"
}

export interface Ballot {
  voterId: string;
  targetId: string | null;  // null = "Heç kim"
}

export type GameEvent = { id: string; round: number } & (
  | { type: "died" | "lynched" | "left"; playerId: string; role: Role | null }
  | { type: "nobody_died" | "nobody_lynched" | "blocked" }
  | { type: "commissar_result"; playerId: string; result: "mafia" | "maniac" | "clean" }
);

export interface ChatMessage {
  id: number;
  channel: Channel;
  playerId: string;
  name: string;
  text: string;
  createdAt: string;
}

export interface GameView {
  id: string;
  phaseId: string;          // hər /action sorğusunda geri göndərilir
  phase: Phase;
  round: number;
  phaseEndsAt: string | null;
  myRole: Role | null;      // null = tamaşaçı
  actions: AvailableAction[];
  ready: boolean;           // özüm "Hazıram" basmışam
  votes: Ballot[];          // voting və vote_result
  mafiaVotes: Ballot[];     // gecə yalnız canlı mafiyaya
  events: GameEvent[];
  winner: Winner | null;
}

export interface RoomView {
  code: string;
  serverTime: string;       // taymer buna görə hesablanır
  meId: string;
  settings: RoomSettings;
  players: PlayerView[];
  game: GameView | null;    // null = lobbi
  messages: ChatMessage[];  // ?after= verilibsə yalnız yenilər
  canWriteTo: Channel[];
  voice: { room: string | null; canSpeak: boolean };
}
```

## 8. Pulsuz limitlər

Hesab: 10 nəfər, 45 dəqiqə, hər 2 saniyədə sorğu = **13,500 sorğu**, bazadan sorğu başına təxminən 8 kB (fərziyyə).

| Xidmət | Aylıq limit | Bir oyun | Təxminən |
|---|---|---|---|
| Vercel | 1,000,000 çağırış | 13,500 | 74 oyun |
| Supabase | 5 GB çıxan trafik | ~108 MB | 46 oyun |
| LiveKit (3-cü mərhələ) | 5,000 iştirakçı-dəqiqə | ən çox 450 | 11+ səsli oyun |

- 20 nəfərlik oyun bunun iki qatını xərcləyir. Bir qrup üçün kifayətdir.
- 8 kB təxmindir. İlk real oyundan sonra Vercel və Supabase panelində yoxlanır. Çox çıxsa, interval 3 saniyə edilir, bu bir sabitdir.
- Supabase bir həftə az istifadə olunan pulsuz layihəni dayandıra bilər. Oyundan əvvəl sayta girib yoxlayın, dayanıbsa paneldən bərpa olunur.
- Gündə bir dəfə, Bakı vaxtı ilə səhər 6-da Vercel Cron (`vercel.json`) `GET /api/cron/cleanup` çağırır: 24 saatdan köhnə otaqlar silinir, bağlı sətirlər cascade ilə gedir. API belə otağı onsuz da bağlı sayır, ona görə hədd serverin saatı ilə hesablanır. Yol yalnız `CRON_SECRET` ilə açılır, o təyin olunmayıbsa, hamıya bağlıdır.

## 9. Qərarlar

| Qərar | Rədd edilən | Səbəb |
|---|---|---|
| Polling, 2 saniyə | Supabase Realtime, WebSocket | Ayrıca kanal, icazə və gizlilik problemi yoxdur. 2 saniyəlik gecikmə bu oyuna mane olmur |
| `localStorage` tokeni | Cookie sessiyası, CSRF, 7 günlük müddət, logout | Hesab və şəxsi məlumat yoxdur. Oğurlansa, ən pisi bir oyunun rolu görünər |
| Bir `version` sayğacı | Əmr qəbzləri, ayrı reviziyalar, kilid sırası | Eyni yarışları iki kiçik SQL funksiyası bağlayır |
| Hərəkətdə `phaseId` | `commandId`, `clientSeq` | Təkrar sorğu eyni sətri yazır. Klient səsləri növbə ilə göndərir |
| Hər hissəyə ayrı səs otağı | Mikrofon icazələrini dəyişmək | Köhnə icazə və köhnə token problemi yaranmır |
| Limit yalnız chatda | IP və sessiya limitləri cədvəli | Link qrupdadır. Problem olsa, sonra əlavə olunar |

**Bilərəkdən qorunmur:** dostların kənarda yazışması, ekran göstərməsi, eyni adamın iki brauzerdən girməsi.

## 10. Yoxlanmalı risklər

1. Telefonda ekran sönəndə oyunçu oflayn olur. Otaqda ikən ekranı Wake Lock API açıq saxlayır (`src/client/use-wake-lock.ts`), hər telefonda işləməsi real oyunda yoxlanmalıdır.
2. Sorğunun real ölçüsü və CPU vaxtı ilk oyundan sonra ölçülməlidir.
3. iOS Safari-də səs ayrıca sınanmalıdır.
