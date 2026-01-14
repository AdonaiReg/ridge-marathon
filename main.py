from fastapi import FastAPI, Depends, HTTPException, status, Request, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func
from datetime import date, datetime
from typing import Optional
import models
from database import engine, SessionLocal

# ===========================================================
# 🚀 APP INITIALIZATION
# ===========================================================
app = FastAPI()

# Create all tables
models.Base.metadata.create_all(bind=engine)

# ===========================================================
# 🌐 CORS SETTINGS
# ===========================================================
origins = [
    "http://127.0.0.1:5501",
    "http://localhost:5501",
    "http://127.0.0.1:8000",
    "http://127.0.0.1:8001",
    "http://localhost:8000",
    "http://localhost:8001",
    "*"  # optional
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static files (optional for QR dashboard frontend)
app.mount("/static", StaticFiles(directory="static"), name="static")
app.mount("/images", StaticFiles(directory="images"), name="images")

# ===========================================================
# 🧩 DEPENDENCIES
# ===========================================================
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

# ===========================================================
# 📦 SCHEMAS
# ===========================================================
class UserCreate(BaseModel):
    name: str
    email: str
    phone_number: str

class EventCreate(BaseModel):
    title: str
    description: Optional[str] = None
    date: date
    time: str
    location: str
    capacity: int

class RegistrationCreate(BaseModel):
    user_id: int
    event_id: int
    id_number: str
    dob: date
    gender: str
    nationality: str
    emergency_contact: str
    club: Optional[str] = None
    tshirt_size: str
    dietary: Optional[str] = None
    medications: Optional[str] = None
    age_category: str
    terms: bool
    status: Optional[str] = "pending"

class TicketCreate(BaseModel):
    event_id: int
    ticket_type: str
    price: float
    available_quantity: int

class PaymentCreate(BaseModel):
    registration_id: int
    amount: float
    method: str
    status: str = "pending"
    transaction_ref: str

class RaceResultCreate(BaseModel):
    registration_id: int
    event_id: int
    split_type: str  # Start, Midpoint, Finish
    recorded_by: Optional[str] = "scanner_1"

# ===========================================================
# 🌍 ROUTES
# ===========================================================
@app.get("/")
def home():
    return {"message": "FastAPI backend running successfully 🚀"}

# ---- User Routes (supports /user/ and /api/user/) ----
@app.post("/user/", status_code=status.HTTP_200_OK)
def create_or_get_user(user: UserCreate, db: Session = Depends(get_db)):
    email_norm = user.email.strip().lower()

@app.post("/api/user/", status_code=status.HTTP_200_OK)
def create_or_get_user_api(user: UserCreate, db: Session = Depends(get_db)):
    email_norm = user.email.strip().lower()

    # basic backend email check (you already do frontend)
    if "@" not in email_norm or not email_norm.endswith(".com"):
        raise HTTPException(status_code=400, detail="Invalid email (must end with .com)")

    existing_user = (
        db.query(models.User)
        .filter(func.lower(models.User.email) == email_norm)
        .first()
    )
    if existing_user:
        return {
            "id": existing_user.id,
            "name": existing_user.name,
            "email": existing_user.email,
            "phone_number": existing_user.phone_number
        }

    db_user = models.User(
        name=user.name.strip(),
        email=email_norm,
        phone_number=user.phone_number.strip()
    )

    try:
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return {
            "id": db_user.id,
            "name": db_user.name,
            "email": db_user.email,
            "phone_number": db_user.phone_number
        }
    except IntegrityError:
        db.rollback()
        # if you add UNIQUE(email) later, this catches it cleanly
        existing_user = (
            db.query(models.User)
            .filter(func.lower(models.User.email) == email_norm)
            .first()
        )
        if existing_user:
            return {
                "id": existing_user.id,
                "name": existing_user.name,
                "email": existing_user.email,
                "phone_number": existing_user.phone_number
            }
        raise HTTPException(status_code=500, detail="Failed to create user")

# ---- Event Routes ----
@app.post("/event/", status_code=status.HTTP_201_CREATED)
def create_event(event: EventCreate, db: Session = Depends(get_db)):
    db_event = models.Event(**event.dict())
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event

@app.get("/event/{event_id}", status_code=status.HTTP_200_OK)
def read_event(event_id: int, db: Session = Depends(get_db)):
    event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event

# ---- Registration Routes (supports /register/ and /api/register/) ----
@app.post("/register/", status_code=status.HTTP_201_CREATED)
@app.post("/api/register/", status_code=status.HTTP_201_CREATED)
def register_user(reg: RegistrationCreate, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == reg.user_id).first()
    event = db.query(models.Event).filter(models.Event.id == reg.event_id).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    # ✅ backend DOB check: must be 15+
    today = date.today()
    age = today.year - reg.dob.year - ((today.month, today.day) < (reg.dob.month, reg.dob.day))
    if age < 15:
        raise HTTPException(status_code=400, detail="Registrant must be 15 years or older")

    # ✅ BLOCK DUPLICATE REGISTRATION BY EMAIL (overall)
    # Since user is tied to email (create_or_get_user), blocking by user_id blocks by email too.
    existing = (
        db.query(models.Registration)
        .filter(models.Registration.user_id == reg.user_id)
        .first()
    )
    if existing:
        raise HTTPException(status_code=409, detail="User already registered")

    new_reg = models.Registration(**reg.dict())

    try:
        db.add(new_reg)
        db.commit()
        db.refresh(new_reg)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="User already registered")

    return {
        "message": "Registration successful",
        "registration_id": new_reg.id,
        "user": user.name,
        "event": getattr(event, "title", "Event"),
    }

# ---- Ticket Routes ----
@app.post("/ticket/", status_code=status.HTTP_201_CREATED)
def create_ticket(ticket: TicketCreate, db: Session = Depends(get_db)):
    event = db.query(models.Event).filter(models.Event.id == ticket.event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    db_ticket = models.Ticket(**ticket.dict())
    db.add(db_ticket)
    db.commit()
    db.refresh(db_ticket)
    return db_ticket

# ✅ Get latest payments (for dashboard) — FIXED (uses registration.user)
@app.get("/dashboard/payments")
def get_recent_payments(db: Session = Depends(get_db)):
    payments = (
        db.query(models.Payment)
        .order_by(models.Payment.id.desc())
        .limit(10)
        .all()
    )

    result = []
    for p in payments:
        registration = (
            db.query(models.Registration)
            .options(joinedload(models.Registration.user))
            .filter(models.Registration.id == p.registration_id)
            .first()
        )

        result.append({
            "name": registration.user.name if registration and registration.user else "Unknown",
            "email": registration.user.email if registration and registration.user else "—",
            "method": p.method,
            "amount": p.amount,
            "status": p.status
        })

    return {"latest": result}

# ===========================================================
# 🧮 DASHBOARD ROUTES
# ===========================================================
@app.get("/dashboard/data")
def get_dashboard_data(db: Session = Depends(get_db)):
    registrations = db.query(models.Registration).options(
        joinedload(models.Registration.user),
        joinedload(models.Registration.event)
    ).all()

    total = len(registrations)
    paid = len([r for r in registrations if r.status == "paid"])
    registered = len([r for r in registrations if r.status == "registered"])
    pending = len([r for r in registrations if r.status == "pending"])

    latest = [
        {
            "name": r.user.name if r.user else "Unknown",
            "event": r.event.title if r.event else "N/A",
            "email": r.user.email if r.user else "N/A",
            "contact": r.user.phone_number if r.user else "N/A",
            "tshirt_size": r.tshirt_size,
            "club": r.club or "—",
            "age_category": r.age_category or "—",
            "status": r.status or "pending",
        } for r in registrations[-10:]
    ]

    return {
        "summary": {"total": total, "paid": paid, "registered": registered, "pending": pending},
        "latest": latest
    }

# ===========================================================
# 🏁 SCAN SYSTEM (WebSocket + Live Updates + DB Save)
# ===========================================================
connections = []  # live dashboards
results = {}      # in-memory cache for recent scans

@app.websocket("/ws/results")
async def ws_results(websocket: WebSocket):
    await websocket.accept()
    connections.append(websocket)
    print("✅ Dashboard connected:", len(connections))

    for bib, result in results.items():
        await websocket.send_json(result)

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if websocket in connections:
            connections.remove(websocket)
        print("❌ Dashboard disconnected:", len(connections))

@app.post("/api/record")
async def record_time(req: Request, db: Session = Depends(get_db)):
    data = await req.json()
    bib = data.get("bib")
    split = data.get("split", "Finish")
    now = datetime.now()

    result = {"bib": bib, "split": split, "time": now.strftime("%H:%M:%S")}

    # fetch registration (+ relationships)
    reg = (
        db.query(models.Registration)
        .options(joinedload(models.Registration.user), joinedload(models.Registration.event))
        .filter(models.Registration.id == bib)
        .first()
    )

    if reg:
        name = reg.user.name if reg.user else "Unknown"
        category = reg.event.title if reg.event else "Unknown"
        result.update({"name": name, "category": category})

        new_result = models.RaceResult(
            registration_id=reg.id,
            event_id=reg.event_id,
            split_type=split,
            scan_time=now,
            recorded_by="scanner_device_1"
        )
        db.add(new_result)
        db.commit()
        db.refresh(new_result)
        print(f"✅ Saved scan to DB for {name} ({category})")
    else:
        result.update({"name": "Unregistered", "category": "Unknown"})
        print(f"⚠️ No registration found for bib {bib}")

    results[bib] = result
    await broadcast(result)
    return {"status": "recorded", "result": result}

@app.get("/api/results")
def get_results(db: Session = Depends(get_db)):
    full_results = []
    for bib, result in results.items():
        reg = (
            db.query(models.Registration)
            .options(joinedload(models.Registration.user), joinedload(models.Registration.event))
            .filter(models.Registration.id == bib)
            .first()
        )
        if reg:
            result.update({
                "name": reg.user.name if reg.user else "Unknown",
                "category": reg.event.title if reg.event else "Unknown"
            })
        full_results.append(result)
    return full_results

@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "ridge-marathon-backend"}

async def broadcast(message: dict):
    for conn in connections:
        try:
            await conn.send_json(message)
        except:
            pass
