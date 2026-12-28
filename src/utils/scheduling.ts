import {
  ConcurrencyRequestResult,
  ConcurrencyTestSummary,
  ConflictLogEntry,
  Reservation,
  ReservationStatus,
  Station,
  StationStatus,
  TimeSlotSuggestion,
  UserRole,
  WaitlistEntry,
  WaitlistStatus,
} from '../types/reservation';

export const DAY_START_MINUTES = 8 * 60; // 08:00
export const DAY_END_MINUTES = 22 * 60; // 22:00

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getOffsetDateISO(offsetDays: number): string {
  const now = new Date();
  now.setDate(now.getDate() + offsetDays);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatTurkishDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return new Intl.DateTimeFormat('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatTimestampTR(isoString?: string): string {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function timeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function rangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  const a0 = timeToMinutes(startA);
  const a1 = timeToMinutes(endA);
  const b0 = timeToMinutes(startB);
  const b1 = timeToMinutes(endB);
  return a0 < b1 && b0 < a1;
}

export function findConflicts(
  reservations: Reservation[],
  stationId: string,
  date: string,
  startTime: string,
  endTime: string,
  excludeReservationId?: string,
): Reservation[] {
  return reservations.filter(
    (res) =>
      res.status === ReservationStatus.Aktif &&
      res.id !== excludeReservationId &&
      res.stationId === stationId &&
      res.date === date &&
      rangesOverlap(startTime, endTime, res.startTime, res.endTime),
  );
}

export function countDoubleBookings(reservations: Reservation[]): number {
  const active = reservations.filter((r) => r.status === ReservationStatus.Aktif);
  let pairs = 0;
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      if (
        a.stationId === b.stationId &&
        a.date === b.date &&
        rangesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)
      ) {
        pairs += 1;
      }
    }
  }
  return pairs;
}

export function suggestAlternativeSlots(
  reservations: Reservation[],
  stations: Station[],
  stationId: string,
  date: string,
  desiredStart: string,
  desiredEnd: string,
  maxSameStation = 3,
  maxOtherStations = 3,
): TimeSlotSuggestion[] {
  const suggestions: TimeSlotSuggestion[] = [];
  const targetStation = stations.find((s) => s.id === stationId);
  if (!targetStation) return suggestions;

  const duration = Math.max(30, timeToMinutes(desiredEnd) - timeToMinutes(desiredStart));
  const desiredStartMin = timeToMinutes(desiredStart);

  // 1. Same station alternative time windows (only if not in maintenance)
  if (targetStation.status !== StationStatus.Bakimda) {
    const candidates: Array<{ start: number; distance: number }> = [];
    for (let t = DAY_START_MINUTES; t + duration <= DAY_END_MINUTES; t += 30) {
      const s = minutesToTime(t);
      const e = minutesToTime(t + duration);
      const conflicts = findConflicts(reservations, stationId, date, s, e);
      if (conflicts.length === 0) {
        candidates.push({ start: t, distance: Math.abs(t - desiredStartMin) });
      }
    }

    candidates.sort((a, b) => a.distance - b.distance || a.start - b.start);
    const chosenStarts: number[] = [];
    for (const c of candidates) {
      if (chosenStarts.length >= maxSameStation) break;
      const tooClose = chosenStarts.some((prev) => Math.abs(prev - c.start) < 60);
      if (!tooClose || candidates.length <= maxSameStation) {
        chosenStarts.push(c.start);
        suggestions.push({
          kind: 'ayni_istasyon',
          stationId: targetStation.id,
          stationName: targetStation.name,
          stationCode: targetStation.code,
          operator: targetStation.operator,
          connector: targetStation.connector,
          powerKw: targetStation.powerKw,
          date,
          startTime: minutesToTime(c.start),
          endTime: minutesToTime(c.start + duration),
        });
      }
    }
  }

  // 2. Alternative compatible stations free at the exact requested time window
  const otherCandidates = stations
    .filter((s) => s.id !== stationId && s.status !== StationStatus.Bakimda)
    .sort((a, b) => {
      const sameConnectorA = a.connector === targetStation.connector ? 0 : 1;
      const sameConnectorB = b.connector === targetStation.connector ? 0 : 1;
      if (sameConnectorA !== sameConnectorB) return sameConnectorA - sameConnectorB;
      return b.powerKw - a.powerKw;
    });

  let addedOthers = 0;
  for (const st of otherCandidates) {
    if (addedOthers >= maxOtherStations) break;
    const conflicts = findConflicts(reservations, st.id, date, desiredStart, desiredEnd);
    if (conflicts.length === 0) {
      suggestions.push({
        kind: 'alternatif_istasyon',
        stationId: st.id,
        stationName: st.name,
        stationCode: st.code,
        operator: st.operator,
        connector: st.connector,
        powerKw: st.powerKw,
        date,
        startTime: desiredStart,
        endTime: desiredEnd,
      });
      addedOthers += 1;
    }
  }

  return suggestions;
}

const SIM_REQUESTERS = [
  { name: 'Ahmet Demir', plate: '34 EV 108', model: 'Togg T10X', role: UserRole.Surucu },
  { name: 'Zeynep Kaya', plate: '34 ZD 412', model: 'Tesla Model Y', role: UserRole.Surucu },
  { name: 'Mehmet Yılmaz', plate: '06 FL 209', model: 'Hyundai Ioniq 5', role: UserRole.FiloYoneticisi },
  { name: 'Elif Şahin', plate: '35 EK 551', model: 'Renault Megane E-Tech', role: UserRole.Surucu },
  { name: 'Can Özkan', plate: '34 CN 774', model: 'BMW iX3', role: UserRole.Surucu },
  { name: 'Deniz Arslan', plate: '16 DA 320', model: 'Kia EV6', role: UserRole.FiloYoneticisi },
  { name: 'Selin Aksoy', plate: '34 SA 618', model: 'MG4 Electric', role: UserRole.Surucu },
  { name: 'Burak Çelik', plate: '06 BC 903', model: 'Volvo EX30', role: UserRole.Surucu },
  { name: 'Ece Aydın', plate: '34 EA 145', model: 'Togg T10X', role: UserRole.Surucu },
  { name: 'Emre Yıldız', plate: '35 EY 832', model: 'Ford Mustang Mach-E', role: UserRole.FiloYoneticisi },
  { name: 'İrem Koç', plate: '34 IK 294', model: 'Peugeot e-2008', role: UserRole.Surucu },
  { name: 'Oğuzhan Kurt', plate: '06 OK 441', model: 'Tesla Model 3', role: UserRole.Surucu },
  { name: 'Melis Öztürk', plate: '34 MO 712', model: 'Volkswagen ID.4', role: UserRole.Surucu },
  { name: 'Kaan Şen', plate: '16 KS 507', model: 'Opel Mokka-e', role: UserRole.FiloYoneticisi },
  { name: 'Gamze Doğan', plate: '34 GD 663', model: 'Skoda Enyaq', role: UserRole.Surucu },
  { name: 'Tolga Eren', plate: '35 TE 219', model: 'Mercedes EQA', role: UserRole.Surucu },
  { name: 'Buse Kılıç', plate: '34 BK 885', model: 'BYD Atto 3', role: UserRole.Surucu },
  { name: 'Serkan Yavuz', plate: '06 SY 336', model: 'Hyundai Kona Electric', role: UserRole.FiloYoneticisi },
  { name: 'Derya Aslan', plate: '34 DA 952', model: 'Nissan Ariya', role: UserRole.Surucu },
  { name: 'Hakan Güneş', plate: '34 HG 127', model: 'Togg T10X', role: UserRole.Surucu },
];

export interface ConcurrencySimulationOutput {
  summary: ConcurrencyTestSummary;
  newReservations: Reservation[];
  newWaitlistEntries: WaitlistEntry[];
  newConflictLogs: ConflictLogEntry[];
}

/**
 * Simulates 20 concurrent booking requests racing for the exact same station and slot.
 * Uses a deterministic in-memory atomic lock (mutex) to guarantee zero double bookings:
 * - If the slot is initially free, strictly 1 request succeeds and 19 are blocked.
 * - If the slot is already occupied, all 20 are blocked (0 new double bookings).
 */
export function runConcurrencySimulation(
  existingReservations: Reservation[],
  station: Station,
  date: string,
  startTime: string,
  endTime: string,
  overflowWaitlistCount = 3,
): ConcurrencySimulationOutput {
  const perfStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const batchId = `TEST-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  const nowIso = new Date().toISOString();

  // Assign pseudo-random arrival offsets (0..18 ms) to mimic realistic race conditions
  const requests = SIM_REQUESTERS.map((req, idx) => ({
    ...req,
    sequenceNo: idx + 1,
    submittedOffsetMs: (idx * 37) % 19,
  })).sort((a, b) => a.submittedOffsetMs - b.submittedOffsetMs || a.sequenceNo - b.sequenceNo);

  // Atomic lock state (snapshot + reserved flag)
  let lockTable = [...existingReservations];
  const initialOccupied =
    station.status === StationStatus.Bakimda ||
    findConflicts(lockTable, station.id, date, startTime, endTime).length > 0;

  const newReservations: Reservation[] = [];
  const newWaitlistEntries: WaitlistEntry[] = [];
  const newConflictLogs: ConflictLogEntry[] = [];
  const results: ConcurrencyRequestResult[] = [];

  let succeeded = 0;
  let rejected = 0;
  let waitlisted = 0;

  for (const req of requests) {
    // Enter critical section (atomic check-and-reserve)
    if (station.status === StationStatus.Bakimda) {
      rejected += 1;
      const reason = 'İstasyon bakım modunda olduğu için talep atomik kilitte reddedildi.';
      results.push({
        sequenceNo: req.sequenceNo,
        requesterName: req.name,
        plate: req.plate,
        submittedOffsetMs: req.submittedOffsetMs,
        outcome: 'reddedildi',
        reason,
      });
      newConflictLogs.push({
        id: `CL-${batchId}-${req.sequenceNo}`,
        timestamp: nowIso,
        stationId: station.id,
        stationName: station.name,
        date,
        startTime,
        endTime,
        requesterName: req.name,
        requesterRole: req.role,
        plate: req.plate,
        outcome: 'bakim_engeli',
        reason,
        batchId,
        sequenceNo: req.sequenceNo,
      });
      continue;
    }

    const overlaps = findConflicts(lockTable, station.id, date, startTime, endTime);
    if (overlaps.length === 0) {
      // Strictly first request acquires the lock and writes reservation
      const created: Reservation = {
        id: `RES-${batchId}-W${req.sequenceNo}`,
        stationId: station.id,
        date,
        startTime,
        endTime,
        userName: req.name,
        userRole: req.role,
        plate: req.plate,
        vehicleModel: req.model,
        status: ReservationStatus.Aktif,
        createdAt: nowIso,
        notes: `Eşzamanlı talep testi kazananı (${batchId})`,
        concurrencyBatchId: batchId,
      };
      lockTable = [created, ...lockTable];
      newReservations.push(created);
      succeeded += 1;
      results.push({
        sequenceNo: req.sequenceNo,
        requesterName: req.name,
        plate: req.plate,
        submittedOffsetMs: req.submittedOffsetMs,
        outcome: 'kazandi',
        reason: 'Atomik slot kilidini ilk alan talep onaylandı.',
      });
    } else if (waitlisted < overflowWaitlistCount) {
      waitlisted += 1;
      const reason = initialOccupied
        ? 'Slot önceden doluydu; taşan talep bekleme listesine alındı.'
        : 'Aynı slotta kazanan talep kilidi aldı; taşan talep bekleme listesine yazıldı.';
      newWaitlistEntries.push({
        id: `WL-${batchId}-${req.sequenceNo}`,
        stationId: station.id,
        date,
        startTime,
        endTime,
        userName: req.name,
        userRole: req.role,
        plate: req.plate,
        vehicleModel: req.model,
        status: WaitlistStatus.Bekliyor,
        createdAt: nowIso,
        source: 'es_zamanli_test',
      });
      newConflictLogs.push({
        id: `CL-${batchId}-${req.sequenceNo}`,
        timestamp: nowIso,
        stationId: station.id,
        stationName: station.name,
        date,
        startTime,
        endTime,
        requesterName: req.name,
        requesterRole: req.role,
        plate: req.plate,
        outcome: 'beklemeye_alindi',
        reason,
        batchId,
        sequenceNo: req.sequenceNo,
      });
      results.push({
        sequenceNo: req.sequenceNo,
        requesterName: req.name,
        plate: req.plate,
        submittedOffsetMs: req.submittedOffsetMs,
        outcome: 'beklemeye_alindi',
        reason,
      });
    } else {
      rejected += 1;
      const holder = overlaps[0];
      const reason = `Çift rezervasyon önlendi (${holder.plate} · ${holder.startTime}–${holder.endTime}).`;
      newConflictLogs.push({
        id: `CL-${batchId}-${req.sequenceNo}`,
        timestamp: nowIso,
        stationId: station.id,
        stationName: station.name,
        date,
        startTime,
        endTime,
        requesterName: req.name,
        requesterRole: req.role,
        plate: req.plate,
        outcome: 'es_zamanli_reddedildi',
        reason,
        batchId,
        sequenceNo: req.sequenceNo,
      });
      results.push({
        sequenceNo: req.sequenceNo,
        requesterName: req.name,
        plate: req.plate,
        submittedOffsetMs: req.submittedOffsetMs,
        outcome: 'reddedildi',
        reason,
      });
    }
  }

  const perfEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(1, Math.round((perfEnd - perfStart) * 100) / 100);
  const doubleBookedCount = countDoubleBookings(lockTable);

  return {
    summary: {
      batchId,
      stationId: station.id,
      stationName: station.name,
      date,
      startTime,
      endTime,
      totalRequests: requests.length,
      succeeded,
      rejected,
      waitlisted,
      doubleBookedCount,
      durationMs,
      executedAt: nowIso,
      results,
    },
    newReservations,
    newWaitlistEntries,
    newConflictLogs,
  };
}

export function exportConflictLogsToCSV(logs: ConflictLogEntry[]): void {
  const header = [
    'Zaman',
    'İstasyon',
    'Tarih',
    'Saat Aralığı',
    'Talep Sahibi',
    'Plaka',
    'Sonuç',
    'Açıklama',
    'Test Partisi',
  ];

  const rows = logs.map((l) => [
    formatTimestampTR(l.timestamp),
    l.stationName,
    l.date,
    `${l.startTime}-${l.endTime}`,
    l.requesterName,
    l.plate,
    l.outcome,
    l.reason.replace(/"/g, '""'),
    l.batchId ?? 'Manuel',
  ]);

  const csvContent =
    '\uFEFF' +
    [header, ...rows]
      .map((cols) => cols.map((cell) => `"${String(cell)}"`).join(';'))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `ev-slot-cakisma-raporu-${getTodayISO()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
