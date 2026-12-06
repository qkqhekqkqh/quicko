"use strict";
const prefix = "qr-file-v1-" + new URL(self.registration.scope).pathname + "-";
const key = prefix + "2";
const files = ["index.html", "jsQR.js", "protocol.js", "app.js", "app.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(key).then(c => c.addAll(files))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(keys =>
  Promise.all(keys.filter(k => k.startsWith(prefix) && k !== key).map(k => caches.delete(k)))
).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.open(key).then(c => c.match("index.html"))));
  } else if (files.some(f => e.request.url === new URL(f, self.registration.scope).href)) {
    e.respondWith(caches.open(key).then(c => c.match(e.request)).then(res => res || fetch(e.request)));
  }
});
