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
      <rect width="512" height="512" rx={opaque ? 0 : 108} fill="#172844" />
      <path
        d="M146 179h53l28-34h58l28 34h53c26 0 45 19 45 45v104c0 26-19 45-45 45H146c-26 0-45-19-45-45V224c0-26 19-45 45-45Z"
        stroke="#F4F8FF"
        strokeWidth="22"
        strokeLinejoin="round"
      />
      <circle cx="256" cy="269" r="68" fill="#155EEF" />
      <path d="m224 269 22 22 43-44" stroke="white" strokeWidth="19" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="366" cy="218" r="10" fill="#93C5FD" />
    </svg>,
    { width: size, height: size },
  );
}
