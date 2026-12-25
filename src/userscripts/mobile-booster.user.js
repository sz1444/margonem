// ==UserScript==
// @name         Margonem – Mobile Booster
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Na telefon: kompaktowy interfejs z aplikacji mobilnej, optymalizacje z Game Pad Mobile i postać zawsze na środku ekranu.
// @updateURL    https://margonem.vercel.app/mobile-booster.user.js
// @downloadURL  https://margonem.vercel.app/mobile-booster.user.js
// @author       Groli
// @match        *://nubes.margonem.pl/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const ENGINE_POLL_MS = 500;
    const CAMERA_CHECK_MS = 5000;

    // --- kompaktowy interfejs: gra włącza go tylko w aplikacji mobilnej ---
    // Gra rozpoznaje aplikację po „MargonemMobile” w userAgent (isMobileApp) i sprawdza to już przy starcie,
    // dlatego skrypt działa od document-start.

    function pretendMobileApp() {
        const descriptor = Reflect.getOwnPropertyDescriptor(Navigator.prototype, 'userAgent');
        const originalGetter = descriptor.get;
        descriptor.get = function () {
            return `${originalGetter.call(this)} MargonemMobile`;
        };
        Reflect.defineProperty(Navigator.prototype, 'userAgent', descriptor);
    }

    // --- optymalizacje z Game Pad Mobile ---

    function disableCanvasSmoothing() {
        const ctx = document.getElementById('GAME_CANVAS')?.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.webkitImageSmoothingEnabled = false;
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'rgba(0,0,0,0)';
    }

    // --- kamera zawsze na środku postaci ---
    // Gra zatrzymuje kamerę przy krawędzi mapy, a mapę węższą od ekranu ustawia na środku —
    // w obu przypadkach postać dochodzi do brzegu ekranu. Po jej obliczeniach ustawiamy kadr
    // tak, by środek ekranu był na postaci; poza mapą widać jej kolor tła.

    function tileSizes() {
        const tile = window.CFG?.tileSize ?? 32;
        return { tile, halfTile: window.CFG?.halfTileSize ?? tile / 2 };
    }

    function centerCameraOnHero(map) {
        const clip = map.getClip();
        if (!clip || !map.focusNow) return;

        const view = window.Engine.getCanvasViewSize();
        const width = view.width || window.innerWidth;
        const height = view.height || window.innerHeight;
        const zoom = window.Engine.zoomManager?.getActualZoom?.() ?? 1;
        const { tile, halfTile } = tileSizes();

        clip[0] = map.focusNow[0] * tile + halfTile - width / zoom / 2;
        clip[1] = map.focusNow[1] * tile + halfTile - height / zoom / 2;
        clip[2] = width;
        clip[3] = height;
        map.offset = [Math.round(clip[0]), Math.round(clip[1])];

        map.minX = map.offset[0] / tile;
        map.minY = map.offset[1] / tile;
        map.maxX = map.minX + width / tile;
        map.maxY = map.minY + height / tile;

        const bounds = map.getMinLeftMaxLeftAndMinTopMaxTop?.();
        if (bounds) {
            bounds.minLeft = clip[0] - map.offset[0];
            bounds.maxLeft = bounds.minLeft + width;
            bounds.minTop = clip[1] - map.offset[1];
            bounds.maxTop = bounds.minTop + height;
        }
    }

    /** Rysowanie tła mapy z wycinkiem przyciętym do obrazka (kadr wychodzi poza mapę). */
    function drawMapClipped(map, originalDraw) {
        return function (ctx, width, height, partX, partY, clip, canvas) {
            const image = map.getImage?.();
            if (!image) return originalDraw.apply(this, arguments);
            const shift = window.Engine.mapShift.getShift();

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
        const map = window.Engine?.map;
        const original = map?.updateCanvasSizeMinMaxWHClipOffset;
        if (typeof original !== 'function' || typeof map.getClip !== 'function') return;
        if (original.__mobileBooster) return;

        const withCentering = function () {
            const result = original.apply(this, arguments);
            try { centerCameraOnHero(map); } catch {}
            return result;
        };
        withCentering.__mobileBooster = true;
        map.updateCanvasSizeMinMaxWHClipOffset = withCentering;
        map.drawImage = drawMapClipped(map, map.drawImage);
    }

    function whenEngineReady(callback) {
        const timer = setInterval(() => {
            if (!window.Engine?.allInit || !window.Engine.map?.getClip) return;
            clearInterval(timer);
            callback();
        }, ENGINE_POLL_MS);
    }

    pretendMobileApp();

    whenEngineReady(() => {
        disableCanvasSmoothing();
        window.addEventListener('resize', () => setTimeout(disableCanvasSmoothing, 50));
        installCenteredCamera();
        setInterval(installCenteredCamera, CAMERA_CHECK_MS);
    });
})();
