from pydantic import BaseModel
from typing import Literal


class UserReg(BaseModel):
    name: str
    login: str
    userPass: str
    role: Literal["USER", "SYSADMIN", "ADMIN"] = "USER"

class UserLog(BaseModel):
    login: str
    userPass: str

class PassChange(BaseModel):
    oldPass: str
    newPass: str

class UserRole(BaseModel):
    role: Literal["USER", "SYSADMIN", "ADMIN"]
