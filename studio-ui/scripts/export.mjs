// Chép bản build (dist/) sang design-system/app-preview/ để deploy-mock.sh đưa lên trang mock.
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const target = `${root}../design-system/app-preview/`;
rmSync(`${target}assets`, { recursive: true, force: true });
rmSync(`${target}index.html`, { force: true });
cpSync(`${root}dist/`, target, { recursive: true });
console.log("Đã chép dist/ ->", target);
