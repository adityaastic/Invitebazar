import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock, Sparkles } from "lucide-react";
import { BLOG_POSTS } from "@/lib/constants";

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) {
    return { title: "Article Not Found | InviteBazar" };
  }
  return {
    title: `${post.title} | InviteBazar Blog`,
    description: post.excerpt,
  };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const post = BLOG_POSTS.find((p) => p.slug === slug);
  if (!post) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#f5f5f5] py-10 px-4 sm:px-6 lg:px-8">
      <article className="max-w-3xl mx-auto bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="relative h-64 sm:h-80 bg-gray-900">
          <img
            src="/categories/wedding.jpg"
            alt={post.title}
            className="w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
          <div className="absolute bottom-6 left-6 right-6 text-white">
            <span className="px-3 py-1 rounded-full brand-gradient-bg text-white text-xs font-bold">
              {post.category}
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold mt-2 leading-tight">
              {post.title}
            </h1>
            <div className="flex items-center gap-4 text-xs text-white/80 mt-2">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {post.date}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                4 min read
              </span>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-10 space-y-5 text-gray-700 text-sm sm:text-base leading-relaxed">
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#ff5e62] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Articles
          </Link>

          <p className="font-medium text-gray-900 text-base sm:text-lg">
            {post.excerpt}
          </p>

          {post.content.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}

          <div className="bg-orange-50/70 border border-orange-100 rounded-2xl p-6 mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-[#212121]">
                Ready to Create Your Own Video Invitation?
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                Choose from 210+ handcrafted Full HD templates and customize in 3 simple steps.
              </p>
            </div>
            <Link
              href="/category/all"
              className="px-5 py-3 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow whitespace-nowrap inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              Explore Templates
            </Link>
          </div>
        </div>
      </article>
    </div>
  );
}
