/* ============================================================
   MASTERING AUDIO IA — Service Worker
   Objectif : l'app fonctionne SANS Internet une fois visitée.

   Stratégie choisie (importante) :
   - La PAGE (index.html) : RÉSEAU D'ABORD, cache en secours.
     -> quand vous êtes connecté, vous voyez TOUJOURS la dernière version
        mise en ligne (pas de « j'ai téléversé mais je vois l'ancienne »).
     -> hors ligne, la dernière version visitée s'ouvre quand même.
   - Les FICHIERS FIXES (image, encodeur MP3, icônes) : CACHE D'ABORD.
     -> chargement instantané, y compris hors ligne.

   Aucune donnée audio n'est mise en cache : la musique de l'utilisateur
   ne quitte jamais son appareil et n'est jamais stockée ici.
   ============================================================ */

const CACHE = "mastering-audio-ia-v3";

const ASSETS = [
  "./",
  "./index.html",
  "./guide.html",
  "./globe.png",
  "./lame.min.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-180.png"
];

/* Installation : on met les fichiers de base en cache.
   Un fichier manquant ne doit pas faire échouer toute l'installation. */
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE).then(cache =>
      Promise.all(ASSETS.map(url =>
        cache.add(url).catch(() => null)   // on ignore silencieusement les absents
      ))
    ).then(() => self.skipWaiting())
  );
});

/* Activation : on supprime les caches des anciennes versions. */
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.url.indexOf("swprobe") !== -1){ event.respondWith(new Response("SW_HANDLER_ACTIF")); return; }
  if (req.mode === "navigate"){ /* marqueur */ }
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // rien d'externe (l'app est locale)

  const isPage = req.mode === "navigate" ||
                 url.pathname.endsWith("/") ||
                 url.pathname.endsWith("index.html");

  if (isPage){
    // RÉSEAU D'ABORD, avec un paramètre anti-cache : la dernière version
    // mise en ligne s'affiche toujours dès qu'il y a du réseau.
    const fresh = url.origin + url.pathname + (url.search ? url.search + "&" : "?") + "_sw=" + Date.now();
    event.respondWith(
      fetch(fresh, { cache: "no-store", credentials: "same-origin" }).then(res => {
        if (res && res.ok){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put("./index.html", copy)).catch(() => {});
        }
        return res;
      }).catch(() =>
        caches.match("./index.html").then(r => r || caches.match("./"))
      )
    );
    return;
  }

  // CACHE D'ABORD pour les fichiers fixes
  event.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.status === 200 && res.type === "basic"){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => hit);
    })
  );
});

/* Permet à la page de demander une mise à jour immédiate. */
self.addEventListener("message", event => {
  if (event.data === "skipWaiting") self.skipWaiting();
});
