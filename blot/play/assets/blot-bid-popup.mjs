import { SUIT_NAMES } from '../blot-engine.mjs';

const savedFocus = new WeakMap();
const controlAttributes = [
  'data-bt-suit',
  'data-bt-value',
  'data-bt-step',
  'data-bt-act',
  'data-bt-kaput',
  'data-bt-bid-close',
];
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[ch],
  );

export function renderBidPopup(view, { blocked, form, open }) {
  if (!open || !form || view.phase !== 'bidding' || view.turn !== view.seat) return '';
  const contract = view.contract;
  let context = 'Առաջին հայտը՝ 8 կամ ավելի';
  if (contract) {
    const name = contract.seat === view.seat ? 'Դու' : view.names[contract.seat];
    const bid = contract.amount + ' ' + (SUIT_NAMES[contract.suit] || '').toLowerCase();
    context = [name, bid, contract.kaput ? 'կապուտ' : '', view.response ? 'քուանշ' : '']
      .filter(Boolean)
      .join(' · ');
  }
  const turn = [view.round, view.bids.length, view.seat].join('-');
  return (
    '<dialog class="bt-bid-dialog" aria-labelledby="club-bid-title" aria-describedby="club-bid-context" data-turn="' +
    turn +
    '">' +
    '<div class="bt-bid-dialog-head"><div><h2 id="club-bid-title" tabindex="-1" autofocus>' +
    (view.response ? 'Քո պատասխանն է' : 'Քո խոսքն է') +
    '</h2><p id="club-bid-context">' +
    escapeHtml(context) +
    '</p></div><button type="button" class="bt-bid-dismiss" data-bt-bid-close aria-label="Թաքցնել հայտի պատուհանը" title="Դիտել սեղանը"' +
    (blocked ? ' disabled' : '') +
    '><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>' +
    form +
    '</dialog>'
  );
}

function focusedControl(element) {
  const attr = controlAttributes.find((name) => element?.hasAttribute?.(name));
  return attr ? '[' + attr + '="' + CSS.escape(element.getAttribute(attr)) + '"]' : null;
}

// The table can update while the player changes suits or amounts. Return keyboard
// focus to the same control in the replacement dialog on the same bidding turn.
export function syncBidPopup(container) {
  const dialog = container.querySelector('.bt-bid-dialog');
  const last = savedFocus.get(container);
  if (!dialog) {
    if (last) {
      savedFocus.delete(container);
      container.querySelector('[data-bt-bid-open]')?.focus({ preventScroll: true });
    }
    return;
  }
  if (dialog.open) return;
  const clubDialog = document.querySelector('#modal[open]');
  if (clubDialog) {
    clubDialog.addEventListener('close', () => {
      if (dialog.isConnected) syncBidPopup(container);
    }, { once: true });
    return;
  }
  const selector = last?.turn === dialog.dataset.turn ? last.selector : null;
  const state = { turn: dialog.dataset.turn, selector, dialog };
  savedFocus.set(container, state);
  dialog.addEventListener('focusin', (event) => {
    state.selector = focusedControl(event.target);
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dialog.querySelector('[data-bt-bid-close]')?.click();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    ) {
      dialog.querySelector('[data-bt-bid-close]')?.click();
    }
  });
  dialog.showModal();
  if (selector) dialog.querySelector(selector + ':enabled')?.focus({ preventScroll: true });
}

export function disposeBidPopup(container) {
  const dialog = savedFocus.get(container)?.dialog;
  savedFocus.delete(container);
  if (dialog?.open) dialog.close();
}
