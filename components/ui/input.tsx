import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-md border border-fio-forte bg-papel-cartao px-2.5 text-[13px] text-tinta transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-[13px] file:text-tinta placeholder:text-tinta-2 focus-visible:border-acento focus-visible:ring-3 focus-visible:ring-acento/40 disabled:pointer-events-none disabled:cursor-not-allowed disabled:border-fio disabled:text-tinta-3 aria-invalid:border-perigo aria-invalid:ring-3 aria-invalid:ring-perigo/20 [&::-webkit-search-cancel-button]:hidden",
        className
      )}
      {...props}
    />
  )
}

export { Input }
