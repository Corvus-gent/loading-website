// Percentages use card width for x/width and card height for y/height.
// Pixel values refer to one native 240 × 300 tile.
export const LAYOUT = {
  raster: { width: 240, height: 300, worldWidth: 480, exportScale: 5 },
  perforation: { firstXpx: 6, pitchPx: 12, radiusPx: 3, top: 0, bottom: 100 },
  topBand: { top: 0, bottom: 24 },
  night: { x: 0, width: 100, top: 24, bottom: 80, horizon: 60 },
  roof: { topMin: 54, topMax: 58, widthPx: [14, 30], heightPx: [6, 18], slopePx: 2 },
  rail: { centerYpx: 207, amplitudePx: 6, periodPx: 480, thicknessPx: 2, sleeperPitchPx: 8 },
  light: { x: 70, y: 33, plusSizePx: 5, duoWorldXpx: 240 },
  bottomBand: { top: 80, bottom: 100 },
  header: { left: 6, right: 94, top: 5, fontW: 3.4, trackingEm: 0.08 },
  wordmark: { left: 6, right: 94, top: 9, bottom: 20, width: 88, capHeightH: 11 },
  byline: { x: 6, baseline: 22.5, fontW: 4.6 },
  name: { left: 6, right: 66, top: 73, bottom: 86, borderPx: 1, handleW: 2.2, paddingW: 3, fontW: 9, minFontW: 5.5 },
  tag: { left: 6, top: 88.5, bottom: 93.5, fontW: 3.4, paddingW: 1.2 },
  postmark: { centerX: 81, centerY: 83, width: 26, height: 10, rotationDeg: -8, opacity: 0.85, dropout: 0.12 },
  venue: { left: 6, right: 94, baseline: 96.5, fontW: 2.8 }
};
