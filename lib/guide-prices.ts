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
//   {{一覧:REF}}          中古の価格を店ごとに「店名 〇円」で並べる（2026-12-23 追加）。相場は（相場）、通常の買取価格は（通常）、
//                         取得日が最新スナップショットより前の値（引き継ぎ分）は（〇月〇日取得）を付ける
//   {{差額:REF}}          中古の上限額・相場の、最も高い店と最も低い店の差（通常の買取価格は含めない・2社未満は「—」）
//   {{範囲:GROUP}}        型番の組（GUIDE_GROUPS）の中古の上限額・相場の最低〜最高
//   {{差額中央値:GROUP}} {{差額型番数:GROUP}} {{差額上位:GROUP:件数}} {{最高店の内訳:GROUP}}  組の中での店舗間の差額の集計
//   {{未使用比:shop_id:項目}}  ロレックスの、同じ店・型番・仕様で未使用と中古の上限額が1つずつそろう組の集計（shop_id は all も可。
//                         項目＝型番数・組数・中央値・範囲・差額）
//   {{クオーツ:項目}}     掲載名にクォーツ・クオーツ・QZ とある型番の数（項目＝型番数・ブランド別・店舗別）
// 値が無いとき（その日に取得できなかった型番・店）は「—」を出す。数値を推測で埋めない。
import { latestDate, shopCeilings, summarize, currentRecords, yen, type PriceRecord } from "./prices";
import { FROZEN_SHOPS, frozenShop } from "./frozen";

const TOKEN = /\{\{([^{}:]+)(?::([^{}:]+))?(?::([^{}:]+))?(?::([^{}:]+))?\}\}/g;

export function jaDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}年${m}月${d}日`;
}

// ── 2026-12-23 追加：型番の組・店舗間の差額・状態別の集計（値はすべて currentRecords の実レコードから計算する） ──

/** 集計に使う型番の組。ガイドの表に載せている型番と同じにする（表の行を増減したらここも直す） */
export const GUIDE_GROUPS: Record<string, string[]> = {
  "タンクフランセーズ": ["W102631", "W2TA0003", "W4TA0008", "W4TA0009", "W4TA0020", "W4TA0021", "W5000156", "W5000256", "W50002N2", "W500264H", "W51001Q3", "W51002Q3", "W51003Q3", "W51004Q4", "W51005Q4", "W51007Q4", "W51008Q3", "W51011Q3", "W51012Q4", "W51026Q3", "W51027Q4", "W51028Q3", "W51030Q3", "W51034Q3", "W51035Q3", "WE110004", "WE110006", "WGTA0032", "WGTA0114", "WSTA0065", "WSTA0067", "WSTA0074"],
  "カリブル": ["W2CA0004", "W7100016", "W7100036", "W7100037", "W7100039", "W7100041", "W7100045", "W7100046", "W7100050", "W7100051", "W7100052", "W7100054", "W7100055", "W7100056", "W7100057", "W7100061", "WSCA0010"],
  "カリブルダイバーSS": ["W7100056", "W7100057"],
  "カリブルシルバー革": ["W7100037"],
  "アクアテラ": ["220.10.38.20.01.001", "220.10.38.20.02.001", "220.10.38.20.03.001", "220.10.41.21.01.001", "220.10.41.21.02.001", "220.10.41.21.03.002", "231.10.39.21.01.001", "231.10.39.21.01.002", "231.10.39.21.02.001", "231.10.39.21.02.002", "231.10.39.21.03.001", "231.10.39.21.03.002", "231.10.39.21.06.001", "231.10.39.22.01.001", "231.10.39.22.02.001", "231.10.39.60.02.001", "231.10.39.60.06.001", "231.10.42.21.01.001", "231.10.42.21.01.002", "231.10.42.21.02.001", "231.10.42.21.02.004", "231.10.42.21.03.001", "231.10.42.21.06.001", "231.10.42.22.01.001", "231.10.42.22.02.001", "231.10.42.22.03.001", "231.10.43.22.01.001", "231.10.43.22.01.002", "231.10.43.22.03.001", "231.10.43.52.02.001", "231.10.43.52.03.001", "231.10.43.52.06.001", "231.10.44.50.01.001", "231.10.44.50.04.001", "231.10.44.50.06.001", "231.10.44.50.09.001", "231.10.44.52.04.001", "231.13.39.21.03.001", "231.13.42.21.02.001", "231.13.42.21.03.001", "231.13.42.21.06.001", "231.13.44.50.01.001", "231.13.44.50.02.001"],
  "アクアテラ3針": ["220.10.38.20.01.001", "220.10.38.20.02.001", "220.10.38.20.03.001", "220.10.41.21.01.001", "220.10.41.21.02.001", "220.10.41.21.03.002", "231.10.39.21.01.001", "231.10.39.21.01.002", "231.10.39.21.02.001", "231.10.39.21.02.002", "231.10.39.21.03.001", "231.10.39.21.03.002", "231.10.39.21.06.001", "231.10.42.21.01.001", "231.10.42.21.01.002", "231.10.42.21.02.001", "231.10.42.21.02.004", "231.10.42.21.03.001", "231.10.42.21.06.001", "231.13.39.21.03.001", "231.13.42.21.02.001", "231.13.42.21.03.001", "231.13.42.21.06.001"],
  "アクアテラクオーツ": ["231.10.39.60.02.001", "231.10.39.60.06.001"],
  "アクアテラ年次": ["231.10.39.22.01.001", "231.10.39.22.02.001", "231.10.43.22.01.002"],
  "アクアテラクロノ": ["231.10.44.50.01.001", "231.10.44.50.04.001", "231.10.44.50.06.001", "231.10.44.50.09.001", "231.13.44.50.01.001", "231.13.44.50.02.001"],
  "アクアテラGMT": ["231.10.43.22.01.001", "231.10.43.22.03.001"],
  "スピマスプロ": ["310.30.42.50.01.001", "310.30.42.50.01.002", "310.30.42.50.04.001", "310.32.42.50.01.001", "310.32.42.50.01.002", "311.30.42.30.01.004", "311.30.42.30.01.005", "311.30.42.30.01.006", "311.33.42.30.01.001", "3570.50", "3573.50", "3576.50", "3590.50", "3560.50", "310.20.42.50.01.001", "310.32.42.50.02.001", "522.20.42.30.06.001", "522.30.42.30.06.001"],
  "スピマスプロ通常": ["310.30.42.50.01.001", "310.30.42.50.01.002", "310.30.42.50.04.001", "310.32.42.50.01.001", "310.32.42.50.01.002", "311.30.42.30.01.004", "311.30.42.30.01.005", "311.30.42.30.01.006", "311.33.42.30.01.001", "3570.50", "3573.50", "3576.50", "3590.50", "3560.50"],
  "スピマスプロ3861": ["310.30.42.50.01.001", "310.30.42.50.01.002", "310.30.42.50.04.001", "310.32.42.50.01.001", "310.32.42.50.01.002"],
  "スピマスプロ311": ["311.30.42.30.01.004", "311.30.42.30.01.005", "311.30.42.30.01.006", "311.33.42.30.01.001"],
  "スピマスプロ4桁": ["3570.50", "3573.50", "3576.50", "3590.50", "3560.50"],
};

/** 一覧の店の並び（表の見た目を日によって変えない） */
const SHOP_ORDER = ["ginzarasin", "nanboya", "daikokuya", "rodeodrive", "quark", "watchnian", "jackroad", "galleryrare"];
const shopOrder = (id: string) => (SHOP_ORDER.indexOf(id) < 0 ? 99 : SHOP_ORDER.indexOf(id));

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function usedRecords(refRaw: string, date: string): PriceRecord[] {
  const ref = findRef(refRaw, date);
  return ref ? currentRecords(date).filter((r) => r.ref === ref && r.condition === "中古") : [];
}

/** 中古の上限額・相場の、店ごとの代表値（高い順） */
function usedCeilings(ref: string, date: string) {
  return shopCeilings(usedRecords(ref, date));
}

function spreadOf(ref: string, date: string): number | null {
  const c = usedCeilings(ref, date);
  return c.length >= 2 ? c[0].price - c[c.length - 1].price : null;
}

function listOf(ref: string, date: string): string {
  const rows = usedRecords(ref, date);
  const ceil = usedCeilings(ref, date);
  const ids = [...new Set(rows.map((r) => r.shop_id))].sort((a, b) => shopOrder(a) - shopOrder(b));
  const out = ids.map((id) => {
    const mine = rows.filter((r) => r.shop_id === id);
    const c = ceil.find((x) => x.shop_id === id);
    const base = c ? mine.filter((r) => r.price_type === c.price_type) : mine;
    const price = c ? c.price : median(mine.map((r) => r.price_jpy));
    if (price == null) return null;
    const notes: string[] = [];
    if (c?.price_type === "相場") notes.push("相場");
    if (!c) notes.push("通常");
    // 月次公開の店（なんぼや）は取得日ではなく月で管理しているため対象外
    const got = base.map((r) => r.fetched_at).sort().at(-1);
    if (got && got < date && (frozenShop(id) || !base.some((r) => r.price_month))) {
      const [, m, d] = got.split("-").map(Number);
      notes.push(`${m}月${d}日取得`);
    }
    return `${mine[0].shop} ${yen(Math.round(price))}${notes.length ? `（${notes.join("・")}）` : ""}`;
  }).filter((x): x is string => !!x);
  return out.length ? out.join("／") : "—";
}

function groupToken(key: string, group: string, arg: string | undefined, date: string): string | null {
  const refs = GUIDE_GROUPS[group];
  if (!refs) return null;
  if (key === "範囲") {
    const ps = refs.flatMap((r) => usedCeilings(r, date).map((c) => c.price));
    if (!ps.length) return "—";
    const [lo, hi] = [Math.min(...ps), Math.max(...ps)];
    return lo === hi ? yen(lo) : `${yen(lo)}〜${yen(hi)}`;
  }
  const spreads = refs.map((ref) => ({ ref, v: spreadOf(ref, date) })).filter((x): x is { ref: string; v: number } => x.v != null);
  if (key === "差額型番数") return `${spreads.length}型番`;
  if (key === "差額中央値") {
    const m = median(spreads.map((x) => x.v));
    return m == null ? "—" : yen(Math.round(m));
  }
  if (key === "差額上位") {
    const top = [...spreads].sort((a, b) => b.v - a.v).slice(0, Number(arg) || 3);
    return top.length ? top.map((x) => `${x.ref}（${yen(x.v)}）`).join("、") : "—";
  }
  if (key === "最高店の内訳") {
    const n = new Map<string, number>();
    let tie = 0;
    for (const { ref } of spreads) {
      const c = usedCeilings(ref, date);
      if (c[1].price === c[0].price) { tie++; continue; }
      n.set(c[0].shop, (n.get(c[0].shop) ?? 0) + 1);
    }
    const parts = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ja")).map(([shop, k]) => `${shop} ${k}型番`);
    if (tie) parts.push(`複数の店が同額 ${tie}型番`);
    return parts.length ? parts.join("、") : "—";
  }
  return null;
}

/** 未使用と中古の上限額が1つずつそろう組（ロレックス・同じ店・型番・モデル名・文字盤） */
function conditionPairs(date: string) {
  const g = new Map<string, { shop_id: string; ref: string; n: number[]; u: number[] }>();
  for (const r of currentRecords(date)) {
    if (r.brand !== "ロレックス" || r.price_type !== "上限") continue;
    if (r.condition !== "未使用" && r.condition !== "中古") continue;
    const k = [r.shop_id, r.ref, r.model ?? "", r.dial ?? ""].join("\u0000");
    const e = g.get(k) ?? { shop_id: r.shop_id, ref: r.ref, n: [], u: [] };
    // 複数の価格を中央値にまとめた行は「1つずつ」に当たらないため、組にしない
    const vals = r.collapsed ? [r.collapsed.min, r.collapsed.max] : [r.price_jpy];
    (r.condition === "未使用" ? e.n : e.u).push(...vals);
    g.set(k, e);
  }
  return [...g.values()]
    .filter((e) => new Set(e.n).size === 1 && new Set(e.u).size === 1)
    .map((e) => ({ shop_id: e.shop_id, ref: e.ref, ratio: e.u[0] / e.n[0], diff: e.n[0] - e.u[0] }));
}

/** all で合わせる店＝ガイド rolex-scratches の表に載せている4社 */
const CONDITION_SHOPS = ["daikokuya", "ginzarasin", "galleryrare", "rodeodrive"];

function conditionToken(shop: string, field: string, date: string): string | null {
  const rows = conditionPairs(date).filter((e) => (shop === "all" ? CONDITION_SHOPS.includes(e.shop_id) : e.shop_id === shop));
  const pct = (x: number) => (x * 100).toFixed(1);
  if (field === "型番数") return `${new Set(rows.map((e) => e.ref)).size}型番`;
  if (field === "組数") return String(rows.length);
  if (!["中央値", "範囲", "差額"].includes(field)) return null;
  if (!rows.length) return "—";
  const rs = rows.map((e) => e.ratio);
  if (field === "中央値") return `${pct(median(rs)!)}%`;
  if (field === "範囲") return `${pct(Math.min(...rs))}〜${pct(Math.max(...rs))}%`;
  return yen(Math.round(median(rows.map((e) => e.diff))!));
}

function quartzToken(field: string, date: string): string | null {
  const rows = currentRecords(date).filter((r) => /クォーツ|クオーツ|QZ/.test(`${r.model ?? ""} ${r.dial ?? ""}`));
  if (field === "型番数") return `${new Set(rows.map((r) => r.ref)).size}型番`;
  const by = new Map<string, Set<string>>();
  for (const r of rows) {
    const k = field === "ブランド別" ? (r.brand ?? "").replace("オーデマ・ピゲ", "オーデマ ピゲ") : field === "店舗別" ? r.shop : "";
    if (!k) return null;
    by.set(k, (by.get(k) ?? new Set<string>()).add(r.ref));
  }
  const parts = [...by].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0], "ja")).map(([k, v]) => `${k} ${v.size}型番`);
  return parts.length ? parts.join("、") : "—";
}

function findRef(ref: string, date: string): string | null {
  const want = ref.trim().toLowerCase();
  const hit = currentRecords(date).find((r) => r.ref.toLowerCase() === want);
  return hit ? hit.ref : null;
}

/** 本文の記法が使う値に、取得を終了した店（data/frozen-shops.json）の価格が含まれるか */
function frozenInTokens(body: string, date: string) {
  const rows = currentRecords(date);
  return FROZEN_SHOPS.filter((f) => {
    const refs = new Set(rows.filter((r) => r.shop_id === f.id).map((r) => r.ref.toLowerCase()));
    for (const [, name, a, b] of body.matchAll(TOKEN)) {
      const key = name.trim();
      if (!a || key === "未使用比") continue;
      if (key === "クオーツ") {
        if (rows.some((r) => r.shop_id === f.id && /クォーツ|クオーツ|QZ/.test(`${r.model ?? ""} ${r.dial ?? ""}`))) return true;
        continue;
      }
      if (GUIDE_GROUPS[a.trim()]) {
        if (GUIDE_GROUPS[a.trim()].some((x) => refs.has(x.toLowerCase()))) return true;
        continue;
      }
      if ((key === "店" || key === "行") && b?.trim() !== f.id) continue;
      if (refs.has(a.trim().toLowerCase())) return true;
    }
    return false;
  });
}

/**
 * 取得を終了した店の価格を含むガイドに、その取得日の注記を1回だけ入れる。
 * 入れる位置は、価格表の前置き（「…自動で更新しています）。」）の直後。無ければ最初の {{取得日}} の文の直後。
 * ⚠️ 「{{取得日}}に取得」の並びは崩さない（毎朝の鮮度点検 daily-site-check.py がこの並びの日付を読む）。
 */
function withFrozenNote(body: string, date: string): string {
  const frozen = frozenInTokens(body, date).filter((f) => f.date < date);
  if (!frozen.length) return body;
  const mark = "自動で更新しています）。";
  const table = body.indexOf(mark);
  const first = body.indexOf("{{取得日}}");
  const end = table >= 0 ? table + mark.length : first >= 0 ? body.indexOf("。", first) + 1 : 0;
  if (end <= 0) return body;
  const note = `${frozen.map((f) => `${f.name}の価格は${f.dateJa}に取得した値で、以降は更新していません。`).join("")}`;
  return body.slice(0, end) + note + body.slice(end);
}

export function expandPriceTokens(body: string, date = latestDate()): string {
  if (!body.includes("{{")) return body;
  body = withFrozenNote(body, date);
  return body.replace(TOKEN, (all, name: string, a?: string, b?: string, w3?: string) => {
    const key = name.trim();
    if (key === "取得日") return jaDate(date);
    if (!a) return all;
    if (["範囲", "差額中央値", "差額型番数", "差額上位", "最高店の内訳"].includes(key)) return groupToken(key, a.trim(), b?.trim(), date) ?? all;
    if (key === "未使用比") return (b && conditionToken(a.trim(), b.trim(), date)) ?? all;
    if (key === "クオーツ") return quartzToken(a.trim(), date) ?? all;
    if (key === "一覧") return listOf(a, date);
    if (key === "差額") {
      const v = spreadOf(a, date);
      return v == null ? "—" : yen(v);
    }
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
