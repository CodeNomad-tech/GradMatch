export function FieldErrors({ errors, field }) {
  const msgs = errors?.[field];
  if (!msgs || msgs.length === 0) return null;
  return (
    <>
      {msgs.map((m, i) => (
        <div key={i} className="invalid-feedback d-block">
          {m}
        </div>
      ))}
    </>
  );
}

export function NonFieldErrors({ errors, detail }) {
  const nonField = errors?.__all__ || [];
  if (!detail && nonField.length === 0) return null;
  return (
    <div className="alert alert-danger">
      {detail && <div>{detail}</div>}
      {nonField.map((m, i) => (
        <div key={i}>{m}</div>
      ))}
    </div>
  );
}
