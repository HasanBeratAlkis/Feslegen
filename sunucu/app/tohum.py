from datetime import date, timedelta
from sqlalchemy import select
from .models import Session, Category, Product, Table, User, Booking, Order, Item
from .auth import password_hash
from .main import app


def seed():
    with Session() as db:
        if db.scalar(select(User.id).limit(1)):
            return
        users = [
            User(
                kullanici_adi=name,
                sifre_ozeti=password_hash("Sofra123"),
                rol="personel" if name == "usta" else "musteri",
            )
            for name in ("ece", "can", "usta")
        ]
        categories = [
            Category(ad=n, sira=i)
            for i, n in enumerate(
                ["Pizzalar", "Makarnalar", "Salatalar", "Tatlılar", "İçecekler"]
            )
        ]
        tables = [
            Table(no=i + 1, kapasite=n, bolum=area)
            for i, (area, n) in enumerate(
                [
                    ("Bahçe", 2),
                    ("Salon", 2),
                    ("Teras", 4),
                    ("Bahçe", 4),
                    ("Salon", 6),
                    ("Teras", 8),
                ]
            )
        ]
        db.add_all(users + categories + tables)
        db.flush()
        products = []
        for i, (k, name, desc, price) in enumerate(
            [
                (
                    0,
                    "Margherita",
                    "San Marzano domatesi, mozzarella ve taze fesleğen",
                    285,
                ),
                (0, "Funghi", "Kültür mantarı, roka, mozzarella ve trüf yağı", 325),
                (0, "Diavola", "Acılı dana salamı, mozzarella ve domates sosu", 355),
                (1, "Pesto Linguine", "Fesleğen pesto, parmesan ve çam fıstığı", 265),
                (1, "Penne Arrabbiata", "Acı biber, sarımsak ve domates sosu", 235),
                (
                    1,
                    "Fettuccine ai Funghi",
                    "Kremalı mantar sosu, maydanoz ve parmesan",
                    295,
                ),
                (2, "Caprese", "Domates, mozzarella, fesleğen ve zeytinyağı", 195),
                (3, "Tiramisu", "Espresso, mascarpone ve kakao", 170),
                (4, "Ev limonatası", "Taze limon, nane ve buz", 85),
            ]
        ):
            products.append(
                Product(
                    kategori_id=categories[k].id,
                    ad=name,
                    aciklama=desc,
                    fiyat_kurus=price * 100,
                    mevcut=i != 5,
                    gorsel=i + 1,
                )
            )
        db.add_all(products)
        db.flush()
        for j, status in enumerate(["teslim", "hazir", "hazirlaniyor", "alindi"]):
            order = Order(kullanici_id=users[j % 2].id, durum=status, toplam_kurus=0)
            for index in (j, 8):
                p = products[index]
                order.kalemler.append(
                    Item(ad=p.ad, urun_id=p.id, adet=1, birim_kurus=p.fiyat_kurus)
                )
                order.toplam_kurus += p.fiyat_kurus
            db.add(order)
        db.add(
            Booking(
                kullanici_id=users[1].id,
                masa_id=tables[2].id,
                tarih=date.today(),
                saat_dilimi="20:30",
                kisi_sayisi=3,
            )
        )
        db.commit()


if __name__ == "__main__":
    seed()
