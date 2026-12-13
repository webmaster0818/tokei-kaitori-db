// 売却ガイド（content/guides/*.md）の価格欄を、ビルド時に日次の集計（summarize）から埋める（2026-12-12）。
//
// ⚠️ 以前はガイドの価格表を手で書いた「時点記録」で、日次（11:25）は /ref/ の価格だけを作り直していたため、
//    ガイドだけが取得日の古い値のまま残った（12/8 /guide/rolex-thunderbird/ が 11/29 のまま）。
//    → 表の価格欄に下の記法を書くと、ビルド時の最新スナップショットの値に置き換わる。値は型番ページと同じ定義。
//
// 記法（型番は data/prices の ref と同じ表記。大文字小文字は区別しない）
//   {{取得日}}            最新スナップショットの日付（例 2026年12月11日）
//   {{最高:REF}}          上限額（最高）＝ summarize().ceilingMax。最も高い店の状態が中古以外なら（未使用）等を付ける
//   {{最高店:REF}}        上限額（最高）を公開している買取店（同額は「・」で並べる）
//   {{最低:REF}}          上限額（最低）＝ summarize().ceilingMin
//   {{社数:REF}}          比較社数（価格を取得できた買取店の数＝型番ページの社数と同じ）
//   {{中古最高:REF}}      状態が中古の行だけで求めた上限額（最高）
//   {{店:REF:shop_id}}    その店の代表値（shopCeilings と同じ定義）
//   {{行:REF:shop_id:語}} その店の、掲載名（model）と文字盤（dial）に語をすべて含む行の価格（2026-12-13 追加）。
//                         語は「+」でつなぐと全部を含む行、先頭に「!」を付けるとその語を含まない行。
//                         同じ店が同じ型番を仕様（ブレス/ストラップ・文字盤）ごとに別の価格で載せている表に使う。
//                         当てはまる行の価格が1つにそろわないとき・行が無いときは「—」（推測でまとめない）
// 値が無いとき（その日に取得できなかった型番・店）は「—」を出す。数値を推測で埋めない。
import { latestDate, shopCeilings, summarize, currentRecords, yen } from "./prices";

const TOKEN = /\{\{([^{}:]+)(?::([^{}:]+))?(?::([^{}:]+))?(?::([^{}:]+))?\}\}/g;

export function jaDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

function findRef(ref: string, date: string): string | null {
  const want = ref.trim().toLowerCase();
  const hit = currentRecords(date).find((r) => r.ref.toLowerCase() === want);
  return hit ? hit.ref : null;
}

export function expandPriceTokens(body: string, date = latestDate()): string {
  if (!body.includes("{{")) return body;
  return body.replace(TOKEN, (all, name: string, a?: string, b?: string, w3?: string) => {
    const key = name.trim();
    if (key === "取得日") return jaDate(date);
    if (!a) return all;
    const ref = findRef(a, date);
    const s = ref ? summarize(ref, date) : null;
    if (!s) return "—";
    switch (key) {
      case "最高": {
        if (s.ceilingMax == null) return "—";
        const c = s.topShop?.condition;
        return yen(s.ceilingMax) + (c && c !== "中古" ? `（${c}）` : "");
      }
      case "最高店":
        return s.ceilingMax == null ? "—" : s.ceilings.filter((c) => c.price === s.ceilingMax).map((c) => c.shop).join("・");
      case "最低":
        return s.ceilingMin == null ? "—" : yen(s.ceilingMin);
      case "社数":
        return `${s.shops.length}社`;
      case "中古最高": {
        const used = shopCeilings(s.records.filter((r) => r.condition === "中古"));
        return used.length ? yen(used[0].price) : "—";
      }
      case "店": {
        const c = b ? s.ceilings.find((x) => x.shop_id === b.trim()) : undefined;
        return c ? yen(c.price) : "—";
      }
      case "行": {
        if (!b || !w3) return all;
        const words = w3.split("+").map((w) => w.trim()).filter(Boolean);
        const rows = s.records.filter((r) => {
          if (r.shop_id !== b.trim()) return false;
          if (r.price_type !== "上限" && r.price_type !== "相場") return false;
          const text = `${r.model ?? ""} ${r.dial ?? ""}`;
          return words.every((w) => (w.startsWith("!") ? !text.includes(w.slice(1)) : text.includes(w)));
        });
        const prices = [...new Set(rows.map((r) => r.price_jpy))];
        return prices.length === 1 ? yen(prices[0]) : "—";
      }
      default:
        return all;
    }
  });
}
