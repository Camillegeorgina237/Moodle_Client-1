import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useTheme } from "@/context/ThemeContext"
import { Toaster as Sonner } from "sonner";

const Toaster = ({
  ...props
}) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "calc(var(--radius) + 4px)"
        }
      }
      // Fond neutre ; seuls l'icône et un liseré à gauche portent la couleur du type
      toastOptions={{
        classNames: {
          toast: "!shadow-lg !items-start !gap-3 border-l-4",
          title: "!font-semibold !text-sm",
          description: "!text-muted-foreground !text-[13px] !leading-snug",
          icon: "!mt-0.5",
          error: "!border-l-destructive [&_[data-icon]]:!text-destructive",
          success: "!border-l-[var(--my-success)] [&_[data-icon]]:!text-[var(--my-success)]",
          warning: "!border-l-[var(--my-warning)] [&_[data-icon]]:!text-[var(--my-warning)]",
          info: "!border-l-[var(--my-info)] [&_[data-icon]]:!text-[var(--my-info)]",
          closeButton: "!bg-popover !border-border !text-muted-foreground hover:!text-foreground",
        },
      }}
      {...props} />
  );
}

export { Toaster }
