import { AmbientComposition } from './AmbientComposition';
import { AudioEngine } from './AudioEngine';
import {
  clamp01,
  clampRange,
  createIdleSnapshot,
  decayValue,
  normalizeScrollVelocity,
  type HoverVariant,
  type InteractionSnapshot,
} from './types';

const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  '[role="button"]:not([aria-disabled="true"])',
  '[role="tab"]:not([aria-disabled="true"])',
  '[role="switch"]:not([aria-disabled="true"])',
  '[role="menuitem"]:not([aria-disabled="true"])',
  '[role="link"]:not([aria-disabled="true"])',
  'summary',
  '[data-sound-interactive="true"]',
  '[data-sound-action="true"]',
].join(',');

const EXCLUDED_SELECTOR = [
  '[data-sound-enabled]',
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[data-sound-ignore="true"]',
].join(',');

function isMeaningfulTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  if (target.closest(EXCLUDED_SELECTOR)) return null;
  const match = target.closest(INTERACTIVE_SELECTOR);
  if (!(match instanceof HTMLElement)) return null;
  if (match.closest(EXCLUDED_SELECTOR)) return null;
  return match;
}

function detectHoverVariant(el: HTMLElement): HoverVariant {
  if (el.classList.contains('site-nav-link') || el.closest('#site-navigation-overlay nav')) {
    return 'nav';
  }
  if (
    el.closest('[aria-roledescription="carousel"]') ||
    el.classList.contains('leadership-artifact-frame')
  ) {
    return 'media';
  }
  return 'default';
}

/**
 * Single delegated listener manager bridging real user interactions
 * (scroll, hover/touch, meaningful clicks, desktop pointer position,
 * drag velocity, and idle decay) to AmbientComposition cleanly with
 * passive scroll listeners, rAF throttling, and zero listener leaks.
 */
export class SoundInteractionManager {
  private readonly engine: AudioEngine;
  private readonly composition: AmbientComposition;
  private readonly snapshot: InteractionSnapshot = createIdleSnapshot();

  private attached = false;
  private disposed = false;
  private isCoarsePointer = false;

  private lastScrollY = 0;
  private lastScrollTimeMs = 0;
  private pendingPointerX = 0;
  private pendingPointerY = 0;
  private pointerDirty = false;
  private lastHoveredEl: HTMLElement | null = null;
  private lastKeyTriggerAtMs = 0;

  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastEmitMs = 0;
  private lastEmittedSig = '';

  // Bound listener references for guaranteed cleanup
  private readonly onScroll = () => this.handleScroll();
  private readonly onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
  private readonly onPointerOver = (e: PointerEvent) => this.handlePointerOver(e);
  private readonly onPointerOut = (e: PointerEvent) => this.handlePointerOut(e);
  private readonly onTouchStart = (e: TouchEvent) => this.handleTouchStart(e);
  private readonly onClick = (e: MouseEvent) => this.handleClick(e);
  private readonly onKeyDown = (e: KeyboardEvent) => this.handleKeyDown(e);
  private readonly onPointerDownRecover = () => this.engine.recoverIfSuspended();

  constructor(engine: AudioEngine, composition: AmbientComposition) {
    this.engine = engine;
    this.composition = composition;
  }

  attach() {
    if (this.attached || this.disposed || typeof window === 'undefined') return;
    this.attached = true;

    this.isCoarsePointer =
      window.matchMedia?.('(pointer: coarse)').matches === true &&
      window.matchMedia?.('(hover: hover)').matches === false;

    this.lastScrollY = Math.max(0, window.scrollY || 0);
    this.lastScrollTimeMs = performance.now();
    this.lastFrameMs = this.lastScrollTimeMs;

    window.addEventListener('scroll', this.onScroll, { passive: true });
    document.addEventListener('click', this.onClick, { passive: true });
    document.addEventListener('keydown', this.onKeyDown, { passive: true });
    document.addEventListener('pointerdown', this.onPointerDownRecover, { passive: true });

    if (this.isCoarsePointer) {
      document.addEventListener('touchstart', this.onTouchStart, { passive: true });
    } else {
      window.addEventListener('pointermove', this.onPointerMove, { passive: true });
      document.addEventListener('pointerover', this.onPointerOver, { passive: true });
      document.addEventListener('pointerout', this.onPointerOut, { passive: true });
    }

    this.startLoop();
  }

  setDragVelocity(velocityNorm: number) {
    this.snapshot.dragVelocity = clamp01(Math.abs(velocityNorm));
    this.snapshot.activity = Math.max(this.snapshot.activity, this.snapshot.dragVelocity);
  }

  resetScrollState() {
    if (typeof window === 'undefined') return;
    this.lastScrollY = Math.max(0, window.scrollY || 0);
    this.snapshot.scrollProgress = this.computeScrollProgress();
    this.snapshot.scrollVelocity = 0;
  }

  setTabHidden(hidden: boolean) {
    if (this.disposed) return;
    if (hidden) {
      if (this.rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.lastHoveredEl = null;
      return;
    }
    if (this.attached) {
      this.lastFrameMs = performance.now();
      this.resetScrollState();
      this.startLoop();
    }
  }

  private computeScrollProgress(): number {
    if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
    const maxScroll = Math.max(
      0,
      (document.documentElement.scrollHeight || 0) - window.innerHeight
    );
    if (maxScroll <= 1) return 0;
    return clamp01(Math.max(0, window.scrollY) / maxScroll);
  }

  private handleScroll() {
    if (!this.engine.isRunning) return;
    const nowMs = performance.now();
    const currentY = Math.max(0, window.scrollY || 0);
    const dtSec = Math.max(0.012, (nowMs - this.lastScrollTimeMs) / 1000);
    const pxPerSec = Math.abs(currentY - this.lastScrollY) / dtSec;

    this.lastScrollY = currentY;
    this.lastScrollTimeMs = nowMs;

    const vel = normalizeScrollVelocity(pxPerSec);
    this.snapshot.scrollProgress = this.computeScrollProgress();
    this.snapshot.scrollVelocity = Math.max(this.snapshot.scrollVelocity, vel);
    this.snapshot.activity = Math.max(this.snapshot.activity, vel);
  }

  private handlePointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch') return;
    const w = Math.max(1, window.innerWidth || 1);
    const h = Math.max(1, window.innerHeight || 1);
    this.pendingPointerX = clampRange((event.clientX / w) * 2 - 1, -1, 1);
    this.pendingPointerY = clampRange((event.clientY / h) * 2 - 1, -1, 1);
    this.pointerDirty = true;
  }

  private handlePointerOver(event: PointerEvent) {
    if (event.pointerType === 'touch' || !this.engine.isRunning) return;
    const el = isMeaningfulTarget(event.target);
    if (!el || el === this.lastHoveredEl) return;
    this.lastHoveredEl = el;

    const w = Math.max(1, window.innerWidth || 1);
    const xNorm = clampRange((event.clientX / w) * 2 - 1, -1, 1);
    this.snapshot.activity = Math.max(this.snapshot.activity, 0.28);
    this.composition.triggerHoverAccent(xNorm, detectHoverVariant(el));
  }

  private handlePointerOut(event: PointerEvent) {
    if (!this.lastHoveredEl) return;
    const related = event.relatedTarget;
    if (related instanceof Node && this.lastHoveredEl.contains(related)) return;
    if (event.target instanceof Node && this.lastHoveredEl.contains(event.target)) {
      this.lastHoveredEl = null;
    }
  }

  private handleTouchStart(event: TouchEvent) {
    if (!this.engine.isRunning) return;
    const el = isMeaningfulTarget(event.target);
    if (!el) return;
    const touch = event.touches?.[0];
    const w = Math.max(1, window.innerWidth || 1);
    const xNorm = touch ? clampRange((touch.clientX / w) * 2 - 1, -1, 1) : 0;
    this.snapshot.activity = Math.max(this.snapshot.activity, 0.35);
    this.composition.triggerHoverAccent(xNorm, detectHoverVariant(el));
  }

  private computeElementPan(el: HTMLElement, clientX?: number, usePointerX = true): number {
    const w = Math.max(1, window.innerWidth || 1);
    if (usePointerX && typeof clientX === 'number' && Number.isFinite(clientX)) {
      return clampRange((clientX / w) * 2 - 1, -1, 1);
    }
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    return clampRange((centerX / w) * 2 - 1, -1, 1);
  }

  private handleClick(event: MouseEvent) {
    if (!this.engine.isRunning) return;
    // Ignore text selections so selecting copy never triggers a musical tone
    const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
    if (selection && selection.toString().trim().length > 0) return;

    const el = isMeaningfulTarget(event.target);
    if (!el) return;

    // Certificate carousel controls fire their own dedicated detent / navigation sounds
    if (el.closest('[aria-roledescription="carousel"] button, [aria-roledescription="carousel"] a')) return;
    // Controls with dedicated animation-matched foley skip the generic click micro-tick
    if (el.closest('[data-sound-custom="true"]')) return;

    // Suppress duplicate if a custom keyboard handler just triggered on this exact gesture
    const nowMs = performance.now();
    if (this.lastKeyTriggerAtMs > 0 && nowMs - this.lastKeyTriggerAtMs < 120) return;

    // Keyboard activation on native button/link emits detail === 0 with clientX === 0:
    // pan from the element's actual horizontal center instead of hard left.
    const isPointerClick = event.detail > 0 || event.clientX !== 0 || event.clientY !== 0;
    const xNorm = this.computeElementPan(el, event.clientX, isPointerClick);
    this.snapshot.activity = Math.max(this.snapshot.activity, 0.5);
    this.composition.triggerClickAccent(xNorm);
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (!this.engine.isRunning || event.repeat) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;

    const el = isMeaningfulTarget(event.target);
    if (!el) return;

    // Native buttons, links, and summary elements automatically emit a click event on Enter/Space
    const tag = el.tagName.toLowerCase();
    if (tag === 'button' || tag === 'a' || tag === 'summary') return;
    if (el.closest('[aria-roledescription="carousel"] button, [aria-roledescription="carousel"] a')) return;
    if (el.closest('[data-sound-custom="true"]')) return;

    this.lastKeyTriggerAtMs = performance.now();
    const xNorm = this.computeElementPan(el, undefined, false);
    this.snapshot.activity = Math.max(this.snapshot.activity, 0.5);
    this.composition.triggerClickAccent(xNorm);
  }

  private startLoop() {
    if (this.rafId !== null || typeof window === 'undefined') return;

    const tick = (nowMs: number) => {
      if (this.disposed) return;
      const dtSec = Math.min(0.1, Math.max(0.008, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;

      if (this.pointerDirty) {
        const dx = this.pendingPointerX - this.snapshot.pointerX;
        const dy = this.pendingPointerY - this.snapshot.pointerY;
        this.snapshot.pointerX += dx * 0.14;
        this.snapshot.pointerY += dy * 0.14;
        if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) {
          this.snapshot.pointerX = this.pendingPointerX;
          this.snapshot.pointerY = this.pendingPointerY;
          this.pointerDirty = false;
        }
      } else if (this.isCoarsePointer) {
        this.snapshot.pointerX = 0;
        this.snapshot.pointerY = 0;
      }

      // Smoothly ease interaction-driven modulations back to calm idle state
      this.snapshot.scrollVelocity = decayValue(this.snapshot.scrollVelocity, dtSec, 0.28);
      this.snapshot.dragVelocity = decayValue(this.snapshot.dragVelocity, dtSec, 0.34);
      this.snapshot.activity = decayValue(this.snapshot.activity, dtSec, 0.55);

      if (this.engine.isRunning && nowMs - this.lastEmitMs >= 120) {
        const sig = `${Math.round(this.snapshot.scrollProgress * 200)}|${Math.round(
          this.snapshot.scrollVelocity * 100
        )}|${Math.round(this.snapshot.dragVelocity * 100)}|${Math.round(
          this.snapshot.pointerX * 60
        )}|${Math.round(this.snapshot.pointerY * 60)}|${Math.round(this.snapshot.activity * 100)}`;
        if (sig !== this.lastEmittedSig) {
          this.lastEmittedSig = sig;
          this.lastEmitMs = nowMs;
          this.composition.updateInteraction(this.snapshot);
        }
      }

      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.attached && typeof window !== 'undefined') {
      window.removeEventListener('scroll', this.onScroll);
      window.removeEventListener('pointermove', this.onPointerMove);
      document.removeEventListener('click', this.onClick);
      document.removeEventListener('keydown', this.onKeyDown);
      document.removeEventListener('pointerdown', this.onPointerDownRecover);
      document.removeEventListener('pointerover', this.onPointerOver);
      document.removeEventListener('pointerout', this.onPointerOut);
      document.removeEventListener('touchstart', this.onTouchStart);
      this.attached = false;
    }
    this.lastHoveredEl = null;
  }
}
