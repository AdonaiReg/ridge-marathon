from sqlalchemy import Column, Integer, String, Boolean, Date, Float
from database import Base

class OldRegistration(Base):
    __tablename__ = "registrations_old"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(100))
    id_number = Column(String(50))
    dob = Column(Date)
    gender = Column(String(20))
    nationality = Column(String(50))
    contact = Column(String(30))
    email = Column(String(100))
    emergency = Column(String(30))
    club = Column(String(100))
    tshirt_size = Column(String(10))
    dietary = Column(String(255))
    medications = Column(String(255))
    age_category = Column(String(30))
    terms = Column(Boolean)
    event = Column(String(50))
    status = Column(String(50))


class OldPayment(Base):
    __tablename__ = "payments_old"

    id = Column(Integer, primary_key=True, index=True)
    registration_id = Column(Integer)
    full_name = Column(String(100))
    email = Column(String(100))
    amount = Column(Float)
    method = Column(String(50))
    status = Column(String(50))
    transaction_ref = Column(String(100))
