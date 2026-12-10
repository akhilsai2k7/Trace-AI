import type { CampusLocation } from '../types/trace';

export const CAMPUS_LOCATIONS: CampusLocation[] = [
  {
    id: 'library',
    name: 'Central Library',
    zone: 'Academic Core',
    x: 42,
    y: 34,
    nearbyIds: ['main_entrance', 'laboratory', 'cafeteria'],
    securityDesk: 'Library Atrium Security Kiosk',
  },
  {
    id: 'cafeteria',
    name: 'Campus Cafeteria',
    zone: 'Student Commons',
    x: 62,
    y: 44,
    nearbyIds: ['library', 'auditorium', 'student_union'],
    securityDesk: 'Student Commons Desk',
  },
  {
    id: 'auditorium',
    name: 'Main Auditorium',
    zone: 'Arts & Lecture Wing',
    x: 78,
    y: 30,
    nearbyIds: ['cafeteria', 'main_entrance'],
    securityDesk: 'Auditorium Foyer Desk',
  },
  {
    id: 'main_entrance',
    name: 'Main Entrance',
    zone: 'North Plaza',
    x: 22,
    y: 26,
    nearbyIds: ['library', 'parking_area', 'auditorium'],
    securityDesk: 'North Gate Security Lodge',
  },
  {
    id: 'laboratory',
    name: 'Engineering Laboratory',
    zone: 'STEM Complex',
    x: 32,
    y: 62,
    nearbyIds: ['library', 'sports_ground'],
    securityDesk: 'STEM Reception Desk',
  },
  {
    id: 'sports_ground',
    name: 'Sports Ground',
    zone: 'Athletic Field',
    x: 56,
    y: 76,
    nearbyIds: ['laboratory', 'parking_area', 'cafeteria'],
    securityDesk: 'Athletics Pavilion Office',
  },
  {
    id: 'parking_area',
    name: 'West Parking Area',
    zone: 'Transit Perimeter',
    x: 16,
    y: 72,
    nearbyIds: ['main_entrance', 'sports_ground'],
    securityDesk: 'North Gate Security Lodge',
  },
];

export function resolveCampusLocation(raw: string): CampusLocation | undefined {
  const norm = raw.trim().toLowerCase();
  return CAMPUS_LOCATIONS.find(
    (loc) =>
      loc.id === norm ||
      loc.name.toLowerCase() === norm ||
      norm.includes(loc.name.toLowerCase()) ||
      norm.includes(loc.id.replace('_', ' '))
  );
}

export function calculateLocationCompatibility(locA: string, locB: string): {
  score: number;
  relation: 'exact' | 'adjacent' | 'campus_sector' | 'distant';
  reason: string;
} {
  const normA = locA.trim().toLowerCase();
  const normB = locB.trim().toLowerCase();

  if (!normA || !normB) {
    return { score: 30, relation: 'distant', reason: 'Insufficient location metadata.' };
  }

  const resolvedA = resolveCampusLocation(locA);
  const resolvedB = resolveCampusLocation(locB);

  if (normA === normB || (resolvedA && resolvedB && resolvedA.id === resolvedB.id)) {
    return {
      score: 98,
      relation: 'exact',
      reason: `Both reports pinpoint ${resolvedA?.name ?? locA}.`,
    };
  }

  if (resolvedA && resolvedB) {
    const isAdjacent =
      resolvedA.nearbyIds.includes(resolvedB.id) ||
      resolvedB.nearbyIds.includes(resolvedA.id);
    const dx = resolvedA.x - resolvedB.x;
    const dy = resolvedA.y - resolvedB.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (isAdjacent) {
      const score = Math.max(75, Math.min(90, Math.round(96 - dist * 0.4)));
      return {
        score,
        relation: 'adjacent',
        reason: `${resolvedA.name} and ${resolvedB.name} are adjacent campus zones (~${Math.round(dist * 7)}m walk).`,
      };
    }

    if (dist < 42) {
      const score = Math.max(55, Math.round(85 - dist * 0.6));
      return {
        score,
        relation: 'campus_sector',
        reason: `${resolvedA.name} and ${resolvedB.name} lie within medium walking range (~${Math.round(dist * 7)}m).`,
      };
    }

    return {
      score: Math.max(25, Math.round(65 - dist * 0.45)),
      relation: 'distant',
      reason: `${resolvedA.name} and ${resolvedB.name} are on opposite ends of campus.`,
    };
  }

  // Fallback token overlap if custom building name
  const tokensA = new Set(normA.split(/\W+/).filter((t) => t.length > 2));
  const tokensB = new Set(normB.split(/\W+/).filter((t) => t.length > 2));
  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  if (overlap > 0) {
    return {
      score: 78,
      relation: 'adjacent',
      reason: `Shared campus area reference (${locA} / ${locB}).`,
    };
  }

  return {
    score: 38,
    relation: 'distant',
    reason: `Reported across separate locations (${locA} vs ${locB}).`,
  };
}
