from sqlalchemy.orm import Session
from database import SessionLocal
from models import User, Event, Registration, Payment
from datetime import datetime

# ✅ old models temporarily represent your old table structure
from old_models import OldRegistration, OldPayment  # you’ll create this file too


def migrate():
    db: Session = SessionLocal()

    print("🚀 Starting data migration...")

    old_regs = db.query(OldRegistration).all()
    for old in old_regs:
        # --- 1. create/get user ---
        user = db.query(User).filter(User.email == old.email).first()
        if not user:
            user = User(
                name=old.full_name,
                email=old.email,
                phone_number=old.contact,
            )
            db.add(user)
            db.commit()
            db.refresh(user)

        # --- 2. create/get event ---
        event = db.query(Event).filter(Event.title == old.event).first()
        if not event:
            event = Event(
                title=old.event,
                description="Imported from old data",
                date=datetime.utcnow().date(),
                time="00:00",
                location="Unknown",
                capacity=1000,
            )
            db.add(event)
            db.commit()
            db.refresh(event)

        # --- 3. insert new normalized registration ---
        reg = Registration(
            user_id=user.id,
            event_id=event.id,
            id_number=old.id_number,
            dob=old.dob,
            gender=old.gender,
            nationality=old.nationality,
            emergency_contact=old.emergency,
            club=old.club,
            tshirt_size=old.tshirt_size,
            dietary=old.dietary,
            medications=old.medications,
            age_category=old.age_category,
            terms=old.terms,
            status=old.status,
        )
        db.add(reg)
        db.commit()
        db.refresh(reg)

    # --- 4. migrate payments if needed ---
    old_pays = db.query(OldPayment).all()
    for pay in old_pays:
        new_pay = Payment(
            registration_id=pay.registration_id,
            amount=pay.amount,
            method=pay.method,
            status=pay.status,
            transaction_ref=pay.transaction_ref,
            created_at=pay.created_at or datetime.utcnow(),
        )
        db.add(new_pay)
    db.commit()

    print("✅ Migration completed successfully!")


if __name__ == "__main__":
    migrate()
