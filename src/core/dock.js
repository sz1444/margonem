// Pasek ikonek dodatków: klik w ikonkę otwiera / zamyka okno (zamknięte znika całkiem), otwarte świecą na zielono.
// Hub i ukryte dodatki to osobne bundle — pasek jest jeden na stronę, więc jego stan trzymamy w DOM.
import { injectStyle } from './dom.js';
import { loadFlag, saveFlag } from './storage.js';

// Na razie tylko w wersjach dev (/hub.js?mode=dev, /hidden.js?dev=true); w zwykłych przycisk zwija okno jak dotąd.
const DOCK_ENABLED = __HUB_DEV__ || __HIDDEN_DEV__;

const DOCK_ID = 'groliDock';
const EDGE_GAP = 6;   // odstęp od krawędzi okna gry
const FOLDED_KEY = 'groliDock_folded';

const svg = (body, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

// Ikonki dwutonowe: główny kształt (FILL) ma lekkie wypełnienie w kolorze obrysu.
const FILL = 'fill="currentColor" fill-opacity=".22"';
export const DOCK_ICONS = {
    calendar: svg(`<rect ${FILL} x="3" y="4" width="18" height="18" rx="2.5"/><path d="M3 10h18M8 2v4M16 2v4"/><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01" stroke-width="2.2"/>`),
    skull: svg(`<path ${FILL} d="M15 22a1 1 0 0 0 1-1v-1a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20v1a1 1 0 0 0 1 1z"/><path d="M12 16.5v.5"/><circle cx="9" cy="12" r="1.2" fill="currentColor"/><circle cx="15" cy="12" r="1.2" fill="currentColor"/>`),
    timer: svg(`<circle ${FILL} cx="12" cy="14" r="8"/><path d="M10 2h4M12 14l3-3"/>`),
    globe: svg(`<circle ${FILL} cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20M2 12h20"/>`),
    invite: svg(`<circle ${FILL} cx="9" cy="7" r="4"/><path ${FILL} d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><path d="M19 8v6M22 11h-6"/>`),
    map: svg(`<path ${FILL} d="M18 8c0 3.6-3.9 7.4-5.4 8.8a1 1 0 0 1-1.2 0C9.9 15.4 6 11.6 6 8a6 6 0 0 1 12 0"/><circle cx="12" cy="8" r="1.5" fill="currentColor"/><path d="M8.7 14H5a1 1 0 0 0-.95.68l-2 6A1 1 0 0 0 3 22h18a1 1 0 0 0 .95-1.32l-2-6A1 1 0 0 0 19 14h-3.7"/>`),
    shield: svg(`<path ${FILL} d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8.5v6M9 11.5h6"/>`),
};

const CSS = `
    #${DOCK_ID} {
        position: fixed; z-index: 10000; display: flex; flex-direction: column; gap: 3px; padding: 3px; user-select: none;
        background: rgba(13, 13, 17, 0.94); border: 1px solid rgba(255,255,255,0.18); border-radius: 10px; box-shadow: 0 3px 12px rgba(0,0,0,0.5);
    }
    #${DOCK_ID} .groli-dock-list { display: flex; flex-direction: column; gap: 3px; }
    #${DOCK_ID}.folded .groli-dock-list { display: none; }
    #${DOCK_ID} .groli-dock-btn {
        position: relative; width: 30px; height: 30px; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
        border-radius: 7px; color: #8a8a94; cursor: pointer; transition: color .15s, background-color .15s;
    }
    #${DOCK_ID} .groli-dock-btn svg { display: block; }
    #${DOCK_ID} .groli-dock-btn:hover { color: #fff; background-color: rgba(255,255,255,0.09); }
    #${DOCK_ID} .groli-dock-btn.active { color: #5fe06a; background-color: rgba(95,224,106,0.13); }
    #${DOCK_ID} .groli-dock-btn.active:hover { color: #8df596; background-color: rgba(95,224,106,0.22); }
    #${DOCK_ID} .groli-dock-fold { height: 20px; color: #d5d5da; border: 1px solid rgba(95,224,106,0.5); }
    #${DOCK_ID} .groli-dock-fold:hover { border-color: #5fe06a; }
    #${DOCK_ID}.folded .groli-dock-fold svg { transform: rotate(180deg); }
    #${DOCK_ID} .groli-dock-btn:hover::after {
        content: attr(data-tip); position: absolute; left: calc(100% + 9px); top: 50%; transform: translateY(-50%);
        padding: 4px 8px; border: 1px solid rgba(255,255,255,0.18); border-radius: 6px; background: rgba(13, 13, 17, 0.96);
        color: #eee; font: 11px/14px Verdana, sans-serif; white-space: nowrap; pointer-events: none; box-shadow: 0 2px 8px rgba(0,0,0,0.5);
    }
`;

function getDock() {
    const existing = document.getElementById(DOCK_ID);
    if (existing) return existing;

    injectStyle(CSS);
    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.classList.toggle('folded', loadFlag(FOLDED_KEY));
    dock.innerHTML = `
        <div class="groli-dock-btn groli-dock-fold" data-tip="Dodatki">${svg('<path d="M6 15l6-6 6 6"/>', 14)}</div>
        <div class="groli-dock-list"></div>
    `;
    document.body.appendChild(dock);

    dock.querySelector('.groli-dock-fold').addEventListener('click', e => {
        e.stopPropagation();
        saveFlag(FOLDED_KEY, dock.classList.toggle('folded'));
    });
    pinToGameCorner(dock);
    return dock;
}

/** Trzyma pasek w lewym górnym rogu mapy; kolumna czatu i górna belka gry go nie zasłaniają. */
function pinToGameCorner(dock) {
    const layer = document.querySelector('.game-layer') ?? document.querySelector('#GAME_CANVAS, #base');
    const column = document.querySelector('.interface-layer .main-column.left-column');

    const place = () => {
        const area = layer?.getBoundingClientRect() ?? { left: 0, top: 0 };
        const chat = column?.getBoundingClientRect();
        // Gdy mapa wchodzi pod kolumnę czatu, zaczynamy za kolumną.
        const left = chat?.width && chat.left <= area.left + 1 ? Math.max(area.left, chat.right) : area.left;
        dock.style.left = Math.max(0, left) + EDGE_GAP + 'px';
        dock.style.top = Math.max(0, area.top) + EDGE_GAP + 'px';
    };
    place();
    window.addEventListener('resize', place);

    const sizes = new ResizeObserver(place);
    for (const el of [layer, column]) if (el) sizes.observe(el);
    // Otwieranie / zamykanie czatu przełącza klasy okna gry, czasem z animacją.
    const positioner = document.querySelector('.game-window-positioner');
    if (positioner) {
        new MutationObserver(place).observe(positioner, { attributes: true, attributeFilter: ['class', 'style'] });
        positioner.addEventListener('transitionend', place);
    }
}

/**
 * Przycisk `button` zamyka `panel`, ikonka w pasku go otwiera i zamyka. Stan zapamiętywany pod storageKey.
 * onOpen: po przywróceniu okna. collapse(zwinięte): zwijanie okna w wersji bez paska. Zwraca { isClosed }.
 */
export function makeClosable(panel, { button, title, icon, storageKey, onOpen, collapse }) {
    if (!DOCK_ENABLED) return makeCollapsible({ button, storageKey, collapse });

    const dock = getDock();
    const display = panel.style.getPropertyValue('display');
    const priority = panel.style.getPropertyPriority('display');
    let closed = loadFlag(storageKey);

    const item = document.createElement('div');
    item.className = 'groli-dock-btn';
    item.dataset.tip = title;
    item.innerHTML = icon;
    dock.querySelector('.groli-dock-list').appendChild(item);

    function apply() {
        if (closed) panel.style.setProperty('display', 'none', 'important');
        else panel.style.setProperty('display', display, priority);
        item.classList.toggle('active', !closed);
    }

    function setClosed(value) {
        closed = value;
        saveFlag(storageKey, closed);
        apply();
        if (!closed) onOpen?.();
    }

    button.title = 'Zamknij';
    button.addEventListener('click', e => {
        e.stopPropagation();
        setClosed(true);
    });
    item.addEventListener('click', e => {
        e.stopPropagation();
        setClosed(!closed);
    });
    apply();

    return { isClosed: () => closed };
}

/** Wersja bez paska: okno zostaje na ekranie, zwinięte do nagłówka. */
function makeCollapsible({ button, storageKey, collapse }) {
    let collapsed = loadFlag(storageKey);
    const icon = button.querySelector('.ie-icon');
    if (icon) icon.style.transition = 'transform 0.3s ease';

    function apply() {
        collapse?.(collapsed);
        if (icon) icon.style.transform = collapsed ? 'rotate(45deg)' : 'rotate(0deg)';
    }

    button.addEventListener('click', e => {
        e.stopPropagation();
        collapsed = !collapsed;
        saveFlag(storageKey, collapsed);
        apply();
    });
    apply();

    return { isClosed: () => collapsed };
}
