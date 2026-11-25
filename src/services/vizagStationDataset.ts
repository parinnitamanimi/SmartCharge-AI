import rawVizagRecords from '../data/vizagStations.json';
import { EVProfile } from '../types';
import { calculateHaversineDistance } from './recommendationEngine';

export interface RawVizagExcelRecord {
  operator?: string;
  ownership?: string;
  district?: string;
  locality?: string;
  address?: string;
  latitude?: number | string;
  longitude?: number | string;
  charger_type?: string;
  charger_rating_kw?: number | string;
  connector_count?: number | string;
  source?: string;
}

export type CompatibilityStatus =
  | 'compatible'
  | 'partial_or_unknown'
  | 'incompatible'
  | 'profile_missing';

export interface ConnectorCompatibilityResult {
  status: CompatibilityStatus;
  label: string;
  reason: string;
}

export interface VizagChargingStation {
  stationId: string;
  name: string;
  operator: string;
  ownership: string;
  district: string;
  locality: string;
  address: string;
  latitude: number;
  longitude: number;
  chargerType: string;
  chargerRatingKw: number | null;
  connectorCount: number | null;
  source: string;
  availabilityStatus: string; // Always "Not Available" since official dataset has no live status
  tariffStatus: string; // Always "Not Available" since official dataset has no tariff
  distanceKm: number | null;
  compatibility: ConnectorCompatibilityResult;
  recommendationScore: number;
  recommendationReason: string;
}

function cleanText(val: unknown): string {
  if (typeof val !== 'string') {
    if (typeof val === 'number' && Number.isFinite(val)) return String(val);
    return 'Not Available';
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : 'Not Available';
}

function parsePositiveNumber(val: unknown): number | null {
  const num = typeof val === 'number' ? val : Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function buildStationDisplayName(
  operator: string,
  locality: string,
  address: string,
  district: string
): string {
  const shortAddr = address !== 'Not Available' ? address.split(',')[0].trim() : '';
  if (
    locality !== 'Not Available' &&
    locality.toLowerCase() !== district.toLowerCase()
  ) {
    return `${operator} — ${locality}`;
  }
  if (shortAddr) {
    return `${operator} — ${shortAddr}`;
  }
  return `${operator} (${district})`;
}

/**
 * Loads, validates, and deduplicates the official Visakhapatnam Excel dataset
 * (`Visakhapatnam_EV_Charging_Stations_Official_Sources.xlsx`, sheet: `Vizag Stations`).
 */
export function loadOfficialVizagStations(): Omit<
  VizagChargingStation,
  'distanceKm' | 'compatibility' | 'recommendationScore' | 'recommendationReason'
>[] {
  const records = rawVizagRecords as RawVizagExcelRecord[];
  const seenKeys = new Set<string>();
  const validated: Omit<
    VizagChargingStation,
    'distanceKm' | 'compatibility' | 'recommendationScore' | 'recommendationReason'
  >[] = [];

  records.forEach((rec, index) => {
    const lat = Number(rec.latitude);
    const lon = Number(rec.longitude);

    // Ensure coordinates are valid finite geographic values
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      (lat === 0 && lon === 0)
    ) {
      return;
    }

    const operator = cleanText(rec.operator);
    const ownership = cleanText(rec.ownership);
    const district = cleanText(rec.district);
    const locality = cleanText(rec.locality);
    const address = cleanText(rec.address);
    const chargerType = cleanText(rec.charger_type);
    const chargerRatingKw = parsePositiveNumber(rec.charger_rating_kw);
    const connectorCount = parsePositiveNumber(rec.connector_count);
    const source = cleanText(rec.source);

    // Avoid exact duplicate station + connector entries
    const dedupKey = `${operator}|${address}|${lat.toFixed(6)}|${lon.toFixed(6)}|${chargerType}`.toLowerCase();
    if (seenKeys.has(dedupKey)) {
      return;
    }
    seenKeys.add(dedupKey);

    validated.push({
      stationId: `vizag-${String(index + 1).padStart(2, '0')}`,
      name: buildStationDisplayName(operator, locality, address, district),
      operator,
      ownership,
      district,
      locality,
      address,
      latitude: lat,
      longitude: lon,
      chargerType,
      chargerRatingKw,
      connectorCount,
      source,
      availabilityStatus: 'Not Available',
      tariffStatus: 'Not Available',
    });
  });

  return validated;
}

/**
 * Evaluates connector compatibility between a Visakhapatnam dataset station
 * and the user's configured EV Profile.
 */
export function evaluateConnectorCompatibility(
  chargerType: string,
  chargerRatingKw: number | null,
  evProfile: EVProfile | null
): ConnectorCompatibilityResult {
  if (!evProfile) {
    return {
      status: 'profile_missing',
      label: 'EV Profile Not Set',
      reason: 'Configure your EV profile to check connector compatibility.',
    };
  }

  const ct = chargerType.toLowerCase();
  const kwText = chargerRatingKw !== null ? `${chargerRatingKw} kW` : 'unspecified power';
  const evType = evProfile.chargerType;
  const isEvDC = evType === 'DC Fast' || evType === 'DC Ultra Fast';
  const isEvAC = evType === 'AC Fast' || evType === 'AC Slow';

  // 1. Light EV proprietary DC (Ather LEV DC Charge Point - 3.3 kW)
  if (ct.includes('lev dc')) {
    if (evProfile.batteryCapacity <= 10) {
      return {
        status: 'compatible',
        label: 'Compatible (LEV)',
        reason: `LEV DC Charge Point (${kwText}) matches a light EV battery profile.`,
      };
    }
    return {
      status: 'incompatible',
      label: 'Incompatible (LEV Only)',
      reason: `LEV DC Charge Point (${kwText}) is built for light 2W/3W EVs and is incompatible with standard 4W ${evType} ports.`,
    };
  }

  // 2. Unspecified "EVCS" from HPCL official list
  if (ct === 'evcs') {
    return {
      status: 'partial_or_unknown',
      label: 'Unknown Connector',
      reason: `Official dataset lists generic "EVCS" (${kwText}) without plug details. Verify CCS2/Type-2 connector on-site.`,
    };
  }

  // 3. Standard CCS / CCS-II / CCS-II + CHAdeMO
  if (ct.includes('ccs')) {
    if (isEvDC) {
      return {
        status: 'compatible',
        label: 'Compatible',
        reason: `${chargerType} (${kwText}) directly supports your ${evType} vehicle profile.`,
      };
    }
    return {
      status: 'incompatible',
      label: 'Incompatible (DC Only)',
      reason: `${chargerType} delivers DC charging (${kwText}), whereas your EV profile specifies ${evType}.`,
    };
  }

  // 4. Bharat DC-001 (15 kW low-voltage DC)
  if (ct.includes('bharat dc')) {
    if (evType === 'DC Fast') {
      return {
        status: 'partial_or_unknown',
        label: 'Partially Compatible',
        reason: `Bharat DC-001 (${kwText}) uses GB/T low-voltage DC; verify vehicle plug support vs CCS2.`,
      };
    }
    return {
      status: 'incompatible',
      label: 'Incompatible',
      reason: `Bharat DC-001 (${kwText}) does not match your ${evType} profile.`,
    };
  }

  // 5. Type-II AC
  if (ct.includes('type-ii ac') || ct.includes('type 2')) {
    if (isEvAC) {
      return {
        status: 'compatible',
        label: 'Compatible',
        reason: `Type-II AC (${kwText}) matches your EV's ${evType} onboard AC port.`,
      };
    }
    return {
      status: 'partial_or_unknown',
      label: 'Partially Compatible (AC)',
      reason: `Type-II AC (${kwText}) works via your EV's onboard AC charger, though slower than ${evType}.`,
    };
  }

  // 6. Bharat AC / Bharat AC-001
  if (ct.includes('bharat ac')) {
    if (evType === 'AC Slow') {
      return {
        status: 'compatible',
        label: 'Compatible',
        reason: `${chargerType} (${kwText}) matches your AC Slow vehicle profile.`,
      };
    }
    if (evType === 'AC Fast') {
      return {
        status: 'partial_or_unknown',
        label: 'Partially Compatible',
        reason: `${chargerType} (${kwText}) provides slower AC output and may require an IEC 60309 adapter.`,
      };
    }
    return {
      status: 'partial_or_unknown',
      label: 'Partially Compatible (Slow AC)',
      reason: `${chargerType} (${kwText}) is a slow AC socket; significantly slower than ${evType}.`,
    };
  }

  return {
    status: 'partial_or_unknown',
    label: 'Unknown Connector',
    reason: `Connector "${chargerType}" requires on-site verification against your ${evType} profile.`,
  };
}

/**
 * Scores and ranks the official Visakhapatnam stations based strictly on:
 * - Geographical distance (Haversine) when GPS is available
 * - Connector compatibility with user's EV profile
 * - Charging power (kW)
 * - Connector count in dataset
 *
 * Does NOT invent live availability, wait time, or pricing.
 */
export function evaluateAndRankVizagStations(
  baseStations: ReturnType<typeof loadOfficialVizagStations>,
  options: {
    userCoords: { lat: number; lon: number } | null;
    evProfile: EVProfile | null;
  }
): VizagChargingStation[] {
  const { userCoords, evProfile } = options;

  const enriched = baseStations.map((st) => {
    const distanceKm = userCoords
      ? calculateHaversineDistance(userCoords.lat, userCoords.lon, st.latitude, st.longitude)
      : null;

    const compatibility = evaluateConnectorCompatibility(
      st.chargerType,
      st.chargerRatingKw,
      evProfile
    );

    const compatScore =
      compatibility.status === 'compatible'
        ? 1.0
        : compatibility.status === 'partial_or_unknown'
        ? 0.55
        : compatibility.status === 'profile_missing'
        ? 0.5
        : 0.05;

    const powerKw = st.chargerRatingKw ?? 0;
    const powerScore = Math.max(0, Math.min(1, powerKw / 120));
    const connectorScore = Math.max(0, Math.min(1, (st.connectorCount ?? 1) / 2));

    // Distance score (only when user GPS coordinates are known; 0..30 km scale)
    const distScore =
      distanceKm !== null ? Math.max(0, Math.min(1, 1 - distanceKm / 30)) : 0.5;

    const rawOverall =
      distanceKm !== null
        ? 0.40 * compatScore + 0.35 * distScore + 0.20 * powerScore + 0.05 * connectorScore
        : 0.55 * compatScore + 0.35 * powerScore + 0.10 * connectorScore;

    const recommendationScore = Math.round(rawOverall * 100);

    const parts: string[] = [];
    if (compatibility.status === 'compatible') {
      parts.push(`compatible ${st.chargerType}`);
    } else if (compatibility.status === 'partial_or_unknown') {
      parts.push(`${compatibility.label.toLowerCase()} (${st.chargerType})`);
    } else if (compatibility.status === 'incompatible') {
      parts.push(`incompatible connector (${st.chargerType})`);
    }
    if (st.chargerRatingKw !== null) {
      parts.push(`${st.chargerRatingKw} kW`);
    }
    if (distanceKm !== null) {
      parts.push(`${distanceKm} km away`);
    }
    if ((st.connectorCount ?? 0) > 1) {
      parts.push(`${st.connectorCount} connectors`);
    }

    const recommendationReason =
      compatibility.status === 'incompatible'
        ? `Not recommended for your EV: ${compatibility.reason}`
        : `Rated ${recommendationScore}/100 based on ${parts.join(', ')} (${st.source}).`;

    return {
      ...st,
      distanceKm,
      compatibility,
      recommendationScore,
      recommendationReason,
    };
  });

  // Default order: nearest first when GPS is detected, otherwise recommendation score desc
  return enriched.sort((a, b) => {
    if (a.distanceKm !== null && b.distanceKm !== null) {
      return a.distanceKm - b.distanceKm;
    }
    return b.recommendationScore - a.recommendationScore;
  });
}
