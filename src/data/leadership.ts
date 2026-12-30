import { ACHIEVEMENT_ITEMS, type LocalizedText } from './achievements';

export type LeadershipMediaType =
  | 'certificate'
  | 'photograph'
  | 'document'
  | 'diagram'
  | 'documentation'
  | 'presentation'
  | 'artifact';

export type LeadershipArtifactHierarchy = 'primary' | 'feature' | 'supporting';

export type LeadershipArchiveMode = 'featured' | 'archive';

/**
 * Configurable threshold for promoting /leadership from State A (Featured Artifact)
 * to State B (Full Spatial Mosaic Archive). Never fabricate artifacts to meet this count.
 */
export const SPATIAL_ARCHIVE_THRESHOLD = 4;

export function resolveLeadershipArchiveMode(
  artifactCount: number,
  threshold: number = SPATIAL_ARCHIVE_THRESHOLD
): LeadershipArchiveMode {
  return artifactCount >= Math.max(2, threshold) ? 'archive' : 'featured';
}

export interface LeadershipMetadataField {
  label: string;
  value: string;
}

export interface LeadershipArtifact {
  /** Stable unique identifier used for gallery selection and viewer sync. */
  id: string;
  /** Unmodified local public path to an authentic media asset. */
  src: string;
  mediaType: LeadershipMediaType;
  alt: LocalizedText;
  title: LocalizedText;
  issuer?: LocalizedText;
  description?: LocalizedText;
  date?: string;
  category?: LocalizedText;
  /** Natural aspect ratio (width / height) to preserve uncropped fidelity. */
  aspectRatio: number;
  naturalWidth?: number;
  naturalHeight?: number;
  /** Optional visual hierarchy driving varied panel scale inside the multi-item Spatial Archive. */
  hierarchy?: LeadershipArtifactHierarchy;
  /** Optional structured micro-typography fields; empty values are never rendered. */
  metadata?: LeadershipMetadataField[];
}

export type LeadershipSectionKind =
  | 'overview'
  | 'role'
  | 'responsibilities'
  | 'processes'
  | 'achievements'
  | 'documentation'
  | 'evidence'
  | 'project';

export interface LeadershipInfoEntry {
  id: string;
  index?: string;
  title: LocalizedText;
  period?: string;
  subtitle?: LocalizedText;
  body?: LocalizedText;
  items?: LocalizedText[];
  metadata?: LeadershipMetadataField[];
}

export interface LeadershipContentSectionData {
  id: string;
  index: string;
  kind: LeadershipSectionKind;
  title: LocalizedText;
  layout: 'full' | 'two-column' | 'grid-two';
  entries: LeadershipInfoEntry[];
}

const MEDIA_TYPE_LABELS: Record<LeadershipMediaType, LocalizedText> = {
  certificate: { en: 'Certificate', id: 'Sertifikat' },
  photograph: { en: 'Photograph', id: 'Foto' },
  document: { en: 'Document', id: 'Dokumen' },
  diagram: { en: 'Diagram', id: 'Diagram' },
  documentation: { en: 'Documentation', id: 'Dokumentasi' },
  presentation: { en: 'Presentation', id: 'Presentasi' },
  artifact: { en: 'Artifact', id: 'Arsip' },
};

export function getLeadershipMediaTypeLabel(
  mediaType: LeadershipMediaType,
  language: 'en' | 'id'
): string {
  return MEDIA_TYPE_LABELS[mediaType][language];
}

/**
 * Resolves verified Leadership artifacts from the existing centralized ACHIEVEMENT_ITEMS
 * without duplicating asset paths, titles, or metadata.
 * Append future authentic photographs, documentation, or certificates here when supplied.
 */
function buildInitialLeadershipArtifacts(): LeadershipArtifact[] {
  return ACHIEVEMENT_ITEMS.filter(
    (item) => item.category === 'leadership' && item.plateKind === 'certificate' && item.imageSrc
  ).map((item) => {
    const metadata: LeadershipMetadataField[] = [
      { label: 'ID', value: item.id.toUpperCase() },
      { label: 'TYPE', value: 'Certificate' },
    ];

    if (item.categoryLabel.en) {
      metadata.push({ label: 'CATEGORY', value: item.categoryLabel.en });
    }
    if (item.yearLabel) {
      metadata.push({ label: 'YEAR', value: item.yearLabel });
    }

    return {
      id: item.id,
      src: item.imageSrc as string,
      mediaType: 'certificate',
      alt: item.imageAlt,
      title: item.title,
      issuer: item.institution.en ? item.institution : undefined,
      date: item.yearLabel || undefined,
      category: item.categoryLabel,
      aspectRatio: item.aspectRatio,
      naturalWidth: item.naturalWidth,
      naturalHeight: item.naturalHeight,
      hierarchy: 'primary',
      metadata,
    };
  });
}

export const LEADERSHIP_ARTIFACTS: LeadershipArtifact[] = buildInitialLeadershipArtifacts();

/**
 * Reserved structural archive for future factual Leadership content modules
 * (overview, role, responsibilities, operational processes, achievements,
 * documentation, supporting evidence, project details).
 * Remains strictly empty until verified content is supplied so no placeholder UI renders.
 */
export const LEADERSHIP_CONTENT_SECTIONS: LeadershipContentSectionData[] = [];

/**
 * Resolves an artifact index safely by stable ID with fallback to 0.
 */
export function resolveArtifactIndexById(
  artifacts: readonly LeadershipArtifact[],
  id: string | null | undefined
): number {
  if (!artifacts.length) return 0;
  if (!id) return 0;
  const idx = artifacts.findIndex((item) => item.id === id);
  return idx >= 0 ? idx : 0;
}

/**
 * Circular index navigation helper for the media gallery and fullscreen viewer.
 */
export function wrapArtifactIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  return ((index % total) + total) % total;
}

/**
 * Clamps zoom scale for high-resolution fullscreen artifact inspection.
 */
export const VIEWER_ZOOM_LEVELS = [1, 1.75, 2.5] as const;

export function getNextViewerZoom(current: number): number {
  const idx = VIEWER_ZOOM_LEVELS.findIndex((level) => Math.abs(level - current) < 0.05);
  if (idx < 0) return VIEWER_ZOOM_LEVELS[0];
  return VIEWER_ZOOM_LEVELS[(idx + 1) % VIEWER_ZOOM_LEVELS.length];
}
