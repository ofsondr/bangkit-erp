import loginBackdropImage from "@/assets/login-backdrop.jpg"

export function LoginBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-(--login-canvas) select-none"
    >
      <img
        src={loginBackdropImage}
        alt=""
        decoding="async"
        fetchPriority="high"
        className="size-full object-cover object-center"
      />
      <div className="absolute inset-0 bg-(--login-scrim)" />
    </div>
  )
}
