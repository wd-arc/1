import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  Info,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppNotification,
  ROLE_LABELS,
  Station,
  UserRole,
  WAITLIST_STATUS_LABELS,
  WaitlistEntry,
  WaitlistStatus,
} from '../types/reservation';
import {
  DAY_END_MINUTES,
  DAY_START_MINUTES,
  formatTimestampTR,
  formatTurkishDate,
  minutesToTime,
  timeToMinutes,
} from '../utils/scheduling';

interface WaitlistPanelProps {
  stations: Station[];
  waitlist: WaitlistEntry[];
  notifications: AppNotification[];
  activeRole: UserRole;
  todayISO: string;
  onAddWaitlist: (payload: {
    stationId: string;
    date: string;
    startTime: string;
    endTime: string;
    userName: string;
    plate: string;
    vehicleModel: string;
    source: 'manuel';
  }) => void;
  onAcceptOffer: (waitlistId: string) => { ok: boolean; message: string };
  onRemoveWaitlist: (waitlistId: string) => void;
  onMarkAllRead: () => void;
}

const TIME_OPTIONS: string[] = [];
for (let m = DAY_START_MINUTES; m <= DAY_END_MINUTES; m += 30) {
  TIME_OPTIONS.push(minutesToTime(m));
}

export const WaitlistPanel: React.FC<WaitlistPanelProps> = ({
  stations,
  waitlist,
  notifications,
  activeRole,
  todayISO,
  onAddWaitlist,
  onAcceptOffer,
  onRemoveWaitlist,
  onMarkAllRead,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [stationId, setStationId] = useState(stations[0]?.id ?? 'st-01');
  const [date, setDate] = useState(todayISO);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [userName, setUserName] = useState(
    activeRole === UserRole.FiloYoneticisi ? 'Emre Yıldız' : 'Kerem Aydın',
  );
  const [plate, setPlate] = useState('34 WL 810');
  const [vehicleModel, setVehicleModel] = useState('Togg T10X');
  const [statusMessage, setStatusMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [filterStatus, setFilterStatus] = useState<'aktif' | 'tumu'>('aktif');

  const offeredEntries = useMemo(
    () => waitlist.filter((w) => w.status === WaitlistStatus.Onerildi),
    [waitlist],
  );

  const visibleEntries = useMemo(() => {
    const base =
      filterStatus === 'aktif'
        ? waitlist.filter(
            (w) =>
              w.status === WaitlistStatus.Bekliyor || w.status === WaitlistStatus.Onerildi,
          )
        : waitlist;
    return [...base].sort((a, b) => {
      if (a.status === WaitlistStatus.Onerildi && b.status !== WaitlistStatus.Onerildi) return -1;
      if (b.status === WaitlistStatus.Onerildi && a.status !== WaitlistStatus.Onerildi) return 1;
      return a.createdAt.localeCompare(b.createdAt);
    });
  }, [waitlist, filterStatus]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userName.trim() || !plate.trim()) {
      setStatusMessage({ kind: 'err', text: 'Lütfen ad soyad ve plaka bilgisini girin.' });
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setStatusMessage({ kind: 'err', text: 'Bitiş saati başlangıç saatinden sonra olmalıdır.' });
      return;
    }
    onAddWaitlist({
      stationId,
      date,
      startTime,
      endTime,
      userName: userName.trim(),
      plate: plate.trim().toUpperCase(),
      vehicleModel: vehicleModel.trim() || 'Elektrikli Araç',
      source: 'manuel',
    });
    setStatusMessage({
      kind: 'ok',
      text: `${plate.trim().toUpperCase()} bekleme listesine eklendi. Slot iptalinde otomatik öneri alacaksınız.`,
    });
    setShowAddForm(false);
  };

  const renderStatus = (status: WaitlistStatus) => {
    switch (status) {
      case WaitlistStatus.Onerildi:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {WAITLIST_STATUS_LABELS[status]}
          </span>
        );
      case WaitlistStatus.Bekliyor:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {WAITLIST_STATUS_LABELS[status]}
          </span>
        );
      case WaitlistStatus.Onaylandi:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {WAITLIST_STATUS_LABELS[status]}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 whitespace-nowrap">
            {WAITLIST_STATUS_LABELS[status]}
          </span>
        );
    }
  };

  const getNotificationIcon = (type: AppNotification['type']) => {
    if (type === 'teklif') {
      return <Sparkles className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" aria-hidden="true" />;
    }
    if (type === 'basari') {
      return <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />;
    }
    if (type === 'uyari') {
      return <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />;
    }
    return <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Bekleme Listesi ve Bildirim Akışı
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Dolu slotlar için bekleme sırasını yönetin. Aktif bir rezervasyon iptal edildiğinde,
            sıradaki kullanıcıya otomatik olarak slot önerisi ve bildirim iletilir.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showAddForm ? (
            <>
              <X className="w-4 h-4" aria-hidden="true" />
              Formu Kapat
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" aria-hidden="true" />
              Bekleme Listesine Ekle
            </>
          )}
        </button>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`p-3 rounded-md border text-xs font-medium flex items-center justify-between gap-2 ${
            statusMessage.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Mesajı kapat"
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Auto-offered alert strip if a slot opened up */}
      {offeredEntries.length > 0 && (
        <section className="bg-teal-50 border border-teal-200 rounded-lg p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-teal-950">
                Boşalan Slot İçin Otomatik Öneri Hazır ({offeredEntries.length})
              </h2>
              <p className="text-xs text-teal-800 mt-0.5">
                İptal edilen rezervasyon nedeniyle sıradaki kullanıcıya slot ayrıldı. Onaylandığında
                doğrudan rezervasyon takvimine işlenir.
              </p>
            </div>
          </div>
          <div className="space-y-2">
            {offeredEntries.map((entry) => {
              const st = stations.find((s) => s.id === entry.stationId);
              return (
                <div
                  key={entry.id}
                  className="bg-white border border-teal-200 rounded-md px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="text-sm">
                    <div className="font-medium text-slate-900">
                      {entry.userName} · <span className="font-mono">{entry.plate}</span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {st?.name ?? entry.stationId} · {formatTurkishDate(entry.date)} ·{' '}
                      <span className="font-mono">
                        {entry.startTime}–{entry.endTime}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const res = onAcceptOffer(entry.id);
                      setStatusMessage({ kind: res.ok ? 'ok' : 'err', text: res.message });
                    }}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 whitespace-nowrap cursor-pointer"
                  >
                    Rezervasyonu Onayla
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Manual waitlist registration form */}
      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Yeni Bekleme Listesi Kaydı</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="wl-station" className="block text-xs font-medium text-slate-700 mb-1">
                İstasyon
              </label>
              <select
                id="wl-station"
                value={stationId}
                onChange={(e) => setStationId(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {stations.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} · {st.operator} ({st.powerKw} kW)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="wl-date" className="block text-xs font-medium text-slate-700 mb-1">
                Tarih
              </label>
              <input
                id="wl-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="wl-start" className="block text-xs font-medium text-slate-700 mb-1">
                Başlangıç
              </label>
              <select
                id="wl-start"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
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
              <label htmlFor="wl-end" className="block text-xs font-medium text-slate-700 mb-1">
                Bitiş
              </label>
              <select
                id="wl-end"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {TIME_OPTIONS.slice(1).map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="wl-user" className="block text-xs font-medium text-slate-700 mb-1">
                Ad Soyad
              </label>
              <input
                id="wl-user"
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="wl-plate" className="block text-xs font-medium text-slate-700 mb-1">
                Araç Plakası
              </label>
              <input
                id="wl-plate"
                type="text"
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono uppercase focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="wl-model" className="block text-xs font-medium text-slate-700 mb-1">
                Araç Modeli
              </label>
              <input
                id="wl-model"
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
            >
              Listeye Kaydet
            </button>
          </div>
        </form>
      )}

      {/* 2-column layout: Queue Table + Notification Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Bekleme Kuyruğu</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Aynı istasyon ve saat aralığı için kayıt sırasına (FIFO) göre öneri yapılır.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
              <button
                type="button"
                onClick={() => setFilterStatus('aktif')}
                aria-pressed={filterStatus === 'aktif'}
                className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                  filterStatus === 'aktif'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Aktif Sıra
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('tumu')}
                aria-pressed={filterStatus === 'tumu'}
                className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                  filterStatus === 'tumu'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tüm Geçmiş ({waitlist.length})
              </button>
            </div>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Bu görünümde bekleme listesi kaydı bulunmuyor.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-4 whitespace-nowrap">İstasyon / Zaman</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Kullanıcı</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Plaka</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Kaynak</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Durum</th>
                    <th className="py-2.5 px-4 whitespace-nowrap text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visibleEntries.map((entry) => {
                    const st = stations.find((s) => s.id === entry.stationId);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">
                            {st?.name ?? entry.stationId}
                          </div>
                          <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                            {entry.date} · {entry.startTime}–{entry.endTime}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="text-slate-900">{entry.userName}</div>
                          <div className="text-xs text-slate-500">
                            {ROLE_LABELS[entry.userRole]}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-mono text-slate-900">{entry.plate}</div>
                          <div className="text-xs text-slate-500">{entry.vehicleModel}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {entry.source === 'es_zamanli_test'
                            ? 'Eşzamanlı Test'
                            : entry.source === 'cakisma'
                              ? 'Çakışma Talebi'
                              : 'Manuel Kayıt'}
                        </td>
                        <td className="py-3 px-4">{renderStatus(entry.status)}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {entry.status === WaitlistStatus.Onerildi && (
                              <button
                                type="button"
                                onClick={() => {
                                  const res = onAcceptOffer(entry.id);
                                  setStatusMessage({
                                    kind: res.ok ? 'ok' : 'err',
                                    text: res.message,
                                  });
                                }}
                                className="px-2.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 cursor-pointer"
                              >
                                Onayla
                              </button>
                            )}
                            {(entry.status === WaitlistStatus.Bekliyor ||
                              entry.status === WaitlistStatus.Onerildi) && (
                              <button
                                type="button"
                                onClick={() => onRemoveWaitlist(entry.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Çıkar
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Notification Feed */}
        <section className="xl:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Bildirim Akışı
                {unreadCount > 0 && (
                  <span className="ml-1.5 text-xs font-mono tabular-nums text-teal-700">
                    ({unreadCount})
                  </span>
                )}
              </h2>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                Tümünü Okundu Yap
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Henüz bildirim yok.</div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
              {notifications.map((ntf) => (
                <li
                  key={ntf.id}
                  className={`p-4 flex items-start gap-3 ${
                    ntf.read ? 'bg-white' : 'bg-slate-50/90'
                  }`}
                >
                  {getNotificationIcon(ntf.type)}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`text-xs ${
                          ntf.read ? 'font-medium text-slate-700' : 'font-semibold text-slate-900'
                        }`}
                      >
                        {ntf.title}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                        {formatTimestampTR(ntf.timestamp).split(' ')[1] ?? ''}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ntf.message}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
};
