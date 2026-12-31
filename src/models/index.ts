import mongoose, { Schema, type Model, type Document } from "mongoose";

/* -------------------------------------------------------------------------- */
/* 1. User                                                                    */
/* -------------------------------------------------------------------------- */
export interface IUserDoc extends Document {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: "user" | "admin";
  lastLoginAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUserDoc>(
  {
    uid: { type: String, required: true, unique: true, index: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    firstName: { type: String, required: true, trim: true },
    lastName: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "users" }
);

/* -------------------------------------------------------------------------- */
/* 2. Draft                                                                   */
/* -------------------------------------------------------------------------- */
export interface IDraftDoc extends Document {
  draftId: string;
  userEmail: string;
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
  createdAt: Date;
  updatedAt: Date;
}

const DraftSchema = new Schema<IDraftDoc>(
  {
    draftId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    templateId: { type: String, required: true, index: true },
    templateSlug: { type: String, required: true },
    templateTitle: { type: String, required: true },
    thumbnailUrl: { type: String, default: "" },
    price: { type: Number, required: true, default: 0 },
    discountPrice: { type: Number },
    customization: { type: Schema.Types.Mixed, default: {} },
    styleOverrides: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, collection: "drafts" }
);
DraftSchema.index({ userEmail: 1, updatedAt: -1 });
DraftSchema.index({ userEmail: 1, draftId: 1 }, { unique: true });

/* -------------------------------------------------------------------------- */
/* 3. Order                                                                   */
/* -------------------------------------------------------------------------- */
export interface IOrderDoc extends Document {
  orderId: string;
  itemType: "template" | "bundle";
  templateId: string;
  templateSlug: string;
  templateTitle: string;
  thumbnailUrl: string;
  s3VideoUrl: string;
  exportFormat: "video" | "png";
  currency: "INR";
  subtotalInr: number;
  discountInr: number;
  amountInr: number;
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
  status: "pending" | "paid" | "failed" | "cancelled" | "refunded";
  dodoSessionId?: string;
  dodoPaymentId?: string;
  dodoCustomerId?: string;
  dodoProductId?: string;
  exportedVideoUrl?: string;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OrderSchema = new Schema<IOrderDoc>(
  {
    orderId: { type: String, required: true, unique: true, index: true },
    itemType: { type: String, enum: ["template", "bundle"], default: "template" },
    templateId: { type: String, required: true },
    templateSlug: { type: String, required: true },
    templateTitle: { type: String, required: true },
    thumbnailUrl: { type: String, default: "" },
    s3VideoUrl: { type: String, default: "" },
    exportFormat: { type: String, enum: ["video", "png"], default: "video" },
    currency: { type: String, default: "INR" },
    subtotalInr: { type: Number, required: true },
    discountInr: { type: Number, default: 0 },
    amountInr: { type: Number, required: true },
    couponCode: { type: String },
    customer: {
      firstName: { type: String, required: true },
      lastName: { type: String, default: "" },
      email: { type: String, required: true, lowercase: true, trim: true, index: true },
      phone: { type: String, default: "" },
    },
    customization: { type: Schema.Types.Mixed, default: {} },
    styleOverrides: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "refunded"],
      default: "pending",
      index: true,
    },
    dodoSessionId: { type: String, index: true },
    dodoPaymentId: { type: String, index: true },
    dodoCustomerId: { type: String },
    dodoProductId: { type: String },
    exportedVideoUrl: { type: String },
    paidAt: { type: Date },
  },
  { timestamps: true, collection: "orders" }
);
OrderSchema.index({ "customer.email": 1, status: 1, createdAt: -1 });

/* -------------------------------------------------------------------------- */
/* 4. WebhookEvent (idempotency guard for Dodo webhooks)                      */
/* -------------------------------------------------------------------------- */
export interface IWebhookEventDoc extends Document {
  webhookId: string;
  eventType: string;
  processedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEventDoc>(
  {
    webhookId: { type: String, required: true, unique: true, index: true },
    eventType: { type: String, required: true },
    processedAt: { type: Date, default: Date.now },
  },
  { collection: "webhook_events" }
);
// Auto-expire idempotency records after 90 days so collection size stays bounded
WebhookEventSchema.index(
  { processedAt: 1 },
  { expireAfterSeconds: 60 * 60 * 24 * 90 }
);

/* -------------------------------------------------------------------------- */
/* 5. Coupon (dynamic promo codes manageable from Admin Panel)                */
/* -------------------------------------------------------------------------- */
export interface ICouponDoc extends Document {
  code: string;
  type: "percentage" | "flat";
  value: number;
  active: boolean;
  minOrderInr?: number;
  maxUses?: number;
  usedCount: number;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICouponDoc>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    type: { type: String, enum: ["percentage", "flat"], required: true },
    value: { type: Number, required: true, min: 1 },
    active: { type: Boolean, default: true, index: true },
    minOrderInr: { type: Number, default: 0 },
    maxUses: { type: Number },
    usedCount: { type: Number, default: 0 },
    expiresAt: { type: Date },
  },
  { timestamps: true, collection: "coupons" }
);

/* -------------------------------------------------------------------------- */
/* 6. Inquiry (contact form submissions)                                      */
/* -------------------------------------------------------------------------- */
export interface IInquiryDoc extends Document {
  ticketId: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: "new" | "replied" | "closed";
  createdAt: Date;
  updatedAt: Date;
}

const InquirySchema = new Schema<IInquiryDoc>(
  {
    ticketId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    phone: { type: String, default: "" },
    subject: { type: String, default: "General Inquiry" },
    message: { type: String, required: true },
    status: { type: String, enum: ["new", "replied", "closed"], default: "new" },
  },
  { timestamps: true, collection: "inquiries" }
);
InquirySchema.index({ status: 1, createdAt: -1 });

/* -------------------------------------------------------------------------- */
/* 7. Template (catalog seeded into MongoDB for live Admin Panel updates)     */
/* -------------------------------------------------------------------------- */
export interface ITemplateDoc extends Document {
  templateId: string;
  creatomateTemplateId?: string;
  title: string;
  slug: string;
  description: string;
  category: unknown[];
  price: number;
  discountPrice?: number;
  keywords: string[];
  thumbnailUrl: string;
  status: string;
  previewUrl?: string | null;
  s3VideoUrl: string;
  s3JsonUrl?: string;
  s3HDVideoUrl?: string;
  duration: string;
  functionCount?: string;
  functions?: string[];
  isBestSeller: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const TemplateSchema = new Schema<ITemplateDoc>(
  {
    templateId: { type: String, required: true, unique: true, index: true },
    creatomateTemplateId: { type: String },
    title: { type: String, required: true },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: "" },
    category: { type: Schema.Types.Mixed, default: [] },
    price: { type: Number, required: true },
    discountPrice: { type: Number },
    keywords: { type: [String], default: [] },
    thumbnailUrl: { type: String, default: "" },
    status: { type: String, default: "published", index: true },
    previewUrl: { type: String, default: null },
    s3VideoUrl: { type: String, default: "" },
    s3JsonUrl: { type: String },
    s3HDVideoUrl: { type: String },
    duration: { type: String, default: "25" },
    functionCount: { type: String },
    functions: { type: [String], default: [] },
    isBestSeller: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, collection: "templates" }
);
TemplateSchema.index({ status: 1, isBestSeller: -1, createdAt: -1 });

export const UserModel: Model<IUserDoc> =
  (mongoose.models.User as Model<IUserDoc>) || mongoose.model<IUserDoc>("User", UserSchema);

export const DraftModel: Model<IDraftDoc> =
  (mongoose.models.Draft as Model<IDraftDoc>) || mongoose.model<IDraftDoc>("Draft", DraftSchema);

export const OrderModel: Model<IOrderDoc> =
  (mongoose.models.Order as Model<IOrderDoc>) || mongoose.model<IOrderDoc>("Order", OrderSchema);

export const WebhookEventModel: Model<IWebhookEventDoc> =
  (mongoose.models.WebhookEvent as Model<IWebhookEventDoc>) ||
  mongoose.model<IWebhookEventDoc>("WebhookEvent", WebhookEventSchema);

export const CouponModel: Model<ICouponDoc> =
  (mongoose.models.Coupon as Model<ICouponDoc>) ||
  mongoose.model<ICouponDoc>("Coupon", CouponSchema);

export const InquiryModel: Model<IInquiryDoc> =
  (mongoose.models.Inquiry as Model<IInquiryDoc>) ||
  mongoose.model<IInquiryDoc>("Inquiry", InquirySchema);

/* -------------------------------------------------------------------------- */
/* 8. OtpChallengeState (persistent single-use & attempt tracking for OTPs)   */
/* -------------------------------------------------------------------------- */
export interface IOtpChallengeStateDoc extends Document {
  nonce: string;
  attempts: number;
  consumed: boolean;
  expiresAt: Date;
}

const OtpChallengeStateSchema = new Schema<IOtpChallengeStateDoc>(
  {
    nonce: { type: String, required: true, unique: true, index: true },
    attempts: { type: Number, default: 0 },
    consumed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true },
  },
  { collection: "otp_challenges" }
);
OtpChallengeStateSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const TemplateModel: Model<ITemplateDoc> =
  (mongoose.models.Template as Model<ITemplateDoc>) ||
  mongoose.model<ITemplateDoc>("Template", TemplateSchema);

export const OtpChallengeStateModel: Model<IOtpChallengeStateDoc> =
  (mongoose.models.OtpChallengeState as Model<IOtpChallengeStateDoc>) ||
  mongoose.model<IOtpChallengeStateDoc>("OtpChallengeState", OtpChallengeStateSchema);
