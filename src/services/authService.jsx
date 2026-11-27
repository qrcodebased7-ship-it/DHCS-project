import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from './firebase.jsx'

export async function registerAccount({ name, email, password }) {
  const credentials = await createUserWithEmailAndPassword(auth, email, password)
  await updateProfile(credentials.user, { displayName: name })
  const profile = {
    name,
    email: credentials.user.email,
    role: 'patient',
    phone: '',
    age: '',
    dentalHistory: '',
    createdAt: serverTimestamp(),
  }
  await setDoc(doc(db, 'users', credentials.user.uid), profile)
  return { ...profile, id: credentials.user.uid }
}

export async function signIn(email, password) {
  const credentials = await signInWithEmailAndPassword(auth, email, password)
  return loadUserProfile(credentials.user)
}

export async function loadUserProfile(firebaseUser) {
  const profileRef = doc(db, 'users', firebaseUser.uid)
  const profileSnapshot = await getDoc(profileRef)
  if (!profileSnapshot.exists()) {
    const profile = {
      name: firebaseUser.displayName || firebaseUser.email || 'Patient',
      email: firebaseUser.email,
      role: 'patient',
      phone: '',
      age: '',
      dentalHistory: '',
      createdAt: serverTimestamp(),
    }
    await setDoc(profileRef, profile)
    return { ...profile, id: firebaseUser.uid, email: firebaseUser.email }
  }
  const profile = profileSnapshot.data()
  const fallbackName = firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Patient'
  return {
    ...profile,
    id: firebaseUser.uid,
    name: typeof profile.name === 'string' && profile.name.trim() ? profile.name.trim() : fallbackName,
    email: firebaseUser.email || profile.email || '',
    role: profile.role === 'admin' ? 'admin' : 'patient',
    phone: typeof profile.phone === 'string' ? profile.phone : '',
    age: profile.age ?? '',
    dentalHistory: typeof profile.dentalHistory === 'string' ? profile.dentalHistory : '',
  }
}

export function watchAuthState(onUser, onError) {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      onUser(null)
      return
    }
    try {
      onUser(await loadUserProfile(firebaseUser))
    } catch (error) {
      onError(error)
    }
  }, onError)
}

export function signOutAccount() {
  return signOut(auth)
}