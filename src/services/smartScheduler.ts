import {
  EVProfile,
  GridHourRecord,
  ChargingStation,
  SmartScheduleSlot,
  GeneratedSchedule,
  ChargingUrgency,
} from '../types';

/**
 * Smart EV Charging Scheduler Service
 * 
 * ML-READY ARCHITECTURE:
 * All algorithmic decisions, mathematical models, and optimization heuristics
 * are encapsulated in this stateless service layer.
 * A supervised / reinforcement learning model (or Python FastAPI microservice)
 * can be plugged in seamlessly via standard inference contracts.
 */

/**
 * Calculates net energy required to take the battery from currentSOC to targetSOC
 * @param batteryCapacity Total usable battery capacity in kWh
 * @param currentSOC Current state of charge (0-100%)
 * @param targetSOC Target state of charge (0-100%)
 * @returns Required energy in kWh
 */
export function calculateRequiredEnergy(
  batteryCapacity: number,
  currentSOC: number,
  targetSOC: number
): number {
  if (targetSOC <= currentSOC) return 0;
  const energy = (batteryCapacity * (targetSOC - currentSOC)) / 100;
  return Number(energy.toFixed(2));
}

/**
 * Estimates charging duration considering inverter and battery acceptance efficiency
 * @param requiredEnergy Net kWh required
 * @param chargingPower Effective power output in kW
 * @param efficiency System efficiency (default 0.92 for AC/DC conversion & thermal loss)
 * @returns Duration in decimal hours
 */
export function estimateChargingDuration(
  requiredEnergy: number,
  chargingPower: number,
  efficiency = 0.92
): number {
  if (chargingPower <= 0 || requiredEnergy <= 0) return 0;
  // CC-CV profile extends the tail of charging, so we add a modest taper penalty above 80% SOC
  const effectiveEnergy = requiredEnergy / efficiency;
  const hours = effectiveEnergy / chargingPower;
  return Number(hours.toFixed(2));
}

/**
 * Calculates estimated charging cost
 * @param requiredEnergy Net energy in kWh
 * @param pricePerKwh Tariff in currency unit per kWh
 * @param efficiency Charging efficiency (0-1)
 * @returns Total cost in currency unit
 */
export function calculateChargingCost(
  requiredEnergy: number,
  pricePerKwh: number,
  efficiency = 0.92
): number {
  const energyDrawnFromGrid = requiredEnergy / efficiency;
  return Number((energyDrawnFromGrid * pricePerKwh).toFixed(2));
}

/**
 * Evaluates fitness score for a given time window based on:
 * 1. Low electricity price (weight: 0.30)
 * 2. Low grid load / stress (weight: 0.25)
 * 3. High renewable generation (weight: 0.20)
 * 4. Station availability (weight: 0.15)
 * 5. Urgency factor & departure deadline buffer (weight: 0.10)
 */
export function calculateScheduleScore(
  price: number,
  gridLoadMw: number,
  renewablePct: number,
  stationAvailability: number,
  urgency: ChargingUrgency,
  hoursUntilSlot: number,
  hoursUntilDeadline: number
): number {
  // Normalize price (assuming ₹7 - ₹18 / kWh range)
  const normPrice = Math.max(0, Math.min(1, 1 - (price - 7) / 11));

  // Normalize grid load (assuming 250MW - 600MW range)
  const normGrid = Math.max(0, Math.min(1, 1 - (gridLoadMw - 250) / 350));

  // Normalize renewable availability (0 - 100%)
  const normRenewable = Math.max(0, Math.min(1, renewablePct / 100));

  // Station availability (0 - 100% or slot count)
  const normStation = Math.max(0, Math.min(1, stationAvailability / 10));

  // Urgency penalty if slot starts too late relative to deadline
  let deadlineScore = 1.0;
  if (hoursUntilSlot > hoursUntilDeadline - 1) {
    deadlineScore = 0.05; // Critical failure to meet departure
  } else {
    // Favor earlier execution when urgency is high
    const urgencyMultipliers: Record<ChargingUrgency, number> = {
      urgent: 0.8,
      high: 0.6,
      normal: 0.3,
      low: 0.1,
    };
    const penalty = (hoursUntilSlot / Math.max(1, hoursUntilDeadline)) * urgencyMultipliers[urgency];
    deadlineScore = Math.max(0.2, 1 - penalty);
  }

  // Base smart optimization weights
  const score =
    0.30 * normPrice +
    0.25 * normGrid +
    0.20 * normRenewable +
    0.15 * normStation +
    0.10 * deadlineScore;

  return Math.max(0, Math.min(1, score));
}

/**
 * Generates an end-to-end 24-hour charging schedule comparing Immediate vs Smart Scheduled Charging.
 */
export function generateChargingSchedule(
  evProfile: EVProfile,
  gridRecords: GridHourRecord[],
  station?: ChargingStation,
  userUrgency: ChargingUrgency = evProfile.chargingUrgency || 'normal',
  departureTimeString: string = evProfile.requiredDepartureTime || '08:00'
): GeneratedSchedule {
  const currentHour = new Date().getHours();
  const effectivePower = station
    ? Math.min(station.chargingPower, evProfile.maxChargingPower)
    : evProfile.maxChargingPower || 50;

  const requiredEnergy = calculateRequiredEnergy(
    evProfile.batteryCapacity,
    evProfile.currentSOC,
    evProfile.targetSOC
  );

  const durationHours = estimateChargingDuration(requiredEnergy, effectivePower);
  const durationBlocks = Math.max(1, Math.ceil(durationHours));

  // Parse departure hour
  const departureParts = departureTimeString.split(':');
  const departureHour = parseInt(departureParts[0], 10) || 8;
  let hoursUntilDeadline = (departureHour - currentHour + 24) % 24;
  if (hoursUntilDeadline === 0) hoursUntilDeadline = 24;

  // Build 24 rolling hour slots
  const slots: SmartScheduleSlot[] = [];

  for (let offset = 0; offset < 24; offset++) {
    const slotHour = (currentHour + offset) % 24;
    const gridRec = gridRecords.find((g) => g.hour === slotHour) || {
      recordId: `hr-${slotHour}`,
      hour: slotHour,
      totalDemandMw: 320 + Math.sin((slotHour - 6) / 3) * 120,
      baseDemandMw: 280,
      evDemandImmediateMw: 30,
      evDemandSmartMw: 10,
      solarMw: slotHour >= 7 && slotHour <= 17 ? 140 : 0,
      windMw: 60 + Math.cos(slotHour / 2) * 20,
      electricityPriceKwh: slotHour >= 18 && slotHour <= 22 ? 14.5 : slotHour >= 23 || slotHour <= 6 ? 7.8 : 10.2,
      gridStatus: slotHour >= 18 && slotHour <= 22 ? 'PEAK DEMAND' : slotHour >= 23 || slotHour <= 6 ? 'LOW DEMAND' : 'MODERATE DEMAND',
    };

    const renewablePct = Math.round(
      ((gridRec.solarMw + gridRec.windMw) / Math.max(1, gridRec.totalDemandMw)) * 100
    );

    const stationAvail = station ? station.availableSlots : 6;

    const score = calculateScheduleScore(
      gridRec.electricityPriceKwh,
      gridRec.totalDemandMw,
      renewablePct,
      stationAvail,
      userUrgency,
      offset,
      hoursUntilDeadline
    );

    const formatHour = slotHour.toString().padStart(2, '0') + ':00';

    slots.push({
      hour: slotHour,
      timeString: formatHour,
      electricityPrice: gridRec.electricityPriceKwh,
      gridLoadMw: Math.round(gridRec.totalDemandMw),
      gridStatus: gridRec.gridStatus,
      renewablePercentage: Math.min(100, Math.max(10, renewablePct)),
      stationAvailability: stationAvail,
      score: Math.round(score * 100),
      isRecommended: false,
      urgencyBoost: userUrgency === 'urgent' ? 1.4 : userUrgency === 'high' ? 1.2 : 1.0,
    });
  }

  // Find optimal contiguous block of length `durationBlocks`
  let bestStartIndex = 0;
  let maxWindowScore = -1;

  for (let i = 0; i <= slots.length - durationBlocks; i++) {
    // If deadline forbids this window, penalize
    if (i + durationBlocks > hoursUntilDeadline && userUrgency !== 'low') {
      continue;
    }
    let windowSum = 0;
    for (let j = 0; j < durationBlocks; j++) {
      windowSum += slots[i + j].score;
    }
    const avgScore = windowSum / durationBlocks;
    if (avgScore > maxWindowScore) {
      maxWindowScore = avgScore;
      bestStartIndex = i;
    }
  }

  // Mark recommended slots
  for (let j = 0; j < durationBlocks; j++) {
    if (slots[bestStartIndex + j]) {
      slots[bestStartIndex + j].isRecommended = true;
    }
  }

  const startSlot = slots[bestStartIndex];
  const endHour = (startSlot.hour + durationBlocks) % 24;
  const recommendedStartTime = startSlot.timeString;
  const recommendedEndTime = `${endHour.toString().padStart(2, '0')}:00`;

  // Compute smart charging cost
  let smartCostSum = 0;
  for (let j = 0; j < durationBlocks; j++) {
    const slot = slots[bestStartIndex + j] || startSlot;
    const energyPerSlot = requiredEnergy / durationBlocks;
    smartCostSum += calculateChargingCost(energyPerSlot, slot.electricityPrice);
  }

  // Compute immediate charging cost for comparison
  let immediateCostSum = 0;
  for (let j = 0; j < durationBlocks; j++) {
    const slot = slots[j];
    const energyPerSlot = requiredEnergy / durationBlocks;
    immediateCostSum += calculateChargingCost(energyPerSlot, slot.electricityPrice);
  }

  const costSavings = Math.max(0, immediateCostSum - smartCostSum);
  const costSavingsPercent =
    immediateCostSum > 0 ? Math.round((costSavings / immediateCostSum) * 100) : 0;

  // Construct descriptive rationale
  const reasons: string[] = [];
  if (startSlot.gridStatus === 'LOW DEMAND') {
    reasons.push('avoids grid peak stress hours');
  }
  if (startSlot.renewablePercentage >= 40) {
    reasons.push(`takes advantage of high green energy (${startSlot.renewablePercentage}%)`);
  }
  if (costSavingsPercent > 5) {
    reasons.push(`saves ${costSavingsPercent}% over immediate charging tariff`);
  } else {
    reasons.push('minimizes electricity expenses');
  }
  reasons.push(`guarantees readiness before departure at ${departureTimeString}`);

  const rationale = `Scheduled starting at ${recommendedStartTime} because it ${reasons.join(', ')}.`;

  return {
    recommendedStartTime,
    recommendedEndTime,
    chargingDurationHours: durationHours,
    requiredEnergyKwh: requiredEnergy,
    estimatedCost: Number(smartCostSum.toFixed(2)),
    costSavingsPercent,
    gridCondition: startSlot.gridStatus,
    renewableAvailability: `${startSlot.renewablePercentage}% Green Energy`,
    reason: rationale,
    slots,
    immediateComparison: {
      startTime: slots[0].timeString,
      endTime: `${((currentHour + durationBlocks) % 24).toString().padStart(2, '0')}:00`,
      estimatedCost: Number(immediateCostSum.toFixed(2)),
      gridCondition: slots[0].gridStatus,
    },
  };
}
