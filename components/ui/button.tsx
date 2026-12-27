import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

/* Botões discretos e de um tamanho só. Nada de pílula: pílula grande com
   fundo cheio foi o que deu ar de painel corporativo na rodada anterior. */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent text-[13px] whitespace-nowrap transition-colors duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-acento/40 disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-acento text-papel hover:bg-acento-forte disabled:bg-fio disabled:text-tinta-3",
        outline:
          "border-fio-forte bg-transparent text-tinta hover:bg-barra disabled:border-fio disabled:text-tinta-3",
        secondary: "bg-barra text-tinta hover:bg-fio disabled:text-tinta-3",
        ghost: "text-tinta-2 hover:bg-barra hover:text-tinta disabled:text-tinta-3",
        destructive:
          "text-perigo hover:bg-perigo-fundo focus-visible:ring-perigo/25 disabled:text-tinta-3",
        link: "px-0 text-acento underline decoration-acento/40 decoration-1 underline-offset-4 hover:decoration-acento disabled:text-tinta-3",
      },
      size: {
        default: "h-8 px-3.5",
        sm: "h-7 px-3 text-[12px]",
        xs: "h-6 px-2 text-[12px] [&_svg:not([class*='size-'])]:size-3.5",
        icon: "size-8 p-0",
        "icon-sm": "size-6 p-0 [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
