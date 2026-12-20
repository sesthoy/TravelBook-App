// Cada instalación completa ocupa su propia caché. El worker anterior sigue
// activo hasta cerrar todas sus ventanas, incluso si falla la descarga.
const root = self.registration.scope;
const prefix = "travelbook:" + root + ":";
const cacheName = prefix + "8b4cecd6-d037-4c4a-b2b2-67fc6a13843d";
const files = {"index.html":"sha256-h8Out9/eTfzHGUj1nvT4VGV6Dh9MyBoQqbKfdptBy94=","journal.js":"sha256-Rcn1xRerlf9srLbnXKN9Nzof4moMYBQGv5xzRCzyaJM=","scrapbook.js":"sha256-56mQlguqQwYhKyus8caMvxuge7W3tBzRP1E+kaVelj8=","Caveat_400Regular.ttf":"sha256-Jx7nxKYLG+K6E6ZpkOdHXHbJgqxukGydslE5l2KC9rg=","Caveat_700Bold.ttf":"sha256-tCzHcvNSjZFQwp1gUeLtP9RyrU5YTHP+FQDuYo1rGsA=","OFL.txt":"sha256-H52B0JQnPYLziYoe6LWYpxfQUOy/X/e+3hBbcEiAFXs=","coast.webp":"sha256-AvV+VdERkI9uWu+Ru4rnTBXyOFNyMfIJ0bpCCh+6EEU=","style.css":"sha256-4xjvWLcEGAxBMA7nhX/5+xwbbdTNsYFcDRIHz6LFnuc=","manifest.webmanifest":"sha256-20OiCELJr/hIB0qsT7Crj5Zzjw++74kWVSg+fbHBV88=","compass-192.png":"sha256-r/C8Z/yx+Mz+VP2X3HzF6fFIwV2LAf3gyZrDd1s9NUQ=","compass-512.png":"sha256-hQVJ+r0sg8SUHvTVQymrjzLXgVVFdyHfxh9THeaW7G4=","identity.js":"sha256-s4nObD9sgauLhlBRh2o/1eTbKDyM6PoUfLX5MEDW0fs=","ui.js":"sha256-X0idEj9b0VpNFQsMYJu3mMmPzfNRIbufcrn7Yns506Y=","main.js":"sha256-5yq6eJ018iLXjlVNJoHFQBzecmPnnlXuIRgpzaD8hT8=","db.js":"sha256-63Qlt+e00E55Wz8mp/rc6yV2yN+IYC8/cdVTnwL7qGw=","model.js":"sha256-9eanpTqMPKW1zYz7BvLAMjLIeiReM9xpuTL1kKijPlc=","editor.js":"sha256-STOwGYAb/qsiQEZRDkze/qkn03Qk/E4T2+fUZ5zaJcY=","guide.js":"sha256-e4nUVwFoQ5w3UUA1eUTnrAQZuvAc4TCqhP/nX/TlOWM=","personal.js":"sha256-5GDijIftrGl6PFBlzBWTmc1sd6eVk8lTgbjl7dh8pOw=","book.js":"sha256-k/P7SDkeV/7SeGerbh99mw0la89oB6685pl2Px+YHYw=","files.js":"sha256-Iwkdu2k3Pkb9k1+98cPgdWtVjECfmOtvFugOud+Jov8=","transfer.js":"sha256-8cNWVP5hP+5TfBoS/y9yBzWVuuI4cgNcg2Dl/dqnXWw=","wiki.js":"sha256-h8x5YP/q65cbUK4b5UN5oeaZE6zHZjIDFk3NLEMKTng="};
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
        try {
          if (Number(req.headers.get("content-length")) > 4300000) throw Error();
          const file = (await req.formData()).get("update");
          if (file instanceof File && file.size <= 4194304 && event.resultingClientId) {
            const id = event.resultingClientId;
            inbox.set(id, file);
            setTimeout(() => inbox.delete(id), 60000);
          }
        } catch {}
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
    event.source.postMessage({ file: inbox.get(id) });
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
