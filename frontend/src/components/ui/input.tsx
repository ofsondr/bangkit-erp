import * as React from "react"
import SmoothInput from "@/components/smoothui/input"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <SmoothInput className={className} type={type} {...props} />
}

export { Input }
