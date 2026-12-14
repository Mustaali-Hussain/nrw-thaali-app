import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import BackHeader from '../components/BackHeader'
import BottomNav from '../components/BottomNav'
import PageLoader from '../components/PageLoader'

function getWeekStart(offset = 0) {
    const d = new Date()
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7)
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
}

function getWeekNumber(dateStr) {
    const d = new Date(dateStr + 'T00:00:00')
    const start = new Date(d.getFullYear(), 0, 1)
    const diff = (d - start + ((start.getDay() + 6) % 7) * 86400000) / 86400000
    return Math.ceil((diff + 1) / 7)
}

const CITIES = ['dortmund', 'essen', 'düsseldorf', 'köln']
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

export default function CookingAssignment() {
    const navigate = useNavigate()
    const [loading, setLoading] = useState(true)
    const [menus, setMenus] = useState([])
    const [weekOffset, setWeekOffset] = useState(0)
    // All users who can be assigned (khidmatguzar or any user)
    const [allUsers, setAllUsers] = useState([])
    // Current assignments: { "menuNumber-city": [{ id, user_id, full_name }] }
    const [assignments, setAssignments] = useState({})
    const [saving, setSaving] = useState(null)
    // Which slot's picker is open: "menuNumber-city" or null
    const [pickerOpen, setPickerOpen] = useState(null)
    const [search, setSearch] = useState('')

    const weekStart = getWeekStart(weekOffset)

    useEffect(() => { fetchData() }, [weekOffset])

    async function fetchData() {
        setLoading(true)
        const [menuRes, volRes, usersRes] = await Promise.all([
            supabase.from('menus').select('*').eq('week_start', weekStart).order('menu_number'),
            supabase.from('cooking_volunteers').select('*').eq('week_start', weekStart),
            supabase.from('users').select('id, full_name, username, role, city'),
        ])

        setMenus(menuRes.data || [])

        const users = (usersRes.data || []).sort((a, b) =>
            (a.full_name || a.username || '').localeCompare(b.full_name || b.username || '')
        )
        setAllUsers(users)

        // Build user name map
        const nameMap = {}
        for (const u of users) nameMap[u.id] = u.full_name || u.username || 'User'

        // Group assignments by "menuNumber-city"
        const aMap = {}
        for (const v of (volRes.data || [])) {
            const key = `${v.menu_number}-${v.city}`
            if (!aMap[key]) aMap[key] = []
            aMap[key].push({
                id: v.id,
                user_id: v.user_id,
                full_name: nameMap[v.user_id] || 'Unknown',
            })
        }
        // Sort each list alphabetically
        for (const key in aMap) aMap[key].sort((a, b) => a.full_name.localeCompare(b.full_name))
        setAssignments(aMap)
        setLoading(false)
    }

    async function assignUser(menuNumber, city, userId) {
        const key = `${menuNumber}-${city}`
        setSaving(key)
        const { error } = await supabase.rpc('admin_assign_cooking', {
            p_user_id: userId,
            p_week_start: weekStart,
            p_menu_number: menuNumber,
            p_city: city,
        })
        if (!error) {
            await fetchData()
        } else {
            alert(error.message || 'Failed to assign')
        }
        setSaving(null)
        setPickerOpen(null)
        setSearch('')
    }

    async function removeUser(menuNumber, city, volunteerId) {
        const key = `${menuNumber}-${city}`
        setSaving(key)
        const { error } = await supabase.rpc('admin_remove_cooking', {
            p_volunteer_id: volunteerId,
        })
        if (!error) {
            await fetchData()
        }
        setSaving(null)
    }

    // Reassign = remove current + open picker
    async function handleReassign(menuNumber, city, volunteerId) {
        const key = `${menuNumber}-${city}`
        setSaving(key)
        const { error } = await supabase.rpc('admin_remove_cooking', {
            p_volunteer_id: volunteerId,
        })
        if (!error) {
            await fetchData()
        }
        setSaving(null)
        setPickerOpen(key)
        setSearch('')
    }

    // Users already assigned to this slot
    function getAssignedIds(menuNumber, city) {
        const key = `${menuNumber}-${city}`
        return new Set((assignments[key] || []).map(a => a.user_id))
    }

    // Filter users for the picker — only khidmatguzar role
    function getAvailableUsers(menuNumber, city) {
        const assigned = getAssignedIds(menuNumber, city)
        const q = search.toLowerCase().trim()
        return allUsers.filter(u => {
            if (u.role !== 'khidmatguzar') return false
            if (assigned.has(u.id)) return false
            if (q) {
                const name = (u.full_name || u.username || '').toLowerCase()
                return name.includes(q)
            }
            return true
        })
    }

    const weekNum = getWeekNumber(weekStart)

    return (
        <div style={S.page}>
            <div style={{ height: 44, flexShrink: 0 }} />
            <BackHeader title="Cooking Assignment" />

            <div style={S.scroll}>
                {/* Week navigation */}
                <div style={S.weekNav}>
                    <button style={S.weekBtn} onClick={() => setWeekOffset(o => o - 1)}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
                    </button>
                    <div style={{ textAlign: 'center' }}>
                        <span style={S.weekLabel}>Week {weekNum}</span>
                        <p style={S.weekDate}>{weekStart}</p>
                    </div>
                    <button style={S.weekBtn} onClick={() => setWeekOffset(o => o + 1)}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#374151" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                    </button>
                </div>

                {loading ? (
                    <PageLoader message="Loading..." />
                ) : menus.length === 0 ? (
                    <div style={S.empty}>
                        <span style={{ fontSize: 28 }}>📋</span>
                        <p style={{ fontSize: 13, fontWeight: 600, color: '#374151', marginTop: 8 }}>No menus for this week</p>
                        <p style={{ fontSize: 12, color: '#9CA3AF', marginTop: 2 }}>Set up menus first from Weekly Menu</p>
                    </div>
                ) : (
                    menus.map(menu => {
                        const mn = menu.menu_number
                        return (
                            <div key={menu.id} style={S.menuSection}>
                                <div style={S.menuHeader}>
                                    <span style={{ fontSize: 14, fontWeight: 700, color: '#1A1A1A' }}>Menu {mn}</span>
                                    <span style={{ fontSize: 12, color: '#6B7280' }}>{menu.main_dish}</span>
                                </div>

                                {CITIES.map(city => {
                                    const key = `${mn}-${city}`
                                    const assigned = assignments[key] || []
                                    const isPickerShown = pickerOpen === key
                                    const isBusy = saving === key

                                    return (
                                        <div key={city} style={S.zoneBlock}>
                                            {/* Single row: pin + city + assigned name + button */}
                                            <div style={S.zoneRow}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
                                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="#DC2626" stroke="none" style={{ flexShrink: 0 }}>
                                                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/>
                                                    </svg>
                                                    <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', flexShrink: 0 }}>{cap(city)}</span>
                                                    {assigned.length > 0 && (
                                                        <span style={{ fontSize: 12, color: '#6B7280', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              — {assigned.map(a => a.full_name).join(', ')}
                            </span>
                                                    )}
                                                </div>
                                                {isPickerShown ? (
                                                    <button
                                                        style={S.closeBtn}
                                                        onClick={() => { setPickerOpen(null); setSearch('') }}
                                                    >
                                                        ✕
                                                    </button>
                                                ) : assigned.length > 0 ? (
                                                    <button
                                                        style={S.reassignBtn}
                                                        onClick={() => handleReassign(mn, city, assigned[0].id)}
                                                        disabled={isBusy}
                                                    >
                                                        Reassign
                                                    </button>
                                                ) : (
                                                    <button
                                                        style={S.assignBtn}
                                                        onClick={() => { setPickerOpen(key); setSearch('') }}
                                                        disabled={isBusy}
                                                    >
                                                        + Assign
                                                    </button>
                                                )}
                                            </div>

                                            {/* Picker dropdown */}
                                            {isPickerShown && (
                                                <div style={S.picker}>
                                                    <input
                                                        type="text"
                                                        placeholder="Search users..."
                                                        value={search}
                                                        onChange={e => setSearch(e.target.value)}
                                                        style={S.searchInput}
                                                        autoFocus
                                                    />
                                                    <div style={S.pickerList}>
                                                        {getAvailableUsers(mn, city).map(u => (
                                                            <div
                                                                key={u.id}
                                                                style={S.pickerItem}
                                                                onClick={() => assignUser(mn, city, u.id)}
                                                            >
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                                    <div style={S.avatar}>
                                                                        {(u.full_name || u.username || '?')[0].toUpperCase()}
                                                                    </div>
                                                                    <div>
                                      <span style={{ fontSize: 13, fontWeight: 500, color: '#374151' }}>
                                        {u.full_name || u.username}
                                      </span>
                                                                        {u.city && (
                                                                            <span style={{ fontSize: 11, color: '#9CA3AF', marginLeft: 6 }}>{cap(u.city)}</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1B7A4A" strokeWidth="2">
                                                                    <path d="M12 5v14M5 12h14"/>
                                                                </svg>
                                                            </div>
                                                        ))}
                                                        {getAvailableUsers(mn, city).length === 0 && (
                                                            <p style={{ padding: 12, fontSize: 12, color: '#9CA3AF', textAlign: 'center' }}>
                                                                {search ? 'No matching khidmatguzars' : 'All khidmatguzars are assigned'}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        )
                    })
                )}

                <div style={{ height: 100 }} />
            </div>
            <BottomNav />
        </div>
    )
}

const S = {
    page: { display: 'flex', flexDirection: 'column', height: '100dvh', background: 'var(--bg)' },
    scroll: { flex: 1, overflowY: 'auto', padding: '0 20px', WebkitOverflowScrolling: 'touch' },

    weekNav: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        marginBottom: 16,
    },
    weekBtn: {
        width: 36, height: 36, borderRadius: '50%', border: '1px solid #E5E7EB',
        background: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer',
    },
    weekLabel: { fontSize: 14, fontWeight: 700, color: '#1A1A1A' },
    weekDate: { fontSize: 11, color: '#9CA3AF', margin: 0, marginTop: 2 },

    empty: {
        textAlign: 'center', padding: '32px 16px', background: 'white',
        borderRadius: 12, border: '1.5px dashed #D1D5DB',
    },

    menuSection: {
        background: 'white', borderRadius: 12, border: '1px solid #E5E7EB',
        overflow: 'hidden', marginBottom: 14,
    },
    menuHeader: {
        display: 'flex', alignItems: 'baseline', gap: 8,
        padding: '12px 14px', borderBottom: '1px solid #F3F4F6',
        background: '#FAFAFA',
    },

    zoneBlock: {
        borderBottom: '1px solid #F3F4F6',
    },
    zoneRow: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '10px 12px', gap: 8,
    },
    assignBtn: {
        padding: '5px 12px', borderRadius: 6, border: '1px solid var(--primary)',
        background: 'white', color: 'var(--primary)', fontSize: 11, fontWeight: 600,
        cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    },
    reassignBtn: {
        padding: '5px 10px', borderRadius: 6, border: '1px solid #E5E7EB',
        background: '#F9FAFB', color: '#6B7280', fontSize: 11, fontWeight: 600,
        cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    },
    closeBtn: {
        padding: '5px 10px', borderRadius: 6, border: '1px solid #E5E7EB',
        background: '#F9FAFB', color: '#6B7280', fontSize: 12, fontWeight: 600,
        cursor: 'pointer', fontFamily: 'inherit', flexShrink: 0,
    },
    avatar: {
        width: 28, height: 28, borderRadius: '50%', background: '#EDE9FE',
        color: '#7C3AED', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 700,
    },

    picker: {
        margin: '0 8px 10px', background: '#F9FAFB', borderRadius: 10,
        border: '1px solid #E5E7EB', overflow: 'hidden',
    },
    searchInput: {
        width: '100%', padding: '10px 12px', border: 'none', borderBottom: '1px solid #E5E7EB',
        outline: 'none', fontSize: 13, fontFamily: 'inherit', background: 'white',
        boxSizing: 'border-box',
    },
    pickerList: {
        maxHeight: 200, overflowY: 'auto',
    },
    pickerItem: {
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        padding: '8px 12px', cursor: 'pointer', borderBottom: '1px solid #F3F4F6',
    },
}