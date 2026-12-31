"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";

export interface UserProfile {
  _id: string;
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: "user" | "admin";
}

export interface DraftItem {
  _id: string;
  templateId: string;
  templateSlug: string;
  templateTitle: string;
  thumbnailUrl: string;
  price: number;
  discountPrice?: number;
  customization: Record<string, string>;
  styleOverrides?: Record<string, { fontFamily?: string; color?: string; fontSizeScale?: number }>;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  _id: string;
  orderSlug: string;
  orderToken?: string;
  templateId: string;
  templateSlug: string;
  templateTitle: string;
  thumbnailUrl: string;
  s3VideoUrl: string;
  amount: number;
  subtotal: number;
  discount: number;
  couponCode?: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  customization: Record<string, string>;
  styleOverrides?: Record<
    string,
    { fontFamily?: string; color?: string; fontSizeScale?: number }
  >;
  itemType?: "template" | "bundle";
  status: "completed" | "rendering";
  createdAt: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: "success" | "error" | "info" | "warning";
}

interface AppStoreContextValue {
  user: UserProfile | null;
  loggedIn: boolean;
  loginWithEmail: (data: {
    email: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
  }) => UserProfile;
  updateProfile: (patch: Partial<UserProfile>) => void;
  logout: () => void;
  drafts: DraftItem[];
  saveDraft: (params: {
    templateId: string;
    templateSlug: string;
    templateTitle: string;
    thumbnailUrl: string;
    price: number;
    discountPrice?: number;
    customization: Record<string, string>;
    styleOverrides?: Record<string, { fontFamily?: string; color?: string; fontSizeScale?: number }>;
    replaceDraftId?: string;
    allowDuplicate?: boolean;
  }) => {
    status: "saved" | "conflict" | "limit_exceeded";
    conflictType?: "same-customization" | "different-customization";
    conflictDraftId?: string;
    draft?: DraftItem;
  };
  deleteDraft: (draftId: string) => void;
  orders: OrderItem[];
  createOrder: (
    order: Omit<OrderItem, "_id" | "orderSlug" | "createdAt" | "status"> & {
      _id?: string;
      orderSlug?: string;
    }
  ) => OrderItem;
  currentlyPlayingVideoId: string | null;
  setCurrentlyPlayingVideoId: (id: string | null) => void;
  showToast: (message: string, type?: ToastMessage["type"]) => void;
}

const AppStoreContext = createContext<AppStoreContextValue | undefined>(undefined);

const STORAGE_KEYS = {
  USER: "invitemaker_user_v1",
  DRAFTS: "invitemaker_drafts_v1",
  ORDERS: "invitemaker_orders_v1",
};

export function AppStoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [currentlyPlayingVideoId, setCurrentlyPlayingVideoId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    try {
      const rawUser = localStorage.getItem(STORAGE_KEYS.USER);
      if (rawUser) setUser(JSON.parse(rawUser));
      const rawDrafts = localStorage.getItem(STORAGE_KEYS.DRAFTS);
      if (rawDrafts) setDrafts(JSON.parse(rawDrafts));
      const rawOrders = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (rawOrders) setOrders(JSON.parse(rawOrders));
    } catch (e) {
      console.warn("Failed to hydrate store from localStorage:", e);
    }

    // Sync with verified server HTTP-only session cookie + MongoDB drafts & orders
    let cancelled = false;
    fetch("/api/auth/me", { credentials: "same-origin" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        if (data.authenticated && data.user) {
          setUser(data.user);
          try {
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(data.user));
          } catch {}

          // Hydrate cross-device drafts from MongoDB
          fetch("/api/user/drafts", { credentials: "same-origin" })
            .then((r) => (r.ok ? r.json() : null))
            .then((dData) => {
              if (cancelled || !dData?.drafts || !Array.isArray(dData.drafts)) return;
              if (dData.source === "mongodb") {
                setDrafts((prev) => {
                  const byId = new Map<string, DraftItem>();
                  for (const item of dData.drafts as DraftItem[]) {
                    byId.set(item._id, item);
                  }
                  for (const localItem of prev) {
                    if (!byId.has(localItem._id)) {
                      byId.set(localItem._id, localItem);
                    }
                  }
                  const merged = Array.from(byId.values()).sort((a, b) =>
                    a.updatedAt < b.updatedAt ? 1 : -1
                  );
                  try {
                    localStorage.setItem(STORAGE_KEYS.DRAFTS, JSON.stringify(merged));
                  } catch {}
                  return merged;
                });
              }
            })
            .catch(() => {});

          // Hydrate verified paid orders from MongoDB
          fetch("/api/user/orders", { credentials: "same-origin" })
            .then((r) => (r.ok ? r.json() : null))
            .then((oData) => {
              if (cancelled || !oData?.orders || !Array.isArray(oData.orders)) return;
              setOrders((prev) => {
                const byId = new Map<string, OrderItem>();
                for (const item of oData.orders as OrderItem[]) {
                  byId.set(item._id, item);
                }
                for (const localItem of prev) {
                  if (!byId.has(localItem._id)) {
                    byId.set(localItem._id, localItem);
                  }
                }
                const merged = Array.from(byId.values()).sort((a, b) =>
                  a.createdAt < b.createdAt ? 1 : -1
                );
                try {
                  localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(merged));
                } catch {}
                return merged;
              });
            })
            .catch(() => {});
        } else {
          // Server session is missing/expired — clear any stale unverified client user state
          setUser(null);
          try {
            localStorage.removeItem(STORAGE_KEYS.USER);
          } catch {}
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((message: string, type: ToastMessage["type"] = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const loginWithEmail = useCallback(
    (data: { email: string; firstName?: string; lastName?: string; phone?: string }) => {
      const emailClean = data.email.trim().toLowerCase();
      const namePart = emailClean.split("@")[0] || "User";
      const profile: UserProfile = {
        _id: `usr_${btoa(emailClean).replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`,
        uid: `usr_${btoa(emailClean).replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`,
        email: emailClean,
        firstName: data.firstName?.trim() || namePart.charAt(0).toUpperCase() + namePart.slice(1),
        lastName: data.lastName?.trim() || "",
        phone: data.phone?.trim() || "",
        role: "user",
      };
      setUser(profile);
      try {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(profile));
      } catch {}
      return profile;
    },
    []
  );

  const updateProfile = useCallback((patch: Partial<UserProfile>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, ...patch };
      try {
        localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(updated));
      } catch {}
      return updated;
    });
    fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        firstName: patch.firstName,
        lastName: patch.lastName,
        phone: patch.phone,
      }),
    }).catch(() => {});
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setDrafts([]);
    setOrders([]);
    try {
      localStorage.removeItem(STORAGE_KEYS.USER);
      localStorage.removeItem(STORAGE_KEYS.DRAFTS);
      localStorage.removeItem(STORAGE_KEYS.ORDERS);
    } catch {}
    fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(
      () => {}
    );
    showToast("Logged out successfully", "info");
  }, [showToast]);

  const saveDraft = useCallback(
    (params: {
      templateId: string;
      templateSlug: string;
      templateTitle: string;
      thumbnailUrl: string;
      price: number;
      discountPrice?: number;
      customization: Record<string, string>;
      styleOverrides?: Record<
        string,
        { fontFamily?: string; color?: string; fontSizeScale?: number }
      >;
      replaceDraftId?: string;
      allowDuplicate?: boolean;
    }) => {
      const existingForTemplate = drafts.find((d) => d.templateId === params.templateId);

      if (existingForTemplate && !params.replaceDraftId && !params.allowDuplicate) {
        const sameCust =
          JSON.stringify(existingForTemplate.customization) ===
          JSON.stringify(params.customization);
        return {
          status: "conflict" as const,
          conflictType: sameCust
            ? ("same-customization" as const)
            : ("different-customization" as const),
          conflictDraftId: existingForTemplate._id,
        };
      }

      if (!params.replaceDraftId && drafts.length >= 10) {
        return { status: "limit_exceeded" as const };
      }

      const now = new Date().toISOString();
      const draftObj: DraftItem = {
        _id: params.replaceDraftId || `draft_${Date.now()}`,
        templateId: params.templateId,
        templateSlug: params.templateSlug,
        templateTitle: params.templateTitle,
        thumbnailUrl: params.thumbnailUrl,
        price: params.price,
        discountPrice: params.discountPrice,
        customization: params.customization,
        styleOverrides: params.styleOverrides,
        createdAt: now,
        updatedAt: now,
      };

      const nextDrafts = params.replaceDraftId
        ? drafts.map((d) => (d._id === params.replaceDraftId ? draftObj : d))
        : [draftObj, ...drafts];

      setDrafts(nextDrafts);
      try {
        localStorage.setItem(STORAGE_KEYS.DRAFTS, JSON.stringify(nextDrafts));
      } catch {}

      // Persist draft to MongoDB for cross-device sync
      fetch("/api/user/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          _id: draftObj._id,
          templateId: draftObj.templateId,
          templateSlug: draftObj.templateSlug,
          templateTitle: draftObj.templateTitle,
          thumbnailUrl: draftObj.thumbnailUrl,
          price: draftObj.price,
          discountPrice: draftObj.discountPrice,
          customization: draftObj.customization,
          styleOverrides: draftObj.styleOverrides,
          replaceDraftId: params.replaceDraftId,
        }),
      }).catch(() => {});

      return { status: "saved" as const, draft: draftObj };
    },
    [drafts]
  );

  const deleteDraft = useCallback((draftId: string) => {
    setDrafts((prev) => {
      const next = prev.filter((d) => d._id !== draftId);
      try {
        localStorage.setItem(STORAGE_KEYS.DRAFTS, JSON.stringify(next));
      } catch {}
      return next;
    });
    fetch(`/api/user/drafts?draftId=${encodeURIComponent(draftId)}`, {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => {});
  }, []);

  const createOrder = useCallback(
    (
      orderData: Omit<OrderItem, "_id" | "orderSlug" | "createdAt" | "status"> & {
        _id?: string;
        orderSlug?: string;
      }
    ) => {
      const id = orderData._id || orderData.orderSlug || `ORD-${Date.now().toString().slice(-6)}`;
      const slug = orderData.orderSlug || id;
      const newOrder: OrderItem = {
        ...orderData,
        _id: id,
        orderSlug: slug,
        status: "completed",
        createdAt: new Date().toISOString(),
      };
      setOrders((prev) => {
        if (prev.some((o) => o._id === id || o.orderSlug === slug)) {
          return prev;
        }
        const next = [newOrder, ...prev];
        try {
          localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(next));
        } catch {}
        return next;
      });
      return newOrder;
    },
    []
  );

  const contextValue = useMemo(
    () => ({
      user,
      loggedIn: Boolean(user),
      loginWithEmail,
      updateProfile,
      logout,
      drafts,
      saveDraft,
      deleteDraft,
      orders,
      createOrder,
      currentlyPlayingVideoId,
      setCurrentlyPlayingVideoId,
      showToast,
    }),
    [
      user,
      loginWithEmail,
      updateProfile,
      logout,
      drafts,
      saveDraft,
      deleteDraft,
      orders,
      createOrder,
      currentlyPlayingVideoId,
      showToast,
    ]
  );

  return (
    <AppStoreContext.Provider value={contextValue}>
      {children}
      {/* Toastify-style Notification Container */}
      <section
        className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 max-w-xs w-full pointer-events-none"
        aria-live="polite"
        aria-label="Notifications"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="alert"
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3.5 rounded-lg shadow-lg border text-sm font-medium transition-all duration-300 ${
              t.type === "error"
                ? "bg-[#e74c3c] text-white border-red-600"
                : t.type === "warning"
                  ? "bg-amber-500 text-white border-amber-600"
                  : t.type === "info"
                    ? "bg-white text-gray-800 border-gray-200"
                    : "bg-white text-gray-900 border-l-4 border-l-[#07bc0c] border-gray-200"
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="opacity-60 hover:opacity-100 text-xs font-bold px-1"
              aria-label="Close notification"
            >
              ✕
            </button>
          </div>
        ))}
      </section>
    </AppStoreContext.Provider>
  );
}

export function useAppStore() {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error("useAppStore must be used within AppStoreProvider");
  return ctx;
}
