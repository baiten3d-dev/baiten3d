import { watch } from "node:fs";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import mime from "mime-types";
import { loadBaitenConfig } from "../fs/loadArticlesDirectory";
import {
  type BuildStaticSiteOptions,
  buildStaticSite,
} from "./buildStaticSite";

export interface ServeStaticSiteOptions extends BuildStaticSiteOptions {
  readonly port?: number;
  readonly host?: string;
  readonly watchFiles?: boolean;
}

export interface RunningPreviewServer {
  readonly url: string;
  readonly port: number;
  readonly close: () => Promise<void>;
}

/**
 * ローカルプレビューサーバーを起動する。gzip 圧縮配信とファイル変更時の自動再ビルド・SSE リロードに対応する。
 */
export async function serveStaticSite(
  options: ServeStaticSiteOptions
): Promise<RunningPreviewServer> {
  const projectDir = resolve(options.projectDir);
  const config = await loadBaitenConfig(projectDir);
  const articlesDir = resolve(
    projectDir,
    options.articlesDir ?? config.articlesDir ?? "articles"
  );
  const tempOutDir =
    options.outDir ?? (await mkdtemp(join(tmpdir(), "baiten3d-preview-")));
  const isTempDir = !options.outDir;

  await buildStaticSite({
    ...options,
    projectDir,
    articlesDir,
    outDir: tempOutDir,
    skipHeadFile: true,
    liveReload: options.watchFiles !== false,
  });

  const sseClients = new Set<ServerResponse>();
  let rebuildTimer: ReturnType<typeof setTimeout> | null = null;

  const watcher =
    options.watchFiles === false
      ? null
      : watch(articlesDir, { recursive: true }, () => {
          if (rebuildTimer) clearTimeout(rebuildTimer);
          rebuildTimer = setTimeout(async () => {
            try {
              await buildStaticSite({
                ...options,
                projectDir,
                articlesDir,
                outDir: tempOutDir,
                skipHeadFile: true,
                liveReload: true,
              });
              for (const res of sseClients) {
                res.write("data: reload\n\n");
              }
            } catch (error) {
              console.error("[baiten3d] 再ビルドエラー:", error);
            }
          }, 150);
        });

  const server = createServer((req, res) => {
    void handleRequest(req, res, tempOutDir, sseClients);
  });

  const host = options.host ?? "127.0.0.1";
  const requestedPort = options.port ?? 4173;

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(requestedPort, host, () => resolveListen());
  });

  const addr = server.address();
  const actualPort =
    typeof addr === "object" && addr ? addr.port : requestedPort;
  const url = `http://${host}:${actualPort}/`;

  return {
    url,
    port: actualPort,
    close: async () => {
      if (rebuildTimer) clearTimeout(rebuildTimer);
      watcher?.close();
      for (const client of sseClients) client.end();
      sseClients.clear();
      await new Promise<void>((resolveClose) =>
        server.close(() => resolveClose())
      );
      if (isTempDir) {
        await rm(tempOutDir, { recursive: true, force: true });
      }
    },
  };
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  rootDir: string,
  sseClients: Set<ServerResponse>
): Promise<void> {
  const urlPath = (req.url ?? "/").split("?")[0] ?? "/";

  if (urlPath === "/__baiten_reload") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(": connected\n\n");
    sseClients.add(res);
    req.on("close", () => sseClients.delete(res));
    return;
  }

  const decoded = decodeURIComponent(urlPath);
  const candidate = resolve(rootDir, `.${decoded}`);
  if (!candidate.startsWith(resolve(rootDir))) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  const filePath = await resolveFileToServe(candidate);
  if (!filePath) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
    return;
  }

  const rawBuffer = await readFile(filePath);
  const contentType =
    mime.contentType(basename(filePath)) || "application/octet-stream";
  const acceptsGzip = /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
  const compressible =
    /^(text\/|application\/(javascript|json|xml)|image\/svg\+xml)/.test(
      contentType
    );

  if (acceptsGzip && compressible) {
    const gz = gzipSync(rawBuffer);
    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Encoding": "gzip",
      "Cache-Control": "no-cache",
    });
    res.end(gz);
    return;
  }

  res.writeHead(200, {
    "Content-Type": contentType,
    "Cache-Control": "no-cache",
  });
  res.end(rawBuffer);
}

async function resolveFileToServe(candidate: string): Promise<string | null> {
  try {
    const info = await stat(candidate);
    if (info.isFile()) return candidate;
    if (info.isDirectory()) {
      const indexFile = join(candidate, "index.html");
      const idxInfo = await stat(indexFile);
      if (idxInfo.isFile()) return indexFile;
    }
  } catch {
    return null;
  }
  return null;
}
