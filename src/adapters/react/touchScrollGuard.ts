/**
 * タッチ開始位置が横スクロール可能な領域（コードブロック・表・横スクロールコンテナ等）の
 * 内部かどうかを判定し、ページめくりスワイプとの誤判定を防ぐ。
 */
export function isInsideHorizontallyScrollable(
  target: EventTarget | null,
  boundary: HTMLElement | null
): boolean {
  let node: HTMLElement | null =
    target instanceof HTMLElement
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  while (node && node !== boundary) {
    if (
      node.tagName === "PRE" ||
      node.classList.contains("baiten-figure--code") ||
      node.classList.contains("baiten-figure--table") ||
      (node.classList.contains("baiten-mag-scroll") &&
        node.classList.contains("is-vertical"))
    ) {
      return true;
    }

    if (node.scrollWidth > node.clientWidth + 2) {
      const overflowX =
        typeof window !== "undefined"
          ? window.getComputedStyle(node).overflowX
          : "";
      if (overflowX === "auto" || overflowX === "scroll") {
        return true;
      }
    }

    node = node.parentElement;
  }

  return false;
}
