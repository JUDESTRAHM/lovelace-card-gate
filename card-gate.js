/*!
 * Card Gate for Home Assistant
 * MIT License. Independent implementation; no code from other cards.
 * Puts any dashboard card behind a cover that has to be unlocked first: a password, a confirm tap, or a plain tap.
 * This is a guard against accidental taps and curious kids or guests. It is NOT security: the password sits in the dashboard config.
 */
const CARD_VERSION = "1.0.0";
// Reserved for a future optional supporter tier. Nothing is gated today.
const PRO_ENABLED = false;

const MODES = ["pin", "confirm", "tap"];
const MODE_ALIAS = { password: "pin", timeout: "tap" };
const DEFAULTS = { mode: "pin", relock_after: 30, max_attempts: 5, lockout: 30 };
const LOCK_PATH = "M12 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6-9h-1V6a5 5 0 0 0-10 0v2H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2ZM9 6a3 3 0 0 1 6 0v2H9V6Z";
const OPEN_PATH = "M12 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6-9h-1V6a5 5 0 0 0-9.9-1H9a3 3 0 0 1 5.9.7V8H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2Z";
const SVG_NS = "http://www.w3.org/2000/svg";
function icon(path, size = 28) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("width", size);
  s.setAttribute("height", size);
  s.setAttribute("aria-hidden", "true");
  const p = document.createElementNS(SVG_NS, "path");
  p.setAttribute("d", path);
  p.setAttribute("fill", "currentColor");
  s.appendChild(p);
  return s;
}
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const CSS = `
:host{display:block}
.root{position:relative;min-height:64px;border-radius:var(--ha-card-border-radius,12px)}
.inner{display:block;transition:filter .2s}
.root.asking{min-height:120px}
.root.locked .inner{filter:blur(7px) saturate(.7);pointer-events:none;user-select:none}
.veil{position:absolute;inset:0;z-index:2;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;box-sizing:border-box;border-radius:inherit;background:rgba(0,0,0,.35);color:var(--primary-text-color,#212121);text-align:center;cursor:pointer;border:0;font:inherit;width:100%}
.veil .box{display:flex;flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 12px;padding:8px 14px;border-radius:14px;background:var(--card-background-color,#fff);color:var(--primary-text-color,#212121);box-shadow:0 2px 8px rgba(0,0,0,.35);max-width:90%}
.veil .ttl{font-weight:500}
.veil .txt{display:flex;flex-direction:column;align-items:flex-start;text-align:left;min-width:0}
.veil .sub{font-size:.85em;opacity:.7}
.veil .err{flex-basis:100%;font-size:.85em;color:var(--error-color,#db4437)}
.veil svg{color:var(--primary-color,#03a9f4)}
.row{display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap}
input{font:inherit;color:inherit;background:var(--secondary-background-color,#eee);border:1px solid var(--divider-color,#ccc);border-radius:10px;padding:8px 10px;min-height:40px;box-sizing:border-box;width:150px;text-align:center}
button.b{font:inherit;color:inherit;background:var(--secondary-background-color,#eee);border:1px solid var(--divider-color,#ccc);border-radius:10px;padding:8px 14px;min-height:40px;cursor:pointer}
button.b.go{background:var(--primary-color,#03a9f4);color:#fff;border-color:transparent}
button.b:disabled,input:disabled{opacity:.5;cursor:default}
button:focus-visible,input:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:2px}
.relock{position:absolute;top:6px;right:6px;z-index:2;width:34px;height:34px;padding:0;border-radius:50%;border:0;background:rgba(0,0,0,.45);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center}
.msg{padding:14px;color:var(--error-color,#db4437)}
`;

export class CardGate extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._locked = true;
    this._stage = "idle"; // idle | ask (pin or confirm prompt open)
    this._fails = 0;
    this._until = 0;
    this._error = "";
    this._timer = null;
    this._inner = null;
    this._built = 0;
  }
  setConfig(config) {
    if (!config || typeof config !== "object") throw new Error("Invalid configuration");
    const c = { ...DEFAULTS, ...config };
    if (c.popup !== undefined && config.mode === undefined) c.mode = c.popup; // old option name
    c.mode = MODE_ALIAS[c.mode] || c.mode;
    if (!MODES.includes(c.mode)) throw new Error("`mode` must be pin, confirm or tap");
    if (c.password === undefined && c.code !== undefined) c.password = c.code;
    if (c.mode === "pin" && (c.password === undefined || c.password === null || String(c.password) === "")) throw new Error("`password` is required for mode: pin");
    for (const k of ["relock_after", "lockout"]) if (!(Number(c[k]) >= 0)) throw new Error(`\`${k}\` must be 0 or more`);
    if (!(Number(c.max_attempts) >= 1)) throw new Error("`max_attempts` must be 1 or more");
    const cards = c.card ? [c.card] : Array.isArray(c.cards) ? c.cards : [];
    if (!cards.length || cards.some((x) => !x || typeof x !== "object" || !x.type)) throw new Error("Set `card` (or `cards`): a card config with a `type`");
    this._config = c;
    this._cardConfig = c.card ? c.card : cards.length === 1 ? cards[0] : { type: "vertical-stack", cards };
    this._locked = true;
    this._stage = "idle";
    this._fails = 0;
    this._until = 0;
    this._error = "";
    this._clearTimer();
    this._inner = null;
    this._innerError = null;
    this._buildInner();
    this._render();
  }
  set hass(hass) {
    this._hass = hass;
    if (this._inner) this._inner.hass = hass;
  }
  get hass() { return this._hass; }
  connectedCallback() { if (this._config && !this._locked) this._armTimer(); }
  disconnectedCallback() { this._clearTimer(); }
  getCardSize() { return this._inner && this._inner.getCardSize ? this._inner.getCardSize() : 3; }
  getGridOptions() { return { columns: 12, rows: "auto", min_columns: 3 }; }
  static getStubConfig() {
    return { mode: "confirm", title: "Garage", card: { type: "tile", entity: "cover.garage_door" } };
  }
  static getConfigForm() {
    return {
      schema: [
        { name: "title", selector: { text: {} } },
        { name: "mode", selector: { select: { mode: "dropdown", options: [{ value: "pin", label: "Password" }, { value: "confirm", label: "Confirm tap" }, { value: "tap", label: "Single tap" }] } } },
        { name: "password", selector: { text: { type: "password" } } },
        { name: "relock_after", selector: { number: { mode: "box", min: 0, unit_of_measurement: "s" } } },
        { name: "hint", selector: { text: {} } },
        { name: "card", selector: { object: {} } },
      ],
      computeLabel: (s) => (s.name || "").replace(/_/g, " "),
    };
  }

  async _buildInner() {
    const token = ++this._built;
    try {
      const helpers = await window.loadCardHelpers();
      const inner = helpers.createCardElement(this._cardConfig);
      if (token !== this._built) return;
      if (this._hass) inner.hass = this._hass;
      this._inner = inner;
      this._innerError = null;
    } catch (e) {
      if (token !== this._built) return;
      this._innerError = (e && e.message) || String(e);
    }
    this._render();
  }
  _clearTimer() { if (this._timer) { clearTimeout(this._timer); this._timer = null; } }
  _armTimer() {
    this._clearTimer();
    const s = Number(this._config.relock_after);
    if (s > 0 && !this._locked) this._timer = setTimeout(() => this.lock(), s * 1000);
  }
  lock() {
    this._clearTimer();
    this._locked = true;
    this._stage = "idle";
    this._error = "";
    this._render();
  }
  _unlock() {
    this._locked = false;
    this._stage = "idle";
    this._error = "";
    this._fails = 0;
    this._armTimer();
    this._render();
  }
  _tryPassword(value) {
    const now = Date.now();
    if (now < this._until) return;
    if (String(value) === String(this._config.password)) return this._unlock();
    this._fails += 1;
    if (this._fails >= Number(this._config.max_attempts)) {
      this._until = now + Number(this._config.lockout) * 1000;
      this._fails = 0;
      this._error = `Too many tries. Wait ${this._config.lockout} s.`;
      setTimeout(() => { if (this._locked) { this._error = ""; this._render(); } }, Number(this._config.lockout) * 1000);
    } else {
      this._error = "Wrong password";
    }
    this._render();
  }
  _onVeil() {
    if (this._config.mode === "tap") return this._unlock();
    this._stage = "ask";
    this._error = "";
    this._render();
  }
  _renderVeil() {
    const c = this._config;
    const label = c.title || "Locked";
    if (this._stage === "idle") {
      const b = el("button", "veil");
      b.type = "button";
      b.setAttribute("aria-label", `${label}. Tap to unlock`);
      const box = el("div", "box");
      box.appendChild(icon(LOCK_PATH));
      const txt = el("div", "txt");
      txt.appendChild(el("div", "ttl", label));
      txt.appendChild(el("div", "sub", c.hint || (c.mode === "tap" ? "Tap to unlock" : c.mode === "pin" ? "Enter password to unlock" : "Tap, then confirm")));
      box.appendChild(txt);
      b.appendChild(box);
      b.addEventListener("click", () => this._onVeil());
      return b;
    }
    const v = el("div", "veil");
    v.style.cursor = "default";
    const box = el("div", "box");
    box.appendChild(icon(LOCK_PATH, 24));
    box.appendChild(el("div", "ttl", label));
    const row = el("div", "row");
    const locked = Date.now() < this._until;
    if (c.mode === "pin") {
      const inp = el("input");
      inp.type = "password";
      inp.autocomplete = "off";
      inp.setAttribute("aria-label", "Password");
      inp.disabled = locked;
      const go = el("button", "b go", "Unlock");
      go.type = "button";
      go.disabled = locked;
      const submit = () => this._tryPassword(inp.value);
      go.addEventListener("click", submit);
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); else if (e.key === "Escape") this.lock(); });
      row.append(inp, go);
      this._focus = inp;
    } else {
      const go = el("button", "b go", "Unlock");
      go.type = "button";
      go.addEventListener("click", () => this._unlock());
      row.appendChild(go);
      this._focus = go;
    }
    const cancel = el("button", "b", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => this.lock());
    row.appendChild(cancel);
    box.appendChild(row);
    if (this._error) { const e = el("div", "err", this._error); e.setAttribute("role", "alert"); box.appendChild(e); }
    v.appendChild(box);
    return v;
  }
  _render() {
    const root = this.shadowRoot;
    root.replaceChildren();
    const style = document.createElement("style");
    style.textContent = CSS;
    root.appendChild(style);
    if (!this._config) return;
    if (this._innerError) { root.appendChild(el("div", "msg", `Could not create the card: ${this._innerError}`)); return; }
    const wrap = el("div", `root ${this._locked ? "locked" : "open"}${this._locked && this._stage === "ask" ? " asking" : ""}`);
    const inner = el("div", "inner");
    if (this._inner) inner.appendChild(this._inner);
    if (this._locked) inner.setAttribute("inert", "");
    wrap.appendChild(inner);
    if (this._locked) {
      wrap.appendChild(this._renderVeil());
    } else {
      const r = el("button", "relock");
      r.type = "button";
      r.setAttribute("aria-label", "Lock again");
      r.title = "Lock again";
      r.appendChild(icon(OPEN_PATH, 18));
      r.addEventListener("click", () => this.lock());
      wrap.appendChild(r);
      // Activity inside the open card pushes the re-lock back.
      for (const ev of ["pointerdown", "keydown"]) wrap.addEventListener(ev, () => this._armTimer(), true);
    }
    root.appendChild(wrap);
    if (this._stage === "ask" && this._focus) {
      const f = this._focus; this._focus = null;
      f.focus && f.focus();
    }
  }
}

if (typeof customElements !== "undefined") {
  if (!customElements.get("card-gate")) customElements.define("card-gate", CardGate);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "card-gate")) {
    window.customCards.push({ type: "card-gate", name: "Card Gate", description: "Put any card behind a password, a confirm tap or a single tap. Guards against accidental taps; not security.", preview: false });
  }
  console.info(`%c CARD-GATE %c v${CARD_VERSION} `, "color:white;background:#03a9f4;font-weight:700", "color:#03a9f4;background:white");
}
