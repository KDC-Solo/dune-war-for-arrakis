// Text size setting (More sheet): scales the root font size, so all rem-sized text (panels,
// sheets, the map's area names) grows or shrinks together. Remembered on this device.

export type TextSize = 'small' | 'normal' | 'large' | 'larger';

export const TEXT_SIZES: { id: TextSize; label: string; scale: number }[] = [
  { id: 'small', label: 'Small', scale: 0.9 },
  { id: 'normal', label: 'Normal', scale: 1 },
  { id: 'large', label: 'Large', scale: 1.125 },
  { id: 'larger', label: 'Larger', scale: 1.25 },
];

const KEY = 'dwfa.textSize';

export function readTextSize(): TextSize {
  try {
    const v = localStorage.getItem(KEY);
    return TEXT_SIZES.some((t) => t.id === v) ? (v as TextSize) : 'normal';
  } catch {
    return 'normal';
  }
}

export function applyTextSize(size: TextSize): void {
  const scale = TEXT_SIZES.find((t) => t.id === size)?.scale ?? 1;
  document.documentElement.style.fontSize = scale === 1 ? '' : `${scale * 100}%`;
  document.documentElement.dataset.textSize = size;
  try {
    localStorage.setItem(KEY, size);
  } catch {
    /* private mode: the size still applies for this visit */
  }
}
