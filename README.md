# SmartCharge AI – Intelligent EV Charging Scheduler

**An academic final-year Computer Science / AI-ML capstone project**  
Based on the research paper: *"Smart EV Charging Scheduler using Machine Learning"* (Proceedings of the 8th International Conference on Inventive Material Science and Applications - ICIMA-2026, IEEE Xplore).

---

## 1. Project Objective & Problem Statement

### Objective
To transform the research concepts of AI-driven electric vehicle charging scheduling, peak-demand reduction, and battery health preservation into a complete, full-stack, production-grade web application.

### Problem Statement
Uncontrolled EV charging causes severe strain on electrical grids during peak evening hours, heightening fossil-fuel dependency, inflating electricity costs, and accelerating battery degradation. By scheduling EV charging during low-demand periods with abundant renewable generation, charging costs decrease, grid stability is preserved, and clean energy adoption is maximized.

---

## 2. Key Features

- **Driver & Admin Authentication:** Role-based access control (RBAC) via Firebase Authentication.
- **EV Battery Telemetry & Profiles:** Usable capacity (kWh), real-time State of Charge (SOC %), target SOC %, maximum ingestion rates, and departure deadlines.
- **Interactive GPS Station Locator:** Integrated with Leaflet & OpenStreetMap (no paid Google Maps API required), dynamically computing distances using the Haversine formula.
- **Transparent Multi-Objective Recommendation Engine:** Synthesizes distance, charger power, price, wait time, slot availability, and renewable share into an interpretable score.
- **Smart EV Charging Scheduler (Core Engine):** 24-hour rolling time slot optimization prioritizing low electricity tariffs, minimal grid load, high renewable penetration, and departure guarantees.
- **Software CC-CV Charging Simulation:** Faithfully simulates constant current and constant voltage curves (Figures 13, 14, 15 of the research paper) with live voltage, current, and power telemetry.
- **24-Hour Grid Analytics & Peak Shaving:** Compares uncontrolled immediate charging against smart scheduled charging to illustrate transformer relief and load shifting.
- **Charging Cost & Conversion Loss Calculator:** Accounts for inverter and AC/DC rectification losses across different charging levels.
- **Full Slot Reservation System:** Double-booking prevention, automated capacity updates, cancellation controls, and in-app notifications.
- **Administrative Operations Suite:** Station management (CRUD), driver directories, centralized reservation inspection, and one-click demo data generation.

---

## 3. Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React icons
- **Backend & Database:** Firebase Authentication, Cloud Firestore
- **Mapping & Geolocation:** Leaflet, OpenStreetMap, Browser Geolocation API
- **Data Visualization:** Recharts (Area, Line, Bar, and Pie telemetry charts)
- **Deployment Compatibility:** Firebase Hosting / Google Cloud Run

---

## 4. Firestore Database Structure

```
users/{uid}
  - uid: string
  - name: string
  - email: string
  - phone: string
  - role: "user" | "admin"
  - evId: string
  - createdAt: timestamp

evProfiles/{evId}
  - evId: string
  - userId: string
  - vehicleName: string
  - batteryCapacity: number (kWh)
  - currentSOC: number (0-100)
  - targetSOC: number (0-100)
  - maxChargingPower: number (kW)
  - chargerType: "AC Slow" | "AC Fast" | "DC Fast" | "DC Ultra Fast"
  - batteryVoltage: number (V)
  - requiredDepartureTime: string (HH:mm)
  - chargingUrgency: "low" | "normal" | "high" | "urgent"

chargingStations/{stationId}
  - stationId: string
  - name: string
  - latitude: number
  - longitude: number
  - address: string
  - city: string
  - chargerTypes: array
  - totalSlots: number
  - availableSlots: number
  - chargingPower: number (kW)
  - pricePerKwh: number
  - renewablePercentage: number
  - status: "Available" | "Busy" | "Maintenance" | "Offline"

bookings/{bookingId}
  - bookingId: string
  - userId: string
  - stationId: string
  - date: string (YYYY-MM-DD)
  - startTime: string (HH:mm)
  - endTime: string (HH:mm)
  - estimatedEnergy: number
  - estimatedCost: number
  - status: "Confirmed" | "Active" | "Completed" | "Cancelled"

chargingSessions/{sessionId}
  - sessionId: string
  - userId: string
  - stationName: string
  - energyConsumed: number
  - cost: number
  - initialSOC: number
  - finalSOC: number
  - isSimulation: boolean

notifications/{notificationId}
  - notificationId: string
  - userId: string
  - title: string
  - message: string
  - read: boolean
  - type: string

gridData/{recordId}
  - hour: number (0-23)
  - totalDemandMw: number
  - baseDemandMw: number
  - evDemandImmediateMw: number
  - evDemandSmartMw: number
  - solarMw: number
  - windMw: number
  - electricityPriceKwh: number
```

---

## 5. Smart Scheduling Logic

The scheduler calculates required energy:
$$\text{requiredEnergy} = \frac{\text{batteryCapacity} \times (\text{targetSOC} - \text{currentSOC})}{100}$$

Charging duration is computed factoring in inverter efficiency ($\eta \approx 0.92$):
$$\text{chargingDuration} = \frac{\text{requiredEnergy}}{\eta \times \text{effectivePower}}$$

Rolling hourly blocks are evaluated through multi-objective optimization:
$$\text{Score} = 0.30 \cdot S_{\text{price}} + 0.25 \cdot S_{\text{grid}} + 0.20 \cdot S_{\text{renewable}} + 0.15 \cdot S_{\text{station}} + 0.10 \cdot S_{\text{deadline}}$$

---

## 6. Software CC-CV Charging Simulation

During lithium-ion charging:
1. **Constant Current (CC Phase, SOC $\le$ 80%):** Ingestion current is clamped at its maximum safe limit while cell potential rises steadily.
2. **Constant Voltage (CV Phase, SOC > 80%):** Cell potential is clamped at the float saturation limit while charging current decays exponentially until the target SOC is reached.

---

## 7. Limitations & Future Enhancements

- **Hardware Interfacing:** The current implementation is a software simulation and decision-support web platform. Future versions can connect to physical chargers via OCPP 2.0.1 (Open Charge Point Protocol).
- **Dynamic Grid API:** Integrates simulated 24-hour load curves; live utility interconnects (e.g., CAISO or IEX APIs) can be plugged into the modular service architecture.
- **Machine Learning Microservice:** An external Python TensorFlow/PyTorch or Reinforcement Learning (PPO/DQN) model can replace the heuristic scheduler via the prediction API without altering the user interface.
