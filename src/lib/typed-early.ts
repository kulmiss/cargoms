// On a slow phone a page shows before its code is there. People (and scanners) type at once, and when the code came,
// React emptied the box: the code of the first customer was lost. This keeps what was typed and types it again.

type Early = { boxes: Map<HTMLInputElement, { value: string; enter: boolean }>; stop: () => void };
declare global {
  interface Window {
    typedEarly?: Early;
  }
}

/** Runs in the page before any other code. Only text boxes: a tick or a press shows by itself that nothing happened. */
export const typedEarlyScript = `(function(){var m=new Map();
function marked(t){return Object.keys(t).some(function(k){return k.indexOf("__reactProps")===0})}
function box(e){var t=e.target;return t instanceof HTMLInputElement&&!/^(checkbox|radio|file)$/.test(t.type)&&!marked(t)?t:null}
function typed(e){var t=box(e);if(t)m.set(t,{value:t.value,enter:false})}
function key(e){var t=box(e);if(t&&e.key==="Enter"&&t.value)m.set(t,{value:t.value,enter:true})}
document.addEventListener("input",typed,true);document.addEventListener("keydown",key,true);
window.typedEarly={boxes:m,stop:function(){document.removeEventListener("input",typed,true);document.removeEventListener("keydown",key,true)}}})()`;

const setText = (box: HTMLInputElement, value: string) =>
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, value);

/** React puts its own mark on a box, and a moment later it empties the box. After that the box works. */
const marked = (box: HTMLInputElement) => Object.keys(box).some((k) => k.startsWith("__reactProps"));

/** The menu works now: wait for the boxes of the page (at most 15 seconds), and type the text again. */
export function typeAgain() {
  const early = window.typedEarly;
  if (!early) return;
  delete window.typedEarly;
  const end = Date.now() + 15_000;
  const since = new Map<HTMLInputElement, number>(); // when we first saw the mark
  const look = () => {
    for (const [box, { value, enter }] of early.boxes) {
      if (box.isConnected && !marked(box)) continue;
      const first = since.get(box) ?? Date.now();
      since.set(box, first);
      // Not emptied yet. Some boxes keep their text by themselves: then there is nothing to do.
      if (box.isConnected && box.value === value && Date.now() - first < 1000) continue;
      early.boxes.delete(box);
      if (!box.isConnected || !value || box.value === value) continue;
      setText(box, value);
      box.dispatchEvent(new Event("input", { bubbles: true }));
      // After React has taken the text.
      if (enter) setTimeout(() => box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    }
    if (early.boxes.size && Date.now() < end) setTimeout(look, 30);
    else early.stop();
  };
  look();
}
