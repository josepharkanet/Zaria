/* Zaria: the help assistant behind snippets/zaria-help.liquid.
   It answers from the FAQ page only. The page already prints its questions and answers as data for
   Google; this reads the same data, so there is one copy of every answer. A question it cannot match
   goes to WhatsApp with the customer's own words. Nothing the customer types is stored or sent
   anywhere until they press the WhatsApp button themselves. */
(function (root) {
  'use strict';

  var STOP = {};
  ('a an and any are as at be been but by can could did do does for from get got had has have hello hey hi how i if in is it its just ' +
   'know let like make may me my need of off on or our please so some tell than that the their them then there they this to too us was ' +
   'want we were what when where which who why will with would you your zaria one ok okay about offer').split(' ')
    .forEach(function (w) { STOP[w] = 1; });

  /* Words customers use, folded onto the word the FAQ uses. */
  var SAME = {
    deliver: 'deliver delivery deliveries delivered delivers ship shipping shipped shipment arrive arrives arrival courier send dispatch',
    'long': 'long time days fast quick quickly soon urgent hours duration timeline',
    'return': 'return returns returned refund refunds refunded back',
    exchange: 'exchange exchanged exchanges swap replace replacement',
    size: 'size sizes sizing sized fit fits fitting small large medium xl xs',
    measure: 'measure measures measurement measurements measured',
    price: 'price prices priced pricing cost costs much charge charges charged fee fees',
    fabric: 'fabric fabrics cloth material materials textile textiles',
    metre: 'metre metres meter meters yard yards',
    cancel: 'cancel cancelled cancellation change amend edit',
    made: 'made custom customise customize customised customized bespoke tailored tailor tailoring stitch stitching stitched',
    care: 'care wash washing washed clean cleaning iron ironing laundry',
    contact: 'contact reach email phone call number address location located shop store visit showroom',
    where: 'where country countries international gcc saudi ksa kuwait qatar oman bahrain abroad overseas worldwide abudhabi sharjah',
    design: 'design designs designed designer designers',
    currency: 'currency aed dirham dirhams usd dollars',
    account: 'account login register signup guest',
    order: 'order orders ordered ordering buy purchase',
    piece: 'piece pieces abaya abayas jalabiya jalabiyas kaftan kaftans dress dresses gown gowns'
  };
  var FOLD = {};
  Object.keys(SAME).forEach(function (k) { SAME[k].split(' ').forEach(function (w) { FOLD[w] = k; }); });

  function words(s) {
    return String(s || '').toLowerCase().replace(/[\u2019']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
      .filter(function (w) { return w && !STOP[w]; })
      .map(function (w) { return FOLD[w] || w.replace(/s$/, ''); });
  }
  function uniq(a) { return a.filter(function (w, i) { return a.indexOf(w) === i; }); }

  /* How sure we are that one FAQ entry answers this question, 0 to 1. A word that only a few
     entries use counts for more, and a word the FAQ never uses counts against. */
  function best(question, faq) {
    var qw = uniq(words(question));
    if (!qw.length || !faq.length) return null;
    var rows = faq.map(function (f) { return { f: f, q: uniq(words(f.q)), a: uniq(words(f.a)) }; });
    function weight(w) {
      var n = rows.filter(function (r) { return r.q.indexOf(w) > -1 || r.a.indexOf(w) > -1; }).length;
      return n ? Math.log(1 + rows.length / n) : 2.2;
    }
    var total = 0, w8 = {};
    qw.forEach(function (w) { w8[w] = weight(w); total += w8[w]; });
    var top = null;
    rows.forEach(function (r) {
      var got = 0, inTitle = 0;
      qw.forEach(function (w) {
        if (r.q.indexOf(w) > -1) { got += w8[w]; inTitle++; }
        else if (r.a.indexOf(w) > -1) got += w8[w] * 0.45;
      });
      if (!inTitle) got *= 0.6;
      /* Between two entries that hold the same words, the shorter question is the closer one. */
      var score = got / total + (inTitle / Math.max(r.q.length, 1)) * 0.12;
      if (!top || score > top.score) top = { f: r.f, score: score };
    });
    return top;
  }

  var PLACES = [
    [/\bkids?\b|\bchild(ren)?s?\b|\bgirls?\b|\bbab(y|ies)\b|\bdaughters?\b|\bsons?\b/i, 'Kids Fabric', 'collections/kids-fabric'],
    [/\bchiffons?\b/i, 'Chiffon', 'collections/chiffon'],
    [/\bvelvets?\b/i, 'Velvet', 'collections/velvet'],
    [/\blinens?\b/i, 'Linen Blends', 'collections/linen-blends'],
    [/\bcottons?\b/i, 'Cotton', 'collections/cotton'],
    [/\bsilks?\b/i, 'Silk', 'collections/silk'],
    [/\babayas?\b/i, 'Abayas', 'collections/abayas'],
    [/\b(jalabiyas?|jalabias?|kaftans?)\b/i, 'Jalabiyas', 'collections/jalabiya'],
    [/\b(sheilas?|shaylas?|scarf|scarves)\b/i, 'Sheilas', 'collections/accessories'],
    [/\b(sale|offers|promotions?)\b/i, 'Sale', 'collections/sale'],
    [/\b(fabrics?|materials?|cloth)\b/i, 'All Fabrics', 'collections/all-fabrics']
  ];
  var BROWSE = /\b(show|see|find|looking for|browse|do you (have|sell)|have you|buy|shop for)\b/i;

  /* Questions about one order, one piece or money off: only the team can answer these. */
  var TEAM = /\b(track|tracking|where('?s| is) my|not (received|arrived)|late|wrong (item|piece|colou?r)|damaged|faulty|complain\w*|human|agent|person|someone|whats ?app|discounts?|coupons?|promo codes?|voucher|cash|cod|tabby|tamara|instal+ments?|apple pay|google pay|cards?|wholesale|bulk|vat|invoice|showroom|visit|samples?|swatch\w*|width|wide|(price|cost) of (this|it|the)|how much (is|for) (this|it)|genuine|authentic|original|real|pure)\b/i;

  /* The questions people ask most, each pointed at the FAQ entry that answers it. The answer is still
     the page's own; if that entry is ever taken off the page the match falls through to the words. */
  var KNOWN = [
    [/\b(cancel|change|amend|edit)\b.*\border\b|\border\b.*\b(cancel|change|amend)/i, /cancel/i],
    [/\b(how long|when (will|do|can)|delivery time|how (many|soon|fast)\b.*\b(days?|deliver\w*|arrive)|how (soon|fast|quick\w*)|same day|next day|urgent)/i, /how long/i],
    [/\b(free|cost|fees?|charges?|how much)\b.*\b(deliver\w*|shipping)|\b(deliver\w*|shipping)\b.*\b(free|cost|fees?|charges?|price)/i, /how much is delivery/i],
    [/\b(deliver\w*|ship|shipping|send)\b.*\b(to|international\w*|abroad|overseas|outside|worldwide|saudi|ksa|kuwait|qatar|oman|bahrain|gcc)\b|\b(international|overseas|worldwide)\b/i, /where do you deliver/i],
    [/\b(return|refund|exchange)\w*\b.*\b(custom|bespoke|made)|\b(custom|bespoke|made)\b.*\b(return|refund|exchange)/i, /custom pieces be returned/i],
    [/\b(not fit|doesn'?t fit|does not fit|wrong size|too (big|small|long|short|tight|loose)|(exchange|change)\b.*\bsize|different size)/i, /does not fit/i],
    [/\bhow (do|can|to)\b.*\b(return|exchange)/i, /request a return/i],
    [/\b(returns?|refunds?|exchanges?)\b/i, /return policy/i],
    [/\b(how (much|many)|enough|need)\b.*\b(fabric|met(er|re)s?|yards?)\b/i, /how much fabric/i],
    [/\b(by the|per|in) met(er|re)s?\b|\bminimum\b|\bhow (is|do you sell)\b.*\bfabrics?\b|\bby met(er|re)\b/i, /sold and priced/i],
    [/\b(take|taken|send|give|submit|my)\b.*\bmeasurements?\b|\bmeasurements?\b.*\b(take|taken|send|give|submit)/i, /measurements taken/i],
    [/\bmade[ -]to[ -](measure|order)\b|\bto my (size|measurements)\b/i, /made-to-measure/i],
    [/\b(what|which|choose|my|right)\b.*\bsize|\bsize (guide|chart)|\bsizes\b/i, /choose my size/i],
    [/\bprocess\b|\bhow does (it|this|that) work\b/i, /process work/i],
    [/\bmy (own )?(design|sketch|idea|drawing|picture|photo)\b/i, /own design/i],
    [/\b(custom|bespoke|tailor\w*|stitch\w*)\b/i, /made-to-measure/i],
    [/\b(wash|clean|iron|care for)\w*\b/i, /care for my/i],
    [/\b(contact|email|e-mail|phone|call you|reach you|located|location|address|based)\b/i, /reach you/i]
  ];

  function decide(question, faq) {
    var places = PLACES.filter(function (p) { return p[0].test(question); })
      .filter(function (p, i, all) { return p[1] !== 'All Fabrics' || all.length === 1; }).slice(0, 2);
    for (var i = 0; i < KNOWN.length; i++) {
      if (!KNOWN[i][0].test(question)) continue;
      var f = faq.filter(function (x) { return KNOWN[i][1].test(x.q); })[0];
      if (f) return { kind: 'answer', faq: f, score: 1, places: [] };
    }
    if (/^\W*(hi+|hello|hey|salam\w*|good (morning|afternoon|evening)|thanks?( you)?|ok(ay)?)\W*$/i.test(question)) return { kind: 'hello', places: [] };
    if (TEAM.test(question)) return { kind: 'team', places: [] };
    /* Nothing but the name of a thing we sell, or a plain request to see it. */
    var rest = PLACES.reduce(function (t, p) { return t.replace(new RegExp(p[0].source, 'gi'), ' '); }, question);
    if (places.length && (BROWSE.test(question) || !words(rest).length)) return { kind: 'browse', places: places };
    var hit = best(question, faq);
    if (hit && hit.score >= 0.75) return { kind: 'answer', faq: hit.f, score: hit.score, places: [] };
    return { kind: 'unsure', places: places, score: hit ? hit.score : 0 };
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { decide: decide, best: best }; return; }

  var box = document.querySelector('[data-zhelp]');
  if (!box) return;
  var panel = box.querySelector('.zhelp__panel'), log = box.querySelector('[data-zhelp-log]'),
      form = box.querySelector('[data-zhelp-form]'), input = box.querySelector('[data-zhelp-input]'),
      opener = box.querySelector('[data-zhelp-open]');
  var base = (box.getAttribute('data-root') || '/').replace(/\/?$/, '/');
  var faq = null, loading = null, started = false;

  function plain(html) {
    var d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function loadFaq() {
    if (faq) return Promise.resolve(faq);
    if (loading) return loading;
    loading = fetch(base + 'pages/faq').then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (html) {
      var out = [];
      new DOMParser().parseFromString(html, 'text/html').querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
        try {
          var j = JSON.parse(s.textContent);
          if (j['@type'] !== 'FAQPage') return;
          (j.mainEntity || []).forEach(function (m) { out.push({ q: plain(m.name), a: plain(m.acceptedAnswer && m.acceptedAnswer.text) }); });
        } catch (e) { /* another page's data, not ours */ }
      });
      if (!out.length) throw new Error('no questions');
      faq = out; return out;
    }).catch(function () { loading = null; return []; });
    return loading;
  }

  function say(text, mine) {
    var p = document.createElement('div');
    p.className = 'zhelp__say' + (mine ? ' zhelp__say--me' : '');
    p.textContent = text;
    log.appendChild(p);
    return p;
  }
  function chips(list) {
    var row = document.createElement('div');
    row.className = 'zhelp__chips';
    list.forEach(function (c) {
      var el = document.createElement(c.href ? 'a' : 'button');
      el.textContent = c.label;
      if (c.href) { el.href = c.href; if (c.wa) { el.className = 'is-wa'; el.target = '_blank'; el.rel = 'noopener'; } }
      else { el.type = 'button'; el.addEventListener('click', function () { ask(c.ask || c.label); }); }
      row.appendChild(el);
    });
    log.appendChild(row);
    return row;
  }
  function whatsapp(question) {
    var piece = box.getAttribute('data-piece');
    var m = 'Hello Zaria. ' + (question || 'I have a question.');
    if (piece) m += ' (I am looking at ' + piece + ', ' + box.getAttribute('data-piece-url') + ')';
    return { label: 'Ask us on WhatsApp', wa: true, href: 'https://wa.me/' + box.getAttribute('data-wa') + '?text=' + encodeURIComponent(m) };
  }
  function down(el) { log.scrollTop = el ? Math.max(0, el.offsetTop - log.offsetTop - 12) : log.scrollHeight; }

  function ask(question) {
    question = String(question || '').trim();
    if (!question) return;
    var mine = say(question, true);
    down();
    loadFaq().then(function (list) {
      var d = decide(question, list);
      var links = d.places.map(function (p) { return { label: 'See ' + p[1], href: base + p[2] }; });
      if (d.kind === 'answer') {
        say(d.faq.a);
        if (/returns and exchanges policy/i.test(d.faq.a)) links.push({ label: 'Read the policy', href: base + 'policies/refund-policy' });
        if (/design your look page/i.test(d.faq.a)) links.push({ label: 'Design Your Look', href: base + 'pages/design-your-look' });
        links.push({ label: 'Not your question? Ask us', wa: true, href: whatsapp(question).href });
      } else if (d.kind === 'browse') {
        say('Here is where to look. If you would like help choosing, our team is on WhatsApp.');
        links.push(whatsapp(question));
      } else if (d.kind === 'hello') {
        say('You are welcome. What would you like to know?');
        return down();
      } else if (d.kind === 'team') {
        say('Our team can answer that for you on WhatsApp. If it is about an order, please add your order number.');
        links = [whatsapp(question)];
      } else {
        say('I do not have an answer to that here, and I would rather not guess. Our team can help you on WhatsApp.');
        links.push(whatsapp(question));
      }
      chips(links);
      down(mine);
    });
  }

  function begin() {
    if (started) return;
    started = true;
    say('Hello, and welcome to Zaria. Choose a question or type your own.');
    chips([
      { label: 'How long will my order take?' },
      { label: 'How is fabric sold and priced?' },
      { label: 'How do I choose my size?' },
      { label: 'What is your return policy?' },
      whatsapp('')
    ]);
    loadFaq();
  }
  function open() {
    begin();
    panel.hidden = false; box.setAttribute('data-open', ''); opener.setAttribute('aria-expanded', 'true');
    /* On a phone the keyboard would cover the ready-made questions, so it waits to be asked for. */
    if (window.matchMedia('(hover:hover)').matches) input.focus(); else panel.querySelector('[data-zhelp-close]').focus();
  }
  function close() {
    panel.hidden = true; box.removeAttribute('data-open'); opener.setAttribute('aria-expanded', 'false'); opener.focus();
  }
  /* Never between a thumb and the button that buys. Watches the bottom strip of the screen for Add to
     Cart, Checkout and the made-to-order button; the hiding itself is phone-only, in the stylesheet. */
  if ('IntersectionObserver' in window) {
    var near = [];
    var watch = new IntersectionObserver(function (seen) {
      seen.forEach(function (x) {
        near = near.filter(function (el) { return el !== x.target; });
        if (x.isIntersecting) near.push(x.target);
      });
      if (near.length) box.setAttribute('data-aside', ''); else box.removeAttribute('data-aside');
    }, { rootMargin: '-' + Math.max(0, window.innerHeight - 140) + 'px 0px 0px 0px' });
    document.querySelectorAll('.zpdp__buy-row, main [name="checkout"]').forEach(function (el) { watch.observe(el); });
  }

  opener.addEventListener('click', open);
  box.querySelector('[data-zhelp-close]').addEventListener('click', close);
  box.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { e.stopPropagation(); close(); } });
  form.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; ask(v); });
})(this);
