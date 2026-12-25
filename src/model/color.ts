export const channels = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((n) => {
    const c = n / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Dark or light ink, whichever reads better on the colour. */
export function inkOn(hex: string): string {
  const l = luminance(hex);
  // Contrast against #26231f and #fbfaf6, whose luminances are 0.017 and 0.955.
  return (l + 0.05) / 0.067 >= 1.005 / (l + 0.05) ? '#26231f' : '#fbfaf6';
}

/** Dark enough to be written on with light ink. */
export const isDark = (hex: string): boolean => inkOn(hex) !== '#26231f';

const toHex = (rgb: readonly number[]) => `#${rgb.map((n) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0')).join('')}`;

/** `k` of the second colour in the first. */
export function mix(a: string, b: string, k: number): string {
  const to = channels(b);
  return toHex(channels(a).map((n, i) => n + (to[i] - n) * k));
}

export function shade(hex: string, k: number): string {
  return toHex(channels(hex).map((n) => n * k));
}
