import {
  ChargingStation,
  EngineeredFeatures,
  EVProfile,
  LocationGroup,
  MLExecutionMode,
  MLModelType,
  MLPredictionResult,
  PeriodClassification,
  RawChargingFeatures,
} from '../types';

/**
 * Published results reported in the uploaded IEEE research paper:
 * "Towards Smart Charging Strategies: Using Machine Learning to Predict EV Charging Pattern via Smart Grid"
 * (Evaluated on the Palo Alto EV charging dataset with feature engineering and temperature features).
 *
 * IMPORTANT: These are reference benchmarks from the research paper, NOT live accuracy achieved
 * by client-side fallback calculations in this web application.
 */
export const PAPER_BENCHMARKS = {
  paperTitle:
    'Towards Smart Charging Strategies: Using Machine Learning to Predict EV Charging Pattern via Smart Grid',
  datasetName: 'City of Palo Alto EV Charging Dataset (with NOAA/Temperature & Feature Engineering)',
  randomForest: {
    label: 'Random Forest (RF)',
    stationUsageAccuracyPct: 87.25,
    energyConsumptionR2: 0.9995,
  },
  xgboost: {
    label: 'XGBoost',
    stationUsageAccuracyPct: 85.05,
    energyConsumptionR2: 0.9989,
  },
} as const;

export interface MLModelEndpointConfig {
  endpointUrl?: string;
  timeoutMs?: number;
}

/**
 * Classifies an hour (0-23) into the paper's Peak (4 PM–9 PM) and Off-Peak (12 AM–6 AM) periods.
 */
export function isPeakPeriodHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 16 && h < 21; // 16:00 (4 PM) to 21:00 (9 PM)
}

export function isOffPeakPeriodHour(hour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  return h >= 0 && h < 6; // 00:00 (12 AM) to 06:00 (6 AM)
}

export function classifyChargingPeriod(hour: number): PeriodClassification {
  if (isPeakPeriodHour(hour)) return 'PEAK (4 PM–9 PM)';
  if (isOffPeakPeriodHour(hour)) return 'OFF-PEAK (12 AM–6 AM)';
  return 'STANDARD';
}

/**
 * Maps a charging station into a spatial Location Group for multi-station grid load balancing.
 */
export function inferLocationGroup(station?: ChargingStation): LocationGroup {
  if (!station) return 'Commercial CBD';
  const haystack = `${station.name} ${station.address}`.toLowerCase();

  if (haystack.includes('airport') || haystack.includes('metro') || haystack.includes('transit')) {
    return 'Transit & Airport';
  }
  if (
    haystack.includes('it corridor') ||
    haystack.includes('tech') ||
    haystack.includes('silicon') ||
    haystack.includes('cyber')
  ) {
    return 'IT Corridor';
  }
  if (
    haystack.includes('expressway') ||
    haystack.includes('solar') ||
    haystack.includes('eco') ||
    haystack.includes('highway')
  ) {
    return 'Highway & EcoHub';
  }
  if (
    haystack.includes('mall') ||
    haystack.includes('community') ||
    haystack.includes('residential')
  ) {
    return 'Residential & Retail';
  }
  return 'Commercial CBD';
}

/**
 * Builds the 12+ raw input features required by the RF/XGBoost prediction contract.
 */
export function extractRawChargingFeatures(params: {
  station?: ChargingStation;
  evProfile: EVProfile;
  requestedEnergyKwh: number;
  chargingDurationHours: number;
  startHour: number;
  energyRatePerKwh: number;
  temperatureC?: number;
  date?: Date;
  sessionOverlapOverride?: number;
  dailySessionsOverride?: number;
}): RawChargingFeatures {
  const {
    station,
    evProfile,
    requestedEnergyKwh,
    chargingDurationHours,
    startHour,
    energyRatePerKwh,
    temperatureC = 26,
    date = new Date(),
    sessionOverlapOverride,
    dailySessionsOverride,
  } = params;

  const totalSlots = station?.totalSlots || 8;
  const availableSlots = station?.availableSlots ?? 4;
  const occupiedNow = Math.max(0, totalSlots - availableSlots);
  const dayOfWeek = date.getDay(); // 0=Sun..6=Sat
  const month = date.getMonth() + 1; // 1..12
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

  const normalizedStart = ((startHour % 24) + 24) % 24;
  const endHour = (normalizedStart + Math.max(1, Math.ceil(chargingDurationHours))) % 24;

  // Estimate hourly session overlap from station occupancy + time-of-day curve
  const hourOverlapFactor = isPeakPeriodHour(normalizedStart)
    ? 1.35
    : isOffPeakPeriodHour(normalizedStart)
    ? 0.45
    : 0.9;
  const estimatedOverlap =
    sessionOverlapOverride ??
    Math.min(totalSlots, Math.max(1, Math.round((occupiedNow + 1) * hourOverlapFactor)));

  const locationGroup = inferLocationGroup(station);
  const groupSessionBaseline: Record<LocationGroup, number> = {
    'Commercial CBD': 28,
    'IT Corridor': 32,
    'Transit & Airport': 26,
    'Residential & Retail': 18,
    'Highway & EcoHub': 24,
  };

  const dailyStationSessions =
    dailySessionsOverride ??
    Math.round(
      groupSessionBaseline[locationGroup] * (isWeekend ? 0.85 : 1.08) + occupiedNow * 1.5
    );

  return {
    stationId: station?.stationId || 'default-station',
    stationName: station?.name || 'Primary Charging Hub',
    locationGroup,
    requestedEnergyKwh: Number(requestedEnergyKwh.toFixed(2)),
    chargingDurationHours: Number(chargingDurationHours.toFixed(2)),
    temperatureC: Number(temperatureC.toFixed(1)),
    energyRatePerKwh: Number(energyRatePerKwh.toFixed(2)),
    dayOfWeek,
    month,
    isWeekend,
    startHour: normalizedStart,
    endHour,
    sessionOverlap: estimatedOverlap,
    dailyStationSessions,
    totalSlots,
    stationPowerKw: station?.chargingPower || evProfile.maxChargingPower || 50,
  };
}

/**
 * Applies feature engineering transformations described in the paper:
 * - Cyclical temporal encoding (sin/cos of startHour)
 * - Temperature deviation & battery thermal loss factor
 * - Station occupancy pressure ratio & peak session interaction
 * - Energy rate per kW normalization
 */
export function engineerChargingFeatures(raw: RawChargingFeatures): EngineeredFeatures {
  const angle = (2 * Math.PI * raw.startHour) / 24;
  const hourSin = Number(Math.sin(angle).toFixed(4));
  const hourCos = Number(Math.cos(angle).toFixed(4));

  // Optimal Li-ion ambient charging window ~22°C; deviations add thermal conditioning overhead
  const tempDeviationFromOptimalC = Number(Math.abs(raw.temperatureC - 22).toFixed(1));
  const thermalLossFactor = Number(
    (1 + Math.min(0.14, tempDeviationFromOptimalC * 0.0045)).toFixed(4)
  );

  const occupancyPressureRatio = Number(
    Math.min(1, raw.sessionOverlap / Math.max(1, raw.totalSlots)).toFixed(3)
  );

  const isPeakWindow = isPeakPeriodHour(raw.startHour);
  const isOffPeakWindow = isOffPeakPeriodHour(raw.startHour);

  const peakSessionPressure = Number(
    (
      occupancyPressureRatio *
      (isPeakWindow ? 1.45 : isOffPeakWindow ? 0.55 : 1.0) *
      (raw.dailyStationSessions / 30)
    ).toFixed(3)
  );

  const effectiveRatePerKw = Number(
    (raw.energyRatePerKwh / Math.max(1, raw.stationPowerKw)).toFixed(4)
  );

  return {
    hourSin,
    hourCos,
    tempDeviationFromOptimalC,
    thermalLossFactor,
    occupancyPressureRatio,
    isPeakWindow,
    isOffPeakWindow,
    peakSessionPressure,
    effectiveRatePerKw,
  };
}

/**
 * Transparent physics-informed fallback estimator used when no trained RF/XGBoost model
 * artifact or external ML inference API is connected.
 *
 * Explicitly does NOT claim to be trained Random Forest or XGBoost inference.
 */
export function predictChargingPatternFallback(
  raw: RawChargingFeatures,
  selectedModel: MLModelType = 'random_forest'
): MLPredictionResult {
  const engineered = engineerChargingFeatures(raw);

  // Location group diurnal multiplier
  const groupPeakBias: Record<LocationGroup, number> = {
    'Commercial CBD': raw.isWeekend ? 0.78 : 1.08,
    'IT Corridor': raw.isWeekend ? 0.62 : 1.15,
    'Transit & Airport': 1.05,
    'Residential & Retail': raw.isWeekend ? 1.12 : 0.92,
    'Highway & EcoHub': raw.isWeekend ? 1.15 : 0.95,
  };

  // Diurnal station usage baseline (0-100%) peaking 4 PM–9 PM and dipping 12 AM–6 AM
  let timeUsageBase = 48;
  if (engineered.isPeakWindow) {
    timeUsageBase = 76;
  } else if (engineered.isOffPeakWindow) {
    timeUsageBase = 22;
  } else if (raw.startHour >= 9 && raw.startHour <= 13) {
    timeUsageBase = 62;
  }

  const occupancyComponent = engineered.occupancyPressureRatio * 24;
  const sessionVolumeComponent = Math.min(14, (raw.dailyStationSessions / 40) * 14);
  const tempUsageDelta = Math.min(6, engineered.tempDeviationFromOptimalC * 0.25);

  const baseUsagePct = Math.max(
    8,
    Math.min(
      98,
      (timeUsageBase * 0.68 + occupancyComponent + sessionVolumeComponent + tempUsageDelta) *
        groupPeakBias[raw.locationGroup]
    )
  );

  // Energy consumption prediction (kWh) incorporating battery thermal conditioning & inverter efficiency
  const inverterEfficiency = 0.92;
  const basePredictedEnergy =
    (raw.requestedEnergyKwh / inverterEfficiency) * engineered.thermalLossFactor;

  // Deterministic variation between RF-slot & XGBoost-slot fallback estimates
  const rfUsagePct = Math.round(Math.max(5, Math.min(99, baseUsagePct)));
  const xgbUsagePct = Math.round(
    Math.max(5, Math.min(99, baseUsagePct + (engineered.isPeakWindow ? 2.2 : -1.4)))
  );

  const rfEnergyKwh = Number(basePredictedEnergy.toFixed(2));
  const xgbEnergyKwh = Number((basePredictedEnergy * 1.006).toFixed(2));

  const activeUsagePct = selectedModel === 'random_forest' ? rfUsagePct : xgbUsagePct;
  const activeEnergyKwh = selectedModel === 'random_forest' ? rfEnergyKwh : xgbEnergyKwh;

  const predictedUsageLevel: 'Low' | 'Moderate' | 'High' =
    activeUsagePct >= 70 ? 'High' : activeUsagePct >= 40 ? 'Moderate' : 'Low';

  return {
    modelMode: 'heuristic_fallback',
    selectedModel,
    modelLabel:
      selectedModel === 'random_forest'
        ? 'Random Forest Adapter (Fallback Heuristic Mode)'
        : 'XGBoost Adapter (Fallback Heuristic Mode)',
    predictedStationUsagePct: activeUsagePct,
    predictedUsageLevel,
    predictedEnergyKwh: activeEnergyKwh,
    rawFeatures: raw,
    engineeredFeatures: engineered,
    rfFallbackEstimate: {
      usagePct: rfUsagePct,
      energyKwh: rfEnergyKwh,
    },
    xgbFallbackEstimate: {
      usagePct: xgbUsagePct,
      energyKwh: xgbEnergyKwh,
    },
    disclaimer:
      'Demonstration fallback estimate using deterministic feature engineering & battery physics. Trained Palo Alto Random Forest / XGBoost model artifacts are not loaded in this browser session.',
  };
}

/**
 * Ready-to-use ML Integration Hook for connecting an external trained Python FastAPI / ONNX
 * Random Forest or XGBoost service (configured via VITE_ML_INFERENCE_URL or custom URL).
 * Falls back cleanly to `predictChargingPatternFallback` if no trained endpoint is active.
 */
export async function predictWithTrainedModelAPI(
  raw: RawChargingFeatures,
  selectedModel: MLModelType,
  config?: MLModelEndpointConfig
): Promise<MLPredictionResult> {
  const endpointUrl =
    config?.endpointUrl ||
    (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_ML_INFERENCE_URL;

  const fallback = predictChargingPatternFallback(raw, selectedModel);

  if (!endpointUrl) {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config?.timeoutMs || 3500);

    const response = await fetch(`${endpointUrl.replace(/\/$/, '')}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: selectedModel,
        rawFeatures: raw,
        engineeredFeatures: fallback.engineeredFeatures,
      }),
    });

    clearTimeout(timer);

    if (!response.ok) {
      return fallback;
    }

    const data = (await response.json()) as {
      predictedStationUsagePct?: number;
      predictedEnergyKwh?: number;
      rfEstimate?: { usagePct: number; energyKwh: number };
      xgbEstimate?: { usagePct: number; energyKwh: number };
    };

    if (
      typeof data.predictedStationUsagePct !== 'number' ||
      typeof data.predictedEnergyKwh !== 'number'
    ) {
      return fallback;
    }

    const usagePct = Math.round(Math.max(0, Math.min(100, data.predictedStationUsagePct)));
    const mode: MLExecutionMode = 'trained_api_connected';

    return {
      ...fallback,
      modelMode: mode,
      modelLabel:
        selectedModel === 'random_forest'
          ? 'Random Forest (Trained Inference API Connected)'
          : 'XGBoost (Trained Inference API Connected)',
      predictedStationUsagePct: usagePct,
      predictedUsageLevel: usagePct >= 70 ? 'High' : usagePct >= 40 ? 'Moderate' : 'Low',
      predictedEnergyKwh: Number(data.predictedEnergyKwh.toFixed(2)),
      rfFallbackEstimate: data.rfEstimate || fallback.rfFallbackEstimate,
      xgbFallbackEstimate: data.xgbEstimate || fallback.xgbFallbackEstimate,
      disclaimer: 'Live prediction returned from connected trained ML inference endpoint.',
    };
  } catch {
    return fallback;
  }
}
