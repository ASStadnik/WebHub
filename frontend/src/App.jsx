import { Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import './App.css'
import { apiFetch } from './api.js'

import SideBar from './components/SideBar.jsx'
import Home from './pages/Home.jsx'
import CreateTicket from './pages/CreateTicket.jsx'
import MyTickets from './pages/MyTickets.jsx'
import Admin from './pages/Admin.jsx'

function App() {
    const [user, setUser] = useState(() => {
        const userData = localStorage.getItem('user')

        if (userData) {
            return JSON.parse(userData)
        }

        return null
    })

    useEffect(() => {
        if (!user) return
        const token = localStorage.getItem('token')
        if (!token) return
        let active = true
        function refreshUser() {
            apiFetch('/api/me', { headers: { Authorization: `Bearer ${token}` } })
                .then(res => {
                    if (!res.ok) throw new Error('Ошибка проверки профиля')
                    return res.json()
                })
                .then(data => {
                    if (!active || localStorage.getItem('token') !== token) return
                    if (data.role !== user.role || data.name !== user.name) {
                        const updated = { ...user, ...data }
                        localStorage.setItem('user', JSON.stringify(updated))
                        setUser(updated)
                    }
                })
                .catch(err => console.log(err))
        }
        refreshUser()
        const timer = setInterval(refreshUser, 5000)
        window.addEventListener('focus', refreshUser)
        return () => {
            active = false
            clearInterval(timer)
            window.removeEventListener('focus', refreshUser)
        }
    }, [user])

    return (
        <div className="app">
            <SideBar user={user} setUser={setUser} />

            <main>
                <Routes>
                    <Route path="/" element={<Home user={user} />} />
                    <Route path="/create" element={<CreateTicket />} />
                    <Route path="/tickets" element={<MyTickets />} />
                    <Route
                        path="/admin"
                        element={
                            user?.role === 'ADMIN'
                                ? <Admin key={`${user.id}-${user.role}`} currentUser={user} />
                                : <Navigate to="/" />
                        }
                    />
                    <Route path="/support" element={
                        user?.role === 'SYSADMIN'
                            ? <Admin key={`${user.id}-${user.role}`} currentUser={user} />
                            : <Navigate to="/" />
                    } />
                    <Route path="/my-tasks" element={
                        user?.role === 'SYSADMIN'
                            ? <Admin key={`${user.id}-my-tasks`} currentUser={user} onlyAssigned={true} />
                            : <Navigate to="/" />
                    } />
                </Routes>
            </main>
        </div>
    )
}

export default App