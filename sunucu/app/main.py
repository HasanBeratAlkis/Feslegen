from pathlib import Path
from datetime import date, datetime
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, func
from . import schemas as s
from .models import Base, engine, User, Product, Category, Item, Order, Table, Booking
from .auth import DB, Customer, Staff, current, save, router

Base.metadata.create_all(engine)
app = FastAPI(title="Fesleğen • Restoran")
app.include_router(router)


def get(db, model, key):
    obj = db.get(model, key)
    if obj is None:
        raise HTTPException(404, "Kayıt bulunamadı.")
    return obj


def own(obj, uid):
    if obj.kullanici_id != uid:
        raise HTTPException(403, "Bu kayıt size ait değil.")
    return obj


@app.get("/menu", response_model=list[s.CategoryOut])
def menu(db: DB):
    return db.scalars(select(Category).order_by(Category.sira)).all()


@app.post("/urunler", response_model=s.ProductOut, status_code=201)
def create_product(data: s.ProductIn, db: DB, staff: Staff):
    get(db, Category, data.kategori_id)
    return save(db, Product(**data.model_dump()))


@app.put("/urunler/{key}", response_model=s.ProductOut)
def edit_product(key: int, data: s.ProductIn, db: DB, staff: Staff):
    get(db, Category, data.kategori_id)
    p = get(db, Product, key)
    for name, val in data.model_dump().items():
        setattr(p, name, val)
    return save(db, p)


@app.patch("/urunler/{key}/mevcut", response_model=s.ProductOut)
def stock(key: int, data: s.Stock, db: DB, staff: Staff):
    p = get(db, Product, key)
    p.mevcut = data.mevcut
    return save(db, p)


@app.post("/siparisler", status_code=201, response_model=s.OrderOut)
def draft(db: DB, uid: Customer):
    return save(db, Order(kullanici_id=uid))


def append_item(db, order, data):
    if order.durum != "taslak":
        raise HTTPException(409, "Sipariş zaten onaylandı.")
    if len(order.kalemler) >= 30:
        raise HTTPException(422, "Bir sipariş en fazla 30 farklı ürün içerebilir.")
    if any(i.urun_id == data.urun_id for i in order.kalemler):
        raise HTTPException(409, "Bu ürün zaten eklendi.")
    p = get(db, Product, data.urun_id)
    item = Item(urun_id=p.id, adet=data.adet, ad=p.ad)
    order.kalemler.append(item)
    return item


@app.post("/siparisler/{key}/kalemler", status_code=201, response_model=s.ItemOut)
def add_item(key: int, data: s.ItemIn, db: DB, uid: Customer):
    order = own(get(db, Order, key), uid)
    return save(db, append_item(db, order, data))


@app.get("/siparisler/{key}/kalemler", response_model=list[s.ItemOut])
def items(key: int, db: DB, user: User = Depends(current)):
    order = get(db, Order, key)
    if user.rol != "personel":
        own(order, user.id)
    return order.kalemler


def confirm(db, order):
    if order.durum != "taslak" or not order.kalemler:
        raise HTTPException(409, "Boş veya onaylanmış sipariş.")
    total = 0
    for item in order.kalemler:
        product = get(db, Product, item.urun_id)
        if not product.mevcut:
            message = f"{product.ad} tükendi. Lütfen sepetten çıkarın."
            db.rollback()
            raise HTTPException(409, message)
        item.birim_kurus = product.fiyat_kurus
        item.ad = product.ad
        total += item.birim_kurus * item.adet
    order.toplam_kurus = total
    order.zaman = datetime.now()
    order.durum = "alindi"
    return save(db, order)


@app.post("/siparisler/{key}/onayla", response_model=s.OrderOut)
def approve(key: int, db: DB, uid: Customer):
    return confirm(db, own(get(db, Order, key), uid))


@app.post("/siparisler/tek-adim", status_code=201, response_model=s.OrderOut)
def single(data: s.Basket, db: DB, uid: Customer):
    order = Order(kullanici_id=uid, durum="taslak")
    db.add(order)
    for line in data.kalemler:
        append_item(db, order, line)
    return confirm(db, order)


@app.get("/siparisler/benim", response_model=list[s.OrderOut])
def orders(
    db: DB,
    uid: Customer,
    sayfa: int = Query(1, ge=1),
    boyut: int = Query(10, ge=1, le=100),
):
    q = (
        select(Order)
        .where(Order.kullanici_id == uid, Order.durum != "taslak")
        .order_by(Order.zaman.desc(), Order.id.desc())
    )
    return db.scalars(q.offset((sayfa - 1) * boyut).limit(boyut)).all()


NEXT = {"alindi": "hazirlaniyor", "hazirlaniyor": "hazir", "hazir": "teslim"}


@app.get("/siparisler/aktif", response_model=list[s.OrderOut])
def active(db: DB, staff: Staff):
    return db.scalars(
        select(Order).where(Order.durum.in_(list(NEXT))).order_by(Order.zaman, Order.id)
    ).all()


@app.patch("/siparisler/{key}/durum", response_model=s.OrderOut)
def change(key: int, data: s.Transition, db: DB, user: User = Depends(current)):
    order = get(db, Order, key)
    if user.rol == "musteri":
        own(order, user.id)
        if data.durum != "iptal":
            raise HTTPException(403, "Yalnız iptal edebilirsiniz.")
        valid = order.durum == "alindi"
    else:
        valid = NEXT.get(order.durum) == data.durum
    if not valid:
        raise HTTPException(409, "Sipariş bu aşamaya geçirilemez.")
    order.durum = data.durum
    return save(db, order)


@app.get("/masalar", response_model=list[s.TableOut])
def tables(db: DB, staff: Staff):
    return db.scalars(select(Table).order_by(Table.no)).all()


@app.post("/masalar", response_model=s.TableOut, status_code=201)
def new_table(data: s.TableIn, db: DB, staff: Staff):
    return save(db, Table(**data.model_dump()), "Bu masa numarası kullanımda.")


def taken(day, slot):
    if day < date.today():
        raise HTTPException(422, "Geçmiş tarihe rezervasyon yapılamaz.")
    return select(Booking.masa_id).where(
        Booking.tarih == day, Booking.saat_dilimi == slot, Booking.durum == "aktif"
    )


@app.get("/masalar/musait", response_model=list[s.TableOut])
def available(tarih: date, saatDilimi: s.Slot, db: DB, kisi: int = Query(ge=1, le=30)):
    q = select(Table).where(
        Table.kapasite >= kisi, Table.id.not_in(taken(tarih, saatDilimi))
    )
    return db.scalars(q.order_by(Table.kapasite, Table.no)).all()


@app.post("/rezervasyonlar", response_model=s.BookingOut, status_code=201)
def book(data: s.BookingIn, db: DB, uid: Customer):
    table = get(db, Table, data.masa_id)
    if table.kapasite < data.kisi_sayisi:
        raise HTTPException(422, "Masa kapasitesi yetersiz.")
    msg = "Masa bu saatte dolu. Başka bir masa seçin."
    if db.scalar(
        taken(data.tarih, data.saat_dilimi).where(Booking.masa_id == table.id)
    ):
        raise HTTPException(409, msg)
    return save(db, Booking(kullanici_id=uid, **data.model_dump()), msg)


@app.get("/rezervasyonlar/benim", response_model=list[s.BookingOut])
def mine(db: DB, uid: Customer):
    return db.scalars(
        select(Booking)
        .where(Booking.kullanici_id == uid)
        .order_by(Booking.tarih.desc(), Booking.saat_dilimi.desc(), Booking.id.desc())
    ).all()


@app.get("/rezervasyonlar", response_model=list[s.BookingOut])
def bookings(tarih: date, db: DB, staff: Staff):
    return db.scalars(
        select(Booking)
        .where(Booking.tarih == tarih, Booking.durum == "aktif")
        .order_by(Booking.saat_dilimi)
    ).all()


@app.delete("/rezervasyonlar/{key}", status_code=204)
def cancel(key: int, db: DB, uid: Customer):
    b = own(get(db, Booking, key), uid)
    if b.durum != "aktif":
        raise HTTPException(409, "Rezervasyon zaten iptal edildi.")
    b.durum = "iptal"
    save(db, b)


@app.get("/raporlar/gunluk")
def daily(db: DB, staff: Staff, tarih: date | None = None):
    day = tarih or date.today()
    filters = (func.date(Order.zaman) == day, Order.durum == "teslim")
    count, total = db.execute(
        select(func.count(Order.id), func.sum(Order.toplam_kurus)).where(*filters)
    ).one()
    qty = func.sum(Item.adet)
    top = (
        select(Product.ad, qty)
        .join(Item, Item.urun_id == Product.id)
        .join(Order, Order.id == Item.siparis_id)
        .where(*filters)
        .group_by(Product.id, Product.ad)
        .order_by(qty.desc(), Product.id)
        .limit(5)
    )
    return {
        "ciroKurus": total or 0,
        "siparisSayisi": count,
        "urunler": [{"ad": name, "adet": n} for name, n in db.execute(top)],
    }


dist = Path(__file__).resolve().parents[2] / "istemci" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True))
