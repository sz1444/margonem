import { win } from '../core/env.js';

// Przedmiot czekający na użycie po walce (tylko w pamięci — znika po odświeżeniu).
let queued = null;

const equip = id => win._g?.(`moveitem&st=1&id=${id}`);
const isQueued = id => queued && String(queued.id) === String(id);

// Z jQuery eventu (currentTarget to kafelek .item-id-<ID>) wyciąga przedmiot.
function itemFromEvent(ev) {
    const id = Number(ev?.currentTarget?.className?.match?.(/item-id-(\d+)/)?.[1]);
    if (!Number.isFinite(id)) return null;
    const item = win.Engine?.items?.getItemById?.(id);
    return { id, st: item?.st, name: item?.getName?.() ?? 'przedmiot' };
}

// menu to tablica pozycji [label, onClick, opts]; dokładamy „Użyj po walce” na koniec.
function addMenuOption(menu, ev) {
    const item = itemFromEvent(ev);
    if (!Array.isArray(menu) || !item || item.st === 10) return;
    const active = isQueued(item.id);
    menu.push([
        active ? 'Anuluj (po walce)' : 'Użyj po walce',
        () => {
            queued = active ? null : { id: item.id, name: item.name };
            win.message?.(active ? 'Anulowano użycie po walce' : `Użyję po walce: ${item.name}`);
        },
        { button: { cls: active ? 'menu-item--red' : '' } },
    ]);
}

function patchMenu() {
    const iface = win.Engine?.interface;
    const orig = iface?.showPopupMenu;
    if (!orig || orig.__uab) return !!orig?.__uab;
    iface.showPopupMenu = function (menu, ev, header) {
        try { addMenuOption(menu, ev); } catch {}
        return orig.call(this, menu, ev, header);
    };
    iface.showPopupMenu.__uab = true;
    return true;
}

// Pakiet końca walki z serwera ma f.close === 1 (start walki: f.init === "1").
function patchBattleEnd() {
    const comm = win.Engine?.communication;
    const orig = comm?.onMessageWebSocket;
    if (!orig || orig.__uab) return !!orig?.__uab;
    comm.onMessageWebSocket = function (ev) {
        const result = orig.apply(this, arguments);
        try {
            const data = JSON.parse(String(ev?.data ?? ev));
            if (data?.f?.close === 1 && queued) {
                equip(queued.id);
                queued = null;
            }
        } catch {}
        return result;
    };
    comm.onMessageWebSocket.__uab = true;
    return true;
}

export default {
    id: 'use-after-battle',
    name: 'Use After Battle',
    description: 'Dodaje do menu przedmiotu (PPM) opcję „Użyj po walce”. Zaznaczony przedmiot użyje się sam zaraz po zakończeniu walki.',

    run() {
        let tries = 0;
        const iv = setInterval(() => {
            if ((patchMenu() && patchBattleEnd()) || ++tries > 40) clearInterval(iv);
        }, 500);
    },
};
