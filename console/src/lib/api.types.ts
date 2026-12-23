export interface Profile { id: string; handle: string; display_name: string; email: string; role: 'reader' | 'author' | 'editor' | 'admin'; status: string }
export interface Page<T> { items: T[]; next_cursor: string | null }
export interface Day { day: string; signups: number; first_publications: number; comments: number; reports: number }
export interface Account { id: string; handle: string; display_name: string; email: string; role: Profile['role']; status: 'pending' | 'active' | 'suspended'; version: number; created_at: string }
export interface Term { id: string; kind: 'category' | 'tag'; slug: string; name: string; status: 'active' | 'retired'; version: number }
export interface Settings { site_name: string; description: string; registration_open: boolean; comments_open: boolean; version: number }
export interface Report { id: string; reporter_id: string; target_type: 'post' | 'comment'; target_id: string; reason: string; detail?: string; status: 'open' | 'resolved' | 'dismissed'; created_at: string; version: number; closed_at?: string; closed_by?: string; resolution?: string }
export interface Author { id: string; handle: string; display_name: string }
export interface StaffCard { id: string; slug: string; title: string; author: Author; published_at: string }
export interface StaffPostRow { card: StaffCard; status: string; version: number; updated_at: string }
export interface StaffPost { article: StaffCard & { html: string }; status: string; version: number; updated_at: string }
export interface StaffComment { id: string; post_id: string; body: string; created_at: string; version: number; status: 'pending' | 'visible' | 'hidden'; author: Author }
export interface AuditEvent { id: string; actor_id: string; action: string; target_type: string; target_id: string; reason: string; request_id: string; result: string; created_at: string }
