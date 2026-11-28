import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true, url: "http://localhost/" });
for (const k of ["window", "document", "HTMLElement", "customElements", "CustomEvent", "Event", "KeyboardEvent"]) {
  Object.defineProperty(globalThis, k, { value: dom.window[k], configurable: true, writable: true });
}
const created = [];
window.loadCardHelpers = async () => ({
  createCardElement(cfg) {
    if (cfg.type === "boom") throw new Error("Custom element doesn't exist: boom");
    const n = document.createElement("div");
    n.className = "inner-card";
    n.cfg = cfg; n.hasButton = true;
    n.innerHTML = `<button class="x">press</button>`;
    created.push(n);
    return n;
  },
});
await import("../card-gate.js");
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const base = { mode: "pin", password: "1234", title: "Garage", card: { type: "tile", entity: "cover.garage_door" } };
const make = async (config = base) => {
  const el = document.createElement("card-gate");
  document.body.appendChild(el);
  el.setConfig(config);
  el.hass = { states: {} };
  await tick();
  return el;
};
const q = (el, s) => el.shadowRoot.querySelector(s);
const type = (el, v) => { const i = q(el, "input"); i.value = v; i.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" })); };

test("registers element and customCards entry", () => {
  assert.ok(customElements.get("card-gate"));
  assert.ok(window.customCards.some((c) => c.type === "card-gate"));
});
test("rejects bad config", () => {
  const el = document.createElement("card-gate");
  assert.throws(() => el.setConfig(null));
  assert.throws(() => el.setConfig({ mode: "pin", card: { type: "tile" } }), /password/);
  assert.throws(() => el.setConfig({ mode: "pin", password: "1" }), /card/);
  assert.throws(() => el.setConfig({ mode: "pin", password: "1", card: {} }), /card/);
  assert.throws(() => el.setConfig({ mode: "x", card: { type: "tile" } }), /mode/);
  assert.throws(() => el.setConfig({ mode: "tap", relock_after: -1, card: { type: "tile" } }));
});
test("starts locked: inner card inert, veil shown, nothing clickable", async () => {
  const el = await make();
  assert.ok(q(el, ".root.locked"));
  assert.ok(q(el, ".inner").hasAttribute("inert"));
  assert.ok(q(el, ".inner-card"), "inner card is rendered under the veil");
  assert.ok(q(el, "button.veil"));
  assert.match(q(el, ".ttl").textContent, /Garage/);
  assert.equal(q(el, ".relock"), null);
});
test("password mode: wrong then right", async () => {
  const el = await make();
  q(el, "button.veil").click();
  assert.ok(q(el, "input"));
  type(el, "0000");
  assert.match(q(el, ".err").textContent, /Wrong password/);
  assert.ok(q(el, ".root.locked"));
  type(el, "1234");
  assert.ok(q(el, ".root.open"));
  assert.ok(!q(el, ".inner").hasAttribute("inert"));
  assert.ok(q(el, ".relock"));
});
test("numeric YAML password works", async () => {
  const el = await make({ ...base, password: 1234 });
  q(el, "button.veil").click(); type(el, "1234");
  assert.ok(q(el, ".root.open"));
});
test("lockout after max_attempts", async () => {
  const el = await make({ ...base, max_attempts: 2, lockout: 30 });
  q(el, "button.veil").click();
  type(el, "a"); type(el, "b");
  assert.match(q(el, ".err").textContent, /Too many tries/);
  assert.ok(q(el, "input").disabled);
  type(el, "1234"); // ignored while locked out
  assert.ok(q(el, ".root.locked"));
});
test("confirm mode needs two taps, cancel re-locks", async () => {
  const el = await make({ mode: "confirm", card: { type: "tile", entity: "light.a" } });
  assert.match(q(el, ".ttl").textContent, /Locked/);
  q(el, "button.veil").click();
  assert.ok(q(el, ".root.locked"));
  [...el.shadowRoot.querySelectorAll("button.b")].find((b) => b.textContent === "Cancel").click();
  assert.ok(q(el, "button.veil"));
  q(el, "button.veil").click();
  [...el.shadowRoot.querySelectorAll("button.b")].find((b) => b.textContent === "Unlock").click();
  assert.ok(q(el, ".root.open"));
});
test("tap mode unlocks on one tap; old option names map", async () => {
  const el = await make({ popup: "timeout", cards: [{ type: "tile", entity: "light.a" }] });
  q(el, "button.veil").click();
  assert.ok(q(el, ".root.open"));
  const el2 = await make({ popup: "password", password: "z", cards: [{ type: "tile", entity: "a.b" }] });
  assert.equal(el2._config.mode, "pin");
});
test("auto re-lock after relock_after seconds, activity resets it", async () => {
  const el = await make({ mode: "tap", relock_after: 0.12, card: { type: "tile", entity: "light.a" } });
  q(el, "button.veil").click();
  await tick(80);
  q(el, ".root").dispatchEvent(new dom.window.Event("pointerdown"));
  await tick(80);
  assert.ok(q(el, ".root.open"), "activity extended the timer");
  await tick(120);
  assert.ok(q(el, ".root.locked"));
});
test("relock_after 0 never re-locks; manual lock button works", async () => {
  const el = await make({ mode: "tap", relock_after: 0, card: { type: "tile", entity: "light.a" } });
  q(el, "button.veil").click();
  await tick(30);
  assert.ok(q(el, ".root.open"));
  q(el, ".relock").click();
  assert.ok(q(el, ".root.locked"));
});
test("inner card is built once and kept when locking/unlocking; hass is forwarded", async () => {
  created.length = 0;
  const el = await make({ mode: "tap", card: { type: "tile", entity: "light.a" } });
  const first = q(el, ".inner-card");
  q(el, "button.veil").click(); q(el, ".relock").click();
  assert.equal(q(el, ".inner-card"), first);
  assert.equal(created.length, 1);
  const h = { states: { x: 1 } };
  el.hass = h;
  assert.equal(first.hass, h);
});
test("several cards become a vertical stack", async () => {
  const el = await make({ mode: "tap", cards: [{ type: "tile", entity: "a.b" }, { type: "tile", entity: "c.d" }] });
  assert.equal(q(el, ".inner-card").cfg.type, "vertical-stack");
  assert.equal(q(el, ".inner-card").cfg.cards.length, 2);
});
test("an unknown inner card type shows an error, not a blank card", async () => {
  const el = await make({ mode: "tap", card: { type: "boom" } });
  assert.match(q(el, ".msg").textContent, /Custom element doesn't exist: boom/);
});
test("title and hint are escaped (text only)", async () => {
  const el = await make({ mode: "tap", title: "<img src=x onerror=alert(1)>", hint: "<b>hi</b>", card: { type: "tile", entity: "a.b" } });
  assert.equal(el.shadowRoot.querySelectorAll("img").length, 0);
  assert.equal(q(el, ".sub").textContent, "<b>hi</b>");
});
test("Escape in the password box cancels", async () => {
  const el = await make();
  q(el, "button.veil").click();
  q(el, "input").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  assert.ok(q(el, "button.veil"));
});
test("disconnect clears the timer; stub config and config form exist", async () => {
  const el = await make({ mode: "tap", relock_after: 5, card: { type: "tile", entity: "a.b" } });
  q(el, "button.veil").click();
  assert.ok(el._timer);
  el.remove();
  assert.equal(el._timer, null);
  const C = customElements.get("card-gate");
  assert.ok(C.getStubConfig().card.type);
  assert.ok(C.getConfigForm().schema.some((s) => s.name === "card"));
});
