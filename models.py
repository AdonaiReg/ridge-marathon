from sqlalchemy import Column, Integer, String, Boolean, Date, Float, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime


# ---------------------- USER MODEL ----------------------
class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    phone_number = Column(String(30), nullable=False)

    registrations = relationship("Registration", back_populates="user")


# ---------------------- EVENT MODEL ----------------------
class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(100), nullable=False)
    description = Column(String(255))
    date = Column(Date, nullable=False)
    time = Column(String(50))
    location = Column(String(100))
    capacity = Column(Integer)

    tickets = relationship("Ticket", back_populates="event")
    registrations = relationship("Registration", back_populates="event")


# ---------------------- REGISTRATION MODEL ----------------------
class Registration(Base):
    __tablename__ = "registrations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)

    id_number = Column(String(50), nullable=False)
    dob = Column(Date, nullable=False)
    gender = Column(String(20), nullable=False)
    nationality = Column(String(50), nullable=False)
    emergency_contact = Column(String(30), nullable=False)
    club = Column(String(100))
    tshirt_size = Column(String(10), nullable=False)
    dietary = Column(String(255))
    medications = Column(String(255))
    age_category = Column(String(30), nullable=False)
    terms = Column(Boolean, nullable=False)
    status = Column(String(50), default="pending")

    user = relationship("User", back_populates="registrations")
    event = relationship("Event", back_populates="registrations")
    payments = relationship("Payment", back_populates="registration")


# ---------------------- TICKET MODEL ----------------------
class Ticket(Base):
    __tablename__ = "tickets"

    id = Column(Integer, primary_key=True, index=True)
    event_id = Column(Integer, ForeignKey("events.id"), nullable=False)
    ticket_type = Column(String(50))
    price = Column(Float)
    available_quantity = Column(Integer)

    event = relationship("Event", back_populates="tickets")


# ---------------------- PAYMENT MODEL ----------------------
class Payment(Base):
    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    registration_id = Column(Integer, ForeignKey("registrations.id"), nullable=False)
    amount = Column(Float, nullable=False)
    method = Column(String(50), nullable=False)
    status = Column(String(50), nullable=False)  # pending, paid, failed
    transaction_ref = Column(String(100), unique=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    registration = relationship("Registration", back_populates="payments")
