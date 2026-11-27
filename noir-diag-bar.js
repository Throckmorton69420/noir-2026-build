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
    ["smart", "Smart Auto-Adapt (Studio Gray + Logos)"],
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
      if (hasWebExtMsg && typeof chrome !== "undefined" && chrome.tabs && chrome.tabs.query) {
        chrome.tabs.query({}, function(tabs) {
          if (!tabs || !tabs.length) return;
          for (var i = 0; i < tabs.length; i++) {
            try {
              chrome.tabs.sendMessage(tabs[i].id, {
                destination: "noirEnhance",
                type: "noirPrefsUpdated",
                prefs: prefs
              }, function() { void chrome.runtime.lastError; });
            } catch (_) {}
          }
        });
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
      selDef.value = prefs.defaultMode || "smart";
      selSite.value = (activeHost && prefs.perSite[activeHost]) ? prefs.perSite[activeHost] : "inherit";
      rowSite.style.display = activeHost ? "flex" : "none";
      chkSmear.checked = !!prefs.antiSmear;
      chkHdr.checked = prefs.hdrLimit !== false;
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
            chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
              if (tabs && tabs[0] && tabs[0].url) {
                try { activeHost = normalizeHost(new URL(tabs[0].url).hostname); } catch (_) {}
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

    if (prefsLoaded) syncUI();
    else loadAll();

    if (hasWebExtMsg && !document.getElementById("noir-diag-bar")) {
      var bar = document.createElement("div");
      bar.id = "noir-diag-bar";
      bar.setAttribute("role", "region");
      bar.setAttribute("aria-label", "Noir Diagnostics");

      var status = document.createElement("span");
      status.id = "noir-diag-count";
      status.textContent = "Logs: 0";

      var copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.textContent = "Copy Logs";

      var clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.textContent = "Clear";

      bar.appendChild(status);
      bar.appendChild(copyBtn);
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
          ta.select();
          return document.execCommand("copy");
        } catch (_) {
          return false;
        } finally {
          if (ta && ta.parentNode) ta.parentNode.removeChild(ta);
        }
      }

      function flashCopied() {
        copyBtn.textContent = "Copied";
        setTimeout(function() { copyBtn.textContent = "Copy Logs"; }, 1200);
      }

      function refresh() {
        chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagGet" }, function(res) {
          if (chrome.runtime.lastError || !res || !res.ok) return;
          status.textContent = "Logs: " + (res.entries ? res.entries.length : 0);
        });
      }

      copyBtn.addEventListener("click", function() {
        chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagGet" }, function(res) {
          if (chrome.runtime.lastError || !res || !res.ok) return;
          var text = JSON.stringify(res.entries || [], null, 2);
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(flashCopied).catch(function() {
              if (fallbackCopy(text)) flashCopied();
            });
          } else if (fallbackCopy(text)) {
            flashCopied();
          }
        });
      });

      clearBtn.addEventListener("click", function() {
        chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagClear" }, function() {
          refresh();
        });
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
