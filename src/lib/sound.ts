"use client";
// Short sounds made in the browser (no sound files needed).
let ctx: AudioContext | null = null;
export function beep(kind: "ok" | "error" | "alert" = "ok") {
  try {
    // Old Safari only has the "webkit" name.
    ctx ??= new (
      window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext!
    )();
    const notes = kind === "ok" ? [880] : kind === "error" ? [220, 180] : [660, 880, 1100];
    notes.forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = kind === "error" ? "square" : "sine";
      o.frequency.value = f;
      const t = ctx!.currentTime + i * 0.16;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + 0.15);
    });
  } catch {}
}
