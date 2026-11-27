#!/usr/bin/env python3
"""
Phase 1 Forensic Audit of Noir 2026.2.4 core bundles (standalone.js, shared.js, main.js, frame.js).
Generates FORENSICS_REPORT.md mapping every color, SVG, gradient, input, surface, and native-dark
mutation site across macOS Extension.appex, Mac Extension.appex, and iOS IPA.
"""
import os
import re
import zipfile

BUILD_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXT_CONTENT = "/Applications/Patched-Noir.app/Contents/PlugIns/Extension.appex/Contents/Resources/dist/content"
MAC_EXT_CONTENT = "/Applications/Patched-Noir.app/Contents/PlugIns/Mac Extension.appex/Contents/Resources/dist/content"
IPA_PATH = os.path.join(BUILD_DIR, "Noir-iOS-base.ipa")
REPORT_PATH = os.path.join(BUILD_DIR, "FORENSICS_REPORT.md")


def strip_wrappers(raw):
    pre_end = "/* END NOIR PREPAINT */\n"
    if pre_end in raw:
        raw = raw[raw.index(pre_end) + len(pre_end):]
    for marker in ["/* Noir Pre-Paint FOUC Shield", "/* Noir Theme-Faithful"]:
        idx = raw.find(marker)
        if idx != -1:
            raw = raw[:idx].rstrip()
    return raw


def check_bundles():
    rows = []
    markers = [
        "_parseDeclaration",
        "WNColor",
        "darken(",
        "background-clip",
        "mask-image",
        "containsDarkModeStyling",
        "lnXdpd",
        "prefers-color-scheme",
        "iIS",
        "WNTheme",
    ]
    for label, folder in [("macOS WebExt", EXT_CONTENT), ("macOS AppExt", MAC_EXT_CONTENT)]:
        if not os.path.isdir(folder):
            continue
        for fn in sorted(os.listdir(folder)):
            if not fn.endswith(".js"):
                continue
            p = os.path.join(folder, fn)
            data = open(p, "r", encoding="utf-8", errors="ignore").read()
            hits = [m for m in markers if m in data]
            rows.append((label, fn, len(data), hits))
    if os.path.isfile(IPA_PATH):
        with zipfile.ZipFile(IPA_PATH, "r") as z:
            for n in sorted(z.namelist()):
                if "dist/content/" in n and n.endswith(".js"):
                    data = z.read(n).decode("utf-8", errors="ignore")
                    hits = [m for m in markers if m in data]
                    rows.append(("iOS Base IPA", os.path.basename(n), len(data), hits))
    return rows


def extract_webpack_modules(core_js):
    """Find top-level webpack module definitions like `,535:(e,a,o)=>{` or `var e={2:e=>{`."""
    # Match module start patterns at top level of the webpack module map
    mod_starts = []
    # Find the module map start `var e={`
    map_idx = core_js.find("var e={")
    if map_idx == -1:
        return []
    # Scan for `,<digits>:(...)` or `{<digits>:`
    pattern = re.compile(r'(?:^|[,{])(\d{1,5}):(?:\([a-zA-Z0-9_,]*\)|[a-zA-Z0-9_]+)=>\{')
    for m in pattern.finditer(core_js, map_idx):
        mod_id = m.group(1)
        pos = m.start(1)
        # Filter out false positives inside JSON strings (e.g. module 1974 or TLD map 19)
        snippet = core_js[pos:pos + 320]
        if '"b":' in snippet or '"iIP":' in snippet or 'e.exports' in snippet or 'class ' in snippet or 'function ' in snippet or 'o(' in snippet or 'const{' in snippet or 'use strict' in snippet:
            mod_starts.append((mod_id, pos))
    modules = []
    for i, (mod_id, pos) in enumerate(mod_starts):
        end = mod_starts[i + 1][1] if i + 1 < len(mod_starts) else len(core_js)
        body = core_js[pos:end]
        # Extract exported symbols or class names
        classes = re.findall(r'([A-Za-z0-9_]+):class(?:\s+extends\s+[A-Za-z0-9_]+)?\{', body)
        exports = re.findall(r'e\.exports=\{([^}]{1,140})', body)
        modules.append({
            "id": mod_id,
            "start": pos,
            "len": len(body),
            "classes": classes,
            "exports_preview": exports[0][:100] if exports else "",
            "body": body,
        })
    return modules


def audit_mutations(modules):
    categories = {
        "color_engine": ["darken(", "WNColor", "bgColorPole", "textColorPole", "rgb", "hsl", "oklab", "luminance", "contrast"],
        "declaration_rewriter": ["_parseDeclaration", "_getModifiedColorString", "_getModifiedDirtyString", "background-image", "background-clip", "mask-image", "mix-blend-mode"],
        "svg_rewriter": ['"fill"===', '"stroke"===', '"stop-color"===', "iIS", "svg", "currentColor"],
        "input_textarea": ["textarea", "input", "contenteditable", "placeholder", "appearance"],
        "native_dark_detection": ["containsDarkModeStyling", "prefers-color-scheme", "color-scheme", "bS", "hasDarkMode", "isDark", "darkMode"],
        "site_rules": ["google.*", "lnXdpd", "iIP", "iIS", "pRBL", "fAD"],
    }
    findings = {k: [] for k in categories}
    for mod in modules:
        if mod["id"] in ("19", "1974"):
            if mod["id"] == "1974":
                findings["site_rules"].append((mod["id"], mod["len"], ["domain_rules_json"]))
            continue
        body = mod["body"]
        for cat, needles in categories.items():
            matched = [n for n in needles if n in body]
            if matched:
                findings[cat].append((mod["id"], mod["len"], matched, mod["classes"]))
    return findings


def main():
    bundle_rows = check_bundles()
    standalone_path = os.path.join(BUILD_DIR, "standalone.js")
    core_js = strip_wrappers(open(standalone_path, "r", encoding="utf-8").read())
    modules = extract_webpack_modules(core_js)
    findings = audit_mutations(modules)

    lines = [
        "# Noir 2026.2.4 Core Bundle Forensics Report",
        "",
        "## 1. Bundle Inventory & Module Distribution",
        "",
        "| Target | File | Size (bytes) | Core Engine Markers |",
        "| --- | --- | ---: | --- |",
    ]
    for label, fn, size, hits in bundle_rows:
        lines.append(f"| {label} | `{fn}` | {size:,} | {', '.join(hits) if hits else '(none)'} |")

    lines.extend([
        "",
        f"## 2. Webpack Modules in `standalone.js` Core ({len(modules)} modules, {len(core_js):,} bytes)",
        "",
        "| Module ID | Length | Classes | Exports Preview |",
        "| --- | ---: | --- | --- |",
    ])
    for m in modules:
        cls = ", ".join(m["classes"]) if m["classes"] else "-"
        exp = m["exports_preview"].replace("|", "\\|").replace("\n", " ")
        lines.append(f"| `{m['id']}` | {m['len']:,} | `{cls}` | `{exp}` |")

    lines.extend(["", "## 3. Mutation Sites by Category", ""])
    for cat, items in findings.items():
        lines.append(f"### {cat}")
        for item in items:
            if len(item) == 3:
                lines.append(f"- Module `{item[0]}` ({item[1]:,} bytes): {', '.join(item[2])}")
            else:
                cls = f" [{', '.join(item[3])}]" if item[3] else ""
                lines.append(f"- Module `{item[0]}`{cls} ({item[1]:,} bytes): `{', '.join(item[2])}`")
        lines.append("")

    # Dump key module bodies (535, 9200, and any dark-mode/base-style modules) for exact patching reference
    key_ids = set()
    for cat in ("color_engine", "declaration_rewriter", "svg_rewriter", "input_textarea", "native_dark_detection"):
        for item in findings[cat]:
            if item[1] < 25000:
                key_ids.add(item[0])
    lines.extend(["## 4. Key Module Excerpts (Targets for Phase 2 Surgical Patches)", ""])
    for m in modules:
        if m["id"] in key_ids:
            lines.append(f"### Module `{m['id']}` ({m['len']:,} bytes) — Classes: {', '.join(m['classes']) or 'none'}")
            lines.append("```js")
            lines.append(m["body"][:2500])
            if len(m["body"]) > 2500:
                lines.append(f"... [truncated {len(m['body']) - 2500} chars]")
            lines.append("```")
            lines.append("")

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"Wrote {REPORT_PATH} ({len(lines)} lines)")
    print("\n--- BUNDLE DISTRIBUTION ---")
    for label, fn, size, hits in bundle_rows:
        if hits:
            print(f"{label:14s} {fn:24s} {size:8d}  {hits}")
    print("\n--- CORE MODULES ---")
    for m in modules:
        if m["id"] not in ("19", "1974"):
            print(f"mod {m['id']:5s} len={m['len']:6d} classes={m['classes']} exp={m['exports_preview'][:60]}")


if __name__ == "__main__":
    main()
