import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BadgeCheck,
  Calendar,
  Check,
  Copy,
  Download,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Share2,
  X,
} from 'lucide-react';
import type { ArticleDetail, SiteSettings } from '../types/news.ts';
import { formatDhakaDateTime } from '../utils/bangla.ts';
import { isSameOriginMediaUrl, preloadImageAsset, resolveImageUrl } from '../utils/media.ts';
import { apiFetch } from '../utils/authToken.ts';
import { useApp } from '../context/AppContext.tsx';

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function openExternalShareLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export type PhotocardTheme = 'classic' | 'dark' | 'crimson' | 'thumbnail' | 'royal';

interface NewsPhotocardModalProps {
  open: boolean;
  onClose: () => void;
  article: ArticleDetail;
  settings: SiteSettings;
  bn: boolean;
}

interface CardViewProps {
  article: ArticleDetail;
  settings: SiteSettings;
  bn: boolean;
  theme: PhotocardTheme;
  showSummary: boolean;
  showAuthor: boolean;
  showTagline: boolean;
  imageFailed: boolean;
  heroUseCors?: boolean;
  onImageError?: () => void;
  avatarFailed?: boolean;
  avatarUseCors?: boolean;
  onAvatarError?: () => void;
  responsive?: boolean;
}

const THEME_OPTIONS: { id: PhotocardTheme; label: string }[] = [
  { id: 'classic', label: 'ক্লাসিক পত্রিকা' },
  { id: 'dark', label: 'গাঢ় এডিটোরিয়াল' },
  { id: 'crimson', label: 'লাল মাস্টহেড' },
  { id: 'thumbnail', label: 'থাম্বনেইল ওভারলে' },
  { id: 'royal', label: 'গোল্ড-রেড ফ্রেম' },
];

const PhotocardArtwork: React.FC<CardViewProps> = ({
  article,
  settings,
  bn,
  theme,
  showSummary,
  showAuthor,
  showTagline,
  imageFailed,
  heroUseCors = true,
  onImageError,
  avatarFailed = false,
  avatarUseCors = true,
  onAvatarError,
  responsive = false,
}) => {
  const publishedStr = formatDhakaDateTime(article.published_at || article.created_at, bn);

  const logoSrc = settings.site_logo ? resolveImageUrl(settings.site_logo) : '';
  const showLogoSlot = Boolean(settings.show_header_logo || !settings.show_header_title);
  const hasImageLogo = Boolean(logoSrc && showLogoSlot);
  const heroSrc = !imageFailed && article.featured_image ? resolveImageUrl(article.featured_image) : '';
  const avatarSrc = !avatarFailed && article.author_avatar ? resolveImageUrl(article.author_avatar) : '';
  const summaryText = (article.subheadline || article.summary || '').trim();
  const logoUseCors = isSameOriginMediaUrl(logoSrc);
  const applyAvatarCors = avatarUseCors || isSameOriginMediaUrl(avatarSrc);
  const applyHeroCors = heroUseCors || isSameOriginMediaUrl(heroSrc);

  if (theme === 'royal') {
    return (
      <div
        style={{
          width: responsive ? '100%' : '540px',
          maxWidth: '540px',
          backgroundColor: '#9C0B0F',
          color: '#FFFFFF',
          fontFamily: "'Noto Sans Bengali', system-ui, -apple-system, sans-serif",
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Top White Editorial Masthead */}
        <div
          style={{
            backgroundColor: '#FFFFFF',
            padding: '18px 24px 12px',
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            {hasImageLogo ? (
              <>
                <img
                  src={logoSrc}
                  alt={settings.site_title || 'লোগো'}
                  crossOrigin={logoUseCors ? 'anonymous' : undefined}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="sync"
                  style={{
                    height: '44px',
                    width: 'auto',
                    maxWidth: '220px',
                    objectFit: 'contain',
                    display: 'block',
                  }}
                />
                {settings.show_header_title && (
                  <div
                    style={{
                      fontFamily: "'Noto Serif Bengali', Georgia, serif",
                      fontSize: '20px',
                      fontWeight: 700,
                      lineHeight: 1.2,
                      color: '#9C0B0F',
                      marginTop: '4px',
                    }}
                  >
                    {settings.site_title}
                  </div>
                )}
              </>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '9px' }}>
                {showLogoSlot && (
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      backgroundColor: '#B91C1C',
                      color: '#FFFFFF',
                      fontFamily: "'Noto Serif Bengali', Georgia, serif",
                      fontWeight: 700,
                      fontSize: '17px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {settings.header_logo_text || 'ফু'}
                  </div>
                )}
                <div
                  style={{
                    fontFamily: "'Noto Serif Bengali', Georgia, serif",
                    fontSize: '24px',
                    fontWeight: 700,
                    lineHeight: 1.18,
                    color: '#9C0B0F',
                  }}
                >
                  {settings.site_title}
                </div>
              </div>
            )}

            {showTagline && settings.site_tagline && (
              <div
                style={{
                  fontSize: '10.5px',
                  fontWeight: 500,
                  color: '#3F3F46',
                  marginTop: '5px',
                  lineHeight: 1.35,
                }}
              >
                {settings.site_tagline}
              </div>
            )}
          </div>
        </div>

        {/* Split White-to-Crimson Horizon with Gold-Bordered Rounded Photo Frame */}
        <div style={{ position: 'relative', padding: '0 24px' }}>
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '52%',
              backgroundColor: '#FFFFFF',
            }}
          />
          <div
            style={{
              position: 'relative',
              borderRadius: '14px',
              border: '3.5px solid #F5B82E',
              overflow: 'hidden',
              backgroundColor: '#1C1917',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.3)',
            }}
          >
            {heroSrc ? (
              <img
                src={heroSrc}
                alt={article.image_alt || article.headline}
                crossOrigin={applyHeroCors ? 'anonymous' : undefined}
                referrerPolicy="no-referrer"
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                onError={onImageError}
                style={{
                  width: '100%',
                  height: 'auto',
                  display: 'block',
                  minHeight: '210px',
                }}
              />
            ) : (
              <div
                style={{
                  width: '100%',
                  aspectRatio: '16 / 10',
                  background: 'linear-gradient(145deg, #27272A 0%, #581C1C 100%)',
                }}
              />
            )}
          </div>
        </div>

        {/* Deep Crimson Editorial Body & Prominent Headline */}
        <div style={{ padding: '18px 26px 16px', textAlign: 'center' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              marginBottom: '10px',
              fontSize: '11px',
              color: '#FDE68A',
            }}
          >
            <span
              style={{
                fontWeight: 700,
                padding: '2px 9px',
                borderRadius: '4px',
                border: '1px solid rgba(253, 230, 138, 0.45)',
                backgroundColor: 'rgba(0, 0, 0, 0.18)',
                color: '#FEF3C7',
              }}
            >
              {article.category_name_bn}
            </span>
            {article.is_breaking === 1 && (
              <span
                style={{
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  backgroundColor: '#F5B82E',
                  color: '#7F1D1D',
                }}
              >
                ব্রেকিং
              </span>
            )}
          </div>

          <h2
            style={{
              fontFamily: "'Noto Serif Bengali', Georgia, serif",
              fontSize: '25px',
              fontWeight: 700,
              lineHeight: 1.38,
              color: '#FFFFFF',
              margin: 0,
              textShadow: '0 2px 8px rgba(0, 0, 0, 0.28)',
              textWrap: 'balance',
            }}
          >
            {article.headline}
          </h2>

          {showSummary && summaryText && (
            <p
              style={{
                margin: '9px auto 0',
                maxWidth: '460px',
                fontSize: '12px',
                lineHeight: 1.58,
                color: '#FEE2E2',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {summaryText}
            </p>
          )}

          {showAuthor && (
            <div
              style={{
                marginTop: '14px',
                paddingTop: '11px',
                borderTop: '1px solid rgba(253, 230, 138, 0.28)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '9px',
                color: '#FECACA',
              }}
            >
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={article.author_name || 'প্রতিবেদক'}
                  crossOrigin={applyAvatarCors ? 'anonymous' : undefined}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="sync"
                  onError={onAvatarError}
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '9999px',
                    objectFit: 'cover',
                    border: '1.5px solid #F5B82E',
                    flexShrink: 0,
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '9999px',
                    backgroundColor: '#78070B',
                    border: '1.5px solid #F5B82E',
                    color: '#FEF3C7',
                    fontFamily: "'Noto Serif Bengali', Georgia, serif",
                    fontWeight: 700,
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {(article.author_name || 'স').slice(0, 1)}
                </div>
              )}
              <div style={{ textAlign: 'left', minWidth: 0 }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#FFFFFF',
                  }}
                >
                  <span>{article.author_name}</span>
                  {article.author_is_blue_verified === 1 && (
                    <BadgeCheck
                      style={{
                        width: '13px',
                        height: '13px',
                        color: article.author_is_super_admin === 1 ? '#FBBF24' : '#38BDF8',
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
                {article.author_designation && (
                  <div style={{ fontSize: '10.5px', color: '#FDE68A' }}>{article.author_designation}</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Only Date Footer */}
        <div
          style={{
            backgroundColor: '#78070B',
            borderTop: '1px solid rgba(253, 230, 138, 0.28)',
            padding: '10px 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '11px',
            color: '#FEF3C7',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <Calendar style={{ width: '12px', height: '12px', color: '#F5B82E', flexShrink: 0 }} />
          <span>প্রকাশ: {publishedStr}</span>
        </div>
      </div>
    );
  }

  if (theme === 'thumbnail') {
    return (
      <div
        style={{
          width: responsive ? '100%' : '540px',
          maxWidth: '540px',
          backgroundColor: '#0C0A09',
          color: '#FFFFFF',
          border: '1px solid #27272A',
          fontFamily: "'Noto Sans Bengali', system-ui, -apple-system, sans-serif",
          boxSizing: 'border-box',
          overflow: 'hidden',
        }}
      >
        {/* Top Crimson Editorial Bar */}
        <div style={{ height: '5px', backgroundColor: '#B91C1C', width: '100%' }} />

        {/* Masthead Header Above Photo (Never crops or obscures photo subjects) */}
        <div
          style={{
            backgroundColor: '#12100E',
            borderBottom: '1px solid #27272A',
            padding: '14px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-start',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              {showLogoSlot &&
                (hasImageLogo ? (
                  <img
                    src={logoSrc}
                    alt={settings.site_title || 'লোগো'}
                    crossOrigin={logoUseCors ? 'anonymous' : undefined}
                    referrerPolicy="no-referrer"
                    loading="eager"
                    decoding="sync"
                    style={{
                      height: '34px',
                      width: 'auto',
                      maxWidth: '140px',
                      objectFit: 'contain',
                      display: 'block',
                      flexShrink: 0,
                      backgroundColor: 'rgba(255,255,255,0.95)',
                      padding: '3px 6px',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      backgroundColor: '#B91C1C',
                      color: '#FFFFFF',
                      fontFamily: "'Noto Serif Bengali', Georgia, serif",
                      fontWeight: 700,
                      fontSize: '17px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {settings.header_logo_text || 'ফু'}
                  </div>
                ))}
              {(settings.show_header_title || !logoSrc) && (
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: "'Noto Serif Bengali', Georgia, serif",
                      fontSize: '18px',
                      fontWeight: 700,
                      lineHeight: 1.2,
                      color: '#FFFFFF',
                      wordBreak: 'break-word',
                    }}
                  >
                    {settings.site_title}
                  </div>
                  {!hasImageLogo && showTagline && settings.site_tagline && (
                    <div
                      style={{
                        fontSize: '10px',
                        color: '#D6D3D1',
                        marginTop: '2px',
                        lineHeight: 1.3,
                      }}
                    >
                      {settings.site_tagline}
                    </div>
                  )}
                </div>
              )}
            </div>
            {hasImageLogo && showTagline && settings.site_tagline && (
              <div
                style={{
                  fontSize: '10px',
                  color: '#D6D3D1',
                  marginTop: '5px',
                  lineHeight: 1.3,
                }}
              >
                {settings.site_tagline}
              </div>
            )}
          </div>
        </div>

        {/* Full Unzoomed Photo with Headline Overlay at Bottom */}
        <div style={{ position: 'relative', width: '100%', backgroundColor: '#12100E', overflow: 'hidden' }}>
          {heroSrc ? (
            <img
              src={heroSrc}
              alt={article.image_alt || article.headline}
              crossOrigin={applyHeroCors ? 'anonymous' : undefined}
              referrerPolicy="no-referrer"
              loading="eager"
              decoding="sync"
              fetchPriority="high"
              onError={onImageError}
              style={{
                width: '100%',
                height: 'auto',
                display: 'block',
                minHeight: '220px',
                backgroundColor: '#1C1917',
              }}
            />
          ) : (
            <div
              style={{
                width: '100%',
                aspectRatio: '16 / 9',
                background: 'linear-gradient(155deg, #1E1B18 0%, #3F1518 52%, #0C0A09 100%)',
              }}
            />
          )}

          {/* Bottom Scrim Overlay with Category & Headline on Photo */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              padding: '64px 22px 14px',
              background:
                'linear-gradient(180deg, rgba(12,10,9,0) 0%, rgba(12,10,9,0.58) 38%, rgba(12,10,9,0.92) 78%, rgba(12,10,9,1) 100%)',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '6px',
                fontSize: '11.5px',
                marginBottom: '6px',
                color: '#E7E5E4',
              }}
            >
              <span style={{ fontWeight: 700, color: '#FCA5A5' }}>{article.category_name_bn}</span>
              {article.is_breaking === 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ fontWeight: 700, color: '#FCA5A5' }}>ব্রেকিং সংবাদ</span>
                </>
              )}
              {article.location_tag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                    <MapPin style={{ width: '11px', height: '11px' }} />
                    {article.location_tag}
                  </span>
                </>
              )}
            </div>

            <h2
              style={{
                fontFamily: "'Noto Serif Bengali', Georgia, serif",
                fontSize: '23px',
                fontWeight: 700,
                lineHeight: 1.32,
                color: '#FFFFFF',
                margin: 0,
                textShadow: '0 2px 10px rgba(0,0,0,0.65)',
                textWrap: 'balance',
              }}
            >
              {article.headline}
            </h2>
          </div>
        </div>

        {/* Seamless Dark Bottom Metadata Strip */}
        {(showSummary && summaryText) || showAuthor ? (
          <div style={{ backgroundColor: '#0C0A09', padding: '4px 22px 14px' }}>
            {showSummary && summaryText && (
              <p
                style={{
                  margin: '4px 0 0',
                  fontSize: '12.5px',
                  lineHeight: 1.58,
                  color: '#D6D3D1',
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {summaryText}
              </p>
            )}

            {showAuthor && (
              <div
                style={{
                  marginTop: showSummary && summaryText ? '12px' : '6px',
                  paddingTop: '11px',
                  borderTop: '1px solid rgba(255,255,255,0.16)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minWidth: 0,
                }}
              >
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={article.author_name || 'প্রতিবেদক'}
                    crossOrigin={applyAvatarCors ? 'anonymous' : undefined}
                    referrerPolicy="no-referrer"
                    loading="eager"
                    decoding="sync"
                    onError={onAvatarError}
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '9999px',
                      objectFit: 'cover',
                      border: '1px solid rgba(255,255,255,0.35)',
                      flexShrink: 0,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      width: '30px',
                      height: '30px',
                      borderRadius: '9999px',
                      backgroundColor: 'rgba(185,28,28,0.85)',
                      color: '#FFFFFF',
                      fontFamily: "'Noto Serif Bengali', Georgia, serif",
                      fontWeight: 700,
                      fontSize: '13px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {(article.author_name || 'স').slice(0, 1)}
                  </div>
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '12px',
                      fontWeight: 700,
                      color: '#FFFFFF',
                    }}
                  >
                    <span>{article.author_name}</span>
                    {article.author_is_blue_verified === 1 && (
                      <BadgeCheck
                        style={{
                          width: '13px',
                          height: '13px',
                          color: article.author_is_super_admin === 1 ? '#FBBF24' : '#38BDF8',
                          flexShrink: 0,
                        }}
                      />
                    )}
                  </div>
                  {article.author_designation && (
                    <div style={{ fontSize: '10.5px', color: '#D6D3D1' }}>{article.author_designation}</div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* Bottom-Only Date Footer */}
        <div
          style={{
            backgroundColor: '#090807',
            borderTop: '1px solid rgba(255,255,255,0.14)',
            padding: '10px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px',
            fontSize: '11px',
            color: '#F5F5F4',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <Calendar style={{ width: '12px', height: '12px', color: '#FCA5A5', flexShrink: 0 }} />
          <span>প্রকাশ: {publishedStr}</span>
        </div>
      </div>
    );
  }

  const isDark = theme === 'dark';
  const isCrimson = theme === 'crimson';

  const cardBg = isDark ? '#111418' : '#FAF8F4';
  const cardBorder = isDark ? '#272B33' : '#DFD9CE';
  const inkPrimary = isDark ? '#F5F4F0' : '#141210';
  const inkMuted = isDark ? '#A1A6B0' : '#57534E';
  const dividerColor = isDark ? '#262A32' : '#E3DDD2';
  const mastheadBg = isCrimson ? '#991B1B' : isDark ? '#161A20' : '#FFFFFF';
  const mastheadText = isCrimson ? '#FFFFFF' : inkPrimary;
  const mastheadMuted = isCrimson ? '#FECACA' : inkMuted;
  const footerBg = isDark ? '#0B0D10' : isCrimson ? '#18181B' : '#F1ECE2';
  const footerText = isDark || isCrimson ? '#F5F4F0' : '#1C1917';
  const accentColor = isDark ? '#F87171' : '#B91C1C';

  return (
    <div
      style={{
        width: responsive ? '100%' : '540px',
        maxWidth: '540px',
        backgroundColor: cardBg,
        color: inkPrimary,
        border: `1px solid ${cardBorder}`,
        fontFamily: "'Noto Sans Bengali', system-ui, -apple-system, sans-serif",
        boxSizing: 'border-box',
        overflow: 'hidden',
      }}
    >
      {/* Top Crimson Editorial Rule */}
      <div style={{ height: '5px', backgroundColor: isCrimson ? '#7F1D1D' : '#B91C1C', width: '100%' }} />

      {/* Dynamic Masthead Header (Site Logo + Name + Tagline) */}
      <div
        style={{
          backgroundColor: mastheadBg,
          borderBottom: `1px solid ${isCrimson ? '#7F1D1D' : dividerColor}`,
          padding: '16px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '11px', minWidth: 0 }}>
            {showLogoSlot &&
              (hasImageLogo ? (
                <img
                  src={logoSrc}
                  alt={settings.site_title || 'লোগো'}
                  crossOrigin={logoUseCors ? 'anonymous' : undefined}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="sync"
                  style={{
                    height: '38px',
                    width: 'auto',
                    maxWidth: '148px',
                    objectFit: 'contain',
                    display: 'block',
                    flexShrink: 0,
                    backgroundColor: isCrimson ? '#FFFFFF' : 'transparent',
                    padding: isCrimson ? '3px 6px' : '0',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    backgroundColor: isCrimson ? '#FFFFFF' : '#B91C1C',
                    color: isCrimson ? '#991B1B' : '#FFFFFF',
                    fontFamily: "'Noto Serif Bengali', Georgia, serif",
                    fontWeight: 700,
                    fontSize: '19px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {settings.header_logo_text || 'ফু'}
                </div>
              ))}

            {(settings.show_header_title || !logoSrc) && (
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "'Noto Serif Bengali', Georgia, serif",
                    fontSize: '20px',
                    fontWeight: 700,
                    lineHeight: 1.2,
                    color: mastheadText,
                    wordBreak: 'break-word',
                  }}
                >
                  {settings.site_title}
                </div>
                {!hasImageLogo && showTagline && settings.site_tagline && (
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: mastheadMuted,
                      marginTop: '2px',
                      lineHeight: 1.3,
                    }}
                  >
                    {settings.site_tagline}
                  </div>
                )}
              </div>
            )}
          </div>

          {hasImageLogo && showTagline && settings.site_tagline && (
            <div
              style={{
                fontSize: '10.5px',
                color: mastheadMuted,
                marginTop: '5px',
                lineHeight: 1.3,
              }}
            >
              {settings.site_tagline}
            </div>
          )}
        </div>
      </div>

      {/* Main Content Body */}
      <div style={{ padding: '18px 22px 16px' }}>
        {/* News Photo Frame */}
        {heroSrc ? (
          <div style={{ marginBottom: '14px' }}>
            <div
              style={{
                width: '100%',
                aspectRatio: '16 / 9',
                overflow: 'hidden',
                border: `1px solid ${dividerColor}`,
                backgroundColor: isDark ? '#1D2129' : '#ECE7DE',
              }}
            >
              <img
                src={heroSrc}
                alt={article.image_alt || article.headline}
                crossOrigin={applyHeroCors ? 'anonymous' : undefined}
                referrerPolicy="no-referrer"
                loading="eager"
                decoding="sync"
                fetchPriority="high"
                onError={onImageError}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
            </div>
            {(article.image_credit || article.image_caption) && (
              <div
                style={{
                  marginTop: '5px',
                  fontSize: '10px',
                  color: inkMuted,
                  fontStyle: 'italic',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <span>{article.image_caption ? article.image_caption.slice(0, 70) : ''}</span>
                {article.image_credit && <span style={{ flexShrink: 0 }}>ছবি: {article.image_credit}</span>}
              </div>
            )}
          </div>
        ) : (
          <div
            style={{
              marginBottom: '14px',
              padding: '22px 18px',
              border: `1px solid ${dividerColor}`,
              backgroundColor: isDark ? '#171B22' : '#F3EFE6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: accentColor, marginBottom: '4px' }}>
                {article.category_name_bn}
              </div>
              <div style={{ fontSize: '13px', color: inkMuted, lineHeight: 1.5 }}>
                বিশেষ সংবাদ প্রতিবেদন
              </div>
            </div>
            <ImageIcon style={{ width: '28px', height: '28px', color: inkMuted, flexShrink: 0 }} />
          </div>
        )}

        {/* Unboxed Metadata Kicker Line */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11.5px',
            marginBottom: '8px',
            color: inkMuted,
          }}
        >
          <span style={{ fontWeight: 700, color: accentColor }}>{article.category_name_bn}</span>
          {article.is_breaking === 1 && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ fontWeight: 700, color: accentColor }}>ব্রেকিং সংবাদ</span>
            </>
          )}
          {article.location_tag && (
            <>
              <span aria-hidden="true">·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                <MapPin style={{ width: '11px', height: '11px' }} />
                {article.location_tag}
              </span>
            </>
          )}
        </div>

        {/* Bold Editorial Headline Below Photo */}
        <h2
          style={{
            fontFamily: "'Noto Serif Bengali', Georgia, serif",
            fontSize: '23px',
            fontWeight: 700,
            lineHeight: 1.36,
            color: inkPrimary,
            margin: 0,
            textWrap: 'balance',
          }}
        >
          {article.headline}
        </h2>

        {/* Optional Concise Subheadline / Summary */}
        {showSummary && summaryText && (
          <p
            style={{
              margin: '9px 0 0',
              fontSize: '12.5px',
              lineHeight: 1.62,
              color: inkMuted,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {summaryText}
          </p>
        )}

        {/* Optional Author Strip (No dates inside byline) */}
        {showAuthor && (
          <div
            style={{
              marginTop: '14px',
              paddingTop: '12px',
              borderTop: `1px solid ${dividerColor}`,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              minWidth: 0,
            }}
          >
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={article.author_name || 'প্রতিবেদক'}
                crossOrigin={applyAvatarCors ? 'anonymous' : undefined}
                referrerPolicy="no-referrer"
                loading="eager"
                decoding="sync"
                onError={onAvatarError}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '9999px',
                  objectFit: 'cover',
                  border: `1px solid ${dividerColor}`,
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '9999px',
                  backgroundColor: isDark ? '#252A34' : '#E7E0D3',
                  color: inkPrimary,
                  fontFamily: "'Noto Serif Bengali', Georgia, serif",
                  fontWeight: 700,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {(article.author_name || 'স').slice(0, 1)}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: inkPrimary,
                }}
              >
                <span>{article.author_name}</span>
                {article.author_is_blue_verified === 1 && (
                  <BadgeCheck
                    style={{
                      width: '13px',
                      height: '13px',
                      color: article.author_is_super_admin === 1 ? '#D97706' : '#0284C7',
                      flexShrink: 0,
                    }}
                  />
                )}
              </div>
              {article.author_designation && (
                <div style={{ fontSize: '10.5px', color: inkMuted }}>{article.author_designation}</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Only Date Footer (No website name) */}
      <div
        style={{
          backgroundColor: footerBg,
          borderTop: `1px solid ${dividerColor}`,
          padding: '11px 22px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          fontSize: '11px',
          color: footerText,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <Calendar style={{ width: '12px', height: '12px', color: accentColor, flexShrink: 0 }} />
        <span>প্রকাশ: {publishedStr}</span>
      </div>
    </div>
  );
};

export const NewsPhotocardModal: React.FC<NewsPhotocardModalProps> = ({
  open,
  onClose,
  article,
  settings,
  bn,
}) => {
  const { showToast } = useApp();
  const [theme, setTheme] = useState<PhotocardTheme>('classic');
  const [showSummary, setShowSummary] = useState(true);
  const [showAuthor, setShowAuthor] = useState(true);
  const [showTagline, setShowTagline] = useState<boolean>(() => settings.show_header_tagline !== false);

  useEffect(() => {
    setShowTagline(settings.show_header_tagline !== false);
  }, [settings.show_header_tagline]);
  const [imageFailed, setImageFailed] = useState(false);
  const [heroUseCors, setHeroUseCors] = useState<boolean>(() => isSameOriginMediaUrl(resolveImageUrl(article.featured_image)));
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [avatarUseCors, setAvatarUseCors] = useState<boolean>(() => isSameOriginMediaUrl(resolveImageUrl(article.author_avatar)));
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const exportHostRef = useRef<HTMLDivElement | null>(null);
  const cachedBlobRef = useRef<{ key: string; blob: Blob; filename: string } | null>(null);
  const renderKey = `${article.id}:${theme}:${showSummary ? 1 : 0}:${showAuthor ? 1 : 0}:${showTagline ? 1 : 0}:${imageFailed ? 1 : 0}:${heroUseCors ? 1 : 0}:${avatarFailed ? 1 : 0}:${avatarUseCors ? 1 : 0}`;

  useEffect(() => {
    const resolvedHero = resolveImageUrl(article.featured_image);
    const sameOriginHero = isSameOriginMediaUrl(resolvedHero);
    const resolvedAvatar = resolveImageUrl(article.author_avatar);
    const sameOriginAvatar = isSameOriginMediaUrl(resolvedAvatar);
    setImageFailed(false);
    setHeroUseCors(sameOriginHero);
    setAvatarFailed(false);
    setAvatarUseCors(sameOriginAvatar);
    setDownloaded(false);
    cachedBlobRef.current = null;

    // Preload CORS images & export engine in background right when article opens so modal renders instantaneously
    let cancelled = false;
    const warmAssets = () => {
      if (cancelled) return;
      if (resolvedHero) {
        if (sameOriginHero) {
          void preloadImageAsset(resolvedHero, true);
        } else {
          void preloadImageAsset(resolvedHero, true).then((corsOk) => {
            if (cancelled) return;
            if (corsOk) {
              setHeroUseCors(true);
            } else {
              void preloadImageAsset(resolvedHero, false);
            }
          });
        }
      }
      if (resolvedAvatar) {
        if (sameOriginAvatar) {
          void preloadImageAsset(resolvedAvatar, true);
        } else {
          void preloadImageAsset(resolvedAvatar, true).then((corsOk) => {
            if (cancelled) return;
            if (corsOk) {
              setAvatarUseCors(true);
            } else {
              void preloadImageAsset(resolvedAvatar, false);
            }
          });
        }
      }
      if (settings.site_logo) {
        void preloadImageAsset(settings.site_logo, isSameOriginMediaUrl(resolveImageUrl(settings.site_logo)));
      }
      void import('html2canvas-pro').catch(() => {});
    };

    const timer = window.setTimeout(warmAssets, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [article.id, article.featured_image, article.author_avatar, settings.site_logo]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const generatePngBlob = useCallback(async (): Promise<{ blob: Blob; filename: string }> => {
    if (cachedBlobRef.current && cachedBlobRef.current.key === renderKey) {
      return { blob: cachedBlobRef.current.blob, filename: cachedBlobRef.current.filename };
    }

    const node = exportHostRef.current?.firstElementChild as HTMLElement | null;
    if (!node) throw new Error('Photocard container missing');

    if (document.fonts && document.fonts.status !== 'loaded') {
      await Promise.race([
        Promise.allSettled([
          document.fonts.load('400 14px "Noto Sans Bengali"'),
          document.fonts.load('700 23px "Noto Serif Bengali"'),
          document.fonts.ready,
        ]),
        new Promise<void>((resolve) => setTimeout(resolve, 450)),
      ]);
    }

    const imgs = Array.from(node.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) return resolve();
            const timer = setTimeout(() => {
              img.style.display = 'none';
              resolve();
            }, 1800);
            img.addEventListener('load', () => {
              clearTimeout(timer);
              resolve();
            });
            img.addEventListener('error', () => {
              clearTimeout(timer);
              img.style.display = 'none';
              resolve();
            });
          })
      )
    );

    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    const { default: html2canvasPro } = await import('html2canvas-pro');
    const canvas = await html2canvasPro(node, {
      scale: 2.2,
      useCORS: true,
      allowTaint: false,
      backgroundColor:
        theme === 'dark' || theme === 'thumbnail'
          ? '#0C0A09'
          : theme === 'royal'
            ? '#9C0B0F'
            : '#FAF8F4',
      logging: false,
      windowWidth: 540,
    });

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
    );
    if (!blob) throw new Error('PNG encoding failed');

    const safeSlug = (article.slug || 'news')
      .replace(/[^\w\u0980-\u09FF-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);
    const filename = `photocard-${safeSlug || 'news'}.png`;
    cachedBlobRef.current = { key: renderKey, blob, filename };
    return { blob, filename };
  }, [article.slug, renderKey, theme]);

  // Pre-warm PNG in background so Web Share API retains synchronous user activation
  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (!active) return;
      void generatePngBlob().catch(() => {});
    }, 50);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [open, renderKey, generatePngBlob]);

  if (!open) return null;

  const handleHeroError = () => {
    if (heroUseCors && !isSameOriginMediaUrl(resolveImageUrl(article.featured_image))) {
      setHeroUseCors(false);
    } else {
      setImageFailed(true);
    }
  };

  const handleAvatarError = () => {
    if (avatarUseCors && !isSameOriginMediaUrl(resolveImageUrl(article.author_avatar))) {
      setAvatarUseCors(false);
    } else {
      setAvatarFailed(true);
    }
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setDownloaded(true);
  };

  const handleDownloadPng = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { blob, filename } = await generatePngBlob();
      triggerDownload(blob, filename);
      showToast('সংবাদের ফটোকার্ড ছবি হিসেবে ডাউনলোড হয়েছে।', 'success');
    } catch {
      showToast('ফটোকার্ড ছবি তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleNativeShare = async () => {
    if (sharing) return;
    setSharing(true);
    void apiFetch(`/api/articles/${article.id}/share`, { method: 'POST' }).catch(() => {});

    try {
      const cached = cachedBlobRef.current?.key === renderKey ? cachedBlobRef.current : null;

      // 1. Synchronous-gesture path when pre-warmed PNG is ready
      if (cached && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([cached.blob], cached.filename, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: article.headline,
            text: `${article.headline} — ${settings.site_title}`,
          });
          showToast('ফটোকার্ড শেয়ার সম্পন্ন হয়েছে।', 'success');
          return;
        }
      }

      const { blob, filename } = cached || (await generatePngBlob());
      const file = new File([blob], filename, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: article.headline,
              text: `${article.headline} — ${settings.site_title}`,
            });
            showToast('ফটোকার্ড শেয়ার সম্পন্ন হয়েছে।', 'success');
            return;
          }
          await navigator.share({
            title: article.headline,
            text: `${article.headline} — ${settings.site_title}`,
            url: window.location.href,
          });
          triggerDownload(blob, filename);
          showToast('সংবাদ লিংক শেয়ার করা হয়েছে এবং ফটোকার্ড ছবিটিও ডাউনলোড হয়েছে।', 'success');
          return;
        } catch (shareErr) {
          if ((shareErr as Error)?.name === 'AbortError') return;
        }
      }

      // 2. Fallback for desktop browsers & iframes: copy PNG image or download + copy link
      let copiedImage = false;
      try {
        if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          copiedImage = true;
        }
      } catch {
        copiedImage = false;
      }

      triggerDownload(blob, filename);
      const copiedLink = await copyTextSafely(window.location.href);
      if (copiedImage) {
        showToast('ফটোকার্ড ছবিটি ক্লিপবোর্ডে কপি ও ডাউনলোড হয়েছে — এখন পেস্ট করে শেয়ার করতে পারবেন।', 'success');
      } else if (copiedLink) {
        showToast('ফটোকার্ড ছবিটি ডাউনলোড এবং সংবাদের লিংক কপি করা হয়েছে — এখন সহজেই শেয়ার করতে পারবেন।', 'success');
      } else {
        showToast('ফটোকার্ড ছবিটি ডাউনলোড হয়েছে — এখন গ্যালারি থেকে শেয়ার করতে পারবেন।', 'success');
      }
    } catch {
      showToast('ফটোকার্ড শেয়ার প্রস্তুত করতে সমস্যা হয়েছে। অনুগ্রহ করে ছবি ডাউনলোড করে শেয়ার করুন।', 'error');
    } finally {
      setSharing(false);
    }
  };

  const handleSocialShare = (platform: 'facebook' | 'whatsapp' | 'x' | 'copy') => {
    const url = window.location.href;
    void apiFetch(`/api/articles/${article.id}/share`, { method: 'POST' }).catch(() => {});
    if (platform === 'copy') {
      void copyTextSafely(url).then((ok) => {
        showToast(
          ok ? 'সংবাদের লিংক কপি করা হয়েছে।' : 'লিংক কপি করা যায়নি।',
          ok ? 'success' : 'error'
        );
      });
      return;
    }
    const shareUrls: Record<'facebook' | 'whatsapp' | 'x', string> = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
      whatsapp: `https://api.whatsapp.com/send?text=${encodeURIComponent(`${article.headline} ${url}`)}`,
      x: `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(article.headline)}`,
    };
    openExternalShareLink(shareUrls[platform]);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="photocard-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/65 backdrop-blur-[1px] p-3 sm:p-5 no-print"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] flex flex-col bg-white dark:bg-stone-900 border border-stone-300 dark:border-stone-700 shadow-2xl overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 bg-stone-50 dark:bg-stone-950/70">
          <div>
            <h3
              id="photocard-modal-title"
              className="font-editorial text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100"
            >
              সংবাদ ফটোকার্ড তৈরি ও ডাউনলোড
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              উচ্চ-মানের PNG ছবি হিসেবে সংরক্ষণ বা শেয়ার করুন
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100"
            aria-label="বন্ধ করুন"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Design Controls */}
        <div className="px-4 sm:px-5 py-3 border-b border-stone-200 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3 text-xs bg-white dark:bg-stone-900">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 dark:bg-stone-800">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`px-2.5 py-1.5 font-medium transition-colors whitespace-nowrap shrink-0 ${
                  theme === opt.id
                    ? 'bg-red-700 text-white'
                    : 'text-stone-700 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-stone-700 dark:text-stone-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showTagline}
                onChange={(e) => setShowTagline(e.target.checked)}
                className="accent-red-700"
              />
              <span>স্লোগান</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showSummary}
                onChange={(e) => setShowSummary(e.target.checked)}
                className="accent-red-700"
              />
              <span>সারাংশ</span>
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showAuthor}
                onChange={(e) => setShowAuthor(e.target.checked)}
                className="accent-red-700"
              />
              <span>প্রতিবেদকের তথ্য</span>
            </label>
          </div>
        </div>

        {/* Responsive Visual Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-stone-100 dark:bg-stone-950 flex justify-center">
          <div className="w-full max-w-[540px] shadow-lg">
            <PhotocardArtwork
              article={article}
              settings={settings}
              bn={bn}
              theme={theme}
              showSummary={showSummary}
              showAuthor={showAuthor}
              showTagline={showTagline}
              imageFailed={imageFailed}
              heroUseCors={heroUseCors}
              onImageError={handleHeroError}
              avatarFailed={avatarFailed}
              avatarUseCors={avatarUseCors}
              onAvatarError={handleAvatarError}
              responsive
            />
          </div>
        </div>

        {/* Hidden Fixed-Width Off-Screen Export Surface (540px -> 1188px crisp PNG) */}
        <div
          ref={exportHostRef}
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-14000px',
            top: 0,
            width: '540px',
            zIndex: -1,
            pointerEvents: 'none',
          }}
        >
          <PhotocardArtwork
            article={article}
            settings={settings}
            bn={bn}
            theme={theme}
            showSummary={showSummary}
            showAuthor={showAuthor}
            showTagline={showTagline}
            imageFailed={imageFailed}
            heroUseCors={heroUseCors}
            avatarFailed={avatarFailed}
            avatarUseCors={avatarUseCors}
          />
        </div>

        {/* Footer Actions (Available Without Login) */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                disabled={sharing || exporting}
                onClick={() => void handleNativeShare()}
                className="px-3 py-2 border border-stone-300 dark:border-stone-700 font-medium text-stone-800 dark:text-stone-100 hover:border-red-700 hover:text-red-700 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {sharing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>ছবি শেয়ার</span>
              </button>
              <button
                type="button"
                onClick={() => handleSocialShare('facebook')}
                className="px-2.5 py-2 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-red-700"
              >
                ফেসবুক
              </button>
              <button
                type="button"
                onClick={() => handleSocialShare('whatsapp')}
                className="px-2.5 py-2 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-red-700"
              >
                হোয়াটসঅ্যাপ
              </button>
              <button
                type="button"
                onClick={() => handleSocialShare('copy')}
                className="px-2.5 py-2 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-red-700 inline-flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                <span>লিংক</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 border border-stone-300 dark:border-stone-700 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                বন্ধ করুন
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleDownloadPng()}
                className="px-4 py-2 bg-red-700 text-white text-xs sm:text-sm font-medium hover:bg-red-800 inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {exporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : downloaded ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{exporting ? 'তৈরি হচ্ছে...' : 'PNG ডাউনলোড'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
