from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import hashlib
import jwt
import base64
import shutil

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# Create uploads directory
UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Secret
JWT_SECRET = os.environ.get('JWT_SECRET', 'chat-app-secret-key-2024')
JWT_ALGORITHM = "HS256"

# Admin credentials
ADMIN_PASSWORD = os.environ.get('ADMIN_PASSWORD', 'admin123')

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

security = HTTPBearer()

# ==================== MODELS ====================

class UserCreate(BaseModel):
    email: str
    password: str
    name: str

class UserLogin(BaseModel):
    email: str
    password: str

class UserUpdate(BaseModel):
    name: Optional[str] = None
    bio: Optional[str] = None
    avatar: Optional[str] = None
    phone: Optional[str] = None
    privacy_settings: Optional[dict] = None

class UserResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: str
    name: str
    bio: Optional[str] = ""
    avatar: Optional[str] = ""
    phone: Optional[str] = ""
    privacy_settings: Optional[dict] = {}
    is_active: bool = True
    created_at: str

class MessageCreate(BaseModel):
    conversation_id: str
    content: Optional[str] = ""
    message_type: str = "text"  # text, image, voice, file
    file_url: Optional[str] = None

class MessageUpdate(BaseModel):
    content: str

class MessageResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    conversation_id: str
    sender_id: str
    sender_name: str
    content: Optional[str] = ""
    message_type: str
    file_url: Optional[str] = None
    created_at: str
    updated_at: Optional[str] = None
    is_deleted: bool = False

class ConversationCreate(BaseModel):
    participant_ids: List[str]
    is_group: bool = False
    group_name: Optional[str] = None
    group_avatar: Optional[str] = None

class ConversationResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    participant_ids: List[str]
    participants: Optional[List[dict]] = []
    is_group: bool
    group_name: Optional[str] = None
    group_avatar: Optional[str] = None
    last_message: Optional[dict] = None
    created_at: str
    updated_at: Optional[str] = None

class AdminLogin(BaseModel):
    password: str

# ==================== HELPERS ====================

def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode()).hexdigest()

def create_token(user_id: str, email: str) -> str:
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = payload.get("user_id")
        user = await db.users.find_one({"id": user_id}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="مستخدم غير موجود")
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="انتهت صلاحية الجلسة")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="رمز غير صالح")

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/register")
async def register(user_data: UserCreate):
    # Check if email exists
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل مسبقاً")
    
    # Check user count (max 15)
    count = await db.users.count_documents({})
    if count >= 15:
        raise HTTPException(status_code=400, detail="تم الوصول للحد الأقصى من المستخدمين (15)")
    
    user_id = str(uuid.uuid4())
    user = {
        "id": user_id,
        "email": user_data.email,
        "password": hash_password(user_data.password),
        "name": user_data.name,
        "bio": "",
        "avatar": "",
        "phone": "",
        "privacy_settings": {"show_email": True, "show_phone": False},
        "is_active": True,
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.users.insert_one(user)
    token = create_token(user_id, user_data.email)
    
    # Remove _id and password from response
    user_response = {k: v for k, v in user.items() if k not in ["password", "_id"]}
    
    return {
        "token": token,
        "user": user_response
    }

@api_router.post("/auth/login")
async def login(credentials: UserLogin):
    user = await db.users.find_one({
        "email": credentials.email,
        "password": hash_password(credentials.password)
    }, {"_id": 0})
    
    if not user:
        raise HTTPException(status_code=401, detail="بيانات الدخول غير صحيحة")
    
    if not user.get("is_active", True):
        raise HTTPException(status_code=401, detail="الحساب معطل")
    
    token = create_token(user["id"], user["email"])
    return {
        "token": token,
        "user": {k: v for k, v in user.items() if k != "password"}
    }

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return current_user

# ==================== USER ROUTES ====================

@api_router.get("/users", response_model=List[UserResponse])
async def get_users(current_user: dict = Depends(get_current_user)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).to_list(100)
    return users

@api_router.get("/users/{user_id}", response_model=UserResponse)
async def get_user(user_id: str, current_user: dict = Depends(get_current_user)):
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    if not user:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    return user

@api_router.put("/users/{user_id}", response_model=UserResponse)
async def update_user(user_id: str, update_data: UserUpdate, current_user: dict = Depends(get_current_user)):
    if current_user["id"] != user_id:
        raise HTTPException(status_code=403, detail="غير مصرح لك بتعديل هذا المستخدم")
    
    update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
    if update_dict:
        await db.users.update_one({"id": user_id}, {"$set": update_dict})
    
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password": 0})
    return user

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: dict = Depends(get_current_user)):
    if current_user["id"] != user_id:
        raise HTTPException(status_code=403, detail="غير مصرح لك بحذف هذا المستخدم")
    
    await db.users.delete_one({"id": user_id})
    return {"message": "تم حذف الحساب بنجاح"}

# ==================== CONVERSATION ROUTES ====================

@api_router.post("/conversations", response_model=ConversationResponse)
async def create_conversation(conv_data: ConversationCreate, current_user: dict = Depends(get_current_user)):
    # Ensure current user is in participants
    participant_ids = list(set(conv_data.participant_ids + [current_user["id"]]))
    
    # Check group size limit
    if conv_data.is_group and len(participant_ids) > 15:
        raise HTTPException(status_code=400, detail="الحد الأقصى للمجموعة 15 عضو")
    
    # Check for existing DM conversation
    if not conv_data.is_group and len(participant_ids) == 2:
        existing = await db.conversations.find_one({
            "is_group": False,
            "participant_ids": {"$all": participant_ids, "$size": 2}
        }, {"_id": 0})
        if existing:
            return existing
    
    conv_id = str(uuid.uuid4())
    conversation = {
        "id": conv_id,
        "participant_ids": participant_ids,
        "is_group": conv_data.is_group,
        "group_name": conv_data.group_name if conv_data.is_group else None,
        "group_avatar": conv_data.group_avatar if conv_data.is_group else None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.conversations.insert_one(conversation)
    
    # Add participants info
    participants = await db.users.find(
        {"id": {"$in": participant_ids}},
        {"_id": 0, "password": 0}
    ).to_list(100)
    conversation["participants"] = participants
    
    return conversation

@api_router.get("/conversations", response_model=List[ConversationResponse])
async def get_conversations(current_user: dict = Depends(get_current_user)):
    conversations = await db.conversations.find(
        {"participant_ids": current_user["id"]},
        {"_id": 0}
    ).sort("updated_at", -1).to_list(100)
    
    # Enrich with participants and last message
    for conv in conversations:
        participants = await db.users.find(
            {"id": {"$in": conv["participant_ids"]}},
            {"_id": 0, "password": 0}
        ).to_list(100)
        conv["participants"] = participants
        
        last_msg = await db.messages.find_one(
            {"conversation_id": conv["id"], "is_deleted": False},
            {"_id": 0},
            sort=[("created_at", -1)]
        )
        conv["last_message"] = last_msg
    
    return conversations

@api_router.get("/conversations/{conv_id}", response_model=ConversationResponse)
async def get_conversation(conv_id: str, current_user: dict = Depends(get_current_user)):
    conv = await db.conversations.find_one(
        {"id": conv_id, "participant_ids": current_user["id"]},
        {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    
    participants = await db.users.find(
        {"id": {"$in": conv["participant_ids"]}},
        {"_id": 0, "password": 0}
    ).to_list(100)
    conv["participants"] = participants
    
    return conv

@api_router.put("/conversations/{conv_id}")
async def update_conversation(conv_id: str, update_data: dict, current_user: dict = Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id, "participant_ids": current_user["id"]})
    if not conv:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    
    allowed_fields = ["group_name", "group_avatar"]
    update_dict = {k: v for k, v in update_data.items() if k in allowed_fields}
    
    if update_dict:
        await db.conversations.update_one({"id": conv_id}, {"$set": update_dict})
    
    return {"message": "تم التحديث بنجاح"}

@api_router.delete("/conversations/{conv_id}")
async def delete_conversation(conv_id: str, current_user: dict = Depends(get_current_user)):
    conv = await db.conversations.find_one({"id": conv_id, "participant_ids": current_user["id"]})
    if not conv:
        raise HTTPException(status_code=404, detail="المحادثة غير موجودة")
    
    await db.conversations.delete_one({"id": conv_id})
    await db.messages.delete_many({"conversation_id": conv_id})
    
    return {"message": "تم حذف المحادثة بنجاح"}

# ==================== MESSAGE ROUTES ====================

@api_router.post("/messages", response_model=MessageResponse)
async def create_message(msg_data: MessageCreate, current_user: dict = Depends(get_current_user)):
    # Verify user is in conversation
    conv = await db.conversations.find_one({
        "id": msg_data.conversation_id,
        "participant_ids": current_user["id"]
    })
    if not conv:
        raise HTTPException(status_code=403, detail="غير مصرح لك بإرسال رسائل في هذه المحادثة")
    
    msg_id = str(uuid.uuid4())
    message = {
        "id": msg_id,
        "conversation_id": msg_data.conversation_id,
        "sender_id": current_user["id"],
        "sender_name": current_user["name"],
        "content": msg_data.content,
        "message_type": msg_data.message_type,
        "file_url": msg_data.file_url,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": None,
        "is_deleted": False
    }
    
    await db.messages.insert_one(message)
    
    # Update conversation timestamp
    await db.conversations.update_one(
        {"id": msg_data.conversation_id},
        {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return message

@api_router.get("/messages/{conv_id}", response_model=List[MessageResponse])
async def get_messages(conv_id: str, since: Optional[str] = None, current_user: dict = Depends(get_current_user)):
    # Verify user is in conversation
    conv = await db.conversations.find_one({
        "id": conv_id,
        "participant_ids": current_user["id"]
    })
    if not conv:
        raise HTTPException(status_code=403, detail="غير مصرح لك بمشاهدة هذه المحادثة")
    
    query = {"conversation_id": conv_id}
    if since:
        query["created_at"] = {"$gt": since}
    
    messages = await db.messages.find(query, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return messages

@api_router.put("/messages/{msg_id}")
async def update_message(msg_id: str, update_data: MessageUpdate, current_user: dict = Depends(get_current_user)):
    msg = await db.messages.find_one({"id": msg_id})
    if not msg:
        raise HTTPException(status_code=404, detail="الرسالة غير موجودة")
    
    if msg["sender_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="غير مصرح لك بتعديل هذه الرسالة")
    
    await db.messages.update_one(
        {"id": msg_id},
        {"$set": {
            "content": update_data.content,
            "updated_at": datetime.now(timezone.utc).isoformat()
        }}
    )
    
    return {"message": "تم التحديث بنجاح"}

@api_router.delete("/messages/{msg_id}")
async def delete_message(msg_id: str, current_user: dict = Depends(get_current_user)):
    msg = await db.messages.find_one({"id": msg_id})
    if not msg:
        raise HTTPException(status_code=404, detail="الرسالة غير موجودة")
    
    if msg["sender_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="غير مصرح لك بحذف هذه الرسالة")
    
    await db.messages.update_one(
        {"id": msg_id},
        {"$set": {"is_deleted": True, "content": "تم حذف هذه الرسالة"}}
    )
    
    return {"message": "تم حذف الرسالة بنجاح"}

# ==================== FILE UPLOAD ROUTES ====================

@api_router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    # Generate unique filename
    ext = file.filename.split(".")[-1] if "." in file.filename else ""
    filename = f"{uuid.uuid4()}.{ext}"
    filepath = UPLOAD_DIR / filename
    
    # Save file
    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Return URL
    file_url = f"/api/uploads/{filename}"
    return {"file_url": file_url, "filename": filename}

# ==================== ADMIN ROUTES ====================

@api_router.post("/admin/login")
async def admin_login(credentials: AdminLogin):
    if credentials.password != ADMIN_PASSWORD:
        raise HTTPException(status_code=401, detail="كلمة المرور غير صحيحة")
    
    token = jwt.encode(
        {"admin": True, "exp": datetime.now(timezone.utc) + timedelta(days=1)},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM
    )
    return {"token": token}

async def verify_admin(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if not payload.get("admin"):
            raise HTTPException(status_code=403, detail="صلاحيات المدير مطلوبة")
        return True
    except:
        raise HTTPException(status_code=401, detail="رمز غير صالح")

@api_router.get("/admin/users")
async def admin_get_users(is_admin: bool = Depends(verify_admin)):
    users = await db.users.find({}, {"_id": 0, "password": 0}).to_list(100)
    return users

@api_router.put("/admin/users/{user_id}")
async def admin_update_user(user_id: str, update_data: dict, is_admin: bool = Depends(verify_admin)):
    allowed_fields = ["name", "email", "bio", "is_active"]
    update_dict = {k: v for k, v in update_data.items() if k in allowed_fields}
    
    if update_dict:
        await db.users.update_one({"id": user_id}, {"$set": update_dict})
    
    return {"message": "تم التحديث بنجاح"}

@api_router.delete("/admin/users/{user_id}")
async def admin_delete_user(user_id: str, is_admin: bool = Depends(verify_admin)):
    await db.users.delete_one({"id": user_id})
    await db.messages.delete_many({"sender_id": user_id})
    return {"message": "تم حذف المستخدم بنجاح"}

@api_router.get("/admin/conversations")
async def admin_get_conversations(is_admin: bool = Depends(verify_admin)):
    conversations = await db.conversations.find({}, {"_id": 0}).to_list(100)
    
    for conv in conversations:
        participants = await db.users.find(
            {"id": {"$in": conv["participant_ids"]}},
            {"_id": 0, "password": 0}
        ).to_list(100)
        conv["participants"] = participants
        
        msg_count = await db.messages.count_documents({"conversation_id": conv["id"]})
        conv["message_count"] = msg_count
    
    return conversations

@api_router.get("/admin/conversations/{conv_id}/messages")
async def admin_get_conversation_messages(conv_id: str, is_admin: bool = Depends(verify_admin)):
    messages = await db.messages.find({"conversation_id": conv_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return messages

@api_router.delete("/admin/messages/{msg_id}")
async def admin_delete_message(msg_id: str, is_admin: bool = Depends(verify_admin)):
    await db.messages.delete_one({"id": msg_id})
    return {"message": "تم حذف الرسالة بنجاح"}

@api_router.get("/admin/stats")
async def admin_get_stats(is_admin: bool = Depends(verify_admin)):
    user_count = await db.users.count_documents({})
    conversation_count = await db.conversations.count_documents({})
    message_count = await db.messages.count_documents({})
    group_count = await db.conversations.count_documents({"is_group": True})
    
    return {
        "users": user_count,
        "conversations": conversation_count,
        "messages": message_count,
        "groups": group_count
    }

# ==================== SEARCH ROUTES ====================

@api_router.get("/search/users")
async def search_users(q: str, current_user: dict = Depends(get_current_user)):
    users = await db.users.find(
        {"$or": [
            {"name": {"$regex": q, "$options": "i"}},
            {"email": {"$regex": q, "$options": "i"}}
        ]},
        {"_id": 0, "password": 0}
    ).to_list(50)
    return users

@api_router.get("/search/messages")
async def search_messages(q: str, current_user: dict = Depends(get_current_user)):
    # Get user's conversations
    convs = await db.conversations.find(
        {"participant_ids": current_user["id"]},
        {"id": 1}
    ).to_list(100)
    conv_ids = [c["id"] for c in convs]
    
    messages = await db.messages.find(
        {
            "conversation_id": {"$in": conv_ids},
            "content": {"$regex": q, "$options": "i"},
            "is_deleted": False
        },
        {"_id": 0}
    ).to_list(100)
    
    return messages

# Include the router
app.include_router(api_router)

# Serve uploaded files
app.mount("/api/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
