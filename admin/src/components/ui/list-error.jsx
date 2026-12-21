import { useId } from "react";
import { Alert, AlertDescription, AlertTitle } from "./alert";
import { Button } from "./button";

export function ListError({ title, onRetry }) {
  const titleId = useId();
  return (
    <Alert
      variant="destructive"
      className="flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <AlertTitle id={titleId} className="leading-normal tracking-normal">
          {title}
        </AlertTitle>
        <AlertDescription>Try again in a moment.</AlertDescription>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="text-foreground"
        aria-describedby={titleId}
        onClick={onRetry}
      >
        Retry
      </Button>
    </Alert>
  );
}
