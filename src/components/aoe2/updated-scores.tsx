export function UpdatedScores({ stamp }: { stamp: string }) {
  if (!stamp) return null;
  return (
    <p className="mb-3 text-[13px] leading-5 text-pewter" role="status">
      Score table checked{" "}
      <time dateTime={stamp}>
        {stamp.slice(0, 10)} · {stamp.slice(11, 16)} UTC
      </time>
    </p>
  );
}
