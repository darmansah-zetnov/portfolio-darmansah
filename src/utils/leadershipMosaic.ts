import type { LeadershipArtifact, LeadershipArtifactHierarchy } from '../data/leadership';
import { SPATIAL_ARCHIVE_THRESHOLD } from '../data/leadership';
import { computeSpatialArcPose, getSpatialArcConfig, type SpatialArcPanelPose } from './leadershipSpatialArc';

export interface MosaicTileRect {
  artifactId: string;
  index: number;
  row: number;
  /** Left coordinate inside the mosaic wall (px). */
  xPx: number;
  /** Top coordinate inside the mosaic wall (px). */
  yPx: number;
  /** Exact rendered width preserving natural aspect ratio (px). */
  widthPx: number;
  /** Exact rendered height (px). */
  heightPx: number;
  /** Horizontal center X inside the wall (px). */
  centerXPx: number;
  hierarchy: LeadershipArtifactHierarchy;
}

export interface SpatialMosaicLayout {
  rows: number;
  gapPx: number;
  totalWidthPx: number;
  totalHeightPx: number;
  tiles: MosaicTileRect[];
}

function resolveHierarchy(artifact: LeadershipArtifact, index: number): LeadershipArtifactHierarchy {
  if (artifact.hierarchy) return artifact.hierarchy;
  if (index === 0) return 'primary';
  if (artifact.mediaType === 'certificate' || artifact.mediaType === 'presentation') return 'feature';
  return 'supporting';
}

function getTargetHeightPx(hierarchy: LeadershipArtifactHierarchy, isMobile: boolean): number {
  if (isMobile) {
    switch (hierarchy) {
      case 'primary':
        return 216;
      case 'feature':
        return 192;
      default:
        return 164;
    }
  }
  switch (hierarchy) {
    case 'primary':
      return 332;
    case 'feature':
      return 276;
    default:
      return 228;
  }
}

/**
 * Deterministically builds a coordinated staggered mosaic of rectangular artifact panels
 * when `artifacts.length >= threshold`. Every tile retains its exact natural aspect ratio
 * and receives varied scale based on editorial hierarchy (`primary` > `feature` > `supporting`).
 */
export function computeSpatialMosaicLayout(
  artifacts: readonly LeadershipArtifact[],
  viewportWidth: number,
  threshold: number = SPATIAL_ARCHIVE_THRESHOLD
): SpatialMosaicLayout {
  if (artifacts.length < Math.max(2, threshold)) {
    return {
      rows: 0,
      gapPx: 0,
      totalWidthPx: 0,
      totalHeightPx: 0,
      tiles: [],
    };
  }

  const isMobile = viewportWidth < 640;
  const rows = isMobile ? (artifacts.length >= 6 ? 2 : 1) : 2;
  const gapPx = isMobile ? 12 : 18;
  const maxWidthPx = isMobile ? Math.round(viewportWidth * 0.78) : 520;
  const minWidthPx = isMobile ? 140 : 190;

  const rowHeights = new Array<number>(rows).fill(0);
  const rowTiles: Array<Array<{ artifact: LeadershipArtifact; index: number; widthPx: number; heightPx: number; hierarchy: LeadershipArtifactHierarchy }>> =
    Array.from({ length: rows }, () => []);
  const rowCursorX = new Array<number>(rows).fill(0);

  // Assign each artifact greedily to the shortest row for balanced exhibition density
  artifacts.forEach((artifact, index) => {
    const hierarchy = resolveHierarchy(artifact, index);
    const safeRatio = Number.isFinite(artifact.aspectRatio) && artifact.aspectRatio > 0 ? artifact.aspectRatio : 1;

    let heightPx = getTargetHeightPx(hierarchy, isMobile);
    let widthPx = Math.round(heightPx * safeRatio);

    if (widthPx > maxWidthPx) {
      widthPx = maxWidthPx;
      heightPx = Math.max(120, Math.round(widthPx / safeRatio));
    } else if (widthPx < minWidthPx) {
      widthPx = minWidthPx;
      heightPx = Math.round(widthPx / safeRatio);
    }

    let targetRow = 0;
    for (let r = 1; r < rows; r += 1) {
      if (rowCursorX[r] < rowCursorX[targetRow]) {
        targetRow = r;
      }
    }

    rowTiles[targetRow].push({ artifact, index, widthPx, heightPx, hierarchy });
    rowCursorX[targetRow] += widthPx + gapPx;
    if (heightPx > rowHeights[targetRow]) {
      rowHeights[targetRow] = heightPx;
    }
  });

  // Compute vertical row offsets and gentle staggered leading offset for row 1
  const tiles: MosaicTileRect[] = [];
  let cursorY = 0;
  let totalWidthPx = 0;

  for (let r = 0; r < rows; r += 1) {
    const staggerPx = rows > 1 && r === 1 ? (isMobile ? 28 : 64) : 0;
    let cursorX = staggerPx;

    for (const entry of rowTiles[r]) {
      // Vertically center shorter supporting tiles inside their row band for calm optical rhythm
      const yOffset = Math.round((rowHeights[r] - entry.heightPx) / 2);
      tiles.push({
        artifactId: entry.artifact.id,
        index: entry.index,
        row: r,
        xPx: cursorX,
        yPx: cursorY + yOffset,
        widthPx: entry.widthPx,
        heightPx: entry.heightPx,
        centerXPx: cursorX + entry.widthPx / 2,
        hierarchy: entry.hierarchy,
      });
      cursorX += entry.widthPx + gapPx;
    }

    const rowEndX = Math.max(0, cursorX - gapPx);
    if (rowEndX > totalWidthPx) {
      totalWidthPx = rowEndX;
    }
    cursorY += rowHeights[r] + gapPx;
  }

  const totalHeightPx = Math.max(0, cursorY - gapPx);

  return {
    rows,
    gapPx,
    totalWidthPx,
    totalHeightPx,
    tiles,
  };
}

/**
 * Evaluates a mosaic tile's subtle shallow-arc perspective pose given the current
 * horizontal camera scroll center (`scrollCenterXPx`). Retains flat planes with zero dome curve.
 */
export function computeMosaicTilePose(
  tile: MosaicTileRect,
  scrollCenterXPx: number,
  viewportWidth: number,
  containerWidthPx: number
): SpatialArcPanelPose {
  const cfg = getSpatialArcConfig(viewportWidth, containerWidthPx);
  const normOffset = (tile.centerXPx - scrollCenterXPx) / Math.max(320, cfg.spacingPx);
  const arcPose = computeSpatialArcPose(normOffset, cfg);

  return {
    ...arcPose,
    // Tile already occupies its mosaic X coordinate; keep only subtle Z/yaw/opacity/scale depth
    xPx: 0,
    yPx: 0,
    opacity: Math.max(0.58, arcPose.opacity),
    scale: Math.max(0.95, arcPose.scale),
  };
}
