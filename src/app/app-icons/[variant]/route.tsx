import { ImageResponse } from "next/og";

const sizes = {
  "icon-32.png": 32,
  "icon-192.png": 192,
  "icon-512.png": 512,
  "maskable-512.png": 512,
  "apple-180.png": 180,
} as const;

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(sizes).map((variant) => ({ variant }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ variant: string }> },
) {
  const { variant } = await params;
  if (!Object.hasOwn(sizes, variant)) return new Response(null, { status: 404 });

  const size = sizes[variant as keyof typeof sizes];
  const opaque = variant === "maskable-512.png" || variant === "apple-180.png";

  return new ImageResponse(
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 512 512" fill="none">
      <defs>
        <linearGradient id="shell" x1="130" y1="122" x2="369" y2="386" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C6E7FF" />
          <stop offset=".48" stopColor="#6C98FD" />
          <stop offset="1" stopColor="#826BFF" />
        </linearGradient>
        <linearGradient id="body" x1="118" y1="130" x2="405" y2="414" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3857A3" />
          <stop offset=".55" stopColor="#1C306E" />
          <stop offset="1" stopColor="#172047" />
        </linearGradient>
        <radialGradient id="glass" cx=".32" cy=".23" r=".85">
          <stop stopColor="#698DFF" />
          <stop offset=".55" stopColor="#304BCD" />
          <stop offset="1" stopColor="#111B43" />
        </radialGradient>
        <linearGradient id="light" x1="291" y1="252" x2="323" y2="322" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFF9DB" />
          <stop offset="1" stopColor="#FFBA66" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx={opaque ? 0 : 108} fill="#101B36" />

      <rect x="122" y="133" width="243" height="224" rx="41" fill="url(#body)" stroke="url(#shell)" strokeWidth="12" />
      <path d="M128 202h233" stroke="#8AABFF" strokeWidth="9" strokeOpacity=".85" />
      <path d="M187 115v44m128-44v44" stroke="#D5E9FF" strokeWidth="16" strokeLinecap="round" />
      <rect x="154" y="237" width="24" height="24" rx="6" fill="#99C2FF" />
      <rect x="188" y="237" width="24" height="24" rx="6" fill="#6C89D7" />
      <rect x="154" y="275" width="24" height="24" rx="6" fill="#607BCA" />
      <rect x="154" y="313" width="24" height="24" rx="6" fill="#526AB4" />

      <circle cx="301" cy="289" r="88" fill="#101B36" stroke="url(#shell)" strokeWidth="9" />
      <circle cx="301" cy="289" r="75" fill="url(#glass)" stroke="#607FF1" strokeWidth="3" />
      <path d="M258 254a55 55 0 0 1 69-14m14 85a55 55 0 0 1-61 18" stroke="#BBD9FF" strokeWidth="7" strokeLinecap="round" strokeOpacity=".85" />
      <path d="M301 258v64m-22-42h44" stroke="url(#light)" strokeWidth="12" strokeLinecap="round" />
      <circle cx="347" cy="265" r="5" fill="#B6EEFF" strokeOpacity=".85" />
    </svg>,
    { width: size, height: size },
  );
}
