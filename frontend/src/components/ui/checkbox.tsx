"use client"

import SmoothCheckbox, {
  type CheckboxProps,
} from "@/components/smoothui/checkbox"

function Checkbox({ ...props }: CheckboxProps) {
  return <SmoothCheckbox {...props} />
}

export { Checkbox }
