#!/usr/bin/env python3
import json
import os, time
import plistlib
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import zipfile

BUILD_DIR = os.path.dirname(os.path.abspath(__file__))

UPSTREAM_APP = "/Applications/Noir.app"
APP_PATH = "/Applications/Patched-Noir.app"
UPSTREAM_RES = os.path.join(UPSTREAM_APP if os.path.exists(UPSTREAM_APP) else APP_PATH, "Contents/PlugIns/Extension.appex/Contents/Resources")
EXT_RES = os.path.join(APP_PATH, "Contents/PlugIns/Extension.appex/Contents/Resources")
MAC_EXT_RES = os.path.join(APP_PATH, "Contents/PlugIns/Mac Extension.appex/Contents/Resources")
IOS_IPA_SRC = os.path.join(BUILD_DIR, "Noir-iOS-base.ipa")
IOS_IPA_OUT = os.path.join(BUILD_DIR, "Noir-2026.3.2-r59-Fixed-iOS.ipa")
MAC_ZIP_OUT = os.path.join(BUILD_DIR, "Noir-2026.3.2-r59-Fixed-macOS.zip")

CSP_BG_HANDLER = r"""
;(function noirCspAndSubframeBridge(){
  "use strict";
  if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.onMessage) return;
  var MAX_CSS_CHARS = 65536;
  var injectedByFrame = new Map();
  // r55: [x, y, w, h, tw, th] boxes in viewport CSS pixels -> base64 RGBA blocks (tw x th each), from a screenshot data URL.
  function noirScreenBlocks(url, sp) {
    return fetch(url).then(function (r) { return r.blob(); }).then(function (blob) { return createImageBitmap(blob); }).then(function (bmp) {
      var sx = bmp.width / sp.vw, sy = bmp.height / sp.vh, out = [];
      var off = typeof OffscreenCanvas === "function", cv = off ? new OffscreenCanvas(256, 128) : document.createElement("canvas");
      if (!off) { cv.width = 256; cv.height = 128; }
      var ctx = cv.getContext("2d", { willReadFrequently: true });
      for (var i = 0; i < sp.rects.length && i < 48; i++) {
        var q = sp.rects[i];
        if (!Array.isArray(q) || q.length < 6) { out.push(null); continue; }
        var tw = Math.round(q[4]), th = Math.round(q[5]);
        var x = Math.max(0, Math.floor(q[0] * sx)), y = Math.max(0, Math.floor(q[1] * sy));
        var w = Math.min(bmp.width - x, Math.ceil(q[2] * sx)), h = Math.min(bmp.height - y, Math.ceil(q[3] * sy));
        if (!(tw >= 1 && th >= 1 && tw <= 256 && th <= 128 && w >= 1 && h >= 1)) { out.push(null); continue; }
        ctx.clearRect(0, 0, 256, 128);
        ctx.imageSmoothingEnabled = false;   // r56: point sampling (nearest pixel), as the App Extension's library does
        ctx.drawImage(bmp, x, y, w, h, 0, 0, tw, th);
        var d = ctx.getImageData(0, 0, tw, th).data, bin = "";
        for (var k = 0; k < d.length; k += 8192) bin += String.fromCharCode.apply(null, d.subarray(k, Math.min(d.length, k + 8192)));
        out.push(btoa(bin));
      }
      try { bmp.close(); } catch (_) {}
      return out;
    });
  }
  chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
    if (!msg || typeof msg !== "object") return;
    if (!sender || sender.id !== chrome.runtime.id) return;
    // r55: screen pixels for the page that asks (its own visible area, never another tab's): the extension's screenshot of
    // the visible tab, cropped to the boxes asked for and sent back as small RGBA blocks. Nothing is stored or sent anywhere.
    if (msg.destination === "noirScreen" && msg.type === "noirScreenCapture") {
      var sp = msg.payload || {}, tab = sender.tab;
      if (!tab || !tab.active || sender.frameId || !chrome.tabs || typeof chrome.tabs.captureVisibleTab !== "function" || !Array.isArray(sp.rects) || !(sp.vw > 0) || !(sp.vh > 0)) { try { sendResponse({ ok: false }); } catch (_) {} return true; }
      try {
        chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }, function (url) {
          if (chrome.runtime.lastError || !url) { try { sendResponse({ ok: false }); } catch (_) {} return; }
          noirScreenBlocks(url, sp).then(function (b) { try { sendResponse({ ok: true, blocks: b }); } catch (_) {} }, function () { try { sendResponse({ ok: false }); } catch (_) {} });
        });
      } catch (_) { try { sendResponse({ ok: false }); } catch (_) {} }
      return true;
    }
    if (msg.destination === "noirEnhance" && msg.type === "noirPrefsUpdated" && msg.prefs && msg.relay) {
      try {
        if (chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === "function") {
          var payload = {};
          payload["noirCutoutPrefsV1"] = msg.prefs;
          chrome.storage.local.set(payload, function() { void chrome.runtime.lastError; });
        }
      } catch (_) {}
      try {
        if (chrome.tabs && typeof chrome.tabs.query === "function") {
          chrome.tabs.query({}, function(tabs) {
            if (!tabs || !tabs.length) return;
            for (var i = 0; i < tabs.length; i++) {
              try {
                chrome.tabs.sendMessage(tabs[i].id, {
                  destination: "noirEnhance",
                  type: "noirPrefsUpdated",
                  prefs: msg.prefs
                }, function() { void chrome.runtime.lastError; });
              } catch (_) {}
            }
          });
        }
      } catch (_) {}
      try { sendResponse({ ok: true }); } catch (_) {}
      return true;
    }
    if (msg.destination === "noirDiag") {
      try {
        if (!Array.isArray(globalThis.__noirBgDiag)) globalThis.__noirBgDiag = [];
        if (typeof globalThis.__noirBgDiagEnabled !== "boolean") globalThis.__noirBgDiagEnabled = true;
        var bgDiag = globalThis.__noirBgDiag;
        // r35: one diagnostic store for every tab, kept on this device (nothing leaves it). Pages push their entries
        // here as they log; an export from any tab reads this store, so every tab shows the same count and the same
        // entries, and entries of closed or suspended tabs stay. r21-r34 asked each open tab for its in-page buffer at
        // export time only. The store lives in the extension's own IndexedDB: a write to chrome.storage.local is
        // broadcast as storage.onChanged, with the old and new value, to the content scripts of EVERY tab that listens
        // (noir-enhance does, for prefs), so a store of thousands of entries saved while pages log would have been copied
        // into every open tab several times a second. chrome.storage.local is only the fallback where IndexedDB is
        // missing (saved at most every 3 s), and an earlier r35 build's storage copy is moved into IndexedDB once.
        var STORE_KEY = "__noirDiagStoreV1", FLAG_KEY = "__noirDiagEnabledV1", STORE_MAX = 3000, STORE_AGE_MS = 7 * 864e5;
        if (!globalThis.__noirDiagStore) globalThis.__noirDiagStore = { loaded: false, loading: false, entries: [], ids: {}, waiters: [], saveTimer: 0, db: undefined, dbWaiters: [] };
        var store = globalThis.__noirDiagStore;
        var hasStorage = !!(chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === "function");
        var entryKey = function(e) {
          if (e.id) return String(e.id);
          var dd = "";
          try { dd = JSON.stringify(e.d || null).slice(0, 80); } catch (_) {}
          return "x:" + (e.tabId == null ? "" : e.tabId) + ":" + (e.t || 0) + ":" + (e.src || "") + ":" + (e.k || "") + ":" + dd;
        };
        var trimStore = function() {
          var cut = Date.now() - STORE_AGE_MS, es = store.entries, changed = false;
          if (es.length && (es[0].t || 0) < cut) { store.entries = es = es.filter(function(e) { return (e.t || 0) >= cut; }); changed = true; }
          if (es.length > STORE_MAX) { store.entries = es = es.slice(es.length - STORE_MAX); changed = true; }
          if (changed) { store.ids = {}; for (var ki = 0; ki < es.length; ki++) store.ids[entryKey(es[ki])] = 1; }
        };
        var openDb = function(cb) {
          if (store.db !== undefined) { cb(store.db); return; }
          store.dbWaiters.push(cb);
          if (store.dbWaiters.length > 1) return;
          var fin = function(db) { store.db = db; var ws = store.dbWaiters.splice(0, store.dbWaiters.length); for (var di = 0; di < ws.length; di++) { try { ws[di](db); } catch (_) {} } };
          var idb = null;
          try { idb = globalThis.indexedDB || null; } catch (_) {}
          if (!idb) { fin(null); return; }
          try {
            var rq = idb.open("noirDiag", 1);
            rq.onupgradeneeded = function() { try { rq.result.createObjectStore("kv"); } catch (_) {} };
            rq.onsuccess = function() { fin(rq.result); };
            rq.onerror = rq.onblocked = function() { fin(null); };
          } catch (_) { fin(null); }
        };
        var dbGet = function(db, cb) {
          try {
            var rq = db.transaction("kv", "readonly").objectStore("kv").get("entries");
            rq.onsuccess = function() { cb(Array.isArray(rq.result) ? rq.result : []); };
            rq.onerror = function() { cb([]); };
          } catch (_) { cb([]); }
        };
        var dbPut = function(db, val) { try { var tx = db.transaction("kv", "readwrite"); if (val === null) tx.objectStore("kv").delete("entries"); else tx.objectStore("kv").put(val, "entries"); } catch (_) {} };
        var saveStore = function() {
          var canDb = false;
          try { canDb = !!globalThis.indexedDB && store.db !== null; } catch (_) {}
          if (store.saveTimer || (!canDb && !hasStorage)) return;
          store.saveTimer = setTimeout(function() {
            store.saveTimer = 0;
            openDb(function(db) {
              if (db) { dbPut(db, store.entries.slice()); return; }
              if (!hasStorage) return;
              try { var o = {}; o[STORE_KEY] = store.entries; chrome.storage.local.set(o, function() { void chrome.runtime.lastError; }); } catch (_) {}
            });
          }, store.db ? 600 : 3000);
        };
        var withStore = function(cb) {
          if (store.loaded) { cb(); return; }
          store.waiters.push(cb);
          if (store.loading) return;
          store.loading = true;
          var done = function(got) {
            var es = got && Array.isArray(got[STORE_KEY]) ? got[STORE_KEY].filter(function(e) { return e && typeof e === "object"; }) : [];
            // Entries pushed while the stored ones loaded are kept after them.
            store.entries = es.concat(store.entries);
            store.ids = {};
            for (var li = 0; li < store.entries.length; li++) store.ids[entryKey(store.entries[li])] = 1;
            if (got && typeof got[FLAG_KEY] === "boolean") globalThis.__noirBgDiagEnabled = got[FLAG_KEY];
            store.entries.sort(function(a, b) { return (a.t || 0) - (b.t || 0); });
            trimStore();
            store.loaded = true; store.loading = false;
            var ws = store.waiters.splice(0, store.waiters.length);
            for (var wi = 0; wi < ws.length; wi++) { try { ws[wi](); } catch (_) {} }
          };
          var fromLocal = function(cb2) {
            if (!hasStorage) { cb2(null); return; }
            try { chrome.storage.local.get([STORE_KEY, FLAG_KEY], function(got) { cb2(chrome.runtime && chrome.runtime.lastError ? null : got); }); } catch (_) { cb2(null); }
          };
          fromLocal(function(got) {
            openDb(function(db) {
              if (!db) { done(got); return; }
              dbGet(db, function(es) {
                var merged = {};
                merged[STORE_KEY] = es.concat(got && Array.isArray(got[STORE_KEY]) ? got[STORE_KEY] : []);
                if (got && typeof got[FLAG_KEY] === "boolean") merged[FLAG_KEY] = got[FLAG_KEY];
                if (got && Array.isArray(got[STORE_KEY])) {
                  // A storage copy from an earlier r35 build: moved into IndexedDB (saved below), then removed.
                  try { chrome.storage.local.remove(STORE_KEY, function() { void chrome.runtime.lastError; }); } catch (_) {}
                }
                done(merged);
                if (got && Array.isArray(got[STORE_KEY])) saveStore();
              });
            });
          });
        };
        var addEntries = function(list, meta) {
          var added = 0;
          for (var ai = 0; ai < list.length; ai++) {
            var e0 = list[ai];
            if (!e0 || typeof e0 !== "object") continue;
            var e = Object.assign({}, e0);
            if (meta) {
              if (meta.tabId != null && e.tabId == null) e.tabId = meta.tabId;
              if (meta.host && !e.host) e.host = meta.host;
              if (meta.url && !e.url) e.url = meta.url;
              if (meta.frame && !e.frame) e.frame = meta.frame;
            }
            var key = entryKey(e);
            if (store.ids[key]) continue;
            store.ids[key] = 1;
            store.entries.push(e);
            added++;
          }
          if (added) {
            var es = store.entries, n = es.length;
            if (n > 1 && (es[n - 1].t || 0) < (es[n - 2].t || 0)) es.sort(function(a, b) { return (a.t || 0) - (b.t || 0); });
            trimStore();
            saveStore();
          }
          return added;
        };
        var diagEnabledNow = globalThis.__noirBgDiagEnabled !== false;
        if (msg.type === "noirDiagPush" && msg.entry) {
          if (diagEnabledNow) {
            bgDiag.push(msg.entry);
            if (bgDiag.length > 60) bgDiag.splice(0, bgDiag.length - 60);
          }
          sendResponse({ ok: true, count: bgDiag.length });
          return true;
        }
        if (msg.type === "noirDiagPushBatch") {
          var stid = sender && sender.tab && typeof sender.tab.id === "number" ? sender.tab.id : null;
          withStore(function() {
            var n = 0;
            if (globalThis.__noirBgDiagEnabled !== false && Array.isArray(msg.entries)) {
              n = addEntries(msg.entries.slice(0, 400), { tabId: stid, host: String(msg.host || "").slice(0, 120), url: String(msg.url || "").slice(0, 300), frame: msg.frame === "sub" ? "sub" : "top" });
            }
            try { sendResponse({ ok: true, added: n, count: store.entries.length }); } catch (_) {}
          });
          return true;
        }
        var withActiveTab = function(cb) {
          if (typeof __noirFindActiveTab === "function") {
            __noirFindActiveTab(function(t) { cb(t && typeof t.id === "number" ? t.id : null); }, false);
            return;
          }
          if (!chrome.tabs || typeof chrome.tabs.query !== "function") { cb(null); return; }
          chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
            if (chrome.runtime && chrome.runtime.lastError) { cb(null); return; }
            var t = tabs && tabs[0];
            cb(t && typeof t.id === "number" ? t.id : null);
          });
        };
        var withAllTabs = function(cb) {
          if (!chrome.tabs || typeof chrome.tabs.query !== "function") { cb([]); return; }
          try {
            chrome.tabs.query({}, function(tabs) {
              if (chrome.runtime && chrome.runtime.lastError) { cb([]); return; }
              cb(Array.isArray(tabs) ? tabs : []);
            });
          } catch (_) { cb([]); }
        };
        if (msg.type === "noirDiagGet") {
          withStore(function() {
          withActiveTab(function(activeTabId) {
            withAllTabs(function(tabs) {
              var valid = [];
              for (var ti = 0; ti < tabs.length; ti++) {
                if (tabs[ti] && typeof tabs[ti].id === "number") valid.push(tabs[ti]);
              }
              var responded = false;
              var pending = valid.length;
              var missedTabs = [];
              var doneMap = {};
              var liveMeta = {};
              var openIds = {};
              for (var oi = 0; oi < valid.length; oi++) openIds[valid[oi].id] = 1;
              var bgList = [];
              for (var bi = 0; bi < bgDiag.length; bi++) {
                var be = bgDiag[bi];
                if (be && typeof be === "object") bgList.push(Object.assign({ src: "background" }, be));
              }
              if (globalThis.__noirBgDiagEnabled !== false) addEntries(bgList, null);
              // r32: a tab URL in the export keeps no query, fragment (OAuth tokens ride in #access_token=...) or
              // user:password@ part; r31's split("?") kept the fragment for tabs that did not answer.
              // r33: non-http(s) tab addresses (file:, data:, blob:, javascript:, about:) keep only their scheme: r32's
              // fallback kept a file: tab's local path and a data: tab's whole payload, and garbled blob: addresses.
              var bareUrl = function(u) {
                if (!u) return "";
                var s = String(u), m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
                if (!m) return "";
                var sch = m[1].toLowerCase();
                if (sch !== "http" && sch !== "https") return sch + ":";
                var scrub = function (p) { return String(p || "").split("/").map(function (g) { var d; try { d = decodeURIComponent(g); } catch (_) { d = g; } return (/@/.test(d) || d.length >= 40 || (d.length >= 16 && (/^[0-9a-f-]+$/i.test(d) || (/[0-9]/.test(d) && /[A-Za-z]/.test(d) && !/^[a-z0-9]+(?:[-_.][a-z0-9]+)+$/.test(d))))) ? "\u2026" : g; }).join("/"); };
                try { var x = new URL(s); return x.origin + scrub(x.pathname); } catch (_) {}
                var b = s.split(/[?#]/)[0].replace(/^(https?:\/\/)[^\/@]*@/i, "$1"), m2 = /^(https?:\/\/[^\/]*)(.*)$/i.exec(b);
                return m2 ? m2[1] + scrub(m2[2]) : b;
              };
              var activeHost = "";
              var activeUrl = "";
              var activeUa = "";
              var timeoutId = 0;
              var finalize = function() {
                if (responded) return;
                responded = true;
                if (timeoutId) { clearTimeout(timeoutId); timeoutId = 0; }
                for (var mi = 0; mi < valid.length; mi++) {
                  var mtid = valid[mi].id;
                  if (!doneMap[mtid]) {
                    var mhost = "";
                    try { if (valid[mi].url) mhost = new URL(valid[mi].url).hostname || ""; } catch (_) {}
                    missedTabs.push({ tabId: mtid, host: mhost, reason: "timeout" });
                  }
                }
                // r58: addresses already in the store (written by an older build) pass the same scrub on the way out.
                var entries = store.entries.map(function (en0) {
                  if (!en0 || typeof en0.url !== "string" || !/^https?:/i.test(en0.url)) return en0;
                  var su = bareUrl(en0.url);
                  return su === en0.url ? en0 : Object.assign({}, en0, { url: su });
                });
                var byTab = {}, tabMeta = [];
                // Every open tab is listed (with 0 entries if it logged nothing), then every closed tab the store holds.
                for (var vi = 0; vi < valid.length; vi++) {
                  var vt = valid[vi], lm = liveMeta[vt.id] || {}, vh = lm.host || "";
                  if (!vh) { try { if (vt.url && /^https?:/i.test(vt.url)) vh = new URL(vt.url).hostname || ""; } catch (_) {} }
                  var vm = byTab[String(vt.id)] = { tabId: vt.id, host: vh, url: lm.url ? bareUrl(lm.url) : bareUrl(vt.url), active: vt.id === activeTabId, open: true, count: 0 };
                  tabMeta.push(vm);
                }
                for (var ei2 = 0; ei2 < entries.length; ei2++) {
                  var en = entries[ei2];
                  if (en.tabId == null) continue;   // the background's own entries (bgCount) are not a tab
                  var tk = String(en.tabId), tm = byTab[tk];
                  if (!tm) { tm = byTab[tk] = { tabId: en.tabId, host: en.host || "", url: en.url || "", active: en.tabId === activeTabId, open: !!openIds[en.tabId], count: 0 }; tabMeta.push(tm); }
                  tm.count++;
                  if (!tm.open) { if (en.host) tm.host = en.host; if (en.url) tm.url = en.url; }
                }
                tabMeta.sort(function(a, b) { return (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.open ? 1 : 0) - (a.open ? 1 : 0) || (b.count - a.count); });
                var closed = 0;
                for (var ci2 = 0; ci2 < tabMeta.length; ci2++) if (!tabMeta[ci2].open) closed++;
                sendResponse({
                  ok: true,
                  payload: {
                    version: "2026.3.2-r59",
                    exportedAt: new Date().toISOString(),
                    enabled: globalThis.__noirBgDiagEnabled !== false,
                    store: "shared",
                    activeTabId: activeTabId,
                    host: activeHost,
                    url: activeUrl,
                    ua: activeUa,
                    totalTabs: valid.length,
                    tabCount: tabMeta.length,
                    closedTabs: closed,
                    tabs: tabMeta,
                    missedTabs: missedTabs,
                    bgCount: bgDiag.length,
                    count: entries.length,
                    max: STORE_MAX,
                    entries: entries
                  }
                });
              };
              if (!pending) { finalize(); return; }
              timeoutId = setTimeout(finalize, 2000);
              valid.forEach(function(tab) {
                var tid = tab.id;
                var isAct = tid === activeTabId;
                var fallbackHost = "";
                // r33: only an http(s) tab's host is reported; other schemes have none worth showing.
                try { if (tab.url && /^https?:/i.test(tab.url)) fallbackHost = new URL(tab.url).hostname || ""; } catch (_) {}
                if (isAct && !activeHost && fallbackHost) activeHost = fallbackHost;
                if (isAct && !activeUrl && tab.url) activeUrl = bareUrl(tab.url);
                var doneOne = false;
                var finishOne = function(resp) {
                  if (doneOne || responded) return;
                  doneOne = true;
                  doneMap[tid] = true;
                  var lastErr = chrome.runtime && chrome.runtime.lastError;
                  if (lastErr) {
                    missedTabs.push({ tabId: tid, host: fallbackHost, reason: "lastError", err: String(lastErr.message || lastErr).slice(0, 60) });
                  } else if (!resp || !resp.payload) {
                    missedTabs.push({ tabId: tid, host: fallbackHost, reason: "no-payload" });
                  } else {
                    var pl = resp.payload;
                    var thost = pl.host || fallbackHost || "";
                    var turl = bareUrl(pl.url || tab.url);
                    liveMeta[tid] = { host: thost, url: turl };
                    if (isAct) {
                      if (thost) activeHost = thost;
                      if (turl) activeUrl = turl;
                      if (pl.ua) activeUa = pl.ua;
                    }
                    // Anything the page logged but has not pushed yet joins the shared store (ids drop duplicates).
                    if (globalThis.__noirBgDiagEnabled !== false && Array.isArray(pl.entries)) addEntries(pl.entries, { tabId: tid, host: thost, url: turl, frame: "top" });
                  }
                  pending--;
                  if (pending <= 0) finalize();
                };
                try {
                  chrome.tabs.sendMessage(tid, { destination: "noirDiag", type: "noirDiagExport" }, { frameId: 0 }, finishOne);
                } catch (_) {
                  finishOne(null);
                }
              });
            });
          });
          });
          return true;
        }
        if (msg.type === "noirDiagClear") {
          bgDiag.length = 0;
          store.entries = []; store.ids = {}; store.loaded = true;
          try { if (hasStorage) chrome.storage.local.remove(STORE_KEY, function() { void chrome.runtime.lastError; }); } catch (_) {}
          openDb(function(db) { if (db) dbPut(db, null); });
          withAllTabs(function(tabs) {
            for (var ci = 0; ci < tabs.length; ci++) {
              if (tabs[ci] && typeof tabs[ci].id === "number") {
                try { chrome.tabs.sendMessage(tabs[ci].id, { destination: "noirDiag", type: "noirDiagClear" }, { frameId: 0 }, function() { void chrome.runtime.lastError; }); } catch (_) {}
              }
            }
            sendResponse({ ok: true, count: 0 });
          });
          return true;
        }
        if (msg.type === "noirDiagSetEnabled") {
          globalThis.__noirBgDiagEnabled = !!msg.enabled;
          try { if (hasStorage) { var fo = {}; fo[FLAG_KEY] = !!msg.enabled; chrome.storage.local.set(fo, function() { void chrome.runtime.lastError; }); } } catch (_) {}
          withAllTabs(function(tabs) {
            for (var si = 0; si < tabs.length; si++) {
              if (tabs[si] && typeof tabs[si].id === "number") {
                try { chrome.tabs.sendMessage(tabs[si].id, { destination: "noirDiag", type: "noirDiagSetEnabled", enabled: !!msg.enabled }, { frameId: 0 }, function() { void chrome.runtime.lastError; }); } catch (_) {}
              }
            }
            sendResponse({ ok: true, enabled: !!msg.enabled });
          });
          return true;
        }
      } catch (_) {}
      sendResponse({ ok: false });
      return true;
    }
    if (msg.destination !== "noirCsp") return;
    if (msg.type === "removeCSS") {
      if (!sender.tab || typeof sender.tab.id !== "number" || typeof sender.frameId !== "number") {
        sendResponse({ ok: false });
        return true;
      }
      var rKey = sender.tab.id + ":" + sender.frameId;
      var prevCss = injectedByFrame.get(rKey);
      injectedByFrame.delete(rKey);
      if (prevCss && chrome.scripting && typeof chrome.scripting.removeCSS === "function") {
        try {
          chrome.scripting.removeCSS({ target: { tabId: sender.tab.id, frameIds: [sender.frameId] }, css: prevCss }, function() {
            sendResponse({ ok: !chrome.runtime.lastError });
          });
        } catch (_) { sendResponse({ ok: false }); }
      } else {
        sendResponse({ ok: true });
      }
      return true;
    }
    if (msg.type === "insertCSS") {
      var css = typeof msg.css === "string" ? msg.css : "";
      if (!css || css.length > MAX_CSS_CHARS || /@import\b|url\s*\(/i.test(css) || !sender.tab || typeof sender.tab.id !== "number" || typeof sender.frameId !== "number") {
        sendResponse({ ok: false });
        return true;
      }
      var fKey = sender.tab.id + ":" + sender.frameId;
      var target = { tabId: sender.tab.id, frameIds: [sender.frameId] };
      var oldCss = injectedByFrame.get(fKey);
      if (oldCss === css) { sendResponse({ ok: true }); return true; }
      if (chrome.scripting && typeof chrome.scripting.insertCSS === "function") {
        var doInsert = function() {
          try {
            chrome.scripting.insertCSS({ target: target, css: css }, function() {
              var ok = !chrome.runtime.lastError;
              if (ok) injectedByFrame.set(fKey, css);
              sendResponse({ ok: ok });
            });
          } catch (_) { sendResponse({ ok: false }); }
        };
        try {
          if (oldCss && typeof chrome.scripting.removeCSS === "function") {
            chrome.scripting.removeCSS({ target: target, css: oldCss }, function() { void chrome.runtime.lastError; doInsert(); });
          } else {
            doInsert();
          }
        } catch (_) {
          sendResponse({ ok: false });
        }
      } else if (chrome.tabs && typeof chrome.tabs.insertCSS === "function") {
        try {
          chrome.tabs.insertCSS(sender.tab.id, { frameId: sender.frameId, code: css }, function() {
            var ok = !chrome.runtime.lastError;
            if (ok) injectedByFrame.set(fKey, css);
            sendResponse({ ok: ok });
          });
        } catch (_) { sendResponse({ ok: false }); }
      } else {
        sendResponse({ ok: false });
      }
      return true;
    }
    if (msg.type === "checkSubframeDark") {
      if (!sender.tab || typeof sender.tab.id !== "number") {
        sendResponse({ ok: false, active: false });
        return true;
      }
      if (chrome.scripting && typeof chrome.scripting.executeScript === "function") {
        try {
          chrome.scripting.executeScript({
            target: { tabId: sender.tab.id, frameIds: [0] },
            func: function() {
              try {
                var st = document.querySelectorAll("style.noir");
                for (var i = 0; i < st.length; i++) {
                  if (!st[i].disabled && st[i].textContent && st[i].textContent.trim().length > 0) return true;
                }
              } catch (_) {}
              return false;
            }
          }, function(results) {
            var isAct = !chrome.runtime.lastError && !!(results && results[0] && results[0].result);
            sendResponse({ ok: true, active: isAct });
          });
        } catch (_) {
          sendResponse({ ok: true, active: false });
        }
      } else {
        sendResponse({ ok: true, active: false });
      }
      return true;
    }
  });
})();
"""

POPUP_CUTOUT_CSS = """
#noir-cutout-bar{display:flex;flex-direction:column;gap:10px;padding:12px 16px;margin:0 var(--system-section-horizontal-margin, 16px) 18px;border-radius:var(--system-row-corner-radius, 12px);background:var(--system-row-background);border:1px solid var(--system-row-separator);font-size:13px;color:var(--system-text-color);flex-shrink:0}
.noir-cutout-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.noir-cutout-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.03em;color:var(--system-secondary-text-color)}
.noir-cutout-saved{font-size:11px;font-weight:600;color:var(--system-mint);opacity:0;transition:opacity 0.2s ease}
.noir-cutout-saved.visible{opacity:1}
.noir-cutout-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.noir-cutout-row select{-webkit-appearance:none;appearance:none;height:34px;min-height:34px;max-width:190px;padding:4px 12px;border-radius:8px;border:1px solid var(--system-row-separator);background:var(--system-secondary-background);color:var(--system-text-color);font-size:12px;cursor:pointer}
.noir-cutout-toggle input[type="checkbox"]{width:18px;height:18px;accent-color:var(--system-purple);cursor:pointer}
"""

def read_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write_text(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(data)

def strip_dev_forensics(js_text):
    stripped = re.sub(
        r"/\*__NOIR_DEV_FORENSICS_START__\*/.*?/\*__NOIR_DEV_FORENSICS_END__\*/",
        "",
        js_text,
        flags=re.DOTALL,
    )
    assert "__noirDumpForensics" not in stripped, "Dev forensics failed to strip!"
    return stripped

def build_manifest(existing_manifest_path):
    m = json.loads(read_text(existing_manifest_path))
    m["content_scripts"] = [
        {"matches": ["<all_urls>"], "js": ["dist/content/noir-prepaint.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/shared.js"], "all_frames": False, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/main.js"], "all_frames": False, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/frame.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/noir-enhance.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
    ]
    war = m.get("web_accessible_resources", [])
    if "dist/content/noir-main-bridge.js" not in war:
        war.append("dist/content/noir-main-bridge.js")
    m["web_accessible_resources"] = war
    perms = m.get("permissions", [])
    if "scripting" not in perms:
        perms.append("scripting")
    m["permissions"] = perms
    return json.dumps(m, indent=4) + "\n"

def build_background(existing_bg_path):
    bg = read_text(existing_bg_path)
    marker = ";(function noirCspAndSubframeBridge()"
    if marker in bg:
        bg = bg[:bg.index(marker)].rstrip() + "\n"

    # 1. Multi-tier active-tab lookup for iPadOS (Stage Manager / Split View / multi-window / popover focus)
    find_tab_helper = (
        'function __noirFindActiveTab(cb,needUrl){'
        'var done=!1;var fin=function(t){if(!done){done=!0;try{cb(t)}catch(_){}}};'
        'var pick=function(ts){if(!ts||!ts.length)return null;'
        'if(needUrl){for(var i=0;i<ts.length;i++){if(ts[i]&&(ts[i].url||ts[i].pendingUrl))return ts[i]}}'
        'return ts[0]||null};'
        'try{chrome.tabs.query({active:!0,currentWindow:!0},function(t1){try{'
        'var x=pick(t1);if(x&&(!needUrl||x.url||x.pendingUrl))return fin(x);'
        'chrome.tabs.query({active:!0,lastFocusedWindow:!0},function(t2){try{'
        'var y=pick(t2);if(y&&(!needUrl||y.url||y.pendingUrl))return fin(y);'
        'chrome.tabs.query({active:!0},function(t3){try{'
        'var z=pick(t3);fin(z||x||y||null)}catch(_){fin(x||y||null)}})'
        '}catch(_){fin(x||null)}})}catch(_){fin(null)}})}catch(_){fin(null)}}'
    )
    c_old = 'function c(e){return new Promise((a,o)=>{e&&e.tab&&e.tab.active&&e.tab.url?a(e.tab.url):chrome.tabs.query({active:!0,currentWindow:!0},function(e){e&&e.length>0?a(e[0].url):o()})})}'
    c_new = find_tab_helper + 'function c(e){return new Promise((a,o)=>{if(e&&e.tab&&e.tab.active&&(e.tab.url||e.tab.pendingUrl))return a(e.tab.url||e.tab.pendingUrl);__noirFindActiveTab(function(t){var u=t&&(t.url||t.pendingUrl);u?a(u):o()},!0)})}'
    if c_old not in bg:
        raise RuntimeError("background.js getActiveTabURL helper c(e) anchor not found")
    bg = bg.replace(c_old, c_new, 1)

    send_old = 'else if("sendMessageToActiveTab"===o.type)chrome.tabs.query({active:!0,currentWindow:!0},a=>{a&&a.length>0?chrome.tabs.sendMessage(a[0].id,o.payload,a=>{e.postMessage({success:!0,response:a})}):e.postMessage({success:!1})});'
    send_new = 'else if("sendMessageToActiveTab"===o.type)__noirFindActiveTab(a=>{a&&typeof a.id==="number"?chrome.tabs.sendMessage(a.id,o.payload,r=>{e.postMessage({success:!chrome.runtime.lastError,response:r})}):e.postMessage({success:!1})},!1);'
    if send_old not in bg:
        raise RuntimeError("background.js sendMessageToActiveTab anchor not found")
    bg = bg.replace(send_old, send_new, 1)

    priv_old = 'else if("getBrowserPrivateModeActive"===o.type)chrome.tabs.query({active:!0,currentWindow:!0},function(a){a&&a.length>0?e.postMessage({success:!0,response:a[0].incognito}):e.postMessage({success:!0,response:!1})});'
    priv_new = 'else if("getBrowserPrivateModeActive"===o.type)__noirFindActiveTab(function(a){e.postMessage({success:!0,response:!!(a&&a.incognito)})},!1);'
    if priv_old not in bg:
        raise RuntimeError("background.js getBrowserPrivateModeActive anchor not found")
    bg = bg.replace(priv_old, priv_new, 1)

    icon_old = 'else if("setActiveTabIcon"==o.type)o.payload.iconType?chrome.tabs.query({active:!0,currentWindow:!0},function(a){if(a&&a.length>0){const e=a[0].id;'
    icon_new = 'else if("setActiveTabIcon"==o.type)o.payload.iconType?__noirFindActiveTab(function(a){if(a){const e=a.id;'
    if icon_old not in bg:
        raise RuntimeError("background.js setActiveTabIcon anchor not found")
    bg = bg.replace(icon_old, icon_new, 1)

    tabs_old = '"getNumberOfTabsInWindow"==o.type?chrome.tabs.query({currentWindow:!0},function(a){e.postMessage({success:!0,response:a.length})})'
    tabs_new = '"getNumberOfTabsInWindow"==o.type?chrome.tabs.query({currentWindow:!0},function(a){a&&a.length?e.postMessage({success:!0,response:a.length}):chrome.tabs.query({lastFocusedWindow:!0},function(b){e.postMessage({success:!0,response:(b&&b.length)||1})})})'
    if tabs_old not in bg:
        raise RuntimeError("background.js getNumberOfTabsInWindow anchor not found")
    bg = bg.replace(tabs_old, tabs_new, 1)

    # 2. Sequential fallback executeScript injection so shared.js defines WNHost before main.js/frame.js run
    fallback_old = 'l({tabId:e,allFrames:!0},{file:"dist/content/shared.js"}),l({tabId:e,allFrames:!1},{file:"dist/content/main.js"}),l({tabId:e,allFrames:!0},{file:"dist/content/frame.js"})'
    fallback_new = 'l({tabId:e,allFrames:!0},{file:"dist/content/noir-prepaint.js"}).then(()=>l({tabId:e,allFrames:!0},{file:"dist/content/shared.js"})).then(()=>Promise.all([l({tabId:e,allFrames:!1},{file:"dist/content/main.js"}),l({tabId:e,allFrames:!0},{file:"dist/content/frame.js"})])).then(()=>l({tabId:e,allFrames:!0},{file:"dist/content/noir-enhance.js"})).catch(()=>{})'
    if fallback_old not in bg:
        raise RuntimeError("background.js onDOMContentLoaded fallback injection anchor not found")
    bg = bg.replace(fallback_old, fallback_new, 1)
    return bg.rstrip() + "\n" + CSP_BG_HANDLER.lstrip()

def build_standalone(patched_core_js, prepaint_js, enhance_js):
    return ";" + prepaint_js.rstrip() + "\n;/* END NOIR PREPAINT */\n" + patched_core_js.lstrip() + "\n;" + enhance_js.rstrip() + "\n"

def build_popup_css(existing_css_path):
    css = read_text(existing_css_path)
    css = css.replace("body:has(#container.Mac.webExtension.initializing){opacity:0;pointer-events:none}", "")
    idx = css.find("#noir-cutout-bar{")
    if idx != -1:
        css = css[:idx].rstrip()
    return css + "\n" + POPUP_CUTOUT_CSS.strip() + "\n"

def build_popup_js(existing_js_path, ios_target=False):
    js = read_text(existing_js_path)
    if ios_target:
        plat_old = '8816:e=>{e.exports={CURRENT_PLATFORM:"macOS"}}'
        plat_new = '8816:e=>{e.exports={CURRENT_PLATFORM:"iOS"}}'
        if plat_old not in js:
            raise RuntimeError("popup.js CURRENT_PLATFORM anchor not found")
        js = js.replace(plat_old, plat_new, 1)
    lcfg_old = 'getLocalConfig(){return new Promise(e=>{chrome.storage.local.get("config",t=>{e(t?.config?t.config:n)})})}'
    lcfg_new = 'getLocalConfig(){return new Promise(e=>{try{chrome.storage.local.get("config",t=>{e(!chrome.runtime?.lastError&&t?.config?t.config:n)})}catch{e(n)}})}'
    if lcfg_old not in js:
        raise RuntimeError("popup.js getLocalConfig anchor not found")
    js = js.replace(lcfg_old, lcfg_new, 1)

    wnc_old = 'async loadConfig(){await this.loadLocalConfigIfAvailable(),await this.loadRemoteConfigIfNeeded()}'
    wnc_new = 'async loadConfig(){try{await this.loadLocalConfigIfAvailable()}catch{}try{await this.loadRemoteConfigIfNeeded()}catch{}this.config||this.assignConfig(o)}'
    if wnc_old not in js:
        raise RuntimeError("popup.js WNConfigManager.loadConfig anchor not found")
    js = js.replace(wnc_old, wnc_new, 1)

    url_old = 'makePresentableURL:e=>e.startsWith("http://")||e.startsWith("https://")?e.split("://").slice(1).join(""):e'
    url_new = 'makePresentableURL:e=>e&&(e.startsWith("http://")||e.startsWith("https://"))?e.split("://").slice(1).join(""):e||""'
    if url_old not in js:
        raise RuntimeError("popup.js makePresentableURL anchor not found")
    js = js.replace(url_old, url_new, 1)

    asl_old = 'availableScopeLevels(){if(!this.tabURL)return[];let e=qe(this.tabURL);'
    asl_new = 'availableScopeLevels(){if(!this.tabURL||!this.tabURL.url)return[];let e=qe(this.tabURL);'
    if asl_old not in js:
        raise RuntimeError("popup.js availableScopeLevels anchor not found")
    js = js.replace(asl_old, asl_new, 1)

    acfg_old = 'awaitConfig(){return new Promise(e=>{"ready"==this.state?e():this.configReadyRelay.push(()=>e())})}'
    acfg_new = 'awaitConfig(){return new Promise(e=>{if("ready"==this.state)return e();let t=!1;const a=()=>{t||(t=!0,e())};this.configReadyRelay.push(a),setTimeout(a,1200)})}'
    if acfg_old not in js:
        raise RuntimeError("popup.js awaitConfig anchor not found")
    js = js.replace(acfg_old, acfg_new, 1)

    prep_m = re.search(r'setTimeout\(\(\)=>\{this\.loadTimedOut=!0\},400\),document\.dispatchEvent\(new CustomEvent\("closeAllCovers"\)\),e\)this\.tabURL=(\w+)\(e\);else\{const e=await _t\.shared\.delegate\.getActiveTabURL\(\);e&&\(this\.tabURL=e\)\}this\.showOnboardingSheet=this\.tabURL\?\.url\?\.includes\("getnoir\.app/install"\),_t\.shared\.delegate\.sendMessageToActiveTab\(\{type:"requestStatus"\}\),this\.browserPrivateModeActive=await _t\.shared\.delegate\.getBrowserPrivateModeActive\(\)\}', js)
    if not prep_m:
        raise RuntimeError("popup.js prepareForDisplay anchor not found")
    tab_fn = prep_m.group(1)
    prep_new = f'setTimeout(()=>{{this.loadTimedOut=!0}},400),setTimeout(()=>{{this.isReady||(this.isReady=!0)}},800),document.dispatchEvent(new CustomEvent("closeAllCovers")),e)this.tabURL={tab_fn}(e);else{{try{{const e=await _t.shared.delegate.getActiveTabURL();e&&(this.tabURL=e)}}catch{{}}}}this.showOnboardingSheet=this.tabURL?.url?.includes("getnoir.app/install"),_t.shared.delegate.sendMessageToActiveTab({{type:"requestStatus"}});try{{this.browserPrivateModeActive=await _t.shared.delegate.getBrowserPrivateModeActive()}}catch{{this.browserPrivateModeActive=!1}}this.tabURL?.url||this.loadPageConfig()}}'
    js = js[:prep_m.start()] + prep_new + js[prep_m.end():]

    lpc_old = 'async loadPageConfig(){if(!this.tabURL.url)return;await St.shared.awaitConfig();'
    lpc_new = 'async loadPageConfig(){try{await St.shared.awaitConfig();if(!St.shared.config?.global)return;if(!this.tabURL?.url){this.globalConfig=Object.assign({},St.shared.config.global),this.resolvedConfig=Object.assign({},this.globalConfig,this.pageConfig),this.themes=St.shared.themes||[];return}'
    if lpc_old not in js:
        raise RuntimeError("popup.js loadPageConfig head anchor not found")
    js = js.replace(lpc_old, lpc_new, 1)

    lpc_tail_old = 'setTimeout(()=>{this.isReady=!0},300)},parseStatus(e){'
    lpc_tail_new = '}finally{setTimeout(()=>{this.isReady=!0},300)}},parseStatus(e){'
    if lpc_tail_old not in js:
        raise RuntimeError("popup.js loadPageConfig tail anchor not found")
    js = js.replace(lpc_tail_old, lpc_tail_new, 1)
    return js

def build_popup_html(existing_html_path):
    html = read_text(existing_html_path)
    tag = '<script src="./js/noir-diag-bar.js"></script>'
    if tag not in html:
        html, n = re.subn(r'</body>', f'\t\t{tag}\n\t</body>', html, count=1, flags=re.I)
        if n == 0:
            raise RuntimeError("popup.html missing </body> tag for noir-diag-bar.js injection")
    return html


PATCHED_ENTITLEMENTS = """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>com.apple.security.app-sandbox</key>
	<true/>
	<key>com.apple.security.network.client</key>
	<true/>
	<key>com.apple.security.temporary-exception.files.home-relative-path.read-write</key>
	<array>
		<string>/Library/Group Containers/group.NoirApp.data.patched/</string>
		<string>/Downloads/</string>
	</array>
	<key>com.apple.security.temporary-exception.shared-preference.read-write</key>
	<array>
		<string>group.NoirApp.data.patched</string>
	</array>
</dict>
</plist>
"""

def prepare_patched_mac_app():
    """Build the patched app in a staging copy and replace /Applications/Patched-Noir.app only when its native parts link.

    Source: clean /Applications/Noir.app when present (else the installed Patched-Noir.app). r38: everything native is
    done on APP_PATH + ".staging" first; if the diagnostic store cannot be built or linked into Mac Extension.appex the
    build stops here and the installed app is left exactly as it was (r37 installed an app whose store never loaded).
    """
    sys.path.insert(0, os.path.join(BUILD_DIR, "tools"))
    import macho_check
    stage = APP_PATH + ".staging"
    if os.path.exists(stage):
        shutil.rmtree(stage)
    src = UPSTREAM_APP if os.path.exists(UPSTREAM_APP) else APP_PATH
    if not os.path.exists(src):
        raise SystemExit(f"BUILD FAILED: neither {UPSTREAM_APP} nor {APP_PATH} exists")
    subprocess.run(["ditto", src, stage], check=True)

    # 1. Install libNoirMacGroupBridge.dylib
    fw_dir = os.path.join(stage, "Contents/Frameworks")
    os.makedirs(fw_dir, exist_ok=True)
    shutil.copy2(os.path.join(BUILD_DIR, "tools/libNoirMacGroupBridge.dylib"), os.path.join(fw_dir, "libNoirMacGroupBridge.dylib"))

    # 1b. The Safari App Extension's diagnostic store (tools/mac/NoirDiagStore.m), built with this Mac's own clang.
    # macOS Safari runs Mac Extension.appex (no background page): this library keeps one log for every tab in the app
    # group container and writes Export JSON to ~/Downloads. r38: it links the group bridge itself (-needed_library),
    # so Mac Extension needs one load command for both, in the slot the bridge used (r37: no header room for a second).
    diag_out = os.path.join(fw_dir, "libNoirDiagStore.dylib")
    try:
        subprocess.run(["xcrun", "clang", "-dynamiclib", "-fobjc-arc", "-O2", "-arch", "arm64", "-arch", "x86_64",
                        "-mmacosx-version-min=12.0", "-framework", "Foundation", "-framework", "AppKit", "-framework", "CoreGraphics", "-framework", "SafariServices", "-framework", "WebKit",
                        "-install_name", macho_check.STORE_LOAD,
                        "-Wl,-needed_library," + os.path.join(fw_dir, "libNoirMacGroupBridge.dylib"),
                        "-Wl,-rpath,@loader_path", "-Wl,-headerpad_max_install_names",
                        "-o", diag_out, os.path.join(BUILD_DIR, "tools/mac/NoirDiagStore.m")], check=True)
    except Exception as e:
        shutil.rmtree(stage, ignore_errors=True)
        raise SystemExit(f"BUILD FAILED: libNoirDiagStore.dylib was not built ({e}). The installed Patched-Noir.app was not changed.")
    print(f"OK: built libNoirDiagStore.dylib ({os.path.getsize(diag_out)} bytes, links libNoirMacGroupBridge.dylib)")

    # 2. Patch Info.plist bundle IDs & display names across app + all 4 plugins
    plist_updates = [
        ("Contents/Info.plist", "nl.jeffreykuiken.NoirApp.mac.patched", "Patched Noir"),
        ("Contents/PlugIns/Extension.appex/Contents/Info.plist", "nl.jeffreykuiken.NoirApp.mac.patched.WebExtension", "Patched Noir Web"),
        ("Contents/PlugIns/Mac Extension.appex/Contents/Info.plist", "nl.jeffreykuiken.NoirApp.mac.patched.Mac-Extension", "Patched Noir"),
        ("Contents/PlugIns/Intents Handler.appex/Contents/Info.plist", "nl.jeffreykuiken.NoirApp.mac.patched.Intents-Handler", None),
        ("Contents/PlugIns/WidgetsExtension.appex/Contents/Info.plist", "nl.jeffreykuiken.NoirApp.mac.patched.WidgetsExtension", None),
    ]
    for rel, bid, dname in plist_updates:
        p = os.path.join(stage, rel)
        with open(p, "rb") as f:
            pl = plistlib.load(f)
        pl["CFBundleIdentifier"] = bid
        if dname is not None:
            pl["CFBundleDisplayName"] = dname
        with open(p, "wb") as f:
            plistlib.dump(pl, f)

    # 3. Load commands. The app and three plugins load the group bridge; Mac Extension loads the store (which loads the
    # bridge). A Mac Extension that already loads the bridge has that command rewritten in place to the store.
    macho_check.link_dylib(os.path.join(stage, "Contents/MacOS/Noir"), "@executable_path/../Frameworks/libNoirMacGroupBridge.dylib")
    for bin_rel in [
        "Contents/PlugIns/Extension.appex/Contents/MacOS/Extension",
        "Contents/PlugIns/Intents Handler.appex/Contents/MacOS/Intents Handler",
        "Contents/PlugIns/WidgetsExtension.appex/Contents/MacOS/WidgetsExtension",
    ]:
        macho_check.link_dylib(os.path.join(stage, bin_rel), macho_check.BRIDGE_LOAD)
    mac_ext = os.path.join(stage, "Contents/PlugIns/Mac Extension.appex/Contents/MacOS/Mac Extension")
    try:
        macho_check.link_dylib(mac_ext, macho_check.STORE_LOAD, replace_name=macho_check.BRIDGE_LOAD)
    except Exception as e:
        shutil.rmtree(stage, ignore_errors=True)
        raise SystemExit(f"BUILD FAILED: Mac Extension cannot load libNoirDiagStore.dylib ({e}). The installed Patched-Noir.app was not changed.")
    problems = macho_check.check_mac_extension_links(stage)
    if problems:
        shutil.rmtree(stage, ignore_errors=True)
        raise SystemExit("BUILD FAILED: " + "; ".join(problems) + ". The installed Patched-Noir.app was not changed.")
    print("OK: Mac Extension -> libNoirDiagStore.dylib -> libNoirMacGroupBridge.dylib resolve in every slice")

    # 4. Native parts link: only now replace the installed app.
    if os.path.exists(APP_PATH):
        shutil.rmtree(APP_PATH)
    os.rename(stage, APP_PATH)

def main():
    prepare_patched_mac_app()
    # Ensure Phase 2 core bundles are freshly built from clean base_core
    subprocess.run([sys.executable, os.path.join(BUILD_DIR, "tools/patch_core_engine.py")], check=True)

    prepaint_raw = read_text(os.path.join(BUILD_DIR, "noir-prepaint.js"))
    main_bridge_js = read_text(os.path.join(BUILD_DIR, "noir-main-bridge.js"))
    prepaint_js = prepaint_raw.replace('/*__NOIR_INLINE_BRIDGE__*/""', json.dumps(main_bridge_js))
    enhance_js = strip_dev_forensics(read_text(os.path.join(BUILD_DIR, "noir-enhance.js")))
    diag_bar_js = read_text(os.path.join(BUILD_DIR, "noir-diag-bar.js"))
    user_script_js = read_text(os.path.join(BUILD_DIR, "SafariExtensionViewUserScript.js"))
    patched_standalone_core = read_text(os.path.join(BUILD_DIR, "standalone.core.patched.js"))
    patched_shared_js = read_text(os.path.join(BUILD_DIR, "shared.js"))

    # 1. Build derived files from clean upstream Noir.app resources (fallback to Patched-Noir.app)
    manifest_str = build_manifest(os.path.join(UPSTREAM_RES, "manifest.json"))
    bg_str = build_background(os.path.join(UPSTREAM_RES, "dist/background.js"))
    standalone_str = build_standalone(patched_standalone_core, prepaint_js, enhance_js)
    popup_css_str = build_popup_css(os.path.join(UPSTREAM_RES, "dist/popup/style/popup.css"))
    popup_js_str = build_popup_js(os.path.join(UPSTREAM_RES, "dist/popup/js/popup.js"), ios_target=False)
    popup_js_ios_str = build_popup_js(os.path.join(UPSTREAM_RES, "dist/popup/js/popup.js"), ios_target=True)
    popup_html_str = build_popup_html(os.path.join(UPSTREAM_RES, "dist/popup/popup.html"))

    # Save staged release copies in BUILD_DIR
    write_text(os.path.join(BUILD_DIR, "manifest.json"), manifest_str)
    write_text(os.path.join(BUILD_DIR, "background.js"), bg_str)
    write_text(os.path.join(BUILD_DIR, "standalone.js"), standalone_str)
    write_text(os.path.join(BUILD_DIR, "popup.css"), popup_css_str)
    write_text(os.path.join(BUILD_DIR, "popup.js"), popup_js_str)
    write_text(os.path.join(BUILD_DIR, "noir-prepaint.built.js"), prepaint_js)
    write_text(os.path.join(BUILD_DIR, "noir-enhance.release.js"), enhance_js)

    # 2. Sync into BOTH macOS Extension.appex and Mac Extension.appex
    for target_res in [EXT_RES, MAC_EXT_RES]:
        write_text(os.path.join(target_res, "dist/content/noir-prepaint.js"), prepaint_js)
        write_text(os.path.join(target_res, "dist/content/noir-main-bridge.js"), main_bridge_js)
        write_text(os.path.join(target_res, "dist/content/noir-enhance.js"), enhance_js)
        write_text(os.path.join(target_res, "dist/content/shared.js"), patched_shared_js)
        write_text(os.path.join(target_res, "dist/content/standalone.js"), standalone_str)
        write_text(os.path.join(target_res, "dist/popup/js/noir-diag-bar.js"), diag_bar_js)
        write_text(os.path.join(target_res, "dist/popup/js/popup.js"), popup_js_str)
        write_text(os.path.join(target_res, "dist/popup/style/popup.css"), popup_css_str)
        write_text(os.path.join(target_res, "dist/popup/popup.html"), popup_html_str)
        write_text(os.path.join(target_res, "dist/background.js"), bg_str)

    write_text(os.path.join(EXT_RES, "manifest.json"), manifest_str)
    write_text(os.path.join(MAC_EXT_RES, "SafariExtensionViewUserScript.js"), user_script_js)

    # 3. Strip macOS extended attributes and ad-hoc sign dylib, all PlugIns, and Patched-Noir.app with ad-hoc-safe sandbox entitlements
    subprocess.run(["xattr", "-cr", APP_PATH], check=False)
    subprocess.run(["codesign", "--force", "--sign", "-", os.path.join(APP_PATH, "Contents/Frameworks/libNoirMacGroupBridge.dylib")], check=True)
    if os.path.exists(os.path.join(APP_PATH, "Contents/Frameworks/libNoirDiagStore.dylib")):
        subprocess.run(["codesign", "--force", "--sign", "-", os.path.join(APP_PATH, "Contents/Frameworks/libNoirDiagStore.dylib")], check=True)
    with tempfile.NamedTemporaryFile("w", suffix=".plist", delete=False) as tf:
        tf.write(PATCHED_ENTITLEMENTS)
        ent_path = tf.name
    try:
        plugins_dir = os.path.join(APP_PATH, "Contents/PlugIns")
        for item in sorted(os.listdir(plugins_dir)):
            if item.endswith(".appex"):
                p = os.path.join(plugins_dir, item)
                subprocess.run(["codesign", "--force", "--sign", "-", "--entitlements", ent_path, p], check=True)
        subprocess.run(["codesign", "--force", "--sign", "-", "--entitlements", ent_path, APP_PATH], check=True)
    finally:
        if os.path.exists(ent_path):
            os.remove(ent_path)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", APP_PATH], check=True)
    print("OK: macOS Patched-Noir.app updated and codesign verified")

    # 4. Package macOS zip (--norsrc avoids embedding ._ FinderInfo resource forks that break codesign --verify)
    if os.path.exists(MAC_ZIP_OUT):
        os.remove(MAC_ZIP_OUT)
    subprocess.run(["ditto", "-c", "-k", "--norsrc", "--keepParent", APP_PATH, MAC_ZIP_OUT], check=True)
    print(f"OK: Packaged {MAC_ZIP_OUT} ({os.path.getsize(MAC_ZIP_OUT)} bytes)")

    # 5. Patch & repackage iOS IPA (unsigned for Feather)
    ios_work = os.path.join(BUILD_DIR, "ios_unpack")
    if os.path.exists(ios_work):
        shutil.rmtree(ios_work)
    os.makedirs(ios_work, exist_ok=True)
    with zipfile.ZipFile(IOS_IPA_SRC, "r") as zf:
        zf.extractall(ios_work)

    ios_ext = os.path.join(ios_work, "Payload/Noir.app/PlugIns/Extension.appex")
    for rel in ["dist/content/main.js", "dist/content/frame.js"]:
        shutil.copy2(os.path.join(EXT_RES, rel), os.path.join(ios_ext, rel))
    ios_mf = json.loads(build_manifest(os.path.join(ios_ext, "manifest.json")))
    ios_mf["version"] = "2026.3.2"
    ios_manifest_str = json.dumps(ios_mf, indent=4) + "\n"

    write_text(os.path.join(ios_ext, "manifest.json"), ios_manifest_str)
    write_text(os.path.join(ios_ext, "dist/content/noir-prepaint.js"), prepaint_js)
    write_text(os.path.join(ios_ext, "dist/content/noir-main-bridge.js"), main_bridge_js)
    write_text(os.path.join(ios_ext, "dist/content/noir-enhance.js"), enhance_js)
    write_text(os.path.join(ios_ext, "dist/content/shared.js"), patched_shared_js)
    write_text(os.path.join(ios_ext, "dist/content/standalone.js"), standalone_str)
    write_text(os.path.join(ios_ext, "dist/popup/js/noir-diag-bar.js"), diag_bar_js)
    write_text(os.path.join(ios_ext, "dist/popup/js/popup.js"), popup_js_ios_str)
    write_text(os.path.join(ios_ext, "dist/popup/style/popup.css"), popup_css_str)
    write_text(os.path.join(ios_ext, "dist/popup/popup.html"), popup_html_str)
    write_text(os.path.join(ios_ext, "dist/background.js"), bg_str)

    # The base .ipa stores every file 0644 (extractall drops modes anyway): give Mach-O binaries their execute bit
    # so the unsigned .ipa installs without relying on the sideloader to repair permissions.
    MACHO = {b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"}
    for dp, _, fns in os.walk(os.path.join(ios_work, "Payload")):
        for fn in fns:
            fp = os.path.join(dp, fn)
            with open(fp, "rb") as fh:
                if fh.read(4) in MACHO:
                    os.chmod(fp, 0o755)

    if os.path.exists(IOS_IPA_OUT):
        os.remove(IOS_IPA_OUT)
    # r34: reproducible .ipa. `zip -qr` stored each file's mtime (extraction or write time) and extra time/uid fields, so
    # two builds from the same inputs got different SHA-256s while every file inside was identical. Every entry now
    # gets one fixed timestamp, no extra fields (-X), and a sorted entry order.
    fixed_t = time.mktime((2026, 1, 1, 12, 0, 0, 0, 0, -1))
    entries = []
    for dp, dns, fns in os.walk(os.path.join(ios_work, "Payload")):
        dns.sort()
        for n in [dp] + [os.path.join(dp, f) for f in fns]:
            os.utime(n, (fixed_t, fixed_t))
            entries.append(os.path.relpath(n, ios_work))
    entries = sorted(set(entries))
    subprocess.run(["zip", "-qX", "-@", IOS_IPA_OUT], cwd=ios_work, check=True, input="\n".join(entries) + "\n", text=True)
    subprocess.run(["unzip", "-tq", IOS_IPA_OUT], check=True)
    shutil.rmtree(ios_work)
    print(f"OK: Packaged & verified {IOS_IPA_OUT} ({os.path.getsize(IOS_IPA_OUT)} bytes)")

if __name__ == "__main__":
    main()
