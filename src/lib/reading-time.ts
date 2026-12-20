const WORDS_PER_MINUTE = 200;

/**
 * Estimates reading time for Markdown content (minimum 1 minute).
 */
export function estimateReadingTime(markdown: string): {
  minutes: number;
  label: string;
} {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/```[a-zA-Z0-9_-]*/g, " "),
    )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#*_~`>|\\-]+/g, " ")
    .trim();

  const words = plain ? plain.split(/\s+/).filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
  return {
    minutes,
    label: `${minutes} min read`,
  };
}
