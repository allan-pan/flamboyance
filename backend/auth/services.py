from psycopg2.errorcodes import UNIQUE_VIOLATION
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from .models import User


class EmailTaken(Exception):
    """email already taken"""


def get_user_by_email(session: Session, email: str):
    return session.exec(select(User).where(User.email == email)).first()


def get_user_by_id(session: Session, user_id: str):
    return session.get(User, user_id)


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
