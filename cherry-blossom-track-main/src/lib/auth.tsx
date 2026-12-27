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
  deleteAccount: () => Promise<void>;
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
  deleteAccount: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (currUser: User | null | undefined) => {
    if (!currUser?.id) {
      setProfile(null);
      return;
    }

    try {
      // 1. Attempt to fetch profile from Supabase
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", currUser.id)
        .maybeSingle();

      if (data && !error) {
        setProfile(data);
        return;
      }

      // 2. If profile does not exist in DB yet, create it from auth metadata
      const rawMeta = currUser.user_metadata || {};
      const fallbackName =
        (rawMeta["full_name"] as string) ||
        (rawMeta["name"] as string) ||
        currUser.email?.split("@")[0] ||
        "Team Member";
      const fallbackRole = (rawMeta["role"] as any) || "FRONTEND";
      const fallbackType = (rawMeta["working_type"] as any) || "Office";

      const newProfilePayload = {
        user_id: currUser.id,
        email: currUser.email || "",
        full_name: fallbackName,
        role: fallbackRole,
        working_type: fallbackType,
        status: "Offline",
      };

      const { data: createdProfile, error: insertError } = await supabase
        .from("profiles")
        .upsert(newProfilePayload, { onConflict: "user_id" })
        .select()
        .maybeSingle();

      if (createdProfile && !insertError) {
        setProfile(createdProfile);
      } else {
        // Safe local fallback object if network or DB table is initializing
        setProfile({
          id: `profile-${currUser.id}`,
          user_id: currUser.id,
          email: currUser.email || "",
          full_name: fallbackName,
          role: fallbackRole,
          working_type: fallbackType,
          status: "Offline",
          avatar_url: null,
          department_id: null,
          joining_date: new Date().toISOString().split("T")[0] || "",
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        } as Profile);
      }
    } catch (err) {
      console.warn("[Auth] Profile fetch exception:", err);
    }
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<Profile>) => {
      const uid = session?.user?.id || profile?.user_id;
      if (!uid) return;

      const { error } = await supabase
        .from("profiles")
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", uid);

      if (error) throw error;

      setProfile((prev) => (prev ? { ...prev, ...updates } : null));
    },
    [session, profile],
  );

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("SignOut notice:", err);
    }
    setSession(null);
    setProfile(null);
    // Clear storage
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith("teamtrack_") || key.startsWith("sb-"))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {}
  }, []);

  const deleteAccount = useCallback(async () => {
    const currUser = session?.user;
    if (!currUser?.id) throw new Error("No active session to delete.");

    const token = session?.access_token || "";

    // Call server deletion endpoint
    const response = await fetch("/api/delete-account", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId: currUser.id }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.message || "Failed to delete account from server.");
    }

    await signOut();
  }, [session, signOut]);

  useEffect(() => {
    let active = true;

    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      void loadProfile(nextSession?.user);
    });

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session?.user);
      setLoading(false);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const isAdmin = useMemo(() => {
    return profile?.role === "ADMIN";
  }, [profile?.role]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      isAdmin,
      loading,
      refreshProfile: () => loadProfile(session?.user),
      updateProfile,
      signOut,
      deleteAccount,
    }),
    [session, profile, isAdmin, loading, loadProfile, updateProfile, signOut, deleteAccount],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
