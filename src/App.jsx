import { useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import './styles/Clinic.css'
import './styles/Fonts.css'
import UserDashboard from './pages/UserDashboard.jsx'
import { AppointmentTable, EmptyState, Icon, PageHeading } from './components/ClinicUI.jsx'
import { dateOffset, formatDate, getDoctor, services, timeSlots } from './utils/clinic.js'
import { getCancellationIssue } from './utils/appointments.js'
import { registerAccount, signIn, signOutAccount, watchAuthState } from './services/authService.jsx'
import { emptyClinicData, persistClinicChanges, seedClinicCatalog, subscribeClinicData } from './services/clinicDataService.js'

function getFirebaseErrorMessage(error) {
  const messages = {
    'auth/email-already-in-use': 'An account already exists for this email.',
    'auth/invalid-credential': 'We couldn’t find an account with those details. Please try again.',
    'auth/invalid-email': 'Enter a valid email address.',
    'auth/weak-password': 'Choose a password with at least 8 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'permission-denied': 'Firebase denied access. Check that the deployed Firestore rules match firestore.rules.',
  }
  return messages[error?.code] || error?.message || 'Firebase could not complete the request. Please try again.'
}

function App() {
  const [data, setData] = useState(emptyClinicData)
  const dataRef = useRef(data)
  const [currentUser, setCurrentUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [activePage, setActivePage] = useState('Overview')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [toast, setToast] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelReason, setCancelReason] = useState('Change of plans')
  const [cancelNote, setCancelNote] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All statuses')
  const [dateFilter, setDateFilter] = useState('')
  const [dentistFilter, setDentistFilter] = useState('All dentists')
  const [booking, setBooking] = useState({ service: services[0], dentistId: 'd1', date: dateOffset(1), time: '', notes: '' })
  const [authError, setAuthError] = useState('')

  const updateData = (updater) => {
    const source = dataRef.current
    const next = typeof updater === 'function' ? updater(source) : updater
    dataRef.current = next
    setData(next)
    persistClinicChanges(source, next).catch((error) => {
      console.error('Could not persist clinic changes to Firestore.', error)
      if (dataRef.current === next) {
        dataRef.current = source
        setData(source)
      }
      notify(getFirebaseErrorMessage(error))
    })
  }
  const notify = (message) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }
  useEffect(() => {
    let stopClinicData
    let generation = 0
    const stopAuth = watchAuthState((user) => {
      generation += 1
      const currentGeneration = generation
      if (stopClinicData) stopClinicData()
      if (!user) {
        const empty = emptyClinicData()
        dataRef.current = empty
        setData(empty)
        setCurrentUser(null)
        setAuthReady(true)
        return
      }

      setCurrentUser(user)
      setAuthReady(true)
      const empty = emptyClinicData()
      dataRef.current = empty
      setData(empty)
      const connectData = async () => {
        if (user.role === 'admin') await seedClinicCatalog()
        if (currentGeneration !== generation) return
        stopClinicData = subscribeClinicData(user, (clinicData) => {
          dataRef.current = clinicData
          setData(clinicData)
        }, (error) => {
          console.error('Could not read clinic data from Firestore.', error)
          notify(getFirebaseErrorMessage(error))
        })
      }
      connectData().catch((error) => {
        console.error('Could not initialize Firestore clinic data.', error)
        notify(getFirebaseErrorMessage(error))
      })
    }, (error) => {
      console.error('Firebase authentication state could not be loaded.', error)
      setAuthError(getFirebaseErrorMessage(error))
      setCurrentUser(null)
      setAuthReady(true)
      signOutAccount().catch((signOutError) => {
        console.error('Could not clear the invalid Firebase session.', signOutError)
      })
    })
    return () => {
      generation += 1
      if (stopClinicData) stopClinicData()
      stopAuth()
    }
  }, [])
  const patientAppointments = useMemo(() => data.appointments.filter((item) => currentUser && item.userId === currentUser.id).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)), [data.appointments, currentUser])
  const menuItems = currentUser?.role === 'admin'
    ? ['Overview', 'Appointments', 'Calendar', 'Patients', 'Dentists', 'Services', 'Announcements', 'Cancellation log']
    : ['Overview', 'Book appointment', 'My appointments', 'Treatment history', 'Our dentists', 'My profile', 'Notifications']
  const notificationUserId = currentUser?.role === 'admin' ? 'clinic' : currentUser?.id
  const unreadCount = data.notifications.filter((item) => item.userId === notificationUserId && !item.read).length

  const login = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim().toLowerCase()
    const password = String(form.get('password'))
    try {
      await signIn(email, password)
      setActivePage('Overview')
      setAuthError('')
    } catch (error) {
      console.error('Firebase sign-in failed.', error)
      setAuthError(getFirebaseErrorMessage(error))
    }
  }
  const register = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const email = String(form.get('email')).trim().toLowerCase()
    const password = String(form.get('password'))
    if (password.length < 8) { setAuthError('Choose a password with at least 8 characters.'); return }
    try {
      await registerAccount({ name, email, password })
      setActivePage('Overview')
      setAuthError('')
    } catch (error) {
      console.error('Firebase registration failed.', error)
      setAuthError(getFirebaseErrorMessage(error))
    }
  }
  const logout = async () => {
    try {
      await signOutAccount()
      setActivePage('Overview')
      setAuthMode('login')
    } catch (error) {
      console.error('Firebase sign-out failed.', error)
      notify(getFirebaseErrorMessage(error))
    }
  }
  const addNotification = (userId, message, appointmentId) => ({
    id: `nt-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`, userId, message, appointmentId, createdAt: new Date().toISOString(), read: false,
  })
  const bookAppointment = (event) => {
    event.preventDefault()
    if ((data.daysOff || []).includes(booking.date) || !(data.timeSlots || timeSlots).includes(booking.time)) { notify('Please choose an available clinic date and time.'); return }
    const conflict = data.appointments.some((item) => item.dentistId === booking.dentistId && item.date === booking.date && item.time === booking.time && !['Cancelled', 'Declined'].includes(item.status))
    if (conflict) { notify('That time was just booked. Please choose another slot.'); return }
    const appointment = { ...booking, id: `a-${Date.now()}`, userId: currentUser.id, patientName: currentUser.name, status: 'Pending', createdAt: new Date().toISOString() }
    updateData((previous) => ({
      ...previous,
      appointments: [...previous.appointments, appointment],
      notifications: [...previous.notifications, addNotification('clinic', `${currentUser.name} requested a ${appointment.service.toLowerCase()} on ${formatDate(appointment.date)}.`, appointment.id)],
    }))
    setBooking({ ...booking, time: '', notes: '' })
    notify('Appointment requested! The clinic will confirm your time shortly.')
    setActivePage('My appointments')
  }
  const cancelAppointment = () => {
    const item = data.appointments.find((appointment) => appointment.id === cancelTarget)
    const cancellationIssue = getCancellationIssue(item, currentUser)
    if (cancellationIssue) {
      setCancelTarget(null)
      const messages = {
        missing: 'This appointment is no longer available to cancel.',
        'not-owner': 'You can only cancel your own appointments.',
        status: 'This appointment can no longer be cancelled.',
        'invalid-time': 'The appointment time is invalid. Please contact the clinic.',
        'invalid-date': 'The appointment date is invalid. Please contact the clinic.',
        'within-24-hours': 'This appointment is within 24 hours. Please contact the clinic to cancel.',
      }
      notify(messages[cancellationIssue])
      return
    }
    if (!cancelReason.trim()) {
      notify('Select a cancellation reason before continuing.')
      return
    }
    const reason = cancelReason.trim() + (cancelNote.trim() ? ` — ${cancelNote.trim()}` : '')
    updateData((previous) => ({
      ...previous,
      appointments: previous.appointments.map((appointment) => appointment.id === item.id ? { ...appointment, status: 'Cancelled', cancellationReason: reason, cancelledBy: currentUser.role === 'admin' ? 'admin' : 'patient', cancelledAt: new Date().toISOString() } : appointment),
      notifications: [...previous.notifications, addNotification(item.userId, `Your appointment on ${formatDate(item.date)} was cancelled. Reason: ${reason}`, item.id), addNotification('clinic', `${currentUser.name} cancelled an appointment for ${item.patientName}. Reason: ${reason}`, item.id)],
    }))
    setCancelTarget(null)
    setCancelNote('')
    notify('Appointment cancelled. The time slot is available again.')
  }
  const changeStatus = (item, status) => {
    let clinicalNotes = {}
    if (status === 'Completed') {
      clinicalNotes = {
        diagnosis: window.prompt('Add a diagnosis (optional):', item.diagnosis || '') || '',
        dentistNotes: window.prompt('Add dentist notes (optional):', item.dentistNotes || '') || '',
      }
    }
    updateData((previous) => ({
      ...previous,
      appointments: previous.appointments.map((appointment) => appointment.id === item.id ? { ...appointment, status, ...clinicalNotes } : appointment),
      notifications: [...previous.notifications, addNotification(item.userId, `Your ${item.service.toLowerCase()} on ${formatDate(item.date)} is now ${status.toLowerCase()}.`, item.id)],
    }))
    notify(`Appointment ${status.toLowerCase()}. Patient notification added.`)
  }
  const reschedule = (item) => {
    if (currentUser.role !== 'admin') {
      const issue = getCancellationIssue(item, currentUser)
      if (issue) {
        notify(issue === 'within-24-hours'
          ? 'This appointment is within 24 hours. Please contact the clinic to reschedule.'
          : 'Only your pending or approved appointments can be rescheduled.')
        return
      }
    }
    const newDate = window.prompt('New appointment date (YYYY-MM-DD):', item.date)
    if (!newDate) return
    const newTime = window.prompt('New appointment time (e.g. 10:00 AM):', item.time)
    if (!newTime) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) || !(data.timeSlots || timeSlots).includes(newTime)) { notify('Please enter a valid date and one of the listed appointment times.'); return }
    const conflict = data.appointments.some((appointment) => appointment.id !== item.id && appointment.dentistId === item.dentistId && appointment.date === newDate && appointment.time === newTime && !['Cancelled', 'Declined'].includes(appointment.status))
    if (conflict) { notify('That dentist already has an appointment at this time.'); return }
    updateData((previous) => ({
      ...previous,
      appointments: previous.appointments.map((appointment) => appointment.id === item.id ? { ...appointment, date: newDate, time: newTime, status: 'Rescheduled' } : appointment),
      notifications: [...previous.notifications, addNotification(item.userId, `Your appointment has been rescheduled to ${formatDate(newDate)} at ${newTime}.`, item.id)],
    }))
    notify('Appointment rescheduled and patient notified.')
  }
  const markRead = () => updateData((previous) => ({ ...previous, notifications: previous.notifications.map((item) => item.userId === notificationUserId ? { ...item, read: true } : item) }))
  const saveProfile = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const updated = { ...currentUser, name: String(form.get('name')).trim(), phone: String(form.get('phone')).trim(), age: String(form.get('age')).trim(), dentalHistory: String(form.get('dentalHistory')).trim() }
    updateData((previous) => ({
      ...previous,
      users: previous.users.map((user) => user.id === currentUser.id ? updated : user),
      appointments: previous.appointments.map((appointment) => appointment.userId === currentUser.id ? { ...appointment, patientName: updated.name } : appointment),
    }))
    setCurrentUser(updated)
    notify('Your profile has been saved.')
  }
  const addDoctor = () => {
    const name = window.prompt('Dentist full name:')
    if (!name?.trim()) return
    const specialty = window.prompt('Specialty:') || 'General Dentist'
    const doctor = { id: `d-${Date.now()}`, name: name.trim(), specialty, days: 'Mon, Wed, Fri', initials: name.trim().split(' ').slice(-2).map((part) => part[0]).join('').toUpperCase(), color: 'blue' }
    updateData((previous) => ({ ...previous, doctors: [...previous.doctors, doctor] }))
    notify('Dentist added to your team.')
  }
  const addAnnouncement = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const announcement = { id: `n-${Date.now()}`, title: String(form.get('title')).trim(), message: String(form.get('message')).trim(), date: new Date().toISOString(), isActive: true }
    updateData((previous) => ({ ...previous, announcements: [announcement, ...previous.announcements] }))
    event.currentTarget.reset()
    notify('Announcement posted to the patient dashboard.')
  }

  if (!authReady) return <main className="auth-page"><section className="auth-form-side"><div className="auth-form-wrap"><span className="auth-kicker">BRIGHTSMILE DENTAL CARE</span><h2>Connecting to your clinic…</h2><p className="auth-subtitle">Checking your secure Firebase session.</p></div></section></main>
  if (!currentUser) return <AuthScreen mode={authMode} setMode={setAuthMode} onLogin={login} onRegister={register} error={authError} />

  const admin = currentUser.role === 'admin'
  const visibleAppointments = (admin ? data.appointments : patientAppointments).filter((item) => {
    const patientName = item.patientName.toLowerCase()
    return (!admin || patientName.includes(search.toLowerCase()) || item.service.toLowerCase().includes(search.toLowerCase()))
      && (statusFilter === 'All statuses' || item.status === statusFilter)
      && (!dateFilter || item.date === dateFilter)
      && (dentistFilter === 'All dentists' || item.dentistId === dentistFilter)
  }).sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
  const cancellationItems = data.appointments.filter((item) => item.status === 'Cancelled').sort((a, b) => (b.cancelledAt || '').localeCompare(a.cancelledAt || ''))

  return (
    <div className="app-shell">
      {mobileMenu && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}
      <aside className={`sidebar ${mobileMenu ? 'sidebar-open' : ''}`}>
        <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setActivePage('Overview') }}>
          <span className="brand-mark"><Icon name="tooth" size={24} /></span>
          <span><strong>bright<span>smile</span></strong><small>DENTAL CARE</small></span>
        </a>
        <div className="workspace-label">{admin ? 'CLINIC WORKSPACE' : 'YOUR CARE'}</div>
        <nav className="side-nav" aria-label="Main navigation">
          {menuItems.map((item) => <button key={item} className={`nav-item ${activePage === item ? 'nav-active' : ''}`} onClick={() => { setActivePage(item); setMobileMenu(false); if (item === 'Notifications') markRead() }}>
            <Icon name={item.includes('Calendar') || item.includes('appointment') || item.includes('Appointments') || item.includes('history') ? 'calendar' : item.includes('Dentist') ? 'tooth' : item.includes('Patient') ? 'users' : item.includes('profile') ? 'user' : item.includes('Notification') ? 'bell' : item.includes('announcement') ? 'megaphone' : item.includes('log') ? 'shield' : 'home'} />
            <span>{item}</span>
            {item === 'Notifications' && unreadCount > 0 && <span className="nav-count">{unreadCount}</span>}
          </button>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><span className="help-icon"><Icon name="tooth" /></span><strong>Need a hand?</strong><p>We’re always happy to help with your smile.</p><a href="mailto:hello@brightsmile.example">Contact the clinic <Icon name="chevron" size={14} /></a></div>
          <div className="user-mini">
            <span className="avatar">{currentUser.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
            <button className="user-mini-info user-mini-profile" onClick={() => setActivePage(admin ? 'Patients' : 'My profile')}><strong>{currentUser.name}</strong><small>{admin ? 'Clinic administrator' : 'Patient account'}</small></button>
            <button className="logout-icon" aria-label="Log out" onClick={(event) => { event.stopPropagation(); logout() }}><Icon name="logout" /></button>
          </div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <button className="mobile-menu-button" aria-label="Open menu" onClick={() => setMobileMenu(true)}><Icon name="menu" /></button>
          <div className="breadcrumbs">BrightSmile <span>/</span> <strong>{activePage}</strong></div>
          <div className="topbar-right">
            <span className="today-label">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            <button className="icon-button notification-button" aria-label={`${unreadCount} unread notifications`} onClick={() => { setActivePage(admin ? 'Appointments' : 'Notifications'); markRead() }}><Icon name="bell" />{unreadCount > 0 && <i />}</button>
            <button className="topbar-avatar" onClick={() => setActivePage(admin ? 'Patients' : 'My profile')}>{currentUser.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</button>
          </div>
        </header>
        <div className="page-content">
          {admin ? <AdminPage
            page={activePage} user={currentUser} data={data} appointments={visibleAppointments} allAppointments={data.appointments}
            statusFilter={statusFilter} setStatusFilter={setStatusFilter} dateFilter={dateFilter} setDateFilter={setDateFilter}
            dentistFilter={dentistFilter} setDentistFilter={setDentistFilter} search={search} setSearch={setSearch}
            changeStatus={changeStatus} reschedule={reschedule} setCancelTarget={setCancelTarget}
            addDoctor={addDoctor} addAnnouncement={addAnnouncement} cancellationItems={cancellationItems}
            setActivePage={setActivePage} updateData={updateData} notify={notify}
          /> : <UserDashboard
            page={activePage} user={currentUser} data={data} appointments={visibleAppointments}
            booking={booking} setBooking={setBooking} bookAppointment={bookAppointment}
            statusFilter={statusFilter} setStatusFilter={setStatusFilter} setCancelTarget={setCancelTarget}
            reschedule={reschedule} setActivePage={setActivePage}
            saveProfile={saveProfile} markRead={markRead}
          />}
        </div>
      </main>
      {cancelTarget && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCancelTarget(null) }}>
        <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="cancel-title">
          <span className="modal-symbol"><Icon name="close" size={22} /></span>
          <button className="modal-close" aria-label="Close" onClick={() => setCancelTarget(null)}><Icon name="close" /></button>
          <h2 id="cancel-title">Cancel this appointment?</h2>
          <p>Are you sure you want to cancel? {currentUser.role === 'admin' ? 'The patient will receive a notification.' : 'The clinic will be notified and your time slot will be released.'}</p>
          <label className="field-label" htmlFor="cancel-reason">Reason for cancellation</label>
          <select id="cancel-reason" className="form-control" value={cancelReason} onChange={(event) => setCancelReason(event.target.value)}><option>Change of plans</option><option>Feeling unwell</option><option>Found another time</option><option>Schedule conflict</option><option>Other</option></select>
          <label className="field-label" htmlFor="cancel-note">Additional note <span>(optional)</span></label>
          <textarea id="cancel-note" className="form-control" rows="2" placeholder="Anything else we should know?" value={cancelNote} onChange={(event) => setCancelNote(event.target.value)} />
          <div className="modal-actions"><button className="button button-outline" onClick={() => setCancelTarget(null)}>Keep appointment</button><button className="button button-danger" onClick={cancelAppointment}>Yes, cancel appointment</button></div>
        </section>
      </div>}
      {toast && <div className="toast-message" role="status"><span className="toast-check"><Icon name="check" size={15} /></span>{toast}</div>}
    </div>
  )
}

function AuthScreen({ mode, setMode, onLogin, onRegister, error }) {
  return <main className="auth-page">
    <section className="auth-visual">
      <a className="brand auth-brand" href="#"><span className="brand-mark"><Icon name="tooth" size={24} /></span><span><strong>bright<span>smile</span></strong><small>DENTAL CARE</small></span></a>
      <div className="auth-visual-content">
        <span className="eyebrow"><span className="eyebrow-dot" /> YOUR HAPPY, HEALTHY SMILE STARTS HERE</span>
        <h1>A little care goes a <em>long way.</em></h1>
        <p>Thoughtful dental care, made simple. Book a visit, meet your dentist, and feel good about your smile.</p>
        <div className="auth-visual-photo"><span className="auth-art-tooth"><Icon name="tooth" size={105} /></span><span className="auth-art-sparkle">✧</span><div className="photo-caption"><span className="photo-sparkle">✳</span><span><strong>Care that makes you smile.</strong><small>Friendly people. Gentle dentistry.</small></span></div></div>
        <div className="trust-row"><div className="trust-avatars"><span>OC</span><span>MP</span><span>EB</span></div><div><strong>1,200+ happy smiles</strong><small>in our community</small></div><div className="trust-stars">★★★★★</div></div>
      </div>
      <div className="auth-visual-footer">Gentle care for every kind of smile <span>✦</span></div>
    </section>
    <section className="auth-form-side">
      <div className="auth-form-wrap">
        <div className="auth-mobile-brand"><span className="brand-mark"><Icon name="tooth" size={23} /></span><strong>bright<span>smile</span></strong></div>
        <span className="auth-kicker">{mode === 'login' ? 'WELCOME BACK' : 'YOUR SMILE JOURNEY STARTS HERE'}</span>
        <h2>{mode === 'login' ? 'Good to see you again.' : 'Let’s get to know you.'}</h2>
        <p className="auth-subtitle">{mode === 'login' ? 'Sign in to your account to continue.' : 'Create an account to make your first appointment.'}</p>
        <div className="auth-toggle"><button className={mode === 'login' ? 'selected' : ''} onClick={() => setMode('login')}>Sign in</button><button className={mode === 'register' ? 'selected' : ''} onClick={() => setMode('register')}>Create account</button></div>
        <form className="auth-form" onSubmit={mode === 'login' ? onLogin : onRegister}>
          {mode === 'register' && <label className="field-wrap"><span>Your name</span><input name="name" className="form-control" placeholder="e.g. Jamie Parker" required autoComplete="name" /></label>}
          <label className="field-wrap"><span>Email address</span><input name="email" type="email" className="form-control" placeholder="you@example.com" required autoComplete="email" /></label>
          <label className="field-wrap"><span>Password</span><input name="password" type="password" className="form-control" placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'} required minLength={mode === 'register' ? 8 : undefined} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} /></label>
          {error && <div className="auth-error" role="alert">{error}</div>}
          <button className="button button-primary auth-submit" type="submit">{mode === 'login' ? 'Sign in to your account' : 'Create my account'} <Icon name="chevron" size={17} /></button>
        </form>
        {mode === 'login' && <div className="demo-credentials"><Icon name="shield" size={17} /><span><strong>Secure clinic access</strong><small>Patient accounts can be created here. Contact the clinic administrator for an admin account.</small></span></div>}
        <p className="auth-terms">By continuing, you agree to our <a href="mailto:hello@brightsmile.example">Terms of Service</a> and <a href="mailto:hello@brightsmile.example">Privacy Policy</a>.</p>
      </div>
    </section>
  </main>
}

function AdminPage({ page, user, data, appointments, allAppointments, statusFilter, setStatusFilter, dateFilter, setDateFilter, dentistFilter, setDentistFilter, search, setSearch, changeStatus, reschedule, setCancelTarget, addDoctor, addAnnouncement, cancellationItems, setActivePage, updateData, notify }) {
  const today = dateOffset(0)
  const pendingCount = allAppointments.filter((item) => item.status === 'Pending').length
  const titleMap = { Overview: 'Your clinic, at a glance.', Appointments: 'The appointment book.', Calendar: 'A clear view of the week.', Patients: 'Your patients.', Dentists: 'Meet your care team.', Services: 'Care, made simple.', Announcements: 'A note for your patients.', 'Cancellation log': 'A clear record of changes.' }
  const changeAvailability = (doctor) => {
    const days = window.prompt('Available days:', doctor.days)
    if (!days) return
    updateData((previous) => ({ ...previous, doctors: previous.doctors.map((item) => item.id === doctor.id ? { ...item, days } : item) }))
    notify('Dentist availability updated.')
  }
  const addService = () => {
    const name = window.prompt('Name of the new service:')
    if (!name?.trim()) return
    if ((data.services || services).some((item) => item.toLowerCase() === name.trim().toLowerCase())) { notify('That service is already on the list.'); return }
    updateData((previous) => ({ ...previous, services: [...(previous.services || services), name.trim()] }))
    notify('New service added to the booking form.')
  }
  const editTimeSlots = () => {
    const value = window.prompt('Enter the appointment times, separated by commas:', (data.timeSlots || timeSlots).join(', '))
    if (!value) return
    const nextSlots = [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
    if (!nextSlots.length) { notify('Keep at least one appointment time available.'); return }
    updateData((previous) => ({ ...previous, timeSlots: nextSlots }))
    notify('Appointment time slots updated.')
  }
  const setDayOff = () => {
    const date = window.prompt('Clinic day off (YYYY-MM-DD):', dateOffset(7))
    if (!date) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { notify('Enter a date in YYYY-MM-DD format.'); return }
    updateData((previous) => ({ ...previous, daysOff: [...new Set([...(previous.daysOff || []), date])] }))
    notify('Clinic day off added. Booking slots are disabled for that date.')
  }
  return <>
    {page === 'Overview' && <section><div className="admin-welcome"><div><span className="section-eyebrow">CLINIC OVERVIEW</span><h1>{titleMap[page]}</h1><p>Good morning, {user.name.split(' ')[0]}. Here’s what’s happening today.</p></div><div className="admin-welcome-icon"><Icon name="tooth" size={52} /></div></div>
      <div className="admin-stats-grid"><StatCard icon="users" label="Total patients" value={data.users.filter((item) => item.role === 'patient').length} tone="mint" change="In your care" /><StatCard icon="calendar" label="Today’s appointments" value={allAppointments.filter((item) => item.date === today && !['Cancelled', 'Declined'].includes(item.status)).length} tone="blue" change="On the schedule" /><StatCard icon="clock" label="Pending requests" value={pendingCount} tone="peach" change={pendingCount ? 'Ready for review' : 'All caught up'} /><StatCard icon="check" label="Completed check-ups" value={allAppointments.filter((item) => item.status === 'Completed' && item.service.toLowerCase().includes('check')).length} tone="lavender" change="All time" /><StatCard icon="close" label="Cancelled appointments" value={cancellationItems.length} tone="rose" change="See cancellation log" onClick={() => setActivePage('Cancellation log')} /></div>
      <div className="admin-overview-columns"><div className="panel admin-recent-panel"><div className="panel-heading"><div><span className="section-eyebrow">NEEDS YOUR ATTENTION</span><h2>Recent appointment requests</h2></div><button className="text-button" onClick={() => setActivePage('Appointments')}>See all <Icon name="chevron" size={15} /></button></div>{allAppointments.filter((item) => item.status === 'Pending').length ? <AppointmentTable items={allAppointments.filter((item) => item.status === 'Pending').slice(0, 4)} doctors={data.doctors} admin onStatus={changeStatus} onCancel={setCancelTarget} onReschedule={reschedule} /> : <div className="admin-clear-state"><span className="clear-check"><Icon name="check" /></span><span><strong>You’re all caught up!</strong><small>No appointment requests need a review.</small></span></div>}</div><div className="panel today-panel"><div className="panel-heading"><div><span className="section-eyebrow">AT THE CLINIC</span><h2>Today’s schedule</h2></div><span className="today-date-chip">{new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span></div>{allAppointments.filter((item) => item.date === today && !['Cancelled', 'Declined'].includes(item.status)).length ? allAppointments.filter((item) => item.date === today && !['Cancelled', 'Declined'].includes(item.status)).map((item) => <div className="schedule-line" key={item.id}><span className="schedule-time">{item.time}</span><i /><span><strong>{item.patientName}</strong><small>{item.service} · {getDoctor(data.doctors, item.dentistId)}</small></span></div>) : <p className="no-schedule">No appointments scheduled for today.</p>}<button className="text-button today-schedule-link" onClick={() => setActivePage('Calendar')}>Open calendar <Icon name="chevron" size={15} /></button></div></div>
    </section>}
    {page === 'Appointments' && <section><PageHeading eyebrow="YOUR CLINIC SCHEDULE" title={titleMap[page]} description="Review patient requests and keep the day running smoothly." />
      <div className="admin-filter-bar"><label className="search-field"><Icon name="search" size={17} /><input placeholder="Search patients or services..." value={search} onChange={(event) => setSearch(event.target.value)} /></label><select className="form-control" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{['All statuses', 'Pending', 'Approved', 'Rescheduled', 'Completed', 'Cancelled', 'Declined'].map((status) => <option key={status}>{status}</option>)}</select><input aria-label="Filter appointments by date" type="date" className="form-control" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} /><select className="form-control" value={dentistFilter} onChange={(event) => setDentistFilter(event.target.value)}><option value="All dentists">All dentists</option>{data.doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}</select></div>
      <div className="panel table-panel admin-table-panel"><div className="table-panel-heading"><div><strong>All appointments</strong><span>{appointments.length} results</span></div><button className="button button-primary compact-button" onClick={() => setActivePage('Calendar')}><Icon name="calendar" size={16} /> View calendar</button></div>{appointments.length ? <AppointmentTable items={appointments} doctors={data.doctors} admin onStatus={changeStatus} onCancel={setCancelTarget} onReschedule={reschedule} /> : <EmptyState title="No appointments match those filters." text="Try clearing one or more of your filters." />}</div>
    </section>}
    {page === 'Calendar' && <section><PageHeading eyebrow="SCHEDULE AT A GLANCE" title={titleMap[page]} description="A rolling two-week look at the clinic’s appointments." action={<button className="button button-outline" onClick={() => setActivePage('Appointments')}>Appointment list</button>} />
      <div className="calendar-grid">{Array.from({ length: 14 }, (_, index) => dateOffset(index)).map((date) => { const items = allAppointments.filter((item) => item.date === date && !['Cancelled', 'Declined'].includes(item.status)); const parsed = new Date(`${date}T12:00:00`); return <article className={`panel calendar-day ${date === today ? 'calendar-today' : ''}`} key={date}><div className="calendar-day-heading"><span>{parsed.toLocaleDateString('en-US', { weekday: 'short' })}</span><strong>{parsed.getDate()}</strong></div>{items.length ? items.map((item) => <button className="calendar-event" key={item.id} onClick={() => setActivePage('Appointments')}><b>{item.time}</b><span>{item.patientName}</span><small>{item.service}</small></button>) : <span className="calendar-empty">No visits</span>}</article> })}</div>
    </section>}
    {page === 'Patients' && <section><PageHeading eyebrow="PEOPLE IN YOUR CARE" title={titleMap[page]} description="A quick view of your patients and their recent visit history." />
      <div className="patient-record-grid">{data.users.filter((item) => item.role === 'patient').map((patient) => { const visits = allAppointments.filter((item) => item.userId === patient.id); return <article className="panel patient-record" key={patient.id}><div className="patient-record-head"><span className="avatar">{patient.name.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{patient.name}</strong><small>{patient.email}</small></span></div><div className="patient-detail-row"><span>Contact</span><strong>{patient.phone || 'Not provided'}</strong></div><div className="patient-detail-row"><span>Age</span><strong>{patient.age || 'Not provided'}</strong></div><div className="patient-history-note"><small>DENTAL HISTORY</small><p>{patient.dentalHistory || 'No dental history added yet.'}</p></div><div className="patient-visits"><strong>{visits.length} visits</strong><span>{visits.filter((item) => item.status === 'Completed').length} completed</span></div>{visits.length > 0 && <div className="patient-last-visit"><span>Latest visit</span><strong>{formatDate(visits.sort((a, b) => b.date.localeCompare(a.date))[0].date)}</strong></div>}<button className="button button-light full-width" onClick={() => { setSearch(patient.name); setActivePage('Appointments') }}>View appointment history <Icon name="chevron" size={15} /></button></article> })}</div>
    </section>}
    {page === 'Dentists' && <section><PageHeading eyebrow="YOUR CLINIC TEAM" title={titleMap[page]} description="Manage your dentists and the days they’re available." action={<button className="button button-primary" onClick={addDoctor}><Icon name="plus" size={17} /> Add dentist</button>} />
      <div className="panel dentist-management-table"><div className="table-scroll"><table className="appointments-table"><thead><tr><th>DENTIST</th><th>SPECIALTY</th><th>AVAILABLE DAYS</th><th>UPCOMING VISITS</th><th>ACTIONS</th></tr></thead><tbody>{data.doctors.map((doctor) => <tr key={doctor.id}><td><div className="dentist-table-cell"><span className={`doctor-avatar ${doctor.color}`}>{doctor.initials}</span><strong>{doctor.name}</strong></div></td><td>{doctor.specialty}</td><td>{doctor.days}</td><td>{allAppointments.filter((item) => item.dentistId === doctor.id && item.date >= today && !['Cancelled', 'Declined'].includes(item.status)).length}</td><td><button className="action-text" onClick={() => changeAvailability(doctor)}>Edit availability</button></td></tr>)}</tbody></table></div></div>
      <div className="management-note"><Icon name="clock" /><span><strong>Schedule and time slots</strong><small>{(data.timeSlots || timeSlots).join(' · ')}. Booked slots are blocked automatically for each dentist.</small></span></div>
    </section>}
    {page === 'Services' && <section><PageHeading eyebrow="WHAT WE OFFER" title={titleMap[page]} description="Manage patient services, booking times, and clinic days off." action={<button className="button button-primary" onClick={addService}><Icon name="plus" size={17} /> Add service</button>} />
      <div className="service-management-grid">{(data.services || services).map((service, index) => <article className="panel managed-service" key={service}><span className="managed-service-icon"><Icon name={index === 1 ? 'check' : 'tooth'} /></span><div><span className="section-eyebrow">DENTAL CARE</span><h3>{service}</h3><p>{['A thoughtful visit to check in on your oral health and make a plan together.', 'A gentle professional cleaning to keep your teeth and gums feeling their best.', 'Comfortable care to restore a tooth and help relieve sensitivity.', 'Compassionate care with comfort and recovery guidance throughout.', 'A first conversation about your smile and orthodontic options.'][index] || 'Personalized care from our friendly dental team.'}</p></div><span className="service-active"><i /> Available</span></article>)}</div>
      <div className="schedule-controls"><div className="panel schedule-control-card"><span className="managed-service-icon"><Icon name="clock" /></span><div><strong>Appointment time slots</strong><small>{(data.timeSlots || timeSlots).join(' · ')}</small></div><button className="button button-outline" onClick={editTimeSlots}>Edit times</button></div><div className="panel schedule-control-card"><span className="managed-service-icon"><Icon name="calendar" /></span><div><strong>Clinic days off</strong><small>{(data.daysOff || []).length ? data.daysOff.map(formatDate).join(' · ') : 'No clinic days off added.'}</small></div><button className="button button-outline" onClick={setDayOff}>Add day off</button></div></div>
    </section>}
    {page === 'Announcements' && <section><PageHeading eyebrow="A FRIENDLY NOTE" title={titleMap[page]} description="Share updates and helpful reminders with patients." />
      <div className="announcement-admin-layout"><form className="panel announcement-form" onSubmit={addAnnouncement}><div className="form-section-title"><span className="announcement-icon"><Icon name="megaphone" /></span><div><strong>Write an announcement</strong><small>It will appear on every patient dashboard.</small></div></div><label className="field-wrap"><span>Headline</span><input className="form-control" name="title" placeholder="e.g. Holiday opening hours" required /></label><label className="field-wrap"><span>Your message</span><textarea className="form-control" rows="4" name="message" placeholder="Write a short, friendly update..." required /></label><button className="button button-primary" type="submit"><Icon name="plus" size={16} /> Post announcement</button></form>
        <div className="announcement-admin-list"><h2>Recent announcements</h2>{data.announcements.map((announcement) => <article className="panel announcement-admin-card" key={announcement.id}><span className="announcement-icon"><Icon name="megaphone" /></span><div><small>{new Date(announcement.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</small><strong>{announcement.title}</strong><p>{announcement.message}</p></div></article>)}</div></div>
    </section>}
    {page === 'Cancellation log' && <section><PageHeading eyebrow="APPOINTMENT HISTORY" title={titleMap[page]} description="Cancellations are kept here so the clinic always has a clear record." />
      {cancellationItems.length ? <div className="panel table-panel"><div className="table-scroll"><table className="appointments-table"><thead><tr><th>APPOINTMENT</th><th>PATIENT</th><th>CANCELLED BY</th><th>REASON</th><th>DATE CANCELLED</th></tr></thead><tbody>{cancellationItems.map((item) => <tr key={item.id}><td><strong>{formatDate(item.date)}</strong><small>{item.time} · {item.service}</small></td><td>{item.patientName}</td><td><span className="cancelled-by-chip">{item.cancelledBy === 'admin' ? 'Clinic admin' : 'Patient'}</span></td><td className="cancellation-reason">{item.cancellationReason || 'Reason not provided'}</td><td>{item.cancelledAt ? new Date(item.cancelledAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}</td></tr>)}</tbody></table></div></div> : <EmptyState title="No cancellations to report." text="When an appointment is cancelled, the details will be recorded here." />}
    </section>}
  </>
}

function StatCard({ icon, label, value, tone, change, onClick }) {
  const Tag = onClick ? 'button' : 'article'
  return <Tag className={`panel stat-card stat-${tone}`} onClick={onClick}><span className="stat-icon"><Icon name={icon} /></span><span className="stat-label">{label}</span><strong className="stat-value">{value}</strong><span className="stat-change">{change}</span></Tag>
}

export default App
