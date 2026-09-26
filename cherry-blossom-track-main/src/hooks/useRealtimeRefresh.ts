import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { supabase } from "@/integrations/supabase/client";

/**
 * Subscribes to database changes and invalidates the given query keys so
 * dashboards update live without a page refresh.
 */
export function useRealtimeRefresh(
  channelName: string,
  tables: string[],
  queryKeys: string[][],
): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase.channel(channelName);

    for (const table of tables) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        for (const key of queryKeys) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
      });
    }

    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, queryClient, JSON.stringify(tables), JSON.stringify(queryKeys)]);
}
