import { initializeApp, getApps, getApp } from "firebase/app";
import { getDatabase } from "firebase/database";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyCTjBC6nkcqhmB4TTo7WSEdqW8yWf1LEFA",
  authDomain: "tenta-hospital-digital-system.firebaseapp.com",
  databaseURL: "https://tenta-hospital-digital-system-default-rtdb.firebaseio.com",
  projectId: "tenta-hospital-digital-system",
  storageBucket: "tenta-hospital-digital-system.firebasestorage.app",
  messagingSenderId: "1055676050393",
  appId: "1:1055676050393:web:fc6307ca44274c5f8487c8",
  measurementId: "G-CFTF5VM8SQ"
};

const app = getApps().length
  ? getApp()
  : initializeApp(firebaseConfig);

export const database = getDatabase(app);
export const auth = getAuth(app);
