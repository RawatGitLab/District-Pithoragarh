export interface KeyPlace {
  id: string;
  rank: number;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  elevation: string;
  tehsil: string;
}

export const KEY_PLACES: KeyPlace[] = [
  {
    id: "kp-pithoragarh-hq",
    rank: 1,
    name: "Pithoragarh District HQ",
    subtitle: "Approximate location (city-level)",
    lat: 29.5829,
    lng: 80.2182,
    elevation: "1,645 m",
    tehsil: "Pithoragarh",
  },
  {
    id: "kp-munsyari",
    rank: 2,
    name: "Munsyari",
    subtitle: "Approximate location (city-level)",
    lat: 30.0668,
    lng: 80.2374,
    elevation: "2,200 m",
    tehsil: "Munsyari",
  },
  {
    id: "kp-dharchula",
    rank: 3,
    name: "Dharchula",
    subtitle: "Approximate location (city-level)",
    lat: 29.8473,
    lng: 80.538,
    elevation: "915 m",
    tehsil: "Dharchula",
  },
  {
    id: "kp-didihat",
    rank: 4,
    name: "Didihat",
    subtitle: "Approximate location (city-level)",
    lat: 29.8041,
    lng: 80.2442,
    elevation: "1,725 m",
    tehsil: "Didihat",
  },
  {
    id: "kp-gangolihat",
    rank: 5,
    name: "Gangolihat",
    subtitle: "Approximate location (city-level)",
    lat: 29.6562,
    lng: 80.0369,
    elevation: "1,760 m",
    tehsil: "Gangolihat",
  },
];

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}
