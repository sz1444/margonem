// Sala Tronowa: bohater ma stać na (32, 13) albo o jedną kratkę obok — dalej ekran świeci na czerwono.
import { win } from '../core/env.js';
import { injectStyle } from '../core/dom.js';
import { getMapName } from '../core/game.js';

const MAP_NAME = 'sala tronowa';
const SPOT = { x: 32, y: 13 };
// Dozwolona odległość w kratkach (także po skosie).
const MAX_DISTANCE = 1;
const CHECK_INTERVAL = 200;

const CSS = `
    #mrgThroneAlert {
        position: fixed; inset: 0; z-index: 99999; pointer-events: none; display: none;
        background: rgba(255, 0, 0, 0.12);
        box-shadow: inset 0 0 140px 30px rgba(255, 0, 0, 0.65);
        animation: mrgThronePulse 1s ease-in-out infinite;
    }
    @keyframes mrgThronePulse { 50% { opacity: 0.55; } }
`;

/** Kratka bohatera: pozycja rysowana (w trakcie chodzenia), a gdy jej brak — z danych. */
function heroTile() {
    const hero = win.Engine?.hero;
    const x = hero?.rx ?? hero?.d?.x ?? win.hero?.x;
    const y = hero?.ry ?? hero?.d?.y ?? win.hero?.y;
    if (x == null || y == null) return null;
    return { x: Math.round(x), y: Math.round(y) };
}

function isTooFar() {
    if (getMapName('').trim().toLowerCase() !== MAP_NAME) return false;
    const tile = heroTile();
    if (!tile) return false;
    return Math.max(Math.abs(tile.x - SPOT.x), Math.abs(tile.y - SPOT.y)) > MAX_DISTANCE;
}

export default {
    id: 'throne-room',
    name: 'Sala Tronowa',
    description: 'Na Sali Tronowej ekran świeci na czerwono, gdy stoisz dalej niż kratkę od (32, 13).',
    dev: true,

    run() {
        injectStyle(CSS);
        const overlay = document.createElement('div');
        overlay.id = 'mrgThroneAlert';
        document.body.appendChild(overlay);

        let shown = false;
        setInterval(() => {
            const tooFar = isTooFar();
            if (tooFar === shown) return;
            shown = tooFar;
            overlay.style.display = shown ? 'block' : 'none';
        }, CHECK_INTERVAL);
    },
};
