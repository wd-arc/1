export enum UserRole {
  Surucu = 'surucu',
  FiloYoneticisi = 'filo_yoneticisi',
  IsletmeOperator = 'isletme_operator',
}

export enum ConnectorType {
  ACType2 = 'AC Type 2',
  DCCCS2 = 'DC CCS2',
  DCCHAdeMO = 'DC CHAdeMO',
}

export enum StationStatus {
  Musait = 'musait',
  Rezerveli = 'rezerveli',
  Bakimda = 'bakimda',
}

export enum ReservationStatus {
  Aktif = 'aktif',
  Iptal = 'iptal',
  Tamamlandi = 'tamamlandi',
}

export enum WaitlistStatus {
  Bekliyor = 'bekliyor',
  Onerildi = 'onerildi',
  Onaylandi = 'onaylandi',
  Iptal = 'iptal',
}

export enum FleetChargeStatus {
  Planlandi = 'planlandi',
  SarjEdiliyor = 'sarj_ediliyor',
  Tamamlandi = 'tamamlandi',
  Beklemede = 'beklemede',
  CakismaVar = 'cakisma_var',
}

export enum VerificationStatus {
  Gecti = 'gecti',
  Kaldi = 'kaldi',
  Beklemede = 'beklemede',
}

export interface Station {
  id: string;
  code: string;
  name: string;
  operator: string;
  city: string;
  district: string;
  address: string;
  connector: ConnectorType;
  powerKw: number;
  status: StationStatus;
  pricePerKwh: number;
  zone: string;
  bayNumber: string;
  sharedAccess: boolean;
}

export interface Reservation {
  id: string;
  stationId: string;
  date: string;
  startTime: string;
  endTime: string;
  userName: string;
  userRole: UserRole;
  plate: string;
  vehicleModel: string;
  status: ReservationStatus;
  createdAt: string;
  notes?: string;
  concurrencyBatchId?: string;
}

export interface ConflictLogEntry {
  id: string;
  timestamp: string;
  stationId: string;
  stationName: string;
  date: string;
  startTime: string;
  endTime: string;
  requesterName: string;
  requesterRole: UserRole;
  plate: string;
  outcome: 'cakisma_engellendi' | 'beklemeye_alindi' | 'es_zamanli_reddedildi' | 'bakim_engeli';
  reason: string;
  batchId?: string;
  sequenceNo?: number;
}

export interface WaitlistEntry {
  id: string;
  stationId: string;
  date: string;
  startTime: string;
  endTime: string;
  userName: string;
  userRole: UserRole;
  plate: string;
  vehicleModel: string;
  status: WaitlistStatus;
  createdAt: string;
  offeredAt?: string;
  source?: 'manuel' | 'cakisma' | 'es_zamanli_test';
}

export interface FleetVehicle {
  id: string;
  plate: string;
  model: string;
  batteryPct: number;
  assignedDriver: string;
  depot: string;
  plannedStationId: string;
  plannedDate: string;
  plannedStart: string;
  plannedEnd: string;
  targetSocPct: number;
  status: FleetChargeStatus;
}

export interface VerificationTest {
  id: string;
  code: string;
  title: string;
  criterion: string;
  status: VerificationStatus;
  lastRunAt?: string;
  detail: string;
}

export interface AppNotification {
  id: string;
  timestamp: string;
  title: string;
  message: string;
  type: 'bilgi' | 'uyari' | 'basari' | 'teklif';
  read: boolean;
  relatedWaitlistId?: string;
}

export interface ConcurrencyRequestResult {
  sequenceNo: number;
  requesterName: string;
  plate: string;
  submittedOffsetMs: number;
  outcome: 'kazandi' | 'reddedildi' | 'beklemeye_alindi';
  reason: string;
}

export interface ConcurrencyTestSummary {
  batchId: string;
  stationId: string;
  stationName: string;
  date: string;
  startTime: string;
  endTime: string;
  totalRequests: number;
  succeeded: number;
  rejected: number;
  waitlisted: number;
  doubleBookedCount: number;
  durationMs: number;
  executedAt: string;
  results: ConcurrencyRequestResult[];
}

export interface TimeSlotSuggestion {
  kind: 'ayni_istasyon' | 'alternatif_istasyon';
  stationId: string;
  stationName: string;
  stationCode: string;
  operator: string;
  connector: ConnectorType;
  powerKw: number;
  date: string;
  startTime: string;
  endTime: string;
}

export interface AppStateSnapshot {
  stations: Station[];
  reservations: Reservation[];
  waitlist: WaitlistEntry[];
  conflictLogs: ConflictLogEntry[];
  fleetVehicles: FleetVehicle[];
  verificationTests: VerificationTest[];
  notifications: AppNotification[];
  lastConcurrencyTest: ConcurrencyTestSummary | null;
}

export const ROLE_LABELS: Record<UserRole, string> = {
  [UserRole.Surucu]: 'Sürücü',
  [UserRole.FiloYoneticisi]: 'Filo Yöneticisi',
  [UserRole.IsletmeOperator]: 'İşletme / Operatör',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  [UserRole.Surucu]: 'Bireysel şarj noktası arama, rezervasyon ve bekleme listesi takibi.',
  [UserRole.FiloYoneticisi]: 'Çoklu araç şarj planlaması, çakışma raporu ve kabul ölçütü doğrulama.',
  [UserRole.IsletmeOperator]: 'Farklı işletmelere ait ortak istasyon şeması, bakım ve slot yönetimi.',
};

export const STATION_STATUS_LABELS: Record<StationStatus, string> = {
  [StationStatus.Musait]: 'Müsait',
  [StationStatus.Rezerveli]: 'Rezerveli',
  [StationStatus.Bakimda]: 'Bakımda',
};

export const WAITLIST_STATUS_LABELS: Record<WaitlistStatus, string> = {
  [WaitlistStatus.Bekliyor]: 'Sırada Bekliyor',
  [WaitlistStatus.Onerildi]: 'Slot Önerildi',
  [WaitlistStatus.Onaylandi]: 'Onaylandı',
  [WaitlistStatus.Iptal]: 'İptal Edildi',
};

export const FLEET_STATUS_LABELS: Record<FleetChargeStatus, string> = {
  [FleetChargeStatus.Planlandi]: 'Planlandı',
  [FleetChargeStatus.SarjEdiliyor]: 'Şarj Ediliyor',
  [FleetChargeStatus.Tamamlandi]: 'Tamamlandı',
  [FleetChargeStatus.Beklemede]: 'Beklemede',
  [FleetChargeStatus.CakismaVar]: 'Çakışma Var',
};
