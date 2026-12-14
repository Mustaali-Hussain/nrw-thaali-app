import { useState, useEffect } from 'react'
import { useAuth } from '../lib/AuthContext'
import { supabase } from '../lib/supabase'
import BackHeader from '../components/BackHeader'

/*
 * Profile / Settings — User profile screen
 * Avatar + name + role badge, editable name, zone selector,
 * functional change password, save + logout
 */

const roleBadge = {
  user: { bg: '#FEF3C7', color: '#92400E', label: 'User' },
  admin: { bg: '#FEE2E2', color: '#DC2626', label: 'Admin' },
  dev: { bg: '#FEE2E2', color: '#DC2626', label: 'Developer' },
  khidmatguzar: { bg: '#EDE9FE', color: '#5B21B6', label: 'Khidmatguzar' },
}

export default function Profile() {
  const { user, userProfile, role, signOut } = useAuth()
  const displayName = userProfile?.full_name || userProfile?.email?.split('@')[0] || 'User'
  const initials = displayName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  const badge = roleBadge[role] || roleBadge.user

  const [fullName, setFullName] = useState(displayName)
  const [selectedZone, setSelectedZone] = useState(userProfile?.city || 'dortmund')
  const [autoVote, setAutoVote] = useState(userProfile?.auto_vote || false)
  const [autoVoteRoti, setAutoVoteRoti] = useState(userProfile?.auto_vote_roti ?? true)
  const [autoVoteDessert, setAutoVoteDessert] = useState(userProfile?.auto_vote_dessert ?? true)
  const [autoVoteFruit, setAutoVoteFruit] = useState(userProfile?.auto_vote_fruit ?? true)
  const [saving, setSaving] = useState(false)

  // Load the household's auto-vote settings via RPC (bypasses RLS)
  // so all household members see the same toggle state
  useEffect(() => {
    async function loadHouseholdAutoVote() {
      const { data } = await supabase.rpc('get_household_auto_vote')
      if (data) {
        setAutoVote(data.auto_vote || false)
        setAutoVoteRoti(data.auto_vote_roti ?? true)
        setAutoVoteDessert(data.auto_vote_dessert ?? true)
        setAutoVoteFruit(data.auto_vote_fruit ?? true)
      }
    }
    loadHouseholdAutoVote()
  }, [])
  const [saveMsg, setSaveMsg] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwLoading, setPwLoading] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSuccess, setPwSuccess] = useState('')

  const zones = [
    { id: 'dortmund', label: 'Dortmund' },
    { id: 'essen', label: 'Essen' },
    { id: 'düsseldorf', label: 'Düsseldorf' },
    { id: 'köln', label: 'Köln' },
  ]

  async function handleSave() {
    setSaving(true)
    setSaveMsg('')

    // Save name + zone to own row
    const { error: profileError } = await supabase
        .from('users')
        .update({
          full_name: fullName.trim(),
          city: selectedZone,
        })
        .eq('id', user.id)

    // Sync auto-vote across the entire household via RPC
    const { error: voteError } = await supabase.rpc('household_sync_auto_vote', {
      p_auto_vote: autoVote,
      p_auto_vote_roti: autoVoteRoti,
      p_auto_vote_dessert: autoVoteDessert,
      p_auto_vote_fruit: autoVoteFruit,
    })

    if (profileError || voteError) {
      setSaveMsg('Failed to save')
    } else {
      setSaveMsg('Saved!')
      // Update AuthContext profile in memory
      if (userProfile) {
        userProfile.full_name = fullName.trim()
        userProfile.city = selectedZone
        userProfile.auto_vote = autoVote
        userProfile.auto_vote_roti = autoVoteRoti
        userProfile.auto_vote_dessert = autoVoteDessert
        userProfile.auto_vote_fruit = autoVoteFruit
      }
      setTimeout(() => setSaveMsg(''), 2000)
    }
    setSaving(false)
  }

  async function handleChangePassword() {
    setPwError('')
    setPwSuccess('')

    if (!newPassword || newPassword.length < 6) {
      return setPwError('Password must be at least 6 characters')
    }
    if (newPassword !== confirmPassword) {
      return setPwError('Passwords do not match')
    }

    setPwLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      setPwSuccess('Password updated!')
      setNewPassword('')
      setConfirmPassword('')
      setTimeout(() => {
        setPwSuccess('')
        setShowPassword(false)
      }, 2000)
    } catch (err) {
      setPwError(err.message || 'Failed to update password')
    } finally {
      setPwLoading(false)
    }
  }

  function handleLogout() {
    signOut()
  }

  return (
      <div style={styles.page}>
        <div style={styles.statusBar} />
        <BackHeader title="Profile" />

        <div style={styles.scroll}>
          {/* Avatar + name + badge */}
          <div style={styles.avatarSection}>
            <div style={styles.avatar}>
              <span style={styles.initials}>{initials}</span>
            </div>
            <p style={styles.displayName}>{displayName}</p>
            <span style={{ ...styles.roleBadge, background: badge.bg, color: badge.color }}>
            {badge.label}
          </span>
          </div>

          {/* Full Name */}
          <div className="field-card">
            <div className="input-group">
              <label>Full Name</label>
              <input
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  placeholder="Your full name"
              />
            </div>

            {/* Username (readonly) */}
            <div className="input-group" style={{ marginTop: 16 }}>
              <label>Username</label>
              <input
                  type="text"
                  value={userProfile?.username || userProfile?.email?.split('@')[0] || ''}
                  readOnly
                  style={{ background: '#F9FAFB', color: 'var(--text-muted)' }}
              />
              <p style={styles.hint}>Username cannot be changed</p>
            </div>
          </div>

          {/* Zone Selector */}
          <p className="section-title" style={{ marginTop: 8 }}>Your Zone</p>
          {zones.map(zone => (
              <div
                  key={zone.id}
                  className={`zone-option ${selectedZone === zone.id ? 'zone-selected' : 'zone-unselected'}`}
                  onClick={() => setSelectedZone(zone.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none"
                       stroke={selectedZone === zone.id ? 'var(--primary)' : '#9CA3AF'} strokeWidth="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
                  </svg>
                  <p style={{
                    fontSize: 14, fontWeight: 500,
                    color: selectedZone === zone.id ? 'var(--primary)' : '#374151',
                  }}>{zone.label}</p>
                </div>
                <div style={{
                  width: 20, height: 20, borderRadius: '50%',
                  border: selectedZone === zone.id ? 'none' : '2px solid #D1D5DB',
                  background: selectedZone === zone.id ? 'var(--primary)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {selectedZone === zone.id && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                        <path d="M20 6L9 17l-5-5"/>
                      </svg>
                  )}
                </div>
              </div>
          ))}

          {/* Auto Vote */}
          <p className="section-title" style={{ marginTop: 8 }}>Auto Vote</p>
          <div className="field-card">
            <div style={styles.toggleRow}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={styles.toggleLabel}>Auto opt-in for Thaali</p>
                <p style={styles.toggleHint}>Automatically opt into every new menu</p>
              </div>
              <button
                  type="button"
                  role="switch"
                  aria-checked={autoVote}
                  onClick={() => setAutoVote(!autoVote)}
                  style={{
                    ...styles.toggle,
                    background: autoVote ? 'var(--primary)' : '#D1D5DB',
                  }}
              >
              <span style={{
                ...styles.toggleKnob,
                transform: autoVote ? 'translateX(16px)' : 'translateX(0)',
              }} />
              </button>
            </div>

            {autoVote && (
                <div style={styles.subToggles}>
                  <p style={styles.subToggleTitle}>Include with each menu:</p>
                  {[
                    { key: 'roti', label: 'Roti', icon: '🫓', value: autoVoteRoti, setter: setAutoVoteRoti },
                    { key: 'dessert', label: 'Dessert', icon: '🍮', value: autoVoteDessert, setter: setAutoVoteDessert },
                    { key: 'fruit', label: 'Fruit', icon: '🍎', value: autoVoteFruit, setter: setAutoVoteFruit },
                  ].map(item => (
                      <div key={item.key} style={styles.subToggleRow}>
                        <span style={styles.subIcon}>{item.icon}</span>
                        <p style={styles.subToggleLabel}>{item.label}</p>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={item.value}
                            onClick={() => item.setter(!item.value)}
                            style={{
                              ...styles.toggleSmall,
                              background: item.value ? 'var(--primary)' : '#D1D5DB',
                            }}
                        >
                    <span style={{
                      ...styles.toggleKnobSmall,
                      transform: item.value ? 'translateX(12px)' : 'translateX(0)',
                    }} />
                        </button>
                      </div>
                  ))}
                </div>
            )}
          </div>

          {/* Change Password */}
          <div className="field-card" style={{ marginTop: 8 }}>
            <div
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                onClick={() => { setShowPassword(!showPassword); setPwError(''); setPwSuccess('') }}
            >
              <p style={{ fontSize: 14, fontWeight: 600, color: '#374151' }}>Change Password</p>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9CA3AF" strokeWidth="2"
                   style={{ transform: showPassword ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
                <path d="M6 9l6 6 6-6"/>
              </svg>
            </div>
            {showPassword && (
                <div style={{ marginTop: 16 }}>
                  <div className="input-group" style={{ marginBottom: 12 }}>
                    <label>New Password</label>
                    <input
                        type="password"
                        placeholder="Min 6 characters"
                        value={newPassword}
                        onChange={e => setNewPassword(e.target.value)}
                    />
                  </div>
                  <div className="input-group">
                    <label>Confirm Password</label>
                    <input
                        type="password"
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                    />
                  </div>

                  {pwError && <p style={styles.pwError}>{pwError}</p>}
                  {pwSuccess && <p style={styles.pwSuccess}>✓ {pwSuccess}</p>}

                  <button
                      className="btn btn-primary"
                      style={{ marginTop: 12, width: '100%' }}
                      onClick={handleChangePassword}
                      disabled={pwLoading}
                  >
                    {pwLoading ? <span className="spinner" /> : 'Update Password'}
                  </button>
                </div>
            )}
          </div>

          {/* Save button */}
          <button className="btn btn-primary" style={{ marginTop: 8 }} onClick={handleSave} disabled={saving}>
            {saving ? <span className="spinner" /> : saveMsg || 'Save Changes'}
          </button>

          {/* Logout */}
          <button className="btn btn-danger-outline" style={{ marginTop: 10 }} onClick={handleLogout}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#DC2626" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Log Out
          </button>

          <div style={{ height: 32 }} />
        </div>
      </div>
  )
}

const styles = {
  page: {
    display: 'flex',
    flexDirection: 'column',
    height: '100dvh',
    background: 'var(--bg)',
  },
  statusBar: { height: 44, flexShrink: 0 },
  scroll: {
    flex: 1,
    overflowY: 'auto',
    padding: '0 24px',
    WebkitOverflowScrolling: 'touch',
  },
  avatarSection: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    marginBottom: 24,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: '50%',
    background: 'var(--primary)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  initials: {
    fontSize: 22,
    fontWeight: 700,
    color: 'white',
  },
  displayName: {
    fontSize: 18,
    fontWeight: 700,
    color: '#1A1A1A',
    marginBottom: 6,
  },
  roleBadge: {
    padding: '4px 12px',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: 600,
  },
  hint: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 4,
  },
  toggleRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: 600,
    color: '#374151',
    margin: 0,
  },
  toggleHint: {
    fontSize: 11,
    color: '#9CA3AF',
    margin: '2px 0 0',
  },
  toggle: {
    width: 36,
    height: 20,
    borderRadius: 10,
    padding: 2,
    cursor: 'pointer',
    transition: 'background 0.2s',
    flexShrink: 0,
    border: 'none',
    outline: 'none',
    display: 'flex',
    alignItems: 'center',
  },
  toggleKnob: {
    width: 16,
    height: 16,
    borderRadius: '50%',
    background: 'white',
    boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
    transition: 'transform 0.2s',
    display: 'block',
  },
  toggleSmall: {
    width: 30,
    height: 17,
    borderRadius: 9,
    padding: '1.5px 2px',
    cursor: 'pointer',
    transition: 'background 0.2s',
    flexShrink: 0,
    border: 'none',
    outline: 'none',
    display: 'flex',
    alignItems: 'center',
    marginLeft: 'auto',
  },
  toggleKnobSmall: {
    width: 14,
    height: 14,
    borderRadius: '50%',
    background: 'white',
    boxShadow: '0 1px 2px rgba(0,0,0,0.12)',
    transition: 'transform 0.2s',
    display: 'block',
  },
  subToggles: {
    marginTop: 14,
    paddingTop: 12,
    borderTop: '1px solid #F3F4F6',
  },
  subToggleTitle: {
    fontSize: 11,
    fontWeight: 500,
    color: '#9CA3AF',
    margin: '0 0 8px',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  subToggleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 0',
  },
  subIcon: {
    fontSize: 14,
    lineHeight: 1,
  },
  subToggleLabel: {
    fontSize: 13,
    fontWeight: 500,
    color: '#374151',
    margin: 0,
    flex: 1,
  },
  pwError: {
    marginTop: 8,
    fontSize: 13,
    color: '#DC2626',
    fontWeight: 500,
  },
  pwSuccess: {
    marginTop: 8,
    fontSize: 13,
    color: '#1B7A4A',
    fontWeight: 500,
  },
}