// BazaarHub Nepal - app.js (v21)
// Standalone core logic lives inside index.html for fast single-file PWA loading.
// This helper registers the service worker and exposes basic version metadata.
(function () {
  "use strict";
  window.BH_APP_INFO = {
    name: "BazaarHub Nepal",
    version: "v21",
    cacheVersion: "bazaarhub-nepal-v21",
    liveUrl: "https://bijayadhikari010.github.io/BazaarHub/",
    features: [
      "website-and-app-mode",
      "google-sign-in",
      "firestore-ads-and-chats",
      "firebase-storage-photo-upload",
      "live-weather-open-meteo",
      "bikram-sambat-clock",
      "referral-preview-and-auto-fill",
      "saved-searches-and-recent-ads"
    ]
  };

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    });
  }
})();
