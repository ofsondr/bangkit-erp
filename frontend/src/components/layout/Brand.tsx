import mark from "@/assets/bangkit-mark.png"
import wordmark from "@/assets/bangkit-wordmark.webp"
import { cn } from "@/lib/utils"

export function Brand({
  collapseWithSidebar = false,
  compact = false,
}: {
  collapseWithSidebar?: boolean
  compact?: boolean
}) {
  return (
    <div className="flex min-w-0 items-center">
      <img
        src={wordmark}
        alt="Bangkit One"
        width={444}
        height={169}
        className={cn(
          compact ? "h-8 w-auto" : "h-auto w-37",
          "max-w-full rounded-sm dark:bg-white dark:px-1.5 dark:py-0.5",
          collapseWithSidebar && "group-data-[collapsible=icon]:hidden"
        )}
      />
      {collapseWithSidebar && (
        <img
          src={mark}
          alt="Bangkit One"
          width={144}
          height={144}
          className="hidden size-8 rounded-md object-contain group-data-[collapsible=icon]:block dark:bg-white dark:p-0.5"
        />
      )}
    </div>
  )
}
