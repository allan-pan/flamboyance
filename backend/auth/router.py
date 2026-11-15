from typing import Annotated

from database import SessionDep
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from fastapi.responses import JSONResponse
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.exc import SQLAlchemyError

from . import services
from .models import UserCreate, UserPublic
from .security import (
    REFRESH_COOKIE_NAME,
    CurrentUser,
    authenticate_user,
    clear_auth_cookie,
    clear_refresh_cookie,
    create_access_token,
    get_password_hash,
    set_auth_cookie,
    set_refresh_cookie,
)

router = APIRouter(prefix="/oauth")


@router.get("/me")
async def auth(current_user: CurrentUser):
    return UserPublic(email=current_user.email)


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=UserPublic,
)
def register(session: SessionDep, new_user: UserCreate):
    try:
        user = services.create_user(
            session, new_user.email.lower(), get_password_hash(new_user.password)
        )
    except services.EmailTaken:
        raise HTTPException(status.HTTP_409_CONFLICT, "already registered")
    return UserPublic(email=user.email)


@router.post("/login", response_model=UserPublic)
def login(
    response: Response,
    session: SessionDep,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
):
    user = authenticate_user(session, form_data.username.lower(), form_data.password)
    if user is None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Incorrect email or password",
        )
    set_auth_cookie(response, create_access_token(user.id, user.email))
    set_refresh_cookie(response, services.create_refresh_token(session, user.id))
    return UserPublic(email=user.email)


@router.post("/refresh", response_model=UserPublic)
def refresh(
    response: Response,
    session: SessionDep,
    refresh_token: Annotated[str | None, Cookie(alias=REFRESH_COOKIE_NAME)] = None,
):
    rotated = None
    if refresh_token is not None:
        try:
            rotated = services.rotate_refresh_token(session, refresh_token)
        except SQLAlchemyError:
            session.rollback()
            rotated = None

    if rotated is None:
        failure = JSONResponse(
            status_code=status.HTTP_401_UNAUTHORIZED,
            content={"detail": "not authenticated"},
        )
        clear_auth_cookie(failure)
        clear_refresh_cookie(failure)
        return failure

    user, new_refresh_token = rotated
    set_auth_cookie(response, create_access_token(user.id, user.email))
    set_refresh_cookie(response, new_refresh_token)
    return UserPublic(email=user.email)


@router.post("/logout")
def logout(
    response: Response,
    session: SessionDep,
    refresh_token: Annotated[str | None, Cookie(alias=REFRESH_COOKIE_NAME)] = None,
):
    if refresh_token is not None:
        services.revoke_refresh_token(session, refresh_token)
    clear_auth_cookie(response)
    clear_refresh_cookie(response)
    return {"logged out": True}
