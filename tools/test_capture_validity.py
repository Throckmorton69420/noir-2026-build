#!/usr/bin/env python3
"""r12 unit test: tools/capture.py INVALID_CAPTURE classifier (deterministic, no network).
Run: python3 tools/test_capture_validity.py  -> exit 0 when every case matches."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from capture import classify_capture

OK = {"valid": True, "why": "", "textNodes": 400, "mainH": 4000}
CASES = [
    # (name, entry, hydration, expect_valid)
    ("404 status", "https://shop.example/us/c/gifts/sets/", dict(OK, httpStatus=404, title="Shop", h1="Gifts"), False),
    ("404 title, 200 status (soft 404)", "https://shop.example/us/c/gifts/sets/", dict(OK, httpStatus=200, title="Page Not Found", h1=""), False),
    ("error h1", "https://shop.example/x", dict(OK, httpStatus=200, title="Shop", h1="Sorry, this page could not be found"), False),
    ("500 status", "https://shop.example/", dict(OK, httpStatus=503, title="Shop"), False),
    ("login-wall redirect", "https://forum.example/", dict(OK, httpStatus=200, finalURL="https://forum.example/login/?reason=lor2&dest=x", title="Welcome", h1="Log in"), False),
    ("sign-in redirect (locale)", "https://app.example/dashboard", dict(OK, httpStatus=200, finalURL="https://app.example/en-us/signin?next=/dashboard", title="App"), False),
    ("challenge redirect", "https://site.example/", dict(OK, httpStatus=200, finalURL="https://site.example/challenge/abc", title="Site"), False),
    ("valid page with 'Log in' header link", "https://saas.example/", dict(OK, httpStatus=200, finalURL="https://saas.example/", title="Saas — Build faster", h1="Build faster. Log in to start."), True),
    ("valid page: title mentions 'Sign in' feature", "https://saas.example/features", dict(OK, httpStatus=200, finalURL="https://saas.example/features", title="Sign in with passkeys | Saas", h1="Passwordless sign in"), True),
    ("valid page: path contains 'authors'", "https://news.example/authors/jane", dict(OK, httpStatus=200, finalURL="https://news.example/authors/jane", title="Jane — News", h1="Jane"), True),
    ("valid page: '404' inside a sentence in h1", "https://dev.example/blog", dict(OK, httpStatus=200, title="Blog", h1="How we cut 404s by 90%"), True),
    ("login page requested directly is not a redirect", "https://forum.example/login/", dict(OK, httpStatus=200, finalURL="https://forum.example/login/", title="Log in"), True),
    ("harness hydration failure kept", "https://spa.example/", dict(OK, valid=False, why="only 18 visible text nodes (unhydrated shell?)", httpStatus=200, finalURL="https://spa.example/"), False),
    ("fixture path always valid", "fixtures/ecommerce.html", {"title": "Page Not Found"}, True),
]
fails = 0
for name, entry, hyd, exp in CASES:
    got, why = classify_capture(entry, hyd)
    ok = got == exp
    fails += not ok
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: valid={got} {why}")
print(f"capture validity: {len(CASES) - fails}/{len(CASES)} passed")
sys.exit(1 if fails else 0)
