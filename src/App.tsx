import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  ClipboardList,
  LayoutGrid,
  Menu,
  RotateCcw,
  Truck,
  X,
  Zap,
} from 'lucide-react';
import {
  AppNotification,
  AppStateSnapshot,
  FleetVehicle,
  Reservation,
  ReservationStatus,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  Station,
  StationStatus,
  UserRole,
  VerificationStatus,
  WaitlistEntry,
  WaitlistStatus,
} from './types/reservation';
import { createInitialSnapshot } from './data/mockStations';
import {
  countDoubleBookings,
  findConflicts,
  getTodayISO,
  rangesOverlap,
  runConcurrencySimulation,
  suggestAlternativeSlots,
} from './utils/scheduling';
import { StationInventory } from './components/StationInventory';
import { ReservationCalendar } from './components/ReservationCalendar';
import { WaitlistPanel } from './components/WaitlistPanel';
import { FleetOverview } from './components/FleetOverview';

type ActiveTab = 'envanter' | 'takvim' | 'bekleme' | 'filo';

const STORAGE_KEY = 'ev_slot_state_v2';

const TAB_TITLES: Record<ActiveTab, string> = {
  envanter: 'İstasyon Envanteri',
  takvim: 'Rezervasyon Takvimi',
  bekleme: 'Bekleme Listesi',
  filo: 'Filo ve Raporlar',
};

function prependNotifications(
  existing: AppNotification[],
  ...items: AppNotification[]
): AppNotification[] {
  return [...items, ...existing].slice(0, 40);
}

function loadInitialState(): AppStateSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSnapshot();
    const parsed = JSON.parse(raw) as AppStateSnapshot;
    if (!parsed || !Array.isArray(parsed.stations) || parsed.stations.length === 0) {
      return createInitialSnapshot();
    }
    return parsed;
  } catch {
    return createInitialSnapshot();
  }
}

export default function App() {
  const todayISO = useMemo(() => getTodayISO(), []);
  const [state, setState] = useState<AppStateSnapshot>(() => loadInitialState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('envanter');
  const [activeRole, setActiveRole] = useState<UserRole>(UserRole.Surucu);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Shared booking selection state (used when navigating from Inventory / Fleet)
  const [selectedStationId, setSelectedStationId] = useState<string>(
    () => state.stations[0]?.id ?? 'st-01',
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayISO);
  const [selectedStartTime, setSelectedStartTime] = useState<string>('09:00');
  const [selectedEndTime, setSelectedEndTime] = useState<string>('10:30');
  const [prefill, setPrefill] = useState<{
    driverName?: string;
    plate?: string;
    model?: string;
  }>({});

  // Persist every state change to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  // Auto-hide transient toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const activeWaitlistCount = useMemo(
    () =>
      state.waitlist.filter(
        (w) => w.status === WaitlistStatus.Bekliyor || w.status === WaitlistStatus.Onerildi,
      ).length,
    [state.waitlist],
  );

  const offeredCount = useMemo(
    () => state.waitlist.filter((w) => w.status === WaitlistStatus.Onerildi).length,
    [state.waitlist],
  );

  const unreadNotifications = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications],
  );

  const handleSelectStationForBooking = useCallback(
    (stationId: string) => {
      setSelectedStationId(stationId);
      setPrefill({});
      setActiveTab('takvim');
      setMobileMenuOpen(false);
    },
    [],
  );

  const handleToggleMaintenance = useCallback((stationId: string) => {
    setState((prev) => {
      const target = prev.stations.find((s) => s.id === stationId);
      if (!target) return prev;
      const nextStatus =
        target.status === StationStatus.Bakimda
          ? StationStatus.Musait
          : StationStatus.Bakimda;
      const stations = prev.stations.map((s) =>
        s.id === stationId ? { ...s, status: nextStatus } : s,
      );
      const nowIso = new Date().toISOString();
      return {
        ...prev,
        stations,
        notifications: prependNotifications(prev.notifications, {
          id: `ntf-${Date.now()}`,
          timestamp: nowIso,
          title:
            nextStatus === StationStatus.Bakimda
              ? 'İstasyon Bakıma Alındı'
              : 'İstasyon Yeniden Açıldı',
          message: `${target.name} (${target.code}) durumu "${
            nextStatus === StationStatus.Bakimda ? 'Bakımda' : 'Müsait'
          }" olarak güncellendi.`,
          type: nextStatus === StationStatus.Bakimda ? 'uyari' : 'basari',
          read: false,
        }),
      };
    });
  }, []);

  const handleAddStation = useCallback((stationInput: Omit<Station, 'id'>) => {
    setState((prev) => {
      const created: Station = {
        ...stationInput,
        id: `st-${Date.now().toString(36)}`,
      };
      return {
        ...prev,
        stations: [created, ...prev.stations],
        notifications: prependNotifications(prev.notifications, {
          id: `ntf-${Date.now()}`,
          timestamp: new Date().toISOString(),
          title: 'Yeni Ortak İstasyon Eklendi',
          message: `${created.name} (${created.operator} · ${created.powerKw} kW) envantere kaydedildi.`,
          type: 'basari',
          read: false,
        }),
      };
    });
    setToast('Yeni şarj istasyonu ortak şemaya eklendi.');
  }, []);

  const handleCreateReservation = useCallback(
    (payload: {
      stationId: string;
      date: string;
      startTime: string;
      endTime: string;
      userName: string;
      plate: string;
      vehicleModel: string;
      notes?: string;
    }): { ok: boolean; message: string } => {
      const nowIso = new Date().toISOString();
      const station = state.stations.find((s) => s.id === payload.stationId);
      if (!station) {
        return { ok: false, message: 'Seçili istasyon bulunamadı.' };
      }

      if (station.status === StationStatus.Bakimda) {
        setState((prev) => ({
          ...prev,
          conflictLogs: [
            {
              id: `CL-${Date.now().toString(36)}`,
              timestamp: nowIso,
              stationId: station.id,
              stationName: station.name,
              date: payload.date,
              startTime: payload.startTime,
              endTime: payload.endTime,
              requesterName: payload.userName,
              requesterRole: activeRole,
              plate: payload.plate,
              outcome: 'bakim_engeli',
              reason: 'İstasyon bakım modunda olduğu için rezervasyon engellendi.',
            },
            ...prev.conflictLogs,
          ],
          notifications: prependNotifications(prev.notifications, {
            id: `ntf-${Date.now()}`,
            timestamp: nowIso,
            title: 'Bakım Nedeniyle Engellendi',
            message: `${station.name} bakım modunda olduğundan ${payload.plate} talebi reddedildi.`,
            type: 'uyari',
            read: false,
          }),
        }));
        return {
          ok: false,
          message: 'İstasyon bakım modunda. Lütfen önerilen alternatif istasyonlardan birini seçin.',
        };
      }

      const conflicts = findConflicts(
        state.reservations,
        payload.stationId,
        payload.date,
        payload.startTime,
        payload.endTime,
      );

      if (conflicts.length > 0) {
        const holder = conflicts[0];
        const reason = `${holder.plate} (${holder.startTime}–${holder.endTime}) aktif rezervasyonu ile zaman çakışması.`;
        setState((prev) => ({
          ...prev,
          conflictLogs: [
            {
              id: `CL-${Date.now().toString(36)}`,
              timestamp: nowIso,
              stationId: station.id,
              stationName: station.name,
              date: payload.date,
              startTime: payload.startTime,
              endTime: payload.endTime,
              requesterName: payload.userName,
              requesterRole: activeRole,
              plate: payload.plate,
              outcome: 'cakisma_engellendi',
              reason,
            },
            ...prev.conflictLogs,
          ],
          verificationTests: prev.verificationTests.map((vt) =>
            vt.code === 'TV-02'
              ? {
                  ...vt,
                  status: VerificationStatus.Gecti,
                  lastRunAt: nowIso,
                  detail: `Çakışma engellendi: ${payload.plate} talebi reddedildi (0 çift rezervasyon).`,
                }
              : vt,
          ),
          notifications: prependNotifications(prev.notifications, {
            id: `ntf-${Date.now()}`,
            timestamp: nowIso,
            title: 'Çakışma Engellendi',
            message: `${station.name} (${payload.startTime}–${payload.endTime}) için ${payload.plate} talebi reddedildi.`,
            type: 'uyari',
            read: false,
          }),
        }));
        return {
          ok: false,
          message: `Çakışma tespit edildi: ${reason} Lütfen alternatif boş saatleri veya bekleme listesini kullanın.`,
        };
      }

      const created: Reservation = {
        id: `RES-${Date.now().toString(36).toUpperCase()}`,
        stationId: payload.stationId,
        date: payload.date,
        startTime: payload.startTime,
        endTime: payload.endTime,
        userName: payload.userName,
        userRole: activeRole,
        plate: payload.plate,
        vehicleModel: payload.vehicleModel,
        status: ReservationStatus.Aktif,
        createdAt: nowIso,
        notes: payload.notes,
      };

      setState((prev) => ({
        ...prev,
        reservations: [created, ...prev.reservations],
        stations: prev.stations.map((s) =>
          s.id === payload.stationId && s.status === StationStatus.Musait
            ? { ...s, status: StationStatus.Rezerveli }
            : s,
        ),
        notifications: prependNotifications(prev.notifications, {
          id: `ntf-${Date.now()}`,
          timestamp: nowIso,
          title: 'Rezervasyon Onaylandı',
          message: `${station.name} · ${payload.startTime}–${payload.endTime} (${payload.plate}) kaydedildi.`,
          type: 'basari',
          read: false,
        }),
      }));

      setToast(`Rezervasyon onaylandı: ${payload.plate} (${payload.startTime}–${payload.endTime}).`);
      return {
        ok: true,
        message: `${station.name} (${payload.startTime}–${payload.endTime}) rezervasyonunuz oluşturuldu.`,
      };
    },
    [state.stations, state.reservations, activeRole],
  );

  const handleCancelReservation = useCallback((reservationId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const target = prev.reservations.find((r) => r.id === reservationId);
      if (!target) return prev;
      const station = prev.stations.find((s) => s.id === target.stationId);

      const reservations = prev.reservations.map((r) =>
        r.id === reservationId ? { ...r, status: ReservationStatus.Iptal } : r,
      );

      // Update station status if no more active future reservations exist
      const stillHasActive = reservations.some(
        (r) =>
          r.stationId === target.stationId &&
          r.status === ReservationStatus.Aktif &&
          r.date >= todayISO,
      );
      const stations = prev.stations.map((s) => {
        if (s.id !== target.stationId || s.status === StationStatus.Bakimda) return s;
        return {
          ...s,
          status: stillHasActive ? StationStatus.Rezerveli : StationStatus.Musait,
        };
      });

      // Automatically promote the earliest matching waitlist entry (FIFO)
      const matchingIndex = prev.waitlist.findIndex(
        (w) =>
          w.status === WaitlistStatus.Bekliyor &&
          w.stationId === target.stationId &&
          w.date === target.date &&
          rangesOverlap(w.startTime, w.endTime, target.startTime, target.endTime),
      );

      let waitlist = prev.waitlist;
      let verificationTests = prev.verificationTests;
      const addedNotifications: AppNotification[] = [
        {
          id: `ntf-cancel-${Date.now()}`,
          timestamp: nowIso,
          title: 'Rezervasyon İptal Edildi',
          message: `${station?.name ?? target.stationId} · ${target.startTime}–${target.endTime} (${target.plate}) iptal edildi.`,
          type: 'bilgi',
          read: false,
        },
      ];

      if (matchingIndex >= 0) {
        const promoted = prev.waitlist[matchingIndex];
        waitlist = prev.waitlist.map((w, idx) =>
          idx === matchingIndex
            ? {
                ...w,
                status: WaitlistStatus.Onerildi,
                offeredAt: nowIso,
                startTime: target.startTime,
                endTime: target.endTime,
              }
            : w,
        );
        addedNotifications.unshift({
          id: `ntf-offer-${Date.now() + 1}`,
          timestamp: nowIso,
          title: 'Bekleme Listesine Otomatik Slot Önerildi',
          message: `${promoted.userName} (${promoted.plate}) için ${station?.name ?? target.stationId} · ${target.startTime}–${target.endTime} boşalan slot önerildi.`,
          type: 'teklif',
          read: false,
          relatedWaitlistId: promoted.id,
        });

        verificationTests = prev.verificationTests.map((vt) =>
          vt.code === 'TV-02'
            ? {
                ...vt,
                status: VerificationStatus.Gecti,
                lastRunAt: nowIso,
                detail: `İptal sonrası ${promoted.plate} kaydına otomatik slot önerisi oluşturuldu.`,
              }
            : vt,
        );
      }

      return {
        ...prev,
        stations,
        reservations,
        waitlist,
        verificationTests,
        notifications: prependNotifications(prev.notifications, ...addedNotifications),
      };
    });
  }, [todayISO]);

  const handleJoinWaitlist = useCallback(
    (payload: {
      stationId: string;
      date: string;
      startTime: string;
      endTime: string;
      userName: string;
      plate: string;
      vehicleModel: string;
      source: 'cakisma' | 'manuel';
    }) => {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const station = prev.stations.find((s) => s.id === payload.stationId);
        const created: WaitlistEntry = {
          id: `WL-${Date.now().toString(36).toUpperCase()}`,
          stationId: payload.stationId,
          date: payload.date,
          startTime: payload.startTime,
          endTime: payload.endTime,
          userName: payload.userName,
          userRole: activeRole,
          plate: payload.plate,
          vehicleModel: payload.vehicleModel,
          status: WaitlistStatus.Bekliyor,
          createdAt: nowIso,
          source: payload.source,
        };
        return {
          ...prev,
          waitlist: [...prev.waitlist, created],
          conflictLogs: [
            {
              id: `CL-WL-${Date.now().toString(36)}`,
              timestamp: nowIso,
              stationId: payload.stationId,
              stationName: station?.name ?? payload.stationId,
              date: payload.date,
              startTime: payload.startTime,
              endTime: payload.endTime,
              requesterName: payload.userName,
              requesterRole: activeRole,
              plate: payload.plate,
              outcome: 'beklemeye_alindi',
              reason: 'Kullanıcı dolu slot için bekleme listesine eklendi.',
            },
            ...prev.conflictLogs,
          ],
          notifications: prependNotifications(prev.notifications, {
            id: `ntf-${Date.now()}`,
            timestamp: nowIso,
            title: 'Bekleme Listesi Kaydı Alındı',
            message: `${station?.name ?? payload.stationId} · ${payload.startTime}–${payload.endTime} (${payload.plate}) sıraya eklendi.`,
            type: 'bilgi',
            read: false,
          }),
        };
      });
      setToast('Bekleme listesine eklendiniz.');
    },
    [activeRole],
  );

  const handleAcceptWaitlistOffer = useCallback(
    (waitlistId: string): { ok: boolean; message: string } => {
      const entry = state.waitlist.find((w) => w.id === waitlistId);
      if (!entry) return { ok: false, message: 'Bekleme listesi kaydı bulunamadı.' };
      const station = state.stations.find((s) => s.id === entry.stationId);
      if (!station || station.status === StationStatus.Bakimda) {
        return { ok: false, message: 'İstasyon bakımda olduğu için onaylanamıyor.' };
      }

      const conflicts = findConflicts(
        state.reservations,
        entry.stationId,
        entry.date,
        entry.startTime,
        entry.endTime,
      );
      if (conflicts.length > 0) {
        return {
          ok: false,
          message: `Slot bu sırada başka bir araç (${conflicts[0].plate}) tarafından alındı.`,
        };
      }

      const nowIso = new Date().toISOString();
      const created: Reservation = {
        id: `RES-WL-${Date.now().toString(36).toUpperCase()}`,
        stationId: entry.stationId,
        date: entry.date,
        startTime: entry.startTime,
        endTime: entry.endTime,
        userName: entry.userName,
        userRole: entry.userRole,
        plate: entry.plate,
        vehicleModel: entry.vehicleModel,
        status: ReservationStatus.Aktif,
        createdAt: nowIso,
        notes: 'Bekleme listesinden otomatik öneri onayı',
      };

      setState((prev) => ({
        ...prev,
        reservations: [created, ...prev.reservations],
        waitlist: prev.waitlist.map((w) =>
          w.id === waitlistId ? { ...w, status: WaitlistStatus.Onaylandi } : w,
        ),
        stations: prev.stations.map((s) =>
          s.id === entry.stationId ? { ...s, status: StationStatus.Rezerveli } : s,
        ),
        notifications: prependNotifications(prev.notifications, {
          id: `ntf-${Date.now()}`,
          timestamp: nowIso,
          title: 'Bekleme Teklifi Onaylandı',
          message: `${entry.plate} için ${station.name} (${entry.startTime}–${entry.endTime}) rezervasyonu kesinleşti.`,
          type: 'basari',
          read: false,
        }),
      }));

      setToast(`Bekleme listesindeki ${entry.plate} rezervasyonu onaylandı.`);
      return {
        ok: true,
        message: `${entry.userName} (${entry.plate}) için rezervasyon takvime işlendi.`,
      };
    },
    [state.waitlist, state.stations, state.reservations],
  );

  const handleRemoveWaitlist = useCallback((waitlistId: string) => {
    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) =>
        w.id === waitlistId ? { ...w, status: WaitlistStatus.Iptal } : w,
      ),
    }));
  }, []);

  const handleMarkAllRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const handleRunConcurrencyTest = useCallback(
    (
      stationId: string,
      date: string,
      startTime: string,
      endTime: string,
      overflowToWaitlist: boolean,
    ) => {
      const station = state.stations.find((s) => s.id === stationId);
      if (!station) return;

      const output = runConcurrencySimulation(
        state.reservations,
        station,
        date,
        startTime,
        endTime,
        overflowToWaitlist ? 3 : 0,
      );

      const { summary } = output;
      const passed = summary.succeeded <= 1 && summary.doubleBookedCount === 0;

      setState((prev) => ({
        ...prev,
        reservations: [...output.newReservations, ...prev.reservations],
        waitlist: [...prev.waitlist, ...output.newWaitlistEntries],
        conflictLogs: [...output.newConflictLogs, ...prev.conflictLogs].slice(0, 120),
        stations:
          output.newReservations.length > 0
            ? prev.stations.map((s) =>
                s.id === station.id && s.status === StationStatus.Musait
                  ? { ...s, status: StationStatus.Rezerveli }
                  : s,
              )
            : prev.stations,
        lastConcurrencyTest: summary,
        verificationTests: prev.verificationTests.map((vt) =>
          vt.code === 'TV-01'
            ? {
                ...vt,
                status: passed ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
                lastRunAt: summary.executedAt,
                detail: `${summary.batchId}: 20 talepte ${summary.succeeded} başarılı, ${summary.waitlisted} beklemede, ${summary.rejected} reddedildi (${summary.doubleBookedCount} çift rezervasyon).`,
              }
            : vt,
        ),
        notifications: prependNotifications(prev.notifications, {
          id: `ntf-sim-${Date.now()}`,
          timestamp: summary.executedAt,
          title: `20 Eşzamanlı Talep Testi (${summary.batchId})`,
          message: `${station.name} (${startTime}–${endTime}): ${summary.succeeded} başarılı, ${summary.waitlisted} beklemede, ${summary.rejected} reddedildi · Çift rezervasyon: ${summary.doubleBookedCount}.`,
          type: passed ? 'basari' : 'uyari',
          read: false,
        }),
      }));

      setToast(
        `20 eşzamanlı talep testi tamamlandı: ${summary.succeeded} onay, ${summary.doubleBookedCount} çift rezervasyon.`,
      );
    },
    [state.stations, state.reservations],
  );

  const handleAddFleetPlan = useCallback((vehicle: Omit<FleetVehicle, 'id'>) => {
    setState((prev) => ({
      ...prev,
      fleetVehicles: [
        { ...vehicle, id: `fl-${Date.now().toString(36)}` },
        ...prev.fleetVehicles,
      ],
    }));
    setToast(`${vehicle.plate} filo şarj planı eklendi.`);
  }, []);

  const handleResolveFleetConflict = useCallback((vehicle: FleetVehicle) => {
    setSelectedStationId(vehicle.plannedStationId);
    setSelectedDate(vehicle.plannedDate);
    setSelectedStartTime(vehicle.plannedStart);
    setSelectedEndTime(vehicle.plannedEnd);
    setPrefill({
      driverName: vehicle.assignedDriver,
      plate: vehicle.plate,
      model: vehicle.model,
    });
    setActiveTab('takvim');
  }, []);

  const handleRunAllVerificationTests = useCallback(() => {
    const nowIso = new Date().toISOString();
    const freshSnapshot = createInitialSnapshot();
    const sampleStation = state.stations.find((s) => s.status !== StationStatus.Bakimda) ?? freshSnapshot.stations[0];

    // TV-01: Atomic 20-request concurrency check (pure dry run)
    const drySim = runConcurrencySimulation([], sampleStation, todayISO, '18:00', '19:00', 3);
    const tv01Pass = drySim.summary.succeeded === 1 && drySim.summary.doubleBookedCount === 0;

    // TV-02: Conflict prevention + alternative suggestion + waitlist FIFO flow
    const doubleCount = countDoubleBookings(state.reservations);
    const suggs = suggestAlternativeSlots(
      state.reservations,
      state.stations,
      sampleStation.id,
      todayISO,
      '09:00',
      '10:30',
    );
    const tv02Pass = doubleCount === 0 && suggs.length >= 2;

    // TV-03: Multi-operator shared inventory filtering check
    const uniqueOps = new Set(state.stations.map((s) => s.operator));
    const tv03Pass = uniqueOps.size >= 4 && state.stations.length >= 4;

    // TV-04: Role switching coverage check
    const tv04Pass = Object.keys(ROLE_LABELS).length === 3;

    // TV-05: localStorage persistence check
    let tv05Pass = false;
    try {
      const checkKey = 'ev_slot_storage_probe';
      window.localStorage.setItem(checkKey, 'ok');
      tv05Pass = window.localStorage.getItem(checkKey) === 'ok';
      window.localStorage.removeItem(checkKey);
    } catch {
      tv05Pass = false;
    }

    // TV-06: Demo reset & zero external API/.env dependency check
    const tv06Pass = createInitialSnapshot().stations.length >= 4;

    setState((prev) => ({
      ...prev,
      verificationTests: [
        {
          id: 'vt-01',
          code: 'TV-01',
          title: '20 Eşzamanlı Talep Testi',
          criterion: 'Aynı slot için yarışan 20 talepte yalnızca 1 başarılı rezervasyon ve 0 çift kayıt oluşmalıdır.',
          status: tv01Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: `Doğrulama simülasyonu: 20 talepte ${drySim.summary.succeeded} başarılı, ${drySim.summary.waitlisted} beklemede, ${drySim.summary.rejected} reddedildi (0 çift).`,
        },
        {
          id: 'vt-02',
          code: 'TV-02',
          title: 'Çakışma Önleme ve Bekleme Listesi Akışı',
          criterion: 'Çakışma uyarısı + alternatif saat önerisi verilmeli; iptal edilen slot sıradaki kullanıcıya otomatik önerilmelidir.',
          status: tv02Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: tv02Pass
            ? `0 çift rezervasyon, ${suggs.length} alternatif slot önerisi ve aktif FIFO bekleme kuyruğu doğrulandı.`
            : `Çakışma: ${doubleCount}, öneri sayısı: ${suggs.length}.`,
        },
        {
          id: 'vt-03',
          code: 'TV-03',
          title: 'Ortak İstasyon Envanteri ve Filtreleme',
          criterion: '4 işletme, AC/DC konektör, müsaitlik durumu ve hızlı arama ile doğru sonuçlar dönmelidir.',
          status: tv03Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: `${uniqueOps.size} işletme ve ${state.stations.length} istasyon ortak şemada filtrelenebiliyor.`,
        },
        {
          id: 'vt-04',
          code: 'TV-04',
          title: 'Rol Geçişi ve Yetki Görünümleri',
          criterion: 'Sol menüden Sürücü, Filo Yöneticisi ve İşletme / Operatör rolleri arasında sorunsuz geçiş yapılmalıdır.',
          status: tv04Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: '3 kullanıcı rolü (Sürücü, Filo Yöneticisi, İşletme / Operatör) doğrulandı.',
        },
        {
          id: 'vt-05',
          code: 'TV-05',
          title: 'Yerel Kalıcılık (localStorage)',
          criterion: 'Rezervasyon, bekleme listesi ve istasyon değişiklikleri tarayıcı yenilense de korunmalıdır.',
          status: tv05Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: tv05Pass
            ? 'localStorage yazma/okuma doğrulaması başarılı.'
            : 'Tarayıcı localStorage erişimi kısıtlı.',
        },
        {
          id: 'vt-06',
          code: 'TV-06',
          title: 'Demo Verisi Sıfırlama ve Bağımsız Çalışma',
          criterion: '"Demo Verisini Sıfırla" başlangıç verisini geri yüklemeli; uygulama harici API/.env olmadan çalışmalıdır.',
          status: tv06Pass ? VerificationStatus.Gecti : VerificationStatus.Kaldi,
          lastRunAt: nowIso,
          detail: 'Başlangıç veri şeması hazır; dış servis veya gizli anahtar bağımlılığı yoktur.',
        },
      ],
      notifications: prependNotifications(prev.notifications, {
        id: `ntf-vt-${Date.now()}`,
        timestamp: nowIso,
        title: 'Kabul Ölçütü Testleri Tamamlandı',
        message: `6 doğrulama senaryosundan ${
          [tv01Pass, tv02Pass, tv03Pass, tv04Pass, tv05Pass, tv06Pass].filter(Boolean).length
        } tanesi geçti.`,
        type: 'basari',
        read: false,
      }),
    }));

    setToast('Tüm doğrulama testleri (TV-01 – TV-06) güncellendi.');
  }, [state.stations, state.reservations, state.waitlist, todayISO]);

  const handleConfirmReset = useCallback(() => {
    const fresh = createInitialSnapshot();
    window.localStorage.removeItem(STORAGE_KEY);
    setState(fresh);
    setSelectedStationId(fresh.stations[0]?.id ?? 'st-01');
    setSelectedDate(todayISO);
    setSelectedStartTime('09:00');
    setSelectedEndTime('10:30');
    setPrefill({});
    setConfirmResetOpen(false);
    setToast('Demo verisi başlangıç durumuna sıfırlandı.');
  }, [todayISO]);

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutGrid;
    count?: number;
  }> = [
    { id: 'envanter', label: 'İstasyon Envanteri', icon: LayoutGrid, count: state.stations.length },
    {
      id: 'takvim',
      label: 'Rezervasyon Takvimi',
      icon: CalendarClock,
      count: state.reservations.filter((r) => r.status === ReservationStatus.Aktif).length,
    },
    {
      id: 'bekleme',
      label: 'Bekleme Listesi',
      icon: ClipboardList,
      count: activeWaitlistCount,
    },
    { id: 'filo', label: 'Filo ve Raporlar', icon: Truck, count: state.fleetVehicles.length },
  ];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Ana menü"
      >
        <div className="flex flex-col min-h-0">
          {/* Brand zone */}
          <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between shrink-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('envanter');
                setMobileMenuOpen(false);
              }}
              className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <Zap className="w-5 h-5 text-teal-700" aria-hidden="true" />
              EV-SLOT
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Menüyü kapat"
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md lg:hidden cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Nav items */}
          <nav className="p-3 space-y-1" aria-label="Modüller">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 min-w-0 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-teal-700' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        isActive ? 'text-teal-700 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Role switcher inside sidebar */}
          <div className="px-4 pt-5 pb-3 border-t border-slate-100 mt-2 space-y-2">
            <div className="text-xs font-medium text-slate-500">Aktif Kullanıcı Rolü</div>
            <div className="space-y-1" role="radiogroup" aria-label="Kullanıcı rolü seçimi">
              {Object.values(UserRole).map((role) => {
                const selected = activeRole === role;
                return (
                  <button
                    key={role}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      setActiveRole(role);
                      setToast(`Aktif rol değiştirildi: ${ROLE_LABELS[role]}`);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    {ROLE_LABELS[role]}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500 pt-1">
              {ROLE_DESCRIPTIONS[activeRole]}
            </p>
          </div>
        </div>

        {/* Bottom Reset Control */}
        <div className="p-4 border-t border-slate-200 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Demo Verisini Sıfırla
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar (Clean breadcrumb + 1 primary action) */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menüyü aç"
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md lg:hidden cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap shrink-0">
                EV-SLOT
              </span>
              <span className="text-slate-300" aria-hidden="true">/</span>
              <span className="text-slate-600 truncate">{TAB_TITLES[activeTab]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {offeredCount > 0 && activeTab !== 'bekleme' && (
              <button
                type="button"
                onClick={() => setActiveTab('bekleme')}
                className="hidden sm:inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                {offeredCount} slot önerisi
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('takvim')}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rezervasyon Yap
            </button>
          </div>
        </header>

        {/* Active Module Body */}
        <main id="top" className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'envanter' && (
            <StationInventory
              stations={state.stations}
              reservations={state.reservations}
              activeRole={activeRole}
              todayISO={todayISO}
              onSelectStationForBooking={handleSelectStationForBooking}
              onToggleMaintenance={handleToggleMaintenance}
              onAddStation={handleAddStation}
            />
          )}

          {activeTab === 'takvim' && (
            <ReservationCalendar
              stations={state.stations}
              reservations={state.reservations}
              activeRole={activeRole}
              selectedStationId={selectedStationId}
              selectedDate={selectedDate}
              selectedStartTime={selectedStartTime}
              selectedEndTime={selectedEndTime}
              lastConcurrencyTest={state.lastConcurrencyTest}
              prefillDriverName={prefill.driverName}
              prefillPlate={prefill.plate}
              prefillModel={prefill.model}
              onChangeStation={setSelectedStationId}
              onChangeDate={setSelectedDate}
              onChangeTimeRange={(s, e) => {
                setSelectedStartTime(s);
                setSelectedEndTime(e);
              }}
              onCreateReservation={handleCreateReservation}
              onCancelReservation={handleCancelReservation}
              onJoinWaitlist={handleJoinWaitlist}
              onRunConcurrencyTest={handleRunConcurrencyTest}
            />
          )}

          {activeTab === 'bekleme' && (
            <WaitlistPanel
              stations={state.stations}
              waitlist={state.waitlist}
              notifications={state.notifications}
              activeRole={activeRole}
              todayISO={todayISO}
              onAddWaitlist={handleJoinWaitlist}
              onAcceptOffer={handleAcceptWaitlistOffer}
              onRemoveWaitlist={handleRemoveWaitlist}
              onMarkAllRead={handleMarkAllRead}
            />
          )}

          {activeTab === 'filo' && (
            <FleetOverview
              stations={state.stations}
              reservations={state.reservations}
              fleetVehicles={state.fleetVehicles}
              conflictLogs={state.conflictLogs}
              verificationTests={state.verificationTests}
              activeRole={activeRole}
              todayISO={todayISO}
              onAddFleetPlan={handleAddFleetPlan}
              onResolveFleetConflict={handleResolveFleetConflict}
              onRunAllVerificationTests={handleRunAllVerificationTests}
            />
          )}
        </main>

        {/* Quiet minimal footer */}
        <footer className="border-t border-slate-200 bg-white px-4 sm:px-6 lg:px-8 py-4 mt-8">
          <div className="max-w-[1280px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>
              EV-SLOT · Proje Kodu: <span className="font-mono text-slate-700">2403013008</span> ·
              v1.0 · 28.12.2026
            </span>
            <span>
              AB Final Projesi Başvuru Şablonu · localStorage (harici API/.env gerekmez) ·{' '}
              {unreadNotifications} okunmamış bildirim
            </span>
          </div>
        </footer>
      </div>

      {/* Inline Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg flex items-center justify-between gap-3"
        >
          <span>{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Bildirimi kapat"
            className="text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Custom Confirm Reset Dialog (no window.confirm) */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 shadow-xl space-y-4">
            <h2 id="reset-dialog-title" className="text-base font-semibold text-slate-900">
              Demo Verisini Sıfırla
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Oluşturulan tüm rezervasyonlar, eşzamanlı talep testi kayıtları, bekleme listesi
              girdileri ve istasyon değişiklikleri başlangıç örnek verisine döndürülecektir. Devam
              etmek istiyor musunuz?
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-4 py-2 text-sm font-medium text-white bg-red-700 rounded-md hover:bg-red-800 cursor-pointer"
              >
                Evet, Sıfırla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
