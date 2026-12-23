// Cada instalación completa ocupa su propia caché. El worker anterior sigue
// activo hasta cerrar todas sus ventanas, incluso si falla la descarga.
const root = self.registration.scope;
const prefix = "travelbook:" + root + ":";
const cacheName = prefix + "97abe37821234cc7";
const files = {"index.html":"sha256-36i3Ny0oWwlrEDCA7QL89D9b8ajEQVLyIl/vKdonJ6g=","journal.js":"sha256-TFfYp7sQyFFvB2QY6qFQR0npSHKeozd/fP2lxHI6KVw=","scrapbook.js":"sha256-56mQlguqQwYhKyus8caMvxuge7W3tBzRP1E+kaVelj8=","Caveat_400Regular.ttf":"sha256-Jx7nxKYLG+K6E6ZpkOdHXHbJgqxukGydslE5l2KC9rg=","Caveat_700Bold.ttf":"sha256-tCzHcvNSjZFQwp1gUeLtP9RyrU5YTHP+FQDuYo1rGsA=","OFL.txt":"sha256-H52B0JQnPYLziYoe6LWYpxfQUOy/X/e+3hBbcEiAFXs=","coast.webp":"sha256-AvV+VdERkI9uWu+Ru4rnTBXyOFNyMfIJ0bpCCh+6EEU=","style.css":"sha256-CYDQnMj4D1XhZZB/iIxAkFcVSJ2440yr0IPwenR92AQ=","manifest.webmanifest":"sha256-20OiCELJr/hIB0qsT7Crj5Zzjw++74kWVSg+fbHBV88=","compass-192.png":"sha256-r/C8Z/yx+Mz+VP2X3HzF6fFIwV2LAf3gyZrDd1s9NUQ=","compass-512.png":"sha256-hQVJ+r0sg8SUHvTVQymrjzLXgVVFdyHfxh9THeaW7G4=","identity.js":"sha256-w7eqkzG5tLiRH6DlXK1s4aeU0Ej18x6pW5FzUlQ6Z40=","ui.js":"sha256-0/8DRm5baLRn8eCUUQtC0Zbx0RkP/ZJjir1+6Rf7pyg=","main.js":"sha256-bxy+oEHKQtqeW/z+mZEUInu6t6BWE+mx2GNnDM1pQqc=","db.js":"sha256-Xe2VpB+XKnQuc8uJFlp4UQWJxZwJ1VGiDaWY9DoKaGI=","model.js":"sha256-bZETxKu43Www0Fn3QnuhTxfBlY/Wmt9aJPQrmpm9TpI=","editor.js":"sha256-d9zY7Z63LeJhZDUrvkJ+iE2E85NQ3D//9mk1jKkXjBc=","guide.js":"sha256-wbfedygqMxk2yTkohJQ+Gh0Oq/ocLgy4e4zc41PdSdU=","map.js":"sha256-gNFw0Z8JqLm0IqpoacO2tN3a3R1UtC6zy8AI/wwUC48=","personal.js":"sha256-1+H3zRiQN6TEqrxJaHF/J8+snTUGDWtInAVPnG73yvU=","files.js":"sha256-Iwkdu2k3Pkb9k1+98cPgdWtVjECfmOtvFugOud+Jov8=","incoming.js":"sha256-O9FZpkZ/9PJdQK3irbZh9/qS2uTsEq+KyRlfoOEetdo=","transfer.js":"sha256-mjpEy01typL9TMspLeBF06MB568TapBs1WuqQO8fIKk=","wiki.js":"sha256-MvxLUF3YfirWInyO95RSL6VoGSAd9wP7GCN8mXcpCZs="};
const integrity = new Map(
  Object.entries(files).map(([path, value]) => [new URL(path, root).href, value]),
);
const urls = [...integrity.keys()];
const asset = (url) =>
  new Request(url, { cache: "reload", redirect: "error", integrity: integrity.get(url) });
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.addAll(urls.map(asset));
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
const inbox = new Map();
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method === "POST" && req.url === root + "receive") {
    event.respondWith(
      (async () => {
        const id = event.resultingClientId;
        let result;
        try {
          if (Number(req.headers.get("content-length")) > 4300000) result = { error: "large" };
          else {
            const items = (await req.formData()).getAll("update");
            const file = items[0];
            result =
              items.length !== 1 || !(file instanceof File)
                ? { error: "share" }
                : file.size > 4194304
                  ? { error: "large" }
                  : { file };
          }
        } catch {
          result = { error: "share" };
        }
        if (id) {
          inbox.set(id, result);
          setTimeout(() => inbox.delete(id), 60000);
        }
        return Response.redirect(root + "?receive", 303);
      })(),
    );
    return;
  }
  if (req.method !== "GET") return;
  const url = [root, root + "index.html"].includes(req.url.split("?")[0])
    ? root + "index.html"
    : req.url;
  if (urls.includes(url))
    event.respondWith(
      caches.open(cacheName).then(async (c) => (await c.match(url)) || fetch(asset(url))),
    );
});
self.addEventListener("message", (event) => {
  if (event.data === "receive") {
    const id = event.source.id;
    event.source.postMessage(inbox.get(id) || { error: "share" });
    inbox.delete(id);
  }
  if (event.data === "check")
    event.waitUntil(
      (async () => {
        const cache = await caches.open(cacheName);
        const missing = [];
        for (const url of urls) if (!(await cache.match(url))) missing.push(url);
        try {
          if (missing.length) await cache.addAll(missing.map(asset));
          event.ports[0].postMessage(true);
        } catch {
          event.ports[0].postMessage(false);
        }
      })(),
    );
});
