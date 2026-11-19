import Link from "next/link";
import { BrandMark } from "@/components/brand";
export default function NotFound() {
  return <div className="standalone-page"><BrandMark size={56}/><p className="eyebrow">404</p><h1>Page not found</h1><p>This part of your workspace doesn’t exist.</p><Link href="/" className="button button-primary">Back to JobRadar</Link></div>;
}
