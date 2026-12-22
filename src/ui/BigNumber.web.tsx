/** The number a page is about: its digits turn like the wheels of an odometer. */
export function BigNumber({ value }: { value: number }) {
  const digits = String(value).split('');
  return (
    <span className="number" aria-label={String(value)} role="text">
      {digits.map((d, i) => (
        <span key={digits.length - i} className="wheel" aria-hidden>
          <span style={{ transform: `translateY(${-Number(d) * 10}%)` }}>
            {Array.from({ length: 10 }, (_, n) => (
              <b key={n}>{n}</b>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
