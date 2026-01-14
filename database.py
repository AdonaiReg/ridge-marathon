from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base
import os
from dotenv import load_dotenv

load_dotenv()

# Get database URL from .env or use default
DATABASE_URL = os.getenv('DATABASE_URL', 'mysql+pymysql://ridge_user:RidgeStrongPassword123!@localhost:3306/ridge_marathon')

# Create engine with connection pool settings
engine = create_engine(
    DATABASE_URL,
    pool_size=10,           # Number of connections to keep open
    max_overflow=20,        # Number of connections to allow in overflow
    pool_recycle=3600,      # Recycle connections after 1 hour (less than wait_timeout)
    pool_pre_ping=True,     # Enable connection health checks
    pool_timeout=30,        # Seconds to wait before giving up on getting a connection
    echo=False              # Set to True for debugging SQL queries
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()
