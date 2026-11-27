# Noir 2026.2.4 Core Bundle Forensics Report

## 1. Bundle Inventory & Module Distribution

| Target | File | Size (bytes) | Core Engine Markers |
| --- | --- | ---: | --- |
| macOS WebExt | `frame.js` | 1,154 | (none) |
| macOS WebExt | `main.js` | 262,936 | lnXdpd, prefers-color-scheme, iIS |
| macOS WebExt | `noir-enhance.js` | 137,017 | background-clip |
| macOS WebExt | `noir-main-bridge.js` | 10,638 | (none) |
| macOS WebExt | `noir-prepaint.js` | 19,396 | (none) |
| macOS WebExt | `shared.js` | 239,994 | _parseDeclaration, WNColor, darken(, background-clip, containsDarkModeStyling, prefers-color-scheme, WNTheme |
| macOS WebExt | `standalone.js` | 1,520,965 | _parseDeclaration, WNColor, darken(, background-clip, mask-image, containsDarkModeStyling, lnXdpd, prefers-color-scheme, iIS, WNTheme |
| macOS AppExt | `frame.js` | 1,154 | (none) |
| macOS AppExt | `main.js` | 262,936 | lnXdpd, prefers-color-scheme, iIS |
| macOS AppExt | `noir-enhance.js` | 137,017 | background-clip |
| macOS AppExt | `noir-main-bridge.js` | 10,638 | (none) |
| macOS AppExt | `noir-prepaint.js` | 19,396 | (none) |
| macOS AppExt | `shared.js` | 239,994 | _parseDeclaration, WNColor, darken(, background-clip, containsDarkModeStyling, prefers-color-scheme, WNTheme |
| macOS AppExt | `standalone.js` | 1,520,965 | _parseDeclaration, WNColor, darken(, background-clip, mask-image, containsDarkModeStyling, lnXdpd, prefers-color-scheme, iIS, WNTheme |
| iOS Base IPA | `frame.js` | 1,154 | (none) |
| iOS Base IPA | `main.js` | 262,936 | lnXdpd, prefers-color-scheme, iIS |
| iOS Base IPA | `noir-enhance.js` | 127,837 | background-clip |
| iOS Base IPA | `noir-main-bridge.js` | 10,638 | (none) |
| iOS Base IPA | `noir-prepaint.js` | 19,396 | (none) |
| iOS Base IPA | `shared.js` | 239,994 | _parseDeclaration, WNColor, darken(, background-clip, containsDarkModeStyling, prefers-color-scheme, WNTheme |
| iOS Base IPA | `standalone.js` | 1,511,785 | _parseDeclaration, WNColor, darken(, background-clip, mask-image, containsDarkModeStyling, lnXdpd, prefers-color-scheme, iIS, WNTheme |

## 2. Webpack Modules in `standalone.js` Core (60 modules, 1,364,527 bytes)

| Module ID | Length | Classes | Exports Preview |
| --- | ---: | --- | --- |
| `2` | 3,020 | `-` | `lzCompress:function(e,a=16,o=String.fromCharCode){if(null==e)return"";var t,i,r,n={` |
| `19` | 104,923 | `-` | `` |
| `56` | 865 | `BaseNode` | `BaseNode:class{theme;containerDelegate;nodes=[];constructor(e){if(this.theme=e.theme,this.containerD` |
| `238` | 1,556 | `StyleNode` | `StyleNode:class extends t{parseRuleGroup(e){this.selector=e.selectorText,e.style&&(this.parseStyleDe` |
| `535` | 5,676 | `WNStyleDeclaration` | `WNStyleDeclaration:class{properties={` |
| `663` | 314 | `ScopeNode` | `ScopeNode:class extends t{parseRuleGroup(e){this.scope={start:e.start,end:e.end` |
| `1970` | 1,200 | `WNTheme` | `WNTheme:class{id;bgColorPole;textColorPole;imageStyle;invertIcons;options;constructor(e,a){this.id=e` |
| `1974` | 153,798 | `-` | `` |
| `2026` | 967 | `-` | `parseStyleRule:function(e,a,m){let d;switch(t&&i&&r&&n&&s&&c&&g&&l\|\|(t=o(238).StyleNode,i=o(4254).Im` |
| `2218` | 6,871 | `-` | `WNInlineStyleManager:g` |
| `2641` | 422 | `-` | `sendMessageToBackgroundScript:function(e,a={` |
| `2682` | 4,601 | `-` | `WNConfigManager:s` |
| `2948` | 64 | `-` | `isIFrame:a` |
| `3019` | 245 | `WNStyle` | `WNStyle:class{root;theme;containerDelegate;constructor(e,a,o){this.theme=a,this.containerDelegate=o,` |
| `3040` | 298 | `BlockNode` | `BlockNode:class extends t{get formattedGroupRule(){return""` |
| `3150` | 2,071 | `WNPageConfig` | `WNPageConfig:class{tabURL;updateHandler;scope;config;theme;constructor(e,a){this.tabURL=e,this.updat` |
| `3224` | 455 | `-` | `parseURL:function(e){const a=t(e,{validateHostname:!1,mixedInputs:!0` |
| `3230` | 395 | `-` | `awaitHead:function(e=document){return new Promise(a=>{if(e.head)a();else{const o=new MutationObserve` |
| `3707` | 960 | `WNSiteAssist` | `WNSiteAssist:class{key;info;constructor(e,a){this.key=e,this.info=a` |
| `3734` | 4,375 | `WNAppExtDelegate` | `WNAppExtDelegate:class{constructor(e,a){this.styleAssistProvider=e,this._registerNativeMessageHandle` |
| `3789` | 1,138 | `WNSingleCache` | `WNSingleCache:class{name;storage;compress;value;constructor(e,a=!0,o="local"){this.name=e,this.compr` |
| `3851` | 1,301 | `-` | `DEFAULT_CONFIG:i` |
| `3968` | 8,025 | `-` | `WNKeyboardShortcutsManager:l` |
| `3984` | 16,365 | `-` | `WNContainer:v` |
| `4254` | 753 | `-` | `ImportNode:s` |
| `4552` | 787 | `WNHelperManager` | `WNHelperManager:class{managedElement;helperReady=!1;constructor(){this._registerObserver(),this._cre` |
| `4637` | 260 | `-` | `getDynamicFontSize:function(e="body"){const a=document.createElement("div");a.style.cssText=`font:-a` |
| `4810` | 140 | `-` | `WNExtension:a` |
| `5041` | 1,452 | `WNThrottler` | `WNThrottler:class{maxOperationsPerPeriod;period;queueMode="none";maxTimeouts=null;timeoutDuration=nu` |
| `5092` | 235 | `ContainerNode` | `ContainerNode:class extends t{parseRuleGroup(e){this.conditionText=e.conditionText,this.parseSubNode` |
| `5226` | 1,678 | `WNImageStyleManager` | `WNImageStyleManager:class extends t{theme;ignoredSelectors;currentReferenceNumber=1;referenceNumberC` |
| `5427` | 135 | `RootNode` | `RootNode:class extends t{parseRuleGroup(e){this.parseSubNodes(e.cssRules)` |
| `5749` | 135 | `-` | `generateUID:function(){return Date.now().toString(36)+Math.random().toString(36).substring(2,12).pad` |
| `5880` | 367 | `FreestandingStyleNode` | `FreestandingStyleNode:class extends t{parseRuleGroup(e){this.selector="",e.style&&(this.parseStyleDe` |
| `6122` | 813 | `WNSiteAssistProvider` | `WNSiteAssistProvider:class{static lookup(e){return this._findSiteAssist(e)\|\|{key:null,info:{` |
| `6407` | 2,513 | `WNAdoptedStylesManager` | `WNAdoptedStylesManager:class{enabled=!0;root;constructor(e){this.root=e,this.injectManagedStyleSheet` |
| `6617` | 2,537 | `WNWebExtDelegate` | `WNWebExtDelegate:class{async fetchURL(e,a,o="text"){if("text"==o){const a=this._getCachedFetch(e);if` |
| `6649` | 480 | `WNRateLimiter` | `WNRateLimiter:class{maxTries;constructor(e){this.maxTries=e` |
| `6719` | 9,107 | `WNStyleManager` | `WNStyleManager:class extends i{sourceStyleElement;managedStyle;id;shadowElement;theme;containerDeleg` |
| `6777` | 1,704 | `WNCache` | `WNCache:class{name;persisted;persistenceMode;autoPersist;map;constructor(e,a=!1,o="combined",i=!1){t` |
| `6901` | 667 | `WNInitStyleManager` | `WNInitStyleManager:class extends t{theme;constructor(e,a){super(),this.anchor={position:"top",elemen` |
| `6994` | 203 | `-` | `awaitDocumentReady:function(){return new Promise(e=>{"complete"==document.readyState?e():document.ad` |
| `7053` | 2,786 | `-` | `getAbsoluteURL:function(e,a){return a.endsWith("/")?a=a.slice(0,-1):a.includes("/?")?a=a.replace("/?` |
| `7323` | 1,391 | `-` | `WNVariable:t` |
| `8070` | 1,879 | `-` | `showToast:function(e,a,o=3){if(!i)if(n)document.getElementById("noir-toast-title").innerHTML=e,docum` |
| `8204` | 964,452 | `-` | `` |
| `8454` | 210 | `LayerNode` | `LayerNode:class extends t{parseRuleGroup(e){this.layerName=e.name,this.parseSubNodes(e.cssRules)` |
| `8487` | 454 | `WNI18N` | `WNI18N:class{locale;messages;constructor(e){this.messages=e,this.locale=this.inferLocale(navigator.l` |
| `8562` | 2,401 | `WNBaseStyleManager` | `WNBaseStyleManager:class{anchor;managedElement;enabled=!0;_createManagedElement(e,...a){var o=this.a` |
| `8684` | 671 | `WNStyleAssistProvider` | `WNStyleAssistProvider:class{static lookup(e){return this._findStyleAssist(e)\|\|{key:null,info:{` |
| `8780` | 329 | `WNUserStyleManager` | `WNUserStyleManager:class extends t{userStyle;constructor(e){super(),this.anchor={position:"bottom",e` |
| `8816` | 47 | `-` | `CURRENT_PLATFORM:"macOS"` |
| `8911` | 930 | `-` | `MediaNode:i` |
| `8951` | 4,722 | `WNRootStyleManager` | `WNRootStyleManager:class extends t{theme;additionalStyling;invertedSelectors=[];containerDelegate;is` |
| `9043` | 215 | `TransientNode` | `TransientNode:class extends t{get updatedCSSText(){return this.updatedCSSRules.join("")` |
| `9105` | 12,052 | `WNHost` | `WNHost:class{ID=v();tabURL;frameURL;pageConfig;siteAssist;helperManager;rootContainer;keyboardShortc` |
| `9135` | 241 | `SupportsNode` | `SupportsNode:class extends t{parseRuleGroup(e){this.supportsCondition=e.conditionText,this.parseSubN` |
| `9200` | 22,175 | `-` | `WNColor:i` |
| `9372` | 576 | `WNImageAnalyzerV2` | `WNImageAnalyzerV2:class{shouldInvertImage(e,a){if(!e)return!1;if(a&&a.width<=2)return!1;const o=this` |
| `9495` | 5,112 | `-` | `WNImageManager:r` |

## 3. Mutation Sites by Category

### color_engine
- Module `238` [StyleNode] (1,556 bytes): `darken(, WNColor`
- Module `535` [WNStyleDeclaration] (5,676 bytes): `darken(, WNColor`
- Module `1970` [WNTheme] (1,200 bytes): `WNColor, bgColorPole, textColorPole`
- Module `2218` (6,871 bytes): `darken(, WNColor`
- Module `3984` (16,365 bytes): `darken(, WNColor`
- Module `6901` [WNInitStyleManager] (667 bytes): `darken(, WNColor`
- Module `7323` (1,391 bytes): `darken(, WNColor`
- Module `8070` (1,879 bytes): `rgb`
- Module `8204` (964,452 bytes): `rgb, hsl, oklab, contrast`
- Module `8951` [WNRootStyleManager] (4,722 bytes): `darken(, WNColor, rgb`
- Module `9200` (22,175 bytes): `darken(, WNColor, bgColorPole, textColorPole, rgb, hsl, oklab`

### declaration_rewriter
- Module `535` [WNStyleDeclaration] (5,676 bytes): `_parseDeclaration, _getModifiedColorString, _getModifiedDirtyString, background-image, background-clip, mix-blend-mode`
- Module `2218` (6,871 bytes): `background-image, mix-blend-mode`
- Module `5226` [WNImageStyleManager] (1,678 bytes): `background-image`
- Module `8204` (964,452 bytes): `background-image, mask-image, mix-blend-mode`
- Module `8951` [WNRootStyleManager] (4,722 bytes): `background-image`

### svg_rewriter
- Module `535` [WNStyleDeclaration] (5,676 bytes): `"fill"===, "stroke"===, "stop-color"===`
- Module `6122` [WNSiteAssistProvider] (813 bytes): `iIS`
- Module `8070` (1,879 bytes): `svg`
- Module `8204` (964,452 bytes): `svg, currentColor`
- Module `8562` [WNBaseStyleManager] (2,401 bytes): `svg`
- Module `8951` [WNRootStyleManager] (4,722 bytes): `svg`
- Module `9495` (5,112 bytes): `svg`

### input_textarea
- Module `535` [WNStyleDeclaration] (5,676 bytes): `placeholder`
- Module `8204` (964,452 bytes): `textarea, input, contenteditable, placeholder`
- Module `8951` [WNRootStyleManager] (4,722 bytes): `textarea, input, placeholder`

### native_dark_detection
- Module `56` [BaseNode] (865 bytes): `containsDarkModeStyling`
- Module `535` [WNStyleDeclaration] (5,676 bytes): `color-scheme`
- Module `2218` (6,871 bytes): `color-scheme`
- Module `6122` [WNSiteAssistProvider] (813 bytes): `bS`
- Module `6719` [WNStyleManager] (9,107 bytes): `containsDarkModeStyling, prefers-color-scheme, color-scheme`
- Module `8204` (964,452 bytes): `bS`
- Module `8911` (930 bytes): `containsDarkModeStyling, prefers-color-scheme, color-scheme`
- Module `8951` [WNRootStyleManager] (4,722 bytes): `color-scheme`
- Module `9105` [WNHost] (12,052 bytes): `containsDarkModeStyling, prefers-color-scheme, color-scheme, darkMode`
- Module `9200` (22,175 bytes): `bS`

### site_rules
- Module `1974` (153,798 bytes): domain_rules_json
- Module `6122` [WNSiteAssistProvider] (813 bytes): `iIP, iIS, pRBL, fAD`
- Module `8204` (964,452 bytes): `google.*`

## 4. Key Module Excerpts (Targets for Phase 2 Surgical Patches)

### Module `56` (865 bytes) — Classes: BaseNode
```js
56:(e,a,o)=>{const{parseStyleRule:t}=o(2026),{iterate:i}=o(7053);e.exports={BaseNode:class{theme;containerDelegate;nodes=[];constructor(e){if(this.theme=e.theme,this.containerDelegate=e.containerDelegate,e.ruleGroup)try{this.parseRuleGroup(e.ruleGroup)}catch(e){}else e.nodes&&Object.assign(this,e)}get isEmpty(){return this.nodes.length<=0}wrap(e,a){const o=new e({nodes:this.nodes,theme:this.theme,containerDelegate:this.containerDelegate,...a});this.nodes=[o]}parseRuleGroup(){}parseSubNodes(e){i(e,e=>{try{const a=t(e,this.theme,this.containerDelegate);a&&this.nodes.push(a)}catch(e){}})}get updatedCSSText(){return""}get updatedCSSRules(){return[]}get containsDarkModeStyling(){for(const e of this.nodes)if(e.containsDarkModeStyling)return!0;return!1}get containsBackgroundImages(){for(const e of this.nodes)if(e.containsBackgroundImages)return!0;return!1}}}},
```

### Module `238` (1,556 bytes) — Classes: StyleNode
```js
238:(e,a,o)=>{const{BaseNode:t}=o(56),{WNStyleDeclaration:i}=o(535),{WNColor:r}=o(9200),{iterate:n}=o(7053);e.exports={StyleNode:class extends t{parseRuleGroup(e){this.selector=e.selectorText,e.style&&(this.parseStyleDeclaration(e.style),e.cssRules&&this.parseSubNodes(e.cssRules))}parseStyleDeclaration(e){var a={selector:this.selector,origin:"stylesheet"};e.length>=380&&e.getPropertyValue("-apple-pay-button-style")&&"initial"==e.getPropertyValue("-apple-pay-button-style")&&(a.preventOverridingInitial=!0),this.declaration=new i(e,a,this.theme,this.containerDelegate),this.declaration.containsPageBackgroundStyling&&this.containerDelegate.handlePageBackgroundStyling?.()}get isEmpty(){return this.declaration.isEmpty&&this.nodes.length<=0}get containsBackgroundImages(){return this.declaration.containsBackgroundImages}get updatedCSSText(){return this.updatedCSSRules.join("")}get updatedCSSRules(){return this.declaration.containsTransparentBackground&&this.selector.includes("html")?[this.baseUpdatedCSSText,this.transparentHTMLFixCSSText]:[this.baseUpdatedCSSText]}get baseUpdatedCSSText(){let e="";return n(this.nodes,a=>{e+=a.updatedCSSText}),`${this.selector} { ${this.declaration.updatedPropertiesText}${e} }`}get transparentHTMLFixCSSText(){const e=this.declaration.properties;var a="";e["background-color"]&&e["background-color"].priority?a="!"+e["background-color"].priority:e.background&&e.background.priority&&(a="!"+e.background.priority);return`html { background: ${new r({r:255,g:255,b:255}).darken("bg",this.theme).string} ${a}; }`}}}},
```

### Module `535` (5,676 bytes) — Classes: WNStyleDeclaration
```js
535:(e,a,o)=>{const{WNColor:t}=o(9200),{WNVariable:i}=o(7323),{getAbsoluteURL:r,iterate:n}=o(7053);e.exports={WNStyleDeclaration:class{properties={};isEmpty=!0;theme;containerDelegate;context={};containsTransparentBackground=!1;containsBackgroundImages=!1;constructor(e,a,o,t){this.theme=o,this.containerDelegate=t,this.context=a,(e instanceof CSSStyleDeclaration||"CSSStyleDeclaration"===e.constructor.name)&&this._parseDeclaration(e)}_parseDeclaration(e){var a=0,o=0,i=0;if(n(e,r=>{const n=e.getPropertyValue(r).trim();var s;if(n){if(r.startsWith("--")){if(r.startsWith("--noir-"))return;const a=e.getPropertyPriority(r);return void this._addVariableProperties(r,n,a)}if("color-scheme"===r)s="only dark";else if(r.includes("color")&&"-webkit-print-color-adjust"!==r||"fill"===r||"stroke"===r||"stop-color"===r){if(("fill"===r||"stroke"===r)&&n.startsWith("url("))return;let e;e=r.includes("background")?"bg":r.includes("border")||r.includes("outline")||r.includes("text-decoration")?"border":"text",s=this._getModifiedColorString(n,e)}else if(r.includes("shadow"))s=this._getModifiedDirtyString(n,"bg");else if("background-image"===r||"list-style-image"===r)if(n.includes("gradient(")||n.includes("url("))s=this._getModifiedDirtyString(n,"bg");else{if(!t.unparsableColors.has(n.toLowerCase()))return;s=n}else if("mix-blend-mode"==r)s="normal";else if(r.includes("border")&&"inline"!=this.context.origin)s=n;else{if("background"!==r)return;s=this._getModifiedDirtyString(n,"bg")}}else r.includes("background")?a+=1:r.includes("border")?o+=1:r.includes("outline")&&(i+=1);if(!n||!s)return;const c=e.getPropertyPriority(r);this.properties[r]={originalValue:n,updatedValue:s,priority:c},this.isEmpty=!1}),a>=8){const a=e.cssText;if(a.includes("background:")&&a.includes("var(")){const o=/(background):((?:[^;!()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))*)(?:[;!]|$)/gis;this._parseComplexShorthandValue(a,o,"bg",e)}this.isEmpty&&".gradient"==this.context.selector&&"background-image: ; background-position-x: ; background-position-y: ; background-size: ; background-repeat: ; background-origin: ; background-clip: ; background-color: ; background-attachment: fixed;"==a&&(this.properties.background={originalValue:"var(--gradient-background)",updatedValue:"transparent",priority:""},this.isEmpty=!1)}if(o>=3){const a=e.cssText;if(a.includes("var(")){const o=/(border[a-z-]*) *:(.*?)(?:[;!]|$)/gis;this._parseComplexShorthandValue(a,o,"border",e)}}if(i>=3){0;const a=e.cssText;if(a.includes("var(")){co
... [truncated 3176 chars]
```

### Module `1970` (1,200 bytes) — Classes: WNTheme
```js
1970:(e,a,o)=>{const{WNColor:t}=o(9200),{DEFAULT_CONFIG:i}=o(3851);e.exports={WNTheme:class{id;bgColorPole;textColorPole;imageStyle;invertIcons;options;constructor(e,a){this.id=e.id,this.bgColorPole=new t(`#${e.backgroundColor}`),this.textColorPole=new t(`#${e.textColor}`),this.imageStyle=e.imageStyle,this.invertIcons=e.invertIcons,this.options={stripBackgroundImages:a?.stripBackgroundImages||!1,disableDynamicColors:a?.disableDynamicColors||!1,disableImageInvert:a?.disableImageInvert||!1},this._primitive={id:e.id,backgroundColor:e.backgroundColor,textColor:e.textColor,imageStyle:e.imageStyle,invertIcons:e.invertIcons}}static isEqualTheme(e,a){function o(e,a){if(Object.keys(e).length!==Object.keys(a).length)return!1;for(const[t,i]of Object.entries(a)){if("object"==typeof i)return o(e[t],a[t]);if(!Object.prototype.hasOwnProperty.call(e,t)||i!=e[t])return!1}return!0}return o(e._primitive,a._primitive)&&o(e.options,a.options)}static isValidPrimitive(e){if(!e)return!1;const a=i.settings.themes[0];return delete a.name,function e(a,o){for(const[t,i]of Object.entries(o)){if(!Object.prototype.hasOwnProperty.call(a,t))return!1;if("object"==typeof i&&!e(a[t],o[t]))return!1}return!0}(e,a)}}}},
```

### Module `2218` (6,871 bytes) — Classes: none
```js
2218:(e,a,o)=>{const{WNBaseStyleManager:t}=o(8562),{WNColor:i}=o(9200),{WNStyleDeclaration:r}=o(535),{WNThrottler:n}=o(5041),{isIFrame:s}=o(2948),{iterate:c,relay:l}=o(7053);class g extends t{root;theme;ignoredInlineStyleSelector;strippedInlineStyleSelector;containerDelegate;styleAttributeCache=new WeakMap;mutationObserver;isConstrained;status={loaded:!0,inlineStyleCount:0};constructor(e,a,o,t,i,r,n){super(),this.root=e,this.anchor={position:"top",element:a},this.theme=o,this.containerDelegate=n,this.isConstrained=r||s,t=t&&t.length>0?t.concat(g.DefaultIgnoredSelectors):g.DefaultIgnoredSelectors,this.ignoredInlineStyleSelector=t.join(","),i&&i.length>0&&(this.strippedInlineStyleSelector=i.join(",")),this._createManagedElement("inline"),this._loadManagedStyle(),this._styleAllInlineStyledElements(e),this._startObserving()}_loadManagedStyle(){var e="";for(const a of g.ManageableInlineProperties)e+=`[data-noir-inline-${a}] { ${a}: var(--noir-inline-${a}) !important; } `;this.managedElement.textContent=e}static inlineStyleAttributes=["style","bgcolor","stroke","color","fill","stop-color"];static inlineStyleSelector=g.inlineStyleAttributes.map(e=>`[${e}]`).join(",");_getInlineStyledElements(e){var a=[];return e instanceof Element&&e.matches(g.inlineStyleSelector)&&a.push(e),(e instanceof Element||e.head||e instanceof DocumentFragment)&&a.push(...e.querySelectorAll(g.inlineStyleSelector)),a}_styleAllInlineStyledElements(e){const a=this._getInlineStyledElements(e);for(const e of a)this._styleInlineStyledElement(e)}_styleInlineStyledElement(e){if(e.classList.contains("noir-toast"))return;if(this.ignoredInlineStyleSelector&&e.matches(this.ignoredInlineStyleSelector))return;if(this._getInlineStyleHash(e)!==this.styleAttributeCache.get(e)){if(e.style){var a={origin:"inline",element:e};if(e.style.length>=380&&e.style.getPropertyValue("-apple-pay-button-style")&&"initial"==e.style.getPropertyValue("-apple-pay-button-style")&&(a.preventOverridingInitial=!0),this.strippedInlineStyleSelector&&e.matches(this.strippedInlineStyleSelector))this._stripInlineStyle(e);else{const o=new r(e.style,a,this.theme,this.containerDelegate);this._injectStyleDeclaration(e,o)}}if(e.hasAttribute("bgcolor")){let a=e.getAttribute("bgcolor");(a.match(/^[0-9a-f]{3}$/i)||a.match(/^[0-9a-f]{6}$/i))&&(a=`#${a}`,e.setAttribute("bgcolor",a)),this._updateAttributeIntoStyle(e,"bgcolor","background-color","bg")}if(e.hasAttribute("color")&&"mask-icon"!==e.rel&&this._updateAttributeIntoStyle(e,"color","col
... [truncated 4371 chars]
```

### Module `3984` (16,365 bytes) — Classes: none
```js
3984:(e,a,o)=>{const{WNStyleManager:t}=o(6719),{WNRootStyleManager:i}=o(8951),{WNInlineStyleManager:r}=o(2218),{WNImageStyleManager:n}=o(5226),{WNInitStyleManager:s}=o(6901),{WNUserStyleManager:c}=o(8780),{WNAdoptedStylesManager:l,WNAdoptedStyleSheetsStore:g}=o(6407),{WNColor:m}=o(9200),{WNRateLimiter:d}=o(6649),{showToast:b}=o(8070),{iterate:p}=o(7053),{isIFrame:u}=o(2948),{awaitHead:h}=o(3230);class v{root;theme;siteAssist;styleManagers=new Map;initStyleManager;rootStyleManager;inlineStyleManager;imageStyleManager;userStyleManager;delegate;subContainers=new Map;id;enabled=!1;containerStatus={loaded:!0};constructor(e,a,o,t,i,r=1){this.id=Math.floor(1e4*Math.random())+1,this.root=e,this.theme=a,this.siteAssist=o,this.parentContainer=i,this.depth=r,this._makeDelegate(t),this.id,this.depth}_makeDelegate(e){this.delegate={host:e,liftPending:()=>{0!=this.pendingStyleManagersCount&&(this.pendingStyleManagersCount-=1,this.enforceInitStyle())},handleBackgroundImageURL:(e,a)=>this.imageStyleManager.handleBackgroundImageURL(e,a),handlePageBackgroundStyling:()=>{this.siteAssist.forceFallbackThemeColor||"complete"!=document.readyState&&(this.shouldInsertFallbackThemeColor=!1,this.removeFallbackThemeColor())},containerID:this.id}}createManagersIfNotExist(){void 0===this.rootStyleManager&&(this.rootStyleManager=new i(this.parentElement,this.theme,this.delegate,1==this.depth)),void 0===this.imageStyleManager&&(this.imageStyleManager=new n(this.parentElement,this.theme,this.siteAssist.ignoredImageProcessingSelectors)),void 0===this.inlineStyleManager&&(this.inlineStyleManager=new r(this.root,this.parentElement,this.theme,this.siteAssist.ignoredInlineStyleSelectors,this.siteAssist.strippedInlineStyleSelectors,this.depth>1,this.delegate)),void 0===this.adoptedStylesManager&&this.root.adoptedStyleSheets&&(this.isRoot&&(g.shared.theme=this.theme,g.shared.containerDelegate=this.delegate),this.adoptedStylesManager=new l(this.root));this.styleManagers.size;const e=this.getManageableStyles(this.root);p(e,e=>this.createStyleManagerIfNeeded(e)),this.styleManagers.size,this.id}getManageableStyles(e){let a=e.querySelectorAll('style, link[rel*="stylesheet" i]:not([disabled])');var o=[];return p(a,e=>{t.shouldManageStyle(e)&&o.push(e)}),o}createStyleManagerIfNeeded(e){if(!this.enabled)return;if(this.styleManagers.has(e))return;this.pendingStyleManagersCount+=1,this.enforceInitStyle();const a=new t(e,this.theme,this.delegate,!0);this.styleManagers.set(e,a)}createSubContainers(){if(this
... [truncated 13865 chars]
```

### Module `5226` (1,678 bytes) — Classes: WNImageStyleManager
```js
5226:(e,a,o)=>{const{WNBaseStyleManager:t}=o(8562),{WNImageManager:i}=o(9495),{isIFrame:r}=o(2948);e.exports={WNImageStyleManager:class extends t{theme;ignoredSelectors;currentReferenceNumber=1;referenceNumberCache=new Map;constructor(e,a,o){super(),this.anchor={position:"top",element:e},this.theme=a,this.ignoredSelectors=o,this.shouldBeDisabled&&(this.enabled=!1)}get alwaysDisabled(){return this.ignoredSelectors?.includes("*")||r}get shouldBeDisabled(){return this.alwaysDisabled||this.theme?.options?.disableImageInvert}enable(){this.shouldBeDisabled||super.enable()}reload(){this.shouldBeDisabled?this.disable():this.enable()}handleBackgroundImageURL(e,a){if(this._shouldIgnoreImage(e,a))return;if(this.referenceNumberCache.has(e)){return`--noir-background-image-${this.referenceNumberCache.get(e)}`}const o=this.currentReferenceNumber;return this.referenceNumberCache.set(e,o),this.currentReferenceNumber+=1,i.shared.addToQueue(e,e=>{e&&this._setInlineImageVariable(e,o)}),`--noir-background-image-${o}`}_setInlineImageVariable(e,a){if(!this.managedElement){if(this._createManagedElement("images"),!this.managedElement.sheet)return;this.managedElement.sheet.insertRule(":root { }"),this.shouldBeDisabled&&this.disable()}const o=`--noir-background-image-${a}`,t=`url(${e})`;this.managedElement.sheet.cssRules[0].style.setProperty(o,t),this.mappedImagesCount+=1}_shouldIgnoreImage(e,a){if(this.alwaysDisabled)return!0;if(this.ignoredSelectors.length>0)if(a.selector){const e=a.selector.split(/,\s*/g);for(const a of this.ignoredSelectors)if(e.some(e=>e===a))return!0}else if(a.element){const e=this.ignoredSelectors.join(",");if(a.element.matches(e))return!0}return!1}}}},
```

### Module `6122` (813 bytes) — Classes: WNSiteAssistProvider
```js
6122:(e,a,o)=>{const{getPossibleAssistKeys:t}=o(7053),i=o(1974);e.exports={WNSiteAssistProvider:class{static lookup(e){return this._findSiteAssist(e)||{key:null,info:{}}}static _findSiteAssist(e){for(const a of t(e))if(a&&i[a]){const e=i[a];return{key:a,info:this._parseRawSiteAssist(e)}}}static _parseRawSiteAssist(e){const a={b:"builtInDarkModeType",bS:"builtInDarkModeSelector",iIS:"ignoredInlineStyleSelectors",sI:"strippedInlineStyleSelectors",iIP:"ignoredImageProcessingSelectors",pRBL:"preventRunBeforeLoad",pSC:"preventSubContainers",eCW:"enableContinuousWatching",fAD:"forceAlwaysDisabled",n:"notice",fFT:"forceFallbackThemeColor",iSR:"ignoredShadowRootSelectors"},o={s:"static",n:"never",d:"dynamic"};return Object.keys(e).reduce((t,i)=>(t[a[i]||i]=function(e,a){return"b"==a?o[e]:e}(e[i],i),t),{})}}}},
```

### Module `6719` (9,107 bytes) — Classes: WNStyleManager
```js
6719:(e,a,o)=>{const{WNExtension:t}=o(4810),{WNBaseStyleManager:i}=o(8562),{WNStyle:r}=o(3019),{ImportNode:n}=o(4254),{WNRateLimiter:s}=o(6649),{getAbsoluteURL:c,canAccessCSSRules:l,relay:g}=o(7053);e.exports={WNStyleManager:class extends i{sourceStyleElement;managedStyle;id;shadowElement;theme;containerDelegate;isInjected;status={updatedRuleCount:0};constructor(e,a,o,t){super(),this.id=Math.floor(1e4*Math.random())+1,this.theme=a,this.isInjected=t,this.containerDelegate=o,this._updateDelegate(),this.sourceStyleElement=e,this.anchor={position:"below",element:e},this._createManagedElement("dynamic"),this._resolveStyle(),this._startUpdateListener()}_updateDelegate(){const e={getBaseURL:()=>this.sourceStyleElement instanceof HTMLLinkElement||"HTMLLinkElement"===this.sourceStyleElement.constructor.name?this.sourceStyleElement.href:window.location.href};this.containerDelegate=Object.assign({},this.containerDelegate,e)}_resolveStyle(){if(this.sourceStyleElement.sheet instanceof CSSStyleSheet&&l(this.sourceStyleElement.sheet)){const e=this._checkCSSImportAvailability(this.sourceStyleElement.sheet.cssRules);if(!e.allImportsLoaded)return this._awaitStyleLoad(),void(this.status.resolveMethod="waitForImports");let a;e.allImportsAvailable?a=!0:this.sourceStyleElement.textContent?(a=!1,this._fetchRemoteStyle(null,this.sourceStyleElement.textContent),this.status.resolveMethod="fetchImports-textContent",this._validateTextContentLength()):this.sourceStyleElement.href?(a=!1,this._fetchRemoteStyle(this.sourceStyleElement.href),this.status.resolveMethod="fetchURL-href"):a=!0,a&&(this._createWNStyle(this.sourceStyleElement.sheet),this.status.resolveMethod="sheetRules",this._loadManagedStyle(),this.shouldCancelFetchResolve=!0)}else if(this.sourceStyleElement.textContent)this._fetchRemoteStyle(null,this.sourceStyleElement.textContent),this.status.resolveMethod="textContent",this._validateTextContentLength();else if(this.sourceStyleElement.href)this._fetchRemoteStyle(this.sourceStyleElement.href),this.status.resolveMethod="fetchURL";else{if(this.sourceStyleElement instanceof HTMLStyleElement||this.sourceStyleElement instanceof SVGStyleElement)return this._awaitStyleLoad(),void(this.status.resolveMethod="waitForStyle");this.liftPendingIfNeeded()}this.sourceStyleElement.removeEventListener("load",this._onLoadStyle)}_onLoadStyle=()=>{this._resolveStyle()};_awaitStyleLoad(){this.sourceStyleElement.addEventListener("load",this._onLoadStyle,{passive:!0}),setTimeout(()=>{this.liftPendi
... [truncated 6607 chars]
```

### Module `6901` (667 bytes) — Classes: WNInitStyleManager
```js
6901:(e,a,o)=>{const{WNBaseStyleManager:t}=o(8562),{WNColor:i}=o(9200);e.exports={WNInitStyleManager:class extends t{theme;constructor(e,a){super(),this.anchor={position:"top",element:e},this.theme=a,this._createManagedElement("init"),this._loadManagedStyle()}_loadManagedStyle(){const e=`\n\t\t\thtml, body, body :not(iframe) {\n\t\t\t\tbackground-color: ${new i({r:255,g:255,b:255}).darken("bg",this.theme).string} !important;\n\t\t\t\tborder-color: ${new i({r:0,g:0,b:0,a:.2}).darken("border",this.theme).string} !important;\n\t\t\t\tcolor: ${new i({r:0,g:0,b:0}).darken("text",this.theme).string} !important;\n\t\t\t}\n\t\t`;this.managedElement.textContent=e}}}},
```

### Module `7323` (1,391 bytes) — Classes: none
```js
7323:(e,a,o)=>{class t{variable;rootFallbackValue;theme;constructor(e,a){this.variable=e,this.rootFallbackValue=a}get name(){return this.variable.match(/var\(\s*--(.*?)\s*[ ,)]/i)[1]}get fallbackValue(){const e=this.variable.match(/var\(\s*--.*?,\s*(.*)\s*\)/i);return e?e[1]:null}get string(){return this.fallbackValue?`var(--${this.name}, ${this.fallbackValue})`:`var(--${this.name})`}converted(e="bg",a){const{WNColor:i}=o(9200),r=`--noir-${e}-${this.name}`;let n=this.string;if(t.isVariable(this.fallbackValue)){n=new t(this.fallbackValue,this.rootFallbackValue||this.string).converted(e,a)}else if(i.isColor(this.fallbackValue)&&!i.unparsableColors.has(this.fallbackValue.toLowerCase())){const o=new i(this.fallbackValue).darken(e,a);o&&(n=o.string)}else if(this.fallbackValue&&t.findVariablesInString(this.fallbackValue).length>0){n=this.fallbackValue;const o=t.findVariablesInString(this.fallbackValue);for(const i of o){const o=new t(i).converted(e,a);o&&(n=n.replace(i,o))}}else this.rootFallbackValue&&(n=this.rootFallbackValue);return`var(${r}, ${n})`}static varRegExp=new RegExp("var\\(\\s*--[^,)]+(?:,(?:[^()]|\\((?:[^()]|\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\))*\\))*)?\\)","gi");static findVariablesInString(e){return[...e.matchAll(t.varRegExp)].map(e=>e[0])}static isVariable(e){return new RegExp("^(?:"+t.varRegExp.source+")$","i").test(e)}}e.exports={WNVariable:t}},
```

### Module `8070` (1,879 bytes) — Classes: none
```js
8070:(e,a,o)=>{const{WNExtension:t}=o(4810),{isIFrame:i}=o(2948);var r,n=!1;function s(){n&&(document.getElementById("noir-toast").style.top="-50px",setTimeout(()=>(document.getElementById("noir-toast").remove(),void(n=!1)),500))}e.exports={showToast:function(e,a,o=3){if(!i)if(n)document.getElementById("noir-toast-title").innerHTML=e,document.getElementById("noir-toast-subtitle").innerHTML=a,clearTimeout(r),r=setTimeout(()=>s(),1e3*o);else{const i=function(e,a){const o=t.shared.delegate.getExtensionFileURL("dist/images/toolbar-icon.svg");var i=document.createElement("div");return i.innerHTML=`<div id="noir-toast" class="noir-toast" style="all: initial; display: block; position: fixed; left: calc(50%); top: -50px; z-index: 2147483647; transition: top 0.2s ease-out;">\n\t\t<div style="all: initial; display: block; position: relative; left: -50%; text-align: center; background: rgb(175, 82, 222); padding: 6px 24px 6px 44px; border-radius: 100px;" class="noir-toast">\n\t\t\t<img alt="Noir Icon" src="${o}" style="all: initial; width: 24px; height: 24px; float: left; position: absolute; left: 10px; top: 8px; filter: invert(1) !important;" class="noir-toast" draggable="false" />\n\t\t\t<span style="all: initial; font-family: system-ui; color: #FFF; font-weight: 600; font-size: 13px; line-height: 1.1; text-align: center; display: block;" id="noir-toast-title" class="noir-toast">${e}</span>\n\t\t\t<span style="all: initial; font-family: system-ui; color: #FFF; font-weight: 400; font-size: 13px; line-height: 1.1; opacity: 0.7; text-align: center; display: block;" id="noir-toast-subtitle" class="noir-toast">${a}</span>\n\t\t</div>\n\t</div>`,i}(e,a);document.body&&(document.body.insertBefore(i.firstChild,document.body.lastElementChild),n=!0,setTimeout(()=>document.getElementById("noir-toast").style.top="20px",10),r=setTimeout(()=>s(),1e3*o))}},hideToast:s}},
```

### Module `8562` (2,401 bytes) — Classes: WNBaseStyleManager
```js
8562:e=>{e.exports={WNBaseStyleManager:class{anchor;managedElement;enabled=!0;_createManagedElement(e,...a){var o=this.anchor.element instanceof SVGStyleElement?document.createElementNS("http://www.w3.org/2000/svg","style"):document.createElement("style");o.classList.add("noir",`noir-${e}`,...a.map(e=>`noir-${e}`)),o.media="screen",this.managedElement=o,this._injectManagedElement()}_loadManagedStyle(){}_clearManagedStyle(){this.managedElement.textContent=""}enable(){this.enabled||(this.handleMovedOrRemovedManagedElement(),this.managedElement&&(this.managedElement.disabled=!1),this.enabled=!0)}disable(){this.managedElement&&(this.managedElement.disabled=!0),this.enabled=!1}destroy(){this.disable(),this.managedElement&&this.managedElement.remove()}reload(){this._clearManagedStyle(),this._loadManagedStyle(),this.enabled||this.disable()}_injectManagedElement(){switch(this.anchor.position){case"below":this.anchor.element.parentNode.insertBefore(this.managedElement,this.anchor.element.nextSibling);break;case"top":this.anchor.element.insertBefore(this.managedElement,this.anchor.element.firstChild);break;case"bottom":this.anchor.element.append(this.managedElement);break;default:return}}handleMovedOrRemovedManagedElement(){if(this.managedElement)if(this.anchor.element.parentNode){switch(this.anchor.position){case"below":this.managedElement.previousSibling!=this.anchor.element&&this._injectManagedElement();break;case"top":{const e=this.managedElement.parentElement||this.managedElement.getRootNode();e==this.managedElement&&this.destroy(),e&&e!=this.anchor.element&&(this._injectManagedElement(),this.enable());break}case"bottom":{const a=this.managedElement.parentElement||this.managedElement.getRootNode();a&&a!=this.anchor.element&&this._injectManagedElement();for(var e=this.managedElement.nextSibling;e;)e.nodeType!=Node.ELEMENT_NODE||e.classList.contains("noir")||this._injectManagedElement(),e=e.nextSibling;break}default:return}this.enforceDisabledState(),this._reloadManagedStyleIfNeeded()}else this.destroy()}enforceDisabledState(){this.enabled||this.managedElement.disabled||(this.managedElement.disabled=!0)}_reloadManagedStyleIfNeeded(){!this.managedElement||this.managedElement.textContent&&""!=this.managedElement.textContent||!this.managedElement.sheet||0!=this.managedElement.sheet.cssRules.length||this._loadManagedStyle()}setParentElement(e){this.anchor.element=e}}}},
```

### Module `8911` (930 bytes) — Classes: none
```js
8911:(e,a,o)=>{const{BlockNode:t}=o(3040);class i extends t{parseRuleGroup(e){this.mediaQuery=e.conditionText,i.ShouldParseGroupWithMedia(e.media)&&this.parseSubNodes(e.cssRules)}get formattedGroupRule(){return"@media "+this.mediaQuery}get containsDarkModeStyling(){if(this.mediaQuery&&this.mediaQuery.includes("prefers-color-scheme: dark")&&this.nodes.length>0){if(this.nodes[0].selector?.includes("data-lt-adjust"))return!1;let _s=0,_r=!1;for(const _n of this.nodes){const _sel=(_n.selector||"").toLowerCase();if(/(^|[\s,])(:root|html|body|\[data-theme|\[data-color-mode)/.test(_sel))_r=!0;if(_n.properties)_s+=Object.keys(_n.properties).length;else _s+=1}if(_r||_s>=5)return!0}return super.containsDarkModeStyling}static ShouldParseGroupWithMedia(e){const a=Array.from(e),o=a.some(e=>e.startsWith("screen")||e.startsWith("all")),t=a.some(e=>e.startsWith("print")||e.startsWith("speech"));return o||!t}}e.exports={MediaNode:i}},
```

### Module `8951` (4,722 bytes) — Classes: WNRootStyleManager
```js
8951:(e,a,o)=>{const{WNBaseStyleManager:t}=o(8562),{WNExtension:i}=o(4810),{WNColor:r}=o(9200),{WNSingleCache:n}=o(3789),{isIFrame:s}=o(2948);e.exports={WNRootStyleManager:class extends t{theme;additionalStyling;invertedSelectors=[];containerDelegate;isRoot;constructor(e,a,o,t){super(),this.anchor={position:"top",element:e},this.theme=a,this.containerDelegate=o,this.isRoot=t,this._createManagedElement("root"),this._loadManagedStyle(),this.fetchStyleAssist()}_loadManagedStyle(){var e="";this.invertedSelectors&&this.invertedSelectors.length>0&&(e=this.invertedSelectors.map(e=>`${e} { filter: invert(100%) hue-rotate(180deg); }`).join(""));var a="";this.theme?.options?.stripBackgroundImages&&(a="* { background-image: none !important; }");const o=new r({r:255,g:255,b:255}).darken("bg",this.theme).string,t=new r({r:100,g:100,b:100}).darken("border",this.theme).string,i=new r({r:0,g:0,b:0}).darken("text",this.theme).string,n=`\n\t\t\t:root {\n\t\t\t\tcolor-scheme: dark;\n\t\t\t\t--noir-base-background: ${o};\n\t\t\t\t--noir-base-bg: ${o};\n\t\t\t\t--noir-base-text: ${i};\n\t\t\t\t--noir-base-border: ${t};\n\t\t\t\t--noir-base-selection-background: #004daa;\n\t\t\t\t--noir-base-selection-text: #e8e6e3;\n\t\t\t}\n\t\t\t${s?"":"html,"} input, textarea, select, button { background-color: ${o}; }\n\t\t\thtml, body, input, textarea, select, button {\n\t\t\t\tborder-color: ${new r({r:75,g:75,b:75},this.theme).darken("border").string};\n\t\t\t\tcolor: ${i};\n\t\t\t}\n\t\t\tsvg text { fill: rgb(232, 230, 227); }\n\t\t\ta { color: ${new r({r:0,g:64,b:255}).darken("text",this.theme).string}; }\n\t\t\ttable { border-color: ${new r({r:128,g:128,b:128}).darken("border",this.theme).string}; }\n\t\t\t::placeholder { color: ${new r({r:169,g:169,b:169}).darken("text",this.theme).string}; }\n\t\t\t::selection { background-color: var(--noir-base-selection-background); color: var(--noir-base-selection-text); }\ninput:-webkit-autofill, textarea:-webkit-autofill, select:-webkit-autofill {\n  -webkit-text-fill-color: var(--noir-base-text) !important;\n  -webkit-box-shadow: 0 0 0 1000px color-mix(in srgb, var(--noir-base-bg) 94%, var(--noir-base-text)) inset !important;\n  box-shadow: 0 0 0 1000px color-mix(in srgb, var(--noir-base-bg) 94%, var(--noir-base-text)) inset !important;\n  caret-color: var(--noir-base-text) !important;\n}\n::-webkit-calendar-picker-indicator { filter: invert(0.85); }\noption, optgroup { background-color: var(--noir-base-bg); color: var(--noir-base-text); }\ndi
... [truncated 2222 chars]
```

### Module `9105` (12,052 bytes) — Classes: WNHost
```js
9105:(e,a,o)=>{const{WNExtension:t}=o(4810),{WNConfigManager:i}=o(2682),{WNPageConfig:r}=o(3150),{WNContainer:n}=o(3984),{WNHelperManager:s}=o(4552),{WNImageManager:c}=o(9495),{WNRateLimiter:l}=o(6649),{WNCache:g}=o(6777),{WNKeyboardShortcutsManager:m}=o(3968),{getCurrentMinuteStamp:d,getNextDateAtMinuteTimeStamp:b,getCurrentPlatform:p}=o(7053),{isIFrame:u}=o(2948),{parseURL:h}=o(3224),{generateUID:v}=o(5749),{awaitHead:f,awaitBody:_}=o(3230),{awaitDocumentReady:y}=o(6994),{getDynamicFontSize:k}=o(4637);e.exports={WNHost:class{ID=v();tabURL;frameURL;pageConfig;siteAssist;helperManager;rootContainer;keyboardShortcutsManager;enabled=!1;destroyed=!1;status={enabledReason:void 0,disabledReason:void 0,pageContainsDarkMode:!1,wnStyleContainsDarkModeStyling:!1,pageContainsBackgroundImages:!1,multipleExtensionEnvironmentsRunningSimultanously:!1};colorCache=new g("colors");constructor(e,a,o){this.tabURL=e,this.frameURL=a,this.siteAssist=o,this.registerObservers(),this.pingNoirWebsiteIfNeeded(),this.broadcastEvent("noir-initialized"),this.pageConfig=new r(this.tabURL,this.handlePageConfigChange.bind(this)),u||(this.keyboardShortcutsManager=new m(this.pageConfig)),this.disablePopupIfNeeded()}async disablePopupIfNeeded(){if(u)return;if("iPad"!=p(!1))return;const e=navigator.userAgent;if(!e.includes("Version/"))return;const a=parseFloat(e.split("Version/")[1].split(" ")[0]),o=window.visualViewport.scale*document.documentElement.clientHeight,i=window.outerHeight-o;await _();const r=k();let n;if(n=r<=21?100:r<=28?120:140,26.4==a&&i>0&&i<=n){if((await t.shared.delegate.getNumberOfTabsInWindow()||2)<=1)return;t.shared.delegate.setPopupDisabled(!0)}else t.shared.delegate.setPopupDisabled(!1)}handlePageConfigChange(e,a){a&&this.reload(),e&&this.updateState()}async updateState(){if(this.siteAssist.preventRunBeforeLoad&&"complete"!=document.readyState){await y()}this.shouldBeEnabled()?this.enable():this.disable(),this.keyboardShortcutsManager&&(this.keyboardShortcutsManager.setState(this.pageConfig.config.keyboardShortcutsEnabled),this.keyboardShortcutsManager.pageContainsExistingDarkMode=this.status.pageContainsDarkMode),this.sendStatusToPopupIfNeeded()}shouldBeEnabled(){if(this.destroyed)return!1;if(delete this.status.disabledReason,delete this.status.enabledReason,delete this.status.pageContainsDarkMode,this.siteAssist.forceAlwaysDisabled)return this.status.disabledReason="forceAlwaysDisabled",this.setPreferredIconType("stop"),!1;let e=!1;if(this.pageConfig.config.disabledU
... [truncated 9552 chars]
```

### Module `9200` (22,175 bytes) — Classes: none
```js
9200:(e,a,o)=>{const{WNVariable:t}=o(7323);class i{rgb;isNaked=!1;colorSpace;constructor(e){"object"==typeof e&&null!==e?"r"in e&&"g"in e&&"b"in e?this.rgb=e:"h"in e&&"s"in e&&"l"in e?this.rgb=this._hslToRGB(e):"raw"in e&&(this.rgb=e):"string"==typeof e&&(this.rgb=this._parseColor(e))}get hsl(){if(this.rgb)return this._rgbToHSL(this.rgb)}get string(){if(this.rgb)return this.rgb.raw?this.rgbString:this.colorSpace?this.colorFunctionString:this.isNaked?this.nakedRGBString:1===this.rgb.a?this.hexString:this.rgbString}get rgbString(){if(this.rgb){const{a:e}=this.rgb;return null!=e&&e<1||e&&e.startsWith&&e.toLowerCase().startsWith("var(")?`rgba(${this.nakedRGBString})`:`rgb(${this.nakedRGBString})`}}get hexString(){if(this.rgb){const{r:e,g:a,b:o,a:t}=this.rgb;return`#${(null!=t&&t<1?[e,a,o,Math.round(255*t)]:[e,a,o]).map(e=>`${e<16?"0":""}${e.toString(16)}`).join("")}`}}get nakedRGBString(){if(this.rgb){const{r:e,g:a,b:o,a:t,raw:i}=this.rgb,r=i||`${this._toFixed(e)}, ${this._toFixed(a)}, ${this._toFixed(o)}`;return null!=t&&t<1?`${r}, ${this._toFixed(t,2)}`:t&&t.startsWith&&t.toLowerCase().startsWith("var(")?`${r}, ${t}`:r}}get colorFunctionString(){if(!this.colorSpace||!this.rgb)return;const{r:e,g:a,b:o,a:t}=this.rgb;return null!=t&&t<1?`color(${this.colorSpace} ${this._toRelative(e,255)} ${this._toRelative(a,255)} ${this._toRelative(o,255)} / ${this._toFixed(t,2)})`:`color(${this.colorSpace} ${this._toRelative(e,255)} ${this._toRelative(a,255)} ${this._toRelative(o,255)})`}_parseColor(e){const a=e.trim();return a.match(i.rgbaRegExp)?this._parseRGBA(a):a.match(i.hslaRexExp)?this._parseHSLA(a):a.match(i.hexRegExp)?this._parseHex(a):i.knownColors.has(a.toLowerCase())?this._parseHardcodedColor(i.knownColors.get(a.toLowerCase())):a.match(i.oklchRexExp)?this._parseOKLCH(a):a.match(i.lchRexExp)?this._parseLCH(a):a.match(i.oklabRexExp)?this._parseOKLAB(a):a.match(i.labRexExp)?this._parseLAB(a):a.match(i.nakedRGBHSLRegExp)?(this.isNaked=!0,this._parseNakedColor(a)):a.match(i.colorFunctionRegExp)?this._parseColorFunction(a):i.systemColors.has(a)?this._parseHardcodedColor(i.systemColors.get(a)):"transparent"===e?{r:0,g:0,b:0,a:0}:void 0}_parseRGBA(e){const[a,o,t,i=1,r]=this._getArgumentsFromString(e,[255,255,255,1],{"%":100});return{r:a,g:o,b:t,a:i,raw:r}}_parseColorFunction(e){const[a,o,t,i=1,r,n]=this._getArgumentsFromString(e,[255,255,255,1],{"%":100,"":1},!0);return this.colorSpace=n,{r:a,g:o,b:t,a:i,raw:r}}_parseHSLA(e){const a={"%":100,deg:360,rad:2*Math.PI,turn:1}
... [truncated 19675 chars]
```

### Module `9495` (5,112 bytes) — Classes: none
```js
9495:(e,a,o)=>{const{WNExtension:t}=o(4810),{WNImageAnalyzerV2:i}=o(9372);class r{static MAX_ANALYZE_PIXELS_COUNT=1024;static MAX_IMAGE_MEMORY_SIZE=4194304;canvasElement;canvasContext;analyzer;onDidProcessImage;constructor(){this.analyzer=new i}_makeCanvasIfNeeded(){if(this.canvasElement)return;const e=r.MAX_ANALYZE_PIXELS_COUNT,a=r.MAX_ANALYZE_PIXELS_COUNT,o=document.createElement("canvas");if(o.width=e,o.height=a,this.canvasElement=o,o&&o.getContext){const e=o.getContext("2d",{willReadFrequently:!0});e&&(e.imageSmoothingEnabled=!1,this.canvasContext=e)}}queue=[];requestAnimationFrameID=null;addToQueue(e,a){this.queue.push(()=>{this.processBackgroundImage(e,a)}),this._scheduleQueue()}_scheduleQueue(){if(null!==this.requestAnimationFrameID)return;const e=this;this.requestAnimationFrameID=window.requestAnimationFrame(()=>{const a=performance.now();for(;this.queue.length;){if(e.queue.shift()(),performance.now()-a>=1e3/60){e.requestAnimationFrameID=null,e._scheduleQueue();break}}e.requestAnimationFrameID=null})}memoryCache=new Map;cacheInMemory(e,a){this.memoryCache.set(e,a),this.onDidProcessImage?.()}async processBackgroundImage(e,a){const o=this._getCachedShouldInvert(e);if(void 0===o||!1!==o){if(this.memoryCache.has(e)){const o=this.memoryCache.get(e);o.shouldInvert&&o.invertedImage&&a(this.memoryCache.get(o.invertedImage))}try{const o=await this._getImageDataURL(e);if(!o)return this.cacheInMemory(e,{error:"Did not get data URL",origin:"analysis"}),void this._cacheShouldInvert(e,!1);const t=await this._makeImage(o);if(!t)return this.cacheInMemory(e,{error:"Could not create image",origin:"analysis"}),void this._cacheShouldInvert(e,!1);const i=this._shouldInvertImage(t,e);let r;if(i){const{naturalWidth:e,naturalHeight:a}=t;r=this._getInvertedImageDataURL(o,e,a)}this._cacheShouldInvert(e,i),this.cacheInMemory(e,{shouldInvert:i,invertedImage:r,origin:"analysis"}),a(r)}catch(e){}}else this.cacheInMemory(e,{shouldInvert:!1,invertedImage:null,origin:"cache"})}async _makeImage(e){return new Promise(a=>{const o=new Image;o.onload=()=>{a(o)},o.onerror=()=>{a(null)},o.src=e})}_shouldInvertImage(e,a){const o=this._getImageData(e),{naturalWidth:t,naturalHeight:i}=e,r={width:t,height:i};return this.analyzer.shouldInvertImage(o,r)}_getImageData(e){if(this._makeCanvasIfNeeded(),!this.canvasContext)return;const{naturalWidth:a,naturalHeight:o}=e;if(0===o||0===a)return;if(a*o*4>r.MAX_IMAGE_MEMORY_SIZE)return;const t=a*o,i=Math.min(1,Math.sqrt(r.MAX_ANALYZE_PIXELS_COUNT/t)),n
... [truncated 2612 chars]
```
