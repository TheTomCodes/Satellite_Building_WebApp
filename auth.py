from datetime import datetime, timedelta
from jose import jwt
from passlib.context import CryptContext
import os
from dotenv import load_dotenv

# -------------------- LOAD ENV VARIABLES --------------------

load_dotenv()

SECRET_KEY = os.getenv("SECRET_KEY")
ALGORITHM = os.getenv("ALGORITHM")

# -------------------- PASSWORD HASHING CONFIG --------------------

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

# -------------------- HASH PASSWORD --------------------

def hash_password(password: str):
    """
    Hash a user's password before saving to database
    """
    return pwd_context.hash(password)

# -------------------- VERIFY PASSWORD --------------------

def verify_password(plain: str, hashed: str):
    """
    Compare plain password with hashed password
    """
    return pwd_context.verify(plain, hashed)

# -------------------- CREATE ACCESS TOKEN --------------------

def create_access_token(data: dict):
    """
    Creates JWT token for user authentication.
    Token expires in 60 minutes.
    """

    expire = datetime.utcnow() + timedelta(minutes=60)

    # Copy data so original dict is not modified
    to_encode = data.copy()
    to_encode.update({"exp": expire})

    encoded_jwt = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return encoded_jwt