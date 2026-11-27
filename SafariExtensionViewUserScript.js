const safari = {
    self: {
        _eventListeners: new Map(),
        _multiListeners: new Map(),
        addEventListener(name, handler) {
            if (!this._multiListeners.has(name)) {
                this._multiListeners.set(name, []);
            }
            const list = this._multiListeners.get(name);
            if (!list.includes(handler)) list.push(handler);
            const self = this;
            this._eventListeners.set(name, function(event) {
                const handlers = self._multiListeners.get(name) || [];
                for (let i = 0; i < handlers.length; i++) {
                    try { handlers[i](event); } catch (_) {}
                }
            });
        },
        isPopup: true
    },
    extension: {
        baseURI: 'popup://',
        dispatchMessage(name, userInfo) {
            if (window.webkit?.messageHandlers?.noir) {
                window.webkit.messageHandlers.noir.postMessage({
                    "name": name,
                    "userInfo": userInfo
                });
            }
        }
    }
};
