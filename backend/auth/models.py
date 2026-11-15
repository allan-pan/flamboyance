from datetime import UTC, datetime
from uuid import UUID

from pydantic import EmailStr
from sqlalchemy import CheckConstraint, DateTime, text
from sqlmodel import Field, SQLModel


def utcnow():
    return datetime.now(UTC)


class User(SQLModel, table=True):
    __tablename__ = "users"  # type: ignore[assignment]
    __table_args__ = (
        CheckConstraint("email = lower(email)", name="email_is_lowercase"),
    )

    id: UUID = Field(
        default=None,
        primary_key=True,
        sa_column_kwargs={
            "server_default": text("uuidv7()"),
        },
    )
    email: str = Field(unique=True)
    hashed_password: str
    created_at: datetime = Field(
        default_factory=utcnow, sa_type=DateTime(timezone=True)
    )


class RefreshToken(SQLModel, table=True):
    __tablename__ = "refresh_tokens"  # type: ignore[assignment]

    id: UUID = Field(
        default=None,
        primary_key=True,
        sa_column_kwargs={
            "server_default": text("uuidv7()"),
        },
    )
    user_id: UUID = Field(foreign_key="users.id", index=True, ondelete="CASCADE")
    token_hash: str = Field(unique=True, index=True, max_length=64)
    created_at: datetime = Field(
        default_factory=utcnow, sa_type=DateTime(timezone=True)
    )
    expires_at: datetime = Field(sa_type=DateTime(timezone=True))
    revoked_at: datetime | None = Field(default=None, sa_type=DateTime(timezone=True))


class UserPublic(SQLModel):
    email: EmailStr


class UserCreate(SQLModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
