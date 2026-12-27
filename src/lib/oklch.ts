// Lightness, chroma and hue, as in the stylesheets.
export type Oklch = [number, number, number];

const axes = ([l, c, h]: Oklch) => {
  const angle = (h * Math.PI) / 180;
  return [l, c * Math.cos(angle), c * Math.sin(angle)];
};

function luminance([l, a, b]: number[]) {
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clip = (value: number) => Math.min(1, Math.max(0, value));
  return (
    0.2126 * clip(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S) +
    0.7152 * clip(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S) +
    0.0722 * clip(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  );
}

// The WCAG contrast of two colours. With a `share` below one, the first is
// mixed with the second, as `color-mix(in oklab)` does.
export function contrast(one: Oklch, two: Oklch, share = 1) {
  const under = axes(two);
  const mixed = axes(one).map((value, i) => value * share + under[i] * (1 - share));
  const [a, b] = [luminance(mixed), luminance(under)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
