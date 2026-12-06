/* eslint-disable @next/next/no-img-element -- images served by our own protected routes (photo of a technician); next/image would proxy and cache them elsewhere */
import type { ImgHTMLAttributes } from "react";

export function PlainImage({ alt, ...props }: ImgHTMLAttributes<HTMLImageElement> & { alt: string }) {
  return <img alt={alt} {...props} />;
}
