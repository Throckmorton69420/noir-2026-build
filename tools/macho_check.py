"""Pure-Python Mach-O helpers for the macOS build (no otool needed, so the cloud can test them too).

r38: the Safari App Extension's diagnostic store must really be loaded by Mac Extension.appex. r37 tried to add a second
LC_LOAD_DYLIB to that binary and there was not enough header room (56 < 88 bytes after the group bridge), so the store
never loaded and Export JSON failed. Now Mac Extension loads the store in the slot the group bridge used, and the store
loads the group bridge as its own dependency. check_mac_extension_links() resolves both like dyld does.
"""
import os, struct

LC_LOAD_DYLIB, LC_ID_DYLIB, LC_LOAD_WEAK_DYLIB, LC_RPATH, LC_REEXPORT_DYLIB, LC_SEGMENT_64 = 0xC, 0xD, 0x80000018, 0x8000001C, 0x8000001F, 0x19
_LOADS = (LC_LOAD_DYLIB, LC_LOAD_WEAK_DYLIB, LC_REEXPORT_DYLIB)


def _slices(data):
    magic, = struct.unpack(">I", data[:4])
    if magic == 0xCAFEBABE:
        n, = struct.unpack(">I", data[4:8])
        return [struct.unpack(">IIIII", data[8 + i * 20:28 + i * 20])[2] for i in range(n)]
    return [0]


def _walk(data, off):
    m, cputype, _sub, _ft, ncmds, sizeofcmds = struct.unpack("<IiIIII", data[off:off + 24])
    if m != 0xFEEDFACF:
        raise RuntimeError("unsupported Mach-O magic %s" % hex(m))
    pos, cmds, min_sec = off + 32, [], len(data)
    for _ in range(ncmds):
        cmd, csz = struct.unpack("<II", data[pos:pos + 8])
        name = None
        if cmd in _LOADS + (LC_ID_DYLIB, LC_RPATH):
            so, = struct.unpack("<I", data[pos + 8:pos + 12])
            name = bytes(data[pos + so:pos + csz]).split(b"\0")[0].decode("utf-8", "replace")
        if cmd == LC_SEGMENT_64:
            ns, = struct.unpack("<I", data[pos + 64:pos + 68])
            sp = pos + 72
            for _ in range(ns):
                sec_size, = struct.unpack("<Q", data[sp + 40:sp + 48])
                sec_off, = struct.unpack("<I", data[sp + 48:sp + 52])
                if sec_size > 0 and sec_off > 0:
                    min_sec = min(min_sec, off + sec_off)
                sp += 80
        cmds.append((pos, cmd, csz, name))
        pos += csz
    return {"cpu": cputype, "ncmds": ncmds, "sizeofcmds": sizeofcmds, "cmds": cmds, "pad": min_sec - (off + 32 + sizeofcmds)}


def info(path):
    """Per slice: cpu, loads (dylib names), rpaths, id, header padding."""
    data = open(path, "rb").read()
    out = []
    for off in _slices(data):
        w = _walk(data, off)
        out.append({"cpu": w["cpu"], "pad": w["pad"],
                    "loads": [n for _, c, _, n in w["cmds"] if c in _LOADS],
                    "rpaths": [n for _, c, _, n in w["cmds"] if c == LC_RPATH],
                    "id": next((n for _, c, _, n in w["cmds"] if c == LC_ID_DYLIB), None)})
    return out


def _load_cmd(name, cmdsize):
    nb = name.encode("utf-8") + b"\0"
    payload = struct.pack("<IIIIII", LC_LOAD_DYLIB, cmdsize, 24, 2, 0x10000, 0x10000) + nb
    if len(payload) > cmdsize:
        raise RuntimeError("load command for %s needs %d bytes, slot has %d" % (name, len(payload), cmdsize))
    return payload + b"\0" * (cmdsize - len(payload))


def link_dylib(path, new_name, replace_name=None):
    """Make every slice of `path` load `new_name` (idempotent).
    If a load command for `replace_name` exists, it is rewritten in place (no new header room needed); otherwise a new
    LC_LOAD_DYLIB is appended and the header padding must hold it. Raises with the numbers when it cannot."""
    data = bytearray(open(path, "rb").read())
    changed = False
    for off in _slices(data):
        w = _walk(data, off)
        names = [n for _, c, _, n in w["cmds"] if c in _LOADS]
        if new_name in names:
            if replace_name and replace_name in names:
                raise RuntimeError("%s loads both %s and %s" % (path, new_name, replace_name))
            continue
        slot = next(((p, csz) for p, c, csz, n in w["cmds"] if c in _LOADS and n == replace_name), None) if replace_name else None
        if slot:
            p, csz = slot
            data[p:p + csz] = _load_cmd(new_name, csz)
        else:
            need = (24 + len(new_name.encode("utf-8")) + 1 + 7) & ~7
            if w["pad"] < need:
                raise RuntimeError("Insufficient Mach-O header padding (%d < %d) in %s" % (w["pad"], need, path))
            end = off + 32 + w["sizeofcmds"]
            data[end:end + need] = _load_cmd(new_name, need)
            struct.pack_into("<II", data, off + 16, w["ncmds"] + 1, w["sizeofcmds"] + need)
        changed = True
    if changed:
        with open(path, "wb") as f:
            f.write(data)
    return changed


def _resolve(name, exe_dir, loader_dir, rpaths):
    if name.startswith("@executable_path/"):
        return [os.path.normpath(os.path.join(exe_dir, name[len("@executable_path/"):]))]
    if name.startswith("@loader_path/"):
        return [os.path.normpath(os.path.join(loader_dir, name[len("@loader_path/"):]))]
    if name.startswith("@rpath/"):
        rest, out = name[len("@rpath/"):], []
        for rp, rp_loader in rpaths:
            base = _resolve(rp, exe_dir, rp_loader, [])[0] if rp.startswith("@") else rp
            out.append(os.path.normpath(os.path.join(base, rest)))
        return out
    return [name]


STORE = "libNoirDiagStore.dylib"
BRIDGE = "libNoirMacGroupBridge.dylib"
STORE_LOAD = "@executable_path/../../../../Frameworks/" + STORE
BRIDGE_LOAD = "@executable_path/../../../../Frameworks/" + BRIDGE


def check_mac_extension_links(app):
    """Resolve Mac Extension -> libNoirDiagStore -> libNoirMacGroupBridge the way dyld does, in every slice.
    Returns a list of problems (empty = linked)."""
    exe = os.path.join(app, "Contents/PlugIns/Mac Extension.appex/Contents/MacOS/Mac Extension")
    exe_dir = os.path.dirname(exe)
    problems = []
    if not os.path.exists(exe):
        return ["Mac Extension binary missing"]
    ex = info(exe)
    store_path = None
    for s in ex:
        hits = [n for n in s["loads"] if n.endswith("/" + STORE)]
        if not hits:
            problems.append("Mac Extension (cpu %d) has no load command for %s" % (s["cpu"], STORE))
            continue
        found = [p for p in _resolve(hits[0], exe_dir, exe_dir, [(r, exe_dir) for r in s["rpaths"]]) if os.path.exists(p)]
        if not found:
            problems.append("Mac Extension (cpu %d) loads %s but it resolves to no file" % (s["cpu"], hits[0]))
        else:
            store_path = found[0]
    if not store_path:
        return problems
    st = {s["cpu"]: s for s in info(store_path)}
    for s in ex:
        ss = st.get(s["cpu"])
        if not ss:
            problems.append("%s has no slice for cpu %d" % (STORE, s["cpu"]))
            continue
        hits = [n for n in ss["loads"] if n.endswith("/" + BRIDGE) or n == BRIDGE]
        if not hits:
            problems.append("%s (cpu %d) does not load %s" % (STORE, s["cpu"], BRIDGE))
            continue
        rps = [(r, os.path.dirname(store_path)) for r in ss["rpaths"]] + [(r, exe_dir) for r in s["rpaths"]]
        if not any(os.path.exists(p) for p in _resolve(hits[0], exe_dir, os.path.dirname(store_path), rps)):
            problems.append("%s (cpu %d) loads %s but it resolves to no file" % (STORE, s["cpu"], hits[0]))
    return problems
