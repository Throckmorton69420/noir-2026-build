(function(){
  "use strict";
  var PREFS_KEY = "noirCutoutPrefsV1";
  var VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"];
  var LEGACY_MAP = { muted: "studio-gray", light: "light-pill", off: "original" };

  function normalizeMode(m, fallback) {
    if (VALID_MODES.indexOf(m) !== -1) return m;
    if (LEGACY_MAP[m]) return LEGACY_MAP[m];
    return fallback || "smart";
  }

  function normalizeHost(h) {
    return String(h || "").toLowerCase().replace(/^www\./, "");
  }

  function normalizePrefs(p) {
    if (!p || typeof p !== "object") {
      return { defaultMode: "smart", perSite: {}, antiSmear: false, hdrLimit: true };
    }
    var dm = normalizeMode(p.defaultMode, "smart");
    var ps = {};
    if (p.perSite && typeof p.perSite === "object") {
      Object.keys(p.perSite).forEach(function(k) {
        var v = normalizeMode(p.perSite[k], "");
        var hk = normalizeHost(k);
        if (v && hk) ps[hk] = v;
      });
    }
    return {
      defaultMode: dm,
      perSite: ps,
      antiSmear: !!p.antiSmear,
      hdrLimit: p.hdrLimit !== false
    };
  }

  function findMainMountTarget() {
    var container = document.getElementById("container");
    if (!container) return null;
    // Wait until Vue has finished loadingSheet/onboarding and rendered <main>
    var main = container.querySelector("main");
    if (!main) return null;
    // NEVER mount inside a nested <section>'s parentNode (Noir wraps hidden notices in
    // .collapsible.collapsed with height:0; overflow:hidden!). Always mount as a DIRECT child of <main>.
    var directSections = [];
    var kids = main.children || [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i] && kids[i].tagName === "SECTION") directSections.push(kids[i]);
    }
    // Insert right before the bottom footer section ("Open Noir App / Report Issue") if present
    var beforeFooter = directSections.length >= 2 ? directSections[directSections.length - 1] : null;
    return { parent: main, before: beforeFooter, main: main };
  }

  function insertIntoMain(node, target) {
    if (!target || !target.parent) return;
    if (target.before && target.before.parentNode === target.parent) {
      target.parent.insertBefore(node, target.before);
    } else {
      target.parent.appendChild(node);
    }
  }

  // Native macOS Safari App Extension bridge (Mac Extension.appex)
  var nativeCallbacks = new Map();
  var nativeListenerBound = false;
  function hasSafariAppExtBridge() {
    return typeof safari !== "undefined" && safari.extension && typeof safari.extension.dispatchMessage === "function";
  }

  function ensureNativeListener() {
    if (nativeListenerBound || !hasSafariAppExtBridge() || !safari.self || typeof safari.self.addEventListener !== "function") return;
    nativeListenerBound = true;
    safari.self.addEventListener("message", function(ev) {
      try {
        if (!ev || !ev.message) return;
        var cid = ev.message.callbackID;
        if (cid && nativeCallbacks.has(cid)) {
          var cb = nativeCallbacks.get(cid);
          nativeCallbacks.delete(cid);
          cb(ev.message.response);
        }
      } catch (_) {}
    });
  }

  function sendNative(name, payload, cb) {
    if (!hasSafariAppExtBridge()) {
      if (cb) cb(null);
      return;
    }
    ensureNativeListener();
    var data = payload ? Object.assign({}, payload) : {};
    if (cb) {
      var cid = "noirEnh." + name + "." + Date.now() + "." + Math.random().toString(36).slice(2, 8);
      nativeCallbacks.set(cid, cb);
      data.callbackID = cid;
      setTimeout(function() {
        if (nativeCallbacks.has(cid)) {
          nativeCallbacks.delete(cid);
          cb(null);
        }
      }, 1500);
    }
    try {
      safari.extension.dispatchMessage(name, data);
    } catch (_) {
      if (cb) cb(null);
    }
  }

  var MODE_OPTIONS = [
    ["smart", "Smart Auto-Adapt"],
    ["studio-gray", "Soft Muted Gray Studio Tile"],
    ["light-pill", "Google Shopping Soft Light Mat"],
    ["white-mat", "Pure White Mat (Max Color Accuracy)"],
    ["neutral-pad", "Dimmed Neutral Slate"],
    ["halo", "Crisp Edge Outline (No Lens Fog)"],
    ["original", "Original / Untouched"]
  ];

  // Shared state across Vue re-mounts
  var activeHost = "";
  var prefs = normalizePrefs(null);
  var prefsLoaded = false;

  function readStoredFromConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return null;
    if (cfg.settings && cfg.settings.noirEnhancePrefs) return cfg.settings.noirEnhancePrefs;
    if (cfg.noirEnhancePrefs) return cfg.noirEnhancePrefs;
    return null;
  }

  function mountControls(target) {
    if (document.getElementById("noir-cutout-bar")) return;
    if (!target || !target.parent) return;

    var hasWebExtStorage = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
    var hasWebExtMsg = typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function";
    var hasAppExt = hasSafariAppExtBridge();

    var cutoutBox = document.createElement("div");
    cutoutBox.id = "noir-cutout-bar";
    cutoutBox.setAttribute("role", "region");
    cutoutBox.setAttribute("aria-label", "Transparent Images & OLED Settings");

    var headerRow = document.createElement("div");
    headerRow.className = "noir-cutout-header";
    var title = document.createElement("div");
    title.className = "noir-cutout-title";
    title.textContent = "Transparent Images & OLED";
    var savedBadge = document.createElement("span");
    savedBadge.className = "noir-cutout-saved";
    savedBadge.textContent = "";
    headerRow.appendChild(title);
    headerRow.appendChild(savedBadge);

    var rowSite = document.createElement("label");
    rowSite.className = "noir-cutout-row";
    var lblSite = document.createElement("span");
    lblSite.textContent = "This site";
    var selSite = document.createElement("select");
    selSite.id = "noir-cutout-site";
    [["inherit", "Use Default"]].concat(MODE_OPTIONS).forEach(function(opt) {
      var o = document.createElement("option");
      o.value = opt[0];
      o.textContent = opt[1];
      selSite.appendChild(o);
    });
    rowSite.appendChild(lblSite);
    rowSite.appendChild(selSite);

    var rowDef = document.createElement("label");
    rowDef.className = "noir-cutout-row";
    var lblDef = document.createElement("span");
    lblDef.textContent = "Default mode";
    var selDef = document.createElement("select");
    selDef.id = "noir-cutout-default";
    MODE_OPTIONS.forEach(function(opt) {
      var o = document.createElement("option");
      o.value = opt[0];
      o.textContent = opt[1];
      selDef.appendChild(o);
    });
    rowDef.appendChild(lblDef);
    rowDef.appendChild(selDef);

    var rowSmear = document.createElement("label");
    rowSmear.className = "noir-cutout-row noir-cutout-toggle";
    var lblSmear = document.createElement("span");
    lblSmear.textContent = "Anti-Smear OLED (#010101)";
    var chkSmear = document.createElement("input");
    chkSmear.type = "checkbox";
    chkSmear.id = "noir-oled-antismear";
    rowSmear.appendChild(lblSmear);
    rowSmear.appendChild(chkSmear);

    var rowHdr = document.createElement("label");
    rowHdr.className = "noir-cutout-row noir-cutout-toggle";
    var lblHdr = document.createElement("span");
    lblHdr.textContent = "Limit Blinding HDR Media";
    var chkHdr = document.createElement("input");
    chkHdr.type = "checkbox";
    chkHdr.id = "noir-oled-hdrlimit";
    rowHdr.appendChild(lblHdr);
    rowHdr.appendChild(chkHdr);

    cutoutBox.appendChild(headerRow);
    cutoutBox.appendChild(rowSite);
    cutoutBox.appendChild(rowDef);
    cutoutBox.appendChild(rowSmear);
    cutoutBox.appendChild(rowHdr);
    insertIntoMain(cutoutBox, target);

    var badgeTimer = null;
    function flashSaved() {
      savedBadge.textContent = "Saved";
      savedBadge.classList.add("visible");
      if (badgeTimer) clearTimeout(badgeTimer);
      badgeTimer = setTimeout(function() {
        savedBadge.classList.remove("visible");
      }, 1200);
    }

    function broadcastPrefs() {
      if (hasAppExt) {
        sendNative("sendMessageToAllContentScripts", {
          destination: "noirEnhance",
          type: "noirPrefsUpdated",
          prefs: prefs
        });
      }
      if (hasWebExtMsg && typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function") {
        try {
          chrome.runtime.sendMessage({
            destination: "noirEnhance",
            type: "noirPrefsUpdated",
            prefs: prefs,
            relay: true
          }, function() { void chrome.runtime.lastError; });
        } catch (_) {}
      }
    }

    function savePrefs() {
      prefs = normalizePrefs(prefs);
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}

      if (hasWebExtStorage) {
        var payload = {};
        payload[PREFS_KEY] = prefs;
        chrome.storage.local.set(payload, function(){});
      }

      if (hasAppExt) {
        sendNative("getConfig", null, function(resp) {
          try {
            if (resp && resp.config) {
              var cfg = JSON.parse(resp.config);
              if (cfg && typeof cfg === "object") {
                if (!cfg.settings || typeof cfg.settings !== "object") cfg.settings = {};
                // Store inside cfg.settings so Noir's assignConfig() preserves it AND iCloud syncs it!
                cfg.settings.noirEnhancePrefs = prefs;
                cfg.updatedAt = Math.round(Date.now() / 1000);
                sendNative("saveConfig", { rawConfig: JSON.stringify(cfg) });
              }
            }
          } catch (_) {}
          broadcastPrefs();
        });
      } else {
        broadcastPrefs();
      }
      flashSaved();
    }

    function syncUI() {
      lblSite.textContent = activeHost ? ("This site (" + activeHost + ")") : "This site";
      selDef.value = prefs.defaultMode || "smart";
      selSite.value = (activeHost && prefs.perSite[activeHost]) ? prefs.perSite[activeHost] : "inherit";
      rowSite.style.display = activeHost ? "flex" : "none";
      chkSmear.checked = !!prefs.antiSmear;
      chkHdr.checked = prefs.hdrLimit !== false;
    }

    function queryActiveTabUrl(cb) {
      if (typeof chrome === "undefined" || !chrome.tabs || typeof chrome.tabs.query !== "function") {
        cb("");
        return;
      }
      var done = false;
      function finish(tabs) {
        if (done) return;
        done = true;
        var u = "";
        if (tabs && tabs[0]) u = tabs[0].url || tabs[0].pendingUrl || "";
        cb(u);
      }
      function hasUrl(tabs) { return !!(tabs && tabs[0] && (tabs[0].url || tabs[0].pendingUrl)); }
      try {
        chrome.tabs.query({ active: true, currentWindow: true }, function(t1) {
          if (hasUrl(t1)) return finish(t1);
          try {
            chrome.tabs.query({ active: true, lastFocusedWindow: true }, function(t2) {
              if (hasUrl(t2)) return finish(t2);
              try {
                chrome.tabs.query({ active: true }, function(t3) {
                  finish(hasUrl(t3) ? t3 : (t1 || t2 || t3 || []));
                });
              } catch (_) { finish(t2 || t1 || []); }
            });
          } catch (_) { finish(t1 || []); }
        });
      } catch (_) { cb(""); }
    }

    function refreshActiveHost() {
      if (hasWebExtMsg && typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
        queryActiveTabUrl(function(url) {
          var nextHost = "";
          if (url) {
            try { nextHost = normalizeHost(new URL(url).hostname); } catch (_) {}
          }
          if (nextHost !== activeHost) {
            activeHost = nextHost;
            syncUI();
          }
        });
      } else if (hasAppExt) {
        sendNative("getActiveTabURL", null, function(resp) {
          var nextHost = "";
          try {
            if (resp && resp.rawURL) nextHost = normalizeHost(new URL(resp.rawURL).hostname);
          } catch (_) {}
          if (nextHost !== activeHost) {
            activeHost = nextHost;
            syncUI();
          }
        });
      }
    }

    function loadAll() {
      try {
        var raw = localStorage.getItem(PREFS_KEY);
        if (raw) prefs = normalizePrefs(JSON.parse(raw));
      } catch (_) {}
      syncUI();

      if (hasWebExtStorage) {
        chrome.storage.local.get([PREFS_KEY], function(res) {
          if (!chrome.runtime.lastError && res && res[PREFS_KEY]) {
            prefs = normalizePrefs(res[PREFS_KEY]);
          }
          prefsLoaded = true;
          if (chrome.tabs && chrome.tabs.query) {
            queryActiveTabUrl(function(url) {
              if (url) {
                try { activeHost = normalizeHost(new URL(url).hostname); } catch (_) {}
              }
              syncUI();
            });
          } else {
            syncUI();
          }
        });
      } else if (hasAppExt) {
        var pending = 2;
        var doneOne = function() {
          pending--;
          if (pending <= 0) {
            prefsLoaded = true;
            syncUI();
          }
        };
        sendNative("getConfig", null, function(resp) {
          try {
            if (resp && resp.config) {
              var cfg = JSON.parse(resp.config);
              var stored = readStoredFromConfig(cfg);
              if (stored) prefs = normalizePrefs(stored);
            }
          } catch (_) {}
          doneOne();
        });
        sendNative("getActiveTabURL", null, function(resp) {
          try {
            if (resp && resp.rawURL) {
              activeHost = normalizeHost(new URL(resp.rawURL).hostname);
            }
          } catch (_) {}
          doneOne();
        });
      } else {
        prefsLoaded = true;
        syncUI();
      }
    }

    selSite.addEventListener("change", function() {
      if (!activeHost) return;
      if (selSite.value === "inherit") delete prefs.perSite[activeHost];
      else prefs.perSite[activeHost] = selSite.value;
      savePrefs();
    });

    selDef.addEventListener("change", function() {
      prefs.defaultMode = selDef.value;
      savePrefs();
    });

    chkSmear.addEventListener("change", function() {
      prefs.antiSmear = !!chkSmear.checked;
      savePrefs();
    });

    chkHdr.addEventListener("change", function() {
      prefs.hdrLimit = !!chkHdr.checked;
      savePrefs();
    });

    if (prefsLoaded) { syncUI(); refreshActiveHost(); }
    else loadAll();

    if (!window.__noirHostWatchHooked) {
      window.__noirHostWatchHooked = true;
      try {
        if (typeof chrome !== "undefined" && chrome.tabs) {
          if (chrome.tabs.onActivated && chrome.tabs.onActivated.addListener) {
            chrome.tabs.onActivated.addListener(refreshActiveHost);
          }
          if (chrome.tabs.onUpdated && chrome.tabs.onUpdated.addListener) {
            chrome.tabs.onUpdated.addListener(function(_id, info) {
              if (info && (info.url || info.status === "complete")) refreshActiveHost();
            });
          }
        }
        window.addEventListener("focus", refreshActiveHost, { passive: true });
        document.addEventListener("visibilitychange", function() {
          if (document.visibilityState === "visible") refreshActiveHost();
        }, { passive: true });
      } catch (_) {}
    }

    // r37: macOS Safari runs the Safari App Extension: no background page, so the Web Extension path above never showed
    // this bar there. Its native store (tools/mac/NoirDiagStore.m) answers the same commands through the popup's
    // safari.extension.dispatchMessage bridge and replies with window.__noirDiagNative({cb, ...}).
    var hasMacDiag = !hasWebExtMsg && hasAppExt;
    if ((hasWebExtMsg || hasMacDiag) && !document.getElementById("noir-diag-bar")) {
      var macCbs = {}, macSeq = 0;
      if (hasMacDiag) window.__noirDiagNative = function(r) { var f = r && macCbs[r.cb]; if (f) { delete macCbs[r.cb]; f(r); } };
      var macMeta = function() { var ua = ""; try { ua = String(navigator.userAgent || ""); } catch (_) {} return { version: "2026.3.2-r52", ua: ua, host: activeHost || "" }; };
      var macCall = function(name, info, cb) {
        var id = "d" + (++macSeq), done = false;
        var finish = function(r) { if (done) return; done = true; delete macCbs[id]; if (cb) cb(r); };
        macCbs[id] = finish;
        setTimeout(function() { finish(null); }, name === "noirDiagExport" || name === "noirDiagGet" ? 4000 : 2500);
        try { safari.extension.dispatchMessage(name, Object.assign({ cb: id }, info || {})); } catch (_) { finish(null); }
      };
      // r38: when the native store does not answer (not loaded), the popup asks every open tab for its in-page log
      // (sendMessageToAllContentScripts) and merges the answers; the active tab saves the merged file through the page.
      // Closed tabs are not in that log, and the status says so.
      var macNative = null, macWaits = {};
      var macTabsSend = function(name, msg) { try { safari.extension.dispatchMessage(name, msg); } catch (_) {} };
      if (hasMacDiag && safari.self && typeof safari.self.addEventListener === "function") {
        safari.self.addEventListener("message", function(ev) {
          try {
            var m = ev && ev.message;
            if (!m || ev.name !== "deliverMessageToListeners" || m.destination !== "noirDiagPopup") return;
            var w = macWaits[m.reqId];
            if (w) w(m);
          } catch (_) {}
        });
      }
      var macTabsCollect = function(waitMs, cb) {
        var req = "c" + Date.now().toString(36) + (++macSeq), got = [];
        macWaits[req] = function(m) { if (m.type === "noirDiagCollected") got.push(m); };
        macTabsSend("sendMessageToAllContentScripts", { destination: "noirDiag", type: "noirDiagCollect", reqId: req });
        setTimeout(function() {
          delete macWaits[req];
          var seen = {}, entries = [], tabs = [];
          got.forEach(function(m) {
            var pl = null;
            try { pl = JSON.parse(m.payload); } catch (_) {}
            if (!pl) return;
            var es = Array.isArray(pl.entries) ? pl.entries : [], n = 0;
            es.forEach(function(e) { var k = e && e.id ? e.id : JSON.stringify(e); if (!seen[k]) { seen[k] = 1; n++; e.host = e.host || pl.host || ""; entries.push(e); } });
            tabs.push({ host: pl.host || "", url: pl.url || "", frame: m.frame || "", count: n, enabled: pl.enabled !== false });
          });
          entries.sort(function(a, b) { return (a && a.t || 0) - (b && b.t || 0); });
          var hosts = {};
          tabs.forEach(function(t) { if (t.host) hosts[t.host] = 1; });
          cb({ version: macMeta().version, exportedAt: new Date().toISOString(), store: "open-tabs",
            note: "Native store not loaded: collected from the tabs open now; closed tabs are not included.",
            ua: macMeta().ua, tabCount: tabs.filter(function(t) { return t.frame !== "sub"; }).length, hostCount: Object.keys(hosts).length,
            tabs: tabs, count: entries.length, entries: entries });
        }, waitMs || 1500);
      };
      var macSaveViaPage = function(name, text, cb) {
        var req = "s" + Date.now().toString(36) + (++macSeq), done = false;
        var fin = function(m) { if (done) return; done = true; delete macWaits[req]; cb(m); };
        macWaits[req] = function(m) { if (m.type === "noirDiagSaved") fin(m); };
        macTabsSend("sendMessageToContentScript", { destination: "noirDiag", type: "noirDiagSaveFile", reqId: req, name: name, text: text });
        setTimeout(function() { fin(null); }, 3000);
      };
      var bar = document.createElement("div");
      bar.id = "noir-diag-bar";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Noir Diagnostics");
      bar.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;font-size:12px;";

      var status = document.createElement("span");
      status.id = "noir-diag-count";
      status.textContent = "Logs: 0";
      // r40: the status gets a line of its own. Its text changes length ("Saved noir-diag-...json (2412 logs)"), and on
      // one shared line that moved the buttons: in the r39 run a second click on Export landed on Capture and turned
      // capture off every other export. The controls now keep their places.
      status.style.cssText = "flex:1 0 100%;min-height:16px;";

      var capLabel = document.createElement("label");
      capLabel.style.cssText = "display:inline-flex;align-items:center;gap:4px;cursor:pointer;margin-right:auto;";
      var capChk = document.createElement("input");
      capChk.type = "checkbox";
      capChk.checked = true;
      capChk.setAttribute("aria-label", "Capture diagnostic logs");
      var capText = document.createElement("span");
      capText.textContent = "Capture";
      capLabel.appendChild(capChk);
      capLabel.appendChild(capText);

      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.textContent = "Copy Log";

      var exportBtn = document.createElement("button");
      exportBtn.type = "button";
      exportBtn.textContent = "Export JSON";

      var clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.textContent = "Clear";

      bar.appendChild(status);
      bar.appendChild(capLabel);
      bar.appendChild(copyBtn);
      bar.appendChild(exportBtn);
      bar.appendChild(clearBtn);
      target.main.appendChild(bar);

      function fallbackCopy(text) {
        var ta = null;
        try {
          ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          try { ta.setSelectionRange(0, text.length); } catch (_) {}
          return document.execCommand("copy");
        } catch (_) {
          return false;
        } finally {
          if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
        }
      }

      // r33: a copy that fails says so. r31/r32 called onDone only on success, so when the Share Sheet was refused and
      // both the clipboard API and execCommand failed (no user activation left), the button showed nothing at all.
      function copyText(text, onDone, onFail) {
        var fail = typeof onFail === "function" ? onFail : function() {};
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(onDone).catch(function() {
            if (fallbackCopy(text)) onDone(); else fail();
          });
        } else if (fallbackCopy(text)) {
          onDone();
        } else {
          fail();
        }
      }

      function flashBtn(btn, label, restore) {
        btn.textContent = label;
        setTimeout(function() { btn.textContent = restore; }, 1200);
      }

      function readPayload(res) {
        if (!res || !res.ok) return null;
        if (res.payload && typeof res.payload === "object") return res.payload;
        if (Array.isArray(res.entries)) return { entries: res.entries, count: res.entries.length };
        return null;
      }

      var lastPayload = null;
      function refresh() {
        if (hasMacDiag) {
          macCall("noirDiagStats", {}, function(r) {
            if (!r) {
              macNative = false;
              status.textContent = "Logs: reading open tabs…";
              macTabsCollect(1500, function(pl) {
                status.textContent = pl.tabCount ? "Logs: " + pl.count + " from " + pl.tabCount + " open tab" + (pl.tabCount > 1 ? "s" : "") + " (closed tabs not kept: native store not loaded)" : "Logs: none (native store not loaded, no open tab answered)";
              });
              return;
            }
            macNative = true;
            status.textContent = "Logs: " + (r.count || 0) + ((r.hosts || 0) > 1 ? " (" + r.hosts + " sites, all tabs)" : "");
            if (typeof r.enabled === "boolean") capChk.checked = r.enabled;
          });
          return;
        }
        try {
          chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagGet" }, function(res) {
            if (chrome.runtime.lastError) return;
            var pl = readPayload(res);
            if (!pl) return;
            lastPayload = pl;
            var n = Array.isArray(pl.entries) ? pl.entries.length : (pl.count || 0);
            var tc = typeof pl.tabCount === "number" ? pl.tabCount : 0;
            var tt = typeof pl.totalTabs === "number" ? pl.totalTabs : tc;
            // r35: the count comes from the one shared store, so every tab shows the same number.
            var cl = typeof pl.closedTabs === "number" ? pl.closedTabs : 0;
            status.textContent = "Logs: " + n + (tc > 1 ? " (" + tc + " tabs" + (cl > 0 ? ", " + cl + " closed" : "") + ")" : "");
            if (typeof pl.enabled === "boolean") capChk.checked = pl.enabled;
          });
        } catch (_) {}
      }

      function shareOrCopyPayload(pl, allowShare) {
        var text = JSON.stringify(pl, null, 2);
        var tc = typeof pl.tabCount === "number" ? pl.tabCount : 0;
        var safeHost = tc > 1 ? "all-tabs" : String(pl.host || activeHost || "page").replace(/[^a-z0-9.-]+/gi, "_");
        var fname = "noir-diag-" + safeHost + "-" + Date.now() + ".json";
        var ua = "";
        try { ua = String(navigator.userAgent || ""); } catch (_) {}
        var isIOSLike = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        if (isIOSLike) {
          // iOS Safari opens a blank safari-web-extension://<uuid> tab on blob: <a download> inside a popup.
          // Call navigator.share synchronously from prefetched payload to preserve transient user activation,
          // and never clobber the clipboard when the user cancels (AbortError).
          if (allowShare) {
            try {
              if (typeof File === "function" && navigator.share) {
                var file = new File([text], fname, { type: "application/json" });
                var canFile = !navigator.canShare || navigator.canShare({ files: [file] });
                if (canFile) {
                  navigator.share({ files: [file] }).then(function() {
                    flashBtn(exportBtn, "Shared", "Export JSON");
                  }).catch(function(err) {
                    if (err && err.name === "AbortError") return;
                    copyText(text, function() { flashBtn(exportBtn, "Copied", "Export JSON"); }, function() { flashBtn(exportBtn, "Copy failed", "Export JSON"); });
                  });
                  return;
                }
                // r32: no title here either; iOS Save to Files writes a title as its own extra text item.
                navigator.share({ text: text }).then(function() {
                  flashBtn(exportBtn, "Shared", "Export JSON");
                }).catch(function(err) {
                  if (err && err.name === "AbortError") return;
                  copyText(text, function() { flashBtn(exportBtn, "Copied", "Export JSON"); }, function() { flashBtn(exportBtn, "Copy failed", "Export JSON"); });
                });
                return;
              }
            } catch (_) {}
          }
          copyText(text, function() { flashBtn(exportBtn, "Copied", "Export JSON"); }, function() { flashBtn(exportBtn, "Copy failed", "Export JSON"); });
          return;
        }
        try {
          var blob = new Blob([text], { type: "application/json" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = fname;
          a.style.display = "none";
          document.body.appendChild(a);
          a.click();
          setTimeout(function() {
            if (a.parentNode) a.parentNode.removeChild(a);
            try { URL.revokeObjectURL(url); } catch (_) {}
          }, 1500);
          flashBtn(exportBtn, "Exported", "Export JSON");
        } catch (_) {
          copyText(text, function() { flashBtn(exportBtn, "Copied", "Export JSON"); }, function() { flashBtn(exportBtn, "Copy failed", "Export JSON"); });
        }
      }

      capChk.addEventListener("change", function() {
        if (hasMacDiag) {
          macTabsSend("sendMessageToAllContentScripts", { destination: "noirDiag", type: "noirDiagSetEnabled", enabled: !!capChk.checked });
          if (macNative === false) { refresh(); return; }
          macCall("noirDiagSetEnabled", { enabled: !!capChk.checked }, function() { refresh(); });
          return;
        }
        try {
          chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagSetEnabled", enabled: !!capChk.checked }, function() {
            void chrome.runtime.lastError;
            refresh();
          });
        } catch (_) {}
      });

      copyBtn.addEventListener("click", function() {
        if (hasMacDiag) {
          if (macNative === false) { macFallbackExport(false); return; }
          macCall("noirDiagGet", macMeta(), function(r) {
            var pl = r && r.payload;
            if (!pl) { macNative = false; macFallbackExport(false); return; }
            copyText(JSON.stringify(pl, null, 2), function() { flashBtn(copyBtn, "Copied", "Copy Log"); }, function() { flashBtn(copyBtn, "Copy failed", "Copy Log"); });
          });
          return;
        }
        try {
          chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagGet" }, function(res) {
            if (chrome.runtime.lastError) return;
            var pl = readPayload(res);
            if (!pl) return;
            lastPayload = pl;
            var text = JSON.stringify(pl, null, 2);
            copyText(text, function() { flashBtn(copyBtn, "Copied", "Copy Log"); }, function() { flashBtn(copyBtn, "Copy failed", "Copy Log"); });
          });
        } catch (_) {}
      });

      // r38: export when the native store is missing. Copies (the ClipboardItem promise is created inside the click, so
      // WebKit keeps the user's permission while the tabs answer), asks the active tab to save the file, and if both fail
      // shows the JSON selected in the popup. It never ends with nothing.
      function macFallbackExport(toFile, why) {
        var btn = toFile ? exportBtn : copyBtn, label = toFile ? "Export JSON" : "Copy Log";
        var resolveText = null, rejectText = null, clipP = null, copied = null;
        try {
          if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem === "function") {
            var textP = new Promise(function(res, rej) { resolveText = res; rejectText = rej; });
            clipP = navigator.clipboard.write([new ClipboardItem({ "text/plain": textP.then(function(t) { return new Blob([t], { type: "text/plain" }); }) })])
              .then(function() { copied = true; }, function() { copied = false; });
          }
        } catch (_) { clipP = null; }
        status.textContent = (why ? why + "; " : "") + "collecting logs from open tabs…";
        macTabsCollect(1500, function(pl) {
          if (!pl.tabCount) {
            if (rejectText) rejectText(new Error("none"));
            flashBtn(btn, "Nothing to export", label);
            status.textContent = "No open tab answered (native store not loaded). Reload a tab, then try again.";
            return;
          }
          var text = JSON.stringify(pl, null, 2), name = "noir-diag-open-tabs-" + Date.now() + ".json";
          if (resolveText) resolveText(text);
          var report = function(saved) {
            var finish = function() {
              if (!copied) copied = fallbackCopy(text);
              var parts = [];
              if (saved && saved.ok) parts.push("download of " + name + " started from the " + (saved.host || "active") + " tab (Safari may ask to allow it)");
              if (copied) parts.push("copied to the clipboard");
              if (!parts.length) { macShowText(text); parts.push("shown below: select all and copy"); }
              status.textContent = pl.count + " logs from " + pl.tabCount + " open tab" + (pl.tabCount > 1 ? "s" : "") + ": " + parts.join("; ") + ". Closed tabs are not included (native store not loaded).";
              flashBtn(btn, saved && saved.ok ? "Exported" : copied ? "Copied" : "See below", label);
            };
            if (clipP) clipP.then(finish, finish); else finish();
          };
          if (toFile) macSaveViaPage(name, text, report); else report(null);
        });
      }
      function macShowText(text) {
        var ta = document.getElementById("noir-diag-text") || document.createElement("textarea");
        ta.id = "noir-diag-text";
        ta.readOnly = true;
        ta.value = text;
        ta.style.cssText = "width:100%;height:120px;font:11px ui-monospace,monospace;margin-top:6px;";
        if (!ta.parentNode) bar.appendChild(ta);
        try { ta.focus(); ta.select(); } catch (_) {}
      }

      exportBtn.addEventListener("click", function() {
        if (hasMacDiag) {
          if (macNative === false) { macFallbackExport(true); return; }
          // The file is written by the extension itself, so success means it is on disk: ~/Downloads/noir-diag-all-tabs-<ms>.json.
          macCall("noirDiagExport", macMeta(), function(r) {
            if (r && r.ok) { flashBtn(exportBtn, "Saved to Downloads", "Export JSON"); status.textContent = "Saved " + String(r.path || "").split("/").pop() + " (" + (r.count || 0) + " logs)"; return; }
            if (r && r.fallbackPath) { flashBtn(exportBtn, "Saved (app folder)", "Export JSON"); status.textContent = "Downloads refused; saved " + String(r.fallbackPath).split("/").pop() + " in the Noir app group folder"; return; }
            // No answer (store not loaded) or the store could not write: export from the open tabs instead.
            if (!r) macNative = false;
            macFallbackExport(true, r && r.error ? "native store: " + String(r.error).slice(0, 60) : "");
          });
          return;
        }
        var ua = "";
        try { ua = String(navigator.userAgent || ""); } catch (_) {}
        var isIOSLike = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
        if (isIOSLike && lastPayload) {
          shareOrCopyPayload(lastPayload, true);
          refresh();
          return;
        }
        try {
          chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagGet" }, function(res) {
            if (chrome.runtime.lastError) return;
            var pl = readPayload(res);
            if (!pl) return;
            lastPayload = pl;
            shareOrCopyPayload(pl, true);
          });
        } catch (_) {}
      });

      clearBtn.addEventListener("click", function() {
        if (hasMacDiag) {
          macTabsSend("sendMessageToAllContentScripts", { destination: "noirDiag", type: "noirDiagClear" });
          if (macNative === false) { lastPayload = null; setTimeout(refresh, 300); return; }
          macCall("noirDiagClear", {}, function() { lastPayload = null; refresh(); });
          return;
        }
        try {
          chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagClear" }, function() {
            void chrome.runtime.lastError;
            lastPayload = null;
            refresh();
          });
        } catch (_) {}
      });

      refresh();
    }
  }

  function tryMount() {
    if (document.getElementById("noir-cutout-bar")) return true;
    var target = findMainMountTarget();
    if (target) {
      mountControls(target);
      return true;
    }
    return false;
  }

  function initWhenVueReady() {
    tryMount();
    var app = document.getElementById("app") || document.body;
    if (app && typeof MutationObserver !== "undefined") {
      // Persistent lightweight observer: mounts once <main> appears after loadingSheet,
      // and re-mounts automatically if Vue ever swaps views and returns to <main>.
      var obs = new MutationObserver(function() {
        if (!document.getElementById("noir-cutout-bar")) tryMount();
      });
      obs.observe(app, { childList: true, subtree: true });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initWhenVueReady, { once: true });
  else initWhenVueReady();
})();
