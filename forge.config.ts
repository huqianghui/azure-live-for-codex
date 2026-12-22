import type { ForgeConfig } from "@electron-forge/shared-types";
import { VitePlugin } from "@electron-forge/plugin-vite";
import { FusesPlugin } from "@electron-forge/plugin-fuses";
import { FuseV1Options, FuseVersion } from "@electron/fuses";
import { MakerZIP } from "@electron-forge/maker-zip";

const config: ForgeConfig = {
  packagerConfig: {
    name: "Azure Live for Codex",
    executableName: "Azure Live for Codex",
    appBundleId: "dev.local.azure-live-for-codex",
    appCategoryType: "public.app-category.developer-tools",
    icon: "build/icon",
    extraResource: ["build/trayTemplate.png", "build/trayTemplate@2x.png", "build/native/alc-input"],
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
        optionsForFile: () => ({ hardenedRuntime: false }),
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
