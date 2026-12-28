import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  Play,
  Plus,
  X,
  XCircle,
} from 'lucide-react';
import {
  ConflictLogEntry,
  FLEET_STATUS_LABELS,
  FleetChargeStatus,
  FleetVehicle,
  Reservation,
  ReservationStatus,
  Station,
  UserRole,
  VerificationStatus,
  VerificationTest,
} from '../types/reservation';
import {
  exportConflictLogsToCSV,
  findConflicts,
  formatTimestampTR,
  minutesToTime,
  DAY_END_MINUTES,
  DAY_START_MINUTES,
} from '../utils/scheduling';
import { DELIVERABLES, PROJECT_META, WORK_PACKAGES } from '../data/projectPlan';

interface FleetOverviewProps {
  stations: Station[];
  reservations: Reservation[];
  fleetVehicles: FleetVehicle[];
  conflictLogs: ConflictLogEntry[];
  verificationTests: VerificationTest[];
  activeRole: UserRole;
  todayISO: string;
  onAddFleetPlan: (vehicle: Omit<FleetVehicle, 'id'>) => void;
  onResolveFleetConflict: (vehicle: FleetVehicle) => void;
  onRunAllVerificationTests: () => void;
}

const TIME_OPTIONS: string[] = [];
for (let m = DAY_START_MINUTES; m <= DAY_END_MINUTES; m += 30) {
  TIME_OPTIONS.push(minutesToTime(m));
}

export const FleetOverview: React.FC<FleetOverviewProps> = ({
  stations,
  reservations,
  fleetVehicles,
  conflictLogs,
  verificationTests,
  activeRole,
  todayISO,
  onAddFleetPlan,
  onResolveFleetConflict,
  onRunAllVerificationTests,
}) => {
  const [logFilter, setLogFilter] = useState<'tumu' | 'cakisma' | 'es_zamanli' | 'bekleme'>('tumu');
  const [showAddPlan, setShowAddPlan] = useState(false);

  const [newPlate, setNewPlate] = useState('');
  const [newModel, setNewModel] = useState('Ford E-Transit');
  const [newDriver, setNewDriver] = useState('');
  const [newDepot, setNewDepot] = useState('Maslak Kuzey');
  const [newBattery, setNewBattery] = useState('35');
  const [newStationId, setNewStationId] = useState(stations[0]?.id ?? 'st-01');
  const [newDate, setNewDate] = useState(todayISO);
  const [newStart, setNewStart] = useState('14:00');
  const [newEnd, setNewEnd] = useState('15:30');
  const [planError, setPlanError] = useState('');

  // Dynamically detect live conflicts for each fleet vehicle against active reservations
  const fleetRows = useMemo(() => {
    return fleetVehicles.map((v) => {
      const conflicts = findConflicts(
        reservations,
        v.plannedStationId,
        v.plannedDate,
        v.plannedStart,
        v.plannedEnd,
      );
      const isOwnReservation = conflicts.some((c) => c.plate === v.plate);
      const externalConflict = conflicts.find((c) => c.plate !== v.plate);

      let effectiveStatus = v.status;
      if (externalConflict) {
        effectiveStatus = FleetChargeStatus.CakismaVar;
      } else if (isOwnReservation && v.status === FleetChargeStatus.CakismaVar) {
        effectiveStatus = FleetChargeStatus.Planlandi;
      }

      return {
        vehicle: v,
        effectiveStatus,
        conflictWith: externalConflict ?? null,
        isConfirmed: isOwnReservation,
      };
    });
  }, [fleetVehicles, reservations]);

  const conflictFleetCount = useMemo(
    () => fleetRows.filter((r) => r.effectiveStatus === FleetChargeStatus.CakismaVar).length,
    [fleetRows],
  );

  const activeReservationCount = useMemo(
    () => reservations.filter((r) => r.status === ReservationStatus.Aktif).length,
    [reservations],
  );

  const passedTestsCount = useMemo(
    () => verificationTests.filter((t) => t.status === VerificationStatus.Gecti).length,
    [verificationTests],
  );

  const filteredLogs = useMemo(() => {
    return conflictLogs.filter((entry) => {
      if (logFilter === 'cakisma') {
        return entry.outcome === 'cakisma_engellendi' || entry.outcome === 'bakim_engeli';
      }
      if (logFilter === 'es_zamanli') {
        return entry.outcome === 'es_zamanli_reddedildi';
      }
      if (logFilter === 'bekleme') {
        return entry.outcome === 'beklemeye_alindi';
      }
      return true;
    });
  }, [conflictLogs, logFilter]);

  const handleAddPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlate.trim() || !newDriver.trim()) {
      setPlanError('Araç plakası ve sorumlu sürücü zorunludur.');
      return;
    }
    const conflicts = findConflicts(reservations, newStationId, newDate, newStart, newEnd);
    const hasConflict = conflicts.some((c) => c.plate !== newPlate.trim().toUpperCase());

    onAddFleetPlan({
      plate: newPlate.trim().toUpperCase(),
      model: newModel.trim() || 'Elektrikli Filo Aracı',
      batteryPct: Math.min(100, Math.max(5, Number(newBattery) || 35)),
      assignedDriver: newDriver.trim(),
      depot: newDepot.trim() || 'Merkez Depo',
      plannedStationId: newStationId,
      plannedDate: newDate,
      plannedStart: newStart,
      plannedEnd: newEnd,
      targetSocPct: 85,
      status: hasConflict ? FleetChargeStatus.CakismaVar : FleetChargeStatus.Planlandi,
    });
    setNewPlate('');
    setNewDriver('');
    setPlanError('');
    setShowAddPlan(false);
  };

  const renderFleetStatus = (status: FleetChargeStatus) => {
    if (status === FleetChargeStatus.CakismaVar) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {FLEET_STATUS_LABELS[status]}
        </span>
      );
    }
    if (status === FleetChargeStatus.SarjEdiliyor) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 whitespace-nowrap">
          <BatteryCharging className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {FLEET_STATUS_LABELS[status]}
        </span>
      );
    }
    if (status === FleetChargeStatus.Planlandi || status === FleetChargeStatus.Tamamlandi) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {FLEET_STATUS_LABELS[status]}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {FLEET_STATUS_LABELS[status]}
      </span>
    );
  };

  const renderTestStatus = (status: VerificationStatus) => {
    if (status === VerificationStatus.Gecti) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Geçti
        </span>
      );
    }
    if (status === VerificationStatus.Kaldi) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Kaldı
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Beklemede
      </span>
    );
  };

  const outcomeLabel = (outcome: ConflictLogEntry['outcome']) => {
    switch (outcome) {
      case 'cakisma_engellendi':
        return <span className="text-red-700 font-medium">Çakışma Engellendi</span>;
      case 'bakim_engeli':
        return <span className="text-red-700 font-medium">Bakım Engeli</span>;
      case 'es_zamanli_reddedildi':
        return <span className="text-red-700 font-medium">Eşzamanlı Red</span>;
      case 'beklemeye_alindi':
        return <span className="text-amber-700 font-medium">Beklemeye Alındı</span>;
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Filo Yönetimi, Çakışma Raporu ve Doğrulama Kayıtları
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Filo araçlarının planlı şarj takvimini izleyin, engellenen çakışma girişimlerini
            denetleyin ve AB Final Projesi Başvuru Şablonu kabul ölçütlerini doğrulayın.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeRole === UserRole.FiloYoneticisi && (
            <button
              type="button"
              onClick={() => setShowAddPlan((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              {showAddPlan ? (
                <>
                  <X className="w-4 h-4" aria-hidden="true" />
                  Formu Kapat
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Filo Planı Ekle
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onRunAllVerificationTests}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            Tüm Testleri Doğrula
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Filo Araç Sayısı</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {fleetVehicles.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {activeReservationCount} aktif sistem rezervasyonu
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Plan Çakışması</div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              conflictFleetCount > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {conflictFleetCount}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">
            {conflictFleetCount > 0 ? 'Çözüm bekliyor' : 'Tüm planlar çakışmasız'}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Engellenen Talep Günlüğü</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {conflictLogs.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">0 çift rezervasyon oluştu</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Kabul Ölçütü Doğrulama</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {passedTestsCount} / {verificationTests.length}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">TV-01 – TV-06 geçti oranı</div>
        </div>
      </div>

      {/* Add fleet charge plan form */}
      {showAddPlan && activeRole === UserRole.FiloYoneticisi && (
        <form
          onSubmit={handleAddPlan}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Yeni Filo Şarj Planı</h2>
          {planError && (
            <div
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
            >
              {planError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label htmlFor="fl-plate" className="block text-xs font-medium text-slate-700 mb-1">
                Plaka
              </label>
              <input
                id="fl-plate"
                type="text"
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                placeholder="34 FL 890"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md font-mono uppercase focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="fl-model" className="block text-xs font-medium text-slate-700 mb-1">
                Model
              </label>
              <input
                id="fl-model"
                type="text"
                value={newModel}
                onChange={(e) => setNewModel(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="fl-driver" className="block text-xs font-medium text-slate-700 mb-1">
                Sürücü
              </label>
              <input
                id="fl-driver"
                type="text"
                value={newDriver}
                onChange={(e) => setNewDriver(e.target.value)}
                placeholder="Murat Özdemir"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="fl-depot" className="block text-xs font-medium text-slate-700 mb-1">
                Depo
              </label>
              <input
                id="fl-depot"
                type="text"
                value={newDepot}
                onChange={(e) => setNewDepot(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="fl-station" className="block text-xs font-medium text-slate-700 mb-1">
                Hedef İstasyon
              </label>
              <select
                id="fl-station"
                value={newStationId}
                onChange={(e) => setNewStationId(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.powerKw} kW)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fl-date" className="block text-xs font-medium text-slate-700 mb-1">
                Tarih
              </label>
              <input
                id="fl-date"
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="fl-battery" className="block text-xs font-medium text-slate-700 mb-1">
                Mevcut Şarj (%)
              </label>
              <input
                id="fl-battery"
                type="number"
                min={5}
                max={95}
                value={newBattery}
                onChange={(e) => setNewBattery(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md font-mono tabular-nums focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="fl-start" className="block text-xs font-medium text-slate-700 mb-1">
                Başlangıç
              </label>
              <select
                id="fl-start"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {TIME_OPTIONS.slice(0, -1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="fl-end" className="block text-xs font-medium text-slate-700 mb-1">
                Bitiş
              </label>
              <select
                id="fl-end"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {TIME_OPTIONS.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddPlan(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
            >
              Planı Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Fleet Vehicle Charging Plans */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Filo Araçları Şarj Planı</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Mevcut rezervasyonlarla çakışan araç planları otomatik olarak işaretlenir.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Plaka / Model</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Sürücü / Depo</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Şarj (SoC)</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Planlı İstasyon &amp; Saat</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Durum</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {fleetRows.map(({ vehicle, effectiveStatus, conflictWith }) => {
                const st = stations.find((s) => s.id === vehicle.plannedStationId);
                return (
                  <tr key={vehicle.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-mono font-medium text-slate-900">{vehicle.plate}</div>
                      <div className="text-xs text-slate-500">{vehicle.model}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900">{vehicle.assignedDriver}</div>
                      <div className="text-xs text-slate-500">{vehicle.depot}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <span
                        className={
                          vehicle.batteryPct <= 25
                            ? 'text-red-700 font-semibold'
                            : 'text-slate-900'
                        }
                      >
                        %{vehicle.batteryPct}
                      </span>
                      <span className="text-slate-400"> → %{vehicle.targetSocPct}</span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-slate-900 font-medium">
                        {st?.name ?? vehicle.plannedStationId}
                      </div>
                      <div className="text-xs text-slate-500 font-mono tabular-nums">
                        {vehicle.plannedDate} · {vehicle.plannedStart}–{vehicle.plannedEnd}
                      </div>
                      {conflictWith && (
                        <div className="text-[11px] text-red-700 mt-0.5">
                          Çakışma: {conflictWith.plate} ({conflictWith.startTime}–
                          {conflictWith.endTime})
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">{renderFleetStatus(effectiveStatus)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onResolveFleetConflict(vehicle)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          effectiveStatus === FleetChargeStatus.CakismaVar
                            ? 'bg-red-700 text-white hover:bg-red-800'
                            : 'bg-white text-teal-700 border border-teal-700 hover:bg-teal-50'
                        }`}
                      >
                        {effectiveStatus === FleetChargeStatus.CakismaVar
                          ? 'Çakışmayı Çöz'
                          : 'Takvimde Aç'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Test Verification Table (AB Final Projesi Kabul Ölçütleri) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Test Doğrulama Kayıtları (AB Final Projesi Kabul Ölçütleri)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Her test kodu gerçek zamanlama ve bekleme listesi mantığı üzerinde doğrulanır.
              </p>
            </div>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {passedTestsCount}/{verificationTests.length} geçti
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Kod</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Doğrulama Başlığı</th>
                <th className="py-2.5 px-4">Kabul Ölçütü</th>
                <th className="py-2.5 px-4">Sonuç Detayı</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Son Çalışma</th>
                <th className="py-2.5 px-4 whitespace-nowrap text-right">Durum</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {verificationTests.map((vt) => (
                <tr key={vt.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {vt.code}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {vt.title}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 max-w-xs leading-relaxed">
                    {vt.criterion}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-sm leading-relaxed">
                    {vt.detail}
                  </td>
                  <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {formatTimestampTR(vt.lastRunAt)}
                  </td>
                  <td className="py-3 px-4 text-right">{renderTestStatus(vt.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Conflict & Concurrency Audit Log Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Çakışma ve Red Günlüğü</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Çift rezervasyonu önlemek için reddedilen veya bekleme listesine alınan tüm talepler.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              {[
                { id: 'tumu', label: 'Tümü' },
                { id: 'cakisma', label: 'Çakışma' },
                { id: 'es_zamanli', label: 'Eşzamanlı' },
                { id: 'bekleme', label: 'Bekleme' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLogFilter(item.id as typeof logFilter)}
                  aria-pressed={logFilter === item.id}
                  className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                    logFilter === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => exportConflictLogsToCSV(filteredLogs)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              CSV İndir
            </button>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Seçili filtreye uygun çakışma kaydı bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-xs font-medium text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 whitespace-nowrap">Zaman</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">İstasyon / Slot</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Talep / Plaka</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Sonuç</th>
                  <th className="py-2.5 px-4">Açıklama</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatTimestampTR(log.timestamp)}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-medium text-slate-900">{log.stationName}</div>
                      <div className="font-mono text-slate-500">
                        {log.date} · {log.startTime}–{log.endTime}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="text-slate-900">{log.requesterName}</div>
                      <div className="font-mono text-slate-500">{log.plate}</div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      {outcomeLabel(log.outcome)}
                      {log.batchId && (
                        <div className="font-mono text-[11px] text-slate-400">
                          {log.batchId}
                          {log.sequenceNo ? ` #${log.sequenceNo}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 max-w-sm leading-relaxed">
                      {log.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {/* Project Plan: WP1-WP5 Gantt & Deliverables */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              İş Paketleri ve Gantt Planı (WP1–WP5 · M1–M8)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Proje Kodu: <span className="font-mono text-slate-700">{PROJECT_META.code}</span> ·{' '}
              {PROJECT_META.version} · {PROJECT_META.deliveryDate} · Koordinatör:{' '}
              {PROJECT_META.coordinator}
            </p>
          </div>
          <span className="text-xs text-slate-500">{PROJECT_META.durationLabel}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">İş Paketi</th>
                <th className="py-2.5 px-4">Görev &amp; Çıktı</th>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((m) => (
                  <th key={m} className="py-2.5 px-2 text-center font-mono w-11 whitespace-nowrap">
                    M{m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {WORK_PACKAGES.map((wp) => (
                <tr key={wp.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4 whitespace-nowrap align-middle">
                    <div className="font-semibold text-slate-900">
                      <span className="font-mono">{wp.code}</span> · {wp.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {wp.lead} · {wp.monthsLabel}
                    </div>
                  </td>
                  <td className="py-3 px-4 align-middle min-w-[200px]">
                    <div className="text-slate-700">{wp.summary}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{wp.deliverable}</div>
                  </td>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((m) => {
                    const active = wp.activeMonths.includes(m);
                    return (
                      <td key={m} className="py-3 px-1.5 text-center align-middle">
                        {active ? (
                          <div
                            className="h-5 rounded-xs bg-teal-700 mx-auto"
                            title={`${wp.code} — Ay ${m} (M${m})`}
                            aria-label={`${wp.code} M${m} aktif`}
                          />
                        ) : (
                          <div className="h-5 rounded-xs bg-slate-100 mx-auto" aria-hidden="true" />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>Kritik bağımlılık: WP3 geliştirme aşaması, D2.1 veri modeli ve gereksinim onayından sonra başlar.</span>
          <span className="font-mono text-slate-500">M1 = 1. Ay … M8 = 8. Ay</span>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Teslim Çıktıları ve Kilometre Taşları (D1.1–D5.1 &amp; MS1)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {PROJECT_META.runtimeNote}
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-4 whitespace-nowrap">Kod</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Tür</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Ad</th>
                <th className="py-2.5 px-4 whitespace-nowrap">Ay / Sorumlu</th>
                <th className="py-2.5 px-4">Tamamlanma Kanıtı</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {DELIVERABLES.map((item) => (
                <tr key={item.code} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span
                      className={
                        item.kind === 'Kilometre taşı'
                          ? 'font-semibold text-teal-700'
                          : 'text-slate-600'
                      }
                    >
                      {item.kind}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-medium text-slate-900 whitespace-nowrap">
                    {item.name}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                    <span className="font-mono">{item.month}</span> · {item.owner}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600">{item.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
