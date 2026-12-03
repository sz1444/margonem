// Auto grupa do titan-party: skład wg profesji wpisany ręcznie, wybór po godzinach na tytanach,
// a wyróżnieni gracze (priorytet) mają pierwszeństwo nawet przed godzinami. Wszystko w localStorage.
import { injectStyle, isolateWheel, isTypingTarget } from '../../core/dom.js';
import { keyLabel, matchesBinding, captureNextKey, MODIFIER_KEYS } from '../../core/keyboard.js';
import { win } from '../../core/env.js';
import { loadJSON, saveJSON } from '../../core/storage.js';
import {
    getClanId, getHeroId, getPartyMembers, isInParty, isPartyLeader, inviteToParty, kickFromParty,
} from '../../core/game.js';
import { makeDraggable } from '../../core/drag.js';

const COMP_KEY = 'tpq_auto_comp';
const PRIO_KEY = 'tpq_priority';
const POS_KEY = 'tpq_auto_pos';
const HOTKEY_KEY = 'tpq_auto_hotkey';

// Grupa: bohater + 9.
const PARTY_SIZE = 10;
const MAX_INVITED = PARTY_SIZE - 1;
const CLAN_TIMEOUT = 6000;

// Kolejność jak w oknie grupy gry.
const PROFS = [
    { code: 'b', name: 'Tancerz' },
    { code: 'w', name: 'Wojownik' },
    { code: 'p', name: 'Paladyn' },
    { code: 'm', name: 'Mag' },
    { code: 't', name: 'Tropiciel' },
    { code: 'h', name: 'Łowca' },
];

const CSS = `
    #tpqPanel .tpq-auto-btn.on { filter: hue-rotate(-110deg) saturate(1.6); }
    /* Ikonki w nagłówku jak przyciski okna gry: bez ramki i tła, szare, białe po najechaniu. */
    #tpqPanel .pqi-select-party, #tpqPanel .tpq-auto-cfg {
        position: absolute; top: 6px; z-index: 2; cursor: pointer;
        width: 14px; height: 14px; display: flex; align-items: center; justify-content: center;
        border: none; border-radius: 0; background: none; box-shadow: none;
        color: rgba(255,255,255,0.55); font-size: 12px; font-weight: 400; line-height: 1;
        text-shadow: 0 0 2px #000, 0 1px 1px #000; transition: color 0.1s;
    }
    #tpqPanel .pqi-select-party { right: 30px; }
    #tpqPanel .tpq-auto-cfg { right: 45px; font-size: 13px; }
    #tpqPanel .pqi-select-party:hover, #tpqPanel .tpq-auto-cfg:hover { color: #fff; background: none; }
    #tpqAutoPanel .tpqa-key { flex: 1; min-width: 0; height: 18px; line-height: 16px; box-sizing: border-box; padding: 0 4px; text-align: center; color: #eee; background: rgba(0,0,0,0.45); border: 1px solid rgba(255,255,255,0.2); border-radius: 2px; }
    #tpqAutoPanel .tpqa-key.rec { color: #fc3e40; border-color: #fc3e40; }
    #tpqPanel .tpq-auto-msg { font-size: 10px; color: #ccc; text-align: center; padding-top: 2px; }
    #tpqPanel .tpq-auto-msg:empty { display: none; }
    /* Wyróżniony gracz: złota gwiazdka przed nickiem, nigdy nie wyszarzony. */
    /* Wyróżniony: złoty pasek z lewej (gradient, żeby nie zabić zielonej ramki zaznaczenia). */
    #tpqPanel .pqi-row.tpq-prio { background-image: linear-gradient(90deg, #e8d25a 2px, transparent 2px); }
    /* Gwiazdka w wierszu: przełącza wyróżnienie. */
    #tpqPanel .tpq-star {
        flex-shrink: 0; width: 12px; text-align: center; cursor: pointer; font-size: 12px; line-height: 1;
        color: rgba(255,255,255,0.35); transition: color 0.1s;
    }
    #tpqPanel .tpq-star:hover { color: #fff; }
    #tpqPanel .tpq-star.on { color: #e8d25a; }
    #tpqPanel .tpq-star.on:hover { color: #fc3e40; }

    #tpqAutoPanel { position: absolute !important; z-index: 101 !important; width: 270px; }
    #tpqAutoPanel .content { padding: 3px 4px 4px; font-size: 11px; color: #ddd; }
    #tpqAutoPanel .tpqa-title { display: flex; justify-content: space-between; align-items: center; margin: 4px 0 2px; color: rgba(255,255,255,0.7); font-weight: 600; font-size: 10px; }
    #tpqAutoPanel .tpqa-title:first-child { margin-top: 0; }
    #tpqAutoPanel .tpqa-comp { display: grid; grid-template-columns: repeat(6, 1fr); gap: 2px; }
    #tpqAutoPanel .tpqa-comp label { display: flex; flex-direction: column; align-items: center; gap: 1px; font-size: 10px; color: #ccc; }
    #tpqAutoPanel input {
        box-sizing: border-box; width: 100%; height: 18px; padding: 0 3px; font-size: 11px; color: #eee;
        background: rgba(0,0,0,0.45); border: 1px solid rgba(255,255,255,0.2); border-radius: 2px; outline: none;
    }
    #tpqAutoPanel input:focus { border-color: rgba(255,255,255,0.5); }
    #tpqAutoPanel .tpqa-comp input { text-align: center; -moz-appearance: textfield; }
    #tpqAutoPanel .tpqa-comp input::-webkit-inner-spin-button { -webkit-appearance: none; }
    #tpqAutoPanel .tpqa-sum.over { color: #e06c6c; }
    #tpqAutoPanel .tpqa-line { display: flex; gap: 2px; align-items: center; margin-bottom: 2px; }
    #tpqAutoPanel .tpqa-line .button { flex-shrink: 0; margin: 0; min-width: 0; width: auto !important; padding: 0 6px; }
    #tpqAutoPanel .tpqa-line .button .label { font-size: 10px; white-space: nowrap; }
    #tpqAutoPanel .tpqa-list { max-height: 150px; overflow-y: auto; }
    #tpqAutoPanel .tpqa-list:empty { display: none; }
    /* Scroll jak w oknach gry: cienki, brązowy suwak na ciemnym tle. */
    /* scrollbar-width w Chrome wyłącza ::-webkit-scrollbar — więc tylko dla Firefoksa. */
    @supports not selector(::-webkit-scrollbar) {
        #tpqAutoPanel *, #tpqPanel * { scrollbar-width: thin; scrollbar-color: #5a4734 rgba(0,0,0,0.4); }
    }
    #tpqAutoPanel ::-webkit-scrollbar, #tpqPanel ::-webkit-scrollbar { width: 4px; height: 4px; }
    #tpqAutoPanel ::-webkit-scrollbar-track, #tpqPanel ::-webkit-scrollbar-track { background: rgba(0,0,0,0.4); border-radius: 2px; }
    #tpqAutoPanel ::-webkit-scrollbar-thumb, #tpqPanel ::-webkit-scrollbar-thumb { background: #5a4734; border-radius: 2px; }
    #tpqAutoPanel ::-webkit-scrollbar-thumb:hover, #tpqPanel ::-webkit-scrollbar-thumb:hover { background: #7a6248; }
    #tpqAutoPanel .tpqa-list { padding-right: 2px; }
    #tpqAutoPanel .tpqa-item { display: flex; align-items: center; gap: 4px; padding: 1px 3px; margin-bottom: 1px; background: rgba(0,0,0,0.25); border-radius: 2px; }
    #tpqAutoPanel .tpqa-item .nick { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #tpqAutoPanel .tpqa-item .meta { color: rgba(255,255,255,0.5); font-size: 10px; white-space: nowrap; }
    #tpqAutoPanel .tpqa-item .meta.here { color: #5fd88a; }
    #tpqAutoPanel .tpqa-act { cursor: pointer; color: rgba(255,255,255,0.5); padding: 0 2px; font-weight: 700; }
    #tpqAutoPanel .tpqa-act:hover { color: #fff; }
    #tpqAutoPanel .tpqa-act.rm:hover { color: #fc3e40; }
    #tpqAutoPanel .tpqa-act.done { color: #e8d25a; cursor: default; }
    /* Lista klanu: klik w wiersz = dodaj do wyróżnionych; już dodani z gwiazdką, bez klikania. */
    #tpqAutoPanel #tpqaClanList .tpqa-item { cursor: pointer; }
    #tpqAutoPanel #tpqaClanList .tpqa-item:hover { filter: brightness(1.3); }
    #tpqAutoPanel #tpqaClanList .tpqa-item.done { cursor: default; filter: none; }
    #tpqAutoPanel #tpqaClanList .tpqa-item.done .nick::before { content: '★ '; color: #e8d25a; }
    #tpqAutoPanel .tpqa-clear { cursor: pointer; font-weight: 400; color: rgba(255,255,255,0.5); margin-left: 6px; }
    #tpqAutoPanel .tpqa-clear:hover { color: #fc3e40; }
    #tpqAutoPanel .tpqa-clear.confirm { color: #fc3e40; }
    #tpqAutoPanel .tpqa-hint { color: rgba(255,255,255,0.45); font-size: 10px; font-style: italic; padding: 1px 3px; }
`;

const PANEL_HTML = `
    <div class="header-label-positioner" id="tpqaHeader">
        <div class="draggable-window-element ui-draggable-handle"></div>
        <div class="header-label">
            <div class="left-decor"></div>
            <div class="right-decor"></div>
            <div class="text">Auto grupa</div>
        </div>
    </div>
    <div class="content">
        <div class="tpqa-title"><span>Klawisz auto grupy</span></div>
        <div class="tpqa-line">
            <div class="tpqa-key" id="tpqaKey"></div>
            <div class="button green small" id="tpqaKeyRec"><div class="background"></div><div class="label">Przypisz</div></div>
            <div class="button green small" id="tpqaKeyClear" title="Usuń klawisz"><div class="background"></div><div class="label">✕</div></div>
        </div>
        <div class="tpqa-title"><span>Skład (z tobą)</span><span class="tpqa-sum" id="tpqaSum"></span></div>
        <div class="tpqa-comp" id="tpqaComp">
            ${PROFS.map(p => `<label title="${p.name}">${p.code}<input type="number" min="0" max="${PARTY_SIZE}" data-prof="${p.code}"></label>`).join('')}
        </div>
        <div class="tpqa-title"><span>Dodaj wyróżnionego</span><span id="tpqaClanInfo"></span></div>
        <div class="tpqa-line">
            <input id="tpqaNick" placeholder="Nick — szukaj w klanie" autocomplete="off">
            <div class="button green small" id="tpqaAdd" title="Dodaj wpisany nick (także spoza klanu)"><div class="background"></div><div class="label">Dodaj</div></div>
            <div class="button green small" id="tpqaClanBtn" title="Pobierz z gry listę członków klanu"><div class="background"></div><div class="label">Klan</div></div>
        </div>
        <div class="tpqa-list" id="tpqaClanList"></div>
        <div class="tpqa-title"><span>Wyróżnieni (priorytet)</span><span><span id="tpqaPrioCount"></span><span class="tpqa-clear" id="tpqaClearAll" title="Usuń wszystkich wyróżnionych">wyczyść wszystko</span></span></div>
        <div class="tpqa-list" id="tpqaPrio"></div>
    </div>
    <div class="close-button-corner-decor">
        <button type="button" class="close-button" id="tpqaClose"><div class="ie-icon ie-icon-close"></div></button>
    </div>
    <div class="border-image"></div>
`;

const escapeHtml = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const lower = s => String(s ?? '').trim().toLowerCase();
const metaText = p => (p.lvl ? `${p.lvl}${p.prof ?? ''}` : p.prof ?? '');

// --- konfiguracja (localStorage) ---

function loadComp() {
    const saved = loadJSON(COMP_KEY, {});
    return Object.fromEntries(PROFS.map(p => [p.code, Math.max(0, Math.min(PARTY_SIZE, Number(saved[p.code]) || 0))]));
}

/** [{ nick, lvl, prof }] — kolejność dodania = kolejność priorytetu. */
let priority = loadJSON(PRIO_KEY, []).filter(p => p?.nick);
let prioRankByNick = new Map();
const rebuildRanks = () => { prioRankByNick = new Map(priority.map((p, i) => [lower(p.nick), i])); };
rebuildRanks();

function savePriority() {
    saveJSON(PRIO_KEY, priority);
    rebuildRanks();
}

export const isPriority = p => prioRankByNick.has(lower(p.nick));

/** Gwiazdka w wierszu listy (rowExtraHtml titan-party). */
export const starHtml = p => (isPriority(p)
    ? '<span class="tpq-star on" title="Usuń z wyróżnionych">★</span>'
    : '<span class="tpq-star" title="Wyróżnij (priorytet w auto grupie)">☆</span>');
/** Pozycja na liście wyróżnionych; reszta za nimi. */
export const prioRank = p => prioRankByNick.get(lower(p.nick)) ?? Number.MAX_SAFE_INTEGER;

// --- członkowie klanu z silnika gry ---

const PROF_CODES = new Set(PROFS.map(p => p.code));
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

/** Lista w formacie płaskim [id, nick, lvl, prof, ...]: długość rekordu z odstępów między kodami profesji. */
function parseFlatMembers(list) {
    const profIdx = list.map((v, i) => (PROF_CODES.has(v) ? i : -1)).filter(i => i >= 0);
    if (!profIdx.length) return [];
    const diffs = new Map();
    for (let i = 1; i < profIdx.length; i++) {
        const d = profIdx[i] - profIdx[i - 1];
        diffs.set(d, (diffs.get(d) ?? 0) + 1);
    }
    const stride = diffs.size ? [...diffs].sort((a, b) => b[1] - a[1])[0][0] : list.length;
    const off = profIdx[0] % stride;
    const out = [];
    for (let start = 0; start + stride <= list.length; start += stride) {
        const rec = list.slice(start, start + stride);
        const nickIdx = rec.findIndex((v, j) => j !== off && typeof v === 'string' && v.trim().length >= 2 && !/^-?\d+$/.test(v));
        if (nickIdx < 0) continue;
        const lvl = rec.slice(nickIdx + 1).map(Number).find(n => Number.isInteger(n) && n > 0 && n <= 1000) ?? null;
        out.push({ nick: rec[nickIdx].trim(), lvl, prof: PROF_CODES.has(rec[off]) ? rec[off] : null, online: null });
    }
    return out;
}

/** Odpowiedź gry na clan&a=members → [{ nick, lvl, prof, online }]. Obsługuje obiekty i listę płaską. */
function parseMembers(raw) {
    let src = raw?.members ?? raw?.clan?.members ?? raw;
    if (typeof src === 'string') src = src.split(',');
    const list = Array.isArray(src) ? src : src && typeof src === 'object' ? Object.values(src) : [];
    if (list.length && list.every(x => x && typeof x === 'object')) {
        return list.map(o => {
            const d = o.d ?? o;
            const online = d.online ?? d.on ?? d.isOnline;
            return {
                nick: String(d.nick ?? d.n ?? d.name ?? '').trim(),
                lvl: num(d.lvl ?? d.l ?? d.level),
                prof: PROF_CODES.has(d.prof ?? d.p) ? (d.prof ?? d.p) : null,
                online: online == null ? null : !!Number(online) || online === true,
            };
        }).filter(p => p.nick);
    }
    return parseFlatMembers(list);
}

/**
 * Prosi grę o członków własnego klanu (clan&a=members) i łapie odpowiedź: callbackiem _g
 * albo przez dispatcher.on_members — co przyjdzie pierwsze. Surowa odpowiedź w window.__tpqClanRaw (do diagnozy).
 */
function fetchClanMembers() {
    return new Promise((resolve, reject) => {
        const dispatcher = win.Engine?.communication?.dispatcher;
        if (!getClanId()) return reject(new Error('Nie jesteś w klanie'));
        if (typeof win._g !== 'function') return reject(new Error('Gra niegotowa'));

        let done = false;
        const original = dispatcher?.on_members;
        const finish = (raw, err) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            if (dispatcher && dispatcher.on_members !== original) dispatcher.on_members = original;
            if (err) return reject(err);
            win.__tpqClanRaw = raw;
            const members = parseMembers(raw);
            if (!members.length) console.warn('titan-party: nie rozpoznano listy klanu', raw);
            resolve(members);
        };
        if (dispatcher) {
            dispatcher.on_members = function (data, ...rest) {
                finish({ members: data });
                return original?.call(this, data, ...rest);
            };
        }
        const timer = setTimeout(() => finish(null, new Error('Gra nie odpowiedziała')), CLAN_TIMEOUT);
        win._g('clan&a=members', data => { if (data?.members) finish(data); });
    });
}

// --- wybór graczy ---

/**
 * Wybiera z mapy graczy wg składu: w każdej profesji najpierw wyróżnieni (w ich kolejności), potem nie-AFK
 * z największą liczbą godzin. Miejsce bohatera odejmujemy od jego profesji. → { picked, missing: ['1w', ...] }
 */
function autoPick(players, totalHours) {
    const need = loadComp();
    const heroProf = win.Engine?.hero?.d?.prof ?? win.hero?.prof ?? null;
    if (heroProf && need[heroProf] > 0) need[heroProf]--;

    const compare = (a, b) => (prioRank(a) - prioRank(b)) || (a.afk - b.afk) || (totalHours(b) - totalHours(a));
    const picked = [];
    const missing = [];
    for (const { code } of PROFS) {
        const take = players.filter(p => p.prof === code).sort(compare).slice(0, need[code]);
        picked.push(...take);
        if (take.length < need[code]) missing.push(`${need[code] - take.length}${code}`);
    }
    return { picked: picked.slice(0, MAX_INVITED), missing };
}

/**
 * Lider: zaprasza wybranych, a wyrzuca tylko tylu członków spoza wyboru, ilu trzeba, żeby zrobić im miejsce —
 * każdy wyrzucony ma kogoś na swoje miejsce. Najpierw lecą: niewyróżnieni, spoza mapy, AFK, tej samej profesji
 * co zapraszani, z najmniejszą liczbą godzin. Zapraszamy dopiero, gdy wyrzuceni znikną z grupy. → { invited, kicked }
 */
function applyAsLeader(picked, players, totalHours) {
    const myId = getHeroId();
    const members = getPartyMembers().filter(m => m.id !== myId);
    const memberIds = new Set(members.map(m => m.id));
    const pickedIds = new Set(picked.map(p => p.id));
    const toInvite = picked.filter(p => !memberIds.has(p.id));
    const free = MAX_INVITED - members.length;
    const needKick = Math.max(0, toInvite.length - free);

    const inviteProfs = new Set(toInvite.map(p => p.prof));
    const onMap = id => players.find(p => p.id === id);
    const kickOrder = m => {
        const p = onMap(m.id);
        const prof = p?.prof ?? m.prof;
        return [isPriority(m) ? 1 : 0, p ? 1 : 0, p?.afk ? 0 : 1, inviteProfs.has(prof) ? 0 : 1, p ? totalHours(p) : 0];
    };
    const byKickOrder = (a, b) => {
        const ka = kickOrder(a);
        const kb = kickOrder(b);
        for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
        return 0;
    };
    const toKick = members.filter(m => !pickedIds.has(m.id)).sort(byKickOrder).slice(0, needKick);

    toKick.forEach(m => kickFromParty(m.id));
    const kickIds = new Set(toKick.map(m => m.id));
    const started = Date.now();
    const inviteWhenRoom = () => {
        const stillIn = getPartyMembers().some(m => kickIds.has(m.id));
        if (stillIn && Date.now() - started < 3000) return setTimeout(inviteWhenRoom, 150);
        toInvite.forEach(p => inviteToParty(p.id));
    };
    if (toKick.length) setTimeout(inviteWhenRoom, 150);
    else inviteWhenRoom();
    return { invited: toInvite.length, kicked: toKick.length };
}

/**
 * Podpina auto grupę pod panel titan-party. `api` z createQuickParty, `rerender` przerysowuje listę,
 * `totalHours(p)` — godziny gracza (ten + poprzedni miesiąc).
 */
export function setupAutoGroup(api, rerender, totalHours) {
    injectStyle(CSS);
    const { panel } = api;

    // --- przyciski w głównym oknie ---
    const btns = panel.querySelector('.pqi-btns');
    btns.insertAdjacentHTML('beforeend',
        '<div class="button green small pqi-btn tpq-auto-btn" id="tpqAutoBtn" title="Wybierz graczy wg składu (wyróżnieni, potem godziny) i zrób grupę teraz"><div class="background"></div><div class="label">Auto grupa</div></div>');
    btns.insertAdjacentHTML('afterend', '<div class="tpq-auto-msg" id="tpqAutoMsg"></div>');
    panel.insertAdjacentHTML('beforeend', '<div class="tpq-auto-cfg" id="tpqAutoCfgBtn" title="Auto grupa — skład, wyróżnieni gracze, klawisz">⚙\uFE0E</div>');
    const msgEl = panel.querySelector('#tpqAutoMsg');
    let msgTimer = null;
    const showMsg = text => {
        msgEl.textContent = text;
        clearTimeout(msgTimer);
        msgTimer = setTimeout(() => { msgEl.textContent = ''; }, 8000);
    };

    function runAuto() {
        const total = Object.values(loadComp()).reduce((a, b) => a + b, 0);
        if (!total) {
            showMsg('Ustaw skład w ⚙');
            openCfg();
            return;
        }
        const { picked, missing } = autoPick(api.getPlayers(), totalHours);
        if (!picked.length) return showMsg(`Nikogo pasującego na mapie${missing.length ? ` (brakuje: ${missing.join(' ')})` : ''}`);
        api.setSelected(picked);
        const missingText = missing.length ? ` · brakuje: ${missing.join(' ')}` : '';
        if (isInParty() && isPartyLeader()) {
            const { invited, kicked } = applyAsLeader(picked, api.getPlayers(), totalHours);
            return showMsg(invited ? `Zapraszam ${invited}${kicked ? ` · wyrzucam ${kicked}` : ''}${missingText}` : `Skład bez zmian${missingText}`);
        }
        // Bez grupy (albo nie jesteśmy liderem — wtedy opuszczamy ją i zapraszamy od nowa).
        api.createParty();
        showMsg(`Zapraszam ${picked.length}${missingText}`);
    }
    panel.querySelector('#tpqAutoBtn').addEventListener('click', e => {
        e.stopPropagation();
        runAuto();
    });

    // Klawisz auto grupy — działa także przy zwiniętym oknie; nie podczas pisania.
    const getHotkey = () => loadJSON(HOTKEY_KEY, null);
    document.addEventListener('keydown', e => {
        if (e.repeat || isTypingTarget(document.activeElement) || MODIFIER_KEYS.includes(e.key)) return;
        if (!matchesBinding(e, getHotkey())) return;
        e.preventDefault();
        runAuto();
    });

    // --- okno konfiguracji ---
    const cfg = document.createElement('div');
    cfg.id = 'tpqAutoPanel';
    cfg.className = 'c-window border-window ui-draggable transparent window-on-peak';
    const pos = loadJSON(POS_KEY, { top: '200px', left: '340px' });
    cfg.style.left = pos.left;
    cfg.style.top = pos.top;
    cfg.style.display = 'none';
    cfg.innerHTML = PANEL_HTML;
    document.body.appendChild(cfg);
    makeDraggable(cfg, { handle: cfg.querySelector('#tpqaHeader'), storageKey: POS_KEY, threshold: 0 });
    // Pisanie w polach nie może uruchamiać skrótów gry.
    for (const type of ['keydown', 'keyup', 'keypress']) cfg.addEventListener(type, e => e.stopPropagation());
    cfg.querySelectorAll('.tpqa-list').forEach(isolateWheel);

    const $ = sel => cfg.querySelector(sel);
    const nickInput = $('#tpqaNick');

    function openCfg() {
        cfg.style.display = 'block';
        renderComp();
        renderPrio();
        // Lista klanu raz na otwarcie strony; potem odświeżenie przyciskiem „Klan”.
        if (!clanMembers) loadClan();
    }
    panel.querySelector('#tpqAutoCfgBtn').addEventListener('click', e => {
        e.stopPropagation();
        if (cfg.style.display === 'none') openCfg();
        else { cfg.style.display = 'none'; stopRec(); }
    });
    // Przypisanie klawisza
    const keyEl = $('#tpqaKey');
    const keyRecLabel = $('#tpqaKeyRec .label');
    let cancelRec = null;
    const showKey = () => { keyEl.textContent = keyLabel(getHotkey()); };
    function stopRec() {
        cancelRec?.();
        cancelRec = null;
        keyEl.classList.remove('rec');
        keyRecLabel.textContent = 'Przypisz';
        showKey();
    }
    $('#tpqaKeyRec').addEventListener('click', e => {
        e.stopPropagation();
        if (cancelRec) return stopRec();
        keyEl.classList.add('rec');
        keyEl.textContent = 'Naciśnij klawisz… (Esc = anuluj)';
        keyRecLabel.textContent = 'Anuluj';
        cancelRec = captureNextKey(ev => {
            cancelRec = null;
            if (ev.key !== 'Escape') saveJSON(HOTKEY_KEY, { key: ev.key, ctrl: ev.ctrlKey, alt: ev.altKey, shift: ev.shiftKey });
            stopRec();
        });
    });
    $('#tpqaKeyClear').addEventListener('click', e => {
        e.stopPropagation();
        localStorage.removeItem(HOTKEY_KEY);
        stopRec();
    });
    showKey();

    $('#tpqaClose').addEventListener('click', e => {
        e.stopPropagation();
        cfg.style.display = 'none';
        stopRec();
    });

    // Skład
    function renderComp() {
        const comp = loadComp();
        cfg.querySelectorAll('#tpqaComp input').forEach(input => { input.value = comp[input.dataset.prof] || ''; });
        updateSum(comp);
    }
    function updateSum(comp) {
        const sum = Object.values(comp).reduce((a, b) => a + b, 0);
        const el = $('#tpqaSum');
        el.textContent = `${sum}/${PARTY_SIZE}`;
        el.classList.toggle('over', sum > PARTY_SIZE);
    }
    $('#tpqaComp').addEventListener('input', () => {
        const comp = {};
        cfg.querySelectorAll('#tpqaComp input').forEach(input => {
            comp[input.dataset.prof] = Math.max(0, Math.min(PARTY_SIZE, parseInt(input.value) || 0));
        });
        saveJSON(COMP_KEY, comp);
        updateSum(comp);
    });

    // Wyróżnieni
    const mapPlayerByNick = nick => api.getPlayers().find(p => lower(p.nick) === lower(nick));

    function addPriority(entry) {
        const nick = String(entry.nick ?? '').trim();
        if (!nick || prioRankByNick.has(lower(nick))) return false;
        priority.push({ nick, lvl: entry.lvl ?? null, prof: entry.prof ?? null });
        savePriority();
        return true;
    }

    // Gwiazdka w wierszu — w fazie capture, żeby klik nie zaznaczał wiersza.
    panel.addEventListener('click', e => {
        const star = e.target.closest('.tpq-star');
        if (!star) return;
        e.stopPropagation();
        const id = +star.closest('.pqi-row')?.dataset.id;
        const p = api.getPlayers().find(x => x.id === id);
        if (!p) return;
        if (isPriority(p)) {
            priority.splice(prioRankByNick.get(lower(p.nick)), 1);
            savePriority();
        } else {
            addPriority(p);
        }
        onPriorityChanged();
    }, true);

    function onPriorityChanged() {
        renderPrio();
        renderClanList();
        rerender();
    }

    function renderPrio() {
        $('#tpqaPrioCount').textContent = priority.length || '';
        $('#tpqaClearAll').style.display = priority.length ? '' : 'none';
        const el = $('#tpqaPrio');
        if (!priority.length) {
            el.innerHTML = '<div class="tpqa-hint">Brak — dodaj nick albo graczy z klanu.</div>';
            return;
        }
        el.innerHTML = priority.map((p, i) => {
            const here = mapPlayerByNick(p.nick);
            const meta = metaText(here ?? p);
            return `<div class="tpqa-item" data-i="${i}">
                <span class="nick">${escapeHtml(p.nick)}</span>
                ${here ? '<span class="meta here" title="Na mapie">na mapie</span>' : ''}
                ${meta ? `<span class="meta">${escapeHtml(meta)}</span>` : ''}
                <span class="tpqa-act rm" title="Usuń z wyróżnionych">✕</span>
            </div>`;
        }).join('');
    }
    // „wyczyść wszystko” — drugie kliknięcie w ciągu 3 s potwierdza.
    const clearBtn = $('#tpqaClearAll');
    let clearTimer = null;
    clearBtn.addEventListener('click', e => {
        e.stopPropagation();
        if (!priority.length) return;
        if (!clearBtn.classList.contains('confirm')) {
            clearBtn.classList.add('confirm');
            clearBtn.textContent = 'na pewno?';
            clearTimer = setTimeout(resetClear, 3000);
            return;
        }
        resetClear();
        priority = [];
        savePriority();
        onPriorityChanged();
    });
    function resetClear() {
        clearTimeout(clearTimer);
        clearBtn.classList.remove('confirm');
        clearBtn.textContent = 'wyczyść wszystko';
    }

    $('#tpqaPrio').addEventListener('click', e => {
        if (!e.target.closest('.rm')) return;
        e.stopPropagation();
        priority.splice(+e.target.closest('.tpqa-item').dataset.i, 1);
        savePriority();
        onPriorityChanged();
    });

    // Klan (z gry) — pole nicku filtruje listę; „Dodaj” dodaje wpisany nick, także spoza klanu.
    let clanMembers = null; // [{ nick, lvl, prof, online }] albo null
    let clanLoading = false;
    const filteredClan = () => {
        const q = lower(nickInput.value);
        return (clanMembers ?? []).filter(p => !q || lower(p.nick).includes(q));
    };
    function renderClanList() {
        const el = $('#tpqaClanList');
        $('#tpqaClanInfo').textContent = clanMembers ? `klan: ${clanMembers.length}` : '';
        if (clanLoading) {
            el.innerHTML = '<div class="tpqa-hint">Pobieranie listy klanu…</div>';
            return;
        }
        if (!clanMembers) {
            el.innerHTML = '';
            return;
        }
        const shown = filteredClan();
        if (!shown.length) {
            el.innerHTML = `<div class="tpqa-hint">${clanMembers.length ? 'Brak takiego nicku w klanie — „Dodaj” doda sam nick.' : 'Nie rozpoznano listy klanu.'}</div>`;
            return;
        }
        el.innerHTML = shown.map((p, i) => {
            const done = isPriority(p);
            return `<div class="tpqa-item${done ? ' done' : ''}" data-i="${i}" title="${done ? 'Już wyróżniony' : 'Kliknij, aby wyróżnić'}">
                <span class="nick">${escapeHtml(p.nick)}</span>
                <span class="meta${p.online ? ' here' : ''}">${escapeHtml(metaText(p))}</span>
            </div>`;
        }).join('');
    }
    async function loadClan() {
        if (clanLoading) return;
        clanLoading = true;
        renderClanList();
        try {
            clanMembers = (await fetchClanMembers())
                .sort((a, b) => ((b.online ?? 0) - (a.online ?? 0)) || a.nick.localeCompare(b.nick));
        } catch (err) {
            clanMembers = null;
            clanLoading = false;
            $('#tpqaClanList').innerHTML = `<div class="tpqa-hint">${escapeHtml(err.message)}</div>`;
            return;
        }
        clanLoading = false;
        renderClanList();
    }
    $('#tpqaClanBtn').addEventListener('click', e => {
        e.stopPropagation();
        loadClan();
    });
    $('#tpqaClanList').addEventListener('click', e => {
        const item = e.target.closest('.tpqa-item[data-i]');
        if (!item) return;
        e.stopPropagation();
        if (addPriority(filteredClan()[+item.dataset.i])) onPriorityChanged();
    });
    nickInput.addEventListener('input', renderClanList);

    function addTypedNick() {
        const nick = nickInput.value.trim();
        if (!nick) return;
        // Z klanu / z mapy bierzemy pełny nick z poprawną wielkością liter, poziom i profesję.
        const known = clanMembers?.find(p => lower(p.nick) === lower(nick)) ?? mapPlayerByNick(nick);
        addPriority(known ?? { nick });
        nickInput.value = '';
        onPriorityChanged();
    }
    $('#tpqaAdd').addEventListener('click', e => {
        e.stopPropagation();
        addTypedNick();
    });
    nickInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') addTypedNick();
    });

    // „na mapie” przy wyróżnionych odświeżamy, gdy okno jest otwarte.
    setInterval(() => { if (cfg.style.display !== 'none') renderPrio(); }, 3000);
}
