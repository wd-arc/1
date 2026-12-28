export const PROJECT_META = {
  code: '2403013008',
  shortName: 'EV-SLOT',
  fullTitle: 'Elektrikli Araç Şarj Rezervasyonu',
  version: 'v1.0',
  deliveryDate: '28.12.2026',
  coordinator: 'Merve Çelik (TR)',
  durationLabel: '8 Ay (M1–M8)',
  runtimeNote: 'Harici API anahtarı / .env gerektirmez; tarayıcıda localStorage ile çalışır.',
} as const;

export interface WorkPackageItem {
  id: string;
  code: string;
  title: string;
  summary: string;
  lead: string;
  monthsLabel: string;
  activeMonths: number[];
  deliverable: string;
}

export const WORK_PACKAGES: WorkPackageItem[] = [
  {
    id: 'wp1',
    code: 'WP1',
    title: 'Yönetim',
    summary: 'Takvim, risk ve kalite takibi',
    lead: 'Koordinatör',
    monthsLabel: 'M1–M8',
    activeMonths: [1, 2, 3, 4, 5, 6, 7, 8],
    deliverable: 'D1.1 Yönetim planı',
  },
  {
    id: 'wp2',
    code: 'WP2',
    title: 'İhtiyaç ve tasarım',
    summary: 'Gereksinimler (FG/KG), mimari ve veri modeli',
    lead: 'Teknik ortak',
    monthsLabel: 'M1–M3',
    activeMonths: [1, 2, 3],
    deliverable: 'D2.1 Tasarım paketi',
  },
  {
    id: 'wp3',
    code: 'WP3',
    title: 'Geliştirme',
    summary: 'React/Vite prototipi ve 20 eşzamanlı talep testi',
    lead: 'Teknik ortak',
    monthsLabel: 'M3–M6',
    activeMonths: [3, 4, 5, 6],
    deliverable: 'D3.1 Çalışan prototip',
  },
  {
    id: 'wp4',
    code: 'WP4',
    title: 'Pilot ve değerlendirme',
    summary: 'Kabul testleri ve pilot karşılaştırması',
    lead: 'Pilot lideri',
    monthsLabel: 'M6–M8',
    activeMonths: [6, 7, 8],
    deliverable: 'D4.1 Pilot raporu',
  },
  {
    id: 'wp5',
    code: 'WP5',
    title: 'İletişim ve kullanım',
    summary: 'Yaygınlaştırma, README.md ve sunum',
    lead: 'Koordinatör',
    monthsLabel: 'M1–M8',
    activeMonths: [1, 2, 3, 4, 5, 6, 7, 8],
    deliverable: 'D5.1 Sürdürülebilirlik planı',
  },
];

export interface DeliverableItem {
  code: string;
  kind: 'Teslim' | 'Kilometre taşı';
  name: string;
  month: string;
  owner: string;
  evidence: string;
}

export const DELIVERABLES: DeliverableItem[] = [
  {
    code: 'D1.1',
    kind: 'Teslim',
    name: 'Yönetim planı',
    month: 'M2',
    owner: 'Koordinatör',
    evidence: 'Gantt ve risk tablosu',
  },
  {
    code: 'D2.1',
    kind: 'Teslim',
    name: 'Tasarım paketi',
    month: 'M3',
    owner: 'Teknik ortak',
    evidence: 'FG/KG listesi ve mimari diyagram',
  },
  {
    code: 'D3.1',
    kind: 'Teslim',
    name: 'Çalışan prototip',
    month: 'M6',
    owner: 'Teknik ortak',
    evidence: 'Depo/Drive linki, README.md ve demo bağlantısı',
  },
  {
    code: 'MS1',
    kind: 'Kilometre taşı',
    name: 'Pilot başlamaya hazır',
    month: 'M6',
    owner: 'Pilot lideri',
    evidence: 'TV-01 ve TV-02 kabul testleri onayı',
  },
  {
    code: 'D4.1',
    kind: 'Teslim',
    name: 'Pilot raporu',
    month: 'M8',
    owner: 'Pilot lideri',
    evidence: 'Test sonuçları ve gözlem özeti',
  },
  {
    code: 'D5.1',
    kind: 'Teslim',
    name: 'Sürdürülebilirlik planı',
    month: 'M8',
    owner: 'Koordinatör',
    evidence: 'Final başvuru dosyası ve sunum',
  },
];
