// ==UserScript==
// @name         Margonem – Dark UI
// @namespace    http://tampermonkey.net/
// @version      9.14
// @description  Ciemny motyw w stylu taktycznym: czarne panele, ostre rogi, cienkie ramki, akcent do wyboru; układ gry bez zmian. Alt+K włącza/wyłącza. Zakładki na belkach przypinają je albo chowają; ikona suwaków w HUD-zie otwiera ustawienia.
// @updateURL    https://margonem.vercel.app/thema-dark.user.js
// @downloadURL  https://margonem.vercel.app/thema-dark.user.js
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
    // body:not(.mcl-x) pasuje do każdego <body> i daje wagę jednej klasy (bez zależności od klas dodawanych przez dodatki).
    const B = 'body:not(.mcl-x)';
    const P = `html[data-mcl="1"] ${B}`;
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
    const TA = `html[data-mcl="1"][data-mcl-top="auto"] ${B}`;
    const BA = `html[data-mcl="1"][data-mcl-bottom="auto"] ${B}`;
    const SLIDERS_ICON = svg("<path d='M2 4.5h10M2 9.5h10' stroke='white' stroke-opacity='.8' stroke-width='1.4' stroke-linecap='round'/><circle cx='5' cy='4.5' r='1.9' fill='%2316171b' stroke='white' stroke-opacity='.8' stroke-width='1.4'/><circle cx='9' cy='9.5' r='1.9' fill='%2316171b' stroke='white' stroke-opacity='.8' stroke-width='1.4'/>", 14);
    const SEARCH_ICON = svg("<circle cx='10.5' cy='10.5' r='6' fill='none' stroke='white' stroke-opacity='.55' stroke-width='2'/><path d='M15 15l5 5' stroke='white' stroke-opacity='.55' stroke-width='2' stroke-linecap='round'/>");

    // Atrybuty bar-percent 0–30 (mało życia).
    const LOW_HP = Array.from({ length: 31 }, (_, i) => `[bar-percent="${i}"]`).join(', ');

    const CSS = `
html[data-mcl="1"] {
    /* Styl taktyczny (jak menu nowoczesnych gier akcji): prawie czarne, neutralne panele, ostre rogi, cienkie ramki
       1 px i jeden mocny kolor akcentu. Rama interfejsu (kolumny i belki) to jeden pełny kolor. */
    --g-chrome: #0f1011;
    --g-chrome-2: #17181a;
    /* Okna w pełni kryjące: półprzezroczyste okno nad mapą trzeba mieszać z nią co klatkę (zwłaszcza bez akceleracji GPU). */
    --g-glass: #121315;
    --g-glass-strong: #0e0f11;
    --g-fill: rgba(255, 255, 255, .045);
    --g-fill-2: rgba(255, 255, 255, .08);
    --g-fill-3: rgba(255, 255, 255, .13);
    --g-well: rgba(0, 0, 0, .45);
    --g-edge: rgba(255, 255, 255, .14);
    --g-edge-strong: rgba(255, 255, 255, .26);
    --g-hairline: rgba(255, 255, 255, .08);
    --g-text: #e9e9e6;
    --g-muted: #9d9fa3;
    --g-faint: #696b70;
    /* Akcent (żółty albo zielony, wybór w panelu motywu: skrypt nadpisuje --g-accent na <html>). Tekst na tle akcentu ciemny. */
    --g-accent: #f2b705;
    --g-on-accent: #101010;
    --g-accent-soft: color-mix(in srgb, var(--g-accent) 22%, transparent);
    --g-accent-line: color-mix(in srgb, var(--g-accent) 60%, transparent);
    /* Czcionka gry: szersza systemowa zawijała napisy, bo gra liczy szerokości okien pod Arimo. */
    --g-font: Arimo, Calibri, Segoe, "Segoe UI", Optima, Arial, sans-serif;
    /* Ostre rogi: skala 2 / 2 / 3 / 4 px, mnożona przez --g-rk (ustawienie „Zaokrąglenia” w panelu). */
    --g-rk: 1;
    --g-r-xs: calc(2px * var(--g-rk));
    --g-r-sm: calc(2px * var(--g-rk));
    --g-r: calc(3px * var(--g-rk));
    --g-r-lg: calc(4px * var(--g-rk));
    --g-shadow: 0 0 #0000;
    /* Ramka okien nad mapą: jasna krawędź w środku i ciemny pierścień na zewnątrz, widoczna na jasnej i ciemnej mapie. */
    --g-ring: 0 0 0 1px rgba(0, 0, 0, .85);
    /* Głębia: światło pada z góry. Wypukłe elementy mają jaśniejszą górę i cień pod spodem, wklęsłe cień w środku. */
    /* Wydajność: płasko. Gradienty i stosy cieni na przyciskach, widgetach i slotach przeglądarka maluje od nowa
       przy każdej zmianie w nich (cooldowny, liczniki, timery), więc zostaje jeden kolor i jedna linia 1 px. */
    --g-raise: none;
    --g-bevel: 0 0 #0000;
    --g-drop: 0 0 #0000;
    --g-sunk: inset 0 0 0 1px rgba(255, 255, 255, .1);
    --g-sheen: none;
    /* Cienkie szkło (małe pływające panele): odblask u góry i jasny brzeg. */
    --g-glass-thin: #151618;
    --g-glare: none;
    --g-glass-edge: inset 0 0 0 1px rgba(255, 255, 255, .13);
    /* Karta w kolumnie: szkło i ramka jak w oknach (jasna krawędź, ciemny pierścień, cień). */
    --g-card-bg: var(--g-glass-strong);
    --g-card-edge: inset 0 0 0 1px var(--g-edge-strong);
    /* Odblask górnej krawędzi w kolorze akcentu. */
    --g-glint: none;
}

/* Wydajność: bez rozmytych cieni, animacji, przejść i filtrów (gra rysuje mapę co klatkę, a każdy taki efekt
   nad nią lub w oknach przeglądarka musi przeliczać od nowa). Głębia tylko z ramek 1 px. */

/* Zaznaczenie tekstu i kursor w polach w kolorze akcentu. */
${P} ::selection { background: var(--g-accent-soft); color: #fff; }
${P} :is(input, textarea) { caret-color: var(--g-accent); }

/* ================= kolumny i belki ================= */
/* Tło wokół okna gry (.window-mode-background-layer, wybierane w ustawieniach gry) zostaje z gry. */

/* Tryb okienkowy (ustawienia gry: rozmiar okna): gra daje warstwie interfejsu obramowanie 7 px z grafiką ramki.
   Zamiast grafiki ramka w stylu motywu: cieńszy (3 px) ciemny pas z jasną linią i ciemnym pierścieniem od strony tła.
   Na pełnym ekranie gra nie daje obramowania (styl none, więc szerokość nie działa), a pierścień wypada poza ekran. */
${L} {
    border-image: none !important;
    border-width: 3px !important;
    border-color: #1b1c1f !important;
    box-shadow: 0 0 0 1px var(--g-edge-strong), 0 0 0 2px rgba(0, 0, 0, .85) !important;
}
${L} .main-column,
${L} .main-column .border,
${P} .right-column-background {
    border-image: none !important;
    border-color: transparent !important;
    background: var(--g-chrome) !important;
}
/* Krawędź kolumn i belek od strony mapy: 1 px światła, bez rozmytego cienia na mapę (mapa przerysowuje się co klatkę). */
${L} .main-column.left-column { box-shadow: inset -1px 0 0 rgba(255, 255, 255, .07) !important; }
${L} .main-column.right-column { box-shadow: inset 1px 0 0 rgba(255, 255, 255, .07) !important; }

/* Górna i dolna belka: ten sam grafit co kolumny, od mapy oddzielony jedną cienką linią. */
${L} .positioner.top .bg,
${L} .positioner.bottom .bg { background: var(--g-chrome) !important; }
${L} .positioner.top .bg { box-shadow: inset 0 -1px 0 rgba(255, 255, 255, .06) !important; }
${L} .positioner.bottom .bg { box-shadow: inset 0 1px 0 rgba(255, 255, 255, .08) !important; }
/* Występ pod dodatkowym (drugim) rzędem widgetów. Grafika gry ma stałe pole 437×109 px, większe niż sam występ,
   więc ją chowamy i rysujemy występ od paska widgetów: tuż nad nim, do krawędzi ekranu, w dół do belki
   (pasek stoi 50 px nad dołem, belka ma 60 px), z zaokrąglonym rogiem i wklęsłym przejściem w belkę jak w grze.
   Tylko gdy w pasku jest jakiś widget: atrybut data-mcl-w ustawia skrypt, bo selektor „ma dziecko” Chromium
   (Chrome, Opera, Brave) sprawdza od nowa przy każdej zmianie w pasku. Pozycje widgetów się nie zmieniają. */
${L} .positioner.bottom :is(.bg-additional-widget-left, .bg-additional-widget-right) { background: none !important; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)[data-mcl-w="1"] { isolation: isolate; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)[data-mcl-w="1"]::before,
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)[data-mcl-w="1"]::after {
    content: "";
    position: absolute;
    z-index: -1;
    pointer-events: none;
}
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)[data-mcl-w="1"]::before {
    top: -6px;
    bottom: -10px;
    background: var(--g-chrome);
}
${L} .main-buttons-container.bottom-left-additional[data-mcl-w="1"]::before { left: -3px; right: -6px; border-top-right-radius: 14px; }
${L} .main-buttons-container.bottom-right-additional[data-mcl-w="1"]::before { right: -3px; left: -6px; border-top-left-radius: 14px; }
${L} .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)[data-mcl-w="1"]::after { bottom: -10px; width: 14px; height: 14px; }
${L} .main-buttons-container.bottom-left-additional[data-mcl-w="1"]::after {
    left: calc(100% + 6px);
    background: radial-gradient(circle at 100% 0, transparent 13.5px, var(--g-chrome) 14px);
}
${L} .main-buttons-container.bottom-right-additional[data-mcl-w="1"]::after {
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
${P} .btn-min:not(.disabled):hover { background: var(--g-accent) !important; color: var(--g-on-accent) !important; }

/* ================= HUD w prawej kolumnie ================= */
/* Nad ekwipunkiem, w kafelkach:  [nick][świat] / [HP, doświadczenie] / ● [mapa][współrzędne] / [złoto][smocze łzy][ping].
   Gra ma te elementy w prawej kolumnie także w układzie klasycznym (aktualizuje je), tylko ukryte; pokazujemy je
   i przesuwamy resztę kolumny o wysokość karty (120 px). Ping dokłada skrypt (.mcl-ping). Środkowy HUD gry
   chowamy (pojemnik zostaje dla dodatków). */
${P} .layer.interface-layer .positioner.top .hud-container { background: none !important; box-shadow: none !important; }
${P} .layer.interface-layer .positioner.top .hud-container > :is(.btn-min, .map_ball, .hero-data, .map-data, .world-name, .gold-tip, .credits-tip,
    .herogold, .herogold-difference, .herocredits, .herocredits-difference) { display: none !important; }

/* Karty statystyk i torby: szkło z ramką i zaokrągleniem jak w oknach. */
${P} .main-column :is(.stats-wrapper, .inventory-grid-bg) {
    background: var(--g-card-bg) !important;
    border-color: transparent !important;
    border-radius: var(--g-r-lg) !important;
    box-shadow: var(--g-card-edge) !important;
    outline: none !important;
}
/* Torba bez zaokrągleń: przedmioty w rogach siatki dochodzą do samej krawędzi. */
${P} .main-column .inventory-grid-bg { border-radius: 0 !important; }
${P} .main-column .inventory-grid-bg .interface-element-item-slot-grid-stretch {
    background:
        linear-gradient(90deg, transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px,
        linear-gradient(transparent 32px, var(--g-hairline) 32px) 0 0 / 33px 33px !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper :is(.hero-name-light-mode, .location-wrapper-light-mode,
    .world-wrapper-light-mode, .location-cords-light-mode, .progress-bars-light-mode, .stats-light-mode, .mcl-ping) {
    display: block;
    position: absolute;
    box-sizing: border-box;
    left: 17px;
    z-index: 2;
    background: none !important;
    box-shadow: none !important;
    outline: none !important;
}
/* HUD jako lista bez kafli: sam tekst na tle kolumny, cienkie paski z etykietą z lewej i wartością z prawej,
   jedna linia oddziela paski od informacji. Kolumny jak karta statystyk i torba (17–251 px):
   lewa 176 px, prawa 54 px wyrównana do prawej krawędzi. */
${P} .classic-interface .right-column.main-column .character_wrapper :is(.location-wrapper-border, .world-wrapper-border, .stats-border) {
    background: none !important;
    box-shadow: none !important;
}
/* Rząd 1: nick (duży i gruby: gracze mają po kilka postaci i muszą od razu widzieć, na której są), poziom przygaszony,
   świat zielonym tekstem przy prawej krawędzi. */
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode { top: 4px; width: 156px; height: 22px; padding: 0; color: #fff; font-size: 15px; font-weight: 800; line-height: 22px; overflow: hidden; text-shadow: 0 1px 0 rgba(0, 0, 0, .8); }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name { display: flex; align-items: baseline; gap: 5px; overflow: hidden; }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name-nick { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${P} .classic-interface .right-column.main-column .character_wrapper .hero-name-light-mode .hero-name-suffix { flex-shrink: 0; white-space: nowrap; color: var(--g-muted); font-size: 11px; font-weight: 500; }
${P} .classic-interface .right-column.main-column .character_wrapper .world-wrapper-light-mode { top: 4px; left: 197px; width: 54px; height: 22px; }
${P} .classic-interface .right-column.main-column .character_wrapper .world-wrapper-light-mode .world-name { position: absolute; inset: 0; width: auto; color: #30d158; font-size: 10px; font-weight: 700; line-height: 22px; text-transform: uppercase; letter-spacing: .5px; text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Rząd 2: paski. Wiersz 14 px: etykieta (30 px), tor paska 8 px, wartość (54 px, do prawej). Wypełnienie gry ma szerokość
   w procentach rodzica, więc tor to pole treści paska (odstępy po bokach robią miejsce na etykietę i wartość). */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode { top: 30px; width: 234px; height: 30px; display: flex; flex-direction: column; justify-content: center; gap: 2px; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode::after { content: ""; position: absolute; left: 0; right: 0; bottom: -3px; height: 1px; background: var(--g-hairline); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode {
    position: relative;
    top: 0;
    left: 0;
    box-sizing: border-box;
    width: 100%;
    height: 14px;
    margin: 0;
    padding: 3px 58px 3px 30px;
    border-radius: 0;
    background: var(--g-track, rgba(255, 255, 255, .08)) content-box !important;
    box-shadow: none !important;
}
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .inner { height: 100%; border: 0 !important; border-radius: 0; box-shadow: none; background: var(--g-bar) !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode::before {
    position: absolute;
    top: 0;
    left: 0;
    color: var(--g-muted);
    font-size: 10px;
    font-weight: 700;
    line-height: 14px;
    letter-spacing: .5px;
}
/* Delikatna ramka 1 px wokół toru paska, w kolorze paska (nad wypełnieniem, więc widać ją też przy pełnym pasku). */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode::after { content: ""; position: absolute; top: 3px; bottom: 3px; left: 30px; right: 58px; box-shadow: inset 0 0 0 1px var(--g-frame, transparent); pointer-events: none; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-hp-progress-bar { --g-bar: #d42033; --g-track: rgba(212, 32, 51, .18); --g-frame: rgba(212, 32, 51, .45); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-hp-progress-bar::before { content: "HP"; }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar { --g-bar: #d8941f; --g-track: rgba(216, 148, 31, .16); --g-frame: rgba(216, 148, 31, .45); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar::before { content: "EXP"; }
/* Wyczerpanie (gra dodaje klasę noexp): pasek doświadczenia szary. */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-exp-progress-bar.noexp { --g-bar: #6b6c72; --g-track: rgba(255, 255, 255, .08); --g-frame: rgba(255, 255, 255, .18); }
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-progress-bar-light-mode .value {
    top: 0;
    left: auto;
    right: 0;
    width: 56px;
    color: var(--g-text);
    font-size: 11px !important;
    font-weight: 700;
    line-height: 14px !important;
    text-align: right;
    text-shadow: none !important;
    font-variant-numeric: tabular-nums;
}
/* Mało życia (≤ 30%, jak kula HP w grze, którą chowamy): mruga tor paska i etykieta (przy 0 HP wypełnienie ma szerokość 0,
   więc mrugać musi tor). Gra wpisuje procent w atrybut bar-percent wypełnienia; nakładka to jego ::after ustawiony
   względem paska (wypełnienie nie jest pozycjonowane). Animowana tylko przezroczystość. */
${P} .classic-interface .right-column.main-column .character_wrapper .progress-bars-light-mode .hero-hp-progress-bar .inner:is(${LOW_HP})::after {
    content: "";
    position: absolute;
    top: 1px;
    bottom: 1px;
    left: 30px;
    right: 58px;
    background: rgba(255, 69, 58, .35);
    box-shadow: 0 0 0 1px #ff453a;
    pointer-events: none;
    animation: mcl-hp-low 2s ease-in-out infinite;
}
@keyframes mcl-hp-low { 50% { opacity: 0; } }
/* Rząd 3: status PvP (kropka), mapa i współrzędne (gra rysuje je na kanwie 40×13) w jednej ramce na całą szerokość:
   ramka jest na mapie, współrzędne leżą w jej prawej części (nazwa mapy kończy się przed nimi). */
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode { top: 66px; width: 234px; height: 18px; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball { position: absolute; top: 5px; left: 7px; width: 8px; height: 8px; border-radius: 50%; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.green { background: #30d158; box-shadow: none; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.yellow { background: #ffd60a; box-shadow: none; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.orange { background: #ff9f0a; box-shadow: none; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .map-ball.red { background: #ff453a; box-shadow: none; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-wrapper-light-mode .location-name { position: absolute; top: 0; left: 20px; right: 60px; width: auto; color: var(--g-text); font-size: 11px; font-weight: 400; line-height: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-cords-light-mode { top: 66px; left: 197px; right: auto; width: 54px; height: 18px; padding: 2px 7px; }
${P} .classic-interface .right-column.main-column .character_wrapper .location-cords-light-mode canvas { display: block; margin: 0 auto; }
/* Rząd 4: złoto, smocze łzy (z listy statystyk trybu lekkiego; reszta listy schowana) i ping, sam tekst. */
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode { top: 86px; width: 176px; height: 18px; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode :is(.stats-button, .stats-list-line, .stats-list li:not(.gold-currency, .sl-currency)) { display: none !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list { position: static; display: flex; gap: 4px; width: 100%; height: 18px; margin: 0; padding: 0; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list li { flex: 0 0 auto; height: 18px; margin: 0 !important; padding: 0 6px !important; display: flex; align-items: center; justify-content: center; background: none !important; box-shadow: none !important; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .stats-list li.gold-currency { flex: 1 1 auto; }
${P} .classic-interface .right-column.main-column .character_wrapper .mcl-ping { top: 86px; left: 197px; width: 54px; height: 18px; display: flex !important; align-items: center; justify-content: center; gap: 5px; color: var(--g-muted); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
${P} .classic-interface .right-column.main-column .character_wrapper .mcl-ping::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--g-ping, #63646c); }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-light-mode .cost-component .amount { color: #f5c542; font-size: 11px; font-weight: 400; font-variant-numeric: tabular-nums; }
/* Rzędy 3 i 4 w delikatnych ramkach 1 px (bez tła), jak tor pasków. */
${P} .classic-interface .right-column.main-column .character_wrapper :is(.location-wrapper-light-mode, .mcl-ping, .stats-light-mode .stats-list li) { border-radius: var(--g-r-xs); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .1) !important; }
/* Ekwipunek: gra rysuje pod slotami obwódkę w kształcie krzyża z 4 warstw (od zewnątrz: ciemna, szara, jasnoszara,
   ciemne wypełnienie). Przemalowujemy je na kolory motywu: ciemny pierścień, cienka ramka jak w kartach, tło karty. */
${P} :is(.interface-element-equipment, .interface-element-equipment-with-additional-bag) .equipment-wrapper-outline .equipment-outline-1 { background: rgba(0, 0, 0, .85) !important; }
${P} :is(.interface-element-equipment, .interface-element-equipment-with-additional-bag) .equipment-wrapper-outline .equipment-outline-2 { background: var(--g-edge-strong) !important; }
${P} :is(.interface-element-equipment, .interface-element-equipment-with-additional-bag) .equipment-wrapper-outline :is(.equipment-outline-3, .equipment-outline-4) { background: var(--g-card-bg) !important; }
/* Reszta kolumny niżej o wysokość karty (100 px), ciasno pod rzędem złota. Statystyki 4 px bliżej ekwipunku
   (szersze o tyle samo, prawa krawędź bez zmian). */
${P} .classic-interface .right-column.main-column .character_wrapper .equipment-wrapper { top: 116px; }
${P} .classic-interface .right-column.main-column .character_wrapper .stats-wrapper { top: 112px; left: 124px; width: 127px; }
${P} .classic-interface .right-column.main-column .character_wrapper .builds-interface { top: 120px; }
${P} .classic-interface .right-column.main-column .character_wrapper .pvp-btn { top: 222px; }
${P} .classic-interface .right-column.main-column .inventory_wrapper { top: 300px; }
${P} .classic-interface .right-column.main-column .inner-wrapper .bottom-wrapper { top: 506px; }
/* Ping pokazujemy tylko z motywem. */
.mcl-ping { display: none; }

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
}
${P} .mcl-gear:hover,
${P} .mcl-gear.open { opacity: 1; background-color: var(--g-fill-2); }
${P} .character_wrapper > .mcl-gear { top: 7px; left: 177px; width: 16px; height: 16px; border-radius: var(--g-r-xs); }
${P} .layer.interface-layer .positioner.top > .mcl-gear {
    top: 100%;
    left: 50%;
    margin-left: 26px;
    width: 26px;
    height: 14px;
    border-radius: 0 0 var(--g-r-sm) var(--g-r-sm);
    background-color: var(--g-chrome);
    box-shadow: 0 0 0 1px var(--g-hairline);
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
    background: var(--g-glare), var(--g-glass-strong);
    border-radius: var(--g-r-lg);
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow);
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
/* Ping jest w prawej kolumnie. */
${P} .bottom-panel-of-bottom-positioner .lagmeter { display: none !important; }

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
    box-shadow: 0 0 0 1px var(--g-hairline);
    opacity: 0;
}
/* Zakładka niewidoczna, dopóki kursor nie jest nad belką (albo nad nią samą, albo nad pasem krawędzi schowanej belki). */
${P} .layer.interface-layer .positioner:hover > .mcl-bar-tab { opacity: .8; }
${P} .layer.interface-layer .positioner > .mcl-bar-tab:hover { opacity: 1; }
${P} .layer.interface-layer .positioner.top .mcl-bar-tab { top: 100%; border-radius: 0 0 var(--g-r-sm) var(--g-r-sm); }
${P} .layer.interface-layer .positioner.bottom .mcl-bar-tab { bottom: 60px; border-radius: var(--g-r-sm) var(--g-r-sm) 0 0; background-image: ${CHEVRON_DOWN}; }
/* Schowana: strzałka pokazuje kierunek wysunięcia. */
${TA} .layer.interface-layer .positioner.top .mcl-bar-tab { background-image: ${CHEVRON_DOWN}; }
${BA} .layer.interface-layer .positioner.bottom .mcl-bar-tab { bottom: 0; background-image: ${CHEVRON_UP}; }

/* Górna schowana: belka poza ekranem, mapa i kolumny od samej góry. */
${TA} :is(.game-layer, .echh-layer) { top: 0 !important; }
${TA} .layer.interface-layer .main-column { top: 0 !important; }
${TA} .layer.interface-layer .positioner.top { translate: 0 -64px; transition: translate .2s ease .35s; }
${TA} .layer.interface-layer .positioner.top:hover { translate: 0 0; transition-delay: 0s; }
/* Pas 8 px na całej szerokości górnej krawędzi ekranu (pod schowaną belką): wysuwa belkę z każdego miejsca, nie tylko z zakładki. */
${TA} .layer.interface-layer .positioner.top > .mcl-bar-edge { display: block; position: absolute; left: 0; right: 0; top: 100%; height: 8px; z-index: 4; }
/* Dolna schowana: przesuwamy o wysokość belki (60 px, w Thema SI +10 px na przyciętą ramkę jak u górnej), żeby to, co stoi nad belką
   (np. powiadomienie o nowej poczcie), zjechało razem z nią do dołu, a nie znikało. Wszystko z belki oprócz okna walki i dialogu z NPC (też siedzą w dolnej belce;
   dialog gra centruje przez translate: -50%, więc nasz translate by go przesunął). */
${BA} :is(.game-layer, .echh-layer) { bottom: 0 !important; }
${BA} .layer.interface-layer .main-column { bottom: 0 !important; }
${BA} .layer.interface-layer .positioner.bottom > :not(.battle-controller, .dialogue-window, .mcl-bar-tab, .mcl-bar-edge) { translate: 0 60px; transition: translate .2s ease .35s; }
/* Schowana belka nie łapie kursora całym swoim prostokątem (zostawał nad dołem mapy i wysuwał belkę za wcześnie):
   wysuwa ją tylko pas 8 px na samej krawędzi ekranu i zakładka. Elementy belki dalej reagują na kursor. */
.mcl-bar-edge { display: none; }
${BA} .layer.interface-layer .positioner.bottom { pointer-events: none !important; }
${BA} .layer.interface-layer .positioner.bottom > :not(.bg-additional-widget-left, .bg-additional-widget-right) { pointer-events: auto; }
${BA} .layer.interface-layer .positioner.bottom > .mcl-bar-edge { display: block; position: absolute; left: 0; right: 0; bottom: 0; z-index: 4; height: 8px; }
/* Najechanie na dialog albo okno walki (dzieci belki) nie wysuwa belki. Atrybut data-mcl-hot ustawia skrypt:
   selektor „ma najechane dziecko” Chromium sprawdza przy każdej zmianie elementu pod kursorem w całej grze. */
${BA} .layer.interface-layer .positioner.bottom[data-mcl-hot] > :not(.battle-controller, .dialogue-window, .mcl-bar-tab, .mcl-bar-edge) { translate: 0 0; transition-delay: 0s; }
/* Tryb edycji widgetów: obie belki zawsze wysunięte, żeby było widać i przeciągać widgety. */
${TA} .layer.interface-layer.widget-edit-mode .positioner.top,
${BA} .layer.interface-layer.widget-edit-mode .positioner.bottom > :not(.battle-controller, .dialogue-window, .mcl-bar-tab, .mcl-bar-edge) { translate: 0 0 !important; transition-delay: 0s !important; }
/* Okno walki stoi w grze 45 px nad dołem (nachodzi na belkę); bez belki wisiałoby nad mapą, więc dosuwamy je do krawędzi ekranu. */
${BA} .layer.interface-layer .positioner.bottom > .battle-controller { bottom: 0 !important; }

/* ================= czat (tylko kontener gry) ================= */
${P} .new-chat-window { background: var(--g-chrome) !important; color: var(--g-text) !important; }
${P} .new-chat-window .chat-message-wrapper { border-color: var(--g-hairline) !important; box-shadow: none !important; }
/* Przewijana lista wiadomości z pełnym tłem (jak dziennik walki), a bez pasków co drugą wiadomość: gra usuwa
   najstarszą wiadomość przy każdej nowej, więc „co druga” przestawiała się w całym czacie i Chromium malował go od nowa. */
${P} .new-chat-window .chat-message-wrapper .scroll-pane { background: var(--g-chrome) !important; }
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
    box-shadow: inset 0 1px 0 rgba(0, 0, 0, .5);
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
    /* Pas tytułu (32 px) jaśniejszy od treści i oddzielony linią, jak nagłówki paneli w menu gier akcji. */
    background:
        linear-gradient(var(--g-edge), var(--g-edge)) 0 32px / 100% 1px no-repeat,
        linear-gradient(var(--g-fill-2), var(--g-fill-2)) 0 0 / 100% 32px no-repeat,
        var(--g-glass-strong) !important;
    background-origin: border-box !important;
    border-radius: var(--g-r-lg) !important;
    /* Krawędź jako obrys, nie cień inset: cień inset rysuje się przy wewnętrznej krawędzi obramowania,
       a okna mają przezroczyste obramowanie 20/32 px, więc wychodziła druga ramka wokół .content. */
    box-shadow: var(--g-ring) !important;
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
    text-transform: uppercase;
    letter-spacing: 1px;
    text-shadow: none !important;
}

/* Zamykanie jak w iOS: okrągły, szary przycisk z ✕. */
${P} ${W} .close-button-corner-decor { background: none !important; }
${P} .close-button-corner-decor .close-button {
    background: ${CLOSE_ICON} 50% 50% / 10px 10px no-repeat, var(--g-raise), var(--g-fill-2) !important;
    border-radius: var(--g-r-xs) !important;
    box-shadow: inset 0 0 0 1px var(--g-edge), var(--g-bevel), var(--g-drop) !important;
}
${P} .close-button-corner-decor .close-button:hover { background-color: #ff453a !important; }

/* Okna przezroczyste (Grupa, Kto tu jest, łupy): też szkło. */
${P} ${T} .border-image {
    border-image: none !important;
    background: var(--g-glare), var(--g-glass) !important;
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
${P} .divide-list-group .label { color: var(--g-muted) !important; font: 700 11px var(--g-font); text-transform: uppercase; letter-spacing: 1px; text-shadow: none; }
${P} .divide-list-group .amount { color: var(--g-faint) !important; }
${P} .one-item-on-divide-list { border-bottom-color: var(--g-hairline) !important; background: transparent; }
${P} .one-item-on-divide-list .name-wrapper { color: var(--g-text) !important; font-family: var(--g-font); }
${P} .one-item-on-divide-list:not(.disabled):not(.active):hover { background: var(--g-fill) !important; }
/* Wybrana pozycja: jaśniejszy wiersz z paskiem akcentu z lewej. */
${P} .one-item-on-divide-list.active { background: var(--g-fill-2) !important; box-shadow: inset 3px 0 0 var(--g-accent); }
${P} .one-item-on-divide-list.active .name-wrapper { color: var(--g-accent) !important; font-weight: 600; }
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
${P} .drop-down-menu-section .content-wrapper .item-category-wrapper .drop-down-menu-item.selected { background: var(--g-fill-2) !important; color: var(--g-accent) !important; box-shadow: inset 0 0 0 1px var(--g-accent-line) !important; }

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
${P} .interface-element-one-item-slot-2:hover { background: var(--g-fill-2) !important; box-shadow: inset 0 0 0 1px var(--g-accent) !important; }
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
}
${P} .tabs-nav .card:not(.disabled):not(.active):hover { background: var(--g-fill) !important; color: var(--g-text) !important; }
${P} .tabs-nav .card.active {
    background: var(--g-fill) !important;
    color: var(--g-accent) !important;
    font-weight: 700 !important;
    box-shadow: inset 0 -2px 0 var(--g-accent) !important;
}

/* ================= przyciski ================= */
/* Rozmiary zostają z gry; przycisk to „pigułka” na ciemnym spodzie (czytelna na jasnym tle), kolor wariantu jako odcień, połysk u góry. */
${P} .button {
    --g-btn: var(--g-fill-2);
    --g-btn-base: rgba(16, 17, 19, .92);
    border-color: transparent !important;
    box-shadow: inset 0 0 0 1px var(--g-edge), var(--g-bevel), var(--g-drop) !important;
    color: #fff !important;
}
${P} .button {
    background-image: linear-gradient(var(--g-btn), var(--g-btn)) !important;
    background-color: var(--g-btn-base) !important;
}
${P} .button { border-radius: var(--g-r-sm) !important; }
${P} .button::before { box-shadow: none !important; background: none !important; }
${P} .button .label { text-shadow: none !important; }

/* Zielony to w grze zwykły przycisk, więc jest neutralny; kolor dostają tylko przyciski, które coś znaczą. */
${P} .button.green { --g-btn: rgba(255, 255, 255, .06); }
${P} .button.red { --g-btn: rgba(232, 76, 76, .28); }
${P} .button.blue { --g-btn: rgba(70, 120, 190, .35); }
${P} .button:is(.purple, .violet, .blink-violet) { --g-btn: rgba(160, 110, 230, .3); }
${P} .button.orange { --g-btn: rgba(240, 160, 50, .28); }

${P} .button:not(.disabled):not(.no-hover):hover { background-color: var(--g-fill-3) !important; }
${P} .button:is(.active, .pressed, .is-active) { box-shadow: inset 0 0 0 1px var(--g-accent) !important; color: var(--g-accent) !important; }

/* Widgety: kolor i obwódka z motywu, ale background-image zostaje (gra i dodatki rysują w nim ikony). */
${P} .widget-button {
    background-color: #1a1b1d !important;
    border-color: transparent !important;
    border-radius: var(--g-r) !important;
    box-shadow: inset 0 0 0 1px var(--g-edge), var(--g-bevel), var(--g-drop) !important;
}
${P} .widget-button::before { box-shadow: none !important; }
/* Kolor gry (zielony, czerwony itd. i ciemny po najechaniu) to gradient w background-image: zdejmujemy go zawsze, tak że
   widget wygląda jak po najechaniu. Dodatki wpisują w background-image swoją ikonę (url) w atrybucie style, więc te zostają. */
${P} .widget-button:not([style*="url("]) { background-image: none !important; }
${P} .widget-button.red { background-color: #3a2427 !important; }
${P} .widget-button.blue { background-color: #232b3a !important; }
${P} .widget-button:is(.purple, .violet, .blink-violet) { background-color: #2f2639 !important; }
${P} .widget-button.orange { background-color: #3a3024 !important; }

${P} .widget-button.window-is-open { box-shadow: inset 0 0 0 1px var(--g-accent) !important; }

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
${P} .loot-window [data-state] .button-holder .button { opacity: .5; }
${P} .loot-window :is([data-state="want"] .button.want, [data-state="not"] .button.not, [data-state="must"] .button.must) { opacity: 1; box-shadow: inset 0 0 0 1.5px #fff !important; }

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
    box-shadow: inset 0 1px 0 rgba(0, 0, 0, .5) !important;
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
    background: var(--g-glare), var(--g-glass-thin) !important;
    border-radius: var(--g-r-sm) !important;
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow) !important;
}
${P} .scroll-wrapper.menu-wrapper .option {
    background: transparent !important;
    border-color: transparent !important;
    border-radius: var(--g-r-xs) !important;
    color: var(--g-text) !important;
    font-family: var(--g-font);
    text-shadow: 0 1px 0 rgba(0, 0, 0, .45);
}
${P} .scroll-wrapper.menu-wrapper .option:hover:not(.disabled) { background: var(--g-fill-3) !important; border-color: transparent !important; }
${P} .scroll-wrapper.menu-wrapper .option--red { color: #ff6961 !important; }
${P} .scroll-wrapper.menu-wrapper .option--red:hover:not(.disabled) { background: rgba(255, 69, 58, .16) !important; }
${P} .scroll-wrapper.menu-wrapper .option[blockclick=true] { background: transparent !important; color: var(--g-faint) !important; }

/* ================= dymki (kolor ramki = typ/rzadkość z gry, zostaje) ================= */
/* Obwódka 1 px: kolor rzadkości przedmiotu z gry (data-item-type), pozostałe dymki szara linia. */
${P} .tip-wrapper { border-radius: var(--g-r) !important; }
${P} .tip-wrapper:not(.own) { box-shadow: 0 0 0 1px var(--g-edge-strong) !important; }
${P} .tip-wrapper:is([data-item-type=heroic], [data-item-type=t-her]) { box-shadow: 0 0 0 1px #38b8eb !important; }
${P} .tip-wrapper:is([data-item-type=upgraded], [data-item-type=t-upgraded]) { box-shadow: 0 0 0 1px #ff59af !important; }
${P} .tip-wrapper:is([data-item-type=unique], [data-item-type=elite], [data-item-type=t-elite], [data-item-type=t-uniupg]) { box-shadow: 0 0 0 1px #fffb00 !important; }
${P} .tip-wrapper:is([data-item-type=legendary], [data-item-type=t-leg]) { box-shadow: 0 0 0 1px #ff8400 !important; }
${P} .tip-wrapper:is([data-item-type=artefact], [data-item-type=t-art]) { box-shadow: 0 0 0 1px #e84646 !important; }
/* Dymki (opisy przedmiotów i inne) lekko przezroczyste: widać, co jest pod spodem. Dymek jest mały i znika po
   zjechaniu kursorem, więc mieszanie z mapą nie kosztuje tyle, co przy oknach. */
${P} .tip-wrapper .content {
    box-shadow: none !important;
    background: rgba(14, 15, 17, .9) !important;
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
    background: var(--g-glare), var(--g-glass-thin) !important;
    border-radius: var(--g-r) !important;
    box-shadow: var(--g-glass-edge), var(--g-ring), var(--g-shadow) !important;
}
/* Menu ma w grze stałą maks. szerokość (140 px): odstępy, obramowania i czcionka zostają z gry, inaczej tekst się zawija. */
${P} .popup-menu__header { color: #fff !important; font-weight: 600; text-shadow: 0 1px 0 rgba(0, 0, 0, .45); }
${P} .popup-menu .scroll-wrapper { border-top-color: rgba(255, 255, 255, .16) !important; }
${P} .popup-menu .menu-item {
    background: transparent !important;
    border-color: transparent !important;
    border-radius: var(--g-r-sm) !important;
    color: var(--g-text) !important;
    /* Tekst na przezroczystym tle: lekki cień, żeby był czytelny nad jasną mapą. */
    text-shadow: 0 1px 0 rgba(0, 0, 0, .45);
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
    border-radius: var(--g-r-lg) !important;
    /* Obramowanie okna walki to 32/20 px, więc krawędź jako obrys (cień inset wychodził w środku okna).
       Bez rozmytego cienia: okno walki stoi nad mapą i przerysowuje się co turę. */
    box-shadow: var(--g-ring) !important;
    outline: 1px solid var(--g-edge-strong) !important;
    outline-offset: -1px;
}
${P} .battle-controller .graphics .column-separator { background: var(--g-hairline) !important; }
${P} .battle-controller :is(.pool-timer-wrapper, .battle-watch, .nick, .level) { color: var(--g-text) !important; text-shadow: none !important; }
/* Pola z przewijaniem (dziennik walki, listy walczących) mają pełny kolor tła okna, nie przezroczysty: tylko wtedy
   Chromium (Chrome, Opera, Brave) przewija je bez przemalowywania całej zawartości przy każdym nowym wpisie,
   zwłaszcza na zwykłych monitorach (bez skalowania). Kolor ten sam co tło okna walki, więc wygląd się nie zmienia. */
${P} .battle-controller .battle-content :is(.left-column, .right-column) .scroll-pane { background: var(--g-glass-strong) !important; }
${P} .battle-msg { border-bottom-color: var(--g-hairline) !important; }
/* Kolory wpisów w dzienniku walki jednolite (bez gradientu w każdym wpisie). */
${P} .battle-msg.attack { background: rgba(48, 209, 88, .1) !important; }
${P} .battle-msg.attack2 { background: rgba(255, 69, 58, .11) !important; }
${P} .battle-msg.neu { background: rgba(255, 159, 10, .09) !important; }
${P} .battle-msg.txt { background: transparent !important; color: var(--g-text) !important; }
${P} .turn-prediction__item:first-child { border-color: var(--g-accent) !important; border-radius: var(--g-r-sm) !important; background: var(--g-accent-soft); }
${P} .turn-prediction__item:not(:first-child)::after { background: var(--g-hairline) !important; }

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
            // Cienki pas na całej szerokości krawędzi ekranu: wysuwa schowaną belkę (dolnej sam prostokąt belki już nie,
            // a górna jest poza ekranem, więc bez pasa łapała kursor tylko zakładka na środku).
            const edge = document.createElement('div');
            edge.className = 'mcl-bar-edge';
            pos.appendChild(edge);
            if (bar === 'bottom') watchBottomHover(pos);
        });
    };
    // Dolna chowana belka wysuwa się po najechaniu, ale nie nad oknem walki i dialogiem z NPC (też siedzą w belce).
    // mouseover/mouseout lecą tylko przy zmianie elementu pod kursorem, a atrybut zmieniamy tylko przy zmianie stanu.
    const watchBottomHover = (pos) => {
        const setHot = (on) => {
            if (on !== pos.hasAttribute('data-mcl-hot')) pos.toggleAttribute('data-mcl-hot', on);
        };
        pos.addEventListener('mouseover', (e) => {
            const skip = e.target.closest('.battle-controller, .dialogue-window');
            setHot(!(skip && skip.parentNode === pos));
        });
        pos.addEventListener('mouseout', (e) => {
            if (!pos.contains(e.relatedTarget)) setHot(false);
        });
    };
    // Występ pod drugim rzędem widgetów: data-mcl-w="1", gdy w pasku jest widget (sprawdzane raz na sekundę).
    const markWidgetRows = () => document.querySelectorAll('.layer.interface-layer .main-buttons-container:is(.bottom-left-additional, .bottom-right-additional)').forEach((c) => {
        const v = c.querySelector('.widget-button') ? '1' : '0';
        if (c.dataset.mclW !== v) c.dataset.mclW = v;
    });
    // Gra liczy rozmiar mapy przy starcie; gdy belki są schowane, przeliczamy go raz po załadowaniu.
    window.addEventListener('load', () => setTimeout(relayout, 1500));

    // ===== ustawienia (panel) =====
    const KEY_ACCENT = 'mcl_accent';
    const ACCENTS = [['#f2b705', 'Żółty'], ['#8fd14f', 'Zielony'], ['#e9e9e6', 'Biały']];
    const applyAccent = (c) => root.style.setProperty('--g-accent', c);
    applyAccent(read(KEY_ACCENT, '#f2b705'));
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
        panel.innerHTML = '<div class="mcl-p-title">Dark UI</div>'
            + row('Akcent', seg('accent', read(KEY_ACCENT, '#f2b705'), ACCENTS))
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
        else if (k === 'accent') { write(KEY_ACCENT, v); applyAccent(v); renderPanel(); }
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

    // Dokłada elementy motywu do interfejsu gry. Gra i dodatki rysują go dopiero po załadowaniu (ekran ładowania trwa
    // różnie długo), więc sprawdzamy co sekundę i liczymy 5 s dopiero od pojawienia się interfejsu gry; potem timer się
    // wyłącza, a dalej tylko przy włączeniu motywu.
    const setup = () => {
        if (!root.hasAttribute('data-mcl')) return;
        markWidgetRows();
        ensureBarTabs();
        ensureGear();
    };
    let ticks = 0;
    // Ping w HUD-zie prawej kolumny (zamiast wskaźnika na dole): wartość w ms i kolor wg poziomu opóźnienia gry (0–5).
    // Raz na sekundę (przy okazji pasek widgetów); DOM zmieniamy tylko, gdy wartość się zmieni.
    const PING_COLORS = ['#30d158', '#30d158', '#ffd60a', '#ffd60a', '#ff453a', '#ff453a'];
    const ping = document.createElement('div');
    ping.className = 'mcl-ping';
    let pingColor = '';
    setInterval(() => {
        const E = window.Engine;
        if (!root.hasAttribute('data-mcl')) return;
        markWidgetRows();
        if (!E || !E.getClientLagVal) return;
        if (!ping.isConnected) {
            const wrap = document.querySelector('.right-column.main-column .character_wrapper');
            if (!wrap) return;
            wrap.appendChild(ping);
        }
        const ms = E.getClientLagVal();
        const text = Number.isFinite(ms) ? `${ms} ms` : '–';
        if (ping.textContent !== text) ping.textContent = text;
        const color = PING_COLORS[Math.max(0, Math.min(5, E.lag | 0))];
        if (color !== pingColor) ping.style.setProperty('--g-ping', pingColor = color);
    }, 1000);

    const boot = setInterval(() => {
        if (!document.querySelector('.layer.interface-layer .positioner.bottom')) return;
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


