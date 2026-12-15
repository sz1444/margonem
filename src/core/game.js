import { win } from './env.js';

export const isNewInterface = () => typeof win.Engine !== 'undefined';

/** Stary interfejs (SI): gra trzyma wybrany interfejs w ciasteczku „interface” (si / ni); bez ciasteczka — brak silnika NI. */
export const isClassicInterface = () => {
    const m = document.cookie.match(/(?:^|;\s*)interface=([^;]*)/);
    return m ? m[1] === 'si' : !isNewInterface();
};

export function isGameReady() {
    const heroLoaded = win.Engine?.hero?.d?.id || win.hero?.id || win.g?.hero?.id;
    return !!heroLoaded && typeof win._g === 'function';
}

export function getHeroName(fallback = null) {
    return win.Engine?.hero?.d?.nick || win.hero?.nick || fallback;
}

export function getHeroId() {
    return win.Engine?.hero?.d?.id ?? win.hero?.id ?? win.g?.hero?.id ?? null;
}

export function getClanId() {
    return win.Engine?.hero?.d?.clan?.id || win.hero?.clan?.id || null;
}

export function getMapName(fallback = '???') {
    return win.Engine?.map?.d?.name || win.map?.name || fallback;
}

export function getWorldName() {
    if (win.Engine?.worldConfig?.getWorldName) return win.Engine.worldConfig.getWorldName();
    if (win.g?.worldname) return win.g.worldname;
    const host = location.hostname.split('.');
    return host.length > 2 ? host[0] : '';
}

/** Wysyła komendę do serwera gry, np. "party&a=disband". */
export function sendRequest(query) {
    if (typeof win._g === 'function') return win._g(query);
    if (typeof win.Engine?.sendRequest === 'function') return win.Engine.sendRequest(query);
}

// --- ekwipunek ---

export function getInventoryItems() {
    if (isNewInterface()) return win.Engine?.items?.fetchLocationItems('g') ?? [];
    return Object.values(win.g?.item ?? {}).filter(i => i && i.loc === 'g');
}

export function getItemElement(item) {
    return document.querySelector(isNewInterface() ? `.item-id-${item.id}` : `#item${item.id}`);
}

// --- walka ---

export function isInBattle() {
    if (win.Engine?.lock) return win.Engine.lock.check('battle');
    if (win.g?.battle) return Object.keys(win.g.battle).length > 0;
    return !!document.querySelector('.battle-window, #battle');
}

/** Walka z potworami (NPC mają ujemne id w warriorsList). */
export function isPvEBattle() {
    if (!win.Engine?.battle?.show) return false;
    const warriors = win.Engine.battle.warriorsList || {};
    return Object.keys(warriors).some(id => Number(id) < 0);
}

// --- grupa ---

export function isInParty() {
    try {
        if (win.Engine?.party) {
            const members = win.Engine.party.getMembers();
            return !!members && members.size > 0;
        }
        if (win.g?.party) return Object.keys(win.g.party).length > 0;
    } catch {}
    return false;
}

export function isPartyLeader() {
    try {
        const myId = getHeroId();
        if (win.Engine?.party) {
            const members = win.Engine.party.getMembers();
            if (members) for (const [, m] of members) if (m.leader) return m.id === myId;
        }
        if (win.g?.party) {
            for (const [id, m] of Object.entries(win.g.party)) if (m.leader) return +id === myId;
        }
    } catch {}
    return false;
}

/** Członkowie grupy jako [{ id, nick, prof }] (z bohaterem włącznie); prof bywa pusty, gdy silnik go nie podaje. */
export function getPartyMembers() {
    try {
        if (win.Engine?.party) {
            const members = win.Engine.party.getMembers();
            return members ? [...members.values()].map(m => ({ id: +m.id, nick: m.nick ?? m.name ?? String(m.id), prof: m.prof ?? m.d?.prof ?? null })) : [];
        }
        if (win.g?.party) return Object.entries(win.g.party).map(([id, m]) => ({ id: +id, nick: m.nick ?? String(id), prof: m.prof ?? null }));
    } catch {}
    return [];
}

/**
 * Inni gracze na mapie jako [{ id, nick, lvl, prof, account, relation, clanId, afk, inBattle }].
 * prof: 'w' woj, 'p' pal, 'b' tanc, 'h' łowca, 'm' mag, 't' trop.
 * relation: w nowym interfejsie liczba (SocietyData.RELATION: 2 przyjaciel, 4 klan, 5 sojusz),
 * w starym tekst ('fr', 'cl', 'cl-fr', ...).
 * afk: duch (stasis), inBattle: emotka walki nad graczem — tak samo sprawdza to lista „Kto tu jest”.
 */
export function getMapPlayers() {
    try {
        const list = win.Engine?.others ? win.Engine.others.check() : win.g?.other;
        return Object.values(list ?? {}).map(o => {
            const d = o?.d ?? o;
            const id = +d.id;
            return {
                id,
                nick: d.nick,
                lvl: d.lvl,
                prof: d.prof,
                account: d.account,
                relation: d.relation ?? '',
                clanId: d.clan?.id ?? d.clan ?? null,
                afk: o?.stasis === 1 || d.stasis === 1,
                inBattle: !!win.Engine?.emotions?.checkEmoExist?.(id, 1, 'battle'),
            };
        }).filter(p => p.id && p.nick);
    } catch {}
    return [];
}

export function inviteToParty(id) {
    sendRequest(`party&a=inv&id=${id}`);
}

export function disbandParty() {
    sendRequest('party&a=disband');
}

/** Wyrzuca gracza z grupy (tylko lider). */
export function kickFromParty(id) {
    sendRequest(`party&a=rm&id=${id}`);
}

/** Przekazuje dowodzenie grupą (tylko lider). */
export function givePartyLead(id) {
    sendRequest(`party&a=give&id=${id}`);
}

export function leaveParty() {
    const id = getHeroId();
    if (id) sendRequest(`party&a=rm&id=${id}`);
}
