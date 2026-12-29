import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-start justify-center">
      <p className="eyebrow">Error 404</p>
      <h1 className="page-title mt-3">This page slipped off the rack.</h1>
      <p className="page-subtitle">The page you are looking for does not exist or has been moved.</p>
      <Button asChild className="mt-6">
        <Link to="/">
          <ArrowLeft /> Back to dashboard
        </Link>
      </Button>
    </div>
  );
}
