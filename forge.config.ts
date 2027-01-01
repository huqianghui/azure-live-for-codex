import type { ForgeConfig } from "@electron-forge/shared-types";
import { VitePlugin } from "@electron-forge/plugin-vite";
import { FusesPlugin } from "@electron-forge/plugin-fuses";
import { FuseV1Options, FuseVersion } from "@electron/fuses";
import { MakerZIP } from "@electron-forge/maker-zip";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

/** The one version number (four parts, = the newest CHANGELOG heading); package.json carries its first three. */
const VERSION = readFileSync("VERSION", "utf8").trim();

const SIGN_IDENTITY = process.env.ALC_SIGN_IDENTITY ?? "Azure Live for Codex Local Signing";

const config: ForgeConfig = {
  hooks: {
    // A build that is not signed with the fixed identity loses every privacy grant on install (Screen Recording:
    // nothing shared, 2026-12-31) — and the signing step's error did not fail the build. Fail it here instead.
    postPackage: async (_cfg, result) => {
      if (process.platform !== "darwin" || process.env.ALC_SIGN_IDENTITY === "") return;
      for (const dir of result.outputPaths) {
        const appPath = path.join(dir, "Azure Live for Codex.app");
        // codesign -dv writes to stderr.
        const out = execFileSync("/bin/sh", ["-c", `codesign -dv --verbose=2 "${appPath}" 2>&1`], { encoding: "utf8" });
        if (/Signature=adhoc/.test(out) || !out.includes(`Authority=${SIGN_IDENTITY}`)) {
          throw new Error(`${appPath} is not signed with "${SIGN_IDENTITY}" (ad-hoc or another identity): installing it would drop Screen Recording, the microphone and the camera. Run scripts/setup-signing.sh, or set ALC_SIGN_IDENTITY="" to build unsigned on purpose.\n${out}`);
        }
        // The helper is its own bundle (its own name under Screen Recording and Accessibility): signed the same way.
        const helper = path.join(appPath, "Contents/Resources/Azure Live for Codex Helper.app");
        const h = execFileSync("/bin/sh", ["-c", `codesign -dv --verbose=2 "${helper}" 2>&1`], { encoding: "utf8" });
        if (!h.includes("Identifier=dev.local.azure-live-for-codex.helper") || !h.includes(`Authority=${SIGN_IDENTITY}`)) {
          throw new Error(`${helper} is not signed as dev.local.azure-live-for-codex.helper with "${SIGN_IDENTITY}".\n${h}`);
        }
      }
    },
  },
  packagerConfig: {
    name: "Azure Live for Codex",
    executableName: "Azure Live for Codex",
    appBundleId: "dev.local.azure-live-for-codex",
    appVersion: VERSION,
    buildVersion: VERSION,
    appCategoryType: "public.app-category.developer-tools",
    icon: "build/icon",
    extraResource: ["build/trayTemplate.png", "build/trayTemplate@2x.png", "build/native/Azure Live for Codex Helper.app"],
    asar: true,
    // Sign with a fixed local identity when it exists (scripts/setup-signing.sh). macOS ties privacy
    // grants (microphone, camera, Screen Recording) to the signature; ad-hoc signatures change on every
    // build and silently drop those grants. Not notarised: for this Mac only.
    ...(process.env.ALC_SIGN_IDENTITY !== "" ? {
      osxSign: {
        identity: process.env.ALC_SIGN_IDENTITY ?? "Azure Live for Codex Local Signing",
        // The self-signed identity is trusted for code signing only, so `security find-identity -v`
        // (basic policy) does not list it; skip that pre-check and let codesign find it.
        identityValidation: false,
        // No secure timestamp: it needs Apple's timestamp server, and when the network could not reach it
        // ("A timestamp was expected but was not found", 2026-12-31) signing failed, the build still passed as
        // ad-hoc, macOS took it for another app and Screen Recording was gone — no desktop shared. A self-signed
        // identity for this Mac gains nothing from a timestamp.
        optionsForFile: () => ({ hardenedRuntime: false, timestamp: "none" }),
      },
    } : {}),
    // Media permissions the macOS TCC prompts show to the user.
    extendInfo: {
      NSMicrophoneUsageDescription: "Azure Live for Codex 需要麦克风来和 GPT-Live 实时对话。",
      NSCameraUsageDescription: "Azure Live for Codex 在你选择共享摄像头时使用摄像头。",
      NSScreenCaptureUsageDescription: "Azure Live for Codex 在你选择共享屏幕或窗口时录制所选内容。",
      LSMinimumSystemVersion: "14.0",
    },
  },
  // The DMG is built by scripts/make-dmg.sh: maker-dmg mounts and detaches a volume, and the detach
  // fails on this machine (the fresh volume is held busy), while `hdiutil create -srcfolder` does not.
  makers: [new MakerZIP({}, ["darwin"])],
  plugins: [
    new VitePlugin({
      build: [
        { entry: "src/main/main.ts", config: "vite.main.config.ts", target: "main" },
        { entry: "src/preload/preload.ts", config: "vite.preload.config.ts", target: "preload" },
      ],
      renderer: [{ name: "main_window", config: "vite.renderer.config.ts" }],
    }),
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
