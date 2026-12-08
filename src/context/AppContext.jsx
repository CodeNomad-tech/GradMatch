import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch, setCsrfToken } from "../api/client";

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [siteName, setSiteName] = useState("GradMatch Zambia");
  const [loading, setLoading] = useState(true);
  const [choices, setChoices] = useState(null);
  const [flashes, setFlashes] = useState([]);

  const addFlash = useCallback((type, text) => {
    const id = Date.now() + Math.random();
    setFlashes((prev) => [...prev, { id, type, text }]);
  }, []);

  const removeFlash = useCallback((id) => {
    setFlashes((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearFlashes = useCallback(() => {
    setFlashes([]);
  }, []);

  const refreshSession = useCallback(async () => {
    const data = await apiFetch("/auth/session/");
    if (data.csrfToken) setCsrfToken(data.csrfToken);
    if (data.siteName) setSiteName(data.siteName);
    setUser(data.user || null);
    return data.user || null;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [sessionData, choicesData] = await Promise.all([
          apiFetch("/auth/session/"),
          apiFetch("/meta/choices/"),
        ]);
        if (!active) return;
        if (sessionData.csrfToken) setCsrfToken(sessionData.csrfToken);
        if (sessionData.siteName) setSiteName(sessionData.siteName);
        setUser(sessionData.user || null);
        setChoices(choicesData);
      } catch {
        // Ignore initial load error
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    await apiFetch("/auth/logout/", { method: "POST" });
    setUser(null);
    addFlash("info", "You have been signed out.");
  }, [addFlash]);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        siteName,
        loading,
        choices,
        flashes,
        addFlash,
        removeFlash,
        clearFlashes,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
