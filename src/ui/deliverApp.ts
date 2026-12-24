// The phone's Deliver app: pick a restaurant that is open, build an order, choose a courier tip, watch it cook and ride to your door.
// The phone gives it a model every half second; it keeps its own screen state (which restaurant, the cart, the tip).
export interface DeliverOffer {
  id: string;
  name: string;
  price: number;
  course: string;
}
export interface DeliverPlace {
  bid: string;
  name: string;
  cuisine: string;
  open: boolean;
  opens: string;
  fee: number;
  eta: number;
  offers: DeliverOffer[];
}
export interface DeliverOrderView {
  id: number;
  name: string;
  items: string[];
  stage: 'cooking' | 'ontheway' | 'arrived';
  left: number;
  pct: number;
  courier: string;
}
export interface DeliverModel {
  money: number;
  /** Why you cannot order (no home yet), or null. */
  blocked: string | null;
  home: string;
  hour: string;
  places: DeliverPlace[];
  orders: DeliverOrderView[];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const usd = (n: number): string => `$${(Math.round(n * 100) / 100).toFixed(2)}`;

export class DeliverApp {
  readonly root = el('div', 'p-page');
  /** Place an order: restaurant, the item ids (repeats = quantity) and the tip percent. Returns a message. */
  onOrder: (bid: string, ids: string[], tipPct: number) => string = () => '';
  private tab: 'browse' | 'orders' = 'browse';
  private bid = '';
  private cart: Record<string, number> = {};
  private tip = 15;
  private msg = '';
  private model: DeliverModel | null = null;
  private key = '';

  setModel(m: DeliverModel): void {
    this.model = m;
    // re-render when anything that matters changed (progress bars move every update, so orders always redraw)
    const key = JSON.stringify([this.tab, this.bid, this.cart, this.tip, this.msg, Math.floor(m.money), m.blocked, m.places.map((p) => p.open), this.tab === 'orders' ? m.orders.map((o) => [o.id, o.stage, o.left]) : m.orders.length]);
    if (key === this.key) return;
    this.key = key;
    this.render();
  }

  private refresh(): void {
    this.key = '';
    if (this.model) this.setModel(this.model);
  }

  private render(): void {
    const m = this.model;
    if (!m) return;
    const r = this.root;
    r.replaceChildren();
    const tabs = el('div', 'row');
    for (const [id, label] of [['browse', 'Restaurants'], ['orders', `Orders${m.orders.length ? ` (${m.orders.length})` : ''}`]] as const) {
      const b = el('button', '', label);
      if (this.tab === id) b.style.opacity = '1';
      else b.style.opacity = '.55';
      b.addEventListener('click', () => {
        this.tab = id;
        this.msg = '';
        this.refresh();
      });
      tabs.append(b);
    }
    r.append(tabs, el('div', 'p-empty', m.blocked ? m.blocked : `Delivering to ${m.home} · ${m.hour}`));
    if (this.msg) r.append(el('div', 'p-card', this.msg));
    if (this.tab === 'orders') return this.renderOrders(m);
    if (this.bid) return this.renderMenu(m);
    const sorted = [...m.places].sort((a, b) => Number(b.open) - Number(a.open) || a.eta - b.eta);
    for (const p of sorted) {
      const card = el('div', 'p-card');
      const row = el('div', 'row');
      const label = el('span', '', p.name);
      label.append(el('div', 'm', `${p.cuisine} · ${p.open ? `about ${Math.round(p.eta)} s · fee ${usd(p.fee)}` : `closed, opens ${p.opens}`}`));
      const b = el('button', '', p.open ? 'Order' : 'Closed');
      b.disabled = !p.open || !!m.blocked;
      b.addEventListener('click', () => {
        this.bid = p.bid;
        this.cart = {};
        this.msg = '';
        this.refresh();
      });
      row.append(label, b);
      card.append(row);
      r.append(card);
    }
  }

  private renderMenu(m: DeliverModel): void {
    const r = this.root;
    const p = m.places.find((x) => x.bid === this.bid);
    if (!p) {
      this.bid = '';
      return this.render();
    }
    const back = el('button', '', '‹ All restaurants');
    back.addEventListener('click', () => {
      this.bid = '';
      this.refresh();
    });
    r.append(back, el('h3', '', p.name));
    const card = el('div', 'p-card');
    for (const o of p.offers) {
      const row = el('div', 'row');
      const label = el('span', '', o.name);
      label.append(el('span', 'm', `  ${usd(o.price)}`));
      const q = this.cart[o.id] ?? 0;
      const box = el('span');
      const minus = el('button', '', '−');
      minus.disabled = q === 0;
      minus.addEventListener('click', () => {
        this.cart[o.id] = Math.max(0, q - 1);
        this.refresh();
      });
      const plus = el('button', '', '+');
      plus.disabled = q >= 4;
      plus.addEventListener('click', () => {
        this.cart[o.id] = q + 1;
        this.refresh();
      });
      box.append(minus, el('span', '', ` ${q} `), plus);
      row.append(label, box);
      card.append(row);
    }
    r.append(card);
    const ids = Object.entries(this.cart).flatMap(([id, q]) => Array<string>(q).fill(id));
    const sub = ids.reduce((s, id) => s + (p.offers.find((o) => o.id === id)?.price ?? 0), 0);
    const tipRow = el('div', 'row');
    tipRow.append(el('span', '', 'Courier tip'));
    const tips = el('span');
    for (const t of [0, 10, 15, 20]) {
      const b = el('button', '', `${t}%`);
      b.style.opacity = this.tip === t ? '1' : '.5';
      b.addEventListener('click', () => {
        this.tip = t;
        this.refresh();
      });
      tips.append(b);
    }
    tipRow.append(tips);
    const tip = Math.round(sub * this.tip) / 100;
    const total = sub + p.fee + tip;
    const sum = el('div', 'p-card');
    sum.append(tipRow, el('div', 'row', `Food ${usd(sub)} · delivery ${usd(p.fee)} · tip ${usd(tip)}`), el('div', 'row', `Total ${usd(total)}`));
    const go = el('button', '', ids.length ? `Place order · ${usd(total)}` : 'Add something first');
    go.disabled = !ids.length || m.money < total || !p.open;
    go.addEventListener('click', () => {
      this.msg = this.onOrder(p.bid, ids, this.tip);
      this.cart = {};
      this.bid = '';
      this.tab = 'orders';
      this.refresh();
    });
    r.append(sum, go);
  }

  private renderOrders(m: DeliverModel): void {
    const r = this.root;
    if (!m.orders.length) return void r.append(el('div', 'p-empty', 'Nothing on the way. Hungry?'));
    for (const o of m.orders) {
      const card = el('div', 'p-card');
      card.append(el('div', '', o.name), el('div', 'm', o.items.join(', ')));
      const status = o.stage === 'cooking' ? `Cooking… ${o.left} s` : o.stage === 'ontheway' ? `${o.courier} is on the way · ${o.left} s` : `Delivered: ${o.courier} left it at your door. Go and get it!`;
      card.append(el('div', '', status));
      const bar = el('div', 'p-bar');
      const fill = el('i');
      fill.style.width = `${Math.round(o.pct * 100)}%`;
      bar.append(fill);
      card.append(bar);
      r.append(card);
    }
  }
}
