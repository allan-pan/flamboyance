import os
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Cookie, Depends, HTTPException, Response, status
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash
from sqlmodel import Session

from . import services
from .services import REFRESH_TOKEN_EXPIRE_DAYS

SECRET_KEY = os.environ.get("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("key is not set")

ALGORITHM = os.environ.get("ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))

COOKIE_NAME = "token"
REFRESH_COOKIE_NAME = "refresh"
REFRESH_COOKIE_PATH = "/oauth"

COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "false").lower() == "true"

password_hash = PasswordHash.recommended()

DUMMY_HASH = password_hash.hash("timingdummypassword")


def get_password_hash(password: str):
    return password_hash.hash(password)


def authenticate_user(session: Session, email: str, password: str):
    user = services.get_user_by_email(session, email)
    if user is None:
        password_hash.verify(password, DUMMY_HASH)
        return None
    if not password_hash.verify(password, user.hashed_password):
        return None
    return user


def create_access_token(user_id: UUID | str, email: str):
    now = datetime.now(UTC)
    pl = {
        "sub": str(user_id),
        "email": email,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    }
    return jwt.encode(pl, SECRET_KEY, algorithm=ALGORITHM)


def set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/",
    )


def clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(
        key=COOKIE_NAME,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )


def set_refresh_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=token,
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path=REFRESH_COOKIE_PATH,
    )


def clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=REFRESH_COOKIE_PATH,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )


@dataclass(frozen=True)
class AuthenticatedUser:
    id: UUID
    email: str


def get_current_user(
    token: Annotated[str | None, Cookie(alias=COOKIE_NAME)] = None,
) -> AuthenticatedUser:
    if token is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")
    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sub", "email"]},
        )
        return AuthenticatedUser(id=UUID(payload["sub"]), email=payload["email"])
    except (InvalidTokenError, TypeError, ValueError):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")


CurrentUser = Annotated[AuthenticatedUser, Depends(get_current_user)]
