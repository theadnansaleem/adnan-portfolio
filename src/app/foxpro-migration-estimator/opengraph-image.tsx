import { card } from "@/app/og/card";
import { profile } from "@/lib/data";
import { tools } from "@/lib/tools";

export const alt = tools.estimator.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return card("Free tool", alt, profile.name);
}
