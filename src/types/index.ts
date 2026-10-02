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
}
