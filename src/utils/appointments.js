const cancellationCutoffMs = 24 * 60 * 60 * 1000

export function getCancellationIssue(appointment, user, now = Date.now()) {
  if (!appointment) return 'missing'
  if (user.role !== 'admin' && appointment.userId !== user.id) return 'not-owner'

  const allowedStatuses = user.role === 'admin'
    ? ['Pending', 'Approved', 'Rescheduled']
    : ['Pending', 'Approved']
  if (!allowedStatuses.includes(appointment.status)) return 'status'

  const timeParts = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(appointment.time)
  if (!timeParts) return 'invalid-time'
  const hours = (Number(timeParts[1]) % 12) + (timeParts[3] === 'PM' ? 12 : 0)
  const beginsAt = new Date(`${appointment.date}T${String(hours).padStart(2, '0')}:${timeParts[2]}:00`)
  if (Number.isNaN(beginsAt.getTime())) return 'invalid-date'
  if (user.role !== 'admin' && beginsAt.getTime() - now < cancellationCutoffMs) return 'within-24-hours'

  return null
}
