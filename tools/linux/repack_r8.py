"""Build the r8 macOS app zip and iOS .ipa on Linux from the r7 built outputs.
Usage: python3 repack_r8.py REPO R7_MAC_ZIP_OR_APP_DIR R7_IPA OUT_DIR
Replaces the r8-changed extension resources (same paths and bytes as patch_noir_all.py main()), re-signs the macOS app
ad-hoc with rcodesign using patch_noir_all.PATCHED_ENTITLEMENTS (dylib, each .appex, then the app, as main() does with
codesign), zips both, then checks 3-way SHA-256 parity of the shipped scripts."""
import os, sys, shutil, zipfile, hashlib, subprocess, tempfile, importlib.util, stat
REPO, MACIN, IPAIN, OUT = sys.argv[1:5]
spec = importlib.util.spec_from_file_location("pna", os.path.join(REPO, "patch_noir_all.py")); pna = importlib.util.module_from_spec(spec)
sys.path.insert(0, os.path.join(REPO, "tools")); spec.loader.exec_module(pna)
RC = shutil.which("rcodesign") or os.path.expanduser("~/.cargo/bin/rcodesign")
rd = lambda p: open(os.path.join(REPO, p), "rb").read()
FILES = {  # repo build output -> path inside an extension's resources
    "noir-prepaint.built.js": "dist/content/noir-prepaint.js", "noir-main-bridge.js": "dist/content/noir-main-bridge.js",
    "noir-enhance.release.js": "dist/content/noir-enhance.js", "shared.js": "dist/content/shared.js", "frame.js": "dist/content/frame.js",
    "standalone.js": "dist/content/standalone.js", "noir-diag-bar.js": "dist/popup/js/noir-diag-bar.js",
    "popup.js": "dist/popup/js/popup.js", "popup.css": "dist/popup/style/popup.css", "background.js": "dist/background.js"}
PARITY = ["dist/content/noir-prepaint.js", "dist/content/noir-main-bridge.js", "dist/content/noir-enhance.js",
          "dist/content/shared.js", "dist/content/frame.js", "dist/content/standalone.js", "dist/popup/js/noir-diag-bar.js",
          "dist/popup/js/popup.js", "dist/popup/style/popup.css", "dist/background.js"]
os.makedirs(OUT, exist_ok=True)
W = tempfile.mkdtemp(prefix="r8repack-")
def unzip(src, dst):
    with zipfile.ZipFile(src) as z:
        for i in z.infolist():
            p = os.path.join(dst, i.filename); mode = i.external_attr >> 16
            if stat.S_ISLNK(mode):
                os.makedirs(os.path.dirname(p), exist_ok=True); os.symlink(z.read(i).decode(), p); continue
            z.extract(i, dst)
            if mode & 0o777 and not i.is_dir(): os.chmod(p, mode & 0o777)
def find(root, name):
    for dp, dns, _ in os.walk(root):
        if name in dns: return os.path.join(dp, name)
    raise SystemExit(f"{name} not found under {root}")
# macOS
mw = os.path.join(W, "mac")
if os.path.isdir(MACIN): shutil.copytree(MACIN, os.path.join(mw, "Patched-Noir.app"), symlinks=True)
else: unzip(MACIN, mw)
app = find(mw, "Patched-Noir.app")
targets = [os.path.join(app, "Contents/PlugIns/Extension.appex/Contents/Resources"),
           os.path.join(app, "Contents/PlugIns/Mac Extension.appex/Contents/Resources")]
for res in targets:
    for src, dst in FILES.items():
        d = os.path.join(res, dst); assert os.path.exists(d), f"missing in r7 app: {d}"
        open(d, "wb").write(rd(src))
# r13: shared.js loads in every frame (pna.build_manifest); only Extension.appex is a web extension with a manifest
mfp = os.path.join(targets[0], "manifest.json"); _mtxt = pna.build_manifest(mfp); open(mfp, "w").write(_mtxt)  # read before truncating
ent = os.path.join(W, "ent.plist"); open(ent, "w").write(pna.PATCHED_ENTITLEMENTS)
def sign(path, ents=True):
    cmd = [RC, "sign", "--shallow"] + (["--entitlements-xml-file", ent] if ents else []) + [path]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
sign(os.path.join(app, "Contents/Frameworks/libNoirMacGroupBridge.dylib"), ents=False)
for item in sorted(os.listdir(os.path.join(app, "Contents/PlugIns"))):
    if item.endswith(".appex"): sign(os.path.join(app, "Contents/PlugIns", item))
sign(app)
# rcodesign verify misreports ad-hoc signatures (it fails Apple-signed r7 too), so check hashes with verify_sig.py
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), "verify_sig.py"), app, "--ents"], check=True)
macout = os.path.join(OUT, "Noir-2026.3-Fixed-macOS.zip")
if os.path.exists(macout): os.remove(macout)
subprocess.run(["zip", "-qry", macout, "Patched-Noir.app", "-x", "*/.DS_Store"], cwd=os.path.dirname(app), check=True)
# iOS
iw = os.path.join(W, "ios"); unzip(IPAIN, iw)
iext = os.path.join(iw, "Payload/Noir.app/PlugIns/Extension.appex")
for src, dst in FILES.items():
    d = os.path.join(iext, dst); assert os.path.exists(d), f"missing in r7 ipa: {d}"
    open(d, "wb").write(rd(src))
import json as _json
_imf = _json.loads(pna.build_manifest(os.path.join(iext, "manifest.json"))); _imf["version"] = "2026.3"
open(os.path.join(iext, "manifest.json"), "w").write(_json.dumps(_imf, indent=4) + "\n")
MACHO = {b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"}
for dp, _, fns in os.walk(os.path.join(iw, "Payload")):
    for fn in fns:
        fp = os.path.join(dp, fn)
        if not os.path.islink(fp) and open(fp, "rb").read(4) in MACHO: os.chmod(fp, 0o755)
ipaout = os.path.join(OUT, "Noir-2026.3-Fixed-iOS.ipa")
if os.path.exists(ipaout): os.remove(ipaout)
subprocess.run(["zip", "-qry", ipaout, "Payload"], cwd=iw, check=True)
subprocess.run(["unzip", "-tq", ipaout], check=True)
# 3-way parity
h = lambda b: hashlib.sha256(b).hexdigest()
with zipfile.ZipFile(ipaout) as zi, zipfile.ZipFile(macout) as zm:
    for rel in PARITY:
        a = zm.read("Patched-Noir.app/Contents/PlugIns/Extension.appex/Contents/Resources/" + rel)
        b = zm.read("Patched-Noir.app/Contents/PlugIns/Mac Extension.appex/Contents/Resources/" + rel)
        c = zi.read("Payload/Noir.app/PlugIns/Extension.appex/" + rel)
        assert h(a) == h(b) == h(c), f"parity mismatch {rel}"
        print(f"PARITY OK {h(a)[:16]} {rel}")
print("OK", macout, os.path.getsize(macout)); print("OK", ipaout, os.path.getsize(ipaout))
shutil.rmtree(W)
