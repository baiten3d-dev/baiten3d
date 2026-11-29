import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { type DefaultTreeAdapterTypes, parse } from "parse5";

const MANAGED_META = new Set([
  "author",
  "baiten-root",
  "description",
  "og:description",
  "og:image",
  "og:locale",
  "og:site_name",
  "og:title",
  "og:type",
  "og:url",
  "twitter:card",
  "viewport",
]);

const HEAD_ELEMENTS = new Set(["link", "meta", "script", "style"]);
const HEAD_START = "<!doctype html><html><head>\n";

function managedTag(node: DefaultTreeAdapterTypes.Element): string | undefined {
  const attrs = Object.fromEntries(
    node.attrs.map(({ name, value }) => [name.toLowerCase(), value])
  );
  if (node.tagName === "title" || node.tagName === "base") {
    return `<${node.tagName}>`;
  }
  if (node.tagName === "link") {
    const rel = attrs.rel?.toLowerCase().trim().split(/\s+/) ?? [];
    if (rel.includes("canonical")) return '<link rel="canonical">';
    if (rel.includes("icon")) return '<link rel="icon">';
  }
  if (node.tagName === "meta") {
    if ("charset" in attrs) return "<meta charset>";
    if (attrs["http-equiv"]?.trim().toLowerCase() === "content-type") {
      return '<meta http-equiv="content-type">';
    }
    for (const attr of ["name", "property"] as const) {
      const key = attrs[attr]?.trim().toLowerCase();
      if (key && MANAGED_META.has(key)) {
        return `<meta ${attr}="${key}">`;
      }
    }
  }
  return undefined;
}

function checkHeadFragment(markup: string, label: string): void {
  const fileError = (line: number, message: string): Error =>
    new Error(`${label}:${Math.max(1, line - 1)}: ${message}`);

  const document = parse(`${HEAD_START}${markup}</head><body></body></html>`, {
    sourceCodeLocationInfo: true,
    onParseError(error) {
      throw fileError(error.startLine, `Invalid HTML (${error.code}).`);
    },
  });

  const html = document.childNodes.find(
    (node): node is DefaultTreeAdapterTypes.Element => node.nodeName === "html"
  );
  const head = html?.childNodes.find(
    (node): node is DefaultTreeAdapterTypes.Element => node.nodeName === "head"
  );
  if (
    !head ||
    head.sourceCodeLocation?.endTag?.startOffset !==
      HEAD_START.length + markup.length
  ) {
    throw new Error(
      `${label}: Expected an HTML head fragment. Use metadata, links, scripts, or styles inside the file.`
    );
  }

  for (const node of head.childNodes) {
    if (
      node.nodeName === "#comment" ||
      (node.nodeName === "#text" && "value" in node && !node.value.trim())
    ) {
      continue;
    }

    if (!("tagName" in node)) {
      const line = node.sourceCodeLocation?.startLine ?? 2;
      throw fileError(line, "Expected a meta, link, script, or style tag.");
    }

    const line = node.sourceCodeLocation?.startLine ?? 2;
    const conflict = managedTag(node);
    if (conflict) {
      throw fileError(
        line,
        `${conflict} is managed by Baiten3D. Use the existing site and article settings.`
      );
    }
    if (!HEAD_ELEMENTS.has(node.tagName)) {
      throw fileError(line, "Expected a meta, link, script, or style tag.");
    }
  }
}

function isInsideProject(projectDir: string, targetPath: string): boolean {
  const location = relative(projectDir, targetPath);
  return !isAbsolute(location) && location.split(sep)[0] !== "..";
}

/**
 * Grimoire3D 互換の `headFile` 読み込み・検証ヘルパー。
 *
 * `baiten.yml` の `headFile`（例: `head.html`）から Google Tag Manager や
 * サイト所有権確認タグなどの HTML フラグメントを読み込み、安全性を検証して返す。
 */
export async function readHeadFile(
  projectDir: string,
  setting: unknown
): Promise<string> {
  if (setting === undefined) return "";
  if (
    typeof setting !== "string" ||
    !setting.trim() ||
    isAbsolute(setting) ||
    /^[a-z][a-z\d+.-]*:/i.test(setting)
  ) {
    throw new Error(
      "baiten.yml: headFile must be a relative path within the project."
    );
  }

  const label = `baiten.yml: headFile ${JSON.stringify(setting)}`;
  const project = await realpath(projectDir);
  const requested = resolve(project, setting);
  const outside = () => new Error(`${label}: Use a path within the project.`);
  if (!isInsideProject(project, requested)) throw outside();

  const unreadable = (cause: unknown) =>
    new Error(
      `${label}: Cannot read the HTML file. Check that it exists and is readable.`,
      { cause }
    );
  const resolvedPath = await realpath(requested).catch((error: unknown) => {
    throw unreadable(error);
  });
  if (!isInsideProject(project, resolvedPath)) throw outside();

  let markup: string;
  try {
    if (!(await stat(resolvedPath)).isFile()) {
      throw new Error("Expected a file.");
    }
    markup = (await readFile(resolvedPath, "utf8")).replace(/^\uFEFF/, "");
  } catch (error) {
    throw unreadable(error);
  }

  checkHeadFragment(markup, label);
  return markup;
}
