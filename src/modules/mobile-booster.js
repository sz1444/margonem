import { win } from '../core/env.js';
import { injectStyle, waitFor } from '../core/dom.js';

const MOBILE_FPS = 30;
const CAMERA_CHECK_MS = 5000;
const COMPACT_RETRY_MS = 2000;
const COMPACT_MAX_RETRIES = 30;

// Efekty wyłączane tylko w pamięci (ustawienia konta zostają bez zmian).
const HEAVY_EFFECTS = ['isWeatherAndEventEffectsOn', 'isCycleDayAndNightOn', 'isBattleEffectsOn'];

const CSS = `
    html, body { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
    *, *::before, *::after { transition: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
`;

function isMobileDevice() {
    if (win.Engine?.mobile === true) return true;
    if (typeof win.mobileCheck === 'function' && win.mobileCheck()) return true;
    return win.matchMedia?.('(pointer: coarse)').matches ?? false;
}

// --- widok kompaktowy (light interface gry) ---

function enableCompactView() {
    const ui = win.Engine?.interface;
    if (typeof ui?.toggleInterfaceLightMode !== 'function') return false;
    if (ui.getInterfaceLightMode()) return true;
    if (win.Engine.battle?.isBattleShow?.()) return false;
    ui.toggleInterfaceLightMode();
    return ui.getInterfaceLightMode();
}

function keepTryingCompactView() {
    let tries = 0;
    const timer = setInterval(() => {
        if (enableCompactView() || ++tries > COMPACT_MAX_RETRIES) clearInterval(timer);
    }, COMPACT_RETRY_MS);
}

// --- optymalizacje ---

function disableHeavyEffects() {
    const options = win.Engine.settingsOptions;
    HEAVY_EFFECTS.forEach(name => {
        if (typeof options?.[name] === 'function') options[name] = () => false;
    });
}

function limitFps() {
    win.Engine.setFramePerSecond?.(MOBILE_FPS);
}

function disableJqueryAnimations() {
    if (win.$?.fx) win.$.fx.off = true;
}

// --- kamera zawsze na środku postaci ---
// Gra przy krawędzi mapy zatrzymuje kamerę (postać dochodzi do brzegu ekranu).
// Po jej obliczeniach przesuwamy kadr tak, by środek był na postaci; poza mapą widać jej kolor tła.

function tileSizes() {
    const tile = win.CFG?.tileSize ?? 32;
    return { tile, halfTile: win.CFG?.halfTileSize ?? tile / 2 };
}

/** Oś: 0 = x, 1 = y. Zmienia tylko osie, na których mapa jest większa od ekranu. */
function centerAxis(map, clip, axis, viewSize, zoom) {
    const { tile, halfTile } = tileSizes();
    const mapPixels = (axis === 0 ? map.size.x : map.size.y) * tile * zoom;
    if (mapPixels <= viewSize) return;

    const halfView = Math.min(mapPixels / 2, viewSize / zoom / 2);
    clip[axis] = map.focusNow[axis] * tile + halfTile - halfView;
    map.offset[axis] = Math.round(clip[axis] - (viewSize / 2 - clip[axis + 2] / 2));
}

function centerCameraOnHero(map) {
    const clip = map.getClip();
    if (!clip || !map.focusNow || !map.size?.x) return;

    const view = win.Engine.getCanvasViewSize();
    const width = view.width || win.innerWidth;
    const height = view.height || win.innerHeight;
    const zoom = win.Engine.zoomManager?.getActualZoom?.() ?? 1;
    const { tile } = tileSizes();

    centerAxis(map, clip, 0, width, zoom);
    centerAxis(map, clip, 1, height, zoom);

    map.minX = map.offset[0] / tile;
    map.minY = map.offset[1] / tile;
    map.maxX = map.minX + width / tile;
    map.maxY = map.minY + height / tile;

    const bounds = map.getMinLeftMaxLeftAndMinTopMaxTop?.();
    if (bounds) {
        bounds.minLeft = clip[0] - map.offset[0];
        bounds.maxLeft = clip[0] + clip[2] - map.offset[0];
        bounds.minTop = clip[1] - map.offset[1];
        bounds.maxTop = clip[1] + clip[3] - map.offset[1];
    }
}

/** Rysowanie tła mapy z wycinkiem przyciętym do obrazka (kadr może wyjść poza mapę). */
function drawMapClipped(map) {
    return (ctx, width, height, partX, partY, clip, canvas) => {
        const image = map.getImage();
        if (!image) return;
        const shift = win.Engine.mapShift.getShift();

        let sx = Math.round(clip[0] + partX) + shift[0];
        let sy = Math.round(clip[1] + partY) + shift[1];
        let dx = Math.round(canvas.width / 2 - clip[2] / 2 + partX);
        let dy = Math.round(canvas.height / 2 - clip[3] / 2 + partY);
        let sw = width;
        let sh = height;

        if (sx < 0) { dx -= sx; sw += sx; sx = 0; }
        if (sy < 0) { dy -= sy; sh += sy; sy = 0; }
        sw = Math.min(sw, image.width - sx);
        sh = Math.min(sh, image.height - sy);
        if (sw <= 0 || sh <= 0) return;

        ctx.drawImage(image, sx, sy, sw, sh, dx, dy, sw, sh);
    };
}

function installCenteredCamera() {
    const map = win.Engine?.map;
    const original = map?.updateCanvasSizeMinMaxWHClipOffset;
    if (typeof original !== 'function' || typeof map.getClip !== 'function' || typeof map.getImage !== 'function') return;
    if (original.__mobileBooster) return;

    const withCentering = function () {
        const result = original.apply(this, arguments);
        try { centerCameraOnHero(map); } catch {}
        return result;
    };
    withCentering.__mobileBooster = true;
    map.updateCanvasSizeMinMaxWHClipOffset = withCentering;
    map.drawImage = drawMapClipped(map);
}

export default {
    id: 'mobile-booster',
    name: 'Mobile Booster',
    description: 'Na telefonie/tablecie: włącza widok kompaktowy, odciąża grę (30 FPS, bez pogody, cyklu dnia i nocy, efektów walki i animacji interfejsu) i trzyma postać zawsze na środku ekranu.',
    dev: true,

    async run() {
        if (!isMobileDevice()) return;
        injectStyle(CSS, 'mobile-booster-styles');

        await waitFor(() => win.Engine?.allInit && win.Engine.map?.getClip, { interval: 300 });
        disableHeavyEffects();
        limitFps();
        disableJqueryAnimations();
        keepTryingCompactView();
        installCenteredCamera();
        setInterval(installCenteredCamera, CAMERA_CHECK_MS);
    },
};
