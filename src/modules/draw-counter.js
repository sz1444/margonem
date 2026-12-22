import { win } from '../core/env.js';
import { injectStyle } from '../core/dom.js';

// Remis („Walka nie wyłoniła zwycięzcy”) przychodzi po 75 turach na każdego uczestnika walki:
// 1v1 → 150 tur, 1 na 2 → 225 tur (policzone na dwóch takich walkach).
export const TURNS_PER_WARRIOR = 75;
export const drawLimit = warriors => TURNS_PER_WARRIOR * Math.max(2, warriors);
const WARN_AT = 10;   // od tylu tur do remisu licznik robi się czerwony
const WIDGET_ID = 'drawCounter';

// Wpisy, które nie są ruchem postaci: leczenie i obrażenia od ran / efektów na początku tury.
const PASSIVE = new Set(['heal', 'wound', 'injure', 'critwound', 'poison', 'fire', 'light', 'frost', 'hp_per-allies']);

/** „16765=95.32;18517=100.00;tspell=Szybki atak;+dmg=10” → { attacker, defender, actions: Map }. */
function parseLine(line) {
    const [a = '', d = '', ...rest] = String(line).split(';');
    const actions = new Map();
    for (const part of rest) {
        const i = part.indexOf('=');
        actions.set(i < 0 ? part : part.slice(0, i), i < 0 ? '' : part.slice(i + 1));
    }
    return { attacker: a.split('=')[0], defender: d.split('=')[0], actions };
}

/**
 * Licznik tur z wpisów logu walki (f.m). Tura = umiejętność (z jej ciosem), zwykły atak albo „utrata tury”.
 * Cios zaraz po umiejętności tej samej postaci, rzuconej w przeciwnika, należy do tej samej tury.
 */
export function createTurnCounter() {
    let turns = 0;
    let pendingHit = null;   // id postaci, której umiejętność czeka jeszcze na swój cios

    function add(line) {
        const { attacker, defender, actions } = parseLine(line);
        const keys = [...actions.keys()];
        if (actions.has('txt')) {
            if (/utrata tury/i.test(actions.get('txt'))) { turns++; pendingHit = null; }
            return;
        }
        if (!keys.length || keys.every(k => PASSIVE.has(k))) return;
        if (actions.has('tspell')) {
            turns++;
            // Na siebie (aury, osłony) i okrzyki nie mają osobnego ciosu.
            pendingHit = defender && defender !== '0' && defender !== attacker && !actions.has('shout') ? attacker : null;
        } else if (actions.has('+dmg')) {
            if (pendingHit === attacker) pendingHit = null;
            else turns++;
        }
    }

    return {
        add,
        reset() { turns = 0; pendingHit = null; },
        get turns() { return turns; },
    };
}

const CSS = `
    #${WIDGET_ID} {
        position: absolute; bottom: 8px; left: 8px; z-index: 9999; height: 36px; padding: 0 12px; box-sizing: border-box;
        display: flex; align-items: center; gap: 6px; border: 1px solid #111; border-radius: 6px; user-select: none; pointer-events: none;
        background: linear-gradient(180deg, #3a3a3a 0%, #222 100%); box-shadow: 0 2px 6px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.07);
        color: #ccc; font-size: 10px; font-weight: 300; letter-spacing: 0.4px; white-space: nowrap;
    }
    #${WIDGET_ID} b { color: #fff; font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; }
    #${WIDGET_ID}.warn { background: linear-gradient(180deg, #7a1a1a 0%, #4a0e0e 100%); border-color: #8b0000; color: #fff; }
`;

export default {
    id: 'draw-counter',
    name: 'Licznik remisu',
    description: `W oknie walki pokazuje, ile tur zostało do remisu (walka kończy się bez zwycięzcy po ${TURNS_PER_WARRIOR} turach na każdego walczącego).`,
    dev: true,

    run() {
        injectStyle(CSS);
        const counter = createTurnCounter();
        let active = false;
        const warriors = new Set();   // id wszystkich uczestników tej walki
        let widget = null;

        function render() {
            const battleWindow = document.querySelector('.battle-window');
            if (!active || !battleWindow) {
                widget?.remove();
                widget = null;
                return;
            }
            if (!widget || widget.parentElement !== battleWindow) {
                widget?.remove();
                widget = document.createElement('div');
                widget.id = WIDGET_ID;
                battleWindow.appendChild(widget);
            }
            const limit = drawLimit(warriors.size);
            const left = Math.max(0, limit - counter.turns);
            widget.innerHTML = `Remis za <b>${left}</b> ${left === 1 ? 'turę' : left % 10 >= 2 && left % 10 <= 4 && (left % 100 < 12 || left % 100 > 14) ? 'tury' : 'tur'}`;
            widget.title = `Tura ${counter.turns} z ${limit} (${warriors.size} walczących × ${TURNS_PER_WARRIOR})`;
            widget.classList.toggle('warn', left <= WARN_AT);
        }

        function onPacket(data) {
            const f = data?.f;
            if (!f) return;
            // Start walki (także po odświeżeniu strony w trakcie): gra przysyła wtedy log od początku.
            if (f.init) { counter.reset(); warriors.clear(); active = true; }
            // Lista walczących: pełna na starcie, później tylko zmiany (np. ktoś dołącza).
            if (active && f.w && typeof f.w === 'object') Object.keys(f.w).forEach(id => warriors.add(id));
            if (Array.isArray(f.m) && active) f.m.forEach(counter.add);
            if (f.close === 1 || f.endBattle) active = false;
            if (f.init || f.m || f.close || f.endBattle) render();
        }

        const patch = () => {
            const comm = win.Engine?.communication;
            const orig = comm?.onMessageWebSocket;
            if (!orig) return false;
            if (orig.__drawCounter) return true;
            const wrapped = function (ev) {
                const result = orig.apply(this, arguments);
                try { onPacket(JSON.parse(String(ev?.data ?? ev))); } catch {}
                return result;
            };
            // Znaczniki innych dodatków (np. __uab) zostają, żeby nie owijały funkcji drugi raz.
            Object.assign(wrapped, orig, { __drawCounter: true });
            comm.onMessageWebSocket = wrapped;
            return true;
        };
        let tries = 0;
        const iv = setInterval(() => { if (patch() || ++tries > 40) clearInterval(iv); }, 500);
    },
};
