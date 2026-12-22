/* Luminary Studio: Navigation, Messwerte, Website-Check, Anfrage-Funnel */
(function () {
  "use strict";
  var currentLang = document.documentElement.lang === "en" ? "en" : "de";
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Kopf und Menü ---------- */
  var head = document.getElementById("kopf"), nav = document.getElementById("nav"), burger = document.querySelector(".burger");
  function onScroll() { head.classList.toggle("on", window.scrollY > 40); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function menu(open) {
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open ? "hidden" : "";
  }
  burger.addEventListener("click", function () { menu(!nav.classList.contains("open")); });
  nav.addEventListener("click", function (e) { if (e.target.closest("a")) menu(false); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && nav.classList.contains("open")) { menu(false); burger.focus(); }
  });
  window.matchMedia("(min-width:1080px)").addEventListener("change", function () { menu(false); });

  /* ---------- Echte Messwerte dieses Seitenaufrufs ---------- */
  var gauge = document.getElementById("messung");
  if (gauge && window.performance && performance.getEntriesByType && "IntersectionObserver" in window) {
    var measure = function () {
      var fcp = performance.getEntriesByName("first-contentful-paint")[0];
      var all = performance.getEntriesByType("navigation").concat(performance.getEntriesByType("resource"));
      if (!fcp || !all.length) return;
      var bytes = 0, hosts = {};
      all.forEach(function (r) {
        bytes += r.transferSize || 0;
        try { var h = new URL(r.name).host; if (h !== location.host) hosts[h] = 1; } catch (e) { /* data: */ }
      });
      var num = function (n, d) { return n.toLocaleString(currentLang === "en" ? "en-GB" : "de-AT", { minimumFractionDigits: d, maximumFractionDigits: d }); };
      var set = function (k, v) { gauge.querySelector('[data-m="' + k + '"]').textContent = v; };
      set("fcp", num(fcp.startTime / 1000, 2) + (currentLang === "en" ? " s" : " Sek."));
      set("kb", bytes > 20000 ? num(bytes / 1024, 0) + " KB" : (currentLang === "en" ? "from cache" : "aus dem Cache"));
      set("ext", String(Object.keys(hosts).length));
      gauge.hidden = false;
    };
    // vor dem Sichtbarwerden messen, damit nichts springt
    new IntersectionObserver(function (e, o) { if (e[0].isIntersecting) { o.disconnect(); measure(); } }, { rootMargin: "900px" })
      .observe(document.getElementById("leistungen"));
  }

  /* ---------- Kontaktformular (Formspree, AJAX) ---------- */
  var form = document.getElementById("kontakt-form");
  var status = document.getElementById("form-status");

  function setStatus(type, de, en) {
    if (!status) return;
    status.className = "form-status " + type;
    status.textContent = currentLang === "en" ? en : de;
  }

  /* ---------- Anfrage-Funnel: Formular Schritt für Schritt ---------- */
  var funnel = null;
  if (form && form.classList.contains("funnel")) {
    funnel = (function () {
      var steps = [].slice.call(form.querySelectorAll(".funnel-step"));
      var bar = form.querySelector(".funnel-bar");
      var count = form.querySelector(".funnel-count");
      var summary = form.querySelector(".funnel-summary");
      var urlField = form.querySelector(".funnel-url");
      var done = form.querySelector(".funnel-done");
      var current = 0;
      var byPointer = false;
      var known = false; // Adresse kam schon aus dem Website-Check

      function val(name) {
        var el = form.querySelector('input[name="' + name + '"]:checked');
        return el ? el.value : "";
      }

      function choiceText(name) {
        var el = form.querySelector('input[name="' + name + '"]:checked');
        return el ? el.parentNode.querySelector(".choice-box").textContent.trim() : "";
      }

      // Website-Check braucht keine Budget-Frage
      function isSkipped(step) {
        var n = step.getAttribute("data-step"), check = val("projekt") === "Kostenloser Website-Check";
        return check && (n === "4" || (n === "3" && known));
      }

      function visibleSteps() {
        return steps.filter(function (s) { return !isSkipped(s); });
      }

      function isComplete(step) {
        var names = {};
        [].forEach.call(step.querySelectorAll('input[type="radio"]'), function (r) { names[r.name] = true; });
        return Object.keys(names).every(function (n) { return !!val(n); });
      }

      function render(focus) {
        var en = currentLang === "en";
        steps.forEach(function (s, i) {
          s.classList.toggle("is-active", i === current);
          // übersprungene Schritte weder prüfen noch senden
          var skip = isSkipped(s);
          [].forEach.call(s.querySelectorAll("input"), function (inp) { inp.disabled = skip && s.getAttribute("data-step") === "4"; });
          var next = s.querySelector(".funnel-next");
          if (next) next.disabled = !isComplete(s);
        });
        if (urlField) urlField.hidden = val("website_vorhanden") !== "Ja";

        var vis = visibleSteps();
        var pos = vis.indexOf(steps[current]) + 1;
        bar.style.transform = "scaleX(" + pos / vis.length + ")";
        count.textContent = (en ? "Step " : "Schritt ") + pos + (en ? " of " : " von ") + vis.length;

        if (steps[current].getAttribute("data-step") === "5") {
          summary.textContent = "";
          var parts = ["projekt", "branche", "budget", "zeitrahmen"].map(choiceText).filter(Boolean);
          if (parts.length) {
            summary.appendChild(document.createTextNode(en ? "Your selection: " : "Ihre Auswahl: "));
            parts.forEach(function (p, i) {
              if (i) summary.appendChild(document.createTextNode(" · "));
              var b = document.createElement("strong");
              b.textContent = p;
              summary.appendChild(b);
            });
          }
        }
        if (focus) {
          var title = steps[current].querySelector(".funnel-title");
          if (title) title.focus({ preventScroll: true });
          var top = form.getBoundingClientRect().top;
          if (top < 70) {
            window.scrollTo({ top: window.pageYOffset + top - 90, behavior: reduceMotion ? "auto" : "smooth" });
          }
        }
      }

      function go(dir) {
        var i = current + dir;
        while (i >= 0 && i < steps.length && isSkipped(steps[i])) i += dir;
        if (i < 0 || i >= steps.length) return;
        current = i;
        render(true);
      }

      form.classList.add("funnel-ready");

      // Klick/Touch auf eine Option springt weiter; Pfeiltasten nicht (Tastatur bestätigt mit „Weiter“)
      form.addEventListener("pointerdown", function (e) { byPointer = !!e.target.closest(".choice"); });
      form.addEventListener("keydown", function () { byPointer = false; });

      form.addEventListener("change", function (e) {
        if (e.target.type !== "radio") return;
        var step = steps[current];
        render(false);
        var wantsUrl = e.target.name === "website_vorhanden" && e.target.value === "Ja";
        if (byPointer && !wantsUrl && isComplete(step) && step.getAttribute("data-step") !== "5") {
          setTimeout(function () { if (steps[current] === step) go(1); }, 260);
        }
        byPointer = false;
      });

      form.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-funnel]");
        if (!btn) return;
        if (btn.getAttribute("data-funnel") === "back") go(-1);
        else if (isComplete(steps[current])) go(1);
      });

      render(false);

      return {
        // Vom Website-Check: Projektart und Adresse sind schon bekannt
        prefillCheck: function (url) {
          form.querySelector('input[name="projekt"][value="Kostenloser Website-Check"]').checked = true;
          form.querySelector('input[name="website_vorhanden"][value="Ja"]').checked = true;
          form.querySelector('[name="website_url"]').value = url;
          form.classList.remove("is-done");
          done.hidden = true;
          known = true;
          current = 0;
          go(1);
        },
        isLast: function () { return steps[current].getAttribute("data-step") === "5"; },
        next: function () { if (isComplete(steps[current])) go(1); },
        subject: function () {
          return "Neue Anfrage: " + [val("projekt"), val("branche")].filter(Boolean).join(" · ");
        },
        finish: function () {
          // Beim Website-Check ist der Termin nur zweite Wahl (andere Texte, Button dezenter)
          done.setAttribute("data-variant", val("projekt") === "Kostenloser Website-Check" ? "check" : "default");
          form.reset();
          current = 0;
          known = false;
          render(false);
          form.classList.add("is-done");
          done.hidden = false;
          done.focus();
        }
      };
    })();
  }

  /* Fehlermeldungen direkt am Feld */
  function validate() {
    var en = currentLang === "en", first = null;
    var msg = {
      name: en ? "Please enter your name." : "Bitte geben Sie Ihren Namen ein.",
      email: en ? "Please enter a valid email address, e.g. you@example.com." : "Bitte geben Sie eine gültige E-Mail-Adresse ein, z. B. sie@beispiel.at.",
      consent: en ? "Please agree so that we may process your request." : "Bitte stimmen Sie zu, damit wir Ihre Anfrage bearbeiten dürfen."
    };
    [["cf-name", msg.name], ["cf-email", msg.email], ["cf-consent", msg.consent]].forEach(function (f) {
      var el = document.getElementById(f[0]), id = f[0] + "-e", p = document.getElementById(id);
      var bad = !el.checkValidity() || (el.type === "text" && !el.value.trim());
      if (!p) {
        p = document.createElement("p"); p.id = id; p.className = "fe";
        (el.closest(".form-consent") || el).insertAdjacentElement("afterend", p);
        el.setAttribute("aria-describedby", id);
        el.addEventListener("input", function () { p.textContent = ""; el.removeAttribute("aria-invalid"); });
      }
      p.textContent = bad ? f[1] : "";
      if (bad) { el.setAttribute("aria-invalid", "true"); first = first || el; } else el.removeAttribute("aria-invalid");
    });
    if (first) first.focus();
    return !first;
  }

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();

      // Enter in einem frühen Schritt = weiter, nicht absenden
      if (funnel && !funnel.isLast()) {
        funnel.next();
        return;
      }

      // Honeypot: still verwerfen
      var gotcha = form.querySelector('[name="_gotcha"]');
      if (gotcha && gotcha.value) return;

      if (!validate()) return;

      var subject = form.querySelector('[name="_subject"]');
      if (funnel && subject) subject.value = funnel.subject();

      var submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      setStatus("", "Wird gesendet …", "Sending …");

      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      })
        .then(function (res) {
          if (res.ok) {
            setStatus("", "", "");
            if (funnel) {
              funnel.finish();
            } else {
              form.reset();
              setStatus(
                "ok",
                "Danke! Ihre Nachricht ist angekommen. Wir melden uns in der Regel innerhalb von 24 Stunden.",
                "Thank you! Your message has been received. We usually reply within 24 hours."
              );
            }
          } else {
            setStatus(
              "err",
              "Das hat leider nicht geklappt. Bitte versuchen Sie es erneut oder schreiben Sie an info@luminary-studio.at.",
              "Something went wrong. Please try again or email info@luminary-studio.at."
            );
          }
        })
        .catch(function () {
          setStatus(
            "err",
            "Keine Verbindung. Bitte prüfen Sie Ihr Internet und versuchen Sie es erneut.",
            "No connection. Please check your internet and try again."
          );
        })
        .then(function () {
          if (submitBtn) submitBtn.disabled = false;
        });
    });
  }

  /* ---------- Website-Check: Adresse in den Funnel übernehmen ---------- */
  var check = document.getElementById("check-form");
  if (check && funnel) {
    check.addEventListener("submit", function (e) {
      e.preventDefault();
      var input = document.getElementById("check-url"), err = document.getElementById("check-err");
      var url = input.value.trim();
      var ok = /^(https?:\/\/)?([^\s\/.]+\.)+[^\s\/.]{2,}(\/\S*)?$/i.test(url);
      err.textContent = ok ? "" : currentLang === "en" ? "Please enter an address such as www.your-website.com." : "Bitte geben Sie eine Adresse ein, z. B. www.ihre-website.at.";
      input.setAttribute("aria-invalid", String(!ok));
      if (!ok) { input.focus(); return; }
      funnel.prefillCheck(url);
      document.getElementById("kontakt").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    });
  }
})();
