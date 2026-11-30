// Statystyki zabitych tytanów z Lootloga (@lootlog/sdk). Klucz API zostaje na serwerze.
// Zmienne środowiskowe Vercela: LOOTLOG_API_KEY, opcjonalnie LOOTLOG_WORLD i LOOTLOG_GUILD_ID (domyślnie DISCORD_GUILD_ID).
//
// Lootlog nie ma statystyk "per miesiąc", ale /guilds/{id}/stats/kills z period=all zwraca dzienny
// timeline — sumujemy go do miesięcy kalendarzowych (Europe/Warsaw). Rozbicie na tytanów: każdy tytan
// ma własny poziom, więc robimy to samo zapytanie zawężone do npcLevelMin = npcLevelMax = jego lvl.

const CACHE_TTL = 15 * 60 * 1000;
const TIME_ZONE = 'Europe/Warsaw';
const REQUEST_TIMEOUT = 15_000;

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
    const base = { world, npcTypes: ['TITAN'] };

    const [overall, topNpcs, killers30d, killersAll] = await Promise.all([
        api.killsControllerGetGuildKillStats({ guildId }, { ...base, period: 'all' }, opts()),
        api.killsControllerGetGuildTopNpcs({ guildId }, { world, npcType: 'TITAN', period: 'all', limit: 50 }, opts()),
        api.killsControllerGetGuildTopKillersByType({ guildId }, { period: '30d', limit: 15 }, opts()),
        api.killsControllerGetGuildTopKillersByType({ guildId }, { period: 'all', limit: 15 }, opts()),
    ]);

    // Ten sam tytan może się powtórzyć (różne npcId) — grupujemy po poziomie.
    const titanByLvl = new Map();
    for (const npc of topNpcs.topNpcs) {
        const prev = titanByLvl.get(npc.npcLvl);
        if (!prev || npc.uniqueKills > prev.uniqueKills) titanByLvl.set(npc.npcLvl, npc);
    }
    const titans = [...titanByLvl.values()].sort((a, b) => a.npcLvl - b.npcLvl);

    const perTitan = await Promise.all(titans.map(async titan => {
        const stats = await api.killsControllerGetGuildKillStats(
            { guildId },
            { ...base, period: 'all', npcLevelMin: titan.npcLvl, npcLevelMax: titan.npcLvl },
            opts(),
        );
        return {
            name: titan.npcName,
            lvl: titan.npcLvl,
            icon: titan.npcIcon,
            total: stats.overview.guildUniqueKills,
            months: sumByMonth(stats.timeline.points),
        };
    }));

    const totals = sumByMonth(overall.timeline.points);
    const firstMonth = Object.keys(totals).sort()[0];
    const mapKillers = list => (list || []).map(k => ({ name: k.member.name, avatar: k.member.avatar, kills: k.totalParticipations }));

    return {
        generatedAt: new Date().toISOString(),
        world: world || null,
        totalKills: overall.overview.guildUniqueKills,
        untimedKills: overall.timeline.untimedKills,
        months: monthRange(firstMonth).map(key => ({ month: key, kills: totals[key] || 0 })),
        titans: perTitan,
        topKillers: { last30d: mapKillers(killers30d.TITAN), all: mapKillers(killersAll.TITAN) },
    };
}

async function getTitanStats() {
    if (cache && cache.expiresAt > Date.now()) return cache.data;
    const data = await fetchFresh();
    cache = { data, expiresAt: Date.now() + CACHE_TTL };
    return data;
}

module.exports = { getTitanStats, sumByMonth, monthRange };
