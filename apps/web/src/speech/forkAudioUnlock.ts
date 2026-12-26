// Fork customization: iOS Safari only lets an audio element play without a gesture once that same
// element has played during one. A gesture plays a silent clip on an element that read-aloud then
// reuses for the spoken reply.
const SILENT_CLIP =
  "data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";

let unlocked: HTMLAudioElement | null = null;
let wanted: (() => boolean) | null = null;

function unlock(): void {
  if (unlocked || !wanted?.()) return;
  const audio = new Audio(SILENT_CLIP);
  unlocked = audio;
  audio.play().catch(() => {
    if (unlocked === audio) unlocked = null;
  });
}

/** From now on, a tap or key press unlocks one audio element whenever `isWanted` says so. */
export function unlockForkAudioOnGestures(isWanted: () => boolean): void {
  if (wanted) return;
  wanted = isWanted;
  for (const type of ["click", "touchend", "keydown"] as const)
    window.addEventListener(type, unlock, { capture: true, passive: true });
}

/** The audio element a gesture unlocked, handed out once. */
export function takeForkUnlockedAudio(): HTMLAudioElement | null {
  const audio = unlocked;
  unlocked = null;
  return audio;
}
