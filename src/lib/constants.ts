import { r2ImageUrl } from "./media";

export interface SubcategoryItem {
  _id: string;
  name: string;
}

export interface CategoryItem {
  _id: string;
  name: string;
  slug: string;
  subcategories: SubcategoryItem[];
  seo?: {
    metaTitle: string;
    metaDescription: string;
  };
}

export interface TemplateCategoryRef {
  categoryId: string;
  categoryName?: string;
  subcategories: (SubcategoryItem | string)[];
}

export interface TemplateItem {
  _id: string;
  creatomateTemplateId: string;
  title: string;
  description: string;
  category: TemplateCategoryRef[];
  price: number;
  discountPrice?: number;
  keywords: string[];
  thumbnailUrl: string;
  status: string;
  previewUrl: string | null;
  createdAt: string;
  updatedAt: string;
  s3VideoUrl: string;
  s3JsonUrl?: string;
  s3HDVideoUrl?: string;
  duration: string;
  functionCount?: string;
  functions?: string[];
  isBestSeller?: boolean;
  slug: string;
}

export const HOMEPAGE_CATEGORY_ROWS = [
  { title: "Wedding Invitation Video", categoryName: "Wedding", slug: "wedding" },
  { title: "Baby Invitation Video", categoryName: "Baby", slug: "baby" },
  { title: "Ganpati Bappa Invitation Video", categoryName: "Ganpati Bappa", slug: "ganpati-bappa" },
  { title: "Engagement Invitation Video", categoryName: "Engagement", slug: "engagement" },
  { title: "Half Saree Ceremony Video", categoryName: "Half Saree Ceremony", slug: "half-saree-ceremony" },
  { title: "Birthday Invitation Video", categoryName: "Birthday Invitation", slug: "birthday" },
  { title: "Anniversary Invitation Video", categoryName: "Anniversary Invitation", slug: "anniversary" },
  { title: "House Warming Invitation Video", categoryName: "House Warming", slug: "house-warming" },
  { title: "Religious Invitation Video", categoryName: "Religious", slug: "religious" },
  { title: "Mata ki Chowki Video", categoryName: "Mata ki Chowki", slug: "mata-ki-chowki" },
  { title: "Janmashtami Invitation Video", categoryName: "Janmashtami", slug: "janmashtami" },
  { title: "Lohri Ceremony Video", categoryName: "Lohri Ceremony", slug: "lohri-ceremony" },
];

export const POPULAR_CATEGORIES_GRID = [
  {
    id: 1,
    title: "Wedding",
    categoryName: "Wedding",
    slug: "wedding",
    bgColor: "bg-pink-200",
    image: r2ImageUrl("/categories/wedding.jpg"),
  },
  {
    id: 2,
    title: "Birthday",
    categoryName: "Birthday Invitation",
    slug: "birthday",
    bgColor: "bg-pink-200",
    image: r2ImageUrl("/categories/birthday.jpg"),
  },
  {
    id: 3,
    title: "Baby",
    categoryName: "Baby",
    slug: "baby",
    bgColor: "bg-pink-100",
    image: r2ImageUrl("/categories/baby-kids.jpg"),
  },
  {
    id: 4,
    title: "Engagement",
    categoryName: "Engagement",
    slug: "engagement",
    bgColor: "bg-yellow-100",
    image: r2ImageUrl("/categories/house-warming.jpg"),
  },
];

export const WEDDING_FUNCTIONS_LIST = [
  "Wedding",
  "Reception",
  "Haldi",
  "Baraat",
  "Mehendi",
  "Sangeet",
  "Other Functions",
];

export const FUNCTION_COUNT_OPTIONS = ["1", "2", "3", "4", "5+"];

export const KEYWORD_PILL_COLORS = [
  "bg-blue-500 hover:bg-blue-600",
  "bg-purple-500 hover:bg-purple-600",
  "bg-pink-500 hover:bg-pink-600",
  "bg-indigo-500 hover:bg-indigo-600",
  "bg-green-500 hover:bg-green-600",
  "bg-yellow-500 hover:bg-yellow-600",
  "bg-red-500 hover:bg-red-600",
  "bg-teal-500 hover:bg-teal-600",
  "bg-orange-500 hover:bg-orange-600",
  "bg-cyan-500 hover:bg-cyan-600",
];

export const FAQ_ITEMS = [
  {
    question: "What is InviteBazar and how does it work?",
    answer:
      "InviteBazar is an instant online video invitation maker. Simply browse our collection, choose your favorite template, customize your names, dates, and event details with a live preview, and download your Full HD watermark-free video right after payment.",
  },
  {
    question: "Can I edit my video invitation before paying?",
    answer:
      "Yes! With our 'Edit First, Pay Later' editor, you can customize every line of text, upload photos, and preview the full video completely free. You only pay when you are 100% satisfied with your invitation.",
  },
  {
    question: "Are the final invitations Full HD quality without watermark?",
    answer:
      "Yes! Once you complete payment, your final invitation is rendered in crisp Full HD (1080×1920 vertical 9:16 MP4) with crystal-clear audio and zero watermarks — ready to share directly on WhatsApp and Instagram.",
  },
  {
    question: "How long does it take to receive my HD video after payment?",
    answer:
      "Your HD video begins rendering automatically right after payment and is usually ready to download within 2 to 5 minutes directly from your Orders page.",
  },
  {
    question: "Can I change the background song or music in the video?",
    answer:
      "Yes! Song changes are completely FREE after purchase. Just message us on WhatsApp at +91 87370 29643 with your order details and preferred song, and our team will update the audio for you at no extra cost.",
  },
  {
    question: "Can I remove unwanted functions or rearrange slides?",
    answer:
      "Absolutely! You can choose templates with 1, 2, 3, 4, or 5+ functions. Removing any extra function slides or rearranging the function order is included FREE after purchase — simply message our WhatsApp support (+91 87370 29643).",
  },
  {
    question: "Do I need any video editing or design skills?",
    answer:
      "Not at all! All animations, transitions, royal typography, and music are pre-designed. Just fill out the simple text fields in the editor and watch your invitation update automatically.",
  },
  {
    question: "Can I save my draft and finish editing later?",
    answer:
      "Yes! Click 'Save Draft' in the editor to save your details to your account so you can come back and complete your invitation anytime from the Drafts section.",
  },
  {
    question: "What if I spot a typo or need changes after downloading?",
    answer:
      "Please double-check all names, dates, and spellings in the live preview before purchasing. If you still need edits after delivery, message our WhatsApp support team at +91 87370 29643 and we'll be happy to help you re-export.",
  },
];

export const PURCHASE_INCLUDES = [
  "Song change",
  "Remove unwanted slides",
  "Rearrange function order",
];

export const INSTAGRAM_GRADIENT_STOPS = [
  { offset: "0%", stopColor: "#f09433" },
  { offset: "25%", stopColor: "#e6683c" },
  { offset: "50%", stopColor: "#dc2743" },
  { offset: "75%", stopColor: "#cc2366" },
  { offset: "100%", stopColor: "#bc1888" },
];

export const POPULAR_SEARCH_LINKS = [
  { label: "Wedding Video Invitation", href: "/category/wedding" },
  { label: "Save the Date Video", href: "/category/wedding?subcategory=Save%20The%20Date" },
  { label: "Punjabi Wedding Invite", href: "/category/wedding" },
  { label: "South Indian Wedding Video", href: "/category/wedding" },
  { label: "Engagement Invitation Video", href: "/category/engagement" },
  { label: "Birthday Invitation Video", href: "/category/birthday" },
  { label: "Baby Shower Invitation", href: "/category/baby?subcategory=Baby%20Shower" },
  { label: "Naming Ceremony Invite", href: "/category/baby?subcategory=Naming%20Ceremony" },
  { label: "House Warming / Griha Pravesh", href: "/category/house-warming" },
  { label: "Anniversary Video Invite", href: "/category/anniversary" },
  { label: "Ganpati Bappa Invitation", href: "/category/ganpati-bappa" },
  { label: "Half Saree Ceremony Video", href: "/category/half-saree-ceremony" },
  { label: "Jain Parna Invitation", href: "/category/religious?subcategory=Jain%20Invitation" },
  { label: "Mata ki Chowki Invite", href: "/category/mata-ki-chowki" },
  { label: "Satyanarayan Katha Invite", href: "/category/satyanarayan-katha" },
  { label: "Shop Inauguration Video", href: "/category/inauguration" },
];

export const FESTIVAL_BUNDLES_DATA = [
  {
    slug: "general-business-bundle-2",
    title: "General Business Bundle 2.0",
    subtitle: "Complete year-round branded festival graphics for any business",
    price: 499,
    originalPrice: 1499,
    postsCount: "55+ branded festival posts",
    accentColor: "#ff5e62",
    badge: "Most Popular",
    features: [
      "55+ branded festival posts",
      "Your business name, logo, phone number, brand color, location, CTA and social media handle added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Diwali", "Holi", "Ganesh Chaturthi", "Navratri", "Eid", "Christmas", "Independence Day", "New Year"],
  },
  {
    slug: "cafe-business-bundle",
    title: "Cafe Business Bundle",
    subtitle: "Tailored festival greetings for cafes, restaurants & food brands",
    price: 399,
    originalPrice: 999,
    postsCount: "55+ branded festival posts",
    accentColor: "#d97706",
    badge: "F&B Special",
    features: [
      "55+ branded festival posts",
      "Your business name, logo & phone number added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Diwali Feast", "Holi Treats", "Independence Day", "Navratri", "Christmas", "New Year Party"],
  },
  {
    slug: "salon-business-bundle",
    title: "Salon Business Bundle",
    subtitle: "Festive glow & beauty themed posts for salons, spas & makeup studios",
    price: 399,
    originalPrice: 999,
    postsCount: "55+ branded festival posts",
    accentColor: "#db2777",
    badge: "Beauty & Spa",
    features: [
      "55+ branded festival posts",
      "Your business name, logo & phone number added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Karwa Chauth", "Diwali Glow", "Teej", "Navratri", "Raksha Bandhan", "New Year"],
  },
  {
    slug: "textile-business-bundle",
    title: "Textile Business Bundle",
    subtitle: "Traditional & ethnic wear festival creatives for boutiques & clothing stores",
    price: 399,
    originalPrice: 999,
    postsCount: "55+ branded festival posts",
    accentColor: "#7c3aed",
    badge: "Apparel & Saree",
    features: [
      "55+ branded festival posts",
      "Your business name, logo & phone number added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Wedding Season", "Diwali Collection", "Navratri", "Eid", "Makar Sankranti", "Rakhi"],
  },
  {
    slug: "jewellery-business-bundle-1",
    title: "Jewellery Business Bundle",
    subtitle: "Royal gold & diamond themed festival wishes for jewellers",
    price: 449,
    originalPrice: 1199,
    postsCount: "55+ branded festival posts",
    accentColor: "#b45309",
    badge: "Luxury Edition",
    features: [
      "55+ branded festival posts",
      "Your business name, logo & phone number added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Dhanteras", "Akshaya Tritiya", "Diwali", "Gudi Padwa", "Karwa Chauth", "Navratri"],
  },
  {
    slug: "general-business-bundle",
    title: "General Business Bundle",
    subtitle: "Classic festival post pack for shops, agencies, clinics & local brands",
    price: 299,
    originalPrice: 799,
    postsCount: "55+ branded festival posts",
    accentColor: "#2563eb",
    badge: "Value Pack",
    features: [
      "55+ branded festival posts",
      "Your business name, logo & phone number added automatically",
      "Ready to share on WhatsApp & Instagram",
      "One-time payment, no subscription",
    ],
    sampleFestivals: ["Diwali", "Holi", "Ganeshotsav", "Republic Day", "Independence Day", "New Year"],
  },
];

export const BLOG_POSTS = [
  {
    slug: "best-save-the-date-wedding-invitation-ideas-for-couples",
    title: "Best Save the Date Wedding Invitation Ideas for Couples",
    date: "05 Oct 2026 IST",
    featured: true,
    category: "Wedding",
    excerpt:
      "Planning your wedding? Discover the most memorable Save the Date video invitation themes — from royal palace animations and illustrated couple stories to minimal modern countdowns.",
    content: [
      "Your Save the Date is the very first glimpse guests get of your wedding celebration. Unlike traditional paper notices, an animated Save the Date video sets the mood with music, motion, and personality.",
      "1. Royal Caricature & Illustrated Storylines: Couples love custom-style animated avatars surrounded by marigolds, palace arches, or beach sunsets.",
      "2. Minimalist Photo Reel: Highlight your pre-wedding shoot with a clean, vertical 9:16 video layout designed specifically for WhatsApp and Instagram Stories.",
      "3. Multi-Language Cultural Themes: Whether it's an Anand Karaj in Punjab, a South Indian Muhurtham, or a Marwari royal wedding, adding a traditional shloka or greeting line makes families feel warmly welcomed.",
      "With InviteBazar, you can pick any Save the Date template, type in your names and wedding date, preview the animation live in your browser, and download the Full HD MP4 in minutes.",
    ],
  },
  {
    slug: "digital-invitations-vs-printed-cards-which-saves-more-money-in-2026",
    title: "Digital Invitations vs Printed Cards: Which Saves More Money in 2026?",
    date: "05 Oct 2026 IST",
    featured: false,
    category: "Guides",
    excerpt:
      "Compare the real cost, delivery speed, and guest convenience of traditional printed wedding cards versus Full HD WhatsApp video invitations.",
    content: [
      "Printing 300 to 500 physical wedding cards, plus envelopes and courier charges, easily costs ₹25,000 to ₹75,000+. By comparison, a premium HD video invitation on InviteBazar costs between ₹299 and ₹899 once — and can be shared with unlimited guests on WhatsApp.",
      "Beyond cost savings, digital video invitations include music, multiple ceremony slides (Haldi, Mehendi, Sangeet, Wedding, Reception), and instant delivery across the globe.",
    ],
  },
  {
    slug: "how-to-create-a-professional-invitation-video-without-design-skills",
    title: "How to Create a Professional Invitation Video Without Design Skills",
    date: "29 Sept 2026 IST",
    featured: false,
    category: "Tutorials",
    excerpt:
      "Learn how to customize a studio-quality 1080p video invitation in 3 simple steps using InviteBazar's browser-based live preview editor.",
    content: [
      "You don't need After Effects, Premiere Pro, or Canva skills to make a cinematic event video. InviteBazar handles all keyframe animations, particle effects, and typography automatically.",
      "Step 1: Pick a template from Wedding, Engagement, Birthday, Baby Shower, or House Warming.",
      "Step 2: Enter your event details and upload photos in the side panel while watching the live preview update.",
      "Step 3: Download your watermark-free Full HD video and share directly on WhatsApp.",
    ],
  },
  {
    slug: "best-invitation-card-ideas-for-every-occasion",
    title: "Best Invitation Card Ideas for Every Occasion",
    date: "28 Sept 2026 IST",
    featured: false,
    category: "Inspiration",
    excerpt:
      "From Naming Ceremonies and Griha Pravesh to 1st Birthdays and Silver Jubilee Anniversaries, explore theme ideas for every family milestone.",
    content: [
      "Every Indian family celebration has its own visual traditions — lotus motifs for Baby Showers, Kalash and Toran for Griha Pravesh, and festive lights for Ganpati Bappa Aagman.",
      "Browse our 18+ specialized categories to find templates crafted specifically for your ceremony.",
    ],
  },
  {
    slug: "how-to-write-a-perfect-wedding-invitation-message",
    title: "How to Write a Perfect Wedding Invitation Message",
    date: "28 Sept 2026 IST",
    featured: false,
    category: "Wedding",
    excerpt:
      "Ready-to-use wording templates for Hindu, Sikh, Christian, and Jain wedding invitations, including parent blessings and RSVP lines.",
    content: [
      "Struggling with the exact lines for your wedding video? Keep each slide concise so guests can read comfortably while watching the animation.",
      "Include: 1) Invocation / Mantra, 2) Parents' names & blessings, 3) Couple names, 4) Function dates, times, and venues, and 5) Warm RSVP family names.",
    ],
  },
  {
    slug: "5-ganpati-bappa-invitation-message-ideas-for-family-friends",
    title: "5 Ganpati Bappa Invitation Message Ideas for Family & Friends",
    date: "23 Sept 2026 IST",
    featured: false,
    category: "Religious",
    excerpt:
      "Warm and devotional wording ideas for Ganesh Chaturthi Aagman, Darshan, Aarti, and Visarjan invitations.",
    content: [
      "Ganeshotsav brings friends, neighbours, and relatives together for darshan and aarti. Share a vibrant animated Ganpati Bappa video card with your home address and aarti timings.",
    ],
  },
  {
    slug: "wedding-invitation-video-vs-whatsapp-wedding-card-which-one-should-you-choose",
    title: "Wedding Invitation Video vs WhatsApp Wedding Card: Which One Should You Choose?",
    date: "22 Sept 2026 IST",
    featured: false,
    category: "Wedding",
    excerpt:
      "Why 9:16 vertical video invitations get 4x more engagement from guests than static image forwards.",
    content: [
      "A vertical 9:16 HD video fills the entire phone screen on WhatsApp and Instagram, combining traditional music with multi-function schedules in a single 30–60 second story.",
    ],
  },
  {
    slug: "how-to-personalize-a-house-warming-invitation-video-in-minutes",
    title: "How to Personalize a House Warming Invitation Video in Minutes",
    date: "10 Aug 2026 IST",
    featured: false,
    category: "House Warming",
    excerpt:
      "Step-by-step guide to creating a Griha Pravesh and Vastu Puja video invite with your new home address and Satyanarayan Katha timings.",
    content: [
      "Moving into a new home is a proud milestone. Customize a Griha Pravesh template with your family name, Vastu Puja muhurat, lunch timing, and full address in under 3 minutes.",
    ],
  },
];
