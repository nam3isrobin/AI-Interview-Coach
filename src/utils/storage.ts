const memoryStore: Record<string, string> = {};

export const safeStorage = {
  getItem: (key: string): string | null => {
    if (typeof window === "undefined") return null;
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    } catch {
      // Ignore localStorage access errors
    }

    try {
      const val = window.sessionStorage.getItem(key);
      if (val !== null) return val;
    } catch {
      // Ignore sessionStorage access errors
    }

    return memoryStore[key] || null;
  },

  setItem: (key: string, value: string): void => {
    memoryStore[key] = value;
    if (typeof window === "undefined") return;

    try {
      window.localStorage.setItem(key, value);
    } catch {
      try {
        window.sessionStorage.setItem(key, value);
      } catch {
        // Fallback preserved in memoryStore
      }
    }
  },

  removeItem: (key: string): void => {
    delete memoryStore[key];
    if (typeof window === "undefined") return;

    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore localStorage removal errors
    }
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore sessionStorage removal errors
    }
  }
};
