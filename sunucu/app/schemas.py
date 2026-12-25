from datetime import date, datetime
from typing import Annotated, Literal
from pydantic import BaseModel, Field, ConfigDict
from pydantic.alias_generators import to_camel

Name = Annotated[str, Field(min_length=1, max_length=70, pattern=r"\S")]
Slot = Literal["12:00", "13:30", "19:00", "20:30"]


class Model(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
        extra="forbid",
    )


class Register(Model):
    kullanici_adi: str = Field(pattern=r"^[\w.-]{3,32}$")
    sifre: str = Field(min_length=8, max_length=72)


class Profile(Model):
    id: int
    kullanici_adi: str
    rol: str


class Stock(Model):
    mevcut: bool


class ProductIn(Model):
    kategori_id: int = Field(gt=0)
    ad: Name
    aciklama: str = Field(default="", max_length=240)
    fiyat_kurus: int = Field(strict=True, gt=0, le=100000000)
    mevcut: bool = True
    gorsel: int = Field(default=0, ge=0, le=9)


class ProductOut(ProductIn):
    id: int


class CategoryOut(Model):
    id: int
    ad: str
    sira: int
    urunler: list[ProductOut]


class ItemIn(Model):
    model_config = ConfigDict(extra="ignore")
    urun_id: int = Field(gt=0)
    adet: int = Field(strict=True, ge=1, le=99)


class ItemOut(ItemIn):
    id: int
    siparis_id: int
    ad: str
    birim_kurus: int | None


class Basket(Model):
    kalemler: list[ItemIn] = Field(min_length=1, max_length=30)


class OrderOut(Model):
    id: int
    zaman: datetime
    durum: str
    toplam_kurus: int
    kalemler: list[ItemOut]


class Transition(Model):
    durum: str = Field(min_length=1, max_length=30)


class TableIn(Model):
    no: int = Field(gt=0, le=999)
    kapasite: int = Field(gt=0, le=30)
    bolum: Name


class TableOut(TableIn):
    id: int


class BookingIn(Model):
    tarih: date
    saat_dilimi: Slot
    masa_id: int = Field(gt=0)
    kisi_sayisi: int = Field(gt=0, le=30)


class BookingOut(BookingIn):
    id: int
    durum: str
    masa: TableOut
    musteri: Profile
