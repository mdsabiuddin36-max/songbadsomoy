import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  ExternalLink,
  LayoutGrid,
  List,
  Loader2,
  Megaphone,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  ArticleSummary,
  Author,
  JobItem,
  NoticeCommentItem,
  NoticeDetail,
  NoticeItem,
  PhotoAlbum,
  PollItem,
  StaticPage,
} from '../types/news.ts';
import { useApp } from '../context/AppContext.tsx';
import { formatDhakaDateTime, toBanglaDigits } from '../utils/bangla.ts';
import { apiFetch } from '../utils/authToken.ts';
import { LargeNewsCard, ListNewsCard, MediumNewsCard, PhotoCard, SkeletonCard } from '../components/NewsCards.tsx';
import { PhotoLightbox } from '../components/PhotoLightbox.tsx';
import { VerifiedBadge } from '../components/VerifiedBadge.tsx';

const NOTICE_REACTION_OPTIONS: { key: 'like' | 'love' | 'wow' | 'sad' | 'angry'; emoji: string; label: string }[] = [
  { key: 'like', emoji: '👍', label: 'ভালো' },
  { key: 'love', emoji: '❤️', label: 'ভালোবাসা' },
  { key: 'wow', emoji: '😮', label: 'বিস্ময়' },
  { key: 'sad', emoji: '😢', label: 'দুঃখ' },
  { key: 'angry', emoji: '😡', label: 'ক্ষোভ' },
];

function getSafeApplicationHref(url?: string | null): string | null {
  const trimmed = (url || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

export const CategoryPage: React.FC<{ slug: string }> = ({ slug }) => {
  const { categories, settings, gridMode, setGridMode } = useApp();
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const cat = categories.find((c) => c.slug === slug);
  const title = slug === 'latest' ? 'সর্বশেষ সংবাদ' : cat?.name_bn || slug;
  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    setPage(1);
  }, [slug]);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({
      category: slug,
      page: String(page),
      limit: '12',
    });
    fetch(`/api/articles?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setArticles(d.items || []);
        setTotalPages(d.totalPages || 1);
      })
      .finally(() => setLoading(false));
  }, [slug, page]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs text-red-700 dark:text-red-400 font-semibold">সংবাদ বিভাগ</span>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-stone-50 mt-1">
            {title}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGridMode(gridMode === 'grid4' ? 'list1' : 'grid4')}
            title={gridMode === 'grid4' ? '১ কলাম (প্রতি লাইনে ১টি সংবাদ)' : '৪ কলাম (প্রতি লাইনে ৪টি সংবাদ)'}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition-colors"
          >
            {gridMode === 'grid4' ? (
              <>
                <List className="w-3.5 h-3.5" />
                <span>১ কলাম (১টি/লাইন)</span>
              </>
            ) : (
              <>
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>৪ কলাম (৪টি/লাইন)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : articles.length === 0 ? (
        <div className="py-16 text-center border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
          <p className="text-stone-600 dark:text-stone-400">এই বিভাগে এখনো কোনো সংবাদ প্রকাশিত হয়নি।</p>
        </div>
      ) : (
        <>
          {gridMode === 'list1' ? (
            <div className="flex flex-col gap-4">
              {articles.map((a) => (
                <ListNewsCard key={a.id} article={a} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
              {articles.map((a, idx) =>
                idx === 0 ? <LargeNewsCard key={a.id} article={a} /> : <MediumNewsCard key={a.id} article={a} />
              )}
            </div>
          )}

          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2 text-sm">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-4 py-2 border border-stone-300 dark:border-stone-700 disabled:opacity-40"
              >
                পূর্ববর্তী
              </button>
              <span className="px-3 font-num text-xs text-stone-600 dark:text-stone-400">
                পৃষ্ঠা {toBanglaDigits(page, bn)} / {toBanglaDigits(totalPages, bn)}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-4 py-2 border border-stone-300 dark:border-stone-700 disabled:opacity-40"
              >
                পরবর্তী
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
};

export const SearchPage: React.FC = () => {
  const { categories, gridMode, setGridMode } = useApp();
  const initialQ = new URLSearchParams(window.location.search).get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [category, setCategory] = useState('');
  const [author, setAuthor] = useState('');
  const [sort, setSort] = useState<'newest' | 'relevance'>('newest');
  const [authors, setAuthors] = useState<Author[]>([]);
  const [items, setItems] = useState<ArticleSummary[]>([]);
  const [trendingQueries, setTrendingQueries] = useState<{ query: string; count: number }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/authors')
      .then((r) => r.json())
      .then((d) => setAuthors(d.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      const p = new URLSearchParams({ sort });
      if (query.trim()) {
        p.set('q', query.trim());
        p.set('track', '1');
      }
      if (category) p.set('category', category);
      if (author) p.set('author', author);
      fetch(`/api/search?${p.toString()}`)
        .then((r) => r.json())
        .then((d) => {
          setItems(d.items || []);
          setTrendingQueries(d.trendingQueries || []);
        })
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [query, category, author, sort]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2">
          <Search className="w-6 h-6 text-red-700" />
          সংবাদ অনুসন্ধান
        </h1>
        <button
          type="button"
          onClick={() => setGridMode(gridMode === 'grid4' ? 'list1' : 'grid4')}
          title={gridMode === 'grid4' ? '১ কলাম (প্রতি লাইনে ১টি সংবাদ)' : '৪ কলাম (প্রতি লাইনে ৪টি সংবাদ)'}
          className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition-colors"
        >
          {gridMode === 'grid4' ? (
            <>
              <List className="w-3.5 h-3.5" />
              <span>১ কলাম (১টি/লাইন)</span>
            </>
          ) : (
            <>
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>৪ কলাম (৪টি/লাইন)</span>
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 mb-5">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="শিরোনাম, বিষয়, স্থান বা কীওয়ার্ড লিখুন..."
          className="md:col-span-5 px-3.5 py-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="md:col-span-3 px-3 py-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
        >
          <option value="">সকল বিভাগ</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name_bn}
            </option>
          ))}
        </select>
        <select
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          className="md:col-span-2 px-3 py-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
        >
          <option value="">সকল প্রতিবেদক</option>
          {authors.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'relevance')}
          className="md:col-span-2 px-3 py-2.5 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
        >
          <option value="newest">সর্বশেষ</option>
          <option value="relevance">সর্বাধিক পঠিত</option>
        </select>
      </div>

      {trendingQueries.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 dark:text-stone-400 mb-6">
          <span className="font-semibold">জনপ্রিয় অনুসন্ধান:</span>
          {trendingQueries.map((t) => (
            <button
              key={t.query}
              type="button"
              onClick={() => setQuery(t.query)}
              className="underline underline-offset-2 hover:text-red-700"
            >
              {t.query}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-stone-500">কোনো ফলাফল পাওয়া যায়নি। অন্য কীওয়ার্ড দিয়ে চেষ্টা করুন।</p>
      ) : gridMode === 'list1' ? (
        <div className="flex flex-col gap-4">
          {items.map((a) => (
            <ListNewsCard key={a.id} article={a} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {items.map((a) => (
            <MediumNewsCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </main>
  );
};

export const ArchivePage: React.FC = () => {
  const { settings, gridMode, setGridMode } = useApp();
  const [dates, setDates] = useState<{ day: string; count: number }[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    fetch('/api/archive')
      .then((r) => r.json())
      .then((d) => setDates(d.dates || []));
  }, []);

  useEffect(() => {
    setLoading(true);
    const p = new URLSearchParams({ limit: '24' });
    if (selectedDate) p.set('date', selectedDate);
    fetch(`/api/articles?${p.toString()}`)
      .then((r) => r.json())
      .then((d) => setArticles(d.items || []))
      .finally(() => setLoading(false));
  }, [selectedDate]);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2">
          <Calendar className="w-6 h-6 text-red-700" />
          সংবাদ আর্কাইভ
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <button
            type="button"
            onClick={() => setGridMode(gridMode === 'grid4' ? 'list1' : 'grid4')}
            title={gridMode === 'grid4' ? '১ কলাম (প্রতি লাইনে ১টি সংবাদ)' : '৪ কলাম (প্রতি লাইনে ৪টি সংবাদ)'}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition-colors"
          >
            {gridMode === 'grid4' ? (
              <>
                <List className="w-3.5 h-3.5" />
                <span>১ কলাম (১টি/লাইন)</span>
              </>
            ) : (
              <>
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>৪ কলাম (৪টি/লাইন)</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <button
          type="button"
          onClick={() => setSelectedDate('')}
          className={`px-3 py-1.5 text-xs border ${!selectedDate ? 'bg-stone-900 text-white' : 'border-stone-300 dark:border-stone-700'}`}
        >
          সব তারিখ
        </button>
        {dates.map((d) => (
          <button
            key={d.day}
            type="button"
            onClick={() => setSelectedDate(d.day)}
            className={`px-3 py-1.5 text-xs border font-num ${
              selectedDate === d.day
                ? 'bg-red-700 text-white border-red-700'
                : 'border-stone-300 dark:border-stone-700'
            }`}
          >
            {toBanglaDigits(d.day, bn)} ({toBanglaDigits(d.count, bn)})
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : gridMode === 'list1' ? (
        <div className="flex flex-col gap-4">
          {articles.map((a) => (
            <ListNewsCard key={a.id} article={a} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {articles.map((a) => (
            <MediumNewsCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </main>
  );
};

export const PhotosPage: React.FC = () => {
  const [albums, setAlbums] = useState<PhotoAlbum[]>([]);
  const [active, setActive] = useState<PhotoAlbum | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch('/api/photos')
      .then((r) => r.json())
      .then((d) => setAlbums(d.items || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-50 pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700">
        ফটো গ্যালারি
      </h1>
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {albums.map((alb) => (
            <PhotoCard key={alb.id} album={alb} onOpen={setActive} />
          ))}
        </div>
      )}
      <PhotoLightbox album={active} onClose={() => setActive(null)} />
    </main>
  );
};

export const CivicPage: React.FC<{ kind: 'jobs' | 'notices' | 'polls' }> = ({ kind }) => {
  const { user, settings, showToast, confirmToast, refreshNotifications, navigate } = useApp();
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [civicLoading, setCivicLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Notice forms
  const [newNoticeForm, setNewNoticeForm] = useState<{
    title: string;
    notice_type: NoticeItem['notice_type'];
    body: string;
  }>({ title: '', notice_type: 'public', body: '' });
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [editNoticeForm, setEditNoticeForm] = useState<{
    title: string;
    notice_type: NoticeItem['notice_type'];
    body: string;
  }>({ title: '', notice_type: 'public', body: '' });

  // Job forms
  const [newJobForm, setNewJobForm] = useState({
    company: '',
    position: '',
    location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
    salary: '',
    deadline: '2026-12-31',
    requirements: '',
    application_url: '',
    description: '',
  });
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editJobForm, setEditJobForm] = useState({
    company: '',
    position: '',
    location: '',
    salary: '',
    deadline: '',
    requirements: '',
    application_url: '',
    description: '',
  });

  // Poll forms
  const [newPollQuestion, setNewPollQuestion] = useState('');
  const [newPollOptions, setNewPollOptions] = useState('হ্যাঁ\nনা\nমতামত নেই');
  const [editingPollId, setEditingPollId] = useState<string | null>(null);
  const [editPollQuestion, setEditPollQuestion] = useState('');
  const [editPollOptions, setEditPollOptions] = useState('');

  const bn = settings.use_bengali_numerals;
  const isSuperAdmin = !!user?.roles.includes('Super Admin');

  const loadJobs = () => {
    setCivicLoading(true);
    apiFetch('/api/jobs', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setJobs(d.items || []))
      .finally(() => setCivicLoading(false));
  };

  const loadNotices = () => {
    setCivicLoading(true);
    apiFetch('/api/notices', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setNotices(d.items || []))
      .finally(() => setCivicLoading(false));
  };

  const loadPolls = () => {
    setCivicLoading(true);
    apiFetch('/api/polls', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => setPolls(d.items || []))
      .finally(() => setCivicLoading(false));
  };

  useEffect(() => {
    setCreating(false);
    setEditingJobId(null);
    setEditingNoticeId(null);
    setEditingPollId(null);
    if (kind === 'jobs') loadJobs();
    if (kind === 'notices') loadNotices();
    if (kind === 'polls') loadPolls();
  }, [kind]);

  const vote = async (pollId: string, optionId: string) => {
    const res = await apiFetch(`/api/polls/${pollId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ option_id: optionId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return showToast(d.error || 'ভোট দেওয়া যায়নি।', 'error');
    if (d.action === 'removed') {
      showToast('আপনার ভোট প্রত্যাহার করা হয়েছে।', 'info');
    } else if (d.action === 'changed') {
      showToast('আপনার ভোট পরিবর্তন করা হয়েছে।', 'success');
    } else {
      showToast('ভোট গৃহীত হয়েছে।', 'success');
    }
    loadPolls();
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <div className="pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-50 flex items-center gap-2">
          {kind === 'jobs' ? <Briefcase className="w-6 h-6 text-red-700" /> : <Megaphone className="w-6 h-6 text-red-700" />}
          {kind === 'jobs' ? 'চাকরি ও নিয়োগ বিজ্ঞপ্তি' : kind === 'notices' ? 'জরুরি ও সরকারি নোটিশ বোর্ড' : 'পাঠক জনমত জরিপ'}
        </h1>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating
              ? 'বন্ধ করুন'
              : kind === 'jobs'
                ? 'নতুন চাকরি যোগ করুন'
                : kind === 'notices'
                  ? 'নতুন নোটিশ যোগ করুন'
                  : 'নতুন জরিপ যোগ করুন'}
          </button>
        )}
      </div>

      {/* Super Admin Quick Create Form */}
      {isSuperAdmin && creating && kind === 'jobs' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiFetch('/api/cms/jobs', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify(newJobForm),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(d.error || 'চাকরি প্রকাশ করা যায়নি।', 'error');
            setNewJobForm({
              company: '',
              position: '',
              location: 'ফুলবাড়ীয়া, ময়মনসিংহ',
              salary: '',
              deadline: '2026-12-31',
              requirements: '',
              application_url: '',
              description: '',
            });
            setCreating(false);
            loadJobs();
            void refreshNotifications();
            showToast('চাকরির বিজ্ঞপ্তি প্রকাশিত হয়েছে।', 'success');
          }}
          className="mb-6 p-5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] space-y-3 text-xs"
        >
          <h2 className="font-editorial text-lg font-bold">নতুন চাকরি বিজ্ঞপ্তি প্রকাশ (সুপার অ্যাডমিন)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newJobForm.company}
              onChange={(e) => setNewJobForm({ ...newJobForm, company: e.target.value })}
              placeholder="প্রতিষ্ঠানের নাম"
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              required
              value={newJobForm.position}
              onChange={(e) => setNewJobForm({ ...newJobForm, position: e.target.value })}
              placeholder="পদের নাম"
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              required
              value={newJobForm.location}
              onChange={(e) => setNewJobForm({ ...newJobForm, location: e.target.value })}
              placeholder="কর্মস্থল"
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              value={newJobForm.salary}
              onChange={(e) => setNewJobForm({ ...newJobForm, salary: e.target.value })}
              placeholder="বেতন (ঐচ্ছিক)"
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="date"
              required
              value={newJobForm.deadline}
              onChange={(e) => setNewJobForm({ ...newJobForm, deadline: e.target.value })}
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              required
              value={newJobForm.requirements}
              onChange={(e) => setNewJobForm({ ...newJobForm, requirements: e.target.value })}
              placeholder="শিক্ষাগত যোগ্যতা"
              className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
            <input
              type="text"
              value={newJobForm.application_url}
              onChange={(e) => setNewJobForm({ ...newJobForm, application_url: e.target.value })}
              placeholder="আবেদনের লিংক (ঐচ্ছিক, যেমন: https://example.com)"
              className="sm:col-span-2 px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
            />
          </div>
          <textarea
            rows={2}
            required
            value={newJobForm.description}
            onChange={(e) => setNewJobForm({ ...newJobForm, description: e.target.value })}
            placeholder="বিস্তারিত বিবরণ"
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
            প্রকাশ করুন
          </button>
        </form>
      )}

      {isSuperAdmin && creating && kind === 'notices' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiFetch('/api/cms/notices', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify(newNoticeForm),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(d.error || 'নোটিশ প্রকাশ করা যায়নি।', 'error');
            setNewNoticeForm({ title: '', notice_type: 'public', body: '' });
            setCreating(false);
            loadNotices();
            void refreshNotifications();
            showToast('নোটিশ প্রকাশিত হয়েছে।', 'success');
          }}
          className="mb-6 p-5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] space-y-3 text-xs"
        >
          <h2 className="font-editorial text-lg font-bold">নতুন নোটিশ প্রকাশ (সুপার অ্যাডমিন)</h2>
          <input
            type="text"
            required
            value={newNoticeForm.title}
            onChange={(e) => setNewNoticeForm({ ...newNoticeForm, title: e.target.value })}
            placeholder="নোটিশের শিরোনাম"
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <select
            value={newNoticeForm.notice_type}
            onChange={(e) =>
              setNewNoticeForm({ ...newNoticeForm, notice_type: e.target.value as NoticeItem['notice_type'] })
            }
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          >
            <option value="public">জনস্বার্থ নোটিশ</option>
            <option value="education">শিক্ষা নোটিশ</option>
            <option value="job">নিয়োগ নোটিশ</option>
            <option value="emergency">জরুরি বিজ্ঞপ্তি</option>
            <option value="announcement">সাধারণ ঘোষণা</option>
          </select>
          <textarea
            rows={3}
            required
            value={newNoticeForm.body}
            onChange={(e) => setNewNoticeForm({ ...newNoticeForm, body: e.target.value })}
            placeholder="নোটিশের বিস্তারিত"
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
            প্রকাশ করুন
          </button>
        </form>
      )}

      {isSuperAdmin && creating && kind === 'polls' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiFetch('/api/cms/polls', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                question: newPollQuestion,
                options: newPollOptions.split('\n').map((s) => s.trim()).filter(Boolean),
              }),
            });
            const d = await res.json().catch(() => ({}));
            if (!res.ok) return showToast(d.error || 'জরিপ প্রকাশ করা যায়নি।', 'error');
            setNewPollQuestion('');
            setNewPollOptions('হ্যাঁ\nনা\nমতামত নেই');
            setCreating(false);
            loadPolls();
            void refreshNotifications();
            showToast('নতুন জরিপ প্রকাশিত হয়েছে।', 'success');
          }}
          className="mb-6 p-5 border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] space-y-3 text-xs"
        >
          <h2 className="font-editorial text-lg font-bold">নতুন জনমত জরিপ প্রকাশ (সুপার অ্যাডমিন)</h2>
          <input
            type="text"
            required
            value={newPollQuestion}
            onChange={(e) => setNewPollQuestion(e.target.value)}
            placeholder="জরিপের প্রশ্ন লিখুন..."
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <textarea
            rows={3}
            required
            value={newPollOptions}
            onChange={(e) => setNewPollOptions(e.target.value)}
            placeholder="প্রতি লাইনে একটি করে বিকল্প লিখুন..."
            className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
          />
          <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
            প্রকাশ করুন
          </button>
        </form>
      )}

      {civicLoading && (
        <div className="space-y-4 py-2 animate-pulse" aria-busy="true">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
            <span>তথ্য লোড হচ্ছে...</span>
          </div>
          <div className="h-28 bg-stone-200 dark:bg-stone-800" />
          <div className="h-28 bg-stone-200 dark:bg-stone-800" />
        </div>
      )}

      {!civicLoading && kind === 'jobs' && (
        <div className="space-y-4">
          {jobs.map((j) => {
            const isEditing = editingJobId === j.id;
            return (
              <div key={j.id} className="p-5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await apiFetch(`/api/cms/jobs/${j.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify(editJobForm),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) return showToast(d.error || 'চাকরি হালনাগাদ করা যায়নি।', 'error');
                      setEditingJobId(null);
                      loadJobs();
                      showToast('চাকরির বিজ্ঞপ্তি সফলভাবে হালনাগাদ হয়েছে।', 'success');
                    }}
                    className="space-y-3 text-xs"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={editJobForm.company}
                        onChange={(e) => setEditJobForm({ ...editJobForm, company: e.target.value })}
                        placeholder="প্রতিষ্ঠানের নাম"
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        required
                        value={editJobForm.position}
                        onChange={(e) => setEditJobForm({ ...editJobForm, position: e.target.value })}
                        placeholder="পদের নাম"
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        required
                        value={editJobForm.location}
                        onChange={(e) => setEditJobForm({ ...editJobForm, location: e.target.value })}
                        placeholder="কর্মস্থল"
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        value={editJobForm.salary}
                        onChange={(e) => setEditJobForm({ ...editJobForm, salary: e.target.value })}
                        placeholder="বেতন"
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="date"
                        required
                        value={editJobForm.deadline}
                        onChange={(e) => setEditJobForm({ ...editJobForm, deadline: e.target.value })}
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        required
                        value={editJobForm.requirements}
                        onChange={(e) => setEditJobForm({ ...editJobForm, requirements: e.target.value })}
                        placeholder="শিক্ষাগত যোগ্যতা"
                        className="px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                      <input
                        type="text"
                        value={editJobForm.application_url}
                        onChange={(e) => setEditJobForm({ ...editJobForm, application_url: e.target.value })}
                        placeholder="আবেদনের লিংক (ঐচ্ছিক, যেমন: https://example.com)"
                        className="sm:col-span-2 px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      />
                    </div>
                    <textarea
                      rows={2}
                      required
                      value={editJobForm.description}
                      onChange={(e) => setEditJobForm({ ...editJobForm, description: e.target.value })}
                      placeholder="বিস্তারিত বিবরণ"
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <div className="flex items-center gap-2">
                      <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                        সংরক্ষণ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingJobId(null)}
                        className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                      >
                        বাতিল
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex flex-wrap justify-between gap-2">
                      <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100">{j.position}</h2>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-num text-red-700 dark:text-red-400">
                          শেষ তারিখ: {toBanglaDigits(j.deadline, bn)}
                        </span>
                        {isSuperAdmin && (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingJobId(j.id);
                                setEditJobForm({
                                  company: j.company,
                                  position: j.position,
                                  location: j.location,
                                  salary: j.salary || '',
                                  deadline: j.deadline,
                                  requirements: j.requirements,
                                  application_url: j.application_url || '',
                                  description: j.description,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                            >
                              <Pencil className="w-3 h-3" /> সম্পাদনা
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই চাকরি বিজ্ঞপ্তিটি মুছে ফেলতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/jobs/${j.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  const d = await res.json().catch(() => ({}));
                                  if (!res.ok) return showToast(d.error || 'চাকরি মুছে ফেলা যায়নি।', 'error');
                                  setJobs((prev) => prev.filter((x) => x.id !== j.id));
                                  showToast('চাকরি বিজ্ঞপ্তিটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300 mt-1">
                      {j.company} · {j.location} {j.salary ? `· বেতন: ${j.salary}` : ''}
                    </p>
                    <p className="text-sm text-stone-600 dark:text-stone-400 mt-3 leading-relaxed">{j.description}</p>
                    <p className="text-xs text-stone-500 mt-2">যোগ্যতা: {j.requirements}</p>
                    {(() => {
                      const applyHref = getSafeApplicationHref(j.application_url);
                      if (!applyHref) return null;
                      if (applyHref.startsWith('/')) {
                        return (
                          <button
                            type="button"
                            onClick={() => navigate(applyHref)}
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 transition-colors"
                          >
                            <span>আবেদন করুন</span>
                          </button>
                        );
                      }
                      return (
                        <a
                          href={applyHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 transition-colors"
                        >
                          <span>আবেদন করুন</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      );
                    })()}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!civicLoading && kind === 'notices' && (
        <div className="space-y-4">
          {notices.map((n) => {
            const typeLabel =
              n.notice_type === 'education'
                ? 'শিক্ষা নোটিশ'
                : n.notice_type === 'job'
                  ? 'নিয়োগ নোটিশ'
                  : n.notice_type === 'emergency'
                    ? 'জরুরি বিজ্ঞপ্তি'
                    : n.notice_type === 'announcement'
                      ? 'সাধারণ ঘোষণা'
                      : 'জনস্বার্থ নোটিশ';
            const isEditing = editingNoticeId === n.id;

            return (
              <div key={n.id} className="p-5 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await apiFetch(`/api/cms/notices/${n.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify(editNoticeForm),
                      });
                      const d = await res.json();
                      if (!res.ok) {
                        showToast(d.error || 'নোটিশ হালনাগাদ করা যায়নি।', 'error');
                        return;
                      }
                      setEditingNoticeId(null);
                      loadNotices();
                      showToast('নোটিশ সফলভাবে হালনাগাদ হয়েছে।', 'success');
                    }}
                    className="space-y-3 text-sm"
                  >
                    <input
                      type="text"
                      required
                      value={editNoticeForm.title}
                      onChange={(e) => setEditNoticeForm({ ...editNoticeForm, title: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      placeholder="নোটিশের শিরোনাম"
                    />
                    <select
                      value={editNoticeForm.notice_type}
                      onChange={(e) =>
                        setEditNoticeForm({
                          ...editNoticeForm,
                          notice_type: e.target.value as NoticeItem['notice_type'],
                        })
                      }
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    >
                      <option value="public">জনস্বার্থ নোটিশ</option>
                      <option value="education">শিক্ষা নোটিশ</option>
                      <option value="job">নিয়োগ নোটিশ</option>
                      <option value="emergency">জরুরি বিজ্ঞপ্তি</option>
                      <option value="announcement">সাধারণ ঘোষণা</option>
                    </select>
                    <textarea
                      rows={3}
                      required
                      value={editNoticeForm.body}
                      onChange={(e) => setEditNoticeForm({ ...editNoticeForm, body: e.target.value })}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                      placeholder="নোটিশের বিস্তারিত"
                    />
                    <div className="flex items-center gap-2 text-xs">
                      <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                        সংরক্ষণ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNoticeId(null)}
                        className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                      >
                        বাতিল
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-semibold text-red-700 dark:text-red-400">{typeLabel}</span>
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-stone-500">{formatDhakaDateTime(n.published_at, bn)}</span>
                        {isSuperAdmin && (
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoticeId(n.id);
                                setEditNoticeForm({
                                  title: n.title,
                                  notice_type: n.notice_type,
                                  body: n.body,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                            >
                              <Pencil className="w-3 h-3" /> সম্পাদনা
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                confirmToast('আপনি কি নিশ্চিতভাবে এই নোটিশটি মুছে ফেলতে চান?', async () => {
                                  const res = await apiFetch(`/api/cms/notices/${n.id}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                  });
                                  const d = await res.json();
                                  if (!res.ok) {
                                    showToast(d.error || 'নোটিশ মুছে ফেলা যায়নি।', 'error');
                                    return;
                                  }
                                  setNotices((prev) => prev.filter((x) => x.id !== n.id));
                                  showToast('নোটিশটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                            >
                              <Trash2 className="w-3 h-3" /> মুছুন
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/notices/${n.id}`)}
                      className="text-left group block w-full"
                    >
                      <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100 group-hover:text-red-700 dark:group-hover:text-red-400 transition-colors">
                        {n.title}
                      </h2>
                      <p className="text-sm text-stone-600 dark:text-stone-300 mt-2 leading-relaxed line-clamp-3">
                        {n.body}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-stone-500 dark:text-stone-400 font-num">
                        <span className="font-medium text-red-700 dark:text-red-400 group-hover:underline">
                          বিস্তারিত, প্রতিক্রিয়া ও মন্তব্য →
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>প্রতিক্রিয়া {toBanglaDigits(n.reactions_count ?? 0, bn)}</span>
                        <span aria-hidden="true">·</span>
                        <span>মন্তব্য {toBanglaDigits(n.comments_count ?? 0, bn)}</span>
                      </div>
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!civicLoading && kind === 'polls' && (
        <div className="space-y-6">
          {polls.map((p) => {
            const isEditing = editingPollId === p.id;
            return (
              <div key={p.id} className="p-6 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                {isEditing ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await apiFetch(`/api/cms/polls/${p.id}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                          question: editPollQuestion,
                          options: editPollOptions.split('\n').map((s) => s.trim()).filter(Boolean),
                        }),
                      });
                      const d = await res.json().catch(() => ({}));
                      if (!res.ok) return showToast(d.error || 'জরিপ হালনাগাদ করা যায়নি।', 'error');
                      setEditingPollId(null);
                      loadPolls();
                      showToast('জরিপ সফলভাবে হালনাগাদ হয়েছে।', 'success');
                    }}
                    className="space-y-3 text-xs"
                  >
                    <input
                      type="text"
                      required
                      value={editPollQuestion}
                      onChange={(e) => setEditPollQuestion(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <textarea
                      rows={3}
                      required
                      value={editPollOptions}
                      onChange={(e) => setEditPollOptions(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                    />
                    <div className="flex items-center gap-2">
                      <button type="submit" className="px-4 py-2 bg-red-700 text-white font-medium">
                        সংরক্ষণ করুন
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPollId(null)}
                        className="px-4 py-2 border border-stone-300 dark:border-stone-700"
                      >
                        বাতিল
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                      <h2 className="font-editorial text-xl font-bold">{p.question}</h2>
                      {isSuperAdmin && (
                        <div className="flex items-center gap-2 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPollId(p.id);
                              setEditPollQuestion(p.question);
                              setEditPollOptions(p.options.map((o) => o.label).join('\n'));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-stone-300 dark:border-stone-700 hover:border-stone-500"
                          >
                            <Pencil className="w-3 h-3" /> সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmToast('আপনি কি নিশ্চিতভাবে এই জনমত জরিপটি মুছে ফেলতে চান?', async () => {
                                const res = await apiFetch(`/api/cms/polls/${p.id}`, {
                                  method: 'DELETE',
                                  credentials: 'include',
                                });
                                const d = await res.json().catch(() => ({}));
                                if (!res.ok) return showToast(d.error || 'জরিপটি মুছে ফেলা যায়নি।', 'error');
                                setPolls((prev) => prev.filter((x) => x.id !== p.id));
                                showToast('জরিপটি সফলভাবে মুছে ফেলা হয়েছে।', 'success');
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400"
                          >
                            <Trash2 className="w-3 h-3" /> মুছুন
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2.5">
                      {p.options.map((o) => {
                        const pct = p.total_votes > 0 ? Math.round((o.votes_count / p.total_votes) * 100) : 0;
                        const isSelected = p.user_voted_option_id === o.id;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            onClick={() => void vote(p.id, o.id)}
                            className={`w-full text-left p-3 border transition-colors ${
                              isSelected
                                ? 'border-red-700 bg-red-50/40 dark:bg-red-950/20'
                                : 'border-stone-200 dark:border-stone-800 hover:border-red-700'
                            }`}
                          >
                            <div className="flex justify-between text-sm">
                              <span className={isSelected ? 'font-bold text-red-700 dark:text-red-400' : ''}>
                                {o.label}
                                {isSelected && ' ✓'}
                              </span>
                              <span className="font-num font-semibold">{toBanglaDigits(pct, bn)}%</span>
                            </div>
                            <div className="mt-1.5 h-1.5 bg-stone-100 dark:bg-stone-800">
                              <div className="h-full bg-red-700" style={{ width: `${pct}%` }} />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                      <span className="font-num">মোট ভোট: {toBanglaDigits(p.total_votes, bn)}</span>
                      <span>
                        {p.user_voted_option_id
                          ? 'বিকল্প বদলাতে অন্য অপশনে অথবা বাতিল করতে একই অপশনে পুনরায় ক্লিক করুন'
                          : 'ভোট দিতে পছন্দের বিকল্পে ক্লিক করুন'}
                      </span>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
};

export const NoticeDetailPage: React.FC<{ noticeId: string }> = ({ noticeId }) => {
  const { user, settings, showToast, confirmToast, setAuthModalOpen, navigate } = useApp();
  const [notice, setNotice] = useState<NoticeDetail | null>(null);
  const [comments, setComments] = useState<NoticeCommentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const bn = settings.use_bengali_numerals;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setNotFound(false);
    apiFetch(`/api/notices/${encodeURIComponent(noticeId)}`, { credentials: 'include' })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setNotFound(true);
          return;
        }
        const d = await res.json();
        setNotice(d.notice || null);
        setComments(d.comments || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [noticeId]);

  const commentTree = useMemo(() => {
    const byId = new Map<string, NoticeCommentItem>();
    const roots: NoticeCommentItem[] = [];
    for (const c of comments) {
      byId.set(c.id, { ...c, replies: [] });
    }
    for (const c of byId.values()) {
      if (c.parent_id && byId.has(c.parent_id)) {
        byId.get(c.parent_id)!.replies!.push(c);
      } else {
        roots.push(c);
      }
    }
    return roots;
  }, [comments]);

  const handleReact = async (reaction: 'like' | 'love' | 'wow' | 'sad' | 'angry') => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!notice) return;
    const res = await apiFetch(`/api/notices/${encodeURIComponent(notice.id)}/react`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ reaction_type: reaction }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(d.error || 'প্রতিক্রিয়া জানানো যায়নি।', 'error');
      return;
    }
    setNotice((prev) =>
      prev
        ? {
            ...prev,
            reactions: d.reactions || prev.reactions,
            user_reaction: d.user_reaction ?? null,
          }
        : prev
    );
    if (d.action === 'removed') {
      showToast('আপনার প্রতিক্রিয়া তুলে নেওয়া হয়েছে।', 'info');
    } else if (d.action === 'changed') {
      showToast('আপনার প্রতিক্রিয়া পরিবর্তন হয়েছে।', 'success');
    } else {
      showToast('প্রতিক্রিয়া যুক্ত হয়েছে।', 'success');
    }
  };

  const handleSubmitComment = async (parentId: string | null, content: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    if (!notice) return;
    const trimmed = content.trim();
    if (!trimmed || commentSubmitting) return;
    setCommentSubmitting(true);
    try {
      const res = await apiFetch(`/api/notices/${encodeURIComponent(notice.id)}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ content: trimmed, parent_id: parentId }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || 'মন্তব্য প্রকাশ করা যায়নি।', 'error');
        return;
      }
      if (d.comment) {
        setComments((prev) => [...prev, d.comment]);
      }
      if (parentId) {
        setReplyText('');
        setReplyToId(null);
      } else {
        setCommentText('');
      }
      showToast('আপনার মন্তব্য যুক্ত হয়েছে।', 'success');
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = (commentId: string) => {
    confirmToast('আপনি কি নিশ্চিতভাবে এই মন্তব্যটি মুছে ফেলতে চান?', async () => {
      const res = await apiFetch(`/api/notices/comments/${encodeURIComponent(commentId)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(d.error || 'মন্তব্য মুছে ফেলা যায়নি।', 'error');
        return;
      }
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parent_id !== commentId));
      showToast('মন্তব্য মুছে ফেলা হয়েছে।', 'success');
    });
  };

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-4 animate-pulse" aria-busy="true">
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
          <span>নোটিশ লোড হচ্ছে...</span>
        </div>
        <div className="h-9 bg-stone-200 dark:bg-stone-800 w-3/4" />
        <div className="h-32 bg-stone-200 dark:bg-stone-800 w-full" />
      </main>
    );
  }

  if (notFound || !notice) {
    return <ErrorStateView code={404} />;
  }

  const typeLabel =
    notice.notice_type === 'education'
      ? 'শিক্ষা নোটিশ'
      : notice.notice_type === 'job'
        ? 'নিয়োগ নোটিশ'
        : notice.notice_type === 'emergency'
          ? 'জরুরি বিজ্ঞপ্তি'
          : notice.notice_type === 'announcement'
            ? 'সাধারণ ঘোষণা'
            : 'জনস্বার্থ নোটিশ';

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-5">
        <button
          type="button"
          onClick={() => navigate('/notices')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-red-700 dark:hover:text-red-400"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>সকল নোটিশে ফিরুন</span>
        </button>
      </div>

      <article className="border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-stone-200 dark:border-stone-800 text-xs">
          <span className="font-semibold text-red-700 dark:text-red-400">{typeLabel}</span>
          <span className="text-stone-500 font-num">প্রকাশ: {formatDhakaDateTime(notice.published_at, bn)}</span>
        </div>

        <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-50 leading-snug">
          {notice.title}
        </h1>

        <div className="mt-5 text-base text-stone-700 dark:text-stone-300 leading-loose whitespace-pre-line">
          {notice.body}
        </div>
      </article>

      {/* Notice Reactions */}
      {settings.enable_reactions && (
        <div className="mt-6 p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-300">
              এই নোটিশে আপনার প্রতিক্রিয়া জানান
            </p>
            {notice.user_reaction && (
              <button
                type="button"
                onClick={() => void handleReact(notice.user_reaction as 'like' | 'love' | 'wow' | 'sad' | 'angry')}
                className="text-[11px] text-red-700 dark:text-red-400 hover:underline"
              >
                প্রতিক্রিয়া তুলে নিন
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {NOTICE_REACTION_OPTIONS.map((rx) => {
              const active = notice.user_reaction === rx.key;
              const count = notice.reactions?.[rx.key] || 0;
              return (
                <button
                  key={rx.key}
                  type="button"
                  onClick={() => void handleReact(rx.key)}
                  className={`px-3 py-1.5 text-xs border flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'border-red-700 bg-red-50 text-red-900 font-semibold dark:bg-red-950/40 dark:text-red-200'
                      : 'border-stone-200 dark:border-stone-800 hover:border-stone-400'
                  }`}
                >
                  <span>{rx.emoji}</span>
                  <span>{rx.label}</span>
                  <span className="font-num text-stone-500 dark:text-stone-400">{toBanglaDigits(count, bn)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Notice Comments */}
      {settings.enable_comments && (
        <section className="mt-8 pt-6 border-t border-stone-200 dark:border-stone-800">
          <h2 className="font-editorial text-xl font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2 mb-4">
            <MessageSquare className="w-5 h-5 text-red-700" />
            পাঠকের মন্তব্য ({toBanglaDigits(comments.length, bn)})
          </h2>

          {user ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmitComment(null, commentText);
              }}
              className="mb-6"
            >
              <textarea
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="এই নোটিশ সম্পর্কে আপনার মতামত লিখুন..."
                className="w-full p-3 text-sm border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={commentSubmitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-red-700 text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {commentSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{commentSubmitting ? 'প্রকাশ হচ্ছে...' : 'মন্তব্য প্রকাশ করুন'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="mb-6 p-4 border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 flex items-center justify-between gap-4">
              <p className="text-sm text-stone-600 dark:text-stone-300">
                মন্তব্য ও প্রতিক্রিয়া জানাতে অনুগ্রহ করে লগইন করুন।
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-4 py-2 text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 whitespace-nowrap"
              >
                লগইন করুন
              </button>
            </div>
          )}

          {commentTree.length === 0 ? (
            <p className="text-sm text-stone-500 py-4">এখনো কোনো মন্তব্য করা হয়নি।</p>
          ) : (
            <div className="space-y-4">
              {commentTree.map((c) => {
                const canDelete =
                  !!user &&
                  (user.id === c.user_id ||
                    user.roles.includes('Super Admin') ||
                    user.permissions.includes('manage_comments'));
                return (
                  <div key={c.id} className="p-4 border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22]">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        {c.user_avatar && (
                          <img src={c.user_avatar} alt={c.user_name} className="w-5 h-5 rounded-full object-cover" />
                        )}
                        <span className="text-sm font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1">
                          <span>{c.user_name}</span>
                          {c.user_is_blue_verified === 1 && (
                            <VerifiedBadge
                              size="sm"
                              variant={c.user_is_super_admin === 1 ? 'super_admin' : 'default'}
                            />
                          )}
                        </span>
                      </div>
                      <span className="text-xs text-stone-500 font-num">{formatDhakaDateTime(c.created_at, bn)}</span>
                    </div>
                    <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed whitespace-pre-line">
                      {c.content}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-stone-500">
                      <button
                        type="button"
                        onClick={() => (user ? setReplyToId(replyToId === c.id ? null : c.id) : setAuthModalOpen(true))}
                        className="hover:text-red-700"
                      >
                        উত্তর দিন
                      </button>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteComment(c.id)}
                          className="inline-flex items-center gap-1 hover:text-red-700"
                        >
                          <Trash2 className="w-3 h-3" /> মুছুন
                        </button>
                      )}
                    </div>

                    {replyToId === c.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSubmitComment(c.id, replyText);
                        }}
                        className="mt-3 pl-4 border-l border-stone-300 dark:border-stone-700 space-y-2"
                      >
                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="উত্তর লিখুন..."
                          className="w-full p-2 text-xs border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                        />
                        <button type="submit" disabled={commentSubmitting} className="px-3 py-1.5 text-xs bg-red-700 text-white">
                          উত্তর পাঠান
                        </button>
                      </form>
                    )}

                    {c.replies && c.replies.length > 0 && (
                      <div className="mt-3 pl-4 space-y-2 border-t border-stone-100 dark:border-stone-800 pt-3">
                        {c.replies.map((r) => {
                          const canDeleteReply =
                            !!user &&
                            (user.id === r.user_id ||
                              user.roles.includes('Super Admin') ||
                              user.permissions.includes('manage_comments'));
                          return (
                            <div key={r.id} className="bg-stone-50 dark:bg-stone-900/60 p-3 text-xs space-y-1.5">
                              <div className="flex justify-between gap-2">
                                <span className="font-semibold text-stone-900 dark:text-stone-100 inline-flex items-center gap-1">
                                  <span>{r.user_name}</span>
                                  {r.user_is_blue_verified === 1 && (
                                    <VerifiedBadge
                                      size="sm"
                                      variant={r.user_is_super_admin === 1 ? 'super_admin' : 'default'}
                                    />
                                  )}
                                </span>
                                <span className="text-stone-500 font-num">{formatDhakaDateTime(r.created_at, bn)}</span>
                              </div>
                              <p className="text-stone-700 dark:text-stone-300 whitespace-pre-line">{r.content}</p>
                              {canDeleteReply && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(r.id)}
                                  className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-red-700"
                                >
                                  <Trash2 className="w-3 h-3" /> মুছুন
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
};

export const StaticPageView: React.FC<{ slug: string }> = ({ slug }) => {
  const [page, setPage] = useState<StaticPage | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/pages/${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setPage(d?.page ?? null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-4 animate-pulse" aria-busy="true">
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-red-700" />
          <span>পাতা লোড হচ্ছে...</span>
        </div>
        <div className="h-9 bg-stone-200 dark:bg-stone-800 w-2/3" />
        <div className="h-4 bg-stone-200 dark:bg-stone-800 w-full" />
        <div className="h-4 bg-stone-200 dark:bg-stone-800 w-11/12" />
        <div className="h-4 bg-stone-200 dark:bg-stone-800 w-4/5" />
      </main>
    );
  }
  if (!page) return <ErrorStateView code={404} />;

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-stone-900 dark:text-stone-50 pb-4 mb-6 border-b-2 border-stone-900 dark:border-stone-700">
        {page.title}
      </h1>
      <div className="text-base leading-loose text-stone-700 dark:text-stone-300 whitespace-pre-line">
        {page.content}
      </div>
    </main>
  );
};

export const ErrorStateView: React.FC<{ code?: 401 | 403 | 404 | 500 | 'maintenance' }> = ({ code = 404 }) => {
  const { navigate, settings } = useApp();
  const messages: Record<string, { title: string; desc: string }> = {
    '401': { title: 'অননুমোদিত প্রবেশ (৪০১)', desc: 'এই অংশটি দেখতে অনুগ্রহ করে লগইন করুন।' },
    '403': { title: 'প্রবেশাধিকার সংরক্ষিত (৪০৩)', desc: 'এই পাতা দেখার জন্য আপনার প্রয়োজনীয় অনুমতি নেই।' },
    '404': { title: 'পাতাটি খুঁজে পাওয়া যায়নি (৪০৪)', desc: 'আপনি যে সংবাদ বা ঠিকানাটি খুঁজছেন তা সরানো হয়েছে বা বিদ্যমান নেই।' },
    '500': { title: 'সার্ভার ত্রুটি (৫০০)', desc: 'সাময়িক কারিগরি ত্রুটি হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।' },
    maintenance: {
      title: 'রক্ষণাবেক্ষণ কাজ চলছে',
      desc: `${settings.site_title} পোর্টালটি আরও দ্রুত ও উন্নত করতে সাময়িক রক্ষণাবেক্ষণ চলছে।`,
    },
  };
  const info = messages[String(code)] || messages['404'];

  return (
    <main className="max-w-xl mx-auto px-4 py-20 text-center">
      <h1 className="font-editorial text-3xl font-bold text-stone-900 dark:text-stone-100 mb-3">{info.title}</h1>
      <p className="text-sm text-stone-600 dark:text-stone-400 mb-6">{info.desc}</p>
      {code !== 'maintenance' && (
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 bg-red-700 text-white text-sm font-medium hover:bg-red-800"
        >
          মূল পাতায় ফিরে যান
        </button>
      )}
    </main>
  );
};
