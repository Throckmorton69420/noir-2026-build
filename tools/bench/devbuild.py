#!/usr/bin/env python3
"""Dev bundles for the harness without touching /Applications: .build/dev.js (forensics kept) and .build/rel.js
(stripped, = what patch_noir_all.py would ship). Use with NOIR_STANDALONE=.build/dev.js."""
import json, os, re, subprocess, sys
B = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
r = lambda p: open(os.path.join(B, p), encoding="utf-8").read()
if "--no-core" not in sys.argv:
    subprocess.run([sys.executable, os.path.join(B, "tools/patch_core_engine.py")], check=True, stdout=subprocess.DEVNULL)
pre = r("noir-prepaint.js").replace('/*__NOIR_INLINE_BRIDGE__*/""', json.dumps(r("noir-main-bridge.js")))
core = r("standalone.core.patched.js")
enh = r("noir-enhance.js")
rel = re.sub(r"/\*__NOIR_DEV_FORENSICS_START__\*/.*?/\*__NOIR_DEV_FORENSICS_END__\*/", "", enh, flags=re.DOTALL)
for name, e in (("dev.js", enh), ("rel.js", rel)):
    out = ";" + pre.rstrip() + "\n;/* END NOIR PREPAINT */\n" + core.lstrip() + "\n;" + e.rstrip() + "\n"
    open(os.path.join(B, ".build", name), "w", encoding="utf-8").write(out)
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"
subprocess.run([JSC, "-e", "checkSyntax(arguments[0]);", "--", os.path.join(B, ".build", "rel.js")], check=True)
print("ok .build/dev.js .build/rel.js")
