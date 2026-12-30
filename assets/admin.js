/* دار القلم — صفحة الطلبات (محمية بكلمة سر) */
(function () {
  "use strict";
  var PW_KEY = "daq_admin_pw";
  var pw = sessionStorage.getItem(PW_KEY) || "";

  var login = document.getElementById("login");
  var panel = document.getElementById("panel");
  var ordersEl = document.getElementById("orders");
  var countEl = document.getElementById("count");
  var loginStatus = document.getElementById("login-status");

  function api(payload) {
    payload.password = pw;
    return fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function showLogin(msg) {
    panel.hidden = true;
    login.hidden = false;
    if (msg) loginStatus.textContent = msg;
  }

  function renderOrder(o) {
    var card = el("article", "order-card");

    var head = el("div", "order-head");
    head.appendChild(el("strong", "order-id", o.id));
    var badge = el("span", "order-badge " + (o.status === "fulfilled" ? "ok" : "pending"), o.status === "fulfilled" ? "تم" : "منتظر");
    head.appendChild(badge);
    card.appendChild(head);

    card.appendChild(el("p", "order-meta", o.name + " — " + o.contact + " · " + new Date(o.createdAt).toLocaleString("ar-EG")));
    var items = (o.items || []).map(function (i) { return i.title + " × " + i.qty; }).join("، ");
    card.appendChild(el("p", "order-meta", items));
    card.appendChild(el("p", "order-total-line", "الإجمالي: " + o.total + " ج.م"));
    if (o.notes) card.appendChild(el("p", "order-meta", "ملاحظات: " + o.notes));

    var proofBox = el("div", "proof-box");
    proofBox.appendChild(el("p", "hint", "بنجيب صورة التحويل..."));
    card.appendChild(proofBox);
    if (o.hasProof) {
      api({ action: "proof", orderId: o.id }).then(function (r) {
        proofBox.innerHTML = "";
        if (r && r.dataUrl) {
          var img = document.createElement("img");
          img.className = "proof-img";
          img.src = r.dataUrl;
          img.alt = "صورة التحويل للطلب " + o.id;
          img.loading = "lazy";
          proofBox.appendChild(img);
        } else {
          proofBox.appendChild(el("p", "hint", "مفيش صورة محفوظة للطلب ده."));
        }
      });
    } else {
      proofBox.innerHTML = "";
      proofBox.appendChild(el("p", "hint", "الطلب اتبعت من غير صورة تحويل."));
    }

    var actions = el("div", "order-actions");
    if (o.status !== "fulfilled") {
      var ok = el("button", "btn btn-gold", "تم — ابعت اللينك");
      ok.type = "button";
      ok.addEventListener("click", function () {
        ok.disabled = true;
        ok.textContent = "بنجهّز اللينك...";
        api({ action: "fulfill", orderId: o.id, days: 7, uses: 3 }).then(function (r) {
          if (!r.ok) {
            ok.disabled = false;
            ok.textContent = "تم — ابعت اللينك";
            var why = r.error === "no_files" ? "مفيش ملف PDF مرفوع للكتاب ده. ارفعه من قسم «رفع ملف كتاب» تحت." : "حصلت مشكلة: " + (r.error || "");
            alert(why);
            return;
          }
          var box = el("div", "deliver-box");
          box.appendChild(el("p", "hint", "لينك التحميل (شغّال ٧ أيام / ٣ تحميلات):"));
          (r.links || []).forEach(function (l) {
            var p = el("p", "order-meta");
            var a = document.createElement("a");
            a.href = l.url; a.textContent = l.url; a.target = "_blank"; a.rel = "noopener";
            p.appendChild(el("strong", null, l.title + ": "));
            p.appendChild(a);
            box.appendChild(p);
          });
          if (r.wa) {
            var wa = document.createElement("a");
            wa.className = "btn btn-gold btn-full";
            wa.href = r.wa; wa.target = "_blank"; wa.rel = "noopener";
            wa.textContent = "ابعت اللينك على واتساب العميل";
            box.appendChild(wa);
          } else {
            box.appendChild(el("p", "hint", "العميل كتب إيميل — ابعتله اللينك يدويًا: " + (r.waText || "")));
          }
          var copy = el("button", "copy", "انسخ نص الرسالة");
          copy.type = "button";
          copy.addEventListener("click", function () {
            navigator.clipboard.writeText(r.waText || "").then(function () {
              copy.textContent = "تم النسخ";
            }, function () {});
          });
          box.appendChild(copy);
          card.appendChild(box);
          ok.textContent = "تم ✓";
        });
      });
      actions.appendChild(ok);
    } else {
      (o.links || []).forEach(function (l) {
        var p = el("p", "order-meta");
        var a = document.createElement("a");
        a.href = l.url; a.textContent = l.url; a.target = "_blank"; a.rel = "noopener";
        p.appendChild(el("strong", null, l.title + ": "));
        p.appendChild(a);
        actions.appendChild(p);
      });
    }
    card.appendChild(actions);
    return card;
  }

  function load() {
    api({ action: "list" }).then(function (r) {
      if (!r || r.error === "unauthorized") { pw = ""; sessionStorage.removeItem(PW_KEY); showLogin("كلمة السر غلط."); return; }
      if (!r.ok) { showLogin("حصلت مشكلة في التحميل. جرّب تاني."); return; }
      login.hidden = true;
      panel.hidden = false;
      countEl.textContent = r.count + " طلب";
      ordersEl.innerHTML = "";
      if (!r.orders.length) {
        ordersEl.appendChild(el("p", "cart-empty", "مفيش طلبات لسه."));
      }
      r.orders.forEach(function (o) { ordersEl.appendChild(renderOrder(o)); });
    });
  }

  login.addEventListener("submit", function (ev) {
    ev.preventDefault();
    pw = document.getElementById("pw").value;
    sessionStorage.setItem(PW_KEY, pw);
    load();
  });

  var refresh = document.getElementById("refresh");
  if (refresh) refresh.addEventListener("click", load);

  var uploadForm = document.getElementById("upload-form");
  if (uploadForm) {
    uploadForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var slug = document.getElementById("u-slug").value.trim();
      var file = document.getElementById("u-file").files[0];
      var st = document.getElementById("upload-status");
      if (!slug || !file) { st.textContent = "اكتب المفتاح واختار الملف."; return; }
      st.textContent = "بنرفع...";
      var fr = new FileReader();
      fr.onload = function () {
        api({ action: "upload", slug: slug, dataBase64: String(fr.result) }).then(function (r) {
          st.textContent = r.ok ? "اترفع: " + slug + ".pdf (" + Math.round(r.bytes / 1024) + " كيلوبايت)" : "فشل: " + (r.error || "");
        });
      };
      fr.readAsDataURL(file);
    });
  }

  if (pw) load(); else showLogin("");
})();
