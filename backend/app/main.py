
import bcrypt
import jwt
from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from .database import dbSess
from .models import User, Category, Ticket, Comment
from .TicketData import TicketAdd, TicketStatus, TicketPriority, TicketAssignee
from .UserData import UserReg, UserLog, PassChange, UserRole
from datetime import datetime, timedelta, timezone
from .config import sett
from .CommentData import CommentAdd
app = FastAPI(
    title="WebHub API"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)
#get

@app.get("/api/health")
def health_check():
    return {"status": "ok"}

security = HTTPBearer()

def checkToken(auth: HTTPAuthorizationCredentials = Depends(security)):
    try:
        data = jwt.decode(
            auth.credentials, sett.jwtKey, algorithms=["HS256"],
            options={"require": ["id", "exp"]}
        )
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Неверный токен")

    with dbSess() as sess:
        user = sess.get(User, data["id"])
        if user is None:
            raise HTTPException(status_code=401, detail="Пользователь не найден")
        return {"id": user.id, "name": user.name, "login": user.login, "role": user.role}


def checkAdmin(userData = Depends(checkToken)):
    if userData["role"] != "ADMIN":
        raise HTTPException(
            status_code=403,
            detail="Нет доступа"
        )

    return userData

def checkSysAdmin(userData = Depends(checkToken)):
    if userData["role"] not in ["ADMIN", "SYSADMIN"]:
        raise HTTPException(status_code=403, detail="Нет доступа")
    return userData


@app.patch("/api/admin/users/{userId}/role")
def changeUserRole(userId: int, data: UserRole, userData = Depends(checkAdmin)):
    if userId == userData["id"]:
        raise HTTPException(status_code=400, detail="Нельзя изменить собственную роль")

    with dbSess() as sess:
        # Блокируем записи администраторов до завершения изменения роли.
        admins = sess.query(User).filter(User.role == "ADMIN").order_by(User.id).with_for_update().all()
        if not any(admin.id == userData["id"] for admin in admins):
            raise HTTPException(status_code=403, detail="Нет доступа")
        user = sess.query(User).filter(User.id == userId).with_for_update().first()
        if user is None:
            raise HTTPException(status_code=404, detail="Пользователь не найден")
        if user.role == "ADMIN" and data.role != "ADMIN" and len(admins) <= 1:
            raise HTTPException(status_code=400, detail="Должен остаться хотя бы один администратор")
        if user.role == "SYSADMIN" and data.role != "SYSADMIN":
            sess.query(Ticket).filter(Ticket.assigneeId == userId).update({Ticket.assigneeId: None})
        user.role = data.role
        sess.commit()
        return {"message": "Роль изменена", "role": data.role}


#Админские запросы
@app.delete("/api/admin/tickets/{ticketId}")
def deleteAdminTicket(
    ticketId: int,
    userData = Depends(checkAdmin)
):
    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    comments = sess.query(Comment).filter(
        Comment.ticketId == ticketId
    ).all()

    for comment in comments:
        sess.delete(comment)

    sess.delete(ticket)
    sess.commit()
    sess.close()

    return {
        "message": "Заявка удалена"
    }

@app.get("/api/admin/assignees")
def getAssignees(userData = Depends(checkToken)):
    with dbSess() as sess:
        users = sess.query(User).filter(User.role == "SYSADMIN").order_by(User.name).all()
        return [{"id": user.id, "name": user.name, **({"login": user.login} if userData["role"] in ["ADMIN", "SYSADMIN"] else {})} for user in users]


@app.patch("/api/admin/tickets/{ticketId}/assignee")
def changeTicketAssignee(ticketId: int, data: TicketAssignee, userData = Depends(checkSysAdmin)):
    with dbSess() as sess:
        actor = sess.query(User).filter(User.id == userData["id"]).with_for_update().first()
        if actor is None or actor.role not in ["ADMIN", "SYSADMIN"]:
            raise HTTPException(status_code=403, detail="Нет доступа")
        if actor.role == "SYSADMIN" and data.assigneeId != actor.id:
            raise HTTPException(status_code=403, detail="Можно назначить только себя")
        assignee = None
        if data.assigneeId is not None:
            assignee = sess.query(User).filter(User.id == data.assigneeId).with_for_update().first()
            if assignee is None or assignee.role != "SYSADMIN":
                raise HTTPException(status_code=400, detail="Исполнителем может быть только системный администратор")
        ticket = sess.query(Ticket).filter(Ticket.id == ticketId).with_for_update().first()
        if ticket is None:
            raise HTTPException(status_code=404, detail="Заявка не найдена")
        if actor.role == "SYSADMIN" and (ticket.assigneeId not in [None, actor.id] or ticket.status == "DONE"):
            raise HTTPException(status_code=409, detail="Заявка уже назначена или выполнена")
        ticket.assigneeId = data.assigneeId
        result = {"assigneeId": data.assigneeId, "assigneeName": assignee.name if assignee else None}
        sess.commit()
        return result


@app.get("/api/admin/tickets")
def getAdminTickets(userData = Depends(checkSysAdmin)):
    return listSupportTickets()


@app.get("/api/support/my-tasks")
def getMyTasks(userData = Depends(checkSysAdmin)):
    if userData["role"] != "SYSADMIN":
        raise HTTPException(status_code=403, detail="Нет доступа")
    return listSupportTickets(userData["id"])


def listSupportTickets(assigneeId=None):
    sess = dbSess()
    query = sess.query(Ticket)
    if assigneeId is not None:
        query = query.filter(Ticket.assigneeId == assigneeId)
    tickets = query.order_by(Ticket.createdAt.desc()).all()

    result = []

    for ticket in tickets:
        assignee = sess.get(User, ticket.assigneeId) if ticket.assigneeId is not None else None
        user = sess.query(User).filter(
            User.id == ticket.userId
        ).first()

        category = sess.query(Category).filter(
            Category.id == ticket.categoryId
        ).first()

        result.append({
            "id": ticket.id,
            "userId": ticket.userId,
            "userName": user.name,
            "userLogin": user.login,
            "categoryId": ticket.categoryId,
            "category": category.name,
            "title": ticket.title,
            "text": ticket.text,
            "status": ticket.status,
            "priority": ticket.priority,
            "assigneeId": ticket.assigneeId,
            "assigneeName": assignee.name if assignee else None,
            "createdAt": ticket.createdAt
        })

    sess.close()

    return result

@app.patch("/api/admin/tickets/{ticketId}/status")
def changeTicketStatus(
    ticketId: int,
    data: TicketStatus,
    userData = Depends(checkSysAdmin)
):
    if data.status not in ["NEW", "IN_PROGRESS", "DONE"]:
        raise HTTPException(
            status_code=400,
            detail="Неверный статус"
        )

    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    ticket.status = data.status

    sess.commit()
    sess.close()

    return {
        "message": "Статус изменён"
    }

@app.patch("/api/admin/tickets/{ticketId}/priority")
def changeTicketPriority(
    ticketId: int,
    data: TicketPriority,
    userData = Depends(checkSysAdmin)
):
    if data.priority not in ["LOW", "NORMAL", "HIGH"]:
        raise HTTPException(
            status_code=400,
            detail="Неверный приоритет"
        )

    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    ticket.priority = data.priority

    sess.commit()
    sess.close()

    return {
        "message": "Приоритет изменён"
    }

@app.post("/api/admin/users")
def addUser(data: UserReg, userData = Depends(checkAdmin)):
    sess = dbSess()

    oldUser = sess.query(User).filter(
        User.login == data.login
    ).first()

    if oldUser is not None:
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Такой логин уже существует"
        )

    passHash = bcrypt.hashpw(
        data.userPass.encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")

    user = User(
        name=data.name,
        login=data.login,
        passHash=passHash,
        role=data.role
    )

    sess.add(user)
    sess.commit()
    sess.close()

    return {
        "message": "Пользователь создан"
    }


@app.get("/api/admin/users")
def getAdminUsers(userData = Depends(checkAdmin)):
    sess = dbSess()

    users = sess.query(User).order_by(
        User.id
    ).all()

    result = []

    for user in users:
        result.append({
            "id": user.id,
            "name": user.name,
            "login": user.login,
            "role": user.role
        })

    sess.close()

    return result

@app.delete("/api/admin/users/{userId}")
def deleteUser(userId: int, userData = Depends(checkAdmin)):
    sess = dbSess()

    user = sess.query(User).filter(
        User.id == userId
    ).first()

    if user is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Пользователь не найден"
        )

    if user.role == "ADMIN":
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Администратора удалить нельзя"
        )

    ticket = sess.query(Ticket).filter(
        Ticket.userId == userId
    ).first()

    if ticket is not None:
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Нельзя удалить пользователя, у которого есть заявки"
        )

    comment = sess.query(Comment).filter(
        Comment.userId == userId
    ).first()

    if comment is not None:
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Нельзя удалить пользователя, у которого есть комментарии"
        )

    sess.delete(user)
    sess.commit()
    sess.close()

    return {
        "message": "Пользователь удалён"
    }

@app.post("/api/tickets/{ticketId}/comments")
def addComment(
    ticketId: int,
    data: CommentAdd,
    userData = Depends(checkToken)
):
    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    if userData["role"] not in ["ADMIN", "SYSADMIN"] and ticket.userId != userData["id"]:
        sess.close()
        raise HTTPException(
            status_code=403,
            detail="Нет доступа"
        )

    if not data.text.strip():
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Комментарий пустой"
        )

    comment = Comment(
        ticketId=ticketId,
        userId=userData["id"],
        text=data.text
    )

    sess.add(comment)
    sess.commit()
    sess.close()

    return {
        "message": "Комментарий добавлен"
    }

@app.get("/api/tickets/{ticketId}/comments")
def getComments(
    ticketId: int,
    userData = Depends(checkToken)
):
    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    if userData["role"] not in ["ADMIN", "SYSADMIN"] and ticket.userId != userData["id"]:
        sess.close()
        raise HTTPException(
            status_code=403,
            detail="Нет доступа"
        )

    comments = sess.query(Comment).filter(
        Comment.ticketId == ticketId
    ).order_by(
        Comment.createdAt
    ).all()

    result = []

    for comment in comments:
        user = sess.query(User).filter(
            User.id == comment.userId
        ).first()

        result.append({
            "id": comment.id,
            "userId": comment.userId,
            "userName": user.name,
            "userRole": user.role,
            "text": comment.text,
            "createdAt": comment.createdAt
        })

    sess.close()

    return result

@app.delete("/api/tickets/{ticketId}")
def deleteTicket(ticketId: int, userData = Depends(checkToken)):
    sess = dbSess()

    ticket = sess.query(Ticket).filter(
        Ticket.id == ticketId,
        Ticket.userId == userData["id"]
    ).first()

    if ticket is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Заявка не найдена"
        )

    if ticket.status != "NEW":
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Можно удалить только новую заявку"
        )

    sess.delete(ticket)
    sess.commit()
    sess.close()

    return {
        "message": "Заявка удалена"
    }

@app.patch("/api/password")
def changePass(data: PassChange, userData = Depends(checkToken)):
    sess = dbSess()

    user = sess.query(User).filter(
        User.id == userData["id"]
    ).first()

    if user is None:
        sess.close()
        raise HTTPException(
            status_code=404,
            detail="Пользователь не найден"
        )

    oldOk = bcrypt.checkpw(
        data.oldPass.encode("utf-8"),
        user.passHash.encode("utf-8")
    )

    if not oldOk:
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Старый пароль неверный"
        )

    newHash = bcrypt.hashpw(
        data.newPass.encode("utf-8"),
        bcrypt.gensalt()
    ).decode("utf-8")

    user.passHash = newHash

    sess.commit()
    sess.close()

    return {
        "message": "Пароль изменён"
    }

@app.get("/api/me")
def getMe(data = Depends(checkToken)):
    return {
        "id": data["id"],
        "login": data["login"],
        "name": data["name"],
        "role": data["role"]
    }

#Категории список
@app.get("/api/categories")
def getCategories():
    sess = dbSess()
    cats = sess.query(Category).order_by(Category.id).all()
    data = []
    for cat in cats:
        data.append({
            "id": cat.id,
            "name": cat.name
        })
    sess.close()
    return data

#Вывод заявок пользователя
@app.get("/api/tickets")
def getTickets(userData = Depends(checkToken)):
    sess = dbSess()

    tickets = sess.query(Ticket).filter(
        Ticket.userId == userData["id"]
    ).order_by(Ticket.createdAt.desc()).all()

    data = []

    for ticket in tickets:
        assignee = sess.get(User, ticket.assigneeId) if ticket.assigneeId is not None else None
        cat = sess.query(Category).filter(
            Category.id == ticket.categoryId
        ).first()

        data.append({
            "id": ticket.id,
            "categoryId": ticket.categoryId,
            "category": cat.name,
            "title": ticket.title,
            "text": ticket.text,
            "status": ticket.status,
            "priority": ticket.priority,
            "assigneeId": ticket.assigneeId,
            "assigneeName": assignee.name if assignee else None,
            "createdAt": ticket.createdAt
        })

    sess.close()

    return data


#Вход пользователя
@app.post("/api/login")
def logUser(data: UserLog):
    sess = dbSess()

    user = sess.query(User).filter(User.login == data.login).first()

    if user is None:
        sess.close()
        raise HTTPException(
            status_code=401,
            detail="Неверный логин или пароль"
        )

    checkPass = bcrypt.checkpw(
        data.userPass.encode("utf-8"),
        user.passHash.encode("utf-8")
    )

    if not checkPass:
        sess.close()
        raise HTTPException(
            status_code=401,
            detail="Неверный логин или пароль"
        )

    userData = {
        "id": user.id,
        "name": user.name,
        "login": user.login,
        "role": user.role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=2)
    }
    tokenData = {
        "id": user.id,
        "login": user.login,
        "role": user.role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=2)
    }

    token = jwt.encode(
        tokenData,
        sett.jwtKey,
        algorithm="HS256"
    )

    sess.close()

    return {
        "message": "Вход выполнен",
        "token": token,
        "user": userData
    }



#Создание заявки
@app.post("/api/tickets")
def addTicket(data: TicketAdd, userData = Depends(checkToken)):
    sess = dbSess()

    cat = sess.query(Category).filter(Category.id == data.categoryId).first()

    if cat is None:
        sess.close()
        raise HTTPException(
            status_code=400,
            detail="Категория не найдена"
        )

    newTicket = Ticket(
        userId=userData["id"],
        categoryId=data.categoryId,
        title=data.title,
        text=data.text,
        priority=data.priority,
        status="NEW"
    )

    sess.add(newTicket)
    sess.commit()
    sess.refresh(newTicket)

    ticketId = newTicket.id

    sess.close()

    return {
        "message": "Заявка создана",
        "id": ticketId
    }