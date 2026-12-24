import { mount, tick, unmount } from "svelte";

let component;

export function render(Tag, props = {}) {
  let container = document.body;
  component = mount(Tag, { props, target: container });
  return { container, component };
}

export async function reset() {
  if (component) await unmount(component);
  document.body.replaceChildren();
}

export function fire(elem, event, details) {
  elem.dispatchEvent(new window.Event(event, { bubbles: true, ...details }));
  return tick();
}
