import { Alert, AlertDescription, AlertTitle } from "./alert";
import { Button } from "./button";

export function ListError({ title, onRetry }) {
  return (
    <div className="space-y-6">
      <Alert variant="destructive">
        <AlertTitle className="leading-normal tracking-normal">
          {title}
        </AlertTitle>
        <AlertDescription>Try again in a moment.</AlertDescription>
      </Alert>
      <Button type="button" variant="primary" onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}
