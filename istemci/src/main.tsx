import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  Link,
  NavLink,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useSearchParams,
} from "react-router";
import { ShoppingBag, LogOut, UserRound, Sprout } from "lucide-react";
import { api, Auth, useUser, useAction, type User } from "./api";
import { CartProvider, useCart, Menu, Basket } from "./Menu";
import { Reservations, Orders, Bookings, Manage, Tables, Daily } from "./Pages";
import "@fontsource-variable/manrope";
import "./style.css";
function Login({
  register = false,
  done,
}: {
  register?: boolean;
  done: (u: User) => void;
}) {
  const [name, setName] = useState(""),
    [password, setPw] = useState("");
  const { run, busy, error } = useAction(),
    go = useNavigate(),
    [params] = useSearchParams();
  const dest =
    params.get("don") === "sepet"
      ? "/sepet"
      : params.get("don") === "rezervasyon"
        ? "/rezervasyon"
        : "/";
  function submit(username = name, pw = password) {
    run(async () => {
      if (register)
        await api("auth/kayit", "POST", { kullaniciAdi: username, sifre: pw });
      const { access_token } = await api<{ access_token: string }>(
        "auth/token",
        "POST",
        new URLSearchParams({ username, password: pw }),
      );
      sessionStorage.setItem("feslegen", access_token);
      const user = await api<User>("auth/ben");
      done(user);
      go(user.rol === "personel" ? "/mutfak" : dest, { replace: true });
    });
  }
  return (
    <form
      className="login panel"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h1>{register ? "Kayıt ol" : "Giriş yap"}</h1>
      <label>
        Kullanıcı adı
        <input
          autoComplete="username"
          required
          minLength={3}
          maxLength={32}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        Şifre
        <input
          autoComplete={register ? "new-password" : "current-password"}
          type="password"
          required
          minLength={8}
          maxLength={72}
          placeholder="En az 8 karakter"
          value={password}
          onChange={(e) => setPw(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        {register ? "Hesap oluştur" : "Giriş yap"}
      </button>
      <Link to={(register ? "/giris" : "/kayit") + "?" + params.toString()}>
        {register ? "Zaten hesabım var" : "Yeni hesap oluştur"}
      </Link>
      {!register && (
        <div className="between">
          <button
            type="button"
            disabled={busy}
            onClick={() => submit("ece", "Sofra123")}
          >
            Müşteri demosu
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => submit("usta", "Sofra123")}
          >
            Personel demosu
          </button>
        </div>
      )}
    </form>
  );
}
function Header({ exit }: { exit: () => void }) {
  const u = useUser(),
    { count } = useCart(),
    staff = u?.rol === "personel";
  const links = staff
    ? [
        ["/mutfak", "Mutfak"],
        ["/urunler", "Ürünler"],
        ["/masalar", "Masalar"],
        ["/gunluk", "Rezervasyonlar"],
        ["/rapor", "Rapor"],
      ]
    : [
        ["/", "Menü"],
        ["/rezervasyon", "Masa ayırt"],
        ...(u
          ? [
              ["/siparislerim", "Siparişlerim"],
              ["/rezervasyonlarim", "Rezervasyonlarım"],
            ]
          : []),
      ];
  return (
    <header>
      <div>
        <Link className="logo" to={staff ? "/mutfak" : "/"}>
          <Sprout />
          Fesleğen
        </Link>
        <nav>
          {links.map(([path, label]) => (
            <NavLink key={path} to={path}>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="actions">
          {u ? (
            <>
              <span>{u.kullaniciAdi}</span>
              <button title="Çıkış yap" className="text" onClick={exit}>
                <LogOut />
              </button>
            </>
          ) : (
            <Link to="/giris">
              <UserRound />
              Giriş yap
            </Link>
          )}
          {!staff && (
            <Link className="primary" to="/sepet">
              <ShoppingBag />
              Sepet <b>{count}</b>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
function App() {
  const [user, set] = useState<User | null>(null),
    [waiting, wait] = useState(!!sessionStorage.getItem("feslegen"));
  const go = useNavigate();
  function logout() {
    sessionStorage.removeItem("feslegen");
    set(null);
    go("/giris", { replace: true });
  }
  useEffect(() => {
    window.addEventListener("expired", logout);
    if (waiting)
      api<User>("auth/ben")
        .then(set)
        .catch(logout)
        .finally(() => wait(false));
    return () => window.removeEventListener("expired", logout);
  }, []);
  if (waiting) return <p>Oturum açılıyor…</p>;
  const staff = user?.rol === "personel";
  return (
    <Auth.Provider value={user}>
      <CartProvider>
        <Header exit={logout} />
        <main>
          <Routes>
            {staff ? (
              <>
                <Route path="/mutfak" element={<Orders kitchen />} />
                <Route path="/urunler" element={<Manage />} />
                <Route path="/masalar" element={<Tables />} />
                <Route path="/gunluk" element={<Bookings staff />} />
                <Route path="/rapor" element={<Daily />} />
              </>
            ) : (
              <>
                <Route path="/" element={<Menu />} />
                <Route path="/sepet" element={<Basket full />} />
                <Route path="/rezervasyon" element={<Reservations />} />
                {user ? (
                  <>
                    <Route path="/siparislerim" element={<Orders />} />
                    <Route path="/rezervasyonlarim" element={<Bookings />} />
                  </>
                ) : (
                  <>
                    <Route
                      path="/giris"
                      element={<Login key="login" done={set} />}
                    />
                    <Route
                      path="/kayit"
                      element={<Login key="signup" register done={set} />}
                    />
                  </>
                )}
              </>
            )}
            <Route
              path="*"
              element={
                <Navigate
                  to={staff ? "/mutfak" : user ? "/" : "/giris"}
                  replace
                />
              }
            />
          </Routes>
        </main>
      </CartProvider>
    </Auth.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <HashRouter>
    <App />
  </HashRouter>,
);
