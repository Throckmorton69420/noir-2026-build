"""Linux stand-in for `codesign --verify --deep --strict`: checks every Mach-O slice's CodeDirectory (code pages,
Info.plist, requirements, CodeResources, entitlements slots) and every bundle's CodeResources (file hashes, nested
cdhashes, symlinks). Usage: verify_sig.py APP [--ents]"""
import os, sys, struct, hashlib, plistlib
H = {1: hashlib.sha1, 2: hashlib.sha256, 3: hashlib.sha256, 4: hashlib.sha384}
FAT = (b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"); THIN = (b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe")
errors = []
def err(m): errors.append(m); print("  FAIL", m)
def slices(data):
    if data[:4] == b"\xca\xfe\xba\xbe":
        n = struct.unpack(">I", data[4:8])[0]
        for i in range(n):
            _, _, off, size, _ = struct.unpack(">iiIII", data[8+20*i:28+20*i]); yield data[off:off+size]
    else: yield data
def cds(sl):
    ncmds = struct.unpack("<I", sl[16:20])[0]; p = 32 if sl[:4] == b"\xcf\xfa\xed\xfe" else 28
    for _ in range(ncmds):
        cmd, sz = struct.unpack("<II", sl[p:p+8])
        if cmd == 0x1d:
            off, size = struct.unpack("<II", sl[p+8:p+16]); sb = sl[off:off+size]
            assert struct.unpack(">I", sb[:4])[0] == 0xfade0cc0, "bad superblob"
            cnt = struct.unpack(">I", sb[8:12])[0]; blobs = {}
            for i in range(cnt):
                t, o = struct.unpack(">II", sb[12+8*i:20+8*i]); ln = struct.unpack(">I", sb[o+4:o+8])[0]; blobs[t] = sb[o:o+ln]
            return blobs
        p += sz
    return None
def check_binary(path, bundle_dir, cr_path, info_path):
    data = open(path, "rb").read(); cdh = []; ents = None
    for k, sl in enumerate(slices(data)):
        blobs = cds(sl)
        if blobs is None: err(f"{path}: unsigned slice {k}"); continue
        for t, cd in blobs.items():
            if not (t == 0 or 0x1000 <= t < 0x1005): continue
            (magic, ln, ver, flags, hoff, ioff, nspec, ncode, climit, hsize, htype, plat, psz) = struct.unpack(">IIIIIIIIIBBBB", cd[:40])
            hf = H[htype]; page = 1 << psz if psz else climit
            for i in range(ncode):
                got = hf(sl[i*page:min((i+1)*page, climit)]).digest()[:hsize]
                if got != cd[hoff+i*hsize:hoff+(i+1)*hsize]: err(f"{path}: code page {i} hash mismatch (slice {k})"); break
            def slot(n): return cd[hoff-n*hsize:hoff-(n-1)*hsize]
            def chk(n, content, name):
                if nspec < n: return
                want = slot(n)
                if content is None:
                    if want != b"\0"*hsize: err(f"{path}: {name} slot set but item missing")
                elif hf(content).digest()[:hsize] != want: err(f"{path}: {name} slot hash mismatch")
            chk(1, open(info_path, "rb").read() if info_path and os.path.exists(info_path) else None, "Info.plist")
            chk(2, blobs.get(2), "requirements"); chk(3, open(cr_path, "rb").read() if cr_path and os.path.exists(cr_path) else None, "CodeResources")
            chk(5, blobs.get(5), "entitlements"); chk(7, blobs.get(7), "DER entitlements")
            cdh.append(hf(cd).digest()[:20])
        if 5 in blobs: ents = blobs[5][8:]
    return cdh, ents
def main_exe(bundle):
    c = os.path.join(bundle, "Contents"); base = c if os.path.isdir(c) else bundle
    info = os.path.join(base, "Info.plist"); exe = plistlib.load(open(info, "rb"))["CFBundleExecutable"]
    exe_p = os.path.join(base, "MacOS", exe) if base.endswith("Contents") else os.path.join(base, exe)
    return base, info, exe_p
def check_bundle(bundle, show_ents):
    base, info, exe = main_exe(bundle); cr = os.path.join(base, "_CodeSignature", "CodeResources")
    print("bundle", os.path.relpath(bundle, ROOT))
    cdh, ents = check_binary(exe, bundle, cr, info)
    if show_ents and ents: print("   entitlements:", plistlib.loads(ents))
    pl = plistlib.load(open(cr, "rb")); listed = set()
    for rel, v in pl["files2"].items():
        p = os.path.join(base, rel); listed.add(rel)
        if "symlink" in v:
            if not os.path.islink(p) or os.readlink(p) != v["symlink"]: err(f"{bundle}: symlink {rel}")
        elif "cdhash" in v:
            if not os.path.exists(p): err(f"{bundle}: nested {rel} missing"); continue
            if os.path.isdir(p):
                sb, si, se = main_exe(p); sub = check_binary(se, p, os.path.join(sb, "_CodeSignature", "CodeResources"), si)[0]
            else: sub = check_binary(p, None, None, None)[0]
            if bytes(v["cdhash"]) not in sub: err(f"{bundle}: nested cdhash mismatch {rel}")
        elif not os.path.exists(p): err(f"{bundle}: missing {rel}")
        elif hashlib.sha256(open(p, "rb").read()).digest() != bytes(v["hash2"]): err(f"{bundle}: hash mismatch {rel}")
    # strict: files present in the resource dirs but not sealed
    for dp, dns, fns in os.walk(base):
        reld = os.path.relpath(dp, base)
        if reld.startswith(("_CodeSignature", "MacOS")) or any(x.endswith(".appex") for x in reld.split(os.sep)): continue
        for f in fns:
            rel = os.path.normpath(os.path.join(reld, f))
            if rel in ("Info.plist", "PkgInfo") or rel.startswith(("_CodeSignature", "_MASReceipt")) or os.path.join(base, rel) == exe: continue
            if rel not in listed and not any(rel.startswith(l + "/") for l in listed): err(f"{bundle}: unsealed file {rel}")
    return cdh
ROOT = sys.argv[1]
for dp, dns, fns in os.walk(ROOT):
    for d in dns:
        if d.endswith(".appex"): check_bundle(os.path.join(dp, d), "--ents" in sys.argv)
check_bundle(ROOT, "--ents" in sys.argv)
print("RESULT:", "OK" if not errors else f"{len(errors)} problems")
sys.exit(1 if errors else 0)
