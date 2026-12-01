import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

// Scoped to reporting pages: no global polling or changes to marking-page loaders.
export function useReportingRefresh(userId: string | undefined, page: 'analytics' | 'dashboard', enabled = true) {
  const client = useQueryClient();
  useEffect(() => {
    if (!userId || !enabled) return;
    const key = ['reporting', userId, page];
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let pending = false;
    let disposed = false;
    const refresh = async () => {
      if (disposed) return;
      if (document.visibilityState === 'hidden') {
        await client.invalidateQueries({ queryKey: key, refetchType: 'none' });
        return;
      }
      if (running) { pending = true; return; }
      running = true;
      await client.invalidateQueries({ queryKey: key, refetchType: 'active' }, { cancelRefetch: false });
      running = false;
      if (pending && !disposed) { pending = false; void refresh(); }
    };
    const bump = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => void refresh(), 800);
    };
    const channel = supabase.channel(`reporting-${page}-${userId}`);
    ['students', 'classes', 'schools', 'attendance', 'payments', ...(page === 'dashboard' ? ['holidays'] : [])].forEach(table => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, bump);
    });
    channel.subscribe();
    const { data: auth } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') client.removeQueries({ queryKey: ['reporting', userId] });
    });
    return () => {
      disposed = true;
      clearTimeout(debounce);
      auth.subscription.unsubscribe();
      void supabase.removeChannel(channel);
    };
  }, [client, userId, page, enabled]);
}