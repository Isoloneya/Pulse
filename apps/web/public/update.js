async function updatePulse() {
  if ("serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (registration?.active?.scriptURL === location.origin + "/ngsw-worker.js") {
      await registration.unregister();
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith("ngsw:/:")).map(key => caches.delete(key)));
    }
  }
  location.replace("/dashboard");
}
updatePulse().catch(() => {
  document.querySelector("p").textContent = "Немає зв’язку з сервером оновлень.";
});
