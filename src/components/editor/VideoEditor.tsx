"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Check,
  ArrowLeft,
  Instagram,
  TriangleAlert,
  Music,
  User,
  Mail,
  Phone,
  Percent,
  Lock,
  Gift,
  Undo2,
  Redo2,
  Plus,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Bold,
  Italic,
  Trash2,
  Download,
  Loader2,
  Film,
} from "lucide-react";
import {
  INSTAGRAM_GRADIENT_STOPS,
  PURCHASE_INCLUDES,
  TemplateItem,
} from "@/lib/constants";
import {
  EditableField,
  extractEditableFields,
  formatFieldLabel,
  buildFallbackTemplateSource,
  isValidEmail,
} from "@/lib/template-fields";
import { useAppStore } from "@/lib/store";
import ImageCropperModal from "./ImageCropperModal";
import CanvasVideoPlayer from "./CanvasVideoPlayer";
import {
  FieldStyleOverride,
  downloadInvitationPNG,
} from "./exportRenderer";
import {
  ParsedRenderScript,
  parseRenderScript,
} from "@/lib/renderscript";
import { r2ImageUrl } from "@/lib/media";

interface VideoEditorProps {
  template: TemplateItem;
  initialDraftId?: string;
}

const FONT_OPTIONS = [
  "Cinzel",
  "Playfair Display",
  "Cormorant Garamond",
  "Great Vibes",
  "Carattere",
  "Fanwood Text",
  "Laila",
  "Space Grotesk",
  "Plus Jakarta Sans",
  "Georgia",
];

export default function VideoEditor({
  template,
  initialDraftId,
}: VideoEditorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const autoSavedRef = useRef(false);
  const {
    user,
    loggedIn,
    loginWithEmail,
    drafts,
    saveDraft,
    createOrder,
    showToast,
  } = useAppStore();

  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState<number>(0);
  const [renderScript, setRenderScript] = useState<ParsedRenderScript | null>(null);
  const [seekRequest, setSeekRequest] = useState<{ time: number; seq: number } | null>(null);
  const [isRenderingMp4, setIsRenderingMp4] = useState(false);
  const [renderedMp4Info, setRenderedMp4Info] = useState<{
    filename: string;
    downloadUrl: string;
    sizeMb: string;
  } | null>(null);

  // Fields & Customization History (Undo/Redo)
  // `values` updates instantly as the user types (zero video stutter);
  // `appliedValues` updates cleanly when the user clicks Play / Preview Changes.
  const [fields, setFields] = useState<EditableField[]>([]);
  const [defaultValues, setDefaultValues] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [appliedValues, setAppliedValues] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<Record<string, string>[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [styleOverrides, setStyleOverrides] = useState<
    Record<string, FieldStyleOverride>
  >({});
  const [appliedStyleOverrides, setAppliedStyleOverrides] = useState<
    Record<string, FieldStyleOverride>
  >({});
  const [hasPendingChanges, setHasPendingChanges] = useState(false);
  const [activeStyleFieldId, setActiveStyleFieldId] = useState<string | null>(
    null
  );
  const [loadingSource, setLoadingSource] = useState(true);

  // Image Cropper Modal State
  const [cropModalState, setCropModalState] = useState<{
    isOpen: boolean;
    fieldId: string;
    imageSrc: string;
    aspectRatio: number;
  }>({
    isOpen: false,
    fieldId: "",
    imageSrc: "",
    aspectRatio: 0.8,
  });
  const [imageUploadError, setImageUploadError] = useState<
    Record<string, string>
  >({});

  // Draft Saving & Conflict Modal State
  const [draftStatus, setDraftStatus] = useState<"idle" | "loading" | "added">(
    "idle"
  );
  const [conflictPrompt, setConflictPrompt] = useState<{
    conflictType: "same-customization" | "different-customization";
    conflictDraftId: string;
  } | null>(null);

  // Payment / Download Modal State
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponValid, setCouponValid] = useState(false);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponDiscountType, setCouponDiscountType] = useState<
    "amount" | "percentage"
  >("amount");
  const [couponDiscountValue, setCouponDiscountValue] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [formError, setFormError] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const effectivePrice = useMemo(() => {
    if (template.discountPrice && template.discountPrice > 0) {
      return Number(template.discountPrice);
    }
    return Number(template.price) || 449;
  }, [template.discountPrice, template.price]);

  const finalAmount = useMemo(
    () => Math.max(0, Math.round(effectivePrice - (couponValid ? couponDiscount : 0))),
    [effectivePrice, couponValid, couponDiscount]
  );

  // Load source.json from our local caching API (downloads & caches automatically)
  useEffect(() => {
    let cancelled = false;
    async function loadTemplateFields() {
      setLoadingSource(true);
      let rawSource: Record<string, unknown> | null = null;
      const localApiUrl = `/api/templates/${encodeURIComponent(template._id)}/source`;
      const fallbackUrl =
        template.s3JsonUrl ||
        `https://d3u6p79xhaw6jk.cloudfront.net/templates/${template._id}/source.json`;

      try {
        const res = await fetch(localApiUrl);
        if (res.ok) {
          rawSource = await res.json();
        }
      } catch {
        // Try CDN fallback below
      }

      if (!rawSource) {
        try {
          const res = await fetch(fallbackUrl);
          if (res.ok) {
            rawSource = await res.json();
          }
        } catch {
          // Fallback below
        }
      }

      if (!rawSource) {
        rawSource = buildFallbackTemplateSource(template);
      }

      if (cancelled) return;

      const parsedScript = parseRenderScript(
        rawSource,
        Number(template.duration) || 20
      );
      setRenderScript(parsedScript);

      const rootElements =
        ((rawSource.source as Record<string, unknown>)?.elements as Record<
          string,
          unknown
        >[]) ||
        (rawSource.elements as Record<string, unknown>[]) ||
        [];

      let extracted = extractEditableFields(rootElements);
      if (extracted.length === 0) {
        const fb = buildFallbackTemplateSource(template);
        extracted = extractEditableFields(
          fb.source.elements as unknown as Record<string, unknown>[]
        );
      }

      // Assign scene index based on sceneTime
      const uniqueTimes = Array.from(
        new Set(extracted.map((f) => f.sceneTime ?? 0))
      ).sort((a, b) => a - b);

      const enriched = extracted.map((f) => ({
        ...f,
        sceneIndex: Math.max(0, uniqueTimes.indexOf(f.sceneTime ?? 0)),
      }));

      const defaults: Record<string, string> = {};
      for (const f of enriched) {
        defaults[f.id] = f.value;
      }

      // Restore from draft or localStorage if available
      let initialVals = { ...defaults };
      let initialStyles: Record<string, FieldStyleOverride> = {};

      if (initialDraftId) {
        const foundDraft = drafts.find((d) => d._id === initialDraftId);
        if (foundDraft) {
          initialVals = { ...defaults, ...foundDraft.customization };
          if (foundDraft.styleOverrides) {
            initialStyles = foundDraft.styleOverrides;
          }
        }
      } else {
        try {
          const saved = localStorage.getItem(`template_preview_${template._id}`);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (parsed?.formData && typeof parsed.formData === "object") {
              Object.entries(parsed.formData).forEach(([k, v]) => {
                if (k in defaults) initialVals[k] = String(v);
              });
            }
            if (parsed?.styleOverrides) {
              initialStyles = parsed.styleOverrides;
            }
          }
        } catch {}
      }

      setFields(enriched);
      setDefaultValues(defaults);
      setValues(initialVals);
      setAppliedValues(initialVals);
      setStyleOverrides(initialStyles);
      setAppliedStyleOverrides(initialStyles);
      setHasPendingChanges(false);
      setHistory([initialVals]);
      setHistoryIdx(0);
      setLoadingSource(false);
    }

    loadTemplateFields();
    return () => {
      cancelled = true;
    };
  }, [template, initialDraftId, drafts]);

  // Debounced persist customization to localStorage (prevents typing jank)
  useEffect(() => {
    if (!template._id || Object.keys(values).length === 0) return;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          `template_preview_${template._id}`,
          JSON.stringify({ formData: values, styleOverrides })
        );
        localStorage.setItem("last_template_id", template._id);
      } catch {}
    }, 400);
    return () => window.clearTimeout(timer);
  }, [values, styleOverrides, template._id]);

  // Group fields into scenes for live overlay preview
  const scenes = useMemo(() => {
    const map = new Map<number, EditableField[]>();
    for (const f of fields) {
      const idx = f.sceneIndex ?? 0;
      if (!map.has(idx)) map.set(idx, []);
      map.get(idx)!.push(f);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([idx, list]) => ({
        index: idx,
        time: list[0]?.sceneTime ?? idx * 6,
        fields: list,
      }));
  }, [fields]);

  // Sync activeSceneIdx when video plays
  const liveTimeRef = useRef<number>(0);

  const getElementPreviewWindow = (el: {
    startTime: number;
    endTime: number;
    animations: Array<{
      time: number | "end";
      duration: number;
      reversed?: boolean;
    }>;
    ancestorTransforms?: Array<{
      startTime: number;
      xKeyframes: Array<{ time: number; value: number }>;
      yKeyframes: Array<{ time: number; value: number }>;
      animations?: Array<{
        time: number | "end";
        duration: number;
        reversed?: boolean;
      }>;
    }>;
  }) => {
    const dur = Math.max(0.2, el.endTime - el.startTime);
    const enterAnim = el.animations.find((a) => !a.reversed && a.time !== "end");
    const exitAnim = el.animations.find((a) => a.reversed || a.time === "end");

    const enterOffset =
      enterAnim && typeof enterAnim.time === "number"
        ? enterAnim.time + enterAnim.duration
        : enterAnim
          ? enterAnim.duration
          : Math.min(0.6, dur * 0.2);

    let enterDone = el.startTime + enterOffset;

    // Also wait for any ancestor composition entrance slide-in keyframes or fade-in animations
    if (el.ancestorTransforms && el.ancestorTransforms.length > 0) {
      for (const tr of el.ancestorTransforms) {
        if (tr.xKeyframes.length >= 2) {
          const firstMoveDone = tr.startTime + tr.xKeyframes[1].time;
          if (firstMoveDone < el.endTime - 0.5 && firstMoveDone > enterDone) {
            enterDone = firstMoveDone;
          }
        }
        if (tr.yKeyframes.length >= 2) {
          const firstMoveDone = tr.startTime + tr.yKeyframes[1].time;
          if (firstMoveDone < el.endTime - 0.5 && firstMoveDone > enterDone) {
            enterDone = firstMoveDone;
          }
        }
        if (tr.animations && tr.animations.length > 0) {
          const compEnter = tr.animations.find((a) => !a.reversed && a.time !== "end");
          if (compEnter) {
            const compEnterOffset =
              typeof compEnter.time === "number"
                ? compEnter.time + compEnter.duration
                : compEnter.duration;
            const compDone = tr.startTime + compEnterOffset;
            if (compDone < el.endTime - 0.3 && compDone > enterDone) {
              enterDone = compDone;
            }
          }
        }
      }
    }

    const exitStart = exitAnim
      ? Math.max(el.startTime + 0.2, el.endTime - exitAnim.duration)
      : el.endTime;

    const visibleStart = Math.min(
      el.endTime - 0.15,
      Math.max(el.startTime + 0.15, enterDone + 0.15)
    );
    const visibleEnd = Math.max(visibleStart + 0.05, exitStart - 0.15);
    const previewTime = Math.min(
      visibleEnd,
      Math.max(visibleStart, visibleStart + Math.min(0.35, (visibleEnd - visibleStart) * 0.2))
    );

    return { visibleStart, visibleEnd, previewTime };
  };

  const seekToFieldIfNeeded = (fieldId: string, forceSeek = false) => {
    const targetField = fields.find((f) => f.id === fieldId);
    if (targetField && typeof targetField.sceneIndex === "number") {
      setActiveSceneIdx(targetField.sceneIndex);
    }
    const matchedEl = renderScript?.elements.find((e) => e.fieldId === fieldId);
    if (!matchedEl) return;

    const { visibleStart, visibleEnd, previewTime } =
      getElementPreviewWindow(matchedEl);
    const nowT = liveTimeRef.current;
    const isActuallyVisibleNow =
      nowT >= visibleStart - 0.1 && nowT <= visibleEnd + 0.05;

    if (forceSeek || !isActuallyVisibleNow) {
      const target = Math.max(0, previewTime);
      liveTimeRef.current = target;
      setSeekRequest({ time: target, seq: Date.now() });
    }
  };

  useEffect(() => {
    if (!isPlaying || scenes.length <= 1) return;
    for (let i = scenes.length - 1; i >= 0; i--) {
      if (currentTime >= scenes[i].time) {
        setActiveSceneIdx(i);
        break;
      }
    }
  }, [currentTime, isPlaying, scenes]);

  const handleApplyPreview = () => {
    setAppliedValues({ ...values });
    setAppliedStyleOverrides({ ...styleOverrides });
    setHasPendingChanges(false);
  };

  const handleFieldChange = (fieldId: string, newVal: string) => {
    setDraftStatus("idle");
    setHasPendingChanges(true);
    setValues((prev) => {
      const next = { ...prev, [fieldId]: newVal };
      setHistory((h) => {
        const sliced = h.slice(0, historyIdx + 1);
        return [...sliced.slice(-25), next];
      });
      setHistoryIdx((idx) => Math.min(25, idx + 1));
      return next;
    });
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      const prevIdx = historyIdx - 1;
      setHistoryIdx(prevIdx);
      setValues(history[prevIdx]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      const nextIdx = historyIdx + 1;
      setHistoryIdx(nextIdx);
      setValues(history[nextIdx]);
    }
  };

  const handleResetDefaults = () => {
    setValues({ ...defaultValues });
    setAppliedValues({ ...defaultValues });
    setStyleOverrides({});
    setAppliedStyleOverrides({});
    setHasPendingChanges(false);
    setHistory([{ ...defaultValues }]);
    setHistoryIdx(0);
    showToast("Reset to template default details", "info");
  };

  const handleAddCustomField = () => {
    const newId = `Custom-Line-${fields.length + 1}.text`;
    const newField: EditableField = {
      id: newId,
      label: `Custom Text ${fields.length + 1}`,
      elementName: `Custom-Line-${fields.length + 1}`,
      type: "text",
      value: "RSVP: With Best Compliments",
      sceneIndex: activeSceneIdx,
      sceneTime: scenes[activeSceneIdx]?.time ?? 0,
      fillColor: "#ffffff",
      fontFamily: "Space Grotesk",
    };
    setFields((prev) => [...prev, newField]);
    handleFieldChange(newId, newField.value);
    showToast("Added custom text line to scene", "success");
  };

  const handleDeleteCustomField = (fieldId: string) => {
    setFields((prev) => prev.filter((f) => f.id !== fieldId));
    setValues((prev) => {
      const copy = { ...prev };
      delete copy[fieldId];
      return copy;
    });
    showToast("Removed field from invitation", "info");
  };

  const updateFieldStyle = (
    fieldId: string,
    patch: Partial<FieldStyleOverride>
  ) => {
    setHasPendingChanges(true);
    setStyleOverrides((prev) => ({
      ...prev,
      [fieldId]: { ...(prev[fieldId] || {}), ...patch },
    }));
  };

  // Internal server-side Full-HD MP4 Render (Python + OpenCV + Pillow + FFmpeg)
  const requestServerMp4Render = async (quality: "hd" | "fast" = "hd") => {
    const res = await fetch("/api/render-video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        templateId: template._id,
        values,
        styleOverrides,
        quality,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data?.downloadUrl) {
      throw new Error(data?.error || "Failed to render MP4 video");
    }
    return data as { filename: string; downloadUrl: string; sizeMb: string };
  };

  const handleDirectMp4Render = async () => {
    setIsRenderingMp4(true);
    setRenderedMp4Info(null);
    showToast("Rendering customized Full-HD 1080p MP4 video...", "info");
    try {
      const result = await requestServerMp4Render("hd");
      setRenderedMp4Info(result);
      showToast(
        `MP4 ready (${result.sizeMb} MB)! Downloading now...`,
        "success"
      );
      const a = document.createElement("a");
      a.href = result.downloadUrl;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      console.error("MP4 render error:", err);
      showToast(
        err instanceof Error ? err.message : "Failed to render MP4 video",
        "error"
      );
    } finally {
      setIsRenderingMp4(false);
    }
  };

  // Save Draft Action
  const handleSaveDraftClick = (options?: {
    replaceDraftId?: string;
    allowDuplicate?: boolean;
  }) => {
    if (!loggedIn) {
      // Save to localStorage and redirect to login with redirect back
      const currentPath = `/template/${template.slug}?autoSaveDraft=true`;
      router.push(`/login?redirect=${encodeURIComponent(currentPath)}`);
      return;
    }

    setDraftStatus("loading");
    const res = saveDraft({
      templateId: template._id,
      templateSlug: template.slug,
      templateTitle: template.title,
      thumbnailUrl: template.thumbnailUrl,
      price: template.price,
      discountPrice: template.discountPrice,
      customization: values,
      styleOverrides,
      replaceDraftId: options?.replaceDraftId,
      allowDuplicate: options?.allowDuplicate,
    });

    if (res.status === "conflict" && res.conflictType && res.conflictDraftId) {
      setDraftStatus("idle");
      setConflictPrompt({
        conflictType: res.conflictType,
        conflictDraftId: res.conflictDraftId,
      });
      return;
    }

    if (res.status === "limit_exceeded") {
      setDraftStatus("idle");
      showToast("You can only have up to 10 drafts at a time", "error");
      return;
    }

    setConflictPrompt(null);
    setDraftStatus("added");
    showToast("Draft saved successfully!", "success");
  };

  // Auto-save draft when redirected back from /login?redirect=...autoSaveDraft=true
  useEffect(() => {
    if (autoSavedRef.current) return;
    if (searchParams.get("autoSaveDraft") !== "true") return;
    if (!loggedIn || loadingSource || fields.length === 0) return;
    autoSavedRef.current = true;
    handleSaveDraftClick();
    router.replace(`/template/${template.slug}`, { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, loadingSource, fields.length, searchParams, template.slug]);

  // Validate Coupon against MongoDB / server-side coupon rules
  const handleValidateCoupon = async () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      setCouponValid(false);
      setCouponDiscount(0);
      setCouponError("");
      return;
    }

    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, subtotalInr: effectivePrice }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        valid?: boolean;
        discountType?: "percentage" | "flat";
        discountValue?: number;
        discountInr?: number;
        error?: string;
      };
      if (res.ok && data.valid && typeof data.discountInr === "number") {
        const dType = data.discountType === "flat" ? "amount" : "percentage";
        setCouponDiscountType(dType);
        setCouponDiscountValue(data.discountValue || data.discountInr);
        setCouponDiscount(data.discountInr);
        setCouponValid(true);
        setCouponError("");
        showToast(
          dType === "percentage"
            ? `Coupon applied! You save ${data.discountValue || 0}%`
            : `Coupon applied! You save ₹${data.discountInr}`,
          "success"
        );
        return;
      }
      setCouponValid(false);
      setCouponDiscount(0);
      setCouponError(
        data.error || "Invalid or expired coupon code. Try WELCOME50 or INVITE20."
      );
    } catch {
      setCouponValid(false);
      setCouponDiscount(0);
      setCouponError("Could not validate coupon right now. Please try again.");
    }
  };

  const openDownloadModal = () => {
    if (loggedIn && user) {
      setFirstName(user.firstName || "");
      setLastName(user.lastName || "");
      setEmail(user.email || "");
      setPhone(user.phone || "");
    }
    setFormError("");
    setPaymentModalOpen(true);
  };

  const validateCheckoutCustomer = () => {
    const fn = (loggedIn && user?.firstName ? user.firstName : firstName).trim();
    const ln = (loggedIn && user?.lastName ? user.lastName : lastName).trim();
    const em = (loggedIn && user?.email ? user.email : email).trim();
    const ph = (loggedIn && user?.phone ? user.phone : phone).trim();

    if (!fn || !em) {
      setFormError("Please enter your First Name and Email address.");
      return null;
    }
    if (!isValidEmail(em)) {
      setFormError("Please enter a valid email address.");
      return null;
    }
    if (ph && !/^[0-9+\-\s()]{7,15}$/.test(ph)) {
      setFormError("Please enter a valid phone number.");
      return null;
    }
    setFormError("");
    return { firstName: fn, lastName: ln || "Customer", email: em, phone: ph };
  };

  const handleCompleteOrderAndExport = async (
    exportFormat: "video" | "png" = "video"
  ) => {
    const customer = validateCheckoutCustomer();
    if (!customer) return;

    setIsExporting(true);
    setFormError("");
    try {
      if (!loggedIn) {
        loginWithEmail(customer);
      }

      showToast("Connecting to Dodo Payments secure checkout...", "info");
      const res = await fetch("/api/checkout/dodo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType: "template",
          templateId: template._id,
          templateSlug: template.slug,
          exportFormat,
          couponCode: couponValid ? couponCode.trim().toUpperCase() : undefined,
          customer,
          customization: values,
          styleOverrides,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        checkoutUrl?: string;
        freeOrder?: boolean;
        orderId?: string;
        returnUrl?: string;
        error?: string;
      };

      if (!res.ok) {
        const errMsg =
          data.error || "Unable to start checkout. Please try again.";
        setFormError(errMsg);
        showToast(errMsg, "error");
        return;
      }

      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      if (data.freeOrder && data.returnUrl) {
        setPaymentModalOpen(false);
        router.push(data.returnUrl);
        return;
      }

      setFormError("Checkout session did not return a redirect URL.");
    } catch (e) {
      console.error("Dodo checkout error:", e);
      const errMsg =
        e instanceof Error
          ? e.message
          : "Checkout failed. Please check your connection and try again.";
      setFormError(errMsg);
      showToast(errMsg, "error");
    } finally {
      setIsExporting(false);
    }
  };

  const currentSceneFields = useMemo(() => {
    if (scenes.length === 0) return fields;
    return scenes[activeSceneIdx]?.fields || scenes[0]?.fields || fields;
  }, [scenes, activeSceneIdx, fields]);

  const progressSteps = [
    { label: "Choose Template", status: "complete" },
    { label: "Enter Details", status: "active" },
    {
      label: "Download Video",
      status: paymentModalOpen ? "active" : "upcoming",
    },
  ];

  const renderSupportButton = (_gradientId: string, className = "") => (
    <a
      href="https://wa.me/918737029643"
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-1.5 xs:gap-2 sm:gap-2 px-2.5 xs:px-3 sm:px-3.5 py-1.5 xs:py-2 bg-gray-100 hover:bg-gray-200 rounded-lg shadow-sm transition-colors duration-200 text-gray-700 font-semibold text-xs xs:text-sm ${className}`}
    >
      <svg
        viewBox="0 0 32 32"
        fill="currentColor"
        className="w-4 h-4 text-[#25D366] flex-shrink-0"
        aria-hidden="true"
      >
        <path d="M16 3C8.82 3 3 8.82 3 16c0 2.29.6 4.52 1.74 6.49L3 29l6.71-1.71A12.93 12.93 0 0 0 16 29c7.18 0 13-5.82 13-13S23.18 3 16 3zm0 23.62a10.56 10.56 0 0 1-5.38-1.47l-.39-.23-3.98 1.01 1.06-3.88-.25-.4A10.56 10.56 0 0 1 5.38 16C5.38 10.14 10.14 5.38 16 5.38S26.62 10.14 26.62 16 21.86 26.62 16 26.62zm5.82-7.93c-.32-.16-1.88-.93-2.18-1.03-.29-.11-.5-.16-.72.16-.21.32-.82 1.03-1.01 1.24-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.9-1.78-2.22-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.98-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66 0 1.57 1.14 3.09 1.3 3.3.16.21 2.25 3.43 5.45 4.81.76.33 1.36.53 1.82.67.76.24 1.46.21 2.01.13.61-.09 1.88-.77 2.15-1.51.27-.74.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37z" />
      </svg>
      <span className="whitespace-nowrap">Support</span>
    </a>
  );

  return (
    <main
      className="min-h-screen pb-6 sm:pb-8 md:pb-10"
      style={{
        background:
          "linear-gradient(to bottom, rgba(255,153,102,0.16), rgba(255,94,98,0.08) 55%, var(--background)) no-repeat",
        backgroundSize: "100% 560px",
        backgroundColor: "var(--background)",
      }}
    >
      <div className="max-w-7xl mx-auto px-2 xs:px-3 sm:px-4 md:px-5 lg:px-6 xl:px-8 pt-2 sm:pt-3 md:pt-4 lg:pt-5 pb-4 sm:pb-6 md:pb-8 lg:pb-10">
        {/* Top Back Button + 3-Step Progress Bar */}
        <div className="flex flex-col gap-2 xs:gap-2.5 sm:gap-3 md:gap-4 mb-3 xs:mb-3.5 sm:mb-4 md:mb-5 lg:mb-6">
          <div className="hidden sm:flex items-center">
            <button
              type="button"
              onClick={() => router.back()}
              className="group flex items-center gap-1.5 xs:gap-2 sm:gap-2.5 px-3 xs:px-3.5 sm:px-4 py-2 xs:py-2.5 text-xs xs:text-sm font-medium text-foreground bg-card hover:bg-muted border border-border rounded-lg shadow-sm hover:shadow-md transition-all duration-200 hover:border-accent/50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 xs:w-4 xs:h-4 transition-transform duration-200 group-hover:-translate-x-1" />
              <span>Back</span>
            </button>
          </div>

          {/* Progress Steps (continuous flush connector behind circles) */}
          <div className="w-full px-2 xs:px-4 sm:px-8 md:px-12 lg:px-20 xl:px-32 relative max-w-full sm:max-w-none mx-auto">
            <div className="relative grid grid-cols-3 items-start">
              {/* Continuous horizontal connector bar spanning circle 1 center -> circle 3 center */}
              <div
                aria-hidden="true"
                className="absolute left-[16.666%] right-[16.666%] top-3 xs:top-4 sm:top-6 md:top-7 lg:top-8 -translate-y-1/2 h-1 sm:h-1.5 md:h-2 rounded-full z-0 overflow-hidden bg-[#E5E7EB]"
              >
                <div
                  className="h-full transition-all duration-500 rounded-full"
                  style={{
                    width: paymentModalOpen ? "100%" : "75%",
                    background:
                      "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  }}
                />
              </div>

              {progressSteps.map((step) => {
                const isComplete = step.status === "complete";
                const isActive = step.status === "active";
                const isUpcoming = step.status === "upcoming";

                return (
                  <div
                    key={step.label}
                    className="flex flex-col items-center relative z-10 px-1"
                  >
                    <div
                      className={`w-6 h-6 xs:w-8 xs:h-8 sm:w-12 sm:h-12 md:w-14 md:h-14 lg:w-16 lg:h-16 rounded-full flex items-center justify-center shadow-lg border-[2px] xs:border-[2.5px] sm:border-[3px] md:border-4 transition-all duration-300 ${
                        isUpcoming
                          ? "border-gray-200 bg-gray-100"
                          : "border-white shadow-brand-glow"
                      }`}
                      style={
                        isUpcoming
                          ? undefined
                          : {
                              background:
                                "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
                            }
                      }
                    >
                      {isComplete || isActive ? (
                        <Check className="w-2.5 h-2.5 xs:w-3 xs:h-3 sm:w-5 sm:h-5 md:w-6 md:h-6 lg:w-7 lg:h-7 text-white stroke-[2.5px]" />
                      ) : (
                        <img
                          src={r2ImageUrl("/logo/invitebazar-icon.png")}
                          alt={step.label}
                          width={28}
                          height={28}
                          className="object-contain transition-all duration-300 w-3 h-3 xs:w-3.5 xs:h-3.5 sm:w-5 sm:h-5 md:w-6 md:h-6 lg:w-7 lg:h-7"
                        />
                      )}
                    </div>
                    <span
                      className={`mt-2 sm:mt-2.5 md:mt-3 text-[10px] sm:text-xs md:text-sm lg:text-base font-semibold text-center leading-tight transition-colors duration-300 ${
                        isUpcoming
                          ? "text-gray-400"
                          : "text-[var(--foreground)] font-semibold"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Main Editor Card */}
        <section className="bg-card rounded-xl xs:rounded-2xl sm:rounded-[28px] md:rounded-[32px] lg:rounded-[36px] border border-border/70 shadow-[0_20px_60px_rgba(0,0,0,0.08)] sm:shadow-[0_30px_70px_rgba(0,0,0,0.08)] md:shadow-[0_35px_80px_rgba(0,0,0,0.08)] mt-8 sm:mt-10">
          <div className="flex flex-col gap-3 xs:gap-3.5 sm:gap-4 md:gap-5 lg:flex-row lg:gap-6 xl:gap-8 p-3 xs:p-4 sm:p-5 md:p-6 lg:p-8 xl:p-10">
            {/* Mobile Title + Support */}
            <div className="flex items-start justify-between gap-2 pb-2 lg:hidden">
              <div className="flex-1 min-w-0 pr-2">
                <h1
                  className="text-sm xs:text-base sm:text-lg md:text-xl font-semibold mt-0.5 break-words"
                  style={{ fontFamily: "var(--font-header)" }}
                >
                  {template.title}
                </h1>
              </div>
              {renderSupportButton("instagramGradientMobile")}
            </div>

            {/* Left Column: 9:16 Internal Full-HD 1080p Video Canvas */}
            <div className="w-full lg:w-1/2 xl:w-[48%] flex flex-col items-center px-2">
              <CanvasVideoPlayer
                templateId={template._id}
                posterUrl={template.thumbnailUrl}
                script={renderScript}
                fallbackDuration={Number(template.duration) || 25}
                values={appliedValues}
                styleOverrides={appliedStyleOverrides}
                seekRequest={seekRequest}
                hasPendingChanges={hasPendingChanges}
                onApplyChanges={handleApplyPreview}
                onTimeChange={(t, _d, playing) => {
                  liveTimeRef.current = t;
                  setCurrentTime(t);
                  setIsPlaying(playing);
                }}
                showWatermark={true}
              />
            </div>

            {/* Mobile Info Alert Box */}
            <div className="lg:hidden w-full mb-2">
              <div className="rounded-lg xs:rounded-xl sm:rounded-2xl bg-[#FFF7E6] border border-orange-200/50 shadow-sm divide-y divide-orange-200/50">
                <div className="flex items-start gap-2.5 px-3.5 py-2.5">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-5 h-5 sm:w-6 sm:h-6 bg-[#ff9966] rounded flex items-center justify-center">
                      <TriangleAlert className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                    </div>
                  </div>
                  <p className="flex-1 min-w-0 text-xs sm:text-sm text-gray-800 leading-relaxed">
                    Preview may lag slightly on mobile. Your final video will be
                    HD with no watermark.
                  </p>
                </div>
                <div className="flex items-start gap-2.5 px-3.5 py-2.5">
                  <div className="flex-shrink-0 mt-0.5">
                    <div className="w-5 h-5 sm:w-6 sm:h-6 rounded flex items-center justify-center bg-[#ff9966]">
                      <Music className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                    </div>
                  </div>
                  <p className="flex-1 min-w-0 text-xs sm:text-sm text-gray-800 leading-relaxed">
                    Song changes are free —{" "}
                    <a
                      href="https://wa.me/918737029643"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] underline underline-offset-2"
                    >
                      Message us on WhatsApp
                    </a>{" "}
                    after purchase.
                  </p>
                </div>
              </div>
            </div>

            {/* Right Column: SettingsPanel */}
            <div className="w-full lg:w-1/2 xl:w-[48%] flex flex-col gap-3 sm:gap-4 lg:justify-start lg:h-[569px]">
              {/* Desktop Header */}
              <div className="hidden lg:flex items-start justify-between gap-4 pb-1 flex-shrink-0">
                <div className="flex-1 min-w-0 pr-2">
                  <h1
                    className="text-lg md:text-xl font-semibold break-words"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    {template.title}
                  </h1>
                </div>
                {renderSupportButton("whatsappDesktop")}
              </div>

              {/* Fields Scroll Container */}
              <div className="w-full lg:flex-1 lg:min-h-0 lg:h-full flex flex-col relative">
                <div className="flex-1 lg:min-h-0 lg:overflow-y-auto flex flex-col gap-2 pr-1 pb-3">
                  {loadingSource ? (
                    <div className="w-full h-64 flex items-center justify-center text-muted-foreground text-sm">
                      Preparing editor...
                    </div>
                  ) : fields.length > 0 ? (
                    <div className="rounded-xl sm:rounded-2xl bg-muted p-3 sm:p-4 md:p-5 shadow-sm space-y-2.5">
                      {fields.map((field) => {
                        const val = values[field.id] ?? "";
                        const st = styleOverrides[field.id] || {};
                        const isStyleOpen = activeStyleFieldId === field.id;
                        const isCustomField =
                          field.id.startsWith("Custom-Line-");

                        if (field.type === "image") {
                          const hasImg =
                            val &&
                            (val.startsWith("data:image") ||
                              val.startsWith("http"));
                          return (
                            <div
                              key={field.id}
                              className="pb-2 last:pb-0"
                            >
                              <div className="flex items-center justify-between mb-1">
                                <label className="block text-xs sm:text-sm font-semibold text-foreground">
                                  {formatFieldLabel(field.label)}
                                </label>
                              </div>
                              <div className="space-y-2">
                                {hasImg ? (
                                  <div className="relative rounded-xl border border-border/60 bg-white p-2">
                                    <img
                                      src={val}
                                      alt="Uploaded preview"
                                      className="w-full h-auto max-h-44 object-contain rounded"
                                    />
                                    <div className="absolute top-2 right-2 flex gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setCropModalState({
                                            isOpen: true,
                                            fieldId: field.id,
                                            imageSrc: val,
                                            aspectRatio:
                                              field.aspectRatio || 0.8,
                                          })
                                        }
                                        className="bg-white/90 backdrop-blur-sm text-foreground border border-border shadow-sm rounded-full px-2.5 py-1 text-xs font-medium hover:bg-white transition-colors cursor-pointer"
                                      >
                                        Edit
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleFieldChange(field.id, "")
                                        }
                                        aria-label="Remove image"
                                        className="bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-xs hover:bg-red-600 transition-colors shadow-sm cursor-pointer"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="rounded-xl border border-border/60 bg-white p-3.5 text-center">
                                    <input
                                      type="file"
                                      accept="image/*"
                                      id={`image-input-${field.id}`}
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        if (!file.type.startsWith("image/")) {
                                          setImageUploadError((prev) => ({
                                            ...prev,
                                            [field.id]:
                                              "Please select a valid image file (PNG, JPG, WebP).",
                                          }));
                                          return;
                                        }
                                        if (file.size > 10 * 1024 * 1024) {
                                          setImageUploadError((prev) => ({
                                            ...prev,
                                            [field.id]:
                                              "Image must be under 10 MB — please choose a smaller file.",
                                          }));
                                          return;
                                        }
                                        setImageUploadError((prev) => ({
                                          ...prev,
                                          [field.id]: "",
                                        }));
                                        const reader = new FileReader();
                                        reader.onloadend = () => {
                                          if (
                                            typeof reader.result === "string"
                                          ) {
                                            setCropModalState({
                                              isOpen: true,
                                              fieldId: field.id,
                                              imageSrc: reader.result,
                                              aspectRatio:
                                                field.aspectRatio || 0.8,
                                            });
                                          }
                                        };
                                        reader.readAsDataURL(file);
                                        e.target.value = "";
                                      }}
                                    />
                                    <label
                                      htmlFor={`image-input-${field.id}`}
                                      className="cursor-pointer inline-flex items-center justify-center px-4 py-2 bg-muted hover:bg-muted/80 rounded-lg text-sm font-medium text-foreground transition-colors"
                                    >
                                      Choose Image
                                    </label>
                                  </div>
                                )}
                                {imageUploadError[field.id] && (
                                  <p className="mt-1 text-xs text-red-500">
                                    {imageUploadError[field.id]}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        }

                        // Text Field
                        return (
                          <div
                            key={field.id}
                            className="pb-1.5 last:pb-0"
                          >
                            <div className="flex items-center justify-between mb-1">
                              <label
                                htmlFor={`field-${field.id}`}
                                className="block text-xs sm:text-sm font-semibold text-foreground"
                              >
                                {formatFieldLabel(
                                  field.elementName || field.label
                                )}
                              </label>
                            </div>

                            <textarea
                              id={`field-${field.id}`}
                              value={val}
                              onChange={(e) =>
                                handleFieldChange(field.id, e.target.value)
                              }
                              rows={Math.min(5, Math.max(1, val.split("\n").length))}
                              autoComplete="off"
                              className="w-full rounded-lg xs:rounded-xl sm:rounded-2xl border border-border/60 bg-white px-3 lg:px-4 py-2 text-base lg:text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)] transition-colors resize-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center text-muted-foreground border border-dashed border-border/70 rounded-2xl py-16 px-6">
                      <p className="text-base font-semibold mb-2">
                        This template has no editable fields yet.
                      </p>
                      <p className="text-sm">
                        Please choose another template or try reloading the
                        page.
                      </p>
                    </div>
                  )}
                </div>

                {/* Sticky Bottom Action Bar: Save Draft + Download HD Video */}
                <div className="sticky bottom-0 z-40 lg:z-10 mt-auto pt-3 sm:pt-4 bg-background/95 backdrop-blur-sm lg:bg-transparent lg:backdrop-blur-none w-full">
                  <div className="rounded-xl sm:rounded-2xl bg-muted p-4 sm:p-5 shadow-lg lg:shadow-sm">
                    <div className="flex flex-col gap-2.5 sm:gap-3">
                      <div className="lg:hidden text-start">
                        <button
                          type="button"
                          onClick={() => {
                            handleApplyPreview();
                            window.scrollTo({ top: 0, behavior: "smooth" });
                            setSeekRequest({ time: 0, seq: Date.now() });
                          }}
                          className="text-sm ml-2 font-medium text-[var(--brand-end)] underline underline-offset-4 hover:text-[var(--brand-start)] transition-colors duration-200 cursor-pointer"
                        >
                          {hasPendingChanges
                            ? "Apply & preview your video"
                            : "Preview your video"}
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
                        <button
                          type="button"
                          onClick={() => handleSaveDraftClick()}
                          disabled={draftStatus === "loading"}
                          className="flex-1 rounded-lg sm:rounded-xl border-2 border-border/60 bg-white px-4 sm:px-5 py-2.5 sm:py-3 text-sm font-semibold text-foreground transition-all duration-200 hover:border-[var(--brand-end)] hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
                        >
                          {draftStatus === "loading"
                            ? "Saving..."
                            : draftStatus === "added"
                              ? "✓ Draft Saved"
                              : "Save Draft"}
                        </button>

                        <button
                          type="button"
                          onClick={openDownloadModal}
                          disabled={isExporting}
                          className="flex-1 rounded-lg sm:rounded-xl px-4 sm:px-5 py-2.5 sm:py-3 text-sm font-semibold text-white transition-all duration-200 hover:opacity-90 disabled:opacity-70 cursor-pointer"
                          style={{
                            background:
                              "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
                          }}
                        >
                          {isExporting ? "Processing..." : "Download HD Video"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Image Cropper Modal */}
      <ImageCropperModal
        imageSrc={cropModalState.imageSrc}
        isOpen={cropModalState.isOpen}
        aspectRatio={cropModalState.aspectRatio}
        uploadFolder={`uploads/editor/${template._id}`}
        onClose={() =>
          setCropModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onCropComplete={(croppedUrl) => {
          handleFieldChange(cropModalState.fieldId, croppedUrl);
          showToast("Photo uploaded to cloud & applied to preview!", "success");
        }}
      />

      {/* Draft Conflict Prompt Modal */}
      {conflictPrompt && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4">
          <div
            className="max-w-md w-full bg-card text-foreground rounded-2xl shadow-2xl border-2"
            style={{
              borderColor: "var(--brand-end)",
              boxShadow: "0 20px 80px rgba(0,0,0,0.35)",
            }}
          >
            <div className="p-6 sm:p-8 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p
                    className="text-sm font-semibold uppercase tracking-[0.2em] text-muted-foreground"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    Action Required
                  </p>
                  <h3
                    className="text-2xl font-bold mt-1 mb-2"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    {conflictPrompt.conflictType === "same-customization"
                      ? "Draft Already Saved"
                      : "Draft Already Exists"}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setConflictPrompt(null)}
                  className="text-muted-foreground hover:text-foreground transition cursor-pointer"
                  aria-label="Close"
                >
                  ×
                </button>
              </div>
              <p className="text-sm leading-relaxed">
                {conflictPrompt.conflictType === "same-customization"
                  ? "This template is already saved with the exact same customization. You can replace the previous draft or keep both copies."
                  : "You already have a draft for this template with different customization. Replace the previous version or keep both drafts."}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    handleSaveDraftClick({ allowDuplicate: true })
                  }
                  className="flex-1 border border-border rounded-lg py-3 px-4 text-sm font-semibold text-foreground bg-muted hover:bg-muted/80 transition cursor-pointer"
                >
                  Keep Both Drafts
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSaveDraftClick({
                      replaceDraftId: conflictPrompt.conflictDraftId,
                    })
                  }
                  className="flex-1 rounded-lg py-3 px-4 text-sm font-semibold text-white shadow-md transition cursor-pointer"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
                  }}
                >
                  Replace Previous Draft
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConflictPrompt(null)}
                className="mt-2 text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 self-center cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Complete Your Details / Payment & Export Modal */}
      {paymentModalOpen && (
        <div
          className="fixed inset-0 h-dvh z-[2000] flex items-center justify-center bg-black/70 backdrop-blur-sm px-2 xs:px-3 sm:px-4"
          style={{
            paddingTop: "max(0.75rem, env(safe-area-inset-top))",
            paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))",
          }}
        >
          <div
            className="w-full max-w-lg md:max-w-3xl max-h-[88dvh] sm:max-h-[92dvh] bg-card text-foreground rounded-2xl shadow-2xl border-2 overflow-hidden flex flex-col"
            style={{
              borderColor: "var(--brand-end)",
              boxShadow: "0 20px 80px rgba(0,0,0,0.35)",
            }}
          >
            <div className="flex-1 min-h-0 overflow-y-auto p-4 xs:p-5 sm:p-6">
              <h3
                className="text-lg xs:text-xl sm:text-2xl font-bold mb-3 xs:mb-4"
                style={{ fontFamily: "var(--font-header)" }}
              >
                Complete Your Details
              </h3>

              <div className="flex flex-col md:flex-row md:items-stretch gap-4 xs:gap-5 md:gap-6">
                {/* Left Column: Customer Form + Coupon + Purchase Includes */}
                <div className="flex-1 min-w-0 flex flex-col gap-2.5 xs:gap-3">
                  {!loggedIn && (
                    <form
                      autoComplete="off"
                      onSubmit={(e) => e.preventDefault()}
                      className="flex flex-col gap-2.5 xs:gap-3"
                    >
                      <div className="flex gap-2.5 xs:gap-3">
                        <div className="relative flex-1 min-w-0">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                            <User className="w-4 h-4" />
                          </span>
                          <input
                            type="text"
                            placeholder="First Name"
                            value={firstName}
                            onChange={(e) => {
                              setFirstName(e.target.value);
                              setFormError("");
                            }}
                            className="w-full border border-border rounded-lg bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)]"
                          />
                        </div>
                        <div className="relative flex-1 min-w-0">
                          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                            <User className="w-4 h-4" />
                          </span>
                          <input
                            type="text"
                            placeholder="Last Name"
                            value={lastName}
                            onChange={(e) => {
                              setLastName(e.target.value);
                              setFormError("");
                            }}
                            className="w-full border border-border rounded-lg bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)]"
                          />
                        </div>
                      </div>

                      <div className="relative flex-1 min-w-0">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                          <Mail className="w-4 h-4" />
                        </span>
                        <input
                          type="email"
                          placeholder="your@email.com"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            setFormError("");
                          }}
                          className="w-full border border-border rounded-lg bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)]"
                        />
                      </div>

                      <div className="relative flex-1 min-w-0">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                          <Phone className="w-4 h-4" />
                        </span>
                        <input
                          type="text"
                          placeholder="Phone Number"
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            setFormError("");
                          }}
                          className="w-full border border-border rounded-lg bg-background pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)]"
                        />
                      </div>
                    </form>
                  )}

                  {/* Coupon Code Input */}
                  <div className="flex gap-2">
                    <div className="relative flex-1 min-w-0">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground/70">
                        <Percent className="w-4 h-4" />
                      </span>
                      <input
                        type="text"
                        placeholder="COUPON CODE (E.G. WELCOME50)"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        onBlur={handleValidateCoupon}
                        className="w-full border border-border rounded-lg bg-background pl-9 pr-3 py-2.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-[var(--brand-end)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleValidateCoupon}
                      disabled={!couponCode.trim()}
                      className="flex-shrink-0 px-4 py-2.5 bg-[var(--brand-end)] text-white rounded-lg text-sm font-semibold hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
                    >
                      {couponValid ? "✓" : "Apply"}
                    </button>
                  </div>

                  {couponError && (
                    <p className="text-xs text-red-500">{couponError}</p>
                  )}
                  {couponValid && couponDiscount > 0 && (
                    <p className="text-xs text-green-600 font-medium">
                      ✓ Coupon applied! You save{" "}
                      {couponDiscountType === "percentage"
                        ? `${couponDiscountValue}% (₹${Math.round(
                            couponDiscount
                          )})`
                        : `₹${couponDiscount}`}
                    </p>
                  )}
                  {formError && (
                    <p className="text-xs text-red-500">{formError}</p>
                  )}

                  {/* Your Purchase Includes Box */}
                  <div
                    className="rounded-xl p-3.5 border mt-auto"
                    style={{
                      backgroundColor:
                        "color-mix(in srgb, var(--brand-end) 6%, transparent)",
                      borderColor:
                        "color-mix(in srgb, var(--brand-end) 18%, transparent)",
                    }}
                  >
                    <div className="flex items-center gap-2 mb-2.5">
                      <span
                        className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center"
                        style={{
                          backgroundColor:
                            "color-mix(in srgb, var(--brand-end) 14%, transparent)",
                        }}
                      >
                        <Gift
                          className="w-4 h-4"
                          style={{ color: "var(--brand-end)" }}
                        />
                      </span>
                      <h4 className="text-sm font-bold">
                        Your purchase includes
                      </h4>
                    </div>
                    <ul className="flex flex-col gap-1.5">
                      {PURCHASE_INCLUDES.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-xs sm:text-sm"
                        >
                          <span
                            className="flex-shrink-0 mt-0.5 w-4 h-4 rounded-full flex items-center justify-center"
                            style={{ backgroundColor: "var(--brand-end)" }}
                          >
                            <Check
                              className="w-2.5 h-2.5 text-white"
                              strokeWidth={3}
                            />
                          </span>
                          <span>
                            {item} —{" "}
                            <span className="font-semibold">FREE</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Right Column: Order Summary */}
                <div className="w-full md:w-[300px] lg:w-[320px] md:flex-shrink-0 flex flex-col gap-3">
                  <div className="rounded-xl bg-muted/40 border border-border/60 p-3.5 sm:p-4">
                    <h4 className="text-sm sm:text-base font-bold mb-3">
                      Order Summary
                    </h4>
                    <div className="flex items-start gap-3">
                      <div className="relative flex-shrink-0 w-14 aspect-[3/4] rounded-lg overflow-hidden bg-muted">
                        <img
                          src={template.thumbnailUrl}
                          alt={template.title}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 pt-0.5">
                        <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-0.5">
                          Template
                        </p>
                        <p className="text-sm font-semibold break-words leading-snug">
                          {template.title}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-border/60">
                      <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">
                        Your Details
                      </p>
                      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                        <dt className="text-muted-foreground">First Name</dt>
                        <dd className="font-medium text-right truncate">
                          {(loggedIn ? user?.firstName : firstName) || "—"}
                        </dd>
                        <dt className="text-muted-foreground">Last Name</dt>
                        <dd className="font-medium text-right truncate">
                          {(loggedIn ? user?.lastName : lastName) || "—"}
                        </dd>
                        <dt className="text-muted-foreground">Email</dt>
                        <dd className="font-medium text-right truncate">
                          {(loggedIn ? user?.email : email) || "—"}
                        </dd>
                        <dt className="text-muted-foreground">Phone</dt>
                        <dd className="font-medium text-right truncate">
                          {(loggedIn ? user?.phone : phone) || "—"}
                        </dd>
                        <dt className="text-muted-foreground">Coupon</dt>
                        <dd className="font-medium text-right truncate">
                          {couponValid && couponCode
                            ? couponCode.toUpperCase()
                            : "—"}
                        </dd>
                      </dl>
                    </div>

                    <div className="mt-3.5 pt-3 border-t border-border/60 text-xs sm:text-sm flex flex-col gap-1">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="font-medium">
                          ₹{effectivePrice.toLocaleString("en-IN")}
                        </span>
                      </div>
                      {couponValid && couponDiscount > 0 && (
                        <div className="flex justify-between text-green-600">
                          <span>
                            Discount
                            {couponDiscountType === "percentage"
                              ? ` (${couponDiscountValue}%)`
                              : ""}
                          </span>
                          <span className="font-medium">
                            -₹{Math.round(couponDiscount).toLocaleString("en-IN")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div
                      className="mt-3 rounded-lg px-3 py-2.5 flex items-center justify-between"
                      style={{
                        backgroundColor:
                          "color-mix(in srgb, var(--brand-end) 10%, transparent)",
                      }}
                    >
                      <span
                        className="text-sm sm:text-base font-bold"
                        style={{ color: "var(--brand-end)" }}
                      >
                        Total
                      </span>
                      <span
                        className="text-base sm:text-lg font-bold"
                        style={{ color: "var(--brand-end)" }}
                      >
                        ₹{finalAmount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer Buttons */}
            <div className="flex-shrink-0 bg-card border-t border-border px-4 sm:px-6 py-3.5 flex flex-col-reverse sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                disabled={isExporting}
                className="flex-1 border border-border rounded-lg py-2.5 font-semibold text-foreground text-sm sm:text-base hover:bg-muted/60 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleCompleteOrderAndExport("video")}
                disabled={isExporting}
                className="flex-1 sm:flex-[2] bg-[var(--brand-end)] text-white rounded-lg py-2.5 font-semibold hover:opacity-90 transition text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {isExporting ? "Redirecting to Checkout..." : "Pay Securely"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
