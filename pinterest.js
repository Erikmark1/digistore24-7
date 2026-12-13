/*
 * Pinterest tracking for digistore24-7.netlify.app
 * Marketing tracking starts only after explicit visitor consent.
 * The same event_id is used for Pinterest Tag and Conversions API deduplication.
 */
(function () {
  "use strict";

  var TAG_ID = "2613590686504";
  var ENDPOINT = "/.netlify/functions/pinterest-event";
  var CONSENT_KEY = "ds77-marketing-consent-v1";
  var VISITOR_ID_KEY = "ds77-pinterest-visitor-id-v1";

  var PRICES = {
    NOHiI: 7,
    BgmVX: 19,
    TWYRm: 40,
    HtVOm: 17,
    VWAE4: 47,
    "9zJxC": 17,
    MBFzo: 9,
    YZzvP: 57,
    YyVCS: 29,
    "7ZGzl": 47,
    "v64nf": 12,
    McyES: 25,
    xXa9j: 17,
    E7Aj0: 17
  };

  var hasTag = /^\d{5,}$/.test(TAG_ID);
  var debug = /[?&]pin_debug=1/.test(location.search);
  var isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var privacySignal =
    navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1" ||
    navigator.msDoNotTrack === "1";
  var marketingConsent = false;
  var tagLoaded = false;
  var listenersAdded = false;

  function log() {
    if (debug && window.console) {
      console.info.apply(console, ["[pinterest]"].concat([].slice.call(arguments)));
    }
  }

  function readConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY) === "granted";
    } catch (e) {
      return false;
    }
  }

  function saveConsent(granted) {
    marketingConsent = !!granted && !privacySignal;
    try {
      localStorage.setItem(CONSENT_KEY, marketingConsent ? "granted" : "denied");
    } catch (e) {}
    if (marketingConsent) startTracking();
    else stopTracking();
    return marketingConsent;
  }

  function loadTag() {
    if (!hasTag || tagLoaded) return;
    tagLoaded = true;
    if (!window.pintrk) {
      window.pintrk = function () {
        window.pintrk.queue.push(Array.prototype.slice.call(arguments));
      };
      window.pintrk.queue = [];
      window.pintrk.version = "3.0";
      var script = document.createElement("script");
      script.async = true;
      script.src = "https://s.pinimg.com/ct/core.js";
      var first = document.getElementsByTagName("script")[0];
      if (first && first.parentNode) first.parentNode.insertBefore(script, first);
      else document.head.appendChild(script);
    }
    window.pintrk("load", TAG_ID);
  }

  function makeId(name) {
    var rand;
    try {
      rand = window.crypto.randomUUID();
    } catch (e) {
      rand = Date.now().toString(36) + "_" + Math.random().toString(36).slice(2);
    }
    return name.toLowerCase() + "_" + rand;
  }

  function cookie(name) {
    var escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    var match = document.cookie.match(new RegExp("(?:^|; )" + escaped + "=([^;]*)"));
    return match ? decodeURIComponent(match[1]) : "";
  }

  function getVisitorId() {
    if (!marketingConsent) return "";
    try {
      var existing = localStorage.getItem(VISITOR_ID_KEY);
      if (existing && /^[A-Za-z0-9_-]{16,128}$/.test(existing)) return existing;
      var created = makeId("visitor").replace(/[^A-Za-z0-9_-]/g, "_");
      localStorage.setItem(VISITOR_ID_KEY, created);
      return created;
    } catch (e) {
      return "";
    }
  }

  function getEpik() {
    if (!marketingConsent) return "";
    try {
      var qs = new URLSearchParams(location.search);
      return qs.get("epik") || qs.get("_epik") || cookie("_epik");
    } catch (e) {
      return cookie("_epik");
    }
  }

  function sendServer(payload, beacon) {
    if (!marketingConsent) return;
    payload.marketing_consent = true;
    var body = JSON.stringify(payload);
    try {
      if (beacon && navigator.sendBeacon) {
        if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }))) return;
      }
    } catch (e) {}
    try {
      fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        keepalive: !!beacon
      }).catch(function (err) {
        log("server event failed", err && err.message);
      });
    } catch (e) {
      log("server event failed", e && e.message);
    }
  }

  function fire(name, data, opts) {
    if (!marketingConsent) return log("skipped, no marketing consent");
    if (isLocal && !debug) return log("skipped, local host");

    data = data || {};
    var id = makeId(name);
    var tagParams = { event_id: id };
    if (data.value != null) {
      tagParams.value = data.value;
      tagParams.currency = data.currency || "USD";
    }

    if (hasTag && window.pintrk) {
      try {
        window.pintrk("track", name, tagParams);
      } catch (e) {
        log("tag event failed", e && e.message);
      }
    }

    var payload = {
      name: name,
      event_id: id,
      url: location.href,
      epik: getEpik(),
      external_id: getVisitorId(),
      marketing_consent: true
    };
    if (data.email) payload.email = data.email;
    if (data.product_id) payload.product_id = data.product_id;
    if (data.value != null) payload.value = data.value;
    if (data.currency) payload.currency = data.currency;
    if (data.content_name) payload.content_name = data.content_name;

    log(name, { name: name, event_id: id, product_id: payload.product_id, value: payload.value });
    sendServer(payload, opts && opts.beacon);
  }

  function track(name, data, opts) {
    fire(name, data || {}, opts);
  }

  function onFormSubmit(e) {
    var form = e.target;
    if (!form || form.id !== "hookform") return;
    var input = form.querySelector('input[name="email"]');
    var email = input && input.value ? input.value.trim() : "";
    if (!email || email.indexOf("@") < 1) return;
    track("Lead", { email: email, content_name: "free-hooks" });
  }

  function onLinkClick(e) {
    if (!marketingConsent || e.defaultPrevented || (e.button !== undefined && e.button !== 0)) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    var el = e.target;
    while (el && el.nodeName !== "A") el = el.parentNode;
    if (!el || !el.href) return;

    var url;
    try {
      url = new URL(el.href);
    } catch (err) {
      return;
    }
    if (!/(^|\.)payhip\.com$/.test(url.hostname)) return;

    var match = url.pathname.match(/\/b\/([A-Za-z0-9]+)/);
    var productId = match ? match[1] : "";
    var value = productId && PRICES[productId] != null ? PRICES[productId] : null;
    var epik = getEpik();
    if (epik && !url.searchParams.get("epik")) {
      url.searchParams.set("epik", epik);
      el.href = url.toString();
    }

    track(
      "InitiateCheckout",
      { product_id: productId || undefined, value: value, currency: "USD", content_name: "payhip-click" },
      { beacon: true }
    );
  }

  function trackPageVisit() {
    var path = location.pathname.replace(/\\/+$/, "") || "/";
    if (path === "/night-shift-system") {
      track("PageVisit", { product_id: "BgmVX", content_name: "The Night Shift System | 12-Hour Night Nurse Planner" });
    } else {
      track("PageVisit");
    }
  }

  function startTracking() {
    if (!marketingConsent || listenersAdded) return;
    loadTag();
    listenersAdded = true;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        if (marketingConsent) trackPageVisit();
      }, { once: true });
    } else {
      trackPageVisit();
    }
    document.addEventListener("submit", onFormSubmit, true);
    document.addEventListener("click", onLinkClick, true);
    log("marketing consent granted");
  }

  function stopTracking() {
    marketingConsent = false;
    if (listenersAdded) {
      document.removeEventListener("submit", onFormSubmit, true);
      document.removeEventListener("click", onLinkClick, true);
      listenersAdded = false;
    }
    try {
      document.cookie = "_epik=; Max-Age=0; path=/; SameSite=Lax";
      localStorage.removeItem(VISITOR_ID_KEY);
    } catch (e) {}
    log("marketing tracking disabled");
  }

  function labels() {
    var et = (document.documentElement.lang || "").toLowerCase().indexOf("et") === 0;
    return et ? {
      title: "Privaatsusseaded",
      body: "Kasutame Pinteresti turundusjälgimist ainult sinu nõusolekul. Keeldumine ei mõjuta poe kasutamist ega ostmist.",
      required: "Vajalikud salvestused",
      requiredText: "Veebilehe toimimiseks vajalikud seaded.",
      marketing: "Turundus ja mõõtmine",
      marketingText: "Pinterest Tag ja Conversions API aitavad mõõta reklaamide toimivust ning ostuhuvi.",
      accept: "Nõustun",
      reject: "Keeldun",
      settings: "Seaded",
      save: "Salvesta valik",
      privacy: "Privaatsusteave",
      close: "Sulge",
      signal: "Sinu brauseri privaatsussignaal hoiab turundusjälgimise välja lülitatuna."
    } : {
      title: "Privacy choices",
      body: "We use Pinterest marketing tracking only with your permission. Declining does not affect browsing or checkout.",
      required: "Essential storage",
      requiredText: "Settings needed for the website to work.",
      marketing: "Marketing and measurement",
      marketingText: "Pinterest Tag and Conversions API measure ad performance and checkout interest.",
      accept: "Accept",
      reject: "Reject optional",
      settings: "Settings",
      save: "Save choices",
      privacy: "Privacy details",
      close: "Close",
      signal: "Your browser privacy signal keeps marketing tracking switched off."
    };
  }

  function addStyles() {
    if (document.getElementById("ds77-consent-style")) return;
    var style = document.createElement("style");
    style.id = "ds77-consent-style";
    style.textContent =
      "#ds77-consent{position:fixed;z-index:9999;left:16px;right:16px;bottom:16px;max-width:760px;margin:auto;background:#fff;color:#101828;border:1px solid #d0d5dd;border-radius:16px;box-shadow:0 16px 48px rgba(16,24,40,.22);padding:20px;font:14px/1.5 Inter,system-ui,sans-serif}" +
      "#ds77-consent h2{font-size:19px;margin:0 0 7px;color:#101828}" +
      "#ds77-consent p{margin:0 0 12px;color:#475467}" +
      "#ds77-consent .ds77-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}" +
      "#ds77-consent button{border:1px solid #d0d5dd;border-radius:9px;padding:10px 14px;font-weight:600;cursor:pointer;background:#fff;color:#101828}" +
      "#ds77-consent button.ds77-primary{background:#4f46e5;color:#fff;border-color:#4f46e5}" +
      "#ds77-consent a{color:#4338ca;text-decoration:underline}" +
      "#ds77-consent .ds77-option{display:flex;gap:10px;align-items:flex-start;margin:12px 0}" +
      "#ds77-consent .ds77-option input{margin-top:4px;width:18px;height:18px}" +
      "#ds77-consent .ds77-small{font-size:12px;color:#667085}" +
      "#ds77-settings{position:fixed;z-index:9998;left:14px;bottom:14px;border:1px solid #d0d5dd;border-radius:999px;background:#fff;color:#101828;padding:9px 13px;font:600 12px Inter,system-ui,sans-serif;box-shadow:0 4px 16px rgba(16,24,40,.12);cursor:pointer}" +
      "@media(max-width:520px){#ds77-consent{left:8px;right:8px;bottom:8px;padding:16px}#ds77-consent .ds77-actions button{flex:1}}";
    document.head.appendChild(style);
  }

  function showSettings() {
    var text = labels();
    var root = document.getElementById("ds77-consent");
    if (!root) return;
    root.innerHTML =
      '<h2>' + text.title + '</h2>' +
      '<p>' + text.body + '</p>' +
      '<div class="ds77-option"><input type="checkbox" checked disabled aria-label="' + text.required + '">' +
      '<div><strong>' + text.required + '</strong><div class="ds77-small">' + text.requiredText + '</div></div></div>' +
      '<div class="ds77-option"><input id="ds77-marketing" type="checkbox" ' + (marketingConsent && !privacySignal ? "checked" : "") + (privacySignal ? " disabled" : "") + '>' +
      '<div><label for="ds77-marketing"><strong>' + text.marketing + '</strong></label><div class="ds77-small">' + text.marketingText + '</div></div></div>' +
      (privacySignal ? '<p class="ds77-small">' + text.signal + '</p>' : '') +
      '<div class="ds77-actions"><button class="ds77-primary" id="ds77-save">' + text.save + '</button>' +
      '<button id="ds77-close">' + text.close + '</button></div>' +
      '<p class="ds77-small"><a href="/privacy-tracking.html">' + text.privacy + '</a></p>';
    root.querySelector("#ds77-save").addEventListener("click", function () {
      var checked = root.querySelector("#ds77-marketing").checked;
      saveConsent(checked);
      root.remove();
      showSettingsButton();
    });
    root.querySelector("#ds77-close").addEventListener("click", function () {
      root.remove();
      showSettingsButton();
    });
  }

  function showSettingsButton() {
    if (document.getElementById("ds77-settings")) return;
    var text = labels();
    var button = document.createElement("button");
    button.id = "ds77-settings";
    button.type = "button";
    button.textContent = text.settings;
    button.addEventListener("click", function () {
      button.remove();
      showBanner(true);
    });
    document.body.appendChild(button);
  }

  function showBanner(settings) {
    if (document.getElementById("ds77-consent")) return;
    addStyles();
    var text = labels();
    var root = document.createElement("section");
    root.id = "ds77-consent";
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-labelledby", "ds77-consent-title");
    root.innerHTML =
      '<h2 id="ds77-consent-title">' + text.title + '</h2>' +
      '<p>' + text.body + '</p>' +
      (privacySignal ? '<p class="ds77-small">' + text.signal + '</p>' : '') +
      '<div class="ds77-actions">' +
      (privacySignal ? '' : '<button class="ds77-primary" id="ds77-accept">' + text.accept + '</button>') +
      '<button id="ds77-reject">' + text.reject + '</button>' +
      '<button id="ds77-preferences">' + text.settings + '</button></div>' +
      '<p class="ds77-small" style="margin-top:12px"><a href="/privacy-tracking.html">' + text.privacy + '</a></p>';
    document.body.appendChild(root);
    root.querySelector("#ds77-reject").addEventListener("click", function () {
      saveConsent(false);
      root.remove();
      showSettingsButton();
    });
    var accept = root.querySelector("#ds77-accept");
    if (accept) accept.addEventListener("click", function () {
      saveConsent(true);
      root.remove();
      showSettingsButton();
    });
    root.querySelector("#ds77-preferences").addEventListener("click", showSettings);
    if (settings) showSettings();
  }

  function init() {
    marketingConsent = readConsent() && !privacySignal;
    if (marketingConsent) {
      startTracking();
      showSettingsButton();
    } else {
      if (privacySignal) saveConsent(false);
      showBanner(false);
    }
    window.dgPinterest = {
      track: track,
      epik: getEpik,
      hasMarketingConsent: function () { return marketingConsent; }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
