import { useId, useState } from 'react';

export interface TeamBadgeProps {
  name: string;
  tag?: string;
  colorHex: string;
  secondaryHex?: string;
  logoUrl?: string;
  kind?: 'national' | 'club';
  size?: number;
  className?: string;
}

const espn = (id: number) => `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`;

// Lookup ensures even previously saved tournaments immediately display real official club crests
const CLUB_LOGO_BY_NAME: Record<string, string> = {
  'Real Madrid': espn(86),
  'Barcelona': espn(83),
  'Atletico Madrid': espn(1068),
  'Bayern Munich': espn(132),
  'Dortmund': espn(124),
  'Leverkusen': espn(131),
  'RB Leipzig': espn(11420),
  'PSG': espn(160),
  'Monaco': espn(174),
  'Lyon': espn(167),
  'Marseille': espn(176),
  'Lille': espn(166),
  'Inter Milan': espn(110),
  'AC Milan': espn(103),
  'Juventus': espn(111),
  'Napoli': espn(114),
  'Atalanta': espn(105),
  'AS Roma': espn(104),
  'Lazio': espn(112),
  'Bologna': espn(107),
  'Benfica': espn(1929),
  'Porto': espn(437),
  'Sporting CP': espn(2250),
  'Ajax': espn(139),
  'PSV': espn(148),
  'Feyenoord': espn(142),
  'Celtic': espn(256),
  'Rangers': espn(257),
  'Shakhtar': espn(493),
  'Club Brugge': espn(570),
  'Galatasaray': espn(432),
  'Salzburg': espn(2790),
  'Frankfurt': espn(125),
  'Stuttgart': espn(134),
  'Arsenal': espn(359),
  'Man City': espn(382),
  'Liverpool': espn(364),
  'Chelsea': espn(363),
  'Man United': espn(360),
  'Tottenham': espn(367),
  'Aston Villa': espn(362),
  'Newcastle': espn(361),
  'Brighton': espn(331),
  'West Ham': espn(371),
  'Crystal Palace': espn(384),
  'Fulham': espn(370),
  'Bournemouth': espn(349),
  'Brentford': espn(337),
  'Wolves': espn(380),
  'Everton': espn(368),
  'Nottm Forest': espn(393),
  'Leicester': espn(375),
  'Southampton': espn(376),
  'Ipswich': espn(373),
  'Burnley': espn(379),
  'Luton Town': espn(301),
  'Sheffield Utd': espn(398),
  'Leeds Utd': espn(357),
  'Watford': espn(395),
  'Norwich': espn(381),
  'Athletic Bilbao': espn(93),
  'Real Sociedad': espn(89),
  'Villarreal': espn(102),
  'Real Betis': espn(244),
  'Sevilla': espn(243),
  'Valencia': espn(94),
  'Girona': espn(9812),
  'Osasuna': espn(97),
  'Celta Vigo': espn(85),
  'Mallorca': espn(84),
  'Rayo Vallecano': espn(101),
  'Getafe': espn(2922),
  'Alaves': espn(96),
  'Las Palmas': espn(98),
  'Espanyol': espn(88),
  'Valladolid': espn(95),
  'Leganes': espn(17534),
  'Granada': espn(3747),
  'Almeria': espn(6832),
  'Cadiz': espn(3842),
  'Elche': espn(3751),
  'Levante': espn(1538),
};

const FLAG_PATTERNS: Record<string, (id: string) => React.ReactNode> = {
  VIE: () => (
    <>
      <rect width="32" height="32" fill="#da251d" />
      <polygon
        points="16,6 18.6,13.6 26.6,13.6 20.1,18.3 22.6,25.8 16,21.2 9.4,25.8 11.9,18.3 5.4,13.6 13.4,13.6"
        fill="#ffff00"
      />
    </>
  ),
  ARG: () => (
    <>
      <rect width="32" height="32" fill="#74acdf" />
      <rect y="10.5" width="32" height="11" fill="#ffffff" />
      <circle cx="16" cy="16" r="3.4" fill="#f6b40e" />
    </>
  ),
  FRA: () => (
    <>
      <rect width="11" height="32" fill="#0055a4" />
      <rect x="11" width="10" height="32" fill="#ffffff" />
      <rect x="21" width="11" height="32" fill="#ef4135" />
    </>
  ),
  BRA: () => (
    <>
      <rect width="32" height="32" fill="#009c3b" />
      <polygon points="16,5 28,16 16,27 4,16" fill="#ffdf00" />
      <circle cx="16" cy="16" r="5.5" fill="#002776" />
      <path d="M10.8,15 Q16,13 21.2,16.5" stroke="#ffffff" strokeWidth="1.4" fill="none" />
    </>
  ),
  ENG: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <rect x="13" width="6" height="32" fill="#ce1124" />
      <rect y="13" width="32" height="6" fill="#ce1124" />
    </>
  ),
  ESP: () => (
    <>
      <rect width="32" height="32" fill="#aa151b" />
      <rect y="8.5" width="32" height="15" fill="#f1bf00" />
      <rect x="8.5" y="12.5" width="4.5" height="6.5" rx="1.5" fill="#aa151b" opacity="0.85" />
    </>
  ),
  GER: () => (
    <>
      <rect width="32" height="11" fill="#111111" />
      <rect y="11" width="32" height="10" fill="#dd0000" />
      <rect y="21" width="32" height="11" fill="#ffce00" />
    </>
  ),
  POR: () => (
    <>
      <rect width="13" height="32" fill="#006600" />
      <rect x="13" width="19" height="32" fill="#ff0000" />
      <circle cx="13" cy="16" r="4.8" fill="#ffff00" />
      <circle cx="13" cy="16" r="3" fill="#ffffff" />
      <rect x="11.5" y="14.5" width="3" height="3" fill="#003399" />
    </>
  ),
  NED: () => (
    <>
      <rect width="32" height="11" fill="#ae1c28" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#21468b" />
    </>
  ),
  ITA: () => (
    <>
      <rect width="11" height="32" fill="#009246" />
      <rect x="11" width="10" height="32" fill="#ffffff" />
      <rect x="21" width="11" height="32" fill="#ce2b37" />
    </>
  ),
  BEL: () => (
    <>
      <rect width="11" height="32" fill="#111111" />
      <rect x="11" width="10" height="32" fill="#fae042" />
      <rect x="21" width="11" height="32" fill="#ed2939" />
    </>
  ),
  CRO: () => (
    <>
      <rect width="32" height="11" fill="#ff0000" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#171796" />
      <rect x="12" y="10" width="4" height="4" fill="#ff0000" />
      <rect x="16" y="10" width="4" height="4" fill="#ffffff" />
      <rect x="12" y="14" width="4" height="4" fill="#ffffff" />
      <rect x="16" y="14" width="4" height="4" fill="#ff0000" />
    </>
  ),
  JPN: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <circle cx="16" cy="16" r="7.5" fill="#bc002d" />
    </>
  ),
  KOR: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <path d="M16,9 A7,7 0 0,1 16,23 A3.5,3.5 0 0,1 16,16 A3.5,3.5 0 0,0 16,9 Z" fill="#cd2e3a" />
      <path d="M16,23 A7,7 0 0,1 16,9 A3.5,3.5 0 0,1 16,16 A3.5,3.5 0 0,0 16,23 Z" fill="#0047a0" />
      <rect x="6" y="6.5" width="4" height="1.8" transform="rotate(-45 8 7.5)" fill="#111" />
      <rect x="22" y="23.5" width="4" height="1.8" transform="rotate(-45 24 24.5)" fill="#111" />
      <rect x="22" y="6.5" width="4" height="1.8" transform="rotate(45 24 7.5)" fill="#111" />
      <rect x="6" y="23.5" width="4" height="1.8" transform="rotate(45 8 24.5)" fill="#111" />
    </>
  ),
  URU: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <rect y="5" width="32" height="3.5" fill="#0038a8" />
      <rect y="12" width="32" height="3.5" fill="#0038a8" />
      <rect y="19" width="32" height="3.5" fill="#0038a8" />
      <rect y="26" width="32" height="3.5" fill="#0038a8" />
      <rect width="14" height="14" fill="#ffffff" />
      <circle cx="7.5" cy="7.5" r="3.8" fill="#fcd116" />
    </>
  ),
  COL: () => (
    <>
      <rect width="32" height="16" fill="#fcd116" />
      <rect y="16" width="32" height="8" fill="#003893" />
      <rect y="24" width="32" height="8" fill="#ce1126" />
    </>
  ),
  ECU: () => (
    <>
      <rect width="32" height="16" fill="#ffd100" />
      <rect y="16" width="32" height="8" fill="#0033a0" />
      <rect y="24" width="32" height="8" fill="#ef3340" />
      <circle cx="16" cy="16" r="3.2" fill="#a16207" />
    </>
  ),
  MEX: () => (
    <>
      <rect width="11" height="32" fill="#006847" />
      <rect x="11" width="10" height="32" fill="#ffffff" />
      <rect x="21" width="11" height="32" fill="#ce1126" />
      <circle cx="16" cy="16" r="2.6" fill="#8b5a2b" />
    </>
  ),
  USA: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      {[0, 6, 12, 18, 24, 29].map((y) => (
        <rect key={y} y={y} width="32" height="3" fill="#b22234" />
      ))}
      <rect width="15" height="15" fill="#3c3b6e" />
      <circle cx="5" cy="5" r="1.1" fill="#fff" />
      <circle cx="10" cy="5" r="1.1" fill="#fff" />
      <circle cx="7.5" cy="8.5" r="1.1" fill="#fff" />
      <circle cx="5" cy="12" r="1.1" fill="#fff" />
      <circle cx="10" cy="12" r="1.1" fill="#fff" />
    </>
  ),
  CAN: () => (
    <>
      <rect width="8" height="32" fill="#d80621" />
      <rect x="8" width="16" height="32" fill="#ffffff" />
      <rect x="24" width="8" height="32" fill="#d80621" />
      <polygon points="16,9 18,14 22,13 19.5,17 21,21 16,19 11,21 12.5,17 10,13 14,14" fill="#d80621" />
    </>
  ),
  MAR: () => (
    <>
      <rect width="32" height="32" fill="#c1272d" />
      <polygon
        points="16,8 18.2,14.2 24.6,14.2 19.4,17.8 21.4,24 16,20.2 10.6,24 12.6,17.8 7.4,14.2 13.8,14.2"
        fill="none"
        stroke="#006233"
        strokeWidth="1.8"
      />
    </>
  ),
  SEN: () => (
    <>
      <rect width="11" height="32" fill="#00853f" />
      <rect x="11" width="10" height="32" fill="#fdef42" />
      <rect x="21" width="11" height="32" fill="#e31b23" />
      <polygon points="16,11.5 17.3,15.1 21,15.1 18,17.2 19.1,20.6 16,18.4 12.9,20.6 14,17.2 11,15.1 14.7,15.1" fill="#00853f" />
    </>
  ),
  CMR: () => (
    <>
      <rect width="11" height="32" fill="#007a5e" />
      <rect x="11" width="10" height="32" fill="#ce1126" />
      <rect x="21" width="11" height="32" fill="#fcd116" />
      <polygon points="16,11.5 17.3,15.1 21,15.1 18,17.2 19.1,20.6 16,18.4 12.9,20.6 14,17.2 11,15.1 14.7,15.1" fill="#fcd116" />
    </>
  ),
  GHA: () => (
    <>
      <rect width="32" height="11" fill="#ce1126" />
      <rect y="11" width="32" height="10" fill="#fcd116" />
      <rect y="21" width="32" height="11" fill="#006b3f" />
      <polygon points="16,11.5 17.3,15.1 21,15.1 18,17.2 19.1,20.6 16,18.4 12.9,20.6 14,17.2 11,15.1 14.7,15.1" fill="#111111" />
    </>
  ),
  NGA: () => (
    <>
      <rect width="11" height="32" fill="#008751" />
      <rect x="11" width="10" height="32" fill="#ffffff" />
      <rect x="21" width="11" height="32" fill="#008751" />
    </>
  ),
  EGY: () => (
    <>
      <rect width="32" height="11" fill="#ce1126" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#111111" />
      <circle cx="16" cy="16" r="2.6" fill="#c09300" />
    </>
  ),
  TUN: () => (
    <>
      <rect width="32" height="32" fill="#e70013" />
      <circle cx="16" cy="16" r="8" fill="#ffffff" />
      <circle cx="16" cy="16" r="5" fill="#e70013" />
      <circle cx="17.5" cy="16" r="4" fill="#ffffff" />
      <circle cx="18.2" cy="16" r="2" fill="#e70013" />
    </>
  ),
  AUS: () => (
    <>
      <rect width="32" height="32" fill="#00008b" />
      <rect width="15" height="14" fill="#00008b" />
      <rect x="6" width="3" height="14" fill="#ffffff" />
      <rect y="5.5" width="15" height="3" fill="#ffffff" />
      <rect x="6.7" width="1.6" height="14" fill="#ff0000" />
      <rect y="6.2" width="15" height="1.6" fill="#ff0000" />
      <circle cx="23" cy="11" r="1.4" fill="#fff" />
      <circle cx="25" cy="17" r="1.4" fill="#fff" />
      <circle cx="21" cy="21" r="1.4" fill="#fff" />
      <circle cx="9" cy="23" r="2.2" fill="#fff" />
    </>
  ),
  KSA: () => (
    <>
      <rect width="32" height="32" fill="#006c35" />
      <rect x="7" y="13" width="18" height="2.4" rx="1" fill="#ffffff" />
      <rect x="9" y="18.5" width="14" height="1.8" rx="0.9" fill="#ffffff" />
    </>
  ),
  QAT: () => (
    <>
      <rect width="32" height="32" fill="#8a1538" />
      <polygon points="0,0 10,0 13,4 10,8 13,12 10,16 13,20 10,24 13,28 10,32 0,32" fill="#ffffff" />
    </>
  ),
  BHR: () => (
    <>
      <rect width="32" height="32" fill="#ce1126" />
      <polygon points="0,0 10,0 13,4 10,8 13,12 10,16 13,20 10,24 13,28 10,32 0,32" fill="#ffffff" />
    </>
  ),
  IRN: () => (
    <>
      <rect width="32" height="11" fill="#239f40" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#da0000" />
      <circle cx="16" cy="16" r="2.4" fill="#da0000" />
    </>
  ),
  IRQ: () => (
    <>
      <rect width="32" height="11" fill="#ce1126" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#111111" />
      <rect x="10" y="14.5" width="12" height="3" rx="1" fill="#007a3d" />
    </>
  ),
  UZB: () => (
    <>
      <rect width="32" height="10" fill="#1eb53a" />
      <rect width="32" height="10" fill="#0099b5" />
      <rect y="10" width="32" height="1.5" fill="#ce1126" />
      <rect y="11.5" width="32" height="9" fill="#ffffff" />
      <rect y="20.5" width="32" height="1.5" fill="#ce1126" />
      <rect y="22" width="32" height="10" fill="#1eb53a" />
    </>
  ),
  JOR: () => (
    <>
      <rect width="32" height="11" fill="#111111" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#007a3d" />
      <polygon points="0,0 16,16 0,32" fill="#ce1126" />
      <circle cx="6.2" cy="16" r="1.9" fill="#ffffff" />
    </>
  ),
  PLE: () => (
    <>
      <rect width="32" height="11" fill="#111111" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#007a3d" />
      <polygon points="0,0 16,16 0,32" fill="#ce1126" />
    </>
  ),
  UAE: () => (
    <>
      <rect x="9" width="23" height="11" fill="#00732f" />
      <rect x="9" y="11" width="23" height="10" fill="#ffffff" />
      <rect x="9" y="21" width="23" height="11" fill="#111111" />
      <rect width="10" height="32" fill="#ff0000" />
    </>
  ),
  THA: () => (
    <>
      <rect width="32" height="32" fill="#a51931" />
      <rect y="6" width="32" height="20" fill="#f4f5f8" />
      <rect y="10.5" width="32" height="11" fill="#2d2a4a" />
    </>
  ),
  IDN: () => (
    <>
      <rect width="32" height="16" fill="#ce1126" />
      <rect y="16" width="32" height="16" fill="#ffffff" />
    </>
  ),
  POL: () => (
    <>
      <rect width="32" height="16" fill="#ffffff" />
      <rect y="16" width="32" height="16" fill="#dc143c" />
    </>
  ),
  MAS: () => (
    <>
      <rect width="32" height="32" fill="#cc0001" />
      {[4, 10, 16, 22, 28].map((y) => (
        <rect key={y} y={y} width="32" height="3" fill="#ffffff" />
      ))}
      <rect width="16" height="16" fill="#010066" />
      <circle cx="8" cy="8" r="4" fill="#ffcc00" />
    </>
  ),
  CHN: () => (
    <>
      <rect width="32" height="32" fill="#ee1c25" />
      <polygon points="10,7 11.7,12 17,12 12.7,15.1 14.3,20 10,16.9 5.7,20 7.3,15.1 3,12 8.3,12" fill="#ffff00" />
      <circle cx="19" cy="8" r="1.2" fill="#ffff00" />
      <circle cx="22" cy="12" r="1.2" fill="#ffff00" />
      <circle cx="21" cy="17" r="1.2" fill="#ffff00" />
    </>
  ),
  SUI: () => (
    <>
      <rect width="32" height="32" fill="#d52b1e" />
      <rect x="13" y="6.5" width="6" height="19" fill="#ffffff" />
      <rect x="6.5" y="13" width="19" height="6" fill="#ffffff" />
    </>
  ),
  DEN: () => (
    <>
      <rect width="32" height="32" fill="#c60c30" />
      <rect x="10" width="5" height="32" fill="#ffffff" />
      <rect y="13.5" width="32" height="5" fill="#ffffff" />
    </>
  ),
  SWE: () => (
    <>
      <rect width="32" height="32" fill="#006aa7" />
      <rect x="10" width="5" height="32" fill="#fecc00" />
      <rect y="13.5" width="32" height="5" fill="#fecc00" />
    </>
  ),
  NOR: () => (
    <>
      <rect width="32" height="32" fill="#ba0c2f" />
      <rect x="9.5" width="7" height="32" fill="#ffffff" />
      <rect y="12.5" width="32" height="7" fill="#ffffff" />
      <rect x="11.2" width="3.6" height="32" fill="#00205b" />
      <rect y="14.2" width="32" height="3.6" fill="#00205b" />
    </>
  ),
  ISL: () => (
    <>
      <rect width="32" height="32" fill="#02529c" />
      <rect x="9.5" width="7" height="32" fill="#ffffff" />
      <rect y="12.5" width="32" height="7" fill="#ffffff" />
      <rect x="11.2" width="3.6" height="32" fill="#dc1e35" />
      <rect y="14.2" width="32" height="3.6" fill="#dc1e35" />
    </>
  ),
  FIN: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <rect x="10" width="5.5" height="32" fill="#003580" />
      <rect y="13.2" width="32" height="5.5" fill="#003580" />
    </>
  ),
  SCO: () => (
    <>
      <rect width="32" height="32" fill="#005eb8" />
      <path d="M0,0 L32,32 M32,0 L0,32" stroke="#ffffff" strokeWidth="6" />
    </>
  ),
  WAL: () => (
    <>
      <rect width="32" height="16" fill="#ffffff" />
      <rect y="16" width="32" height="16" fill="#00ab39" />
      <circle cx="16" cy="16" r="5.5" fill="#d30731" />
    </>
  ),
  AUT: () => (
    <>
      <rect width="32" height="11" fill="#ed2939" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#ed2939" />
    </>
  ),
  TUR: () => (
    <>
      <rect width="32" height="32" fill="#e30a17" />
      <circle cx="13.5" cy="16" r="6.5" fill="#ffffff" />
      <circle cx="15.3" cy="16" r="5.2" fill="#e30a17" />
      <polygon points="21.5,12.5 22.4,15 25,15 22.9,16.5 23.7,19 21.5,17.5 19.3,19 20.1,16.5 18,15 20.6,15" fill="#ffffff" />
    </>
  ),
  UKR: () => (
    <>
      <rect width="32" height="16" fill="#0057b7" />
      <rect y="16" width="32" height="16" fill="#ffd700" />
    </>
  ),
  SRB: () => (
    <>
      <rect width="32" height="11" fill="#c6363c" />
      <rect y="11" width="32" height="10" fill="#0c4076" />
      <rect y="21" width="32" height="11" fill="#ffffff" />
    </>
  ),
  RUS: () => (
    <>
      <rect width="32" height="11" fill="#ffffff" />
      <rect y="11" width="32" height="10" fill="#0039a6" />
      <rect y="21" width="32" height="11" fill="#d52b1e" />
    </>
  ),
  CZE: () => (
    <>
      <rect width="32" height="16" fill="#ffffff" />
      <rect y="16" width="32" height="16" fill="#d7141a" />
      <polygon points="0,0 16,16 0,32" fill="#11457e" />
    </>
  ),
  HUN: () => (
    <>
      <rect width="32" height="11" fill="#cd2a3e" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#436f4d" />
    </>
  ),
  ROU: () => (
    <>
      <rect width="11" height="32" fill="#002b7f" />
      <rect x="11" width="10" height="32" fill="#fcd116" />
      <rect x="21" width="11" height="32" fill="#ce1126" />
    </>
  ),
  SVK: () => (
    <>
      <rect width="32" height="11" fill="#ffffff" />
      <rect y="11" width="32" height="10" fill="#0b4ea2" />
      <rect y="21" width="32" height="11" fill="#ee1c25" />
    </>
  ),
  SVN: () => (
    <>
      <rect width="32" height="11" fill="#ffffff" />
      <rect y="11" width="32" height="10" fill="#005da4" />
      <rect y="21" width="32" height="11" fill="#ed1c24" />
    </>
  ),
  GEO: () => (
    <>
      <rect width="32" height="32" fill="#ffffff" />
      <rect x="13" width="6" height="32" fill="#ff0000" />
      <rect y="13" width="32" height="6" fill="#ff0000" />
      <rect x="5" y="5" width="3" height="3" fill="#ff0000" />
      <rect x="24" y="5" width="3" height="3" fill="#ff0000" />
      <rect x="5" y="24" width="3" height="3" fill="#ff0000" />
      <rect x="24" y="24" width="3" height="3" fill="#ff0000" />
    </>
  ),
  ALB: () => (
    <>
      <rect width="32" height="32" fill="#da291c" />
      <circle cx="16" cy="16" r="5" fill="#111111" />
    </>
  ),
  CHI: () => (
    <>
      <rect width="32" height="16" fill="#ffffff" />
      <rect y="16" width="32" height="16" fill="#d52b1e" />
      <rect width="15" height="16" fill="#0039a6" />
      <polygon points="7.5,3.5 8.8,7.1 12.6,7.1 9.5,9.3 10.6,12.8 7.5,10.6 4.4,12.8 5.5,9.3 2.4,7.1 6.2,7.1" fill="#ffffff" />
    </>
  ),
  PER: () => (
    <>
      <rect width="11" height="32" fill="#d91023" />
      <rect x="11" width="10" height="32" fill="#ffffff" />
      <rect x="21" width="11" height="32" fill="#d91023" />
    </>
  ),
  CRC: () => (
    <>
      <rect width="32" height="32" fill="#002b7f" />
      <rect y="6" width="32" height="20" fill="#ffffff" />
      <rect y="10.5" width="32" height="11" fill="#ce1126" />
    </>
  ),
  PAN: () => (
    <>
      <rect width="16" height="16" fill="#ffffff" />
      <rect x="16" width="16" height="16" fill="#d21034" />
      <rect y="16" width="16" height="16" fill="#005293" />
      <rect x="16" y="16" width="16" height="16" fill="#ffffff" />
    </>
  ),
  SYR: () => (
    <>
      <rect width="32" height="11" fill="#ce1126" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#111111" />
      <circle cx="11" cy="16" r="1.8" fill="#007a3d" />
      <circle cx="21" cy="16" r="1.8" fill="#007a3d" />
    </>
  ),
  OMA: () => (
    <>
      <rect width="10" height="32" fill="#db161b" />
      <rect x="10" width="22" height="11" fill="#ffffff" />
      <rect x="10" y="11" width="22" height="10" fill="#db161b" />
      <rect x="10" y="21" width="22" height="11" fill="#008000" />
    </>
  ),
  TJK: () => (
    <>
      <rect width="32" height="10" fill="#cc0000" />
      <rect y="10" width="32" height="12" fill="#ffffff" />
      <rect y="22" width="32" height="10" fill="#006600" />
      <circle cx="16" cy="16" r="2.2" fill="#f8c300" />
    </>
  ),
  KGZ: () => (
    <>
      <rect width="32" height="32" fill="#e8112d" />
      <circle cx="16" cy="16" r="5.5" fill="#ffef00" />
    </>
  ),
  LBN: () => (
    <>
      <rect width="32" height="9" fill="#ee161f" />
      <rect y="9" width="32" height="14" fill="#ffffff" />
      <rect y="23" width="32" height="9" fill="#ee161f" />
      <polygon points="16,10 21,21 11,21" fill="#00a651" />
    </>
  ),
  IND: () => (
    <>
      <rect width="32" height="11" fill="#ff9933" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#138808" />
      <circle cx="16" cy="16" r="3.4" fill="none" stroke="#000080" strokeWidth="1.2" />
    </>
  ),
  HKG: () => (
    <>
      <rect width="32" height="32" fill="#de2910" />
      <circle cx="16" cy="16" r="5.5" fill="#ffffff" opacity="0.92" />
      <circle cx="16" cy="16" r="2" fill="#de2910" />
    </>
  ),
  YEM: () => (
    <>
      <rect width="32" height="11" fill="#ce1126" />
      <rect y="11" width="32" height="10" fill="#ffffff" />
      <rect y="21" width="32" height="11" fill="#111111" />
    </>
  ),
  PRK: () => (
    <>
      <rect width="32" height="32" fill="#024fa2" />
      <rect y="6" width="32" height="20" fill="#ffffff" />
      <rect y="8" width="32" height="16" fill="#ed1c27" />
      <circle cx="12" cy="16" r="4.5" fill="#ffffff" />
      <circle cx="12" cy="16" r="2" fill="#ed1c27" />
    </>
  ),
  PHI: () => (
    <>
      <rect width="32" height="16" fill="#0038a8" />
      <rect y="16" width="32" height="16" fill="#ce1126" />
      <polygon points="0,0 16,16 0,32" fill="#ffffff" />
      <circle cx="6" cy="16" r="2.6" fill="#fcd116" />
    </>
  ),
  TKM: () => (
    <>
      <rect width="32" height="32" fill="#28ae60" />
      <rect x="6" width="5" height="32" fill="#d22630" />
      <circle cx="20" cy="11" r="4" fill="#ffffff" />
    </>
  ),
  MKD: () => (
    <>
      <rect width="32" height="32" fill="#d20000" />
      <circle cx="16" cy="16" r="5.2" fill="#ffe600" />
      <path d="M0,0 L16,16 L32,0 M0,32 L16,16 L32,32 M0,16 L32,16" stroke="#ffe600" strokeWidth="2.5" />
    </>
  ),
};

function isLightColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 175;
}

function getClubPatternIndex(tag: string): number {
  let hash = 0;
  for (let i = 0; i < tag.length; i++) {
    hash = (hash * 31 + tag.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 4;
}

function deriveShortTag(name: string, tag?: string): string {
  if (tag) return tag.slice(0, 3).toUpperCase();
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  return (normalized.slice(0, 3) || 'FC').padEnd(2, ' ');
}

export function TeamBadge({
  name,
  tag,
  colorHex,
  secondaryHex,
  logoUrl,
  kind,
  size = 20,
  className = '',
}: TeamBadgeProps) {
  const uid = useId().replace(/:/g, '');
  const [imgFailed, setImgFailed] = useState(false);
  const code = deriveShortTag(name, tag);
  const flagRenderer = FLAG_PATTERNS[code];
  const renderAsFlag = kind === 'national' ? Boolean(flagRenderer) : kind !== 'club' && Boolean(flagRenderer);

  const resolvedClubLogo =
    kind !== 'national' ? (logoUrl || CLUB_LOGO_BY_NAME[name] || null) : null;

  if (resolvedClubLogo && !imgFailed) {
    return (
      <img
        src={resolvedClubLogo}
        alt={name}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`object-contain shrink-0 select-none ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  if (renderAsFlag && flagRenderer) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        className={`shrink-0 ${className}`}
        aria-label={name}
      >
        <defs>
          <clipPath id={`flag_${uid}`}>
            <circle cx="16" cy="16" r="14.5" />
          </clipPath>
        </defs>
        <g clipPath={`url(#flag_${uid})`}>{flagRenderer(uid)}</g>
        <circle cx="16" cy="16" r="14.5" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.6" />
      </svg>
    );
  }

  // Fallback shield crest (used for custom user-created teams or when offline)
  const primary = colorHex || '#2563eb';
  const secondary = secondaryHex || (isLightColor(primary) ? '#1e293b' : '#f8fafc');
  const pattern = getClubPatternIndex(code);
  const textColor = isLightColor(primary) ? '#0f172a' : '#ffffff';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={`shrink-0 ${className}`}
      aria-label={name}
    >
      <defs>
        <clipPath id={`shield_${uid}`}>
          <path d="M5,4 L27,4 L27,16 C27,23.5 21,27.5 16,30 C11,27.5 5,23.5 5,16 Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#shield_${uid})`}>
        <rect width="32" height="32" fill={primary} />
        {pattern === 0 && (
          <>
            <rect x="0" y="0" width="32" height="7" fill={secondary} opacity="0.9" />
            <rect x="0" y="24" width="32" height="8" fill={secondary} opacity="0.28" />
          </>
        )}
        {pattern === 1 && (
          <>
            <rect x="11" y="0" width="4" height="32" fill={secondary} opacity="0.32" />
            <rect x="17" y="0" width="4" height="32" fill={secondary} opacity="0.32" />
            <rect x="0" y="0" width="32" height="5.5" fill={secondary} opacity="0.85" />
          </>
        )}
        {pattern === 2 && (
          <>
            <polygon points="0,0 16,0 16,32 0,32" fill={primary} />
            <polygon points="16,0 32,0 32,32 16,32" fill={secondary} opacity="0.26" />
            <polygon points="5,4 27,4 16,12" fill={secondary} opacity="0.45" />
          </>
        )}
        {pattern === 3 && (
          <>
            <polygon points="0,24 28,0 32,5 4,30" fill={secondary} opacity="0.28" />
            <rect x="0" y="0" width="32" height="5" fill={secondary} opacity="0.88" />
          </>
        )}
        <rect x="5" y="10.5" width="22" height="10" fill={primary} opacity="0.86" />
      </g>
      <path
        d="M5,4 L27,4 L27,16 C27,23.5 21,27.5 16,30 C11,27.5 5,23.5 5,16 Z"
        fill="none"
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="1.5"
      />
      <text
        x="16"
        y="18.6"
        textAnchor="middle"
        fontSize="8.8"
        fontWeight="900"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
        fill={textColor}
        letterSpacing="0.2"
      >
        {code.slice(0, 3)}
      </text>
    </svg>
  );
}
