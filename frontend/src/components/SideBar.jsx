import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import LoginModal from './LoginModal.jsx'
import './SideBar.css'
import { roleNames } from '../roles.js'
import { apiFetch } from '../api.js'
import ChangePassModal from './ChangePassModal.jsx'

function SideBar({ user, setUser }) {
    const [showLogin, setShowLogin] = useState(false)
    const [showPass, setShowPass] = useState(false)
    const [taskCount, setTaskCount] = useState(null)
    useEffect(() => {
        if (user?.role !== 'SYSADMIN') return
        let active = true
        function loadCount() {
            const token = localStorage.getItem('token')
            if (!token) return
            apiFetch('/api/support/my-tasks', { headers: { Authorization: `Bearer ${token}` } })
                .then(res => { if (!res.ok) throw new Error('Ошибка загрузки задач'); return res.json() })
                .then(data => { if (active) setTaskCount(data.filter(ticket => ticket.status !== 'DONE').length) })
                .catch(() => { if (active) setTaskCount(null) })
        }
        loadCount()
        const timer = setInterval(loadCount, 10000)
        window.addEventListener('focus', loadCount)
        return () => { active = false; clearInterval(timer); window.removeEventListener('focus', loadCount) }
    }, [user?.id, user?.role])
    function logout() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')

    setUser(null)
}
    return (
        <aside className="sideBar">
            <div>
                <h2>WebHub</h2>
            </div>

            <nav>
                <NavLink to="/">Главная</NavLink>
                <NavLink to="/create">Создать заявку</NavLink>
                <NavLink to="/tickets">Мои заявки</NavLink>
                {user?.role === 'ADMIN' && (
                <NavLink to="/admin">
                    Админ-панель
                </NavLink>
            )}
                {user?.role === 'SYSADMIN' && (
                    <>
                        <NavLink to="/support">Все заявки</NavLink>
                        <NavLink to="/my-tasks" className={({ isActive }) => `myTasksLink ${isActive ? 'active' : ''}`}>
                            Мои задачи {taskCount !== null && <span className="myTasksCount">{taskCount}</span>}
                        </NavLink>
                    </>
                )}
            </nav>

            {user ? (
                <div className="userBlock">
                    <div className="userIcon">
                        {user.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="userInfo">
                        <p className="userName">{user.name}</p>
                        <span>
                            {roleNames[user.role]}
                        </span>
                    </div>
                    <button
                        type="button"
                        className="changePassBtn"
                        onClick={() => setShowPass(true)}
                    >
                        Сменить пароль
                    </button>

                    <button
                        type="button"
                        className="logoutBtn"
                        onClick={logout}
                    >
                        Выйти
                    </button>
                    {showPass && (
                        <ChangePassModal
                            close={() => setShowPass(false)}
                        />
                    )}
                </div>
            ) : (
                <button
                    type="button"
                    className="loginOpenBtn"
                    onClick={() => setShowLogin(true)}
                >
                    Войти
                </button>
            )}


            {showLogin && (
                <LoginModal
                    close={() => setShowLogin(false)}
                    setUser={setUser}
                />
            )}
        </aside>
    )
}

export default SideBar