"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  ArrowLeft,
  Instagram,
  Play,
  Pause,
  RotateCcw,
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
import {
  FieldStyleOverride,
  downloadInvitationPNG,
  downloadInvitationVideoWebM,
} from "./exportRenderer";

interface VideoEditorProps {
  template: TemplateItem;
  initialDraftId?: string;
}

const FONT_OPTIONS = [
  "Space Grotesk",
  "Plus Jakarta Sans",
  "Georgia",
  "Times New Roman",
  "Trebuchet MS",
  "Palatino Linotype",
  "Verdana",
];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function VideoEditor({
  template,
  initialDraftId,
}: VideoEditorProps) {
  const router = useRouter();
  const {
    user,
    loggedIn,
    loginWithEmail,
    drafts,
    saveDraft,
    createOrder,
    showToast,
  } = useAppStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Number(template.duration) || 20);
  const [showLiveOverlay, setShowLiveOverlay] = useState(true);
  const [activeSceneIdx, setActiveSceneIdx] = useState<number>(0);

  // Fields & Customization History (Undo/Redo)
  const [fields, setFields] = useState<EditableField[]>([]);
  const [defaultValues, setDefaultValues] = useState<Record<string, string>>({});
  const [values, setValues] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<Record<string, string>[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [styleOverrides, setStyleOverrides] = useState<
    Record<string, FieldStyleOverride>
  >({});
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

  // Load source.json from CloudFront or fallback
  useEffect(() => {
    let cancelled = false;
    async function loadTemplateFields() {
      setLoadingSource(true);
      let rawSource: Record<string, unknown> | null = null;
      const jsonUrl =
        template.s3JsonUrl ||
        `https://d3u6p79xhaw6jk.cloudfront.net/templates/${template._id}/source.json`;

      try {
        const res = await fetch(jsonUrl);
        if (res.ok) {
          rawSource = await res.json();
        }
      } catch {
        // Fallback below
      }

      if (!rawSource) {
        rawSource = buildFallbackTemplateSource(template);
      }

      if (cancelled) return;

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
      setStyleOverrides(initialStyles);
      setHistory([initialVals]);
      setHistoryIdx(0);
      setLoadingSource(false);
    }

    loadTemplateFields();
    return () => {
      cancelled = true;
    };
  }, [template, initialDraftId, drafts]);

  // Persist customization to localStorage
  useEffect(() => {
    if (!template._id || Object.keys(values).length === 0) return;
    try {
      localStorage.setItem(
        `template_preview_${template._id}`,
        JSON.stringify({ formData: values, styleOverrides })
      );
      localStorage.setItem("last_template_id", template._id);
    } catch {}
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
  useEffect(() => {
    if (!isPlaying || scenes.length <= 1) return;
    for (let i = scenes.length - 1; i >= 0; i--) {
      if (currentTime >= scenes[i].time) {
        setActiveSceneIdx(i);
        break;
      }
    }
  }, [currentTime, isPlaying, scenes]);

  const handleFieldChange = (fieldId: string, newVal: string) => {
    setDraftStatus("idle");
    setValues((prev) => {
      const next = { ...prev, [fieldId]: newVal };
      setHistory((h) => {
        const sliced = h.slice(0, historyIdx + 1);
        return [...sliced.slice(-25), next];
      });
      setHistoryIdx((idx) => Math.min(25, idx + 1));
      return next;
    });

    // Switch live preview to the scene containing this field
    const targetField = fields.find((f) => f.id === fieldId);
    if (targetField && typeof targetField.sceneIndex === "number") {
      setActiveSceneIdx(targetField.sceneIndex);
      setShowLiveOverlay(true);
    }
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
    setStyleOverrides({});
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
    setStyleOverrides((prev) => ({
      ...prev,
      [fieldId]: { ...(prev[fieldId] || {}), ...patch },
    }));
  };

  // Video Controls
  const toggleVideoPlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (isPlaying) {
      v.pause();
    } else {
      v.play().catch(() => {
        v.muted = true;
        v.play().catch(() => {});
      });
    }
  };

  const restartVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    v.play().catch(() => {});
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

  // Validate Coupon
  const handleValidateCoupon = () => {
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      setCouponValid(false);
      setCouponDiscount(0);
      setCouponError("");
      return;
    }

    if (code === "WELCOME50" || code === "HALF50") {
      const disc = Math.round(effectivePrice * 0.5);
      setCouponDiscountType("percentage");
      setCouponDiscountValue(50);
      setCouponDiscount(disc);
      setCouponValid(true);
      setCouponError("");
      showToast("Coupon applied! You save 50%", "success");
    } else if (code === "INVITE20" || code === "SAVE20") {
      const disc = Math.round(effectivePrice * 0.2);
      setCouponDiscountType("percentage");
      setCouponDiscountValue(20);
      setCouponDiscount(disc);
      setCouponValid(true);
      setCouponError("");
      showToast("Coupon applied! You save 20%", "success");
    } else if (code === "FLAT100") {
      const disc = Math.min(effectivePrice, 100);
      setCouponDiscountType("amount");
      setCouponDiscountValue(100);
      setCouponDiscount(disc);
      setCouponValid(true);
      setCouponError("");
      showToast("Coupon applied! You save ₹100", "success");
    } else if (code === "FREE100") {
      setCouponDiscountType("percentage");
      setCouponDiscountValue(100);
      setCouponDiscount(effectivePrice);
      setCouponValid(true);
      setCouponError("");
      showToast("Coupon applied! 100% Free Download unlocked", "success");
    } else {
      setCouponValid(false);
      setCouponDiscount(0);
      setCouponError("Invalid or expired coupon code. Try WELCOME50 or INVITE20.");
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
    exportFormat: "video" | "png" = "png"
  ) => {
    const customer = validateCheckoutCustomer();
    if (!customer) return;

    setIsExporting(true);
    try {
      if (!loggedIn) {
        loginWithEmail(customer);
      }

      const renderOpts = {
        templateTitle: template.title,
        thumbnailUrl: template.thumbnailUrl,
        fields,
        values,
        styleOverrides,
      };

      const safeSlug = template.slug || "invitation";
      if (exportFormat === "video") {
        await downloadInvitationVideoWebM(renderOpts, `${safeSlug}-hd.webm`, 3000);
      } else {
        await downloadInvitationPNG(renderOpts, `${safeSlug}-hd.png`);
      }

      const order = createOrder({
        templateId: template._id,
        templateSlug: template.slug,
        templateTitle: template.title,
        thumbnailUrl: template.thumbnailUrl,
        s3VideoUrl: template.s3VideoUrl,
        subtotal: effectivePrice,
        discount: couponValid ? couponDiscount : 0,
        amount: finalAmount,
        couponCode: couponValid ? couponCode.trim().toUpperCase() : undefined,
        customer,
        customization: values,
      });

      setPaymentModalOpen(false);
      showToast("🎉 HD Invitation exported & saved to your Orders!", "success");
      router.push(`/payment/response?order_id=${encodeURIComponent(order._id)}`);
    } catch (e) {
      console.error("Export failed:", e);
      showToast("Export failed. Please try again.", "error");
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

  const renderSupportButton = (gradientId: string, className = "") => (
    <a
      href="https://www.instagram.com/invitemaker.in/"
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-1.5 xs:gap-2 sm:gap-2.5 px-2.5 xs:px-3 sm:px-4 py-1.5 xs:py-2 sm:py-2.5 bg-gray-100 hover:bg-gray-200 rounded-lg shadow-sm transition-colors duration-200 text-gray-700 font-semibold text-xs xs:text-sm ${className}`}
    >
      <span className="relative inline-flex items-center justify-center flex-shrink-0">
        <svg width="0" height="0" style={{ position: "absolute" }}>
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              {INSTAGRAM_GRADIENT_STOPS.map((s) => (
                <stop key={s.offset} offset={s.offset} stopColor={s.stopColor} />
              ))}
            </linearGradient>
          </defs>
        </svg>
        <Instagram
          className="w-4 h-4 xs:w-4.5 xs:h-4.5 sm:w-5 sm:h-5"
          style={{ stroke: `url(#${gradientId})`, fill: "none" }}
        />
      </span>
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

          {/* Progress Steps */}
          <div className="w-full px-2 xs:px-4 sm:px-8 md:px-12 lg:px-20 xl:px-32 relative max-w-full sm:max-w-none mx-auto">
            <div className="flex items-center relative">
              {progressSteps.map((step, idx) => {
                const isComplete = step.status === "complete";
                const isActive = step.status === "active";
                const isUpcoming = step.status === "upcoming";
                const isLast = idx === progressSteps.length - 1;
                const nextStep = progressSteps[idx + 1];

                return (
                  <React.Fragment key={step.label}>
                    <div className="flex flex-col items-center z-20 flex-1 min-w-0 xs:min-w-[32px] sm:min-w-[40px] md:min-w-[60px] lg:min-w-[72px] xl:min-w-[80px] relative">
                      <div
                        className={`w-6 h-6 xs:w-8 xs:h-8 sm:w-12 sm:h-12 md:w-14 md:h-14 lg:w-16 lg:h-16 rounded-full flex items-center justify-center shadow-lg border-[2px] xs:border-[2.5px] sm:border-3 md:border-4 transition-all duration-300 relative z-10 ${
                          isUpcoming
                            ? "border-gray-300 bg-gray-100"
                            : "border-brand-end shadow-brand-glow"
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
                          <Check className="w-2.5 h-2.5 xs:w-3 xs:h-3 sm:w-5 sm:h-5 md:w-6 md:h-6 lg:w-7 lg:h-7 text-white stroke-[2px]" />
                        ) : (
                          <img
                            src="/logo/logoTransparent.png"
                            alt={step.label}
                            width={28}
                            height={28}
                            className="object-contain transition-all duration-300 w-2.5 h-2.5 xs:w-3 xs:h-3 sm:w-5 sm:h-5 md:w-6 md:h-6 lg:w-7 lg:h-7"
                          />
                        )}
                      </div>
                    </div>

                    {!isLast && (
                      <div className="flex-1 relative h-6 sm:h-10 md:h-14 lg:h-16">
                        <div
                          className="absolute left-0 right-0 h-0.5 xs:h-1 sm:h-1 md:h-1.5 lg:h-2 rounded-full shadow-sm transition-all duration-500 z-0"
                          style={{
                            top: "50%",
                            transform: "translateY(-50%)",
                            background:
                              nextStep?.status === "upcoming" && isActive
                                ? "linear-gradient(90deg, var(--brand-start) 0%, var(--brand-end) 50%, #E5E7EB 50%, #E5E7EB 100%)"
                                : nextStep?.status === "upcoming"
                                  ? "#E5E7EB"
                                  : "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                          }}
                        />
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            <div className="flex items-start relative mt-1.5 xs:mt-2 sm:mt-2.5 md:mt-3">
              {progressSteps.map((step, idx) => {
                const isUpcoming = step.status === "upcoming";
                const isLast = idx === progressSteps.length - 1;
                return (
                  <React.Fragment key={`label-${step.label}`}>
                    <div className="flex flex-col items-center flex-1 min-w-0 px-0.5 xs:px-1 sm:px-1.5">
                      <span
                        className={`text-[10px] sm:text-xs md:text-sm lg:text-base font-semibold text-center leading-tight transition-colors duration-300 ${
                          isUpcoming
                            ? "text-gray-400"
                            : "text-[var(--brand-end)] font-bold"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>
                    {!isLast && <div className="flex-1" />}
                  </React.Fragment>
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

            {/* Left Column: 9:16 Video & Live Interactive Preview Container */}
            <div className="w-full lg:w-1/2 xl:w-[48%] flex flex-col items-center px-2">
              {/* Scene Selector Pills */}
              {scenes.length > 1 && (
                <div className="flex items-center gap-1.5 mb-2.5 flex-wrap justify-center">
                  {scenes.map((sc, idx) => (
                    <button
                      key={sc.index}
                      type="button"
                      onClick={() => {
                        setActiveSceneIdx(idx);
                        setShowLiveOverlay(true);
                        if (videoRef.current) {
                          videoRef.current.currentTime = sc.time;
                        }
                      }}
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                        activeSceneIdx === idx && showLiveOverlay
                          ? "text-white shadow-sm"
                          : "bg-muted text-muted-foreground hover:text-foreground"
                      }`}
                      style={
                        activeSceneIdx === idx && showLiveOverlay
                          ? {
                              background:
                                "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                            }
                          : undefined
                      }
                    >
                      Slide {idx + 1}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowLiveOverlay((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition cursor-pointer ${
                      showLiveOverlay
                        ? "border-[var(--brand-end)] text-[var(--brand-end)] bg-orange-50/50"
                        : "border-border text-muted-foreground bg-white"
                    }`}
                  >
                    {showLiveOverlay ? "Live Text: ON" : "Original Video"}
                  </button>
                </div>
              )}

              <div className="relative mx-auto w-full max-w-[320px]">
                <div className="relative rounded-2xl border border-border/60 overflow-hidden aspect-[9/16] bg-black group">
                  {/* Base Video Player */}
                  <video
                    ref={videoRef}
                    src={template.s3VideoUrl}
                    poster={template.thumbnailUrl}
                    playsInline
                    preload="metadata"
                    onClick={toggleVideoPlay}
                    onTimeUpdate={(e) =>
                      setCurrentTime(e.currentTarget.currentTime)
                    }
                    onLoadedMetadata={(e) => {
                      if (e.currentTarget.duration) {
                        setDuration(e.currentTarget.duration);
                      }
                    }}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    className="absolute inset-0 w-full h-full object-cover z-10 cursor-pointer"
                  />

                  {/* Live Customized Text & Photo Overlay Layer */}
                  {showLiveOverlay && (
                    <div
                      onClick={toggleVideoPlay}
                      className="absolute inset-0 z-20 flex flex-col items-center justify-center px-5 py-8 text-center bg-black/45 backdrop-blur-[1px] transition-opacity duration-300 cursor-pointer overflow-hidden"
                    >
                      <div className="w-full h-full border border-amber-300/40 rounded-xl p-3 flex flex-col items-center justify-center gap-2 overflow-hidden">
                        {currentSceneFields.map((f) => {
                          const val = values[f.id] ?? f.value ?? "";
                          const st = styleOverrides[f.id] || {};
                          if (f.type === "image") {
                            if (!val) return null;
                            return (
                              <div
                                key={f.id}
                                className="w-24 h-24 rounded-xl overflow-hidden border-2 border-amber-300 shadow-md my-1 shrink-0"
                              >
                                <img
                                  src={val}
                                  alt={f.label}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            );
                          }
                          if (!val.trim()) return null;
                          const isPrimaryName =
                            /couple|name|bride|groom|celebrant|host|title/i.test(
                              f.elementName
                            );
                          return (
                            <p
                              key={f.id}
                              style={{
                                fontFamily:
                                  st.fontFamily ||
                                  f.fontFamily ||
                                  "var(--font-header)",
                                color:
                                  st.color ||
                                  (isPrimaryName
                                    ? "#fde047"
                                    : f.fillColor || "#ffffff"),
                                fontSize: `${
                                  (isPrimaryName ? 1.15 : 0.78) *
                                  (st.fontSizeScale || 1)
                                }rem`,
                                fontWeight: st.bold
                                  ? 700
                                  : isPrimaryName
                                    ? 700
                                    : 500,
                                fontStyle: st.italic ? "italic" : "normal",
                                textAlign: st.align || "center",
                                textShadow: "0 2px 8px rgba(0,0,0,0.85)",
                                whiteSpace: "pre-line",
                              }}
                              className="w-full leading-snug break-words"
                            >
                              {val}
                            </p>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Watermark Overlays on Desktop */}
                  <img
                    src="/logo/watermark2.png"
                    alt="Invite Maker watermark"
                    className="hidden lg:block absolute inset-0 z-30 w-full h-full object-cover opacity-25 pointer-events-none select-none"
                  />
                  <img
                    src="/logo/watermark.png"
                    alt="Invite Maker watermark"
                    width={70}
                    height={23}
                    className="hidden lg:block absolute top-1 right-1 z-30 opacity-80 pointer-events-none select-none"
                  />

                  {/* Low Quality Preview Badge */}
                  <div className="absolute bottom-14 left-4 z-30 px-3 py-1 rounded-full bg-black/70 text-[10px] uppercase tracking-[0.3em] text-white pointer-events-none">
                    Preview: low quality
                  </div>

                  {/* Video Player Controls Bar */}
                  <div className="absolute bottom-0 left-0 right-0 z-40 px-4 py-3 flex items-center gap-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
                    <button
                      type="button"
                      onClick={toggleVideoPlay}
                      aria-label={isPlaying ? "Pause preview" : "Play preview"}
                      className="text-white drop-shadow-md hover:text-white/80 transition-colors cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause size={20} fill="currentColor" />
                      ) : (
                        <Play size={20} fill="currentColor" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={restartVideo}
                      aria-label="Restart preview"
                      className="text-white drop-shadow-md hover:text-white/80 transition-colors cursor-pointer"
                    >
                      <RotateCcw size={18} />
                    </button>
                    <div className="text-white text-xs font-medium min-w-[35px] drop-shadow-md">
                      {formatSeconds(currentTime)}
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={duration || 20}
                      step={0.1}
                      value={currentTime}
                      onChange={(e) => {
                        const t = Number(e.target.value);
                        setCurrentTime(t);
                        if (videoRef.current) {
                          videoRef.current.currentTime = t;
                        }
                      }}
                      aria-label="Seek video timeline"
                      className="flex-1 h-1 bg-white/30 rounded-full appearance-none cursor-pointer accent-blue-500"
                    />
                  </div>
                </div>
              </div>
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
                      href="https://www.instagram.com/invitemaker.in/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#dc2743] underline underline-offset-2"
                    >
                      <Instagram className="w-3.5 h-3.5" />
                      DM us on Instagram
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
                {renderSupportButton("instagramGradientDesktop")}
              </div>

              {/* Editor Quick Toolbar: Undo / Redo / Add Text / Reset */}
              <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyIdx <= 0}
                    title="Undo"
                    aria-label="Undo"
                    className="p-1.5 rounded-lg border border-border bg-white hover:bg-muted disabled:opacity-40 transition cursor-pointer"
                  >
                    <Undo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyIdx >= history.length - 1}
                    title="Redo"
                    aria-label="Redo"
                    className="p-1.5 rounded-lg border border-border bg-white hover:bg-muted disabled:opacity-40 transition cursor-pointer"
                  >
                    <Redo2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCustomField}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-white hover:bg-muted text-xs font-medium transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[var(--brand-end)]" />
                    Add Text
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetDefaults}
                  className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer"
                >
                  Reset Defaults
                </button>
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
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActiveStyleFieldId(
                                      isStyleOpen ? null : field.id
                                    )
                                  }
                                  title="Format text style"
                                  aria-label={`Format ${field.label}`}
                                  className={`p-1 rounded hover:bg-black/5 transition cursor-pointer ${
                                    isStyleOpen
                                      ? "text-[var(--brand-end)] bg-orange-100/60"
                                      : "text-muted-foreground"
                                  }`}
                                >
                                  <Type className="w-3.5 h-3.5" />
                                </button>
                                {isCustomField && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleDeleteCustomField(field.id)
                                    }
                                    title="Delete custom field"
                                    aria-label={`Delete ${field.label}`}
                                    className="p-1 rounded text-red-500 hover:bg-red-50 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Optional Per-Field Formatting Bar */}
                            {isStyleOpen && (
                              <div className="mb-1.5 p-2 rounded-xl bg-white border border-border/80 flex flex-wrap items-center gap-2 text-xs">
                                <select
                                  value={st.fontFamily || "Space Grotesk"}
                                  onChange={(e) =>
                                    updateFieldStyle(field.id, {
                                      fontFamily: e.target.value,
                                    })
                                  }
                                  aria-label="Font family"
                                  className="border border-border rounded px-2 py-1 text-xs bg-background"
                                >
                                  {FONT_OPTIONS.map((fName) => (
                                    <option key={fName} value={fName}>
                                      {fName}
                                    </option>
                                  ))}
                                </select>

                                <input
                                  type="color"
                                  value={st.color || "#ffffff"}
                                  onChange={(e) =>
                                    updateFieldStyle(field.id, {
                                      color: e.target.value,
                                    })
                                  }
                                  title="Text color"
                                  aria-label="Text color"
                                  className="w-6 h-6 rounded border border-border cursor-pointer"
                                />

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFieldStyle(field.id, {
                                      bold: !st.bold,
                                    })
                                  }
                                  className={`p-1 rounded border ${
                                    st.bold
                                      ? "bg-[var(--brand-end)] text-white border-transparent"
                                      : "border-border"
                                  }`}
                                  title="Bold"
                                >
                                  <Bold className="w-3 h-3" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    updateFieldStyle(field.id, {
                                      italic: !st.italic,
                                    })
                                  }
                                  className={`p-1 rounded border ${
                                    st.italic
                                      ? "bg-[var(--brand-end)] text-white border-transparent"
                                      : "border-border"
                                  }`}
                                  title="Italic"
                                >
                                  <Italic className="w-3 h-3" />
                                </button>

                                <div className="flex items-center border border-border rounded overflow-hidden">
                                  {(["left", "center", "right"] as const).map(
                                    (al) => (
                                      <button
                                        key={al}
                                        type="button"
                                        onClick={() =>
                                          updateFieldStyle(field.id, {
                                            align: al,
                                          })
                                        }
                                        className={`p-1 ${
                                          (st.align || "center") === al
                                            ? "bg-muted font-bold"
                                            : ""
                                        }`}
                                        title={`Align ${al}`}
                                      >
                                        {al === "left" ? (
                                          <AlignLeft className="w-3 h-3" />
                                        ) : al === "center" ? (
                                          <AlignCenter className="w-3 h-3" />
                                        ) : (
                                          <AlignRight className="w-3 h-3" />
                                        )}
                                      </button>
                                    )
                                  )}
                                </div>
                              </div>
                            )}

                            <textarea
                              id={`field-${field.id}`}
                              value={val}
                              onChange={(e) =>
                                handleFieldChange(field.id, e.target.value)
                              }
                              onFocus={() => {
                                if (typeof field.sceneIndex === "number") {
                                  setActiveSceneIdx(field.sceneIndex);
                                  setShowLiveOverlay(true);
                                }
                              }}
                              rows={val.includes("\n") ? 2 : 1}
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
                            window.scrollTo({ top: 0, behavior: "smooth" });
                            setTimeout(() => {
                              videoRef.current?.play().catch(() => {});
                            }, 400);
                          }}
                          className="text-sm ml-2 font-medium text-[var(--brand-end)] underline underline-offset-4 hover:text-[var(--brand-start)] transition-colors duration-200 cursor-pointer"
                        >
                          Preview your video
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
        onClose={() =>
          setCropModalState((prev) => ({ ...prev, isOpen: false }))
        }
        onCropComplete={(croppedUrl) => {
          handleFieldChange(cropModalState.fieldId, croppedUrl);
          showToast("Photo cropped and applied to preview!", "success");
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
                onClick={() => handleCompleteOrderAndExport("png")}
                disabled={isExporting}
                className="flex-1 border border-[var(--brand-end)] text-[var(--brand-end)] bg-orange-50/40 rounded-lg py-2.5 font-semibold text-sm sm:text-base hover:bg-orange-50 transition cursor-pointer"
              >
                {isExporting ? "Rendering..." : "Export HD Image (PNG)"}
              </button>
              <button
                type="button"
                onClick={() => handleCompleteOrderAndExport("video")}
                disabled={isExporting}
                className="flex-1 sm:flex-[1.5] bg-[var(--brand-end)] text-white rounded-lg py-2.5 font-semibold hover:opacity-90 transition text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {isExporting ? "Processing..." : "Pay & Download HD Video"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
