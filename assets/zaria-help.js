/* Zaria: the help assistant behind snippets/zaria-help.liquid.
   It answers from three places: the knowledge base (templates/page.knowledge.json, edited in the theme
   editor), what the shop itself says today (snippets/zaria-knowledge-live.liquid) and the FAQ page.
   Those pages print their questions and answers as data; this reads the same data, so there is one
   copy of every answer. A question it cannot match goes to WhatsApp with the customer's own words. Nothing the customer types is stored or sent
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

  /* Everyday words. They may add to a match but never make one: "can we come and buy" is not a
     question about where fabrics come from. */
  var WEAK = {};
  'come comes coming take taken use used using piece pieces look looks work working find start keep thing people new good nice best sell help today tomorrow open pick'
    .split(' ').forEach(function (w) { WEAK[w] = 1; });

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
      var got = 0, inTitle = 0, strong = 0;
      qw.forEach(function (w) {
        if (r.q.indexOf(w) > -1) { got += w8[w]; inTitle++; if (!WEAK[w]) strong++; }
        else if (r.a.indexOf(w) > -1) got += w8[w] * 0.45;
      });
      if (!strong) got *= 0.6;
      /* Between two entries that hold the same words, the shorter question is the closer one. */
      var score = got / total + (inTitle / Math.max(r.q.length, 1)) * 0.12;
      if (!top || score > top.score) top = { f: r.f, score: score };
    });
    return top;
  }

  var PLACES = [
    [/\bkids?\b|\bchild(ren)?s?\b|\bgirls?\b|\bbab(y|ies)\b|\bdaughters?\b|\bsons?\b/i, 'Kids Fabric', 'collections/kids-fabric'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\b(plain|solid colou?r|solid fabric)s?\b)/i, 'Plain Fabrics', 'collections/plain-fabric'],
    [/^\W*couture\W*$|\bcouture\b.*\b(fabric|material)s?\b|\b(fabric|material)s?\b.*\bcouture\b/i, 'Couture Fabrics', 'collections/couture-fabric'],
    [/\b(daily|every ?day)\b.*\b(fabric|material)s?\b/i, 'Daily Fabrics', 'collections/daily-fabric'],
    /* The sub categories (client, 2026-12-30), for fabric only: "a lace abaya" is a question about abayas. */
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bzari\b)/i, 'Chiffon Zari', 'collections/chiffon-zari'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bjacquards?\b)/i, 'Silk Jacquard', 'collections/silk-jacquard'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bsoft cottons?\b)/i, 'Soft Cotton', 'collections/soft-cotton'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bcr[eê]pes?\b)/i, 'Crepe', 'collections/crepe'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bhand[- ]?paint(ed|ing)?\b)/i, 'Hand-Painted', 'collections/hand-painted'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\borganzas?\b)/i, 'Organza', 'collections/organza'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\blaces?\b)/i, 'French Lace', 'collections/french-lace'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\b(bead(s|ed|ing)?|sequin(s|ed)?)\b)/i, 'Beaded & Sequin', 'collections/beaded-sequin'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\bembroider(y|ed)\b)/i, 'Machine Embroidered', 'collections/machine-embroidered'],
    [/^(?!.*\b(abaya|jalabi|kaftan|sheila|shayla|scar(f|ves)))(?=.*\b3[- ]?d\b)/i, '3D Fabrics', 'collections/3d-fabric'],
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

  /* These go to the team even when a word in them matches an answer. */
  var FIRST = /\bgift\b|\bwhere('?s| is) my\b|\bnot (received|arrived)\b|\b(genuine|authentic|pure|real)\b(?!.*\bcolou?r)|\b(wholesale|bulk)\b|\b(who|where)\b.*\bmade\b(?!.*\bfabrics?\b)|\bpayments?\b.*\b(fail\w*|declin\w*|not work\w*|problem|error|stuck|pending)|\b(declined|paid but|charged twice|double charged?|confirmation)\b|\b(change|wrong|mistake|update|edit)\b.*\baddress|\b(pick ?up|collect)\b(?!.*\b(return|exchange)\b)|^\W*((what('?s| is) the |the )?(price|cost|rate)|how much)( please| pls)?\W*$/i;

  /* The questions people ask most, each pointed at the FAQ entry that answers it. The answer is still
     the page's own; if that entry is ever taken off the page the match falls through to the words. */
  var KNOWN = [
    /* Knowledge base */
    [/\bhow much (for|is|are) (\d|one|two|three|half|a met)/i, /sold and priced/i],
    [/\bwelcome ?(10|code|offer|discount|coupon)\b|\b(instagram|insta|ad)\b.*\b(code|offer|discount|coupon)\b|\b(code|offer|discount|coupon)\b.*\b(instagram|insta|ad)\b|\b(first (order|time|purchase)|new customer)\b/i, /welcome code/i],
    [/\b(how|where)\b.*\b(use|apply|enter|put|add|redeem)\b.*\b(code|coupon|promo|voucher)|\b(code|coupon|voucher)\b.*\b(not work\w*|doesn'?t work|refused|invalid|where|how)\b/i, /use a discount code/i],
    [/\b(two|2|both|multiple|combine|several)\b.*\b(codes?|coupons?|discounts?)|\b(codes?|coupons?|discounts?)\b.*\b(together|combine\w*)/i, /two codes/i],
    [/\b(offers?|sales?|discounts?|coupons?|promos?|promotions?|codes?|vouchers?|deals?)\b/i, /what offers/i],
    [/\b(cash|cod|instal+ments?|tabby|tamara|pay later|pay on delivery)\b/i, /cash on delivery/i],
    [/\b(safe|secure|trust|scam|fake (site|website|shop))\b/i, /safe to pay/i],
    [/\b(how (can|do|to)( i| we)? pay|payment (methods?|options?)|pay (by|with)|cards?|visa|master ?card|amex|american express|apple pay|google pay|samsung pay)\b/i, /how can i pay/i],
    [/\b(damaged|faulty|defect\w*|torn|stain\w*|broken|wrong (item|piece|colou?r|fabric|order)|not what i ordered)\b/i, /damaged or wrong/i],
    [/\b(track|tracking)\b/i, /track my order/i],
    [/\b(when|how long)\b.*\brefund|\brefund\b.*\b(when|long|days|bank)/i, /get my refund/i],
    [/\bwho pays\b|\b(charge|cost|fee|pay)\w*\b.*\bexchange|\bexchange\b.*\b(charge|cost|fee|free)/i, /delivery on an exchange/i],
    [/\bexchang\w*\b.*\bfabrics?\b|\bfabrics?\b.*\bexchang/i, /exchange a fabric/i],
    [/\b(outside|international\w*|abroad|overseas|worldwide|saudi|ksa|kuwait|qatar|oman|bahrain|gcc|india|uk|usa|europe|pakistan|other countr(y|ies)|another country)\b/i, /outside the uae/i],
    [/\b(how (do|can|to)( i| we)? (order|buy|purchase|place)|place an order|order online)\b(?!.*\b(jalabiya|made|custom|secret))/i, /place an order/i],
    [/\b(wide|width|widths)\b/i, /how wide/i],
    [/\b(shortest|minimum|smallest|least|half a? ?met(er|re))\b/i, /shortest length/i],
    [/\b(kids?|child(ren)?s?|bab(y|ies)|girls?|daughters?|sons?)\b/i, /kids fabric/i],
    [/\b(best|which|what|good|right|suitable|recommend\w*)\b.*\b(fabrics?|materials?)\b.*\b(for|abaya|summer|winter|hot|wedding|eid|ramadan)\b/i, /best for an abaya/i],
    [/\b(which|what|types?|kinds?)\b.*\b(fabrics?|materials?)\b(?!.*\b(need|metre|meter))/i, /which fabrics do you have/i],
    [/\bfabrics?\b.*\b(come from|made in|origin|from where|imported)|\b(where)\b.*\bfabrics?\b.*\bfrom\b|\b(italian|japanese|turkish)\b/i, /fabrics come from/i],
    [/\b(colou?rs?|shade)\b.*\b(match|same|exact\w*|photo|picture|screen|differ\w*|real)|\blook (the same|like the (photo|picture))/i, /colour match/i],
    [/\b(out of stock|sold out|restock\w*|back in stock|available again)\b/i, /out of stock mean/i],
    [/\b(order|buy|make)\b.*\b(made[ -]to[ -]order|secret garden)\b/i, /order a made-to-order/i],
    [/\bsecret garden\b/i, /secret garden collection/i],
    [/^(?!.*\b(fit|size|return|exchange|deliver\w*|long|when)\b).*(\bready[ -]?(to[ -]?wear|made)\b|\brtw\b)/i, /ready-to-wear\?/i],
    [/\bsize (chart|guide)\b|\bmeasurement chart\b/i, /size chart/i],
    [/\b(sheilas?|shaylas?|hijabs?|scarf|scarves)\b/i, /sheilas/i],
    [/\bdeliver\w*\b.*\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|weekends?)\b/i, /how long will/i],
    [/\b(open|opening|closed?|hours|timings?|friday|sunday|weekend)\b/i, /opening hours/i],
    [/\b(visit|showroom|store|shop in person|branch(es)?|boutique|see (it|them|the fabrics?) in person)\b/i, /can i visit/i],
    [/\b(hiring|jobs?|vacanc(y|ies)|careers?|work (with|for) you)\b/i, /hiring/i],
    [/\bbrands?\b|\b(which|what|other) designers?\b|\b(what|who) is freya\b|\b(thera|habka|hbka|after ?nine)\b|th\u00e8ra/i, /which brands/i],
    [/^(?!.*\bdeliver).*\b(company|licen[cs]e|legal|registered|trade licen[cs]e)\b/i, /which company/i],
    [/\b(who (is|are) (zaria|you)|about (zaria|you)|what is zaria)\b/i, /who is zaria/i],
    [/\bwhat (do|can) (you|i) (sell|buy|offer|have)\b/i, /what do you sell/i],
    [/\b(wishlist|wish list|favou?rites?|save (it|this|pieces?|items?))\b/i, /save pieces/i],
    [/\b(contact|e-?mail|phone|whatsapp number|call you|reach you)\b/i, /phone and whatsapp/i],
    [/\bcall\b/i, /phone and whatsapp/i],
    [/\b(come|walk) (in|and|over|to (you|your|the|zaria)|there|by|tomorrow|today|now)\b|\b(can|could|may) (i|we) (come|visit|walk in)\b|\bin person\b|\b(physical|real) (shop|store)\b|\b(are you|you are|based) in (dubai|sharjah|the uae|uae)\b/i, /can i visit/i],
    [/\b(make|sew|stitch|tailor)\b.*\b(dress(es)?|gowns?|abayas?|jalabiyas?|kaftans?|clothes|for me)\b/i, /made-to-measure/i],
    /* FAQ page */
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
    /* "Do you offer cash on delivery" is not a question about offers. */
    question = String(question).replace(/\byou offer\b/gi, 'you have');
    var places = PLACES.filter(function (p) { return p[0].test(question); })
      .filter(function (p, i, all) { return p[1] !== 'All Fabrics' || all.length === 1; }).slice(0, 2);
    if (FIRST.test(question)) return { kind: 'team', places: [] };
    /* "Abaya price": the prices are on the pieces, so show them. */
    if (places.length && !/sheila|shayla|hijab/i.test(question) && /^\W*((what|how much|is|are|the|of|for|an?|your|price|prices|cost|please|do|does)\W+)*[\w &]{3,24}\W+(price|prices|cost)\W*$|^\W*(the )?(price|prices|cost) (of|for)\b/i.test(question)) return { kind: 'browse', places: places };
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
      opener = box.querySelector('[data-zhelp-open]'), mark = box.querySelector('[data-zhelp-mark]');
  var base = (box.getAttribute('data-root') || '/').replace(/\/?$/, '/');
  var faq = null, loading = null, started = false;

  function plain(html) {
    var d = new DOMParser().parseFromString(String(html || '').replace(/<\/(p|li|h\d)>|<br\s*\/?>/gi, '$& '), 'text/html');
    return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  /* A link inside an answer becomes a button under it. Only pages of this shop. */
  function linksIn(html) {
    var d = new DOMParser().parseFromString(String(html || ''), 'text/html');
    return [].slice.call(d.querySelectorAll('a[href^="/"]')).slice(0, 2).map(function (a) {
      var t = a.textContent.trim();
      return { label: t.charAt(0).toUpperCase() + t.slice(1), href: base + a.getAttribute('href').replace(/^\/+/, '') };
    });
  }
  function entry(q, a) { return { q: plain(q), a: plain(a), links: linksIn(a) }; }
  /* One page's questions. A page that cannot be read gives none, and the others still answer. */
  function read(page) {
    return fetch(base + page).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (html) {
      var out = [], doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelectorAll('script[data-zaria-live]').forEach(function (s) {
        try { JSON.parse(s.textContent).forEach(function (e) { out.push(entry(e.q, e.a)); }); } catch (e) { /* left out */ }
      });
      doc.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) {
        try {
          var j = JSON.parse(s.textContent);
          if (j['@type'] === 'FAQPage') (j.mainEntity || []).forEach(function (m) { out.push(entry(m.name, m.acceptedAnswer && m.acceptedAnswer.text)); });
        } catch (e) { /* another page's data, not ours */ }
      });
      return out;
    }).catch(function () { return []; });
  }
  function loadFaq() {
    if (faq) return Promise.resolve(faq);
    if (loading) return loading;
    loading = Promise.all(['pages/faq?view=knowledge', 'pages/faq'].map(read)).then(function (pages) {
      var out = [], seen = {};
      pages[0].concat(pages[1]).forEach(function (e) { if (e.q && e.a && !seen[e.q]) { seen[e.q] = 1; out.push(e); } });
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
      if (c.wa && mark) el.appendChild(mark.content.cloneNode(true));
      el.appendChild(document.createTextNode(c.label));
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
        (d.faq.links || []).forEach(function (l) { links.push(l); });
        /* The welcome code is not in the shop's own data, so the offers answer points to its question. */
        if (/what offers/i.test(d.faq.q) && list.some(function (e) { return /welcome code/i.test(e.q); })) links.push({ label: 'Do you have a welcome code?' });
        if (!links.length && /returns and exchanges policy/i.test(d.faq.a)) links.push({ label: 'Read the policy', href: base + 'policies/refund-policy' });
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
      { label: 'What offers do you have now?' },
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
