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
      <rect x="122" y="139" width="268" height="242" rx="38" stroke="#F4F8FF" strokeWidth="20" />
      <path d="M129 207h254M191 117v44m130-44v44" stroke="#F4F8FF" strokeWidth="20" strokeLinecap="round" />
      <circle cx="256" cy="290" r="63" fill="#155EEF" />
      <circle cx="256" cy="290" r="47" stroke="#93C5FD" strokeWidth="5" />
      <path d="M256 262v56m-20-37h40" stroke="white" strokeWidth="13" strokeLinecap="round" />
    </svg>,
    { width: size, height: size },
  );
}
