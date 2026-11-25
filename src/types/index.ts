export type UserRole = 'user' | 'admin';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  createdAt: string;
  photoURL?: string;
  evId?: string;
}

export type ChargerType = 'AC Slow' | 'AC Fast' | 'DC Fast' | 'DC Ultra Fast';
export type ChargingUrgency = 'low' | 'normal' | 'high' | 'urgent';

export interface EVProfile {
  evId: string;
  userId: string;
  vehicleName: string;
  batteryCapacity: number; // in kWh
  currentSOC: number; // percentage 0-100
  targetSOC: number; // percentage 0-100
  maxChargingPower: number; // in kW
  chargerType: ChargerType;
  batteryVoltage: number; // in Volts (e.g., 400V or 800V)
  preferredChargingTime?: string; // e.g. "22:00"
  requiredDepartureTime?: string; // e.g. "07:00"
  chargingUrgency: ChargingUrgency;
  updatedAt: string;
}

export type StationStatus = 'Available' | 'Busy' | 'Maintenance' | 'Offline';

export interface ChargingStation {
  stationId: string;
  name: string;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  chargerTypes: ChargerType[];
  totalSlots: number;
  availableSlots: number;
  chargingPower: number; // in kW
  pricePerKwh: number; // in local currency (₹ or $)
  rating: number;
  operatingHours: string;
  renewablePercentage: number; // 0 - 100%
  estimatedWaitingTime: number; // in minutes
  status: StationStatus;
  amenities: string[];
  isDemo?: boolean;
  distanceKm?: number; // calculated dynamically via Haversine
  recommendationScore?: number;
  recommendationReason?: string;
}

export type BookingStatus = 'Pending' | 'Confirmed' | 'Active' | 'Completed' | 'Cancelled';

export interface Booking {
  bookingId: string;
  userId: string;
  userName: string;
  userEmail: string;
  evId?: string;
  stationId: string;
  stationName: string;
  chargerType: ChargerType;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  estimatedEnergy: number; // in kWh
  estimatedCost: number;
  status: BookingStatus;
  createdAt: string;
}

export interface ChargingSession {
  sessionId: string;
  userId: string;
  evId?: string;
  stationId: string;
  stationName: string;
  startTime: string;
  endTime: string;
  initialSOC: number;
  finalSOC: number;
  energyConsumed: number; // kWh
  cost: number;
  chargerType: ChargerType;
  isSimulation?: boolean;
  createdAt: string;
}

export type NotificationType = 'info' | 'success' | 'warning' | 'schedule';

export interface AppNotification {
  notificationId: string;
  userId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: string;
}

export interface GridHourRecord {
  recordId: string;
  hour: number; // 0 to 23
  totalDemandMw: number;
  baseDemandMw: number;
  evDemandImmediateMw: number;
  evDemandSmartMw: number;
  solarMw: number;
  windMw: number;
  electricityPriceKwh: number; // e.g. ₹ per kWh
  gridStatus: 'LOW DEMAND' | 'MODERATE DEMAND' | 'PEAK DEMAND';
  updatedAt?: string;
}

export interface RecommendationBreakdown {
  station: ChargingStation;
  distanceKm: number;
  distanceScore: number;
  availabilityScore: number;
  priceScore: number;
  powerScore: number;
  renewableScore: number;
  waitingTimeScore: number;
  overallScore: number;
  reason: string;
}

export type LocationGroup =
  | 'Commercial CBD'
  | 'IT Corridor'
  | 'Transit & Airport'
  | 'Residential & Retail'
  | 'Highway & EcoHub';

export type MLModelType = 'random_forest' | 'xgboost';
export type MLExecutionMode = 'heuristic_fallback' | 'trained_api_connected';
export type PeriodClassification = 'PEAK (4 PM–9 PM)' | 'OFF-PEAK (12 AM–6 AM)' | 'STANDARD';

export interface RawChargingFeatures {
  stationId: string;
  stationName: string;
  locationGroup: LocationGroup;
  requestedEnergyKwh: number;
  chargingDurationHours: number;
  temperatureC: number;
  energyRatePerKwh: number;
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  month: number; // 1 - 12
  isWeekend: boolean;
  startHour: number;
  endHour: number;
  sessionOverlap: number;
  dailyStationSessions: number;
  totalSlots: number;
  stationPowerKw: number;
}

export interface EngineeredFeatures {
  hourSin: number;
  hourCos: number;
  tempDeviationFromOptimalC: number;
  thermalLossFactor: number;
  occupancyPressureRatio: number;
  isPeakWindow: boolean;
  isOffPeakWindow: boolean;
  peakSessionPressure: number;
  effectiveRatePerKw: number;
}

export interface MLPredictionResult {
  modelMode: MLExecutionMode;
  selectedModel: MLModelType;
  modelLabel: string;
  predictedStationUsagePct: number;
  predictedUsageLevel: 'Low' | 'Moderate' | 'High';
  predictedEnergyKwh: number;
  rawFeatures: RawChargingFeatures;
  engineeredFeatures: EngineeredFeatures;
  rfFallbackEstimate: {
    usagePct: number;
    energyKwh: number;
  };
  xgbFallbackEstimate: {
    usagePct: number;
    energyKwh: number;
  };
  disclaimer: string;
}

export interface StationLoadBalanceItem {
  stationId: string;
  stationName: string;
  locationGroup: LocationGroup;
  availableSlots: number;
  totalSlots: number;
  chargingPower: number;
  distanceKm?: number;
  currentOccupancyPct: number;
  predictedUsagePct: number;
  assignedSharePct: number;
  recommendedForBalancing: boolean;
}

export type ReschedulingStage =
  | 'Original Slot Accepted'
  | 'Shifted within ±2-Hour Window'
  | 'Shifted to Off-Peak Period (12 AM–6 AM)'
  | 'Balanced to Optimal Low-Stress Window';

export interface SmartScheduleSlot {
  hour: number;
  timeString: string;
  electricityPrice: number;
  gridLoadMw: number;
  gridStatus: 'LOW DEMAND' | 'MODERATE DEMAND' | 'PEAK DEMAND';
  renewablePercentage: number;
  stationAvailability: number;
  score: number;
  isRecommended: boolean;
  urgencyBoost: number;
  // Research paper extensions (optional for backwards compatibility)
  periodClassification?: PeriodClassification;
  predictedStationUsagePct?: number;
  predictedEnergyKwh?: number;
  estimatedGridDemandMw?: number;
  beforeSchedulingLoadMw?: number;
  afterSchedulingLoadMw?: number;
  exceedsPeakThreshold?: boolean;
  withinTwoHourWindow?: boolean;
  recommendedStatus?:
    | 'Recommended'
    | '±2h Candidate'
    | 'Off-Peak Optimal'
    | 'Peak Threshold Exceeded'
    | 'Available';
}

export interface ScheduleResearchSummary {
  requestedStartHour: number;
  requestedStartTime: string;
  peakThresholdMw: number;
  originalSlotGridDemandMw: number;
  exceededPeakThreshold: boolean;
  reschedulingStage: ReschedulingStage;
  reschedulingReason: string;
  beforePeakMw: number;
  afterPeakMw: number;
  peakLoadReductionMw: number;
  peakLoadReductionPct: number;
  offPeakEnergySharePct: number;
  mlPrediction: MLPredictionResult;
  stationLoadBalancing: StationLoadBalanceItem[];
  nearbyAlternativeStation?: {
    stationId: string;
    stationName: string;
    locationGroup: LocationGroup;
    availableSlots: number;
    predictedUsagePct: number;
    chargingPower: number;
    distanceKm?: number;
    reason: string;
  };
}

export interface GeneratedSchedule {
  recommendedStartTime: string;
  recommendedEndTime: string;
  chargingDurationHours: number;
  requiredEnergyKwh: number;
  estimatedCost: number;
  costSavingsPercent: number;
  gridCondition: string;
  renewableAvailability: string;
  reason: string;
  slots: SmartScheduleSlot[];
  immediateComparison: {
    startTime: string;
    endTime: string;
    estimatedCost: number;
    gridCondition: string;
  };
  researchSummary?: ScheduleResearchSummary;
}

