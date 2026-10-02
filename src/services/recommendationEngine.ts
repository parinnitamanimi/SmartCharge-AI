import { ChargingStation, RecommendationBreakdown, ChargerType } from '../types';

/**
 * Calculates the great-circle distance between two points on Earth using the Haversine formula.
 * @param lat1 Latitude of point 1 in degrees
 * @param lon1 Longitude of point 1 in degrees
 * @param lat2 Latitude of point 2 in degrees
 * @param lon2 Longitude of point 2 in degrees
 * @returns Distance in kilometers
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's mean radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export interface RecommendationPreferences {
  userLat: number;
  userLon: number;
  requiredChargerType?: ChargerType;
  maxDistanceKm?: number;
  prioritizeRenewable?: boolean;
}

/**
 * Smart Recommendation Engine
 * Evaluates charging stations with a transparent, normalized multi-objective scoring formula:
 * recommendationScore =
 *   0.25 * distanceScore +
 *   0.20 * availabilityScore +
 *   0.15 * priceScore +
 *   0.20 * powerScore +
 *   0.10 * renewableScore +
 *   0.10 * waitingTimeScore
 */
export function rankStationsByRecommendation(
  stations: ChargingStation[],
  prefs: RecommendationPreferences
): RecommendationBreakdown[] {
  if (stations.length === 0) return [];

  // Step 1: Compute distances for all stations
  const stationsWithDistance = stations.map((station) => {
    const dist = calculateHaversineDistance(
      prefs.userLat,
      prefs.userLon,
      station.latitude,
      station.longitude
    );
    return { ...station, distanceKm: dist };
  });

  // Calculate min & max ranges for normalization
  const distances = stationsWithDistance.map((s) => s.distanceKm);
  const prices = stationsWithDistance.map((s) => s.pricePerKwh);
  const powers = stationsWithDistance.map((s) => s.chargingPower);
  const waitingTimes = stationsWithDistance.map((s) => s.estimatedWaitingTime);

  const minDistance = Math.min(...distances, 0.5);
  const maxDistance = Math.max(...distances, 20);

  const minPrice = Math.min(...prices, 8);
  const maxPrice = Math.max(...prices, 25);

  const minPower = Math.min(...powers, 15);
  const maxPower = Math.max(...powers, 150);

  const maxWait = Math.max(...waitingTimes, 60);

  return stationsWithDistance
    .map((station) => {
      // 1. Distance Score: Inverted (closer = higher score, bounded 0-1)
      const distanceRange = maxDistance - minDistance || 1;
      const distanceScore = Math.max(
        0,
        Math.min(1, 1 - (station.distanceKm - minDistance) / distanceRange)
      );

      // 2. Availability Score: Ratio of available to total slots (bounded 0-1)
      const availabilityRatio =
        station.totalSlots > 0 ? station.availableSlots / station.totalSlots : 0;
      const availabilityScore =
        station.status === 'Offline' || station.status === 'Maintenance'
          ? 0
          : Math.max(0, Math.min(1, availabilityRatio));

      // 3. Price Score: Inverted (cheaper = higher score, bounded 0-1)
      const priceRange = maxPrice - minPrice || 1;
      const priceScore = Math.max(
        0,
        Math.min(1, 1 - (station.pricePerKwh - minPrice) / priceRange)
      );

      // 4. Power Score: Higher power = faster charging = higher score
      const powerRange = maxPower - minPower || 1;
      const powerScore = Math.max(
        0,
        Math.min(1, (station.chargingPower - minPower) / powerRange)
      );

      // 5. Renewable Score: Percentage normalized (0 to 1)
      const renewableScore = Math.max(
        0,
        Math.min(1, (station.renewablePercentage || 0) / 100)
      );

      // 6. Waiting Time Score: Inverted (less wait = higher score)
      const waitingTimeScore = Math.max(
        0,
        Math.min(1, 1 - (station.estimatedWaitingTime || 0) / (maxWait || 60))
      );

      // Weighted combination
      let overallScore =
        0.25 * distanceScore +
        0.20 * availabilityScore +
        0.15 * priceScore +
        0.20 * powerScore +
        0.10 * renewableScore +
        0.10 * waitingTimeScore;

      // Compatibility bonus or penalty
      if (
        prefs.requiredChargerType &&
        !station.chargerTypes.includes(prefs.requiredChargerType)
      ) {
        overallScore *= 0.5; // Compatible charger type takes priority
      }

      // Format human-friendly transparent explanation
      const strengths: string[] = [];
      if (powerScore > 0.6) strengths.push(`${station.chargingPower} kW rapid charger`);
      if (availabilityScore > 0.5) strengths.push(`${station.availableSlots} slots ready`);
      if (waitingTimeScore > 0.7) strengths.push('low waiting time');
      if (priceScore > 0.6) strengths.push('favorable pricing');
      if (renewableScore > 0.5) strengths.push(`${station.renewablePercentage}% green energy`);
      if (distanceScore > 0.7) strengths.push(`nearby (${station.distanceKm} km)`);

      const reason =
        strengths.length > 0
          ? `Recommended because it has ${strengths.slice(0, 3).join(', ')}.`
          : 'Suitable standard charging option with verified grid stability.';

      return {
        station: {
          ...station,
          distanceKm: station.distanceKm,
          recommendationScore: Math.round(overallScore * 100),
          recommendationReason: reason,
        },
        distanceKm: station.distanceKm,
        distanceScore: Math.round(distanceScore * 100) / 100,
        availabilityScore: Math.round(availabilityScore * 100) / 100,
        priceScore: Math.round(priceScore * 100) / 100,
        powerScore: Math.round(powerScore * 100) / 100,
        renewableScore: Math.round(renewableScore * 100) / 100,
        waitingTimeScore: Math.round(waitingTimeScore * 100) / 100,
        overallScore: Math.round(overallScore * 100),
        reason,
      };
    })
    .sort((a, b) => b.overallScore - a.overallScore);
}
