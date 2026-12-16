import React from 'react';
import { PropertyType, type BoardEdition, type Property } from '@greedstreet/shared';
import { CITY_LANDMARK_PATHS } from './cityLandmarks';

export type CountryEditionId = 'indian' | 'usa' | 'uk' | 'japan' | 'uae' | 'france';

export const COUNTRY_EDITION_IDS: readonly CountryEditionId[] = [
  'indian',
  'usa',
  'uk',
  'japan',
  'uae',
  'france',
] as const;

export const STREET_BOARD_POSITIONS = [
  1, 3, 6, 8, 9, 11, 13, 14, 16, 18, 19, 21, 23, 24, 26, 27, 29, 31, 32, 34, 37, 39,
] as const;

export interface LandmarkArtEntry {
  id: string;
  label: string;
  svg: React.ReactNode;
}

function SvgArt({
  id,
  edge,
  children,
}: {
  id: string;
  edge?: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      className={`tile-corner-place-art${edge ? ` landmark-edge-${edge}` : ''}`}
      data-landmark-id={id}
      data-landmark-edge={edge}
      viewBox="0 0 36 48"
      fill="currentColor"
      fillRule="evenodd"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function makeEntry(id: string, label: string, paths: React.ReactNode): LandmarkArtEntry {
  return { id, label, svg: <SvgArt id={id}>{paths}</SvgArt> };
}

/**
 * Deterministic ${edition}:${boardPosition} mapping for every street property
 * in India and the 5 new country editions (132 total entries).
 */
export const COUNTRY_LANDMARK_ART_MAP: Record<string, LandmarkArtEntry> = {
  // === INDIA (indian) ===
  'indian:1': makeEntry(
    'indian-dal-lake',
    'Dal Lake Shikara',
    <>
      <circle cx="25" cy="12" r="5" />
      <path d="M5 29 L31 29 L26 23 L10 23 Z M14 23 L14 17 L22 17 L22 23 Z" />
      <path d="M2 35 Q10 31 18 35 T34 35 L34 42 L2 42 Z" />
    </>
  ),
  'indian:3': makeEntry(
    'indian-golden-temple',
    'Golden Temple',
    <>
      <path d="M18 5 C21 10, 24 13, 24 17 L12 17 C12 13, 15 10, 18 5 Z" />
      <rect x="7" y="17" width="22" height="15" rx="1.5" />
      <circle cx="9" cy="14" r="2.5" />
      <circle cx="27" cy="14" r="2.5" />
      <rect x="2" y="34" width="32" height="10" rx="1" opacity="0.7" />
    </>
  ),
  'indian:6': makeEntry(
    'indian-shimla-hills',
    'Shimla Toy Train Ridge',
    <>
      <polygon points="10,12 20,30 2,30" />
      <polygon points="24,8 35,30 13,30" />
      <path d="M2 31 L34 31 L34 44 L29 44 L29 37 C29 35 24 35 24 37 L24 44 L19 44 L19 37 C19 35 14 35 14 37 L14 44 L9 44 L9 37 C9 35 4 35 4 37 L4 44 L2 44 Z" />
    </>
  ),
  'indian:8': makeEntry(
    'indian-open-hand',
    'Open Hand Monument',
    <>
      <path d="M14 26 L10 15 L12.5 14 L15 21 L15 8 L17.5 8 L17.5 20 L19.5 6 L22 6 L21.5 20 L24 9 L26.5 10 L24 23 L29 17 L30.5 19 L23 29 L14 29 Z" />
      <rect x="16" y="29" width="4" height="10" />
      <rect x="9" y="39" width="18" height="5" rx="1" />
    </>
  ),
  'indian:9': makeEntry(
    'indian-lakshman-jhula',
    'Lakshman Jhula Bridge',
    <>
      <rect x="6" y="11" width="4" height="31" rx="1" />
      <rect x="26" y="11" width="4" height="31" rx="1" />
      <path d="M2 14 Q18 28 34 14 L34 17 Q18 31 2 17 Z" />
      <rect x="2" y="28" width="32" height="3.5" />
    </>
  ),
  'indian:11': makeEntry(
    'indian-hawa-mahal',
    'Hawa Mahal',
    <>
      <polygon points="18,4 25,12 11,12" />
      <path d="M9 12 H27 V20 H30 V29 H32 V44 H4 V29 H6 V20 H9 Z M12 15 A1.5 1.5 0 1 0 15 15 A1.5 1.5 0 1 0 12 15 M21 15 A1.5 1.5 0 1 0 24 15 A1.5 1.5 0 1 0 21 15 M11 24 H14 V27 H11 Z M16.5 24 H19.5 V27 H16.5 Z M22 24 H25 V27 H22 Z M9 33 H13 V38 H9 Z M16 33 H20 V38 H16 Z M23 33 H27 V38 H23 Z" />
    </>
  ),
  'indian:13': makeEntry(
    'indian-lake-palace',
    'Udaipur Lake Palace',
    <>
      <circle cx="18" cy="11" r="4" />
      <circle cx="9" cy="16" r="2.8" />
      <circle cx="27" cy="16" r="2.8" />
      <path d="M5 19 H31 V34 H5 Z M11 23 H15 V30 H11 Z M21 23 H25 V30 H21 Z" />
      <path d="M2 37 Q10 34 18 37 T34 37 L34 43 L2 43 Z" />
    </>
  ),
  'indian:14': makeEntry(
    'indian-sabarmati-ashram',
    'Sabarmati Heritage',
    <>
      <polygon points="18,8 33,21 3,21" />
      <path d="M6 21 H30 V42 H6 Z M10 26 H15 V33 H10 Z M21 26 H26 V33 H21 Z M16 35 H20 V42 H16 Z" />
      <rect x="2" y="42" width="32" height="2.5" />
    </>
  ),
  'indian:16': makeEntry(
    'indian-ganga-ghats',
    'Varanasi Ganga Ghats',
    <>
      <path d="M11 6 L16 18 L6 18 Z" />
      <rect x="6" y="18" width="10" height="12" />
      <path d="M3 30 H24 V34 H28 V38 H32 V43 H3 Z" />
      <path d="M27 17 C29 20 29 24 27 25 C25 24 25 20 27 17 Z" />
    </>
  ),
  'indian:18': makeEntry(
    'indian-rumi-darwaza',
    'Rumi Darwaza',
    <>
      <path d="M18 4 C25 9, 29 15, 29 21 L29 44 L23 44 L23 30 C23 24, 13 24, 13 30 L13 44 L7 44 L7 21 C7 15, 11 9, 18 4 Z" />
      <circle cx="10" cy="10" r="2" />
      <circle cx="26" cy="10" r="2" />
    </>
  ),
  'indian:19': makeEntry(
    'indian-taj-mahal',
    'Taj Mahal',
    <>
      <rect x="2" y="16" width="2.5" height="28" rx="1" />
      <rect x="31.5" y="16" width="2.5" height="28" rx="1" />
      <path d="M18 4 C22.5 9, 25 13, 25 18 H11 C11 13, 13.5 9, 18 4 Z" />
      <circle cx="10" cy="17" r="2.2" />
      <circle cx="26" cy="17" r="2.2" />
      <path d="M6 20 H30 V44 H22 V32 C22 27.5, 14 27.5, 14 32 V44 H6 Z" />
    </>
  ),
  'indian:21': makeEntry(
    'indian-india-gate',
    'India Gate',
    <>
      <rect x="9" y="5" width="18" height="5" rx="1" />
      <path d="M5 11 H31 V44 H23 V28 C23 22, 13 22, 13 28 V44 H5 Z" />
    </>
  ),
  'indian:23': makeEntry(
    'indian-shaniwar-wada',
    'Shaniwar Wada Bastion',
    <>
      <path d="M4 9 H10 V13 H15 V9 H21 V13 H26 V9 H32 V44 H22 V31 C22 26, 14 26, 14 31 V44 H4 Z" />
    </>
  ),
  'indian:24': makeEntry(
    'indian-zero-mile',
    'Nagpur Zero Mile',
    <>
      <polygon points="18,4 21,31 15,31" />
      <rect x="11" y="31" width="14" height="5" rx="1" />
      <rect x="7" y="36" width="22" height="8" rx="1" />
    </>
  ),
  'indian:26': makeEntry(
    'indian-howrah-bridge',
    'Howrah Bridge',
    <>
      <path d="M6 12 L10 12 L12 42 L6 42 Z M26 12 L30 12 L30 42 L24 42 Z" />
      <path d="M2 24 L9 14 L27 14 L34 24 L34 27 L27 17 L9 17 L2 27 Z" />
      <rect x="2" y="30" width="32" height="4" />
    </>
  ),
  'indian:27': makeEntry(
    'indian-darjeeling-tea',
    'Darjeeling Tea Hills',
    <>
      <polygon points="18,6 28,22 8,22" />
      <path d="M2 31 Q10 22 18 28 T34 26 V43 H2 Z" />
      <rect x="16.5" y="19" width="3" height="8" />
    </>
  ),
  'indian:29': makeEntry(
    'indian-konark-temple',
    'Konark Sun Temple',
    <>
      <polygon points="18,4 26,24 10,24" />
      <circle cx="18" cy="34" r="9" />
      <circle cx="18" cy="34" r="3" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'indian:31': makeEntry(
    'indian-charminar',
    'Charminar',
    <>
      <rect x="5" y="7" width="4" height="37" rx="1" />
      <rect x="27" y="7" width="4" height="37" rx="1" />
      <rect x="11" y="12" width="3" height="10" rx="1" />
      <rect x="22" y="12" width="3" height="10" rx="1" />
      <path d="M9 19 H27 V44 H22 V32 C22 27, 14 27, 14 32 V44 H9 Z" />
    </>
  ),
  'indian:32': makeEntry(
    'indian-vidhana-soudha',
    'Vidhana Soudha',
    <>
      <path d="M18 5 C22 9, 23 14, 23 18 H13 C13 14, 14 9, 18 5 Z" />
      <rect x="9" y="14" width="3" height="7" />
      <rect x="24" y="14" width="3" height="7" />
      <path d="M3 21 H33 V42 H3 Z M7 27 H10 V37 H7 Z M13 27 H16 V37 H13 Z M20 27 H23 V37 H20 Z M26 27 H29 V37 H26 Z" />
    </>
  ),
  'indian:34': makeEntry(
    'indian-marina-beach',
    'Chennai Marina Beach',
    <>
      <circle cx="9" cy="11" r="4" />
      <polygon points="27,5 29.5,11 24.5,11" />
      <rect x="24.5" y="11" width="5" height="21" rx="1" />
      <path d="M2 31 Q11 26 20 31 T34 29 V35 H2 Z" opacity="0.65" />
      <path d="M2 37 Q10 33 18 37 T34 37 V44 H2 Z" />
    </>
  ),
  'indian:37': makeEntry(
    'indian-goa-palms',
    'Goa Coastal Palms',
    <>
      <circle cx="26" cy="11" r="4.5" />
      <path d="M14 40 Q15 26 12 18 L14 18 Q18 26 17 40 Z" />
      <path d="M4 16 Q11 12 13 18 Q7 18 4 16 Z M13 18 Q18 11 23 15 Q17 17 13 18 Z M13 18 Q17 20 21 25 Q15 22 13 18 Z" />
      <path d="M2 39 Q10 35 18 39 T34 39 V44 H2 Z" />
    </>
  ),
  'indian:39': makeEntry(
    'indian-gateway-mumbai',
    'Gateway of India',
    <>
      <path d="M18 6 C22 10, 23 14, 23 17 H13 C13 14, 14 10, 18 6 Z" />
      <rect x="5" y="11" width="3" height="7" />
      <rect x="28" y="11" width="3" height="7" />
      <path d="M4 18 H32 V44 H23 V30 C23 24, 13 24, 13 30 V44 H4 Z M6 31 H10 V44 H6 Z M26 31 H30 V44 H26 Z" />
    </>
  ),

  // === USA (usa) ===
  'usa:1': makeEntry(
    'usa-boston-tower',
    'Freedom Trail Spire',
    <>
      <polygon points="18,4 22,16 14,16" />
      <rect x="13" y="16" width="10" height="12" />
      <rect x="6" y="28" width="24" height="16" rx="1.5" />
    </>
  ),
  'usa:3': makeEntry(
    'usa-liberty-bell',
    'Liberty Bell',
    <>
      <rect x="10" y="7" width="16" height="4" rx="1.5" />
      <path d="M12 12 C12 9, 24 9, 24 12 L28 34 H8 Z" />
      <circle cx="18" cy="37" r="2.5" />
    </>
  ),
  'usa:6': makeEntry(
    'usa-portland-bridge',
    'St. Johns Bridge',
    <>
      <polygon points="10,9 13,42 7,42" />
      <polygon points="26,9 29,42 23,42" />
      <path d="M2 22 Q18 33 34 22 V25 Q18 36 2 25 Z" />
      <rect x="2" y="33" width="32" height="3.5" />
    </>
  ),
  'usa:8': makeEntry(
    'usa-red-rocks',
    'Red Rocks Amphitheatre',
    <>
      <polygon points="4,42 11,10 19,26 27,8 34,42" />
    </>
  ),
  'usa:9': makeEntry(
    'usa-space-needle',
    'Seattle Space Needle',
    <>
      <rect x="17" y="4" width="2" height="8" />
      <ellipse cx="18" cy="14" rx="12" ry="3.5" />
      <ellipse cx="18" cy="18" rx="9" ry="2.2" />
      <path d="M14 20 L11 44 H14 L18 28 L22 44 H25 L22 20 Z" />
    </>
  ),
  'usa:11': makeEntry(
    'usa-texas-capitol',
    'Texas Capitol Dome',
    <>
      <rect x="17" y="4" width="2" height="5" />
      <path d="M11 19 C11 10, 25 10, 25 19 Z" />
      <rect x="9" y="19" width="18" height="6" />
      <rect x="3" y="25" width="30" height="19" rx="1" />
    </>
  ),
  'usa:13': makeEntry(
    'usa-nashville-parthenon',
    'Nashville Parthenon',
    <>
      <polygon points="18,9 33,18 3,18" />
      <path d="M5 18 H31 V39 H5 Z M9 21 V36 H12 V21 Z M16.5 21 V36 H19.5 V21 Z M24 21 V36 H27 V21 Z" />
      <rect x="3" y="39" width="30" height="5" />
    </>
  ),
  'usa:14': makeEntry(
    'usa-french-quarter',
    'French Quarter Archway',
    <>
      <rect x="5" y="11" width="26" height="33" rx="2" />
      <rect x="3" y="22" width="30" height="3" />
      <path d="M13 44 V32 C13 28, 23 28, 23 32 V44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'usa:16': makeEntry(
    'usa-miami-deco',
    'Miami Art Deco',
    <>
      <rect x="13" y="7" width="10" height="37" rx="1.5" />
      <rect x="6" y="16" width="6" height="28" rx="1" />
      <rect x="24" y="16" width="6" height="28" rx="1" />
      <rect x="17" y="3" width="2" height="5" />
    </>
  ),
  'usa:18': makeEntry(
    'usa-diamond-head',
    'Diamond Head Crater',
    <>
      <polygon points="3,34 15,17 24,22 33,19 34,34" />
      <path d="M2 37 Q10 33 18 37 T34 37 V43 H2 Z" />
    </>
  ),
  'usa:19': makeEntry(
    'usa-coronado-turret',
    'Hotel del Coronado',
    <>
      <polygon points="18,5 25,18 11,18" />
      <rect x="11" y="18" width="14" height="26" />
      <polygon points="6,19 10,27 2,27" />
      <rect x="3" y="27" width="8" height="17" />
      <rect x="25" y="25" width="8" height="19" />
    </>
  ),
  'usa:21': makeEntry(
    'usa-cloud-gate',
    'Chicago Cloud Gate',
    <>
      <path d="M4 27 C4 14, 32 14, 32 27 C32 36, 25 38, 22 33 C19 29, 17 29, 14 33 C11 38, 4 36, 4 27 Z" />
      <rect x="3" y="40" width="30" height="3" />
    </>
  ),
  'usa:23': makeEntry(
    'usa-hollywood-sign',
    'LA Hollywood Sign',
    <>
      <path d="M4 17 H7 V23 H10 V17 H13 V31 H10 V25.5 H7 V31 H4 Z" />
      <path d="M15 16 H18 V27 L20 20 H22 L24 27 V16 H27 V31 H24 L21 24 L18 31 H15 Z" />
      <path d="M29 17 H33 C34.5 17 35 18 35 20 V28 C35 30 34.5 31 33 31 H29 Z M31 19.5 V28.5 H32.8 V19.5 Z" />
      <path d="M1 43 Q18 28 35 43 Z" />
    </>
  ),
  'usa:24': makeEntry(
    'usa-vegas-sign',
    'Las Vegas Welcome',
    <>
      <polygon points="18,6 33,21 18,36 3,21" />
      <rect x="16.5" y="34" width="3" height="10" />
    </>
  ),
  'usa:26': makeEntry(
    'usa-gateway-arch',
    'St. Louis Gateway Arch',
    <>
      <path d="M5 43 C5 8, 31 8, 31 43 H26 C26 15, 10 15, 10 43 Z" />
    </>
  ),
  'usa:27': makeEntry(
    'usa-lincoln-memorial',
    'Lincoln Memorial',
    <>
      <rect x="6" y="10" width="24" height="5" rx="1" />
      <rect x="4" y="15" width="28" height="4" />
      <path d="M6 19 H30 V38 H6 Z M9 22 V35 H12 V22 Z M14.5 22 V35 H17.5 V22 Z M20 22 V35 H23 V22 Z M25.5 22 V35 H28 V22 Z" />
      <rect x="3" y="38" width="30" height="6" />
    </>
  ),
  'usa:29': makeEntry(
    'usa-golden-gate',
    'Golden Gate Bridge',
    <>
      <rect x="8" y="8" width="3.5" height="36" />
      <rect x="24.5" y="8" width="3.5" height="36" />
      <path d="M2 15 Q18 30 34 15 V18 Q18 33 2 18 Z" />
      <rect x="2" y="30" width="32" height="3.5" />
    </>
  ),
  'usa:31': makeEntry(
    'usa-the-alamo',
    'The Alamo Mission',
    <>
      <path d="M12 14 C12 8, 24 8, 24 14 L24 18 H32 V44 H4 V18 H12 Z" />
      <path d="M15 44 V33 C15 30, 21 30, 21 33 V44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'usa:32': makeEntry(
    'usa-charleston-gables',
    'Charleston Rainbow Row',
    <>
      <polygon points="8,14 14,22 2,22" />
      <rect x="3" y="22" width="10" height="22" />
      <polygon points="19,10 25,18 13,18" />
      <rect x="14" y="18" width="10" height="26" />
      <polygon points="29,15 34,22 24,22" />
      <rect x="24" y="22" width="9" height="22" />
    </>
  ),
  'usa:34': makeEntry(
    'usa-mount-rushmore',
    'Mount Rushmore Peaks',
    <>
      <path d="M2 43 L6 18 L11 13 L15 21 L18 11 L22 20 L26 12 L31 19 L34 43 Z" />
      <circle cx="11" cy="20" r="2.2" />
      <circle cx="18" cy="18" r="2.4" />
      <circle cx="25" cy="19" r="2.2" />
    </>
  ),
  'usa:37': makeEntry(
    'usa-rodeo-palms',
    'Beverly Hills Palms',
    <>
      <path d="M16 44 L17 20 L19 20 L20 44 Z" />
      <path d="M6 17 Q14 11 18 19 Q11 21 6 17 Z M18 19 Q22 10 30 16 Q24 20 18 19 Z M18 19 Q12 22 9 29 Q15 24 18 19 Z M18 19 Q23 22 27 29 Q20 25 18 19 Z" />
    </>
  ),
  'usa:39': makeEntry(
    'usa-statue-of-liberty',
    'Statue of Liberty',
    <>
      <path d="M9 12 L12 20 L10 44 H26 L23 20 L14 20 L12 10 Z" />
      <circle cx="18" cy="16" r="4" />
      <polygon points="11,5 12,11 9,11" />
      <path d="M14 12 L18 8 L22 12 Z" />
    </>
  ),

  // === UNITED KINGDOM (uk) ===
  'uk:1': makeEntry(
    'uk-titanic-belfast',
    'Belfast Maritime Prow',
    <>
      <polygon points="18,6 32,20 24,42 12,42 4,20" />
      <rect x="6" y="42" width="24" height="2.5" />
    </>
  ),
  'uk:3': makeEntry(
    'uk-cardiff-castle',
    'Cardiff Castle Keep',
    <>
      <path d="M5 10 H10 V14 H15 V10 H21 V14 H26 V10 H31 V44 H5 Z" />
      <path d="M15 44 V32 C15 28, 21 28, 21 32 V44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'uk:6': makeEntry(
    'uk-york-minster',
    'York Minster',
    <>
      <rect x="6" y="8" width="6" height="36" />
      <rect x="24" y="8" width="6" height="36" />
      <polygon points="18,12 25,24 11,24" />
      <rect x="11" y="24" width="14" height="20" />
      <circle cx="18" cy="30" r="3.5" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'uk:8': makeEntry(
    'uk-canterbury-spire',
    'Canterbury Bell Harry',
    <>
      <polygon points="18,4 22,12 14,12" />
      <rect x="12" y="12" width="12" height="32" rx="1" />
      <rect x="5" y="24" width="6" height="20" />
      <rect x="25" y="24" width="6" height="20" />
    </>
  ),
  'uk:9': makeEntry(
    'uk-conwy-castle',
    'Conwy Towers',
    <>
      <rect x="5" y="14" width="8" height="30" rx="1" />
      <rect x="23" y="14" width="8" height="30" rx="1" />
      <rect x="13" y="23" width="10" height="21" />
      <rect x="7" y="8" width="4" height="6" />
      <rect x="25" y="8" width="4" height="6" />
    </>
  ),
  'uk:11': makeEntry(
    'uk-royal-liver-liverpool',
    'Liverpool Royal Pier',
    <>
      <polygon points="10,7 14,15 6,15" />
      <rect x="6" y="15" width="8" height="29" />
      <polygon points="26,7 30,15 22,15" />
      <rect x="22" y="15" width="8" height="29" />
      <rect x="14" y="22" width="8" height="22" />
    </>
  ),
  'uk:13': makeEntry(
    'uk-manchester-townhall',
    'Manchester Town Hall',
    <>
      <polygon points="18,3 22,17 14,17" />
      <rect x="14" y="17" width="8" height="27" />
      <rect x="4" y="24" width="28" height="20" />
    </>
  ),
  'uk:14': makeEntry(
    'uk-clifton-bridge',
    'Clifton Suspension Bridge',
    <>
      <rect x="7" y="10" width="4" height="33" />
      <rect x="25" y="10" width="4" height="33" />
      <path d="M2 14 Q18 28 34 14 V17 Q18 31 2 17 Z" />
      <rect x="2" y="28" width="32" height="3.5" />
    </>
  ),
  'uk:16': makeEntry(
    'uk-kelvingrove-glasgow',
    'Glasgow Kelvingrove',
    <>
      <polygon points="12,8 15,17 9,17" />
      <rect x="9" y="17" width="6" height="27" />
      <polygon points="24,8 27,17 21,17" />
      <rect x="21" y="17" width="6" height="27" />
      <rect x="4" y="25" width="28" height="19" />
    </>
  ),
  'uk:18': makeEntry(
    'uk-birmingham-rotunda',
    'Birmingham Rotunda',
    <>
      <ellipse cx="18" cy="10" rx="10" ry="3.5" />
      <rect x="8" y="10" width="20" height="34" rx="2" />
      <rect x="11" y="17" width="14" height="2.5" fill="#ffffff" opacity="0.45" />
      <rect x="11" y="24" width="14" height="2.5" fill="#ffffff" opacity="0.45" />
      <rect x="11" y="31" width="14" height="2.5" fill="#ffffff" opacity="0.45" />
    </>
  ),
  'uk:19': makeEntry(
    'uk-tyne-bridge',
    'Newcastle Tyne Bridge',
    <>
      <path d="M4 34 C4 12, 32 12, 32 34 H28 C28 18, 8 18, 8 34 Z" />
      <rect x="2" y="29" width="32" height="4" />
      <rect x="5" y="33" width="5" height="11" />
      <rect x="26" y="33" width="5" height="11" />
    </>
  ),
  'uk:21': makeEntry(
    'uk-stratford-timber',
    'Stratford Theatre',
    <>
      <polygon points="18,9 32,20 4,20" />
      <rect x="5" y="20" width="26" height="24" />
      <rect x="16" y="20" width="4" height="24" fill="#ffffff" opacity="0.35" />
      <rect x="5" y="30" width="26" height="3" fill="#ffffff" opacity="0.35" />
    </>
  ),
  'uk:23': makeEntry(
    'uk-radcliffe-camera',
    'Oxford Radcliffe Camera',
    <>
      <rect x="16.5" y="4" width="3" height="6" />
      <path d="M18 9 C25 11, 28 16, 28 22 H8 C8 16, 11 11, 18 9 Z" />
      <rect x="6" y="22" width="24" height="22" rx="1.5" />
    </>
  ),
  'uk:24': makeEntry(
    'uk-kings-college',
    "King's College Chapel",
    <>
      <rect x="5" y="7" width="3.5" height="37" />
      <rect x="27.5" y="7" width="3.5" height="37" />
      <rect x="11" y="13" width="2.5" height="31" />
      <rect x="22.5" y="13" width="2.5" height="31" />
      <rect x="8.5" y="19" width="19" height="25" />
    </>
  ),
  'uk:26': makeEntry(
    'uk-brighton-pavilion',
    'Royal Pavilion',
    <>
      <path d="M18 6 C23 11, 24 16, 24 20 H12 C12 16, 13 11, 18 6 Z" />
      <circle cx="9" cy="18" r="3" />
      <circle cx="27" cy="18" r="3" />
      <rect x="4" y="21" width="28" height="23" />
    </>
  ),
  'uk:27': makeEntry(
    'uk-stonehenge',
    'Stonehenge',
    <>
      <rect x="6" y="17" width="11" height="4" rx="1" />
      <rect x="7" y="21" width="3.5" height="21" />
      <rect x="13" y="21" width="3.5" height="21" />
      <rect x="19" y="17" width="11" height="4" rx="1" />
      <rect x="20" y="21" width="3.5" height="21" />
      <rect x="26" y="21" width="3.5" height="21" />
    </>
  ),
  'uk:29': makeEntry(
    'uk-roman-baths',
    'Bath Colonnade',
    <>
      <rect x="4" y="10" width="28" height="5" />
      <rect x="6" y="15" width="3" height="21" />
      <rect x="13" y="15" width="3" height="21" />
      <rect x="20" y="15" width="3" height="21" />
      <rect x="27" y="15" width="3" height="21" />
      <rect x="3" y="36" width="30" height="8" rx="1" />
    </>
  ),
  'uk:31': makeEntry(
    'uk-windsor-roundtower',
    'Windsor Round Tower',
    <>
      <rect x="17" y="4" width="2" height="9" />
      <rect x="2" y="4" width="7" height="5" transform="translate(17 0)" />
      <path d="M7 13 H29 V24 H32 V44 H4 V24 H7 Z" />
    </>
  ),
  'uk:32': makeEntry(
    'uk-loch-ness',
    'Inverness Highland Loch',
    <>
      <polygon points="3,31 12,13 21,31" />
      <polygon points="15,31 25,10 34,31" />
      <path d="M2 35 Q10 32 18 35 T34 35 V43 H2 Z" />
    </>
  ),
  'uk:34': makeEntry(
    'uk-edinburgh-castle',
    'Edinburgh Castle Crag',
    <>
      <path d="M9 10 H14 V13 H22 V10 H27 V24 H9 Z" />
      <polygon points="3,44 7,24 29,24 33,44" />
    </>
  ),
  'uk:37': makeEntry(
    'uk-westminster-abbey',
    'Westminster Abbey',
    <>
      <rect x="6" y="7" width="7" height="37" />
      <rect x="23" y="7" width="7" height="37" />
      <polygon points="18,14 23,24 13,24" />
      <rect x="13" y="24" width="10" height="20" />
    </>
  ),
  'uk:39': makeEntry(
    'uk-london-bigben',
    'London Big Ben',
    <>
      <polygon points="18,3 24,14 12,14" />
      <rect x="11" y="14" width="14" height="30" rx="1" />
      <circle cx="18" cy="22" r="4.2" fill="#ffffff" opacity="0.6" />
    </>
  ),

  // === JAPAN (japan) ===
  'japan:1': makeEntry(
    'japan-todaiji-nara',
    'Nara Todai-ji Temple',
    <>
      <path d="M4 17 Q18 11 32 17 L29 22 H7 Z" />
      <path d="M3 26 H33 L31 31 H5 Z" />
      <rect x="6" y="31" width="24" height="13" />
    </>
  ),
  'japan:3': makeEntry(
    'japan-kamakura-buddha',
    'Kamakura Great Buddha',
    <>
      <circle cx="18" cy="14" r="6" />
      <path d="M8 38 C8 25, 13 21, 18 21 C23 21, 28 25, 28 38 Z" />
      <rect x="5" y="38" width="26" height="6" rx="1.5" />
    </>
  ),
  'japan:6': makeEntry(
    'japan-toshogu-shrine',
    'Nikko Toshogu Shrine',
    <>
      <path d="M4 15 Q18 7 32 15 L30 19 H6 Z" />
      <path d="M9 12 Q18 8 27 12 L25 15 H11 Z" />
      <rect x="5" y="19" width="26" height="4" rx="0.8" />
      <path d="M7 23 H29 V41 H22 V29 C22 25.5 14 25.5 14 29 V41 H7 Z" />
      <rect x="3" y="41" width="30" height="3" rx="0.8" />
    </>
  ),
  'japan:8': makeEntry(
    'japan-matsumoto-castle',
    'Matsumoto Castle',
    <>
      <path d="M12 10 Q18 6 24 10 L26 16 H10 Z" />
      <path d="M7 18 H29 L31 24 H5 Z" />
      <path d="M5 26 H31 L33 33 H3 Z" />
      <polygon points="5,44 8,33 28,33 31,44" />
    </>
  ),
  'japan:9': makeEntry(
    'japan-kotoji-lantern',
    'Kenroku-en Lantern',
    <>
      <path d="M10 15 Q18 9 26 15 H10 Z" />
      <rect x="13" y="15" width="10" height="7" />
      <rect x="11" y="22" width="14" height="3" />
      <path d="M12 25 L8 42 H12 L18 28 L24 42 H28 L24 25 Z" />
    </>
  ),
  'japan:11': makeEntry(
    'japan-nagasaki-garden',
    'Glover Gabled Villa',
    <>
      <polygon points="18,10 33,22 3,22" />
      <path d="M6 22 H30 V43 H6 Z M10 27 H15 V38 H10 Z M21 27 H26 V38 H21 Z" />
    </>
  ),
  'japan:13': makeEntry(
    'japan-kobe-port-tower',
    'Kobe Port Tower',
    <>
      <ellipse cx="18" cy="11" rx="8" ry="3" />
      <path d="M11 13 C16 24, 16 32, 9 43 H27 C20 32, 20 24, 25 13 Z" />
    </>
  ),
  'japan:14': makeEntry(
    'japan-yokohama-bay',
    'Minato Mirai',
    <>
      <path d="M14 6 L20 11 V43 H8 V13 Z" />
      <circle cx="27" cy="27" r="7" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </>
  ),
  'japan:16': makeEntry(
    'japan-sapporo-clock',
    'Sapporo Clock Tower',
    <>
      <polygon points="18,4 23,13 13,13" />
      <rect x="13" y="13" width="10" height="10" />
      <circle cx="18" cy="18" r="2.8" fill="#ffffff" opacity="0.6" />
      <polygon points="6,23 30,23 33,29 3,29" />
      <rect x="5" y="29" width="26" height="15" />
    </>
  ),
  'japan:18': makeEntry(
    'japan-sendai-crescent',
    'Sendai Crescent Helm',
    <>
      <path d="M8 10 Q18 22 28 10 Q18 27 8 10 Z" />
      <path d="M9 24 C9 18, 27 18, 27 24 L30 40 H6 Z" />
    </>
  ),
  'japan:19': makeEntry(
    'japan-hakone-torii',
    'Hakone Lake Torii',
    <>
      <path d="M5 12 Q18 16 31 12 L30 16 H6 Z" />
      <rect x="9" y="16" width="3.5" height="22" />
      <rect x="23.5" y="16" width="3.5" height="22" />
      <rect x="7" y="21" width="22" height="3" />
      <path d="M2 39 Q10 36 18 39 T34 39 V43 H2 Z" />
    </>
  ),
  'japan:21': makeEntry(
    'japan-nagoya-castle',
    'Nagoya Castle',
    <>
      <path d="M11 7 L14 12 H22 L25 7 L26 14 H10 Z" />
      <rect x="8" y="14" width="20" height="10" />
      <rect x="5" y="24" width="26" height="10" />
      <polygon points="4,44 7,34 29,34 32,44" />
    </>
  ),
  'japan:23': makeEntry(
    'japan-hiroshima-dome',
    'Peace Memorial Dome',
    <>
      <circle cx="18" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="8" y="19" width="20" height="25" />
    </>
  ),
  'japan:24': makeEntry(
    'japan-miyajima-torii',
    'Itsukushima Torii',
    <>
      <path d="M3 10 Q18 15 33 10 L31 15 H5 Z" />
      <rect x="10" y="15" width="3.5" height="26" />
      <rect x="22.5" y="15" width="3.5" height="26" />
      <rect x="7" y="20" width="22" height="3" />
      <rect x="3" y="40" width="30" height="3" />
    </>
  ),
  'japan:26': makeEntry(
    'japan-fukuoka-tower',
    'Fukuoka Sail Spire',
    <>
      <polygon points="18,4 26,44 10,44" />
    </>
  ),
  'japan:27': makeEntry(
    'japan-shuri-castle',
    'Okinawa Shuri Gate',
    <>
      <path d="M4 13 Q18 9 32 13 L30 19 H6 Z" />
      <rect x="8" y="19" width="4" height="24" />
      <rect x="24" y="19" width="4" height="24" />
      <rect x="13" y="22" width="10" height="6" />
    </>
  ),
  'japan:29': makeEntry(
    'japan-osaka-castle',
    'Osaka Castle Keep',
    <>
      <polygon points="18,6 24,14 12,14" />
      <polygon points="18,14 27,22 9,22" />
      <polygon points="18,22 30,30 6,30" />
      <polygon points="5,44 8,31 28,31 31,44" />
    </>
  ),
  'japan:31': makeEntry(
    'japan-mount-fuji',
    'Mount Fuji',
    <>
      <path d="M2 41 C9 34, 13 21, 15 15 H21 C23 21, 27 34, 34 41 Z M13 21 L16 24 L18 20 L20 24 L23 21 L21 15 H15 Z" />
    </>
  ),
  'japan:32': makeEntry(
    'japan-bamboo-grove',
    'Arashiyama Bamboo Grove',
    <>
      <rect x="7" y="6" width="3.5" height="38" rx="1" />
      <rect x="16" y="4" width="4" height="40" rx="1" />
      <rect x="26" y="8" width="3.5" height="36" rx="1" />
    </>
  ),
  'japan:34': makeEntry(
    'japan-kinkakuji',
    'Kyoto Kinkaku-ji',
    <>
      <polygon points="18,6 25,13 11,13" />
      <rect x="12" y="13" width="12" height="7" />
      <polygon points="18,19 28,26 8,26" />
      <rect x="9" y="26" width="18" height="8" />
      <rect x="5" y="34" width="26" height="8" />
    </>
  ),
  'japan:37': makeEntry(
    'japan-shibuya-skyline',
    'Shibuya Crossing',
    <>
      <rect x="4" y="14" width="9" height="30" rx="1" />
      <rect x="15" y="8" width="10" height="36" rx="1" />
      <rect x="27" y="18" width="6" height="26" rx="1" />
      <path d="M2 42 L34 42" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  'japan:39': makeEntry(
    'japan-tokyo-tower',
    'Tokyo Tower',
    <>
      <path d="M18 3 L21 20 L29 44 H7 L15 20 Z" />
      <rect x="12" y="24" width="12" height="3.5" fill="#ffffff" opacity="0.55" />
      <path d="M14 44 L18 34 L22 44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),

  // === UAE (uae) ===
  'uae:1': makeEntry(
    'uae-uaq-fort',
    'Umm Al Quwain Fort',
    <>
      <rect x="5" y="12" width="10" height="32" rx="1" />
      <rect x="21" y="16" width="10" height="28" rx="1" />
      <rect x="15" y="24" width="6" height="20" />
    </>
  ),
  'uae:3': makeEntry(
    'uae-ajman-fort',
    'Ajman Fort Bastion',
    <>
      <path d="M6 12 H11 V16 H15 V12 H21 V16 H25 V12 H30 V44 H6 Z" />
    </>
  ),
  'uae:6': makeEntry(
    'uae-bidyah-mosque',
    'Al Bidyah Mosque',
    <>
      <circle cx="12" cy="17" r="4" />
      <circle cx="24" cy="17" r="4" />
      <rect x="5" y="21" width="26" height="23" rx="1.5" />
    </>
  ),
  'uae:8': makeEntry(
    'uae-dibba-coast',
    'Dibba Hajar Coast',
    <>
      <polygon points="3,34 14,13 24,25 32,16 34,34" />
      <path d="M2 37 Q10 34 18 37 T34 37 V43 H2 Z" />
    </>
  ),
  'uae:9': makeEntry(
    'uae-khorfakkan-theatre',
    'Khor Fakkan Amphitheatre',
    <>
      <path d="M4 34 C4 14, 32 14, 32 34 Z" />
      <rect x="4" y="34" width="28" height="10" />
    </>
  ),
  'uae:11': makeEntry(
    'uae-jebel-jais',
    'Jebel Jais Peaks',
    <>
      <polygon points="2,42 13,12 22,28 28,15 34,42" />
    </>
  ),
  'uae:13': makeEntry(
    'uae-barjeel-windtower',
    'Al Jazirah Windtower',
    <>
      <rect x="11" y="8" width="14" height="16" rx="1" />
      <rect x="17" y="10" width="2" height="12" fill="#ffffff" opacity="0.55" />
      <rect x="5" y="24" width="26" height="20" />
    </>
  ),
  'uae:14': makeEntry(
    'uae-hatta-dam',
    'Hatta Mountain Dam',
    <>
      <polygon points="3,26 11,11 20,24 27,13 34,26" />
      <rect x="4" y="26" width="28" height="18" rx="1" />
    </>
  ),
  'uae:16': makeEntry(
    'uae-al-jahili-fort',
    'Al Jahili Fort',
    <>
      <rect x="13" y="10" width="10" height="34" rx="2" />
      <rect x="5" y="20" width="8" height="24" />
      <rect x="23" y="20" width="8" height="24" />
    </>
  ),
  'uae:18': makeEntry(
    'uae-jebel-hafeet',
    'Jebel Hafeet Ridge',
    <>
      <path d="M2 42 L9 24 L17 16 L26 20 L34 42 Z" />
    </>
  ),
  'uae:19': makeEntry(
    'uae-liwa-dunes',
    'Liwa Moreeb Dunes',
    <>
      <path d="M2 39 C11 19, 17 20, 23 31 C27 24, 31 25, 34 39 V44 H2 Z" />
      <circle cx="26" cy="12" r="4.5" />
    </>
  ),
  'uae:21': makeEntry(
    'uae-sharjah-islamic',
    'Sharjah Islamic Museum',
    <>
      <path d="M18 7 C24 11, 26 15, 26 20 H10 C10 15, 12 11, 18 7 Z" />
      <rect x="4" y="20" width="28" height="24" rx="1" />
    </>
  ),
  'uae:23': makeEntry(
    'uae-almajaz-lagoon',
    'Al Majaz Fountain',
    <>
      <path d="M18 6 C21 15, 23 23, 25 32 H11 C13 23, 15 15, 18 6 Z" />
      <path d="M2 36 Q10 32 18 36 T34 36 V43 H2 Z" />
    </>
  ),
  'uae:24': makeEntry(
    'uae-alqasba-wheel',
    'Al Qasba Wheel',
    <>
      <circle cx="18" cy="21" r="11" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M18 21 L12 43 H15 L18 28 L21 43 H24 Z" />
    </>
  ),
  'uae:26': makeEntry(
    'uae-yas-marina',
    'Yas Marina Canopy',
    <>
      <path d="M3 20 Q18 8 33 20 L31 32 Q18 25 5 32 Z" />
      <rect x="8" y="32" width="20" height="11" rx="1" />
    </>
  ),
  'uae:27': makeEntry(
    'uae-louvre-abudhabi',
    'Louvre Abu Dhabi',
    <>
      <path d="M3 29 C3 14, 33 14, 33 29 Z" />
      <rect x="5" y="29" width="26" height="14" rx="1" />
    </>
  ),
  'uae:29': makeEntry(
    'uae-emirates-palace',
    'Emirates Palace',
    <>
      <path d="M18 8 C23 12, 24 16, 24 20 H12 C12 16, 13 12, 18 8 Z" />
      <rect x="3" y="20" width="30" height="24" rx="1.5" />
    </>
  ),
  'uae:31': makeEntry(
    'uae-dubai-frame',
    'Dubai Frame',
    <>
      <path d="M7 6 H29 V44 H7 Z M12 11 V38 H24 V11 Z" />
    </>
  ),
  'uae:32': makeEntry(
    'uae-burj-al-arab',
    'Burj Al Arab Sail',
    <>
      <rect x="10" y="5" width="3" height="39" />
      <path d="M13 8 C27 16, 28 32, 13 40 Z" />
    </>
  ),
  'uae:34': makeEntry(
    'uae-sheikh-zayed',
    'Sheikh Zayed Mosque',
    <>
      <rect x="4" y="8" width="3" height="36" />
      <rect x="29" y="8" width="3" height="36" />
      <path d="M18 8 C23 12, 24 16, 24 20 H12 C12 16, 13 12, 18 8 Z" />
      <rect x="8" y="20" width="20" height="24" />
    </>
  ),
  'uae:37': makeEntry(
    'uae-atlantis-palm',
    'Atlantis Palm Arch',
    <>
      <rect x="4" y="13" width="9" height="31" rx="1" />
      <rect x="23" y="13" width="9" height="31" rx="1" />
      <path d="M13 17 H23 V44 H21 V32 C21 26, 15 26, 15 32 V44 H13 Z" />
      <polygon points="18,6 22,13 14,13" />
    </>
  ),
  'uae:39': makeEntry(
    'uae-burj-khalifa',
    'Burj Khalifa',
    <>
      <path d="M17.2 2 L18.8 2 L20 14 L22 22 L24 31 L27 44 H9 L12 31 L14 22 L16 14 Z" />
    </>
  ),

  // === FRANCE (france) ===
  'france:1': makeEntry(
    'france-lille-belfry',
    'Lille Belfry Spire',
    <>
      <polygon points="18,4 22,14 14,14" />
      <rect x="13" y="14" width="10" height="30" />
      <rect x="6" y="27" width="24" height="17" />
    </>
  ),
  'france:3': makeEntry(
    'france-rouen-clock',
    'Rouen Gros-Horloge',
    <>
      <rect x="6" y="13" width="24" height="31" rx="1.5" />
      <circle cx="18" cy="22" r="5" fill="#ffffff" opacity="0.6" />
      <path d="M14 44 V35 C14 31, 22 31, 22 35 V44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'france:6': makeEntry(
    'france-reims-cathedral',
    'Reims Cathedral',
    <>
      <rect x="6" y="8" width="7" height="36" />
      <rect x="23" y="8" width="7" height="36" />
      <polygon points="18,13 24,25 12,25" />
      <rect x="12" y="25" width="12" height="19" />
      <circle cx="18" cy="31" r="3" fill="#ffffff" opacity="0.55" />
    </>
  ),
  'france:8': makeEntry(
    'france-petite-france',
    'Strasbourg Petite France',
    <>
      <polygon points="10,7 18,18 2,18" />
      <rect x="3" y="18" width="14" height="16" />
      <polygon points="26,9 34,20 18,20" />
      <rect x="19" y="20" width="14" height="14" />
      <path d="M2 35 H34 V43 H24 C24 38, 12 38, 12 43 H2 Z" />
    </>
  ),
  'france:9': makeEntry(
    'france-colmar-canal',
    'Colmar Petite Venise',
    <>
      <polygon points="11,11 19,21 3,21" />
      <rect x="4" y="21" width="14" height="17" />
      <polygon points="25,14 33,23 17,23" />
      <rect x="18" y="23" width="14" height="15" />
      <path d="M2 39 Q10 36 18 39 T34 39 V44 H2 Z" />
    </>
  ),
  'france:11': makeEntry(
    'france-dijon-dukes',
    'Dijon Palace Tower',
    <>
      <rect x="13" y="7" width="10" height="37" rx="1" />
      <rect x="4" y="21" width="28" height="23" />
    </>
  ),
  'france:13': makeEntry(
    'france-loire-chateau',
    'Loire Châteaux',
    <>
      <polygon points="8,8 12,18 4,18" />
      <rect x="4" y="18" width="8" height="26" />
      <polygon points="28,8 32,18 24,18" />
      <rect x="24" y="18" width="8" height="26" />
      <rect x="12" y="23" width="12" height="21" />
    </>
  ),
  'france:14': makeEntry(
    'france-nantes-ducs',
    'Château des Ducs',
    <>
      <path d="M5 14 H10 V17 H15 V14 H21 V17 H26 V14 H31 V44 H5 Z" />
    </>
  ),
  'france:16': makeEntry(
    'france-toulouse-capitole',
    'Toulouse Capitole',
    <>
      <polygon points="18,12 27,20 9,20" />
      <rect x="4" y="20" width="28" height="24" />
    </>
  ),
  'france:18': makeEntry(
    'france-carcassonne-citadel',
    'Carcassonne Citadel',
    <>
      <polygon points="9,8 13,18 5,18" />
      <rect x="5" y="18" width="8" height="26" />
      <polygon points="27,10 31,19 23,19" />
      <rect x="23" y="19" width="8" height="25" />
      <rect x="13" y="24" width="10" height="20" />
    </>
  ),
  'france:19': makeEntry(
    'france-place-comedie',
    'Montpellier Place de la Comédie',
    <>
      <path d="M18 6 C22 9, 24 12, 24 15 H12 C12 12, 14 9, 18 6 Z" />
      <path d="M5 15 H31 V30 H5 Z M9 20 H13 V27 H9 Z M16 20 H20 V27 H16 Z M23 20 H27 V27 H23 Z" />
      <ellipse cx="18" cy="39" rx="11" ry="4" />
      <rect x="16.5" y="31" width="3" height="7" />
    </>
  ),
  'france:21': makeEntry(
    'france-bordeaux-bourse',
    'Place de la Bourse',
    <>
      <rect x="4" y="15" width="28" height="19" rx="1" />
      <rect x="4" y="36" width="28" height="7" opacity="0.45" />
    </>
  ),
  'france:23': makeEntry(
    'france-pont-avignon',
    "Pont d'Avignon",
    <>
      <path d="M3 23 H26 V42 H21 V32 C21 28, 15 28, 15 32 V42 H10 V32 C10 28, 5 28, 5 32 V42 H3 Z" />
      <polygon points="18,14 23,23 13,23" />
    </>
  ),
  'france:24': makeEntry(
    'france-annecy-ile',
    "Annecy Palais de l'Île",
    <>
      <polygon points="18,6 24,18 12,18" />
      <polygon points="18,18 30,30 18,41 6,30" />
    </>
  ),
  'france:26': makeEntry(
    'france-marseille-garde',
    'Notre-Dame de la Garde',
    <>
      <rect x="15" y="4" width="6" height="16" />
      <rect x="5" y="20" width="26" height="24" />
    </>
  ),
  'france:27': makeEntry(
    'france-mont-blanc',
    'Chamonix Mont Blanc',
    <>
      <polygon points="2,42 15,10 23,26 29,14 34,42" />
    </>
  ),
  'france:29': makeEntry(
    'france-mont-saint-michel',
    'Mont Saint-Michel',
    <>
      <polygon points="18,4 21,15 15,15" />
      <rect x="13" y="15" width="10" height="12" />
      <polygon points="4,43 10,27 26,27 32,43" />
    </>
  ),
  'france:31': makeEntry(
    'france-lyon-fourviere',
    'Fourvière Basilica',
    <>
      <rect x="6" y="10" width="4" height="34" />
      <rect x="26" y="10" width="4" height="34" />
      <rect x="10" y="18" width="16" height="26" />
    </>
  ),
  'france:32': makeEntry(
    'france-nice-promenade',
    'Nice Baie des Anges',
    <>
      <circle cx="25" cy="13" r="5" />
      <path d="M2 31 Q10 27 18 31 T34 31 V43 H2 Z" />
      <path d="M10 31 L10 19 L14 19 L14 31 Z" />
    </>
  ),
  'france:34': makeEntry(
    'france-cannes-croisette',
    'Cannes La Croisette',
    <>
      <path d="M16 44 L17 20 L19 20 L20 44 Z" />
      <path d="M7 18 Q13 12 18 19 Q11 21 7 18 Z M18 19 Q23 12 29 17 Q23 20 18 19 Z" />
      <polygon points="4,37 32,37 29,44 7,44" />
    </>
  ),
  'france:37': makeEntry(
    'france-versailles-palace',
    'Palace of Versailles',
    <>
      <polygon points="18,6 24,13 12,13" />
      <rect x="11" y="13" width="14" height="20" />
      <rect x="3" y="18" width="8" height="15" />
      <rect x="25" y="18" width="8" height="15" />
      <path d="M2 37 Q18 33 34 37 V43 H2 Z" />
    </>
  ),
  'france:39': makeEntry(
    'france-paris-eiffel',
    'Eiffel Tower',
    <>
      <path d="M18 3 L21.5 21 L29 44 H7 L14.5 21 Z" />
      <rect x="12" y="24" width="12" height="3.5" fill="#ffffff" opacity="0.55" />
      <path d="M13.5 44 L18 33 L22.5 44 Z" fill="#ffffff" opacity="0.55" />
    </>
  ),
};

export function resolveCountryLandmarkKey(
  boardEdition: BoardEdition | undefined,
  property: Pick<Property, 'boardPosition' | 'type'>
): string | null {
  if (property.type !== PropertyType.STREET) return null;
  if (!boardEdition) return null;
  if (!COUNTRY_EDITION_IDS.includes(boardEdition as CountryEditionId)) return null;
  const key = `${boardEdition}:${property.boardPosition}`;
  return COUNTRY_LANDMARK_ART_MAP[key] ? key : null;
}

/**
 * Silhouette fallback for Classic and older boards without a saved edition.
 */
const PlaceCornerGraphicLegacy: React.FC<{ property: Property; edge?: string }> = React.memo(
  ({ property, edge }) => {
  const key = `${property.name} ${property.landmark ?? ''}`.toLowerCase();
  const artClass = `tile-corner-place-art${edge ? ` landmark-edge-${edge}` : ''}`;

  if (key.includes('taj') || key.includes('agra') || key.includes('lucknow')) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <path d="M18 4 C22 10, 26 14, 26 20 L10 20 C10 14, 14 10, 18 4 Z" />
        <rect x="6" y="20" width="24" height="24" rx="2" />
        <rect x="2" y="15" width="2.5" height="29" rx="1" />
        <rect x="31.5" y="15" width="2.5" height="29" rx="1" />
        <path d="M14 44 L14 31 C14 27, 22 27, 22 31 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('gate') ||
    key.includes('delhi') ||
    key.includes('mumbai') ||
    key.includes('connaught') ||
    key.includes('marine')
  ) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <rect x="5" y="10" width="26" height="34" rx="2" />
        <rect x="9" y="5" width="18" height="6" rx="1.5" />
        <path d="M13 44 L13 27 C13 21, 23 21, 23 27 L23 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('jaipur') ||
    key.includes('hawa') ||
    key.includes('udaipur') ||
    key.includes('amritsar') ||
    key.includes('golden') ||
    key.includes('palace')
  ) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="18,4 30,15 6,15" />
        <rect x="5" y="15" width="26" height="29" rx="2" />
        <circle cx="12" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <circle cx="18" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <circle cx="24" cy="23" r="2" fill="#ffffff" opacity="0.55" />
        <path d="M14 44 L14 33 C14 29, 22 29, 22 33 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (
    key.includes('srinagar') ||
    key.includes('dal') ||
    key.includes('harbor') ||
    key.includes('sunset') ||
    key.includes('beach') ||
    key.includes('goa') ||
    key.includes('kerala')
  ) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <circle cx="24" cy="14" r="6" />
        <path d="M3 32 Q10 28 18 32 T33 32 L33 44 L3 44 Z" />
        <path d="M7 28 L27 28 L23 23 L11 23 Z" opacity="0.85" />
      </svg>
    );
  }

  if (key.includes('shimla') || key.includes('rishikesh') || key.includes('manali') || key.includes('bridge')) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="12,12 24,42 2,42" />
        <polygon points="24,18 35,42 13,42" opacity="0.85" />
      </svg>
    );
  }

  if (
    key.includes('eiffel') ||
    key.includes('paris') ||
    key.includes('tokyo') ||
    key.includes('burj') ||
    key.includes('dubai') ||
    key.includes('champs')
  ) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <path d="M18 3 L22 20 L29 44 L7 44 L14 20 Z" />
        <rect x="12" y="25" width="12" height="3.5" rx="1" fill="#ffffff" opacity="0.55" />
        <path d="M14 44 L18 33 L22 44 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }

  if (key.includes('london') || key.includes('ben') || key.includes('piccadilly') || key.includes('oxford')) {
    return (
      <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
        <polygon points="18,3 24,14 12,14" />
        <rect x="11" y="14" width="14" height="30" rx="1.5" />
        <circle cx="18" cy="22" r="4" fill="#ffffff" opacity="0.6" />
      </svg>
    );
  }

  return (
    <svg className={artClass} data-landmark-edge={edge} viewBox="0 0 36 48" fill="currentColor" aria-hidden="true">
      <rect x="12" y="8" width="13" height="36" rx="1.5" />
      <rect x="16" y="3" width="5" height="6" rx="1" />
      <rect x="4" y="22" width="6" height="22" rx="1" />
      <rect x="27" y="18" width="6" height="26" rx="1" />
    </svg>
  );
});

export const PlaceCornerGraphic: React.FC<{
  property: Property;
  boardEdition?: BoardEdition;
  edge?: 'bottom' | 'left' | 'top' | 'right' | 'corner';
}> = React.memo(({ property, boardEdition, edge }) => {
  if (property.type !== PropertyType.STREET) return null;
  const resolvedKey = resolveCountryLandmarkKey(boardEdition, property);
  if (resolvedKey) {
    const svgElement = COUNTRY_LANDMARK_ART_MAP[resolvedKey].svg;
    if (edge && React.isValidElement(svgElement)) {
      return React.cloneElement(svgElement as React.ReactElement<{ edge?: string }>, { edge });
    }
    return <>{svgElement}</>;
  }
  const cityPath = boardEdition && CITY_LANDMARK_PATHS[boardEdition]?.[property.boardPosition];
  if (cityPath) {
    return (
      <SvgArt id={`${boardEdition}-${property.boardPosition}`} edge={edge}>
        <path d={cityPath} />
      </SvgArt>
    );
  }
  return <PlaceCornerGraphicLegacy property={property} edge={edge} />;
});
