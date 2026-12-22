// The cities that have their own drawing (in drawings.tsx). Another city gets the general one.
const WITH_PICTURE = ["ADD", "BJR", "DIR", "JIM", "MQX", "MGQ", "NBO"] as const;
export type CityWithPicture = (typeof WITH_PICTURE)[number];
export const hasPicture = (code: string): code is CityWithPicture => (WITH_PICTURE as readonly string[]).includes(code);

/** Shows a city drawing. The page must have <CityDrawings> once. */
export function CityPicture({ code }: { code: string }) {
  return (
    <svg className="dr" viewBox="0 0 360 230" aria-hidden>
      <use href={`#city-${hasPicture(code) ? code : "any"}`} />
    </svg>
  );
}
