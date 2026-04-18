from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import hashlib
import uuid
import asyncio
import logging
import base64
import mimetypes
from datetime import datetime, timezone, timedelta
from typing import List, Optional

import bcrypt
import jwt
import requests
from fastapi import (
    FastAPI,
    APIRouter,
    HTTPException,
    Request,
    Response,
    Depends,
    UploadFile,
    File,
    Form,
    Query,
    Header,
    BackgroundTasks,
)
from fastapi.responses import StreamingResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field, ConfigDict

# ---------- Logging ----------
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("securevault")

# ---------- Config ----------
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MIN = 60 * 24  # 1 day so preview links work longer
APP_NAME = os.environ.get("APP_NAME", "securevault")
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
MAX_FILE_SIZE = int(os.environ.get("MAX_FILE_SIZE_MB", "50")) * 1024 * 1024
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"

ALLOWED_IMAGE = {"image/jpeg", "image/png", "image/gif", "image/webp"}
ALLOWED_VIDEO = {"video/mp4", "video/webm", "video/quicktime", "video/x-matroska"}
ALLOWED_DOC = {
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
    "application/json",
    "application/zip",
}
ALLOWED_TYPES = ALLOWED_IMAGE | ALLOWED_VIDEO | ALLOWED_DOC


def category_for(content_type: str) -> str:
    if content_type in ALLOWED_IMAGE:
        return "image"
    if content_type in ALLOWED_VIDEO:
        return "video"
    return "document"


# ---------- Mongo ----------
client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

# ---------- App ----------
app = FastAPI(title="SecureVault AI")
api = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Frontend talks via same preview domain; credentials via Bearer header
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------- Auth helpers ----------
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_MIN),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])


async def get_current_user(
    request: Request,
    authorization: Optional[str] = Header(None),
    auth: Optional[str] = Query(None),
) -> dict:
    token = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
    if not token and auth:
        token = auth
    if not token:
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = decode_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- Emergent Object Storage ----------
storage_key: Optional[str] = None


def init_storage() -> Optional[str]:
    global storage_key
    if storage_key:
        return storage_key
    if not EMERGENT_LLM_KEY:
        logger.warning("EMERGENT_LLM_KEY missing, storage disabled")
        return None
    try:
        r = requests.post(
            f"{STORAGE_URL}/init",
            json={"emergent_key": EMERGENT_LLM_KEY},
            timeout=30,
        )
        r.raise_for_status()
        storage_key = r.json().get("storage_key")
        logger.info("Emergent storage initialized")
        return storage_key
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
        return None


def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage not available")
    r = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=180,
    )
    r.raise_for_status()
    return r.json()


def get_object(path: str) -> tuple[bytes, str]:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage not available")
    r = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=120,
    )
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")


# ---------- AI tagging (Gemini vision via emergentintegrations) ----------
async def analyze_image_ai(file_id: str, image_bytes: bytes, mime: str):
    """Run Gemini vision on an image, store tags + safety flag on the file record."""
    if not EMERGENT_LLM_KEY:
        return
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage, ImageContent

        b64 = base64.b64encode(image_bytes).decode("utf-8")
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"tag-{file_id}",
            system_message=(
                "You are an image analysis assistant. Reply ONLY with strict JSON, "
                "no prose, no code fences. JSON shape: "
                '{"tags": [string,...5-8 items], "category": string, '
                '"safe": boolean, "reason": string}. '
                "Tags are short descriptive lowercase words. "
                "category is a single word (photo, screenshot, document, illustration, chart, etc). "
                "safe is false only if the image contains explicit nudity, graphic violence, or hateful imagery."
            ),
        ).with_model("gemini", "gemini-2.5-flash")

        msg = UserMessage(
            text="Analyze this image and return the JSON described.",
            file_contents=[ImageContent(image_base64=b64)],
        )
        response = await chat.send_message(msg)
        text = str(response).strip()
        # strip code fences if present
        if text.startswith("```"):
            text = text.strip("`")
            if text.lower().startswith("json"):
                text = text[4:]
            text = text.strip()
        import json as _json
        try:
            parsed = _json.loads(text)
        except Exception:
            # best-effort: find first { .. }
            s = text.find("{")
            e = text.rfind("}")
            parsed = _json.loads(text[s : e + 1]) if s != -1 and e != -1 else {}

        tags = [str(t).lower()[:32] for t in (parsed.get("tags") or [])][:10]
        ai_category = str(parsed.get("category") or "").lower()[:32]
        is_safe = bool(parsed.get("safe", True))
        reason = str(parsed.get("reason") or "")[:200]

        await db.files.update_one(
            {"id": file_id},
            {
                "$set": {
                    "ai_tags": tags,
                    "ai_category": ai_category,
                    "is_safe": is_safe,
                    "safety_reason": reason,
                    "ai_status": "done",
                }
            },
        )
    except Exception as e:
        logger.exception(f"AI tagging failed for {file_id}: {e}")
        await db.files.update_one(
            {"id": file_id}, {"$set": {"ai_status": "error", "ai_error": str(e)[:200]}}
        )


def kick_ai_tagging(file_id: str, image_bytes: bytes, mime: str):
    """Fire and forget background task."""
    try:
        loop = asyncio.get_event_loop()
        loop.create_task(analyze_image_ai(file_id, image_bytes, mime))
    except RuntimeError:
        pass


# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=80)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: str
    name: str
    created_at: str


class AuthOut(BaseModel):
    token: str
    user: UserOut


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6, max_length=128)


# ---------- Auth endpoints ----------
@api.post("/auth/register", response_model=AuthOut)
async def register(body: RegisterIn):
    email = body.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    uid = str(uuid.uuid4())
    doc = {
        "id": uid,
        "email": email,
        "name": body.name.strip(),
        "password_hash": hash_password(body.password),
        "role": "user",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(doc)
    token = create_access_token(uid, email)
    user = {k: v for k, v in doc.items() if k != "password_hash"}
    return {"token": token, "user": user}


@api.post("/auth/login", response_model=AuthOut)
async def login(body: LoginIn):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    out = {k: v for k, v in user.items() if k not in ("_id", "password_hash")}
    return {"token": token, "user": out}


@api.get("/auth/me", response_model=UserOut)
async def me(current=Depends(get_current_user)):
    return current


@api.post("/auth/change-password")
async def change_password(body: ChangePasswordIn, current=Depends(get_current_user)):
    user = await db.users.find_one({"id": current["id"]})
    if not user or not verify_password(body.current_password, user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    await db.users.update_one(
        {"id": current["id"]},
        {"$set": {"password_hash": hash_password(body.new_password)}},
    )
    return {"ok": True}


# ---------- File endpoints ----------
@api.post("/files/upload")
async def upload_file(
    file: UploadFile = File(...),
    current=Depends(get_current_user),
):
    data = await file.read()
    size = len(data)
    if size == 0:
        raise HTTPException(status_code=400, detail="Empty file")
    if size > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail=f"File exceeds {MAX_FILE_SIZE // (1024*1024)}MB limit")
    content_type = file.content_type or mimetypes.guess_type(file.filename or "")[0] or "application/octet-stream"
    if content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {content_type}")

    sha256 = hashlib.sha256(data).hexdigest()
    category = category_for(content_type)

    # Duplicate detection by (user_id, sha256)
    dup = await db.files.find_one(
        {"user_id": current["id"], "sha256": sha256, "is_deleted": False},
        {"_id": 0},
    )

    ext = (file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "bin").lower()
    ext = "".join(c for c in ext if c.isalnum())[:8] or "bin"
    file_id = str(uuid.uuid4())
    path = f"{APP_NAME}/uploads/{current['id']}/{file_id}.{ext}"

    if dup:
        # Reuse existing storage path but create a new file record flagged as duplicate
        storage_path = dup["storage_path"]
    else:
        result = put_object(path, data, content_type)
        storage_path = result.get("path", path)

    record = {
        "id": file_id,
        "user_id": current["id"],
        "original_filename": file.filename or f"file.{ext}",
        "storage_path": storage_path,
        "content_type": content_type,
        "category": category,
        "size": size,
        "sha256": sha256,
        "is_duplicate": bool(dup),
        "duplicate_of": dup["id"] if dup else None,
        "is_deleted": False,
        "is_shared": False,
        "share_id": None,
        "ai_tags": [],
        "ai_category": None,
        "is_safe": True,
        "ai_status": "pending" if category == "image" else "skipped",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.files.insert_one(record)

    await db.activity.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": current["id"],
            "type": "upload",
            "file_id": file_id,
            "filename": record["original_filename"],
            "meta": {"duplicate": bool(dup), "size": size, "category": category},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )

    if category == "image" and not dup:
        kick_ai_tagging(file_id, data, content_type)

    record.pop("_id", None)
    return record


@api.get("/files")
async def list_files(
    q: Optional[str] = Query(None),
    category: Optional[str] = Query(None),  # image|video|document|all
    current=Depends(get_current_user),
):
    query = {"user_id": current["id"], "is_deleted": False}
    if category and category != "all":
        query["category"] = category
    cursor = db.files.find(query, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(2000)
    if q:
        ql = q.lower()
        items = [
            f
            for f in items
            if ql in (f.get("original_filename") or "").lower()
            or any(ql in t for t in (f.get("ai_tags") or []))
            or ql in (f.get("ai_category") or "")
        ]
    return items


@api.get("/files/{file_id}")
async def get_file_meta(file_id: str, current=Depends(get_current_user)):
    f = await db.files.find_one(
        {"id": file_id, "user_id": current["id"], "is_deleted": False}, {"_id": 0}
    )
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    return f


@api.get("/files/{file_id}/download")
async def download_file(
    file_id: str,
    current=Depends(get_current_user),
):
    f = await db.files.find_one(
        {"id": file_id, "user_id": current["id"], "is_deleted": False}, {"_id": 0}
    )
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    data, ct = get_object(f["storage_path"])

    def iterator():
        yield data

    headers = {
        "Content-Disposition": f'inline; filename="{f["original_filename"]}"',
        "Content-Length": str(len(data)),
        "Cache-Control": "private, max-age=300",
    }
    return StreamingResponse(iterator(), media_type=f.get("content_type") or ct, headers=headers)


@api.delete("/files/{file_id}")
async def delete_file(file_id: str, current=Depends(get_current_user)):
    f = await db.files.find_one({"id": file_id, "user_id": current["id"], "is_deleted": False})
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    await db.files.update_one(
        {"id": file_id}, {"$set": {"is_deleted": True, "deleted_at": datetime.now(timezone.utc).isoformat()}}
    )
    await db.activity.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": current["id"],
            "type": "delete",
            "file_id": file_id,
            "filename": f.get("original_filename"),
            "meta": {},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    return {"ok": True}


@api.post("/files/{file_id}/share")
async def toggle_share(file_id: str, current=Depends(get_current_user)):
    f = await db.files.find_one({"id": file_id, "user_id": current["id"], "is_deleted": False})
    if not f:
        raise HTTPException(status_code=404, detail="File not found")
    if f.get("is_shared"):
        await db.files.update_one(
            {"id": file_id}, {"$set": {"is_shared": False, "share_id": None}}
        )
        return {"is_shared": False, "share_id": None}
    share_id = uuid.uuid4().hex[:16]
    await db.files.update_one(
        {"id": file_id}, {"$set": {"is_shared": True, "share_id": share_id}}
    )
    await db.activity.insert_one(
        {
            "id": str(uuid.uuid4()),
            "user_id": current["id"],
            "type": "share",
            "file_id": file_id,
            "filename": f.get("original_filename"),
            "meta": {"share_id": share_id},
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
    )
    return {"is_shared": True, "share_id": share_id}


@api.get("/share/{share_id}")
async def public_share_meta(share_id: str):
    f = await db.files.find_one({"share_id": share_id, "is_shared": True, "is_deleted": False}, {"_id": 0})
    if not f:
        raise HTTPException(status_code=404, detail="Share not found")
    return {
        "id": f["id"],
        "original_filename": f["original_filename"],
        "content_type": f["content_type"],
        "category": f["category"],
        "size": f["size"],
        "ai_tags": f.get("ai_tags") or [],
        "share_id": share_id,
    }


@api.get("/share/{share_id}/download")
async def public_share_download(share_id: str):
    f = await db.files.find_one({"share_id": share_id, "is_shared": True, "is_deleted": False})
    if not f:
        raise HTTPException(status_code=404, detail="Share not found")
    data, ct = get_object(f["storage_path"])

    def iterator():
        yield data

    headers = {
        "Content-Disposition": f'inline; filename="{f["original_filename"]}"',
        "Content-Length": str(len(data)),
    }
    return StreamingResponse(iterator(), media_type=f.get("content_type") or ct, headers=headers)


# ---------- Stats + Activity ----------
@api.get("/me/stats")
async def me_stats(current=Depends(get_current_user)):
    pipeline = [
        {"$match": {"user_id": current["id"], "is_deleted": False}},
        {
            "$group": {
                "_id": "$category",
                "count": {"$sum": 1},
                "size": {"$sum": "$size"},
            }
        },
    ]
    by_cat = {"image": {"count": 0, "size": 0}, "video": {"count": 0, "size": 0}, "document": {"count": 0, "size": 0}}
    async for row in db.files.aggregate(pipeline):
        by_cat[row["_id"]] = {"count": row["count"], "size": row["size"]}
    total_count = sum(v["count"] for v in by_cat.values())
    total_size = sum(v["size"] for v in by_cat.values())
    quota = 5 * 1024 * 1024 * 1024  # 5 GB soft quota
    return {
        "total_count": total_count,
        "total_size": total_size,
        "quota": quota,
        "by_category": by_cat,
    }


@api.get("/activity")
async def activity(limit: int = 50, current=Depends(get_current_user)):
    items = (
        await db.activity.find({"user_id": current["id"]}, {"_id": 0})
        .sort("created_at", -1)
        .to_list(limit)
    )
    return items


# ---------- Health ----------
@api.get("/")
async def root():
    return {"service": "SecureVault AI", "status": "ok"}


# ---------- Startup ----------
@app.on_event("startup")
async def startup():
    try:
        await db.users.create_index("email", unique=True)
        await db.users.create_index("id", unique=True)
        await db.files.create_index([("user_id", 1), ("created_at", -1)])
        await db.files.create_index([("user_id", 1), ("sha256", 1)])
        await db.files.create_index("share_id")
        await db.activity.create_index([("user_id", 1), ("created_at", -1)])
    except Exception as e:
        logger.warning(f"Index creation: {e}")

    # Seed admin
    try:
        admin_email = os.environ.get("ADMIN_EMAIL", "").lower().strip()
        admin_password = os.environ.get("ADMIN_PASSWORD", "")
        if admin_email and admin_password:
            existing = await db.users.find_one({"email": admin_email})
            if existing is None:
                await db.users.insert_one(
                    {
                        "id": str(uuid.uuid4()),
                        "email": admin_email,
                        "name": "Admin",
                        "password_hash": hash_password(admin_password),
                        "role": "admin",
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    }
                )
                logger.info(f"Seeded admin {admin_email}")
            elif not verify_password(admin_password, existing["password_hash"]):
                await db.users.update_one(
                    {"email": admin_email},
                    {"$set": {"password_hash": hash_password(admin_password)}},
                )
                logger.info(f"Updated admin password for {admin_email}")
    except Exception as e:
        logger.error(f"Admin seed failed: {e}")

    # Init storage
    init_storage()


@app.on_event("shutdown")
async def shutdown():
    client.close()


app.include_router(api)
