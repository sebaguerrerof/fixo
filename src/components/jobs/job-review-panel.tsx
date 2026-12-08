import { HideReviewForm, JobReviewForm } from "@/components/jobs/job-review-forms";
import { Rating } from "@/components/shared/rating";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadJobReview } from "@/services/reviews/review-service";

/** Rating of a completed job: the customer rates once; the technician reads it; an administrator may hide it. */
export async function JobReviewPanel({ jobId, viewer }: { readonly jobId: string; readonly viewer: "customer" | "technician" | "admin" }) {
  const review = await loadJobReview(jobId).catch(() => undefined);
  if (review === undefined) return null;
  return (
    <Card>
      <CardHeader><CardTitle>Calificación</CardTitle></CardHeader>
      <CardContent className="space-y-3 break-words">
        {review ? (
          <>
            <Rating rating={review.stars} />
            {review.comment ? <p className="leading-7">{review.comment}</p> : null}
            {review.hidden ? <p className="text-sm text-muted-foreground">Administración la ocultó: no se publica ni cuenta en el promedio.</p> : null}
            {viewer === "admin" && !review.hidden ? <HideReviewForm jobId={jobId} /> : null}
          </>
        ) : viewer === "customer" ? <JobReviewForm jobId={jobId} /> : <p className="text-sm text-muted-foreground">El cliente aún no califica este trabajo.</p>}
      </CardContent>
    </Card>
  );
}
