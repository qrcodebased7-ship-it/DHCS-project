import test from 'node:test'
import assert from 'node:assert/strict'
import { getCancellationIssue } from '../src/utils/appointments.js'

const patient = { id: 'patient-1', role: 'patient' }
const appointment = (overrides = {}) => ({
  userId: patient.id,
  status: 'Approved',
  date: '2030-01-02',
  time: '10:00 AM',
  ...overrides,
})
const timestamp = (date, time) => new Date(`${date}T${time}:00`).getTime()

test('allows an owner to cancel an approved visit at least 24 hours ahead', () => {
  const visit = appointment()
  const now = timestamp('2030-01-01', '10:00')
  assert.equal(getCancellationIssue(visit, patient, now), null)
})

test('blocks cancellation within 24 hours and allows the exact cutoff', () => {
  const visit = appointment()
  const start = timestamp('2030-01-02', '10:00')
  assert.equal(getCancellationIssue(visit, patient, start - 24 * 60 * 60 * 1000 + 1), 'within-24-hours')
  assert.equal(getCancellationIssue(visit, patient, start - 24 * 60 * 60 * 1000), null)
})

test('blocks patients from cancelling another patient or a completed visit', () => {
  assert.equal(getCancellationIssue(appointment({ userId: 'patient-2' }), patient), 'not-owner')
  assert.equal(getCancellationIssue(appointment({ status: 'Completed' }), patient), 'status')
})

test('allows admins to cancel rescheduled visits without the patient cutoff', () => {
  const admin = { id: 'admin-1', role: 'admin' }
  const visit = appointment({ status: 'Rescheduled' })
  const now = timestamp('2030-01-02', '09:59')
  assert.equal(getCancellationIssue(visit, admin, now), null)
})

test('rejects malformed appointment dates and times', () => {
  assert.equal(getCancellationIssue(appointment({ date: 'bad-date' }), patient), 'invalid-date')
  assert.equal(getCancellationIssue(appointment({ time: 'bad-time' }), patient), 'invalid-time')
})
