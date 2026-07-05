import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyDJGqAqqYgaCDJEKC_sJ_YBIPdIxqxbcs8",
  authDomain: "tahimik-annotator.firebaseapp.com",
  projectId: "tahimik-annotator",
  storageBucket: "tahimik-annotator.firebasestorage.app",
  messagingSenderId: "922354868486",
  appId: "1:922354868486:web:901216874277faa9b67e87",
  measurementId: "G-NN729VYRT0"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
