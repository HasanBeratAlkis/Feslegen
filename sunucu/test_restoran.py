from datetime import date, timedelta
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import os, secrets, tempfile
import pytest
from fastapi.testclient import TestClient

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["DATABASE_URL"] = "sqlite:///" + Path(tmp.name, "deneme.db").as_posix()
os.environ["SECRET_KEY"] = secrets.token_hex(40)
from app.main import app, engine
from app.tohum import seed

client = TestClient(app)
basket = {"kalemler": [{"urunId": 1, "adet": 2}]}
tomorrow = (date.today() + timedelta(days=1)).isoformat()
booking = dict(masaId=1, kisiSayisi=2, tarih=tomorrow, saatDilimi="19:00")


@pytest.fixture(scope="module", autouse=True)
def start():
    global a, b, s
    seed()

    def login(name):
        token = client.post(
            "/auth/token", data={"username": name, "password": "Sofra123"}
        ).json()["access_token"]
        return {"Authorization": "Bearer " + token}

    a, b, s = map(login, ["ece", "can", "usta"])
    yield
    engine.dispose()
    tmp.cleanup()


def draft():
    return "/siparisler/" + str(client.post("/siparisler", headers=a).json()["id"])


def one():
    return "/siparisler/" + str(
        client.post("/siparisler/tek-adim", headers=a, json=basket).json()["id"]
    )


def state(url, headers, value):
    return client.patch(
        url + "/durum", headers=headers, json={"durum": value}
    ).status_code


@pytest.mark.parametrize(
    "url",
    [
        "/auth/ben",
        "/siparisler/benim",
        "/siparisler/aktif",
        "/rezervasyonlar/benim",
        "/masalar",
        "/raporlar/gunluk",
    ],
)
def test_anon(url):
    assert client.get(url).status_code == 401


@pytest.mark.parametrize(
    "url",
    [
        "/siparisler/aktif",
        "/masalar",
        "/raporlar/gunluk",
        "/rezervasyonlar?tarih=" + tomorrow,
    ],
)
def test_staff_only(url):
    assert client.get(url, headers=a).status_code == 403


def test_register():
    data = {"kullaniciAdi": "deniz", "sifre": "Sofra123"}
    assert (
        client.post("/auth/kayit", json=dict(data, rol="personel")).status_code == 422
    )
    res = client.post("/auth/kayit", json=data)
    assert res.status_code == 201 and set(res.json()) == {"kullaniciAdi", "rol", "id"}
    assert client.post("/auth/kayit", json=data).status_code == 409


def test_owner():
    url = draft()
    assert (
        client.post(
            url + "/kalemler", json=basket["kalemler"][0], headers=b
        ).status_code
        == 403
    )
    assert client.get(url + "/kalemler", headers=b).status_code == 403
    assert client.post(url + "/onayla", headers=b).status_code == 403
    assert state(one(), b, "iptal") == 403
    assert state(one(), a, "hazir") == 403
    assert client.post("/siparisler", headers=s).status_code == 403


def test_server_price():
    url = draft()
    assert client.post(url + "/onayla", headers=a).status_code == 409
    client.post(
        url + "/kalemler",
        headers=a,
        json={"urunId": 1, "adet": 2, "fiyat": 1, "birimKurus": 1},
    )
    result = client.post(url + "/onayla", headers=a).json()
    assert result["toplamKurus"] == 57000
    assert client.post(url + "/onayla", headers=a).status_code == 409
    assert (
        client.post(
            url + "/kalemler", headers=a, json={"urunId": 2, "adet": 1}
        ).status_code
        == 409
    )
    assert result["id"] not in [
        o["id"] for o in client.get("/siparisler/benim", headers=b).json()
    ]


def test_rollback():
    url = draft()
    for i in (1, 6):
        client.post(url + "/kalemler", headers=a, json={"urunId": i, "adet": 1})
    assert client.post(url + "/onayla", headers=a).status_code == 409
    assert all(
        i["birimKurus"] is None for i in client.get(url + "/kalemler", headers=a).json()
    )


def test_state():
    url = one()
    assert state(url, s, "hazir") == 409
    assert state(url, s, "hazirlaniyor") == 200
    assert state(url, a, "iptal") == 409
    assert state(url, s, "hazir") == 200
    assert state(url, s, "alindi") == 409
    before = client.get("/raporlar/gunluk", headers=s).json()
    assert state(url, s, "teslim") == 200
    assert state(url, s, "hazir") == 409
    assert (
        client.get("/raporlar/gunluk", headers=s).json()["ciroKurus"]
        == before["ciroKurus"] + 57000
    )


def test_cancel():
    url = one()
    assert state(url, a, "iptal") == 200
    assert state(url, s, "hazirlaniyor") == 409


@pytest.mark.parametrize("n", [0, -1, 100, 2.3])
def test_qty(n):
    assert (
        client.post(
            draft() + "/kalemler", json={"urunId": 1, "adet": n}, headers=a
        ).status_code
        == 422
    )


def test_limit():
    assert (
        client.post(
            "/siparisler/tek-adim",
            headers=a,
            json={"kalemler": basket["kalemler"] * 31},
        ).status_code
        == 422
    )


def test_product():
    p = client.get("/menu").json()[0]["urunler"][0]
    assert p["fiyatKurus"] == 28500
    assert (
        client.patch("/urunler/1/mevcut", headers=a, json={"mevcut": False}).status_code
        == 403
    )
    url = one()
    p.pop("id")
    client.put("/urunler/1", headers=s, json=dict(p, fiyatKurus=35000))
    assert client.get(url + "/kalemler", headers=s).json()[0]["birimKurus"] == 28500
    client.put("/urunler/1", headers=s, json=p)


def test_booking():
    query = f"/masalar/musait?tarih={tomorrow}&saatDilimi=19:00&kisi=2"

    def free():
        return [t["id"] for t in client.get(query).json()]

    assert 1 in free()
    res = client.post("/rezervasyonlar", headers=a, json=booking)
    assert res.status_code == 201 and 1 not in free()
    assert client.post("/rezervasyonlar", headers=b, json=booking).status_code == 409
    path = "/rezervasyonlar/" + str(res.json()["id"])
    assert client.delete(path, headers=b).status_code == 403
    assert client.delete(path, headers=a).status_code == 204 and 1 in free()
    assert client.post("/rezervasyonlar", headers=b, json=booking).status_code == 201


@pytest.mark.parametrize(
    "changes",
    [
        {"tarih": "2000-01-01"},
        {"kisiSayisi": 3},
        {"saatDilimi": "14:30"},
        {"kisiSayisi": 0},
    ],
)
def test_invalid(changes):
    assert (
        client.post("/rezervasyonlar", headers=a, json=booking | changes).status_code
        == 422
    )


def test_race():
    def reserve(h):
        return client.post(
            "/rezervasyonlar", headers=h, json=dict(booking, masaId=2)
        ).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(reserve, [a, b])) == [201, 409]


def test_table():
    data = dict(no=80, kapasite=5, bolum="Bahçe")
    assert client.post("/masalar", headers=s, json=data).status_code == 201
    assert client.post("/masalar", headers=s, json=data).status_code == 409
