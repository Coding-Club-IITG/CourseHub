import * as React from "react";
import { cn } from "@/lib/utils";

const Alert = React.forwardRef(({ className, variant, ...props }, ref) => (
  <div
    ref={ref}
    role="alert"
    className={cn(
      "relative w-full rounded-lg border p-4 max-h-64 overflow-y-auto",
      {
        "border-border text-foreground": variant === "default",
        "border-transparent text-danger bg-(--ch-danger-bg)":
          variant === "destructive",
        "border-transparent text-warning bg-(--ch-warning-bg)":
          variant === "warning",
        "border-transparent text-success bg-(--ch-success-bg)":
          variant === "success",
        "border-border text-foreground bg-muted": variant === "info",
      },
      className,
    )}
    {...props}
  />
));
Alert.displayName = "Alert";

const AlertDescription = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm [&_p]:leading-relaxed", className)}
    {...props}
  />
));
AlertDescription.displayName = "AlertDescription";

const AlertTitle = React.forwardRef(({ className, ...props }, ref) => (
  <h5
    ref={ref}
    className={cn("mb-1 font-medium leading-none tracking-tight", className)}
    {...props}
  />
));
AlertTitle.displayName = "AlertTitle";

export { Alert, AlertDescription, AlertTitle };
