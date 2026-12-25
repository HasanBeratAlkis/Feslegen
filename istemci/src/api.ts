import { useState, useEffect, createContext, useContext } from "react";
export type User = {
  id: number;
  kullaniciAdi: string;
  rol: "musteri" | "personel";
};
export type Product = {
  id: number;
  kategoriId: number;
  ad: string;
  aciklama: string;
  fiyatKurus: number;
  gorsel: number;
  mevcut: boolean;
};
export type Category = { id: number; ad: string; urunler: Product[] };
export type Order = {
  id: number;
  zaman: string;
  durum: string;
  toplamKurus: number;
  kalemler: { id: number; ad: string; adet: number; birimKurus: number }[];
};
export type Table = { id: number; no: number; kapasite: number; bolum: string };
export type Booking = {
  id: number;
  tarih: string;
  saatDilimi: string;
  kisiSayisi: number;
  masa: Table;
  musteri: User;
  durum: string;
};
export type Report = {
  ciroKurus: number;
  siparisSayisi: number;
  urunler: { ad: string; adet: number }[];
};
export const money = (n: number) =>
  (n / 100).toLocaleString("tr-TR", {
    minimumFractionDigits: n % 100 ? 2 : 0,
  }) + " ₺";
export function day(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const Auth = createContext<User | null>(null);
export const useUser = () => useContext(Auth);
export async function api<T>(
  path: string,
  method = "GET",
  data?: object,
): Promise<T> {
  const token = sessionStorage.getItem("feslegen");
  const form = data instanceof URLSearchParams;
  const res = await fetch((import.meta.env.DEV ? "/api" : "") + "/" + path, {
    method,
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(data && !form ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : JSON.stringify(data),
  });
  if (res.status === 204) return undefined as T;
  const result = await res.json();
  if (!res.ok) {
    if (
      res.status === 401 &&
      token &&
      token === sessionStorage.getItem("feslegen")
    )
      window.dispatchEvent(new Event("expired"));
    throw Error(
      typeof result.detail === "string"
        ? result.detail
        : "Lütfen bilgileri kontrol edin.",
    );
  }
  return result;
}
export function useLoad<T>(url: string, delay = 0) {
  const [state, set] = useState<{ url: string; data?: T; error?: string }>({
    url,
  });
  const [key, change] = useState(0);
  useEffect(() => {
    if (!url) return;
    let active = true;
    async function load() {
      try {
        const data = await api<T>(url);
        if (active) set({ url, data });
      } catch (e) {
        if (active) set({ url, error: (e as Error).message });
      }
    }
    load();
    const timer = delay ? window.setInterval(load, delay) : undefined;
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [url, key, delay]);
  return {
    ...(state.url === url ? state : { url }),
    reload: () => change((k) => k + 1),
  };
}
export function useAction() {
  const [busy, set] = useState(false),
    [error, fail] = useState("");
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    set(true);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
    }
  }
  return { run, busy, error, fail };
}
