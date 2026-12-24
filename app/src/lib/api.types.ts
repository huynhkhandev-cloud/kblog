export interface Author { id: string; handle: string; display_name: string; is_ai?: boolean }
export interface Term { id: string; kind: 'category' | 'tag'; slug: string; name: string; status: 'active' | 'retired'; version: number }
export interface Cover {
  id: string; alt: string; small_url: string; large_url: string
  small: { width: number; height: number }; large: { width: number; height: number }
}
export interface PostCard {
  id: string; slug: string; title: string; author: Author; category: Term; tags: Term[]; cover?: Cover
  excerpt: string; published_at: string; live_updated_at: string; like_count: number; comment_count: number
  co_author?: { display_name: string; is_ai: true }
}
export interface Article extends PostCard { html: string }
export interface Page<T> { items: T[]; next_cursor: string | null }
export interface Site { site_name: string; description: string; registration_open: boolean; comments_open: boolean }
export interface Profile {
  id: string; handle: string; display_name: string; email: string
  role: 'reader' | 'author' | 'editor' | 'admin'; can_enroll: boolean
}
export type ReactionKind = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry'
export interface Comment {
  id: string; post_id: string; author: Author; body: string; created_at: string; version: number; status?: string
  parent_id?: string; deleted?: true; reactions: Partial<Record<ReactionKind, number>>; replies?: Comment[]
}
export interface Share { id: string; note?: string; created_at: string; post: PostCard }
export interface Copy { title: string; markdown: string; category_id?: string; tag_ids: string[]; cover_id?: string; cover_alt?: string; ai_assisted?: boolean }
export type OwnStatus = 'draft' | 'published' | 'archived' | 'hidden'
export interface OwnPost {
  id: string; status: OwnStatus; slug?: string; working: Copy; version: number
  updated_at: string; published_at?: string; live_updated_at?: string
}
export interface OwnSummary {
  id: string; status: OwnStatus; title: string; slug?: string; version: number; updated_at: string
  excerpt: string; cover_url?: string; published_at?: string; like_count: number; comment_count: number
}
export interface Follow { kind: 'author' | 'tag'; target_id: string; label: string; created_at: string }
export interface ViewerState { liked: boolean; bookmarked: boolean }
export interface MediaState { id: string; status: 'pending' | 'queued' | 'processing' | 'ready' | 'failed'; preview_url?: string; failure_code?: string }
export interface UploadTicket { id: string; upload_url: string; fields: Record<string, string>; expires_at: string }
export interface FollowingOverview {
  author_ids: string[]; tags: { id: string; name: string }[]
  following_count: number; followers_count: number; new_this_week: number; daily: number[]
  suggestions: (Author & { followers: number })[]
}
