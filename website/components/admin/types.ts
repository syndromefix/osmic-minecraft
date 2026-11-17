export type ForumBoardRow = { id: number; name: string; description: string; icon: string; sort: number; staffOnly: boolean };
export type ForumCategoryRow = { id: number; name: string; sort: number; boards: ForumBoardRow[] };
