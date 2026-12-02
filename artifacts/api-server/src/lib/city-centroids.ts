import centers from "./indonesia-city-centroids.json";

// Public-domain gazetteer, Natural Earth populated places (105 Indonesian places).
// Source: github.com/nvkelso/natural-earth-vector, ne_10m_populated_places_simple.
// These are settlement centers, NEVER GPS coordinates or inferred user locations.
const normalize = (name: string) => name.toLowerCase().replace(/^(kota|city of)\s+/, "").replace(/[^a-z0-9]/g, "");
const places = new Map(Object.entries(centers).map(([name, point]) => [normalize(name), point]));
const aliases: Record<string, string> = {
  yogyakarta: "jogjakarta", ujungpandang: "makassar", palangkaraya: "palangkaraya",
  tanjungpinang: "tanjungpinang", bandaaceh: "bandaaceh",
};

export function cityCentroid(city: string): { latitude: number | null; longitude: number | null } {
  const key = normalize(city);
  const point = places.get(key) ?? places.get(aliases[key]);
  return point ? { latitude: point[1], longitude: point[0] } : { latitude: null, longitude: null };
}
