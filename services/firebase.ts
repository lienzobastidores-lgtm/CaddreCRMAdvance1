
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot, Firestore } from 'firebase/firestore';

const CONFIG_KEY = 'lienzo_firebase_config';

let db: Firestore | null = null;

// Try to initialize if config exists
try {
    const storedConfig = localStorage.getItem(CONFIG_KEY);
    if (storedConfig) {
        const firebaseConfig = JSON.parse(storedConfig);
        const app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        console.log("🔥 Firebase conectado exitosamente.");
    }
} catch (error) {
    console.error("Error inicializando Firebase:", error);
}

export const firebaseService = {
    getDb: () => db,
    
    isConnected: () => !!db,

    saveConfig: (configStr: string) => {
        try {
            // Validate it's JSON
            const config = JSON.parse(configStr);
            if (!config.apiKey || !config.projectId) {
                throw new Error("Configuración inválida. Faltan campos requeridos.");
            }
            localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
            window.location.reload(); // Reload to initialize
            return true;
        } catch (e) {
            alert("Error: El texto ingresado no es un JSON válido o está incompleto.");
            return false;
        }
    },

    clearConfig: () => {
        localStorage.removeItem(CONFIG_KEY);
        window.location.reload();
    },

    // Generic Sync Helpers
    syncDoc: async (collectionName: string, docId: string, data: any) => {
        if (!db) return; // Offline mode
        try {
            // REINFORCEMENT: Use { merge: true } to prevent accidental data loss of existing fields
            // if the local object is slightly out of sync.
            await setDoc(doc(db, collectionName, String(docId)), data, { merge: true });
        } catch (e) {
            console.error(`Error syncing ${collectionName}/${docId}:`, e);
        }
    },

    deleteDoc: async (collectionName: string, docId: string) => {
        if (!db) return;
        try {
            await deleteDoc(doc(db, collectionName, String(docId)));
        } catch (e) {
            console.error(`Error deleting ${collectionName}/${docId}:`, e);
        }
    }
};
