// BazaarHub Nepal - app.js
// Main app logic is embedded safely inside index.html.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
