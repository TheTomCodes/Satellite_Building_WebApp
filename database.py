from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
import os
from dotenv import load_dotenv

# -------------------- LOAD ENV VARIABLES --------------------

load_dotenv()

# -------------------- DATABASE URL --------------------

DATABASE_URL = os.getenv("DATABASE_URL")

# -------------------- DATABASE ENGINE --------------------

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,   # Prevents stale connections
    echo=False            # Set True if you want SQL logs
)

# -------------------- SESSION --------------------

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# -------------------- BASE MODEL --------------------

Base = declarative_base()