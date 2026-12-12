"use client";
import { forwardRef } from "react";

const fmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Campo de valor em reais. Os dígitos preenchem a partir dos centavos:
 * digitar 1 2 3 4 mostra R$ 12,34. `value` é o valor em centavos (inteiro).
 */
const MoneyInput = forwardRef<
  HTMLInputElement,
  { cents: number; onChange: (cents: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">
>(function MoneyInput({ cents, onChange, className, ...rest }, ref) {
  return (
    <div className={`money ${className ?? ""}`}>
      <span className="money-prefix" aria-hidden>R$</span>
      <input
        ref={ref}
        {...rest}
        inputMode="numeric"
        autoComplete="off"
        value={cents ? fmt.format(cents / 100) : ""}
        placeholder="0,00"
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
          onChange(digits ? Number(digits) : 0);
        }}
      />
    </div>
  );
});

export default MoneyInput;
export const toCents = (reais: number) => Math.round(reais * 100);
