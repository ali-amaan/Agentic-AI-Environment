import { useEffect } from "react";
import { createSession } from "../utils/api";
import { useAppStore } from "../stores/appStore";

export const useSession = () => {
  const sessionId = useAppStore((s) => s.sessionId);
  const setSessionId = useAppStore((s) => s.setSessionId);

  useEffect(() => {
    if (!sessionId) {
      void createSession().then((id) => setSessionId(id));
    }
  }, [sessionId, setSessionId]);

  return sessionId;
};


