/** Dark or light ink, whichever reads better on the colour. */
export function inkOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast against #26231f and #fbfaf6, whose luminances are 0.017 and 0.955.
  return (l + 0.05) / 0.067 >= 1.005 / (l + 0.05) ? '#26231f' : '#fbfaf6';
}

export function shade(hex: string, k: number): string {
  const f = (i: number) => Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k)).toString(16).padStart(2, '0');
  return `#${f(1)}${f(3)}${f(5)}`;
}
