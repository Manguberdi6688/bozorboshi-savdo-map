import { describe, expect, it } from "vitest";
import { distanceText, durationText, osrmUrl, parseRoute } from "@/lib/route";

describe("yo'l ko'rsatish", () => {
  it("OSRM manzili: avval foydalanuvchi, keyin do'kon, lng,lat tartibida", () => {
    expect(osrmUrl({ lat: 41.47, lng: 60.78 }, { lat: 41.55, lng: 60.63 })).toBe(
      "https://router.project-osrm.org/route/v1/driving/60.78,41.47;60.63,41.55?overview=full&geometries=geojson",
    );
  });

  it("masofa kilometrda, vaqt daqiqada ko'rsatiladi", () => {
    expect(distanceText(14.5)).toBe("Masofa: 14.5 km");
    expect(durationText(22)).toBe("Vaqt: ~22 daqiqa");
    expect(durationText(0.2)).toBe("Vaqt: ~1 daqiqa");
  });

  it("OSRM javobidan metr va soniyani km va daqiqaga o'tkazadi, nuqtalarni lat,lng qiladi", () => {
    const route = parseRoute({
      routes: [{ distance: 14500, duration: 1320, geometry: { coordinates: [[60.78, 41.47], [60.7, 41.5], [60.63, 41.55]] } }],
    });
    expect(route).toEqual({ km: 14.5, minutes: 22, path: [[41.47, 60.78], [41.5, 60.7], [41.55, 60.63]] });
  });

  it("yo'l topilmagan javob null qaytaradi", () => {
    expect(parseRoute({ code: "NoRoute", routes: [] })).toBeNull();
    expect(parseRoute(null)).toBeNull();
    expect(parseRoute({ routes: [{ distance: 1, duration: 1, geometry: { coordinates: [[1, 2]] } }] })).toBeNull();
  });
});
