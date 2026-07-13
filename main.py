from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware

from database import engine, SessionLocal
import models
import schemas
import auth

# -------------------- CREATE TABLES --------------------
models.Base.metadata.create_all(bind=engine)

app = FastAPI()

# -------------------- CORS --------------------
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------- DB SESSION --------------------
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# =========================================================
# ======================== AUTH ============================
# =========================================================

@app.post("/register")
def register(user: schemas.UserRegister, db: Session = Depends(get_db)):
    existing = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")

    hashed_password = auth.hash_password(user.password)

    new_user = models.User(
        username=user.username,
        email=user.email,
        password=hashed_password
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {"message": "User registered successfully"}

@app.post("/login")
def login(user: schemas.UserLogin, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if not db_user:
        raise HTTPException(status_code=401, detail="Invalid credentials")

    if not auth.verify_password(user.password, db_user.password):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = auth.create_access_token({"user_id": db_user.id})

    return {
        "access_token": token,
        "token_type": "bearer",
        "user_id": db_user.id
    }

# =========================================================
# ===================== DETECTIONS ========================
# =========================================================

@app.post("/save-detection")
def save_detection(
    image_url: str, 
    buildings_detected: int, 
    user_id: int, 
    detection_type: str = "building", 
    db: Session = Depends(get_db)
):
    """
    FIXED: Now accepts parameters from the URL (Query Params).
    This matches your log: /save-detection?image_url=...
    """
    new_detection = models.Detection(
        user_id=user_id,
        image_url=image_url,
        buildings_detected=buildings_detected,
        detection_type=detection_type 
    )

    db.add(new_detection)
    db.commit()

    return {"message": f"{detection_type} detection saved successfully"}

@app.get("/history/{user_id}")
def get_history(user_id: int, db: Session = Depends(get_db)):
    detections = db.query(models.Detection).filter(
        models.Detection.user_id == user_id
    ).order_by(models.Detection.created_at.desc()).all()

    history = []
    for d in detections:
        history.append({
            "image_url": d.image_url,
            "buildings_detected": d.buildings_detected,
            "detection_type": d.detection_type,
            "date": d.created_at
        })

    return history

@app.get("/analytics/{user_id}")
def get_analytics(user_id: int, db: Session = Depends(get_db)):
    detections = db.query(models.Detection).filter(
        models.Detection.user_id == user_id
    ).all()

    total_images = len(detections)
    
    # Calculate separate totals for buildings and solar panels
    total_buildings = sum(d.buildings_detected for d in detections if d.detection_type == "building")
    total_solar = sum(d.buildings_detected for d in detections if d.detection_type == "solar")

    return {
        "total_images_processed": total_images,
        "total_buildings_detected": total_buildings,
        "total_solar_panels_detected": total_solar
    }

# =========================================================
# ===================== PROFILE ===========================
# =========================================================

@app.get("/profile/{user_id}")
def get_profile(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "username": user.username,
        "email": user.email
    }

@app.put("/update-profile/{user_id}")
def update_profile(user_id: int, user_data: schemas.UserUpdate, db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    
    if not db_user:
        raise HTTPException(status_code=404, detail="User not found")

    username_check = db.query(models.User).filter(
        models.User.username == user_data.username, 
        models.User.id != user_id
    ).first()
    
    if username_check:
        raise HTTPException(status_code=400, detail="Username already taken")

    db_user.username = user_data.username
    db_user.email = user_data.email

    if user_data.password:
        db_user.password = auth.hash_password(user_data.password)

    try:
        db.commit()
        db.refresh(db_user)
        return {"message": "Profile updated successfully", "username": db_user.username}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

# =========================================================
# ===================== ADMIN PANEL =======================
# =========================================================

@app.get("/admin/dashboard")
def admin_dashboard(db: Session = Depends(get_db)):
    total_users = db.query(models.User).count()
    detections = db.query(models.Detection).all()

    total_images = len(detections)
    total_buildings = sum(d.buildings_detected for d in detections)

    return {
        "total_users": total_users,
        "total_images_processed": total_images,
        "total_buildings_detected": total_buildings
    }

@app.get("/admin/users")
def get_all_users(db: Session = Depends(get_db)):
    users = db.query(models.User).all()
    data = []

    for u in users:
        detections = db.query(models.Detection).filter(
            models.Detection.user_id == u.id
        ).all()

        total_images = len(detections)
        total_buildings = sum(d.buildings_detected for d in detections)

        data.append({
            "id": u.id,
            "username": u.username,
            "email": u.email,
            "total_images": total_images,
            "total_buildings": total_buildings
        })

    return data

@app.delete("/admin/delete-user/{user_id}")
def delete_user(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(
        models.User.id == user_id
    ).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(user)
    db.commit()

    return {"message": "User deleted successfully"}