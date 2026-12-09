import { notFound } from "next/navigation";
import { AvailabilityFlowDemo } from "@/components/availability-flow-demo";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Demo Izin & Ketersediaan",
  robots: { index: false, follow: false },
};
export default function AvailabilityDemoPage() {
  if (process.env.FRAME_LOCAL_PREVIEW !== "yes") notFound();
  return <AvailabilityFlowDemo />;
}
