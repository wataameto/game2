// --- Cache Buster Fallback Script ---
// This script runs if the user's browser is still holding a cached index.html
// that references the old 'app.js' file. It forces a complete reload
// with a unique time-based cache buster to guarantee the latest assets are loaded.

console.warn("[PuniPuni] Cached app.js detected! Forcing reload with a fresh cache buster...");

// 強制的にキャッシュバスターURLに転送し、最新の index.html と app_heavy.js を読み込ませる
const targetVersion = "v1_4_5_ice";
const currentSearch = window.location.search;

if (!currentSearch.includes(targetVersion)) {
  const separator = currentSearch ? "&" : "?";
  // クエリの重複を防ぎつつタイムスタンプを付与
  const cleanPath = window.location.pathname;
  window.location.replace(cleanPath + "?" + "v=" + targetVersion + "&t=" + Date.now());
} else {
  // すでにURLは最新だが、何らかの理由で古いapp.jsが実行されている場合は、サービスワーカーやキャッシュの完全クリーンアップを試みつつリロード
  if (window.caches) {
    caches.keys().then(names => {
      for (let name of names) caches.delete(name);
    });
  }
  // ハードリロードを試みる
  setTimeout(() => {
    window.location.reload(true);
  }, 100);
}
