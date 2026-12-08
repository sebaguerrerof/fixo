import { BellRing } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PendingAction } from "@/domain/notices/pending-actions";

/** In-app notices: what is waiting for the user, each with a link to act. Renders nothing when there is nothing to do. */
export function PendingActionsCard({ actions }: { readonly actions: readonly PendingAction[] }) {
  if (actions.length === 0) return null;
  return (
    <Card aria-labelledby="pending-actions-title" className="mt-6" role="region">
      <CardHeader><CardTitle className="flex items-center gap-2" id="pending-actions-title"><BellRing aria-hidden="true" className="size-5 text-primary" />Pendientes</CardTitle></CardHeader>
      <CardContent>
        <ul className="grid gap-2">
          {actions.map((action) => (
            <li key={action.key}>
              <Link className="flex min-h-11 items-center gap-3 rounded-md border border-border px-3 py-2 font-medium hover:bg-muted" href={action.href}>
                <span className="tabular inline-flex min-w-7 items-center justify-center rounded-full bg-primary px-2 text-sm font-bold text-primary-foreground">{action.count}</span>
                <span>{action.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
