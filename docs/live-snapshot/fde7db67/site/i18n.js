/* Life Code OS — bilingual i18n loader (Phase 1.5.5).
 *
 * Resolution order for active language:
 *   1. Query string  ?lang=vi|en  (sets cookie + strips query without reload)
 *   2. Cookie        lcos_lang=vi|en
 *   3. <html lang="..."> attribute
 *   4. Fallback      "vi"
 *
 * Public API:
 *   window.LCOS_I18N.t(keyPath)       → string
 *   window.LCOS_I18N.lang()            → "vi" | "en"
 *   window.LCOS_I18N.switchTo(lang)    → reload with lang applied
 *
 * DOM hooks (apply during DOMContentLoaded):
 *   <el data-i18n="key.path">                   → textContent = t(key.path)
 *   <el data-i18n-attr="aria-label:key.path">   → setAttribute(aria-label, t(key.path))
 *   <el data-i18n-attr="title:k1;alt:k2">       → multiple attrs split by ';'
 *   <meta data-i18n-content="key.path">         → setAttribute(content, t(key.path))
 *   <title data-i18n="key.path">                → text = t(key.path)
 */
(function () {
  "use strict";

  var COOKIE_NAME = "lcos_lang";
  var COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
  var SUPPORTED = ["vi", "en"];

  function readCookie(name) {
    var match = document.cookie.match(
      new RegExp("(?:^|; )" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "=([^;]*)")
    );
    return match ? decodeURIComponent(match[1]) : "";
  }

  function writeCookie(name, value) {
    document.cookie =
      name +
      "=" +
      encodeURIComponent(value) +
      "; path=/; max-age=" +
      COOKIE_MAX_AGE +
      "; SameSite=Lax";
  }

  function getQueryLang() {
    if (typeof URLSearchParams === "undefined") return "";
    var params = new URLSearchParams(window.location.search);
    var v = (params.get("lang") || "").toLowerCase();
    return SUPPORTED.indexOf(v) >= 0 ? v : "";
  }

  function detectLang() {
    var fromQuery = getQueryLang();
    if (fromQuery) {
      writeCookie(COOKIE_NAME, fromQuery);
      stripQueryLang();
      return fromQuery;
    }
    var fromCookie = (readCookie(COOKIE_NAME) || "").toLowerCase();
    if (SUPPORTED.indexOf(fromCookie) >= 0) return fromCookie;
    var htmlLang = (document.documentElement.lang || "").toLowerCase();
    if (SUPPORTED.indexOf(htmlLang) >= 0) return htmlLang;
    return "vi";
  }

  function stripQueryLang() {
    if (!window.history || !window.history.replaceState) return;
    try {
      var url = new URL(window.location.href);
      url.searchParams.delete("lang");
      var qs = url.searchParams.toString();
      var clean = url.pathname + (qs ? "?" + qs : "") + url.hash;
      window.history.replaceState({}, "", clean);
    } catch (_) {
      /* ignore */
    }
  }

  function getByPath(obj, keyPath) {
    if (!obj || !keyPath) return undefined;
    var parts = keyPath.split(".");
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== "object") return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function applyTextNodes(dict) {
    var nodes = document.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var key = el.getAttribute("data-i18n");
      var val = getByPath(dict, key);
      if (typeof val === "string") {
        if (el.tagName === "TITLE") {
          document.title = val;
        } else {
          el.textContent = val;
        }
      }
    }
  }

  function applyAttrNodes(dict) {
    var nodes = document.querySelectorAll("[data-i18n-attr]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var spec = el.getAttribute("data-i18n-attr") || "";
      spec.split(";").forEach(function (pair) {
        var eq = pair.indexOf(":");
        if (eq <= 0) return;
        var attr = pair.slice(0, eq).trim();
        var key = pair.slice(eq + 1).trim();
        var val = getByPath(dict, key);
        if (typeof val === "string") el.setAttribute(attr, val);
      });
    }

    // <meta data-i18n-content="...">
    var metas = document.querySelectorAll("meta[data-i18n-content]");
    for (var j = 0; j < metas.length; j++) {
      var key2 = metas[j].getAttribute("data-i18n-content");
      var val2 = getByPath(dict, key2);
      if (typeof val2 === "string") metas[j].setAttribute("content", val2);
    }
  }

  function setHtmlLang(lang) {
    document.documentElement.setAttribute("lang", lang);
  }

  function bindSwitchers(currentLang) {
    var switchers = document.querySelectorAll("[data-i18n-switch]");
    for (var i = 0; i < switchers.length; i++) {
      var el = switchers[i];
      el.addEventListener("click", function (ev) {
        ev.preventDefault();
        var target =
          ev.currentTarget.getAttribute("data-i18n-switch") ||
          (currentLang === "vi" ? "en" : "vi");
        if (SUPPORTED.indexOf(target) < 0) return;
        writeCookie(COOKIE_NAME, target);
        var url = new URL(window.location.href);
        url.searchParams.delete("lang");
        window.location.href = url.toString();
      });
    }
  }

  function fetchDict(lang) {
    return fetch("/content/" + lang + ".json", { credentials: "same-origin" }).then(
      function (res) {
        if (!res.ok) throw new Error("dict " + lang + " status " + res.status);
        return res.json();
      }
    );
  }

  var state = { lang: "vi", dict: null };

  function boot() {
    var lang = detectLang();
    state.lang = lang;
    setHtmlLang(lang);

    fetchDict(lang)
      .then(function (dict) {
        state.dict = dict;
        applyTextNodes(dict);
        applyAttrNodes(dict);
        bindSwitchers(lang);
        document.documentElement.setAttribute("data-i18n-ready", lang);
      })
      .catch(function (err) {
        // Fail silent — keep existing static content. Surface in console for QA.
        // eslint-disable-next-line no-console
        console.warn("[lcos-i18n] dict load failed:", err);
        document.documentElement.setAttribute("data-i18n-ready", "fallback");
        bindSwitchers(lang);
      });
  }

  window.LCOS_I18N = {
    t: function (key) {
      return getByPath(state.dict, key);
    },
    lang: function () {
      return state.lang;
    },
    switchTo: function (target) {
      if (SUPPORTED.indexOf(target) < 0) return;
      writeCookie(COOKIE_NAME, target);
      window.location.reload();
    },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
