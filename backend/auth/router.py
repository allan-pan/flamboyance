from typing import Annotated

from database import SessionDep
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from . import services
from .models import UserCreate, UserPublic
from .security import (
    CurrentUser,
    authenticate_user,
    clear_auth_cookie,
    create_access_token,
    get_password_hash,
    set_auth_cookie,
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
    return UserPublic(email=user.email)


@router.post("/logout")
def logout(response: Response):
    clear_auth_cookie(response)
    return {"logged out": True}
