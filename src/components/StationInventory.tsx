import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LayoutGrid,
  List,
  Plus,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  ConnectorType,
  Reservation,
  ReservationStatus,
  Station,
  StationStatus,
  STATION_STATUS_LABELS,
  UserRole,
} from '../types/reservation';
import { OPERATORS } from '../data/mockStations';

interface StationInventoryProps {
  stations: Station[];
  reservations: Reservation[];
  activeRole: UserRole;
  todayISO: string;
  onSelectStationForBooking: (stationId: string) => void;
  onToggleMaintenance: (stationId: string) => void;
  onAddStation: (station: Omit<Station, 'id'>) => void;
}

export const StationInventory: React.FC<StationInventoryProps> = ({
  stations,
  reservations,
  activeRole,
  todayISO,
  onSelectStationForBooking,
  onToggleMaintenance,
  onAddStation,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [operatorFilter, setOperatorFilter] = useState<string>('tumu');
  const [connectorFilter, setConnectorFilter] = useState<string>('tumu');
  const [statusFilter, setStatusFilter] = useState<string>('tumu');
  const [viewMode, setViewMode] = useState<'liste' | 'sema'>('liste');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add station form state (for İşletme / Operatör)
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newOperator, setNewOperator] = useState<string>(OPERATORS[0]);
  const [newCity, setNewCity] = useState('İstanbul');
  const [newDistrict, setNewDistrict] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newConnector, setNewConnector] = useState<ConnectorType>(ConnectorType.DCCCS2);
  const [newPowerKw, setNewPowerKw] = useState('120');
  const [newPrice, setNewPrice] = useState('8.5');
  const [newZone, setNewZone] = useState('Kat -1');
  const [newBay, setNewBay] = useState('S-01');
  const [formError, setFormError] = useState('');

  const activeReservationCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const res of reservations) {
      if (res.status === ReservationStatus.Aktif && res.date >= todayISO) {
        map[res.stationId] = (map[res.stationId] ?? 0) + 1;
      }
    }
    return map;
  }, [reservations, todayISO]);

  const uniqueOperators = useMemo(() => {
    const set = new Set<string>(stations.map((s) => s.operator));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [stations]);

  const filteredStations = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return stations.filter((st) => {
      if (operatorFilter !== 'tumu' && st.operator !== operatorFilter) return false;
      if (connectorFilter !== 'tumu' && st.connector !== connectorFilter) return false;
      if (statusFilter !== 'tumu' && st.status !== statusFilter) return false;
      if (q) {
        const haystack = `${st.name} ${st.code} ${st.operator} ${st.city} ${st.district} ${st.address} ${st.connector}`.toLocaleLowerCase(
          'tr-TR',
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [stations, searchQuery, operatorFilter, connectorFilter, statusFilter]);

  const groupedByOperator = useMemo(() => {
    const groups: Record<string, Station[]> = {};
    for (const st of filteredStations) {
      if (!groups[st.operator]) groups[st.operator] = [];
      groups[st.operator].push(st);
    }
    return Object.entries(groups).sort(([a], [b]) => a.localeCompare(b, 'tr'));
  }, [filteredStations]);

  const summaryCounts = useMemo(() => {
    let musait = 0;
    let rezerveli = 0;
    let bakimda = 0;
    for (const st of stations) {
      if (st.status === StationStatus.Musait) musait += 1;
      else if (st.status === StationStatus.Rezerveli) rezerveli += 1;
      else bakimda += 1;
    }
    return { total: stations.length, musait, rezerveli, bakimda };
  }, [stations]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setOperatorFilter('tumu');
    setConnectorFilter('tumu');
    setStatusFilter('tumu');
  };

  const handleCreateStation = (e: React.FormEvent) => {
    e.preventDefault();
    const power = Number(newPowerKw);
    const price = Number(newPrice);
    if (!newName.trim() || !newCode.trim() || !newDistrict.trim()) {
      setFormError('İstasyon adı, kodu ve ilçe alanları zorunludur.');
      return;
    }
    if (Number.isNaN(power) || power < 3 || power > 500) {
      setFormError('Güç değeri 3–500 kW arasında olmalıdır.');
      return;
    }
    if (Number.isNaN(price) || price <= 0) {
      setFormError('Birim fiyat sıfırdan büyük olmalıdır.');
      return;
    }
    onAddStation({
      code: newCode.trim().toUpperCase(),
      name: newName.trim(),
      operator: newOperator,
      city: newCity.trim() || 'İstanbul',
      district: newDistrict.trim(),
      address: newAddress.trim() || 'Ortak kurumsal park alanı',
      connector: newConnector,
      powerKw: power,
      status: StationStatus.Musait,
      pricePerKwh: price,
      zone: newZone.trim() || 'Zemin',
      bayNumber: newBay.trim() || 'A-01',
      sharedAccess: true,
    });
    setNewName('');
    setNewCode('');
    setNewDistrict('');
    setNewAddress('');
    setFormError('');
    setShowAddForm(false);
  };

  const renderStatus = (status: StationStatus) => {
    if (status === StationStatus.Musait) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {STATION_STATUS_LABELS[status]}
        </span>
      );
    }
    if (status === StationStatus.Rezerveli) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {STATION_STATUS_LABELS[status]}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <Wrench className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        {STATION_STATUS_LABELS[status]}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & KPI Strip */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Ortak İstasyon Şeması ve Envanter
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Farklı işletmelerin ortak kullanıma açtığı AC/DC şarj noktalarını ortak veri şemasıyla
            görüntüleyin, filtreleyin ve müsait slotlara hızlı rezervasyon başlatın.
          </p>
        </div>
        {activeRole === UserRole.IsletmeOperator && (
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
                Yeni İstasyon Ekle
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline KPI row (flat hairline dividers, no card soup) */}
      <div className="grid grid-cols-2 md:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y md:divide-y-0 md:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Toplam Nokta</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {summaryCounts.total}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">{uniqueOperators.length} ortak işletme</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Müsait</div>
          <div className="mt-1 text-2xl font-semibold text-emerald-700 font-mono tabular-nums">
            {summaryCounts.musait}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Anlık rezervasyona açık</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Rezerveli</div>
          <div className="mt-1 text-2xl font-semibold text-amber-700 font-mono tabular-nums">
            {summaryCounts.rezerveli}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Aktif slot kaydı var</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Bakımda</div>
          <div className="mt-1 text-2xl font-semibold text-red-700 font-mono tabular-nums">
            {summaryCounts.bakimda}
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Rezervasyona geçici kapalı</div>
        </div>
      </div>

      {/* Operator Role: Add new station inline panel */}
      {showAddForm && activeRole === UserRole.IsletmeOperator && (
        <form
          onSubmit={handleCreateStation}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Ortak Şemaya Yeni İstasyon Tanımla
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                İşletme / Operatör rolüyle eklenen istasyonlar anında tüm kullanıcıların takvimine yansır.
              </p>
            </div>
          </div>
          {formError && (
            <div
              role="alert"
              className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2"
            >
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="st-code" className="block text-xs font-medium text-slate-700 mb-1">
                İstasyon Kodu
              </label>
              <input
                id="st-code"
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="IST-BJK-02"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700 font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="st-name" className="block text-xs font-medium text-slate-700 mb-1">
                İstasyon Adı
              </label>
              <input
                id="st-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Beşiktaş İskele Hızlı Şarj"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="st-operator" className="block text-xs font-medium text-slate-700 mb-1">
                İşletme
              </label>
              <select
                id="st-operator"
                value={newOperator}
                onChange={(e) => setNewOperator(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="st-city" className="block text-xs font-medium text-slate-700 mb-1">
                Şehir
              </label>
              <input
                id="st-city"
                type="text"
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="st-district" className="block text-xs font-medium text-slate-700 mb-1">
                İlçe
              </label>
              <input
                id="st-district"
                type="text"
                value={newDistrict}
                onChange={(e) => setNewDistrict(e.target.value)}
                placeholder="Beşiktaş"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="st-address" className="block text-xs font-medium text-slate-700 mb-1">
                Adres / Konum Notu
              </label>
              <input
                id="st-address"
                type="text"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Barbaros Bulvarı No:10 Açık Otopark"
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="st-connector" className="block text-xs font-medium text-slate-700 mb-1">
                Konektör Tipi
              </label>
              <select
                id="st-connector"
                value={newConnector}
                onChange={(e) => setNewConnector(e.target.value as ConnectorType)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              >
                {Object.values(ConnectorType).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="st-power" className="block text-xs font-medium text-slate-700 mb-1">
                Güç (kW)
              </label>
              <input
                id="st-power"
                type="number"
                min={3}
                max={500}
                value={newPowerKw}
                onChange={(e) => setNewPowerKw(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono tabular-nums focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div>
              <label htmlFor="st-price" className="block text-xs font-medium text-slate-700 mb-1">
                Tarife (TL/kWh)
              </label>
              <input
                id="st-price"
                type="number"
                step="0.1"
                min={1}
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono tabular-nums focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="st-zone" className="block text-xs font-medium text-slate-700 mb-1">
                  Alan
                </label>
                <input
                  id="st-zone"
                  type="text"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
              <div>
                <label htmlFor="st-bay" className="block text-xs font-medium text-slate-700 mb-1">
                  Peron
                </label>
                <input
                  id="st-bay"
                  type="text"
                  value={newBay}
                  onChange={(e) => setNewBay(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 font-mono focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
                />
              </div>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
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
              İstasyonu Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label htmlFor="station-search" className="block text-xs font-medium text-slate-700 mb-1">
              Hızlı Arama
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="station-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="İstasyon adı, kod, ilçe veya işletme ara..."
                className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label htmlFor="operator-filter" className="block text-xs font-medium text-slate-700 mb-1">
              İşletme
            </label>
            <select
              id="operator-filter"
              value={operatorFilter}
              onChange={(e) => setOperatorFilter(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            >
              <option value="tumu">Tüm İşletmeler</option>
              {uniqueOperators.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="connector-filter" className="block text-xs font-medium text-slate-700 mb-1">
              Konektör
            </label>
            <select
              id="connector-filter"
              value={connectorFilter}
              onChange={(e) => setConnectorFilter(e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:border-teal-700 focus:ring-1 focus:ring-teal-700"
            >
              <option value="tumu">Tümü (AC/DC)</option>
              {Object.values(ConnectorType).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-1 bg-slate-100 p-1 rounded-md h-10">
            <button
              type="button"
              onClick={() => setViewMode('liste')}
              aria-pressed={viewMode === 'liste'}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-full px-2.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'liste'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              Liste
            </button>
            <button
              type="button"
              onClick={() => setViewMode('sema')}
              aria-pressed={viewMode === 'sema'}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-full px-2.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'sema'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              Şema
            </button>
          </div>
        </div>

        {/* Availability segmented filter */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto" role="group" aria-label="Müsaitlik filtresi">
            {[
              { id: 'tumu', label: `Tümü (${stations.length})` },
              { id: StationStatus.Musait, label: `Müsait (${summaryCounts.musait})` },
              { id: StationStatus.Rezerveli, label: `Rezerveli (${summaryCounts.rezerveli})` },
              { id: StationStatus.Bakimda, label: `Bakımda (${summaryCounts.bakimda})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                aria-pressed={statusFilter === item.id}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500 tabular-nums">
            <span className="font-medium text-slate-700">{filteredStations.length}</span> istasyon
            gösteriliyor
            {(searchQuery || operatorFilter !== 'tumu' || connectorFilter !== 'tumu' || statusFilter !== 'tumu') && (
              <>
                <span className="mx-2" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  Filtreleri Temizle
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredStations.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
          <p className="text-sm font-medium text-slate-900">Eşleşen şarj istasyonu bulunamadı.</p>
          <p className="mt-1 text-xs text-slate-500">
            Arama terimini veya seçili işletme, konektör ve durum filtrelerini değiştirin.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 px-4 py-2 text-sm font-medium text-teal-700 bg-white border border-teal-700 rounded-md hover:bg-teal-50 cursor-pointer"
          >
            Tüm İstasyonları Göster
          </button>
        </div>
      ) : viewMode === 'liste' ? (
        /* High-density Data Table View */
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">İstasyon / Kod</th>
                  <th className="py-3 px-4 whitespace-nowrap">İşletme</th>
                  <th className="py-3 px-4 whitespace-nowrap">Konektör &amp; Güç</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Tarife</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Aktif Slot</th>
                  <th className="py-3 px-4 whitespace-nowrap">Durum</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredStations.map((st) => {
                  const resCount = activeReservationCounts[st.id] ?? 0;
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 align-middle">
                        <div className="font-medium text-slate-900">{st.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                          <span className="font-mono">{st.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {st.city}, {st.district}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {st.zone} / {st.bayNumber}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle text-slate-700 whitespace-nowrap">
                        {st.operator}
                      </td>
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <span className="text-slate-900">{st.connector}</span>
                        <span className="mx-1.5 text-slate-300" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {st.powerKw} kW
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {st.pricePerKwh.toFixed(2)} TL/kWh
                      </td>
                      <td className="py-3 px-4 align-middle text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {resCount}
                      </td>
                      <td className="py-3 px-4 align-middle">{renderStatus(st.status)}</td>
                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {activeRole === UserRole.IsletmeOperator && (
                            <button
                              type="button"
                              onClick={() => onToggleMaintenance(st.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              {st.status === StationStatus.Bakimda ? 'Bakımdan Çıkar' : 'Bakıma Al'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectStationForBooking(st.id)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                              st.status === StationStatus.Bakimda
                                ? 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                                : 'text-teal-700 bg-white border border-teal-700 hover:bg-teal-50'
                            }`}
                          >
                            {st.status === StationStatus.Bakimda ? 'Takvimi Gör' : 'Slot Ayırt'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Shared Station Schema grouped by operator */
        <div className="space-y-6">
          {groupedByOperator.map(([operator, items]) => (
            <section key={operator} className="space-y-3">
              <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
                <h2 className="text-base font-semibold text-slate-900">{operator}</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {items.length} ortak nokta
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {items.map((st) => {
                  const resCount = activeReservationCounts[st.id] ?? 0;
                  return (
                    <article
                      key={st.id}
                      className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-mono">{st.code}</span>
                          {renderStatus(st.status)}
                        </div>
                        <h3 className="text-base font-semibold text-slate-900 leading-snug">
                          {st.name}
                        </h3>
                        <p className="text-xs text-slate-600">
                          {st.city}, {st.district} · {st.address}
                        </p>
                        <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <div className="text-slate-500">Konektör</div>
                            <div className="font-medium text-slate-900 mt-0.5">{st.connector}</div>
                          </div>
                          <div>
                            <div className="text-slate-500">Güç</div>
                            <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                              {st.powerKw} kW
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Tarife</div>
                            <div className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                              {st.pricePerKwh.toFixed(1)} TL
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          {st.zone} / {st.bayNumber} · {resCount} aktif slot
                        </span>
                        <div className="flex items-center gap-2">
                          {activeRole === UserRole.IsletmeOperator && (
                            <button
                              type="button"
                              onClick={() => onToggleMaintenance(st.id)}
                              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                            >
                              {st.status === StationStatus.Bakimda ? 'Aç' : 'Bakım'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectStationForBooking(st.id)}
                            className="px-3 py-1.5 text-xs font-medium text-teal-700 bg-white border border-teal-700 rounded-md hover:bg-teal-50 whitespace-nowrap cursor-pointer"
                          >
                            Slot Ayırt
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
