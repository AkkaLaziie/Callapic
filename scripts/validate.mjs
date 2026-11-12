import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

function fail(message) {
  errors.push(message);
}

function readJson(relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) {
    fail(`缺少文件：${relativePath}`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(`${relativePath} 不是有效 JSON：${error.message}`);
    return null;
  }
}

const requiredFiles = [
  "manifest.json",
  "host.html",
  "index.html",
  "styles.css",
  "src/constants.js",
  "src/utils.js",
  "src/storage.js",
  "src/logger.js",
  "src/gemini.js",
  "src/photoshop.js",
  "src/sessions.js",
  "src/models.js",
  "src/presets.js",
  "src/app.js",
  "src/host-bridge.js",
  "src/host-assets.js",
  "src/webview-bridge.js",
  "src/webview-photoshop.js",
  "src/webview-assets.js",
  "scripts/validate.mjs",
];

requiredFiles.forEach((relativePath) => {
  if (!fs.existsSync(path.join(root, relativePath))) {
    fail(`缺少文件：${relativePath}`);
  }
});

const manifest = readJson("manifest.json");
const packageJson = readJson("package.json");

if (manifest) {
  if (manifest.manifestVersion !== 5) {
    fail("manifest.json 必须使用 manifestVersion 5");
  }
  if (manifest.name !== "Laziie AI") {
    fail("manifest.json 的插件名必须为 Laziie AI");
  }
  if (manifest.main !== "host.html") {
    fail("manifest.json 的 main 必须指向 host.html");
  }
  if (manifest.host?.app !== "PS") {
    fail("manifest.json 的 host.app 必须为 PS");
  }
  if (manifest.host?.minVersion !== "27.0.0") {
    fail("manifest.json 的 host.minVersion 必须为 27.0.0");
  }
  if (manifest.version !== packageJson?.version) {
    fail("manifest.json 与 package.json 的版本号必须一致");
  }
  const domains = manifest.requiredPermissions?.network?.domains || [];
  if (!domains.includes("https://generativelanguage.googleapis.com")) {
    fail("manifest.json 缺少 Gemini API 网络权限");
  }
  if (manifest.requiredPermissions?.webview?.allow !== "yes") {
    fail("manifest.json 缺少 WebView 权限");
  }
  const launchExtensions =
    manifest.requiredPermissions?.launchProcess?.extensions || [];
  if (
    !launchExtensions.includes("") ||
    !launchExtensions.includes(".jpg") ||
    !launchExtensions.includes(".png")
  ) {
    fail("manifest.json 缺少打开临时图片和目录所需的 launchProcess 权限");
  }
  if (
    manifest.requiredPermissions?.webview?.allowLocalRendering !== "yes"
  ) {
    fail("manifest.json 未允许 WebView 加载本地资源");
  }
  const panel = (manifest.entrypoints || []).find(
    (entrypoint) => entrypoint.type === "panel",
  );
  const panelIcons = panel?.icons || [];
  if (
    !panelIcons.length ||
    panelIcons.some((icon) => {
      const basePath = path.join(root, icon.path || "");
      const extension = path.extname(basePath);
      const retinaPath =
        basePath.slice(0, -extension.length) + "@2x" + extension;
      return (
        icon.width !== 23 ||
        icon.height !== 23 ||
        !icon.scale?.includes(1) ||
        !icon.scale?.includes(2) ||
        !fs.existsSync(basePath) ||
        !fs.existsSync(retinaPath)
      );
    })
  ) {
    fail("manifest.json 的面板图标必须包含 23px 的 1x/2x 明暗主题资源");
  }
}

if (packageJson?.scripts?.validate !== "node scripts/validate.mjs") {
  fail("package.json 的 validate 脚本不正确");
}

const htmlPath = path.join(root, "index.html");
if (fs.existsSync(htmlPath)) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const scriptPattern = /<script\s+src="([^"]+)"><\/script>/g;
  let match;
  while ((match = scriptPattern.exec(html))) {
    const referenced = match[1];
    if (!fs.existsSync(path.join(root, referenced))) {
      fail(`index.html 引用了不存在的脚本：${referenced}`);
    }
  }
  const stylePattern = /<link\s+rel="stylesheet"\s+href="([^"]+)"/g;
  while ((match = stylePattern.exec(html))) {
    const referenced = match[1];
    if (!fs.existsSync(path.join(root, referenced))) {
      fail(`index.html 引用了不存在的样式：${referenced}`);
    }
  }
}

const jsFiles = requiredFiles.filter((relativePath) =>
  relativePath.endsWith(".js"),
);
jsFiles.forEach((relativePath) => {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) return;
  try {
    new Function(fs.readFileSync(absolutePath, "utf8"));
  } catch (error) {
    fail(`${relativePath} 语法检查失败：${error.message}`);
  }
});

if (errors.length) {
  console.error("Laziie AI validation failed:");
  errors.forEach((message) => console.error(`- ${message}`));
  process.exit(1);
}

console.log("Laziie AI validation passed.");
console.log(`Checked ${requiredFiles.length} required files.`);
