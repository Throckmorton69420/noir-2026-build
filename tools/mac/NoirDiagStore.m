// NoirDiagStore: the macOS Safari App Extension's diagnostic store (r37).
//
// On macOS Safari runs Mac Extension.appex ("Patched Noir"), a Safari App Extension: it has no background page, no
// chrome.runtime and no extension origin, so r35's shared IndexedDB store and the popup's Export JSON (both in the
// Web Extension, which macOS Safari does not list) did nothing there. This library is loaded into Mac Extension.appex
// (LC_LOAD_DYLIB, added by patch_noir_all.py) and keeps ONE store for every tab in the app group container, so it is
// the same from any tab and survives tab close and Safari restart:
//   ~/Library/Group Containers/group.NoirApp.data.patched/NoirDiag/store.jsonl   (one JSON entry per line)
//
// Content scripts send batches with safari.extension.dispatchMessage("noirDiagPushBatch", {host, url, frame, entries:
// JSON string}); the extension handler's messageReceivedWithName:fromPage:userInfo: is wrapped so names starting with
// "noirDiag" are handled here and every other message goes to Noir's own handler unchanged.
// The popup (a WKWebView in the same process) posts {name, userInfo} to webkit.messageHandlers.noir; the "noir" script
// message handler is wrapped the same way. Replies go back to the popup as window.__noirDiagNative({cb, ...}).
//   noirDiagStats      -> {count, hosts, enabled, bytes}
//   noirDiagGet        -> {payload}: the export object (same shape as the Web Extension's, store: "mac-native")
//   noirDiagExport     -> writes ~/Downloads/noir-diag-all-tabs-<ms>.json, replies {ok, path} or {ok:false, error}
//   noirDiagClear      -> empties the store
//   noirDiagSetEnabled -> {enabled}: capture on/off, kept across restarts
// The store keeps at most 3000 entries and 7 days, deduplicated by entry id.
//
// r55: screen pixels. The App Extension cannot read the pixels of pictures served from another host (a canvas taints),
// so the page asks for what is on screen instead: "noirScreenCapture" {callbackID, rects: [[x, y, w, h, tw, th], ...] in
// viewport CSS pixels, vw, vh} -> SFSafariPage's screenshot of the visible area, each box cropped and scaled to tw x th
// sRGB RGBA, sent back to that page only as "noirScreenReply" {callbackID, ok, blocks: [base64 | null]}. Nothing is
// written to disk or sent anywhere else; the screenshot is dropped once the blocks are made.
#import <Foundation/Foundation.h>
#include <math.h>
#include <string.h>
#import <AppKit/AppKit.h>
#import <CoreGraphics/CoreGraphics.h>
#import <SafariServices/SafariServices.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>
#include <pwd.h>
#include <unistd.h>
#include <stdlib.h>
#include <string.h>

static const NSUInteger ND_MAX = 15000;   // r40: 3000 filled in ~30 sites (r39 Safari run) and pushed out the first ones
static const NSUInteger ND_SLACK = 3000;
static const double ND_AGE_MS = 7.0 * 86400.0 * 1000.0;

static dispatch_queue_t NDQueue(void) {
    static dispatch_queue_t q;
    static dispatch_once_t once;
    dispatch_once(&once, ^{ q = dispatch_queue_create("noir.diag.store", DISPATCH_QUEUE_SERIAL); });
    return q;
}

static NSString *NDRealHome(void) {
    struct passwd *pw = getpwuid(getuid());
    if (pw && pw->pw_dir) return [NSString stringWithUTF8String:pw->pw_dir];
    return NSHomeDirectory();
}

// NOIR_DIAG_DIR / NOIR_DIAG_DOWNLOADS: test overrides (verify_all.py drives the store through NoirDiagHandleJSON).
static NSString *NDEnvPath(const char *k) { const char *v = getenv(k); return v && *v ? [NSString stringWithUTF8String:v] : nil; }
static NSString *NDDir(void) {
    NSString *d = NDEnvPath("NOIR_DIAG_DIR") ?: [NDRealHome() stringByAppendingPathComponent:@"Library/Group Containers/group.NoirApp.data.patched/NoirDiag"];
    [[NSFileManager defaultManager] createDirectoryAtPath:d withIntermediateDirectories:YES attributes:nil error:nil];
    return d;
}
static NSString *NDStorePath(void) { return [NDDir() stringByAppendingPathComponent:@"store.jsonl"]; }
static NSString *NDOffPath(void) { return [NDDir() stringByAppendingPathComponent:@"capture-off"]; }
static BOOL NDEnabled(void) { return ![[NSFileManager defaultManager] fileExistsAtPath:NDOffPath()]; }

static NSUInteger gLines = NSNotFound;

static NSMutableArray *NDLoad(void) {
    NSMutableArray *out = [NSMutableArray array];
    NSData *data = [NSData dataWithContentsOfFile:NDStorePath()];
    if (!data.length) return out;
    NSString *all = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    if (!all) return out;
    NSMutableSet *ids = [NSMutableSet set];
    for (NSString *line in [all componentsSeparatedByString:@"\n"]) {
        if (!line.length) continue;
        NSData *ld = [line dataUsingEncoding:NSUTF8StringEncoding];
        id e = ld ? [NSJSONSerialization JSONObjectWithData:ld options:0 error:nil] : nil;
        if (![e isKindOfClass:[NSDictionary class]]) continue;
        id eid = e[@"id"];
        if ([eid isKindOfClass:[NSString class]]) {
            if ([ids containsObject:eid]) continue;
            [ids addObject:eid];
        }
        [out addObject:e];
    }
    return out;
}

static BOOL NDWriteAll(NSArray *entries) {
    NSMutableData *buf = [NSMutableData data];
    for (NSDictionary *e in entries) {
        NSData *d = [NSJSONSerialization dataWithJSONObject:e options:0 error:nil];
        if (!d) continue;
        [buf appendData:d];
        [buf appendBytes:"\n" length:1];
    }
    BOOL ok = [buf writeToFile:NDStorePath() atomically:YES];
    if (ok) gLines = entries.count;
    return ok;
}

static double NDNum(id v) { return [v isKindOfClass:[NSNumber class]] ? [v doubleValue] : 0; }

static NSArray *NDTrim(NSArray *in) {
    double now = [[NSDate date] timeIntervalSince1970] * 1000.0;
    NSMutableArray *keep = [NSMutableArray arrayWithCapacity:in.count];
    for (NSDictionary *e in in) {
        double t = NDNum(e[@"t"]);
        if (t > 0 && now - t > ND_AGE_MS) continue;
        [keep addObject:e];
    }
    [keep sortWithOptions:NSSortStable usingComparator:^NSComparisonResult(NSDictionary *a, NSDictionary *b) {
        double ta = NDNum(a[@"t"]), tb = NDNum(b[@"t"]);
        return ta < tb ? NSOrderedAscending : (ta > tb ? NSOrderedDescending : NSOrderedSame);
    }];
    if (keep.count > ND_MAX) return [keep subarrayWithRange:NSMakeRange(keep.count - ND_MAX, ND_MAX)];
    return keep;
}

// Runs on NDQueue.
static void NDAppend(NSArray *entries, NSDictionary *meta) {
    if (!NDEnabled() || !entries.count) return;
    NSString *path = NDStorePath();
    if (![[NSFileManager defaultManager] fileExistsAtPath:path]) [[NSData data] writeToFile:path atomically:NO];
    if (gLines == NSNotFound) gLines = NDLoad().count;
    NSFileHandle *fh = [NSFileHandle fileHandleForWritingAtPath:path];
    if (!fh) return;
    @try {
        [fh seekToEndOfFile];
        NSUInteger n = 0;
        for (id raw in entries) {
            if (![raw isKindOfClass:[NSDictionary class]]) continue;
            NSMutableDictionary *e = [raw mutableCopy];
            for (NSString *k in @[@"host", @"url", @"frame"]) {
                id v = meta[k];
                if ([v isKindOfClass:[NSString class]] && [v length] && !e[k]) e[k] = [v substringToIndex:MIN([v length], (NSUInteger)300)];
            }
            NSData *d = [NSJSONSerialization dataWithJSONObject:e options:0 error:nil];
            if (!d) continue;
            [fh writeData:d];
            [fh writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding]];
            n++;
        }
        gLines += n;
    } @catch (NSException *ex) {
    } @finally {
        [fh closeFile];
    }
    if (gLines > ND_MAX + ND_SLACK) NDWriteAll(NDTrim(NDLoad()));
}

static NSDictionary *NDPayload(NSDictionary *meta) {
    NSArray *entries = NDTrim(NDLoad());
    NSMutableDictionary *byHost = [NSMutableDictionary dictionary];
    NSMutableArray *pages = [NSMutableArray array];
    for (NSDictionary *e in entries) {
        NSString *h = [e[@"host"] isKindOfClass:[NSString class]] ? e[@"host"] : @"";
        NSMutableDictionary *p = byHost[h];
        if (!p) { p = [@{ @"host": h, @"url": ([e[@"url"] isKindOfClass:[NSString class]] ? e[@"url"] : @""), @"count": @0 } mutableCopy]; byHost[h] = p; [pages addObject:p]; }
        p[@"count"] = @([p[@"count"] unsignedIntegerValue] + 1);
    }
    [pages sortUsingComparator:^NSComparisonResult(NSDictionary *a, NSDictionary *b) { return [b[@"count"] compare:a[@"count"]]; }];
    NSISO8601DateFormatter *iso = [NSISO8601DateFormatter new];
    NSMutableDictionary *pl = [@{
        @"exportedAt": [iso stringFromDate:[NSDate date]],
        @"enabled": @(NDEnabled()),
        @"store": @"mac-native",
        @"storePath": @"~/Library/Group Containers/group.NoirApp.data.patched/NoirDiag/store.jsonl",
        @"tabCount": @(pages.count),
        @"tabs": pages,
        @"count": @(entries.count),
        @"max": @(ND_MAX),
        @"entries": entries
    } mutableCopy];
    for (NSString *k in @[@"version", @"host", @"url", @"ua"]) {
        id v = meta[k];
        if ([v isKindOfClass:[NSString class]]) pl[k] = v;
    }
    return pl;
}

static NSDictionary *NDExport(NSDictionary *meta) {
    NSDictionary *pl = NDPayload(meta);
    NSData *d = [NSJSONSerialization dataWithJSONObject:pl options:NSJSONWritingPrettyPrinted error:nil];
    if (!d) return @{ @"ok": @NO, @"error": @"could not encode the log" };
    long long ms = (long long)([[NSDate date] timeIntervalSince1970] * 1000.0);
    NSString *dir = NDEnvPath("NOIR_DIAG_DOWNLOADS") ?: [NDRealHome() stringByAppendingPathComponent:@"Downloads"];
    NSString *path = [dir stringByAppendingPathComponent:[NSString stringWithFormat:@"noir-diag-all-tabs-%lld.json", ms]];
    NSError *err = nil;
    BOOL ok = [d writeToFile:path options:NSDataWritingAtomic error:&err];
    if (!ok) {
        // Not allowed into ~/Downloads (sandbox): keep a copy in the group container and say where.
        NSString *alt = [NDDir() stringByAppendingPathComponent:[NSString stringWithFormat:@"noir-diag-all-tabs-%lld.json", ms]];
        BOOL ok2 = [d writeToFile:alt options:NSDataWritingAtomic error:nil];
        return @{ @"ok": @NO, @"error": (err.localizedDescription ?: @"write failed"), @"fallbackPath": (ok2 ? alt : @""), @"count": pl[@"count"] };
    }
    return @{ @"ok": @YES, @"path": path, @"count": pl[@"count"], @"bytes": @(d.length) };
}

static NSDictionary *NDStats(void) {
    NSArray *entries = NDTrim(NDLoad());
    NSMutableSet *hosts = [NSMutableSet set];
    for (NSDictionary *e in entries) if ([e[@"host"] isKindOfClass:[NSString class]]) [hosts addObject:e[@"host"]];
    NSDictionary *attrs = [[NSFileManager defaultManager] attributesOfItemAtPath:NDStorePath() error:nil];
    return @{ @"count": @(entries.count), @"hosts": @(hosts.count), @"enabled": @(NDEnabled()), @"bytes": @([attrs fileSize]) };
}

static NSArray *NDParseEntries(id raw) {
    if ([raw isKindOfClass:[NSArray class]]) return raw;
    if ([raw isKindOfClass:[NSString class]]) {
        NSData *d = [raw dataUsingEncoding:NSUTF8StringEncoding];
        id a = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
        if ([a isKindOfClass:[NSArray class]]) return a;
    }
    return @[];
}

// Popup and page commands. Runs on NDQueue; returns the reply (nil: none).
static NSDictionary *NDHandle(NSString *name, NSDictionary *info) {
    if (![info isKindOfClass:[NSDictionary class]]) info = @{};
    if ([name isEqualToString:@"noirDiagPushBatch"]) {
        NSArray *es = NDParseEntries(info[@"entries"]);
        if (es.count > 400) es = [es subarrayWithRange:NSMakeRange(0, 400)];
        NDAppend(es, info);
        return nil;
    }
    if ([name isEqualToString:@"noirDiagStats"]) return NDStats();
    if ([name isEqualToString:@"noirDiagGet"]) return @{ @"ok": @YES, @"payload": NDPayload(info) };
    if ([name isEqualToString:@"noirDiagExport"]) return NDExport(info);
    if ([name isEqualToString:@"noirDiagClear"]) {
        BOOL ok = NDWriteAll(@[]);
        return @{ @"ok": @(ok) };
    }
    if ([name isEqualToString:@"noirDiagSetEnabled"]) {
        BOOL on = [info[@"enabled"] respondsToSelector:@selector(boolValue)] ? [info[@"enabled"] boolValue] : YES;
        if (on) [[NSFileManager defaultManager] removeItemAtPath:NDOffPath() error:nil];
        else [[NSData data] writeToFile:NDOffPath() atomically:YES];
        return @{ @"ok": @YES, @"enabled": @(NDEnabled()) };
    }
    return @{ @"ok": @NO, @"error": @"unknown command" };
}

static void NDReplyPopup(WKWebView *wv, id cb, NSDictionary *reply) {
    if (!wv || !reply) return;
    NSMutableDictionary *r = [reply mutableCopy];
    if (cb) r[@"cb"] = cb;
    NSData *d = [NSJSONSerialization dataWithJSONObject:r options:0 error:nil];
    if (!d) return;
    NSString *js = [NSString stringWithFormat:@"window.__noirDiagNative&&window.__noirDiagNative(%@)", [[NSString alloc] initWithData:d encoding:NSUTF8StringEncoding]];
    dispatch_async(dispatch_get_main_queue(), ^{ [wv evaluateJavaScript:js completionHandler:nil]; });
}

// [[x, y, w, h, tw, th], ...] in viewport CSS pixels (vw x vh) -> base64 RGBA blocks cropped from the screenshot `cg`.
static NSArray *NDScreenBlocks(CGImageRef cg, NSArray *rects, double vw, double vh) {
    NSMutableArray *blocks = [NSMutableArray array];
    if (!cg || vw < 1 || vh < 1) return blocks;
    size_t W = CGImageGetWidth(cg), H = CGImageGetHeight(cg);
    double sx = (double)W / vw, sy = (double)H / vh;
    CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceSRGB);
    NSUInteger n = 0;
    for (id q in rects) {
        if (++n > 48) break;
        if (![q isKindOfClass:[NSArray class]] || [(NSArray *)q count] < 6) { [blocks addObject:[NSNull null]]; continue; }
        NSArray *a = q;
        double x = NDNum(a[0]), y = NDNum(a[1]), w = NDNum(a[2]), h = NDNum(a[3]);
        long tw = lround(NDNum(a[4])), th = lround(NDNum(a[5]));
        CGRect cr = CGRectIntersection(CGRectIntegral(CGRectMake(x * sx, y * sy, w * sx, h * sy)), CGRectMake(0, 0, (CGFloat)W, (CGFloat)H));
        if (tw < 1 || th < 1 || tw > 256 || th > 128 || CGRectIsNull(cr) || cr.size.width < 1 || cr.size.height < 1) { [blocks addObject:[NSNull null]]; continue; }
        CGImageRef sub = CGImageCreateWithImageInRect(cg, cr);
        if (!sub) { [blocks addObject:[NSNull null]]; continue; }
        // r56: point sampling. The crop is drawn at its own size (1:1, no interpolation; only a crop over 4 megapixels is
        // drawn smaller), then each block pixel takes the one pixel at its cell's centre: never an average. Noir judges a
        // picture by the colours its pixels take (ink, ring, levels); an averaged crop turns thin dark lettering on white
        // into a grey smear (the r55 Mac gates and Nike's band).
        double fit = fmin(1.0, sqrt(4000000.0 / fmax(1.0, cr.size.width * cr.size.height)));
        long mw = lround(cr.size.width * fit), mh = lround(cr.size.height * fit);
        if (mw < tw) mw = tw;
        if (mh < th) mh = th;
        NSMutableData *big = [NSMutableData dataWithLength:(NSUInteger)(mw * mh * 4)];
        NSMutableData *buf = [NSMutableData dataWithLength:(NSUInteger)(tw * th * 4)];
        CGContextRef ctx = space ? CGBitmapContextCreate(big.mutableBytes, (size_t)mw, (size_t)mh, 8, (size_t)(mw * 4), space, (CGBitmapInfo)kCGImageAlphaPremultipliedLast | (CGBitmapInfo)kCGBitmapByteOrder32Big) : NULL;
        if (ctx) {
            CGContextSetInterpolationQuality(ctx, kCGInterpolationNone);
            CGContextDrawImage(ctx, CGRectMake(0, 0, (CGFloat)mw, (CGFloat)mh), sub);
            CGContextRelease(ctx);
            const uint8_t *src = big.bytes; uint8_t *dst = buf.mutableBytes;
            for (long yy = 0; yy < th; yy++) {
                long sy0 = (long)(((double)yy + 0.5) * (double)mh / (double)th); if (sy0 >= mh) sy0 = mh - 1;
                for (long xx = 0; xx < tw; xx++) {
                    long sx0 = (long)(((double)xx + 0.5) * (double)mw / (double)tw); if (sx0 >= mw) sx0 = mw - 1;
                    memcpy(dst + (yy * tw + xx) * 4, src + (sy0 * mw + sx0) * 4, 4);
                }
            }
            [blocks addObject:[buf base64EncodedStringWithOptions:0]];
        } else [blocks addObject:[NSNull null]];
        CGImageRelease(sub);
    }
    if (space) CGColorSpaceRelease(space);
    return blocks;
}

static void NDScreenCapture(SFSafariPage *page, NSDictionary *info) {
    if (![info isKindOfClass:[NSDictionary class]] || !page) return;
    id cbid = info[@"callbackID"];
    NSArray *rects = [info[@"rects"] isKindOfClass:[NSArray class]] ? info[@"rects"] : @[];
    double vw = NDNum(info[@"vw"]), vh = NDNum(info[@"vh"]);
    if (!cbid) return;
    if (!rects.count || vw < 1 || vh < 1 || ![page respondsToSelector:@selector(getScreenshotOfVisibleAreaWithCompletionHandler:)]) {
        [page dispatchMessageToScriptWithName:@"noirScreenReply" userInfo:@{ @"callbackID": cbid, @"ok": @NO }];
        return;
    }
    [page getScreenshotOfVisibleAreaWithCompletionHandler:^(NSImage *image) {
        CGImageRef cg = image ? [image CGImageForProposedRect:NULL context:nil hints:nil] : NULL;
        if (cg) CGImageRetain(cg);
        dispatch_async(NDQueue(), ^{
            NSDictionary *r;
            if (cg) {
                NSArray *blocks = NDScreenBlocks(cg, rects, vw, vh);
                r = @{ @"callbackID": cbid, @"ok": @YES, @"blocks": blocks, @"iw": @(CGImageGetWidth(cg)), @"ih": @(CGImageGetHeight(cg)) };
                CGImageRelease(cg);
            } else r = @{ @"callbackID": cbid, @"ok": @NO };
            [page dispatchMessageToScriptWithName:@"noirScreenReply" userInfo:r];
        });
    }];
}

static BOOL NDIsOurs(id name) { return [name isKindOfClass:[NSString class]] && [name hasPrefix:@"noirDiag"]; }

// ---- popup: wrap the "noir" script message handler ------------------------------------------------------------
@interface NDPopupProxy : NSObject <WKScriptMessageHandler>
@property (nonatomic, strong) id<WKScriptMessageHandler> inner;
@end
@implementation NDPopupProxy
- (void)userContentController:(WKUserContentController *)ucc didReceiveScriptMessage:(WKScriptMessage *)m {
    NSDictionary *b = [m.body isKindOfClass:[NSDictionary class]] ? m.body : nil;
    if (b && NDIsOurs(b[@"name"])) {
        NSString *name = b[@"name"];
        NSDictionary *info = [b[@"userInfo"] isKindOfClass:[NSDictionary class]] ? b[@"userInfo"] : @{};
        WKWebView *wv = m.webView;
        id cb = info[@"cb"];
        dispatch_async(NDQueue(), ^{ NDReplyPopup(wv, cb, NDHandle(name, info)); });
        return;
    }
    [self.inner userContentController:ucc didReceiveScriptMessage:m];
}
@end

@interface NDPopupReplyProxy : NSObject <WKScriptMessageHandlerWithReply>
@property (nonatomic, strong) id<WKScriptMessageHandlerWithReply> inner;
@end
@implementation NDPopupReplyProxy
- (void)userContentController:(WKUserContentController *)ucc didReceiveScriptMessage:(WKScriptMessage *)m replyHandler:(void (^)(id _Nullable, NSString * _Nullable))replyHandler {
    NSDictionary *b = [m.body isKindOfClass:[NSDictionary class]] ? m.body : nil;
    if (b && NDIsOurs(b[@"name"])) {
        NSString *name = b[@"name"];
        NSDictionary *info = [b[@"userInfo"] isKindOfClass:[NSDictionary class]] ? b[@"userInfo"] : @{};
        WKWebView *wv = m.webView;
        id cb = info[@"cb"];
        dispatch_async(NDQueue(), ^{
            NSDictionary *r = NDHandle(name, info);
            NDReplyPopup(wv, cb, r);
            dispatch_async(dispatch_get_main_queue(), ^{ replyHandler(nil, nil); });
        });
        return;
    }
    [self.inner userContentController:ucc didReceiveScriptMessage:m replyHandler:replyHandler];
}
@end

static IMP gOrigAdd = NULL, gOrigAddReply = NULL;
static void ND_add(id self, SEL _cmd, id handler, NSString *name) {
    if ([name isEqualToString:@"noir"] && handler && ![handler isKindOfClass:[NDPopupProxy class]]) {
        NDPopupProxy *p = [NDPopupProxy new];
        p.inner = handler;
        handler = p;
    }
    ((void (*)(id, SEL, id, NSString *))gOrigAdd)(self, _cmd, handler, name);
}
static void ND_addReply(id self, SEL _cmd, id handler, WKContentWorld *world, NSString *name) {
    if ([name isEqualToString:@"noir"] && handler && ![handler isKindOfClass:[NDPopupReplyProxy class]]) {
        NDPopupReplyProxy *p = [NDPopupReplyProxy new];
        p.inner = handler;
        handler = p;
    }
    ((void (*)(id, SEL, id, WKContentWorld *, NSString *))gOrigAddReply)(self, _cmd, handler, world, name);
}

// ---- pages: wrap the Safari extension handler -------------------------------------------------------------------
static NSMutableDictionary *gOrigMsg;   // class name -> NSValue(IMP)

static void ND_msg(id self, SEL _cmd, NSString *name, SFSafariPage *page, NSDictionary *userInfo) {
    if ([name isKindOfClass:[NSString class]] && [name isEqualToString:@"noirScreenCapture"]) { NDScreenCapture(page, userInfo); return; }
    if (NDIsOurs(name)) {
        dispatch_async(NDQueue(), ^{
            NSDictionary *r = NDHandle(name, userInfo);
            if (r && page) [page dispatchMessageToScriptWithName:@"noirDiagReply" userInfo:r];
        });
        return;
    }
    IMP orig = NULL;
    for (Class c = object_getClass(self); c && !orig; c = class_getSuperclass(c)) {
        NSValue *v = gOrigMsg[NSStringFromClass(c)];
        if (v) orig = (IMP)[v pointerValue];
    }
    if (orig) ((void (*)(id, SEL, NSString *, SFSafariPage *, NSDictionary *))orig)(self, _cmd, name, page, userInfo);
}

static BOOL NDWrapHandlerClass(Class c) {
    SEL sel = @selector(messageReceivedWithName:fromPage:userInfo:);
    NSString *key = NSStringFromClass(c);
    if (gOrigMsg[key]) return YES;
    unsigned int n = 0;
    Method *ms = class_copyMethodList(c, &n);
    Method own = NULL;
    for (unsigned int i = 0; i < n; i++) if (method_getName(ms[i]) == sel) { own = ms[i]; break; }
    free(ms);
    if (own) {
        gOrigMsg[key] = [NSValue valueWithPointer:(const void *)method_setImplementation(own, (IMP)ND_msg)];
        return YES;
    }
    Method inh = class_getInstanceMethod(c, sel);
    if (class_addMethod(c, sel, (IMP)ND_msg, inh ? method_getTypeEncoding(inh) : "v@:@@@")) {
        if (inh) gOrigMsg[key] = [NSValue valueWithPointer:(const void *)method_getImplementation(inh)];
        return YES;
    }
    return NO;
}

static void NDInstall(void) {
    if (!gOrigMsg) gOrigMsg = [NSMutableDictionary dictionary];
    Class base = NSClassFromString(@"SFSafariExtensionHandler");
    NSUInteger wrapped = 0;
    // The extension's principal class (Info.plist NSExtension.NSExtensionPrincipalClass) is the handler Safari creates.
    // Wrap that one class only: wrapping two classes of one chain would loop if the subclass calls super.
    id ext = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"NSExtension"];
    id pcn = [ext isKindOfClass:[NSDictionary class]] ? ext[@"NSExtensionPrincipalClass"] : nil;
    Class principal = [pcn isKindOfClass:[NSString class]] ? NSClassFromString(pcn) : Nil;
    if (principal && base) {
        for (Class s = class_getSuperclass(principal); s; s = class_getSuperclass(s)) if (s == base) { if (NDWrapHandlerClass(principal)) wrapped++; break; }
    }
    if (!wrapped && gOrigMsg.count == 0 && base) {   // no principal class found: the direct subclasses of the handler base
        unsigned int count = 0;
        Class *all = objc_copyClassList(&count);
        for (unsigned int i = 0; i < count; i++) if (class_getSuperclass(all[i]) == base && NDWrapHandlerClass(all[i])) wrapped++;
        free(all);
    }
    static dispatch_once_t once;
    dispatch_once(&once, ^{
        Class ucc = [WKUserContentController class];
        Method m1 = class_getInstanceMethod(ucc, @selector(addScriptMessageHandler:name:));
        if (m1) gOrigAdd = method_setImplementation(m1, (IMP)ND_add);
        Method m2 = class_getInstanceMethod(ucc, @selector(addScriptMessageHandlerWithReply:contentWorld:name:));
        if (m2) gOrigAddReply = method_setImplementation(m2, (IMP)ND_addReply);
    });
    NSLog(@"NoirDiagStore: installed (extension handler classes wrapped: %lu)", (unsigned long)wrapped);
}

// Test entry point: one command with a JSON userInfo, answered as JSON (malloc'd; free with NoirDiagFree). The same
// NDHandle the extension uses, on the same queue.
__attribute__((visibility("default"))) char *NoirDiagHandleJSON(const char *name, const char *infoJSON) {
    @autoreleasepool {
        NSString *n = name ? [NSString stringWithUTF8String:name] : @"";
        NSDictionary *info = @{};
        if (infoJSON) {
            NSData *d = [[NSString stringWithUTF8String:infoJSON] dataUsingEncoding:NSUTF8StringEncoding];
            id o = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
            if ([o isKindOfClass:[NSDictionary class]]) info = o;
        }
        __block NSDictionary *r = nil;
        dispatch_sync(NDQueue(), ^{ r = NDHandle(n, info); });
        NSData *out = [NSJSONSerialization dataWithJSONObject:(r ?: @{}) options:0 error:nil];
        NSString *str = out ? [[NSString alloc] initWithData:out encoding:NSUTF8StringEncoding] : @"{}";
        return strdup([str UTF8String]);
    }
}
__attribute__((visibility("default"))) void NoirDiagFree(char *p) { free(p); }

// Test entry point (verify_all.py): the screen crop on an image file standing in for the screenshot.
__attribute__((visibility("default"))) char *NoirScreenBlocksJSON(const char *imagePath, const char *infoJSON) {
    @autoreleasepool {
        NSDictionary *info = @{};
        if (infoJSON) {
            NSData *d = [[NSString stringWithUTF8String:infoJSON] dataUsingEncoding:NSUTF8StringEncoding];
            id o = d ? [NSJSONSerialization JSONObjectWithData:d options:0 error:nil] : nil;
            if ([o isKindOfClass:[NSDictionary class]]) info = o;
        }
        NSImage *img = imagePath ? [[NSImage alloc] initWithContentsOfFile:[NSString stringWithUTF8String:imagePath]] : nil;
        CGImageRef cg = img ? [img CGImageForProposedRect:NULL context:nil hints:nil] : NULL;
        NSArray *rects = [info[@"rects"] isKindOfClass:[NSArray class]] ? info[@"rects"] : @[];
        NSArray *blocks = NDScreenBlocks(cg, rects, NDNum(info[@"vw"]), NDNum(info[@"vh"]));
        NSDictionary *r = @{ @"ok": @(cg != NULL), @"blocks": blocks, @"iw": @(cg ? CGImageGetWidth(cg) : 0), @"ih": @(cg ? CGImageGetHeight(cg) : 0) };
        NSData *out = [NSJSONSerialization dataWithJSONObject:r options:0 error:nil];
        NSString *str = out ? [[NSString alloc] initWithData:out encoding:NSUTF8StringEncoding] : @"{}";
        return strdup([str UTF8String]);
    }
}

__attribute__((constructor)) static void NDInit(void) {
    // Only inside the Safari App Extension. The extension's own classes are registered once its image is initialised,
    // after this library's: install on the main queue (the extension's run loop starts before any message arrives),
    // and again a moment later in case a handler class was loaded lazily.
    NSString *bid = [[NSBundle mainBundle] bundleIdentifier] ?: @"";
    if (![bid hasSuffix:@"Mac-Extension"]) return;
    dispatch_async(dispatch_get_main_queue(), ^{ NDInstall(); });
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(2 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{ NDInstall(); });
}
