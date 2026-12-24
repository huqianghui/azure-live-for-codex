// Small stroke icon set (24px grid, 1.8 stroke), drawn for this app in the same visual weight as the
// ChatGPT desktop UI. No third-party or OpenAI artwork.
const PATHS: Record<string, string> = {
  plus: "M12 5v14M5 12h14",
  back: "M19 12H5M11 6l-6 6 6 6",
  search: "M10.5 4a6.5 6.5 0 110 13 6.5 6.5 0 010-13zM20 20l-4.8-4.8",
  x: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  edit: "M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4",
  sliders: "M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4",
  folder: "M3.5 7.5a2 2 0 012-2h4l2 2h7a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2z",
  sidebar: "M4 5h16v14H4zM9.5 5v14",
  camera: "M3.5 8a2 2 0 012-2h7a2 2 0 012 2v8a2 2 0 01-2 2h-7a2 2 0 01-2-2zM14.5 10.5l6-3v9l-6-3",
  window: "M3.5 5.5h17v13h-17zM3.5 9h17",
  monitor: "M3.5 5h17v11h-17zM9 20h6M12 16v4",
  stop: "M7 7h10v10H7z",
  mic: "M12 3.5a3 3 0 013 3v5a3 3 0 01-6 0v-5a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v3.5",
  "mic-off": "M15 10V6.5a3 3 0 00-5.6-1.5M9 9v2.5a3 3 0 004.7 2.5M6 11a6 6 0 009.5 4.9M18 11a6 6 0 01-.5 2.4M12 17v3.5M4 4l16 16",
  waveform: "M4 10v4M8 7v10M12 4v16M16 8v8M20 10.5v3",
  "arrow-up": "M12 19V5M6 11l6-6 6 6",
  hand: "M8 12V6.5a1.5 1.5 0 013 0V11M11 10.5v-6a1.5 1.5 0 013 0V11M14 10V6a1.5 1.5 0 013 0v7c0 4-2.5 7-6 7-2.5 0-4-1.5-5.5-4L4 13a1.5 1.5 0 012.5-1.5L8 13",
  cursor: "M5 3.5l13 7.2-5.6 1.6 3.4 6.2-2.6 1.4-3.4-6.2L5.5 17.5z",
  "chevron-down": "M6 9l6 6 6-6",
  "chevron-up": "M6 15l6-6 6 6",
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ""} />
    </svg>
  );
}
