#!/usr/bin/env python3
"""Relaunch Safari so it re-reads the installed Patched-Noir App Extension scripts, restoring the user's tabs.

Safari caches App-Extension content scripts for its lifetime (killing the extension process is not enough),
so after `patch_noir_all.py` syncs /Applications/Patched-Noir.app, real-Safari checks need a relaunch.
Safari does not restore the session on this Mac, so every window's tab URLs are saved first and reopened.
Download URLs are skipped (reopening them re-downloads); test tabs on --skip hosts are not restored.
Then a dedicated 1280x900 test window is opened on --open URL (front window, used by safari_*.py tools).

Usage: tools/safari_relaunch.py [--open URL] [--skip host,host]
"""
import os, subprocess, sys, time

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def osa(script):
    r = subprocess.run(["osascript", "-"], input=script, capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()


def main():
    open_url = sys.argv[sys.argv.index("--open") + 1] if "--open" in sys.argv else None
    skip = sys.argv[sys.argv.index("--skip") + 1].split(",") if "--skip" in sys.argv else []
    listing = osa('''tell application "Safari"
set out to ""
repeat with w in windows
  set out to out & "WINDOW" & linefeed
  repeat with t in tabs of w
    try
      set out to out & (URL of t) & linefeed
    end try
  end repeat
end repeat
return out
end tell''')
    wins, cur = [], None
    for line in listing.split("\n"):
        line = line.strip()
        if line == "WINDOW":
            cur = []
            wins.append(cur)
        elif line and cur is not None:
            cur.append(line)
    os.makedirs(os.path.join(BUILD, ".build", "safari"), exist_ok=True)
    with open(os.path.join(BUILD, ".build", "safari", "last_session_tabs.txt"), "w") as f:
        f.write(listing)
    osa('tell application "Safari" to quit')
    for _ in range(20):
        if subprocess.run(["pgrep", "-x", "Safari"], capture_output=True).returncode != 0:
            break
        time.sleep(0.5)
    subprocess.run(["open", "-a", "Safari"], check=True)
    time.sleep(6)
    present = set(osa('''tell application "Safari"
set out to ""
repeat with w in windows
  repeat with t in tabs of w
    try
      set out to out & (URL of t) & linefeed
    end try
  end repeat
end repeat
return out
end tell''').split("\n"))
    restored = 0
    for w in wins:
        urls = [u for u in w if "drive.usercontent.google.com/download" not in u and "/download?" not in u
                and not any(h and h in u for h in skip) and u not in present and not u.startswith("favorites:")]
        if not urls:
            continue
        esc = lambda u: u.replace('"', '\\"')
        s = 'tell application "Safari"\nmake new document with properties {URL:"%s"}\n' % esc(urls[0])
        for u in urls[1:]:
            s += 'tell front window to make new tab at end of tabs with properties {URL:"%s"}\n' % esc(u)
        s += "end tell"
        osa(s)
        restored += len(urls)
    if open_url:
        osa('tell application "Safari" to make new document with properties {URL:"%s"}' % open_url.replace('"', '\\"'))
        osa('tell application "Safari" to set bounds of front window to {0, 0, 1280, 900}')
    print(f"relaunched Safari; {sum(len(w) for w in wins)} tabs saved, {restored} reopened"
          + (f"; test window on {open_url}" if open_url else ""))


if __name__ == "__main__":
    main()
