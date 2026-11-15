import hashlib
import os
import secrets
from datetime import timedelta
from uuid import UUID

from psycopg2.errorcodes import UNIQUE_VIOLATION
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, col, select

from .models import RefreshToken, User, utcnow

REFRESH_TOKEN_EXPIRE_DAYS = int(os.environ.get("REFRESH_TOKEN_EXPIRE_DAYS", "30"))


class EmailTaken(Exception):
    """email already taken"""


def get_user_by_email(session: Session, email: str):
    return session.exec(select(User).where(User.email == email)).first()


def create_user(session: Session, email: str, hashed_password: str):
    user = User(email=email, hashed_password=hashed_password)

    session.add(user)
    try:
        session.commit()
    except IntegrityError as e:
        session.rollback()
        if getattr(e.orig, "pgcode", None) == UNIQUE_VIOLATION:
            raise EmailTaken(email) from e
        raise
    session.refresh(user)
    return user


def generate_refresh_token() -> str:
    return secrets.token_urlsafe(32)


def hash_refresh_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode()).hexdigest()


def create_refresh_token(session: Session, user_id: UUID) -> str:
    raw_token = generate_refresh_token()
    now = utcnow()
    session.add(
        RefreshToken(
            user_id=user_id,
            token_hash=hash_refresh_token(raw_token),
            expires_at=now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    session.commit()
    return raw_token


def rotate_refresh_token(session: Session, raw_token: str) -> tuple[User, str] | None:
    now = utcnow()
    row = session.exec(
        select(RefreshToken)
        .where(RefreshToken.token_hash == hash_refresh_token(raw_token))
        .with_for_update()
    ).first()
    if row is None or row.revoked_at is not None or row.expires_at <= now:
        return None

    new_raw_token = generate_refresh_token()
    row.revoked_at = now
    session.add(row)
    session.add(
        RefreshToken(
            user_id=row.user_id,
            token_hash=hash_refresh_token(new_raw_token),
            expires_at=now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
        )
    )
    session.commit()

    user = session.get(User, row.user_id)
    if user is None:
        return None
    return user, new_raw_token


def revoke_refresh_token(session: Session, raw_token: str) -> None:
    row = session.exec(
        select(RefreshToken).where(
            RefreshToken.token_hash == hash_refresh_token(raw_token),
            col(RefreshToken.revoked_at).is_(None),
        )
    ).first()
    if row is None:
        return
    row.revoked_at = utcnow()
    session.add(row)
    session.commit()
