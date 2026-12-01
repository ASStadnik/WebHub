import { useEffect, useState } from 'react'
import './Admin.css'
import { roleNames } from '../roles.js'
import AddUserModal from '../components/AddUserModal.jsx'
import { apiFetch } from '../api.js'
import TicketFilters, { filterTickets, emptyFilters } from '../components/TicketFilters.jsx'

function Admin({ currentUser, onlyAssigned = false }) {
    const [taskFilter, setTaskFilter] = useState("ACTIVE")
    const [loadError, setLoadError] = useState("")
    const [loading, setLoading] = useState(true)
    const isAdmin = currentUser.role === 'ADMIN'
    const [roleDrafts, setRoleDrafts] = useState({})
    const [assignees, setAssignees] = useState([])
    const [assigning, setAssigning] = useState({})
    const [tickets, setTickets] = useState([])
    const [filters, setFilters] = useState(emptyFilters)
    const [users, setUsers] = useState([])
    const [showAddUser, setShowAddUser] = useState(false)
    const [section, setSection] = useState('tickets')
    const [openTicketId, setOpenTicketId] = useState(null)
    const [comments, setComments] = useState([])
    const [commentText, setCommentText] = useState('')


    useEffect(() => {
        const token = localStorage.getItem('token')

        if (!token) {
            return
        }

        let active = true
        function loadTickets() {
        apiFetch(onlyAssigned ? '/api/support/my-tasks' : '/api/admin/tickets', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка загрузки заявок')
                }

                return res.json()
            })
            .then(data => {
                if (active) { setTickets(data); setLoadError('') }
            })
            .catch(err => {
                if (active) setLoadError(err.message)
            }).finally(() => { if (active) setLoading(false) })
        }
        loadTickets()
        if (onlyAssigned) {
            const timer = setInterval(loadTickets, 10000)
            window.addEventListener('focus', loadTickets)
            return () => { active = false; clearInterval(timer); window.removeEventListener('focus', loadTickets) }
        }


        if (!isAdmin) return
        loadAssignees()

        apiFetch('/api/admin/users', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка загрузки пользователей')
                }

                return res.json()
            })
            .then(data => {
                setUsers(data)
            })
            .catch(err => {
                console.log(err)
                setUsers([])
            })

    }, [isAdmin, onlyAssigned])


    function loadAssignees() {
        return apiFetch('/api/admin/assignees', {
            headers: { Authorization: `Bearer ${localStorage.getItem('token')}` }
        }).then(res => {
            if (!res.ok) throw new Error('Ошибка загрузки исполнителей')
            return res.json()
        }).then(setAssignees).catch(err => alert(err.message))
    }

    function changeAssignee(ticketId, assigneeId) {
        setAssigning(old => ({ ...old, [ticketId]: true }))
        apiFetch(`/api/admin/tickets/${ticketId}/assignee`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
            body: JSON.stringify({ assigneeId })
        }).then(async res => {
            const data = await res.json()
            if (!res.ok) throw new Error(data.detail || 'Ошибка назначения исполнителя')
            return data
        }).then(data => {
            setTickets(old => old.map(ticket => ticket.id === ticketId ? { ...ticket, ...data } : ticket))
        }).catch(err => alert(err.message))
          .finally(() => setAssigning(old => ({ ...old, [ticketId]: false })))
    }

    function changeStatus(ticketId, status) {
        const token = localStorage.getItem('token')

        apiFetch(`/api/admin/tickets/${ticketId}/status`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                status: status
            })
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка изменения статуса')
                }

                return res.json()
            })
            .then(() => {
                setTickets(
                    tickets.map(ticket => {
                        if (ticket.id === ticketId) {
                            return {
                                ...ticket,
                                status: status
                            }
                        }

                        return ticket
                    })
                )
            })
            .catch(err => {
                alert(err.message)
            })
    }


    function changePriority(ticketId, priority) {
        const token = localStorage.getItem('token')

        apiFetch(`/api/admin/tickets/${ticketId}/priority`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                priority: priority
            })
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка изменения приоритета')
                }

                return res.json()
            })
            .then(() => {
                setTickets(
                    tickets.map(ticket => {
                        if (ticket.id === ticketId) {
                            return {
                                ...ticket,
                                priority: priority
                            }
                        }

                        return ticket
                    })
                )
            })
            .catch(err => {
                alert(err.message)
            })
    }


    function loadUsers() {
        const token = localStorage.getItem('token')

        if (!isAdmin) return

        apiFetch('/api/admin/users', {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка загрузки пользователей')
                }

                return res.json()
            })
            .then(data => {
                setUsers(data)
            })
            .catch(err => {
                console.log(err)
            })
    }


    function openComments(ticketId) {
        if (openTicketId === ticketId) {
            setOpenTicketId(null)
            setComments([])
            setCommentText('')
            return
        }

        const token = localStorage.getItem('token')

        apiFetch(`/api/tickets/${ticketId}/comments`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(res => {
                if (!res.ok) {
                    throw new Error('Ошибка загрузки комментариев')
                }

                return res.json()
            })
            .then(data => {
                setComments(data)
                setOpenTicketId(ticketId)
                setCommentText('')
            })
            .catch(err => {
                alert(err.message)
            })
    }


        function addComment(ticketId) {
            if (!commentText.trim()) {
                return
            }

            const token = localStorage.getItem('token')

            apiFetch(`/api/tickets/${ticketId}/comments`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    text: commentText
                })
            })
                .then(res => {
                    if (!res.ok) {
                        return res.json().then(data => {
                            throw new Error(data.detail)
                        })
                    }

                    return res.json()
                })
                .then(() => {
                    setCommentText('')

                    return apiFetch(
                        `/api/tickets/${ticketId}/comments`,
                        {
                            headers: {
                                'Authorization': `Bearer ${token}`
                            }
                        }
                    )
                })
                .then(res => res.json())
                .then(data => {
                    setComments(data)
                })
                .catch(err => {
                    alert(err.message || 'Ошибка добавления комментария')
                })
        }
        function deleteUser(userId) {
        const answer = window.confirm('Удалить этого пользователя?')

        if (!answer) {
            return
        }

        const token = localStorage.getItem('token')

        apiFetch(`/api/admin/users/${userId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(res => {
                if (!res.ok) {
                    return res.json().then(data => {
                        throw new Error(data.detail)
                    })
                }

                return res.json()
            })
            .then(() => {
                setUsers(
                    users.filter(user => user.id !== userId)
                )
                setTickets(old => old.map(ticket => ticket.assigneeId === userId ? { ...ticket, assigneeId: null, assigneeName: null } : ticket))
                loadAssignees()
            })
            .catch(err => {
                alert(err.message || 'Ошибка удаления пользователя')
            })
    }
    function deleteTicket(ticketId) {
    const answer = window.confirm('Удалить эту заявку?')

    if (!answer) {
        return
    }

    const token = localStorage.getItem('token')

    apiFetch(`/api/admin/tickets/${ticketId}`, {
        method: 'DELETE',
        headers: {
            'Authorization': `Bearer ${token}`
        }
    })
        .then(res => {
            if (!res.ok) {
                return res.json().then(data => {
                    throw new Error(data.detail)
                })
            }

            return res.json()
        })
        .then(() => {
            setTickets(
                tickets.filter(ticket => ticket.id !== ticketId)
            )
        })
        .catch(err => {
            alert(err.message || 'Ошибка удаления заявки')
        })
}


    function changeRole(userId, role) {
        if (!window.confirm('Изменить роль пользователя?')) return
        const token = localStorage.getItem('token')
        apiFetch(`/api/admin/users/${userId}/role`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ role })
        })
            .then(async res => {
                const data = await res.json()
                if (!res.ok) throw new Error(data.detail || 'Ошибка изменения роли')
                return data
            })
            .then(data => {
                setUsers(old => old.map(user => user.id === userId ? { ...user, role: data.role } : user))
                if (data.role !== "SYSADMIN") setTickets(old => old.map(ticket => ticket.assigneeId === userId ? { ...ticket, assigneeId: null, assigneeName: null } : ticket))
                loadAssignees()
                setRoleDrafts(old => {
                    const updated = { ...old }
                    delete updated[userId]
                    return updated
                })
            })
            .catch(err => alert(err.message))
    }

    const statusTickets = onlyAssigned ? tickets.filter(ticket =>
        taskFilter === 'ALL' || (taskFilter === 'ACTIVE' ? ticket.status !== 'DONE' : ticket.status === taskFilter)
    ) : tickets
    const visibleTickets = filterTickets(statusTickets, filters)

    return (
        <div className="adminPage">

            <div className="adminTop">
                <div>
                    <h1>{onlyAssigned ? 'Мои задачи' : isAdmin ? 'Админ-панель' : 'Все заявки'}</h1>
                    {onlyAssigned && <p>Заявки, назначенные вам на выполнение</p>}
                </div>
            </div>

            {onlyAssigned && <>
                <div className="taskStats">
                    {[["NEW", "Новые"], ["IN_PROGRESS", "В работе"], ["DONE", "Выполнено"]].map(([status, label]) => (
                        <div className="taskStat" key={status}>
                            <span>{label}</span>
                            <h2>{tickets.filter(ticket => ticket.status === status).length}</h2>
                        </div>
                    ))}
                </div>
                <div className="adminMenu taskFilters">
                    {[["ACTIVE", "Активные"], ["NEW", "Новые"], ["IN_PROGRESS", "В работе"], ["DONE", "Выполненные"], ["ALL", "Все задачи"]].map(([value, label]) => (
                        <button key={value} type="button" className={`adminMenuBtn ${taskFilter === value ? 'active' : ''}`} onClick={() => setTaskFilter(value)}>{label}</button>
                    ))}
                </div>
            </>}

            {!onlyAssigned && <div className="adminMenu">

                <button
                    type="button"
                    className={
                        section === 'tickets'
                            ? 'adminMenuBtn active'
                            : 'adminMenuBtn'
                    }
                    onClick={() => setSection('tickets')}
                >
                    Все заявки
                </button>

                {isAdmin && (<>
                <button
                    type="button"
                    className={
                        section === 'users'
                            ? 'adminMenuBtn active'
                            : 'adminMenuBtn'
                    }
                    onClick={() => setSection('users')}
                >
                    Пользователи
                </button>

                <button
                    type="button"
                    className="adminAddBtn"
                    onClick={() => setShowAddUser(true)}
                >
                    + Создать пользователя
                </button>

                </>)}
            </div>}


            {section === 'tickets' && (
                <div className="adminTickets">
                    <TicketFilters tickets={tickets} filters={filters} setFilters={setFilters} count={visibleTickets.length} hideStatus={onlyAssigned} hideAssignee={onlyAssigned} />

                    {loadError ? <div className="adminEmpty">{loadError}</div> : loading ? <div className="adminEmpty">Загрузка...</div> : visibleTickets.length === 0 ? (
                        <div className="adminEmpty">
                            {tickets.length ? 'По выбранным фильтрам ничего не найдено' : onlyAssigned ? 'В этом разделе пока нет задач' : 'Заявок пока нет'}
                        </div>
                    ) : (
                        visibleTickets.map(ticket => (

                            <div
                                className="adminTicket"
                                key={ticket.id}
                            >

                                <div className="adminTicketHead">

                                    <div>
                                        <span className="adminTicketNum">
                                            #{ticket.id}
                                        </span>

                                        <h3>
                                            {ticket.title}
                                        </h3>
                                    </div>

                                    <div
                                        className={`adminStatus ${ticket.status}`}
                                    >
                                        {ticket.status === 'NEW' && 'Новая'}
                                        {ticket.status === 'IN_PROGRESS' && 'В работе'}
                                        {ticket.status === 'DONE' && 'Выполнена'}
                                    </div>

                                </div>


                                <p className="adminTicketText">
                                    {ticket.text}
                                </p>


                                <div className="adminTicketInfo">

                                    <span>
                                        <b>Пользователь:</b> {ticket.userName}
                                    </span>

                                    <span>
                                        <b>Логин:</b> {ticket.userLogin}
                                    </span>

                                    <span>
                                        <b>Категория:</b> {ticket.category}
                                    </span>

                                    <span>
                                        <b>Приоритет:</b>{' '}

                                        {ticket.priority === 'LOW' && 'Низкий'}
                                        {ticket.priority === 'NORMAL' && 'Обычный'}
                                        {ticket.priority === 'HIGH' && 'Высокий'}
                                    </span>

                                    <span>
                                        <b>Дата:</b>{' '}
                                        {new Date(
                                            ticket.createdAt
                                        ).toLocaleDateString('ru-RU')}
                                    </span>

                                </div>


                                <div className="adminAssignee">
                                    <span><b>Исполнитель:</b> {ticket.assigneeName || 'Не назначен'}</span>
                                    {isAdmin ? (
                                        <select aria-label="Исполнитель" value={ticket.assigneeId ?? ''}
                                            disabled={assigning[ticket.id]}
                                            onChange={e => changeAssignee(ticket.id, e.target.value ? Number(e.target.value) : null)}>
                                            <option value="">Не назначен</option>
                                            {assignees.map(person => <option key={person.id} value={person.id}>{person.name} ({person.login})</option>)}
                                        </select>
                                    ) : ticket.assigneeId == null && ticket.status !== 'DONE' ? (
                                        <button type="button" disabled={assigning[ticket.id]} onClick={() => changeAssignee(ticket.id, currentUser.id)}>Назначить себя</button>
                                    ) : ticket.assigneeId === currentUser.id ? <span className="assignedToMe">Назначена вам</span> : null}
                                </div>

                                <div className="adminControls">

                                    <label>
                                        Статус

                                        <select
                                            value={ticket.status}
                                            onChange={(e) =>
                                                changeStatus(
                                                    ticket.id,
                                                    e.target.value
                                                )
                                            }
                                        >
                                            <option value="NEW">
                                                Новая
                                            </option>

                                            <option value="IN_PROGRESS">
                                                В работе
                                            </option>

                                            <option value="DONE">
                                                Выполнена
                                            </option>
                                        </select>
                                    </label>


                                    <label>
                                        Приоритет

                                        <select
                                            value={ticket.priority}
                                            onChange={(e) =>
                                                changePriority(
                                                    ticket.id,
                                                    e.target.value
                                                )
                                            }
                                        >
                                            <option value="LOW">
                                                Низкий
                                            </option>

                                            <option value="NORMAL">
                                                Обычный
                                            </option>

                                            <option value="HIGH">
                                                Высокий
                                            </option>
                                        </select>
                                    </label>

                                </div>


                                <button
                                    type="button"
                                    className="adminCommentsBtn"
                                    onClick={() => openComments(ticket.id)}
                                >
                                    {openTicketId === ticket.id
                                        ? 'Скрыть комментарии'
                                        : 'Комментарии'}
                                </button>
                                {isAdmin && (
                                <button
                                    type="button"
                                    className="deleteAdminTicketBtn"
                                    onClick={() => deleteTicket(ticket.id)}
                                >
                                    Удалить заявку
                                </button>
                                )}

                                {openTicketId === ticket.id && (
                                    <div className="adminComments">

                                        {comments.length === 0 ? (
                                            <p className="adminNoComments">
                                                Комментариев пока нет
                                            </p>
                                        ) : (
                                            comments.map(comment => (

                                                <div
                                                    className={`adminComment ${comment.userRole}`}
                                                    key={comment.id}
                                                >

                                                    <div className="adminCommentTop">

                                                        <b>
                                                            {comment.userName}
                                                        </b>

                                                        <span>
                                                            {roleNames[comment.userRole]}
                                                        </span>

                                                    </div>

                                                    <p>
                                                        {comment.text}
                                                    </p>

                                                    <small>
                                                        {new Date(
                                                            comment.createdAt
                                                        ).toLocaleString('ru-RU')}
                                                    </small>

                                                </div>
                                            ))
                                        )}


                                        <div className="adminCommentAdd">

                                            <textarea
                                                placeholder="Ответить пользователю..."
                                                value={commentText}
                                                onChange={(e) =>
                                                    setCommentText(e.target.value)
                                                }
                                            />

                                            <button
                                                type="button"
                                                onClick={() =>
                                                    addComment(ticket.id)
                                                }
                                            >
                                                Отправить
                                            </button>

                                        </div>

                                    </div>
                                )}

                            </div>
                        ))
                    )}

                </div>
            )}


            {isAdmin && section === 'users' && (
                <div className="adminUsers">

                    <h2>Пользователи</h2>

                    <div className="userList">

                        {users.length === 0 ? (
                            <div className="adminEmpty">
                                Пользователей пока нет
                            </div>
                        ) : (
                            users.map(user => (

                                <div
                                    className="adminUserCard"
                                    key={user.id}
                                >

                                    <div>
                                        <p className="adminUserName">
                                            {user.name}
                                        </p>

                                        <span className="adminUserLogin">
                                            {user.login}
                                        </span>
                                    </div>

                                    <div
                                        className={`adminUserRole ${user.role}`}
                                    >
                                        {roleNames[user.role]}
                                    </div>
                                    {user.role !== 'ADMIN' && (
                                    <button
                                        type="button"
                                        className="deleteUserBtn"
                                        onClick={() => deleteUser(user.id)}
                                    >
                                        Удалить
                                    </button>
                                )}

                                    {user.id !== currentUser.id && (
                                        <div className="roleControls">
                                            <select aria-label="Роль пользователя" value={roleDrafts[user.id] ?? user.role}
                                                onChange={e => setRoleDrafts(old => ({ ...old, [user.id]: e.target.value }))}>
                                                {Object.entries(roleNames).map(([value, name]) => (
                                                    <option key={value} value={value}>{name}</option>
                                                ))}
                                            </select>
                                            <button type="button" disabled={(roleDrafts[user.id] ?? user.role) === user.role}
                                                onClick={() => changeRole(user.id, roleDrafts[user.id])}>Сохранить</button>
                                        </div>
                                    )}

                                </div>
                            ))
                        )}

                    </div>
                </div>
            )}


            {isAdmin && showAddUser && (
                <AddUserModal
                    close={() => setShowAddUser(false)}
                    userAdded={() => { loadUsers(); loadAssignees() }}
                />
            )}

        </div>
    )
}


export default Admin