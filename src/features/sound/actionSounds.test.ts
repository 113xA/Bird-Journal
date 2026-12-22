import { effectOf } from './actionSounds';

const { JSDOM } = jest.requireActual<{
  JSDOM: new (html: string) => { window: { document: Document } };
}>('jsdom');

function find(html: string, selector: string): Element {
  const el = new JSDOM(html).window.document.querySelector(selector);
  if (!el) throw new Error(selector);
  return el;
}

it('knows what was done from the element', () => {
  expect(effectOf('click', find('<button><b>x</b></button>', 'b'))).toBe('tap');
  expect(effectOf('click', find('<p>text</p>', 'p'))).toBeNull();
  expect(effectOf('click', find('<button data-quiet></button>', 'button'))).toBeNull();
  expect(effectOf('input', find('<input type="search">', 'input'))).toBe('type');
  expect(effectOf('click', find('<div role="checkbox" aria-checked="true"></div>', 'div'))).toBe(
    'off',
  );
  // One sound for a switch: its change, not its click as well.
  const box = find('<input type="checkbox" role="switch" checked>', 'input');
  expect(effectOf('click', box)).toBeNull();
  expect(effectOf('input', box)).toBeNull();
  expect(effectOf('change', box)).toBe('on');
});
