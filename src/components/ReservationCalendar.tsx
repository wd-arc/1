import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ShieldCheck,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ConcurrencyTestSummary,
  Reservation,
  ReservationStatus,
  ROLE_LABELS,
  Station,
  StationStatus,
  TimeSlotSuggestion,
  UserRole,
} from '../types/reservation';
import {
  DAY_END_MINUTES,
  DAY_START_MINUTES,
  findConflicts,
  formatTurkishDate,
  minutesToTime,
  rangesOverlap,
  suggestAlternativeSlots,
  timeToMinutes,
} from '../utils/scheduling';

interface ReservationCalendarProps {
  stations: Station[];
  reservations: Reservation[];
  activeRole: UserRole;
  selectedStationId: string;
  selectedDate: string;
  selectedStartTime: string;
  selectedEndTime: string;
  lastConcurrencyTest: ConcurrencyTestSummary | null;
  prefillDriverName?: string;
  prefillPlate?: string;
  prefillModel?: string;
  onChangeStation: (id: string) => void;
  onChangeDate: (date: string) => void;
  onChangeTimeRange: (start: string, end: string) => void;
  onCreateReservation: (payload: {
    stationId: string;
    date: string;
    startTime: string;
    endTime: string;
    userName: string;
    plate: string;
    vehicleModel: string;
    notes?: string;
  }) => { ok: boolean; message: string };
  onCancelReservation: (reservationId: string) => void;
  onJoinWaitlist: (payload: {
    stationId: string;
    date: string;
    startTime: string;
    endTime: string;
    userName: string;
    plate: string;
    vehicleModel: string;
    source: 'cakisma' | 'manuel';
  }) => void;
  onRunConcurrencyTest: (
    stationId: string,
    date: string,
    startTime: string,
    endTime: string,
    overflowToWaitlist: boolean,
  ) => void;
}

const HOUR_SLOTS = Array.from({ length: 14 }, (_, i) => i + 8); // 08..21

const TIME_OPTIONS: string[] = [];
for (let m = DAY_START_MINUTES; m <= DAY_END_MINUTES; m += 30) {
  TIME_OPTIONS.push(minutesToTime(m));
}

export const ReservationCalendar: React.FC<ReservationCalendarProps> = ({
  stations,
  reservations,
  activeRole,
  selectedStationId,
  selectedDate,
  selectedStartTime,
  selectedEndTime,
  lastConcurrencyTest,
  prefillDriverName,
  prefillPlate,
  prefillModel,
  onChangeStation,
  onChangeDate,
  onChangeTimeRange,
  onCreateReservation,
  onCancelReservation,
  onJoinWaitlist,
  onRunConcurrencyTest,
}) => {
  const defaultIdentity = useMemo(() => {
    if (activeRole === UserRole.FiloYoneticisi) {
      return { name: 'Cem Önal', plate: '34 FL 409', model: 'Renault Megane E-Tech' };
    }
    if (activeRole === UserRole.IsletmeOperator) {
      return { name: 'Operatör Test Ekibi', plate: '34 OP 001', model: 'Togg T10X' };
    }
    return { name: 'Deniz Kurt', plate: '34 DK 520', model: 'Tesla Model 3' };
  }, [activeRole]);

  const [userName, setUserName] = useState(prefillDriverName || defaultIdentity.name);
  const [plate, setPlate] = useState(prefillPlate || defaultIdentity.plate);
  const [vehicleModel, setVehicleModel] = useState(prefillModel || defaultIdentity.model);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [overflowToWaitlist, setOverflowToWaitlist] = useState(true);
  const [showRaceDetails, setShowRaceDetails] = useState(true);

  useEffect(() => {
    if (prefillDriverName) setUserName(prefillDriverName);
    if (prefillPlate) setPlate(prefillPlate);
    if (prefillModel) setVehicleModel(prefillModel);
  }, [prefillDriverName, prefillPlate, prefillModel]);

  const selectedStation = useMemo(
    () => stations.find((s) => s.id === selectedStationId) ?? stations[0],
    [stations, selectedStationId],
  );

  const timeRangeValid = timeToMinutes(selectedEndTime) > timeToMinutes(selectedStartTime);

  const conflicts = useMemo(() => {
    if (!selectedStation || !timeRangeValid) return [];
    return findConflicts(
      reservations,
      selectedStation.id,
      selectedDate,
      selectedStartTime,
      selectedEndTime,
    );
  }, [reservations, selectedStation, selectedDate, selectedStartTime, selectedEndTime, timeRangeValid]);

  const stationInMaintenance = selectedStation?.status === StationStatus.Bakimda;
  const hasBlockingIssue = stationInMaintenance || conflicts.length > 0 || !timeRangeValid;

  const suggestions = useMemo<TimeSlotSuggestion[]>(() => {
    if (!selectedStation || !timeRangeValid) return [];
    if (!stationInMaintenance && conflicts.length === 0) return [];
    return suggestAlternativeSlots(
      reservations,
      stations,
      selectedStation.id,
      selectedDate,
      selectedStartTime,
      selectedEndTime,
      3,
      3,
    );
  }, [
    reservations,
    stations,
    selectedStation,
    selectedDate,
    selectedStartTime,
    selectedEndTime,
    stationInMaintenance,
    conflicts.length,
    timeRangeValid,
  ]);

  const activeDayReservations = useMemo(() => {
    return reservations
      .filter((r) => r.status === ReservationStatus.Aktif && r.date === selectedDate)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [reservations, selectedDate]);

  const selectedStationReservations = useMemo(() => {
    if (!selectedStation) return [];
    return activeDayReservations.filter((r) => r.stationId === selectedStation.id);
  }, [activeDayReservations, selectedStation]);

  const applyDuration = (minutes: number) => {
    const startMin = timeToMinutes(selectedStartTime);
    const nextEnd = Math.min(DAY_END_MINUTES, startMin + minutes);
    if (nextEnd > startMin) {
      onChangeTimeRange(selectedStartTime, minutesToTime(nextEnd));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStation) return;
    if (!userName.trim() || !plate.trim()) {
      setFeedback({ kind: 'error', text: 'Lütfen sürücü adı ve araç plakasını girin.' });
      return;
    }
    if (!timeRangeValid) {
      setFeedback({ kind: 'error', text: 'Bitiş saati başlangıç saatinden sonra olmalıdır.' });
      return;
    }
    const result = onCreateReservation({
      stationId: selectedStation.id,
      date: selectedDate,
      startTime: selectedStartTime,
      endTime: selectedEndTime,
      userName: userName.trim(),
      plate: plate.trim().toUpperCase(),
      vehicleModel: vehicleModel.trim() || 'Elektrikli Araç',
      notes: notes.trim() || undefined,
    });
    setFeedback({ kind: result.ok ? 'success' : 'error', text: result.message });
    if (result.ok) {
      setNotes('');
    }
  };

  const handleApplySuggestion = (sug: TimeSlotSuggestion) => {
    onChangeStation(sug.stationId);
    onChangeDate(sug.date);
    onChangeTimeRange(sug.startTime, sug.endTime);
    setFeedback({
      kind: 'success',
      text: `Önerilen boş slot seçildi: ${sug.stationName} (${sug.startTime}–${sug.endTime}). Kaydetmek için Rezervasyon Oluştur'a basın.`,
    });
  };

  const handleHourBlockClick = (hour: number) => {
    const start = `${String(hour).padStart(2, '0')}:00`;
    const end = `${String(Math.min(22, hour + 1)).padStart(2, '0')}:00`;
    onChangeTimeRange(start, end);
    setFeedback(null);
  };

  const handleRunTest = () => {
    if (!selectedStation || !timeRangeValid) {
      setFeedback({ kind: 'error', text: 'Test için geçerli bir istasyon ve saat aralığı seçin.' });
      return;
    }
    onRunConcurrencyTest(
      selectedStation.id,
      selectedDate,
      selectedStartTime,
      selectedEndTime,
      overflowToWaitlist,
    );
    setShowRaceDetails(true);
    setFeedback(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Çakışma Önlemeli Zaman Dilimi Rezervasyonu
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            İstasyon, tarih ve saat aralığı seçerek atomik slot rezervasyonu yapın. Çakışma
            tespitinde alternatif boş saatler anında önerilir; tek tıkla 20 eşzamanlı talep yarışı
            simüle edilir.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunTest}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Zap className="w-4 h-4 text-teal-400" aria-hidden="true" />
          20 Eşzamanlı Talep Testi
        </button>
      </div>

      {/* Main 2-column split: Timeline on left, Booking form on right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Daily Timeline & Concurrency Panel */}
        <div className="xl:col-span-7 space-y-6">
          {/* Interactive Hourly Slot Grid */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {selectedStation?.name}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  <span className="font-mono">{selectedStation?.code}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{selectedStation?.operator}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>
                    {selectedStation?.connector} ({selectedStation?.powerKw} kW)
                  </span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{formatTurkishDate(selectedDate)}</span>
                </p>
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-400" aria-hidden="true" />
                  Boş
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-400" aria-hidden="true" />
                  Rezerveli
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-teal-600" aria-hidden="true" />
                  Seçili
                </span>
              </div>
            </div>

            {stationInMaintenance ? (
              <div className="p-4 rounded-md border border-red-200 bg-red-50 text-sm text-red-800 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-medium">Bu istasyon şu anda bakım modundadır.</div>
                  <p className="text-xs mt-1 text-red-700">
                    Rezervasyon oluşturulamaz. Sağdaki alternatif istasyon önerilerinden uygun bir
                    nokta seçebilir veya İşletme / Operatör rolüyle istasyonu tekrar açabilirsiniz.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {HOUR_SLOTS.map((hour) => {
                  const slotStart = `${String(hour).padStart(2, '0')}:00`;
                  const slotEnd = `${String(hour + 1).padStart(2, '0')}:00`;
                  const occupying = selectedStationReservations.find((r) =>
                    rangesOverlap(slotStart, slotEnd, r.startTime, r.endTime),
                  );
                  const isSelected =
                    timeRangeValid &&
                    rangesOverlap(slotStart, slotEnd, selectedStartTime, selectedEndTime);

                  let className =
                    'text-left p-2.5 rounded-md border transition-colors cursor-pointer min-h-[64px] flex flex-col justify-between';
                  if (isSelected && occupying) {
                    className += ' bg-red-50 border-red-500 text-red-900';
                  } else if (isSelected) {
                    className += ' bg-teal-700 border-teal-800 text-white';
                  } else if (occupying) {
                    className += ' bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100';
                  } else {
                    className +=
                      ' bg-emerald-50/60 border-emerald-200 text-slate-800 hover:border-teal-600 hover:bg-emerald-50';
                  }

                  return (
                    <button
                      key={hour}
                      type="button"
                      onClick={() => handleHourBlockClick(hour)}
                      className={className}
                      aria-label={`${slotStart}-${slotEnd} ${
                        occupying ? `Dolu (${occupying.plate})` : 'Boş'
                      }`}
                    >
                      <span className="font-mono tabular-nums text-xs font-semibold">
                        {slotStart}
                      </span>
                      <span
                        className={`text-[11px] truncate ${
                          isSelected && !occupying
                            ? 'text-teal-50'
                            : occupying
                              ? isSelected
                                ? 'text-red-700 font-medium'
                                : 'text-amber-800'
                              : 'text-emerald-800'
                        }`}
                      >
                        {isSelected && occupying
                          ? 'Çakışma'
                          : occupying
                            ? occupying.plate
                            : 'Boş'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>Saat bloğuna tıklayarak başlangıç saatini hızlıca seçebilirsiniz.</span>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overflowToWaitlist}
                  onChange={(e) => setOverflowToWaitlist(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>Eşzamanlı testte ilk 3 taşan talebi bekleme listesine yaz</span>
              </label>
            </div>
          </section>

          {/* Concurrency Test Output */}
          {lastConcurrencyTest && (
            <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    <h2 className="text-base font-semibold text-slate-900">
                      Eşzamanlı Talep Test Sonucu ({lastConcurrencyTest.batchId})
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {lastConcurrencyTest.stationName} · {formatTurkishDate(lastConcurrencyTest.date)}{' '}
                    · <span className="font-mono">{lastConcurrencyTest.startTime}–{lastConcurrencyTest.endTime}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRaceDetails((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  {showRaceDetails ? (
                    <>
                      Detayları Gizle <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    </>
                  ) : (
                    <>
                      20 Talebi Göster <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50">
                <div className="p-3">
                  <div className="text-[11px] text-slate-500">Toplam Talep</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                    {lastConcurrencyTest.totalRequests}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-500">Başarılı</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                    {lastConcurrencyTest.succeeded}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-500">Beklemeye Alınan</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-amber-700">
                    {lastConcurrencyTest.waitlisted}
                  </div>
                </div>
                <div className="p-3">
                  <div className="text-[11px] text-slate-500">Reddedilen</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-red-700">
                    {lastConcurrencyTest.rejected}
                  </div>
                </div>
                <div className="p-3 col-span-2 sm:col-span-1">
                  <div className="text-[11px] text-slate-500">Çift Rezervasyon</div>
                  <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700">
                    {lastConcurrencyTest.doubleBookedCount}
                  </div>
                </div>
              </div>

              {showRaceDetails && (
                <div className="max-h-64 overflow-y-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-slate-600">
                      <tr>
                        <th className="py-2 px-3">Sıra</th>
                        <th className="py-2 px-3">Talep Sahibi</th>
                        <th className="py-2 px-3">Plaka</th>
                        <th className="py-2 px-3 text-right">Gecikme</th>
                        <th className="py-2 px-3">Sonuç</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lastConcurrencyTest.results.map((r) => (
                        <tr
                          key={r.sequenceNo}
                          className={r.outcome === 'kazandi' ? 'bg-emerald-50/70' : ''}
                        >
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                            #{r.sequenceNo}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {r.requesterName}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-700">{r.plate}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-500">
                            +{r.submittedOffsetMs} ms
                          </td>
                          <td className="py-2 px-3">
                            {r.outcome === 'kazandi' ? (
                              <span className="font-medium text-emerald-700">
                                Onaylandı (Kazanan)
                              </span>
                            ) : r.outcome === 'beklemeye_alindi' ? (
                              <span className="font-medium text-amber-700">
                                Beklemeye Alındı
                              </span>
                            ) : (
                              <span className="font-medium text-red-700">
                                Engellendi
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right: Booking Form + Conflict Alert & Suggestions */}
        <div className="xl:col-span-5 space-y-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900">Rezervasyon Oluştur</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Aktif rol: <span className="font-medium text-slate-700">{ROLE_LABELS[activeRole]}</span>
              </p>
            </div>

            {feedback && (
              <div
                role="status"
                className={`p-3 rounded-md border text-xs font-medium flex items-start gap-2 ${
                  feedback.kind === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {feedback.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            <div>
              <label htmlFor="res-station" className="block text-xs font-medium text-slate-700 mb-1">
                Şarj İstasyonu
              </label>
              <select
                id="res-station"
                value={selectedStationId}
                onChange={(e) => {
                  onChangeStation(e.target.value);
                  setFeedback(null);
                }}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {stations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} · {st.operator} · {st.powerKw} kW
                    {st.status === StationStatus.Bakimda ? ' (Bakımda)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="res-date" className="block text-xs font-medium text-slate-700 mb-1">
                Tarih
              </label>
              <div className="relative">
                <CalendarDays
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="res-date"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    onChangeDate(e.target.value);
                    setFeedback(null);
                  }}
                  className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="res-start" className="block text-xs font-medium text-slate-700 mb-1">
                  Başlangıç Saati
                </label>
                <select
                  id="res-start"
                  value={selectedStartTime}
                  onChange={(e) => {
                    onChangeTimeRange(e.target.value, selectedEndTime);
                    setFeedback(null);
                  }}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                >
                  {TIME_OPTIONS.slice(0, -1).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="res-end" className="block text-xs font-medium text-slate-700 mb-1">
                  Bitiş Saati
                </label>
                <select
                  id="res-end"
                  value={selectedEndTime}
                  onChange={(e) => {
                    onChangeTimeRange(selectedStartTime, e.target.value);
                    setFeedback(null);
                  }}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                >
                  {TIME_OPTIONS.slice(1).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate-500 mr-1">Hızlı süre:</span>
              {[30, 60, 90, 120].map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => applyDuration(min)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded hover:bg-slate-200 font-mono tabular-nums cursor-pointer"
                >
                  {min} dk
                </button>
              ))}
            </div>

            {/* Live Conflict Warning & Suggestions */}
            {!timeRangeValid && (
              <div
                role="alert"
                className="p-3 rounded-md border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Bitiş saati başlangıç saatinden sonra olmalıdır.</span>
              </div>
            )}

            {(conflicts.length > 0 || stationInMaintenance) && timeRangeValid && (
              <div
                role="alert"
                className="p-3.5 rounded-md border border-amber-300 bg-amber-50 space-y-3"
              >
                <div className="flex items-start gap-2 text-amber-900">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="text-xs leading-relaxed">
                    <div className="font-semibold">
                      {stationInMaintenance
                        ? 'İstasyon bakımda olduğu için rezervasyon yapılamaz.'
                        : 'Zaman çakışması tespit edildi.'}
                    </div>
                    {conflicts.map((c) => (
                      <div key={c.id} className="mt-1 text-amber-800">
                        Mevcut kayıt: <span className="font-mono font-medium">{c.plate}</span> (
                        {c.userName}) ·{' '}
                        <span className="font-mono">
                          {c.startTime}–{c.endTime}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {suggestions.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-amber-200">
                    <div className="text-[11px] font-semibold text-amber-900">
                      Önerilen Alternatif Boş Slotlar
                    </div>
                    <div className="space-y-1.5">
                      {suggestions.map((sug, idx) => (
                        <button
                          key={`${sug.stationId}-${sug.startTime}-${idx}`}
                          type="button"
                          onClick={() => handleApplySuggestion(sug)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs bg-white border border-amber-200 rounded-md hover:border-teal-700 hover:bg-teal-50/40 transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 truncate">
                              {sug.kind === 'ayni_istasyon'
                                ? 'Aynı istasyon'
                                : `${sug.stationName} (${sug.operator})`}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                              {sug.startTime}–{sug.endTime} · {sug.connector} · {sug.powerKw} kW
                            </div>
                          </div>
                          <ArrowRight className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!stationInMaintenance && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!selectedStation) return;
                      onJoinWaitlist({
                        stationId: selectedStation.id,
                        date: selectedDate,
                        startTime: selectedStartTime,
                        endTime: selectedEndTime,
                        userName: userName.trim() || defaultIdentity.name,
                        plate: (plate.trim() || defaultIdentity.plate).toUpperCase(),
                        vehicleModel: vehicleModel.trim() || defaultIdentity.model,
                        source: 'cakisma',
                      });
                      setFeedback({
                        kind: 'success',
                        text: `${selectedStation.name} (${selectedStartTime}–${selectedEndTime}) için bekleme listesine eklendiniz. İptal olursa size otomatik öneri düşecektir.`,
                      });
                    }}
                    className="w-full py-2 px-3 text-xs font-medium text-amber-900 bg-white border border-amber-400 rounded-md hover:bg-amber-100 transition-colors cursor-pointer"
                  >
                    Bu Slot İçin Bekleme Listesine Katıl
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label htmlFor="res-user" className="block text-xs font-medium text-slate-700 mb-1">
                  Sürücü / Sorumlu Adı
                </label>
                <input
                  id="res-user"
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
              <div>
                <label htmlFor="res-plate" className="block text-xs font-medium text-slate-700 mb-1">
                  Araç Plakası
                </label>
                <input
                  id="res-plate"
                  type="text"
                  value={plate}
                  onChange={(e) => setPlate(e.target.value.toUpperCase())}
                  placeholder="34 EV 104"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono uppercase focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="res-model" className="block text-xs font-medium text-slate-700 mb-1">
                  Araç Modeli
                </label>
                <input
                  id="res-model"
                  type="text"
                  value={vehicleModel}
                  onChange={(e) => setVehicleModel(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
              <div>
                <label htmlFor="res-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Not (İsteğe bağlı)
                </label>
                <input
                  id="res-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Örn. Müşteri ziyareti"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
            </div>

            <button
              type="submit"
              className={`w-full h-10 px-4 text-sm font-medium rounded-md transition-colors cursor-pointer ${
                hasBlockingIssue
                  ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  : 'bg-teal-700 text-white hover:bg-teal-800'
              }`}
            >
              {hasBlockingIssue ? 'Çakışma Kontrolü ile Dene' : 'Rezervasyon Oluştur'}
            </button>
          </form>
        </div>
      </div>

      {/* Active Reservations Table for Selected Date */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Seçili Tarihteki Aktif Rezervasyonlar ({formatTurkishDate(selectedDate)})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              İptal edilen bir slotta bekleme listesi varsa sıradaki kullanıcıya otomatik öneri oluşturulur.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {activeDayReservations.length} aktif kayıt
          </span>
        </div>

        {activeDayReservations.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Bu tarih için henüz aktif rezervasyon bulunmuyor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Saat Aralığı</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">İstasyon</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Kullanıcı / Rol</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Plaka / Araç</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Kaynak</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {activeDayReservations.map((res) => {
                  const st = stations.find((s) => s.id === res.stationId);
                  return (
                    <tr key={res.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          {res.startTime}–{res.endTime}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">
                          {st?.name ?? res.stationId}
                        </div>
                        <div className="text-xs text-slate-500">
                          {st?.operator} · {st?.connector} · {st?.powerKw} kW
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-slate-900">{res.userName}</div>
                        <div className="text-xs text-slate-500">{ROLE_LABELS[res.userRole]}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-mono text-slate-900">{res.plate}</div>
                        <div className="text-xs text-slate-500">{res.vehicleModel}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {res.concurrencyBatchId ? (
                          <span className="font-mono text-teal-700">
                            Test ({res.concurrencyBatchId})
                          </span>
                        ) : (
                          'Standart Kayıt'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onCancelReservation(res.id);
                            setFeedback({
                              kind: 'success',
                              text: `${res.plate} (${res.startTime}–${res.endTime}) rezervasyonu iptal edildi. Varsa bekleme listesi sıradaki kayda önerildi.`,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          İptal Et
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
