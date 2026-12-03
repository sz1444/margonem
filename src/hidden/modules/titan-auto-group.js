// Auto grupa do titan-party: skład wg profesji wpisany ręcznie, wybór po godzinach na tytanach,
// a wyróżnieni gracze (priorytet) mają pierwszeństwo nawet przed godzinami. Wszystko w localStorage.
import { injectStyle, isolateWheel } from '../../core/dom.js';
import { win, gmRequest } from '../../core/env.js';
import { loadJSON, saveJSON } from '../../core/storage.js';
import { getClanId, getWorldName } from '../../core/game.js';
import { makeDraggable } from '../../core/drag.js';

const COMP_KEY = 'tpq_auto_comp';
const PRIO_KEY = 'tpq_priority';
const CLAN_KEY = 'tpq_auto_clan';
const POS_KEY = 'tpq_auto_pos';

// Grupa: bohater + 9.
const PARTY_SIZE = 10;
const MAX_INVITED = PARTY_SIZE - 1;
const ONLINE_TTL = 60 * 1000;
const MAX_SUGGESTIONS = 8;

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
    #tpqPanel .tpq-auto-cfg {
        position: absolute; top: 5px; right: 48px; z-index: 2; cursor: pointer;
        width: 14px; height: 14px; display: flex; align-items: center; justify-content: center;
        color: #e8d25a; font-size: 10px; line-height: 1;
        border: 1px solid rgba(255,255,255,0.3); border-radius: 2px; background: rgba(0,0,0,0.5);
    }
    #tpqPanel .tpq-auto-cfg:hover { color: #fff; border-color: #fff; }
    #tpqPanel .tpq-auto-msg { font-size: 10px; color: #ccc; text-align: center; padding-top: 2px; }
    #tpqPanel .tpq-auto-msg:empty { display: none; }
    /* Wyróżniony gracz: złota gwiazdka przed nickiem, nigdy nie wyszarzony. */
    #tpqPanel .pqi-row.tpq-prio .pqi-nick::before { content: '★ '; color: #e8d25a; }
    #tpqPanel .pqi-row.tpq-prio { box-shadow: inset 2px 0 0 #e8d25a; }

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
    #tpqAutoPanel .tpqa-item { display: flex; align-items: center; gap: 4px; padding: 1px 3px; margin-bottom: 1px; background: rgba(0,0,0,0.25); border-radius: 2px; }
    #tpqAutoPanel .tpqa-item .nick { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #tpqAutoPanel .tpqa-item .meta { color: rgba(255,255,255,0.5); font-size: 10px; white-space: nowrap; }
    #tpqAutoPanel .tpqa-item .meta.here { color: #5fd88a; }
    #tpqAutoPanel .tpqa-act { cursor: pointer; color: rgba(255,255,255,0.5); padding: 0 2px; font-weight: 700; }
    #tpqAutoPanel .tpqa-act:hover { color: #fff; }
    #tpqAutoPanel .tpqa-act.rm:hover { color: #fc3e40; }
    #tpqAutoPanel .tpqa-act.done { color: #e8d25a; cursor: default; }
    #tpqAutoPanel .tpqa-hint { color: rgba(255,255,255,0.45); font-size: 10px; font-style: italic; padding: 1px 3px; }
    #tpqAutoPanel .tpqa-suggest .tpqa-item { cursor: pointer; }
    #tpqAutoPanel .tpqa-suggest .tpqa-item:hover { filter: brightness(1.3); }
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
        <div class="tpqa-title"><span>Skład (z tobą)</span><span class="tpqa-sum" id="tpqaSum"></span></div>
        <div class="tpqa-comp" id="tpqaComp">
            ${PROFS.map(p => `<label title="${p.name}">${p.code}<input type="number" min="0" max="${PARTY_SIZE}" data-prof="${p.code}"></label>`).join('')}
        </div>
        <div class="tpqa-title"><span>Dodaj wyróżnionego (nick)</span></div>
        <div class="tpqa-line">
            <input id="tpqaNick" placeholder="Nick — szukaj na liście online" autocomplete="off">
            <div class="button green small" id="tpqaAdd"><div class="background"></div><div class="label">Dodaj</div></div>
        </div>
        <div class="tpqa-list tpqa-suggest" id="tpqaSuggest"></div>
        <div class="tpqa-title"><span>Dodaj z klanu</span></div>
        <div class="tpqa-line">
            <input id="tpqaClan" placeholder="ID klanu albo link do klanu" autocomplete="off">
            <div class="button green small" id="tpqaClanBtn"><div class="background"></div><div class="label">Pobierz</div></div>
        </div>
        <div class="tpqa-list" id="tpqaClanList"></div>
        <div class="tpqa-title"><span>Wyróżnieni (priorytet)</span><span id="tpqaPrioCount"></span></div>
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
/** Pozycja na liście wyróżnionych; reszta za nimi. */
export const prioRank = p => prioRankByNick.get(lower(p.nick)) ?? Number.MAX_SAFE_INTEGER;

// --- lista online (staticinfo) ---

let onlineCache = { at: 0, players: [] };

/** [{ nick, lvl, prof }] graczy online na tym świecie; cache minutę. */
async function fetchOnline() {
    if (Date.now() - onlineCache.at < ONLINE_TTL) return onlineCache.players;
    try {
        const world = lower(getWorldName());
        const res = await gmRequest({ method: 'GET', url: `https://staticinfo.margonem.pl/online/${world}.json` });
        const players = JSON.parse(res.responseText).map(p => ({ nick: p.n, lvl: Number(p.l) || null, prof: p.p || null }));
        onlineCache = { at: Date.now(), players };
    } catch {}
    return onlineCache.players;
}

const PROF_BY_NAME = Object.fromEntries(PROFS.map(p => [p.name.toLowerCase(), p.code]));

/** Tabela członków ze strony klanu: wiersze td.nick / td.level / td.prof → [{ nick, lvl, prof }]. */
function parseClanTable(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return [...doc.querySelectorAll('tbody tr')].map(tr => {
        const text = sel => tr.querySelector(sel)?.textContent.trim() ?? '';
        return {
            nick: text('td.nick'),
            lvl: parseInt(text('td.level')) || null,
            prof: PROF_BY_NAME[text('td.prof').toLowerCase()] ?? null,
        };
    }).filter(p => p.nick);
}

/** Członkowie klanu ze strony klanu na margonem.pl. */
async function fetchClan(clanId) {
    const res = await gmRequest({
        method: 'GET',
        url: `https://www.margonem.pl/guilds/view,${getWorldName()},${clanId}`,
        headers: { Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
    });
    return parseClanTable(res.responseText);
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
    panel.insertAdjacentHTML('beforeend', '<div class="tpq-auto-cfg" id="tpqAutoCfgBtn" title="Auto grupa — skład i wyróżnieni gracze">⚙</div>');
    const msgEl = panel.querySelector('#tpqAutoMsg');
    let msgTimer = null;
    const showMsg = text => {
        msgEl.textContent = text;
        clearTimeout(msgTimer);
        msgTimer = setTimeout(() => { msgEl.textContent = ''; }, 8000);
    };

    panel.querySelector('#tpqAutoBtn').addEventListener('click', e => {
        e.stopPropagation();
        const total = Object.values(loadComp()).reduce((a, b) => a + b, 0);
        if (!total) {
            showMsg('Ustaw skład w ⚙');
            openCfg();
            return;
        }
        const { picked, missing } = autoPick(api.getPlayers(), totalHours);
        if (!picked.length) return showMsg(`Nikogo pasującego na mapie${missing.length ? ` (brakuje: ${missing.join(' ')})` : ''}`);
        api.setSelected(picked);
        api.createParty();
        showMsg(`Zapraszam ${picked.length}${missing.length ? ` · brakuje: ${missing.join(' ')}` : ''}`);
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
    const clanInput = $('#tpqaClan');

    function openCfg() {
        cfg.style.display = 'block';
        clanInput.value ||= loadJSON(CLAN_KEY, null) ?? getClanId() ?? '';
        renderComp();
        renderPrio();
        fetchOnline();
    }
    panel.querySelector('#tpqAutoCfgBtn').addEventListener('click', e => {
        e.stopPropagation();
        if (cfg.style.display === 'none') openCfg();
        else cfg.style.display = 'none';
    });
    $('#tpqaClose').addEventListener('click', e => {
        e.stopPropagation();
        cfg.style.display = 'none';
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

    function onPriorityChanged() {
        renderPrio();
        renderSuggest();
        renderClanList();
        rerender();
    }

    function renderPrio() {
        $('#tpqaPrioCount').textContent = priority.length || '';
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
    $('#tpqaPrio').addEventListener('click', e => {
        if (!e.target.closest('.rm')) return;
        e.stopPropagation();
        priority.splice(+e.target.closest('.tpqa-item').dataset.i, 1);
        savePriority();
        onPriorityChanged();
    });

    // Nick + podpowiedzi z listy online
    let suggestions = [];
    function renderSuggest() {
        const q = lower(nickInput.value);
        const el = $('#tpqaSuggest');
        if (!q) {
            suggestions = [];
            el.innerHTML = '';
            return;
        }
        suggestions = onlineCache.players
            .filter(p => lower(p.nick).includes(q))
            .sort((a, b) => lower(a.nick).startsWith(q) === lower(b.nick).startsWith(q)
                ? a.nick.localeCompare(b.nick) : lower(a.nick).startsWith(q) ? -1 : 1)
            .slice(0, MAX_SUGGESTIONS);
        el.innerHTML = suggestions.length
            ? suggestions.map((p, i) => {
                const done = isPriority(p);
                return `<div class="tpqa-item" data-i="${i}">
                    <span class="nick">${escapeHtml(p.nick)}</span>
                    <span class="meta">${escapeHtml(metaText(p))}</span>
                    <span class="tpqa-act${done ? ' done' : ''}">${done ? '★' : '+'}</span>
                </div>`;
            }).join('')
            : '<div class="tpqa-hint">Nie ma online — „Dodaj” doda sam nick.</div>';
    }
    let suggestTimer = null;
    nickInput.addEventListener('input', () => {
        clearTimeout(suggestTimer);
        suggestTimer = setTimeout(async () => {
            await fetchOnline();
            renderSuggest();
        }, 150);
    });
    $('#tpqaSuggest').addEventListener('click', e => {
        const item = e.target.closest('.tpqa-item');
        if (!item) return;
        e.stopPropagation();
        if (addPriority(suggestions[+item.dataset.i])) {
            nickInput.value = '';
            onPriorityChanged();
        }
    });
    function addTypedNick() {
        const nick = nickInput.value.trim();
        if (!nick) return;
        // Pełny nick z listy online / mapy, jeśli jest — z poprawną wielkością liter i profesją.
        const known = onlineCache.players.find(p => lower(p.nick) === lower(nick)) ?? mapPlayerByNick(nick);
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

    // Klan
    let clanMembers = null; // [{ nick, lvl, prof, online }] albo null
    let clanLabel = '';
    function renderClanList() {
        const el = $('#tpqaClanList');
        if (!clanMembers) {
            el.innerHTML = '';
            return;
        }
        if (!clanMembers.length) {
            el.innerHTML = `<div class="tpqa-hint">${escapeHtml(clanLabel)}: nie znaleziono graczy.</div>`;
            return;
        }
        const left = clanMembers.filter(p => !isPriority(p)).length;
        el.innerHTML = `<div class="tpqa-item">
                <span class="nick" style="color: rgba(255,255,255,0.7);">${escapeHtml(clanLabel)}: ${clanMembers.length}</span>
                ${left ? '<span class="tpqa-act" data-all="1">+ wszyscy</span>' : ''}
                <span class="tpqa-act rm" data-close="1" title="Zamknij">✕</span>
            </div>`
            + clanMembers.map((p, i) => {
                const done = isPriority(p);
                return `<div class="tpqa-item" data-i="${i}">
                    <span class="nick">${escapeHtml(p.nick)}</span>
                    <span class="meta${p.online ? ' here' : ''}" title="${p.online ? 'Online' : 'Offline'}">${escapeHtml(metaText(p))}</span>
                    <span class="tpqa-act${done ? ' done' : ''}" data-add="1">${done ? '★' : '+'}</span>
                </div>`;
            }).join('');
    }
    async function loadClan() {
        const raw = clanInput.value.trim();
        const clanId = raw.match(/(\d+)\s*\/?\s*$/)?.[1];
        if (!clanId) {
            clanMembers = null;
            $('#tpqaClanList').innerHTML = '<div class="tpqa-hint">Podaj ID klanu (liczba z linku do klanu).</div>';
            return;
        }
        saveJSON(CLAN_KEY, clanId);
        $('#tpqaClanList').innerHTML = '<div class="tpqa-hint">Pobieranie…</div>';
        try {
            const [members, online] = await Promise.all([fetchClan(clanId), fetchOnline()]);
            const onlineNicks = new Set(online.map(p => lower(p.nick)));
            clanMembers = members
                .map(p => ({ ...p, online: onlineNicks.has(lower(p.nick)) }))
                .sort((a, b) => (b.online - a.online) || a.nick.localeCompare(b.nick));
            clanLabel = `Klan ${clanId}`;
        } catch {
            clanMembers = [];
            clanLabel = `Klan ${clanId} — błąd pobierania`;
        }
        renderClanList();
    }
    $('#tpqaClanBtn').addEventListener('click', e => {
        e.stopPropagation();
        loadClan();
    });
    clanInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') loadClan();
    });
    $('#tpqaClanList').addEventListener('click', e => {
        const act = e.target.closest('.tpqa-act');
        if (!act) return;
        e.stopPropagation();
        if (act.dataset.close) {
            clanMembers = null;
            return renderClanList();
        }
        if (act.dataset.all) clanMembers.forEach(addPriority);
        else if (act.dataset.add) addPriority(clanMembers[+act.closest('.tpqa-item').dataset.i]);
        onPriorityChanged();
    });

    // „na mapie” przy wyróżnionych odświeżamy, gdy okno jest otwarte.
    setInterval(() => { if (cfg.style.display !== 'none') renderPrio(); }, 3000);
}
