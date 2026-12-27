// The drawings of the public website: an airport seen from above. They are plain SVG, so they are sharp and very small.
// The colors come from the website colors (--sun and --brand).
import type { PublicData } from "./data";

const TAIL_WINGS = "M8 206 112 272v20L6 270ZM-8 206-112 272v20L-6 270Z";
const BODY = "M0-300C21-296 32-255 32-212V150C32 210 14 272 6 300H-6C-14 272-32 210-32 150V-212C-32-255-21-296 0-300Z";
const WING = "M26-72 282 92q9 6 9 16v14L122 74 26 80Z";
const LEFT = "scale(-1 1)";
const DARK = "#141414";

/** The plane without its shadow. The nose is up. The company name is on the body. */
function PlaneBody({ company }: { company?: string }) {
  // A long name gets smaller letters, so it always ends before the door.
  const size = company ? Math.min(27, Math.floor(390 / company.length)) : 0;
  return (
    <>
      <path d="M92-66h30v68H92zM-122-66h30v68h-30z" fill="#3a3a3a" />
      <path d="M92-66h30v12H92zM-122-66h30v12h-30z" fill="var(--brand)" />
      <path d={WING} fill="#efede6" />
      <path d={WING} transform={LEFT} fill="#fff" />
      <path d={TAIL_WINGS} fill="#f7f6f1" />
      <path d="M122 74 26 80V64L128 58 291 110v12ZM-122 74-26 80V64L-128 58-291 110v12Z" fill="#cfccc2" />
      <path
        d="M252 73 282 92q9 6 9 16v14L252 110ZM-252 73-282 92q-9 6-9 16v14L-252 110ZM84 254l28 18v20L84 286ZM-84 254l-28 18v20L-84 286Z"
        fill="var(--brand)"
      />
      <path d={BODY} fill="#fff" />
      <path
        d="M0-300C21-296 32-255 32-212V150C32 210 14 272 6 300H0C10 250 14 200 14 150V-212C14-255 10-290 0-300Z"
        fill="#dcd9cf"
      />
      <path d="M-19-262Q0-279 19-262L15-247Q0-257-15-247Z" fill={DARK} />
      <path d="M-4 178 0 170 4 178 5 306H-5Z" fill="var(--brand)" />
      {company && (
        <text transform={`translate(${size / 3 - 11} 128) rotate(-90)`} fontSize={size} className="letters">
          {company}
        </text>
      )}
    </>
  );
}

const BOXES = ["#e0a458", "#fff", "#e0a458", "var(--brand)"];

/** The big picture: black airport ground with yellow lines, and a plane. Boxes go in through the side door. */
export function Airport({ data: { name: company, settings } }: { data: PublicData }) {
  const photo = settings.website.topImage;
  // The super admin can put a photo here. The words next to it say everything, so it needs no text of its own.
  if (photo)
    return (
      <div className="airport">
        <img className="ground" src={photo} alt="" fetchPriority="high" />
      </div>
    );
  return (
    <div className="airport">
      <svg className="ground" viewBox="0 0 600 700" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <path
          d="M0 116H600M0 292H600M0 468H600M0 644H600M88 0V700M264 0V700M440 0V700"
          stroke="#262626"
          strokeWidth="3"
        />
        <g fill="none" stroke="var(--sun)" strokeWidth="7">
          <path d="M-20 640C190 640 236 560 290 440S430 130 640 60M640 560C520 560 420 600 372 720" />
          <path d="M410 720C455 628 540 596 640 596" strokeWidth="4" strokeDasharray="22 16" />
        </g>
      </svg>
      <svg
        className="plane"
        viewBox="-350 -350 700 700"
        role="img"
        aria-label="Drawing: a cargo plane from above. Boxes go in through the side door."
      >
        <g transform="rotate(27)">
          <g transform="translate(26 30)" opacity=".34">
            <path d={BODY} />
            <path d={WING} />
            <path d={WING} transform={LEFT} />
            <path d={`${TAIL_WINGS}M92-66h30v40H92zM-122-66h30v40h-30z`} />
          </g>
          <path d="M52-176h178v58H52z" opacity=".5" />
          <PlaneBody company={company} />
          <path d="M13-192h20v62H13z" fill={DARK} />
          <path d="M30-190h188v58H30z" fill="#6b6860" />
          <path d="M30-190h188v7H30zM30-139h188v7H30z" fill="var(--sun)" />
          {BOXES.map((color, i) => (
            <g key={i} transform={`translate(${44 + i * 47} ${i % 2 ? -175 : -178})`}>
              <path d="M0 0h32v32H0z" fill={color} />
              <path d="M13 0h6v32h-6z" opacity=".32" />
              <path d="M26 0h6v32h-6z" opacity=".14" />
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

/** The trip of one item: from city, to city, and how far it is (0 to 1). */
export function TripPicture({ from, to, part, flying }: { from: string; to: string; part: number; flying: boolean }) {
  const x = 60 + 780 * part;
  return (
    <div className="trip" role="img" aria-label={`${from} to ${to}`}>
      <p aria-hidden>
        <b>{from}</b>
        <b>{to}</b>
      </p>
      <svg viewBox="0 0 900 120" aria-hidden>
        <path d="M60 60H840" stroke="#8a877d" strokeWidth="6" strokeDasharray="16 14" />
        <path d={`M60 60H${x}`} stroke="var(--sun)" strokeWidth="8" />
        <circle cx="60" cy="60" r="15" fill="var(--sun)" />
        <circle cx="840" cy="60" r="12" fill={part === 1 ? "var(--sun)" : DARK} stroke="var(--sun)" strokeWidth="6" />
        {flying ? (
          <g transform={`translate(${x} 60) rotate(90) scale(.19)`}>
            <PlaneBody />
          </g>
        ) : (
          <g transform={`translate(${x - 24} 36)`}>
            <path d="M0 0h48v48H0z" fill="#e0a458" />
            <path d="M20 0h8v48h-8z" opacity=".32" />
            <path d="M40 0h8v48h-8z" opacity=".14" />
          </g>
        )}
      </svg>
    </div>
  );
}
