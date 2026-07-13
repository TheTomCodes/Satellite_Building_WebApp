from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime

# --- AUTH SCHEMAS ---
class UserRegister(BaseModel):
    username: str
    email: EmailStr
    password: str

class UserLogin(BaseModel):
    username: str
    password: str

class UserUpdate(BaseModel):
    username: str
    email: EmailStr
    password: Optional[str] = None

# --- NEW: DETECTION SCHEMA (This fixes the 422 error) ---
class DetectionCreate(BaseModel):
    image_url: str
    buildings_detected: int
    user_id: int
    detection_type: str = "building" # Can be 'building' or 'solar'