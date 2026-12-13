// Driving routes from the free public OSRM service. Pure helpers; the map draws the result.
export type LatLng = { lat: number; lng: number };
export type DrivingRoute = {
  /** Points along the roads, in drawing order. */
  path: [number, number][];
  km: number;
  minutes: number;
};

export function osrmUrl(from: LatLng, to: LatLng): string {
  return `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
}

/** Reads an OSRM answer; null when it holds no usable route. OSRM gives [lng, lat], the map wants [lat, lng]. */
export function parseRoute(body: unknown): DrivingRoute | null {
  if (body == null || typeof body !== "object") return null;
  const routes = (body as { routes?: unknown }).routes;
  const first: unknown = Array.isArray(routes) ? routes[0] : undefined;
  if (first == null || typeof first !== "object") return null;
  const { distance, duration, geometry } = first as { distance?: unknown; duration?: unknown; geometry?: { coordinates?: unknown } };
  const coords = geometry?.coordinates;
  if (typeof distance !== "number" || typeof duration !== "number" || !Array.isArray(coords)) return null;
  const path = coords.flatMap((p: unknown): [number, number][] => {
    if (!Array.isArray(p)) return [];
    const lng: unknown = p[0];
    const lat: unknown = p[1];
    return typeof lng === "number" && typeof lat === "number" ? [[lat, lng]] : [];
  });
  if (path.length < 2) return null;
  return { path, km: distance / 1000, minutes: duration / 60 };
}

/** "Masofa: 14.5 km" */
export function distanceText(km: number): string {
  return `Masofa: ${km.toFixed(1)} km`;
}

/** "Vaqt: ~22 daqiqa"; a route never shows as 0 minutes. */
export function durationText(minutes: number): string {
  return `Vaqt: ~${Math.max(1, Math.round(minutes))} daqiqa`;
}

export async function fetchDrivingRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<DrivingRoute | null> {
  const res = await fetch(osrmUrl(from, to), signal ? { signal } : {});
  if (!res.ok) return null;
  return parseRoute(await res.json());
}
