// Statystyki zabitych tytanów z Lootloga (@lootlog/sdk). Klucz API zostaje na serwerze.
// Zmienne środowiskowe Vercela: LOOTLOG_API_KEY, opcjonalnie LOOTLOG_WORLD i LOOTLOG_GUILD_ID (domyślnie DISCORD_GUILD_ID).
//
// Lootlog nie ma statystyk "per miesiąc", ale /guilds/{id}/stats/kills z period=all zwraca dzienny
// timeline — sumujemy go do miesięcy kalendarzowych (Europe/Warsaw). Rozbicie na tytanów: każdy tytan
// ma własny poziom, więc robimy to samo zapytanie zawężone do npcLevelMin = npcLevelMax = jego lvl.

const CACHE_TTL = 15 * 60 * 1000;
const TIME_ZONE = 'Europe/Warsaw';
const REQUEST_TIMEOUT = 15_000;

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

/** Suma punktów timeline'u per miesiąc: { "2026-11": 12, ... } */
function sumByMonth(points) {
    const months = {};
    for (const { date, kills } of points) {
        if (!kills) continue;
        const key = monthKey(date);
        months[key] = (months[key] || 0) + kills;
    }
    return months;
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

    const topNpcs = await api.killsControllerGetGuildTopNpcs({ guildId }, { world, npcType: 'TITAN', period: 'all', limit: 100 }, opts());

    // Dopasowanie po nazwie; przy duplikatach (różne npcId) bierzemy wpis z największą liczbą zabić.
    const found = new Map();
    for (const npc of topNpcs.topNpcs) {
        const key = normalize(npc.npcName);
        const prev = found.get(key);
        if (!prev || npc.uniqueKills > prev.uniqueKills) found.set(key, npc);
    }

    // Każdy tytan ma własny poziom — zawężamy statystyki do niego. Tytan bez zabić w Lootlogu = zera.
    const titans = await Promise.all(TITANS.map(async name => {
        const npc = found.get(normalize(name));
        if (!npc) return { name, lvl: null, icon: null, total: 0, months: {} };
        const stats = await api.killsControllerGetGuildKillStats(
            { guildId },
            { world, npcTypes: ['TITAN'], period: 'all', npcLevelMin: npc.npcLvl, npcLevelMax: npc.npcLvl },
            opts(),
        );
        return {
            name,
            lvl: npc.npcLvl,
            icon: npc.npcIcon,
            total: stats.overview.guildUniqueKills,
            months: sumByMonth(stats.timeline.points),
        };
    }));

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

module.exports = { getTitanStats, sumByMonth, monthRange };
