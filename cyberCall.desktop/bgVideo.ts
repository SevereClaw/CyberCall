/*
 * CyberCall — фоновое видео панели.
 * Страница оверлея открыта с data:-адреса и не может читать файлы с диска, поэтому видео отдаёт
 * крошечный локальный сервер: только на 127.0.0.1, только по случайному адресу и только пока открыта панель.
 */

import { randomBytes } from "crypto";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { createServer, Server } from "http";
import type { AddressInfo } from "net";
import { extname } from "path";

/** Форматы, которые умеет показывать Chromium внутри Discord. */
const TYPES: Record<string, string> = {
    ".webm": "video/webm", ".mp4": "video/mp4", ".m4v": "video/mp4", ".mov": "video/mp4", ".ogv": "video/ogg"
};

let server: Server | null = null;
let origin = "";
let file: { path: string; size: number; type: string; token: string; } | null = null;

function start() {
    return new Promise<void>((resolve, reject) => {
        const s = createServer((req, res) => {
            const f = file;
            const host = req.headers.host ?? "";
            if ((req.method !== "GET" && req.method !== "HEAD") || !/^127\.0\.0\.1:\d+$/.test(host) || !f || req.url !== "/bg/" + f.token) {
                res.writeHead(404).end();
                return;
            }
            const headers = {
                "Content-Type": f.type,
                "Accept-Ranges": "bytes",
                "Cache-Control": "no-store",
                // окно с субтитрами изолировано (COEP): разрешаем ему встраивать видео
                "Cross-Origin-Resource-Policy": "cross-origin"
            };
            // видео читается кусками: браузер просит диапазоны байтов
            const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
            let from = 0, to = f.size - 1;
            if (m && (m[1] || m[2])) {
                if (m[1]) {
                    from = Number(m[1]);
                    if (m[2]) to = Math.min(Number(m[2]), f.size - 1);
                } else {
                    from = Math.max(0, f.size - Number(m[2]));
                }
                if (from > to || from >= f.size) {
                    res.writeHead(416, { "Content-Range": `bytes */${f.size}` }).end();
                    return;
                }
                res.writeHead(206, { ...headers, "Content-Range": `bytes ${from}-${to}/${f.size}`, "Content-Length": to - from + 1 });
            } else {
                res.writeHead(200, { ...headers, "Content-Length": f.size });
            }
            if (req.method === "HEAD") return void res.end();
            createReadStream(f.path, { start: from, end: to }).on("error", () => res.destroy()).pipe(res);
        });
        s.once("error", reject);
        s.listen(0, "127.0.0.1", () => {
            s.off("error", reject);
            server = s;
            origin = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
            resolve();
        });
    });
}

/**
 * Готовит видео к показу и возвращает его адрес. Если файла нет или формат не подходит —
 * бросает ошибку с понятным текстом для журнала.
 */
export async function bgVideoUrl(rawPath: string) {
    const path = rawPath.trim().replace(/^"|"$/g, "");
    const type = TYPES[extname(path).toLowerCase()];
    if (!type) throw new Error(`формат ${extname(path) || "без расширения"} не поддерживается, нужен webm или mp4`);
    const info = await stat(path);
    if (!info.isFile()) throw new Error("это не файл");
    if (!server) await start();
    file = { path, size: info.size, type, token: randomBytes(16).toString("hex") };
    return { url: `${origin}/bg/${file.token}`, origin };
}

/** Закрывает сервер, когда панелей на экране не осталось. */
export function stopBgVideo() {
    file = null;
    if (!server) return;
    server.close();
    server.closeAllConnections?.();
    server = null;
}
