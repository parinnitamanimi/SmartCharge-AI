import { collection, getDocs, doc, writeBatch, query, limit } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { ChargingStation, GridHourRecord } from '../types';

export const INITIAL_DEMO_STATIONS: Omit<ChargingStation, 'distanceKm'>[] = [
  {
    stationId: 'station-01',
    name: 'SmartCharge Central Plaza',
    latitude: 12.9716,
    longitude: 77.5946,
    address: 'Tech Boulevard, Central Business District',
    city: 'Bengaluru',
    chargerTypes: ['DC Fast', 'DC Ultra Fast', 'AC Fast'],
    totalSlots: 8,
    availableSlots: 4,
    chargingPower: 120,
    pricePerKwh: 12.5,
    rating: 4.8,
    operatingHours: '24/7',
    renewablePercentage: 65,
    estimatedWaitingTime: 5,
    status: 'Available',
    amenities: ['Coffee Lounge', 'Free Wi-Fi', 'Restrooms', 'EV Battery Health Diagnostics'],
    isDemo: true,
  },
  {
    stationId: 'station-02',
    name: 'GreenGrid EcoHub Terminal',
    latitude: 12.9854,
    longitude: 77.6050,
    address: 'Solar Expressway, Ring Road Junction',
    city: 'Bengaluru',
    chargerTypes: ['DC Ultra Fast', 'DC Fast'],
    totalSlots: 10,
    availableSlots: 6,
    chargingPower: 150,
    pricePerKwh: 11.0,
    rating: 4.9,
    operatingHours: '24/7',
    renewablePercentage: 88,
    estimatedWaitingTime: 2,
    status: 'Available',
    amenities: ['Solar Canopy', 'Cafeteria', 'Tyre Pressure Station', 'Touchless Payment'],
    isDemo: true,
  },
  {
    stationId: 'station-03',
    name: 'MetroLink Rapid Supercharger',
    latitude: 12.9352,
    longitude: 77.6245,
    address: 'Metro Hub Gate 3, Koramangala',
    city: 'Bengaluru',
    chargerTypes: ['DC Fast', 'AC Fast'],
    totalSlots: 6,
    availableSlots: 2,
    chargingPower: 60,
    pricePerKwh: 13.0,
    rating: 4.6,
    operatingHours: '06:00 - 23:00',
    renewablePercentage: 45,
    estimatedWaitingTime: 12,
    status: 'Busy',
    amenities: ['Restrooms', 'Snack Vending', 'Covered Parking'],
    isDemo: true,
  },
  {
    stationId: 'station-04',
    name: 'CyberGateway Smart Park',
    latitude: 12.9279,
    longitude: 77.6833,
    address: 'Outer Ring Road, Bellandur IT Corridor',
    city: 'Bengaluru',
    chargerTypes: ['DC Fast', 'AC Slow', 'AC Fast'],
    totalSlots: 12,
    availableSlots: 7,
    chargingPower: 90,
    pricePerKwh: 10.5,
    rating: 4.7,
    operatingHours: '24/7',
    renewablePercentage: 55,
    estimatedWaitingTime: 4,
    status: 'Available',
    amenities: ['Coworking Pods', 'EV Service Bay', 'Café', 'Automated Wheel Alignment'],
    isDemo: true,
  },
  {
    stationId: 'station-05',
    name: 'AeroPark HyperCharge Hub',
    latitude: 13.0358,
    longitude: 77.5970,
    address: 'Airport Link Expressway km 14',
    city: 'Bengaluru',
    chargerTypes: ['DC Ultra Fast'],
    totalSlots: 8,
    availableSlots: 5,
    chargingPower: 180,
    pricePerKwh: 14.0,
    rating: 4.9,
    operatingHours: '24/7',
    renewablePercentage: 72,
    estimatedWaitingTime: 0,
    status: 'Available',
    amenities: ['Executive Lounge', 'Flight Status Screen', 'Valet Parking', 'Fast Food'],
    isDemo: true,
  },
  {
    stationId: 'station-06',
    name: 'Westside Community EV Depo',
    latitude: 12.9601,
    longitude: 77.5385,
    address: 'Rajajinagar 1st Block, Near Mall',
    city: 'Bengaluru',
    chargerTypes: ['AC Slow', 'AC Fast'],
    totalSlots: 6,
    availableSlots: 3,
    chargingPower: 22,
    pricePerKwh: 8.5,
    rating: 4.3,
    operatingHours: '07:00 - 22:00',
    renewablePercentage: 40,
    estimatedWaitingTime: 15,
    status: 'Available',
    amenities: ['Shopping Access', 'Security Guards', 'Wheelchair Friendly'],
    isDemo: true,
  },
  {
    stationId: 'station-07',
    name: 'Silicon Valley Fleet Charging',
    latitude: 12.8452,
    longitude: 77.6602,
    address: 'Electronic City Phase 1, Gate 4',
    city: 'Bengaluru',
    chargerTypes: ['DC Fast', 'AC Fast'],
    totalSlots: 14,
    availableSlots: 8,
    chargingPower: 60,
    pricePerKwh: 9.8,
    rating: 4.5,
    operatingHours: '24/7',
    renewablePercentage: 58,
    estimatedWaitingTime: 6,
    status: 'Available',
    amenities: ['Resting Lounge', 'Canteen', 'Fleet Diagnostics'],
    isDemo: true,
  },
  {
    stationId: 'station-08',
    name: 'Northstar Renewable Charging Hub',
    latitude: 13.0827,
    longitude: 77.5912,
    address: 'Hebbal Flyover Junction, Service Road',
    city: 'Bengaluru',
    chargerTypes: ['DC Fast', 'DC Ultra Fast'],
    totalSlots: 8,
    availableSlots: 1,
    chargingPower: 100,
    pricePerKwh: 11.8,
    rating: 4.7,
    operatingHours: '24/7',
    renewablePercentage: 82,
    estimatedWaitingTime: 18,
    status: 'Busy',
    amenities: ['Solar Trees', 'Convenience Store', 'EV Cable Cleaners'],
    isDemo: true,
  },
];

export const INITIAL_GRID_24H_DATA: GridHourRecord[] = Array.from({ length: 24 }, (_, hour) => {
  // Peak demand hours in typical grid: 18:00 - 22:00 and 09:00 - 12:00
  // Solar peak: 10:00 - 16:00
  // Wind peak: evening and late night
  const isMorningPeak = hour >= 9 && hour <= 12;
  const isEveningPeak = hour >= 18 && hour <= 22;
  const isOffPeak = hour >= 23 || hour <= 6;

  let baseDemand = 260 + Math.sin((hour - 5) / 4) * 50;
  let evDemandImmediate = isEveningPeak ? 75 : isMorningPeak ? 45 : 15;
  let evDemandSmart = isOffPeak ? 65 : 10; // Shifted to off peak!

  let totalDemand = baseDemand + (isEveningPeak ? 90 : 35);
  let solar = hour >= 6 && hour <= 18 ? Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI) * 160) : 0;
  let wind = 40 + Math.sin(hour / 3) * 25;

  let tariff = isEveningPeak ? 15.2 : isOffPeak ? 7.6 : 10.4;
  let status: 'LOW DEMAND' | 'MODERATE DEMAND' | 'PEAK DEMAND' = isEveningPeak
    ? 'PEAK DEMAND'
    : isOffPeak
    ? 'LOW DEMAND'
    : 'MODERATE DEMAND';

  return {
    recordId: `hour-${hour.toString().padStart(2, '0')}`,
    hour,
    totalDemandMw: Number(totalDemand.toFixed(1)),
    baseDemandMw: Number(baseDemand.toFixed(1)),
    evDemandImmediateMw: Number(evDemandImmediate.toFixed(1)),
    evDemandSmartMw: Number(evDemandSmart.toFixed(1)),
    solarMw: Number(solar.toFixed(1)),
    windMw: Number(wind.toFixed(1)),
    electricityPriceKwh: tariff,
    gridStatus: status,
    updatedAt: new Date().toISOString(),
  };
});

/**
 * Initializes charging stations if collection is currently empty
 */
export async function seedStationsIfEmpty(): Promise<boolean> {
  try {
    const stationsCol = collection(db, 'chargingStations');
    const snap = await getDocs(query(stationsCol, limit(1)));
    if (!snap.empty) {
      return false; // already populated
    }

    const batch = writeBatch(db);
    INITIAL_DEMO_STATIONS.forEach((station) => {
      const docRef = doc(db, 'chargingStations', station.stationId);
      batch.set(docRef, station);
    });

    await batch.commit();
    console.log('Seeded demo charging stations successfully.');
    return true;
  } catch (err) {
    console.warn('Note on seeding charging stations (using in-memory fallback if unauthenticated):', err);
    return false;
  }
}

/**
 * Seeds grid 24h demand profile if collection is empty
 */
export async function seedGridDataIfEmpty(): Promise<boolean> {
  try {
    const gridCol = collection(db, 'gridData');
    const snap = await getDocs(query(gridCol, limit(1)));
    if (!snap.empty) {
      return false;
    }

    const batch = writeBatch(db);
    INITIAL_GRID_24H_DATA.forEach((rec) => {
      const docRef = doc(db, 'gridData', rec.recordId);
      batch.set(docRef, rec);
    });

    await batch.commit();
    return true;
  } catch (err) {
    console.warn('Note on seeding grid data (using in-memory fallback if unauthenticated):', err);
    return false;
  }
}

/**
 * Admin Comprehensive Demo Data Generator
 * Seeds 8 stations, 24-hr grid data, 10 demo users, 20 bookings, and charging sessions.
 */
export async function generateFullAdminDemoDataset(): Promise<{ success: boolean; message: string }> {
  try {
    const batch = writeBatch(db);

    // 1. Stations
    INITIAL_DEMO_STATIONS.forEach((st) => {
      batch.set(doc(db, 'chargingStations', st.stationId), st);
    });

    // 2. Grid Data
    INITIAL_GRID_24H_DATA.forEach((gr) => {
      batch.set(doc(db, 'gridData', gr.recordId), gr);
    });

    // 3. Demo Users
    const demoNames = [
      'Aarav Sharma', 'Priya Patel', 'Rohan Verma', 'Ananya Iyer', 'Vikram Singh',
      'Neha Reddy', 'Rahul Gupta', 'Meera Nair', 'Aditya Joshi', 'Kavita Menon'
    ];

    demoNames.forEach((name, idx) => {
      const uid = `demo-user-${idx + 1}`;
      const userRef = doc(db, 'users', uid);
      batch.set(userRef, {
        uid,
        name,
        email: `demo.${name.toLowerCase().replace(' ', '.')}@smartcharge.ai`,
        phone: `+91 98765 432${idx.toString().padStart(2, '0')}`,
        role: 'user',
        createdAt: new Date(Date.now() - (idx + 1) * 86400000 * 3).toISOString(),
        photoURL: '',
        evId: `ev-${uid}`,
        isDemo: true,
      });

      // Corresponding EV Profile
      const evRef = doc(db, 'evProfiles', `ev-${uid}`);
      batch.set(evRef, {
        evId: `ev-${uid}`,
        userId: uid,
        vehicleName: ['Tata Nexon EV Max', 'MG ZS EV', 'Hyundai Ioniq 5', 'Mahindra XUV400', 'BYD Atto 3'][idx % 5],
        batteryCapacity: [40.5, 50.3, 72.6, 39.4, 60.5][idx % 5],
        currentSOC: 25 + (idx * 5) % 60,
        targetSOC: 90,
        maxChargingPower: [50, 60, 150, 50, 80][idx % 5],
        chargerType: ['DC Fast', 'DC Fast', 'DC Ultra Fast', 'DC Fast', 'DC Fast'][idx % 5],
        batteryVoltage: 400,
        preferredChargingTime: '22:00',
        requiredDepartureTime: '07:30',
        chargingUrgency: ['normal', 'high', 'urgent', 'low', 'normal'][idx % 5],
        updatedAt: new Date().toISOString(),
        isDemo: true,
      });
    });

    // 4. Demo Bookings (20 realistic bookings)
    const bookingStatuses = ['Confirmed', 'Active', 'Completed', 'Cancelled', 'Confirmed'];
    for (let i = 0; i < 20; i++) {
      const bId = `booking-demo-${i + 1}`;
      const userIdx = i % demoNames.length;
      const stationIdx = i % INITIAL_DEMO_STATIONS.length;
      const station = INITIAL_DEMO_STATIONS[stationIdx];
      const status = bookingStatuses[i % bookingStatuses.length];

      batch.set(doc(db, 'bookings', bId), {
        bookingId: bId,
        userId: `demo-user-${userIdx + 1}`,
        userName: demoNames[userIdx],
        userEmail: `demo.${demoNames[userIdx].toLowerCase().replace(' ', '.')}@smartcharge.ai`,
        evId: `ev-demo-user-${userIdx + 1}`,
        stationId: station.stationId,
        stationName: station.name,
        chargerType: station.chargerTypes[0],
        date: new Date(Date.now() + (i > 10 ? 86400000 : -86400000)).toISOString().split('T')[0],
        startTime: `${(10 + (i % 12)).toString().padStart(2, '0')}:00`,
        endTime: `${(12 + (i % 12)).toString().padStart(2, '0')}:00`,
        estimatedEnergy: 24.5 + (i % 15),
        estimatedCost: Math.round((24.5 + (i % 15)) * station.pricePerKwh),
        status,
        createdAt: new Date(Date.now() - (20 - i) * 3600000).toISOString(),
        isDemo: true,
      });
    }

    // 5. Demo Charging Sessions
    for (let s = 0; s < 15; s++) {
      const sId = `session-demo-${s + 1}`;
      const userIdx = s % demoNames.length;
      const station = INITIAL_DEMO_STATIONS[s % INITIAL_DEMO_STATIONS.length];
      const energy = Number((18.5 + (s * 2.3) % 25).toFixed(1));
      const cost = Number((energy * station.pricePerKwh).toFixed(2));

      batch.set(doc(db, 'chargingSessions', sId), {
        sessionId: sId,
        userId: `demo-user-${userIdx + 1}`,
        evId: `ev-demo-user-${userIdx + 1}`,
        stationId: station.stationId,
        stationName: station.name,
        startTime: new Date(Date.now() - (s + 1) * 86400000).toISOString(),
        endTime: new Date(Date.now() - (s + 1) * 86400000 + 7200000).toISOString(),
        initialSOC: 22,
        finalSOC: 88,
        energyConsumed: energy,
        cost,
        chargerType: station.chargerTypes[0],
        isSimulation: false,
        createdAt: new Date(Date.now() - (s + 1) * 86400000).toISOString(),
        isDemo: true,
      });
    }

    await batch.commit();
    return { success: true, message: 'Successfully seeded 8 stations, 10 users, 20 bookings, and sessions!' };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'demo_data_batch');
    return { success: false, message: 'Failed to seed dataset' };
  }
}
