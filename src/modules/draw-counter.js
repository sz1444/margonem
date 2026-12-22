import { win } from '../core/env.js';
import { injectStyle } from '../core/dom.js';

export const TURNS_PER_WARRIOR = 75;
const MIN_WARRIORS = 2;
const WARNING_TURNS_LEFT = 10;
const LABEL_ID = 'drawCounter';
const HOOK_RETRY_MS = 500;
const HOOK_MAX_RETRIES = 40;

const EFFECTS_WITHOUT_MOVE = new Set(['heal', 'wound', 'injure', 'critwound', 'poison', 'fire', 'light', 'frost', 'hp_per-allies']);

const CSS = `
    #${LABEL_ID} {
        position: absolute; top: 6px; left: 50%; transform: translateX(-50%); z-index: 9999;
        pointer-events: none; user-select: none; white-space: nowrap;
        padding: 3px 10px; border-radius: 5px; background: rgba(0,0,0,0.72); box-shadow: 0 1px 4px rgba(0,0,0,0.6);
        color: #e6e6e6; font: 600 13px/16px Verdana, Arial, sans-serif;
    }
    #${LABEL_ID} b { color: #fff; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
    #${LABEL_ID}.warn { background: rgba(150,20,20,0.85); color: #fff; }
`;

export const drawLimit = warriorCount => TURNS_PER_WARRIOR * Math.max(MIN_WARRIORS, warriorCount);

function parseLogEntry(entry) {
    const [attackerPart = '', defenderPart = '', ...actionParts] = String(entry).split(';');
    const actions = new Map(actionParts.map(part => {
        const [name, ...value] = part.split('=');
        return [name, value.join('=')];
    }));
    return { attacker: attackerPart.split('=')[0], defender: defenderPart.split('=')[0], actions };
}

const isLostTurn = actions => /utrata tury/i.test(actions.get('txt') ?? '');
const isEffectOnly = actions => [...actions.keys()].every(name => EFFECTS_WITHOUT_MOVE.has(name));
const isSkill = actions => actions.has('tspell');
const isHit = actions => actions.has('+dmg');

function skillHitsAfterwards({ attacker, defender, actions }) {
    const targetsEnemy = defender && defender !== '0' && defender !== attacker;
    return targetsEnemy && !actions.has('shout');
}

export function createTurnCounter() {
    let turns = 0;
    let attackerAwaitingSkillHit = null;

    function countEntry(entry) {
        const parsed = parseLogEntry(entry);
        const { attacker, actions } = parsed;

        if (actions.has('txt')) {
            if (isLostTurn(actions)) {
                turns++;
                attackerAwaitingSkillHit = null;
            }
            return;
        }
        if (actions.size === 0 || isEffectOnly(actions)) return;

        if (isSkill(actions)) {
            turns++;
            attackerAwaitingSkillHit = skillHitsAfterwards(parsed) ? attacker : null;
        } else if (isHit(actions)) {
            if (attackerAwaitingSkillHit === attacker) attackerAwaitingSkillHit = null;
            else turns++;
        }
    }

    return {
        add: countEntry,
        reset() {
            turns = 0;
            attackerAwaitingSkillHit = null;
        },
        get turns() { return turns; },
    };
}

function turnsWord(count) {
    if (count === 1) return 'turę';
    const lastDigit = count % 10;
    const lastTwoDigits = count % 100;
    const isFewForm = lastDigit >= 2 && lastDigit <= 4 && (lastTwoDigits < 12 || lastTwoDigits > 14);
    return isFewForm ? 'tury' : 'tur';
}

function createDrawLabel() {
    let label = null;

    function remove() {
        label?.remove();
        label = null;
    }

    function attachTo(battleWindow) {
        if (label?.parentElement === battleWindow) return;
        remove();
        label = document.createElement('div');
        label.id = LABEL_ID;
        battleWindow.appendChild(label);
    }

    function show({ turnsDone, warriorCount }) {
        const battleWindow = document.querySelector('.battle-window');
        if (!battleWindow) return remove();
        attachTo(battleWindow);

        const limit = drawLimit(warriorCount);
        const turnsLeft = Math.max(0, limit - turnsDone);
        label.innerHTML = `Remis za <b>${turnsLeft}</b> ${turnsWord(turnsLeft)}`;
        label.title = `Tura ${turnsDone} z ${limit} (${warriorCount} walczących × ${TURNS_PER_WARRIOR})`;
        label.classList.toggle('warn', turnsLeft <= WARNING_TURNS_LEFT);
    }

    return { show, remove };
}

function createBattleTracker(label) {
    const counter = createTurnCounter();
    const warriors = new Set();
    let inBattle = false;

    function startBattle() {
        counter.reset();
        warriors.clear();
        inBattle = true;
    }

    function addWarriors(warriorsById) {
        if (warriorsById && typeof warriorsById === 'object') Object.keys(warriorsById).forEach(id => warriors.add(id));
    }

    function refreshLabel() {
        if (inBattle) label.show({ turnsDone: counter.turns, warriorCount: warriors.size });
        else label.remove();
    }

    function handleBattlePacket(battle) {
        if (battle.init) startBattle();
        if (!inBattle) return;

        addWarriors(battle.w);
        if (Array.isArray(battle.m)) battle.m.forEach(counter.add);
        if (battle.close === 1 || battle.endBattle) inBattle = false;
        refreshLabel();
    }

    return { handleBattlePacket };
}

function listenToServerMessages(onMessage) {
    const communication = win.Engine?.communication;
    const original = communication?.onMessageWebSocket;
    if (!original) return false;
    if (original.__drawCounter) return true;

    const withListener = function (event) {
        const result = original.apply(this, arguments);
        try { onMessage(JSON.parse(String(event?.data ?? event))); } catch {}
        return result;
    };
    Object.assign(withListener, original, { __drawCounter: true });
    communication.onMessageWebSocket = withListener;
    return true;
}

function retryUntilReady(attempt) {
    let tries = 0;
    const timer = setInterval(() => {
        if (attempt() || ++tries > HOOK_MAX_RETRIES) clearInterval(timer);
    }, HOOK_RETRY_MS);
}

export default {
    id: 'draw-counter',
    name: 'Licznik remisu',
    description: `W oknie walki pokazuje, ile tur zostało do remisu (walka kończy się bez zwycięzcy po ${TURNS_PER_WARRIOR} turach na każdego walczącego).`,
    dev: true,

    run() {
        injectStyle(CSS);
        const tracker = createBattleTracker(createDrawLabel());
        retryUntilReady(() => listenToServerMessages(message => {
            if (message?.f) tracker.handleBattlePacket(message.f);
        }));
    },
};
