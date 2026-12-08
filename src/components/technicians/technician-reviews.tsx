import { Rating } from "@/components/shared/rating";
import type { PublicReview } from "@/services/reviews/review-service";

const dateFormatter = new Intl.DateTimeFormat("es-CL", { dateStyle: "long", timeZone: "America/Santiago" });

/** Reviews of a public technician: written by customers after a completed job, first name only. */
export function TechnicianReviews({ reviews, rating, reviewCount }: { readonly reviews: readonly PublicReview[]; readonly rating: number; readonly reviewCount: number }) {
  return (
    <section aria-labelledby="technician-reviews" className="border-t border-border pt-8">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-2xl" id="technician-reviews">Calificaciones de clientes</h2>
        {reviewCount > 0 ? <Rating rating={rating} reviewCount={reviewCount} /> : null}
      </div>
      {reviews.length === 0 ? (
        <p className="mt-3 max-w-prose leading-7 text-muted-foreground">Todavía no tiene calificaciones. Solo pueden calificar clientes que contrataron y confirmaron un trabajo terminado.</p>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {reviews.map((review, index) => (
            <li className="rounded-md border border-border p-4" key={`${review.createdAt}-${index}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><Rating rating={review.stars} /><span className="text-sm text-muted-foreground">{review.customerName} · {review.createdAt ? dateFormatter.format(new Date(review.createdAt)) : ""}</span></div>
              {review.comment ? <p className="mt-2 break-words leading-7">{review.comment}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
