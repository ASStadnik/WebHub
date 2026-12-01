import { useEffect, useState } from 'react'
import { apiFetch } from '../api.js'
import './TicketFilters.css'

export const emptyFilters = { status: '', priority: '', category: '', assignee: '' }

export function filterTickets(tickets, filters) {
    return tickets.filter(ticket =>
        (!filters.status || ticket.status === filters.status) &&
        (!filters.priority || ticket.priority === filters.priority) &&
        (!filters.category || String(ticket.categoryId) === filters.category) &&
        (!filters.assignee || (filters.assignee === 'NONE'
            ? ticket.assigneeId == null
            : String(ticket.assigneeId) === filters.assignee))
    )
}

export default function TicketFilters({ tickets, filters, setFilters, count, hideStatus = false, hideAssignee = false }) {
    const categories = [...new Map(tickets.map(ticket => [String(ticket.categoryId), ticket.category])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1], 'ru'))
    const [people, setPeople] = useState([])
    const [assigneeError, setAssigneeError] = useState(false)

    useEffect(() => {
        if (hideAssignee) return
        const token = localStorage.getItem('token')
        if (!token) return
        let active = true
        function loadPeople() {
            apiFetch('/api/admin/assignees', {
                headers: { Authorization: `Bearer ${token}` }
            }).then(res => {
                if (!res.ok) throw new Error('Ошибка загрузки исполнителей')
                return res.json()
            }).then(data => {
                if (active) { setPeople(data); setAssigneeError(false) }
            }).catch(() => { if (active) setAssigneeError(true) })
        }
        loadPeople()
        const timer = setInterval(loadPeople, 10000)
        window.addEventListener('focus', loadPeople)
        return () => {
            active = false
            clearInterval(timer)
            window.removeEventListener('focus', loadPeople)
        }
    }, [hideAssignee])

    const assignees = people.map(person => [String(person.id), person.login ? `${person.name} (${person.login})` : person.name])
        .sort((a, b) => a[1].localeCompare(b[1], 'ru'))

    function changeFilter(field, value) {
        setFilters(old => ({ ...old, [field]: value }))
    }

    function renderFilter(field, label, options) {
        const items = options.some(([value]) => value === filters[field]) || !filters[field]
            ? options : [...options, [filters[field], 'Нет заявок с выбранным значением']]
        return (
            <label>
                {label}
                <select value={filters[field]} onChange={e => changeFilter(field, e.target.value)}>
                    {items.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                </select>
            </label>
        )
    }

    return (
        <div className="ticketFiltersPanel">
            <div className="ticketFiltersTop">
                <strong>Фильтры</strong>
                <span>Найдено: {count} из {tickets.length}</span>
            </div>
            <div className="ticketFiltersFields">
                {!hideStatus && renderFilter('status', 'Статус', [['', 'Все статусы'], ['NEW', 'Новая'], ['IN_PROGRESS', 'В работе'], ['DONE', 'Выполнена']])}
                {renderFilter('priority', 'Приоритет', [['', 'Все приоритеты'], ['LOW', 'Низкий'], ['NORMAL', 'Обычный'], ['HIGH', 'Высокий']])}
                {renderFilter('category', 'Категория', [['', 'Все категории'], ...categories])}
                {!hideAssignee && renderFilter('assignee', 'Исполнитель', [['', 'Все исполнители'], ['NONE', 'Не назначен'], ...assignees])}
                {!hideAssignee && assigneeError && <span role="alert">Не удалось загрузить список исполнителей</span>}
                <button type="button" onClick={() => setFilters({ ...emptyFilters })}>Сбросить фильтры</button>
            </div>
        </div>
    )
}
