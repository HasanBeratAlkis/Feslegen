import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router";
import { Clock3, CalendarDays, Plus, X, Users, ChefHat } from "lucide-react";
import {
  api,
  day,
  money,
  useLoad,
  useAction,
  useUser,
  type Product,
  type Table,
  type Order,
  type Booking,
  type Report,
} from "./api";
import { useCart, Photo } from "./Menu";

const labels: Record<string, string> = {
  alindi: "Alındı",
  hazirlaniyor: "Hazırlanıyor",
  hazir: "Hazır",
  teslim: "Teslim edildi",
  iptal: "İptal edildi",
  aktif: "Aktif",
};
const next: Record<string, string> = {
  alindi: "hazirlaniyor",
  hazirlaniyor: "hazir",
  hazir: "teslim",
};
const actions: Record<string, string> = {
  alindi: "Hazırlamaya başla",
  hazirlaniyor: "Hazır olarak işaretle",
  hazir: "Teslim et",
};
function Status({ error, rows }: { error?: string; rows?: unknown[] }) {
  if (error) return <p role="alert">{error}</p>;
  if (!rows) return <p>Yükleniyor…</p>;
  if (!rows.length) return <p>Gösterilecek kayıt yok.</p>;
  return null;
}
export function Orders({ kitchen = false }: { kitchen?: boolean }) {
  const [page, set] = useState(1);
  const list = useLoad<Order[]>(
    kitchen ? "siparisler/aktif" : "siparisler/benim?sayfa=" + page,
    10000,
  );
  const { run, error, busy } = useAction();
  function change(o: Order) {
    if (!kitchen && !confirm("Sipariş iptal edilsin mi?")) return;
    run(async () => {
      try {
        await api("siparisler/" + o.id + "/durum", "PATCH", {
          durum: kitchen ? next[o.durum] : "iptal",
        });
      } finally {
        list.reload();
      }
    });
  }
  return (
    <>
      <div className="between lead">
        <h1>{kitchen ? "Mutfak" : "Siparişlerim"}</h1>
        <span>
          <Clock3 />
          10 saniyede bir yenilenir
        </span>
      </div>
      <Status error={error || list.error} rows={list.data} />
      <div className="grid">
        {list.data?.map((o) => (
          <section key={o.id} className="panel">
            <div className="between">
              <h3>Sipariş #{o.id}</h3>
              <span className={"badge " + o.durum}>{labels[o.durum]}</span>
            </div>
            <p>{new Date(o.zaman).toLocaleString("tr-TR")}</p>
            {o.kalemler.map((i) => (
              <div className="between" key={i.id}>
                <div>
                  {i.ad} × {i.adet}
                </div>
                <b>{money(i.adet * i.birimKurus)}</b>
              </div>
            ))}
            <div className="total between">
              Toplam <b>{money(o.toplamKurus)}</b>
            </div>
            {(kitchen || o.durum === "alindi") && (
              <button
                className={kitchen ? "primary" : ""}
                disabled={busy}
                onClick={() => change(o)}
              >
                {kitchen ? actions[o.durum] : "Siparişi iptal et"}
              </button>
            )}
          </section>
        ))}
      </div>
      {!kitchen && (page > 1 || list.data?.length === 10) && (
        <div className="between">
          <button disabled={page === 1} onClick={() => set(page - 1)}>
            Önceki
          </button>
          {page}. sayfa
          <button
            disabled={list.data?.length !== 10}
            onClick={() => set(page + 1)}
          >
            Sonraki
          </button>
        </div>
      )}
    </>
  );
}

export function Reservations() {
  const user = useUser(),
    go = useNavigate(),
    action = useAction();
  const [date, setDate] = useState(
      sessionStorage.getItem("masa-tarih") || day(),
    ),
    [slot, setSlot] = useState(sessionStorage.getItem("masa-saat") || "19:00"),
    [size, setSize] = useState(sessionStorage.getItem("masa-kisi") || "2");
  useEffect(() => {
    sessionStorage.setItem("masa-tarih", date);
    sessionStorage.setItem("masa-saat", slot);
    sessionStorage.setItem("masa-kisi", size);
  }, [date, slot, size]);
  const tables = useLoad<Table[]>(
    date && +size >= 1 && +size <= 30
      ? "masalar/musait?tarih=" + date + "&saatDilimi=" + slot + "&kisi=" + size
      : "",
  );
  function book(t: Table) {
    action.run(async () => {
      try {
        await api("rezervasyonlar", "POST", {
          masaId: t.id,
          tarih: date,
          saatDilimi: slot,
          kisiSayisi: +size,
        });
        go("/rezervasyonlarim");
      } catch (e) {
        tables.reload();
        throw e;
      }
    });
  }
  return (
    <>
      <div className="lead">
        <small>REZERVASYON</small>
        <h1>Masa ayırt</h1>
      </div>
      <div className="panel filters">
        <label>
          Tarih
          <input
            type="date"
            min={day()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Saat
          <select value={slot} onChange={(e) => setSlot(e.target.value)}>
            {["12:00", "13:30", "19:00", "20:30"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Kişi sayısı
          <input
            type="number"
            min="1"
            max="30"
            value={size}
            onChange={(e) => setSize(e.target.value)}
          />
        </label>
      </div>
      {!user && (
        <Link to="/giris?don=rezervasyon">
          Masa ayırtmak için giriş yap <CalendarDays />
        </Link>
      )}
      {!date || !size || +size > 30 || +size < 1 ? (
        <p>Bir tarih ve 1–30 arasında kişi sayısı seçin.</p>
      ) : (
        <Status rows={tables.data} error={action.error || tables.error} />
      )}
      <div className="grid">
        {tables.data?.map((t) => (
          <section key={t.id} className="panel">
            <h2>
              {t.bolum} · Masa {t.no}
            </h2>
            <span>
              <Users />
              {t.kapasite} kişilik
            </span>
            <button
              disabled={!user || action.busy}
              className="primary"
              onClick={() => book(t)}
            >
              Ayırt
            </button>
          </section>
        ))}
      </div>
    </>
  );
}

export function Bookings({ staff = false }: { staff?: boolean }) {
  const [date, setDate] = useState(day());
  const list = useLoad<Booking[]>(
    staff ? "rezervasyonlar?tarih=" + date : "rezervasyonlar/benim",
    staff ? 10000 : 0,
  );
  const { busy, run, error } = useAction();
  function cancel(b: Booking) {
    if (confirm("Rezervasyon iptal edilsin mi?"))
      run(async () => {
        await api("rezervasyonlar/" + b.id, "DELETE");
        list.reload();
      });
  }
  return (
    <>
      <div className="between lead">
        <h1>{staff ? "Rezervasyonlar" : "Rezervasyonlarım"}</h1>
        {staff && (
          <input
            aria-label="Tarih"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        )}
      </div>
      <Status rows={list.data} error={error || list.error} />
      <div className="grid">
        {list.data?.map((b) => (
          <section key={b.id} className="panel">
            <div className="between">
              <h3>
                {b.masa.bolum} · Masa {b.masa.no}
              </h3>
              <span className={"badge " + b.durum}>{labels[b.durum]}</span>
            </div>
            <span>
              <CalendarDays />
              {new Date(b.tarih + "T12:00").toLocaleDateString("tr-TR")} ·{" "}
              {b.saatDilimi}
            </span>
            <span>
              <Users />
              {b.kisiSayisi} kişi {staff && "· " + b.musteri.kullaniciAdi}
            </span>
            {!staff && b.durum === "aktif" && (
              <button disabled={busy} onClick={() => cancel(b)}>
                Rezervasyonu iptal et
              </button>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

function ProductForm({
  current: p,
  close,
}: {
  current?: Product;
  close: () => void;
}) {
  const { menu, reload } = useCart(),
    { error, busy, run } = useAction();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const [name, setName] = useState(p?.ad || ""),
    [desc, setDesc] = useState(p?.aciklama || ""),
    [price, setPrice] = useState(
      p ? String(p.fiyatKurus / 100).replace(".", ",") : "",
    ),
    [category, setCat] = useState(p?.kategoriId || menu![0].id),
    [photo, setPhoto] = useState(p?.gorsel || 0);
  function save() {
    run(async () => {
      if (
        !/^\d+([,.]\d{1,2})?$/.test(price) ||
        Number(price.replace(",", ".")) <= 0
      )
        throw Error("Geçerli bir fiyat girin.");
      await api(p ? "urunler/" + p.id : "urunler", p ? "PUT" : "POST", {
        ad: name.trim(),
        aciklama: desc.trim(),
        kategoriId: category,
        gorsel: photo,
        fiyatKurus: Math.round(Number(price.replace(",", ".")) * 100),
        mevcut: p?.mevcut ?? true,
      });
      reload();
      close();
    });
  }
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="between">
        <h2>{p ? "Ürün düzenle" : "Yeni ürün"}</h2>
        <button className="text" title="Kapat" onClick={close}>
          <X />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <label>
          Ürün adı
          <input
            required
            maxLength={70}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Açıklama
          <textarea
            maxLength={240}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
          />
        </label>
        <label>
          Fiyat (₺)
          <input
            inputMode="decimal"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </label>
        <label>
          Kategori
          <select value={category} onChange={(e) => setCat(+e.target.value)}>
            {menu?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.ad}
              </option>
            ))}
          </select>
        </label>
        <label>
          Görsel
          <select value={photo} onChange={(e) => setPhoto(+e.target.value)}>
            {[
              "Simge",
              "Margherita",
              "Funghi",
              "Diavola",
              "Pesto",
              "Penne",
              "Fettuccine",
              "Caprese",
              "Tiramisu",
              "Limonata",
            ].map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy}>
          Kaydet
        </button>
      </form>
    </dialog>
  );
}
export function Manage() {
  const { menu, error, reload } = useCart(),
    action = useAction();
  const [edit, set] = useState<Product | null | undefined>();
  function toggle(p: Product) {
    action.run(async () => {
      await api("urunler/" + p.id + "/mevcut", "PATCH", { mevcut: !p.mevcut });
      reload();
    });
  }
  return (
    <>
      <div className="between lead">
        <h1>Ürünler</h1>
        <button
          className="primary"
          disabled={!menu?.length}
          onClick={() => set(null)}
        >
          <Plus />
          Ürün ekle
        </button>
      </div>
      <Status rows={menu} error={action.error || error} />
      {edit !== undefined && (
        <ProductForm current={edit || undefined} close={() => set(undefined)} />
      )}
      {menu
        ?.flatMap((c) => c.urunler)
        .map((p) => (
          <div key={p.id} className="row">
            <Photo product={p} />
            <div>
              <h3>{p.ad}</h3>
              <b>{money(p.fiyatKurus)}</b>
            </div>
            <button disabled={action.busy} onClick={() => toggle(p)}>
              {p.mevcut ? "Tükendi işaretle" : "Satışa aç"}
            </button>
            <button onClick={() => set(p)}>Düzenle</button>
          </div>
        ))}
    </>
  );
}
export function Tables() {
  const list = useLoad<Table[]>("masalar"),
    act = useAction();
  const [no, n] = useState(""),
    [cap, c] = useState("4"),
    [area, a] = useState("Salon");
  return (
    <>
      <h1>Masalar</h1>
      <form
        className="filters panel"
        onSubmit={(e) => {
          e.preventDefault();
          act.run(async () => {
            await api("masalar", "POST", {
              no: +no,
              kapasite: +cap,
              bolum: area.trim(),
            });
            list.reload();
            n("");
          });
        }}
      >
        <label>
          Masa no
          <input
            required
            type="number"
            min={1}
            max={999}
            value={no}
            onChange={(e) => n(e.target.value)}
          />
        </label>
        <label>
          Kapasite
          <input
            required
            type="number"
            min={1}
            max={30}
            value={cap}
            onChange={(e) => c(e.target.value)}
          />
        </label>
        <label>
          Bölüm
          <input
            required
            value={area}
            maxLength={70}
            onChange={(e) => a(e.target.value)}
          />
        </label>
        <button disabled={act.busy} className="primary">
          Masa ekle
        </button>
      </form>
      <Status rows={list.data} error={act.error || list.error} />
      <div className="grid">
        {list.data?.map((t) => (
          <div className="panel" key={t.id}>
            <h3>
              Masa {t.no} · {t.bolum}
            </h3>
            <span>{t.kapasite} kişilik</span>
          </div>
        ))}
      </div>
    </>
  );
}
export function Daily() {
  const [date, set] = useState(day()),
    { data, error } = useLoad<Report>("raporlar/gunluk?tarih=" + date);
  return (
    <>
      <div className="between lead">
        <h1>Günlük rapor</h1>
        <input
          type="date"
          aria-label="Gün"
          value={date}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {!data ? (
        <p>{error || "Yükleniyor…"}</p>
      ) : (
        <div className="grid">
          <div className="panel">
            <p>Ciro</p>
            <h2>{money(data.ciroKurus)}</h2>
          </div>
          <div className="panel">
            <p>Teslim edilen sipariş</p>
            <h2>{data.siparisSayisi}</h2>
          </div>
          <div className="panel">
            <h2>
              <ChefHat />
              En çok satanlar
            </h2>
            {!data.urunler.length && <p>Satış yok.</p>}
            {data.urunler.map((p, i) => (
              <div className="between" key={i}>
                {p.ad}
                <b>{p.adet} adet</b>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
