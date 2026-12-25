// All drawings of the customer website. They are plain SVG, so they are sharp on every screen and very small.
// Only the company name and the example code come from outside, and both go through esc().
import { hasPicture, type CityWithPicture } from "./city-picture";
import { qrPath } from "@/lib/qr";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const u = (id: string, x: number, y: number, s = 1, extra = "") =>
  `<use href="#pic-${id}" transform="translate(${x} ${y}) scale(${s})" ${extra}/>`;

function windows(x: number, y: number, w: number, h: number, nx: number, ny: number) {
  const cw = w / nx;
  const ch = h / ny;
  const n = (v: number) => v.toFixed(1);
  let out = "";
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      out += `M${n(x + i * cw + cw * 0.22)} ${n(y + j * ch + ch * 0.25)}h${n(cw * 0.56)}v${n(ch * 0.5)}h-${n(cw * 0.56)}z`;
  return `<path d="${out}" fill="#fff3d6"/>`;
}
// A tall building: x, y, width, height, color, darker side, windows across, windows down.
const tower = (x: number, y: number, w: number, h: number, color: string, side: string, nx: number, ny: number) =>
  `<path d="M${x} ${y}h${w}v${h}h-${w}z" fill="${color}"/><path d="M${x + w * 0.76} ${y}h${w * 0.24}v${h}h-${w * 0.24}z" fill="${side}"/>${windows(x, y + 8, w * 0.76, h - 14, nx, ny)}`;
const sky = (top: string, bottom: string, id: string) =>
  `<linearGradient id="sky-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient><path d="M0 0h360v230H0z" fill="url(#sky-${id})"/>`;

// One small drawing for each city we know, 360 by 230. The key is the city code.
const CITY: Record<CityWithPicture, string> = {
  ADD:
    sky("#8fc7ff", "#ffe9c4", "ADD") +
    '<path d="M0 130q60-60 130-44 70-46 140-10 50-10 90 24v130H0z" fill="#5fae8a"/>' +
    tower(40, 84, 54, 146, "#e5482d", "#b93620", 3, 7) +
    tower(108, 48, 60, 182, "#2563eb", "#1a4dc4", 3, 9) +
    tower(182, 104, 50, 126, "#ffc65c", "#e0a030", 2, 6) +
    tower(246, 66, 64, 164, "#7a4fa3", "#5d3a80", 3, 8) +
    '<path d="M0 200q90-22 180-6t180-8v44H0z" fill="#1f7d55"/>' +
    u("tree", 24, 164, 0.7) +
    u("tree", 338, 160, 0.8),
  BJR:
    sky("#ffd38a", "#fff0d2", "BJR") +
    '<circle cx="280" cy="78" r="30" fill="#ff9a4d"/><path d="M0 118q80-36 170-14 90-30 190 6v20H0z" fill="#5fae8a"/><path d="M0 126h360v104H0z" fill="#3f8fe0"/><path d="M0 126h360v14H0z" fill="#7dbcf5"/><g stroke="#a9d5ff" stroke-width="4" stroke-linecap="round"><path d="M230 166h60M260 184h70M24 160h50M20 208h64M250 212h40"/></g><path d="M66 158q-6-20 6-30 6 26 34 30h110q32-4 44-34 8 18-8 42-20 24-60 24H122q-40 0-56-32z" fill="#d9a441"/><path d="M78 172h180q-20 18-66 18h-70q-28 0-44-18z" fill="#b07f25"/><g transform="translate(120 66) scale(.52)"><path d="M26 74q0-20 20-20h22q20 0 20 20v110H26z" fill="#e5482d"/><ellipse cx="57" cy="30" rx="19" ry="22" fill="#84502f"/><path d="M38 28q-2-26 20-26t19 24q-20-10-39 2z" fill="#23140f"/><path d="M70 80q26 10 40 40" stroke="#e5482d" stroke-width="16" fill="none" stroke-linecap="round"/></g><path d="M196 66 156 204" stroke="#6d3f26" stroke-width="5" stroke-linecap="round"/>',
  DIR:
    sky("#ffb27a", "#ffe9c4", "DIR") +
    '<path d="M0 124l70-40 60 26 80-50 70 44 80-26v152H0z" fill="#c9744a"/><path d="M52 92h256v104H52z" fill="#ffe3bd"/><path d="M270 92h38v104h-38z" fill="#f0c691"/><path d="M40 94 66 68h228l26 26z" fill="#cf3a20"/><path d="M146 58h68v44h-68z" fill="#fff4e2"/><path d="m138 60 42-28 42 28z" fill="#cf3a20"/><circle cx="180" cy="78" r="14" fill="#fff" stroke="#2b1a3d" stroke-width="3"/><path d="M180 70v8h6" stroke="#2b1a3d" stroke-width="3" fill="none"/><g fill="#7a4fa3"><path d="M72 196v-50q12-20 24 0v50zM112 196v-50q12-20 24 0v50zM168 196v-58q12-20 24 0v58zM224 196v-50q12-20 24 0v50zM264 196v-50q12-20 24 0v50z"/></g><path d="M0 194h360v36H0z" fill="#8a5a3c"/><path d="M0 204h360v5H0z" fill="#e8d4c0"/><path d="M-10 142h132q30 6 40 40v18H-10z" fill="#2563eb"/><path d="M-10 176h170v10H-10z" fill="#ffc65c"/><path d="M8 152h26v18H8zM46 152h26v18H46zM88 152h30q10 5 14 18H88z" fill="#d3e9ff"/><circle cx="24" cy="202" r="9" fill="#2b1a3d"/><circle cx="58" cy="202" r="9" fill="#2b1a3d"/><circle cx="132" cy="202" r="9" fill="#2b1a3d"/>',
  JIM:
    sky("#bfe6d0", "#f4f7d8", "JIM") +
    '<path d="M0 112q90-54 180-20t180-22v160H0z" fill="#6fbd8f"/><path d="M0 156q100-40 200-10t160-10v94H0z" fill="#2f9e6e"/><path d="M130 150h84v52h-84z" fill="#e8b98a"/><path d="m118 154 54-56 54 56z" fill="#a9743f"/><path d="M160 168h24v34h-24z" fill="#6d3f26"/><g fill="none" stroke="#6d3f26" stroke-width="7" stroke-linecap="round"><path d="M-6 214Q50 150 64 40M366 220q-60-60-66-160"/></g><g fill="#17633f"><path d="M62 46q34-40 62-20-20 34-62 20zM58 80q-46-26-58 6 34 20 58-6zM52 112q42-30 66-4-28 30-66 4zM40 146q-40-16-50 12 32 14 50-12zM300 66q-36-38-62-16 22 32 62 16zM304 100q42-28 60 0-28 26-60 0zM314 136q-44-22-62 6 34 24 62-6z"/></g><g fill="#cf3a20"><circle cx="66" cy="62" r="10"/><circle cx="50" cy="66" r="10"/><circle cx="60" cy="98" r="10"/><circle cx="44" cy="128" r="10"/><circle cx="58" cy="126" r="10"/><circle cx="296" cy="84" r="10"/><circle cx="312" cy="82" r="10"/><circle cx="306" cy="118" r="10"/><circle cx="322" cy="120" r="10"/></g>',
  MQX:
    sky("#9ed0ff", "#ffe3bd", "MQX") +
    '<path d="M0 126 40 64h56l22 34 40-52h70l30 46 34-22h30l38 50v110H0z" fill="#d98a5b"/><path d="M96 64l22 34 40-52 20 0-40 90H70z" fill="#bf6f43"/><path d="M0 164q180-36 360 0v66H0z" fill="#e8b06a"/><path d="M96 118h168v84H96z" fill="#c9a27a"/><path d="M232 118h32v84h-32z" fill="#a88059"/><path d="M80 96h40v106H80zM240 96h40v106h-40z" fill="#d8b48c"/><path d="M80 96v-12h10v8h10v-8h10v8h10v4zM240 96v-12h10v8h10v-8h10v8h10v4zM120 118v-10h14v6h14v-6h14v6h14v-6h14v6h14v-6h14v6h22v4z" fill="#d8b48c"/><path d="M162 202v-38q18-24 36 0v38z" fill="#6d3f26"/><g fill="#6d3f26"><path d="M94 118h12v20H94zM254 118h12v20h-12zM132 142h14v18h-14zM214 142h14v18h-14z"/></g>' +
    u("tree", 40, 170, 0.7) +
    u("tree", 326, 172, 0.7),
  MGQ:
    sky("#8fd3ff", "#fff0d2", "MGQ") +
    '<path d="M0 120h360v110H0z" fill="#1f8fc9"/><path d="M0 120h360v12H0z" fill="#6cc4ee"/><g stroke="#a5defa" stroke-width="4" stroke-linecap="round"><path d="M200 160h54M290 176h50M180 196h60"/></g><path d="M0 190q60-34 150-6 40 14 60 46H0z" fill="#f2d39a"/><path d="M58 60h40l10 132H48z" fill="#fff"/><path d="M55 98h46l3 30H53zM51 158h54l3 34H48z" fill="#e5482d"/><path d="M56 36h44v24H56z" fill="#ffc65c"/><path d="m50 38 28-24 28 24z" fill="#cf3a20"/><path d="M48 58h60v7H48z" fill="#2b1a3d"/><path d="M116 142h56v50h-56z" fill="#fff"/><path d="M116 136h56v8h-56z" fill="#e9dcc8"/><path d="M136 192v-22q8-12 16 0v22z" fill="#2563eb"/><path d="M212 150h116q-10 28-34 28h-52q-22 0-30-28z" fill="#8a4a2a"/><path d="M268 150V44" stroke="#6d3f26" stroke-width="5"/><path d="M272 48q58 34 60 96h-60z" fill="#fff"/><path d="M264 66q-30 34-40 76h40z" fill="#ffe3bd"/>',
  NBO:
    sky("#ffc65c", "#ffe9c4", "NBO") +
    '<circle cx="70" cy="80" r="32" fill="#ff8a4d"/>' +
    tower(212, 92, 48, 138, "#2563eb", "#1a4dc4", 2, 7) +
    tower(272, 66, 56, 164, "#7a4fa3", "#5d3a80", 3, 8) +
    tower(92, 114, 46, 116, "#1f8fc9", "#176f9d", 2, 6) +
    '<path d="M150 54h48v176h-48z" fill="#d98a5b"/><path d="M184 54h14v176h-14z" fill="#b96a3e"/><g fill="#fff0d2"><path d="M150 72h34v5h-34zM150 90h34v5h-34zM150 108h34v5h-34zM150 126h34v5h-34zM150 144h34v5h-34z"/></g><path d="M136 42h76l-10 14h-56z" fill="#b96a3e"/><path d="M146 42q28-24 56 0z" fill="#d98a5b"/><path d="M173 6h4v26h-4z" fill="#2b1a3d"/><path d="M0 186q90-20 180-4t180-6v54H0z" fill="#c99a3c"/>' +
    u("tree", 48, 140, 1.15) +
    u("tree", 322, 158, 0.8),
};

// A city with no drawing of its own gets this one.
const ANY_CITY =
  sky("#bfe2ff", "#fff0d2", "any") +
  '<circle cx="286" cy="62" r="26" fill="#ffc65c"/><path d="M0 134q80-60 170-26 90-44 190 10v112H0z" fill="#5fae8a"/>' +
  tower(66, 108, 52, 122, "#1f8fc9", "#176f9d", 2, 6) +
  tower(132, 74, 58, 156, "#cf3a20", "#a82d17", 3, 8) +
  tower(206, 116, 50, 114, "#ffc65c", "#e0a030", 2, 5) +
  '<path d="M0 200q90-22 180-6t180-8v44H0z" fill="#1f7d55"/>' +
  u("tree", 34, 166, 0.7) +
  u("tree", 318, 160, 0.9);

const Svg = ({ html, ...p }: { html: string } & React.SVGProps<SVGSVGElement>) => (
  <svg {...p} dangerouslySetInnerHTML={{ __html: html }} />
);

/** The parts used by all drawings (plane, shop, people). The layout puts them on every page once. */
export function DrawingParts({ company }: { company: string }) {
  // A short name goes on the shop sign. A long name does not fit, so then the sign shows a box.
  const sign =
    company.length <= 12
      ? `<text x="115" y="50" text-anchor="middle" font-family="Gabarito Variable,sans-serif" font-weight="800" font-size="${Math.min(32, Math.round(290 / company.length))}" fill="#fff">${esc(company)}</text>`
      : '<g transform="translate(97 21) scale(1.5)" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="M12 3 4 7.500v9L12 21l8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></g>';
  return (
    <Svg
      width={0}
      height={0}
      style={{ position: "absolute" }}
      aria-hidden
      html={`<defs>
<linearGradient id="pic-fu" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9e3fb"/></linearGradient>
<g id="pic-bx"><path d="M0 0h60v46H0z" fill="#d9925a"/><path d="M42 0h18v46H42z" fill="#b87043"/><path d="M22 0h11v18H22z" fill="#ffe3bd"/></g>
<g id="pic-plane"><path d="M44 74 12 12q-3-8 6-8h26q8 0 13 7l48 63z" fill="var(--brand)"/><path d="M26 92C44 66 90 62 130 62H350c46 0 74 18 82 36-8 16-40 26-82 26H170C104 124 48 114 26 92z" fill="url(#pic-fu)"/><path d="M34 99c30 17 80 25 136 25h180c42 0 74-10 82-26-30 8-60 10-90 10H150c-46 0-86-3-116-9z" fill="var(--brand)"/><path d="M392 76q18 5 27 14l-30 1q-4-8 3-15z" fill="#2b1a3d"/><g fill="#7d9be8"><circle cx="360" cy="84" r="5"/><circle cx="338" cy="84" r="5"/><circle cx="316" cy="84" r="5"/><circle cx="294" cy="84" r="5"/></g><path d="M252 102 178 172q-5 6 5 6h28l110-72z" fill="#a9bdf0"/><path d="M252 102 178 172q-5 6 5 6h10l84-74z" fill="#fff"/><rect x="232" y="132" width="58" height="22" rx="11" fill="var(--dark)"/><g transform="translate(150 72) scale(1.150)" fill="none" stroke="var(--brand)" stroke-width="2" stroke-linejoin="round"><path d="M12 3 4 7.500v9L12 21l8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></g></g>
<g id="pic-man"><path d="M34 128h20v76H34zM60 128h20v76H60z" fill="#33406e"/><path d="M28 200h28v10H28zM58 200h32v10H58z" fill="#2b1a3d"/><path d="M26 74q0-20 20-20h22q20 0 20 20v62H26z" fill="#e5482d"/><path d="M26 74q0-20 20-20h4v82H26z" fill="#c23a22"/><path d="M48 44h18v16q-9 8-18 0z" fill="#6d3f26"/><ellipse cx="58" cy="30" rx="19" ry="22" fill="#84502f"/><path d="M38 30q-4-28 22-28 22 1 18 22-12-8-26-8-6 4-8 14z" fill="#23140f"/><circle cx="67" cy="31" r="2.200" fill="#23140f"/><path d="M62 41q5 3 9-1" stroke="#23140f" stroke-width="2" fill="none" stroke-linecap="round"/><use href="#pic-bx" x="86" y="70"/><path d="M50 74q22 34 54 36" stroke="#e5482d" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="110" cy="111" r="9" fill="#84502f"/></g>
<g id="pic-woman"><path d="M48 190h12v18H48zM70 190h12v18H70z" fill="#6d3f26"/><path d="M42 204h22v8H42zM68 204h22v8H68z" fill="#2b1a3d"/><path d="M46 60h38l22 136H26z" fill="#fff"/><path d="M29 176h74l2 10H28z" fill="#1f7d55"/><path d="M27 187h78l1 9H26z" fill="#e5482d"/><path d="M46 60h12L46 196H26z" fill="#eadfe0"/><path d="M57 44h16v18q-8 8-16 0z" fill="#7b4a2e"/><path d="M42 32Q40 0 66 0t26 34q2 20-6 34H48q-8-14-6-36z" fill="#fff"/><path d="M88 34q2 20-6 34h-7q9-16 7-36z" fill="#ffc65c"/><ellipse cx="63" cy="31" rx="17" ry="21" fill="#955c3a"/><path d="M46 28q0-20 18-20t17 18q-10-8-20-7-8 1-15 9z" fill="#23140f"/><circle cx="54" cy="32" r="2.200" fill="#23140f"/><path d="M51 41q5 4 10 0" stroke="#23140f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M78 72Q58 112 20 112" stroke="#fff" stroke-width="17" fill="none" stroke-linecap="round"/><path d="M78 72Q58 112 20 112" stroke="#2b1a3d" stroke-opacity=".08" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="14" cy="112" r="9" fill="#955c3a"/></g>
<g id="pic-staff"><path d="M34 128h20v76H34zM60 128h20v76H60z" fill="#2b1a3d"/><path d="M26 74q0-20 20-20h22q20 0 20 20v62H26z" fill="var(--brand)"/><path d="M26 74q0-20 20-20h4v82H26z" fill="var(--dark)"/><path d="M48 44h18v16q-9 8-18 0z" fill="#5d3521"/><ellipse cx="57" cy="30" rx="19" ry="22" fill="#744428"/><path d="M36 24q0-24 22-24t22 24z" fill="var(--brand)"/><path d="M26 20h36v6H26z" fill="var(--dark)"/><circle cx="48" cy="33" r="2.200" fill="#23140f"/><path d="M44 42q5 4 10 0" stroke="#23140f" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 76Q44 104 14 100" stroke="var(--brand)" stroke-width="17" fill="none" stroke-linecap="round"/><circle cx="10" cy="100" r="9" fill="#744428"/></g>
<g id="pic-shop"><path d="M0 60h230v170H0z" fill="#fff4e2"/><path d="M196 60h34v170h-34z" fill="#f0d5b0"/><path d="M0 14h230v50H0z" fill="var(--brand)"/>${sign}<path d="M-8 64h246l-12 34H4z" fill="#ffc65c"/><path d="M33 64h41l-4 34H33zM115 64h41l4 34h-45zM197 64h41l-12 34h-24z" fill="#e5482d"/><path d="M22 116h84v66H22z" fill="#8fc7ff"/><path d="M22 116h40l-40 50z" fill="#d3e9ff"/><use href="#pic-bx" transform="translate(30 146) scale(.78)"/><path d="M134 116h58v114h-58z" fill="var(--dark)"/><circle cx="182" cy="176" r="5" fill="#ffc65c"/></g>
<g id="pic-tree"><path d="M-5 0h10v60H-5z" fill="#6d3f26"/><path d="M-62 6Q-54-24-8-22q46-10 70 26Q20-4-2 8q-30-10-60-2z" fill="#1f7d55"/></g>
<g id="pic-cloud"><path d="M20 40a20 20 0 0 1 4-39 28 28 0 0 1 50-1 22 22 0 0 1 34 14 14 14 0 0 1 2 26z" fill="#fff" opacity=".85"/></g>
</defs>`}
    />
  );
}

/** The drawings of these cities, put on the page once. <CityPicture> then shows them as often as needed. */
export function CityDrawings({ codes }: { codes: string[] }) {
  const known = [...new Set(codes)].filter(hasPicture);
  const symbol = (id: string, art: string) => `<symbol id="city-${id}" viewBox="0 0 360 230">${art}</symbol>`;
  return (
    <Svg
      width={0}
      height={0}
      style={{ position: "absolute" }}
      aria-hidden
      html={known.map((c) => symbol(c, CITY[c])).join("") + symbol("any", ANY_CITY)}
    />
  );
}
function sceneHtml(small: boolean) {
  const W = small ? 640 : 1440,
    H = small ? 620 : 560,
    g = H - 90,
    s = small ? 1.05 : 1.12;
  const cityL =
    tower(small ? 236 : 330, g - 190, 70, 230, "#7a4fa3", "#5d3a80", 3, 8) +
    (small
      ? ""
      : tower(410, g - 130, 60, 170, "#2563eb", "#1a4dc4", 3, 6) +
        tower(480, g - 96, 54, 130, "#ffc65c", "#e0a030", 2, 5));
  const cityR = small
    ? tower(350, g - 140, 56, 180, "#1f8fc9", "#176f9d", 2, 6)
    : tower(890, g - 110, 58, 150, "#1f8fc9", "#176f9d", 2, 5) +
      tower(958, g - 170, 64, 210, "#e5482d", "#b93620", 3, 7) +
      tower(1030, g - 130, 54, 170, "#7a4fa3", "#5d3a80", 2, 6);
  const x2 = small ? 410 : 1110;
  const html = `<circle cx="${W / 2}" cy="${g - 90}" r="${small ? 120 : 150}" fill="#fff0c9"/>
${u("cloud", W * 0.06, 60, 1.2)}${u("cloud", W * 0.8, 40, 1.4)}${small ? "" : u("cloud", 330, 120, 0.8)}
<path d="M0 ${g - 60}q${W * 0.14}-120 ${W * 0.3}-60 ${W * 0.16}-90 ${W * 0.34}-10 ${W * 0.16}-90 ${W * 0.36}-20V${H}H0z" fill="#f08a5d"/>
<path d="M0 ${g - 20}q${W * 0.2}-90 ${W * 0.42}-24 ${W * 0.26}-90 ${W * 0.58} 0V${H}H0z" fill="#5fae8a"/>
${cityL}${cityR}
<path d="M0 ${g + 8}q${W * 0.25}-50 ${W * 0.5}-6t${W * 0.5}-8V${H}H0z" fill="#1f7d55"/>
<path d="M${small ? 150 : 240} ${small ? 210 : 230}Q${W / 2} ${small ? 20 : -20} ${W - (small ? 150 : 240)} ${small ? 210 : 230}" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 18"/>
<g class="fly">${u("plane", small ? 130 : 470, small ? 60 : 46, small ? 0.85 : 1.12)}</g>
${u("shop", small ? 14 : 60, g - 230 * s + 34, s)}${u("shop", small ? 640 - 14 - 230 * s : x2, g - 230 * s + 34, s)}
${small ? "" : u("tree", 30, g - 30, 1.2)}
${u("man", small ? 110 : 300, small ? g - 125 : g - 174, small ? 0.85 : 1.08)}
${u("bx", small ? 330 : 950, g + 6, 1.05)}${u("woman", small ? 415 : 994, small ? g - 125 : g - 168, small ? 0.85 : 1.08)}`;
  return { html, box: `0 0 ${W} ${H}` };
}
const WIDE = sceneHtml(false);
const TALL = sceneHtml(true);
/** The big drawing: two branches and a plane. Phones get a taller one, with the people closer together. */
export function Scene() {
  const label =
    "Drawing: a man brings a box to a branch, a plane flies, and a woman picks up at a branch in another city";
  return (
    <>
      <Svg className="scene wide" viewBox={WIDE.box} role="img" aria-label={label} html={WIDE.html} />
      <Svg className="scene tall" viewBox={TALL.box} role="img" aria-label={label} html={TALL.html} />
    </>
  );
}

/** The drawings of the 5 steps on "How it works". */
export function stepPictures(code: string) {
  const qr = qrPath(code);
  const pictures = [
    '<path d="M0 0h640v380H0z" fill="#ffc65c"/><path d="M0 250q160-90 330-40t310-20v190H0z" fill="#5fae8a"/><path d="M0 330q320-40 640 0v50H0z" fill="#1f7d55"/>' +
      u("shop", 330, 66, 1.18) +
      u("man", 130, 118, 1.15),
    '<path d="M0 0h640v380H0z" fill="#bfe2ff"/><path d="M500 40h110v110H500z" fill="#fff"/><path d="M500 40h110v26H500z" fill="var(--brand)"/>' +
      u("staff", 380, 62, 1.2) +
      u("woman", 0, 0, 1.15, 'style="transform:translate(270px,70px) scale(-1.15,1.15)"') +
      '<path d="M0 240h640v140H0z" fill="#cf3a20"/><path d="M0 240h640v16H0z" fill="#ffe3bd"/><rect x="262" y="196" width="104" height="46" rx="6" fill="#1f7d55"/><circle cx="314" cy="219" r="13" fill="#bfe6d0"/>' +
      u("bx", 440, 178, 1.35),
    '<path d="M0 0h640v380H0z" fill="#ffe3bd"/><path d="M0 310h640v70H0z" fill="#f0c691"/><path d="M280 110h270v200H280z" fill="#d9925a"/><path d="M486 110h64v200h-64z" fill="#b87043"/><path d="M394 110h44v64h-44z" fill="#ffe3bd"/><rect x="306" y="190" width="116" height="104" rx="4" fill="#fff"/><path transform="translate(326 199) scale(' +
      76 / qr.size +
      ')" d="' +
      qr.path +
      '" fill="#2b1a3d"/><g transform="rotate(-7 160 190)"><path d="M80 70h160v232l-20-12-20 12-20-12-20 12-20-12-20 12-20-12-20 12z" fill="#fff"/><path d="M104 96h112v22H104z" fill="var(--brand)"/><text x="160" y="166" text-anchor="middle" font-family="Gabarito Variable,sans-serif" font-weight="800" font-size="25" fill="#2b1a3d">' +
      esc(code) +
      '</text><path d="M104 190h112v7H104zM104 210h84v7h-84zM104 230h100v7H104z" fill="#d9ccd9"/></g>',
    '<path d="M0 0h640v380H0z" fill="#8fc7ff"/><circle cx="540" cy="80" r="40" fill="#fff0c9"/>' +
      u("cloud", 60, 60, 1.5) +
      u("cloud", 440, 250, 1.4) +
      '<path d="M0 330q90-70 200-34 120-60 240-6 100-40 200 10v80H0z" fill="#5fae8a"/>' +
      u("plane", 70, 96, 1.15),
    '<path d="M0 0h640v380H0z" fill="#ffb27a"/><path d="M0 250q160-70 330-30t310-20v180H0z" fill="#7a4fa3"/><path d="M0 330q320-40 640 0v50H0z" fill="#1f7d55"/>' +
      u("shop", 40, 66, 1.18) +
      u("bx", 352, 200, 1.1) +
      u("woman", 370, 110, 1.2) +
      '<rect x="500" y="70" width="86" height="150" rx="14" fill="#2b1a3d"/><rect x="508" y="82" width="70" height="122" rx="6" fill="#fff"/><rect x="514" y="92" width="58" height="46" rx="8" fill="#bfe6d0"/><path d="m528 114 10 10 20-20" stroke="#1f7d55" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M514 150h50v7h-50zM514 166h38v7h-38z" fill="#d9ccd9"/>',
  ];
  return pictures.map((html, i) => <Svg key={i} className="dr" viewBox="0 0 640 380" aria-hidden html={html} />);
}

/** The trip of one item: from city, to city, and how far it is (0 to 1). On the ground, the box stands next to a shop. */
export function TripPicture({ from, to, part, flying }: { from: string; to: string; part: number; flying: boolean }) {
  const x = 150 + 600 * part;
  const y = 150 - 4 * 105 * part * (1 - part);
  const html = `<path d="M0 196q220-50 450-16t450-14v74H0z" fill="#5fae8a"/><path d="M0 214q450-30 900 0v26H0z" fill="#1f7d55"/>${u("shop", 40, 98, 0.52)}${u("shop", 740, 98, 0.52)}<path d="M150 150Q450-60 750 150" fill="none" stroke="#fff" stroke-width="6" stroke-dasharray="2 16" stroke-linecap="round"/>${part ? `<path d="M150 150Q450-60 750 150" fill="none" stroke="var(--brand)" stroke-width="6" stroke-linecap="round" pathLength="100" stroke-dasharray="${part * 100} 200"/>` : ""}${flying ? u("plane", x - 88, y - 38, 0.4) : u("bx", part ? 676 : 164, 172)}`;
  return (
    <svg className="trip" viewBox="0 0 900 240" role="img" aria-label={`${from} to ${to}`}>
      <g dangerouslySetInnerHTML={{ __html: html }} />
      <g fontFamily="Gabarito Variable,sans-serif" fontWeight="800" fontSize="30" fill="#2b1a3d">
        <text x="40" y="46">
          {from}
        </text>
        <text x="860" y="46" textAnchor="end">
          {to}
        </text>
      </g>
    </svg>
  );
}
