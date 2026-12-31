/**
 * Reference-counted scroll-lock coordinator preventing conflicting direct writes
 * to document.body.style.overflow / document.documentElement.style.overflow between
 * concurrent overlays (navigation menu, radial route transitions, media viewers).
 */

const activeOwners = new Set<string>();

function applyScrollLockState(): void {
  if (typeof document === 'undefined') return;
  const shouldLock = activeOwners.size > 0;
  document.body.style.overflow = shouldLock ? 'hidden' : '';
  document.documentElement.style.overflow = shouldLock ? 'hidden' : '';
}

export function acquireScrollLock(owner: string): void {
  if (!owner) return;
  activeOwners.add(owner);
  applyScrollLockState();
}

export function releaseScrollLock(owner: string): void {
  if (!owner) return;
  if (activeOwners.delete(owner)) {
    applyScrollLockState();
  }
}

export function isScrollLocked(): boolean {
  return activeOwners.size > 0;
}

export function getActiveScrollLockOwners(): string[] {
  return Array.from(activeOwners);
}

/** Test/recovery helper to clear all lock owners safely. */
export function resetScrollLocks(): void {
  if (activeOwners.size === 0) return;
  activeOwners.clear();
  applyScrollLockState();
}
