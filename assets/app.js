/* دار القلم — متجر الكتب
   كل البيانات من catalog.json. مفيش كتاب مكتوب في الكود،
   فإضافة كتاب = سطر جديد في الملف ده بس. */
(function () {
  "use strict";

  var CART_KEY = "daq_cart_v1";
  var CAT = null;

  /* ---------- أدوات صغيرة ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text !== undefined && text !== null) { n.textContent = text; }
    return n;
  }

  function money(n) { return new Intl.NumberFormat("en-US").format(n) + " " + CAT.site.currency; }

  function normalize(t) {
    return String(t || "")
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/[ؤئ]/g, "ء")
      .toLowerCase()
      .trim();
  }

  function waLink(text) {
    return "https://wa.me/" + CAT.site.whatsapp + "?text=" + encodeURIComponent(text);
  }

  function categoryOf(id) {
    for (var i = 0; i < CAT.categories.length; i++) {
      if (CAT.categories[i].id === id) { return CAT.categories[i]; }
    }
    return null;
  }

  function bookBySlug(slug) {
    for (var i = 0; i < CAT.books.length; i++) {
      if (CAT.books[i].slug === slug) { return CAT.books[i]; }
    }
    return null;
  }

  function bookHref(b) { return "book.html?slug=" + encodeURIComponent(b.slug); }

  function hasPrice(b) { return b.price !== null && b.price !== undefined && b.price !== "" && b.price !== 0; }

  function priceLabel(b) { return hasPrice(b) ? money(b.price) : "قريبًا"; }

  function qtyWords(n) {
    if (n === 1) { return "نسخة واحدة"; }
    if (n === 2) { return "نسختان"; }
    if (n >= 3 && n <= 10) { return n + " نسخ"; }
    return n + " نسخة";
  }

  /* ---------- السلة ---------- */

  function readCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch (e) { return {}; }
  }

  function writeCart(cart) {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    paintBadge();
  }

  function addToCart(slug, qty) {
    var cart = readCart();
    cart[slug] = (cart[slug] || 0) + (qty || 1);
    writeCart(cart);
    return cart;
  }

  function setQty(slug, qty) {
    var cart = readCart();
    if (qty <= 0) { delete cart[slug]; } else { cart[slug] = qty; }
    writeCart(cart);
    return cart;
  }

  function cartTotals(cart) {
    var items = [];
    var count = 0;
    Object.keys(cart).forEach(function (slug) {
      var q = cart[slug];
      var b = bookBySlug(slug);
      if (q > 0 && b) { items.push({ book: b, qty: q }); count += q; }
    });
    var total = 0;
    if (count > 0) { total = CAT.pricing.single + CAT.pricing.additional * (count - 1); }
    var full = 0;
    items.forEach(function (it) { full += (hasPrice(it.book) ? it.book.price : CAT.pricing.single) * it.qty; });
    return { items: items, count: count, total: total, full: full, saved: full - total };
  }

  function paintBadge() {
    var t = cartTotals(readCart());
    $$("[data-cart-count]").forEach(function (n) {
      n.textContent = t.count > 0 ? String(t.count) : "";
      n.hidden = t.count === 0;
    });
    $$("[data-cart-total]").forEach(function (n) {
      n.textContent = t.count > 0 ? money(t.total) : "";
    });
  }

  /* ---------- رسالة الواتساب ---------- */

  function orderMessage(t) {
    var lines = ["السلام عليكم، عايز أطلب من " + CAT.site.name + ":"];
    t.items.forEach(function (it) {
      lines.push("• " + it.book.title + " — " + qtyWords(it.qty) + " (PDF)");
    });
    lines.push("عدد الكتب: " + t.count);
    lines.push("الإجمالي: " + money(t.total));
    if (t.count > 1) {
      lines.push("(" + money(CAT.pricing.single) + " للكتاب الأول + " + money(CAT.pricing.additional) + " لكل كتاب إضافي)");
    }
    lines.push("الدفع: فودافون كاش على " + CAT.site.vodafoneCash + "، والملف يتبعت على واتساب بعد التحويل.");
    return lines.join("\n");
  }

  function singleMessage(b) {
    var lines = ["السلام عليكم، عايز أطلب نسخة PDF من كتاب «" + b.title + "» — " + priceLabel(b) + "."];
    lines.push("ولو طلبت أكتر من كتاب، الكتاب بـ" + money(CAT.pricing.additional) + ".");
    return lines.join("\n");
  }

  /* ---------- عناصر مشتركة ---------- */

  function waIcon() {
    return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm0 18.13h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.19 8.19 0 0 1-1.26-4.36c0-4.54 3.7-8.23 8.25-8.23a8.2 8.2 0 0 1 8.24 8.24c0 4.54-3.7 8.21-8.24 8.21Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.23.25-.87.85-.87 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.14-1.18-.06-.11-.22-.17-.47-.29Z"/></svg>';
  }

  function card(b) {
    var c = make("article", "card");

    var cov = make("div", "card-cover");
    var a = make("a");
    a.href = bookHref(b);
    a.setAttribute("tabindex", "-1");
    a.setAttribute("aria-hidden", "true");
    var img = make("img");
    img.src = b.cover;
    img.alt = "غلاف كتاب «" + b.title + "»";
    img.loading = "lazy";
    img.width = 900;
    img.height = 1287;
    a.appendChild(img);
    cov.appendChild(a);
    c.appendChild(cov);

    var body = make("div", "card-body");
    (b.flags || []).forEach(function (f) {
      body.appendChild(make("p", "card-flag", f));
    });

    var h3 = make("h3", "card-title");
    var tl = make("a", null, b.title);
    tl.href = bookHref(b);
    h3.appendChild(tl);
    body.appendChild(h3);

    var cat = categoryOf(b.category);
    if (cat) { body.appendChild(make("p", "card-cat", cat.name)); }
    body.appendChild(make("p", "card-line", b.line));

    var meta = make("p", "card-meta");
    meta.appendChild(make("span", null, new Intl.NumberFormat("en-US").format(b.pages) + " صفحة"));
    meta.appendChild(make("span", "dot"));
    meta.appendChild(make("span", "card-price", priceLabel(b)));
    body.appendChild(meta);

    if (hasPrice(b)) {
      var buyRow = make("div", "card-buy");
      var buy = make("button", "btn btn-gold");
      buy.type = "button";
      buy.innerHTML = "<span>اشتري</span>";
      buy.addEventListener("click", function () {
        addToCart(b.slug, 1);
        window.location.href = "order.html";
      });
      buyRow.appendChild(buy);

      var add = make("button", "btn btn-ghost btn-cart");
      add.type = "button";
      add.setAttribute("aria-label", "أضف «" + b.title + "» للسلة");
      add.textContent = "أضف للسلة";
      add.addEventListener("click", function () {
        addToCart(b.slug, 1);
        add.classList.add("added");
        add.textContent = "اتضاف ✓";
        setTimeout(function () { add.textContent = "أضف للسلة"; add.classList.remove("added"); }, 1500);
      });
      buyRow.appendChild(add);
      body.appendChild(buyRow);

      var pay = make("p", "card-pay");
      pay.appendChild(make("span", "card-pay-label", "فودافون كاش"));
      pay.appendChild(make("strong", "card-pay-num", CAT.site.vodafoneCash));
      body.appendChild(pay);
    } else {
      var soon = make("span", "btn btn-ghost btn-full btn-soon", "قريبًا");
      body.appendChild(soon);
    }

    var more = make("p", "card-more");
    var ml = make("a", null, "تفاصيل الكتاب");
    ml.href = bookHref(b);
    more.appendChild(ml);
    body.appendChild(more);

    c.appendChild(body);
    return c;
  }

  /* ---------- الصفحة الرئيسية ---------- */

  function renderHome() {
    var grid = $("#book-grid");
    if (!grid) { return; }

    var params = new URLSearchParams(window.location.search);
    var activeCat = params.get("cat") || "all";

    var q = $("#q");
    var chips = $("#chips");
    var empty = $("#empty");

    var list = [{ id: "all", name: "كل الكتب" }].concat(CAT.categories);
    list.forEach(function (c) {
      var btn = make("button", "chip", c.name);
      btn.type = "button";
      btn.setAttribute("aria-pressed", c.id === activeCat ? "true" : "false");
      btn.addEventListener("click", function () {
        activeCat = c.id;
        $$(".chip", chips).forEach(function (x) { x.setAttribute("aria-pressed", x === btn ? "true" : "false"); });
        render();
      });
      chips.appendChild(btn);
    });

    function render() {
      var term = normalize(q ? q.value : "");
      while (grid.firstChild) { grid.removeChild(grid.firstChild); }
      var shown = 0;
      var books = CAT.books.slice().sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); });
      books.forEach(function (b) {
        if (activeCat !== "all" && b.category !== activeCat) { return; }
        if (term && normalize(b.title + " " + b.line + " " + (b.tags || []).join(" ") + " " + ((categoryOf(b.category) || {}).name || "")).indexOf(term) === -1) { return; }
        grid.appendChild(card(b));
        shown++;
      });
      if (empty) { empty.hidden = shown !== 0; }
      var count = $("#book-count");
      if (count) { count.textContent = shown === 1 ? "كتاب واحد" : (shown === 2 ? "كتابان" : shown + " كتب"); }
      var title = $("#books-title");
      if (title) {
        var c = activeCat === "all" ? null : categoryOf(activeCat);
        title.textContent = c ? c.name : "المكتبة";
        var sub = $("#books-sub");
        if (sub) { sub.textContent = c ? c.desc : "كل كتب الدار في مكان واحد. ابحث بالاسم، أو اختار قسم، أو أضف للسلة واطلب من صفحة الطلب."; }
      }
    }

    if (q) { q.addEventListener("input", render); }
    render();
  }

  function renderCategories() {
    var wrap = $("#cat-grid");
    if (!wrap) { return; }
    CAT.categories.forEach(function (c) {
      var n = CAT.books.filter(function (b) { return b.category === c.id; }).length;
      var a = make("a", "cat-tile");
      a.href = "index.html?cat=" + encodeURIComponent(c.id) + "#books";
      a.appendChild(make("span", "cat-name", c.name));
      a.appendChild(make("span", "cat-count", n === 0 ? "قريبًا" : (n === 1 ? "كتاب واحد" : (n === 2 ? "كتابان" : n + " كتب"))));
      wrap.appendChild(a);
    });
  }

  /* ---------- الباقات ---------- */

  function renderBundles() {
    var wrap = $("#bundle-grid");
    if (!wrap) { return; }
    var single = CAT.pricing.single;
    var extra = CAT.pricing.additional;

    function bundleCard(count, label, note) {
      var total = single + extra * (count - 1);
      var c = make("div", "bundle-card");
      c.appendChild(make("p", "bundle-kicker", "باقة"));
      c.appendChild(make("h3", "bundle-title", count + " كتب"));
      var price = make("p", "bundle-price");
      price.appendChild(make("strong", null, money(total)));
      price.appendChild(make("span", null, " بدل " + money(single * count)));
      c.appendChild(price);
      c.appendChild(make("p", "bundle-note", note));
      var a = make("a", "btn btn-gold btn-full", label);
      a.href = "index.html#books";
      c.appendChild(a);
      return c;
    }

    wrap.appendChild(bundleCard(3, "اختار ٣ كتب", "الكتاب الأول " + money(single) + " وكل كتاب بعده بـ" + money(extra)));
    wrap.appendChild(bundleCard(5, "اختار ٥ كتب", "نفس القاعدة، وتوفير " + money(single * 5 - (single + extra * 4))));
  }

  /* ---------- صفحة «كل الكتب» ---------- */

  function renderAll() {
    var grid = $("#book-grid");
    if (!grid) { return; }

    var n = CAT.books.length;
    var bundleTotal = CAT.pricing.single + CAT.pricing.additional * (n - 1);
    var fullTotal = CAT.pricing.single * n;

    var box = $("#library-bundle");
    if (box) {
      box.appendChild(make("p", "bundle-kicker", "باقة المكتبة كلها"));
      var t = make("h2", "bundle-title-lg", n + " كتب");
      box.appendChild(t);
      var price = make("p", "bundle-price-lg");
      price.appendChild(make("strong", null, money(bundleTotal)));
      price.appendChild(make("span", null, " بدل " + money(fullTotal)));
      box.appendChild(price);
      box.appendChild(make("p", "bundle-note",
        "الكتاب الأول " + money(CAT.pricing.single) + "، وكل كتاب بعده بـ" + money(CAT.pricing.additional) +
        ". السعر بيتحسب لوحده لما المكتبة تكبر."));

      var buyAll = make("button", "btn btn-gold btn-full", "اشتري المكتبة كلها");
      buyAll.type = "button";
      buyAll.addEventListener("click", function () {
        CAT.books.forEach(function (b) { addToCart(b.slug, 1); });
        window.location.href = "order.html";
      });
      box.appendChild(buyAll);

      var addAll = make("button", "btn btn-ghost btn-full", "أضف الكل للسلة");
      addAll.type = "button";
      addAll.addEventListener("click", function () {
        CAT.books.forEach(function (b) { addToCart(b.slug, 1); });
        window.location.href = "cart.html";
      });
      box.appendChild(addAll);
    }

    CAT.books.forEach(function (b) { grid.appendChild(card(b)); });
    var count = $("#book-count");
    if (count) { count.textContent = n === 1 ? "كتاب واحد" : (n === 2 ? "كتابان" : n + " كتب"); }
  }

  /* ---------- صفحة الكتاب ---------- */

  function renderBook() {
    var wrap = $("#book-detail");
    if (!wrap) { return; }

    var slug = new URLSearchParams(window.location.search).get("slug") || "";
    var b = bookBySlug(slug);

    if (!b) {
      wrap.appendChild(make("h1", null, "الكتاب مش موجود"));
      var p = make("p", "book-desc", "يمكن الرابط قديم أو فيه غلطة. ارجع للمكتبة وشوف كل اللي عندنا.");
      wrap.appendChild(p);
      var back = make("a", "btn btn-gold", "كل الكتب");
      back.href = "index.html#books";
      wrap.appendChild(back);
      return;
    }

    document.title = b.title + " — " + CAT.site.name;

    var cov = make("div", "book-cover");
    var img = make("img");
    img.src = b.cover;
    img.alt = "غلاف كتاب «" + b.title + "»";
    img.width = 900;
    img.height = 1287;
    cov.appendChild(img);
    wrap.appendChild(cov);

    var info = make("div", "book-info");
    info.appendChild(make("h1", null, b.title));

    var cat = categoryOf(b.category);
    if (cat) {
      var cl = make("a", "book-cat", cat.name);
      cl.href = "index.html?cat=" + encodeURIComponent(cat.id) + "#books";
      info.appendChild(cl);
    }

    info.appendChild(make("p", "book-desc", b.line));

    var specs = make("div", "book-specs");
    var pagesSpec = make("span");
    pagesSpec.innerHTML = "الصفحات: <strong>" + new Intl.NumberFormat("en-US").format(b.pages) + "</strong>";
    specs.appendChild(pagesSpec);
    var priceSpec = make("span");
    priceSpec.innerHTML = "السعر: <strong>" + priceLabel(b) + "</strong>";
    specs.appendChild(priceSpec);
    var fmtSpec = make("span");
    fmtSpec.innerHTML = "الصيغة: <strong>" + CAT.site.format + " — يُبعت على واتساب</strong>";
    specs.appendChild(fmtSpec);
    info.appendChild(specs);

    var actions = make("p", "book-actions");

    if (hasPrice(b)) {
      var add = make("button", "btn btn-gold");
      add.type = "button";
      add.innerHTML = "<span>أضف للسلة</span>";
      add.addEventListener("click", function () {
        addToCart(b.slug, 1);
        window.location.href = "cart.html";
      });
      actions.appendChild(add);

      var order = make("a", "btn btn-ghost");
      order.href = waLink(singleMessage(b));
      order.target = "_blank";
      order.rel = "noopener";
      order.innerHTML = waIcon() + "<span>اطلب على واتساب</span>";
      actions.appendChild(order);
    } else {
      actions.appendChild(make("span", "btn btn-ghost btn-soon", "قريبًا"));
    }
    info.appendChild(actions);

    if (hasPrice(b)) {
      info.appendChild(make("p", "book-offer",
        "لو طلبت أكتر من كتاب: الكتاب الأول " + money(CAT.pricing.single) + "، وكل كتاب إضافي بـ" + money(CAT.pricing.additional) + "."));
    }

    var backLink = make("a", "back-link", "→ رجوع لكل الكتب");
    backLink.href = "index.html#books";
    info.appendChild(backLink);

    wrap.appendChild(info);

    /* كتب من نفس القسم */
    var related = CAT.books.filter(function (x) { return x.category === b.category && x.slug !== b.slug; });
    var relWrap = $("#related");
    if (relWrap && related.length) {
      relWrap.hidden = false;
      var rGrid = $("#related-grid");
      related.forEach(function (r) { rGrid.appendChild(card(r)); });
    }
  }

  /* ---------- السلة وصفحة الطلب ---------- */

  function renderCart() {
    var wrap = $("#cart");
    if (!wrap) { return; }

    var cart = readCart();
    var t = cartTotals(cart);

    if (!t.count) {
      wrap.appendChild(make("p", "cart-empty", "السلة فاضية. اختار كتاب من المكتبة وابدأ الطلب."));
      var a = make("a", "btn btn-gold", "تصفّح الكتب");
      a.href = "index.html#books";
      wrap.appendChild(a);
      return;
    }

    var list = make("div", "cart-list");
    t.items.forEach(function (it) {
      var row = make("div", "cart-row");

      var thumb = make("div", "cart-thumb");
      var img = make("img");
      img.src = it.book.cover;
      img.alt = "غلاف «" + it.book.title + "»";
      img.width = 900;
      img.height = 1287;
      thumb.appendChild(img);
      row.appendChild(thumb);

      var mid = make("div", "cart-mid");
      var tl = make("a", "cart-title", it.book.title);
      tl.href = bookHref(it.book);
      mid.appendChild(tl);
      var cat = categoryOf(it.book.category);
      if (cat) { mid.appendChild(make("p", "cart-cat", cat.name + " · " + new Intl.NumberFormat("en-US").format(it.book.pages) + " صفحة")); }

      var qty = make("div", "qty");
      var minus = make("button", "qty-btn", "−");
      minus.type = "button";
      minus.setAttribute("aria-label", "قلّل عدد النسخ");
      var val = make("span", "qty-val", String(it.qty));
      var plus = make("button", "qty-btn", "+");
      plus.type = "button";
      plus.setAttribute("aria-label", "زوّد عدد النسخ");
      qty.appendChild(plus);
      qty.appendChild(val);
      qty.appendChild(minus);

      minus.addEventListener("click", function () { setQty(it.book.slug, it.qty - 1); renderCartPage(); });
      plus.addEventListener("click", function () { setQty(it.book.slug, it.qty + 1); renderCartPage(); });

      var rm = make("button", "cart-remove", "شيل");
      rm.type = "button";
      rm.addEventListener("click", function () { setQty(it.book.slug, 0); renderCartPage(); });

      mid.appendChild(qty);
      mid.appendChild(rm);
      row.appendChild(mid);
      list.appendChild(row);
    });
    wrap.appendChild(list);

    var box = make("div", "total-box");
    var rows = make("div", "total-rows");
    var r1 = make("p", "total-row");
    r1.appendChild(make("span", null, "عدد الكتب"));
    r1.appendChild(make("strong", null, String(t.count)));
    rows.appendChild(r1);

    var r2 = make("p", "total-row");
    r2.appendChild(make("span", null, "سعر الكتاب الأول"));
    r2.appendChild(make("strong", null, money(CAT.pricing.single)));
    rows.appendChild(r2);

    if (t.count > 1) {
      var r3 = make("p", "total-row");
      r3.appendChild(make("span", null, "كل كتاب إضافي × " + (t.count - 1)));
      r3.appendChild(make("strong", null, money(CAT.pricing.additional * (t.count - 1))));
      rows.appendChild(r3);
      var r4 = make("p", "total-row total-saved");
      r4.appendChild(make("span", null, "بتوفّر"));
      r4.appendChild(make("strong", null, money(t.saved)));
      rows.appendChild(r4);
    }

    var rT = make("p", "total-row total-big");
    rT.appendChild(make("span", null, "الإجمالي"));
    rT.appendChild(make("strong", null, money(t.total)));
    rows.appendChild(rT);
    box.appendChild(rows);

    var pay = make("p", "cart-note");
    pay.textContent = "الدفع فودافون كاش على " + CAT.site.vodafoneCash + "، والملف يتبعت على واتساب بعد التحويل.";
    box.appendChild(pay);

    var go = make("a", "btn btn-gold btn-full", "كمّل الطلب وارفع التحويل");
    go.href = "order.html";
    box.appendChild(go);

    var wa = make("a", "btn btn-ghost btn-full");
    wa.href = waLink(orderMessage(t));
    wa.target = "_blank";
    wa.rel = "noopener";
    wa.innerHTML = waIcon() + "<span>كمّل الطلب على واتساب</span>";
    box.appendChild(wa);

    /* بوابة الدفع الإلكتروني (Paymob / Fawry): تتفعّل من catalog.json
       -> onlinePayment.enabled = true، وبعدها بتحط رابط الدفع في provider. */
    if (CAT.onlinePayment && CAT.onlinePayment.enabled && CAT.onlinePayment.provider) {
      var online = make("a", "btn btn-ghost btn-full", "ادفع بالفيزا / المحفظة");
      online.href = CAT.onlinePayment.provider;
      box.appendChild(online);
    }

    var copyRow = make("div", "phone-row");
    copyRow.appendChild(make("span", "phone", CAT.site.vodafoneCash));
    var copy = make("button", "copy", "انسخ الرقم");
    copy.type = "button";
    copy.addEventListener("click", function () {
      var done = function () {
        copy.textContent = "تم النسخ";
        setTimeout(function () { copy.textContent = "انسخ الرقم"; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(CAT.site.vodafoneCash).then(done, function () {});
      } else {
        var ta = document.createElement("textarea");
        ta.value = CAT.site.vodafoneCash;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });
    copyRow.appendChild(copy);
    box.appendChild(copyRow);

    wrap.appendChild(box);
  }

  function renderCartPage() {
    var wrap = $("#cart");
    if (!wrap) { return; }
    while (wrap.firstChild) { wrap.removeChild(wrap.firstChild); }
    renderCart();
  }

  /* ---------- التذييل والأرقام ---------- */

  function paintGlobals() {
    $$("[data-site-name]").forEach(function (n) { n.textContent = CAT.site.name; });
    $$("[data-whatsapp-display]").forEach(function (n) { n.textContent = CAT.site.whatsappDisplay; });
    $$("[data-vodafone]").forEach(function (n) { n.textContent = CAT.site.vodafoneCash; });
    $$("[data-currency]").forEach(function (n) { n.textContent = CAT.site.currency; });
    $$("[data-single-price]").forEach(function (n) { n.textContent = money(CAT.pricing.single); });
    $$("[data-additional-price]").forEach(function (n) { n.textContent = money(CAT.pricing.additional); });
    $$("[data-year]").forEach(function (n) { n.textContent = String(new Date().getFullYear()); });
    $$("[data-wa]").forEach(function (a) {
      a.href = waLink("السلام عليكم، عايز أستفسر عن كتب " + CAT.site.name + ".");
      a.target = "_blank";
      a.rel = "noopener";
    });
  }

  /* ---------- تشغيل ---------- */

  function boot(data) {
    CAT = data;
    paintGlobals();
    paintBadge();

    var page = document.body.getAttribute("data-page");
    if (page === "home") { renderCategories(); renderBundles(); renderHome(); }
    if (page === "book") { renderBook(); }
    if (page === "all") { renderAll(); }
    if (page === "cart") { renderCart(); }
  }

  fetch("catalog.json", { cache: "no-cache" })
    .then(function (r) { return r.json(); })
    .then(boot)
    .catch(function (err) {
      var grid = document.getElementById("book-grid") || document.getElementById("book-detail") || document.getElementById("cart");
      if (grid) {
        grid.innerHTML = '<p class="cart-empty">مش قادرين نحمّل الكتب دلوقتي. جرّب تحديث الصفحة، أو كلمنا على واتساب.</p>';
      }
    });
})();
