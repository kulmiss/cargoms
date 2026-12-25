// The drawings for the holiday decorations. Small SVG drawings, nothing moves, no pictures to load.
// They are only for the eye: screen readers skip them and clicks go through them.
import type { ReactNode } from "react";
import type { DecorationKey } from "@/lib/decorations";

const GOLD = "#e8b84a";
const LIGHT = "#f6dc97";
const GREEN = "#0f8a5f";
const BLUE = "#0e7490";

type Piece = { x: number; y: number; s?: number };

/** Something that hangs on a thread. y = how long the thread is. */
function Hang({ x, y, s = 1, children }: Piece & { children: ReactNode }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d={`M0 0V${y}`} stroke={GOLD} opacity=".7" />
      <g transform={`translate(0 ${y}) scale(${s})`}>{children}</g>
    </g>
  );
}

function Lantern({ color, ...p }: Piece & { color: string }) {
  return (
    <Hang {...p}>
      <circle cy="-1" r="2" fill="none" stroke={GOLD} strokeWidth="1.3" />
      <path d="M-5 7Q-4 2 0 1Q4 2 5 7Z" fill={GOLD} />
      <path d="M-6 7H6L7.5 13 5 24H-5L-7.5 13Z" fill={color} />
      <path d="M-3 24Q-4.5 12 0 9.5Q4.5 12 3 24Z" fill={LIGHT} />
      <path d="M-6 7H6M-5 24H5" stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M-3.5 25H3.5L0 29Z" fill={GOLD} />
    </Hang>
  );
}

function Moon(p: Piece) {
  return (
    <Hang {...p}>
      <path transform="translate(0 9)" d="M4-8.5A9 9 0 1 0 8.6 3.5 7.2 7.2 0 1 1 4-8.5Z" fill={GOLD} />
    </Hang>
  );
}

/** A star with 8 points: two squares. */
function Star(p: Piece) {
  return (
    <Hang {...p}>
      <g transform="translate(0 4)" fill={LIGHT}>
        <rect x="-3.6" y="-3.6" width="7.2" height="7.2" />
        <rect x="-3.6" y="-3.6" width="7.2" height="7.2" transform="rotate(45)" />
      </g>
    </Hang>
  );
}

/** A dome with two towers. */
function Mosque({ x, y, s = 1 }: Piece) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-19 24V8L-16.5 3-14 8V24ZM14 24V8L16.5 3 19 8V24Z" fill={GOLD} />
      <path d="M-12 24V15Q-12 6 0 0 12 6 12 15V24Z" fill={GREEN} />
      <path d="M-4 24V18Q-4 14 0 12 4 14 4 18V24Z" fill={LIGHT} />
    </g>
  );
}

function Flag({ x, y, s = 1, color }: Piece & { color: string }) {
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M-7 0H7V13L0 19-7 13Z" fill={color} />;
}

/** Fireworks: 8 short lines around a point. */
function Burst({ x, y, s = 1, color }: Piece & { color: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} stroke={color} strokeWidth="1.8" strokeLinecap="round">
      <path d="M0-5V-12M0 5V12M-5 0H-12M5 0H12M-3.5-3.5-8.5-8.5M3.5 3.5 8.5 8.5M-3.5 3.5-8.5 8.5M3.5-3.5 8.5-8.5" />
      <circle r="1.5" fill={color} stroke="none" />
    </g>
  );
}

const PETALS = [0, 45, 90, 135, 180, 225, 270, 315];
/** Adey abeba: the yellow flower of the Ethiopian New Year. */
function Flower({ x, y, s = 1 }: Piece) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {PETALS.map((a) => (
        <ellipse key={a} cy="-6" rx="2.7" ry="4.5" transform={`rotate(${a})`} fill="#facc15" />
      ))}
      <circle r="3" fill="#b45309" />
    </g>
  );
}

const STRING = "M0 3Q67 24 134 8 201 24 268 3";
const FLAGS = [
  [22, 7],
  [50, 12],
  [78, 14],
  [106, 12],
  [162, 12],
  [190, 14],
  [218, 12],
  [246, 7],
];

/** For the dark top bar: 268 x 56. */
const BAR: Record<DecorationKey, ReactNode> = {
  ramadan: (
    <>
      <Star x={20} y={8} s={0.9} />
      <Lantern x={58} y={8} s={1.15} color={GREEN} />
      <Star x={94} y={20} s={0.8} />
      <Moon x={134} y={8} s={1.15} />
      <Star x={174} y={20} s={0.8} />
      <Lantern x={210} y={8} s={1.15} color={BLUE} />
      <Star x={248} y={8} s={0.9} />
    </>
  ),
  eid_fitr: (
    <>
      <Star x={20} y={18} />
      <Moon x={58} y={8} s={1.1} />
      <Star x={96} y={8} s={1.2} />
      <Star x={134} y={18} s={1.5} />
      <Star x={172} y={8} s={1.2} />
      <Moon x={210} y={8} s={1.1} />
      <Star x={248} y={18} />
    </>
  ),
  eid_adha: (
    <>
      <Star x={20} y={8} />
      <Moon x={54} y={12} s={1.1} />
      <Star x={90} y={20} s={0.9} />
      <Mosque x={134} y={18} s={1.4} />
      <Star x={178} y={20} s={0.9} />
      <Moon x={214} y={12} s={1.1} />
      <Star x={248} y={8} />
    </>
  ),
  mawlid: (
    <>
      <path d={STRING} fill="none" stroke={GOLD} />
      {FLAGS.map(([x, y], i) => (
        <Flag key={x} x={x} y={y} s={0.95} color={[GREEN, LIGHT, "#ffffff"][i % 3]} />
      ))}
      <Moon x={134} y={14} />
    </>
  ),
  new_year: (
    <>
      <Burst x={24} y={18} s={0.8} color="#38bdf8" />
      <Burst x={66} y={30} s={1.3} color={GOLD} />
      <Burst x={104} y={16} s={0.7} color="#f472b6" />
      <Burst x={136} y={28} s={1.6} color={LIGHT} />
      <Burst x={170} y={16} s={0.7} color="#38bdf8" />
      <Burst x={206} y={30} s={1.3} color={GOLD} />
      <Burst x={246} y={18} s={0.8} color="#f472b6" />
    </>
  ),
  ethiopian_new_year: (
    <>
      <path d={STRING} fill="none" stroke="#22a06b" strokeWidth="2.5" />
      {FLAGS.map(([x, y], i) => (
        <Flower key={x} x={x} y={y + 3} s={i % 2 ? 1.05 : 0.8} />
      ))}
      <Flower x={134} y={14} s={1.25} />
    </>
  ),
};

export function BarDecoration({ event, className }: { event: DecorationKey; className?: string }) {
  return (
    <svg width="268" height="56" viewBox="0 0 268 56" aria-hidden="true" className={className} data-decoration={event}>
      {BAR[event]}
    </svg>
  );
}
