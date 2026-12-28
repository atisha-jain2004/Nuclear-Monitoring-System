
import os
from datetime import datetime, timedelta, timezone

from jose import jwt, JWTError
from passlib.context import CryptContext
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from .database import get_db
from .models import User


SECRET_KEY = os.getenv("FACILITY_JWT_SECRET")

if not SECRET_KEY:
    SECRET_KEY = "local-only-change-this-secret-before-deployment"

ALGORITHM = "HS256"
TOKEN_HOURS = int(os.getenv("FACILITY_TOKEN_HOURS", "8"))

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return pwd_context.verify(password, hashed)
    except (ValueError, TypeError):
        return False


def create_token(user: User) -> str:
    payload = {
        "sub": str(user.id),
        "role": user.role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db)
) -> User:

    if not credentials:
        raise HTTPException(status_code=401, detail="Please sign in")

    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        user = db.get(User, int(payload["sub"]))

    except (JWTError, ValueError, KeyError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session"
        )

    if not user:
        raise HTTPException(status_code=401, detail="Account not found")

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Your account has been deactivated"
        )

    return user


def require_roles(*allowed_roles):
    def role_checker(user: User = Depends(current_user)):
        if user.role not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="You do not have permission to perform this action"
            )
        return user

    return role_checker
