import type { ForgeConfig } from "@electron-forge/shared-types";
import { VitePlugin } from "@electron-forge/plugin-vite";
import { FusesPlugin } from "@electron-forge/plugin-fuses";
import { FuseV1Options, FuseVersion } from "@electron/fuses";
import { MakerZIP } from "@electron-forge/maker-zip";
import { MakerDMG } from "@electron-forge/maker-dmg";

const config: ForgeConfig = {
  packagerConfig: {
    name: "Azure Live for Codex",
    executableName: "Azure Live for Codex",
    appBundleId: "dev.local.azure-live-for-codex",
    appCategoryType: "public.app-category.developer-tools",
    asar: true,
    // Media permissions the macOS TCC prompts show to the user.
    extendInfo: {
      NSMicrophoneUsageDescription: "Azure Live for Codex 需要麦克风来和 GPT-Live 实时对话。",
      NSCameraUsageDescription: "Azure Live for Codex 在你选择共享摄像头时使用摄像头。",
      NSScreenCaptureUsageDescription: "Azure Live for Codex 在你选择共享屏幕或窗口时录制所选内容。",
      LSMinimumSystemVersion: "14.0",
    },
  },
  makers: [new MakerZIP({}, ["darwin"]), new MakerDMG({ format: "ULFO" }, ["darwin"])],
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
