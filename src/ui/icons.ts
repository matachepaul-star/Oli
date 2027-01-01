/** Inline SVG icons: chunky, gunmetal outlined. All use a 24x24 box. */
const P = '#23263A';
const svg = (body: string, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
const solid = (d: string, fill = 'currentColor', w = 1.8) =>
  `<path d="${d}" fill="${fill}" stroke="${P}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
const line = (d: string, w = 3) =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;

const HEART = 'M12 21C5 16.5 2.5 12.8 2.5 8.900C2.5 5.9 4.800 3.6 7.600 3.6c1.900 0 3.500 1 4.400 2.6c.9-1.600 2.5-2.600 4.400-2.600c2.800 0 5.100 2.300 5.100 5.300c0 3.900-2.5 7.600-9.500 12.100z';
const STAR = 'M12 1.8l3 6.300 6.800.9-5 4.800 1.300 6.800L12 17.3l-6.100 3.300 1.300-6.800-5-4.800 6.800-.9z';

export const icons = {
  heart: svg(solid(HEART, '#FF4B3E') + '<path d="M6 8.500c.2-1.300 1.100-2.200 2.3-2.300" fill="none" stroke="#F4E6CF" stroke-width="1.700" stroke-linecap="round"/>'),
  heartEmpty: svg(`<path d="${HEART}" fill="rgba(35,38,58,.78)" stroke="#BFAFC0" stroke-width="1.6" stroke-linejoin="round"/>`),
  star: svg(solid(STAR, '#FFC52E', 1.5)),
  starEmpty: svg(solid(STAR, '#8E86A0', 1.5)),
  bolt: svg(solid('M14 1.5L4.500 13.500h6L9 22.500l10.500-13h-6.300z', '#22E3DC')),
  crown: svg(solid('M3 18.500L2 6.500l5.500 4.500L12 3.5l4.500 7.500L22 6.500l-1 12z', '#FFC52E')),
  hero: svg(
    solid('M7.600 9L6 3.800l4.400 3.300z', '#FFF7FC', 1.4) + solid('M16.400 9L18 3.800l-4.400 3.300z', '#FFF7FC', 1.4) +
    solid('M5 13.200c0-3.400 3-5.900 7-5.900s7 2.500 7 5.900v1.800c0 3.600-3 6.200-7 6.200s-7-2.600-7-6.200z', '#FFF7FC') +
    solid('M12 .800L10 7.600h4z', '#FFE27A', 1.4) +
    solid('M12.300 7.300C9.600 6.400 6.900 7.600 6.200 10.300c1.800-1 3.700-1.300 5.400-.6z', '#FF86C2', 1.2) + solid('M12 7.300c2.400-1.100 5-.2 5.900 2.200-1.700-.7-3.400-.8-5.100-.1z', '#B49BFF', 1.2) +
    solid('M9 17.800c0-1.200 1.300-2.100 3-2.100s3 .9 3 2.100-1.300 2.300-3 2.300-3-1.100-3-2.300z', '#FFD3E8', 1.2) +
    '<circle cx="9.100" cy="12.900" r="1.250" fill="#2A1A3E"/><circle cx="14.900" cy="12.900" r="1.250" fill="#2A1A3E"/>'),
  flag: svg(line('M6 22V3', 2.6) + solid('M7 3.500h13l-3.500 4.500L20 12.500H7z', '#FFC52E')),
  lock: svg(line('M7.500 11V8a4.500 4.500 0 0 1 9 0v3', 2.8) + solid('M4.500 11h15v10h-15z', '#FFC52E')),
  play: svg(solid('M7 4l13 8-13 8z')),
  pause: svg(solid('M5.500 4h4.5v16H5.5z') + solid('M14 4h4.500v16H14z')),
  full: svg(line('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 3)),
  unfull: svg(line('M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5', 3)),
  sound: svg(solid('M3 9h4l6-5v16l-6-5H3z') + line('M16.500 8.500c1.800 2 1.8 5 0 7M19.500 6c3 3.300 3 8.700 0 12', 2)),
  muted: svg(solid('M3 9h4l6-5v16l-6-5H3z') + line('M16 9l6 6M22 9l-6 6', 2.6)),
  keys: svg(solid('M8.5 3h7v7h-7z', '#F4E6CF') + solid('M2 13h6v7H2zM9 13h6v7H9zM16 13h6v7h-6z', '#F4E6CF')),
  camera: svg(solid('M3 7h4l2-3h6l2 3h4v13H3z', '#F4E6CF') + '<circle cx="12" cy="13" r="4" fill="#22E3DC" stroke="#23263A" stroke-width="1.8"/>'),
  restart: svg(line('M5 12a7 7 0 1 0 2.300-5.200', 3) + solid('M3.500 2.500l.5 8 7.500-1.500z', 'currentColor', 1)),
  home: svg(solid('M2.500 11.500L12 3l9.500 8.500H19V21h-5v-6h-4v6H5v-9.500z')),
  jump: svg(line('M12 17V4M6 10l6-6 6 6', 3.2) + line('M5 21h14', 3.2)),
  duck: svg(line('M12 7v13M6 14l6 6 6-6', 3.2) + line('M5 3h14', 3.2)),
  lanes: svg(line('M3 12h18M8 7l-5 5 5 5M16 7l5 5-5 5', 3)),
  strike: svg(solid('M4 9c0-1.500 1-2.500 2.200-2.500.5-1.5 2.800-1.700 3.600-.3 1-1.200 3-1 3.600.4 1.100-.9 3.100-.4 3.100 1.400v2l1.500-1c1.800-.6 3 1.300 1.800 2.800L16 17v4H7v-3.500C5 16 4 14 4 12z', '#F4E6CF') + line('M9.800 7v4M13.400 7v4', 1.4)),
  shield: svg(solid('M12 2l8.500 3v6.500c0 5-3.500 8.500-8.500 10.500-5-2-8.500-5.500-8.500-10.500V5z', '#7DF3FF') + solid('M12 6l4.500 1.700v3.800c0 2.800-1.800 5-4.5 6.300z', '#F4E6CF', 0)),
  /** energy ball firing a beam */
  ultra: svg(
    solid('M9.500 10.500L22 5.500v13L9.500 13.500z', '#7DF3FF', 1.8) + '<path d="M12 12h9" fill="none" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>' +
    `<circle cx="7.500" cy="12" r="5.600" fill="#FFC52E" stroke="${P}" stroke-width="1.800"/><circle cx="7.500" cy="12" r="2.500" fill="#fff"/>`),
  back: svg(line('M20 12H5M11 5l-7 7 7 7', 3.6)),
  body: svg('<circle cx="12" cy="4.5" r="3.200" fill="currentColor"/>' + line('M12 9v6M4 6.500l8 4 8-4M8 22l4-7 4 7', 3)),
  warning: svg(solid('M12 2.500L23 21H1z', '#FFC52E') + line('M12 9.500v5M12 18v.1', 2.6).replace('currentColor', P).replace('currentColor', P)),
};
export type IconName = keyof typeof icons;
