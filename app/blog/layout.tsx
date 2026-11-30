import { blogFont } from "@/lib/blog-font";
import { BlogFrame } from "@/components/blog/views";
import "../../styles/landing.css";
import "../../styles/blog.css";

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <div className={`wh ${blogFont.variable}`}><BlogFrame>{children}</BlogFrame></div>;
}
