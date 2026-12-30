// Типы ответов backend (зеркало website/lib/api.ts). Внутренних ID в API нет — игроки определяются по никнейму.
export type Rank = {
  code: string; name: string; kind: 'privilege' | 'staff';
  colorFrom: string | null; colorVia: string | null; colorTo: string | null; nickColor: string | null;
};
export type Me = {
  nickname: string; email: string; rank: Rank; orbitBalance: number; emailVerified: boolean;
  registeredAt: string; statusText: string; skinVersion: number | null; skinModel: 'classic' | 'slim' | null;
};
export type LoginResponse = { token: string; expiresAt: string; account: Me };
export type ModeStatus = { code: string; online: number; status: 'online' | 'offline' };
export type NetworkStatus = { total: number; modes: ModeStatus[] };
export type FriendStatus = 'self' | 'none' | 'pending_out' | 'pending_in' | 'friends';
export type Profile = {
  nickname: string; rank: Rank; statusText: string; registeredAt: string; online: boolean; currentMode: string | null;
  likes: number; dislikes: number; skinVersion: number | null; friendsCount: number | null; friendsVisible: boolean;
  guild: { name: string; tag: string | null; color: string } | null;
  viewer: { isSelf: boolean; friendStatus: FriendStatus; myReaction: number } | null;
};
export type Brief = { nickname: string; rank: Rank; online: boolean; skinVersion: number | null };
export type Page<T> = { items: T[]; total: number; page: number; size: number };
export type FriendsOverview = { friends: Brief[]; incoming: Brief[]; outgoing: Brief[] };
export type CapeInfo = { price: number; unlocked: boolean; hasCape: boolean; version: number | null };
export type ModeStat = { mode: string; games: number; wins: number; losses: number; kills: number; deaths: number; kd: number; playtimeSeconds: number; extra: Record<string, number> };
export type StatsResponse = { modes: ModeStat[]; activity: { date: string; matches: number }[] };
export type Achievement = { code: string; name: string; description: string; rarity: string; category: string; icon: string; secret: boolean; unlocked: boolean; unlockedAt: string | null; progress: number; threshold: number | null };
export type NewsItem = { id: number; kind: 'news' | 'update' | 'event'; title: string; body: string; created_at: string };
export type NotificationCount = { unread?: number; count?: number } | number;
