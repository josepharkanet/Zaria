/* Zaria - the terms have to be accepted before an order can be placed (client, 2026-12-15:
   "before a client is placing a purchase order, kindly make sure there is an step for accepting
   the terms and conditions only after that payment can go through").

   The checkbox is rendered on both cart surfaces - the cart page and the drawer - and this
   gates whatever checkout button shares its form. Two guards, not one: the button is disabled
   so it cannot be pressed, and the form's own submit is refused as well, because a disabled
   button is a courtesy and a submit can still be fired from a keyboard or a script.

   The drawer re-renders itself whenever the cart changes, which throws the old checkbox away
   and brings a fresh unticked one; the observer below picks that one up. Unticking on a cart
   change is the safe way round: it asks again rather than carrying an acceptance over to a
   basket the customer has since changed. */
(function () {
  function gate(box) {
    var form = box.closest('form');
    if (!form) return;
    var wrap = box.closest('[data-zterms]');

    function buttons() { return form.querySelectorAll('[name="checkout"]'); }
    function extras() { return form.querySelector('.additional-checkout-buttons'); }

    function sync() {
      var ok = !!box.checked;
      Array.prototype.forEach.call(buttons(), function (b) {
        b.disabled = !ok;
        b.setAttribute('aria-disabled', ok ? 'false' : 'true');
      });
      /* A wallet button posts straight to the payment sheet and never passes through the form,
         so it is not disabled, it is taken off the page until the box is ticked. */
      var ex = extras();
      if (ex) ex.hidden = !ok;
      if (ok && wrap) wrap.classList.remove('is-missing');
    }

    function refuse(e) {
      if (box.checked) return;
      e.preventDefault();
      e.stopPropagation();
      if (wrap) {
        wrap.classList.add('is-missing');
        if (wrap.scrollIntoView) wrap.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
      box.focus();
    }

    box.addEventListener('change', sync);
    form.addEventListener('submit', refuse, true);
    sync();
  }

  function scan() {
    var boxes = document.querySelectorAll('[data-zterms-box]');
    Array.prototype.forEach.call(boxes, function (b) {
      if (b.getAttribute('data-zterms-on')) return;
      b.setAttribute('data-zterms-on', '1');
      gate(b);
    });
  }

  var waiting = null;
  function soon() {
    if (waiting) return;
    waiting = setTimeout(function () { waiting = null; scan(); }, 120);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', scan);
  else scan();
  if (window.MutationObserver) {
    new MutationObserver(soon).observe(document.documentElement, { childList: true, subtree: true });
  }
})();
