export function gardenLayout(width: number, height: number, score = false) {
  if (score || (width > 760 && height > 540)) {
    return { compact: false, right: Math.min(316, width * 0.4), bottom: 0 };
  }
  if (width <= height) {
    return { compact: true, right: 0, bottom: Math.min(368, Math.round(height * 0.58)) };
  }
  return { compact: true, right: Math.min(390, Math.round(width * 0.58)), bottom: 0 };
}
