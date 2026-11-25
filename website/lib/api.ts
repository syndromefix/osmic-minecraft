/** Ранг: привилегия (kind=privilege) или должность персонала (kind=staff; заменяет привилегию). */
export type Rank = {
  code: string;
  name: string;
  kind: 'privilege' | 'staff';
  colorFrom: string | null;
  colorVia: string | null;
  colorTo: string | null;
  nickColor: string | null;
};

export type Me = {
  nickname: string;
  email: string;
  rank: Rank;
  orbitBalance: number;
  emailVerified: boolean;
  registeredAt: string;
  statusText: string;
  skinVersion: number | null;
  skinModel: 'classic' | 'slim' | null;
};

export type LoginResponse = { token: string; expiresAt: string; account: Me };

export type ModeStatus = { code: string; online: number; status: 'online' | 'offline' };
export type NetworkStatus = { total: number; modes: ModeStatus[] };

export type FriendStatus = 'self' | 'none' | 'pending_out' | 'pending_in' | 'friends';
export type Profile = {
  nickname: string;
  rank: Rank;
  statusText: string;
  registeredAt: string;
  online: boolean;
  currentMode: string | null;
  likes: number;
  dislikes: number;
  skinVersion: number | null;
  friendsCount: number | null;
  friendsVisible: boolean;
  guild: { name: string; tag: string | null; color: string } | null;
  socials?: SocialLink[];
  viewer: { isSelf: boolean; friendStatus: FriendStatus; myReaction: number } | null;
};
/** Привязанная соцсеть игрока: url собирается сервером из имени профиля. */
export type SocialLink = { network: 'vk' | 'telegram'; handle: string; url: string };
export type Socials = { vk: string; telegram: string };
export type Brief = { nickname: string; rank: Rank; online: boolean; skinVersion: number | null };
export type Page<T> = { items: T[]; total: number; page: number; size: number };
export type Reaction = { nickname: string; nickColor: string | null; value: number; at: string; skinVersion: number | null };
export type Settings = { showFriends: boolean; showActivity: boolean; showCurrentMode: boolean; statsPublic: boolean; acceptFriendRequests: boolean; notifySocial: boolean; notifyForum: boolean };
export type FriendsOverview = { friends: Brief[]; incoming: Brief[]; outgoing: Brief[] };

export type ItemType = 'cape' | 'pet' | 'wings' | 'aura' | 'hands' | 'legs' | 'head' | 'effect';
export type ShopItem = { code: string; name: string; description: string; type: ItemType; price: number; owned: boolean; equipped: boolean; textureVersion: number | null; imageVersion: number | null; imageAnimated: boolean };
export type PrivilegeItem = { code: string; name: string; description: string; price: number; colorFrom: string | null; colorVia: string | null; colorTo: string | null; nickColor: string | null; owned: boolean; current: boolean };
export type Tx = { amount: number; balanceAfter: number; kind: string; at: string };
export type OrbitPackage = { code: string; name: string; orbitAmount: number; bonusOrbit: number; priceMinor: number; currency: string };
export type PackagesResponse = { available: boolean; packages: OrbitPackage[] };
export type NicknameInfo = { cost: number; cooldownDays: number; nextChangeAt: string | null; previous: string[] };

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function api<T = void>(
  path: string,
  opts: { method?: string; body?: unknown; form?: FormData; token?: string } = {},
): Promise<T> {
  const hasBody = opts.body !== undefined || opts.form !== undefined;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      method: opts.method ?? (hasBody ? 'POST' : 'GET'),
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      cache: 'no-store',
    });
  } catch {
    throw new ApiError(0, 'network', 'Нет связи с сервером. Проверьте подключение.');
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* не JSON */ }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'error', data?.message ?? 'Ошибка запроса');
  }
  return data as T;
}

export const skinUrl = (nick: string, version: number) => `/api/v1/players/${encodeURIComponent(nick)}/skin?v=${version}`;
export const DEFAULT_SKIN = '/default-skin.png';

export const capeUrl = (code: string, v: number) => `/api/v1/shop/capes/${encodeURIComponent(code)}/texture?v=${v}`;

// ---- статистика и профиль ----
export type ModeStat = { mode: string; games: number; wins: number; losses: number; kills: number; deaths: number; kd: number; playtimeSeconds: number; extra: Record<string, number> };
export type StatsResponse = { modes: ModeStat[]; activity: { date: string; matches: number }[] };
export type Achievement = { code: string; name: string; description: string; rarity: 'common' | 'rare' | 'epic' | 'legendary'; category: string; icon: string; secret: boolean; unlocked: boolean; unlockedAt: string | null; progress: number; threshold: number | null };
export type MatchRow = { mode: string; submode: string | null; result: 'win' | 'loss' | 'draw'; at: string; durationSeconds: number; kills: number; deaths: number; place: number | null; participants: string[] };
export type ActivityRow = { type: string; text: string; at: string };
export type PunishmentRow = { type: 'ban' | 'mute' | 'kick' | 'warn'; reason: string; scope: string; issuedBy: string | null; issuedAt: string; expiresAt: string | null; status: 'active' | 'expired' | 'revoked'; boughtOut: boolean };
export type LeaderRow = { pos: number; nickname: string; nickColor: string | null; skinVersion: number | null; value: number };
export type GuildLeaderRow = { pos: number; name: string; color: string; emblem: string; level: number; members: number; value: number; avatarVersion: number | null };

// ---- гильдии ----
export type GuildBrief = { name: string; tag: string | null; color: string; emblem: string; level: number; members: number; wins: number; avatarVersion: number | null };
export type GuildMember = { nickname: string; rank: Rank; skinVersion: number | null; role: 'leader' | 'officer' | 'member'; online: boolean };
export type GuildDetail = { name: string; tag: string | null; color: string; emblem: string; description: string; level: number; xp: number; createdAt: string; avatarVersion: number | null; bannerVersion: number | null; members: GuildMember[]; totals: { games: number; wins: number; kills: number }; viewer: { myRole: string | null; invited: boolean } | null };
export type PlayerGuild = { name: string; tag: string | null; color: string; emblem: string; avatarVersion: number | null; level: number; members: number; role: string; totals: { games: number; wins: number; kills: number } };
export type GuildInvite = { guildName: string; emblem: string; color: string; at: string };

// ---- уведомления и новости ----
export type NotificationRow = { id: number; type: string; text: string; link: string | null; read: boolean; at: string };
export type NewsItem = { id: number; kind: 'news' | 'update' | 'event'; title: string; body: string; created_at: string };

// ---- форум ----
export type ForumLast = { topicId: number; title: string; author: string; nickColor: string | null; at: string };
export type ForumBoard = { id: number; name: string; description: string; icon: string; staffOnly: boolean; topics: number; posts: number; last: ForumLast | null };
export type ForumCategory = { id: number; name: string; boards: ForumBoard[] };
export type TopicBrief = { id: number; title: string; boardId: number; boardName: string; author: string; authorColor: string | null; pinned: boolean; closed: boolean; replies: number; views: number; createdAt: string; lastPostAt: string; lastAuthor: string | null };
export type ForumHome = { categories: ForumCategory[]; stats: { topics: number; posts: number; members: number }; latest: TopicBrief[]; popular: TopicBrief[] };
export type BoardPage = { id: number; name: string; description: string; canCreate: boolean; topics: Page<TopicBrief> };
export type ForumPost = { id: number; author: { nickname: string; rank: Rank; skinVersion: number | null; registeredAt: string; postCount: number }; body: string; createdAt: string; editedAt: string | null; deleted: boolean; quote: { id: number; author: string; excerpt: string } | null; reactions: Record<string, number>; myReaction: string | null; canEdit: boolean; canDelete: boolean };
export type TopicPage = { id: number; title: string; boardId: number; boardName: string; pinned: boolean; closed: boolean; views: number; createdAt: string; subscribed: boolean; canReply: boolean; canModerate: boolean; posts: Page<ForumPost> };
export type Draft = { id: number; boardId: number | null; title: string; body: string; updatedAt: string };

export const capeOfUrl = (nick: string, v: number) => `/api/v1/players/${encodeURIComponent(nick)}/cape?v=${v}`;
export const itemImageUrl = (code: string, v: number) => `/api/v1/shop/items/${encodeURIComponent(code)}/image?v=${v}`;
export const guildImageUrl = (name: string, kind: 'avatar' | 'banner', v: number) => `/api/v1/guilds/${encodeURIComponent(name)}/${kind}?v=${v}`;

// ---- выкуп наказаний ----
export type Buyout = { id: number; type: 'ban' | 'mute'; reason: string; scope: string; expiresAt: string | null; purchasable: boolean; note: string | null };
export type BuyoutOverview = { unbanCost: number; unbanEnabled: boolean; unmuteCost: number; unmuteEnabled: boolean; items: Buyout[] };
export type CapeInfo = { price: number; unlocked: boolean; hasCape: boolean; version: number | null };

// ---- поиск, команда, главная ----
export type SearchResult = { players: Brief[]; guilds: GuildBrief[] };
export type TeamGroup = { rank: Rank; members: Brief[] };
export type Highlights = {
  topPlayers: { player: Brief; likes: number }[];
  topGuilds: GuildBrief[];
};
