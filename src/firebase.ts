import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "AIzaSyCJOrRr3sj2GtAiwzOJy97VvNC8kgT7GV4",
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "siuroma-kids-saas.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "siuroma-kids-saas",
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ??
    "siuroma-kids-saas.firebasestorage.app",
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "196624115660",
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ??
    "1:196624115660:web:9dc39b332bb9b5e1d8df69",
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "G-99H9GF7EKN",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export const ADMIN_EMAIL = "Siuroma@kids.com";
