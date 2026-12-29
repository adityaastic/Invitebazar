import React from "react";
import Link from "next/link";
import { Calendar, Clock, ArrowRight, BookOpen } from "lucide-react";
import { BLOG_POSTS } from "@/lib/constants";
import { r2ImageUrl } from "@/lib/media";

const BLOG_IMAGES = [
  r2ImageUrl("/categories/wedding.jpg"),
  r2ImageUrl("/categories/birthday.jpg"),
  r2ImageUrl("/categories/baby-kids.jpg"),
  r2ImageUrl("/categories/house-warming.jpg"),
];

export default function BlogListingPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f5] py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-orange-50 text-[#ff5e62] text-xs font-bold uppercase tracking-wider mb-3">
            <BookOpen className="w-3.5 h-3.5" />
            InviteBazar Blog &amp; Guides
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold text-[#212121]">
            Invitation Ideas, Wordings &{" "}
            <span className="brand-gradient-text">Trends</span>
          </h1>
          <p className="text-gray-600 text-sm sm:text-base mt-2 max-w-2xl mx-auto">
            Expert tips on wedding video invitations, WhatsApp invite etiquette, birthday themes, and traditional ceremony wording guides.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {BLOG_POSTS.map((post, idx) => {
            const coverImg = BLOG_IMAGES[idx % BLOG_IMAGES.length];
            return (
              <article
                key={post.slug}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl transition-all overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="block relative h-52 overflow-hidden bg-gray-900"
                  >
                    <img
                      src={coverImg}
                      alt={post.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full brand-gradient-bg text-white text-xs font-bold shadow">
                      {post.category}
                    </span>
                  </Link>

                  <div className="p-5">
                    <div className="flex items-center gap-3 text-xs text-gray-400 mb-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {post.date}
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        4 min read
                      </span>
                    </div>
                    <Link href={`/blog/${post.slug}`}>
                      <h2 className="text-lg font-bold text-[#212121] hover:text-[#ff5e62] transition-colors line-clamp-2">
                        {post.title}
                      </h2>
                    </Link>
                    <p className="text-xs sm:text-sm text-gray-600 mt-2 line-clamp-3 leading-relaxed">
                      {post.excerpt}
                    </p>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-2">
                  <Link
                    href={`/blog/${post.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#ff5e62] hover:underline"
                  >
                    Read Full Article
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
