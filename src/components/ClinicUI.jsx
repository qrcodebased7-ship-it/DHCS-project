import { formatDate, getDoctor } from '../utils/clinic.js'

export const Icon = ({ name, size = 19 }) => {
  const paths = {
    home: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    tooth: <path d="M12 4c-2-2-7-1-8 3-1 5 2 7 3 12 .4 2 2 2 3 0l2-5 2 5c1 2 2.6 2 3 0 1-5 4-7 3-12-1-4-6-5-8-3Z" />,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    megaphone: <><path d="m3 11 18-5v12L3 13v-2ZM11 14l1.5 6" /><path d="M3 11v2" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.tooth}</svg>
}

export const StatusBadge = ({ status }) => <span className={`status-badge status-${status.toLowerCase().replaceAll(' ', '-')}`}><i />{status}</span>
export const PageHeading = ({ eyebrow, title, description, action }) => <div className="page-heading"><div><span className="section-eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>
export const EmptyState = ({ title, text, action }) => <div className="empty-state"><span className="empty-icon"><Icon name="calendar" size={25} /></span><strong>{title}</strong><p>{text}</p>{action}</div>

const AppointmentRow = ({ item, doctors, admin, onStatus, onCancel, onReschedule, onRebook }) => <tr>
  <td><span className="table-date">{formatDate(item.date)}</span><small>{item.time}</small></td>
  {admin && <td><strong className="patient-cell">{item.patientName}</strong></td>}
  <td><strong>{item.service}</strong><small>{getDoctor(doctors, item.dentistId)}</small></td>
  <td><StatusBadge status={item.status} /></td>
  <td><div className="table-actions">
    {admin && item.status === 'Pending' && <><button className="action-text action-approve" onClick={() => onStatus(item, 'Approved')}>Approve</button><button className="action-text action-decline" onClick={() => onStatus(item, 'Declined')}>Decline</button></>}
    {admin && ['Approved', 'Rescheduled'].includes(item.status) && <button className="action-text" onClick={() => onStatus(item, 'Completed')}>Complete</button>}
    {(admin ? ['Pending', 'Approved', 'Rescheduled'] : ['Pending', 'Approved']).includes(item.status) && <button className="action-text" onClick={() => onReschedule(item)}>Reschedule</button>}
    {(admin ? ['Pending', 'Approved', 'Rescheduled'] : ['Pending', 'Approved']).includes(item.status) && <button className="action-icon danger-text" aria-label="Cancel appointment" onClick={() => onCancel(item.id)}><Icon name="close" size={16} /></button>}
    {item.status === 'Cancelled' && onRebook && <button className="action-text" onClick={() => onRebook(item)}>Book again</button>}
    {item.status === 'Completed' && <span className="muted-small">Visit complete</span>}
  </div></td>
</tr>

export function AppointmentTable({ items, doctors, admin, onStatus, onCancel, onReschedule, onRebook }) {
  return <div className="table-scroll"><table className="appointments-table"><thead><tr><th>DATE & TIME</th>{admin && <th>PATIENT</th>}<th>SERVICE & DENTIST</th><th>STATUS</th><th>ACTIONS</th></tr></thead><tbody>{items.map((item) => <AppointmentRow key={item.id} item={item} doctors={doctors} admin={admin} onStatus={onStatus} onCancel={onCancel} onReschedule={onReschedule} onRebook={onRebook} />)}</tbody></table></div>
}
