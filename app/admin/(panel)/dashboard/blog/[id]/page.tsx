"use client";

import { useParams } from "next/navigation";
import { PostEditor } from "@/components/admin/blog/post-editor";
import { EmptyState, PageHeader } from "@/components/admin/ui";
import { useAdminSession } from "@/lib/admin-session";
import "../../../../../../styles/blog-admin.css";

export default function BlogPostPage() {
  const { id } = useParams<{ id: string }>();
  const { admin } = useAdminSession();
  if (admin && !admin.canBlog) {
    return (
      <>
        <PageHeader title="Page not found" />
        <EmptyState>This page doesn&apos;t exist.</EmptyState>
      </>
    );
  }
  return admin ? <PostEditor key={id} id={id} /> : null;
}
