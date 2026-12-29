import { useEffect, useState } from "react";

import { api } from "@/services/api";
import type { AIStatus } from "@/types";

export function useAiStatus() {
  const [status, setStatus] = useState<AIStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .getAiStatus()
      .then((data) => {
        if (active) setStatus(data);
      })
      .catch(() => {
        if (active) setStatus({ configured: false, model: "", provider: "gemini" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { status, loading, configured: !!status?.configured };
}
