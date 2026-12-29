import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { api } from "@/services/api";
import type { Category } from "@/types";

export function useCategories() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      const data = await api.getCategories();
      setCategories(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not load categories";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { categories, loading, error, reload };
}
