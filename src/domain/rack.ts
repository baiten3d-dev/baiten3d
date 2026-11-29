import type {
  ComposedEdition,
  ComposedPublication,
  PublicationFormat,
} from "./types";

export interface RackSlotItem {
  readonly key: string;
  readonly publication: ComposedPublication;
  /** 特定号を直接開く場合のみ指定（未指定は媒体の最新号を開く） */
  readonly edition?: ComposedEdition;
}

/**
 * 売店ラックへ陳列するスロット一覧を決定する純粋関数。
 *
 * 1. `publication.config.displayOnRack !== false` の媒体（最新号）を陳列する。
 *    同じカテゴリーに複数冊あってもすべて並立できる（連載・特集のずらり陳列対応）。
 * 2. 過去号のうち `edition.displayOnRack === true` を明示した号も個別スロットとして追加する。
 * 3. 同一カテゴリーの媒体がすべて `displayOnRack: false` の場合でも、
 *    そのカテゴリーで最新（`publishedAt` 降順）の1冊は自動でラックへ陳列保証する。
 */
export function resolveRackSlots(
  publications: readonly ComposedPublication[],
  format: PublicationFormat
): RackSlotItem[] {
  const candidates = publications.filter((p) => p.config.format === format);
  if (candidates.length === 0) return [];

  const shownPubIds = new Set<string>();
  const slots: RackSlotItem[] = [];

  for (const pub of candidates) {
    if (pub.config.displayOnRack !== false) {
      shownPubIds.add(pub.config.id);
      slots.push({
        key: pub.config.id,
        publication: pub,
      });
    }

    // 過去号で明示的に displayOnRack: true が付いた号も並べる
    const latestId = pub.latestEdition?.id;
    for (const edition of pub.editions) {
      if (edition.id === latestId) continue;
      if (edition.displayOnRack === true) {
        shownPubIds.add(pub.config.id);
        slots.push({
          key: `${pub.config.id}::${edition.id}`,
          publication: pub,
          edition,
        });
      }
    }
  }

  // カテゴリーごとに最低1冊（最新公開日の1冊）が必ず陳列されるよう保証する
  const byCategory = new Map<string, ComposedPublication[]>();
  for (const pub of candidates) {
    const cat = pub.config.category;
    const list = byCategory.get(cat) ?? [];
    list.push(pub);
    byCategory.set(cat, list);
  }

  for (const list of byCategory.values()) {
    const hasAnyShown = list.some((p) => shownPubIds.has(p.config.id));
    if (hasAnyShown) continue;

    const newest = [...list].sort((a, b) => {
      const dateA = a.latestEdition?.publishedAt ?? "";
      const dateB = b.latestEdition?.publishedAt ?? "";
      if (dateA !== dateB) return dateB.localeCompare(dateA);
      return (a.config.order ?? 999) - (b.config.order ?? 999);
    })[0];

    if (newest) {
      shownPubIds.add(newest.config.id);
      slots.push({
        key: newest.config.id,
        publication: newest,
      });
    }
  }

  // 元の表示順（order / id順）を保って返す
  const indexMap = new Map(candidates.map((p, idx) => [p.config.id, idx]));
  return slots.sort((a, b) => {
    const idxDiff =
      (indexMap.get(a.publication.config.id) ?? 999) -
      (indexMap.get(b.publication.config.id) ?? 999);
    if (idxDiff !== 0) return idxDiff;
    if (!a.edition && b.edition) return -1;
    if (a.edition && !b.edition) return 1;
    return (b.edition?.publishedAt ?? "").localeCompare(
      a.edition?.publishedAt ?? ""
    );
  });
}

/**
 * 1段あたり最大 `maxPerRow` 冊（既定4冊）で多段ラック行へ分割する。
 */
export function chunkRackRows<T>(
  items: readonly T[],
  maxPerRow = 4
): readonly (readonly T[])[] {
  if (items.length === 0) return [];
  const size = Math.max(1, maxPerRow);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

/**
 * ナビゲーションリンク先として安全な URL / 相対パスのみを許可する。
 */
export function isSafeNavigationHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../") ||
    trimmed.startsWith("#")
  ) {
    return !trimmed.startsWith("//");
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
