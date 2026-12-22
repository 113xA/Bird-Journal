import type { SkyEffect } from '@/shell/scene';

const ACTIONS =
  'button, a, summary, select, [role=button], [role=link], [role=tab], [role=radio], [role=menuitem]';
const SWITCHES = 'input[type=checkbox], [role=switch], [role=checkbox]';
const FIELDS = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=range])';

/** What an event on the page sounds like; null: nothing. */
export function effectOf(type: string, target: Element): SkyEffect | null {
  if (type === 'input') return target.matches(FIELDS) ? 'type' : null;
  if (type === 'change') {
    if (target.matches('input[type=checkbox]'))
      return (target as HTMLInputElement).checked ? 'on' : 'off';
    return target.matches('select') ? 'tap' : null;
  }
  if (target.closest('[data-quiet]')) return null; // has a sound of its own
  if (target.closest(SWITCHES)) {
    const box = target.closest('[role=switch], [role=checkbox]');
    // A real checkbox tells by its change event.
    if (!box || box.matches('input')) return null;
    return box.getAttribute('aria-checked') === 'true' ? 'off' : 'on';
  }
  return target.closest(ACTIONS) ? 'tap' : null;
}

/** On the web one place hears every click, change and key: no page has to think of it. */
export function hearActions(play: (effect: SkyEffect) => void): () => void {
  const hear = (e: Event) => {
    const effect = e.target instanceof Element ? effectOf(e.type, e.target) : null;
    if (effect) play(effect);
  };
  const types = ['click', 'change', 'input'];
  types.forEach((type) => document.addEventListener(type, hear, true));
  return () => types.forEach((type) => document.removeEventListener(type, hear, true));
}
