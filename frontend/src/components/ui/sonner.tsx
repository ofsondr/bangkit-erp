import {
  AlertTriangle,
  CheckCircle,
  InfoCircle,
  Loader,
  XCircle,
} from "reicon-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { useTheme } from "@/components/theme-provider"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme()

  return (
    <Sonner
      theme={(theme === "system" ? undefined : theme) as ToasterProps["theme"]}
      position="top-center"
      offset={{ top: 16 }}
      className="toaster group"
      icons={{
        success: (
          <CheckCircle className="size-4 text-success-foreground" />
        ),
        info: <InfoCircle className="size-4 text-primary" />,
        warning: (
          <AlertTriangle className="size-4 text-warning-foreground" />
        ),
        error: <XCircle className="size-4 text-destructive" />,
        loading: (
          <Loader className="size-4 animate-spin text-muted-foreground" />
        ),
      }}
      style={
        {
          fontFamily: "var(--font-sans)",
          "--normal-bg": "color-mix(in oklab, var(--popover) 92%, transparent)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "1rem",
        } as React.CSSProperties
      }
      toastOptions={{
        style: {
          fontFamily: "var(--font-sans)",
          borderRadius: "1rem",
        },
        classNames: {
          toast: "bangkit-toast font-sans",
          title: "font-medium tracking-[-0.01em]",
          description: "text-xs text-muted-foreground",
          actionButton:
            "rounded-full bg-primary px-3 font-medium text-primary-foreground",
          cancelButton:
            "rounded-full bg-muted px-3 font-medium text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
