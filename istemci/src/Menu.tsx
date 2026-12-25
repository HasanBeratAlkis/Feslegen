import {
  useState,
  useEffect,
  useContext,
  createContext,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router";
import {
  Plus,
  Minus,
  ShoppingBag,
  Search,
  Utensils,
  ArrowRight,
  Salad,
  Pizza,
  IceCreamBowl,
  GlassWater,
  Soup,
  LayoutGrid,
  ArrowLeft,
} from "lucide-react";
import {
  api,
  useLoad,
  useUser,
  useAction,
  money,
  type Category,
  type Product,
  type Order,
} from "./api";
type Line = { product: Product; qty: number };
type Cart = {
  lines: Line[];
  count: number;
  total: number;
  add: (p: Product, n: number) => void;
  clear: () => void;
  menu?: Category[];
  error?: string;
  reload: () => void;
  busy: boolean;
  checkout: () => Promise<void>;
  message: string;
};
const Context = createContext<Cart | null>(null);
export const useCart = () => useContext(Context)!;
const key = "feslegen-sepet";
function read(): Record<number, number> {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "{}");
    if (
      v &&
      typeof v === "object" &&
      !Array.isArray(v) &&
      Object.values(v).every(
        (n) => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 99,
      )
    )
      return v;
  } catch {}
  return {};
}
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, set] = useState(read);
  const { data: menu, error, reload } = useLoad<Category[]>("menu");
  const action = useAction(),
    go = useNavigate();
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(items));
  }, [items]);
  const lines = (menu || [])
    .flatMap((c) => c.urunler)
    .filter((p) => items[p.id])
    .map((product) => ({ product, qty: items[product.id] }));
  const total = lines.reduce((sum, l) => sum + l.qty * l.product.fiyatKurus, 0);
  const count = lines.reduce((sum, l) => sum + l.qty, 0);
  function add(p: Product, n: number) {
    if (action.busy || (!p.mevcut && n > 0)) return;
    action.fail("");
    set((old) => {
      const next = { ...old },
        q = (next[p.id] || 0) + n;
      if (q <= 0) delete next[p.id];
      else next[p.id] = Math.min(q, 99);
      return next;
    });
  }
  function clear() {
    set({});
    action.fail("");
  }
  async function checkout() {
    await action.run(async () => {
      try {
        const order = await api<Order>("siparisler", "POST");
        for (const l of lines)
          await api("siparisler/" + order.id + "/kalemler", "POST", {
            urunId: l.product.id,
            adet: l.qty,
          });
        await api("siparisler/" + order.id + "/onayla", "POST");
        clear();
        go("/siparislerim");
      } catch (e) {
        reload();
        throw e;
      }
    });
  }
  return (
    <Context.Provider
      value={{
        lines,
        count,
        total,
        add,
        clear,
        menu,
        error,
        reload,
        busy: action.busy,
        checkout,
        message: action.error,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function Photo({ product: p }: { product: Product }) {
  const n = p.gorsel - 1;
  return (
    <div className="photo" aria-hidden="true">
      {n >= 0 ? (
        <div
          style={{
            backgroundPosition:
              (n % 3) * 50 + "% " + Math.floor(n / 3) * 50 + "%",
          }}
        />
      ) : (
        <Utensils />
      )}
    </div>
  );
}
function Counter({ p, qty }: { p: Product; qty: number }) {
  const { add, busy, count, lines } = useCart();
  return (
    <div className={"counter " + (qty ? "filled" : "")}>
      {qty > 0 && (
        <>
          <button
            disabled={busy}
            title={p.ad + " azalt"}
            onClick={() => add(p, -1)}
          >
            <Minus />
          </button>
          <b>{qty}</b>
        </>
      )}
      <button
        title={p.ad + " ekle"}
        disabled={
          busy || !p.mevcut || qty >= 99 || (!qty && lines.length >= 30)
        }
        onClick={() => add(p, 1)}
      >
        <Plus />
      </button>
    </div>
  );
}
export function Menu() {
  const { menu, error, lines } = useCart();
  const [category, choose] = useState(0),
    [query, search] = useState("");
  if (!menu) return <p role="status">{error || "Menü hazırlanıyor…"}</p>;
  const products = menu
    .filter((c) => !category || c.id === category)
    .flatMap((c) => c.urunler)
    .filter((p) =>
      (p.ad + " " + p.aciklama)
        .toLocaleLowerCase("tr")
        .includes(query.trim().toLocaleLowerCase("tr")),
    );
  return (
    <>
      <div className="between lead">
        <div>
          <small>İTALYAN MUTFAĞI</small>
          <h1>Menümüz</h1>
        </div>
        <label className="search">
          <Search />
          <input
            type="search"
            placeholder="Menüde ara"
            aria-label="Menüde ara"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      <div className="layout">
        <div>
          <div className="chips">
            {[{ id: 0, ad: "Tümü" }, ...menu].map((c, i) => {
              const Icon =
                [LayoutGrid, Pizza, Soup, Salad, IceCreamBowl, GlassWater][i] ||
                Utensils;
              return (
                <button
                  key={c.id}
                  aria-pressed={category === c.id}
                  onClick={() => choose(c.id)}
                >
                  <Icon />
                  {c.ad}
                </button>
              );
            })}
          </div>
          <div className="products">
            {products.map((p) => (
              <article key={p.id} className={p.mevcut ? "" : "sold"}>
                <Photo product={p} />
                <section>
                  <h3>{p.ad}</h3>
                  <p>{p.aciklama}</p>
                  <div className="between">
                    <strong>{money(p.fiyatKurus)}</strong>
                    {p.mevcut ? (
                      <Counter
                        p={p}
                        qty={lines.find((l) => l.product.id === p.id)?.qty || 0}
                      />
                    ) : (
                      <b>Tükendi</b>
                    )}
                  </div>
                </section>
              </article>
            ))}
          </div>
          {!products.length && <p>Bu aramayla eşleşen ürün yok.</p>}
        </div>
        <Basket />
      </div>
    </>
  );
}
export function Basket({ full = false }: { full?: boolean }) {
  const { lines, count, total, clear, menu, error, busy, checkout, message } =
    useCart();
  const user = useUser();
  if (!menu) return <p>{error || "Yükleniyor…"}</p>;
  return (
    <div className={full ? "narrow" : "sticky"}>
      {full && (
        <Link to="/">
          <ArrowLeft />
          Menüye dön
        </Link>
      )}
      <aside>
        <div className="between">
          <h2>
            <ShoppingBag />
            Sepetim
          </h2>
          {count > 0 && (
            <button className="text" disabled={busy} onClick={clear}>
              Temizle
            </button>
          )}
        </div>
        {!count ? (
          <div className="empty">
            <div>
              <ShoppingBag />
            </div>
            <h3>Sepetin henüz boş</h3>
            <p>
              Menüden beğendiğin lezzetleri
              <br /> + ile ekleyebilirsin.
            </p>
            {full && <Link to="/">Menüyü keşfet</Link>}
          </div>
        ) : (
          lines.map(({ product: p, qty }) => (
            <div key={p.id} className="cartline">
              <div className="between">
                <b>{p.ad}</b>
                <b>{money(qty * p.fiyatKurus)}</b>
              </div>
              <div className="between">
                <span>{p.mevcut ? money(p.fiyatKurus) : "Tükendi"}</span>
                <Counter p={p} qty={qty} />
              </div>
            </div>
          ))
        )}
        <div className="total between">
          Toplam <strong>{money(total)}</strong>
        </div>
        {message && <p role="alert">{message}</p>}
        {lines.some((l) => !l.product.mevcut) && (
          <p role="alert">Tükenen ürünleri sepetten çıkarın.</p>
        )}
        {!full ? (
          count ? (
            <Link className="primary" to="/sepet">
              Sepete git <ArrowRight />
            </Link>
          ) : (
            <button className="primary" disabled>
              Sepete git <ArrowRight />
            </button>
          )
        ) : user ? (
          <button
            className="primary"
            disabled={busy || !count || lines.some((l) => !l.product.mevcut)}
            onClick={checkout}
          >
            {busy ? "Gönderiliyor…" : "Siparişi ver"}
          </button>
        ) : (
          <Link className="primary" to="/giris?don=sepet">
            Sipariş için giriş yap
          </Link>
        )}
      </aside>
    </div>
  );
}
