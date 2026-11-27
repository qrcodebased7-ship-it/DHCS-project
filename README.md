# BrightSmile Dental Clinic Management

Responsive React + Vite dental clinic management app connected to Firebase Authentication and Cloud Firestore for patient and clinic-admin workflows.

## Run locally

The Firebase web configuration for project `dhcs-project-b31b8` is in the ignored `.env.local` file. `.env.example` lists the required Vite variables for another machine.

In Firebase Console:

1. Enable **Authentication → Email/Password**.
2. Create a **Cloud Firestore** database.
3. Publish the rules from `firestore.rules` (or run `firebase deploy --only firestore:rules` with Firebase CLI configured for this project).
4. Register the first user in the app. New accounts are patients.
5. To grant clinic access, set that user's `users/{uid}` Firestore document field `role` to `admin` using the Firebase Console. Patients cannot change their own role.

Then run:

```powershell
npm install
npm run dev
```

Admins seed the initial dentist, service, time-slot, and welcome-announcement catalog on first sign-in if those collections are empty.

## Included workflows

- Firebase email/password registration, sign-in, persistent session, and logout.
- Firestore-synced patient profiles, appointments, dentist/service catalogs, announcements, and in-app notifications.
- Patient booking, appointment history, treatment history, dentist profiles, profile editing, and clinic notices.
- Patient cancellation confirmation and reason capture, with ownership/status validation, the 24-hour cutoff, released booking locks, retained cancellation details, and one-click rebooking.
- Admin appointment search and filters, approval/decline, rescheduling, cancellation, completion with diagnosis and dentist notes, patient records, dentist availability, services, time slots, days off, announcements, a rolling calendar, and a cancellation log.
- Transactional dentist/date/time booking locks prevent two clients from claiming the same slot concurrently.
- Responsive sidebar navigation, mobile menu, form validation, and status indicators.

## Firestore data and security

The web app stores clinic data in these collections: `users`, `appointments`, `bookingLocks`, `dentists`, `services`, `timeSlots`, `clinicDaysOff`, `announcements`, and `notifications`. Patient queries are scoped to their Firebase UID; the rules protect patient data and require admin role documents for clinic-wide access. Do not grant the `admin` role except to trusted clinic staff.

Firestore security rules are in [`firestore.rules`](./firestore.rules); Firebase CLI config is in [`firebase.json`](./firebase.json). The SQL alternative schema in [`database/schema.sql`](./database/schema.sql) documents equivalent relational tables.

In-app notifications sync through Firestore. Email reminders and email confirmations still require a trusted server/Cloud Function and an email provider; they are not sent by this client app.

## Project structure

```text
src/
  App.jsx                    App shell, Firebase session, and admin workflows
  App.css                    Shared component styles
  index.css                  Global reset, colors, and typography
  components/
    ClinicUI.jsx             Shared clinic icons, headings, status, and tables
  pages/
    UserDashboard.jsx        Patient overview, booking, history, profile, and notices
  services/
    authService.jsx          Firebase Authentication and patient profiles
    clinicDataService.js     Firestore queries, writes, slot transactions, and catalog seed
    firebase.jsx             Firebase app, Auth, and Firestore initialization
  styles/
    Clinic.css               Dashboard, auth, and responsive layouts
    Fonts.css                Poppins heading overrides and schedule controls
  utils/
    appointments.js          Appointment cancellation policy
    clinic.js                Shared clinic data and date helpers
  main.jsx                   React entry point
firestore.rules              Firestore role/ownership rules
firebase.json                Firebase CLI rules config
database/
  schema.sql                 Optional MySQL schema
tests/
  appointments.test.js       Cancellation ownership, status, and cutoff tests
index.html
```

## Validation

```powershell
npm run build
npm run lint
npm test
```
