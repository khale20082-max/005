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

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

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
    message_type: str = "text"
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

class FriendRequestCreate(BaseModel):
    to_user_id: str
    message: Optional[str] = ""

class FriendRequestResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    from_user_id: str
    from_user_name: str
    from_user_avatar: Optional[str] = ""
    to_user_id: str
    message: Optional[str] = ""
    status: str  # pending, accepted, rejected
    created_at: str

class PostCreate(BaseModel):
    content: str
    image_url: Optional[str] = None

class PostUpdate(BaseModel):
    content: Optional[str] = None
    image_url: Optional[str] = None

class PostResponse(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    user_id: str
    user_name: str
    user_avatar: Optional[str] = ""
    content: str
    image_url: Optional[str] = None
    likes: int = 0
    created_at: str
    updated_at: Optional[str] = None

class AIAssistantRequest(BaseModel):
    message: str
    conversation_context: Optional[List[dict]] = []

class AISettingsUpdate(BaseModel):
    name: Optional[str] = None
    subtitle: Optional[str] = None
    welcome_message: Optional[str] = None
    system_prompt: Optional[str] = None
    avatar: Optional[str] = None

class AdminLogin(BaseModel):
    password: str

# Banned names list
BANNED_NAMES = [
    "005", "٠٠٥", "00٥", "٠05", 
    "مارسيل", "مارسل", "marcel", "marsel", "marsil", "marseel",
    "مارسيـل", "مـارسيل", "مارسیل"
]

def is_name_banned(name: str) -> bool:
    """Check if name contains any banned words"""
    name_lower = name.lower().strip()
    for banned in BANNED_NAMES:
        if banned.lower() in name_lower:
            return True
    return False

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
    # Check for banned names
    if is_name_banned(user_data.name):
        raise HTTPException(status_code=400, detail="هذا الاسم غير مسموح به")
    
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="البريد الإلكتروني مسجل مسبقاً")
    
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
    
    user_response = {k: v for k, v in user.items() if k not in ["password", "_id"]}
    
    return {"token": token, "user": user_response}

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
    return {"token": token, "user": {k: v for k, v in user.items() if k != "password"}}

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

# ==================== FRIEND REQUEST ROUTES ====================

@api_router.post("/friend-requests", response_model=FriendRequestResponse)
async def send_friend_request(request_data: FriendRequestCreate, current_user: dict = Depends(get_current_user)):
    if request_data.to_user_id == current_user["id"]:
        raise HTTPException(status_code=400, detail="لا يمكنك إرسال طلب لنفسك")
    
    # Check if target user exists
    target_user = await db.users.find_one({"id": request_data.to_user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="المستخدم غير موجود")
    
    # Check for existing pending request
    existing = await db.friend_requests.find_one({
        "from_user_id": current_user["id"],
        "to_user_id": request_data.to_user_id,
        "status": "pending"
    })
    if existing:
        raise HTTPException(status_code=400, detail="يوجد طلب معلق بالفعل")
    
    # Check for existing conversation
    existing_conv = await db.conversations.find_one({
        "is_group": False,
        "participant_ids": {"$all": [current_user["id"], request_data.to_user_id], "$size": 2}
    })
    if existing_conv:
        raise HTTPException(status_code=400, detail="يوجد محادثة بينكما بالفعل")
    
    request_id = str(uuid.uuid4())
    friend_request = {
        "id": request_id,
        "from_user_id": current_user["id"],
        "from_user_name": current_user["name"],
        "from_user_avatar": current_user.get("avatar", ""),
        "to_user_id": request_data.to_user_id,
        "message": request_data.message or "",
        "status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat()
    }
    
    await db.friend_requests.insert_one(friend_request)
    return {k: v for k, v in friend_request.items() if k != "_id"}

@api_router.get("/friend-requests/received", response_model=List[FriendRequestResponse])
async def get_received_requests(current_user: dict = Depends(get_current_user)):
    requests = await db.friend_requests.find(
        {"to_user_id": current_user["id"], "status": "pending"},
        {"_id": 0}
    ).to_list(100)
    return requests

@api_router.get("/friend-requests/sent", response_model=List[FriendRequestResponse])
async def get_sent_requests(current_user: dict = Depends(get_current_user)):
    requests = await db.friend_requests.find(
        {"from_user_id": current_user["id"]},
        {"_id": 0}
    ).to_list(100)
    return requests

@api_router.put("/friend-requests/{request_id}/accept")
async def accept_friend_request(request_id: str, current_user: dict = Depends(get_current_user)):
    friend_request = await db.friend_requests.find_one({"id": request_id, "to_user_id": current_user["id"]})
    if not friend_request:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    
    if friend_request["status"] != "pending":
        raise HTTPException(status_code=400, detail="الطلب تمت معالجته مسبقاً")
    
    # Update request status
    await db.friend_requests.update_one({"id": request_id}, {"$set": {"status": "accepted"}})
    
    # Create conversation
    conv_id = str(uuid.uuid4())
    conversation = {
        "id": conv_id,
        "participant_ids": [friend_request["from_user_id"], current_user["id"]],
        "is_group": False,
        "group_name": None,
        "group_avatar": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": datetime.now(timezone.utc).isoformat()
    }
    await db.conversations.insert_one(conversation)
    
    return {"message": "تم قبول الطلب وإنشاء المحادثة", "conversation_id": conv_id}

@api_router.put("/friend-requests/{request_id}/reject")
async def reject_friend_request(request_id: str, current_user: dict = Depends(get_current_user)):
    friend_request = await db.friend_requests.find_one({"id": request_id, "to_user_id": current_user["id"]})
    if not friend_request:
        raise HTTPException(status_code=404, detail="الطلب غير موجود")
    
    await db.friend_requests.update_one({"id": request_id}, {"$set": {"status": "rejected"}})
    return {"message": "تم رفض الطلب"}

# ==================== CONVERSATION ROUTES ====================

@api_router.post("/conversations", response_model=ConversationResponse)
async def create_conversation(conv_data: ConversationCreate, current_user: dict = Depends(get_current_user)):
    participant_ids = list(set(conv_data.participant_ids + [current_user["id"]]))
    
    if conv_data.is_group and len(participant_ids) > 15:
        raise HTTPException(status_code=400, detail="الحد الأقصى للمجموعة 15 عضو")
    
    if not conv_data.is_group and len(participant_ids) == 2:
        existing = await db.conversations.find_one({
            "is_group": False,
            "participant_ids": {"$all": participant_ids, "$size": 2}
        }, {"_id": 0})
        if existing:
            participants = await db.users.find(
                {"id": {"$in": existing["participant_ids"]}},
                {"_id": 0, "password": 0}
            ).to_list(100)
            existing["participants"] = participants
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
    
    participants = await db.users.find(
        {"id": {"$in": participant_ids}},
        {"_id": 0, "password": 0}
    ).to_list(100)
    
    response = {k: v for k, v in conversation.items() if k != "_id"}
    response["participants"] = participants
    
    return response

@api_router.get("/conversations", response_model=List[ConversationResponse])
async def get_conversations(current_user: dict = Depends(get_current_user)):
    conversations = await db.conversations.find(
        {"participant_ids": current_user["id"]},
        {"_id": 0}
    ).sort("updated_at", -1).to_list(100)
    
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
    
    await db.conversations.update_one(
        {"id": msg_data.conversation_id},
        {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return {k: v for k, v in message.items() if k != "_id"}

@api_router.get("/messages/{conv_id}", response_model=List[MessageResponse])
async def get_messages(conv_id: str, since: Optional[str] = None, current_user: dict = Depends(get_current_user)):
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

# ==================== AI ASSISTANT ROUTES ====================

# Default AI Settings
DEFAULT_AI_SETTINGS = {
    "name": "مساعد خلودة المز",
    "subtitle": "تحدث مع الذكاء الاصطناعي",
    "welcome_message": "معك مساعد خلودة المز",
    "avatar": "",
    "system_prompt": """أنت مساعد ذكي ودود اسمك "مساعد خلودة المز". 
تساعد المستخدمين في:
- الإجابة على أسئلتهم
- المساعدة في صياغة الرسائل
- تقديم نصائح للتواصل الفعال
- المحادثة الودية والممتعة
- سرد النكت والقصص
ابدأ كل محادثة جديدة بقول: "معك مساعد خلودة المز"
رد دائماً بالعربية وبأسلوب لطيف وودود."""
}

async def get_ai_settings():
    settings = await db.ai_settings.find_one({"id": "main"}, {"_id": 0})
    if not settings:
        settings = {**DEFAULT_AI_SETTINGS, "id": "main"}
        await db.ai_settings.insert_one(settings)
    return settings

@api_router.get("/ai/settings")
async def get_ai_settings_api(current_user: dict = Depends(get_current_user)):
    settings = await get_ai_settings()
    return settings

@api_router.post("/ai/chat")
async def chat_with_ai(request_data: AIAssistantRequest, current_user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="مفتاح الذكاء الاصطناعي غير متوفر")
    
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        
        # Get AI settings
        settings = await get_ai_settings()
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"ai-chat-{current_user['id']}",
            system_message=settings.get("system_prompt", DEFAULT_AI_SETTINGS["system_prompt"])
        ).with_model("openai", "gpt-5.2")
        
        user_message = UserMessage(text=request_data.message)
        response = await chat.send_message(user_message)
        
        # Save conversation to database
        ai_msg_id = str(uuid.uuid4())
        ai_conversation = {
            "id": ai_msg_id,
            "user_id": current_user["id"],
            "user_name": current_user["name"],
            "user_message": request_data.message,
            "ai_response": response,
            "created_at": datetime.now(timezone.utc).isoformat()
        }
        await db.ai_conversations.insert_one(ai_conversation)
        
        return {"response": response, "success": True}
    
    except Exception as e:
        logging.error(f"AI Chat Error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"خطأ في المحادثة: {str(e)}")

@api_router.post("/ai/suggest")
async def get_ai_suggestion(request_data: AIAssistantRequest, current_user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="مفتاح الذكاء الاصطناعي غير متوفر")
    
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        
        context_text = ""
        if request_data.conversation_context:
            for msg in request_data.conversation_context[-10:]:
                sender = "أنت" if msg.get("is_mine") else msg.get("sender_name", "الآخر")
                context_text += f"{sender}: {msg.get('content', '')}\n"
        
        system_message = """أنت مساعد ذكي في تطبيق محادثات عربي. مهمتك:
1. اقتراح ردود مناسبة وطبيعية بالعربية
2. المساعدة في صياغة الرسائل
3. الرد بشكل مختصر ومفيد
4. استخدام لغة ودية ومهذبة
قدم 2-3 اقتراحات للرد إذا طُلب منك ذلك."""
        
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"ai-assist-{current_user['id']}",
            system_message=system_message
        ).with_model("openai", "gpt-5.2")
        
        user_prompt = f"""السياق السابق للمحادثة:
{context_text}

طلب المستخدم: {request_data.message}

قدم ردك أو اقتراحاتك:"""
        
        user_message = UserMessage(text=user_prompt)
        response = await chat.send_message(user_message)
        
        return {"response": response, "success": True}
    
    except Exception as e:
        logging.error(f"AI Assistant Error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"خطأ في المساعد الذكي: {str(e)}")

# ==================== FILE UPLOAD ROUTES ====================

@api_router.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    ext = file.filename.split(".")[-1] if "." in file.filename else ""
    filename = f"{uuid.uuid4()}.{ext}"
    filepath = UPLOAD_DIR / filename
    
    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    file_url = f"/api/uploads/{filename}"
    return {"file_url": file_url, "filename": filename}

# ==================== POSTS ROUTES ====================

@api_router.post("/posts", response_model=PostResponse)
async def create_post(post_data: PostCreate, current_user: dict = Depends(get_current_user)):
    if not post_data.content.strip():
        raise HTTPException(status_code=400, detail="محتوى المنشور مطلوب")
    
    post_id = str(uuid.uuid4())
    post = {
        "id": post_id,
        "user_id": current_user["id"],
        "user_name": current_user["name"],
        "user_avatar": current_user.get("avatar", ""),
        "content": post_data.content,
        "image_url": post_data.image_url,
        "likes": 0,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "updated_at": None
    }
    
    await db.posts.insert_one(post)
    return {k: v for k, v in post.items() if k != "_id"}

@api_router.get("/posts", response_model=List[PostResponse])
async def get_all_posts(limit: int = 50, current_user: dict = Depends(get_current_user)):
    """Get all posts (Public Feed)"""
    posts = await db.posts.find({}, {"_id": 0}).sort("created_at", -1).to_list(limit)
    return posts

@api_router.get("/posts/user/{user_id}", response_model=List[PostResponse])
async def get_user_posts(user_id: str, current_user: dict = Depends(get_current_user)):
    """Get posts by specific user"""
    posts = await db.posts.find({"user_id": user_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return posts

@api_router.get("/posts/{post_id}", response_model=PostResponse)
async def get_post(post_id: str, current_user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=404, detail="المنشور غير موجود")
    return post

@api_router.put("/posts/{post_id}", response_model=PostResponse)
async def update_post(post_id: str, update_data: PostUpdate, current_user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="المنشور غير موجود")
    
    if post["user_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="غير مصرح لك بتعديل هذا المنشور")
    
    update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
    update_dict["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.posts.update_one({"id": post_id}, {"$set": update_dict})
    
    updated_post = await db.posts.find_one({"id": post_id}, {"_id": 0})
    return updated_post

@api_router.delete("/posts/{post_id}")
async def delete_post(post_id: str, current_user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="المنشور غير موجود")
    
    # Only owner can delete their post
    if post["user_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="يمكنك حذف منشوراتك فقط")
    
    await db.posts.delete_one({"id": post_id})
    return {"message": "تم حذف المنشور بنجاح"}

@api_router.post("/posts/{post_id}/like")
async def like_post(post_id: str, current_user: dict = Depends(get_current_user)):
    post = await db.posts.find_one({"id": post_id})
    if not post:
        raise HTTPException(status_code=404, detail="المنشور غير موجود")
    
    await db.posts.update_one({"id": post_id}, {"$inc": {"likes": 1}})
    return {"message": "تم الإعجاب بالمنشور"}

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

@api_router.post("/admin/upload")
async def admin_upload_file(
    file: UploadFile = File(...),
    is_admin: bool = Depends(verify_admin)
):
    ext = file.filename.split(".")[-1] if "." in file.filename else ""
    filename = f"{uuid.uuid4()}.{ext}"
    filepath = UPLOAD_DIR / filename
    
    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    file_url = f"/api/uploads/{filename}"
    return {"file_url": file_url, "filename": filename}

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
    request_count = await db.friend_requests.count_documents({})
    post_count = await db.posts.count_documents({})
    
    return {
        "users": user_count,
        "conversations": conversation_count,
        "messages": message_count,
        "groups": group_count,
        "friend_requests": request_count,
        "posts": post_count
    }

# ==================== ADMIN POSTS ====================

@api_router.get("/admin/posts")
async def admin_get_posts(is_admin: bool = Depends(verify_admin)):
    posts = await db.posts.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return posts

@api_router.delete("/admin/posts/{post_id}")
async def admin_delete_post(post_id: str, is_admin: bool = Depends(verify_admin)):
    await db.posts.delete_one({"id": post_id})
    return {"message": "تم حذف المنشور بنجاح"}

# ==================== ADMIN AI SETTINGS ====================

@api_router.get("/admin/ai/settings")
async def admin_get_ai_settings(is_admin: bool = Depends(verify_admin)):
    settings = await get_ai_settings()
    return settings

@api_router.put("/admin/ai/settings")
async def admin_update_ai_settings(update_data: AISettingsUpdate, is_admin: bool = Depends(verify_admin)):
    update_dict = {k: v for k, v in update_data.model_dump().items() if v is not None}
    
    if update_dict:
        await db.ai_settings.update_one(
            {"id": "main"},
            {"$set": update_dict},
            upsert=True
        )
    
    return {"message": "تم تحديث إعدادات المساعد بنجاح"}

@api_router.get("/admin/ai/conversations")
async def admin_get_ai_conversations(is_admin: bool = Depends(verify_admin)):
    conversations = await db.ai_conversations.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return conversations

@api_router.delete("/admin/ai/conversations/{conv_id}")
async def admin_delete_ai_conversation(conv_id: str, is_admin: bool = Depends(verify_admin)):
    await db.ai_conversations.delete_one({"id": conv_id})
    return {"message": "تم حذف المحادثة بنجاح"}

@api_router.delete("/admin/ai/conversations")
async def admin_clear_ai_conversations(is_admin: bool = Depends(verify_admin)):
    await db.ai_conversations.delete_many({})
    return {"message": "تم حذف جميع محادثات الذكاء الاصطناعي"}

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
