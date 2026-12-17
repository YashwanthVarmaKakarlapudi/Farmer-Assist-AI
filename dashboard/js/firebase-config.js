// Shared Firebase Realtime Database v13.4.0 configuration & Local Demo Fallback.
// Replace the YOUR_* placeholders below with your Firebase Web App credentials
// to enable multi-device real-time sync between dashboard/ and voice-agent/.
import { createSeedData } from "./seed-data.js?v=6";

export const firebaseConfig = {
  apiKey: "AIzaSyA-j4UuX5Asc7lsCAbzZ-hJQFDp5s8b4hg",
  authDomain: "agri-ivr.firebaseapp.com",
  databaseURL: "https://agri-ivr-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "agri-ivr",
  storageBucket: "agri-ivr.firebasestorage.app",
  messagingSenderId: "894883150886",
  appId: "1:894883150886:web:fcd704a3cd1106f1b97ae7"
};

export const isDemoMode = Object.values(firebaseConfig).some(
  (value) => typeof value === "string" && value.includes("YOUR_")
);

const DEMO_STORAGE_KEY = "farmer_assist_ai_demo_rtdb_v2";
const DEMO_CHANNEL_NAME = "farmer_assist_ai_demo_sync_v1";

function clone(obj) {
  return obj === undefined ? undefined : JSON.parse(JSON.stringify(obj));
}

function splitPath(path) {
  return String(path || "/")
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);
}

function getAtPath(root, path) {
  const parts = splitPath(path);
  let cur = root;
  for (const key of parts) {
    if (cur == null || typeof cur !== "object") return null;
    cur = cur[key];
  }
  return cur === undefined ? null : clone(cur);
}

function setAtPath(root, path, value) {
  const parts = splitPath(path);
  if (parts.length === 0) {
    return value === null ? {} : clone(value);
  }
  const next = root && typeof root === "object" ? clone(root) : {};
  let cur = next;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = parts[i];
    if (!cur[key] || typeof cur[key] !== "object") {
      cur[key] = {};
    }
    cur = cur[key];
  }
  const leaf = parts[parts.length - 1];
  if (value === null || value === undefined) {
    delete cur[leaf];
  } else {
    cur[leaf] = clone(value);
  }
  return next;
}

function createDemoBackend() {
  const listeners = new Set();
  const channel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(DEMO_CHANNEL_NAME)
      : null;

  function readStore() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function ensureInitialized() {
    let data = readStore();
    if (!data || !data.selectedDistrict) {
      data = clone(createSeedData());
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
    }
    return data;
  }

  function notifyAll() {
    const root = readStore();
    for (const item of listeners) {
      item.callback(getAtPath(root, item.path));
    }
  }

  function writeStore(nextRoot) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(nextRoot));
    notifyAll();
    if (channel) {
      channel.postMessage({ type: "sync", ts: Date.now() });
    }
  }

  if (channel) {
    channel.onmessage = () => notifyAll();
  }

  window.addEventListener("storage", (event) => {
    if (event.key === DEMO_STORAGE_KEY) {
      notifyAll();
    }
  });

  return {
    mode: "demo",
    async readOnce(path) {
      const root = readStore();
      return root ? getAtPath(root, path) : null;
    },
    subscribe(path, callback) {
      ensureInitialized();
      const entry = { path, callback };
      listeners.add(entry);
      callback(getAtPath(readStore(), path));
      return () => listeners.delete(entry);
    },
    async writePath(path, value) {
      const root = readStore() || {};
      const next = setAtPath(root, path, value);
      writeStore(next);
    },
    async updatePath(path, partial) {
      let root = ensureInitialized();
      for (const [subKey, subVal] of Object.entries(partial)) {
        const joined =
          splitPath(path).length > 0
            ? `${splitPath(path).join("/")}/${subKey}`
            : subKey;
        root = setAtPath(root, joined, subVal);
      }
      writeStore(root);
    },
    async pushRecord(path, value) {
      const root = ensureInitialized();
      const key = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const fullPath = `${splitPath(path).join("/")}/${key}`;
      writeStore(setAtPath(root, fullPath, value));
      return key;
    },
    async runTransaction(path, updater) {
      const root = ensureInitialized();
      const current = getAtPath(root, path);
      const nextVal = updater(current);
      if (nextVal !== undefined) {
        writeStore(setAtPath(root, path, nextVal));
      }
      return { committed: true, snapshotVal: nextVal };
    }
  };
}

let backendPromise = null;

export async function getDbClient() {
  if (backendPromise) return backendPromise;

  backendPromise = (async () => {
    if (isDemoMode) {
      return createDemoBackend();
    }

    const [{ initializeApp }, fbDb] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js")
    ]);

    const app = initializeApp(firebaseConfig);
    const db = fbDb.getDatabase(app);

    const makeRef = (path) => {
      const clean = splitPath(path).join("/");
      return clean ? fbDb.ref(db, clean) : fbDb.ref(db);
    };

    return {
      mode: "firebase",
      async readOnce(path) {
        const snap = await fbDb.get(makeRef(path));
        return snap.exists() ? snap.val() : null;
      },
      subscribe(path, callback) {
        return fbDb.onValue(makeRef(path), (snap) => {
          callback(snap.exists() ? snap.val() : null);
        });
      },
      async writePath(path, value) {
        await fbDb.set(makeRef(path), value);
      },
      async updatePath(path, partial) {
        await fbDb.update(makeRef(path), partial);
      },
      async pushRecord(path, value) {
        const newRef = fbDb.push(makeRef(path));
        await fbDb.set(newRef, value);
        return newRef.key;
      },
      async runTransaction(path, updater) {
        const result = await fbDb.runTransaction(makeRef(path), updater);
        return {
          committed: result.committed,
          snapshotVal: result.snapshot.val()
        };
      }
    };
  })();

  return backendPromise;
}
