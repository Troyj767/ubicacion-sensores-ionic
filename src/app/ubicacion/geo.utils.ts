/** Radio medio de la Tierra en metros (usado por la fórmula de Haversine). */
export const RADIO_TIERRA_M = 6_371_000;

export interface Coordenada {
  lat: number;
  lng: number;
}

const aRadianes = (grados: number) => (grados * Math.PI) / 180;

/**
 * FÓRMULA DE HAVERSINE
 * Distancia en metros sobre la superficie de una esfera entre dos coordenadas:
 *   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
 *   d = 2 · R · atan2(√a, √(1−a))
 */
export function haversine(a: Coordenada, b: Coordenada): number {
  const dLat = aRadianes(b.lat - a.lat);
  const dLng = aRadianes(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aRadianes(a.lat)) * Math.cos(aRadianes(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RADIO_TIERRA_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Geofencing: ¿el punto está dentro del círculo (centro, radio en metros)? */
export function dentroDelRadio(punto: Coordenada, centro: Coordenada, radioM: number): boolean {
  return haversine(punto, centro) <= radioM;
}

/** Formatea metros como «85 m» o «1,24 km». */
export function formatoDistancia(metros: number): string {
  return metros < 1000
    ? `${Math.round(metros)} m`
    : `${(metros / 1000).toFixed(2).replace('.', ',')} km`;
}
