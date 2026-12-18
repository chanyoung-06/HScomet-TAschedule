// 홈 화면에 추가했을 때 앱처럼 열리게 하는 설정 (Next.js가 /manifest.webmanifest로 자동 제공)
export default function manifest() {
  return {
    name: "혜성 물리 조교 일정",
    short_name: "혜성 물리 조교 일정",
    description: "혜성 코멧 학원 조교 출근 일정",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "ko",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
