from datetime import date, datetime
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import ForeignKey, Index, UniqueConstraint, create_engine, event
from sqlalchemy.orm import (
    DeclarativeBase,
    Mapped,
    mapped_column,
    relationship,
    sessionmaker,
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env")
    secret_key: str = Field(min_length=32)
    database_url: str = "sqlite:///./feslegen.db"


settings = Settings()
engine = create_engine(
    settings.database_url, connect_args={"check_same_thread": False, "timeout": 15}
)
Session = sessionmaker(engine, expire_on_commit=False)


@event.listens_for(engine, "connect")
def enforce_keys(conn, _):
    conn.execute("PRAGMA foreign_keys=ON")


class Base(DeclarativeBase):
    id: Mapped[int] = mapped_column(primary_key=True)


class User(Base):
    __tablename__ = "kullanicilar"
    kullanici_adi: Mapped[str] = mapped_column(unique=True)
    sifre_ozeti: Mapped[str]
    rol: Mapped[str] = mapped_column(default="musteri")


class Category(Base):
    __tablename__ = "kategoriler"
    ad: Mapped[str] = mapped_column(unique=True)
    sira: Mapped[int]
    urunler: Mapped[list["Product"]] = relationship(
        order_by="Product.id", lazy="selectin"
    )


class Product(Base):
    __tablename__ = "urunler"
    kategori_id: Mapped[int] = mapped_column(ForeignKey(Category.id))
    ad: Mapped[str]
    aciklama: Mapped[str]
    fiyat_kurus: Mapped[int]
    mevcut: Mapped[bool] = mapped_column(default=True)
    gorsel: Mapped[int] = mapped_column(default=0)


class Order(Base):
    __tablename__ = "siparisler"
    kullanici_id: Mapped[int] = mapped_column(ForeignKey(User.id), index=True)
    zaman: Mapped[datetime] = mapped_column(default=datetime.now)
    durum: Mapped[str] = mapped_column(default="taslak")
    toplam_kurus: Mapped[int] = mapped_column(default=0)
    kalemler: Mapped[list["Item"]] = relationship(
        cascade="all, delete-orphan", order_by="Item.id", lazy="selectin"
    )


class Item(Base):
    __tablename__ = "kalemler"
    __table_args__ = (UniqueConstraint("siparis_id", "urun_id"),)
    siparis_id: Mapped[int] = mapped_column(ForeignKey(Order.id, ondelete="CASCADE"))
    urun_id: Mapped[int] = mapped_column(ForeignKey(Product.id))
    adet: Mapped[int]
    birim_kurus: Mapped[int | None]
    ad: Mapped[str]


class Table(Base):
    __tablename__ = "masalar"
    no: Mapped[int] = mapped_column(unique=True)
    kapasite: Mapped[int]
    bolum: Mapped[str]


class Booking(Base):
    __tablename__ = "rezervasyonlar"
    masa_id: Mapped[int] = mapped_column(ForeignKey(Table.id))
    kullanici_id: Mapped[int] = mapped_column(ForeignKey(User.id))
    tarih: Mapped[date]
    saat_dilimi: Mapped[str]
    kisi_sayisi: Mapped[int]
    durum: Mapped[str] = mapped_column(default="aktif")
    masa: Mapped[Table] = relationship(lazy="joined")
    musteri: Mapped[User] = relationship(lazy="joined")


Index(
    "tek_aktif_masa",
    Booking.masa_id,
    Booking.tarih,
    Booking.saat_dilimi,
    unique=True,
    sqlite_where=Booking.durum == "aktif",
)
