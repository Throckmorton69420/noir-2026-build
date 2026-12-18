"""Assemble the extension's dist/ tree as it ships, from the r7 built bundle plus this repo's generated outputs
(same mapping as repack_r8.py FILES). Usage: python3 assemble_dist.py REPO R7_EXTENSION_APPEX_DIST OUT_DIST"""
import os, sys, shutil
REPO, R7, OUT = sys.argv[1:4]
FILES = {"noir-prepaint.built.js": "content/noir-prepaint.js", "noir-main-bridge.js": "content/noir-main-bridge.js",
         "noir-enhance.release.js": "content/noir-enhance.js", "shared.js": "content/shared.js", "frame.js": "content/frame.js",
         "standalone.js": "content/standalone.js", "noir-diag-bar.js": "popup/js/noir-diag-bar.js",
         "popup.js": "popup/js/popup.js", "background.js": "background.js", "popup.css": "popup/style/popup.css"}
if os.path.exists(OUT): shutil.rmtree(OUT)
shutil.copytree(R7, OUT)
for s, d in FILES.items():
    shutil.copyfile(os.path.join(REPO, s), os.path.join(OUT, d))
print("dist ->", OUT)
