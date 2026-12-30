/* دار القلم — صفحة إتمام الطلب */
(function () {
  "use strict";
  var CART_KEY = "daq_cart_v1";
  var CAT = null;

  function readCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || {}; } catch (e) { return {}; } }
  function money(n) { return new Intl.NumberFormat("en-US").format(n) + " " + (CAT ? CAT.site.currency : "ج.م"); }

  function totals(cart) {
    var items = [], count = 0;
    Object.keys(cart).forEach(function (slug) {
      var q = cart[slug];
      var b = CAT.books.filter(function (x) { return x.slug === slug; })[0];
      if (q > 0 && b) { items.push({ slug: slug, title: b.title, qty: q }); count += q; }
    });
    var total = count > 0 ? CAT.pricing.single + CAT.pricing.additional * (count - 1) : 0;
    return { items: items, count: count, total: total };
  }

  function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(String(fr.result)); };
      fr.onerror = reject;
      fr.readAsDataURL(file);
    });
  }

  function shrink(file) {
    // لو الصورة كبيرة، نصغّرها قبل الرفع
    return fileToDataUrl(file).then(function (dataUrl) {
      if (dataUrl.length < 2.5 * 1024 * 1024) { return dataUrl; }
      return new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          var scale = Math.min(1, 1600 / Math.max(img.width, img.height));
          var c = document.createElement("canvas");
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = function () { resolve(dataUrl); };
        img.src = dataUrl;
      });
    });
  }

  function postFormNetlify(fields) {
    var body = new URLSearchParams();
    body.set("form-name", "order");
    Object.keys(fields).forEach(function (k) { body.set(k, fields[k]); });
    return fetch("/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString()
    });
  }

  fetch("catalog.json").then(function (r) { return r.json(); }).then(function (data) {
    CAT = data;
    var cart = readCart();
    var t = totals(cart);
    var wrap = document.getElementById("order-items");
    var totalEl = document.getElementById("order-total");
    var ruleEl = document.getElementById("order-rule");

    if (!t.count) {
      if (wrap) { wrap.innerHTML = '<p class="cart-empty">السلة فاضية. <a href="index.html#books">اختار كتاب</a> الأول.</p>'; }
      var btn = document.getElementById("order-submit");
      if (btn) { btn.disabled = true; }
      return;
    }

    t.items.forEach(function (it) {
      var row = document.createElement("p");
      row.className = "order-item";
      row.innerHTML = "<span>" + it.title + "</span><strong>× " + it.qty + "</strong>";
      wrap.appendChild(row);
    });

    totalEl.textContent = money(t.total);
    ruleEl.textContent = "الإجمالي = " + money(CAT.pricing.single) + " للكتاب الأول + " + money(CAT.pricing.additional) + " لكل كتاب إضافي. الدفع فودافون كاش على " + CAT.site.vodafoneCash + ".";

    var form = document.getElementById("order-form");
    var status = document.getElementById("order-status");
    var submit = document.getElementById("order-submit");

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var name = document.getElementById("f-name").value.trim();
      var contact = document.getElementById("f-contact").value.trim();
      var notes = document.getElementById("f-notes").value.trim();
      var proofInput = document.getElementById("f-proof");

      if (!name || !contact) { status.textContent = "اكتب الاسم ورقم الواتساب."; return; }
      if (!proofInput.files || !proofInput.files[0]) { status.textContent = "ارفع صورة التحويل."; return; }

      submit.disabled = true;
      status.textContent = "بنجهّز الطلب...";

      shrink(proofInput.files[0])
        .then(function (dataUrl) {
          return fetch("/api/order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name,
              contact: contact,
              contactType: /@/.test(contact) ? "email" : "whatsapp",
              notes: notes,
              items: t.items,
              proof: dataUrl
            })
          });
        })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (!res.ok) { throw new Error(res.error || "failed"); }
          var summary = res.items.map(function (i) { return i.title + " × " + i.qty; }).join("، ");
          return postFormNetlify({
            order_id: res.orderId,
            customer: name,
            contact: contact,
            items: summary,
            total: money(res.total),
            notes: notes
          }).then(function () { return res; });
        })
        .then(function (res) {
          try { localStorage.removeItem(CART_KEY); } catch (e) {}
          window.location.href = "order-done.html?id=" + encodeURIComponent(res.orderId);
        })
        .catch(function () {
          submit.disabled = false;
          status.textContent = "حصلت مشكلة في إرسال الطلب. جرّب تاني، أو ابعتلنا على واتساب.";
        });
    });
  });
})();
