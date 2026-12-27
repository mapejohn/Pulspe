# Project memory

## Product intent & audience

- "Pulse" — feature-complete social network for a global, mobile-heavy audience.
- Shipped: email/password auth with auto-created profiles, feed with text + photo posts, likes, comments, follows, user search, editable profiles, notifications, pagination ("Load more"), post editing, external sharing, "Connect your world" outbound links.
- Reels: vertical swipeable video feed (up to 50 MB), captions, autoplay, tap to pause, mute toggle, double-tap to like; respect private-account visibility.
- New: Direct Messages (respects per-user "who can message me"), Explore tab (post/people search + trending), Saved/bookmarks list on profile, in-app post/user reporting.
- New bottom nav (5 slots, safe-area padded): Feed, Explore, raised center Create, Reels, Profile. Top header: Pulse identity + DM and notification icons with live unread badges.
- Monetization via Stripe tips blocked until user connects Stripe account/secret key via Bolt Stripe setup.

## Brand personality & voice

- Clean, friendly, modern social-app tone; red heart accent for likes; "Edited" marks and confirmation checks for honest feedback; empty states friendly, error states specific.

## Visual design & UX direction

- Vite React + Tailwind; lucide-react icons; `@/` path alias.
- Soft gradient background, frosted-glass header/bottom bar, hover lift on cards, accent bar on active tab; inline comment expansion; hearts fill red.
- Full class-based dark mode implemented app-wide; theme switcher (Light/Dark/System) in Settings.
- Share uses native share sheet on mobile, clipboard copy with confirmation on desktop.
- Reels: full-screen scroll-snap feed, overlaid caption/likes, mute control, double-tap like; lazy-loaded players.
- Skeleton loaders and `loading="lazy"`/`decoding="async"` media; safe-area padding so buttons stay clear on small viewports/keyboard open.

## Decisions, constraints & rationale

- Stack: Supabase (Postgres) for data, auth, storage; buckets for photos, avatars, reel videos; DB trigger auto-creates profiles on signup.
- RLS on all tables (INSERT/SELECT/UPDATE/DELETE): users modify only their own content; signed-in users can view. Auth checks enforced before all writes.
- Empty feed queries return `[]` with friendly empty states; errors distinguished (offline vs. server) with Retry action.
- Optimistic UI updates with rollback for likes/bookmarks.
- Client-side image compression (max 1080px, smaller format) before upload to object storage — no base64 in DB.
- Cursor-based pagination in 12-post batches; last-viewed feed cached locally to avoid blank screens on slow networks.
- Data-saver mode: lower-res thumbnails, disabled autoplay. Cache readout with one-tap Clear Cache in Settings.
- Settings tab hosts website link, privacy toggles (private account, activity status, DM permissions), per-type notification toggles, theme, sign-out.
- Fixed: PostCard like-check effect, stray nav badge, bio/website state regressions after edit. Build and type check pass.

## Open questions & assumptions

- Stripe tips pending user secret key; amounts/currency/one-off vs. recurring undecided.
- Not yet built (offered as next steps): threaded comments, reposts/quote posts, multi-account switching, push notifications, account deactivation/deletion, data export.
- No i18n/localization yet despite global audience.
- No stories, hashtags (beyond Explore trending), or automated moderation yet.
- "Load more" kept over infinite scroll (reels use native swipe feed).
- Reels lack view counts, analytics, and transcoding/compression.
- Feed ranking controls (Following vs. Discover) and muted words mentioned as goals, not yet built.