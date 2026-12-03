// Pozycja na tytanie: wojownik / paladyn ma stać na kratce respu tytana albo o jedną obok.
// Gdy jest na mapie tytana bliżej niż 15 kratek od respu, ale dalej niż kratkę — ekran świeci na czerwono.
import { win } from '../core/env.js';
import { injectStyle } from '../core/dom.js';
import { getMapName } from '../core/game.js';

// Mapa (małymi literami) → kratka respu tytana.
const SPOTS = new Map([
    ['bandyckie chowisko - skarbiec', { x: 27, y: 11 }], // Renegat Baulus
    ['wulkan politraki - piekielne czeluście', { x: 23, y: 13 }], // Piekielny Arcymag
    ['lokum złych goblinów - pracownia', { x: 29, y: 10 }], // Versus Zoons
    ['źródło wspomnień', { x: 31, y: 13 }], // Łowczyni Wspomnień
    ['komnata krwawych obrzędów', { x: 22, y: 20 }], // Przyzywacz Demonów
    ['nora jaszczurzych koszmarów - źródło', { x: 15, y: 54 }], // Maddok Magua
    ['teotihuacan', { x: 20, y: 10 }], // Tezcatlipoca
    ['sala zrujnowanej świątyni', { x: 11, y: 14 }], // Barbatos Smoczy Strażnik
    ['sala tronowa', { x: 32, y: 13 }], // Tanroth
]);

// Dozwolona odległość od respu (w kratkach, także po skosie); od ALERT_RANGE kratek dalej już nie ostrzegamy.
const MAX_DISTANCE = 1;
const ALERT_RANGE = 15;
// Tylko wojownik i paladyn.
const PROFS = new Set(['w', 'p']);
const CHECK_INTERVAL = 200;

const CSS = `
    #mrgTitanSpotAlert {
        position: fixed; inset: 0; z-index: 99999; pointer-events: none; display: none;
        background: rgba(255, 0, 0, 0.12);
        box-shadow: inset 0 0 140px 30px rgba(255, 0, 0, 0.65);
        animation: mrgTitanSpotPulse 1s ease-in-out infinite;
    }
    @keyframes mrgTitanSpotPulse { 50% { opacity: 0.55; } }
`;

/** Kratka bohatera: pozycja rysowana (w trakcie chodzenia), a gdy jej brak — z danych. */
function heroTile() {
    const hero = win.Engine?.hero;
    const x = hero?.rx ?? hero?.d?.x ?? win.hero?.x;
    const y = hero?.ry ?? hero?.d?.y ?? win.hero?.y;
    if (x == null || y == null) return null;
    return { x: Math.round(x), y: Math.round(y) };
}

const heroProf = () => win.Engine?.hero?.d?.prof ?? win.hero?.prof ?? null;

function shouldAlert() {
    if (!PROFS.has(heroProf())) return false;
    const spot = SPOTS.get(getMapName('').trim().toLowerCase());
    if (!spot) return false;
    const tile = heroTile();
    if (!tile) return false;
    const distance = Math.max(Math.abs(tile.x - spot.x), Math.abs(tile.y - spot.y));
    return distance > MAX_DISTANCE && distance < ALERT_RANGE;
}

export default {
    // Stare id (było „Sala Tronowa”) — klucz zapisu włączenia hub_<id>, zmiana wyłączyłaby dodatek.
    id: 'throne-room',
    name: 'Pozycja na tytanie',
    description: 'Woj/pal: na mapie tytana ekran świeci na czerwono, gdy stoisz dalej niż kratkę od respu (bliżej niż 15 kratek).',
    dev: true,

    run() {
        injectStyle(CSS);
        const overlay = document.createElement('div');
        overlay.id = 'mrgTitanSpotAlert';
        document.body.appendChild(overlay);

        let shown = false;
        setInterval(() => {
            const alert = shouldAlert();
            if (alert === shown) return;
            shown = alert;
            overlay.style.display = shown ? 'block' : 'none';
        }, CHECK_INTERVAL);
    },
};
