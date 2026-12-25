// Buduje bundle hubów, zaciemnione:
//   public/hub-builds/hub.js     ← /hub.js, loader public/hub.user.js: panel + dodatki
//   public/hub-builds/hub-dev.js ← /hub.js?mode=dev: to samo + dodatki z `dev: true`
//   public/hidden-builds/hidden.js     ← /hidden.js, loader public/hidden.user.js: panel ukrytych dodatków z logowaniem Discord
//   public/hidden-builds/hidden-dev.js ← /hidden.js?dev=true: to samo, ale pobiera dodatki w wersji dev
//   private/hidden-modules.js          ← same ukryte dodatki, wydawane przez api/hidden/modules.js po zalogowaniu
//   private/hidden-modules-dev.js      ← to samo z __HIDDEN_DEV__ = true (/hidden/modules.js?dev=1)
//   public/thema-si.user.js     ← samodzielny skrypt Tampermonkeya (źródło: src/userscripts/), bez ładowania z serwera
//   public/thema-dark.user.js   ← motyw Dark UI, też samodzielny skrypt Tampermonkeya (kopia pod starym adresem public/modern-clean.user.js)
//   public/route-creator.user.js ← kreator tras dla graczy, też samodzielny skrypt Tampermonkeya
//   public/mobile-booster.user.js ← kompaktowy interfejs i kamera na postaci na telefonie, samodzielny skrypt Tampermonkeya
// Ładowane przez eval w kontekście Tampermonkeya.
//   npm run build      → produkcyjny (obfuskacja)
//   npm run build:dev  → bez obfuskacji, czytelny (do debugowania)
import { build, transform } from 'esbuild';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isDev = process.argv.includes('--dev');

const OBFUSCATOR_OPTIONS = {
    target: 'browser',
    compact: true,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    stringArray: true,
    stringArrayEncoding: ['base64'],
    stringArrayThreshold: 0.75,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    splitStrings: true,
    splitStringsChunkLength: 10,
    transformObjectKeys: true,
    // Bez control-flow flattening / dead code — pętle requestAnimationFrame muszą zostać szybkie.
    controlFlowFlattening: false,
    deadCodeInjection: false,
    // selfDefending psuje się po przepakowaniu kodu przez Tampermonkeya.
    selfDefending: false,
    debugProtection: false,
    disableConsoleOutput: false,
    unicodeEscapeSequence: false,
};

const TARGETS = [
    // /hub.js i /hub.js?mode=dev — rewrite w vercel.json (pod /hub.js nie może leżeć prawdziwy plik).
    { entry: 'src/main.js', out: 'public/hub-builds/hub.js', define: { __HUB_DEV__: 'false' } },
    { entry: 'src/main.js', out: 'public/hub-builds/hub-dev.js', define: { __HUB_DEV__: 'true' } },
    // /hidden.js i /hidden.js?dev=true — rewrite w vercel.json, jak przy hubie.
    { entry: 'src/hidden/main.js', out: 'public/hidden-builds/hidden.js', define: { __HIDDEN_DEV__: 'false' } },
    { entry: 'src/hidden/main.js', out: 'public/hidden-builds/hidden-dev.js', define: { __HIDDEN_DEV__: 'true' } },
    // globalName: src/hidden/auth.js odczytuje `hiddenModules.default` po wykonaniu bundla.
    { entry: 'src/hidden/modules/index.js', out: 'private/hidden-modules.js', globalName: 'hiddenModules', define: { __HIDDEN_DEV__: 'false' } },
    { entry: 'src/hidden/modules/index.js', out: 'private/hidden-modules-dev.js', globalName: 'hiddenModules', define: { __HIDDEN_DEV__: 'true' } },
];

// Duże pliki danych (*.json) nie idą przez obfuscator — zaciemnianie setek KB współrzędnych
// trwa wieki i nic nie daje. W bundlu zostaje placeholder, a dane wstawiamy po obfuskacji.
// Tak samo skrypty importowane jako tekst (import '...?raw', eval w oknie strony) — te zaciemniamy osobno.
function createExtractPlugin(extracted) {
    // Licznik, a nie extracted.size: esbuild wczytuje pliki równolegle, a wpis trafia do mapy dopiero po await,
    // więc dwa pliki naraz dostałyby ten sam klucz i jeden placeholder zostałby w bundlu.
    let next = 0;
    const placeholder = () => `__EXTRACTED_${next++}__`;
    return {
        name: 'extract-data',
        setup(b) {
            b.onResolve({ filter: /\?raw$/ }, args => ({
                path: path.resolve(args.resolveDir, args.path.slice(0, -'?raw'.length)),
                namespace: 'raw',
            }));
            b.onLoad({ filter: /.*/, namespace: 'raw' }, async args => {
                const key = placeholder();
                const source = await readFile(args.path, 'utf8');
                extracted.set(key, isDev ? source : JavaScriptObfuscator.obfuscate(source, OBFUSCATOR_OPTIONS).getObfuscatedCode());
                return { contents: `export default ${key};`, loader: 'js' };
            });
            b.onLoad({ filter: /\.json$/ }, async args => {
                const key = placeholder();
                extracted.set(key, JSON.stringify(JSON.parse(await readFile(args.path, 'utf8'))));
                return { contents: `export default JSON.parse(${key});`, loader: 'js' };
            });
        },
    };
}

async function buildTarget({ entry, out, globalName, define }) {
    const extracted = new Map();
    const result = await build({
        entryPoints: [path.join(root, entry)],
        bundle: true,
        format: 'iife',
        globalName,
        // Każdy bundle zna obie flagi — wspólne moduły (np. party-quick-invite) trafiają i do huba, i do ukrytych.
        define: { __HUB_DEV__: 'false', __HIDDEN_DEV__: 'false', ...define },
        target: 'es2020',
        charset: 'utf8',
        legalComments: 'none',
        write: false,
        plugins: [createExtractPlugin(extracted)],
    });

    let code = result.outputFiles[0].text;
    if (!isDev) code = JavaScriptObfuscator.obfuscate(code, OBFUSCATOR_OPTIONS).getObfuscatedCode();
    for (const [key, text] of extracted) {
        if (!code.includes(key)) throw new Error(`Brak ${key} w bundlu ${out}`);
        code = code.replace(key, () => JSON.stringify(text));
    }

    const outPath = path.join(root, out);
    await mkdir(path.dirname(outPath), { recursive: true });
    await writeFile(outPath, code);

    console.log(`${out}${isDev ? ' (dev, bez obfuskacji)' : ''} — ${(code.length / 1024).toFixed(0)} KB`);
}

for (const target of TARGETS) await buildTarget(target);

// Samodzielne skrypty do Tampermonkeya (bez ładowania z serwera, więc bez opóźnienia): kod zaciemniony,
// nagłówek ==UserScript== zostaje jawny, bo czyta go Tampermonkey.
const USERSCRIPTS = [
    { entry: 'src/userscripts/thema-si.user.js', out: 'public/thema-si.user.js' },
    // Motyw ma być lekki: tylko minifikacja (obfuskator powiększa plik i spowalnia start).
    { entry: 'src/userscripts/thema-dark.user.js', out: 'public/thema-dark.user.js', minify: true },
    // Stary adres: wcześniej zainstalowane kopie sprawdzają aktualizacje tutaj, dostają nagłówek z nowym adresem i dalej aktualizują się już z niego.
    { entry: 'src/userscripts/thema-dark.user.js', out: 'public/modern-clean.user.js', minify: true },
    // Kreator tras dla graczy: skopiowany kod to wpis do src/modules/routing/routes.json.
    { entry: 'src/userscripts/route-creator.user.js', out: 'public/route-creator.user.js', minify: true },
    // Mobile Booster: musi działać od document-start (gra sprawdza „aplikację mobilną” przy starcie), więc nie przez hub.
    { entry: 'src/userscripts/mobile-booster.user.js', out: 'public/mobile-booster.user.js', minify: true },
];

// CSS w szablonie `const CSS = \`...\``: bez komentarzy i zbędnych białych znaków (esbuild nie zmienia treści napisów).
// Wstawki ${...} chronimy przed ściskaniem: spacja po nich to kombinator potomka (np. `${P} .okno`).
const squeezeCss = (src) => src.replace(/(const CSS = `)([\s\S]*?)(`;)/, (_, a, css, b) => {
    const slots = [];
    const out = css
        .replace(/\$\{[^}]*\}/g, (m) => `\u0000${slots.push(m) - 1}\u0000`)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s*([{};,>])\s*/g, '$1')
        .trim()
        .replace(/\u0000(\d+)\u0000/g, (_, i) => slots[i]);
    return a + out + b;
});

async function buildUserscript({ entry, out, minify }) {
    const source = await readFile(path.join(root, entry), 'utf8');
    const header = source.match(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\n/);
    if (!header) throw new Error(`Brak nagłówka ==UserScript== w ${entry}`);
    const body = source.slice(header[0].length);
    const code = isDev ? body
        : minify ? (await transform(squeezeCss(body), { minify: true, target: 'es2020' })).code.trim()
        : JavaScriptObfuscator.obfuscate(body, OBFUSCATOR_OPTIONS).getObfuscatedCode();
    await writeFile(path.join(root, out), `${header[0]}\n${code}\n`);
    console.log(`${out}${isDev ? ' (dev, bez obfuskacji)' : ''} — ${(code.length / 1024).toFixed(0)} KB`);
}

for (const script of USERSCRIPTS) await buildUserscript(script);
