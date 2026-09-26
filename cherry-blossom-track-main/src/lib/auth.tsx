import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type Profile = Tables<"profiles">;

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  isAdmin: boolean;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  session: null,
  user: null,
  profile: null,
  isAdmin: false,
  loading: true,
  refreshProfile: async () => {},
  updateProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(() => {
    try {
      const saved = localStorage.getItem("teamtrack_user_profile");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const getSavedProfileByEmailOrId = (identifier: string | undefined): Profile | null => {
    if (!identifier) return null;
    try {
      const mapStr = localStorage.getItem("teamtrack_saved_profiles_map");
      if (mapStr) {
        const map = JSON.parse(mapStr);
        if (map[identifier]) return map[identifier];
      }
      const direct = localStorage.getItem(`teamtrack_profile_${identifier}`);
      if (direct) return JSON.parse(direct);
    } catch {}
    return null;
  };

  const saveProfilePermanently = (prof: Profile) => {
    try {
      localStorage.setItem("teamtrack_user_profile", JSON.stringify(prof));
      if (prof.email) localStorage.setItem(`teamtrack_profile_${prof.email}`, JSON.stringify(prof));
      if (prof.user_id) localStorage.setItem(`teamtrack_profile_${prof.user_id}`, JSON.stringify(prof));

      const mapStr = localStorage.getItem("teamtrack_saved_profiles_map");
      const map = mapStr ? JSON.parse(mapStr) : {};
      if (prof.email) map[prof.email] = prof;
      if (prof.user_id) map[prof.user_id] = prof;
      localStorage.setItem("teamtrack_saved_profiles_map", JSON.stringify(map));
    } catch {}
  };

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      try {
        const saved = localStorage.getItem("teamtrack_user_profile");
        if (saved) setProfile(JSON.parse(saved));
      } catch {
        setProfile(null);
      }
      return;
    }
    try {
      const { data } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
      if (data) {
        const savedLocal = getSavedProfileByEmailOrId(userId) || getSavedProfileByEmailOrId(data.email);
        const merged = savedLocal ? { ...data, ...savedLocal } : data;
        setProfile(merged);
        saveProfilePermanently(merged);
      } else {
        const savedLocal = getSavedProfileByEmailOrId(userId);
        if (savedLocal) setProfile(savedLocal);
      }
    } catch {
      const savedLocal = getSavedProfileByEmailOrId(userId);
      if (savedLocal) setProfile(savedLocal);
    }
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<Profile>) => {
      let updated: Profile | null = null;
      setProfile((prev) => {
        updated = {
          ...(prev || {
            id: "profile-local",
            user_id: session?.user?.id || "demo-user",
            email: session?.user?.email || "user@teamtrack.app",
            role: "FRONTEND" as const,
            status: "Online" as const,
            working_type: "Office" as const,
            full_name: "Team Member",
            avatar_url: null,
            created_at: new Date().toISOString(),
            department_id: null,
            joining_date: new Date().toISOString().split("T")[0],
            updated_at: new Date().toISOString(),
          }),
          ...updates,
          updated_at: new Date().toISOString(),
        } as Profile;

        saveProfilePermanently(updated);
        return updated;
      });

      const uid = session?.user?.id || profile?.user_id;
      if (uid) {
        try {
          await supabase.from("profiles").update(updates).eq("user_id", uid);
        } catch (err) {
          console.warn("Supabase update error:", err);
        }
      }
    },
    [session, profile],
  );

  useEffect(() => {
    let active = true;

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      void loadProfile(nextSession?.user?.id);
    });

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user?.id);
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      isAdmin: profile?.role === "ADMIN",
      loading,
      refreshProfile: () => loadProfile(session?.user?.id),
      updateProfile,
      signOut: async () => {
        await supabase.auth.signOut();
        setSession(null);
        setProfile(null);
        // Clear all app-related localStorage keys so data doesn't bleed between users
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && (key.startsWith("teamtrack_") || key.startsWith("sb-"))) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      },
    }),
    [session, profile, loading, loadProfile, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
