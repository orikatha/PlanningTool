import { $APP } from "./js/shared.js";

(() => {
  const bridgeVersion = "20260503-object-id-wait-url-fallback";
  let originalTriggerDownloadUri = null;
  let activeExportCapture = null;
  const allowedOrigins = new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5733",
    "http://127.0.0.1:5733",
  ]);
  const uuidPattern = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

  function extractUuid(value) {
    if (typeof value !== "string") return null;
    const match = value.match(uuidPattern);
    return match ? match[0] : null;
  }

  function parseWorkspaceParams() {
    const url = new URL(window.location.href);
    const queryStart = url.hash.indexOf("?");
    const params = new URLSearchParams(queryStart >= 0 ? url.hash.slice(queryStart + 1) : "");
    return {
      fileId: extractUuid(params.get("file-id")),
      pageId: extractUuid(params.get("page-id")),
      boardId: extractUuid(params.get("board-id")),
      componentId: extractUuid(params.get("component-id")),
    };
  }

  function app() {
    return $APP;
  }

  function deref(ref) {
    const runtime = app();
    const derefFn = runtime?.$cljs$core$_deref$$ ?? runtime?.$rumext$v2$deref$$;
    return typeof derefFn === "function" && ref ? derefFn(ref) : null;
  }

  function cljToJs(value) {
    const runtime = app();
    const convert = runtime?.$cljs$core$clj__GT_js$$;
    if (typeof convert === "function") {
      try {
        return convert(value);
      } catch {
        return value;
      }
    }
    return value;
  }

  function cljsSeqToArray(value) {
    const runtime = app();
    const seq = runtime?.$cljs$core$seq$$;
    const first = runtime?.$cljs$core$first$$;
    const next = runtime?.$cljs$core$next$$;
    if (typeof seq !== "function" || typeof first !== "function" || typeof next !== "function") return [];

    const result = [];
    let cursor = seq(value);
    let guard = 0;
    while (cursor && guard < 100) {
      result.push(first(cursor));
      cursor = next(cursor);
      guard += 1;
    }
    return result;
  }

  function cljsString(value) {
    const runtime = app();
    const str = runtime?.$cljs$core$str$$;
    if (typeof str === "function") {
      try {
        return str(value);
      } catch {
        return String(value);
      }
    }
    return String(value);
  }

  function cljsPrString(value) {
    const runtime = app();
    const prStr = runtime?.$cljs$core$pr_str$$;
    if (typeof prStr === "function") {
      try {
        return prStr(value);
      } catch {
        return "";
      }
    }
    return "";
  }

  function readKeyword(mapLike, keywordName) {
    const runtime = app();
    const keyword = runtime?.[keywordName];
    const get = runtime?.$cljs$core$get$$?.$cljs$core$IFn$_invoke$arity$2$;
    if (typeof keyword === "function") {
      try {
        const value = keyword(mapLike);
        if (value) return value;
      } catch {
        // Try cljs.core/get below.
      }
    }
    if (typeof get === "function" && keyword) {
      try {
        return get(mapLike, keyword);
      } catch {
        return null;
      }
    }
    return null;
  }

  function getSelectedObjectId() {
    const runtime = app();
    const selectedRef = runtime?.$app$main$refs$selected_shapes$$;
    const selected = deref(selectedRef);
    const jsSelected = cljToJs(selected);
    const candidates = [
      ...(Array.isArray(jsSelected) ? jsSelected : []),
      ...cljsSeqToArray(selected),
    ];

    for (const candidate of candidates) {
      const id = extractUuid(cljsString(candidate));
      if (id) return id;
    }

    const selectedText = `${cljsString(selected)} ${cljsPrString(selected)}`;
    const selectedTextId = extractUuid(selectedText);
    if (selectedTextId) return selectedTextId;

    const objectsRef = runtime?.$app$main$refs$workspace_page_objects$$;
    const objects = deref(objectsRef);
    const selectedKeyword = runtime?.$APP?.$cljs$cst$1906$selected$$ ?? runtime?.$cljs$cst$1906$selected$$;
    const idKeywordName = "$cljs$cst$266$id$$";
    const allObjects = [
      ...cljsSeqToArray(readKeyword(objects, "$cljs$cst$1906$selected$$")),
      ...cljsSeqToArray(objects),
    ];
    for (const item of allObjects) {
      const selectedFlag = selectedKeyword && typeof selectedKeyword === "function" ? selectedKeyword(item) : null;
      if (!selectedFlag) continue;
      const id = extractUuid(cljsString(readKeyword(item, idKeywordName)) || cljsPrString(item));
      if (id) return id;
    }

    const selectedLayer = document.querySelector('[aria-selected="true"], [aria-checked="true"], .selected, [class*="selected"]');
    return extractUuid(selectedLayer?.id) ?? extractUuid(selectedLayer?.getAttribute("data-id")) ?? null;
  }

  function wait(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  async function waitForSelectedObjectId(debug) {
    const delays = [0, 100, 250, 500, 750];
    for (let index = 0; index < delays.length; index += 1) {
      if (delays[index] > 0) await wait(delays[index]);
      const selectedObjectId = getSelectedObjectId();
      debug.selectedReadAttempts = index + 1;
      if (selectedObjectId) return selectedObjectId;
    }
    return null;
  }

  function parseObjectIdFromWorkspaceUrl(value) {
    if (typeof value !== "string") return null;

    try {
      const url = new URL(value, window.location.href);
      const queryStart = url.hash.indexOf("?");
      const params = new URLSearchParams(queryStart >= 0 ? url.hash.slice(queryStart + 1) : "");
      return (
        extractUuid(params.get("shape-id")) ??
        extractUuid(params.get("object-id")) ??
        extractUuid(params.get("board-id")) ??
        extractUuid(params.get("component-id"))
      );
    } catch {
      return null;
    }
  }

  function buildSelectedObjectUrl(objectId) {
    if (!objectId) return null;

    const url = new URL(window.location.href);
    const queryStart = url.hash.indexOf("?");
    const route = queryStart >= 0 ? url.hash.slice(0, queryStart) : url.hash || "#/workspace";
    const params = new URLSearchParams(queryStart >= 0 ? url.hash.slice(queryStart + 1) : "");
    params.set("board-id", objectId);
    params.delete("component-id");
    params.delete("comment-id");
    url.hash = `${route}?${params.toString()}`;
    return url.href;
  }

  function getProfileId() {
    const runtime = app();
    const profile = deref(runtime?.$app$main$refs$profile$$);
    return (
      extractUuid(cljsString(readKeyword(profile, "$cljs$cst$266$id$$"))) ??
      extractUuid(cljsPrString(profile))
    );
  }

  function cljsMap(entries) {
    const runtime = app();
    return new runtime.$cljs$core$PersistentArrayMap$$(null, entries.length, entries.flatMap(([key, value]) => [key, value]), null);
  }

  function cljsKeyword(name) {
    const runtime = app();
    const keyword = runtime?.$cljs$core$keyword$$;
    if (typeof keyword?.$cljs$core$IFn$_invoke$arity$1$ === "function") {
      return keyword.$cljs$core$IFn$_invoke$arity$1$(name);
    }
    if (typeof keyword === "function") return keyword(name);
    throw new Error("cljs.core/keywordを参照できませんでした。");
  }

  function cljsVector(items) {
    const runtime = app();
    return new runtime.$cljs$core$PersistentVector$$(null, items.length, 5, runtime.$cljs$core$PersistentVector$EMPTY_NODE$$, items, null);
  }

  function cljsUuid(value) {
    const runtime = app();
    const parse = runtime?.$app$common$uuid$parse$$;
    const uuid = runtime?.$cljs$core$uuid$$;
    if (typeof parse === "function") return parse(value);
    if (typeof uuid === "function") return uuid(value);
    return value;
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  function installDownloadCapture() {
    const runtime = app();
    const current = runtime?.$app$util$dom$trigger_download_uri$$;
    if (typeof current !== "function") {
      throw new Error("Penpotのダウンロード処理を参照できませんでした。");
    }
    if (!originalTriggerDownloadUri) originalTriggerDownloadUri = current;
    if (current.__planningToolCapture) return;

    const wrapped = function(filename, mtype, uri) {
      const capture = activeExportCapture;
      if (!capture) return originalTriggerDownloadUri.apply(this, arguments);

      activeExportCapture = null;
      window.clearTimeout(capture.timeoutId);
      capture.debug.exportFilename = filename;
      capture.debug.exportMtype = mtype;
      capture.debug.exportResourceUri = uri;

      (async () => {
        try {
          const response = await fetch(new URL(uri, window.location.origin).href, { credentials: "include" });
          capture.debug.imageFetchStatus = response.status;
          capture.debug.imageFetchOk = response.ok;
          if (!response.ok) throw new Error(`Penpot Export画像を取得できませんでした: ${response.status}`);
          const dataUrl = await blobToDataUrl(await response.blob());
          capture.debug.previewDataUrlBytes = dataUrl.length;
          capture.resolve({ dataUrl, uri, filename, mtype });
        } catch (error) {
          capture.reject(error);
        }
      })();

      return null;
    };
    wrapped.__planningToolCapture = true;
    runtime.$app$util$dom$trigger_download_uri$$ = wrapped;
  }

  function captureNextDownload(debug) {
    installDownloadCapture();
    return new Promise((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        if (activeExportCapture?.timeoutId === timeoutId) activeExportCapture = null;
        reject(new Error("Penpot ExportのダウンロードURIを取得できませんでした。"));
      }, 20000);
      activeExportCapture = { resolve, reject, timeoutId, debug };
    });
  }

  async function exportObjectPngForPlanningTool({ debug, fileId, pageId, objectId }) {
    const runtime = app();
    const emit = runtime?.$app$main$store$emit_BANG_$$;
    const requestExport = runtime?.$app$main$data$exports$assets$request_export$$;
    const exportShapesEvent = runtime?.$app$main$data$exports$assets$export_shapes_event$$;
    if (typeof emit !== "function" || typeof requestExport !== "function" || typeof exportShapesEvent !== "function") {
      debug.exportError = "Penpot request-export function is not available.";
      throw new Error("Penpotの右ペインExport処理を参照できませんでした。");
    }

    const capturePromise = captureNextDownload(debug);
    const fullExport = cljsMap([
      [cljsKeyword("type"), cljsKeyword("png")],
      [cljsKeyword("scale"), 1],
      [cljsKeyword("suffix"), ""],
      [cljsKeyword("page-id"), cljsUuid(pageId)],
      [cljsKeyword("file-id"), cljsUuid(fileId)],
      [cljsKeyword("object-id"), cljsUuid(objectId)],
      [cljsKeyword("name"), "planningtoolpreview"],
    ]);
    const exports = cljsVector([fullExport]);
    const request = requestExport(cljsMap([[cljsKeyword("exports"), exports]]));
    const telemetry = exportShapesEvent(exports, "planning-tool");
    emit(request, telemetry);

    debug.exportAttempted = true;
    debug.rightPaneExportRequested = true;
    debug.exportButtonText = "PNG 1x";
    return capturePromise;
  }

  window.__planningToolPenpotExport = {
    version: bridgeVersion,
    exportObjectPng: exportObjectPngForPlanningTool,
  };

  async function buildCurrentLinkPayload(requestId) {
    const params = parseWorkspaceParams();
    const runtime = app();
    const debug = {
      bridgeLoaded: true,
      bridgeVersion,
      appAvailable: Boolean(runtime),
      selectedRefAvailable: Boolean(runtime?.$app$main$refs$selected_shapes$$),
      requestId,
      receivedAt: new Date().toISOString(),
      fileId: params.fileId,
      pageId: params.pageId,
      boardId: params.boardId,
      componentId: params.componentId,
      exportAttempted: false,
    };
    const selectedObjectId = await waitForSelectedObjectId(debug);
    const urlObjectId = params.boardId ?? params.componentId ?? parseObjectIdFromWorkspaceUrl(window.location.href);
    const objectId = selectedObjectId ?? urlObjectId;
    const href = buildSelectedObjectUrl(objectId);
    const objectSource = selectedObjectId ? "selection" : urlObjectId ? "url" : null;
    debug.selectedObjectId = selectedObjectId;
    debug.urlObjectId = urlObjectId;
    debug.objectId = objectId;
    debug.objectSource = objectSource;
    debug.href = href;
    const payload = {
      source: "penpot",
      type: "penpot:current-link",
      requestId,
      href,
      objectId,
      objectSource,
      debug,
    };

    if (!href) {
      debug.linkError = "Penpotから選択中オブジェクトのURLを取得できませんでした。";
      return {
        ...payload,
        linkError: debug.linkError,
      };
    }

    if (!params.fileId || !params.pageId || !objectId) {
      debug.previewError = "Penpotのファイル、ページ、または選択中オブジェクトを特定できませんでした。";
      return {
        ...payload,
        previewError: debug.previewError,
      };
    }

    try {
      const exported = await window.__planningToolPenpotExport.exportObjectPng({
        debug,
        fileId: params.fileId,
        pageId: params.pageId,
        objectId,
      });
      payload.previewDataUrl = exported.dataUrl;
      payload.exportResourceUri = exported.uri;
      payload.exportFilename = exported.filename;
      payload.exportMtype = exported.mtype;
    } catch (error) {
      payload.previewError = error instanceof Error ? error.message : "Penpot Exportを起動できませんでした。";
      debug.previewError = payload.previewError;
      if (!debug.exportError) debug.exportError = payload.previewError;
    }

    return payload;
  }

  window.addEventListener("message", async (event) => {
    const data = event.data;
    if (!data || data.source !== "planning-tool" || data.type !== "penpot:get-current-link") return;
    if (!allowedOrigins.has(event.origin)) return;

    let payload;
    try {
      payload = await buildCurrentLinkPayload(data.requestId);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Penpot bridgeで予期しないエラーが発生しました。";
      payload = {
        source: "penpot",
        type: "penpot:current-link",
        requestId: data.requestId,
        href: null,
        objectId: null,
        linkError: message,
        debug: {
          bridgeLoaded: true,
          bridgeVersion,
          appAvailable: Boolean(app()),
          requestId: data.requestId,
          receivedAt: new Date().toISOString(),
          fatalError: message,
        },
      };
    }
    event.source?.postMessage(payload, event.origin);
  });
})();
