// Statystyki zabitych tytanów z Lootloga (@lootlog/sdk). Klucz API zostaje na serwerze.
// Zmienne środowiskowe Vercela: LOOTLOG_API_KEY, opcjonalnie LOOTLOG_WORLD i LOOTLOG_GUILD_ID (domyślnie DISCORD_GUILD_ID).
//
// Zabicia liczymy z lootów: statystyki zabić Lootloga filtrują tylko po typie i poziomie NPC, a nam
// chodzi o konkretnego tytana po nazwie. Każdy loot z tytana = jedna walka; grupujemy po miesiącach
// kalendarzowych (Europe/Warsaw).

const CACHE_TTL = 15 * 60 * 1000;
const TIME_ZONE = 'Europe/Warsaw';
const REQUEST_TIMEOUT = 15_000;
// Ile miesięcy wstecz (plus bieżący) liczymy i ile maks. stron lootów (po 100) pobieramy.
const HISTORY_MONTHS = 12;
const MAX_LOOT_PAGES = 80;

// Tytany pokazywane na stronie, w tej kolejności (jak MAP_CONFIG w src/modules/tytan-helper.js).
const TITANS = [
    'Tanroth',
    'Barbatos Smoczy Strażnik',
    'Tezcatlipoca',
    'Maddok Magua',
    'Przyzywacz Demonów',
    'Łowczyni Wspomnień',
    'Versus Zoons',
    'Piekielny Arcymag',
    'Renegat Baulus',
];

const normalize = name => String(name || '').trim().toLowerCase();

const env = name => (process.env[name] || '').trim().replace(/^["']|["']$/g, '');

let sdkPromise = null;
let cache = null; // { data, expiresAt }

// SDK jest tylko ESM — ładujemy go dynamicznie z CommonJS i konfigurujemy raz na instancję.
function loadSdk() {
    if (!sdkPromise) {
        sdkPromise = Promise.all([import('@lootlog/sdk'), import('@lootlog/sdk/main')]).then(([core, main]) => {
            const apiKey = env('LOOTLOG_API_KEY');
            if (!apiKey) throw new Error('Brak LOOTLOG_API_KEY');
            core.configureLootlogApi({ apiKey, environment: 'production' });
            return main;
        });
        sdkPromise.catch(() => { sdkPromise = null; });
    }
    return sdkPromise;
}

const monthFormat = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit' });
const monthKey = iso => monthFormat.format(new Date(iso)).slice(0, 7); // "2026-11"

/** Początek miesiąca sprzed HISTORY_MONTHS miesięcy (z zapasem dnia na strefę czasową), ISO. */
function historyStart() {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS, 1) - 24 * 60 * 60 * 1000).toISOString();
}

/** Ciągła lista miesięcy od najstarszego z danymi do bieżącego (puste miesiące też się liczą do porównań). */
function monthRange(first) {
    const now = monthKey(new Date().toISOString());
    const result = [];
    let [y, m] = (first || now).split('-').map(Number);
    for (;;) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        result.push(key);
        if (key >= now) break;
        if (++m > 12) { m = 1; y++; }
    }
    return result;
}

async function fetchFresh() {
    // Organizacja w Lootlogu = serwer Discorda tajnych dodatków (LOOTLOG_GUILD_ID tylko, gdyby to był inny serwer).
    const guildId = env('LOOTLOG_GUILD_ID') || env('DISCORD_GUILD_ID');
    if (!guildId) throw new Error('Brak LOOTLOG_GUILD_ID / DISCORD_GUILD_ID');
    const world = env('LOOTLOG_WORLD') || undefined;
    const api = await loadSdk();
    const opts = () => ({ signal: AbortSignal.timeout(REQUEST_TIMEOUT) });

    // Wszystkie looty z tytanów od początku okresu (strona po stronie, od najnowszych).
    // Jeden loot = jedna walka; ten sam loot zgłoszony przez kilka osób ma wspólne uniqueId.
    const since = historyStart();
    const now = new Date();
    const firstMonthKey = `${new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - HISTORY_MONTHS, 15)).toISOString().slice(0, 7)}`;
    const byName = new Map(TITANS.map(name => [normalize(name), { name, lvl: null, icon: null, total: 0, months: {} }]));
    const seen = new Set();
    let cursor;
    for (let page = 0; page < MAX_LOOT_PAGES; page++) {
        const res = await api.lootsControllerFetchLootsByGuildId(
            { guildId },
            { world, npcTypes: ['TITAN'], createdAtMin: since, limit: 100, ...(cursor ? { cursor } : {}) },
            opts(),
        );
        for (const loot of res.items) {
            const key = loot.uniqueId || String(loot.id);
            if (seen.has(key)) continue;
            seen.add(key);
            // Po nazwie potwora, nie po poziomie.
            const npc = loot.npcs.find(n => byName.has(normalize(n.name)));
            if (!npc) continue;
            const titan = byName.get(normalize(npc.name));
            const month = monthKey(loot.createdAt);
            if (month < firstMonthKey) continue; // dzień zapasu przed początkiem okresu
            titan.months[month] = (titan.months[month] || 0) + 1;
            titan.total++;
            if (titan.lvl == null && npc.lvl != null) titan.lvl = npc.lvl;
            if (!titan.icon && npc.icon) titan.icon = npc.icon;
        }
        cursor = res.nextCursor;
        if (!cursor || !res.items.length) break;
    }
    const titans = [...byName.values()];

    // Suma tylko z tytanów z listy.
    const totals = {};
    for (const t of titans) for (const [key, kills] of Object.entries(t.months)) totals[key] = (totals[key] || 0) + kills;
    const firstMonth = Object.keys(totals).sort()[0];

    return {
        generatedAt: new Date().toISOString(),
        world: world || null,
        totalKills: titans.reduce((sum, t) => sum + t.total, 0),
        months: monthRange(firstMonth).map(key => ({ month: key, kills: totals[key] || 0 })),
        titans,
    };
}

async function getTitanStats() {
    if (cache && cache.expiresAt > Date.now()) return cache.data;
    const data = await fetchFresh();
    cache = { data, expiresAt: Date.now() + CACHE_TTL };
    return data;
}

module.exports = { getTitanStats, monthRange };
