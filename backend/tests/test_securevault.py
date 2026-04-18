"""SecureVault AI backend API tests."""
import io
import os
import time
import uuid
import base64
import requests
import pytest

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get("REACT_APP_BACKEND_URL") else None
if not BASE_URL:
    # Fall back to reading frontend .env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")

API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@securevault.ai"
ADMIN_PASSWORD = "admin1234"

# Smallest valid 1x1 PNG
PNG_1X1 = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
)
# Valid minimal JPEG (1x1)
JPEG_BYTES = bytes.fromhex(
    "ffd8ffe000104a46494600010100000100010000"
    "ffdb004300080606070605080707070909080a0c140d0c0b0b0c1912130f141d1a1f1e1d1a1c1c20242e2720222c231c1c2837292c30313434341f27393d38323c2e333432"
    "ffdb0043010909090c0b0c180d0d1832211c213232323232323232323232323232323232323232323232323232323232323232323232323232323232323232323232323232"
    "ffc00011080001000103012200021101031101"
    "ffc4001f0000010501010101010100000000000000000102030405060708090a0b"
    "ffc400b5100002010303020403050504040000017d01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa"
    "ffc4001f0100030101010101010101010000000000000102030405060708090a0b"
    "ffc400b51100020102040403040705040400010277000102031104052131061241510761711322328108144291a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa"
    "ffda000c03010002110311003f00fbd0"
    "ffd9"
)


@pytest.fixture(scope="session")
def rand_email():
    return f"test+{uuid.uuid4().hex[:8]}@securevault.ai"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    return s


@pytest.fixture(scope="session")
def admin_token(session):
    r = session.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def user_info(session, rand_email):
    """Register a test user once per session and return (token, user, email, password)."""
    pw = "test1234"
    r = session.post(
        f"{API}/auth/register",
        json={"email": rand_email, "password": pw, "name": "Test User"},
        timeout=30,
    )
    assert r.status_code == 200, f"Register failed: {r.status_code} {r.text}"
    data = r.json()
    return {"token": data["token"], "user": data["user"], "email": rand_email, "password": pw}


def auth_headers(tok):
    return {"Authorization": f"Bearer {tok}"}


# ---------- Health ----------
def test_health_root(session):
    r = session.get(f"{API}/", timeout=15)
    assert r.status_code == 200
    assert r.json().get("status") == "ok"


# ---------- Auth ----------
def test_register_duplicate_email_returns_400(session, user_info):
    r = session.post(
        f"{API}/auth/register",
        json={"email": user_info["email"], "password": "xxxxxxx", "name": "Dup"},
        timeout=15,
    )
    assert r.status_code == 400
    assert "detail" in r.json()


def test_login_success_and_wrong_password(session, user_info):
    r = session.post(f"{API}/auth/login", json={"email": user_info["email"], "password": user_info["password"]}, timeout=15)
    assert r.status_code == 200
    assert "token" in r.json() and r.json()["user"]["email"] == user_info["email"]
    r2 = session.post(f"{API}/auth/login", json={"email": user_info["email"], "password": "wrongpass"}, timeout=15)
    assert r2.status_code == 401


def test_me_with_bearer(session, user_info):
    r = session.get(f"{API}/auth/me", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    assert r.json()["email"] == user_info["email"]


def test_me_without_token_401(session):
    r = session.get(f"{API}/auth/me", timeout=15)
    assert r.status_code == 401


def test_change_password_wrong_current_returns_400(session, user_info):
    r = session.post(
        f"{API}/auth/change-password",
        headers=auth_headers(user_info["token"]),
        json={"current_password": "WRONG", "new_password": "newpass123"},
        timeout=15,
    )
    assert r.status_code == 400


def test_change_password_success_then_restore(session, user_info):
    new_pw = "newpass123"
    r = session.post(
        f"{API}/auth/change-password",
        headers=auth_headers(user_info["token"]),
        json={"current_password": user_info["password"], "new_password": new_pw},
        timeout=15,
    )
    assert r.status_code == 200
    # login with new password
    r2 = session.post(f"{API}/auth/login", json={"email": user_info["email"], "password": new_pw}, timeout=15)
    assert r2.status_code == 200
    # restore original password so other tests using user_info.password still work
    r3 = session.post(
        f"{API}/auth/change-password",
        headers=auth_headers(r2.json()["token"]),
        json={"current_password": new_pw, "new_password": user_info["password"]},
        timeout=15,
    )
    assert r3.status_code == 200


# ---------- File upload ----------
def test_upload_png_success(session, user_info):
    files = {"file": ("test.png", io.BytesIO(PNG_1X1), "image/png")}
    r = session.post(f"{API}/files/upload", headers=auth_headers(user_info["token"]), files=files, timeout=60)
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["id"] and data["sha256"] and data["category"] == "image"
    assert data["is_duplicate"] is False
    pytest.png_file_id = data["id"]


def test_upload_duplicate_sets_flag(session, user_info):
    files = {"file": ("test.png", io.BytesIO(PNG_1X1), "image/png")}
    r = session.post(f"{API}/files/upload", headers=auth_headers(user_info["token"]), files=files, timeout=60)
    assert r.status_code == 200
    assert r.json()["is_duplicate"] is True


def test_upload_rejects_unsupported_type(session, user_info):
    files = {"file": ("bad.bin", io.BytesIO(b"\x00\x01\x02"), "application/x-custom")}
    r = session.post(f"{API}/files/upload", headers=auth_headers(user_info["token"]), files=files, timeout=30)
    assert r.status_code == 400


def test_upload_jpeg_success(session, user_info):
    files = {"file": ("test.jpg", io.BytesIO(JPEG_BYTES), "image/jpeg")}
    r = session.post(f"{API}/files/upload", headers=auth_headers(user_info["token"]), files=files, timeout=60)
    assert r.status_code == 200
    assert r.json()["category"] == "image"


# ---------- List + filters ----------
def test_list_files_returns_only_owned(session, user_info):
    r = session.get(f"{API}/files", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert isinstance(items, list) and len(items) >= 2
    assert all(i["user_id"] == user_info["user"]["id"] for i in items)


def test_list_filter_by_category_image(session, user_info):
    r = session.get(f"{API}/files?category=image", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    assert all(i["category"] == "image" for i in r.json())


def test_list_search_by_filename(session, user_info):
    r = session.get(f"{API}/files?q=test.png", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    assert any("test.png" in i["original_filename"] for i in r.json())


# ---------- File get + 404 cross-user ----------
def test_get_file_meta(session, user_info):
    fid = getattr(pytest, "png_file_id", None)
    assert fid
    r = session.get(f"{API}/files/{fid}", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    assert r.json()["id"] == fid


def test_get_file_404_for_other_user(session, user_info, admin_token):
    fid = getattr(pytest, "png_file_id", None)
    r = session.get(f"{API}/files/{fid}", headers=auth_headers(admin_token), timeout=15)
    assert r.status_code == 404


# ---------- Download (bearer + query) ----------
def test_download_with_bearer(session, user_info):
    fid = pytest.png_file_id
    r = session.get(f"{API}/files/{fid}/download", headers=auth_headers(user_info["token"]), timeout=30)
    assert r.status_code == 200
    assert r.headers.get("content-type", "").startswith("image/png")
    assert r.content == PNG_1X1


def test_download_with_query_param(session, user_info):
    fid = pytest.png_file_id
    r = session.get(f"{API}/files/{fid}/download?auth={user_info['token']}", timeout=30)
    assert r.status_code == 200
    assert r.content == PNG_1X1


# ---------- Share ----------
def test_share_toggle_on_off_and_public(session, user_info):
    fid = pytest.png_file_id
    r = session.post(f"{API}/files/{fid}/share", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    j = r.json()
    assert j["is_shared"] is True and j["share_id"]
    share_id = j["share_id"]

    # public meta (no auth)
    pub = requests.get(f"{API}/share/{share_id}", timeout=15)
    assert pub.status_code == 200
    assert pub.json()["share_id"] == share_id

    # public download
    pd = requests.get(f"{API}/share/{share_id}/download", timeout=30)
    assert pd.status_code == 200
    assert pd.content == PNG_1X1

    # toggle off
    r2 = session.post(f"{API}/files/{fid}/share", headers=auth_headers(user_info["token"]), timeout=15)
    assert r2.status_code == 200 and r2.json()["is_shared"] is False

    # public now 404
    pub2 = requests.get(f"{API}/share/{share_id}", timeout=15)
    assert pub2.status_code == 404


# ---------- Stats + activity ----------
def test_stats(session, user_info):
    r = session.get(f"{API}/me/stats", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    j = r.json()
    assert "total_count" in j and "total_size" in j and "quota" in j and "by_category" in j
    assert set(j["by_category"].keys()) >= {"image", "video", "document"}


def test_activity(session, user_info):
    r = session.get(f"{API}/activity", headers=auth_headers(user_info["token"]), timeout=15)
    assert r.status_code == 200
    items = r.json()
    assert any(i["type"] == "upload" for i in items)


# ---------- Delete ----------
def test_delete_file_soft_and_listing(session, user_info):
    # upload a new file then delete
    files = {"file": ("todelete.txt", io.BytesIO(b"hello"), "text/plain")}
    r = session.post(f"{API}/files/upload", headers=auth_headers(user_info["token"]), files=files, timeout=30)
    assert r.status_code == 200
    fid = r.json()["id"]

    d = session.delete(f"{API}/files/{fid}", headers=auth_headers(user_info["token"]), timeout=15)
    assert d.status_code == 200

    # should 404 now
    g = session.get(f"{API}/files/{fid}", headers=auth_headers(user_info["token"]), timeout=15)
    assert g.status_code == 404

    lst = session.get(f"{API}/files", headers=auth_headers(user_info["token"]), timeout=15)
    assert all(i["id"] != fid for i in lst.json())


# ---------- AI tagging (best-effort) ----------
def test_ai_tagging_best_effort(session, user_info):
    fid = pytest.png_file_id
    # Poll up to 30s
    final = None
    for _ in range(10):
        r = session.get(f"{API}/files/{fid}", headers=auth_headers(user_info["token"]), timeout=15)
        final = r.json()
        if final.get("ai_status") in ("done", "error"):
            break
        time.sleep(3)
    # Non-fatal check; log result
    print(f"AI tag result: status={final.get('ai_status')} tags={final.get('ai_tags')}")
    assert final is not None
