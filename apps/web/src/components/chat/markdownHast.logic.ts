export function plainHastText(node: unknown): string | null {
  if (!node || typeof node !== "object" || !("children" in node) || !Array.isArray(node.children)) {
    return null;
  }
  const parts = node.children.map((child) => {
    if (
      child &&
      typeof child === "object" &&
      "type" in child &&
      child.type === "text" &&
      "value" in child &&
      typeof child.value === "string"
    ) {
      return child.value;
    }
    return null;
  });
  return parts.every((part) => part !== null) ? parts.join("") : null;
}

export function hastPlainTextDeep(node: unknown): string {
  if (!node || typeof node !== "object") return "";
  if ("type" in node && node.type === "text" && "value" in node && typeof node.value === "string") {
    return node.value;
  }
  if (!("children" in node) || !Array.isArray(node.children)) return "";
  return node.children.map(hastPlainTextDeep).join("");
}

export function hastHasText(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  if (
    "type" in node &&
    node.type === "text" &&
    "value" in node &&
    typeof node.value === "string" &&
    node.value.trim().length > 0
  ) {
    return true;
  }
  return "children" in node && Array.isArray(node.children) && node.children.some(hastHasText);
}

/** The href of a link that opens the node's text, looking through one leading paragraph. */
export function leadingLinkHref(node: unknown): string | null {
  const first = firstContentChild(node);
  if (!first || first.type !== "element") return null;
  if (first.tagName === "p") return leadingLinkHref(first);
  const href = first.tagName === "a" ? first.properties?.href : undefined;
  return typeof href === "string" ? href : null;
}

type HastChild = {
  type?: string;
  value?: unknown;
  tagName?: string;
  properties?: { href?: unknown };
};

function firstContentChild(node: unknown): HastChild | null {
  if (!node || typeof node !== "object" || !("children" in node) || !Array.isArray(node.children)) {
    return null;
  }
  const children: HastChild[] = node.children;
  return (
    children.find(
      (child) => !(child.type === "text" && typeof child.value === "string" && !child.value.trim()),
    ) ?? null
  );
}
