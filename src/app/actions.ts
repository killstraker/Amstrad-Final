"use server";

import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { SoundPreset } from '@/lib/types';

// IMPORTANT: Set these environment variables in your .env.local file
const firebaseConfig = {
  projectId: process.env.FIREBASE_PROJECT_ID,
  clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
  privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
};

function getDb(): Firestore | null {
    if (!firebaseConfig.projectId || !firebaseConfig.clientEmail || !firebaseConfig.privateKey) {
        // This log is helpful for debugging on the server
        console.log("Firebase admin config not fully set up in environment variables.");
        return null;
    }
    
    if (getApps().length === 0) {
      try {
        initializeApp({
          credential: cert(firebaseConfig)
        });
      } catch (initError) {
        console.error("Firebase admin initialization error:", initError);
        return null;
      }
    }
    return getFirestore();
}


export async function savePreset(preset: Omit<SoundPreset, 'id'>): Promise<SoundPreset | { error: string }> {
  const db = getDb();
  if (!db) return { error: 'Firebase not configured. Check server logs for details.' };
  try {
    const docRef = await db.collection('soundPresets').add({
      ...preset,
      createdAt: new Date().toISOString(),
    });
    return { id: docRef.id, ...preset };
  } catch (e) {
    console.error("Error adding document: ", e);
    const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
    return { error: `Failed to save preset. ${errorMessage}` };
  }
}

export async function getPresets(): Promise<SoundPreset[] | { error: string }> {
  const db = getDb();
  if (!db) return []; // Component expects an array on success or if not configured.
  try {
    const snapshot = await db.collection('soundPresets').orderBy('createdAt', 'desc').limit(50).get();
    if (snapshot.empty) {
      return [];
    }
    return snapshot.docs.map(doc => ({
      id: doc.id,
      ...(doc.data() as Omit<SoundPreset, 'id'>),
    }));
  } catch (e) {
    console.error("Error getting documents: ", e);
    const errorMessage = e instanceof Error ? e.message : "An unknown error occurred.";
    return { error: `Failed to fetch presets. ${errorMessage}` };
  }
}
