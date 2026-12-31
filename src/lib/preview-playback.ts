/**
 * Zero-context O(1) coordinator ensuring only one template card preview video plays at a time.
 * Calling claimPreviewPlayback stops ONLY the previous active card instead of triggering a
 * React Context re-render across all 60–100+ cards on the page.
 */

let activeCardId: string | null = null;
let activeStopCallback: (() => void) | null = null;

export function claimPreviewPlayback(cardId: string, onStop: () => void): void {
  if (activeCardId && activeCardId !== cardId && activeStopCallback) {
    const prevStop = activeStopCallback;
    activeCardId = null;
    activeStopCallback = null;
    prevStop();
  }
  activeCardId = cardId;
  activeStopCallback = onStop;
}

export function releasePreviewPlayback(cardId: string): void {
  if (activeCardId === cardId) {
    activeCardId = null;
    activeStopCallback = null;
  }
}
