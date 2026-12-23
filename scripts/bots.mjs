// Oyunu tək sınamaq üçün botlar. İstifadəsi:
//   node scripts/bots.mjs KOD 6                    hazır otağa 6 bot girir, host sənsən
//   node scripts/bots.mjs new 7                    botlar özləri: otaq yaradır və qalibə qədər oynayır
//   node scripts/bots.mjs KOD 6 https://sayt.app   başqa ünvan (standart: http://localhost:3000)
// Ctrl+C: botlar otaqdan çıxır. Tokenlər və botların rolları ekrana yazılmır.

const POLL_MS = 2_000;
const MAX_BOTS = 20;
const NONE_CHANCE = 0.1; // "Heç kim" seçməyin ehtimalı

const [target, countText, baseUrl = "http://localhost:3000"] = process.argv.slice(2);
const count = Number(countText);
if (!target || !Number.isInteger(count) || count < 1 || count > MAX_BOTS) {
  console.error("İstifadə: node scripts/bots.mjs <KOD | new> <bot sayı, 1-20> [ünvan]");
  process.exit(1);
}
const isNewRoom = target === "new";

const PHASES = {
  role_reveal: "Rollar paylandı", night: "Gecə", morning: "Səhər", discussion: "Müzakirə",
  voting: "Səsvermə", vote_result: "Səsvermənin nəticəsi", finished: "Oyun bitdi",
};
const WINNERS = { town: "Şəhər qalib gəldi", mafia: "Mafiya qalib gəldi", maniac: "Manyak qalib gəldi", draw: "Heç-heçə" };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const between = (min, max) => min + Math.random() * (max - min);
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const log = (text) => console.log(`${new Date().toLocaleTimeString("az")}  ${text}`);

class RequestError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

async function api(method, path, { token, body } = {}) {
  const response = await fetch(new URL(`/api/rooms${path}`, baseUrl), {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body && JSON.stringify(body),
  });
  const result = await response.json().catch(() => null);
  if (response.ok && result) return result;
  throw new RequestError(result?.error?.code ?? "INTERNAL", result?.error?.message ?? `HTTP ${response.status}`);
}

const bots = [];
let isStopping = false;

function send(bot, method, path, body) {
  return api(method, `/${bot.code}${path}`, { token: bot.token, body });
}

// Ad tutulubsa, növbəti nömrə yoxlanır.
let lastNumber = 0;
async function enter(path) {
  for (;;) {
    lastNumber += 1;
    const name = `Bot ${lastNumber}`;
    try {
      const { code, token } = await api("POST", path, { body: { name } });
      const bot = { name, code, token, active: true };
      bots.push(bot);
      return bot;
    } catch (error) {
      if (error.code !== "NAME_TAKEN" || lastNumber > 100) throw error;
    }
  }
}

// Hər mərhələdə bir dəfə: təsadüfi gecikmə, seçim, gecədirsə "Hazıram".
async function act(bot, { phaseId, phase, actions, ready }) {
  if (bot.actedIn === phaseId || actions.length === 0 || ready) return;
  bot.actedIn = phaseId;
  await wait(between(1_000, 8_000));
  if (isStopping || !bot.active) return;
  const { kind, targetIds } = pick(actions); // komissar ya yoxlayır, ya vurur
  const targetId = targetIds.length === 0 || Math.random() < NONE_CHANCE ? null : pick(targetIds);
  await send(bot, "POST", "/action", { phaseId, kind, targetId });
  if (phase === "night") {
    await wait(between(500, 3_000));
    await send(bot, "POST", "/action", { phaseId, kind: "ready", targetId: null });
  }
}

// Gedişatı yalnız birinci işləyən bot yazır.
let shownPhase = null;
const shownEvents = new Set();
function report(bot, { game, players }) {
  if (bot !== bots.find((b) => b.active)) return;
  const nameOf = (id) => players.find((p) => p.id === id)?.name ?? "?";
  for (const event of game?.events ?? []) {
    const key = `${game.id}:${event.id}`;
    if (shownEvents.has(key)) continue;
    shownEvents.add(key);
    if (event.type === "died") log(`   ${nameOf(event.playerId)} gecə öldü`);
    if (event.type === "lynched") log(`   ${nameOf(event.playerId)} asıldı`);
    if (event.type === "left") log(`   ${nameOf(event.playerId)} oyundan çıxdı`);
    if (event.type === "nobody_died") log("   Gecə heç kim ölmədi");
    if (event.type === "nobody_lynched") log("   Heç kim asılmadı");
  }
  const phase = game?.phaseId ?? "lobby";
  if (phase === shownPhase) return;
  shownPhase = phase;
  if (!game) return log("Lobbi: oyunun başlaması gözlənilir");
  const alive = players.filter((p) => p.status === "alive").length;
  log(`${PHASES[game.phase]} (raund ${game.round}, sağ: ${alive})`);
  if (game.winner) log(WINNERS[game.winner]);
}

async function play(bot) {
  await wait(between(0, POLL_MS)); // sorğular eyni ana düşməsin
  while (!isStopping && bot.active) {
    try {
      const view = await send(bot, "GET", "/state");
      const { game, serverTime } = view;
      report(bot, view);
      if (game) {
        // Gözləmədən gedir ki, state sorğusu dayanmasın: yoxsa bot oflayn görünər.
        act(bot, game).catch((error) => explain(bot, error));
        if (game.phaseEndsAt && Date.parse(serverTime) >= Date.parse(game.phaseEndsAt)) {
          await send(bot, "POST", "/advance");
        }
        if (isNewRoom && game.phase === "finished") return;
      }
    } catch (error) {
      explain(bot, error);
    }
    await wait(POLL_MS);
  }
}

function explain(bot, error) {
  if (isStopping || error.code === "PHASE_OVER") return; // gec qalmaq adi haldır
  if (error.code === "UNAUTHORIZED" || error.code === "NOT_FOUND") {
    if (bot.active) log(`${bot.name} artıq otaqda deyil`);
    bot.active = false;
    return;
  }
  log(`${bot.name}: ${error.message}`);
}

async function stop() {
  if (isStopping) return;
  isStopping = true;
  if (bots.length === 0) return;
  await Promise.all(bots.filter((b) => b.active).map((b) => send(b, "POST", "/leave").catch(() => {})));
  log("Botlar otaqdan çıxdı");
}
process.on("SIGINT", () => stop().then(() => process.exit(0)));

async function main() {
  const host = isNewRoom ? await enter("") : null;
  const code = host?.code ?? target.toUpperCase();
  while (bots.length < count) await enter(`/${code}/join`);
  log(`Otaq ${code}: ${bots.length} bot girdi`);

  if (host) {
    // Sınaq qısa olsun deyə səsvermə ən az vaxtdadır.
    const { settings } = await send(host, "GET", "/state");
    await send(host, "PATCH", "/settings", { ...settings, votingSeconds: 60 });
    await send(host, "POST", "/start");
  }
  await Promise.all(bots.map(play));
}

try {
  await main();
} catch (error) {
  log(error instanceof RequestError ? error.message : `${baseUrl} cavab vermir: ${error.message}`);
  process.exitCode = 1;
}
await stop();
