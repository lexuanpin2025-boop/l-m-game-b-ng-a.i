export type CompetitionId =
  | 'world_cup'
  | 'euro'
  | 'asian_cup'
  | 'champions_league'
  | 'premier_league'
  | 'laliga'
  | 'custom';

export type TournamentFormatType = 'knockout' | 'group_knockout' | 'league';

export interface PresetTeam {
  name: string;
  tag: string;
  colorHex: string;
  secondaryHex?: string;
  logoUrl?: string;
  rating: number; // 65..95 used for realistic AI simulation
}

export interface CompetitionSeason {
  id: string;
  label: string;
  teamCount?: number;
  groupCount?: number;
  advancePerGroup?: number;
  bestThirdCount?: number;
  formatSummary?: string;
  teams: PresetTeam[];
}

export interface CompetitionPreset {
  id: CompetitionId;
  name: string;
  shortName: string;
  kind: 'national' | 'club';
  accentHex: string;
  formatType: TournamentFormatType;
  teamCount: number;
  groupCount?: number;
  advancePerGroup?: number;
  bestThirdCount?: number;
  doubleLeg?: boolean;
  description: string;
  formatSummary: string;
  seasons: CompetitionSeason[];
}

// Reusable team dictionaries so every season has authentic rosters & accurate colors
const NT: Record<string, PresetTeam> = {
  ARG: { name: 'Argentina', tag: 'ARG', colorHex: '#74acdf', rating: 94 },
  FRA: { name: 'Pháp', tag: 'FRA', colorHex: '#1d4ed8', rating: 93 },
  BRA: { name: 'Brazil', tag: 'BRA', colorHex: '#eab308', rating: 92 },
  ENG: { name: 'Anh', tag: 'ENG', colorHex: '#e2e8f0', rating: 91 },
  ESP: { name: 'Tây Ban Nha', tag: 'ESP', colorHex: '#dc2626', rating: 93 },
  GER: { name: 'Đức', tag: 'GER', colorHex: '#cbd5e1', rating: 89 },
  POR: { name: 'Bồ Đào Nha', tag: 'POR', colorHex: '#b91c1c', rating: 90 },
  NED: { name: 'Hà Lan', tag: 'NED', colorHex: '#f97316', rating: 88 },
  ITA: { name: 'Ý', tag: 'ITA', colorHex: '#2563eb', rating: 87 },
  BEL: { name: 'Bỉ', tag: 'BEL', colorHex: '#ef4444', rating: 86 },
  CRO: { name: 'Croatia', tag: 'CRO', colorHex: '#dc2626', rating: 86 },
  URU: { name: 'Uruguay', tag: 'URU', colorHex: '#0ea5e9', rating: 86 },
  COL: { name: 'Colombia', tag: 'COL', colorHex: '#facc15', rating: 85 },
  MEX: { name: 'Mexico', tag: 'MEX', colorHex: '#16a34a', rating: 81 },
  USA: { name: 'Mỹ', tag: 'USA', colorHex: '#3b82f6', rating: 80 },
  MAR: { name: 'Ma-rốc', tag: 'MAR', colorHex: '#b91c1c', rating: 85 },
  SEN: { name: 'Senegal', tag: 'SEN', colorHex: '#15803d', rating: 82 },
  JPN: { name: 'Nhật Bản', tag: 'JPN', colorHex: '#1e40af', rating: 85 },
  KOR: { name: 'Hàn Quốc', tag: 'KOR', colorHex: '#e11d48', rating: 83 },
  AUS: { name: 'Úc', tag: 'AUS', colorHex: '#ca8a04', rating: 79 },
  IRN: { name: 'Iran', tag: 'IRN', colorHex: '#f1f5f9', rating: 81 },
  KSA: { name: 'Ả Rập Xê Út', tag: 'KSA', colorHex: '#059669', rating: 77 },
  SUI: { name: 'Thuỵ Sĩ', tag: 'SUI', colorHex: '#dc2626', rating: 84 },
  DEN: { name: 'Đan Mạch', tag: 'DEN', colorHex: '#ef4444', rating: 82 },
  POL: { name: 'Ba Lan', tag: 'POL', colorHex: '#f43f5e', rating: 80 },
  SRB: { name: 'Serbia', tag: 'SRB', colorHex: '#991b1b', rating: 79 },
  SWE: { name: 'Thuỵ Điển', tag: 'SWE', colorHex: '#facc15', rating: 79 },
  NGA: { name: 'Nigeria', tag: 'NGA', colorHex: '#16a34a', rating: 80 },
  EGY: { name: 'Ai Cập', tag: 'EGY', colorHex: '#b91c1c', rating: 78 },
  ECU: { name: 'Ecuador', tag: 'ECU', colorHex: '#eab308', rating: 80 },
  CHI: { name: 'Chile', tag: 'CHI', colorHex: '#dc2626', rating: 77 },
  CAN: { name: 'Canada', tag: 'CAN', colorHex: '#ef4444', rating: 78 },
  QAT: { name: 'Qatar', tag: 'QAT', colorHex: '#881337', rating: 76 },
  WAL: { name: 'Xứ Wales', tag: 'WAL', colorHex: '#dc2626', rating: 78 },
  CMR: { name: 'Cameroon', tag: 'CMR', colorHex: '#15803d', rating: 78 },
  GHA: { name: 'Ghana', tag: 'GHA', colorHex: '#facc15', rating: 77 },
  TUN: { name: 'Tunisia', tag: 'TUN', colorHex: '#e11d48', rating: 77 },
  CRC: { name: 'Costa Rica', tag: 'CRC', colorHex: '#dc2626', rating: 75 },
  RUS: { name: 'Nga', tag: 'RUS', colorHex: '#dc2626', rating: 79 },
  ISL: { name: 'Iceland', tag: 'ISL', colorHex: '#2563eb', rating: 77 },
  PAN: { name: 'Panama', tag: 'PAN', colorHex: '#ef4444', rating: 72 },
  PER: { name: 'Peru', tag: 'PER', colorHex: '#dc2626', rating: 79 },
  AUT: { name: 'Áo', tag: 'AUT', colorHex: '#dc2626', rating: 82 },
  TUR: { name: 'Thổ Nhĩ Kỳ', tag: 'TUR', colorHex: '#e11d48', rating: 81 },
  UKR: { name: 'Ukraine', tag: 'UKR', colorHex: '#facc15', rating: 80 },
  CZE: { name: 'CH Séc', tag: 'CZE', colorHex: '#2563eb', rating: 79 },
  HUN: { name: 'Hungary', tag: 'HUN', colorHex: '#16a34a', rating: 79 },
  SVK: { name: 'Slovakia', tag: 'SVK', colorHex: '#3b82f6', rating: 77 },
  SVN: { name: 'Slovenia', tag: 'SVN', colorHex: '#38bdf8', rating: 76 },
  ROU: { name: 'Romania', tag: 'ROU', colorHex: '#eab308', rating: 78 },
  SCO: { name: 'Scotland', tag: 'SCO', colorHex: '#1e3a8a', rating: 77 },
  NOR: { name: 'Na Uy', tag: 'NOR', colorHex: '#dc2626', rating: 79 },
  GEO: { name: 'Georgia', tag: 'GEO', colorHex: '#dc2626', rating: 76 },
  ALB: { name: 'Albania', tag: 'ALB', colorHex: '#b91c1c', rating: 75 },
  FIN: { name: 'Phần Lan', tag: 'FIN', colorHex: '#2563eb', rating: 74 },
  MKD: { name: 'Bắc Macedonia', tag: 'MKD', colorHex: '#dc2626', rating: 73 },
  // Asian Cup teams
  VIE: { name: 'Việt Nam', tag: 'VIE', colorHex: '#dc2626', rating: 79 },
  IRQ: { name: 'Iraq', tag: 'IRQ', colorHex: '#22c55e', rating: 81 },
  UZB: { name: 'Uzbekistan', tag: 'UZB', colorHex: '#0ea5e9', rating: 82 },
  JOR: { name: 'Jordan', tag: 'JOR', colorHex: '#ef4444', rating: 80 },
  UAE: { name: 'UAE', tag: 'UAE', colorHex: '#cbd5e1', rating: 79 },
  THA: { name: 'Thái Lan', tag: 'THA', colorHex: '#2563eb', rating: 77 },
  IDN: { name: 'Indonesia', tag: 'IDN', colorHex: '#dc2626', rating: 75 },
  MAS: { name: 'Malaysia', tag: 'MAS', colorHex: '#facc15', rating: 72 },
  CHN: { name: 'Trung Quốc', tag: 'CHN', colorHex: '#b91c1c', rating: 75 },
  BHR: { name: 'Bahrain', tag: 'BHR', colorHex: '#e11d48', rating: 76 },
  OMA: { name: 'Oman', tag: 'OMA', colorHex: '#dc2626', rating: 76 },
  SYR: { name: 'Syria', tag: 'SYR', colorHex: '#b91c1c', rating: 74 },
  PLE: { name: 'Palestine', tag: 'PLE', colorHex: '#15803d', rating: 73 },
  TJK: { name: 'Tajikistan', tag: 'TJK', colorHex: '#22c55e', rating: 73 },
  KGZ: { name: 'Kyrgyzstan', tag: 'KGZ', colorHex: '#ef4444', rating: 71 },
  LBN: { name: 'Lebanon', tag: 'LBN', colorHex: '#dc2626', rating: 71 },
  IND: { name: 'Ấn Độ', tag: 'IND', colorHex: '#0284c7', rating: 70 },
  HKG: { name: 'Hồng Kông', tag: 'HKG', colorHex: '#dc2626', rating: 67 },
  YEM: { name: 'Yemen', tag: 'YEM', colorHex: '#b91c1c', rating: 66 },
  PRK: { name: 'Triều Tiên', tag: 'PRK', colorHex: '#dc2626', rating: 73 },
  PHI: { name: 'Philippines', tag: 'PHI', colorHex: '#2563eb', rating: 69 },
  TKM: { name: 'Turkmenistan', tag: 'TKM', colorHex: '#16a34a', rating: 68 },
};

const espnLogo = (id: number) => `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`;

const CLUB: Record<string, PresetTeam> = {
  // Champions League & Europe
  RMA: { name: 'Real Madrid', tag: 'RMA', colorHex: '#f8fafc', secondaryHex: '#eab308', logoUrl: espnLogo(86), rating: 95 },
  BAR: { name: 'Barcelona', tag: 'BAR', colorHex: '#1d4ed8', secondaryHex: '#a50044', logoUrl: espnLogo(83), rating: 93 },
  ATM: { name: 'Atletico Madrid', tag: 'ATM', colorHex: '#dc2626', secondaryHex: '#1e3a8a', logoUrl: espnLogo(1068), rating: 89 },
  BAY: { name: 'Bayern Munich', tag: 'BAY', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(132), rating: 92 },
  BVB: { name: 'Dortmund', tag: 'BVB', colorHex: '#facc15', secondaryHex: '#111827', logoUrl: espnLogo(124), rating: 87 },
  B04: { name: 'Leverkusen', tag: 'B04', colorHex: '#e11d48', secondaryHex: '#111827', logoUrl: espnLogo(131), rating: 89 },
  RBL: { name: 'RB Leipzig', tag: 'RBL', colorHex: '#f43f5e', secondaryHex: '#ffffff', logoUrl: espnLogo(11420), rating: 84 },
  PSG: { name: 'PSG', tag: 'PSG', colorHex: '#1e3a8a', secondaryHex: '#dc2626', logoUrl: espnLogo(160), rating: 89 },
  ASM: { name: 'Monaco', tag: 'ASM', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(174), rating: 81 },
  OL: { name: 'Lyon', tag: 'OL', colorHex: '#2563eb', secondaryHex: '#dc2626', logoUrl: espnLogo(167), rating: 79 },
  OM: { name: 'Marseille', tag: 'OM', colorHex: '#38bdf8', secondaryHex: '#ffffff', logoUrl: espnLogo(176), rating: 80 },
  LIL: { name: 'Lille', tag: 'LIL', colorHex: '#e11d48', secondaryHex: '#1e3a8a', logoUrl: espnLogo(166), rating: 80 },
  INT: { name: 'Inter Milan', tag: 'INT', colorHex: '#1d4ed8', secondaryHex: '#111827', logoUrl: espnLogo(110), rating: 90 },
  ACM: { name: 'AC Milan', tag: 'ACM', colorHex: '#991b1b', secondaryHex: '#111827', logoUrl: espnLogo(103), rating: 86 },
  JUV: { name: 'Juventus', tag: 'JUV', colorHex: '#e2e8f0', secondaryHex: '#111827', logoUrl: espnLogo(111), rating: 86 },
  NAP: { name: 'Napoli', tag: 'NAP', colorHex: '#0ea5e9', secondaryHex: '#ffffff', logoUrl: espnLogo(114), rating: 85 },
  ATA: { name: 'Atalanta', tag: 'ATA', colorHex: '#1d4ed8', secondaryHex: '#0f172a', logoUrl: espnLogo(105), rating: 85 },
  ROM: { name: 'AS Roma', tag: 'ROM', colorHex: '#9f1239', secondaryHex: '#f59e0b', logoUrl: espnLogo(104), rating: 83 },
  LAZ: { name: 'Lazio', tag: 'LAZ', colorHex: '#38bdf8', secondaryHex: '#ffffff', logoUrl: espnLogo(112), rating: 82 },
  BOL: { name: 'Bologna', tag: 'BOL', colorHex: '#991b1b', secondaryHex: '#1e3a8a', logoUrl: espnLogo(107), rating: 80 },
  SLB: { name: 'Benfica', tag: 'SLB', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(1929), rating: 83 },
  FCP: { name: 'Porto', tag: 'FCP', colorHex: '#2563eb', secondaryHex: '#ffffff', logoUrl: espnLogo(437), rating: 82 },
  SCP: { name: 'Sporting CP', tag: 'SCP', colorHex: '#16a34a', secondaryHex: '#ffffff', logoUrl: espnLogo(2250), rating: 83 },
  AJX: { name: 'Ajax', tag: 'AJX', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(139), rating: 81 },
  PSV: { name: 'PSV', tag: 'PSV', colorHex: '#dc2626', secondaryHex: '#111827', logoUrl: espnLogo(148), rating: 81 },
  FEY: { name: 'Feyenoord', tag: 'FEY', colorHex: '#dc2626', secondaryHex: '#f8fafc', logoUrl: espnLogo(142), rating: 79 },
  CEL: { name: 'Celtic', tag: 'CEL', colorHex: '#16a34a', secondaryHex: '#ffffff', logoUrl: espnLogo(256), rating: 77 },
  RGN: { name: 'Rangers', tag: 'RAN', colorHex: '#1d4ed8', secondaryHex: '#dc2626', logoUrl: espnLogo(257), rating: 76 },
  SHK: { name: 'Shakhtar', tag: 'SHK', colorHex: '#f97316', secondaryHex: '#111827', logoUrl: espnLogo(493), rating: 78 },
  BRU: { name: 'Club Brugge', tag: 'CLB', colorHex: '#2563eb', secondaryHex: '#111827', logoUrl: espnLogo(570), rating: 77 },
  GAL: { name: 'Galatasaray', tag: 'GAL', colorHex: '#eab308', secondaryHex: '#b91c1c', logoUrl: espnLogo(432), rating: 79 },
  SAL: { name: 'Salzburg', tag: 'SAL', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(2790), rating: 76 },
  SGE: { name: 'Frankfurt', tag: 'SGE', colorHex: '#1e293b', secondaryHex: '#dc2626', logoUrl: espnLogo(125), rating: 81 },
  VFB: { name: 'Stuttgart', tag: 'VFB', colorHex: '#f8fafc', secondaryHex: '#dc2626', logoUrl: espnLogo(134), rating: 81 },
  // Premier League
  ARS: { name: 'Arsenal', tag: 'ARS', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(359), rating: 91 },
  MCI: { name: 'Man City', tag: 'MCI', colorHex: '#38bdf8', secondaryHex: '#ffffff', logoUrl: espnLogo(382), rating: 94 },
  LIV: { name: 'Liverpool', tag: 'LIV', colorHex: '#b91c1c', secondaryHex: '#facc15', logoUrl: espnLogo(364), rating: 92 },
  CHE: { name: 'Chelsea', tag: 'CHE', colorHex: '#2563eb', secondaryHex: '#ffffff', logoUrl: espnLogo(363), rating: 87 },
  MUN: { name: 'Man United', tag: 'MUN', colorHex: '#dc2626', secondaryHex: '#111827', logoUrl: espnLogo(360), rating: 85 },
  TOT: { name: 'Tottenham', tag: 'TOT', colorHex: '#e2e8f0', secondaryHex: '#1e3a8a', logoUrl: espnLogo(367), rating: 85 },
  AVL: { name: 'Aston Villa', tag: 'AVL', colorHex: '#881337', secondaryHex: '#38bdf8', logoUrl: espnLogo(362), rating: 84 },
  NEW: { name: 'Newcastle', tag: 'NEW', colorHex: '#1e293b', secondaryHex: '#ffffff', logoUrl: espnLogo(361), rating: 84 },
  BHA: { name: 'Brighton', tag: 'BHA', colorHex: '#0ea5e9', secondaryHex: '#ffffff', logoUrl: espnLogo(331), rating: 81 },
  WHU: { name: 'West Ham', tag: 'WHU', colorHex: '#9f1239', secondaryHex: '#38bdf8', logoUrl: espnLogo(371), rating: 80 },
  CRY: { name: 'Crystal Palace', tag: 'CRY', colorHex: '#1d4ed8', secondaryHex: '#dc2626', logoUrl: espnLogo(384), rating: 78 },
  FUL: { name: 'Fulham', tag: 'FUL', colorHex: '#f1f5f9', secondaryHex: '#111827', logoUrl: espnLogo(370), rating: 79 },
  BOU: { name: 'Bournemouth', tag: 'BOU', colorHex: '#dc2626', secondaryHex: '#111827', logoUrl: espnLogo(349), rating: 78 },
  BRE: { name: 'Brentford', tag: 'BRE', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(337), rating: 78 },
  WOL: { name: 'Wolves', tag: 'WOL', colorHex: '#f59e0b', secondaryHex: '#111827', logoUrl: espnLogo(380), rating: 76 },
  EVE: { name: 'Everton', tag: 'EVE', colorHex: '#1e40af', secondaryHex: '#ffffff', logoUrl: espnLogo(368), rating: 76 },
  NFO: { name: 'Nottm Forest', tag: 'NFO', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(393), rating: 80 },
  LEI: { name: 'Leicester', tag: 'LEI', colorHex: '#2563eb', secondaryHex: '#facc15', logoUrl: espnLogo(375), rating: 75 },
  SOU: { name: 'Southampton', tag: 'SOU', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(376), rating: 73 },
  IPS: { name: 'Ipswich', tag: 'IPS', colorHex: '#0284c7', secondaryHex: '#ffffff', logoUrl: espnLogo(373), rating: 71 },
  BUR: { name: 'Burnley', tag: 'BUR', colorHex: '#881337', secondaryHex: '#38bdf8', logoUrl: espnLogo(379), rating: 73 },
  LUT: { name: 'Luton Town', tag: 'LUT', colorHex: '#f97316', secondaryHex: '#1e3a8a', logoUrl: espnLogo(301), rating: 72 },
  SHU: { name: 'Sheffield Utd', tag: 'SHU', colorHex: '#dc2626', secondaryHex: '#111827', logoUrl: espnLogo(398), rating: 71 },
  LEE: { name: 'Leeds Utd', tag: 'LEE', colorHex: '#f8fafc', secondaryHex: '#eab308', logoUrl: espnLogo(357), rating: 75 },
  WAT: { name: 'Watford', tag: 'WAT', colorHex: '#facc15', secondaryHex: '#dc2626', logoUrl: espnLogo(395), rating: 72 },
  NOR: { name: 'Norwich', tag: 'NOR', colorHex: '#16a34a', secondaryHex: '#facc15', logoUrl: espnLogo(381), rating: 71 },
  // La Liga
  ATH: { name: 'Athletic Bilbao', tag: 'ATH', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(93), rating: 84 },
  RSO: { name: 'Real Sociedad', tag: 'RSO', colorHex: '#0284c7', secondaryHex: '#ffffff', logoUrl: espnLogo(89), rating: 83 },
  VIL: { name: 'Villarreal', tag: 'VIL', colorHex: '#facc15', secondaryHex: '#1e3a8a', logoUrl: espnLogo(102), rating: 83 },
  BET: { name: 'Real Betis', tag: 'BET', colorHex: '#16a34a', secondaryHex: '#ffffff', logoUrl: espnLogo(244), rating: 81 },
  SEV: { name: 'Sevilla', tag: 'SEV', colorHex: '#f1f5f9', secondaryHex: '#dc2626', logoUrl: espnLogo(243), rating: 79 },
  VAL: { name: 'Valencia', tag: 'VAL', colorHex: '#f97316', secondaryHex: '#111827', logoUrl: espnLogo(94), rating: 78 },
  GIR: { name: 'Girona', tag: 'GIR', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(9812), rating: 82 },
  OSA: { name: 'Osasuna', tag: 'OSA', colorHex: '#b91c1c', secondaryHex: '#1e3a8a', logoUrl: espnLogo(97), rating: 77 },
  CELV: { name: 'Celta Vigo', tag: 'CVI', colorHex: '#38bdf8', secondaryHex: '#dc2626', logoUrl: espnLogo(85), rating: 77 },
  MLL: { name: 'Mallorca', tag: 'MLL', colorHex: '#e11d48', secondaryHex: '#111827', logoUrl: espnLogo(84), rating: 77 },
  RAY: { name: 'Rayo Vallecano', tag: 'RAY', colorHex: '#f8fafc', secondaryHex: '#dc2626', logoUrl: espnLogo(101), rating: 76 },
  GET: { name: 'Getafe', tag: 'GET', colorHex: '#2563eb', secondaryHex: '#ffffff', logoUrl: espnLogo(2922), rating: 76 },
  ALA: { name: 'Alaves', tag: 'ALA', colorHex: '#1e40af', secondaryHex: '#ffffff', logoUrl: espnLogo(96), rating: 74 },
  LPA: { name: 'Las Palmas', tag: 'LPA', colorHex: '#eab308', secondaryHex: '#2563eb', logoUrl: espnLogo(98), rating: 74 },
  ESPC: { name: 'Espanyol', tag: 'ESP', colorHex: '#2563eb', secondaryHex: '#ffffff', logoUrl: espnLogo(88), rating: 73 },
  VLL: { name: 'Valladolid', tag: 'VLL', colorHex: '#7c3aed', secondaryHex: '#ffffff', logoUrl: espnLogo(95), rating: 72 },
  LEG: { name: 'Leganes', tag: 'LEG', colorHex: '#0ea5e9', secondaryHex: '#ffffff', logoUrl: espnLogo(17534), rating: 72 },
  GRA: { name: 'Granada', tag: 'GRA', colorHex: '#dc2626', secondaryHex: '#ffffff', logoUrl: espnLogo(3747), rating: 72 },
  ALM: { name: 'Almeria', tag: 'ALM', colorHex: '#ef4444', secondaryHex: '#ffffff', logoUrl: espnLogo(6832), rating: 72 },
  CAD: { name: 'Cadiz', tag: 'CAD', colorHex: '#facc15', secondaryHex: '#1d4ed8', logoUrl: espnLogo(3842), rating: 73 },
  ELC: { name: 'Elche', tag: 'ELC', colorHex: '#f8fafc', secondaryHex: '#16a34a', logoUrl: espnLogo(3751), rating: 71 },
  LEV: { name: 'Levante', tag: 'LEV', colorHex: '#1e3a8a', secondaryHex: '#b91c1c', logoUrl: espnLogo(1538), rating: 73 },
};

const pickNT = (codes: string[]) => codes.map((c) => NT[c]);
const pickCL = (codes: string[]) => codes.map((c) => CLUB[c]);

export const COMPETITION_PRESETS: CompetitionPreset[] = [
  {
    id: 'world_cup',
    name: 'FIFA World Cup',
    shortName: 'World Cup',
    kind: 'national',
    accentHex: '#f59e0b',
    formatType: 'group_knockout',
    teamCount: 32,
    groupCount: 8,
    advancePerGroup: 2,
    bestThirdCount: 0,
    description: '48 đội (2026) · 32 đội (2022, 2018)',
    formatSummary: '8 bảng × 4 đội (vòng tròn 1 lượt) · Top 2 mỗi bảng vào vòng 1/8',
    seasons: [
      {
        id: '2026',
        label: '2026 (48 đội · Bắc Mỹ)',
        teamCount: 48,
        groupCount: 12,
        advancePerGroup: 2,
        bestThirdCount: 8,
        formatSummary: '12 bảng × 4 đội · Top 2 mỗi bảng + 8 đội hạng 3 xuất sắc nhất vào vòng 1/16',
        teams: pickNT([
          // CONCACAF (5)
          'USA', 'MEX', 'CAN', 'CRC', 'PAN',
          // CONMEBOL (6)
          'ARG', 'BRA', 'URU', 'COL', 'ECU', 'CHI',
          // UEFA (16)
          'FRA', 'ENG', 'ESP', 'GER', 'POR', 'NED', 'ITA', 'BEL',
          'CRO', 'SUI', 'DEN', 'AUT', 'TUR', 'UKR', 'POL', 'SRB',
          // AFC (10 - includes Vietnam)
          'JPN', 'KOR', 'IRN', 'AUS', 'KSA', 'QAT', 'UZB', 'IRQ', 'JOR', 'VIE',
          // CAF (7)
          'MAR', 'SEN', 'NGA', 'EGY', 'CMR', 'GHA', 'TUN',
          // Extra contenders (4) -> Total 48
          'SWE', 'NOR', 'PER', 'SCO',
        ]),
      },
      {
        id: '2022',
        label: '2022 (32 đội · Qatar)',
        teamCount: 32,
        groupCount: 8,
        advancePerGroup: 2,
        bestThirdCount: 0,
        formatSummary: '8 bảng × 4 đội (vòng tròn 1 lượt) · Top 2 mỗi bảng vào vòng 1/8',
        teams: pickNT([
          'ARG', 'FRA', 'BRA', 'ENG', 'ESP', 'GER', 'POR', 'NED',
          'BEL', 'CRO', 'URU', 'MEX', 'USA', 'MAR', 'SEN', 'JPN',
          'KOR', 'AUS', 'IRN', 'KSA', 'SUI', 'DEN', 'POL', 'SRB',
          'ECU', 'CAN', 'QAT', 'WAL', 'CMR', 'GHA', 'TUN', 'CRC',
        ]),
      },
      {
        id: '2018',
        label: '2018 (32 đội · Nga)',
        teamCount: 32,
        groupCount: 8,
        advancePerGroup: 2,
        bestThirdCount: 0,
        formatSummary: '8 bảng × 4 đội (vòng tròn 1 lượt) · Top 2 mỗi bảng vào vòng 1/8',
        teams: pickNT([
          'FRA', 'CRO', 'BEL', 'ENG', 'BRA', 'URU', 'ARG', 'ESP',
          'GER', 'POR', 'COL', 'MEX', 'SEN', 'JPN', 'KOR', 'AUS',
          'IRN', 'KSA', 'SUI', 'DEN', 'POL', 'SRB', 'SWE', 'NGA',
          'EGY', 'MAR', 'TUN', 'CRC', 'RUS', 'ISL', 'PAN', 'PER',
        ]),
      },
    ],
  },
  {
    id: 'euro',
    name: 'UEFA EURO',
    shortName: 'EURO',
    kind: 'national',
    accentHex: '#38bdf8',
    formatType: 'group_knockout',
    teamCount: 24,
    groupCount: 6,
    advancePerGroup: 2,
    bestThirdCount: 4,
    description: '24 đội châu Âu · 6 bảng đấu',
    formatSummary: '6 bảng × 4 đội · Top 2 mỗi bảng + 4 đội hạng 3 xuất sắc nhất vào vòng 1/8',
    seasons: [
      {
        id: '2024',
        label: '2024 (Đức)',
        teams: pickNT([
          'ESP', 'ENG', 'FRA', 'GER', 'POR', 'NED', 'ITA', 'BEL',
          'CRO', 'SUI', 'DEN', 'AUT', 'TUR', 'UKR', 'POL', 'SRB',
          'CZE', 'HUN', 'SVK', 'SVN', 'ROU', 'SCO', 'GEO', 'ALB',
        ]),
      },
      {
        id: '2020',
        label: '2020 (Châu Âu)',
        teams: pickNT([
          'ITA', 'ENG', 'ESP', 'DEN', 'FRA', 'GER', 'POR', 'NED',
          'BEL', 'CRO', 'SUI', 'AUT', 'TUR', 'UKR', 'POL', 'SWE',
          'CZE', 'HUN', 'SVK', 'SCO', 'WAL', 'FIN', 'MKD', 'RUS',
        ]),
      },
      {
        id: '2016',
        label: '2016 (Pháp)',
        teams: pickNT([
          'POR', 'FRA', 'GER', 'WAL', 'ESP', 'ENG', 'ITA', 'BEL',
          'CRO', 'SUI', 'AUT', 'TUR', 'UKR', 'POL', 'SWE', 'CZE',
          'HUN', 'SVK', 'ROU', 'ALB', 'ISL', 'RUS', 'SRB', 'NOR',
        ]),
      },
    ],
  },
  {
    id: 'asian_cup',
    name: 'AFC Asian Cup',
    shortName: 'Asian Cup',
    kind: 'national',
    accentHex: '#ef4444',
    formatType: 'group_knockout',
    teamCount: 24,
    groupCount: 6,
    advancePerGroup: 2,
    bestThirdCount: 4,
    description: '24 đội châu Á · Có Việt Nam',
    formatSummary: '6 bảng × 4 đội · Top 2 mỗi bảng + 4 đội hạng 3 xuất sắc nhất vào vòng 1/8',
    seasons: [
      {
        id: '2023',
        label: '2023 (Qatar)',
        teams: pickNT([
          'VIE', 'JPN', 'KOR', 'IRN', 'AUS', 'QAT', 'KSA', 'IRQ',
          'UZB', 'JOR', 'UAE', 'THA', 'IDN', 'MAS', 'CHN', 'BHR',
          'OMA', 'SYR', 'PLE', 'TJK', 'KGZ', 'LBN', 'IND', 'HKG',
        ]),
      },
      {
        id: '2019',
        label: '2019 (UAE)',
        teams: pickNT([
          'VIE', 'QAT', 'JPN', 'KOR', 'IRN', 'AUS', 'KSA', 'IRQ',
          'UZB', 'JOR', 'UAE', 'THA', 'CHN', 'BHR', 'OMA', 'SYR',
          'PLE', 'KGZ', 'LBN', 'IND', 'YEM', 'PRK', 'PHI', 'TKM',
        ]),
      },
    ],
  },
  {
    id: 'champions_league',
    name: 'UEFA Champions League',
    shortName: 'Champions League',
    kind: 'club',
    accentHex: '#818cf8',
    formatType: 'group_knockout',
    teamCount: 32,
    groupCount: 8,
    advancePerGroup: 2,
    bestThirdCount: 0,
    description: '32 CLB châu Âu · 8 bảng đấu',
    formatSummary: '8 bảng × 4 CLB (vòng tròn 1 lượt) · Top 2 mỗi bảng vào vòng 1/8',
    seasons: [
      {
        id: '2024/25',
        label: '2024/25',
        teams: pickCL([
          'RMA', 'MCI', 'BAY', 'BAR', 'ARS', 'LIV', 'INT', 'PSG',
          'BVB', 'ATM', 'B04', 'ACM', 'JUV', 'AVL', 'RBL', 'ATA',
          'SLB', 'SCP', 'PSV', 'FEY', 'ASM', 'LIL', 'BOL', 'VFB',
          'GIR', 'CEL', 'SHK', 'BRU', 'SAL', 'AJX', 'NAP', 'CHE',
        ]),
      },
      {
        id: '2023/24',
        label: '2023/24',
        teams: pickCL([
          'RMA', 'BVB', 'BAY', 'PSG', 'MCI', 'ARS', 'BAR', 'ATM',
          'INT', 'ACM', 'NAP', 'LAZ', 'RBL', 'RSO', 'SEV', 'NEW',
          'MUN', 'SLB', 'FCP', 'FEY', 'PSV', 'CEL', 'SHK', 'SAL',
          'GAL', 'BRU', 'AJX', 'JUV', 'ROM', 'ATA', 'OM', 'SCP',
        ]),
      },
      {
        id: '2022/23',
        label: '2022/23',
        teams: pickCL([
          'MCI', 'INT', 'RMA', 'ACM', 'BAY', 'CHE', 'NAP', 'SLB',
          'LIV', 'PSG', 'TOT', 'BVB', 'FCP', 'RBL', 'SGE', 'BRU',
          'BAR', 'JUV', 'ATM', 'SEV', 'AJX', 'SCP', 'B04', 'SHK',
          'SAL', 'CEL', 'OM', 'RGN', 'ARS', 'ATA', 'ROM', 'PSV',
        ]),
      },
    ],
  },
  {
    id: 'premier_league',
    name: 'Premier League',
    shortName: 'Premier League',
    kind: 'club',
    accentHex: '#a855f7',
    formatType: 'league',
    teamCount: 20,
    doubleLeg: true,
    description: '20 CLB Anh · 38 vòng tính điểm',
    formatSummary: 'Vòng tròn 2 lượt (sân nhà – sân khách) · Thắng 3đ, Hoà 1đ, Thua 0đ',
    seasons: [
      {
        id: '2024/25',
        label: '2024/25',
        teams: pickCL([
          'LIV', 'ARS', 'MCI', 'CHE', 'MUN', 'TOT', 'AVL', 'NEW',
          'BHA', 'WHU', 'CRY', 'FUL', 'BOU', 'BRE', 'WOL', 'EVE',
          'NFO', 'LEI', 'SOU', 'IPS',
        ]),
      },
      {
        id: '2023/24',
        label: '2023/24',
        teams: pickCL([
          'MCI', 'ARS', 'LIV', 'AVL', 'TOT', 'CHE', 'NEW', 'MUN',
          'WHU', 'CRY', 'BHA', 'BOU', 'FUL', 'WOL', 'EVE', 'BRE',
          'NFO', 'LUT', 'BUR', 'SHU',
        ]),
      },
      {
        id: '2022/23',
        label: '2022/23',
        teams: pickCL([
          'MCI', 'ARS', 'MUN', 'NEW', 'LIV', 'BHA', 'AVL', 'TOT',
          'BRE', 'FUL', 'CRY', 'CHE', 'WOL', 'WHU', 'BOU', 'NFO',
          'EVE', 'LEI', 'LEE', 'SOU',
        ]),
      },
      {
        id: '2021/22',
        label: '2021/22',
        teams: pickCL([
          'MCI', 'LIV', 'CHE', 'TOT', 'ARS', 'MUN', 'WHU', 'LEI',
          'BHA', 'WOL', 'NEW', 'CRY', 'BRE', 'AVL', 'SOU', 'EVE',
          'LEE', 'BUR', 'WAT', 'NOR',
        ]),
      },
    ],
  },
  {
    id: 'laliga',
    name: 'La Liga',
    shortName: 'La Liga',
    kind: 'club',
    accentHex: '#f97316',
    formatType: 'league',
    teamCount: 20,
    doubleLeg: true,
    description: '20 CLB Tây Ban Nha · 38 vòng tính điểm',
    formatSummary: 'Vòng tròn 2 lượt (sân nhà – sân khách) · Thắng 3đ, Hoà 1đ, Thua 0đ',
    seasons: [
      {
        id: '2024/25',
        label: '2024/25',
        teams: pickCL([
          'RMA', 'BAR', 'ATM', 'ATH', 'VIL', 'RSO', 'BET', 'GIR',
          'SEV', 'VAL', 'OSA', 'CELV', 'MLL', 'RAY', 'GET', 'ALA',
          'LPA', 'ESPC', 'VLL', 'LEG',
        ]),
      },
      {
        id: '2023/24',
        label: '2023/24',
        teams: pickCL([
          'RMA', 'BAR', 'GIR', 'ATM', 'ATH', 'RSO', 'BET', 'VIL',
          'VAL', 'ALA', 'OSA', 'GET', 'CELV', 'SEV', 'MLL', 'LPA',
          'RAY', 'CAD', 'ALM', 'GRA',
        ]),
      },
      {
        id: '2022/23',
        label: '2022/23',
        teams: pickCL([
          'BAR', 'RMA', 'ATM', 'RSO', 'VIL', 'BET', 'OSA', 'ATH',
          'MLL', 'GIR', 'RAY', 'SEV', 'CELV', 'CAD', 'GET', 'VAL',
          'ALM', 'VLL', 'ESPC', 'ELC',
        ]),
      },
      {
        id: '2021/22',
        label: '2021/22',
        teams: pickCL([
          'RMA', 'BAR', 'ATM', 'SEV', 'BET', 'RSO', 'VIL', 'ATH',
          'VAL', 'OSA', 'CELV', 'RAY', 'ELC', 'ESPC', 'GET', 'MLL',
          'CAD', 'GRA', 'LEV', 'ALA',
        ]),
      },
    ],
  },
];

export function getCompetitionPreset(id: CompetitionId): CompetitionPreset | null {
  return COMPETITION_PRESETS.find((c) => c.id === id) ?? null;
}

export function getCompetitionSeason(
  preset: CompetitionPreset,
  seasonId?: string,
): CompetitionSeason {
  if (seasonId) {
    const found = preset.seasons.find((s) => s.id === seasonId);
    if (found) return found;
  }
  return preset.seasons[0];
}
