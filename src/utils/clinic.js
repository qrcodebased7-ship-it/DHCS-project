export const services = ['Dental check-up', 'Teeth cleaning', 'Filling', 'Tooth extraction', 'Braces consultation']
export const timeSlots = ['09:00 AM', '10:00 AM', '11:00 AM', '01:00 PM', '02:00 PM', '03:00 PM']
export const dentists = [
  { id: 'd1', name: 'Dr. Olivia Chen', specialty: 'General Dentist', days: 'Mon, Tue, Thu', color: 'mint', initials: 'OC' },
  { id: 'd2', name: 'Dr. Ethan Brooks', specialty: 'Orthodontist', days: 'Tue, Wed, Fri', color: 'blue', initials: 'EB' },
  { id: 'd3', name: 'Dr. Maya Patel', specialty: 'Cosmetic Dentist', days: 'Mon, Wed, Sat', color: 'peach', initials: 'MP' },
]

export const dateOffset = (offset) => {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const formatDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export const getDoctor = (doctors, id) => doctors.find((doctor) => doctor.id === id)?.name || 'Clinic dentist'
