import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db } from './db.ts';
import { attachOptionalUser, isNonUserRole, rateLimit, requireAuth, type AuthedRequest } from './auth.ts';
import { parseServerDate, slugifyText } from '../utils/bangla.ts';

export const publicRouter = Router();
publicRouter.use(attachOptionalUser);

const PUBLIC_CACHE_TTL_MS = 15_000;
const publicCache = new Map<string, { expiresAt: number; data: unknown }>();

export function invalidatePublicCache(): void {
  publicCache.clear();
}

function getCached<T>(key: string, compute: () => T, ttlMs = PUBLIC_CACHE_TTL_MS): T {
  const now = Date.now();
  const hit = publicCache.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.data as T;
  }
  const data = compute();
  if (publicCache.size > 200) {
    publicCache.clear();
  }
  publicCache.set(key, { expiresAt: now + ttlMs, data });
  return data;
}

publicRouter.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
    res.on('finish', () => {
      if (res.statusCode < 400) {
        invalidatePublicCache();
      }
    });
  }
  next();
});

const ARTICLE_SELECT_COLUMNS = `
  a.id, a.headline, a.subheadline, a.slug, a.summary,
  a.featured_image, a.image_alt, a.image_caption, a.image_credit,
  a.category_id, c.name_bn as category_name_bn, c.slug as category_slug,
  a.subcategory, a.location_tag, a.author_id,
  COALESCE(u_au.name, au.name) as author_name,
  CASE
    WHEN COALESCE(u_au.show_designation, 1) = 0 THEN ''
    WHEN u_au.designation IS NOT NULL THEN TRIM(u_au.designation)
    ELSE au.designation
  END as author_designation,
  COALESCE(u_au.avatar_url, au.avatar_url) as author_avatar,
  COALESCE(u_au.is_blue_verified, 0) as author_is_blue_verified,
  EXISTS (
    SELECT 1 FROM user_roles ur
    JOIN roles rl ON rl.id = ur.role_id
    WHERE ur.user_id = au.user_id AND rl.name = 'Super Admin'
  ) as author_is_super_admin,
  a.status, a.is_featured, a.is_editors_choice, a.is_breaking,
  a.views, a.unique_views, a.shares, a.reading_time_sec,
  a.published_at, a.scheduled_at, a.created_at, a.updated_at,
  (SELECT COUNT(*) FROM comments cm WHERE cm.article_id = a.id AND cm.status = 'approved') as comment_count,
  (SELECT COUNT(*) FROM bookmarks bm WHERE bm.article_id = a.id) as bookmark_count
`;

const ARTICLE_FROM_JOINS = `
  FROM articles a
  JOIN categories c ON c.id = a.category_id
  JOIN authors au ON au.id = a.author_id
  LEFT JOIN users u_au ON u_au.id = au.user_id
`;

const ARTICLE_SELECT = `SELECT ${ARTICLE_SELECT_COLUMNS} ${ARTICLE_FROM_JOINS}`;

function getSettingsObject(): Record<string, string> {
  const rows = db.prepare("SELECT key, value FROM settings WHERE key NOT LIKE '_internal_%'").all() as {
    key: string;
    value: string;
  }[];
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

const NOTIF_READ_TTL_MS = 60 * 60 * 1000; // 1 hour after read
const NOTIF_UNREAD_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours unread

export function queryUserNotifications(userId?: string) {
  const uid = userId || '';
  const rows = db
    .prepare(
      `SELECT n.id, n.user_id, n.title, n.message, n.link_url, n.notif_type, n.created_at,
        CASE
          WHEN ? = '' THEN n.is_read
          WHEN nr.notification_id IS NOT NULL THEN 1
          WHEN n.user_id = ? THEN n.is_read
          ELSE 0
        END as is_read,
        CASE
          WHEN ? = '' THEN n.read_at
          WHEN nr.notification_id IS NOT NULL THEN nr.read_at
          WHEN n.user_id = ? AND n.is_read = 1 THEN COALESCE(n.read_at, n.created_at)
          ELSE NULL
        END as read_at
       FROM notifications n
       LEFT JOIN notification_reads nr ON nr.notification_id = n.id AND nr.user_id = ?
       WHERE n.user_id IS NULL OR n.user_id = ?
       ORDER BY n.created_at DESC
       LIMIT 60`
    )
    .all(uid, uid, uid, uid, uid, uid) as {
    id: string;
    user_id: string | null;
    title: string;
    message: string;
    link_url: string | null;
    notif_type: string;
    is_read: number;
    read_at: string | null;
    created_at: string;
  }[];

  const nowMs = Date.now();
  return rows
    .filter((row) => {
      if (row.is_read === 1) {
        const readMs = parseServerDate(row.read_at || row.created_at).getTime();
        return Number.isFinite(readMs) && nowMs - readMs < NOTIF_READ_TTL_MS;
      }
      const createdMs = parseServerDate(row.created_at).getTime();
      return Number.isFinite(createdMs) && nowMs - createdMs < NOTIF_UNREAD_TTL_MS;
    })
    .slice(0, 40);
}

function getPublisherInfo(): { name: string; address: string } {
  const nameRow = db
    .prepare("SELECT value FROM settings WHERE key = 'footer_publisher_name'")
    .get() as { value: string } | undefined;
  const addrRow = db
    .prepare("SELECT value FROM settings WHERE key = 'footer_publisher_address'")
    .get() as { value: string } | undefined;

  return {
    name: nameRow?.value?.trim() || 'শুভ মাহমুদুল হাসান চৌধুরী',
    address: addrRow?.value?.trim() || 'ফুলবাড়ীয়া, ময়মনসিংহ',
  };
}

function getBootstrapShared() {
  return getCached('bootstrap:shared', () => {
    const categories = db
      .prepare('SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC')
      .all();

    const breaking = db
      .prepare(
        `SELECT * FROM breaking_news
         WHERE is_active = 1
         AND (scheduled_at IS NULL OR scheduled_at <= datetime('now'))
         AND (expires_at IS NULL OR expires_at >= datetime('now'))
         ORDER BY priority ASC, created_at DESC`
      )
      .all();

    const sections = db
      .prepare('SELECT * FROM homepage_sections ORDER BY sort_order ASC')
      .all();

    const ads = db
      .prepare("SELECT * FROM advertisements WHERE status = 'active' ORDER BY priority ASC")
      .all() as { id: string }[];

    const publisher = getPublisherInfo();
    const rawSettings = getSettingsObject();
    return { categories, breaking, sections, ads, publisher, rawSettings };
  });
}

publicRouter.get('/bootstrap', (req: AuthedRequest, res) => {
  const { categories, breaking, sections, ads, publisher, rawSettings } = getBootstrapShared();

  if (ads.length > 0) {
    const adIds = ads.map((ad) => ad.id);
    setImmediate(() => {
      try {
        const incImp = db.prepare('UPDATE advertisements SET impressions = impressions + 1 WHERE id = ?');
        for (const id of adIds) incImp.run(id);
      } catch {
        // Non-fatal background impression increment
      }
    });
  }

  const notifications = queryUserNotifications(req.user?.id);
  const staffViewer = isNonUserRole(req.user);
  const settings = {
    ...rawSettings,
    use_bengali_numerals: rawSettings.use_bengali_numerals === 'true',
    maintenance_mode: rawSettings.maintenance_mode === 'true',
    default_dark_mode: rawSettings.default_dark_mode === 'true',
    enable_comments: rawSettings.enable_comments === 'true',
    enable_reactions: rawSettings.enable_reactions === 'true',
    enable_newsletter: rawSettings.enable_newsletter === 'true',
    enable_push: rawSettings.enable_push === 'true',
    enable_ads: rawSettings.enable_ads === 'true',
    enable_ai: rawSettings.enable_ai === 'true',
    enable_registration: rawSettings.enable_registration === 'true',
    show_header_logo: rawSettings.show_header_logo !== 'false',
    show_header_title: rawSettings.show_header_title !== 'false',
    show_header_tagline: rawSettings.show_header_tagline !== 'false',
    show_footer_logo: rawSettings.show_footer_logo !== 'false',
    show_footer_title: rawSettings.show_footer_title !== 'false',
    footer_publisher_name: rawSettings.footer_publisher_name || 'শুভ মাহমুদুল হাসান চৌধুরী',
    footer_publisher_address: rawSettings.footer_publisher_address || 'ফুলবাড়ীয়া, ময়মনসিংহ',
    staff_guideline_title: staffViewer
      ? rawSettings.staff_guideline_title || 'নিউজরুম কর্মীদের জন্য বিশেষ নির্দেশিকা ও নীতিমালা'
      : '',
    staff_guideline: staffViewer ? rawSettings.staff_guideline || '' : '',
  };

  res.json({
    categories,
    breaking,
    sections,
    ads,
    notifications,
    publisher,
    settings,
    user: req.user ?? null,
  });
});

publicRouter.get('/notifications', (req: AuthedRequest, res) => {
  res.json({ items: queryUserNotifications(req.user?.id) });
});

function queryArticlesList(query: Record<string, unknown>) {
  const category = String(query.category || '').trim();
  const subcategory = String(query.subcategory || '').trim();
  const location = String(query.location || '').trim();
  const authorId = String(query.author || '').trim();
  const tag = String(query.tag || '').trim();
  const q = String(query.q || '').trim();
  const featured = query.featured === '1';
  const editorsChoice = query.editors_choice === '1';
  const year = String(query.year || '').trim();
  const month = String(query.month || '').trim();
  const date = String(query.date || '').trim();
  const sort = String(query.sort || 'newest');
  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(query.limit || 18)));
  const offset = (page - 1) * limit;

  const cacheKey = `articles:${JSON.stringify([
    category,
    subcategory,
    location,
    authorId,
    tag,
    q,
    featured,
    editorsChoice,
    year,
    month,
    date,
    sort,
    page,
    limit,
  ])}`;

  return getCached(cacheKey, () => {
    const where: string[] = ["a.status = 'published'", 'a.deleted_at IS NULL'];
    const params: (string | number)[] = [];

    if (category && category !== 'latest' && category !== 'all') {
      where.push('c.slug = ?');
      params.push(category);
    }
    if (subcategory) {
      where.push('a.subcategory LIKE ?');
      params.push(`%${subcategory}%`);
    }
    if (location) {
      where.push('a.location_tag LIKE ?');
      params.push(`%${location}%`);
    }
    if (authorId) {
      where.push('a.author_id = ?');
      params.push(authorId);
    }
    if (featured) where.push('a.is_featured = 1');
    if (editorsChoice) where.push('a.is_editors_choice = 1');
    if (tag) {
      where.push(
        'EXISTS (SELECT 1 FROM article_tags at JOIN tags t ON t.id = at.tag_id WHERE at.article_id = a.id AND (t.slug = ? OR t.name = ?))'
      );
      params.push(tag, tag);
    }
    if (q) {
      where.push('(a.headline LIKE ? OR a.subheadline LIKE ? OR a.body_text LIKE ? OR a.location_tag LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (date) {
      where.push("substr(a.published_at, 1, 10) = ?");
      params.push(date);
    } else if (year && month) {
      where.push("substr(a.published_at, 1, 7) = ?");
      params.push(`${year}-${month.padStart(2, '0')}`);
    } else if (year) {
      where.push("substr(a.published_at, 1, 4) = ?");
      params.push(year);
    }

    const whereSql = `WHERE ${where.join(' AND ')}`;
    const orderSql =
      sort === 'views'
        ? 'ORDER BY a.views DESC, a.published_at DESC'
        : sort === 'trending'
          ? 'ORDER BY (a.views + a.shares * 5) DESC, a.published_at DESC'
          : 'ORDER BY a.published_at DESC';

    const countRow = db
      .prepare(
        `SELECT COUNT(*) as total FROM articles a JOIN categories c ON c.id = a.category_id ${whereSql}`
      )
      .get(...params) as { total: number };

    const items = db
      .prepare(`${ARTICLE_SELECT} ${whereSql} ${orderSql} LIMIT ? OFFSET ?`)
      .all(...params, limit, offset);

    return {
      items,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
    };
  });
}

function queryMostReadItems(period: string) {
  const normalizedPeriod = period === 'month' || period === 'week' ? period : 'today';
  return getCached(`mostRead:${normalizedPeriod}`, () => {
    const days = normalizedPeriod === 'month' ? 30 : normalizedPeriod === 'week' ? 7 : 2;
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    let items = db
      .prepare(
        `${ARTICLE_SELECT} WHERE a.status = 'published' AND a.deleted_at IS NULL AND a.published_at >= ? ORDER BY a.views DESC LIMIT 8`
      )
      .all(cutoff);
    if ((items as unknown[]).length < 5) {
      items = db
        .prepare(
          `${ARTICLE_SELECT} WHERE a.status = 'published' AND a.deleted_at IS NULL ORDER BY a.views DESC LIMIT 8`
        )
        .all();
    }
    return items;
  });
}

function queryTrendingItems() {
  return getCached('trending:top8', () =>
    db
      .prepare(
        `${ARTICLE_SELECT} WHERE a.status = 'published' AND a.deleted_at IS NULL ORDER BY (a.views + a.shares * 6 + comment_count * 15) DESC LIMIT 8`
      )
      .all()
  );
}

function queryPhotosItems() {
  return getCached('photos:all', () => {
    const albums = db.prepare('SELECT * FROM photo_albums ORDER BY created_at DESC').all() as Record<string, unknown>[];
    const getImgs = db.prepare('SELECT * FROM photo_album_images WHERE album_id = ? ORDER BY sort_order ASC');
    return albums.map((alb) => ({
      ...alb,
      images: getImgs.all(String(alb.id)),
    }));
  });
}

function queryPollsForVoter(voterKey: string) {
  const basePolls = getCached('polls:active', () => {
    const polls = db.prepare('SELECT * FROM polls WHERE is_active = 1 ORDER BY created_at DESC').all() as {
      id: string;
      question: string;
      starts_at: string;
      ends_at: string;
      is_active: number;
    }[];
    const getOpts = db.prepare('SELECT * FROM poll_options WHERE poll_id = ?');
    return polls.map((p) => {
      const options = getOpts.all(p.id) as { id: string; label: string; votes_count: number }[];
      const total_votes = options.reduce((acc, o) => acc + o.votes_count, 0);
      return { ...p, total_votes, options };
    });
  });

  if (basePolls.length === 0) return [];
  const votes = db
    .prepare('SELECT poll_id, option_id FROM poll_votes WHERE voter_key = ?')
    .all(voterKey) as { poll_id: string; option_id: string }[];
  const voteMap = new Map(votes.map((v) => [v.poll_id, v.option_id]));

  return basePolls.map((p) => ({
    ...p,
    user_voted_option_id: voteMap.get(p.id) ?? null,
  }));
}

function queryJobsItems() {
  return getCached('jobs:active', () =>
    db.prepare('SELECT * FROM jobs WHERE is_active = 1 ORDER BY created_at DESC').all()
  );
}

function queryNoticesItems() {
  return getCached('notices:active', () =>
    db
      .prepare(
        `SELECT n.*,
                (SELECT COUNT(*) FROM notice_reactions nr WHERE nr.notice_id = n.id) as reactions_count,
                (SELECT COUNT(*) FROM notice_comments nc WHERE nc.notice_id = n.id AND nc.status = 'approved') as comments_count
         FROM notices n
         WHERE n.is_active = 1
         ORDER BY n.published_at DESC`
      )
      .all()
  );
}

publicRouter.get('/home', (req: AuthedRequest, res) => {
  const period = String(req.query.mostReadPeriod || 'today');
  const voterKey = req.user?.id || req.ip || 'anon';
  const articlesPayload = queryArticlesList({ limit: '40', page: '1' });

  res.json({
    articles: articlesPayload.items,
    mostRead: queryMostReadItems(period),
    trending: queryTrendingItems(),
    albums: queryPhotosItems(),
    polls: queryPollsForVoter(voterKey),
    jobs: queryJobsItems(),
    notices: queryNoticesItems(),
  });
});

publicRouter.get('/articles', (req, res) => {
  res.json(queryArticlesList(req.query as Record<string, unknown>));
});

publicRouter.get('/most-read', (req, res) => {
  res.json({ items: queryMostReadItems(String(req.query.period || 'today')) });
});

publicRouter.get('/trending', (_req, res) => {
  res.json({ items: queryTrendingItems() });
});

publicRouter.get('/articles/:slug', (req: AuthedRequest, res) => {
  const rawSlug = String(req.params.slug || '');
  let slug = rawSlug;
  try {
    slug = decodeURIComponent(rawSlug);
  } catch {
    slug = rawSlug;
  }
  const row = db
    .prepare(
      `SELECT ${ARTICLE_SELECT_COLUMNS}, a.blocks_json, a.body_text, a.seo_title, a.meta_description, a.focus_keyword, a.canonical_url
       ${ARTICLE_FROM_JOINS}
       WHERE a.slug = ? AND a.deleted_at IS NULL`
    )
    .get(slug) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'সংবাদটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  // Only allow non-published if staff
  const isStaff = req.user && (req.user.permissions.includes('edit_article') || req.user.roles.includes('Super Admin'));
  if (row.status !== 'published' && !isStaff) {
    res.status(404).json({ error: 'সংবাদটি এখনো প্রকাশিত হয়নি।' });
    return;
  }

  const articleId = String(row.id);

  const shouldTrack = req.query.track !== '0';
  if (row.status === 'published' && shouldTrack) {
    const forwardedIp = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const sessionKey = req.user?.id || req.sessionId || forwardedIp || req.ip || 'anon';
    const categorySlug = String(row.category_slug || '');
    const ua = String(req.headers['user-agent'] || '');
    const referer = String(req.headers.referer || 'direct');
    row.views = Number(row.views || 0) + 1;

    setImmediate(() => {
      try {
        const seenBefore = db
          .prepare(
            "SELECT 1 FROM analytics_events WHERE event_type = 'article_view' AND article_id = ? AND session_key = ? LIMIT 1"
          )
          .get(articleId, sessionKey);
        if (seenBefore) {
          db.prepare('UPDATE articles SET views = views + 1 WHERE id = ?').run(articleId);
        } else {
          db.prepare('UPDATE articles SET views = views + 1, unique_views = unique_views + 1 WHERE id = ?').run(articleId);
        }
        const device = /mobile|android|iphone/i.test(ua) ? 'mobile' : /ipad|tablet/i.test(ua) ? 'tablet' : 'desktop';
        const browser = /chrome/i.test(ua)
          ? 'Chrome'
          : /safari/i.test(ua)
            ? 'Safari'
            : /firefox/i.test(ua)
              ? 'Firefox'
              : 'Other';
        db.prepare(
          'INSERT INTO analytics_events (id, event_type, article_id, category_slug, device_type, browser, referrer, session_key) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(
          crypto.randomUUID(),
          'article_view',
          articleId,
          categorySlug,
          device,
          browser,
          referer,
          sessionKey
        );
      } catch {
        // Background view tracking must never disrupt article delivery
      }
    });
  }

  if (req.user) {
    const readerId = req.user.id;
    setImmediate(() => {
      try {
        db.prepare(
          `INSERT INTO reading_history (id, article_id, user_id, read_at)
           VALUES (?, ?, ?, datetime('now'))
           ON CONFLICT(article_id, user_id) DO UPDATE SET read_at = datetime('now')`
        ).run(crypto.randomUUID(), articleId, readerId);
      } catch {
        // Non-fatal background reading history update
      }
    });
  }

  const tags = db
    .prepare('SELECT t.id, t.name, t.slug FROM tags t JOIN article_tags at ON at.tag_id = t.id WHERE at.article_id = ?')
    .all(articleId);

  const corrections = db
    .prepare('SELECT * FROM corrections WHERE article_id = ? ORDER BY created_at DESC')
    .all(articleId);

  const rxRows = db
    .prepare('SELECT reaction_type, COUNT(*) as count FROM reactions WHERE article_id = ? GROUP BY reaction_type')
    .all(articleId) as { reaction_type: string; count: number }[];
  const reactions: Record<string, number> = { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
  for (const r of rxRows) reactions[r.reaction_type] = r.count;

  let user_reaction: string | null = null;
  let is_bookmarked = false;
  let is_following_author = false;
  if (req.user) {
    const ur = db
      .prepare('SELECT reaction_type FROM reactions WHERE article_id = ? AND user_id = ?')
      .get(articleId, req.user.id) as { reaction_type: string } | undefined;
    user_reaction = ur?.reaction_type ?? null;
    const bm = db
      .prepare('SELECT id FROM bookmarks WHERE article_id = ? AND user_id = ?')
      .get(articleId, req.user.id);
    is_bookmarked = !!bm;
    const fa = db
      .prepare(
        `SELECT 1 FROM user_follows
         WHERE user_id = ?
           AND ((target_type = 'author' AND target_id = ?) OR (target_type = 'user' AND target_id = (SELECT user_id FROM authors WHERE id = ?)))
         LIMIT 1`
      )
      .get(req.user.id, String(row.author_id), String(row.author_id));
    is_following_author = !!fa;
  }

  const viewerId = req.user?.id || '';
  const rawComments = db
    .prepare(
      `SELECT cm.*, u.name as user_name, u.avatar_url as user_avatar,
        COALESCE(u.is_blue_verified, 0) as user_is_blue_verified,
        EXISTS (
          SELECT 1 FROM user_roles ur
          JOIN roles rl ON rl.id = ur.role_id
          WHERE ur.user_id = cm.user_id AND rl.name = 'Super Admin'
        ) as user_is_super_admin,
        cl_viewer.reaction_type as user_reaction,
        CASE WHEN cl_viewer.reaction_type IS NOT NULL THEN 1 ELSE 0 END as user_liked
       FROM comments cm
       JOIN users u ON u.id = cm.user_id
       LEFT JOIN comment_likes cl_viewer ON cl_viewer.comment_id = cm.id AND cl_viewer.user_id = ?
       WHERE cm.article_id = ? AND cm.status = 'approved'
       ORDER BY cm.created_at ASC`
    )
    .all(viewerId, articleId) as Record<string, unknown>[];

  const cmtRxRows = db
    .prepare(
      `SELECT cl.comment_id, cl.reaction_type, COUNT(*) as count
       FROM comment_likes cl
       JOIN comments cm ON cm.id = cl.comment_id
       WHERE cm.article_id = ? AND cm.status = 'approved'
       GROUP BY cl.comment_id, cl.reaction_type`
    )
    .all(articleId) as { comment_id: string; reaction_type: string; count: number }[];

  const cmtRxMap = new Map<string, Record<string, number>>();
  for (const r of cmtRxRows) {
    const cur = cmtRxMap.get(r.comment_id) || { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
    cur[r.reaction_type] = r.count;
    cmtRxMap.set(r.comment_id, cur);
  }

  const comments = rawComments.map((cm) => {
    const reactions = cmtRxMap.get(String(cm.id)) || { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
    const totalCount = Object.values(reactions).reduce((acc, n) => acc + n, 0);
    return {
      ...cm,
      likes_count: totalCount,
      reactions,
      user_reaction: cm.user_reaction ? String(cm.user_reaction) : null,
      user_liked: Boolean(cm.user_reaction),
    };
  });

  const sameCatRelated = db
    .prepare(
      `${ARTICLE_SELECT}
       WHERE a.status = 'published' AND a.deleted_at IS NULL AND a.id != ? AND a.category_id = ?
       ORDER BY a.published_at DESC LIMIT 6`
    )
    .all(articleId, String(row.category_id)) as Record<string, unknown>[];

  const related = [...sameCatRelated];
  if (related.length < 4) {
    const excludeIds = [articleId, ...related.map((r) => String(r.id))];
    const placeholders = excludeIds.map(() => '?').join(', ');
    const moreRecent = db
      .prepare(
        `${ARTICLE_SELECT}
         WHERE a.status = 'published' AND a.deleted_at IS NULL AND a.id NOT IN (${placeholders})
         ORDER BY a.published_at DESC LIMIT ?`
      )
      .all(...excludeIds, 6 - related.length) as Record<string, unknown>[];
    related.push(...moreRecent);
  }

  const moreFromAuthor = db
    .prepare(
      `${ARTICLE_SELECT}
       WHERE a.status = 'published' AND a.deleted_at IS NULL AND a.id != ? AND a.author_id = ?
       ORDER BY a.published_at DESC LIMIT 4`
    )
    .all(articleId, String(row.author_id));

  let blocks = [];
  try {
    blocks = JSON.parse(String(row.blocks_json || '[]'));
  } catch {
    blocks = [];
  }

  res.json({
    article: {
      ...row,
      blocks,
      tags,
      corrections,
      reactions,
      user_reaction,
      is_bookmarked,
      is_following_author,
    },
    comments,
    related,
    moreFromAuthor,
  });
});

publicRouter.post('/articles/:id/share', (req, res) => {
  db.prepare('UPDATE articles SET shares = shares + 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

publicRouter.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  const category = String(req.query.category || '').trim();
  const author = String(req.query.author || '').trim();
  const sort = String(req.query.sort || 'newest');

  if (q && req.query.track === '1') {
    db.prepare(
      'INSERT INTO analytics_events (id, event_type, search_query) VALUES (?, ?, ?)'
    ).run(crypto.randomUUID(), 'search', q);
  }

  const where: string[] = ["a.status = 'published'", 'a.deleted_at IS NULL'];
  const params: string[] = [];

  if (q) {
    where.push('(a.headline LIKE ? OR a.subheadline LIKE ? OR a.body_text LIKE ? OR a.location_tag LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (category) {
    where.push('c.slug = ?');
    params.push(category);
  }
  if (author) {
    where.push('a.author_id = ?');
    params.push(author);
  }

  const orderBy = sort === 'relevance' || sort === 'views' ? 'ORDER BY a.views DESC' : 'ORDER BY a.published_at DESC';
  const items = db
    .prepare(`${ARTICLE_SELECT} WHERE ${where.join(' AND ')} ${orderBy} LIMIT 30`)
    .all(...params);

  const trendingQueries = db
    .prepare(
      `SELECT search_query as query, COUNT(*) as count
       FROM analytics_events
       WHERE event_type = 'search' AND search_query IS NOT NULL AND search_query != ''
       GROUP BY search_query ORDER BY count DESC LIMIT 6`
    )
    .all();

  res.json({
    items,
    trendingQueries:
      (trendingQueries as unknown[]).length > 0
        ? trendingQueries
        : [
            { query: 'ফুলবাড়ীয়া', count: 12 },
            { query: 'খিরু নদী', count: 9 },
            { query: 'আমন ধান', count: 8 },
            { query: 'ক্রিকেট', count: 7 },
            { query: 'স্বাস্থ্যসেবা', count: 5 },
          ],
  });
});

publicRouter.get('/archive', (_req, res) => {
  const dates = db
    .prepare(
      `SELECT substr(published_at, 1, 10) as day, COUNT(*) as count
       FROM articles
       WHERE status = 'published' AND deleted_at IS NULL AND published_at IS NOT NULL
       GROUP BY day ORDER BY day DESC LIMIT 60`
    )
    .all();
  res.json({ dates });
});

publicRouter.get('/authors', (_req, res) => {
  const items = db
    .prepare(
      `SELECT au.id, au.user_id, COALESCE(u_au.name, au.name) as name,
              CASE
                WHEN COALESCE(u_au.show_designation, 1) = 0 THEN ''
                WHEN u_au.designation IS NOT NULL THEN TRIM(u_au.designation)
                ELSE au.designation
              END as designation,
              COALESCE(u_au.bio, au.bio) as bio, COALESCE(u_au.avatar_url, au.avatar_url) as avatar_url,
              COALESCE(NULLIF(TRIM(u_au.address), ''), au.location) as location, au.email,
              COALESCE(u_au.is_blue_verified, 0) as is_blue_verified,
              EXISTS (
                SELECT 1 FROM user_roles ur
                JOIN roles rl ON rl.id = ur.role_id
                WHERE ur.user_id = au.user_id AND rl.name = 'Super Admin'
              ) as is_super_admin,
              (SELECT COUNT(*) FROM articles a WHERE a.author_id = au.id AND a.status = 'published' AND a.deleted_at IS NULL) as article_count
       FROM authors au
       LEFT JOIN users u_au ON u_au.id = au.user_id
       ORDER BY article_count DESC`
    )
    .all();
  res.json({ items });
});

publicRouter.get('/authors/:id', (req: AuthedRequest, res) => {
  const authorParam = String(req.params.id || '').trim();
  const row = db
    .prepare(
      `SELECT au.id, au.user_id, COALESCE(u_au.name, au.name) as name,
              CASE
                WHEN COALESCE(u_au.show_designation, 1) = 0 THEN ''
                WHEN u_au.designation IS NOT NULL THEN TRIM(u_au.designation)
                ELSE au.designation
              END as designation,
              COALESCE(u_au.bio, au.bio) as bio, COALESCE(u_au.avatar_url, au.avatar_url) as avatar_url,
              COALESCE(NULLIF(TRIM(u_au.address), ''), au.location) as location, au.email,
              COALESCE(u_au.is_blue_verified, 0) as is_blue_verified,
              u_au.phone as u_phone, u_au.show_phone as u_show_phone,
              u_au.whatsapp_number as u_whatsapp, u_au.show_whatsapp as u_show_whatsapp,
              u_au.facebook_url as u_facebook, u_au.show_facebook as u_show_facebook
       FROM authors au
       LEFT JOIN users u_au ON u_au.id = au.user_id
       WHERE au.id = ? OR au.user_id = ?
       LIMIT 1`
    )
    .get(authorParam, authorParam) as
    | {
        id: string;
        user_id: string | null;
        name: string;
        designation: string;
        bio: string | null;
        avatar_url: string | null;
        location: string | null;
        email: string | null;
        is_blue_verified: number;
        u_phone: string | null;
        u_show_phone: number | null;
        u_whatsapp: string | null;
        u_show_whatsapp: number | null;
        u_facebook: string | null;
        u_show_facebook: number | null;
      }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'প্রতিবেদক বা লেখকের প্রোফাইল পাওয়া যায়নি।' });
    return;
  }

  const roles = row.user_id
    ? (
        db
          .prepare('SELECT r.name FROM roles r JOIN user_roles ur ON ur.role_id = r.id WHERE ur.user_id = ?')
          .all(row.user_id) as { name: string }[]
      ).map((r) => r.name)
    : [];

  const followerRow = db
    .prepare(
      `SELECT COUNT(DISTINCT uf.user_id) as c
       FROM user_follows uf
       WHERE (uf.target_type = 'author' AND uf.target_id = ?)
          OR (? IS NOT NULL AND uf.target_type = 'user' AND uf.target_id = ?)`
    )
    .get(row.id, row.user_id, row.user_id) as { c: number };

  let is_following = false;
  if (req.user) {
    const fRow = db
      .prepare(
        `SELECT 1 FROM user_follows
         WHERE user_id = ?
           AND ((target_type = 'author' AND target_id = ?) OR (? IS NOT NULL AND target_type = 'user' AND target_id = ?))
         LIMIT 1`
      )
      .get(req.user.id, row.id, row.user_id, row.user_id);
    is_following = !!fRow;
  }

  const articles = db
    .prepare(
      `${ARTICLE_SELECT}
       WHERE a.author_id = ? AND a.status = 'published' AND a.deleted_at IS NULL
       ORDER BY a.published_at DESC LIMIT 50`
    )
    .all(row.id);

  res.json({
    profile: {
      id: row.id,
      user_id: row.user_id,
      name: row.name,
      designation: row.designation,
      bio: row.bio,
      avatar_url: row.avatar_url,
      location: row.location,
      email: row.email,
      phone: row.user_id && row.u_show_phone !== 0 ? row.u_phone : null,
      whatsapp_number: row.user_id && row.u_show_whatsapp !== 0 ? row.u_whatsapp : null,
      facebook_url: row.user_id && row.u_show_facebook !== 0 ? row.u_facebook : null,
      roles,
      is_blue_verified: row.is_blue_verified ? 1 : 0,
      is_super_admin: roles.includes('Super Admin') ? 1 : 0,
      follower_count: followerRow.c,
      is_following,
      article_count: articles.length,
      articles,
    },
  });
});

publicRouter.post('/articles/:id/report', rateLimit(10, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    reason: z.string().trim().min(3, 'রিপোর্টের কারণ নির্বাচন বা উল্লেখ করুন।').max(200),
    details: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'রিপোর্টের তথ্য সঠিক নয়।' });
    return;
  }

  const articleId = String(req.params.id);
  const article = db
    .prepare('SELECT id, headline FROM articles WHERE id = ? AND deleted_at IS NULL')
    .get(articleId) as { id: string; headline: string } | undefined;
  if (!article) {
    res.status(404).json({ error: 'সংবাদটি পাওয়া যায়নি।' });
    return;
  }

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO article_reports (id, article_id, user_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, articleId, req.user?.id ?? null, parsed.data.reason, parsed.data.details || null, 'pending', nowIso);

  const superAdmins = db
    .prepare(
      "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.name = 'Super Admin'"
    )
    .all() as { id: string }[];
  const insNotif = db.prepare(
    'INSERT INTO notifications (id, user_id, title, message, link_url, notif_type, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  );
  for (const sa of superAdmins) {
    insNotif.run(
      crypto.randomUUID(),
      sa.id,
      'পোস্টে নতুন রিপোর্ট এসেছে',
      `${article.headline} — কারণ: ${parsed.data.reason}`,
      '/admin?tab=reports',
      'system',
      nowIso
    );
  }

  res.status(201).json({ ok: true, id });
});

publicRouter.get('/photos', (_req, res) => {
  res.json({ items: queryPhotosItems() });
});

publicRouter.get('/polls', (req: AuthedRequest, res) => {
  const voterKey = req.user?.id || req.ip || 'anon';
  res.json({ items: queryPollsForVoter(voterKey) });
});

publicRouter.post('/polls/:id/vote', rateLimit(30, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({ option_id: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'সঠিক অপশন নির্বাচন করুন।' });
    return;
  }
  const pollId = String(req.params.id);
  const voterKey = req.user?.id || req.ip || 'anon';

  const opt = db.prepare('SELECT id FROM poll_options WHERE id = ? AND poll_id = ?').get(parsed.data.option_id, pollId);
  if (!opt) {
    res.status(404).json({ error: 'ভোটের অপশন পাওয়া যায়নি।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, option_id FROM poll_votes WHERE poll_id = ? AND voter_key = ?')
    .get(pollId, voterKey) as { id: string; option_id: string } | undefined;

  if (!existing) {
    db.prepare('INSERT INTO poll_votes (id, poll_id, option_id, voter_key) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      pollId,
      parsed.data.option_id,
      voterKey
    );
    db.prepare('UPDATE poll_options SET votes_count = votes_count + 1 WHERE id = ?').run(parsed.data.option_id);
    res.json({ ok: true, action: 'added', user_voted_option_id: parsed.data.option_id });
    return;
  }

  if (existing.option_id === parsed.data.option_id) {
    db.prepare('DELETE FROM poll_votes WHERE id = ?').run(existing.id);
    db.prepare('UPDATE poll_options SET votes_count = MAX(0, votes_count - 1) WHERE id = ?').run(existing.option_id);
    res.json({ ok: true, action: 'removed', user_voted_option_id: null });
    return;
  }

  db.prepare('UPDATE poll_votes SET option_id = ? WHERE id = ?').run(parsed.data.option_id, existing.id);
  db.prepare('UPDATE poll_options SET votes_count = MAX(0, votes_count - 1) WHERE id = ?').run(existing.option_id);
  db.prepare('UPDATE poll_options SET votes_count = votes_count + 1 WHERE id = ?').run(parsed.data.option_id);
  res.json({ ok: true, action: 'changed', user_voted_option_id: parsed.data.option_id });
});

publicRouter.get('/jobs', (_req, res) => {
  res.json({ items: queryJobsItems() });
});

publicRouter.get('/notices', (_req, res) => {
  res.json({ items: queryNoticesItems() });
});

publicRouter.get('/notices/:id', (req: AuthedRequest, res) => {
  const noticeId = String(req.params.id || '').trim();
  const notice = db.prepare('SELECT * FROM notices WHERE id = ?').get(noticeId) as
    | Record<string, unknown>
    | undefined;
  const isSuperAdmin = Boolean(req.user?.roles.includes('Super Admin'));
  if (!notice || (notice.is_active !== 1 && !isSuperAdmin)) {
    res.status(404).json({ error: 'নোটিশটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const rxRows = db
    .prepare('SELECT reaction_type, COUNT(*) as count FROM notice_reactions WHERE notice_id = ? GROUP BY reaction_type')
    .all(noticeId) as { reaction_type: string; count: number }[];
  const reactions: Record<string, number> = { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
  for (const r of rxRows) reactions[r.reaction_type] = r.count;

  let user_reaction: string | null = null;
  if (req.user) {
    const ur = db
      .prepare('SELECT reaction_type FROM notice_reactions WHERE notice_id = ? AND user_id = ?')
      .get(noticeId, req.user.id) as { reaction_type: string } | undefined;
    user_reaction = ur?.reaction_type ?? null;
  }

  const comments = db
    .prepare(
      `SELECT nc.*, u.name as user_name, u.avatar_url as user_avatar,
              COALESCE(u.is_blue_verified, 0) as user_is_blue_verified,
              EXISTS (
                SELECT 1 FROM user_roles ur
                JOIN roles rl ON rl.id = ur.role_id
                WHERE ur.user_id = nc.user_id AND rl.name = 'Super Admin'
              ) as user_is_super_admin
       FROM notice_comments nc
       JOIN users u ON u.id = nc.user_id
       WHERE nc.notice_id = ? AND nc.status = 'approved'
       ORDER BY nc.created_at ASC`
    )
    .all(noticeId);

  res.json({
    notice: {
      ...notice,
      reactions,
      user_reaction,
    },
    comments,
  });
});

publicRouter.post('/notices/:id/react', requireAuth, rateLimit(30, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({ reaction_type: z.enum(['like', 'love', 'wow', 'sad', 'angry']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ প্রতিক্রিয়া।' });
    return;
  }

  const noticeId = String(req.params.id || '').trim();
  const notice = db.prepare('SELECT id FROM notices WHERE id = ? AND is_active = 1').get(noticeId);
  if (!notice) {
    res.status(404).json({ error: 'নোটিশটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, reaction_type FROM notice_reactions WHERE notice_id = ? AND user_id = ?')
    .get(noticeId, req.user!.id) as { id: string; reaction_type: string } | undefined;

  let action: 'added' | 'changed' | 'removed' = 'added';
  let userReaction: string | null = parsed.data.reaction_type;

  if (!existing) {
    db.prepare('INSERT INTO notice_reactions (id, notice_id, user_id, reaction_type) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      noticeId,
      req.user!.id,
      parsed.data.reaction_type
    );
  } else if (existing.reaction_type === parsed.data.reaction_type) {
    db.prepare('DELETE FROM notice_reactions WHERE id = ?').run(existing.id);
    action = 'removed';
    userReaction = null;
  } else {
    db.prepare('UPDATE notice_reactions SET reaction_type = ? WHERE id = ?').run(
      parsed.data.reaction_type,
      existing.id
    );
    action = 'changed';
  }

  const rows = db
    .prepare('SELECT reaction_type, COUNT(*) as count FROM notice_reactions WHERE notice_id = ? GROUP BY reaction_type')
    .all(noticeId) as { reaction_type: string; count: number }[];
  const reactions: Record<string, number> = { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
  for (const r of rows) reactions[r.reaction_type] = r.count;

  res.json({ ok: true, action, reactions, user_reaction: userReaction });
});

publicRouter.post('/notices/:id/comments', requireAuth, rateLimit(10, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    parent_id: z.string().nullable().optional(),
    content: z.string().trim().min(2, 'মন্তব্য কমপক্ষে ২ অক্ষরের হতে হবে।').max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'মন্তব্য সঠিক নয়।' });
    return;
  }

  const noticeId = String(req.params.id || '').trim();
  const notice = db.prepare('SELECT id FROM notices WHERE id = ? AND is_active = 1').get(noticeId);
  if (!notice) {
    res.status(404).json({ error: 'নোটিশটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO notice_comments (id, notice_id, user_id, parent_id, content, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, noticeId, req.user!.id, parsed.data.parent_id ?? null, parsed.data.content, 'approved', nowIso);

  const created = db
    .prepare(
      `SELECT nc.*, u.name as user_name, u.avatar_url as user_avatar,
              COALESCE(u.is_blue_verified, 0) as user_is_blue_verified,
              EXISTS (
                SELECT 1 FROM user_roles ur
                JOIN roles rl ON rl.id = ur.role_id
                WHERE ur.user_id = nc.user_id AND rl.name = 'Super Admin'
              ) as user_is_super_admin
       FROM notice_comments nc JOIN users u ON u.id = nc.user_id WHERE nc.id = ?`
    )
    .get(id);

  res.status(201).json({ comment: created });
});

publicRouter.delete('/notices/comments/:commentId', requireAuth, (req: AuthedRequest, res) => {
  const commentId = String(req.params.commentId || '').trim();
  const existing = db.prepare('SELECT id, user_id FROM notice_comments WHERE id = ?').get(commentId) as
    | { id: string; user_id: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'মন্তব্যটি পাওয়া যায়নি।' });
    return;
  }

  const canModerate =
    existing.user_id === req.user!.id ||
    req.user!.roles.includes('Super Admin') ||
    req.user!.permissions.includes('manage_comments');
  if (!canModerate) {
    res.status(403).json({ error: 'এই মন্তব্য মুছে ফেলার অনুমতি নেই।' });
    return;
  }

  db.prepare('DELETE FROM notice_comments WHERE id = ? OR parent_id = ?').run(commentId, commentId);
  res.json({ ok: true });
});

publicRouter.get('/pages/:slug', (req, res) => {
  const page = db.prepare('SELECT * FROM pages WHERE slug = ?').get(req.params.slug);
  if (!page) {
    res.status(404).json({ error: 'পাতাটি পাওয়া যায়নি।' });
    return;
  }
  res.json({ page });
});

publicRouter.post('/newsletter/subscribe', rateLimit(10, 60000), (req, res) => {
  const schema = z.object({
    email: z.string().email('সঠিক ইমেইল ঠিকানা দিন।'),
    frequency: z.enum(['daily', 'weekly', 'breaking']).default('daily'),
    category_slug: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'অবৈধ তথ্য।' });
    return;
  }
  db.prepare(
    `INSERT INTO newsletter_subscribers (id, email, frequency, category_slug, status)
     VALUES (?, ?, ?, ?, 'active')
     ON CONFLICT(email) DO UPDATE SET frequency = excluded.frequency, status = 'active'`
  ).run(crypto.randomUUID(), parsed.data.email.toLowerCase(), parsed.data.frequency, parsed.data.category_slug ?? null);

  res.json({ ok: true, message: 'নিউজলেটার সাবস্ক্রিপশন সফল হয়েছে!' });
});

publicRouter.post('/ads/:id/click', (req, res) => {
  db.prepare('UPDATE advertisements SET clicks = clicks + 1 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

publicRouter.post('/comments', requireAuth, rateLimit(10, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    article_id: z.string().min(1),
    parent_id: z.string().nullable().optional(),
    content: z.string().trim().min(2, 'মন্তব্য কমপক্ষে ২ অক্ষরের হতে হবে।').max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'মন্তব্য সঠিক নয়।' });
    return;
  }

  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  db.prepare(
    'INSERT INTO comments (id, article_id, user_id, parent_id, content, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, parsed.data.article_id, req.user!.id, parsed.data.parent_id ?? null, parsed.data.content, 'approved', nowIso);

  // Notify parent comment author if reply
  if (parsed.data.parent_id) {
    const parent = db.prepare('SELECT user_id FROM comments WHERE id = ?').get(parsed.data.parent_id) as
      | { user_id: string }
      | undefined;
    if (parent && parent.user_id !== req.user!.id) {
      const art = db
        .prepare(
          'SELECT a.slug, c.slug as category_slug FROM articles a JOIN categories c ON c.id = a.category_id WHERE a.id = ?'
        )
        .get(parsed.data.article_id) as { slug: string; category_slug: string } | undefined;
      const linkUrl = art ? `/${art.category_slug}/${art.slug}` : null;
      db.prepare(
        'INSERT INTO notifications (id, user_id, title, message, link_url, notif_type, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
      ).run(
        crypto.randomUUID(),
        parent.user_id,
        'আপনার মন্তব্যে নতুন উত্তর এসেছে',
        `${req.user!.name} আপনার মন্তব্যের উত্তর দিয়েছেন।`,
        linkUrl,
        'comment_reply',
        nowIso
      );
    }
  }

  const created = db
    .prepare(
      `SELECT cm.*, u.name as user_name, u.avatar_url as user_avatar,
              COALESCE(u.is_blue_verified, 0) as user_is_blue_verified,
              EXISTS (
                SELECT 1 FROM user_roles ur
                JOIN roles rl ON rl.id = ur.role_id
                WHERE ur.user_id = cm.user_id AND rl.name = 'Super Admin'
              ) as user_is_super_admin
       FROM comments cm JOIN users u ON u.id = cm.user_id WHERE cm.id = ?`
    )
    .get(id);
  res.status(201).json({ comment: created });
});

publicRouter.patch('/comments/:id', requireAuth, rateLimit(20, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    content: z.string().trim().min(2, 'মন্তব্য কমপক্ষে ২ অক্ষরের হতে হবে।').max(1500),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'মন্তব্য সঠিক নয়।' });
    return;
  }
  const commentId = String(req.params.id);
  const cmt = db.prepare('SELECT id, user_id FROM comments WHERE id = ?').get(commentId) as
    | { id: string; user_id: string }
    | undefined;
  if (!cmt) {
    res.status(404).json({ error: 'মন্তব্য পাওয়া যায়নি।' });
    return;
  }
  if (cmt.user_id !== req.user!.id) {
    res.status(403).json({ error: 'আপনি শুধুমাত্র নিজের মন্তব্য সম্পাদনা করতে পারবেন।' });
    return;
  }
  db.prepare('UPDATE comments SET content = ? WHERE id = ?').run(parsed.data.content, commentId);
  res.json({ ok: true, id: commentId, content: parsed.data.content });
});

publicRouter.post('/comments/:id/like', requireAuth, rateLimit(40, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    reaction_type: z.enum(['like', 'love', 'wow', 'sad', 'angry']).default('like'),
  });
  const parsed = schema.safeParse(req.body || {});
  const reactionType = parsed.success ? parsed.data.reaction_type : 'like';

  const commentId = String(req.params.id);
  const cmt = db.prepare('SELECT id, likes_count FROM comments WHERE id = ?').get(commentId) as
    | { id: string; likes_count: number }
    | undefined;
  if (!cmt) {
    res.status(404).json({ error: 'মন্তব্য পাওয়া যায়নি।' });
    return;
  }

  const existing = db
    .prepare('SELECT reaction_type FROM comment_likes WHERE comment_id = ? AND user_id = ?')
    .get(commentId, req.user!.id) as { reaction_type: string } | undefined;

  let action: 'added' | 'changed' | 'removed' = 'added';
  let userReaction: string | null = reactionType;

  if (!existing) {
    db.prepare('INSERT INTO comment_likes (comment_id, user_id, reaction_type) VALUES (?, ?, ?)').run(
      commentId,
      req.user!.id,
      reactionType
    );
  } else if (existing.reaction_type === reactionType) {
    db.prepare('DELETE FROM comment_likes WHERE comment_id = ? AND user_id = ?').run(commentId, req.user!.id);
    action = 'removed';
    userReaction = null;
  } else {
    db.prepare('UPDATE comment_likes SET reaction_type = ? WHERE comment_id = ? AND user_id = ?').run(
      reactionType,
      commentId,
      req.user!.id
    );
    action = 'changed';
  }

  const rxRows = db
    .prepare('SELECT reaction_type, COUNT(*) as count FROM comment_likes WHERE comment_id = ? GROUP BY reaction_type')
    .all(commentId) as { reaction_type: string; count: number }[];
  const reactions: Record<string, number> = { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
  let totalLikes = 0;
  for (const r of rxRows) {
    reactions[r.reaction_type] = r.count;
    totalLikes += r.count;
  }

  db.prepare('UPDATE comments SET likes_count = ? WHERE id = ?').run(totalLikes, commentId);
  res.json({
    ok: true,
    likes_count: totalLikes,
    user_liked: Boolean(userReaction),
    user_reaction: userReaction,
    reactions,
    action,
  });
});

publicRouter.post('/comments/:id/report', requireAuth, rateLimit(10, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    reason: z.string().trim().min(2, 'রিপোর্টের কারণ নির্বাচন বা উল্লেখ করুন।').max(200).optional(),
    details: z.string().trim().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'রিপোর্টের তথ্য সঠিক নয়।' });
    return;
  }

  const commentId = String(req.params.id);
  const cmt = db
    .prepare(
      `SELECT cm.id, cm.article_id, cm.content, a.headline as article_headline
       FROM comments cm
       JOIN articles a ON a.id = cm.article_id
       WHERE cm.id = ?`
    )
    .get(commentId) as { id: string; article_id: string; content: string; article_headline: string } | undefined;

  if (!cmt) {
    res.status(404).json({ error: 'মন্তব্যটি খুঁজে পাওয়া যায়নি।' });
    return;
  }

  const reason = parsed.data.reason || 'অনুপযুক্ত বা আপত্তিকর মন্তব্য';
  const details = parsed.data.details || null;
  const reportId = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  db.prepare(
    'INSERT INTO comment_reports (id, comment_id, article_id, user_id, reason, details, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(reportId, cmt.id, cmt.article_id, req.user!.id, reason, details, 'pending', nowIso);

  db.prepare('UPDATE comments SET reports_count = reports_count + 1 WHERE id = ?').run(cmt.id);

  const superAdmins = db
    .prepare(
      "SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id = u.id JOIN roles r ON r.id = ur.role_id WHERE r.name = 'Super Admin'"
    )
    .all() as { id: string }[];
  const insNotif = db.prepare(
    'INSERT INTO notifications (id, user_id, title, message, link_url, notif_type, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)'
  );
  const snippet = cmt.content.length > 70 ? `${cmt.content.slice(0, 70)}…` : cmt.content;
  for (const sa of superAdmins) {
    insNotif.run(
      crypto.randomUUID(),
      sa.id,
      'মন্তব্যে নতুন রিপোর্ট এসেছে',
      `"${snippet}" — কারণ: ${reason}`,
      '/admin?tab=reports',
      'system',
      nowIso
    );
  }

  res.status(201).json({ ok: true, id: reportId });
});

publicRouter.delete('/comments/:id', requireAuth, (req: AuthedRequest, res) => {
  const cmt = db.prepare('SELECT user_id FROM comments WHERE id = ?').get(req.params.id) as
    | { user_id: string }
    | undefined;
  if (!cmt) {
    res.status(404).json({ error: 'মন্তব্য পাওয়া যায়নি।' });
    return;
  }
  const canModerate = req.user!.permissions.includes('manage_comments') || req.user!.roles.includes('Super Admin');
  if (cmt.user_id !== req.user!.id && !canModerate) {
    res.status(403).json({ error: 'আপনি এই মন্তব্য মুছতে পারবেন না।' });
    return;
  }
  db.prepare('DELETE FROM comments WHERE id = ? OR parent_id = ?').run(req.params.id, req.params.id);
  res.json({ ok: true });
});

publicRouter.post('/reactions', requireAuth, rateLimit(40, 60000), (req: AuthedRequest, res) => {
  const schema = z.object({
    article_id: z.string().min(1),
    reaction_type: z.enum(['like', 'love', 'wow', 'sad', 'angry']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ প্রতিক্রিয়া।' });
    return;
  }

  const existing = db
    .prepare('SELECT id, reaction_type FROM reactions WHERE article_id = ? AND user_id = ?')
    .get(parsed.data.article_id, req.user!.id) as { id: string; reaction_type: string } | undefined;

  let action: 'added' | 'changed' | 'removed' = 'added';
  let userReaction: string | null = parsed.data.reaction_type;

  if (!existing) {
    db.prepare('INSERT INTO reactions (id, article_id, user_id, reaction_type) VALUES (?, ?, ?, ?)').run(
      crypto.randomUUID(),
      parsed.data.article_id,
      req.user!.id,
      parsed.data.reaction_type
    );
  } else if (existing.reaction_type === parsed.data.reaction_type) {
    db.prepare('DELETE FROM reactions WHERE id = ?').run(existing.id);
    action = 'removed';
    userReaction = null;
  } else {
    db.prepare('UPDATE reactions SET reaction_type = ? WHERE id = ?').run(parsed.data.reaction_type, existing.id);
    action = 'changed';
  }

  const rxRows = db
    .prepare('SELECT reaction_type, COUNT(*) as count FROM reactions WHERE article_id = ? GROUP BY reaction_type')
    .all(parsed.data.article_id) as { reaction_type: string; count: number }[];
  const reactions: Record<string, number> = { like: 0, love: 0, wow: 0, sad: 0, angry: 0 };
  for (const r of rxRows) reactions[r.reaction_type] = r.count;

  res.json({ reactions, user_reaction: userReaction, action });
});

publicRouter.post('/bookmarks', requireAuth, (req: AuthedRequest, res) => {
  const schema = z.object({ article_id: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ অনুরোধ।' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM bookmarks WHERE article_id = ? AND user_id = ?')
    .get(parsed.data.article_id, req.user!.id) as { id: string } | undefined;
  if (existing) {
    db.prepare('DELETE FROM bookmarks WHERE id = ?').run(existing.id);
    res.json({ is_bookmarked: false });
  } else {
    db.prepare('INSERT INTO bookmarks (id, article_id, user_id) VALUES (?, ?, ?)').run(
      crypto.randomUUID(),
      parsed.data.article_id,
      req.user!.id
    );
    res.json({ is_bookmarked: true });
  }
});

// Helper re-export to ensure slugifyText stays used cleanly
export { slugifyText };
