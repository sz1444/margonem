// ==UserScript==
// @name         Margonem – Glass UI
// @namespace    http://tampermonkey.net/
// @version      7.2
// @description  Czysty motyw w stylu iOS: szkło, cienkie krawędzie, zaokrąglenia; układ gry bez zmian. Alt+K włącza/wyłącza. Zakładki na belkach przypinają je albo chowają; ikona suwaków w HUD-zie otwiera ustawienia.
// @updateURL    https://margonem.vercel.app/modern-clean.user.js
// @downloadURL  https://margonem.vercel.app/modern-clean.user.js
// @author       Groli
// @match        *://nubes.margonem.pl/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const KEY_ENABLED = 'mcl_enabled';
    const root = document.documentElement;

    const read = (key, fallback) => {
        try {
            const value = localStorage.getItem(key);
            return value === null ? fallback : value;
        } catch (e) {
            return fallback;
        }
    };
    const write = (key, value) => {
        try { localStorage.setItem(key, value); } catch (e) { /* tryb prywatny */ }
    };

    // Atrybut na <html>, bo klasy <body> nadpisuje gra. Zmieniamy tylko wygląd: grubości obramowań
    // i pozycje zostają z gry, bo od nich silnik liczy układ okien.
    const P = 'html[data-mcl="1"] body.ni';
    // Zwykłe okna mają ramkę na sobie, przezroczyste (Grupa, Kto tu jest, łupy) na dziecku .border-image.
    const W = '.border-window:not(.transparent):not(.dialogue-window)';
    const T = '.border-window.transparent:not(.dialogue-window)';
    const L = `${P} .layer.interface-layer`;

    // Miejsca, w których gra pisze ciemnym tekstem, bo zakłada jasny pergamin.
    const DARK_TEXT = [
        '.skills-window .left-column .list-label-wrapper .list-label .label',
        '.skills-window .right-column .scroll-wrapper .scroll-pane .empty',
        '.left-grouped-list-and-right-description-window .main-header .left-column-list-label',
        '.addons-panel .left-column .main-header .addon-list-label',
        '.divide-panel .left-column .left-column-header',
        '.barter-window .crafting-cost-panel .cost-header-label',
        '.trade-window .content .decision .dec-item',
        '.auction-window .left-column-auction .all-categories-auction .action-menu-item',
        '.mails-window .mail-column .footer',
        '.ability-points .ability-header span',
        '.help-profs-and-items .profs-content .help-one-prof .link',
        '.help-premium .right-column a',
        '.loot-window',
        '.clan',
        '.card-button-test',
        '.cards-header-wrapper .cards-header .card:not(.active)',
        '.matchmaking-ranking .ranking-tabs .cards-header .card:not(.active)',
    ].map((s) => `${P} ${s}`).join(',\n');

    const svg = (body, box = 24) => `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${box} ${box}'>${body}</svg>")`;
    const CLOSE_ICON = svg("<path d='M3 3l6 6M9 3l-6 6' stroke='white' stroke-opacity='.85' stroke-width='1.6' stroke-linecap='round'/>", 12);
    const CHEVRON_UP = svg("<path d='M3 8l4-4 4 4' fill='none' stroke='white' stroke-opacity='.8' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/>", 14);
    const CHEVRON_DOWN = svg("<path d='M3 5l4 4 4-4' fill='none' stroke='white' stroke-opacity='.8' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/>", 14);
    // Chowane belki: atrybuty na <html> (data-mcl-top / data-mcl-bottom = "auto"), osobno dla górnej i dolnej.
    const TA = 'html[data-mcl="1"][data-mcl-top="auto"] body.ni';
    const BA = 'html[data-mcl="1"][data-mcl-bottom="auto"] body.ni';
    const SLIDERS_ICON = svg("<path d='M2 4.5h10M2 9.5h10' stroke='white' stroke-opacity='.8' stroke-width='1.4' stroke-linecap='round'/><circle cx='5' cy='4.5' r='1.9' fill='%2316171b' stroke='white' stroke-opacity='.8' stroke-width='1.4'/><circle cx='9' cy='9.5' r='1.9' fill='%2316171b' stroke='white' stroke-opacity='.8' stroke-width='1.4'/>", 14);
    const SEARCH_ICON = svg("<circle cx='10.5' cy='10.5' r='6' fill='none' stroke='white' stroke-opacity='.55' stroke-width='2'/><path d='M15 15l5 5' stroke='white' stroke-opacity='.55' stroke-width='2' stroke-linecap='round'/>");
    // Ziarno materiału: szkło w iOS nie jest idealnie gładkie, delikatny szum odróżnia je od płaskiego koloru.
    const NOISE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .03 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>") 0 0 / 160px 160px`;

    const CSS = `
html[data-mcl="1"] {
    /* Rama interfejsu (kolumny i belki) to jeden pełny, chłodny grafit; szkło tylko na elementach nad mapą. */
    --g-chrome: #16171b;
    --g-chrome-2: #1d1e23;
    /* Szkło jak w iOS: ciemne, mocno rozmyte; mapa prześwituje tylko lekko jako ciemna, rozmyta plama. */
    --g-glass: rgba(12, 13, 17, .72);
    --g-glass-strong: rgba(12, 13, 17, .84);
    --g-blur: blur(32px) saturate(140%) brightness(.55);
    /* Kontrast: wypełnienia, wgłębienia i krawędzie na tyle mocne, żeby sekcje i pola były od siebie wyraźnie oddzielone. */
    --g-fill: rgba(255, 255, 255, .07);
    --g-fill-2: rgba(255, 255, 255, .11);
    --g-fill-3: rgba(255, 255, 255, .17);
    --g-well: rgba(0, 0, 0, .34);
    --g-edge: rgba(255, 255, 255, .15);
    --g-edge-strong: rgba(255, 255, 255, .24);
    --g-hairline: rgba(255, 255, 255, .10);
    --g-text: #f2f2f5;
    --g-muted: #b4b5bc;
    --g-faint: #7c7d85;
    /* Akcent: przygaszony, ciemny stalowy niebieski, żeby nie odstawał od grafitu ramy. */
    --g-accent: #46597a;
    --g-accent-soft: color-mix(in srgb, var(--g-accent) 22%, transparent);
    --g-accent-line: color-mix(in srgb, var(--g-accent) 60%, transparent);
    /* Czcionka gry: szersza systemowa zawijała napisy, bo gra liczy szerokości okien pod Arimo. */
    --g-font: Arimo, Calibri, Segoe, "Segoe UI", Optima, Arial, sans-serif;
    /* Jedna skala zaokrągleń: 6 / 8 / 12 / 16 px, mnożona przez --g-rk (ustawienie „Zaokrąglenia” w panelu). */
    --g-rk: 1;
    --g-r-xs: calc(6px * var(--g-rk));
    --g-r-sm: calc(8px * var(--g-rk));
    --g-r: calc(12px * var(--g-rk));
    --g-r-lg: calc(16px * var(--g-rk));
    --g-shadow: 0 16px 40px rgba(0, 0, 0, .5), 0 4px 12px rgba(0, 0, 0, .4), 0 1px 3px rgba(0, 0, 0, .5);
    /* Ramka okien nad mapą: jasna krawędź w środku i ciemny pierścień na zewnątrz, widoczna na jasnej i ciemnej mapie. */
    --g-ring: 0 0 0 1px rgba(0, 0, 0, .6);
    /* Głębia: światło pada z góry. Wypukłe elementy mają jaśniejszą górę i cień pod spodem, wklęsłe cień w środku. */
    --g-raise: linear-gradient(180deg, rgba(255, 255, 255, .09), rgba(255, 255, 255, .015) 55%, rgba(0, 0, 0, .12));
    --g-bevel: inset 0 1px 0 rgba(255, 255, 255, .10), inset 0 -1px 0 rgba(0, 0, 0, .35);
    --g-drop: 0 1px 2px rgba(0, 0, 0, .45), 0 3px 8px rgba(0, 0, 0, .22);
    --g-sunk: inset 0 1px 3px rgba(0, 0, 0, .6), inset 0 0 0 1px rgba(255, 255, 255, .08);
    --g-sheen: linear-gradient(180deg, rgba(255, 255, 255, .035), rgba(255, 255, 255, .008) 90px, rgba(255, 255, 255, 0) 180px);
    /* Cienkie szkło (małe pływające panele): mapa prześwituje, rozmyta i nasycona; odblask u góry i jasny brzeg. */
    --g-glass-thin: rgba(30, 32, 39, .8);
    --g-blur-thin: blur(28px) saturate(170%) brightness(.9);
    --g-glare: linear-gradient(180deg, rgba(255, 255, 255, .07), rgba(255, 255, 255, .015) 38%, rgba(255, 255, 255, 0) 60%);
    --g-glass-edge: inset 0 1px 0 rgba(255, 255, 255, .22), inset 0 0 0 1px rgba(255, 255, 255, .13);
    /* Karta w kolumnie: szkło i ramka jak w oknach (jasna krawędź, ciemny pierścień, cień). */
    --g-card-bg: var(--g-glare), var(--g-glass-strong);
    --g-card-edge: inset 0 0 0 1px var(--g-edge-strong), var(--g-ring), var(--g-drop);
    --g-noise: ${NOISE};
    /* Odblask górnej krawędzi w kolorze akcentu. */
    --g-glint: linear-gradient(90deg, rgba(255, 255, 255, .08), color-mix(in srgb, var(--g-accent) 45%, rgba(255, 255, 255, .55)) 50%, rgba(255, 255, 255, .08));
}

/* ================= ruch (jak w iOS) ================= */
/* Okna i menu pojawiają się krótkim, sprężystym powiększeniem. Właściwość scale (nie transform), żeby nie ruszać
   pozycjonowania gry; tylko przy pojawieniu się elementu (także po zmianie display: none → block). */
@keyframes mcl-pop {
    from { opacity: 0; scale: .96; }
    to { opacity: 1; scale: 1; }
}
@media (prefers-reduced-motion: no-preference) {
    ${P} :is(${W}, ${T}, .popup-menu) { animation: mcl-pop .18s cubic-bezier(.2, .9, .3, 1.15); }
}

/* Zaznaczenie tekstu i kursor w polach w kolorze akcentu. */
${P} ::selection { background: var(--g-accent-soft); color: #fff; }
${P} :is(input, textarea) { caret-color: var(--g-accent); }

/* ================= kolumny i belki ================= */
/* Tło wokół okna gry (.window-mode-background-layer, wybierane w ustawieniach gry) zostaje z gry. */

${L} { border-image: none !important; border-color: transparent !important; box-shadow: none !important; }
${L} .main-column,
${L} .main-column .border,
${P} .right-column-background {
    border-image: none !important;
    border-color: transparent !important;
    background: var(--g-chrome) !important;
}
/* Kolumny i belki rzucają lekki cień na mapę, a krawędź od strony mapy łapie światło: rama leży nad mapą. */
${L} .main-column.left-column { box-shadow: inset -1px 0 0 rgba(255, 255, 255, .07), 8px 0 22px rgba(0, 0, 0, .35) !important; }
${L} .main-column.right-column { box-shadow: inset 1px 0 0 rgba(255, 255, 255, .07), -8px 0 22px rgba(0, 0, 0, .35) !important; }

/* Mapa jako okno osadzone w ramie: zaokrąglone rogi (wypełnione grafitem ramy), cienka jasna krawędź
   i lekka winieta w środku. Nakładka nad mapą nie łapie kliknięć. */
${P} .game-layer::after {
    content: "";
    position: absolute;
    inset: 0;
    z-index: 2147483000;
    border-radius: var(--g-r-lg);
    box-shadow: 0 0 0 24px var(--g-chrome), inset 0 0 0 1px rgba(255, 255, 255, .07), inset 0 0 0 2px rgba(0, 0, 0, .45), inset 0 0 36px rgba(0, 0, 0, .35);
    pointer-events: none;
}

/* Górna i dolna belka: ten sam grafit co kolumny, od mapy oddzielony jedną cienką linią. */
${L} .positioner.top .bg,
${L} .positioner.bottom .bg { background: var(--g-chrome) !important; }
${L} .positioner.top .bg { box-shadow: inset 0 -1px 0 rgba(255, 255, 255, .06), 0 8px 22px rgba(0, 0, 0, .35) !important; }
${L} .positioner.bottom .bg { box-shadow: inset 0 1px 0 rgba(255, 255, 255, .08), 0 -8px 22px rgba(0, 0, 0, .35) !important; }
/* Występ pod dodatkowym (drugim) rzędem widgetów. Grafika gry ma stałe pole 437×109 px, większe niż sam występ,
   więc ją chowamy i rysujemy występ od paska widgetów: tuż nad nim, do krawędzi ekranu, w dół do belki
   (pasek stoi 50 px nad dołem, belka ma 60 px), z zaokrąglonym rogiem i wklęsłym przejściem w belkę jak w grze.
   Tylko gdy w pasku jest jakiś widget; pozycje widgetów się nie zmieniają. */
${L} .positioner.bottom :is(.bg-additional-widget-left, .bg-additional-widget-right) { background: none !important; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional):has(.widget-button) { isolation: isolate; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional):has(.widget-button)::before,
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional):has(.widget-button)::after {
    content: "";
    position: absolute;
    z-index: -1;
    pointer-events: none;
}
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional):has(.widget-button)::before {
    top: -6px;
    bottom: -10px;
    background: var(--g-chrome);
    box-shadow: 0 -8px 22px rgba(0, 0, 0, .3);
}
${L} .main-buttons-container.bottom-left-additional:has(.widget-button)::before { left: -3px; right: -6px; border-top-right-radius: 14px; }
${L} .main-buttons-container.bottom-right-additional:has(.widget-button)::before { right: -3px; left: -6px; border-top-left-radius: 14px; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional):has(.widget-button)::after { bottom: -10px; width: 14px; height: 14px; }
${L} .main-buttons-container.bottom-left-additional:has(.widget-button)::after {
    left: calc(100% + 6px);
    background: radial-gradient(circle at 100% 0, transparent 13.5px, var(--g-chrome) 14px);
}
${L} .main-buttons-container.bottom-right-additional:has(.widget-button)::after {
    right: calc(100% + 6px);
    background: radial-gradient(circle at 0 0, transparent 13.5px, var(--g-chrome) 14px);
}
${L} .main-buttons-container .empty-slot-widget { background: var(--g-fill) !important; box-shadow: inset 0 0 0 1px var(--g-hairline) !important; border-radius: var(--g-r) !important; }

/* Małe przyciski „+” (złoto, smocze łzy i inne): okrągłe, neutralne, akcent po najechaniu. */
${P} .btn-min {
    background: var(--g-fill-2) !important;
    border: 0 !important;
    border-radius: var(--g-r-xs) !important;
    background-image: var(--g-raise) !important;
    box-shadow: inset 0 0 0 1px var(--g-hairline), var(--g-bevel), var(--g-drop) !important;
    color: var(--g-text) !important;
    text-shadow: none !important;
    font-family: var(--g-font);
    font-weight: 500;
}
${P} .btn-min:not(.disabled):hover { background: var(--g-accent) !important; color: #fff !important; }

/* ================= HUD w prawej kolumnie ================= */
/* Nad ekwipunkiem, w kafelkach:  [nick][świat] / [HP, doświadczenie] / ● [mapa][współrzędne] / [złoto][smocze łzy].
   Gra ma te elementy w prawej kolumnie także w układzie klasycznym (aktualizuje je), tylko ukryte; pokazujemy je
   i przesuwamy resztę kolumny o wysokość karty (120 px). Środkowy HUD gry
   chowamy (pojemnik zostaje dla dodatków). */
${P} .layer.interface-layer .positioner.top .hud-container { background: none !important; box-shadow: none !important; }
${P} .layer.interface-layer .positioner.top .hud-container > :is(.btn-min, .map_ball, .hero-data, .map-data, .world-name, .gold-tip, .credits-tip,
    .herogold, .herogold-difference, .herocredits, .herocredits-difference) { display: none !important; }

/* Karta HUD-u (tło pod wierszami): jak karta statystyk obok, wiersze w niej jako wgłębienia bez obwódek. */
${P} .classic-interface .right-column.main-column .character_wrapper::before {
    content: "";
    position: absolute;
    top: 0;
    left: 11px;
    width: 238px;
    height: 114px;
    border-radius: var(--g-r);
    background: var(--g-card-bg);
    box-shadow: var(--g-card-edge);
    pointer-events: none;
    z-index: 1;
}
/* Karty statystyk i torby: to samo szkło z ramką co karta HUD-u. */
${P} .main-column :is(.stats-wrapper, .inventory-grid-bg) {
    background: var(--g-card-bg) !important;
    border-color: transparent !important;
    border-radius: var(--g-r) !important;
    box-shadow: var(--g-card-edge) !important;
    outline: none !important;
}
${P} .main-column .inventory-grid-bg .interface-element-item-slot-grid-stretch {
    background:
        linear-gradient(90deg, transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px,
        linear-gradient(transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper :is(.hero-name-light-mode, .location-wrapper-light-mode,
    .world-wrapper-light-mode, .location-cords-light-mode, .progress-bars-light-mode, .stats-light-mode) {
    display: block;
    position: absolute;
    box-sizing: border-box;
    left: 17px;
    z-index: 2;
    background: none !important;
    box-shadow: none !important;
    outline: none !important;
}
/* Pola w karcie: bez osobnego koloru tła, tylko cienka ramka. */
${P} .classic-interface .right-column.main-column .character_wrapper :is(.location-wrapper-light-mode, .location-cords-light-mode,
    .stats-light-mode .stats-list li) {
    height: 20px;
    border-radius: var(--g-r-xs);
    background: transparent !important;
    box-shadow: inset 0 0 0 1px var(--g-edge) !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper :is(.location-wrapper-border, .world-wrapper-border, .stats-border) {
    background: none !important;
    box-shadow: none !important;
}
/* Rząd 1: nick (po lewej, poziom przygaszony) i świat jako zielona pigułka. */
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode { top: 6px; width: 150px; height: 20px; padding: 0 2px; color: #fff; font-size: 13px; font-weight: 700; line-height: 20px; overflow: hidden; }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name { display: flex; overflow: hidden; }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name-nick { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name-suffix { flex-shrink: 0; white-space: nowrap; color: var(--g-muted); font-weight: 500; }
${P} .classic-interface .right-column.main-column .character_wrapper .world-wrapper-light-mode { top: 8px; left: 191px; width: 52px; height: 16px; border-radius: 8px; background: transparent !important; box-shadow: inset 0 0 0 1px rgba(48, 209, 88, .45) !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .world-wrapper-light-mode .world-name { position: absolute; inset: 0; width: auto; color: #30d158; font-size: 10px; font-weight: 600; line-height: 16px; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Rząd 2: paski HP i doświadczenia. */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode { top: 32px; width: 226px; height: 30px; display: flex; flex-direction: column; justify-content: center; gap: 4px; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode { position: relative; top: 0; left: 0; width: 100%; height: 13px; margin: 0; border-radius: 7px; background: rgba(0, 0, 0, .3); overflow: hidden; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .inner { height: 100%; border: 0 !important; border-radius: 7px; }
/* HP i doświadczenie: ten sam pasek z połyskiem u góry, w ramce (ciemny pierścień i ciemna obwódka w kolorze paska). */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode { height: 12px; border-radius: 6px; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .inner { border-radius: 6px; box-shadow: inset 0 -1px 0 rgba(0, 0, 0, .3); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .value { font-size: 10px !important; line-height: 12px !important; text-shadow: 0 1px 2px rgba(0, 0, 0, .9), 0 0 3px rgba(0, 0, 0, .6) !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-hp-progress-bar { background: rgba(40, 4, 8, .7) !important; box-shadow: 0 0 0 1px rgba(0, 0, 0, .8), 0 0 0 2px #6b0f18, 0 0 8px rgba(150, 20, 30, .35); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-hp-progress-bar .inner {
    background:
        linear-gradient(180deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 50%, rgba(0, 0, 0, .2)),
        linear-gradient(90deg, #8a0f1d, #c8182c 45%, #e5293a 80%, #ff4a52) !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar { background: rgba(40, 26, 4, .7) !important; box-shadow: 0 0 0 1px rgba(0, 0, 0, .8), 0 0 0 2px #6b4508, 0 0 8px rgba(150, 100, 20, .3); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar .inner {
    background:
        linear-gradient(180deg, rgba(255, 255, 255, .28), rgba(255, 255, 255, .04) 50%, rgba(0, 0, 0, .2)),
        linear-gradient(90deg, #8a5a0c, #c8861a 45%, #e8a524 80%, #ffc24a) !important;
}
/* Wyczerpanie (gra dodaje klasę noexp): pasek doświadczenia szary. */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar.noexp { box-shadow: 0 0 0 1px rgba(0, 0, 0, .8), 0 0 0 2px #3a3b40; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar.noexp .inner {
    background:
        linear-gradient(180deg, rgba(255, 255, 255, .2), rgba(255, 255, 255, .03) 50%, rgba(0, 0, 0, .2)),
        linear-gradient(90deg, #55565b, #808187) !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .value { top: 0; color: #fff; font-weight: 700; font-variant-numeric: tabular-nums; }
/* Rząd 3: status PvP, mapa i współrzędne (gra rysuje je na kanwie 40×13). */
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode { top: 68px; width: 170px; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball { position: absolute; top: 6px; left: 7px; width: 8px; height: 8px; border-radius: 50%; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.green { background: #30d158; box-shadow: 0 0 6px rgba(48, 209, 88, .6); }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.yellow { background: #ffd60a; box-shadow: 0 0 6px rgba(255, 214, 10, .6); }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.orange { background: #ff9f0a; box-shadow: 0 0 6px rgba(255, 159, 10, .6); }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.red { background: #ff453a; box-shadow: 0 0 6px rgba(255, 69, 58, .6); }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .location-name { position: absolute; top: 0; left: 20px; right: 8px; width: auto; color: var(--g-text); font-size: 11px; line-height: 20px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-cords-light-mode { top: 68px; left: 191px; right: auto; width: 52px; padding: 3px 6px; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-cords-light-mode canvas { display: block; opacity: .75; }
/* Rząd 4: złoto i smocze łzy (z listy statystyk trybu lekkiego; reszta listy schowana). */
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode { top: 92px; width: 226px; height: 20px; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list li.gold-currency { flex: 0 0 96px; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode :is(.stats-button, .stats-list-line, .stats-list li:not(.gold-currency, .sl-currency)) { display: none !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list { position: static; display: flex; gap: 4px; width: 100%; margin: 0; padding: 0; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list li { flex: 1; margin: 0 !important; padding: 0 6px !important; display: flex; align-items: center; justify-content: center; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .cost-component .amount { color: #f5c542; font-size: 11px; font-weight: 700; font-variant-numeric: tabular-nums; }
/* Reszta kolumny niżej o wysokość karty. */
${P} .classic-interface .right-column.main-column .character_wrapper .equipment-wrapper { top: 136px; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-wrapper { top: 132px; }
${P} .classic-interface .right-column.main-column .character_wrapper .builds-interface { top: 140px; }
${P} .classic-interface .right-column.main-column .character_wrapper .pvp-btn { top: 242px; }
${P} .classic-interface .right-column.main-column .inventory_wrapper { top: 320px; }
${P} .classic-interface .right-column.main-column .inner-wrapper .bottom-wrapper { top: 526px; }

/* ================= panel ustawień ================= */
/* Przycisk ustawień: w karcie HUD-u obok nicku (zapasowo jako druga zakładka pod górną belką). */
.mcl-gear { display: none; }
${P} .mcl-gear {
    display: block;
    position: absolute;
    z-index: 3;
    cursor: pointer;
    background: ${SLIDERS_ICON} 50% 50% / 12px 12px no-repeat;
    opacity: .6;
    transition: opacity .15s, background-color .15s;
}
${P} .mcl-gear:hover,
${P} .mcl-gear.open { opacity: 1; background-color: var(--g-fill-2); }
${P} .character_wrapper > .mcl-gear { top: 8px; left: 171px; width: 16px; height: 16px; border-radius: var(--g-r-xs); }
${P} .layer.interface-layer .positioner.top > .mcl-gear {
    top: 100%;
    left: 50%;
    margin-left: 26px;
    width: 26px;
    height: 14px;
    border-radius: 0 0 var(--g-r-sm) var(--g-r-sm);
    background-color: var(--g-chrome);
    box-shadow: 0 0 0 1px var(--g-hairline), 0 4px 10px rgba(0, 0, 0, .35);
}

.mcl-panel { display: none; }
${P} .mcl-panel.open {
    display: block;
    position: fixed;
    z-index: 2147483600;
    width: 248px;
    padding: 12px;
    box-sizing: border-box;
    color: var(--g-text);
    font: 12px var(--g-font);
    background: var(--g-glare), var(--g-noise), var(--g-glass-strong);
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: var(--g-r-lg);
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow);
    animation: mcl-pop .18s cubic-bezier(.2, .9, .3, 1.15);
    user-select: none;
}
${P} .mcl-panel .mcl-p-title { margin: 0 2px 10px; font-size: 13px; font-weight: 700; }
${P} .mcl-panel .mcl-p-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; margin-top: 6px; }
${P} .mcl-panel .mcl-p-label { color: var(--g-muted); white-space: nowrap; }
/* Przełącznik segmentowy jak w zakładkach okien. */
${P} .mcl-panel .mcl-seg { display: flex; gap: 2px; padding: 2px; border-radius: var(--g-r-sm); background: var(--g-well); box-shadow: var(--g-sunk); }
${P} .mcl-panel .mcl-seg button {
    min-width: 0;
    height: 22px;
    padding: 0 8px;
    border: 0;
    border-radius: calc(var(--g-r-sm) - 2px);
    background: transparent;
    color: var(--g-muted);
    font: 500 11px var(--g-font);
    cursor: pointer;
}
${P} .mcl-panel .mcl-seg button:hover { color: var(--g-text); }
${P} .mcl-panel .mcl-seg button.on { background: var(--g-raise), var(--g-fill-3); color: var(--g-text); font-weight: 600; box-shadow: var(--g-bevel), var(--g-drop); }
${P} .mcl-panel .mcl-p-sep { height: 1px; margin: 10px 0 4px; background: var(--g-hairline); }
${P} .mcl-panel .mcl-p-off {
    width: 100%;
    height: 26px;
    margin-top: 6px;
    border: 0;
    border-radius: var(--g-r-sm);
    background: rgba(255, 69, 58, .14);
    color: #ff6961;
    font: 600 11px var(--g-font);
    cursor: pointer;
}
${P} .mcl-panel .mcl-p-off:hover { background: rgba(255, 69, 58, .24); }
${P} .mcl-panel .mcl-p-hint { margin-top: 8px; color: var(--g-faint); font-size: 10px; text-align: center; }

/* Dolny panel: bez skrzydeł i ramek; kula HP i paski doświadczenia schowane (są w prawej kolumnie). */
${P} .bottom-panel-of-bottom-positioner :is(.bottom-panel-graphic, .glass) { background: none !important; }
${P} .bottom-panel-of-bottom-positioner :is(.hp-indicator-wrapper, .exp-bar-wrapper) { display: none !important; }
${P} .bottom-panel-pointer-bg { display: none !important; }

/* ================= chowane belki ================= */
/* Każdą belkę (górną i dolną) można przypiąć albo schować: zakładka na środku krawędzi belki przełącza tryb.
   Schowana belka zwalnia miejsce (mapa i kolumny sięgają krawędzi ekranu, gra przelicza rozmiar mapy),
   a po najechaniu na zakładkę wysuwa się nad mapę i chowa chwilę po zjechaniu kursorem. */
.mcl-bar-tab { display: none; }
${P} .layer.interface-layer .positioner .mcl-bar-tab {
    display: block;
    position: absolute;
    left: 50%;
    z-index: 5;
    width: 44px;
    height: 14px;
    margin-left: -22px;
    cursor: pointer;
    background: ${CHEVRON_UP} 50% 50% / 12px 12px no-repeat, var(--g-chrome);
    box-shadow: 0 0 0 1px var(--g-hairline), 0 4px 10px rgba(0, 0, 0, .35);
    opacity: .55;
    transition: opacity .15s;
}
${P} .layer.interface-layer .positioner .mcl-bar-tab:hover { opacity: 1; }
${P} .layer.interface-layer .positioner.top .mcl-bar-tab { top: 100%; border-radius: 0 0 var(--g-r-sm) var(--g-r-sm); }
${P} .layer.interface-layer .positioner.bottom .mcl-bar-tab { bottom: 60px; border-radius: var(--g-r-sm) var(--g-r-sm) 0 0; background-image: ${CHEVRON_DOWN}; }
/* Schowana: strzałka pokazuje kierunek wysunięcia. */
${TA} .layer.interface-layer .positioner.top .mcl-bar-tab { background-image: ${CHEVRON_DOWN}; opacity: .8; }
${BA} .layer.interface-layer .positioner.bottom .mcl-bar-tab { bottom: 0; background-image: ${CHEVRON_UP}; opacity: .8; }

/* Górna schowana: belka poza ekranem, mapa i kolumny od samej góry. */
${TA} :is(.game-layer, .echh-layer) { top: 0 !important; }
${TA} .layer.interface-layer .main-column { top: 0 !important; }
${TA} .layer.interface-layer .positioner.top { translate: 0 -64px; transition: translate .2s ease .35s; }
${TA} .layer.interface-layer .positioner.top:hover { translate: 0 0; transition-delay: 0s; }
/* Dolna schowana: przesuwamy wszystko z belki oprócz okna walki i dialogu z NPC (też siedzą w dolnej belce;
   dialog gra centruje przez translate: -50%, więc nasz translate by go przesunął). */
${BA} :is(.game-layer, .echh-layer) { bottom: 0 !important; }
${BA} .layer.interface-layer .main-column { bottom: 0 !important; }
${BA} .layer.interface-layer .positioner.bottom > :not(.battle-controller, .dialogue-window, .mcl-bar-tab) { translate: 0 130px; transition: translate .2s ease .35s; }
/* Najechanie na dialog albo okno walki (dzieci belki) nie wysuwa belki. */
${BA} .layer.interface-layer .positioner.bottom:hover:not(:has(> :is(.battle-controller, .dialogue-window):hover)) > :not(.battle-controller, .dialogue-window, .mcl-bar-tab) { translate: 0 0; transition-delay: 0s; }
/* Tryb edycji widgetów: obie belki zawsze wysunięte, żeby było widać i przeciągać widgety. */
${TA} .layer.interface-layer.widget-edit-mode .positioner.top,
${BA} .layer.interface-layer.widget-edit-mode .positioner.bottom > :not(.battle-controller, .dialogue-window, .mcl-bar-tab) { translate: 0 0 !important; transition-delay: 0s !important; }
/* Okno walki stoi w grze 45 px nad dołem (nachodzi na belkę); bez belki wisiałoby nad mapą, więc dosuwamy je do krawędzi ekranu. */
${BA} .layer.interface-layer .positioner.bottom > .battle-controller { bottom: 0 !important; }

/* ================= czat (tylko kontener gry) ================= */
${P} .new-chat-window { background: var(--g-chrome) !important; color: var(--g-text) !important; }
${P} .new-chat-window .chat-message-wrapper { border-color: var(--g-hairline) !important; box-shadow: none !important; }
${P} .new-chat-message:nth-of-type(2n+2) { background: rgba(255, 255, 255, .025) !important; }
${P} .new-chat-message:hover { background-color: rgba(255, 255, 255, .05) !important; }
/* Zmiana mapy: cichy separator zamiast jasnej linii. */
${P} .new-chat-message.wrapper-special-style-7 { border-bottom-color: var(--g-hairline) !important; }
${P} .new-chat-message .message-part.special-style-7 { color: var(--g-faint) !important; font-weight: 500; }
${P} .chat-input-wrapper { background: var(--g-chrome) !important; }
${P} .chat-input-wrapper .control-wrapper :is(.menu-card, .chat-config-wrapper, .menu-card .card-list) {
    border-color: var(--g-hairline) !important;
    box-shadow: none !important;
    border-radius: var(--g-r-sm) var(--g-r-sm) 0 0;
}
${P} .chat-input-wrapper .control-wrapper .menu-card .card-list { background: var(--g-chrome-2) !important; border-radius: var(--g-r-sm); }
${P} .magic-input-wrapper {
    background: var(--g-well) !important;
    box-shadow: inset 0 1px 3px rgba(0, 0, 0, .5);
    border: 1px solid var(--g-edge) !important;
    border-radius: var(--g-r) !important;
}
${P} .magic-input-wrapper:focus-within { border-color: var(--g-accent-line) !important; box-shadow: 0 0 0 3px var(--g-accent-soft); }

/* ================= okna ================= */
/* Górne obramowanie gry (32 px) to pas tytułu: jaśniejszy pas szkła z linią pod spodem. */
${P} ${W} {
    color: var(--g-text) !important;
    border-image: none !important;
    border-color: transparent !important;
    background:
        var(--g-glint) 0 0 / 100% 1px no-repeat,
        linear-gradient(rgba(0, 0, 0, .35), rgba(0, 0, 0, .35)) 0 32px / 100% 1px no-repeat,
        linear-gradient(var(--g-hairline), var(--g-hairline)) 0 33px / 100% 1px no-repeat,
        linear-gradient(rgba(255, 255, 255, .03), rgba(255, 255, 255, .01)) 0 0 / 100% 32px no-repeat,
        var(--g-sheen),
        var(--g-noise),
        var(--g-glass-strong) !important;
    background-origin: border-box !important;
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: var(--g-r-lg) !important;
    /* Krawędź jako obrys, nie cień inset: cień inset rysuje się przy wewnętrznej krawędzi obramowania,
       a okna mają przezroczyste obramowanie 20/32 px, więc wychodziła druga ramka wokół .content. */
    box-shadow: var(--g-ring), var(--g-shadow) !important;
    outline: 1px solid var(--g-edge-strong) !important;
    outline-offset: -1px;
    font-family: var(--g-font);
}
${P} ${W} .content { background: transparent !important; color: var(--g-text) !important; }

/* Tytuł: gra stawia etykietę (28 px) 3 px nad oknem, bo u niej nachodzi na ramkę. U nas sam tekst na środku
   32-pikselowego pasa tytułu (przesunięcie o 5 px w dół), bez tła i odstępów. */
${P} ${W} .header-label-positioner .header-label {
    background: transparent !important;
    box-shadow: none !important;
    transform: translateY(5px);
}
${P} ${W} .header-label-positioner .header-label :is(.left-decor, .right-decor) { background: none !important; }
${P} ${W} .header-label-positioner .header-label .text {
    top: 0 !important;
    height: 28px !important;
    line-height: 28px !important;
    padding: 0 !important;
    background: none !important;
    box-shadow: none !important;
    color: var(--g-text) !important;
    font-family: var(--g-font) !important;
    font-weight: 700 !important;
    text-shadow: none !important;
}

/* Zamykanie jak w iOS: okrągły, szary przycisk z ✕. */
${P} ${W} .close-button-corner-decor { background: none !important; }
${P} .close-button-corner-decor .close-button {
    background: ${CLOSE_ICON} 50% 50% / 10px 10px no-repeat, var(--g-raise), var(--g-fill-2) !important;
    border-radius: 50% !important;
    box-shadow: inset 0 0 0 1px var(--g-hairline), var(--g-bevel), var(--g-drop) !important;
    transition: background-color .15s;
}
${P} .close-button-corner-decor .close-button:hover { background-color: #ff453a !important; }

/* Okna przezroczyste (Grupa, Kto tu jest, łupy): też szkło. */
${P} ${T} .border-image {
    border-image: none !important;
    background: var(--g-glare), var(--g-noise), var(--g-glass) !important;
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: var(--g-r-lg) !important;
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow) !important;
}

/* Komunikaty (Uwaga, Pytanie): jak alert iOS, bez pergaminu. */
${P} .border-window.mAlert .paper-background,
${P} .border-window.mAlert-mobile-layer .paper-background { background: transparent !important; }
${P} ${W}.mAlert .content,
${P} ${W}.mAlert .content .inner-content { color: var(--g-text) !important; text-shadow: none !important; }

/* ================= powierzchnie gry (drewno, pergamin, belki w oknach) ================= */
/* Duże panele gry w oknach sięgają 10 px od krawędzi, a ramka okna jest 20 px dalej, więc każde ich tło
   lub obwódka wyglądały jak druga, przesunięta ramka. Obramowane jest tylko okno, a panele są przezroczyste. */
/* Główne tło paneli (middle-*): w oknach przezroczyste (tło daje szkło okna), ale samodzielne panele poza oknami,
   np. okno handlu, mają w nim całe swoje tło, więc tam dostają szkło. */
${P} :is(.interface-element-middle-1-background, .interface-element-middle-1-background-stretch,
    .interface-element-middle-2-background, .interface-element-middle-2-background-stretch,
    .interface-element-middle-3-background, .interface-element-middle-3-background-stretch,
    .interface-element-middle-4-background) {
    border-image: none !important;
    border-color: transparent !important;
    background: var(--g-glass-strong) !important;
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: var(--g-r-lg) !important;
    box-shadow: var(--g-shadow) !important;
    outline: 1px solid var(--g-edge);
    outline-offset: -1px;
}
${P} :is(.border-window, .main-column, .battle-controller) :is(.interface-element-middle-1-background, .interface-element-middle-1-background-stretch,
    .interface-element-middle-2-background, .interface-element-middle-2-background-stretch,
    .interface-element-middle-3-background, .interface-element-middle-3-background-stretch,
    .interface-element-middle-4-background) {
    background: transparent !important;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    border-radius: 0 !important;
    box-shadow: none !important;
    outline: none;
}
${P} :is(.interface-element-background-color-1,
    .interface-element-bottom-bar-background, .interface-element-bottom-bar-background-stretch,
    .interface-element-active-card-border-image, .interface-element-active-card-background-stretch,
    .interface-element-card-background, .interface-element-card-background-stretch,
    .interface-element-wood-box-background, .header-background-graphic, .crafting__bg) {
    border-image: none !important;
    border-color: transparent !important;
    background: transparent !important;
    box-shadow: none !important;
}
${P} .c-window__bottom-bar { background: transparent !important; box-shadow: none !important; }
/* Belki nagłówków w oknach („Dla Ciebie” itp.): w grze ciemny pas oddzielający sekcje; u nas lekki pas z linią pod spodem. */
${P} :is(.interface-element-header-1-background, .interface-element-header-1-background-stretch,
    .interface-element-header-2-background, .interface-element-header-2-background-stretch) {
    border-image: none !important;
    border-color: transparent !important;
    background: var(--g-fill-2) !important;
    box-shadow: inset 0 -1px 0 var(--g-edge) !important;
}
/* Pozostałe ramki i tła z grafiki gry, których używają okna w środku:
   pełna ramka okna wewnątrz okna, belka nagłówka z prążkami, pergamin, zielone i szare kafle, wklęsłe cienie. */
${P} :is(.interface-element-border-window-frame, .additional-skill-panel .graphics .additional-skill-panel-border) {
    border-image: none !important;
    border-color: transparent !important;
    background: transparent !important;
    box-shadow: none !important;
}
${P} :is(.interface-element-border-window-header-middle, .trade-window header .h_background .middle) {
    background: transparent !important;
    box-shadow: none !important;
}
${P} :is(.interface-element-background-color-2, .interface-element-background-color-4,
    .interface-element-green-box-background, .interface-element-green-box-background-stretch) { background: var(--g-fill) !important; }
${P} :is(.interface-element-one-gray-tile, .interface-element-active-card-background) { background: var(--g-fill-2) !important; box-shadow: none !important; }
${P} :is(.interface-element-box-shadow-1, .interface-element-box-shadow-2) { box-shadow: none !important; }
${P} :is(.interface-element-table-td-3-border, .interface-element-table-header-3-border) { border-color: var(--g-hairline) !important; }
${P} .interface-element-table-header-3-background { background: var(--g-fill) !important; }
/* Okna przezroczyste: gra maluje ciemny pas pod paskiem przewijania (zależny od poziomu przezroczystości okna). */
${P} ${T} .scrollbar-wrapper { background: transparent !important; }
${P} :is(.interface-element-table-header-1-background, .interface-element-background-color-3) {
    border-image: none !important;
    border-color: transparent !important;
    background: var(--g-fill) !important;
}
${P} .interface-element-vertical-wood { background: linear-gradient(90deg, transparent 4px, var(--g-hairline) 4px 5px, transparent 5px) !important; }
${P} .interface-element-line-1-background { background: var(--g-hairline) !important; }
${P} .bottom-row-panel { background: transparent !important; box-shadow: none !important; }
${P} .shop-wrapper .shop-background :is(.paper-1, .paper-2) { background: var(--g-well) !important; }

${P} .info-box {
    background: var(--g-raise), var(--g-fill) !important;
    border: 1px solid var(--g-hairline) !important;
    border-radius: var(--g-r) !important;
    box-shadow: var(--g-bevel), var(--g-drop) !important;
    color: var(--g-text) !important;
    text-shadow: none !important;
}

/* ================= listy (jak listy ustawień iOS) ================= */
${P} .left-grouped-list-and-right-description-window .left-column .scroll-wrapper,
${P} .left-grouped-list-and-right-description-window .left-scroll { border-color: transparent !important; background: var(--g-fill); border-radius: var(--g-r); }
${P} .divide-list-group .card-graphic {
    border-image: none !important;
    border-color: transparent !important;
    background: transparent !important;
    box-shadow: none !important;
}
${P} .divide-list-group .label { color: var(--g-muted) !important; font: 600 11px var(--g-font); text-transform: uppercase; letter-spacing: .6px; text-shadow: none; }
${P} .divide-list-group .amount { color: var(--g-faint) !important; }
${P} .one-item-on-divide-list { border-bottom-color: var(--g-hairline) !important; background: transparent; transition: background-color .12s; }
${P} .one-item-on-divide-list .name-wrapper { color: var(--g-text) !important; font-family: var(--g-font); }
${P} .one-item-on-divide-list:not(.disabled):not(.active):hover { background: var(--g-fill) !important; }
${P} .one-item-on-divide-list.active { background: var(--g-accent) !important; }
${P} .one-item-on-divide-list.active .name-wrapper { color: #fff !important; font-weight: 600; }
${P} .one-item-on-divide-list.disabled { background: transparent !important; }
${P} .one-item-on-divide-list.disabled .name-wrapper { color: var(--g-faint) !important; }
${P} .one-item-on-divide-list.enabled .name-wrapper { color: #30d158 !important; }

${P} .drop-down-menu-section .type-header {
    background: var(--g-fill) !important;
    border-radius: var(--g-r-sm);
    box-shadow: inset 0 0 0 1px var(--g-hairline) !important;
}
${P} .drop-down-menu-section .type-header .type-header-label { color: var(--g-text) !important; font-family: var(--g-font); font-weight: 600; text-shadow: none; }
${P} .drop-down-menu-section .content-wrapper .item-category-wrapper .drop-down-menu-item {
    background: var(--g-fill) !important;
    border-radius: var(--g-r-sm);
    box-shadow: none !important;
    color: var(--g-muted) !important;
}
${P} .drop-down-menu-section .content-wrapper .item-category-wrapper .drop-down-menu-item:hover { background: var(--g-fill-2) !important; color: var(--g-text) !important; }
${P} .drop-down-menu-section .content-wrapper .item-category-wrapper .drop-down-menu-item.selected { background: var(--g-accent) !important; color: #fff !important; }

${P} .interface-element-table-3 td { border-color: var(--g-hairline) !important; }
${P} .interface-element-table-3 .table-header-tr td,
${P} .interface-element-header-3 { background: var(--g-fill) !important; border-color: var(--g-hairline) !important; color: var(--g-muted) !important; }
${P} .interface-element-table-3 tr:nth-of-type(odd) { background: rgba(255, 255, 255, .025) !important; }
${P} .auction-window { background: transparent !important; }
${P} .auction-window .main-column-auction { background: var(--g-well) !important; border-radius: var(--g-r); box-shadow: inset 0 0 0 1px var(--g-hairline); }
${P} .auction-window .main-column-auction .auction-search-item { border-color: var(--g-hairline) !important; background: transparent; }
${P} .auction-window .main-column-auction .all-auction-section :is(.auction-table, .auction-table-header) .hover-td:hover { background: var(--g-fill) !important; }

/* ================= pola przedmiotów (ikony i rzadkość zostają z gry) ================= */
${P} .interface-element-grid-border { outline-color: transparent !important; box-shadow: 0 0 0 1px var(--g-hairline) !important; border-radius: var(--g-r-xs); }
${P} .interface-element-grid-border-light { outline-color: var(--g-edge) !important; }
/* Sloty są wgłębione: ciemniejsze, z cieniem w środku. */
${P} .interface-element-one-item-slot-2 {
    background: var(--g-well) !important;
    border-color: transparent !important;
    outline-color: transparent !important;
    border-radius: var(--g-r-sm) !important;
    box-shadow: var(--g-sunk) !important;
}
${P} :is(.interface-element-one-item-slot-background-to-repeat, .interface-element-one-black-tile) {
    background: var(--g-well) !important;
    box-shadow: var(--g-sunk) !important;
    border-radius: var(--g-r-xs) !important;
}
/* Pole przedmiotu pod kursorem lekko się rozświetla (ikona i rzadkość zostają z gry). */
${P} .interface-element-one-item-slot-2 { transition: background-color .12s, box-shadow .12s; }
${P} .interface-element-one-item-slot-2:hover { background: var(--g-fill-2) !important; box-shadow: var(--g-sunk), inset 0 0 0 1px var(--g-accent-line) !important; }
/* Siatka toreb i sklepu: przedmioty co 33 px, linia w 1-pikselowym odstępie między nimi. */
${P} .interface-element-item-slot-grid-stretch,
${P} .shop-wrapper .shop-content .shop-items.scrollable .scroll-pane {
    background:
        linear-gradient(90deg, transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px,
        linear-gradient(transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px,
        var(--g-well) !important;
}
${P} .game-window-positioner .inventory_wrapper .inventory-grid-bg { border-color: var(--g-hairline) !important; }

/* ================= zakładki (segmented control) ================= */
${P} .tabs-nav::before { border-image: none !important; border: 0 !important; background: none !important; }
/* Zakładki jak przełącznik segmentowy: nieaktywne bez tła, aktywna jako jaśniejsza pigułka; bez obwódek. */
${P} .tabs-nav .card {
    background: transparent !important;
    color: var(--g-muted) !important;
    font-family: var(--g-font) !important;
    font-weight: 500;
    text-shadow: none !important;
    box-shadow: none !important;
    border-radius: var(--g-r-sm) !important;
    transition: color .15s, background-color .15s;
}
${P} .tabs-nav .card:not(.disabled):not(.active):hover { background: var(--g-fill) !important; color: var(--g-text) !important; }
${P} .tabs-nav .card.active {
    background: var(--g-raise), var(--g-fill-2) !important;
    color: var(--g-text) !important;
    font-weight: 600 !important;
    box-shadow: inset 0 0 0 1px var(--g-hairline), var(--g-bevel), var(--g-drop) !important;
}

/* ================= przyciski ================= */
/* Rozmiary zostają z gry; przycisk to „pigułka” na ciemnym spodzie (czytelna na jasnym tle), kolor wariantu jako odcień, połysk u góry. */
${P} .button {
    --g-btn: var(--g-fill-2);
    --g-btn-base: rgba(18, 19, 23, .88);
    border-color: transparent !important;
    box-shadow: inset 0 0 0 1px var(--g-hairline), var(--g-bevel), var(--g-drop) !important;
    color: #fff !important;
    transition: background-color .15s, box-shadow .15s, filter .15s, transform .1s;
}
${P} .button {
    background-image: var(--g-raise), linear-gradient(var(--g-btn), var(--g-btn)) !important;
    background-color: var(--g-btn-base) !important;
}
${P} .button { border-radius: var(--g-r-sm) !important; }
${P} .button::before { box-shadow: none !important; background: none !important; }
${P} .button .label { text-shadow: none !important; }

/* Zielony to w grze zwykły przycisk, więc jest neutralny; kolor dostają tylko przyciski, które coś znaczą. */
${P} .button.green { --g-btn: rgba(255, 255, 255, .085); }
${P} .button.red { --g-btn: rgba(232, 76, 76, .28); }
${P} .button.blue { --g-btn: color-mix(in srgb, var(--g-accent) 70%, transparent); }
${P} .button:is(.purple, .violet, .blink-violet) { --g-btn: rgba(160, 110, 230, .3); }
${P} .button.orange { --g-btn: rgba(240, 160, 50, .28); }

${P} .button:not(.disabled):not(.no-hover):hover { filter: brightness(1.35); }
${P} .button:not(.disabled):active { transform: scale(.96); filter: brightness(.9); }
${P} .button:is(.active, .pressed, .is-active) { box-shadow: inset 0 0 0 1.5px var(--g-accent), var(--g-sunk) !important; }

/* Widgety: kolor i obwódka z motywu, ale background-image zostaje (gra i dodatki rysują w nim ikony). */
${P} .widget-button {
    background-color: #24252b !important;
    border-color: transparent !important;
    border-radius: var(--g-r) !important;
    box-shadow: inset 0 0 0 1px var(--g-hairline), var(--g-bevel), var(--g-drop) !important;
}
${P} .widget-button::before { box-shadow: none !important; }
/* Kolor gry to gradient w background-image; dodatki wpisują tam ikonę (url), więc gradient zdejmujemy tylko
   z widgetów bez obrazka w tle (skrypt oznacza je atrybutem data-mcl-wb). */
${P} .widget-button[data-mcl-wb="1"] { background-image: var(--g-raise) !important; }
${P} .widget-button.red { background-color: #3a2427 !important; }
${P} .widget-button.blue { background-color: #232b3a !important; }
${P} .widget-button:is(.purple, .violet, .blink-violet) { background-color: #2f2639 !important; }
${P} .widget-button.orange { background-color: #3a3024 !important; }
${P} .widget-button:hover { filter: brightness(1.25); }
${P} .widget-button.window-is-open { box-shadow: inset 0 0 0 1px var(--g-edge), var(--g-sunk) !important; filter: brightness(.85); }

/* Separatory łupów: gra rysuje je na czarno (pod pergamin), na szkle znikały. */
${P} .loot-window .info { border-color: var(--g-edge-strong) !important; }
/* Karta przedmiotu: ramka, pole przedmiotu i linie wokół podpisu (w grze brązowe ramki). „Twój” przedmiot zostaje żółty z gry. */
${P} .loot-window .loot-item-wrapper {
    border-color: var(--g-edge-strong) !important;
    border-radius: var(--g-r-sm);
    background: var(--g-fill) !important;
    box-shadow: var(--g-drop) !important;
}
${P} .loot-window .loot-item-wrapper.yours { border-color: #ffd60a !important; }
${P} .loot-window .loot-item-wrapper .slot { border-color: var(--g-edge-strong) !important; border-radius: var(--g-r-xs); }
${P} .loot-window .loot-item-wrapper .text-info { border-color: var(--g-edge) !important; background: var(--g-well); }
${P} .loot-window [data-state] .button-holder .button { filter: saturate(.3) brightness(.65); }
${P} .loot-window :is([data-state="want"] .button.want, [data-state="not"] .button.not, [data-state="must"] .button.must) { filter: none; box-shadow: inset 0 0 0 1.5px #fff, 0 0 12px rgba(255, 255, 255, .2) !important; }

/* ================= przewijanie ================= */
${P} .scroll-wrapper .scrollbar-wrapper .track .handle {
    background: rgba(255, 255, 255, .22) !important;
    border-radius: 6px !important;
    box-shadow: none !important;
}
${P} .scroll-wrapper .scrollbar-wrapper .track .handle:hover { background: rgba(255, 255, 255, .38) !important; }

/* ================= pola tekstowe i wyszukiwarki ================= */
/* Wszystkie pola gry (input/textarea.default): ciemny dołek, jasny tekst — także w dialogach typu „nazwa zestawu”. */
${P} :is(input.default, textarea.default) {
    background: var(--g-well) !important;
    border: 1px solid var(--g-hairline) !important;
    border-radius: var(--g-r-sm) !important;
    color: var(--g-text) !important;
    box-shadow: inset 0 1px 3px rgba(0, 0, 0, .5) !important;
    font-family: var(--g-font);
}
${P} :is(input.default, textarea.default):focus {
    border-color: var(--g-accent) !important;
    box-shadow: 0 0 0 3px var(--g-accent-soft) !important;
}
${P} .search-component:not(.border-window.transparent .search-component) {
    border-image: none !important;
    border-color: transparent !important;
    background: ${SEARCH_ICON} 9px 50% / 14px 14px no-repeat, var(--g-well) !important;
    background-origin: border-box !important;
    background-clip: border-box !important;
    border-radius: var(--g-r-sm);
    box-shadow: var(--g-sunk) !important;
}
${P} .search-component:not(.border-window.transparent .search-component):focus-within { box-shadow: 0 0 0 3px var(--g-accent-soft) !important; }
${P} .search-component:not(.border-window.transparent .search-component) .search { background: transparent !important; border: 0 !important; box-shadow: none !important; color: var(--g-text) !important; }
${P} :is(input.default, textarea.default)::placeholder,
${P} .search-component .search::placeholder,
${P} .clan ::placeholder { color: var(--g-faint) !important; }

/* ================= listy rozwijane gry (menu-list) ================= */
/* Zamknięta lista to w grze zielony przycisk ze strzałką z grafiki; u nas pole jak wyszukiwarka i cienki szewron. */
${P} .menu-list > .bck {
    background: var(--g-well) !important;
    background-image: none !important;
    box-shadow: var(--g-sunk) !important;
    border-radius: var(--g-r-sm) !important;
    filter: none !important;
}
${P} .menu-list > .bck .menu-option { color: var(--g-text); font-family: var(--g-font); }
${P} .menu-list .dropdown-menu .menu-arrow { background: ${CHEVRON_DOWN} 50% 50% / 12px 12px no-repeat !important; opacity: .7; }
${P} .menu-list:hover .dropdown-menu .menu-arrow { opacity: 1; }
/* Rozwinięta lista: cienkie szkło jak menu wyboru; pozycje to wiersze, najechana to jaśniejsza pigułka. */
${P} .scroll-wrapper.menu-wrapper {
    background: var(--g-glare), var(--g-noise), var(--g-glass-thin) !important;
    -webkit-backdrop-filter: var(--g-blur-thin);
    backdrop-filter: var(--g-blur-thin);
    border-radius: var(--g-r-sm) !important;
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow) !important;
}
${P} .scroll-wrapper.menu-wrapper .option {
    background: transparent !important;
    border-color: transparent !important;
    border-radius: var(--g-r-xs) !important;
    color: var(--g-text) !important;
    font-family: var(--g-font);
    text-shadow: 0 1px 2px rgba(0, 0, 0, .45);
    transition: background-color .12s;
}
${P} .scroll-wrapper.menu-wrapper .option:hover:not(.disabled) { background: var(--g-fill-3) !important; border-color: transparent !important; }
${P} .scroll-wrapper.menu-wrapper .option--red { color: #ff6961 !important; }
${P} .scroll-wrapper.menu-wrapper .option--red:hover:not(.disabled) { background: rgba(255, 69, 58, .16) !important; }
${P} .scroll-wrapper.menu-wrapper .option[blockclick=true] { background: transparent !important; color: var(--g-faint) !important; }

/* ================= dymki (kolor ramki = typ/rzadkość z gry, zostaje) ================= */
/* Obwódka 1 px: kolor rzadkości przedmiotu z gry (data-item-type), pozostałe dymki szara linia. */
${P} .tip-wrapper {
    border-radius: var(--g-r) !important;
    filter: drop-shadow(0 10px 24px rgba(0, 0, 0, .45));
}
${P} .tip-wrapper:not(.own) { box-shadow: 0 0 0 1px var(--g-edge-strong) !important; }
${P} .tip-wrapper:is([data-item-type=heroic], [data-item-type=t-her]) { box-shadow: 0 0 0 1px #38b8eb !important; }
${P} .tip-wrapper:is([data-item-type=upgraded], [data-item-type=t-upgraded]) { box-shadow: 0 0 0 1px #ff59af !important; }
${P} .tip-wrapper:is([data-item-type=unique], [data-item-type=elite], [data-item-type=t-elite], [data-item-type=t-uniupg]) { box-shadow: 0 0 0 1px #fffb00 !important; }
${P} .tip-wrapper:is([data-item-type=legendary], [data-item-type=t-leg]) { box-shadow: 0 0 0 1px #ff8400 !important; }
${P} .tip-wrapper:is([data-item-type=artefact], [data-item-type=t-art]) { box-shadow: 0 0 0 1px #e84646 !important; }
${P} .tip-wrapper .content {
    box-shadow: none !important;
    background: var(--g-glare), var(--g-glass-strong) !important;
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: calc(var(--g-r) - 1px) !important;
}
${P} .tip-wrapper[data-type=t_item] .item-head,
${P} .tip-wrapper .content .info-wrapper .nick {
    background: var(--g-fill) !important;
    border-color: var(--g-hairline) !important;
    border-radius: var(--g-r-sm) !important;
    box-shadow: none !important;
}
${P} .tip-wrapper[data-type=t_item] .item-tip-section { border-bottom-color: var(--g-hairline) !important; box-shadow: none !important; }

/* ================= menu wyboru (PPM na graczu/NPC/przedmiocie, umiejętności w walce) ================= */
/* Cienkie szkło: mapa prześwituje rozmyta; pozycje to wiersze, najechana to szklana pigułka. Wymiary zostają z gry. */
${P} .popup-menu {
    background: var(--g-glare), var(--g-noise), var(--g-glass-thin) !important;
    -webkit-backdrop-filter: var(--g-blur-thin);
    backdrop-filter: var(--g-blur-thin);
    border-radius: var(--g-r) !important;
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow) !important;
}
/* Menu ma w grze stałą maks. szerokość (140 px): odstępy, obramowania i czcionka zostają z gry, inaczej tekst się zawija. */
${P} .popup-menu__header { color: #fff !important; font-weight: 600; text-shadow: 0 1px 2px rgba(0, 0, 0, .45); }
${P} .popup-menu .scroll-wrapper { border-top-color: rgba(255, 255, 255, .16) !important; }
${P} .popup-menu .menu-item {
    background: transparent !important;
    border-color: transparent !important;
    border-radius: var(--g-r-sm) !important;
    color: var(--g-text) !important;
    /* Tekst na przezroczystym tle: lekki cień, żeby był czytelny nad jasną mapą. */
    text-shadow: 0 1px 2px rgba(0, 0, 0, .45);
    transition: background-color .12s, box-shadow .12s;
}
/* Separator między pozycjami (w grze każda pozycja to osobny kafel). */
${P} .popup-menu .menu-item + .menu-item::before {
    content: "";
    position: absolute;
    top: -1px;
    left: 6px;
    right: 6px;
    height: 1px;
    background: rgba(255, 255, 255, .08);
    pointer-events: none;
}
/* Najechana pozycja: wypukła szklana pigułka (jak przyciski), separatory obok niej znikają. */
${P} .popup-menu .menu-item:hover:not(.label):not(.disabled):not(.cooldown-disabled):not(.one-step-skill-menu) {
    background: var(--g-raise), rgba(255, 255, 255, .12) !important;
    border-color: transparent !important;
    box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .10), var(--g-bevel), var(--g-drop);
}
${P} .popup-menu .menu-item:hover::before,
${P} .popup-menu .menu-item:hover + .menu-item::before { opacity: 0; }
${P} .popup-menu .menu-item.label { color: var(--g-muted) !important; }
${P} .popup-menu .menu-item:is(.disabled, .cooldown-disabled) { background: transparent !important; color: var(--g-faint) !important; }
${P} .popup-menu .menu-item:is(.menu-item--red, .menu-item--debug) { color: #ff6961 !important; }
${P} .popup-menu .menu-item:is(.menu-item--red, .menu-item--debug):hover:not(.label):not(.disabled):not(.cooldown-disabled) { background: rgba(255, 69, 58, .16) !important; }
/* Koszt umiejętności i koszt w menu: przygaszony dopisek zamiast osobnej ramki. */
${P} .popup-menu .cost-menu-skill { color: var(--g-muted); }
${P} .popup-menu .s_cost { background: var(--g-fill) !important; border-color: var(--g-hairline) !important; border-radius: var(--g-r-xs) !important; }

/* ================= okno walki ================= */
${P} .battle-controller .graphics .battle-border {
    border-image: none !important;
    border-color: transparent !important;
    background:
        linear-gradient(var(--g-hairline), var(--g-hairline)) 0 32px / 100% 1px no-repeat,
        var(--g-glass-strong) !important;
    background-origin: border-box !important;
    -webkit-backdrop-filter: var(--g-blur);
    backdrop-filter: var(--g-blur);
    border-radius: var(--g-r-lg) !important;
    /* Obramowanie okna walki to 32/20 px, więc krawędź jako obrys (cień inset wychodził w środku okna). */
    box-shadow: var(--g-ring), var(--g-shadow) !important;
    outline: 1px solid var(--g-edge-strong) !important;
    outline-offset: -1px;
}
${P} .battle-controller .graphics .column-separator { background: var(--g-hairline) !important; }
${P} .battle-controller :is(.pool-timer-wrapper, .battle-watch, .nick, .level) { color: var(--g-text) !important; text-shadow: none !important; }
${P} .battle-controller .battle-content :is(.left-column, .right-column) .scroll-pane { background: transparent; }
${P} .battle-msg { border-bottom-color: var(--g-hairline) !important; }
${P} .battle-msg.attack { background: linear-gradient(90deg, rgba(48, 209, 88, .16), transparent) !important; }
${P} .battle-msg.attack2 { background: linear-gradient(90deg, rgba(255, 69, 58, .18), transparent) !important; }
${P} .battle-msg.neu { background: linear-gradient(90deg, rgba(255, 159, 10, .14), transparent) !important; }
${P} .battle-msg.txt { background: transparent !important; color: var(--g-text) !important; }
${P} .turn-prediction__item:first-child { border-color: var(--g-accent) !important; border-radius: var(--g-r-sm) !important; background: var(--g-accent-soft); }
${P} .turn-prediction__item:not(:first-child)::after { background-image: linear-gradient(90deg, transparent, var(--g-hairline), transparent) !important; }

/* ================= mapa świata ================= */
${P} .mini-map .one-location-on-list { color: var(--g-muted) !important; }
${P} .mini-map .one-location-on-list:hover { color: var(--g-text) !important; }

/* ================= kontrast tekstu ================= */
${DARK_TEXT} { color: var(--g-text); }
${P} .battle-summary-item-wrapper .text-info.red { color: #ff6961; }
${P} .one-clan-quest.quest_completed :is(.quest-header, .progress-text, .quest-percent) { color: #30d158; }

/* ================= tryb edycji widgetów ================= */
/* Puste pola widać tylko w trybie edycji widgetów (gra pokazuje je wtedy jako miejsca do upuszczenia). */
${P} .interface-layer.widget-edit-mode .main-buttons-container .empty-slot-widget {
    background: var(--g-fill-2) !important;
    box-shadow: inset 0 0 0 1px var(--g-edge-strong) !important;
    border-radius: var(--g-r) !important;
}
`;

    const style = document.createElement('style');
    style.id = 'mcl-style';
    style.textContent = CSS;
    (document.head || root).appendChild(style);
    // Gra dokłada swoje arkusze później; trzymamy nasz na końcu <head>, żeby przy równej wadze wygrywał.
    const keepLast = () => {
        if (document.head && document.head.lastElementChild !== style) document.head.appendChild(style);
    };
    document.addEventListener('DOMContentLoaded', keepLast);
    window.addEventListener('load', keepLast);

    const applyEnabled = (on) => (on ? root.setAttribute('data-mcl', '1') : root.removeAttribute('data-mcl'));

    applyEnabled(read(KEY_ENABLED, '1') === '1');

    // Widgety bez obrazka w tle (tylko gradient koloru gry) dostają data-mcl-wb="1" (atrybut, bo klasy gra nadpisuje), a CSS podmienia im gradient na tło motywu.
    // Sprawdzamy każdy widget raz, zanim motyw go zmieni; widgety dodatków z ikoną w tle (url) zostają bez zmian.
    const markWidgets = () => document.querySelectorAll('.widget-button:not([data-mcl-wb])').forEach((b) => {
        b.dataset.mclWb = (getComputedStyle(b).backgroundImage || '').includes('url(') ? '0' : '1';
    });

    // Chowane belki: tryb każdej belki (pin = zawsze widoczna, auto = chowana) zapamiętany w localStorage.
    // Po zmianie gra musi przeliczyć rozmiar mapy, więc wysyłamy jej zdarzenie resize.
    const BARS = { top: 'mcl_bar_top', bottom: 'mcl_bar_bottom' };
    const relayout = () => window.dispatchEvent(new Event('resize'));
    const applyBar = (bar, mode) => (mode === 'auto' ? root.setAttribute(`data-mcl-${bar}`, 'auto') : root.removeAttribute(`data-mcl-${bar}`));
    Object.keys(BARS).forEach((bar) => applyBar(bar, read(BARS[bar], 'pin')));
    const ensureBarTabs = () => {
        Object.keys(BARS).forEach((bar) => {
            const pos = document.querySelector(`.layer.interface-layer .positioner.${bar}`);
            if (!pos || pos.querySelector(':scope > .mcl-bar-tab')) return;
            const tab = document.createElement('div');
            tab.className = 'mcl-bar-tab';
            tab.title = 'Kliknij: przypnij / chowaj belkę';
            tab.addEventListener('click', (e) => {
                e.stopPropagation();
                setBar(bar, read(BARS[bar], 'pin') === 'auto' ? 'pin' : 'auto');
            });
            pos.appendChild(tab);
        });
    };
    // Gra liczy rozmiar mapy przy starcie; gdy belki są schowane, przeliczamy go raz po załadowaniu.
    window.addEventListener('load', () => setTimeout(relayout, 1500));

    // ===== ustawienia (panel) =====
    const KEY_RADIUS = 'mcl_radius';
    const RADII = [['0.5', 'Ostre'], ['1', 'Średnie'], ['1.5', 'Okrągłe']];
    const applyRadius = (k) => root.style.setProperty('--g-rk', k);
    applyRadius(read(KEY_RADIUS, '1'));

    const setBar = (bar, mode) => {
        write(BARS[bar], mode);
        applyBar(bar, mode);
        relayout();
        renderPanel();
    };
    const setEnabled = (on) => {
        write(KEY_ENABLED, on ? '1' : '0');
        applyEnabled(on);
        setup();
        relayout();
        if (!on) closePanel();
    };

    const panel = document.createElement('div');
    panel.className = 'mcl-panel';
    const gear = document.createElement('div');
    gear.className = 'mcl-gear';
    gear.title = 'Ustawienia motywu';

    const seg = (key, current, options) => `<div class="mcl-seg">${options.map(([val, label]) =>
        `<button data-k="${key}" data-v="${val}" class="${val === current ? 'on' : ''}">${label}</button>`).join('')}</div>`;
    const row = (label, control) => `<div class="mcl-p-row"><span class="mcl-p-label">${label}</span>${control}</div>`;
    const PIN = [['pin', 'Stała'], ['auto', 'Chowana']];
    function renderPanel() {
        if (!panel.classList.contains('open')) return;
        panel.innerHTML = '<div class="mcl-p-title">Glass UI</div>'
            + row('Zaokrąglenia', seg('radius', read(KEY_RADIUS, '1'), RADII))
            + '<div class="mcl-p-sep"></div>'
            + row('Górna belka', seg('top', read(BARS.top, 'pin'), PIN))
            + row('Dolna belka', seg('bottom', read(BARS.bottom, 'pin'), PIN))
            + '<button class="mcl-p-off" data-k="off">Wyłącz motyw</button>'
            + '<div class="mcl-p-hint">Alt+K włącza motyw z powrotem</div>';
    }
    const placePanel = () => {
        const r = gear.getBoundingClientRect();
        const w = panel.offsetWidth;
        const h = panel.offsetHeight;
        const left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w));
        const below = r.bottom + 8;
        panel.style.left = `${left}px`;
        panel.style.top = `${below + h > innerHeight - 8 ? Math.max(8, r.top - h - 8) : below}px`;
    };
    function closePanel() {
        panel.classList.remove('open');
        gear.classList.remove('open');
    }
    const openPanel = () => {
        panel.classList.add('open');
        gear.classList.add('open');
        renderPanel();
        placePanel();
    };
    gear.addEventListener('click', (e) => {
        e.stopPropagation();
        if (panel.classList.contains('open')) closePanel(); else openPanel();
    });
    gear.addEventListener('mousedown', (e) => e.stopPropagation());
    // Kliknięcia i klawisze w panelu nie trafiają do gry.
    ['mousedown', 'mouseup', 'keydown', 'wheel', 'contextmenu'].forEach((t) => panel.addEventListener(t, (e) => e.stopPropagation()));
    panel.addEventListener('click', (e) => {
        e.stopPropagation();
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const k = b.dataset.k;
        const v = b.dataset.v;
        if (k === 'radius') { write(KEY_RADIUS, v); applyRadius(v); renderPanel(); }
        else if (k === 'top' || k === 'bottom') setBar(k, v);
        else if (k === 'off') setEnabled(false);
        if (panel.classList.contains('open')) placePanel();
    });
    document.addEventListener('mousedown', (e) => {
        if (panel.classList.contains('open') && !panel.contains(e.target) && e.target !== gear) closePanel();
    }, true);
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && panel.classList.contains('open')) {
            e.stopPropagation();
            closePanel();
        }
    }, true);
    // Przycisk w karcie HUD-u (a gdyby jej nie było — pod górną belką).
    const ensureGear = () => {
        if (!document.body) return;
        if (panel.parentNode !== document.body) document.body.appendChild(panel);
        const wrap = document.querySelector('.classic-interface .right-column.main-column .character_wrapper');
        const host = wrap || document.querySelector('.layer.interface-layer .positioner.top');
        if (host && gear.parentNode !== host) {
            host.appendChild(gear);
            if (panel.classList.contains('open')) placePanel();
        }
    };

    // Dokłada elementy motywu do interfejsu gry. Gra i dodatki rysują go dopiero po starcie skryptu,
    // więc przez pierwsze 5 s sprawdzamy co sekundę, potem timer się wyłącza; potem tylko przy włączeniu motywu.
    const setup = () => {
        if (!root.hasAttribute('data-mcl')) return;
        markWidgets();
        ensureBarTabs();
        ensureGear();
    };
    let ticks = 0;
    const boot = setInterval(() => {
        setup();
        if (++ticks >= 5) clearInterval(boot);
    }, 1000);

    window.addEventListener('keydown', (e) => {
        // AltGr na Windowsie to Ctrl+Alt: nie przechwytujemy polskich znaków.
        if (!e.altKey || e.shiftKey || e.ctrlKey || e.metaKey || e.code !== 'KeyK') return;
        e.preventDefault();
        e.stopPropagation();
        setEnabled(!root.hasAttribute('data-mcl'));
    }, true);
})();


