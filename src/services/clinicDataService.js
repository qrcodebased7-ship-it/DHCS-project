import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from './firebase.jsx'
import { dentists, services, timeSlots } from '../utils/clinic.js'

const activeAppointmentStatuses = ['Pending', 'Approved', 'Rescheduled', 'Completed']

export const emptyClinicData = () => ({
  users: [],
  doctors: [],
  appointments: [],
  services: [],
  timeSlots: [],
  daysOff: [],
  announcements: [],
  notifications: [],
})

const slotKeyFor = (appointment) => [appointment.dentistId, appointment.date, appointment.time]
  .map((part) => encodeURIComponent(String(part)))
  .join('__')

const appointmentStart = (appointment) => {
  const match = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(appointment.time)
  if (!match) throw new Error('Cannot save an appointment with an invalid time.')
  const hours = (Number(match[1]) % 12) + (match[3] === 'PM' ? 12 : 0)
  const startsAt = new Date(`${appointment.date}T${String(hours).padStart(2, '0')}:${match[2]}:00`)
  if (Number.isNaN(startsAt.getTime())) throw new Error('Cannot save an appointment with an invalid date.')
  return Timestamp.fromDate(startsAt)
}

function mappedEntry(collectionName, item) {
  if (collectionName === 'services') return { id: encodeURIComponent(item.toLowerCase()), data: { name: item } }
  if (collectionName === 'timeSlots') return { id: encodeURIComponent(item), data: { label: item } }
  if (collectionName === 'daysOff') return { id: item, data: { date: item } }
  const { id, ...data } = item
  return { id, data }
}

const storageNames = {
  users: 'users',
  doctors: 'dentists',
  appointments: 'appointments',
  services: 'services',
  timeSlots: 'timeSlots',
  daysOff: 'clinicDaysOff',
  announcements: 'announcements',
  notifications: 'notifications',
}

export async function seedClinicCatalog() {
  const seedSets = [
    ['dentists', dentists.map(({ id, ...data }) => ({ id, data }))],
    ['services', services.map((name) => mappedEntry('services', name))],
    ['timeSlots', timeSlots.map((label) => mappedEntry('timeSlots', label))],
    ['announcements', [{
      id: 'welcome',
      data: {
        title: 'A little reminder for your smile',
        message: 'New here? Your first comprehensive check-up includes a personalized care plan.',
        date: new Date().toISOString(),
        isActive: true,
      },
    }]],
  ]

  for (const [collectionName, entries] of seedSets) {
    const snapshot = await getDocs(collection(db, collectionName))
    if (snapshot.empty) {
      const batch = writeBatch(db)
      entries.forEach(({ id, data }) => batch.set(doc(db, collectionName, id), data))
      await batch.commit()
    }
  }
}

export function subscribeClinicData(user, onData, onError) {
  const values = emptyClinicData()
  const stops = []
  let live = true
  const emit = () => {
    if (!live) return
    onData({
      ...values,
      services: values.services.map((item) => item.name),
      timeSlots: values.timeSlots.map((item) => item.label),
      daysOff: values.daysOff.map((item) => item.date),
    })
  }
  const listen = (target, ref, transform = (snapshot) => snapshot.docs.map((entry) => ({ id: entry.id, ...entry.data() }))) => {
    stops.push(onSnapshot(ref, (snapshot) => {
      values[target] = transform(snapshot)
      emit()
    }, onError))
  }

  if (user.role === 'admin') {
    listen('users', collection(db, 'users'))
    listen('appointments', collection(db, 'appointments'))
    listen('notifications', query(collection(db, 'notifications'), where('userId', '==', 'clinic')))
  } else {
    listen('users', doc(db, 'users', user.id), (snapshot) => snapshot.exists() ? [{ id: snapshot.id, ...snapshot.data() }] : [])
    listen('appointments', query(collection(db, 'appointments'), where('userId', '==', user.id)))
    listen('notifications', query(collection(db, 'notifications'), where('userId', '==', user.id)))
  }

  listen('doctors', collection(db, 'dentists'))
  listen('services', collection(db, 'services'))
  listen('timeSlots', collection(db, 'timeSlots'))
  listen('daysOff', collection(db, 'clinicDaysOff'))
  listen('announcements', query(collection(db, 'announcements'), where('isActive', '==', true)))

  return () => {
    live = false
    stops.forEach((stop) => stop())
  }
}

async function saveAppointment(previous, appointment) {
  const appointmentRef = doc(db, 'appointments', appointment.id)
  const oldActive = previous && activeAppointmentStatuses.includes(previous.status)
  const newActive = activeAppointmentStatuses.includes(appointment.status)
  const oldKey = previous ? previous.slotKey || slotKeyFor(previous) : null
  const newKey = slotKeyFor(appointment)
  const oldLockRef = oldActive ? doc(db, 'bookingLocks', oldKey) : null
  const newLockRef = newActive ? doc(db, 'bookingLocks', newKey) : null

  await runTransaction(db, async (transaction) => {
    const lockSnapshots = new Map()
    for (const lockRef of [oldLockRef, newLockRef]) {
      if (lockRef && !lockSnapshots.has(lockRef.path)) {
        lockSnapshots.set(lockRef.path, await transaction.get(lockRef))
      }
    }
    const movingToNewSlot = newActive && (!oldActive || oldKey !== newKey)
    if (movingToNewSlot && lockSnapshots.get(newLockRef.path)?.exists()) {
      throw new Error('That dentist and time slot was just booked. Please choose another time.')
    }

    const fields = { ...appointment }
    delete fields.id
    const savedAppointment = {
      ...fields,
      slotKey: newKey,
      startsAt: appointmentStart(appointment),
      updatedAt: serverTimestamp(),
    }
    if (oldActive && (!newActive || oldKey !== newKey)) transaction.delete(oldLockRef)
    if (movingToNewSlot) {
      transaction.set(newLockRef, { appointmentId: appointment.id, userId: appointment.userId })
    }
    transaction.set(appointmentRef, savedAppointment, { merge: true })
  })
}

async function removeAppointment(appointmentId, previous) {
  const appointmentRef = doc(db, 'appointments', appointmentId)
  const lockKey = previous.slotKey || slotKeyFor(previous)
  const lockRef = activeAppointmentStatuses.includes(previous.status) ? doc(db, 'bookingLocks', lockKey) : null
  await runTransaction(db, async (transaction) => {
    if (lockRef) {
      const lockSnapshot = await transaction.get(lockRef)
      if (lockSnapshot.exists()) transaction.delete(lockRef)
    }
    transaction.delete(appointmentRef)
  })
}

export async function persistClinicChanges(previous, next) {
  const appointmentBefore = new Map(previous.appointments.map((item) => [item.id, item]))
  const appointmentAfter = new Map(next.appointments.map((item) => [item.id, item]))
  const appointmentWrites = []
  const otherWrites = []

  for (const key of Object.keys(storageNames)) {
    const before = previous[key].map((item) => mappedEntry(key, item))
    const after = next[key].map((item) => mappedEntry(key, item))
    const oldEntries = new Map(before.map((item) => [item.id, item]))
    const nextEntries = new Map(after.map((item) => [item.id, item]))
    const collectionName = storageNames[key]

    for (const entry of after) {
      if (JSON.stringify(oldEntries.get(entry.id)?.data) === JSON.stringify(entry.data)) continue
      if (key === 'appointments') {
        appointmentWrites.push(saveAppointment(appointmentBefore.get(entry.id), appointmentAfter.get(entry.id)))
      } else {
        otherWrites.push(setDoc(doc(db, collectionName, entry.id), { ...entry.data, updatedAt: serverTimestamp() }, { merge: true }))
      }
    }
    for (const entry of before) {
      if (!nextEntries.has(entry.id)) {
        if (key === 'appointments') {
          appointmentWrites.push(removeAppointment(entry.id, { ...entry.data, id: entry.id }))
        } else {
          otherWrites.push(deleteDoc(doc(db, collectionName, entry.id)))
        }
      }
    }
  }
  await Promise.all(appointmentWrites)
  await Promise.all(otherWrites)
}
