import { useId } from 'react';
import type { Locale } from '../i18n';

const doubleArch = 'M0 6H4V7H5V6H8V7H9V8H10V7H11V6H14V7H15V8H16V18H13V9H10V18H7V9H4V18H1V8H0Z';
const round = 'M2 6H9V7H10V8H11V16H10V17H9V18H2V17H1V16H0V8H1V7H2Z M4 8V9H3V15H4V16H7V15H8V9H7V8Z';
const shoulder = 'M0 6H4V8H5V7H6V6H9V10H7V9H6V10H5V11H4V16H6V18H0V16H1V8H0Z';

function EnglishLettering() {
  return (
    <g fillRule="evenodd">
      <path d="M4 0H12V1H13V2H14V6H11V4H10V3H5V4H4V14H5V15H10V11H7V8H15V11H14V18H12V17H11V18H4V17H2V16H1V14H0V4H1V2H2V1H4Z" />
      <path d="M16 1H21V16H22V18H16V16H17V3H16Z M24 6H28V16H29V18H24V16H25V8H24Z M25 1H28V4H25Z" />
      <path transform="translate(31 -1)" d={doubleArch} />
      <path transform="translate(49 -2)" d={doubleArch} />
      <path transform="translate(67 -2)" d="M2 6H9V7H10V8H11V13H3V15H4V16H8V15H11V16H10V17H9V18H2V17H1V16H0V8H1V7H2Z M4 8V9H3V11H8V9H7V8Z" />
      <path transform="translate(80 -2)" d={shoulder} />
      <path transform="translate(91 -2)" d="M0 0H4V7H5V6H9V7H10V8H11V16H10V17H9V18H5V17H4V18H1V2H0Z M5 8V9H4V15H5V16H7V15H8V9H7V8Z" />
      <path transform="translate(104 -1)" d={shoulder} />
      <path transform="translate(115 -1)" d={round} />
      <path transform="translate(128 0)" d={round} />
      <path transform="translate(141 0)" d="M0 0H4V10H5V9H6V8H7V6H12V8H10V9H9V10H8V11H7V12H8V13H9V14H10V15H11V16H12V18H8V17H7V15H6V14H5V13H4V18H0V16H1V2H0Z" />
    </g>
  );
}

function ChineseLettering() {
  return (
    <g fillRule="evenodd">
      <path d="M4 0H7V2H6V3H5V4H4V5H3V6H1V7H0V4H1V3H2V2H3V1H4Z
        M5 7H7V9H6V11H5V25H2V14H0V11H2V10H3V9H4V8H5Z
        M8 2H10V6H11V0H13V6H14V2H16V8H8Z M7 10H16V12H7Z
        M8 14H15V20H17V22H15V23H13V24H12V16H10V21H9V23H8V24H6V22H7V20H8Z
        M19 0H22V3H21V5H26V8H25V12H24V16H23V19H24V21H25V22H26V25H24V24H23V23H22V22H21V21H20V23H19V24H17V25H15V23H17V22H18V21H19V19H20V17H19V14H18V11H16V9H17V6H18V3H19Z
        M20 8V12H21V15H22V11H23V8Z" />
      <path transform="translate(30 -2)" d="M11 0H15V10H26V13H18V21H22V18H25V23H24V24H23V25H16V24H15V23H14V13H11V16H10V19H9V21H8V22H7V23H5V24H3V25H0V22H2V21H4V20H5V19H6V17H7V13H0V10H11Z
        M2 2H5V3H6V4H7V6H8V8H5V7H4V6H3V4H2Z M21 2H24V4H23V6H22V7H21V8H18V6H19V5H20V3H21Z" />
      <path transform="translate(60 -2)" d="M1 1H4V2H5V3H6V6H4V5H3V4H1Z M0 8H3V9H4V10H5V13H3V12H2V11H0Z
        M4 15H7V18H6V20H5V22H4V24H3V25H0V22H1V21H2V19H3V17H4Z
        M20 0H25V2H21V3H15V4H7V2H13V1H20Z
        M8 5H10V6H11V8H8Z M14 5H17V8H14Z M22 4H25V6H24V7H23V8H20V7H21V6H22Z
        M12 9H16V10H15V11H14V12H17V11H18V10H19V9H22V11H21V12H19V13H17V14H21V13H23V14H24V15H25V17H22V16H10V15H11V14H13V13H9V12H10V11H11V10H12Z
        M15 17H18V18H26V20H20V21H21V22H23V23H26V25H21V24H19V23H18V22H17V21H16V22H15V23H13V24H11V25H7V23H10V22H12V21H13V20H7V18H15Z" />
      <path transform="translate(90 0)" d="M7 0H11V2H10V3H9V4H8V5H6V6H4V7H1V5H2V4H4V3H5V2H6V1H7Z
        M16 0H19V1H21V2H22V3H23V4H25V7H23V6H21V5H20V4H18V3H17V2H16Z
        M11 5H15V7H16V8H17V9H19V10H21V11H23V12H26V15H23V14H21V13H18V12H16V11H15V10H14V9H12V10H11V11H10V12H8V13H6V14H3V15H0V12H3V11H5V10H7V9H9V8H10V7H11Z
        M5 15H21V25H18V24H8V25H5Z M8 18V21H18V18Z" />
    </g>
  );
}

function GardenBird() {
  return (
    <g>
      <path fill="#4f3222" d="M12 0H19V1H21V3H22V6H25V8H22V12H21V14H19V16H16V18H17V19H14V16H11V18H12V19H9V16H7V15H5V14H0V11H3V10H0V7H4V8H7V7H9V5H10V2H12Z" />
      <path fill="#215375" d="M1 8H4V9H8V8H10V5H11V3H13V1H19V2H20V4H21V8H16V11H12V14H6V13H2V12H5V10H3V9H1Z" />
      <path fill="#368ba8" d="M12 3H14V2H18V3H19V4H15V5H13V6H11V4H12Z M6 11H8V9H10V8H14V11H12V12H9V13H6Z" />
      <path fill="#8cc6dc" d="M13 3H16V4H13Z M9 9H12V10H9Z M7 11H9V12H7Z" />
      <path fill="#efe4cf" d="M16 5H21V11H20V13H18V14H16V15H9V14H12V13H14V11H15V7H16Z" />
      <path fill="#ff7b3b" d="M16 8H21V11H20V12H16Z" />
      <path fill="#ffb84d" d="M16 10H20V12H19V13H15V11H16Z M21 6H23V7H24V8H21Z" />
      <path fill="#1f2747" d="M17 4H20V7H17Z" />
      <path fill="#eef5fa" d="M18 4H19V5H18Z M13 13H16V14H13Z" />
    </g>
  );
}

function FloweringTwig() {
  return (
    <g>
      <path fill="#4f3222" d="M0 0H4V4H7V7H12V9H19V10H32V12H18V11H11V10H7V9H5V7H3V5H1Z" />
      <path fill="#a86a3d" d="M2 2H3V5H5V7H4V6H2Z M7 8H11V9H7Z M19 10H28V11H19Z" />
      <path fill="#264c30" d="M0 -7H5V-6H7V-4H8V2H6V3H3V2H1V0H0Z M3 9H9V12H7V14H4V15H-2V12H0V10H3Z M14 11H20V12H23V14H25V17H19V16H16V14H14Z M23 10V8H25V6H32V9H30V10H27V11H23Z" />
      <path fill="#629c44" d="M1 -6H5V-5H6V-3H7V1H4V0H2V-2H1Z M0 12H2V11H4V10H8V11H6V13H3V14H0Z M15 12H19V13H22V15H18V14H16Z M25 9V8H27V7H31V8H29V9Z" />
      <path fill="#8ec05a" d="M1 -6H4V-5H5V-4H3V-3H2V-2H1Z M1 12H4V11H6V12H4V13H1Z M18 13H20V14H18Z" />
      <path fill="#6e442c" d="M10 0H15V2H18V3H19V7H17V10H15V11H11V10H8V8H7V3H10Z" />
      <path fill="#f4a8b8" d="M11 1H14V3H17V4H18V6H16V9H14V10H12V8H9V7H8V4H11Z" />
      <path fill="#ffd8e2" d="M11 1H14V4H11Z M8 4H11V6H8Z M15 3H17V5H15Z M13 7H15V9H13Z" />
      <path fill="#d8943a" d="M11 4H15V7H11Z" />
      <path fill="#f2c144" d="M11 4H14V6H11Z" />
    </g>
  );
}

function Pendant() {
  return (
    <g>
      <path fill="#4f3222" d="M6 0H8V6H10V8H12V9H14V12H13V22H14V24H10V25H8V28H6V25H4V24H0V22H1V12H0V9H2V8H4V6H6Z" />
      <path fill="#a86a3d" d="M6 1H7V5H6Z M5 7H9V8H5Z M3 9H11V10H13V11H1V10H3Z M2 22H12V23H2Z" />
      <path fill="#ff7b3b" d="M3 12H11V21H3Z M6 26H8V29H6Z" />
      <path fill="#ffb84d" d="M4 13H10V20H4Z M3 15H11V18H3Z M4 9H8V10H4Z" />
      <path fill="#efe4cf" d="M6 13H8V15H9V19H5V15H6Z" />
      <path fill="#eef5fa" d="M6 15H8V18H6Z" />
    </g>
  );
}

export function WoodlandWordmark({ locale }: { locale: Locale }) {
  const letters = useId();
  const face = useId();
  const english = locale === 'en';
  const width = english ? 191 : 154;
  const baseline = english ? 38 : 45;
  return (
    <svg viewBox={`0 0 ${width} ${baseline + 32}`} shapeRendering="crispEdges" aria-hidden="true">
      <defs>
        <g id={letters}>{english ? <EnglishLettering /> : <ChineseLettering />}</g>
        <linearGradient id={face} x2="0" y2="1">
          <stop offset="0.22" stopColor="#eef5fa" />
          <stop offset="0.22" stopColor="#efe4cf" />
          <stop offset="0.88" stopColor="#efe4cf" />
          <stop offset="0.88" stopColor="#dec28c" />
        </linearGradient>
      </defs>
      <g transform="translate(16 20)" strokeLinejoin="miter">
        <use href={`#${letters}`} y="3" stroke="#4f3222" strokeWidth="8" fill="#4f3222" />
        <use href={`#${letters}`} y="1" stroke="#a86a3d" strokeWidth="6" fill="#a86a3d" />
        <use href={`#${letters}`} stroke="#4f3222" strokeWidth="4" fill="#4f3222" />
        <use href={`#${letters}`} y="1" fill="#dec28c" />
        <use href={`#${letters}`} fill={`url(#${face})`} />
      </g>
      <g transform="translate(13 0)"><GardenBird /></g>
      <g transform={`translate(4 ${baseline - 1})`}><FloweringTwig /></g>
      <g transform={`translate(${width - 6} 19) scale(-1 -1)`}><FloweringTwig /></g>
      <g transform={`translate(${width - 25} ${baseline - 2})`}>
        <path fill="#4f3222" d="M0 1H13V0H19V-2H22V1H20V3H14V5H0Z" />
        <path fill="#a86a3d" d="M4 2H14V3H4Z" />
        <g className="glimmer-title-lantern" transform="translate(6 3)"><Pendant /></g>
      </g>
      <path fill="#ffb84d" d="M51 4H53V7H56V9H53V12H51V9H48V7H51Z M60 2H62V4H60Z" />
      <path fill="#efe4cf" d="M51 6H53V10H51Z M50 7H54V9H50Z" />
    </svg>
  );
}

export function BirdStamp() {
  return (
    <svg className="glimmer-letter-stamp" viewBox="0 0 44 38" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#b84a39" stroke="#b84a39" strokeWidth="2" strokeDasharray="2 2" d="M12 2H42V36H12Z" />
      <path fill="#efe4cf" d="M14 4H40V34H14Z" />
      <path fill="#8cc6dc" d="M15 5H39V30H15Z" />
      <path fill="#8ec05a" d="M15 22H20V24H26V26H32V23H39V30H15Z" />
      <path fill="#4f3222" d="M15 25H37V27H15Z M18 31H36V32H18Z" />
      <g transform="translate(14 7)"><GardenBird /></g>
      <g stroke="#6e442c" opacity=".75" fill="none">
        <circle cx="12" cy="22" r="9" />
        <circle cx="12" cy="22" r="7" />
        <path d="M0 22H5V21H10V20H15V21H20V22H25 M0 25H5V24H10V23H15V24H20V25H25" />
      </g>
    </svg>
  );
}

export function SeedPacket() {
  return (
    <svg className="glimmer-letter-seed-packet" viewBox="0 0 24 30" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#4f3222" d="M1 1H23V29H1Z" />
      <path fill="#dec28c" d="M2 2H22V28H2Z" />
      <path fill="#efe4cf" d="M3 2H21V4H3Z M4 6H20V24H4Z" />
      <path fill="#b84a39" d="M2 4H22V6H2Z M2 24H22V26H2Z" />
      <path fill="#264c30" d="M6 9H9V10H11V7H14V11H15V9H19V12H17V13H14V15H11V13H8V12H6Z" />
      <path fill="#8ec05a" d="M7 10H9V11H7Z M12 8H13V12H12Z M16 10H18V11H16Z" />
      <path fill="#6e442c" d="M8 14H16V15H17V19H16V20H14V21H12V23H11V21H9V20H8V19H7V15H8Z" />
      <path fill="#f4a8b8" d="M9 15H15V16H16V18H8V16H9Z" />
      <path fill="#eef5fa" d="M9 16H11V17H9Z M8 18H16V19H14V20H10V19H8Z" />
    </svg>
  );
}

export function TitleActionArt({ action }: { action: 'continue' | 'new' | 'slots' }) {
  return (
    <svg width="32" height="32" viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      {action === 'new' && (
        <>
          <path fill="#264c30" d="M1 3H5V4H7V6H8V4H9V3H11V2H15V6H14V8H12V9H9V13H7V10H4V9H2V7H1Z" />
          <path fill="#629c44" d="M2 4H5V5H6V6H7V9H4V8H3V7H2Z M9 5H10V4H11V3H14V6H13V7H12V8H9Z" />
          <path fill="#8ec05a" d="M2 4H4V5H5V6H3V5H2Z M10 5H11V4H13V5H12V6H10Z" />
          <path fill="#4f3222" d="M5 12H11V13H13V15H3V13H5Z" />
          <path fill="#a86a3d" d="M5 13H8V14H5Z M10 13H11V14H10Z" />
        </>
      )}
      {action === 'continue' && (
        <>
          <path fill="#4f3222" d="M7 1H9V2H10V3H11V4H12V2H14V6H15V7H16V9H14V15H2V9H0V7H1V6H2V5H3V4H4V3H5V2H7Z" />
          <path fill="#b84a39" d="M7 2H9V3H10V4H11V5H12V6H13V7H14V8H2V7H3V6H4V5H5V4H6V3H7Z" />
          <path fill="#efe4cf" d="M3 9H13V14H11V10H8V14H3Z" />
          <path fill="#215375" d="M4 10H7V13H4Z" />
          <path fill="#8cc6dc" d="M4 10H6V12H4Z" />
        </>
      )}
      {action === 'slots' && (
        <>
          <path fill="#4f3222" d="M2 3H14V4H15V14H1V4H2Z" />
          <path fill="#a86a3d" d="M2 5H14V8H2Z M2 9H14V13H2Z" />
          <path fill="#dec28c" d="M2 5H14V6H2Z M3 9H4V13H3Z M12 9H13V13H12Z" />
          <path fill="#4f3222" d="M6 7H10V11H6Z" />
          <path fill="#f2c144" d="M7 8H9V10H7Z" />
        </>
      )}
    </svg>
  );
}
