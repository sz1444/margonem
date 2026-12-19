// ==UserScript==
// @name         Margonem – Kreator tras
// @namespace    http://tampermonkey.net/
// @version      1.1
// @description  Namaluj trasę na mapie, skopiuj kod i wyślij go Groliemu — trafi do dodatku Routing.
// @updateURL    https://margonem.vercel.app/route-creator.user.js
// @downloadURL  https://margonem.vercel.app/route-creator.user.js
// @author       Groli
// @match        *://nubes.margonem.pl/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    if (window.self !== window.top) return;

    // Ten sam układ co w src/modules/routing: kwadrat 230x230, mapa wyśrodkowana z zachowaniem proporcji.
    const BASE = 230;
    const COLORS = ['#ff0000', '#00ff2a', '#00b7ff', '#ffe600', '#ff00d4', '#ffffff'];
    const KEY_DRAFT = 'routeCreator_draft_';
    const KEY_BUTTON = 'routeCreator_button';
    // Punkty bliżej linii niż tyle (w skali 230) są zbędne — krótszy kod, ten sam kształt.
    const SIMPLIFY = 0.4;

    const CSS = `
        #rc-open { position: fixed; z-index: 2147483646; left: 10px; top: 45%; display: block !important; visibility: visible !important; opacity: 1 !important; padding: 6px 10px; width: max-content; white-space: nowrap; touch-action: none; }
        #rc-panel { position: fixed; z-index: 2147483647; inset: 0; margin: auto; width: fit-content; height: fit-content; padding: 8px; background: #16181b; border: 1px solid #4a4d52; color: #e6e6e6; }
        #rc-open, #rc-panel, #rc-panel button { font: 12px Arial, sans-serif; user-select: none; -webkit-user-select: none; }
        #rc-panel[hidden] { display: none; }
        #rc-open, #rc-panel button { background: #2a2d31; border: 1px solid #55585e; color: #e6e6e6; cursor: pointer; }
        #rc-panel button { padding: 6px 9px; }
        #rc-panel button:disabled { opacity: .4; cursor: default; }
        #rc-panel .rc-row { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
        #rc-panel .rc-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: bold; }
        #rc-panel canvas { display: block; margin: 6px 0; background: #000; cursor: crosshair; touch-action: none; }
        #rc-panel button.rc-color { width: 24px; height: 24px; padding: 0; border: 2px solid #16181b; }
        #rc-panel button.rc-color.rc-on { outline: 2px solid #e6e6e6; }
        #rc-panel button.rc-copy { margin-left: auto; background: #2f6b3a; }
        #rc-panel .rc-status { margin-top: 6px; min-height: 15px; color: #b5b8bd; }
        #rc-panel textarea { position: absolute; left: 8px; bottom: 64px; box-sizing: border-box; width: calc(100% - 16px); height: 90px; margin: 0; background: #000; color: #e6e6e6; }
        #rc-panel textarea[hidden] { display: none; }
    `;

    const HINT = 'Maluj po mapie albo klikaj punkt po punkcie. Kropka = koniec trasy.';

    const read = key => {
        try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
    };
    const write = (key, value) => {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* tryb prywatny */ }
    };

    let panel, canvas, ctx, title, status, output, undoBtn, newBtn, clearBtn, copyBtn;
    let colorBtns = [];
    let size = BASE;
    let color = COLORS[0];
    let mapId = null;
    let shown = {};
    // Każda trasa to { color, strokes: [[{x, y}]] }; kolejne pociągnięcia łączą się w jedną linię.
    let routes = [];
    // Po „Nowa trasa” następne pociągnięcie zaczyna osobną linię.
    let startNew = true;
    let pointerId = null;
    let frame = 0;
    let timer = 0;

    const pointsOf = route => route.strokes.flat();

    function simplify(points) {
        if (points.length < 3) return points;
        const keep = new Set([0, points.length - 1]);
        const stack = [[0, points.length - 1]];
        while (stack.length) {
            const [from, to] = stack.pop();
            const a = points[from];
            const dx = points[to].x - a.x;
            const dy = points[to].y - a.y;
            const len2 = dx * dx + dy * dy;
            let max = SIMPLIFY;
            let index = -1;
            for (let i = from + 1; i < to; i++) {
                const p = points[i];
                const t = len2 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
                const dist = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
                if (dist > max) { max = dist; index = i; }
            }
            if (index > 0) {
                keep.add(index);
                stack.push([from, index], [index, to]);
            }
        }
        return points.filter((_, i) => keep.has(i));
    }

    /** Położenie mapy w kwadracie 230x230 (krótszy bok jest wyśrodkowany). */
    function mapRect() {
        const { x: w, y: h } = shown;
        const scale = BASE / Math.max(w, h);
        return { x: (BASE - w * scale) / 2, y: (BASE - h * scale) / 2, w: w * scale, h: h * scale };
    }

    function draw() {
        frame = 0;
        ctx.setTransform(canvas.width / BASE, 0, 0, canvas.height / BASE, 0, 0);
        ctx.clearRect(0, 0, BASE, BASE);
        const image = shown.image;
        if (image && image.width && image.complete !== false) {
            const r = mapRect();
            try { ctx.drawImage(image, r.x, r.y, r.w, r.h); } catch (e) { /* obraz mapy jeszcze się wczytuje */ }
        }

        const px = BASE / size;
        ctx.lineCap = ctx.lineJoin = 'round';
        for (const route of routes) {
            const points = pointsOf(route);
            if (!points.length) continue;
            ctx.beginPath();
            points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
            ctx.lineWidth = 5 * px;
            ctx.strokeStyle = '#000';
            ctx.stroke();
            ctx.lineWidth = 3 * px;
            ctx.strokeStyle = route.color;
            ctx.stroke();
            const end = points[points.length - 1];
            for (const [radius, fill] of [[7, '#000'], [5, route.color]]) {
                ctx.beginPath();
                ctx.arc(end.x, end.y, radius * px, 0, Math.PI * 2);
                ctx.fillStyle = fill;
                ctx.fill();
            }
        }
    }

    const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };

    function refresh() {
        const empty = !routes.length;
        undoBtn.disabled = clearBtn.disabled = empty;
        newBtn.disabled = empty || startNew;
        copyBtn.disabled = !routes.some(r => pointsOf(r).length > 1);
        colorBtns.forEach((btn, i) => btn.classList.toggle('rc-on', COLORS[i] === color));
        output.hidden = true;
        redraw();
    }

    function changed(text = HINT) {
        write(KEY_DRAFT + mapId, routes);
        status.textContent = text;
        refresh();
    }

    /** Pilnuje zmiany mapy i doczytania jej obrazu; działa tylko przy otwartym kreatorze. */
    function syncMap() {
        const map = window.Engine?.map;
        const id = map?.d?.id;
        if (!id || !map.size?.x || !map.size?.y) return;
        const image = map.getImage?.() || null;
        const next = { image, ready: image?.complete, width: image?.width, x: map.size.x, y: map.size.y };
        const same = Object.keys(next).every(k => next[k] === shown[k]);
        shown = next;
        if (id !== mapId) {
            mapId = id;
            pointerId = null;
            routes = read(KEY_DRAFT + id) || [];
            startNew = !routes.length;
            if (routes.length) color = routes[routes.length - 1].color;
            title.textContent = `${map.d.name} (${id})`;
            status.textContent = HINT;
            refresh();
        } else if (!same) {
            redraw();
        }
    }

    function eventPoint(e) {
        const box = canvas.getBoundingClientRect();
        const r = mapRect();
        const at = (pos, start, length, min, span) => {
            const value = (pos - start) / length * BASE;
            return Math.round(Math.min(min + span, Math.max(min, value)) * 10) / 10;
        };
        return { x: at(e.clientX, box.left, box.width, r.x, r.w), y: at(e.clientY, box.top, box.height, r.y, r.h) };
    }

    function onDown(e) {
        if (e.button !== 0 || pointerId !== null) return;
        syncMap();
        if (mapId === null) return;
        e.preventDefault();
        pointerId = e.pointerId;
        canvas.setPointerCapture(pointerId);
        if (startNew) {
            routes.push({ color, strokes: [] });
            startNew = false;
        }
        routes[routes.length - 1].strokes.push([eventPoint(e)]);
        redraw();
    }

    function onMove(e) {
        if (e.pointerId !== pointerId) return;
        const stroke = routes[routes.length - 1].strokes.at(-1);
        const events = e.getCoalescedEvents?.() || [];
        for (const ev of events.length ? events : [e]) {
            const p = eventPoint(ev);
            const last = stroke[stroke.length - 1];
            if (Math.hypot(p.x - last.x, p.y - last.y) >= 0.5) stroke.push(p);
        }
        redraw();
    }

    function onUp(e) {
        if (e.pointerId !== pointerId) return;
        pointerId = null;
        const strokes = routes[routes.length - 1].strokes;
        strokes.push(simplify(strokes.pop()));
        changed();
    }

    function undo() {
        const route = routes[routes.length - 1];
        route.strokes.pop();
        if (!route.strokes.length) routes.pop();
        startNew = !routes.length;
        if (routes.length) color = routes[routes.length - 1].color;
        changed();
    }

    function pickColor(value) {
        color = value;
        if (routes.length && !startNew) routes[routes.length - 1].color = value;
        changed();
    }

    function clearAll() {
        if (!confirm('Usunąć całą narysowaną trasę z tej mapy?')) return;
        routes = [];
        startNew = true;
        changed();
    }

    /** Wpis do src/modules/routing/routes.json: { "idMapy": [{ map, color, points }] }. */
    function buildCode() {
        const name = window.Engine.map.d.name;
        const list = routes
            .map(r => ({ map: name, color: r.color, points: simplify(pointsOf(r)) }))
            .filter(r => r.points.length > 1);
        return JSON.stringify({ [mapId]: list });
    }

    async function copy() {
        syncMap();
        if (!routes.some(r => pointsOf(r).length > 1)) return;
        const code = buildCode();
        output.value = code;
        output.hidden = true;
        let ok = false;
        try {
            await navigator.clipboard.writeText(code);
            ok = true;
        } catch (e) {
            output.hidden = false; // ukrytego pola nie da się zaznaczyć
            output.focus();
            output.select();
            try { ok = document.execCommand('copy'); } catch (err) { /* zostaje ręczne kopiowanie */ }
        }
        output.hidden = ok;
        status.textContent = ok
            ? `Skopiowano kod (${code.length} znaków). Wklej go w wiadomości do Groliego.`
            : 'Nie udało się skopiować. Zaznacz kod nad przyciskami i skopiuj go ręcznie.';
    }

    function resize() {
        size = Math.max(BASE, Math.min(800, window.innerWidth - 30, window.innerHeight - 130));
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = canvas.height = Math.round(size * ratio);
        canvas.style.width = canvas.style.height = size + 'px';
        panel.style.maxWidth = size + 18 + 'px';
        redraw();
    }

    function button(text, onClick, className = '') {
        const el = document.createElement('button');
        el.type = 'button';
        el.textContent = text;
        el.className = className;
        el.addEventListener('click', () => {
            el.blur(); // spacja i Enter mają dalej trafiać do gry
            onClick();
        });
        return el;
    }

    function row(...children) {
        const el = document.createElement('div');
        el.className = 'rc-row';
        el.append(...children);
        return el;
    }

    function buildPanel() {
        panel = document.createElement('div');
        panel.id = 'rc-panel';
        panel.hidden = true;

        title = document.createElement('div');
        title.className = 'rc-title';
        title.textContent = 'Czekam na mapę (tylko nowy interfejs)…';
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d');
        status = document.createElement('div');
        status.className = 'rc-status';
        output = document.createElement('textarea');
        output.readOnly = true;
        output.hidden = true;

        colorBtns = COLORS.map(value => {
            const el = button('', () => pickColor(value), 'rc-color');
            el.style.background = value;
            el.title = 'Kolor trasy';
            return el;
        });
        undoBtn = button('Cofnij', undo);
        newBtn = button('Nowa trasa', () => {
            startNew = true;
            status.textContent = 'Następna linia będzie osobną trasą. Możesz zmienić jej kolor.';
            refresh();
        });
        clearBtn = button('Wyczyść', clearAll);
        copyBtn = button('Kopiuj kod', copy, 'rc-copy');

        panel.append(
            row(title, button('Zamknij', toggle)),
            canvas,
            row(...colorBtns, undoBtn, newBtn, clearBtn, copyBtn),
            status,
            output,
        );

        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', onUp);
        canvas.addEventListener('pointercancel', onUp);
        // Kliknięcia w kreator nie mogą ruszać postacią pod spodem.
        for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
            panel.addEventListener(type, e => e.stopPropagation(), { passive: true });
        }
        window.addEventListener('resize', () => { if (!panel.hidden) resize(); });
        document.body.appendChild(panel);
    }

    function toggle() {
        panel.hidden = !panel.hidden;
        clearInterval(timer);
        if (panel.hidden) return;
        resize();
        refresh();
        syncMap();
        timer = setInterval(syncMap, 500);
    }

    /** Przycisk „Kreator tras”: klik otwiera, przeciągnięcie przesuwa. */
    function buildOpenButton() {
        const el = document.createElement('button');
        el.id = 'rc-open';
        el.type = 'button';
        el.textContent = 'Kreator tras';
        document.body.appendChild(el);

        const place = (x, y) => {
            el.style.left = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, x)) + 'px';
            el.style.top = Math.max(0, Math.min(window.innerHeight - el.offsetHeight, y)) + 'px';
        };
        // Zapisane miejsce przycinamy do aktualnego okna, żeby przycisk nie został poza ekranem.
        let saved = read(KEY_BUTTON);
        const restore = () => {
            if (saved) place(saved.x, saved.y);
            else place(10, window.innerHeight * 0.45);
        };
        restore();
        window.addEventListener('resize', restore);

        for (const type of ['mousedown', 'mouseup', 'touchstart', 'touchend']) {
            el.addEventListener(type, e => e.stopPropagation(), { passive: true });
        }

        let start = null;
        let moved = false;
        el.addEventListener('pointerdown', e => {
            e.stopPropagation();
            if (e.button !== 0) return;
            start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop };
            moved = false;
            el.setPointerCapture(e.pointerId);
        });
        el.addEventListener('pointermove', e => {
            if (!start) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            if (!moved && Math.hypot(dx, dy) < 5) return;
            moved = true;
            place(start.left + dx, start.top + dy);
        });
        const stop = () => {
            if (start && moved) {
                saved = { x: el.offsetLeft, y: el.offsetTop };
                write(KEY_BUTTON, saved);
            }
            start = null;
        };
        el.addEventListener('pointerup', stop);
        el.addEventListener('pointercancel', stop);
        el.addEventListener('click', e => {
            e.stopPropagation();
            el.blur();
            if (!moved) toggle();
            moved = false;
        });
        return { el, restore };
    }

    function init() {
        const style = document.createElement('style');
        style.textContent = CSS;
        document.head.appendChild(style);
        buildPanel();
        const { el, restore } = buildOpenButton();
        // Gdyby gra albo inny dodatek wyczyściły stronę, wszystko wraca na miejsce.
        setInterval(() => {
            if (!style.isConnected) document.head.appendChild(style);
            if (!panel.isConnected) document.body.appendChild(panel);
            if (!el.isConnected) {
                document.body.appendChild(el);
                restore();
            }
        }, 2000);
    }

    // Przycisk jest od razu i zawsze; na mapę czeka dopiero otwarty kreator (syncMap).
    init();
})();
