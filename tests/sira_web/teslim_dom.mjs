export class SahteEl {
  constructor(etiket) {
    this.tagName = String(etiket).toUpperCase();
    this.cocuklar = [];
    this.metin = "";
    this.dataset = {};
    this.style = {};
    this.attrs = {};
    this.id = "";
    this.hidden = false;
    this.parentNode = null;
    const siniflar = new Set();
    this.classList = {
      add: (...s) => s.forEach((x) => siniflar.add(x)),
      remove: (...s) => s.forEach((x) => siniflar.delete(x)),
      toggle: (x, z) => ((z === undefined ? !siniflar.has(x) : z) ? siniflar.add(x) : siniflar.delete(x)),
      contains: (x) => siniflar.has(x),
    };
  }
  set className(v) {
    String(v || "").split(/\s+/).filter(Boolean).forEach((x) => this.classList.add(x));
  }
  get textContent() {
    return this.metin + this.cocuklar.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }
  set textContent(v) {
    this.cocuklar = [];
    this.metin = String(v);
  }
  append(...dugumler) {
    for (const d of dugumler) {
      if (d && typeof d === "object") {
        d.parentNode = this;
      }
      this.cocuklar.push(d);
    }
  }
  prepend(...dugumler) {
    this.cocuklar.unshift(...dugumler);
  }
  before() {}
  after() {}
  remove() {}
  replaceChildren(...dugumler) {
    this.cocuklar = [];
    this.metin = "";
    this.append(...dugumler);
  }
  setAttribute(a, v) {
    this.attrs[a] = String(v);
  }
  getAttribute(a) {
    return a in this.attrs ? this.attrs[a] : null;
  }
  removeAttribute(a) {
    delete this.attrs[a];
  }
  addEventListener(tur, fn) {
    this[tur] = fn;
  }
  removeEventListener() {}
  focus() {}
  contains() {
    return false;
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  /** Ağaçta kimliği olan öğe. */
  bul(id) {
    for (const c of this.cocuklar) {
      if (c && typeof c === "object") {
        if (c.id === id) {
          return c;
        }
        const ic = c.bul(id);
        if (ic) {
          return ic;
        }
      }
    }
    return null;
  }
}

globalThis.document = {
  createElement: (t) => new SahteEl(t),
  createTextNode: (t) => String(t),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null,
  addEventListener() {},
  documentElement: new SahteEl("html"),
};
