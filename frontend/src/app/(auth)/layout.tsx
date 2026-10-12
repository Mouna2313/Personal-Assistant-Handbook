import { Icon } from "@/components/icons";

/** The centred card used by the sign-in and reset screens. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="flex w-full max-w-[380px] flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-7 shadow-[0_12px_40px_rgba(36,28,46,.12)]">
        <div className="mx-auto flex size-16 items-center justify-center rounded-[20px] bg-[linear-gradient(140deg,#4A1D5C,#A93670_60%,#F0907F)] text-white">
          <Icon name="book" className="size-[34px]" />
        </div>
        <h1 className="text-center text-[28px] font-bold">Daybook</h1>
        {children}
      </div>
    </div>
  );
}
