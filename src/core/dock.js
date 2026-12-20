// Zamykanie okien dodatków: zamknięte okno znika całkiem, a jego ikonka trafia do małego paska, który je przywraca.
// Hub i ukryte dodatki to osobne bundle — pasek jest jeden na stronę, więc jego stan trzymamy w DOM.
import { injectStyle } from './dom.js';
import { loadJSON, loadFlag, saveFlag } from './storage.js';
import { makeDraggable } from './drag.js';

// Na razie tylko w wersjach dev (/hub.js?mode=dev, /hidden.js?dev=true); w zwykłych przycisk zwija okno jak dotąd.
const DOCK_ENABLED = __HUB_DEV__ || __HIDDEN_DEV__;

const DOCK_ID = 'groliDock';
const POS_KEY = 'groliDock_pos';
const FOLDED_KEY = 'groliDock_folded';

const svg = body => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const DOCK_ICONS = {
    calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
    skull: svg('<path d="M12 3a8 8 0 0 0-8 8c0 3 1.5 5 4 6v4h8v-4c2.5-1 4-3 4-6a8 8 0 0 0-8-8zM12 18v3"/><circle cx="9" cy="11.5" r="1.2"/><circle cx="15" cy="11.5" r="1.2"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
    group: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.3.8 3.5 2.7 3.5 5.5"/>'),
    map: svg('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    shield: svg('<path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M12 8v7M9 11h6"/>'),
};

const CSS = `
    #${DOCK_ID} {
        position: fixed; z-index: 10000; display: flex; flex-direction: column; gap: 2px; padding: 2px;
        background: rgba(10, 10, 14, 0.9); border: 1px solid rgba(255,255,255,0.35); border-radius: 8px; user-select: none;
    }
    #${DOCK_ID}[hidden], #${DOCK_ID} [hidden], #${DOCK_ID}.folded .groli-dock-list { display: none !important; }
    #${DOCK_ID} .groli-dock-list { display: flex; flex-direction: column; gap: 2px; }
    #${DOCK_ID} .groli-dock-btn {
        width: 28px; height: 28px; box-sizing: border-box; display: flex; align-items: center; justify-content: center;
        border: 1px solid transparent; border-radius: 6px; color: #ddd; cursor: pointer;
    }
    #${DOCK_ID} .groli-dock-btn:hover { color: #5fe06a; }
    #${DOCK_ID} .groli-dock-fold { border-color: #3fae4a; color: #fff; }
    #${DOCK_ID}.folded .groli-dock-fold svg { transform: rotate(180deg); }
`;

function getDock() {
    const existing = document.getElementById(DOCK_ID);
    if (existing) return existing;

    injectStyle(CSS);
    const pos = loadJSON(POS_KEY, { top: '40%', left: '8px' });
    const dock = document.createElement('div');
    dock.id = DOCK_ID;
    dock.hidden = true;
    dock.style.top = pos.top;
    dock.style.left = pos.left;
    dock.classList.toggle('folded', loadFlag(FOLDED_KEY));
    dock.innerHTML = `
        <div class="groli-dock-btn groli-dock-fold" title="Zamknięte dodatki (przeciągnij, żeby przesunąć)">${svg('<path d="M5 15l7-7 7 7"/>')}</div>
        <div class="groli-dock-list"></div>
    `;
    document.body.appendChild(dock);

    makeDraggable(dock, {
        handle: dock.querySelector('.groli-dock-fold'),
        storageKey: POS_KEY,
        onClick: () => {
            saveFlag(FOLDED_KEY, dock.classList.toggle('folded'));
            refreshDock(dock);
        },
    });
    return dock;
}

/** Pasek widać tylko, gdy coś jest zamknięte; rosnąc, nie wychodzi poza dół ekranu. */
function refreshDock(dock) {
    dock.hidden = !dock.querySelector('.groli-dock-list > :not([hidden])');
    if (dock.hidden) return;
    const maxTop = Math.max(0, window.innerHeight - dock.offsetHeight);
    if (dock.offsetTop > maxTop) dock.style.top = maxTop + 'px';
}

/**
 * Przycisk `button` zamyka `panel`, ikonka w pasku go przywraca. Stan zapamiętywany pod storageKey.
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
    item.title = title;
    item.innerHTML = icon;
    dock.querySelector('.groli-dock-list').appendChild(item);

    function apply() {
        if (closed) panel.style.setProperty('display', 'none', 'important');
        else panel.style.setProperty('display', display, priority);
        item.hidden = !closed;
        refreshDock(dock);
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
        setClosed(false);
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
