/** A photo on its way from a list to the page of its bird. */
let flying: {
  taxonId: string;
  photo: HTMLImageElement;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

const MS = 750;
const FADE_MS = 250;
/** The page did not come, has no photo, or its photo takes long to load. */
const PATIENCE_MS = 1500;

function drop(): void {
  if (!flying) return;
  clearTimeout(flying.timer);
  flying.photo.remove();
  flying = null;
}

/** Lifts the photo in `from` off the page, to land on the page of its bird. */
export function takeOff(taxonId: string, from: unknown): void {
  drop();
  const img = from instanceof Element ? from.querySelector('img') : null;
  if (!img?.currentSrc || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = img.getBoundingClientRect();
  const photo = new Image();
  photo.src = img.currentSrc;
  photo.alt = '';
  photo.style.cssText = `position:fixed;z-index:3;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;object-fit:cover;border-radius:18px;pointer-events:none`;
  document.body.append(photo);
  flying = { taxonId, photo, timer: setTimeout(drop, PATIENCE_MS) };
}

/** Lands the photo that is on its way to this bird on `el`. Returns how to break it off. */
export function land(taxonId: string, el: unknown): (() => void) | undefined {
  if (!(el instanceof HTMLElement) || flying?.taxonId !== taxonId) return undefined;
  const { photo } = flying;
  clearTimeout(flying.timer);
  const from = photo.getBoundingClientRect(),
    to = el.getBoundingClientRect();
  el.style.visibility = 'hidden';
  const gone = () => (flying?.photo === photo ? drop() : photo.remove());
  /** The photo stays on top until the one of the page is there, and has faded in. */
  const done = async () => {
    const img = el.querySelector('img');
    if (img && !img.complete) {
      await Promise.race([
        img.decode().catch(() => undefined),
        new Promise((r) => setTimeout(r, PATIENCE_MS)),
      ]);
    }
    el.style.visibility = '';
    setTimeout(gone, FADE_MS);
  };
  const px = (r: DOMRect, borderRadius: string) => ({
    left: `${r.left}px`,
    top: `${r.top}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
    borderRadius,
  });
  photo
    .animate([px(from, '18px'), px(to, getComputedStyle(el).borderTopLeftRadius)], {
      duration: MS,
      easing: 'cubic-bezier(0.22, 0.9, 0.24, 1)',
      fill: 'forwards',
    })
    .finished.then(done, gone);
  return () => {
    el.style.visibility = '';
    gone();
  };
}
