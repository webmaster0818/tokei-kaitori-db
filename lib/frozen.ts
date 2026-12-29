// 自動取得をやめた買取店（data/frozen-shops.json）。最後に取得した日の価格を、その日付を明記して掲載し続ける。
// ⚠️ 「毎日取得」と書く文は、この一覧の店を除いた書き方にすること。
import data from "@/data/frozen-shops.json";

export type FrozenShop = { id: string; name: string; date: string; dateJa: string };

const ja = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
};

export const FROZEN_SHOPS: FrozenShop[] = Object.entries(data.shops).map(([id, s]) => ({
  id, name: s.name, date: s.last_fetched, dateJa: ja(s.last_fetched),
}));

export const frozenShop = (id: string): FrozenShop | null => FROZEN_SHOPS.find((s) => s.id === id) ?? null;

/** 「なんぼやの価格は2026年12月28日に取得した値で、以降は更新していません。」（該当店が無ければ null） */
export function frozenNote(ids?: Iterable<string>): string | null {
  const want = ids ? new Set(ids) : null;
  const hit = FROZEN_SHOPS.filter((s) => !want || want.has(s.id));
  return hit.length
    ? hit.map((s) => `${s.name}の価格は${s.dateJa}に取得した値で、以降は更新していません。`).join("")
    : null;
}
