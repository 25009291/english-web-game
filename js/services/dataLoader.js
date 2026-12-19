let manifestCache = null;
let cosmeticsCache = null;
const cityCache = new Map();

async function fetchJson(relativePath) {
  const response = await fetch(relativePath, { cache: 'no-cache' });
  if (!response.ok) {
    throw new Error(`Không thể tải dữ liệu (${response.status}): ${relativePath}`);
  }
  return response.json();
}

export async function loadManifest() {
  if (manifestCache) return manifestCache;
  manifestCache = await fetchJson('./data/manifest.json');
  return manifestCache;
}

export async function loadCosmetics() {
  if (cosmeticsCache) return cosmeticsCache;
  cosmeticsCache = await fetchJson('./data/cosmetics.json');
  return cosmeticsCache;
}

export async function loadCity(cityId) {
  if (cityCache.has(cityId)) {
    return cityCache.get(cityId);
  }

  const manifest = await loadManifest();
  const cityMeta = manifest?.cities?.find((c) => c.cityId === cityId);
  if (!cityMeta || cityMeta.available !== true || !cityMeta.dataPath) {
    throw new Error(`Thành phố "${cityId}" hiện chưa khả dụng hoặc đang chuẩn bị ra mắt.`);
  }

  const cityPack = await fetchJson(cityMeta.dataPath);
  cityCache.set(cityId, cityPack);
  return cityPack;
}

export async function loadAvailableCities() {
  const manifest = await loadManifest();
  const availableMetas = (manifest?.cities ?? []).filter(
    (c) => c.available === true && typeof c.dataPath === 'string' && c.dataPath.length > 0
  );
  return Promise.all(availableMetas.map((meta) => loadCity(meta.cityId)));
}
