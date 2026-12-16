import { win } from '../core/env.js';
import { injectStyle, isTypingTarget } from '../core/dom.js';
import { getHeroName, getMapName, getMapPlayers, getClanId, isClassicInterface } from '../core/game.js';
import { loadJSON, saveJSON, loadFlag } from '../core/storage.js';
import { getBossTimers } from '../core/lootlog.js';
import { formatHMS, formatElapsed } from '../core/format.js';
import { makeDraggable, makeResizable } from '../core/drag.js';
import { setupOpacityButton, showTooltip, hideTooltip, tooltipList } from '../core/ui.js';
import { getDiscordToken, clearDiscordToken, redirectToDiscordLogin, openSyncSocket, sendJSON } from '../core/sync.js';

const BACKEND_URL = 'https://margoneapi-production.up.railway.app';
const DATA_URL = 'https://margonem.vercel.app/data.json';
const DEFAULT_HEIGHT = '380px';
const MIN_HEIGHT = '28px';

const POS_KEY = 'mapSyncPos';
const SIZE_KEY = 'mapSyncSize';
const MINIMIZED_KEY = 'mapSyncIsMin';
const OPACITY_KEY = 'mapSyncOpacityLvl';
const TAB_KEY = 'mapSync_currentTab';
const HIDDEN_KEY = 'mapSync_hiddenBosses';
const ALERT_KEY = 'mapsync-userKey';
const GROUP_KEY = 'mapSync_alertGroup';   // grupa wołań o pomoc: '' (wszyscy) albo 'zinga'
const ZINGA_GROUP = 'zinga';
const RADAR_TTL = 3 * 60 * 1000;
const RADAR_RESEND = 5 * 1000;      // serwer trzyma raport 15 s
const RADAR_MIN_INTERVAL = 2 * 1000;   // nie częściej niż co 2 s (limit serwera)
const RADAR_MAX_PLAYERS = 40;          // serwer zrywa połączenie przy wiadomości > 5 KB
const RADAR_ENEMY_COLOR = '#ef4444';

/** Relacja „wróg” / „wróg klanu” (nowy interfejs: SocietyData.RELATION, stary: tekst). */
function isEnemyRelation(relation) {
    const R = win.SocietyData?.RELATION;
    const enemyIds = R ? [R.ENEMY, R.CLAN_ENEMY].filter(v => v != null) : [3, 6];
    return enemyIds.includes(relation) || relation === 'en' || relation === 'cl-en';
}

/** Przyjaciel / klan / sojusz (jak w party-quick-invite); neutralni się nie liczą. */
function isFriendlyPlayer(p, myClanId) {
    const R = win.SocietyData?.RELATION;
    const friendIds = R ? [R.FRIEND, R.CLAN, R.CLAN_ALLY].filter(v => v != null) : [2, 4, 5];
    return friendIds.includes(p.relation) || ['fr', 'cl', 'cl-fr'].includes(p.relation)
        || (!!myClanId && p.clanId === myClanId);
}


const CSS = `
    #mapSyncContainer .content {
        position: absolute !important; top: 28px !important; bottom: 0 !important; left: 0 !important; right: 0 !important;
        height: auto !important; box-sizing: border-box !important;
    }
    #mapSyncContainer .inner-content {
        position: absolute !important; top: 0 !important; bottom: 0 !important; left: 0 !important; right: 0 !important;
        height: auto !important; box-sizing: border-box !important;
    }
    #mapSyncContainer .tab-content {
        position: absolute !important; top: 6px !important; bottom: 6px !important; left: 6px !important; right: 6px !important;
        height: auto !important; display: flex !important; flex-direction: column !important; box-sizing: border-box !important;
    }
    #mapSyncContainer .scroll-wrapper.small-bar {
        position: relative !important; flex-grow: 1 !important; height: auto !important; overflow: hidden !important; min-height: 0 !important;
    }
    #mapSyncListContainer {
        position: absolute !important; top: 0 !important; bottom: 0 !important; left: 0 !important; right: 0 !important;
        height: auto !important; overflow-y: auto !important; padding-right: 4px !important; box-sizing: border-box !important;
    }
    #mapSyncListContainer::-webkit-scrollbar { width: 4px; }
    #mapSyncListContainer::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 2px; }
    .map-row { display: flex; justify-content: space-between; align-items: center; padding: 0px 2px; margin-bottom: 3px; border-radius: 3px; font-size: 11px; cursor: help; }
    .m-name-container { display: flex; align-items: center; flex-grow: 1; overflow: hidden; padding-right: 6px; pointer-events: none; }
    .m-occ { display: inline-flex; flex-shrink: 0; gap: 2px; font-size: 10px; font-weight: bold; margin-right: 4px; font-variant-numeric: tabular-nums; }
    .m-occ span { width: 2ch; text-align: right; }
    .m-occ .m-friends { color: #22c55e; }
    .m-occ .m-enemies { color: #ef4444; }
    .m-name { color: #eaeaea; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: bold; }
    .m-timer { font-family: monospace; font-size: 10px; font-weight: bold; min-width: 32px; text-align: right; }
    .nav-btn { background: transparent; border: 0; color: #8b8b8b; transition: all 0.2s ease; }
    .nav-btn:hover { background: rgba(255,255,255,0.1); color: #fff; }
    .nav-btn.active { color: gold !important; }
    #minBtn { transition: transform 0.3s ease; }
`;

// Stary (klasyczny) interfejs, SI: okno było niewidoczne / pod elementami gry. Te style działają tylko z klasą mapsync-si,
// którą okno dostaje na SI (ciasteczko gry interface=si, isClassicInterface); na NI wygląd zostaje z gry.
const SI = '#mapSyncContainer.mapsync-si';
const SI_CSS = `
    ${SI} {
        z-index: 400 !important; box-sizing: border-box;
        background: rgba(18, 18, 20, .94); border: 1px solid #4a4a4f; border-radius: 6px;
        box-shadow: 0 4px 14px rgba(0, 0, 0, .6);
        color: #eaeaea; font: 11px Verdana, Arial, sans-serif; text-align: left; overflow: hidden;
    }
    ${SI}[data-opacity-lvl="1"] { background: rgba(18, 18, 20, .82); }
    ${SI}[data-opacity-lvl="2"] { background: rgba(18, 18, 20, .68); }
    ${SI}[data-opacity-lvl="3"] { background: rgba(18, 18, 20, .52); }
    ${SI}[data-opacity-lvl="4"] { background: rgba(18, 18, 20, .36); }
    ${SI}[data-opacity-lvl="5"] { background: rgba(18, 18, 20, .2); }
    ${SI} :is(.border-image, .left-decor, .right-decor, .draggable-window-element) { display: none; }
    ${SI} .header-label-positioner {
        position: absolute; top: 0; left: 0; right: 0; height: 28px;
        border-bottom: 1px solid rgba(255, 255, 255, .1); background: rgba(255, 255, 255, .04);
    }
    ${SI} .header-label, ${SI} .header-label .text { height: 100%; }
    ${SI} .header-label .text { padding: 0 30px; color: #fff; font-weight: bold; font-size: 11px; line-height: 28px; white-space: nowrap; overflow: hidden; }
    ${SI} .close-button-corner-decor { position: absolute; top: 5px; right: 5px; z-index: 5; }
    ${SI} .transparent-window-buttons-menu { position: absolute; top: 5px; left: 5px; z-index: 5; }
    ${SI} :is(.close-button, .increase-opacity) {
        display: block; width: 18px; height: 18px; padding: 0; margin: 0; box-sizing: border-box; cursor: pointer;
        background: rgba(255, 255, 255, .08); border: 1px solid rgba(255, 255, 255, .15); border-radius: 4px;
        color: #ddd; font: bold 12px/16px Arial, sans-serif; text-align: center;
    }
    ${SI} :is(.close-button, .increase-opacity):hover { background: rgba(255, 255, 255, .2); color: #fff; }
    ${SI} .close-button .ie-icon-close::before { content: "×"; }
    ${SI} .increase-opacity::before { content: "◐"; font-size: 11px; }
    ${SI} button { font-family: inherit; color: inherit; }
    ${SI} #tabsHeader { flex-wrap: wrap; }
    ${SI} #tabsHeader .nav-btn { display: inline-flex; flex-direction: column; align-items: center; min-width: 0; padding: 2px 6px; cursor: pointer; font-size: 10px; border-radius: 3px; }
    ${SI} .tw-list-item { background: rgba(255, 255, 255, .05); border-radius: 3px; }
    ${SI} .tw-list-item:hover { background: rgba(255, 255, 255, .1); }
    .tp-tip.mapsync-si-tip { box-sizing: border-box; background: rgba(18, 18, 20, .96); border: 1px solid #4a4a4f; border-radius: 6px; color: #eaeaea; font: 11px Verdana, Arial, sans-serif; }
    .tp-tip.mapsync-si-tip .border-image { display: none; }
    .tp-tip.mapsync-si-tip .tw-list-item { padding: 1px 3px; background: rgba(255, 255, 255, .05); border-radius: 3px; }
`;

const containerHtml = isMinimized => `
    <div class="header-label-positioner" id="dragHandle" style="cursor: move;">
        <div class="draggable-window-element ui-draggable-handle"></div>
        <div class="header-label">
            <div class="left-decor"></div>
            <div class="right-decor"></div>
            <div class="text" id="windowTitleText" style="display: flex; align-items: center; gap: 4px; justify-content: center;">
                <span id="tabTitleSpan">Event Heros Helper</span>
            </div>
        </div>
    </div>
    <div class="content" id="windowContent">
        <div class="inner-content">
            <div class="tab-content">
                <div style="display: flex; gap: 3px; margin-bottom: 6px; padding: 0;" id="tabsHeader">
                    <button id="filterBtn" class="nav-btn" style="cursor: pointer; padding: 3px 6px; font-size: 10px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.05); border-radius: 3px;">⌛</button>
                    <button id="hideBtn" class="nav-btn" title="Ukryj / pokaż herosów" style="cursor: pointer; padding: 3px 6px; font-size: 10px; background: rgba(0,0,0,0.2); border: 1px solid rgba(255,255,255,0.05); border-radius: 3px;">👁</button>
                    <label id="zingaLabel" title="Wołania o pomoc wysyłasz i widzisz tylko w grupie Żinga" style="display: flex; align-items: center; gap: 2px; cursor: pointer; font-size: 10px; white-space: nowrap;"><input type="checkbox" id="zingaCheck" style="margin: 0; cursor: pointer;">Żinga</label>
                </div>
                <div class="scroll-wrapper small-bar" style="position: relative;">
                    <div class="scroll-pane" id="mapSyncListContainer">
                        <div class="player-list" id="mList"></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
    <div class="close-button-corner-decor">
        <button type="button" class="close-button" id="minBtn" style="transform: ${isMinimized ? 'rotate(45deg)' : 'rotate(0deg)'};"><div class="ie-icon ie-icon-close"></div></button>
    </div>
    <div class="border-image"></div>
    <div class="transparent-window-buttons-menu">
        <div class="increase-opacity" id="opacityBtn"></div>
    </div>
    <div id="resizeHandle" style="position: absolute; right: 0; bottom: 0; width: 14px; height: 14px; cursor: nwse-resize; z-index: 20;"></div>
`;

const escapeHtml = str => String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** "Boss (Nazwa)" → "Nazwa" */
const tabNameOf = col => col.boss_name.match(/\((.*?)\)/)?.[1] ?? col.id;

function getMapNameWithXY() {
    const x = Math.floor(win.Engine?.hero?.rx) || '?';
    const y = Math.floor(win.Engine?.hero?.ry) || '?';
    return `${getMapName()} (${x}, ${y})`;
}

function showGlobalModal(data) {
    if (!data?.text) return;
    document.getElementById('globalAlertModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'globalAlertModal';
    modal.style.cssText = `position: fixed; top: 15%; left: 50%; transform: translateX(-50%); background: rgba(18, 18, 18, 0.95); color: #f8fafc; padding: 12px 22px; z-index: 30000; border-radius: 8px; font-family: 'Verdana', sans-serif; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.6); pointer-events: none; border: 1px solid rgba(255,255,255,0.08); border-left: 4px solid #ef4444;`;
    modal.innerHTML = `
        <div class="close-alert" style="position: absolute; top: 4px; right: 8px; cursor: pointer; font-size: 14px; opacity: 0.6; pointer-events: auto;">×</div>
        <div style="font-size: 9px; opacity: 0.5; margin-bottom: 2px; text-transform: uppercase;">${data.sender}</div>
        <div style="font-size: 12px;">${data.text}</div>
    `;
    document.body.appendChild(modal);
    modal.querySelector('.close-alert').onclick = () => modal.remove();
    setTimeout(() => modal.remove(), 5000);
}

export default {
    id: 'map_sync',
    name: 'Event HEROS Helper',
    description: 'Obstawiaj herosa na mapie eventowej, synchronizuj z innymi graczami i sprawdzaj, kto jest na której mapie.',

    run() {
        let socket = null;
        let discordToken = getDiscordToken();
        let cachedData = {};
        let currentMyId = null;
        let filterActive = false;
        let columnsData = [];
        let currentTab = parseInt(localStorage.getItem(TAB_KEY)) || 0;
        let tabButtons = [];
        let hiddenBosses = loadJSON(HIDDEN_KEY, []);   // id kolumn ukrytych przez gracza
        let editHidden = false;                        // tryb wyboru: kliknięcie zakładki ukrywa / pokazuje herosa
        let alertGroup = localStorage.getItem(GROUP_KEY) === ZINGA_GROUP ? ZINGA_GROUP : '';
        let loopsStarted = false;
        let radarData = {};          // rowId mapy -> { players, ts }
        let currentRowId = null;     // mapa eventowa, na której stoi bohater
        let lastRadarSig = '';
        let lastRadarSent = 0;

        injectStyle(CSS);

        const savedPos = loadJSON(POS_KEY, { top: '282px', left: '355px' });
        const savedSize = loadJSON(SIZE_KEY, { width: '280px', height: DEFAULT_HEIGHT });
        const isSavedMinimized = loadFlag(MINIMIZED_KEY);

        const container = document.createElement('div');
        container.id = 'mapSyncContainer';
        container.className = 'c-window border-window ui-draggable transparent';
        container.dataset.prevHeight = savedSize.height && savedSize.height !== MIN_HEIGHT ? savedSize.height : DEFAULT_HEIGHT;
        container.style.cssText = `position: absolute; z-index: 19; display: block; left: ${savedPos.left}; top: ${savedPos.top}; width: ${savedSize.width}; height: ${isSavedMinimized ? MIN_HEIGHT : container.dataset.prevHeight};`;
        container.innerHTML = containerHtml(isSavedMinimized);
        // Interfejs zmienia się tylko z przeładowaniem strony, więc sprawdzamy raz. 
        if (isClassicInterface()) {
            injectStyle(SI_CSS);
            container.classList.add('mapsync-si');
        }
        document.body.appendChild(container);

        const $ = sel => container.querySelector(sel);
        const mList = $('#mList');
        const tabsHeader = $('#tabsHeader');
        const filterBtn = $('#filterBtn');
        const hideBtn = $('#hideBtn');
        const listContainer = $('#mapSyncListContainer');
        const zingaLabel = $('#zingaLabel');
        const zingaCheck = $('#zingaCheck');

        const isMinimized = () => container.style.height === MIN_HEIGHT;

        // --- okno ---

        makeDraggable(container, { handle: $('#dragHandle'), storageKey: POS_KEY, threshold: 0 });
        makeResizable(container, $('#resizeHandle'), {
            minWidth: 200,
            minHeight: 150,
            lockHeight: isMinimized,
            onEnd: size => saveJSON(SIZE_KEY, size),
        });
        setupOpacityButton(container, $('#opacityBtn'), OPACITY_KEY, 4);

        $('#minBtn').onclick = function () {
            if (!isMinimized() && container.offsetHeight > 30) {
                container.dataset.prevHeight = container.style.height;
                container.style.height = MIN_HEIGHT;
                this.style.transform = 'rotate(45deg)';
                localStorage.setItem(MINIMIZED_KEY, 'true');
            } else {
                const restored = container.dataset.prevHeight && container.dataset.prevHeight !== MIN_HEIGHT
                    ? container.dataset.prevHeight
                    : DEFAULT_HEIGHT;
                container.style.height = restored;
                this.style.transform = 'rotate(0deg)';
                localStorage.setItem(MINIMIZED_KEY, 'false');
                saveJSON(SIZE_KEY, { width: container.style.width, height: restored });
            }
        };

        // 👁: tryb wyboru herosów do ukrycia (działa też dotykiem, bez prawego przycisku).
        hideBtn.onclick = () => {
            editHidden = !editHidden;
            renderTabs();
            render();
        };

        filterBtn.onclick = () => {
            filterActive = !filterActive;
            filterBtn.style.backgroundColor = filterActive ? 'rgba(255, 255, 255, 0.2)' : 'transparent';
            filterBtn.style.borderRadius = '3px';
            if (filterActive) updateMapColors();
            else render();
        };

        // Żinga: wołania o pomoc tylko w obrębie grupy (drugi klan ich nie widzi i odwrotnie).
        zingaCheck.checked = alertGroup === ZINGA_GROUP;
        zingaCheck.onchange = () => {
            alertGroup = zingaCheck.checked ? ZINGA_GROUP : '';
            localStorage.setItem(GROUP_KEY, alertGroup);
        };

        listContainer.addEventListener('wheel', e => e.stopPropagation(), { passive: false });

        // --- dane z serwera ---

        function sync(id, val) {
            sendJSON(socket, { type: 'update_cell', id, val, ts: val !== '' ? Date.now() : 0 });
        }

        function sendGlobalAlert(text) {
            sendJSON(socket, { type: 'send_alert', data: { text, group: alertGroup, sender: getHeroName('???'), ts: Date.now() } });
        }

        function getCell(id) {
            return cachedData[id] || { val: '', ts: 0 };
        }

        function rowCells(row) {
            return JSON.parse(row.getAttribute('data-ids')).map(getCell);
        }

        function showLoginModal() {
            if (document.getElementById('mapSyncLoginOverlay')) return;
            const overlay = document.createElement('div');
            overlay.id = 'mapSyncLoginOverlay';
            overlay.style.cssText = `
                display: flex; position: absolute; flex-direction: column; align-items: center; justify-content: center;
                width: 100%; height: 100%; left: 0; top: 0;
                background-color: rgba(15, 15, 15, 0.85); z-index: 10;
                text-align: center; padding: 10px; box-sizing: border-box;
            `;
            overlay.innerHTML = `
                <div style="color: #e2e8f0; font-size: 12px; font-weight: 500; margin-bottom: 10px;">
                    Zaloguj się przez Discord, aby zobaczyć mapy
                </div>
                <button style="background: #5865f2; color: #fff; border: none; padding: 6px 14px; border-radius: 6px; cursor: pointer; font-weight: 600; font-size: 11px;">
                    Połącz konto
                </button>
            `;
            overlay.querySelector('button').onclick = redirectToDiscordLogin;
            listContainer.appendChild(overlay);
        }

        function initSocket() {
            if (!discordToken) return showLoginModal();

            socket = openSyncSocket(BACKEND_URL, discordToken);

            socket.onopen = () => {
                document.getElementById('mapSyncLoginOverlay')?.remove();
                lastRadarSig = '';          // nowe połączenie = serwer nie ma naszego raportu, wysyłamy od razu
                lastRadarSent = 0;
                if (loopsStarted) return;
                loopsStarted = true;
                setInterval(autoMapCheck, 1000);
                setInterval(() => {
                    if (currentMyId) sendJSON(socket, { type: 'heartbeat', nick: getHeroName('???'), id: currentMyId });
                }, 1000);
            };

            socket.onmessage = event => {
                const msg = JSON.parse(event.data);
                if (msg.type === 'auth_error') {
                    clearDiscordToken();
                    discordToken = null;
                    showLoginModal();
                } else if (msg.type === 'init_data') {
                    cachedData = msg.data || {};
                    render();
                } else if (msg.type === 'cell_updated') {
                    cachedData[msg.id] = { val: msg.val, ts: msg.ts };
                    updateMapColors();
                } else if (msg.type === 'radar_updated') {
                    if (msg.players?.length) radarData[msg.map] = { players: msg.players, ts: msg.ts };
                    else delete radarData[msg.map];
                    updateMapColors();
                } else if (msg.type === 'global_alert') {
                    if ((msg.data?.group || '') === alertGroup) showGlobalModal(msg.data);
                }
            };

            socket.onclose = e => {
                if (e.code === 4001) {
                    clearDiscordToken();
                    showLoginModal();
                } else {
                    setTimeout(initSocket, 5000);
                }
            };
        }

        /** Zajmuje slot na mapie, na której stoi bohater (jeden z dwóch na mapę). */
        function autoMapCheck() {
            const currentMap = getMapName();
            const myNick = getHeroName('???');
            let found = false;
            currentRowId = null;

            columnsData.forEach(col => {
                col.maps.forEach((mapData, i) => {
                    if (mapData[0] !== currentMap) return;
                    found = true;
                    currentRowId = `${col.id}${i}`;

                    const id1 = `${col.id}${i}_1`, id2 = `${col.id}${i}_2`;
                    const d1 = getCell(id1), d2 = getCell(id2);

                    if (d1.val === myNick || d2.val === myNick) {
                        currentMyId = d1.val === myNick ? id1 : id2;
                        cachedData[currentMyId].ts = Date.now();
                        return;
                    }

                    if (!d1.val) currentMyId = id1;
                    else if (!d2.val) currentMyId = id2;
                    else currentMyId = d1.ts <= d2.ts ? id1 : id2;

                    sync(currentMyId, myNick);
                    cachedData[currentMyId] = { val: myNick, ts: Date.now() };
                });
            });

            if (!found) currentMyId = null;
            reportRadar();
        }

        // --- radar: kto (poza graczami z dodatkiem) stoi na mapie ---

        /**
         * Wysyła listę graczy, których widzimy na mapie: przy zmianie (max co 2 s), inaczej co 5 s. Wrogowie pierwsi, max 40.
         * Serwer sumuje raporty wszystkich graczy z mapy (każdy widzi inny kawałek przez mgłę wojny).
         */
        function reportRadar() {
            if (!currentRowId) {
                lastRadarSig = '';
                return;
            }
            const me = win.Engine?.hero?.d ?? win.hero ?? {};
            const myClanId = getClanId();
            const players = [{ nick: getHeroName(''), lvl: me.lvl, prof: me.prof, enemy: false, friend: true }]
                .concat(getMapPlayers().map(p => ({
                    nick: p.nick, lvl: p.lvl, prof: p.prof,
                    enemy: isEnemyRelation(p.relation),
                    friend: isFriendlyPlayer(p, myClanId),
                })))
                .filter(p => p.nick)
                .sort((a, b) => (b.enemy ? 1 : 0) - (a.enemy ? 1 : 0))
                .slice(0, RADAR_MAX_PLAYERS);
            const sig = currentRowId + '|' + players.map(p => p.nick + (p.enemy ? '!' : p.friend ? '+' : '')).sort().join(',');
            const now = Date.now();
            if (sig === lastRadarSig && now - lastRadarSent < RADAR_RESEND) return;
            if (sig !== lastRadarSig && now - lastRadarSent < RADAR_MIN_INTERVAL && sig.startsWith(currentRowId + '|') && lastRadarSig.startsWith(currentRowId + '|')) return;
            lastRadarSig = sig;
            lastRadarSent = now;
            sendJSON(socket, { type: 'radar', map: currentRowId, players });
        }

        /** Wszyscy gracze z radaru na mapie (null = brak świeżego radaru): wrogowie, przyjaciele, neutralni. */
        function playersOn(rowId) {
            const entry = radarData[rowId];
            if (!entry || Date.now() - entry.ts > RADAR_TTL) return null;
            const rank = p => p.enemy ? 0 : p.friend ? 1 : 2;
            return [...entry.players].sort((a, b) => rank(a) - rank(b));
        }

        function rowTooltip(row) {
            const players = playersOn(row.dataset.rowId);
            if (!players) {
                const occupants = rowCells(row).filter(d => d.val).map(d => ({ left: escapeHtml(d.val) }));
                return tooltipList(occupants, 'Brak graczy na mapie');
            }
            const ago = Math.floor((Date.now() - radarData[row.dataset.rowId].ts) / 1000);
            const rows = players.map(p => ({
                left: p.enemy ? `<span style="color: ${RADAR_ENEMY_COLOR};">${escapeHtml(p.nick)}</span>`
                    : p.friend ? `<span style="color: #22c55e;">${escapeHtml(p.nick)}</span>`
                    : `<span style="opacity: 0.6;">${escapeHtml(p.nick)}</span>`,
                right: `${p.lvl || ''}${escapeHtml(p.prof)}`,
            }));
            return `<div style="color: #8b8b8b; font-size: 10px; margin-bottom: 2px; padding: 0 2px;">Na mapie (${players.length}) · ${formatElapsed(ago)} temu</div>${tooltipList(rows, 'Brak graczy na mapie')}`;
        }

        // --- render ---

        const isHidden = col => hiddenBosses.includes(col.id);

        /** Aktywna zakładka zawsze na widocznym herosie (jeśli jakiś jest). */
        function fixCurrentTab() {
            if (columnsData[currentTab] && !isHidden(columnsData[currentTab])) return;
            const first = columnsData.findIndex(col => !isHidden(col));
            currentTab = first < 0 ? 0 : first;
        }

        function renderTabs() {
            tabsHeader.innerHTML = '';
            fixCurrentTab();
            // W trybie wyboru widać wszystkich herosów (ukryci przygaszeni), poza nim tylko widocznych.
            tabButtons = columnsData.flatMap((col, index) => {
                if (!editHidden && isHidden(col)) return [];
                const btn = document.createElement('button');
                btn.className = 'nav-btn';
                btn.dataset.index = index;
                btn.dataset.fullBossName = col.boss_name ? col.boss_name.toLowerCase() : '';
                btn.dataset.tabName = tabNameOf(col);
                btn.innerHTML = `
                    <span style="font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; width: 100%; letter-spacing: 0.3px;">${tabNameOf(col)}</span>
                    <span class="tab-timer-span" style="font-size: 9.5px; font-weight: 500; line-height: 1.2; margin-top: 1px; color: #64748b; opacity: 0.4;">brak</span>
                `;
                btn.onclick = () => {
                    if (editHidden) {
                        hiddenBosses = isHidden(col) ? hiddenBosses.filter(id => id !== col.id) : [...hiddenBosses, col.id];
                        saveJSON(HIDDEN_KEY, hiddenBosses);
                        renderTabs();
                        render();
                        return;
                    }
                    currentTab = index;
                    localStorage.setItem(TAB_KEY, currentTab);
                    updateTabTimers();
                    render();
                };
                tabsHeader.appendChild(btn);
                return [btn];
            });
            tabsHeader.appendChild(filterBtn);
            tabsHeader.appendChild(hideBtn);
            tabsHeader.appendChild(zingaLabel);
            hideBtn.classList.toggle('active', editHidden);
            hideBtn.style.backgroundColor = editHidden ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0,0,0,0.2)';
            updateTabTimers();
        }

        function updateTabTimers() {
            const now = Date.now();
            const timers = getBossTimers().filter(t => !isNaN(t.maxTime) && t.maxTime > now);

            tabButtons.forEach(btn => {
                const index = Number(btn.dataset.index);
                const { fullBossName, tabName } = btn.dataset;
                const timer = timers.find(t => {
                    const key = t.name.trim().toLowerCase();
                    return fullBossName.includes(key) || key.includes(fullBossName) || tabName.toLowerCase().includes(key);
                });

                let text = '';
                let color = '#64748b';
                if (timer && now < timer.minTime) {
                    text = formatHMS(Math.floor((timer.minTime - now) / 1000));
                    color = '#ffffff';
                } else if (timer) {
                    text = formatHMS(Math.floor((timer.maxTime - now) / 1000));
                    color = '#f98509';
                }

                btn.classList.toggle('active', index === currentTab);
                btn.style.cssText = `
                    flex: 1; cursor: pointer; padding: 4px 2px; font-size: 10px;
                    display: flex; flex-direction: column; align-items: center; justify-content: center;
                    overflow: hidden; box-sizing: border-box; border-radius: 4px;
                    background: ${index === currentTab ? 'rgba(100, 116, 139, 0.4)' : 'rgba(0, 0, 0, 0.2)'};
                    transition: all 0.2s ease;
                    opacity: ${isHidden(columnsData[index]) ? '0.35' : '1'};
                    ${editHidden && isHidden(columnsData[index]) ? 'text-decoration: line-through;' : ''}
                `;

                const span = btn.querySelector('.tab-timer-span');
                span.style.color = color;
                span.style.opacity = text ? '1' : '0.4';
                span.innerText = text || 'brak';
            });
        }

        function render() {
            mList.innerHTML = '';
            const activeCol = columnsData[currentTab];
            if (!activeCol || isHidden(activeCol)) {
                $('#tabTitleSpan').innerText = 'Event Heros Helper';
                mList.innerHTML = '<div style="color: #8b8b8b; font-size: 11px; text-align: center; padding: 12px 4px;">Wszyscy herosi ukryci. Kliknij 👁, żeby ich pokazać.</div>';
                return;
            }

            $('#tabTitleSpan').innerText = `Event Heros Helper (${tabNameOf(activeCol)})`;

            (activeCol.maps || []).forEach(([mapName, mapColor], i) => {
                const rowId = `${activeCol.id}${i}`;
                const row = document.createElement('div');
                row.className = 'map-row one-other tw-list-item';
                row.id = `row_${rowId}`;
                row.setAttribute('data-ids', JSON.stringify([`${rowId}_1`, `${rowId}_2`]));
                row.dataset.rowId = rowId;
                row.innerHTML = `
                    <div class="m-name-container">
                        <span class="m-occ" id="occ_${rowId}"></span>
                        <span class="m-name" style="color: ${mapColor}">${mapName}</span>
                    </div>
                    <span class="m-timer" id="timer_${rowId}">--:--</span>
                `;

                row.oncontextmenu = e => {
                    e.preventDefault();
                    e.stopPropagation();
                    sendGlobalAlert(`Nikogo nie ma na <b style="color:#ef4444">${mapName}</b>`);
                };
                row.onmouseenter = () => {
                    showTooltip(row, `<div>${rowTooltip(row)}</div>`);
                    if (container.classList.contains('mapsync-si')) document.querySelector('.tp-tip')?.classList.add('mapsync-si-tip');
                };
                row.onmouseleave = hideTooltip;

                mList.appendChild(row);
            });
            updateMapColors();
        }

        function updateMapColors() {
            const now = Date.now();
            const rows = [...mList.querySelectorAll('.map-row')];

            rows.forEach(row => {
                const cells = rowCells(row);
                const lastTs = Math.max(...cells.map(d => d.ts || 0));
                const occupants = cells.filter(d => d.val).length;
                row.setAttribute('data-last-ts', lastTs);

                // Zielona: przyjaciele/klan/sojusz, czerwona: wrogowie, neutralni tylko w tooltipie. Bez radaru - zajęte sloty.
                const players = playersOn(row.dataset.rowId);
                const enemies = players ? players.filter(p => p.enemy).length : 0;
                const friends = players ? players.filter(p => p.friend && !p.enemy).length : occupants;
                // Stała szerokość: zawsze dwie kolumny po 2 cyfry (max 99)
                row.querySelector('.m-occ').innerHTML =
                    `<span class="m-friends" title="Gracze">${friends ? Math.min(friends, 99) : ''}</span>` +
                    `<span class="m-enemies" title="Wrogowie">${enemies ? Math.min(enemies, 99) : ''}</span>`;

                const timerSpan = row.querySelector('.m-timer');
                let diff = -1;
                if (lastTs > 0) {
                    diff = Math.max(0, (now - lastTs) / 1000);
                    timerSpan.innerText = formatElapsed(diff);
                    timerSpan.style.color = diff < 90 ? '#22c55e' : diff < 180 ? '#eab308' : '#ef4444';
                } else {
                    timerSpan.innerText = '--:--';
                    timerSpan.style.color = '#475569';
                }

                // Filtr: chowa mapy sprawdzone w ciągu ostatnich 3 minut.
                row.style.display = filterActive && diff !== -1 && diff <= 180 ? 'none' : 'flex';
            });

            if (filterActive) {
                rows.sort((a, b) => parseInt(a.getAttribute('data-last-ts')) - parseInt(b.getAttribute('data-last-ts')))
                    .forEach(row => mList.appendChild(row));
            }
        }

        // --- skrót: wołanie o pomoc ---

        const assignedKey = localStorage.getItem(ALERT_KEY) || 'y';
        window.addEventListener('keydown', e => {
            if (isTypingTarget(e.target)) return;
            if (e.key.toLowerCase() === assignedKey) {
                sendGlobalAlert(`Potrzebna pomoc na: <b style="color:#ef4444">${getMapNameWithXY()}</b>`);
            }
        });

        setInterval(() => {
            updateTabTimers();
            updateMapColors();
        }, 1000);

        fetch(DATA_URL)
            .then(res => res.json())
            .then(config => {
                columnsData = config.columns || [];
                renderTabs();
                render();
                initSocket();
            })
            .catch(e => console.error('[Event Helper] data.json:', e));
    },
};
