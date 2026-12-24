// The phone's Bag app: what you bought and have not used yet. Eat or use the consumables, admire the keepsakes, throw things away.
export interface BagRow {
  key: string;
  name: string;
  qty: number;
  kind: 'use' | 'keep';
  effect: string;
  shop: string;
  sell?: number;
  /** Can be given to another player. */
  giftable?: boolean;
}
export interface GiftWaiting {
  id: number;
  from: string;
  name: string;
}
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
export class BagApp {
  readonly root = el('div', 'p-page');
  onUse: (key: string) => string = () => '';
  onDrop: (key: string) => void = () => undefined;
  onSell: (key: string) => string = () => '';
  /** Give one to the player with this phone number; returns a message. */
  onGift: (key: string, phone: string) => string = () => '';
  onAccept: (id: number) => void = () => undefined;
  private waiting: GiftWaiting[] = [];
  private giftFor = '';
  private capacity = 60;
  setGifts(g: GiftWaiting[]): void {
    this.waiting = g;
    this.key = '';
    this.setRows(this.rows, this.capacity);
  }
  note(msg: string): void {
    this.msg = msg;
    this.key = '';
    this.setRows(this.rows, this.capacity);
  }
  private msg = '';
  private rows: BagRow[] = [];
  private key = '';

  setRows(rows: BagRow[], capacity: number): void {
    this.rows = rows;
    this.capacity = capacity;
    const key = JSON.stringify([rows, this.msg, capacity, this.waiting, this.giftFor]);
    if (key === this.key) return;
    this.key = key;
    const r = this.root;
    r.replaceChildren();
    const n = rows.reduce((s, x) => s + x.qty, 0);
    r.append(el('div', 'p-empty', n ? `${n} of ${capacity} items` : 'Your bag is empty. Things you buy in shops end up here.'));
    if (this.msg) r.append(el('div', 'p-empty', this.msg));
    if (this.waiting.length) {
      r.append(el('b', '', 'Presents waiting'));
      for (const g of this.waiting) {
        const row = el('div', 'row');
        row.append(el('span', '', `${g.name}  ·  from ${g.from}`));
        const ab = el('button', '', 'Accept');
        ab.dataset.bag = `accept:${g.id}`;
        ab.onclick = () => this.onAccept(g.id);
        row.append(ab);
        r.append(row);
      }
    }
    for (const group of [['use', 'Use or eat'], ['keep', 'Keepsakes']] as const) {
      const list = rows.filter((x) => x.kind === group[0]);
      if (!list.length) continue;
      r.append(el('b', '', group[1]));
      for (const it of list) {
        const row = el('div', 'row');
        row.append(el('span', '', `${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''}  ·  ${it.effect}  ·  from ${it.shop}`));
        if (it.kind === 'use') {
          const b = el('button', '', 'Use');
          b.dataset.bag = `use:${it.key}`;
          b.onclick = () => {
            this.msg = this.onUse(it.key);
            this.key = '';
            this.setRows(this.rows, capacity);
          };
          row.append(b);
        }
        if (it.sell) {
          const sb = el('button', '', `Sell $${it.sell}`);
          sb.dataset.bag = `sell:${it.key}`;
          sb.onclick = () => {
            this.msg = this.onSell(it.key);
            this.key = '';
            this.setRows(this.rows, capacity);
          };
          row.append(sb);
        }
        if (it.giftable) {
          const gb = el('button', '', 'Gift');
          gb.dataset.bag = `gift:${it.key}`;
          gb.onclick = () => {
            this.giftFor = this.giftFor === it.key ? '' : it.key;
            this.key = '';
            this.setRows(this.rows, capacity);
          };
          row.append(gb);
        }
        const d = el('button', '', 'Drop');
        d.dataset.bag = `drop:${it.key}`;
        d.onclick = () => {
          this.onDrop(it.key);
          this.msg = `Dropped ${it.name}.`;
        };
        row.append(d);
        r.append(row);
        if (this.giftFor === it.key) {
          const g = el('div', 'row');
          const inp = el('input');
          inp.placeholder = "Friend's phone number";
          inp.dataset.bag = 'giftTo';
          const send = el('button', '', 'Send gift');
          send.dataset.bag = `send:${it.key}`;
          send.onclick = () => {
            this.msg = this.onGift(it.key, inp.value.trim());
            this.giftFor = '';
            this.key = '';
            this.setRows(this.rows, capacity);
          };
          g.append(inp, send);
          r.append(g);
        }
      }
    }
  }
}
